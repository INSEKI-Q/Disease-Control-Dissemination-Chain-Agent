package com.zhanghanwen.epidemicchain.graph.service;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.zhanghanwen.epidemicchain.auth.security.LoginUser;
import com.zhanghanwen.epidemicchain.auth.security.SecurityUtils;
import com.zhanghanwen.epidemicchain.auth.service.PermissionChecker;
import com.zhanghanwen.epidemicchain.common.exception.AuthException;
import com.zhanghanwen.epidemicchain.common.exception.GraphException;
import com.zhanghanwen.epidemicchain.graph.dto.ChainGraphQueryRequest;
import com.zhanghanwen.epidemicchain.graph.dto.ChainGraphResponse;
import com.zhanghanwen.epidemicchain.query.entity.CandidateLink;
import com.zhanghanwen.epidemicchain.query.entity.CaseReport;
import com.zhanghanwen.epidemicchain.query.entity.ConfirmedLink;
import com.zhanghanwen.epidemicchain.query.mapper.CandidateLinkMapper;
import com.zhanghanwen.epidemicchain.query.mapper.ConfirmedLinkMapper;
import com.zhanghanwen.epidemicchain.query.service.CaseAccessService;
import com.zhanghanwen.epidemicchain.review.entity.ReviewRecord;
import com.zhanghanwen.epidemicchain.review.entity.Venue;
import com.zhanghanwen.epidemicchain.review.mapper.ReviewRecordMapper;
import com.zhanghanwen.epidemicchain.review.mapper.VenueMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * 模块13：传播链图谱查询。
 *
 * 节点是当前用户数据范围内的病例（CASE）；边同时区分：
 * - CANDIDATE：待审/初审通过/待补充/终审通过的候选链（虚线）
 * - CONFIRMED：ACTIVE 正式链（实线）
 * 候选链 CONFIRMED（已转正式）、REJECTED、MERGED 不重复出现在候选边中。
 * 已确认链只来自 confirmed_link，不来自 Agent 的 confirmed_links 建议。
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class ChainGraphService {

    private static final Set<String> GRAPH_CANDIDATE_STATUSES = Set.of(
            "PENDING_REVIEW", "INITIAL_APPROVED", "NEED_MORE_INFO", "EXPERT_APPROVED"
    );
    private static final Set<String> RISK_FILTER_VALUES = Set.of(
            "HIGH", "GENERAL", "SUSPECTED_COINCIDENCE", "UNKNOWN"
    );

    private final CandidateLinkMapper candidateLinkMapper;
    private final ConfirmedLinkMapper confirmedLinkMapper;
    private final CaseAccessService caseAccessService;
    private final PermissionChecker permissionChecker;
    private final VenueMapper venueMapper;
    private final ReviewRecordMapper reviewRecordMapper;
    private final ObjectMapper objectMapper;

    @Transactional(readOnly = true)
    public ChainGraphResponse queryChainGraph(ChainGraphQueryRequest request) {
        permissionChecker.requirePermission("query:read");
        LoginUser operator = SecurityUtils.currentUser();
        NormalizedQuery query = normalize(request);
        try {
            List<CaseReport> visibleCases = caseAccessService.visibleCases(operator);
            Map<Long, CaseReport> visibleById = new LinkedHashMap<>();
            for (CaseReport report : visibleCases) {
                visibleById.put(report.getId(), report);
            }
            CaseReport anchor = null;
            if (query.caseNo() != null) {
                anchor = visibleCases.stream()
                        .filter(report -> query.caseNo().equals(report.getCaseNo()))
                        .findFirst().orElse(null);
                if (anchor == null) {
                    log.warn("Chain graph empty: caseNo not found in data scope, operatorId={}, caseNo={}",
                            operator.getId(), query.caseNo());
                    return empty();
                }
            }

            Long venueIdFilter = null;
            if (query.venueCode() != null) {
                Venue venue = venueMapper.selectOne(
                        Wrappers.<Venue>lambdaQuery().eq(Venue::getVenueCode, query.venueCode())
                );
                if (venue == null) {
                    log.warn("Chain graph empty: venueCode not found, operatorId={}, venueCode={}",
                            operator.getId(), query.venueCode());
                    return empty();
                }
                venueIdFilter = venue.getId();
            }

            List<CandidateLink> candidates = candidateLinkMapper.selectList(null);
            List<ConfirmedLink> confirmed = confirmedLinkMapper.selectList(
                    Wrappers.<ConfirmedLink>lambdaQuery().eq(ConfirmedLink::getStatus, "ACTIVE")
            );
            Map<Long, CandidateLink> candidateById = new HashMap<>();
            for (CandidateLink candidate : candidates) {
                candidateById.put(candidate.getId(), candidate);
            }

            List<EdgeCandidate> edgeCandidates = new ArrayList<>();
            Set<Long> nodeIds = new HashSet<>();
            Set<Long> reviewCandidateIds = new HashSet<>();
            for (CandidateLink candidate : candidates) {
                if (!GRAPH_CANDIDATE_STATUSES.contains(candidate.getStatus())) {
                    continue;
                }
                if (!visibleById.containsKey(candidate.getTargetCaseId())) {
                    continue;
                }
                if (candidate.getSourceCaseId() != null
                        && !visibleById.containsKey(candidate.getSourceCaseId())) {
                    continue;
                }
                if (anchor != null && !touches(candidate.getSourceCaseId(),
                        candidate.getTargetCaseId(), anchor.getId())) {
                    continue;
                }
                if (!matches(query, candidate.getSuggestedGeneration(), candidate.getRiskLevel(),
                        candidate.getExposureStart(), candidate.getExposureEnd(),
                        candidate.getVenueId(), venueIdFilter)) {
                    continue;
                }
                edgeCandidates.add(EdgeCandidate.candidate(candidate));
                nodeIds.add(candidate.getTargetCaseId());
                if (candidate.getSourceCaseId() != null) {
                    nodeIds.add(candidate.getSourceCaseId());
                }
                reviewCandidateIds.add(candidate.getId());
            }
            for (ConfirmedLink link : confirmed) {
                if (!visibleById.containsKey(link.getTargetCaseId())) {
                    continue;
                }
                if (link.getSourceCaseId() != null
                        && !visibleById.containsKey(link.getSourceCaseId())) {
                    continue;
                }
                if (anchor != null && !touches(link.getSourceCaseId(),
                        link.getTargetCaseId(), anchor.getId())) {
                    continue;
                }
                if (!matches(query, link.getGeneration(), link.getFinalRiskLevel(),
                        link.getExposureStart(), link.getExposureEnd(),
                        link.getVenueId(), venueIdFilter)) {
                    continue;
                }
                edgeCandidates.add(EdgeCandidate.confirmed(link));
                nodeIds.add(link.getTargetCaseId());
                if (link.getSourceCaseId() != null) {
                    nodeIds.add(link.getSourceCaseId());
                }
                if (link.getSourceCandidateId() != null) {
                    reviewCandidateIds.add(link.getSourceCandidateId());
                }
            }
            if (anchor != null) {
                nodeIds.add(anchor.getId());
            }

            Map<Long, List<ReviewRecord>> reviewByCandidate = loadReviews(reviewCandidateIds);
            Map<Long, Venue> venueById = loadVenues(edgeCandidates);
            List<Map<String, Object>> edges = new ArrayList<>();
            for (EdgeCandidate item : edgeCandidates) {
                edges.add(toEdge(item, visibleById, candidateById, reviewByCandidate, venueById));
            }
            edges.sort(Comparator
                    .comparing((Map<String, Object> edge) -> String.valueOf(edge.get("edgeType")))
                    .thenComparing(edge -> String.valueOf(edge.get("sourceCaseNo")))
                    .thenComparing(edge -> String.valueOf(edge.get("targetCaseNo")))
                    .thenComparing(edge -> String.valueOf(edge.get("edgeId"))));

            List<Map<String, Object>> nodes = nodeIds.stream()
                    .map(visibleById::get)
                    .filter(java.util.Objects::nonNull)
                    .sorted(Comparator.comparing(CaseReport::getCaseNo))
                    .map(this::toNode)
                    .toList();
            if (edges.isEmpty()) {
                log.warn("Chain graph empty result: operatorId={}, caseNo={}",
                        operator.getId(), query.caseNo());
            }
            return new ChainGraphResponse(nodes, edges);
        } catch (GraphException | AuthException exception) {
            throw exception;
        } catch (RuntimeException exception) {
            log.error("Chain graph query failed: operatorId={}", operator.getId(), exception);
            throw new GraphException(GraphException.QUERY_FAILED, "图谱查询失败");
        }
    }

    private NormalizedQuery normalize(ChainGraphQueryRequest request) {
        ChainGraphQueryRequest safe = request == null
                ? new ChainGraphQueryRequest(null, null, null, null, null, null) : request;
        if (safe.generation() != null && safe.generation() < 1) {
            throw invalid();
        }
        if (safe.startTime() != null && safe.endTime() != null
                && safe.startTime().isAfter(safe.endTime())) {
            throw invalid();
        }
        String riskLevel = optional(safe.riskLevel());
        if (riskLevel != null) {
            riskLevel = riskLevel.toUpperCase(Locale.ROOT);
            if (!RISK_FILTER_VALUES.contains(riskLevel)) {
                throw invalid();
            }
        }
        return new NormalizedQuery(
                optional(safe.caseNo()), safe.generation(), safe.startTime(), safe.endTime(),
                optional(safe.venueCode()), riskLevel
        );
    }

    private boolean matches(
            NormalizedQuery query,
            Integer generation,
            String riskLevel,
            LocalDateTime exposureStart,
            LocalDateTime exposureEnd,
            Long venueId,
            Long venueIdFilter
    ) {
        if (query.generation() != null && !query.generation().equals(generation)) {
            return false;
        }
        if (query.riskLevel() != null
                && (riskLevel == null || !query.riskLevel().equals(riskLevel.toUpperCase(Locale.ROOT)))) {
            return false;
        }
        if (venueIdFilter != null && !venueIdFilter.equals(venueId)) {
            return false;
        }
        if (query.startTime() != null || query.endTime() != null) {
            if (exposureStart == null || exposureEnd == null) {
                return false;
            }
            if (query.startTime() != null && exposureEnd.isBefore(query.startTime())) {
                return false;
            }
            if (query.endTime() != null && exposureStart.isAfter(query.endTime())) {
                return false;
            }
        }
        return true;
    }

    private boolean touches(Long sourceId, Long targetId, Long anchorId) {
        return anchorId.equals(sourceId) || anchorId.equals(targetId);
    }

    private Map<Long, List<ReviewRecord>> loadReviews(Set<Long> candidateIds) {
        if (candidateIds.isEmpty()) {
            return Map.of();
        }
        List<ReviewRecord> records = reviewRecordMapper.selectList(
                Wrappers.<ReviewRecord>lambdaQuery()
                        .eq(ReviewRecord::getObjectType, "CANDIDATE_LINK")
                        .in(ReviewRecord::getObjectId, candidateIds)
                        .orderByAsc(ReviewRecord::getId)
        );
        Map<Long, List<ReviewRecord>> result = new HashMap<>();
        for (ReviewRecord record : records) {
            result.computeIfAbsent(record.getObjectId(), key -> new ArrayList<>()).add(record);
        }
        return result;
    }

    private Map<Long, Venue> loadVenues(List<EdgeCandidate> edges) {
        Set<Long> ids = new HashSet<>();
        for (EdgeCandidate edge : edges) {
            Long venueId = edge.venueId();
            if (venueId != null) {
                ids.add(venueId);
            }
        }
        if (ids.isEmpty()) {
            return Map.of();
        }
        Map<Long, Venue> result = new HashMap<>();
        for (Venue venue : venueMapper.selectBatchIds(ids)) {
            result.put(venue.getId(), venue);
        }
        return result;
    }

    private Map<String, Object> toNode(CaseReport report) {
        Map<String, Object> node = new LinkedHashMap<>();
        node.put("id", "CASE:" + report.getCaseNo());
        node.put("nodeId", "CASE:" + report.getCaseNo());
        node.put("nodeType", "CASE");
        node.put("label", report.getCaseNo());
        node.put("caseId", report.getId());
        node.put("caseNo", report.getCaseNo());
        node.put("caseType", report.getCaseType());
        node.put("clinicalSeverity", report.getClinicalSeverity());
        node.put("onsetAt", report.getOnsetAt());
        node.put("diagnosisAt", report.getDiagnosisAt());
        node.put("currentStatus", report.getCurrentStatus());
        node.put("regionCode", report.getRegionCode());
        node.put("dataStatus", report.getDataStatus());
        return node;
    }

    private Map<String, Object> toEdge(
            EdgeCandidate edge,
            Map<Long, CaseReport> visibleById,
            Map<Long, CandidateLink> candidateById,
            Map<Long, List<ReviewRecord>> reviewByCandidate,
            Map<Long, Venue> venueById
    ) {
        Map<String, Object> result = new LinkedHashMap<>();
        Long sourceId = edge.sourceCaseId();
        Long targetId = edge.targetCaseId();
        String sourceCaseNo = sourceId == null || visibleById.get(sourceId) == null
                ? null : visibleById.get(sourceId).getCaseNo();
        String targetCaseNo = visibleById.get(targetId) == null
                ? null : visibleById.get(targetId).getCaseNo();
        result.put("edgeId", edge.edgeId());
        result.put("edgeType", edge.edgeType());
        result.put("lineStyle", "CONFIRMED".equals(edge.edgeType()) ? "SOLID" : "DASHED");
        result.put("source", sourceCaseNo == null ? null : "CASE:" + sourceCaseNo);
        result.put("target", targetCaseNo == null ? null : "CASE:" + targetCaseNo);
        result.put("sourceCaseNo", sourceCaseNo);
        result.put("targetCaseNo", targetCaseNo);
        result.put("relationType", edge.relationType());
        result.put("generation", edge.generation());
        result.put("riskLevel", edge.riskLevel());
        result.put("exposureStart", edge.exposureStart());
        result.put("exposureEnd", edge.exposureEnd());
        Venue venue = edge.venueId() == null ? null : venueById.get(edge.venueId());
        result.put("venueCode", venue == null ? edge.venueCode() : venue.getVenueCode());
        result.put("venueName", venue == null ? null : venue.getVenueName());
        result.put("status", edge.status());
        result.put("versionNo", edge.versionNo());
        result.put("candidateNo", edge.candidateNo());
        result.put("linkNo", edge.linkNo());
        if ("CANDIDATE".equals(edge.edgeType())) {
            result.put("evidenceRefs", parseJson((String) edge.evidenceRefs()));
            result.put("ruleHits", parseJson((String) edge.ruleHits()));
            result.put("counterEvidence", parseJson((String) edge.counterEvidence()));
        } else {
            result.put("evidenceRefs", null);
            result.put("ruleHits", null);
            result.put("counterEvidence", null);
        }
        result.put("modelReason", edge.modelReason());
        result.put("evidenceSummary", edge.evidenceSummary());
        result.put("reviewRecords", reviewViews(edge.reviewCandidateId(), reviewByCandidate));
        return result;
    }

    private List<Map<String, Object>> reviewViews(
            Long candidateId, Map<Long, List<ReviewRecord>> reviewByCandidate
    ) {
        if (candidateId == null) {
            return List.of();
        }
        return reviewByCandidate.getOrDefault(candidateId, List.of()).stream()
                .map(record -> {
                    Map<String, Object> view = new LinkedHashMap<>();
                    view.put("reviewId", record.getId());
                    view.put("stage", record.getStage());
                    view.put("action", record.getAction());
                    view.put("reviewerId", record.getReviewerId());
                    view.put("comment", record.getComment());
                    view.put("result", record.getResult());
                    view.put("createdAt", record.getCreatedAt());
                    return view;
                })
                .toList();
    }

    private Object parseJson(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        try {
            return objectMapper.readValue(value, Object.class);
        } catch (Exception exception) {
            return value;
        }
    }

    private ChainGraphResponse empty() {
        return new ChainGraphResponse(List.of(), List.of());
    }

    private String optional(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    private GraphException invalid() {
        return new GraphException(GraphException.INVALID_PARAM, "参数错误");
    }

    private record NormalizedQuery(
            String caseNo,
            Integer generation,
            LocalDateTime startTime,
            LocalDateTime endTime,
            String venueCode,
            String riskLevel
    ) {
    }

    private record EdgeCandidate(
            String edgeId,
            String edgeType,
            Long sourceCaseId,
            Long targetCaseId,
            String candidateNo,
            String linkNo,
            String relationType,
            Integer generation,
            String riskLevel,
            LocalDateTime exposureStart,
            LocalDateTime exposureEnd,
            Long venueId,
            String venueCode,
            String status,
            Integer versionNo,
            String evidenceSummary,
            Object evidenceRefs,
            Object ruleHits,
            Object counterEvidence,
            String modelReason,
            Long reviewCandidateId
    ) {
        static EdgeCandidate candidate(CandidateLink link) {
            return new EdgeCandidate(
                    "CANDIDATE:" + link.getCandidateNo(), "CANDIDATE",
                    link.getSourceCaseId(), link.getTargetCaseId(),
                    link.getCandidateNo(), null, link.getRelationType(),
                    link.getSuggestedGeneration(), link.getRiskLevel(),
                    link.getExposureStart(), link.getExposureEnd(), link.getVenueId(), null,
                    link.getStatus(), link.getVersionNo(), null,
                    link.getEvidenceJson() == null ? null : link.getEvidenceJson(),
                    link.getRuleHitsJson(), link.getCounterEvidenceJson(),
                    link.getModelReason(), link.getId()
            );
        }

        static EdgeCandidate confirmed(ConfirmedLink link) {
            return new EdgeCandidate(
                    "CONFIRMED:" + link.getLinkNo(), "CONFIRMED",
                    link.getSourceCaseId(), link.getTargetCaseId(),
                    null, link.getLinkNo(), link.getRelationType(),
                    link.getGeneration(), link.getFinalRiskLevel(),
                    link.getExposureStart(), link.getExposureEnd(), link.getVenueId(), null,
                    link.getStatus(), link.getVersionNo(), link.getEvidenceSummary(),
                    null, null, null, null, link.getSourceCandidateId()
            );
        }
    }
}
