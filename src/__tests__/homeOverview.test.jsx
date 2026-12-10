// @vitest-environment jsdom
// 홈 3단(내 포인트 · 오늘 성공 · 오늘 할 일) — 2026-12-11 디자인 개편
//
//  · 참고 화면(포인트 몬스터)의 구조를 따르되, 1차 출시에 실제로 있는 기능만 타일로 올린다.
//  · 타일의 빨간 배지(남은 횟수)와 초록 체크(완료), 게이지 진행도, 두 시트를 고정한다.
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

const panel = () => container.querySelector('[role="tabpanel"]');
const tasks = () => [...container.querySelectorAll('.pm-task')];
const task = (label) => tasks().find((el) => el.textContent.includes(label));
const points = () => JSON.parse(localStorage.getItem('sp_user') || '{}').points;
const dialog = () => container.querySelector('[role="dialog"]');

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

describe('홈 3단 — 내 포인트 · 오늘 성공 · 오늘 할 일', () => {
  it('내 포인트 카드가 보유 포인트를 크게 보여 주고, 새로고침·2분할 버튼이 있다', async () => {
    localStorage.setItem('sp_user', JSON.stringify({ name: '성공 러너', email: 'guest@success.com', points: 120, plan: 'free', isLoggedIn: true }));
    await renderApp();
    const card = container.querySelector('[data-testid="home-points"]');
    expect(card).not.toBeNull();
    expect(card.textContent).toContain('내 포인트');
    expect(card.querySelector('.pm-points-num').textContent).toBe('120');
    expect(card.querySelector('[aria-label="포인트 새로고침"]')).not.toBeNull();
    expect(card.textContent).toContain('포인트 내역');
    expect(card.textContent).toContain('앱 내 혜택');
  });

  it('오늘 할 일은 1차에 실제로 있는 4개(미라클모닝·출석체크·오늘의 터치·주간 완주)만 보여 준다', async () => {
    await renderApp();
    expect(panel().querySelector('#home-tasks-title').textContent).toBe('오늘 할 일');
    expect(tasks().map((el) => el.querySelector('.pm-task-label').textContent)).toEqual([
      '미라클모닝', '출석체크', '오늘의 터치', '주간 완주',
    ]);
    // 가짜·미구현 메뉴는 없다
    for (const fake of ['운세', '퀴즈', '복권', '쇼핑', '스토어']) {
      expect(panel().textContent).not.toContain(fake);
    }
  });

  it('미완료 타일에는 빨간 배지, 완료 타일에는 초록 체크가 붙는다', async () => {
    await renderApp();
    expect(task('미라클모닝').querySelector('.pm-badge').textContent).toBe('1');
    expect(task('출석체크').querySelector('.pm-badge').textContent).toBe('1');
    expect(task('오늘의 터치').querySelector('.pm-badge').textContent).toBe('3');
    expect(task('주간 완주').querySelector('.pm-badge').textContent).toBe('7');
    expect(task('출석체크').querySelector('.pm-check')).toBeNull();
  });

  it('출석체크 타일을 누르면 바로 +5P가 적립되고 초록 체크로 바뀐다', async () => {
    await renderApp();
    const before = points();
    await act(async () => task('출석체크').click());
    expect(points()).toBe(before + 5);
    expect(task('출석체크').querySelector('.pm-check')).not.toBeNull();
    expect(task('출석체크').querySelector('.pm-badge')).toBeNull();
    expect(task('출석체크').getAttribute('aria-label')).toContain('완료');
  });

  it('오늘 성공 게이지는 완료 수/전체 수와 칸 막대로 보여 준다', async () => {
    await renderApp();
    const gauge = container.querySelector('.pm-gauge');
    expect(gauge.getAttribute('aria-label')).toContain('오늘 성공 0/4');
    expect(gauge.querySelectorAll('.pm-gauge-seg')).toHaveLength(4);
    expect(gauge.querySelectorAll('.pm-gauge-seg.is-on')).toHaveLength(0);
    await act(async () => task('출석체크').click());
    expect(gauge.getAttribute('aria-label')).toContain('오늘 성공 1/4');
    expect(gauge.querySelectorAll('.pm-gauge-seg.is-on')).toHaveLength(1);
    expect(gauge.textContent).toContain('다음 할 일');
  });

  it('포인트 내역 시트는 오늘 적립만 보여 주고, 현금·기프티콘 교환 없음을 알린다', async () => {
    await renderApp();
    await act(async () => task('출석체크').click());
    const historyBtn = [...container.querySelectorAll('[data-testid="home-points"] button')].find((b) => b.textContent.includes('포인트 내역'));
    await act(async () => historyBtn.click());
    expect(dialog()).not.toBeNull();
    expect(dialog().getAttribute('aria-labelledby')).toBe('points-history-title');
    expect(dialog().textContent).toContain('오늘의 출석체크');
    expect(dialog().textContent).toContain('+5P');
    expect(dialog().textContent).toContain('비금전 리워드');
    expect(dialog().querySelector('a[href="/reward-policy.html"]')).not.toBeNull();
  });

  it('앱 내 혜택 시트는 포인트 사용처가 앱 안(테마·뱃지)이며 2차에 열린다고 알린다', async () => {
    await renderApp();
    const btn = [...container.querySelectorAll('[data-testid="home-points"] button')].find((b) => b.textContent.includes('앱 내 혜택'));
    await act(async () => btn.click());
    expect(dialog()).not.toBeNull();
    expect(dialog().textContent).toContain('현금·기프티콘·쿠폰으로는 바꿀 수 없어요');
    expect(dialog().textContent).toContain('2차 오픈');
    expect(dialog().textContent).toContain('새벽 미라클 테마');
    // 잠금(미출시) 표시 — 지금은 구매 버튼이 없다
    expect(dialog().querySelector('.pm-sheet-primary')).toBeNull();
  });
});
