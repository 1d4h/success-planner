/**
 * SSV 거래 원장 저장소
 *
 * 목적은 두 가지다.
 *  1) transaction_id 중복 적립(리플레이) 차단 — 같은 광고 1회에 보상은 1번만
 *  2) 앱이 "이 광고 검증됐나?" 를 물을 수 있는 조회 창구(api/rewards/verify)
 *
 * 두 Vercel 함수(SSV 콜백 / 보상 확인)가 같은 원장을 봐야 하므로,
 * 영속 저장소가 필요하다. 환경변수가 없으면 프로세스 메모리 저장소로 동작한다
 * (같은 인스턴스 안에서만 유효 — 콜드 스타트 시 초기화. 운영 배포에는 Supabase 설정 권장).
 *
 * Supabase 설정(무료 티어, 기존 프로젝트 재사용 가능):
 *   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY  +  supabase/admob_ssv_events.sql 로 테이블 생성
 */

/** 메모리 저장소 — 테스트·로컬·비상용 */
export function createMemoryStore(options = {}) {
  const { ttlMs = 48 * 60 * 60 * 1000, maxEntries = 5000, now = () => Date.now() } = options;
  const rows = new Map(); // transactionId -> record

  function prune() {
    const cutoff = now() - ttlMs;
    for (const [key, value] of rows) {
      if (value.verifiedAt < cutoff) rows.delete(key);
    }
    while (rows.size > maxEntries) {
      const oldest = rows.keys().next().value;
      if (oldest === undefined) break;
      rows.delete(oldest);
    }
  }

  return {
    kind: 'memory',
    async add(record) {
      prune();
      if (rows.has(record.transactionId)) return false;
      rows.set(record.transactionId, { ...record });
      return true;
    },
    async get(transactionId) {
      const row = rows.get(transactionId);
      if (!row) return null;
      if (row.verifiedAt < now() - ttlMs) {
        rows.delete(transactionId);
        return null;
      }
      return { ...row };
    },
    async has(transactionId) {
      return (await this.get(transactionId)) !== null;
    },
    size() {
      return rows.size;
    },
  };
}

const TABLE = 'admob_ssv_events';

/** Supabase REST(PostgREST) 저장소 — service role 키는 서버 환경변수에만 둔다. */
export function createSupabaseStore(options) {
  const url = String(options.url ?? '').replace(/\/$/, '');
  const key = String(options.key ?? '');
  const { fetchImpl = globalThis.fetch, table = TABLE } = options;
  if (!url || !key) throw new Error('SUPABASE_STORE_CONFIG_MISSING');

  const headers = {
    apikey: key,
    authorization: `Bearer ${key}`,
    'content-type': 'application/json',
    accept: 'application/json',
  };

  const toRow = (record) => ({
    transaction_id: record.transactionId,
    ad_unit: record.adUnit,
    reward_amount: record.rewardAmount,
    reward_item: record.rewardItem,
    user_id: record.userId,
    custom_data: record.customData,
    ad_timestamp: record.timestamp,
    verified_at: new Date(record.verifiedAt).toISOString(),
  });

  const fromRow = (row) =>
    row
      ? {
          transactionId: row.transaction_id,
          adUnit: row.ad_unit,
          rewardAmount: row.reward_amount,
          rewardItem: row.reward_item,
          userId: row.user_id,
          customData: row.custom_data,
          timestamp: Number(row.ad_timestamp),
          verifiedAt: new Date(row.verified_at).getTime(),
        }
      : null;

  return {
    kind: 'supabase',
    async add(record) {
      const res = await fetchImpl(`${url}/rest/v1/${table}?on_conflict=transaction_id`, {
        method: 'POST',
        headers: { ...headers, prefer: 'resolution=ignore-duplicates,return=representation' },
        body: JSON.stringify(toRow(record)),
      });
      if (!res.ok) throw new Error(`SUPABASE_${res.status}`);
      const rows = await res.json();
      // ignore-duplicates 로 충돌을 무시하면 빈 배열이 온다 → 이미 처리된 거래
      return Array.isArray(rows) && rows.length > 0;
    },
    async get(transactionId) {
      const res = await fetchImpl(
        `${url}/rest/v1/${table}?transaction_id=eq.${encodeURIComponent(transactionId)}&select=*&limit=1`,
        { headers }
      );
      if (!res.ok) throw new Error(`SUPABASE_${res.status}`);
      const rows = await res.json();
      return Array.isArray(rows) && rows.length ? fromRow(rows[0]) : null;
    },
    async has(transactionId) {
      return (await this.get(transactionId)) !== null;
    },
  };
}

/**
 * 환경변수에 맞는 저장소를 만든다.
 * - Supabase 설정이 있으면 Supabase, 없으면 메모리.
 * - 저장소 생성 실패는 서버를 죽이지 않고 메모리로 폴백(로그만 남김).
 */
export function createStoreFromEnv(env = {}, logger = console) {
  if (env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY) {
    try {
      return createSupabaseStore({ url: env.SUPABASE_URL, key: env.SUPABASE_SERVICE_ROLE_KEY });
    } catch (err) {
      logger?.warn?.('[ssv] Supabase 저장소 생성 실패, 메모리 저장소로 폴백:', err?.message ?? err);
    }
  }
  return createMemoryStore();
}
