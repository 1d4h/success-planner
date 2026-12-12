/**
 * 서버 기준 시각 — `GET /api/time`
 *
 * 왜 있나
 *  - 앱은 기기 시계를 그대로 믿지 않고 서버 시각과의 오차를 보정해 미라클 모닝 인증
 *    시간대(05:00~08:00 KST)를 판정한다.
 *  - 예전에는 브라우저가 worldtimeapi.org → timeapi.io 를 직접 불렀는데,
 *    worldtimeapi.org 는 응답하지 않고 timeapi.io 는 CORS 헤더를 주지 않아
 *    콘솔에 CORS 차단 오류만 남기고 보정이 늘 실패했다(2026-12-12 점검).
 *  - 그래서 외부 호출 없이 앱과 같은 출처의 이 함수가 서버 시계(UTC)를 돌려준다.
 *    Vercel 런타임 시계는 NTP 로 맞춰져 있어 별도 외부 API 가 필요 없다.
 *
 * 응답: { ok, nowMs, iso, timeZone, kstDate, kstTime, offsetMinutes }
 *  - nowMs        : 유닉스 밀리초(UTC)
 *  - kstDate      : 한국 날짜 YYYY-MM-DD
 *  - kstTime      : 한국 시각 HH:MM:SS (24시간제)
 *  - offsetMinutes: KST 오프셋(+540) — 클라이언트가 시간대를 가정하지 않게 함께 준다
 *
 * 캐시 금지: 시각 응답을 캐시하면 보정이 틀어진다(cache-control: no-store).
 * CORS 허용: Android(Capacitor) 앱은 화면을 `https://localhost` 에서 열어 이 주소를
 * 건너오므로 오리진 허용 헤더가 필요하다(계정 삭제 API 와 같은 방식).
 */

const TIME_ZONE = 'Asia/Seoul';
const KST_OFFSET_MINUTES = 9 * 60;

function cors(res) {
  res.setHeader('access-control-allow-origin', '*');
  res.setHeader('access-control-allow-methods', 'GET, HEAD, OPTIONS');
  res.setHeader('access-control-allow-headers', 'content-type');
  res.setHeader('access-control-max-age', '86400');
}

function json(res, status, body) {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(JSON.stringify(body));
}

/** 한국 날짜·시각 조각 — 테스트에서 임의 시각을 넣어 확인한다. */
export function kstParts(nowMs) {
  const date = new Date(nowMs);
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const timeFormatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  return { kstDate: formatter.format(date), kstTime: timeFormatter.format(date) };
}

export default function handler(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    return res.end();
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('allow', 'GET, HEAD, OPTIONS');
    return json(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED' });
  }

  const nowMs = Date.now();
  res.setHeader('cache-control', 'no-store');
  // 서버 시각을 응답 헤더로도 노출한다(브라우저·모니터링에서 바로 확인 가능).
  res.setHeader('x-server-time-ms', String(nowMs));

  if (req.method === 'HEAD') {
    res.statusCode = 200;
    return res.end();
  }

  return json(res, 200, {
    ok: true,
    nowMs,
    iso: new Date(nowMs).toISOString(),
    timeZone: TIME_ZONE,
    offsetMinutes: KST_OFFSET_MINUTES,
    ...kstParts(nowMs),
  });
}
