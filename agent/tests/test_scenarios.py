"""用多份不同情况的模拟输入文件测试模块4预处理。

文件在 examples/scenarios/；期望见本文件和同目录 README.md。
"""

import json
from pathlib import Path
import unittest

from validation import ValidationException, preprocess_input

ROOT = Path(__file__).resolve().parents[1]
SCENARIO_DIR = ROOT / "examples" / "scenarios"

# 文件 -> (期望完整度, 期望删除的重复条数)
VALID_SCENARIOS = {
    "01_valid_complete.json": (100.0, None),
    "02_valid_with_duplicates.json": (100.0, {"persons": 1, "cases": 1, "tracks": 1}),
    "03_valid_optional_missing.json": (77.14, None),
    "03b_valid_missing_persons_params.json": (94.28, None),
}

# 文件 -> 异常信息或 details 中必须出现的片段
INVALID_SCENARIOS = {
    "04_bad_missing_cases.json": "缺少必须资料：cases",
    "05_bad_missing_venues.json": "缺少必须资料：venues",
    "06_bad_missing_tracks.json": "缺少必须资料：tracks",
    "07_bad_empty_cases.json": "缺少必须资料：cases",
    "08_bad_missing_required_field.json": "case_type",
    "09_bad_age_type.json": "age",
    "10_bad_datetime_format.json": "date-time",
    "11_bad_track_time_order.json": "start_at 晚于 end_at",
    "12_bad_contact_time_order.json": "exposure_start 晚于 exposure_end",
    "13_bad_venue_reference.json": "venue_code 找不到对应场所",
    "14_bad_case_reference.json": "case_no 找不到对应病例",
    "15_bad_person_reference.json": "person_code 找不到对应人员",
    "16_bad_time_window.json": "analysis_window.start_at 不能晚于 end_at",
    "17_bad_unknown_field.json": "unexpected_field",
    "18_bad_schema_version.json": "agent-input-v0.2",
    "19_low_completeness_sparse_fields.json": "数据完整度不足",
    "20_low_completeness_minimal.json": "数据完整度不足",
    "22_empty_object.json": "缺少必须资料：cases、venues、tracks",
}


def _load(name):
    return json.loads((SCENARIO_DIR / name).read_text(encoding="utf-8"))


class ScenarioInputTests(unittest.TestCase):
    def test_manifest_covers_all_scenario_files(self):
        manifest = json.loads((SCENARIO_DIR / "manifest.json").read_text(encoding="utf-8"))
        listed = {item["file"] for item in manifest}
        actual = {path.name for path in SCENARIO_DIR.glob("*.json") if path.name != "manifest.json"}
        self.assertEqual(listed, actual)
        self.assertEqual(len(actual), 23)

    def test_valid_files_pass_preprocessing(self):
        for name, (expected_score, removed_expected) in VALID_SCENARIOS.items():
            with self.subTest(file=name):
                prepared = preprocess_input(_load(name))
                self.assertEqual(prepared["completenessScore"], expected_score)
                self.assertTrue(prepared["completenessReport"]["passed"])
                if removed_expected:
                    for key, count in removed_expected.items():
                        self.assertEqual(prepared["removedDuplicates"][key], count)

    def test_optional_missing_scenario_reports_which_arrays_are_missing(self):
        prepared = preprocess_input(_load("03_valid_optional_missing.json"))
        self.assertEqual(
            set(prepared["completenessReport"]["missingDatasets"]),
            {"persons", "contacts", "lab_results", "epi_records"},
        )
        for name in ("persons", "contacts", "lab_results", "epi_records", "rule_params"):
            self.assertEqual(prepared["data"][name], [])

    def test_invalid_files_raise_validation_exception_with_expected_detail(self):
        for name, expected_fragment in INVALID_SCENARIOS.items():
            with self.subTest(file=name):
                with self.assertRaises(ValidationException) as context:
                    preprocess_input(_load(name))
                exc = context.exception
                self.assertEqual(exc.business_code, "VALID-4001")
                details_text = " ".join(str(item) for item in (exc.details or []))
                self.assertIn(expected_fragment, exc.message + " " + details_text)

    def test_invalid_json_is_rejected_before_preprocess(self):
        text = (SCENARIO_DIR / "21_invalid_json.json").read_text(encoding="utf-8")
        with self.assertRaises(json.JSONDecodeError):
            json.loads(text)

    def test_duplicate_scenario_after_cleaning_matches_demo_data(self):
        from validation import clean_input_data

        base = _load("01_valid_complete.json")
        duplicated = _load("02_valid_with_duplicates.json")
        cleaned, removed = clean_input_data(duplicated)
        for name in ("persons", "cases", "venues", "tracks", "contacts", "lab_results",
                     "epi_records", "rule_params"):
            self.assertEqual(cleaned[name], base[name], name)
        self.assertEqual(removed["persons"], 1)
        self.assertEqual(removed["cases"], 1)
        self.assertEqual(removed["tracks"], 1)

    def test_low_score_scenario_matches_contract(self):
        with self.assertRaises(ValidationException) as context:
            preprocess_input(_load("20_low_completeness_minimal.json"))
        report = context.exception.details
        self.assertEqual(report["completenessScore"], 33.3)
        self.assertFalse(report["passed"])
        self.assertEqual(report["threshold"], 70.0)
