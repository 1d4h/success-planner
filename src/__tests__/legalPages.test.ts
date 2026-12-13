import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const read = (p: string) => readFileSync(resolve(root, p), 'utf8');

/**
 * 정책·법무 페이지 묶음 점검.
 *
 * 스토어 등록에는 개인정보 처리방침 URL이 필수이고, 앱 안의 푸터는 이용약관·광고 정책을 링크한다.
 * 페이지 하나가 빠지거나 링크가 alert() 로 끝나면 스토어 심사·정책 고지에서 바로 문제가 되므로,
 *  - 네 페이지가 모두 public/ 에 있는지
 *  - 서로를 실제 링크로 가리키는지
 *  - 포인트의 비금전 리워드 원칙(현금·기프티콘 교환 없음)이 약관에도 적혀 있는지
 * 를 테스트로 고정한다.
 */
describe('정책·법무 페이지', () => {
  const pages = ['public/privacy.html', 'public/terms.html', 'public/account-deletion.html', 'public/reward-policy.html'];

  it('네 페이지가 모두 존재하고 제목·시행일을 갖는다', () => {
    for (const p of pages) {
      const html = read(p);
      expect(html).toMatch(/<h1>/);
      expect(html).toMatch(/시행일/);
      expect(html).toMatch(/성공플래너/);
    }
  });

  it('정책 페이지 h1이 375px에서 어절 단위로 줄바꿈된다(word-break: keep-all)', () => {
    for (const p of pages) {
      expect(read(p), p).toMatch(/h1 \{[^}]*word-break: keep-all/);
    }
  });

  it('서비스 이용약관이 포인트의 비금전 리워드 원칙을 담는다', () => {
    const terms = read('public/terms.html');
    expect(terms).toContain('현금, 상품권, 기프트카드, 기프티콘');
    expect(terms).toContain('금전적 가치가 없습니다');
    expect(terms).toContain('끝까지 시청하고 검증을 통과했을 때만');
    expect(terms).toContain('/reward-policy.html');
    expect(terms).toContain('/privacy.html');
    expect(terms).toContain('/account-deletion.html');
  });

  it('이용약관이 계정·동기화·삭제의 실제 동작을 반영한다(v1.3)', () => {
    const terms = read('public/terms.html');
    expect(terms).toContain('버전 1.3');
    expect(terms).toContain('Supabase Auth');
    expect(terms).toContain('카카오·Google 간편로그인');
    expect(terms).toContain('서울 리전');
    expect(terms).toContain('계정 삭제');
    expect(terms).toContain('내 기록 초기화');
    // 간편로그인으로 받는 항목은 닉네임까지 — 프로필 사진은 요청하지 않는다(개인정보 처리방침 v1.5와 일치)
    expect(terms).toContain('이메일 주소, 닉네임)만');
    expect(terms).toContain('프로필 사진은 요청하지 않습니다');
    expect(terms).not.toContain('닉네임·프로필 사진');
    // 실제와 어긋나는 옛 서술이 남아 있지 않은지 고정
    expect(terms).not.toContain('별도의 회원 서버를 운영하지 않습니다');
    expect(terms).not.toContain('서버 전송·검증 없음');
    expect(terms).not.toContain('기록은 이용자의 기기 안에만 저장되며');
  });

  it('개인정보·삭제·광고 정책 페이지가 약관과 서로를 링크한다', () => {
    for (const p of ['public/privacy.html', 'public/account-deletion.html', 'public/reward-policy.html']) {
      expect(read(p), p).toContain('href="/terms.html"');
    }
    for (const p of ['public/privacy.html', 'public/account-deletion.html', 'public/terms.html']) {
      expect(read(p), p).toContain('href="/reward-policy.html"');
    }
    expect(read('public/privacy.html')).toContain('href="/account-deletion.html"');
    expect(read('public/account-deletion.html')).toContain('href="/privacy.html"');
  });

  it('앱 푸터가 이용약관·광고 정책을 실제 링크로 건다(alert 대체)', () => {
    const footer = read('src/components/FooterMeta.jsx');
    expect(footer).toContain('href="/terms.html"');
    expect(footer).toContain('href="/reward-policy.html"');
    expect(footer).not.toMatch(/이용약관[\s\S]{0,200}alert\(/);
  });

  it('짧은 주소(/terms, /reward-policy)도 .html 로 연결된다', () => {
    const vercel = JSON.parse(read('vercel.json')) as { rewrites: { source: string; destination: string }[] };
    const map = new Map(vercel.rewrites.map((r) => [r.source, r.destination]));
    expect(map.get('/terms')).toBe('/terms.html');
    expect(map.get('/reward-policy')).toBe('/reward-policy.html');
    expect(map.get('/privacy')).toBe('/privacy.html');
    expect(map.get('/delete-account')).toBe('/account-deletion.html');
  });
});
