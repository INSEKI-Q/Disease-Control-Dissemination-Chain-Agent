import copy
import json
from pathlib import Path
import unittest

from input.load import load_input
from prompt.context_builder import ContextBuilder, build_context, count_message_tokens
from prompt.prompt_assembler import PromptAssembler, PromptException, PROMPT_VERSION

ROOT = Path(__file__).resolve().parents[1]


class PromptAssemblerTests(unittest.TestCase):
    def setUp(self):
        self.input_data = load_input(ROOT / "examples" / "demo_input.json")
        self.assembler = PromptAssembler()

    def test_select_template_by_task_type(self):
        initial = self.assembler.select_template("INITIAL")
        revision = self.assembler.select_template("REVISION")
        self.assertIn("初始分析", initial.persona)
        self.assertIn("修订分析", revision.persona)

    def test_unknown_task_type_raises_prompt_4001(self):
        with self.assertRaises(PromptException) as context:
            self.assembler.select_template("OTHER")
        self.assertEqual(context.exception.business_code, "PROMPT-4001")

    def test_fill_template_replaces_variables(self):
        text = self.assembler.fill_template("编号=${task_no}，类型=${task_type}", {
            "task_no": "T1",
            "task_type": "INITIAL",
        })
        self.assertEqual(text, "编号=T1，类型=INITIAL")

    def test_assemble_contains_format_constraints_and_input(self):
        messages = self.assembler.assemble(
            task_no=self.input_data["task_no"],
            task_type="INITIAL",
            input_bundle=self.input_data,
        )
        self.assertEqual([item["role"] for item in messages], ["system", "user"])
        system = messages[0]["content"]
        self.assertIn('"action":"final"', system)
        self.assertIn("本次没有可用工具", system)
        self.assertNotIn('"action":"tool_call"', system)
        self.assertIn("candidate_links", system)
        self.assertIn("confirmed_links", system)
        self.assertIn("PENDING_REVIEW", system)
        self.assertIn('"task_no": "T202612270001"', messages[1]["content"])
        self.assertEqual(PROMPT_VERSION, "agent-prompt-v1.1-draft")
        self.assertIn("COMMON_EXPOSURE", system)
        self.assertIn("contact_mode", system)

    def test_knowledge_and_tool_sections_are_optional(self):
        no_extra = self.assembler.assemble("T1", "INITIAL", {"task_no": "T1"})
        self.assertNotIn("知识库参考片段", no_extra[0]["content"])

        with_extra = self.assembler.assemble(
            "T1",
            "INITIAL",
            {"task_no": "T1"},
            knowledge_hits=[{"knowledgeId": "K1", "title": "说明", "snippet": "样例", "version": "v1"}],
            tool_templates=[{"tool_id": "TOOL-1", "tool_message": "示例工具", "parameters": {}}],
        )
        system = with_extra[0]["content"]
        self.assertIn("知识库参考片段", system)
        self.assertIn("TOOL-1", system)
        self.assertIn('"action":"tool_call"', system)


class ContextBuilderTests(unittest.TestCase):
    def setUp(self):
        self.input_data = load_input(ROOT / "examples" / "demo_input.json")
        self.builder = ContextBuilder()
        self.history = [
            {"role": "assistant", "content": "之前的结果"},
            {"role": "user", "content": "补充信息"},
        ]
        self.tool_results = [
            {"tool_id": "find_cooccurrence", "data": {"overlaps": [{"person_a": "P1", "person_b": "P2"}]}}
        ]

    def test_builds_system_input_history_and_tool_results(self):
        result = self.builder.build(
            task_no=self.input_data["task_no"],
            task_type="INITIAL",
            input_bundle=self.input_data,
            history_messages=self.history,
            tool_results=self.tool_results,
        )
        messages = result["messages"]
        self.assertEqual([m["role"] for m in messages[:2]], ["system", "user"])
        self.assertEqual(messages[2]["content"], "之前的结果")
        self.assertEqual(messages[3]["content"], "补充信息")
        self.assertEqual(messages[4]["role"], "user")
        self.assertIn("工具返回（tool_id=find_cooccurrence）", messages[4]["content"])
        self.assertEqual(result["tokenCount"], count_message_tokens(messages))
        self.assertFalse(result["truncated"])

    def test_empty_context_raises_prompt_4001(self):
        with self.assertRaises(PromptException) as context:
            self.builder.build("", "INITIAL", {})
        self.assertEqual(context.exception.business_code, "PROMPT-4001")

    def test_bundle_without_required_fields_returns_empty_warning_fallback(self):
        result = self.builder.build("T1", "INITIAL", {"foo": "bar"})
        self.assertEqual(result, {"messages": [], "tokenCount": 0, "truncated": True})

    def test_bad_task_type_raises(self):
        with self.assertRaises(PromptException) as context:
            self.builder.build("T1", "OTHER", {"task_no": "T1"})
        self.assertEqual(context.exception.business_code, "PROMPT-4001")

    def test_truncates_old_history_and_sets_truncated(self):
        full = self.builder.build(
            self.input_data["task_no"], "INITIAL", self.input_data,
            history_messages=self.history,
        )
        base = self.builder.build(
            self.input_data["task_no"], "INITIAL", self.input_data,
        )
        limit = full["tokenCount"] - 1
        truncated = self.builder.build(
            self.input_data["task_no"], "INITIAL", self.input_data,
            history_messages=self.history, max_tokens=limit,
        )
        self.assertTrue(truncated["truncated"])
        self.assertLess(len(truncated["messages"]), len(full["messages"]))
        self.assertGreater(truncated["tokenCount"], 0)
        self.assertLessEqual(truncated["tokenCount"], limit)
        self.assertLessEqual(base["tokenCount"], truncated["tokenCount"])

    def test_truncation_drops_optional_knowledge_and_flag(self):
        knowledge = [{"knowledgeId": "K1", "title": "说明", "snippet": "很长的知识片段" * 30}]
        full = self.builder.build(
            self.input_data["task_no"], "INITIAL", self.input_data,
            knowledge_hits=knowledge,
        )
        base = self.builder.build(self.input_data["task_no"], "INITIAL", self.input_data)
        result = self.builder.build(
            self.input_data["task_no"], "INITIAL", self.input_data,
            knowledge_hits=knowledge, max_tokens=base["tokenCount"],
        )
        self.assertTrue(result["truncated"])
        self.assertNotIn("知识库参考片段", result["messages"][0]["content"])
        self.assertLess(result["tokenCount"], full["tokenCount"])

    def test_too_small_limit_raises_prompt_4091(self):
        with self.assertRaises(PromptException) as context:
            self.builder.build(
                self.input_data["task_no"], "INITIAL", self.input_data,
                max_tokens=1,
            )
        self.assertEqual(context.exception.business_code, "PROMPT-4091")

    def test_module_level_build_context(self):
        result = build_context(
            task_no=self.input_data["task_no"],
            task_type="REVISION",
            input_bundle=self.input_data,
            history_messages=[],
            tool_results=[],
        )
        self.assertEqual(result["messages"][0]["role"], "system")
        self.assertIn("修订分析", result["messages"][0]["content"])
