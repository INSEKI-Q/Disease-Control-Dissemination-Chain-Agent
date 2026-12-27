"""第 2 块：输入数据。

读取统一输入模板 agent-input-v0.2，并用 schemas/agent-input-v0.2.schema.json
检查字段。这里只检查“模板结构”，不做业务规则清洗。
"""

import json
from datetime import datetime
from copy import deepcopy
from pathlib import Path

from jsonschema import Draft202012Validator, FormatChecker

# 项目根目录 agent/，用来找到 schemas/ 下的 JSON Schema。
BASE_DIR = Path(__file__).resolve().parent.parent
INPUT_SCHEMA_PATH = BASE_DIR / "schemas" / "agent-input-v0.2.schema.json"
INPUT_SCHEMA = json.loads(INPUT_SCHEMA_PATH.read_text(encoding="utf-8"))

# 这些数组可以不出现在输入里；读取时统一补成空数组，后面就不用到处判断 None。
OPTIONAL_ARRAYS = (
    "persons",
    "venues",
    "tracks",
    "contacts",
    "lab_results",
    "epi_records",
    "rule_params",
)

# JSON Schema 校验器：同时检查格式（例如 date-time）。
INPUT_VALIDATOR = Draft202012Validator(INPUT_SCHEMA, format_checker=FormatChecker())


def _error_path(error) -> str:
    """把 jsonschema 的路径变成 $.cases[0].case_no 这种好读的形式。"""
    path = "$"
    for part in error.absolute_path:
        if isinstance(part, int):
            path += f"[{part}]"
        else:
            path += f".{part}"
    return path


def validate_input_data(data) -> list[str]:
    """返回输入数据的所有模板错误；空列表表示通过。"""
    if not isinstance(data, dict):
        return ["输入必须是 JSON 对象"]

    errors = [
        f"{_error_path(error)}: {error.message}"
        for error in sorted(
            INPUT_VALIDATOR.iter_errors(data),
            key=lambda item: list(item.absolute_path),
        )
    ]

    # JSON Schema 不比较两个时间的大小，这里单独检查时间窗口是否倒置。
    window = data.get("analysis_window")
    if isinstance(window, dict):
        start = window.get("start_at")
        end = window.get("end_at")
        if isinstance(start, str) and isinstance(end, str):
            try:
                start_time = datetime.fromisoformat(start.replace("Z", "+00:00"))
                end_time = datetime.fromisoformat(end.replace("Z", "+00:00"))
                if start_time > end_time:
                    errors.append("$.analysis_window.start_at 不能晚于 end_at")
            except ValueError:
                # 格式问题已经由 JSON Schema 报告，这里不重复报。
                pass

    return errors


def normalize_input(data: dict) -> dict:
    """校验输入，并返回把缺失可选数组补成空数组后的副本。"""
    errors = validate_input_data(data)
    if errors:
        raise ValueError("输入数据校验失败：\n" + "\n".join(f"- {error}" for error in errors))

    normalized = deepcopy(data)
    for array_name in OPTIONAL_ARRAYS:
        if normalized.get(array_name) is None:
            normalized[array_name] = []
    return normalized


def load_input(path) -> dict:
    """读取输入 JSON，检查模型，并把缺失的可选数组补成空数组。"""
    file_path = Path(path)
    try:
        data = json.loads(file_path.read_text(encoding="utf-8"))
    except FileNotFoundError as exc:
        raise FileNotFoundError(f"找不到输入文件：{file_path}") from exc
    except json.JSONDecodeError as exc:
        raise ValueError(f"输入文件不是合法 JSON：{file_path}: {exc}") from exc
    return normalize_input(data)
