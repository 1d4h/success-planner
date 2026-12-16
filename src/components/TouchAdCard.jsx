import React from 'react';
import { Star, Tv, Clock } from 'lucide-react';
import { MISSION_REWARD_MAX, MISSION_REWARD_MIN, DENY_MESSAGES, formatCooldown } from '../lib/adMissions';
import { adGuardLabel } from '../lib/adGuard';

/**
 * ⭐ 오늘의 터치 3번 — 매일 3번 별을 터치해 추천 카드를 열고, 보상형 광고를 끝까지 본 경우에만
 * 회당 1~50P 를 가중치 랜덤으로 적립한다(1~10P 80% / 11~30P 10% / 31~40P 7% / 41~50P 3%).
 * (NH멤버스 애드팟 '터치팟' 형태를 참고한 UI)
 *
 * ⛔ 정책상 지키는 선
 *  - 별 터치·추천 카드 클릭·랜딩 페이지 이동에는 포인트를 주지 않는다.
 *    (Google AdMob: 광고 클릭 유도·보상 금지 / 쿠팡 파트너스: 광고 시청·클릭 보상 제공 매체 등록 불가)
 *  - 포인트는 보상형 광고 시청 완료 + 서버 검증을 통과했을 때만 지급한다.
 *  - 게재 전에 보상 범위(1~50P, 회당 최대 +50P)를 명확히 고지한다(AdMob 사전 고지 의무).
 *  세부 확률·정책 문구는 화면에 늘어놓지 않고 `/reward-policy.html` 로 모은다(다른 앱테크처럼 간결하게).
 *
 *  2026-12-10 큰글씨·간결 개편: 남은 횟수·다음 터치를 두 줄 표에서 한 줄로 합치고,
 *  글씨는 제목 19px·본문 15px·버튼 17px 로 키웠다. 별 슬롯도 52px 로 커졌다.
 */
export default function TouchAdCard({ status, onTouch, busy, loading, cooldownSec, demoMode }) {
  const disabled = !status.canWatch || busy;
  const guardLabel = status.canWatch ? adGuardLabel(loading, cooldownSec) : null;
  const slots = Array.from({ length: status.limit }, (_, i) => i < status.used);
  // 별 슬롯이 잠긴 이유 — 하단 버튼·「다음 터치」 안내와 같은 상태를 말한다.
  const blockedLabel = status.reason === 'DAILY_LIMIT' ? '오늘 터치 완료' : status.reason === 'COOLDOWN' ? '쿨다운 중' : null;

  const nextLabel = status.reason === 'DAILY_LIMIT'
    ? '내일 다시 가능'
    : status.cooldownRemainingMs > 0
      ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: 'var(--accent-amber-text)' }}><Clock size={14} aria-hidden="true" />{formatCooldown(status.cooldownRemainingMs)} 남음</span>
      : '지금 가능';

  return (
    <section
      className="glass-card"
      aria-labelledby="touch-ad-title"
      style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px', borderColor: 'rgba(217, 119, 6, 0.32)' }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
        <h3 id="touch-ad-title" style={{ fontSize: '1.1875rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px', margin: 0, lineHeight: 1.3 }}>
          <Star size={20} color="#B45309" aria-hidden="true" />
          오늘의 터치 {status.limit}번
          <span aria-hidden="true" style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--text-secondary)' }}>
            ({status.used}/{status.limit}회)
          </span>
        </h3>
        <span style={{ fontSize: '0.9375rem', fontWeight: 800, color: 'var(--accent-pink-text)', whiteSpace: 'nowrap' }}>
          회당 최대 +{MISSION_REWARD_MAX}P
        </span>
      </div>

      <div
        role="group"
        aria-label={`오늘의 터치 ${status.limit}번 별 슬롯 · ${status.used}회 적립, ${status.remaining}회 남음`}
        style={{ display: 'flex', gap: '8px' }}
      >
        {slots.map((filled, i) => {
          const slotDisabled = filled || disabled;
          const label = filled
            ? `오늘의 터치 ${i + 1}번째 별 · 적립 완료 (${status.used}/${status.limit}회)`
            : blockedLabel
              ? `오늘의 터치 ${i + 1}번째 별 · ${blockedLabel}`
              : `오늘의 터치 ${i + 1}번째 별 · 터치해서 오늘의 추천 카드 열기`;
          return (
            <button
              key={i}
              type="button"
              className="touch-star-slot"
              aria-label={label}
              title={label}
              onClick={filled ? undefined : onTouch}
              disabled={slotDisabled}
              style={{
                flex: 1,
                minHeight: '52px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '10px 0',
                borderRadius: '12px',
                background: filled ? 'rgba(245, 158, 11, 0.16)' : 'var(--bg-subtle)',
                border: `1px solid ${filled ? 'rgba(245, 158, 11, 0.55)' : 'var(--border-color)'}`,
                opacity: filled ? 1 : disabled ? 0.55 : 0.9,
                cursor: slotDisabled ? 'not-allowed' : 'pointer',
                touchAction: 'manipulation',
                WebkitTapHighlightColor: 'transparent',
              }}
            >
              <Star size={24} color={filled ? '#B45309' : 'var(--text-muted)'} fill={filled ? '#F59E0B' : 'none'} aria-hidden="true" />
            </button>
          );
        })}
      </div>

      <p aria-live="polite" style={{ fontSize: '0.9375rem', color: 'var(--text-secondary)', margin: 0, fontWeight: 700 }}>
        남은 {status.remaining}회 · 다음 터치 {nextLabel}
      </p>

      <button
        type="button"
        className="glass-button"
        onClick={onTouch}
        disabled={disabled}
        aria-busy={loading || undefined}
        style={{
          minHeight: '52px',
          padding: '12px',
          fontSize: '1.0625rem',
          fontWeight: 800,
          background: disabled ? 'var(--bg-subtle)' : 'linear-gradient(135deg, #D97706, #DB2777)',
          border: 'none',
          color: disabled ? 'var(--text-muted)' : '#FFFFFF',
          cursor: disabled ? 'not-allowed' : 'pointer',
          opacity: disabled ? 0.65 : 1,
        }}
      >
          <Tv size={18} aria-hidden="true" /> {guardLabel ?? (status.canWatch ? `터치하고 ${MISSION_REWARD_MIN}~${MISSION_REWARD_MAX}P 받기` : status.reason === 'COOLDOWN' ? '잠시 후 다시 터치' : '오늘 터치 완료')}
      </button>

      {status.reason && <p style={{ fontSize: '0.9375rem', color: 'var(--text-muted)', margin: 0, lineHeight: 1.4 }}>{DENY_MESSAGES[status.reason]}</p>}

      {demoMode && (
        <p style={{ fontSize: '0.875rem', color: 'var(--accent-amber-text)', margin: 0, lineHeight: 1.4 }}>
          ⚠️ 데모 모드: 웹에서는 시뮬레이션 광고로 이 기기에만 적립됩니다.
        </p>
      )}
    </section>
  );
}
