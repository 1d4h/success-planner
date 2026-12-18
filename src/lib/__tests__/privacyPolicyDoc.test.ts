import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const privacyHtml = readFileSync(resolve(root, 'public/privacy.html'), 'utf8');
const rewardHtml = readFileSync(resolve(root, 'public/reward-policy.html'), 'utf8');
const manifest = readFileSync(resolve(root, 'android/app/src/main/AndroidManifest.xml'), 'utf8');

/**
 * 광고(AdMob 보상형 + SSV) 연동에 맞춰 법적 고지가 서로 어긋나지 않는지 고정한다.
 *  - 개인정보 처리방침이 "광고를 게재하지 않는다"고 남아 있으면 Play 데이터 보안·심사에서 문제가 된다.
 *  - 세 문서(개인정보·광고정책·앱 매니페스트)가 같은 전제(AdMob 보상형 광고만, 현금 보상 없음)를 말해야 한다.
 */
describe('개인정보 처리방침 — 광고·SSV 고지', () => {
  it('버전이 1.1 이상이고 "광고를 게재하지 않음" 문구가 남아 있지 않다', () => {
    const m = privacyHtml.match(/버전 (\d+)\.(\d+)/);
    expect(m).not.toBeNull();
    const [major, minor] = [Number(m![1]), Number(m![2])];
    expect(major * 100 + minor).toBeGreaterThanOrEqual(101);
    expect(privacyHtml).not.toContain('현재 배포 버전은 광고를 게재하지 않으며');
  });

  it('AdMob 광고 식별자·광고 시청 기록 수집을 고지한다', () => {
    expect(privacyHtml).toContain('Google AdMob SDK');
    expect(privacyHtml).toContain('광고 ID');
    expect(privacyHtml).toContain('보상형 광고');
  });

  it('SSV(서버 측 확인) 거래 정보와 서명 검증, 보관 기간을 고지한다', () => {
    expect(privacyHtml).toContain('SSV');
    expect(privacyHtml).toContain('transaction_id');
    expect(privacyHtml).toContain('Google 공개키로 서명을 검증');
    expect(privacyHtml).toContain('90일');
    expect(privacyHtml).toContain('기기 앱 식별자');
  });

  it('제3자(Google AdMob) 처리 위탁·국외 이전 항목이 있다', () => {
    expect(privacyHtml).toContain('Google LLC (Google AdMob)');
  });

  it('시간 동기화는 앱 서버의 같은 출처 /api/time 임을 §4 에 적고, 없어진 외부 시간 API 는 더 이상 고지하지 않는다 (v1.6)', () => {
    // 2026-12-13 v1.6: 실제 구현(같은 출처 /api/time)과 어긋나던 외부 시간 API 행을 지웠다.
    //  이미 코드에서 없어진 외부 호출을 처리방침이 계속 고지하면(과다 고지) Play 데이터 보안·심사와 어긋난다.
    expect(privacyHtml).toMatch(/버전 1\.[6-9]/);
    expect(privacyHtml).toContain('/api/time');
    expect(privacyHtml).toContain('서버 기준 시각');
    expect(privacyHtml).toContain('국외 이전이 없');
    expect(privacyHtml.toLowerCase()).not.toContain('worldtimeapi');
    expect(privacyHtml.toLowerCase()).not.toContain('timeapi');
  });

  it('서버 시각 확인 실패 시 인증을 보류한다고 적고, 기기 시각으로 판정한다는 옛 문장을 남기지 않는다 (2026-12-14)', () => {
    // 2026-12-14: confirmServerTimeForCheckIn 은 실패·타임아웃이면 인증을 보류한다(기기 시각으로 판정하지 않음).
    // 화면 시계만 기기 시각으로 표시하므로, 방침도 실제 동작과 같은 문장이어야 한다.
    expect(privacyHtml).toContain(
      '이 확인이 실패하면 미라클 모닝 인증은 보류되며, 화면의 시계는 기기 시각으로 표시됩니다.'
    );
    expect(privacyHtml).not.toContain('이 확인이 실패하면 기기 시각을 그대로 사용합니다');
  });

  it('v1.7(2026-12-18) — 1차 출시 버전에서는 걸음 센서(만보기) 정보를 수집하지 않고, 추후 만보기 기능 제공 시 별도 동의·고지 후 처리한다고 적는다', () => {
    // 2026-12-18 v1.7: 현행 main 1차 출시본(2탭: 루틴·목표/달력, ENABLE_PHASE2_COMMERCE=false)은
    // 걸음 센서를 읽지 않는다. 만보기는 2차 기능이라 추후 별도 동의·고지 전에는 수집하지 않는다.
    expect(privacyHtml).toContain('시행일: 2026년 12월 18일 · 버전 1.7');
    expect(privacyHtml).toContain('현재 1차 출시 버전(루틴·목표·달력 2탭)에서는 걸음 센서(만보기) 정보를 수집하지 않으며');
    expect(privacyHtml).toContain('추후 만보기 기능을 제공할 때에는 별도 동의 및 고지 후에만 처리합니다');
    // 예외 없이 미수집으로 단정하던 옛 문구(2차 확장 시 실제와 어긋남)는 남기지 않는다
    expect(privacyHtml).not.toContain('위치정보·걸음 센서 정보를 수집하지 않습니다');
  });

  it('SNS 로그인 프로필 사진 URL은 수집·저장하지 않는다고 명확히 적는다 (데이터 보안 표와 일치)', () => {
    expect(privacyHtml).toMatch(/프로필 사진 URL은 (요청·)?수집·저장하지 않/);
    expect(privacyHtml).not.toContain('닉네임·프로필 사진 URL');
  });

  it('광고·포인트 정책과 같은 원칙(보상형만, 현금·기프티콘 교환 없음)을 말한다', () => {
    expect(privacyHtml).toContain('배너·전면 광고를 쓰지 않고');
    expect(rewardHtml).toContain('현금·기프티콘 등 금전적 항목으로 교환하지 않습니다');
    expect(rewardHtml).toContain('AdMob 서버 측 확인(SSV)');
    expect(rewardHtml).toContain('거래 번호(transaction_id)는 1회만 인정');
    const m = rewardHtml.match(/버전 (\d+)\.(\d+)/);
    const [major, minor] = [Number(m![1]), Number(m![2])];
    expect(major * 100 + minor).toBeGreaterThanOrEqual(103);
  });
});

describe('Android 매니페스트 — AdMob 앱 ID', () => {
  it('com.google.android.gms.ads.APPLICATION_ID meta-data 가 있다', () => {
    expect(manifest).toContain('com.google.android.gms.ads.APPLICATION_ID');
    expect(manifest).toContain('${admobAppId}');
  });
});
