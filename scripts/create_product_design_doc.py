from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.table import WD_CELL_VERTICAL_ALIGNMENT, WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor
from pathlib import Path


OUT = Path(__file__).resolve().parent.parent / "前提 MVP 产品设计文档.docx"


def set_cell_shading(cell, fill):
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = tc_pr.find(qn("w:shd"))
    if shd is None:
        shd = OxmlElement("w:shd")
        tc_pr.append(shd)
    shd.set(qn("w:fill"), fill)


def set_cell_borders(cell, color="D9D9D9"):
    tc = cell._tc
    tc_pr = tc.get_or_add_tcPr()
    borders = tc_pr.first_child_found_in("w:tcBorders")
    if borders is None:
        borders = OxmlElement("w:tcBorders")
        tc_pr.append(borders)
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        tag = "w:" + edge
        element = borders.find(qn(tag))
        if element is None:
            element = OxmlElement(tag)
            borders.append(element)
        element.set(qn("w:val"), "single")
        element.set(qn("w:sz"), "4")
        element.set(qn("w:space"), "0")
        element.set(qn("w:color"), color)


def set_cell_text(cell, text, bold=False, color="000000"):
    cell.text = ""
    paragraph = cell.paragraphs[0]
    paragraph.paragraph_format.space_after = Pt(2)
    run = paragraph.add_run(text)
    run.bold = bold
    run.font.name = "Microsoft YaHei"
    run._element.rPr.rFonts.set(qn("w:eastAsia"), "Microsoft YaHei")
    run.font.size = Pt(9.5)
    run.font.color.rgb = RGBColor.from_string(color)
    cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER


def add_table(doc, headers, rows, widths=None):
    table = doc.add_table(rows=1, cols=len(headers))
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.style = "Table Grid"
    for i, header in enumerate(headers):
        cell = table.rows[0].cells[i]
        set_cell_text(cell, header, bold=True, color="FFFFFF")
        set_cell_shading(cell, "44546A")
        set_cell_borders(cell)
    for row in rows:
        cells = table.add_row().cells
        for i, value in enumerate(row):
            set_cell_text(cells[i], value)
            set_cell_shading(cells[i], "F7F9FB" if len(table.rows) % 2 == 0 else "FFFFFF")
            set_cell_borders(cells[i])
    if widths:
        for row in table.rows:
            for i, width in enumerate(widths):
                row.cells[i].width = Cm(width)
    doc.add_paragraph().paragraph_format.space_after = Pt(2)
    return table


def add_bullet(doc, text):
    p = doc.add_paragraph(style="List Bullet")
    p.paragraph_format.space_after = Pt(3)
    p.add_run(text)


def add_body(doc, text):
    p = doc.add_paragraph(text)
    p.paragraph_format.space_after = Pt(6)
    p.paragraph_format.line_spacing = 1.15
    return p


doc = Document()
section = doc.sections[0]
section.top_margin = Cm(2.1)
section.bottom_margin = Cm(2.0)
section.left_margin = Cm(2.2)
section.right_margin = Cm(2.2)

styles = doc.styles
styles["Normal"].font.name = "Microsoft YaHei"
styles["Normal"]._element.rPr.rFonts.set(qn("w:eastAsia"), "Microsoft YaHei")
styles["Normal"].font.size = Pt(10.5)
for name, size in (("Title", 22), ("Heading 1", 15), ("Heading 2", 12)):
    style = styles[name]
    style.font.name = "Microsoft YaHei"
    style._element.rPr.rFonts.set(qn("w:eastAsia"), "Microsoft YaHei")
    style.font.size = Pt(size)
    style.font.bold = True
    style.font.color.rgb = RGBColor(0, 0, 0)

title = doc.add_paragraph(style="Title")
title.alignment = WD_ALIGN_PARAGRAPH.CENTER
title.add_run("前提 MVP 产品设计文档")
subtitle = doc.add_paragraph()
subtitle.alignment = WD_ALIGN_PARAGRAPH.CENTER
subtitle.paragraph_format.space_after = Pt(16)
run = subtitle.add_run("版本 0.1  ·  面向知乎黑客松的第一版产品范围")
run.font.name = "Microsoft YaHei"
run._element.rPr.rFonts.set(qn("w:eastAsia"), "Microsoft YaHei")
run.font.size = Pt(10)
run.font.color.rgb = RGBColor(89, 89, 89)

add_body(doc, "本产品将知乎问题下的多位回答整理成一份可回到原文核对的知识简报，帮助用户看清每条结论是谁提出的、适用于什么条件，以及证据位于哪里。MVP 不追求覆盖所有问题，而是先跑通一个可信、可演示、可复核的核心闭环。")

doc.add_heading("1 产品定位", level=1)
add_body(doc, "前提不是普通的 AI 总结工具，而是一个带证据边界的回答整理工具。它把分散的知乎回答拆成独立断言，保留作者、条件和原文链接，并明确区分原文陈述、简报归纳、资料未说明和依据待核实。")

doc.add_heading("2 MVP 目标", level=1)
add_bullet(doc, "让用户在 30 秒内理解产品解决什么问题。")
add_bullet(doc, "让用户从一个固定案例中看懂结论、条件和原文依据。")
add_bullet(doc, "让评委可以点击结论回到知乎原回答进行核对。")
add_bullet(doc, "在没有 API 密钥时仍能完整演示；有接口条件时再接入一个非预置问题。")

doc.add_heading("3 目标用户与首个场景", level=1)
add_body(doc, "首批用户是准备旅行、正在选择镜头的摄影爱好者。首个案例围绕“只带一支镜头，怎么选”展开，通过两位答主对焦段、重量和使用场景的不同描述，展示观点如何被拆解、核对和比较。")

doc.add_heading("4 核心用户路径", level=1)
add_table(doc, ["步骤", "用户动作", "产品反馈"], [
    ("1", "打开首页并输入问题，或选择已整理案例", "明确显示预置案例与在线生成模式"),
    ("2", "点击生成简报或打开案例", "展示检索、拆解、核对、整理等进度"),
    ("3", "浏览断言卡并切换关注点", "按焦段、重量、场景等维度筛选或排序"),
    ("4", "点击一条结论", "展开依据面板，显示原句、条件和作者"),
    ("5", "打开原文链接核对", "回到知乎回答，保留来源和上下文"),
], widths=[1.2, 5.0, 9.0])

doc.add_heading("5 主要功能", level=1)
add_table(doc, ["功能", "MVP 范围", "优先级"], [
    ("首页", "产品说明、问题输入、生成按钮、已整理案例入口", "P0"),
    ("固定案例简报", "问题、来源、断言卡、关注点标签和生成时间", "P0"),
    ("断言卡", "作者、结论、适用条件、断言类型、状态和原文入口", "P0"),
    ("证据面板", "原句、上下文摘要、来源链接和定位信息", "P0"),
    ("可信状态", "QUOTE、SUMMARY、UNSTATED、UNVERIFIED 四种状态", "P0"),
    ("失败反馈", "权限不足、正文不可用、无法定位、超时等原因", "P0"),
    ("在线生成", "接入一个真实问题，作为固定案例之外的增强能力", "P1"),
    ("响应式布局", "桌面侧栏布局，手机纵向阅读和展开证据", "P0"),
], widths=[3.2, 9.0, 2.0])

doc.add_heading("6 页面结构", level=1)
doc.add_heading("首页", level=2)
add_bullet(doc, "一句话说明：把知乎回答整理成可核对的知识简报。")
add_bullet(doc, "问题输入框和“生成简报”按钮。")
add_bullet(doc, "“打开已整理案例”入口，并明确标记为预置内容。")

doc.add_heading("简报页", level=2)
add_bullet(doc, "顶部显示原始问题、模式、来源数量和更新时间。")
add_bullet(doc, "中部显示关注点标签和断言卡列表。")
add_bullet(doc, "侧栏或抽屉显示证据面板；手机端改为纵向展开。")
add_bullet(doc, "原文无法确认时，只显示摘要、失败原因或链接，不冒称为原文高亮。")

doc.add_heading("7 内容与可信边界", level=1)
add_body(doc, "每条断言必须独立保存作者、来源、对象、样本、场景、指标、条件和证据位置。不同答主的型号、数字、体验和限定条件不能拼接。数值陈述与主观体验分开呈现；用户没有提到的具体时长、预算或型号，不由系统自行补充。")
add_table(doc, ["状态", "含义", "展示方式"], [
    ("QUOTE", "原文可精确定位", "可展示原句和来源位置"),
    ("SUMMARY", "在证据范围内的简报归纳", "展示归纳内容及支撑依据"),
    ("UNSTATED", "本次取得的资料没有说明", "只展示与用户问题相关的缺口"),
    ("UNVERIFIED", "来源、位置或语义仍待核实", "隐藏候选结论并说明原因"),
], widths=[2.6, 7.0, 4.0])

doc.add_heading("8 明确不做", level=1)
add_bullet(doc, "不做热榜和全站内容浏览。")
add_bullet(doc, "不做跨平台采集、复杂历史版本和人工审核后台。")
add_bullet(doc, "不做多轮追问、学习路径和复杂数据可视化。")
add_bullet(doc, "不为了展示效果伪造实时 API 结果或原文高亮。")

doc.add_heading("9 MVP 验收标准", level=1)
add_bullet(doc, "独立设备可以打开首页和固定案例。")
add_bullet(doc, "用户能在 30 秒内理解产品用途并进入案例。")
add_bullet(doc, "点击核心结论后，可以看到作者、适用条件和对应原文。")
add_bullet(doc, "“超过九成”明确指向答主本人摄影初期的照片，不能扩大为所有用户。")
add_bullet(doc, "50–400 mm 镜头重量只关联对应答主，不与另一位答主的结论拼接。")
add_bullet(doc, "用户未提到徒步时，不显示“八小时徒步体验”等无依据缺口。")
add_bullet(doc, "固定案例、在线生成和失败状态均有清晰标识。")

doc.add_heading("10 后续迭代顺序", level=1)
add_body(doc, "先完成固定案例和证据链，再接通一个非预置问题，随后通过 1–2 名未看过案例的用户试读来修正误读。只有核心页面、公网访问和引用核验稳定后，再考虑第二个案例、更多模板和更复杂的自动化。")

doc.core_properties.title = "前提 MVP 产品设计文档"
doc.core_properties.subject = "知乎黑客松 MVP 产品范围与核心功能"
doc.core_properties.author = "LoneySnow"
doc.save(OUT)
print(OUT)
