import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const read = (p: string) => readFileSync(resolve(root, p), 'utf8');

const BASE = 'https://success-planner-sand.vercel.app';
const meta = (html: string, key: string) =>
  html.match(new RegExp(`<meta (?:property|name)="${key}" content="([^"]*)"`))?.[1];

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

  it('sitemap.xml 이 랜딩·앱(/app)·가이드 4면·정책 4면 10개 URL 을 담는다', () => {
    // 2026-12-14: 첫 화면을 정적 랜딩으로 바꾸고 /guide/* 4면을 색인 대상에 넣었다.
    // 2026-12-16: /app 에도 정적 본문(#seo-static)을 넣어 "JS 없이 body 0자" 병목을 없앴으므로
    //             더는 사이트맵에서 빼 둘 이유가 없다 — /app 을 priority 0.9 로 넣는다.
    const map = read('public/sitemap.xml');
    expect(map).toContain('<urlset');
    for (const path of [
      '/',
      '/app',
      '/guide/miracle-morning.html',
      '/guide/habit-calendar.html',
      '/guide/goal-tree.html',
      '/guide/attendance.html',
      '/privacy.html',
      '/terms.html',
      '/reward-policy.html',
      '/account-deletion.html',
    ]) {
      expect(map).toContain(`https://success-planner-sand.vercel.app${path}<`);
    }
    // /app 이 앱 화면의 색인 대상으로 들어왔고 우선순위·갱신 주기를 갖는다
    expect(map).toMatch(
      /<loc>https:\/\/success-planner-sand\.vercel\.app\/app<\/loc>\s*<lastmod>2026-12-16<\/lastmod>\s*<changefreq>weekly<\/changefreq>\s*<priority>0\.9<\/priority>/,
    );
    // lastmod 는 면별 실제 수정일 — 2026-12-18 에 랜딩·가이드 4면·privacy·reward-policy 를 고쳤고,
    // /app 은 2026-12-16(정적 본문), terms·account-deletion 은 2026-12-14 그대로다.
    const lastmods = [...map.matchAll(/<lastmod>([^<]*)<\/lastmod>/g)].map((m) => m[1]);
    expect(lastmods.length).toBe(10);
    expect(new Set(lastmods)).toEqual(new Set(['2026-12-14', '2026-12-16', '2026-12-18']));
    expect(map).toMatch(/<loc>https:\/\/success-planner-sand\.vercel\.app\/<\/loc>\s*<lastmod>2026-12-18<\/lastmod>/);
    expect(map).toMatch(/<loc>https:\/\/success-planner-sand\.vercel\.app\/privacy\.html<\/loc>\s*<lastmod>2026-12-18<\/lastmod>/);
  });

  it('앱 HTML 이 canonical·og:image·파비콘·구조화 데이터를 갖는다', () => {
    const html = read('index.source.html');
    expect(html).toContain(`<link rel="canonical" href="${BASE}/app" />`);
    expect(html).toContain('property="og:image" content="https://success-planner-sand.vercel.app/og-image.png"');
    expect(html).toContain('name="twitter:card" content="summary_large_image"');
    expect(html).toContain('<link rel="icon" href="/favicon.ico"');
    expect(html).toContain('application/ld+json');
    // 외부 이미지 CDN(flaticon) 의존이 남아 있지 않다
    expect(html).not.toContain('cdn-icons-png.flaticon.com');
  });

  it('앱 HTML(noscript)이 JS 를 켜 달라는 한 줄만 덧붙인다 — 요약·링크는 #seo-static 이 맡는다', () => {
    // 2026-12-14: 초기 HTML 본문이 0자였던 병목(P0)의 보조 대비책으로 noscript 에 요약·링크를 넣었다.
    // 2026-12-16: 본문을 #seo-static 으로 옮겼으므로 noscript 가 같은 내용을 되풀이하지 않는다.
    const html = read('index.source.html');
    expect(html).toContain('<noscript>');
    const noscript = html.match(/<noscript>([\s\S]*?)<\/noscript>/)?.[1] ?? '';
    expect(noscript).toContain('JavaScript 를 켜면');
    expect(noscript).not.toContain('<a ');
    // JS 를 실행하지 않아도 읽을 본문은 충분하다(#seo-static 이 1,500자 안팎)
    const body = html
      .slice(html.indexOf('<body>'))
      .replace(/<script[\s\S]*?<\/script>/g, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ');
    expect(body.trim().length).toBeGreaterThan(1200);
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

  it('PWA manifest 가 설치형 앱을 /app 으로 열고 scope 를 / 로 둔다', () => {
    // 첫 화면(/)이 랜딩으로 바뀌었으므로 start_url 이 / 이면 설치형 앱이 소개 페이지로 열린다.
    const vite = read('vite.config.js');
    expect(vite).toContain("start_url: '/app'");
    expect(vite).toContain("scope: '/'");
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

  it('스토어 아이콘(icon-512.png)이 알파 채널 있는 32-bit PNG(RGBA)다', () => {
    // Play 업로드 규격(512×512 · 32-bit PNG) — IHDR 색상 유형 6 = RGBA, bit depth 8
    const buf = readFileSync(resolve(root, 'public/icon-512.png'));
    expect(buf.readUInt8(24)).toBe(8); // bit depth
    expect(buf.readUInt8(25)).toBe(6); // color type: RGBA
  });

  it('파비콘 SVG 가 브랜드 마크다(Vite 기본 로고가 아니다)', () => {
    const svg = read('public/favicon.svg');
    expect(svg).not.toContain('#863bff'); // Vite 기본 번개 로고 색
    expect(svg).toContain('#6366F1');     // 브랜드 그라디언트 시작
    expect(svg).toContain('#EC4899');     // 브랜드 그라디언트 끝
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

/**
 * 2026-12-14 — 첫 화면(/)을 정적 랜딩으로 분리하고 가이드 4면을 추가했다.
 * 색인 병목이 "크롤러가 읽을 본문 0자" 였으므로, 랜딩·가이드가 본문과 내부 링크를 실제로 갖는지 고정한다.
 */
/**
 * 2026-12-16 — /app 은 React 가 #root 안만 그리는 CSR 셸이라 JS 를 끄면 body 본문이 0자였다
 * (12-16 실측: noscript 1,222B + 링크 9개뿐). 크롤러가 읽을 정적 본문을 #root 바깥에 두고,
 * 첫 페인트 뒤에 화면 밖으로 옮기는 방식으로 고정한다(사용자 화면 영향 0).
 */
describe('/app 정적 본문(#seo-static)', () => {
  const html = () => read('index.source.html');
  const block = () => {
    const h = html();
    const start = h.indexOf('<div id="seo-static">');
    expect(start).toBeGreaterThan(-1);
    return h.slice(start, h.indexOf('<noscript>', start));
  };

  it('#root 바깥에 h1 1개·읽을 본문·내부 링크를 가진 정적 블록이 있다', () => {
    const h = html();
    // React 는 #root 내부만 그린다 — 정적 본문은 #root 뒤 형제로 둔다
    expect(h.indexOf('<div id="root"></div>')).toBeLessThan(h.indexOf('<div id="seo-static">'));
    const b = block();
    expect(b.match(/<h1[\s>]/g)?.length).toBe(1);
    // 문서 전체에서 h1 은 하나(noscript 의 제목은 문단으로 내렸다)
    expect(h.match(/<h1[\s>]/g)?.length).toBe(1);
    const text = b.replace(/<!--[\s\S]*?-->/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    expect(text.length).toBeGreaterThan(700);
    for (const href of [
      '/',
      '/guide/miracle-morning.html',
      '/guide/habit-calendar.html',
      '/guide/goal-tree.html',
      '/guide/attendance.html',
      '/privacy.html',
      '/terms.html',
      '/reward-policy.html',
      '/account-deletion.html',
    ]) {
      expect(b, href).toContain(`href="${href}"`);
    }
  });

  it('정적 본문의 수치가 앱의 실제 동작과 같다', () => {
    const b = block();
    for (const value of ['05:00~08:00', '+10P', '+7P', '+5P', '+100P', '「로그인 없이 체험하기」']) {
      expect(b, value).toContain(value);
    }
    // 1차(2탭) 빌드에 없는 기능은 정적 본문에도 쓰지 않는다
    for (const banned of ['만보기', '리워드 상점', '멤버십']) {
      expect(b, banned).not.toContain(banned);
    }
  });

  it('마운트 뒤 정적 본문이 탭 순서·접근성 트리에서 빠진다(tabindex=-1 · aria-hidden)', () => {
    // 2026-12-16 P2: 화면 밖으로 비켜난 정적 본문의 링크에 Tab 이 멈추고,
    // 스크린리더가 마운트된 앱과 h1·본문을 두 번 읽었다.
    const main = read('src/main.jsx');
    expect(main).toContain("getElementById('seo-static')");
    expect(main).toMatch(/querySelectorAll\('a'\)/);
    expect(main).toContain("setAttribute('tabindex', '-1')");
    expect(main).toContain("setAttribute('aria-hidden', 'true')");
    // 두 처리는 app-ready 와 같은 함수(같은 시점)에서 한다 — 숨김·탭 제외·트리 제외가 갈라지면 안 된다
    const retire = main.slice(main.indexOf('function retireSeoStatic'), main.indexOf('requestAnimationFrame'));
    expect(retire).toContain("setAttribute('tabindex', '-1')");
    expect(retire).toContain("setAttribute('aria-hidden', 'true')");
    expect(retire).toContain("classList.add('app-ready')");
    // 초기 HTML 에는 aria-hidden 이 없어야 한다 — JS 를 끈 환경(크롤러 포함)은 본문을 그대로 읽는다
    expect(html().match(/id="seo-static"[^>]*aria-hidden/)).toBeNull();
  });

  it('주간 완주 보너스 문구가 실제 동작(광고 끝까지 시청)을 함께 적는다', () => {
    // 앱의 주간 완주 보너스(+100P)는 7일을 채운 뒤 보상형 광고를 끝까지 봐야 지급된다
    // (src/components/WeeklyAttendanceCard.jsx). 정적 본문도 같은 조건을 적는다.
    const b = block();
    expect(b).toContain('광고를 끝까지 보면 +100P');
    expect(b).toContain('(주 1회)');
    const card = read('src/components/WeeklyAttendanceCard.jsx');
    expect(card).toContain('광고를 끝까지 보면');
  });

  it('앱이 첫 화면을 그린 뒤에만 화면 밖으로 옮긴다(사용자 화면 영향 0)', () => {
    const h = html();
    // 정적 블록을 먼저 숨기면 하얀 화면이 보인다 — 숨김은 body.app-ready 가 붙은 뒤에만 적용된다
    expect(h).toContain('body.app-ready #seo-static');
    expect(h).toContain('position: absolute; left: -9999px');
    // #seo-static 자체에는 처음부터 숨기는 규칙(display:none 등)을 두지 않는다
    const style = h.match(/<style>([\s\S]*?)<\/style>/)?.[1] ?? '';
    expect(style).toContain('#seo-static');
    expect(style).not.toMatch(/#seo-static\s*{[^}]*display\s*:\s*none/);
    // 숨기는 주체는 마운트 이후 코드 — 첫 페인트 두 번 뒤에 붙인다
    const main = read('src/main.jsx');
    expect(main).toContain("classList.add('app-ready')");
    expect(main).toContain('requestAnimationFrame');
  });
});

describe('첫 화면 정적 랜딩(/)·앱(/app) 분리', () => {
  const landing = () => read('public/landing.html');

  it('landing.html 이 첫 화면 본문·h1 1개·자기 canonical 을 갖는다', () => {
    const html = landing();
    expect(html.match(/<h1[\s>]/g)?.length).toBe(1);
    expect(html).toContain(`<link rel="canonical" href="${BASE}/" />`);
    expect(meta(html, 'og:url')).toBe(`${BASE}/`);
    expect(meta(html, 'og:type')).toBe('website');
    expect((html.match(/<h2[\s>]/g)?.length ?? 0)).toBeGreaterThanOrEqual(4);
    // 본문 텍스트(태그 제거) 2,000자 이상 — 크롤러가 읽을 내용이 있어야 한다
    const text = html.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    expect(text.length).toBeGreaterThan(2000);
  });

  it('landing.html 이 자체 og 이미지와 twitter 카드를 갖는다', () => {
    const html = landing();
    expect(meta(html, 'og:image')).toBe(`${BASE}/og-image.png`);
    expect(meta(html, 'og:image:width')).toBe('1200');
    expect(meta(html, 'og:image:height')).toBe('630');
    expect(meta(html, 'twitter:card')).toBe('summary_large_image');
    expect(meta(html, 'twitter:title')).toBe(meta(html, 'og:title'));
    expect(meta(html, 'twitter:image')).toBe(`${BASE}/og-image.png`);
  });

  it('landing.html 이 앱(/app)·가이드 4면·정책 4면으로 링크한다', () => {
    const html = landing();
    expect(html).toContain('href="/app"');
    for (const slug of ['miracle-morning', 'habit-calendar', 'goal-tree', 'attendance']) {
      expect(html, slug).toContain(`href="/guide/${slug}.html"`);
    }
    for (const page of ['/privacy.html', '/terms.html', '/reward-policy.html', '/account-deletion.html']) {
      expect(html, page).toContain(`href="${page}"`);
    }
    expect(html).toContain('application/ld+json');
    expect(html).toContain('"@type": "FAQPage"');
  });

  it('landing.html 이 앱의 실제 수치와 1차 출시 기능만 적는다', () => {
    const html = landing();
    // 실제 앱 값(2026-12-14 기준 src/lib/checkIn.ts·weeklyAttendance.ts·reward-policy.html)
    expect(html).toContain('05:00~08:00');
    expect(html).toContain('+10P');
    expect(html).toContain('+7P');
    expect(html).toContain('+5P');
    expect(html).toContain('+100P');
    expect(html).toContain('1~50P');
    // 1차(2탭) 빌드에 없는 기능은 문안에 쓰지 않는다(주석 제외)
    const visible = html.replace(/<!--[\s\S]*?-->/g, ' ');
    for (const banned of ['만보기', '리워드 상점', '멤버십']) {
      expect(visible, banned).not.toContain(banned);
    }
    // 카카오 로그인은 2026-12-15 비즈 앱 전환으로 열렸다 — 랜딩도 넷 다 로그인 수단으로 적는다
    expect(html).toContain('카카오 로그인도 쓸 수 있습니다');
    expect(html).not.toContain('카카오 로그인은 준비 중');
    // 포인트 혜택(테마·뱃지)은 1차 빌드에서 아직 잠겨 있다
    expect(html).toContain('혜택 사용은 다음 단계에서 열립니다');
  });

  it('landing.html 이 루트로 돌아온 로그인·재설정 콜백을 앱(/app)으로 넘긴다', () => {
    const html = landing();
    // 랜딩은 정적 HTML 이라 ?code=·#access_token= 을 처리하지 못한다 — 앱으로 넘겨야 로그인이 끝난다
    expect(html).toContain("location.replace('/app' + s + h)");
    expect(html).toContain('code|error|error_code');
    expect(html).toContain('access_token|error|type');
  });

  it('vercel.json 이 / 를 랜딩으로, /app 을 앱으로, /app.html 을 /app 으로 보낸다', () => {
    type Route = { src: string; dest: string; headers?: Record<string, string> };
    const cfg = JSON.parse(read('vercel.json')) as {
      routes?: Route[];
      rewrites?: { source: string; destination: string }[];
      redirects?: { source: string; destination: string; permanent?: boolean; statusCode?: number }[];
    };
    // rewrites 는 파일시스템보다 뒤에 적용되므로(index.html 이 먼저 잡힌다) `/` 는 routes 로 보낸다
    const root = (cfg.routes ?? []).find((r) => r.src === '^/$');
    expect(root?.dest).toBe('/landing.html');

    // routes 로 내보내는 응답은 전역 headers 가 붙지 않는다(2026-12-14 실서버 확인) — 라우트에 보안 헤더를 직접 붙인다
    const needed: Record<string, string> = {
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'X-Frame-Options': 'SAMEORIGIN',
      'Content-Security-Policy': "frame-ancestors 'self'; object-src 'none'; base-uri 'self'",
      'Permissions-Policy': 'geolocation=(), microphone=(), camera=(), usb=(), display-capture=()'
    };
    expect(root?.headers).toEqual(needed);
    // 전역 규칙도 그대로 남아 있다(다른 모든 경로)
    const globalHeaders = (JSON.parse(read('vercel.json')).headers as { headers: { key: string; value: string }[] }[])[0].headers;
    for (const [key, value] of Object.entries(needed)) {
      expect(globalHeaders).toContainEqual({ key, value });
    }

    expect(cfg.rewrites).toContainEqual({ source: '/app', destination: '/index.html' });
    // 301 (permanent: true 는 Vercel 에서 308 이 된다)
    expect(cfg.redirects).toContainEqual({ source: '/app.html', destination: '/app', statusCode: 301 });
    // 끝 슬래시(/app/)로 들어와도 앱이 열린다 — 2026-12-14 실서버 교차 확인 P3-2
    expect(cfg.redirects).toContainEqual({ source: '/app/', destination: '/app', statusCode: 301 });
    // 기존 확장자 없는 정책 URL 리라이트는 그대로 유지
    for (const page of ['privacy', 'terms', 'reward-policy', 'account-deletion']) {
      expect(cfg.rewrites).toContainEqual({ source: `/${page}`, destination: `/${page}.html` });
    }
  });

  it('랜딩·약관은 만보기 같은 미출시 기능을 광고하지 않는다 — 처리방침은 v1.7 미수집 고지 한 곳만', () => {
    for (const file of ['public/landing.html', 'public/terms.html']) {
      const visible = read(file).replace(/<!--[\s\S]*?-->/g, ' ');
      expect(visible, file).not.toContain('만보기');
    }
    // 2026-12-18 v1.7: 현행 1차 출시 버전(2탭)에서는 걸음 센서(만보기) 정보를 수집하지 않는다는
    // 고지 한 곳에만 '만보기'가 나온다 — 기능을 홍보하는 문구가 아니다.
    const privacy = read('public/privacy.html').replace(/<!--[\s\S]*?-->/g, ' ');
    expect(privacy).toContain('현재 1차 출시 버전(루틴·목표·달력 2탭)에서는 걸음 센서(만보기) 정보를 수집하지 않으며');
    // 하단 개정 이력(이력 문단)을 뺀 본문에는 v1.7 정정 문장의 두 곳에만 '만보기'가 나온다
    const privacyBody = privacy.replace(/<footer>[\s\S]*?<\/footer>/g, ' ');
    expect((privacyBody.match(/만보기/g) ?? []).length).toBe(2);
  });

  it('랜딩 히어로 CTA가 /app?start=guest 로 연결되고 1분 체험 문구를 쓴다', () => {
    const html = landing();
    // 2026-12-18 1-06 §4 ① — 랜딩의 체험 버튼은 로그인 폼을 건너뛰고 게스트로 바로 연다
    expect(html).toContain('href="/app?start=guest"');
    expect(html).toContain('로그인 없이 1분 체험 →');
    expect(html).toContain('가입 없이 시작하고, 저장할 때 로그인해요');
    // 로그인 홈(/app)으로 가는 내비·푸터 링크도 남아 있다
    expect(html).toContain('href="/app"');
  });
});

describe('가이드 4면(/guide/*)', () => {
  const slugs = ['miracle-morning', 'habit-calendar', 'goal-tree', 'attendance'] as const;

  for (const slug of slugs) {
    const file = `public/guide/${slug}.html`;

    it(`${file} 이 600자 이상 본문·h1 1개·자기 canonical 을 갖는다`, () => {
      const html = read(file);
      expect(html.match(/<h1[\s>]/g)?.length).toBe(1);
      expect(html).toContain(`<link rel="canonical" href="${BASE}/guide/${slug}.html" />`);
      const text = html
        .replace(/<!--[\s\S]*?-->/g, ' ')
        .replace(/<script[\s\S]*?<\/script>/g, ' ')
        .replace(/<style[\s\S]*?<\/style>/g, ' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ');
      // 브리프 기준 600자 — 실제로는 1,800자 이상이지만 하한선을 고정한다
      expect(text.length).toBeGreaterThan(1200);
      expect((html.match(/<h2[\s>]/g)?.length ?? 0)).toBeGreaterThanOrEqual(3);
    });

    it(`${file} 이 OG·Twitter 메타를 갖고 canonical 과 URL 이 같다`, () => {
      const html = read(file);
      const url = `${BASE}/guide/${slug}.html`;
      expect(meta(html, 'og:type')).toBe('article');
      expect(meta(html, 'og:site_name')).toBe('성공플래너');
      expect(meta(html, 'og:url')).toBe(url);
      // <title> 은 검색 결과용으로 사이트명을 붙이고, og:title 은 카드용 짧은 제목(앞부분 그대로)
      const title = html.match(/<title>([^<]*)<\/title>/)?.[1] ?? '';
      expect(title.startsWith(meta(html, 'og:title') ?? '\u0000')).toBe(true);
      expect(meta(html, 'og:image')).toBe(`${BASE}/og-image.png`);
      expect(meta(html, 'og:image:width')).toBe('1200');
      expect(meta(html, 'og:image:height')).toBe('630');
      expect(meta(html, 'twitter:card')).toBe('summary_large_image');
      expect(meta(html, 'twitter:title')).toBe(meta(html, 'og:title'));
      expect((meta(html, 'og:description') ?? '').length).toBeGreaterThanOrEqual(30);
      expect((meta(html, 'og:description') ?? '').length).toBeLessThanOrEqual(72);
      expect(html.match(/property="og:title"/g)?.length).toBe(1);
      expect(html.match(/name="twitter:title"/g)?.length).toBe(1);
    });

    it(`${file} 이 랜딩(/)·앱(/app)·다른 가이드와 상호 링크한다`, () => {
      const html = read(file);
      expect(html).toContain('href="/"');
      expect(html).toContain('href="/app"');
      const others = slugs.filter((s) => s !== slug);
      for (const other of others) {
        expect(html, other).toContain(`href="/guide/${other}.html"`);
      }
    });

    it(`${file} 이 1차 출시에 없는 기능을 쓰지 않는다`, () => {
      // 주석은 사람에게 보이지 않으므로 뺀 “화면에 나가는 문구”만 검사한다
      const visible = read(file).replace(/<!--[\s\S]*?-->/g, ' ');
      for (const banned of ['만보기', '리워드 상점', '멤버십']) {
        expect(visible, banned).not.toContain(banned);
      }
    });
  }

  it('가이드 인덱스가 랜딩(/)에서 링크되고, 랜딩 링크를 가이드가 되돌려 링크한다', () => {
    const landing = read('public/landing.html');
    for (const slug of slugs) {
      expect(read(`public/guide/${slug}.html`)).toContain('href="/"');
      expect(landing).toContain(`/guide/${slug}.html`);
    }
  });
});

describe('정책·법무 4면 공유 카드(OG·Twitter) 메타', () => {
  // 2026-12-13 이유영님 측 공유 미리보기 감사(A-2): /privacy.html·/terms.html 은 og:*·twitter:* 가
  // 0개여서 공유하면 제목만 있는 회색 카드가 됐다. 네 정책면 전부 같은 규격으로 고정한다.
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

  it('앱 화면의 twitter 설명이 og 설명과 같은 문장이다(A-5)', () => {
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
