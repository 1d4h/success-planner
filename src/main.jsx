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

// 첫 화면이 실제로 그려진 다음에 정적 본문(#seo-static)을 화면 밖으로 옮긴다.
// (index.source.html 의 body.app-ready 규칙) 먼저 숨기면 앱이 그려지기 전에 빈 화면이 보인다.
// 크롤러·스크린리더는 이 블록을 계속 읽을 수 있고, 사용자 화면에는 나오지 않는다.
requestAnimationFrame(() => {
  requestAnimationFrame(() => document.body.classList.add('app-ready'));
});

// 새 배포가 있으면 설치형 PWA도 다음 실행·화면 복귀 시 스스로 갱신한다.
setupServiceWorkerRefresh()
