import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

// 하단 탭바는 노출 탭 수가 1차 2개 / 2차 5개로 달라진다.
// 예전 `grid-template-columns: repeat(5, 1fr)` 은 2개 탭일 때 5칸 중 2칸만 써서
// 탭이 왼쪽으로 쏠렸다. 지금은 보이는 탭 수만큼 1/n 폭을 채우는지 CSS 로 확인한다.
const here = dirname(fileURLToPath(import.meta.url));
const cssPath = resolve(here, '../../index.css');

function ruleBlock(css: string, selector: string): string {
  const start = css.indexOf(`${selector} {`);
  if (start === -1) return '';
  return css.slice(start, css.indexOf('}', start) + 1);
}

describe('하단 탭바 균등 배치 (index.css)', () => {
  const css = readFileSync(cssPath, 'utf8');
  const block = ruleBlock(css, '.app-tabbar-list');

  it('.app-tabbar-list 규칙이 있다', () => {
    expect(block).not.toBe('');
  });

  it('탭 수와 무관하게 균등 분배한다 (grid-auto-flow: column + 1fr)', () => {
    expect(block).toContain('grid-auto-flow: column');
    expect(block).toContain('grid-auto-columns: 1fr');
  });

  it('넓은 화면에서 탭 하나가 너무 넓어지지 않게 한다 (탭 수 × 200px 상한)', () => {
    expect(block).toContain('var(--tab-count');
  });

  it('탭 수를 5로 고정하지 않는다 (repeat(5, 1fr) 금지)', () => {
    expect(block).not.toMatch(/grid-template-columns\s*:\s*repeat\(\s*5/);
  });
});
