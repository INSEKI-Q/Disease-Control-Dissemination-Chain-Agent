package com.zhanghanwen.epidemicchain.audit.dto;

import java.util.Map;

/**
 * 模块15 append_audit_log 的 input。
 * eventId 可为空；非空时按 eventId 幂等。
 */
public record AuditAppendRequest(
        String eventId,
        String eventType,
        String module,
        String action,
        String objectType,
        String objectId,
        Map<String, Object> beforeJson,
        Map<String, Object> afterJson,
        Long operatorId,
        String result
) {
}
