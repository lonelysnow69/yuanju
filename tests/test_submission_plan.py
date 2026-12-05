"""Submission document regression checks, including the exported PDF."""
import importlib.util
import unittest
from pathlib import Path
from docx import Document
from docx.oxml.ns import qn
import pdfplumber
from pypdf import PdfReader

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("submission_plan", ROOT / "scripts/build_submission_plan.py")
plan = importlib.util.module_from_spec(spec)
spec.loader.exec_module(plan)


class ProposalTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.doc = Document(plan.OUTPUT)
        cls.text = "\n".join(cls.doc.element.itertext())
        cls.pdf = pdfplumber.open(plan.OUTPUT.with_suffix('.pdf'))

    @classmethod
    def tearDownClass(cls):
        cls.pdf.close()

    def test_required_topics_have_native_headings(self):
        headings = [p.text for p in self.doc.paragraphs if p.style.name == "Heading 1"]
        self.assertEqual(headings, plan.HEADINGS)
        for topic in ["创作思路", "技术实现", "社区生态", "预期价值", "落地"]:
            self.assertIn(topic, self.text)

    def test_source_boundaries_and_evidence_are_disclosed(self):
        for phrase in ["在线卡片均标记 SUMMARY", "预置问题结合本应用搜索记录", "并非独立模型",
                       "常识补充", "演示估算", "MakeHuman hm08", "CC0 1.0", "来源记录不完整",
                       "116 项通过", "1 项真实知乎接口测试", "跳过", "没有可复核的外部用户测量报告"]:
            self.assertIn(phrase, self.text)
        for unsupported in ["116 个测试全部通过", "热门榜单直接来自知乎热榜", "所有素材均为原创", "准确率达到 100%"]:
            self.assertNotIn(unsupported, self.text)

    def test_links_and_images_are_embedded(self):
        links = [r.target_ref for r in self.doc.part.rels.values() if r.is_external]
        for url in [plan.LIVE, plan.PROJECT, plan.REPO, plan.RULES]:
            self.assertIn(url, links)
        self.assertEqual(len(self.doc.inline_shapes), 2)
        self.assertFalse(any(x.startswith(('file:', 'D:', 'C:')) for x in links))

    def test_no_secret_or_draft_placeholder(self):
        for token in ["test-secret-value", "TODO", "TBD", "待填写", "sk-"]:
            self.assertNotIn(token, self.text)
        # Never print secrets: compare only, if a local credential file exists.
        env = ROOT / '.env'
        if env.exists():
            for line in env.read_text(encoding='utf-8-sig').splitlines():
                if '=' in line and not line.lstrip().startswith('#'):
                    key, value = line.split('=', 1)
                    if any(t in key.upper() for t in ['SECRET', 'KEY', 'TOKEN']) and len(value.strip()) > 12:
                        self.assertFalse(value.strip().strip('\"\'') in self.text,
                                         'Document must not contain credential values')

    def test_tables_fit_and_headers_repeat(self):
        sec = self.doc.sections[0]
        for table in self.doc.tables:
            self.assertLessEqual(sum(c.width for c in table.columns),
                                 sec.page_width - sec.left_margin - sec.right_margin + 100)
            self.assertIsNotNone(table.rows[0]._tr.find(qn('w:trPr')).find(qn('w:tblHeader')))

    def test_pdf_pagination_content_and_bounds(self):
        self.assertEqual(len(self.pdf.pages), 9, 'Unexpected overflow or blank page')
        for i, page in enumerate(self.pdf.pages):
            text = page.extract_text()
            self.assertIn(plan.HEADINGS[i], text)
            self.assertGreater(len(text.strip()), 300)
            for char in page.chars:
                x0, y0, x1, y1 = char['x0'], char['top'], char['x1'], char['bottom']
                self.assertGreaterEqual(x0, 0)
                self.assertGreaterEqual(y0, 0)
                self.assertLessEqual(x1, page.width + 1)
                self.assertLessEqual(y1, page.height + 1)
        pdf_text = ''.join(p.extract_text() for p in self.pdf.pages)
        for p in self.doc.paragraphs:
            if p.text.strip():
                self.assertIn(''.join(p.text.split()), ''.join(pdf_text.split()))
        # Word emits each cell as a contiguous content-stream region; spatial
        # extraction interleaves wrapped lines from adjacent cells.
        flow_text = ''.join(''.join(p.extract_text().split())
                            for p in PdfReader(plan.OUTPUT.with_suffix('.pdf')).pages)
        for table in self.doc.tables:
            for row in table.rows:
                for cell in row.cells:
                    self.assertIn(''.join(cell.text.split()), flow_text)


if __name__ == '__main__':
    unittest.main()
