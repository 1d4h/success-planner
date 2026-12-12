import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const read = (p: string) => readFileSync(resolve(root, p), 'utf8');

/**
 * 검색·공유 노출(SEO) 기본기 — 2026-12-10 퍼널 감사에서 지적된 P1 항목을 고정한다.
 *  - /robots.txt, /sitemap.xml 이 실제로 배포되는 public/ 에 있다
 *  - 첫 화면 HTML 이 canonical·자체 og:image·파비콘을 갖는다(외부 이미지 CDN 의존 제거)
 *  - 계정 삭제 안내가 앱의 실제 삭제 동작(계정 메뉴 → 계정 삭제)과 같은 말을 한다
 */
describe('SEO·메타 기본기', () => {
  it('robots.txt 가 검색 허용과 sitemap 위치를 알린다', () => {
    const robots = read('public/robots.txt');
    expect(robots).toContain('User-agent: *');
    expect(robots).toContain('Allow: /');
    expect(robots).toContain('Disallow: /api/');
    expect(robots).toContain('Sitemap: https://success-planner-sand.vercel.app/sitemap.xml');
  });

  it('sitemap.xml 이 공개 페이지 5개를 담는다', () => {
    const map = read('public/sitemap.xml');
    expect(map).toContain('<urlset');
    for (const path of ['/', '/privacy.html', '/terms.html', '/reward-policy.html', '/account-deletion.html']) {
      expect(map).toContain(`https://success-planner-sand.vercel.app${path}<`);
    }
  });

  it('첫 화면 HTML 이 canonical·og:image·파비콘·구조화 데이터를 갖는다', () => {
    const html = read('index.source.html');
    expect(html).toContain('<link rel="canonical" href="https://success-planner-sand.vercel.app/" />');
    expect(html).toContain('property="og:image" content="https://success-planner-sand.vercel.app/og-image.png"');
    expect(html).toContain('name="twitter:card" content="summary_large_image"');
    expect(html).toContain('<link rel="icon" href="/favicon.ico"');
    expect(html).toContain('application/ld+json');
    // 외부 이미지 CDN(flaticon) 의존이 남아 있지 않다
    expect(html).not.toContain('cdn-icons-png.flaticon.com');
  });

  it('og 이미지·파비콘 파일이 실제로 있다', () => {
    for (const file of ['public/og-image.png', 'public/favicon.ico', 'public/apple-touch-icon.png', 'public/icon-192.png', 'public/icon-512.png', 'public/icon-maskable-512.png']) {
      expect(existsSync(resolve(root, file)), file).toBe(true);
    }
  });

  it('PWA manifest 가 자체 아이콘을 쓴다', () => {
    const vite = read('vite.config.js');
    expect(vite).toContain("'/icon-192.png'");
    expect(vite).toContain("'/icon-512.png'");
    expect(vite).toContain("'/icon-maskable-512.png'");
    expect(vite).not.toContain('cdn-icons-png.flaticon.com');
  });

  it('PWA 아이콘 PNG 가 매니페스트에 적은 크기 그대로다', () => {
    // PNG IHDR: 16바이트 뒤 width(4) height(4) big-endian
    const size = (file: string) => {
      const buf = readFileSync(resolve(root, file));
      return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
    };
    expect(size('public/icon-192.png')).toEqual([192, 192]);
    expect(size('public/icon-512.png')).toEqual([512, 512]);
    expect(size('public/icon-maskable-512.png')).toEqual([512, 512]);
    expect(size('public/apple-touch-icon.png')).toEqual([180, 180]);
  });

  it('파비콘 SVG 가 브랜드 마크다(Vite 기본 로고가 아니다)', () => {
    const svg = read('public/favicon.svg');
    expect(svg).not.toContain('#863bff'); // Vite 기본 번개 로고 색
    expect(svg).toContain('#6366F1');     // 브랜드 그라데이션 시작
    expect(svg).toContain('#EC4899');     // 브랜드 그라데이션 끝
  });

  it('홈 화면에 추가할 때 쓰는 앱 이름이 manifest short_name 과 같다', () => {
    // 2026-12-12 P3: html 은 "Success Planner", manifest 는 "성공플래너" 로 갈라져 있었다.
    const title = read('index.source.html').match(
      /name="apple-mobile-web-app-title" content="([^"]*)"/
    )?.[1];
    const shortName = read('vite.config.js').match(/short_name:\s*'([^']*)'/)?.[1];
    expect(title).toBe('성공플래너');
    expect(title).toBe(shortName);
  });
});

describe('로그인 기능에 맞춘 법적 고지 동기화', () => {
  it('개인정보 처리방침이 계정·동기화·Supabase 를 실제 동작대로 고지한다', () => {
    const p = read('public/privacy.html');
    const m = p.match(/버전 (\d+)\.(\d+)/);
    const [major, minor] = [Number(m![1]), Number(m![2])];
    expect(major * 100 + minor).toBeGreaterThanOrEqual(102);
    expect(p).toContain('Supabase Auth');
    expect(p).toContain('계정 동기화 기록');
    expect(p).toContain('행 수준 보안');
    expect(p).toContain('로그인 없이 체험하기');
  });

  it('계정 및 데이터 삭제 안내가 앱 안 삭제 경로와 즉시 삭제를 설명한다', () => {
    const d = read('public/account-deletion.html');
    expect(d).toContain('계정 삭제');
    expect(d).toContain('내 기록 초기화');
    expect(d).toContain('즉시 삭제');
    expect(d).toContain('90일');
    // 예전의 "회사가 보관하는 계정 데이터는 없습니다" 문구는 실제 동작과 다르므로 남아 있으면 안 된다
    expect(d).not.toContain('회사가 보관하는 계정 데이터는 없습니다');
  });
});
