import React from 'react';
import { Palette, BadgeCheck, Rocket, BookOpen, Lock } from 'lucide-react';
import BottomSheet from './BottomSheet';

/**
 * 앱 내 혜택 시트 — 「포인트를 어디에 쓰는지」만 짧게 알려 준다.
 *
 *  - 1차 출시: 사용처가 아직 열리지 않았으므로 혜택 목록을 미리 보여 주고
 *    「현금·기프티콘·쿠폰 교환 없음」을 분명히 적는다(AdMob 심사·정책).
 *  - 2차(5탭)에서 보상 탭이 열리면 「리워드 탭에서 쓰기」 버튼으로 이어 준다.
 */
const CATEGORY = {
  theme: { label: '테마', Icon: Palette },
  badge: { label: '뱃지', Icon: BadgeCheck },
  booster: { label: '목표 부스터', Icon: Rocket },
  tool: { label: '기록 도구', Icon: BookOpen },
};

export default function InAppBenefitsSheet({ open, onClose, benefits = [], onGoRewards, rewardsReady = false }) {
  return (
    <BottomSheet open={open} onClose={onClose} titleId="in-app-benefits-title" title="앱 내 혜택">
      <p className="pm-sheet-lead">
        포인트는 앱 안의 테마·뱃지에 쓰는 비금전 리워드예요. 현금·기프티콘·쿠폰으로는 바꿀 수 없어요.
      </p>

      <ul className="pm-benefit-list">
        {benefits.map((b) => {
          const meta = CATEGORY[b.category] || CATEGORY.theme;
          const { Icon } = meta;
          return (
            <li key={b.id} className="pm-benefit-row">
              <span className="pm-benefit-icon" style={{ background: b.imgBg }} aria-hidden="true">
                <Icon size={19} color="#FFFFFF" />
              </span>
              <span className="pm-benefit-text">
                <b>{b.name}</b>
                <span>{meta.label} · {b.cost.toLocaleString()}P</span>
              </span>
              {!rewardsReady && <Lock size={17} className="pm-benefit-lock" aria-hidden="true" />}
            </li>
          );
        })}
      </ul>

      {rewardsReady ? (
        <button type="button" className="pm-sheet-primary" onClick={onGoRewards}>리워드 탭에서 쓰기</button>
      ) : (
        <p className="pm-sheet-note">혜택은 2차 오픈에서 열려요. 지금 모은 포인트는 그대로 쌓입니다.</p>
      )}
    </BottomSheet>
  );
}
