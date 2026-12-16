import React from 'react';
import { Gift, Tv } from 'lucide-react';
import { LUCKY_DENY_MESSAGES, LUCKY_MIN_POINTS, LUCKY_MAX_POINTS, LUCKY_DAILY_LIMIT } from '../lib/luckyBox';
import { adGuardLabel } from '../lib/adGuard';

/** 오늘의 행운 상자 */
export default function LuckyBoxCard({ status, onOpenFree, onOpenWithAd, busy, loading, cooldownSec }) {
  const btn = (enabled, grad) => ({
    flex: 1, padding: '9px 10px', fontSize: '0.9375rem', fontWeight: 800, border: 'none',
    background: enabled ? grad : 'var(--bg-subtle)', cursor: enabled ? 'pointer' : 'not-allowed', opacity: enabled ? 1 : 0.6,
    color: enabled ? '#FFFFFF' : 'var(--text-muted)',
  });
  // 무료 상자는 광고가 아니므로 광고 실패 쿨다운에 묶지 않는다(모달·로딩 중에만 잠금).
  const freeBusy = busy && !(cooldownSec > 0 && !loading);
  const reason = !status.canOpenFree && !status.canOpenWithAd ? (status.freeOpened ? status.adReason : status.freeReason) : null;
  return (
    <section className="glass-card" aria-labelledby="lucky-box-title" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '10px', borderColor: 'rgba(219, 39, 119, 0.28)' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
        <h3 id="lucky-box-title" style={{ fontSize: '1rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Gift size={18} color="#DB2777" aria-hidden="true" /> 오늘의 행운 상자 ({status.openedCount}/{LUCKY_DAILY_LIMIT})
        </h3>
        <span style={{ fontSize: '0.875rem', color: 'var(--accent-pink-text)', fontWeight: 700 }}>랜덤 {LUCKY_MIN_POINTS}~{LUCKY_MAX_POINTS}P</span>
      </div>
      {(status.freePoints !== null || status.adPoints !== null) && (
        <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
          오늘 획득: {[status.freePoints !== null && `무료 ${status.freePoints}P`, status.adPoints !== null && `광고 ${status.adPoints}P`].filter(Boolean).join(' · ')}
        </p>
      )}
      <div style={{ display: 'flex', gap: '8px' }}>
        <button type="button" className="glass-button" onClick={onOpenFree} disabled={!status.canOpenFree || freeBusy} style={btn(status.canOpenFree && !freeBusy, 'linear-gradient(135deg, #EC4899, #8B5CF6)')}>
          <Gift size={15} aria-hidden="true" /> {status.freeOpened ? '무료 상자 열림' : '무료로 열기'}
        </button>
        <button type="button" className="glass-button" onClick={onOpenWithAd} disabled={!status.canOpenWithAd || busy} aria-busy={loading || undefined} style={btn(status.canOpenWithAd && !busy, 'linear-gradient(135deg, #F59E0B, #EC4899)')}>
          <Tv size={15} aria-hidden="true" /> {status.adOpened ? '광고 상자 열림' : (status.canOpenWithAd && adGuardLabel(loading, cooldownSec)) || '광고 보고 1번 더 열기'}
        </button>
      </div>
      {reason && <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)' }}>{LUCKY_DENY_MESSAGES[reason]}</p>}
    </section>
  );
}
