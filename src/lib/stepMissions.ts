// 만보기 12단계 마일스톤 규칙 (순수 함수)
import type { RewardVerification } from './adMissions';
import { claimInLedger, hasClaim, LEDGER_DENY_MESSAGES, type LedgerDenyReason, type RewardLedger } from './rewardLedger';

export const STEP_MILESTONES = [100, 500, 1000, 2000, 3000, 4000, 5000, 6000, 7000, 8000, 9000, 10000] as const;
export const STEP_REWARD_POINTS = 5; // 단계당 기본 보상(가정값)
export const STEP_REWARD_AD_MULTIPLIER = 2; // 광고 보고 2배 → +10P

/** 멱등키: step-{date}-{milestone} */
export const stepClaimKey = (day: string, milestone: number) => `step-${day}-${milestone}`;

export const isValidMilestone = (m: number): boolean => (STEP_MILESTONES as readonly number[]).includes(m);

export const getReachedMilestones = (steps: number): number[] => STEP_MILESTONES.filter((m) => steps >= m);

export const getClaimedStepMilestones = (ledger: RewardLedger, day: string): number[] =>
  STEP_MILESTONES.filter((m) => hasClaim(ledger, stepClaimKey(day, m)));

export interface MilestoneView {
  milestone: number;
  reached: boolean;
  claimed: boolean;
  canClaim: boolean;
}

export interface StepMissionStatus {
  steps: number;
  milestones: MilestoneView[];
  reachedCount: number;
  claimedCount: number;
  nextTarget: number | null;
  remainingToNext: number;
  progressPercent: number; // 12단계 중 도달 비율
}

export function getStepMissionStatus(steps: number, ledger: RewardLedger, day: string): StepMissionStatus {
  const milestones = STEP_MILESTONES.map((m) => {
    const reached = steps >= m;
    const claimed = hasClaim(ledger, stepClaimKey(day, m));
    return { milestone: m, reached, claimed, canClaim: reached && !claimed };
  });
  const reachedCount = milestones.filter((m) => m.reached).length;
  const nextTarget = STEP_MILESTONES.find((m) => steps < m) ?? null;
  return {
    steps,
    milestones,
    reachedCount,
    claimedCount: milestones.filter((m) => m.claimed).length,
    nextTarget,
    remainingToNext: nextTarget === null ? 0 : nextTarget - steps,
    progressPercent: Math.round((reachedCount / STEP_MILESTONES.length) * 100),
  };
}

export type StepDenyReason = 'INVALID_MILESTONE' | 'NOT_REACHED' | LedgerDenyReason;

export const STEP_DENY_MESSAGES: Record<StepDenyReason, string> = {
  INVALID_MILESTONE: '알 수 없는 걸음수 단계입니다.',
  NOT_REACHED: '아직 이 단계 걸음수에 도달하지 않았어요.',
  ...LEDGER_DENY_MESSAGES,
  DUPLICATE_CLAIM: '오늘 이미 받은 걸음수 보상이에요.',
};

/** 사전 검사(광고를 띄우기 전에도 사용) */
export function checkStepClaim(ledger: RewardLedger, day: string, milestone: number, steps: number): StepDenyReason | null {
  if (!isValidMilestone(milestone)) return 'INVALID_MILESTONE';
  if (steps < milestone) return 'NOT_REACHED';
  if (hasClaim(ledger, stepClaimKey(day, milestone))) return 'DUPLICATE_CLAIM';
  return null;
}

export type StepClaimResult =
  | { ok: true; ledger: RewardLedger; points: number }
  | { ok: false; ledger: RewardLedger; points: 0; reason: StepDenyReason };

export function claimStepMilestone(
  ledger: RewardLedger,
  input: { day: string; milestone: number; steps: number; now: number; ad?: { transactionId: string; verification: RewardVerification } }
): StepClaimResult {
  const pre = checkStepClaim(ledger, input.day, input.milestone, input.steps);
  if (pre) return { ok: false, ledger, points: 0, reason: pre };
  const points = input.ad ? STEP_REWARD_POINTS * STEP_REWARD_AD_MULTIPLIER : STEP_REWARD_POINTS;
  return claimInLedger(ledger, { key: stepClaimKey(input.day, input.milestone), day: input.day, now: input.now, points, ad: input.ad });
}
