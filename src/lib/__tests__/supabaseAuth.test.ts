// @vitest-environment jsdom
// Supabase Auth·동기화 REST 클라이언트 — 실제 서버 없이 요청/응답 형태만 고정해 검증한다.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  signUp,
  signInWithPassword,
  refreshSession,
  refreshSessionDetailed,
  ensureFreshSession,
  ensureFreshSessionDetailed,
  requestPasswordReset,
  readSession,
  writeSession,
  pullRemoteState,
  pushRemoteState,
  getSupabaseConfig,
  isSupabaseConfigured,
  AUTH_STORAGE_KEY,
  authErrorMessage,
  readRecoveryRedirect,
  readRecoveryError,
  updatePassword,
} from '../supabaseAuth';

const cfg = { url: 'https://demo.supabase.co', key: 'sb_publishable_demo', configured: true };

const session = {
  accessToken: 'at',
  refreshToken: 'rt',
  expiresAt: Date.now() + 3_600_000,
  userId: 'user-1',
  email: 'me@example.com',
  name: '진웅',
};

const jsonResponse = (status, body) => ({
  ok: status < 300,
  status,
  text: async () => JSON.stringify(body),
});

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('환경 설정', () => {
  it('VITE_ 값이 없으면 configured=false (로그인 기능 끔)', () => {
    expect(getSupabaseConfig().configured).toBe(import.meta.env.VITE_SUPABASE_URL ? true : false);
  });

  it('값을 넣으면 configured=true', () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://demo.supabase.co/');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'sb_publishable_demo');
    const conf = getSupabaseConfig();
    expect(conf.configured).toBe(true);
    expect(conf.url).toBe('https://demo.supabase.co');
    expect(isSupabaseConfigured()).toBe(true);
  });
});

describe('회원가입', () => {
  it('바로 세션이 오면 로그인 상태로 넘긴다(이메일 인증 꺼진 프로젝트)', async () => {
    const fetchMock = vi.fn(async () => jsonResponse(200, {
      access_token: 'new-at',
      refresh_token: 'new-rt',
      expires_in: 3600,
      user: { id: 'u-new', email: 'new@example.com', user_metadata: { name: '새 사용자' } },
    }));
    vi.stubGlobal('fetch', fetchMock);
    const res = await signUp({ email: 'new@example.com ', password: 'secret1', name: '새 사용자' }, cfg);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.session.userId).toBe('u-new');
      expect(res.session.email).toBe('new@example.com');
      expect(res.session.name).toBe('새 사용자');
    }
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://demo.supabase.co/auth/v1/signup');
    expect(JSON.parse(init.body)).toEqual({ email: 'new@example.com', password: 'secret1', data: { name: '새 사용자' } });
    expect(init.headers.apikey).toBe('sb_publishable_demo');
  });

  it('이미 가입된 이메일이면 한국어 안내를 돌려준다', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(422, { error_code: 'user_already_exists', msg: 'User already registered' })));
    const res = await signUp({ email: 'dup@example.com', password: 'secret1' }, cfg);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.code).toBe('user_already_exists');
      expect(res.message).toContain('이미 가입된');
    }
  });

  it('이메일 인증이 켜진 프로젝트(세션 없음)면 확인 메일 안내를 준다', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(200, { id: 'u-1', email: 'a@example.com' })));
    const res = await signUp({ email: 'a@example.com', password: 'secret1' }, cfg);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.needsEmailConfirm).toBe(true);
  });

  it('네트워크 오류를 사용자 문장으로 바꾼다', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline'); }));
    const res = await signUp({ email: 'a@example.com', password: 'secret1' }, cfg);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe('network');
  });
});

describe('로그인', () => {
  it('성공하면 세션을 만든다', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(200, {
      access_token: 'at', refresh_token: 'rt', expires_in: 3600,
      user: { id: 'u-1', email: 'me@example.com', user_metadata: { name: '진웅' } },
    })));
    const before = Date.now();
    const res = await signInWithPassword({ email: 'me@example.com', password: 'password1' }, cfg);
    expect(res.ok).toBe(true);
    // expires_at(절대 시각) 대신 expires_in(상대값) 으로 만료 시각을 잡는다 — 기기 시계가 틀려도 동작하게
    if (res.ok) {
      expect(res.session.expiresAt).toBeGreaterThanOrEqual(before + 3_600_000 - 5_000);
      expect(res.session.expiresAt).toBeLessThanOrEqual(Date.now() + 3_600_000 + 5_000);
    }
  });

  it('비밀번호가 틀리면 invalid_credentials 안내', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(400, { error_code: 'invalid_credentials' })));
    const res = await signInWithPassword({ email: 'me@example.com', password: 'nope' }, cfg);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.message).toContain('이메일 또는 비밀번호');
  });
});

describe('세션 갱신', () => {
  it('만료가 가까우면 refresh token 으로 새 세션을 받는다', async () => {
    const fetchMock = vi.fn(async () => jsonResponse(200, {
      access_token: 'at2', refresh_token: 'rt2', expires_in: 3600,
      user: { id: 'u-1', email: 'me@example.com' },
    }));
    vi.stubGlobal('fetch', fetchMock);
    const old = { ...session, expiresAt: Date.now() - 1000 };
    const fresh = await ensureFreshSession(old, Date.now(), cfg);
    expect(fresh?.accessToken).toBe('at2');
    expect(fetchMock.mock.calls[0][0]).toContain('grant_type=refresh_token');
  });

  it('아직 유효하면 서버를 부르지 않는다', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const fresh = await ensureFreshSession(session, Date.now(), cfg);
    expect(fresh).toBe(session);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refresh 가 실패하면 null(로그아웃 처리)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(400, { error_code: 'refresh_token_not_found' })));
    expect(await refreshSession(session, cfg)).toBeNull();
  });

  it('refresh token 이 무효면 원인을 auth 로 구분한다', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(400, { error_code: 'invalid_grant' })));
    const res = await refreshSessionDetailed(session, cfg);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe('auth');
  });

  it('오프라인·서버 일시 오류는 auth 가 아니라 network 로 구분한다(세션 유지)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline'); }));
    const offline = await refreshSessionDetailed(session, cfg);
    expect(offline.ok).toBe(false);
    if (!offline.ok) expect(offline.reason).toBe('network');

    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(503, {})));
    const serverDown = await refreshSessionDetailed(session, cfg);
    expect(serverDown.ok).toBe(false);
    if (!serverDown.ok) expect(serverDown.reason).toBe('network');
  });

  it('만료 임박 + 오프라인이면 로그아웃(expired)이 아니라 offline 으로 알린다', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline'); }));
    const check = await ensureFreshSessionDetailed({ ...session, expiresAt: Date.now() - 1000 }, Date.now(), cfg);
    expect(check.status).toBe('offline');
  });

  it('만료 임박 + refresh 거부면 expired(다시 로그인)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(400, { error_code: 'refresh_token_not_found' })));
    const check = await ensureFreshSessionDetailed({ ...session, expiresAt: Date.now() - 1000 }, Date.now(), cfg);
    expect(check.status).toBe('expired');
  });

  it('만료 임박 + 갱신 성공이면 새 세션을 돌려준다', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(200, {
      access_token: 'at2', refresh_token: 'rt2', expires_in: 3600,
      user: { id: 'u-1', email: 'me@example.com' },
    })));
    const check = await ensureFreshSessionDetailed({ ...session, expiresAt: Date.now() - 1000 }, Date.now(), cfg);
    expect(check.status).toBe('ok');
    if (check.status === 'ok') {
      expect(check.session.accessToken).toBe('at2');
      expect(check.session.refreshToken).toBe('rt2');
    }
  });
});

describe('비밀번호 재설정', () => {
  it('요청이 통과하면 안내 문장을 돌려준다', async () => {
    const fetchMock = vi.fn(async () => jsonResponse(200, {}));
    vi.stubGlobal('fetch', fetchMock);
    const res = await requestPasswordReset('me@example.com', 'https://app.example.com/', cfg);
    expect(res.ok).toBe(true);
    expect(res.message).toContain('me@example.com');
    expect(fetchMock.mock.calls[0][0]).toContain('redirect_to=');
  });

  it('발송 한도 초과는 그 사실을 알려 준다', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(429, { error_code: 'over_email_send_rate_limit' })));
    const res = await requestPasswordReset('me@example.com', 'https://app.example.com/', cfg);
    expect(res.ok).toBe(false);
    expect(res.message).toContain('한도');
  });
});

describe('세션 저장', () => {
  it('저장·읽기·삭제가 왕복한다', () => {
    writeSession(session);
    expect(JSON.parse(localStorage.getItem(AUTH_STORAGE_KEY)).userId).toBe('user-1');
    expect(readSession()?.email).toBe('me@example.com');
    writeSession(null);
    expect(readSession()).toBeNull();
  });

  it('손상된 값은 없는 것으로 본다', () => {
    localStorage.setItem(AUTH_STORAGE_KEY, '{not json');
    expect(readSession()).toBeNull();
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify({ accessToken: 'only' }));
    expect(readSession()).toBeNull();
  });
});

describe('계정 기록(동기화)', () => {
  it('행이 없으면 null', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(200, [])));
    expect(await pullRemoteState(session, cfg)).toBeNull();
  });

  it('행이 있으면 state·points 를 돌려준다', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(200, [{
      state: { routine: { checkInHistory: ['2026-12-10'] } }, points: 120, updated_at: '2026-12-10T00:00:00Z',
    }])));
    const remote = await pullRemoteState(session, cfg);
    expect(remote?.points).toBe(120);
    expect(remote?.state.routine.checkInHistory).toEqual(['2026-12-10']);
  });

  it('남의 기록은 RLS 로 막혀 본인 것만 보인다(빈 결과)', async () => {
    const fetchMock = vi.fn(async () => jsonResponse(200, []));
    vi.stubGlobal('fetch', fetchMock);
    expect(await pullRemoteState(session, cfg)).toBeNull();
    expect(fetchMock.mock.calls[0][0]).toContain('user_id=eq.user-1');
  });

  it('저장은 on_conflict=user_id 로 upsert 한다', async () => {
    const fetchMock = vi.fn(async () => jsonResponse(201, [{ updated_at: '2026-12-10T01:00:00Z' }]));
    vi.stubGlobal('fetch', fetchMock);
    const res = await pushRemoteState(session, { state: { v: 1 }, points: 42 }, cfg);
    expect(res.ok).toBe(true);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toContain('on_conflict=user_id');
    expect(init.method).toBe('POST');
    expect(init.headers.Prefer).toContain('merge-duplicates');
    expect(JSON.parse(init.body)[0]).toMatchObject({ user_id: 'user-1', points: 42 });
  });

  it('만료된 토큰이면 SESSION_EXPIRED 로 알린다', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(401, { message: 'JWT expired' })));
    const res = await pushRemoteState(session, { state: {}, points: 0 }, cfg);
    expect(res.ok).toBe(false);
    expect(res.code).toBe('SESSION_EXPIRED');
  });

  it('pull 중 네트워크 오류는 SESSION_EXPIRED 가 아니라 NETWORK 로 구분한다', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline'); }));
    await expect(pullRemoteState(session, cfg)).rejects.toThrow('NETWORK');
  });

  it('pull 중 서버 오류(5xx)도 NETWORK(일시 오류)로 본다', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(503, {})));
    await expect(pullRemoteState(session, cfg)).rejects.toThrow('NETWORK');
  });

  it('pull 중 401 은 SESSION_EXPIRED 로 알린다', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(401, { message: 'JWT expired' })));
    await expect(pullRemoteState(session, cfg)).rejects.toThrow('SESSION_EXPIRED');
  });
});

describe('오류 문장', () => {
  it('모르는 코드는 기본 안내로 대체한다', () => {
    expect(authErrorMessage('unknown_code')).toContain('다시 시도');
    expect(authErrorMessage(undefined, '서버가 보낸 문장')).toBe('서버가 보낸 문장');
  });
});

describe('비밀번호 재설정 링크', () => {
  it('재설정 링크의 해시에서 토큰을 읽는다', () => {
    const hash = '#access_token=at-9&expires_in=3600&refresh_token=rt-9&token_type=bearer&type=recovery';
    const got = readRecoveryRedirect(hash);
    expect(got?.accessToken).toBe('at-9');
    expect(got?.refreshToken).toBe('rt-9');
  });

  it('일반 링크·빈 해시·다른 type 은 무시한다', () => {
    expect(readRecoveryRedirect('')).toBeNull();
    expect(readRecoveryRedirect('#routine')).toBeNull();
    expect(readRecoveryRedirect('#access_token=at&type=signup')).toBeNull();
  });

  it('만료된 재설정 링크의 오류 해시를 알아본다', () => {
    const hash = '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired';
    expect(readRecoveryError(hash)).toBe('expired');
    expect(readRecoveryError('#routine')).toBe('');
    expect(readRecoveryError('')).toBe('');
  });

  it('새 비밀번호를 저장한다(PUT /auth/v1/user)', async () => {
    const fetchMock = vi.fn(async () => jsonResponse(200, { id: 'u-1' }));
    vi.stubGlobal('fetch', fetchMock);
    const res = await updatePassword('at-9', 'newpass1', cfg);
    expect(res.ok).toBe(true);
    const [url, init] = fetchMock.mock.calls[0] as any;
    expect(url).toBe('https://demo.supabase.co/auth/v1/user');
    expect(init.method).toBe('PUT');
    expect(init.headers.Authorization).toBe('Bearer at-9');
    expect(JSON.parse(init.body)).toEqual({ password: 'newpass1' });
  });

  it('6자 미만은 요청 없이 막는다', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const res = await updatePassword('at-9', '123', cfg);
    expect(res.ok).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('만료된 링크는 안내 문장으로 돌려준다', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(401, { error_code: 'session_not_found' })));
    const res = await updatePassword('at-old', 'newpass1', cfg);
    expect(res.ok).toBe(false);
    expect(res.message).toContain('로그인');
  });
});
