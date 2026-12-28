"""模块8 知识库检索业务异常。"""


class KnowledgeException(Exception):
    """对应报告模块8的业务异常码。"""

    PARAM_ERROR = "KB-4001"
    RETRIEVAL_FAILED = "KB-5001"

    def __init__(self, business_code: str, message: str):
        super().__init__(message)
        self.business_code = business_code
        self.message = message
