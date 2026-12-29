"""Regression tests for the supplied 2026 national infectious-disease report card.

The report card is a single-case reporting template and must not replace the
seven-table epidemiological input contract.  These tests only check the
canonical template assets, synthetic example and mapping workbook added to the
front-end template center.
"""

import html
import re
import unittest
from pathlib import Path
from zipfile import ZipFile


ROOT = Path(__file__).resolve().parents[2]
CARD_DIR = ROOT / "frontend-demo" / "templates" / "report-card-2026"
BLANK = CARD_DIR / "2026-report-card-blank.docx"
EXAMPLE = CARD_DIR / "2026-report-card-example.docx"
MAPPING = CARD_DIR / "2026-report-card-field-mapping.xlsx"


def _docx_text(path: Path) -> str:
    with ZipFile(path) as archive:
        xml = archive.read("word/document.xml").decode("utf-8")
    return html.unescape("".join(re.findall(r"<w:t[^>]*>(.*?)</w:t>", xml, re.S)))


class ReportCard2026Tests(unittest.TestCase):
    def test_blank_template_contains_current_report_card_fields(self):
        self.assertTrue(BLANK.is_file())
        text = _docx_text(BLANK)
        self.assertIn("中华人民共和国传染病报告卡", text)
        for value in (
            "病例分类", "临床严重程度", "发病日期", "诊断日期",
            "新型冠状病毒感染", "人感染新亚型流感", "猴痘",
            "基孔肯雅热", "发热伴血小板减少综合征",
        ):
            self.assertIn(value, text)
        # The received file had one stray pre-checked occupation; the blank
        # template must not mark any option in advance.
        self.assertNotIn("√ 离退人员", text)
        self.assertNotIn("√ 新型冠状病毒感染", text)
        self.assertIn("离退人员", text)

    def test_synthetic_example_is_clearly_fictitious(self):
        text = _docx_text(EXAMPLE)
        for value in (
            "EXAMPLE-2026-0001", "示例患者（虚构）", "示例证件号（虚构）",
            "√ 普通型", "√ 新型冠状病毒感染", "2026 年 12 月 25 日",
            "全部信息为虚构",
        ):
            self.assertIn(value, text)
        self.assertIn("13800000000（虚构）", text)
        self.assertIn("本报告卡为合成测试样例", text)

    def test_mapping_workbook_states_the_relation_to_seven_tables(self):
        self.assertTrue(MAPPING.is_file())
        with ZipFile(MAPPING) as archive:
            workbook = archive.read("xl/workbook.xml").decode("utf-8")
            sheet_xml = "".join(
                archive.read(name).decode("utf-8")
                for name in archive.namelist()
                if name.startswith("xl/worksheets/sheet")
            )
        strings = html.unescape(sheet_xml + workbook)
        for value in ("字段映射", "说明", "病例分类", "临床严重程度", "发病日期", "诊断日期"):
            self.assertIn(value, strings)
        self.assertIn("不能替换现有七类流调导入模板", strings)
        self.assertIn("隐私边界", strings)

    def test_report_card_assets_are_linked_from_template_groups(self):
        source = (ROOT / "frontend-demo" / "app.js").read_text(encoding="utf-8")
        self.assertIn("2026-report-card-blank.docx", source)
        self.assertIn("2026-report-card-example.docx", source)
        self.assertIn("2026-report-card-field-mapping.xlsx", source)


if __name__ == "__main__":
    unittest.main()
