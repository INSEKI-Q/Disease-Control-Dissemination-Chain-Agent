package com.zhanghanwen.epidemicchain.review.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.zhanghanwen.epidemicchain.common.exception.ReviewException;
import com.zhanghanwen.epidemicchain.query.entity.CandidateLink;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeParseException;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * 模块12 的字段白名单与纯业务校验。
 *
 * 这里不查数据库：场所/暴露事件引用由 ReviewService 预取成 Map 后传进来。
 * 校验失败统一抛 ReviewException(REVIEW-4001)。
 */
@Component
@RequiredArgsConstructor
public class ReviewFieldValidator {

    public static final String MERGE_TARGET_FIELD = "merge_target_candidate_no";
    private static final ZoneId CHINA_ZONE = ZoneId.of("Asia/Shanghai");

    private static final Set<String> CANDIDATE_RELATION_TYPES = Set.of(
            "PERSON_TO_PERSON", "COMMON_EXPOSURE", "COINCIDENCE", "UNKNOWN"
    );
    private static final Set<String> CANDIDATE_RISK_LEVELS = Set.of(
            "HIGH", "GENERAL", "SUSPECTED_COINCIDENCE", "UNKNOWN"
    );
    private static final Set<String> FINAL_RELATION_TYPES = Set.of(
            "PERSON_TO_PERSON", "COMMON_EXPOSURE"
    );
    private static final Set<String> FINAL_RISK_LEVELS = Set.of("HIGH", "GENERAL");

    /**
     * 初审 MODIFY 可改的候选链业务字段。
     * 禁止 candidate_no、status、id/task_id、source_case_id/target_case_id、version_no、
     * created_at/updated_at 等主键、状态和审计字段。
     */
    public static final Set<String> INITIAL_EDITABLE_FIELDS = Set.of(
            "relation_type", "exposure_start", "exposure_end", "venue_code",
            "risk_level", "risk_score", "suggested_generation",
            "evidence_refs", "rule_hits", "counter_evidence",
            "model_reason", "model_confidence"
    );

    /**
     * 终审 APPROVE 可改的最终链字段。generation 是正式代次；
     * exposure_event_no 用于共同暴露；不允许修改来源/目标病例和状态。
     */
    public static final Set<String> EXPERT_APPROVE_EDITABLE_FIELDS = Set.of(
            "relation_type", "generation", "final_risk_level", "exposure_event_no",
            "exposure_start", "exposure_end", "venue_code",
            "contact_mode", "duration_minutes", "evidence_summary"
    );

    private final ObjectMapper objectMapper;

    /**
     * EXPERT APPROVE 的最终写入计划。candidateColumns 同步回写 candidate_link 的
     * 候选字段；其余字段用于新建 confirmed_link。
     */
    public record ExpertApprovePlan(
            Map<String, Object> candidateColumns,
            String relationType,
            Integer generation,
            String finalRiskLevel,
            LocalDateTime exposureStart,
            LocalDateTime exposureEnd,
            Long venueId,
            Long exposureEventId,
            String exposureEventNo,
            String evidenceSummary,
            String contactMode,
            Integer durationMinutes
    ) {
    }

    public void requireNoModifiedFields(Map<String, Object> fields) {
        if (fields != null && !fields.isEmpty()) {
            throw invalid();
        }
    }

    /**
     * 初审 MODIFY：校验并返回 candidate_link 列名 -> 新值的更新集。
     */
    public Map<String, Object> validateInitialModify(
            CandidateLink candidate,
            Map<String, Object> fields,
            Map<String, Long> venueIdsByCode
    ) {
        Map<String, Object> input = fields == null ? Map.of() : fields;
        if (input.isEmpty()) {
            throw invalid();
        }
        requireAllowedFields(input.keySet(), INITIAL_EDITABLE_FIELDS);

        Map<String, Object> columns = new LinkedHashMap<>();
        for (Map.Entry<String, Object> entry : input.entrySet()) {
            String field = entry.getKey();
            Object value = entry.getValue();
            switch (field) {
                case "relation_type" -> columns.put("relation_type", candidateRelation(value));
                case "exposure_start" ->
                        columns.put("exposure_start", nullableDateTime(value, field));
                case "exposure_end" ->
                        columns.put("exposure_end", nullableDateTime(value, field));
                case "venue_code" -> {
                    String code = nullableText(value, field);
                    if (code == null) {
                        columns.put("venue_id", null);
                    } else {
                        Long venueId = venueIdsByCode == null ? null : venueIdsByCode.get(code);
                        if (venueId == null) {
                            throw invalid();
                        }
                        columns.put("venue_id", venueId);
                    }
                }
                case "risk_level" -> columns.put("risk_level", candidateRiskLevel(value));
                case "risk_score" -> columns.put("risk_score", decimalRange(value, field, 0, 100));
                case "suggested_generation" -> columns.put(
                        "suggested_generation", nullableInteger(value, field, 1)
                );
                case "evidence_refs" -> columns.put("evidence_json", jsonArray(value, field, false));
                case "rule_hits" -> columns.put("rule_hits_json", jsonArray(value, field, true));
                case "counter_evidence" ->
                        columns.put("counter_evidence_json", jsonArray(value, field, true));
                case "model_reason" -> columns.put("model_reason", nullableText(value, field));
                case "model_confidence" -> columns.put(
                        "model_confidence", decimalRange(value, field, 0, 100)
                );
                default -> throw invalid();
            }
        }

        LocalDateTime effectiveStart = columns.containsKey("exposure_start")
                ? (LocalDateTime) columns.get("exposure_start") : candidate.getExposureStart();
        LocalDateTime effectiveEnd = columns.containsKey("exposure_end")
                ? (LocalDateTime) columns.get("exposure_end") : candidate.getExposureEnd();
        if (effectiveStart != null && effectiveEnd != null && effectiveStart.isAfter(effectiveEnd)) {
            throw invalid();
        }

        String effectiveRelation = columns.containsKey("relation_type")
                ? (String) columns.get("relation_type") : candidate.getRelationType();
        if (effectiveRelation == null || !CANDIDATE_RELATION_TYPES.contains(effectiveRelation)) {
            throw invalid();
        }
        String effectiveRisk = columns.containsKey("risk_level")
                ? (String) columns.get("risk_level") : candidate.getRiskLevel();
        if (effectiveRisk == null || !CANDIDATE_RISK_LEVELS.contains(effectiveRisk)) {
            throw invalid();
        }
        return columns;
    }

    /**
     * 初审 MERGE：只允许一个控制字段 merge_target_candidate_no，指向被合并到的候选链。
     */
    public String validateMerge(CandidateLink candidate, Map<String, Object> fields) {
        if (fields == null || fields.size() != 1
                || !fields.containsKey(MERGE_TARGET_FIELD)) {
            throw invalid();
        }
        String target = text(fields.get(MERGE_TARGET_FIELD), MERGE_TARGET_FIELD);
        if (target == null || target.length() > 64 || text(candidate.getCandidateNo(), "candidate_no").equals(target)) {
            throw invalid();
        }
        return target;
    }

    /**
     * 终审 APPROVE：将候选字段和终审覆盖字段合并，校验最终链业务规则，
     * 返回 FormalChainWriteService 要写入的完整最终字段计划。
     */
    public ExpertApprovePlan validateExpertApprove(
            CandidateLink candidate,
            Map<String, Object> fields,
            Map<String, Long> venueIdsByCode,
            Map<String, Long> exposureEventIdsByNo
    ) {
        Map<String, Object> input = fields == null ? Map.of() : fields;
        requireAllowedFields(input.keySet(), EXPERT_APPROVE_EDITABLE_FIELDS);

        String relationType = candidate.getRelationType();
        Integer generation = candidate.getSuggestedGeneration();
        String finalRiskLevel = candidate.getRiskLevel();
        LocalDateTime exposureStart = candidate.getExposureStart();
        LocalDateTime exposureEnd = candidate.getExposureEnd();
        Long venueId = candidate.getVenueId();
        Long exposureEventId = null;
        String exposureEventNo = null;
        String evidenceSummary = candidate.getModelReason();
        String contactMode = null;
        Integer durationMinutes = null;

        for (Map.Entry<String, Object> entry : input.entrySet()) {
            String field = entry.getKey();
            Object value = entry.getValue();
            switch (field) {
                case "relation_type" -> relationType = finalRelation(value);
                case "generation" -> generation = nullableInteger(value, field, 1);
                case "final_risk_level" -> finalRiskLevel = finalRiskLevel(value);
                case "exposure_event_no" -> {
                    String eventNo = nullableText(value, field);
                    exposureEventNo = eventNo;
                    if (eventNo == null) {
                        exposureEventId = null;
                    } else {
                        Long id = exposureEventIdsByNo == null
                                ? null : exposureEventIdsByNo.get(eventNo);
                        if (id == null) {
                            throw invalid();
                        }
                        exposureEventId = id;
                    }
                }
                case "exposure_start" -> exposureStart = nullableDateTime(value, field);
                case "exposure_end" -> exposureEnd = nullableDateTime(value, field);
                case "venue_code" -> {
                    String code = nullableText(value, field);
                    if (code == null) {
                        venueId = null;
                    } else {
                        Long id = venueIdsByCode == null ? null : venueIdsByCode.get(code);
                        if (id == null) {
                            throw invalid();
                        }
                        venueId = id;
                    }
                }
                case "contact_mode" ->
                        contactMode = limitedNullableText(value, field, 24);
                case "duration_minutes" ->
                        durationMinutes = nullableInteger(value, field, 0);
                case "evidence_summary" ->
                        evidenceSummary = limitedNullableText(value, field, 1000);
                default -> throw invalid();
            }
        }

        ExpertApprovePlan plan = new ExpertApprovePlan(
                new LinkedHashMap<>(),
                relationType,
                generation,
                finalRiskLevel,
                exposureStart,
                exposureEnd,
                venueId,
                exposureEventId,
                exposureEventNo,
                evidenceSummary,
                contactMode,
                durationMinutes
        );
        validateFinalCombination(candidate, plan);

        Map<String, Object> columns = plan.candidateColumns();
        columns.put("relation_type", relationType);
        columns.put("suggested_generation", generation);
        columns.put("risk_level", finalRiskLevel);
        columns.put("exposure_start", exposureStart);
        columns.put("exposure_end", exposureEnd);
        columns.put("venue_id", venueId);
        return plan;
    }

    /**
     * 正式写入前的再次校验：字段枚举、时间、来源/目标、共同暴露事件。
     */
    public void validateFinalCombination(CandidateLink candidate, ExpertApprovePlan plan) {
        if (plan == null || !FINAL_RELATION_TYPES.contains(plan.relationType())
                || !FINAL_RISK_LEVELS.contains(plan.finalRiskLevel())
                || plan.generation() == null || plan.generation() < 1) {
            throw invalid();
        }
        if (plan.exposureStart() != null && plan.exposureEnd() != null
                && plan.exposureStart().isAfter(plan.exposureEnd())) {
            throw invalid();
        }
        if (plan.evidenceSummary() == null || plan.evidenceSummary().isBlank()
                || plan.evidenceSummary().length() > 1000) {
            throw invalid();
        }
        Long targetId = candidate.getTargetCaseId();
        Long sourceId = candidate.getSourceCaseId();
        if (targetId == null) {
            throw invalid();
        }
        if (sourceId != null && sourceId.equals(targetId)) {
            throw invalid();
        }
        if ("PERSON_TO_PERSON".equals(plan.relationType())) {
            if (sourceId == null || plan.exposureEventId() != null) {
                throw invalid();
            }
        } else if ("COMMON_EXPOSURE".equals(plan.relationType())) {
            if (plan.exposureEventId() == null) {
                throw invalid();
            }
        }
        if (plan.contactMode() != null && plan.contactMode().length() > 24) {
            throw invalid();
        }
        if (plan.durationMinutes() != null && plan.durationMinutes() < 0) {
            throw invalid();
        }
    }

    private void requireAllowedFields(Set<String> actual, Set<String> allowed) {
        for (String field : actual) {
            if (field == null || !allowed.contains(field)) {
                throw invalid();
            }
        }
    }

    private String candidateRelation(Object value) {
        String relation = text(value, "relation_type");
        if (relation == null || !CANDIDATE_RELATION_TYPES.contains(relation)) {
            throw invalid();
        }
        return relation;
    }

    private String candidateRiskLevel(Object value) {
        String risk = text(value, "risk_level");
        if (risk == null || !CANDIDATE_RISK_LEVELS.contains(risk)) {
            throw invalid();
        }
        return risk;
    }

    private String finalRelation(Object value) {
        String relation = text(value, "relation_type");
        if (relation == null || !FINAL_RELATION_TYPES.contains(relation)) {
            throw invalid();
        }
        return relation;
    }

    private String finalRiskLevel(Object value) {
        String risk = text(value, "final_risk_level");
        if (risk == null || !FINAL_RISK_LEVELS.contains(risk)) {
            throw invalid();
        }
        return risk;
    }

    private LocalDateTime nullableDateTime(Object value, String field) {
        if (value == null) {
            return null;
        }
        if (!(value instanceof String raw) || raw.isBlank()) {
            throw invalid();
        }
        String text = raw.trim();
        try {
            return OffsetDateTime.parse(text)
                    .atZoneSameInstant(CHINA_ZONE).toLocalDateTime();
        } catch (DateTimeParseException ignored) {
            // 允许不带时区的本地时间（按数据库 DATETIME 比较）。
        }
        try {
            return LocalDateTime.parse(text);
        } catch (DateTimeParseException exception) {
            throw invalid();
        }
    }

    private Integer nullableInteger(Object value, String field, int minimum) {
        if (value == null) {
            return null;
        }
        if (!(value instanceof Number number) || value instanceof Boolean) {
            throw invalid();
        }
        try {
            int result = new BigDecimal(number.toString()).intValueExact();
            if (result < minimum) {
                throw invalid();
            }
            return result;
        } catch (ArithmeticException | NumberFormatException exception) {
            throw invalid();
        }
    }

    private BigDecimal decimalRange(
            Object value, String field, int minimum, int maximum
    ) {
        if (value == null) {
            return null;
        }
        if (!(value instanceof Number number) || value instanceof Boolean) {
            throw invalid();
        }
        try {
            BigDecimal result = new BigDecimal(number.toString());
            if (result.compareTo(BigDecimal.valueOf(minimum)) < 0
                    || result.compareTo(BigDecimal.valueOf(maximum)) > 0) {
                throw invalid();
            }
            return result;
        } catch (NumberFormatException exception) {
            throw invalid();
        }
    }

    private String text(Object value, String field) {
        if (value == null) {
            throw invalid();
        }
        if (!(value instanceof String raw)) {
            throw invalid();
        }
        String text = raw.trim();
        if (text.isEmpty()) {
            throw invalid();
        }
        return text;
    }

    private String nullableText(Object value, String field) {
        if (value == null) {
            return null;
        }
        if (!(value instanceof String raw)) {
            throw invalid();
        }
        String text = raw.trim();
        return text.isEmpty() ? null : text;
    }

    private String limitedNullableText(Object value, String field, int maxLength) {
        String text = nullableText(value, field);
        if (text != null && text.length() > maxLength) {
            throw invalid();
        }
        return text;
    }

    private String jsonArray(Object value, String field, boolean nullable) {
        if (value == null) {
            if (nullable) {
                return null;
            }
            throw invalid();
        }
        if (!(value instanceof List<?>)) {
            throw invalid();
        }
        try {
            return objectMapper.writeValueAsString(value);
        } catch (JsonProcessingException exception) {
            throw invalid();
        }
    }

    private ReviewException invalid() {
        return new ReviewException(ReviewException.INVALID_ACTION_OR_FIELD, "动作或字段错误");
    }
}
