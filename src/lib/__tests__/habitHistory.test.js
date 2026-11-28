import { describe, it, expect } from 'vitest';
import {
  toLocalDateKey,
  addDays,
  getCheckInHistory,
  addCheckIn,
  computeCurrentStreak,
  computeLongestStreak,
  getMonthGrid,
  getMonthStats,
  shiftMonth,
} from '../habitHistory';

describe('toLocalDateKey / addDays', () => {
  it('로컬 시간 기준 날짜 키를 만든다 (UTC 변환 없음)', () => {
    // 로컬 2026-11-28 07:30 — KST라면 UTC로는 전날 22:30이지만 키는 28일이어야 한다.
    expect(toLocalDateKey(new Date(2026, 10, 28, 7, 30))).toBe('2026-11-28');
  });

  it('월말·연말·윤년 경계를 넘어 날짜를 이동한다', () => {
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
  });
});

describe('getCheckInHistory', () => {
  it('저장된 기록을 정렬·중복 제거하고 잘못된 값은 버린다', () => {
    expect(getCheckInHistory({ checkInHistory: ['2026-11-03', '2026-11-01', '2026-11-03', 'oops'] }))
      .toEqual(['2026-11-01', '2026-11-03']);
  });

  it('기록이 없는 기존 사용자는 streak/lastCompletedDate로 연속 기록을 복원한다', () => {
    expect(getCheckInHistory({ streak: 3, lastCompletedDate: '2026-11-28' }))
      .toEqual(['2026-11-26', '2026-11-27', '2026-11-28']);
  });

  it('아무 정보도 없으면 빈 배열', () => {
    expect(getCheckInHistory({})).toEqual([]);
    expect(getCheckInHistory(undefined)).toEqual([]);
  });
});

describe('computeCurrentStreak', () => {
  const history = ['2026-11-20', '2026-11-25', '2026-11-26', '2026-11-27'];

  it('오늘 아직 체크인 전이면 어제까지의 연속 기록을 유지한다', () => {
    expect(computeCurrentStreak(history, '2026-11-28')).toBe(3);
  });

  it('오늘 체크인하면 1 증가한다', () => {
    expect(computeCurrentStreak(addCheckIn(history, '2026-11-28'), '2026-11-28')).toBe(4);
  });

  it('하루라도 비면 연속 기록은 끊긴다(0)', () => {
    expect(computeCurrentStreak(history, '2026-11-29')).toBe(0);
  });

  it('끊긴 뒤 다시 체크인하면 1부터 시작한다', () => {
    expect(computeCurrentStreak(addCheckIn(history, '2026-11-30'), '2026-11-30')).toBe(1);
  });

  it('같은 날 중복 체크인은 기록을 늘리지 않는다', () => {
    const once = addCheckIn(history, '2026-11-28');
    expect(addCheckIn(once, '2026-11-28')).toEqual(once);
  });
});

describe('computeLongestStreak', () => {
  it('가장 긴 연속 구간을 찾는다(월 경계 포함)', () => {
    expect(computeLongestStreak(['2026-10-30', '2026-10-31', '2026-11-01', '2026-11-05', '2026-11-06'])).toBe(3);
    expect(computeLongestStreak([])).toBe(0);
  });
});

describe('getMonthGrid / getMonthStats / shiftMonth', () => {
  it('실제 월 길이와 시작 요일을 계산한다', () => {
    const nov = getMonthGrid(2026, 10); // 2026-11-01 은 일요일
    expect(nov.daysInMonth).toBe(30);
    expect(nov.leadingBlanks).toBe(0);
    expect(nov.days[29]).toBe('2026-11-30');
    expect(getMonthGrid(2028, 1).daysInMonth).toBe(29);
  });

  it('지난 날짜를 자동 달성 처리하지 않고 실제 기록만 센다', () => {
    const history = ['2026-11-01', '2026-11-02', '2026-11-10', '2026-10-31'];
    expect(getMonthStats(history, 2026, 10, '2026-11-10')).toEqual({ completedDays: 3, elapsedDays: 10, rate: 30 });
  });

  it('미래 달은 분모가 0이다', () => {
    expect(getMonthStats([], 2026, 11, '2026-11-28')).toEqual({ completedDays: 0, elapsedDays: 0, rate: 0 });
  });

  it('연도를 넘어 월을 이동한다', () => {
    expect(shiftMonth(2026, 11, 1)).toEqual({ year: 2027, monthIndex: 0 });
    expect(shiftMonth(2026, 0, -1)).toEqual({ year: 2025, monthIndex: 11 });
  });
});
