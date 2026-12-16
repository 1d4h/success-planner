import React from 'react';
import { LifeBuoy } from 'lucide-react';
import { STREAK_FREEZE_MESSAGES } from '../lib/streakFreeze';
import { adGuardLabel } from '../lib/adGuard';

/** 스트릭 부활: 마지막 체크인이 그저께일 때만 표시 (모바일에서 한 덩어리로 compact) */
export default function StreakRescue({ status, onRestore, busy, loading, cooldownSec }) {
  if (!status?.atRisk) return null;
  const disabled = !status.canRestore || busy;
  const guardLabel = status.canRestore ? adGuardLabel(loading, cooldownSec) : null;
  return (
    <div
      role="region"
      aria-label="스트릭 부활"
      style={{ width: '100%', padding: '10px 12px', borderRadius: 'var(--radius-md)', background: 'rgba(59, 130, 246, 0.08)', border: '1px solid rgba(37, 99, 235, 0.28)', display: 'flex', flexDirection: 'column', gap: '7px' }}
    >
      <p style={{ fontSize: '0.875rem', lineHeight: 1.45, color: 'var(--accent-blue-text)', fontWeight: 700 }}>
        😢 어제 체크인을 놓쳐 연속 기록이 끊겼어요. 복구하면 {status.streakIfRestored}일 연속으로 이어집니다.
      </p>
      <button
        type="button"
        className="glass-button"
        onClick={onRestore}
        disabled={disabled}
        aria-busy={loading || undefined}
        style={{ minHeight: '38px', padding: '7px 12px', fontSize: '0.875rem', fontWeight: 800, border: 'none', color: disabled ? 'var(--text-muted)' : '#FFFFFF', background: disabled ? 'var(--bg-subtle)' : 'linear-gradient(135deg, #3B82F6, #8B5CF6)', cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? 0.6 : 1 }}
      >
        <LifeBuoy size={14} aria-hidden="true" /> {guardLabel ?? '광고 보고 스트릭 1회 복구하기'}
      </button>
      <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', lineHeight: 1.4 }}>
        {status.reason ? STREAK_FREEZE_MESSAGES[status.reason] : '주 1회(월요일 시작) 사용 가능 · 복구해도 포인트는 지급되지 않아요.'}
      </p>
    </div>
  );
}
