/**
 * 랜딩 「로그인 없이 1분 체험 →」 링크의 `?start=guest` 파라미터 처리.
 *
 * 왜 필요한가 (2026-12-18, 1-06 §4)
 *  - 랜딩 버튼은 「로그인 없이 체험하기」인데 목적지가 `/app`(로그인 폼)이라 진입하자마자
 *    로그인 화면을 만나야 했다. 랜딩의 체험 링크를 `/app?start=guest` 로 바꾸고,
 *    앱은 이 파라미터를 보면 로그인 폼을 건너뛰고 곧바로 게스트 모드(루틴 탭)로 연다.
 *  - 파라미터는 한 번 소비하고 주소창에서 지운다. 게스트 선택 자체는 기존처럼
 *    `sp_guest_mode`(localStorage)가 기억하므로 새로고침해도 게스트가 유지되고,
 *    뒤로가기는 직전 화면(랜딩)으로 간다.
 */

export const START_PARAM = 'start';
export const START_VALUE = 'guest';

/** 검색 문자열(`?start=guest`)에 `start=guest` 가 있는지. */
export function isStartGuest(search: string): boolean {
  try {
    return new URLSearchParams(search || '').get(START_PARAM) === START_VALUE;
  } catch {
    return false;
  }
}

/** `start=guest` 만 빼고 나머지 쿼리(cb·utm 등)는 그대로 둔 검색 문자열을 돌려준다. */
export function withoutStartGuest(search: string): string {
  try {
    const params = new URLSearchParams(search || '');
    if (!params.has(START_PARAM)) return search || '';
    params.delete(START_PARAM);
    const rest = params.toString();
    return rest ? `?${rest}` : '';
  } catch {
    return search || '';
  }
}
