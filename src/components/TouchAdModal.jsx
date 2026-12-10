import React, { useEffect, useRef } from 'react';
import { Star, Tv, X } from 'lucide-react';
import { MISSION_REWARD_MAX, MISSION_REWARD_MIN } from '../lib/adMissions';

/**
 * ⭐ 터치 → 오늘의 추천 카드 모달
 *
 * 구조(정책 준수):
 *  - 보상 버튼 — 보상형 광고(AdMob)를 끝까지 본 경우에만 포인트 적립.
 *  - 화면에는 「광고 보고 1~50P 받기」 한 가지만 둔다. 자세한 확률·기준은 /reward-policy.html.
 *  ⛔ 광고/랜딩 클릭에 포인트를 주는 구조(애드팟류 클릭 적립)는 Google AdMob·쿠팡 파트너스 정책 위반이라 쓰지 않는다.
 *
 * 2026-12-11: 모달 안의 「7일 완주 챌린지」 안내 박스를 걷어냈다.
 *  주간 출석 7일 완주는 루틴 탭의 WeeklyAttendanceCard 가 맡고, 모달은 광고 시청 적립만 말한다.
 */
export default function TouchAdModal({ open, status, onWatch, onClose, busy }) {
  const dialogRef = useRef(null);
  const primaryRef = useRef(null);
  const restoreFocusRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    restoreFocusRef.current = document.activeElement;
    const timer = setTimeout(() => primaryRef.current?.focus(), 0);
    return () => {
      clearTimeout(timer);
      restoreFocusRef.current?.focus?.();
    };
  }, [open]);

  if (!open) return null;

  const remaining = Math.max(0, status.limit - status.used);
  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      onClose();
    }
    if (e.key === 'Tab') {
      const focusables = dialogRef.current?.querySelectorAll('button, a[href]');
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

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.45)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="touch-ad-modal-title"
        aria-describedby="touch-ad-modal-desc"
        tabIndex={-1}
        onKeyDown={handleKeyDown}
        className="glass-card"
        style={{ width: '100%', maxWidth: '380px', maxHeight: 'calc(100vh - 32px)', overflowY: 'auto', padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px', background: '#FFFFFF', outline: 'none' }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
          <h2 id="touch-ad-modal-title" style={{ fontSize: '1.25rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px', color: '#111827' }}>
            <Star size={20} color="#B45309" aria-hidden="true" /> 오늘의 추천 카드
          </h2>
          <button type="button" onClick={onClose} aria-label="닫기" title="닫기" style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: '8px', display: 'flex' }}>
            <X size={22} aria-hidden="true" />
          </button>
        </div>

        <p id="touch-ad-modal-desc" style={{ fontSize: '1rem', color: 'var(--text-secondary)', margin: 0, lineHeight: 1.6, textAlign: 'center', fontWeight: 700 }}>
          광고를 끝까지 보면 <strong style={{ color: 'var(--accent-pink-text)' }}>{MISSION_REWARD_MIN}~{MISSION_REWARD_MAX}P</strong> 적립 · 오늘 {remaining}회 남음
        </p>

        <button
          ref={primaryRef}
          type="button"
          className="glass-button"
          onClick={onWatch}
          disabled={busy || !status.canWatch}
          style={{
            minHeight: '54px',
            padding: '14px 12px',
            fontSize: '1.125rem',
            fontWeight: 800,
            background: busy || !status.canWatch ? 'var(--bg-subtle)' : 'linear-gradient(135deg, #059669, #047857)',
            border: 'none',
            color: busy || !status.canWatch ? 'var(--text-muted)' : '#FFFFFF',
            cursor: busy || !status.canWatch ? 'not-allowed' : 'pointer',
            opacity: busy || !status.canWatch ? 0.65 : 1,
          }}
        >
          <Tv size={18} aria-hidden="true" /> 광고 보고 {MISSION_REWARD_MIN}~{MISSION_REWARD_MAX}P 받기
        </button>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', borderTop: '1px solid var(--border-color)', paddingTop: '10px' }}>
          <a href="/reward-policy.html" target="_blank" rel="noreferrer" style={{ fontSize: '0.875rem', color: 'var(--text-muted)', textDecoration: 'underline' }}>
            광고·포인트 이용안내
          </a>
        </div>
      </div>
    </div>
  );
}
