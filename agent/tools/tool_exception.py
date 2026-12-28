"""工具层业务异常。

异常码按报告模块6/9：
- TOOL-4001 参数错误
- TOOL-4011 内部鉴权失败
- TOOL-4031 无权限
- TOOL-5001 工具执行失败 / 规则计算失败 / 图查询失败
"""


class ToolException(Exception):
    PARAM_ERROR = "TOOL-4001"
    AUTH_FAILED = "TOOL-4011"
    NO_PERMISSION = "TOOL-4031"
    TOOL_FAILED = "TOOL-5001"

    def __init__(self, business_code: str, message: str, trace_id: str | None = None):
        super().__init__(message)
        self.business_code = business_code
        self.message = message
        self.trace_id = trace_id
