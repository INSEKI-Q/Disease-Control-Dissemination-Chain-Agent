package com.zhanghanwen.epidemicchain.review.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.zhanghanwen.epidemicchain.auth.entity.AuditLog;
import com.zhanghanwen.epidemicchain.auth.mapper.AuditLogMapper;
import com.zhanghanwen.epidemicchain.auth.security.LoginUser;
import com.zhanghanwen.epidemicchain.common.exception.ReviewException;
import com.zhanghanwen.epidemicchain.query.entity.CandidateLink;
import com.zhanghanwen.epidemicchain.query.entity.ConfirmedLink;
import com.zhanghanwen.epidemicchain.review.dto.ReviewRequest;
import com.zhanghanwen.epidemicchain.review.entity.ReviewRecord;
import com.zhanghanwen.epidemicchain.review.mapper.ReviewRecordMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * 审核记录的追加写入。
 *
 * 成功记录与 ReviewService 在同一个事务；失败记录使用 REQUIRES_NEW，
 * 因为业务异常会让主事务回滚，但失败审核仍必须保留。
 */
@Service
@RequiredArgsConstructor
public class ReviewAuditService {

    private static final String MODULE = "REVIEW";
    private static final String OBJECT_TYPE = "CANDIDATE_LINK";

    private final ReviewRecordMapper reviewRecordMapper;
    private final AuditLogMapper auditLogMapper;
    private final ObjectMapper objectMapper;

    @Transactional(propagation = Propagation.MANDATORY)
    public ReviewRecord recordSuccess(
            LoginUser operator,
            CandidateLink candidate,
            String stage,
            String action,
            String comment,
            Map<String, Object> before,
            Map<String, Object> after
    ) {
        ReviewRecord record = new ReviewRecord();
        record.setObjectType(OBJECT_TYPE);
        record.setObjectId(candidate.getId());
        record.setStage(stage);
        record.setAction(action);
        record.setReviewerId(operator.getId());
        record.setComment(comment);
        record.setBeforeJson(toJson(before));
        record.setAfterJson(toJson(after));
        record.setResult("SUCCESS");
        reviewRecordMapper.insert(record);

        appendAudit(operator, stage, action, candidate.getId(), before, after, "SUCCESS");
        return record;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void recordFailure(
            LoginUser operator,
            ReviewRequest request,
            CandidateLink candidate,
            String errorCode,
            String errorMessage
    ) {
        if (operator == null) {
            return;
        }
        Map<String, Object> failure = new LinkedHashMap<>();
        failure.put("result", "FAIL");
        failure.put("errorCode", errorCode);
        failure.put("message", errorMessage);
        String stage = safeToken(request == null ? null : request.stage(), 16, "UNKNOWN");
        String action = safeToken(request == null ? null : request.action(), 24, "UNKNOWN");
        String comment = safeComment(request == null ? null : request.comment());
        Map<String, Object> before = candidate == null
                ? null : ReviewSnapshots.candidate(candidate);

        if (candidate != null) {
            ReviewRecord record = new ReviewRecord();
            record.setObjectType(OBJECT_TYPE);
            record.setObjectId(candidate.getId());
            record.setStage(stage);
            record.setAction(action);
            record.setReviewerId(operator.getId());
            record.setComment(comment);
            record.setBeforeJson(toJson(before));
            record.setAfterJson(toJson(failure));
            record.setResult("FAIL");
            reviewRecordMapper.insert(record);
        }
        String objectId = candidate == null
                ? (request == null ? null : trimToNull(request.candidateNo()))
                : String.valueOf(candidate.getId());
        String auditAction = candidate == null && (request == null || request.action() == null)
                ? "REVIEW_SUBMIT_FAILED" : "REVIEW_" + stage + "_" + action;
        appendAudit(operator, auditAction, objectId, before, failure, "FAIL");
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void recordFormalWriteSuccess(
            LoginUser operator,
            CandidateLink candidate,
            ConfirmedLink confirmed
    ) {
        AuditLog auditLog = new AuditLog();
        auditLog.setUserId(operator.getId());
        auditLog.setUsername(operator.getUsername());
        auditLog.setModule(MODULE);
        auditLog.setAction("WRITE_CONFIRMED_LINK");
        auditLog.setObjectType("CONFIRMED_LINK");
        auditLog.setObjectId(confirmed.getLinkNo());
        auditLog.setBeforeJson(toJson(ReviewSnapshots.candidate(candidate)));
        auditLog.setAfterJson(toJson(ReviewSnapshots.confirmed(confirmed)));
        auditLog.setResult("SUCCESS");
        auditLogMapper.insert(auditLog);
    }

    private void appendAudit(
            LoginUser operator,
            String stage,
            String action,
            Long candidateId,
            Map<String, Object> before,
            Map<String, Object> after,
            String result
    ) {
        AuditLog auditLog = new AuditLog();
        auditLog.setUserId(operator.getId());
        auditLog.setUsername(operator.getUsername());
        auditLog.setModule(MODULE);
        auditLog.setAction("REVIEW_" + stage + "_" + action);
        auditLog.setObjectType(OBJECT_TYPE);
        auditLog.setObjectId(candidateId == null ? null : String.valueOf(candidateId));
        auditLog.setBeforeJson(toJson(before));
        auditLog.setAfterJson(toJson(after));
        auditLog.setResult(result);
        auditLogMapper.insert(auditLog);
    }

    private void appendAudit(
            LoginUser operator,
            String auditAction,
            String objectId,
            Map<String, Object> before,
            Map<String, Object> after,
            String result
    ) {
        AuditLog auditLog = new AuditLog();
        auditLog.setUserId(operator.getId());
        auditLog.setUsername(operator.getUsername());
        auditLog.setModule(MODULE);
        auditLog.setAction(auditAction);
        auditLog.setObjectType(OBJECT_TYPE);
        auditLog.setObjectId(objectId);
        auditLog.setBeforeJson(toJson(before));
        auditLog.setAfterJson(toJson(after));
        auditLog.setResult(result);
        auditLogMapper.insert(auditLog);
    }

    private String toJson(Map<String, Object> value) {
        if (value == null) {
            return null;
        }
        try {
            return objectMapper.writeValueAsString(value);
        } catch (Exception exception) {
            throw new ReviewException(ReviewException.SAVE_FAILED, "审核保存失败");
        }
    }

    private String safeToken(String value, int maxLength, String fallback) {
        if (value == null || value.isBlank()) {
            return fallback;
        }
        String cleaned = value.trim().toUpperCase();
        return cleaned.length() <= maxLength ? cleaned : cleaned.substring(0, maxLength);
    }

    private String safeComment(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        if (trimmed.isEmpty()) {
            return null;
        }
        return trimmed.length() <= 500 ? trimmed : trimmed.substring(0, 500);
    }

    private String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
