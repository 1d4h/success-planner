/**
 * 보상 지급 확인 — `POST /api/rewards/verify`
 *
 * 앱은 광고 시청 직후 이 엔드포인트로 "그 광고가 서버 검증(SSV)까지 통과했는지" 묻는다.
 *  요청: { transactionId, kind, userId?, adUnitId? }
 *  응답: { granted: true, rewardAmount, verifiedAt } | { granted: false, reason }
 *
 * ⚠️ 이 엔드포인트는 '조회'만 한다. 포인트 적립(원장 쓰기)은 SSV 콜백(api/admob-ssv.js)에서만 일어난다.
 *    클라이언트가 보낸 금액·종류를 신뢰해 적립하지 않는다.
 *
 * CORS: Capacitor 앱의 웹뷰 오리진은 https://localhost(androidScheme) 이므로 허용 헤더가 필요하다.
 */
import { getStore } from '../_lib/runtime.js';

function cors(res) {
  res.setHeader('access-control-allow-origin', '*');
  res.setHeader('access-control-allow-methods', 'POST, OPTIONS');
  res.setHeader('access-control-allow-headers', 'content-type');
  res.setHeader('access-control-max-age', '86400');
}

function json(res, status, body) {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(JSON.stringify(body));
}

async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export default async function handler(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    return res.end();
  }
  if (req.method !== 'POST') {
    res.setHeader('allow', 'POST, OPTIONS');
    return json(res, 405, { granted: false, reason: 'METHOD_NOT_ALLOWED' });
  }

  const body = await readBody(req);
  if (!body || typeof body !== 'object') return json(res, 400, { granted: false, reason: 'BAD_JSON' });

  const transactionId = String(body.transactionId ?? '').trim();
  const kind = String(body.kind ?? '').trim();
  const userId = body.userId === undefined ? undefined : String(body.userId).trim();
  if (!transactionId || !kind) return json(res, 400, { granted: false, reason: 'MISSING_PARAMS' });

  let record;
  try {
    record = await getStore(process.env).get(transactionId);
  } catch (err) {
    console.error('[rewards] store error', err?.message ?? err);
    return json(res, 503, { granted: false, reason: 'STORE_UNAVAILABLE' });
  }

  // SSV 콜백이 아직 도착하지 않았을 수 있다 → 앱은 잠시 뒤 다시 물어본다(PENDING).
  if (!record) return json(res, 200, { granted: false, reason: 'PENDING' });

  if (record.customData !== kind) return json(res, 200, { granted: false, reason: 'KIND_MISMATCH' });
  if (userId && record.userId !== userId) return json(res, 200, { granted: false, reason: 'USER_MISMATCH' });
  if (body.adUnitId && String(body.adUnitId) !== record.adUnit) {
    return json(res, 200, { granted: false, reason: 'AD_UNIT_MISMATCH' });
  }

  return json(res, 200, {
    granted: true,
    transactionId: record.transactionId,
    kind: record.customData,
    rewardAmount: record.rewardAmount,
    verifiedAt: record.verifiedAt,
  });
}
