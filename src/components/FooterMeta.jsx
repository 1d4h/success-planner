import React from 'react';

/**
 * 푸터 — 서비스 소개 · 정책 링크 · 고객지원 · 저작권
 * 2026-12-10 큰글씨 개편: 10px 안팎이던 링크·저작권 글씨를 14~15px 로 올리고
 * 정책 링크 터치 높이를 확보했다. 문구는 그대로 둔다(정책 링크는 출시 심사 대상).
 */
export default function FooterMeta({ t }) {
  const linkStyle = { color: 'var(--accent-blue-text)', textDecoration: 'underline', fontWeight: 600, fontSize: '0.9375rem' };
  // 정책 링크는 손가락 터치 타깃 44px — 글자 높이만으로는 25px 남짓이라 높이를 직접 준다.
  const linkStyle44 = { ...linkStyle, minHeight: '44px', display: 'inline-flex', alignItems: 'center' };
  const headStyle = { color: 'var(--text-primary)', fontWeight: 800, marginBottom: '8px', fontSize: '1rem' };

  return (
    <footer className="glass-card" style={{ marginTop: '12px', padding: '20px 18px', fontSize: '0.9375rem', color: 'var(--text-secondary)', lineHeight: '1.6' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '20px', marginBottom: '18px' }}>
        <div>
          <h4 style={headStyle}>
            SUCCESS PLANNER
          </h4>
          <p style={{ color: 'var(--text-muted)' }}>
            성공 습관을 만드는 미라클 모닝 플래너입니다.
          </p>
        </div>
        <div>
          <h4 style={headStyle}>
            정책 및 안내
          </h4>
          <ul style={{ listStyle: 'none', padding: 0, display: 'flex', flexDirection: 'column', gap: '2px' }}>
            <li><a href="/privacy.html" target="_blank" rel="noopener" style={linkStyle44}>개인정보 처리방침</a></li>
            <li><a href="/account-deletion.html" target="_blank" rel="noopener" style={linkStyle44}>계정 및 데이터 삭제 안내</a></li>
            <li><a href="/terms.html" target="_blank" rel="noopener" style={linkStyle44}>서비스 이용약관</a></li>
            <li><a href="/reward-policy.html" target="_blank" rel="noopener" style={linkStyle44}>광고·포인트 정책</a></li>
          </ul>
        </div>
        <div>
          <h4 style={headStyle}>
            고객지원
          </h4>
          <p style={{ color: 'var(--text-muted)' }}>이메일: jinung.biz@gmail.com</p>
          <p style={{ color: 'var(--text-muted)' }}>평일 09:00 - 18:00</p>
          {/* G4 — 운영자 블로그(drimbox) 역방향 연결. 44px 터치 타깃, 새 창·noopener. */}
          <p style={{ margin: '4px 0 0' }}>
            <a
              href="https://drimbox.tistory.com"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="운영자 블로그(drimbox) 새 창에서 열기"
              style={linkStyle44}
            >운영자 블로그에서 더 보기 ↗</a>
          </p>
        </div>
      </div>

      <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '14px', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '10px', fontSize: '0.875rem', color: 'var(--text-muted)' }}>
        <div>
          © {new Date().getFullYear()} SUCCESS PLANNER. All rights reserved.
        </div>
        <div style={{ display: 'flex', gap: '12px' }}>
          <span>PWA Ready</span>
          <span>·</span>
          <span>SEO Optimized</span>
        </div>
      </div>
    </footer>
  );
}
