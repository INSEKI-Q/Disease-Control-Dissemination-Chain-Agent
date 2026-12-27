import json
from pathlib import Path
import unittest
import uuid

from mini_agent.errors import InputValidationError
from mini_agent.input_layer import load_input, normalize_input, validate_input

ROOT = Path(__file__).resolve().parents[1]


class InputValidationTests(unittest.TestCase):
    def setUp(self):
        self.demo = json.loads((ROOT / "examples" / "demo_input.json").read_text(encoding="utf-8"))
        self.minimal = {
            "schema_version": "agent-input-v0.2",
            "task_no": "T-MIN-1",
            "disease_code": "COVID-19",
            "analysis_window": {
                "start_at": "2026-12-01T00:00:00+08:00",
                "end_at": "2026-12-27T23:59:59+08:00",
            },
            "cases": [{"case_no": "C-1", "case_type": "CONFIRMED"}],
        }

    def test_demo_input_passes(self):
        self.assertEqual(validate_input(self.demo), [])

    def test_blank_template_does_not_pass(self):
        template = json.loads((ROOT / "templates" / "agent-input.template.json").read_text(encoding="utf-8"))
        errors = validate_input(template)
        self.assertTrue(any("task_no" in error for error in errors))
        self.assertTrue(any("case_no" in error for error in errors))

    def test_optional_fields_and_arrays_can_be_omitted(self):
        self.assertEqual(validate_input(self.minimal), [])
        normalized = normalize_input(self.minimal)
        self.assertEqual(normalized["venues"], [])
        self.assertEqual(normalized["tracks"], [])
        self.assertEqual(normalized["rule_params"], [])

    def test_required_fields_are_checked(self):
        cases_missing = dict(self.minimal)
        cases_missing.pop("cases")
        self.assertTrue(any("cases" in error for error in validate_input(cases_missing)))

        bad = json.loads(json.dumps(self.demo))
        bad["cases"][0].pop("case_type")
        self.assertTrue(any("case_type" in error for error in validate_input(bad)))

        bad = json.loads(json.dumps(self.demo))
        bad["tracks"][0].pop("start_at")
        self.assertTrue(any("start_at" in error for error in validate_input(bad)))

        bad = json.loads(json.dumps(self.demo))
        bad["contacts"][0]["exposure_start"] = None
        self.assertTrue(any("exposure_start" in error for error in validate_input(bad)))

    def test_wrong_types_are_rejected(self):
        bad = json.loads(json.dumps(self.demo))
        bad["persons"][0]["age"] = "56"
        self.assertTrue(any("age" in error for error in validate_input(bad)))

        bad = json.loads(json.dumps(self.demo))
        bad["tracks"][0]["companions"] = "P2026002"
        self.assertTrue(any("companions" in error for error in validate_input(bad)))

        bad = json.loads(json.dumps(self.demo))
        bad["cases"][0]["onset_at"] = "not-a-datetime"
        self.assertTrue(any("onset_at" in error for error in validate_input(bad)))

        bad = json.loads(json.dumps(self.demo))
        bad["cases"][0]["case_no"] = ""
        self.assertTrue(any("case_no" in error for error in validate_input(bad)))

    def test_window_order_and_unknown_fields(self):
        bad = json.loads(json.dumps(self.demo))
        bad["analysis_window"]["start_at"] = "2026-12-28T00:00:00+08:00"
        self.assertTrue(any("不能晚于" in error for error in validate_input(bad)))

        bad = json.loads(json.dumps(self.demo))
        bad["unexpected_field"] = 1
        self.assertTrue(any("模板之外字段" in error for error in validate_input(bad)))

        bad = json.loads(json.dumps(self.demo))
        bad["venues"][0]["name"] = "not-in-template"
        self.assertTrue(any("模板之外字段" in error for error in validate_input(bad)))

    def test_schema_version_is_checked(self):
        bad = json.loads(json.dumps(self.demo))
        bad["schema_version"] = "agent-input-v9"
        self.assertTrue(any("schema_version" in error for error in validate_input(bad)))

    def test_load_input_and_invalid_json(self):
        path = ROOT / ("tmp-test-" + uuid.uuid4().hex + ".json")
        try:
            path.write_text(json.dumps(self.minimal, ensure_ascii=False), encoding="utf-8")
            loaded = load_input(path)
            self.assertEqual(loaded["task_no"], "T-MIN-1")

            path.write_text("{bad json", encoding="utf-8")
            with self.assertRaises(InputValidationError):
                load_input(path)
        finally:
            path.unlink(missing_ok=True)
