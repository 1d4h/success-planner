import React, { useEffect, useRef, useState } from 'react';
import { RotateCcw, AlertTriangle } from 'lucide-react';

/**
 * 내 데이터 초기화 (로컬 기록 초기화).
 *  - 성공플래너의 기록은 서버가 아니라 이 기기(localStorage)에만 저장된다.
 *  - 계정·데이터 삭제 안내(/account-deletion)의 "앱 안에서 기록만 지우기" 경로에 해당한다.
 *  - 모든 탭 아래 푸터에서 항상 닿을 수 있고, 확인 모달을 거쳐야만 실행된다(되돌릴 수 없다).
 *  - 2026-12-10 큰글씨·간결 개편: 3줄 설명을 「이 기기에만 저장 · 앱 삭제 시 초기화」 두 줄로 줄였다.
 */
export default function DataResetPanel({ onReset }) {
  const [open, setOpen] = useState(false);
  const cancelRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    cancelRef.current?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const confirmReset = () => {
    setOpen(false);
    onReset();
  };

  return (
    <section
      className="glass-card"
      aria-labelledby="data-reset-title"
      style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '10px' }}
    >
      <h3 id="data-reset-title" style={{ fontSize: '1.0625rem', fontWeight: 800 }}>
        🗂️ 내 기록 관리
      </h3>
      <p style={{ fontSize: '0.9375rem', color: 'var(--text-secondary)', lineHeight: 1.5, fontWeight: 600 }}>
        기록은 <strong style={{ color: 'var(--text-primary)' }}>이 기기에만</strong> 저장됩니다.<br />
        앱을 지우면 기록도 사라져요.
      </p>
      <button
        type="button"
        className="glass-button"
        onClick={() => setOpen(true)}
        style={{
          alignSelf: 'flex-start',
          minHeight: '44px',
          padding: '10px 16px',
          fontSize: '0.9375rem',
          fontWeight: 800,
          background: 'rgba(239, 68, 68, 0.08)',
          border: '1px solid rgba(239, 68, 68, 0.35)',
          color: 'var(--accent-red-text)',
          cursor: 'pointer',
        }}
      >
        <RotateCcw size={16} aria-hidden="true" /> 로컬 기록 초기화
      </button>

      {open && (
        <div
          style={{
            position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.45)', backdropFilter: 'blur(6px)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1200, padding: '20px',
          }}
          onClick={(e) => { if (e.target === e.currentTarget) setOpen(false); }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="data-reset-dialog-title"
            aria-describedby="data-reset-dialog-desc"
            className="glass-card"
            style={{ maxWidth: '420px', width: '100%', padding: '22px', display: 'flex', flexDirection: 'column', gap: '12px', maxHeight: 'calc(100vh - 40px)', overflowY: 'auto' }}
          >
            <h2 id="data-reset-dialog-title" style={{ fontSize: '1.1875rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px', lineHeight: 1.3 }}>
              <AlertTriangle size={20} color="#B91C1C" aria-hidden="true" />
              모든 기록을 초기화할까요?
            </h2>
            <p id="data-reset-dialog-desc" style={{ fontSize: '1rem', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
              아래 기록이 모두 삭제되고 처음 설치한 상태가 됩니다.
              <strong style={{ color: 'var(--accent-red-text)' }}> 한 번 초기화하면 되돌릴 수 없습니다.</strong>
            </p>
            <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '5px', fontSize: '0.9375rem', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
              <li>· 미라클 모닝·출석 기록과 연속 기록</li>
              <li>· 목표 트리와 실행 항목</li>
              <li>· 보유 포인트</li>
              <li>· 언어·알림·목표 기상 시간</li>
            </ul>
            <div style={{ display: 'flex', gap: '8px', marginTop: '4px' }}>
              <button
                ref={cancelRef}
                type="button"
                className="glass-button"
                onClick={() => setOpen(false)}
                style={{ flex: 1, minHeight: '50px', fontSize: '1rem', fontWeight: 700, padding: '12px' }}
              >
                취소
              </button>
              <button
                type="button"
                className="glass-button"
                onClick={confirmReset}
                style={{
                  flex: 1, minHeight: '50px', fontSize: '1rem', fontWeight: 800, padding: '12px',
                  background: 'linear-gradient(135deg, #EF4444, #B91C1C)', border: 'none', color: '#FFF', cursor: 'pointer',
                }}
              >
                초기화
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
