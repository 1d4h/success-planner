import React, { useRef } from 'react';
import { TABS, getNextTabByKey } from '../lib/tabs';

/**
 * 주요 탭 네비게이션 (WAI-ARIA Tabs 패턴)
 *  - 모바일(≤768px): 화면 하단 고정 바 / 데스크톱: 헤더 아래 상단 바 (CSS .app-tabbar)
 *  - 선택된 탭만 tabIndex=0 (Tab 키로 진입), 화살표·Home·End 로 이동하면서 즉시 전환
 */
export default function TabNav({ activeTab, onChange }) {
  const refs = useRef({});

  const handleKeyDown = (e) => {
    const next = getNextTabByKey(activeTab, e.key);
    if (!next) return;
    e.preventDefault();
    onChange(next);
    refs.current[next]?.focus();
  };

  return (
    <nav className="app-tabbar" aria-label="주요 메뉴">
      <div
        role="tablist"
        aria-label="기능 탭"
        aria-orientation="horizontal"
        className="app-tabbar-list"
        style={{ '--tab-count': TABS.length }}
        onKeyDown={handleKeyDown}
      >
        {TABS.map((tab) => {
          const selected = tab.id === activeTab;
          return (
            <button
              key={tab.id}
              ref={(el) => { refs.current[tab.id] = el; }}
              type="button"
              role="tab"
              id={`tab-${tab.id}`}
              aria-selected={selected}
              aria-controls={`panel-${tab.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => onChange(tab.id)}
              className={`app-tab${selected ? ' is-active' : ''}`}
            >
              <span aria-hidden="true" className="app-tab-icon">{tab.icon}</span>
              <span className="app-tab-label">{tab.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
