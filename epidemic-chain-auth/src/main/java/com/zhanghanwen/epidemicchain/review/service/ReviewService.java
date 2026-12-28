package com.zhanghanwen.epidemicchain.review.service;

import com.baomidou.mybatisplus.core.conditions.update.UpdateWrapper;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.zhanghanwen.epidemicchain.auth.entity.SysUser;
import com.zhanghanwen.epidemicchain.auth.mapper.SysUserMapper;
import com.zhanghanwen.epidemicchain.auth.security.LoginUser;
import com.zhanghanwen.epidemicchain.auth.security.SecurityUtils;
import com.zhanghanwen.epidemicchain.auth.service.DataScope;
import com.zhanghanwen.epidemicchain.auth.service.DataScopeService;
import com.zhanghanwen.epidemicchain.auth.service.DataScopeType;
import com.zhanghanwen.epidemicchain.auth.service.PermissionChecker;
import com.zhanghanwen.epidemicchain.common.exception.AuthException;
import com.zhanghanwen.epidemicchain.common.exception.BizException;
import com.zhanghanwen.epidemicchain.common.exception.ReviewException;
import com.zhanghanwen.epidemicchain.importing.entity.ImportBatch;
import com.zhanghanwen.epidemicchain.importing.mapper.ImportBatchMapper;
import com.zhanghanwen.epidemicchain.query.entity.CandidateLink;
import com.zhanghanwen.epidemicchain.query.entity.CaseReport;
import com.zhanghanwen.epidemicchain.query.entity.ConfirmedLink;
import com.zhanghanwen.epidemicchain.query.mapper.CandidateLinkMapper;
import com.zhanghanwen.epidemicchain.query.mapper.CaseReportMapper;
import com.zhanghanwen.epidemicchain.review.dto.ReviewRequest;
import com.zhanghanwen.epidemicchain.review.dto.ReviewResponse;
import com.zhanghanwen.epidemicchain.review.entity.ReviewRecord;
import com.zhanghanwen.epidemicchain.review.entity.Venue;
import com.zhanghanwen.epidemicchain.review.entity.ExposureEvent;
import com.zhanghanwen.epidemicchain.review.mapper.ExposureEventMapper;
import com.zhanghanwen.epidemicchain.review.mapper.ReviewRecordMapper;
import com.zhanghanwen.epidemicchain.review.mapper.VenueMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

/**
 * 模块12：人工复核与审批。
 *
 * submit_review 在一个数据库事务内完成：
 *   当前用户 -> 阶段权限 -> 读取候选链 -> 数据范围 -> 状态机/字段白名单
 *   -> 候选链更新 -> review_record/audit_log -> 终审通过时 FormalChainWriteService。
 *
 * 权限、数据范围都使用模块1/2的 PermissionChecker、DataScopeService，
 * 不从请求体接收角色或权限 JSON；正式链只由 FormalChainWriteService 写入，
 * 不接受 Agent 的 confirmed_links 建议作为正式数据。
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class ReviewService {

    public static final String OBJECT_TYPE = "CANDIDATE_LINK";
    public static final String STAGE_INITIAL = "INITIAL";
    public static final String STAGE_EXPERT = "EXPERT";

    private static final Set<String> COMMENT_REQUIRED_ACTIONS = Set.of(
            "MODIFY", "REJECT", "NEED_MORE_INFO", "MERGE", "RETURN"
    );

    private final CandidateLinkMapper candidateLinkMapper;
    private final CaseReportMapper caseReportMapper;
    private final ImportBatchMapper importBatchMapper;
    private final SysUserMapper sysUserMapper;
    private final VenueMapper venueMapper;
    private final ExposureEventMapper exposureEventMapper;
    private final ReviewRecordMapper reviewRecordMapper;
    private final PermissionChecker permissionChecker;
    private final DataScopeService dataScopeService;
    private final ReviewFieldValidator reviewFieldValidator;
    private final InitialReviewHandler initialReviewHandler;
    private final ExpertReviewHandler expertReviewHandler;
    private final FormalChainWriteService formalChainWriteService;
    private final ReviewAuditService reviewAuditService;

    @Transactional
    public ReviewResponse submitReview(ReviewRequest request) {
        LoginUser operator = SecurityUtils.currentUser();
        CandidateLink candidate = null;
        try {
            NormalizedRequest normalized = normalizeRequest(request);
            permissionChecker.requirePermission(
                    STAGE_INITIAL.equals(normalized.stage())
                            ? "link:initial_review" : "link:final_approve"
            );
            candidate = findCandidate(normalized.candidateNo());
            requireDataScope(operator, candidate);
            if (normalized.versionNo() != null
                    && !normalized.versionNo().equals(candidate.getVersionNo())) {
                throw stateNotAllowed();
            }
            if (STAGE_INITIAL.equals(normalized.stage())) {
                return processInitial(operator, candidate, normalized);
            }
            return processExpert(operator, candidate, normalized);
        } catch (ReviewException | AuthException exception) {
            recordFailureSafely(operator, request, candidate,
                    exception.getBusinessCode(), exception.getMessage());
            throw exception;
        } catch (RuntimeException exception) {
            log.error("submit_review failed: operatorId={}, candidate={}",
                    operator.getId(), request == null ? null : request.candidateNo(), exception);
            recordFailureSafely(operator, request, candidate,
                    ReviewException.SAVE_FAILED, "审核保存失败");
            throw new ReviewException(ReviewException.SAVE_FAILED, "审核保存失败");
        }
    }

    private ReviewResponse processInitial(
            LoginUser operator,
            CandidateLink candidate,
            NormalizedRequest request
    ) {
        initialReviewHandler.requireAllowed(candidate.getStatus(), request.action());
        requireCommentIfNeeded(request.action(), request.comment());

        Map<String, Object> columns = new LinkedHashMap<>();
        String mergeTargetCandidateNo = null;
        if ("MODIFY".equals(request.action())) {
            if (request.fields().isEmpty()) {
                throw invalid();
            }
            columns = reviewFieldValidator.validateInitialModify(
                    candidate, request.fields(), venueIdsByCode(request.fields())
            );
        } else if ("MERGE".equals(request.action())) {
            mergeTargetCandidateNo = reviewFieldValidator.validateMerge(candidate, request.fields());
            CandidateLink target = candidateLinkMapper.selectOne(
                    Wrappers.<CandidateLink>lambdaQuery()
                            .eq(CandidateLink::getCandidateNo, mergeTargetCandidateNo)
            );
            if (target == null) {
                throw invalid();
            }
        } else {
            reviewFieldValidator.requireNoModifiedFields(request.fields());
        }

        String nextStatus = initialReviewHandler.nextStatus(request.action());
        Map<String, Object> before = ReviewSnapshots.candidate(candidate);
        if (!updateCandidate(candidate, nextStatus, columns)) {
            throw stateNotAllowed();
        }
        CandidateLink updated = candidateLinkMapper.selectById(candidate.getId());
        Map<String, Object> after = ReviewSnapshots.candidate(updated);
        if (mergeTargetCandidateNo != null) {
            after.put("mergeTargetCandidateNo", mergeTargetCandidateNo);
        }
        ReviewRecord record = reviewAuditService.recordSuccess(
                operator, updated, STAGE_INITIAL, request.action(),
                request.comment(), before, after
        );
        return new ReviewResponse(updated.getCandidateNo(), updated.getStatus(),
                record.getId(), null);
    }

    private ReviewResponse processExpert(
            LoginUser operator,
            CandidateLink candidate,
            NormalizedRequest request
    ) {
        expertReviewHandler.requireAllowed(candidate.getStatus(), request.action());
        requireCommentIfNeeded(request.action(), request.comment());
        Map<String, Object> before = ReviewSnapshots.candidate(candidate);

        if ("APPROVE".equals(request.action())) {
            ReviewFieldValidator.ExpertApprovePlan plan =
                    reviewFieldValidator.validateExpertApprove(
                            candidate,
                            request.fields(),
                            venueIdsByCode(request.fields()),
                            exposureEventIdsByNo(request.fields())
                    );
            ensureExistingVenue(plan.venueId());

            Long initialReviewerId = findLatestInitialReviewerId(candidate.getId());
            boolean highRisk = "HIGH".equals(plan.finalRiskLevel())
                    || "HIGH".equals(candidate.getRiskLevel());
            if (highRisk && (initialReviewerId == null
                    || Objects.equals(initialReviewerId, operator.getId()))) {
                throw stateNotAllowed();
            }

            if (!updateCandidate(candidate, "EXPERT_APPROVED", plan.candidateColumns())) {
                throw stateNotAllowed();
            }
            CandidateLink expertApproved = candidateLinkMapper.selectById(candidate.getId());
            ConfirmedLink confirmed = formalChainWriteService.writeConfirmed(
                    operator, expertApproved, plan, initialReviewerId
            );
            CandidateLink confirmedCandidate = candidateLinkMapper.selectById(candidate.getId());
            Map<String, Object> after = ReviewSnapshots.candidate(confirmedCandidate);
            after.put("confirmedLinkId", confirmed.getId());
            after.put("confirmedLinkNo", confirmed.getLinkNo());
            after.put("finalRiskLevel", plan.finalRiskLevel());
            after.put("generation", plan.generation());
            after.put("exposureEventId", plan.exposureEventId());
            after.put("evidenceSummary", plan.evidenceSummary());

            ReviewRecord record = reviewAuditService.recordSuccess(
                    operator, confirmedCandidate, STAGE_EXPERT, "APPROVE",
                    request.comment(), before, after
            );
            return new ReviewResponse(confirmedCandidate.getCandidateNo(),
                    confirmedCandidate.getStatus(), record.getId(), confirmed.getId());
        }

        reviewFieldValidator.requireNoModifiedFields(request.fields());
        String nextStatus = expertReviewHandler.nextStatus(request.action());
        if (!updateCandidate(candidate, nextStatus, Map.of())) {
            throw stateNotAllowed();
        }
        CandidateLink updated = candidateLinkMapper.selectById(candidate.getId());
        ReviewRecord record = reviewAuditService.recordSuccess(
                operator, updated, STAGE_EXPERT, request.action(), request.comment(),
                before, ReviewSnapshots.candidate(updated)
        );
        return new ReviewResponse(updated.getCandidateNo(), updated.getStatus(),
                record.getId(), null);
    }

    private CandidateLink findCandidate(String candidateNo) {
        CandidateLink candidate = candidateLinkMapper.selectOne(
                Wrappers.<CandidateLink>lambdaQuery()
                        .eq(CandidateLink::getCandidateNo, candidateNo)
        );
        if (candidate == null) {
            throw new ReviewException(ReviewException.NOT_FOUND, "候选链不存在");
        }
        return candidate;
    }

    /**
     * 数据范围必须覆盖候选链的来源、目标病例（来源为空时只看目标）。
     * REGION 按 case_report.region_code；ORG 按病例来源导入批次的上传人机构，
     * 与模块16综合查询使用同一套数据范围规则。
     */
    private void requireDataScope(LoginUser operator, CandidateLink candidate) {
        DataScope scope = dataScopeService.resolve(operator);
        if (scope.type() == DataScopeType.ALL) {
            return;
        }
        if (scope.type() == DataScopeType.NONE) {
            throw new AuthException(AuthException.FORBIDDEN, "无权限");
        }
        checkCaseInScope(operator, scope, candidate.getTargetCaseId());
        if (candidate.getSourceCaseId() != null) {
            checkCaseInScope(operator, scope, candidate.getSourceCaseId());
        }
    }

    private void checkCaseInScope(LoginUser operator, DataScope scope, Long caseId) {
        CaseReport report = caseId == null ? null : caseReportMapper.selectById(caseId);
        if (report == null) {
            throw new ReviewException(ReviewException.SAVE_FAILED, "审核保存失败");
        }
        String orgCode = null;
        if (scope.type() == DataScopeType.ORG && report.getImportBatchId() != null) {
            ImportBatch batch = importBatchMapper.selectById(report.getImportBatchId());
            if (batch != null && batch.getUploadedBy() != null) {
                SysUser uploader = sysUserMapper.selectById(batch.getUploadedBy());
                orgCode = uploader == null ? null : uploader.getOrgCode();
            }
        }
        if (!dataScopeService.canAccess(operator, orgCode, report.getRegionCode())) {
            throw new AuthException(AuthException.FORBIDDEN, "无权限");
        }
    }

    private Long findLatestInitialReviewerId(Long candidateId) {
        List<ReviewRecord> records = reviewRecordMapper.selectList(
                Wrappers.<ReviewRecord>lambdaQuery()
                        .eq(ReviewRecord::getObjectType, OBJECT_TYPE)
                        .eq(ReviewRecord::getObjectId, candidateId)
                        .eq(ReviewRecord::getStage, STAGE_INITIAL)
                        .in(ReviewRecord::getAction, "CONFIRM", "MODIFY")
                        .eq(ReviewRecord::getResult, "SUCCESS")
                        .orderByDesc(ReviewRecord::getId)
        );
        return records.isEmpty() ? null : records.get(0).getReviewerId();
    }

    private void ensureExistingVenue(Long venueId) {
        if (venueId != null && venueMapper.selectById(venueId) == null) {
            throw invalid();
        }
    }

    private Map<String, Long> venueIdsByCode(Map<String, Object> fields) {
        Object value = fields == null ? null : fields.get("venue_code");
        if (!(value instanceof String raw) || raw.isBlank()) {
            return Map.of();
        }
        String venueCode = raw.trim();
        Venue venue = venueMapper.selectOne(
                Wrappers.<Venue>lambdaQuery().eq(Venue::getVenueCode, venueCode)
        );
        return venue == null ? Map.of() : Map.of(venueCode, venue.getId());
    }

    private Map<String, Long> exposureEventIdsByNo(Map<String, Object> fields) {
        Object value = fields == null ? null : fields.get("exposure_event_no");
        if (!(value instanceof String raw) || raw.isBlank()) {
            return Map.of();
        }
        String eventNo = raw.trim();
        ExposureEvent event = exposureEventMapper.selectOne(
                Wrappers.<ExposureEvent>lambdaQuery().eq(ExposureEvent::getEventNo, eventNo)
        );
        return event == null ? Map.of() : Map.of(eventNo, event.getId());
    }

    /**
     * 乐观并发更新：条件包含 id、当前 version_no 和当前 status。
     * 任何审阅者修改后版本递增；使用过期版本或状态被并发改动时更新 0 行 -> REVIEW-4091。
     */
    private boolean updateCandidate(
            CandidateLink candidate,
            String nextStatus,
            Map<String, Object> columns
    ) {
        UpdateWrapper<CandidateLink> wrapper = Wrappers.<CandidateLink>update()
                .eq("id", candidate.getId())
                .eq("version_no", candidate.getVersionNo())
                .eq("status", candidate.getStatus());
        if (columns != null) {
            for (Map.Entry<String, Object> entry : columns.entrySet()) {
                wrapper.set(entry.getKey(), entry.getValue());
            }
        }
        wrapper.set("status", nextStatus)
                .set("version_no", candidate.getVersionNo() + 1);
        return candidateLinkMapper.update(null, wrapper) == 1;
    }

    private NormalizedRequest normalizeRequest(ReviewRequest request) {
        if (request == null) {
            throw invalid();
        }
        String candidateNo = request.candidateNo() == null
                ? null : request.candidateNo().trim();
        if (candidateNo == null || candidateNo.isEmpty() || candidateNo.length() > 64) {
            throw invalid();
        }
        String stage = request.stage() == null
                ? null : request.stage().trim().toUpperCase(Locale.ROOT);
        if (!STAGE_INITIAL.equals(stage) && !STAGE_EXPERT.equals(stage)) {
            throw invalid();
        }
        String action = request.action() == null
                ? null : request.action().trim().toUpperCase(Locale.ROOT);
        if (action == null || action.isEmpty()) {
            throw invalid();
        }
        String comment = request.comment() == null ? null : request.comment().trim();
        if (comment != null && comment.length() > 500) {
            throw invalid();
        }
        if (request.versionNo() != null && request.versionNo() < 1) {
            throw invalid();
        }
        Map<String, Object> fields = request.modifiedFields() == null
                ? Map.of() : new LinkedHashMap<>(request.modifiedFields());
        return new NormalizedRequest(candidateNo, stage, action, fields, comment, request.versionNo());
    }

    private void requireCommentIfNeeded(String action, String comment) {
        if (COMMENT_REQUIRED_ACTIONS.contains(action)
                && (comment == null || comment.isBlank())) {
            throw invalid();
        }
    }

    private void recordFailureSafely(
            LoginUser operator,
            ReviewRequest request,
            CandidateLink candidate,
            String code,
            String message
    ) {
        try {
            reviewAuditService.recordFailure(operator, request, candidate, code, message);
        } catch (RuntimeException loggingException) {
            log.error("record review failure audit failed", loggingException);
        }
    }

    private ReviewException invalid() {
        return new ReviewException(ReviewException.INVALID_ACTION_OR_FIELD, "动作或字段错误");
    }

    private ReviewException stateNotAllowed() {
        return new ReviewException(ReviewException.STATUS_NOT_ALLOWED, "状态不允许");
    }

    private record NormalizedRequest(
            String candidateNo,
            String stage,
            String action,
            Map<String, Object> fields,
            String comment,
            Integer versionNo
    ) {
    }
}
