"""Minimal, deterministic PII protection before an input reaches the LLM.

The Agent input contract uses pseudonymous person/case codes rather than names,
ID numbers or phone numbers.  This guard is a second line of defence for free
text (for example epi_records.text) and removes accidentally supplied personal
fields before the input file is written for agent.py.
"""

from __future__ import annotations

import json
import re


PHONE_RE = re.compile(r"(?<!\d)(?:\+?86[- ]?)?1[3-9]\d{9}(?!\d)")
ID_RE = re.compile(r"(?<!\d)\d{17}[\dXx](?!\d)")
EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
NAMED_RE = re.compile(
    r"(姓名|患者姓名|患儿家长姓名|家长姓名|联系人|填卡医生)[：:]\s*([\u4e00-\u9fff·]{2,12})"
)

FORBIDDEN_KEYS = {
    "name", "patient_name", "patientName", "real_name", "realName",
    "id_card", "idCard", "id_number", "idNumber", "phone", "mobile", "telephone",
    "姓名", "患者姓名", "患儿家长姓名", "家长姓名", "有效证件号", "联系电话",
}


def _mask_match(match: re.Match[str]) -> str:
    value = match.group(0)
    if len(value) <= 4:
        return "*" * len(value)
    return value[:2] + "*" * max(4, len(value) - 6) + value[-4:]


def mask_text(value: str) -> tuple[str, int]:
    """Mask common identifiers and return (masked value, match count)."""
    count = 0

    def replace(pattern: re.Pattern[str], text: str, repl) -> str:
        nonlocal count
        new_text, hits = pattern.subn(repl, text)
        count += hits
        return new_text

    text = str(value)
    text = replace(EMAIL_RE, text, _mask_match)
    text = replace(ID_RE, text, _mask_match)
    text = replace(PHONE_RE, text, _mask_match)
    text = replace(NAMED_RE, text, r"\1：***")
    return text, count


def sanitize_agent_input(agent_input: dict) -> tuple[dict, dict]:
    """Return a sanitized copy of an agent-input-like structure.

    The allowed input schema never contains names, ID numbers or telephone
    numbers.  For defence in depth, forbidden field names are dropped and
    phone/ID/email fragments embedded in free text are masked before the
    temporary agent input file is written.
    """
    report = {
        "policy": "PII_MINIMIZATION_V1",
        "maskedMatches": 0,
        "removedSensitiveFields": 0,
    }

    def walk(value):
        if isinstance(value, dict):
            cleaned = {}
            for key, child in value.items():
                if str(key) in FORBIDDEN_KEYS:
                    report["removedSensitiveFields"] += 1
                    continue
                cleaned[key] = walk(child)
            return cleaned
        if isinstance(value, list):
            return [walk(item) for item in value]
        if isinstance(value, str):
            masked, hits = mask_text(value)
            report["maskedMatches"] += hits
            return masked
        return value

    cleaned = walk(json.loads(json.dumps(agent_input, ensure_ascii=False)))
    return cleaned, report
