// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { setupServiceWorkerRefresh, SW_UPDATE_CHECK_MS } from '../swRefresh';

function makeServiceWorker(update = vi.fn(async () => {})) {
  return {
    getRegistration: vi.fn(async () => ({ update })),
    update
  };
}

function setVisibility(doc, state) {
  Object.defineProperty(doc, 'visibilityState', { value: state, configurable: true });
  doc.dispatchEvent(new Event('visibilitychange'));
}

describe('setupServiceWorkerRefresh', () => {
  it('앱을 열 때 한 번 서비스워커 업데이트를 확인한다', async () => {
    const sw = makeServiceWorker();
    const cleanup = setupServiceWorkerRefresh({ serviceWorker: sw, doc: document });
    await vi.waitFor(() => expect(sw.update).toHaveBeenCalledTimes(1));
    cleanup();
  });

  it('화면이 다시 보일 때 확인하되, 같은 1시간 안에서는 다시 요청하지 않는다', async () => {
    const sw = makeServiceWorker();
    let clock = 1_000_000;
    const cleanup = setupServiceWorkerRefresh({ serviceWorker: sw, doc: document, now: () => clock });
    await vi.waitFor(() => expect(sw.update).toHaveBeenCalledTimes(1));

    clock += 60_000; // 1분 뒤: 아직 쿨다운
    setVisibility(document, 'visible');
    await new Promise((r) => setTimeout(r, 0));
    expect(sw.update).toHaveBeenCalledTimes(1);

    clock += SW_UPDATE_CHECK_MS; // 1시간 뒤: 다시 확인
    setVisibility(document, 'visible');
    await vi.waitFor(() => expect(sw.update).toHaveBeenCalledTimes(2));
    cleanup();
  });

  it('정리(cleanup) 후에는 화면 이벤트로 업데이트를 요청하지 않는다', async () => {
    const sw = makeServiceWorker();
    let clock = 1_000_000;
    const cleanup = setupServiceWorkerRefresh({ serviceWorker: sw, doc: document, now: () => clock });
    await vi.waitFor(() => expect(sw.update).toHaveBeenCalledTimes(1));
    cleanup();

    clock += SW_UPDATE_CHECK_MS * 2;
    setVisibility(document, 'visible');
    await new Promise((r) => setTimeout(r, 0));
    expect(sw.update).toHaveBeenCalledTimes(1);
  });

  it('서비스워커를 쓸 수 없는 환경에서는 아무 일도 하지 않는다', () => {
    const cleanup = setupServiceWorkerRefresh({ serviceWorker: undefined, doc: document });
    expect(typeof cleanup).toBe('function');
    cleanup();
  });
});
