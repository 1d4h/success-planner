import React, { useState } from 'react';
import { Check, Sparkles, Zap, Crown, CreditCard, ShieldCheck, ShieldAlert } from 'lucide-react';
import confetti from 'canvas-confetti';
import { loadTossPayments } from '@tosspayments/payment-sdk';
import { getPaymentLinkStatus } from '../lib/paymentStatus';

// Toss Payments Official Client Key (사용자 연동 테스트 클라이언트 키)
const TOSS_CLIENT_KEY = 'test_ck_vZnjEJeQVxKZmJJZ75RY3PmOoBN0';

export default function SubscriptionPricing({ plans, currentPlan, onSelectPlan, t, paymentServerConfigured = false }) {
  const [loadingPlanId, setLoadingPlanId] = useState(null);
  // 배지·버튼 문구는 멤버십 상태 카드와 같은 출처(paymentStatus.ts)를 쓴다.
  // 승인 서버가 연결되면(VITE_PAYMENT_SERVER_URL) 자동으로 'ready' 상태 문구로 바뀐다.
  const payment = getPaymentLinkStatus(paymentServerConfigured);

  const handlePlanClick = async (plan) => {
    if (plan.id === 'free' || currentPlan === plan.id) {
      onSelectPlan(plan.id);
      return;
    }

    setLoadingPlanId(plan.id);

    try {
      // 1. 토스페이먼츠 객체 초기화 (window.TossPayments 우선 활용)
      let tossPayments = null;
      if (typeof window !== 'undefined' && window.TossPayments) {
        tossPayments = window.TossPayments(TOSS_CLIENT_KEY);
      } else {
        tossPayments = await loadTossPayments(TOSS_CLIENT_KEY);
      }

      const numericPrice = typeof plan.price === 'number' 
        ? plan.price 
        : parseInt(String(plan.price).replace(/[^0-9]/g, ''), 10) || 0;

      const orderId = `SP_SUB_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const currentUrl = typeof window !== 'undefined' ? window.location.href.split('?')[0] : '';

      // 2. 토스페이먼츠 결제창 호출 (카드/간단결제)
      await tossPayments.requestPayment('카드', {
        amount: numericPrice,
        orderId: orderId,
        orderName: `SUCCESS PLANNER ${plan.name} 정기구독`,
        customerName: '성공 러너 (고객님)',
        successUrl: `${currentUrl}?payment=success&plan=${plan.id}`,
        failUrl: `${currentUrl}?payment=fail`,
      });

    } catch (error) {
      console.error('Toss Payments Error:', error);
      if (error?.code === 'USER_CANCEL') {
        alert('결제를 취소하셨습니다.');
      } else if (error?.message?.includes('인증되지 않은') || error?.message?.includes('키')) {
        alert(`🔑 [토스페이먼츠 연동 안내]\n\n토스페이먼츠 보안 정책상 개별 도메인(success-planner.pages.dev)에서는 대표님의 토스 API 클라이언트 키가 설정되어야 결제창이 정상 열립니다.\n\n1️⃣developers.tosspayments.com 접속 및 로그인\n2️⃣ [내 개발 정보] → [API 키]에서 '클라이언트 키(test_ck_... 또는 live_ck_...)' 복사\n3️⃣ 해당 키를 전달해 주시면 즉시 결제가 가능하도록 적용해 드립니다!`);
      } else {
        alert(`결제 요청 중 오류가 발생했습니다: ${error?.message || '다시 시도해 주세요.'}`);
      }
    } finally {
      setLoadingPlanId(null);
    }
  };

  return (
    <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      
      {/* Header Banner */}
      <div className="glass-card" style={{
        padding: '20px 16px',
        background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.15) 0%, rgba(99, 102, 241, 0.1) 100%)',
        borderColor: 'rgba(217, 119, 6, 0.28)',
        textAlign: 'center',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '8px'
      }}>
        <div style={{
          width: '48px',
          height: '48px',
          borderRadius: '14px',
          background: 'linear-gradient(135deg, #F59E0B, #EC4899)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: '0 6px 16px rgba(245, 158, 11, 0.4)'
        }}>
          <Crown size={28} color="#FFFFFF" />
        </div>
        <h2 style={{ fontSize: '1.4rem', fontWeight: 800, background: 'linear-gradient(90deg, #B45309, #BE185D)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
          {t.pricingTitle}
        </h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9375rem', maxWidth: '600px', lineHeight: '1.4' }}>
          {t.pricingSubtitle}
        </p>

        <div
          role="status"
          data-payment-tone={payment.tone}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            marginTop: '4px',
            padding: '4px 10px',
            borderRadius: '20px',
            background: payment.serverConfigured ? 'rgba(16, 185, 129, 0.12)' : 'rgba(245, 158, 11, 0.12)',
            border: `1px solid ${payment.serverConfigured ? 'rgba(16, 185, 129, 0.35)' : 'rgba(245, 158, 11, 0.35)'}`,
            color: payment.serverConfigured ? 'var(--accent-green-text)' : 'var(--accent-amber-text)',
            fontSize: '0.875rem',
            fontWeight: 700,
            textAlign: 'center'
          }}
        >
          {payment.serverConfigured ? <ShieldCheck size={14} /> : <ShieldAlert size={14} />} {payment.badgeLabel}
        </div>
      </div>

      {/* Plans 1-Column / Desktop Multi-Column Responsive Grid */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
        gap: '16px',
        width: '100%'
      }}>
        {plans.map((plan) => {
          const isCurrent = currentPlan === plan.id;
          const isPopular = plan.id === 'pro' || plan.highlight;
          const numericPrice = typeof plan.price === 'number' 
            ? plan.price 
            : parseInt(String(plan.price).replace(/[^0-9]/g, ''), 10) || 0;

          return (
            <div
              key={plan.id}
              className="glass-card"
              style={{
                padding: '20px 16px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                position: 'relative',
                border: isPopular 
                  ? '2px solid #7C3AED' 
                  : isCurrent 
                    ? '2px solid #10B981' 
                    : '1px solid var(--border-color)',
                boxShadow: isPopular 
                  ? '0 0 25px rgba(139, 92, 246, 0.3)' 
                  : 'var(--shadow-main)',
                transform: isPopular ? 'scale(1.02)' : 'scale(1)',
                transition: 'var(--transition)'
              }}
            >
              {isPopular && (
                <div style={{
                  position: 'absolute',
                  top: '-12px',
                  right: '16px',
                  background: 'linear-gradient(135deg, #8B5CF6, #EC4899)',
                  color: '#FFF',
                  padding: '3px 10px',
                  borderRadius: '12px',
                  fontSize: '0.875rem',
                  fontWeight: 800,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  boxShadow: '0 4px 10px rgba(139, 92, 246, 0.4)'
                }}>
                  <Zap size={12} /> BEST VALUE
                </div>
              )}

              {isCurrent && !isPopular && (
                <div style={{
                  position: 'absolute',
                  top: '-12px',
                  right: '16px',
                  background: '#10B981',
                  color: '#FFF',
                  padding: '3px 10px',
                  borderRadius: '12px',
                  fontSize: '0.875rem',
                  fontWeight: 800
                }}>
                  {t.currentPlan}
                </div>
              )}

              <div>
                <h3 style={{ fontSize: '1.2rem', fontWeight: 800, marginBottom: '6px' }}>{plan.name}</h3>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: '4px', marginBottom: '14px' }}>
                  <span style={{ fontSize: '1.6rem', fontWeight: 800, color: 'var(--accent-amber-text)' }}>
                    ₩{numericPrice.toLocaleString()}
                  </span>
                  <span style={{ color: 'var(--text-muted)', fontSize: '0.9375rem' }}>/ 월</span>
                </div>

                <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {plan.features.map((feat, idx) => (
                    <div key={idx} style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
                      <div style={{
                        width: '16px',
                        height: '16px',
                        borderRadius: '50%',
                        background: 'rgba(16, 185, 129, 0.15)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                        marginTop: '2px'
                      }}>
                        <Check size={11} color="#059669" />
                      </div>
                      <span style={{ fontSize: '0.9375rem', color: 'var(--text-primary)', lineHeight: '1.4' }}>
                        {feat}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <button
                className="glass-button"
                onClick={() => handlePlanClick(plan)}
                disabled={isCurrent || loadingPlanId === plan.id}
                style={{
                  marginTop: '18px',
                  width: '100%',
                  background: isCurrent 
                    ? 'rgba(16, 185, 129, 0.14)' 
                    : isPopular 
                      ? 'linear-gradient(135deg, #006AFF, #8B5CF6)' 
                      : 'linear-gradient(135deg, #6366F1, #4F46E5)',
                  border: isCurrent ? '1px solid #10B981' : 'none',
                  color: isCurrent ? 'var(--accent-green-text)' : '#FFFFFF',
                  fontWeight: 800,
                  fontSize: '0.9375rem',
                  padding: '10px',
                  cursor: isCurrent ? 'default' : 'pointer'
                }}
              >
                {loadingPlanId === plan.id ? (
                  '결제창 로딩 중...'
                ) : isCurrent ? (
                  t.currentPlan
                ) : (
                  <>
                    <CreditCard size={15} /> {payment.payButtonLabel}
                  </>
                )}
              </button>
            </div>
          );
        })}
      </div>

    </div>
  );
}
