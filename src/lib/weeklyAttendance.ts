// 주간 출석(월~일) · 7일 완주 보너스 규칙 (순수 함수 — UI·저장소와 분리해 테스트 가능).
//
// · 요일별 출석 스탬프는 따로 적립하지 않는다. 이미 있는 「오늘의 출석체크(+5P)」 기록
//   (sp_routine_data.checkInHistory)을 그대로 읽어서 칠한다 — 출석체크 적립은 앱 전체에서
//   한 곳(루틴 탭)뿐이라는 기존 원칙을 지키기 위해서다.
// · 7일을 모두 채우면 8번째 「보너스」 칸이 열리고, 그 칸은 보상형 광고를 끝까지 본 경우에만
//   보너스 포인트를 준다(광고 시청 완료 + 서버 검증). 광고를 닫거나 실패하면 지급하지 않는다.
// · 완주한 주의 보너스는 그 다음 주까지 미수령이면 계속 받을 수 있다(월요일 0시에 사라지지 않게).
//
// ⚠️ localStorage 는 사용자가 수정할 수 있으므로 금전 가치가 있는 보상의 최종 근거로는 쓰지 않는다.
//    실서비스 지급 판정은 서버(AdMob SSV 검증, src/lib/rewardServer.ts)가 맡는다.

import { addDays, parseDateKey } from './habitHistory';
import type { RewardVerification } from './adMissions';

/** 7일 완주 보너스 (주 1회, 보상형 광고 시청 완료 시) */
export const WEEKLY_BONUS_POINTS = 100;
/** 월요일부터 일요일까지 */
export const WEEKDAY_LABELS = ['월', '화', '수', '목', '금', '토', '일'] as const;
/** 보관할 지난 주 수 (기록이 무한정 쌓이지 않게) */
export const KEEP_WEEKS = 12;

export interface WeeklyBonusClaim {
  transactionId: string;
  at: number;
  points: number;
}

export interface WeeklyBonusState {
  /** key: 주 시작일(월요일) 'YYYY-MM-DD' */
  claims: Record<string, WeeklyBonusClaim>;
}

export const createEmptyWeeklyState = (): WeeklyBonusState => ({ claims: {} });

export function normalizeWeeklyState(raw: unknown): WeeklyBonusState {
  if (!raw || typeof raw !== 'object') return createEmptyWeeklyState();
  const claims = (raw as Partial<WeeklyBonusState>).claims;
  if (!claims || typeof claims !== 'object') return createEmptyWeeklyState();
  const clean: Record<string, WeeklyBonusClaim> = {};
  for (const [weekStart, claim] of Object.entries(claims)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(weekStart) || !claim || typeof claim !== 'object') continue;
    const c = claim as Partial<WeeklyBonusClaim>;
    if (typeof c.transactionId !== 'string' || !Number.isFinite(c.at)) continue;
    clean[weekStart] = {
      transactionId: c.transactionId,
      at: Number(c.at),
      points: Number.isFinite(c.points) ? Number(c.points) : WEEKLY_BONUS_POINTS,
    };
  }
  return { claims: clean };
}

/** 그 날짜가 속한 주의 월요일 키. (일요일은 6일 전 월요일이 같은 주다) */
export function getWeekStartKey(dayKey: string): string {
  const offset = (parseDateKey(dayKey).getDay() + 6) % 7; // 월=0 … 일=6
  return addDays(dayKey, -offset);
}

export interface WeekDay {
  key: string;
  weekday: string;
  dayNumber: number;
  checked: boolean;
  isToday: boolean;
  isFuture: boolean;
}

export interface WeekBoard {
  weekStart: string;
  weekEnd: string;
  /** 화면에 보여 주는 주가 이번 주인지, 지난 주(미수령 보너스가 남은 주)인지 */
  label: '이번 주' | '지난주';
  days: WeekDay[];
  checkedCount: number;
  complete: boolean;
  /** 8번째 보너스 칸이 열렸는지 (완주 && 이 주 보너스 미수령) */
  bonusOpen: boolean;
  bonusClaimed: boolean;
  /** 광고 보상을 받을 수 있는 주 시작일. 받을 게 없으면 null */
  claimableWeek: string | null;
}

/**
 * 주간 출석판.
 * 이번 주를 우선 보여 주고, 지난 주가 7일 완주인데 보너스를 아직 안 받았으면 지난 주를 보여 준다
 * (8번째 칸이 열린 채로 남아 있게).
 */
export function getWeekBoard(
  history: readonly string[],
  todayKey: string,
  state: WeeklyBonusState = createEmptyWeeklyState()
): WeekBoard {
  const set = new Set(history);
  const current = getWeekStartKey(todayKey);
  const previous = addDays(current, -7);
  const isComplete = (weekStart: string) => WEEKDAY_LABELS.every((_, i) => set.has(addDays(weekStart, i)));
  const isClaimed = (weekStart: string) => !!state.claims[weekStart];

  const showPrevious = isComplete(previous) && !isClaimed(previous);
  const weekStart = showPrevious ? previous : current;

  const days: WeekDay[] = WEEKDAY_LABELS.map((weekday, i) => {
    const key = addDays(weekStart, i);
    return {
      key,
      weekday,
      dayNumber: parseDateKey(key).getDate(),
      checked: set.has(key),
      isToday: key === todayKey,
      isFuture: key > todayKey,
    };
  });
  const checkedCount = days.filter((d) => d.checked).length;
  const complete = checkedCount === WEEKDAY_LABELS.length;
  const claimed = isClaimed(weekStart);

  return {
    weekStart,
    weekEnd: addDays(weekStart, WEEKDAY_LABELS.length - 1),
    label: weekStart === current ? '이번 주' : '지난주',
    days,
    checkedCount,
    complete,
    bonusOpen: complete && !claimed,
    bonusClaimed: claimed,
    claimableWeek: complete && !claimed ? weekStart : null,
  };
}

export type WeeklyDeny = 'NOT_COMPLETE' | 'ALREADY_CLAIMED' | 'INVALID_TRANSACTION' | 'DUPLICATE_TRANSACTION' | 'NOT_VERIFIED';

export const WEEKLY_DENY_MESSAGES: Record<WeeklyDeny, string> = {
  NOT_COMPLETE: `이번 주 7일을 모두 출석해야 보너스 칸이 열려요. (${WEEKLY_BONUS_POINTS}P)`,
  ALREADY_CLAIMED: '이 주의 7일 완주 보너스는 이미 받았어요. 다음 주에 다시 만나요!',
  INVALID_TRANSACTION: '광고 거래 정보가 올바르지 않아 보너스를 지급하지 않았어요.',
  DUPLICATE_TRANSACTION: '이미 처리된 광고 보상입니다. 중복 지급은 되지 않아요.',
  NOT_VERIFIED: '보상 검증에 실패해 보너스를 지급하지 않았어요.',
};

const TX_RE = /^[A-Za-z0-9_-]{8,128}$/;

export type WeeklyClaimResult =
  | { ok: true; state: WeeklyBonusState; points: number }
  | { ok: false; state: WeeklyBonusState; points: 0; reason: WeeklyDeny };

export interface WeeklyClaimInput {
  weekStart: string;
  complete: boolean;
  now: number;
  transactionId: string;
  verification: RewardVerification;
}

/** 7일 완주 보너스 적립 — 완주·미수령·검증 통과일 때만 지급(멱등키로 중복 방지). */
export function claimWeeklyBonus(state: WeeklyBonusState, input: WeeklyClaimInput): WeeklyClaimResult {
  const deny = (reason: WeeklyDeny): WeeklyClaimResult => ({ ok: false, state, points: 0, reason });
  if (!input.complete) return deny('NOT_COMPLETE');
  if (state.claims[input.weekStart]) return deny('ALREADY_CLAIMED');
  if (typeof input.transactionId !== 'string' || !TX_RE.test(input.transactionId)) return deny('INVALID_TRANSACTION');
  const used = Object.values(state.claims).some((c) => c.transactionId === input.transactionId);
  if (used) return deny('DUPLICATE_TRANSACTION');
  if (!input.verification?.ok) return deny('NOT_VERIFIED');

  const claims: Record<string, WeeklyBonusClaim> = {
    ...state.claims,
    [input.weekStart]: { transactionId: input.transactionId, at: input.now, points: WEEKLY_BONUS_POINTS },
  };
  // 최근 KEEP_WEEKS 주만 남긴다
  const keep = Object.keys(claims).sort().slice(-KEEP_WEEKS);
  const trimmed: Record<string, WeeklyBonusClaim> = {};
  for (const k of keep) trimmed[k] = claims[k];
  return { ok: true, state: { claims: trimmed }, points: WEEKLY_BONUS_POINTS };
}
