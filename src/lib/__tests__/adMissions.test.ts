import { describe, it, expect } from 'vitest';
import {
  AD_COOLDOWN_MS,
  CHECKIN_BONUS_POINTS,
  DAILY_AD_LIMIT,
  MISSION_REWARD_MAX,
  MISSION_REWARD_MIN,
  claimCheckInBonus,
  claimMissionReward,
  createEmptyAdState,
  getCheckInBonusStatus,
  getMissionStatus,
  normalizeAdState,
  type AdMissionState,
} from '../adMissions';

const OK = { ok: true, mode: 'server' as const };
const DAY = '2026-11-28';
const T0 = new Date(2026, 10, 28, 10, 0, 0).getTime();
const tx = (n: number) => `tx_test_${String(n).padStart(4, '0')}`;

function watchMany(count: number, start = T0) {
  let state: AdMissionState = createEmptyAdState();
  for (let i = 0; i < count; i++) {
    const r = claimMissionReward(state, { dayKey: DAY, now: start + i * AD_COOLDOWN_MS, transactionId: tx(i), verification: OK });
    expect(r.ok).toBe(true);
    state = r.state;
  }
  return state;
}

describe('오늘의 광고 미션', () => {
  it('성공 시 미션 보상을 적립하고 횟수를 기록한다', () => {
    const r = claimMissionReward(createEmptyAdState(), { dayKey: DAY, now: T0, transactionId: tx(1), verification: OK });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.points).toBeGreaterThanOrEqual(MISSION_REWARD_MIN);
    expect(r.points).toBeLessThanOrEqual(MISSION_REWARD_MAX);
    expect(r.state.days[DAY].missionViews[0].points).toBe(r.points);
    expect(getMissionStatus(r.state, DAY, T0).used).toBe(1);
  });

  it(`하루 ${DAILY_AD_LIMIT}회를 초과하면 차단한다`, () => {
    const state = watchMany(DAILY_AD_LIMIT);
    const later = T0 + 10 * AD_COOLDOWN_MS;
    expect(getMissionStatus(state, DAY, later)).toMatchObject({ used: DAILY_AD_LIMIT, remaining: 0, canWatch: false, reason: 'DAILY_LIMIT' });
    const r = claimMissionReward(state, { dayKey: DAY, now: later, transactionId: tx(99), verification: OK });
    expect(r).toMatchObject({ ok: false, points: 0, reason: 'DAILY_LIMIT' });
    expect(r.state).toBe(state);
  });

  it('60초 쿨다운 동안은 차단하고 남은 시간을 알려준다', () => {
    const state = watchMany(1);
    const s = getMissionStatus(state, DAY, T0 + 15_000);
    expect(s).toMatchObject({ canWatch: false, reason: 'COOLDOWN', cooldownRemainingMs: 45_000, lastViewedAt: T0 });
    expect(claimMissionReward(state, { dayKey: DAY, now: T0 + 59_999, transactionId: tx(2), verification: OK }))
      .toMatchObject({ ok: false, reason: 'COOLDOWN' });
    expect(claimMissionReward(state, { dayKey: DAY, now: T0 + 60_000, transactionId: tx(2), verification: OK }).ok).toBe(true);
  });

  it('쿨다운 표시는 60초를 넘지 않는다(시계 오차 보정)', () => {
    expect(getMissionStatus(watchMany(1), DAY, T0 - 1500).cooldownRemainingMs).toBe(AD_COOLDOWN_MS);
  });

  it('같은 transaction_id 는 두 번 적립되지 않는다', () => {
    const state = watchMany(1);
    const r = claimMissionReward(state, { dayKey: DAY, now: T0 + 2 * AD_COOLDOWN_MS, transactionId: tx(0), verification: OK });
    expect(r).toMatchObject({ ok: false, points: 0, reason: 'DUPLICATE_TRANSACTION' });
  });

  it('형식이 잘못된 transaction_id 는 거부한다', () => {
    expect(claimMissionReward(createEmptyAdState(), { dayKey: DAY, now: T0, transactionId: 'x', verification: OK }))
      .toMatchObject({ ok: false, reason: 'INVALID_TRANSACTION' });
  });

  it('검증(SSV) 실패면 미지급', () => {
    const r = claimMissionReward(createEmptyAdState(), { dayKey: DAY, now: T0, transactionId: tx(1), verification: { ok: false, reason: 'BAD_SIGNATURE' } });
    expect(r).toMatchObject({ ok: false, points: 0, reason: 'NOT_VERIFIED' });
    expect(r.state.usedTransactionIds).toEqual([]);
  });

  it('날짜가 바뀌면 횟수가 리셋된다 (기록은 날짜별 저장)', () => {
    const state = watchMany(DAILY_AD_LIMIT);
    const nextDay = '2026-11-29';
    const tomorrow = new Date(2026, 10, 29, 9, 0).getTime();
    expect(getMissionStatus(state, nextDay, tomorrow)).toMatchObject({ used: 0, canWatch: true });
    const r = claimMissionReward(state, { dayKey: nextDay, now: tomorrow, transactionId: tx(50), verification: OK });
    expect(r.ok).toBe(true);
    expect(Object.keys(r.state.days).sort()).toEqual([DAY, nextDay]);
  });

  it('자정을 넘겨도 쿨다운은 유지된다', () => {
    const late = new Date(2026, 10, 28, 23, 59, 50).getTime();
    const state = watchMany(1, late);
    expect(getMissionStatus(state, '2026-11-29', late + 20_000).reason).toBe('COOLDOWN');
  });

  it('손상된 저장값은 빈 상태로 정규화한다', () => {
    expect(normalizeAdState('garbage')).toEqual(createEmptyAdState());
    expect(normalizeAdState({ days: null, usedTransactionIds: [1, 'tx_ok_123456'] })).toEqual({ days: {}, usedTransactionIds: ['tx_ok_123456'] });
  });
});

describe('체크인 광고 보너스', () => {
  const base = { dayKey: DAY, now: T0, verification: OK };

  it(`체크인 후 광고 시청 시 +${CHECKIN_BONUS_POINTS}P 적립`, () => {
    const r = claimCheckInBonus(createEmptyAdState(), { ...base, transactionId: tx(1), slot: 'morning', checkedIn: true });
    expect(r).toMatchObject({ ok: true, points: 20 });
    expect(getCheckInBonusStatus(r.state, DAY, 'morning', true)).toMatchObject({ slotClaimed: true, canClaim: false, reason: 'ALREADY_CLAIMED' });
  });

  it('체크인 전에는 받을 수 없다', () => {
    expect(claimCheckInBonus(createEmptyAdState(), { ...base, transactionId: tx(1), slot: 'evening', checkedIn: false }))
      .toMatchObject({ ok: false, reason: 'NOT_CHECKED_IN' });
  });

  it('체크인당 1회, 하루 최대 2회(모닝+이브닝)', () => {
    let state = createEmptyAdState();
    let r = claimCheckInBonus(state, { ...base, transactionId: tx(1), slot: 'morning', checkedIn: true });
    state = r.state;
    expect(claimCheckInBonus(state, { ...base, transactionId: tx(2), slot: 'morning', checkedIn: true })).toMatchObject({ ok: false, reason: 'ALREADY_CLAIMED' });
    r = claimCheckInBonus(state, { ...base, transactionId: tx(3), slot: 'evening', checkedIn: true });
    expect(r.ok).toBe(true);
    expect(getCheckInBonusStatus(r.state, DAY, 'evening', true).claimedToday).toBe(2);
  });

  it('보너스와 미션 사이에서도 transaction_id 재사용을 막는다', () => {
    const m = claimMissionReward(createEmptyAdState(), { ...base, transactionId: tx(7) });
    expect(claimCheckInBonus(m.state, { ...base, transactionId: tx(7), slot: 'morning', checkedIn: true }))
      .toMatchObject({ ok: false, reason: 'DUPLICATE_TRANSACTION' });
  });

  it('다음 날에는 다시 받을 수 있다', () => {
    const r = claimCheckInBonus(createEmptyAdState(), { ...base, transactionId: tx(1), slot: 'morning', checkedIn: true });
    expect(getCheckInBonusStatus(r.state, '2026-11-29', 'morning', true).canClaim).toBe(true);
  });
});
