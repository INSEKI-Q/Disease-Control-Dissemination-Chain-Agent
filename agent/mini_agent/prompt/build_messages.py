"""把输入数据组装成 OpenAI chat messages。

当前 prompt 只有两部分：
1. persona_system.txt：最小人设提示词；
2. output_format.txt：输出格式提示词。

没有知识库检索结果，也没有工具调用结果。

注意：这两段提示词是经用户允许后按报告字段起草的，不是报告原文。
"""

import json
from pathlib import Path

# 起草版 prompt 的版本号；改提示词时应一起修改它。
PROMPT_VERSION = "mini-agent-prompt-draft-v0.1"

# 提示词文本所在的目录。
TEMPLATE_DIR = Path(__file__).resolve().parent / "templates"


def _read_template(filename: str) -> str:
    """读取 prompts/templates 目录下的一个文本文件。"""
    return (TEMPLATE_DIR / filename).read_text(encoding="utf-8").strip()


def build_messages(
        input_data: dict,
        persona_text: str | None = None,
        output_format_text: str | None = None,
) -> list[dict]:
    """返回两条 chat 消息：

    1. system：人设提示词 + 输出格式提示词；
    2. user：本次统一输入 JSON。

    传入 persona_text / output_format_text 可以覆盖文件内容，方便测试。
    """
    persona = (persona_text or _read_template("persona_system.txt")).strip()
    output_format = (output_format_text or _read_template("output_format.txt")).strip()
    if not persona or not output_format:
        raise ValueError("persona_system.txt 和 output_format.txt 不能为空")

    input_json = json.dumps(input_data, ensure_ascii=False, indent=2)
    return [
        {
            "role": "system",
            # 两段提示词都放在系统消息里，它们共同约束模型输出。
            "content": persona + "\n\n" + output_format,
        },
        {
            "role": "user",
            # user 消息只放数据，不再塞入知识库或工具结果。
            "content": "以下为本次唯一输入数据（JSON）：\n" + input_json,
        },
    ]
