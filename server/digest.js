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
  return text
    .split(SENTENCE_SPLIT)
    .map(sentence => sentence.trim())
    .filter(sentence => sentence.length >= 6 && !NOISE_PATTERNS.some(pattern => pattern.test(sentence)));
}

/** 与 server/index.js 的 matchUnits 保持同一套二字切分，保证打分口径一致。 */
function questionUnits(question) {
  const text = String(question || '').replace(/[？?。！!，“”'"、：:；;（）()\s]/g, '');
  const units = [];
  for (let index = 0; index < text.length - 1; index += 1) {
    const unit = text.slice(index, index + 2);
    if (!QUESTION_STOP_UNITS.has(unit)) units.push(unit);
  }
  return Array.from(new Set(units));
}

function scoreSentence(sentence, units, index) {
  const hits = units.reduce((total, unit) => total + (sentence.includes(unit) ? 1 : 0), 0);
  const explanatory = /(因为|原因|取决于|其实|关键|主要|建议|会导致|所以|因此|区别|取舍|代价)/u.test(sentence) ? 1.2 : 0;
  const quantified = /(\d|百分|成以上|毫米|mm|克|kg|小时|分钟|倍)/u.test(sentence) ? 0.8 : 0;
  // 首句优先只在它确实命中问题时成立，否则带货软文的开场白会被选上。
  const lead = hits > 0 ? (index === 0 ? 1.5 : index === 1 ? 0.6 : 0) : 0;
  const offTopic = hits === 0 ? -2.5 : 0;
  const promotional = /(上新|推荐|好物|品牌|系列|口感|种植|精品化|杯测|新品|消费者|风味|打造|旗舰|发布)/u.test(sentence) ? -2 : 0;
  const lengthPenalty = sentence.length > 120 ? -0.6 : 0;
  return hits * 2 + explanatory + quantified + lead + offTopic + promotional + lengthPenalty;
}

/**
 * @param {{question?:string,title?:string,summary?:string,maxLength?:number}} input
 * @returns {string} 面向卡片正文的内容总结；无可用内容时为空串
 */
function buildClaimDigest(input = {}) {
  const maxLength = Number.isFinite(input.maxLength) ? input.maxLength : 120;
  const body = dropTruncatedTail(stripTitleEcho(clean(input.summary), input.title));
  if (!body) return '';

  const sentences = splitSentences(body);
  if (!sentences.length) return '';

  const units = questionUnits(input.question);
  const ranked = sentences
    .map((sentence, index) => ({ sentence, index, score: scoreSentence(sentence, units, index) }))
    .sort((a, b) => b.score - a.score || a.index - b.index);

  const picked = [];
  let length = 0;
  for (const candidate of ranked) {
    if (picked.length >= 3) break;
    if (candidate.score <= 0 && picked.length) continue;
    if (picked.length && length + candidate.sentence.length > maxLength) continue;
    picked.push(candidate);
    length += candidate.sentence.length;
    if (length >= maxLength - 20) break;
  }
  if (!picked.length) return '';

  const digest = picked
    .sort((a, b) => a.index - b.index)
    .map(candidate => candidate.sentence)
    .join('');
  // 单句本身超长时才硬截；多句拼接已按预算控制，不会出现半截句。
  return digest.length > maxLength + 20 ? `${digest.slice(0, maxLength + 19)}…` : digest;
}

/** 摘要里确实没有可总结内容时的如实说明，不伪装成总结。 */
function digestFallback(item = {}) {
  return item && clean(item.summary)
    ? '知乎这条结果只返回了零散的检索片段，不足以总结出完整说法，请点开原文核对。'
    : '知乎这条结果未返回可读摘要，暂无可总结内容，请点开原文核对。';
}

module.exports = { buildClaimDigest, digestFallback, dropTruncatedTail, questionUnits, splitSentences, stripTitleEcho };
