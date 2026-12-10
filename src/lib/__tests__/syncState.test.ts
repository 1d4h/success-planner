// 계정 기록 병합 규칙 — 기기 기록과 계정 기록이 만났을 때 사용자에게 약속한 동작을 고정한다.
import { describe, it, expect } from 'vitest';
import { buildRemoteBundle, mergeBundles, remoteBundleIsEmpty, piecesFromRemote } from '../syncState';

const localBase = (over = {}) => ({
  name: '기기 사용자',
  email: 'me@example.com',
  lang: 'ko',
  pushEnabled: false,
  routineData: { wakeTime: '06:30', streak: 2, lastCompletedDate: '2026-12-09', checkInHistory: ['2026-12-08', '2026-12-09'] },
  goalsTree: [],
  adState: { date: '2026-12-09', missionCount: 1 },
  weeklyState: { claimedWeeks: [] },
  ledger: { used: [] },
  stepLog: {},
  invite: {},
  points: 70,
  ...over,
});

const remoteBase = (over = {}) => ({
  v: 1,
  savedAt: '2026-12-09T10:00:00.000Z',
  name: '계정 사용자',
  lang: 'ko',
  pushEnabled: true,
  routine: { wakeTime: '05:30', streak: 3, lastCompletedDate: '2026-12-09', checkInHistory: ['2026-12-07', '2026-12-08', '2026-12-09'] },
  goals: [{ id: 'g1', title: '계정 목표' }],
  adMissions: { date: '2026-12-09', missionCount: 3 },
  weekly: { claimedWeeks: [] },
  ledger: { used: [] },
  stepLog: {},
  invite: {},
  points: 100,
  ...over,
});

describe('remoteBundleIsEmpty', () => {
  it('null·빈 객체·빈 기록은 비어 있다고 본다', () => {
    expect(remoteBundleIsEmpty(null)).toBe(true);
    expect(remoteBundleIsEmpty({})).toBe(true);
    expect(remoteBundleIsEmpty({ routine: {} })).toBe(true);
    expect(remoteBundleIsEmpty({ goals: [] })).toBe(true);
  });

  it('savedAt 이 있으면 빈 기록이 아니다', () => {
    expect(remoteBundleIsEmpty({ savedAt: '2026-12-09T00:00:00Z' })).toBe(false);
  });
});

describe('buildRemoteBundle', () => {
  it('기기 상태를 서버 저장 형태로 옮긴다', () => {
    const bundle = buildRemoteBundle(localBase());
    expect(bundle.v).toBe(1);
    expect(bundle.routine.checkInHistory).toEqual(['2026-12-08', '2026-12-09']);
    expect(bundle.goals).toEqual([]);
    expect(typeof bundle.savedAt).toBe('string');
  });
});

describe('mergeBundles — 첫 로그인(서버 사본 없음)', () => {
  it('기기 기록 전체를 그대로 올린다(migrated)', () => {
    const result = mergeBundles(localBase(), null, { todayKey: '2026-12-10' });
    expect(result.migrated).toBe(true);
    expect(result.points).toBe(70);
    expect(result.state.routine.checkInHistory).toEqual(['2026-12-08', '2026-12-09']);
  });
});

describe('mergeBundles — 계정 기록이 있을 때', () => {
  it('체크인 기록은 합집합으로 합친다', () => {
    const local = localBase({ routineData: { ...localBase().routineData, checkInHistory: ['2026-12-10'] } });
    const result = mergeBundles(local, remoteBase(), { todayKey: '2026-12-10' });
    expect(result.state.routine.checkInHistory).toEqual(['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10']);
    expect(result.addedCheckIns).toBe(1);
  });

  it('포인트는 더하지 않고 큰 값을 쓴다(로그인 반복으로 부풀지 않게)', () => {
    expect(mergeBundles(localBase({ points: 70 }), remoteBase({ points: 100 })).points).toBe(100);
    expect(mergeBundles(localBase({ points: 150 }), remoteBase({ points: 100 })).points).toBe(150);
  });

  it('목표는 계정 기록을 우선한다', () => {
    const local = localBase({ goalsTree: [{ id: 'local', title: '기기 목표' }] });
    const result = mergeBundles(local, remoteBase());
    expect(result.state.goals).toEqual([{ id: 'g1', title: '계정 목표' }]);
    expect(result.migratedGoals).toBe(false);
  });

  it('계정에 목표가 없으면 기기 목표를 올린다(migratedGoals)', () => {
    const local = localBase({ goalsTree: [{ id: 'local', title: '기기 목표' }] });
    const result = mergeBundles(local, remoteBase({ goals: [] }));
    expect(result.state.goals).toEqual([{ id: 'local', title: '기기 목표' }]);
    expect(result.migratedGoals).toBe(true);
  });

  it('루틴의 빈 기기 값은 계정 값을 덮지 않고, 채운 기기 값은 최신으로 쓴다', () => {
    const local = localBase({ routineData: { ...localBase().routineData, affirmation: '오늘도 화이팅', personalNote: '' } });
    const remote = remoteBase();
    remote.routine.affirmation = '계정 확언';
    remote.routine.personalNote = '계정 메모';
    const result = mergeBundles(local, remote, { todayKey: '2026-12-10' });
    expect(result.state.routine.affirmation).toBe('오늘도 화이팅');
    expect(result.state.routine.personalNote).toBe('계정 메모');
    expect(result.state.routine.wakeTime).toBe('06:30');
  });

  it('연속 일수는 합친 기록으로 다시 계산한다', () => {
    const local = localBase({ routineData: { ...localBase().routineData, checkInHistory: ['2026-12-10'] } });
    const result = mergeBundles(local, remoteBase(), { todayKey: '2026-12-10' });
    expect(result.state.routine.streak).toBe(4); // 12-07~12-10
  });

  it('광고·리걸 상태는 계정(서버) 기록을 유지한다', () => {
    const result = mergeBundles(localBase(), remoteBase());
    expect(result.state.adMissions.missionCount).toBe(3);
    expect(result.state.pushEnabled).toBe(true);
  });
});

describe('piecesFromRemote', () => {
  it('병합 결과에서 화면 상태 조각을 꺼낸다', () => {
    const merged = mergeBundles(localBase(), remoteBase());
    const pieces = piecesFromRemote(merged.state);
    expect(pieces.goalsTree).toEqual([{ id: 'g1', title: '계정 목표' }]);
    expect(pieces.name).toBe('계정 사용자');
    expect(pieces.lang).toBe('ko');
  });
});
