/**
 * 결제 승인 검증 — 실패-안전(fail-closed) 스텁
 *
 * ⛔ successUrl 의 ?payment=success&plan=master 같은 URL 파라미터는 누구나 직접 입력할 수 있다.
 *    이것만으로 유료 플랜을 열면 안 된다. 반드시 서버가 Toss 승인 API 로 결제를 확정한 뒤에만 개방.
 *
 * 서버 구현 가이드 (이 저장소에는 서버 없음 — 주석 스텁):
 *   POST {VITE_PAYMENT_SERVER_URL}/payments/confirm  body: { paymentKey, orderId, amount, plan }
 *   서버는:
 *     1) orderId 로 서버 DB 에 저장해 둔 주문(금액·플랜·사용자)을 조회, amount 일치 확인
 *     2) Toss 승인 API 호출 (시크릿 키는 서버 환경변수 TOSS_SECRET_KEY — 절대 클라이언트/저장소에 두지 않음)
 *          POST https://api.tosspayments.com/v1/payments/confirm
 *          Authorization: Basic base64(TOSS_SECRET_KEY + ':')
 *          body: { paymentKey, orderId, amount }
 *     3) status === 'DONE' 이고 금액이 일치하면 사용자 플랜을 서버 DB 에서 갱신
 *     4) 응답: { verified: true, plan }  (그 외 모든 경우 verified: false)
 *   클라이언트는 verified===true && plan 일치일 때만 플랜을 적용한다.
 */

export const PAID_PLANS = ['pro', 'master'] as const;
export type PaidPlan = (typeof PAID_PLANS)[number];

export interface PaymentRedirect {
  status: 'success' | 'fail' | null;
  plan: string | null;
  paymentKey: string | null;
  orderId: string | null;
  amount: number | null;
}

export function readPaymentRedirect(search: string): PaymentRedirect {
  const q = new URLSearchParams(search);
  const paymentKey = q.get('paymentKey');
  const payment = q.get('payment');
  const status = payment === 'fail' ? 'fail' : payment === 'success' || paymentKey ? 'success' : null;
  const amount = q.get('amount');
  return {
    status,
    plan: q.get('plan'),
    paymentKey,
    orderId: q.get('orderId'),
    amount: amount !== null && amount !== '' && Number.isFinite(Number(amount)) ? Number(amount) : null,
  };
}

export type PaymentVerifyResult =
  | { verified: true; plan: PaidPlan }
  | { verified: false; reason: 'NOT_A_PAYMENT_REDIRECT' | 'PAYMENT_FAILED' | 'INVALID_PLAN' | 'MISSING_PAYMENT_INFO' | 'SERVER_NOT_CONFIGURED' | 'SERVER_REJECTED' | 'NETWORK_ERROR' };

export const PAYMENT_REASON_MESSAGES: Record<string, string> = {
  SERVER_NOT_CONFIGURED: '결제 승인 서버가 아직 연결되지 않아 플랜이 적용되지 않았습니다. (승인 서버 연동 준비 중)',
  MISSING_PAYMENT_INFO: '결제 정보(paymentKey·orderId·amount)가 없어 승인할 수 없습니다. 유료 플랜은 서버 승인 후에만 적용됩니다. (승인 서버 연동 준비 중)',
  SERVER_REJECTED: '서버에서 결제 승인을 확인하지 못했습니다. 플랜이 적용되지 않았습니다.',
  NETWORK_ERROR: '결제 확인 중 네트워크 오류가 발생했습니다. 잠시 후 다시 확인해 주세요.',
  INVALID_PLAN: '알 수 없는 플랜입니다.',
  PAYMENT_FAILED: '결제가 완료되지 않았습니다.',
};

const isPaidPlan = (p: string | null): p is PaidPlan => !!p && (PAID_PLANS as readonly string[]).includes(p);

/** 결제 리다이렉트를 서버에 확인. 서버가 명시적으로 승인하지 않으면 항상 verified=false. */
export async function verifyPaymentRedirect(
  redirect: PaymentRedirect,
  opts: { serverUrl?: string; fetchImpl?: typeof fetch } = {}
): Promise<PaymentVerifyResult> {
  if (redirect.status === null) return { verified: false, reason: 'NOT_A_PAYMENT_REDIRECT' };
  if (redirect.status === 'fail') return { verified: false, reason: 'PAYMENT_FAILED' };
  if (!isPaidPlan(redirect.plan)) return { verified: false, reason: 'INVALID_PLAN' };
  if (!redirect.paymentKey || !redirect.orderId || redirect.amount === null) return { verified: false, reason: 'MISSING_PAYMENT_INFO' };
  if (!opts.serverUrl) return { verified: false, reason: 'SERVER_NOT_CONFIGURED' };
  try {
    const res = await (opts.fetchImpl ?? fetch)(`${opts.serverUrl.replace(/\/$/, '')}/payments/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ paymentKey: redirect.paymentKey, orderId: redirect.orderId, amount: redirect.amount, plan: redirect.plan }),
    });
    if (!res.ok) return { verified: false, reason: 'SERVER_REJECTED' };
    const body = (await res.json()) as { verified?: boolean; plan?: string };
    if (body.verified === true && body.plan === redirect.plan) return { verified: true, plan: redirect.plan };
    return { verified: false, reason: 'SERVER_REJECTED' };
  } catch {
    return { verified: false, reason: 'NETWORK_ERROR' };
  }
}
