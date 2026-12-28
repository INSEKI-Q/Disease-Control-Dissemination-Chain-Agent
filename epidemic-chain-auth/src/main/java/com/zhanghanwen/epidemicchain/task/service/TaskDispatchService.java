package com.zhanghanwen.epidemicchain.task.service;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.zhanghanwen.epidemicchain.audit.service.AuditLogService;
import com.zhanghanwen.epidemicchain.auth.entity.SysUser;
import com.zhanghanwen.epidemicchain.auth.mapper.SysUserMapper;
import com.zhanghanwen.epidemicchain.auth.security.LoginUser;
import com.zhanghanwen.epidemicchain.auth.security.SecurityUtils;
import com.zhanghanwen.epidemicchain.auth.service.PermissionChecker;
import com.zhanghanwen.epidemicchain.common.exception.AuthException;
import com.zhanghanwen.epidemicchain.common.exception.TaskNoticeException;
import com.zhanghanwen.epidemicchain.query.entity.CandidateLink;
import com.zhanghanwen.epidemicchain.query.mapper.CandidateLinkMapper;
import com.zhanghanwen.epidemicchain.query.service.CaseAccessService;
import com.zhanghanwen.epidemicchain.task.dto.DispatchVerificationTaskRequest;
import com.zhanghanwen.epidemicchain.task.dto.DispatchVerificationTaskResponse;
import com.zhanghanwen.epidemicchain.task.entity.SuspicionItem;
import com.zhanghanwen.epidemicchain.task.entity.VerificationTask;
import com.zhanghanwen.epidemicchain.task.mapper.SuspicionItemMapper;
import com.zhanghanwen.epidemicchain.task.mapper.VerificationTaskMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

/**
 * 模块14 任务分配器：把疑点派发为核查任务，并生成站内待办通知。
 * 权限：研判复核人员 link:initial_review 或专家/科室负责人 link:final_approve。
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class TaskDispatchService {

    private final SuspicionItemMapper suspicionItemMapper;
    private final VerificationTaskMapper verificationTaskMapper;
    private final CandidateLinkMapper candidateLinkMapper;
    private final SysUserMapper sysUserMapper;
    private final PermissionChecker permissionChecker;
    private final CaseAccessService caseAccessService;
    private final NotificationService notificationService;
    private final AuditLogService auditLogService;

    @Transactional
    public DispatchVerificationTaskResponse dispatchVerificationTask(
            DispatchVerificationTaskRequest request
    ) {
        LoginUser operator = SecurityUtils.currentUser();
        if (!permissionChecker.hasPermission("link:initial_review")
                && !permissionChecker.hasPermission("link:final_approve")) {
            throw new AuthException(AuthException.FORBIDDEN, "无权限");
        }
        validateRequest(request);
        try {
            SuspicionItem suspicion = suspicionItemMapper.selectOne(
                    Wrappers.<SuspicionItem>lambdaQuery()
                            .eq(SuspicionItem::getSuspicionNo, request.suspicionNo().trim())
            );
            if (suspicion == null) {
                throw new TaskNoticeException(TaskNoticeException.SUSPICION_NOT_FOUND, "疑点不存在");
            }
            CandidateLink candidate = candidateLinkMapper.selectById(suspicion.getCandidateLinkId());
            if (candidate == null) {
                throw new TaskNoticeException(TaskNoticeException.DISPATCH_FAILED, "任务派发失败");
            }
            if (!caseAccessService.canAccessCandidate(operator, candidate)) {
                throw new AuthException(AuthException.FORBIDDEN, "无权限");
            }
            SysUser assignee = sysUserMapper.selectById(request.assigneeId());
            if (assignee == null || !"ACTIVE".equals(assignee.getStatus())) {
                throw new TaskNoticeException(TaskNoticeException.INVALID_PARAM, "参数错误");
            }
            Long existing = verificationTaskMapper.selectCount(
                    Wrappers.<VerificationTask>lambdaQuery()
                            .eq(VerificationTask::getSuspicionId, suspicion.getId())
            );
            if (existing != null && existing > 0) {
                throw new TaskNoticeException(TaskNoticeException.DUPLICATE_TASK, "重复任务");
            }

            VerificationTask task = new VerificationTask();
            task.setTaskNo(newTaskNo());
            task.setSuspicionId(suspicion.getId());
            task.setContent(request.content().trim());
            task.setPriority(priorityOf(suspicion.getSeverity()));
            task.setAssigneeId(request.assigneeId());
            task.setDueDate(request.dueDate());
            task.setStatus("PENDING");
            task.setCreatedBy(operator.getId());
            try {
                verificationTaskMapper.insert(task);
            } catch (DuplicateKeyException exception) {
                throw new TaskNoticeException(TaskNoticeException.DUPLICATE_TASK, "重复任务");
            }
            suspicionItemMapper.update(
                    null,
                    Wrappers.<SuspicionItem>update()
                            .eq("id", suspicion.getId())
                            .set("status", "VERIFICATION_PENDING")
            );
            notificationService.createTaskAssignedNotification(task);

            Map<String, Object> after = new LinkedHashMap<>();
            after.put("taskNo", task.getTaskNo());
            after.put("taskStatus", task.getStatus());
            after.put("suspicionNo", suspicion.getSuspicionNo());
            after.put("assigneeId", task.getAssigneeId());
            after.put("dueDate", task.getDueDate());
            after.put("priority", task.getPriority());
            after.put("content", task.getContent());
            auditLogService.appendInternal(
                    operator, "TASK_DISPATCHED", "TASK", "DISPATCH_VERIFICATION_TASK",
                    "VERIFICATION_TASK", task.getTaskNo(), null, after, "SUCCESS"
            );
            return new DispatchVerificationTaskResponse(task.getTaskNo(), task.getStatus());
        } catch (TaskNoticeException | AuthException exception) {
            throw exception;
        } catch (RuntimeException exception) {
            log.error("Verification task dispatch failed: operatorId={}, suspicionNo={}",
                    operator.getId(), request.suspicionNo(), exception);
            throw new TaskNoticeException(TaskNoticeException.DISPATCH_FAILED, "任务派发失败");
        }
    }

    private void validateRequest(DispatchVerificationTaskRequest request) {
        if (request == null
                || request.suspicionNo() == null || request.suspicionNo().isBlank()
                || request.suspicionNo().trim().length() > 64
                || request.content() == null || request.content().isBlank()
                || request.content().trim().length() > 1000
                || request.assigneeId() == null || request.assigneeId() <= 0
                || request.dueDate() == null
                || !request.dueDate().isAfter(LocalDateTime.now())) {
            throw new TaskNoticeException(TaskNoticeException.INVALID_PARAM, "参数错误");
        }
    }

    private String priorityOf(String severity) {
        if (severity == null) {
            return "NORMAL";
        }
        return switch (severity.trim().toUpperCase()) {
            case "HIGH", "CRITICAL" -> "HIGH";
            case "LOW" -> "LOW";
            default -> "NORMAL";
        };
    }

    private String newTaskNo() {
        return "VT-" + UUID.randomUUID().toString().replace("-", "").substring(0, 16).toUpperCase();
    }
}
