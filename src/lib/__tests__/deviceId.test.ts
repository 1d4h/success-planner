import { describe, it, expect } from 'vitest';
import { DEVICE_ID_STORAGE_KEY, getDeviceUserId } from '../deviceId';

function memoryStorage(initial: Record<string, string> = {}): Storage {
  const map = new Map(Object.entries(initial));
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    key: (i: number) => Array.from(map.keys())[i] ?? null,
    removeItem: (k: string) => void map.delete(k),
    setItem: (k: string, v: string) => void map.set(k, v),
  } as Storage;
}

describe('getDeviceUserId (AdMob SSV user_id)', () => {
  it('처음 호출하면 d + 32자리 16진수를 만들어 저장한다', () => {
    const storage = memoryStorage();
    const id = getDeviceUserId(storage);
    expect(id).toMatch(/^d[0-9a-f]{32}$/);
    expect(storage.getItem(DEVICE_ID_STORAGE_KEY)).toBe(id);
  });

  it('같은 기기에서는 값이 바뀌지 않는다(SSV 중복·사용자 확인에 필요)', () => {
    const storage = memoryStorage();
    const first = getDeviceUserId(storage);
    expect(getDeviceUserId(storage)).toBe(first);
    expect(getDeviceUserId(storage)).toBe(first);
  });

  it('저장된 값이 형식에 맞지 않으면 새로 만든다', () => {
    const storage = memoryStorage({ [DEVICE_ID_STORAGE_KEY]: 'not-a-valid-id' });
    expect(getDeviceUserId(storage)).toMatch(/^d[0-9a-f]{32}$/);
  });

  it('저장소를 쓸 수 없어도 예외 없이 식별자를 돌려준다', () => {
    const broken = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    } as unknown as Storage;
    expect(getDeviceUserId(broken)).toMatch(/^d[0-9a-f]{32}$/);
    expect(getDeviceUserId(null)).toMatch(/^d[0-9a-f]{32}$/);
  });
});
