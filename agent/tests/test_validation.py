import copy
import json
from pathlib import Path
import unittest

from validation import ValidationException, preprocess_input, score_completeness

ROOT = Path(__file__).resolve().parents[1]


class ValidationTests(unittest.TestCase):
    def setUp(self):
        self.raw = json.loads(
            (ROOT / "examples" / "demo_input.json").read_text(encoding="utf-8")
        )

    def test_demo_preprocess_passes_with_complete_score(self):
        prepared = preprocess_input(self.raw)
        self.assertEqual(prepared["completenessScore"], 100.0)
        self.assertTrue(prepared["completenessReport"]["passed"])
        self.assertEqual(prepared["removedDuplicates"]["cases"], 0)
        self.assertEqual(prepared["data"]["task_no"], "T202612270001")

    def test_missing_required_dataset_throws(self):
        for name in ("cases", "venues", "tracks"):
            bad = copy.deepcopy(self.raw)
            bad.pop(name)
            with self.assertRaises(ValidationException) as context:
                preprocess_input(bad)
            self.assertEqual(context.exception.business_code, "VALID-4001")
            self.assertIn("缺少必须资料", context.exception.message)

    def test_cleaner_removes_duplicates_and_trims(self):
        bad = copy.deepcopy(self.raw)
        duplicate = copy.deepcopy(bad["persons"][0])
        duplicate["sex"] = "  M  "
        bad["persons"].append(duplicate)
        bad["persons"][0]["occupation"] = "  退休  "
        prepared = preprocess_input(bad)
        self.assertEqual(prepared["removedDuplicates"]["persons"], 1)
        self.assertEqual(prepared["data"]["persons"][0]["occupation"], "退休")

    def test_time_inversion_throws(self):
        bad = copy.deepcopy(self.raw)
        bad["tracks"][0]["start_at"] = "2026-12-06T00:00:00+08:00"
        with self.assertRaises(ValidationException) as context:
            preprocess_input(bad)
        self.assertEqual(context.exception.business_code, "VALID-4001")
        self.assertTrue(any("晚于" in detail for detail in context.exception.details))

    def test_missing_reference_throws(self):
        bad = copy.deepcopy(self.raw)
        bad["tracks"][0]["venue_code"] = "V-NOT-EXIST"
        with self.assertRaises(ValidationException) as context:
            preprocess_input(bad)
        self.assertTrue(any("找不到对应场所" in detail for detail in context.exception.details))

    def test_required_field_invalid_throws(self):
        bad = copy.deepcopy(self.raw)
        bad["cases"][0]["case_no"] = ""
        with self.assertRaises(ValidationException) as context:
            preprocess_input(bad)
        self.assertEqual(context.exception.business_code, "VALID-4001")

    def test_completeness_score_drops_when_optional_data_missing(self):
        sparse = copy.deepcopy(self.raw)
        for name in ("persons", "contacts", "lab_results", "epi_records", "rule_params"):
            sparse[name] = []
        report = score_completeness(sparse)
        self.assertLess(report["completenessScore"], 100.0)
        self.assertIn("contacts", report["missingDatasets"])
        self.assertIn("lab_results", report["missingDatasets"])
