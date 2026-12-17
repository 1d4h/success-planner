/**
 * AdMob SSV(Server-Side Verification) 콜백 — `GET /api/admob-ssv`
 *
 * AdMob 콘솔 → 앱 → 광고 단위 → 서버 측 확인(SSV) URL 에 이 주소를 등록한다.
 *    https://success-planner-sand.vercel.app/api/admob-ssv
 *
 * 응답 규칙
 *  - 200 : 서명·시각·광고단위·user_id/custom_data 검증 통과(원장 기록) 또는 이미 처리된 거래
 *  - 400 : 검증 실패(서명 위조·만료·광고단위 불일치 등) — 지급하지 않는다
 *  - 500 : 키 조회·원장 저장 실패 — AdMob 이 재시도할 수 있게 5xx 로 응답
 */
import { DEFAULT_MAX_AGE_MS, SSV_REJECT, VERIFIER_KEYS_URL, createVerifierKeyCache, verifySsvCallback } from './_lib/ssv.js';
import { getStore } from './_lib/runtime.js';

export const DEFAULT_REWARDED_AD_UNIT_ID = 'ca-app-pub-7511857276293910/8042760985';

let keyCache = createVerifierKeyCache({ url: process.env.ADMOB_SSV_KEYS_URL || VERIFIER_KEYS_URL });

// 콜드 스타트 예열: 함수 인스턴스가 뜨는 즉시 Google 공개키 조회를 시작해 둔다.
// (첫 콜백이 fallback 키로 처리되던 문제 — 첫 요청에서도 live 조회가 되도록)
// 실패해도 조용히 넘어가고, 실제 검증은 get() 이 재시도·오프라인 사본 폴백으로 처리한다.
keyCache.warm?.();

/** 테스트용: Google 공개키 조회 없이 검증 흐름을 확인할 때 */
export function __setKeyCacheForTest(cache) {
  keyCache = cache;
}

function send(res, status, body) {
  res.statusCode = status;
  res.setHeader('content-type', 'text/plain; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  // 운영 진단용: Google 공개키 원본을 읽었는지(live) 비상 사본을 썼는지(fallback)
  const usingFallback = typeof keyCache.usingFallback === 'function' && keyCache.usingFallback();
  res.setHeader('x-ssv-keys', usingFallback ? 'fallback' : 'live');
  const keyErr = typeof keyCache.lastError === 'function' ? keyCache.lastError() : null;
  if (usingFallback && keyErr) res.setHeader('x-ssv-keys-error', keyErr);
  if (typeof keyCache.lastAttempts === 'function') res.setHeader('x-ssv-keys-attempts', String(keyCache.lastAttempts()));
  res.end(body);
}

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('allow', 'GET, HEAD');
    return send(res, 405, 'METHOD_NOT_ALLOWED');
  }

  const env = process.env;
  const url = req.url ?? '';

  // 콜드 스타트 보완: 이 인스턴스가 아직 Google 공개키를 받지 못했다면 짧게 기다린다.
  // (warm() 이 함수 초기화 때 시작해 두므로 보통 수십 ms 안에 끝난다. 실패하면 사본으로 진행)
  if (typeof keyCache.ready === 'function') {
    try {
      await keyCache.ready(1500);
    } catch {
      // 대기 실패는 무시 — 아래 검증이 재시도·사본 폴백을 담당한다
    }
  }
  const query = url.includes('?') ? url.slice(url.indexOf('?') + 1) : '';

  const expectedAdUnitId = env.ADMOB_REWARDED_AD_UNIT_ID || DEFAULT_REWARDED_AD_UNIT_ID;
  const rewardAmountEnv = env.ADMOB_REWARD_AMOUNT;

  let result;
  try {
    result = await verifySsvCallback(query, {
      expectedAdUnitId,
      expectedRewardAmount: rewardAmountEnv === undefined || rewardAmountEnv === '' ? undefined : Number(rewardAmountEnv),
      getKeys: () => keyCache.get(),
      store: getStore(env),
      maxAgeMs: env.ADMOB_SSV_MAX_AGE_MS ? Number(env.ADMOB_SSV_MAX_AGE_MS) : DEFAULT_MAX_AGE_MS,
    });
  } catch (err) {
    console.error('[ssv] unexpected error', err?.message ?? err);
    return send(res, 500, 'ERROR');
  }

  if (result.ok) {
    if (typeof keyCache.usingFallback === 'function' && keyCache.usingFallback()) {
      console.warn(JSON.stringify({
        evt: 'ssv_keys_fallback',
        note: 'Google 공개키 원본 조회 실패 — 오프라인 사본으로 검증',
        attempts: typeof keyCache.lastAttempts === 'function' ? keyCache.lastAttempts() : undefined,
        error: typeof keyCache.lastError === 'function' ? keyCache.lastError() : undefined,
      }));
    }
    console.log(
      JSON.stringify({
        evt: 'ssv_ok',
        transactionId: result.record.transactionId,
        userId: result.record.userId,
        kind: result.record.customData,
        adUnit: result.record.adUnit,
        rewardAmount: result.record.rewardAmount,
      })
    );
    return send(res, 200, 'OK');
  }

  console.warn(JSON.stringify({ evt: 'ssv_reject', reason: result.reason }));

  // AdMob 콘솔의 '콜백 URL 확인' 요청 — 지급 없이 200(등록 검증 통과용)
  if (result.reason === SSV_REJECT.CONSOLE_PROBE) {
    console.log(JSON.stringify({ evt: 'ssv_console_probe', adUnit: '1234567890', note: 'AdMob 콘솔 URL 확인 요청 — 지급하지 않음' }));
    return send(res, 200, 'PROBE_OK');
  }

  // 중복은 "이미 지급 처리된 거래"이므로 200 — AdMob 재시도를 멈춘다(멱등).
  if (result.reason === SSV_REJECT.DUPLICATE_TRANSACTION) return send(res, 200, 'DUPLICATE');
  // 인프라 실패는 재시도 가치가 있다.
  if (result.reason === SSV_REJECT.KEYS_UNAVAILABLE || result.reason === SSV_REJECT.STORE_ERROR) {
    return send(res, 500, result.reason);
  }
  return send(res, 400, result.reason);
}
