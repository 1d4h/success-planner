import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { MISSION_REWARD_BANDS, MISSION_REWARD_MAX, MISSION_REWARD_MIN } from '../adMissions';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const policyHtml = readFileSync(resolve(root, 'public/reward-policy.html'), 'utf8');

/**
 * 정책 페이지(public/reward-policy.html)가 코드의 확률 상수와 어긋나지 않는지 확인한다.
 * AdMob 확률형 보상은 "광고 게재 전 고지한 확률 = 실제 확률"이어야 하므로,
 * 확률을 바꿀 때 코드만 고치고 문서를 두면 이 테스트가 막는다.
 */
describe('광고·포인트 정책 페이지 — 확률표 고지', () => {
  it('코드의 구간·확률(MISSION_REWARD_BANDS)이 문서에 그대로 적혀 있다', () => {
    for (const band of MISSION_REWARD_BANDS) {
      expect(policyHtml).toContain(`${band.min}P ~ ${band.max}P`);
      expect(policyHtml).toContain(`<strong>${band.weightPct}%</strong>`);
    }
  });

  it('보상 범위(1~50P)와 확률 합계 100% 를 안내한다', () => {
    expect(MISSION_REWARD_MIN).toBe(1);
    expect(MISSION_REWARD_MAX).toBe(50);
    expect(policyHtml).toContain('<strong>1P~50P 구간에서 확률로 결정</strong>');
    expect(policyHtml).toContain('<strong>100%</strong>');
    expect(MISSION_REWARD_BANDS.reduce((sum, b) => sum + b.weightPct, 0)).toBe(100);
  });

  it('미당첨(0P) 없음과 최소 1P 지급을 고지한다', () => {
    expect(policyHtml).toContain("미당첨(0P, 이른바 '꽝')은 없습니다");
    expect(policyHtml).toContain('<strong>최소 1P</strong>');
  });

  it('정책·네트워크에 따른 적립 불가·확률 변동 가능성을 고지한다', () => {
    expect(policyHtml).toContain('확률·보상의 변동 가능성');
    expect(policyHtml).toContain('일시적으로 적립이 불가능할 수 있으며');
    expect(policyHtml).toContain('변경될 수 있습니다');
    expect(policyHtml).toContain('개정 이력');
  });

  it('AdMob 보상형 광고 시청 완료 기준을 고지한다', () => {
    expect(policyHtml).toContain('스스로 시작한 보상형 광고를 건너뛰지 않고 끝까지 시청');
    expect(policyHtml).toContain('터치 횟수는 소모되지 않습니다');
    expect(policyHtml).toContain('AdMob 서버 측 확인(SSV)');
  });

  it('문서 버전이 v1.2 이상이고, 포인트의 현금·기프티콘 교환 제외 원칙을 담고 있다', () => {
    const m = policyHtml.match(/버전 (\d+)\.(\d+)/);
    expect(m).not.toBeNull();
    const [major, minor] = [Number(m![1]), Number(m![2])];
    expect(major * 100 + minor).toBeGreaterThanOrEqual(102);

    // 리워드 범위에서 기프티콘·현금 교환을 공식 제외한다 — 문구가 빠지면 이 테스트가 막는다.
    expect(policyHtml).toContain('포인트는 현금·기프티콘 등 금전적 항목으로 교환하지 않습니다');
    expect(policyHtml).toContain('금전적 항목으로 교환하는 기능은 제공하지 않습니다');
    expect(policyHtml).toContain('테마·뱃지·목표 부스터·기록 도구');
    expect(policyHtml).toContain('비금전적 보상');
  });

  it('본문에 적힌 버전 표기가 머리말 시행 버전과 같다(개정 후 잔존 표기 없음)', () => {
    // 머리말: "시행일: 2026년 12월 9일 · 버전 1.3 · 앱 이름: …"
    const header = policyHtml.match(/버전 (\d+\.\d+) · 앱 이름/);
    expect(header).not.toBeNull();
    const headerVersion = header![1];

    // 본문의 "문서 버전 1.x" 표기(§3 등)는 모두 머리말과 같은 버전이어야 한다.
    const inline = [...policyHtml.matchAll(/문서 버전 (\d+\.\d+)/g)].map((mm) => mm[1]);
    expect(inline.length).toBeGreaterThan(0);
    for (const v of inline) expect(v).toBe(headerVersion);

    // 개정 이력의 최신 항목도 머리말 버전과 같아야 한다.
    const history = policyHtml.match(/<strong>v(\d+\.\d+)<\/strong> \(2026-12-09\): AdMob/);
    expect(history).not.toBeNull();
    expect(history![1]).toBe(headerVersion);
  });
});
