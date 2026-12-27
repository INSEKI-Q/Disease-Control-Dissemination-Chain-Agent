package com.zhanghanwen.epidemicchain.auth.service;

import com.zhanghanwen.epidemicchain.auth.entity.AuditLog;
import com.zhanghanwen.epidemicchain.auth.mapper.AuditLogMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * 登录/退出审计。审计日志只追加，不更新、不删除；失败记录使用 REQUIRES_NEW，避免因登录事务回滚而丢失。
 */
@Service
@RequiredArgsConstructor
public class AuditService {

    private final AuditLogMapper auditLogMapper;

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
}
