import { describe, it, expect } from 'vitest';
import {
  getMorningWindow,
  claimDailyCheckIn,
  claimMorningCheckIn,
  isDailyCheckedIn,
  isMorningCheckedIn,
  DAILY_CHECK_IN_POINTS,
  EARLY_BIRD_POINTS,
  STANDARD_MORNING_POINTS,
} from '../checkIn';

const at = (hh, mm) => new Date(2026, 10, 29, hh, mm, 0); // 2026-11-29 로컬
const DAY = '2026-11-29';

describe('getMorningWindow', () => {
  it('05:00~06:00 은 얼리버드(+10P)', () => {
    expect(getMorningWindow(at(5, 0))).toEqual({ phase: 'earlyBird', open: true, points: EARLY_BIRD_POINTS });
    expect(getMorningWindow(at(5, 59))).toEqual({ phase: 'earlyBird', open: true, points: EARLY_BIRD_POINTS });
  });

  it('06:01~08:00 은 일반 모닝(+7P), 06:00 정각은 얼리버드로 판정(기존 동작 유지)', () => {
    expect(getMorningWindow(at(6, 0)).phase).toBe('earlyBird');
    expect(getMorningWindow(at(6, 1))).toEqual({ phase: 'standard', open: true, points: STANDARD_MORNING_POINTS });
    expect(getMorningWindow(at(8, 0))).toEqual({ phase: 'standard', open: true, points: STANDARD_MORNING_POINTS });
  });

  it('04:59 와 08:01~23:59 는 닫힘', () => {
    expect(getMorningWindow(at(4, 59))).toEqual({ phase: 'closed', open: false, points: 0 });
    expect(getMorningWindow(at(8, 1))).toEqual({ phase: 'closed', open: false, points: 0 });
    expect(getMorningWindow(at(14, 0))).toEqual({ phase: 'closed', open: false, points: 0 });
    expect(getMorningWindow(at(23, 59))).toEqual({ phase: 'closed', open: false, points: 0 });
  });
});

describe('claimDailyCheckIn', () => {
  it('하루 중 언제든 1회 +5P, 상태는 출석체크 필드에만 기록된다', () => {
    const r = claimDailyCheckIn({}, { dayKey: DAY, timeLabel: '오후 02:10:00' });
    expect(r.ok).toBe(true);
    expect(r.points).toBe(DAILY_CHECK_IN_POINTS);
    expect(r.patch).toEqual({ lastDailyCheckIn: DAY, dailyCheckInTime: '오후 02:10:00' });
    expect(r.patch).not.toHaveProperty('lastMorningCheckIn');
  });

  it('같은 날 두 번째는 거절', () => {
    const first = claimDailyCheckIn({}, { dayKey: DAY, timeLabel: '오전 09:00:00' });
    const data = { ...first.patch };
    const second = claimDailyCheckIn(data, { dayKey: DAY, timeLabel: '오후 09:00:00' });
    expect(second.ok).toBe(false);
    expect(second.reason).toBe('ALREADY_CHECKED_IN');
    expect(second.points).toBe(0);
  });

  it('날짜가 바뀌면 다시 받을 수 있다', () => {
    const r = claimDailyCheckIn({ lastDailyCheckIn: '2026-11-28', dailyCheckInTime: '오전 08:00:00' }, { dayKey: DAY, timeLabel: '오전 00:05:00' });
    expect(r.ok).toBe(true);
  });
});

describe('claimMorningCheckIn', () => {
  const early = getMorningWindow(at(5, 30));
  const standard = getMorningWindow(at(7, 0));
  const closed = getMorningWindow(at(14, 0));

  it('모닝 시간대에는 하루 1회 인증(+10/+7)되고 출석체크 상태는 건드리지 않는다', () => {
    const e = claimMorningCheckIn({}, { dayKey: DAY, timeLabel: '오전 05:30:00', window: early });
    expect(e.ok).toBe(true);
    expect(e.points).toBe(EARLY_BIRD_POINTS);
    expect(e.patch).toEqual({ lastMorningCheckIn: DAY, morningCheckInTime: '오전 05:30:00' });

    const s = claimMorningCheckIn({}, { dayKey: DAY, timeLabel: '오전 07:00:00', window: standard });
    expect(s.ok).toBe(true);
    expect(s.points).toBe(STANDARD_MORNING_POINTS);
  });

  it('모닝 시간대 밖에서는 적립하지 않는다', () => {
    const r = claimMorningCheckIn({}, { dayKey: DAY, timeLabel: '오후 02:00:00', window: closed });
    expect(r.ok).toBe(false);
    expect(r.reason).toBe('OUTSIDE_MORNING_WINDOW');
    expect(r.patch).toEqual({});
  });

  it('같은 날 두 번째 인증은 거절', () => {
    const first = claimMorningCheckIn({}, { dayKey: DAY, timeLabel: '오전 05:30:00', window: early });
    const second = claimMorningCheckIn({ ...first.patch }, { dayKey: DAY, timeLabel: '오전 06:30:00', window: standard });
    expect(second.ok).toBe(false);
    expect(second.reason).toBe('ALREADY_CHECKED_IN');
  });
});

describe('출석체크 · 미라클모닝 독립성', () => {
  it('하루에 두 보상을 모두 받을 수 있고 서로의 상태를 덮어쓰지 않는다', () => {
    let data = {};
    const m = claimMorningCheckIn(data, { dayKey: DAY, timeLabel: '오전 05:20:00', window: getMorningWindow(at(5, 20)) });
    expect(m.ok).toBe(true);
    data = { ...data, ...m.patch };

    const d = claimDailyCheckIn(data, { dayKey: DAY, timeLabel: '오후 01:00:00' });
    expect(d.ok).toBe(true);
    data = { ...data, ...d.patch };

    expect(data).toEqual({
      lastMorningCheckIn: DAY,
      morningCheckInTime: '오전 05:20:00',
      lastDailyCheckIn: DAY,
      dailyCheckInTime: '오후 01:00:00',
    });
    expect(isMorningCheckedIn(data, DAY)).toBe(true);
    expect(isDailyCheckedIn(data, DAY)).toBe(true);
    expect(m.points + d.points).toBe(EARLY_BIRD_POINTS + DAILY_CHECK_IN_POINTS);

    // 둘 다 이미 받았으므로 더 이상 적립 없음
    expect(claimDailyCheckIn(data, { dayKey: DAY, timeLabel: '오후 02:00:00' }).ok).toBe(false);
    expect(claimMorningCheckIn(data, { dayKey: DAY, timeLabel: '오전 06:30:00', window: getMorningWindow(at(6, 30)) }).ok).toBe(false);
  });

  it('출석체크만 먼저 받아도 미라클모닝 인증은 그대로 가능하다', () => {
    const d = claimDailyCheckIn({}, { dayKey: DAY, timeLabel: '오전 05:05:00' });
    const data = { ...d.patch };
    expect(isDailyCheckedIn(data, DAY)).toBe(true);
    expect(isMorningCheckedIn(data, DAY)).toBe(false);
    const m = claimMorningCheckIn(data, { dayKey: DAY, timeLabel: '오전 05:06:00', window: getMorningWindow(at(5, 6)) });
    expect(m.ok).toBe(true);
  });

  it('예전 데이터(시각 없는 날짜만 있는 경우)는 미인증으로 본다', () => {
    expect(isMorningCheckedIn({ lastMorningCheckIn: DAY }, DAY)).toBe(false);
    expect(isDailyCheckedIn({ lastDailyCheckIn: DAY }, DAY)).toBe(false);
    expect(isMorningCheckedIn(null, DAY)).toBe(false);
    expect(isDailyCheckedIn(undefined, DAY)).toBe(false);
  });
});
