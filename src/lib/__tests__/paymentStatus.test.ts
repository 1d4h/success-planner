import { describe, it, expect, vi, afterEach } from 'vitest';
import { getPaymentLinkStatus, isPaymentServerConfigured, PAYMENT_STATUS_LABEL } from '../paymentStatus';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('결제 연동 상태 문구 (배지 ↔ 상태 안내 단일 출처)', () => {
  it('승인 서버가 없으면 배지는 "준비 중", 결제 버튼은 테스트 결제임을 밝힌다', () => {
    const st = getPaymentLinkStatus(false);
    expect(st.tone).toBe('pending');
    expect(st.badgeLabel).toContain('승인 서버 준비 중');
    expect(st.badgeLabel).not.toContain('연동 완료');
    expect(st.statusLabel).toBe(PAYMENT_STATUS_LABEL);
    expect(st.statusText).toContain('미연결');
    expect(st.statusText).toContain('테스트 키');
    expect(st.payButtonLabel).toBe('테스트 결제창 열기');
  });

  it('승인 서버가 연결되면 배지·안내·버튼이 한 번에 "연동 완료" 상태로 바뀐다', () => {
    const st = getPaymentLinkStatus(true);
    expect(st.tone).toBe('ready');
    expect(st.badgeLabel).toContain('승인 서버 연동 완료');
    expect(st.badgeLabel).not.toContain('준비 중');
    expect(st.statusText).toContain('연결됨');
    expect(st.payButtonLabel).toBe('토스 결제하기');
  });

  it('두 문구가 서로 모순되지 않는다 (미연결인데 "연동 완료"가 뜨지 않음)', () => {
    for (const configured of [false, true]) {
      const st = getPaymentLinkStatus(configured);
      const saysDone = `${st.badgeLabel} ${st.statusText}`.includes('연동 완료');
      const saysPending = `${st.badgeLabel} ${st.statusText}`.includes('준비 중') || st.statusText.includes('미연결');
      expect(saysDone).toBe(configured);
      expect(saysPending).toBe(!configured);
    }
  });

  it('환경변수 VITE_PAYMENT_SERVER_URL 이 있을 때만 연결됨으로 읽는다', () => {
    vi.stubEnv('VITE_PAYMENT_SERVER_URL', '');
    expect(isPaymentServerConfigured()).toBe(false);
    vi.stubEnv('VITE_PAYMENT_SERVER_URL', 'https://pay.example.com');
    expect(isPaymentServerConfigured()).toBe(true);
  });
});
