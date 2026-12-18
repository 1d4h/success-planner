// @vitest-environment jsdom
// 게스트로 쌓은 기록·포인트가 회원가입 직후 계정(서버)으로 100% 넘어가는지 —
// 2026-12-10 리뷰 #1(병합 입력의 키가 어긋나 기기 기록이 사라지던 버그)의 회귀 검사.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';

vi.mock('canvas-confetti', () => ({ default: vi.fn() }));
vi.mock('@tosspayments/payment-sdk', () => ({ loadTossPayments: vi.fn() }));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let container;
let root;

const jsonResponse = (status, body) => ({
  ok: status < 300,
  status,
  text: async () => JSON.stringify(body),
});

async function renderApp() {
  window.history.replaceState(null, '', '/');
  const { default: App } = await import('../App.jsx');
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => { root.render(<App />); });
}

const button = (text) => [...container.querySelectorAll('button')].find((b) => b.textContent.trim().includes(text));
const input = (id) => container.querySelector(`#${id}`);
const setValue = async (el, value) => {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  await act(async () => {
    setter.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
};

let fetchMock;
let pushed;

beforeEach(() => {
  localStorage.clear();
  pushed = [];
  vi.stubEnv('VITE_SUPABASE_URL', 'https://demo.supabase.co');
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'sb_publishable_test');
  fetchMock = vi.fn(async (url, init) => {
    const u = String(url);
    if (u.includes('/auth/v1/signup')) {
      return jsonResponse(200, {
        access_token: 'at-new', refresh_token: 'rt-new', expires_in: 3600,
        user: { id: 'user-new', email: 'guest-signup@example.com', user_metadata: { name: '진웅' } },
      });
    }
    if (u.includes('/rest/v1/user_app_state?select=')) return jsonResponse(200, []); // 서버 사본 없음(첫 가입)
    if (u.includes('/rest/v1/user_app_state?on_conflict=')) {
      pushed.push(JSON.parse(init.body)[0]);
      return jsonResponse(201, [{ updated_at: '2026-11-29T00:00:00.000Z' }]);
    }
    return jsonResponse(404, {});
  });
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(async () => {
  await act(async () => root?.unmount());
  container?.remove();
  root = null;
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('게스트 기록 → 회원가입 보존', () => {
  it('게스트로 출석·포인트를 쌓은 뒤 회원가입하면 그 기록이 서버 사본으로 올라간다', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(2026, 10, 29, 5, 30, 0));

    // 1) 게스트로 들어와 목표 하나를 두고 출석체크(+5P)
    localStorage.setItem('sp_goals_tree', JSON.stringify([
      { id: 'g-guest', title: '게스트 목표', category: 'Health', progress: 0, months: [] },
    ]));
    await renderApp();

    await act(async () => button('로그인 없이 체험하기').click());
    await act(async () => button('출석체크 +5P').click());
    const pointsAfterCheckIn = JSON.parse(localStorage.getItem('sp_user')).points;
    expect(pointsAfterCheckIn).toBe(5);
    expect(JSON.parse(localStorage.getItem('sp_routine_data')).lastDailyCheckIn).toBe('2026-11-29');

    // 2) 계정 메뉴 → 로그인해서 기록 이어가기 → 회원가입
    await act(async () => container.querySelector('.app-account').click());
    await act(async () => button('로그인해서 기록 이어가기').click());
    await act(async () => [...container.querySelectorAll('[role="tab"]')].find((t) => t.textContent === '회원가입').click());
    await setValue(input('auth-name'), '진웅');
    await setValue(input('auth-email'), 'guest-signup@example.com');
    await setValue(input('auth-password'), 'secret1');
    // 2026-12-13: 회원가입에는 약관·방침 동의(필수) + 만 14세 확인 체크가 있어야 보낼 수 있다.
    await act(async () => { container.querySelector('#auth-agree').click(); });
    await act(async () => { container.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });

    // 3) 서버로 올라간 사본에 기기 기록이 그대로 있어야 한다
    expect(pushed.length).toBeGreaterThan(0);
    const row = pushed[0];
    expect(row.user_id).toBe('user-new');
    expect(row.points).toBe(5);
    expect(row.state.routine.checkInHistory).toContain('2026-11-29');
    expect(row.state.routine.lastDailyCheckIn).toBe('2026-11-29');
    expect(Array.isArray(row.state.goals)).toBe(true);
    expect(row.state.goals.map((g) => g.id)).toContain('g-guest'); // 게스트가 만든 목표도 함께 넘어간다
    expect(row.state.adMissions).toBeTruthy();
    // 병합 입력이 서버 키로 바뀌어 기기 데이터가 undefined 가 되던 문제가 없어야 한다
    expect(row.state.routine).not.toEqual({});

    // 4) 화면의 포인트·기록도 유지된다
    expect(JSON.parse(localStorage.getItem('sp_user')).points).toBe(5);
    expect(JSON.parse(localStorage.getItem('sp_routine_data')).lastDailyCheckIn).toBe('2026-11-29');
  });
});
