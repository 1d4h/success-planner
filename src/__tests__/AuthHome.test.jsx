// @vitest-environment jsdom
// 로그인·회원가입 홈(첫 화면)이 실제로 어떻게 동작하는지 검증한다.
//  - 로그인도 게스트 선택도 없는 첫 실행 → 로그인 홈이 먼저 보인다
//  - "로그인 없이 체험하기" → 앱(탭) 화면으로 들어간다
//  - 잘못된 이메일·짧은 비밀번호는 화면 안 문장으로 알려 준다
//  - 로그인 성공 시 세션을 그대로 넘겨준다
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import AuthHome from '../components/AuthHome';

vi.mock('canvas-confetti', () => ({ default: vi.fn() }));
vi.mock('@tosspayments/payment-sdk', () => ({ loadTossPayments: vi.fn() }));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let container;
let root;

const render = async (props = {}) => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(<AuthHome onAuthenticated={() => {}} onGuest={() => {}} {...props} />);
  });
};

const byText = (text) => [...container.querySelectorAll('button')].find((b) => b.textContent.trim() === text);
const input = (id) => container.querySelector(`#${id}`);
const setValue = async (el, value) => {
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
});

afterEach(async () => {
  await act(async () => root?.unmount());
  container?.remove();
  root = null;
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('로그인·회원가입 홈', () => {
  it('로그인/회원가입 탭과 이메일·비밀번호 입력, 게스트 진입 버튼이 있다', async () => {
    await render();
    expect(container.querySelector('[role="tablist"]')).not.toBeNull();
    expect(input('auth-email')).not.toBeNull();
    expect(input('auth-password')).not.toBeNull();
    expect(byText('로그인 없이 체험하기')).toBeTruthy();
  });

  it('게스트 버튼을 누르면 onGuest 가 호출된다', async () => {
    const onGuest = vi.fn();
    await render({ onGuest });
    await act(async () => byText('로그인 없이 체험하기').click());
    expect(onGuest).toHaveBeenCalledTimes(1);
  });

  it('회원가입 탭에서는 이름(선택) 입력과 함께 약관·방침 동의(필수)·만 14세 확인 체크가 나타난다', async () => {
    await render();
    // 로그인 탭에는 동의 체크가 없다(기존 로그인 절차에 영향 금지)
    expect(input('auth-agree')).toBeNull();
    await act(async () => [...container.querySelectorAll('[role="tab"]')].find((t) => t.textContent === '회원가입').click());
    expect(input('auth-name')).not.toBeNull();
    const agree = input('auth-agree');
    expect(agree).not.toBeNull();
    expect(agree.type).toBe('checkbox');
    const labelText = container.textContent;
    expect(labelText).toContain('이용약관');
    expect(labelText).toContain('개인정보 처리방침');
    expect(labelText).toContain('(필수)');
    expect(labelText).toContain('만 14세 이상에 동의합니다');
    // 링크는 새 창으로 열리고, 클릭이 폼 제출·체크 토글로 번지지 않는다
    const terms = container.querySelector('a[href="/terms.html"]');
    expect(terms.getAttribute('target')).toBe('_blank');
    expect(terms.getAttribute('rel')).toContain('noopener');
  });

  it('동의를 체크하지 않으면 회원가입 요청을 보내지 않고, 체크하면 보낸다', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ user: { id: 'u-9', email: 'new@example.com' } }),
    }));
    vi.stubGlobal('fetch', fetchMock);
    await render();
    await act(async () => [...container.querySelectorAll('[role="tab"]')].find((t) => t.textContent === '회원가입').click());
    await setValue(input('auth-email'), 'new@example.com');
    await setValue(input('auth-password'), 'secret1');

    // 미체크 → 제출 버튼이 잠기고, Enter 제출도 화면 안 안내로 막힌다
    const submit = container.querySelector('form button[type="submit"]');
    expect(submit.disabled).toBe(true);
    await act(async () => container.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    expect(container.querySelector('[role="alert"]').textContent).toContain('회원가입하려면');
    expect(fetchMock).not.toHaveBeenCalled();

    // 체크 → 버튼이 살아나고 실제 가입 요청이 나간다
    await act(async () => input('auth-agree').click());
    expect(submit.disabled).toBe(false);
    await act(async () => container.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(fetchMock.mock.calls[0][0]).toContain('/auth/v1/signup');
  });

  it('이메일 형식이 틀리면 화면 안 경고를 보여 주고 요청을 보내지 않는다', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await render();
    await setValue(input('auth-email'), 'not-an-email');
    await setValue(input('auth-password'), '123456');
    await act(async () => container.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    expect(container.querySelector('[role="alert"]').textContent).toContain('이메일');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('6자 미만 비밀번호는 요청 전에 막는다', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await render();
    await setValue(input('auth-email'), 'user@example.com');
    await setValue(input('auth-password'), '123');
    await act(async () => container.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    expect(container.querySelector('[role="alert"]').textContent).toContain('6자');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('로그인에 성공하면 세션을 onAuthenticated 로 넘긴다', async () => {
    const onAuthenticated = vi.fn();
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({
        access_token: 'at-1',
        refresh_token: 'rt-1',
        expires_in: 3600,
        expires_at: 4_000_000_000,
        user: { id: 'u-1', email: 'user@example.com', user_metadata: { name: '진웅' } },
      }),
    })));
    await render({ onAuthenticated });
    await setValue(input('auth-email'), 'user@example.com');
    await setValue(input('auth-password'), 'password1');
    await act(async () => container.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    expect(onAuthenticated).toHaveBeenCalledTimes(1);
    const session = onAuthenticated.mock.calls[0][0];
    expect(session.userId).toBe('u-1');
    expect(session.email).toBe('user@example.com');
    expect(session.name).toBe('진웅');
    expect(localStorage.getItem('sp_auth_session')).toBeNull(); // 저장은 App(handleAuthenticated)에서 한다
  });

  it('로그인 실패(비밀번호 불일치)는 한국어 안내로 보여 준다', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: false,
      status: 400,
      text: async () => JSON.stringify({ error_code: 'invalid_credentials', msg: 'Invalid login credentials' }),
    })));
    await render();
    await setValue(input('auth-email'), 'user@example.com');
    await setValue(input('auth-password'), 'wrongpw');
    await act(async () => container.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    expect(container.querySelector('[role="alert"]').textContent).toContain('비밀번호');
  });
});

describe('비밀번호 재설정 링크로 돌아왔을 때', () => {
  it('새 비밀번호 설정 화면이 먼저 보이고, 저장하면 안내 문장이 나온다', async () => {
    window.history.replaceState(null, '', '/#access_token=at-1&refresh_token=rt-1&type=recovery');
    const fetchMock = vi.fn(async () => ({ ok: true, status: 200, text: async () => JSON.stringify({ id: 'u-1' }) }));
    vi.stubGlobal('fetch', fetchMock);
    await render();
    expect(container.querySelector('#new-password')).not.toBeNull();
    expect(container.querySelector('#new-password2')).not.toBeNull();
    await setValue(container.querySelector('#new-password'), 'newpass1');
    await setValue(container.querySelector('#new-password2'), 'newpass1');
    await act(async () => container.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(container.querySelector('[role="status"]').textContent).toContain('저장했어요');
  });

  it('두 비밀번호가 다르면 저장하지 않는다', async () => {
    window.history.replaceState(null, '', '/#access_token=at-1&type=recovery');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await render();
    await setValue(container.querySelector('#new-password'), 'newpass1');
    await setValue(container.querySelector('#new-password2'), 'newpass2');
    await act(async () => container.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    expect(container.querySelector('[role="alert"]').textContent).toContain('달라요');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('SNS 간편로그인(카카오·Google)', () => {
  it('카카오와 Google 버튼이 이메일 로그인과 함께 보인다', async () => {
    await render();
    expect(container.querySelector('[aria-label="카카오로 시작하기"]')).not.toBeNull();
    expect(container.querySelector('[aria-label="Google로 시작하기"]')).not.toBeNull();
    expect(container.textContent).toContain('또는 이메일로 로그인');
  });

  it('카카오는 비즈 앱 전환 후 「준비 중」 배지 없이 승인 요청을 준비한다(2026-12-15 계정 이메일 동의항목 개방)', async () => {
    await render();
    const kakao = container.querySelector('[aria-label="카카오로 시작하기"]');
    expect(kakao.textContent).not.toContain('준비 중');
    expect(container.querySelector('#kakao-soon-badge')).toBeNull();
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await act(async () => {
      kakao.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await Promise.resolve();
    });
    // KOE205 가 풀렸으므로 안내 문장 대신 실제 승인 흐름이 시작되고 verifier 가 남는다
    await vi.waitFor(() => {
      expect(JSON.parse(localStorage.getItem('sp_oauth_pending') || '{}').provider).toBe('kakao');
    });
    expect(container.textContent).not.toContain('카카오 연동 준비 중이에요');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('Google 버튼을 누르면 승인 주소를 준비하고 이 기기에 verifier 를 남긴다', async () => {
    await render();
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const google = container.querySelector('[aria-label="Google로 시작하기"]');
    await act(async () => {
      google.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await Promise.resolve();
    });
    // 승인 주소 준비는 비동기다 — 저장소에 verifier 가 기록될 때까지 기다린다
    await vi.waitFor(() => {
      expect(JSON.parse(localStorage.getItem('sp_oauth_pending') || '{}').provider).toBe('google');
    });
    const pending = JSON.parse(localStorage.getItem('sp_oauth_pending') || '{}');
    expect(pending.verifier.length).toBeGreaterThan(20);
    // 승인 주소를 만드는 데는 네트워크가 필요 없다
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
