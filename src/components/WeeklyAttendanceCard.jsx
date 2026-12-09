import React from 'react';
import { CalendarDays, Gift, Lock, CheckCircle2, Circle, Tv } from 'lucide-react';
import { WEEKLY_BONUS_POINTS } from '../lib/weeklyAttendance';

/**
 * 🗓️ 주간 출석 7일 완주 (월~일 + 8번째 보너스 칸)
 *
 *  - 요일 스탬프는 「오늘의 출석체크」 기록(checkInHistory)을 그대로 비춘다. 여기서 따로 적립하지 않는다.
 *  - 7일을 모두 채우면 8번째 칸이 열리고, 보상형 광고를 끝까지 본 경우에만 보너스(+100P)를 준다.
 */
export default function WeeklyAttendanceCard({ board, onClaimBonus, busy, demoMode }) {
  const bonusState = board.bonusClaimed ? 'claimed' : board.bonusOpen ? 'open' : 'locked';

  return (
    <section
      className="glass-card"
      aria-labelledby="weekly-attendance-title"
      style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '10px', borderColor: 'rgba(79, 70, 229, 0.28)' }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
        <h3 id="weekly-attendance-title" style={{ fontSize: '1rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
          <CalendarDays size={18} color="#4F46E5" aria-hidden="true" />
          주간 출석 7일 완주
        </h3>
        <span style={{ fontSize: '0.74rem', fontWeight: 800, color: board.complete ? 'var(--accent-green-text)' : '#4F46E5' }}>
          {board.checkedCount}/7일
        </span>
      </div>

      <p style={{ fontSize: '0.7rem', color: 'var(--text-muted)', margin: 0 }}>
        {board.label} · {board.weekStart.slice(5).replace('-', '/')} ~ {board.weekEnd.slice(5).replace('-', '/')}
        {board.label === '지난주' && ' · 완주 보너스 대기 중'}
      </p>

      <div
        role="list"
        aria-label={`${board.label} 요일별 출석 스탬프`}
        style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '7px' }}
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
              gap: '2px',
              padding: '7px 2px',
              borderRadius: '10px',
              background: d.checked ? 'rgba(16, 185, 129, 0.12)' : d.isToday ? 'rgba(99, 102, 241, 0.1)' : 'var(--bg-subtle)',
              border: `1px solid ${d.checked ? 'rgba(16, 185, 129, 0.45)' : d.isToday ? 'rgba(79, 70, 229, 0.45)' : 'var(--border-color)'}`,
              opacity: d.isFuture && !d.checked ? 0.65 : 1,
            }}
          >
            <span style={{ fontSize: '0.64rem', fontWeight: 800, color: d.isToday ? '#4338CA' : 'var(--text-muted)' }}>{d.weekday}</span>
            <span style={{ fontSize: '0.92rem', fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{d.dayNumber}</span>
            <span aria-hidden="true" style={{ display: 'flex', alignItems: 'center', height: '14px' }}>
              {d.checked
                ? <CheckCircle2 size={13} color="#10B981" />
                : d.isToday
                  ? <Circle size={12} color="#4F46E5" />
                  : <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', lineHeight: 1 }}>·</span>}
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
            gap: '2px',
            padding: '7px 2px',
            borderRadius: '10px',
            background: bonusState === 'open' ? 'rgba(236, 72, 153, 0.1)' : bonusState === 'claimed' ? 'rgba(16, 185, 129, 0.12)' : 'var(--bg-subtle)',
            border: `1px ${bonusState === 'open' ? 'dashed rgba(236, 72, 153, 0.75)' : 'solid var(--border-color)'}`,
          }}
        >
          <span style={{ fontSize: '0.64rem', fontWeight: 800, color: bonusState === 'open' ? 'var(--accent-pink-text)' : 'var(--text-muted)' }}>보너스</span>
          <span aria-hidden="true" style={{ fontSize: '0.95rem', lineHeight: 1.1 }}>
            {bonusState === 'claimed' ? <CheckCircle2 size={16} color="#10B981" /> : bonusState === 'open' ? <Gift size={16} color="#DB2777" /> : <Lock size={15} color="var(--text-muted)" />}
          </span>
          <span style={{ fontSize: '0.64rem', fontWeight: 800, color: bonusState === 'open' ? 'var(--accent-pink-text)' : 'var(--text-muted)' }}>+{WEEKLY_BONUS_POINTS}P</span>
        </div>
      </div>

      {bonusState === 'open' && (
        <button
          type="button"
          className="glass-button"
          onClick={onClaimBonus}
          disabled={busy}
          style={{
            padding: '9px 12px',
            fontSize: '0.82rem',
            fontWeight: 800,
            background: busy ? 'var(--bg-subtle)' : 'linear-gradient(135deg, #EC4899, #8B5CF6)',
            border: 'none',
            color: busy ? 'var(--text-muted)' : '#FFFFFF',
            cursor: busy ? 'not-allowed' : 'pointer',
            opacity: busy ? 0.6 : 1,
          }}
        >
          <Tv size={15} aria-hidden="true" /> 보상형 광고 보고 +{WEEKLY_BONUS_POINTS}P 받기
        </button>
      )}

      <p style={{ fontSize: '0.68rem', color: 'var(--text-muted)', margin: 0, lineHeight: 1.45 }}>
        {bonusState === 'open'
          ? `8번째 보너스 칸이 열렸어요! 보상형 광고를 끝까지 보면 +${WEEKLY_BONUS_POINTS}P (주 1회).`
          : bonusState === 'claimed'
            ? '이 주의 7일 완주 보너스를 받았어요. 다음 주에도 이어가 보세요!'
            : `7일을 모두 출석하면 8번째 보너스 칸이 열려요. 지금 ${board.checkedCount}/7일 · 요일 스탬프는 위의 「오늘의 출석체크」로 찍힙니다.`}
      </p>

      {demoMode && (
        <p style={{ fontSize: '0.64rem', color: 'var(--accent-amber-text)', margin: 0 }}>
          ⚠️ 데모 모드: 웹에서는 시뮬레이션 광고이며 서버 검증 없이 이 기기에만 적립됩니다.
        </p>
      )}
    </section>
  );
}
