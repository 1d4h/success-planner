import React from 'react';
import { ENABLE_PHASE2_COMMERCE } from '../lib/featureFlags';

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
            <li><a href="#terms" onClick={(e) => { e.preventDefault(); alert(ENABLE_PHASE2_COMMERCE ? "이용약관: 본 서비스를 이용함에 있어 규칙과 리워드 획득 조건 준수를 원칙으로 합니다." : "이용약관: 본 서비스를 이용함에 있어 규칙 준수를 원칙으로 합니다. 기록은 이 기기에만 저장됩니다."); }} style={{ color: 'var(--accent-blue)', textDecoration: 'none' }}>서비스 이용약관 (Terms of Service)</a></li>
            {ENABLE_PHASE2_COMMERCE && (
              <li><a href="#adpolicy" onClick={(e) => { e.preventDefault(); alert("광고 정책 안내: 본 앱의 광고는 사용자가 직접 시청하는 보상형 광고(AdMob)뿐이며, 광고 시청에 대한 보상은 서버 검증을 거쳐 지급됩니다."); }} style={{ color: 'var(--accent-blue)', textDecoration: 'none' }}>광고 정책 안내</a></li>
            )}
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
