import React from 'react';
import { LifeBuoy } from 'lucide-react';
import { STREAK_FREEZE_MESSAGES } from '../lib/streakFreeze';

/** 스트릭 부활: 마지막 체크인이 그저께일 때만 표시 */
export default function StreakRescue({ status, onRestore, busy }) {
  if (!status?.atRisk) return null;
  const disabled = !status.canRestore || busy;
  return (
    <div
      role="region"
      aria-label="스트릭 부활"
      style={{ width: '100%', padding: '12px', borderRadius: 'var(--radius-md)', background: 'rgba(59, 130, 246, 0.12)', border: '1px solid rgba(59, 130, 246, 0.4)', display: 'flex', flexDirection: 'column', gap: '8px' }}
    >
      <p style={{ fontSize: '0.8rem', color: '#93C5FD', fontWeight: 700 }}>
        😢 어제 체크인을 놓쳐 연속 기록이 끊겼어요. 복구하면 {status.streakIfRestored}일 연속으로 이어집니다.
      </p>
      <button
        type="button"
        className="glass-button"
        onClick={onRestore}
        disabled={disabled}
        style={{ padding: '8px 12px', fontSize: '0.8rem', fontWeight: 800, border: 'none', color: '#FFFFFF', background: disabled ? 'rgba(255,255,255,0.05)' : 'linear-gradient(135deg, #3B82F6, #8B5CF6)', cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? 0.6 : 1 }}
      >
        <LifeBuoy size={15} aria-hidden="true" /> 광고 보고 스트릭 1회 복구하기
      </button>
      <p style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
        {status.reason ? STREAK_FREEZE_MESSAGES[status.reason] : '주 1회(월요일 시작) 사용 가능 · 복구해도 포인트는 지급되지 않아요.'}
      </p>
    </div>
  );
}
