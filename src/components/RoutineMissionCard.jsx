import React from 'react';
import { Check, Tv, Sparkles } from 'lucide-react';
import { ROUTINE_BASIC_POINTS, ROUTINE_AD_POINTS } from '../lib/routineMissions';

/** 데일리 초간단 루틴 미션 */
export default function RoutineMissionCard({ missions, onClaim, busy }) {
  return (
    <section className="glass-card" aria-labelledby="routine-mission-title" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '10px', borderColor: 'rgba(59, 130, 246, 0.35)' }}>
      <h3 id="routine-mission-title" style={{ fontSize: '1rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
        <Sparkles size={18} color="#60A5FA" aria-hidden="true" /> 데일리 초간단 루틴
      </h3>
      <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '8px' }}>
        {missions.map((m) => (
          <li key={m.id} style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', padding: '8px 10px', borderRadius: '8px', background: m.done ? 'rgba(16,185,129,0.1)' : 'rgba(255,255,255,0.03)', border: m.done ? '1px solid rgba(16,185,129,0.35)' : '1px solid var(--border-color)' }}>
            <span style={{ flex: 1, minWidth: '120px', fontSize: '0.85rem', fontWeight: 600 }}>
              <span aria-hidden="true">{m.emoji}</span> {m.label}
            </span>
            {m.done ? (
              <span style={{ fontSize: '0.75rem', color: '#10B981', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '4px' }}>
                <Check size={14} aria-hidden="true" /> 완료 (+{m.points}P)
              </span>
            ) : (
              <>
                <button type="button" className="glass-button" onClick={() => onClaim(m.id, false)} disabled={busy} aria-label={`${m.label} 완료하고 +${ROUTINE_BASIC_POINTS}P 받기`} style={{ padding: '5px 10px', fontSize: '0.75rem' }}>
                  <Check size={13} aria-hidden="true" /> 했어요 +{ROUTINE_BASIC_POINTS}P
                </button>
                <button type="button" className="glass-button" onClick={() => onClaim(m.id, true)} disabled={busy} aria-label={`${m.label} 완료하고 광고 보고 +${ROUTINE_AD_POINTS}P 받기`} style={{ padding: '5px 10px', fontSize: '0.75rem', border: 'none', color: '#FFF', background: 'linear-gradient(135deg, #F59E0B, #EC4899)' }}>
                  <Tv size={13} aria-hidden="true" /> 광고 보고 +{ROUTINE_AD_POINTS}P
                </button>
              </>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
