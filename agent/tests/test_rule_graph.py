import copy
import json
from pathlib import Path
import unittest

from input.load import load_input
from tools.rule_graph import (
    TOOL_IDS,
    TOOL_MESSAGES,
    build_rule_graph_tools,
)
from tools.rule_graph.rule_calculator import RuleCalculator
from tools.rule_graph.spatiotemporal_graph import SpatiotemporalGraph
from tools.tool_exception import ToolException

ROOT = Path(__file__).resolve().parents[1]
EXPOSURE_START = "2026-12-05T14:00:00+08:00"
EXPOSURE_END = "2026-12-05T16:00:00+08:00"


class RuleGraphRegistrationTests(unittest.TestCase):
    def setUp(self):
        self.input_data = load_input(ROOT / "examples" / "demo_input.json")
        self.templates = {
            template.tool_id: template
            for template in build_rule_graph_tools(self.input_data, trace_id="test-trace")
        }
        self.tools = {
            tool_id: template.implementation
            for tool_id, template in self.templates.items()
        }

    def test_exact_tool_ids_messages_and_read_only_flag(self):
        self.assertEqual(tuple(self.templates), TOOL_IDS)
        self.assertEqual(
            TOOL_IDS,
            ("query_cases", "query_tracks", "check_rules", "query_overlap"),
        )
        for tool_id, template in self.templates.items():
            self.assertEqual(template.tool_id, tool_id)
            self.assertEqual(template.tool_message, TOOL_MESSAGES[tool_id])
            self.assertTrue(template.tool_message)
            self.assertTrue(template.read_only)
        self.assertEqual(self.templates["query_overlap"].parameters["required"],
                         ["placeId", "startTime", "endTime"])
        self.assertEqual(self.templates["check_rules"].parameters["required"],
                         ["diseaseCode", "exposureStart", "exposureEnd"])

    def test_query_cases_by_place_and_time_returns_linked_case_fields(self):
        result = self.tools["query_cases"](
            placeId="V001", startTime=EXPOSURE_START, endTime=EXPOSURE_END
        )
        self.assertEqual([case["case_no"] for case in result["cases"]],
                         ["C2026001", "C2026002"])
        self.assertEqual([case["person_code"] for case in result["cases"]],
                         ["P2026001", "P2026002"])
        self.assertEqual(result["cases"][0]["case_type"], "CONFIRMED")
        self.assertEqual(result["cases"][1]["onset_at"], "2026-12-06T09:00:00+08:00")

    def test_query_cases_without_place_filters_by_onset(self):
        result = self.tools["query_cases"](
            startTime="2026-12-05T00:00:00+08:00",
            endTime="2026-12-05T23:59:59+08:00",
        )
        self.assertEqual([case["case_no"] for case in result["cases"]], ["C2026001"])

    def test_query_tracks_by_person_place_and_time(self):
        result = self.tools["query_tracks"](
            personCode="P2026002",
            placeId="V001",
            startTime="2026-12-05T15:00:00+08:00",
            endTime="2026-12-05T16:00:00+08:00",
        )
        self.assertEqual(len(result["tracks"]), 1)
        track = result["tracks"][0]
        self.assertEqual(track["track_no"], "TRK-0002")
        self.assertEqual(track["person_code"], "P2026002")
        self.assertEqual(track["venue_code"], "V001")

    def test_query_tracks_all_options_empty_returns_all_tracks(self):
        result = self.tools["query_tracks"]()
        self.assertEqual([item["track_no"] for item in result["tracks"]],
                         ["TRK-0001", "TRK-0002"])

    def test_query_overlap_returns_fields_that_match_output_contract(self):
        result = self.tools["query_overlap"](
            placeId="V001", startTime=EXPOSURE_START, endTime=EXPOSURE_END
        )
        self.assertEqual(len(result["overlaps"]), 1)
        overlap = result["overlaps"][0]
        self.assertEqual(overlap["person_codes"], ["P2026001", "P2026002"])
        self.assertEqual(overlap["source_case_no"], "C2026001")
        self.assertEqual(overlap["target_case_no"], "C2026002")
        self.assertEqual(overlap["venue_code"], "V001")
        self.assertEqual(overlap["exposure_start"], "2026-12-05T14:30:00+08:00")
        self.assertEqual(overlap["exposure_end"], "2026-12-05T16:00:00+08:00")
        self.assertEqual(overlap["evidence_refs"], ["TRK-0001", "TRK-0002"])
        self.assertEqual(overlap["duration_minutes"], 90)

    def test_query_overlap_person_filter_and_no_result(self):
        result = self.tools["query_overlap"](
            placeId="V001", startTime=EXPOSURE_START, endTime=EXPOSURE_END,
            personCodes=["P2026001"],
        )
        self.assertEqual(result, {"overlaps": []})
        result = self.tools["query_overlap"](
            placeId="V001",
            startTime="2026-12-05T18:00:00+08:00",
            endTime="2026-12-05T19:00:00+08:00",
        )
        self.assertEqual(result, {"overlaps": []})

    def test_no_data_is_empty_list_not_exception(self):
        self.assertEqual(self.tools["query_cases"](placeId="V-NOT-EXIST"), {"cases": []})
        self.assertEqual(self.tools["query_tracks"](personCode="P-NOT-EXIST"), {"tracks": []})
        self.assertEqual(self.tools["query_overlap"](
            placeId="V-NOT-EXIST", startTime=EXPOSURE_START, endTime=EXPOSURE_END
        ), {"overlaps": []})

    def test_check_rules_returns_hard_scores_on_demo(self):
        result = self.tools["check_rules"](
            diseaseCode="COVID-19",
            exposureStart=EXPOSURE_START,
            exposureEnd=EXPOSURE_END,
            onsetTime="2026-12-05T08:00:00+08:00",
            venueType="RESTAURANT",
            maskStatus="NO",
            durationMinutes=90,
        )
        self.assertEqual(result["riskScore"], 80.0)
        self.assertEqual(result["riskLevel"], "HIGH")
        self.assertEqual(set(result["matchedRules"]), {
            "EXPOSURE_IN_INFECTIOUS_PERIOD",
            "HIGH_RISK_VENUE",
            "NO_MASK",
            "EXPOSURE_DURATION_THRESHOLD_MET",
        })

    def test_check_rules_matches_incubation_window(self):
        result = self.tools["check_rules"](
            diseaseCode="COVID-19",
            exposureStart=EXPOSURE_START,
            exposureEnd=EXPOSURE_END,
            onsetTime="2026-12-10T14:00:00+08:00",
        )
        self.assertIn("INCUBATION_WINDOW_MATCH", result["matchedRules"])
        self.assertEqual(result["riskScore"], 30.0)
        self.assertEqual(result["riskLevel"], "UNKNOWN")

    def test_check_rules_no_optional_info_returns_unknown_fallback_values(self):
        result = self.tools["check_rules"](
            diseaseCode="COVID-19",
            exposureStart=EXPOSURE_START,
            exposureEnd=EXPOSURE_END,
        )
        self.assertEqual(result, {"matchedRules": [], "riskScore": 0.0, "riskLevel": "UNKNOWN"})

    def test_rule_params_override_incubation_days(self):
        data = copy.deepcopy(self.input_data)
        data["rule_params"][0]["param_value"] = "5-6"
        result = RuleCalculator(data).check_rules(
            diseaseCode="COVID-19",
            exposureStart=EXPOSURE_START,
            exposureEnd=EXPOSURE_END,
            onsetTime="2026-12-06T09:00:00+08:00",
        )
        self.assertNotIn("INCUBATION_WINDOW_MATCH", result["matchedRules"])

    def test_invalid_parameters_raise_tool_4001(self):
        cases = [
            (self.tools["query_cases"], {"startTime": "not-a-time"}),
            (self.tools["query_tracks"], {"startTime": EXPOSURE_END, "endTime": EXPOSURE_START}),
            (self.tools["check_rules"], {"diseaseCode": "COVID-19",
                                          "exposureStart": EXPOSURE_START,
                                          "exposureEnd": EXPOSURE_END,
                                          "durationMinutes": -1}),
            (self.tools["query_overlap"], {"placeId": "V001"}),
        ]
        for implementation, params in cases:
            with self.subTest(params=params):
                with self.assertRaises(ToolException) as context:
                    implementation(**params)
                self.assertEqual(context.exception.business_code, "TOOL-4001")

    def test_unknown_parameter_rejected(self):
        with self.assertRaises(ToolException) as context:
            self.tools["query_cases"](unknownParam=1)
        self.assertEqual(context.exception.business_code, "TOOL-4001")

    def test_authorizer_failure_and_denial_map_to_tool_codes(self):
        denied = {
            item.tool_id: item.implementation
            for item in build_rule_graph_tools(
                self.input_data, trace_id="denied",
                authorizer=lambda tool_id, params: False,
            )
        }
        with self.assertRaises(ToolException) as context:
            denied["query_cases"]()
        self.assertEqual(context.exception.business_code, "TOOL-4031")
        self.assertEqual(context.exception.trace_id, "denied")

        def broken_auth(tool_id, params):
            raise RuntimeError("auth backend down")

        failed = {
            item.tool_id: item.implementation
            for item in build_rule_graph_tools(
                self.input_data, trace_id="broken-auth", authorizer=broken_auth
            )
        }
        with self.assertRaises(ToolException) as context:
            failed["query_tracks"]()
        self.assertEqual(context.exception.business_code, "TOOL-4011")
        self.assertEqual(context.exception.trace_id, "broken-auth")

    def test_person_graph_multi_hop_path(self):
        data = copy.deepcopy(self.input_data)
        second_hop = copy.deepcopy(data["tracks"][1])
        second_hop.update({
            "track_no": "TRK-0003",
            "venue_code": "V002",
            "start_at": "2026-12-05T17:00:00+08:00",
            "end_at": "2026-12-05T18:00:00+08:00",
        })
        third_person = copy.deepcopy(data["tracks"][1])
        third_person.update({
            "track_no": "TRK-0004",
            "person_code": "P2026003",
            "venue_code": "V002",
            "start_at": "2026-12-05T17:30:00+08:00",
            "end_at": "2026-12-05T18:00:00+08:00",
        })
        data["tracks"].extend([second_hop, third_person])
        graph = SpatiotemporalGraph(data)
        paths = graph.find_person_paths("P2026001", "P2026003", max_hops=2)
        self.assertIn({"person_codes": ["P2026001", "P2026002", "P2026003"], "hops": 2}, paths)


if __name__ == "__main__":
    unittest.main()
