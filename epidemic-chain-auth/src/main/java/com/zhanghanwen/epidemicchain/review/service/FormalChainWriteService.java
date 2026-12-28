package com.zhanghanwen.epidemicchain.review.service;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.zhanghanwen.epidemicchain.auth.security.LoginUser;
import com.zhanghanwen.epidemicchain.common.exception.ReviewException;
import com.zhanghanwen.epidemicchain.query.entity.CandidateLink;
import com.zhanghanwen.epidemicchain.query.entity.ConfirmedLink;
import com.zhanghanwen.epidemicchain.query.mapper.CandidateLinkMapper;
import com.zhanghanwen.epidemicchain.query.mapper.CaseReportMapper;
import com.zhanghanwen.epidemicchain.query.mapper.ConfirmedLinkMapper;
import com.zhanghanwen.epidemicchain.review.mapper.ExposureEventMapper;
import com.zhanghanwen.epidemicchain.review.mapper.VenueMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;

/**
 * 模块12 的正式链写入服务（独立 Spring Bean）。
 *
 * 只在 EXPERT APPROVE 的事务内由 ReviewService 调用，默认传播行为 REQUIRED，
 * 因此写 confirmed_link、更新候选状态、复核记录和审计日志属于同一个数据库事务。
 * 它不接受 Agent 的 confirmed_links 建议，只读 candidate_link 中已经过终审的候选。
 */
@Service
@RequiredArgsConstructor
public class FormalChainWriteService {

    private final CandidateLinkMapper candidateLinkMapper;
    private final ConfirmedLinkMapper confirmedLinkMapper;
    private final CaseReportMapper caseReportMapper;
    private final VenueMapper venueMapper;
    private final ExposureEventMapper exposureEventMapper;
    private final ReviewFieldValidator reviewFieldValidator;
    private final ReviewAuditService reviewAuditService;

    @Transactional
    public ConfirmedLink writeConfirmed(
            LoginUser operator,
            CandidateLink candidateAfterExpertApproval,
            ReviewFieldValidator.ExpertApprovePlan plan,
            Long initialReviewerId
    ) {
        CandidateLink candidate = candidateLinkMapper.selectById(candidateAfterExpertApproval.getId());
        if (candidate == null) {
            throw new ReviewException(ReviewException.NOT_FOUND, "候选链不存在");
        }
        if (!"EXPERT_APPROVED".equals(candidate.getStatus())) {
            throw new ReviewException(ReviewException.STATUS_NOT_ALLOWED, "状态不允许");
        }
        reviewFieldValidator.validateFinalCombination(candidate, plan);
        validateReferences(candidate, plan);

        Long existing = confirmedLinkMapper.selectCount(
                Wrappers.<ConfirmedLink>lambdaQuery()
                        .eq(ConfirmedLink::getSourceCandidateId, candidate.getId())
        );
        if (existing != null && existing > 0) {
            throw new ReviewException(ReviewException.STATUS_NOT_ALLOWED, "状态不允许");
        }

        ConfirmedLink confirmed = new ConfirmedLink();
        confirmed.setLinkNo(String.format("LINK-%06d", candidate.getId()));
        confirmed.setSourceCaseId(candidate.getSourceCaseId());
        confirmed.setTargetCaseId(candidate.getTargetCaseId());
        confirmed.setExposureEventId(plan.exposureEventId());
        confirmed.setRelationType(plan.relationType());
        confirmed.setGeneration(plan.generation());
        confirmed.setExposureStart(plan.exposureStart());
        confirmed.setExposureEnd(plan.exposureEnd());
        confirmed.setVenueId(plan.venueId());
        confirmed.setContactMode(plan.contactMode());
        confirmed.setDurationMinutes(plan.durationMinutes());
        confirmed.setFinalRiskLevel(plan.finalRiskLevel());
        confirmed.setEvidenceSummary(plan.evidenceSummary());
        confirmed.setSourceCandidateId(candidate.getId());
        confirmed.setConfirmedBy(initialReviewerId == null ? operator.getId() : initialReviewerId);
        confirmed.setExpertApprovedBy(operator.getId());
        confirmed.setConfirmedAt(LocalDateTime.now());
        confirmed.setVersionNo(1);
        confirmed.setStatus("ACTIVE");
        try {
            confirmedLinkMapper.insert(confirmed);
        } catch (DuplicateKeyException exception) {
            throw new ReviewException(ReviewException.STATUS_NOT_ALLOWED, "状态不允许");
        }

        int updated = candidateLinkMapper.update(
                null,
                Wrappers.<CandidateLink>update()
                        .eq("id", candidate.getId())
                        .eq("version_no", candidate.getVersionNo())
                        .eq("status", "EXPERT_APPROVED")
                        .set("status", "CONFIRMED")
                        .set("version_no", candidate.getVersionNo() + 1)
        );
        if (updated != 1) {
            throw new ReviewException(ReviewException.STATUS_NOT_ALLOWED, "状态不允许");
        }

        reviewAuditService.recordFormalWriteSuccess(operator, candidate, confirmed);
        return confirmed;
    }

    private void validateReferences(CandidateLink candidate, ReviewFieldValidator.ExpertApprovePlan plan) {
        if (candidate.getTargetCaseId() == null
                || caseReportMapper.selectById(candidate.getTargetCaseId()) == null) {
            throw invalid();
        }
        if (candidate.getSourceCaseId() != null
                && caseReportMapper.selectById(candidate.getSourceCaseId()) == null) {
            throw invalid();
        }
        if (plan.venueId() != null && venueMapper.selectById(plan.venueId()) == null) {
            throw invalid();
        }
        if (plan.exposureEventId() != null
                && exposureEventMapper.selectById(plan.exposureEventId()) == null) {
            throw invalid();
        }
    }

    private ReviewException invalid() {
        return new ReviewException(ReviewException.INVALID_ACTION_OR_FIELD, "动作或字段错误");
    }
}
