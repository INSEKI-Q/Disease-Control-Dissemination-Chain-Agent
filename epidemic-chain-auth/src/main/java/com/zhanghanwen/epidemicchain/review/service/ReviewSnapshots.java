package com.zhanghanwen.epidemicchain.review.service;

import com.zhanghanwen.epidemicchain.query.entity.CandidateLink;
import com.zhanghanwen.epidemicchain.query.entity.ConfirmedLink;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * review_record.after_json / audit_log.before_json 使用的关键字段快照。
 * 只放链路业务字段，不放敏感个人信息。
 */
public final class ReviewSnapshots {

    private ReviewSnapshots() {
    }

    public static Map<String, Object> candidate(CandidateLink link) {
        Map<String, Object> snapshot = new LinkedHashMap<>();
        snapshot.put("id", link.getId());
        snapshot.put("candidateNo", link.getCandidateNo());
        snapshot.put("sourceCaseId", link.getSourceCaseId());
        snapshot.put("targetCaseId", link.getTargetCaseId());
        snapshot.put("relationType", link.getRelationType());
        snapshot.put("riskLevel", link.getRiskLevel());
        snapshot.put("riskScore", link.getRiskScore());
        snapshot.put("suggestedGeneration", link.getSuggestedGeneration());
        snapshot.put("exposureStart", link.getExposureStart());
        snapshot.put("exposureEnd", link.getExposureEnd());
        snapshot.put("venueId", link.getVenueId());
        snapshot.put("evidenceJson", link.getEvidenceJson());
        snapshot.put("ruleHitsJson", link.getRuleHitsJson());
        snapshot.put("counterEvidenceJson", link.getCounterEvidenceJson());
        snapshot.put("modelReason", link.getModelReason());
        snapshot.put("modelConfidence", link.getModelConfidence());
        snapshot.put("status", link.getStatus());
        snapshot.put("versionNo", link.getVersionNo());
        return snapshot;
    }

    public static Map<String, Object> confirmed(ConfirmedLink link) {
        Map<String, Object> snapshot = new LinkedHashMap<>();
        snapshot.put("id", link.getId());
        snapshot.put("linkNo", link.getLinkNo());
        snapshot.put("sourceCaseId", link.getSourceCaseId());
        snapshot.put("targetCaseId", link.getTargetCaseId());
        snapshot.put("exposureEventId", link.getExposureEventId());
        snapshot.put("relationType", link.getRelationType());
        snapshot.put("generation", link.getGeneration());
        snapshot.put("exposureStart", link.getExposureStart());
        snapshot.put("exposureEnd", link.getExposureEnd());
        snapshot.put("venueId", link.getVenueId());
        snapshot.put("contactMode", link.getContactMode());
        snapshot.put("durationMinutes", link.getDurationMinutes());
        snapshot.put("finalRiskLevel", link.getFinalRiskLevel());
        snapshot.put("evidenceSummary", link.getEvidenceSummary());
        snapshot.put("sourceCandidateId", link.getSourceCandidateId());
        snapshot.put("confirmedBy", link.getConfirmedBy());
        snapshot.put("expertApprovedBy", link.getExpertApprovedBy());
        snapshot.put("confirmedAt", link.getConfirmedAt());
        snapshot.put("versionNo", link.getVersionNo());
        snapshot.put("status", link.getStatus());
        return snapshot;
    }
}
