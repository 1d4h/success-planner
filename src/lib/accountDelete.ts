/**
 * 계정 삭제 요청 — 앱 서버(Vercel 함수 /api/account/delete)에 로그인 토큰과 함께 보낸다.
 *
 *  - 서버는 토큰으로 본인 확인(Supabase /auth/v1/user)을 한 뒤,
 *    service_role 로 그 계정의 동기화 기록(user_app_state)과 계정(auth.users)을 삭제한다.
 *  - 브라우저에서 service_role 을 쓸 수 없으므로 반드시 서버를 거친다.
 *  - 되돌릴 수 없으므로 호출부(AccountSheet)에서 2단계 확인을 거친 뒤에만 부른다.
 */
import type { AuthSession } from './supabaseAuth';
import { apiUrl } from './appBaseUrl';

export interface DeleteAccountResult {
  ok: boolean;
  message?: string;
  code?: string;
}

export const DELETE_ERROR_MESSAGES: Record<string, string> = {
  SESSION_EXPIRED: '로그인이 만료되었어요. 다시 로그인한 뒤 시도해 주세요.',
  NOT_CONFIGURED: '지금은 계정 서버에 연결할 수 없어 삭제를 처리하지 못했어요. 잠시 뒤 다시 시도해 주세요.',
  NETWORK: '인터넷 연결을 확인한 뒤 다시 시도해 주세요.',
  DELETE_FAILED: '삭제를 끝내지 못했어요. 잠시 뒤 다시 시도하거나 jinung.biz@gmail.com 으로 알려 주세요.',
};

export async function deleteAccount(
  session: AuthSession | null,
  // Android 앱은 https://localhost 에서 동작해 상대경로가 깨진다 → 배포 도메인 절대 주소를 쓴다.
  endpoint: string = apiUrl('/api/account/delete'),
): Promise<DeleteAccountResult> {
  if (!session?.accessToken) return { ok: false, code: 'SESSION_EXPIRED', message: DELETE_ERROR_MESSAGES.SESSION_EXPIRED };
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.accessToken}`,
      },
      body: JSON.stringify({ confirm: 'DELETE' }),
    });
    let body: any = null;
    try {
      body = await res.json();
    } catch {
      body = null;
    }
    if (res.ok && body?.deleted) return { ok: true, message: body?.message };
    const code = body?.code || `http_${res.status}`;
    return { ok: false, code, message: DELETE_ERROR_MESSAGES[code] || DELETE_ERROR_MESSAGES.DELETE_FAILED };
  } catch {
    return { ok: false, code: 'NETWORK', message: DELETE_ERROR_MESSAGES.NETWORK };
  }
}
