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
 * 운영자 블로그 역방향 연결(전채널 유입연결 G4)을 고정한다.
 */
describe('로그인 홈 — 정책 링크 44px · 블로그 연결', () => {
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

  it('운영자 블로그(drimbox) 링크가 44px·새 창·noopener로 걸린다', async () => {
    await act(async () => {
      reactRoot.render(<AuthHome onAuthenticated={() => {}} onGuest={() => {}} />);
    });

    const blog = container.querySelector('a[href="https://drimbox.tistory.com"]');
    expect(blog).not.toBeNull();
    expect(blog.getAttribute('target')).toBe('_blank');
    expect(blog.getAttribute('rel')).toContain('noopener');
    expect(blog.getAttribute('rel')).toContain('noreferrer');
    expect(blog.style.minHeight).toBe('44px');
  });

  it('앱 푸터도 정책 링크 44px와 블로그 링크를 유지한다', () => {
    const footer = read('src/components/FooterMeta.jsx');
    expect(footer).toContain('https://drimbox.tistory.com');
    expect(footer).toContain('rel="noopener noreferrer"');
    expect(footer).toContain('linkStyle44');
    expect(footer).toMatch(/linkStyle44 = \{[^}]*minHeight: '44px'/);
  });
});
