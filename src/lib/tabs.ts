// 기능별 탭 정의 & URL 해시 ↔ 탭 매핑 (순수 함수)
//
// 1차 출시(Play 심사)에는 실제로 동작하는 두 탭(루틴·목표/달력)만 노출한다.
// 만보기·리워드·멤버십은 미구현 상태(센서 미연동·광고 미동작·결제 서버 없음)라
// `ENABLE_PHASE2_COMMERCE` 플래그로 함께 숨긴다 — 정의와 화면 코드는 그대로 두고 목록에서만 뺀다.
import { ENABLE_PHASE2_COMMERCE } from './featureFlags';

export const ALL_TABS = [
  { id: 'routine', label: '루틴', icon: '☀️' },
  { id: 'steps', label: '만보기', icon: '👟' },
  { id: 'goals', label: '목표·달력', icon: '🎯' },
  { id: 'rewards', label: '리워드', icon: '🎁' },
  { id: 'membership', label: '멤버십', icon: '💎' },
] as const;

export type TabId = (typeof ALL_TABS)[number]['id'];

/** 1차 출시에서 여는 탭 — 실제로 동작하는 핵심 기능만 */
export const PHASE1_TAB_IDS: readonly TabId[] = ['routine', 'goals'];

export const isTabEnabled = (id: TabId): boolean =>
  ENABLE_PHASE2_COMMERCE || PHASE1_TAB_IDS.includes(id);

/** 실제로 보여 줄 탭 목록 (플래그가 꺼져 있으면 2개) */
export const TABS = ALL_TABS.filter((tab) => isTabEnabled(tab.id));

export const DEFAULT_TAB: TabId = 'routine';

/** 예전 탭/해시 이름도 새 탭으로 연결(북마크 호환). 루틴은 미라클 모닝 하나로 단일화되어 #morning·#evening 모두 루틴 탭으로 온다. */
const ALIASES: Record<string, TabId> = {
  morning: 'routine',
  evening: 'routine',
  dashboard: 'goals',
  store: 'rewards',
  shop: 'rewards',
  pricing: 'membership',
  pedometer: 'steps',
};

export const isTabId = (v: string): v is TabId => ALL_TABS.some((t) => t.id === v);

/** '#routine', '#evening', 'store' 등을 탭 id 로. 모르는 값이거나 숨긴 탭이면 기본 탭. */
export function parseTabHash(hash: string | null | undefined): { tab: TabId } {
  const key = String(hash ?? '').replace(/^#\/?/, '').split(/[/?&]/)[0].toLowerCase();
  const resolved = isTabId(key) ? key : ALIASES[key];
  if (resolved && isTabEnabled(resolved)) return { tab: resolved };
  return { tab: DEFAULT_TAB };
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
