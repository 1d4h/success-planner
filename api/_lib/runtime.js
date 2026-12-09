/**
 * 서버 함수 공용 런타임 — 저장소 싱글턴
 *
 * Vercel 은 파일 하나를 함수 하나로 배포하므로, 두 엔드포인트(/api/admob-ssv, /api/rewards/verify)는
 * 서로 다른 인스턴스에서 돌 수 있다. 영속 저장소(Supabase)를 쓰면 인스턴스와 무관하게 같은 원장을 본다.
 * (메모리 저장소는 같은 인스턴스 안에서만 공유된다 — 테스트·로컬 검증용)
 */
import { createMemoryStore, createStoreFromEnv, createSupabaseStore } from './store.js';

let store = null;

export function getStore(env = process.env) {
  if (!store) store = createStoreFromEnv(env);
  return store;
}

/** 테스트용: 저장소 교체·초기화 */
export function __setStoreForTest(next) {
  store = next;
}
export function __resetStoreForTest() {
  store = null;
}

export { createMemoryStore, createSupabaseStore };
