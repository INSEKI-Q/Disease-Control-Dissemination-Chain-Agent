"""OpenAI 兼容的 chat completions HTTP 适配器。

只依赖 Python 标准库。不使用厂商 SDK，业务代码不绑定具体厂商。
"""

from dataclasses import dataclass
import json
import urllib.error
import urllib.request

from ..config import LLMConfig
from ..errors import LLMError


@dataclass(frozen=True)
class OpenAICompatibleClient:
    config: LLMConfig

    def __post_init__(self):
        self.config.validate()

    def complete(self, messages: list[dict]) -> str:
        if not isinstance(messages, list) or not messages:
            raise LLMError("messages 不能为空")

        payload = {
            "model": self.config.model,
            "messages": messages,
            "temperature": self.config.temperature,
            "max_tokens": self.config.max_tokens,
        }
        if self.config.json_mode:
            payload["response_format"] = {"type": "json_object"}

        headers = {"Content-Type": "application/json"}
        if self.config.api_key and self.config.api_key.strip():
            headers["Authorization"] = "Bearer " + self.config.api_key.strip()

        request = urllib.request.Request(
            self._chat_url(),
            data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
            headers=headers,
            method="POST",
        )
        try:
            with urllib.request.urlopen(request, timeout=self.config.timeout_seconds) as response:
                raw = response.read().decode("utf-8", errors="replace")
        except urllib.error.HTTPError as exc:
            body = exc.read().decode("utf-8", errors="replace")
            raise LLMError(f"大模型接口返回 HTTP {exc.code}: {body[:500]}") from exc
        except urllib.error.URLError as exc:
            raise LLMError(f"大模型接口连接失败: {exc.reason}") from exc
        except TimeoutError as exc:
            raise LLMError("大模型接口调用超时") from exc

        try:
            data = json.loads(raw)
            content = data["choices"][0]["message"]["content"]
            if isinstance(content, list):
                # 兼容部分 OpenAI 兼容服务返回的分段 content。
                content = "".join(
                    part.get("text", "") if isinstance(part, dict) else str(part)
                    for part in content
                )
            if not isinstance(content, str) or not content.strip():
                raise LLMError("大模型返回的 choices[0].message.content 为空")
            return content
        except (ValueError, KeyError, IndexError, TypeError) as exc:
            raise LLMError("大模型响应不是预期的 choices[0].message.content 结构") from exc

    def _chat_url(self) -> str:
        if self.config.chat_completions_url:
            return self.config.chat_completions_url.strip()
        base = (self.config.base_url or "").strip().rstrip("/")
        if base.endswith("/chat/completions"):
            return base
        return base + "/chat/completions"
