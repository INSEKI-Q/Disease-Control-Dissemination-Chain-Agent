from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import threading
import unittest

from mini_agent.errors import LLMError
from mini_agent.llm import OpenAICompatibleModel
from mini_agent.settings import LLMSettings


class _Handler(BaseHTTPRequestHandler):
    received = []
    response_status = 200
    response_payload = {
        "choices": [{"message": {"role": "assistant", "content": '{"ok": true}'}}]
    }

    def do_POST(self):
        length = int(self.headers.get("Content-Length", "0"))
        body = self.rfile.read(length).decode("utf-8")
        type(self).received.append({
            "path": self.path,
            "auth": self.headers.get("Authorization"),
            "body": json.loads(body),
        })
        payload = json.dumps(type(self).response_payload).encode("utf-8")
        self.send_response(type(self).response_status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def log_message(self, *args):
        pass


class OpenAICompatibleTests(unittest.TestCase):
    def setUp(self):
        _Handler.received = []
        _Handler.response_status = 200
        _Handler.response_payload = {
            "choices": [{"message": {"role": "assistant", "content": '{"ok": true}'}}]
        }
        self.server = ThreadingHTTPServer(("127.0.0.1", 0), _Handler)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.port = self.server.server_address[1]

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(timeout=3)

    def test_chat_completions_request_and_response(self):
        config = LLMSettings(
            base_url=f"http://127.0.0.1:{self.port}/v1",
            api_key="test-key",
            model="test-model",
            temperature=0.2,
            max_tokens=321,
            timeout_seconds=5,
            json_mode=True,
        )
        model = OpenAICompatibleModel(config)
        result = model.generate([{"role": "user", "content": "hello"}])
        self.assertEqual(result, '{"ok": true}')
        self.assertEqual(_Handler.received[0]["path"], "/v1/chat/completions")
        self.assertEqual(_Handler.received[0]["auth"], "Bearer test-key")
        body = _Handler.received[0]["body"]
        self.assertEqual(body["model"], "test-model")
        self.assertEqual(body["max_tokens"], 321)
        self.assertEqual(body["messages"][0]["content"], "hello")
        self.assertEqual(body["response_format"], {"type": "json_object"})

    def test_full_chat_url_and_optional_json_mode(self):
        settings = LLMSettings(
            base_url=None,
            chat_completions_url=f"http://127.0.0.1:{self.port}/custom",
            api_key=None,
            model="test-model",
            json_mode=False,
        )
        OpenAICompatibleModel(settings).generate([{"role": "user", "content": "hi"}])
        request = _Handler.received[0]
        self.assertEqual(request["path"], "/custom")
        self.assertIsNone(request["auth"])
        self.assertNotIn("response_format", request["body"])

    def test_http_error_and_missing_config(self):
        _Handler.response_status = 429
        _Handler.response_payload = {"error": {"message": "rate limit"}}
        settings = LLMSettings(
            base_url=f"http://127.0.0.1:{self.port}",
            api_key="test-key",
            model="test-model",
            timeout_seconds=5,
        )
        with self.assertRaises(LLMError):
            OpenAICompatibleModel(settings).generate([{"role": "user", "content": "hi"}])
        with self.assertRaises(LLMError):
            OpenAICompatibleModel(LLMSettings(base_url=None, api_key=None, model=""))
