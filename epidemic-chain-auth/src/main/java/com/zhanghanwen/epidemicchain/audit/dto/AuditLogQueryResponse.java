package com.zhanghanwen.epidemicchain.audit.dto;

import java.util.List;

public record AuditLogQueryResponse(
        List<AuditLogRecord> records,
        long total
) {
}
