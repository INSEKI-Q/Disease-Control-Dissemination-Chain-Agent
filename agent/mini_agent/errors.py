"""最小 Agent 的错误类型。"""


class AgentError(Exception):
    """所有可预期 demo 错误的基类。"""


class InputValidationError(AgentError):
    """输入模板不符合 agent-input-v0.2 约定。"""

    def __init__(self, errors):
        self.errors = list(errors)
        super().__init__("输入校验失败：\n" + "\n".join(f"- {error}" for error in self.errors))


class LLMError(AgentError):
    """大模型调用失败。"""


class OutputParseError(AgentError):
    """模型返回的文本不是合法 JSON 对象。"""


class OutputValidationError(AgentError):
    """模型 JSON 不符合输出模板或业务枚举。"""

    def __init__(self, errors):
        self.errors = list(errors)
        super().__init__("输出校验失败：\n" + "\n".join(f"- {error}" for error in self.errors))
