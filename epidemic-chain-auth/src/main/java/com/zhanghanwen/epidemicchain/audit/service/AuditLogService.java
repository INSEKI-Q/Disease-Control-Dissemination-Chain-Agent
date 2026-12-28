package com.zhanghanwen.epidemicchain.audit.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.TextNode;
import com.zhanghanwen.epidemicchain.audit.dto.AuditAppendRequest;
import com.zhanghanwen.epidemicchain.audit.dto.AuditAppendResponse;
import com.zhanghanwen.epidemicchain.audit.dto.AuditLogQueryRequest;
import com.zhanghanwen.epidemicchain.audit.dto.AuditLogQueryResponse;
import com.zhanghanwen.epidemicchain.audit.dto.AuditLogRecord;
import com.zhanghanwen.epidemicchain.audit.entity.AuditEvent;
import com.zhanghanwen.epidemicchain.audit.mapper.AuditEventMapper;
import com.zhanghanwen.epidemicchain.auth.entity.AuditLog;
import com.zhanghanwen.epidemicchain.auth.mapper.AuditLogMapper;
import com.zhanghanwen.epidemicchain.auth.security.LoginUser;
import com.zhanghanwen.epidemicchain.auth.security.SecurityUtils;
import com.zhanghanwen.epidemicchain.auth.service.PermissionChecker;
import com.zhanghanwen.epidemicchain.common.exception.AuditException;
import com.zhanghanwen.epidemicchain.common.exception.AuthException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * 模块15：数据持久化与审计模块的查询/追加服务。
 *
 * audit_log 仍为只追加主表；audit_event 额外保存 eventId 幂等号和 eventType，
 * 这样无需改动已经存在的 audit_log 表结构。
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class AuditLogService {

    private static final int DEFAULT_PAGE_SIZE = 20;
    private static final int MAX_PAGE_SIZE = 100;

    private final AuditLogMapper auditLogMapper;
    private final AuditEventMapper auditEventMapper;
    private final ObjectMapper objectMapper;
    private final PermissionChecker permissionChecker;

    @Transactional
    public AuditLogQueryResponse queryAuditLogs(AuditLogQueryRequest request) {
        permissionChecker.requirePermission("audit:read");
        LoginUser operator = SecurityUtils.currentUser();
        if (request == null) {
            throw invalidParam();
        }
        int page = request.page() == null ? 1 : request.page();
        int size = request.size() == null ? DEFAULT_PAGE_SIZE : request.size();
        if (page < 1 || size < 1 || size > MAX_PAGE_SIZE) {
            throw invalidParam();
        }
        if (request.userId() != null && request.userId() <= 0) {
            throw invalidParam();
        }
        if (request.startTime() != null && request.endTime() != null
                && request.startTime().isAfter(request.endTime())) {
            throw invalidParam();
        }
        String module = normalize(request.module());
        try {
            LambdaQueryWrapper<AuditLog> wrapper = Wrappers.lambdaQuery();
            if (request.userId() != null) {
                wrapper.eq(AuditLog::getUserId, request.userId());
            }
            if (module != null) {
                wrapper.eq(AuditLog::getModule, module);
            }
            if (request.startTime() != null) {
                wrapper.ge(AuditLog::getCreatedAt, request.startTime());
            }
            if (request.endTime() != null) {
                wrapper.le(AuditLog::getCreatedAt, request.endTime());
            }
            long total = auditLogMapper.selectCount(wrapper);
            wrapper.orderByDesc(AuditLog::getCreatedAt).orderByDesc(AuditLog::getId);
            long offset = (long) (page - 1) * size;
            wrapper.last("LIMIT " + offset + ", " + size);
            List<AuditLog> rows = total == 0 ? List.of() : auditLogMapper.selectList(wrapper);
            Map<Long, AuditEvent> events = eventsByAuditId(rows);
            List<AuditLogRecord> records = rows.stream().map(row -> toRecord(row, events.get(row.getId()))).toList();
            log.info("Audit log query: operatorId={} userId={} module={} page={} size={} total={}",
                    operator.getId(), request.userId(), module, page, size, total);
            return new AuditLogQueryResponse(records, total);
        } catch (AuditException | AuthException exception) {
            throw exception;
        } catch (RuntimeException exception) {
            log.error("Audit log query failed", exception);
            throw new AuditException(AuditException.QUERY_FAILED, "审计查询失败");
        }
    }

    @Transactional
    public AuditAppendResponse appendAuditLog(AuditAppendRequest request) {
        LoginUser operator = SecurityUtils.currentUser();
        validateAppendRequest(request);
        if (!operator.getId().equals(request.operatorId())) {
            throw new AuthException(AuthException.FORBIDDEN, "无权限");
        }
        String eventId = normalize(request.eventId());
        if (eventId != null) {
            AuditEvent existing = auditEventMapper.selectById(eventId);
            if (existing != null) {
                return new AuditAppendResponse(existing.getAuditId());
            }
        }
        try {
            Long auditId = appendInternal(
                    operator,
                    eventId,
                    request.eventType().trim(),
                    request.module().trim(),
                    request.action().trim(),
                    request.objectType().trim(),
                    normalize(request.objectId()),
                    request.beforeJson(),
                    request.afterJson(),
                    request.result().trim().toUpperCase(),
                    operator.getUsername()
            );
            return new AuditAppendResponse(auditId);
        } catch (DuplicateKeyException exception) {
            // 并发同 eventId：另一个事务已写入时返回已存在的 auditId。
            if (eventId != null) {
                AuditEvent existing = auditEventMapper.selectById(eventId);
                if (existing != null) {
                    return new AuditAppendResponse(existing.getAuditId());
                }
            }
            throw new AuditException(AuditException.APPEND_FAILED, "审计写入失败");
        } catch (AuditException | AuthException exception) {
            throw exception;
        } catch (RuntimeException exception) {
            log.error("Audit log append failed", exception);
            throw new AuditException(AuditException.APPEND_FAILED, "审计写入失败");
        }
    }

    /**
     * 供报告导出、任务派发等内部模块在同一事务中追加审计。
     */
    @Transactional
    public Long appendInternal(
            LoginUser operator,
            String eventType,
            String module,
            String action,
            String objectType,
            String objectId,
            Map<String, Object> before,
            Map<String, Object> after,
            String result
    ) {
        return appendInternal(operator, null, eventType, module, action, objectType,
                objectId, before, after, result, operator.getUsername());
    }

    private Long appendInternal(
            LoginUser operator,
            String requestedEventId,
            String eventType,
            String module,
            String action,
            String objectType,
            String objectId,
            Map<String, Object> before,
            Map<String, Object> after,
            String result,
            String username
    ) {
        try {
            AuditLog log = new AuditLog();
            log.setUserId(operator.getId());
            log.setUsername(username);
            log.setModule(module);
            log.setAction(action);
            log.setObjectType(objectType);
            log.setObjectId(objectId);
            log.setBeforeJson(toJson(before));
            log.setAfterJson(toJson(after));
            log.setResult(result);
            auditLogMapper.insert(log);

            AuditEvent event = new AuditEvent();
            event.setEventId(requestedEventId == null
                    ? "EVT-" + UUID.randomUUID().toString().replace("-", "")
                    : requestedEventId);
            event.setEventType(eventType);
            event.setAuditId(log.getId());
            auditEventMapper.insert(event);
            return log.getId();
        } catch (AuditException exception) {
            throw exception;
        } catch (RuntimeException exception) {
            throw exception;
        }
    }

    private void validateAppendRequest(AuditAppendRequest request) {
        if (request == null
                || isBlank(request.eventType())
                || isBlank(request.module())
                || isBlank(request.action())
                || isBlank(request.objectType())
                || request.operatorId() == null
                || request.operatorId() <= 0
                || isBlank(request.result())) {
            throw incomplete();
        }
        String result = request.result().trim().toUpperCase();
        if (!"SUCCESS".equals(result) && !"FAIL".equals(result)) {
            throw incomplete();
        }
        if (valueTooLong(request.eventId(), 64)
                || valueTooLong(request.eventType(), 64)
                || valueTooLong(request.module(), 32)
                || valueTooLong(request.action(), 64)
                || valueTooLong(request.objectType(), 32)
                || valueTooLong(request.objectId(), 64)) {
            throw incomplete();
        }
    }

    private Map<Long, AuditEvent> eventsByAuditId(List<AuditLog> rows) {
        if (rows.isEmpty()) {
            return Map.of();
        }
        List<Long> auditIds = rows.stream().map(AuditLog::getId).toList();
        List<AuditEvent> events = auditEventMapper.selectList(
                Wrappers.<AuditEvent>lambdaQuery().in(AuditEvent::getAuditId, auditIds)
        );
        Map<Long, AuditEvent> result = new HashMap<>();
        events.forEach(event -> result.put(event.getAuditId(), event));
        return result;
    }

    private AuditLogRecord toRecord(AuditLog row, AuditEvent event) {
        return new AuditLogRecord(
                row.getId(), row.getUserId(), row.getUsername(),
                event == null ? null : event.getEventId(),
                event == null ? null : event.getEventType(),
                row.getModule(), row.getAction(), row.getObjectType(), row.getObjectId(),
                parseJson(row.getBeforeJson()), parseJson(row.getAfterJson()),
                row.getResult(), row.getCreatedAt()
        );
    }

    private JsonNode parseJson(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        try {
            return objectMapper.readTree(value);
        } catch (Exception exception) {
            return TextNode.valueOf(value);
        }
    }

    private String toJson(Map<String, Object> value) {
        if (value == null) {
            return null;
        }
        try {
            return objectMapper.writeValueAsString(value);
        } catch (Exception exception) {
            throw new AuditException(AuditException.APPEND_FAILED, "审计写入失败");
        }
    }

    private String normalize(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    private boolean isBlank(String value) {
        return value == null || value.isBlank();
    }

    private boolean valueTooLong(String value, int max) {
        return value != null && value.trim().length() > max;
    }

    private AuditException invalidParam() {
        return new AuditException(AuditException.INVALID_PARAM, "参数错误");
    }

    private AuditException incomplete() {
        return new AuditException(AuditException.INCOMPLETE_EVENT, "审计事件字段不完整");
    }
}
