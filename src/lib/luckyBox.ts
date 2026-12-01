// 오늘의 행운 상자: 체크인(미라클 모닝 인증 또는 오늘의 출석체크) 후 무료 1회 + 광고 1회, 랜덤 5~50P
import type { RewardVerification } from './adMissions';
import { claimInLedger, hasClaim, LEDGER_DENY_MESSAGES, type LedgerDenyReason, type RewardLedger } from './rewardLedger';

export const LUCKY_MIN_POINTS = 5;
export const LUCKY_MAX_POINTS = 50;
export const LUCKY_DAILY_LIMIT = 2; // 무료 1 + 광고 1

export type LuckyMode = 'free' | 'ad';
export type Rng = () => number; // [0, 1)

/** 멱등키: lucky-{date}-free / lucky-{date}-ad */
export const luckyBoxKey = (day: string, mode: LuckyMode) => `lucky-${day}-${mode}`;

/** 테스트용 시드 고정 난수(mulberry32) */
export function createSeededRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 5~50P 균등 분포. rng 가 범위를 벗어난 값을 줘도 보정한다. */
export function rollLuckyPoints(rng: Rng = Math.random): number {
  const r = Math.min(Math.max(Number(rng()) || 0, 0), 0.999999999);
  return LUCKY_MIN_POINTS + Math.floor(r * (LUCKY_MAX_POINTS - LUCKY_MIN_POINTS + 1));
}

export type LuckyDenyReason = 'NOT_CHECKED_IN' | 'FREE_NOT_OPENED' | 'ALREADY_OPENED' | 'DAILY_LIMIT' | LedgerDenyReason;

export const LUCKY_DENY_MESSAGES: Record<LuckyDenyReason, string> = {
  NOT_CHECKED_IN: '미라클 모닝 인증 또는 오늘의 출석체크를 완료하면 행운 상자를 열 수 있어요.',
  FREE_NOT_OPENED: '먼저 무료 행운 상자를 열어주세요.',
  ALREADY_OPENED: '오늘 무료 행운 상자는 이미 열었어요.',
  DAILY_LIMIT: `행운 상자는 하루 최대 ${LUCKY_DAILY_LIMIT}번(무료 1 + 광고 1)까지 열 수 있어요.`,
  ...LEDGER_DENY_MESSAGES,
  DUPLICATE_CLAIM: '오늘 이미 연 행운 상자예요.',
};

export interface LuckyBoxStatus {
  freeOpened: boolean;
  adOpened: boolean;
  openedCount: number;
  freePoints: number | null;
  adPoints: number | null;
  canOpenFree: boolean;
  canOpenWithAd: boolean;
  freeReason: LuckyDenyReason | null;
  adReason: LuckyDenyReason | null;
}

export function getLuckyBoxStatus(ledger: RewardLedger, day: string, checkedIn: boolean): LuckyBoxStatus {
  const free = ledger.claims[luckyBoxKey(day, 'free')];
  const ad = ledger.claims[luckyBoxKey(day, 'ad')];
  const freeReason: LuckyDenyReason | null = !checkedIn ? 'NOT_CHECKED_IN' : free ? 'ALREADY_OPENED' : null;
  const adReason: LuckyDenyReason | null = !checkedIn ? 'NOT_CHECKED_IN' : !free ? 'FREE_NOT_OPENED' : ad ? 'DAILY_LIMIT' : null;
  return {
    freeOpened: !!free,
    adOpened: !!ad,
    openedCount: (free ? 1 : 0) + (ad ? 1 : 0),
    freePoints: free?.points ?? null,
    adPoints: ad?.points ?? null,
    canOpenFree: freeReason === null,
    canOpenWithAd: adReason === null,
    freeReason,
    adReason,
  };
}

export type LuckyResult =
  | { ok: true; ledger: RewardLedger; points: number }
  | { ok: false; ledger: RewardLedger; points: 0; reason: LuckyDenyReason };

export function openLuckyBox(
  ledger: RewardLedger,
  input: { day: string; now: number; checkedIn: boolean; mode: LuckyMode; rng?: Rng; ad?: { transactionId: string; verification: RewardVerification } }
): LuckyResult {
  const status = getLuckyBoxStatus(ledger, input.day, input.checkedIn);
  const reason = input.mode === 'free' ? status.freeReason : status.adReason;
  if (reason) return { ok: false, ledger, points: 0, reason };
  if (input.mode === 'ad' && !input.ad) return { ok: false, ledger, points: 0, reason: 'NOT_VERIFIED' };
  if (hasClaim(ledger, luckyBoxKey(input.day, input.mode))) return { ok: false, ledger, points: 0, reason: 'DUPLICATE_CLAIM' };
  const points = rollLuckyPoints(input.rng);
  return claimInLedger(ledger, {
    key: luckyBoxKey(input.day, input.mode),
    day: input.day,
    now: input.now,
    points,
    ad: input.mode === 'ad' ? input.ad : undefined,
  });
}
