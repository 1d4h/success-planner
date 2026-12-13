// @vitest-environment jsdom
// 2026-12-14 P2-2 — 모닝 인증은 인증 시점에 `/api/time` 으로 서버 시각을 다시 확인하고,
// 확인하지 못하면(오프라인·타임아웃) 기기 시계로 판정하지 않고 적립을 보류한다.
// 가이드(miracle-morning.html §2·§4)·랜딩이 안내하는 동작과 앱 코드가 같은지 고정한다.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { translations } from '../i18n';

vi.mock('canvas-confetti', () => ({ default: vi.fn() }));
vi.mock('@tosspayments/payment-sdk', () => ({ loadTossPayments: vi.fn() }));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const root_dir = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const HOLD_MSG = '서버 시각을 확인하지 못해 인증을 보류했습니다. 네트워크 연결 후 다시 시도해 주세요.';
/** 기기(가짜) 시계 2026-12-14 06:30 KST — 모닝 인증 창(06~08시 +7P) 안 */
const DEVICE_NOW = new Date('2026-12-14T06:30:00+09:00').getTime();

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

const morningButton = () => container.querySelector('[aria-labelledby="miracle-morning-title"]')?.querySelector('button');
const toast = () => container.querySelector('[role="status"]')?.textContent || '';

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('sp_guest_mode', 'true');
  vi.useFakeTimers({ now: DEVICE_NOW, shouldAdvanceTime: true });
});

afterEach(async () => {
  await act(async () => root?.unmount());
  container?.remove();
  root = undefined;
  container = undefined;
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('모닝 인증 서버 시각 게이트 (P2-2)', () => {
  it('서버 시각을 확인하지 못하면 보류 안내를 띄우고 적립하지 않는다', async () => {
    // /api/time 만 실패시키고 나머지(세션 복원 등)도 실패로 둔다 — 오프라인과 같은 상태.
    vi.stubGlobal('fetch', vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    }));
    await renderApp();

    const button = morningButton();
    expect(button).toBeTruthy();
    expect(button.disabled).toBe(false);
    expect(button.textContent).toContain('모닝 인증 (+7P)');

    await act(async () => {
      button.click();
    });

    expect(toast()).toContain(HOLD_MSG);
    // 적립되지 않았다 — 버튼은 그대로 열려 있고 완료 표시가 없다.
    expect(morningButton().textContent).toContain('모닝 인증 (+7P)');
    expect(container.textContent).not.toContain('인증 완료');
  });

  it('서버 시각을 확인하면 그 시각으로 판정해 적립한다', async () => {
    const fetchMock = vi.fn(async (url) => {
      if (String(url).includes('/api/time')) {
        return {
          ok: true,
          json: async () => ({ ok: true, nowMs: Date.now(), kstDate: '2026-12-14' }),
        };
      }
      throw new TypeError('Failed to fetch');
    });
    vi.stubGlobal('fetch', fetchMock);
    await renderApp();

    const button = morningButton();
    expect(button.textContent).toContain('모닝 인증 (+7P)');

    await act(async () => {
      button.click();
    });

    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/api/time'))).toBe(true);
    expect(toast()).toContain('미라클모닝 인증 완료!');
    expect(toast()).toContain('+7P');
    expect(morningButton().textContent).toContain('인증 완료');
  });
});

describe('문안·코드가 같은 동작을 말한다', () => {
  it('앱 인증 핸들러는 서버 시각 게이트를 먼저 통과해야 적립한다', () => {
    const app = readFileSync(resolve(root_dir, 'src/App.jsx'), 'utf8');
    const gate = app.indexOf('if (!gate');
    const claim = app.indexOf('claimMorningCheckIn(routineData');
    expect(gate).toBeGreaterThan(0);
    expect(claim).toBeGreaterThan(gate);
    const between = app.slice(gate, claim);
    expect(between).toContain('t.morningTimeUnverifiedMsg');
    expect(between).toContain('return;');
    // 판정 시각은 화면 상태(now)가 아니라 방금 확인한 서버 오차로 만든다.
    expect(app).toContain('getMorningWindow(serverNow)');
    expect(app).toContain('confirmServerTimeForCheckIn');
  });

  it('보류 안내 문구가 3개 언어에 모두 있다', () => {
    expect(translations.ko.morningTimeUnverifiedMsg).toBe(HOLD_MSG);
    for (const lang of ['en', 'ja']) {
      expect(translations[lang].morningTimeUnverifiedMsg.length).toBeGreaterThan(10);
    }
  });

  it('습관 달력 가이드가 미라클 모닝 인증을 달력 기록으로 쓰지 않는다', () => {
    const html = readFileSync(resolve(root_dir, 'public/guide/habit-calendar.html'), 'utf8');
    expect(html).not.toContain('미라클 모닝 인증을 한 날도');
    expect(html).toContain('미라클 모닝 인증은 달력이 아니라 루틴 탭의 모닝 카드와 포인트에만 기록됩니다');
  });

  it('미라클 모닝 가이드가 달력의 초록 칸을 출석체크 기록으로 설명한다', () => {
    const html = readFileSync(resolve(root_dir, 'public/guide/miracle-morning.html'), 'utf8');
    expect(html).toContain('달력의 초록 칸은 그날의 출석체크(+5P) 기록으로 채워집니다');
    expect(html).toContain('앱은 인증할 때마다 서버 시각을 확인하고');
    expect(html).toContain('서버 시각을 확인하지 못하면 인증이 보류됩니다');
  });
});
