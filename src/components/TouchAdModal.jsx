import React, { useEffect, useRef } from 'react';
import { Star, Tv, X, ExternalLink, Sparkles } from 'lucide-react';
import { MISSION_REWARD_MAX, MISSION_REWARD_MIN } from '../lib/adMissions';

/**
 * ⭐ 터치 → 추천 카드 모달
 *
 * 구조(정책 준수):
 *  1) 추천 카드 — 자체 프로모션(하우스 광고) 슬롯. 클릭해도 포인트를 주지 않는다.
 *     제휴 오퍼월(애드팝콘·애드팟 등)은 별도 계약 후 이 슬롯에 연결한다.
 *  2) 보상 버튼 — 보상형 광고(AdMob)를 끝까지 본 경우에만 포인트 적립.
 *  ⛔ 광고/랜딩 클릭에 포인트를 주는 구조(애드팟류 클릭 적립)는 Google AdMob·쿠팡 파트너스 정책 위반이라 쓰지 않는다.
 *
 * 화면은 다른 앱테크처럼 「추천 카드 + 광고 보고 포인트 받기」만 남긴다.
 * 확률 구간·AdMob 기준 같은 상세 고지는 /reward-policy.html 에 그대로 두고, 여기서는 하단 1줄 링크로만 알린다.
 */
export default function TouchAdModal({ open, status, onWatch, onClose, onGoWeekly, busy }) {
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

        {/* 추천 카드 (하우스 광고 슬롯) — 클릭은 포인트와 무관 */}
        <article
          aria-label="추천 카드"
          style={{
            borderRadius: 'var(--radius-md)',
            border: '1px solid rgba(99, 102, 241, 0.28)',
            background: 'linear-gradient(135deg, rgba(99, 102, 241, 0.1), rgba(236, 72, 153, 0.06))',
            padding: '14px',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
          }}
        >
          <span style={{ fontSize: '0.875rem', fontWeight: 800, color: '#3730A3' }}>성공플래너 추천</span>
          <h3 style={{ fontSize: '1.1875rem', fontWeight: 800, lineHeight: 1.3, color: '#111827' }}>
            <Sparkles size={17} color="#B45309" aria-hidden="true" style={{ verticalAlign: '-2px', marginRight: '4px' }} />
            7일 완주 챌린지
          </h3>
          <p style={{ fontSize: '0.9375rem', color: 'var(--text-secondary)', margin: 0, lineHeight: 1.5 }}>
            월~일 스탬프를 다 채우면 보상형 광고 1회로 <strong style={{ color: 'var(--accent-pink-text)' }}>+100P</strong>
          </p>
          <button
            type="button"
            onClick={onGoWeekly}
            className="glass-button"
            style={{ alignSelf: 'flex-start', minHeight: '40px', padding: '8px 12px', fontSize: '0.9375rem', fontWeight: 700, background: 'var(--bg-subtle)', color: 'var(--text-primary)' }}
          >
            주간 출석 보기 <ExternalLink size={14} aria-hidden="true" />
          </button>
        </article>

        <p id="touch-ad-modal-desc" style={{ fontSize: '0.9375rem', color: 'var(--text-secondary)', margin: 0, lineHeight: 1.5, textAlign: 'center', fontWeight: 700 }}>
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
