"""最小流调传播链 Agent 的命令行入口。

整个流程分到按文档模块命名的目录：
    input/     读输入模板
    prompt/    人设提示词和输出格式提示词
    llm/       OpenAI SDK 调用和核心执行循环
    output/    解析 JSON、校验候选链/主链结果
    knowledge/ 知识库空包（以后实现）
    tools/     工具空包（以后实现）

运行方式（在 agent 目录）：
    python agent.py --input examples/demo_input.json --mock
    python agent.py --input examples/demo_input.json
"""

import argparse
import json
from pathlib import Path
import sys

from input.load import load_input
from llm.mock import MockLLM
from llm.openai_client import call_llm
from llm.orchestrator import MAX_STEPS, run_agent
from prompt.prompt_assembler import PromptException

BASE_DIR = Path(__file__).resolve().parent


def _mock_llm() -> MockLLM:
    """离线 mock 模型：只返回一个 final 回复，不联网。"""
    final_text = (BASE_DIR / "examples" / "mock_final_response.json").read_text(encoding="utf-8")
    return MockLLM([final_text])


def main(argv=None) -> int:
    """命令行入口：--input、--output、--mock、--max-steps。"""
    parser = argparse.ArgumentParser(description="最小流调传播链 Agent demo")
    parser.add_argument(
        "--input",
        default=str(BASE_DIR / "examples" / "demo_input.json"),
        help="agent-input-v0.2 JSON 文件",
    )
    parser.add_argument("--output", help="可选：把 final.result 另存为 JSON 文件")
    parser.add_argument("--mock", action="store_true", help="使用离线 mock 模型，不调用真实大模型")
    parser.add_argument("--max-steps", type=int, default=MAX_STEPS, help="最大模型调用步数")
    args = parser.parse_args(argv)

    try:
        input_data = load_input(args.input)
        model = _mock_llm() if args.mock else call_llm
        result = run_agent(input_data, llm_call=model, max_steps=args.max_steps)
    except (ValueError, RuntimeError, FileNotFoundError, PromptException) as exc:
        print(f"运行失败：{exc}", file=sys.stderr)
        return 2

    if args.output:
        path = Path(args.output)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
