import contextlib
import copy
import io
import json
from pathlib import Path
import unittest
import uuid

import agent
from input.load import load_input
from llm.orchestrator import run_agent
from output.result import parse_json
from tools import ToolTemplate

ROOT = Path(__file__).resolve().parents[1]


class AgentLoopTests(unittest.TestCase):
    def setUp(self):
        self.input_data = load_input(ROOT / "examples" / "demo_input.json")
        self.final = (ROOT / "examples" / "mock_final_response.json").read_text(encoding="utf-8")
        self.tool_call = (
            '{"action":"tool_call","tool":"lookup","params":{"value":"V001"}}'
        )
        self.tools = {"lookup": lambda value: {"value": value, "found": True}}

    def test_parse_json_accepts_code_fence(self):
        self.assertEqual(parse_json('```json\n{"action":"final"}\n```'), {"action": "final"})

    def test_direct_final(self):
        calls = []

        def fake_llm(messages):
            calls.append(copy.deepcopy(messages))
            return self.final

        result = run_agent(self.input_data, llm_call=fake_llm, echo=lambda text: None)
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

        result = run_agent(
            self.input_data,
            llm_call=fake_llm,
            tools=self.tools,
            echo=lambda text: None,
        )
        self.assertEqual(result["task_no"], self.input_data["task_no"])
        self.assertEqual(len(calls), 2)
        # 第 2 次调模型时，消息中必须包含上一轮的 tool_call 和工具返回。
        second_messages = calls[1]
        self.assertEqual(second_messages[-2]["role"], "assistant")
        self.assertEqual(second_messages[-2]["content"], self.tool_call)
        self.assertEqual(second_messages[-1]["role"], "user")
        self.assertIn("工具返回（tool_id=lookup）", second_messages[-1]["content"])
        self.assertIn('"found": true', second_messages[-1]["content"])

    def test_tool_templates_supply_prompt_list_and_implementation(self):
        calls = []
        replies = [self.tool_call, self.final]
        template = ToolTemplate(
            tool_id="lookup",
            tool_message="测试查找工具",
            parameters={"type": "object", "properties": {"value": {"type": "string"}}},
            implementation=lambda value: {"value": value, "found": True},
        )

        def fake_llm(messages):
            calls.append(copy.deepcopy(messages))
            return replies.pop(0)

        result = run_agent(
            self.input_data,
            llm_call=fake_llm,
            tool_templates=[template],
            echo=lambda text: None,
        )
        self.assertEqual(result["task_no"], self.input_data["task_no"])
        self.assertIn("测试查找工具", calls[0][0]["content"])
        self.assertIn('"action":"tool_call"', calls[0][0]["content"])

    def test_unknown_tool_and_unknown_action_fail(self):
        def unknown_tool(messages):
            return '{"action":"tool_call","tool":"not_a_tool","params":{}}'

        with self.assertRaises(ValueError):
            run_agent(self.input_data, llm_call=unknown_tool, echo=lambda text: None)

        def unknown_action(messages):
            return '{"action":"something_else"}'

        with self.assertRaises(ValueError):
            run_agent(self.input_data, llm_call=unknown_action, echo=lambda text: None)

    def test_max_steps_stops_loop(self):
        def always_tool(messages):
            return self.tool_call

        with self.assertRaises(RuntimeError):
            run_agent(
                self.input_data,
                llm_call=always_tool,
                tools=self.tools,
                max_steps=1,
                echo=lambda text: None,
            )

    def test_final_result_is_validated(self):
        bad = json.loads(self.final)
        bad["result"]["confirmed_links"][0]["link_no"] = "should-be-null"

        def bad_final(messages):
            return json.dumps(bad, ensure_ascii=False)

        with self.assertRaises(ValueError):
            run_agent(self.input_data, llm_call=bad_final, echo=lambda text: None)

        bad = json.loads(self.final)
        bad["result"]["candidate_links"][0]["target_case_no"] = "C-NOT-IN-INPUT"

        def bad_reference(messages):
            return json.dumps(bad, ensure_ascii=False)

        with self.assertRaises(ValueError):
            run_agent(self.input_data, llm_call=bad_reference, echo=lambda text: None)

    def test_cli_mock(self):
        output = ROOT / "runs" / ("test-" + uuid.uuid4().hex + ".json")
        try:
            sink = io.StringIO()
            with contextlib.redirect_stdout(sink), contextlib.redirect_stderr(sink):
                code = agent.main(["--input", str(ROOT / "examples" / "demo_input.json"), "--mock", "--output", str(output)])
            self.assertEqual(code, 0)
            data = json.loads(output.read_text(encoding="utf-8"))
            self.assertEqual(data["task_no"], self.input_data["task_no"])
        finally:
            output.unlink(missing_ok=True)
