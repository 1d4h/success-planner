import { describe, it, expect } from 'vitest';
import {
  KEEP_WEEKS,
  WEEKDAY_LABELS,
  WEEKLY_BONUS_POINTS,
  WEEKLY_DENY_MESSAGES,
  claimWeeklyBonus,
  createEmptyWeeklyState,
  getWeekBoard,
  getWeekStartKey,
  normalizeWeeklyState,
  type WeeklyBonusState,
} from '../weeklyAttendance';

const OK = { ok: true, mode: 'server' as const };
const MON = '2026-12-07';
const WEEK = ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13'];
const T0 = new Date(2026, 11, 13, 20, 0, 0).getTime();

function claim(state: WeeklyBonusState, overrides: Partial<Parameters<typeof claimWeeklyBonus>[1]> = {}) {
  return claimWeeklyBonus(state, {
    weekStart: MON,
    complete: true,
    now: T0,
    transactionId: 'tx_weekly_0001',
    verification: OK,
    ...overrides,
  });
}

describe('주 시작일 계산 (월요일 시작)', () => {
  it('수요일은 그 주 월요일로, 일요일은 6일 전 월요일로 간다', () => {
    expect(getWeekStartKey('2026-12-09')).toBe(MON); // 수
    expect(getWeekStartKey('2026-12-13')).toBe(MON); // 일
    expect(getWeekStartKey('2026-12-07')).toBe(MON); // 월
  });

  it('월을 넘어가도 같은 주로 묶인다', () => {
    expect(getWeekStartKey('2026-12-01')).toBe('2026-11-30');
    expect(getWeekStartKey('2026-11-30')).toBe('2026-11-30');
  });
});

describe('주간 출석판', () => {
  it('요일 7칸을 월~일 순서로 만들고 오늘·미래를 표시한다', () => {
    const board = getWeekBoard(['2026-12-07', '2026-12-09'], '2026-12-09', createEmptyWeeklyState());
    expect(board.weekStart).toBe(MON);
    expect(board.weekEnd).toBe('2026-12-13');
    expect(board.label).toBe('이번 주');
    expect(board.days.map((d) => d.weekday)).toEqual([...WEEKDAY_LABELS]);
    expect(board.days[0]).toMatchObject({ key: '2026-12-07', checked: true, isToday: false, isFuture: false });
    expect(board.days[2]).toMatchObject({ key: '2026-12-09', checked: true, isToday: true });
    expect(board.days[3]).toMatchObject({ isFuture: true });
    expect(board.checkedCount).toBe(2);
    expect(board.complete).toBe(false);
    expect(board.bonusOpen).toBe(false);
    expect(board.claimableWeek).toBeNull();
  });

  it('7일을 모두 채우면 8번째 보너스 칸이 열린다', () => {
    const board = getWeekBoard(WEEK, '2026-12-13', createEmptyWeeklyState());
    expect(board.checkedCount).toBe(7);
    expect(board.complete).toBe(true);
    expect(board.bonusOpen).toBe(true);
    expect(board.claimableWeek).toBe(MON);
  });

  it('보너스를 받은 주는 칸이 닫히고(수령 완료) 이번 주로 돌아온다', () => {
    const r = claim(createEmptyWeeklyState());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const board = getWeekBoard(WEEK, '2026-12-13', r.state);
    expect(board.bonusClaimed).toBe(true);
    expect(board.bonusOpen).toBe(false);
    expect(board.claimableWeek).toBeNull();
  });

  it('지난주 완주 보너스를 아직 안 받았으면 다음 주에 지난주 판을 보여 준다(유예)', () => {
    const board = getWeekBoard(WEEK, '2026-12-14', createEmptyWeeklyState()); // 다음 주 월요일
    expect(board.label).toBe('지난주');
    expect(board.weekStart).toBe(MON);
    expect(board.complete).toBe(true);
    expect(board.claimableWeek).toBe(MON);
  });

  it('지난주 보너스를 받으면 다음 주 판으로 돌아온다', () => {
    const r = claim(createEmptyWeeklyState());
    if (!r.ok) throw new Error(r.reason);
    const board = getWeekBoard(WEEK, '2026-12-14', r.state);
    expect(board.label).toBe('이번 주');
    expect(board.weekStart).toBe('2026-12-14');
    expect(board.claimableWeek).toBeNull();
  });
});

describe('7일 완주 보너스 적립', () => {
  it(`완주 + 검증 통과 시 +${WEEKLY_BONUS_POINTS}P 를 적립한다`, () => {
    const r = claim(createEmptyWeeklyState());
    expect(r).toMatchObject({ ok: true, points: WEEKLY_BONUS_POINTS });
    if (!r.ok) return;
    expect(r.state.claims[MON]).toMatchObject({ transactionId: 'tx_weekly_0001', points: WEEKLY_BONUS_POINTS });
  });

  it('7일을 채우지 않았으면 지급하지 않는다', () => {
    const r = claim(createEmptyWeeklyState(), { complete: false });
    expect(r).toMatchObject({ ok: false, points: 0, reason: 'NOT_COMPLETE' });
    expect(WEEKLY_DENY_MESSAGES.NOT_COMPLETE).toBeTruthy();
  });

  it('같은 주는 두 번 받을 수 없다', () => {
    const first = claim(createEmptyWeeklyState());
    if (!first.ok) throw new Error(first.reason);
    const second = claim(first.state, { transactionId: 'tx_weekly_0002' });
    expect(second).toMatchObject({ ok: false, reason: 'ALREADY_CLAIMED' });
  });

  it('검증에 실패하면 지급하지 않는다(광고만 보고 보상 못 받는 경우 방지)', () => {
    const r = claim(createEmptyWeeklyState(), { verification: { ok: false, reason: 'NOT_GRANTED' } });
    expect(r).toMatchObject({ ok: false, reason: 'NOT_VERIFIED' });
  });

  it('거래 번호가 비었거나 형식이 틀리면 지급하지 않는다', () => {
    expect(claim(createEmptyWeeklyState(), { transactionId: 'bad id!' })).toMatchObject({ ok: false, reason: 'INVALID_TRANSACTION' });
    expect(claim(createEmptyWeeklyState(), { transactionId: '' })).toMatchObject({ ok: false, reason: 'INVALID_TRANSACTION' });
  });

  it('같은 거래 번호로 다른 주를 적립할 수 없다', () => {
    const first = claim(createEmptyWeeklyState());
    if (!first.ok) throw new Error(first.reason);
    const r = claim(first.state, { weekStart: '2026-12-14' });
    expect(r).toMatchObject({ ok: false, reason: 'DUPLICATE_TRANSACTION' });
  });

  it('보관 주 수를 넘으면 오래된 기록부터 정리한다', () => {
    const claims: Record<string, { transactionId: string; at: number; points: number }> = {};
    for (let i = 0; i < KEEP_WEEKS; i++) {
      claims[`2026-${String(i + 1).padStart(2, '0')}-01`] = { transactionId: `tx_old_${i}`, at: T0, points: 100 };
    }
    const r = claim({ claims }, { weekStart: '2026-12-07' });
    if (!r.ok) throw new Error(r.reason);
    expect(Object.keys(r.state.claims)).toHaveLength(KEEP_WEEKS);
    expect(r.state.claims['2026-01-01']).toBeUndefined();
    expect(r.state.claims['2026-12-07']).toBeTruthy();
  });
});

describe('저장값 정규화', () => {
  it('깨진 값은 버리고 올바른 기록만 남긴다', () => {
    const state = normalizeWeeklyState({
      claims: {
        '2026-12-07': { transactionId: 'tx_weekly_0001', at: T0, points: 100 },
        'not-a-date': { transactionId: 'x', at: T0 },
        '2026-12-14': { at: T0 },
        '2026-12-21': null,
      },
    });
    expect(Object.keys(state.claims)).toEqual(['2026-12-07']);
    expect(normalizeWeeklyState(null)).toEqual({ claims: {} });
    expect(normalizeWeeklyState('garbage')).toEqual({ claims: {} });
  });
});
