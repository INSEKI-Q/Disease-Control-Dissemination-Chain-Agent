"""第 1 块：大模型连接配置。

这个文件只做一件事：把 messages 发给 OpenAI 兼容的大模型，并返回模型文本。
密钥、地址和模型名都从环境变量读取，不写死在代码里。
"""

import os

from openai import OpenAI

# 没有设置环境变量时使用这些默认值；适配 DeepSeek 的 OpenAI 兼容接口。
DEFAULT_BASE_URL = "https://api.deepseek.com/v1"
DEFAULT_MODEL = "deepseek-chat"


def call_llm(messages):
    """调用大模型，返回 choices[0].message.content.strip()。

    环境变量：
    - LLM_API_KEY：必须设置
    - LLM_BASE_URL：OpenAI 兼容地址，默认 https://api.deepseek.com/v1
    - LLM_MODEL：模型名，默认 deepseek-chat
    - LLM_TEMPERATURE：温度，默认 0.1
    - LLM_MAX_TOKENS：最大输出 token，默认 4096
    """
    api_key = os.getenv("LLM_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError("请先设置环境变量 LLM_API_KEY")

    client = OpenAI(
        api_key=api_key,
        base_url=os.getenv("LLM_BASE_URL", DEFAULT_BASE_URL),
    )
    response = client.chat.completions.create(
        model=os.getenv("LLM_MODEL", DEFAULT_MODEL),
        messages=messages,
        temperature=float(os.getenv("LLM_TEMPERATURE", "0.1")),
        max_tokens=int(os.getenv("LLM_MAX_TOKENS", "4096")),
    )
    content = response.choices[0].message.content
    if not content:
        raise RuntimeError("大模型没有返回内容")
    return content.strip()
