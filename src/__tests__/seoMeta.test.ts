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

describe('정책·법무 4면 공유 카드(OG·Twitter) 메타', () => {
  // 2026-12-13 이유영님 측 공유 미리보기 감사(A-2): /privacy.html·/terms.html 은 og:*·twitter:* 가
  // 0개여서 공유하면 제목만 있는 회색 카드가 됐다. 네 정책면 전부 같은 규격으로 고정한다.
  const BASE = 'https://success-planner-sand.vercel.app';
  const pages = ['privacy', 'terms', 'reward-policy', 'account-deletion'];
  const content = (html: string, key: string) =>
    html.match(new RegExp(`<meta (?:property|name)="${key}" content="([^"]*)"`))?.[1];

  for (const slug of pages) {
    const file = `public/${slug}.html`;
    const url = `${BASE}/${slug}.html`;

    it(`/${slug}.html 이 og:type·site_name·locale·title·description·url 을 갖고 canonical 과 일치한다`, () => {
      const html = read(file);
      const title = html.match(/<title>([^<]*)<\/title>/)?.[1];
      expect(content(html, 'og:type')).toBe('website');
      expect(content(html, 'og:site_name')).toBe('성공플래너');
      expect(content(html, 'og:locale')).toBe('ko_KR');
      expect(content(html, 'og:title')).toBe(title);
      expect(content(html, 'og:url')).toBe(url);
      expect(html).toContain(`<link rel="canonical" href="${url}" />`);
      // 카카오톡 카드 2줄(약 72자) 안에 들어가는 길이
      const desc = content(html, 'og:description') ?? '';
      expect(desc.length).toBeGreaterThanOrEqual(30);
      expect(desc.length).toBeLessThanOrEqual(72);
      // 같은 태그가 두 번 들어가 크롤러가 앞값만 읽는 일이 없어야 한다
      expect(html.match(/property="og:title"/g)?.length).toBe(1);
      expect(html.match(/name="twitter:title"/g)?.length).toBe(1);
    });

    it(`/${slug}.html 이 자체 og:image(1200×630·alt)와 twitter 카드를 선언한다`, () => {
      const html = read(file);
      const image = `${BASE}/og-image.png`;
      expect(content(html, 'og:image')).toBe(image);
      expect(content(html, 'og:image:width')).toBe('1200');
      expect(content(html, 'og:image:height')).toBe('630');
      expect((content(html, 'og:image:alt') ?? '').length).toBeGreaterThan(0);
      expect(content(html, 'twitter:card')).toBe('summary_large_image');
      expect(content(html, 'twitter:title')).toBe(content(html, 'og:title'));
      expect(content(html, 'twitter:description')).toBe(content(html, 'og:description'));
      expect(content(html, 'twitter:image')).toBe(image);
    });
  }

  it('공유 카드가 가리키는 og-image.png 가 실제 1200×630 이다', () => {
    const buf = readFileSync(resolve(root, 'public/og-image.png'));
    expect([buf.readUInt32BE(16), buf.readUInt32BE(20)]).toEqual([1200, 630]);
  });

  it('첫 화면의 twitter 설명이 og 설명과 같은 문장이다(A-5)', () => {
    const html = read('index.source.html');
    expect(content(html, 'twitter:description')).toBe(content(html, 'og:description'));
    expect((content(html, 'og:description') ?? '').length).toBeLessThanOrEqual(72);
    // SEO 설명(검색 결과용)은 더 긴 문장 그대로 둔다
    expect((html.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? '').length).toBeGreaterThan(72);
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
