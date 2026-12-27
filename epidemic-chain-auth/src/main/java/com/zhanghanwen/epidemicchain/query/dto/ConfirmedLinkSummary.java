package com.zhanghanwen.epidemicchain.query.dto;

import java.time.LocalDateTime;

public record ConfirmedLinkSummary(
        Long confirmedLinkId,
        String linkNo,
        Long sourceCaseId,
        String sourceCaseNo,
        Long targetCaseId,
        String targetCaseNo,
        String relationType,
        Integer generation,
        LocalDateTime exposureStart,
        LocalDateTime exposureEnd,
        String finalRiskLevel,
        String status,
        Integer versionNo
) {
}
