"""Build the evidence-grounded competition proposal; preserves the previous edition.

Use the bundled Python with python-docx. Export the generated DOCX with
export_submission_plan.ps1, then run tests/test_submission_plan.py.
"""
from pathlib import Path
from docx import Document
from docx.shared import Cm, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_CELL_VERTICAL_ALIGNMENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.opc.constants import RELATIONSHIP_TYPE as RT

ROOT = Path(__file__).resolve().parents[1]
STEM = "原据｜知乎黑客松产品说明计划书（重写版）"
OUTPUT = ROOT / f"{STEM}.docx"
LIVE = "https://udib5xc8z660.aiworks.site/"
PROJECT = "https://www.zhihu.com/project/detail/180792"
REPO = "https://github.com/lonelysnow69/yuanju"
RULES = "https://hackathon-s3.event.zhihu.com/"
HEADINGS = [
    "一、创作思路与项目概况", "二、用户问题与核心场景", "三、产品功能与交互设计",
    "四、技术实现与生成流程", "五、内容边界与指标解释", "六、社区价值与落地路径",
    "七、验证结果与验收方案", "八、实施计划与团队分工", "九、素材来源与参考资料",
]


def font(run, size=None, bold=None, color=None):
    run.font.name = "微软雅黑"
    run._element.get_or_add_rPr().rFonts.set(qn("w:eastAsia"), "微软雅黑")
    if size is not None:
        run.font.size = Pt(size)
    if bold is not None:
        run.bold = bold
    if color:
        run.font.color.rgb = RGBColor.from_string(color)
    return run


def paragraph(doc, text, style=None):
    p = doc.add_paragraph(style=style)
    font(p.add_run(text))
    return p


def link(doc, label, url):
    p = doc.add_paragraph()
    h = OxmlElement("w:hyperlink")
    h.set(qn("r:id"), doc.part.relate_to(url, RT.HYPERLINK, is_external=True))
    r = OxmlElement("w:r")
    pr = OxmlElement("w:rPr")
    color = OxmlElement("w:color")
    color.set(qn("w:val"), "3B34B6")
    pr.append(color)
    r.append(pr)
    t = OxmlElement("w:t")
    t.text = f"{label}：{url}"
    r.append(t)
    h.append(r)
    p._p.append(h)
    return p


def table(doc, headers, rows, widths):
    t = doc.add_table(rows=1, cols=len(headers))
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    t.autofit = False
    for col, width in zip(t.columns, widths):
        col.width = Cm(width)
    for values in [headers, *rows]:
        row = t.rows[0] if values is headers else t.add_row()
        pr = row._tr.get_or_add_trPr()
        pr.append(OxmlElement("w:cantSplit"))
        if values is headers:
            pr.append(OxmlElement("w:tblHeader"))
        for i, (cell, text) in enumerate(zip(row.cells, values)):
            cell.width = Cm(widths[i])
            cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.TOP
            p = cell.paragraphs[0]
            p.paragraph_format.space_after = Pt(4)
            p.paragraph_format.space_before = Pt(4)
            p.paragraph_format.line_spacing = Pt(15)
            p.paragraph_format.keep_with_next = values is headers
            font(p.add_run(text), 10, values is headers,
                 "FFFFFF" if values is headers else "1F2330")
            shd = OxmlElement("w:shd")
            shd.set(qn("w:fill"), "3B34B6" if values is headers else "F7F7FB")
            cell._tc.get_or_add_tcPr().append(shd)
    borders = OxmlElement("w:tblBorders")
    for side in ["top", "left", "bottom", "right", "insideH", "insideV"]:
        el = OxmlElement(f"w:{side}")
        for key, value in [("val", "single"), ("sz", "4"), ("color", "D9D9E3")]:
            el.set(qn(f"w:{key}"), value)
        borders.append(el)
    t._tbl.tblPr.append(borders)
    spacer = doc.add_paragraph()
    spacer.paragraph_format.space_after = Pt(0)
    spacer.paragraph_format.line_spacing = Pt(3)
    font(spacer.add_run(""), 1)
    return t


def heading(doc, index):
    p = doc.add_paragraph(HEADINGS[index], "Heading 1")
    p.paragraph_format.page_break_before = index > 0
    return p


def sub(doc, text):
    return paragraph(doc, text, "Heading 2")


def figure(doc, filename, caption, width=16.2):
    p = doc.add_paragraph()
    p.paragraph_format.keep_with_next = True
    p.paragraph_format.line_spacing = 1.0
    p.add_run().add_picture(str(ROOT / "docs" / "plan-assets" / filename), width=Cm(width))
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p = paragraph(doc, caption, "Caption")
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER


def build(output=OUTPUT):
    doc = Document()
    sec = doc.sections[0]
    # Continue the project's established A4 / Microsoft YaHei proposal style.
    sec.page_width, sec.page_height = Cm(21), Cm(29.7)
    sec.top_margin, sec.bottom_margin = Cm(1.9), Cm(1.8)
    sec.left_margin, sec.right_margin = Cm(2.2), Cm(2.2)
    sec.header_distance, sec.footer_distance = Cm(.8), Cm(.8)
    for name, size in [("Normal", 11), ("Title", 25), ("Heading 1", 17),
                       ("Heading 2", 12), ("Caption", 9), ("List Number", 11)]:
        s = doc.styles[name]
        s.font.name = "微软雅黑"
        s.font.size = Pt(size)
        s.font.color.rgb = RGBColor.from_string("1F2330")
        s.element.get_or_add_rPr().rFonts.set(qn("w:eastAsia"), "微软雅黑")
        s.paragraph_format.line_spacing = Pt(17 if name in ("Normal", "List Number") else size * 1.35)
        s.paragraph_format.space_after = Pt(6)
        snap = OxmlElement("w:snapToGrid")
        snap.set(qn("w:val"), "0")
        s.element.get_or_add_pPr().append(snap)
        if name.startswith("Heading"):
            s.font.bold = True
            s.paragraph_format.space_before = Pt(9)
            s.paragraph_format.keep_with_next = True
    for p in doc.styles["Title"].element.xpath("./w:pPr/w:pBdr"):
        p.getparent().remove(p)
    doc.styles["Caption"].font.color.rgb = RGBColor.from_string("626775")
    doc.styles["Caption"].font.bold = False
    doc.styles["Caption"].paragraph_format.keep_with_next = False
    doc.styles["Subtitle"].font.color.rgb = RGBColor.from_string("626775")
    doc.styles["Subtitle"].font.italic = False
    header = sec.header.paragraphs[0]
    font(header.add_run("知乎黑客松 S3　　AI × 知识与探索"), 8.5, color="626775")
    footer = sec.footer.paragraphs[0]
    footer.alignment = WD_ALIGN_PARAGRAPH.CENTER
    font(footer.add_run("原据　产品说明计划书　"), 8.5, color="626775")
    field = OxmlElement("w:fldSimple")
    field.set(qn("w:instr"), "PAGE")
    footer._p.append(field)
    doc.core_properties.title = "原据：可回到来源核对的知乎知识简报"
    doc.core_properties.subject = "知乎黑客松 S3 产品说明计划书"
    doc.core_properties.author = "LoneySnow、悟道人"
    doc.core_properties.version = "2.0"
    doc.core_properties.comments = "2026-12-05；依据现有实现重写。"

    paragraph(doc, "原据", "Title")
    paragraph(doc, "可回到来源核对的知乎知识简报", "Subtitle")
    paragraph(doc, "产品说明计划书　v2.0　2026 年 12 月 5 日")
    heading(doc, 0)
    paragraph(doc, "原据把围绕一个问题的知乎搜索摘要整理成带作者、来源说明和原帖入口的卡片。读者先了解各条资料谈了什么，再展开依据、返回原文，核对数字、对象与适用条件。产品希望把“看过一个结论”推进到“知道这个结论从哪里来”。")
    sub(doc, "为什么做")
    paragraph(doc, "同一主题下的回答常常基于不同经历、样本与场景。读者快速浏览时，容易把个人经验理解成普遍规律，或把不同作者的条件拼成同一个建议。原据从这些容易丢失的上下文入手，让出处和阅读范围与结论同时出现。")
    sub(doc, "本期交付")
    paragraph(doc, "已形成 React 网页与 Node.js 服务端组成的原型，包含预置案例、知乎在线检索、摘要整理、关键词探索、收藏与历史记录，以及“问塔”趣味界面。预置案例展示细粒度条件整理；在线模式明确使用搜索摘要，两者分别标识。")
    table(doc, ["项目", "内容"], [
        ["参赛方向", "AI × 知识与探索；以资料梳理和知识探索为主要场景"],
        ["首批用户", "需要对照多篇回答的摄影爱好者、学生与知识型读者"],
        ["团队", "LoneySnow（队长）、悟道人"],
        ["核心判断", "保留来源、展示材料范围、支持回原帖核对，比单纯缩短答案更重要"],
    ], [3.1, 13.5])
    link(doc, "在线体验", LIVE)
    link(doc, "项目主页", PROJECT)
    paragraph(doc, "评审阅读提示：第 2-3 页介绍场景和交互，第 4-5 页说明实现与边界，第 6-8 页说明价值、验证和后续落地，第 9 页列出素材及参考来源。", "Caption")

    heading(doc, 1)
    sub(doc, "从旅行镜头选择切入")
    paragraph(doc, "准备旅行的人通常已经有拍摄目标和携带限制，但面对多篇镜头建议，仍要反复确认：这是谁的经验？统计的是哪批照片？重量对应哪支镜头？原据把这些问题放到同一条阅读路径中。")
    paragraph(doc, "以项目内的镜头案例为例，用户看到“24-200 mm 覆盖超过九成”时，卡片同时提示其样本来自作者个人摄影初期的照片。另一位作者对 50-400 mm 的重量与携带体验单独呈现。示例说明的是产品如何保留归属和范围，具体引文仍需回原帖逐字复核。")
    table(doc, ["读者动作", "产品响应", "希望减少的误读"], [
        ["输入问题或打开案例", "展示当前问题、材料来源与生成模式", "把预置材料当作实时搜索结果"],
        ["浏览卡片并展开依据", "显示作者、摘要或整理片段、来源说明", "只记住结论，忽略材料范围"],
        ["打开知乎原帖", "保留原始来源链接，继续查看上下文", "把简短摘要当作完整原文"],
        ["补充条件、继续探索", "通过关键词路径或追问进一步检索", "把当前资料缺口当成确定答案"],
    ], [3.3, 7.1, 6.2])
    figure(doc, "brief-2026-12-02.png", "图 1　简约模式的在线检索简报。2026 年 12 月 2 日留存界面；分数是阅读参考。", width=14.4)

    heading(doc, 2)
    paragraph(doc, "同一份资料提供两种阅读方式。简约模式面向快速浏览与核对；趣味模式把资料和关键词探索放进塔、卷轴与典籍的视觉场景，降低持续探索的枯燥感。两种方式均保留来源入口。")
    table(doc, ["功能", "当前实现"], [
        ["搜索与简报", "按问题展示来源卡片；展开依据、打开原帖、查看摘要范围"],
        ["关键词探索", "建立与编辑关键词树；按路径组织检索，管理多棵探索树"],
        ["热门探索", "预置问题结合本应用搜索记录排序；合并部分相似问法"],
        ["我的", "浏览器本地保存搜索记录、收藏和关注作者；对已知材料检测变化"],
        ["AI 助手", "支持当前材料总结和连续追问；附相关来源入口"],
    ], [3.2, 13.4])
    figure(doc, "tower-2026-12-02.png", "图 2　“问塔”趣味模式。2026 年 12 月 2 日留存界面；展示镜头预置案例。")
    paragraph(doc, "设计取舍：趣味界面服务于资料探索，简约入口始终保留。关键词树表达用户的探索路径，不代表已经验证的知识关系；收藏与关注目前仅在本机浏览器保存，尚未实现跨设备账号同步。")

    heading(doc, 3)
    sub(doc, "架构与职责")
    table(doc, ["层次", "实现与责任"], [
        ["网页界面", "React、TypeScript、Vite、Tailwind CSS；卡片、依据面板、探索树与本地个人库；three.js 承载塔体场景"],
        ["服务端", "Node.js HTTP 服务；提供静态页面、知乎接口代理、结果归一化、摘要处理和错误响应"],
        ["外部能力", "通过知乎开放平台进行站内搜索，使用直答能力进行摘要改写、总结与追问"],
        ["部署与数据", "已有 AiWorks 部署产物和体验地址；预置案例用 JSON 保存，本地个人数据存入 localStorage"],
    ], [3.2, 13.4])
    sub(doc, "一次在线检索怎样形成简报")
    for line in [
        "1. 判断输入是否命中预置案例。命中时返回已整理案例；未命中时调用知乎搜索，当前请求数量为 6 条。",
        "2. 归一化作者、链接和摘要。缺少内容 ID 或来源链接的结果被丢弃；搜索摘要统一标记为 SUMMARY。",
        "3. 清理摘要中的标题重复、噪声与截断尾句，形成卡片正文；没有可总结内容时提示返回原文。",
        "4. 直答已配置时，最多改写前 2 条卡片，最多并发 2 条。遇到超时、无效输出、复述问题或不受摘要支持的数字时，保留本地摘要。",
        "5. 记录改写来源并展示卡片。有效改写结果缓存 30 分钟；检索失败时返回错误与案例入口，不伪装成成功生成。",
    ]:
        paragraph(doc, line[3:], "List Number")
    sub(doc, "当前可靠性措施及范围")
    paragraph(doc, "接口层处理鉴权失败、限流、超时和异常响应；摘要层约束长度、格式和数字。数字检查属于字符串规则，并非完整语义验证，也不能证明句子保留了全部限定条件。独立的语义复核与逐条证据定位仍是后续建设项。")
    paragraph(doc, "本页实现依据：server/index.js、server/digest.js、server/zhihu/provider.js、server/zhihu/normalize.js、server/zhihu/answer.js。", "Caption")

    heading(doc, 4)
    sub(doc, "区分案例与在线结果")
    table(doc, ["材料", "当前能说明什么", "不能据此声称什么"], [
        ["预置案例", "展示人工整理的条件字段、来源归属与四种状态的交互", "自动系统已验证所有原文，或已覆盖任意问题"],
        ["在线搜索", "返回的摘要、作者和原帖链接可供继续核对；在线卡片均标记 SUMMARY", "摘要等于逐字引文，或已获得完整正文"],
        ["资料未说明", "案例中用来展示特定资料范围内的缺口", "所有来源都没有答案，或在线系统已穷尽检索"],
        ["连续追问", "利用当前话题和对话继续回答，并提供相关来源", "每句话都有逐项引文保证；聊天提示允许常识补充"],
    ], [3.1, 6.7, 6.8])
    sub(doc, "如何理解界面分数")
    paragraph(doc, "“适配度”依据当前检索结果的相关度信号折算，用于辅助决定阅读顺序。“可信度”由规则加权形成，当前基础权重为规则评估 40%、精选评论反馈 30%、认可指标 20%、分享指标 10%；缺失项按可用权重重新分配。")
    paragraph(doc, "界面中的“AI 判断”目前由相关度、权威等级和资料完整度等字段计算，并非独立模型完成的事实核查。在线认可指标使用赞同数，不把缺失的收藏数当作真实收藏数据；评论按关键词粗分正向、负向与中性，不能理解所有语境。预置案例没有实测指标时使用演示估算。")
    paragraph(doc, "因此，分数不是事实正确率，也不是知乎官方认证。下一阶段将优先改进名称、解释和不确定性提示，并通过人工标注样本校准规则，避免用户把高分理解成已经核实。")
    sub(doc, "数据与运行边界")
    paragraph(doc, "在线流程处理开放平台返回的摘要，不额外抓取回答全文。本机历史、收藏和关注保存在浏览器；搜索统计用于本应用榜单。当前云端打包逻辑让统计保留在进程内存，不能承诺重启后保留或多实例一致。OAuth 已有实现，启用需配置；本期核心阅读流程不依赖登录。")
    paragraph(doc, "现有打包方式将接口凭据放入隔离运行配置，含凭据的部署包不得作为公开源码发布。后续迁移至平台密钥管理，并轮换比赛期凭据。", "Caption")

    heading(doc, 5)
    sub(doc, "与知乎社区生态的契合度")
    paragraph(doc, "知乎回答的价值既来自结论，也来自作者的经历、推理和讨论。原据以官方搜索返回的内容为起点，将作者和原帖入口留在阅读路径中。用户在简报中发现需要核对的地方，再返回知乎阅读完整表达，使来源成为持续阅读的入口。")
    table(doc, ["对象", "预期价值", "需要验证的信号"], [
        ["读者", "更快发现资料之间的对象、条件与范围差异", "完成核对任务的用时、回答正确率"],
        ["创作者", "作者归属与原帖入口随摘要保留，减少脱离语境的转述", "回原帖行为、误归属反馈"],
        ["社区", "为已有问答提供问题探索和对照阅读的入口", "有效追问、原帖阅读与后续使用"],
    ], [2.7, 7.0, 6.9])
    sub(doc, "产品差异化")
    paragraph(doc, "原据把交互单位放在“带出处的卡片”上：一条资料对应一组作者、摘要、来源说明和操作入口。它的重点是让用户在阅读过程中判断下一步该核对什么。条件字段与缺口提示先通过案例验证，再逐步扩展到在线材料；趣味模式为同一过程增加可持续探索的视觉路径。")
    paragraph(doc, "这些能力不依赖对其他产品的效果作未经测试的比较。当前尚未完成与通用 AI 搜索、知乎直答的对照实验，不能据此宣称准确率或效率领先。")
    sub(doc, "落地方式与可持续性")
    paragraph(doc, "先从摄影器材选择等资料对照需求较强的场景开展小规模试用，积累高质量案例和误读记录。随后扩展到学生学习资料整理与创作者选题核对，按任务而非流量规模决定功能优先级。")
    paragraph(doc, "初期以免费体验验证需求，重点记录每次有效核对的调用成本和重复使用率。若用户持续需要跨设备资料库、专题整理与协作，再评估订阅或团队服务。当前没有付费用户、营收预测或已验证的商业转化数据，不以这些假设作为本期成果。")

    heading(doc, 6)
    sub(doc, "已有工程验证")
    paragraph(doc, "2026 年 12 月 5 日，在当前代码版本执行 pnpm test：前端 64 项通过，服务端与接口相关测试 52 项通过，共 116 项通过；1 项真实知乎接口测试因未注入测试凭据而跳过。pnpm build 通过 TypeScript 检查及生产构建；构建仍提示存在较大的 JavaScript 分块。")
    paragraph(doc, "测试覆盖预置与在线模式区分、摘要归一化、异常响应、摘要回退、数字规则、缓存、OAuth 状态校验、关键词探索及本地个人库。接口测试主要使用受控返回数据，不能代替公网访问、真实配额与现场体验验收。")
    sub(doc, "用户效果验证方案")
    paragraph(doc, "目前没有可复核的外部用户测量报告，以下为计划指标。首轮邀请 5 位目标读者，记录每人使用普通搜索与原据完成同类任务的时间、答案和回原帖行为；交替任务顺序，减少先看过资料带来的影响。")
    table(doc, ["验证任务", "记录方式", "首轮目标（非已达成）"], [
        ["辨认统计范围", "指出数字属于谁、哪批样本，并打开对应原帖", "至少 4/5 人正确识别；探索能否在 10 秒内完成范围判断"],
        ["理解材料缺口", "解释“资料未说明”的含义，避免等同于事实否定", "至少 4/5 人解释正确"],
        ["完成非预置问题", "记录检索状态、来源可用性、失败类型与耗时", "分别报告成功率和延迟分布，不混入案例成绩"],
    ], [3.5, 6.9, 6.2])
    sub(doc, "提交前运行验收")
    paragraph(doc, "在无本地开发环境的设备上，用无痕窗口和手机网络分别打开体验地址；完成预置案例、一个非预置问题、查看依据和回原帖。检查接口额度、移动端布局、3D 失败时的基础阅读入口，并记录日期与结果。已有截图属于历史运行留存，不作为本轮公网复测通过的证明。")
    paragraph(doc, "演示建议：先用镜头案例说明“样本范围”的价值，再用非预置问题展示真实检索，最后切换趣味界面。可重复演示与现场检索分别说明，避免让评委混淆两种模式。")

    heading(doc, 7)
    sub(doc, "阶段安排")
    table(doc, ["阶段", "重点工作", "完成依据"], [
        ["提交与评审期", "补齐素材来源；核对团队和赛道；完成公网复测、上传与回执留存；维持服务和额度", "提交状态、素材记录、运行记录及材料版本"],
        ["赛后 2 周", "完成 5 人试用；根据误读记录改进分数标签与失败说明", "任务记录、修订清单及回归测试"],
        ["1-3 个月", "改进摘要与证据对应；扩充人工核验案例；评估持久化和跨设备资料库", "标注样本、核对正确率、稳定性与调用成本"],
        ["3-6 个月", "在需求成立后试点专题协作、可分享卡片及创作者反馈", "持续使用、来源回流和付费意愿验证"],
    ], [2.8, 8.4, 5.4])
    paragraph(doc, "正式提交窗口为 12 月 5 日 10:00 至 12 月 7 日 10:00。必交材料为可运行体验链接与产品说明计划书；仓库和演示视频为选交加分材料。报名、组队和提交状态以官方账号页面为准，不以部署记录代替参赛回执。", "Caption")
    link(doc, "赛事要求", RULES)
    sub(doc, "团队分工与 AI 协作")
    paragraph(doc, "沿用现有团队分工：LoneySnow 负责产品定义、资料组织、计划书和演示；悟道人负责技术实现、部署与测试。双方共同复核内容、验收核心流程，由队长核对最终提交信息。")
    paragraph(doc, "项目开发与文档编写使用 AI 助手辅助。产品取舍、素材来源、引用准确性和最终提交由团队负责确认。仓库保留代码、设计文档与提交历史，作为过程记录；使用 AI 不等于所有生成内容已自动核实。")
    sub(doc, "下一阶段资源重点")
    paragraph(doc, "优先保障接口额度、稳定托管、人工资料核对和目标用户试用。当前不设置未经报价的预算或确定性收入预测；以调用量、每次有效任务成本和用户留存决定后续投入。公开发布与参赛资格的具体口径由团队向主办方确认。")

    heading(doc, 8)
    sub(doc, "第三方与自制素材说明")
    table(doc, ["资源", "来源与处理方式"], [
        ["知乎内容", "在线摘要、作者与链接来自知乎开放平台；预置案例记录对应原帖。保留署名与回链，逐字引文须人工复核。"],
        ["前端依赖", "React、three.js、Radix UI、lucide-react、Tailwind 等开源包；按各包 LICENSE 保留声明，不统称为团队原创。"],
        ["塔体与场景", "仓库 pagoda/ 内保留 Blender 构建脚本与模型；界面插画与模型分别管理，不能仅凭建模脚本推定所有图片原创。"],
        ["人物基础网格", "characters/build_characters.py 注明使用 MakeHuman hm08 基础网格及年龄形变；仓库附 CC0 1.0 授权文本。须保留这一来源说明。"],
        ["人物与塔体 PNG", "src/assets/fun/ 中的界面插画现有来源记录不完整。团队需在公开提交前补充生成或授权记录；无法确认的素材应替换。"],
        ["本文截图", "项目于 2026 年 12 月 2 日留存的实际界面，作为交互说明；不作为当前服务可用性或图片授权的证明。"],
    ], [3.5, 13.1])
    sub(doc, "参考与核对入口")
    link(doc, "项目代码", REPO)
    link(doc, "知乎开放平台", "https://developer.zhihu.com/")
    link(doc, "MakeHuman 资源仓库", "https://github.com/makehumancommunity/makehuman")
    paragraph(doc, "工程依据：server/index.js（模式与接口）、server/zhihu/normalize.js（摘要标记）、server/zhihu/feedback.js 与 src/lib/caseData.ts（评分）、server/explore.js（榜单）、src/lib/userLibrary.ts（本地数据）、characters/assets/LICENSE.ASSETS.md（CC0 文本）。", "Caption")
    paragraph(doc, "版本范围：本计划书依据 2026 年 12 月 5 日现有代码和本地材料重写。用户效果、商业转化及尚未完成的运行验收均以计划或待验证事项表述；计划书本身不代表已经完成赛事报名、组队或作品提交。", "Caption")
    output.parent.mkdir(parents=True, exist_ok=True)
    doc.save(output)
    return output


if __name__ == "__main__":
    print(build())
