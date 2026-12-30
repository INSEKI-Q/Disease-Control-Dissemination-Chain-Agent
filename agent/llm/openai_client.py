"""第 1 块：大模型连接配置。

这个文件只做一件事：把 messages 发给 OpenAI 兼容的大模型，并返回模型文本。
密钥从环境变量读取；未设置时读取本地文件 agent/.llm_api_key.local（已 gitignore），
不把密钥写死在代码里。地址和模型名从环境变量读取。
"""

import os
from pathlib import Path

from openai import OpenAI

# 没有设置环境变量时使用这些默认值；适配 DeepSeek 的 OpenAI 兼容接口。
DEFAULT_BASE_URL = "https://api.deepseek.com/v1"
DEFAULT_MODEL = "deepseek-chat"


def _local_api_key():
    """Read the optional local-only key file kept outside git."""
    path = Path(__file__).resolve().parent.parent / ".llm_api_key.local"
    try:
        return path.read_text(encoding="utf-8").strip()
    except OSError:
        return ""


def call_llm(messages):
    """调用大模型，返回 choices[0].message.content.strip()。

    环境变量：
    - LLM_API_KEY：必须设置
    - LLM_BASE_URL：OpenAI 兼容地址，默认 https://api.deepseek.com/v1
    - LLM_MODEL：模型名，默认 deepseek-chat
    - LLM_TEMPERATURE：温度，默认 0.1
    - LLM_MAX_TOKENS：最大输出 token，默认 8192（大数据集多候选链需要更长 JSON）
    """
    api_key = os.getenv("LLM_API_KEY", "").strip() or _local_api_key()
    if not api_key:
        raise RuntimeError("请先设置环境变量 LLM_API_KEY，或创建 agent/.llm_api_key.local")

    client = OpenAI(
        api_key=api_key,
        base_url=os.getenv("LLM_BASE_URL", DEFAULT_BASE_URL),
    )
    response = client.chat.completions.create(
        model=os.getenv("LLM_MODEL", DEFAULT_MODEL),
        messages=messages,
        temperature=float(os.getenv("LLM_TEMPERATURE", "0.1")),
        max_tokens=int(os.getenv("LLM_MAX_TOKENS", "8192")),
    )
    content = response.choices[0].message.content
    if not content:
        raise RuntimeError("大模型没有返回内容")
    return content.strip()
