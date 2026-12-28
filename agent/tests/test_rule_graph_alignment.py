"""检查模块6工具返回字段能否直接填入候选链/主链并过输出校验。"""

from pathlib import Path
import unittest

from input.load import load_input
from output.result import validate_final_result
from tools.chain_confidence import evaluate_chain_confidence
from tools.rule_graph import build_rule_graph_tools

ROOT = Path(__file__).resolve().parents[1]


class RuleGraphFieldAlignmentTests(unittest.TestCase):
    def setUp(self):
        self.input_data = load_input(ROOT / "examples" / "demo_input.json")
        self.tools = {
            template.tool_id: template.implementation
            for template in build_rule_graph_tools(self.input_data, trace_id="alignment")
        }
        self.overlap = self.tools["query_overlap"](
            placeId="V001",
            startTime="2026-12-05T14:00:00+08:00",
            endTime="2026-12-05T16:00:00+08:00",
        )["overlaps"][0]
        self.rules = self.tools["check_rules"](
            diseaseCode="COVID-19",
            exposureStart=self.overlap["exposure_start"],
            exposureEnd=self.overlap["exposure_end"],
            onsetTime="2026-12-05T08:00:00+08:00",
            venueType="RESTAURANT",
            maskStatus="NO",
            durationMinutes=90,
        )

    def _candidate(self):
        return {
            "candidate_no": "CAND-TOOL-ALIGN-0001",
            "source_case_no": self.overlap["source_case_no"],
            "target_case_no": self.overlap["target_case_no"],
            "relation_type": "COMMON_EXPOSURE",
            "risk_level": self.rules["riskLevel"],
            "exposure_start": self.overlap["exposure_start"],
            "exposure_end": self.overlap["exposure_end"],
            "venue_code": self.overlap["venue_code"],
            "evidence_refs": self.overlap["evidence_refs"],
            "rule_hits": self.rules["matchedRules"],
            "counter_evidence": [],
            "model_reason": "重叠轨迹和规则评分支持共同暴露",
            "status": "PENDING_REVIEW",
        }

    def _confirmed(self, candidate):
        return {
            "link_no": None,
            "source_case_no": candidate["source_case_no"],
            "target_case_no": candidate["target_case_no"],
            "relation_type": "COMMON_EXPOSURE",
            "generation": 1,
            "exposure_start": candidate["exposure_start"],
            "exposure_end": candidate["exposure_end"],
            "venue_code": candidate["venue_code"],
            "exposure_event_no": None,
            "final_risk_level": self.rules["riskLevel"],
            "evidence_summary": "重叠轨迹 " + "、".join(candidate["evidence_refs"]),
            "source_candidate_no": None,
            "expert_approved_by": None,
            "status": "PENDING_REVIEW",
        }

    def test_overlap_and_rule_outputs_can_fill_candidate_and_confirmed_fields(self):
        candidate = self._candidate()
        confirmed = self._confirmed(candidate)
        result = {
            "schema_version": "agent-output-v0.1",
            "task_no": self.input_data["task_no"],
            "candidate_links": [candidate],
            "confirmed_links": [confirmed],
        }
        validate_final_result(result, self.input_data)

        confidence = evaluate_chain_confidence(result, self.input_data)
        self.assertEqual(confidence["candidate_score"], 100)
        self.assertEqual(confidence["confirmed_score"], 100)
        self.assertTrue(confidence["passed"])

    def test_rule_level_maps_to_candidate_and_main_with_name_difference_documented(self):
        candidate = self._candidate()
        confirmed = self._confirmed(candidate)
        self.assertEqual(candidate["risk_level"], "HIGH")
        self.assertEqual(confirmed["final_risk_level"], "HIGH")
        self.assertEqual(candidate["rule_hits"], self.rules["matchedRules"])
        # riskScore 没有对应输出字段，不应硬塞进候选链/主链。
        self.assertNotIn("riskScore", candidate)
        self.assertNotIn("risk_score", candidate)
        self.assertNotIn("riskScore", confirmed)

    def test_required_overlap_fields_exist_with_exact_output_names(self):
        for field in ("source_case_no", "target_case_no", "venue_code",
                      "exposure_start", "exposure_end", "evidence_refs"):
            self.assertIn(field, self.overlap)
        # 主链没有 evidence_refs，需要模型转写成 evidence_summary。
        self.assertNotIn("evidence_refs", self._confirmed(self._candidate()))
