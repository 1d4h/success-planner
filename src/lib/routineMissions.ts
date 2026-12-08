// 데일리 초간단 루틴 미션: 완료 인증 → 보상형 광고 시청 → 검증 통과 시에만 +15P (미션별 하루 1회)
//
// 정책: 광고 없이 적립되는 경로는 없다. 광고를 끝까지 보지 못했거나(dismissed/failed)
//       서버(SSV) 검증이 통과하지 못하면 포인트는 지급되지 않는다.
import type { RewardVerification } from './adMissions';
import { claimInLedger, hasClaim, LEDGER_DENY_MESSAGES, type LedgerDenyReason, type RewardLedger } from './rewardLedger';

export const ROUTINE_MISSIONS = [
  { id: 'water', label: '물 한 잔 마시기', emoji: '💧' },
  { id: 'stretch', label: '3분 스트레칭', emoji: '🧘' },
] as const;
export type RoutineMissionId = (typeof ROUTINE_MISSIONS)[number]['id'];

/** 광고 시청 후 지급되는 미션 포인트 (미션당 하루 1회) */
export const ROUTINE_AD_POINTS = 15;

/** 멱등키: routine-{date}-{missionId} */
export const routineKey = (day: string, id: string) => `routine-${day}-${id}`;

export const isRoutineMission = (id: string): id is RoutineMissionId => ROUTINE_MISSIONS.some((m) => m.id === id);

export type RoutineDenyReason = 'UNKNOWN_MISSION' | 'AD_REQUIRED' | LedgerDenyReason;
export const ROUTINE_DENY_MESSAGES: Record<RoutineDenyReason, string> = {
  UNKNOWN_MISSION: '알 수 없는 미션입니다.',
  AD_REQUIRED: '인증 후 보상형 광고를 끝까지 봐야 포인트가 적립돼요.',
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
  // 광고 시청·검증 없이는 적립하지 않는다 (기존 '했어요 +5P' 무광고 적립 경로 제거)
  if (!input.ad) return { ok: false, ledger, points: 0, reason: 'AD_REQUIRED' };
  return claimInLedger(ledger, {
    key: routineKey(input.day, input.id),
    day: input.day,
    now: input.now,
    points: ROUTINE_AD_POINTS,
    ad: input.ad,
  });
}

/**
 * 1차 출시(광고·리워드 없음)의 '완료 인증'.
 *  - 광고 시청도 포인트 지급도 없이, 오늘 그 미션을 했다는 표시만 원장에 남긴다(미션당 하루 1회).
 *  - 원장을 그대로 쓰므로 2차 오픈(광고 보상)과 같은 멱등키를 공유한다.
 */
export function completeRoutineMission(
  ledger: RewardLedger,
  input: { day: string; id: string; now: number }
): RoutineResult {
  const pre = checkRoutineClaim(ledger, input.day, input.id);
  if (pre) return { ok: false, ledger, points: 0, reason: pre };
  return claimInLedger(ledger, {
    key: routineKey(input.day, input.id),
    day: input.day,
    now: input.now,
    points: 0,
  });
}
