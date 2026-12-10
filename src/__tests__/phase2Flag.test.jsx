// @vitest-environment jsdom
// 2차 오픈(광고·리워드·멤버십) 준비 상태 검증.
// 1차 출시 빌드에서는 숨긴 화면이지만, 코드는 지우지 않고 플래그로만 꺼 두었다.
// VITE_ENABLE_PHASE2_COMMERCE=true 로 빌드하면 5개 탭과 기존 흐름이 그대로 돌아와야 한다.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';

vi.mock('canvas-confetti', () => ({ default: vi.fn() }));
vi.mock('@tosspayments/payment-sdk', () => ({ loadTossPayments: vi.fn() }));

// App·tabs 를 불러오기 전에 플래그를 켠다(모듈 평가 시점에 탭 목록이 정해진다).
vi.stubEnv('VITE_ENABLE_PHASE2_COMMERCE', 'true');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let container;
let root;

const tabs = () => [...container.querySelectorAll('[role="tab"]')];
const tab = (label) => tabs().find((t) => t.textContent.includes(label));
const panel = () => container.querySelector('[role="tabpanel"]');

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

describe('2차 오픈 플래그 빌드', () => {
  it('5개 탭과 숨겼던 화면이 다시 열린다', async () => {
    window.history.replaceState(null, '', '/#routine');
    const { default: App } = await import('../App.jsx');
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => { root.render(<App />); });

    expect(tabs().map((t) => t.textContent)).toEqual(['☀️루틴', '👟만보기', '🎯목표·달력', '🎁리워드', '💎멤버십']);

    // 루틴: 「데일리 초간단 미션」 카드는 삭제됐고, 광고 보고 포인트 적립은 리워드 탭에 있다
    expect(panel().textContent).not.toContain('데일리 초간단 미션');
    expect(panel().textContent).not.toContain('광고 보고 포인트 적립');

    await act(async () => tab('만보기').click());
    expect(panel().textContent).toContain('오늘의 만보기 미션');
    // 테스트 시뮬레이터는 개발·검증용 — 기본(VITE_SHOW_DEV_SIMULATOR 미설정)에는 노출하지 않는다
    expect(panel().textContent).not.toContain('테스트 시뮬레이터');
    expect(panel().textContent).not.toContain('+1,000걸음');

    await act(async () => tab('리워드').click());
    expect(panel().textContent).toContain('광고 보고 포인트 적립');
    // 포인트 사용처는 앱 내 비금전 혜택만 — 기프티콘 교환 UI/문구는 없다(2026-12-09 확정)
    expect(panel().textContent).toContain('앱 내 전용 혜택');
    expect(panel().textContent).toContain('금전적 항목으로는 교환할 수 없습니다');
    expect(panel().textContent).not.toContain('기프티쇼');
    expect(panel().textContent).not.toContain('교환하기');

    await act(async () => tab('멤버십').click());
    expect(panel().textContent).toContain('내 멤버십');
    expect(panel().textContent).toContain('Starter (무료)');
    // 결제 배지와 상태 안내가 서로 모순되지 않는다: 승인 서버가 없으므로 "연동 완료"는 어디에도 없다
    expect(panel().textContent).toContain('토스페이먼츠 테스트 결제 연동 · 승인 서버 준비 중');
    expect(panel().textContent).toContain('결제 승인 서버');
    expect(panel().textContent).not.toContain('안전결제 연동 완료');
    expect(panel().textContent).toContain('테스트 결제창 열기');

    // 헤더 포인트 배지도 리워드 탭으로 이동하는 버튼으로 돌아온다
    const badge = container.querySelector('header .app-points');
    expect(badge.tagName).toBe('BUTTON');
  });
});

describe('개발용 만보기 시뮬레이터 플래그 (VITE_SHOW_DEV_SIMULATOR)', () => {
  it('true 로 켠 빌드에서만 만보기 탭에 테스트 시뮬레이터가 보인다', async () => {
    vi.stubEnv('VITE_SHOW_DEV_SIMULATOR', 'true');
    window.history.replaceState(null, '', '/#steps');
    const { default: App } = await import('../App.jsx');
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => { root.render(<App />); });

    expect(panel().textContent).toContain('오늘의 만보기 미션');
    expect(panel().textContent).toContain('테스트 시뮬레이터');
    expect(panel().textContent).toContain('+1,000걸음');

    await act(async () => root.unmount());
    container.remove();
    vi.unstubAllEnvs();
  });
});
