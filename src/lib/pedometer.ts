/**
 * 만보기(걸음수) 데이터 소스 추상화
 *
 *  - Capacitor 네이티브: iOS HealthKit / Android Health Connect 를 플러그인으로 연동(동적 import).
 *      기본 대상 플러그인: `capacitor-health` (HealthKit + Health Connect 동시 지원)
 *        Health.isHealthAvailable() / requestHealthPermissions({ permissions: ['READ_STEPS'] })
 *        Health.queryAggregated({ startDate, endDate, dataType: 'steps', bucket: 'day' })
 *      저장소에는 설치하지 않았다. 없으면 'unavailable'(미연결)을 반환한다.
 *      네이티브 설정: iOS Info.plist NSHealthShareUsageDescription + HealthKit capability,
 *                     Android Health Connect 권한(android.permission.health.READ_STEPS) 선언.
 *  - 웹 브라우저: 실제 센서 대신 걸음수 시뮬레이터(+100/+500/+1,000)를 쓰고, 날짜별로 localStorage 에 저장.
 *
 * ⚠️ 걸음수는 클라이언트가 보고하는 값이라 위·변조가 쉽다. 금전 가치 보상은 서버에서
 *    일일 상한·이상치(예: 1분에 수천 걸음) 검사 후 지급해야 한다.
 */

export type PedometerMode = 'native' | 'web';
export type NativeStatus = 'connected' | 'unavailable' | 'denied' | 'error';

export const MAX_DAILY_STEPS = 100_000; // 비정상 값 상한(시뮬레이터·네이티브 공통)
export const STEP_LOG_KEEP_DAYS = 14;
export const SIMULATOR_INCREMENTS = [100, 500, 1000] as const;

const isNative = (): boolean => {
  try {
    const cap = (globalThis as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
    return !!cap?.isNativePlatform?.();
  } catch {
    return false;
  }
};

export const getPedometerMode = (native = isNative()): PedometerMode => (native ? 'native' : 'web');

// ───────────── 네이티브(HealthKit / Health Connect) ─────────────

interface HealthPlugin {
  isHealthAvailable?: () => Promise<{ available: boolean }>;
  requestHealthPermissions?: (opts: { permissions: string[] }) => Promise<unknown>;
  queryAggregated?: (opts: { startDate: string; endDate: string; dataType: string; bucket: string }) => Promise<{
    aggregatedData?: { startDate?: string; value?: number }[];
  }>;
}

const HEALTH_MODULE = 'capacitor-health';
const defaultLoader = () => import(/* @vite-ignore */ HEALTH_MODULE);

async function loadHealth(loader: () => Promise<unknown> = defaultLoader): Promise<HealthPlugin | null> {
  try {
    const mod = (await loader()) as { Health?: HealthPlugin };
    return mod?.Health ?? null;
  } catch {
    return null; // 플러그인 미설치 → 미연결
  }
}

/** 권한 요청 포함 연결 시도. */
export async function connectNativePedometer(loader?: () => Promise<unknown>): Promise<{ status: NativeStatus; message: string }> {
  const health = await loadHealth(loader);
  if (!health?.queryAggregated) return { status: 'unavailable', message: '건강 데이터 플러그인이 연결되지 않았어요.' };
  try {
    const avail = await health.isHealthAvailable?.();
    if (avail && !avail.available) return { status: 'unavailable', message: '이 기기에서 건강 데이터(HealthKit/Health Connect)를 사용할 수 없어요.' };
    await health.requestHealthPermissions?.({ permissions: ['READ_STEPS'] });
    return { status: 'connected', message: '건강 앱과 연결되었어요.' };
  } catch {
    return { status: 'denied', message: '걸음수 읽기 권한이 거부되었어요. 설정에서 허용해 주세요.' };
  }
}

/** 오늘 0시~지금 걸음수. 실패하면 null (미연결). */
export async function readNativeTodaySteps(now: Date = new Date(), loader?: () => Promise<unknown>): Promise<number | null> {
  const health = await loadHealth(loader);
  if (!health?.queryAggregated) return null;
  try {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const res = await health.queryAggregated({ startDate: start.toISOString(), endDate: now.toISOString(), dataType: 'steps', bucket: 'day' });
    const total = (res?.aggregatedData ?? []).reduce((sum, d) => sum + (Number(d.value) || 0), 0);
    return clampSteps(total);
  } catch {
    return null;
  }
}

// ───────────── 웹 시뮬레이터 (날짜별 저장) ─────────────

export type StepLog = Record<string, number>; // { 'YYYY-MM-DD': steps }

export const clampSteps = (n: number): number => Math.max(0, Math.min(MAX_DAILY_STEPS, Math.floor(Number(n) || 0)));

export function normalizeStepLog(raw: unknown): StepLog {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: StepLog = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(k)) out[k] = clampSteps(v as number);
  }
  return out;
}

/** 날짜가 바뀌면 해당 날짜 기록이 없으므로 0 → 매일 00:00 자연 리셋 */
export const getStepsForDay = (log: StepLog, day: string): number => log[day] ?? 0;

export function setStepsForDay(log: StepLog, day: string, steps: number): StepLog {
  const next: StepLog = { ...log, [day]: clampSteps(steps) };
  const keep = Object.keys(next).sort().slice(-STEP_LOG_KEEP_DAYS);
  return Object.fromEntries(keep.map((k) => [k, next[k]]));
}

export const addSimulatedSteps = (log: StepLog, day: string, delta: number): StepLog =>
  setStepsForDay(log, day, getStepsForDay(log, day) + delta);
