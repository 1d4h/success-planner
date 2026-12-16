import React from 'react';
import { Tv, CheckCircle2 } from 'lucide-react';
import { CHECKIN_BONUS_POINTS, DENY_MESSAGES } from '../lib/adMissions';
import { adGuardLabel } from '../lib/adGuard';

/** 체크인 직후 "광고 보고 보너스 받기" 버튼. 체크인 전에는 렌더링하지 않는다. */
export default function CheckInAdBonus({ status, onWatch, busy, loading, cooldownSec }) {
  if (!status || status.reason === 'NOT_CHECKED_IN') return null;

  if (status.slotClaimed) {
    return (
      <p role="status" style={{ fontSize: '0.875rem', color: 'var(--accent-green-text)', display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700 }}>
        <CheckCircle2 size={14} aria-hidden="true" /> 광고 보너스 +{CHECKIN_BONUS_POINTS}P 받음
      </p>
    );
  }

  const disabled = !status.canClaim || busy;
  const guardLabel = status.canClaim ? adGuardLabel(loading, cooldownSec) : null;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
      <button
        type="button"
        className="glass-button"
        onClick={onWatch}
        disabled={disabled}
        aria-busy={loading || undefined}
        style={{
          width: '100%',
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
        <Tv size={15} aria-hidden="true" /> {guardLabel ?? `광고 보고 보너스 +${CHECKIN_BONUS_POINTS}P 받기`}
      </button>
      {status.reason && (
        <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)' }}>{DENY_MESSAGES[status.reason]}</p>
      )}
    </div>
  );
}
