/**
 * AdMob SSV(Server-Side Verification) 콜백 검증 — 순수 로직
 *
 * Google 문서: https://developers.google.com/admob/android/ssv
 *  - AdMob 은 보상 지급 시점에 등록된 콜백 URL 로 GET 요청을 보낸다.
 *  - 파라미터: ad_network, ad_unit, custom_data, key_id, reward_amount, reward_item,
 *    signature, timestamp, transaction_id, user_id
 *  - 서명 대상(message) = 쿼리 문자열에서 `&signature=` 앞까지의 원본 문자열
 *  - 서명 = ECDSA P-256 / SHA-256, DER 인코딩을 base64url 로 전달
 *  - 공개키 = https://www.gstatic.com/admob/reward/verifier-keys.json (keyId 별 회전)
 *
 * 이 파일은 DOM·프레임워크에 의존하지 않는다. Vercel 함수(api/admob-ssv.js)와
 * 단위 테스트(api/__tests__/*.test.js)가 같은 코드를 쓴다.
 */
import { createPublicKey, verify as cryptoVerify } from 'node:crypto';
import { FALLBACK_VERIFIER_KEYS } from './verifier-keys-fallback.js';

export const VERIFIER_KEYS_URL = 'https://www.gstatic.com/admob/reward/verifier-keys.json';

/** 문서에 정의된 필수 파라미터 (custom_data / user_id 는 앱이 넘길 때만 온다) */
export const REQUIRED_PARAMS = [
  'ad_network',
  'ad_unit',
  'key_id',
  'reward_amount',
  'reward_item',
  'signature',
  'timestamp',
  'transaction_id',
];

/** 앱(src/App.jsx)이 custom_data 로 넘기는 보상 종류. 여기 없는 값은 지급 대상이 아니다. */
export const ALLOWED_REWARD_KINDS = new Set([
  'mission', // 오늘의 터치 3번
  'morning', // 미라클 모닝 체크인 광고 보너스
  'evening', // (구) 이브닝 — 이전 빌드 호환
  'weekly-bonus', // 7일 완주 보너스
  'step', // 만보기 2배(2차 탭, 플래그로 숨김)
  'streak-freeze', // 스트릭 부활
  'lucky-box', // 행운 상자
]);

export const DEFAULT_MAX_AGE_MS = 60 * 60 * 1000; // 1시간
export const DEFAULT_FUTURE_SKEW_MS = 5 * 60 * 1000; // 5분

/**
 * 콜백 URL(또는 쿼리 문자열)을 파싱한다.
 * `&signature=` 는 message 에 포함하지 않는다 — Google 이 서명한 원문 그대로여야 한다.
 */
/**
 * 서명 검증 후보 메시지들.
 *
 * Google 은 자기가 보낸 **원문 쿼리 문자열 그대로** 서명한다. 프록시·플랫폼이 쿼리를 디코드/재인코드하면
 * 원문이 달라져 서명이 깨질 수 있으므로, 1) 받은 원문 → 2) 파라미터를 Google 방식(encodeURIComponent)으로
 * 다시 조립한 문자열 순으로 검증한다. 두 후보 모두 같은 파라미터에서 나오므로 위조 여지는 없다.
 */
export function candidateMessages(rawQuery, params) {
  const list = [rawQuery];
  const rebuilt = Object.entries(params)
    .filter(([k]) => k !== 'signature')
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join('&');
  if (rebuilt && rebuilt !== rawQuery) list.push(rebuilt);
  return list;
}

export function parseSsvQuery(urlOrQuery) {
  const raw = String(urlOrQuery ?? '');
  const query = raw.includes('?') ? raw.slice(raw.indexOf('?') + 1) : raw;
  const sigIdx = query.indexOf('&signature=');
  const message = sigIdx >= 0 ? query.slice(0, sigIdx) : query;
  const params = {};
  for (const [k, v] of new URLSearchParams(query)) {
    // AdMob 은 같은 키를 두 번 보내지 않지만, 중복 시 첫 값을 유지해 서명 원문과 어긋나지 않게 한다.
    if (!(k in params)) params[k] = v;
  }
  return { params, message };
}

/** base64 / base64url 문자열을 Buffer 로. 둘 다 받아 Google 인코딩 변경에도 견디게 한다. */
export function decodeBase64Loose(value) {
  const normalized = String(value).replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  return Buffer.from(padded, 'base64');
}

/** verifier-keys.json 응답을 [{ keyId, publicKey }] 로 변환 */
export function parseVerifierKeys(json) {
  const list = Array.isArray(json?.keys) ? json.keys : [];
  const out = [];
  for (const entry of list) {
    try {
      // Google 응답은 base64(DER) 와 pem 을 함께 준다. 둘을 섞어 쓰면 파싱이 깨지므로
      // 있는 그대로의 형식 하나를 골라 읽는다(둘 다 있으면 pem 우선).
      let publicKey;
      if (entry?.pem) {
        publicKey = createPublicKey({ key: String(entry.pem), format: 'pem' });
      } else if (entry?.base64) {
        publicKey = createPublicKey({ key: Buffer.from(String(entry.base64), 'base64'), format: 'der', type: 'spki' });
      } else {
        continue;
      }
      out.push({ keyId: String(entry.keyId), publicKey });
    } catch {
      // 손상된 키 한 개 때문에 전체 검증이 멈추지 않게 건너뛴다(다른 key_id 로 검증 시도).
    }
  }
  return out;
}

/**
 * 공개키 목록 조회 + 캐시.
 * - 기본 12시간 캐시, 조회 실패 시 마지막으로 성공한 목록을 계속 사용(콜백이 끊기지 않게).
 * - 캐시가 비어 있고 조회도 실패하면 검증 불가 → fail-closed.
 *
 * 콜드 스타트 보완 (2026-12-10)
 *  - 서버리스 함수가 새로 뜬 직후의 첫 조회는 DNS·TLS 준비가 덜 돼 한 번 실패할 수 있다.
 *    그때 곧바로 오프라인 사본으로 내려가면 첫 콜백만 `x-ssv-keys: fallback`이 되고,
 *    1초 뒤 재요청에서 `live`가 되는 현상이 실서버 교차 확인에서 관측됐다.
 *  - 그래서 (1) 한 요청 안에서 짧은 간격으로 재시도하고, (2) 함수 초기화 시점에 warm() 으로
 *    미리 받아 두고, (3) 그래도 실패하면 기존처럼 오프라인 사본으로 안전하게 폴백한다.
 *    (Google 서버 장애 시 폴백 동작은 그대로 유지 — 검증이 끊기지 않는 쪽을 우선한다)
 */
export function createVerifierKeyCache(options = {}) {
  const {
    url = VERIFIER_KEYS_URL,
    fetchImpl = globalThis.fetch,
    ttlMs = 12 * 60 * 60 * 1000,
    // 콜드 스타트에서 한 번 실패해도 재시도로 회복할 수 있게 시도 간 시간을 짧게 잡는다.
    timeoutMs = 2500,
    attempts = 2,
    retryDelayMs = 200,
    // 한 번 실패한 뒤 이 시간 동안은 재조회를 건너뛰고 사본을 쓴다(장애 중 콜백 폭주 시 지연 방지)
    failCooldownMs = 3000,
    now = () => Date.now(),
    // 원본 조회가 한 번도 성공하지 못한 환경(프록시·egress 제한·Google 장애)에서도 검증이 가능하도록
    // 마지막 수단으로 쓰는 오프라인 사본. 운영에서는 원본이 항상 우선이다.
    fallback = FALLBACK_VERIFIER_KEYS,
    onError = (err) => console.warn('[ssv] verifier-keys fetch failed:', err?.message ?? err),
  } = options;

  let cached = null; // { keys, fetchedAt }
  let lastError = null;
  let inflight = null;
  let lastAttempts = 0;
  let lastDurationMs = 0;
  let lastFailureAt = 0;

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  async function fetchOnce() {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      const res = await fetchImpl(url, { signal: controller?.signal, headers: { accept: 'application/json' } });
      if (!res?.ok) throw new Error(`KEYS_HTTP_${res?.status}`);
      const keys = parseVerifierKeys(await res.json());
      if (!keys.length) throw new Error('KEYS_EMPTY');
      return keys;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  /** 재시도를 포함한 조회. 모든 시도가 실패하면 마지막 오류를 던진다. */
  async function refresh() {
    const tries = Math.max(1, attempts);
    const startedAt = now();
    let lastErr = null;
    for (let i = 0; i < tries; i += 1) {
      lastAttempts = i + 1;
      try {
        const keys = await fetchOnce();
        lastDurationMs = now() - startedAt;
        return keys;
      } catch (err) {
        lastErr = err;
        if (i < tries - 1) await sleep(retryDelayMs);
      }
    }
    lastDurationMs = now() - startedAt;
    throw lastErr;
  }

  let fallbackParsed = null;
  const fallbackKeys = () => {
    if (!fallback?.length) return [];
    if (!fallbackParsed) fallbackParsed = parseVerifierKeys({ keys: fallback });
    return fallbackParsed;
  };

  const api = {
    async get() {
      if (cached && now() - cached.fetchedAt < ttlMs) return cached.keys;
      // 최근 실패 직후에는 다시 네트워크를 치지 않고 사본으로 진행(장애 중 지연·부하 방지)
      if (!cached && lastFailureAt && now() - lastFailureAt < failCooldownMs) return fallbackKeys();
      if (!inflight) {
        inflight = refresh()
          .then((keys) => {
            cached = { keys, fetchedAt: now() };
            lastError = null;
            return keys;
          })
          .finally(() => {
            inflight = null;
          });
      }
      try {
        return await inflight;
      } catch (err) {
        lastError = String(err?.message ?? err).slice(0, 120);
        lastFailureAt = now();
        onError(err);
        // 1순위: 마지막 성공 목록 → 2순위: 오프라인 사본 → 3순위: 없음(fail-closed)
        return cached?.keys ?? fallbackKeys();
      }
    },
    /** 마지막 원본 조회 실패 사유(진단용, 비밀 아님) */
    lastError() {
      return lastError;
    },
    /** 이 인스턴스가 원본 대신 사본 키로 검증 중인지(헬스체크·로그용) */
    usingFallback() {
      return !cached && fallbackKeys().length > 0;
    },
    /** 마지막 조회에서 실제로 시도한 횟수(진단용) */
    lastAttempts() {
      return lastAttempts;
    },
    /** 마지막 조회에 걸린 시간(ms, 진단용) — 타임아웃 조정 근거 */
    lastDurationMs() {
      return lastDurationMs;
    },
    /**
     * 키가 준비될 때까지 최대 timeoutMs 만큼 기다린다(콜드 스타트 첫 요청 진단·검증용).
     * 준비되면 true, 시간 안에 못 받으면 false — 실패해도 검증은 get() 이 폴백으로 이어간다.
     */
    async ready(timeoutMs = 1500) {
      if (cached) return true;
      let timer = null;
      const timeout = new Promise((resolve) => {
        timer = setTimeout(() => resolve(false), timeoutMs);
      });
      try {
        const ok = await Promise.race([api.get().then(() => cached !== null).catch(() => false), timeout]);
        return ok === true;
      } finally {
        if (timer) clearTimeout(timer);
      }
    },
    /**
     * 콜드 스타트 대비 예열: 응답을 기다리지 않고 조회를 시작해 둔다.
     * 함수 초기화 시 호출하면 첫 콜백이 도착하기 전에 캐시가 채워질 확률이 높아진다.
     * 실패는 조용히 무시한다(실제 검증 경로의 get() 이 재시도·폴백을 담당).
     */
    warm() {
      if (cached || inflight) return false;
      api.get().catch(() => {});
      return true;
    },
    /** 테스트용: 캐시 비우기 */
    clear() {
      cached = null;
      inflight = null;
      lastAttempts = 0;
      lastDurationMs = 0;
      lastFailureAt = 0;
    },
  };

  return api;
}

/**
 * ECDSA P-256 / SHA-256 서명 검증.
 * Google 은 DER 서명을 base64url 로 보낸다. DER 로 실패하면 raw(r||s) 로 한 번 더 시도한다.
 */
export async function verifySignature({ message, signature, keyId, getKeys }) {
  const keys = await getKeys();
  const match = keys.filter((k) => String(k.keyId) === String(keyId));
  if (!match.length) return false;
  const sig = decodeBase64Loose(signature);
  if (!sig.length) return false;
  const data = Buffer.from(message, 'utf8');
  for (const { publicKey } of match) {
    for (const dsaEncoding of ['der', 'ieee-p1363']) {
      try {
        if (cryptoVerify('sha256', data, { key: publicKey, dsaEncoding }, sig)) return true;
      } catch {
        // 키·서명 형식이 맞지 않으면 다음 인코딩 시도
      }
    }
  }
  return false;
}

export const SSV_REJECT = {
  MISSING_PARAMS: 'MISSING_PARAMS',
  CONSOLE_PROBE: 'CONSOLE_PROBE',
  BAD_SIGNATURE: 'BAD_SIGNATURE',
  UNKNOWN_KEY: 'UNKNOWN_KEY',
  KEYS_UNAVAILABLE: 'KEYS_UNAVAILABLE',
  EXPIRED: 'EXPIRED',
  FUTURE_TIMESTAMP: 'FUTURE_TIMESTAMP',
  AD_UNIT_MISMATCH: 'AD_UNIT_MISMATCH',
  REWARD_MISMATCH: 'REWARD_MISMATCH',
  INVALID_USER_ID: 'INVALID_USER_ID',
  INVALID_CUSTOM_DATA: 'INVALID_CUSTOM_DATA',
  DUPLICATE_TRANSACTION: 'DUPLICATE_TRANSACTION',
  STORE_ERROR: 'STORE_ERROR',
};

/**
 * AdMob 콘솔 「콜백 URL 설정 및 확인(Verify URL)」 도구가 보내는 테스트 콜백의 광고 단위.
 * 콘솔은 실제 Google 키로 서명한 요청을 아래 고정값으로 보내고 HTTP 200 만 확인한다
 * (2026-12-18 실측: ad_unit=1234567890 · transaction_id=123456789 · reward_item=Reward ·
 *  user-agent: Google-AdMob-Reward-Verification).
 */
export const ADMOB_CONSOLE_PROBE_AD_UNIT = '1234567890';

/** 콘솔 확인용 테스트 콜백인가 — 실제 지급 대상 거래는 우리 광고 단위 ID 로만 온다. */
export function isConsoleProbe(params) {
  return String(params?.ad_unit ?? '') === ADMOB_CONSOLE_PROBE_AD_UNIT;
}

/** 앱이 만든 기기 식별자(user_id) 형식 — UUID/짧은 토큰 */
export function isValidUserId(value) {
  return typeof value === 'string' && /^[A-Za-z0-9_.:-]{6,128}$/.test(value);
}

/**
 * SSV 콜백 1건 검증.
 *
 * deps:
 *  - expectedAdUnitId: 서버가 기대하는 보상형 광고 단위 ID
 *  - expectedRewardAmount?: AdMob 콘솔에 설정한 보상 개수(없으면 검사 생략)
 *  - getKeys: () => Promise<[{keyId, publicKey}]>
 *  - store: { add(record) => Promise<boolean>, get(id), has(id) }  (add 가 false 면 중복)
 *  - now, maxAgeMs, futureSkewMs
 *
 * 반환: { ok:true, params, record, duplicate:boolean } | { ok:false, reason }
 */
export async function verifySsvCallback(urlOrQuery, deps) {
  const { params, message } = parseSsvQuery(urlOrQuery);

  if (REQUIRED_PARAMS.some((k) => !params[k])) return { ok: false, reason: SSV_REJECT.MISSING_PARAMS };

  const now = deps.now ?? (() => Date.now());
  const currentMs = typeof now === 'function' ? now() : now;

  // 1) 서명
  if (!deps.getKeys) return { ok: false, reason: SSV_REJECT.KEYS_UNAVAILABLE };
  let keys = [];
  try {
    keys = await deps.getKeys();
  } catch {
    return { ok: false, reason: SSV_REJECT.KEYS_UNAVAILABLE };
  }
  if (!keys.length) return { ok: false, reason: SSV_REJECT.KEYS_UNAVAILABLE };
  if (!keys.some((k) => String(k.keyId) === String(params.key_id))) return { ok: false, reason: SSV_REJECT.UNKNOWN_KEY };

  let signatureOk = false;
  for (const candidate of candidateMessages(message, params)) {
    // eslint-disable-next-line no-await-in-loop
    if (await verifySignature({ message: candidate, signature: params.signature, keyId: params.key_id, getKeys: async () => keys })) {
      signatureOk = true;
      break;
    }
  }
  if (!signatureOk) return { ok: false, reason: SSV_REJECT.BAD_SIGNATURE };

  // 1-1) AdMob 콘솔의 '콜백 URL 확인' 테스트 요청 — 서명은 Google 실제 키로 유효하지만
  //      광고 단위가 고정 테스트 값이라 지급 대상이 아니다. 원장에 남기지 않고 200 만 돌려준다.
  if (isConsoleProbe(params)) return { ok: false, reason: SSV_REJECT.CONSOLE_PROBE };

  // 2) 시각 — 재전송 방지
  const ts = Number(params.timestamp);
  const maxAge = deps.maxAgeMs ?? DEFAULT_MAX_AGE_MS;
  const futureSkew = deps.futureSkewMs ?? DEFAULT_FUTURE_SKEW_MS;
  if (!Number.isFinite(ts) || ts <= 0) return { ok: false, reason: SSV_REJECT.EXPIRED };
  if (currentMs - ts > maxAge) return { ok: false, reason: SSV_REJECT.EXPIRED };
  if (ts - currentMs > futureSkew) return { ok: false, reason: SSV_REJECT.FUTURE_TIMESTAMP };

  // 3) 광고 단위 — 다른 앱·테스트 광고 단위 차단
  const expectedUnit = String(deps.expectedAdUnitId ?? '').trim();
  if (expectedUnit && String(params.ad_unit) !== expectedUnit) return { ok: false, reason: SSV_REJECT.AD_UNIT_MISMATCH };

  // 4) 보상 개수 — AdMob 콘솔 설정값과 다르면 거부
  if (deps.expectedRewardAmount !== undefined && deps.expectedRewardAmount !== null) {
    if (Number(params.reward_amount) !== Number(deps.expectedRewardAmount)) {
      return { ok: false, reason: SSV_REJECT.REWARD_MISMATCH };
    }
  }

  // 5) user_id / custom_data — 앱이 넘긴 값이 유효한지
  if (!params.user_id) return { ok: false, reason: SSV_REJECT.INVALID_USER_ID };
  if (!isValidUserId(params.user_id)) return { ok: false, reason: SSV_REJECT.INVALID_USER_ID };
  if (!params.custom_data || !ALLOWED_REWARD_KINDS.has(String(params.custom_data))) {
    return { ok: false, reason: SSV_REJECT.INVALID_CUSTOM_DATA };
  }

  const record = {
    transactionId: String(params.transaction_id),
    adUnit: String(params.ad_unit),
    rewardAmount: Number(params.reward_amount),
    rewardItem: String(params.reward_item),
    userId: String(params.user_id),
    customData: String(params.custom_data),
    timestamp: ts,
    verifiedAt: currentMs,
  };

  // 6) transaction_id 중복 — 서명·시각이 유효한 재전송은 '이미 처리됨'으로 200 응답(AdMob 재시도 중단)
  if (!deps.store) return { ok: true, params, record, duplicate: false };
  let inserted;
  try {
    inserted = await deps.store.add(record);
  } catch {
    return { ok: false, reason: SSV_REJECT.STORE_ERROR };
  }
  if (!inserted) return { ok: false, reason: SSV_REJECT.DUPLICATE_TRANSACTION };
  return { ok: true, params, record, duplicate: false };
}
