// @vitest-environment jsdom
// GA4 이벤트가 "실제 트리거 지점"에 붙어 있는지 확인한다.
//  - 로그인 홈에서 로그인을 시작하면 login_start (이메일 주소는 보내지 않는다)
//  - 「로그인 없이 체험하기」를 누르면 guest_start
//  - 홈 타일의 출석체크를 누르면 checkin
//  - 로그인 홈에 Android 출시 안내(P1-4)가 보이고, 게스트 버튼은 카드 안 제자리에 그대로 있다
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import AuthHome from '../components/AuthHome';

vi.mock('canvas-confetti', () => ({ default: vi.fn() }));
vi.mock('@tosspayments/payment-sdk', () => ({ loadTossPayments: vi.fn() }));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let container;
let root;
let gtag;

const buttons = () => [...container.querySelectorAll('button')];
const byText = (text) => buttons().find((b) => b.textContent.trim() === text);
const setInput = async (el, value) => {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  await act(async () => {
    setter.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
};

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co');
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'sb_publishable_test');
  gtag = vi.fn();
  window.gtag = gtag;
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 500, text: async () => '{}' })));
});

afterEach(async () => {
  await act(async () => root?.unmount());
  container?.remove();
  root = null;
  delete window.gtag;
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('로그인 홈 — 출시 안내와 GA4', () => {
  it('Android 출시 안내 블록이 카드 아래·정책 링크 위에 있고, 게스트 버튼은 첫 화면 카드 안 그대로다', async () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => {
      root.render(<AuthHome onAuthenticated={() => {}} onGuest={() => {}} />);
    });

    const notice = container.querySelector('[data-testid="android-release-notice"]');
    expect(notice).not.toBeNull();
    expect(notice.textContent).toContain('웹에서 먼저 써 보세요');
    expect(notice.textContent).toContain('Android 앱은 Google Play 출시를 준비 중입니다');
    expect(notice.textContent).toContain('「로그인 없이 체험하기」를 누르면 가입 없이 바로 시작합니다');

    const guestBtn = byText('로그인 없이 체험하기');
    expect(guestBtn).toBeTruthy();
    const card = container.querySelector('.auth-card');

    // 게스트 버튼은 카드 안(첫 화면)에 그대로 있고, 안내 블록은 그 아래(카드 밖)에 온다 → 버튼을 밀지 않는다.
    expect(card.contains(guestBtn)).toBe(true);
    expect(card.contains(notice)).toBe(false);
    expect(guestBtn.compareDocumentPosition(notice) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    // 안내는 정책 링크(푸터) 바로 위 — 문서의 마지막 블록 중 하나다.
    const policyNav = container.querySelector('nav[aria-label="정책 안내"]');
    expect(policyNav).not.toBeNull();
    expect(notice.compareDocumentPosition(policyNav) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('앱(Android Capacitor)에서는 「출시 준비 중」 안내를 숨긴다 — 설치한 사람에게는 사실과 다르다', async () => {
    window.Capacitor = { isNativePlatform: () => true };
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => {
      root.render(<AuthHome onAuthenticated={() => {}} onGuest={() => {}} />);
    });
    expect(container.querySelector('[data-testid="android-release-notice"]')).toBeNull();
    expect(byText('로그인 없이 체험하기')).toBeTruthy();
    delete window.Capacitor;
  });

  it('이메일 로그인을 시작하면 login_start 를 방법과 함께 보내고 이메일 주소는 보내지 않는다', async () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => {
      root.render(<AuthHome onAuthenticated={() => {}} onGuest={() => {}} />);
    });

    await setInput(container.querySelector('#auth-email'), 'someone@example.com');
    await setInput(container.querySelector('#auth-password'), 'secret123');
    await act(async () => {
      container.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });

    const loginCalls = gtag.mock.calls.filter((call) => call[1] === 'login_start');
    expect(loginCalls).toHaveLength(1);
    expect(loginCalls[0][2]).toEqual({ method: 'email_signin' });
    expect(JSON.stringify(gtag.mock.calls)).not.toContain('someone@example.com');
  });

  it('Google 로그인을 시작하면 login_start(method: google) 을 보낸다', async () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => {
      root.render(<AuthHome onAuthenticated={() => {}} onGuest={() => {}} />);
    });

    await act(async () => {
      byText('Google로 시작하기').click();
    });

    expect(gtag.mock.calls.some((call) => call[1] === 'login_start' && call[2]?.method === 'google')).toBe(true);
  });
});

describe('앱 — 게스트 시작·출석 GA4', () => {
  const renderApp = async () => {
    window.history.replaceState(null, '', '/');
    const { default: App } = await import('../App.jsx');
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => { root.render(<App />); });
  };

  it('「로그인 없이 체험하기」를 누르면 guest_start 를 보낸다', async () => {
    await renderApp();
    const guestBtn = byText('로그인 없이 체험하기');
    await act(async () => guestBtn.click());
    expect(gtag.mock.calls.some((call) => call[1] === 'guest_start')).toBe(true);
    expect(localStorage.getItem('sp_guest_mode')).toBe('true');
  });

  it('홈 타일의 출석체크로 적립되면 checkin(daily) 을 보낸다', async () => {
    await renderApp();
    await act(async () => byText('로그인 없이 체험하기').click());
    const checkinTile = [...container.querySelectorAll('.pm-task')]
      .find((tile) => tile.textContent.includes('출석체크'));
    expect(checkinTile).toBeTruthy();
    await act(async () => checkinTile.click());
    expect(gtag.mock.calls.some((call) => call[1] === 'checkin' && call[2]?.checkin_type === 'daily')).toBe(true);
  });
});
