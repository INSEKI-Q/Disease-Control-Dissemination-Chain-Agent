"""大模型目录：对外只提供两个实现：

- OpenAICompatibleModel：通过 OpenAI 兼容 HTTP 接口调用真实模型；
- MockModel：读取本地夹具，不访问网络，只用于离线演示和测试。
"""

from .mock_model import MockModel
from .openai_api import OpenAICompatibleModel

__all__ = ["OpenAICompatibleModel", "MockModel"]
