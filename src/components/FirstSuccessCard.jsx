import React from 'react';
import { CheckCircle2 } from 'lucide-react';

/**
 * 🥇 오늘의 첫 성공 — 출석체크(+5P) 카드
 *
 * 2026-12-18 (1-06 §4-2 ③) — 게스트 1분 체험 화면에서 「오늘 성공 0/4」 칸 바로 아래에
 * 출석체크(+5P) 버튼이 보여야 첫 성공(0/4 → 1/4)을 바로 누를 수 있다.
 * 예전에는 이 카드가 미라클모닝 카드 아래(375×812 에서 y=836)에 묶여 첫 화면 밖에 있었다.
 *  · 카드 제목 「오늘의 첫 성공」 / 버튼 「출석체크 +5P」 / 아래 「하루 4칸 중 1칸이 채워져요」
 *  · 큰글씨·큰 버튼(56px)·고대비 기준을 지킨다.
 */
export default function FirstSuccessCard({
  routineData,
  isDailyCheckedIn = false,
  onCheckInDaily,
  t,
}) {
  const done = Boolean(isDailyCheckedIn);
  return (
    <section
      className="glass-card mm-card first-success-card"
      aria-labelledby="daily-check-title"
      data-testid="first-success"
      style={{
        padding: '16px',
        borderColor: done ? 'rgba(16, 185, 129, 0.45)' : 'rgba(99, 102, 241, 0.34)',
        background: done ? 'rgba(16, 185, 129, 0.06)' : 'rgba(99, 102, 241, 0.06)',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
      }}
    >
      <h3
        id="daily-check-title"
        style={{ fontSize: '1.1875rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px', lineHeight: 1.3 }}
      >
        <CheckCircle2 size={20} color="#4F46E5" aria-hidden="true" />
        {t.firstSuccessTitle || '오늘의 첫 성공'}
      </h3>

      <button
        type="button"
        className="glass-button first-success-btn"
        onClick={onCheckInDaily}
        disabled={done}
        aria-describedby="daily-checkin-note"
        style={{
          width: '100%',
          minHeight: '56px',
          background: done ? 'rgba(16, 185, 129, 0.14)' : 'linear-gradient(135deg, #6366F1, #8B5CF6)',
          border: done ? '1.5px solid #10B981' : 'none',
          boxShadow: done ? 'none' : '0 8px 18px -10px rgba(99, 102, 241, 0.8)',
          color: done ? 'var(--accent-green-text)' : '#FFFFFF',
          fontWeight: 900,
          fontSize: '1.125rem',
          padding: '12px 14px',
          cursor: done ? 'not-allowed' : 'pointer',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '8px',
        }}
      >
        <CheckCircle2 size={20} aria-hidden="true" />
        {done ? (t.dailyCheckShortDone || t.dailyCheckDoneBtn) : (t.dailyCheckShortBtn || t.dailyCheckBtn)}
      </button>

      <p
        id="daily-checkin-note"
        style={{ margin: 0, fontSize: '0.9375rem', fontWeight: 600, color: 'var(--text-secondary)', lineHeight: 1.4 }}
      >
        {done
          ? `${t.dailyCheckTimeLabel} ${routineData?.dailyCheckInTime || ''}`
          : (t.firstSuccessSub || '하루 4칸 중 1칸이 채워져요')}
      </p>
    </section>
  );
}
