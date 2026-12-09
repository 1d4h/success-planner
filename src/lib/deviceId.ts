/**
 * 기기 앱 식별자 — AdMob SSV 의 user_id 로 쓰는 값
 *
 * 목적
 *  - 광고 1회에 대한 보상이 "어느 사용자·어느 기기"의 것인지 서버(SSV 원장)가 구분할 수 있게 한다.
 *  - 앱은 회원 가입이 없으므로, 기기에서 한 번 생성해 저장하는 임의 식별자를 쓴다.
 *
 * 개인정보 아님
 *  - 이메일·전화번호·광고 ID(GAID)와 무관한, 이 앱이 만든 난수 값이다.
 *  - 앱 데이터를 지우면 사라지고, 다른 앱·사이트와 공유하지 않는다.
 *  - 서버에는 이 값과 광고 거래 번호만 남는다(개인정보 처리방침 §1 참고).
 *
 * 형식: `d` + 32자리 16진수 (AdMob user_id 로 안전한 영숫자, 33자)
 */

const STORAGE_KEY = 'sp_device_id_v1';

function randomHex32(): string {
  const c = (globalThis as { crypto?: Crypto }).crypto;
  if (c?.getRandomValues) {
    const bytes = new Uint8Array(16);
    c.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  // crypto 없는 환경(아주 오래된 웹뷰) 폴백 — 예측 가능하지만 개인정보가 아니므로 허용 범위
  return Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
}

function safeStorage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

/** 기기 식별자 조회(없으면 만들어 저장). 저장소를 못 쓰면 매번 새로 만든다(적립 화면에는 영향 없음). */
export function getDeviceUserId(storage: Storage | null = safeStorage()): string {
  if (!storage) return `d${randomHex32()}`;
  try {
    const saved = storage.getItem(STORAGE_KEY);
    if (saved && /^d[0-9a-f]{32}$/.test(saved)) return saved;
    const created = `d${randomHex32()}`;
    storage.setItem(STORAGE_KEY, created);
    return created;
  } catch {
    return `d${randomHex32()}`;
  }
}

/** 테스트용 */
export const DEVICE_ID_STORAGE_KEY = STORAGE_KEY;
