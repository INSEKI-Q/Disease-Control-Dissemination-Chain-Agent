import json
from pathlib import Path
import unittest

from mini_agent.prompt_layer import PromptBuilder, PROMPT_VERSION

ROOT = Path(__file__).resolve().parents[1]


class PromptBuilderTests(unittest.TestCase):
    def test_builder_produces_system_and_user_messages(self):
        bundle = json.loads((ROOT / "examples" / "demo_input.json").read_text(encoding="utf-8"))
        builder = PromptBuilder()
        messages = builder.build_messages(bundle)
        self.assertEqual([message["role"] for message in messages], ["system", "user"])
        self.assertIn("疾控流调传播链研判助手", messages[0]["content"])
        self.assertIn("agent-output-v0.1", messages[0]["content"])
        self.assertIn('"task_no": "T202612270001"', messages[1]["content"])
        self.assertIn("evidence_refs", messages[0]["content"])
        self.assertIn("PENDING_REVIEW", messages[0]["content"])
        self.assertEqual(builder.prompt_version, PROMPT_VERSION)

    def test_prompt_layer_is_only_minimal_persona_and_format(self):
        builder = PromptBuilder()
        self.assertIn("不做最终诊断", builder.persona_prompt)
        self.assertIn("顶层必须且只能包含", builder.output_format_prompt)
        # 当前最小 demo 没有工具调用消息或知识库片段拼接。
        messages = builder.build_messages({"task_no": "T1"})
        self.assertEqual(len(messages), 2)
        self.assertNotIn("tool", [m["role"] for m in messages])

    def test_custom_prompt_text_is_supported(self):
        builder = PromptBuilder("自定义人设", "自定义格式")
        messages = builder.build_messages({"task_no": "T2"})
        self.assertTrue(messages[0]["content"].startswith("自定义人设\n\n自定义格式"))
