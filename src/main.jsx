import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { setupServiceWorkerRefresh } from './lib/swRefresh'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

/**
 * 첫 화면이 실제로 그려진 다음에 정적 본문(#seo-static)을 화면 밖으로 옮긴다.
 * (index.source.html 의 body.app-ready 규칙) 먼저 숨기면 앱이 그려지기 전에 빈 화면이 보인다.
 *
 * 화면 밖으로 비켜난 블록이 키보드·스크린리더에 남아 있으면 안 되므로 같은 시점에 함께 정리한다.
 *  · 링크 tabindex=-1 — 보이지 않는 링크에 Tab 이 멈추지 않게 탭 순서에서 뺀다
 *  · #seo-static aria-hidden="true" — 마운트된 앱과 h1·본문을 두 번 읽지 않게 접근성 트리에서 뺀다
 * JS 를 끈 환경에서는 이 코드가 돌지 않으므로 정적 본문과 링크는 그대로 읽히고 Tab 으로도 닿는다.
 */
function retireSeoStatic() {
  const block = document.getElementById('seo-static')
  if (block) {
    block.querySelectorAll('a').forEach((link) => link.setAttribute('tabindex', '-1'))
    block.setAttribute('aria-hidden', 'true')
  }
  document.body.classList.add('app-ready')
}

requestAnimationFrame(() => {
  requestAnimationFrame(retireSeoStatic);
});

// 새 배포가 있으면 설치형 PWA도 다음 실행·화면 복귀 시 스스로 갱신한다.
setupServiceWorkerRefresh()
