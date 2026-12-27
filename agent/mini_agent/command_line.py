"""命令行入口。

在 agent 目录运行：
    python -m mini_agent --input examples/demo_input.json --output runs/output.json
    python -m mini_agent --input examples/demo_input.json --mock --output runs/mock_output.json
"""

import argparse
import json
from pathlib import Path
import sys

from .errors import AgentError
from .input.read_input import load_input
from .llm.mock_model import MockModel
from .llm.openai_api import OpenAICompatibleModel
from .run_agent import run_agent
from .settings import LLMSettings

# 离线 mock 默认读取这个响应文件；它只是测试夹具，不是模型推理结果。
DEFAULT_MOCK_RESPONSE = (
    Path(__file__).resolve().parent.parent
    / "examples"
    / "mock_model_response.json"
)


def _create_parser() -> argparse.ArgumentParser:
    """定义命令行参数。"""
    parser = argparse.ArgumentParser(description="最小流调传播链 Agent demo")
    parser.add_argument("--input", required=True, help="agent-input-v0.2 JSON 文件")
    parser.add_argument("--output", help="输出候选链/主链 JSON 路径；不填则打印到屏幕")
    parser.add_argument("--raw-output", help="可选：保存大模型原始文本")
    parser.add_argument("--mock", action="store_true", help="使用离线 mock 模型，不调用网络")
    parser.add_argument(
        "--mock-response",
        default=str(DEFAULT_MOCK_RESPONSE),
        help="mock 模式使用的模型响应 JSON 文件",
    )
    return parser


def _write_text(filename: str, text: str) -> None:
    """写文本文件；如果上级目录不存在就一起创建。"""
    path = Path(filename)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def main(argv: list[str] | None = None) -> int:
    """命令行主函数。返回 0 表示成功，2 表示可预期的输入/模型/输出错误。"""
    args = _create_parser().parse_args(argv)
    try:
        # 先读输入并检查；这里失败就不会调用模型。
        input_data = load_input(args.input)

        if args.mock:
            # 离线模式：读固定 JSON 响应，不访问网络。
            response_path = Path(args.mock_response)
            try:
                mock_text = response_path.read_text(encoding="utf-8")
            except OSError as exc:
                raise AgentError(f"无法读取 mock 响应：{response_path}: {exc}") from exc
            model = MockModel(mock_text)
        else:
            # 真实模式：从环境变量读取 OpenAI 兼容接口配置。
            model = OpenAICompatibleModel(LLMSettings.from_env())

        result = run_agent(input_data, model)
    except AgentError as exc:
        # 业务错误只打印提示，不把大量堆栈糊在命令行。
        print(str(exc), file=sys.stderr)
        return 2

    rendered_output = json.dumps(result.output, ensure_ascii=False, indent=2) + "\n"
    if args.output:
        _write_text(args.output, rendered_output)
    else:
        sys.stdout.write(rendered_output)
    if args.raw_output:
        _write_text(args.raw_output, result.raw_response)

    candidate_count = len(result.output["candidate_links"])
    confirmed_count = len(result.output["confirmed_links"])
    destination = args.output if args.output else "屏幕"
    print(
        f"完成：候选链 {candidate_count} 条，主链建议 {confirmed_count} 条，输出：{destination}",
        file=sys.stderr,
    )
    return 0
