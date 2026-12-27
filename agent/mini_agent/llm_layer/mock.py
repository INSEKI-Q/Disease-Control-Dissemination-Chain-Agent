"""离线 mock 大模型客户端。

仅用于验证 prompt -> 大模型层接口 -> 输出解析/校验链路；
返回的 JSON 是开发夹具，不是真实模型推理结果。
"""

from dataclasses import dataclass

from ..errors import LLMError


@dataclass(frozen=True)
class MockLLMClient:
    response_text: str

    def complete(self, messages: list[dict]) -> str:
        if not messages:
            raise LLMError("messages 不能为空")
        return self.response_text
