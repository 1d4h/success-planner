import { describe, it, expect } from 'vitest';
import { createEmptyLedger } from '../rewardLedger';
import { getWeekKey, getStreakFreezeStatus, isStreakAtRisk, restoreStreak, streakFreezeKey } from '../streakFreeze';
import { computeCurrentStreak } from '../habitHistory';
import {
  createSeededRng,
  getLuckyBoxStatus,
  openLuckyBox,
  rollLuckyPoints,
  LUCKY_MAX_POINTS,
  LUCKY_MIN_POINTS,
} from '../luckyBox';
import { claimRoutineMission, getRoutineStatus, ROUTINE_AD_POINTS } from '../routineMissions';
import {
  generateInviteCode,
  normalizeInviteCode,
  normalizeInviteState,
  registerFriendCode,
  validateInviteCode,
  INVITE_CODE_RE,
} from '../invite';

const OK = { ok: true, mode: 'local-demo' as const };
const ad = (n: number, verification = OK) => ({ transactionId: `tx_apptech_${String(n).padStart(4, '0')}`, verification });
const NOW = new Date(2026, 10, 28, 12).getTime();

describe('스트릭 부활', () => {
  // 2026-11-28 = 토요일. 11/23(월)~11/26(목) 연속 → 11/27(금) 놓침
  const history = ['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26'];
  const today = '2026-11-28';

  it('월요일 시작 주 키', () => {
    expect(getWeekKey('2026-11-28')).toBe('2026-11-23'); // 토 → 월
    expect(getWeekKey('2026-11-29')).toBe('2026-11-23'); // 일 → 같은 주
    expect(getWeekKey('2026-11-30')).toBe('2026-11-30'); // 월 → 새 주
  });

  it('마지막 체크인이 그저께일 때만 위기(버튼 표시)', () => {
    expect(isStreakAtRisk(history, today)).toBe(true);
    expect(isStreakAtRisk([...history, '2026-11-27'], today)).toBe(false); // 어제 체크인함
    expect(isStreakAtRisk(['2026-11-25'], today)).toBe(false); // 이미 이틀 이상 지남
    expect(isStreakAtRisk([], today)).toBe(false);
    expect(getStreakFreezeStatus([...history, '2026-11-28'], today, createEmptyLedger()).reason).toBe('NOT_AT_RISK');
  });

  it('복구 시 어제가 기록에 추가되고 스트릭이 이어진다', () => {
    expect(computeCurrentStreak(history, today)).toBe(0);
    expect(getStreakFreezeStatus(history, today, createEmptyLedger())).toMatchObject({ canRestore: true, streakIfRestored: 5 });
    const r = restoreStreak(history, createEmptyLedger(), { today, now: NOW, ad: ad(1) });
    expect(r).toMatchObject({ ok: true, streak: 5, restoredDay: '2026-11-27' });
    if (r.ok) {
      expect(r.history).toContain('2026-11-27');
      expect(computeCurrentStreak([...r.history, today], today)).toBe(6); // 오늘 체크인하면 6일
      expect(r.ledger.claims[streakFreezeKey(today)]).toMatchObject({ points: 0, source: 'ad' });
    }
  });

  it('주 1회 한도: 같은 주 두 번째 위기에는 사유 표시 후 차단, 다음 주(월)에는 가능', () => {
    const first = restoreStreak(['2026-11-24'], createEmptyLedger(), { today: '2026-11-26', now: NOW, ad: ad(1) });
    expect(first.ok).toBe(true);
    const status = getStreakFreezeStatus(history, today, first.ledger);
    expect(status).toMatchObject({ atRisk: true, usedThisWeek: true, canRestore: false, reason: 'WEEKLY_LIMIT' });
    expect(restoreStreak(history, first.ledger, { today, now: NOW, ad: ad(2) })).toMatchObject({ ok: false, reason: 'WEEKLY_LIMIT' });
    // 다음 주 월요일(11/30): 마지막 체크인 11/28 → 위기, 새 주라 가능
    expect(getStreakFreezeStatus(['2026-11-28'], '2026-11-30', first.ledger).canRestore).toBe(true);
  });

  it('광고 검증 실패 시 복구하지 않고 한도도 소모하지 않음', () => {
    const r = restoreStreak(history, createEmptyLedger(), { today, now: NOW, ad: ad(1, { ok: false } as never) });
    expect(r).toMatchObject({ ok: false, reason: 'NOT_VERIFIED' });
    expect(r.ledger.claims).toEqual({});
  });
});

describe('오늘의 행운 상자', () => {
  const day = '2026-11-28';

  it('보상 범위 5~50 (시드 주입, 경계값 포함)', () => {
    const rng = createSeededRng(42);
    const values = Array.from({ length: 2000 }, () => rollLuckyPoints(rng));
    expect(Math.min(...values)).toBe(LUCKY_MIN_POINTS);
    expect(Math.max(...values)).toBe(LUCKY_MAX_POINTS);
    expect(values.every((v) => Number.isInteger(v) && v >= 5 && v <= 50)).toBe(true);
    expect(rollLuckyPoints(() => 0)).toBe(5);
    expect(rollLuckyPoints(() => 0.9999999)).toBe(50);
    expect(rollLuckyPoints(() => 1.5)).toBe(50);
    expect(rollLuckyPoints(() => -1)).toBe(5);
  });

  it('같은 시드 → 같은 결과(재현 가능)', () => {
    const a = openLuckyBox(createEmptyLedger(), { day, now: NOW, checkedIn: true, mode: 'free', rng: createSeededRng(7) });
    const b = openLuckyBox(createEmptyLedger(), { day, now: NOW, checkedIn: true, mode: 'free', rng: createSeededRng(7) });
    expect(a.points).toBe(b.points);
  });

  it('체크인 전에는 열 수 없다', () => {
    expect(openLuckyBox(createEmptyLedger(), { day, now: NOW, checkedIn: false, mode: 'free' })).toMatchObject({ ok: false, reason: 'NOT_CHECKED_IN' });
  });

  it('무료 1회 → 광고 1회 → 그 이상 차단 (일 최대 2회)', () => {
    let ledger = createEmptyLedger();
    expect(openLuckyBox(ledger, { day, now: NOW, checkedIn: true, mode: 'ad', ad: ad(1) })).toMatchObject({ ok: false, reason: 'FREE_NOT_OPENED' });
    const free = openLuckyBox(ledger, { day, now: NOW, checkedIn: true, mode: 'free', rng: () => 0.5 });
    expect(free).toMatchObject({ ok: true, points: 28 });
    ledger = free.ledger;
    expect(openLuckyBox(ledger, { day, now: NOW, checkedIn: true, mode: 'free' })).toMatchObject({ ok: false, reason: 'ALREADY_OPENED' });
    const second = openLuckyBox(ledger, { day, now: NOW, checkedIn: true, mode: 'ad', rng: () => 0, ad: ad(1) });
    expect(second).toMatchObject({ ok: true, points: 5 });
    ledger = second.ledger;
    expect(openLuckyBox(ledger, { day, now: NOW, checkedIn: true, mode: 'ad', ad: ad(2) })).toMatchObject({ ok: false, reason: 'DAILY_LIMIT' });
    expect(getLuckyBoxStatus(ledger, day, true)).toMatchObject({ openedCount: 2, canOpenFree: false, canOpenWithAd: false, freePoints: 28, adPoints: 5 });
  });

  it('광고 상자: 검증 실패·transaction_id 재사용 차단, 날짜가 바뀌면 다시 무료 1회', () => {
    const free = openLuckyBox(createEmptyLedger(), { day, now: NOW, checkedIn: true, mode: 'free' }).ledger;
    expect(openLuckyBox(free, { day, now: NOW, checkedIn: true, mode: 'ad', ad: ad(1, { ok: false } as never) })).toMatchObject({ ok: false, reason: 'NOT_VERIFIED' });
    expect(openLuckyBox(free, { day, now: NOW, checkedIn: true, mode: 'ad' })).toMatchObject({ ok: false, reason: 'NOT_VERIFIED' });
    const routine = claimRoutineMission(free, { day, id: 'water', now: NOW, ad: ad(9) }).ledger;
    expect(openLuckyBox(routine, { day, now: NOW, checkedIn: true, mode: 'ad', ad: ad(9) })).toMatchObject({ ok: false, reason: 'DUPLICATE_TRANSACTION' });
    expect(getLuckyBoxStatus(free, '2026-11-29', true).canOpenFree).toBe(true);
  });
});

describe('데일리 초간단 루틴 미션', () => {
  const day = '2026-11-28';

  it('인증만으로는 적립되지 않고(광고 필수), 같은 날 같은 미션 중복 차단', () => {
    // 무광고 적립 경로 제거: 광고 시청·검증이 없으면 지급하지 않는다.
    const noAd = claimRoutineMission(createEmptyLedger(), { day, id: 'water', now: NOW });
    expect(noAd).toMatchObject({ ok: false, points: 0, reason: 'AD_REQUIRED' });
    expect(getRoutineStatus(noAd.ledger, day).find((m) => m.id === 'water')?.done).toBe(false);

    const r = claimRoutineMission(createEmptyLedger(), { day, id: 'water', now: NOW, ad: ad(1) });
    expect(r).toMatchObject({ ok: true, points: ROUTINE_AD_POINTS });
    expect(claimRoutineMission(r.ledger, { day, id: 'water', now: NOW, ad: ad(2) })).toMatchObject({ ok: false, reason: 'DUPLICATE_CLAIM' });
    expect(claimRoutineMission(r.ledger, { day, id: 'water', now: NOW })).toMatchObject({ ok: false, reason: 'DUPLICATE_CLAIM' });
    expect(claimRoutineMission(r.ledger, { day: '2026-11-29', id: 'water', now: NOW, ad: ad(3) }).ok).toBe(true);
  });

  it('광고 보고 받기 +15P, 검증 실패면 미지급', () => {
    const r = claimRoutineMission(createEmptyLedger(), { day, id: 'stretch', now: NOW, ad: ad(1) });
    expect(r).toMatchObject({ ok: true, points: ROUTINE_AD_POINTS });
    expect(getRoutineStatus(r.ledger, day).find((m) => m.id === 'stretch')).toMatchObject({ done: true, points: 15, source: 'ad' });
    expect(claimRoutineMission(createEmptyLedger(), { day, id: 'stretch', now: NOW, ad: ad(2, { ok: false } as never) })).toMatchObject({ ok: false, reason: 'NOT_VERIFIED' });
    expect(claimRoutineMission(createEmptyLedger(), { day, id: 'pushup', now: NOW, ad: ad(3) })).toMatchObject({ ok: false, reason: 'UNKNOWN_MISSION' });
  });
});

describe('초대 코드', () => {
  it('생성 코드는 형식에 맞고 혼동 문자를 쓰지 않는다', () => {
    const rng = createSeededRng(1);
    for (let i = 0; i < 200; i++) {
      const code = generateInviteCode(rng);
      expect(code).toMatch(INVITE_CODE_RE);
      expect(code.slice(3)).not.toMatch(/[01OIL]/);
    }
  });

  it.each([
    ['SP-AB23CD', true],
    ['sp-ab23cd', true],
    ['AB23CD', true],
    ['sp ab23 cd', true],
    ['SP-AB23C', false],
    ['SP-AB23CDE', false],
    ['SP-AB0OCD', false],
    ['SP-AB!3CD', false],
    ['', false],
  ])('형식 검증 %s → %s', (input, ok) => {
    expect(validateInviteCode(input, 'SP-ZZZZZZ').ok).toBe(ok);
  });

  it('정규화, 자기 코드 거부, 1회만 등록', () => {
    expect(normalizeInviteCode(' sp ab23cd ')).toBe('SP-AB23CD');
    const state = normalizeInviteState({ myCode: 'SP-MYC2DE' });
    expect(registerFriendCode(state, 'SP-MYC2DE', NOW)).toMatchObject({ ok: false, reason: 'SELF_CODE' });
    expect(registerFriendCode(state, '', NOW)).toMatchObject({ ok: false, reason: 'EMPTY' });
    const r = registerFriendCode(state, 'ab23cd', NOW);
    expect(r).toMatchObject({ ok: true, state: { registeredCode: 'SP-AB23CD', registeredAt: NOW } });
    if (r.ok) expect(registerFriendCode(r.state, 'SP-XY45ZW', NOW)).toMatchObject({ ok: false, reason: 'ALREADY_REGISTERED' });
  });

  it('손상된 저장값이면 새 코드를 발급', () => {
    expect(normalizeInviteState({ myCode: 'bad', registeredCode: 'x' })).toMatchObject({ registeredCode: null, myCode: expect.stringMatching(INVITE_CODE_RE) });
  });
});
