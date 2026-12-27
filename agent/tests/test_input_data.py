import copy
import json
from pathlib import Path
import unittest
import uuid

from input.load import load_input, validate_input_data

ROOT = Path(__file__).resolve().parents[1]


class InputDataTests(unittest.TestCase):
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
        self.assertEqual(validate_input_data(self.demo), [])

    def test_blank_template_does_not_pass(self):
        template = json.loads((ROOT / "templates" / "agent-input.template.json").read_text(encoding="utf-8"))
        self.assertTrue(validate_input_data(template))

    def test_optional_fields_are_not_required(self):
        self.assertEqual(validate_input_data(self.minimal), [])

    def test_required_fields_are_checked(self):
        bad = copy.deepcopy(self.demo)
        bad.pop("cases")
        self.assertTrue(validate_input_data(bad))

        bad = copy.deepcopy(self.demo)
        bad["cases"][0].pop("case_no")
        self.assertTrue(validate_input_data(bad))

        bad = copy.deepcopy(self.demo)
        bad["tracks"][0].pop("start_at")
        self.assertTrue(validate_input_data(bad))

    def test_types_are_checked(self):
        bad = copy.deepcopy(self.demo)
        bad["persons"][0]["age"] = "56"
        self.assertTrue(validate_input_data(bad))

        bad = copy.deepcopy(self.demo)
        bad["tracks"][0]["companions"] = "P2026002"
        self.assertTrue(validate_input_data(bad))

        bad = copy.deepcopy(self.demo)
        bad["cases"][0]["onset_at"] = "not-a-date"
        self.assertTrue(validate_input_data(bad))

    def test_unknown_field_and_bad_window_are_rejected(self):
        bad = copy.deepcopy(self.demo)
        bad["unexpected_field"] = 1
        self.assertTrue(validate_input_data(bad))

        bad = copy.deepcopy(self.demo)
        bad["analysis_window"]["start_at"] = "2026-12-28T00:00:00+08:00"
        self.assertTrue(any("不能晚于" in error for error in validate_input_data(bad)))

    def test_load_input_fills_missing_optional_arrays(self):
        path = ROOT / ("test-input-" + uuid.uuid4().hex + ".json")
        try:
            path.write_text(json.dumps(self.minimal), encoding="utf-8")
            loaded = load_input(path)
            self.assertEqual(loaded["venues"], [])
            self.assertEqual(loaded["tracks"], [])
            self.assertEqual(loaded["rule_params"], [])
        finally:
            path.unlink(missing_ok=True)

    def test_load_input_bad_json_gives_clear_error(self):
        path = ROOT / ("test-input-" + uuid.uuid4().hex + ".json")
        try:
            path.write_text("{bad", encoding="utf-8")
            with self.assertRaises(ValueError):
                load_input(path)
        finally:
            path.unlink(missing_ok=True)
