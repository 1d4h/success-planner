import { describe, it, expect } from 'vitest';
import handler, { kstParts } from '../time.js';

/**
 * /api/time — 외부 시간 API 대신 서버 시계를 같은 출처로 내주는 함수.
 * 2026-12-12: timeapi.io CORS 차단 오류의 대체 경로.
 */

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

async function call(method = 'GET') {
  const req = { method, headers: {} };
  const res = makeRes();
  await handler(req, res);
  return { status: res.statusCode, headers: res.headers, raw: res.body, json: (() => { try { return JSON.parse(res.body); } catch { return null; } })() };
}

describe('GET /api/time', () => {
  it('200 · 서버 시각(nowMs·iso·KST 날짜·시각)을 JSON 으로 준다', async () => {
    const before = Date.now();
    const { status, json } = await call('GET');
    const after = Date.now();
    expect(status).toBe(200);
    expect(json.ok).toBe(true);
    expect(json.nowMs).toBeGreaterThanOrEqual(before - 1000);
    expect(json.nowMs).toBeLessThanOrEqual(after + 1000);
    expect(new Date(json.iso).getTime()).toBe(json.nowMs);
    expect(json.timeZone).toBe('Asia/Seoul');
    expect(json.offsetMinutes).toBe(540);
    expect(json.kstDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(json.kstTime).toMatch(/^\d{2}:\d{2}:\d{2}$/);
  });

  it('시각 응답은 캐시하지 않는다(no-store) — 캐시되면 보정이 틀어진다', async () => {
    const { headers } = await call('GET');
    expect(headers['cache-control']).toBe('no-store');
    expect(headers['content-type']).toContain('application/json');
  });

  it('Android(Capacitor) 앱이 건너올 수 있게 오리진을 허용한다', async () => {
    const { headers, json } = await call('GET');
    expect(headers['access-control-allow-origin']).toBe('*');
    expect(headers['access-control-allow-methods']).toContain('GET');
    expect(json.ok).toBe(true);
  });

  it('HEAD 는 본문 없이 200', async () => {
    const { status, raw } = await call('HEAD');
    expect(status).toBe(200);
    expect(raw).toBe('');
  });

  it('OPTIONS 프리플라이트는 204', async () => {
    const { status } = await call('OPTIONS');
    expect(status).toBe(204);
  });

  it('GET·HEAD·OPTIONS 외에는 405', async () => {
    const { status, json } = await call('POST');
    expect(status).toBe(405);
    expect(json.ok).toBe(false);
    expect(json.code).toBe('METHOD_NOT_ALLOWED');
  });
});

describe('kstParts — 한국 날짜·시각', () => {
  it('UTC 15:30 은 다음 날 00:30 (KST, UTC+9)', () => {
    expect(kstParts(Date.parse('2026-12-11T15:30:00Z'))).toEqual({ kstDate: '2026-12-12', kstTime: '00:30:00' });
  });

  it('UTC 14:59:59 는 같은 날 23:59:59', () => {
    expect(kstParts(Date.parse('2026-12-12T14:59:59Z'))).toEqual({ kstDate: '2026-12-12', kstTime: '23:59:59' });
  });

  it('UTC 15:00:00 은 다음 날 00:00:00 (자정 경계)', () => {
    expect(kstParts(Date.parse('2026-12-12T15:00:00Z'))).toEqual({ kstDate: '2026-12-13', kstTime: '00:00:00' });
  });

  it('미라클 모닝 얼리버드 경계(05:00 KST)를 정확히 표시한다', () => {
    // 05:00 KST = 전날 20:00 UTC
    expect(kstParts(Date.parse('2026-12-11T20:00:00Z'))).toEqual({ kstDate: '2026-12-12', kstTime: '05:00:00' });
  });
});
