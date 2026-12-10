// 1차 출시(Google Play 심사) 범위 플래그.
//
// 1차 출시는 실제로 동작하는 핵심 기능(루틴 = 미라클 모닝 인증·출석체크·광고 보고 포인트 적립, 목표·달력)만 연다.
// 아래 기능은 코드를 지우지 않고 이 플래그 하나로 함께 숨긴다. 2차 오픈 때 빌드 환경변수만 켜면 그대로 돌아온다.
//   · 만보기  — TWA 에서 걸음 센서에 접근할 수 없어 +100/+500/+1,000 '테스트 시뮬레이터'만 노출된다
//   · 리워드  — 포인트 사용처(앱 내 전용 혜택)·보상 서버가 아직 없다(광고 보고 포인트 적립 카드만 1차에 노출된다).
//               포인트를 현금·기프티콘으로 교환하는 기능은 정책상 제공하지 않는다.
//   · 멤버십  — 토스 결제는 Play 결제 정책상 단독 사용이 안 되고, 승인 서버가 없다
//
// 켜는 방법: 빌드/배포 환경변수 `VITE_ENABLE_PHASE2_COMMERCE=true`
// (Vite 는 VITE_ 접두사 값만 클라이언트 번들에 넣는다. 값이 없거나 다른 문자열이면 1차 출시 범위로 동작한다.)
/**
 * 빌드 환경변수(VITE_ENABLE_PHASE2_COMMERCE)를 먼저 보고,
 * 값이 번들에 들어가지 않는 빌드(Vite 8 + 배포 환경, 2026-12-11 확인)를 위해
 * HTML 의 <meta name="sp-phase2-commerce" content="true"> 로도 켤 수 있게 한다.
 * 2차 미리보기 브랜치의 index.source.html 에만 이 meta 가 들어간다(main 에는 없다).
 */
export function isPhase2CommerceEnabled(): boolean {
  try {
    if (import.meta.env?.VITE_ENABLE_PHASE2_COMMERCE === 'true') return true;
  } catch {
    /* 환경변수를 못 읽는 런타임 */
  }
  try {
    const meta = typeof document !== 'undefined'
      ? document.querySelector('meta[name="sp-phase2-commerce"]')
      : null;
    return meta?.getAttribute('content') === 'true';
  } catch {
    return false;
  }
}

export const ENABLE_PHASE2_COMMERCE: boolean = isPhase2CommerceEnabled();

// 만보기 '테스트 시뮬레이터' 노출 플래그.
//
// 웹 빌드에는 걸음 센서가 없어서 +100/+500/+1,000 버튼으로 걸음수를 흉내 내는데,
// 이 버튼은 개발·검증용이므로 일반 사용자에게는 보이지 않아야 한다.
// 기본값은 꺼짐(false) — 켜는 방법: 빌드/배포 환경변수 `VITE_SHOW_DEV_SIMULATOR=true`.
// 2차 5탭 미리보기(.env.production 은 VITE_ENABLE_PHASE2_COMMERCE 만 켠다)에서도 숨겨진다.
export function isDevSimulatorEnabled(): boolean {
  try {
    return import.meta.env.VITE_SHOW_DEV_SIMULATOR === 'true';
  } catch {
    return false;
  }
}

export const SHOW_DEV_SIMULATOR: boolean = isDevSimulatorEnabled();
