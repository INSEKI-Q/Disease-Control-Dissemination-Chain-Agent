"""最小 Agent 主流程：输入层 -> prompt 层 -> 大模型层 -> 输出层。"""

from dataclasses import dataclass

from .input_layer import normalize_input
from .output_layer import parse_model_json, validate_output
from .prompt_layer import PromptBuilder


@dataclass(frozen=True)
class RunResult:
    input_bundle: dict
    messages: list[dict]
    raw_response: str
    output: dict
    prompt_version: str


def run_pipeline(input_bundle: dict, llm_client, prompt_builder: PromptBuilder | None = None) -> RunResult:
    """执行一次最小 Agent；不访问知识库，不调用工具。"""
    normalized = normalize_input(input_bundle)
    builder = prompt_builder or PromptBuilder()
    messages = builder.build_messages(normalized)
    raw_response = llm_client.complete(messages)
    parsed = parse_model_json(raw_response)
    validate_output(
        parsed,
        expected_task_no=normalized["task_no"],
        input_bundle=normalized,
    )
    return RunResult(
        input_bundle=normalized,
        messages=messages,
        raw_response=raw_response,
        output=parsed,
        prompt_version=builder.prompt_version,
    )
