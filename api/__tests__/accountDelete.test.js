import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import handler from '../account/delete.js';

function makeRes() {
  return {
    statusCode: 0,
    headers: {},
    body: '',
    setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
    end(body) { this.body = body ?? ''; },
  };
}

async function call({ method = 'POST', body = { confirm: 'DELETE' }, token = 'user-token' } = {}) {
  const req = { method, body, headers: token ? { authorization: `Bearer ${token}` } : {} };
  const res = makeRes();
  await handler(req, res);
  return { status: res.statusCode, json: (() => { try { return JSON.parse(res.body); } catch { return null; } })() };
}

const originalEnv = { ...process.env };

beforeEach(() => {
  process.env.SUPABASE_URL = 'https://demo.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-key';
});

afterEach(() => {
  process.env = { ...originalEnv };
  vi.unstubAllGlobals();
});

function stubFetch(handlers) {
  const calls = [];
  vi.stubGlobal('fetch', vi.fn(async (url, init = {}) => {
    calls.push({ url, method: init.method || 'GET', headers: init.headers || {} });
    const match = handlers.find((h) => url.includes(h.match));
    if (!match) return { status: 404, json: async () => ({}) };
    return { status: match.status, json: async () => match.body ?? {} };
  }));
  return calls;
}

describe('POST /api/account/delete', () => {
  it('환경변수가 없으면 503 (아무것도 지우지 않는다)', async () => {
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    const calls = stubFetch([]);
    const res = await call();
    expect(res.status).toBe(503);
    expect(res.json.code).toBe('NOT_CONFIGURED');
    expect(calls).toHaveLength(0);
  });

  it('토큰이 없으면 401', async () => {
    stubFetch([]);
    const res = await call({ token: '' });
    expect(res.status).toBe(401);
  });

  it('confirm 값이 없으면 400 (오작동 방지)', async () => {
    const calls = stubFetch([]);
    const res = await call({ body: {} });
    expect(res.status).toBe(400);
    expect(res.json.code).toBe('CONFIRM_REQUIRED');
    expect(calls).toHaveLength(0);
  });

  it('토큰이 만료됐으면 401 이고 기록을 건드리지 않는다', async () => {
    const calls = stubFetch([{ match: '/auth/v1/user', status: 401 }]);
    const res = await call();
    expect(res.status).toBe(401);
    expect(res.json.code).toBe('SESSION_EXPIRED');
    expect(calls.filter((c) => c.method === 'DELETE')).toHaveLength(0);
  });

  it('본인 확인 후 동기화 기록과 계정을 지운다', async () => {
    const calls = stubFetch([
      { match: '/auth/v1/user', status: 200, body: { id: 'user-9', email: 'me@example.com' } },
      { match: '/rest/v1/user_app_state', status: 204 },
      { match: '/auth/v1/admin/users/user-9', status: 200 },
    ]);
    const res = await call();
    expect(res.status).toBe(200);
    expect(res.json.deleted).toBe(true);

    const deletes = calls.filter((c) => c.method === 'DELETE').map((c) => c.url);
    expect(deletes[0]).toContain('/rest/v1/user_app_state?user_id=eq.user-9');
    expect(deletes[1]).toContain('/auth/v1/admin/users/user-9');
    // 본인 확인은 사용자 토큰으로, 삭제는 service_role 로
    expect(calls[0].headers.Authorization).toBe('Bearer user-token');
    expect(calls[1].headers.Authorization).toBe('Bearer service-key');
  });

  it('계정 삭제가 실패하면 DELETE_FAILED 를 돌려준다', async () => {
    stubFetch([
      { match: '/auth/v1/user', status: 200, body: { id: 'user-9' } },
      { match: '/rest/v1/user_app_state', status: 204 },
      { match: '/auth/v1/admin/users/user-9', status: 500 },
    ]);
    const res = await call();
    expect(res.status).toBe(502);
    expect(res.json.code).toBe('DELETE_FAILED');
  });

  it('GET 은 405', async () => {
    const res = await call({ method: 'GET' });
    expect(res.status).toBe(405);
  });
});
