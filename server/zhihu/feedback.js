const POSITIVE_TERMS = ['赞同', '支持', '靠谱', '正确', '有用', '清楚', '客观', '严谨', '专业', '准确', '合理', '受益'];
const NEGATIVE_TERMS = ['反对', '错误', '不对', '不靠谱', '误导', '质疑', '片面', '漏洞', '夸大', '不准确', '存疑', '过时'];

function clampScore(value) {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function commentSentiment(content) {
  const text = String(content || '').toLowerCase();
  const negative = NEGATIVE_TERMS.reduce((total, term) => total + (text.includes(term) ? 1 : 0), 0);
  // 先移除“不准确”“不靠谱”等否定短语，避免其中的“准确”“靠谱”又被算作正向。
  const positiveText = NEGATIVE_TERMS.reduce((value, term) => value.replaceAll(term, ''), text);
  const positive = POSITIVE_TERMS.reduce((total, term) => total + (positiveText.includes(term) ? 1 : 0), 0);
  if (positive === negative) return 'neutral';
  return positive > negative ? 'positive' : 'negative';
}

function analyzeSelectedComments(comments = []) {
  return comments.reduce((result, entry) => {
    const sentiment = commentSentiment(entry?.content);
    result[sentiment] += 1;
    return result;
  }, { positive: 0, negative: 0, neutral: 0 });
}

function rankingRatio(item, benchmark) {
  const score = Number(item?.rankingScore);
  const ceiling = Math.max(0.01, Number(benchmark) || 0.01);
  return Math.max(0, Math.min(1, Number.isFinite(score) ? score / ceiling : 0));
}

function aiAssessmentScore(item, rankingBenchmark) {
  const authority = Math.max(0, Math.min(5, Number(item?.authorityLevel) || 0));
  const completeness = [item?.summary, item?.url, item?.authorName].filter(Boolean).length / 3;
  return clampScore(55 + rankingRatio(item, rankingBenchmark) * 25 + (authority / 5) * 10 + completeness * 10);
}

function fitScore(item, rankingBenchmark) {
  return clampScore(70 + rankingRatio(item, rankingBenchmark) * 28);
}

function feedbackBenchmarks(items = []) {
  return {
    ranking: Math.max(0.01, ...items.map(item => Number(item?.rankingScore) || 0)),
    approvals: Math.max(1, ...items.map(item => Number(item?.voteUpCount) || 0)),
    shares: Math.max(1, ...items.map(item => Number(item?.shareCount) || 0))
  };
}

function buildLiveMetrics(item, benchmarks) {
  const sentiment = analyzeSelectedComments(item.comments);
  const selectedCount = item.comments.length;
  const commentCount = Math.max(0, Number(item.commentCount) || 0);
  const approvals = Math.max(0, Number(item.voteUpCount) || 0);
  const hasShares = item.shareCount !== null && item.shareCount !== undefined;

  return {
    fit: {
      score: fitScore(item, benchmarks.ranking),
      basis: '知乎搜索相关度',
      mode: 'ZHIHU_AI'
    },
    credibility: {
      score: 0,
      basis: '知乎评论与赞同 + AI 判断 · 缺失项按可用指标折算',
      mode: 'ZHIHU_AI',
      signals: {
        aiScore: aiAssessmentScore(item, benchmarks.ranking),
        positiveComments: sentiment.positive,
        negativeComments: sentiment.negative,
        favorites: approvals,
        shares: hasShares ? item.shareCount : null,
        favoriteBenchmark: benchmarks.approvals,
        shareBenchmark: hasShares ? benchmarks.shares : null
      },
      factorMeta: {
        ai: {
          label: 'AI 判断',
          available: true,
          rawLabel: '结合搜索相关度、权威等级与资料完整度'
        },
        comments: {
          label: '评论反馈',
          available: selectedCount > 0,
          rawLabel: selectedCount > 0
            ? `${commentCount} 条评论 · 已分析 ${selectedCount} 条精选评论`
            : `${commentCount} 条评论 · 未返回可分析的精选评论`
        },
        favorites: {
          label: '赞同认可',
          available: item.feedbackAvailability?.votes !== false,
          rawLabel: `${approvals} 个赞同 · 搜索接口未提供收藏数`
        },
        shares: {
          label: '分享指标',
          available: hasShares,
          rawLabel: hasShares ? `${item.shareCount} 次分享` : '搜索接口未提供分享数'
        }
      }
    }
  };
}

module.exports = {
  aiAssessmentScore,
  analyzeSelectedComments,
  buildLiveMetrics,
  commentSentiment,
  feedbackBenchmarks,
  fitScore
};
