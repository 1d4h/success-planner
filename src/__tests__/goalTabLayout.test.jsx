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

const panel = () => container.querySelector('[role="tabpanel"]');
const text = () => panel().textContent;

const SEEDED_TREE = [
  {
    id: 'y_2026',
    title: '2026년, 아침형 인간 되기',
    progress: 0,
    months: [
      {
        id: 'm_12',
        title: '12월, 매일 7시 기상',
        progress: 0,
        days: [
          { id: 'd_1', title: '일어나서 물 한 잔', completed: false },
          { id: 'd_2', title: '스트레칭 10분', completed: true },
        ],
      },
    ],
  },
];

beforeEach(() => {
  localStorage.clear();
  // 이 파일들은 앱(탭) 화면 자체를 검증한다 — 로그인 홈을 건너뛰고 게스트로 들어간 상태로 본다.
  // (로그인 홈 우선 노출은 AuthHome.test.jsx 에서 따로 검증한다.)
  localStorage.setItem('sp_guest_mode', 'true');
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, json: async () => ({}) })));
});

afterEach(async () => {
  await act(async () => root?.unmount());
  container?.remove();
  vi.unstubAllGlobals();
});

describe('목표·달력 탭 — 목표 트리 먼저, 달력은 아래', () => {
  it('목표 트리 섹션이 달력보다 위에 온다', async () => {
    localStorage.setItem('sp_goals_tree', JSON.stringify(SEEDED_TREE));
    await renderApp('#goals');
    const tree = container.querySelector('#goal-tree-title');
    const calendar = container.querySelector('#habit-calendar-title');
    expect(tree).not.toBeNull();
    expect(calendar).not.toBeNull();
    // DOCUMENT_POSITION_FOLLOWING = 달력이 목표 트리 뒤에 있다
    expect(tree.compareDocumentPosition(calendar) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('일기 & 습관 회고 입력창은 완전히 사라졌다', async () => {
    localStorage.setItem('sp_goals_tree', JSON.stringify(SEEDED_TREE));
    await renderApp('#goals');
    expect(container.querySelector('#daily-record-input')).toBeNull();
    expect(panel().querySelector('textarea')).toBeNull();
    expect(text()).not.toContain('일기');
    expect(text()).not.toContain('기록 저장');
  });

  it('목표가 없을 때도 년 → 월 → 일 구조가 예시 트리로 보인다', async () => {
    await renderApp('#goals');
    expect(text()).toContain('YEAR');
    expect(text()).toContain('MONTH');
    expect(text()).toContain('DAY');
    expect(text()).toContain('이렇게 이어져요');
  });

  it('저장된 목표는 접히지 않고 기본으로 펼쳐져 월간·일일까지 보인다', async () => {
    localStorage.setItem('sp_goals_tree', JSON.stringify(SEEDED_TREE));
    await renderApp('#goals');
    expect(text()).toContain('2026년, 아침형 인간 되기');
    expect(text()).toContain('12월, 매일 7시 기상');
    expect(text()).toContain('일어나서 물 한 잔');

    const toggles = [...panel().querySelectorAll('button[aria-expanded]')];
    expect(toggles.length).toBeGreaterThanOrEqual(2);
    for (const t of toggles) expect(t.getAttribute('aria-expanded')).toBe('true');
  });

  it('연간 목표를 접었다 다시 펼칠 수 있다', async () => {
    localStorage.setItem('sp_goals_tree', JSON.stringify(SEEDED_TREE));
    await renderApp('#goals');
    const yearToggle = [...panel().querySelectorAll('button[aria-expanded]')].find((b) => b.textContent.includes('2026년'));
    expect(yearToggle.getAttribute('aria-expanded')).toBe('true');
    await act(async () => yearToggle.click());
    expect(yearToggle.getAttribute('aria-expanded')).toBe('false');
    expect(text()).not.toContain('12월, 매일 7시 기상');
    await act(async () => yearToggle.click());
    expect(yearToggle.getAttribute('aria-expanded')).toBe('true');
    expect(text()).toContain('12월, 매일 7시 기상');
  });

  it('새 연간 목표를 추가하면 바로 펼친 트리로 붙는다', async () => {
    await renderApp('#goals');
    const input = panel().querySelector('input[aria-label="새 연간 목표"]');
    const form = input.closest('form');
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    await act(async () => {
      setter.call(input, '2027년, 건강 루틴 만들기');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(text()).toContain('2027년, 건강 루틴 만들기');
    const yearToggle = [...panel().querySelectorAll('button[aria-expanded]')].find((b) => b.textContent.includes('2027년'));
    expect(yearToggle.getAttribute('aria-expanded')).toBe('true');
  });

  it('달력 날짜를 누르면 그날 달성 현황만 보여 준다', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(2026, 11, 10, 9, 0, 0));
    try {
      localStorage.setItem('sp_routine_data', JSON.stringify({ checkInHistory: ['2026-12-10'], streak: 1 }));
      await renderApp('#goals');
      const cell = panel().querySelector('button[aria-current="date"]');
      expect(cell).not.toBeNull();
      await act(async () => cell.click());
      expect(text()).toContain('12월 10일 달성 현황');
      expect(text()).toContain('달성');
      expect(panel().querySelector('textarea')).toBeNull();

      // 아직 오지 않은 날은 '예정'으로 보인다
      const future = [...panel().querySelectorAll('button[aria-label*="예정"]')][0];
      expect(future).toBeTruthy();
      await act(async () => future.click());
      expect(text()).toContain('아직 오지 않은 날이에요.');
    } finally {
      vi.useRealTimers();
    }
  });
});
