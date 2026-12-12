import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { viteSingleFile } from 'vite-plugin-singlefile';

// 빌드마다 달라지는 캐시 네임스페이스.
// cacheId 가 고정이면 새 배포 후에도 이전 빌드의 HTML·에셋 캐시가 그대로 남아
// 설치형 PWA 가 옛 화면을 계속 보여준다. (배포 커밋 SHA 우선, 로컬 빌드는 타임스탬프)
const BUILD_ID = (
  process.env.VERCEL_GIT_COMMIT_SHA ||
  process.env.GITHUB_SHA ||
  `local-${Date.now().toString(36)}`
).slice(0, 12);

export default defineConfig({
  plugins: [
    react(),
    viteSingleFile(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.ico', 'favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: '성공플래너 — 미라클모닝·출석체크·목표 달성 습관 플래너',
        short_name: '성공플래너',
        description: '매일 아침 인증·출석체크로 습관을 쌓는 성공플래너. 미라클모닝, 오늘의 출석체크, 목표 트리와 습관 달력.',
        lang: 'ko',
        theme_color: '#F6F8FC',
        background_color: '#F6F8FC',
        display: 'standalone',
        orientation: 'portrait',
        icons: [
          {
            src: '/icon-192.png',
            sizes: '192x192',
            type: 'image/png'
          },
          {
            src: '/icon-512.png',
            sizes: '512x512',
            type: 'image/png'
          },
          {
            src: '/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable'
          }
        ]
      },
      workbox: {
        // 새 배포 → 새 캐시 이름. 이전 빌드 캐시는 cleanupOutdatedCaches 가 지운다.
        cacheId: `success-planner-${BUILD_ID}`,
        // 새 서비스워커가 대기하지 않고 바로 활성화되어, 열려 있는 화면도 즉시 갱신된다.
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        // SPA 셸(index.html)은 NetworkFirst 라우트가 담당한다 — 프리캐시 폴백 라우트를 끄지 않으면
        // 프리캐시된 옛 HTML 이 먼저 응답해 새 배포가 화면에 반영되지 않는다.
        navigateFallback: null,
        // index.html 은 프리캐시하지 않는다(아래 NetworkFirst 라우트가 최신 화면을 담당).
        globPatterns: ['**/*.{js,css,ico,png,svg,webmanifest}'],
        // 문서(HTML) 탐색은 네트워크 우선: 새 배포가 있으면 잔여 캐시 대신 새 HTML을 받는다.
        // 네트워크가 끊겼을 때만 마지막으로 받아 둔 화면을 연다.
        runtimeCaching: [
          {
            urlPattern: /\/$/,
            handler: 'NetworkFirst',
            options: {
              cacheName: `success-planner-pages-${BUILD_ID}`,
              networkTimeoutSeconds: 4,
              expiration: { maxEntries: 8, maxAgeSeconds: 60 * 60 * 24 }
            }
          }
        ]
      }
    })
  ],
  server: {
    host: '0.0.0.0'
  }
});
