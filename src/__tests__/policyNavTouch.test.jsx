// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import AuthHome from '../components/AuthHome.jsx';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const read = (p) => readFileSync(resolve(root, p), 'utf8');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let container;
let reactRoot;

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  reactRoot = createRoot(container);
});

afterEach(async () => {
  await act(async () => { reactRoot?.unmount(); });
  container.remove();
});

/**
 * 로그인 홈 정책 링크 터치 타깃(2026-12-13 교차 확인 잔여 P3)과
 * 앱 화면 정리(2026-12-14 이유영 님 직접 테스트 피드백 — 앱 안 운영자 블로그 링크 삭제)를 고정한다.
 * 정적 랜딩(/landing.html)의 블로그 링크는 검색 유입용이라 그대로 둔다.
 */
describe('로그인 홈 — 정책 링크 44px · 앱 안 블로그 링크 없음', () => {
  it('정책 안내 링크는 모두 min-height 44px이고 어절 단위로 끊긴다', async () => {
    await act(async () => {
      reactRoot.render(<AuthHome onAuthenticated={() => {}} onGuest={() => {}} />);
    });

    const nav = container.querySelector('nav[aria-label="정책 안내"]');
    expect(nav).not.toBeNull();

    const links = [...nav.querySelectorAll('a')];
    expect(links.map((a) => a.getAttribute('href'))).toEqual([
      '/privacy.html', '/terms.html', '/reward-policy.html', '/account-deletion.html',
    ]);
    for (const a of links) {
      expect(a.style.minHeight).toBe('44px');
      expect(a.style.display).toBe('inline-flex');
      expect(a.style.whiteSpace).toBe('nowrap');
    }
  });

  it('로그인 홈에는 운영자 블로그(drimbox) 링크가 없다', async () => {
    await act(async () => {
      reactRoot.render(<AuthHome onAuthenticated={() => {}} onGuest={() => {}} />);
    });

    expect(container.querySelector('a[href*="drimbox"]')).toBeNull();
    expect(container.textContent).not.toContain('운영자 블로그');
  });

  it('앱 푸터에도 운영자 블로그 링크가 없다(고객지원은 이메일·운영 시간만)', () => {
    const footer = read('src/components/FooterMeta.jsx');
    expect(footer).not.toContain('drimbox');
    expect(footer).not.toContain('운영자 블로그');
    expect(footer).toContain('jinung.biz@gmail.com');
    expect(footer).toContain('linkStyle44');
    expect(footer).toMatch(/linkStyle44 = \{[^}]*minHeight: '44px'/);
  });

  it('앱 번들 소스 어디에도 drimbox 링크가 남아 있지 않다', () => {
    for (const file of [
      'src/App.jsx',
      'src/components/AuthHome.jsx',
      'src/components/FooterMeta.jsx',
      'src/components/AccountSheet.jsx',
    ]) {
      expect(read(file), file).not.toContain('drimbox');
    }
  });
});

describe('로그인 홈 하단 안내 문장 — 카카오는 준비 중', () => {
  it('로그인 수단을 「Google 계정이나 이메일로」로만 안내한다', async () => {
    await act(async () => {
      reactRoot.render(<AuthHome onAuthenticated={() => {}} onGuest={() => {}} />);
    });
    const text = container.textContent;
    expect(text).toContain('Google 계정이나 이메일로 로그인할 수 있고');
    expect(text).not.toContain('카카오·Google 계정이나 이메일로 로그인할 수 있고');
  });
});
