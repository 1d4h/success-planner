import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const read = (p) => readFileSync(resolve(root, p), 'utf8');

describe('광고 잔재 정리', () => {
  it('index.source.html 에 애드센스 스크립트·메타 태그가 남아 있지 않다', () => {
    const html = read('index.source.html');
    expect(html).not.toMatch(/adsbygoogle/i);
    expect(html).not.toMatch(/google-adsense-(account|command)/i);
    expect(html).not.toMatch(/ca-pub-7511857276293910/);
  });

  it('멤버십 요금제 문구가 배너 광고 전제(광고 제거·노출)를 쓰지 않는다', () => {
    const src = read('src/constants.js');
    expect(src).not.toContain('하단 및 사이드바 기본 광고 노출');
    expect(src).not.toContain('배너 광고 숨김');
    expect(src).not.toContain('Ad-Free');
  });

  it('푸터에 애드센스 게시자 ID 가 노출되지 않는다', () => {
    const src = read('src/components/FooterMeta.jsx');
    expect(src).not.toMatch(/pub-7511857276293910/);
    expect(src).not.toMatch(/adSense/i);
  });
});
