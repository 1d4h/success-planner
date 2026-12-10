/**
 * 계정 삭제 — `POST /api/account/delete`
 *
 * 왜 서버를 거치나
 *  - Supabase 계정(auth.users)을 지우려면 service_role 키가 필요하고, 그 키는 절대 브라우저 번들에 넣을 수 없다.
 *  - 그래서 앱은 로그인 토큰만 보내고, 서버가 (1) 토큰으로 본인 확인 → (2) 동기화 기록 삭제 → (3) 계정 삭제 를 한다.
 *
 * 요청: Authorization: Bearer <로그인 access token>, body { confirm: "DELETE" }
 * 응답: { deleted: true } | { deleted: false, code, message }
 *
 * 되돌릴 수 없는 동작이므로:
 *  - 본문의 confirm 값이 정확히 "DELETE" 일 때만 실행한다(실수·오작동 방지)
 *  - 토큰이 유효하지 않으면 아무것도 지우지 않는다
 */
const REQUIRED_ENV = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'];

function cors(res) {
  res.setHeader('access-control-allow-origin', '*');
  res.setHeader('access-control-allow-methods', 'POST, OPTIONS');
  res.setHeader('access-control-allow-headers', 'authorization, content-type');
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

function bearer(req) {
  const raw = req.headers?.authorization || req.headers?.Authorization || '';
  const match = String(raw).match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : '';
}

export default async function handler(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    return res.end();
  }
  if (req.method !== 'POST') {
    res.setHeader('allow', 'POST, OPTIONS');
    return json(res, 405, { deleted: false, code: 'METHOD_NOT_ALLOWED' });
  }

  const env = process.env || {};
  if (REQUIRED_ENV.some((key) => !env[key])) {
    return json(res, 503, { deleted: false, code: 'NOT_CONFIGURED' });
  }
  const base = String(env.SUPABASE_URL).replace(/\/+$/, '');
  const serviceKey = String(env.SUPABASE_SERVICE_ROLE_KEY);

  const token = bearer(req);
  if (!token) return json(res, 401, { deleted: false, code: 'SESSION_EXPIRED' });

  const body = await readBody(req);
  if (!body || body.confirm !== 'DELETE') {
    return json(res, 400, { deleted: false, code: 'CONFIRM_REQUIRED' });
  }

  const serviceHeaders = {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
  };

  // 1) 토큰으로 본인 확인 — 클라이언트가 보낸 user id 를 믿지 않는다
  let user;
  try {
    const who = await fetch(`${base}/auth/v1/user`, {
      headers: { ...serviceHeaders, Authorization: `Bearer ${token}` },
    });
    if (who.status !== 200) return json(res, 401, { deleted: false, code: 'SESSION_EXPIRED' });
    user = await who.json();
  } catch {
    return json(res, 502, { deleted: false, code: 'NETWORK' });
  }
  const userId = String(user?.id || '');
  if (!userId) return json(res, 401, { deleted: false, code: 'SESSION_EXPIRED' });

  try {
    // 2) 동기화 기록 삭제 (계정 FK 가 ON DELETE CASCADE 이지만 명시적으로 한 번 더 지운다)
    await fetch(`${base}/rest/v1/user_app_state?user_id=eq.${encodeURIComponent(userId)}`, {
      method: 'DELETE',
      headers: serviceHeaders,
    });

    // 3) 계정 삭제
    const del = await fetch(`${base}/auth/v1/admin/users/${encodeURIComponent(userId)}`, {
      method: 'DELETE',
      headers: serviceHeaders,
    });
    if (del.status !== 200 && del.status !== 204) {
      return json(res, 502, { deleted: false, code: 'DELETE_FAILED' });
    }
  } catch {
    return json(res, 502, { deleted: false, code: 'NETWORK' });
  }

  return json(res, 200, { deleted: true, message: '계정과 기록을 삭제했습니다.' });
}
