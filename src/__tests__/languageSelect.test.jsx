// @vitest-environment jsdom
// 언어 선택 — 2026-12-13 (375px 감사 P2-2)
//  영어·일본어 사전은 아직 일부 화면만 번역돼 있어(헤더만 영어, 나머지 한글) 혼합 표기로 보였다.
//  번역을 마칠 때까지 화면 언어는 한국어만 쓰고, 선택지에는 「준비 중」으로 알린다.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';

vi.mock('canvas-confetti', () => ({ default: vi.fn() }));
vi.mock('@tosspayments/payment-sdk', () => ({ loadTosspayments: vi.fn(), loadTossPayments: vi.fn() }));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let container;
let root;

async function renderApp() {
  window.history.replaceState(null, '', '/#routine');
  const { default: App } = await import('../App.jsx');
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => { root.render(<App />); });
}

const langSelect = () => container.querySelector('.app-lang select');

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('sp_guest_mode', 'true');
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, json: async () => ({}) })));
});

afterEach(async () => {
  await act(async () => root?.unmount());
  container?.remove();
  vi.unstubAllGlobals();
});

describe('언어 선택 — 번역이 끝난 한국어만 고를 수 있다', () => {
  it('선택지는 한국어·English(준비 중)·日本語(준비 중)이고 뒤의 둘은 고를 수 없다', async () => {
    await renderApp();
    const select = langSelect();
    expect(select).not.toBeNull();
    expect(select.value).toBe('ko');
    const options = [...select.querySelectorAll('option')];
    expect(options.map((o) => o.textContent)).toEqual(['한국어', 'English (준비 중)', '日本語 (준비 중)']);
    expect(options[0].disabled).toBe(false);
    expect(options[1].disabled).toBe(true);
    expect(options[2].disabled).toBe(true);
  });

  it('예전에 English 를 골라 둔 기기로 들어와도 한국어 화면으로 되돌린다(혼합 표기 방지)', async () => {
    localStorage.setItem('sp_lang', 'en');
    await renderApp();
    expect(langSelect().value).toBe('ko');
    const panel = container.querySelector('[role="tabpanel"]');
    expect(panel.textContent).toContain('내 포인트');
    expect(panel.textContent).toContain('오늘 성공');
    expect(panel.textContent).toContain('오늘 할 일');
  });
});
