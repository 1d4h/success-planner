import React, { useEffect, useState } from 'react';
import { Sparkles, Mail, Lock, User, ArrowRight, ShieldCheck, HelpCircle, Smartphone } from 'lucide-react';
import {
  signInWithPassword,
  signUp,
  requestPasswordReset,
  updatePassword,
  readRecoveryRedirect,
  readRecoveryError,
  isSupabaseConfigured,
  prepareOAuthSignIn,
  completeOAuthSignIn,
  hasOAuthCallback,
  NATIVE_OAUTH_REDIRECT,
  OAUTH_PROVIDER_NAMES,
} from '../lib/supabaseAuth';
import { appBaseUrl } from '../lib/appBaseUrl';
import { isNativeApp, openExternalAuth } from '../lib/platform';
import { trackLoginStart } from '../lib/analytics';

/**
 * 로그인·회원가입 홈(첫 화면).
 *
 * 원칙
 *  - 비로그인 상태로 앱을 열면 이 화면이 먼저 보인다. 큰 글씨(16px 이상)·큰 버튼·짧은 문장.
 *  - 계정을 만들지 않아도 앱을 쓸 수 있게 "로그인 없이 체험하기"를 같은 화면에 둔다.
 *    (스토어 심사·첫 진입 이탈 모두에 유리하고, 나중에 계정을 연결하면 기록이 합쳐진다.)
 *  - 오류는 alert 대신 화면 안 문장으로 보여 준다(모바일에서 alert 은 앱을 가린다).
 */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * 카카오 로그인 준비 상태.
 *
 * 카카오 앱의 이메일 동의 항목(비즈 앱 전환)이 끝나기 전에는 카카오 인증 서버가
 * KOE205 로 거절하므로 잠시 「준비 중」 배지를 붙이고 안내 문장을 보여 주었다.
 * 2026-12-15 카카오 앱(1688798)을 개인 개발자 비즈 앱으로 전환해 account_email 을
 * 필수 동의로 열었고, 카카오 동의 화면에서 이메일 수집 동의가 정상 표시되는 것을 확인해
 * 이 값을 true 로 되돌린다(구조·호출은 그대로). 다시 잠글 일이 있으면 이 값만 false.
 */
const KAKAO_LOGIN_READY = true;

/**
 * 비밀번호 재설정 메일의 링크로 돌아왔을 때 보여 주는 화면.
 * Supabase 는 링크에 #access_token=…&type=recovery 를 붙여 보낸다 — 그 토큰으로 새 비밀번호를 저장한다.
 */
function RecoveryScreen({ token, onDone }) {
  const [pw1, setPw1] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setError('');
    setNotice('');
    if (pw1.length < 6) { setError('비밀번호는 6자 이상으로 정해 주세요.'); return; }
    if (pw1 !== pw2) { setError('두 비밀번호가 서로 달라요. 다시 확인해 주세요.'); return; }
    setBusy(true);
    try {
      const res = await updatePassword(token, pw1);
      if (res.ok) {
        setNotice(res.message);
        if (typeof window !== 'undefined') window.history.replaceState(null, '', window.location.pathname);
        setTimeout(() => onDone?.(), 1200);
      } else {
        setError(res.message);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '28px 18px', background: 'linear-gradient(180deg, #EEF2FF 0%, #F6F8FC 42%, #FFFFFF 100%)' }}>
      <div className="glass-card" style={{ width: '100%', maxWidth: '430px', background: '#FFFFFF', border: '1px solid var(--border-color)', borderRadius: '20px', padding: '22px 20px', display: 'flex', flexDirection: 'column', gap: '16px', boxShadow: '0 18px 40px -28px rgba(15, 23, 42, 0.35)' }}>
        <h1 style={{ fontSize: '1.375rem', fontWeight: 900, margin: 0, color: 'var(--text-primary)' }}>새 비밀번호 설정</h1>
        <p style={{ margin: 0, fontSize: '1rem', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
          앞으로 쓸 새 비밀번호를 정해 주세요. 6자 이상이면 됩니다.
        </p>
        <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }} noValidate>
          <div>
            <label htmlFor="new-password" style={labelStyle}>새 비밀번호</label>
            <div style={fieldWrap}>
              <Lock size={20} style={iconStyle} aria-hidden="true" />
              <input id="new-password" type="password" autoComplete="new-password" placeholder="6자 이상" value={pw1} onChange={(e) => setPw1(e.target.value)} style={inputStyle} />
            </div>
          </div>
          <div>
            <label htmlFor="new-password2" style={labelStyle}>새 비밀번호 확인</label>
            <div style={fieldWrap}>
              <Lock size={20} style={iconStyle} aria-hidden="true" />
              <input id="new-password2" type="password" autoComplete="new-password" placeholder="한 번 더 입력" value={pw2} onChange={(e) => setPw2(e.target.value)} style={inputStyle} />
            </div>
          </div>
          {error && (
            <p role="alert" style={{ margin: 0, padding: '11px 13px', borderRadius: '11px', background: 'rgba(239, 68, 68, 0.09)', border: '1px solid rgba(239, 68, 68, 0.35)', color: '#B91C1C', fontSize: '0.9375rem', fontWeight: 700, lineHeight: 1.5 }}>{error}</p>
          )}
          {notice && (
            <p role="status" style={{ margin: 0, padding: '11px 13px', borderRadius: '11px', background: 'rgba(16, 185, 129, 0.1)', border: '1px solid rgba(16, 185, 129, 0.35)', color: '#047857', fontSize: '0.9375rem', fontWeight: 700, lineHeight: 1.5 }}>{notice}</p>
          )}
          <button type="submit" className="glass-button" disabled={busy} style={{ width: '100%', minHeight: '54px', fontSize: '1.0625rem', fontWeight: 800, background: 'linear-gradient(135deg, #6366F1, #8B5CF6)', border: 'none', color: '#FFFFFF', opacity: busy ? 0.7 : 1 }}>
            {busy ? '저장 중…' : '새 비밀번호 저장'}
          </button>
        </form>
      </div>
    </div>
  );
}



/** 카카오 말풍선 로고(브랜드 가이드: 노란 배경 #FEE500 + 검정 심볼). */
function KakaoMark() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" style={{ flexShrink: 0 }}>
      <path
        fill="#191919"
        d="M12 3C6.9 3 2.8 6.2 2.8 10.2c0 2.6 1.7 4.9 4.2 6.2-.2.8-.8 2.6-.9 3 0 .2.1.3.3.2.4-.1 3-2 3.5-2.4.7.1 1.4.2 2.1.2 5.1 0 9.2-3.2 9.2-7.2S17.1 3 12 3z"
      />
    </svg>
  );
}

/** Google 4색 G 로고(브랜드 가이드: 흰 배경 + 원색 G). */
function GoogleMark() {
  return (
    <svg width="19" height="19" viewBox="0 0 48 48" aria-hidden="true" style={{ flexShrink: 0 }}>
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.5l6.7-6.7C35.6 2.4 30.2 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.8 6.1C12.3 13.3 17.7 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.1 24.6c0-1.6-.1-2.8-.4-4.1H24v8.3h12.5c-.3 2.1-1.6 5.2-4.6 7.3l7.5 5.8c4.4-4.1 6.7-10.1 6.7-17.3z" />
      <path fill="#FBBC05" d="M10.4 28.7c-.5-1.5-.8-3-.8-4.7s.3-3.2.8-4.7L2.6 13.2C.9 16.4 0 20.1 0 24s.9 7.6 2.6 10.8l7.8-6.1z" />
      <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2 1.4-4.7 2.4-8.4 2.4-6.3 0-11.7-3.8-13.6-9.1l-7.8 6.1C6.5 42.6 14.6 48 24 48z" />
    </svg>
  );
}

const labelStyle = { fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)', display: 'block', marginBottom: '8px' };
const fieldWrap = { position: 'relative' };
const iconStyle = { position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' };
const inputStyle = {
  width: '100%',
  minHeight: '54px',
  padding: '14px 14px 14px 44px',
  fontSize: '1.0625rem',
  fontWeight: 600,
  color: 'var(--text-primary)',
  background: '#FFFFFF',
  border: '1.5px solid var(--border-color)',
  borderRadius: '14px',
  outline: 'none',
};

export default function AuthHome({ onAuthenticated, onGuest, initialNotice = '', initialError = '' }) {
  const configured = isSupabaseConfigured();
  const recovery = typeof window !== 'undefined' ? readRecoveryRedirect(window.location.hash) : null;
  // 만료·사용된 재설정 링크로 들어오면 해시에 error_description 이 붙는다 → 안내를 보여 주고 해시를 지운다.
  const recoveryExpired = typeof window !== 'undefined' ? Boolean(readRecoveryError(window.location.hash)) : false;
  const [recoveryDone, setRecoveryDone] = useState(false);
  const [recoveryNotice, setRecoveryNotice] = useState(
    recoveryExpired ? '비밀번호 재설정 링크가 만료되었거나 이미 사용되었어요. [비밀번호를 잊으셨나요?]에서 메일을 다시 받아 주세요.' : '',
  );
  const [mode, setMode] = useState('signin'); // signin | signup
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [resetMode, setResetMode] = useState(false);
  // 회원가입 필수 동의(이용약관·개인정보 처리방침 + 만 14세 이상). 로그인 탭에는 영향이 없다.
  const [agreeTerms, setAgreeTerms] = useState(false);
  // SNS 간편로그인 진행 상태 — 콜백으로 돌아온 첫 렌더부터 '로그인 중…'을 보여 준다.
  const [oauthBusy, setOauthBusy] = useState(() => {
    if (typeof window === 'undefined') return false;
    return hasOAuthCallback(window.location.href);
  });
  const [oauthProvider, setOauthProvider] = useState('');

  // 주소창의 오류 해시는 한 번만 읽고 지운다(새로고침해도 같은 안내가 계속 뜨지 않게).
  useEffect(() => {
    if (!recoveryExpired || typeof window === 'undefined') return;
    try { window.history.replaceState(null, '', window.location.pathname + window.location.search); } catch { /* 무시 */ }
  }, [recoveryExpired]);

  // 웹: 카카오/Google 로그인 후 `?code=…` 로 돌아오면 세션으로 바꾼다.
  // (Android 는 외부 브라우저에서 딥링크로 돌아오므로 App.jsx 가 처리한다.)
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const href = window.location.href;
    if (!hasOAuthCallback(href)) return undefined;
    let cancelled = false;
    (async () => {
      const result = await completeOAuthSignIn(href);
      if (cancelled) return;
      try { window.history.replaceState(null, '', window.location.pathname); } catch { /* 무시 */ }
      if (result.ok) {
        onAuthenticated(result.session);
        return;
      }
      setOauthBusy(false);
      setError(result.message);
    })();
    return () => { cancelled = true; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // 모든 훅을 호출한 뒤에 분기한다(훅 순서가 렌더마다 같아야 한다).
  if (oauthBusy && !error) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '14px', padding: '28px 18px', background: 'linear-gradient(180deg, #EEF2FF 0%, #F6F8FC 42%, #FFFFFF 100%)' }}>
        <div style={{ width: '56px', height: '56px', borderRadius: '16px', background: 'linear-gradient(135deg, #6366F1, #EC4899)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Sparkles size={28} color="#FFFFFF" aria-hidden="true" />
        </div>
        <p style={{ margin: 0, fontSize: '1.125rem', fontWeight: 800, color: 'var(--text-primary)' }}>로그인 중…</p>
        <p style={{ margin: 0, fontSize: '1rem', color: 'var(--text-secondary)' }}>
          {OAUTH_PROVIDER_NAMES[oauthProvider] || 'SNS'} 계정으로 들어오고 있어요. 잠시만 기다려 주세요.
        </p>
      </div>
    );
  }

  if (recovery && !recoveryDone) {
    return (
      <RecoveryScreen
        token={recovery.accessToken}
        onDone={() => { setRecoveryDone(true); setRecoveryNotice('새 비밀번호로 로그인해 주세요.'); }}
      />
    );
  }

  /** 카카오/Google 로그인 시작 — 웹은 이동, Android 는 외부 브라우저를 열고 딥링크로 돌아온다. */
  const startSocial = async (provider) => {
    if (busy || oauthBusy) return;
    setError('');
    setNotice('');
    setOauthProvider(provider);
    setOauthBusy(true);
    // GA4: 로그인 시작(방법). gtag 가 없으면 아무것도 하지 않는다.
    trackLoginStart(provider);
    const native = isNativeApp();
    // 웹: 앱 화면(/app)으로 돌아온다 — 2026-12-14 랜딩 분리 뒤 루트(/)는 정적 랜딩이라
    //      ?code= 를 받을 수 없다(로그인·비밀번호 재설정이 루트로 돌아오면 끝나지 않음).
    // 앱: 인앱 WebView 주소(https://localhost)는 콜백을 못 받으므로 딥링크.
    const redirectTo = native ? NATIVE_OAUTH_REDIRECT : `${appBaseUrl()}/app`;
    const prepared = await prepareOAuthSignIn(provider, redirectTo);
    if (!prepared.ok) {
      setOauthBusy(false);
      setError(prepared.message);
      return;
    }
    if (native) {
      const opened = await openExternalAuth(prepared.url);
      setOauthBusy(false);
      if (!opened.ok) {
        setError(opened.message);
        return;
      }
      setNotice(`${OAUTH_PROVIDER_NAMES[provider]} 화면에서 로그인을 마치면 앱으로 돌아와요.`);
      return;
    }
    window.location.assign(prepared.url);
  };

  const switchMode = (next) => {
    if (busy) return;
    setMode(next);
    setError('');
    setNotice('');
    setResetMode(false);
    // 동의는 회원가입 화면에서만 의미가 있다 — 탭을 옮기면 다시 확인하게 한다.
    if (next !== 'signup') setAgreeTerms(false);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setError('');
    setNotice('');

    const cleanEmail = email.trim();
    if (!EMAIL_RE.test(cleanEmail)) {
      setError('이메일 주소를 정확히 입력해 주세요. (예: name@example.com)');
      return;
    }
    if (password.length < 6) {
      setError('비밀번호는 6자 이상으로 정해 주세요.');
      return;
    }
    // 회원가입은 약관·방침 동의와 만 14세 이상 확인이 있어야 보낸다(Enter 제출도 여기서 막힌다).
    if (mode === 'signup' && !agreeTerms) {
      setError('회원가입하려면 이용약관·개인정보 처리방침 동의(필수)와 만 14세 이상 확인에 체크해 주세요.');
      return;
    }

    setBusy(true);
    // GA4: 로그인 시작(이메일 로그인·회원가입). 이메일 주소는 보내지 않는다.
    trackLoginStart(mode === 'signup' ? 'email_signup' : 'email_signin');
    try {
      const result = mode === 'signup'
        ? await signUp({ email: cleanEmail, password, name })
        : await signInWithPassword({ email: cleanEmail, password });
      if (result.ok) {
        onAuthenticated(result.session);
        return;
      }
      setError(result.message);
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async () => {
    if (busy) return;
    setError('');
    setNotice('');
    const cleanEmail = email.trim();
    if (!EMAIL_RE.test(cleanEmail)) {
      setError('가입한 이메일 주소를 먼저 입력해 주세요.');
      return;
    }
    setBusy(true);
    try {
      // 앱(Android)에서는 window.location.origin 이 https://localhost 라 메일 링크가 열리지 않는다
      // → 스토어 배포 도메인(VITE_APP_BASE_URL 또는 기본값)의 앱 화면(/app)으로 고정한다.
      //   루트(/)는 정적 랜딩이라 #access_token=…type=recovery 를 처리하지 않는다.
      const redirectTo = `${appBaseUrl()}/app`;
      const result = await requestPasswordReset(cleanEmail, redirectTo);
      if (result.ok) setNotice(result.message);
      else setError(result.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="auth-home"
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '14px',
        padding: '20px 18px 24px',
        background: 'linear-gradient(180deg, #EEF2FF 0%, #F6F8FC 42%, #FFFFFF 100%)',
      }}
    >
      {/* 브랜드 */}
      <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
        <div
          style={{
            width: '64px', height: '64px', borderRadius: '18px',
            background: 'linear-gradient(135deg, #6366F1, #EC4899)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            boxShadow: '0 12px 26px -10px rgba(99, 102, 241, 0.6)',
          }}
        >
          <Sparkles size={32} color="#FFFFFF" aria-hidden="true" />
        </div>
        <h1 style={{ fontSize: '1.75rem', fontWeight: 900, letterSpacing: '-0.5px', color: 'var(--text-primary)', lineHeight: 1.2 }}>
          성공플래너
        </h1>
        <p style={{ fontSize: '1.0625rem', fontWeight: 600, color: 'var(--text-secondary)', lineHeight: 1.5, margin: 0 }}>
          매일의 작은 성공을 쌓는 습관 플래너
        </p>
      </div>

      <div
        className="glass-card auth-card"
        style={{
          width: '100%', maxWidth: '430px', background: '#FFFFFF',
          border: '1px solid var(--border-color)', borderRadius: '20px',
          padding: '18px 18px 16px', display: 'flex', flexDirection: 'column', gap: '12px',
          boxShadow: '0 18px 40px -28px rgba(15, 23, 42, 0.35)',
        }}
      >
        {(recoveryNotice || initialNotice) && !notice && !error && (
          <p role="status" style={{ margin: 0, padding: '11px 13px', borderRadius: '11px', background: 'rgba(16, 185, 129, 0.1)', border: '1px solid rgba(16, 185, 129, 0.35)', color: '#047857', fontSize: '0.9375rem', fontWeight: 700, lineHeight: 1.5 }}>
            {recoveryNotice || initialNotice}
          </p>
        )}
        {(error || initialError) && (
          <p role="alert" style={{ margin: 0, padding: '11px 13px', borderRadius: '11px', background: 'rgba(239, 68, 68, 0.09)', border: '1px solid rgba(239, 68, 68, 0.35)', color: '#B91C1C', fontSize: '0.9375rem', fontWeight: 700, lineHeight: 1.5 }}>
            {error || initialError}
          </p>
        )}

        {/* 게스트 1분 체험 — 로그인 폼보다 먼저, 카드 맨 위에 둔다.
            (2026-12-18 1-06 §4: /app 직접 접속에서도 게스트 체험 버튼이 첫 화면에서 바로 보이게) */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <button
            type="button"
            onClick={onGuest}
            style={{
              width: '100%', minHeight: '56px', borderRadius: '14px', cursor: 'pointer',
              background: 'linear-gradient(135deg, #0D9488, #14B8A6)', border: 'none',
              color: '#FFFFFF', fontSize: '1.125rem', fontWeight: 900,
              boxShadow: '0 8px 18px -12px rgba(13, 148, 136, 0.9)',
            }}
          >
            로그인 없이 체험하기
          </button>
          <p style={{ margin: 0, fontSize: '0.9375rem', fontWeight: 600, color: 'var(--text-secondary)', textAlign: 'center', lineHeight: 1.45 }}>
            가입 없이 시작하고, 저장할 때 로그인해요
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--text-muted)', fontSize: '0.875rem', fontWeight: 700 }}>
          <span style={{ flex: 1, height: '1px', background: 'var(--border-color)' }} />
          또는 계정으로 로그인
          <span style={{ flex: 1, height: '1px', background: 'var(--border-color)' }} />
        </div>

        {/* SNS 간편로그인 — 카카오·Google 둘 다 제공하고 사용자가 고른다 */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <button
            type="button"
            onClick={() => {
              if (!KAKAO_LOGIN_READY) {
                setError('');
                setNotice('카카오 연동 준비 중이에요. Google·이메일로 먼저 시작하실 수 있어요.');
                return;
              }
              startSocial('kakao');
            }}
            disabled={busy || oauthBusy}
            aria-label="카카오로 시작하기"
            aria-describedby={KAKAO_LOGIN_READY ? undefined : 'kakao-soon-badge'}
            style={{
              width: '100%', minHeight: '52px', borderRadius: '14px', cursor: 'pointer',
              background: '#FEE500', border: '1px solid #FEE500', color: '#191919',
              fontSize: '1.0625rem', fontWeight: 800,
              display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
              opacity: busy || oauthBusy ? 0.6 : 1,
            }}
          >
            <KakaoMark />
            카카오로 시작하기
            {!KAKAO_LOGIN_READY && (
              <span
                id="kakao-soon-badge"
                style={{
                  fontSize: '0.875rem', fontWeight: 800, lineHeight: 1,
                  padding: '4px 8px', borderRadius: '999px',
                  background: 'rgba(25, 25, 25, 0.12)', color: '#3F2B00',
                }}
              >
                준비 중
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => startSocial('google')}
            disabled={busy || oauthBusy}
            aria-label="Google로 시작하기"
            style={{
              width: '100%', minHeight: '52px', borderRadius: '14px', cursor: 'pointer',
              background: '#FFFFFF', border: '1.5px solid var(--border-color)', color: 'var(--text-primary)',
              fontSize: '1.0625rem', fontWeight: 800,
              display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
              opacity: busy || oauthBusy ? 0.6 : 1,
            }}
          >
            <GoogleMark />
            Google로 시작하기
          </button>
          {!configured && (
            <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              지금은 계정 서버에 연결되어 있지 않아 간편로그인을 쓸 수 없어요.
            </p>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--text-muted)', fontSize: '0.875rem', fontWeight: 700 }}>
          <span style={{ flex: 1, height: '1px', background: 'var(--border-color)' }} />
          또는 이메일로 로그인
          <span style={{ flex: 1, height: '1px', background: 'var(--border-color)' }} />
        </div>

        {/* 탭: 로그인 / 회원가입 */}
        <div role="tablist" aria-label="로그인 또는 회원가입" style={{ display: 'flex', gap: '6px', background: 'var(--bg-subtle)', padding: '5px', borderRadius: '14px' }}>
          {[
            { id: 'signin', label: '로그인' },
            { id: 'signup', label: '회원가입' },
          ].map((tab) => {
            const selected = mode === tab.id && !resetMode;
            return (
              <button
                key={tab.id}
                role="tab"
                aria-selected={selected}
                type="button"
                onClick={() => switchMode(tab.id)}
                style={{
                  flex: 1, minHeight: '46px', borderRadius: '11px', border: 'none', cursor: 'pointer',
                  fontSize: '1.0625rem', fontWeight: 800,
                  background: selected ? '#FFFFFF' : 'transparent',
                  color: selected ? '#4338CA' : 'var(--text-secondary)',
                  boxShadow: selected ? '0 2px 8px -4px rgba(15, 23, 42, 0.35)' : 'none',
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {resetMode ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <h2 style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>비밀번호 재설정</h2>
            <p style={{ fontSize: '1rem', color: 'var(--text-secondary)', lineHeight: 1.55, margin: 0 }}>
              가입한 이메일로 재설정 메일을 보내 드려요. 메일의 링크를 누르면 새 비밀번호를 정할 수 있어요.
            </p>
            <div>
              <label htmlFor="reset-email" style={labelStyle}>이메일</label>
              <div style={fieldWrap}>
                <Mail size={20} style={iconStyle} aria-hidden="true" />
                <input
                  id="reset-email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  placeholder="name@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  style={inputStyle}
                />
              </div>
            </div>
            <button
              type="button"
              onClick={handleReset}
              disabled={busy}
              className="glass-button"
              style={{ width: '100%', minHeight: '54px', fontSize: '1.0625rem', fontWeight: 800, opacity: busy ? 0.7 : 1 }}
            >
              {busy ? '보내는 중…' : '재설정 메일 받기'}
            </button>
            <button
              type="button"
              onClick={() => { setResetMode(false); setError(''); setNotice(''); }}
              style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', fontSize: '1rem', fontWeight: 700, cursor: 'pointer', padding: '6px' }}
            >
              ← 로그인으로 돌아가기
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }} noValidate>
            {mode === 'signup' && (
              <div>
                <label htmlFor="auth-name" style={labelStyle}>이름 또는 닉네임 <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>(선택)</span></label>
                <div style={fieldWrap}>
                  <User size={20} style={iconStyle} aria-hidden="true" />
                  <input
                    id="auth-name"
                    type="text"
                    autoComplete="nickname"
                    placeholder="예: 성공 러너"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    style={inputStyle}
                  />
                </div>
              </div>
            )}

            <div>
              <label htmlFor="auth-email" style={labelStyle}>이메일</label>
              <div style={fieldWrap}>
                <Mail size={20} style={iconStyle} aria-hidden="true" />
                <input
                  id="auth-email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  placeholder="name@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  style={inputStyle}
                  required
                />
              </div>
            </div>

            <div>
              <label htmlFor="auth-password" style={labelStyle}>비밀번호</label>
              <div style={fieldWrap}>
                <Lock size={20} style={iconStyle} aria-hidden="true" />
                <input
                  id="auth-password"
                  type="password"
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  placeholder="6자 이상"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  style={inputStyle}
                  required
                />
              </div>
              {mode === 'signin' && (
                <button
                  type="button"
                  onClick={() => { setResetMode(true); setError(''); setNotice(''); }}
                  style={{ marginTop: '4px', minHeight: '44px', background: 'none', border: 'none', color: '#4338CA', fontSize: '0.9375rem', fontWeight: 700, cursor: 'pointer', padding: '0 2px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                >
                  <HelpCircle size={15} aria-hidden="true" /> 비밀번호를 잊으셨나요?
                </button>
              )}
            </div>

            {mode === 'signup' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {/* 필수 동의 — 시력이 좋지 않은 이용자도 읽고 누를 수 있게 16px·고대비·최소 48px 터치 높이 */}
                <label
                  htmlFor="auth-agree"
                  style={{
                    display: 'flex', alignItems: 'flex-start', gap: '10px',
                    minHeight: '48px', boxSizing: 'border-box', padding: '11px 12px',
                    background: agreeTerms ? 'rgba(67, 56, 202, 0.06)' : 'var(--bg-subtle)',
                    border: `1.5px solid ${agreeTerms ? '#4338CA' : 'var(--border-color)'}`,
                    borderRadius: '12px', cursor: 'pointer',
                    fontSize: '1rem', fontWeight: 600, lineHeight: 1.55, color: 'var(--text-primary)',
                  }}
                >
                  <input
                    id="auth-agree"
                    type="checkbox"
                    checked={agreeTerms}
                    onChange={(e) => setAgreeTerms(e.target.checked)}
                    style={{ width: '22px', height: '22px', flexShrink: 0, marginTop: '2px', accentColor: '#4338CA', cursor: 'pointer' }}
                  />
                  <span>
                    <a
                      href="/terms.html"
                      target="_blank"
                      rel="noopener"
                      onClick={(e) => e.stopPropagation()}
                      style={{ color: '#4338CA', fontWeight: 800, textDecoration: 'underline', textUnderlineOffset: '2px' }}
                    >이용약관</a>
                    과{' '}
                    <a
                      href="/privacy.html"
                      target="_blank"
                      rel="noopener"
                      onClick={(e) => e.stopPropagation()}
                      style={{ color: '#4338CA', fontWeight: 800, textDecoration: 'underline', textUnderlineOffset: '2px' }}
                    >개인정보 처리방침</a>
                    (필수), 만 14세 이상에 동의합니다.
                  </span>
                </label>
                {!agreeTerms && (
                  <p style={{ margin: 0, fontSize: '0.9375rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                    회원가입하려면 위 동의에 체크해 주세요.
                  </p>
                )}
              </div>
            )}

            {notice && (
              <p role="status" style={{ margin: 0, padding: '11px 13px', borderRadius: '11px', background: 'rgba(16, 185, 129, 0.1)', border: '1px solid rgba(16, 185, 129, 0.35)', color: '#047857', fontSize: '0.9375rem', fontWeight: 700, lineHeight: 1.5 }}>
                {notice}
              </p>
            )}

            <button
              type="submit"
              className="glass-button"
              disabled={busy || !configured || (mode === 'signup' && !agreeTerms)}
              style={{
                width: '100%', minHeight: '56px', marginTop: '2px',
                fontSize: '1.125rem', fontWeight: 900,
                background: 'linear-gradient(135deg, #6366F1, #8B5CF6)',
                border: 'none', color: '#FFFFFF',
                opacity: busy || !configured || (mode === 'signup' && !agreeTerms) ? 0.6 : 1,
                display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
              }}
            >
              {busy ? '잠시만요…' : (mode === 'signup' ? '회원가입' : '로그인')}
              {!busy && <ArrowRight size={19} aria-hidden="true" />}
            </button>

            {!configured && (
              <p style={{ margin: 0, fontSize: '0.9375rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                지금은 계정 서버에 연결되어 있지 않아 로그인을 쓸 수 없어요. 위의 <strong>로그인 없이 체험하기</strong>로 앱을 사용할 수 있습니다.
              </p>
            )}
          </form>
        )}

        {/* 게스트 버튼은 카드 맨 위에 있다. 아래 안내는 로그인했을 때 이어지는 기록에 대한 설명이다. */}
        <p style={{ display: 'flex', gap: '8px', alignItems: 'flex-start', margin: 0, fontSize: '0.9375rem', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
          <ShieldCheck size={18} color="#4338CA" aria-hidden="true" style={{ flexShrink: 0, marginTop: '2px' }} />
          <span>
            로그인하면 <strong>기기를 바꿔도 기록과 포인트가 그대로</strong> 이어져요.
            카카오·Google 계정이나 이메일로 로그인할 수 있고, 기록은 본인 계정만 볼 수 있습니다.
          </span>
        </p>
      </div>

      {/* Android 앱 출시 안내(P1-4) — 카드 아래·정책 링크 위 자리.
          375×812 첫 화면에서 로그인·게스트 버튼이 밀리지 않도록 카드보다 아래에 둔다.
          시력이 좋지 않은 사용자를 위해 16px·굵게·고대비(#1E1B4B on #EEF2FF ≈ 14:1)를 유지하고
          작은 회색 글씨를 쓰지 않는다. 「로그인 없이 체험하기」는 바로 위 카드에 있다.
          앱을 설치한 사람에게는 「앱은 출시 준비 중」이 사실과 다르므로 네이티브(Android)에서는 숨긴다. */}
      {!isNativeApp() && (
        <section
          aria-label="Android 앱 출시 안내"
          data-testid="android-release-notice"
          style={{
            width: '100%', maxWidth: '430px', boxSizing: 'border-box',
            display: 'flex', alignItems: 'flex-start', gap: '10px',
            padding: '14px 16px', borderRadius: '16px',
            background: '#EEF2FF', border: '1.5px solid #C7D2FE',
          }}
        >
          <Smartphone size={22} color="#3730A3" aria-hidden="true" style={{ flexShrink: 0, marginTop: '2px' }} />
          <p style={{ margin: 0, fontSize: '1rem', fontWeight: 700, lineHeight: 1.6, letterSpacing: '-0.1px', color: '#1E1B4B' }}>
            웹에서 먼저 써 보세요. Android 앱은 Google Play 출시를 준비 중입니다.
            위의 「로그인 없이 체험하기」를 누르면 가입 없이 바로 시작합니다.
          </p>
        </section>
      )}

      {/* 정책 안내 — 로그인 탭에서도 손가락으로 누를 수 있게 각 링크를 min-height 44px로 두고,
          375px에서 「개인정보 처리방침」 같은 제목이 어절 중간에서 끊기지 않게 nowrap 한다.
          광고·포인트 정책은 이 앱의 보상형 광고·포인트 동작을 고지하는 문서라 푸터와 함께 여기에도 건다. */}
      <nav aria-label="정책 안내" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, auto)', justifyContent: 'center', alignItems: 'center', columnGap: '14px', width: '100%', maxWidth: '430px', boxSizing: 'border-box', fontSize: '0.9375rem', fontWeight: 600 }}>
        {[
          { href: '/privacy.html', label: '개인정보 처리방침' },
          { href: '/terms.html', label: '이용약관' },
          { href: '/reward-policy.html', label: '광고·포인트 정책' },
          { href: '/account-deletion.html', label: '계정 삭제 안내' },
        ].map((link) => (
          <a
            key={link.href}
            href={link.href}
            style={{
              color: 'var(--text-secondary)', minHeight: '44px', padding: '0 4px',
              display: 'inline-flex', alignItems: 'center', whiteSpace: 'nowrap',
            }}
          >{link.label}</a>
        ))}
      </nav>
    </div>
  );
}
