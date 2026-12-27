import unittest
from pathlib import Path

from input_data import load_input
from tools import build_tools

ROOT = Path(__file__).resolve().parents[1]


class ToolTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.input_data = load_input(ROOT / "examples" / "demo_input.json")
        cls.tools = build_tools(cls.input_data)

    def test_query_cases_by_keyword(self):
        self.assertEqual(self.tools["query_cases"]("C2026001")[0]["case_no"], "C2026001")
        self.assertGreaterEqual(len(self.tools["query_cases"]("CONFIRMED")), 2)
        self.assertEqual(len(self.tools["query_cases"]()), 2)

    def test_query_tracks_by_person_and_venue(self):
        tracks = self.tools["query_tracks"](venue_code="V001")
        self.assertEqual(len(tracks), 2)
        one_person = self.tools["query_tracks"](person_code="P2026001")
        self.assertEqual(one_person[0]["track_no"], "TRK-0001")

    def test_find_cooccurrence_returns_overlap(self):
        result = self.tools["find_cooccurrence"]("V001")
        self.assertEqual(len(result["tracks"]), 2)
        self.assertEqual(len(result["overlaps"]), 1)
        overlap = result["overlaps"][0]
        self.assertEqual({overlap["person_a"], overlap["person_b"]}, {"P2026001", "P2026002"})
        self.assertEqual({overlap["track_a"], overlap["track_b"]}, {"TRK-0001", "TRK-0002"})

    def test_record_tools_filter(self):
        self.assertEqual(len(self.tools["query_contacts"]("C2026001")), 1)
        self.assertEqual(len(self.tools["query_epi_records"]("C2026001")), 1)
        self.assertEqual(len(self.tools["query_lab_results"]("P2026001")), 1)

    def test_find_cooccurrence_needs_venue(self):
        with self.assertRaises(ValueError):
            self.tools["find_cooccurrence"]("")
