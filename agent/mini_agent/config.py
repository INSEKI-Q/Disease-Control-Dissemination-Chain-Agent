"""大模型层环境变量配置。"""

from dataclasses import dataclass
import os

from .errors import LLMError


def _env_bool(name: str, default: bool) -> bool:
    value = os.environ.get(name)
    if value is None or value.strip() == "":
        return default
    return value.strip().lower() in {"1", "true", "yes", "y", "on"}


def _env_float(name: str, default: float) -> float:
    value = os.environ.get(name)
    if value is None or value.strip() == "":
        return default
    try:
        return float(value)
    except ValueError as exc:
        raise LLMError(f"环境变量 {name} 必须是数字") from exc


def _env_int(name: str, default: int) -> int:
    value = os.environ.get(name)
    if value is None or value.strip() == "":
        return default
    try:
        return int(value)
    except ValueError as exc:
        raise LLMError(f"环境变量 {name} 必须是整数") from exc


@dataclass(frozen=True)
class LLMConfig:
    """OpenAI 兼容 chat completions 的配置。

    文档 3.5 的“大模型”字段为 model、api_key、base_url、temperature、max_tokens；
    对应环境变量为 LLM_MODEL、LLM_API_KEY、LLM_BASE_URL、LLM_TEMPERATURE、LLM_MAX_TOKENS。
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
    def from_env(cls) -> "LLMConfig":
        return cls(
            base_url=os.environ.get("LLM_BASE_URL"),
            api_key=os.environ.get("LLM_API_KEY"),
            model=os.environ.get("LLM_MODEL", "").strip(),
            temperature=_env_float("LLM_TEMPERATURE", 0.2),
            max_tokens=_env_int("LLM_MAX_TOKENS", 4096),
            timeout_seconds=_env_float("LLM_TIMEOUT_SECONDS", 120.0),
            json_mode=_env_bool("LLM_JSON_MODE", True),
            chat_completions_url=os.environ.get("LLM_CHAT_COMPLETIONS_URL"),
        )

    def validate(self) -> None:
        if not self.model:
            raise LLMError("缺少环境变量 LLM_MODEL")
        if not self.chat_completions_url and not self.base_url:
            raise LLMError("缺少环境变量 LLM_BASE_URL（或 LLM_CHAT_COMPLETIONS_URL）")
        if self.max_tokens <= 0:
            raise LLMError("LLM_MAX_TOKENS 必须大于 0")
        if self.timeout_seconds <= 0:
            raise LLMError("LLM_TIMEOUT_SECONDS 必须大于 0")
