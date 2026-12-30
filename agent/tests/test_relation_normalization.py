import unittest

from output.result import normalize_link_semantics


class RelationNormalizationTests(unittest.TestCase):
    def setUp(self):
        self.input_data = {
            "cases": [
                {"case_no": "C20260401"},
                {"case_no": "C20260402"},
                {"case_no": "C20260403"},
                {"case_no": "C20260404"},
            ],
            "tracks": [
                {"person_code": "P20260401", "person_role": "CASE"},
                {"person_code": "P20260402", "person_role": "CASE"},
                {"person_code": "P20260403", "person_role": "CASE"},
                {"person_code": "P20260404", "person_role": "CASE"},
            ],
            "venues": [
                {"venue_code": "V1", "venue_type": "SCHOOL"},
                {"venue_code": "V2", "venue_type": "RESIDENCE"},
            ],
            "contacts": [
                {
                    "case_no": "C20260401",
                    "person_code": "P20260402",
                    "venue_code": "V1",
                    "contact_mode": "合唱排练同处一室",
                    "exposure_start": "2026-12-08T15:45:00+08:00",
                    "exposure_end": "2026-12-08T17:30:00+08:00",
                },
                {
                    "case_no": "C20260403",
                    "person_code": "P20260404",
                    "venue_code": "V2",
                    "contact_mode": "共同居住",
                    "exposure_start": "2026-12-15T10:00:00+08:00",
                    "exposure_end": "2026-12-15T20:00:00+08:00",
                },
            ],
        }

    def test_shared_group_activity_becomes_common_exposure_with_contact_window(self):
        result = {
            "candidate_links": [{
                "source_case_no": "C20260401",
                "target_case_no": "C20260402",
                "venue_code": "V1",
                "relation_type": "PERSON_TO_PERSON",
                "exposure_start": "2026-12-08T15:30:00+08:00",
                "exposure_end": "2026-12-09T10:00:00+08:00",
            }],
            "confirmed_links": [],
        }

        normalize_link_semantics(result, self.input_data)

        link = result["candidate_links"][0]
        self.assertEqual(link["relation_type"], "COMMON_EXPOSURE")
        self.assertEqual(link["exposure_start"], "2026-12-08T15:45:00+08:00")
        self.assertEqual(link["exposure_end"], "2026-12-08T17:30:00+08:00")

    def test_shared_household_becomes_person_to_person_for_both_output_lists(self):
        result = {
            "candidate_links": [],
            "confirmed_links": [{
                "source_case_no": "C20260403",
                "target_case_no": "C20260404",
                "venue_code": "V2",
                "relation_type": "COMMON_EXPOSURE",
                "exposure_start": None,
                "exposure_end": None,
            }],
        }

        normalize_link_semantics(result, self.input_data)

        link = result["confirmed_links"][0]
        self.assertEqual(link["relation_type"], "PERSON_TO_PERSON")
        self.assertEqual(link["exposure_start"], "2026-12-15T10:00:00+08:00")
        self.assertEqual(link["exposure_end"], "2026-12-15T20:00:00+08:00")

    def test_links_without_matching_contact_record_are_unchanged(self):
        link = {
            "source_case_no": "C20260401",
            "target_case_no": "C20260404",
            "venue_code": "V2",
            "relation_type": "UNKNOWN",
            "exposure_start": None,
            "exposure_end": None,
        }
        result = {"candidate_links": [link], "confirmed_links": []}

        normalize_link_semantics(result, self.input_data)

        self.assertEqual(link["relation_type"], "UNKNOWN")
        self.assertIsNone(link["exposure_start"])
        self.assertIsNone(link["exposure_end"])


if __name__ == "__main__":
    unittest.main()
