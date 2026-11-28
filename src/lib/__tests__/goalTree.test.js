import { describe, it, expect } from 'vitest';
import { recalcTree, toggleTask, addYear, addMonth, addTask, removeYear, removeMonth, removeTask } from '../goalTree';
import { INITIAL_GOALS_TREE } from '../../constants';

const sample = () => [
  {
    id: 'y1', title: '연간', category: 'c', progress: 99,
    months: [
      { id: 'm1', title: '월1', progress: 99, days: [
        { id: 'd1', title: 'a', completed: true },
        { id: 'd2', title: 'b', completed: false },
      ] },
      { id: 'm2', title: '월2', progress: 50, days: [] },
    ],
  },
];

describe('recalcTree', () => {
  it('저장된 진행률 대신 실행 항목 완료율로 다시 계산한다', () => {
    const [y] = recalcTree(sample());
    expect(y.months[0].progress).toBe(50);
    expect(y.months[1].progress).toBe(0);
    // 항목 없는 월(m2)은 연 평균에서 제외
    expect(y.progress).toBe(50);
  });

  it('초기 데모 데이터도 일관된 값으로 보정된다', () => {
    const [y1, y2] = recalcTree(INITIAL_GOALS_TREE);
    expect(y1.months.map((m) => m.progress)).toEqual([67, 0]);
    expect(y1.progress).toBe(34);
    expect(y2.progress).toBe(100);
  });

  it('하위 항목이 없는 목표는 0% (NaN 아님)', () => {
    expect(recalcTree([{ id: 'y', title: 't', months: [] }])[0].progress).toBe(0);
  });
});

describe('추가/토글/삭제', () => {
  it('항목 토글 시 월·연 진행률이 갱신된다', () => {
    const next = toggleTask(sample(), 'y1', 'm1', 'd2');
    expect(next[0].months[0].progress).toBe(100);
    expect(next[0].progress).toBe(100);
  });

  it('새 항목을 추가하면 진행률이 즉시 낮아진다(기존 버그: 추가 후에도 그대로였음)', () => {
    const next = addTask(sample(), 'y1', 'm1', '  c  ', 'd3');
    expect(next[0].months[0].days.at(-1)).toEqual({ id: 'd3', title: 'c', completed: false });
    expect(next[0].months[0].progress).toBe(33);
  });

  it('빈 제목은 무시한다', () => {
    const tree = sample();
    expect(addYear(tree, '   ')).toBe(tree);
    expect(addMonth(tree, 'y1', '')).toBe(tree);
    expect(addTask(tree, 'y1', 'm1', ' ')).toBe(tree);
  });

  it('연·월 목표를 추가한다', () => {
    let tree = addYear(sample(), '새 연간', 'y2');
    tree = addMonth(tree, 'y2', '새 월간', 'm9');
    expect(tree[1]).toMatchObject({ id: 'y2', title: '새 연간', progress: 0, months: [{ id: 'm9', title: '새 월간', days: [] }] });
  });

  it('일일 항목 삭제 후 진행률이 재계산된다', () => {
    const next = removeTask(sample(), 'y1', 'm1', 'd2');
    expect(next[0].months[0].days).toHaveLength(1);
    expect(next[0].months[0].progress).toBe(100);
  });

  it('월·연 목표를 하위 항목과 함께 삭제한다', () => {
    expect(removeMonth(sample(), 'y1', 'm1')[0].months.map((m) => m.id)).toEqual(['m2']);
    expect(removeYear(sample(), 'y1')).toEqual([]);
  });

  it('원본 트리를 변경하지 않는다(불변)', () => {
    const tree = sample();
    const snapshot = JSON.stringify(tree);
    toggleTask(tree, 'y1', 'm1', 'd1');
    removeTask(tree, 'y1', 'm1', 'd1');
    expect(JSON.stringify(tree)).toBe(snapshot);
  });
});
