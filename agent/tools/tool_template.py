"""工具模板（对应报告模块9“工具/Skill 调用模块”的预留定义）。

当前没有具体业务工具。以后新增工具时，按这个模板登记：
- tool_id：工具唯一标识，也是模型 tool_call 里使用的名字；
- tool_message：给模型看的工具说明；
- parameters：参数 JSON Schema；
- implementation：具体 Python 实现函数；
- read_only：只允许只读工具；
- timeout_seconds / max_retries：调用超时与重试配置。
"""

from dataclasses import dataclass, field
from typing import Any, Callable


@dataclass(frozen=True)
class ToolTemplate:
    """一个工具的完整定义模板。

    示例（没有实际实现时可以只填 tool_id/tool_message/parameters）：
        ToolTemplate(
            tool_id="query_cases",
            tool_message="按关键词查询病例",
            parameters={"type": "object", "properties": {"keyword": {"type": "string"}}},
            implementation=query_cases,
        )
    """

    tool_id: str
    tool_message: str
    implementation: Callable[..., Any] | None = None
    parameters: dict = field(default_factory=dict)
    read_only: bool = True
    timeout_seconds: float = 30.0
    max_retries: int = 0

    def to_prompt_dict(self) -> dict:
        """转成可 JSON 序列化的模型可见信息（不暴露 Python 函数）。"""
        return {
            "tool_id": self.tool_id,
            "tool_message": self.tool_message,
            "parameters": self.parameters,
        }
