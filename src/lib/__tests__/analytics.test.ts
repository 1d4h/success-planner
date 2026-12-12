// @vitest-environment jsdom
// GA4 커스텀 이벤트 4종의 공통 동작을 고정한다.
//  - window.gtag 가 없으면 조용히 no-op(앱이 멈추지 않는다)
//  - 있으면 ('event', 이름, 파라미터) 로 보낸다
//  - 이메일·이름·토큰 같은 개인정보 파라미터는 절대 보내지 않는다
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  ANALYTICS_EVENTS,
  track,
  trackLoginStart,
  trackGuestStart,
  trackCheckin,
  trackRewardGranted,
} from '../analytics';

beforeEach(() => {
  delete window.gtag;
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete window.gtag;
});

describe('GA4 이벤트 전송', () => {
  it('이벤트 이름 4종은 계약대로 고정된다', () => {
    expect(ANALYTICS_EVENTS).toEqual({
      LOGIN_START: 'login_start',
      GUEST_START: 'guest_start',
      CHECKIN: 'checkin',
      REWARD_GRANTED: 'reward_granted',
    });
  });

  it('window.gtag 가 없으면 아무것도 하지 않고 false 를 돌려준다', () => {
    expect(track('login_start', { method: 'google' })).toBe(false);
  });

  it('window.gtag 가 있으면 event 이름과 파라미터로 호출한다', () => {
    const gtag = vi.fn();
    window.gtag = gtag;
    expect(trackLoginStart('google')).toBe(true);
    expect(gtag).toHaveBeenCalledTimes(1);
    expect(gtag).toHaveBeenCalledWith('event', 'login_start', { method: 'google' });
  });

  it('네 가지 이벤트 도우미가 각자 맞는 이름·파라미터로 보낸다', () => {
    const gtag = vi.fn();
    window.gtag = gtag;
    trackGuestStart();
    trackCheckin('daily');
    trackCheckin('morning');
    trackRewardGranted('touch', 27);
    expect(gtag.mock.calls).toEqual([
      ['event', 'guest_start', {}],
      ['event', 'checkin', { checkin_type: 'daily' }],
      ['event', 'checkin', { checkin_type: 'morning' }],
      ['event', 'reward_granted', { reward_type: 'touch', points: 27 }],
    ]);
  });

  it('이메일·이름·토큰·기기 식별자 파라미터는 보내지 않는다', () => {
    const gtag = vi.fn();
    window.gtag = gtag;
    track('login_start', {
      method: 'email_signin',
      email: 'someone@example.com',
      user_name: '이진웅',
      nickname: '진웅',
      phone: '01012345678',
      access_token: 'secret',
      device_id: 'abc123',
      points: 5,
    });
    expect(gtag).toHaveBeenCalledWith('event', 'login_start', { method: 'email_signin', points: 5 });
  });

  it('빈 값·null·undefined 는 빼고, 긴 문자열은 자르고, 소수는 반올림한다', () => {
    const gtag = vi.fn();
    window.gtag = gtag;
    track('checkin', {
      checkin_type: 'daily',
      empty: '   ',
      nothing: null,
      missing: undefined,
      long: 'x'.repeat(200),
      ratio: 1.23456,
      ok: true,
    });
    const [, , params] = gtag.mock.calls[0];
    expect(Object.keys(params).sort()).toEqual(['checkin_type', 'long', 'ok', 'ratio']);
    expect(params.long).toHaveLength(48);
    expect(params.ratio).toBe(1.23);
  });

  it('gtag 가 던져도 false 만 돌려주고 예외를 밖으로 내보내지 않는다', () => {
    window.gtag = () => { throw new Error('blocked'); };
    expect(() => track('guest_start')).not.toThrow();
    expect(track('guest_start')).toBe(false);
  });
});
