// Year → Month → Day(실행 항목) 목표 트리를 다루는 순수 함수 모음.
// 진행률은 저장값을 믿지 않고 항상 하위 항목에서 다시 계산한다.
//
// 2026-12-14 「연간 · 월간 · 일간」 칸 개편
//  · 화면은 세 칸으로 나눠 보여 주지만 저장 구조는 예전 그대로(연도 → 월 → 실행 항목)다.
//    그래서 예전에 저장된 목표(localStorage `sp_goals_tree`·Supabase 동기화 사본)를 그대로 읽고 쓴다.
//  · 새로 만드는 연도/월에는 periodYear·periodMonth 를 함께 남긴다. 예전 데이터에는 그 값이 없으므로
//    제목에 적힌 「2026년」·「12월」에서 읽어 낸다(없으면 기간 미지정으로 두고 모두 보여 준다).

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

/**
 * 실행 항목이 `dateKey`(YYYY-MM-DD)에 체크되어 있는지.
 *  · 새 데이터: `doneDates` 배열에 그 날짜가 있는지
 *  · 예전 데이터: `completed` 하나뿐이라 그 값을 그대로 쓴다(지우지 않고 읽기만 한다)
 */
export function isDoneOn(day, dateKey) {
  if (!day || !dateKey) return false;
  if (Array.isArray(day.doneDates)) return day.doneDates.includes(dateKey);
  return Boolean(day.completed);
}

/**
 * 실행 항목을 그 날짜에 체크/해제한다.
 *  · `doneDates` 에 날짜를 넣고 빼며, `completed` 는 「한 번이라도 했는지」로 계속 유지한다
 *    (월·연 진행률 계산이 `completed` 를 읽기 때문에 예전 화면·문안과 같은 뜻이 유지된다).
 */
export function toggleTaskOnDate(tree, yearId, monthId, dayId, dateKey) {
  return recalcTree(
    mapMonth(tree, yearId, monthId, (m) => ({
      ...m,
      days: m.days.map((d) => {
        if (d.id !== dayId) return d;
        const wasDone = isDoneOn(d, dateKey);
        const dates = Array.isArray(d.doneDates) ? d.doneDates : [];
        const nextDates = wasDone ? dates.filter((k) => k !== dateKey) : [...new Set([...dates, dateKey])];
        return { ...d, doneDates: nextDates, completed: nextDates.length > 0 };
      }),
    }))
  );
}

export function toggleTask(tree, yearId, monthId, dayId) {
  return recalcTree(
    mapMonth(tree, yearId, monthId, (m) => ({
      ...m,
      days: m.days.map((d) => (d.id === dayId ? { ...d, completed: !d.completed } : d)),
    }))
  );
}

export function addYear(tree, title, id = `y_${Date.now()}`, periodYear) {
  const text = title.trim();
  if (!text) return tree;
  const node = { id, title: text, category: 'New Goal', progress: 0, months: [] };
  if (Number.isFinite(periodYear)) node.periodYear = periodYear;
  return recalcTree([...tree, node]);
}

export function addMonth(tree, yearId, title, id = `m_${Date.now()}`, periodMonth) {
  const text = title.trim();
  if (!text) return tree;
  const node = { id, title: text, progress: 0, days: [] };
  if (Number.isFinite(periodMonth)) node.periodMonth = periodMonth;
  return recalcTree(
    tree.map((y) => (y.id !== yearId ? y : { ...y, months: [...y.months, node] }))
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

/* ────────────────────────────── 기간(연·월) 해석 ────────────────────────────── */

/** 제목에서 「2026년」 같은 연도를 읽는다. 없으면 null. */
export function readYearFromTitle(title) {
  const m = String(title || '').match(/(19|20)\d{2}\s*년/);
  return m ? Number(m[0].replace(/\s*년/, '')) : null;
}

/** 제목에서 「12월」 같은 월을 읽는다. 없으면 null. */
export function readMonthFromTitle(title) {
  const m = String(title || '').match(/(^|[^\d])(1[0-2]|0?[1-9])\s*월/);
  return m ? Number(m[2]) : null;
}

/** 연도 노드가 그 해 것인지 — 새 데이터는 periodYear, 예전 데이터는 제목에서 읽는다. */
export function yearNodePeriod(year) {
  if (!year) return null;
  if (Number.isFinite(year.periodYear)) return year.periodYear;
  return readYearFromTitle(year.title);
}

/** 월 노드가 그 달 것인지 — 새 데이터는 periodMonth, 예전 데이터는 제목에서 읽는다. */
export function monthNodePeriod(month) {
  if (!month) return null;
  if (Number.isFinite(month.periodMonth)) return month.periodMonth;
  return readMonthFromTitle(month.title);
}

/**
 * 오늘 날짜가 속한 연도·월 노드를 찾는다. 없으면 null.
 *  · 연간 목표가 여러 개면 오늘 연도에 맞는 것을, 그것도 없으면 첫 번째 연도를 쓴다.
 */
export function findPeriodContext(tree, yearNum, monthNum) {
  if (!Array.isArray(tree) || tree.length === 0) return null;
  const year = tree.find((y) => yearNodePeriod(y) === yearNum) || tree[0];
  const month = (year.months || []).find((m) => monthNodePeriod(m) === monthNum) || null;
  return { yearId: year.id, monthId: month ? month.id : null };
}

/**
 * 오늘 연도에 맞는 연도 노드를 확실히 만든다. 없으면 「2026년 목표」를 새로 만든다.
 *  · 월간 칸에서 목표를 적을 때는 연도만 필요하므로 이 함수를 쓴다(빈 월 노드를 만들지 않는다).
 */
export function ensureYearNode(tree, yearNum, id) {
  const base = Array.isArray(tree) ? tree : [];
  const found = base.find((y) => yearNodePeriod(y) === yearNum);
  if (found) return { tree: base, yearId: found.id, created: false };
  const node = {
    id: id || `y_${Date.now()}`,
    title: `${yearNum}년 목표`,
    category: '연간',
    progress: 0,
    months: [],
    periodYear: yearNum,
  };
  return { tree: recalcTree([...base, node]), yearId: node.id, created: true };
}

/**
 * 일간 칸에서 목표를 적을 때 붙일 연도·월 노드를 확실히 만든다.
 *  · 오늘 연도/월 노드가 없으면 「2026년 목표」·「12월 목표」를 새로 만들어 그 아래에 붙인다.
 *  · 반환값의 tree 를 그대로 저장하면 화면에 세 칸이 모두 이어진 채로 보인다.
 */
export function ensurePeriodContext(tree, yearNum, monthNum, ids = {}) {
  const yearStep = ensureYearNode(tree, yearNum, ids.yearId);
  const next = yearStep.tree;
  const yearNode = next.find((y) => y.id === yearStep.yearId);
  const monthNode = (yearNode.months || []).find((m) => monthNodePeriod(m) === monthNum);
  if (monthNode) return { tree: next, yearId: yearNode.id, monthId: monthNode.id };
  const created = {
    id: ids.monthId || `m_${Date.now()}`,
    title: `${monthNum}월 목표`,
    progress: 0,
    days: [],
    periodMonth: monthNum,
  };
  return {
    tree: recalcTree(
      next.map((y) => (y.id !== yearNode.id ? y : { ...y, months: [...(y.months || []), created] }))
    ),
    yearId: yearNode.id,
    monthId: created.id,
  };
}

/** 일간 칸에 보여 줄 실행 항목을 연·월 정보와 함께 평평하게 모은다. */
export function collectDayItems(tree) {
  const rows = [];
  (tree || []).forEach((year) => {
    (year.months || []).forEach((month) => {
      (month.days || []).forEach((day) => {
        rows.push({
          day,
          yearId: year.id,
          yearTitle: year.title,
          monthId: month.id,
          monthTitle: month.title,
        });
      });
    });
  });
  return rows;
}

/** 그 날짜에 체크된 실행 항목 수. */
export function countDoneOn(tree, dateKey) {
  return collectDayItems(tree).filter((row) => isDoneOn(row.day, dateKey)).length;
}
