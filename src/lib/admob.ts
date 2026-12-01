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
 *  - @capacitor-community/admob 은 이 저장소에 설치하지 않았다(웹 빌드에 불필요).
 *    네이티브 프로젝트를 만들 때 설치하면 아래 dynamic import 가 동작하고,
 *    설치돼 있지 않거나 로드에 실패하면 웹 시뮬레이션으로 안전하게 폴백한다.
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

// 번들러가 미설치 패키지를 해석하지 않도록 변수 + @vite-ignore 로 동적 import
const ADMOB_MODULE = '@capacitor-community/admob';
const defaultLoadAdMob = () => import(/* @vite-ignore */ ADMOB_MODULE);

interface AdMobPlugin {
  initialize: (opts: Record<string, unknown>) => Promise<void>;
  prepareRewardVideoAd: (opts: Record<string, unknown>) => Promise<unknown>;
  showRewardVideoAd: () => Promise<{ type?: string; amount?: number } | undefined>;
}

let admobInitialized = false;

async function showWithAdMob(
  plugin: AdMobPlugin,
  config: AdConfig,
  transactionId: string,
  opts: ShowRewardedAdOptions
): Promise<RewardedAdResult> {
  const base = { source: 'admob' as const, transactionId, adUnitId: config.rewardedAdUnitId, isTesting: config.isTesting };
  if (!admobInitialized) {
    await plugin.initialize({ initializeForTesting: config.isTesting });
    admobInitialized = true;
  }
  await plugin.prepareRewardVideoAd({
    adId: config.rewardedAdUnitId,
    isTesting: config.isTesting,
    // SSV: AdMob 이 서버 콜백 URL 로 user_id / custom_data 를 그대로 전달한다.
    ssv: { userId: opts.userId ?? 'anonymous', customData: opts.customData ?? transactionId },
  });
  const reward = await plugin.showRewardVideoAd();
  if (!reward) return { ...base, outcome: 'dismissed' };
  return { ...base, outcome: 'rewarded', rewardAmount: reward.amount };
}

/**
 * 보상형 광고 1회 표시.
 * 네이티브 + 플러그인 로드 성공 → AdMob, 그 외(웹, 미설치, 로드 실패) → 웹 시뮬레이션.
 */
export async function showRewardedAd(opts: ShowRewardedAdOptions): Promise<RewardedAdResult> {
  const transactionId = generateTransactionId();
  const native = opts.native ?? isNativePlatform();
  const config = opts.config ?? getAdConfig();

  if (native) {
    try {
      const mod = (await (opts.loadAdMobModule ?? defaultLoadAdMob)()) as { AdMob?: AdMobPlugin };
      if (mod?.AdMob) return await showWithAdMob(mod.AdMob, config, transactionId, opts);
    } catch (err) {
      // 광고 로드 실패(no fill, 네트워크) 시에는 보상 없이 실패로 끝낸다 — 웹 시뮬레이션으로
      // 대체 보상하면 무한 무료 적립이 되므로, 모듈 자체가 없을 때만 폴백한다.
      const msg = err instanceof Error ? err.message : String(err);
      const moduleMissing = /Failed to (fetch|resolve)|Cannot find module|import/i.test(msg);
      if (!moduleMissing) {
        return { outcome: 'failed', source: 'admob', transactionId, adUnitId: config.rewardedAdUnitId, isTesting: config.isTesting, error: msg };
      }
    }
  }

  const watched = await opts.presentWebSimulation();
  return {
    outcome: watched ? 'rewarded' : 'dismissed',
    source: 'web-simulation',
    transactionId,
    adUnitId: 'web-simulation',
    isTesting: true,
  };
}
