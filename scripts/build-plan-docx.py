# -*- coding: utf-8 -*-
"""生成《原据》参赛产品说明计划书（docx）。"""
from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor

INK = RGBColor(0x1A, 0x1A, 0x2E)
MUTED = RGBColor(0x5B, 0x5B, 0x70)
ACCENT = RGBColor(0x3B, 0x34, 0xB6)
ACCENT_SOFT = RGBColor(0x8B, 0x85, 0xE8)
BODY_FONT = "微软雅黑"


def set_font(run, size=10.5, bold=False, color=INK, eastasia=BODY_FONT):
    run.font.name = BODY_FONT
    run.font.size = Pt(size)
    run.font.bold = bold
    run.font.color.rgb = color
    rpr = run._element.get_or_add_rPr()
    rfonts = rpr.find(qn("w:rFonts"))
    if rfonts is None:
        rfonts = OxmlElement("w:rFonts")
        rpr.append(rfonts)
    rfonts.set(qn("w:eastAsia"), eastasia)
    rfonts.set(qn("w:ascii"), BODY_FONT)
    rfonts.set(qn("w:hAnsi"), BODY_FONT)


def shade(cell, hex_color):
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), hex_color)
    tc_pr.append(shd)


def cell_text(cell, text, size=9.5, bold=False, color=INK):
    cell.text = ""
    para = cell.paragraphs[0]
    para.paragraph_format.space_before = Pt(2)
    para.paragraph_format.space_after = Pt(2)
    para.paragraph_format.line_spacing = 1.15
    set_font(para.add_run(text), size=size, bold=bold, color=color)


def no_split_rows(table, repeat_header=True):
    for index, row in enumerate(table.rows):
        tr_pr = row._tr.get_or_add_trPr()
        cant = OxmlElement("w:cantSplit")
        tr_pr.append(cant)
        if index == 0 and repeat_header:
            header = OxmlElement("w:tblHeader")
            tr_pr.append(header)


def add_table(doc, headers, rows, widths=None, header_fill="EDEBFB"):
    table = doc.add_table(rows=1, cols=len(headers))
    table.style = "Table Grid"
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False
    for index, head in enumerate(headers):
        cell = table.rows[0].cells[index]
        cell_text(cell, head, size=9.5, bold=True, color=ACCENT)
        shade(cell, header_fill)
    for row in rows:
        cells = table.add_row().cells
        for index, value in enumerate(row):
            cell_text(cells[index], value)
    if widths:
        for row in table.rows:
            for index, width in enumerate(widths):
                row.cells[index].width = Cm(width)
    no_split_rows(table)
    doc.add_paragraph().paragraph_format.space_after = Pt(2)
    return table


def heading(doc, text, level=1):
    para = doc.add_paragraph()
    fmt = para.paragraph_format
    if level == 1:
        fmt.space_before = Pt(16)
        fmt.space_after = Pt(6)
        set_font(para.add_run(text), size=15, bold=True, color=ACCENT)
        line = doc.add_paragraph()
        line.paragraph_format.space_before = Pt(0)
        line.paragraph_format.space_after = Pt(8)
        p_pr = line._p.get_or_add_pPr()
        borders = OxmlElement("w:pBdr")
        bottom = OxmlElement("w:bottom")
        bottom.set(qn("w:val"), "single")
        bottom.set(qn("w:sz"), "8")
        bottom.set(qn("w:color"), "D6D3F5")
        borders.append(bottom)
        p_pr.append(borders)
    else:
        fmt.space_before = Pt(10)
        fmt.space_after = Pt(4)
        fmt.keep_with_next = True
        set_font(para.add_run(text), size=11.5, bold=True, color=INK)
    return para


def body(doc, text, size=10.5, color=INK, space_after=6, indent_first=False):
    para = doc.add_paragraph()
    para.paragraph_format.space_after = Pt(space_after)
    para.paragraph_format.line_spacing = 1.55
    if indent_first:
        para.paragraph_format.first_line_indent = Cm(0.74)
    set_font(para.add_run(text), size=size, color=color)
    return para


def lead(doc, label, text):
    para = doc.add_paragraph()
    para.paragraph_format.space_after = Pt(6)
    para.paragraph_format.line_spacing = 1.55
    set_font(para.add_run(label), size=10.5, bold=True, color=ACCENT)
    set_font(para.add_run(text), size=10.5, color=INK)
    return para


def bullet(doc, text, size=10.5):
    para = doc.add_paragraph(style="List Bullet")
    para.paragraph_format.space_after = Pt(3)
    para.paragraph_format.line_spacing = 1.5
    for run in para.runs:
        run.text = ""
    set_font(para.add_run(text), size=size)
    return para


def quote_block(doc, text):
    para = doc.add_paragraph()
    fmt = para.paragraph_format
    fmt.left_indent = Cm(0.6)
    fmt.space_before = Pt(4)
    fmt.space_after = Pt(8)
    fmt.line_spacing = 1.5
    p_pr = para._p.get_or_add_pPr()
    borders = OxmlElement("w:pBdr")
    left = OxmlElement("w:left")
    left.set(qn("w:val"), "single")
    left.set(qn("w:sz"), "18")
    left.set(qn("w:space"), "8")
    left.set(qn("w:color"), "8B85E8")
    borders.append(left)
    p_pr.append(borders)
    set_font(para.add_run(text), size=10, color=MUTED)
    return para


def page_break(doc):
    doc.add_paragraph().add_run().add_break(WD_BREAK.PAGE)


def add_page_number(section):
    paragraph = section.footer.paragraphs[0]
    paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
    set_font(paragraph.add_run("原据 ｜ 产品说明计划书 ｜ "), size=8, color=MUTED)
    run = paragraph.add_run()
    fld = OxmlElement("w:fldSimple")
    fld.set(qn("w:instr"), "PAGE")
    run._element.addnext(fld)
    set_font(paragraph.add_run(""), size=8, color=MUTED)


doc = Document()
section = doc.sections[0]
section.page_width = Cm(21)
section.page_height = Cm(29.7)
section.left_margin = Cm(2.3)
section.right_margin = Cm(2.3)
section.top_margin = Cm(2.2)
section.bottom_margin = Cm(2.0)

normal = doc.styles["Normal"]
normal.font.name = BODY_FONT
normal.font.size = Pt(10.5)
normal.element.rPr.rFonts.set(qn("w:eastAsia"), BODY_FONT)

# ---------------- 封面 ----------------
spacer = doc.add_paragraph()
spacer.paragraph_format.space_before = Pt(48)

kicker = doc.add_paragraph()
kicker.paragraph_format.space_after = Pt(18)
set_font(kicker.add_run("2026 知乎黑客松 · 第三期 · 产品说明计划书"), size=10, color=MUTED)

title = doc.add_paragraph()
title.paragraph_format.space_after = Pt(4)
set_font(title.add_run("原据"), size=44, bold=True, color=INK)

subtitle = doc.add_paragraph()
subtitle.paragraph_format.space_after = Pt(14)
set_font(subtitle.add_run("结论很快，前提要看清。"), size=17, bold=True, color=ACCENT)

intro = doc.add_paragraph()
intro.paragraph_format.space_after = Pt(26)
intro.paragraph_format.line_spacing = 1.6
set_font(intro.add_run("一个把知乎搜索结果还原成「可回到原文核对」的简报的工具。"), size=11.5, color=MUTED)

meta_rows = [
    ("参赛赛道", "AI × 知识与探索"),
    ("作品形态", "网页应用（简约模式「原据」／趣味模式「问塔」）"),
    ("在线体验", "https://www.zhihu.com/project/detail/150850"),
    ("技术栈", "React 19 + TypeScript + Vite ／ Node.js 零依赖服务 ／ 知乎开放能力"),
    ("团队", "LoneySnow（队长）、悟道人"),
    ("版本／日期", "v1.0 ／ 2026 年 12 月 2 日"),
]
meta = doc.add_table(rows=0, cols=2)
meta.autofit = False
for key, value in meta_rows:
    cells = meta.add_row().cells
    cell_text(cells[0], key, size=9.5, bold=True, color=MUTED)
    cell_text(cells[1], value, size=9.5)
    cells[0].width = Cm(3.2)
    cells[1].width = Cm(13.0)

page_break(doc)

# ---------------- 摘要 ----------------
heading(doc, "摘要")
body(doc, "原据把「一个问题的搜索结果」变成「一份可以逐条核对的简报」。用户输入问题后，产品从知乎检索多位答主的回答，把每一条结论拆成一张断言卡：谁说的、在什么条件下成立、依据是什么、资料是否支持它。每张卡带一个状态：原文陈述、简报归纳、资料未说明、依据待核实。点开任何一张卡，都能顺着「查看依据 → 打开知乎原始来源」回到原帖的对应位置。")
quote_block(doc, "它要解决的问题是：结论越来越快，前提越来越少。")
body(doc, "产品的全部设计都围绕一个动作展开——核对。搜索给的是答案，原据给的是「这个答案凭什么成立」。为此我们宁愿在界面上留下空白：资料没提到的，就标成「资料未说明」，而不是替答主补一句。")

add_table(
    doc,
    ["三个数字", "含义"],
    [
        ("6.4 秒 / 6 个来源 / 6 条断言", "一次真实问题（手机整夜充电是否伤电池）在线检索与简报生成的实测结果"),
        ("4 种可核对状态", "原文陈述、简报归纳、资料未说明、依据待核实——每一句话都能被定位"),
        ("94 次提交 / 116 个自动化用例", "11 月 26 日首次提交，12 月 2 日公网可用；每次改动都提交并跑测试，可逐条回溯"),
    ],
    widths=[5.4, 10.8],
)

# ---------------- 一 创作思路 ----------------
heading(doc, "一、创作思路")

heading(doc, "1.1 起点：两个都对的答案，拼在一起就错了", 2)
body(doc, "起初我们想做一个「帮人少走弯路」的问答助手。真正让我们改方向的，是一个再普通不过的问题：旅行只带一支镜头，焦段是不是越长越好？")
body(doc, "知乎上有两位答主给了看起来矛盾的答案。一位说 24–200mm 足够，理由是「自己摄影初期拍摄的十几万张照片里，这个焦段覆盖超过九成」；另一位说 50–400mm 更合适，代价是「重量超过 1 kg，普通旅行带着偏重」。")
body(doc, "两个答案都对。错的是把它们拼在一起：如果有人把「超过九成」直接说成「旅行覆盖九成」，这个数字就从「某位答主自己的照片统计」变成了「所有人的通用结论」——一句听起来很有说服力、却张冠李戴的话。")
body(doc, "这类错误不需要谁来撒谎，只需要有人省略一句前提。而 AI 恰恰最擅长省略前提：它把不同人的条件抹平，输出一段流畅、自信、无法核对的结论。")

heading(doc, "1.2 判断：机会不在「答案」，在「前提」", 2)
body(doc, "由此我们确定了三件事：")
bullet(doc, "答案已经过剩，稀缺的是「这个答案在什么条件下成立」。")
bullet(doc, "用户真正想知道的不是「谁对」，而是「我该信哪一句、信到什么程度」。")
bullet(doc, "可信度不是打分打出来的，是「能不能一键回到原句」决定的。")

heading(doc, "1.3 三条产品原则", 2)
lead(doc, "没有原文，不下断言。", "任何一条结论都必须能落到某个答主的某段话上，否则不进简报。")
lead(doc, "是归纳就要说是归纳。", "产品自己总结的句子，必须和答主原话分开标注，绝不混为一谈。")
lead(doc, "缺口要显性化。", "「资料未说明」不是失败，是产品给出的信息——它告诉用户这里没有证据，而不是替答主编一个。")

heading(doc, "1.4 命名", 2)
body(doc, "「原据」取「回到原初的依据」；趣味模式的「问塔」取「一层一层问下去」。两个名字对应同一件事：把结论拆回它可以被检验的地方。")

# ---------------- 二 产品设计 ----------------
heading(doc, "二、产品设计")

heading(doc, "2.1 核心闭环：输入 → 简报 → 断言 → 核对", 2)
body(doc, "① 输入问题（或从热门探索里挑一个）；② 几秒内生成简报，顶部显示来源数、断言数、状态分布；③ 按「关注点」切换，先看哪一类说法由用户决定；④ 点「查看依据」，看这段结论的原文引言、成立条件、来源定位；⑤ 点「打开知乎原始来源」，回原帖核对。整个闭环不超过五次点击。")

heading(doc, "2.2 断言卡与四种状态", 2)
add_table(
    doc,
    ["状态", "含义", "界面表现"],
    [
        ("原文陈述", "这句话能在答主原文里逐字找到", "可直接引用，附原文位置"),
        ("简报归纳", "由产品从原文归纳而来，不是原话", "标注「简报归纳」，提示需回原帖找原句"),
        ("资料未说明", "这个问题在现有资料里没有答案", "显性留白，不做推测"),
        ("依据待核实", "有说法但缺少可核查依据", "标为线索，不计入结论"),
    ],
    widths=[3.0, 7.2, 6.0],
)
body(doc, "四种状态不只是标签，它们决定了这句话能不能被当作结论使用。一条「资料未说明」被如实标出来，比十条编出来的答案更有价值。")

heading(doc, "2.3 两个指标：适配度与可信度", 2)
body(doc, "适配度衡量「这条结果和问题的贴合程度」，直接来自知乎搜索相关度；可信度衡量「这条说法有多站得住」，由四类信号加权：AI 判断 40%、评论反馈 30%、收藏 20%、分享 10%。评论一栏专门识别纠错与反驳，而不是简单看数量。")
body(doc, "当某个信号缺失（开放平台并不总是返回收藏与分享数），我们不补零、不猜，而是标注「暂无官方数据」，并按剩余可用指标重新折算权重——宁可让分数保守，也不让它虚假地精确。")

heading(doc, "2.4 两种模式：一份内容，两种进入方式", 2)
lead(doc, "简约模式（原据）", "为「快速核对」而设计，五个页面：搜索（生成简报）、关键词探索（把一个问题拆成关键词树，节点可隐藏、可删除、可自定义下一层，点节点看完整路径关联的帖子）、热门探索（按话题看榜单，点一条问题直接带入搜索）、我的（搜索记录、收藏、关注的作者与更新提醒）、AI 助手（只在有依据时引用来源，没有依据会明确写「未找到相关文章，答案由 AI 思考而成」）。")
lead(doc, "趣味模式（问塔）", "为「愿意多问一层」的用户而设计，三个场景：问道塔（七层塔身，输入问题后书卷飞出，可阅原帖、收典籍）、筑塔寻脉（把关键词逐层搭成塔，回退改选会分出新塔，塔内典籍即相关帖子）、九霄问榜（九层塔对应榜单，点问题回到问道塔继续问）。塔、藏书阁与人物均为 Blender 自制模型，不是贴图拼贴。")

heading(doc, "2.5 卡片正文：每句话都要经得起追问", 2)
body(doc, "断言卡的正文不是固定说明文字，而是这条回答的内容总结：40–90 字，一到两句，第一句直接给结论，第二句保留最关键的理由、数字或条件。三条硬约束保证它不跑偏：总结里的数字必须能在原摘要中找到，不得换算；如果改写只是在复述问题，就判定失败；改写失败时回退到本地摘录（过滤后的开头两句），并如实标注来源类型。同一问题的改写结果缓存 30 分钟，避免重复消耗配额。")

heading(doc, "2.6 我们不做什么", 2)
bullet(doc, "不抓取、不存储回答全文，只展示开放平台返回的摘要与原帖链接。")
bullet(doc, "不做跨平台聚合，内容边界就是知乎社区本身。")
bullet(doc, "不做没有出处的总结，也不把 AI 的推断伪装成答主观点。")
bullet(doc, "不替代原帖：所有核对的终点都是「打开知乎原始来源」。")

# ---------------- 三 技术 ----------------
heading(doc, "三、技术实现方案")

heading(doc, "3.1 总体架构", 2)
add_table(
    doc,
    ["层", "实现", "说明"],
    [
        ("前端", "React 19 + TypeScript + Vite + Tailwind + shadcn/ui", "39 个源文件、约 5300 行；three.js 渲染趣味模式 3D 场景"),
        ("服务端", "Node.js 单进程 HTTP 服务，零第三方依赖", "约 1500 行；同时托管前端静态资源与 /api 接口，一条命令启动"),
        ("外部能力", "知乎开放平台：搜索、热榜、直答 Agent", "Bearer 鉴权 + 秒级时间戳；直答模型 zhida-fast-1p5"),
        ("部署", "知乎 AI Works（CloudBase HTTP 云函数）", "上传源码 ZIP → 平台构建 → 预览 → 审核 → 公网链接"),
        ("数据", "data/cases/*.json 内置案例 + 实时检索", "内置 4 个案例，实时结果为「知乎在线检索」，两者在界面区分"),
    ],
    widths=[2.4, 7.2, 6.6],
)

heading(doc, "3.2 关键接口", 2)
add_table(
    doc,
    ["接口", "作用"],
    [
        ("GET /api/brief?question=", "检索 → 归一化 → 断言抽取 → 状态判定 → 指标计算 → 内容总结"),
        ("GET /api/explore", "话题榜单（种子问题 + 相似措辞合并 + 分类）"),
        ("GET /api/cases", "内置案例数据"),
        ("GET /api/auth/zhihu/status / start / callback", "知乎 OAuth 登录（未配置密钥时整体隐藏，不影响主流程）"),
        ("POST /api/auth/zhihu/logout", "退出登录"),
    ],
    widths=[7.4, 8.8],
)

heading(doc, "3.3 把平台的限制变成设计的一部分", 2)
body(doc, "接入知乎直答后我们很快遇到两件事：直答接口对同一账号有严格的频率限制（实测 2 条并发可用，3 条即被拒），配额只有每天 100 次；而云函数默认超时只有 3 秒，一次真实检索却要 6 秒。这两个约束直接塑造了产品形态：")
bullet(doc, "只对一次简报的前 2 条断言做 AI 改写，其余走本地摘要——按 100 次/天计算，可覆盖约 50 个问题的完整改写。")
bullet(doc, "改写结果缓存 30 分钟，同一问题二次请求从 10 秒降到 1 秒级。")
bullet(doc, "部署配置把云函数超时提高到 60 秒，否则搜索类接口必然超时——这是本地跑得通、线上却「看起来坏了」的典型陷阱。")

heading(doc, "3.4 工程质量", 2)
body(doc, "项目从第一天就立了规矩（写在仓库的 AGENTS.md 里）：每次改动必须提交，每次改动必须有通过的测试。结果是 94 次提交、116 个自动化用例（52 个服务端用例 + 64 个前端用例）、TypeScript 严格模式零报错。前端预构建后随包发布，平台侧不安装 400 多个依赖，把「构建失败」这个最大的上线风险压到最低。")

heading(doc, "3.5 数据与安全", 2)
body(doc, "平台不支持自定义环境变量，访问知乎开放平台所需的密钥只能写入部署包内的运行期配置文件——这是平台能力的边界，我们如实告知并采取三项措施：密钥仅存在于隔离的部署产物中，不上传代码仓库；界面不暴露任何密钥；比赛结束后立即在开发者后台轮换密钥。产品只展示开放平台返回的摘要与原文链接，不存储全文，AI 生成的句子全部带标注。")

# ---------------- 四 生态 ----------------
heading(doc, "四、与知乎社区生态的契合度")
body(doc, "原据不是把知乎内容搬到站外，而是给社区内容加了一层「可核对」的入口。")
lead(doc, "内容资产被复用，而不是被替代。", "答案、评论、赞同、收藏、热榜都是简报的证据来源；产品越有用，用户回原帖的次数越多。")
lead(doc, "作者得到回流。", "每张断言卡都带作者署名与原帖入口，核对动作天然把流量送回创作者。")
lead(doc, "社区互动成为质量信号。", "评论里的纠错与反驳被单独识别并计入可信度，好答案会因为被认真讨论而更可信。")
lead(doc, "选题来自社区。", "热门探索的榜单直接来自知乎热榜与话题，不自造问题。")
lead(doc, "能力集成而非绕开。", "搜索、热榜、直答三件套都在官方能力范围内使用，Agent 只做归纳，不做事实源。")
lead(doc, "对社区的长期价值。", "把「看结论」变成「看依据」，减少一次误传，就多一分内容生态的信任。")

# ---------------- 五 场景价值 ----------------
heading(doc, "五、场景价值")
heading(doc, "5.1 谁在用", 2)
bullet(doc, "做消费决策的人：买镜头、买耳机、换手机，需要知道「这个结论对谁成立」。")
bullet(doc, "做健康与生活判断的人：咖啡因、睡眠、充电习惯，答案多、分歧大、试错成本高。")
bullet(doc, "写东西的人：需要可引用的原句和出处，而不是二手转述。")
heading(doc, "5.2 改变了什么", 2)
body(doc, "过去核对一条结论要打开三四个回答、翻到对应段落、自己判断谁在说什么；现在是一次点击。以演示问题为例：从输入到拿到 6 个来源、6 条断言、每条都带状态与出处的简报，耗时 6.4 秒。核对成本从「十分钟」降到「一分钟」，这是产品存在的全部理由。")
heading(doc, "5.3 边界", 2)
body(doc, "它不回答「哪个更好」，只回答「谁在什么条件下说了什么、依据是什么」。判断仍然留给用户——这不是能力不足，是产品立场。")

# ---------------- 六 落地 ----------------
heading(doc, "六、落地设想")
lead(doc, "比赛期（12 月）", "完成公网部署与审核，补齐产品说明计划书与演示视频，保证评委在任意设备上五次点击内走完核对闭环。")
lead(doc, "三个月内", "接入知乎 OAuth，让「我的收藏 / 关注作者更新」跨设备同步；把简报做成可分享卡片，分享出去的每张卡仍能回到原帖；建立可信度的反馈闭环，让用户的「这条不对」成为下一轮的信号。")
lead(doc, "更长一点", "成为搜索结果之上的一层「简报视图」：同一个问题，先看分歧在哪、各自的前提是什么，再决定读哪几篇。对创作者开放「前提标签」，让答主自己声明适用条件。")
lead(doc, "运营", "围绕热榜做「本周问题的前提清单」，用真实分歧做内容；案例库持续积累，让新用户第一次打开就能看到一个完整的核对过程。")
lead(doc, "风险与对策", "内容版权——只展示摘要与链接，不存储全文；AI 幻觉——数字必须可回溯、失败即回退、无依据必须声明；配额——限制改写条数并缓存；密钥——赛后轮换。")

# ---------------- 七 完成度 ----------------
heading(doc, "七、完成度与演示")
heading(doc, "7.1 已经做完的", 2)
add_table(
    doc,
    ["能力", "状态", "证据"],
    [
        ("真实检索生成简报", "已上线", "线上环境实测：6 个来源、6 条断言、6.4 秒"),
        ("断言四态与出处定位", "已上线", "每张卡可展开依据、跳转原帖"),
        ("AI 内容总结", "已上线", "直答改写 + 本地兜底 + 30 分钟缓存"),
        ("关键词探索树", "已上线", "多棵树、自定义子词、路径匹配帖子"),
        ("热门探索榜单", "已上线", "话题分类、相似措辞合并、点击即搜"),
        ("我的（记录/收藏/关注）", "已上线", "本地持久化 + 作者更新提醒"),
        ("趣味模式 3D 场景", "已上线", "问道塔 / 筑塔寻脉 / 九霄问榜，Blender 自制模型"),
        ("知乎 OAuth 登录", "已实现、未启用", "未配置应用密钥时整体隐藏，不阻塞主流程"),
        ("公网部署", "已发布、审核中", "AI Works 云函数部署成功，预览环境已验证"),
    ],
    widths=[5.2, 3.6, 7.4],
)

heading(doc, "7.2 五分钟演示脚本", 2)
bullet(doc, "0:00–0:40 打开首页，说明一句话价值：结论很快，前提要看清。")
bullet(doc, "0:40–1:40 输入「旅行只带一支镜头，焦段是不是越长越好」，展示两位答主的相反结论。")
bullet(doc, "1:40–2:40 点开「超过九成」那条断言，展示状态标注与原文引言，说明「这是某位答主自己的照片统计」。")
bullet(doc, "2:40–3:40 点「打开知乎原始来源」，回到原帖对应位置，完成一次真正的核对。")
bullet(doc, "3:40–4:30 切到趣味模式，展示关键词筑塔与塔内典籍，说明「同一份内容，另一种进入方式」。")
bullet(doc, "4:30–5:00 收尾：不做什么（不抓全文、不编前提），以及下一步。")

heading(doc, "7.3 已知限制", 2)
bullet(doc, "直答配额有限，一次简报只有前 2 条走 AI 改写，其余为本地摘录。")
bullet(doc, "开放平台的收藏/分享数据并非每次都返回，缺失时按可用指标折算并标注。")
bullet(doc, "OAuth 需官方审核应用资质，本期未启用。")

# ---------------- 八 里程碑 ----------------
heading(doc, "八、里程碑与分工")
add_table(
    doc,
    ["时间", "事项", "负责人"],
    [
        ("12/02", "完成 AI Works 部署、审核提交、计划书初稿", "技术 / 产品"),
        ("12/03–12/04", "公网链接复核、计划书定稿、演示视频录制", "产品 / 技术"),
        ("12/05 10:00", "提交窗口开启，创建参赛项目并选择赛道", "队长"),
        ("12/06", "用手机流量与无痕窗口验收，修复最后一轮问题", "技术"),
        ("12/07 10:00", "提交截止，锁定版本", "队长"),
        ("12/19", "决赛：5 分钟演示 + 3 分钟问答", "全员"),
    ],
    widths=[3.2, 10.4, 2.6],
)

heading(doc, "附：链接")
bullet(doc, "在线体验：https://www.zhihu.com/project/detail/150850")
bullet(doc, "预览环境：https://3hg04ko3fwpb.preview.aiworks.site")
bullet(doc, "部署产物：yuanju-aiworks.zip（14.9 MB，含预构建前端与运行配置）")

add_page_number(section)
out = r"D:\ChatGPT\知乎\原据｜知乎黑客松产品说明计划书.docx"
doc.save(out)
print(out)
