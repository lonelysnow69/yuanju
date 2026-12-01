/**
 * 单篇知乎结果的内容总结。
 *
 * 卡片正文要回答「这篇帖子就当前问题说了什么」，而不是重复一句固定的免责声明。
 * 原料只有知乎开放平台返回的服务端摘要（可能在半句话处截断），因此这里：
 * - 只做抽取、排序与压缩，不补充摘要里不存在的信息；
 * - 丢掉标题回声、导购软文句和截断尾巴；
 * - 没有可用内容时返回空串，由调用方如实说明，绝不编造总结。
 *
 * 知乎直答可用时，调用方会用它改写同一段摘要并覆盖本地结果；
 * 直答失败则保留本地压缩版本，保证离线和限额场景下卡片依然有内容。
 */

const SENTENCE_SPLIT = /(?<=[。！？!?；;…])/u;

/** 导购、引流和排版噪声句：它们占字数但不回答问题。 */
const NOISE_PATTERNS = [
  /^(目录|正文|前言|写在前面|先说结论)[：:]*$/u,
  /(点赞|关注我|收藏本文|求赞|三连|私信|微信|公众号|优惠|券后|京东|天猫|淘宝|下单|购买链接|点击链接)/u,
  /(选购攻略|推荐榜|排行榜|有奖|广告)/u,
  /^\d+[、.]\s*$/u
];

const QUESTION_STOP_UNITS = new Set([
  '这个', '那个', '什么', '怎么', '为什么', '是否', '可以', '结论', '依据',
  '真的', '哪些', '知乎', '如何', '还是', '一个', '我们', '自己', '问题'
]);

function clean(value) {
  return String(value || '')
    .replace(/<\/?em>/g, '')
    // 摘要里常夹带「（科普中国网、苹果绿养生网医生解答）」这类来源列表，正文不需要。
    .replace(/（[^）]{0,40}(?:网|医生|来源|资料|解答|公众号)[^）]{0,40}）/gu, '')
    .replace(/\([^)]{0,40}(?:网|医生|来源|资料|解答|公众号)[^)]{0,40}\)/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** 标题常被原样抄在摘要开头，去掉重复部分，避免正文和标题两行说同一句话。 */
function stripTitleEcho(text, title) {
  const bareTitle = clean(title).replace(/\s*-\s*知乎\s*$/u, '').trim();
  if (!bareTitle || bareTitle.length < 4) return text;
  if (text.startsWith(bareTitle)) return text.slice(bareTitle.length).replace(/^[\s，,。、:：-]+/u, '');
  return text;
}

/**
 * 服务端摘要上限约 1000 字符且会在半句话处硬截断。
 * 若尾部不是句末标点，就回退到最后一个句末标点，避免展示残句。
 */
function dropTruncatedTail(text) {
  if (!text) return '';
  if (/[。！？!?；;…]$/u.test(text)) return text;
  const lastStop = Math.max(
    text.lastIndexOf('。'), text.lastIndexOf('！'), text.lastIndexOf('？'),
    text.lastIndexOf('!'), text.lastIndexOf('?'), text.lastIndexOf('；'), text.lastIndexOf(';')
  );
  return lastStop >= 24 ? text.slice(0, lastStop + 1) : text;
}

function splitSentences(text) {
  return String(text || '')
    // 「・快代谢型」这类项目符号在摘要里当换行用，先拆成独立片段再打分。
    .replace(/[・•·]/gu, '\n')
    // clean() 会把换行压成空格，编号小标题（「…的原因 3. 喝咖啡的时机不对」）要单独切开。
    .replace(/\s+(?=\d{1,2}\s*[.、)]\s)/gu, '\n')
    .split(/(?<=[。！？!?；;…])|\r?\n/u)
    .map(sentence => sentence.trim().replace(/^[、，。,\s]+/u, '').replace(/^\d+\s*[.、)]\s*/u, '')
      // 「长期饮用产生了耐受性 长期规律喝咖啡…」——小标题和正文之间只有空格。
      .replace(/^[^，。；！？\s：:]{3,14}\s+(?=\S{8,})/u, ''))
    .filter(sentence => sentence.length >= 12 && !NOISE_PATTERNS.some(pattern => pattern.test(sentence)));
}

/** 与 server/index.js 的 matchUnits 保持同一套二字切分，用来判断句子是否在回应问题。 */
function questionUnits(question) {
  const text = String(question || '').replace(/[？?。！!，“”'"、：:；;（）()\s]/g, '');
  const units = [];
  for (let index = 0; index < text.length - 1; index += 1) {
    const unit = text.slice(index, index + 2);
    if (!QUESTION_STOP_UNITS.has(unit)) units.push(unit);
  }
  return Array.from(new Set(units));
}

/**
 * @param {{question?:string,title?:string,summary?:string,maxLength?:number}} input
 * @returns {string} 面向卡片正文的内容总结；无可用内容时为空串
 */
function buildClaimDigest(input = {}) {
  // 卡片正文按三行排版，96 字以内正好两句话；超过就会在卡片里被裁掉。
  const maxLength = Number.isFinite(input.maxLength) ? input.maxLength : 96;
  const body = dropTruncatedTail(stripTitleEcho(stripLeadIn(clean(input.summary)), input.title));
  if (!body) return '';

  const sentences = splitSentences(body);
  if (!sentences.length) return '';

  // 抽句打分容易挑出文中孤立的碎块（「2. 长期饮用产生了耐受性…」「瓜拉纳种子…」），
  // 读起来像随机摘句。这里改成"过滤后的开头两句"：连贯、可读，留给直答去改写。
  const units = questionUnits(input.question);
  const usable = sentences.filter(sentence => isCoherentStart(sentence));
  const pool = usable.length ? usable : sentences;

  const picked = [];
  let length = 0;
  for (const sentence of pool) {
    if (picked.length >= 2) break;
    // 第二句必须是完整句，否则卡片正文会停在一半（「…的原因」）。
    if (picked.length && !/[。！？!?…；;]$/u.test(sentence)) break;
    if (picked.length && length + sentence.length > maxLength) break;
    picked.push(sentence);
    length += sentence.length;
    if (length >= 56) break;
  }
  if (!picked.length) return '';

  // 只选了一句、又和问题完全无关时，宁可留空交给上游兜底。
  if (picked.length === 1 && !units.some(unit => picked[0].includes(unit)) && picked[0].length < 24) return '';

  const digest = picked.join('');
  if (digest.length <= maxLength) return digest.length >= 12 ? digest : '';
  // 单句超预算：在逗号处收口，避免把结论切在一半。
  const head = digest.slice(0, maxLength);
  const comma = Math.max(head.lastIndexOf('，'), head.lastIndexOf('、'), head.lastIndexOf('；'), head.lastIndexOf(';'));
  return comma >= 40 ? `${head.slice(0, comma)}…` : `${head.slice(0, maxLength - 1)}…`;
}

/** 列表标签、导语残句、第一人称段子都不适合当卡片正文的第一句。 */
function isCoherentStart(sentence) {
  const text = String(sentence || '').trim();
  if (text.length < 14) return false;
  if (/[：:]$/u.test(text)) return false;
  if (/^[^，。；！？]{1,14}[：:]/u.test(text)) return false;
  if (/^(她|他|我|俺|室友|朋友|同事|网友|家人)/u.test(text)) return false;
  return true;
}

/** 摘要常以「结论：」「答：」「先说结论。」开头，这段导语不含信息量。 */
function stripLeadIn(text) {
  return String(text || '')
    .replace(/^(先说结论|结论|答案|简答|回答|答|观点)\s*[：:。,,]\s*/u, '')
    .replace(/^[“”"'‘’「」『』]+|[“”"'‘’「」『』]+$/gu, '')
    .trim();
}

/**
 * 直答改写可能凭空补数字（知乎摘要里的具体数值是最不能丢的部分）。
 * 只比较数值本体，避免「1000多克」与「1kg」这类写法差异造成误判。
 */
function numberTokens(text) {
  return Array.from(String(text || '').matchAll(/\d+(?:\.\d+)?/g), match => match[0]);
}

function hasUnsupportedNumbers(digest, source) {
  const sourceText = String(source || '');
  return numberTokens(digest).some(token => !sourceText.includes(token));
}

/** 摘要里确实没有可总结内容时的如实说明，不伪装成总结。 */
function digestFallback(item = {}) {
  return item && clean(item.summary)
    ? '知乎这条结果只返回了零散的检索片段，不足以总结出完整说法，请点开原文核对。'
    : '知乎这条结果未返回可读摘要，暂无可总结内容，请点开原文核对。';
}

module.exports = {
  buildClaimDigest,
  digestFallback,
  dropTruncatedTail,
  hasUnsupportedNumbers,
  numberTokens,
  questionUnits,
  splitSentences,
  stripLeadIn,
  stripTitleEcho
};
