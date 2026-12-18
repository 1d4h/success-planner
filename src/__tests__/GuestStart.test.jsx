// @vitest-environment jsdom
// 2026-12-18 (1-06 §4) — 랜딩 「로그인 없이 1분 체험 →」 링크(/app?start=guest)의 게스트 즉시 진입.
//  · /app?start=guest — 세션이 없으면 로그인 폼을 건너뛰고 곧바로 루틴 탭(게스트 모드)
//  · 세션이 있으면 파라미터와 무관하게 계정으로 진입
//  · /app 직접 접속 — 기존처럼 로그인 홈 + (카드 맨 위) 게스트 체험 버튼
//  · 첫 화면: 「오늘의 첫 성공(출석체크 +5P)」 카드가 미라클모닝 카드보다 먼저 온다
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { isStartGuest, withoutStartGuest } from '../lib/startGuest';

vi.mock('canvas-confetti', () => ({ default: vi.fn() }));
vi.mock('@tosspayments/payment-sdk', () => ({ loadTossPayments: vi.fn() }));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let container;
let root;

async function renderApp(url = '/app?start=guest') {
  window.history.replaceState(null, '', url);
  const { default: App } = await import('../App.jsx');
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(<App />);
  });
}

const buttons = () => [...container.querySelectorAll('button')];
const guestButton = () => buttons().find((b) => b.textContent.trim() === '로그인 없이 체험하기');

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 500, text: async () => '{}', json: async () => ({}) })));
});

afterEach(async () => {
  await act(async () => root?.unmount());
  container?.remove();
  root = null;
  vi.unstubAllGlobals();
});

describe('startGuest 파라미터 도우미', () => {
  it('start=guest 만 게스트 진입으로 읽고, 소비할 때는 나머지 쿼리를 남긴다', () => {
    expect(isStartGuest('?start=guest')).toBe(true);
    expect(isStartGuest('?start=guest&utm_source=x')).toBe(true);
    expect(isStartGuest('?start=login')).toBe(false);
    expect(isStartGuest('')).toBe(false);
    expect(withoutStartGuest('?start=guest')).toBe('');
    expect(withoutStartGuest('?start=guest&utm_source=x')).toBe('?utm_source=x');
    expect(withoutStartGuest('?utm_source=x')).toBe('?utm_source=x');
  });
});

describe('/app?start=guest — 로그인 폼 없이 즉시 게스트', () => {
  it('로그인 폼을 건너뛰고 루틴 탭으로 열리며, 파라미터는 주소에서 소비된다', async () => {
    await renderApp('/app?start=guest');
    expect(container.querySelector('#auth-email')).toBeNull();
    expect(container.querySelector('.app-header')).not.toBeNull();
    expect(localStorage.getItem('sp_guest_mode')).toBe('true');
    expect(window.location.pathname).toBe('/app');
    expect(window.location.search).toBe('');
    const tabs = [...container.querySelectorAll('[role="tab"]')].map((t) => t.textContent);
    expect(tabs).toEqual(['☀️루틴', '🎯목표·달력']);
  });

  it('게스트 안내 한 줄을 보여 주고, X 로 닫으면 기억한다', async () => {
    await renderApp('/app?start=guest');
    const banner = container.querySelector('[data-testid="guest-banner"]');
    expect(banner).not.toBeNull();
    expect(banner.textContent).toContain('가입 없이 시작했어요 · 기록은 이 기기에 저장됩니다');
    const close = banner.querySelector('button[aria-label="게스트 안내 닫기"]');
    expect(close).not.toBeNull();
    await act(async () => close.click());
    expect(container.querySelector('[data-testid="guest-banner"]')).toBeNull();
    expect(localStorage.getItem('sp_guest_banner_dismissed')).toBe('true');
  });

  it('저장된 로그인 세션이 있으면 ?start=guest 여도 계정(앱)으로 들어간다', async () => {
    localStorage.setItem('sp_auth_session', JSON.stringify({
      accessToken: 'at-1', refreshToken: 'rt-1',
      expiresAt: Date.now() + 3600_000, userId: 'user-1', email: 'user@example.com', name: '진웅',
    }));
    await renderApp('/app?start=guest');
    expect(container.querySelector('#auth-email')).toBeNull();
    expect(container.querySelector('.app-account')).not.toBeNull();
    // 파라미터 때문에 게스트 모드로 덮어쓰지 않는다
    expect(localStorage.getItem('sp_guest_mode')).not.toBe('true');
    expect(container.textContent).not.toContain('가입 없이 시작했어요');
  });

  it('/app 직접 접속은 기존처럼 로그인 홈이고, 게스트 체험 버튼이 카드 안에 있다', async () => {
    await renderApp('/app');
    expect(container.querySelector('#auth-email')).not.toBeNull();
    const btn = guestButton();
    expect(btn).toBeTruthy();
    expect(container.querySelector('.auth-card').contains(btn)).toBe(true);
    expect(localStorage.getItem('sp_guest_mode')).toBeNull();
  });
});

describe('첫 화면 — 「오늘의 첫 성공」 출석체크 카드가 미라클모닝 카드보다 먼저', () => {
  it('오늘 성공 카드 바로 아래에 오고, 미라클모닝 카드보다 앞선다', async () => {
    await renderApp('/app?start=guest');
    const panel = container.querySelector('[role="tabpanel"]');
    const gauge = container.querySelector('.pm-gauge');
    const first = container.querySelector('[data-testid="first-success"]');
    const morning = container.querySelector('#miracle-morning-title');

    expect(first).not.toBeNull();
    expect(first.textContent).toContain('오늘의 첫 성공');
    expect(first.textContent).toContain('출석체크 +5P');
    expect(first.textContent).toContain('하루 4칸 중 1칸이 채워져요');
    expect(morning).not.toBeNull();

    // 문서 순서: 오늘 성공(gauge) → 오늘의 첫 성공 → … → 미라클모닝 카드
    expect(gauge.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(first.compareDocumentPosition(morning) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // 오늘 할 일 타일보다도 먼저 온다
    const tasks = container.querySelector('.pm-tasks');
    expect(first.compareDocumentPosition(tasks) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(panel.contains(first)).toBe(true);
  });

  it('버튼을 누르면 0/4 → 1/4 로 바뀌고 +5P 가 적립된다', async () => {
    await renderApp('/app?start=guest');
    const gauge = container.querySelector('.pm-gauge');
    expect(gauge.getAttribute('aria-label')).toContain('오늘 성공 0/4');
    const btn = container.querySelector('[data-testid="first-success"] button');
    expect(btn.disabled).toBe(false);
    await act(async () => btn.click());
    expect(gauge.getAttribute('aria-label')).toContain('오늘 성공 1/4');
    expect(JSON.parse(localStorage.getItem('sp_user')).points).toBe(5);
    expect(btn.disabled).toBe(true);
    expect(btn.textContent).toContain('출석 완료');
  });
});
