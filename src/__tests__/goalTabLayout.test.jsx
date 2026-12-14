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
const section = (id) => container.querySelector(`#${id}`)?.closest('section') ?? null;
const savedTree = () => JSON.parse(localStorage.getItem('sp_goals_tree') || '[]');

const setInput = async (input, value) => {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  await act(async () => {
    setter.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
};

// 2026-12-14 개편 전에 저장된 모양 그대로 — periodYear·periodMonth·doneDates 가 없다.
const LEGACY_TREE = [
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
  localStorage.setItem('sp_guest_mode', 'true');
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, json: async () => ({}) })));
});

afterEach(async () => {
  await act(async () => root?.unmount());
  container?.remove();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('목표·달력 탭 — 연간·월간·일간 세 칸', () => {
  it('세 칸(연간·월간·일간)이 모두 펼쳐지고 달력이 그 아래에 온다', async () => {
    localStorage.setItem('sp_goals_tree', JSON.stringify(LEGACY_TREE));
    await renderApp('#goals');

    const day = section('goal-day-title');
    const month = section('goal-month-title');
    const year = section('goal-year-title');
    expect(day).not.toBeNull();
    expect(month).not.toBeNull();
    expect(year).not.toBeNull();

    // 접었다 펴는 트리가 아니다 — 펼침/접힘 버튼이 없다
    expect(panel().querySelectorAll('button[aria-expanded]').length).toBe(0);

    // 올해 목표가 맨 위, 그 아래 월간, 매일 체크하는 일간 칸이 달력 바로 위(2026-12-14 2차 순서)
    expect(year.compareDocumentPosition(month) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(month.compareDocumentPosition(day) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    const calendar = container.querySelector('#habit-calendar-title');
    expect(calendar).not.toBeNull();
    expect(day.compareDocumentPosition(calendar) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('칸 이름이 화면에 그대로 보인다(연간 / 월간 / 일간)', async () => {
    await renderApp('#goals');
    expect(text()).toContain('올해 목표');
    expect(text()).toContain('월간 목표');
    expect(text()).toContain('오늘 할 일');
    expect(text()).toContain('연간');
    expect(text()).toContain('월간');
    expect(text()).toContain('일간');
  });

  it('예전에 저장된 목표(제목에 연도·월)를 세 칸에 그대로 보여 준다', async () => {
    localStorage.setItem('sp_goals_tree', JSON.stringify(LEGACY_TREE));
    await renderApp('#goals');

    expect(text()).toContain('2026년, 아침형 인간 되기');
    expect(text()).toContain('12월, 매일 7시 기상');
    expect(text()).toContain('일어나서 물 한 잔');
    expect(text()).toContain('스트레칭 10분');
    // 예전 completed:true 는 그대로 체크된 상태로 읽힌다
    const checked = [...panel().querySelectorAll('button[role="checkbox"]')]
      .filter((b) => b.getAttribute('aria-checked') === 'true');
    expect(checked.length).toBe(1);
    expect(checked[0].textContent).toContain('스트레칭 10분');
  });

  it('일간 체크는 그 날짜에만 남는다 — 다음 날에는 다시 미체크', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(2026, 11, 14, 9, 0, 0));
    localStorage.setItem('sp_goals_tree', JSON.stringify([
      { id: 'y1', title: '2026년 목표', months: [{ id: 'm1', title: '12월 목표', days: [
        { id: 'd1', title: '물 한 잔', completed: false, doneDates: ['2026-12-13'] },
      ] }] },
    ]));
    await renderApp('#goals');

    const box = () => [...panel().querySelectorAll('button[role="checkbox"]')].find((b) => b.textContent.includes('물 한 잔'));
    expect(box().getAttribute('aria-checked')).toBe('false');

    await act(async () => box().click());
    expect(box().getAttribute('aria-checked')).toBe('true');
    // 날짜별 기록 + 기존 completed 도 함께 갱신된다
    const day = savedTree()[0].months[0].days[0];
    expect(day.doneDates).toEqual(['2026-12-13', '2026-12-14']);
    expect(day.completed).toBe(true);

    await act(async () => box().click());
    expect(box().getAttribute('aria-checked')).toBe('false');
    expect(savedTree()[0].months[0].days[0].doneDates).toEqual(['2026-12-13']);
  });

  it('일간 칸에서 추가하면 오늘 연·월 칸이 없을 때 만들어 그 아래에 붙는다', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(2026, 11, 14, 9, 0, 0));
    await renderApp('#goals');

    const input = panel().querySelector('input[aria-label="새 일간 할 일"]');
    expect(input).not.toBeNull();
    await setInput(input, '아침 스트레칭 10분');
    await act(async () => {
      input.closest('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });

    const tree = savedTree();
    expect(tree).toHaveLength(1);
    expect(tree[0].title).toBe('2026년 목표');
    expect(tree[0].months[0].title).toBe('12월 목표');
    expect(tree[0].months[0].days.at(-1)).toMatchObject({ title: '아침 스트레칭 10분', completed: false });
    expect(text()).toContain('아침 스트레칭 10분');
  });

  it('월간 칸에서 추가하면 올해 연간 칸 아래에 붙고 진행률이 0%로 다시 계산된다', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(2026, 11, 14, 9, 0, 0));
    localStorage.setItem('sp_goals_tree', JSON.stringify(LEGACY_TREE));
    await renderApp('#goals');

    const input = panel().querySelector('input[aria-label="새 월간 목표"]');
    await setInput(input, '주 3회 30분 걷기');
    await act(async () => {
      input.closest('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });

    const tree = savedTree();
    expect(tree).toHaveLength(1);
    expect(tree[0].id).toBe('y_2026');
    const added = tree[0].months.find((m) => m.title === '주 3회 30분 걷기');
    expect(added).toMatchObject({ periodMonth: 12, days: [] });
    expect(text()).toContain('주 3회 30분 걷기');
  });

  it('연간 칸에서 추가하면 그 해 연도로 저장되고 화면에 나타난다', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(2026, 11, 14, 9, 0, 0));
    await renderApp('#goals');

    const input = panel().querySelector('input[aria-label="새 연간 목표"]');
    await setInput(input, '2027년, 건강 루틴 만들기');
    await act(async () => {
      input.closest('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });

    expect(text()).toContain('2027년, 건강 루틴 만들기');
    expect(savedTree()[0]).toMatchObject({ title: '2027년, 건강 루틴 만들기', periodYear: 2026, months: [] });
  });

  it('목표가 없을 때도 세 칸의 예시가 보인다', async () => {
    await renderApp('#goals');
    expect(text()).toContain('이렇게 적어 보세요');
    expect(text()).toContain('올해 목표 —');
    expect(text()).toContain('월간 목표 —');
    expect(text()).toContain('오늘 할 일 —');
  });

  it('일간 할 일을 지우면 목표 구조에서 빠지고 나머지가 남는다', async () => {
    localStorage.setItem('sp_goals_tree', JSON.stringify(LEGACY_TREE));
    await renderApp('#goals');

    const del = [...panel().querySelectorAll('button[aria-label*="삭제"]')]
      .find((b) => b.getAttribute('aria-label').includes('일어나서 물 한 잔'));
    expect(del).toBeDefined();
    await act(async () => del.click());

    expect(text()).not.toContain('일어나서 물 한 잔');
    expect(text()).toContain('스트레칭 10분');
    expect(savedTree()[0].months[0].days.map((d) => d.title)).toEqual(['스트레칭 10분']);
  });

  it('일기 & 습관 회고 입력창은 없다', async () => {
    localStorage.setItem('sp_goals_tree', JSON.stringify(LEGACY_TREE));
    await renderApp('#goals');
    expect(container.querySelector('#daily-record-input')).toBeNull();
    expect(panel().querySelector('textarea')).toBeNull();
    expect(text()).not.toContain('일기');
    expect(text()).not.toContain('기록 저장');
  });

  it('달력 날짜를 누르면 그날 달성 현황만 보여 준다', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(2026, 11, 10, 9, 0, 0));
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
  });
});
