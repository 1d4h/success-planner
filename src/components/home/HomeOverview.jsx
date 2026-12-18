import React from 'react';
import { RefreshCw, ChevronRight, ReceiptText, Gift, Trophy } from 'lucide-react';
import { IconCoin, IconMorning, IconCheckin, IconTouch, IconWeekly, CheckBadge } from './HomeIcons';

/**
 * 홈(루틴 탭) 상단 3단 — 「내 포인트」 · 「오늘 성공」 · 「오늘 할 일」
 *
 * 참고 화면(포인트 몬스터)의 뼈대를 그대로 따르되, 이진웅님이 세운 큰글씨·고대비 기준을 지킨다:
 *  · 바탕 연회색(#F6F7F9) + 순백 둥근 카드 + 민트 포인트
 *  · 제목 20px·포인트 숫자 40px·타일 이름 15px·안내 15px (본문 14px 미만 금지)
 *  · 문구는 짧게 — 한 카드에 한 문장만
 *
 * 「오늘 할 일」 타일은 1차(2탭)에 실제로 있는 기능만 보여 준다.
 * 만보기 타일은 2차(5탭) 빌드에서만 목록에 들어온다(그때는 만보기 탭으로 이동).
 */

const TASK_ICON = {
  morning: IconMorning,
  checkin: IconCheckin,
  touch: IconTouch,
  weekly: IconWeekly,
};

function TaskIcon({ id }) {
  const Icon = TASK_ICON[id];
  return Icon ? <Icon /> : null;
}

export default function HomeOverview({
  points = 0,
  tasks = [],
  doneCount = 0,
  syncing = false,
  onRefresh,
  onOpenHistory,
  onOpenBenefits,
  onTask,
  onGauge,
  firstSuccess = null,
}) {
  const total = tasks.length;
  const nextTask = tasks.find((task) => !task.done);
  const gaugeText = nextTask
    ? `다음 할 일 · ${nextTask.label}`
    : total > 0 ? '오늘 할 일을 모두 마쳤어요' : '오늘 할 일을 준비 중이에요';

  return (
    <>
      {/* ① 내 포인트 — 지금 보유 포인트를 가장 크게, 새로고침 + 2분할 버튼 */}
      <section className="pm-card pm-points" data-testid="home-points" aria-labelledby="home-points-title">
        <div className="pm-points-head">
          <div style={{ minWidth: 0 }}>
            <h2 id="home-points-title" className="pm-points-title">내 포인트</h2>
            <p className="pm-points-value">
              <span className="pm-coin" aria-hidden="true"><IconCoin /></span>
              <span className="pm-points-num">{Number(points || 0).toLocaleString()}</span>
              <span className="pm-points-unit">P</span>
            </p>
          </div>
          <button
            type="button"
            className="pm-refresh"
            onClick={onRefresh}
            disabled={syncing}
            aria-label={syncing ? '포인트 동기화 중' : '포인트 새로고침'}
            title="포인트 새로고침"
          >
            <RefreshCw size={20} className={syncing ? 'pm-spin' : undefined} aria-hidden="true" />
          </button>
        </div>

        <div className="pm-points-actions">
          <button type="button" onClick={onOpenHistory}>
            <ReceiptText size={19} aria-hidden="true" />
            포인트 내역
          </button>
          <span className="pm-points-divider" aria-hidden="true" />
          <button type="button" onClick={onOpenBenefits}>
            <Gift size={19} aria-hidden="true" />
            앱 내 혜택
          </button>
        </div>
      </section>

      {/* ② 오늘 성공 — 오늘 할 일 진행도(칸 막대) + 다음 할 일 안내 */}
      <button
        type="button"
        className="pm-card pm-gauge"
        onClick={onGauge}
        aria-label={`오늘 성공 ${doneCount}/${total}. ${gaugeText}`}
      >
        <span className="pm-gauge-emoji" aria-hidden="true"><Trophy size={26} /></span>
        <span className="pm-gauge-body">
          <span className="pm-gauge-row">
            <span className="pm-gauge-title">오늘 성공</span>
            <span className="pm-gauge-count"><b>{doneCount}</b>/{total}</span>
          </span>
          <span className="pm-gauge-bar" aria-hidden="true">
            {tasks.map((task) => (
              <span key={task.id} className={`pm-gauge-seg${task.done ? ' is-on' : ''}`} />
            ))}
          </span>
          <span className="pm-gauge-sub">{gaugeText}</span>
        </span>
        <ChevronRight size={22} className="pm-gauge-arrow" aria-hidden="true" />
      </button>

      {/* ②-1 오늘의 첫 성공 — 출석체크(+5P) 카드를 「오늘 성공」 칸 바로 아래에 둔다.
          375×812 첫 화면 안에서 0/4 → 1/4 첫 성공을 바로 누를 수 있게(2026-12-18 1-06 §4). */}
      {firstSuccess}

      {/* ③ 오늘 할 일 — 4열 그리드(2차는 만보기 포함 5개) */}
      <section aria-labelledby="home-tasks-title" className="pm-tasks-wrap">
        <h2 id="home-tasks-title" className="pm-section-title">오늘 할 일</h2>
        <div className={`pm-tasks${tasks.length === 5 ? ' is-five' : ''}`}>
          {tasks.map((task) => {
            const label = task.done
              ? `${task.label} 완료`
              : `${task.label}${task.sub ? ` · ${task.sub}` : ''}${task.badge ? ` · ${task.badge}개 남음` : ''}`;
            return (
              <button
                key={task.id}
                type="button"
                className={`pm-task${task.done ? ' is-done' : ''}`}
                onClick={() => onTask(task.id)}
                aria-label={label}
              >
                <span className="pm-task-icon">
                  <TaskIcon id={task.id} />
                  {task.done
                    ? <CheckBadge />
                    : task.badge > 0
                      ? <span className="pm-badge" aria-hidden="true">{task.badge}</span>
                      : null}
                </span>
                <span className="pm-task-label">{task.label}</span>
                <span className="pm-task-sub">{task.sub}</span>
              </button>
            );
          })}
        </div>
      </section>
    </>
  );
}
