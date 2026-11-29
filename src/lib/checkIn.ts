// 출석체크 · 미라클모닝 인증 적립 규칙 (순수 함수 — UI·저장소와 분리해 테스트 가능).
//
// 두 적립은 서로 독립적이다.
//  - 오늘의 출석체크: 00:00~24:00 언제든 하루 1회, +5P
//  - 미라클모닝 인증: 모닝 시간대(얼리버드 05:00~06:00 +10P / 일반 모닝 06:00~08:00 +7P) 하루 1회
// 시간대 밖에서는 미라클모닝 인증만 막히고, 출석체크는 계속 받을 수 있다.
//
// ⚠️ localStorage 는 사용자가 수정할 수 있으므로 금전 가치가 있는 보상의 최종 근거로는
//    쓰지 않는다(서버 검증 원칙은 src/lib/adMissions.ts 와 동일).
//
// 시간대 경계는 기존 앱 동작과 같게 양끝을 포함한다(06:00 은 얼리버드로 판정).

export const DAILY_CHECK_IN_POINTS = 5;
export const EARLY_BIRD_POINTS = 10;
export const STANDARD_MORNING_POINTS = 7;

export const EARLY_BIRD_START_MIN = 5 * 60; // 05:00
export const EARLY_BIRD_END_MIN = 6 * 60; // 06:00
export const STANDARD_MORNING_END_MIN = 8 * 60; // 08:00

export type MorningPhase = 'earlyBird' | 'standard' | 'closed';

export interface MorningWindowStatus {
  phase: MorningPhase;
  /** 모닝 인증을 지금 받을 수 있는지 */
  open: boolean;
  /** 지금 인증하면 받는 포인트(닫혀 있으면 0) */
  points: number;
}

export function getMorningWindow(date: Date = new Date()): MorningWindowStatus {
  const minutes = date.getHours() * 60 + date.getMinutes();
  if (minutes >= EARLY_BIRD_START_MIN && minutes <= EARLY_BIRD_END_MIN) {
    return { phase: 'earlyBird', open: true, points: EARLY_BIRD_POINTS };
  }
  if (minutes > EARLY_BIRD_END_MIN && minutes <= STANDARD_MORNING_END_MIN) {
    return { phase: 'standard', open: true, points: STANDARD_MORNING_POINTS };
  }
  return { phase: 'closed', open: false, points: 0 };
}

export interface RoutineCheckInState {
  lastDailyCheckIn?: string | null;
  dailyCheckInTime?: string | null;
  lastMorningCheckIn?: string | null;
  morningCheckInTime?: string | null;
}

/** 오늘의 출석체크를 이미 받았는지 (날짜 + 시각이 함께 있어야 인정 — 예전 데이터 방어) */
export function isDailyCheckedIn(data: Partial<RoutineCheckInState> | null | undefined, dayKey: string): boolean {
  if (!data || !dayKey) return false;
  return data.lastDailyCheckIn === dayKey && !!data.dailyCheckInTime;
}

/** 오늘 미라클모닝 인증을 이미 받았는지 */
export function isMorningCheckedIn(data: Partial<RoutineCheckInState> | null | undefined, dayKey: string): boolean {
  if (!data || !dayKey) return false;
  return data.lastMorningCheckIn === dayKey && !!data.morningCheckInTime;
}

export type CheckInDeny = 'ALREADY_CHECKED_IN' | 'OUTSIDE_MORNING_WINDOW';

export interface CheckInClaim {
  ok: boolean;
  reason: CheckInDeny | null;
  points: number;
  /** routineData 에 그대로 덮어쓸 상태 조각(적립 실패 시 빈 객체) */
  patch: Partial<RoutineCheckInState>;
}

function deny(reason: CheckInDeny): CheckInClaim {
  return { ok: false, reason, points: 0, patch: {} };
}

/** 오늘의 출석체크 적립 — 하루 1회, 시간대 제한 없음 */
export function claimDailyCheckIn(
  data: Partial<RoutineCheckInState> | null | undefined,
  { dayKey, timeLabel }: { dayKey: string; timeLabel: string }
): CheckInClaim {
  if (!dayKey) return deny('ALREADY_CHECKED_IN');
  if (isDailyCheckedIn(data, dayKey)) return deny('ALREADY_CHECKED_IN');
  return {
    ok: true,
    reason: null,
    points: DAILY_CHECK_IN_POINTS,
    patch: { lastDailyCheckIn: dayKey, dailyCheckInTime: timeLabel },
  };
}

/** 미라클모닝 인증 적립 — 모닝 시간대에만, 하루 1회 */
export function claimMorningCheckIn(
  data: Partial<RoutineCheckInState> | null | undefined,
  { dayKey, timeLabel, window }: { dayKey: string; timeLabel: string; window: MorningWindowStatus }
): CheckInClaim {
  if (isMorningCheckedIn(data, dayKey)) return deny('ALREADY_CHECKED_IN');
  if (!window?.open) return deny('OUTSIDE_MORNING_WINDOW');
  return {
    ok: true,
    reason: null,
    points: window.points,
    patch: { lastMorningCheckIn: dayKey, morningCheckInTime: timeLabel },
  };
}
