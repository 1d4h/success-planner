// 기능별 탭 정의 & URL 해시 ↔ 탭 매핑 (순수 함수)

export const TABS = [
  { id: 'routine', label: '루틴', icon: '☀️' },
  { id: 'steps', label: '만보기', icon: '👟' },
  { id: 'goals', label: '목표·기록', icon: '🎯' },
  { id: 'rewards', label: '리워드', icon: '🎁' },
  { id: 'membership', label: '멤버십', icon: '💎' },
] as const;

export type TabId = (typeof TABS)[number]['id'];
export type RoutineView = 'morning' | 'evening';

export const DEFAULT_TAB: TabId = 'routine';

/** 예전 탭/해시 이름도 새 탭으로 연결(북마크 호환) */
const ALIASES: Record<string, { tab: TabId; routineView?: RoutineView }> = {
  morning: { tab: 'routine', routineView: 'morning' },
  evening: { tab: 'routine', routineView: 'evening' },
  dashboard: { tab: 'goals' },
  store: { tab: 'rewards' },
  shop: { tab: 'rewards' },
  pricing: { tab: 'membership' },
  pedometer: { tab: 'steps' },
};

export const isTabId = (v: string): v is TabId => TABS.some((t) => t.id === v);

/** '#routine', '#evening', 'store' 등을 { tab, routineView } 로. 모르는 값이면 기본 탭. */
export function parseTabHash(hash: string | null | undefined): { tab: TabId; routineView?: RoutineView } {
  const key = String(hash ?? '').replace(/^#\/?/, '').split(/[/?&]/)[0].toLowerCase();
  if (isTabId(key)) return { tab: key };
  return ALIASES[key] ?? { tab: DEFAULT_TAB };
}

export const tabToHash = (tab: TabId): string => `#${tab}`;

/** 화살표·Home·End 키로 이동할 다음 탭 (순환). 해당 키가 아니면 null. */
export function getNextTabByKey(current: TabId, key: string): TabId | null {
  const i = TABS.findIndex((t) => t.id === current);
  const n = TABS.length;
  switch (key) {
    case 'ArrowRight':
    case 'ArrowDown':
      return TABS[(i + 1) % n].id;
    case 'ArrowLeft':
    case 'ArrowUp':
      return TABS[(i - 1 + n) % n].id;
    case 'Home':
      return TABS[0].id;
    case 'End':
      return TABS[n - 1].id;
    default:
      return null;
  }
}

/** 시간대에 맞는 기본 루틴 화면(18시 이후 이브닝) */
export const defaultRoutineView = (hour: number): RoutineView => (hour >= 18 ? 'evening' : 'morning');
