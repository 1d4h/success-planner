# 첫 화면(랜딩) · 앱(/app) 분리 — 2026-12-14

배경: 2026-12-14 색인 감사에서 구글 색인 0건의 원인이 "크롤러가 읽을 본문 0자"로 확인됐다
(초기 HTML body 54B → 렌더 후에도 로그인 게이트 346자). 그래서 첫 화면을 **정적 소개 페이지**로 바꾸고,
앱은 **`/app`** 으로 옮겼다.

## 구조

| URL | 실제 파일 | 비고 |
|---|---|---|
| `/` | `public/landing.html` | 소개·가이드 링크·FAQ. `WebSite`/`MobileApplication`/`FAQPage` JSON-LD |
| `/app` | `dist/index.html` (빌드된 앱) | canonical·og:url = `/app`. `#root` 바깥 정적 본문 `#seo-static`(2026-12-16) — 앱이 그린 뒤 화면 밖으로 이동 |
| `/app.html` | → `/app` | 301 (2026-12-14) |
| `/app/` | → `/app` | 301 — 끝 슬래시(P3-2, 2026-12-14). 쿼리는 보존(`/app/?a=1` → `/app?a=1`) |
| `/guide/*.html` | `public/guide/*.html` | 가이드 4면(색인용 본문) |
| `/privacy` 등 | `public/*.html` | 종전과 동일한 리라이트 |

`dist/index.html` 은 **Capacitor 네이티브 앱이 로드하는 파일**이라 이름·내용을 바꾸지 않는다.
네이티브 앱은 `dist` 를 그대로 쓰므로 랜딩 분리의 영향을 받지 않는다.

## ⚠️ `/` 는 `rewrites` 가 아니라 `routes` 로 보낸다

Vercel 은 `rewrites` 를 **파일시스템 확인 뒤에** 적용한다. 출력 폴더에 `index.html` 이 있으면 `/` 는
항상 그 파일로 먼저 해결되므로, `{"source": "/", "destination": "/landing.html"}` 는 **동작하지 않는다**
(Vercel 문서: "The `source` property should NOT be a file because precedence is given to the filesystem
prior to rewrites being applied").

그래서 `vercel.json` 은 `routes` 로 `/` 를 먼저 잡는다.

```json
"routes": [
  { "src": "^/$", "dest": "/landing.html", "headers": { "...보안 헤더 5종..." } }
]
```

## ⚠️ `routes` 응답에는 전역 `headers` 가 붙지 않는다

2026-12-14 실서버에서 확인: `routes` 로 내보낸 `/` 응답에는 `headers` 블록(5종)이 적용되지 않아
`/` 만 보안 헤더가 빠졌다(다른 경로는 정상). 그래서 **라우트 객체 안에 같은 5종을 직접 넣었다**.
`src/__tests__/seoMeta.test.ts` 가 라우트 헤더와 전역 헤더가 같은지 검사한다.

## `/app` 정적 본문 `#seo-static` (2026-12-16)

`/app` 은 React 가 `#root` 안만 그리는 CSR 셸이라, JS 를 끄면 body 본문이 0자(1,222B noscript 링크 9개뿐)였다.
구글은 JS 를 렌더링하지만, 로그인 게이트 UI 만 남는 면은 "색인할 가치가 낮은 페이지"로 판정되기 쉽다.

그래서 `index.source.html` 의 `<body>` 에 `#root` **바깥 형제**로 `<div id="seo-static">` 을 두었다.

- 내용: h1 1개 · 소개 문단 · 기능 5줄 · 하루 3분 사용법 · 기록/무료 범위 · FAQ 3문 · 랜딩·가이드 4면·정책 4면 링크
- 숨김: `src/main.jsx` 가 첫 페인트 두 번(rAF×2) 뒤 `body.classList.add('app-ready')` →
  `body.app-ready #seo-static{position:absolute;left:-9999px;...}` 로 화면 밖으로 옮긴다.
  **먼저 숨기면 앱이 그려지기 전 빈 화면이 보이므로** 숨기는 시점은 마운트 이후다(사용자 화면 영향 0).
- JS 미실행 환경에서는 이 블록이 그대로 보이고, `<noscript>` 는 "JavaScript 를 켜면 앱 화면이 열립니다" 한 줄만 덧붙인다
  (같은 요약을 되풀이하지 않는다).
- 수치는 앱의 실제 동작과 같게 유지한다. `src/__tests__/seoMeta.test.ts` 가 h1 1개·본문 길이(700자+)·
  9개 내부 링크·수치 일치·숨김 규칙을 고정한다.

## 손볼 때 체크리스트

1. 랜딩·가이드의 수치(05:00~08:00, +10P/+7P, +5P, +100P, 1~50P 확률)를 바꾸면 `src/lib/checkIn.ts`·
   `weeklyAttendance.ts`·`public/reward-policy.html` 과 같은지 확인한다. 테스트가 미출시 기능(만보기·리워드 상점·멤버십) 언급을 막는다.
2. 새 정적 페이지를 추가하면 `public/sitemap.xml` 에 넣고 `lastmod` 를 올린다.
   `/app` 은 2026-12-16부터 사이트맵에 **포함**한다(정적 본문 `#seo-static` 이 생겨 색인 대상이 됐다).
3. 배포 후 확인: `curl -s https://success-planner-sand.vercel.app/ | grep -c '<h1'` = 1,
   `/app` 200, `/app.html`·`/app/` 301, `/guide/*` 200, 보안 헤더 5종(`/` 포함).

## 모닝 인증은 인증 시점에 서버 시각을 다시 확인한다 (2026-12-14 P2-2)

가이드 §2·§4 의 「인증할 때마다 서버 시각을 확인하고, 확인하지 못하면 인증이 보류됩니다」가
실제 코드와 같도록 `handleCheckInMorning` 이 `confirmServerTimeForCheckIn()`(`src/lib/serverTime.ts`)을
먼저 통과한다. 실패(오프라인·타임아웃)면 기기 시계로 판정하지 않고 안내만 띄운 뒤 적립하지 않는다.
판정 시각·날짜 키·기록 시각은 화면 상태(`now`)가 아니라 방금 확인한 서버 오차로 만든다
(`src/__tests__/morningServerTimeGate.test.jsx` 가 고정).
