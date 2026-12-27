"""prompt 模块：把最小人设提示词、输出格式提示词和输入数据组装成消息。"""

from .build_messages import PROMPT_VERSION, build_messages

__all__ = ["build_messages", "PROMPT_VERSION"]
