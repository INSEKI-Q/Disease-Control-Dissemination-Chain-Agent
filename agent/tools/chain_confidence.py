"""传播链可信度评分工具。

这是 Agent 内部固定调用的工具：
- 对 candidate_links 和 confirmed_links 分别计算 0—100 分；
- 候选链阈值 85，主链（待审主链建议）阈值 90；
- 任意一条链低于自己的阈值，则整体 passed=false，需要模型优化并重新评分。

分数是硬性的 demo 评分规则，不是传播概率；仅供 Agent 自检和排序。
"""

from datetime import datetime

from .tool_template import ToolTemplate

CANDIDATE_THRESHOLD = 85.0
CONFIRMED_THRESHOLD = 90.0
CONFIDENCE_TOOL_ID = "evaluate_chain_confidence"
HUMAN_REVIEW_TOOL_ID = "request_human_review"


def _text(value) -> str:
    return value.strip() if isinstance(value, str) else ""


def _filled(value) -> bool:
    return value not in (None, "", [], {})


def _time(value):
    if not isinstance(value, str) or not value:
        return None
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return None


def _reference_strings(input_data) -> set[str]:
    """收集输入数据中的全部字符串，用于判断证据引用能否在输入里找到。"""
    values = set()

    def walk(value):
        if isinstance(value, str):
            if value.strip():
                values.add(value.strip())
        elif isinstance(value, dict):
            for item in value.values():
                walk(item)
        elif isinstance(value, list):
            for item in value:
                walk(item)

    walk(input_data)
    return values


def _reference_traceable(reference, references: set[str]) -> bool:
    """字符串必须精确等于输入里的值；JSON 对象里任意字符串命中即可。"""
    if isinstance(reference, str):
        text = reference.strip()
        if text in references:
            return True
        # 笔录段落等长文本可以用子串引用。
        return len(text) >= 4 and any(text in value for value in references)
    if isinstance(reference, dict):
        return any(_reference_traceable(value, references) for value in reference.values())
    if isinstance(reference, list):
        return all(_reference_traceable(value, references) for value in reference)
    if isinstance(reference, (int, float)) and not isinstance(reference, bool):
        return str(reference) in references
    return False


def _case_reference_score(source, target, relation_type, case_nos: set[str]) -> int:
    """病例引用最高 20 分：目标必须存在；来源按关系类型允许为空。"""
    points = 10 if target in case_nos else 0
    if source is None:
        # 报告允许共同暴露或来源待定的候选链没有 source。
        if relation_type in {"COMMON_EXPOSURE", "UNKNOWN"}:
            points += 10
    elif source in case_nos and source != target:
        points += 10
    return points


def _window_score(start, end) -> int:
    start_time, end_time = _time(start), _time(end)
    if start_time and end_time and start_time <= end_time:
        return 15
    return 0


def _score_candidate_link(link, input_data, references, index) -> dict:
    """候选链单项 100 分。"""
    if not isinstance(link, dict):
        return {"index": index, "score": 0, "passed": False, "criteria": {}, "issues": ["不是对象"]}

    case_nos = {row.get("case_no") for row in (input_data.get("cases") or [])
                if isinstance(row, dict) and row.get("case_no")}
    venue_codes = {row.get("venue_code") for row in (input_data.get("venues") or [])
                   if isinstance(row, dict) and row.get("venue_code")}
    source = link.get("source_case_no")
    target = link.get("target_case_no")
    relation = link.get("relation_type")

    criteria = {
        "case_refs": _case_reference_score(source, target, relation, case_nos),
        "venue_ref": 15 if link.get("venue_code") in venue_codes else 0,
        "exposure_window": _window_score(link.get("exposure_start"), link.get("exposure_end")),
        "evidence_present": 10 if isinstance(link.get("evidence_refs"), list)
                            and bool(link.get("evidence_refs")) else 0,
        "evidence_traceable": 0,
        "model_reason": 20 if _text(link.get("model_reason")) else 0,
    }

    evidence = link.get("evidence_refs")
    if isinstance(evidence, list) and evidence and all(
            _reference_traceable(item, references) for item in evidence):
        criteria["evidence_traceable"] = 20

    score = sum(criteria.values())
    issues = []
    if criteria["case_refs"] < 20:
        issues.append("来源/目标病例引用不完整")
    if criteria["venue_ref"] == 0:
        issues.append("缺少或找不到 venue_code")
    if criteria["exposure_window"] == 0:
        issues.append("缺少有效暴露时间或时间倒置")
    if criteria["evidence_present"] == 0:
        issues.append("evidence_refs 为空")
    if criteria["evidence_traceable"] == 0:
        issues.append("evidence_refs 中有引用无法回到输入")
    if criteria["model_reason"] == 0:
        issues.append("model_reason 为空")

    return {
        "index": index,
        "candidate_no": link.get("candidate_no"),
        "score": score,
        "passed": score >= CANDIDATE_THRESHOLD,
        "criteria": criteria,
        "issues": issues,
    }


def _score_confirmed_link(link, input_data, candidates, index) -> dict:
    """待审主链建议单项 100 分。"""
    if not isinstance(link, dict):
        return {"index": index, "score": 0, "passed": False, "criteria": {}, "issues": ["不是对象"]}

    case_nos = {row.get("case_no") for row in (input_data.get("cases") or [])
                if isinstance(row, dict) and row.get("case_no")}
    venue_codes = {row.get("venue_code") for row in (input_data.get("venues") or [])
                   if isinstance(row, dict) and row.get("venue_code")}
    source = link.get("source_case_no")
    target = link.get("target_case_no")
    relation = link.get("relation_type")

    criteria = {
        "case_refs": _case_reference_score(source, target, relation, case_nos),
        "venue_ref": 10 if link.get("venue_code") in venue_codes else 0,
        "exposure_window": _window_score(link.get("exposure_start"), link.get("exposure_end")),
        "evidence_summary": 10 if _text(link.get("evidence_summary")) else 0,
        "candidate_support": 0,
        "pending_safety": 0,
        "generation": 10 if isinstance(link.get("generation"), int)
                        and not isinstance(link.get("generation"), bool)
                        and link.get("generation") >= 1 else 0,
    }

    if any(
            cand.get("source_case_no") == source
            and cand.get("target_case_no") == target
            and cand.get("relation_type") == relation
            for cand in candidates if isinstance(cand, dict)):
        criteria["candidate_support"] = 20

    if (
            link.get("status") == "PENDING_REVIEW"
            and link.get("link_no") is None
            and link.get("exposure_event_no") is None
            and link.get("source_candidate_no") is None
            and link.get("expert_approved_by") is None
    ):
        criteria["pending_safety"] = 15

    score = sum(criteria.values())
    issues = []
    if criteria["case_refs"] < 20:
        issues.append("来源/目标病例引用不完整")
    if criteria["venue_ref"] == 0:
        issues.append("缺少或找不到 venue_code")
    if criteria["exposure_window"] == 0:
        issues.append("缺少有效暴露时间或时间倒置")
    if criteria["evidence_summary"] == 0:
        issues.append("evidence_summary 为空")
    if criteria["candidate_support"] == 0:
        issues.append("找不到对应的候选链支持")
    if criteria["pending_safety"] == 0:
        issues.append("待审状态或终审字段不安全")
    if criteria["generation"] == 0:
        issues.append("generation 不是正整数")

    return {
        "index": index,
        "target_case_no": target,
        "score": score,
        "passed": score >= CONFIRMED_THRESHOLD,
        "criteria": criteria,
        "issues": issues,
    }


def evaluate_chain_confidence(result: dict, input_data: dict) -> dict:
    """评分工具实现：返回候选链、主链分别的分数及是否通过。

    候选链和主链是两套独立评分，min 分数低于各自阈值则 need_optimization=true。
    空数组合格（没有待检查的链），分数记为 100。
    """
    if not isinstance(result, dict):
        return {
            "passed": False, "candidate_score": 0, "confirmed_score": 0,
            "candidate_threshold": CANDIDATE_THRESHOLD,
            "confirmed_threshold": CONFIRMED_THRESHOLD,
            "need_optimization": True, "issues": ["final.result 不是对象"],
        }
    candidates = result.get("candidate_links")
    confirmed = result.get("confirmed_links")
    candidates = candidates if isinstance(candidates, list) else []
    confirmed = confirmed if isinstance(confirmed, list) else []
    references = _reference_strings(input_data)

    candidate_details = [
        _score_candidate_link(link, input_data, references, index)
        for index, link in enumerate(candidates)
    ]
    confirmed_details = [
        _score_confirmed_link(link, input_data, candidates, index)
        for index, link in enumerate(confirmed)
    ]

    candidate_score = min((item["score"] for item in candidate_details), default=100.0)
    confirmed_score = min((item["score"] for item in confirmed_details), default=100.0)
    candidate_passed = all(item["passed"] for item in candidate_details)
    confirmed_passed = all(item["passed"] for item in confirmed_details)
    passed = candidate_passed and confirmed_passed

    issues = []
    for item in candidate_details:
        if item["issues"]:
            issues.append(f"候选链 {item.get('candidate_no') or item['index']}: " + "；".join(item["issues"]))
    for item in confirmed_details:
        if item["issues"]:
            issues.append(f"主链 {item.get('target_case_no') or item['index']}: " + "；".join(item["issues"]))

    return {
        "passed": passed,
        "need_optimization": not passed,
        "candidate_score": candidate_score,
        "confirmed_score": confirmed_score,
        "candidate_threshold": CANDIDATE_THRESHOLD,
        "confirmed_threshold": CONFIRMED_THRESHOLD,
        "candidate_passed": candidate_passed,
        "confirmed_passed": confirmed_passed,
        "candidate_count": len(candidate_details),
        "confirmed_count": len(confirmed_details),
        "candidate_scores": candidate_details,
        "confirmed_scores": confirmed_details,
        "issues": issues,
    }


def make_confidence_tool(input_data: dict, get_pending_result) -> ToolTemplate:
    """生成必须调用的可信度评分工具模板。"""
    return ToolTemplate(
        tool_id=CONFIDENCE_TOOL_ID,
        tool_message=(
            "对上一轮 final.result 的 candidate_links 和 confirmed_links 分别做可信度评分，"
            "返回 candidate_score、confirmed_score、是否 passed 和逐条 issues。"
            "输出 final 后必须调用本工具，params 传 {}。"
        ),
        parameters={"type": "object", "properties": {}, "additionalProperties": False},
        implementation=lambda **_: evaluate_chain_confidence(get_pending_result(), input_data),
    )


def request_human_review(confidence_report: dict, attempts: int) -> dict:
    """多次优化仍低分时调用的兜底工具；不修改正在生成的候选链。"""
    return {
        "requires_human_review": True,
        "reason": "多次自动优化后可信度仍未达到阈值，转人工核实",
        "attempts": attempts,
        "candidate_score": confidence_report.get("candidate_score"),
        "confirmed_score": confidence_report.get("confirmed_score"),
        "candidate_threshold": CANDIDATE_THRESHOLD,
        "confirmed_threshold": CONFIRMED_THRESHOLD,
    }
