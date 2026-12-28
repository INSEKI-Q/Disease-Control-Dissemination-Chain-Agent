package com.zhanghanwen.epidemicchain.audit.dto;

import com.fasterxml.jackson.databind.JsonNode;

import java.time.LocalDateTime;

/**
 * 模块15 query_audit_logs 返回的一条审计记录。
 */
public record AuditLogRecord(
        Long id,
        Long userId,
        String username,
        String eventId,
        String eventType,
        String module,
        String action,
        String objectType,
        String objectId,
        JsonNode beforeJson,
        JsonNode afterJson,
        String result,
        LocalDateTime createdAt
) {
}
