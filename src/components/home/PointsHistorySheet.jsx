import React from 'react';
import { Sun, CheckCircle2, Star, CalendarDays, Coins } from 'lucide-react';
import BottomSheet from './BottomSheet';

/**
 * 포인트 내역 시트 — 오늘 적립한 기록만 짧게 보여 준다.
 *  · 미라클모닝 인증 / 오늘의 출석체크 / 오늘의 터치(광고) / 주간 완주 보너스
 *  · 포인트는 앱 안에서만 쓰는 비금전 리워드라는 한 줄과 정책 링크를 함께 둔다.
 *  (현금·기프티콘 교환 기능은 만들지 않는다 — AdMob 1차 정책)
 */
const ICONS = {
  morning: { Icon: Sun, tint: '#B45309', bg: 'rgba(245, 158, 11, 0.14)' },
  checkin: { Icon: CheckCircle2, tint: '#0F766E', bg: 'rgba(20, 184, 166, 0.14)' },
  touch: { Icon: Star, tint: '#B45309', bg: 'rgba(251, 191, 36, 0.18)' },
  weekly: { Icon: CalendarDays, tint: '#0F766E', bg: 'rgba(45, 212, 191, 0.16)' },
};

export default function PointsHistorySheet({ open, onClose, items = [], todayTotal = 0, points = 0 }) {
  return (
    <BottomSheet open={open} onClose={onClose} titleId="points-history-title" title="포인트 내역">
      {items.length === 0 ? (
        <p className="pm-sheet-empty">오늘 적립한 내역이 아직 없어요.<br />미라클모닝 인증이나 출석체크로 첫 포인트를 받아 보세요.</p>
      ) : (
        <>
          <ul className="pm-hist-list">
            {items.map((item) => {
              const meta = ICONS[item.kind] || ICONS.checkin;
              const { Icon } = meta;
              return (
                <li key={item.id} className="pm-hist-row">
                  <span className="pm-hist-icon" style={{ background: meta.bg }} aria-hidden="true">
                    <Icon size={19} color={meta.tint} />
                  </span>
                  <span className="pm-hist-text">
                    <b>{item.title}</b>
                    {item.time && <span>{item.time}</span>}
                  </span>
                  {item.points > 0 && <span className="pm-hist-points">+{item.points}P</span>}
                </li>
              );
            })}
          </ul>
          <div className="pm-hist-total">
            <span>오늘 적립</span>
            <b>+{todayTotal.toLocaleString()}P</b>
          </div>
        </>
      )}

      <div className="pm-balance">
        <span className="pm-balance-label"><Coins size={18} aria-hidden="true" /> 보유 포인트</span>
        <b>{Number(points || 0).toLocaleString()} P</b>
      </div>

      <p className="pm-sheet-note">
        포인트는 앱 안에서만 쓰는 비금전 리워드예요. 현금이나 기프티콘으로는 바꿀 수 없어요.
        {' '}
        <a href="/reward-policy.html">광고·포인트 정책</a>
      </p>
    </BottomSheet>
  );
}
