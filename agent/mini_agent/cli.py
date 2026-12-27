"""命令行入口。

在 agent 目录运行：
    python -m mini_agent --input examples/demo_input.json --output runs/output.json
    python -m mini_agent --input examples/demo_input.json --mock --output runs/mock_output.json
"""

import argparse
import json
from pathlib import Path
import sys

from .config import LLMConfig
from .errors import AgentError
from .input_layer import load_input
from .llm_layer import MockLLMClient, OpenAICompatibleClient
from .pipeline import run_pipeline


DEFAULT_MOCK_RESPONSE = Path(__file__).resolve().parent.parent / "examples" / "mock_model_response.json"


def _parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="最小流调传播链 Agent demo")
    parser.add_argument("--input", required=True, help="agent-input-v0.2 JSON 文件")
    parser.add_argument("--output", help="输出候选链/主链 JSON 路径；不填则打印到 stdout")
    parser.add_argument("--raw-output", help="可选：保存模型原始文本")
    parser.add_argument("--mock", action="store_true", help="使用离线 mock 大模型响应（不调用网络）")
    parser.add_argument(
        "--mock-response",
        default=str(DEFAULT_MOCK_RESPONSE),
        help="mock 模式下使用的模型响应 JSON 文件",
    )
    return parser


def _write(path_text: str, text: str) -> None:
    path = Path(path_text)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def main(argv: list[str] | None = None) -> int:
    args = _parser().parse_args(argv)
    try:
        bundle = load_input(args.input)
        if args.mock:
            response_path = Path(args.mock_response)
            try:
                mock_text = response_path.read_text(encoding="utf-8")
            except OSError as exc:
                raise AgentError(f"无法读取 mock 响应：{response_path}: {exc}") from exc
            client = MockLLMClient(mock_text)
        else:
            client = OpenAICompatibleClient(LLMConfig.from_env())

        result = run_pipeline(bundle, client)
    except AgentError as exc:
        print(str(exc), file=sys.stderr)
        return 2

    rendered = json.dumps(result.output, ensure_ascii=False, indent=2) + "\n"
    if args.output:
        _write(args.output, rendered)
    else:
        sys.stdout.write(rendered)
    if args.raw_output:
        _write(args.raw_output, result.raw_response)

    counts = (
        len(result.output["candidate_links"]),
        len(result.output["confirmed_links"]),
    )
    destination = args.output if args.output else "stdout"
    print(
        f"完成：候选链 {counts[0]} 条，主链建议 {counts[1]} 条，输出：{destination}",
        file=sys.stderr,
    )
    return 0
