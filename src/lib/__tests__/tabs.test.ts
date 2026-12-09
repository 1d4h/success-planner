import { describe, it, expect, vi, afterEach } from 'vitest';
import { TABS, ALL_TABS, PHASE1_TAB_IDS, parseTabHash, tabToHash, getNextTabByKey, DEFAULT_TAB, isTabEnabled, isTabId } from '../tabs';
import { ENABLE_PHASE2_COMMERCE, isPhase2CommerceEnabled } from '../featureFlags';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('탭 정의·해시 매핑 (1차 출시 기본값)', () => {
  it('기본 빌드는 1차 출시 범위 — 루틴·목표/기록 2개만 노출', () => {
    expect(ENABLE_PHASE2_COMMERCE).toBe(false);
    expect(TABS.map((t) => t.id)).toEqual(['routine', 'goals']);
    expect(TABS.map((t) => t.label)).toEqual(['루틴', '목표·달력']);
    // 정의 자체는 5개 그대로 남아 있다(2차 오픈 시 목록에 다시 들어온다)
    expect(ALL_TABS.map((t) => t.id)).toEqual(['routine', 'steps', 'goals', 'rewards', 'membership']);
    expect(PHASE1_TAB_IDS).toEqual(['routine', 'goals']);
  });

  it('만보기·리워드·멤버십은 1차에서 꺼져 있다', () => {
    for (const id of ['steps', 'rewards', 'membership'] as const) {
      expect(isTabId(id)).toBe(true);
      expect(isTabEnabled(id)).toBe(false);
    }
    expect(isTabEnabled('routine')).toBe(true);
    expect(isTabEnabled('goals')).toBe(true);
  });

  it.each([
    ['#routine', 'routine'],
    ['#goals', 'goals'],
    ['#/goals', 'goals'],
    ['#GOALS', 'goals'],
    ['#dashboard', 'goals'],
    ['', DEFAULT_TAB],
    ['#nope', DEFAULT_TAB],
    [null, DEFAULT_TAB],
    // 숨긴 탭 해시는 기본 탭으로 (화면이 없는 탭을 열지 않는다)
    ['#steps', DEFAULT_TAB],
    ['#rewards', DEFAULT_TAB],
    ['#membership', DEFAULT_TAB],
    ['#store', DEFAULT_TAB],
    ['#pricing', DEFAULT_TAB],
    ['#pedometer', DEFAULT_TAB],
  ])('%s → %s', (hash, tab) => {
    expect(parseTabHash(hash as string).tab).toBe(tab);
  });

  it('예전 #morning/#evening 해시도 루틴 탭으로(북마크 호환, 하위 화면 없음)', () => {
    expect(parseTabHash('#evening')).toEqual({ tab: 'routine' });
    expect(parseTabHash('#morning')).toEqual({ tab: 'routine' });
    expect(tabToHash('goals')).toBe('#goals');
  });

  it('화살표·Home·End 키 이동(노출된 탭 안에서 순환)', () => {
    expect(getNextTabByKey('routine', 'ArrowRight')).toBe('goals');
    expect(getNextTabByKey('goals', 'ArrowRight')).toBe('routine');
    expect(getNextTabByKey('routine', 'ArrowLeft')).toBe('goals');
    expect(getNextTabByKey('goals', 'Home')).toBe('routine');
    expect(getNextTabByKey('routine', 'End')).toBe('goals');
    expect(getNextTabByKey('goals', 'Enter')).toBeNull();
  });
});

describe('2차 오픈 플래그 (VITE_ENABLE_PHASE2_COMMERCE=true)', () => {
  it('플래그를 켜면 5개 탭과 해시 매핑이 그대로 돌아온다', async () => {
    vi.stubEnv('VITE_ENABLE_PHASE2_COMMERCE', 'true');
    vi.resetModules();
    const flags = await import('../featureFlags');
    expect(flags.isPhase2CommerceEnabled()).toBe(true);
    const tabs = await import('../tabs');
    expect(flags.ENABLE_PHASE2_COMMERCE).toBe(true);
    expect(tabs.TABS.map((t) => t.id)).toEqual(['routine', 'steps', 'goals', 'rewards', 'membership']);
    expect(tabs.parseTabHash('#rewards').tab).toBe('rewards');
    expect(tabs.parseTabHash('#pricing').tab).toBe('membership');
    expect(tabs.getNextTabByKey('routine', 'ArrowRight')).toBe('steps');
    expect(tabs.getNextTabByKey('membership', 'ArrowRight')).toBe('routine');
  });

  it("'true' 가 아닌 값은 1차 범위로 본다(오타·빈 값에 안전)", () => {
    vi.stubEnv('VITE_ENABLE_PHASE2_COMMERCE', 'yes');
    expect(isPhase2CommerceEnabled()).toBe(false);
  });
});
