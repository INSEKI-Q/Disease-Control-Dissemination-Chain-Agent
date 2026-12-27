"""规则校验器（对应报告模块4的内部细分）。

硬性校验：
- 七类数据中的必须有资料：cases、venues、tracks 均必须存在且非空；
- 输入模板（schema_version、必填字段、类型等）必须合法；
- 关键时间不能倒置；
- 已有资料里的引用编号必须能在关联数组中找得到。

完整度评分：
- dataset_availability：七个数据文件中有数据的比例；
- field_completeness：已有数据行中，模板字段被填写的比例；
- completeness_score = 0.4 × 数据文件可用率 + 0.6 × 字段填写率；
- 低于阈值（默认 70）不允许继续主推理。
"""

from copy import deepcopy

from input.load import normalize_input, validate_input_data


class ValidationException(Exception):
    """模块4的业务异常。"""

    INVALID_INPUT = "VALID-4001"
    BATCH_NOT_FOUND = "VALID-4041"
    VALIDATION_FAILED = "VALID-5001"

    def __init__(self, business_code: str, message: str, details=None):
        super().__init__(message)
        self.business_code = business_code
        self.message = message
        self.details = details


# 七个数据文件里，没有这三类就不能建立“病例—场所—轨迹”的传播链分析。
REQUIRED_DATASETS = ("cases", "venues", "tracks")

# 完整度阈值（0-100），低于它就不进入主推理。
COMPLETENESS_THRESHOLD = 70.0

SEVEN_DATASETS = (
    "persons",
    "cases",
    "venues",
    "tracks",
    "contacts",
    "lab_results",
    "epi_records",
)

# 每个数据文件包含的全部字段（来自 agent-input-v0.2 模板）。
TEMPLATE_FIELDS = {
    "persons": ("person_code", "sex", "age", "occupation", "region_code"),
    "cases": ("case_no", "case_type", "clinical_severity", "onset_at", "diagnosis_at",
              "isolation_start_at", "current_status"),
    "venues": ("venue_code", "venue_name", "venue_type", "address", "indoor_outdoor",
               "area_sqm", "ventilation"),
    "tracks": ("track_no", "person_code", "person_role", "start_at", "end_at", "time_precision",
               "venue_code", "activity", "mask_status", "companions", "evidence_type", "certainty"),
    "contacts": ("contact_no", "case_no", "person_code", "relation", "exposure_start",
                 "exposure_end", "venue_code", "contact_mode", "duration_minutes", "mask_status"),
    "lab_results": ("sample_no", "person_code", "venue_code", "sample_type", "sample_time",
                    "result", "ct_value"),
    "epi_records": ("case_no", "record_type", "interview_at", "paragraph_no", "text"),
}


def _is_filled(value) -> bool:
    """null、空字符串、空数组都算没填。0 算已填。"""
    return value not in (None, "", [], {})


def _values(data: dict, list_name: str, field: str) -> set:
    """取出某个数组某字段的非空值集合，用来做引用完整性检查。"""
    return {
        str(row.get(field))
        for row in (data.get(list_name) or [])
        if isinstance(row, dict) and _is_filled(row.get(field))
    }


def score_completeness(data: dict) -> dict:
    """返回完整度评分的详细结果（0-100）。"""
    present_datasets = []
    missing_datasets = []
    for name in SEVEN_DATASETS:
        if data.get(name):
            present_datasets.append(name)
        else:
            missing_datasets.append(name)

    dataset_availability = round(len(present_datasets) / len(SEVEN_DATASETS) * 100, 2)

    total_cells = 0
    filled_cells = 0
    per_dataset = {}
    for name in present_datasets:
        fields = TEMPLATE_FIELDS[name]
        rows = [row for row in data.get(name, []) if isinstance(row, dict)]
        dataset_total = len(rows) * len(fields)
        dataset_filled = sum(
            1 for row in rows for field in fields if _is_filled(row.get(field))
        )
        total_cells += dataset_total
        filled_cells += dataset_filled
        per_dataset[name] = {
            "rows": len(rows),
            "filledCells": dataset_filled,
            "totalCells": dataset_total,
            "fieldFillRate": round(dataset_filled / dataset_total * 100, 2) if dataset_total else 0.0,
        }

    field_completeness = round(filled_cells / total_cells * 100, 2) if total_cells else 0.0
    score = round(0.4 * dataset_availability + 0.6 * field_completeness, 2)
    return {
        "completenessScore": score,
        "threshold": COMPLETENESS_THRESHOLD,
        "passed": score >= COMPLETENESS_THRESHOLD,
        "datasetAvailability": dataset_availability,
        "fieldCompleteness": field_completeness,
        "presentDatasets": present_datasets,
        "missingDatasets": missing_datasets,
        "perDataset": per_dataset,
        "filledCells": filled_cells,
        "totalCells": total_cells,
    }


def _required_dataset_errors(data: dict) -> list[str]:
    missing = [name for name in REQUIRED_DATASETS if not data.get(name)]
    if not missing:
        return []
    return ["缺少必须资料：" + "、".join(missing)]


def _time_errors(data: dict) -> list[str]:
    """检查轨迹/接触记录的起止时间和分析窗口。"""
    from datetime import datetime

    def parse(value):
        if not isinstance(value, str) or not value:
            return None
        try:
            return datetime.fromisoformat(value.replace("Z", "+00:00"))
        except ValueError:
            return None

    errors = []
    window = data.get("analysis_window") or {}
    start, end = parse(window.get("start_at")), parse(window.get("end_at"))
    if start and end and start > end:
        errors.append("analysis_window.start_at 晚于 end_at")
    for list_name, start_field, end_field in (
            ("tracks", "start_at", "end_at"),
            ("contacts", "exposure_start", "exposure_end")):
        for index, row in enumerate(data.get(list_name) or []):
            if not isinstance(row, dict):
                continue
            row_start = parse(row.get(start_field))
            row_end = parse(row.get(end_field))
            if row_start and row_end and row_start > row_end:
                errors.append(f"{list_name}[{index}].{start_field} 晚于 {end_field}")
    return errors


def _relation_errors(data: dict) -> list[str]:
    """检查现有资料之间的引用编号是否完整。"""
    errors = []
    cases = _values(data, "cases", "case_no")
    venues = _values(data, "venues", "venue_code")
    persons = _values(data, "persons", "person_code")
    # persons 数据缺失时不能把所有引用都判失败；它是可选资料。
    if persons:
        for row_name, field in (
                ("tracks", "person_code"),
                ("contacts", "person_code"),
                ("lab_results", "person_code")):
            for index, code in enumerate(
                    row.get(field) for row in (data.get(row_name) or [])
                    if isinstance(row, dict)):
                if code and str(code) not in persons:
                    errors.append(f"{row_name}[{index}].{field} 找不到对应人员: {code}")

    for row_name, field in (
            ("tracks", "venue_code"),
            ("contacts", "venue_code"),
            ("lab_results", "venue_code")):
        for index, row in enumerate(data.get(row_name) or []):
            code = row.get(field) if isinstance(row, dict) else None
            if code and str(code) not in venues:
                errors.append(f"{row_name}[{index}].{field} 找不到对应场所: {code}")

    for index, row in enumerate(data.get("contacts") or []):
        code = row.get("case_no") if isinstance(row, dict) else None
        if code and str(code) not in cases:
            errors.append(f"contacts[{index}].case_no 找不到对应病例: {code}")
    for index, row in enumerate(data.get("epi_records") or []):
        code = row.get("case_no") if isinstance(row, dict) else None
        if code and str(code) not in cases:
            errors.append(f"epi_records[{index}].case_no 找不到对应病例: {code}")
    return errors


def check_required_datasets(data: dict) -> None:
    """只检查是否缺少必须资料；缺了立即抛 ValidationException。"""
    errors = _required_dataset_errors(data)
    if errors:
        raise ValidationException(ValidationException.INVALID_INPUT, errors[0], errors)


def preprocess_input(raw_data: dict) -> dict:
    """模块4入口：清洗 -> 必填资料检查 -> 结构/规则检查 -> 完整度评分。

    成功返回：
        data                清洗后的统一输入（通过 input/load.py 的 schema）
        completenessScore  完整度分数
        completenessReport 完整度明细
        removedDuplicates  去重统计
    """
    from validation.data_cleaner import clean_input_data

    try:
        data, removed = clean_input_data(raw_data)
    except Exception as exc:
        raise ValidationException(
            ValidationException.VALIDATION_FAILED, "校验执行失败", [str(exc)]
        ) from exc

    # 先检查必须有资料；缺少时明确抛出，不调用主模型。
    check_required_datasets(data)

    schema_errors = validate_input_data(data)
    if schema_errors:
        raise ValidationException(
            ValidationException.INVALID_INPUT, "参数错误", schema_errors
        )

    hard_errors = _time_errors(data) + _relation_errors(data)
    if hard_errors:
        raise ValidationException(
            ValidationException.INVALID_INPUT, "参数错误", hard_errors
        )

    report = score_completeness(data)
    if not report["passed"]:
        raise ValidationException(
            ValidationException.INVALID_INPUT,
            f"数据完整度不足：{report['completenessScore']} < {report['threshold']}",
            report,
        )

    return {
        "data": normalize_input(data),
        "completenessScore": report["completenessScore"],
        "completenessReport": report,
        "removedDuplicates": removed,
    }
