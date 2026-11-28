/**
 * 知乎站内搜索结果的标准化。
 *
 * 输入是 zhihu-cli `search zhihu` 的原始 JSON（Code / Message / Data.Items）。
 * 输出结构只做「搬运 + 标注」，不生成任何新断言：
 * - ContentID 一律按字符串保存，服务端可能返回负数字符串；
 * - Url 原样保留，其中 utm_* 是平台溯源参数，不可删改；
 * - ContentText 是服务端摘要且可能中途截断，因此强制标记 textKind=SUMMARY，
 *   永不产出 QUOTE，也永不声称持有全文。
 */

const REQUIRED_STRING_FIELDS = [
  ['title', 'Title'],
  ['contentType', 'ContentType'],
  ['contentId', 'ContentID'],
  ['text', 'ContentText'],
  ['url', 'Url'],
  ['authorName', 'AuthorName']
];

function asString(value) {
  if (value === null || value === undefined) return '';
  return String(value);
}

function asOptionalString(value) {
  const text = asString(value);
  return text === '' ? '' : text;
}

function asCount(value) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.trunc(number) : 0;
}

function asOptionalCount(value) {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(0, Math.trunc(number)) : null;
}

function asOptionalTimestamp(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.trunc(number) : null;
}

/** 摘要里的 <em> 是服务端高亮标记，剥掉标签但保留文字。 */
function stripHighlight(value) {
  return asString(value).replace(/<\/?em>/g, '');
}

function normalizeComment(entry) {
  if (!entry || typeof entry !== 'object') return null;
  const content = asOptionalString(entry.Content);
  if (!content) return null;
  return { content, kind: 'SELECTED_COMMENT' };
}

function normalizeItem(raw) {
  if (!raw || typeof raw !== 'object') return null;

  const item = {};
  for (const [target, source] of REQUIRED_STRING_FIELDS) {
    item[target] = target === 'text' ? stripHighlight(raw[source]) : asString(raw[source]);
  }
  // 没有 ContentID 或 Url 的结果无法被引用与核对，直接丢弃。
  if (!item.contentId || !item.url) return null;

  item.summary = item.text;
  item.textKind = 'SUMMARY';
  item.isFullText = false;

  item.commentCount = asCount(raw.CommentCount);
  item.voteUpCount = asCount(raw.VoteUpCount);
  // zhihu_search 当前文档不提供收藏数和分享数。保留可选字段兼容未来响应，
  // 但缺失时必须是 null，不能把“未提供”误写成 0。
  item.favoriteCount = asOptionalCount(raw.FavoriteCount);
  item.shareCount = asOptionalCount(raw.ShareCount);
  item.feedbackAvailability = {
    comments: Object.hasOwn(raw, 'CommentCount'),
    votes: Object.hasOwn(raw, 'VoteUpCount'),
    favorites: item.favoriteCount !== null,
    shares: item.shareCount !== null
  };
  item.authorAvatar = asOptionalString(raw.AuthorAvatar);
  item.authorBadge = asOptionalString(raw.AuthorBadge);
  item.authorBadgeText = asOptionalString(raw.AuthorBadgeText);
  item.authorSignature = asOptionalString(raw.AuthorSignature);
  item.headline = asOptionalString(raw.Headline);
  item.createTime = asOptionalTimestamp(raw.CreateTime);
  item.editTime = asOptionalTimestamp(raw.EditTime);
  item.authorityLevel = asOptionalString(raw.AuthorityLevel);
  item.rankingScore = Number.isFinite(Number(raw.RankingScore)) ? Number(raw.RankingScore) : null;

  const comments = Array.isArray(raw.CommentInfoList) ? raw.CommentInfoList : [];
  item.comments = comments.map(normalizeComment).filter(Boolean);

  return item;
}

/**
 * @param {unknown} raw zhihu-cli 输出的完整 JSON
 * @returns {{ok:boolean,code:number|string,message:string,hasMore:boolean,searchHashId:string,items:Array<object>}}
 */
function normalizeSearchResponse(raw) {
  const payload = raw && typeof raw === 'object' ? raw : {};
  const data = payload.Data && typeof payload.Data === 'object' ? payload.Data : {};
  const code = payload.Code === undefined ? 0 : payload.Code;
  const message = asString(payload.Message);
  const ok = Number(code) === 0;

  const rawItems = Array.isArray(data.Items) ? data.Items : [];
  const items = ok ? rawItems.map(normalizeItem).filter(Boolean) : [];

  return {
    ok,
    code,
    message,
    hasMore: data.HasMore === true,
    searchHashId: asOptionalString(data.SearchHashId),
    items
  };
}

/** 摘要永远不是正文；供展示层断言使用。 */
function isSummaryOnly(item) {
  return Boolean(item) && item.textKind === 'SUMMARY' && item.isFullText === false;
}

module.exports = {
  isSummaryOnly,
  normalizeSearchResponse,
  stripHighlight
};
