"""最小流调传播链 Agent 的命令行入口。

整个流程分到按文档模块命名的目录：
    input/     读输入模板
    prompt/    提示词组装器和上下文构建器
    llm/       OpenAI SDK 调用和核心执行循环
    output/    解析 JSON、校验候选链/主链结果
    validation/ 模块4：七个数据文件的清洗、硬校验和完整度评分
    knowledge/  模块8：知识条目索引、按病种检索、来源排序
    tools/      工具模板 + 可信度评分 + 模块6规则/图计算工具

运行方式（在 agent 目录）：
    python agent.py --input examples/demo_input.json --mock
    python agent.py --input examples/demo_input.json
    python agent.py --input examples/demo_input.json --mock --knowledge-query "潜伏期 传染期"
"""

import argparse
import json
from pathlib import Path
import sys

from llm.mock import MockLLM
from llm.openai_client import call_llm
from llm.orchestrator import MAX_STEPS, run_agent
from knowledge import KnowledgeException, search_knowledge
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
    """命令行入口：--input、--output、--mock、--max-steps、--knowledge-query。"""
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
    parser.add_argument(
        "--knowledge-query",
        help="可选：按该检索词从模块8知识库取命中片段并注入上下文；不传则不启用知识库",
    )
    parser.add_argument(
        "--knowledge-top-k",
        type=int,
        default=5,
        help="知识库返回条数上限（默认 5）",
    )
    parser.add_argument(
        "--context-max-tokens",
        type=int,
        default=None,
        help="可选：覆盖上下文 token 上限；超大数据集可设为 32000，默认沿用 8000",
    )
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
        knowledge_hits = None
        if args.knowledge_query:
            knowledge_hits = search_knowledge(
                input_data.get("disease_code", ""),
                args.knowledge_query,
                args.knowledge_top_k,
            )
            print(f"知识库命中：{len(knowledge_hits)} 条", file=sys.stderr)
            quality_report["knowledge"] = {
                "query": args.knowledge_query,
                "topK": args.knowledge_top_k,
                "hits": knowledge_hits or [],
            }
            if knowledge_hits:
                print(
                    "知识库命中编号："
                    + ", ".join(hit["knowledgeId"] for hit in knowledge_hits),
                    file=sys.stderr,
                )
        model = _mock_llm() if args.mock else call_llm
        result = run_agent(
            input_data,
            llm_call=model,
            max_steps=args.max_steps,
            context_max_tokens=args.context_max_tokens,
            quality_out=quality_report,
            knowledge_hits=knowledge_hits,
        )
    except (ValueError, RuntimeError, FileNotFoundError, PromptException, ValidationException,
            ToolException, KnowledgeException) as exc:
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
