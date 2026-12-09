import React from 'react';
import { Award, BadgeCheck, Palette, Rocket, NotebookPen, ShieldCheck, Sparkles } from 'lucide-react';

/**
 * 2차 오픈 리워드 탭.
 *
 * 포인트는 앱 안에서만 쓰는 비금전 리워드다(2026-12-09 확정).
 * - 현금·상품권·기프트카드·기프티콘(모바일 쿠폰) 등 금전적 항목으로 교환하는 기능은 제공하지 않는다.
 *   AdMob 보상형 광고 정책이 직접 금전 항목 보상을 금지하고, 현금성 포인트는 선불전자지급수단 규제 대상이 된다.
 * - 따라서 이 화면에는 기프티콘 상점·쿠폰 발송 UI가 없고, 앱 내 혜택(테마·뱃지·목표 부스터·기록 도구)만 안내한다.
 *   포인트 사용처가 실제로 열리는 시점은 아래 카드의 '2차 오픈' 표기로 알린다.
 */
const BENEFIT_ICONS = {
  theme: Palette,
  badge: BadgeCheck,
  booster: Rocket,
  tool: NotebookPen,
};

const CATEGORY_LABELS = {
  theme: '테마',
  badge: '뱃지',
  booster: '부스터',
  tool: '기록 도구',
};

export default function RewardStore({ userPoints, benefits, missions, t }) {
  return (
    <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>

      {/* 혜택 헤더 */}
      <div className="glass-card" style={{
        padding: '16px 18px',
        background: 'linear-gradient(135deg, rgba(236, 72, 153, 0.15) 0%, rgba(139, 92, 246, 0.1) 100%)',
        borderColor: 'rgba(219, 39, 119, 0.25)',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '12px'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1 }}>
          <div style={{
            width: '44px',
            height: '44px',
            borderRadius: '14px',
            background: 'linear-gradient(135deg, #EC4899, #8B5CF6)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
            boxShadow: '0 4px 12px rgba(236, 72, 153, 0.4)'
          }}>
            <Sparkles size={24} color="#FFFFFF" />
          </div>
          <div>
            <h2 style={{ fontSize: '1.2rem', fontWeight: 800, whiteSpace: 'nowrap', background: 'linear-gradient(90deg, #BE185D, #6D28D9)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
              🎁 포인트 혜택
            </h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem', marginTop: '2px' }}>
              앱 안에서만 쓰는 비금전 리워드 · 테마·뱃지·목표 부스터
            </p>
          </div>
        </div>

        {/* 보유 포인트 */}
        <div style={{
          background: 'rgba(236, 72, 153, 0.08)',
          border: '1px solid rgba(219, 39, 119, 0.22)',
          padding: '8px 14px',
          borderRadius: 'var(--radius-md)',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          width: '100%'
        }}>
          <Award size={20} color="#DB2777" />
          <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', alignItems: 'center' }}>
            <span style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>{t.myPoints}</span>
            <span style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--accent-pink-text)' }}>
              {userPoints.toLocaleString()} P
            </span>
          </div>
        </div>
      </div>

      {/* 리워드 미션 (광고 미션·행운 상자·친구 초대) */}
      {missions}

      {/* 포인트 사용 범위 고지 — 기프티콘 교환 제외 */}
      <div className="glass-card" style={{
        padding: '14px 16px',
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
        borderColor: 'rgba(217, 119, 6, 0.3)',
        background: 'rgba(245, 158, 11, 0.07)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <ShieldCheck size={18} color="#D97706" aria-hidden="true" />
          <h3 style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--accent-amber-text)' }}>포인트 사용 범위 안내</h3>
        </div>
        <p style={{ fontSize: '0.9375rem', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
          포인트는 <strong>앱 안에서만 쓰는 비금전 리워드</strong>입니다.
          <strong> 현금·상품권·기프트카드·기프티콘 등 금전적 항목으로는 교환할 수 없습니다.</strong>
          사용처는 테마·뱃지·목표 부스터·기록 도구 같은 앱 내 콘텐츠·기능으로만 운영합니다.
          포인트에는 금전적 가치가 없고 환급·양도할 수 없습니다.
        </p>
        <a
          href="/reward-policy.html"
          target="_blank"
          rel="noreferrer"
          style={{ fontSize: '0.875rem', fontWeight: 700, color: '#2f6fed', textDecoration: 'none' }}
        >
          광고·포인트 정책에서 자세히 보기 →
        </a>
      </div>

      {/* 앱 내 전용 혜택 카탈로그 (비금전) */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
          <h3 style={{ fontSize: '1rem', fontWeight: 800 }}>앱 내 전용 혜택</h3>
          <span style={{ fontSize: '0.875rem', color: 'var(--text-muted)' }}>현금·기프티콘 교환 없음 · 2차 오픈에서 순차 적용</span>
        </div>

        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))',
          gap: '12px'
        }}>
          {(benefits || []).map((item) => {
            const Icon = BENEFIT_ICONS[item.category] || Sparkles;
            return (
              <div
                key={item.id}
                className="glass-card"
                style={{
                  padding: '12px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: '10px'
                }}
              >
                <div>
                  <div style={{
                    height: '64px',
                    borderRadius: '8px',
                    background: item.imgBg || 'var(--bg-subtle)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginBottom: '8px'
                  }}>
                    <Icon size={26} color="#FFFFFF" aria-hidden="true" />
                  </div>
                  <span style={{ fontSize: '0.875rem', color: 'var(--accent-pink-text)', fontWeight: 700 }}>
                    {CATEGORY_LABELS[item.category] || '앱 내'} · 비금전
                  </span>
                  <h4 style={{ fontSize: '0.9375rem', fontWeight: 700, margin: '2px 0 4px 0', lineHeight: '1.3' }}>
                    {item.name}
                  </h4>
                  <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                    {item.desc}
                  </p>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                  <span style={{ fontSize: '0.9375rem', fontWeight: 800, color: 'var(--accent-amber-text)' }}>
                    {item.cost.toLocaleString()} P
                  </span>
                  <span style={{
                    fontSize: '0.875rem',
                    fontWeight: 700,
                    color: 'var(--text-muted)',
                    background: 'var(--bg-subtle)',
                    border: '1px solid var(--border-color)',
                    borderRadius: '999px',
                    padding: '3px 8px',
                    whiteSpace: 'nowrap'
                  }}>
                    준비 중
                  </span>
                </div>
              </div>
            );
          })}
        </div>
        <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', lineHeight: 1.6 }}>
          위 혜택은 앱 안에서만 쓰는 항목이며, 현금·상품권·기프티콘처럼 앱 밖에서 결제에 쓰이는 수단으로는
          바꿀 수 없습니다. 사용 버튼은 혜택별 적용 화면과 함께 열립니다.
        </p>
      </div>

    </div>
  );
}
