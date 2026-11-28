import { describe, it, expect, vi } from 'vitest';
import {
  STEP_MILESTONES,
  getReachedMilestones,
  getStepMissionStatus,
  claimStepMilestone,
  getClaimedStepMilestones,
  stepClaimKey,
} from '../stepMissions';
import { createEmptyLedger, claimInLedger, normalizeLedger } from '../rewardLedger';
import {
  addSimulatedSteps,
  getStepsForDay,
  normalizeStepLog,
  setStepsForDay,
  connectNativePedometer,
  readNativeTodaySteps,
  getPedometerMode,
  MAX_DAILY_STEPS,
} from '../pedometer';
import { runAdGatedClaim } from '../rewardFlow';

const DAY = '2026-11-28';
const NOW = new Date(2026, 10, 28, 12).getTime();
const OK = { ok: true, mode: 'local-demo' as const };

describe('12단계 마일스톤 도달 판정', () => {
  it('정확히 12단계: 100 ~ 10,000걸음', () => {
    expect(STEP_MILESTONES).toEqual([100, 500, 1000, 2000, 3000, 4000, 5000, 6000, 7000, 8000, 9000, 10000]);
  });

  it.each([
    [0, 0], [99, 0], [100, 1], [499, 1], [500, 2], [1000, 3], [5500, 7], [9999, 11], [10000, 12], [25000, 12],
  ])('%i걸음 → %i단계 도달', (steps, count) => {
    expect(getReachedMilestones(steps)).toHaveLength(count);
  });

  it('다음 목표·남은 걸음·진행률 계산', () => {
    const s = getStepMissionStatus(2300, createEmptyLedger(), DAY);
    expect(s).toMatchObject({ reachedCount: 4, nextTarget: 3000, remainingToNext: 700, progressPercent: 33 });
    expect(getStepMissionStatus(10000, createEmptyLedger(), DAY)).toMatchObject({ nextTarget: null, remainingToNext: 0, progressPercent: 100 });
  });
});

describe('마일스톤 수령', () => {
  it('도달 시 기본 +5P 적립, 수령 단계는 체크 처리', () => {
    const r = claimStepMilestone(createEmptyLedger(), { day: DAY, milestone: 500, steps: 600, now: NOW });
    expect(r).toMatchObject({ ok: true, points: 5 });
    const status = getStepMissionStatus(600, r.ledger, DAY);
    expect(status.milestones.find((m) => m.milestone === 500)).toMatchObject({ claimed: true, canClaim: false });
    expect(status.milestones.find((m) => m.milestone === 100)).toMatchObject({ reached: true, claimed: false, canClaim: true });
  });

  it('미도달이면 수령 불가', () => {
    expect(claimStepMilestone(createEmptyLedger(), { day: DAY, milestone: 1000, steps: 999, now: NOW }))
      .toMatchObject({ ok: false, points: 0, reason: 'NOT_REACHED' });
    expect(claimStepMilestone(createEmptyLedger(), { day: DAY, milestone: 1234, steps: 5000, now: NOW }))
      .toMatchObject({ ok: false, reason: 'INVALID_MILESTONE' });
  });

  it('같은 날짜·같은 마일스톤 중복 수령 차단 (멱등키 step-{date}-{milestone})', () => {
    const first = claimStepMilestone(createEmptyLedger(), { day: DAY, milestone: 100, steps: 100, now: NOW });
    expect(Object.keys(first.ledger.claims)).toEqual(['step-2026-11-28-100']);
    expect(stepClaimKey(DAY, 100)).toBe('step-2026-11-28-100');
    expect(claimStepMilestone(first.ledger, { day: DAY, milestone: 100, steps: 100, now: NOW + 1 }))
      .toMatchObject({ ok: false, reason: 'DUPLICATE_CLAIM' });
    // 광고 2배로 다시 받으려 해도 차단
    expect(claimStepMilestone(first.ledger, { day: DAY, milestone: 100, steps: 100, now: NOW, ad: { transactionId: 'tx_step_00001', verification: OK } }))
      .toMatchObject({ ok: false, reason: 'DUPLICATE_CLAIM' });
  });

  it('광고 2배 선택 시 +10P, 검증 실패면 미지급, transaction_id 재사용 차단', () => {
    const r = claimStepMilestone(createEmptyLedger(), { day: DAY, milestone: 100, steps: 150, now: NOW, ad: { transactionId: 'tx_step_00001', verification: OK } });
    expect(r).toMatchObject({ ok: true, points: 10 });
    expect(r.ledger.claims['step-2026-11-28-100']).toMatchObject({ source: 'ad', transactionId: 'tx_step_00001' });
    expect(claimStepMilestone(createEmptyLedger(), { day: DAY, milestone: 100, steps: 150, now: NOW, ad: { transactionId: 'tx_step_00002', verification: { ok: false } } }))
      .toMatchObject({ ok: false, reason: 'NOT_VERIFIED' });
    expect(claimStepMilestone(r.ledger, { day: DAY, milestone: 500, steps: 600, now: NOW, ad: { transactionId: 'tx_step_00001', verification: OK } }))
      .toMatchObject({ ok: false, reason: 'DUPLICATE_TRANSACTION' });
  });

  it('광고 어댑터 흐름(runAdGatedClaim)으로 2배 적립', async () => {
    let ledger = createEmptyLedger();
    const result = await runAdGatedClaim({
      precheck: () => null,
      showAd: async () => ({ outcome: 'rewarded', source: 'web-simulation', transactionId: 'tx_flow_step01', adUnitId: 'web-simulation', isTesting: true }),
      requestGrant: async () => OK,
      claim: (ad) => {
        const r = claimStepMilestone(ledger, { day: DAY, milestone: 1000, steps: 1200, now: NOW, ad });
        if (r.ok) ledger = r.ledger;
        return { ok: r.ok, points: r.points, message: '' };
      },
    });
    expect(result).toMatchObject({ ok: true, points: 10 });
    expect(result.demoWarning).toMatch(/데모/);
  });

  it('날짜가 바뀌면 수령 기록·걸음수가 리셋된다', () => {
    const r = claimStepMilestone(createEmptyLedger(), { day: DAY, milestone: 100, steps: 100, now: NOW });
    expect(getClaimedStepMilestones(r.ledger, DAY)).toEqual([100]);
    expect(getClaimedStepMilestones(r.ledger, '2026-11-29')).toEqual([]);
    expect(claimStepMilestone(r.ledger, { day: '2026-11-29', milestone: 100, steps: 100, now: NOW + 86_400_000 }).ok).toBe(true);
    const log = addSimulatedSteps({}, DAY, 1000);
    expect(getStepsForDay(log, DAY)).toBe(1000);
    expect(getStepsForDay(log, '2026-11-29')).toBe(0);
  });
});

describe('걸음수 시뮬레이터·저장', () => {
  it('+100/+500/+1,000 누적, 상한·음수 보정, 14일 보관', () => {
    let log = {};
    for (const n of [100, 500, 1000]) log = addSimulatedSteps(log, DAY, n);
    expect(getStepsForDay(log, DAY)).toBe(1600);
    expect(getStepsForDay(setStepsForDay({}, DAY, 10 ** 9), DAY)).toBe(MAX_DAILY_STEPS);
    expect(getStepsForDay(addSimulatedSteps({}, DAY, -50), DAY)).toBe(0);
    let many = {};
    for (let d = 1; d <= 20; d++) many = setStepsForDay(many, `2026-11-${String(d).padStart(2, '0')}`, d);
    expect(Object.keys(many)).toHaveLength(14);
    expect(normalizeStepLog({ bad: 1, '2026-11-28': '300', '2026-11-27': -5 })).toEqual({ '2026-11-28': 300, '2026-11-27': 0 });
  });
});

describe('네이티브 건강 앱 어댑터', () => {
  it('웹이면 web 모드', () => {
    expect(getPedometerMode(false)).toBe('web');
    expect(getPedometerMode(true)).toBe('native');
  });

  it('플러그인이 없으면 미연결(unavailable)/null', async () => {
    const missing = async () => { throw new Error('Cannot find module'); };
    expect((await connectNativePedometer(missing)).status).toBe('unavailable');
    expect(await readNativeTodaySteps(new Date(), missing)).toBeNull();
  });

  it('플러그인이 있으면 권한 요청 후 오늘 걸음수 합산', async () => {
    const Health = {
      isHealthAvailable: vi.fn(async () => ({ available: true })),
      requestHealthPermissions: vi.fn(async () => ({})),
      queryAggregated: vi.fn(async () => ({ aggregatedData: [{ value: 3200 }, { value: 800 }] })),
    };
    const loader = async () => ({ Health });
    expect((await connectNativePedometer(loader)).status).toBe('connected');
    expect(Health.requestHealthPermissions).toHaveBeenCalledWith({ permissions: ['READ_STEPS'] });
    expect(await readNativeTodaySteps(new Date(2026, 10, 28, 15), loader)).toBe(4000);
  });

  it('권한 거부 시 denied', async () => {
    const Health = { isHealthAvailable: async () => ({ available: true }), requestHealthPermissions: async () => { throw new Error('denied'); }, queryAggregated: async () => ({}) };
    expect((await connectNativePedometer(async () => ({ Health }))).status).toBe('denied');
  });
});

describe('보상 원장', () => {
  it('손상 데이터 정규화 & 오래된 기록 정리', () => {
    expect(normalizeLedger([1, 2])).toEqual(createEmptyLedger());
    let l = createEmptyLedger();
    l = claimInLedger(l, { key: 'old', day: '2026-08-01', now: 0, points: 1 }).ledger;
    l = claimInLedger(l, { key: 'new', day: DAY, now: 1, points: 1 }).ledger;
    expect(Object.keys(l.claims)).toEqual(['new']);
  });
});
