/**
 * 초대 코드 (UI 스텁)
 *
 * ⚠️ 서버 검증 필요: 초대 보상은 다중 계정·자기 초대로 쉽게 악용된다.
 *    실서비스에서는 서버가 (1) 코드 실존 여부 (2) 자기 자신/같은 기기 여부 (3) 신규 가입자 여부
 *    (4) 계정당 1회 등록 (5) 초대자·피초대자 보상 지급을 처리해야 한다.
 *    현재 클라이언트는 형식 검증과 "1회 등록" 기록만 하며, 포인트는 지급하지 않는다.
 */

// 혼동되는 문자(0/O, 1/I/L) 제외
export const INVITE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const INVITE_CODE_LENGTH = 6;
export const INVITE_CODE_RE = new RegExp(`^SP-[${INVITE_ALPHABET}]{${INVITE_CODE_LENGTH}}$`);

export interface InviteState {
  myCode: string;
  registeredCode: string | null;
  registeredAt: number | null;
}

export function generateInviteCode(rng: () => number = Math.random): string {
  let body = '';
  for (let i = 0; i < INVITE_CODE_LENGTH; i++) body += INVITE_ALPHABET[Math.floor(Math.min(rng(), 0.999999) * INVITE_ALPHABET.length)];
  return `SP-${body}`;
}

/** 입력 정규화: 공백 제거·대문자, 'SP' 접두사 누락/하이픈 누락 허용 */
export function normalizeInviteCode(input: string): string {
  const raw = String(input ?? '').toUpperCase().replace(/[\s-]/g, '');
  const body = raw.startsWith('SP') ? raw.slice(2) : raw;
  return `SP-${body}`;
}

export type InviteDenyReason = 'EMPTY' | 'INVALID_FORMAT' | 'SELF_CODE' | 'ALREADY_REGISTERED';

export const INVITE_DENY_MESSAGES: Record<InviteDenyReason, string> = {
  EMPTY: '친구의 초대 코드를 입력해 주세요.',
  INVALID_FORMAT: '초대 코드 형식이 올바르지 않아요. (예: SP-AB23CD, 숫자 0·1과 영문 O·I·L은 사용하지 않아요)',
  SELF_CODE: '내 초대 코드는 등록할 수 없어요.',
  ALREADY_REGISTERED: '초대 코드는 한 번만 등록할 수 있어요.',
};

export function validateInviteCode(input: string, myCode: string): { ok: true; code: string } | { ok: false; reason: InviteDenyReason } {
  if (!String(input ?? '').trim()) return { ok: false, reason: 'EMPTY' };
  const code = normalizeInviteCode(input);
  if (!INVITE_CODE_RE.test(code)) return { ok: false, reason: 'INVALID_FORMAT' };
  if (code === myCode) return { ok: false, reason: 'SELF_CODE' };
  return { ok: true, code };
}

export function createInviteState(rng?: () => number): InviteState {
  return { myCode: generateInviteCode(rng), registeredCode: null, registeredAt: null };
}

export function normalizeInviteState(raw: unknown, rng?: () => number): InviteState {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<InviteState>;
  const myCode = typeof r.myCode === 'string' && INVITE_CODE_RE.test(r.myCode) ? r.myCode : generateInviteCode(rng);
  const registeredCode = typeof r.registeredCode === 'string' && INVITE_CODE_RE.test(r.registeredCode) ? r.registeredCode : null;
  return { myCode, registeredCode, registeredAt: registeredCode ? Number(r.registeredAt) || null : null };
}

/** 친구 코드 1회 등록 (서버 검증 전 로컬 기록) */
export function registerFriendCode(
  state: InviteState,
  input: string,
  now: number
): { ok: true; state: InviteState } | { ok: false; state: InviteState; reason: InviteDenyReason } {
  if (state.registeredCode) return { ok: false, state, reason: 'ALREADY_REGISTERED' };
  const v = validateInviteCode(input, state.myCode);
  if (!v.ok) return { ok: false, state, reason: v.reason };
  // TODO(server): POST /invites/register { code } → 서버가 실존·자기초대·신규가입 검증 후 보상 지급
  return { ok: true, state: { ...state, registeredCode: v.code, registeredAt: now } };
}
