import unittest

from prompt.prompt_assembler import PromptAssembler
from tools import ToolTemplate


class ToolTemplateTests(unittest.TestCase):
    def test_template_fields_and_prompt_dict(self):
        def implementation(value):
            return {"value": value}

        template = ToolTemplate(
            tool_id="demo_echo",
            tool_message="回显 value",
            parameters={"type": "object", "properties": {"value": {"type": "string"}}},
            implementation=implementation,
        )
        self.assertEqual(template.tool_id, "demo_echo")
        self.assertTrue(template.read_only)
        visible = template.to_prompt_dict()
        self.assertEqual(visible["tool_id"], "demo_echo")
        self.assertEqual(visible["tool_message"], "回显 value")
        self.assertNotIn("implementation", visible)

    def test_tool_template_renders_in_prompt(self):
        template = ToolTemplate(tool_id="demo_echo", tool_message="回显 value")
        messages = PromptAssembler().assemble(
            "T1", "INITIAL", {"task_no": "T1"}, tool_templates=[template]
        )
        system = messages[0]["content"]
        self.assertIn("demo_echo", system)
        self.assertIn("回显 value", system)
        self.assertIn('"action":"tool_call"', system)
