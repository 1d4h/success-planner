import React, { useState } from 'react';
import {
  Moon, Heart, MessageSquare, Award, Zap, Plus, Trash2, Clock, Bot,
  Sparkles, ChevronDown, ChevronUp, PenLine,
} from 'lucide-react';
import confetti from 'canvas-confetti';

/**
 * 🌙 이브닝 루틴 (루틴 탭 · 이브닝 뷰)
 *  - 20:00~23:59 이브닝 체크인(나이트버드 +15P / 일반 +10P)과 광고 보너스, 감사·회고 한 줄만 남긴 간결한 화면.
 *  - 감사 추가 줄 · 자기칭찬 · 내일 다짐 · 에너지 슬라이더 · AI 코치는 "더 기록하기" 안으로 접었다.
 *    (기존 입력값은 localStorage `sp_routine_data` 에 그대로 보존되고 호환된다.)
 */
export default function EveningRoutine({
  routineData,
  setRoutineData,
  moodEmojis = [],
  onCheckInEvening,
  isEveningCheckedIn,
  adBonus,
  isEveningTimeWindow,
  isNightOwlWindow,
  currentTime,
  lang,
  t,
}) {
  const [aiReport, setAiReport] = useState(routineData.aiReport || null);
  const [isAiAnalyzing, setIsAiAnalyzing] = useState(false);
  const [showMore, setShowMore] = useState(false);

  // 기존 저장 데이터(빈 배열·undefined)도 안전하게 다룬다.
  const gratitudeEntries = Array.isArray(routineData.gratitudeEntries) && routineData.gratitudeEntries.length > 0
    ? routineData.gratitudeEntries
    : [''];

  const liveClockString = (currentTime || new Date()).toLocaleTimeString(
    lang === 'ko' ? 'ko-KR' : lang === 'ja' ? 'ja-JP' : 'en-US',
    { hour12: true, hour: '2-digit', minute: '2-digit', second: '2-digit' }
  );

  const updateGratitude = (list) => setRoutineData({ ...routineData, gratitudeEntries: list });
  const handleGratitudeChange = (index, value) => {
    const next = [...gratitudeEntries];
    next[index] = value;
    updateGratitude(next);
  };
  const addGratitudeLine = () => updateGratitude([...gratitudeEntries, '']);
  const removeGratitudeLine = (index) => updateGratitude(gratitudeEntries.filter((_, i) => i !== index));

  const handleFieldChange = (field, value) => setRoutineData({ ...routineData, [field]: value });

  const selectMood = (emojiObj) => {
    confetti({ particleCount: 40, spread: 55, origin: { y: 0.7 } });
    setRoutineData({
      ...routineData,
      moodEmoji: emojiObj.emoji,
      energyScore: emojiObj.score * 20,
    });
  };

  // AI Feedback Generation Module
  const generateAiFeedback = () => {
    setIsAiAnalyzing(true);
    setTimeout(() => {
      setIsAiAnalyzing(false);
      const doneText = routineData.feedbackDone || '오늘의 주요 목표 완수';
      const betterText = routineData.feedbackBetter || '내일 몰입도 향상';

      const generatedReport = {
        summary: `🌟 **하루 종합 평가**: 오늘 기록하신 감사일기(${gratitudeEntries.filter((g) => g.trim()).length}건)와 성과(${doneText.slice(0, 15)}...)는 뛰어난 성장을 입증합니다.`,
        advice: `💡 **AI 맞춤 코칭**: "${betterText.slice(0, 20)}" 목표를 위해 내일 아침 가장 집중도가 높은 시간대에 우선 배치해보세요!`,
        score: routineData.energyScore || 85,
      };

      setAiReport(generatedReport);
      setRoutineData((prev) => ({ ...prev, aiReport: generatedReport }));

      confetti({ particleCount: 60, spread: 75, origin: { y: 0.5 } });
    }, 1500);
  };

  const selectedMood = moodEmojis.find((m) => m.emoji === routineData.moodEmoji);
  const statusLabel = isEveningCheckedIn
    ? t.checkInStatusDone
    : isEveningTimeWindow ? t.checkInStatusOpen : t.checkInStatusClosed;
  const statusColor = isEveningCheckedIn ? '#10B981' : isEveningTimeWindow ? '#F59E0B' : 'var(--text-muted)';

  const checkInLabel = isEveningCheckedIn
    ? t.eveningCheckedInBtn
    : isNightOwlWindow ? t.eveningEarlyBonusBtn : t.eveningCheckInBtn;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>

      {/* 🌙 이브닝 체크인 — 시계 · 인증 버튼 · 광고 보너스를 한 카드로 */}
      <section
        className="glass-card mm-card"
        aria-labelledby="evening-checkin-title"
        style={{
          padding: '14px 16px',
          background: 'linear-gradient(135deg, rgba(99, 102, 241, 0.16) 0%, rgba(236, 72, 153, 0.08) 100%)',
          borderColor: isEveningCheckedIn ? 'rgba(16, 185, 129, 0.45)' : 'rgba(139, 92, 246, 0.34)',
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
              background: 'var(--grad-evening)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              boxShadow: '0 4px 12px rgba(139, 92, 246, 0.38)',
            }}>
              <Moon size={19} color="#FFFFFF" aria-hidden="true" />
            </div>
            <div style={{ minWidth: 0 }}>
              <h2 id="evening-checkin-title" style={{ fontSize: '1.02rem', fontWeight: 800, lineHeight: 1.25, background: 'linear-gradient(90deg, #A78BFA, #F472B6)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
                {t.eveningCardTitle}
              </h2>
              <p style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', marginTop: '1px' }}>
                {t.eveningCardSubtitle}
              </p>
            </div>
          </div>
          <span style={{
            flexShrink: 0,
            fontSize: '0.68rem',
            fontWeight: 800,
            padding: '3px 8px',
            borderRadius: '10px',
            background: isEveningCheckedIn ? 'rgba(16, 185, 129, 0.18)' : isEveningTimeWindow ? 'rgba(245, 158, 11, 0.18)' : 'rgba(255, 255, 255, 0.06)',
            color: statusColor,
          }}>
            {statusLabel}
          </span>
        </div>

        {/* 현재 시각 + 체크인 가능 시간 (한 줄, 좁으면 자동 줄바꿈) */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
          <span style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '5px 10px',
            borderRadius: '10px',
            background: isEveningCheckedIn ? 'rgba(16, 185, 129, 0.14)' : 'rgba(0, 0, 0, 0.35)',
            border: `1px solid ${isEveningCheckedIn ? 'rgba(16, 185, 129, 0.55)' : 'rgba(167, 139, 250, 0.4)'}`,
          }}>
            <Clock size={13} color={isEveningCheckedIn ? '#10B981' : '#A78BFA'} aria-hidden="true" />
            <span style={{
              color: isEveningCheckedIn ? '#10B981' : '#C4B5FD',
              fontWeight: 800,
              fontSize: '0.92rem',
              letterSpacing: '0.5px',
              fontVariantNumeric: 'tabular-nums',
            }}>
              {liveClockString}
            </span>
            <span style={{ fontSize: '0.62rem', fontWeight: 800, color: isEveningCheckedIn ? '#10B981' : 'var(--text-muted)' }}>
              {isEveningCheckedIn ? '🔒' : 'LIVE'}
            </span>
          </span>

          <span style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            padding: '4px 8px',
            borderRadius: '10px',
            background: 'rgba(0,0,0,0.28)',
            border: '1px solid rgba(255, 255, 255, 0.16)',
            fontSize: '0.7rem',
            color: '#E2E8F0',
            whiteSpace: 'nowrap',
          }}>
            🌙 {t.eveningCheckInWindow || '20:00~23:59'} · ⚡{t.eveningNightOwlWindow || '21:30~22:30'}
          </span>
        </div>

        <button
          type="button"
          className="glass-button"
          onClick={onCheckInEvening}
          disabled={isEveningCheckedIn || !isEveningTimeWindow}
          aria-describedby="evening-window-note"
          style={{
            width: '100%',
            minHeight: '46px',
            background: isEveningCheckedIn
              ? 'rgba(16, 185, 129, 0.2)'
              : isNightOwlWindow
                ? 'linear-gradient(135deg, #8B5CF6, #EC4899)'
                : isEveningTimeWindow
                  ? 'var(--grad-evening)'
                  : 'rgba(255, 255, 255, 0.05)',
            border: isEveningCheckedIn ? '1.5px solid #10B981' : 'none',
            boxShadow: isEveningCheckedIn || !isEveningTimeWindow ? 'none' : '0 4px 16px rgba(139, 92, 246, 0.4)',
            color: isEveningCheckedIn ? '#10B981' : isEveningTimeWindow ? '#FFFFFF' : 'var(--text-muted)',
            fontWeight: 800,
            fontSize: '0.86rem',
            padding: '10px 12px',
            cursor: isEveningCheckedIn || !isEveningTimeWindow ? 'not-allowed' : 'pointer',
            opacity: 1,
          }}
        >
          {isNightOwlWindow && !isEveningCheckedIn ? <Zap size={16} color="#FFF" aria-hidden="true" /> : <Award size={16} aria-hidden="true" />}
          {checkInLabel}
        </button>

        <p id="evening-window-note" style={{ fontSize: '0.7rem', color: 'var(--text-muted)', lineHeight: 1.4 }}>
          {isEveningCheckedIn
            ? '오늘 이브닝 체크인 완료 · 내일 또 만나요 🌙'
            : isEveningTimeWindow
              ? (isNightOwlWindow ? t.eveningTimeInfo : '지금 체크인하면 +10P · 21:30~22:30에는 +15P')
              : t.eveningCheckInDisabledMsg}
        </p>

        {/* 인증 직후 광고 보너스 (AdMob 보상형 / 웹 시뮬레이션) */}
        {adBonus}
      </section>

      {/* 📝 오늘 한 줄 기록 — 감사 한 줄 · 회고 한 줄 · 기분 */}
      <section
        className="glass-card mm-card"
        aria-labelledby="evening-journal-title"
        style={{
          padding: '14px 16px',
          borderColor: 'rgba(236, 72, 153, 0.28)',
          background: 'rgba(236, 72, 153, 0.05)',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <PenLine size={16} color="#F472B6" aria-hidden="true" />
          <div style={{ minWidth: 0 }}>
            <h3 id="evening-journal-title" style={{ fontSize: '0.95rem', fontWeight: 800 }}>
              {t.eveningJournalTitle}
            </h3>
            <p style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', marginTop: '1px' }}>
              {t.eveningJournalSubtitle}
            </p>
          </div>
        </div>

        <label style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#EC4899', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <Heart size={12} aria-hidden="true" /> {t.eveningGratitudeLine}
          </span>
          <input
            type="text"
            className="glass-input"
            value={gratitudeEntries[0] || ''}
            onChange={(e) => handleGratitudeChange(0, e.target.value)}
            placeholder={t.eveningGratitudePlaceholder}
            style={{ fontSize: '0.82rem', padding: '8px 10px' }}
          />
        </label>

        <label style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#A78BFA', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <MessageSquare size={12} aria-hidden="true" /> {t.eveningReflectionLine}
          </span>
          <input
            type="text"
            className="glass-input"
            value={routineData.feedbackDone || ''}
            onChange={(e) => handleFieldChange('feedbackDone', e.target.value)}
            placeholder={t.eveningReflectionPlaceholder}
            style={{ fontSize: '0.82rem', padding: '8px 10px' }}
          />
        </label>

        {/* 오늘 기분 — 이모지 한 줄 (에너지 %는 자동 반영) */}
        {moodEmojis.length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
              {t.eveningMoodLine}
            </span>
            <div style={{ display: 'flex', flex: 1, gap: '4px', minWidth: 0 }}>
              {moodEmojis.map((m) => {
                const isSelected = routineData.moodEmoji === m.emoji;
                return (
                  <button
                    key={m.emoji}
                    type="button"
                    onClick={() => selectMood(m)}
                    aria-label={m.label}
                    aria-pressed={isSelected}
                    title={m.label}
                    style={{
                      flex: 1,
                      minWidth: 0,
                      background: isSelected ? 'rgba(139, 92, 246, 0.25)' : 'rgba(255,255,255,0.03)',
                      border: isSelected ? `1.5px solid ${m.color}` : '1px solid var(--border-color)',
                      borderRadius: '10px',
                      padding: '5px 0',
                      cursor: 'pointer',
                      lineHeight: 1,
                      fontSize: '1.05rem',
                    }}
                  >
                    {m.emoji}
                  </button>
                );
              })}
            </div>
            {selectedMood && (
              <span style={{ fontSize: '0.66rem', fontWeight: 700, color: '#A78BFA', whiteSpace: 'nowrap' }}>
                {selectedMood.label}
              </span>
            )}
          </div>
        )}

        {/* 더 기록하기 (접기/펼치기) — 자기칭찬 · 내일 다짐 · 에너지 · AI 코치 */}
        <button
          type="button"
          onClick={() => setShowMore((v) => !v)}
          aria-expanded={showMore}
          aria-controls="evening-more"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            width: '100%',
            background: 'rgba(255, 255, 255, 0.03)',
            border: '1px dashed rgba(167, 139, 250, 0.35)',
            borderRadius: '10px',
            color: '#C4B5FD',
            padding: '7px 10px',
            cursor: 'pointer',
            fontSize: '0.74rem',
            fontWeight: 700,
            textAlign: 'left',
          }}
        >
          <span style={{ minWidth: 0 }}>
            {showMore ? t.eveningLessBtn : t.eveningMoreBtn}
            {!showMore && (
              <span style={{ fontWeight: 500, color: 'var(--text-muted)', marginLeft: '6px' }}>
                {t.eveningMoreHint}
              </span>
            )}
          </span>
          {showMore ? <ChevronUp size={14} aria-hidden="true" /> : <ChevronDown size={14} aria-hidden="true" />}
        </button>

        {showMore && (
          <div id="evening-more" style={{ display: 'flex', flexDirection: 'column', gap: '10px', borderTop: '1px solid var(--border-color)', paddingTop: '10px' }}>
            {/* 추가 감사 줄 (기존 저장된 2번째 줄부터 그대로 보인다) */}
            {gratitudeEntries.slice(1).map((entry, idx) => {
              const realIndex = idx + 1;
              return (
                <div key={realIndex} style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                  <span style={{ color: '#EC4899', fontWeight: 700, fontSize: '0.78rem' }}>{realIndex + 1}.</span>
                  <input
                    type="text"
                    className="glass-input"
                    value={entry || ''}
                    onChange={(e) => handleGratitudeChange(realIndex, e.target.value)}
                    placeholder={`${t.eveningGratitudeLine} ${realIndex + 1}`}
                    style={{ fontSize: '0.8rem', padding: '7px 10px' }}
                  />
                  <button
                    type="button"
                    onClick={() => removeGratitudeLine(realIndex)}
                    aria-label={`${realIndex + 1}번째 감사 줄 삭제`}
                    style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: '4px' }}
                  >
                    <Trash2 size={14} aria-hidden="true" />
                  </button>
                </div>
              );
            })}
            <button
              type="button"
              onClick={addGratitudeLine}
              style={{
                background: 'rgba(236, 72, 153, 0.1)',
                border: '1px dashed rgba(236, 72, 153, 0.3)',
                color: '#EC4899',
                padding: '6px',
                borderRadius: '10px',
                cursor: 'pointer',
                fontSize: '0.75rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '4px',
              }}
            >
              <Plus size={13} aria-hidden="true" /> {t.addGratitude}
            </button>

            <label style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#F59E0B', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <Award size={12} aria-hidden="true" /> {t.selfPraiseTitle}
              </span>
              <textarea
                className="glass-input"
                rows={2}
                value={routineData.selfPraise || ''}
                onChange={(e) => handleFieldChange('selfPraise', e.target.value)}
                placeholder={t.selfPraisePlaceholder}
                style={{ fontSize: '0.8rem', padding: '8px 10px' }}
              />
            </label>

            <label style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#3B82F6' }}>
                {t.feedbackBetterLabel}
              </span>
              <textarea
                className="glass-input"
                rows={2}
                value={routineData.feedbackBetter || ''}
                onChange={(e) => handleFieldChange('feedbackBetter', e.target.value)}
                placeholder={t.feedbackBetterPlaceholder}
                style={{ fontSize: '0.8rem', padding: '8px 10px' }}
              />
            </label>

            {/* 에너지 슬라이더 (기분 이모지 선택 시 자동 반영) */}
            <div style={{ background: 'rgba(0,0,0,0.22)', padding: '9px 12px', borderRadius: '10px', display: 'flex', flexDirection: 'column', gap: '5px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{t.energyScoreLabel}</span>
                <span style={{ fontSize: '0.95rem', fontWeight: 800, color: '#F59E0B' }}>{routineData.energyScore ?? 0}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                value={routineData.energyScore ?? 0}
                onChange={(e) => handleFieldChange('energyScore', Number(e.target.value))}
                aria-label={t.energyScoreLabel}
                style={{ width: '100%', accentColor: '#8B5CF6', height: '6px', borderRadius: '4px', cursor: 'pointer' }}
              />
            </div>

            {/* AI 코치 */}
            <div style={{
              background: 'rgba(139, 92, 246, 0.1)',
              border: '1px solid rgba(139, 92, 246, 0.3)',
              borderRadius: '10px',
              padding: '10px 12px',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                <span style={{ fontSize: '0.76rem', fontWeight: 800, color: '#A78BFA', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                  <Bot size={14} aria-hidden="true" /> {t.aiCoachShort}
                </span>
                <button
                  type="button"
                  className="glass-button"
                  onClick={generateAiFeedback}
                  disabled={isAiAnalyzing}
                  style={{
                    background: 'linear-gradient(135deg, #8B5CF6, #6366F1)',
                    color: '#FFF',
                    fontWeight: 700,
                    padding: '5px 10px',
                    fontSize: '0.72rem',
                    whiteSpace: 'nowrap',
                  }}
                >
                  <Sparkles size={12} aria-hidden="true" />
                  {isAiAnalyzing ? t.aiAnalyzing : t.aiFeedbackShortBtn}
                </button>
              </div>

              {isAiAnalyzing && (
                <p style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>{t.aiAnalyzing}</p>
              )}

              {aiReport && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <div style={{ fontSize: '0.78rem', lineHeight: 1.5, color: '#FFF' }}>{aiReport.summary}</div>
                  <div style={{ fontSize: '0.76rem', lineHeight: 1.5, color: '#FFD700', background: 'rgba(245, 158, 11, 0.1)', padding: '7px 9px', borderRadius: '6px', borderLeft: '3px solid #F59E0B' }}>
                    {aiReport.advice}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        <p style={{ fontSize: '0.68rem', color: 'var(--text-muted)', lineHeight: 1.4 }}>
          {t.eveningAutoSaveNote}
        </p>
      </section>
    </div>
  );
}
