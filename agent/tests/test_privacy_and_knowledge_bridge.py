import unittest

from knowledge import search_knowledge
from privacy import mask_text, sanitize_agent_input
from reinfer_server import knowledge_query_for


class PrivacyGuardTests(unittest.TestCase):
    def test_masks_phone_id_email_and_named_field(self):
        raw = "联系人：张三，电话 13812345678，证件 110101199001011234，邮箱 demo@example.com"
        masked, hits = mask_text(raw)
        self.assertGreaterEqual(hits, 4)
        for secret in ("13812345678", "110101199001011234", "demo@example.com", "张三"):
            self.assertNotIn(secret, masked)
        self.assertIn("***", masked)

    def test_sanitize_removes_forbidden_keys_and_preserves_normal_codes(self):
        original = {
            "schema_version": "agent-input-v0.2",
            "disease_code": "INFLUENZA",
            "persons": [{"person_code": "P2026001", "name": "张三", "age": 56}],
            "epi_records": [{"case_no": "C1", "text": "联系电话：13812345678"}],
        }
        cleaned, report = sanitize_agent_input(original)
        self.assertNotIn("name", cleaned["persons"][0])
        self.assertEqual(cleaned["persons"][0]["person_code"], "P2026001")
        self.assertNotIn("13812345678", cleaned["epi_records"][0]["text"])
        self.assertEqual(report["removedSensitiveFields"], 1)
        self.assertGreaterEqual(report["maskedMatches"], 1)
        self.assertIn("name", original["persons"][0])  # does not mutate caller data


class KnowledgeBridgeTests(unittest.TestCase):
    def test_each_supported_disease_query_has_hits(self):
        codes = [
            "INFLUENZA", "NOROVIRUS", "DENGUE", "CHIKUNGUNYA",
            "COVID-19", "TUBERCULOSIS", "HFMD", "PERTUSSIS",
            "BRUCELLOSIS", "SFTS", "MPOX",
        ]
        for code in codes:
            with self.subTest(code=code):
                query = knowledge_query_for({"disease_code": code})
                hits = search_knowledge(code, query, 5)
                self.assertTrue(hits, f"no knowledge hit for {code} / {query}")
                self.assertTrue(all(hit["knowledgeId"] for hit in hits))

    def test_unknown_disease_uses_safe_generic_query(self):
        query = knowledge_query_for({"disease_code": "UNKNOWN_X"})
        self.assertIn("潜伏期", query)
        self.assertNotIn("UNKNOWN_X", query)


if __name__ == "__main__":
    unittest.main()
