import copy
import json
from pathlib import Path
import unittest

from input.load import load_input
from tools.chain_confidence import (
    CANDIDATE_THRESHOLD,
    CONFIRMED_THRESHOLD,
    evaluate_chain_confidence,
    request_human_review,
)

ROOT = Path(__file__).resolve().parents[1]


class ChainConfidenceTests(unittest.TestCase):
    def setUp(self):
        self.input_data = load_input(ROOT / "examples" / "demo_input.json")
        self.result = json.loads(
            (ROOT / "examples" / "mock_final_response.json").read_text(encoding="utf-8")
        )["result"]

    def test_demo_candidate_and_confirmed_get_separate_full_scores(self):
        report = evaluate_chain_confidence(self.result, self.input_data)
        self.assertTrue(report["passed"])
        self.assertEqual(report["candidate_score"], 100.0)
        self.assertEqual(report["confirmed_score"], 100.0)
        self.assertEqual(report["candidate_threshold"], CANDIDATE_THRESHOLD)
        self.assertEqual(report["confirmed_threshold"], CONFIRMED_THRESHOLD)
        self.assertEqual(len(report["candidate_scores"]), 1)
        self.assertEqual(len(report["confirmed_scores"]), 1)
        self.assertFalse(report["need_optimization"])

    def test_low_candidate_score_marks_overall_failed(self):
        bad = copy.deepcopy(self.result)
        cand = bad["candidate_links"][0]
        cand["venue_code"] = None
        cand["exposure_start"] = None
        cand["exposure_end"] = None
        cand["evidence_refs"] = []
        report = evaluate_chain_confidence(bad, self.input_data)
        self.assertLess(report["candidate_score"], CANDIDATE_THRESHOLD)
        self.assertFalse(report["passed"])
        self.assertTrue(report["need_optimization"])
        self.assertTrue(report["issues"])

    def test_traceability_costs_points_when_evidence_is_fabricated(self):
        bad = copy.deepcopy(self.result)
        bad["candidate_links"][0]["evidence_refs"] = ["NOT-IN-INPUT-999"]
        report = evaluate_chain_confidence(bad, self.input_data)
        candidate = report["candidate_scores"][0]
        self.assertEqual(candidate["criteria"]["evidence_traceable"], 0)
        self.assertEqual(candidate["score"], 80)
        # 失去可追溯证据分后低于 85 阈值，单条不通过。
        self.assertFalse(candidate["passed"])
        self.assertTrue(any("引用无法回到输入" in issue for issue in candidate["issues"]))

    def test_main_chain_needs_candidate_support_and_safe_pending_fields(self):
        bad = copy.deepcopy(self.result)
        bad["candidate_links"] = []
        report = evaluate_chain_confidence(bad, self.input_data)
        main_detail = report["confirmed_scores"][0]
        self.assertEqual(main_detail["criteria"]["candidate_support"], 0)
        self.assertEqual(main_detail["score"], 80)
        self.assertFalse(report["confirmed_passed"])
        self.assertFalse(report["passed"])

        bad = copy.deepcopy(self.result)
        bad["confirmed_links"][0]["link_no"] = "not-null"
        report = evaluate_chain_confidence(bad, self.input_data)
        self.assertLess(report["confirmed_score"], CONFIRMED_THRESHOLD)
        self.assertFalse(report["confirmed_passed"])

    def test_empty_chain_lists_are_allowed(self):
        report = evaluate_chain_confidence(
            {"candidate_links": [], "confirmed_links": []}, self.input_data
        )
        self.assertTrue(report["passed"])
        self.assertEqual(report["candidate_score"], 100.0)
        self.assertEqual(report["confirmed_score"], 100.0)

    def test_human_review_fallback_report(self):
        report = request_human_review(
            {"candidate_score": 40, "confirmed_score": 60}, 3
        )
        self.assertTrue(report["requires_human_review"])
        self.assertEqual(report["attempts"], 3)
        self.assertEqual(report["candidate_score"], 40)
