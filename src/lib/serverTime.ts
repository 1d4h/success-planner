/**
 * 서버 기준 시각 동기화 — 앱 서버(Vercel 함수 /api/time)와의 오차만 계산한다.
 *
 * 왜 필요한가
 *  - 미라클 모닝 인증은 05:00~08:00(KST) 창에서만 열리므로, 기기 시계를 그대로 믿으면
 *    시계를 돌려 적립 창을 여는 것이 쉽다. 그래서 서버 시각과의 오차를 보정한다.
 *  - 예전에는 브라우저가 worldtimeapi.org → timeapi.io 를 직접 불렀지만,
 *    worldtimeapi.org 는 응답하지 않고 timeapi.io 는 CORS 헤더가 없어
 *    늘 콘솔 CORS 오류만 남기고 실패했다(2026-12-12 점검).
 *  - 이제 같은 출처의 `/api/time`(서버 시계)만 부른다. 실패하면 기기 시각을 그대로 쓴다.
 *
 * 원칙
 *  - 보정값은 "지금 이 순간"의 차이일 뿐이므로 저장하지 않는다(앱을 열 때마다 다시 잰다).
 *  - 실패는 조용히 기기 시각으로 폴백한다 — 사용자에게 오류를 띄우지 않고, 콘솔도 더럽히지 않는다.
 *  - 시간 값이 이상하면(숫자 아님·무한대) 보정하지 않는다.
 */
import { apiUrl } from './appBaseUrl';

export const SERVER_TIME_PATH = '/api/time';
/** 서버가 느리거나 막혀도 앱 시작이 늘어지지 않게 짧게 기다린다. */
export const SERVER_TIME_TIMEOUT_MS = 5000;

export interface ServerTimeSync {
  /** 서버 시각 − 기기 시각(ms). 서버를 못 읽었으면 0(기기 시각 그대로). */
  offsetMs: number;
  source: 'server' | 'device';
  /** 서버가 알려 준 한국 날짜 YYYY-MM-DD(진단용) */
  kstDate?: string;
}

const DEVICE_ONLY: ServerTimeSync = { offsetMs: 0, source: 'device' };

/** 서버 시각 − 기기 시각. 계산할 수 없으면 null. */
export function computeTimeOffset(serverNowMs: unknown, localNowMs: unknown): number | null {
  const server = Number(serverNowMs);
  const local = Number(localNowMs);
  if (!Number.isFinite(server) || !Number.isFinite(local) || server <= 0 || local <= 0) return null;
  const offset = server - local;
  return Number.isFinite(offset) ? offset : null;
}

/** 서버 응답에서 시각(ms)을 꺼낸다. nowMs 를 우선하고, 없으면 ISO 문자열을 읽는다. */
export function readServerNowMs(body: any): number | null {
  if (!body || typeof body !== 'object') return null;
  const direct = Number(body.nowMs);
  if (Number.isFinite(direct) && direct > 0) return direct;
  const iso = typeof body.iso === 'string' ? Date.parse(body.iso) : NaN;
  if (Number.isFinite(iso) && iso > 0) return iso;
  // 예전 timeapi.io 형식(dateTime)도 읽어 둔다 — 서버 교체 중 응답이 섞여도 안전하게.
  const dateTime = typeof body.dateTime === 'string' ? Date.parse(body.dateTime) : NaN;
  if (Number.isFinite(dateTime) && dateTime > 0) return dateTime;
  return null;
}

export interface FetchServerTimeOptions {
  fetchImpl?: typeof fetch;
  url?: string;
  /** 기기 현재 시각(ms) — 테스트에서 고정한다. */
  localNowMs?: number;
  timeoutMs?: number;
}

/**
 * 서버 시각을 한 번 읽어 오차를 돌려준다. 실패하면 `{ offsetMs: 0, source: 'device' }`.
 * 네트워크 오류·타임아웃·비정상 응답 모두 조용히 기기 시각으로 폴백한다.
 */
export async function fetchServerTime(options: FetchServerTimeOptions = {}): Promise<ServerTimeSync> {
  const fetchImpl = options.fetchImpl || (typeof fetch === 'function' ? fetch : null);
  if (!fetchImpl) return DEVICE_ONLY;

  const url = options.url || apiUrl(SERVER_TIME_PATH);
  const timeoutMs = Number.isFinite(options.timeoutMs) ? Number(options.timeoutMs) : SERVER_TIME_TIMEOUT_MS;
  const localNowMs = Number.isFinite(options.localNowMs) ? Number(options.localNowMs) : Date.now();

  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  let timer: any = null;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      try {
        controller?.abort();
      } catch {
        // abort 실패는 무시 — 아래 reject 로 폴백한다
      }
      reject(new Error('SERVER_TIME_TIMEOUT'));
    }, timeoutMs);
  });

  try {
    const request = (async () => {
      const res = await fetchImpl(url, {
        method: 'GET',
        cache: 'no-store',
        headers: { accept: 'application/json' },
        signal: controller?.signal,
      });
      if (!res || !res.ok) return null;
      try {
        return await res.json();
      } catch {
        return null;
      }
    })();
    const body = await Promise.race([request, timeout]);
    const serverNowMs = readServerNowMs(body);
    if (serverNowMs == null) return DEVICE_ONLY;
    const offsetMs = computeTimeOffset(serverNowMs, localNowMs);
    if (offsetMs == null) return DEVICE_ONLY;
    return { offsetMs, source: 'server', kstDate: typeof body?.kstDate === 'string' ? body.kstDate : undefined };
  } catch {
    return DEVICE_ONLY;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * 모닝 인증용 서버 시각 게이트 — 인증을 받기 직전에 `/api/time` 을 새로 확인한다.
 *
 *  - 성공(`source:'server'`)일 때만 `ok:true` 와 그 오차를 돌려준다.
 *  - 실패·타임아웃·오프라인이면 `ok:false`. 이때는 기기 시각으로 판정하지 않고
 *    호출부가 인증을 보류한다(기기 시계를 05~06시로 돌려 적립 창을 여는 것을 막는다).
 *  - 오차는 "지금 이 순간"의 차이라 매번 새로 잰다 — 앱을 연 뒤 기기 시계를 바꿔도
 *    인증 시점의 서버 시각으로 판정된다.
 */
export interface CheckInTimeGate {
  ok: boolean;
  /** 판정에 쓰는 오차(ms). `ok:false` 이면 0(사용하지 않는다). */
  offsetMs: number;
  source: 'server' | 'unavailable';
}

export async function confirmServerTimeForCheckIn(
  options: FetchServerTimeOptions = {}
): Promise<CheckInTimeGate> {
  const sync = await fetchServerTime(options);
  if (sync.source === 'server' && Number.isFinite(sync.offsetMs)) {
    return { ok: true, offsetMs: sync.offsetMs, source: 'server' };
  }
  return { ok: false, offsetMs: 0, source: 'unavailable' };
}
