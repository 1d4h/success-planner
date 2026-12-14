import React, { useState, useMemo } from 'react';
import { Flame, Target, ChevronLeft, ChevronRight, CheckSquare, Square, Plus, Calendar, Trash2 } from 'lucide-react';
import confetti from 'canvas-confetti';
import {
  toLocalDateKey,
  parseDateKey,
  getMonthGrid,
  getMonthStats,
  computeLongestStreak,
  shiftMonth,
} from '../lib/habitHistory';
import {
  recalcTree,
  toggleTaskOnDate,
  addYear,
  addMonth,
  addTask,
  removeYear,
  removeMonth,
  removeTask,
  ensureYearNode,
  ensurePeriodContext,
  collectDayItems,
  isDoneOn,
  monthNodePeriod,
  yearNodePeriod,
} from '../lib/goalTree';

/**
 * 🎯 목표·달력 탭 — 연간 · 월간 · 일간 세 칸 + 습관 달력
 *
 * 2026-12-14 「연간 / 월간 / 일간」 칸 개편 (이유영 님 직접 테스트 피드백)
 *  · 접었다 펴는 트리 대신, 세 칸을 위에서 아래로 펼쳐 둔다.
 *    연간(올해 목표) → 월간(월간 목표) → 일간(오늘 할 일) 순서 — 올해 목표가 맨 위에 늘 보여
 *    동기부여가 되고, 매일 체크하는 일간 칸은 습관 달력 바로 위에 온다(2026-12-14 2차 순서 변경).
 *  · 저장 구조는 예전 그대로다 — 연도 → 월 → 실행 항목 트리를 읽고 쓴다(`src/lib/goalTree.js`).
 *    그래서 예전에 저장된 목표와 기기 간 동기화 사본이 그대로 살아 있다.
 *  · 실행 항목 체크는 날짜별(`doneDates`)로 남긴다 — 어제 체크한 항목이 오늘도 체크된 채로 남지 않는다.
 *    예전 데이터(`completed` 하나뿐)는 그 날 체크된 것으로 읽고, `completed` 도 계속 함께 갱신한다.
 *  · 큰 글씨 기준(15~19px)·터치 44px·가로 넘침 0px 은 2026-12-10 개편 값을 유지한다.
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
  padding: '8px',
  borderRadius: '8px',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  flexShrink: 0,
  minWidth: '44px',
  minHeight: '44px',
};

// 단계 뱃지 — YEAR / MONTH / DAY 를 같은 모양, 단계별 색으로 보여 준다.
const LEVEL_STYLE = {
  YEAR: { background: 'linear-gradient(135deg, #4F46E5, #7C3AED)', color: '#FFFFFF', border: '1px solid transparent' },
  MONTH: { background: 'rgba(245, 158, 11, 0.2)', color: '#92400E', border: '1px solid rgba(180, 83, 9, 0.45)' },
  DAY: { background: 'rgba(16, 185, 129, 0.18)', color: '#065F46', border: '1px solid rgba(5, 150, 105, 0.45)' },
};

const LevelBadge = ({ level, label }) => (
  <span
    style={{
      ...LEVEL_STYLE[level],
      padding: '3px 9px',
      borderRadius: '7px',
      fontSize: '0.875rem',
      fontWeight: 800,
      letterSpacing: '0.02em',
      whiteSpace: 'nowrap',
      flexShrink: 0,
    }}
  >
    {label || level}
  </span>
);

const sectionTitleStyle = { fontSize: '1.1875rem', fontWeight: 800, lineHeight: 1.3 };
const sectionHintStyle = { fontSize: '0.9375rem', color: 'var(--text-secondary)', fontWeight: 600, lineHeight: 1.4 };
const addInputStyle = { flex: 1, minWidth: 0, padding: '12px', fontSize: '1rem', minHeight: '48px' };
const addButtonStyle = {
  padding: '0 14px',
  fontSize: '1rem',
  fontWeight: 800,
  whiteSpace: 'nowrap',
  minHeight: '48px',
  display: 'inline-flex',
  alignItems: 'center',
  gap: '4px',
  flexShrink: 0,
};

// 목표가 하나도 없을 때 — 세 칸에 무엇을 적는지 한 번에 보여 준다.
const EmptyGuide = ({ t }) => (
  <div
    style={{
      background: 'var(--bg-subtle)',
      border: '1px dashed var(--border-color)',
      borderRadius: 'var(--radius-md)',
      padding: '14px',
      display: 'flex',
      flexDirection: 'column',
      gap: '10px',
    }}
  >
    <p style={{ margin: 0, fontSize: '1rem', fontWeight: 800, color: 'var(--text-primary)' }}>{t.emptyGoalsTitle}</p>
    {[
      { level: 'YEAR', title: t.emptyGoalsYear, now: '올해' },
      { level: 'MONTH', title: t.emptyGoalsMonth, now: '월' },
      { level: 'DAY', title: t.emptyGoalsDay, now: '오늘' },
    ].map((row) => (
      <div key={row.level} style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
        <LevelBadge level={row.level} label={row.level} />
        <span style={{ fontSize: '0.9375rem', color: 'var(--text-secondary)', lineHeight: 1.4, wordBreak: 'keep-all' }}>
          {row.title}
        </span>
      </div>
    ))}
    <p style={{ margin: 0, fontSize: '0.9375rem', color: 'var(--text-muted)', lineHeight: 1.45 }}>
      {t.emptyGoalsHint}
    </p>
  </div>
);

export default function GoalTracking({ goalsTree, setGoalsTree, streak, checkInHistory = [], todayKey, t }) {
  const today = todayKey || toLocalDateKey();
  const todayDate = parseDateKey(today);
  const todayYear = todayDate.getFullYear();
  const todayMonth = todayDate.getMonth() + 1;

  // 입력 중인 문장 — 칸(연간·월간·일간)마다 하나씩.
  const [newYearGoal, setNewYearGoal] = useState('');
  const [newMonthGoal, setNewMonthGoal] = useState('');
  const [newDayGoal, setNewDayGoal] = useState('');

  // 진행률은 저장된 값이 아니라 하위 실행 항목으로부터 계산한다.
  const tree = useMemo(() => recalcTree(goalsTree), [goalsTree]);

  // 일간 칸에 모을 실행 항목 + 월간 칸에 모을 월 목표
  const dayRows = useMemo(() => collectDayItems(tree), [tree]);
  const monthRows = useMemo(
    () =>
      tree.flatMap((year) =>
        (year.months || []).map((month) => ({
          month,
          yearId: year.id,
          yearPeriod: yearNodePeriod(year),
          monthPeriod: monthNodePeriod(month),
        }))
      ),
    [tree]
  );

  const doneToday = dayRows.filter((row) => isDoneOn(row.day, today)).length;

  // 한눈 요약 — 올해 · 이번 달 · 오늘
  const yearRate = tree.length ? Math.round(tree.reduce((sum, y) => sum + y.progress, 0) / tree.length) : 0;
  const thisMonthRows = monthRows.filter((row) => row.monthPeriod === todayMonth && (row.month.days || []).length > 0);
  const monthRate = thisMonthRows.length
    ? Math.round(thisMonthRows.reduce((sum, row) => sum + row.month.progress, 0) / thisMonthRows.length)
    : 0;

  // 일간 칸 그룹 — 실행 항목이 붙은 월별로 묶어 어느 목표의 항목인지 보이게 한다.
  const dayGroups = useMemo(() => {
    const groups = [];
    dayRows.forEach((row) => {
      const last = groups[groups.length - 1];
      if (last && last.monthId === row.monthId) last.rows.push(row);
      else groups.push({ monthId: row.monthId, monthTitle: row.monthTitle, yearTitle: row.yearTitle, rows: [row] });
    });
    return groups;
  }, [dayRows]);

  // 달력에 표시 중인 연/월
  const [view, setView] = useState(() => ({ year: todayYear, monthIndex: todayMonth - 1 }));
  const [selectedKey, setSelectedKey] = useState(today);

  const historySet = useMemo(() => new Set(checkInHistory), [checkInHistory]);
  const { leadingBlanks, days: monthDays } = getMonthGrid(view.year, view.monthIndex);
  const monthStats = getMonthStats(checkInHistory, view.year, view.monthIndex, today);
  const longestStreak = computeLongestStreak(checkInHistory);

  const handleSelectDay = (key) => setSelectedKey(key);
  const handleShiftMonth = (delta) => setView((prev) => shiftMonth(prev.year, prev.monthIndex, delta));
  const handleGoToday = () => {
    setView({ year: todayYear, monthIndex: todayMonth - 1 });
    setSelectedKey(today);
  };

  /** 오늘 할 일 체크 — 그 날짜에만 체크가 남는다. */
  const handleToggleDay = (row) => {
    if (!isDoneOn(row.day, today)) confetti({ particleCount: 30, spread: 50, origin: { y: 0.6 } });
    setGoalsTree(toggleTaskOnDate(tree, row.yearId, row.monthId, row.day.id, today));
  };

  const handleAddYear = (e) => {
    e.preventDefault();
    if (!newYearGoal.trim()) return;
    setGoalsTree(addYear(tree, newYearGoal, `y_${Date.now()}`, todayYear));
    setNewYearGoal('');
  };

  const handleAddMonth = (e) => {
    e.preventDefault();
    if (!newMonthGoal.trim()) return;
    // 연간 칸에 올해 목표가 없으면 「2026년 목표」를 만들어 그 아래에 붙인다.
    const { tree: next, yearId } = ensureYearNode(tree, todayYear);
    setGoalsTree(addMonth(next, yearId, newMonthGoal, `m_${Date.now()}`, todayMonth));
    setNewMonthGoal('');
  };

  const handleAddDay = (e) => {
    e.preventDefault();
    if (!newDayGoal.trim()) return;
    // 오늘의 월 목표가 없으면 「12월 목표」를 만들어 그 아래에 붙인다.
    const { tree: next, yearId, monthId } = ensurePeriodContext(tree, todayYear, todayMonth);
    setGoalsTree(addTask(next, yearId, monthId, newDayGoal));
    setNewDayGoal('');
  };

  const handleRemoveYear = (year) => {
    if (!window.confirm(`올해 목표 "${year.title}"와 그 아래 월간·일간 항목을 모두 삭제할까요?`)) return;
    setGoalsTree(removeYear(tree, year.id));
  };

  const handleRemoveMonth = (yearId, month) => {
    if (!window.confirm(`월간 목표 "${month.title}"와 그 아래 일간 항목을 모두 삭제할까요?`)) return;
    setGoalsTree(removeMonth(tree, yearId, month.id));
  };

  const handleRemoveDay = (row) => setGoalsTree(removeTask(tree, row.yearId, row.monthId, row.day.id));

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

  const levelLabel = { YEAR: t.levelYear, MONTH: t.levelMonth, DAY: t.levelDay };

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

      {/* 목표 관리 — 한눈 요약 */}
      <section className="glass-card" aria-labelledby="goal-plan-title" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
          <Target size={22} color="#4F46E5" aria-hidden="true" />
          <div style={{ minWidth: 0 }}>
            <h2 id="goal-plan-title" style={{ ...sectionTitleStyle, fontSize: '1.25rem' }}>{t.goalPlanTitle}</h2>
            <p style={{ ...sectionHintStyle, fontWeight: 700 }}>{t.goalPlanSubtitle}</p>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '8px' }}>
          {[
            { key: 'YEAR', label: t.levelYear, value: `${yearRate}%`, color: '#4F46E5', tint: 'rgba(99, 102, 241, 0.1)' },
            { key: 'MONTH', label: t.levelMonth, value: `${monthRate}%`, color: '#B45309', tint: 'rgba(245, 158, 11, 0.12)' },
            { key: 'DAY', label: t.levelDay, value: `${doneToday}/${dayRows.length}`, color: '#047857', tint: 'rgba(16, 185, 129, 0.12)' },
          ].map((cell) => (
            <div key={cell.key} style={{ background: cell.tint, borderRadius: '12px', padding: '10px 8px', textAlign: 'center', minWidth: 0 }}>
              <p style={{ margin: 0, fontSize: '0.875rem', fontWeight: 800, color: cell.color }}>{cell.label}</p>
              <p style={{ margin: '2px 0 0', fontSize: '1.125rem', fontWeight: 900, color: cell.color, whiteSpace: 'nowrap' }}>{cell.value}</p>
            </div>
          ))}
        </div>

        {tree.length === 0 && <EmptyGuide t={t} />}
      </section>

      {/* ① 연간 — 올해 목표 */}
      <section className="glass-card" aria-labelledby="goal-year-title" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
            <LevelBadge level="YEAR" label={levelLabel.YEAR} />
            <h3 id="goal-year-title" style={{ ...sectionTitleStyle, flex: 1, minWidth: 0 }}>{t.sectionYearTitle}</h3>
          </div>
          <p style={{ ...sectionHintStyle, marginTop: '4px' }}>{todayYear}년 · {t.sectionYearHint}</p>
        </div>

        {tree.length === 0 ? (
          <p style={{ margin: 0, fontSize: '1rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>{t.yearEmptyHint}</p>
        ) : (
          <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {tree.map((year) => {
              const period = yearNodePeriod(year);
              return (
                <li
                  key={year.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '10px 4px 10px 12px',
                    background: period === todayYear ? 'rgba(99, 102, 241, 0.08)' : 'var(--bg-subtle)',
                    border: period === todayYear ? '1px solid rgba(99, 102, 241, 0.35)' : '1px solid transparent',
                    borderRadius: 'var(--radius-sm)',
                  }}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ margin: 0, fontSize: '0.875rem', fontWeight: 700, color: 'var(--text-muted)' }}>
                      {period ? `${period}년` : t.periodUnset}
                    </p>
                    <p style={{ margin: '2px 0 0', fontSize: '1rem', fontWeight: 700, lineHeight: 1.4, wordBreak: 'keep-all', overflowWrap: 'anywhere' }}>
                      {year.title}
                    </p>
                    <p style={{ margin: '2px 0 0', fontSize: '0.875rem', color: 'var(--text-muted)' }}>
                      {t.monthItemCount.replace('{n}', String((year.months || []).length))}
                    </p>
                  </div>
                  <span aria-label={`진행률 ${year.progress}%`} style={{ fontSize: '0.9375rem', fontWeight: 900, color: '#4F46E5', whiteSpace: 'nowrap' }}>
                    {year.progress}%
                  </span>
                  <button
                    type="button"
                    onClick={() => handleRemoveYear(year)}
                    aria-label={`연간 목표 "${year.title}" 삭제`}
                    title="삭제"
                    style={iconButtonStyle}
                  >
                    <Trash2 size={16} aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        <form onSubmit={handleAddYear} style={{ display: 'flex', gap: '6px', width: '100%' }}>
          <input
            type="text"
            className="glass-input"
            value={newYearGoal}
            onChange={(e) => setNewYearGoal(e.target.value)}
            placeholder={t.yearPlaceholder}
            aria-label={t.newYearGoalLabel}
            style={addInputStyle}
          />
          <button type="submit" className="glass-button" style={addButtonStyle}>
            <Plus size={18} aria-hidden="true" /> {t.addGoal}
          </button>
        </form>
      </section>

      {/* ② 월간 — 월간 목표 */}
      <section className="glass-card" aria-labelledby="goal-month-title" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
            <LevelBadge level="MONTH" label={levelLabel.MONTH} />
            <h3 id="goal-month-title" style={{ ...sectionTitleStyle, flex: 1, minWidth: 0 }}>{t.sectionMonthTitle}</h3>
          </div>
          <p style={{ ...sectionHintStyle, marginTop: '4px' }}>{todayMonth}월 · {t.sectionMonthHint}</p>
        </div>

        {monthRows.length === 0 ? (
          <p style={{ margin: 0, fontSize: '1rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>{t.monthEmptyHint}</p>
        ) : (
          <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {monthRows.map((row) => {
              const days = row.month.days || [];
              const period = row.monthPeriod ? `${row.monthPeriod}월` : t.periodUnset;
              const yearLabel = row.yearPeriod ? `${row.yearPeriod}년` : '';
              return (
                <li
                  key={row.month.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '10px 4px 10px 12px',
                    background: row.monthPeriod === todayMonth ? 'rgba(245, 158, 11, 0.1)' : 'var(--bg-subtle)',
                    border: row.monthPeriod === todayMonth ? '1px solid rgba(245, 158, 11, 0.4)' : '1px solid transparent',
                    borderRadius: 'var(--radius-sm)',
                  }}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ margin: 0, fontSize: '0.875rem', fontWeight: 700, color: 'var(--text-muted)' }}>
                      {yearLabel ? `${yearLabel} · ` : ''}{period}
                    </p>
                    <p style={{ margin: '2px 0 0', fontSize: '1rem', fontWeight: 700, lineHeight: 1.4, wordBreak: 'keep-all', overflowWrap: 'anywhere' }}>
                      {row.month.title}
                    </p>
                    <p style={{ margin: '2px 0 0', fontSize: '0.875rem', color: 'var(--text-muted)' }}>
                      {t.dayItemCount.replace('{n}', String(days.length))}
                    </p>
                  </div>
                  <span aria-label={`진행률 ${row.month.progress}%`} style={{ fontSize: '0.9375rem', fontWeight: 900, color: '#92400E', whiteSpace: 'nowrap' }}>
                    {row.month.progress}%
                  </span>
                  <button
                    type="button"
                    onClick={() => handleRemoveMonth(row.yearId, row.month)}
                    aria-label={`월간 목표 "${row.month.title}" 삭제`}
                    title="삭제"
                    style={iconButtonStyle}
                  >
                    <Trash2 size={16} aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        <form onSubmit={handleAddMonth} style={{ display: 'flex', gap: '6px', width: '100%' }}>
          <input
            type="text"
            className="glass-input"
            value={newMonthGoal}
            onChange={(e) => setNewMonthGoal(e.target.value)}
            placeholder={t.monthPlaceholder}
            aria-label={t.newMonthGoalLabel}
            style={addInputStyle}
          />
          <button type="submit" className="glass-button" style={addButtonStyle}>
            <Plus size={18} aria-hidden="true" /> {t.addGoal}
          </button>
        </form>
      </section>

      {/* ③ 일간 — 오늘 할 일 */}
      <section className="glass-card" aria-labelledby="goal-day-title" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
            <LevelBadge level="DAY" label={levelLabel.DAY} />
            <h3 id="goal-day-title" style={{ ...sectionTitleStyle, flex: 1, minWidth: 0 }}>{t.sectionDayTitle}</h3>
            <span
              aria-label={`오늘 ${doneToday}개 / 전체 ${dayRows.length}개 완료`}
              style={{ fontSize: '1rem', fontWeight: 900, color: '#065F46', background: 'rgba(16, 185, 129, 0.14)', padding: '6px 12px', borderRadius: '12px', whiteSpace: 'nowrap', flexShrink: 0 }}
            >
              {doneToday}/{dayRows.length}
            </span>
          </div>
          <p style={{ ...sectionHintStyle, marginTop: '4px' }}>{formatKoreanDate(today)} · {t.sectionDayHint}</p>
        </div>

        {dayRows.length === 0 ? (
          <p style={{ margin: 0, fontSize: '1rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            {t.dayEmptyHint}
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {dayGroups.map((group) => (
              <div key={group.monthId} style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {dayGroups.length > 1 && (
                  <p style={{ margin: 0, fontSize: '0.875rem', fontWeight: 700, color: 'var(--text-muted)', wordBreak: 'keep-all' }}>
                    {group.monthTitle}
                  </p>
                )}
                <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {group.rows.map((row) => {
                    const done = isDoneOn(row.day, today);
                    return (
                      <li
                        key={`${row.monthId}-${row.day.id}`}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '4px',
                          background: done ? 'rgba(16, 185, 129, 0.08)' : 'var(--bg-subtle)',
                          borderRadius: '10px',
                          border: done ? '1px solid rgba(16, 185, 129, 0.3)' : '1px solid transparent',
                        }}
                      >
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={done}
                          aria-label={`${row.day.title} ${done ? '완료' : '미완료'}`}
                          onClick={() => handleToggleDay(row)}
                          style={{
                            flex: 1,
                            minWidth: 0,
                            minHeight: '48px',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '10px',
                            padding: '10px 8px 10px 12px',
                            background: 'none',
                            border: 'none',
                            textAlign: 'left',
                            cursor: 'pointer',
                            color: 'inherit',
                            font: 'inherit',
                          }}
                        >
                          {done
                            ? <CheckSquare size={22} color="#059669" aria-hidden="true" style={{ flexShrink: 0 }} />
                            : <Square size={22} color="var(--text-muted)" aria-hidden="true" style={{ flexShrink: 0 }} />}
                          <span style={{
                            fontSize: '1rem',
                            fontWeight: 600,
                            lineHeight: 1.4,
                            color: done ? 'var(--text-muted)' : 'var(--text-primary)',
                            textDecoration: done ? 'line-through' : 'none',
                            wordBreak: 'keep-all',
                            overflowWrap: 'anywhere',
                          }}>
                            {row.day.title}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveDay(row)}
                          aria-label={`일간 할 일 "${row.day.title}" 삭제`}
                          title="삭제"
                          style={iconButtonStyle}
                        >
                          <Trash2 size={16} aria-hidden="true" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        )}

        <form onSubmit={handleAddDay} style={{ display: 'flex', gap: '6px', width: '100%' }}>
          <input
            type="text"
            className="glass-input"
            value={newDayGoal}
            onChange={(e) => setNewDayGoal(e.target.value)}
            placeholder={t.dayPlaceholder}
            aria-label={t.newDayGoalLabel}
            style={addInputStyle}
          />
          <button type="submit" className="glass-button" style={addButtonStyle}>
            <Plus size={18} aria-hidden="true" /> {t.addGoal}
          </button>
        </form>
      </section>

      {/* Monthly Habit Success Calendar Grid — 세 칸 아래 */}
      <section className="glass-card" aria-labelledby="habit-calendar-title" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <Calendar size={22} color="#059669" aria-hidden="true" />
          <div>
            <h3 id="habit-calendar-title" style={sectionTitleStyle}>{t.monthlyCalendarTitle}</h3>
            <p style={sectionHintStyle}>{t.calendarSubtitle || '초록색은 출석한 날'}</p>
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
