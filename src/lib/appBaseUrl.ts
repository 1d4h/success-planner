/**
 * 앱이 서버(계정 삭제 API·비밀번호 재설정 링크)를 부를 때 쓰는 절대 주소.
 *
 * 왜 필요한가
 *  - 웹에서는 현재 출처가 곧 서버라 상대경로(`/api/account/delete`)로 충분하다.
 *  - Android(Capacitor) 앱은 화면을 `https://localhost` 에서 열기 때문에 상대경로가
 *    앱 내부 주소를 가리켜 계정 삭제·재설정 링크가 깨진다(2026-12-10 리뷰 #8·#9).
 *  - 그래서 스토어 배포 도메인을 기본값으로 두고, 필요하면 `VITE_APP_BASE_URL` 로 바꾼다.
 */
export const DEFAULT_APP_BASE_URL = 'https://success-planner-sand.vercel.app';

interface BaseUrlEnv {
  configured?: string;
  protocol?: string;
  hostname?: string;
  port?: string;
  origin?: string;
}

/** 순수 계산부 — 테스트에서 위치·환경을 직접 넣어 확인한다. */
export function resolveAppBaseUrl(input: BaseUrlEnv = {}): string {
  const configured = String(input.configured || '').trim().replace(/\/+$/, '');
  if (configured) return configured;
  const protocol = String(input.protocol || '');
  const hostname = String(input.hostname || '');
  const port = String(input.port || '');
  // Capacitor Android 는 https://localhost(=앱 자체 번들)에서 화면을 연다 — 서버가 없다.
  const isAppShell = protocol === 'capacitor:' || (protocol === 'https:' && hostname === 'localhost' && !port);
  if (isAppShell) return DEFAULT_APP_BASE_URL;
  const origin = String(input.origin || '');
  if (protocol === 'http:' || protocol === 'https:') {
    if (origin && origin !== 'null') return origin.replace(/\/+$/, '');
  }
  return DEFAULT_APP_BASE_URL;
}

export function appBaseUrl(): string {
  let configured = '';
  try {
    configured = String((import.meta as any).env?.VITE_APP_BASE_URL || '');
  } catch {
    configured = '';
  }
  try {
    const loc = typeof window !== 'undefined' ? window.location : undefined;
    return resolveAppBaseUrl({
      configured,
      protocol: loc?.protocol,
      hostname: loc?.hostname,
      port: loc?.port,
      origin: loc?.origin,
    });
  } catch {
    return resolveAppBaseUrl({ configured });
  }
}

/** API 경로(예: '/api/account/delete')를 절대 주소로 만든다. */
export function apiUrl(path: string): string {
  const base = appBaseUrl();
  const suffix = path.startsWith('/') ? path : `/${path}`;
  return `${base}${suffix}`;
}
