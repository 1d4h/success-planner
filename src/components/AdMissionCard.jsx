import React from 'react';
import { Tv, Clock } from 'lucide-react';
import { MISSION_REWARD_MAX, MISSION_REWARD_MIN, DENY_MESSAGES, formatCooldown } from '../lib/adMissions';
import { adGuardLabel } from '../lib/adGuard';

/** 광고 보고 포인트 적립 (하루 n/5회) — 루틴·리워드 탭 공용 카드 */
export default function AdMissionCard({ status, onWatch, busy, loading, cooldownSec, demoMode }) {
  const disabled = !status.canWatch || busy;
  const guardLabel = status.canWatch ? adGuardLabel(loading, cooldownSec) : null;
  const lastViewed = status.lastViewedAt
    ? new Date(status.lastViewedAt).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    : '없음';

  return (
    <section
      className="glass-card"
      aria-labelledby="ad-reward-title"
      style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '10px', borderColor: 'rgba(217, 119, 6, 0.32)' }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
        <h3 id="ad-reward-title" style={{ fontSize: '1rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Tv size={18} color="#D97706" aria-hidden="true" />
          광고 보고 포인트 적립 ({status.used}/{status.limit}회)
        </h3>
        <span style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'flex-end', lineHeight: 1.25 }}>
          <span style={{ fontSize: '0.875rem', fontWeight: 800, color: 'var(--accent-pink-text)' }}>회당 최대 +{MISSION_REWARD_MAX}P</span>
          <span style={{ fontSize: '0.875rem', fontWeight: 700, color: 'var(--text-muted)' }}>({MISSION_REWARD_MIN}~{MISSION_REWARD_MAX}P 랜덤)</span>
        </span>
      </div>

      <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', margin: 0, lineHeight: 1.45 }}>
        보상형 광고를 끝까지 보면 회당 <strong style={{ color: 'var(--accent-pink-text)' }}>{MISSION_REWARD_MIN}~{MISSION_REWARD_MAX}P</strong>가 랜덤 적립됩니다.
        {' '}(1~10P 80% · 11~30P 10% · 31~40P 7% · 41~50P 3%)
      </p>

      <div
        role="progressbar"
        aria-label="오늘의 광고 보고 포인트 적립 진행도"
        aria-valuemin={0}
        aria-valuemax={status.limit}
        aria-valuenow={status.used}
        style={{ height: '8px', borderRadius: '4px', background: 'var(--bg-subtle-2)', overflow: 'hidden' }}
      >
        <div style={{ width: `${(status.used / status.limit) * 100}%`, height: '100%', background: 'linear-gradient(90deg, #F59E0B, #EC4899)', transition: 'width 0.3s ease' }} />
      </div>

      <dl style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '4px 10px', fontSize: '0.875rem', color: 'var(--text-secondary)', margin: 0 }}>
        <dt>마지막 시청</dt>
        <dd style={{ margin: 0 }}>{lastViewed}</dd>
        <dt>다음 시청</dt>
        <dd style={{ margin: 0 }} aria-live="polite">
          {status.reason === 'DAILY_LIMIT'
            ? '내일 다시 가능'
            : status.cooldownRemainingMs > 0
              ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: 'var(--accent-amber-text)' }}><Clock size={12} aria-hidden="true" />{formatCooldown(status.cooldownRemainingMs)} 남음</span>
              : '지금 가능'}
        </dd>
      </dl>

      <button
        type="button"
        className="glass-button"
        onClick={onWatch}
        disabled={disabled}
        aria-busy={loading || undefined}
        style={{
          padding: '9px 12px',
          fontSize: '0.9375rem',
          fontWeight: 800,
          background: disabled ? 'var(--bg-subtle)' : 'linear-gradient(135deg, #F59E0B, #EC4899)',
          border: 'none',
          color: disabled ? 'var(--text-muted)' : '#FFFFFF',
          cursor: disabled ? 'not-allowed' : 'pointer',
          opacity: disabled ? 0.6 : 1,
        }}
      >
        <Tv size={15} aria-hidden="true" /> {guardLabel ?? `광고 보고 ${MISSION_REWARD_MIN}~${MISSION_REWARD_MAX}P 받기`}
      </button>
      {status.reason && <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)' }}>{DENY_MESSAGES[status.reason]}</p>}
      {demoMode && (
        <p style={{ fontSize: '0.875rem', color: 'var(--accent-amber-text)' }}>
          ⚠️ 데모 모드: 웹에서는 시뮬레이션 광고이며 서버 검증 없이 이 기기에만 적립됩니다.
        </p>
      )}
    </section>
  );
}
