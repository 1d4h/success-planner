// @vitest-environment jsdom
// 카카오·Google 간편로그인(OAuth 2.0 + PKCE) 클라이언트 검증
//  - 승인 주소에 provider·redirect_to·code_challenge·state 가 들어간다
//  - 돌아온 주소(?code=, #access_token=, error)를 정확히 읽고, 이메일 링크(#…type=recovery)는 무시한다
//  - code 교환은 grant_type=pkce + code_verifier 로 하고, state 가 다르면 거부한다
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  buildOAuthAuthorizeUrl,
  prepareOAuthSignIn,
  readOAuthCallback,
  hasOAuthCallback,
  completeOAuthSignIn,
  NATIVE_OAUTH_REDIRECT,
  oauthErrorMessage,
  AUTH_STORAGE_KEY,
} from '../supabaseAuth';

const CFG = { url: 'https://example.supabase.co', key: 'sb_publishable_test', configured: true };

beforeEach(() => {
  localStorage.clear();
  vi.stubEnv('VITE_SUPABASE_URL', CFG.url);
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', CFG.key);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('OAuth 승인 주소', () => {
  it('provider·redirect_to·code_challenge·state 를 담는다', () => {
    const url = buildOAuthAuthorizeUrl({
      url: CFG.url,
      provider: 'kakao',
      redirectTo: 'https://success-planner-sand.vercel.app/',
      challenge: 'challenge-123',
      method: 's256',
      state: 'state-abc',
    });
    expect(url.startsWith('https://example.supabase.co/auth/v1/authorize?')).toBe(true);
    const q = new URL(url).searchParams;
    expect(q.get('provider')).toBe('kakao');
    expect(q.get('redirect_to')).toBe('https://success-planner-sand.vercel.app/');
    expect(q.get('code_challenge')).toBe('challenge-123');
    expect(q.get('code_challenge_method')).toBe('s256');
    expect(q.get('state')).toBe('state-abc');
  });

  it('prepareOAuthSignIn 은 앱으로 돌아올 수 있는 승인 주소와 기기 저장소의 verifier 를 남긴다', async () => {
    const res = await prepareOAuthSignIn('google', NATIVE_OAUTH_REDIRECT, CFG, localStorage);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const q = new URL(res.url).searchParams;
    expect(q.get('provider')).toBe('google');
    expect(q.get('redirect_to')).toBe(NATIVE_OAUTH_REDIRECT);
    expect(q.get('state')).toBeTruthy();
    const pending = JSON.parse(localStorage.getItem('sp_oauth_pending') || '{}');
    expect(pending.provider).toBe('google');
    expect(pending.verifier.length).toBeGreaterThan(20);
  });

  it('설정이 없으면 네트워크를 부르지 않고 안내 문장을 돌려준다', async () => {
    const res = await prepareOAuthSignIn('kakao', NATIVE_OAUTH_REDIRECT, { url: '', key: '', configured: false }, localStorage);
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.code).toBe('not_configured');
  });
});

describe('돌아온 주소 해석', () => {
  it('?code= 와 state 를 읽는다(웹 리다이렉트)', () => {
    const parsed = readOAuthCallback('https://success-planner-sand.vercel.app/?code=abc123&state=st1');
    expect(parsed).toEqual({ kind: 'code', code: 'abc123', state: 'st1' });
  });

  it('네이티브 딥링크의 ?code= 도 읽는다', () => {
    const parsed = readOAuthCallback('com.d4h.successplanner://auth/callback?code=zz9&state=st2');
    expect(parsed).toEqual({ kind: 'code', code: 'zz9', state: 'st2' });
  });

  it('오류 파라미터를 읽는다', () => {
    const parsed = readOAuthCallback('https://app.example/?error=access_denied&error_description=User%20denied');
    expect(parsed).toEqual({ kind: 'error', code: 'access_denied', description: 'User denied' });
  });

  it('비밀번호 재설정 링크(#…type=recovery)는 OAuth 콜백으로 보지 않는다', () => {
    const href = 'https://app.example/#access_token=t&refresh_token=r&type=recovery';
    expect(readOAuthCallback(href)).toBeNull();
    expect(hasOAuthCallback(href)).toBe(false);
  });

  it('아무 표시도 없는 주소는 null', () => {
    expect(readOAuthCallback('https://app.example/')).toBeNull();
  });
});

describe('code → 세션 교환', () => {
  it('grant_type=pkce + code_verifier 로 교환하고 세션을 돌려준다', async () => {
    await prepareOAuthSignIn('kakao', 'https://app.example/', CFG, localStorage);
    const state = JSON.parse(localStorage.getItem('sp_oauth_pending') || '{}').state;
    const fetchMock = vi.fn(async (input: any, init: any) => {
      expect(String(input)).toContain('/auth/v1/token?grant_type=pkce');
      const body = JSON.parse(init.body);
      expect(body.auth_code).toBe('code-1');
      expect(typeof body.code_verifier).toBe('string');
      return {
        status: 200,
        text: async () =>
          JSON.stringify({
            access_token: 'at',
            refresh_token: 'rt',
            expires_in: 3600,
            user: { id: 'user-1', email: 'runner@example.com', user_metadata: { name: '러너' } },
          }),
      };
    });
    vi.stubGlobal('fetch', fetchMock);

    const res = await completeOAuthSignIn(`https://app.example/?code=code-1&state=${state}`, CFG, localStorage);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.session.userId).toBe('user-1');
    expect(res.session.email).toBe('runner@example.com');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    // 쓴 verifier 는 남기지 않는다(재사용 방지)
    expect(localStorage.getItem('sp_oauth_pending')).toBeNull();
  });

  it('state 가 다르면 교환하지 않는다', async () => {
    await prepareOAuthSignIn('kakao', 'https://app.example/', CFG, localStorage);
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const res = await completeOAuthSignIn('https://app.example/?code=code-1&state=other', CFG, localStorage);
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.code).toBe('oauth_state_mismatch');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('사용자가 로그인을 취소하면 취소로 알린다', async () => {
    const res = await completeOAuthSignIn('https://app.example/?error=access_denied', CFG, localStorage);
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.cancelled).toBe(true);
  });

  it('이메일을 주지 않는 카카오 계정은 이메일 동의 안내로 바꾼다', () => {
    expect(oauthErrorMessage('server_error', 'Error getting user email from external provider')).toContain('이메일');
  });
});

describe('세션 저장 키', () => {
  it('기존 이메일 로그인과 같은 저장소 키를 쓴다', () => {
    expect(AUTH_STORAGE_KEY).toBe('sp_auth_session');
  });
});
