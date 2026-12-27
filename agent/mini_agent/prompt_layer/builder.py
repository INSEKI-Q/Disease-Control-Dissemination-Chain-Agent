"""最小 prompt 组装器。

这两段提示词是在用户允许下，按报告已有字段/枚举和已确认的 demo 约定起草的，
不是需求报告原文；不要把它们宣称为文档原文。
"""

import json
from pathlib import Path

PROMPT_VERSION = "mini-agent-prompt-draft-v0.1"
PROMPT_DIR = Path(__file__).resolve().parent / "prompts"


def _read_prompt(name: str) -> str:
    return (PROMPT_DIR / name).read_text(encoding="utf-8").strip()


class PromptBuilder:
    def __init__(
            self,
            persona_prompt: str | None = None,
            output_format_prompt: str | None = None,
    ):
        self.persona_prompt = (persona_prompt or _read_prompt("persona_system.txt")).strip()
        self.output_format_prompt = (output_format_prompt or _read_prompt("output_format.txt")).strip()
        if not self.persona_prompt or not self.output_format_prompt:
            raise ValueError("persona_system.txt 和 output_format.txt 不能为空")

    @property
    def prompt_version(self) -> str:
        return PROMPT_VERSION

    def build_messages(self, input_bundle: dict) -> list[dict]:
        """返回 OpenAI chat messages：1 条 system + 1 条 user。"""
        input_json = json.dumps(input_bundle, ensure_ascii=False, indent=2)
        system_message = self.persona_prompt + "\n\n" + self.output_format_prompt
        return [
            {"role": "system", "content": system_message},
            {"role": "user", "content": "以下为本次唯一输入数据（JSON）：\n" + input_json},
        ]
