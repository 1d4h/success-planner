/**
 * 보상형 광고 추상화 (앱테크)
 *
 * ⛔ 정책 주의
 *  - Google AdSense 광고에 대해 "광고를 보면/클릭하면 포인트 지급" 같은 리워드 유도는
 *    AdSense 정책 위반(무효 트래픽·인센티브 클릭)이다. AdSense 광고(배너)를 보상과
 *    절대 연결하지 말 것. (앱 내 가짜 스폰서 배너는 제거됨 — 광고는 AdMob만 사용)
 *  - 보상형(Rewarded) 광고는 AdMob 전용이다. 네이티브 앱(Capacitor)에서만 실제 광고를 띄운다.
 *  - 일반 웹 브라우저에서는 실제 광고 없이 5초 카운트다운 "시뮬레이션"으로 폴백한다(데모용).
 *
 * 🔑 키 관리
 *  - 실제 App ID / 광고 단위 ID 는 커밋하지 않는다. 빌드 환경변수로만 주입:
 *      VITE_ADMOB_APP_ID, VITE_ADMOB_REWARDED_AD_UNIT_ID, VITE_ADMOB_TESTING('false' 일 때만 실광고)
 *  - 값이 없으면 Google 공식 테스트 ID 를 사용한다(수익 없음, 정책상 안전).
 *  - 등록 위치: Vercel `success-planner` → Settings → Environment Variables 의
 *    Production·Preview 두 환경(값 매핑은 docs/ssv-verification.md §4). 로컬은 `.env.example` 참고.
 *  - 참고: 네이티브 App ID 는 실제로는 AndroidManifest.xml / Info.plist 에 들어가야 한다.
 *
 * 📦 의존성
 *  - `@capacitor-community/admob` 8.5.1 이 설치되어 있고 Android 앱에 연동되어 있다
 *    (`android/app/src/main/AndroidManifest.xml` 의 APPLICATION_ID meta-data + 아래 dynamic import).
 *  - 네이티브에서 광고 로드/표시가 실패하면 **웹 시뮬레이션으로 대체하지 않고 실패로 끝낸다**
 *    (시뮬레이션 대체 = 광고 없이 무한 적립). 웹 브라우저에서만 시뮬레이션을 쓴다.
 *
 * 🛡️ 보상 지급
 *  - 광고 "시청 완료" 이벤트만으로 포인트를 확정하지 말 것. 실서비스에서는 AdMob SSV
 *    (서버 측 확인) 콜백을 서버가 검증한 뒤 지급한다 → src/lib/rewardServer.ts
 */

// Google 공식 테스트 ID (https://developers.google.com/admob/android/test-ads , /ios/test-ads)
// 실제 발급 ID 가 환경변수로 들어오면 이 값들은 쓰이지 않는다.
export const TEST_ADMOB_IDS = {
  android: { appId: 'ca-app-pub-3940256099942544~3347511713', rewarded: 'ca-app-pub-3940256099942544/5224354917' },
  ios: { appId: 'ca-app-pub-3940256099942544~1458002511', rewarded: 'ca-app-pub-3940256099942544/1712485313' },
} as const;

export const WEB_SIMULATION_SECONDS = 5;

type Env = Record<string, string | boolean | undefined>;
type Platform = 'android' | 'ios' | 'web';

export interface AdConfig {
  platform: Platform;
  appId: string;
  rewardedAdUnitId: string;
  isTesting: boolean;
  usingTestIds: boolean;
}

const readEnv = (): Env => {
  try {
    return (import.meta as unknown as { env?: Env }).env ?? {};
  } catch {
    return {};
  }
};

interface CapacitorGlobal {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
}

const getCapacitor = (): CapacitorGlobal | undefined =>
  typeof window !== 'undefined' ? (window as unknown as { Capacitor?: CapacitorGlobal }).Capacitor : undefined;

/** Capacitor 네이티브 런타임 여부. 웹에서는 window.Capacitor 가 없거나 false. */
export function isNativePlatform(): boolean {
  try {
    return !!getCapacitor()?.isNativePlatform?.();
  } catch {
    return false;
  }
}

export function getPlatform(): Platform {
  const p = isNativePlatform() ? getCapacitor()?.getPlatform?.() : 'web';
  return p === 'android' || p === 'ios' ? p : 'web';
}

export function getAdConfig(env: Env = readEnv(), platform: Platform = getPlatform()): AdConfig {
  const test = TEST_ADMOB_IDS[platform === 'ios' ? 'ios' : 'android'];
  const appId = typeof env.VITE_ADMOB_APP_ID === 'string' && env.VITE_ADMOB_APP_ID ? env.VITE_ADMOB_APP_ID : test.appId;
  const unit =
    typeof env.VITE_ADMOB_REWARDED_AD_UNIT_ID === 'string' && env.VITE_ADMOB_REWARDED_AD_UNIT_ID
      ? env.VITE_ADMOB_REWARDED_AD_UNIT_ID
      : test.rewarded;
  const usingTestIds = unit === test.rewarded;
  // 실제 ID 가 있고 명시적으로 VITE_ADMOB_TESTING=false 일 때만 실광고
  const isTesting = usingTestIds || String(env.VITE_ADMOB_TESTING ?? 'true') !== 'false';
  return { platform, appId, rewardedAdUnitId: unit, isTesting, usingTestIds };
}

/** 멱등키(transaction_id). 광고 1회 노출마다 새로 생성해 중복 적립을 막는다. */
export function generateTransactionId(): string {
  const c = (globalThis as { crypto?: Crypto }).crypto;
  if (c?.randomUUID) return `tx_${c.randomUUID().replace(/-/g, '')}`;
  const rand = Array.from({ length: 24 }, () => Math.floor(Math.random() * 36).toString(36)).join('');
  return `tx_${Date.now().toString(36)}${rand}`;
}

export type AdOutcome = 'rewarded' | 'dismissed' | 'failed';

export interface RewardedAdResult {
  outcome: AdOutcome;
  source: 'admob' | 'web-simulation';
  transactionId: string;
  adUnitId: string;
  isTesting: boolean;
  rewardAmount?: number;
  error?: string;
  /** SSV user_id 로 넘긴 기기 식별자(보상 확인 요청에 그대로 쓴다) */
  userId?: string;
}

export interface ShowRewardedAdOptions {
  /** 웹 폴백: 5초 카운트다운 모달을 띄우고, 끝까지 보면 true / 닫으면 false 로 resolve. */
  presentWebSimulation: () => Promise<boolean>;
  /** SSV custom_data 로 전달(서버가 사용자·미션을 식별). */
  userId?: string;
  customData?: string;
  /** 테스트용 주입 */
  loadAdMobModule?: () => Promise<unknown>;
  native?: boolean;
  config?: AdConfig;
}

// 네이티브 앱은 웹 자산을 https://localhost 에서 로드하므로, 런타임에 패키지 이름으로 import 하면
// (@vite-ignore) 해석되지 않는다. 번들에 포함되도록 정적 지정자로 동적 import 한다.
//  - 웹 브라우저에서도 모듈 로드 자체는 안전하다(플러그인의 web 구현은 호출 시에만 동작).
//  - 네이티브 경로에서만 실제로 호출한다.
const defaultLoadAdMob = () => import('@capacitor-community/admob');

interface AdMobPlugin {
  initialize: (opts: Record<string, unknown>) => Promise<void>;
  prepareRewardVideoAd: (opts: Record<string, unknown>) => Promise<unknown>;
  showRewardVideoAd: () => Promise<{ type?: string; amount?: number } | undefined>;
}

let admobInitialized = false;

type NativeError = { code?: string; message?: string };

/** 플러그인이 광고를 "보여주다 취소"로 거절할 때 오는 코드 */
const DISMISS_CODES = new Set(['REWARDED_AD_CANCELLED', 'REWARDED_AD_DISMISSED']);

function readNativeError(err: unknown): { code: string; message: string } {
  const e = (err ?? {}) as NativeError;
  return { code: String(e.code ?? ''), message: String(e.message ?? err ?? '') };
}

/**
 * Google Mobile Ads SDK 초기화(1회).
 * - 테스트 모드에서는 테스트 광고를, 실서비스에서는 실제 광고를 요청한다.
 * - 초기화 실패는 치명적이지 않다(광고를 못 띄울 뿐 앱 기능은 그대로).
 */
export async function initAdMob(opts: { config?: AdConfig; loadAdMobModule?: () => Promise<unknown> } = {}): Promise<boolean> {
  if (!isNativePlatform() || admobInitialized) return admobInitialized;
  const config = opts.config ?? getAdConfig();
  try {
    const mod = (await (opts.loadAdMobModule ?? defaultLoadAdMob)()) as { AdMob?: AdMobPlugin };
    if (!mod?.AdMob) return false;
    await mod.AdMob.initialize({ initializeForTesting: config.isTesting });
    admobInitialized = true;
    return true;
  } catch {
    return false;
  }
}

async function showWithAdMob(
  plugin: AdMobPlugin,
  config: AdConfig,
  transactionId: string,
  opts: ShowRewardedAdOptions
): Promise<RewardedAdResult> {
  const base = {
    source: 'admob' as const,
    transactionId,
    adUnitId: config.rewardedAdUnitId,
    isTesting: config.isTesting,
    userId: opts.userId,
  };
  if (!admobInitialized) {
    await plugin.initialize({ initializeForTesting: config.isTesting });
    admobInitialized = true;
  }
  await plugin.prepareRewardVideoAd({
    adId: config.rewardedAdUnitId,
    isTesting: config.isTesting,
    // SSV: AdMob 이 서버 콜백 URL 로 user_id / custom_data 를 그대로 전달한다.
    //  - userId  = 이 기기의 앱 식별자(서버 원장의 사용자 키, 개인정보 아님)
    //  - customData = 보상 종류(mission/morning/weekly-bonus …) — 서버가 허용 목록으로 검증
    ssv: { userId: opts.userId ?? 'anonymous', customData: opts.customData ?? transactionId },
  });
  try {
    const reward = await plugin.showRewardVideoAd();
    if (!reward) return { ...base, outcome: 'dismissed' };
    return { ...base, outcome: 'rewarded', rewardAmount: reward.amount };
  } catch (err) {
    const { code, message } = readNativeError(err);
    // 끝까지 보지 않고 닫으면 SDK 가 REWARDED_AD_CANCELLED 로 거절한다 → 보상 없음(터치 횟수 유지)
    if (DISMISS_CODES.has(code) || /dismiss|cancel/i.test(message)) return { ...base, outcome: 'dismissed' };
    return { ...base, outcome: 'failed', error: message || code || 'AD_SHOW_FAILED' };
  }
}

/**
 * 보상형 광고 1회 표시.
 * - 네이티브(Android 앱): AdMob 실제 광고. 실패하면 보상 없이 'failed' (시뮬레이션 대체 없음)
 * - 웹 브라우저: 5초 카운트다운 시뮬레이션(개발·미리보기 전용)
 */
export async function showRewardedAd(opts: ShowRewardedAdOptions): Promise<RewardedAdResult> {
  const transactionId = generateTransactionId();
  const native = opts.native ?? isNativePlatform();
  const config = opts.config ?? getAdConfig();

  if (native) {
    try {
      const mod = (await (opts.loadAdMobModule ?? defaultLoadAdMob)()) as { AdMob?: AdMobPlugin };
      if (!mod?.AdMob) {
        return {
          outcome: 'failed',
          source: 'admob',
          transactionId,
          adUnitId: config.rewardedAdUnitId,
          isTesting: config.isTesting,
          userId: opts.userId,
          error: 'ADMOB_PLUGIN_UNAVAILABLE',
        };
      }
      return await showWithAdMob(mod.AdMob, config, transactionId, opts);
    } catch (err) {
      const { code, message } = readNativeError(err);
      return {
        outcome: 'failed',
        source: 'admob',
        transactionId,
        adUnitId: config.rewardedAdUnitId,
        isTesting: config.isTesting,
        userId: opts.userId,
        error: message || code || 'ADMOB_UNAVAILABLE',
      };
    }
  }

  const watched = await opts.presentWebSimulation();
  return {
    outcome: watched ? 'rewarded' : 'dismissed',
    source: 'web-simulation',
    transactionId,
    adUnitId: 'web-simulation',
    isTesting: true,
    userId: opts.userId,
  };
}
