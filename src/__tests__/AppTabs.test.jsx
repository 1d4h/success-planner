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
    expect(text()).toContain('미라클모닝 인증');
    expect(text()).not.toContain('이브닝');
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
    // 루틴: 미라클 모닝(기상 인증) + 출석체크 + 초간단 미션 — 모닝/이브닝 전환 토글은 없다
    expect(container.querySelector('.app-subtabs')).toBeNull();
    expect(text()).toContain('미라클모닝 인증');
    expect(text()).toContain('데일리 초간단 미션');
    expect(text()).toMatch(/출석/);
    expect(text()).not.toContain('이브닝');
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

describe('출석체크 · 미라클모닝 분리 적립', () => {
  const findButton = (label) => [...panel().querySelectorAll('button')].find((b) => b.textContent.includes(label));
  const routine = () => JSON.parse(localStorage.getItem('sp_routine_data') || '{}');
  const points = () => JSON.parse(localStorage.getItem('sp_user') || '{}').points;

  it('루틴 탭은 미라클 모닝·출석체크·초간단 미션만 남기고 모닝루틴 카드는 뺐다', async () => {
    await renderApp('#routine');
    expect(text()).toContain('미라클모닝 인증');
    expect(text()).toContain('오늘의 출석체크');
    expect(text()).toContain('데일리 초간단 미션');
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
      const morningBtn = findButton('얼리버드 인증');
      const dailyBtn = findButton('출석 +5P');
      expect(morningBtn).toBeDefined();
      expect(dailyBtn).toBeDefined();
      expect(morningBtn.disabled).toBe(false);
      expect(dailyBtn.disabled).toBe(false);
      expect(text()).toContain('미라클모닝 인증');
      expect(text()).toContain('05:00~06:00 +10P');
    } finally {
      vi.useRealTimers();
    }
  });

  it('출석체크(+5P)와 미라클모닝(+10P)을 하루에 각각 따로 적립한다', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(2026, 10, 29, 5, 30, 0));
    try {
      await renderApp('#routine');
      const before = points();

      // 1) 오늘의 출석체크
      await act(async () => findButton('출석 +5P').click());
      expect(points()).toBe(before + 5);
      expect(routine().lastDailyCheckIn).toBe('2026-11-29');
      expect(routine().dailyCheckInTime).toBeTruthy();
      expect(routine().lastMorningCheckIn).toBeUndefined();

      // 출석체크만 완료되고 미라클모닝 인증은 그대로 열려 있다
      expect(findButton('출석 완료').disabled).toBe(true);
      const morningBtn = findButton('얼리버드 인증');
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
      expect(findButton('미라클모닝 인증 완료').disabled).toBe(true);
      await act(async () => findButton('출석 완료').click());
      await act(async () => findButton('미라클모닝 인증 완료').click());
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
      expect(text()).toContain('05:00~08:00에 인증할 수 있어요');

      const before = points();
      const dailyBtn = findButton('출석 +5P');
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

describe('멤버십 요금제 문구', () => {
  it('현재 구조(배너 광고 없음 · 보상형 광고 중심)에 맞는 문구만 보여준다', async () => {
    await renderApp('#membership');
    const body = panel().textContent;
    expect(body).toContain('Starter (무료)');
    expect(body).toContain('Pro (프로)');
    expect(body).toContain('Master (마스터)');

    // 배너 광고를 전제로 한 옛 문구는 남아 있지 않다.
    expect(body).not.toContain('배너 광고 숨김');
    expect(body).not.toContain('기본 광고 노출');
    expect(body).not.toContain('하단 및 사이드바');
    expect(body).not.toContain('광고 50%');
    expect(body).not.toContain('Ad-Free');
    expect(body).not.toMatch(/광고\s*100%/);

    // 광고 모델은 '원할 때 시청하는 보상형 광고'로 안내한다.
    expect(body).toContain('보상형 광고');
  });
});

describe('스폰서 광고 배너 제거', () => {
  it('어느 탭에서도 가짜 스폰서 광고 배너가 보이지 않는다', async () => {
    await renderApp('#routine');
    expect(container.textContent).not.toContain('스폰서 광고');
    expect(container.textContent).not.toContain('SPONSORED AD');
    expect(container.textContent).not.toContain('하루 10분 영어 습관');
    expect(container.textContent).not.toContain('커피 무료 쿠폰');
    expect(container.textContent).not.toContain('Remove all ads');

    for (const label of ['만보기', '목표·기록', '리워드', '멤버십']) {
      await act(async () => tab(label).click());
      expect(container.textContent).not.toContain('스폰서');
      expect(container.textContent).not.toContain('SPONSORED');
    }
  });

  it('보상형 광고 시청(+P) 모듈은 그대로 남아 있다', async () => {
    await renderApp('#rewards');
    expect(text()).toContain('오늘의 광고 미션');
    await act(async () => tab('만보기').click());
    expect(text()).toContain('광고 보고 2배로 받기');
  });
});

describe('초간단 미션 — 인증 + 광고 시청 후에만 리워드', () => {
  const missionRow = (label) => [...panel().querySelectorAll('li')].find((li) => li.textContent.includes(label));
  const missionButton = (label) => [...(missionRow(label)?.querySelectorAll('button') ?? [])];
  const points = () => JSON.parse(localStorage.getItem('sp_user') || '{}').points;
  const resultModal = () => container.querySelector('[role="dialog"]');

  it('미션마다 버튼이 하나뿐이고 "인증·광고 보고 +15P" 로 안내한다', async () => {
    await renderApp('#routine');
    const water = missionButton('물 한 잔 마시기');
    expect(water).toHaveLength(1);
    expect(water[0].textContent).toContain('인증·광고 보고 +15P');
    expect(text()).not.toContain('했어요 +5P');
    expect(missionButton('3분 스트레칭')).toHaveLength(1);
  });

  it('광고를 끝까지 보고 보상을 받아야만 +15P 적립', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      await renderApp('#routine');
      const before = points();
      await act(async () => missionButton('물 한 잔 마시기')[0].click());

      // 광고 모달이 열리고, 아직 적립 전
      expect(container.textContent).toContain('보상형 광고 시청');
      expect(points()).toBe(before);

      await act(async () => { vi.advanceTimersByTime(5200); });
      const claimBtn = [...container.querySelectorAll('button')].find((b) => b.textContent.includes('보상 받기'));
      expect(claimBtn).toBeTruthy();
      expect(claimBtn.disabled).toBe(false);
      await act(async () => claimBtn.click());
      await act(async () => {});

      expect(points()).toBe(before + 15);
      expect(text()).toContain('완료 +15P');
    } finally {
      vi.useRealTimers();
    }
  });

  it('광고를 닫으면 포인트가 지급되지 않고 미션은 다시 도전할 수 있다', async () => {
    await renderApp('#routine');
    const before = points();
    await act(async () => missionButton('3분 스트레칭')[0].click());
    const cancel = [...resultModal().querySelectorAll('button')].find((b) => b.textContent.includes('닫기'));
    await act(async () => cancel.click());
    await act(async () => {});

    expect(points()).toBe(before);
    expect(container.textContent).toContain('광고를 끝까지 시청하지 않아 보상이 지급되지 않았어요.');
    await act(async () => {
      [...container.querySelectorAll('button')].find((b) => b.textContent.trim() === '확인')?.click();
    });
    expect(missionButton('3분 스트레칭')[0].textContent).toContain('인증·광고 보고 +15P');
  });
});
describe('출석체크는 루틴 탭 한 곳에만 (목표·기록 탭 중복 제거)', () => {
  const findButton = (label) => [...panel().querySelectorAll('button')].find((b) => b.textContent.includes(label));
  const routine = () => JSON.parse(localStorage.getItem('sp_routine_data') || '{}');
  const points = () => JSON.parse(localStorage.getItem('sp_user') || '{}').points;

  it('목표·기록 탭에는 출석체크 버튼·포인트 적립 카드가 없다', async () => {
    await renderApp('#goals');
    // 목표·기록 탭은 목표 트리·달력·기록에 집중한다
    expect(container.querySelector('#goal-tree-title')).not.toBeNull();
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

      await act(async () => findButton('출석 +5P').click());
      expect(points()).toBe(before + 5);
      expect(routine().lastDailyCheckIn).toBe('2026-12-01');
      expect(routine().checkInHistory).toEqual(['2026-12-01']);
      expect(routine().streak).toBe(1);

      // 목표·기록 탭에는 같은 날 또 적립할 수단이 없고, 기록만 이어진다
      await act(async () => tab('목표·기록').click());
      expect(text()).toContain('1 일 연속 목표 달성 중!');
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
  const points = () => JSON.parse(localStorage.getItem('sp_user') || '{}').points;

  it('루틴 탭에 모닝/이브닝 전환 토글이 없고 미라클 모닝·출석체크만 남는다', async () => {
    await renderApp('#routine');
    expect(container.querySelector('.app-subtabs')).toBeNull();
    const subtabs = [...panel().querySelectorAll('button')].filter((b) => b.className.includes('app-subtab'));
    expect(subtabs).toHaveLength(0);
    for (const label of ['☀️ 모닝', '🌙 이브닝', '🌙 이브닝 루틴']) {
      expect(findButton(label)).toBeUndefined();
    }
    expect(text()).toContain('미라클모닝 인증');
    expect(text()).toContain('오늘의 출석체크');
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
      expect(text()).toContain('05:00~08:00에 인증할 수 있어요');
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
    expect(text()).toContain('오늘의 출석체크');
    // 저장값은 지우지 않고 그대로 보존한다(화면에서만 쓰지 않음)
    expect(routine().gratitudeEntries).toEqual(['첫 번째 감사', '두 번째 감사', '세 번째 감사']);
    expect(routine().lastEveningCheckIn).toBe('2026-12-01');
  });

  it('출석체크만 해도 행운 상자가 열린다(이브닝 체크인 조건 제거)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(2026, 11, 1, 14, 0, 0));
    try {
      await renderApp('#routine');
      await act(async () => findButton('출석 +5P').click());
      expect(points()).toBeGreaterThan(0);
      await act(async () => tab('리워드').click());
      expect(text()).toContain('오늘의 행운 상자');
      // NOT_CHECKED_IN 안내가 아니라 무료 상자를 열 수 있는 상태
      expect(text()).not.toContain('미라클 모닝 인증 또는 오늘의 출석체크를 완료하면');
      expect(findButton('무료로 열기')?.disabled ?? false).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});
