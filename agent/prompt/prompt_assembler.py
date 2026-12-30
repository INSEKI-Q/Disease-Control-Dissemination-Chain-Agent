"""提示词组装器（对应报告模块7的内部控制细分之一）。

它只负责“把提示词模板组装成文字”：
- 模板选择：根据 task_type（INITIAL/REVISION）选择对应的人设模板；
- 变量填充：填入 task_no、task_type、知识库片段、工具清单；
- 格式约束：把输出必须是 action=final 的 JSON 规则写进 system 消息。

它不调用模型，也不执行工具。
"""

from dataclasses import dataclass
import json
import re


class PromptException(Exception):
    """上下文构建失败时抛出的异常，包含报告定义的业务码。"""

    EMPTY_CONTEXT = "PROMPT-4001"
    TOO_LONG = "PROMPT-4091"
    BUILD_FAILED = "PROMPT-5001"

    def __init__(self, business_code: str, message: str):
        super().__init__(message)
        self.business_code = business_code
        self.message = message


# 提示词是经过允许后按报告字段起草的，不是报告原文。
PROMPT_VERSION = "agent-prompt-v1.1-draft"

# 人设的公共部分。
BASE_PERSONA = (
    "你是疾控流调传播链分析助手。"
    "你只根据本次输入数据和上下文作答，不得编造输入中不存在的病例编号、"
    "人员编号、场所编号、轨迹编号、接触记录编号、样本编号或笔录段落。"
    "你生成的是候选传播链和待人工审核的主链建议，不是最终诊断、隔离或管控决定。"
)


def _output_format_prompt() -> str:
    """输出格式提示词：约束最终 JSON 的字段和取值。"""
    return """
必须只输出一个 JSON 对象，不要输出 Markdown 代码块、解释或其他文字。
最终结果格式：
{"action":"final","result":{"schema_version":"agent-output-v0.1","task_no":"输入中的 task_no","candidate_links":[],"confirmed_links":[]}}

result 必须符合以下结构：
- schema_version 固定为 agent-output-v0.1。
- task_no 原样等于输入的 task_no。
- candidate_links 是候选传播链数组；confirmed_links 是待人工审核的主链建议数组。两者分开返回。
- candidate_links 的每个对象必须包含且只能包含：
  candidate_no（非空字符串，候选链编号）
  source_case_no（字符串或 null；共同暴露、来源待定时可为 null）
  target_case_no（非空字符串，必须是输入 cases 中的病例编号）
  relation_type（取 PERSON_TO_PERSON、COMMON_EXPOSURE、COINCIDENCE、UNKNOWN 之一）
  risk_level（取 HIGH、GENERAL、SUSPECTED_COINCIDENCE、UNKNOWN 之一）
  exposure_start、exposure_end（ISO 8601 时间字符串或 null）
  venue_code（字符串或 null，必须来自输入 venues）
  evidence_refs、rule_hits、counter_evidence（JSON 数组；元素可以是字符串或对象）
  model_reason（非空字符串）
  status（固定 PENDING_REVIEW）
- confirmed_links 的每个对象必须包含且只能包含：
  link_no（必须为 null）
  source_case_no（字符串或 null）
  target_case_no（非空字符串，必须是输入 cases 中的病例编号）
  relation_type（取 PERSON_TO_PERSON、COMMON_EXPOSURE 之一）
  generation（正整数）
  exposure_start、exposure_end（ISO 8601 时间字符串或 null）
  venue_code（字符串或 null，必须来自输入 venues）
  exposure_event_no（必须为 null）
  final_risk_level（取 HIGH、GENERAL 之一）
  evidence_summary（非空字符串）
  source_candidate_no（必须为 null）
  expert_approved_by（必须为 null）
  status（固定 PENDING_REVIEW）
- 如果 source_case_no 非空，不能等于 target_case_no。
- 主链建议的 link_no、exposure_event_no、source_candidate_no、expert_approved_by 是终审或正式写入后才有的字段，demo 中必须为 null。
- 没有可生成的候选链或主链建议时返回空数组，不要为了凑数编造链路。
- candidate_links 应去重后保留全部证据充分的候选链，不要只返回第一条；同一 target_case_no 在同一场所、同一暴露时段的重复候选只保留一条。
- confirmed_links 只保留最可能的主导传播链建议，最多 3 条，供人工初审/终审主流程使用；不要把全部 candidate_links 重复复制进 confirmed_links。
- relation_type 按暴露机制判定，不要把所有“有接触”的链路都写成 PERSON_TO_PERSON：
  - PERSON_TO_PERSON：输入有家庭共同居住、照护或明确的人与人直接接触线索，可判断一名病例是另一名病例的可能感染来源；
  - COMMON_EXPOSURE：两名病例在同一场所、同一暴露时段共同上课、排练、同室托管或参加同场活动，无法确定谁传给谁；
  - COINCIDENCE：仅有场所/时间重合，但缺少流行病学关联；UNKNOWN：证据不足。
  有 contacts 记录时，优先结合 contact_mode、relation 和 venue_type 判断；家庭住所内的共同居住/照护通常为 PERSON_TO_PERSON，学校、社区、托管等集体同室活动通常为 COMMON_EXPOSURE。候选链和主链建议必须使用同一判定口径。
- model_reason 和 evidence_summary 要简洁准确，每条不超过 120 个汉字，不要复述大段输入或知识库原文。
- 单次输出必须保持为完整、可解析的 JSON；如候选较多，优先压缩理由和证据文字，不要截断 JSON。
""".strip()


OUTPUT_FORMAT_PROMPT = _output_format_prompt()

# 系统消息的外层模板。使用 ${变量} 占位，避免和 JSON 里的花括号冲突。
SYSTEM_TEMPLATE = """任务编号：${task_no}
任务类型：${task_type}

${persona}

${knowledge_section}

${tools_section}

${output_format}
"""


@dataclass(frozen=True)
class PromptTemplate:
    """一种任务类型对应的一套提示词。"""

    task_type: str
    persona: str
    output_format: str


class PromptAssembler:
    """提示词组装器：选模板、填变量、带上格式约束。"""

    def __init__(self):
        self.templates = {
            "INITIAL": PromptTemplate(
                task_type="INITIAL",
                persona=BASE_PERSONA + "当前任务是初始分析（INITIAL）。",
                output_format=OUTPUT_FORMAT_PROMPT,
            ),
            "REVISION": PromptTemplate(
                task_type="REVISION",
                persona=BASE_PERSONA + "当前任务是修订分析（REVISION），请结合输入数据和已有上下文重新核对。",
                output_format=OUTPUT_FORMAT_PROMPT,
            ),
        }
        self.prompt_version = PROMPT_VERSION

    def select_template(self, task_type: str) -> PromptTemplate:
        """按任务类型选模板；只支持报告定义的 INITIAL 和 REVISION。"""
        if not isinstance(task_type, str) or task_type.strip().upper() not in self.templates:
            raise PromptException(PromptException.EMPTY_CONTEXT, "任务类型只能是 INITIAL 或 REVISION")
        return self.templates[task_type.strip().upper()]

    def fill_template(self, template_text: str, values: dict) -> str:
        """用 ${变量名} 的方式填充模板变量。"""
        result = template_text
        for key, value in values.items():
            result = result.replace("${" + key + "}", "" if value is None else str(value))
        if re.search(r"\$\{[^}]+\}", result):
            raise PromptException(PromptException.BUILD_FAILED, "上下文构建失败")
        return result

    @staticmethod
    def format_knowledge_section(knowledge_hits):
        """把知识库命中片段拼成一段文本。

        knowledge_hits 为 None/[] 时返回空字符串，不影响 prompt 构建；
        有资料时每条直接使用报告 search_knowledge 的命中字典。
        """
        if not knowledge_hits:
            return ""
        if not isinstance(knowledge_hits, list):
            raise PromptException(PromptException.BUILD_FAILED, "上下文构建失败")
        lines = ["知识库参考片段（仅作参考；若与输入数据冲突，以输入数据为准）："]
        for index, hit in enumerate(knowledge_hits, 1):
            lines.append(f"{index}. " + json.dumps(hit, ensure_ascii=False))
        return "\n".join(lines)

    @staticmethod
    def format_tools_section(tool_templates):
        """把工具模板拼成工具清单和调用格式。

        当前 tools 包为空时传 [] 或 None，会提示模型不要输出 tool_call。
        如果传入列表，则每个工具应包含 tool_id 和 tool_message 等定义。
        """
        if not tool_templates:
            return "本次没有可用工具；不要输出 tool_call，只输出 action=final 的最终结果。"
        if not isinstance(tool_templates, list):
            raise PromptException(PromptException.BUILD_FAILED, "上下文构建失败")
        lines = ["可用工具（只读；按需调用）："]
        for index, tool in enumerate(tool_templates, 1):
            # 支持传 ToolTemplate 对象或普通字典。
            if hasattr(tool, "to_prompt_dict"):
                tool = tool.to_prompt_dict()
            lines.append(f"{index}. " + json.dumps(tool, ensure_ascii=False))
        lines.append(
            '调用工具的 JSON 格式：{"action":"tool_call","tool":"工具 tool_id","params":{...}}'
        )
        return "\n".join(lines)

    def assemble(
            self,
            task_no: str,
            task_type: str,
            input_bundle: dict,
            knowledge_hits=None,
            tool_templates=None,
    ) -> list[dict]:
        """生成初始的 system + user 两条消息。

        user 消息只放输入数据；历史消息和工具返回由 context_builder.py 追加。
        """
        template = self.select_template(task_type)
        try:
            system_content = self.fill_template(SYSTEM_TEMPLATE, {
                "task_no": task_no,
                "task_type": template.task_type,
                "persona": template.persona,
                "knowledge_section": self.format_knowledge_section(knowledge_hits),
                "tools_section": self.format_tools_section(tool_templates),
                "output_format": template.output_format,
            })
            user_content = "请分析以下数据：\n" + json.dumps(input_bundle, ensure_ascii=False, indent=2)
        except PromptException:
            raise
        except Exception as exc:
            raise PromptException(PromptException.BUILD_FAILED, "上下文构建失败") from exc

        return [
            {"role": "system", "content": system_content.strip()},
            {"role": "user", "content": user_content},
        ]
