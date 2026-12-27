package com.zhanghanwen.epidemicchain.auth.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.zhanghanwen.epidemicchain.auth.entity.AuditLog;
import com.zhanghanwen.epidemicchain.auth.mapper.AuditLogMapper;
import com.zhanghanwen.epidemicchain.auth.security.LoginUser;
import com.zhanghanwen.epidemicchain.auth.security.SecurityUtils;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.util.Map;

/**
 * 登录/退出与用户管理审计。审计日志只追加，不更新、不删除；
 * 登录失败记录使用 REQUIRES_NEW，避免因登录事务回滚而丢失。
 */
@Service
@RequiredArgsConstructor
public class AuditService {

    private final AuditLogMapper auditLogMapper;
    private final ObjectMapper objectMapper;

    // 登录成功时与 last_login_at 更新处于同一事务，避免外键检查对同一 sys_user 行产生跨事务锁等待。
    @Transactional(propagation = Propagation.REQUIRED)
    public void recordLoginSuccess(Long userId, String username) {
        append(userId, username, "LOGIN", "SUCCESS");
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void recordLoginFailure(Long userId, String username) {
        append(userId, username, "LOGIN", "FAIL");
    }

    @Transactional
    public void recordLogoutSuccess(Long userId, String username) {
        append(userId, username, "LOGOUT", "SUCCESS");
    }

    /**
     * 用户管理操作：user_id/username 记录操作人，object_id 记录被操作用户。
     * before/after 只记录业务字段，不包含密码哈希或明文。
     */
    @Transactional
    public void recordUserManagementSuccess(
            String action,
            Long targetUserId,
            String targetUsername,
            Map<String, Object> before,
            Map<String, Object> after
    ) {
        LoginUser operator = SecurityUtils.currentUser();
        AuditLog auditLog = new AuditLog();
        auditLog.setUserId(operator.getId());
        auditLog.setUsername(operator.getUsername());
        auditLog.setModule("USER_MGMT");
        auditLog.setAction(action);
        auditLog.setObjectType("USER");
        auditLog.setObjectId(targetUserId == null ? null : String.valueOf(targetUserId));
        auditLog.setBeforeJson(toJson(before));
        auditLog.setAfterJson(toJson(after));
        auditLog.setResult("SUCCESS");
        auditLogMapper.insert(auditLog);
    }

    /**
     * 导入模块审计：object_id 使用批次号。
     */
    @Transactional
    public void recordImportSuccess(String action, String batchNo, Map<String, Object> after) {
        LoginUser operator = SecurityUtils.currentUser();
        AuditLog auditLog = new AuditLog();
        auditLog.setUserId(operator.getId());
        auditLog.setUsername(operator.getUsername());
        auditLog.setModule("IMPORT");
        auditLog.setAction(action);
        auditLog.setObjectType("IMPORT_BATCH");
        auditLog.setObjectId(batchNo);
        auditLog.setAfterJson(toJson(after));
        auditLog.setResult("SUCCESS");
        auditLogMapper.insert(auditLog);
    }

    private void append(Long userId, String username, String action, String result) {
        AuditLog auditLog = new AuditLog();
        auditLog.setUserId(userId);
        auditLog.setUsername(username);
        auditLog.setModule("AUTH");
        auditLog.setAction(action);
        auditLog.setObjectType("USER");
        auditLog.setObjectId(userId == null ? null : String.valueOf(userId));
        auditLog.setResult(result);
        auditLogMapper.insert(auditLog);
    }

    private String toJson(Map<String, Object> value) {
        if (value == null) {
            return null;
        }
        try {
            return objectMapper.writeValueAsString(value);
        } catch (Exception exception) {
            return null;
        }
    }
}
