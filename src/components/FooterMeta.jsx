import React from 'react';

export default function FooterMeta({ t }) {
  return (
    <footer className="glass-card" style={{ marginTop: '24px', padding: '24px 20px', fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: '1.6' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '20px', marginBottom: '20px' }}>
        <div>
          <h4 style={{ color: 'var(--text-primary)', fontWeight: '600', marginBottom: '8px', fontSize: '0.95rem' }}>
            SUCCESS PLANNER
          </h4>
          <p style={{ color: 'var(--text-muted)' }}>
            성공 습관 형성을 돕는 미라클 모닝 루틴 플래너입니다.
          </p>
        </div>
        <div>
          <h4 style={{ color: 'var(--text-primary)', fontWeight: '600', marginBottom: '8px', fontSize: '0.9rem' }}>
            서비스 정책 및 안내
          </h4>
          <ul style={{ listStyle: 'none', padding: 0, display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <li><a href="/privacy.html" target="_blank" rel="noopener" style={{ color: 'var(--accent-blue)', textDecoration: 'none' }}>개인정보 처리방침 (Privacy Policy)</a></li>
            <li><a href="/account-deletion.html" target="_blank" rel="noopener" style={{ color: 'var(--accent-blue)', textDecoration: 'none' }}>계정 및 데이터 삭제 안내</a></li>
            <li><a href="/terms.html" target="_blank" rel="noopener" style={{ color: 'var(--accent-blue)', textDecoration: 'none' }}>서비스 이용약관 (Terms of Service)</a></li>
            <li><a href="/reward-policy.html" target="_blank" rel="noopener" style={{ color: 'var(--accent-blue)', textDecoration: 'none' }}>광고·포인트 정책</a></li>
          </ul>
        </div>
        <div>
          <h4 style={{ color: 'var(--text-primary)', fontWeight: '600', marginBottom: '8px', fontSize: '0.9rem' }}>
            고객지원 & 문의
          </h4>
          <p style={{ color: 'var(--text-muted)' }}>이메일: jinung.biz@gmail.com</p>
          <p style={{ color: 'var(--text-muted)' }}>운영시간: 평일 09:00 - 18:00</p>
        </div>
      </div>

      <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '16px', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '10px', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
        <div>
          © {new Date().getFullYear()} SUCCESS PLANNER. All rights reserved.
        </div>
        <div style={{ display: 'flex', gap: '12px' }}>
          <span>PWA Ready</span>
          <span>•</span>
          <span>SEO Optimized</span>
        </div>
      </div>
    </footer>
  );
}
