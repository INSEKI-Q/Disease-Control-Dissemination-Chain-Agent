"""大模型推理与编排（对应报告模块10）。

循环：
    调模型 -> 如果 action=tool_call 就执行并回填 -> 再调模型
    -> action=final 时，必须先固定增加一轮“调用可信度评分工具”
    -> 分数通过才返回；低于阈值则让模型优化后重新 final，最多 3 次
    -> 3 次仍低分，调用 request_human_review 并返回低分结果（保持待审）

这层自己不写数据库，不负责人工审批。
"""

import json
import uuid

from llm.openai_client import call_llm
from output.result import normalize_link_semantics, parse_json, validate_final_result
from prompt.context_builder import build_context, tool_result_messages
from tools.chain_confidence import (
    CONFIDENCE_TOOL_ID,
    HUMAN_REVIEW_TOOL_ID,
    make_confidence_tool,
    request_human_review,
)
from tools.rule_graph import build_rule_graph_tools
from tools.tool_exception import ToolException
from tools.tool_template import ToolTemplate

MAX_STEPS = 10
MAX_SCORE_ATTEMPTS = 3
FINAL_PHASE_MESSAGE = (
    "工具查询阶段已结束，已没有剩余的工具调用预算。请立即基于输入数据和已完成的工具结果，"
    "输出 action=final 的最终结果；不要调用工具，也不要输出任何解释。"
)


def _copy_quality(target: dict | None, confidence: dict, attempts: int, passed: bool):
    """把本次可信度评分写入调用方传进来的 quality_out 字典。"""
    if target is None:
        return
    target.update(confidence)
    target["score_attempts"] = attempts
    target["passed"] = passed
    target["requires_human_review"] = not passed


def _echo_final(echo, result) -> None:
    """通关或转人工后，都打印最后一份候选链/主链结果。"""
    echo("\n[最终输出]")
    echo(json.dumps(result, ensure_ascii=False, indent=2))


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
        max_score_attempts=MAX_SCORE_ATTEMPTS,
        quality_out=None,
        trace_id=None,
        authorizer=None,
        enable_rule_graph_tools=True,
):
    """执行带可信度门禁的最小 Agent 循环，返回 final.result。

    参数：
    - input_data：已经通过 input.load_input 检查的输入字典；
    - llm_call(messages)：返回模型文字的函数；
    - tools：额外工具名到函数的映射；
    - tool_templates：额外 ToolTemplate 列表；
    - max_steps：最大模型调用步数，防止死循环；
    - echo：打印函数；测试时可换成不输出的函数；
    - task_type：INITIAL 或 REVISION；
    - knowledge_hits：可选知识库片段，可来自 knowledge.search_knowledge 的返回；不传时上下文不含知识片段；
    - context_max_tokens：可选上下文 Token 上限；
    - max_score_attempts：可信度评分最多尝试次数（默认 3）；
    - quality_out：可选可变字典，用于接收评分和是否转人工复核。
    - trace_id：本任务追踪号；不传则自动生成；
    - authorizer：可选内部鉴权回调 authorizer(tool_id, params) -> bool；
    - enable_rule_graph_tools：默认启用模块6的四个规则/图工具。
    """
    if not isinstance(max_score_attempts, int) or max_score_attempts < 1:
        raise ValueError("max_score_attempts 必须是正整数")
    trace_id = trace_id or uuid.uuid4().hex
    if quality_out is not None:
        quality_out.setdefault("traceId", trace_id)

    # pending_holder 让评分工具读到“上一轮 final 的结果”；
    # 这个值由本编排器维护，模型不能伪造评分。
    pending_holder = {"result": None}
    confidence_template = make_confidence_tool(
        input_data, lambda: pending_holder["result"]
    )
    rule_graph_templates = (
        build_rule_graph_tools(input_data, trace_id=trace_id, authorizer=authorizer)
        if enable_rule_graph_tools else []
    )
    internal_templates = [confidence_template] + list(rule_graph_templates)
    internal_tool_ids = {template.tool_id for template in internal_templates}
    user_templates = list(tool_templates or [])
    all_templates = internal_templates + [
        item for item in user_templates if getattr(item, "tool_id", None) not in internal_tool_ids
    ]

    # 用户显式传的 tools 和 tool_templates 提供额外工具；内部工具始终强制存在。
    tool_map = dict(tools or {})
    for template in user_templates:
        if getattr(template, "implementation", None) is not None:
            if template.tool_id not in internal_tool_ids:
                tool_map.setdefault(template.tool_id, template.implementation)
    for template in internal_templates:
        tool_map[template.tool_id] = template.implementation

    history_messages = []
    pending_result = None
    last_confidence = None
    score_attempts = 0
    finalization_announced = False
    # Reserve enough calls for final output plus up to all confidence retries.
    # For a 30-step large-dataset run, cap tool exploration at about two thirds
    # of the budget; otherwise the model can consume every step on repeated
    # query/check_rules calls and never produce a candidate result.
    final_reserve = 2 * max_score_attempts
    tool_step_limit = 1 if max_steps == 1 else max(
        1,
        min(max_steps - final_reserve, int(max_steps * 0.65)),
    )

    for step in range(1, max_steps + 1):
        finalization_phase = step > tool_step_limit
        if finalization_phase and pending_result is None and not finalization_announced:
            if history_messages and history_messages[-1].get("role") == "user":
                history_messages[-1]["content"] += "\n\n" + FINAL_PHASE_MESSAGE
            else:
                history_messages.append({"role": "user", "content": FINAL_PHASE_MESSAGE})
            finalization_announced = True
        context_tool_templates = all_templates
        if finalization_phase:
            # In the final phase only the mandatory confidence gate remains
            # available after a final result has been produced.
            context_tool_templates = [confidence_template] if pending_result is not None else []
        context = build_context(
            task_no=input_data["task_no"],
            task_type=task_type,
            input_bundle=input_data,
            history_messages=history_messages,
            knowledge_hits=knowledge_hits,
            tool_templates=context_tool_templates,
            max_tokens=context_max_tokens,
        )
        raw = llm_call(context["messages"])
        echo(f"[第{step}步模型输出]\n{raw}")
        decision = parse_json(raw)
        action = decision.get("action")

        # 分支1：模型要求调工具 -> 执行 -> 把结果回填历史消息后继续。
        if action == "tool_call":
            tool_name = decision.get("tool")
            params = decision.get("params") or {}
            if tool_name not in tool_map:
                raise ValueError(f"模型请求了不存在的工具：{tool_name}")
            if not isinstance(params, dict):
                raise ValueError("tool_call.params 必须是对象")
            if finalization_phase and not (
                    tool_name == CONFIDENCE_TOOL_ID and pending_result is not None):
                # Mechanically enforce finalization even if the model ignores
                # the instruction and still returns a tool_call.
                history_messages.append({"role": "assistant", "content": raw})
                if pending_result is None:
                    history_messages.append({"role": "user", "content": FINAL_PHASE_MESSAGE})
                else:
                    history_messages.append({
                        "role": "user",
                        "content": (
                            "必须调用工具 evaluate_chain_confidence，对上一轮 final.result 的 "
                            "candidate_links 和 confirmed_links 做可信度评分。params 传 {}；"
                            "只输出 tool_call JSON，不要输出 final。"
                        ),
                    })
                continue
            try:
                tool_result = tool_map[tool_name](**params)
            except ToolException as exc:
                # 仍然把工具异常作为回填数据交给模型，方便它修正参数或改用其它工具。
                tool_result = {
                    "error": {
                        "business_code": exc.business_code,
                        "message": exc.message,
                        "traceId": exc.trace_id or trace_id,
                    }
                }
            except TypeError as exc:
                raise ValueError(f"工具 {tool_name} 参数错误：{exc}") from exc

            echo(f"\n[工具 {tool_name} 返回]\n{json.dumps(tool_result, ensure_ascii=False)}")
            history_messages.append({"role": "assistant", "content": raw})
            history_messages.extend(tool_result_messages([{
                "tool_id": tool_name,
                "data": tool_result,
            }]))
            remaining_tool_steps = max(0, tool_step_limit - step)
            if remaining_tool_steps > 0:
                history_messages[-1]["content"] += (
                    f"\n\n提示：工具查询阶段还可继续 {remaining_tool_steps} 步；"
                    "请优先完成最关键核对，并预留最终输出。"
                )
            else:
                history_messages[-1]["content"] += (
                    "\n\n提示：下一步必须进入最终输出，输出 action=final。"
                )

            # 可信度评分工具是硬门禁；其他工具只按普通工具回填处理。
            if tool_name == CONFIDENCE_TOOL_ID:
                if pending_result is None:
                    # 还没有 final 就先调评分：不增加尝试次数，也不接受评分。
                    history_messages.append({
                        "role": "user",
                        "content": "还没有 final.result 可以评分；请先输出 action=final 的传播链结果。",
                    })
                    continue
                if not isinstance(tool_result, dict) or "passed" not in tool_result:
                    raise ValueError("可信度评分工具返回格式错误")

                last_confidence = tool_result
                score_attempts += 1
                if tool_result.get("passed"):
                    _copy_quality(quality_out, last_confidence, score_attempts, True)
                    _echo_final(echo, pending_result)
                    return pending_result

                if score_attempts >= max_score_attempts:
                    # 多次优化仍未达到阈值：按用户要求把这个失败处理也作为一个工具调用。
                    review_tool = ToolTemplate(
                        tool_id=HUMAN_REVIEW_TOOL_ID,
                        tool_message="多次优化后仍低分，转人工核实",
                        implementation=lambda **_: request_human_review(last_confidence, score_attempts),
                    )
                    review_result = review_tool.implementation()
                    echo(f"\n[工具 {HUMAN_REVIEW_TOOL_ID} 返回]\n"
                         f"{json.dumps(review_result, ensure_ascii=False)}")
                    _copy_quality(quality_out, last_confidence, score_attempts, False)
                    _echo_final(echo, pending_result)
                    return pending_result

                history_messages.append({
                    "role": "user",
                    "content": (
                        "可信度评分未达到阈值。请根据 issues 优化 candidate_links 和 "
                        "confirmed_links，然后输出新的 action=final JSON；不要提交与上一次相同的低分结果。"
                    ),
                })
            continue

        # 分支2：模型给 final -> 先不接受，强制进入“一轮模型调用评分工具”的步骤。
        if action == "final":
            result = decision.get("result")
            normalize_link_semantics(result, input_data)
            validate_final_result(result, input_data)
            pending_result = result
            pending_holder["result"] = result
            history_messages.append({"role": "assistant", "content": raw})
            history_messages.append({
                "role": "user",
                "content": (
                    "必须调用工具 evaluate_chain_confidence，对上一轮 final.result 的 "
                    "candidate_links 和 confirmed_links 做可信度评分。params 传 {}；"
                    "只输出 tool_call JSON，不要输出 final。"
                ),
            })
            continue

        raise ValueError("模型每步只能输出 action=tool_call 或 action=final 的 JSON")

    raise RuntimeError(f"达到最大步数 {max_steps}，仍未完成可信度评分")
