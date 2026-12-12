import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

/**
 * 서비스워커 프리캐시 매니페스트 회귀 방지 — 2026-12-12 교차 확인 P1.
 *
 * 라이브 sw.js 의 precacheAndRoute 배열이 17건이었고 그 중 7개 URL(manifest.webmanifest,
 * apple-touch-icon.png, favicon.ico, favicon.svg, icon-192.png, icon-512.png,
 * icon-maskable-512.png)이 각각 2건씩 등록돼 있었다. vite-plugin-pwa 의
 * includeAssets/includeManifestIcons 가 additionalManifestEntries 로 넣은 항목과
 * workbox.globPatterns 가 dist 에서 다시 찾은 항목이 겹친 결과다. 같은 URL 이 서로 다른
 * 리비전으로 두 번 들어가면 workbox 가 설치 단계에서
 * add-to-cache-list-conflicting-entries 로 실패해 새 서비스워커가 활성화되지 않는다.
 *
 * dist/ 는 .gitignore 대상이라 새 클론에는 없다. 그래서
 *  - dist/sw.js 가 있으면(= 빌드 후) 산출물을 직접 파싱해 중복 0건을 확인하고,
 *  - 없으면 설정(vite.config.js) 쪽 단일 출처 불변식만 확인한다.
 */

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const SW_PATH = resolve(root, 'dist/sw.js');

/** 프리캐시에 정확히 1건씩만 있어야 하는 자산(PWA 설치·아이콘·매니페스트). */
const PRECACHED_ONCE = [
  'manifest.webmanifest',
  'apple-touch-icon.png',
  'favicon.ico',
  'favicon.svg',
  'icon-192.png',
  'icon-512.png',
  'icon-maskable-512.png'
];

/**
 * build/sw.js( minify 된 한 줄)에서 precacheAndRoute([...]) 배열의 url 만 뽑는다.
 * 문자열 리터럴 안의 대괄호에 흔들리지 않도록 따옴표 상태를 함께 따라간다.
 */
export function readPrecacheUrls(source: string): string[] {
  const marker = source.indexOf('precacheAndRoute(');
  if (marker < 0) throw new Error('precacheAndRoute( 를 찾지 못했습니다');
  const start = source.indexOf('[', marker);
  if (start < 0) throw new Error('precacheAndRoute 배열 시작([)을 찾지 못했습니다');

  let depth = 0;
  let quote: string | null = null;
  let end = -1;
  for (let i = start; i < source.length; i += 1) {
    const ch = source[i];
    if (quote) {
      if (ch === '\\') i += 1;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') quote = ch;
    else if (ch === '[') depth += 1;
    else if (ch === ']') {
      depth -= 1;
      if (depth === 0) {
        end = i;
        break;
      }
    }
  }
  if (end < 0) throw new Error('precacheAndRoute 배열 끝(])을 찾지 못했습니다');

  const body = source.slice(start, end + 1);
  return [...body.matchAll(/url:\s*(["'])(.+?)\1/g)].map((m) => m[2]);
}

describe.skipIf(!existsSync(SW_PATH))('dist/sw.js 프리캐시 매니페스트', () => {
  const urls = existsSync(SW_PATH) ? readPrecacheUrls(readFileSync(SW_PATH, 'utf8')) : [];
  const count = (url: string) => urls.filter((u) => u === url).length;

  it('precacheAndRoute 배열에 같은 URL 이 두 번 등록되지 않는다', () => {
    const duplicates = [...new Set(urls.filter((url, i) => urls.indexOf(url) !== i))];
    expect(duplicates).toEqual([]);
  });

  it('항목 수와 고유 URL 수가 같다(중복 0건)', () => {
    expect(urls.length).toBe(new Set(urls).size);
  });

  it('PWA 필수 자산 7개가 각각 정확히 1건씩 들어 있다', () => {
    for (const url of PRECACHED_ONCE) expect(count(url), url).toBe(1);
  });

  it('매니페스트가 비어 있지 않다(파서가 헛돌지 않았다)', () => {
    expect(urls.length).toBeGreaterThanOrEqual(PRECACHED_ONCE.length);
  });
});

describe('vite PWA 프리캐시 출처 단일화', () => {
  const vite = readFileSync(resolve(root, 'vite.config.js'), 'utf8');

  it('includeAssets·includeManifestIcons 로 자산을 다시 주입하지 않는다', () => {
    expect(vite).toMatch(/includeAssets:\s*\[\s*\]/);
    expect(vite).toMatch(/includeManifestIcons:\s*false/);
  });

  it('manifest.webmanifest 는 glob 에서 빼고 플러그인 등록 한 건만 남긴다', () => {
    const ignores = vite.match(/globIgnores:\s*\[([^\]]*)\]/)?.[1] ?? '';
    expect(ignores).toContain('manifest.webmanifest');
  });

  it('globPatterns 가 프리캐시 대상 확장자를 모두 담는다', () => {
    const glob = vite.match(/globPatterns:\s*\[([^\]]*)\]/)?.[1] ?? '';
    for (const ext of ['js', 'css', 'ico', 'png', 'svg', 'webmanifest']) {
      expect(glob, ext).toContain(ext);
    }
  });
});
