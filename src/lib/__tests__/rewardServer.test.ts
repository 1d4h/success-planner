import { describe, it, expect, vi } from 'vitest';
import { parseSsvQuery, verifySsvCallback, requestRewardGrant } from '../rewardServer';
import type { RewardedAdResult } from '../admob';

const NOW = 1_764_300_000_000;
const AD_UNIT = 'ca-app-pub-3940256099942544/5224354917';
const query = (o: Record<string, string> = {}) => {
  const p = {
    ad_network: '5450213213286189855',
    ad_unit: '5224354917',
    custom_data: 'mission',
    key_id: '3335741209',
    reward_amount: '10',
    reward_item: 'point',
    timestamp: String(NOW - 1000),
    transaction_id: 'tx_abc12345',
    user_id: 'u1',
    ...o,
  };
  const { signature = 'MEUCIQ', ...rest } = p as Record<string, string>;
  return `https://api.example.com/admob/ssv?${new URLSearchParams(rest).toString()}&signature=${signature}`;
};
const deps = (o = {}) => ({
  verifySignature: vi.fn(async () => true),
  isTransactionUsed: vi.fn(async () => false),
  expectedAdUnitId: AD_UNIT,
  expectedRewardAmount: 10,
  now: NOW,
  ...o,
});

describe('SSV 콜백 검증 (서버 스텁)', () => {
  it('서명 대상 message 는 signature 앞까지의 원문', () => {
    const { message, params } = parseSsvQuery(query());
    expect(message.endsWith('user_id=u1')).toBe(true);
    expect(params.signature).toBe('MEUCIQ');
  });

  it('모든 항목이 맞으면 통과', async () => {
    const d = deps();
    expect(await verifySsvCallback(query(), d)).toMatchObject({ ok: true });
    expect(d.verifySignature).toHaveBeenCalledWith(expect.stringContaining('transaction_id=tx_abc12345'), 'MEUCIQ', '3335741209');
  });

  it('서명 검증이 구현(주입)되지 않으면 항상 실패 (fail-closed)', async () => {
    expect(await verifySsvCallback(query(), deps({ verifySignature: undefined }))).toEqual({ ok: false, reason: 'SIGNATURE_NOT_IMPLEMENTED' });
  });

  it.each([
    ['서명 불일치', deps({ verifySignature: async () => false }), query(), 'BAD_SIGNATURE'],
    ['오래된 timestamp', deps(), query({ timestamp: String(NOW - 2 * 3600_000) }), 'EXPIRED'],
    ['미래 timestamp', deps(), query({ timestamp: String(NOW + 3600_000) }), 'FUTURE_TIMESTAMP'],
    ['다른 광고단위', deps(), query({ ad_unit: '9999999999' }), 'AD_UNIT_MISMATCH'],
    ['보상 금액 변조', deps(), query({ reward_amount: '1000' }), 'REWARD_MISMATCH'],
    ['중복 transaction_id', deps({ isTransactionUsed: async () => true }), query(), 'DUPLICATE_TRANSACTION'],
    ['필수 파라미터 누락', deps(), query({ transaction_id: '' }), 'MISSING_PARAMS'],
  ])('%s → 미지급', async (_name, d, q, reason) => {
    expect(await verifySsvCallback(q, d)).toEqual({ ok: false, reason });
  });
});

const ad = (o: Partial<RewardedAdResult> = {}): RewardedAdResult => ({
  outcome: 'rewarded', source: 'web-simulation', transactionId: 'tx_abc12345', adUnitId: 'web-simulation', isTesting: true, ...o,
});

describe('requestRewardGrant (클라이언트 → 서버 지급 확인)', () => {
  it('서버가 granted:true 일 때만 승인', async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ granted: true }), { status: 200 }));
    expect(await requestRewardGrant(ad(), { kind: 'mission', serverUrl: 'https://api.test/', fetchImpl })).toEqual({ ok: true, mode: 'server' });
    expect(fetchImpl).toHaveBeenCalledWith('https://api.test/rewards/verify', expect.objectContaining({ method: 'POST' }));
  });

  it('서버 SSV 검증 실패·HTTP 오류·네트워크 오류면 미지급', async () => {
    const rejected = vi.fn(async () => new Response(JSON.stringify({ granted: false, reason: 'BAD_SIGNATURE' }), { status: 200 }));
    expect(await requestRewardGrant(ad(), { kind: 'mission', serverUrl: 'https://api.test', fetchImpl: rejected })).toMatchObject({ ok: false, reason: 'BAD_SIGNATURE' });
    const http500 = vi.fn(async () => new Response('x', { status: 500 }));
    expect(await requestRewardGrant(ad(), { kind: 'mission', serverUrl: 'https://api.test', fetchImpl: http500 })).toMatchObject({ ok: false });
    const offline = vi.fn(async () => { throw new TypeError('offline'); });
    expect(await requestRewardGrant(ad(), { kind: 'mission', serverUrl: 'https://api.test', fetchImpl: offline })).toMatchObject({ ok: false, reason: 'NETWORK_ERROR' });
  });

  it('서버 없음: 테스트/시뮬레이션 광고만 로컬 데모 적립, 실광고는 미지급', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await requestRewardGrant(ad(), { kind: 'mission', serverUrl: '', allowLocalDemo: true })).toEqual({ ok: true, mode: 'local-demo' });
    expect(await requestRewardGrant(ad({ source: 'admob', isTesting: false }), { kind: 'mission', serverUrl: '', allowLocalDemo: true }))
      .toEqual({ ok: false, reason: 'SERVER_NOT_CONFIGURED' });
    expect(await requestRewardGrant(ad(), { kind: 'mission', serverUrl: '', allowLocalDemo: false })).toMatchObject({ ok: false });
    warn.mockRestore();
  });

  it('광고를 끝까지 보지 않으면 미지급', async () => {
    expect(await requestRewardGrant(ad({ outcome: 'dismissed' }), { kind: 'mission', serverUrl: '' })).toMatchObject({ ok: false, reason: 'AD_NOT_COMPLETED' });
  });
});
