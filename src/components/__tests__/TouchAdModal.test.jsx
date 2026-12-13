// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import TouchAdModal from '../TouchAdModal.jsx';

// ⭐ 터치 → 추천 카드 모달
//  - 추천 카드가 아직 없을 때(지금 배포본) 빈 모달에 「광고 보기」 버튼만 남지 않아야 한다.
//  - 375×812 감사(2026-12-13) P2-3: 첫 방문자가 빈 모달을 보고 당황하지 않게 안내 문구를 둔다.

const STATUS = { used: 0, limit: 3, remaining: 3, canWatch: true };

let container;
let root;

function render(props = {}) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root.render(
      <TouchAdModal
        open
        status={{ ...STATUS, ...props.status }}
        onWatch={vi.fn()}
        onClose={vi.fn()}
        busy={false}
        {...props}
      />,
    );
  });
}

beforeEach(() => {
  container = null;
  root = null;
});

afterEach(async () => {
  await act(async () => root?.unmount());
  container?.remove();
});

describe('오늘의 추천 카드 모달 — 빈 상태 안내', () => {
  it('카드 목록이 비면 준비 중 안내와 1~50P 안내를 보여 준다', () => {
    render();
    const empty = container.querySelector('[data-testid="touch-ad-empty"]');
    expect(empty).not.toBeNull();
    expect(empty.textContent).toContain('오늘의 추천 카드를 준비 중이에요');
    expect(empty.textContent).toContain('별을 누르면 광고를 보고 1~50P를 받을 수 있어요');
    // 빈 모달이라도 보상 버튼은 그대로 있다(누르면 광고 시청 흐름으로 간다)
    expect(container.textContent).toContain('광고 보고 1~50P 받기');
  });

  it('카드가 있으면 빈 상태 안내를 띄우지 않는다', () => {
    render({ cards: [{ id: 'c1', title: '추천 카드' }] });
    expect(container.querySelector('[data-testid="touch-ad-empty"]')).toBeNull();
  });

  it('닫기 버튼은 onClose 를 부른다', () => {
    const onClose = vi.fn();
    render({ onClose });
    act(() => container.querySelector('[aria-label="닫기"]').click());
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
