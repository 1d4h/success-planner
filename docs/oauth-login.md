# 카카오·Google 간편로그인 (SNS OAuth) 설정·동작 정리

2026-12-10 도입. 앱은 **이메일 로그인 + 카카오 + Google** 세 가지를 같은 화면에서 제공하고 사용자가 고른다.
결제 0원(무료 OAuth 앱/클라이언트만 사용).

## 1. 콘솔 설정값

### Supabase (`success-planner-ssv`, ref `uvjmugiwophxtcbctjyk`)

| 항목 | 값 |
|---|---|
| Authentication → Providers → **Google** | Enabled · Client ID `220811282940-1fnbth6920s7ceo4fp8g15sqkb3tq1jo.apps.googleusercontent.com` · Client Secret 저장됨 |
| Authentication → Providers → **Kakao** | Enabled · REST API 키 `8d48e17e…c03d9c`(2026-12-13 공개 저장소 점검 후 마스킹 · 실값은 Supabase → Authentication → Providers → Kakao 에서 확인) · Client Secret 저장됨 · **Allow users without an email: 켬** |
| Authentication → URL Configuration → Site URL | `https://success-planner-sand.vercel.app` |
| Redirect URLs (허용 목록) | `https://success-planner-*.vercel.app/**`, `http://localhost:5173/**`, `https://localhost/**`, `http://localhost/**`, `com.d4h.successplanner://auth/callback` |

### Google Cloud (`success-planner`, project `success-planner-517312`)

| 항목 | 값 |
|---|---|
| OAuth 동의화면(브랜딩) | 앱 이름 `성공플래너` · 홈페이지 `https://success-planner-sand.vercel.app` · 개인정보처리방침 `/privacy.html` · 약관 `/terms.html` · 승인된 도메인 `success-planner-sand.vercel.app` |
| 게시 상태 | **프로덕션**(External, 테스트 사용자 제한 없음). 요청 scope 는 `email profile` 뿐이라 별도 민감 scope 심사 대상이 아니다 |
| OAuth 클라이언트 | 유형 `웹 애플리케이션` · 이름 `성공플래너 웹 (Supabase)` |
| 승인된 리디렉션 URI | `https://uvjmugiwophxtcbctjyk.supabase.co/auth/v1/callback` |

### 카카오 디벨로퍼스 (앱 ID `1688798`)

| 항목 | 값 |
|---|---|
| 앱 이름/회사명/카테고리 | `성공플래너` / `이삭에너지` / 생산성/도구 · 대표 도메인 `https://success-planner-sand.vercel.app` |
| 카카오 로그인 | 사용 설정 ON · 플랫폼 키(REST API 키)에 **로그인 리다이렉트 URI** `https://uvjmugiwophxtcbctjyk.supabase.co/auth/v1/callback` 등록 |
| 클라이언트 시크릿 | 활성(코드 사용 설정) |
| 동의항목 | 프로필 정보(닉네임) **필수**, 프로필 사진 **선택**, 카카오계정(이메일) **필수** |
| 이메일 동의항목 | **필수 동의 (2026-12-15 개인 개발자 비즈 앱 전환 완료)** — 아래 3번 |
| 앱 아이콘 | 등록(128×128) |

## 2. 앱 동작 (웹 / Android)

- 공통(`src/lib/supabaseAuth.ts`)
  - `prepareOAuthSignIn(provider, redirectTo)` → PKCE verifier·state 생성, 기기 저장소(`sp_oauth_pending`)에 보관, `${SUPABASE}/auth/v1/authorize?provider=…&code_challenge=…&state=…` 반환
  - `completeOAuthSignIn(url)` → 돌아온 `?code=` + verifier 로 `POST /auth/v1/token?grant_type=pkce` → 세션 저장·동기화(기존 `hydrateFromRemote` 경로 그대로라 게스트 기록 병합이 유지된다)
  - 이메일 링크(`#…type=recovery`)는 OAuth 콜백으로 오인하지 않는다(`type` 파라미터로 구분)
- 웹(`AuthHome.jsx`) — 버튼 클릭 시 `window.location.assign(승인 주소)`, 배포 도메인으로 돌아오면 `AuthHome` 이 콜백을 처리
- Android — 인앱 WebView 는 Google 이 `403 disallowed_useragent` 로 막으므로 **`@capacitor/browser`(Custom Tab)** 로 열고, `com.d4h.successplanner://auth/callback` 딥링크로 복귀 → `@capacitor/app` 의 `appUrlOpen` 리스너(`App.jsx`)가 같은 `completeOAuthSignIn` 을 호출한다. `AndroidManifest.xml` 에 intent-filter 등록.

## 3. 카카오 이메일 동의항목 — 2026-12-15 해결 완료

Supabase 는 카카오 로그인 시 **항상** `account_email` scope 를 요청한다(GoTrue 소스 고정). 일반 앱이던 동안에는 이 동의항목 권한이 없어 카카오가 다음 오류로 거부했다.

> `KOE205` 「설정하지 않은 동의 항목: account_email」

**2026-12-15 처리 내역 (사업자등록번호 없이 가능했다)**
- 카카오디벨로퍼스 → 앱 `1688798` → 앱 > 일반 > 비즈니스 정보 → **`개인 개발자 비즈 앱 전환`** → 비즈 앱 전환 목적 「이메일 필수 동의」 선택 → 저장. 본인인증·사업자 정보 입력 창은 뜨지 않았고 즉시 반영됐다(앱 목록에 `비즈 앱` 표시).
- 카카오 로그인 → 동의항목 → `카카오계정(이메일)` **필수 동의**로 설정(동의 목적 `회원 식별 및 계정 연동`).
- 확인: `authorize?provider=kakao` → `kauth.kakao.com` 리다이렉트에 `scope=account_email …` 포함, `KOE205` 사라짐. 카카오 동의 화면에 필수 항목 「닉네임, 카카오계정(이메일)」 표시.
- 앱 코드: `AuthHome.jsx` 의 `KAKAO_LOGIN_READY = true` 로 전환(그 전에는 「준비 중」 배지). 이 한 줄 때문에 재배포가 필요하다.

## 4. 확인 방법

- 웹: `https://success-planner-sand.vercel.app/` → 「Google로 시작하기」 → 계정 선택/동의 → 앱으로 복귀 후 헤더 계정 칩이 이름으로 바뀌고 「내 계정」에 `동기화됨` 표시
- 게스트 병합: 게스트로 출석(+5P) → 계정 메뉴 「로그인해서 기록 이어가기」 → SNS 로그인 → 포인트·출석 유지
- 자동 테스트: `npm test` (`src/lib/__tests__/supabaseOAuth.test.ts`, `src/__tests__/AuthHome.test.jsx`)
