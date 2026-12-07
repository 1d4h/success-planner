// @vitest-environment jsdom
// 신규 사용자(로컬 저장소가 비어 있는 첫 실행)의 초기 상태 검증.
// 데모 값(streak: 7, 180P, 예시 목표 등)이 남아 있지 않은지 확인한다.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { INITIAL_GOALS_TREE, INITIAL_ROUTINE_DATA } from '../constants';
import { getCheckInHistory } from '../lib/habitHistory';

vi.mock('canvas-confetti', () => ({ default: vi.fn() }));
vi.mock('@tosspayments/payment-sdk', () => ({ loadTossPayments: vi.fn() }));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let container;
let root;

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, json: async () => ({}) })));
});

afterEach(async () => {
  await act(async () => root?.unmount());
  container?.remove();
  root = null;
  vi.unstubAllGlobals();
});

describe('신규 사용자 초기 상태', () => {
  it('초기 루틴 데이터에 데모 기록이 없다', () => {
    expect(INITIAL_ROUTINE_DATA.streak).toBe(0);
    expect(INITIAL_ROUTINE_DATA.lastCompletedDate).toBeNull();
    expect(INITIAL_ROUTINE_DATA.checkInHistory).toEqual([]);
    expect(INITIAL_ROUTINE_DATA.todos).toEqual([]);
    expect(INITIAL_ROUTINE_DATA.gratitudeEntries).toEqual([]);
    expect(INITIAL_ROUTINE_DATA.affirmation).toBe('');
    expect(getCheckInHistory(INITIAL_ROUTINE_DATA)).toEqual([]);
  });

  it('초기 목표 트리가 비어 있다', () => {
    expect(INITIAL_GOALS_TREE).toEqual([]);
  });

  it('앱 첫 실행 시 연속 기록 0·포인트 0으로 저장된다', async () => {
    const { default: App } = await import('../App.jsx');
    window.history.replaceState(null, '', '/');
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => {
      root.render(<App />);
    });

    const routine = JSON.parse(localStorage.getItem('sp_routine_data'));
    const user = JSON.parse(localStorage.getItem('sp_user'));
    const goals = JSON.parse(localStorage.getItem('sp_goals_tree'));

    expect(routine.streak).toBe(0);
    expect(getCheckInHistory(routine)).toEqual([]);
    expect(user.points).toBe(0);
    expect(goals).toEqual([]);
  });
});
