/**
 * 기기(localStorage) 기록 ↔ 계정(Supabase) 기록 병합 규칙 — 순수 함수만 둔다.
 *
 * 왜 병합이 필요한가
 *  - 이 앱은 원래 기기에만 기록을 저장했다. 로그인을 나중에 붙이면
 *    "로그인 전에 이 기기에서 쌓은 기록"과 "다른 기기에서 계정으로 쌓은 기록"이 만난다.
 *  - 사용자에게 약속한 것은 **기기 변경 시에도 기록·포인트 유지**다.
 *    그래서 체크인 기록은 합집합으로, 포인트는 큰 값을, 목표는 계정 기록을 우선한다.
 *    (포인트를 더하면 로그인/로그아웃을 반복할 때마다 부풀 수 있어 합산하지 않는다.)
 *
 * 저장 형태(서버 state jsonb)
 *  { v: 1, savedAt, name, lang, pushEnabled, routine, goals, adMissions, weekly, ledger, stepLog, invite }
 */

import { getCheckInHistory, computeCurrentStreak } from './habitHistory';

export const REMOTE_STATE_VERSION = 1;

export interface LocalBundle {
  name: string;
  email?: string;
  lang: string;
  pushEnabled: boolean;
  routineData: any;
  goalsTree: any[];
  adState: any;
  weeklyState: any;
  ledger: any;
  stepLog: any;
  invite: any;
  points: number;
}

export interface RemoteBundle {
  v?: number;
  savedAt?: string;
  name?: string;
  email?: string;
  lang?: string;
  pushEnabled?: boolean;
  routine?: any;
  goals?: any[];
  adMissions?: any;
  weekly?: any;
  ledger?: any;
  stepLog?: any;
  invite?: any;
  /** 서버 행의 points 컬럼(선택) */
  points?: number;
}

export interface MergeResult {
  state: RemoteBundle;
  points: number;
  /** 서버 기록에 없던, 이 기기에서 새로 더해진 체크인 일수 */
  addedCheckIns: number;
  /** 계정 기록에 목표가 없어 이 기기 목표를 올린 경우 */
  migratedGoals: boolean;
  /** 서버에 사본이 없어 이 기기 기록 전체를 올린 경우 */
  migrated: boolean;
}

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

const isDay = (v: unknown): v is string => typeof v === 'string' && DAY_RE.test(v);
const isText = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '';
const isFilled = (v: unknown): boolean => {
  if (v === null || v === undefined) return false;
  if (typeof v === 'string') return v.trim() !== '';
  if (Array.isArray(v)) return v.length > 0;
  if (typeof v === 'object') return Object.keys(v as object).length > 0;
  if (typeof v === 'number') return true;
  return Boolean(v);
};

/**
 * 로컬 상태를 병합 입력(LocalBundle)으로 만든다.
 *
 * 왜 따로 두나
 *  - 예전에는 호출부가 `buildRemoteBundle()` 결과(=서버 키 `routine`/`goals`/`adMissions`)를
 *    `mergeBundles()` 에 그대로 넣었다. 키가 달라 병합이 `undefined` 를 읽어
 *    게스트 기록·포인트가 회원가입 순간 사라졌다(2026-12-10 리뷰 #1).
 *  - 이제 로컬→병합 입력 변환은 이 함수 하나만 쓰고, `mergeBundles` 는
 *    모양이 다른 객체가 들어와도 스스로 되돌려 읽는다(아래 `asLocalBundle`).
 */
export function localSnapshot(
  state: {
    user?: { name?: string; points?: number };
    email?: string;
    lang?: string;
    pushEnabled?: boolean;
    routineData?: any;
    goalsTree?: any[];
    adState?: any;
    weeklyState?: any;
    ledger?: any;
    stepLog?: any;
    invite?: any;
  } | null | undefined,
  email: string = '',
): LocalBundle {
  const s = state || {};
  return {
    name: s.user?.name || '',
    email: email || s.email || '',
    lang: s.lang || 'ko',
    pushEnabled: Boolean(s.pushEnabled),
    routineData: s.routineData || {},
    goalsTree: Array.isArray(s.goalsTree) ? s.goalsTree : [],
    adState: s.adState || {},
    weeklyState: s.weeklyState || {},
    ledger: s.ledger || {},
    stepLog: s.stepLog || {},
    invite: s.invite || {},
    points: Math.max(0, Number(s.user?.points) || 0),
  };
}

/**
 * 병합 첫 인자의 모양을 LocalBundle 로 맞춘다.
 * 서버 형태(`routine`/`goals`/`adMissions`)가 들어와도 기록을 잃지 않게 키를 옮긴다.
 */
function asLocalBundle(value: LocalBundle | RemoteBundle | null | undefined): LocalBundle {
  const v = (value || {}) as any;
  if ('routineData' in v || 'goalsTree' in v || 'adState' in v) return v as LocalBundle;
  if (!('routine' in v) && !('goals' in v) && !('adMissions' in v)) return v as LocalBundle;
  return {
    name: typeof v.name === 'string' ? v.name : '',
    email: typeof v.email === 'string' ? v.email : '',
    lang: typeof v.lang === 'string' ? v.lang : 'ko',
    pushEnabled: Boolean(v.pushEnabled),
    routineData: v.routine || {},
    goalsTree: Array.isArray(v.goals) ? v.goals : [],
    adState: v.adMissions || {},
    weeklyState: v.weekly || {},
    ledger: v.ledger || {},
    stepLog: v.stepLog || {},
    invite: v.invite || {},
    points: Math.max(0, Number(v.points) || 0),
  };
}

/** 이 기기의 현재 상태를 서버 저장 형태로 만든다. */
export function buildRemoteBundle(localInput: LocalBundle, now: number = Date.now()): RemoteBundle {
  const local = asLocalBundle(localInput);
  return {
    v: REMOTE_STATE_VERSION,
    savedAt: new Date(now).toISOString(),
    name: local.name || '',
    email: local.email || '',
    lang: local.lang || 'ko',
    pushEnabled: Boolean(local.pushEnabled),
    routine: local.routineData || {},
    goals: Array.isArray(local.goalsTree) ? local.goalsTree : [],
    adMissions: local.adState || {},
    weekly: local.weeklyState || {},
    ledger: local.ledger || {},
    stepLog: local.stepLog || {},
    invite: local.invite || {},
  };
}

/** 서버 사본이 사실상 비어 있는지(첫 로그인 · 이관 대상) */
export function remoteBundleIsEmpty(remote: RemoteBundle | null | undefined): boolean {
  if (!remote || typeof remote !== 'object') return true;
  const routine = remote.routine;
  const hasRoutine = Boolean(routine && typeof routine === 'object' && Object.keys(routine).length > 0);
  const hasGoals = Array.isArray(remote.goals) && remote.goals.length > 0;
  return !hasRoutine && !hasGoals && !remote.savedAt;
}

/**
 * 기기 기록과 계정 기록을 합친다.
 * @param todayKey 연속 일수 재계산 기준일(YYYY-MM-DD). 없으면 연속 일수는 두 값 중 큰 값을 쓴다.
 */
export function mergeBundles(
  localInput: LocalBundle | RemoteBundle,
  remote: RemoteBundle | null | undefined,
  options: { todayKey?: string; now?: number; pointsBase?: number | null } = {},
): MergeResult {
  const now = options.now ?? Date.now();
  const local = asLocalBundle(localInput);
  const localBundle = buildRemoteBundle(local, now);
  if (remoteBundleIsEmpty(remote)) {
    return { state: localBundle, points: Math.max(0, local.points || 0), addedCheckIns: 0, migratedGoals: false, migrated: true };
  }
  const server = remote as RemoteBundle;

  const lr = (local.routineData || {}) as any;
  const rr = (server.routine || {}) as any;

  const localHistory = getCheckInHistory(lr);
  const remoteHistory = getCheckInHistory(rr);
  const history = [...new Set([...remoteHistory, ...localHistory])].sort();
  const addedCheckIns = history.length - new Set(remoteHistory).size;

  // 기기 값이 채워져 있으면 기기 값, 비어 있으면 계정 값 — 오늘 입력한 내용은 방금 쓴 쪽(기기)이 최신이다.
  const routine: any = { ...rr };
  Object.keys(lr).forEach((key) => {
    if (isFilled(lr[key])) routine[key] = lr[key];
  });

  // 체크인 관련 값은 '더 늦은 날짜'를 쓴다(두 기기 중 최근에 체크인한 쪽).
  const localDay = isDay(lr.lastCompletedDate) ? lr.lastCompletedDate : '';
  const remoteDay = isDay(rr.lastCompletedDate) ? rr.lastCompletedDate : '';
  const latestDay = localDay > remoteDay ? localDay : remoteDay;
  if (latestDay) routine.lastCompletedDate = latestDay;
  else if (!latestDay && (lr.lastCompletedDate === null || rr.lastCompletedDate === null)) routine.lastCompletedDate = null;

  ['lastDailyCheckIn', 'dailyCheckInTime', 'lastMorningCheckIn', 'morningCheckInTime'].forEach((key) => {
    const ld = isDay(lr[key]) ? lr[key] : '';
    const rd = isDay(rr[key]) ? rr[key] : '';
    if (rd && rd > ld) routine[key] = rr[key];
    else if (ld) routine[key] = lr[key];
  });

  routine.checkInHistory = history;
  if (options.todayKey && isDay(options.todayKey)) {
    routine.streak = computeCurrentStreak(history, options.todayKey);
  } else {
    routine.streak = Math.max(Number(lr.streak) || 0, Number(rr.streak) || 0);
  }

  // 목표는 계정 기록 우선 — 기기 변경 후에도 계정에서 만들던 목표가 유지된다.
  const serverGoals = Array.isArray(server.goals) ? server.goals : [];
  const localGoals = Array.isArray(local.goalsTree) ? local.goalsTree : [];
  const goals = serverGoals.length > 0 ? serverGoals : localGoals;
  const migratedGoals = serverGoals.length === 0 && localGoals.length > 0;

  const pickObject = (mine: any, theirs: any) => (isFilled(theirs) ? theirs : mine ?? {});

  const state: RemoteBundle = {
    v: REMOTE_STATE_VERSION,
    savedAt: new Date(now).toISOString(),
    name: isText(server.name) ? server.name : local.name || '',
    email: isText(server.email) ? server.email : local.email || '',
    lang: isText(server.lang) ? server.lang : local.lang || 'ko',
    pushEnabled: typeof server.pushEnabled === 'boolean' ? server.pushEnabled : Boolean(local.pushEnabled),
    routine,
    goals,
    adMissions: pickObject(localBundle.adMissions, server.adMissions),
    weekly: pickObject(localBundle.weekly, server.weekly),
    ledger: pickObject(localBundle.ledger, server.ledger),
    stepLog: pickObject(localBundle.stepLog, server.stepLog),
    invite: pickObject(localBundle.invite, server.invite),
  };

  // 포인트: 이 기기가 이 계정 기록을 마지막으로 올린 값(pointsBase)이 있으면 기기 값이 최신이다.
  //  - 큰 값(Math.max)만 쓰면 다른 기기에서 쓴 포인트가 되살아나 잔액이 부풀었다(2026-12-10 리뷰 #7).
  //  - 처음 이 계정에 올리는 기기(게스트 이관·새 기기)는 값이 없으므로 둘 중 큰 값을 쓴다.
  const localPoints = Math.max(0, Number(local.points) || 0);
  const serverPoints = Math.max(0, Number(server.points) || 0);
  const hasBase = options.pointsBase !== null && options.pointsBase !== undefined;
  const points = hasBase ? localPoints : Math.max(localPoints, serverPoints);

  return {
    state,
    points,
    addedCheckIns,
    migratedGoals,
    migrated: false,
  };
}

/** 병합 결과에서 화면이 바로 쓰는 조각들만 꺼낸다(정규화는 호출부에서). */
export function piecesFromRemote(state: RemoteBundle | null | undefined) {
  const s = state || {};
  return {
    routineData: s.routine || null,
    goalsTree: Array.isArray(s.goals) ? s.goals : null,
    adState: s.adMissions || null,
    weeklyState: s.weekly || null,
    ledger: s.ledger || null,
    stepLog: s.stepLog || null,
    invite: s.invite || null,
    lang: s.lang || null,
    pushEnabled: typeof s.pushEnabled === 'boolean' ? s.pushEnabled : null,
    name: s.name || null,
  };
}
