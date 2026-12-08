import React from 'react';
import { Check, Tv, Sparkles } from 'lucide-react';
import { ROUTINE_AD_POINTS } from '../lib/routineMissions';

/**
 * 데일리 초간단 루틴 미션.
 *  - 2차(phase2): 완료 인증 → 보상형 광고 시청 → 검증 통과 시에만 포인트 지급(광고 없이 적립되는 경로 없음).
 *  - 1차 출시(phase2=false): 광고·포인트 없이 '완료 인증'만 기록한다(미션당 하루 1회).
 *    TWA 에서는 AdMob 이 재생되지 않으므로 1차 빌드에는 광고를 전제로 한 문구를 남기지 않는다.
 */
export default function RoutineMissionCard({ missions, onClaim, busy, phase2 = false }) {
  return (
    <section className="glass-card mm-card" aria-labelledby="routine-mission-title" style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '8px', borderColor: 'rgba(59, 130, 246, 0.3)' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '8px' }}>
        <h3 id="routine-mission-title" style={{ fontSize: '0.98rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '7px' }}>
          <Sparkles size={17} color="#60A5FA" aria-hidden="true" /> 데일리 초간단 미션
        </h3>
        <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 700, whiteSpace: 'nowrap' }}>
          {phase2 ? `미션당 +${ROUTINE_AD_POINTS}P` : '하루 1회'}
        </span>
      </div>

      <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '6px' }}>
        {missions.map((m) => (
          <li key={m.id} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 10px', borderRadius: '10px', background: m.done ? 'rgba(16,185,129,0.1)' : 'rgba(255,255,255,0.03)', border: m.done ? '1px solid rgba(16,185,129,0.32)' : '1px solid var(--border-color)' }}>
            <span style={{ flex: 1, minWidth: 0, fontSize: '0.85rem', fontWeight: 600 }}>
              <span aria-hidden="true">{m.emoji}</span> {m.label}
            </span>
            {m.done ? (
              <span style={{ flexShrink: 0, fontSize: '0.74rem', color: '#10B981', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '4px' }}>
                <Check size={13} aria-hidden="true" /> {phase2 ? `완료 +${m.points}P` : '완료'}
              </span>
            ) : (
              <button
                type="button"
                className="glass-button"
                onClick={() => onClaim(m.id)}
                disabled={busy}
                aria-label={phase2
                  ? `${m.label} 완료 인증하고 광고 보고 +${ROUTINE_AD_POINTS}P 받기`
                  : `${m.label} 완료 인증`}
                style={{
                  flexShrink: 0,
                  minHeight: '36px',
                  padding: '6px 10px',
                  fontSize: '0.74rem',
                  fontWeight: 800,
                  border: 'none',
                  color: '#FFF',
                  background: busy ? 'rgba(255,255,255,0.08)' : 'linear-gradient(135deg, #F59E0B, #EC4899)',
                  cursor: busy ? 'not-allowed' : 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                <Tv size={13} aria-hidden="true" /> {phase2 ? `인증·광고 보고 +${ROUTINE_AD_POINTS}P` : '완료 인증'}
              </button>
            )}
          </li>
        ))}
      </ul>
      <p style={{ fontSize: '0.68rem', color: 'var(--text-muted)', lineHeight: 1.4 }}>
        {phase2
          ? '인증하고 보상형 광고를 끝까지 보면 포인트가 적립돼요. (미션마다 하루 1회)'
          : '오늘 미션을 마치면 완료로 표시돼요. (미션마다 하루 1회)'}
      </p>
    </section>
  );
}
