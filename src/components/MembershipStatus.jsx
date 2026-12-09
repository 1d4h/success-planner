import React from 'react';
import { Award, ShieldCheck, ShieldAlert, Crown } from 'lucide-react';
import { getPaymentLinkStatus } from '../lib/paymentStatus';

/** 광고단위 ID 끝자리만 표시(전체 ID는 공개 식별자지만 화면에는 짧게). */
const shortAdUnit = (id) => (typeof id === 'string' && id ? `…${id.slice(-10)}` : '—');

/** 멤버십 탭: 보유 포인트·현재 플랜·서버 검증 상태 안내 */
export default function MembershipStatus({ points, plan, paymentServerConfigured, rewardServerConfigured, paymentNotice, onGoRewards, adConfig }) {
  // 결제 상태 문구는 paymentStatus.ts 한 곳에서 가져온다 — 요금제 배지와 같은 문구를 쓰기 위해
  const payment = getPaymentLinkStatus(paymentServerConfigured);
  const rows = [
    {
      ok: payment.serverConfigured,
      label: payment.statusLabel,
      okText: payment.statusText,
      noText: payment.statusText,
    },
    {
      ok: rewardServerConfigured,
      label: '광고 보상 서버(SSV)',
      okText: '연결됨 · 광고 보상은 서버 검증 후 적립돼요.',
      noText: '미연결 · 데모 모드: 테스트 광고 보상은 이 기기에만 적립돼요.',
    },
    ...(adConfig
      ? [
          adConfig.usingTestIds
            ? {
                ok: false,
                label: '보상형 광고(AdMob)',
                noText: '테스트 ID 사용 중 · VITE_ADMOB_* 환경변수가 주입되지 않았어요.',
              }
            : {
                ok: true,
                label: '보상형 광고(AdMob)',
                okText: adConfig.isTesting
                  ? `광고단위 ${shortAdUnit(adConfig.rewardedAdUnitId)} 연결됨 · 테스트 모드(실광고는 Android 앱 빌드에서만 재생)`
                  : `광고단위 ${shortAdUnit(adConfig.rewardedAdUnitId)} 연결됨 · 실광고 모드`,
              },
        ]
      : []),
  ];
  return (
    <section className="glass-card" aria-labelledby="membership-status-title" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <h2 id="membership-status-title" style={{ fontSize: '1.05rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
        <Crown size={18} color="#D97706" aria-hidden="true" /> 내 멤버십
      </h2>
      <dl style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '6px 12px', margin: 0, fontSize: '0.9375rem' }}>
        <dt style={{ color: 'var(--text-secondary)' }}>현재 플랜</dt>
        <dd style={{ margin: 0, fontWeight: 800 }}>{String(plan).toUpperCase()}</dd>
        <dt style={{ color: 'var(--text-secondary)' }}>보유 포인트</dt>
        <dd style={{ margin: 0, fontWeight: 800, color: 'var(--accent-pink-text)', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <span><Award size={14} aria-hidden="true" style={{ verticalAlign: '-2px' }} /> {points.toLocaleString()} P</span>
          <button type="button" className="glass-button" onClick={onGoRewards} style={{ padding: '3px 10px', fontSize: '0.875rem' }}>
            리워드 탭에서 사용하기
          </button>
        </dd>
      </dl>
      <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '6px' }}>
        {rows.map((r) => (
          <li key={r.label} style={{ display: 'flex', gap: '8px', alignItems: 'flex-start', fontSize: '0.875rem', color: r.ok ? 'var(--accent-green-text)' : 'var(--accent-amber-text)' }}>
            {r.ok ? <ShieldCheck size={15} aria-hidden="true" /> : <ShieldAlert size={15} aria-hidden="true" />}
            <span><strong>{r.label}:</strong> {r.ok ? r.okText : r.noText}</span>
          </li>
        ))}
      </ul>
      {paymentNotice && (
        <p role="status" style={{ fontSize: '0.875rem', color: paymentNotice.tone === 'success' ? 'var(--accent-green-text)' : 'var(--accent-amber-text)' }}>
          최근 결제: {paymentNotice.message}
        </p>
      )}
    </section>
  );
}
