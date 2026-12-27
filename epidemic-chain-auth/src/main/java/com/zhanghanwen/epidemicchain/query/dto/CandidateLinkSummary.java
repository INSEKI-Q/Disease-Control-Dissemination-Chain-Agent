package com.zhanghanwen.epidemicchain.query.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public record CandidateLinkSummary(
        Long candidateId,
        String candidateNo,
        Long taskId,
        Long sourceCaseId,
        String sourceCaseNo,
        Long targetCaseId,
        String targetCaseNo,
        String relationType,
        String riskLevel,
        BigDecimal riskScore,
        Integer suggestedGeneration,
        LocalDateTime exposureStart,
        LocalDateTime exposureEnd,
        String status,
        Integer versionNo
) {
}
