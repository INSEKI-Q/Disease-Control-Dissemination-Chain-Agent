import copy
import json
from pathlib import Path
import unittest

import agent
from input_data import load_input

ROOT = Path(__file__).resolve().parents[1]


class AgentLoopTests(unittest.TestCase):
    def setUp(self):
        self.input_data = load_input(ROOT / "examples" / "demo_input.json")
        self.tool_call = (ROOT / "examples" / "mock_tool_call_response.json").read_text(encoding="utf-8")
        self.final = (ROOT / "examples" / "mock_final_response.json").read_text(encoding="utf-8")

    def test_parse_json_accepts_code_fence(self):
        self.assertEqual(agent.parse_json('```json\n{"action":"final"}\n```'), {"action": "final"})

    def test_direct_final(self):
        calls = []

        def fake_llm(messages):
            calls.append(copy.deepcopy(messages))
            return self.final

        result = agent.run_agent(self.input_data, llm_call=fake_llm, echo=lambda text: None)
        self.assertEqual(result["task_no"], self.input_data["task_no"])
        self.assertEqual(len(calls), 1)
        self.assertEqual(len(result["candidate_links"]), 1)
        self.assertEqual(result["confirmed_links"][0]["status"], "PENDING_REVIEW")

    def test_tool_call_is_executed_and_result_is_sent_back(self):
        calls = []
        replies = [self.tool_call, self.final]

        def fake_llm(messages):
            calls.append(copy.deepcopy(messages))
            return replies.pop(0)

        result = agent.run_agent(self.input_data, llm_call=fake_llm, echo=lambda text: None)
        self.assertEqual(result["task_no"], self.input_data["task_no"])
        self.assertEqual(len(calls), 2)
        # 第 2 次调模型时，消息中必须包含上一轮的 tool_call 和工具返回。
        second_messages = calls[1]
        self.assertEqual(second_messages[-2]["role"], "assistant")
        self.assertEqual(second_messages[-2]["content"], self.tool_call)
        self.assertEqual(second_messages[-1]["role"], "user")
        self.assertIn("工具返回：", second_messages[-1]["content"])
        self.assertIn("overlaps", second_messages[-1]["content"])

    def test_unknown_tool_and_unknown_action_fail(self):
        def unknown_tool(messages):
            return '{"action":"tool_call","tool":"not_a_tool","params":{}}'

        with self.assertRaises(ValueError):
            agent.run_agent(self.input_data, llm_call=unknown_tool, echo=lambda text: None)

        def unknown_action(messages):
            return '{"action":"something_else"}'

        with self.assertRaises(ValueError):
            agent.run_agent(self.input_data, llm_call=unknown_action, echo=lambda text: None)

    def test_max_steps_stops_loop(self):
        def always_tool(messages):
            return self.tool_call

        with self.assertRaises(RuntimeError):
            agent.run_agent(self.input_data, llm_call=always_tool, max_steps=1, echo=lambda text: None)

    def test_final_result_is_validated(self):
        bad = json.loads(self.final)
        bad["result"]["confirmed_links"][0]["link_no"] = "should-be-null"

        def bad_final(messages):
            return json.dumps(bad, ensure_ascii=False)

        with self.assertRaises(ValueError):
            agent.run_agent(self.input_data, llm_call=bad_final, echo=lambda text: None)

        bad = json.loads(self.final)
        bad["result"]["candidate_links"][0]["target_case_no"] = "C-NOT-IN-INPUT"

        def bad_reference(messages):
            return json.dumps(bad, ensure_ascii=False)

        with self.assertRaises(ValueError):
            agent.run_agent(self.input_data, llm_call=bad_reference, echo=lambda text: None)
