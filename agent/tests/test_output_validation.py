import copy
import json
from pathlib import Path
import unittest

from mini_agent.errors import OutputParseError, OutputValidationError
from mini_agent.output_layer import parse_model_json, validate_output

ROOT = Path(__file__).resolve().parents[1]


class OutputValidationTests(unittest.TestCase):
    def setUp(self):
        self.input = json.loads((ROOT / "examples" / "demo_input.json").read_text(encoding="utf-8"))
        self.output = json.loads((ROOT / "examples" / "mock_model_response.json").read_text(encoding="utf-8"))

    def test_valid_mock_output_passes(self):
        validate_output(self.output, expected_task_no=self.input["task_no"], input_bundle=self.input)

    def test_parser_accepts_code_fence(self):
        raw = "```json\n" + json.dumps(self.output, ensure_ascii=False) + "\n```"
        self.assertEqual(parse_model_json(raw)["schema_version"], "agent-output-v0.1")

    def test_parser_rejects_non_object_or_empty(self):
        with self.assertRaises(OutputParseError):
            parse_model_json("[]")
        with self.assertRaises(OutputParseError):
            parse_model_json("not json")
        with self.assertRaises(OutputParseError):
            parse_model_json("   ")

    def test_candidate_status_and_enum_are_checked(self):
        bad = copy.deepcopy(self.output)
        bad["candidate_links"][0]["status"] = "CONFIRMED"
        with self.assertRaises(OutputValidationError):
            validate_output(bad)

        bad = copy.deepcopy(self.output)
        bad["candidate_links"][0]["relation_type"] = "WEIRD"
        with self.assertRaises(OutputValidationError):
            validate_output(bad)

        bad = copy.deepcopy(self.output)
        bad["candidate_links"][0]["risk_level"] = "LOW"
        with self.assertRaises(OutputValidationError):
            validate_output(bad)

    def test_pending_main_chain_fields_are_null_and_pending(self):
        for field in ("link_no", "exposure_event_no", "source_candidate_no", "expert_approved_by"):
            bad = copy.deepcopy(self.output)
            bad["confirmed_links"][0][field] = "should-be-null"
            with self.assertRaises(OutputValidationError):
                validate_output(bad)

        bad = copy.deepcopy(self.output)
        bad["confirmed_links"][0]["status"] = "ACTIVE"
        with self.assertRaises(OutputValidationError):
            validate_output(bad)

    def test_missing_or_unknown_fields_are_rejected(self):
        missing = copy.deepcopy(self.output)
        missing["candidate_links"][0].pop("model_reason")
        with self.assertRaises(OutputValidationError):
            validate_output(missing)

        extra = copy.deepcopy(self.output)
        extra["candidate_links"][0]["debug_note"] = "extra"
        with self.assertRaises(OutputValidationError):
            validate_output(extra)

    def test_evidence_fields_must_be_arrays(self):
        bad = copy.deepcopy(self.output)
        bad["candidate_links"][0]["evidence_refs"] = "TRK-0001"
        with self.assertRaises(OutputValidationError):
            validate_output(bad)

        bad = copy.deepcopy(self.output)
        bad["candidate_links"][0]["rule_hits"] = None
        with self.assertRaises(OutputValidationError):
            validate_output(bad)

    def test_task_no_and_references_are_checked(self):
        bad = copy.deepcopy(self.output)
        bad["task_no"] = "T-OTHER"
        with self.assertRaises(OutputValidationError):
            validate_output(bad, expected_task_no=self.input["task_no"], input_bundle=self.input)

        bad = copy.deepcopy(self.output)
        bad["candidate_links"][0]["target_case_no"] = "C-NOT-IN-INPUT"
        with self.assertRaises(OutputValidationError):
            validate_output(bad, input_bundle=self.input)

        bad = copy.deepcopy(self.output)
        bad["candidate_links"][0]["venue_code"] = "V-NOT-IN-INPUT"
        with self.assertRaises(OutputValidationError):
            validate_output(bad, input_bundle=self.input)

        bad = copy.deepcopy(self.output)
        bad["candidate_links"][0]["source_case_no"] = "C2026002"
        bad["candidate_links"][0]["target_case_no"] = "C2026002"
        with self.assertRaises(OutputValidationError):
            validate_output(bad, input_bundle=self.input)

    def test_generation_must_be_positive_integer(self):
        bad = copy.deepcopy(self.output)
        bad["confirmed_links"][0]["generation"] = 0
        with self.assertRaises(OutputValidationError):
            validate_output(bad)
