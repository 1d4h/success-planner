// Year → Month → Day(실행 항목) 목표 트리를 다루는 순수 함수 모음.
// 진행률은 저장값을 믿지 않고 항상 하위 항목에서 다시 계산한다.

/** 월 진행률 = 완료 항목 / 전체 항목. 항목이 없으면 0. */
export function calcMonthProgress(month) {
  const days = month.days || [];
  if (days.length === 0) return 0;
  return Math.round((days.filter((d) => d.completed).length / days.length) * 100);
}

/** 연 진행률 = 실행 항목이 있는 월들의 진행률 평균. 그런 월이 없으면 0. */
export function calcYearProgress(year) {
  const measured = (year.months || []).filter((m) => (m.days || []).length > 0);
  if (measured.length === 0) return 0;
  return Math.round(measured.reduce((sum, m) => sum + calcMonthProgress(m), 0) / measured.length);
}

/** 트리 전체 진행률을 하위 항목 기준으로 다시 계산한 새 트리. */
export function recalcTree(tree) {
  return tree.map((year) => {
    const months = (year.months || []).map((m) => ({ ...m, days: m.days || [], progress: calcMonthProgress(m) }));
    const next = { ...year, months };
    return { ...next, progress: calcYearProgress(next) };
  });
}

const mapMonth = (tree, yearId, monthId, fn) =>
  tree.map((y) => (y.id !== yearId ? y : { ...y, months: y.months.map((m) => (m.id !== monthId ? m : fn(m))) }));

export function toggleTask(tree, yearId, monthId, dayId) {
  return recalcTree(
    mapMonth(tree, yearId, monthId, (m) => ({
      ...m,
      days: m.days.map((d) => (d.id === dayId ? { ...d, completed: !d.completed } : d)),
    }))
  );
}

export function addYear(tree, title, id = `y_${Date.now()}`) {
  const text = title.trim();
  if (!text) return tree;
  return recalcTree([...tree, { id, title: text, category: 'New Goal', progress: 0, months: [] }]);
}

export function addMonth(tree, yearId, title, id = `m_${Date.now()}`) {
  const text = title.trim();
  if (!text) return tree;
  return recalcTree(
    tree.map((y) => (y.id !== yearId ? y : { ...y, months: [...y.months, { id, title: text, progress: 0, days: [] }] }))
  );
}

export function addTask(tree, yearId, monthId, title, id = `d_${Date.now()}`) {
  const text = title.trim();
  if (!text) return tree;
  return recalcTree(mapMonth(tree, yearId, monthId, (m) => ({ ...m, days: [...m.days, { id, title: text, completed: false }] })));
}

export function removeYear(tree, yearId) {
  return recalcTree(tree.filter((y) => y.id !== yearId));
}

export function removeMonth(tree, yearId, monthId) {
  return recalcTree(tree.map((y) => (y.id !== yearId ? y : { ...y, months: y.months.filter((m) => m.id !== monthId) })));
}

export function removeTask(tree, yearId, monthId, dayId) {
  return recalcTree(mapMonth(tree, yearId, monthId, (m) => ({ ...m, days: m.days.filter((d) => d.id !== dayId) })));
}
