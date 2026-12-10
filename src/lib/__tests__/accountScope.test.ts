// @vitest-environment jsdom
// 같은 기기에서 계정을 바꿔 쓸 때 기록·포인트가 섞이지 않는지(2026-12-10 리뷰 #7) 고정한다.
import { describe, it, expect, beforeEach } from 'vitest';
import {
  SYNC_META_KEY,
  PREV_ACCOUNT_KEY,
  readSyncMeta,
  writeSyncMeta,
  resolveLocalScope,
  readAccountStash,
  writeAccountStash,
  removeAccountStash,
  pickLocalSnapshot,
  emptySnapshot,
} from '../accountScope';
import { localSnapshot } from '../syncState';

const snap = (name, points) => localSnapshot({
  user: { name, points },
  lang: 'ko',
  routineData: { checkInHistory: ['2026-12-10'] },
  goalsTree: [{ id: name }],
}, `${name}@example.com`);

beforeEach(() => {
  localStorage.clear();
});

describe('기록 주인(ownerId) 판단', () => {
  it('주인이 없으면 게스트 기록으로 보고 그대로 이관한다', () => {
    expect(resolveLocalScope(null, 'user-a')).toBe('guest');
    expect(readSyncMeta()).toEqual({ ownerId: null, points: null });
  });

  it('같은 계정이면 same, 다른 계정이면 other', () => {
    expect(resolveLocalScope('user-a', 'user-a')).toBe('same');
    expect(resolveLocalScope('user-a', 'user-b')).toBe('other');
  });

  it('주인·포인트 기준값을 저장하고 읽는다', () => {
    writeSyncMeta({ ownerId: 'user-a', points: 120 });
    expect(readSyncMeta()).toEqual({ ownerId: 'user-a', points: 120 });
    expect(JSON.parse(localStorage.getItem(SYNC_META_KEY)).ownerId).toBe('user-a');
  });

  it('망가진 값은 없는 것으로 본다', () => {
    localStorage.setItem(SYNC_META_KEY, '{oops');
    expect(readSyncMeta()).toEqual({ ownerId: null, points: null });
  });
});

describe('계정 전환 시 기록 격리', () => {
  it('게스트 기록은 그대로 병합 대상이 된다', () => {
    const mine = snap('게스트', 50);
    const picked = pickLocalSnapshot({ scope: 'guest', ownerId: null, current: mine, userId: 'user-a' });
    expect(picked.snapshot).toEqual(mine);
    expect(picked.stashedPrevious).toBe(false);
  });

  it('다른 계정으로 로그인하면 이전 계정 기록은 보관되고 새 계정은 빈 상태로 시작한다', () => {
    const previous = snap('A', 300);
    const picked = pickLocalSnapshot({ scope: 'other', ownerId: 'user-a', current: previous, userId: 'user-b' });
    expect(picked.snapshot).toEqual(emptySnapshot());
    expect(picked.stashedPrevious).toBe(true);
    // 이전 계정 기록은 그 계정 앞으로 보관돼 있다(지우지 않는다)
    expect(readAccountStash('user-a')?.state.points).toBe(300);
    expect(readAccountStash('user-b')).toBeNull();
  });

  it('원래 계정으로 돌아오면 보관해 둔 기록을 되살려 병합한다', () => {
    pickLocalSnapshot({ scope: 'other', ownerId: 'user-a', current: snap('A', 300), userId: 'user-b' });
    const back = pickLocalSnapshot({ scope: 'other', ownerId: 'user-b', current: snap('B', 10), userId: 'user-a' });
    expect(back.inheritedStash).toBe(true);
    expect(back.snapshot.points).toBe(300);
    expect(back.snapshot.goalsTree).toEqual([{ id: 'A' }]);
  });

  it('같은 계정으로 다시 로그인하면 기기 기록을 그대로 쓴다', () => {
    const mine = snap('A', 80);
    const picked = pickLocalSnapshot({ scope: 'same', ownerId: 'user-a', current: mine, userId: 'user-a' });
    expect(picked.snapshot).toEqual(mine);
  });

  it('보관은 계정별로 최근 3개까지만 남긴다', () => {
    ['u1', 'u2', 'u3', 'u4'].forEach((id, i) => writeAccountStash(id, snap(id, i), undefined, 1_000 + i));
    const keys = Object.keys(JSON.parse(localStorage.getItem(PREV_ACCOUNT_KEY)));
    expect(keys).toHaveLength(3);
    expect(keys).not.toContain('u1');
  });

  it('보관을 지우면 흔적이 남지 않는다', () => {
    writeAccountStash('user-a', snap('A', 1));
    removeAccountStash('user-a');
    expect(readAccountStash('user-a')).toBeNull();
    expect(localStorage.getItem(PREV_ACCOUNT_KEY)).toBeNull();
  });
});
