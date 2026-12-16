// @vitest-environment jsdom
// P1-1·P1-2 광고 예외처리: 연타 중복 요청 차단 · '검증 중' 모달 닫기(ESC) · 실패 후 쿨다운 안내
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';

vi.mock('canvas-confetti', () => ({ default: vi.fn() }));
vi.mock('@tosspayments/payment-sdk', () => ({ loadTossPayments: vi.fn() }));

const adMocks = vi.hoisted(() => ({ showRewardedAd: vi.fn(), requestRewardGrant: vi.fn() }));
vi.mock('../lib/admob', async (orig) => ({ ...(await orig()), showRewardedAd: adMocks.showRewardedAd }));
vi.mock('../lib/rewardServer', async (orig) => ({ ...(await orig()), requestRewardGrant: adMocks.requestRewardGrant }));

vi.stubEnv('VITE_ENABLE_PHASE2_COMMERCE', 'true');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let container;
let root;
const rewardedAd = { outcome: 'rewarded', source: 'web-simulation', transactionId: 'tx_guardflow_01', adUnitId: 'web-simulation', isTesting: true };

const tab = (label) => [...container.querySelectorAll('[role="tab"]')].find((t) => t.textContent.includes(label));
const missionButton = () => [...container.querySelectorAll('button')].find((b) => /광고 보고 \d+~\d+P 받기|광고 불러오는 중|초 후 다시 시도/.test(b.textContent) && b.closest('[role="tabpanel"]'));
const dialog = () => container.querySelector('[role="dialog"]');

async function renderRewards() {
  window.history.replaceState(null, '', '/#rewards');
  const { default: App } = await import('../App.jsx');
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => { root.render(<App />); });
  if (tab('리워드')?.getAttribute('aria-selected') !== 'true') await act(async () => tab('리워드').click());
}

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('sp_guest_mode', 'true');
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, json: async () => ({}) })));
  adMocks.showRewardedAd.mockReset();
  adMocks.requestRewardGrant.mockReset();
});

afterEach(async () => {
  await act(async () => root?.unmount());
  container?.remove();
  vi.unstubAllGlobals();
});

describe('광고 진입점 가드', () => {
  it('같은 렌더에서 연타해도 광고 요청은 1번만 나가고, 로딩 중 버튼은 disabled', async () => {
    let resolveAd;
    adMocks.showRewardedAd.mockImplementation(() => new Promise((r) => { resolveAd = r; }));
    await renderRewards();
    const btn = missionButton();
    expect(btn.disabled).toBe(false);

    await act(async () => { btn.click(); btn.click(); btn.click(); });
    expect(adMocks.showRewardedAd).toHaveBeenCalledTimes(1);
    expect(missionButton().disabled).toBe(true);
    expect(missionButton().textContent).toContain('광고 불러오는 중');

    // 광고 로드 실패 → 결과 모달 → 닫으면 쿨다운 안내
    await act(async () => resolveAd({ ...rewardedAd, outcome: 'failed' }));
    expect(dialog().textContent).toContain('광고를 불러오지 못했어요');
    await act(async () => [...dialog().querySelectorAll('button')].find((b) => b.textContent.includes('확인')).click());
    expect(dialog()).toBeNull();
    expect(missionButton().disabled).toBe(true);
    expect(missionButton().textContent).toMatch(/\d+초 후 다시 시도/);
    await act(async () => missionButton().click());
    expect(adMocks.showRewardedAd).toHaveBeenCalledTimes(1);
  });

  it("'검증 중' 모달은 ESC·닫기로 빠져나오고 잠금이 풀린다. 늦게 온 결과는 모달을 다시 띄우지 않는다", async () => {
    let resolveGrant;
    adMocks.showRewardedAd.mockImplementation(async () => rewardedAd);
    adMocks.requestRewardGrant.mockImplementation(() => new Promise((r) => { resolveGrant = r; }));
    await renderRewards();

    await act(async () => missionButton().click());
    expect(dialog().textContent).toContain('보상 확인 중');
    const close = [...dialog().querySelectorAll('button')].find((b) => b.textContent.includes('닫기'));
    expect(close).toBeTruthy();

    await act(async () => {
      dialog().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(dialog()).toBeNull();
    expect(missionButton().disabled).toBe(false);

    // 뒤에서 끝난 확인(실패)은 모달을 다시 띄우지 않고 쿨다운도 걸지 않는다
    await act(async () => resolveGrant({ ok: false, mode: 'server', reason: 'TIMEOUT' }));
    expect(dialog()).toBeNull();
    expect(missionButton().disabled).toBe(false);
  });

  it('검증 TIMEOUT 이면 "보상 확인이 지연되고 있어요" 결과로 끝나고 포인트는 그대로', async () => {
    adMocks.showRewardedAd.mockImplementation(async () => rewardedAd);
    adMocks.requestRewardGrant.mockImplementation(async () => ({ ok: false, mode: 'server', reason: 'TIMEOUT' }));
    await renderRewards();
    const pointsBefore = container.querySelector('header .app-points')?.textContent;
    await act(async () => missionButton().click());
    expect(dialog().textContent).toContain('보상 확인이 지연되고 있어요');
    expect(container.querySelector('header .app-points')?.textContent).toBe(pointsBefore);
  });
});
