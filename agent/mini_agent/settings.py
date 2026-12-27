"""大模型接口的连接配置。

这个文件只负责“从环境变量读取设置”，不负责发送请求。
实际发送 HTTP 请求的代码在 llm/openai_api.py。
"""

from dataclasses import dataclass
import os

from .errors import LLMError


def _read_flag(name: str, default: bool) -> bool:
    """读取 true/false 型环境变量；没有设置时使用默认值。"""
    value = os.environ.get(name)
    if value is None or value.strip() == "":
        return default
    return value.strip().lower() in {"1", "true", "yes", "y", "on"}


def _read_float(name: str, default: float) -> float:
    """读取数字型环境变量；格式错误时给出明确错误。"""
    value = os.environ.get(name)
    if value is None or value.strip() == "":
        return default
    try:
        return float(value)
    except ValueError as exc:
        raise LLMError(f"环境变量 {name} 必须是数字") from exc


def _read_int(name: str, default: int) -> int:
    """读取整数型环境变量；格式错误时给出明确错误。"""
    value = os.environ.get(name)
    if value is None or value.strip() == "":
        return default
    try:
        return int(value)
    except ValueError as exc:
        raise LLMError(f"环境变量 {name} 必须是整数") from exc


@dataclass(frozen=True)
class LLMSettings:
    """一次大模型调用的设置。

    对应报告 3.5 的“大模型”字段：
    model、api_key、base_url、temperature、max_tokens。
    这些值都可以通过同名含义的环境变量传入，避免把密钥写进代码。
    """

    base_url: str | None
    api_key: str | None
    model: str
    temperature: float = 0.2
    max_tokens: int = 4096
    timeout_seconds: float = 120.0
    json_mode: bool = True
    chat_completions_url: str | None = None

    @classmethod
    def from_env(cls) -> "LLMSettings":
        """从当前进程的环境变量创建设置。"""
        return cls(
            base_url=os.environ.get("LLM_BASE_URL"),
            api_key=os.environ.get("LLM_API_KEY"),
            model=os.environ.get("LLM_MODEL", "").strip(),
            temperature=_read_float("LLM_TEMPERATURE", 0.2),
            max_tokens=_read_int("LLM_MAX_TOKENS", 4096),
            timeout_seconds=_read_float("LLM_TIMEOUT_SECONDS", 120.0),
            json_mode=_read_flag("LLM_JSON_MODE", True),
            chat_completions_url=os.environ.get("LLM_CHAT_COMPLETIONS_URL"),
        )

    def check(self) -> None:
        """在真正发请求前检查明显的配置缺失。"""
        if not self.model:
            raise LLMError("缺少环境变量 LLM_MODEL")
        if not self.chat_completions_url and not self.base_url:
            raise LLMError("缺少环境变量 LLM_BASE_URL（或 LLM_CHAT_COMPLETIONS_URL）")
        if self.max_tokens <= 0:
            raise LLMError("LLM_MAX_TOKENS 必须大于 0")
        if self.timeout_seconds <= 0:
            raise LLMError("LLM_TIMEOUT_SECONDS 必须大于 0")
