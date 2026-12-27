"""上下文构建器（对应报告模块7的另一个内部细分）。

负责：
- 组织 system、当前用户输入、历史消息和工具结果的消息序列；
- 估算 Token 数量；
- 超出上限时按固定策略截断，并标记 truncated=true。

不负责调用模型、执行工具或权限判断。

文档里的 build_context 输入为 taskNo、taskType、inputBundle、
historyMessages、toolResults。这里用 snake_case 函数参数，
另外增加可选参数 knowledgeHits（知识库命中）和 toolTemplates（工具清单），
没有知识与工具时传空即可，不影响构建。
"""

from copy import deepcopy
import json
import logging
import math

from prompt.prompt_assembler import PromptAssembler, PromptException

logger = logging.getLogger(__name__)

DEFAULT_MAX_TOKENS = 8000
REQUIRED_INPUT_KEYS = ("schema_version", "task_no", "disease_code", "analysis_window", "cases")

def estimate_tokens(text: str) -> int:
    """粗略估算 Token：中文等非 ASCII 字符按 1 个，ASCII 字符约 4 个算 1 个。

    这是为了不依赖某个模型的专用分词器也能做上下文上限控制。
    """
    if not text:
        return 0
    ascii_count = sum(1 for char in text if ord(char) < 128)
    non_ascii_count = len(text) - ascii_count
    return non_ascii_count + math.ceil(ascii_count / 4)


def count_message_tokens(messages: list[dict]) -> int:
    """估算消息数组总 Token；每条消息加 4 作为角色和格式开销。"""
    total = 0
    for message in messages:
        total += 4 + estimate_tokens(str(message.get("content", "")))
    return total


def _normalise_history(history_messages) -> list[dict]:
    """检查历史消息，只保留 role/content，防止把可变对象带进消息序列。"""
    if history_messages is None:
        return []
    if not isinstance(history_messages, list):
        raise PromptException(PromptException.BUILD_FAILED, "上下文构建失败")
    result = []
    for index, message in enumerate(history_messages):
        if not isinstance(message, dict):
            raise PromptException(PromptException.BUILD_FAILED, f"历史消息[{index}]必须是对象")
        role = message.get("role")
        content = message.get("content")
        if role not in {"system", "user", "assistant"} or not isinstance(content, str):
            raise PromptException(PromptException.BUILD_FAILED, f"历史消息[{index}]格式错误")
        result.append({"role": role, "content": content})
    return result


def tool_result_messages(tool_results) -> list[dict]:
    """把工具结果转成 user 消息。

    工具结果约定是 list[dict]；若含 tool_id/data，就优先使用它们，
    否则对整个 dict 做 JSON 序列化，保证任何工具返回都能被拼接。
    """
    if tool_results is None:
        return []
    if not isinstance(tool_results, list):
        raise PromptException(PromptException.BUILD_FAILED, "上下文构建失败")
    messages = []
    for index, result in enumerate(tool_results):
        if not isinstance(result, dict):
            raise PromptException(PromptException.BUILD_FAILED, f"工具结果[{index}]必须是对象")
        tool_id = result.get("tool_id", result.get("tool", f"tool_{index}"))
        payload = result.get("data", result.get("result", result))
        content = (
            f"工具返回（tool_id={tool_id}）：\n"
            + json.dumps(payload, ensure_ascii=False)
        )
        messages.append({"role": "user", "content": content})
    return messages


class ContextBuilder:
    """上下文构建器。"""

    def __init__(self, assembler: PromptAssembler | None = None, max_tokens: int = DEFAULT_MAX_TOKENS):
        self.assembler = assembler or PromptAssembler()
        if not isinstance(max_tokens, int) or max_tokens <= 0:
            raise ValueError("max_tokens 必须是正整数")
        self.max_tokens = max_tokens

    def build(
            self,
            task_no: str,
            task_type: str,
            input_bundle: dict,
            history_messages=None,
            tool_results=None,
            knowledge_hits=None,
            tool_templates=None,
            max_tokens: int | None = None,
    ) -> dict:
        """构建上下文，返回 messages / tokenCount / truncated。

        截断策略：
        1. 先丢最旧的历史消息；
        2. 再丢最旧的工具结果；
        3. 再丢掉知识库片段、工具清单和可选输入数组，只保留输入主干；
        4. 仍超限时抛 PromptException(PROMPT-4091)。
        """
        if not isinstance(task_no, str) or not task_no.strip():
            raise PromptException(PromptException.EMPTY_CONTEXT, "上下文输入为空")
        if not isinstance(input_bundle, dict) or not input_bundle:
            raise PromptException(PromptException.EMPTY_CONTEXT, "上下文输入为空")
        # 报告兜底：没有必需字段时返回空列表并打印警告日志，不强行拼错误上下文。
        if not any(key in input_bundle for key in REQUIRED_INPUT_KEYS):
            logger.warning("上下文输入不含必需字段，返回空消息列表")
            return {"messages": [], "tokenCount": 0, "truncated": True}

        limit = self.max_tokens if max_tokens is None else max_tokens
        if not isinstance(limit, int) or limit <= 0:
            raise PromptException(PromptException.TOO_LONG, "超出上下文或 Token 限制")

        # 以下调用可能抛 PromptException；统一改成"上下文构建失败"处理未知错误。
        try:
            history = _normalise_history(history_messages)
            tool_messages = tool_result_messages(tool_results)
            base = self.assembler.assemble(
                task_no=task_no,
                task_type=task_type,
                input_bundle=input_bundle,
                knowledge_hits=knowledge_hits,
                tool_templates=tool_templates,
            )
        except PromptException:
            raise
        except Exception as exc:
            raise PromptException(PromptException.BUILD_FAILED, "上下文构建失败") from exc

        def compose(base_messages, hist, tool_msgs) -> list[dict]:
            # 顺序：system -> 当前输入 -> 历史消息 -> 工具结果。
            return base_messages + hist + tool_msgs

        def result(messages, truncated):
            return {
                "messages": messages,
                "tokenCount": count_message_tokens(messages),
                "truncated": truncated,
            }

        full = compose(base, history, tool_messages)
        if count_message_tokens(full) <= limit:
            return result(full, False)

        # 1. 从最旧的历史消息开始丢，保留最近的上下文。
        for drop_count in range(1, len(history) + 1):
            candidate = compose(base, history[drop_count:], tool_messages)
            if count_message_tokens(candidate) <= limit:
                logger.warning("上下文截断：删除 %d 条历史消息", drop_count)
                return result(candidate, True)

        # 2. 历史消息已清空，再从最旧的工具结果开始丢。
        for drop_count in range(1, len(tool_messages) + 1):
            candidate = compose(base, [], tool_messages[drop_count:])
            if count_message_tokens(candidate) <= limit:
                logger.warning("上下文截断：删除 %d 条工具结果", drop_count)
                return result(candidate, True)

        # 3. 尝试丢掉知识库和工具清单（它们都是可选增强内容）。
        if knowledge_hits or tool_templates:
            try:
                base = self.assembler.assemble(
                    task_no=task_no,
                    task_type=task_type,
                    input_bundle=input_bundle,
                    knowledge_hits=None,
                    tool_templates=None,
                )
                candidate = compose(base, [], [])
                if count_message_tokens(candidate) <= limit:
                    logger.warning("上下文截断：丢弃知识库片段和工具清单")
                    return result(candidate, True)
            except PromptException:
                raise

        # 4. 只保留输入主干，逐个丢掉可选数组。
        minimal = {key: deepcopy(value) for key, value in input_bundle.items()
                   if key in REQUIRED_INPUT_KEYS}
        minimal_base = self.assembler.assemble(
                task_no=task_no,
                task_type=task_type,
                input_bundle=minimal,
                knowledge_hits=None,
                tool_templates=None,
        )
        if count_message_tokens(minimal_base) <= limit:
            logger.warning("上下文截断：丢弃可选输入数组")
            return result(minimal_base, True)

        # 5. 如果只保留主干还超限，才真正报错。
        raise PromptException(PromptException.TOO_LONG, "超出上下文或 Token 限制")


# 模块级便捷函数，对应报告中的 build_context 接口。
def build_context(
        task_no: str,
        task_type: str,
        input_bundle: dict,
        history_messages=None,
        tool_results=None,
        knowledge_hits=None,
        tool_templates=None,
        max_tokens: int | None = None,
):
    """build_context 接口；返回 {"messages":..., "tokenCount":..., "truncated":...}。"""
    return ContextBuilder().build(
        task_no=task_no,
        task_type=task_type,
        input_bundle=input_bundle,
        history_messages=history_messages,
        tool_results=tool_results,
        knowledge_hits=knowledge_hits,
        tool_templates=tool_templates,
        max_tokens=max_tokens,
    )
