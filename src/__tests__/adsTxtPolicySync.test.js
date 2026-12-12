import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const read = (p) => readFileSync(resolve(root, p), 'utf8');

/**
 * 2026-12-12 퍼널 감사 P1 — 광고 수익 인증(app-ads.txt)과 정책 문서 간 버전 상호참조를 고정한다.
 *  - AdMob 수익을 받는 앱은 스토어에 등록한 웹사이트 루트에 app-ads.txt 가 있어야 한다.
 *  - 게시자 ID는 코드/환경에서 실제로 쓰는 AdMob 광고 단위와 같은 회사(pub) ID 여야 한다.
 *  - 광고·포인트 정책이 인용하는 개인정보 처리방침 버전은 실제 privacy.html 버전과 같아야 한다.
 */
describe('광고 파일·정책 버전 상호참조', () => {
  it('app-ads.txt 가 Google 게시자 한 줄을 담는다', () => {
    const path = 'public/app-ads.txt';
    expect(existsSync(resolve(root, path)), path).toBe(true);
    const lines = read(path)
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.length > 0 && !l.startsWith('#'));
    expect(lines).toEqual(['google.com, pub-7511857276293910, DIRECT, f08c47fec0942fa0']);
  });

  it('app-ads.txt 의 게시자 ID 가 실제 AdMob 광고 단위의 pub ID 와 같다', () => {
    const adsTxt = read('public/app-ads.txt');
    const pubId = adsTxt.match(/pub-(\d{16})/)?.[1];
    expect(pubId).toBeTruthy();
    const ssv = read('api/admob-ssv.js');
    const adUnit = ssv.match(/ca-app-pub-(\d+)~?[/~](\d+)/)?.[1];
    expect(adUnit).toBe(pubId);
  });

  it('광고·포인트 정책이 인용하는 개인정보 처리방침 버전이 실제 버전과 같다', () => {
    const privacyVersion = read('public/privacy.html').match(/버전 (\d+\.\d+)/)?.[1];
    expect(privacyVersion).toBeTruthy();
    const reward = read('public/reward-policy.html');
    const cited = reward.match(/개인정보 처리방침<\/a>\(v(\d+\.\d+)\)/)?.[1];
    expect(cited).toBe(privacyVersion);
  });

  it('정책 페이지가 짧은 주소(/privacy 등)와 중복되지 않도록 canonical 을 갖는다', () => {
    for (const page of ['privacy', 'terms', 'reward-policy', 'account-deletion']) {
      expect(read(`public/${page}.html`), page).toContain(
        `<link rel="canonical" href="https://success-planner-sand.vercel.app/${page}.html" />`
      );
    }
  });

  it('없는 주소는 한국어 404 안내로 떨어진다', () => {
    expect(existsSync(resolve(root, 'public/404.html'))).toBe(true);
    const html = read('public/404.html');
    expect(html).toContain('페이지를 찾을 수 없습니다');
    expect(html).toContain('name="robots" content="noindex"');
  });

  it('PWA manifest 가 한국어 앱 정보를 쓴다', () => {
    const vite = read('vite.config.js');
    expect(vite).toContain("lang: 'ko'");
    expect(vite).toContain("short_name: '성공플래너'");
  });
});
