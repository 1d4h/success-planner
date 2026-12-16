import React from 'react';
import { CalendarDays, Gift, Lock, CheckCircle2, Circle, Tv } from 'lucide-react';
import { WEEKLY_BONUS_POINTS } from '../lib/weeklyAttendance';
import { adGuardLabel } from '../lib/adGuard';

/**
 * 🗓️ 주간 출석 7일 완주 (월~일 + 8번째 보너스 칸)
 *
 *  - 요일 스탬프는 「오늘의 출석체크」 기록(checkInHistory)을 그대로 비춘다. 여기서 따로 적립하지 않는다.
 *  - 7일을 모두 채우면 8번째 칸이 열리고, 보상형 광고를 끝까지 본 경우에만 보너스(+100P)를 준다.
 *  - 2026-12-10 큰글씨·간결 개편: 주차 범위·반복 안내문을 지우고 「N/7일 + 칸 + 한 줄」만 남겼다.
 */
export default function WeeklyAttendanceCard({ board, onClaimBonus, busy, loading, cooldownSec, demoMode }) {
  const bonusState = board.bonusClaimed ? 'claimed' : board.bonusOpen ? 'open' : 'locked';

  return (
    <section
      className="glass-card"
      aria-labelledby="weekly-attendance-title"
      style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px', borderColor: 'rgba(79, 70, 229, 0.28)' }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
        <h3 id="weekly-attendance-title" style={{ fontSize: '1.1875rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px', lineHeight: 1.3 }}>
          <CalendarDays size={20} color="#4F46E5" aria-hidden="true" />
          주간 출석 7일 완주
        </h3>
        <span style={{ fontSize: '1.125rem', fontWeight: 800, color: board.complete ? 'var(--accent-green-text)' : '#4338CA' }}>
          {board.checkedCount}/7일
        </span>
      </div>

      {board.label === '지난주' && (
        <p style={{ fontSize: '0.9375rem', fontWeight: 700, color: 'var(--accent-amber-text)', margin: 0 }}>
          지난주 · 완주 보너스 대기 중
        </p>
      )}

      <div
        role="list"
        aria-label={`${board.label} 요일별 출석 스탬프`}
        style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '8px' }}
      >
        {board.days.map((d) => (
          <div
            key={d.key}
            role="listitem"
            aria-label={`${d.weekday}요일 ${Number(d.key.slice(5, 7))}월 ${d.dayNumber}일 ${d.checked ? '출석 완료' : d.isFuture ? '예정' : '미출석'}${d.isToday ? ' · 오늘' : ''}`}
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '3px',
              minHeight: '86px',
              padding: '8px 2px',
              borderRadius: '10px',
              justifyContent: 'center',
              background: d.checked ? 'rgba(16, 185, 129, 0.12)' : d.isToday ? 'rgba(99, 102, 241, 0.1)' : 'var(--bg-subtle)',
              border: `1px solid ${d.checked ? 'rgba(16, 185, 129, 0.45)' : d.isToday ? 'rgba(79, 70, 229, 0.45)' : 'var(--border-color)'}`,
              opacity: d.isFuture && !d.checked ? 0.7 : 1,
            }}
          >
            <span style={{ fontSize: '0.875rem', fontWeight: 800, color: d.isToday ? '#3730A3' : 'var(--text-muted)' }}>{d.weekday}</span>
            <span style={{ fontSize: '1.125rem', fontWeight: 800, color: 'var(--text-primary)', fontVariantNumeric: 'tabular-nums' }}>{d.dayNumber}</span>
            <span aria-hidden="true" style={{ display: 'flex', alignItems: 'center', height: '16px' }}>
              {d.checked
                ? <CheckCircle2 size={15} color="#059669" />
                : d.isToday
                  ? <Circle size={14} color="#4F46E5" />
                  : <span style={{ fontSize: '0.875rem', color: 'var(--text-muted)', lineHeight: 1 }}>·</span>}
            </span>
          </div>
        ))}

        {/* 8번째 칸 — 7일 완주 보너스 */}
        <div
          role="listitem"
          aria-label={`8번째 보너스 칸 ${bonusState === 'claimed' ? '수령 완료' : bonusState === 'open' ? '열림' : '잠김'}`}
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '3px',
            minHeight: '86px',
            padding: '8px 2px',
            borderRadius: '10px',
            background: bonusState === 'open' ? 'rgba(236, 72, 153, 0.1)' : bonusState === 'claimed' ? 'rgba(16, 185, 129, 0.12)' : 'var(--bg-subtle)',
            border: `1px ${bonusState === 'open' ? 'dashed rgba(219, 39, 119, 0.8)' : 'solid var(--border-color)'}`,
          }}
        >
          <span style={{ fontSize: '0.875rem', fontWeight: 800, color: bonusState === 'open' ? 'var(--accent-pink-text)' : 'var(--text-muted)' }}>보너스</span>
          <span aria-hidden="true" style={{ fontSize: '0.95rem', lineHeight: 1.1 }}>
            {bonusState === 'claimed' ? <CheckCircle2 size={17} color="#059669" /> : bonusState === 'open' ? <Gift size={17} color="#DB2777" /> : <Lock size={16} color="var(--text-muted)" />}
          </span>
          <span style={{ fontSize: '0.875rem', fontWeight: 800, color: bonusState === 'open' ? 'var(--accent-pink-text)' : 'var(--text-muted)' }}>+{WEEKLY_BONUS_POINTS}P</span>
        </div>
      </div>

      {bonusState === 'open' && (
        <button
          type="button"
          className="glass-button"
          onClick={onClaimBonus}
          disabled={busy}
          aria-busy={loading || undefined}
          style={{
            minHeight: '50px',
            padding: '12px',
            fontSize: '1.0625rem',
            fontWeight: 800,
            background: busy ? 'var(--bg-subtle)' : 'linear-gradient(135deg, #DB2777, #7C3AED)',
            border: 'none',
            color: busy ? 'var(--text-muted)' : '#FFFFFF',
            cursor: busy ? 'not-allowed' : 'pointer',
            opacity: busy ? 0.6 : 1,
          }}
        >
          <Tv size={18} aria-hidden="true" /> {adGuardLabel(loading, cooldownSec) ?? `광고 보고 +${WEEKLY_BONUS_POINTS}P 받기`}
        </button>
      )}

      <p style={{ fontSize: '0.9375rem', color: 'var(--text-muted)', margin: 0, lineHeight: 1.45 }}>
        {bonusState === 'open'
          ? `7일 완주! 광고를 끝까지 보면 +${WEEKLY_BONUS_POINTS}P (주 1회)`
          : bonusState === 'claimed'
            ? '이번 주 보너스를 받았어요'
            : `7일 채우면 +${WEEKLY_BONUS_POINTS}P`}
      </p>

      {demoMode && (
        <p style={{ fontSize: '0.875rem', color: 'var(--accent-amber-text)', margin: 0, lineHeight: 1.4 }}>
          ⚠️ 데모 모드: 웹에서는 시뮬레이션 광고로 이 기기에만 적립됩니다.
        </p>
      )}
    </section>
  );
}
