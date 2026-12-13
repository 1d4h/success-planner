import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import {
  SERVER_TIME_PATH,
  computeTimeOffset,
  confirmServerTimeForCheckIn,
  fetchServerTime,
  readServerNowMs,
} from '../serverTime';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');

/**
 * 서버 시각 동기화 — `/api/time` 한 곳만 부른다.
 * 2026-12-12 timeapi.io CORS 차단 오류의 대체 경로라, "외부 시간 API 를 다시 부르지 않는지"도 고정한다.
 */
describe('computeTimeOffset', () => {
  it('서버가 3초 빠르면 +3000', () => {
    expect(computeTimeOffset(1_000_000 + 3000, 1_000_000)).toBe(3000);
  });

  it('서버가 3초 느리면 −3000', () => {
    expect(computeTimeOffset(1_000_000 - 3000, 1_000_000)).toBe(-3000);
  });

  it('숫자가 아니거나 0 이하이면 null(보정하지 않음)', () => {
    expect(computeTimeOffset(undefined, 1)).toBeNull();
    expect(computeTimeOffset(NaN, 1)).toBeNull();
    expect(computeTimeOffset(Infinity, 1)).toBeNull();
    expect(computeTimeOffset('abc', 1)).toBeNull();
    expect(computeTimeOffset(0, 1)).toBeNull();
    expect(computeTimeOffset(1, 0)).toBeNull();
  });
});

describe('readServerNowMs', () => {
  it('nowMs 를 우선 읽는다', () => {
    expect(readServerNowMs({ nowMs: 1_765_000_000_000 })).toBe(1_765_000_000_000);
  });

  it('nowMs 가 없으면 iso 문자열을 읽는다', () => {
    expect(readServerNowMs({ iso: '2026-12-12T07:00:00.000Z' })).toBe(Date.parse('2026-12-12T07:00:00.000Z'));
  });

  it('예전 timeapi.io 형식(dateTime)도 안전하게 읽는다', () => {
    expect(readServerNowMs({ dateTime: '2026-12-12T16:00:00' })).toBe(Date.parse('2026-12-12T16:00:00'));
  });

  it('읽을 값이 없으면 null', () => {
    expect(readServerNowMs(null)).toBeNull();
    expect(readServerNowMs({})).toBeNull();
    expect(readServerNowMs({ nowMs: 'abc' })).toBeNull();
    expect(readServerNowMs({ iso: 'not-a-date' })).toBeNull();
  });
});

describe('fetchServerTime', () => {
  const localNowMs = 1_765_000_000_000;

  it('성공하면 source=server 와 오차(ms)를 돌려준다', async () => {
    const calls: string[] = [];
    const fetchImpl = (async (url: string) => {
      calls.push(url);
      return { ok: true, json: async () => ({ ok: true, nowMs: localNowMs + 2500, kstDate: '2026-12-12' }) } as any;
    }) as any;
    const sync = await fetchServerTime({ fetchImpl, url: 'https://example.test/api/time', localNowMs });
    expect(sync).toEqual({ offsetMs: 2500, source: 'server', kstDate: '2026-12-12' });
    expect(calls).toEqual(['https://example.test/api/time']);
  });

  it('기본 주소는 같은 출처의 /api/time 이다', async () => {
    let seen = '';
    const fetchImpl = (async (url: string) => {
      seen = url;
      return { ok: true, json: async () => ({ nowMs: localNowMs }) } as any;
    }) as any;
    await fetchServerTime({ fetchImpl, localNowMs });
    expect(seen.endsWith(SERVER_TIME_PATH)).toBe(true);
  });

  it('응답이 실패(4xx·5xx)면 기기 시각으로 폴백한다(오차 0)', async () => {
    const fetchImpl = (async () => ({ ok: false, status: 500, json: async () => ({}) }) as any) as any;
    await expect(fetchServerTime({ fetchImpl, url: 'https://example.test/api/time', localNowMs }))
      .resolves.toEqual({ offsetMs: 0, source: 'device' });
  });

  it('네트워크 오류·JSON 깨짐도 조용히 폴백한다', async () => {
    const throws = (async () => { throw new TypeError('Failed to fetch'); }) as any;
    await expect(fetchServerTime({ fetchImpl: throws, url: 'https://example.test/api/time', localNowMs }))
      .resolves.toEqual({ offsetMs: 0, source: 'device' });

    const badJson = (async () => ({ ok: true, json: async () => { throw new SyntaxError('bad'); } }) as any) as any;
    await expect(fetchServerTime({ fetchImpl: badJson, url: 'https://example.test/api/time', localNowMs }))
      .resolves.toEqual({ offsetMs: 0, source: 'device' });
  });

  it('응답에 시각이 없으면 폴백한다', async () => {
    const fetchImpl = (async () => ({ ok: true, json: async () => ({ ok: true }) }) as any) as any;
    await expect(fetchServerTime({ fetchImpl, url: 'https://example.test/api/time', localNowMs }))
      .resolves.toEqual({ offsetMs: 0, source: 'device' });
  });

  it('응답이 늦으면 타임아웃 뒤 폴백한다', async () => {
    const fetchImpl = (() => new Promise(() => {})) as any;
    await expect(fetchServerTime({ fetchImpl, url: 'https://example.test/api/time', localNowMs, timeoutMs: 30 }))
      .resolves.toEqual({ offsetMs: 0, source: 'device' });
  });

  it('fetch 자체가 없으면(구형 환경) 폴백한다', async () => {
    const original = globalThis.fetch;
    // @ts-expect-error 테스트용 제거
    delete globalThis.fetch;
    try {
      await expect(fetchServerTime({ localNowMs })).resolves.toEqual({ offsetMs: 0, source: 'device' });
    } finally {
      globalThis.fetch = original;
    }
  });
});

describe('confirmServerTimeForCheckIn — 모닝 인증 서버 시각 게이트', () => {
  const localNowMs = 1_765_000_000_000;
  const url = 'https://example.test/api/time';

  it('서버 시각을 확인하면 ok:true 와 오차를 돌려준다', async () => {
    const fetchImpl = (async () => ({ ok: true, json: async () => ({ nowMs: localNowMs + 1200 }) }) as any) as any;
    await expect(confirmServerTimeForCheckIn({ fetchImpl, url, localNowMs }))
      .resolves.toEqual({ ok: true, offsetMs: 1200, source: 'server' });
  });

  it('네트워크 오류·5xx·타임아웃이면 ok:false — 기기 시각으로 판정하지 않는다', async () => {
    const throws = (async () => { throw new TypeError('Failed to fetch'); }) as any;
    await expect(confirmServerTimeForCheckIn({ fetchImpl: throws, url, localNowMs }))
      .resolves.toEqual({ ok: false, offsetMs: 0, source: 'unavailable' });

    const fail500 = (async () => ({ ok: false, status: 500, json: async () => ({}) }) as any) as any;
    await expect(confirmServerTimeForCheckIn({ fetchImpl: fail500, url, localNowMs }))
      .resolves.toEqual({ ok: false, offsetMs: 0, source: 'unavailable' });

    const hang = (() => new Promise(() => {})) as any;
    await expect(confirmServerTimeForCheckIn({ fetchImpl: hang, url, localNowMs, timeoutMs: 30 }))
      .resolves.toEqual({ ok: false, offsetMs: 0, source: 'unavailable' });
  });

  it('응답에 시각이 없으면 ok:false', async () => {
    const fetchImpl = (async () => ({ ok: true, json: async () => ({ ok: true }) }) as any) as any;
    await expect(confirmServerTimeForCheckIn({ fetchImpl, url, localNowMs }))
      .resolves.toEqual({ ok: false, offsetMs: 0, source: 'unavailable' });
  });
});

describe('앱 코드가 외부 시간 API 를 다시 부르지 않는다 (2026-12-12 CORS 회귀 방지)', () => {
  it('App.jsx 에 worldtimeapi.org·timeapi.io 직접 호출이 없다', () => {
    const app = readFileSync(resolve(root, 'src/App.jsx'), 'utf8');
    expect(app).not.toContain('https://worldtimeapi.org');
    expect(app).not.toContain('https://timeapi.io');
    expect(app).toContain('fetchServerTime');
  });

  it('serverTime.ts 는 /api/time 만 부른다', () => {
    const lib = readFileSync(resolve(root, 'src/lib/serverTime.ts'), 'utf8');
    expect(lib).toContain("SERVER_TIME_PATH = '/api/time'");
    expect(lib).not.toContain('https://worldtimeapi.org');
    expect(lib).not.toContain('https://timeapi.io');
  });
});
