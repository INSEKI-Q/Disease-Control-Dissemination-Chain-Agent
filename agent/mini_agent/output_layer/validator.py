"""输出层校验。

字段依据：
- 报告 3.5 输出数据字典：候选传播链、主链（正式传播链）；
- 报告表4-9 candidate_link：relation_type、risk_level、status 等枚举；
- 报告表4-11 confirmed_link：正式主链字段和风险枚举；
- 用户确认：confirmed_links 是待审主链建议，status=PENDING_REVIEW，
  link_no/source_candidate_no/expert_approved_by 等终审字段为 null。
"""

from datetime import datetime

from ..errors import OutputValidationError

OUTPUT_SCHEMA_VERSION = "agent-output-v0.1"
PENDING_REVIEW = "PENDING_REVIEW"

CANDIDATE_RELATION_TYPES = {
    "PERSON_TO_PERSON",
    "COMMON_EXPOSURE",
    "COINCIDENCE",
    "UNKNOWN",
}
CANDIDATE_RISK_LEVELS = {"HIGH", "GENERAL", "SUSPECTED_COINCIDENCE", "UNKNOWN"}
CONFIRMED_RELATION_TYPES = {"PERSON_TO_PERSON", "COMMON_EXPOSURE"}
FINAL_RISK_LEVELS = {"HIGH", "GENERAL"}

CANDIDATE_FIELDS = (
    "candidate_no",
    "source_case_no",
    "target_case_no",
    "relation_type",
    "risk_level",
    "exposure_start",
    "exposure_end",
    "venue_code",
    "evidence_refs",
    "rule_hits",
    "counter_evidence",
    "model_reason",
    "status",
)

CONFIRMED_FIELDS = (
    "link_no",
    "source_case_no",
    "target_case_no",
    "relation_type",
    "generation",
    "exposure_start",
    "exposure_end",
    "venue_code",
    "exposure_event_no",
    "final_risk_level",
    "evidence_summary",
    "source_candidate_no",
    "expert_approved_by",
    "status",
)


def _nonempty_str(value) -> bool:
    return isinstance(value, str) and bool(value.strip())


def _datetime_or_null(value) -> bool:
    if value is None:
        return True
    if not isinstance(value, str) or not value.strip():
        return False
    try:
        datetime.fromisoformat(value.replace("Z", "+00:00"))
        return True
    except ValueError:
        return False


def _actual_fields(value: dict) -> set:
    return set(value)


def _check_fields(value, fields, path: str, errors: list[str]) -> bool:
    if not isinstance(value, dict):
        errors.append(f"{path} 必须是对象")
        return False
    missing = [field for field in fields if field not in value]
    extra = sorted(_actual_fields(value) - set(fields))
    if missing:
        errors.append(f"{path} 缺少字段: {', '.join(missing)}")
    if extra:
        errors.append(f"{path} 含模板之外字段: {', '.join(extra)}")
    return True


def _validate_link_pair(value, path: str, errors: list[str], allowed_case_nos, allowed_venue_codes) -> None:
    source = value.get("source_case_no")
    target = value.get("target_case_no")
    if source is not None and not _nonempty_str(source):
        errors.append(f"{path}.source_case_no 必须是非空字符串或 null")
    if not _nonempty_str(target):
        errors.append(f"{path}.target_case_no 必须是非空字符串")
    if _nonempty_str(source) and _nonempty_str(target) and source == target:
        errors.append(f"{path}.source_case_no 不能等于 target_case_no")
    if allowed_case_nos is not None:
        for field, code in (("source_case_no", source), ("target_case_no", target)):
            if code is not None and code not in allowed_case_nos:
                errors.append(f"{path}.{field} 不在输入 cases 中: {code}")
    venue = value.get("venue_code")
    if venue is not None and not _nonempty_str(venue):
        errors.append(f"{path}.venue_code 必须是非空字符串或 null")
    if allowed_venue_codes is not None and venue is not None and venue not in allowed_venue_codes:
        errors.append(f"{path}.venue_code 不在输入 venues 中: {venue}")
    start = value.get("exposure_start")
    end = value.get("exposure_end")
    for field, value_ in (("exposure_start", start), ("exposure_end", end)):
        if not _datetime_or_null(value_):
            errors.append(f"{path}.{field} 必须是 ISO 8601 日期时间字符串或 null")
    if _datetime_or_null(start) and _datetime_or_null(end) and start is not None and end is not None:
        if datetime.fromisoformat(start.replace("Z", "+00:00")) > datetime.fromisoformat(end.replace("Z", "+00:00")):
            errors.append(f"{path}.exposure_start 不能晚于 exposure_end")


def _validate_arrays(value, path: str, errors: list[str]) -> None:
    for field in ("evidence_refs", "rule_hits", "counter_evidence"):
        if not isinstance(value.get(field), list):
            errors.append(f"{path}.{field} 必须是 JSON 数组")


def validate_output(
        data: dict,
        expected_task_no: str | None = None,
        input_bundle: dict | None = None,
) -> None:
    """校验模型输出；不合法时抛 OutputValidationError。"""
    errors: list[str] = []
    if not isinstance(data, dict):
        raise OutputValidationError(["顶层必须是 JSON 对象"])

    top_fields = ("schema_version", "task_no", "candidate_links", "confirmed_links")
    missing = [field for field in top_fields if field not in data]
    extra = sorted(set(data) - set(top_fields))
    if missing:
        errors.append(f"顶层缺少字段: {', '.join(missing)}")
    if extra:
        errors.append(f"顶层含模板之外字段: {', '.join(extra)}")
    if data.get("schema_version") != OUTPUT_SCHEMA_VERSION:
        errors.append(f"schema_version 必须为 {OUTPUT_SCHEMA_VERSION}")
    if not _nonempty_str(data.get("task_no")):
        errors.append("task_no 必须是非空字符串")
    if expected_task_no is not None and data.get("task_no") != expected_task_no:
        errors.append(f"task_no 与输入不一致，应为 {expected_task_no}")

    candidates = data.get("candidate_links")
    confirmed = data.get("confirmed_links")
    if not isinstance(candidates, list):
        errors.append("candidate_links 必须是数组")
        candidates = []
    if not isinstance(confirmed, list):
        errors.append("confirmed_links 必须是数组")
        confirmed = []

    allowed_case_nos = None
    allowed_venue_codes = None
    if isinstance(input_bundle, dict):
        allowed_case_nos = {
            item.get("case_no") for item in (input_bundle.get("cases") or [])
            if isinstance(item, dict) and isinstance(item.get("case_no"), str)
        }
        allowed_venue_codes = {
            item.get("venue_code") for item in (input_bundle.get("venues") or [])
            if isinstance(item, dict) and isinstance(item.get("venue_code"), str)
        }

    seen_candidate_nos = set()
    for index, link in enumerate(candidates):
        path = f"candidate_links[{index}]"
        if not _check_fields(link, CANDIDATE_FIELDS, path, errors):
            continue
        if not _nonempty_str(link.get("candidate_no")):
            errors.append(f"{path}.candidate_no 必须是非空字符串")
        else:
            if link["candidate_no"] in seen_candidate_nos:
                errors.append(f"{path}.candidate_no 重复")
            seen_candidate_nos.add(link["candidate_no"])
        _validate_link_pair(link, path, errors, allowed_case_nos, allowed_venue_codes)
        if link.get("relation_type") not in CANDIDATE_RELATION_TYPES:
            errors.append(f"{path}.relation_type 不是允许值")
        if link.get("risk_level") not in CANDIDATE_RISK_LEVELS:
            errors.append(f"{path}.risk_level 不是允许值")
        if link.get("status") != PENDING_REVIEW:
            errors.append(f"{path}.status 必须为 {PENDING_REVIEW}")
        _validate_arrays(link, path, errors)
        if not _nonempty_str(link.get("model_reason")):
            errors.append(f"{path}.model_reason 必须是非空字符串")

    for index, link in enumerate(confirmed):
        path = f"confirmed_links[{index}]"
        if not _check_fields(link, CONFIRMED_FIELDS, path, errors):
            continue
        for required_null_field in ("link_no", "exposure_event_no", "source_candidate_no", "expert_approved_by"):
            if link.get(required_null_field) is not None:
                errors.append(f"{path}.{required_null_field} 在待审主链建议中必须为 null")
        _validate_link_pair(link, path, errors, allowed_case_nos, allowed_venue_codes)
        if link.get("relation_type") not in CONFIRMED_RELATION_TYPES:
            errors.append(f"{path}.relation_type 不是允许值")
        if not isinstance(link.get("generation"), int) or isinstance(link.get("generation"), bool) or link["generation"] < 1:
            errors.append(f"{path}.generation 必须是正整数")
        if link.get("final_risk_level") not in FINAL_RISK_LEVELS:
            errors.append(f"{path}.final_risk_level 不是允许值")
        if not _nonempty_str(link.get("evidence_summary")):
            errors.append(f"{path}.evidence_summary 必须是非空字符串")
        if link.get("status") != PENDING_REVIEW:
            errors.append(f"{path}.status 必须为 {PENDING_REVIEW}")

    if errors:
        raise OutputValidationError(errors)
