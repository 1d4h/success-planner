import React from 'react';
import { Sun, CheckCircle2, Clock, Zap } from 'lucide-react';

/**
 * 🌅 미라클 모닝 (루틴 탭 · 모닝 뷰)
 *  - 05~08시 기상 인증(얼리버드 +10P / 일반 +7P)과 오늘의 출석체크(+5P)만 남긴 간결한 화면.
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

  const morningButtonLabel = isMorningCheckedIn
    ? t.morningMiracleDoneBtn
    : morningPhase === 'earlyBird'
      ? t.morningEarlyBirdBtn
      : morningPhase === 'standard'
        ? t.morningStandardBtn
        : t.morningMiracleClosedBtn;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>

      {/* 🌅 미라클 모닝 인증 — 시계 · 목표 기상 · 인증 버튼을 한 카드로 */}
      <section
        className="glass-card mm-card"
        aria-labelledby="miracle-morning-title"
        style={{
          padding: '14px 16px',
          background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.13) 0%, rgba(239, 68, 68, 0.05) 100%)',
          borderColor: isMorningCheckedIn ? 'rgba(16, 185, 129, 0.45)' : 'rgba(245, 158, 11, 0.32)',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '9px', minWidth: 0 }}>
            <div style={{
              width: '34px',
              height: '34px',
              borderRadius: '10px',
              background: 'var(--grad-morning)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              boxShadow: '0 4px 12px rgba(245, 158, 11, 0.35)'
            }}>
              <Sun size={19} color="#FFFFFF" aria-hidden="true" />
            </div>
            <div style={{ minWidth: 0 }}>
              <h2 id="miracle-morning-title" style={{ fontSize: '1.02rem', fontWeight: 800, lineHeight: 1.25, background: 'linear-gradient(90deg, #B45309, #EA580C)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
                {t.morningMiracleTitle}
              </h2>
              <p style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', marginTop: '1px' }}>
                {t.morningWindowInfo}
              </p>
            </div>
          </div>
          <span style={{
            flexShrink: 0,
            fontSize: '0.68rem',
            fontWeight: 800,
            padding: '3px 8px',
            borderRadius: '10px',
            background: isMorningCheckedIn ? 'rgba(16, 185, 129, 0.14)' : morningOpen ? 'rgba(245, 158, 11, 0.16)' : 'var(--bg-subtle)',
            color: morningStatusColor,
          }}>
            {morningStatusLabel}
          </span>
        </div>

        {/* 현재 시각 + 목표 기상 시간 (한 줄, 좁으면 자동 줄바꿈) */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
          <span style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '5px 10px',
            borderRadius: '10px',
            background: isMorningCheckedIn ? 'rgba(16, 185, 129, 0.12)' : 'rgba(245, 158, 11, 0.12)',
            border: `1px solid ${isMorningCheckedIn ? 'rgba(16, 185, 129, 0.5)' : 'rgba(217, 119, 6, 0.38)'}`,
          }}>
            <Clock size={13} color={isMorningCheckedIn ? '#059669' : '#B45309'} aria-hidden="true" />
            <span style={{
              color: isMorningCheckedIn ? 'var(--accent-green-text)' : 'var(--accent-amber-text)',
              fontWeight: 800,
              fontSize: '0.92rem',
              letterSpacing: '0.5px',
              fontVariantNumeric: 'tabular-nums',
            }}>
              {displayClockString}
            </span>
            <span style={{ fontSize: '0.62rem', fontWeight: 800, color: isMorningCheckedIn ? 'var(--accent-green-text)' : 'var(--text-muted)' }}>
              {isMorningCheckedIn ? '🔒' : 'LIVE'}
            </span>
          </span>

          <label style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px',
            padding: '4px 8px',
            borderRadius: '10px',
            background: '#FFFFFF',
            border: '1px solid #F3D9A4',
            fontSize: '0.72rem',
            color: 'var(--text-secondary)',
            whiteSpace: 'nowrap',
          }}>
            <Clock size={12} color="#B45309" aria-hidden="true" />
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
                color: 'var(--accent-amber-text)',
                fontWeight: 800,
                fontSize: '0.82rem',
                padding: '2px 6px',
                width: '62px',
                textAlign: 'center',
                outline: 'none',
              }}
            />
          </label>
        </div>

        <button
          className="glass-button"
          onClick={onCheckInMorning}
          disabled={isMorningCheckedIn || !morningOpen}
          aria-describedby="morning-window-note"
          style={{
            width: '100%',
            minHeight: '46px',
            background: isMorningCheckedIn
              ? 'rgba(16, 185, 129, 0.14)'
              : morningPhase === 'earlyBird'
                ? 'linear-gradient(135deg, #FF416C, #F59E0B)'
                : morningPhase === 'standard'
                  ? 'var(--grad-morning)'
                  : 'var(--bg-subtle)',
            border: isMorningCheckedIn ? '1.5px solid #10B981' : 'none',
            boxShadow: isMorningCheckedIn || !morningOpen ? 'none' : '0 6px 16px -8px rgba(245, 158, 11, 0.75)',
            color: isMorningCheckedIn ? 'var(--accent-green-text)' : morningOpen ? '#FFFFFF' : 'var(--text-muted)',
            fontWeight: 800,
            fontSize: '0.86rem',
            padding: '10px 12px',
            cursor: isMorningCheckedIn || !morningOpen ? 'not-allowed' : 'pointer',
            opacity: 1,
          }}
        >
          {morningPhase === 'earlyBird' && !isMorningCheckedIn ? <Zap size={16} color="#FFF" aria-hidden="true" /> : <Sun size={16} aria-hidden="true" />}
          {morningButtonLabel}
        </button>

        <p id="morning-window-note" style={{ fontSize: '0.7rem', color: 'var(--text-muted)', lineHeight: 1.4 }}>
          {isMorningCheckedIn
            ? `${t.morningCheckInTimeLabel} ${routineData.morningCheckInTime}`
            : morningOpen
              ? t.morningWindowOpenNotice
              : t.morningWindowClosedNotice}
        </p>

        {/* 인증 직후 광고 보너스 (AdMob 보상형 / 웹 시뮬레이션) */}
        {adBonus}
      </section>

      {/* 📌 오늘의 출석체크 — 제목+버튼 한 줄 */}
      <section
        className="glass-card mm-card"
        aria-labelledby="daily-check-title"
        style={{
          padding: '12px 14px',
          borderColor: isDailyCheckedIn ? 'rgba(16, 185, 129, 0.45)' : 'rgba(99, 102, 241, 0.3)',
          background: isDailyCheckedIn ? 'rgba(16, 185, 129, 0.06)' : 'rgba(99, 102, 241, 0.05)',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
          <div style={{ minWidth: 0 }}>
            <h3 id="daily-check-title" style={{ fontSize: '0.95rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '6px' }}>
              <CheckCircle2 size={16} color="#4F46E5" aria-hidden="true" />
              {t.dailyCheckTitle}
            </h3>
            <p style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
              {t.dailyCheckSubtitle}
            </p>
          </div>
          <button
            className="glass-button"
            onClick={onCheckInDaily}
            disabled={isDailyCheckedIn}
            aria-describedby="daily-checkin-note"
            style={{
              flexShrink: 0,
              minHeight: '40px',
              background: isDailyCheckedIn ? 'rgba(16, 185, 129, 0.14)' : 'linear-gradient(135deg, #6366F1, #8B5CF6)',
              border: isDailyCheckedIn ? '1.5px solid #10B981' : 'none',
              boxShadow: isDailyCheckedIn ? 'none' : '0 6px 16px -8px rgba(99, 102, 241, 0.75)',
              color: isDailyCheckedIn ? 'var(--accent-green-text)' : '#FFFFFF',
              fontWeight: 800,
              fontSize: '0.8rem',
              padding: '8px 12px',
              cursor: isDailyCheckedIn ? 'not-allowed' : 'pointer',
              opacity: 1,
              whiteSpace: 'nowrap',
            }}
          >
            <CheckCircle2 size={15} aria-hidden="true" />
            {isDailyCheckedIn ? (t.dailyCheckShortDone || t.dailyCheckDoneBtn) : (t.dailyCheckShortBtn || t.dailyCheckBtn)}
          </button>
        </div>

        <p id="daily-checkin-note" style={{ fontSize: '0.7rem', color: 'var(--text-muted)', lineHeight: 1.4 }}>
          {isDailyCheckedIn
            ? `${t.dailyCheckTimeLabel} ${routineData.dailyCheckInTime}`
            : t.dailyCheckNotice}
        </p>
      </section>
    </div>
  );
}
