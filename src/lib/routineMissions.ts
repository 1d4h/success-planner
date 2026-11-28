// 데일리 초간단 루틴 미션: 체크 → +5P, 또는 광고 보고 → +15P (미션별 하루 1회)
import type { RewardVerification } from './adMissions';
import { claimInLedger, hasClaim, LEDGER_DENY_MESSAGES, type LedgerDenyReason, type RewardLedger } from './rewardLedger';

export const ROUTINE_MISSIONS = [
  { id: 'water', label: '물 한 잔 마시기', emoji: '💧' },
  { id: 'stretch', label: '3분 스트레칭', emoji: '🧘' },
] as const;
export type RoutineMissionId = (typeof ROUTINE_MISSIONS)[number]['id'];

export const ROUTINE_BASIC_POINTS = 5;
export const ROUTINE_AD_POINTS = 15;

/** 멱등키: routine-{date}-{missionId} (기본/광고 중 하나만) */
export const routineKey = (day: string, id: string) => `routine-${day}-${id}`;

export const isRoutineMission = (id: string): id is RoutineMissionId => ROUTINE_MISSIONS.some((m) => m.id === id);

export type RoutineDenyReason = 'UNKNOWN_MISSION' | LedgerDenyReason;
export const ROUTINE_DENY_MESSAGES: Record<RoutineDenyReason, string> = {
  UNKNOWN_MISSION: '알 수 없는 미션입니다.',
  ...LEDGER_DENY_MESSAGES,
  DUPLICATE_CLAIM: '오늘 이미 완료한 루틴 미션이에요. 내일 다시 도전하세요!',
};

export function getRoutineStatus(ledger: RewardLedger, day: string) {
  return ROUTINE_MISSIONS.map((m) => {
    const claim = ledger.claims[routineKey(day, m.id)];
    return { ...m, done: !!claim, points: claim?.points ?? null, source: claim?.source ?? null };
  });
}

export function checkRoutineClaim(ledger: RewardLedger, day: string, id: string): RoutineDenyReason | null {
  if (!isRoutineMission(id)) return 'UNKNOWN_MISSION';
  if (hasClaim(ledger, routineKey(day, id))) return 'DUPLICATE_CLAIM';
  return null;
}

export type RoutineResult =
  | { ok: true; ledger: RewardLedger; points: number }
  | { ok: false; ledger: RewardLedger; points: 0; reason: RoutineDenyReason };

export function claimRoutineMission(
  ledger: RewardLedger,
  input: { day: string; id: string; now: number; ad?: { transactionId: string; verification: RewardVerification } }
): RoutineResult {
  const pre = checkRoutineClaim(ledger, input.day, input.id);
  if (pre) return { ok: false, ledger, points: 0, reason: pre };
  return claimInLedger(ledger, {
    key: routineKey(input.day, input.id),
    day: input.day,
    now: input.now,
    points: input.ad ? ROUTINE_AD_POINTS : ROUTINE_BASIC_POINTS,
    ad: input.ad,
  });
}
