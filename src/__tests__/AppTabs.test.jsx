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

describe('1차 출시 탭 구성 (실제 동작하는 핵심 기능만)', () => {
  it('탭은 루틴·목표/달력 2개이고 기본은 루틴 탭(aria-selected)', async () => {
    await renderApp();
    expect(container.querySelector('[role="tablist"]')).not.toBeNull();
    expect(tabs().map((t) => t.textContent)).toEqual(['☀️루틴', '🎯목표·달력']);
    expect(tab('루틴').getAttribute('aria-selected')).toBe('true');
    expect(tabs().filter((t) => t.getAttribute('aria-selected') === 'true')).toHaveLength(1);
    expect(tab('루틴').tabIndex).toBe(0);
    expect(tab('목표·달력').tabIndex).toBe(-1);
    expect(panel().getAttribute('aria-labelledby')).toBe('tab-routine');
  });

  it('만보기·리워드·멤버십 탭은 숨겨져 있다', async () => {
    await renderApp();
    for (const hidden of ['만보기', '리워드', '멤버십']) {
      expect(tab(hidden)).toBeUndefined();
    }
  });

  it('클릭으로 탭 전환 시 aria-selected·패널·URL 해시가 바뀐다', async () => {
    await renderApp();
    await act(async () => tab('목표·달력').click());
    expect(tab('목표·달력').getAttribute('aria-selected')).toBe('true');
    expect(tab('루틴').getAttribute('aria-selected')).toBe('false');
    expect(panel().id).toBe('panel-goals');
    expect(window.location.hash).toBe('#goals');
  });

  it('키보드 화살표·Home·End 로 탭 이동하며 포커스도 따라간다', async () => {
    await renderApp();
    const list = container.querySelector('[role="tablist"]');
    tab('루틴').focus();
    await act(async () => list.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })));
    expect(tab('목표·달력').getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(tab('목표·달력'));
    await act(async () => list.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true })));
    expect(tab('목표·달력').getAttribute('aria-selected')).toBe('true');
    await act(async () => list.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })));
    expect(tab('루틴').getAttribute('aria-selected')).toBe('true');
    expect(window.location.hash).toBe('#routine');
  });

  it('URL 해시로 탭 복원하고, 숨긴 탭 해시는 루틴으로 되돌린다', async () => {
    await renderApp('#goals');
    expect(tab('목표·달력').getAttribute('aria-selected')).toBe('true');
    await act(async () => root.unmount());
    container.remove();

    // 2차 탭 해시(#rewards·#pricing·#steps·#store)는 1차 빌드에 화면이 없으므로 기본 탭으로
    for (const hash of ['#rewards', '#pricing', '#steps', '#store']) {
      await renderApp(hash);
      expect(tab('루틴').getAttribute('aria-selected')).toBe('true');
      await act(async () => root.unmount());
      container.remove();
    }

    await renderApp('#evening');
    expect(tab('루틴').getAttribute('aria-selected')).toBe('true');
    expect(text()).toContain('미라클모닝 인증');
    expect(text()).not.toContain('이브닝');
  });

  it('브라우저 hashchange(뒤로가기 등)에도 탭이 따라간다', async () => {
    await renderApp();
    await act(async () => {
      window.location.hash = '#goals';
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    expect(tab('목표·달력').getAttribute('aria-selected')).toBe('true');
  });

  it('각 탭에 해당 기능이 렌더링된다', async () => {
    await renderApp('#routine');
    // 루틴: 미라클 모닝(기상 인증) + 출석체크 + 주간 출석 7일 완주 + 오늘의 터치 3번 — 모닝/이브닝 전환 토글은 없다
    expect(container.querySelector('.app-subtabs')).toBeNull();
    expect(text()).toContain('미라클모닝 인증');
    expect(text()).toContain('오늘의 첫 성공');
    expect(text()).toContain('주간 출석 7일 완주');
    expect(text()).toContain('오늘의 터치 3번');
    expect(text()).toMatch(/출석/);
    expect(text()).not.toContain('데일리 초간단 미션');
    expect(text()).not.toContain('이브닝');
    expect(text()).not.toContain('오늘의 만보기 미션');

    await act(async () => tab('목표·달력').click());
    expect(container.querySelector('#goal-plan-title')).not.toBeNull();
    expect(container.querySelector('#habit-calendar-title')).not.toBeNull();
    expect(text()).not.toContain('오늘의 터치 3번');
  });

  it('1차 화면에는 미구현 리워드·멤버십·만보기 화면이 남아 있지 않다', async () => {
    await renderApp('#routine');
    const body = container.textContent;
    for (const gone of [
      '테스트 시뮬레이터', '오늘의 만보기 미션', '오늘의 광고 미션', '데일리 초간단 미션',
      '기프티쇼', '친구 초대', '행운 상자', '내 멤버십', 'Starter (무료)', 'Pro (프로)',
      '서버 검증 대기중', '결제 승인 서버', 'KT Giftishow',
    ]) {
      expect(body).not.toContain(gone);
    }
    await act(async () => tab('목표·달력').click());
    // 푸터에는 정책 링크(광고·포인트 정책)가 있으므로, 탭 내용(패널)만 본다.
    expect(panel().textContent).not.toContain('광고');
    expect(panel().textContent).not.toContain('멤버십');
  });

  it('포인트는 헤더 배지 대신 홈 「내 포인트」 카드에 크게 보인다', async () => {
    await renderApp();
    // 1차에는 리워드 탭이 없으므로 헤더의 포인트 칩을 두지 않고, 홈 카드가 보유 포인트를 보여 준다
    expect(container.querySelector('header .app-points')).toBeNull();
    const card = container.querySelector('[data-testid="home-points"]');
    expect(card).not.toBeNull();
    expect(card.textContent).toContain('내 포인트');
    expect(card.textContent).toContain('0');
    // 플랜 배지(PRO/MASTER)도 1차에는 없다
    expect(container.querySelector('header .app-plan')).toBeNull();
  });
});

describe('출석체크 · 미라클모닝 분리 적립', () => {
  const findButton = (label) => [...panel().querySelectorAll('button')].find((b) => b.textContent.includes(label));
  const routine = () => JSON.parse(localStorage.getItem('sp_routine_data') || '{}');
  const points = () => JSON.parse(localStorage.getItem('sp_user') || '{}').points;

  it('루틴 탭은 미라클 모닝·출석체크·주간 출석·터치 3번만 남기고 모닝루틴 카드는 뺐다', async () => {
    await renderApp('#routine');
    expect(text()).toContain('미라클모닝 인증');
    expect(text()).toContain('오늘의 첫 성공');
    expect(text()).toContain('주간 출석 7일 완주');
    expect(text()).toContain('오늘의 터치 3번');
    expect(text()).not.toContain('데일리 초간단 미션');
    expect(text()).not.toContain('물 한 잔 마시기');
    expect(text()).not.toContain('3분 스트레칭');
    // 모닝루틴(확언·To-Do·명언/개인 다짐) 카드는 모바일 복잡도 때문에 제거
    expect(text()).not.toContain('아침 확언');
    expect(text()).not.toContain('오늘의 핵심 목표');
    expect(text()).not.toContain('개인 다짐');
    expect(text()).not.toContain('Daily Quote');
  });

  it('루틴 탭에 두 개의 독립된 적립 버튼이 함께 보인다', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(2026, 10, 29, 5, 30, 0)); // 얼리버드 시간대
    try {
      await renderApp('#routine');
      const morningBtn = findButton('모닝 인증 (+10P)');
      const dailyBtn = findButton('출석체크 +5P');
      expect(morningBtn).toBeDefined();
      expect(dailyBtn).toBeDefined();
      expect(morningBtn.disabled).toBe(false);
      expect(dailyBtn.disabled).toBe(false);
      expect(text()).toContain('미라클모닝 인증');
      expect(text()).toContain('05~06시 +10P');
    } finally {
      vi.useRealTimers();
    }
  });

  it('출석체크(+5P)와 미라클모닝(+10P)을 하루에 각각 따로 적립한다', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(2026, 10, 29, 5, 30, 0));
    try {
      // 모닝 인증은 인증 시점에 `/api/time` 으로 서버 시각을 확인한다(2026-12-14 P2-2).
      // 테스트에서는 기기 시계와 같은 시각을 서버가 돌려주는 것으로 둔다.
      vi.stubGlobal('fetch', vi.fn(async (url) => {
        if (String(url).includes('/api/time')) {
          return { ok: true, json: async () => ({ ok: true, nowMs: Date.now() }) };
        }
        return { ok: false, json: async () => ({}) };
      }));
      await renderApp('#routine');
      const before = points();

      // 1) 오늘의 출석체크
      await act(async () => findButton('출석체크 +5P').click());
      expect(points()).toBe(before + 5);
      expect(routine().lastDailyCheckIn).toBe('2026-11-29');
      expect(routine().dailyCheckInTime).toBeTruthy();
      expect(routine().lastMorningCheckIn).toBeUndefined();

      // 출석체크만 완료되고 미라클모닝 인증은 그대로 열려 있다
      expect(findButton('출석 완료').disabled).toBe(true);
      const morningBtn = findButton('모닝 인증 (+10P)');
      expect(morningBtn.disabled).toBe(false);

      // 2) 미라클모닝 인증
      await act(async () => morningBtn.click());
      expect(points()).toBe(before + 15);
      expect(routine().lastMorningCheckIn).toBe('2026-11-29');
      expect(routine().morningCheckInTime).toBeTruthy();
      // 미라클모닝 인증이 출석체크 기록을 덮어쓰지 않는다
      expect(routine().lastDailyCheckIn).toBe('2026-11-29');
      expect(routine().dailyCheckInTime).toBeTruthy();

      // 둘 다 완료 상태로 바뀌고 다시 적립되지 않는다
      expect(findButton('인증 완료').disabled).toBe(true);
      await act(async () => findButton('출석 완료').click());
      await act(async () => findButton('인증 완료').click());
      expect(points()).toBe(before + 15);
    } finally {
      vi.useRealTimers();
    }
  });

  it('모닝 시간대가 아니면 미라클모닝만 잠기고 출석체크는 계속 받을 수 있다', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(2026, 10, 29, 15, 0, 0));
    try {
      await renderApp('#routine');
      const morningBtn = findButton('모닝 인증 시간 아님');
      expect(morningBtn).toBeDefined();
      expect(morningBtn.disabled).toBe(true);
      expect(text()).toContain('아침 5~8시에 인증할 수 있어요');

      const before = points();
      const dailyBtn = findButton('출석체크 +5P');
      expect(dailyBtn.disabled).toBe(false);
      await act(async () => dailyBtn.click());
      expect(points()).toBe(before + 5);
      expect(routine().lastDailyCheckIn).toBe('2026-11-29');
      expect(routine().lastMorningCheckIn).toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('오늘의 터치 3번 — 터치 → 추천 카드 → 보상형 광고 시청 완료 시에만 적립(웹은 5초 데모)', () => {
  const findButton = (label) => [...panel().querySelectorAll('button')].find((b) => b.textContent.includes(label));
  const dialogButton = (label) => [...container.querySelectorAll('[role="dialog"] button')].find((b) => b.textContent.includes(label) || (b.getAttribute('aria-label') || '').includes(label));
  const points = () => JSON.parse(localStorage.getItem('sp_user') || '{}').points;

  it('루틴 탭 카드에 오늘 회차(0/3)와 「터치하고 1~50P 받기」 버튼·보상 범위가 보인다', async () => {
    await renderApp('#routine');
    expect(text()).toContain('오늘의 터치 3번');
    expect(text()).toContain('(0/3회)');
    expect(text()).toContain('회당 최대 +50P');
    expect(findButton('터치하고 1~50P 받기')).toBeDefined();
  });

  it('미완료 별(☆) 슬롯을 직접 터치해도 추천 카드 모달이 열린다', async () => {
    await renderApp('#routine');
    const starSlots = [...panel().querySelectorAll('button.touch-star-slot')];
    expect(starSlots).toHaveLength(3);
    for (const slot of starSlots) expect(slot.disabled).toBe(false);

    await act(async () => starSlots[0].click());
    const dialog = container.querySelector('[role="dialog"]');
    expect(dialog).not.toBeNull();
    expect(dialog.textContent).toContain('오늘의 추천 카드');

    await act(async () => dialogButton('닫기').click());
    expect(points()).toBe(0);
    expect(text()).toContain('(0/3회)');
  });

  it('완료된 별(★)은 눌러도 모달이 열리지 않는다', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(2026, 11, 8, 14, 0, 0));
    try {
      localStorage.setItem('sp_ad_missions', JSON.stringify({
        days: {
          '2026-12-08': {
            missionViews: [{ transactionId: 'tx_one_0001', at: new Date(2026, 11, 8, 10, 0, 0).getTime(), points: 10 }],
            bonusClaims: {},
          },
        },
        usedTransactionIds: ['tx_one_0001'],
      }));
      await renderApp('#routine');
      const starSlots = [...panel().querySelectorAll('button.touch-star-slot')];
      expect(starSlots[0].disabled).toBe(true);
      await act(async () => starSlots[0].click());
      expect(container.querySelector('[role="dialog"]')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('3/3 완료 상태에서는 별 슬롯 3개 모두 비활성화된다', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(2026, 11, 8, 14, 0, 0));
    try {
      localStorage.setItem('sp_ad_missions', JSON.stringify({
        days: {
          '2026-12-08': {
            missionViews: [
              { transactionId: 'tx_full_0001', at: new Date(2026, 11, 8, 10, 0, 0).getTime(), points: 10 },
              { transactionId: 'tx_full_0002', at: new Date(2026, 11, 8, 11, 0, 0).getTime(), points: 10 },
              { transactionId: 'tx_full_0003', at: new Date(2026, 11, 8, 12, 0, 0).getTime(), points: 10 },
            ],
            bonusClaims: {},
          },
        },
        usedTransactionIds: ['tx_full_0001', 'tx_full_0002', 'tx_full_0003'],
      }));
      await renderApp('#routine');
      const starSlots = [...panel().querySelectorAll('button.touch-star-slot')];
      expect(starSlots).toHaveLength(3);
      for (const slot of starSlots) expect(slot.disabled).toBe(true);
      await act(async () => starSlots[1].click());
      expect(container.querySelector('[role="dialog"]')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('터치하면 추천 카드 모달이 열리고, 상세 정책 문구 없이 카드와 광고 버튼만 보인다', async () => {
    await renderApp('#routine');
    await act(async () => findButton('터치하고 1~50P 받기').click());
    const dialog = container.querySelector('[role="dialog"]');
    expect(dialog).not.toBeNull();
    expect(dialog.textContent).toContain('오늘의 추천 카드');
    expect(dialog.textContent).toContain('광고 보고 1~50P 받기');
    // 다른 앱테크처럼 간결하게 — 확률 비중·장문 정책·오퍼월 준비 문구는 모달에 두지 않는다
    expect(dialog.textContent).not.toContain('적립 확률');
    expect(dialog.textContent).not.toContain('80%');
    expect(dialog.textContent).not.toContain('오퍼월');
    expect(dialog.textContent).not.toContain('Google AdMob·쿠팡 파트너스 정책');
    expect(dialog.textContent).not.toContain('카드를 눌러 이동해도');
    // 모달 안의 「7일 완주 챌린지」 안내 박스는 없다(주간 출석은 루틴 탭 카드가 맡는다).
    expect(dialog.textContent).not.toContain('7일 완주 챌린지');
    expect(dialog.textContent).not.toContain('성공플래너 추천');
    expect(dialog.textContent).not.toContain('주간 출석 보기');
    expect(dialog.querySelector('article')).toBeNull();
    // 상세 고지는 /reward-policy.html 한 줄 링크로만 알린다
    expect(dialog.querySelector('a[href="/reward-policy.html"]')).not.toBeNull();
    // 모달을 닫으면 카드가 그대로 0/3회다
    await act(async () => dialogButton('닫기').click());
    expect(points()).toBe(0);
    expect(text()).toContain('(0/3회)');
  });

  it('광고(웹 5초 데모)를 끝까지 보면 1~50P가 랜덤 적립되고 회차가 늘어난다', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(2026, 11, 8, 14, 0, 0));
    try {
      await renderApp('#routine');
      const before = points();
      await act(async () => findButton('터치하고 1~50P 받기').click());
      await act(async () => dialogButton('광고 보고 1~50P 받기').click());
      // 웹에서는 실제 광고 대신 5초 카운트다운 데모 모달이 열린다
      expect(container.querySelector('[role="dialog"]')).not.toBeNull();
      expect(container.textContent).toContain('테스트 · 시뮬레이션');

      await act(async () => { vi.advanceTimersByTime(5200); });
      expect(dialogButton('보상 받기').disabled).toBe(false);
      await act(async () => dialogButton('보상 받기').click());
      await act(async () => {});

      const gained = points() - before;
      expect(gained).toBeGreaterThanOrEqual(1);
      expect(gained).toBeLessThanOrEqual(50);
      // 결과 모달은 실제 당첨 포인트를 그대로 보여 준다
      expect(container.textContent).toContain(`+${gained}P 적립 완료`);
      // 기록(원장)에도 같은 값이 남는다
      const views = JSON.parse(localStorage.getItem('sp_ad_missions')).days['2026-12-08'].missionViews;
      expect(views[views.length - 1].points).toBe(gained);
      await act(async () => dialogButton('확인').click());
      expect(text()).toContain('(1/3회)');
    } finally {
      vi.useRealTimers();
    }
  });

  it('광고를 닫으면 포인트가 적립되지 않고 횟수도 소모되지 않는다', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(2026, 11, 8, 14, 0, 0));
    try {
      await renderApp('#routine');
      const before = points();
      await act(async () => findButton('터치하고 1~50P 받기').click());
      await act(async () => dialogButton('광고 보고 1~50P 받기').click());
      await act(async () => dialogButton('닫기 (보상 없음)').click());
      await act(async () => {});
      expect(points()).toBe(before);
      await act(async () => dialogButton('확인').click());
      expect(text()).toContain('(0/3회)');
    } finally {
      vi.useRealTimers();
    }
  });

  it('하루 3회를 모두 채우면 터치 버튼이 잠긴다', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(2026, 11, 8, 14, 0, 0));
    try {
      localStorage.setItem('sp_ad_missions', JSON.stringify({
        days: {
          '2026-12-08': {
            missionViews: [
              { transactionId: 'tx_done_0001', at: new Date(2026, 11, 8, 10, 0, 0).getTime(), points: 10 },
              { transactionId: 'tx_done_0002', at: new Date(2026, 11, 8, 11, 0, 0).getTime(), points: 10 },
              { transactionId: 'tx_done_0003', at: new Date(2026, 11, 8, 12, 0, 0).getTime(), points: 10 },
            ],
            bonusClaims: {},
          },
        },
        usedTransactionIds: ['tx_done_0001', 'tx_done_0002', 'tx_done_0003'],
      }));
      await renderApp('#routine');
      expect(text()).toContain('(3/3회)');
      expect(findButton('오늘 터치 완료').disabled).toBe(true);
      expect(text()).toContain('내일 다시 가능');
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('주간 출석 7일 완주 — 8번째 보너스 칸(보상형 광고 시청 완료 시 +100P)', () => {
  const findButton = (label) => [...panel().querySelectorAll('button')].find((b) => b.textContent.includes(label));
  const dialogButton = (label) => [...container.querySelectorAll('[role="dialog"] button')].find((b) => b.textContent.includes(label) || (b.getAttribute('aria-label') || '').includes(label));
  const points = () => JSON.parse(localStorage.getItem('sp_user') || '{}').points;
  const WEEK = ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13'];

  it('출석 기록이 없으면 0/7일이고 보너스 칸은 잠겨 있다', async () => {
    await renderApp('#routine');
    expect(text()).toContain('0/7일');
    expect(container.querySelector('[aria-label="8번째 보너스 칸 잠김"]')).not.toBeNull();
    expect(findButton('광고 보고 +100P 받기')).toBeUndefined();
    expect(text()).toContain('7일 채우면 +100P');
  });

  it('요일 스탬프는 오늘의 출석체크 기록을 그대로 비춘다(따로 적립하지 않는다)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(2026, 11, 9, 14, 0, 0)); // 수요일
    try {
      localStorage.setItem('sp_routine_data', JSON.stringify({ checkInHistory: ['2026-12-07', '2026-12-09'], streak: 1 }));
      await renderApp('#routine');
      expect(text()).toContain('2/7일');
      const cells = [...panel().querySelectorAll('[role="listitem"]')].map((el) => el.getAttribute('aria-label'));
      expect(cells[0]).toContain('출석 완료');
      expect(cells[1]).toContain('미출석');
      expect(cells[2]).toContain('오늘');
      expect(cells[3]).toContain('예정');
      expect(cells[7]).toContain('잠김');
    } finally {
      vi.useRealTimers();
    }
  });

  it('7일을 모두 채우면 보너스 칸이 열리고, 광고를 끝까지 보면 +100P 적립된다', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(2026, 11, 13, 20, 0, 0)); // 일요일
    try {
      localStorage.setItem('sp_routine_data', JSON.stringify({ checkInHistory: WEEK, streak: 7 }));
      await renderApp('#routine');
      expect(text()).toContain('7/7일');
      expect(container.querySelector('[aria-label="8번째 보너스 칸 열림"]')).not.toBeNull();
      const claimBtn = findButton('광고 보고 +100P 받기');
      expect(claimBtn).toBeDefined();

      const before = points();
      await act(async () => claimBtn.click());
      await act(async () => {});
      expect(container.textContent).toContain('테스트 · 시뮬레이션');
      await act(async () => { vi.advanceTimersByTime(5200); });
      await act(async () => dialogButton('보상 받기').click());
      await act(async () => {});
      expect(points()).toBe(before + 100);
      expect(container.textContent).toContain('7일 완주 보너스 +100P');
      await act(async () => dialogButton('확인').click());
      expect(container.querySelector('[aria-label="8번째 보너스 칸 수령 완료"]')).not.toBeNull();
      const saved = JSON.parse(localStorage.getItem('sp_weekly_bonus') || '{}');
      expect(Object.keys(saved.claims)).toEqual(['2026-12-07']);
    } finally {
      vi.useRealTimers();
    }
  });

  it('지난주 완주 보너스를 안 받았으면 다음 주에 지난주 판이 보인다', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(2026, 11, 14, 9, 0, 0)); // 다음 주 월요일
    try {
      localStorage.setItem('sp_routine_data', JSON.stringify({ checkInHistory: WEEK, streak: 7 }));
      await renderApp('#routine');
      expect(text()).toContain('지난주');
      expect(text()).toContain('완주 보너스 대기 중');
      expect(container.querySelector('[aria-label="8번째 보너스 칸 열림"]')).not.toBeNull();
      expect(findButton('광고 보고 +100P 받기')).toBeDefined();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('출석체크는 루틴 탭 한 곳에만 (목표·달력 탭 중복 제거)', () => {
  const findButton = (label) => [...panel().querySelectorAll('button')].find((b) => b.textContent.includes(label));
  const routine = () => JSON.parse(localStorage.getItem('sp_routine_data') || '{}');
  const points = () => JSON.parse(localStorage.getItem('sp_user') || '{}').points;

  it('목표·달력 탭에는 출석체크 버튼·포인트 적립 카드가 없다', async () => {
    await renderApp('#goals');
    // 목표·달력 탭은 세 칸 목표·달력·기록에 집중한다
    expect(container.querySelector('#goal-plan-title')).not.toBeNull();
    expect(container.querySelector('#habit-calendar-title')).not.toBeNull();
    // 예전의 '오늘 완벽 출석 체크인 (+10P)' 버튼과 그 문구는 남아 있지 않다
    expect(findButton('출석')).toBeUndefined();
    expect(findButton('체크인')).toBeUndefined();
    expect(text()).not.toContain('+10P');
    expect(text()).not.toContain('완벽 출석');
    // 출석체크가 어디에 있는지만 한 줄로 알려준다
    expect(text()).toContain('📌 출석체크는 ☀️ 루틴 탭에서 해요');
  });

  it('루틴 탭 출석체크 한 번이 연속 기록·달력에 그대로 쌓이고 +5P만 적립된다', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(2026, 11, 1, 14, 0, 0));
    try {
      localStorage.setItem('sp_routine_data', JSON.stringify({ wakeTime: '06:30', checkInHistory: [], streak: 0 }));
      await renderApp('#routine');
      const before = points();

      await act(async () => findButton('출석체크 +5P').click());
      expect(points()).toBe(before + 5);
      expect(routine().lastDailyCheckIn).toBe('2026-12-01');
      expect(routine().checkInHistory).toEqual(['2026-12-01']);
      expect(routine().streak).toBe(1);

      // 목표·달력 탭에는 같은 날 또 적립할 수단이 없고, 기록만 이어진다
      await act(async () => tab('목표·달력').click());
      expect(text()).toContain('1일 연속 목표 달성 중!');
      // 숫자와 단위는 붙여 쓴다(「1 일 연속」처럼 띄우지 않는다)
      expect(text()).not.toContain('1 일');
      const todayCell = panel().querySelector('button[aria-current="date"]');
      expect(todayCell.getAttribute('aria-label')).toContain('달성');
      await act(async () => findButton('체크인')?.click());
      expect(points()).toBe(before + 5);

      // 같은 날 두 번 눌러도 하루 1회 이상 적립되지 않는다
      await act(async () => tab('루틴').click());
      const doneBtn = findButton('출석 완료');
      expect(doneBtn.disabled).toBe(true);
      await act(async () => doneBtn.click());
      expect(points()).toBe(before + 5);
      expect(routine().checkInHistory).toEqual(['2026-12-01']);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('미라클 모닝 단일화 (이브닝 탭·전환 토글 제거)', () => {
  const findButton = (label) => [...panel().querySelectorAll('button')].find((b) => b.textContent.includes(label));
  const routine = () => JSON.parse(localStorage.getItem('sp_routine_data') || '{}');

  it('루틴 탭에 모닝/이브닝 전환 토글이 없고 미라클 모닝·출석체크만 남는다', async () => {
    await renderApp('#routine');
    expect(container.querySelector('.app-subtabs')).toBeNull();
    const subtabs = [...panel().querySelectorAll('button')].filter((b) => b.className.includes('app-subtab'));
    expect(subtabs).toHaveLength(0);
    for (const label of ['☀️ 모닝', '🌙 이브닝', '🌙 이브닝 루틴']) {
      expect(findButton(label)).toBeUndefined();
    }
    expect(text()).toContain('미라클모닝 인증');
    expect(text()).toContain('오늘의 첫 성공');
    expect(text()).not.toContain('이브닝');
    expect(text()).not.toContain('감사 한 줄');
    expect(text()).not.toContain('나이트버드');
  });

  it('이브닝 시간대(20시 이후)에도 루틴 탭은 미라클 모닝 화면 그대로다', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(2026, 11, 1, 21, 45, 0));
    try {
      await renderApp('#routine');
      expect(text()).toContain('미라클모닝 인증');
      expect(text()).toContain('아침 5~8시에 인증할 수 있어요');
      expect(text()).not.toContain('이브닝');
      // 20시 이후 기본 화면도 이브닝으로 바뀌지 않는다
      expect(findButton('이브닝 출석체크')).toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });

  it('이브닝 때 쌓인 sp_routine_data 가 남아 있어도 오류 없이 미라클 모닝 화면을 그린다', async () => {
    localStorage.setItem('sp_routine_data', JSON.stringify({
      gratitudeEntries: ['첫 번째 감사', '두 번째 감사', '세 번째 감사'],
      feedbackDone: '오늘 회고',
      feedbackBetter: '내일 개선',
      selfPraise: '칭찬 저장값',
      energyScore: 80,
      moodEmoji: '😊',
      lastEveningCheckIn: '2026-12-01',
    }));
    await renderApp('#routine');
    expect(text()).toContain('미라클모닝 인증');
    expect(text()).toContain('오늘의 첫 성공');
    // 저장값은 지우지 않고 그대로 보존한다(화면에서만 쓰지 않음)
    expect(routine().gratitudeEntries).toEqual(['첫 번째 감사', '두 번째 감사', '세 번째 감사']);
    expect(routine().lastEveningCheckIn).toBe('2026-12-01');
  });
});

describe('내 데이터 초기화 — 계정 메뉴 안 2단계 확인', () => {
  const accountButton = () => container.querySelector('.app-account');
  const buttonByText = (label) => [...container.querySelectorAll('button')].find((b) => b.textContent.trim() === label);
  const resetEntry = () => [...container.querySelectorAll('button')].find((b) => b.textContent.includes('내 기록 초기화'));

  it('푸터에는 초기화 카드가 없고, 계정 메뉴에서 2단계 확인을 거쳐야 실행된다', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(2026, 11, 8, 14, 0, 0));
    try {
      localStorage.setItem('sp_user', JSON.stringify({ name: '진웅', email: 'a@b.c', points: 120, plan: 'free', isLoggedIn: true }));
      localStorage.setItem('sp_routine_data', JSON.stringify({ wakeTime: '06:30', checkInHistory: ['2026-12-07', '2026-12-08'], streak: 2, lastDailyCheckIn: '2026-12-08' }));
      localStorage.setItem('sp_goals_tree', JSON.stringify([{ id: 'y1', title: '연간 목표', children: [] }]));
      await renderApp('#routine');

      // (1) 일반 화면(푸터)에는 초기화 카드가 더 이상 없다 — 실수로 누를 일이 없다
      expect(container.querySelector('[aria-labelledby="data-reset-title"]')).toBeNull();
      expect([...container.querySelectorAll('footer button')].some((b) => b.textContent.includes('초기화'))).toBe(false);

      // (2) 상단 계정 메뉴 안에 있다
      expect(accountButton()).not.toBeNull();
      await act(async () => accountButton().click());
      const entry = resetEntry();
      expect(entry).toBeDefined();

      // (3) 1단계: 경고 화면 → 취소하면 아무것도 지워지지 않는다
      await act(async () => entry.click());
      expect(container.textContent).toContain('이 기기 기록을 초기화할까요?');
      await act(async () => buttonByText('취소').click());
      expect(JSON.parse(localStorage.getItem('sp_routine_data')).streak).toBe(2);

      // (4) 2단계: 확인 체크 전에는 실행 버튼이 잠겨 있다
      await act(async () => resetEntry().click());
      await act(async () => buttonByText('계속').click());
      expect(buttonByText('초기화').disabled).toBe(true);

      // (5) 체크 후 실행하면 이 기기의 기록이 모두 지워지고 첫 실행 상태가 된다
      const checkbox = container.querySelector('input[type="checkbox"]');
      await act(async () => checkbox.click());
      await act(async () => buttonByText('초기화').click());
      await act(async () => {});

      const user = JSON.parse(localStorage.getItem('sp_user'));
      const routine = JSON.parse(localStorage.getItem('sp_routine_data'));
      const goals = JSON.parse(localStorage.getItem('sp_goals_tree'));
      expect(user.points).toBe(0);
      expect(user.name).toBe('성공 러너');
      expect(routine.streak).toBe(0);
      expect(routine.checkInHistory).toEqual([]);
      expect(goals).toEqual([]);
      expect(panel().textContent).toContain('미라클모닝 인증');
      expect(container.querySelector('[data-testid="home-points"]').textContent).toContain('0');
    } finally {
      vi.useRealTimers();
    }
  });

  it('목표·달력 탭에서도, 앱을 다시 열어도 계정 메뉴(초기화 입구)에 닿을 수 있다', async () => {
    await renderApp('#goals');
    expect(accountButton()).not.toBeNull();
    expect(container.querySelector('[aria-labelledby="data-reset-title"]')).toBeNull();
    await act(async () => root.unmount());
    container.remove();
    await renderApp('#routine');
    expect(accountButton()).not.toBeNull();
  });
});
