"""检查模型输出的候选链和主链建议。

检查的是“模板和基本引用”，不替代人工复核：
- 顶层必须恰好有 schema_version、task_no、candidate_links、confirmed_links；
- candidate_links 使用报告 3.5 的候选传播链字段；
- confirmed_links 使用报告 3.5 的主链字段，但这是“待审主链建议”：
  status=PENDING_REVIEW，终审后才产生的字段必须为 null（用户确认的 demo 约定）；
- 不存在的病例/场所编号、错误枚举、缺字段、未知字段都会被拒绝。
"""

from datetime import datetime

from ..errors import OutputValidationError

# 本 demo 的输出模板版本。
OUTPUT_SCHEMA_VERSION = "agent-output-v0.1"

# 候选链和待审主链建议都放在待审核状态。
PENDING_REVIEW = "PENDING_REVIEW"

# 报告 3.5 + 表4-9：候选链的关系类型。
CANDIDATE_RELATION_TYPES = {
    "PERSON_TO_PERSON",          # 人传人
    "COMMON_EXPOSURE",           # 共同暴露
    "COINCIDENCE",               # 偶合
    "UNKNOWN",                   # 未知
}

# 报告 3.5 + 表4-9：候选链的风险等级。
CANDIDATE_RISK_LEVELS = {"HIGH", "GENERAL", "SUSPECTED_COINCIDENCE", "UNKNOWN"}

# 报告表4-11：正式主链只允许这两种关系。
CONFIRMED_RELATION_TYPES = {"PERSON_TO_PERSON", "COMMON_EXPOSURE"}

# 报告表4-11：正式主链最终风险等级。
FINAL_RISK_LEVELS = {"HIGH", "GENERAL"}

# 候选传播链必须出现的字段（来自报告 3.5 输出数据字典）。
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

# 主链必须出现的字段（来自报告 3.5 输出数据字典）。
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

# 待审主链建议中只能为 null 的字段：
# 它们到终审/正式入库才有值，demo 阶段不能伪造。
PENDING_NULL_FIELDS = (
    "link_no",
    "exposure_event_no",
    "source_candidate_no",
    "expert_approved_by",
)


def _is_text(value) -> bool:
    """非空字符串判断。"""
    return isinstance(value, str) and bool(value.strip())


def _is_datetime_or_null(value) -> bool:
    """允许 null，或者可解析的 ISO 8601 时间字符串。"""
    if value is None:
        return True
    if not isinstance(value, str) or not value.strip():
        return False
    try:
        datetime.fromisoformat(value.replace("Z", "+00:00"))
        return True
    except ValueError:
        return False


def _check_object_fields(value, fields: tuple[str, ...], path: str, errors: list[str]) -> bool:
    """检查对象是否有缺字段或模板外字段；返回是否为对象。"""
    if not isinstance(value, dict):
        errors.append(f"{path} 必须是对象")
        return False

    missing = [field for field in fields if field not in value]
    extra = sorted(set(value) - set(fields))
    if missing:
        errors.append(f"{path} 缺少字段: {', '.join(missing)}")
    if extra:
        errors.append(f"{path} 含模板之外字段: {', '.join(extra)}")
    return True


def _check_source_target_and_venue(
        value: dict,
        path: str,
        errors: list[str],
        allowed_case_nos: set[str] | None,
        allowed_venue_codes: set[str] | None,
) -> None:
    """检查来源/目标病例、场所、暴露时间这几类公共字段。"""
    source = value.get("source_case_no")
    target = value.get("target_case_no")

    if source is not None and not _is_text(source):
        errors.append(f"{path}.source_case_no 必须是非空字符串或 null")
    if not _is_text(target):
        errors.append(f"{path}.target_case_no 必须是非空字符串")
    if _is_text(source) and _is_text(target) and source == target:
        # 报告一致性要求：人传人链的来源和目标不能是同一病例。
        errors.append(f"{path}.source_case_no 不能等于 target_case_no")

    if allowed_case_nos is not None:
        for field, code in (("source_case_no", source), ("target_case_no", target)):
            if code is not None and code not in allowed_case_nos:
                errors.append(f"{path}.{field} 不在输入 cases 中: {code}")

    venue = value.get("venue_code")
    if venue is not None and not _is_text(venue):
        errors.append(f"{path}.venue_code 必须是非空字符串或 null")
    if allowed_venue_codes is not None and venue is not None and venue not in allowed_venue_codes:
        errors.append(f"{path}.venue_code 不在输入 venues 中: {venue}")

    start = value.get("exposure_start")
    end = value.get("exposure_end")
    if not _is_datetime_or_null(start):
        errors.append(f"{path}.exposure_start 必须是 ISO 8601 日期时间字符串或 null")
    if not _is_datetime_or_null(end):
        errors.append(f"{path}.exposure_end 必须是 ISO 8601 日期时间字符串或 null")
    if _is_datetime_or_null(start) and _is_datetime_or_null(end) and start is not None and end is not None:
        start_time = datetime.fromisoformat(start.replace("Z", "+00:00"))
        end_time = datetime.fromisoformat(end.replace("Z", "+00:00"))
        if start_time > end_time:
            errors.append(f"{path}.exposure_start 不能晚于 exposure_end")


def _check_evidence_arrays(value: dict, path: str, errors: list[str]) -> None:
    """证据、规则命中、反证都必须是数组；元素内容允许字符串或对象。"""
    for field in ("evidence_refs", "rule_hits", "counter_evidence"):
        if not isinstance(value.get(field), list):
            errors.append(f"{path}.{field} 必须是 JSON 数组")


def check_output(
        data: dict,
        input_data: dict | None = None,
        expected_task_no: str | None = None,
) -> None:
    """检查模型输出；不合法时抛 OutputValidationError，合法时无返回值。"""
    errors: list[str] = []
    if not isinstance(data, dict):
        raise OutputValidationError(["顶层必须是 JSON 对象"])

    # ---------- 1. 顶层结构 ----------
    top_fields = ("schema_version", "task_no", "candidate_links", "confirmed_links")
    missing = [field for field in top_fields if field not in data]
    extra = sorted(set(data) - set(top_fields))
    if missing:
        errors.append(f"顶层缺少字段: {', '.join(missing)}")
    if extra:
        errors.append(f"顶层含模板之外字段: {', '.join(extra)}")
    if data.get("schema_version") != OUTPUT_SCHEMA_VERSION:
        errors.append(f"schema_version 必须为 {OUTPUT_SCHEMA_VERSION}")
    if not _is_text(data.get("task_no")):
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

    # 如果调用方传了输入，就可以检查模型有没有编造病例/场所编号。
    allowed_case_nos = None
    allowed_venue_codes = None
    if isinstance(input_data, dict):
        allowed_case_nos = {
            item.get("case_no")
            for item in (input_data.get("cases") or [])
            if isinstance(item, dict) and isinstance(item.get("case_no"), str)
        }
        allowed_venue_codes = {
            item.get("venue_code")
            for item in (input_data.get("venues") or [])
            if isinstance(item, dict) and isinstance(item.get("venue_code"), str)
        }

    # ---------- 2. 候选传播链数组 ----------
    seen_candidate_nos = set()
    for index, link in enumerate(candidates):
        path = f"candidate_links[{index}]"
        if not _check_object_fields(link, CANDIDATE_FIELDS, path, errors):
            continue

        if not _is_text(link.get("candidate_no")):
            errors.append(f"{path}.candidate_no 必须是非空字符串")
        else:
            if link["candidate_no"] in seen_candidate_nos:
                errors.append(f"{path}.candidate_no 重复")
            seen_candidate_nos.add(link["candidate_no"])

        _check_source_target_and_venue(
            link, path, errors, allowed_case_nos, allowed_venue_codes
        )
        if link.get("relation_type") not in CANDIDATE_RELATION_TYPES:
            errors.append(f"{path}.relation_type 不是允许值")
        if link.get("risk_level") not in CANDIDATE_RISK_LEVELS:
            errors.append(f"{path}.risk_level 不是允许值")
        if link.get("status") != PENDING_REVIEW:
            errors.append(f"{path}.status 必须为 {PENDING_REVIEW}")
        _check_evidence_arrays(link, path, errors)
        if not _is_text(link.get("model_reason")):
            errors.append(f"{path}.model_reason 必须是非空字符串")

    # ---------- 3. 待审主链建议数组 ----------
    for index, link in enumerate(confirmed):
        path = f"confirmed_links[{index}]"
        if not _check_object_fields(link, CONFIRMED_FIELDS, path, errors):
            continue

        # 这些字段在终审之前不能有值，否则可能把建议误认为正式认可的主链。
        for null_field in PENDING_NULL_FIELDS:
            if link.get(null_field) is not None:
                errors.append(f"{path}.{null_field} 在待审主链建议中必须为 null")

        _check_source_target_and_venue(
            link, path, errors, allowed_case_nos, allowed_venue_codes
        )
        if link.get("relation_type") not in CONFIRMED_RELATION_TYPES:
            errors.append(f"{path}.relation_type 不是允许值")
        generation = link.get("generation")
        if not isinstance(generation, int) or isinstance(generation, bool) or generation < 1:
            errors.append(f"{path}.generation 必须是正整数")
        if link.get("final_risk_level") not in FINAL_RISK_LEVELS:
            errors.append(f"{path}.final_risk_level 不是允许值")
        if not _is_text(link.get("evidence_summary")):
            errors.append(f"{path}.evidence_summary 必须是非空字符串")
        if link.get("status") != PENDING_REVIEW:
            errors.append(f"{path}.status 必须为 {PENDING_REVIEW}")

    if errors:
        raise OutputValidationError(errors)
