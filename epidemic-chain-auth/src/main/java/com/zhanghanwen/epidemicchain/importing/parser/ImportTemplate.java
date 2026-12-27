package com.zhanghanwen.epidemicchain.importing.parser;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

/**
 * 文档“输入文件多模块数据字典”中的七类数据及其固定模板。
 *
 * 模板列优先使用文档中的英文字段名，同时兼容旁注中的中文名称。
 * 这里只检查“表头是否齐全”，不做业务规则清洗/校验（属于模块4）。
 */
public enum ImportTemplate {

    PERSON(
            "person",
            "人员表",
            List.of("person", "person_table", "人员", "人员表", "人员信息"),
            List.of("person_code", "sex", "age", "occupation", "region_code")
    ),
    CASE(
            "case",
            "病例个案表",
            List.of("case", "case_report", "case_table", "病例", "病例表", "病例个案表", "病例信息"),
            List.of("case_no", "case_type", "clinical_severity", "onset_at", "diagnosis_at",
                    "isolation_start_at", "current_status")
    ),
    VENUE(
            "venue",
            "场所表",
            List.of("venue", "venue_table", "场所", "场所表", "场所台账"),
            List.of("venue_code", "venue_name", "venue_type", "address", "indoor_outdoor",
                    "area_sqm", "ventilation")
    ),
    TRACK(
            "track",
            "活动轨迹表",
            List.of("track", "activity_track", "track_table", "轨迹", "轨迹表", "活动轨迹表"),
            List.of("track_no", "person_code", "person_role", "start_at", "end_at", "time_precision",
                    "venue_code", "activity", "mask_status", "companions", "evidence_type", "certainty")
    ),
    CONTACT(
            "contact",
            "密切接触记录表",
            List.of("contact", "contact_record", "contact_table", "密接", "密接表", "密切接触记录表",
                    "密切接触者"),
            List.of("contact_no", "case_no", "person_code", "relation", "exposure_start", "exposure_end",
                    "venue_code", "contact_mode", "duration_minutes", "mask_status")
    ),
    LAB(
            "lab",
            "采样检测结果表",
            List.of("lab", "lab_result", "lab_table", "检测", "检测表", "采样检测结果表", "采样检测"),
            List.of("sample_no", "person_code", "venue_code", "sample_type", "sample_time", "result", "ct_value")
    ),
    EPI(
            "epi",
            "流调笔录表",
            List.of("epi", "epi_record", "epi_table", "笔录", "笔录表", "流调笔录表", "流调笔录"),
            List.of("case_no", "record_type", "interview_at", "paragraph_no", "text")
    );

    private static final Map<String, ImportTemplate> BY_SHEET_NAME = new LinkedHashMap<>();
    private static final Map<String, List<String>> FIELD_ALIASES = Map.ofEntries(
            Map.entry("person_code", List.of("人员业务编号", "人员编号", "接触人员")),
            Map.entry("sex", List.of("性别")),
            Map.entry("age", List.of("年龄")),
            Map.entry("occupation", List.of("职业")),
            Map.entry("region_code", List.of("辖区编码")),
            Map.entry("case_no", List.of("病例编号", "指示病例")),
            Map.entry("case_type", List.of("病例类型")),
            Map.entry("clinical_severity", List.of("临床分型")),
            Map.entry("onset_at", List.of("发病时间")),
            Map.entry("diagnosis_at", List.of("诊断时间")),
            Map.entry("isolation_start_at", List.of("隔离开始时间")),
            Map.entry("current_status", List.of("当前状态")),
            Map.entry("venue_code", List.of("场所编码", "场所编号")),
            Map.entry("venue_name", List.of("场所名称")),
            Map.entry("venue_type", List.of("场所类型")),
            Map.entry("address", List.of("地址")),
            Map.entry("indoor_outdoor", List.of("室内外")),
            Map.entry("area_sqm", List.of("面积")),
            Map.entry("ventilation", List.of("通风")),
            Map.entry("track_no", List.of("轨迹编号")),
            Map.entry("person_role", List.of("人员角色")),
            Map.entry("start_at", List.of("开始时间")),
            Map.entry("end_at", List.of("结束时间")),
            Map.entry("time_precision", List.of("时间精度")),
            Map.entry("activity", List.of("活动")),
            Map.entry("mask_status", List.of("口罩情况")),
            Map.entry("companions", List.of("同行人员")),
            Map.entry("evidence_type", List.of("证据类型")),
            Map.entry("certainty", List.of("确定性")),
            Map.entry("contact_no", List.of("接触记录编号")),
            Map.entry("relation", List.of("关系")),
            Map.entry("exposure_start", List.of("暴露开始")),
            Map.entry("exposure_end", List.of("暴露结束")),
            Map.entry("contact_mode", List.of("接触方式")),
            Map.entry("duration_minutes", List.of("时长")),
            Map.entry("sample_no", List.of("样本编号")),
            Map.entry("sample_type", List.of("样本类型")),
            Map.entry("sample_time", List.of("采样时间")),
            Map.entry("result", List.of("结果")),
            Map.entry("ct_value", List.of("Ct值", "ct值")),
            Map.entry("record_type", List.of("记录类型")),
            Map.entry("interview_at", List.of("访谈时间")),
            Map.entry("paragraph_no", List.of("段落编号")),
            Map.entry("text", List.of("文本"))
    );

    static {
        for (ImportTemplate template : values()) {
            for (String sheetName : template.sheetNames) {
                BY_SHEET_NAME.put(normalize(sheetName), template);
            }
        }
    }

    private final String code;
    private final String label;
    private final List<String> sheetNames;
    private final List<String> requiredColumns;

    ImportTemplate(String code, String label, List<String> sheetNames, List<String> requiredColumns) {
        this.code = code;
        this.label = label;
        this.sheetNames = sheetNames;
        this.requiredColumns = requiredColumns;
    }

    public String code() {
        return code;
    }

    public String label() {
        return label;
    }

    public List<String> requiredColumns() {
        return requiredColumns;
    }

    public static Optional<ImportTemplate> fromSheetName(String sheetName) {
        return Optional.ofNullable(BY_SHEET_NAME.get(normalize(sheetName)));
    }

    /**
     * 按表头推断模板：要求所有 requiredColumns 都能找到（英文或中文列名）。
     */
    public static Optional<HeaderMapping> inferByHeaders(List<String> headers) {
        List<HeaderMapping> candidates = new ArrayList<>();
        for (ImportTemplate template : values()) {
            HeaderMapping mapping = template.mapHeader(headers);
            if (mapping.missingColumns().isEmpty()) {
                candidates.add(mapping);
            }
        }
        if (candidates.isEmpty()) {
            return Optional.empty();
        }
        candidates.sort((left, right) ->
                Integer.compare(right.template().requiredColumns().size(), left.template().requiredColumns().size()));
        return Optional.of(candidates.get(0));
    }

    public HeaderMapping mapHeader(List<String> headers) {
        Map<String, Integer> matchedIndexes = new LinkedHashMap<>();
        for (int i = 0; i < headers.size(); i++) {
            String header = headers.get(i);
            for (String field : requiredColumns) {
                if (matchesField(field, header)) {
                    matchedIndexes.putIfAbsent(field, i);
                    break;
                }
            }
        }
        List<String> missing = requiredColumns.stream()
                .filter(field -> !matchedIndexes.containsKey(field))
                .toList();
        return new HeaderMapping(this, matchedIndexes, missing);
    }

    public String canonicalField(String rawHeader) {
        for (String field : requiredColumns) {
            if (matchesField(field, rawHeader)) {
                return field;
            }
        }
        return null;
    }

    private boolean matchesField(String field, String rawHeader) {
        String normalized = normalize(rawHeader);
        if (normalized.equals(normalize(field))) {
            return true;
        }
        for (String alias : FIELD_ALIASES.getOrDefault(field, List.of())) {
            if (normalized.equals(normalize(alias))) {
                return true;
            }
        }
        return false;
    }

    public static String normalize(String value) {
        if (value == null) {
            return "";
        }
        String normalized = value.replace("\uFEFF", "").trim().toLowerCase(Locale.ROOT);
        normalized = normalized.replaceAll("\\s+", "");
        int chineseParen = normalized.indexOf('（');
        if (chineseParen >= 0) {
            normalized = normalized.substring(0, chineseParen);
        }
        int englishParen = normalized.indexOf('(');
        if (englishParen >= 0) {
            normalized = normalized.substring(0, englishParen);
        }
        return normalized;
    }

    public record HeaderMapping(
            ImportTemplate template,
            Map<String, Integer> columnIndexes,
            List<String> missingColumns
    ) {
        public Map<String, String> rowAsMap(List<String> row) {
            Map<String, String> mapped = new LinkedHashMap<>();
            for (String field : template.requiredColumns()) {
                Integer index = columnIndexes.get(field);
                String value = index == null || index >= row.size() ? null : row.get(index);
                mapped.put(field, value == null || value.isBlank() ? null : value.trim());
            }
            return mapped;
        }

        public Set<String> matchedFields() {
            return new LinkedHashSet<>(columnIndexes.keySet());
        }
    }
}
