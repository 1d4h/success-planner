import React, { useEffect, useRef } from 'react';
import { Star, Tv, X, ShieldCheck, ExternalLink, Sparkles } from 'lucide-react';
import { MISSION_REWARD_BANDS, MISSION_REWARD_MAX, MISSION_REWARD_MIN } from '../lib/adMissions';

/**
 * ⭐ 터치 → 추천 카드 모달
 *
 * 구조(정책 준수):
 *  1) 추천 카드 — 자체 프로모션(하우스 광고) 슬롯. 클릭해도 포인트를 주지 않는다.
 *     제휴 오퍼월(애드팝콘·애드팟 등)은 별도 계약 후 이 슬롯에 연결한다.
 *  2) 보상 버튼 — 보상형 광고(AdMob)를 끝까지 본 경우에만 포인트 적립.
 *  ⛔ 광고/랜딩 클릭에 포인트를 주는 구조(애드팟류 클릭 적립)는 Google AdMob·쿠팡 파트너스 정책 위반이라 쓰지 않는다.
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
        style={{ width: '100%', maxWidth: '380px', maxHeight: 'calc(100vh - 32px)', overflowY: 'auto', padding: '18px', display: 'flex', flexDirection: 'column', gap: '12px', background: '#FFFFFF', outline: 'none' }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
          <h2 id="touch-ad-modal-title" style={{ fontSize: '1.02rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '7px' }}>
            <Star size={17} color="#D97706" aria-hidden="true" /> 오늘의 추천 카드
          </h2>
          <span style={{ fontSize: '0.62rem', fontWeight: 800, padding: '2px 6px', borderRadius: '6px', background: 'rgba(245, 158, 11, 0.14)', color: 'var(--accent-amber-text)' }}>
            광고 · 추천
          </span>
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
          <span style={{ fontSize: '0.62rem', fontWeight: 800, color: '#4338CA' }}>성공플래너 추천</span>
          <h3 style={{ fontSize: '0.98rem', fontWeight: 800, lineHeight: 1.3 }}>
            <Sparkles size={15} color="#D97706" aria-hidden="true" style={{ verticalAlign: '-2px', marginRight: '4px' }} />
            7일 완주 챌린지
          </h3>
          <p style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', margin: 0, lineHeight: 1.5 }}>
            월~일 매일 출석 스탬프를 채우면 8번째 보너스 칸이 열려요. 완주하면 보상형 광고 1회로 <strong style={{ color: 'var(--accent-pink-text)' }}>+100P</strong>.
          </p>
          <button
            type="button"
            onClick={onGoWeekly}
            className="glass-button"
            style={{ alignSelf: 'flex-start', padding: '6px 10px', fontSize: '0.74rem', background: 'var(--bg-subtle)', color: 'var(--text-primary)' }}
          >
            주간 출석 보기 <ExternalLink size={12} aria-hidden="true" />
          </button>
          <span style={{ fontSize: '0.64rem', color: 'var(--text-muted)' }}>카드를 눌러 이동해도 포인트는 적립되지 않아요.</span>
        </article>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          <p id="touch-ad-modal-desc" style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', margin: 0, lineHeight: 1.5 }}>
            보상형 광고를 끝까지 보면 <strong style={{ color: 'var(--accent-pink-text)' }}>회당 최대 +{MISSION_REWARD_MAX}P</strong>
            {' '}(<strong style={{ color: 'var(--accent-pink-text)' }}>{MISSION_REWARD_MIN}~{MISSION_REWARD_MAX}P 랜덤</strong>)가 적립됩니다.
            오늘 남은 터치는 <strong>{remaining}회</strong> 입니다.
          </p>
          <p style={{ fontSize: '0.66rem', color: 'var(--text-muted)', margin: 0, lineHeight: 1.45 }}>
            적립 확률: {MISSION_REWARD_BANDS.map((b) => `${b.min}~${b.max}P ${b.weightPct}%`).join(' · ')}
          </p>
        </div>

        <button
          ref={primaryRef}
          type="button"
          className="glass-button"
          onClick={onWatch}
          disabled={busy || !status.canWatch}
          style={{
            padding: '11px 12px',
            fontSize: '0.86rem',
            fontWeight: 800,
            background: busy || !status.canWatch ? 'var(--bg-subtle)' : 'linear-gradient(135deg, #10B981, #059669)',
            cursor: busy || !status.canWatch ? 'not-allowed' : 'pointer',
            opacity: busy || !status.canWatch ? 0.6 : 1,
          }}
        >
          <Tv size={15} aria-hidden="true" /> 광고 보고 {MISSION_REWARD_MIN}~{MISSION_REWARD_MAX}P 받기
        </button>

        <p style={{ fontSize: '0.66rem', color: 'var(--text-muted)', margin: 0, display: 'flex', alignItems: 'flex-start', gap: '5px', lineHeight: 1.45 }}>
          <ShieldCheck size={12} color="#059669" aria-hidden="true" style={{ flexShrink: 0, marginTop: '2px' }} />
          광고 클릭·랜딩 이동에는 포인트를 지급하지 않습니다(Google AdMob·쿠팡 파트너스 정책). 포인트는 시청 완료 후 서버 검증을 거쳐 지급됩니다.
        </p>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', borderTop: '1px solid var(--border-color)', paddingTop: '10px' }}>
          <a href="/reward-policy.html" target="_blank" rel="noreferrer" style={{ fontSize: '0.7rem', color: 'var(--accent-blue-text)', textDecoration: 'underline' }}>
            광고·포인트 정책 보기
          </a>
          <button type="button" onClick={onClose} className="glass-button" style={{ padding: '6px 10px', fontSize: '0.74rem', background: 'var(--bg-subtle)', color: 'var(--text-primary)' }}>
            <X size={13} aria-hidden="true" /> 닫기
          </button>
        </div>

        <p style={{ fontSize: '0.62rem', color: 'var(--text-muted)', margin: 0, lineHeight: 1.4 }}>
          제휴 오퍼월(애드팝콘·애드팟 등)은 사업자 계약 후 이 슬롯에 연결됩니다. 지금은 자체 추천 카드만 표시됩니다.
        </p>
      </div>
    </div>
  );
}
