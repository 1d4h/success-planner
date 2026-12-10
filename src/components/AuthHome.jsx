import React, { useEffect, useState } from 'react';
import { Sparkles, Mail, Lock, User, ArrowRight, ShieldCheck, HelpCircle } from 'lucide-react';
import {
  signInWithPassword,
  signUp,
  requestPasswordReset,
  updatePassword,
  readRecoveryRedirect,
  readRecoveryError,
  isSupabaseConfigured,
} from '../lib/supabaseAuth';
import { appBaseUrl } from '../lib/appBaseUrl';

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

export default function AuthHome({ onAuthenticated, onGuest, initialNotice = '' }) {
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

  // 주소창의 오류 해시는 한 번만 읽고 지운다(새로고침해도 같은 안내가 계속 뜨지 않게).
  useEffect(() => {
    if (!recoveryExpired || typeof window === 'undefined') return;
    try { window.history.replaceState(null, '', window.location.pathname + window.location.search); } catch { /* 무시 */ }
  }, [recoveryExpired]);

  // 모든 훅을 호출한 뒤에 분기한다(훅 순서가 렌더마다 같아야 한다).
  if (recovery && !recoveryDone) {
    return (
      <RecoveryScreen
        token={recovery.accessToken}
        onDone={() => { setRecoveryDone(true); setRecoveryNotice('새 비밀번호로 로그인해 주세요.'); }}
      />
    );
  }

  const switchMode = (next) => {
    if (busy) return;
    setMode(next);
    setError('');
    setNotice('');
    setResetMode(false);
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

    setBusy(true);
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
      // → 스토어 배포 도메인(VITE_APP_BASE_URL 또는 기본값)으로 고정한다.
      const redirectTo = `${appBaseUrl()}/`;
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
        gap: '18px',
        padding: '28px 18px 36px',
        background: 'linear-gradient(180deg, #EEF2FF 0%, #F6F8FC 42%, #FFFFFF 100%)',
      }}
    >
      {/* 브랜드 */}
      <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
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
          padding: '22px 20px 20px', display: 'flex', flexDirection: 'column', gap: '16px',
          boxShadow: '0 18px 40px -28px rgba(15, 23, 42, 0.35)',
        }}
      >
        {(recoveryNotice || initialNotice) && !notice && (
          <p role="status" style={{ margin: 0, padding: '11px 13px', borderRadius: '11px', background: 'rgba(16, 185, 129, 0.1)', border: '1px solid rgba(16, 185, 129, 0.35)', color: '#047857', fontSize: '0.9375rem', fontWeight: 700, lineHeight: 1.5 }}>
            {recoveryNotice || initialNotice}
          </p>
        )}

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
                  style={{ marginTop: '8px', background: 'none', border: 'none', color: '#4338CA', fontSize: '0.9375rem', fontWeight: 700, cursor: 'pointer', padding: '2px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                >
                  <HelpCircle size={15} aria-hidden="true" /> 비밀번호를 잊으셨나요?
                </button>
              )}
            </div>

            {error && (
              <p role="alert" style={{ margin: 0, padding: '11px 13px', borderRadius: '11px', background: 'rgba(239, 68, 68, 0.09)', border: '1px solid rgba(239, 68, 68, 0.35)', color: '#B91C1C', fontSize: '0.9375rem', fontWeight: 700, lineHeight: 1.5 }}>
                {error}
              </p>
            )}
            {notice && (
              <p role="status" style={{ margin: 0, padding: '11px 13px', borderRadius: '11px', background: 'rgba(16, 185, 129, 0.1)', border: '1px solid rgba(16, 185, 129, 0.35)', color: '#047857', fontSize: '0.9375rem', fontWeight: 700, lineHeight: 1.5 }}>
                {notice}
              </p>
            )}

            <button
              type="submit"
              className="glass-button"
              disabled={busy || !configured}
              style={{
                width: '100%', minHeight: '56px', marginTop: '2px',
                fontSize: '1.125rem', fontWeight: 900,
                background: 'linear-gradient(135deg, #6366F1, #8B5CF6)',
                border: 'none', color: '#FFFFFF',
                opacity: busy || !configured ? 0.6 : 1,
                display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
              }}
            >
              {busy ? '잠시만요…' : (mode === 'signup' ? '회원가입' : '로그인')}
              {!busy && <ArrowRight size={19} aria-hidden="true" />}
            </button>

            {!configured && (
              <p style={{ margin: 0, fontSize: '0.9375rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                지금은 계정 서버에 연결되어 있지 않아 로그인을 쓸 수 없어요. 아래 <strong>로그인 없이 체험하기</strong>로 앱을 사용할 수 있습니다.
              </p>
            )}
          </form>
        )}

        {/* 게스트 진입 */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--text-muted)', fontSize: '0.9375rem', fontWeight: 700 }}>
          <span style={{ flex: 1, height: '1px', background: 'var(--border-color)' }} />
          또는
          <span style={{ flex: 1, height: '1px', background: 'var(--border-color)' }} />
        </div>
        <button
          type="button"
          onClick={onGuest}
          style={{
            width: '100%', minHeight: '52px', borderRadius: '14px', cursor: 'pointer',
            background: 'var(--bg-subtle)', border: '1.5px solid var(--border-color)',
            color: 'var(--text-primary)', fontSize: '1.0625rem', fontWeight: 800,
          }}
        >
          로그인 없이 체험하기
        </button>

        <p style={{ display: 'flex', gap: '8px', alignItems: 'flex-start', margin: 0, fontSize: '0.9375rem', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
          <ShieldCheck size={18} color="#4338CA" aria-hidden="true" style={{ flexShrink: 0, marginTop: '2px' }} />
          <span>
            로그인하면 <strong>기기를 바꿔도 기록과 포인트가 그대로</strong> 이어져요.
            계정은 이메일·비밀번호만 받고, 기록은 본인 계정만 볼 수 있습니다.
          </span>
        </p>
      </div>

      <nav aria-label="정책 안내" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '10px', fontSize: '0.9375rem', fontWeight: 600 }}>
        <a href="/privacy.html" style={{ color: 'var(--text-secondary)' }}>개인정보 처리방침</a>
        <span aria-hidden="true" style={{ color: 'var(--border-color)' }}>·</span>
        <a href="/terms.html" style={{ color: 'var(--text-secondary)' }}>이용약관</a>
        <span aria-hidden="true" style={{ color: 'var(--border-color)' }}>·</span>
        <a href="/account-deletion.html" style={{ color: 'var(--text-secondary)' }}>계정 삭제 안내</a>
      </nav>
    </div>
  );
}
