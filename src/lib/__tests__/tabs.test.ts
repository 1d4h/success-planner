import { describe, it, expect } from 'vitest';
import { TABS, parseTabHash, tabToHash, getNextTabByKey, defaultRoutineView, DEFAULT_TAB } from '../tabs';

describe('탭 정의·해시 매핑', () => {
  it('5개 탭', () => {
    expect(TABS.map((t) => t.id)).toEqual(['routine', 'steps', 'goals', 'rewards', 'membership']);
    expect(TABS.map((t) => t.label)).toEqual(['루틴', '만보기', '목표·기록', '리워드', '멤버십']);
  });

  it.each([
    ['#routine', 'routine'],
    ['#steps', 'steps'],
    ['#goals', 'goals'],
    ['#rewards', 'rewards'],
    ['#membership', 'membership'],
    ['#/rewards', 'rewards'],
    ['#REWARDS', 'rewards'],
    ['#store', 'rewards'],
    ['#pricing', 'membership'],
    ['#dashboard', 'goals'],
    ['', DEFAULT_TAB],
    ['#nope', DEFAULT_TAB],
    [null, DEFAULT_TAB],
  ])('%s → %s', (hash, tab) => {
    expect(parseTabHash(hash as string).tab).toBe(tab);
  });

  it('예전 #morning/#evening 은 루틴 탭의 해당 화면으로', () => {
    expect(parseTabHash('#evening')).toEqual({ tab: 'routine', routineView: 'evening' });
    expect(parseTabHash('#morning')).toEqual({ tab: 'routine', routineView: 'morning' });
    expect(tabToHash('steps')).toBe('#steps');
  });

  it('화살표·Home·End 키 이동(순환)', () => {
    expect(getNextTabByKey('routine', 'ArrowRight')).toBe('steps');
    expect(getNextTabByKey('membership', 'ArrowRight')).toBe('routine');
    expect(getNextTabByKey('routine', 'ArrowLeft')).toBe('membership');
    expect(getNextTabByKey('goals', 'Home')).toBe('routine');
    expect(getNextTabByKey('goals', 'End')).toBe('membership');
    expect(getNextTabByKey('goals', 'Enter')).toBeNull();
  });

  it('18시 이후 기본 루틴 화면은 이브닝', () => {
    expect(defaultRoutineView(7)).toBe('morning');
    expect(defaultRoutineView(18)).toBe('evening');
  });
});
