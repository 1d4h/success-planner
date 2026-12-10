import React from 'react';

/**
 * 홈 화면용 3D 파스텔 아이콘 (직접 그린 SVG)
 *
 * 참고 화면(포인트 몬스터)처럼 「둥근 도형 + 위쪽 하이라이트 + 아래 그림자」로
 * 입체감을 주되, 이모지·외부 이미지를 쓰지 않는다(오프라인·APK에서도 동일하게 보이고,
 * AdMob·스토어 스크린샷에 외부 저작물이 섞이지 않는다).
 *
 *  - 색은 민트(#2DD4BF·#14B8A6·#0D9488)와 골드(#FBBF24·#F59E0B)만 쓴다.
 *  - viewBox 64×64, 실제 표시 크기는 CSS(.pm-task-icon svg)가 정한다.
 */

const shadow = <ellipse cx="32" cy="57" rx="16" ry="3.4" fill="#0F172A" opacity="0.08" />;

/** 🌅 미라클모닝 — 해 + 시계 */
export function IconMorning() {
  return (
    <svg viewBox="0 0 64 64" role="img" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="pm-ic-morning" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFD98E" />
          <stop offset="100%" stopColor="#F59E0B" />
        </linearGradient>
      </defs>
      {shadow}
      <g stroke="#FBBF24" strokeWidth="4" strokeLinecap="round">
        <path d="M32 4v7" />
        <path d="M12 20l5 4" />
        <path d="M52 20l-5 4" />
      </g>
      <circle cx="32" cy="34" r="20" fill="url(#pm-ic-morning)" />
      <circle cx="32" cy="34" r="14" fill="#FFFDF6" />
      <path d="M32 26v8.5l6 3" stroke="#B45309" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <circle cx="32" cy="34" r="2.2" fill="#B45309" />
      <ellipse cx="24" cy="23" rx="6.5" ry="3.6" fill="#FFFFFF" opacity="0.5" transform="rotate(-28 24 23)" />
    </svg>
  );
}

/** 📅 오늘의 출석체크 — 민트 달력 + 체크 */
export function IconCheckin() {
  return (
    <svg viewBox="0 0 64 64" role="img" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="pm-ic-checkin" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#5EEAD4" />
          <stop offset="100%" stopColor="#14B8A6" />
        </linearGradient>
      </defs>
      {shadow}
      <rect x="17" y="8" width="7" height="13" rx="3.5" fill="#CCFBF1" />
      <rect x="40" y="8" width="7" height="13" rx="3.5" fill="#CCFBF1" />
      <rect x="9" y="14" width="46" height="43" rx="11" fill="url(#pm-ic-checkin)" />
      <path d="M9 25h46v-3a8 8 0 0 0-8-8H17a8 8 0 0 0-8 8v3Z" fill="#0D9488" opacity="0.55" />
      <rect x="14" y="22" width="36" height="30" rx="7" fill="#FFFFFF" />
      <path d="M23 37.5l6.4 6.4L42 30.5" stroke="#14B8A6" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <ellipse cx="22" cy="18" rx="5" ry="2.4" fill="#FFFFFF" opacity="0.35" />
    </svg>
  );
}

/** ⭐ 오늘의 터치 — 민트 방울 + 금별 */
export function IconTouch() {
  return (
    <svg viewBox="0 0 64 64" role="img" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id="pm-ic-touch" cx="35%" cy="28%" r="80%">
          <stop offset="0%" stopColor="#A7F3D0" />
          <stop offset="60%" stopColor="#2DD4BF" />
          <stop offset="100%" stopColor="#0D9488" />
        </radialGradient>
        <linearGradient id="pm-ic-star" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFE9A8" />
          <stop offset="100%" stopColor="#F59E0B" />
        </linearGradient>
      </defs>
      {shadow}
      <circle cx="31" cy="31" r="21" fill="url(#pm-ic-touch)" />
      <circle cx="31" cy="31" r="21" fill="none" stroke="#FFFFFF" strokeWidth="1.6" opacity="0.45" />
      <path
        d="M31 16.5l4.3 8.9 9.7 1.4-7 6.9 1.6 9.8-8.6-4.6-8.6 4.6 1.6-9.8-7-6.9 9.7-1.4 4.3-8.9Z"
        fill="url(#pm-ic-star)"
        stroke="#D97706"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <ellipse cx="23" cy="21" rx="6" ry="3.4" fill="#FFFFFF" opacity="0.45" transform="rotate(-28 23 21)" />
    </svg>
  );
}

/** 🎁 주간 완주 — 민트 선물 상자 */
export function IconWeekly() {
  return (
    <svg viewBox="0 0 64 64" role="img" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="pm-ic-gift" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#5EEAD4" />
          <stop offset="100%" stopColor="#0D9488" />
        </linearGradient>
        <linearGradient id="pm-ic-ribbon" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FDE68A" />
          <stop offset="100%" stopColor="#F59E0B" />
        </linearGradient>
      </defs>
      {shadow}
      <rect x="10" y="28" width="44" height="28" rx="7" fill="url(#pm-ic-gift)" />
      <rect x="9" y="15" width="46" height="15" rx="6" fill="#5EEAD4" />
      <rect x="27" y="15" width="10" height="41" fill="url(#pm-ic-ribbon)" />
      <rect x="14" y="42" width="36" height="2.6" fill="#0F766E" opacity="0.25" />
      <path d="M32 15c-5-8-14-6-11 0h11Zm0 0c5-8 14-6 11 0H32Z" fill="url(#pm-ic-ribbon)" />
      <ellipse cx="20" cy="22" rx="6" ry="2.6" fill="#FFFFFF" opacity="0.4" />
    </svg>
  );
}

/** 🪙 포인트 동전 (내 포인트 카드) */
export function IconCoin() {
  return (
    <svg viewBox="0 0 40 40" role="img" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id="pm-ic-coin" cx="34%" cy="26%" r="82%">
          <stop offset="0%" stopColor="#FFEBA8" />
          <stop offset="58%" stopColor="#FBBF24" />
          <stop offset="100%" stopColor="#D97706" />
        </radialGradient>
      </defs>
      <ellipse cx="20" cy="22" rx="15" ry="14" fill="#B45309" opacity="0.22" />
      <circle cx="20" cy="19.5" r="15" fill="url(#pm-ic-coin)" />
      <circle cx="20" cy="19.5" r="11" fill="none" stroke="#B45309" strokeWidth="1.6" opacity="0.4" />
      <ellipse cx="14" cy="12" rx="4.6" ry="2.6" fill="#FFFFFF" opacity="0.55" transform="rotate(-30 14 12)" />
      <text x="20" y="25.6" textAnchor="middle" fontSize="15" fontWeight="900" fill="#92400E" fontFamily="Pretendard, system-ui, sans-serif">P</text>
    </svg>
  );
}

/** 초록 체크 배지 (완료 표시) */
export function CheckBadge() {
  return (
    <span className="pm-check" aria-hidden="true">
      <svg viewBox="0 0 20 20" focusable="false">
        <path d="M5 10.4l3.4 3.4L15 6.8" fill="none" stroke="#FFFFFF" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}
