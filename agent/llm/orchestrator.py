"""大模型推理与编排（对应报告模块10）：

第 5 块核心执行循环：
    调模型 -> 如果模型要调工具，执行工具并回填 -> 再调模型 -> 收到 final 结束

当前 tools 包是空包。run_agent 仍保留了 tools 参数和 tool_call 分支，
以后把工具函数放进 tools/ 并传进来，就可以接上。
"""

import json

from llm.openai_client import call_llm
from output.result import parse_json, validate_final_result
from prompt.messages import build_messages

MAX_STEPS = 4


def run_agent(input_data, llm_call=call_llm, tools=None, max_steps=MAX_STEPS, echo=print):
    """执行最小 Agent 循环，返回通过校验的 final.result。

    参数：
    - input_data：已经通过 input.load_input 检查的输入字典；
    - llm_call(messages)：返回模型文字的函数；默认调用真实大模型；
    - tools：工具名到函数的映射；当前 tools 包为空，默认 {}；
    - max_steps：最大循环步数，防止死循环；
    - echo：打印函数，测试时可换成不输出的函数。
    """
    messages = build_messages(input_data)
    tools = tools or {}

    for step in range(1, max_steps + 1):
        raw = llm_call(messages)
        echo(f"[第{step}步模型输出]\n{raw}")
        decision = parse_json(raw)
        action = decision.get("action")

        # 分支1：模型给最终答案 -> 校验、打印、结束。
        if action == "final":
            result = decision.get("result")
            validate_final_result(result, input_data)
            echo("\n[最终输出]")
            echo(json.dumps(result, ensure_ascii=False, indent=2))
            return result

        # 分支2：模型要调工具 -> 执行 -> 把结果塞回上下文继续。
        if action == "tool_call":
            tool_name = decision.get("tool")
            params = decision.get("params") or {}
            if tool_name not in tools:
                raise ValueError(f"模型请求了不存在的工具：{tool_name}（当前 tools 为空）")
            if not isinstance(params, dict):
                raise ValueError("tool_call.params 必须是对象")
            try:
                tool_result = tools[tool_name](**params)
            except TypeError as exc:
                raise ValueError(f"工具 {tool_name} 参数错误：{exc}") from exc

            echo(f"\n[工具 {tool_name} 返回]\n{json.dumps(tool_result, ensure_ascii=False)}")
            messages.append({"role": "assistant", "content": raw})
            messages.append({
                "role": "user",
                "content": "工具返回：\n" + json.dumps(tool_result, ensure_ascii=False),
            })
            continue

        raise ValueError("模型每步只能输出 action=tool_call 或 action=final 的 JSON")

    raise RuntimeError(f"达到最大步数 {max_steps}，模型仍未给出 final")
