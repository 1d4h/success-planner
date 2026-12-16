// 광고 진입점 공통 가드 — 로딩 중 중복 요청 방지 · 실패 후 재시도 쿨다운 (P1-1)
//  - 값은 이 파일 한 곳에서만 바꾼다. App.jsx 와 7개 광고 카드가 같은 값을 쓴다.

/** 광고·검증 실패 후 다시 시도할 수 있을 때까지의 대기 시간(ms). 정책 범위 10~60초. */
export const AD_RETRY_COOLDOWN_MS = 30_000;

/** 이 사유로 끝나면 쿨다운을 건다(광고 로드 실패·검증 실패/지연·예외). 사용자가 닫은 경우·사전 거절은 제외. */
export const AD_COOLDOWN_REASONS: readonly string[] = ['AD_FAILED', 'NOT_VERIFIED', 'VERIFY_TIMEOUT', 'FLOW_ERROR'];

export function shouldStartCooldown(result: { ok: boolean; reason?: string; skippedAd?: boolean } | null | undefined): boolean {
  if (!result || result.ok || result.skippedAd) return false;
  return !!result.reason && AD_COOLDOWN_REASONS.includes(result.reason);
}

/** 쿨다운 남은 초(올림). 끝났으면 0. */
export function cooldownSecondsLeft(until: number, now: number): number {
  return until > now ? Math.ceil((until - now) / 1000) : 0;
}

/**
 * 광고 버튼 문구 — 로딩·쿨다운 중일 때만 대체 문구를 돌려준다(그 밖에는 null → 카드 원래 문구).
 */
export function adGuardLabel(loading: boolean | undefined, cooldownSec: number | undefined): string | null {
  if (loading) return '광고 불러오는 중…';
  if (cooldownSec && cooldownSec > 0) return `${cooldownSec}초 후 다시 시도`;
  return null;
}
