"""第 5 块：核心执行循环；第 6 块：运行输出。

循环很简单：
    调模型 -> 如果模型要调工具，就执行工具并把结果塞回消息 -> 再调模型
    -> 如果模型给 final，就校验最终 JSON、打印并结束

运行方式（在 agent 目录）：
    python agent.py --input examples/demo_input.json --mock
    python agent.py --input examples/demo_input.json
"""

import argparse
import json
from datetime import datetime
from pathlib import Path
import sys

from jsonschema import Draft202012Validator, FormatChecker

from input_data import load_input
from llm import call_llm
from mock_llm import MockLLM
from prompts import build_messages
from tools import build_tools

BASE_DIR = Path(__file__).resolve().parent
OUTPUT_SCHEMA = json.loads(
    (BASE_DIR / "schemas" / "agent-output-v0.1.schema.json").read_text(encoding="utf-8")
)
OUTPUT_VALIDATOR = Draft202012Validator(OUTPUT_SCHEMA, format_checker=FormatChecker())
MAX_STEPS = 4


def parse_json(text):
    """把模型文字解析成 JSON；兼容```json```代码围栏。"""
    text = text.strip()
    if text.startswith("```"):
        text = text.strip("`").removeprefix("json").strip()
    try:
        value = json.loads(text)
    except json.JSONDecodeError as exc:
        raise ValueError(f"模型输出不是合法 JSON：{exc}") from exc
    if not isinstance(value, dict):
        raise ValueError("模型每步输出的 JSON 必须是对象")
    return value


def _output_error_path(error) -> str:
    """把输出校验错误路径变成 $.candidate_links[0].status 这种形式。"""
    path = "$"
    for part in error.absolute_path:
        path += f"[{part}]" if isinstance(part, int) else f".{part}"
    return path


def validate_final_result(result, input_data) -> None:
    """校验 final 的 result：先看输出 Schema，再看编号引用和时间顺序。"""
    if not isinstance(result, dict):
        raise ValueError("final.result 必须是 JSON 对象")

    errors = [
        f"{_output_error_path(error)}: {error.message}"
        for error in sorted(
            OUTPUT_VALIDATOR.iter_errors(result),
            key=lambda item: list(item.absolute_path),
        )
    ]

    # 校验结果中的 task_no 必须和这次输入完全一样，避免拿别的任务结果顶替。
    if result.get("task_no") != input_data.get("task_no"):
        errors.append("$.task_no 必须等于输入的 task_no")

    allowed_cases = {item.get("case_no") for item in input_data.get("cases", [])}
    allowed_venues = {item.get("venue_code") for item in input_data.get("venues", [])}
    seen_candidate_nos = set()

    # Schema 只能检查类型/枚举；这里再检查病例、场所引用和基本时间顺序。
    for list_name in ("candidate_links", "confirmed_links"):
        links = result.get(list_name)
        if not isinstance(links, list):
            continue
        for index, link in enumerate(links):
            if not isinstance(link, dict):
                continue
            path = f"$.{list_name}[{index}]"
            target = link.get("target_case_no")
            source = link.get("source_case_no")
            if target not in allowed_cases:
                errors.append(f"{path}.target_case_no 不在输入 cases 中: {target}")
            if source is not None and source not in allowed_cases:
                errors.append(f"{path}.source_case_no 不在输入 cases 中: {source}")
            if source is not None and source == target:
                errors.append(f"{path}.source_case_no 不能等于 target_case_no")
            venue = link.get("venue_code")
            if venue is not None and venue not in allowed_venues:
                errors.append(f"{path}.venue_code 不在输入 venues 中: {venue}")
            start, end = link.get("exposure_start"), link.get("exposure_end")
            if isinstance(start, str) and isinstance(end, str):
                try:
                    start_time = datetime.fromisoformat(start.replace("Z", "+00:00"))
                    end_time = datetime.fromisoformat(end.replace("Z", "+00:00"))
                    if start_time > end_time:
                        errors.append(f"{path}.exposure_start 不能晚于 exposure_end")
                except ValueError:
                    # 日期格式问题已经记在 Schema 错误里。
                    pass
            if list_name == "candidate_links":
                candidate_no = link.get("candidate_no")
                if candidate_no in seen_candidate_nos:
                    errors.append(f"{path}.candidate_no 重复")
                seen_candidate_nos.add(candidate_no)

    if errors:
        raise ValueError("最终输出校验失败：\n" + "\n".join(f"- {error}" for error in errors))


def run_agent(input_data, llm_call=call_llm, max_steps=MAX_STEPS, echo=print):
    """执行最小 Agent 循环，返回通过校验的 final.result。

    - llm_call(messages) 返回模型文字；默认是 llm.call_llm，测试时可换成假函数。
    - echo 默认 print；测试时可传一个不打印的函数。
    """
    messages = build_messages(input_data)
    tools = build_tools(input_data)

    for step in range(1, max_steps + 1):
        raw = llm_call(messages)
        echo(f"[第{step}步模型输出]\n{raw}")
        decision = parse_json(raw)
        action = decision.get("action")

        # 分支1：模型给出最终答案 -> 校验、打印、结束。
        if action == "final":
            result = decision.get("result")
            validate_final_result(result, input_data)
            echo("\n[最终输出]")
            echo(json.dumps(result, ensure_ascii=False, indent=2))
            return result

        # 分支2：模型要调工具 -> 执行 -> 把工具结果放回消息，再继续循环。
        if action == "tool_call":
            tool_name = decision.get("tool")
            params = decision.get("params") or {}
            if tool_name not in tools:
                raise ValueError(f"模型请求了不存在的工具：{tool_name}")
            if not isinstance(params, dict):
                raise ValueError("tool_call.params 必须是对象")
            try:
                tool_result = tools[tool_name](**params)
            except TypeError as exc:
                raise ValueError(f"工具 {tool_name} 参数错误：{exc}") from exc

            echo(f"\n[工具 {tool_name} 返回]\n{json.dumps(tool_result, ensure_ascii=False)}")
            # 模型自己的 tool_call 原文必须放回 messages，后续它才知道自己做过什么。
            messages.append({"role": "assistant", "content": raw})
            messages.append({
                "role": "user",
                "content": "工具返回：\n" + json.dumps(tool_result, ensure_ascii=False),
            })
            continue

        raise ValueError("模型每步只能输出 action=tool_call 或 action=final 的 JSON")

    raise RuntimeError(f"达到最大步数 {max_steps}，模型仍未给出 final")


def _mock_llm() -> MockLLM:
    """读取 examples 中两个固定回复：先调工具，再给 final。"""
    tool_call = (BASE_DIR / "examples" / "mock_tool_call_response.json").read_text(encoding="utf-8")
    final = (BASE_DIR / "examples" / "mock_final_response.json").read_text(encoding="utf-8")
    return MockLLM([tool_call, final])


def main(argv=None) -> int:
    """命令行入口：--input、--output、--mock 三个常用参数。"""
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
    except (ValueError, RuntimeError, FileNotFoundError) as exc:
        print(f"运行失败：{exc}", file=sys.stderr)
        return 2

    if args.output:
        path = Path(args.output)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
