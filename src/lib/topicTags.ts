import type { PresetBrief } from './caseData';

const topicRules: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /快充|充电|电池|续航|充电器|手机发热/u, label: '手机电池' },
  { pattern: /镜头|相机|摄影|拍照|夜景|焦段|构图/u, label: '摄影器材' },
  { pattern: /咖啡|咖啡因/u, label: '咖啡与睡眠' },
  { pattern: /睡眠|失眠|熬夜|做梦|很累|疲劳|困倦/u, label: '睡眠健康' },
  { pattern: /耳机|听力|降噪|音量|耳鸣/u, label: '听力健康' },
  { pattern: /论文|研究|文献|学术|实验|样本|数据是否可靠/u, label: '学术判断' },
  { pattern: /面试|简历|求职|薪资|职场|工作选择/u, label: '职场成长' },
  { pattern: /旅行|旅游|住宿|出行|行李|徒步/u, label: '旅行兴趣' },
  { pattern: /租房|隔音|室友|房东|通勤/u, label: '居住生活' },
  { pattern: /运动|健身|跑步|步数|减脂|饮食/u, label: '健康生活' },
  { pattern: /AI|人工智能|模型|编程|代码|电脑|数码/u, label: '数码科技' }
];

export function topicTagForQuestion(question: string, brief?: PresetBrief | null) {
  const normalized = question.trim();
  const matched = topicRules.find(rule => rule.pattern.test(normalized));
  if (matched) return matched.label;

  if (brief && brief.mode !== 'ONLINE') return brief.shortTitle || brief.category;
  return '综合讨论';
}
