package com.zhanghanwen.epidemicchain.query.dto;

import java.time.LocalDateTime;
import java.util.List;

/**
 * 查询列表中的病例摘要。sourceFiles、candidateLinks、confirmedLinks 分开返回，
 * 候选链和正式主链不混用；这里只返回脱敏摘要，不返回姓名/证件号/手机号/住址。
 */
public record CaseSearchRecord(
        Long caseId,
        String caseNo,
        String personCode,
        String caseType,
        String clinicalSeverity,
        LocalDateTime onsetAt,
        LocalDateTime consultAt,
        LocalDateTime diagnosisAt,
        LocalDateTime reportAt,
        LocalDateTime isolationStartAt,
        String currentStatus,
        Integer vaccineDoses,
        String regionCode,
        String dataStatus,
        Long sourceFileId,
        Long importBatchId,
        List<SourceFileSummary> sourceFiles,
        List<CandidateLinkSummary> candidateLinks,
        List<ConfirmedLinkSummary> confirmedLinks
) {
}
