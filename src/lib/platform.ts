/**
 * 네이티브(Android Capacitor) 앱 여부와 외부 브라우저 열기.
 *
 * 왜 필요한가
 *  - Android 앱 화면은 인앱 WebView(`https://localhost`)에서 열린다.
 *  - Google 은 인앱 WebView 에서의 OAuth 를 `403 disallowed_useragent` 로 막고,
 *    카카오도 앱 전용 로그인 화면을 요구한다. 그래서 **외부 브라우저(Custom Tabs)** 로
 *    로그인 화면을 열고, 끝나면 딥링크(`com.d4h.successplanner://auth/callback`)로
 *    앱에 돌아온다 → App.jsx 의 `appUrlOpen` 리스너가 세션을 마무리한다.
 *  - 웹에서는 그냥 같은 창에서 리다이렉트하면 되므로 이 모듈은 쓰이지 않는다.
 */

interface CapacitorGlobal {
  isNativePlatform?: () => boolean;
}

function capacitor(): CapacitorGlobal | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as unknown as { Capacitor?: CapacitorGlobal }).Capacitor;
}

/** 네이티브 앱 런타임이면 true. 웹 브라우저에서는 false. */
export function isNativeApp(): boolean {
  try {
    return Boolean(capacitor()?.isNativePlatform?.());
  } catch {
    return false;
  }
}

export type ExternalOpenResult = { ok: true } | { ok: false; message: string };

/** 로그인 화면을 외부 브라우저(Custom Tab)로 연다. 플러그인이 없으면 실패로 끝난다. */
export async function openExternalAuth(url: string): Promise<ExternalOpenResult> {
  try {
    const mod = await import('@capacitor/browser');
    await mod.Browser.open({ url, presentationStyle: 'fullscreen' });
    return { ok: true };
  } catch {
    return { ok: false, message: '로그인 창을 열지 못했어요. 잠시 뒤 다시 시도해 주세요.' };
  }
}

/** 딥링크로 돌아온 뒤 열려 있던 로그인 창을 닫는다(실패해도 무시). */
export async function closeExternalAuth(): Promise<void> {
  try {
    const mod = await import('@capacitor/browser');
    await mod.Browser.close();
  } catch {
    /* 이미 닫혔거나 웹 환경 */
  }
}
