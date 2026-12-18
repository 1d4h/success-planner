// @vitest-environment jsdom
/**
 * 웹 전용 쿠팡 파트너스 다이나믹 배너 (2026-12-18 · 결제 0원)
 *
 *  · 정적 랜딩(/)과 가이드 4면(/guide/*.html) 하단에만 배너 자리(data-coupang-banner)를 둔다.
 *  · 공유 스크립트 public/js/coupang-banner.js 가 웹 환경에서만 iframe 을 만들어 붙인다.
 *  · Android Capacitor 네이티브 앱(Capacitor.isNativePlatform() === true)에서는
 *    iframe 을 만들지도, 자리를 노출하지도 않는다(Play 심사·AdMob 정책 보호).
 *  · 대가성 고지 문구를 배너와 함께 표시한다.
 *  · 웹 AdSense(ads.txt 포함)는 보류 확정이라 어디에도 넣지 않는다.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const read = (p: string) => readFileSync(resolve(root, p), 'utf8');

const SCRIPT = read('public/js/coupang-banner.js');
const NOTICE = '이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.';
const PAGES = [
  'public/landing.html',
  'public/guide/miracle-morning.html',
  'public/guide/habit-calendar.html',
  'public/guide/goal-tree.html',
  'public/guide/attendance.html',
] as const;

function slotHtml(subId: string | null = 'successplanner-home') {
  const sub = subId === null ? '' : ` data-subid="${subId}"`;
  return `<section class="partner-ad" aria-label="쿠팡 파트너스 광고" data-coupang-banner${sub} hidden>
    <p class="partner-ad-head"><span class="partner-ad-tag">광고</span><span>쿠팡 파트너스</span></p>
    <div class="partner-ad-frame" data-coupang-frame></div>
    <p class="partner-ad-notice">${NOTICE}</p>
  </section>`;
}

function runScript() {
  // public/js/coupang-banner.js 는 일반 스크립트(IIFE) — 전역 스코프에서 그대로 실행한다.
  new Function(SCRIPT)();
}

type CapGlobal = { Capacitor?: unknown };

beforeEach(() => {
  document.body.innerHTML = slotHtml();
  delete (window as unknown as CapGlobal).Capacitor;
});

afterEach(() => {
  delete (window as unknown as CapGlobal).Capacitor;
  document.body.innerHTML = '';
});

describe('쿠팡 파트너스 배너 스크립트 — 웹/네이티브 분기', () => {
  it('웹에서는 자리를 보이고 iframe 을 만들어 쿠팡 파트너스 위젯(AF0802507·1048517)을 띄운다', () => {
    runScript();
    const slot = document.querySelector('[data-coupang-banner]') as HTMLElement;
    expect(slot.hidden).toBe(false);
    expect(slot.getAttribute('data-coupang-mounted')).toBe('true');

    const iframe = document.querySelector('[data-coupang-frame] iframe') as HTMLIFrameElement;
    expect(iframe).not.toBeNull();
    const url = new URL(iframe.getAttribute('src') || '');
    expect(url.origin + url.pathname).toBe('https://ads-partners.coupang.com/widgets.html');
    expect(url.searchParams.get('id')).toBe('1048517');
    expect(url.searchParams.get('template')).toBe('carousel');
    expect(url.searchParams.get('trackingCode')).toBe('AF0802507');
    expect(url.searchParams.get('subId')).toBe('successplanner-home');
    expect(url.searchParams.get('width')).toBe('335');
    expect(url.searchParams.get('height')).toBe('140');
    expect(iframe.getAttribute('loading')).toBe('lazy');
    expect(iframe.getAttribute('referrerpolicy')).toBe('unsafe-url');
    expect(iframe.getAttribute('title')).toContain('쿠팡 파트너스');
    // 대가성 고지 문구가 배너 자리 안에 함께 보인다
    expect(slot.textContent).toContain('광고');
    expect(slot.textContent).toContain(NOTICE);
    // 두 번 실행해도 iframe 은 하나
    runScript();
    expect(document.querySelectorAll('[data-coupang-frame] iframe').length).toBe(1);
  });

  it('Capacitor 네이티브 앱(isNativePlatform() === true)에서는 iframe 을 만들지도, 자리를 보이지도 않는다', () => {
    (window as unknown as CapGlobal).Capacitor = { isNativePlatform: () => true };
    runScript();
    const slot = document.querySelector('[data-coupang-banner]') as HTMLElement;
    expect(slot.hidden).toBe(true);
    expect(slot.querySelector('iframe')).toBeNull();
    expect(document.querySelectorAll('iframe').length).toBe(0);
    expect(document.documentElement.innerHTML).not.toContain('ads-partners.coupang.com');
  });

  it('Capacitor 객체가 있는데 웹 여부를 확인할 수 없으면 안전하게 네이티브로 본다(광고 미로드)', () => {
    (window as unknown as CapGlobal).Capacitor = {};
    runScript();
    expect(document.querySelectorAll('iframe').length).toBe(0);
    expect((document.querySelector('[data-coupang-banner]') as HTMLElement).hidden).toBe(true);
  });

  it('Capacitor 가 있어도 isNativePlatform() 이 false 면(웹 런타임) 배너를 띄운다', () => {
    (window as unknown as CapGlobal).Capacitor = { isNativePlatform: () => false };
    runScript();
    expect(document.querySelectorAll('[data-coupang-frame] iframe').length).toBe(1);
  });

  it('data-subid 가 없으면 기본 subId successplanner 를 쓴다', () => {
    document.body.innerHTML = slotHtml(null);
    runScript();
    const src = document.querySelector('iframe')?.getAttribute('src') || '';
    expect(new URL(src).searchParams.get('subId')).toBe('successplanner');
  });

  it('스크립트가 Capacitor 네이티브 가드와 쿠팡 파트너스 추적 코드를 갖는다', () => {
    expect(SCRIPT).toContain('isNativePlatform');
    expect(SCRIPT).toContain('AF0802507');
    expect(SCRIPT).toContain('1048517');
    expect(SCRIPT).toMatch(/if \(isNativeApp\(\)\) return;/);
  });
});

describe('정적 랜딩·가이드 4면 — 배너 자리·고지·스크립트', () => {
  for (const file of PAGES) {
    it(`${file} 이 하단에 배너 자리·대가성 고지·공유 스크립트를 두고, 정적 iframe 이나 AdSense 는 넣지 않는다`, () => {
      const html = read(file);
      // 배너 자리는 main 안, 본문 마지막(</main> 직전)에 하나
      const slotAt = html.indexOf('data-coupang-banner');
      expect(slotAt).toBeGreaterThan(-1);
      expect(html.indexOf('data-coupang-banner', slotAt + 1)).toBe(-1);
      expect(slotAt).toBeLessThan(html.indexOf('</main>'));
      // 본문 마지막 블록(랜딩 #start · 가이드 「이어서 읽기」) 뒤, </main> 직전이다
      const beforeSlot = html.slice(0, slotAt);
      expect(beforeSlot).toContain(file.includes('/guide/') ? '이어서 읽기' : 'id="start"');
      // 자리는 처음에 hidden — 스크립트가 웹임을 확인한 뒤에만 연다
      expect(html).toMatch(/data-coupang-banner[^>]*\shidden(\s|>)/);
      expect(html).toContain('.partner-ad[hidden]{display:none}');
      // 대가성 고지 문구
      expect(html).toContain(NOTICE);
      expect(html).toContain('data-coupang-frame');
      // 공유 스크립트
      expect(html).toContain('<script src="/js/coupang-banner.js" defer></script>');
      // 정적 HTML 에 iframe/쿠팡 도메인이 미리 박혀 있지 않다(네이티브·JS 꺼짐 상태에서 로드 없음)
      expect(html).not.toMatch(/<iframe/i);
      expect(html).not.toContain('ads-partners.coupang.com');
      // 웹 AdSense 는 보류 확정 — 넣지 않는다
      expect(html).not.toMatch(/adsbygoogle|googlesyndication|google-adsense/i);
    });
  }

  it('페이지별 subId 로 유입 면을 구분한다', () => {
    expect(read('public/landing.html')).toContain('data-subid="successplanner-home"');
    expect(read('public/guide/miracle-morning.html')).toContain('data-subid="successplanner-morning"');
    expect(read('public/guide/habit-calendar.html')).toContain('data-subid="successplanner-habit"');
    expect(read('public/guide/goal-tree.html')).toContain('data-subid="successplanner-goal"');
    expect(read('public/guide/attendance.html')).toContain('data-subid="successplanner-attend"');
  });

  it('웹 AdSense 파일(ads.txt)을 추가하지 않았다 — app-ads.txt(AdMob)만 그대로다', () => {
    expect(existsSync(resolve(root, 'public/ads.txt'))).toBe(false);
    expect(read('public/app-ads.txt')).toContain('google.com, pub-7511857276293910, DIRECT, f08c47fec0942fa0');
    // 앱 셸(/app)에는 쿠팡 배너를 넣지 않는다(네이티브 앱은 이 화면만 연다)
    const appHtml = read('index.source.html');
    expect(appHtml).not.toContain('data-coupang-banner');
    expect(appHtml).not.toContain('coupang-banner.js');
  });
});
