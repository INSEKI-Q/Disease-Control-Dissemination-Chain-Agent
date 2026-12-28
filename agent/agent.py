"""最小流调传播链 Agent 的命令行入口。

整个流程分到按文档模块命名的目录：
    input/     读输入模板
    prompt/    提示词组装器和上下文构建器
    llm/       OpenAI SDK 调用和核心执行循环
    output/    解析 JSON、校验候选链/主链结果
    validation/ 模块4：七个数据文件的清洗、硬校验和完整度评分
    knowledge/  知识库空包（以后实现）
    tools/      工具模板 + 可信度评分 + 模块6规则/图计算工具

运行方式（在 agent 目录）：
    python agent.py --input examples/demo_input.json --mock
    python agent.py --input examples/demo_input.json
"""

import argparse
import json
from pathlib import Path
import sys

from llm.mock import MockLLM
from llm.openai_client import call_llm
from llm.orchestrator import MAX_STEPS, run_agent
from prompt.prompt_assembler import PromptException
from tools.tool_exception import ToolException
from validation import ValidationException, preprocess_input

BASE_DIR = Path(__file__).resolve().parent


def _mock_llm() -> MockLLM:
    """离线 mock 模型：先 final，再按固定门禁调用评分工具。"""
    final_text = (BASE_DIR / "examples" / "mock_final_response.json").read_text(encoding="utf-8")
    confidence_call = (BASE_DIR / "examples" / "mock_confidence_tool_call_response.json").read_text(
        encoding="utf-8"
    )
    return MockLLM([final_text, confidence_call])


def main(argv=None) -> int:
    """命令行入口：--input、--output、--mock、--max-steps。"""
    parser = argparse.ArgumentParser(description="最小流调传播链 Agent demo")
    parser.add_argument(
        "--input",
        default=str(BASE_DIR / "examples" / "demo_input.json"),
        help="agent-input-v0.2 JSON 文件",
    )
    parser.add_argument("--output", help="可选：把 final.result 另存为 JSON 文件")
    parser.add_argument("--quality-output", help="可选：保存数据完整度与链路可信度检查结果")
    parser.add_argument("--mock", action="store_true", help="使用离线 mock 模型，不调用真实大模型")
    parser.add_argument("--max-steps", type=int, default=MAX_STEPS, help="最大模型调用步数")
    args = parser.parse_args(argv)

    try:
        # 模块4：七个数据文件先清洗、检查必须资料、做完整度评分。
        raw_data = json.loads(Path(args.input).read_text(encoding="utf-8"))
        prepared = preprocess_input(raw_data)
        input_data = prepared["data"]
        print(
            f"预处理完整度：{prepared['completenessScore']}/100"
            f"（阈值 {prepared['completenessReport']['threshold']}）",
            file=sys.stderr,
        )

        quality_report = {"preprocessing": prepared["completenessReport"]}
        model = _mock_llm() if args.mock else call_llm
        result = run_agent(
            input_data,
            llm_call=model,
            max_steps=args.max_steps,
            quality_out=quality_report,
        )
    except (ValueError, RuntimeError, FileNotFoundError, PromptException, ValidationException, ToolException) as exc:
        print(f"运行失败：{exc}", file=sys.stderr)
        if isinstance(exc, ValidationException) and exc.details:
            print(json.dumps(exc.details, ensure_ascii=False, indent=2), file=sys.stderr)
        return 2

    if args.output:
        path = Path(args.output)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    if args.quality_output:
        path = Path(args.quality_output)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(quality_report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
