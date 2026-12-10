// @vitest-environment jsdom
// Android 앱(https://localhost)에서도 계정 삭제 API·비밀번호 재설정 링크가 깨지지 않는지(리뷰 #8·#9)
import { describe, it, expect } from 'vitest';
import { resolveAppBaseUrl, DEFAULT_APP_BASE_URL } from '../appBaseUrl';
import { deleteAccount } from '../accountDelete';

describe('앱 기준 주소', () => {
  it('웹에서는 지금 출처를 그대로 쓴다', () => {
    expect(resolveAppBaseUrl({ protocol: 'https:', hostname: 'success-planner-sand.vercel.app', origin: 'https://success-planner-sand.vercel.app' }))
      .toBe('https://success-planner-sand.vercel.app');
  });

  it('Capacitor 앱(https://localhost)에서는 배포 도메인을 쓴다', () => {
    expect(resolveAppBaseUrl({ protocol: 'https:', hostname: 'localhost', port: '', origin: 'https://localhost' }))
      .toBe(DEFAULT_APP_BASE_URL);
    expect(resolveAppBaseUrl({ protocol: 'capacitor:', hostname: 'localhost', origin: 'capacitor://localhost' }))
      .toBe(DEFAULT_APP_BASE_URL);
  });

  it('로컬 개발(http://localhost:5173)은 그대로 출처를 쓴다', () => {
    expect(resolveAppBaseUrl({ protocol: 'http:', hostname: 'localhost', port: '5173', origin: 'http://localhost:5173' }))
      .toBe('http://localhost:5173');
  });

  it('VITE_APP_BASE_URL 이 있으면 그것을 우선한다', () => {
    expect(resolveAppBaseUrl({ configured: 'https://app.example.com/', protocol: 'https:', hostname: 'localhost' }))
      .toBe('https://app.example.com');
  });
});

describe('계정 삭제 요청 주소', () => {
  it('기본 요청은 상대경로가 아닌 절대 주소로 보낸다', async () => {
    const calls = [];
    const original = globalThis.fetch;
    globalThis.fetch = async (url, init) => {
      calls.push({ url, init });
      return { ok: true, status: 200, json: async () => ({ deleted: true }) };
    };
    try {
      const res = await deleteAccount({ accessToken: 'at', refreshToken: 'rt', expiresAt: Date.now() + 1000, userId: 'u', email: 'me@example.com', name: '' });
      expect(res.ok).toBe(true);
      expect(String(calls[0].url)).toMatch(/^https?:\/\/[^/]+\/api\/account\/delete$/);
      expect(String(calls[0].url)).not.toBe('/api/account/delete');
    } finally {
      globalThis.fetch = original;
    }
  });
});
