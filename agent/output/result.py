"""输出解析与校验（对应报告模块11）。

这个文件负责两件事：
1. 把模型返回的文字变成 JSON；
2. 检查 final 里的 result 是否符合候选链/主链模板，并检查编号引用等。
"""

from datetime import datetime
import json
from pathlib import Path
import re

from jsonschema import Draft202012Validator, FormatChecker

BASE_DIR = Path(__file__).resolve().parent.parent
OUTPUT_SCHEMA = json.loads(
    (BASE_DIR / "schemas" / "agent-output-v0.1.schema.json").read_text(encoding="utf-8")
)
OUTPUT_VALIDATOR = Draft202012Validator(OUTPUT_SCHEMA, format_checker=FormatChecker())


def _number_suffix(value):
    """Return the trailing digit group used by the demo's C/P identifiers."""
    groups = re.findall(r"\d+", str(value or ""))
    return groups[-1] if groups else None


def _case_person_map(input_data):
    """Resolve case -> person only when the numeric suffix is unambiguous."""
    mapping = {
        case.get("case_no"): case.get("person_code")
        for case in (input_data.get("cases") or [])
        if isinstance(case, dict) and case.get("case_no")
        and isinstance(case.get("person_code"), str) and case.get("person_code")
    }
    case_people = sorted({
        track.get("person_code")
        for track in (input_data.get("tracks") or [])
        if isinstance(track, dict)
        and track.get("person_role") == "CASE"
        and isinstance(track.get("person_code"), str)
        and track.get("person_code")
    })
    for case in input_data.get("cases") or []:
        if not isinstance(case, dict):
            continue
        case_no = case.get("case_no")
        if not case_no or case_no in mapping:
            continue
        suffix = _number_suffix(case_no)
        matches = [person for person in case_people if _number_suffix(person) == suffix]
        if suffix is not None and len(matches) == 1:
            mapping[case_no] = matches[0]
    return mapping


def _contact_index(input_data):
    """Index case-to-case contact records by the link's source/target/venue."""
    case_person_map = _case_person_map(input_data)
    person_case_map = {}
    for case_no, person_code in case_person_map.items():
        person_case_map.setdefault(person_code, case_no)
    index = {}
    for contact in input_data.get("contacts") or []:
        if not isinstance(contact, dict):
            continue
        source = contact.get("case_no")
        target = person_case_map.get(contact.get("person_code"))
        venue = contact.get("venue_code")
        if source and target and source != target and venue:
            index[(source, target, venue)] = contact
    return index, {
        venue.get("venue_code"): venue
        for venue in (input_data.get("venues") or [])
        if isinstance(venue, dict) and venue.get("venue_code")
    }


def normalize_link_semantics(result, input_data):
    """Ground relation type and exposure window on matching contact records.

    The model decides which case pairs/venues are candidates. When a candidate
    has a matching contact record, that record is the authoritative source for
    the exposure window and exposure mechanism:
      - shared household/care exposure -> PERSON_TO_PERSON;
      - group exposure in a school/community/childcare venue -> COMMON_EXPOSURE.
    Links without a matching contact record are left untouched.
    """
    if not isinstance(result, dict):
        return result
    contacts, venues = _contact_index(input_data)
    if not contacts:
        return result
    for list_name in ("candidate_links", "confirmed_links"):
        links = result.get(list_name)
        if not isinstance(links, list):
            continue
        for link in links:
            if not isinstance(link, dict):
                continue
            source = link.get("source_case_no")
            target = link.get("target_case_no")
            venue_code = link.get("venue_code")
            contact = contacts.get((source, target, venue_code))
            if contact is None:
                continue
            mode = str(contact.get("contact_mode") or "")
            venue_type = str((venues.get(venue_code) or {}).get("venue_type") or "")
            household = any(marker in mode for marker in ("共同居住", "家庭照护", "居家照护"))
            group_activity = any(marker in mode for marker in (
                "同处一室", "同室", "合唱", "排练", "托管", "同场", "同班",
            ))
            if household and venue_type == "RESIDENCE":
                link["relation_type"] = "PERSON_TO_PERSON"
            elif group_activity:
                link["relation_type"] = "COMMON_EXPOSURE"
            # Unknown/ambiguous modes keep the model's original relation type.
            for field in ("exposure_start", "exposure_end"):
                if contact.get(field):
                    link[field] = contact[field]
    return result


def parse_json(text):
    """把模型文字解析成 JSON 对象；兼容 ```json``` 代码围栏。"""
    text = text.strip()
    if text.startswith("```"):
        text = text.strip("`").removeprefix("json").strip()
    try:
        value = json.loads(text)
    except json.JSONDecodeError as exc:
        raise ValueError(f"模型输出不是合法 JSON：{exc}") from exc
    if not isinstance(value, dict):
        raise ValueError("模型每步输出的 JSON 必须是对象")
    return value


def _error_path(error) -> str:
    """把校验错误路径变成 $.candidate_links[0].status 这种形式。"""
    path = "$"
    for part in error.absolute_path:
        path += f"[{part}]" if isinstance(part, int) else f".{part}"
    return path


def validate_final_result(result, input_data) -> None:
    """校验 final.result：先过 JSON Schema，再检查编号引用、时间和 task_no。"""
    if not isinstance(result, dict):
        raise ValueError("final.result 必须是 JSON 对象")

    # 真实 OpenAI 兼容模型偶尔会漏掉 status；输出契约里候选链/主链建议的
    # status 只有 PENDING_REVIEW 一个合法值，统一补上，避免因单一默认字段
    # 丢弃已经通过结构、引用和时间校验的候选结果。
    for list_name in ("candidate_links", "confirmed_links"):
        links = result.get(list_name)
        if isinstance(links, list):
            for link in links:
                if isinstance(link, dict) and "status" not in link:
                    link["status"] = "PENDING_REVIEW"

    errors = [
        f"{_error_path(error)}: {error.message}"
        for error in sorted(
            OUTPUT_VALIDATOR.iter_errors(result),
            key=lambda item: list(item.absolute_path),
        )
    ]

    # 校验 task_no 必须等于本次输入的 task_no。
    if result.get("task_no") != input_data.get("task_no"):
        errors.append("$.task_no 必须等于输入的 task_no")

    allowed_cases = {item.get("case_no") for item in input_data.get("cases", [])}
    allowed_venues = {item.get("venue_code") for item in input_data.get("venues", [])}
    seen_candidate_nos = set()

    # JSON Schema 检查类型和枚举，这里补检查引用编号和基本时间顺序。
    for list_name in ("candidate_links", "confirmed_links"):
        links = result.get(list_name)
        if not isinstance(links, list):
            continue
        for index, link in enumerate(links):
            if not isinstance(link, dict):
                continue
            path = f"$.{list_name}[{index}]"
            target = link.get("target_case_no")
            source = link.get("source_case_no")
            if target not in allowed_cases:
                errors.append(f"{path}.target_case_no 不在输入 cases 中: {target}")
            if source is not None and source not in allowed_cases:
                errors.append(f"{path}.source_case_no 不在输入 cases 中: {source}")
            if source is not None and source == target:
                errors.append(f"{path}.source_case_no 不能等于 target_case_no")
            venue = link.get("venue_code")
            if venue is not None and venue not in allowed_venues:
                errors.append(f"{path}.venue_code 不在输入 venues 中: {venue}")

            start, end = link.get("exposure_start"), link.get("exposure_end")
            if isinstance(start, str) and isinstance(end, str):
                try:
                    start_time = datetime.fromisoformat(start.replace("Z", "+00:00"))
                    end_time = datetime.fromisoformat(end.replace("Z", "+00:00"))
                    if start_time > end_time:
                        errors.append(f"{path}.exposure_start 不能晚于 exposure_end")
                except ValueError:
                    # 日期格式错误已经由 JSON Schema 记录。
                    pass

            if list_name == "candidate_links":
                candidate_no = link.get("candidate_no")
                if candidate_no in seen_candidate_nos:
                    errors.append(f"{path}.candidate_no 重复")
                seen_candidate_nos.add(candidate_no)

    if errors:
        raise ValueError("最终输出校验失败：\n" + "\n".join(f"- {error}" for error in errors))
