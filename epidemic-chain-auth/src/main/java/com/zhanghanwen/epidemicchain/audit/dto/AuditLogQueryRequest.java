package com.zhanghanwen.epidemicchain.audit.dto;

import java.time.LocalDateTime;

/**
 * 模块15 query_audit_logs 的 input。
 */
public record AuditLogQueryRequest(
        Long userId,
        String module,
        LocalDateTime startTime,
        LocalDateTime endTime,
        Integer page,
        Integer size
) {
}
