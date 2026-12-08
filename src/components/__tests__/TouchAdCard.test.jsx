// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import TouchAdCard from '../TouchAdCard.jsx';

// 오늘의 터치 3번 — 별(☆) 슬롯 3개를 직접 터치해 추천 카드 모달을 연다.
// 완료(★)·쿨다운·3/3 완료·busy 에서는 슬롯이 비활성화되고 안내 문구와 어긋나지 않아야 한다.

const BASE = {
  used: 0,
  limit: 3,
  remaining: 3,
  lastViewedAt: null,
  cooldownRemainingMs: 0,
  canWatch: true,
  reason: null,
};

let container;
let root;

function render(props = {}) {
  const onTouch = vi.fn();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root.render(
      <TouchAdCard
        status={{ ...BASE, ...props.status }}
        onTouch={onTouch}
        busy={props.busy ?? false}
        demoMode={props.demoMode ?? false}
      />,
    );
  });
  return { onTouch };
}

const stars = () => [...container.querySelectorAll('button.touch-star-slot')];
const text = () => container.textContent;

beforeEach(() => {
  container = null;
  root = null;
});

afterEach(async () => {
  await act(async () => root?.unmount());
  container?.remove();
});

describe('오늘의 터치 3번 — 별(☆) 슬롯 터치', () => {
  it('미완료 별 3개는 실제 <button>이고, 터치하면 onTouch(추천 카드 모달)가 호출된다', () => {
    const { onTouch } = render();

    const slots = stars();
    expect(slots).toHaveLength(3);
    for (const slot of slots) {
      expect(slot.tagName).toBe('BUTTON');
      expect(slot.getAttribute('type')).toBe('button');
      expect(slot.disabled).toBe(false);
      expect(slot.tabIndex).toBe(0); // 키보드 Tab + Enter/Space 로도 열린다
      expect(slot.getAttribute('aria-label')).toContain('터치해서 오늘의 추천 카드 열기');
    }
    expect(container.querySelector('[role="group"]').getAttribute('aria-label')).toContain('0회 적립, 3회 남음');

    act(() => slots[0].click());
    expect(onTouch).toHaveBeenCalledTimes(1);
    act(() => slots[2].click());
    expect(onTouch).toHaveBeenCalledTimes(2);
  });

  it('완료된 별(★)은 disabled 이고, 눌러도 모달이 열리지 않는다', () => {
    const { onTouch } = render({ status: { used: 1, remaining: 2 } });

    const slots = stars();
    expect(slots[0].disabled).toBe(true);
    expect(slots[0].getAttribute('aria-label')).toContain('적립 완료');
    expect(slots[1].disabled).toBe(false);
    expect(slots[2].disabled).toBe(false);

    act(() => slots[0].click());
    expect(onTouch).not.toHaveBeenCalled();

    act(() => slots[1].click());
    expect(onTouch).toHaveBeenCalledTimes(1);
  });

  it('쿨다운 중에는 세 별 모두 비활성화되고 「쿨다운 중」으로 안내한다', () => {
    const { onTouch } = render({
      status: { used: 1, remaining: 2, canWatch: false, reason: 'COOLDOWN', cooldownRemainingMs: 45_000 },
    });

    const slots = stars();
    expect(slots).toHaveLength(3);
    for (const slot of slots) {
      expect(slot.disabled).toBe(true);
    }
    expect(slots[1].getAttribute('aria-label')).toContain('쿨다운 중');
    expect(slots[2].getAttribute('aria-label')).toContain('쿨다운 중');
    expect(text()).toContain('45초 남음');
    expect(text()).toContain('다음 광고까지 잠시 기다려 주세요');

    act(() => slots[2].click());
    expect(onTouch).not.toHaveBeenCalled();
  });

  it('3/3 모두 완료하면 세 별 모두 비활성화되고 「내일 다시 가능」으로 안내한다', () => {
    const { onTouch } = render({
      status: { used: 3, remaining: 0, canWatch: false, reason: 'DAILY_LIMIT' },
    });

    const slots = stars();
    for (const slot of slots) {
      expect(slot.disabled).toBe(true);
      expect(slot.getAttribute('aria-label')).toContain('적립 완료');
    }
    expect(text()).toContain('내일 다시 가능');
    expect(text()).toContain('오늘의 터치 3번을 모두 마쳤어요');

    act(() => slots[0].click());
    expect(onTouch).not.toHaveBeenCalled();
  });

  it('광고 처리 중(busy)에는 별 슬롯도 비활성화된다', () => {
    const { onTouch } = render({ busy: true });

    for (const slot of stars()) {
      expect(slot.disabled).toBe(true);
    }
    act(() => stars()[0].click());
    expect(onTouch).not.toHaveBeenCalled();
  });

  it('하단 「터치하고 1~50P 받기」 버튼은 그대로 동작한다(별 슬롯과 같은 동작)', () => {
    const { onTouch } = render();

    const mainButton = [...container.querySelectorAll('button')].find((b) => b.textContent.includes('터치하고 1~50P 받기'));
    expect(mainButton).toBeDefined();
    expect(mainButton.disabled).toBe(false);
    act(() => mainButton.click());
    expect(onTouch).toHaveBeenCalledTimes(1);
  });
});
