"""离线 mock 模型。

只按顺序返回预先写好的模型回复，用来在不需要 API Key 时演示“模型要调工具 ->
工具返回 -> 模型给最终结论”的循环。不是真实模型推理结果。
"""


class MockLLM:
    """把 responses 列表当成一次模型会话的连续回复。"""

    def __init__(self, responses):
        self.responses = list(responses)
        self.call_count = 0

    def __call__(self, messages):
        if self.call_count >= len(self.responses):
            raise RuntimeError("mock 回复已用完，模型还没有返回 final")
        reply = self.responses[self.call_count]
        self.call_count += 1
        return reply
