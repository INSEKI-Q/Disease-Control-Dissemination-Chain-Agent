"""本地演示用的 Agent 重新推理桥接服务。

前端“重新 AI 推理”按钮会调用这里的 POST /api/agent/rerun。服务只有在真正启动
子进程运行 agent.py（不传 --mock）后才把结果返回给前端，不再用固定 5 秒的动画
冒充大模型。模型密钥仍由 LLM_API_KEY 环境变量提供，不从浏览器接收密钥。

启动（在 agent 目录，且已设置 LLM_API_KEY）：
    python -X utf8 reinfer_server.py 8100

健康检查：GET http://127.0.0.1:8100/api/health
"""

from __future__ import annotations

import json
import os
import re
import subprocess
import sys
import time
from pathlib import Path
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from tempfile import TemporaryDirectory

from knowledge import search_knowledge
from privacy import sanitize_agent_input


AGENT_DIR = Path(__file__).resolve().parent
PORT = 8100
MAX_BODY_BYTES = 20 * 1024 * 1024
MAX_AGENT_SECONDS = int(os.getenv("AGENT_TIMEOUT_SECONDS", "600"))
AGENT_CONTEXT_MAX_TOKENS = int(os.getenv("AGENT_CONTEXT_MAX_TOKENS", "32000"))
AGENT_MAX_STEPS = int(os.getenv("AGENT_MAX_STEPS", "30"))


KNOWLEDGE_QUERIES = {
    "INFLUENZA": "流感 潜伏期 传染期 临床表现 诊断 报告 预防",
    "NOROVIRUS": "诺如 潜伏期 传染期 临床表现 暴发 报告 消毒",
    "DENGUE": "登革热 潜伏期 传染期 临床表现 重症 预警 报告",
    "CHIKUNGUNYA": "基孔肯雅热 潜伏期 传染期 关节痛 报告",
    "COVID19": "新冠 潜伏期 传播 临床表现 诊断 分型 预防",
    "TUBERCULOSIS": "肺结核 传播 潜伏期 症状 就诊 防控",
    "HFMD": "手足口病 传播 潜伏期 重症 预防 隔离",
    "PERTUSSIS": "百日咳 潜伏期 传染期 报告 隔离 疫苗",
    "BRUCELLOSIS": "布鲁氏菌病 传播 潜伏期 临床表现 治疗",
    "SFTS": "发热伴血小板减少综合征 蜱 传播 潜伏期 临床表现",
    "MPOX": "猴痘 潜伏期 传播 临床表现 预防",
}


def knowledge_query_for(agent_input: dict) -> str:
    """Build a concise, disease-specific knowledge query on the server side."""
    code = str(agent_input.get("disease_code") or "").strip().upper()
    normalized = re.sub(r"[\s_-]+", "", code)
    if normalized == "COVID":  # tolerant aliases
        normalized = "COVID19"
    if normalized in KNOWLEDGE_QUERIES:
        return KNOWLEDGE_QUERIES[normalized]
    return "潜伏期 传染期 传播途径 临床表现 诊断 报告 预防"


class ReinferHandler(BaseHTTPRequestHandler):
    server_version = "EpidemicChainReinfer/1.0"

    def _send_json(self, status: int, payload: dict) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self) -> None:
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Max-Age", "600")
        self.end_headers()

    def do_GET(self) -> None:
        if self.path.split("?", 1)[0] == "/api/health":
            self._send_json(200, {
                "ok": True,
                "service": "agent-reinfer-bridge",
                "mode": "real-llm" if os.getenv("LLM_API_KEY") else "mock-code-with-env-or-file-key",
                "model": os.getenv("LLM_MODEL", "deepseek-chat"),
                "endpoint": "POST /api/agent/rerun",
            })
            return
        self._send_json(404, {"ok": False, "error": "not found"})

    def do_POST(self) -> None:
        if self.path.split("?", 1)[0] != "/api/agent/rerun":
            self._send_json(404, {"ok": False, "error": "not found"})
            return
        try:
            length = int(self.headers.get("Content-Length") or "0")
            if length <= 0 or length > MAX_BODY_BYTES:
                self._send_json(413, {"ok": False, "error": "请求体为空或过大"})
                return
            request = json.loads(self.rfile.read(length).decode("utf-8"))
            agent_input = request.get("input")
            if not isinstance(agent_input, dict) or agent_input.get("schema_version") != "agent-input-v0.2":
                self._send_json(400, {"ok": False, "error": "需要 agent-input-v0.2 的 input"})
                return
            self._run_agent(agent_input)
        except (ValueError, UnicodeDecodeError) as exc:
            self._send_json(400, {"ok": False, "error": f"请求 JSON 无效：{exc}"})
        except Exception as exc:  # keep bridge alive, return the failure to the UI
            self._send_json(500, {"ok": False, "error": f"重新推理桥接异常：{exc}"})

    def _run_agent(self, agent_input: dict) -> None:
        started = time.monotonic()
        sanitized_input, privacy_report = sanitize_agent_input(agent_input)
        knowledge_query = knowledge_query_for(sanitized_input)
        with TemporaryDirectory(prefix="ec-reinfer-") as temporary:
            work = Path(temporary)
            input_path = work / "agent-input.json"
            output_path = work / "agent-output.json"
            quality_path = work / "quality.json"
            input_path.write_text(json.dumps(sanitized_input, ensure_ascii=False), encoding="utf-8")
            command = [
                sys.executable, "-X", "utf8", str(AGENT_DIR / "agent.py"),
                "--input", str(input_path),
                "--output", str(output_path),
                "--quality-output", str(quality_path),
                "--knowledge-query", knowledge_query,
                "--knowledge-top-k", "5",
                "--context-max-tokens", str(AGENT_CONTEXT_MAX_TOKENS),
                "--max-steps", str(AGENT_MAX_STEPS),
            ]
            try:
                completed = subprocess.run(
                    command,
                    cwd=str(AGENT_DIR),
                    capture_output=True,
                    text=True,
                    encoding="utf-8",
                    errors="replace",
                    timeout=MAX_AGENT_SECONDS,
                    env=os.environ.copy(),
                )
            except subprocess.TimeoutExpired:
                self._send_json(504, {"ok": False, "error": f"Agent 超过 {MAX_AGENT_SECONDS} 秒未返回"})
                return
            elapsed_ms = int((time.monotonic() - started) * 1000)
            if completed.returncode != 0 or not output_path.exists():
                stderr = (completed.stderr or completed.stdout or "")[-2500:]
                self._send_json(502, {
                    "ok": False,
                    "error": "Agent 运行失败，请查看 bridge 日志或后端 stderr",
                    "exitCode": completed.returncode,
                    "detail": stderr,
                    "durationMs": elapsed_ms,
                })
                return
            try:
                result = json.loads(output_path.read_text(encoding="utf-8"))
                quality = json.loads(quality_path.read_text(encoding="utf-8")) if quality_path.exists() else None
            except (ValueError, OSError) as exc:
                self._send_json(502, {"ok": False, "error": f"Agent 输出解析失败：{exc}", "durationMs": elapsed_ms})
                return
            stdout = completed.stdout or ""
            tool_calls = re.findall(r"\[工具 (.+?) 返回\]", stdout)
            model_steps = len(re.findall(r"\[第\d+步模型输出\]", stdout))
            knowledge = (quality or {}).get("knowledge") or {
                "query": knowledge_query,
                "topK": 5,
                "hits": [],
            }
            self._send_json(200, {
                "ok": True,
                "model": os.getenv("LLM_MODEL", "deepseek-chat"),
                "baseUrl": os.getenv("LLM_BASE_URL", "https://api.deepseek.com/v1"),
                "durationMs": elapsed_ms,
                "mode": "real-llm",
                "result": result,
                "quality": quality,
                "toolCalls": tool_calls,
                "modelSteps": model_steps,
                "knowledge": knowledge,
                "privacy": privacy_report,
                "log": (completed.stderr or "")[-2000:],
            })
            print(f"rerun ok model={os.getenv('LLM_MODEL', 'deepseek-chat')} durationMs={elapsed_ms}", flush=True)


def main() -> int:
    port = int(sys.argv[1]) if len(sys.argv) > 1 else PORT
    server = ThreadingHTTPServer(("127.0.0.1", port), ReinferHandler)
    print(f"Agent reinfer bridge listening on http://127.0.0.1:{port}", flush=True)
    server.serve_forever()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
