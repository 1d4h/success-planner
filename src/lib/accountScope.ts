/**
 * 이 기기의 기록이 "누구의 것인지" 구분한다 — 같은 기기에서 계정을 바꿔 쓸 때
 * 이전 계정의 기록·포인트가 새 계정에 섞이지 않게 하기 위한 장치다(2026-12-10 리뷰 #7).
 *
 * 키 두 개만 쓴다.
 *  - `sp_sync_meta`   : 이 기기의 기록 주인(ownerId, 게스트면 null)과 마지막으로 계정에 올린 포인트.
 *                       포인트 병합에서 "이 기기 값이 최신"임을 판단하는 근거로도 쓴다.
 *  - `sp_prev_account`: 계정을 바꿔 로그인할 때 이전 계정의 기기 기록을 계정별로 보관한다(최근 3개).
 *                       그 계정으로 다시 로그인하면 되살려 병합한다(기록을 지우지 않는다).
 *
 * 로그인 세션(`sp_auth_session`)과 사용자 기록(`sp_routine_data` 등)은 건드리지 않는다.
 */
import type { LocalBundle } from './syncState';

export const SYNC_META_KEY = 'sp_sync_meta';
export const PREV_ACCOUNT_KEY = 'sp_prev_account';
const MAX_STASHED_ACCOUNTS = 3;

export interface SyncMeta {
  /** 이 기기 기록의 주인 계정 id. 게스트·첫 실행이면 null */
  ownerId: string | null;
  /** 이 기기 기록을 이 계정에 마지막으로 올렸을 때의 포인트(없으면 null) */
  points: number | null;
}

export type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function storeOrNull(storage?: StorageLike | null): StorageLike | null {
  if (storage) return storage;
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function readSyncMeta(storage?: StorageLike | null): SyncMeta {
  const store = storeOrNull(storage);
  if (!store) return { ownerId: null, points: null };
  try {
    const raw = store.getItem(SYNC_META_KEY);
    if (!raw) return { ownerId: null, points: null };
    const parsed = JSON.parse(raw);
    const ownerId = typeof parsed?.ownerId === 'string' && parsed.ownerId ? parsed.ownerId : null;
    const points = parsed?.points === null || parsed?.points === undefined ? null : Number(parsed.points);
    return { ownerId, points: Number.isFinite(points) ? (points as number) : null };
  } catch {
    return { ownerId: null, points: null };
  }
}

export function writeSyncMeta(meta: SyncMeta, storage?: StorageLike | null): void {
  const store = storeOrNull(storage);
  if (!store) return;
  try {
    store.setItem(SYNC_META_KEY, JSON.stringify({ ownerId: meta.ownerId || null, points: meta.points ?? null }));
  } catch {
    /* 저장 실패는 로그인·동기화를 막지 않는다 */
  }
}

export function clearSyncMeta(storage?: StorageLike | null): void {
  const store = storeOrNull(storage);
  try {
    store?.removeItem(SYNC_META_KEY);
  } catch {
    /* 무시 */
  }
}

export type LocalScope = 'guest' | 'same' | 'other';

/**
 * 이 기기의 기록을 지금 로그인한 계정과 합쳐도 되는지 판단한다.
 *  - guest : 아직 계정에 올린 적 없는 기록(첫 로그인·회원가입) → 그대로 이관한다.
 *  - same  : 같은 계정의 기록 → 평소처럼 병합한다.
 *  - other : 다른 계정의 기록 → 섞지 않고 보관한 뒤 새 계정 기록으로 바꾼다.
 */
export function resolveLocalScope(ownerId: string | null | undefined, userId: string): LocalScope {
  if (!ownerId) return 'guest';
  if (!userId) return 'other';
  return ownerId === userId ? 'same' : 'other';
}

export interface AccountStash {
  savedAt: string;
  state: LocalBundle;
}

type StashMap = Record<string, AccountStash>;

function readStashMap(storage?: StorageLike | null): StashMap {
  const store = storeOrNull(storage);
  if (!store) return {};
  try {
    const raw = store.getItem(PREV_ACCOUNT_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const map: StashMap = {};
    Object.keys(parsed).forEach((key) => {
      const entry = parsed[key];
      if (entry && entry.state && typeof entry.state === 'object') {
        map[key] = { savedAt: String(entry.savedAt || ''), state: entry.state as LocalBundle };
      }
    });
    return map;
  } catch {
    return {};
  }
}

/** 이 기기에 보관해 둔 그 계정의 기록(없으면 null) */
export function readAccountStash(userId: string | null | undefined, storage?: StorageLike | null): AccountStash | null {
  if (!userId) return null;
  return readStashMap(storage)[userId] || null;
}

export function writeAccountStash(userId: string, state: LocalBundle, storage?: StorageLike | null, now: number = Date.now()): void {
  const store = storeOrNull(storage);
  if (!store || !userId) return;
  try {
    const map = readStashMap(storage);
    map[userId] = { savedAt: new Date(now).toISOString(), state };
    const keep = Object.keys(map)
      .sort((a, b) => String(map[b].savedAt).localeCompare(String(map[a].savedAt)))
      .slice(0, MAX_STASHED_ACCOUNTS);
    const trimmed: StashMap = {};
    keep.forEach((key) => { trimmed[key] = map[key]; });
    store.setItem(PREV_ACCOUNT_KEY, JSON.stringify(trimmed));
  } catch {
    /* 보관 실패해도 새 계정 로그인은 진행한다 */
  }
}

export function removeAccountStash(userId: string, storage?: StorageLike | null): void {
  const store = storeOrNull(storage);
  if (!store || !userId) return;
  try {
    const map = readStashMap(storage);
    if (!map[userId]) return;
    delete map[userId];
    if (Object.keys(map).length === 0) store.removeItem(PREV_ACCOUNT_KEY);
    else store.setItem(PREV_ACCOUNT_KEY, JSON.stringify(map));
  } catch {
    /* 무시 */
  }
}

export function clearAccountStash(storage?: StorageLike | null): void {
  const store = storeOrNull(storage);
  try {
    store?.removeItem(PREV_ACCOUNT_KEY);
  } catch {
    /* 무시 */
  }
}

/**
 * 로그인한 계정에 쓸 기기 기록을 고른다.
 *  - 다른 계정의 기록(other)은 그 계정에 보관하고, 이 계정에 보관해 둔 기록이 있으면 그것으로 시작한다.
 *    없으면 빈 상태에서 서버 기록을 받는다.
 *  - guest·same 이면 이 기기 기록을 그대로 쓴다. 단, 이 계정의 보관 기록이 있으면(계정을 되돌아온 경우) 그것을 쓴다.
 */
export function pickLocalSnapshot(params: {
  scope: LocalScope;
  ownerId: string | null;
  current: LocalBundle;
  userId: string;
  storage?: StorageLike | null;
  now?: number;
}): { snapshot: LocalBundle; inheritedStash: boolean; stashedPrevious: boolean } {
  const { scope, ownerId, current, userId } = params;
  const stash = readAccountStash(userId, params.storage);
  if (scope === 'other') {
    if (ownerId) writeAccountStash(ownerId, current, params.storage, params.now);
    return {
      snapshot: stash ? stash.state : emptySnapshot(),
      inheritedStash: Boolean(stash),
      stashedPrevious: Boolean(ownerId),
    };
  }
  if (scope === 'guest' && stash) {
    return { snapshot: stash.state, inheritedStash: true, stashedPrevious: false };
  }
  return { snapshot: current, inheritedStash: false, stashedPrevious: false };
}

export function emptySnapshot(): LocalBundle {
  return {
    name: '',
    email: '',
    lang: 'ko',
    pushEnabled: false,
    routineData: {},
    goalsTree: [],
    adState: {},
    weeklyState: {},
    ledger: {},
    stepLog: {},
    invite: {},
    points: 0,
  };
}
