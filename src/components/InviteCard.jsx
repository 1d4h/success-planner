import React, { useState } from 'react';
import { Users, Copy, Check } from 'lucide-react';

/** 초대 코드 (UI 스텁 — 보상은 서버 검증 후 지급 예정) */
export default function InviteCard({ invite, onRegister, onCopied }) {
  const [input, setInput] = useState('');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(invite.myCode);
    } catch {
      // 클립보드 권한이 없으면 선택 가능한 텍스트로 안내
      window.prompt('아래 코드를 복사하세요', invite.myCode);
    }
    setCopied(true);
    onCopied?.();
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const res = onRegister(input);
    if (res.ok) {
      setError('');
      setInput('');
    } else {
      setError(res.message);
    }
  };

  return (
    <section className="glass-card" aria-labelledby="invite-title" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
      <h3 id="invite-title" style={{ fontSize: '1rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
        <Users size={18} color="#6D28D9" aria-hidden="true" /> 친구 초대
      </h3>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
        <span style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>내 초대 코드</span>
        <code style={{ fontSize: '1rem', fontWeight: 800, letterSpacing: '1px', color: 'var(--accent-violet-text)' }}>{invite.myCode}</code>
        <button type="button" className="glass-button" onClick={handleCopy} aria-label="내 초대 코드 복사" style={{ padding: '4px 10px', fontSize: '0.875rem' }}>
          {copied ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />} {copied ? '복사됨' : '복사'}
        </button>
      </div>

      {invite.registeredCode ? (
        <p role="status" style={{ fontSize: '0.875rem', color: 'var(--accent-green-text)' }}>
          ✔ 친구 코드 {invite.registeredCode} 등록 완료 · 서버 확인 후 보상이 지급될 예정이에요.
        </p>
      ) : (
        <form onSubmit={handleSubmit} style={{ display: 'flex', gap: '6px' }} noValidate>
          <label htmlFor="friend-invite-code" style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>친구 초대 코드</label>
          <input
            id="friend-invite-code"
            className="glass-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="친구 코드 입력 (예: SP-AB23CD)"
            aria-invalid={!!error}
            aria-describedby={error ? 'friend-invite-error' : undefined}
            autoComplete="off"
            style={{ flex: 1, fontSize: '0.9375rem', padding: '6px 10px', textTransform: 'uppercase' }}
          />
          <button type="submit" className="glass-button" style={{ padding: '6px 12px', fontSize: '0.9375rem', whiteSpace: 'nowrap' }}>등록</button>
        </form>
      )}
      {error && <p id="friend-invite-error" role="alert" style={{ fontSize: '0.875rem', color: 'var(--accent-red-text)' }}>{error}</p>}
      <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)' }}>
        ⚠️ 초대 보상은 부정 사용 방지를 위해 서버 검증 후 지급됩니다. (현재는 코드 등록만 기록돼요)
      </p>
    </section>
  );
}
