/**
 * GA4 커스텀 이벤트 — 출시 후 전환 퍼널(방문 → 체험 → 가입 → 재방문)을 보기 위한 최소 계측.
 *
 * 원칙
 *  · gtag 는 `index.source.html` 이 전역 `window.gtag` 로 정의한다(GA4 `G-YE628CDJ78`).
 *    스크립트가 차단되었거나 앱(WebView) 밖에서 불릴 때는 정의가 없을 수 있으므로
 *    **없으면 조용히 아무것도 하지 않는다(no-op)** — 계측 때문에 앱이 멈추면 안 된다.
 *  · 개인정보를 보내지 않는다: 이메일·이름·전화번호·토큰·기기 식별자는 파라미터에서 막고,
 *    호출부도 고정된 값(방법·종류·포인트)만 넘긴다.
 *  · 이벤트는 아래 4개만 쓴다(스토어 데이터 보안 신고·개인정보 처리방침과 같은 범위).
 */

export const ANALYTICS_EVENTS = {
  /** 로그인을 시작한 순간 — 방법(이메일 로그인·이메일 회원가입·Google·카카오) */
  LOGIN_START: 'login_start',
  /** 「로그인 없이 체험하기」로 게스트 사용을 시작한 순간 */
  GUEST_START: 'guest_start',
  /** 출석·미라클모닝 인증이 실제로 적립된 순간 — 종류(daily·morning) */
  CHECKIN: 'checkin',
  /** 광고 시청 뒤 포인트가 실제로 지급된 순간 — 종류(touch·weekly-bonus·lucky-box 등) */
  REWARD_GRANTED: 'reward_granted',
} as const;

export type AnalyticsEventName = (typeof ANALYTICS_EVENTS)[keyof typeof ANALYTICS_EVENTS];

type ParamValue = string | number | boolean | null | undefined;
export type AnalyticsParams = Record<string, ParamValue>;

/** 파라미터 이름에 이 조각이 들어가면 값이 무엇이든 보내지 않는다(개인정보 차단). */
const BLOCKED_KEY = /(e-?mail|name|phone|mobile|address|token|password|passwd|secret|uid|user|device|ip)/i;

/** 문자열 파라미터 최대 길이 — 실수로 긴 문장이 들어가는 것을 막는다. */
const MAX_STRING_LENGTH = 48;

function cleanParams(params: AnalyticsParams): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {};
  Object.entries(params || {}).forEach(([key, value]) => {
    if (value === undefined || value === null) return;
    if (BLOCKED_KEY.test(key)) return;
    if (typeof value === 'string') {
      const text = value.trim();
      if (!text) return;
      out[key] = text.slice(0, MAX_STRING_LENGTH);
      return;
    }
    if (typeof value === 'number' && Number.isFinite(value)) {
      out[key] = Math.round(value * 100) / 100;
      return;
    }
    if (typeof value === 'boolean') out[key] = value;
  });
  return out;
}

/**
 * GA4 로 이벤트를 보낸다. `window.gtag` 가 없으면 false 를 돌려주고 아무 일도 하지 않는다.
 * (테스트에서 반환값을 확인하고, 호출부는 결과를 쓰지 않는다.)
 */
export function track(event: string, params: AnalyticsParams = {}): boolean {
  if (typeof window === 'undefined') return false;
  const gtag = (window as unknown as { gtag?: (...args: unknown[]) => void }).gtag;
  if (typeof gtag !== 'function') return false;
  try {
    gtag('event', event, cleanParams(params));
    return true;
  } catch {
    // 계측 실패는 앱 동작에 영향을 주지 않는다.
    return false;
  }
}

/** 로그인 시작. method: 'email_signin' | 'email_signup' | 'google' | 'kakao' */
export function trackLoginStart(method: string): boolean {
  return track(ANALYTICS_EVENTS.LOGIN_START, { method });
}

/** 게스트(로그인 없이) 사용 시작. */
export function trackGuestStart(): boolean {
  return track(ANALYTICS_EVENTS.GUEST_START);
}

/** 출석·미라클모닝 인증 적립. checkinType: 'daily' | 'morning' */
export function trackCheckin(checkinType: string): boolean {
  return track(ANALYTICS_EVENTS.CHECKIN, { checkin_type: checkinType });
}

/** 보상 지급. rewardType: 'touch' | 'weekly-bonus' | 'lucky-box' | 'step' | 'streak-freeze' */
export function trackRewardGranted(rewardType: string, points: number): boolean {
  return track(ANALYTICS_EVENTS.REWARD_GRANTED, { reward_type: rewardType, points });
}
