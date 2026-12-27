"""读取并检查统一输入模板 agent-input-v0.2。

检查范围只有：
- JSON 是否合法、顶层是不是对象；
- 字段是否属于模板、必填字段是否缺失；
- 字段类型、字符串是否为空、日期时间格式；
- 分析窗口开始时间不能晚于结束时间。

不做码表、时间倒置、关联重复、业务规则清洗；那属于报告模块4。
"""

from copy import deepcopy
from datetime import datetime
import json
from pathlib import Path

from ..errors import AgentError, InputValidationError
from .fields import ARRAY_FIELDS, OPTIONAL_ARRAY_NAMES, TOP_LEVEL_FIELDS, WINDOW_FIELDS

# 当前唯一支持的输入模板版本。版本号不匹配时直接报错，避免模板悄悄漂移。
INPUT_SCHEMA_VERSION = "agent-input-v0.2"


def _is_nonempty_string(value) -> bool:
    """判断是不是非空字符串；纯空格的字符串不算。"""
    return isinstance(value, str) and bool(value.strip())


def _is_number(value) -> bool:
    """判断是不是数字；布尔值不是数字。"""
    return isinstance(value, (int, float)) and not isinstance(value, bool)


def _is_datetime_text(value) -> bool:
    """判断是不是可解析的 ISO 8601 时间字符串。"""
    if not isinstance(value, str) or not value.strip():
        return False
    try:
        datetime.fromisoformat(value.replace("Z", "+00:00"))
        return True
    except ValueError:
        return False


def _check_field_value(rule: dict, value, path: str, errors: list[str]) -> None:
    """检查一个字段值的类型；错误写进 errors 列表，不马上抛异常。"""
    kind = rule["type"]

    if kind == "string":
        if not _is_nonempty_string(value):
            errors.append(f"{path} 必须是非空字符串")
    elif kind == "integer":
        if not isinstance(value, int) or isinstance(value, bool):
            errors.append(f"{path} 必须是整数")
        elif rule.get("minimum") is not None and value < rule["minimum"]:
            errors.append(f"{path} 必须 >= {rule['minimum']}")
    elif kind == "number":
        if not _is_number(value):
            errors.append(f"{path} 必须是数字")
        elif rule.get("minimum") is not None and value < rule["minimum"]:
            errors.append(f"{path} 必须 >= {rule['minimum']}")
    elif kind == "datetime":
        if not _is_datetime_text(value):
            errors.append(f"{path} 必须是 ISO 8601 日期时间字符串")
    elif kind == "string_list":
        if not isinstance(value, list) or any(not _is_nonempty_string(item) for item in value):
            errors.append(f"{path} 必须是字符串数组")
    elif kind == "string_or_number":
        if not (isinstance(value, (str, int, float)) and not isinstance(value, bool)):
            errors.append(f"{path} 必须是字符串或数字")


def _check_object_fields(field_rules: dict, value, path: str, errors: list[str]) -> None:
    """检查一个对象：先看字段白名单，再逐个检查字段类型。"""
    if not isinstance(value, dict):
        errors.append(f"{path} 必须是对象")
        return

    unknown_fields = sorted(set(value) - set(field_rules))
    for field_name in unknown_fields:
        # 不允许模板之外的字段，避免前端/清洗代码写错字段名却悄悄混进来。
        errors.append(f"{path}.{field_name} 是模板之外字段")

    for field_name, rule in field_rules.items():
        child_path = f"{path}.{field_name}"
        # 可选字段不存在或值为 null 都表示“这次没有提供”。
        is_missing = field_name not in value or value[field_name] is None
        if is_missing:
            if rule["required"]:
                errors.append(f"{child_path} 是必填字段")
            continue
        _check_field_value(rule, value[field_name], child_path, errors)


def validate_input(data) -> list[str]:
    """检查输入数据，返回所有错误；返回空列表表示通过。"""
    errors: list[str] = []
    if not isinstance(data, dict):
        return ["输入必须是 JSON 对象"]

    # 第一步：检查顶层字段是否有拼写错误、缺少必填项。
    unknown_top = sorted(set(data) - set(TOP_LEVEL_FIELDS))
    for field_name in unknown_top:
        errors.append(f"$.{field_name} 是模板之外字段")

    for field_name, rule in TOP_LEVEL_FIELDS.items():
        path = f"$.{field_name}"
        is_missing = field_name not in data or data[field_name] is None
        if is_missing:
            if rule["required"]:
                errors.append(f"{path} 是必填字段")
            continue

        value = data[field_name]
        kind = rule["type"]
        if kind == "window":
            _check_object_fields(WINDOW_FIELDS, value, path, errors)
        elif kind.startswith("objects:"):
            if not isinstance(value, list):
                errors.append(f"{path} 必须是数组")
                continue
            target_name = kind.split(":", 1)[1]
            for index, item in enumerate(value):
                _check_object_fields(
                    ARRAY_FIELDS[target_name],
                    item,
                    f"{path}[{index}]",
                    errors,
                )
        else:
            _check_field_value(rule, value, path, errors)

    # 第二步：schema 版本是固定模板名，必须完全一致。
    if data.get("schema_version") != INPUT_SCHEMA_VERSION:
        errors.append(f"$.schema_version 必须为 {INPUT_SCHEMA_VERSION}")

    # 第三步：分析窗口不能倒置。
    window = data.get("analysis_window")
    if isinstance(window, dict):
        start = window.get("start_at")
        end = window.get("end_at")
        if _is_datetime_text(start) and _is_datetime_text(end):
            start_time = datetime.fromisoformat(start.replace("Z", "+00:00"))
            end_time = datetime.fromisoformat(end.replace("Z", "+00:00"))
            if start_time > end_time:
                errors.append("$.analysis_window.start_at 不能晚于 end_at")

    # 第四步：至少要有 1 个病例，否则无法生成传播链。
    cases = data.get("cases")
    if isinstance(cases, list) and len(cases) == 0:
        errors.append("$.cases 至少需要 1 条病例")

    return errors


def normalize_input(data: dict) -> dict:
    """检查输入；通过后把缺失的可选数组补成空数组再返回副本。"""
    errors = validate_input(data)
    if errors:
        raise InputValidationError(errors)

    normalized = deepcopy(data)
    for array_name in OPTIONAL_ARRAY_NAMES:
        if normalized.get(array_name) is None:
            normalized[array_name] = []
    return normalized


def load_input(path: str | Path) -> dict:
    """从磁盘读取 JSON 文件并返回已经检查、归一化好的输入数据。"""
    file_path = Path(path)
    try:
        text = file_path.read_text(encoding="utf-8")
        data = json.loads(text)
    except FileNotFoundError as exc:
        raise AgentError(f"找不到输入文件：{file_path}") from exc
    except json.JSONDecodeError as exc:
        raise InputValidationError([f"输入文件不是合法 JSON：{exc}"]) from exc
    except OSError as exc:
        raise AgentError(f"无法读取输入文件：{file_path}: {exc}") from exc
    return normalize_input(data)
