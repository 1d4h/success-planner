// 습관 체크인 기록(날짜 키 배열)을 다루는 순수 함수 모음.
// 날짜 키는 항상 기기 로컬 시간 기준 'YYYY-MM-DD' 형식이다.
// (toISOString()은 UTC 기준이라 KST 오전 9시 이전에는 전날로 기록되는 문제가 있었다.)

const pad = (n) => String(n).padStart(2, '0');

export function toLocalDateKey(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function parseDateKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(key, amount) {
  const date = parseDateKey(key);
  date.setDate(date.getDate() + amount);
  return toLocalDateKey(date);
}

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * 저장된 루틴 데이터에서 체크인 기록을 정규화해 돌려준다.
 * checkInHistory 필드가 없는 기존 사용자는 streak / lastCompletedDate 로부터
 * "lastCompletedDate 로 끝나는 연속 streak 일"을 복원해 기존 연속 기록을 보존한다.
 */
export function getCheckInHistory(routineData = {}) {
  if (Array.isArray(routineData.checkInHistory)) {
    return [...new Set(routineData.checkInHistory.filter((k) => DATE_KEY_RE.test(k)))].sort();
  }
  const { lastCompletedDate, streak } = routineData;
  if (!lastCompletedDate || !DATE_KEY_RE.test(lastCompletedDate)) return [];
  const count = Math.max(1, Math.min(Number(streak) || 1, 366));
  const seeded = [];
  for (let i = count - 1; i >= 0; i--) seeded.push(addDays(lastCompletedDate, -i));
  return seeded;
}

/** 오늘 체크인을 추가한 새 기록(정렬·중복 제거). */
export function addCheckIn(history, dayKey) {
  return [...new Set([...history, dayKey])].sort();
}

/**
 * 현재 연속 달성 일수.
 * 오늘 체크인했다면 오늘부터, 아직 안 했다면 어제부터 거꾸로 센다(오늘 하루는 유예).
 * 어제도 비어 있으면 연속 기록이 끊긴 것이므로 0.
 */
export function computeCurrentStreak(history, todayKey) {
  const set = new Set(history);
  let cursor = set.has(todayKey) ? todayKey : addDays(todayKey, -1);
  let streak = 0;
  while (set.has(cursor)) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

/** 기록 전체에서 가장 길었던 연속 달성 일수. */
export function computeLongestStreak(history) {
  const sorted = [...new Set(history)].sort();
  let best = 0;
  let run = 0;
  let prev = null;
  for (const key of sorted) {
    run = prev && addDays(prev, 1) === key ? run + 1 : 1;
    best = Math.max(best, run);
    prev = key;
  }
  return best;
}

/** 달력 그리기용 정보. monthIndex 는 0~11. */
export function getMonthGrid(year, monthIndex) {
  const leadingBlanks = new Date(year, monthIndex, 1).getDay(); // 0 = 일요일
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const days = Array.from({ length: daysInMonth }, (_, i) => `${year}-${pad(monthIndex + 1)}-${pad(i + 1)}`);
  return { leadingBlanks, daysInMonth, days };
}

/**
 * 해당 월의 달성 통계.
 * 분모(elapsedDays)는 지난 달이면 그 달 전체, 이번 달이면 오늘까지, 미래 달이면 0.
 */
export function getMonthStats(history, year, monthIndex, todayKey) {
  const { days } = getMonthGrid(year, monthIndex);
  const set = new Set(history);
  const completedDays = days.filter((k) => set.has(k)).length;
  const elapsedDays = days.filter((k) => k <= todayKey).length;
  const rate = elapsedDays > 0 ? Math.round((completedDays / elapsedDays) * 100) : 0;
  return { completedDays, elapsedDays, rate };
}

/** 월 이동(+1/-1). */
export function shiftMonth(year, monthIndex, delta) {
  const d = new Date(year, monthIndex + delta, 1);
  return { year: d.getFullYear(), monthIndex: d.getMonth() };
}
