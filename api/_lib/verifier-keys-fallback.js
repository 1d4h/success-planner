/**
 * Google AdMob SSV 공개키 — 오프라인 사본(폴백 전용)
 *
 * 원본: https://www.gstatic.com/admob/reward/verifier-keys.json (2026-12-09 조회)
 * 운영에서는 원본을 우선 사용하고, 함수 런타임에서 원본 조회가 실패할 때만 이 사본으로 서명을 검증한다.
 * Google 이 키를 회전하면 원본 조회가 성공하는 즉시 새 키가 쓰이므로, 이 사본은 "비상용"이다.
 */
export const FALLBACK_VERIFIER_KEYS = [
  { keyId: 3335741209, base64: 'MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE+nzvoGqvDeB9+SzE6igTl7TyK4JBbglwir9oTcQta8NuG26ZpZFxt+F2NDk7asTE6/2Yc8i1ATcGIqtuS5hv0Q==' },
];
