import contextlib
import io
import json
from pathlib import Path
import tempfile
import unittest

import agent
from knowledge import (
    KnowledgeException,
    KnowledgeIndexer,
    KnowledgeRetriever,
    normalize_disease_code,
    search_knowledge,
)
from prompt.context_builder import build_context


ROOT = Path(__file__).resolve().parents[1]


class KnowledgeContentTests(unittest.TestCase):
    def setUp(self):
        self.indexer = KnowledgeIndexer().load()

    def test_default_corpus_is_indexed_and_has_unique_ids(self):
        entries = self.indexer.all_entries()
        self.assertGreaterEqual(len(entries), 50)
        self.assertEqual(len({item["knowledgeId"] for item in entries}), len(entries))
        for entry in entries:
            for field in (
                "knowledgeId", "title", "diseaseCodes", "category", "source",
                "version", "tags", "snippet",
            ):
                self.assertTrue(entry.get(field), field)
            self.assertTrue(entry["snippet"].strip())
            self.assertIsInstance(entry["tags"], list)
            self.assertIsInstance(entry["diseaseCodes"], list)
            self.assertGreater(entry.get("sourceWeight", 0), 0)
            self.assertLessEqual(len(entry["snippet"]), 400)
            self.assertTrue(entry.get("sourceLocation"))
        self.assertEqual(max(len(item["snippet"]) for item in entries), 316)

    def test_corpus_covers_all_supplied_guidelines_and_selected_templates(self):
        sources = {entry["source"] for entry in self.indexer.all_entries()}
        self.assertIn("流行性感冒诊疗方案（2025年版）", sources)
        self.assertIn("全国流感监测技术指南（2017年版）", sources)
        self.assertIn("人感染动物源性流感预防控制技术指南（试行）", sources)
        self.assertIn("诺如病毒胃肠炎暴发调查和防控技术指南（2025版）", sources)
        self.assertIn("诺如调查表（2025版）", sources)
        self.assertIn("登革热和基孔肯雅热防控方案（2026年版）", sources)
        self.assertIn("58种流行病学调查表", sources)
        self.assertIn("传染病学（第10版）", sources)
        self.assertIn("INFLUENZA", self.indexer.by_disease)
        self.assertIn("NOROVIRUS", self.indexer.by_disease)
        self.assertIn("DENGUE", self.indexer.by_disease)
        self.assertIn("CHIKUNGUNYA", self.indexer.by_disease)
        self.assertIn("AVIAN_INFLUENZA", self.indexer.by_disease)

    def test_sources_manifest_matches_indexed_entry_counts(self):
        manifest = json.loads(
            (ROOT / "knowledge" / "sources.json").read_text(encoding="utf-8")
        )
        expected = {
            source["source"]: source["entryCount"] for source in manifest["sources"]
        }
        actual = {}
        for entry in self.indexer.all_entries():
            actual[entry["source"]] = actual.get(entry["source"], 0) + 1
        self.assertEqual(actual, expected)
        self.assertEqual(sum(expected.values()), 96)

    def test_expanded_disease_sources_are_indexed(self):
        for code in (
            "COVID19", "TUBERCULOSIS", "HFMD", "PERTUSSIS",
            "BRUCELLOSIS", "SFTS", "MPOX",
        ):
            self.assertIn(code, self.indexer.by_disease)
        for source in (
            "新型冠状病毒感染诊疗方案（试行第十版）",
            "肺结核防治核心信息及知识要点",
            "手足口病诊疗指南（2018年版）",
            "百日咳防控方案（2024年版）",
            "布鲁氏菌病诊疗方案（2023年版）",
            "发热伴血小板减少综合征诊疗方案（2023年版）",
            "猴痘诊疗指南（2022年版）",
            "传染病信息报告管理规范（2026年版）",
            "2026版传染病报告卡",
        ):
            self.assertIn(source, {entry["source"] for entry in self.indexer.all_entries()})
        card_ids = {
            entry["knowledgeId"]
            for entry in self.indexer.all_entries()
            if entry["source"] == "2026版传染病报告卡"
        }
        self.assertEqual(card_ids, {"KB-FORM-007", "KB-FORM-008", "KB-FORM-009", "KB-FORM-010"})

    def test_disease_specific_queries_return_expected_hits(self):
        cases = [
            ("INFLUENZA", "流感 潜伏期", "KB-FLU-002"),
            ("流感", "流感样病例 暴发 10例 30例 2小时", "KB-FLU-012"),
            ("AVIAN_INFLUENZA", "H5N1 10天 调查", "KB-AVIAN-001"),
            ("NOROVIRUS", "诺如 聚集性疫情 暴发 判定标准", "KB-NORO-005"),
            ("NOROVIRUS", "呕吐物 5000mg/L 1000mg/L", "KB-NORO-013"),
            ("DENGUE", "布雷图指数 核心区", "KB-ARBO-010"),
            ("DENGUE", "NS1 血小板 血细胞比容", "KB-ARBO-014"),
            ("CHIKUNGUNYA", "关节痛 传染期", "KB-ARBO-002"),
        ]
        for disease_code, query, expected_id in cases:
            with self.subTest(disease_code=disease_code, query=query):
                hits = search_knowledge(disease_code, query, topK=5)
                self.assertTrue(hits)
                self.assertEqual(hits[0]["knowledgeId"], expected_id)

    def test_expanded_disease_queries_return_expected_hits(self):
        cases = [
            ("COVID19", "新冠 潜伏期 临床表现", "KB-COVID-002"),
            ("TUBERCULOSIS", "肺结核 咳嗽 咳痰 2周", "KB-TB-002"),
            ("HFMD", "手足口病 重症 早期识别", "KB-HFMD-003"),
            ("PERTUSSIS", "百日咳 传染期 潜伏期", "KB-PERT-001"),
            ("BRUCELLOSIS", "布鲁氏菌病 潜伏期 波状热", "KB-BRU-002"),
            ("SFTS", "发热伴血小板减少综合征 蜱 潜伏期", "KB-SFTS-001"),
            ("MPOX", "猴痘 潜伏期 皮疹 淋巴结", "KB-MPOX-001"),
        ]
        for disease_code, query, expected_id in cases:
            with self.subTest(disease_code=disease_code, query=query):
                hits = search_knowledge(disease_code, query, topK=5)
                self.assertTrue(hits)
                self.assertEqual(hits[0]["knowledgeId"], expected_id)

    def test_alias_topk_scores_and_contract_fields(self):
        self.assertEqual(normalize_disease_code("流感"), "INFLUENZA")
        self.assertEqual(normalize_disease_code("诺如病毒"), "NOROVIRUS")
        self.assertEqual(normalize_disease_code("H5N1"), "AVIAN_INFLUENZA")
        self.assertEqual(normalize_disease_code("chikungunya"), "CHIKUNGUNYA")
        self.assertEqual(normalize_disease_code("肺结核"), "TUBERCULOSIS")
        self.assertEqual(normalize_disease_code("手足口病"), "HFMD")
        self.assertEqual(normalize_disease_code("百日咳"), "PERTUSSIS")
        self.assertEqual(normalize_disease_code("布病"), "BRUCELLOSIS")
        self.assertEqual(normalize_disease_code("发热伴血小板减少综合征"), "SFTS")
        self.assertEqual(normalize_disease_code("猴痘"), "MPOX")
        self.assertEqual(normalize_disease_code("*"), "ALL")

        chinese = search_knowledge("流感", "流感 潜伏期", 3)
        english = search_knowledge("INFLUENZA", "流感 潜伏期", 3)
        self.assertEqual([hit["knowledgeId"] for hit in chinese],
                         [hit["knowledgeId"] for hit in english])
        self.assertEqual(len(chinese), 3)
        self.assertEqual([hit["score"] for hit in chinese],
                         sorted([hit["score"] for hit in chinese], reverse=True))
        for hit in chinese:
            for field in ("knowledgeId", "title", "source", "version", "snippet", "score"):
                self.assertIn(field, hit)
            self.assertGreater(hit["score"], 0)
            self.assertLessEqual(hit["score"], 1)

    def test_disease_filter_and_empty_fallback(self):
        self.assertEqual(search_knowledge("NOROVIRUS", "布雷图指数 核心区", 5), [])
        dengue_hits = search_knowledge("DENGUE", "诺如 呕吐物", 5)
        self.assertTrue(all(hit["knowledgeId"].startswith("KB-ARBO-") for hit in dengue_hits))
        covid_hits = search_knowledge("COVID-19", "潜伏期 传染期", 5)
        self.assertTrue(covid_hits)
        self.assertTrue(any(hit["knowledgeId"].startswith("KB-COVID-") for hit in covid_hits))
        with self.assertLogs("knowledge.retriever", level="WARNING"):
            self.assertEqual(search_knowledge("INFLUENZA", "zzzzqqqq", 5), [])

    def test_retriever_can_be_reused(self):
        retriever = KnowledgeRetriever(self.indexer)
        hits = retriever.search("NOROVIRUS", "手卫生 20秒", 2)
        self.assertEqual(hits[0]["knowledgeId"], "KB-NORO-012")


class KnowledgeValidationTests(unittest.TestCase):
    def test_invalid_parameters_raise_kb_4001(self):
        for args in (
            ("", "x", 3),
            ("INFLUENZA", " ", 3),
            ("INFLUENZA", "流感", 0),
            ("INFLUENZA", "流感", True),
        ):
            with self.subTest(args=args):
                with self.assertRaises(KnowledgeException) as ctx:
                    search_knowledge(*args)
                self.assertEqual(ctx.exception.business_code, "KB-4001")

    def test_broken_corpus_falls_back_to_empty_or_raises_kb_5001(self):
        with tempfile.TemporaryDirectory() as directory:
            Path(directory, "broken.json").write_text("[", encoding="utf-8")
            with self.assertLogs("knowledge.retriever", level="WARNING"):
                self.assertEqual(
                    search_knowledge("INFLUENZA", "流感", entries_dir=directory),
                    [],
                )
            with self.assertRaises(KnowledgeException) as ctx:
                search_knowledge(
                    "INFLUENZA", "流感", entries_dir=directory, raise_on_error=True
                )
            self.assertEqual(ctx.exception.business_code, "KB-5001")

    def test_missing_corpus_directory_is_unavailable_fallback(self):
        with tempfile.TemporaryDirectory() as directory:
            missing = Path(directory) / "does-not-exist"
            with self.assertLogs("knowledge.retriever", level="WARNING"):
                self.assertEqual(
                    search_knowledge("INFLUENZA", "流感", entries_dir=missing), []
                )

    def test_adding_entry_file_is_picked_up_without_code_change(self):
        def make_entry(identifier, snippet, title="特殊测试知识"):
            return {
                "knowledgeId": identifier,
                "title": title,
                "diseaseCodes": ["TESTDISEASE"],
                "category": "general_concept",
                "categoryName": "测试分类",
                "source": "单元测试来源",
                "version": "test-v1",
                "tags": ["特殊测试词"],
                "snippet": snippet,
                "sourceWeight": 1,
            }

        with tempfile.TemporaryDirectory() as directory:
            first = Path(directory, "first.json")
            first.write_text(
                json.dumps([make_entry("KB-TEST-001", "特殊测试词：第一版内容")],
                           ensure_ascii=False),
                encoding="utf-8",
            )
            hits = search_knowledge(
                "TESTDISEASE", "特殊测试词", entries_dir=directory
            )
            self.assertEqual(hits[0]["knowledgeId"], "KB-TEST-001")
            self.assertEqual(hits[0]["version"], "test-v1")

            second = Path(directory, "second.json")
            second.write_text(
                json.dumps([make_entry("KB-TEST-002", "特殊测试词：新增条目")],
                           ensure_ascii=False),
                encoding="utf-8",
            )
            hits = search_knowledge(
                "TESTDISEASE", "特殊测试词", topK=10, entries_dir=directory
            )
            self.assertEqual(
                {hit["knowledgeId"] for hit in hits},
                {"KB-TEST-001", "KB-TEST-002"},
            )

    def test_duplicate_knowledge_id_is_rejected(self):
        with tempfile.TemporaryDirectory() as directory:
            entry = {
                "knowledgeId": "KB-DUP-001",
                "title": "重复编号测试",
                "diseaseCodes": ["TESTDISEASE"],
                "category": "general_concept",
                "source": "单元测试来源",
                "version": "test",
                "tags": ["测试"],
                "snippet": "重复编号的条目",
            }
            Path(directory, "dups.json").write_text(
                json.dumps([entry, entry], ensure_ascii=False), encoding="utf-8"
            )
            with self.assertRaises(KnowledgeException) as ctx:
                KnowledgeIndexer(directory).load()
            self.assertEqual(ctx.exception.business_code, "KB-5001")


class KnowledgeIntegrationTests(unittest.TestCase):
    def test_hits_can_be_injected_into_context(self):
        hits = search_knowledge("INFLUENZA", "流感 潜伏期", 2)
        data = json.loads(
            (ROOT / "examples" / "demo_input.json").read_text(encoding="utf-8")
        )
        context = build_context(
            task_no="T-KB-001",
            task_type="INITIAL",
            input_bundle=data,
            history_messages=[],
            knowledge_hits=hits,
        )
        system = context["messages"][0]["content"]
        self.assertIn("知识库参考片段", system)
        self.assertIn("KB-FLU-002", system)
        self.assertIn("流感", system)

    def test_cli_knowledge_query_option_injects_hits(self):
        with tempfile.TemporaryDirectory() as directory:
            output = Path(directory) / "result.json"
            error = io.StringIO()
            with contextlib.redirect_stderr(error):
                code = agent.main([
                    "--input",
                    str(ROOT / "examples" / "demo_input.json"),
                    "--mock",
                    "--output",
                    str(output),
                    "--knowledge-query",
                    "潜伏期 传染期",
                ])
            self.assertEqual(code, 0)
            self.assertTrue(output.is_file())
            self.assertIn("知识库命中：", error.getvalue())


if __name__ == "__main__":
    unittest.main()
