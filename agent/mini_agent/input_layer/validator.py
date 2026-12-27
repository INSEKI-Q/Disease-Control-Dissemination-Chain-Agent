"""输入层校验：只校验结构、必填项、类型和基础时间关系。"""

from copy import deepcopy
from datetime import datetime
import re

from ..errors import InputValidationError
from .spec import OBJECT_SPECS, OPTIONAL_ARRAY_NAMES, TOP_LEVEL_SPEC, WINDOW_SPEC, FieldSpec

INPUT_SCHEMA_VERSION = "agent-input-v0.2"


def _is_number(value) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool)


def _is_str(value) -> bool:
    return isinstance(value, str) and bool(value.strip())


def _is_datetime(value) -> bool:
    if not isinstance(value, str) or not value.strip():
        return False
    try:
        datetime.fromisoformat(value.replace("Z", "+00:00"))
        return True
    except ValueError:
        return False


def _validate_scalar(field: FieldSpec, value, path: str, errors: list[str]) -> None:
    kind = field.kind
    if kind == "str":
        if not _is_str(value):
            errors.append(f"{path} 必须是非空字符串")
    elif kind == "int":
        if not isinstance(value, int) or isinstance(value, bool):
            errors.append(f"{path} 必须是整数")
        elif field.minimum is not None and value < field.minimum:
            errors.append(f"{path} 必须 >= {field.minimum}")
    elif kind == "number":
        if not _is_number(value):
            errors.append(f"{path} 必须是数字")
        elif field.minimum is not None and value < field.minimum:
            errors.append(f"{path} 必须 >= {field.minimum}")
    elif kind == "datetime":
        if not _is_datetime(value):
            errors.append(f"{path} 必须是 ISO 8601 日期时间字符串")
    elif kind == "str_list":
        if not isinstance(value, list) or any(not _is_str(item) for item in value):
            errors.append(f"{path} 必须是字符串数组")
    elif kind == "scalar":
        if not (isinstance(value, (str, int, float)) and not isinstance(value, bool)):
            errors.append(f"{path} 必须是字符串或数字")


def _validate_object_fields(spec, value, path: str, errors: list[str]) -> None:
    if not isinstance(value, dict):
        errors.append(f"{path} 必须是对象")
        return
    allowed = set(spec.fields)
    unknown = sorted(set(value) - allowed)
    for name in unknown:
        errors.append(f"{path}.{name} 是模板之外字段")
    for name, field in spec.fields.items():
        child_path = f"{path}.{name}"
        present = name in value and value[name] is not None
        if not present:
            if field.required:
                errors.append(f"{child_path} 是必填字段")
            continue
        _validate_scalar(field, value[name], child_path, errors)


def validate_input(data) -> list[str]:
    """返回错误列表；空列表表示通过。"""
    errors: list[str] = []
    if not isinstance(data, dict):
        return ["输入必须是 JSON 对象"]

    _validate_object_fields(TOP_LEVEL_SPEC, data, "$", errors)
    if data.get("schema_version") != INPUT_SCHEMA_VERSION:
        errors.append(f"$.schema_version 必须为 {INPUT_SCHEMA_VERSION}")

    window = data.get("analysis_window")
    if isinstance(window, dict):
        _validate_object_fields(WINDOW_SPEC, window, "$.analysis_window", errors)
        start = window.get("start_at")
        end = window.get("end_at")
        if _is_datetime(start) and _is_datetime(end):
            if datetime.fromisoformat(start.replace("Z", "+00:00")) > datetime.fromisoformat(end.replace("Z", "+00:00")):
                errors.append("$.analysis_window.start_at 不能晚于 end_at")

    cases = data.get("cases")
    if isinstance(cases, list) and len(cases) == 0:
        errors.append("$.cases 至少需要 1 条病例")

    for array_name, spec in OBJECT_SPECS.items():
        value = data.get(array_name)
        if value is None:
            continue
        if not isinstance(value, list):
            errors.append(f"$.{array_name} 必须是数组")
            continue
        for index, item in enumerate(value):
            _validate_object_fields(spec, item, f"$.{array_name}[{index}]", errors)
    return errors


def normalize_input(data: dict) -> dict:
    """校验并返回浅归一化后的副本；缺失的可选数组按空数组处理。"""
    errors = validate_input(data)
    if errors:
        raise InputValidationError(errors)
    normalized = deepcopy(data)
    for array_name in OPTIONAL_ARRAY_NAMES:
        if normalized.get(array_name) is None:
            normalized[array_name] = []
    return normalized
