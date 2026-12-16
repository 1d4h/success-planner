import React, { useEffect, useRef, useState } from 'react';
import { Tv, X, Gift, AlertTriangle, Loader2 } from 'lucide-react';
import { WEB_SIMULATION_SECONDS } from '../lib/admob';

/**
 * 보상형 광고 모달
 *  - phase 'watching'  : (웹 폴백) 5초 카운트다운 시뮬레이션. 끝까지 봐야 보상 버튼 활성화
 *  - phase 'verifying' : 보상 검증 중 — 「닫기」·ESC 로 빠져나올 수 있다(onDismissVerifying).
 *                        닫아도 뒤에서 진행 중인 확인은 App 이 정리한다(모달만 닫히고 버튼 잠금은 풀린다).
 *  - phase 'result'    : 적립 완료 / 미적립 사유
 * ※ 실제 광고가 아닌 데모 화면이다. AdSense 광고를 이 흐름에 넣지 말 것(정책 위반).
 */
export default function RewardedAdModal({ modal, onComplete, onCancel, onClose, onDismissVerifying }) {
  const [secondsLeft, setSecondsLeft] = useState(WEB_SIMULATION_SECONDS);
  const dialogRef = useRef(null);
  const primaryRef = useRef(null);
  const restoreFocusRef = useRef(null);
  const phase = modal?.phase;
  const watchingDone = phase === 'watching' && secondsLeft === 0;

  useEffect(() => {
    if (phase !== 'watching') return undefined;
    setSecondsLeft(WEB_SIMULATION_SECONDS);
    const timer = setInterval(() => {
      setSecondsLeft((s) => {
        if (s <= 1) {
          clearInterval(timer);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [phase, modal?.id]);

  // 열릴 때 포커스 이동, 닫힐 때 원래 위치로 복원
  useEffect(() => {
    if (modal) {
      if (!restoreFocusRef.current) restoreFocusRef.current = document.activeElement;
      setTimeout(() => (primaryRef.current || dialogRef.current)?.focus(), 0);
    } else if (restoreFocusRef.current) {
      restoreFocusRef.current.focus?.();
      restoreFocusRef.current = null;
    }
  }, [modal, phase, watchingDone]);

  if (!modal) return null;

  const dismissVerifying = () => (onDismissVerifying ?? onClose)?.();

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      if (phase === 'watching') onCancel();
      else if (phase === 'verifying') dismissVerifying();
      else if (phase === 'result') onClose();
    }
    if (e.key === 'Tab') {
      // 간단한 포커스 트랩
      const focusables = dialogRef.current?.querySelectorAll('button:not([disabled])');
      if (!focusables || focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  };

  const result = modal.result;

  return (
    <div
      style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.45)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="reward-ad-title"
        aria-describedby="reward-ad-desc"
        tabIndex={-1}
        onKeyDown={handleKeyDown}
        className="glass-card"
        style={{ width: '100%', maxWidth: '380px', padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px', background: '#FFFFFF', outline: 'none' }}
      >
        {phase === 'watching' && (
          <>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <h2 id="reward-ad-title" style={{ fontSize: '1.25rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Tv size={20} aria-hidden="true" /> 보상형 광고 시청
              </h2>
              <span style={{ fontSize: '0.875rem', fontWeight: 800, padding: '3px 8px', borderRadius: '6px', background: 'rgba(245, 158, 11, 0.14)', color: 'var(--accent-amber-text)' }}>
                테스트 · 시뮬레이션
              </span>
            </div>
            <div
              aria-hidden="true"
              style={{ height: '150px', borderRadius: 'var(--radius-md)', background: 'linear-gradient(135deg, #EEF2FF, #E0E7FF)', border: '1px solid #DDE3F5', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '2.6rem', fontWeight: 800, color: '#4F46E5' }}
            >
              {watchingDone ? '🎁' : secondsLeft}
            </div>
            <p id="reward-ad-desc" role="status" aria-live="polite" style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-secondary)', textAlign: 'center', lineHeight: 1.45 }}>
              {watchingDone
                ? '광고 시청 완료! 보상을 받으세요.'
                : `광고 시청 중… ${secondsLeft}초 후 보상을 받을 수 있어요.`}
            </p>
            <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', textAlign: 'center', lineHeight: 1.45 }}>
              웹에서는 데모 화면이 표시됩니다. 앱(AdMob)에서는 실제 보상형 광고가 재생됩니다.
            </p>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button type="button" onClick={onCancel} className="glass-button" style={{ flex: 1, minHeight: '48px', padding: '10px 8px', fontSize: '0.9375rem', background: 'var(--bg-subtle)', color: 'var(--text-primary)' }}>
                <X size={16} aria-hidden="true" /> 닫기 (보상 없음)
              </button>
              <button
                ref={watchingDone ? primaryRef : null}
                type="button"
                onClick={onComplete}
                disabled={!watchingDone}
                className="glass-button"
                style={{ flex: 1, minHeight: '48px', padding: '10px 8px', fontSize: '0.9375rem', fontWeight: 800, background: watchingDone ? 'linear-gradient(135deg, #10B981, #059669)' : 'var(--bg-subtle)', cursor: watchingDone ? 'pointer' : 'not-allowed', opacity: watchingDone ? 1 : 0.6 }}
              >
                <Gift size={16} aria-hidden="true" /> 보상 받기
              </button>
            </div>
          </>
        )}

        {phase === 'verifying' && (
          <>
            <h2 id="reward-ad-title" style={{ fontSize: '1.25rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Loader2 size={20} aria-hidden="true" className="animate-pulse" /> 보상 확인 중
            </h2>
            <p id="reward-ad-desc" role="status" aria-live="polite" style={{ fontSize: '1rem', color: 'var(--text-secondary)' }}>
              광고 시청 결과를 검증하고 있어요…
            </p>
            <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', lineHeight: 1.45 }}>
              확인이 오래 걸리면 창을 닫아도 돼요. 확인이 끝나 적립되면 알림으로 알려 드려요.
            </p>
            <button ref={primaryRef} type="button" onClick={dismissVerifying} className="glass-button" style={{ minHeight: '48px', padding: '10px 8px', fontSize: '0.9375rem', background: 'var(--bg-subtle)', color: 'var(--text-primary)' }}>
              <X size={16} aria-hidden="true" /> 닫기
            </button>
          </>
        )}

        {phase === 'result' && result && (
          <>
            <h2 id="reward-ad-title" style={{ fontSize: '1.3125rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px', color: result.ok ? 'var(--accent-green-text)' : 'var(--accent-amber-text)', lineHeight: 1.3 }}>
              {result.ok ? <Gift size={22} aria-hidden="true" /> : <AlertTriangle size={22} aria-hidden="true" />}
              {result.title || (result.ok ? `+${result.points}P 적립 완료!` : '포인트가 적립되지 않았어요')}
            </h2>
            <p id="reward-ad-desc" role={result.ok ? 'status' : 'alert'} style={{ fontSize: '1rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              {result.message}
            </p>
            {result.demoWarning && (
              <p style={{ fontSize: '0.875rem', color: 'var(--accent-amber-text)', background: 'rgba(245, 158, 11, 0.08)', border: '1px solid rgba(245, 158, 11, 0.28)', borderRadius: '8px', padding: '10px', lineHeight: 1.45 }}>
                ⚠️ {result.demoWarning}
              </p>
            )}
            <button ref={primaryRef} type="button" onClick={onClose} className="glass-button" style={{ minHeight: '52px', padding: '12px', fontSize: '1.0625rem', fontWeight: 800 }}>
              확인
            </button>
          </>
        )}
      </div>
    </div>
  );
}
