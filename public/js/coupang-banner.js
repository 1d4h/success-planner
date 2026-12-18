/*
 * 성공플래너 웹 전용 — 쿠팡 파트너스 다이나믹 배너 (trackingCode AF0802507 · 위젯 1048517)
 *
 * · 웹(정적 랜딩 `/` · 가이드 4면 `/guide/*.html`)에서만 렌더링한다.
 *   HTML 에는 빈 자리(`[data-coupang-banner]`, hidden)만 두고, 이 스크립트가
 *   웹 환경임을 확인한 뒤에만 iframe 을 만들어 붙인다(정적 HTML 에 iframe src 를 두지 않는다).
 * · Android Capacitor 네이티브 앱(WebView)에서는 절대 로드·노출하지 않는다.
 *   Play 스토어 심사·AdMob 정책(앱 안 외부 광고 배너·보상 오인 방지)을 위해서다.
 *   `window.Capacitor.isNativePlatform()` 이 true 이거나, Capacitor 객체가 있는데
 *   웹 여부를 확인할 수 없으면 안전하게 네이티브로 보고 아무것도 하지 않는다.
 * · 대가성 고지 문구는 각 HTML 의 `[data-coupang-banner]` 안에 함께 둔다.
 * · 기존 웹 AdSense(ads.txt 포함)는 보류 확정이라 이 스크립트는 쿠팡 파트너스 배너만 다룬다.
 */
(function () {
  'use strict';

  var COUPANG_TRACKING_CODE = 'AF0802507';
  var COUPANG_BANNER_WIDGET_ID = '1048517';
  var COUPANG_BANNER_WIDTH = 335;
  var COUPANG_BANNER_HEIGHT = 140;
  var DEFAULT_SUBID = 'successplanner';

  /** Android Capacitor 네이티브 앱 런타임이면 true. 웹 브라우저·PWA 면 false. */
  function isNativeApp() {
    var cap = typeof window !== 'undefined' ? window.Capacitor : undefined;
    if (!cap) return false;
    try {
      if (typeof cap.isNativePlatform === 'function') return Boolean(cap.isNativePlatform());
      if (typeof cap.getPlatform === 'function') return cap.getPlatform() !== 'web';
    } catch (e) {
      return true;
    }
    // Capacitor 객체는 있는데 웹 여부를 판별할 수 없으면 네이티브로 간주한다(광고 미로드).
    return true;
  }

  function coupangBannerUrl(subId) {
    var params = new URLSearchParams({
      id: COUPANG_BANNER_WIDGET_ID,
      template: 'carousel',
      trackingCode: COUPANG_TRACKING_CODE,
      subId: subId || DEFAULT_SUBID,
      width: String(COUPANG_BANNER_WIDTH),
      height: String(COUPANG_BANNER_HEIGHT),
    });
    return 'https://ads-partners.coupang.com/widgets.html?' + params.toString();
  }

  function mount() {
    // 네이티브 앱에서는 iframe 을 만들지도, 노출하지도 않는다.
    if (isNativeApp()) return;

    var slots = document.querySelectorAll('[data-coupang-banner]');
    for (var i = 0; i < slots.length; i++) {
      var slot = slots[i];
      if (slot.getAttribute('data-coupang-mounted') === 'true') continue;
      var frame = slot.querySelector('[data-coupang-frame]');
      if (!frame) continue;

      var iframe = document.createElement('iframe');
      iframe.src = coupangBannerUrl(slot.getAttribute('data-subid'));
      iframe.title = '쿠팡 파트너스 추천 상품 배너';
      iframe.width = String(COUPANG_BANNER_WIDTH);
      iframe.height = String(COUPANG_BANNER_HEIGHT);
      iframe.setAttribute('loading', 'lazy');
      iframe.setAttribute('scrolling', 'no');
      iframe.setAttribute('referrerpolicy', 'unsafe-url');
      frame.appendChild(iframe);

      slot.hidden = false;
      slot.setAttribute('data-coupang-mounted', 'true');
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount);
  } else {
    mount();
  }
})();
