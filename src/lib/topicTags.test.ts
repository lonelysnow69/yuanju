import { describe, expect, it } from 'vitest';
import { bundledCases } from './caseData';
import { topicTagForQuestion } from './topicTags';

describe('topic tags', () => {
  it('derives concise topic labels from recent search questions', () => {
    expect(topicTagForQuestion('手机快充真的会加速电池老化吗？')).toBe('手机电池');
    expect(topicTagForQuestion('为什么明明很累，却总是拖着不睡？')).toBe('睡眠健康');
    expect(topicTagForQuestion('读论文时，怎样判断一项研究是否可靠？')).toBe('学术判断');
    expect(topicTagForQuestion('夜景拍摄应该如何选择镜头？')).toBe('摄影器材');
  });

  it('uses the case short title for known cases and a neutral fallback otherwise', () => {
    expect(topicTagForQuestion('这个固定案例', bundledCases[0])).toBe('旅行镜头');
    expect(topicTagForQuestion('一个暂时没有分类的新问题')).toBe('综合讨论');
  });
});
