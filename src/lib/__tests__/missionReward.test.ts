import { describe, it, expect } from 'vitest';
import {
  AD_COOLDOWN_MS,
  MISSION_REWARD_BANDS,
  MISSION_REWARD_MAX,
  MISSION_REWARD_MIN,
  claimMissionReward,
  createEmptyAdState,
  rollMissionReward,
  type AdMissionState,
} from '../adMissions';

const OK = { ok: true, mode: 'server' as const };
const DAY = '2026-12-09';
const T0 = new Date(2026, 11, 9, 10, 0, 0).getTime();
const tx = (n: number) => `tx_random_${String(n).padStart(4, '0')}`;

/** rng 값을 고정해 뽑기 1회를 결정적으로 만든다. */
const at = (r: number) => () => r;

describe('터치 보상 1~50P 가중치 랜덤 — 규칙', () => {
  it('구간 확률 합은 정확히 100%', () => {
    expect(MISSION_REWARD_BANDS.reduce((sum, b) => sum + b.weightPct, 0)).toBe(100);
  });

  it('최소 1P · 최대 50P 이고 구간이 빈틈·겹침 없이 이어진다', () => {
    expect(MISSION_REWARD_BANDS[0].min).toBe(MISSION_REWARD_MIN);
    expect(MISSION_REWARD_BANDS[MISSION_REWARD_BANDS.length - 1].max).toBe(MISSION_REWARD_MAX);
    for (let i = 1; i < MISSION_REWARD_BANDS.length; i++) {
      expect(MISSION_REWARD_BANDS[i].min).toBe(MISSION_REWARD_BANDS[i - 1].max + 1);
    }
  });

  it('rng 0 → 1P, rng 1 직전 → 50P (경계값)', () => {
    expect(rollMissionReward(at(0))).toBe(1);
    expect(rollMissionReward(at(0.999999999))).toBe(50);
  });

  it('rng 가 범위를 벗어나거나 NaN 이어도 1~50 정수를 돌려준다', () => {
    for (const r of [-1, 1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      const p = rollMissionReward(at(r));
      expect(Number.isInteger(p)).toBe(true);
      expect(p).toBeGreaterThanOrEqual(MISSION_REWARD_MIN);
      expect(p).toBeLessThanOrEqual(MISSION_REWARD_MAX);
    }
  });

  it('구간 경계에서 다음 구간으로 넘어간다 (10→11, 30→31, 40→41)', () => {
    // 각 구간 끝(r < 누적%)과 시작(r = 누적%)을 직접 확인
    expect(rollMissionReward(at(0.7999))).toBe(10);
    expect(rollMissionReward(at(0.8))).toBe(11);
    expect(rollMissionReward(at(0.8999))).toBe(30);
    expect(rollMissionReward(at(0.9))).toBe(31);
    expect(rollMissionReward(at(0.9699))).toBe(40);
    expect(rollMissionReward(at(0.97))).toBe(41);
  });

  it('구간 안에서는 균등 분포 — 같은 구간의 모든 값이 나온다', () => {
    const spans: Array<[number, number, number[]]> = [
      [0, 0.8, [1, 10]], // 1~10P
      [0.8, 0.9, [11, 30]], // 11~30P
      [0.9, 0.97, [31, 40]], // 31~40P
      [0.97, 1, [41, 50]], // 41~50P
    ];
    for (const [start, end, [min, max]] of spans) {
      const seen = new Set<number>();
      // 구간 안 200개 지점을 고르게 샘플링
      for (let i = 0; i < 200; i++) {
        const r = start + ((end - start) * (i + 0.5)) / 200;
        seen.add(rollMissionReward(at(r)));
      }
      expect(seen.size).toBe(max - min + 1);
      expect(Math.min(...seen)).toBe(min);
      expect(Math.max(...seen)).toBe(max);
    }
  });

  it('구간별 확률이 사양(80/10/7/3%)과 일치한다 (20만 회 실측)', () => {
    const N = 200_000;
    const inBand = MISSION_REWARD_BANDS.map(() => 0);
    for (let i = 0; i < N; i++) {
      const p = rollMissionReward();
      const idx = MISSION_REWARD_BANDS.findIndex((b) => p >= b.min && p <= b.max);
      expect(idx).toBeGreaterThanOrEqual(0);
      inBand[idx] += 1;
    }
    MISSION_REWARD_BANDS.forEach((band, i) => {
      expect(inBand[i] / N).toBeCloseTo(band.weightPct / 100, 1); // ±0.05 이내
    });
    // 값 자체도 항상 1~50 정수
    for (let i = 0; i < 2000; i++) {
      const p = rollMissionReward();
      expect(Number.isInteger(p)).toBe(true);
      expect(p).toBeGreaterThanOrEqual(1);
      expect(p).toBeLessThanOrEqual(50);
    }
  });
});

describe('터치 보상 적립 — 뽑은 값이 그대로 원장에 남는다', () => {
  const claimWith = (state: AdMissionState, r: number, n = 1) =>
    claimMissionReward(state, { dayKey: DAY, now: T0 + n * AD_COOLDOWN_MS, transactionId: tx(n), verification: OK, rng: at(r) });

  it('뽑힌 포인트가 결과값과 기록(missionViews)에 같이 남는다', () => {
    const r = claimWith(createEmptyAdState(), 0.985); // 41~50P 구간
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.points).toBeGreaterThanOrEqual(41);
    expect(r.points).toBeLessThanOrEqual(50);
    expect(r.state.days[DAY].missionViews[0]).toMatchObject({ points: r.points, transactionId: tx(1), at: T0 + AD_COOLDOWN_MS });
  });

  it('거절된 요청은 난수를 소모하지 않는다 (적립 확정 후에만 뽑는다)', () => {
    let calls = 0;
    const spy = () => {
      calls += 1;
      return 0.5;
    };
    // 검증 실패 → 미지급
    const bad = claimMissionReward(createEmptyAdState(), { dayKey: DAY, now: T0, transactionId: tx(9), verification: { ok: false }, rng: spy });
    expect(bad).toMatchObject({ ok: false, points: 0, reason: 'NOT_VERIFIED' });
    expect(calls).toBe(0);
  });

  it('하루 3회 각각 다른 포인트가 나올 수 있고, 합계가 보유 포인트 증가와 같다', () => {
    let state = createEmptyAdState();
    let total = 0;
    const rs = [0.05, 0.85, 0.99]; // 1~10P / 11~30P / 41~50P
    rs.forEach((r, i) => {
      const res = claimMissionReward(state, { dayKey: DAY, now: T0 + i * AD_COOLDOWN_MS, transactionId: tx(i + 1), verification: OK, rng: at(r) });
      expect(res.ok).toBe(true);
      if (!res.ok) return;
      total += res.points;
      state = res.state;
    });
    const recorded = state.days[DAY].missionViews.map((v) => v.points);
    expect(recorded).toHaveLength(3);
    expect(recorded.reduce((a, b) => a + b, 0)).toBe(total);
    expect(total).toBeGreaterThanOrEqual(3);
    expect(total).toBeLessThanOrEqual(150);
  });
});
