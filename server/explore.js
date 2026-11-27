const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT = path.resolve(__dirname, '..');
const DEFAULT_SEED_PATH = path.join(ROOT, 'data', 'explore-seed.json');
const DEFAULT_STATE_PATH = path.join(ROOT, '.runtime', 'explore-stats.json');

const synonymReplacements = [
  [/一整晚|一个晚上|一晚上|整晚|通宵/g, '整夜'],
  [/损害|损伤|影响.*?寿命/g, '伤'],
  [/苹果手机|iphone/gi, '手机'],
  [/人工智能|大模型|chatgpt/gi, 'ai'],
  [/固态硬盘/g, 'ssd'],
  [/有没有必要|是否有必要/g, '要不要'],
  [/怎么样|如何/g, '怎样']
];

const categoryKeywords = {
  technology: ['手机', '电脑', 'ai', '人工智能', '电池', '硬盘', '软件', '耳机', '相机', '镜头', '数码'],
  health: ['健康', '睡眠', '咖啡', '运动', '肌肉', '减肥', '听力', '医院', '熬夜', '情绪'],
  academic: ['论文', '研究', '学习', '考研', '学校', '专业', '记忆', '因果', '读书', '考试'],
  career: ['工作', '职场', '面试', '简历', '薪资', '转行', '同事', '实习', '跳槽'],
  travel: ['旅行', '旅游', '徒步', '行程', '住宿', '镜头', '摄影', '出行'],
  daily: ['租房', '电饭煲', '独居', '生活', '家务', '做饭', '朋友', '恋爱']
};

function normalizeQuestion(value) {
  let result = String(value || '').trim().toLowerCase();
  synonymReplacements.forEach(([pattern, replacement]) => { result = result.replace(pattern, replacement); });
  return result
    .replace(/^(请问|想问一下|我想知道|有人知道|求问)/g, '')
    .replace(/(呢|吗|么)$/g, '')
    .replace(/[\s？?。！!，,“”‘’'"、：:；;（）()【】\[\]]/g, '');
}

function bigrams(value) {
  if (value.length < 2) return value ? [value] : [];
  return Array.from({ length: value.length - 1 }, (_, index) => value.slice(index, index + 2));
}

function similarity(left, right) {
  const a = normalizeQuestion(left);
  const b = normalizeQuestion(right);
  if (!a || !b) return 0;
  if (a === b) return 1;
  if ((a.includes(b) || b.includes(a)) && Math.min(a.length, b.length) >= 6) return 0.92;
  const aPairs = bigrams(a);
  const bPairs = bigrams(b);
  const remaining = [...bPairs];
  let overlap = 0;
  aPairs.forEach(pair => {
    const index = remaining.indexOf(pair);
    if (index >= 0) {
      overlap += 1;
      remaining.splice(index, 1);
    }
  });
  return (2 * overlap) / (aPairs.length + bPairs.length || 1);
}

function questionsMatch(left, right) {
  return similarity(left, right) >= 0.68;
}

function clarityScore(question) {
  const value = String(question || '').trim();
  const length = normalizeQuestion(value).length;
  let score = 0;
  if (length >= 10 && length <= 30) score += 5;
  if (/[？?]$/.test(value)) score += 2;
  if (!/请问|想问一下|我想知道|求问/.test(value)) score += 3;
  if (/怎样|为什么|是否|应该|能否|会不会|真的/.test(value)) score += 1;
  return score;
}

function clearerQuestion(variants, fallback) {
  return Object.entries(variants || {})
    .map(([question, count]) => ({ question, count, score: clarityScore(question) }))
    .sort((a, b) => b.score - a.score || b.count - a.count || a.question.length - b.question.length)[0]?.question || fallback;
}

function classifyQuestion(question) {
  const normalized = normalizeQuestion(question);
  let best = { id: 'daily', score: 0 };
  Object.entries(categoryKeywords).forEach(([id, keywords]) => {
    const score = keywords.reduce((total, keyword) => total + (normalized.includes(normalizeQuestion(keyword)) ? 1 : 0), 0);
    if (score > best.score) best = { id, score };
  });
  return best.id;
}

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

function createExploreStore(options = {}) {
  const seedPath = options.seedPath || DEFAULT_SEED_PATH;
  const statePath = options.statePath || DEFAULT_STATE_PATH;
  const seed = readJson(seedPath, { categories: [], questions: [] });
  let state = readJson(statePath, { entries: [] });
  if (!Array.isArray(state.entries)) state = { entries: [] };

  function persist() {
    fs.mkdirSync(path.dirname(statePath), { recursive: true });
    fs.writeFileSync(statePath, `${JSON.stringify(state, null, 2)}\n`, 'utf8');
  }

  function findSeed(question) {
    return seed.questions.find(item => [item.question, ...(item.aliases || [])].some(candidate => questionsMatch(candidate, question)));
  }

  function findRuntime(question) {
    return state.entries.find(entry => Object.keys(entry.variants || {}).some(candidate => questionsMatch(candidate, question)));
  }

  function recordSearch(question) {
    const requested = String(question || '').trim();
    if (!requested) return { ok: false, code: 'QUESTION_REQUIRED' };
    const seedMatch = findSeed(requested);
    let entry = seedMatch
      ? state.entries.find(item => item.seedId === seedMatch.id)
      : findRuntime(requested);

    if (!entry) {
      entry = {
        id: seedMatch ? `seed:${seedMatch.id}` : `runtime:${crypto.createHash('sha1').update(normalizeQuestion(requested)).digest('hex').slice(0, 12)}`,
        seedId: seedMatch?.id || null,
        categoryId: seedMatch?.categoryId || classifyQuestion(requested),
        variants: {},
        count: 0,
        updatedAt: new Date().toISOString()
      };
      state.entries.push(entry);
    }

    entry.variants[requested] = (entry.variants[requested] || 0) + 1;
    entry.count += 1;
    entry.updatedAt = new Date().toISOString();
    persist();
    return { ok: true, matchedId: entry.seedId || entry.id, merged: Boolean(seedMatch || Object.keys(entry.variants).length > 1), data: getBoards() };
  }

  function getBoards() {
    const categoryMap = new Map(seed.categories.map(category => [category.id, category]));
    const runtimeBySeed = new Map(state.entries.filter(entry => entry.seedId).map(entry => [entry.seedId, entry]));
    const combined = seed.questions.map(item => ({
      id: item.id,
      categoryId: item.categoryId,
      question: item.question,
      seedOrder: item.seedOrder || Number.MAX_SAFE_INTEGER,
      score: runtimeBySeed.get(item.id)?.count || 0
    }));

    state.entries.filter(entry => !entry.seedId).forEach(entry => {
      combined.push({
        id: entry.id,
        categoryId: entry.categoryId,
        question: clearerQuestion(entry.variants, Object.keys(entry.variants)[0]),
        seedOrder: Number.MAX_SAFE_INTEGER,
        score: entry.count
      });
    });

    const categoryHeat = seed.categories.map((category, categoryIndex) => ({
      ...category,
      categoryIndex,
      score: combined.filter(item => item.categoryId === category.id).reduce((total, item) => total + item.score, 0)
    })).sort((a, b) => b.score - a.score || a.categoryIndex - b.categoryIndex);

    function rankedItems(items) {
      return [...items]
        .sort((a, b) => b.score - a.score || a.seedOrder - b.seedOrder || a.question.localeCompare(b.question, 'zh-CN'))
        .slice(0, 15)
        .map((item, index) => ({
          rank: index + 1,
          id: item.id,
          question: item.question,
          categoryId: item.categoryId,
          categoryLabel: categoryMap.get(item.categoryId)?.label || '日常生活'
        }));
    }

    return {
      mode: state.entries.length ? 'MIXED' : 'DEMO_SEED',
      updatedAt: new Date().toISOString(),
      boards: [
        { id: 'all', label: '综合', items: rankedItems(combined) },
        ...categoryHeat.map(category => ({
          id: category.id,
          label: category.label,
          items: rankedItems(combined.filter(item => item.categoryId === category.id))
        }))
      ]
    };
  }

  return { getBoards, recordSearch };
}

module.exports = {
  DEFAULT_SEED_PATH,
  DEFAULT_STATE_PATH,
  classifyQuestion,
  createExploreStore,
  normalizeQuestion,
  questionsMatch,
  similarity
};
