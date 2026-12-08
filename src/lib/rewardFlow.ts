// 광고 시청 → 보상 검증 → 적립 판정 흐름 (UI 와 분리된 오케스트레이션)
import {
  type AdMissionState,
  type CheckInSlot,
  type DenyReason,
  type RewardVerification,
  DENY_MESSAGES,
  claimCheckInBonus,
  claimMissionReward,
  getCheckInBonusStatus,
  getMissionStatus,
} from './adMissions';
import type { RewardedAdResult } from './admob';
import { LOCAL_DEMO_WARNING } from './rewardServer';

export type RewardKind = 'mission' | CheckInSlot;

export interface RewardFlowDeps {
  kind: RewardKind;
  getState: () => AdMissionState; // 광고 시청 후 최신 상태를 다시 읽기 위해 함수로 받음
  dayKey: string;
  now: () => number;
  checkedIn?: boolean;
  showAd: () => Promise<RewardedAdResult>;
  requestGrant: (ad: RewardedAdResult) => Promise<RewardVerification>;
  onVerifying?: () => void;
}

export type RewardFlowResult =
  | { ok: true; points: number; state: AdMissionState; message: string; demoWarning?: string }
  | { ok: false; points: 0; reason: DenyReason | 'AD_NOT_COMPLETED' | 'AD_FAILED'; message: string; state?: AdMissionState; skippedAd: boolean };

export function precheck(kind: RewardKind, state: AdMissionState, dayKey: string, now: number, checkedIn = false): DenyReason | null {
  return kind === 'mission'
    ? getMissionStatus(state, dayKey, now).reason
    : getCheckInBonusStatus(state, dayKey, kind, checkedIn).reason;
}

export async function runRewardFlow(deps: RewardFlowDeps): Promise<RewardFlowResult> {
  // 1) 광고를 보여주기 전에 한도·쿨다운·중복 수령을 먼저 막는다(광고만 보고 보상 못 받는 일 방지)
  const pre = precheck(deps.kind, deps.getState(), deps.dayKey, deps.now(), deps.checkedIn);
  if (pre) return { ok: false, points: 0, reason: pre, message: DENY_MESSAGES[pre], skippedAd: true };

  // 2) 광고
  const ad = await deps.showAd();
  if (ad.outcome === 'dismissed') {
    return { ok: false, points: 0, reason: 'AD_NOT_COMPLETED', message: '광고를 끝까지 시청하지 않아 보상이 지급되지 않았어요.', skippedAd: false };
  }
  if (ad.outcome === 'failed') {
    return { ok: false, points: 0, reason: 'AD_FAILED', message: '광고를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.', skippedAd: false };
  }

  // 3) 서버(SSV) 검증 — 실패하면 미지급
  deps.onVerifying?.();
  const verification = await deps.requestGrant(ad);

  // 4) 최신 상태 기준으로 다시 판정 후 적립
  const state = deps.getState();
  const base = { dayKey: deps.dayKey, now: deps.now(), transactionId: ad.transactionId, verification };
  const claim =
    deps.kind === 'mission'
      ? claimMissionReward(state, base)
      : claimCheckInBonus(state, { ...base, slot: deps.kind, checkedIn: !!deps.checkedIn });

  if (!claim.ok) return { ok: false, points: 0, reason: claim.reason, message: DENY_MESSAGES[claim.reason], state: claim.state, skippedAd: false };
  return {
    ok: true,
    points: claim.points,
    state: claim.state,
    message: deps.kind === 'mission' ? `이번 광고에서 +${claim.points}P가 적립되어 보유 포인트에 더해졌어요.` : '체크인 광고 보너스가 적립되었어요.',
    demoWarning: verification.mode === 'local-demo' ? LOCAL_DEMO_WARNING : undefined,
  };
}

// ───────────── 범용: 광고 보고 받는 보상(만보기 2배·행운 상자·루틴·스트릭 부활 공용) ─────────────

export interface AdGatedClaimOutcome {
  ok: boolean;
  points: number;
  message: string;
  title?: string;
}

export interface AdGatedDeps {
  /** 광고를 띄우기 전 사전 검사. 거절 사유 메시지(string) 또는 null */
  precheck: () => string | null;
  showAd: () => Promise<RewardedAdResult>;
  requestGrant: (ad: RewardedAdResult) => Promise<RewardVerification>;
  /** 검증 결과·transaction_id 로 실제 적립 시도 (최신 상태 기준) */
  claim: (ad: { transactionId: string; verification: RewardVerification }) => AdGatedClaimOutcome;
  onVerifying?: () => void;
}

export type AdGatedResult = AdGatedClaimOutcome & { skippedAd: boolean; demoWarning?: string };

export async function runAdGatedClaim(deps: AdGatedDeps): Promise<AdGatedResult> {
  const pre = deps.precheck();
  if (pre) return { ok: false, points: 0, message: pre, skippedAd: true };
  const ad = await deps.showAd();
  if (ad.outcome === 'dismissed') return { ok: false, points: 0, message: '광고를 끝까지 시청하지 않아 보상이 지급되지 않았어요.', skippedAd: false };
  if (ad.outcome === 'failed') return { ok: false, points: 0, message: '광고를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.', skippedAd: false };
  deps.onVerifying?.();
  const verification = await deps.requestGrant(ad);
  const outcome = deps.claim({ transactionId: ad.transactionId, verification });
  return {
    ...outcome,
    skippedAd: false,
    demoWarning: outcome.ok && verification.mode === 'local-demo' ? LOCAL_DEMO_WARNING : undefined,
  };
}
