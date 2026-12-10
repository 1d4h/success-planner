// @vitest-environment jsdom
// 첫 실행(로그인·게스트 기록 없음)에서 로그인 홈이 먼저 보이고,
// "로그인 없이 체험하기"를 고르면 앱(탭) 화면이 열리는지 — App 레벨에서 확인한다.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';

vi.mock('canvas-confetti', () => ({ default: vi.fn() }));
vi.mock('@tosspayments/payment-sdk', () => ({ loadTossPayments: vi.fn() }));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let container;
let root;

async function renderApp() {
  window.history.replaceState(null, '', '/');
  const { default: App } = await import('../App.jsx');
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(<App />);
  });
}

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 500, text: async () => '{}' })));
});

afterEach(async () => {
  await act(async () => root?.unmount());
  container?.remove();
  root = null;
  vi.unstubAllGlobals();
});

describe('앱 첫 화면 = 로그인 홈', () => {
  it('로그인 기록이 없으면 탭 대신 로그인·회원가입 홈이 보인다', async () => {
    await renderApp();
    // 앱 탭바(루틴·목표)가 아니라 로그인 홈이 먼저다
    expect(container.querySelector('.app-header')).toBeNull();
    expect(container.querySelector('.app-account')).toBeNull();
    expect(container.textContent).toContain('성공플래너');
    expect(container.textContent).toContain('로그인 없이 체험하기');
    expect(container.querySelector('#auth-email')).not.toBeNull();
  });

  it('"로그인 없이 체험하기"를 누르면 앱(루틴·목표 탭)이 열리고, 선택이 기기에 기억된다', async () => {
    await renderApp();
    const guestBtn = [...container.querySelectorAll('button')].find((b) => b.textContent.trim() === '로그인 없이 체험하기');
    await act(async () => guestBtn.click());
    expect(localStorage.getItem('sp_guest_mode')).toBe('true');
    const tabs = [...container.querySelectorAll('[role="tab"]')].map((t) => t.textContent);
    expect(tabs).toEqual(['☀️루틴', '🎯목표·달력']);
  });

  it('계정 메뉴(상단)에 게스트 안내와 "로그인해서 기록 이어가기"가 있다', async () => {
    await renderApp();
    const guestBtn = [...container.querySelectorAll('button')].find((b) => b.textContent.trim() === '로그인 없이 체험하기');
    await act(async () => guestBtn.click());
    const accountBtn = container.querySelector('.app-account');
    expect(accountBtn).not.toBeNull();
    await act(async () => accountBtn.click());
    expect(container.textContent).toContain('게스트로 사용 중');
    expect(container.textContent).toContain('로그인해서 기록 이어가기');
  });

  it('푸터에는 초기화 카드가 없고, 초기화는 계정 메뉴 2단계 확인 뒤에만 실행된다', async () => {
    await renderApp();
    const guestBtn = [...container.querySelectorAll('button')].find((b) => b.textContent.trim() === '로그인 없이 체험하기');
    await act(async () => guestBtn.click());

    // 푸터에서 사라졌는지: 초기화 버튼이 화면(본문)에 바로 노출되지 않는다
    expect([...container.querySelectorAll('button')].filter((b) => b.textContent.includes('로컬 기록 초기화'))).toHaveLength(0);

    await act(async () => container.querySelector('.app-account').click());
    const resetEntry = [...container.querySelectorAll('button')].find((b) => b.textContent.includes('내 기록 초기화'));
    expect(resetEntry).toBeTruthy();
    await act(async () => resetEntry.click());

    // 1단계: 경고 + 계속
    expect(container.textContent).toContain('이 기기 기록을 초기화할까요?');
    const cont = [...container.querySelectorAll('button')].find((b) => b.textContent.trim() === '계속');
    await act(async () => cont.click());

    // 2단계: 확인 체크 전에는 실행 버튼이 잠겨 있다
    const exec = [...container.querySelectorAll('button')].find((b) => b.textContent.trim() === '초기화');
    expect(exec.disabled).toBe(true);
  });
});
