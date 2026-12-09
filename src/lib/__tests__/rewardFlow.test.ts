import { describe, it, expect, vi } from 'vitest';
import { runRewardFlow } from '../rewardFlow';
import { createEmptyAdState, type AdMissionState } from '../adMissions';
import { showRewardedAd, getAdConfig, generateTransactionId, TEST_ADMOB_IDS, type RewardedAdResult } from '../admob';

const DAY = '2026-11-28';
const NOW = new Date(2026, 10, 28, 9, 0).getTime();

const makeDeps = (over: Partial<Parameters<typeof runRewardFlow>[0]> = {}) => {
  let state: AdMissionState = createEmptyAdState();
  let n = 0;
  const showAd = vi.fn(async (): Promise<RewardedAdResult> => ({
    outcome: 'rewarded', source: 'web-simulation', transactionId: `tx_flow_${n++}xxxx`, adUnitId: 'web-simulation', isTesting: true,
  }));
  return {
    deps: {
      kind: 'morning' as const,
      checkedIn: true,
      dayKey: DAY,
      now: () => NOW,
      getState: () => state,
      showAd,
      requestGrant: vi.fn(async () => ({ ok: true, mode: 'local-demo' as const })),
      ...over,
    },
    setState: (s: AdMissionState) => { state = s; },
    showAd,
  };
};

describe('runRewardFlow', () => {
  it('모닝 체크인 보너스: 광고 시청 → 검증 → +20P', async () => {
    const { deps } = makeDeps();
    const r = await runRewardFlow(deps);
    expect(r).toMatchObject({ ok: true, points: 20 });
    if (r.ok) expect(r.demoWarning).toMatch(/데모 모드/);
  });

  it('SSV(서버) 검증 실패 시 미지급, 상태 불변', async () => {
    const { deps } = makeDeps({ requestGrant: vi.fn(async () => ({ ok: false, mode: 'server' as const, reason: 'BAD_SIGNATURE' })) });
    const r = await runRewardFlow(deps);
    expect(r).toMatchObject({ ok: false, points: 0, reason: 'NOT_VERIFIED' });
    expect(deps.getState().usedTransactionIds).toEqual([]);
  });

  it('이미 받은 보너스는 광고를 띄우지 않고 이유를 반환', async () => {
    const { deps, setState, showAd } = makeDeps();
    const first = await runRewardFlow(deps);
    if (first.ok) setState(first.state);
    showAd.mockClear();
    const second = await runRewardFlow(deps);
    expect(second).toMatchObject({ ok: false, reason: 'ALREADY_CLAIMED', skippedAd: true });
    expect(showAd).not.toHaveBeenCalled();
  });

  it('광고를 닫으면 미지급', async () => {
    const { deps } = makeDeps({
      showAd: async () => ({ outcome: 'dismissed', source: 'web-simulation', transactionId: 'tx_dismissed1', adUnitId: 'w', isTesting: true }),
    });
    expect(await runRewardFlow(deps)).toMatchObject({ ok: false, reason: 'AD_NOT_COMPLETED' });
  });
});

describe('admob 추상화', () => {
  it('환경변수가 없으면 Google 테스트 ID, 테스트 모드', () => {
    expect(getAdConfig({}, 'android')).toMatchObject({ appId: TEST_ADMOB_IDS.android.appId, rewardedAdUnitId: TEST_ADMOB_IDS.android.rewarded, isTesting: true, usingTestIds: true });
    expect(getAdConfig({}, 'ios').rewardedAdUnitId).toBe(TEST_ADMOB_IDS.ios.rewarded);
  });

  it('실제 ID 는 환경변수로만, VITE_ADMOB_TESTING=false 일 때만 실광고', () => {
    const env = { VITE_ADMOB_APP_ID: 'ca-app-pub-0000000000000000~1', VITE_ADMOB_REWARDED_AD_UNIT_ID: 'ca-app-pub-0000000000000000/2' };
    expect(getAdConfig(env, 'android').isTesting).toBe(true);
    expect(getAdConfig({ ...env, VITE_ADMOB_TESTING: 'false' }, 'android')).toMatchObject({ isTesting: false, usingTestIds: false });
  });

  it('웹에서는 5초 시뮬레이션으로 폴백', async () => {
    const present = vi.fn(async () => true);
    const r = await showRewardedAd({ presentWebSimulation: present, native: false });
    expect(present).toHaveBeenCalledOnce();
    expect(r).toMatchObject({ outcome: 'rewarded', source: 'web-simulation', isTesting: true });
  });

  it('네이티브에서 플러그인 로드가 실패하면 시뮬레이션으로 대체하지 않고 실패로 끝난다', async () => {
    const present = vi.fn(async () => false);
    const r = await showRewardedAd({
      presentWebSimulation: present,
      native: true,
      loadAdMobModule: async () => { throw new Error('Failed to resolve module specifier'); },
    });
    // 광고 없이 시뮬레이션 보상을 주면 무한 적립이 되므로 네이티브는 fail-closed.
    expect(r).toMatchObject({ outcome: 'failed', source: 'admob' });
    expect(present).not.toHaveBeenCalled();
  });

  it('네이티브에서 광고를 닫으면(REWARDED_AD_CANCELLED) 보상 없이 dismissed', async () => {
    const AdMob = {
      initialize: vi.fn(async () => {}),
      prepareRewardVideoAd: vi.fn(async () => ({})),
      showRewardVideoAd: vi.fn(async () => {
        throw Object.assign(new Error('Rewarded ad dismissed before earning a reward.'), { code: 'REWARDED_AD_CANCELLED' });
      }),
    };
    const r = await showRewardedAd({
      presentWebSimulation: vi.fn(), native: true, userId: 'u1', customData: 'mission',
      config: getAdConfig({}, 'android'), loadAdMobModule: async () => ({ AdMob }),
    });
    expect(r).toMatchObject({ outcome: 'dismissed', source: 'admob' });
  });

  it('네이티브 광고 로드 실패(no fill)는 failed 로 끝나고 보상을 주지 않는다', async () => {
    const AdMob = {
      initialize: vi.fn(async () => {}),
      prepareRewardVideoAd: vi.fn(async () => { throw Object.assign(new Error('No fill'), { code: 'ERROR_CODE_NO_FILL' }); }),
      showRewardVideoAd: vi.fn(async () => ({ type: 'point', amount: 1 })),
    };
    const r = await showRewardedAd({
      presentWebSimulation: vi.fn(), native: true, userId: 'u1', customData: 'mission',
      config: getAdConfig({}, 'android'), loadAdMobModule: async () => ({ AdMob }),
    });
    expect(r).toMatchObject({ outcome: 'failed', source: 'admob' });
  });

  it('네이티브 + 플러그인: AdMob Rewarded 를 테스트 ID 와 SSV 옵션으로 호출', async () => {
    const AdMob = {
      initialize: vi.fn(async () => {}),
      prepareRewardVideoAd: vi.fn(async () => ({})),
      showRewardVideoAd: vi.fn(async () => ({ type: 'point', amount: 10 })),
    };
    const r = await showRewardedAd({
      presentWebSimulation: vi.fn(), native: true, userId: 'u1', customData: 'mission',
      config: getAdConfig({}, 'android'), loadAdMobModule: async () => ({ AdMob }),
    });
    expect(AdMob.prepareRewardVideoAd).toHaveBeenCalledWith(expect.objectContaining({
      adId: TEST_ADMOB_IDS.android.rewarded, isTesting: true, ssv: { userId: 'u1', customData: 'mission' },
    }));
    expect(r).toMatchObject({ outcome: 'rewarded', source: 'admob', rewardAmount: 10 });
  });

  it('transaction_id 는 매번 고유하고 형식이 유효', () => {
    const ids = new Set(Array.from({ length: 50 }, generateTransactionId));
    expect(ids.size).toBe(50);
    for (const id of ids) expect(id).toMatch(/^[A-Za-z0-9_-]{8,128}$/);
  });
});
