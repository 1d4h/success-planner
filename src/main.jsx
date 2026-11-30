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

// 새 배포가 있으면 설치형 PWA도 다음 실행·화면 복귀 시 스스로 갱신한다.
setupServiceWorkerRefresh()
