/**
 * Supabase Auth(이메일·비밀번호) + 계정별 기록 동기화 클라이언트.
 *
 * 설계 메모
 *  - SDK(@supabase/supabase-js) 대신 Supabase REST(Auth·PostgREST)를 fetch 로 직접 호출한다.
 *    앱이 단일 HTML(vite-plugin-singlefile)로 묶여 배포되므로 번들 크기를 늘리지 않고,
 *    로그인·동기화에 필요한 6개 호출만 다룰 수 있으면 충분하다.
 *  - 여기 쓰는 키는 Supabase **공개 키**(publishable/anon)다. 브라우저 번들에 들어가도 되는 값이고,
 *    실제 접근 통제는 RLS(`auth.uid() = user_id`)와 로그인 세션 토큰이 담당한다.
 *    service_role 키는 서버(Vercel 함수)에만 둔다.
 *  - 네트워크가 없는 환경(앱 첫 실행 전, 오프라인)에서도 앱이 멈추지 않도록 모든 실패는
 *    { ok:false, message } 로 돌려주고, 호출부는 로컬 기록으로 계속 동작한다.
 */

export interface SupabaseConfig {
  url: string;
  key: string;
  configured: boolean;
}

export interface AuthSession {
  accessToken: string;
  refreshToken: string;
  /** epoch ms — 이 시각이 지나면 access token 이 만료된다 */
  expiresAt: number;
  userId: string;
  email: string;
  /** 회원가입 때 입력한 표시 이름(없으면 빈 문자열) */
  name: string;
}

export type AuthResult =
  | { ok: true; session: AuthSession; needsEmailConfirm?: false }
  | { ok: false; code: string; message: string; needsEmailConfirm?: boolean };

export interface RemoteAppState {
  state: Record<string, unknown>;
  points: number;
  updatedAt: string | null;
}

export const AUTH_STORAGE_KEY = 'sp_auth_session';
const REQUEST_TIMEOUT_MS = 12_000;

/** SNS 간편로그인 제공자 — 둘 다 열어 두고 사용자가 고른다. */
export type OAuthProvider = 'kakao' | 'google';

export const OAUTH_PROVIDERS: OAuthProvider[] = ['kakao', 'google'];

export const OAUTH_PROVIDER_NAMES: Record<OAuthProvider, string> = {
  kakao: '카카오',
  google: 'Google',
};

/**
 * Android(Capacitor) 앱에서 로그인 후 앱으로 돌아오는 딥링크.
 * AndroidManifest.xml 의 intent-filter 와 Supabase Redirect URLs 에 같은 값을 등록해야 한다.
 */
export const NATIVE_OAUTH_REDIRECT = 'com.d4h.successplanner://auth/callback';

const OAUTH_PENDING_KEY = 'sp_oauth_pending';
/** 로그인 창을 열어 두고 15분이 지나 돌아오면 앞서 만든 PKCE 값을 쓰지 않는다. */
const OAUTH_PENDING_TTL_MS = 15 * 60 * 1000;

export const AUTH_ERROR_MESSAGES: Record<string, string> = {
  invalid_credentials: '이메일 또는 비밀번호가 맞지 않아요. 다시 확인해 주세요.',
  email_not_confirmed: '이메일 인증이 아직 끝나지 않았어요. 받은 메일의 인증 링크를 눌러 주세요.',
  user_already_exists: '이미 가입된 이메일이에요. [로그인]에서 들어와 주세요.',
  email_exists: '이미 가입된 이메일이에요. [로그인]에서 들어와 주세요.',
  weak_password: '비밀번호가 너무 짧아요. 6자 이상으로 정해 주세요.',
  over_email_send_rate_limit: '메일 발송 한도를 넘었어요. 잠시(약 1시간) 뒤 다시 시도해 주세요.',
  over_request_rate_limit: '요청이 너무 잦아요. 1분 뒤 다시 시도해 주세요.',
  signup_disabled: '지금은 새 회원가입을 받지 않고 있어요.',
  email_address_invalid: '이메일 주소 형식을 확인해 주세요.',
  validation_failed: '이메일 형식과 비밀번호(6자 이상)를 다시 확인해 주세요.',
  user_not_found: '가입된 계정을 찾지 못했어요. 이메일을 확인해 주세요.',
  session_not_found: '로그인이 만료되었어요. 다시 로그인해 주세요.',
  refresh_token_not_found: '로그인이 만료되었어요. 다시 로그인해 주세요.',
  refresh_token_already_used: '로그인이 만료되었어요. 다시 로그인해 주세요.',
  not_configured: '지금은 계정 서버에 연결할 수 없어요. 잠시 뒤 다시 시도해 주세요.',
  network: '인터넷 연결을 확인한 뒤 다시 시도해 주세요.',
  oauth_cancelled: '로그인을 취소했어요. 다시 시도해 주세요.',
  oauth_failed: '간편로그인을 마치지 못했어요. 잠시 뒤 다시 시도해 주세요.',
  oauth_no_email: 'SNS 계정에서 이메일 제공에 동의해야 로그인할 수 있어요. 다시 시도하면서 이메일 제공에 동의해 주세요.',
  oauth_browser_closed: '로그인 창이 닫혔어요. 다시 시도해 주세요.',
  oauth_state_mismatch: '로그인 확인 값이 맞지 않아 처음부터 다시 해야 해요. 다시 시도해 주세요.',
};

export function authErrorMessage(code: string | undefined, fallback?: string): string {
  if (code && AUTH_ERROR_MESSAGES[code]) return AUTH_ERROR_MESSAGES[code];
  return fallback || '잠시 뒤 다시 시도해 주세요. 문제가 계속되면 jinung.biz@gmail.com 으로 알려 주세요.';
}

function readEnv(source: { VITE_SUPABASE_URL?: string; VITE_SUPABASE_ANON_KEY?: string } | undefined) {
  return {
    url: String(source?.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, ''),
    key: String(source?.VITE_SUPABASE_ANON_KEY || '').trim(),
  };
}

/** 빌드에 주입된 Supabase 공개 설정. 값이 없으면 로그인 기능을 끄고 게스트 모드로 동작한다. */
export function getSupabaseConfig(): SupabaseConfig {
  let env: { VITE_SUPABASE_URL?: string; VITE_SUPABASE_ANON_KEY?: string } | undefined;
  try {
    env = import.meta.env as unknown as { VITE_SUPABASE_URL?: string; VITE_SUPABASE_ANON_KEY?: string };
  } catch {
    env = undefined;
  }
  const { url, key } = readEnv(env);
  return { url, key, configured: Boolean(url && key) };
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseConfig().configured;
}

async function request(
  cfg: SupabaseConfig,
  path: string,
  init: RequestInit & { timeoutMs?: number } = {},
): Promise<{ status: number; body: any }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), init.timeoutMs ?? REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(`${cfg.url}${path}`, {
      ...init,
      signal: controller.signal,
      headers: {
        apikey: cfg.key,
        'Content-Type': 'application/json',
        ...(init.headers || {}),
      },
    });
    const text = await res.text();
    let body: any = null;
    if (text) {
      try {
        body = JSON.parse(text);
      } catch {
        body = { message: text.slice(0, 200) };
      }
    }
    return { status: res.status, body };
  } finally {
    clearTimeout(timer);
  }
}

function errorCode(body: any): string | undefined {
  if (!body) return undefined;
  return body.error_code || body.code || body.error || undefined;
}

function sessionFrom(body: any, emailFallback = ''): AuthSession | null {
  if (!body || !body.access_token || !body.refresh_token) return null;
  const user = body.user || {};
  const expiresIn = Number(body.expires_in) || 3600;
  return {
    accessToken: body.access_token,
    refreshToken: body.refresh_token,
    // 기기 시계가 틀려도 맞게 동작하도록 상대값(expires_in) 기준으로 만료 시각을 잡는다.
    expiresAt: Date.now() + expiresIn * 1000,
    userId: String(user.id || ''),
    email: String(user.email || emailFallback || ''),
    name: String(user.user_metadata?.name || ''),
  };
}

/** 이메일·비밀번호로 회원가입. (Supabase 'Confirm email' 이 꺼져 있으면 즉시 로그인 세션을 준다.) */
export async function signUp(
  params: { email: string; password: string; name?: string },
  cfg: SupabaseConfig = getSupabaseConfig(),
): Promise<AuthResult> {
  if (!cfg.configured) return { ok: false, code: 'not_configured', message: authErrorMessage('not_configured') };
  const email = params.email.trim();
  try {
    const { status, body } = await request(cfg, '/auth/v1/signup', {
      method: 'POST',
      body: JSON.stringify({
        email,
        password: params.password,
        data: { name: (params.name || '').trim() },
      }),
    });
    const session = sessionFrom(body, email);
    if (status < 300 && session) return { ok: true, session };
    if (status < 300 && body?.id) {
      // 이메일 인증이 켜진 프로젝트에서의 응답(세션 없음)
      return {
        ok: false,
        code: 'email_confirmation_required',
        message: '가입 확인 메일을 보냈어요. 메일의 인증 링크를 누른 뒤 로그인해 주세요.',
        needsEmailConfirm: true,
      };
    }
    const code = errorCode(body) || `http_${status}`;
    return { ok: false, code, message: authErrorMessage(code, body?.msg || body?.message) };
  } catch {
    return { ok: false, code: 'network', message: authErrorMessage('network') };
  }
}

/** 이메일·비밀번호 로그인 */
export async function signInWithPassword(
  params: { email: string; password: string },
  cfg: SupabaseConfig = getSupabaseConfig(),
): Promise<AuthResult> {
  if (!cfg.configured) return { ok: false, code: 'not_configured', message: authErrorMessage('not_configured') };
  try {
    const { status, body } = await request(cfg, '/auth/v1/token?grant_type=password', {
      method: 'POST',
      body: JSON.stringify({ email: params.email.trim(), password: params.password }),
    });
    const session = sessionFrom(body, params.email.trim());
    if (status < 300 && session) return { ok: true, session };
    const code = errorCode(body) || `http_${status}`;
    return { ok: false, code, message: authErrorMessage(code, body?.error_description || body?.msg) };
  } catch {
    return { ok: false, code: 'network', message: authErrorMessage('network') };
  }
}

/** refresh token 으로 세션 갱신. 실패하면 로그아웃 상태로 본다. */
export async function refreshSession(
  session: AuthSession,
  cfg: SupabaseConfig = getSupabaseConfig(),
): Promise<AuthSession | null> {
  const result = await refreshSessionDetailed(session, cfg);
  return result.ok ? result.session : null;
}

export type RefreshResult =
  | { ok: true; session: AuthSession }
  | { ok: false; reason: 'network' | 'auth' };

/**
 * 세션 갱신 — 실패 원인을 구분한다.
 *  - 'auth'   : refresh token 이 실제로 무효(invalid_grant·refresh_token_not_found 등) → 다시 로그인해야 한다
 *  - 'network': 인터넷·서버 일시 오류 → **세션을 지우면 안 된다**(오프라인 시작 시 로그아웃되던 원인, 리뷰 #3)
 */
export async function refreshSessionDetailed(
  session: AuthSession | null | undefined,
  cfg: SupabaseConfig = getSupabaseConfig(),
): Promise<RefreshResult> {
  if (!cfg.configured || !session?.refreshToken) return { ok: false, reason: 'auth' };
  try {
    const { status, body } = await request(cfg, '/auth/v1/token?grant_type=refresh_token', {
      method: 'POST',
      body: JSON.stringify({ refresh_token: session.refreshToken }),
    });
    if (status >= 500 || status === 429 || status === 408) return { ok: false, reason: 'network' };
    if (status >= 300) return { ok: false, reason: 'auth' };
    const next = sessionFrom(body, session.email);
    if (!next) return { ok: false, reason: 'auth' };
    // refresh 응답에 user 메타데이터가 없을 수 있어 기존 값 유지
    return {
      ok: true,
      session: { ...next, name: next.name || session.name, userId: next.userId || session.userId },
    };
  } catch {
    return { ok: false, reason: 'network' };
  }
}

export type SessionCheck =
  | { status: 'ok'; session: AuthSession }
  | { status: 'expired'; reason: 'auth' }
  | { status: 'offline'; reason: 'network' };

/**
 * 저장된 세션을 지금 쓸 수 있는 상태로 만든다.
 *  60초 넘게 남았으면 그대로, 만료가 임박했으면 갱신을 시도하고,
 *  실패는 '다시 로그인(expired)'과 '지금은 연결 안 됨(offline)'으로 나눈다.
 */
export async function ensureFreshSessionDetailed(
  session: AuthSession | null,
  now: number = Date.now(),
  cfg: SupabaseConfig = getSupabaseConfig(),
): Promise<SessionCheck> {
  if (!session) return { status: 'expired', reason: 'auth' };
  if (session.expiresAt - now > 60_000) return { status: 'ok', session };
  const result = await refreshSessionDetailed(session, cfg);
  if (result.ok) return { status: 'ok', session: result.session };
  return result.reason === 'network' ? { status: 'offline', reason: 'network' } : { status: 'expired', reason: 'auth' };
}

/** 만료 60초 전이면 미리 갱신한 세션을 돌려준다. 갱신 실패 시 null. */
export async function ensureFreshSession(
  session: AuthSession | null,
  now: number = Date.now(),
  cfg: SupabaseConfig = getSupabaseConfig(),
): Promise<AuthSession | null> {
  const check = await ensureFreshSessionDetailed(session, now, cfg);
  return check.status === 'ok' ? check.session : null;
}

/** 서버 세션 폐기(실패해도 로컬 세션은 지운다) */
export async function signOut(
  session: AuthSession | null,
  cfg: SupabaseConfig = getSupabaseConfig(),
): Promise<void> {
  if (!cfg.configured || !session?.accessToken) return;
  try {
    await request(cfg, '/auth/v1/logout', {
      method: 'POST',
      headers: { Authorization: `Bearer ${session.accessToken}` },
    });
  } catch {
    /* 오프라인이어도 로컬 로그아웃은 진행한다 */
  }
}

/** 비밀번호 재설정 메일 요청 */
export async function requestPasswordReset(
  email: string,
  redirectTo: string,
  cfg: SupabaseConfig = getSupabaseConfig(),
): Promise<{ ok: boolean; message: string; code?: string }> {
  if (!cfg.configured) return { ok: false, code: 'not_configured', message: authErrorMessage('not_configured') };
  try {
    const { status, body } = await request(
      cfg,
      `/auth/v1/recover?redirect_to=${encodeURIComponent(redirectTo)}`,
      { method: 'POST', body: JSON.stringify({ email: email.trim() }) },
    );
    if (status < 300) {
      return {
        ok: true,
        message: `${email.trim()} 으로 비밀번호 재설정 메일을 보냈어요. 메일이 오지 않으면 스팸함도 확인해 주세요.`,
      };
    }
    const code = errorCode(body) || `http_${status}`;
    return { ok: false, code, message: authErrorMessage(code, body?.msg) };
  } catch {
    return { ok: false, code: 'network', message: authErrorMessage('network') };
  }
}

/* ───────── 비밀번호 재설정 링크 처리 ───────── */

/**
 * 비밀번호 재설정 메일의 링크로 돌아왔을 때 URL 해시에서 토큰을 읽는다.
 * 형식: #access_token=…&refresh_token=…&type=recovery
 */
export function readRecoveryRedirect(hash: string): { accessToken: string; refreshToken: string; type: string } | null {
  const raw = String(hash || '').replace(/^#/, '');
  if (!raw) return null;
  const params = new URLSearchParams(raw);
  const type = params.get('type') || '';
  const accessToken = params.get('access_token') || '';
  const refreshToken = params.get('refresh_token') || '';
  if (type !== 'recovery' || !accessToken) return null;
  return { accessToken, refreshToken, type };
}

/**
 * 비밀번호 재설정 링크가 만료·사용됨일 때 Supabase 가 붙여 보내는 오류를 읽는다.
 * 형식: #error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired
 */
export function readRecoveryError(hash: string): string {
  const raw = String(hash || '').replace(/^#/, '');
  if (!raw) return '';
  const params = new URLSearchParams(raw);
  const code = params.get('error_code') || '';
  const error = params.get('error') || '';
  const description = params.get('error_description') || '';
  if (!code && !error && !description) return '';
  return 'expired';
}

/** 재설정 링크의 토큰으로 새 비밀번호를 설정한다(PUT /auth/v1/user). */
export async function updatePassword(
  accessToken: string,
  password: string,
  cfg: SupabaseConfig = getSupabaseConfig(),
): Promise<{ ok: boolean; message: string; code?: string }> {
  if (!cfg.configured) return { ok: false, code: 'not_configured', message: authErrorMessage('not_configured') };
  if (!password || password.length < 6) {
    return { ok: false, code: 'weak_password', message: '비밀번호는 6자 이상으로 정해 주세요.' };
  }
  try {
    const { status, body } = await request(cfg, '/auth/v1/user', {
      method: 'PUT',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ password }),
    });
    if (status < 300) {
      return { ok: true, message: '새 비밀번호를 저장했어요. 새 비밀번호로 로그인해 주세요.' };
    }
    const code = errorCode(body) || `http_${status}`;
    return { ok: false, code, message: authErrorMessage(code, body?.msg) };
  } catch {
    return { ok: false, code: 'network', message: authErrorMessage('network') };
  }
}

/* ───────── 세션 저장소 ───────── */

function storageOrNull(storage?: Storage | null): Storage | null {
  if (storage) return storage;
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function readSession(storage?: Storage | null): AuthSession | null {
  const store = storageOrNull(storage);
  if (!store) return null;
  try {
    const raw = store.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.accessToken || !parsed?.refreshToken || !parsed?.userId) return null;
    return {
      accessToken: String(parsed.accessToken),
      refreshToken: String(parsed.refreshToken),
      expiresAt: Number(parsed.expiresAt) || 0,
      userId: String(parsed.userId),
      email: String(parsed.email || ''),
      name: String(parsed.name || ''),
    };
  } catch {
    return null;
  }
}

export function writeSession(session: AuthSession | null, storage?: Storage | null): void {
  const store = storageOrNull(storage);
  if (!store) return;
  try {
    if (!session) store.removeItem(AUTH_STORAGE_KEY);
    else store.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
  } catch {
    /* 저장 실패(사생활 보호 모드 등)는 로그인 자체를 막지 않는다 */
  }
}

/* ───────── 계정 기록(동기화) ───────── */

/** 로그인한 계정의 서버 사본을 읽는다. 행이 없으면 null. */
export async function pullRemoteState(
  session: AuthSession,
  cfg: SupabaseConfig = getSupabaseConfig(),
): Promise<RemoteAppState | null> {
  if (!cfg.configured) return null;
  let status = 0;
  let body: any = null;
  try {
    const res = await request(
      cfg,
      `/rest/v1/user_app_state?select=state,points,updated_at&user_id=eq.${encodeURIComponent(session.userId)}&limit=1`,
      { headers: { Authorization: `Bearer ${session.accessToken}` } },
    );
    status = res.status;
    body = res.body;
  } catch {
    // 네트워크·시간 초과 — 세션 문제가 아니라 '지금 연결 안 됨'
    throw new Error('NETWORK');
  }
  if (status === 401) throw new Error('SESSION_EXPIRED');
  if (status >= 500 || status === 429 || status === 408) throw new Error('NETWORK');
  if (status >= 300) throw new Error(`PULL_FAILED_${status}`);
  const row = Array.isArray(body) ? body[0] : body;
  if (!row) return null;
  return {
    state: (row.state && typeof row.state === 'object') ? row.state : {},
    points: Number(row.points) || 0,
    updatedAt: row.updated_at || null,
  };
}

/** 로그인한 계정의 서버 사본을 덮어쓴다(없으면 생성). */
export async function pushRemoteState(
  session: AuthSession,
  payload: { state: Record<string, unknown>; points: number },
  cfg: SupabaseConfig = getSupabaseConfig(),
): Promise<{ ok: boolean; updatedAt?: string; code?: string }> {
  if (!cfg.configured) return { ok: false, code: 'not_configured' };
  try {
    const { status, body } = await request(cfg, '/rest/v1/user_app_state?on_conflict=user_id', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${session.accessToken}`,
        Prefer: 'resolution=merge-duplicates,return=representation',
      },
      body: JSON.stringify([
        {
          user_id: session.userId,
          state: payload.state,
          points: Math.max(0, Math.round(payload.points || 0)),
          updated_at: new Date().toISOString(),
        },
      ]),
    });
    if (status === 401) return { ok: false, code: 'SESSION_EXPIRED' };
    if (status >= 300) {
      return { ok: false, code: errorCode(body) || `http_${status}` };
    }
    const row = Array.isArray(body) ? body[0] : body;
    return { ok: true, updatedAt: row?.updated_at };
  } catch {
    return { ok: false, code: 'network' };
  }
}

/* ───────── SNS 간편로그인 (카카오·Google) — OAuth 2.0 + PKCE ───────── */

/**
 * 흐름
 *  1) prepareOAuthSignIn(provider): PKCE verifier·state 를 만들어 저장하고 Supabase 승인 주소를 돌려준다.
 *     - 웹: 이 주소로 이동(리다이렉트)한다.
 *     - Android: @capacitor/browser 로 외부 브라우저(Custom Tab)를 연다 — 인앱 WebView 는
 *       Google 이 `403 disallowed_useragent` 로 막기 때문에 반드시 외부 브라우저를 써야 한다.
 *  2) 사용자가 카카오/Google 에서 로그인하면 Supabase 콜백(`/auth/v1/callback`)을 거쳐
 *     우리 앱 주소로 `?code=…&state=…` 가 붙어 돌아온다.
 *     (Android 는 `com.d4h.successplanner://auth/callback`, 웹은 배포 도메인)
 *  3) completeOAuthSignIn(url): code + verifier 로 세션을 받아 로그인 상태로 만든다.
 *
 * 왜 PKCE 인가: 앱(웹 번들)에 client secret 을 둘 수 없고, 리다이렉트 코드가 가로채여도
 * verifier 없이는 세션으로 바꿀 수 없기 때문이다. verifier 는 이 기기 저장소에만 둔다.
 */

interface OAuthPending {
  provider: OAuthProvider;
  verifier: string;
  state: string;
  at: number;
}

function base64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
  const b64 = typeof btoa === 'function' ? btoa(bin) : '';
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function randomToken(bytes = 32): string {
  const arr = new Uint8Array(bytes);
  const cryptoObj = typeof globalThis !== 'undefined' ? globalThis.crypto : undefined;
  if (cryptoObj?.getRandomValues) cryptoObj.getRandomValues(arr);
  else for (let i = 0; i < bytes; i += 1) arr[i] = Math.floor(Math.random() * 256);
  return base64Url(arr);
}

async function pkcePair(): Promise<{ verifier: string; challenge: string; method: 's256' | 'plain' }> {
  const verifier = randomToken(32);
  const subtle = typeof globalThis !== 'undefined' ? globalThis.crypto?.subtle : undefined;
  if (!subtle || typeof TextEncoder === 'undefined') return { verifier, challenge: verifier, method: 'plain' };
  try {
    const digest = await subtle.digest('SHA-256', new TextEncoder().encode(verifier));
    return { verifier, challenge: base64Url(new Uint8Array(digest)), method: 's256' };
  } catch {
    return { verifier, challenge: verifier, method: 'plain' };
  }
}

function writePending(pending: OAuthPending | null, storage?: Storage | null): void {
  const store = storageOrNull(storage);
  if (!store) return;
  try {
    if (!pending) store.removeItem(OAUTH_PENDING_KEY);
    else store.setItem(OAUTH_PENDING_KEY, JSON.stringify(pending));
  } catch {
    /* 저장 실패(사생활 보호 모드)는 로그인 자체를 막지 않는다 */
  }
}

function readPending(storage?: Storage | null): OAuthPending | null {
  const store = storageOrNull(storage);
  if (!store) return null;
  try {
    const raw = store.getItem(OAUTH_PENDING_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.verifier || !parsed?.state) return null;
    if (Number(parsed.at) && Date.now() - Number(parsed.at) > OAUTH_PENDING_TTL_MS) return null;
    return parsed as OAuthPending;
  } catch {
    return null;
  }
}

/** Supabase 승인 주소(`/auth/v1/authorize`)를 만든다. */
export function buildOAuthAuthorizeUrl(params: {
  url: string;
  provider: OAuthProvider;
  redirectTo: string;
  challenge: string;
  method: 's256' | 'plain';
  state: string;
}): string {
  const query = new URLSearchParams({
    provider: params.provider,
    redirect_to: params.redirectTo,
    code_challenge: params.challenge,
    code_challenge_method: params.method,
    state: params.state,
  });
  return `${params.url}/auth/v1/authorize?${query.toString()}`;
}

export type StartOAuthResult =
  | { ok: true; url: string; provider: OAuthProvider }
  | { ok: false; code: string; message: string };

/** 로그인 창을 열기 전에 호출한다 — PKCE 값을 저장하고 이동할 주소를 돌려준다. */
export async function prepareOAuthSignIn(
  provider: OAuthProvider,
  redirectTo: string,
  cfg: SupabaseConfig = getSupabaseConfig(),
  storage?: Storage | null,
): Promise<StartOAuthResult> {
  if (!cfg.configured) return { ok: false, code: 'not_configured', message: authErrorMessage('not_configured') };
  if (!OAUTH_PROVIDERS.includes(provider)) {
    return { ok: false, code: 'oauth_failed', message: authErrorMessage('oauth_failed') };
  }
  const { verifier, challenge, method } = await pkcePair();
  const state = randomToken(16);
  writePending({ provider, verifier, state, at: Date.now() }, storage);
  return {
    ok: true,
    provider,
    url: buildOAuthAuthorizeUrl({ url: cfg.url, provider, redirectTo, challenge, method, state }),
  };
}

export type OAuthCallback =
  | { kind: 'code'; code: string; state: string }
  | { kind: 'tokens'; accessToken: string; refreshToken: string; expiresIn: number; state: string }
  | { kind: 'error'; code: string; description: string };

/** 앱으로 돌아온 주소에서 로그인 결과를 읽는다(`?code=…` 또는 `#access_token=…`, 오류 파라미터 포함). */
export function readOAuthCallback(url: string): OAuthCallback | null {
  const raw = String(url || '');
  if (!raw) return null;
  // 네이티브 딥링크는 `com.d4h.successplanner://auth/callback?code=…` 처럼 스킴 뒤가 경로/쿼리로 온다.
  const hashIndex = raw.indexOf('#');
  const beforeHash = hashIndex >= 0 ? raw.slice(0, hashIndex) : raw;
  const hash = hashIndex >= 0 ? raw.slice(hashIndex + 1) : '';
  const queryIndex = beforeHash.indexOf('?');
  const query = queryIndex >= 0 ? beforeHash.slice(queryIndex + 1) : '';
  const q = new URLSearchParams(query);
  const h = new URLSearchParams(hash);

  // 이메일 링크(비밀번호 재설정·가입 확인)도 해시에 토큰/오류를 담고 온다.
  // type=recovery|signup|invite|magiclink 는 OAuth 콜백이 아니므로 여기서 다루지 않는다.
  const hashType = (h.get('type') || q.get('type') || '').toLowerCase();
  if (hashType && hashType !== 'oauth') return null;

  const errorCode = q.get('error') || h.get('error') || q.get('error_code') || '';
  const description = q.get('error_description') || h.get('error_description') || '';
  if (errorCode) return { kind: 'error', code: errorCode, description };

  const code = q.get('code') || h.get('code') || '';
  if (code) return { kind: 'code', code, state: q.get('state') || h.get('state') || '' };

  const accessToken = h.get('access_token') || q.get('access_token') || '';
  const refreshToken = h.get('refresh_token') || q.get('refresh_token') || '';
  if (accessToken && refreshToken) {
    return {
      kind: 'tokens',
      accessToken,
      refreshToken,
      expiresIn: Number(h.get('expires_in') || q.get('expires_in')) || 3600,
      state: q.get('state') || h.get('state') || '',
    };
  }
  return null;
}

/** 주소에 로그인 콜백(`code`/`access_token`/`error`)이 붙어 있는지 — 첫 화면 분기에 쓴다. */
export function hasOAuthCallback(url: string): boolean {
  return readOAuthCallback(url) !== null;
}

/** Supabase 가 돌려준 오류 코드를 사용자 문장으로 바꾼다. */
export function oauthErrorMessage(code: string | undefined, description?: string): string {
  const c = String(code || '').toLowerCase();
  const d = String(description || '').toLowerCase();
  if (c === 'access_denied' || d.includes('user denied') || d.includes('cancel')) return authErrorMessage('oauth_cancelled');
  if (c === 'invalid_scope' || d.includes('account_email') || d.includes('invalid scope')) {
    return authErrorMessage('oauth_no_email');
  }
  if (d.includes('email') && (d.includes('empty') || d.includes('missing') || d.includes('not provided') || d.includes('external provider'))) {
    return authErrorMessage('oauth_no_email');
  }
  if (c === 'server_error' && d) {
    return authErrorMessage('oauth_failed');
  }
  return authErrorMessage('oauth_failed');
}

export type OAuthResult = AuthResult & { cancelled?: boolean };

/** 돌아온 주소의 code 를 세션으로 바꾼다. 성공하면 호출부가 세션을 저장하고 로그인 처리한다. */
export async function completeOAuthSignIn(
  url: string,
  cfg: SupabaseConfig = getSupabaseConfig(),
  storage?: Storage | null,
): Promise<OAuthResult> {
  const parsed = readOAuthCallback(url);
  if (!parsed) return { ok: false, code: 'oauth_failed', message: authErrorMessage('oauth_failed') };
  if (parsed.kind === 'error') {
    writePending(null, storage);
    const message = oauthErrorMessage(parsed.code, parsed.description);
    const cancelled = /access_denied/i.test(parsed.code);
    return cancelled
      ? { ok: false, code: 'oauth_cancelled', message, cancelled: true }
      : { ok: false, code: parsed.code || 'oauth_failed', message };
  }
  const pending = readPending(storage);
  writePending(null, storage);
  // state 는 CSRF 방지용 — 값이 다르면 이 기기에서 시작한 로그인이 아니다.
  if (pending?.state && parsed.state && pending.state !== parsed.state) {
    return { ok: false, code: 'oauth_state_mismatch', message: authErrorMessage('oauth_state_mismatch') };
  }
  if (!cfg.configured) return { ok: false, code: 'not_configured', message: authErrorMessage('not_configured') };

  if (parsed.kind === 'tokens') {
    const session = sessionFrom(
      {
        access_token: parsed.accessToken,
        refresh_token: parsed.refreshToken,
        expires_in: parsed.expiresIn,
        user: {},
      },
      '',
    );
    if (session) return { ok: true, session };
    return { ok: false, code: 'oauth_failed', message: authErrorMessage('oauth_failed') };
  }

  if (!pending?.verifier) {
    // verifier 가 없으면(다른 탭·다른 기기에서 시작) 코드를 세션으로 바꿀 수 없다.
    return { ok: false, code: 'oauth_state_mismatch', message: authErrorMessage('oauth_state_mismatch') };
  }
  try {
    const { status, body } = await request(cfg, '/auth/v1/token?grant_type=pkce', {
      method: 'POST',
      body: JSON.stringify({ auth_code: parsed.code, code_verifier: pending.verifier }),
    });
    const session = sessionFrom(body, '');
    if (status < 300 && session) return { ok: true, session };
    const code = errorCode(body) || `http_${status}`;
    const description = body?.error_description || body?.msg || body?.message || '';
    if (String(code).toLowerCase().includes('email') || /email/i.test(String(description))) {
      return { ok: false, code: 'oauth_no_email', message: authErrorMessage('oauth_no_email') };
    }
    return { ok: false, code, message: oauthErrorMessage(code, description) };
  } catch {
    return { ok: false, code: 'network', message: authErrorMessage('network') };
  }
}
