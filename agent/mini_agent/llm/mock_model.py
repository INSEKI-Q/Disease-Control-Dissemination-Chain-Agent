"""离线 mock 模型。

它不调用真的大模型，只把预先写好的 JSON 文本返回。
用途：验证 prompt -> 模型接口 -> 输出校验这条链路；结果不是模型推理。
"""

from dataclasses import dataclass

from ..errors import LLMError


@dataclass(frozen=True)
class MockModel:
    """模拟模型：generate(messages) 固定返回 response_text。"""

    response_text: str

    def generate(self, messages: list[dict]) -> str:
        if not messages:
            raise LLMError("messages 不能为空")
        return self.response_text
