import os
import unittest
from unittest.mock import patch

from llm import openai_client


class _Message:
    content = "  {\"action\":\"final\",\"result\":{}}  "


class _Choice:
    message = _Message()


class _Response:
    choices = [_Choice()]


class _FakeCompletions:
    def __init__(self, record):
        self.record = record

    def create(self, **kwargs):
        self.record["create"] = kwargs
        return _Response()


class _FakeChat:
    def __init__(self, record):
        self.completions = _FakeCompletions(record)


class _FakeClient:
    record = None

    def __init__(self, **kwargs):
        self.record["client"] = kwargs
        self.chat = _FakeChat(self.record)


class LLMTests(unittest.TestCase):
    def test_call_llm_uses_env_and_returns_text(self):
        record = {}
        _FakeClient.record = record
        env = {
            "LLM_API_KEY": "test-key",
            "LLM_BASE_URL": "https://example.invalid/v1",
            "LLM_MODEL": "test-model",
            "LLM_TEMPERATURE": "0.3",
            "LLM_MAX_TOKENS": "1234",
        }
        with patch.dict(os.environ, env, clear=True), patch("llm.openai_client.OpenAI", _FakeClient):
            result = openai_client.call_llm([{"role": "user", "content": "hi"}])
        self.assertEqual(result, '{"action":"final","result":{}}')
        self.assertEqual(record["client"]["api_key"], "test-key")
        self.assertEqual(record["client"]["base_url"], "https://example.invalid/v1")
        self.assertEqual(record["create"]["model"], "test-model")
        self.assertEqual(record["create"]["temperature"], 0.3)
        self.assertEqual(record["create"]["max_tokens"], 1234)
        self.assertEqual(record["create"]["messages"][0]["content"], "hi")

    def test_defaults_when_only_api_key_set(self):
        record = {}
        _FakeClient.record = record
        with patch.dict(os.environ, {"LLM_API_KEY": "test-key"}, clear=True), patch("llm.openai_client.OpenAI", _FakeClient):
            openai_client.call_llm([{"role": "user", "content": "hi"}])
        self.assertEqual(record["client"]["base_url"], "https://api.deepseek.com/v1")
        self.assertEqual(record["create"]["model"], "deepseek-chat")
        self.assertEqual(record["create"]["temperature"], 0.1)

    def test_missing_api_key_has_clear_error(self):
        with patch.dict(os.environ, {}, clear=True), patch.object(
            openai_client, "_local_api_key", return_value=""
        ):
            with self.assertRaises(RuntimeError):
                openai_client.call_llm([{"role": "user", "content": "hi"}])

    def test_local_key_file_fallback(self):
        record = {}
        _FakeClient.record = record
        with patch.dict(os.environ, {}, clear=True), patch.object(
            openai_client, "_local_api_key", return_value="local-file-key"
        ), patch("llm.openai_client.OpenAI", _FakeClient):
            openai_client.call_llm([{"role": "user", "content": "hi"}])
        self.assertEqual(record["client"]["api_key"], "local-file-key")
