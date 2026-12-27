"""最小 Agent 主流程。

流程固定为四步：
1. 输入：读取并检查统一 JSON；
2. prompt：组装人设、输出格式和输入数据；
3. 大模型：把消息发给模型，取回原始文本；
4. 输出：解析 JSON 并检查候选链/主链模板。

这里不访问知识库，也不调用工具。
"""

from dataclasses import dataclass

from .input.read_input import normalize_input
from .output.check_output import check_output
from .output.parse_json import parse_json_output
from .prompt.build_messages import PROMPT_VERSION, build_messages


@dataclass(frozen=True)
class AgentResult:
    """一次 Agent 运行产生的结果，方便命令行和测试读取。"""

    input_data: dict       # 归一化后的输入
    messages: list[dict]   # 发给大模型的 chat messages
    raw_response: str      # 大模型返回的原始文本
    output: dict           # 已通过输出模板检查的 JSON
    prompt_version: str    # 本次使用的 prompt 版本


def run_agent(input_data: dict, model) -> AgentResult:
    """执行一次完整的最小 Agent；model 需要有 generate(messages) 方法。"""
    # 1. 输入检查；可选数组缺失时补成空数组。
    normalized_input = normalize_input(input_data)

    # 2. 组装 prompt；当前只有系统人设/格式提示词和 user 输入数据。
    messages = build_messages(normalized_input)

    # 3. 大模型调用；真实模型和 MockModel 实现同一个 generate 接口。
    raw_response = model.generate(messages)

    # 4. 先解析 JSON，再检查模板、枚举和输入引用。
    output = parse_json_output(raw_response)
    check_output(
        output,
        input_data=normalized_input,
        expected_task_no=normalized_input["task_no"],
    )
    return AgentResult(
        input_data=normalized_input,
        messages=messages,
        raw_response=raw_response,
        output=output,
        prompt_version=PROMPT_VERSION,
    )
