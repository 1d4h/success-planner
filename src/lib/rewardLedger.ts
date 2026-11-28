// 범용 보상 원장(멱등키 기반) — 만보기·행운 상자·루틴 미션·스트릭 부활 등이 공유한다.
//
// ⚠️ 클라이언트 원장은 UX용 1차 방어다. 실서비스에서는 같은 멱등키(idempotency key)를
//    서버 DB 의 UNIQUE 키로 사용해 서버가 최종 지급을 결정해야 한다(docs/ssv-verification.md).

import type { RewardVerification } from './adMissions';
import { DENY_MESSAGES as AD_DENY_MESSAGES } from './adMissions';

export interface LedgerClaim {
  day: string; // 'YYYY-MM-DD' (보관 기간 정리용)
  at: number;
  points: number;
  source: 'free' | 'ad';
  transactionId?: string;
}

export interface RewardLedger {
  claims: Record<string, LedgerClaim>; // key = 멱등키
  usedTransactionIds: string[];
}

export type LedgerDenyReason = 'DUPLICATE_CLAIM' | 'DUPLICATE_TRANSACTION' | 'INVALID_TRANSACTION' | 'NOT_VERIFIED';

export const LEDGER_DENY_MESSAGES: Record<LedgerDenyReason, string> = {
  DUPLICATE_CLAIM: '이미 받은 보상입니다. 같은 보상은 한 번만 받을 수 있어요.',
  DUPLICATE_TRANSACTION: AD_DENY_MESSAGES.DUPLICATE_TRANSACTION,
  INVALID_TRANSACTION: AD_DENY_MESSAGES.INVALID_TRANSACTION,
  NOT_VERIFIED: AD_DENY_MESSAGES.NOT_VERIFIED,
};

export const LEDGER_KEEP_DAYS = 60;
const MAX_TX = 500;
const TX_RE = /^[A-Za-z0-9_-]{8,128}$/;

export const createEmptyLedger = (): RewardLedger => ({ claims: {}, usedTransactionIds: [] });

export function normalizeLedger(raw: unknown): RewardLedger {
  if (!raw || typeof raw !== 'object') return createEmptyLedger();
  const r = raw as Partial<RewardLedger>;
  return {
    claims: r.claims && typeof r.claims === 'object' && !Array.isArray(r.claims) ? r.claims : {},
    usedTransactionIds: Array.isArray(r.usedTransactionIds) ? r.usedTransactionIds.filter((x) => typeof x === 'string') : [],
  };
}

export const hasClaim = (ledger: RewardLedger, key: string): boolean => !!ledger.claims[key];

export interface ClaimInput {
  key: string;
  day: string;
  now: number;
  points: number;
  /** 광고 보상일 때만: 광고 1회의 멱등 transaction_id 와 서버(또는 데모) 검증 결과 */
  ad?: { transactionId: string; verification: RewardVerification };
}

export type LedgerResult =
  | { ok: true; ledger: RewardLedger; points: number }
  | { ok: false; ledger: RewardLedger; points: 0; reason: LedgerDenyReason };

export function claimInLedger(ledger: RewardLedger, input: ClaimInput): LedgerResult {
  const deny = (reason: LedgerDenyReason): LedgerResult => ({ ok: false, ledger, points: 0, reason });
  if (hasClaim(ledger, input.key)) return deny('DUPLICATE_CLAIM');
  if (input.ad) {
    if (!TX_RE.test(input.ad.transactionId)) return deny('INVALID_TRANSACTION');
    if (ledger.usedTransactionIds.includes(input.ad.transactionId)) return deny('DUPLICATE_TRANSACTION');
    if (!input.ad.verification?.ok) return deny('NOT_VERIFIED');
  }
  // 오래된 기록 정리(일 단위 멱등키는 날짜가 키에 들어있어 매일 자연 리셋된다)
  const keepAfter = shiftDay(input.day, -LEDGER_KEEP_DAYS);
  const claims: Record<string, LedgerClaim> = {};
  for (const [k, c] of Object.entries(ledger.claims)) if (!c.day || c.day >= keepAfter) claims[k] = c;
  claims[input.key] = {
    day: input.day,
    at: input.now,
    points: input.points,
    source: input.ad ? 'ad' : 'free',
    ...(input.ad ? { transactionId: input.ad.transactionId } : {}),
  };
  const usedTransactionIds = input.ad
    ? [...ledger.usedTransactionIds, input.ad.transactionId].slice(-MAX_TX)
    : ledger.usedTransactionIds;
  return { ok: true, ledger: { claims, usedTransactionIds }, points: input.points };
}

function shiftDay(key: string, delta: number): string {
  const [y, m, d] = key.split('-').map(Number);
  const dt = new Date(y, m - 1, d + delta);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}
