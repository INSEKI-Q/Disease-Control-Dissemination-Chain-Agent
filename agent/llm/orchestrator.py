"""大模型推理与编排（对应报告模块10）：

第 5 块核心执行循环：
    调模型 -> 如果模型要调工具，执行工具并回填 -> 再调模型 -> 收到 final 结束

当前 tools 包是空包。run_agent 仍保留了 tools 参数和 tool_call 分支，
以后把工具函数放进 tools/ 并传进来，就可以接上。
"""

import json

from llm.openai_client import call_llm
from output.result import parse_json, validate_final_result
from prompt.context_builder import build_context
from prompt.context_builder import tool_result_messages

MAX_STEPS = 4


def run_agent(
        input_data,
        llm_call=call_llm,
        tools=None,
        tool_templates=None,
        max_steps=MAX_STEPS,
        echo=print,
        task_type="INITIAL",
        knowledge_hits=None,
        context_max_tokens=None,
):
    """执行最小 Agent 循环，返回通过校验的 final.result。

    参数：
    - input_data：已经通过 input.load_input 检查的输入字典；
    - llm_call(messages)：返回模型文字的函数；默认调用真实大模型；
    - tools：工具名到函数的映射；当前 tools 包为空，默认 {}；
    - tool_templates：可选工具定义列表；给出后会写进 prompt，
      并自动用 tool_id/implementation 生成 [tool_id]: [implementation] 映射；
    - max_steps：最大循环步数，防止死循环；
    - echo：打印函数，测试时可换成不输出的函数；
    - task_type：INITIAL 或 REVISION，对应提示词模板；
    - knowledge_hits：可选的知识库片段；为空也不影响；
    - context_max_tokens：可选上下文 Token 上限。
    """
    if not tools and tool_templates:
        # ToolTemplate 提供 tool_id 和 implementation；只登记有实现的模板。
        tools = {
            template.tool_id: template.implementation
            for template in tool_templates
            if getattr(template, "implementation", None) is not None
        }
    tools = tools or {}
    history_messages = []

    for step in range(1, max_steps + 1):
        context = build_context(
            task_no=input_data["task_no"],
            task_type=task_type,
            input_bundle=input_data,
            history_messages=history_messages,
            knowledge_hits=knowledge_hits,
            tool_templates=tool_templates,
            max_tokens=context_max_tokens,
        )
        raw = llm_call(context["messages"])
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
            history_messages.append({"role": "assistant", "content": raw})
            history_messages.extend(tool_result_messages([{
                "tool_id": tool_name,
                "data": tool_result,
            }]))
            continue

        raise ValueError("模型每步只能输出 action=tool_call 或 action=final 的 JSON")

    raise RuntimeError(f"达到最大步数 {max_steps}，模型仍未给出 final")
