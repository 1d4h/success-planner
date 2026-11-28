import React from 'react';
import { Award, ShieldCheck, ShieldAlert, Crown } from 'lucide-react';

/** 멤버십 탭: 보유 포인트·현재 플랜·서버 검증 상태 안내 */
export default function MembershipStatus({ points, plan, paymentServerConfigured, rewardServerConfigured, paymentNotice, onGoRewards }) {
  const rows = [
    {
      ok: paymentServerConfigured,
      label: '결제 승인 서버',
      okText: '연결됨 · 결제는 서버 승인 후 플랜에 반영돼요.',
      noText: '미연결 · 결제해도 서버 검증 전까지 유료 플랜이 열리지 않아요. (서버 검증 대기중)',
    },
    {
      ok: rewardServerConfigured,
      label: '광고 보상 서버(SSV)',
      okText: '연결됨 · 광고 보상은 서버 검증 후 적립돼요.',
      noText: '미연결 · 데모 모드: 테스트 광고 보상은 이 기기에만 적립돼요.',
    },
  ];
  return (
    <section className="glass-card" aria-labelledby="membership-status-title" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <h2 id="membership-status-title" style={{ fontSize: '1.05rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
        <Crown size={18} color="#F59E0B" aria-hidden="true" /> 내 멤버십
      </h2>
      <dl style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '6px 12px', margin: 0, fontSize: '0.85rem' }}>
        <dt style={{ color: 'var(--text-secondary)' }}>현재 플랜</dt>
        <dd style={{ margin: 0, fontWeight: 800 }}>{String(plan).toUpperCase()}</dd>
        <dt style={{ color: 'var(--text-secondary)' }}>보유 포인트</dt>
        <dd style={{ margin: 0, fontWeight: 800, color: '#F472B6', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <span><Award size={14} aria-hidden="true" style={{ verticalAlign: '-2px' }} /> {points.toLocaleString()} P</span>
          <button type="button" className="glass-button" onClick={onGoRewards} style={{ padding: '3px 10px', fontSize: '0.72rem' }}>
            리워드 탭에서 사용하기
          </button>
        </dd>
      </dl>
      <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '6px' }}>
        {rows.map((r) => (
          <li key={r.label} style={{ display: 'flex', gap: '8px', alignItems: 'flex-start', fontSize: '0.76rem', color: r.ok ? '#10B981' : '#FBBF24' }}>
            {r.ok ? <ShieldCheck size={15} aria-hidden="true" /> : <ShieldAlert size={15} aria-hidden="true" />}
            <span><strong>{r.label}:</strong> {r.ok ? r.okText : r.noText}</span>
          </li>
        ))}
      </ul>
      {paymentNotice && (
        <p role="status" style={{ fontSize: '0.76rem', color: paymentNotice.tone === 'success' ? '#10B981' : '#FBBF24' }}>
          최근 결제: {paymentNotice.message}
        </p>
      )}
    </section>
  );
}
