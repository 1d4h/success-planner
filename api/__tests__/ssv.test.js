import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { generateKeyPairSync, sign as cryptoSign } from 'node:crypto';
import {
  ALLOWED_REWARD_KINDS,
  ADMOB_CONSOLE_PROBE_AD_UNIT,
  candidateMessages,
  SSV_REJECT,
  createVerifierKeyCache,
  parseSsvQuery,
  parseVerifierKeys,
  verifySsvCallback,
} from '../_lib/ssv.js';
import { createMemoryStore, createSupabaseStore } from '../_lib/store.js';
import { __setStoreForTest, __resetStoreForTest } from '../_lib/runtime.js';
import ssvHandler, { __setKeyCacheForTest } from '../admob-ssv.js';
import verifyHandler from '../rewards/verify.js';

const AD_UNIT = 'ca-app-pub-7511857276293910/8042760985';

// ── 테스트용 EC P-256 키 쌍 (Google verifier-keys.json 과 같은 형식) ──
const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const PUBLIC_DER_BASE64 = publicKey.export({ format: 'der', type: 'spki' }).toString('base64');
const TEST_KEY_ID = 3335741209;

const b64url = (buf) => Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

const getKeys = async () => parseVerifierKeys({ keys: [{ keyId: TEST_KEY_ID, base64: PUBLIC_DER_BASE64 }] });

/** 서명 대상 = `&signature=` 앞까지의 원본 쿼리 문자열 */
function makeQuery(overrides = {}, options = {}) {
  const params = {
    ad_network: '5450213213286189855',
    ad_unit: AD_UNIT,
    custom_data: 'mission',
    key_id: String(TEST_KEY_ID),
    reward_amount: '1',
    reward_item: 'point',
    timestamp: String(options.now ?? Date.now()),
    transaction_id: `tx_${Math.random().toString(36).slice(2)}`,
    user_id: 'd_6f1c2a34-8d9b-4a11-9c1e-2b3f4a5c6d7e',
    ...overrides,
  };
  const message = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null)
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join('&');
  const signature = options.badSignature
    ? 'AAAA' + Buffer.from('forged').toString('base64')
    : b64url(cryptoSign('sha256', Buffer.from(message, 'utf8'), { key: privateKey, dsaEncoding: 'der' }));
  return `${message}&signature=${signature}`;
}

function makeRes() {
  return {
    statusCode: 0,
    headers: {},
    body: '',
    setHeader(k, v) {
      this.headers[k.toLowerCase()] = v;
    },
    end(body) {
      this.body = body ?? '';
    },
  };
}

async function callSsv(query, method = 'GET') {
  const req = { method, url: `/api/admob-ssv?${query}`, headers: {} };
  const res = makeRes();
  await ssvHandler(req, res);
  return res;
}

async function callVerify(body, method = 'POST') {
  const req = { method, body, headers: {} };
  const res = makeRes();
  await verifyHandler(req, res);
  return res;
}

const originalEnv = { ...process.env };

beforeEach(() => {
  __setStoreForTest(createMemoryStore());
  __setKeyCacheForTest({ get: getKeys });
});

afterEach(() => {
  __resetStoreForTest();
  process.env = { ...originalEnv };
});

describe('parseSsvQuery', () => {
  it('signature 앞부분만 서명 원문(message)으로 남긴다', () => {
    const { params, message } = parseSsvQuery('https://x.app/api/admob-ssv?a=1&b=2&signature=SIG');
    expect(message).toBe('a=1&b=2');
    expect(params.signature).toBe('SIG');
    expect(params.a).toBe('1');
  });

  it('물음표 없는 쿼리 문자열도 처리한다', () => {
    const { params, message } = parseSsvQuery('a=1&signature=SIG');
    expect(message).toBe('a=1');
    expect(params.signature).toBe('SIG');
  });
});

describe('parseVerifierKeys', () => {
  it('Google 실제 응답처럼 base64 와 pem 이 함께 와도 키를 읽는다', () => {
    const keys = parseVerifierKeys({
      keys: [
        {
          keyId: TEST_KEY_ID,
          base64: PUBLIC_DER_BASE64,
          pem: publicKey.export({ format: 'pem', type: 'spki' }),
        },
      ],
    });
    expect(keys.map((k) => k.keyId)).toEqual([String(TEST_KEY_ID)]);
  });

  it('keyId 와 공개키를 읽고, 손상 항목은 건너뛴다', () => {
    const keys = parseVerifierKeys({
      keys: [
        { keyId: 1, base64: PUBLIC_DER_BASE64 },
        { keyId: 2, base64: 'not-a-key' },
        { keyId: 3, pem: publicKey.export({ format: 'pem', type: 'spki' }) },
      ],
    });
    expect(keys.map((k) => k.keyId)).toEqual(['1', '3']);
  });
});

describe('createVerifierKeyCache', () => {
  it('TTL 안에서는 다시 조회하지 않고, 조회 실패 시 이전 목록을 유지한다', async () => {
    let calls = 0;
    let clock = 0;
    const cache = createVerifierKeyCache({
      fetchImpl: async () => {
        calls += 1;
        if (calls > 1) throw new Error('network down');
        return { ok: true, json: async () => ({ keys: [{ keyId: TEST_KEY_ID, base64: PUBLIC_DER_BASE64 }] }) };
      },
      ttlMs: 1000,
      now: () => clock,
      attempts: 1, // 이 테스트는 재시도 횟수가 아니라 TTL·마지막 성공 목록 유지를 본다
    });
    expect((await cache.get()).length).toBe(1);
    expect(calls).toBe(1);
    clock = 5000; // TTL 만료
    // TTL 만료 후 조회가 실패해도 마지막 성공 목록으로 검증을 이어간다
    expect((await cache.get()).length).toBe(1);
    expect(calls).toBe(2);
  });

  it('한 번도 성공하지 못하면 오프라인 사본 키로 검증을 이어간다', async () => {
    const cache = createVerifierKeyCache({ fetchImpl: async () => { throw new Error('offline'); }, onError: () => {} });
    const keys = await cache.get();
    expect(keys.length).toBeGreaterThan(0);
    expect(cache.usingFallback()).toBe(true);
  });

  it('콜드 스타트 첫 조회 실패는 같은 요청 안에서 재시도해 live 키로 회복한다', async () => {
    let calls = 0;
    const cache = createVerifierKeyCache({
      fetchImpl: async () => {
        calls += 1;
        if (calls === 1) throw new Error('fetch failed (cold start)');
        return { ok: true, json: async () => ({ keys: [{ keyId: TEST_KEY_ID, base64: PUBLIC_DER_BASE64 }] }) };
      },
      retryDelayMs: 0,
      onError: () => {},
    });
    expect((await cache.get()).length).toBe(1);
    expect(calls).toBe(2);
    expect(cache.lastAttempts()).toBe(2);
    expect(cache.usingFallback()).toBe(false);
    expect(cache.lastError()).toBe(null);
  });

  it('ready() 는 준비되는 즉시 true — 콜드 스타트 첫 요청도 live 키로 처리', async () => {
    const cache = createVerifierKeyCache({
      fetchImpl: async () => {
        await new Promise((r) => setTimeout(r, 30));
        return { ok: true, json: async () => ({ keys: [{ keyId: TEST_KEY_ID, base64: PUBLIC_DER_BASE64 }] }) };
      },
      onError: () => {},
    });
    expect(await cache.ready(1000)).toBe(true);
    expect(cache.usingFallback()).toBe(false);
  });

  it('ready() 는 시간 안에 못 받으면 false, 이후 get() 은 사본으로 진행한다(재조회 폭주 방지)', async () => {
    let calls = 0;
    const cache = createVerifierKeyCache({
      // 응답이 오지 않아 abort 될 때까지 매달린 요청(네트워크 지연)
      fetchImpl: (_url, opts) => {
        calls += 1;
        return new Promise((_resolve, reject) => {
          opts?.signal?.addEventListener('abort', () => reject(new Error('This operation was aborted')));
        });
      },
      timeoutMs: 50,
      attempts: 1,
      onError: () => {},
    });
    expect(await cache.ready(60)).toBe(false);
    const keys = await cache.get(); // 실패 직후 쿨다운 — 같은 실패를 반복하지 않는다
    expect(keys.length).toBeGreaterThan(0);
    expect(cache.usingFallback()).toBe(true);
    expect(calls).toBe(1);
  });

  it('warm() 은 기다리지 않고 조회를 시작해 두고, 이후 get() 이 그 결과를 쓴다', async () => {
    let calls = 0;
    const cache = createVerifierKeyCache({
      fetchImpl: async () => {
        calls += 1;
        return { ok: true, json: async () => ({ keys: [{ keyId: TEST_KEY_ID, base64: PUBLIC_DER_BASE64 }] }) };
      },
      onError: () => {},
    });
    expect(cache.warm()).toBe(true);
    expect((await cache.get()).length).toBe(1);
    expect(calls).toBe(1); // warm 이 시작한 조회(inflight)에 합류 — 중복 조회 없음
    expect(cache.usingFallback()).toBe(false);
  });

  it('사본도 없으면 빈 배열(검증 불가 → fail-closed)', async () => {
    const cache = createVerifierKeyCache({
      fetchImpl: async () => { throw new Error('offline'); },
      fallback: [],
      onError: () => {},
    });
    expect(await cache.get()).toEqual([]);
  });
});

describe('verifySsvCallback', () => {
  const deps = () => ({
    expectedAdUnitId: AD_UNIT,
    expectedRewardAmount: 1,
    getKeys,
    store: createMemoryStore(),
  });

  it('정상 콜백은 통과하고 원장에 기록한다', async () => {
    const query = makeQuery();
    const store = createMemoryStore();
    const result = await verifySsvCallback(query, { ...deps(), store });
    expect(result.ok).toBe(true);
    expect(result.record.customData).toBe('mission');
    expect(result.record.userId).toMatch(/^d_/);
    expect(await store.has(result.record.transactionId)).toBe(true);
  });

  it('서명이 변조되면 BAD_SIGNATURE 로 거부한다', async () => {
    const query = makeQuery({}, { badSignature: true });
    const result = await verifySsvCallback(query, deps());
    expect(result).toEqual({ ok: false, reason: SSV_REJECT.BAD_SIGNATURE });
  });

  it('서명 후 파라미터를 바꾸면 BAD_SIGNATURE 로 거부한다', async () => {
    const query = makeQuery({ custom_data: 'weekly-bonus' });
    const tampered = query.replace('custom_data=weekly-bonus', 'custom_data=mission');
    const result = await verifySsvCallback(tampered, deps());
    expect(result).toEqual({ ok: false, reason: SSV_REJECT.BAD_SIGNATURE });
  });

  it('플랫폼이 쿼리를 디코드해도(서명 원문이 재인코딩 형태여도) 검증에 성공한다', async () => {
    // Google 이 URL 인코딩한 원문으로 서명했는데, 프록시가 디코드해서 넘겨준 상황을 흉내낸다.
    const encoded = makeQuery(); // ad_unit 이 %2F 로 인코딩된 원문
    const decoded = encoded.replace('%2F', '/');
    const result = await verifySsvCallback(decoded, deps());
    expect(result.ok).toBe(true);
  });

  it('candidateMessages 는 원문과 재조립 문자열 두 후보를 준다', () => {
    const { params, message } = parseSsvQuery('a=1&ad_unit=x%2Fy&signature=S');
    const list = candidateMessages(message, params);
    expect(list).toEqual(['a=1&ad_unit=x%2Fy']);
    const { params: p2, message: m2 } = parseSsvQuery('a=1&ad_unit=x/y&signature=S');
    expect(candidateMessages(m2, p2)).toEqual(['a=1&ad_unit=x/y', 'a=1&ad_unit=x%2Fy']);
  });

  it('모르는 key_id 는 UNKNOWN_KEY', async () => {
    const result = await verifySsvCallback(makeQuery({ key_id: '999' }), deps());
    expect(result).toEqual({ ok: false, reason: SSV_REJECT.UNKNOWN_KEY });
  });

  it('공개키를 못 받아오면 KEYS_UNAVAILABLE(지급하지 않음)', async () => {
    const result = await verifySsvCallback(makeQuery(), { ...deps(), getKeys: async () => [] });
    expect(result).toEqual({ ok: false, reason: SSV_REJECT.KEYS_UNAVAILABLE });
  });

  it('필수 파라미터가 빠지면 MISSING_PARAMS', async () => {
    const result = await verifySsvCallback(makeQuery({ ad_unit: undefined }), deps());
    expect(result).toEqual({ ok: false, reason: SSV_REJECT.MISSING_PARAMS });
  });

  it('1시간이 지난 콜백은 EXPIRED (재전송 방지)', async () => {
    const twoHoursAgo = Date.now() - 2 * 60 * 60 * 1000;
    const result = await verifySsvCallback(makeQuery({}, { now: twoHoursAgo }), deps());
    expect(result).toEqual({ ok: false, reason: SSV_REJECT.EXPIRED });
  });

  it('미래 시각(5분 초과) 콜백은 FUTURE_TIMESTAMP', async () => {
    const future = Date.now() + 10 * 60 * 1000;
    const result = await verifySsvCallback(makeQuery({}, { now: future }), deps());
    expect(result).toEqual({ ok: false, reason: SSV_REJECT.FUTURE_TIMESTAMP });
  });

  it('광고 단위가 다르면 AD_UNIT_MISMATCH (다른 앱·테스트 광고 차단)', async () => {
    const result = await verifySsvCallback(makeQuery({ ad_unit: 'ca-app-pub-3940256099942544/5224354917' }), deps());
    expect(result).toEqual({ ok: false, reason: SSV_REJECT.AD_UNIT_MISMATCH });
  });

  it('AdMob 콘솔 URL 확인 요청(테스트 광고 단위 1234567890)은 CONSOLE_PROBE — 지급 대상 아님', async () => {
    const store = createMemoryStore();
    const result = await verifySsvCallback(
      makeQuery({ ad_unit: ADMOB_CONSOLE_PROBE_AD_UNIT, transaction_id: '123456789', reward_item: 'Reward' }),
      { ...deps(), store }
    );
    expect(result).toEqual({ ok: false, reason: SSV_REJECT.CONSOLE_PROBE });
    expect(store.size()).toBe(0);
  });

  it('보상 개수가 콘솔 설정과 다르면 REWARD_MISMATCH', async () => {
    const result = await verifySsvCallback(makeQuery({ reward_amount: '999' }), deps());
    expect(result).toEqual({ ok: false, reason: SSV_REJECT.REWARD_MISMATCH });
  });

  it('user_id 가 없거나 형식이 이상하면 INVALID_USER_ID', async () => {
    expect(await verifySsvCallback(makeQuery({ user_id: '' }), deps())).toEqual({ ok: false, reason: SSV_REJECT.INVALID_USER_ID });
    expect(await verifySsvCallback(makeQuery({ user_id: 'a b<c>' }), deps())).toEqual({ ok: false, reason: SSV_REJECT.INVALID_USER_ID });
  });

  it('custom_data 가 허용된 보상 종류가 아니면 INVALID_CUSTOM_DATA', async () => {
    const result = await verifySsvCallback(makeQuery({ custom_data: 'free-money' }), deps());
    expect(result).toEqual({ ok: false, reason: SSV_REJECT.INVALID_CUSTOM_DATA });
  });

  it('모든 허용 종류(mission·morning·weekly-bonus 등)는 통과한다', async () => {
    for (const kind of ALLOWED_REWARD_KINDS) {
      const result = await verifySsvCallback(makeQuery({ custom_data: kind }), deps());
      expect(result.ok).toBe(true);
    }
  });

  it('같은 transaction_id 재전송은 DUPLICATE_TRANSACTION — 두 번째는 적립되지 않는다', async () => {
    const query = makeQuery();
    const store = createMemoryStore();
    expect((await verifySsvCallback(query, { ...deps(), store })).ok).toBe(true);
    expect(await verifySsvCallback(query, { ...deps(), store })).toEqual({
      ok: false,
      reason: SSV_REJECT.DUPLICATE_TRANSACTION,
    });
    expect(store.size()).toBe(1);
  });

  it('저장소 오류는 STORE_ERROR(적립하지 않음)', async () => {
    const result = await verifySsvCallback(makeQuery(), {
      ...deps(),
      store: { add: async () => { throw new Error('db down'); } },
    });
    expect(result).toEqual({ ok: false, reason: SSV_REJECT.STORE_ERROR });
  });
});

describe('GET /api/admob-ssv 핸들러', () => {
  it('정상 콜백에 200 OK', async () => {
    const res = await callSsv(makeQuery());
    expect(res.statusCode).toBe(200);
    expect(res.body).toBe('OK');
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('위조 서명은 400, 같은 거래 재전송은 200 DUPLICATE', async () => {
    const bad = await callSsv(makeQuery({}, { badSignature: true }));
    expect(bad.statusCode).toBe(400);
    expect(bad.body).toBe('BAD_SIGNATURE');

    const query = makeQuery();
    expect((await callSsv(query)).body).toBe('OK');
    const again = await callSsv(query);
    expect(again.statusCode).toBe(200);
    expect(again.body).toBe('DUPLICATE');
  });

  it('GET/HEAD 외 메서드는 405', async () => {
    const res = await callSsv(makeQuery(), 'POST');
    expect(res.statusCode).toBe(405);
    expect(res.headers['allow']).toBe('GET, HEAD');
  });

  it('광고 단위 환경변수를 바꾸면 그 값과 다른 콜백은 거부된다', async () => {
    process.env.ADMOB_REWARDED_AD_UNIT_ID = 'ca-app-pub-3940256099942544/5224354917';
    const res = await callSsv(makeQuery());
    expect(res.statusCode).toBe(400);
    expect(res.body).toBe('AD_UNIT_MISMATCH');
  });

  it('콘솔 URL 확인 요청은 200 PROBE_OK (원장에 기록하지 않는다)', async () => {
    const store = createMemoryStore();
    __setStoreForTest(store);
    const res = await callSsv(makeQuery({ ad_unit: ADMOB_CONSOLE_PROBE_AD_UNIT, transaction_id: '123456789' }));
    expect(res.statusCode).toBe(200);
    expect(res.body).toBe('PROBE_OK');
    expect(store.size()).toBe(0);
  });
});

describe('POST /api/rewards/verify 핸들러', () => {
  it('SSV 전에는 PENDING(미지급), 검증 후에는 granted:true', async () => {
    const query = makeQuery();
    const { params } = parseSsvQuery(query);

    const pending = await callVerify({ transactionId: params.transaction_id, kind: 'mission' });
    expect(pending.statusCode).toBe(200);
    expect(JSON.parse(pending.body)).toEqual({ granted: false, reason: 'PENDING' });

    await callSsv(query);

    const granted = await callVerify({ transactionId: params.transaction_id, kind: 'mission', userId: params.user_id });
    expect(granted.statusCode).toBe(200);
    const body = JSON.parse(granted.body);
    expect(body.granted).toBe(true);
    expect(body.kind).toBe('mission');
    expect(body.rewardAmount).toBe(1);
    expect(granted.headers['access-control-allow-origin']).toBe('*');
  });

  it('앱이 신고한 종류가 SSV 기록과 다르면 KIND_MISMATCH', async () => {
    const query = makeQuery();
    const { params } = parseSsvQuery(query);
    await callSsv(query);
    const res = await callVerify({ transactionId: params.transaction_id, kind: 'weekly-bonus' });
    expect(JSON.parse(res.body)).toEqual({ granted: false, reason: 'KIND_MISMATCH' });
  });

  it('다른 사용자(user_id)가 남의 거래로 적립을 요청하면 USER_MISMATCH', async () => {
    const query = makeQuery();
    const { params } = parseSsvQuery(query);
    await callSsv(query);
    const res = await callVerify({ transactionId: params.transaction_id, kind: 'mission', userId: 'd_someone-else-1234' });
    expect(JSON.parse(res.body)).toEqual({ granted: false, reason: 'USER_MISMATCH' });
  });

  it('필수 값 누락은 400, OPTIONS 는 204(CORS 프리플라이트)', async () => {
    expect((await callVerify({ transactionId: 'tx_x' })).statusCode).toBe(400);
    const res = await callVerify({}, 'OPTIONS');
    expect(res.statusCode).toBe(204);
    expect(res.headers['access-control-allow-methods']).toContain('POST');
  });
});

describe('Supabase 저장소 (REST 계약)', () => {
  it('on_conflict=transaction_id 로 넣고, 충돌(빈 배열)은 중복으로 처리한다', async () => {
    const calls = [];
    let duplicate = false;
    const store = createSupabaseStore({
      url: 'https://example.supabase.co',
      key: 'service-key',
      fetchImpl: async (url, init) => {
        calls.push({ url, init });
        if (init.method === 'POST') {
          return { ok: true, json: async () => (duplicate ? [] : [{ transaction_id: 'tx_1' }]) };
        }
        return { ok: true, json: async () => (duplicate ? [{ transaction_id: 'tx_1', custom_data: 'mission' }] : []) };
      },
    });
    const record = {
      transactionId: 'tx_1',
      adUnit: AD_UNIT,
      rewardAmount: 1,
      rewardItem: 'point',
      userId: 'd_user-1234',
      customData: 'mission',
      timestamp: Date.now(),
      verifiedAt: Date.now(),
    };
    expect(await store.add(record)).toBe(true);
    expect(calls[0].url).toContain('/rest/v1/admob_ssv_events?on_conflict=transaction_id');
    expect(calls[0].init.headers.prefer).toContain('ignore-duplicates');
    expect(calls[0].init.headers.authorization).toBe('Bearer service-key');

    duplicate = true;
    expect(await store.add(record)).toBe(false);
    const found = await store.get('tx_1');
    expect(found.customData).toBe('mission');
  });
});
