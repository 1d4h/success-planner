// 광고 미션 / 체크인 보너스 적립 규칙 (순수 함수 — UI·저장소와 분리해 테스트 가능).
//
// ⚠️ 이 모듈은 "클라이언트 측 1차 방어"일 뿐이다. 실제 포인트 지급 권한은
//    서버(AdMob SSV 콜백 검증, src/lib/rewardServer.ts 참고)에 있어야 한다.
//    localStorage 는 사용자가 마음대로 수정할 수 있으므로 금전 가치가 있는 보상의
//    최종 근거로 쓰면 안 된다.

// 하루 3번 터치 한도(NH멤버스 애드팟 '터치팟' 형태). 터치 1회 = 보상형 광고 1회 시청 완료.
// ⛔ 광고/랜딩 클릭만으로 포인트를 주지 않는다(AdMob·쿠팡 파트너스 정책). 터치는 '광고를 볼 기회'일 뿐이다.
export const DAILY_AD_LIMIT = 3; // 오늘의 터치 3번 = 광고 보고 포인트 적립 하루 최대 횟수
export const AD_COOLDOWN_MS = 60_000; // 광고 보기 간 최소 간격(60초)

// ───────────── 오늘의 터치 3번 보상: 1~50P 가중치 랜덤 ─────────────
// 광고 1회(터치 1회) 보상은 고정값이 아니라 구간별 확률로 뽑는다.
// 화면 고지 문구(`회당 최대 +50P (1~50P 랜덤)`)와 반드시 같은 값을 써야 한다(AdMob 사전 고지 의무).
export const MISSION_REWARD_MIN = 1;
export const MISSION_REWARD_MAX = 50;

/** 구간별 확률(%). 각 구간 안에서는 균등 분포. 합은 정확히 100 이어야 한다. */
export const MISSION_REWARD_BANDS = [
  { min: 1, max: 10, weightPct: 80 },
  { min: 11, max: 30, weightPct: 10 },
  { min: 31, max: 40, weightPct: 7 },
  { min: 41, max: 50, weightPct: 3 },
] as const;

export type RandomSource = () => number;

/**
 * 가중치 랜덤 1회 뽑기 — 항상 MISSION_REWARD_MIN~MISSION_REWARD_MAX 사이의 정수.
 * rng() 한 번으로 구간 선택과 구간 내 위치를 함께 정한다(주입 가능 → 단위 테스트 결정적).
 */
export function rollMissionReward(rng: RandomSource = Math.random): number {
  const raw = typeof rng === 'function' ? rng() : 0;
  const pct = Number.isFinite(raw) ? Math.min(99.999999999, Math.max(0, raw * 100)) : 0;
  let acc = 0;
  for (const band of MISSION_REWARD_BANDS) {
    const start = acc;
    acc += band.weightPct;
    if (pct < acc) {
      const span = band.max - band.min + 1;
      const within = band.weightPct > 0 ? (pct - start) / band.weightPct : 0;
      const offset = Math.min(span - 1, Math.max(0, Math.floor(within * span)));
      return band.min + offset;
    }
  }
  return MISSION_REWARD_MAX;
}

export const CHECKIN_BONUS_POINTS = 20; // 체크인 직후 광고 보너스
export const CHECKIN_BONUS_DAILY_LIMIT = 2; // 체크인 보너스 하루 최대 횟수
export const MAX_STORED_TRANSACTIONS = 500;
export const KEEP_DAYS = 14;

export type CheckInSlot = 'morning' | 'evening';

export interface MissionView {
  transactionId: string;
  at: number; // epoch ms
  points: number;
}

export interface DayAdState {
  missionViews: MissionView[];
  bonusClaims: Partial<Record<CheckInSlot, { transactionId: string; at: number; points: number }>>;
}

export interface AdMissionState {
  days: Record<string, DayAdState>;
  usedTransactionIds: string[];
}

/** 서버(또는 데모 모드) 검증 결과. ok=false 면 절대 적립하지 않는다. */
export interface RewardVerification {
  ok: boolean;
  mode?: 'server' | 'local-demo';
  reason?: string;
}

export type DenyReason =
  | 'DAILY_LIMIT'
  | 'COOLDOWN'
  | 'DUPLICATE_TRANSACTION'
  | 'INVALID_TRANSACTION'
  | 'NOT_VERIFIED'
  | 'NOT_CHECKED_IN'
  | 'ALREADY_CLAIMED'
  | 'BONUS_DAILY_LIMIT';

export const DENY_MESSAGES: Record<DenyReason, string> = {
  DAILY_LIMIT: `오늘의 터치 ${DAILY_AD_LIMIT}번을 모두 마쳤어요. 내일 다시 도전하세요!`,
  COOLDOWN: '다음 광고까지 잠시 기다려 주세요. (60초 쿨다운)',
  DUPLICATE_TRANSACTION: '이미 처리된 광고 보상입니다. 중복 적립은 되지 않아요.',
  INVALID_TRANSACTION: '광고 거래 정보가 올바르지 않아 적립하지 않았어요.',
  NOT_VERIFIED: '보상 검증에 실패해 포인트를 적립하지 않았어요.',
  NOT_CHECKED_IN: '먼저 체크인을 완료해야 보너스를 받을 수 있어요.',
  ALREADY_CLAIMED: '이 체크인의 광고 보너스는 이미 받았어요.',
  BONUS_DAILY_LIMIT: `체크인 광고 보너스는 하루 최대 ${CHECKIN_BONUS_DAILY_LIMIT}회까지 받을 수 있어요.`,
};

export const createEmptyAdState = (): AdMissionState => ({ days: {}, usedTransactionIds: [] });

/** localStorage 등에서 읽은 값을 안전하게 정규화. */
export function normalizeAdState(raw: unknown): AdMissionState {
  if (!raw || typeof raw !== 'object') return createEmptyAdState();
  const r = raw as Partial<AdMissionState>;
  return {
    days: r.days && typeof r.days === 'object' ? r.days : {},
    usedTransactionIds: Array.isArray(r.usedTransactionIds) ? r.usedTransactionIds.filter((x) => typeof x === 'string') : [],
  };
}

/** 날짜별 상태. 해당 날짜 기록이 없으면 빈 상태 → 날짜가 바뀌면 자연스럽게 리셋된다. */
export function getDayState(state: AdMissionState, dayKey: string): DayAdState {
  const d = state.days[dayKey];
  return { missionViews: d?.missionViews ?? [], bonusClaims: d?.bonusClaims ?? {} };
}

export interface MissionStatus {
  used: number;
  limit: number;
  remaining: number;
  lastViewedAt: number | null;
  cooldownRemainingMs: number;
  canWatch: boolean;
  reason: DenyReason | null;
}

export function getMissionStatus(state: AdMissionState, dayKey: string, now: number): MissionStatus {
  const { missionViews } = getDayState(state, dayKey);
  const used = missionViews.length;
  // 쿨다운은 날짜와 무관하게 마지막 시청 시각 기준(자정 직전/직후 연속 시청 방지)
  const lastViewedAt = Object.values(state.days)
    .flatMap((d) => d.missionViews ?? [])
    .reduce<number | null>((max, v) => (max === null || v.at > max ? v.at : max), null);
  const cooldownRemainingMs = lastViewedAt === null ? 0 : Math.min(AD_COOLDOWN_MS, Math.max(0, lastViewedAt + AD_COOLDOWN_MS - now));
  let reason: DenyReason | null = null;
  if (used >= DAILY_AD_LIMIT) reason = 'DAILY_LIMIT';
  else if (cooldownRemainingMs > 0) reason = 'COOLDOWN';
  return {
    used,
    limit: DAILY_AD_LIMIT,
    remaining: Math.max(0, DAILY_AD_LIMIT - used),
    lastViewedAt,
    cooldownRemainingMs,
    canWatch: reason === null,
    reason,
  };
}

export interface BonusStatus {
  claimedToday: number;
  slotClaimed: boolean;
  canClaim: boolean;
  reason: DenyReason | null;
}

export function getCheckInBonusStatus(state: AdMissionState, dayKey: string, slot: CheckInSlot, checkedIn: boolean): BonusStatus {
  const { bonusClaims } = getDayState(state, dayKey);
  const claimedToday = Object.keys(bonusClaims).length;
  const slotClaimed = !!bonusClaims[slot];
  let reason: DenyReason | null = null;
  if (!checkedIn) reason = 'NOT_CHECKED_IN';
  else if (slotClaimed) reason = 'ALREADY_CLAIMED';
  else if (claimedToday >= CHECKIN_BONUS_DAILY_LIMIT) reason = 'BONUS_DAILY_LIMIT';
  return { claimedToday, slotClaimed, canClaim: reason === null, reason };
}

export type ClaimResult =
  | { ok: true; state: AdMissionState; points: number }
  | { ok: false; state: AdMissionState; points: 0; reason: DenyReason };

const TX_RE = /^[A-Za-z0-9_-]{8,128}$/;

function checkTransaction(state: AdMissionState, transactionId: string): DenyReason | null {
  if (typeof transactionId !== 'string' || !TX_RE.test(transactionId)) return 'INVALID_TRANSACTION';
  if (state.usedTransactionIds.includes(transactionId)) return 'DUPLICATE_TRANSACTION';
  return null;
}

function deny(state: AdMissionState, reason: DenyReason): ClaimResult {
  return { ok: false, state, points: 0, reason };
}

function commit(state: AdMissionState, dayKey: string, day: DayAdState, transactionId: string): AdMissionState {
  const keepFrom = Object.keys({ ...state.days, [dayKey]: day }).sort().slice(-KEEP_DAYS);
  const days: Record<string, DayAdState> = {};
  for (const k of keepFrom) days[k] = k === dayKey ? day : state.days[k];
  return {
    days,
    usedTransactionIds: [...state.usedTransactionIds, transactionId].slice(-MAX_STORED_TRANSACTIONS),
  };
}

interface ClaimBase {
  dayKey: string;
  now: number;
  transactionId: string;
  verification: RewardVerification;
  /** 보상 뽑기 난수원(기본 Math.random). 테스트에서 고정값을 넣는다. */
  rng?: RandomSource;
}

/** 광고 보고 포인트 적립 — 검증 실패·한도·쿨다운·중복이면 미적립. */
export function claimMissionReward(state: AdMissionState, { dayKey, now, transactionId, verification, rng }: ClaimBase): ClaimResult {
  const txErr = checkTransaction(state, transactionId);
  if (txErr) return deny(state, txErr);
  const status = getMissionStatus(state, dayKey, now);
  if (status.reason) return deny(state, status.reason);
  if (!verification?.ok) return deny(state, 'NOT_VERIFIED');
  // 적립이 확정된 뒤에만 뽑는다(거절 시 난수 미소모·기록 없음).
  const points = rollMissionReward(rng);
  const day = getDayState(state, dayKey);
  const nextDay: DayAdState = {
    ...day,
    missionViews: [...day.missionViews, { transactionId, at: now, points }],
  };
  return { ok: true, state: commit(state, dayKey, nextDay, transactionId), points };
}

/** 체크인 직후 광고 보너스(+20P). 체크인당 1회, 하루 최대 2회. */
export function claimCheckInBonus(
  state: AdMissionState,
  { dayKey, now, transactionId, verification, slot, checkedIn }: ClaimBase & { slot: CheckInSlot; checkedIn: boolean }
): ClaimResult {
  const txErr = checkTransaction(state, transactionId);
  if (txErr) return deny(state, txErr);
  const status = getCheckInBonusStatus(state, dayKey, slot, checkedIn);
  if (status.reason) return deny(state, status.reason);
  if (!verification?.ok) return deny(state, 'NOT_VERIFIED');
  const day = getDayState(state, dayKey);
  const nextDay: DayAdState = {
    ...day,
    bonusClaims: { ...day.bonusClaims, [slot]: { transactionId, at: now, points: CHECKIN_BONUS_POINTS } },
  };
  return { ok: true, state: commit(state, dayKey, nextDay, transactionId), points: CHECKIN_BONUS_POINTS };
}

/** 남은 쿨다운을 "mm:ss" 또는 "n초"로 표시. */
export function formatCooldown(ms: number): string {
  const s = Math.ceil(ms / 1000);
  return s > 60 ? `${Math.floor(s / 60)}분 ${s % 60}초` : `${s}초`;
}
