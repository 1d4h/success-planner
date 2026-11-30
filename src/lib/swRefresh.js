// 설치형 PWA 가 새 배포를 스스로 확인하도록 만드는 갱신 점검기.
//
// 서비스워커 등록·활성화(skipWaiting/clientsClaim)는 vite-plugin-pwa(autoUpdate)가 처리하지만,
// 홈 화면에서 실행한 앱을 오래 열어 두면 재실행 전까지 새 배포를 확인하지 않는다.
// 그래서 (1) 앱을 열 때, (2) 화면이 다시 보일 때, 등록된 서비스워커에 update() 를 요청한다.
// 새 서비스워커가 활성화되면 registerSW 가 화면을 새로 고쳐, 이전 HTML 캐시가 남지 않는다.

export const SW_UPDATE_CHECK_MS = 60 * 60 * 1000; // 같은 화면에서 최대 1시간에 한 번

export function setupServiceWorkerRefresh({
  serviceWorker = typeof navigator !== 'undefined' ? navigator.serviceWorker : undefined,
  doc = typeof document !== 'undefined' ? document : undefined,
  intervalMs = SW_UPDATE_CHECK_MS,
  now = Date.now
} = {}) {
  if (!serviceWorker || !doc) return () => {};

  let lastCheck = 0;
  let disposed = false;

  const check = async (force = false) => {
    if (disposed) return;
    const t = now();
    if (!force && t - lastCheck < intervalMs) return;
    lastCheck = t;
    try {
      const registration = await serviceWorker.getRegistration();
      if (registration) await registration.update();
    } catch {
      // 오프라인 등으로 확인에 실패하면 다음 기회에 다시 시도한다.
    }
  };

  const onVisibilityChange = () => {
    if (doc.visibilityState === 'visible') check();
  };

  doc.addEventListener('visibilitychange', onVisibilityChange);
  check(true);

  return () => {
    disposed = true;
    doc.removeEventListener?.('visibilitychange', onVisibilityChange);
  };
}
