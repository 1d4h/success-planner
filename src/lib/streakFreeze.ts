// 스트릭 부활(streakFreeze): 어제를 놓쳐 끊길 위기일 때 광고 보고 1회 복구 (주 1회)
import type { RewardVerification } from './adMissions';
import { addDays, addCheckIn, computeCurrentStreak, parseDateKey, toLocalDateKey } from './habitHistory';
import { claimInLedger, hasClaim, LEDGER_DENY_MESSAGES, type LedgerDenyReason, type RewardLedger } from './rewardLedger';

/** 월요일 시작 주의 월요일 날짜 키 */
export function getWeekKey(day: string): string {
  const d = parseDateKey(day);
  const offset = (d.getDay() + 6) % 7; // 월=0 … 일=6
  return toLocalDateKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() - offset));
}

/** 멱등키: streak-freeze-{주 시작 월요일} → 주 1회 */
export const streakFreezeKey = (today: string) => `streak-freeze-${getWeekKey(today)}`;

export type StreakFreezeDenyReason = 'NOT_AT_RISK' | 'WEEKLY_LIMIT' | LedgerDenyReason;

export const STREAK_FREEZE_MESSAGES: Record<StreakFreezeDenyReason, string> = {
  NOT_AT_RISK: '지금은 복구할 스트릭이 없어요. (어제를 놓치고 그저께까지 체크인한 경우에만 가능)',
  WEEKLY_LIMIT: '스트릭 복구는 주 1회(월요일 시작)만 가능해요. 다음 주에 다시 사용할 수 있어요.',
  ...LEDGER_DENY_MESSAGES,
  DUPLICATE_CLAIM: '스트릭 복구는 주 1회(월요일 시작)만 가능해요. 다음 주에 다시 사용할 수 있어요.',
};

/** 마지막 체크인이 그저께(=어제·오늘 체크인 없음)일 때만 위기 */
export function isStreakAtRisk(history: string[], today: string): boolean {
  if (history.length === 0) return false;
  const last = [...history].sort().at(-1);
  return last === addDays(today, -2);
}

export interface StreakFreezeStatus {
  atRisk: boolean;
  usedThisWeek: boolean;
  canRestore: boolean;
  reason: StreakFreezeDenyReason | null;
  streakIfRestored: number;
}

export function getStreakFreezeStatus(history: string[], today: string, ledger: RewardLedger): StreakFreezeStatus {
  const atRisk = isStreakAtRisk(history, today);
  const usedThisWeek = hasClaim(ledger, streakFreezeKey(today));
  const reason: StreakFreezeDenyReason | null = !atRisk ? 'NOT_AT_RISK' : usedThisWeek ? 'WEEKLY_LIMIT' : null;
  const streakIfRestored = atRisk ? computeCurrentStreak(addCheckIn(history, addDays(today, -1)), today) : 0;
  return { atRisk, usedThisWeek, canRestore: reason === null, reason, streakIfRestored };
}

export type StreakFreezeResult =
  | { ok: true; ledger: RewardLedger; history: string[]; streak: number; restoredDay: string }
  | { ok: false; ledger: RewardLedger; reason: StreakFreezeDenyReason };

/** 광고 검증 성공 시 어제 날짜를 기록에 복구하고 스트릭 재계산. 포인트는 지급하지 않는다. */
export function restoreStreak(
  history: string[],
  ledger: RewardLedger,
  input: { today: string; now: number; ad: { transactionId: string; verification: RewardVerification } }
): StreakFreezeResult {
  const status = getStreakFreezeStatus(history, input.today, ledger);
  if (status.reason) return { ok: false, ledger, reason: status.reason };
  const claim = claimInLedger(ledger, { key: streakFreezeKey(input.today), day: input.today, now: input.now, points: 0, ad: input.ad });
  if (!claim.ok) return { ok: false, ledger, reason: claim.reason };
  const restoredDay = addDays(input.today, -1);
  const nextHistory = addCheckIn(history, restoredDay);
  return { ok: true, ledger: claim.ledger, history: nextHistory, streak: computeCurrentStreak(nextHistory, input.today), restoredDay };
}
