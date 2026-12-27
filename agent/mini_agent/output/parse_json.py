"""从模型返回的文本中取出 JSON 对象。"""

import json

from ..errors import OutputParseError


def _remove_markdown_code_fence(text: str) -> str:
    """去掉模型偶尔多加的 ```json ... ``` 围栏。"""
    text = text.strip().lstrip("\ufeff")
    if text.startswith("```"):
        lines = text.splitlines()
        if lines and lines[0].strip().lower() in {"```", "```json"}:
            lines = lines[1:]
        if lines and lines[-1].strip() == "```":
            lines = lines[:-1]
        text = "\n".join(lines).strip()
    return text


def parse_json_output(raw_text: str) -> dict:
    """把模型回复解析成 JSON 对象。

    正常要求模型只返回 JSON；这里仍兼容去掉 Markdown 代码围栏，
    以及 JSON 前后夹带少量说明文字的情况。
    解析失败时抛 OutputParseError。
    """
    if not isinstance(raw_text, str) or not raw_text.strip():
        raise OutputParseError("模型返回内容为空")

    text = _remove_markdown_code_fence(raw_text)
    try:
        data = json.loads(text)
    except json.JSONDecodeError:
        # 有些 OpenAI 兼容服务会带上解释文字；尝试从第一个 { 截取到最后一个 }。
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
