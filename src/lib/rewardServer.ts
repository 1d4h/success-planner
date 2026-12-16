/**
 * 보상 지급 서버 검증 (AdMob SSV) — 인터페이스 & 스텁
 *
 * ⛔⛔ 브라우저 단독 적립 금지 ⛔⛔
 *  - 브라우저/앱 코드는 조작 가능하다. "광고 다 봤음" 신호만으로 포인트(=앱 내 혜택 가치)를
 *    확정하면 콘솔 한 줄로 무한 적립이 가능하다.
 *  - 실서비스에서는 아래 verifySsvCallback() 을 **서버**(예: Cloudflare Worker / Supabase Edge
 *    Function)에서 실행하고, 서버 DB 의 포인트 원장에만 적립한다. 클라이언트는 결과를 조회할 뿐.
 *  - 서명 검증 공개키 URL·기대 광고단위 등은 서버 환경변수로 관리한다(비밀 아님이지만 고정값 금지).
 *    예) ADMOB_SSV_KEYS_URL=https://www.gstatic.com/admob/reward/verifier-keys.json
 *        ADMOB_REWARDED_AD_UNIT_ID=..., ADMOB_REWARD_AMOUNT=...
 *  - 자세한 항목은 docs/ssv-verification.md 참고.
 *
 * 현재 저장소에는 서버가 없으므로, 웹 시뮬레이션/테스트 광고에 한해 "로컬 데모 적립"만 허용하고
 * 화면에 '서버 미검증' 경고를 표시한다. 실광고(isTesting=false)는 서버 없이는 절대 적립하지 않는다.
 */

import type { RewardVerification } from './adMissions';
import type { RewardedAdResult } from './admob';

// ───────────────────────── 서버 측: SSV 콜백 검증 ─────────────────────────

/** AdMob 이 SSV 콜백 URL 에 붙여 보내는 쿼리 파라미터. */
export interface SsvParams {
  ad_network: string;
  ad_unit: string;
  custom_data?: string;
  key_id: string;
  reward_amount: string;
  reward_item: string;
  signature: string;
  timestamp: string; // epoch ms
  transaction_id: string;
  user_id?: string;
}

export type SsvFailReason =
  | 'MISSING_PARAMS'
  | 'BAD_SIGNATURE'
  | 'SIGNATURE_NOT_IMPLEMENTED'
  | 'EXPIRED'
  | 'FUTURE_TIMESTAMP'
  | 'AD_UNIT_MISMATCH'
  | 'REWARD_MISMATCH'
  | 'DUPLICATE_TRANSACTION';

export type SsvResult = { ok: true; params: SsvParams } | { ok: false; reason: SsvFailReason };

export interface SsvVerifierDeps {
  /**
   * 서명 검증: message(= signature 앞까지의 원본 쿼리 문자열)를 key_id 의 ECDSA(P-256, SHA-256)
   * 공개키로 검증. 공개키는 ADMOB_SSV_KEYS_URL 에서 받아 캐시한다.
   * 기본값은 "미구현 → 항상 실패"(fail-closed).
   */
  verifySignature?: (message: string, signatureB64Url: string, keyId: string) => Promise<boolean>;
  /** 서버 DB 에서 transaction_id 사용 여부 조회 (UNIQUE 제약 권장) */
  isTransactionUsed: (transactionId: string) => Promise<boolean>;
  expectedAdUnitId: string; // env ADMOB_REWARDED_AD_UNIT_ID
  expectedRewardAmount?: number; // env ADMOB_REWARD_AMOUNT
  maxAgeMs?: number; // 기본 1시간
  now?: number;
}

const REQUIRED: (keyof SsvParams)[] = ['ad_network', 'ad_unit', 'key_id', 'reward_amount', 'reward_item', 'signature', 'timestamp', 'transaction_id'];

/** 콜백 URL(또는 쿼리 문자열) 파싱. 서명 대상 message 는 '&signature=' 앞부분 원문이다. */
export function parseSsvQuery(urlOrQuery: string): { params: Partial<SsvParams>; message: string } {
  const query = urlOrQuery.includes('?') ? urlOrQuery.slice(urlOrQuery.indexOf('?') + 1) : urlOrQuery;
  const sigIdx = query.indexOf('&signature=');
  const message = sigIdx >= 0 ? query.slice(0, sigIdx) : query;
  const params: Record<string, string> = {};
  new URLSearchParams(query).forEach((v, k) => {
    params[k] = v;
  });
  return { params: params as Partial<SsvParams>, message };
}

const notImplementedSignature = async () => {
  // TODO(server): WebCrypto(crypto.subtle.verify ECDSA P-256/SHA-256) 또는 Google 의
  //   Tink 라이브러리로 구현. DER 서명 → raw(r||s) 변환 필요. 구현 전에는 항상 실패.
  throw new Error('SIGNATURE_NOT_IMPLEMENTED');
};

/** 서버에서 SSV 콜백 1건을 검증. 하나라도 실패하면 지급하지 않는다(fail-closed). */
export async function verifySsvCallback(urlOrQuery: string, deps: SsvVerifierDeps): Promise<SsvResult> {
  const { params, message } = parseSsvQuery(urlOrQuery);
  if (REQUIRED.some((k) => !params[k])) return { ok: false, reason: 'MISSING_PARAMS' };
  const p = params as SsvParams;

  // 1) 서명
  try {
    const valid = await (deps.verifySignature ?? notImplementedSignature)(message, p.signature, p.key_id);
    if (!valid) return { ok: false, reason: 'BAD_SIGNATURE' };
  } catch {
    return { ok: false, reason: deps.verifySignature ? 'BAD_SIGNATURE' : 'SIGNATURE_NOT_IMPLEMENTED' };
  }

  // 2) timestamp (재전송 공격 방지)
  const now = deps.now ?? Date.now();
  const ts = Number(p.timestamp);
  const maxAge = deps.maxAgeMs ?? 60 * 60 * 1000;
  if (!Number.isFinite(ts) || now - ts > maxAge) return { ok: false, reason: 'EXPIRED' };
  if (ts - now > 5 * 60 * 1000) return { ok: false, reason: 'FUTURE_TIMESTAMP' };

  // 3) 광고 단위 / 보상 금액
  if (p.ad_unit !== deps.expectedAdUnitId && !deps.expectedAdUnitId.endsWith(`/${p.ad_unit}`)) {
    return { ok: false, reason: 'AD_UNIT_MISMATCH' };
  }
  if (deps.expectedRewardAmount !== undefined && Number(p.reward_amount) !== deps.expectedRewardAmount) {
    return { ok: false, reason: 'REWARD_MISMATCH' };
  }

  // 4) transaction_id 중복
  if (await deps.isTransactionUsed(p.transaction_id)) return { ok: false, reason: 'DUPLICATE_TRANSACTION' };

  // 통과 → 서버는 (transaction_id UNIQUE) INSERT 와 포인트 적립을 한 트랜잭션으로 처리할 것
  return { ok: true, params: p };
}

// ───────────────────────── 클라이언트 측: 지급 확인 요청 ─────────────────────────

export interface GrantRequestOptions {
  /** 보상 서버 주소(env VITE_REWARD_SERVER_URL). 없으면 로컬 데모 모드. */
  serverUrl?: string;
  /** 로컬 데모 적립 허용(env VITE_REWARD_LOCAL_DEMO !== 'false'). 실광고에는 적용되지 않음. */
  allowLocalDemo?: boolean;
  fetchImpl?: typeof fetch;
  kind: string;
  /** SSV 콜백 도착을 기다리는 재조회 횟수(기본 4회 · 0.8초 간격) */
  pollAttempts?: number;
  pollDelayMs?: number;
  /** 테스트용 sleep 주입 */
  sleepImpl?: (ms: number) => Promise<void>;
  /** 검증 전체(재조회 포함) 제한 시간. 기본 REWARD_GRANT_TIMEOUT_MS. 넘기면 reason 'TIMEOUT'(미지급). */
  timeoutMs?: number;
}

/** 보상 확인(서버 조회) 전체 제한 시간 — 이 시간을 넘기면 '검증 중'에서 빠져나와 미지급으로 끝낸다. */
export const REWARD_GRANT_TIMEOUT_MS = 9_000;

class GrantTimeoutError extends Error {
  constructor() {
    super('REWARD_GRANT_TIMEOUT');
  }
}

/**
 * AbortController 로 남은 시간만큼만 기다린다. fetch 구현이 signal 을 무시해도
 * 타이머가 먼저 끝나면 GrantTimeoutError 로 빠져나온다(무한 대기 방지).
 */
function withDeadline<T>(deadline: number, run: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const remaining = deadline - Date.now();
  if (remaining <= 0) return Promise.reject(new GrantTimeoutError());
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new GrantTimeoutError());
    }, remaining);
  });
  return Promise.race([run(controller.signal), timeout]).finally(() => clearTimeout(timer));
}

const env = (): Record<string, string | undefined> => {
  try {
    return ((import.meta as unknown as { env?: Record<string, string> }).env ?? {}) as Record<string, string | undefined>;
  } catch {
    return {};
  }
};

export const LOCAL_DEMO_WARNING = '데모 모드: 서버 검증 없이 이 기기에만 적립됩니다. 실서비스 전 SSV 서버 검증이 필요합니다.';

/**
 * 광고 시청 결과에 대해 보상 지급 가능 여부를 확인한다.
 *  - serverUrl 있음: 서버가 SSV 콜백을 받아 검증했는지 조회 → granted===true 일 때만 ok
 *  - serverUrl 없음: 테스트/시뮬레이션 광고에 한해 local-demo 로 ok (경고 표시용 mode)
 *  - 그 외: ok=false (미지급)
 */
export async function requestRewardGrant(ad: RewardedAdResult, opts: GrantRequestOptions): Promise<RewardVerification> {
  if (ad.outcome !== 'rewarded') return { ok: false, reason: 'AD_NOT_COMPLETED' };
  const e = env();
  const serverUrl = opts.serverUrl ?? e.VITE_REWARD_SERVER_URL;
  const allowLocalDemo = opts.allowLocalDemo ?? e.VITE_REWARD_LOCAL_DEMO !== 'false';

  if (serverUrl) {
    const endpoint = `${serverUrl.replace(/\/$/, '')}/rewards/verify`;
    const attempts = Math.max(1, opts.pollAttempts ?? 4);
    const delay = opts.pollDelayMs ?? 800;
    const sleep = opts.sleepImpl ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
    const deadline = Date.now() + Math.max(0, opts.timeoutMs ?? REWARD_GRANT_TIMEOUT_MS);
    const timedOut: RewardVerification = { ok: false, mode: 'server', reason: 'TIMEOUT' };
    let last: RewardVerification = { ok: false, mode: 'server', reason: 'PENDING' };

    for (let attempt = 0; attempt < attempts; attempt += 1) {
      try {
        // 요청과 응답 본문 읽기를 모두 같은 제한 시간 안에 묶는다.
        const body = await withDeadline(deadline, async (signal) => {
          const res = await (opts.fetchImpl ?? fetch)(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              transactionId: ad.transactionId,
              kind: opts.kind,
              userId: ad.userId,
              adUnitId: ad.adUnitId,
            }),
            signal,
          });
          if (!res.ok) return { httpStatus: res.status };
          return (await res.json()) as { granted?: boolean; reason?: string };
        });
        if ('httpStatus' in body) return { ok: false, mode: 'server', reason: `HTTP_${body.httpStatus}` };
        if (body.granted === true) return { ok: true, mode: 'server' };
        last = { ok: false, mode: 'server', reason: body.reason ?? 'NOT_GRANTED' };
      } catch (err) {
        if (err instanceof GrantTimeoutError) return timedOut;
        return { ok: false, mode: 'server', reason: 'NETWORK_ERROR' };
      }
      // SSV 콜백이 아직 도착하지 않은 경우(PENDING)만 기다렸다 다시 묻는다.
      // 그 밖의 사유(종류·사용자 불일치 등)는 재시도해도 결과가 같다.
      if (last.reason !== 'PENDING') return last;
      if (attempt < attempts - 1) {
        // 대기 후 다시 물어도 제한 시간을 넘긴다면 더 기다리지 않는다.
        if (Date.now() + delay >= deadline) return timedOut;
        await sleep(delay);
      }
    }
    return last;
  }

  if (allowLocalDemo && ad.isTesting) {
    if (typeof console !== 'undefined') console.warn(`[reward] ${LOCAL_DEMO_WARNING}`);
    return { ok: true, mode: 'local-demo' };
  }
  return { ok: false, reason: 'SERVER_NOT_CONFIGURED' };
}
