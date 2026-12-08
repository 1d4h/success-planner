/**
 * 토스 결제 연동 상태 — 멤버십 탭의 배지·안내 문구 단일 출처.
 *
 * 실제 상태는 두 가지로만 나뉜다.
 *   1) 승인 서버(VITE_PAYMENT_SERVER_URL) 연결됨 — 결제 후 서버가 Toss 승인 API 로 확정하면 플랜이 열린다.
 *   2) 승인 서버 미연결 — Toss 결제창(SDK·테스트 키)은 열리지만, 서버 승인이 없어 유료 플랜은 열리지 않는다.
 *
 * 이 파일이 없을 때는 멤버십 카드에는 「결제 승인 서버: 미연결」, 요금제 배지에는
 * 「안전결제 연동 완료」가 함께 떠서 서로 모순됐다. 이제 두 곳 모두 이 함수의 같은 문구를 쓴다.
 * 실서버를 연결해 VITE_PAYMENT_SERVER_URL 만 넣으면 배지·버튼 문구가 자동으로 'ready' 로 바뀐다.
 */

export const PAYMENT_STATUS_LABEL = '결제 승인 서버';

export interface PaymentLinkStatus {
  /** 승인 서버 URL 이 빌드에 주입됐는지 */
  serverConfigured: boolean;
  tone: 'ready' | 'pending';
  /** 요금제 헤더 배지 문구 */
  badgeLabel: string;
  /** 멤버십 상태 목록의 항목 이름 */
  statusLabel: string;
  /** 멤버십 상태 목록의 설명 문구 */
  statusText: string;
  /** 요금제 카드의 결제 버튼 문구 */
  payButtonLabel: string;
}

export function getPaymentLinkStatus(serverConfigured: boolean): PaymentLinkStatus {
  if (serverConfigured) {
    return {
      serverConfigured: true,
      tone: 'ready',
      badgeLabel: '토스페이먼츠 안전결제 · 승인 서버 연동 완료',
      statusLabel: PAYMENT_STATUS_LABEL,
      statusText: '연결됨 · 결제는 서버 승인 후 플랜에 반영돼요.',
      payButtonLabel: '토스 결제하기',
    };
  }
  return {
    serverConfigured: false,
    tone: 'pending',
    badgeLabel: '토스페이먼츠 테스트 결제 연동 · 승인 서버 준비 중',
    statusLabel: PAYMENT_STATUS_LABEL,
    statusText: '미연결 · 승인 서버 연동 전까지 유료 플랜은 열리지 않아요. 결제창은 테스트 키로만 동작해요.',
    payButtonLabel: '테스트 결제창 열기',
  };
}

/** 빌드 환경변수에서 승인 서버 설정 여부를 읽는다(값이 없으면 미연결). */
export function isPaymentServerConfigured(): boolean {
  try {
    return !!import.meta.env?.VITE_PAYMENT_SERVER_URL;
  } catch {
    return false;
  }
}
