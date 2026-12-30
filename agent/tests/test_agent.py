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
        self.confidence_call = (
            ROOT / "examples" / "mock_confidence_tool_call_response.json"
        ).read_text(encoding="utf-8")
        self.tool_call = (
            '{"action":"tool_call","tool":"lookup","params":{"value":"V001"}}'
        )
        self.tools = {"lookup": lambda value: {"value": value, "found": True}}

    def test_parse_json_accepts_code_fence(self):
        self.assertEqual(parse_json('```json\n{"action":"final"}\n```'), {"action": "final"})

    def test_direct_final(self):
        calls = []
        replies = [self.final, self.confidence_call]

        def fake_llm(messages):
            calls.append(copy.deepcopy(messages))
            return replies.pop(0)

        quality = {}
        result = run_agent(
            self.input_data, llm_call=fake_llm, echo=lambda text: None, quality_out=quality
        )
        self.assertEqual(result["task_no"], self.input_data["task_no"])
        self.assertEqual(len(calls), 2)
        self.assertEqual(len(result["candidate_links"]), 1)
        self.assertEqual(result["confirmed_links"][0]["status"], "PENDING_REVIEW")
        self.assertTrue(quality["passed"])
        self.assertEqual(quality["candidate_score"], 100)
        self.assertEqual(quality["confirmed_score"], 100)
        self.assertEqual(quality["score_attempts"], 1)
        self.assertTrue(quality["traceId"])
        system = calls[0][0]["content"]
        for tool_id in ("query_cases", "query_tracks", "check_rules", "query_overlap"):
            self.assertIn(tool_id, system)
        self.assertIn("按场所和时间查询病例", system)

    def test_tool_call_is_executed_and_result_is_sent_back(self):
        calls = []
        replies = [self.tool_call, self.final, self.confidence_call]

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
        self.assertEqual(len(calls), 3)
        # 第 2 次调模型时，消息中必须包含上一轮的 tool_call 和工具返回。
        second_messages = calls[1]
        self.assertEqual(second_messages[-2]["role"], "assistant")
        self.assertEqual(second_messages[-2]["content"], self.tool_call)
        self.assertEqual(second_messages[-1]["role"], "user")
        self.assertIn("工具返回（tool_id=lookup）", second_messages[-1]["content"])
        self.assertIn('"found": true', second_messages[-1]["content"])

    def test_tool_templates_supply_prompt_list_and_implementation(self):
        calls = []
        replies = [self.tool_call, self.final, self.confidence_call]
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

    def test_low_score_triggers_optimization_and_rescore(self):
        bad = json.loads(self.final)
        low_candidate = bad["result"]["candidate_links"][0]
        low_candidate["venue_code"] = None
        low_candidate["exposure_start"] = None
        low_candidate["exposure_end"] = None
        low_candidate["evidence_refs"] = []
        low_final = json.dumps(bad, ensure_ascii=False)
        calls = []
        replies = [low_final, self.confidence_call, self.final, self.confidence_call]

        def fake_llm(messages):
            calls.append(copy.deepcopy(messages))
            return replies.pop(0)

        quality = {}
        result = run_agent(
            self.input_data,
            llm_call=fake_llm,
            echo=lambda text: None,
            quality_out=quality,
        )
        self.assertEqual(result, json.loads(self.final)["result"])
        self.assertEqual(len(calls), 4)
        self.assertTrue(quality["passed"])
        self.assertEqual(quality["score_attempts"], 2)
        # 第 3 次模型调用前，上下文里应已经带回低分反馈。
        self.assertIn("可信度评分未达到阈值", calls[2][-1]["content"])

    def test_repeated_low_score_calls_human_review_after_max_attempts(self):
        bad = json.loads(self.final)
        bad["result"]["candidate_links"][0]["evidence_refs"] = []
        bad["result"]["candidate_links"][0]["venue_code"] = None
        bad["result"]["candidate_links"][0]["exposure_start"] = None
        bad["result"]["candidate_links"][0]["exposure_end"] = None
        bad_text = json.dumps(bad, ensure_ascii=False)
        replies = [bad_text, self.confidence_call] * 3
        seen_texts = []

        def fake_llm(_messages):
            return replies.pop(0)

        def echo(text):
            seen_texts.append(text)

        quality = {}
        result = run_agent(
            self.input_data,
            llm_call=fake_llm,
            echo=echo,
            max_score_attempts=3,
            quality_out=quality,
        )
        self.assertEqual(result, bad["result"])
        self.assertEqual(quality["score_attempts"], 3)
        self.assertFalse(quality["passed"])
        self.assertTrue(quality["requires_human_review"])
        self.assertTrue(any("[工具 request_human_review 返回]" in item for item in seen_texts))

    def test_unknown_tool_and_unknown_action_fail(self):
        def unknown_tool(messages):
            return '{"action":"tool_call","tool":"not_a_tool","params":{}}'

        with self.assertRaises(ValueError):
            run_agent(self.input_data, llm_call=unknown_tool, echo=lambda text: None)

        def unknown_action(messages):
            return '{"action":"something_else"}'

        with self.assertRaises(ValueError):
            run_agent(self.input_data, llm_call=unknown_action, echo=lambda text: None)

    def test_rule_graph_tool_call_runs_during_model_reasoning(self):
        calls = []
        replies = [
            '{"action":"tool_call","tool":"query_overlap","params":'
            '{"placeId":"V001","startTime":"2026-12-05T14:00:00+08:00",'
            '"endTime":"2026-12-05T16:00:00+08:00"}}',
            self.final,
            self.confidence_call,
        ]

        def fake_llm(messages):
            calls.append(copy.deepcopy(messages))
            return replies.pop(0)

        result = run_agent(self.input_data, llm_call=fake_llm, echo=lambda text: None)
        self.assertEqual(result["task_no"], self.input_data["task_no"])
        self.assertEqual(len(calls), 3)
        tool_message = calls[1][-1]["content"]
        self.assertIn("工具返回（tool_id=query_overlap）", tool_message)
        self.assertIn("TRK-0001", tool_message)
        self.assertIn("C2026002", tool_message)

    def test_tool_exception_is_returned_to_model_as_tool_result(self):
        calls = []
        replies = [
            '{"action":"tool_call","tool":"query_overlap","params":{"placeId":"V001"}}',
            self.final,
            self.confidence_call,
        ]

        def fake_llm(messages):
            calls.append(copy.deepcopy(messages))
            return replies.pop(0)

        result = run_agent(self.input_data, llm_call=fake_llm, echo=lambda text: None)
        self.assertEqual(result["task_no"], self.input_data["task_no"])
        tool_message = calls[1][-1]["content"]
        self.assertIn("TOOL-4001", tool_message)
        self.assertIn("traceId", tool_message)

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

    def test_tool_budget_reserves_steps_for_final_and_confidence(self):
        calls = []
        replies = [self.tool_call] * 4 + [self.final, self.confidence_call]

        def fake_llm(messages):
            calls.append(copy.deepcopy(messages))
            return replies.pop(0)

        result = run_agent(
            self.input_data,
            llm_call=fake_llm,
            tools=self.tools,
            max_steps=10,
            echo=lambda text: None,
        )
        self.assertEqual(result["task_no"], self.input_data["task_no"])
        self.assertEqual(len(calls), 6)
        self.assertIn("工具查询阶段已结束", calls[4][-1]["content"])
        self.assertIn("必须调用工具 evaluate_chain_confidence", calls[5][-1]["content"])

    def test_final_phase_rejects_extra_tool_call_before_final(self):
        calls = []
        executed = []

        def lookup(value):
            executed.append(value)
            return {"value": value, "found": True}

        replies = [self.tool_call] * 4 + [self.tool_call, self.final, self.confidence_call]

        def fake_llm(messages):
            calls.append(copy.deepcopy(messages))
            return replies.pop(0)

        result = run_agent(
            self.input_data,
            llm_call=fake_llm,
            tools={"lookup": lookup},
            max_steps=10,
            echo=lambda text: None,
        )
        self.assertEqual(result["task_no"], self.input_data["task_no"])
        self.assertEqual(len(calls), 7)
        self.assertEqual(len(executed), 4)
        self.assertIn("已没有剩余的工具调用预算", calls[5][-1]["content"])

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
