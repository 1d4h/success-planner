import React, { useState, useEffect, useMemo } from 'react';
import { Flame, Target, ChevronDown, ChevronRight, ChevronLeft, CheckSquare, Square, Plus, Award, Calendar, Save, FileText, Check, Trash2 } from 'lucide-react';
import confetti from 'canvas-confetti';
import {
  toLocalDateKey,
  parseDateKey,
  getMonthGrid,
  getMonthStats,
  computeLongestStreak,
  shiftMonth,
} from '../lib/habitHistory';
import { recalcTree, toggleTask, addYear, addMonth, addTask, removeYear, removeMonth, removeTask } from '../lib/goalTree';

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

const formatKoreanDate = (key) => {
  const d = parseDateKey(key);
  return `${d.getMonth() + 1}월 ${d.getDate()}일`;
};

const iconButtonStyle = {
  background: 'none',
  border: 'none',
  color: 'var(--text-muted)',
  cursor: 'pointer',
  padding: '4px',
  borderRadius: '6px',
  display: 'flex',
  alignItems: 'center',
  flexShrink: 0,
};

const rowToggleStyle = {
  background: 'none',
  border: 'none',
  color: 'inherit',
  font: 'inherit',
  textAlign: 'left',
  cursor: 'pointer',
  padding: 0,
  display: 'flex',
  alignItems: 'center',
  flex: 1,
  minWidth: 0,
};

export default function GoalTracking({ goalsTree, setGoalsTree, streak, checkInHistory = [], todayKey, onCheckInToday, streakRescue, t }) {
  const today = todayKey || toLocalDateKey();
  const [expandedYears, setExpandedYears] = useState({ y1: true, y2: true });
  const [expandedMonths, setExpandedMonths] = useState({ m1: true, m3: true });

  const [newYearGoal, setNewYearGoal] = useState('');
  const [newMonthGoal, setNewMonthGoal] = useState({});
  const [newDayGoal, setNewDayGoal] = useState({});

  // 진행률은 저장된 값이 아니라 하위 실행 항목으로부터 계산한다.
  const tree = useMemo(() => recalcTree(goalsTree), [goalsTree]);

  // Daily Records State (Habit Tracker Calendar Note Storage) — 키: 'YYYY-MM-DD'
  const [dailyRecords, setDailyRecords] = useState(() => {
    const saved = localStorage.getItem('sp_daily_records');
    return saved ? JSON.parse(saved) : {};
  });

  // 달력에 표시 중인 연/월
  const [view, setView] = useState(() => {
    const d = parseDateKey(today);
    return { year: d.getFullYear(), monthIndex: d.getMonth() };
  });

  const [selectedKey, setSelectedKey] = useState(today);
  const [recordInput, setRecordInput] = useState(() => dailyRecords[today]?.note || '');
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    localStorage.setItem('sp_daily_records', JSON.stringify(dailyRecords));
  }, [dailyRecords]);

  const historySet = useMemo(() => new Set(checkInHistory), [checkInHistory]);
  const { leadingBlanks, days: monthDays } = getMonthGrid(view.year, view.monthIndex);
  const monthStats = getMonthStats(checkInHistory, view.year, view.monthIndex, today);
  const longestStreak = computeLongestStreak(checkInHistory);
  const isCheckedInToday = historySet.has(today);

  const handleSelectDay = (key) => {
    setSelectedKey(key);
    setRecordInput(dailyRecords[key]?.note || '');
    setSavedNotice(false);
  };

  const handleShiftMonth = (delta) => {
    setView((prev) => shiftMonth(prev.year, prev.monthIndex, delta));
  };

  const handleGoToday = () => {
    const d = parseDateKey(today);
    setView({ year: d.getFullYear(), monthIndex: d.getMonth() });
    handleSelectDay(today);
  };

  const handleSaveRecord = () => {
    if (!selectedKey) return;
    const existing = dailyRecords[selectedKey] || {};
    setDailyRecords({
      ...dailyRecords,
      [selectedKey]: {
        ...existing,
        note: recordInput.trim(),
        updatedAt: new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }),
      },
    });
    setSavedNotice(true);
    confetti({ particleCount: 35, spread: 55, origin: { y: 0.6 } });
    setTimeout(() => setSavedNotice(false), 2500);
  };

  const handleDeleteRecord = () => {
    if (!selectedKey) return;
    const updated = { ...dailyRecords };
    delete updated[selectedKey];
    setDailyRecords(updated);
    setRecordInput('');
  };

  const toggleYear = (id) => setExpandedYears((prev) => ({ ...prev, [id]: !prev[id] }));
  const toggleMonth = (id) => setExpandedMonths((prev) => ({ ...prev, [id]: !prev[id] }));

  const handleToggleTask = (yearId, monthId, day) => {
    if (!day.completed) confetti({ particleCount: 30, spread: 50, origin: { y: 0.6 } });
    setGoalsTree(toggleTask(tree, yearId, monthId, day.id));
  };

  const handleAddYear = (e) => {
    e.preventDefault();
    if (!newYearGoal.trim()) return;
    const id = `y_${Date.now()}`;
    setGoalsTree(addYear(tree, newYearGoal, id));
    setExpandedYears((prev) => ({ ...prev, [id]: true }));
    setNewYearGoal('');
  };

  const handleAddMonth = (e, yearId) => {
    e.preventDefault();
    const text = newMonthGoal[yearId] || '';
    if (!text.trim()) return;
    const id = `m_${Date.now()}`;
    setGoalsTree(addMonth(tree, yearId, text, id));
    setExpandedMonths((prev) => ({ ...prev, [id]: true }));
    setNewMonthGoal({ ...newMonthGoal, [yearId]: '' });
  };

  const handleAddTask = (e, yearId, monthId) => {
    e.preventDefault();
    const text = newDayGoal[monthId] || '';
    if (!text.trim()) return;
    setGoalsTree(addTask(tree, yearId, monthId, text));
    setNewDayGoal({ ...newDayGoal, [monthId]: '' });
  };

  const handleRemoveYear = (year) => {
    if (!window.confirm(`연간 목표 "${year.title}"와 하위 월간·일일 목표를 모두 삭제할까요?`)) return;
    setGoalsTree(removeYear(tree, year.id));
  };

  const handleRemoveMonth = (yearId, month) => {
    if (!window.confirm(`월간 목표 "${month.title}"와 하위 일일 목표를 모두 삭제할까요?`)) return;
    setGoalsTree(removeMonth(tree, yearId, month.id));
  };

  const handleRemoveTask = (yearId, monthId, day) => {
    setGoalsTree(removeTask(tree, yearId, monthId, day.id));
  };

  const selectedRecord = dailyRecords[selectedKey];
  const selectedLabel = formatKoreanDate(selectedKey);

  return (
    <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>

      {/* Flame Streak Header */}
      <section className="glass-card" aria-label="연속 달성 기록" style={{
        padding: '16px 18px',
        background: 'linear-gradient(135deg, rgba(239, 68, 68, 0.15) 0%, rgba(245, 158, 11, 0.1) 100%)',
        borderColor: 'rgba(239, 68, 68, 0.3)',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '12px'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1 }}>
          <div className="animate-fire" aria-hidden="true" style={{
            width: '44px',
            height: '44px',
            borderRadius: '14px',
            background: 'var(--grad-fire)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0
          }}>
            <Flame size={26} color="#FFFFFF" />
          </div>
          <div>
            <h2 style={{ fontSize: '1.3rem', fontWeight: 800, whiteSpace: 'nowrap', background: 'linear-gradient(90deg, #FF416C, #FF4B2B)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
              {streak} {t.streakTitle}
            </h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.78rem', marginTop: '2px' }}>
              {streak === 0 && checkInHistory.length > 0
                ? '연속 기록이 끊겼어요. 오늘 체크인으로 다시 시작해보세요!'
                : '연속 기록이 높을수록 습관 성공률 상승!'}
              {longestStreak > 0 && ` · 최장 ${longestStreak}일`}
            </p>
          </div>
        </div>

        <button
          type="button"
          className="glass-button"
          onClick={onCheckInToday}
          disabled={isCheckedInToday}
          style={{
            width: '100%',
            background: isCheckedInToday ? 'rgba(16, 185, 129, 0.2)' : 'var(--grad-fire)',
            border: isCheckedInToday ? '1px solid #10B981' : 'none',
            boxShadow: isCheckedInToday ? 'none' : '0 4px 16px rgba(239, 68, 68, 0.4)',
            fontSize: '0.8rem',
            padding: '8px 12px',
            cursor: isCheckedInToday ? 'default' : 'pointer'
          }}
        >
          <Award size={15} aria-hidden="true" />
          {isCheckedInToday ? t.checkedInBtn : t.checkInBtn}
        </button>

        {/* 스트릭 부활 (어제를 놓쳤을 때만 표시) */}
        {streakRescue}
      </section>

      {/* Monthly Habit Success Calendar Grid */}
      <section className="glass-card" aria-labelledby="habit-calendar-title" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Calendar size={20} color="#10B981" aria-hidden="true" />
            <div>
              <h3 id="habit-calendar-title" style={{ fontSize: '1.05rem', fontWeight: 800 }}>{t.monthlyCalendarTitle}</h3>
              <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>초록색은 실제로 체크인한 날입니다. 날짜를 눌러 그날의 기록을 저장·조회하세요.</p>
            </div>
          </div>
        </div>

        {/* Month navigation + stats */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <button type="button" className="glass-button" onClick={() => handleShiftMonth(-1)} aria-label="이전 달" style={{ padding: '4px 8px' }}>
              <ChevronLeft size={16} aria-hidden="true" />
            </button>
            <strong aria-live="polite" style={{ fontSize: '0.95rem', minWidth: '96px', textAlign: 'center' }}>
              {view.year}년 {view.monthIndex + 1}월
            </strong>
            <button type="button" className="glass-button" onClick={() => handleShiftMonth(1)} aria-label="다음 달" style={{ padding: '4px 8px' }}>
              <ChevronRight size={16} aria-hidden="true" />
            </button>
            <button type="button" className="glass-button" onClick={handleGoToday} style={{ padding: '4px 10px', fontSize: '0.75rem' }}>
              오늘
            </button>
          </div>
          <p style={{ fontSize: '0.75rem', color: '#10B981', background: 'rgba(16, 185, 129, 0.15)', padding: '4px 10px', borderRadius: '12px', fontWeight: 700 }}>
            이번 달 달성 {monthStats.completedDays}/{monthStats.elapsedDays}일 ({monthStats.rate}%)
          </p>
        </div>

        {/* Calendar grid */}
        <div
          role="group"
          aria-label={`${view.year}년 ${view.monthIndex + 1}월 습관 달력`}
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(7, 1fr)',
            gap: '6px',
            padding: '10px',
            background: 'rgba(0,0,0,0.2)',
            borderRadius: 'var(--radius-md)',
            border: '1px solid var(--border-color)'
          }}
        >
          {WEEKDAYS.map((w, i) => (
            <div key={w} aria-hidden="true" style={{ textAlign: 'center', fontSize: '0.7rem', fontWeight: 700, color: i === 0 ? '#F87171' : i === 6 ? '#60A5FA' : 'var(--text-muted)' }}>
              {w}
            </div>
          ))}
          {Array.from({ length: leadingBlanks }, (_, i) => <div key={`blank-${i}`} aria-hidden="true" />)}
          {monthDays.map((key) => {
            const dayNum = Number(key.slice(8));
            const isCompleted = historySet.has(key);
            const isToday = key === today;
            const isFuture = key > today;
            const isSelected = selectedKey === key;
            const hasRecord = !!dailyRecords[key]?.note;
            const status = isCompleted ? '달성' : isFuture ? '예정' : '미달성';

            return (
              <button
                type="button"
                key={key}
                onClick={() => handleSelectDay(key)}
                aria-pressed={isSelected}
                aria-current={isToday ? 'date' : undefined}
                aria-label={`${formatKoreanDate(key)} ${status}${hasRecord ? ', 기록 있음' : ''}`}
                title={`${formatKoreanDate(key)}: ${status}${hasRecord ? ' (기록 있음)' : ''}`}
                style={{
                  height: '32px',
                  borderRadius: '6px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 700,
                  fontSize: '0.78rem',
                  position: 'relative',
                  cursor: 'pointer',
                  background: isSelected
                    ? 'linear-gradient(135deg, rgba(99, 102, 241, 0.5), rgba(139, 92, 246, 0.5))'
                    : isCompleted
                      ? 'linear-gradient(135deg, #10B981, #059669)'
                      : isToday
                        ? 'rgba(245, 158, 11, 0.3)'
                        : 'rgba(255,255,255,0.04)',
                  color: isSelected || isCompleted ? '#FFFFFF' : isToday ? '#FFD700' : 'var(--text-muted)',
                  opacity: isFuture && !isSelected ? 0.55 : 1,
                  border: isSelected
                    ? '2px solid #A78BFA'
                    : isToday
                      ? '2px solid #F59E0B'
                      : '1px solid transparent',
                  boxShadow: isSelected ? '0 0 10px rgba(167, 139, 250, 0.5)' : 'none',
                  transition: 'all 0.15s ease'
                }}
              >
                {dayNum}
                {hasRecord && (
                  <span aria-hidden="true" style={{
                    position: 'absolute',
                    top: '2px',
                    right: '3px',
                    width: '6px',
                    height: '6px',
                    borderRadius: '50%',
                    background: '#FFD700',
                    boxShadow: '0 0 4px #FFD700'
                  }} />
                )}
              </button>
            );
          })}
        </div>

        {/* Selected Day Record Input & View Box */}
        {selectedKey && (
          <div style={{
            marginTop: '8px',
            background: 'rgba(15, 23, 42, 0.6)',
            border: '1px solid rgba(139, 92, 246, 0.3)',
            borderRadius: 'var(--radius-md)',
            padding: '14px',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <FileText size={18} color="#A78BFA" aria-hidden="true" />
                <h4 style={{ fontSize: '0.95rem', fontWeight: 800, color: '#A78BFA' }}>
                  <label htmlFor="daily-record-input">{selectedLabel} 일기 & 습관 회고</label>
                </h4>
                <span style={{ fontSize: '0.7rem', fontWeight: 700, color: historySet.has(selectedKey) ? '#10B981' : 'var(--text-muted)' }}>
                  {historySet.has(selectedKey) ? '✔ 체크인함' : '체크인 없음'}
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }} aria-live="polite">
                {selectedRecord?.updatedAt && (
                  <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                    마지막 수정: {selectedRecord.updatedAt}
                  </span>
                )}
                {savedNotice && (
                  <span style={{ fontSize: '0.75rem', color: '#10B981', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '3px' }}>
                    <Check size={14} aria-hidden="true" /> 저장 완료!
                  </span>
                )}
              </div>
            </div>

            <textarea
              id="daily-record-input"
              className="glass-input"
              rows={3}
              value={recordInput}
              onChange={(e) => setRecordInput(e.target.value)}
              placeholder={`${selectedLabel}에 무엇을 성취하셨나요? 생각, 성과, 회고를 적어 저장하세요.`}
              style={{
                fontSize: '0.85rem',
                padding: '10px',
                lineHeight: '1.5',
                width: '100%'
              }}
            />

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              {selectedRecord?.note && (
                <button
                  type="button"
                  onClick={handleDeleteRecord}
                  style={{
                    background: 'rgba(239, 68, 68, 0.15)',
                    border: '1px solid rgba(239, 68, 68, 0.3)',
                    color: '#EF4444',
                    padding: '6px 12px',
                    borderRadius: 'var(--radius-sm)',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px'
                  }}
                >
                  <Trash2 size={14} aria-hidden="true" /> 삭제
                </button>
              )}

              <button
                type="button"
                className="glass-button"
                onClick={handleSaveRecord}
                style={{
                  background: 'linear-gradient(135deg, #10B981, #059669)',
                  color: '#FFFFFF',
                  padding: '6px 14px',
                  fontSize: '0.8rem',
                  fontWeight: 800,
                  whiteSpace: 'nowrap'
                }}
              >
                <Save size={14} aria-hidden="true" /> {selectedLabel} 기록 저장
              </button>
            </div>
          </div>
        )}

      </section>

      {/* Goal Tree */}
      <section className="glass-card" aria-labelledby="goal-tree-title" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Target size={20} color="#6366F1" aria-hidden="true" />
            <div>
              <h3 id="goal-tree-title" style={{ fontSize: '1.05rem', fontWeight: 700 }}>{t.goalTreeTitle}</h3>
              <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                Year ➔ Month ➔ Day 트리 구조 액션 플랜 · 진행률은 일일 실행 항목 완료율로 자동 계산됩니다
              </p>
            </div>
          </div>

          <form onSubmit={handleAddYear} style={{ display: 'flex', gap: '6px', width: '100%' }}>
            <input
              type="text"
              className="glass-input"
              value={newYearGoal}
              onChange={(e) => setNewYearGoal(e.target.value)}
              placeholder={t.yearPlaceholder}
              aria-label="새 연간 목표"
              style={{ flex: 1, fontSize: '0.8rem', padding: '6px 10px' }}
            />
            <button type="submit" className="glass-button" style={{ padding: '6px 10px', fontSize: '0.8rem', whiteSpace: 'nowrap' }}>
              <Plus size={14} aria-hidden="true" /> 연간
            </button>
          </form>
        </div>

        {tree.length === 0 && (
          <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', textAlign: 'center', padding: '12px 0' }}>
            아직 목표가 없습니다. 위 입력창에 첫 연간 목표를 추가해보세요.
          </p>
        )}

        {/* Tree Container */}
        <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '4px', padding: 0 }}>
          {tree.map((year) => {
            const isYearExpanded = !!expandedYears[year.id];
            const yearPanelId = `year-panel-${year.id}`;
            return (
              <li
                key={year.id}
                style={{
                  background: 'rgba(255,255,255,0.02)',
                  border: '1px solid var(--border-color)',
                  borderRadius: 'var(--radius-md)',
                  overflow: 'hidden'
                }}
              >
                {/* Year Goal Row */}
                <div style={{
                  padding: '12px 14px',
                  background: 'rgba(99, 102, 241, 0.08)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px'
                }}>
                  <button
                    type="button"
                    onClick={() => toggleYear(year.id)}
                    aria-expanded={isYearExpanded}
                    aria-controls={yearPanelId}
                    style={{ ...rowToggleStyle, gap: '8px' }}
                  >
                    {isYearExpanded ? <ChevronDown size={16} color="#6366F1" aria-hidden="true" /> : <ChevronRight size={16} color="#6366F1" aria-hidden="true" />}
                    <span style={{
                      background: 'linear-gradient(135deg, #6366F1, #8B5CF6)',
                      padding: '2px 6px',
                      borderRadius: '6px',
                      fontSize: '0.68rem',
                      fontWeight: 700,
                      color: 'white',
                      whiteSpace: 'nowrap'
                    }}>
                      YEAR
                    </span>
                    <span style={{ fontSize: '0.92rem', fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{year.title}</span>
                  </button>
                  <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#8B5CF6' }} aria-label={`진행률 ${year.progress}%`}>{year.progress}%</span>
                  <button type="button" onClick={() => handleRemoveYear(year)} aria-label={`연간 목표 "${year.title}" 삭제`} title="삭제" style={iconButtonStyle}>
                    <Trash2 size={14} aria-hidden="true" />
                  </button>
                </div>

                {/* Sub-Months */}
                {isYearExpanded && (
                  <div id={yearPanelId} style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: '10px', borderTop: '1px solid var(--border-color)' }}>

                    <form onSubmit={(e) => handleAddMonth(e, year.id)} style={{ display: 'flex', gap: '6px', width: '100%' }}>
                      <input
                        type="text"
                        className="glass-input"
                        placeholder="월간 목표 추가..."
                        aria-label={`"${year.title}"에 월간 목표 추가`}
                        value={newMonthGoal[year.id] || ''}
                        onChange={(e) => setNewMonthGoal({ ...newMonthGoal, [year.id]: e.target.value })}
                        style={{ padding: '6px 10px', fontSize: '0.78rem', flex: 1 }}
                      />
                      <button type="submit" className="glass-button" style={{ padding: '6px 10px', fontSize: '0.78rem', whiteSpace: 'nowrap' }}>
                        + 월간
                      </button>
                    </form>

                    <ul style={{ listStyle: 'none', padding: 0, display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      {year.months.map((month) => {
                        const isMonthExpanded = !!expandedMonths[month.id];
                        const monthPanelId = `month-panel-${month.id}`;
                        return (
                          <li
                            key={month.id}
                            style={{
                              background: 'rgba(0,0,0,0.2)',
                              border: '1px solid rgba(255,255,255,0.05)',
                              borderRadius: 'var(--radius-sm)',
                              padding: '10px'
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <button
                                type="button"
                                onClick={() => toggleMonth(month.id)}
                                aria-expanded={isMonthExpanded}
                                aria-controls={monthPanelId}
                                style={{ ...rowToggleStyle, gap: '6px' }}
                              >
                                {isMonthExpanded ? <ChevronDown size={15} color="#F59E0B" aria-hidden="true" /> : <ChevronRight size={15} color="#F59E0B" aria-hidden="true" />}
                                <span style={{
                                  background: 'rgba(245, 158, 11, 0.2)',
                                  color: '#F59E0B',
                                  border: '1px solid rgba(245, 158, 11, 0.3)',
                                  padding: '1px 5px',
                                  borderRadius: '4px',
                                  fontSize: '0.65rem',
                                  fontWeight: 700,
                                  whiteSpace: 'nowrap'
                                }}>
                                  MONTH
                                </span>
                                <span style={{ fontSize: '0.85rem', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{month.title}</span>
                              </button>
                              <span style={{ fontSize: '0.75rem', color: '#F59E0B', fontWeight: 600, whiteSpace: 'nowrap' }} aria-label={`진행률 ${month.progress}%`}>{month.progress}%</span>
                              <button type="button" onClick={() => handleRemoveMonth(year.id, month)} aria-label={`월간 목표 "${month.title}" 삭제`} title="삭제" style={iconButtonStyle}>
                                <Trash2 size={13} aria-hidden="true" />
                              </button>
                            </div>

                            {/* Sub-Days */}
                            {isMonthExpanded && (
                              <div id={monthPanelId} style={{ marginTop: '10px', paddingLeft: '12px', display: 'flex', flexDirection: 'column', gap: '6px' }}>

                                <form onSubmit={(e) => handleAddTask(e, year.id, month.id)} style={{ display: 'flex', gap: '6px', width: '100%', marginBottom: '4px' }}>
                                  <input
                                    type="text"
                                    className="glass-input"
                                    placeholder="일일 실행 항목 추가..."
                                    aria-label={`"${month.title}"에 일일 실행 항목 추가`}
                                    value={newDayGoal[month.id] || ''}
                                    onChange={(e) => setNewDayGoal({ ...newDayGoal, [month.id]: e.target.value })}
                                    style={{ padding: '4px 8px', fontSize: '0.75rem', flex: 1 }}
                                  />
                                  <button type="submit" className="glass-button" style={{ padding: '4px 8px', fontSize: '0.75rem', whiteSpace: 'nowrap' }}>
                                    + 일일
                                  </button>
                                </form>

                                {month.days.length === 0 && (
                                  <p style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>실행 항목을 추가하면 진행률이 계산됩니다.</p>
                                )}

                                <ul style={{ listStyle: 'none', padding: 0, display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                  {month.days.map((day) => (
                                    <li
                                      key={day.id}
                                      style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '4px',
                                        padding: '4px 6px 4px 10px',
                                        background: day.completed ? 'rgba(16, 185, 129, 0.1)' : 'rgba(255,255,255,0.02)',
                                        borderRadius: '6px',
                                        border: day.completed ? '1px solid rgba(16, 185, 129, 0.3)' : '1px solid transparent'
                                      }}
                                    >
                                      <button
                                        type="button"
                                        role="checkbox"
                                        aria-checked={!!day.completed}
                                        onClick={() => handleToggleTask(year.id, month.id, day)}
                                        style={{ ...rowToggleStyle, gap: '8px', padding: '2px 0' }}
                                      >
                                        {day.completed
                                          ? <CheckSquare size={14} color="#10B981" aria-hidden="true" />
                                          : <Square size={14} color="var(--text-muted)" aria-hidden="true" />}
                                        <span style={{
                                          fontSize: '0.8rem',
                                          color: day.completed ? 'var(--text-muted)' : 'var(--text-primary)',
                                          textDecoration: day.completed ? 'line-through' : 'none'
                                        }}>
                                          {day.title}
                                        </span>
                                      </button>
                                      <button type="button" onClick={() => handleRemoveTask(year.id, month.id, day)} aria-label={`일일 실행 항목 "${day.title}" 삭제`} title="삭제" style={iconButtonStyle}>
                                        <Trash2 size={12} aria-hidden="true" />
                                      </button>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ul>

                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>

    </div>
  );
}
