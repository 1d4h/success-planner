import { describe, it, expect, vi, afterEach } from 'vitest';
import { requestRewardGrant, REWARD_GRANT_TIMEOUT_MS } from '../rewardServer';
import { runRewardFlow, runAdGatedClaim, VERIFY_TIMEOUT_MESSAGE } from '../rewardFlow';
import { AD_RETRY_COOLDOWN_MS, shouldStartCooldown, cooldownSecondsLeft, adGuardLabel } from '../adGuard';
import { createEmptyAdState } from '../adMissions';
import type { RewardedAdResult } from '../admob';

// P1-1·P1-2 광고 예외처리 보완: 타임아웃·예외·쿨다운

const serverAd: RewardedAdResult = {
  outcome: 'rewarded', source: 'admob', transactionId: 'tx_timeout1', adUnitId: 'ca-app-pub-x/1', isTesting: false, userId: 'u1',
};
const simAd: RewardedAdResult = {
  outcome: 'rewarded', source: 'web-simulation', transactionId: 'tx_guard_0001', adUnitId: 'web-simulation', isTesting: true,
};

afterEach(() => vi.useRealTimers());

describe('requestRewardGrant — AbortController 타임아웃 (P1-2)', () => {
  it('제한 시간은 8~10초 범위', () => {
    expect(REWARD_GRANT_TIMEOUT_MS).toBeGreaterThanOrEqual(8_000);
    expect(REWARD_GRANT_TIMEOUT_MS).toBeLessThanOrEqual(10_000);
  });

  it('응답이 오지 않으면 제한 시간 뒤 TIMEOUT 으로 끝나고 요청을 abort 한다', async () => {
    vi.useFakeTimers();
    let signal: AbortSignal | undefined;
    const fetchImpl = vi.fn((_url: string, init?: RequestInit) => {
      signal = init?.signal ?? undefined;
      return new Promise<Response>(() => {}); // 영원히 응답 없음
    });
    const p = requestRewardGrant(serverAd, { serverUrl: 'https://x.app', kind: 'mission', fetchImpl: fetchImpl as unknown as typeof fetch });
    await vi.advanceTimersByTimeAsync(REWARD_GRANT_TIMEOUT_MS + 10);
    await expect(p).resolves.toEqual({ ok: false, mode: 'server', reason: 'TIMEOUT' });
    expect(signal?.aborted).toBe(true);
  });

  it('응답 본문(json) 읽기가 멈춰도 TIMEOUT', async () => {
    vi.useFakeTimers();
    const fetchImpl = vi.fn(async () => ({ ok: true, status: 200, json: () => new Promise(() => {}) }) as unknown as Response);
    const p = requestRewardGrant(serverAd, { serverUrl: 'https://x.app', kind: 'mission', fetchImpl, timeoutMs: 1000 });
    await vi.advanceTimersByTimeAsync(1001);
    await expect(p).resolves.toMatchObject({ ok: false, reason: 'TIMEOUT' });
  });

  it('PENDING 재조회가 제한 시간을 넘기면 더 기다리지 않고 TIMEOUT', async () => {
    const fetchImpl = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ granted: false, reason: 'PENDING' }) }) as unknown as Response);
    const sleepImpl = vi.fn(async () => {});
    const r = await requestRewardGrant(serverAd, { serverUrl: 'https://x.app', kind: 'mission', fetchImpl, sleepImpl, pollDelayMs: 5000, timeoutMs: 1000 });
    expect(r).toMatchObject({ ok: false, reason: 'TIMEOUT' });
    expect(sleepImpl).not.toHaveBeenCalled();
  });
});

describe('runRewardFlow / runAdGatedClaim — 어떤 경우에도 결과로 끝난다 (P1-2)', () => {
  const flowDeps = () => ({
    kind: 'mission' as const,
    dayKey: '2026-12-16',
    now: () => new Date(2026, 11, 16, 9).getTime(),
    getState: () => createEmptyAdState(),
    showAd: vi.fn(async () => simAd),
    requestGrant: vi.fn(async () => ({ ok: true, mode: 'local-demo' as const })),
  });

  it('검증 TIMEOUT → VERIFY_TIMEOUT 미지급 결과("보상 확인이 지연되고 있어요")', async () => {
    const deps = { ...flowDeps(), requestGrant: vi.fn(async () => ({ ok: false, mode: 'server' as const, reason: 'TIMEOUT' })) };
    const r = await runRewardFlow(deps);
    expect(r).toMatchObject({ ok: false, points: 0, reason: 'VERIFY_TIMEOUT', message: VERIFY_TIMEOUT_MESSAGE });
    expect(r.message).toMatch(/보상 확인이 지연되고 있어요/);
  });

  it('showAd 예외 → FLOW_ERROR 결과(throw 하지 않음)', async () => {
    const deps = { ...flowDeps(), showAd: vi.fn(async () => { throw new Error('sdk crash'); }) };
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await expect(runRewardFlow(deps)).resolves.toMatchObject({ ok: false, points: 0, reason: 'FLOW_ERROR' });
  });

  it('requestGrant 예외 → FLOW_ERROR 결과', async () => {
    const deps = { ...flowDeps(), requestGrant: vi.fn(async () => { throw new Error('boom'); }) };
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await expect(runRewardFlow(deps)).resolves.toMatchObject({ ok: false, reason: 'FLOW_ERROR' });
  });

  it('범용 흐름: 검증 TIMEOUT 이면 claim 을 부르지 않고 미지급', async () => {
    const claim = vi.fn(() => ({ ok: true, points: 10, message: 'x' }));
    const r = await runAdGatedClaim({
      precheck: () => null,
      showAd: async () => simAd,
      requestGrant: async () => ({ ok: false, mode: 'server', reason: 'TIMEOUT' }),
      claim,
    });
    expect(r).toMatchObject({ ok: false, points: 0, reason: 'VERIFY_TIMEOUT' });
    expect(claim).not.toHaveBeenCalled();
  });

  it('범용 흐름: claim 예외 → FLOW_ERROR 결과', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const r = await runAdGatedClaim({
      precheck: () => null,
      showAd: async () => simAd,
      requestGrant: async () => ({ ok: true, mode: 'local-demo' }),
      claim: () => { throw new Error('ledger'); },
    });
    expect(r).toMatchObject({ ok: false, points: 0, reason: 'FLOW_ERROR' });
  });

  it('범용 흐름: 검증 실패로 미지급이면 reason NOT_VERIFIED', async () => {
    const r = await runAdGatedClaim({
      precheck: () => null,
      showAd: async () => simAd,
      requestGrant: async () => ({ ok: false, mode: 'server', reason: 'HTTP_500' }),
      claim: () => ({ ok: false, points: 0, message: '검증 실패' }),
    });
    expect(r).toMatchObject({ ok: false, reason: 'NOT_VERIFIED' });
  });
});

describe('adGuard — 쿨다운 (P1-1)', () => {
  it('쿨다운 값은 10~60초', () => {
    expect(AD_RETRY_COOLDOWN_MS).toBeGreaterThanOrEqual(10_000);
    expect(AD_RETRY_COOLDOWN_MS).toBeLessThanOrEqual(60_000);
  });

  it('광고 로드 실패·검증 실패/지연·예외에만 쿨다운, 사용자 닫기·사전 거절·성공은 제외', () => {
    expect(shouldStartCooldown({ ok: false, reason: 'AD_FAILED', skippedAd: false })).toBe(true);
    expect(shouldStartCooldown({ ok: false, reason: 'VERIFY_TIMEOUT', skippedAd: false })).toBe(true);
    expect(shouldStartCooldown({ ok: false, reason: 'NOT_VERIFIED', skippedAd: false })).toBe(true);
    expect(shouldStartCooldown({ ok: false, reason: 'FLOW_ERROR', skippedAd: false })).toBe(true);
    expect(shouldStartCooldown({ ok: false, reason: 'AD_NOT_COMPLETED', skippedAd: false })).toBe(false);
    expect(shouldStartCooldown({ ok: false, reason: 'DAILY_LIMIT', skippedAd: true })).toBe(false);
    expect(shouldStartCooldown({ ok: true })).toBe(false);
  });

  it('남은 초 계산과 버튼 문구', () => {
    expect(cooldownSecondsLeft(10_500, 0)).toBe(11);
    expect(cooldownSecondsLeft(1000, 2000)).toBe(0);
    expect(adGuardLabel(true, 0)).toBe('광고 불러오는 중…');
    expect(adGuardLabel(false, 12)).toBe('12초 후 다시 시도');
    expect(adGuardLabel(false, 0)).toBeNull();
  });
});
