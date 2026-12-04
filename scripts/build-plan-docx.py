"""生成《原据》参赛产品说明计划书（v2，完整版）。

用法：
    python scripts/build-plan-docx.py

依赖：python-docx。产物：项目根目录下的
    原据｜知乎黑客松产品说明计划书.docx
"""

from __future__ import annotations

import json
from pathlib import Path

from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_LINE_SPACING
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "原据｜知乎黑客松产品说明计划书.docx"

FONT = "微软雅黑"
MONO = "Consolas"
INK = RGBColor(0x1F, 0x23, 0x30)
MUTED = RGBColor(0x5B, 0x60, 0x6E)
ACCENT = RGBColor(0x3B, 0x34, 0xB6)
ACCENT_SOFT = RGBColor(0x6D, 0x67, 0xD8)
LINE = "D8D6EC"
ZEBRA = "F6F5FC"

LIVE = "https://udib5xc8z660.aiworks.site/"
PAGE = "https://www.zhihu.com/project/detail/180792"


# ---------------------------------------------------------------- 基础排版


def set_font(run, size=10.5, bold=False, color=INK, mono=False, italic=False):
    run.font.name = MONO if mono else FONT
    run.font.size = Pt(size)
    run.font.bold = bold
    run.font.italic = italic
    run.font.color.rgb = color
    run._element.rPr.rFonts.set(qn("w:eastAsia"), FONT)


def shade(cell, hex_color):
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), hex_color)
    tc_pr.append(shd)


def cell_text(cell, text, size=9.5, bold=False, color=INK, mono=False, align=None):
    cell.text = ""
    para = cell.paragraphs[0]
    para.paragraph_format.space_before = Pt(2)
    para.paragraph_format.space_after = Pt(2)
    para.paragraph_format.line_spacing = 1.3
    if align is not None:
        para.alignment = align
    set_font(para.add_run(text), size=size, bold=bold, color=color, mono=mono)
    return para


def table_borders(table, color=LINE, size=4):
    tbl = table._tbl
    tbl_pr = tbl.tblPr
    borders = OxmlElement("w:tblBorders")
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        element = OxmlElement(f"w:{edge}")
        element.set(qn("w:val"), "single")
        element.set(qn("w:sz"), str(size))
        element.set(qn("w:color"), color)
        borders.append(element)
    tbl_pr.append(borders)


def no_borders(table):
    tbl = table._tbl
    borders = OxmlElement("w:tblBorders")
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        element = OxmlElement(f"w:{edge}")
        element.set(qn("w:val"), "none")
        element.set(qn("w:sz"), "0")
        borders.append(element)
    tbl.tblPr.append(borders)


def cell_margins(table, left=110, right=110, top=60, bottom=60):
    tbl_pr = table._tbl.tblPr
    margins = OxmlElement("w:tblCellMar")
    for edge, value in (("left", left), ("right", right), ("top", top), ("bottom", bottom)):
        element = OxmlElement(f"w:{edge}")
        element.set(qn("w:w"), str(value))
        element.set(qn("w:type"), "dxa")
        margins.append(element)
    tbl_pr.append(margins)


def no_split_rows(table, repeat_header=True):
    for index, row in enumerate(table.rows):
        tr_pr = row._tr.get_or_add_trPr()
        tr_pr.append(OxmlElement("w:cantSplit"))
        if index == 0 and repeat_header:
            tr_pr.append(OxmlElement("w:tblHeader"))


def keep_with_next(paragraph):
    paragraph.paragraph_format.keep_with_next = True


# ---------------------------------------------------------------- 文档构建


class Doc:
    def __init__(self):
        self.doc = Document()
        section = self.doc.sections[0]
        section.page_width = Cm(21)
        section.page_height = Cm(29.7)
        section.top_margin = Cm(2.2)
        section.bottom_margin = Cm(2.0)
        section.left_margin = Cm(2.4)
        section.right_margin = Cm(2.4)

        normal = self.doc.styles["Normal"]
        normal.font.name = FONT
        normal.font.size = Pt(10.5)
        normal.font.color.rgb = INK
        normal.element.rPr.rFonts.set(qn("w:eastAsia"), FONT)
        normal.paragraph_format.line_spacing = 1.55
        normal.paragraph_format.space_after = Pt(6)

        self._footer()

    # ---------------------------------------------------------- 页面元素

    def _footer(self):
        footer = self.doc.sections[0].footer
        para = footer.paragraphs[0]
        para.alignment = WD_ALIGN_PARAGRAPH.CENTER
        set_font(para.add_run("原据 · 产品说明计划书 · "), size=8.5, color=MUTED)
        run = para.add_run()
        field = OxmlElement("w:fldSimple")
        field.set(qn("w:instr"), "PAGE")
        run._element.addnext(field)
        set_font(para.add_run(""), size=8.5, color=MUTED)

    def page_break(self):
        self.doc.add_page_break()

    def h1(self, text, numbered=None, new_page=False):
        if new_page:
            self.page_break()
        para = self.doc.add_paragraph()
        para.paragraph_format.space_before = Pt(24)
        para.paragraph_format.space_after = Pt(4)
        keep_with_next(para)
        if numbered:
            set_font(para.add_run(f"{numbered}  "), size=19, bold=True, color=ACCENT_SOFT)
        set_font(para.add_run(text), size=19, bold=True, color=ACCENT)

        rule = self.doc.add_paragraph()
        rule.paragraph_format.space_before = Pt(0)
        rule.paragraph_format.space_after = Pt(12)
        keep_with_next(rule)
        p_pr = rule._p.get_or_add_pPr()
        borders = OxmlElement("w:pBdr")
        bottom = OxmlElement("w:bottom")
        bottom.set(qn("w:val"), "single")
        bottom.set(qn("w:sz"), "8")
        bottom.set(qn("w:color"), LINE)
        borders.append(bottom)
        p_pr.append(borders)

    def h2(self, text):
        para = self.doc.add_paragraph()
        para.paragraph_format.space_before = Pt(14)
        para.paragraph_format.space_after = Pt(5)
        keep_with_next(para)
        set_font(para.add_run(text), size=12.5, bold=True, color=INK)

    def h3(self, text):
        para = self.doc.add_paragraph()
        para.paragraph_format.space_before = Pt(10)
        para.paragraph_format.space_after = Pt(3)
        keep_with_next(para)
        set_font(para.add_run(text), size=11, bold=True, color=ACCENT_SOFT)

    def body(self, text, size=10.5, space_after=6, color=INK):
        para = self.doc.add_paragraph()
        para.paragraph_format.space_after = Pt(space_after)
        set_font(para.add_run(text), size=size, color=color)
        return para

    def rich(self, parts, size=10.5, space_after=6):
        """parts: [(text, bold, color)]"""
        para = self.doc.add_paragraph()
        para.paragraph_format.space_after = Pt(space_after)
        for text, bold, color in parts:
            set_font(para.add_run(text), size=size, bold=bold, color=color)
        return para

    def bullets(self, items, size=10.5):
        for item in items:
            para = self.doc.add_paragraph(style="List Bullet")
            para.paragraph_format.space_after = Pt(3)
            para.paragraph_format.line_spacing = 1.5
            if isinstance(item, tuple):
                set_font(para.add_run(item[0]), size=size, bold=True, color=ACCENT)
                set_font(para.add_run(item[1]), size=size)
            else:
                set_font(para.add_run(item), size=size)

    def numbers(self, items, size=10.5):
        for index, item in enumerate(items, start=1):
            para = self.doc.add_paragraph()
            para.paragraph_format.left_indent = Cm(0.6)
            para.paragraph_format.space_after = Pt(3)
            para.paragraph_format.line_spacing = 1.5
            set_font(para.add_run(f"{index}. "), size=size, bold=True, color=ACCENT)
            if isinstance(item, tuple):
                set_font(para.add_run(item[0]), size=size, bold=True)
                set_font(para.add_run(item[1]), size=size)
            else:
                set_font(para.add_run(item), size=size)

    def quote(self, text, size=10.5):
        para = self.doc.add_paragraph()
        para.paragraph_format.left_indent = Cm(0.5)
        para.paragraph_format.space_before = Pt(4)
        para.paragraph_format.space_after = Pt(10)
        set_font(para.add_run(text), size=size, color=ACCENT, bold=False, italic=False)
        p_pr = para._p.get_or_add_pPr()
        borders = OxmlElement("w:pBdr")
        left = OxmlElement("w:left")
        left.set(qn("w:val"), "single")
        left.set(qn("w:sz"), "18")
        left.set(qn("w:space"), "10")
        left.set(qn("w:color"), "B9B4EA")
        borders.append(left)
        p_pr.append(borders)

    def figure(self, relative, caption, width=14.2):
        para = self.doc.add_paragraph()
        para.alignment = WD_ALIGN_PARAGRAPH.CENTER
        para.paragraph_format.space_before = Pt(6)
        para.paragraph_format.space_after = Pt(2)
        keep_with_next(para)
        para.add_run().add_picture(str(ROOT / relative), width=Cm(width))
        cap = self.doc.add_paragraph()
        cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
        cap.paragraph_format.space_after = Pt(12)
        set_font(cap.add_run(caption), size=8.6, color=MUTED)

    def code(self, text):
        para = self.doc.add_paragraph()
        para.paragraph_format.left_indent = Cm(0.4)
        para.paragraph_format.space_before = Pt(4)
        para.paragraph_format.space_after = Pt(10)
        para.paragraph_format.line_spacing = 1.25
        p_pr = para._p.get_or_add_pPr()
        shd = OxmlElement("w:shd")
        shd.set(qn("w:val"), "clear")
        shd.set(qn("w:color"), "auto")
        shd.set(qn("w:fill"), "F4F4FA")
        p_pr.append(shd)
        set_font(para.add_run(text), size=8.5, color=INK, mono=True)

    # ---------------------------------------------------------- 表格

    def table(self, headers, rows, widths, header_fill="E9E6FA", zebra=True, size=9.3):
        table = self.doc.add_table(rows=1, cols=len(headers))
        table.alignment = WD_TABLE_ALIGNMENT.CENTER
        table.autofit = False
        table_borders(table)
        cell_margins(table)
        for index, head in enumerate(headers):
            cell = table.rows[0].cells[index]
            cell_text(cell, head, size=size, bold=True, color=ACCENT)
            shade(cell, header_fill)
        for row_index, row in enumerate(rows):
            cells = table.add_row().cells
            for index, value in enumerate(row):
                cell_text(cells[index], value, size=size)
                if zebra and row_index % 2 == 1:
                    shade(cells[index], ZEBRA)
        for row in table.rows:
            for index, width in enumerate(widths):
                row.cells[index].width = Cm(width)
        no_split_rows(table)
        self.doc.add_paragraph().paragraph_format.space_after = Pt(2)
        return table

    def stats(self, items):
        """items: [(数字, 说明), ...] 最多 4 个"""
        table = self.doc.add_table(rows=2, cols=len(items))
        table.alignment = WD_TABLE_ALIGNMENT.CENTER
        table.autofit = True
        no_borders(table)
        cell_margins(table, left=80, right=80, top=90, bottom=90)
        for index, (number, label) in enumerate(items):
            cell = table.rows[0].cells[index]
            cell_text(cell, number, size=16, bold=True, color=ACCENT, align=WD_ALIGN_PARAGRAPH.CENTER)
            shade(cell, "F5F4FD")
            cell_text(table.rows[1].cells[index], label, size=8.6, color=MUTED, align=WD_ALIGN_PARAGRAPH.CENTER)
        for row in table.rows:
            for cell in row.cells:
                cell.width = Cm(12.6 / len(items))
        self.doc.add_paragraph().paragraph_format.space_after = Pt(4)

    def kv(self, pairs, widths=(4.4, 11.8)):
        table = self.doc.add_table(rows=0, cols=2)
        table.alignment = WD_TABLE_ALIGNMENT.CENTER
        table.autofit = False
        table_borders(table)
        cell_margins(table)
        for key, value in pairs:
            cells = table.add_row().cells
            cell_text(cells[0], key, size=9.3, bold=True, color=MUTED)
            shade(cells[0], "FAFAFE")
            cell_text(cells[1], value, size=9.3)
        for row in table.rows:
            row.cells[0].width = Cm(widths[0])
            row.cells[1].width = Cm(widths[1])
        no_split_rows(table, repeat_header=False)
        self.doc.add_paragraph().paragraph_format.space_after = Pt(2)

    def save(self):
        self.doc.save(OUT)
        print(OUT)


# ---------------------------------------------------------------- 内容

STATS = [
    ("6.4 秒", "一次真实提问到简报生成"),
    ("6 个来源", "每条都能点回原帖"),
    ("4 种状态", "每句话都可被定位"),
    ("116 个用例", "每次改动都跑一遍"),
]


def cover(d: Doc):
    for _ in range(3):
        d.doc.add_paragraph()

    p = d.doc.add_paragraph()
    set_font(p.add_run("2026 知乎黑客松 · 第三期 · 产品说明计划书"), size=10, color=MUTED)

    p = d.doc.add_paragraph()
    p.paragraph_format.space_before = Pt(10)
    set_font(p.add_run("原据"), size=44, bold=True, color=INK)

    p = d.doc.add_paragraph()
    set_font(p.add_run("结论很快，前提要看清。"), size=20, bold=True, color=ACCENT)

    p = d.doc.add_paragraph()
    p.paragraph_format.space_after = Pt(24)
    set_font(p.add_run("一个把知乎搜索结果还原成「可回到原文核对」的简报的工具。"), size=11, color=MUTED)

    d.kv(
        [
            ("参赛赛道", "AI × 知识与探索"),
            ("作品形态", "网页应用 · 简约模式「原据」／趣味模式「问塔」"),
            ("在线体验", LIVE),
            ("项目主页", PAGE),
            ("技术栈", "React 19 + TypeScript + Vite ＋ Node.js 零依赖服务 ＋ 知乎开放能力"),
            ("团队", "LoneySnow（队长）· 悟道人"),
            ("版本 / 日期", "v1.0 / 2026 年 12 月 2 日"),
        ]
    )


def toc(d: Doc):
    d.h1("导航", numbered=None, new_page=True)
    d.body("全文分十章，另附四个附录。下表是阅读路径建议，按评审关心的顺序排列。", space_after=10)
    d.table(
        ["章节", "回答的问题", "给谁看"],
        [
            ["摘要", "这个产品解决什么问题、凭什么成立", "所有人（先看这页）"],
            ["一、问题", "为什么值得做，为什么是知乎", "评审 / 评委"],
            ["二、用户与场景", "谁会用、在什么时刻用", "评审 / 产品"],
            ["三、产品设计", "具体怎么做，边界在哪", "评审 / 产品"],
            ["四、技术实现", "怎么跑起来，踩过哪些坑", "技术评审"],
            ["五、生态契合度", "对知乎社区有什么好处", "评审（权重项）"],
            ["六、场景价值", "值多少钱，怎么衡量", "评审"],
            ["七、差异化", "和现有的东西有什么不同", "评审"],
            ["八、路线图", "接下来做什么", "评审"],
            ["九、完成度与风险", "现在做到哪一步，还差什么", "评审（权重项）"],
            ["十、团队与里程碑", "谁在做，怎么排期", "评审"],
            ["附录 A–D", "演示脚本、数据样例、术语、参考", "评委现场用"],
        ],
        widths=[3.6, 8.4, 4.0],
    )


def summary(d: Doc):
    d.h1("摘要", new_page=True)
    d.body(
        "原据把「一个问题的搜索结果」变成「一份可以逐条核对的简报」。用户输入问题，产品从知乎检索多位答主的回答，"
        "把每一条结论拆成一张断言卡：谁说的、在什么条件下成立、依据是什么、资料是否支持它。每张卡带一个状态："
        "原文陈述、简报归纳、资料未说明、依据待核实。点开任何一张卡，都能顺着「查看依据 → 打开知乎原始来源」"
        "回到原帖的对应位置。"
    )
    d.quote("它要解决的问题是：结论越来越快，前提越来越少。")

    d.stats(STATS)

    d.body(
        "产品的全部设计都围绕一个动作展开——核对。搜索给的是答案，原据给的是「这个答案凭什么成立」。"
        "为此我们宁愿在界面上留下空白：资料没提到的，就标成「资料未说明」，而不是替答主补一句。"
        "这条自我约束也决定了技术形态：只展示开放平台返回的摘要与原文链接，不抓取、不存储全文；"
        "AI 写下的每一句都带标注，且数字必须能在原摘要里找到。"
    )
    d.body(
        "作品已部署在知乎 AI Works，公网可访问、无需登录即可完整使用：搜索、简报、断言四态、关键词探索树、"
        "热门探索榜单、我的收藏与记录，以及基于 Blender 自建模型的七层「问道塔」趣味模式。"
        "工程上共有 99 次提交、116 个自动化用例，TypeScript 严格模式零报错。"
    )


def problem(d: Doc):
    d.h1("问题", numbered="一")
    d.h2("1.1 一个真实的分歧")
    d.body("起初我们想做一个「帮人少走弯路」的问答助手。真正让我们改方向的，是一个再普通不过的问题：")
    d.quote("旅行只带一支镜头，焦段是不是越长越好？")
    d.body("知乎上有两位答主给了看起来矛盾的答案：")
    d.bullets(
        [
            ("王波：", "24–200mm 足够。理由是「自己摄影初期拍摄的十几万张照片里，这个焦段覆盖超过九成」。"),
            ("思叔：", "50–400mm 更合适。代价是「重量超过 1kg，普通旅行带着偏重」。"),
        ]
    )
    d.body(
        "两个答案都对。错的是把它们拼在一起：如果有人把「超过九成」直接说成「旅行覆盖九成」，"
        "这个数字就从「某位答主自己的照片统计」变成了「所有人的通用结论」——"
        "一句听起来很有说服力、却张冠李戴的话。"
    )
    d.body(
        "这类错误不需要谁来撒谎，只需要有人省略一句前提。而 AI 恰恰最擅长省略前提："
        "它把不同人的条件抹平，输出一段流畅、自信、无法核对的结论。"
    )

    d.h2("1.2 这不是个例，是结构性的")
    d.body(
        "我们在咖啡因、手机充电、耳机音量这几个话题上重复了同样的观察：问题一旦涉及「因人而异」，"
        "搜索结果里就必然出现互相矛盾、各自成立的答案。矛盾不是噪音，它是信息——"
        "它精确地标出了「哪一句在什么条件下才成立」。但现有产品把它当噪音处理掉了："
        "要么用一段 AI 摘要抹平分歧，要么把三条回答并排列出，让用户自己判断。"
    )
    d.body(
        "用户真正想知道的不是「谁对」，而是「我该信哪一句、信到什么程度」。"
        "这个判断需要三样东西同时在场：原话、条件、出处。三样缺一样，核对就退化成信任。"
    )

    d.h2("1.3 为什么是现在")
    d.body(
        "知乎开放平台刚刚把「搜索」「热榜」「直答」三件能力开放给开发者，而且明确给出配额与调用约定。"
        "这三件能力恰好覆盖了一条完整链路：搜到什么、大家在看什么、怎么归纳。"
        "在此之前，做同样的事情只能靠爬虫或第三方搜索，既不合规，也拿不到「作者是谁」这个最关键的信息。"
    )

    d.h2("1.4 为什么必须是知乎")
    d.body(
        "「前提」这个信息只存在于答案的上下文里：谁写的、他凭什么这么说、这句话是在回答哪个具体场景。"
        "外部搜索引擎能抓到正文，却抓不到作者身份、赞同与评论所携带的社区判断，也抓不到「这条回答在这个问题下排第几」。"
        "换句话说，能核对的前提，只在知乎的答案生态里完整存在。"
    )
    d.table(
        ["这份信息", "外部搜索能看到", "知乎能看到"],
        [
            ["原句", "正文片段", "原文位置，可逐字定位"],
            ["作者", "一个用户名", "作者主页、历史回答、领域"],
            ["社区判断", "通常没有", "赞同、评论、收藏，以及评论里的纠错"],
            ["排序", "按算法猜", "在这个问题下的真实排序"],
        ],
        widths=[3.6, 6.0, 7.4],
    )
    d.body(
        "也因此，我们没把产品做成浏览器插件：插件能截取网页，但拿不到结构化字段，也无法稳定地回到原帖的对应位置。"
        "用开放能力做，才可能在「点一下就回去」这件事上做到准确。"
    )


def users(d: Doc):
    d.h1("用户与场景", numbered="二")
    d.h2("2.1 三类用户")
    d.table(
        ["人群", "典型问题", "现在的做法", "痛点"],
        [
            ["做消费决策的人", "买镜头、买耳机、换手机", "看三五个测评视频，再翻评论区", "结论互相打架，不知道该信谁的场景"],
            ["做健康与生活判断的人", "咖啡因、睡眠、充电习惯", "搜一次，看第一条，照做", "答案有分歧，但没人告诉他分歧在哪"],
            ["写东西的人", "需要可引用的原句和出处", "手动翻回答、复制粘贴、再核对", "转述容易失真，找不到原句"],
        ],
        widths=[4.2, 4.2, 4.2, 5.4],
    )

    d.h2("2.2 三个具体时刻")
    d.body("产品不追求「什么都能问」，只服务三个高频、且分歧密度高的时刻：")
    d.numbers(
        [
            ("出发前选装备。", "「旅行只带一支镜头够吗」——需要在十分钟内决定买什么，且不想买错。"),
            ("日常判断。", "「整夜充电会伤电池吗」「咖啡因是助眠还是提神」——需要一个能说服自己的结论。"),
            ("写作与转述。", "需要引用别人的观点，但必须带上对方的适用条件，否则就是断章取义。"),
        ]
    )

    d.h2("2.3 我们不服务谁")
    d.bullets(
        [
            "不做全科问答：没有资料支撑的问题，产品会如实说「资料未说明」，而不是编一个答案。",
            "不做论文级检索：不做跨库、不做引用格式、不做长文综述。",
            "不做笔记工具：收藏是核对流程的副产品，不是核心功能。",
        ]
    )

    d.h2("2.4 怎么验证它有用")
    d.body(
        "我们给自己定了一个可证伪的验收动作：把「超过九成」这句话指给一个没看过原帖的人，"
        "他能否在十秒内说清「这个数字统计的是谁的照片」，并找到原句。"
        "做不到，就说明这一版简报不合格——这个测试我们已经在内部跑通，也写进了演示脚本。"
    )


def design(d: Doc):
    d.h1("产品设计", numbered="三")
    d.h2("3.1 核心闭环：五次点击")
    d.body("输入 → 简报 → 断言 → 依据 → 原帖，整个核对闭环不超过五次点击。")
    d.table(
        ["步骤", "用户动作", "产品给出什么"],
        [
            ["① 输入", "在搜索框输入问题，或从热门探索里挑一个", "几秒内生成简报，顶部显示来源数、断言数、状态分布"],
            ["② 扫读", "按「关注点」标签切换", "先看哪一类说法，由用户决定"],
            ["③ 展开", "点「查看依据」", "这条结论的原文引言、成立条件、来源定位、作者"],
            ["④ 核对", "点「打开知乎原始来源」", "原帖对应位置，完成一次真正的核对"],
            ["⑤ 留存", "收藏断言或关注作者", "进入「我的」，下次打开有更新提醒"],
        ],
        widths=[2.2, 6.6, 8.2],
    )
    d.figure(".runtime/preview-brief.png", "图 1｜简约模式：一个问题生成的简报，顶部是来源、断言与状态的数量。")

    d.h2("3.2 一张断言卡的解剖")
    d.body("每张卡只回答四个问题，多一个字都不写：")
    d.table(
        ["格子", "内容", "例子"],
        [
            ["断言", "这条结论本身", "24–200mm 覆盖超过九成"],
            ["条件", "它在什么前提下成立", "作者自己摄影初期拍摄的照片"],
            ["引文", "原话或归纳，且标明是哪一种", "「自己摄影初期拍摄的十几万张照片里，这个焦段覆盖超过九成」"],
            ["关系", "和同问题下其他说法是什么关系", "与「50–400mm 更合适」并列：条件不同，不构成矛盾"],
        ],
        widths=[2.4, 5.4, 9.2],
    )

    d.h2("3.3 四种状态")
    d.body(
        "状态不是修辞，是判定规则。它决定了「这句话能不能被当作引文使用」，也决定了产品有没有越界替答主说话。"
    )
    d.table(
        ["状态", "含义", "判定依据", "界面表现"],
        [
            ["原文陈述", "直接引自答主原话", "引文能在摘要里逐字定位", "「原文陈述」徽标 + 可复制引文"],
            ["简报归纳", "产品对该答主观点的压缩", "由 AI 或本地规则改写，非逐字", "「简报归纳」徽标 + 提示回原帖找原句"],
            ["资料未说明", "所选资料没有覆盖这一点", "检索结果中无对应表述", "显式留白，并说明「这是缺口，不是结论」"],
            ["依据待核实", "有说法但缺少可核查依据", "只有观点、无数据或来源", "标注待核实，不进入结论区"],
        ],
        widths=[3.0, 5.4, 4.6, 4.0],
    )

    d.h2("3.4 适配度与可信度")
    d.body(
        "两个指标回答两个不同的问题：适配度看「这条资料和你的问题有多贴」，可信度看「这条资料本身有多可靠」。"
        "它们都不替代核对，只是帮用户决定先看哪一条。"
    )
    d.table(
        ["指标", "含义", "怎么算", "缺失时怎么办"],
        [
            ["适配度", "与问题的贴合程度", "开放平台返回的相关度，归一化到 0–100", "显示「知乎搜索相关度」并标注来源"],
            ["可信度", "这条回答在社区里的分量", "AI 判断 40% + 评论 30% + 收藏 20% + 分享 10%", "缺失项按可用指标折算，并标注「暂无官方数据」"],
        ],
        widths=[2.6, 4.4, 6.6, 4.0],
    )
    d.body(
        "评论权重不是简单计数：我们在评论文本里单独识别「纠错」与「反驳」，被认真讨论过的回答会被上调。"
        "样本太少时，产品显示「样本较少」，而不是给出一个看起来很确定的分数。"
    )

    d.h2("3.5 两种进入方式")
    d.table(
        ["", "简约模式「原据」", "趣味模式「问塔」"],
        [
            ["适合", "想尽快拿到结论并核对的人", "想顺着一个问题往下挖的人"],
            ["形态", "搜索 → 简报 → 断言卡", "七层塔、卷轴、关键词路径"],
            ["核心交互", "点断言看依据、回原帖", "筑塔寻脉（关键词分层）、塔内典籍（回原文）、九霄问榜（从榜单进）"],
            ["共同点", "同一份数据、同一套四态规则，只是两种进入方式", ""],
        ],
        widths=[2.6, 6.6, 7.6],
    )
    d.figure(".runtime/live-tower.png", "图 2｜趣味模式「问道塔」：七层塔身对应问题的七个关键词层级，右侧是守塔人与塔内典籍。")

    d.h2("3.6 卡片正文的 AI 总结")
    d.body(
        "断言卡的正文不是固定说明文字，而是这条回答的内容总结：40–90 字，一到两句，第一句直接给结论，"
        "第二句保留最关键的理由、数字或条件。三条硬约束保证它不跑偏："
    )
    d.numbers(
        [
            ("数字必须在场。", "总结里的每个数字都要能在原摘要中找到，不得换算、不得四舍五入出新数。"),
            ("复述即失败。", "如果改写只是把问题重复一遍，判定失败，回退到本地摘要。"),
            ("失败要退回。", "改写失败时用本地规则生成「过滤后的开头两句」，并如实标注来源类型。"),
        ]
    )
    d.body(
        "同一问题的改写结果缓存 30 分钟。这既是为了省配额，也是为了让同一个问题在演示时保持稳定。"
    )

    d.h2("3.7 信息架构")
    d.table(
        ["页面", "作用", "关键交互"],
        [
            ["搜索", "入口与结果", "输入问题、生成简报、猜你想问、AI 总结开关"],
            ["简报", "结论区", "来源/断言/状态三数、关注点切换、断言卡、收藏"],
            ["关键词探索", "拆解问题", "新建探索树、自定义子词、节点隐藏/展现/删除、路径匹配帖子"],
            ["热门探索", "发现选题", "话题分类榜、相似措辞合并、点击即搜"],
            ["我的", "留存", "搜索记录、收藏、关注作者、更新提醒"],
            ["趣味模式", "另一种进入", "问道塔、筑塔寻脉、九霄问榜、塔内典籍"],
        ],
        widths=[3.2, 5.0, 8.8],
    )

    d.h2("3.8 失败时怎么办")
    d.table(
        ["场景", "产品表现"],
        [
            ["搜索无结果", "如实说明「没有找到足够资料」，给出改问建议，不编造结论"],
            ["AI 改写失败或超时", "回退到本地摘要，标注来源类型，用户无感继续可用"],
            ["可信度数据缺失", "按可用指标折算并标注，不假装数据完整"],
            ["3D 模型加载失败", "整块降级为静态画面，其余功能不受影响"],
            ["配额用尽", "提示当前为本地摘要模式，核对链路照常"],
        ],
        widths=[5.0, 12.0],
    )

    d.h2("3.9 我们不做的事")
    d.bullets(
        [
            "不抓取、不存储回答全文，只展示开放平台返回的摘要与原帖链接。",
            "不做跨平台聚合，内容边界就是知乎社区本身。",
            "不做没有出处的总结，也不把 AI 的推断伪装成答主观点。",
            "不替代原帖：所有核对的终点都是「打开知乎原始来源」。",
        ]
    )


def tech(d: Doc):
    d.h1("技术实现", numbered="四")
    d.h2("4.1 总体架构")
    d.table(
        ["层", "实现", "说明"],
        [
            ["前端", "React 19 + TypeScript + Vite + Tailwind + shadcn/ui", "27 个源文件、约 4000 行；three.js 渲染趣味模式 3D 场景"],
            ["服务端", "Node.js 单进程 HTTP 服务，零第三方依赖", "8 个文件、约 1500 行；同时托管静态资源与 /api 接口"],
            ["外部能力", "知乎开放平台：搜索、热榜、直答 Agent", "Bearer 鉴权 + 秒级时间戳；直答模型 zhida-fast-1p5"],
            ["部署", "知乎 AI Works（腾讯云 CloudBase HTTP 云函数）", "上传源码 ZIP → 平台构建 → 预览 → 审核 → 公网链接"],
            ["数据", "data/cases/*.json 内置案例 + 实时检索", "内置 4 个案例，实时结果标「知乎在线检索」，两者在界面区分"],
        ],
        widths=[2.4, 6.6, 8.2],
    )

    d.h2("4.2 一次请求的七步")
    d.numbers(
        [
            "解析问题，做关键词切分与关注点归类。",
            "调用知乎搜索，取回若干条回答摘要（含作者、赞同、评论）。",
            "归一化：统一字段、清洗 Markdown、截断残句。",
            "断句与打分：按句切分，用问题词命中、解释性、数字密度等特征给候选句打分。",
            "状态判定：判断这句话是原文陈述、简报归纳、资料未说明还是依据待核实。",
            "指标计算：适配度、可信度（含缺失项折算）。",
            "内容总结：对前两条断言调用直答改写，其余走本地摘要；结果写入 30 分钟缓存。",
        ]
    )

    d.h2("4.3 对外接口")
    d.table(
        ["接口", "方法", "作用"],
        [
            ["/api/brief?question=", "GET", "检索 → 归一化 → 断言抽取 → 状态判定 → 指标计算 → 内容总结"],
            ["/api/explore", "GET", "话题榜单（种子问题 + 相似措辞合并 + 分类）"],
            ["/api/cases", "GET", "内置案例数据"],
            ["/api/auth/zhihu/status", "GET", "知乎 OAuth 登录状态（未配置密钥时整体隐藏）"],
            ["/api/auth/zhihu/start", "GET", "跳转知乎授权页（带签名 state）"],
            ["/api/auth/zhihu/callback", "GET", "换 token、建服务端会话、回跳首页"],
            ["/api/auth/zhihu/logout", "POST", "退出登录"],
        ],
        widths=[6.4, 1.8, 8.8],
    )

    d.h2("4.4 把平台限制变成设计")
    d.body("上线过程里，四个平台约束直接塑造了产品形态。它们不是缺陷，是必须被设计吸收的事实：")
    d.table(
        ["约束", "我们实测到的", "因此怎么设计"],
        [
            ["直答并发", "2 条并发可用，3 条立刻 rate_limit_exceeded", "一次简报最多改写 2 条断言，其余本地摘要"],
            ["直答配额", "100 次/天/账号", "按 2 条/问题计算，可覆盖约 50 个问题的完整改写"],
            ["云函数超时", "默认 3 秒，一次真实检索要 6 秒", "部署配置显式写 timeout: 60，否则线上必然 200401"],
            ["响应体上限", "单次 HTTP 响应 6MB", "3D 模型切成两段，前端合并后解析（见 4.6）"],
        ],
        widths=[3.0, 7.4, 6.8],
    )

    d.h2("4.5 部署流水线")
    d.table(
        ["阶段", "动作", "产物 / 结果"],
        [
            ["本地", "vite build + 打包脚本", "dist（17.45 MB）+ 服务端 + 运行时配置，合成 14.7 MB 的 ZIP"],
            ["描述符", "脚本生成 _tmp/backend.deploy.json、cloudbaserc.json、scf_bootstrap", "平台识别为 Node HTTP 云函数，超时 60 秒"],
            ["上传", "项目页「上传源码」", "平台逐阶段回报：初始化 → 校验 → 构建 → 部署"],
            ["预览", "「预览当前版本」", "作者可见的 preview 域名，用于自测"],
            ["审核", "「发布项目」并填写审核声明", "人工审核，通过后获得正式公网域名"],
            ["公网", "审核通过", "udib5xc8z660.aiworks.site，详情页内嵌可运行"],
        ],
        widths=[2.2, 7.6, 7.4],
    )

    d.h2("4.6 五个真实故障")
    d.body("这些坑都真实发生过，每一个都记在提交历史里：")
    d.table(
        ["现象", "根因", "修复"],
        [
            ["上传被拒：部署包包含非法路径", "ZIP 条目用了反斜杠", "逐条写入并使用正斜杠条目名"],
            ["上传被拒：_tmp 必须包含 deploy.json", "打包脚本不生成平台描述符", "把三个描述符写进构建脚本，纳入版本管理"],
            ["构建步骤失败：找不到 cases.json", "校验命令写错了路径", "改为校验 data/cases 目录"],
            ["线上 200401：task timed out after 3 seconds", "云函数默认 3 秒超时", "部署配置写 timeout: 60"],
            ["线上 3D 塔消失，接口 406", "模型 6.42 MB 超过响应体 6MB 上限", "切成 5.2 MB + 1.2 MB 两段，前端 Blob 合并后解析"],
        ],
        widths=[6.0, 5.4, 5.8],
    )

    d.h2("4.7 性能基线")
    d.table(
        ["指标", "实测值", "说明"],
        [
            ["简报生成（冷）", "6.4 秒", "一次真实检索，含 2 条直答改写"],
            ["简报生成（缓存命中）", "约 1 秒", "同一问题 30 分钟内重复请求"],
            ["首页首屏", "< 1 秒", "静态资源 + 预构建产物"],
            ["3D 场景加载", "约 2 秒", "两段模型并行拉取（5.2 MB + 1.2 MB）"],
            ["构建产物", "17.45 MB", "含 3D 模型与贴图"],
        ],
        widths=[6.0, 4.0, 7.0],
    )

    d.h2("4.8 数据与安全")
    d.body(
        "平台不支持自定义环境变量，访问知乎开放平台所需的密钥只能写入部署包内的运行期配置文件——"
        "这是平台能力的边界，我们如实告知，并采取三项措施："
    )
    d.bullets(
        [
            "密钥只存在于隔离的部署产物中，不上传代码仓库；仓库里只有 .env.example。",
            "界面不暴露任何密钥；所有第三方调用都在服务端完成。",
            "比赛结束后立即在开发者后台轮换密钥，并计划改用平台侧密钥管理。",
        ]
    )
    d.body(
        "数据侧：只展示开放平台返回的摘要与原文链接，不存储全文；用户收藏与记录仅保存在本地；"
        "OAuth 已实现但未启用——没有配置应用密钥时，登录入口整体隐藏，不影响任何主流程。"
    )

    d.h2("4.9 工程规范")
    d.table(
        ["约定", "落地方式"],
        [
            ["每次改动必须提交", "写进仓库根目录的 AGENTS.md，99 次提交可逐条回溯"],
            ["每次改动必须有通过的测试", "116 个用例：52 个服务端 + 64 个前端"],
            ["类型严格", "TypeScript 严格模式，tsc --noEmit 零报错"],
            ["后端零依赖", "只用 Node 内置模块，降低部署期风险"],
            ["预构建交付", "前端在本地构建后随包发布，平台侧不装 400 多个依赖"],
        ],
        widths=[5.4, 11.6],
    )

    d.h2("4.10 第三方素材与授权")
    d.body(
        "按赛事要求「第三方素材已注明来源并符合授权要求」，下表是完整清单："
    )
    d.table(
        ["素材 / 依赖", "来源", "授权", "使用方式"],
        [
            ["three.js r187", "three.js 官方仓库", "MIT", "趣味模式的 3D 场景渲染"],
            ["Radix UI / lucide-react / tailwind-merge", "npm 开源包", "MIT", "组件、图标与样式合并"],
            ["七层塔与人物模型", "团队自行制作（Blender 建模 + 本地渲染）", "原创，可用", "问道塔、筑塔寻脉、塔内典籍"],
            ["知乎问答摘要与作者署名", "知乎开放平台搜索接口", "按平台协议使用", "只展示摘要与原文链接，不抓取、不存全文"],
            ["字体", "系统字体，未打包分发", "随系统授权", "界面文字"],
            ["刘看山官方 IP 素材", "官方素材包", "未使用", "本期未使用，避免授权歧义"],
        ],
        widths=[4.6, 4.6, 3.2, 4.6],
    )
    d.body(
        "所有第三方依赖均通过 npm 正常引入并保留原始 LICENSE；"
        "项目中没有使用任何未授权的图片、字体或 IP 素材；"
        "若后续引入官方 IP 素材，会在页面与文档中同步注明来源与授权范围。"
    )


def ecosystem(d: Doc):
    d.h1("与知乎社区生态的契合度", numbered="五")
    d.body("原据不是把知乎内容搬到站外，而是给社区内容加了一层「可核对」的入口。")
    d.body("内容资产被复用，而不是被替代。答案、评论、赞同、收藏、热榜都是简报的证据来源；产品越有用，用户回原帖的次数越多。")
    d.body("作者得到回流。每张断言卡都带作者署名与原帖入口，核对动作天然把流量送回创作者。")
    d.body("社区互动成为质量信号。评论里的纠错与反驳被单独识别并计入可信度，好答案会因为被认真讨论而更可信。")
    d.body("选题来自社区。热门探索的榜单直接来自知乎热榜与话题，不自造问题。")
    d.body("能力集成而非绕开。搜索、热榜、直答三件套都在官方能力范围内使用，Agent 只做归纳，不做事实源。")
    d.body("对社区的长期价值：把「看结论」变成「看依据」，减少一次误传，就多一分内容生态的信任。")
    d.table(
        ["对象", "得到什么", "为什么愿意继续用"],
        [
            ["读者", "十分钟的核对变成一分钟", "结论可信、出处可点"],
            ["答主", "自己的前提被完整呈现，而不是被截成一句", "流量回流到自己主页"],
            ["平台", "内容被更认真地消费，讨论质量上升", "搜索与直答能力有了新的落地场景"],
        ],
        widths=[2.6, 8.4, 6.0],
    )


def value(d: Doc):
    d.h1("场景价值", numbered="六")
    d.h2("6.1 现在就能省下的时间")
    d.body(
        "一次「选镜头」的核对，人工做需要：搜到回答（1 分钟）、读完三篇（8 分钟）、找到原句并确认条件（3 分钟）。"
        "原据把这一步压到一次提问加两三次点击。价值不在「更快看到结论」，而在「更快确认结论属于谁」。"
    )
    d.h2("6.2 怎么衡量")
    d.table(
        ["指标", "定义", "当前 / 目标"],
        [
            ["十秒核对完成率", "读者能否在 10 秒内说清数字的适用范围", "内部试读已跑通，目标 ≥ 80%"],
            ["原帖点击率", "看过简报后点开原帖的比例", "衡量「是否真的去核对」"],
            ["二次提问率", "同一会话内继续追问的比例", "衡量简报是否提供了继续探索的抓手"],
            ["缺口识别率", "「资料未说明」被正确理解的比例", "避免留白被误读成否定"],
        ],
        widths=[4.6, 7.4, 5.0],
    )


def diff(d: Doc):
    d.h1("差异化", numbered="七")
    d.table(
        ["维度", "通用 AI 搜索", "知乎直答", "原据"],
        [
            ["输出", "一段流畅的答案", "一段带引用的回答", "一组可逐条核对的断言卡"],
            ["条件", "通常被抹平", "部分给出", "每张卡独立标注适用条件"],
            ["矛盾", "被合并成一个结论", "并列但不解释", "显式标为「条件不同，不构成矛盾」"],
            ["缺口", "倾向于补全", "倾向于补全", "显式留白：资料未说明"],
            ["终点", "停在这一页", "停在这一页", "回到知乎原帖"],
        ],
        widths=[2.4, 4.6, 4.6, 5.4],
    )
    d.body(
        "我们不与直答竞争「谁答得好」，而是补上它不做的那一步：把答案拆回它可以被检验的地方。"
        "直答给出结论，原据给出结论的边界；两者可以共存，甚至可以互相链接。"
    )


def roadmap(d: Doc):
    d.h1("路线图", numbered="八")
    d.table(
        ["阶段", "时间", "目标", "交付"],
        [
            ["比赛期", "12 月", "完成公网部署与审核，补齐计划书与演示视频", "评委在任意设备上五次点击内走完核对闭环"],
            ["三个月", "2027 Q1", "接入知乎 OAuth，让收藏与关注跨设备同步", "可分享卡片：分享出去的每张卡仍能回到原帖"],
            ["半年", "2027 Q2", "建立可信度反馈闭环", "用户的「这条不对」成为下一轮信号"],
            ["更长", "2027 起", "成为搜索结果之上的一层「简报视图」", "对创作者开放「前提标签」，让答主自己声明适用条件"],
        ],
        widths=[2.2, 2.6, 6.6, 5.6],
    )
    d.body(
        "运营上围绕热榜做「本周问题的前提清单」，用真实分歧做内容；案例库持续积累，"
        "让新用户第一次打开就能看到一个完整的核对过程。"
    )


def status(d: Doc):
    d.h1("完成度与风险", numbered="九")
    d.h2("9.1 已经做完的")
    d.table(
        ["能力", "状态", "证据"],
        [
            ["真实检索生成简报", "已上线", "线上环境实测：6 个来源、6 条断言、6.4 秒"],
            ["断言四态与出处定位", "已上线", "每张卡可展开依据、跳转原帖"],
            ["AI 内容总结", "已上线", "直答改写 + 本地兜底 + 30 分钟缓存"],
            ["关键词探索树", "已上线", "多棵树、自定义子词、路径匹配帖子"],
            ["热门探索榜单", "已上线", "话题分类、相似措辞合并、点击即搜"],
            ["我的（记录/收藏/关注）", "已上线", "本地持久化 + 作者更新提醒"],
            ["趣味模式 3D 场景", "已上线", "问道塔 / 筑塔寻脉 / 九霄问榜，Blender 自制模型"],
            ["知乎 OAuth 登录", "已实现、未启用", "未配置应用密钥时整体隐藏，不阻塞主流程"],
            ["公网部署", "已上线", f"{LIVE}（详情页 {PAGE}）"],
        ],
        widths=[4.6, 3.4, 9.0],
    )

    d.h2("9.2 已知限制")
    d.bullets(
        [
            "直答配额有限，一次简报只有前 2 条走 AI 改写，其余为本地摘要。",
            "开放平台的收藏/分享数据并非每次都返回，缺失时按可用指标折算并标注。",
            "OAuth 需官方审核应用资质，本期未启用。",
            "密钥写入部署包（平台限制），赛后需轮换。",
        ]
    )

    d.h2("9.3 风险与对策")
    d.table(
        ["风险", "影响", "概率", "对策"],
        [
            ["内容版权争议", "中", "低", "只展示摘要与链接，不存全文；标注作者与出处"],
            ["AI 归纳失真", "高", "中", "数字必须可回溯；复述即判失败；失败回退本地摘要"],
            ["配额耗尽", "中", "中", "限制改写条数 + 30 分钟缓存 + 本地兜底"],
            ["密钥泄露", "高", "低", "仅存于隔离产物、不入仓库、赛后立即轮换"],
            ["审核不通过", "高", "低", "已通过一轮审核并上线；声明内容与功能保持一致"],
            ["演示现场网络异常", "中", "低", "缓存预热 + 内置案例兜底 + 录屏备份"],
        ],
        widths=[4.2, 2.0, 2.0, 8.8],
    )


def team(d: Doc):
    d.h1("团队与里程碑", numbered="十")
    d.h2("10.1 分工")
    d.table(
        ["角色", "负责", "交付物"],
        [
            ["LoneySnow（队长）", "产品定义、内容与证据链、计划书、演示", "断言语料、四态规则、计划书、路演脚本"],
            ["悟道人", "技术实现、部署、测试", "前端与后端实现、部署流水线、116 个用例"],
        ],
        widths=[4.6, 7.4, 5.0],
    )

    d.h2("10.2 里程碑")
    d.table(
        ["时间", "事项", "状态"],
        [
            ["11/26", "首次提交：AGENTS.md、MVP 设计与静态演示", "完成"],
            ["11/27–12/01", "React 重做、知乎检索接入、关键词探索树、热门探索、趣味模式 3D", "完成"],
            ["12/02", "AI Works 部署、审核通过、计划书 v1、3D 模型分片修复", "完成"],
            ["12/03–12/04", "公网链接复核、计划书定稿、演示视频录制", "进行中"],
            ["12/05 10:00", "提交窗口开启，创建参赛项目并选择赛道", "待办"],
            ["12/06", "手机流量与无痕窗口验收，修复最后一轮问题", "待办"],
            ["12/07 10:00", "提交截止，锁定版本", "待办"],
            ["12/19", "决赛：5 分钟演示 + 3 分钟问答", "待办"],
        ],
        widths=[3.0, 9.4, 4.6],
    )

    d.h2("10.3 关于 AI 协作")
    d.body(
        "本作品在实现过程中使用了 AI 编程助手，用于代码编写、文案起草与测试补全。"
        "所有产品判断、证据核验、取舍决策均由团队成员完成并留痕：仓库保留了完整的提交历史与测试记录，"
        "关键结论（如「王波的数字统计的是他自己初期的照片」）均来自对原帖的人工核对。"
        "这一披露符合赛制关于「团队独立创作、如实说明工具使用」的要求。"
    )


def appendix(d: Doc):
    d.h1("附录 A · 五分钟演示脚本", new_page=True)
    d.table(
        ["时间", "动作", "要说的那句话"],
        [
            ["0:00–0:40", "打开首页", "结论很快，前提要看清。"],
            ["0:40–1:40", "输入「旅行只带一支镜头，焦段是不是越长越好」", "两位答主给了看起来相反的答案。"],
            ["1:40–2:40", "点开「超过九成」那条断言", "这个数字统计的是他自己初期的照片，不是所有人的旅行。"],
            ["2:40–3:40", "点「打开知乎原始来源」，回到原帖", "这就是一次真正的核对。"],
            ["3:40–4:30", "切到趣味模式，展示关键词筑塔与塔内典籍", "同一份内容，另一种进入方式。"],
            ["4:30–5:00", "收尾", "我们不做什么：不抓全文、不编前提。"],
        ],
        widths=[2.6, 7.2, 7.2],
    )

    d.h1("附录 B · 数据样例")
    d.body("下面是 /api/brief 返回的一条断言（节选），字段即产品的信息模型：")
    sample = {
        "author": "王波",
        "title": "旅行摄影，只带一支镜头够吗？",
        "context": "在作者摄影初期拍摄的照片中，24–200 mm 覆盖超过九成。",
        "state": "SUMMARY",
        "adaptability": 98,
        "credibility": 86,
        "evidenceForm": "知乎开放平台搜索摘要",
        "sourceUrl": "https://www.zhihu.com/question/…/answer/…",
    }
    d.code(json.dumps(sample, ensure_ascii=False, indent=2))

    d.h1("附录 C · 术语表")
    d.table(
        ["术语", "含义"],
        [
            ["断言（claim）", "从回答中抽出的一条可独立核对的结论"],
            ["前提（condition）", "这条结论成立所依赖的对象、样本、场景或方法"],
            ["四态", "原文陈述 / 简报归纳 / 资料未说明 / 依据待核实"],
            ["适配度", "资料与问题的贴合程度，来自开放平台相关度"],
            ["可信度", "回答在社区中的分量，由 AI 判断、评论、收藏、分享加权"],
            ["简报", "围绕一个问题生成的断言卡集合"],
            ["筑塔寻脉", "趣味模式中把关键词逐层拆解为塔层的过程"],
        ],
        widths=[4.0, 13.0],
    )

    d.h1("附录 D · 参考与链接")
    d.bullets(
        [
            f"在线体验：{LIVE}",
            f"项目主页：{PAGE}",
            "知乎开放平台 OAuth 文档：https://developer.zhihu.com/docs?key=zhihu_oauth_integrated",
            "2026 知乎黑客松第三期：https://www.zhihu.com/hackathon?activity_code=zhihu_hackathon_2026_p3",
        ]
    )


def main():
    d = Doc()
    cover(d)
    toc(d)
    summary(d)
    problem(d)
    users(d)
    design(d)
    tech(d)
    ecosystem(d)
    value(d)
    diff(d)
    roadmap(d)
    status(d)
    team(d)
    appendix(d)
    d.save()


if __name__ == "__main__":
    main()
