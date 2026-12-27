"""从模型文本中解析 JSON 对象。"""

import json

from ..errors import OutputParseError


def _strip_code_fence(text: str) -> str:
    text = text.strip().lstrip("\ufeff")
    if text.startswith("```"):
        lines = text.splitlines()
        if lines and lines[0].strip().lower() in {"```", "```json"}:
            lines = lines[1:]
        if lines and lines[-1].strip() == "```":
            lines = lines[:-1]
        text = "\n".join(lines).strip()
    return text


def parse_model_json(raw_text: str) -> dict:
    if not isinstance(raw_text, str) or not raw_text.strip():
        raise OutputParseError("模型返回内容为空")
    text = _strip_code_fence(raw_text)
    try:
        data = json.loads(text)
    except json.JSONDecodeError:
        # 对少数在 JSON 前/后夹带一句说明的兼容服务，尝试截取最外层对象。
        start = text.find("{")
        end = text.rfind("}")
        if start < 0 or end <= start:
            raise OutputParseError("模型返回不是合法 JSON 对象")
        try:
            data = json.loads(text[start:end + 1])
        except json.JSONDecodeError as exc:
            raise OutputParseError("模型返回不是合法 JSON 对象") from exc
    if not isinstance(data, dict):
        raise OutputParseError("模型返回 JSON 的顶层必须是对象")
    return data
