import { describe, it, expect, vi } from 'vitest';
import { requestRewardGrant } from '../rewardServer';
import type { RewardedAdResult } from '../admob';

const ad: RewardedAdResult = {
  outcome: 'rewarded',
  source: 'admob',
  transactionId: 'tx_abc',
  adUnitId: 'ca-app-pub-7511857276293910/8042760985',
  isTesting: false,
  userId: 'd0123456789abcdef0123456789abcdef',
};

const jsonResponse = (body: unknown, ok = true, status = 200) =>
  ({ ok, status, json: async () => body }) as unknown as Response;

describe('requestRewardGrant — 서버(SSV) 확인', () => {
  it('서버가 granted=true 를 주면 적립 가능(server 모드)', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ granted: true }));
    const r = await requestRewardGrant(ad, { serverUrl: 'https://x.app/api', kind: 'mission', fetchImpl });
    expect(r).toEqual({ ok: true, mode: 'server' });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://x.app/api/rewards/verify');
    expect(JSON.parse(String(init.body))).toEqual({
      transactionId: 'tx_abc',
      kind: 'mission',
      userId: ad.userId,
      adUnitId: ad.adUnitId,
    });
  });

  it('SSV 콜백이 늦으면 PENDING 을 재조회해 결국 적립한다', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ granted: false, reason: 'PENDING' }))
      .mockResolvedValueOnce(jsonResponse({ granted: false, reason: 'PENDING' }))
      .mockResolvedValueOnce(jsonResponse({ granted: true }));
    const sleepImpl = vi.fn(async () => {});
    const r = await requestRewardGrant(ad, { serverUrl: 'https://x.app/api', kind: 'mission', fetchImpl, sleepImpl });
    expect(r).toEqual({ ok: true, mode: 'server' });
    expect(fetchImpl).toHaveBeenCalledTimes(3);
    expect(sleepImpl).toHaveBeenCalledTimes(2);
  });

  it('PENDING 이 계속되면 재조회를 멈추고 미지급으로 끝난다', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ granted: false, reason: 'PENDING' }));
    const r = await requestRewardGrant(ad, {
      serverUrl: 'https://x.app/api',
      kind: 'mission',
      fetchImpl,
      pollAttempts: 2,
      sleepImpl: async () => {},
    });
    expect(r).toEqual({ ok: false, mode: 'server', reason: 'PENDING' });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('결정적 거절(KIND_MISMATCH)은 재시도하지 않는다', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ granted: false, reason: 'KIND_MISMATCH' }));
    const r = await requestRewardGrant(ad, { serverUrl: 'https://x.app/api', kind: 'mission', fetchImpl });
    expect(r).toEqual({ ok: false, mode: 'server', reason: 'KIND_MISMATCH' });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('네트워크 오류는 NETWORK_ERROR', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new Error('offline');
    });
    const r = await requestRewardGrant(ad, { serverUrl: 'https://x.app/api', kind: 'mission', fetchImpl });
    expect(r).toEqual({ ok: false, mode: 'server', reason: 'NETWORK_ERROR' });
  });

  it('서버 주소가 없으면 기존처럼 테스트 광고에 한해 로컬 데모 적립', async () => {
    const r = await requestRewardGrant({ ...ad, isTesting: true }, { kind: 'mission', allowLocalDemo: true });
    expect(r.mode).toBe('local-demo');
  });

  it('실광고는 서버 없이 적립하지 않는다(fail-closed)', async () => {
    const r = await requestRewardGrant({ ...ad, isTesting: false }, { kind: 'mission', allowLocalDemo: true });
    expect(r).toEqual({ ok: false, reason: 'SERVER_NOT_CONFIGURED' });
  });
});
