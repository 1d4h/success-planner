// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';

vi.mock('canvas-confetti', () => ({ default: vi.fn() }));
vi.mock('@tosspayments/payment-sdk', () => ({ loadTossPayments: vi.fn() }));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let container;
let root;

async function renderApp(hash = '') {
  window.history.replaceState(null, '', `/${hash}`);
  const { default: App } = await import('../App.jsx');
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(<App />);
  });
}

const tabs = () => [...container.querySelectorAll('[role="tab"]')];
const tab = (label) => tabs().find((t) => t.textContent.includes(label));
const panel = () => container.querySelector('[role="tabpanel"]');
const text = () => panel().textContent;

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, json: async () => ({}) })));
});

afterEach(async () => {
  await act(async () => root?.unmount());
  container?.remove();
  vi.unstubAllGlobals();
});

describe('기능별 탭 UX', () => {
  it('5개 탭이 tablist 로 렌더링되고 기본은 루틴 탭(aria-selected)', async () => {
    await renderApp();
    expect(container.querySelector('[role="tablist"]')).not.toBeNull();
    expect(tabs().map((t) => t.textContent)).toEqual(['☀️루틴', '👟만보기', '🎯목표·기록', '🎁리워드', '💎멤버십']);
    expect(tab('루틴').getAttribute('aria-selected')).toBe('true');
    expect(tabs().filter((t) => t.getAttribute('aria-selected') === 'true')).toHaveLength(1);
    expect(tab('루틴').tabIndex).toBe(0);
    expect(tab('만보기').tabIndex).toBe(-1);
    expect(panel().getAttribute('aria-labelledby')).toBe('tab-routine');
  });

  it('클릭으로 탭 전환 시 aria-selected·패널·URL 해시가 바뀐다', async () => {
    await renderApp();
    await act(async () => tab('만보기').click());
    expect(tab('만보기').getAttribute('aria-selected')).toBe('true');
    expect(tab('루틴').getAttribute('aria-selected')).toBe('false');
    expect(panel().id).toBe('panel-steps');
    expect(window.location.hash).toBe('#steps');
  });

  it('키보드 화살표·Home·End 로 탭 이동하며 포커스도 따라간다', async () => {
    await renderApp();
    const list = container.querySelector('[role="tablist"]');
    tab('루틴').focus();
    await act(async () => list.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })));
    expect(tab('만보기').getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(tab('만보기'));
    await act(async () => list.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true })));
    expect(tab('멤버십').getAttribute('aria-selected')).toBe('true');
    await act(async () => list.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })));
    expect(tab('루틴').getAttribute('aria-selected')).toBe('true');
    expect(window.location.hash).toBe('#routine');
  });

  it('URL 해시로 탭 복원 (#rewards, 예전 #pricing·#evening 호환)', async () => {
    await renderApp('#rewards');
    expect(tab('리워드').getAttribute('aria-selected')).toBe('true');
    await act(async () => root.unmount());
    container.remove();

    await renderApp('#pricing');
    expect(tab('멤버십').getAttribute('aria-selected')).toBe('true');
    await act(async () => root.unmount());
    container.remove();

    await renderApp('#evening');
    expect(tab('루틴').getAttribute('aria-selected')).toBe('true');
    expect(text()).toContain('이브닝 루틴');
  });

  it('브라우저 hashchange(뒤로가기 등)에도 탭이 따라간다', async () => {
    await renderApp();
    await act(async () => {
      window.location.hash = '#goals';
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    expect(tab('목표·기록').getAttribute('aria-selected')).toBe('true');
  });

  it('각 탭에 해당 기능이 렌더링된다', async () => {
    await renderApp('#routine');
    // 루틴: 모닝/이브닝 전환 + 체크인 + 웰니스 미션
    expect(container.querySelector('.app-subtabs')).not.toBeNull();
    expect(text()).toContain('데일리 초간단 루틴');
    expect(text()).toMatch(/출석/);
    const eveningBtn = [...panel().querySelectorAll('button')].find((b) => b.textContent.includes('🌙 이브닝') && b.className.includes('app-subtab'));
    await act(async () => eveningBtn.click());
    expect(text()).toContain('이브닝 루틴');
    expect(text()).toMatch(/이브닝 출석/); // 복구된 이브닝 체크인 버튼
    expect(text()).not.toContain('오늘의 만보기 미션');

    await act(async () => tab('만보기').click());
    expect(text()).toContain('오늘의 만보기 미션');
    expect(text()).toContain('10,000걸음');
    expect(text()).toContain('+100걸음');

    await act(async () => tab('목표·기록').click());
    expect(container.querySelector('#goal-tree-title')).not.toBeNull();
    expect(container.querySelector('#habit-calendar-title')).not.toBeNull();
    expect(text()).not.toContain('오늘의 광고 미션');

    await act(async () => tab('리워드').click());
    expect(text()).toContain('오늘의 광고 미션');
    expect(text()).toContain('오늘의 행운 상자');
    expect(text()).toContain('친구 초대');
    expect(text()).toContain('기프티쇼');
    expect(text()).not.toContain('오늘의 만보기 미션');

    await act(async () => tab('멤버십').click());
    expect(text()).toContain('내 멤버십');
    expect(text()).toContain('서버 검증 대기중');
    expect(text()).toMatch(/PRO|Pro/);
  });

  it('헤더 포인트 배지는 버튼이며 리워드 탭으로 이동', async () => {
    await renderApp();
    const badge = container.querySelector('header button[aria-label*="리워드 탭으로 이동"]');
    expect(badge).not.toBeNull();
    await act(async () => badge.click());
    expect(tab('리워드').getAttribute('aria-selected')).toBe('true');
  });
});
