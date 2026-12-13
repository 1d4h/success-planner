import React, { useState, useMemo } from 'react';
import { Flame, Target, ChevronDown, ChevronRight, ChevronLeft, CheckSquare, Square, Plus, Calendar, Trash2, CircleDot } from 'lucide-react';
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

/**
 * 🎯 목표·달력 탭 — 연속 달성 배너 · 목표 트리(년 → 월 → 일) · 월간 성취 달력
 *
 * 2026-12-10 큰글씨·간결 개편
 *  · 연간→월간→일일 설명 같은 긴 부연 문구를 한 줄로 줄이고, 목표 항목·달력 숫자·진행률을 키웠다.
 *  · 달력 날짜 칸 40px·글씨 16px, 목표 항목 15~17px, 카드 제목 19px.
 */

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
  padding: '6px',
  borderRadius: '8px',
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

// 단계 뱃지 — YEAR / MONTH / DAY 를 같은 모양, 단계별 색으로 보여 준다.
const LEVEL_STYLE = {
  YEAR: { background: 'linear-gradient(135deg, #4F46E5, #7C3AED)', color: '#FFFFFF', border: '1px solid transparent' },
  MONTH: { background: 'rgba(245, 158, 11, 0.2)', color: '#92400E', border: '1px solid rgba(180, 83, 9, 0.45)' },
  DAY: { background: 'rgba(16, 185, 129, 0.18)', color: '#065F46', border: '1px solid rgba(5, 150, 105, 0.45)' },
};

const LevelBadge = ({ level }) => (
  <span
    style={{
      ...LEVEL_STYLE[level],
      padding: '2px 7px',
      borderRadius: '6px',
      fontSize: '0.875rem',
      fontWeight: 800,
      letterSpacing: '0.02em',
      whiteSpace: 'nowrap',
      flexShrink: 0,
    }}
  >
    {level}
  </span>
);

// 하위 단계 묶음 — 왼쪽 세로 연결선으로 상위 목표와 이어져 있음을 보여 준다.
const Branch = ({ color, children }) => (
  <div
    style={{
      marginLeft: '10px',
      paddingLeft: '12px',
      borderLeft: `3px solid ${color}`,
      display: 'flex',
      flexDirection: 'column',
      gap: '10px',
      marginTop: '10px',
    }}
  >
    {children}
  </div>
);

// 목표가 없을 때도 년 → 월 → 일 구조가 어떻게 이어지는지 한눈에 보여 주는 예시 트리.
const EmptyTreeExample = () => {
  const rows = [
    { level: 'YEAR', text: '2027년, 매일 아침 7시에 일어나기', tint: 'rgba(99, 102, 241, 0.08)' },
    { level: 'MONTH', text: '1월, 아침 루틴 30분 만들기', tint: 'rgba(245, 158, 11, 0.08)' },
    { level: 'DAY', text: '일어나서 물 한 잔 · 스트레칭 10분', tint: 'rgba(16, 185, 129, 0.08)' },
  ];
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      {rows.map((row, i) => (
        <div key={row.level} style={{ marginLeft: i === 0 ? 0 : `${i * 12}px` }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '10px 12px',
              borderRadius: 'var(--radius-sm)',
              background: row.tint,
              border: '1px dashed var(--border-color)',
            }}
          >
            <LevelBadge level={row.level} />
            <span style={{ fontSize: '0.9375rem', color: 'var(--text-secondary)', lineHeight: 1.35 }}>{row.text}</span>
          </div>
        </div>
      ))}
      <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', margin: '2px 0 0', lineHeight: 1.45 }}>
        이렇게 이어져요. 연간 목표를 적으면 아래에 월간 → 일일 실행을 붙일 수 있어요.
      </p>
    </div>
  );
};

export default function GoalTracking({ goalsTree, setGoalsTree, streak, checkInHistory = [], todayKey, t }) {
  const today = todayKey || toLocalDateKey();
  // 접힘 상태만 기억한다 — 저장된 목표든 새로 만든 목표든 기본은 펼침이라 구조가 한눈에 보인다.
  const [collapsedYears, setCollapsedYears] = useState({});
  const [collapsedMonths, setCollapsedMonths] = useState({});

  const [newYearGoal, setNewYearGoal] = useState('');
  const [newMonthGoal, setNewMonthGoal] = useState({});
  const [newDayGoal, setNewDayGoal] = useState({});

  // 진행률은 저장된 값이 아니라 하위 실행 항목으로부터 계산한다.
  const tree = useMemo(() => recalcTree(goalsTree), [goalsTree]);

  // 달력에 표시 중인 연/월
  const [view, setView] = useState(() => {
    const d = parseDateKey(today);
    return { year: d.getFullYear(), monthIndex: d.getMonth() };
  });

  const [selectedKey, setSelectedKey] = useState(today);

  const historySet = useMemo(() => new Set(checkInHistory), [checkInHistory]);
  const { leadingBlanks, days: monthDays } = getMonthGrid(view.year, view.monthIndex);
  const monthStats = getMonthStats(checkInHistory, view.year, view.monthIndex, today);
  const longestStreak = computeLongestStreak(checkInHistory);

  const handleSelectDay = (key) => setSelectedKey(key);

  const handleShiftMonth = (delta) => {
    setView((prev) => shiftMonth(prev.year, prev.monthIndex, delta));
  };

  const handleGoToday = () => {
    const d = parseDateKey(today);
    setView({ year: d.getFullYear(), monthIndex: d.getMonth() });
    setSelectedKey(today);
  };

  const toggleYear = (id) => setCollapsedYears((prev) => ({ ...prev, [id]: !prev[id] }));
  const toggleMonth = (id) => setCollapsedMonths((prev) => ({ ...prev, [id]: !prev[id] }));

  const handleToggleTask = (yearId, monthId, day) => {
    if (!day.completed) confetti({ particleCount: 30, spread: 50, origin: { y: 0.6 } });
    setGoalsTree(toggleTask(tree, yearId, monthId, day.id));
  };

  const handleAddYear = (e) => {
    e.preventDefault();
    if (!newYearGoal.trim()) return;
    const id = `y_${Date.now()}`;
    setGoalsTree(addYear(tree, newYearGoal, id));
    setNewYearGoal('');
  };

  const handleAddMonth = (e, yearId) => {
    e.preventDefault();
    const text = newMonthGoal[yearId] || '';
    if (!text.trim()) return;
    const id = `m_${Date.now()}`;
    setGoalsTree(addMonth(tree, yearId, text, id));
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

  const selectedLabel = formatKoreanDate(selectedKey);
  const selectedDone = historySet.has(selectedKey);
  const selectedFuture = selectedKey > today;
  const selectedStatus = selectedDone ? '달성' : selectedFuture ? '예정' : '미달성';
  const selectedMessage = selectedDone
    ? '이 날은 출석체크로 달성 기록이 남아 있어요.'
    : selectedFuture
      ? '아직 오지 않은 날이에요.'
      : selectedKey === today
        ? '오늘 출석체크는 ☀️ 루틴 탭에서 할 수 있어요.'
        : '이 날은 출석 기록이 없어요.';

  const addInputStyle = { flex: 1, minWidth: 0, padding: '10px 12px', fontSize: '1rem' };
  const addButtonStyle = { padding: '10px 12px', fontSize: '0.9375rem', fontWeight: 800, whiteSpace: 'nowrap', minHeight: '46px' };

  return (
    <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>

      {/* Flame Streak Header — 출석체크 버튼은 루틴 탭 한 곳에만 둔다(중복 적립 방지) */}
      <section className="glass-card" aria-label="연속 달성 기록" style={{
        padding: '16px',
        background: 'linear-gradient(135deg, rgba(239, 68, 68, 0.14) 0%, rgba(245, 158, 11, 0.1) 100%)',
        borderColor: 'rgba(239, 68, 68, 0.28)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'stretch',
        gap: '8px'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1, minWidth: 0 }}>
          <div className="animate-fire" aria-hidden="true" style={{
            width: '48px',
            height: '48px',
            borderRadius: '14px',
            background: 'var(--grad-fire)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0
          }}>
            <Flame size={28} color="#FFFFFF" />
          </div>
          <div style={{ minWidth: 0 }}>
            <h2 style={{ fontSize: '1.5rem', fontWeight: 800, lineHeight: 1.25, color: '#B42318', letterSpacing: '-0.4px' }}>
              {streak}{t.streakUnitGap ?? ' '}{t.streakTitle}
            </h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9375rem', fontWeight: 600, marginTop: '2px', lineHeight: 1.4 }}>
              {streak === 0 && checkInHistory.length > 0
                ? '끊겼어요. 오늘 출석하면 다시 시작!'
                : '오늘도 이어가요!'}
              {longestStreak > 0 && ` · 최장 ${longestStreak}일`}
            </p>
          </div>
        </div>

        <p style={{ fontSize: '0.9375rem', color: 'var(--text-muted)', fontWeight: 700 }}>
          📌 출석체크는 ☀️ 루틴 탭에서 해요
        </p>
      </section>

      {/* Goal Tree — 년 → 월 → 일. 탭을 열면 전체 단계가 펼쳐진 채로 보인다. */}
      <section className="glass-card" aria-labelledby="goal-tree-title" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <Target size={22} color="#4F46E5" aria-hidden="true" />
          <div>
            <h3 id="goal-tree-title" style={{ fontSize: '1.1875rem', fontWeight: 800, lineHeight: 1.3 }}>{t.goalTreeTitle}</h3>
            <p style={{ fontSize: '0.9375rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
              {t.goalTreeSubtitle}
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
            style={addInputStyle}
          />
          <button type="submit" className="glass-button" style={addButtonStyle}>
            <Plus size={16} aria-hidden="true" /> 연간
          </button>
        </form>

        {tree.length === 0 && <EmptyTreeExample />}

        <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '12px', margin: 0, padding: 0 }}>
          {tree.map((year) => {
            const isYearExpanded = !collapsedYears[year.id];
            const yearPanelId = `year-panel-${year.id}`;
            return (
              <li
                key={year.id}
                style={{
                  background: '#FCFDFF',
                  border: '1px solid var(--border-color)',
                  borderRadius: 'var(--radius-md)',
                  overflow: 'hidden'
                }}
              >
                {/* Year Goal Row */}
                <div style={{
                  padding: '12px',
                  background: 'rgba(99, 102, 241, 0.08)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px'
                }}>
                  <button
                    type="button"
                    onClick={() => toggleYear(year.id)}
                    aria-expanded={isYearExpanded}
                    aria-controls={yearPanelId}
                    style={{ ...rowToggleStyle, gap: '8px' }}
                  >
                    {isYearExpanded ? <ChevronDown size={18} color="#4F46E5" aria-hidden="true" /> : <ChevronRight size={18} color="#4F46E5" aria-hidden="true" />}
                    <LevelBadge level="YEAR" />
                    <span style={{ fontSize: '1.0625rem', fontWeight: 800, lineHeight: 1.35, wordBreak: 'keep-all', overflowWrap: 'anywhere' }}>{year.title}</span>
                  </button>
                  <span style={{ fontSize: '0.9375rem', fontWeight: 800, color: 'var(--accent-violet-text)', whiteSpace: 'nowrap' }} aria-label={`진행률 ${year.progress}%`}>{year.progress}%</span>
                  <button type="button" onClick={() => handleRemoveYear(year)} aria-label={`연간 목표 "${year.title}" 삭제`} title="삭제" style={iconButtonStyle}>
                    <Trash2 size={16} aria-hidden="true" />
                  </button>
                </div>

                {/* Sub-Months */}
                {isYearExpanded && (
                  <div id={yearPanelId} style={{ padding: '10px 12px 14px 10px', borderTop: '1px solid var(--border-color)' }}>
                    <Branch color="rgba(99, 102, 241, 0.35)">
                      <form onSubmit={(e) => handleAddMonth(e, year.id)} style={{ display: 'flex', gap: '6px', width: '100%' }}>
                        <input
                          type="text"
                          className="glass-input"
                          placeholder="월간 목표 추가..."
                          aria-label={`"${year.title}"에 월간 목표 추가`}
                          value={newMonthGoal[year.id] || ''}
                          onChange={(e) => setNewMonthGoal({ ...newMonthGoal, [year.id]: e.target.value })}
                          style={{ ...addInputStyle, padding: '8px 10px', fontSize: '0.9375rem' }}
                        />
                        <button type="submit" className="glass-button" style={{ ...addButtonStyle, padding: '8px 10px', fontSize: '0.875rem', minHeight: '42px' }}>
                          + 월간
                        </button>
                      </form>

                      {year.months.length === 0 && (
                        <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', margin: 0 }}>
                          첫 월간 목표를 적어 보세요.
                        </p>
                      )}

                      <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        {year.months.map((month) => {
                          const isMonthExpanded = !collapsedMonths[month.id];
                          const monthPanelId = `month-panel-${month.id}`;
                          return (
                            <li
                              key={month.id}
                              style={{
                                background: 'var(--bg-subtle)',
                                border: '1px solid #E4EAF2',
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
                                  {isMonthExpanded ? <ChevronDown size={17} color="#B45309" aria-hidden="true" /> : <ChevronRight size={17} color="#B45309" aria-hidden="true" />}
                                  <LevelBadge level="MONTH" />
                                  <span style={{ fontSize: '1rem', fontWeight: 700, lineHeight: 1.35, wordBreak: 'keep-all', overflowWrap: 'anywhere' }}>{month.title}</span>
                                </button>
                                <span style={{ fontSize: '0.875rem', color: 'var(--accent-amber-text)', fontWeight: 800, whiteSpace: 'nowrap' }} aria-label={`진행률 ${month.progress}%`}>{month.progress}%</span>
                                <button type="button" onClick={() => handleRemoveMonth(year.id, month)} aria-label={`월간 목표 "${month.title}" 삭제`} title="삭제" style={iconButtonStyle}>
                                  <Trash2 size={15} aria-hidden="true" />
                                </button>
                              </div>

                              {/* Sub-Days */}
                              {isMonthExpanded && (
                                <div id={monthPanelId} style={{ marginTop: '8px' }}>
                                  <Branch color="rgba(245, 158, 11, 0.4)">
                                    <form onSubmit={(e) => handleAddTask(e, year.id, month.id)} style={{ display: 'flex', gap: '6px', width: '100%' }}>
                                      <input
                                        type="text"
                                        className="glass-input"
                                        placeholder="일일 실행 항목 추가..."
                                        aria-label={`"${month.title}"에 일일 실행 항목 추가`}
                                        value={newDayGoal[month.id] || ''}
                                        onChange={(e) => setNewDayGoal({ ...newDayGoal, [month.id]: e.target.value })}
                                        style={{ ...addInputStyle, padding: '8px 10px', fontSize: '0.9375rem' }}
                                      />
                                      <button type="submit" className="glass-button" style={{ ...addButtonStyle, padding: '8px 10px', fontSize: '0.875rem', minHeight: '42px' }}>
                                        + 일일
                                      </button>
                                    </form>

                                    {month.days.length === 0 && (
                                      <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', margin: 0 }}>실행 항목을 추가하면 진행률이 계산됩니다.</p>
                                    )}

                                    <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                      {month.days.map((day) => (
                                        <li
                                          key={day.id}
                                          style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '4px',
                                            padding: '6px',
                                            background: day.completed ? 'rgba(16, 185, 129, 0.08)' : 'var(--bg-subtle)',
                                            borderRadius: '8px',
                                            border: day.completed ? '1px solid rgba(16, 185, 129, 0.3)' : '1px solid transparent'
                                          }}
                                        >
                                          <CircleDot size={13} color="#059669" aria-hidden="true" style={{ flexShrink: 0 }} />
                                          <button
                                            type="button"
                                            role="checkbox"
                                            aria-checked={!!day.completed}
                                            onClick={() => handleToggleTask(year.id, month.id, day)}
                                            style={{ ...rowToggleStyle, gap: '8px', padding: '2px 0' }}
                                          >
                                            {day.completed
                                              ? <CheckSquare size={18} color="#059669" aria-hidden="true" />
                                              : <Square size={18} color="var(--text-muted)" aria-hidden="true" />}
                                            <span style={{
                                              fontSize: '0.9375rem',
                                              fontWeight: 600,
                                              lineHeight: 1.4,
                                              color: day.completed ? 'var(--text-muted)' : 'var(--text-primary)',
                                              textDecoration: day.completed ? 'line-through' : 'none'
                                            }}>
                                              {day.title}
                                            </span>
                                          </button>
                                          <button type="button" onClick={() => handleRemoveTask(year.id, month.id, day)} aria-label={`일일 실행 항목 "${day.title}" 삭제`} title="삭제" style={iconButtonStyle}>
                                            <Trash2 size={14} aria-hidden="true" />
                                          </button>
                                        </li>
                                      ))}
                                    </ul>
                                  </Branch>
                                </div>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    </Branch>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {/* Monthly Habit Success Calendar Grid — 목표 트리 아래 */}
      <section className="glass-card" aria-labelledby="habit-calendar-title" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <Calendar size={22} color="#059669" aria-hidden="true" />
          <div>
            <h3 id="habit-calendar-title" style={{ fontSize: '1.1875rem', fontWeight: 800, lineHeight: 1.3 }}>{t.monthlyCalendarTitle}</h3>
            <p style={{ fontSize: '0.9375rem', color: 'var(--text-secondary)', fontWeight: 600 }}>{t.calendarSubtitle || '초록색은 출석한 날'}</p>
          </div>
        </div>

        {/* Month navigation + stats */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <button type="button" className="glass-button" onClick={() => handleShiftMonth(-1)} aria-label="이전 달" style={{ padding: '8px 10px', minWidth: '44px', minHeight: '44px' }}>
              <ChevronLeft size={18} aria-hidden="true" />
            </button>
            <strong aria-live="polite" style={{ fontSize: '1.0625rem', minWidth: '106px', textAlign: 'center' }}>
              {view.year}년 {view.monthIndex + 1}월
            </strong>
            <button type="button" className="glass-button" onClick={() => handleShiftMonth(1)} aria-label="다음 달" style={{ padding: '8px 10px', minWidth: '44px', minHeight: '44px' }}>
              <ChevronRight size={18} aria-hidden="true" />
            </button>
            <button type="button" className="glass-button" onClick={handleGoToday} style={{ padding: '8px 12px', fontSize: '0.9375rem', fontWeight: 800, minHeight: '44px' }}>
              오늘
            </button>
          </div>
          <p style={{ fontSize: '0.9375rem', color: 'var(--accent-green-text)', background: 'rgba(16, 185, 129, 0.12)', padding: '6px 12px', borderRadius: '12px', fontWeight: 800, margin: 0 }}>
            이번 달 {monthStats.completedDays}/{monthStats.elapsedDays}일 ({monthStats.rate}%)
          </p>
        </div>

        {/* Calendar grid */}
        <div
          role="group"
          aria-label={`${view.year}년 ${view.monthIndex + 1}월 습관 달력`}
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(7, 1fr)',
            gap: '5px',
            padding: '10px 6px',
            background: '#FCFDFF',
            borderRadius: 'var(--radius-md)',
            border: '1px solid var(--border-color)'
          }}
        >
          {WEEKDAYS.map((w, i) => (
            <div key={w} aria-hidden="true" style={{ textAlign: 'center', fontSize: '0.875rem', fontWeight: 800, color: i === 0 ? '#B91C1C' : i === 6 ? '#1D4ED8' : 'var(--text-muted)' }}>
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
            const status = isCompleted ? '달성' : isFuture ? '예정' : '미달성';

            return (
              <button
                type="button"
                key={key}
                onClick={() => handleSelectDay(key)}
                aria-pressed={isSelected}
                aria-current={isToday ? 'date' : undefined}
                aria-label={`${formatKoreanDate(key)} ${status}`}
                title={`${formatKoreanDate(key)}: ${status}`}
                style={{
                  height: '44px',
                  borderRadius: '8px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 800,
                  fontSize: '1rem',
                  cursor: 'pointer',
                  background: isSelected
                    ? 'linear-gradient(135deg, #4F46E5, #7C3AED)'
                    : isCompleted
                      ? 'linear-gradient(135deg, #059669, #047857)'
                      : isToday
                        ? 'rgba(245, 158, 11, 0.22)'
                        : 'var(--bg-subtle)',
                  color: isSelected || isCompleted ? '#FFFFFF' : isToday ? '#92400E' : 'var(--text-secondary)',
                  opacity: isFuture && !isSelected ? 0.8 : 1,
                  border: isSelected
                    ? '2px solid #6D28D9'
                    : isToday
                      ? '2px solid #D97706'
                      : '1px solid transparent',
                  boxShadow: isSelected ? '0 4px 12px -4px rgba(79, 70, 229, 0.5)' : 'none',
                  transition: 'all 0.15s ease'
                }}
              >
                {dayNum}
              </button>
            );
          })}
        </div>

        {/* 선택한 날짜의 달성 현황 (일기 입력 없음) */}
        {selectedKey && (
          <div
            aria-live="polite"
            style={{
              background: '#FCFDFF',
              border: '1px solid rgba(16, 185, 129, 0.3)',
              borderRadius: 'var(--radius-md)',
              padding: '12px 14px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '8px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <h4 style={{ fontSize: '1.0625rem', fontWeight: 800, color: 'var(--text-primary)' }}>{selectedLabel} 달성 현황</h4>
              <span
                style={{
                  fontSize: '0.875rem',
                  fontWeight: 800,
                  padding: '3px 10px',
                  borderRadius: '10px',
                  background: selectedDone ? 'rgba(16, 185, 129, 0.14)' : selectedFuture ? 'var(--bg-subtle)' : 'rgba(148, 163, 184, 0.18)',
                  color: selectedDone ? 'var(--accent-green-text)' : 'var(--text-muted)'
                }}
              >
                {selectedStatus}
              </span>
            </div>
            <p style={{ fontSize: '0.9375rem', color: 'var(--text-secondary)', margin: 0, lineHeight: 1.4 }}>{selectedMessage}</p>
          </div>
        )}

      </section>

    </div>
  );
}
