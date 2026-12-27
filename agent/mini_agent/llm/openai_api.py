"""调用 OpenAI 兼容大模型的 HTTP 客户端。

这里只使用 Python 标准库 urllib，不依赖厂商 SDK。
接口格式：POST <base_url>/chat/completions。
"""

from dataclasses import dataclass
import json
import urllib.error
import urllib.request

from ..errors import LLMError
from ..settings import LLMSettings


@dataclass(frozen=True)
class OpenAICompatibleModel:
    """一个可调用的 OpenAI 兼容模型。

    只需要调用 generate(messages) 就能得到模型回复文本。
    messages 是标准的 chat 消息数组，例如：
        [{"role": "system", "content": "..."},
         {"role": "user", "content": "..."}]
    """

    settings: LLMSettings

    def __post_init__(self):
        # 构造对象时先检查必要配置，避免请求发到一半才报错。
        self.settings.check()

    def generate(self, messages: list[dict]) -> str:
        """把 messages 发给模型，返回 choices[0].message.content 文本。"""
        if not isinstance(messages, list) or not messages:
            raise LLMError("messages 不能为空")

        request_body = {
            "model": self.settings.model,
            "messages": messages,
            "temperature": self.settings.temperature,
            # 报告 3.5 的“大模型”字段使用 max_tokens 这个名字。
            "max_tokens": self.settings.max_tokens,
        }
        if self.settings.json_mode:
            # 提示模型返回 JSON；个别兼容服务不支持时可设置 LLM_JSON_MODE=false 关闭。
            request_body["response_format"] = {"type": "json_object"}

        headers = {"Content-Type": "application/json"}
        if self.settings.api_key and self.settings.api_key.strip():
            headers["Authorization"] = "Bearer " + self.settings.api_key.strip()

        request = urllib.request.Request(
            self._chat_url(),
            data=json.dumps(request_body, ensure_ascii=False).encode("utf-8"),
            headers=headers,
            method="POST",
        )
        try:
            with urllib.request.urlopen(request, timeout=self.settings.timeout_seconds) as response:
                raw_text = response.read().decode("utf-8", errors="replace")
        except urllib.error.HTTPError as exc:
            # HTTP 错误时把服务端返回的一小段内容也带上，便于排查。
            error_body = exc.read().decode("utf-8", errors="replace")
            raise LLMError(f"大模型接口返回 HTTP {exc.code}: {error_body[:500]}") from exc
        except urllib.error.URLError as exc:
            raise LLMError(f"大模型接口连接失败: {exc.reason}") from exc
        except TimeoutError as exc:
            raise LLMError("大模型接口调用超时") from exc

        return self._read_message_content(raw_text)

    @staticmethod
    def _read_message_content(raw_text: str) -> str:
        """从 OpenAI 兼容响应 JSON 中取出模型回复文本。"""
        try:
            data = json.loads(raw_text)
            content = data["choices"][0]["message"]["content"]
            if isinstance(content, list):
                # 少数服务把 content 返回成 [{"type":"text","text":"..."}]。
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
        """把 base_url 拼成完整的 chat completions 地址。"""
        if self.settings.chat_completions_url:
            return self.settings.chat_completions_url.strip()
        base = (self.settings.base_url or "").strip().rstrip("/")
        if base.endswith("/chat/completions"):
            return base
        return base + "/chat/completions"
