"""大模型层：OpenAI 兼容适配器与离线 mock。"""

from .openai_compatible import OpenAICompatibleClient
from .mock import MockLLMClient

__all__ = ["OpenAICompatibleClient", "MockLLMClient"]
