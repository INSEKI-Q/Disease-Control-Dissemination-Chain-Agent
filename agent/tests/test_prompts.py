import json
from pathlib import Path
import unittest

from prompt.messages import PROMPT_VERSION, build_messages

ROOT = Path(__file__).resolve().parents[1]


class PromptTests(unittest.TestCase):
    def test_messages_have_system_and_user(self):
        input_data = json.loads((ROOT / "examples" / "demo_input.json").read_text(encoding="utf-8"))
        messages = build_messages(input_data)
        self.assertEqual([message["role"] for message in messages], ["system", "user"])
        self.assertIn('"task_no": "T202612270001"', messages[1]["content"])

    def test_system_prompt_has_final_protocol_and_no_tools(self):
        messages = build_messages({"task_no": "T1"})
        system = messages[0]["content"]
        self.assertIn('"action":"final"', system)
        self.assertIn("当前没有提供工具", system)
        self.assertNotIn('"action":"tool_call"', system)
        self.assertIn("candidate_links", system)
        self.assertIn("confirmed_links", system)
        self.assertIn("PENDING_REVIEW", system)
        self.assertEqual(PROMPT_VERSION, "mini-agent-prompt-draft-v0.3")

    def test_prompt_is_marked_as_draft_and_not_original(self):
        messages = build_messages({"task_no": "T1"})
        system = messages[0]["content"]
        self.assertIn("不是最终诊断", system)
        self.assertNotIn("知识库", system)
