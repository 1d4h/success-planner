import { describe, it, expect } from 'vitest';
import {
  recalcTree, toggleTask, addYear, addMonth, addTask, removeYear, removeMonth, removeTask,
  toggleTaskOnDate, isDoneOn, readYearFromTitle, readMonthFromTitle, yearNodePeriod,
  findPeriodContext, ensurePeriodContext, ensureYearNode, collectDayItems, countDoneOn,
} from '../goalTree';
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

  it('신규 사용자의 목표 트리는 비어 있다(데모 목표 없음)', () => {
    expect(INITIAL_GOALS_TREE).toEqual([]);
    expect(recalcTree(INITIAL_GOALS_TREE)).toEqual([]);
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

describe('연간·월간·일간 칸 — 기간 해석·날짜별 체크', () => {
  const legacy = () => [
    {
      id: 'y1', title: '2026년, 아침형 인간 되기', months: [
        { id: 'm1', title: '12월 · 새벽 5시 기상', days: [
          { id: 'd1', title: 'a', completed: false },
          { id: 'd2', title: 'b', completed: true },
        ] },
      ],
    },
  ];

  it('제목에 적힌 연도·월을 읽는다', () => {
    expect(readYearFromTitle('2026년, 아침형 인간 되기')).toBe(2026);
    expect(readMonthFromTitle('12월 · 새벽 5시 기상')).toBe(12);
    expect(readMonthFromTitle('2026년 목표')).toBeNull();
    expect(yearNodePeriod({ title: '연간' })).toBeNull();
    expect(yearNodePeriod({ title: 'x', periodYear: 2027 })).toBe(2027);
  });

  it('예전 데이터의 completed 를 그 날 체크로 읽는다', () => {
    const [year] = recalcTree(legacy());
    const [a, b] = year.months[0].days;
    expect(isDoneOn(a, '2026-12-14')).toBe(false);
    expect(isDoneOn(b, '2026-12-14')).toBe(true);
  });

  it('날짜별 체크는 그 날짜에만 쌓이고 completed 는 「한 번이라도」로 유지된다', () => {
    let tree = toggleTaskOnDate(legacy(), 'y1', 'm1', 'd1', '2026-12-14');
    let day = tree[0].months[0].days[0];
    expect(day.doneDates).toEqual(['2026-12-14']);
    expect(day.completed).toBe(true);
    expect(isDoneOn(day, '2026-12-15')).toBe(false);

    tree = toggleTaskOnDate(tree, 'y1', 'm1', 'd1', '2026-12-15');
    day = tree[0].months[0].days[0];
    expect(day.doneDates).toEqual(['2026-12-14', '2026-12-15']);
    expect(tree[0].months[0].progress).toBe(100);

    // 그 날짜만 해제 — 다른 날짜의 체크는 남는다
    tree = toggleTaskOnDate(tree, 'y1', 'm1', 'd1', '2026-12-14');
    day = tree[0].months[0].days[0];
    expect(day.doneDates).toEqual(['2026-12-15']);

    // 예전 completed:true 항목도 해제할 수 있다(그 날짜 체크가 없으므로)
    tree = toggleTaskOnDate(tree, 'y1', 'm1', 'd2', '2026-12-14');
    expect(tree[0].months[0].days[1]).toMatchObject({ doneDates: [], completed: false });
  });

  it('오늘 연·월 칸을 찾고, 없으면 만들어 그 아래에 붙인다', () => {
    const ctx = findPeriodContext(legacy(), 2026, 12);
    expect(ctx).toEqual({ yearId: 'y1', monthId: 'm1' });

    const empty = ensurePeriodContext([], 2026, 12, { yearId: 'y2', monthId: 'm2' });
    expect(empty).toEqual({ tree: expect.any(Array), yearId: 'y2', monthId: 'm2' });
    expect(empty.tree[0]).toMatchObject({ id: 'y2', title: '2026년 목표', periodYear: 2026 });
    expect(empty.tree[0].months[0]).toMatchObject({ id: 'm2', title: '12월 목표', periodMonth: 12, days: [] });

    // 이미 있는 연도에 새 월만 만든다
    const added = ensurePeriodContext(legacy(), 2026, 1, { monthId: 'm3' });
    expect(added.yearId).toBe('y1');
    expect(added.tree[0].months.map((m) => m.id)).toEqual(['m1', 'm3']);
  });

  it('ensureYearNode 는 연도만 만들고 빈 월을 만들지 않는다', () => {
    const step = ensureYearNode([], 2026, 'y9');
    expect(step.yearId).toBe('y9');
    expect(step.tree[0].months).toEqual([]);
    const again = ensureYearNode(step.tree, 2026);
    expect(again.yearId).toBe('y9');
    expect(again.created).toBe(false);
  });

  it('일간 칸용으로 실행 항목을 평평하게 모으고, 그 날 체크 수를 센다', () => {
    const tree = recalcTree(legacy());
    expect(collectDayItems(tree)).toHaveLength(2);
    expect(collectDayItems(tree)[0]).toMatchObject({ yearId: 'y1', monthId: 'm1' });
    expect(countDoneOn(tree, '2026-12-14')).toBe(1);
  });

  it('예전 트리는 세 칸으로 나눠도 읽기만 하고 모양을 바꾸지 않는다', () => {
    const tree = legacy();
    const snapshot = JSON.stringify(tree);
    recalcTree(tree);
    collectDayItems(tree);
    findPeriodContext(tree, 2026, 12);
    expect(JSON.stringify(tree)).toBe(snapshot);
  });
});
