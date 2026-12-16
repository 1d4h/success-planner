import React, { useState } from 'react';
import { Footprints, Check, Tv, RefreshCw, Link2 } from 'lucide-react';
import { STEP_MILESTONES, STEP_REWARD_POINTS, STEP_REWARD_AD_MULTIPLIER } from '../lib/stepMissions';
import { SIMULATOR_INCREMENTS } from '../lib/pedometer';
import { isDevSimulatorEnabled } from '../lib/featureFlags';
import { adGuardLabel } from '../lib/adGuard';

/** 포인트 상점: 오늘의 만보기 미션 (12단계) */
export default function StepMissionCard({ status, mode, nativeStatus, onAddSteps, onClaim, onConnect, onRefresh, busy, loading, cooldownSec }) {
  const [withAd, setWithAd] = useState(false);
  const rewardLabel = withAd ? STEP_REWARD_POINTS * STEP_REWARD_AD_MULTIPLIER : STEP_REWARD_POINTS;
  // 광고 없는 기본 수령은 광고 실패 쿨다운에 묶지 않는다(모달·로딩 중에만 잠금).
  const claimBusy = withAd ? busy : busy && !(cooldownSec > 0 && !loading);
  const guardLabel = withAd ? adGuardLabel(loading, cooldownSec) : null;

  return (
    <section className="glass-card" aria-labelledby="step-mission-title" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px', borderColor: 'rgba(5, 150, 105, 0.3)' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
        <h3 id="step-mission-title" style={{ fontSize: '1rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Footprints size={18} color="#059669" aria-hidden="true" /> 오늘의 만보기 미션
        </h3>
        <span style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
          {status.claimedCount}/{STEP_MILESTONES.length}단계 수령
        </span>
      </div>

      <div aria-live="polite">
        <p style={{ fontSize: '1.6rem', fontWeight: 800, color: 'var(--accent-green-text)' }}>
          {status.steps.toLocaleString()}<span style={{ fontSize: '0.9375rem', marginLeft: '4px', color: 'var(--text-secondary)' }}>걸음</span>
        </p>
        <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
          {status.nextTarget === null
            ? '🎉 오늘 1만 보 달성! 모든 단계를 완료했어요.'
            : `다음 목표 ${status.nextTarget.toLocaleString()}걸음까지 ${status.remainingToNext.toLocaleString()}걸음 남음`}
        </p>
      </div>

      {/* 12단계 진행 바 */}
      <div
        role="progressbar"
        aria-label="만보기 12단계 진행도"
        aria-valuemin={0}
        aria-valuemax={STEP_MILESTONES.length}
        aria-valuenow={status.reachedCount}
        aria-valuetext={`12단계 중 ${status.reachedCount}단계 도달`}
        style={{ display: 'grid', gridTemplateColumns: `repeat(${STEP_MILESTONES.length}, 1fr)`, gap: '3px' }}
      >
        {status.milestones.map((m) => (
          <div key={m.milestone} style={{ height: '8px', borderRadius: '3px', background: m.claimed ? '#10B981' : m.reached ? '#F59E0B' : 'var(--bg-subtle-2)' }} />
        ))}
      </div>

      {/* 데이터 소스 — 테스트 시뮬레이터는 개발·검증용이라 기본 숨김(VITE_SHOW_DEV_SIMULATOR=true 일 때만) */}
      {mode === 'web' ? (
        isDevSimulatorEnabled() ? (
          <div role="group" aria-label="걸음수 시뮬레이터" style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.875rem', color: 'var(--accent-amber-text)', fontWeight: 700 }}>테스트 시뮬레이터</span>
            {SIMULATOR_INCREMENTS.map((n) => (
              <button key={n} type="button" className="glass-button" onClick={() => onAddSteps(n)} style={{ padding: '4px 10px', fontSize: '0.875rem' }}>
                +{n.toLocaleString()}걸음
              </button>
            ))}
          </div>
        ) : (
          <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
            웹에서는 걸음 센서를 읽을 수 없어 걸음 수가 자동으로 올라가지 않아요. Android 앱에서 건강 앱을 연결하면 걸음 수를 읽어요.
          </p>
        )
      ) : (
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
          <span>건강 앱: {nativeStatus === 'connected' ? '연결됨' : nativeStatus === 'denied' ? '권한 거부됨' : '미연결'}</span>
          {nativeStatus !== 'connected' ? (
            <button type="button" className="glass-button" onClick={onConnect} style={{ padding: '4px 10px', fontSize: '0.875rem' }}>
              <Link2 size={13} aria-hidden="true" /> 건강 앱 연결
            </button>
          ) : (
            <button type="button" className="glass-button" onClick={onRefresh} style={{ padding: '4px 10px', fontSize: '0.875rem' }}>
              <RefreshCw size={13} aria-hidden="true" /> 새로고침
            </button>
          )}
        </div>
      )}

      <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.875rem', cursor: 'pointer' }}>
        <input type="checkbox" checked={withAd} onChange={(e) => setWithAd(e.target.checked)} />
        <Tv size={14} color="#D97706" aria-hidden="true" /> 광고 보고 2배로 받기 (+{STEP_REWARD_POINTS * STEP_REWARD_AD_MULTIPLIER}P)
      </label>

      <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(96px, 1fr))', gap: '6px' }}>
        {status.milestones.map((m) => (
          <li key={m.milestone}>
            <button
              type="button"
              onClick={() => onClaim(m.milestone, withAd)}
              disabled={!m.canClaim || claimBusy}
              aria-busy={loading || undefined}
              aria-label={`${m.milestone.toLocaleString()}걸음 단계 ${m.claimed ? '수령 완료' : m.reached ? `보상 +${rewardLabel}P 받기` : '미도달'}`}
              style={{
                width: '100%',
                padding: '8px 4px',
                borderRadius: '8px',
                fontSize: '0.875rem',
                fontWeight: 700,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '2px',
                cursor: m.canClaim && !claimBusy ? 'pointer' : 'not-allowed',
                border: m.claimed ? '1px solid rgba(16,185,129,0.5)' : m.reached ? '1px solid #F59E0B' : '1px solid var(--border-color)',
                background: m.claimed ? 'rgba(16,185,129,0.12)' : m.reached ? 'rgba(245,158,11,0.14)' : 'var(--bg-subtle)',
                color: m.claimed ? 'var(--accent-green-text)' : m.reached ? 'var(--accent-amber-text)' : 'var(--text-muted)',
              }}
            >
              <span>{m.milestone.toLocaleString()}걸음</span>
              <span aria-hidden="true">{m.claimed ? <Check size={13} /> : m.reached ? ((m.canClaim && guardLabel) || `+${rewardLabel}P 받기`) : '미도달'}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
