import { describe, it, expect, vi } from 'vitest';
import { readPaymentRedirect, verifyPaymentRedirect } from '../paymentServer';

describe('결제 리다이렉트 검증 (실패-안전)', () => {
  it('?payment=success&plan=master 파라미터만으로는 승인되지 않는다', async () => {
    const r = readPaymentRedirect('?payment=success&plan=master');
    expect(r.status).toBe('success');
    expect(await verifyPaymentRedirect(r, { serverUrl: 'https://api.test' })).toEqual({ verified: false, reason: 'MISSING_PAYMENT_INFO' });
  });

  it('결제 정보가 있어도 서버가 없으면 미개방 (서버 검증 대기중)', async () => {
    const r = readPaymentRedirect('?payment=success&plan=master&paymentKey=pk_1&orderId=o_1&amount=59000');
    expect(await verifyPaymentRedirect(r, {})).toEqual({ verified: false, reason: 'SERVER_NOT_CONFIGURED' });
  });

  it('서버가 verified:true + 같은 plan 일 때만 개방', async () => {
    const r = readPaymentRedirect('?plan=pro&paymentKey=pk_1&orderId=o_1&amount=29000');
    const ok = vi.fn(async () => new Response(JSON.stringify({ verified: true, plan: 'pro' })));
    expect(await verifyPaymentRedirect(r, { serverUrl: 'https://api.test', fetchImpl: ok })).toEqual({ verified: true, plan: 'pro' });
    const otherPlan = vi.fn(async () => new Response(JSON.stringify({ verified: true, plan: 'master' })));
    expect(await verifyPaymentRedirect(r, { serverUrl: 'https://api.test', fetchImpl: otherPlan })).toMatchObject({ verified: false });
    const rejected = vi.fn(async () => new Response('no', { status: 400 }));
    expect(await verifyPaymentRedirect(r, { serverUrl: 'https://api.test', fetchImpl: rejected })).toMatchObject({ verified: false, reason: 'SERVER_REJECTED' });
  });

  it('알 수 없는 플랜·실패 리다이렉트·일반 접속은 미개방', async () => {
    expect(await verifyPaymentRedirect(readPaymentRedirect('?payment=success&plan=god&paymentKey=a&orderId=b&amount=1'), { serverUrl: 'x' }))
      .toMatchObject({ verified: false, reason: 'INVALID_PLAN' });
    expect(await verifyPaymentRedirect(readPaymentRedirect('?payment=fail'))).toMatchObject({ verified: false, reason: 'PAYMENT_FAILED' });
    expect(await verifyPaymentRedirect(readPaymentRedirect(''))).toMatchObject({ verified: false, reason: 'NOT_A_PAYMENT_REDIRECT' });
  });
});
