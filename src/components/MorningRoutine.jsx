import React from 'react';
import { Sun, CheckCircle2, Clock, Zap } from 'lucide-react';

/**
 * 🌅 미라클 모닝 (루틴 탭 · 모닝 뷰)
 *  - 05~08시 기상 인증(얼리버드 +10P / 일반 +7P)과 오늘의 출석체크(+5P)만 남긴 간결한 화면.
 *  - 2026-12-10 큰글씨·간결 개편:
 *    · 부제목·반복 안내문을 지우고 제목 + 핵심 숫자(+10P/+7P) + 버튼만 남겼다.
 *    · 글씨는 카드 제목 20px·본문 15~17px·버튼 18px 로 키우고 고대비(#111827)로 바꿨다.
 *  - 아침 확언 · 핵심 To-Do · 명언/개인 다짐 카드는 모바일 복잡도 때문에 이 화면에서 제거했다.
 *    (기존 입력값은 localStorage `sp_routine_data` 에 그대로 보존된다.)
 */
export default function MorningRoutine({
  routineData,
  setRoutineData,
  onCheckInMorning,
  onCheckInDaily,
  adBonus,
  isMorningCheckedIn,
  isDailyCheckedIn,
  isMorningChecking = false,
  morningPhase = 'closed',
  currentTime,
  lang,
  t,
}) {
  const liveClockString = (currentTime || new Date()).toLocaleTimeString(
    lang === 'ko' ? 'ko-KR' : lang === 'ja' ? 'ja-JP' : 'en-US',
    { hour12: true, hour: '2-digit', minute: '2-digit', second: '2-digit' }
  );

  const displayClockString = (isMorningCheckedIn && routineData?.morningCheckInTime)
    ? routineData.morningCheckInTime
    : liveClockString;

  const handleWakeTimeChange = (e) => {
    setRoutineData({ ...routineData, wakeTime: e.target.value });
  };

  const morningOpen = morningPhase !== 'closed';
  const morningStatusLabel = isMorningCheckedIn
    ? t.checkInStatusDone
    : morningOpen ? t.checkInStatusOpen : t.checkInStatusClosed;
  const morningStatusColor = isMorningCheckedIn ? 'var(--accent-green-text)' : morningOpen ? 'var(--accent-amber-text)' : 'var(--text-muted)';

  // 서버 시각을 다시 확인하는 동안은 버튼을 잠근다(적립 판정 전에 두 번 눌리지 않게).
  const morningButtonLabel = isMorningChecking
    ? t.morningTimeChecking
    : isMorningCheckedIn
    ? t.morningMiracleDoneBtn
    : morningPhase === 'earlyBird'
      ? t.morningEarlyBirdBtn
      : morningPhase === 'standard'
        ? t.morningStandardBtn
        : t.morningMiracleClosedBtn;

  // 버튼 아래 한 줄 — 완료했을 때만 시각을, 아직 시간이 아니면 언제 열리는지만 알려 준다.
  const morningNote = isMorningCheckedIn
    ? `${t.morningCheckInDoneLabel} ${routineData.morningCheckInTime}`
    : morningOpen
      ? ''
      : t.morningWindowClosedNotice;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>

      {/* 🌅 미라클 모닝 인증 — 시계 · 목표 기상 · 인증 버튼을 한 카드로 */}
      <section
        className="glass-card mm-card"
        aria-labelledby="miracle-morning-title"
        style={{
          padding: '16px',
          background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.13) 0%, rgba(239, 68, 68, 0.05) 100%)',
          borderColor: isMorningCheckedIn ? 'rgba(16, 185, 129, 0.45)' : 'rgba(245, 158, 11, 0.32)',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
            <div style={{
              width: '40px',
              height: '40px',
              borderRadius: '12px',
              background: 'var(--grad-morning)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              boxShadow: '0 4px 12px rgba(245, 158, 11, 0.35)'
            }}>
              <Sun size={22} color="#FFFFFF" aria-hidden="true" />
            </div>
            <h2
              id="miracle-morning-title"
              style={{ fontSize: '1.25rem', fontWeight: 800, lineHeight: 1.25, color: '#92400E', letterSpacing: '-0.3px' }}
            >
              {t.morningMiracleTitle}
            </h2>
          </div>
          <span style={{
            flexShrink: 0,
            fontSize: '0.875rem',
            fontWeight: 800,
            padding: '4px 10px',
            borderRadius: '10px',
            background: isMorningCheckedIn ? 'rgba(16, 185, 129, 0.14)' : morningOpen ? 'rgba(245, 158, 11, 0.16)' : 'var(--bg-subtle)',
            color: morningStatusColor,
          }}>
            {morningStatusLabel}
          </span>
        </div>

        {/* 적립 기준 한 줄 (05~06시 +10P · 06~08시 +7P) */}
        <p style={{ fontSize: '0.9375rem', fontWeight: 700, color: 'var(--text-secondary)', lineHeight: 1.35 }}>
          {t.morningWindowInfo}
        </p>

        {/* 현재 시각 + 목표 기상 시간 (한 줄, 좁으면 자동 줄바꿈) */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <span style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '6px 10px',
            borderRadius: '10px',
            background: isMorningCheckedIn ? 'rgba(16, 185, 129, 0.12)' : 'rgba(245, 158, 11, 0.12)',
            border: `1px solid ${isMorningCheckedIn ? 'rgba(16, 185, 129, 0.5)' : 'rgba(217, 119, 6, 0.38)'}`,
          }}>
            <Clock size={15} color={isMorningCheckedIn ? '#059669' : '#B45309'} aria-hidden="true" />
            <span style={{
              color: isMorningCheckedIn ? 'var(--accent-green-text)' : '#92400E',
              fontWeight: 800,
              fontSize: '1.0625rem',
              letterSpacing: '0.3px',
              fontVariantNumeric: 'tabular-nums',
            }}>
              {displayClockString}
            </span>
            <span style={{ fontSize: '0.875rem', fontWeight: 800, color: isMorningCheckedIn ? 'var(--accent-green-text)' : 'var(--text-muted)' }}>
              {isMorningCheckedIn ? '🔒' : 'LIVE'}
            </span>
          </span>

          <label style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '5px 8px',
            borderRadius: '10px',
            background: '#FFFFFF',
            border: '1px solid #F3D9A4',
            fontSize: '0.9375rem',
            fontWeight: 700,
            color: 'var(--text-secondary)',
            whiteSpace: 'nowrap',
          }}>
            <Clock size={14} color="#B45309" aria-hidden="true" />
            {t.targetWakeTime || '목표 기상'}
            <input
              type="text"
              inputMode="numeric"
              value={routineData.wakeTime || ''}
              onChange={handleWakeTimeChange}
              placeholder="06:30"
              maxLength={10}
              aria-label={t.targetWakeTime || '목표 기상 시간'}
              style={{
                background: '#FFFDF7',
                border: '1px solid #F3D9A4',
                borderRadius: '6px',
                color: '#92400E',
                fontWeight: 800,
                fontSize: '1rem',
                padding: '3px 6px',
                width: '74px',
                minHeight: '44px',
                textAlign: 'center',
                outline: 'none',
              }}
            />
          </label>
        </div>

        <button
          className="glass-button"
          onClick={onCheckInMorning}
          disabled={isMorningCheckedIn || !morningOpen || isMorningChecking}
          aria-busy={isMorningChecking || undefined}
          aria-describedby={morningNote ? 'morning-window-note' : undefined}
          style={{
            width: '100%',
            minHeight: '54px',
            background: isMorningCheckedIn
              ? 'rgba(16, 185, 129, 0.14)'
              : morningPhase === 'earlyBird'
                ? 'linear-gradient(135deg, #EA580C, #D97706)'
                : morningPhase === 'standard'
                  ? 'linear-gradient(135deg, #D97706, #B45309)'
                  : 'var(--bg-subtle)',
            border: isMorningCheckedIn ? '1.5px solid #10B981' : 'none',
            boxShadow: isMorningCheckedIn || !morningOpen ? 'none' : '0 6px 16px -8px rgba(180, 83, 9, 0.7)',
            color: isMorningCheckedIn ? 'var(--accent-green-text)' : morningOpen ? '#FFFFFF' : 'var(--text-muted)',
            fontWeight: 800,
            fontSize: '1.125rem',
            padding: '12px',
            cursor: isMorningCheckedIn || !morningOpen ? 'not-allowed' : isMorningChecking ? 'progress' : 'pointer',
            opacity: isMorningChecking ? 0.75 : 1,
          }}
        >
          {morningPhase === 'earlyBird' && !isMorningCheckedIn ? <Zap size={20} color="#FFF" aria-hidden="true" /> : <Sun size={20} aria-hidden="true" />}
          {morningButtonLabel}
        </button>

        {morningNote && (
          <p id="morning-window-note" style={{ fontSize: '0.9375rem', color: 'var(--text-muted)', lineHeight: 1.4 }}>
            {morningNote}
          </p>
        )}

        {/* 인증 직후 광고 보너스 (AdMob 보상형 / 웹 시뮬레이션) */}
        {adBonus}
      </section>

      {/* 📌 오늘의 출석체크 — 제목+버튼 한 줄 */}
      <section
        className="glass-card mm-card"
        aria-labelledby="daily-check-title"
        style={{
          padding: '16px',
          borderColor: isDailyCheckedIn ? 'rgba(16, 185, 129, 0.45)' : 'rgba(99, 102, 241, 0.3)',
          background: isDailyCheckedIn ? 'rgba(16, 185, 129, 0.06)' : 'rgba(99, 102, 241, 0.05)',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
          <h3 id="daily-check-title" style={{ fontSize: '1.1875rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px', lineHeight: 1.3 }}>
            <CheckCircle2 size={20} color="#4F46E5" aria-hidden="true" />
            {t.dailyCheckTitle}
          </h3>
          <button
            className="glass-button"
            onClick={onCheckInDaily}
            disabled={isDailyCheckedIn}
            aria-describedby={isDailyCheckedIn ? 'daily-checkin-note' : undefined}
            style={{
              flexShrink: 0,
              minHeight: '48px',
              background: isDailyCheckedIn ? 'rgba(16, 185, 129, 0.14)' : 'linear-gradient(135deg, #6366F1, #8B5CF6)',
              border: isDailyCheckedIn ? '1.5px solid #10B981' : 'none',
              boxShadow: isDailyCheckedIn ? 'none' : '0 6px 16px -8px rgba(99, 102, 241, 0.75)',
              color: isDailyCheckedIn ? 'var(--accent-green-text)' : '#FFFFFF',
              fontWeight: 800,
              fontSize: '1rem',
              padding: '10px 14px',
              cursor: isDailyCheckedIn ? 'not-allowed' : 'pointer',
              opacity: 1,
              whiteSpace: 'nowrap',
            }}
          >
            <CheckCircle2 size={17} aria-hidden="true" />
            {isDailyCheckedIn ? (t.dailyCheckShortDone || t.dailyCheckDoneBtn) : (t.dailyCheckShortBtn || t.dailyCheckBtn)}
          </button>
        </div>

        {isDailyCheckedIn && (
          <p id="daily-checkin-note" style={{ fontSize: '0.9375rem', color: 'var(--text-muted)', lineHeight: 1.4 }}>
            {`${t.dailyCheckTimeLabel} ${routineData.dailyCheckInTime}`}
          </p>
        )}
      </section>
    </div>
  );
}
