# 성공플래너 Android 원격 빌드 (Capacitor + GitHub Actions)

로컬에 JDK·Android SDK를 설치하지 않고 GitHub Actions에서 APK/AAB를 뽑는 구성입니다.
Play Console 등록비($25) 결제·스토어 업로드는 하지 않으며, 산출물은 Actions 아티팩트로만 보관합니다.

## 구성 요소

| 항목 | 값 / 위치 |
|---|---|
| 패키지명 | `com.d4h.successplanner` (`android/app/build.gradle` applicationId) |
| 앱 이름 | `성공플래너` (`android/app/src/main/res/values/strings.xml`) |
| Capacitor | 8.5.0 (core·cli·android) — Node 22, JDK 21, compileSdk/targetSdk **36**, minSdk 24 |
| 설정 | `capacitor.config.json` (`webDir: dist`, `appId`, `appName`) |
| 네이티브 프로젝트 | `android/` (커밋됨 — 웹 자산·빌드 산출물은 `android/.gitignore`가 제외) |
| 워크플로 | `docs/workflows/android-build.yml` (수동 실행 `workflow_dispatch`) — **설치 필요** |

### 워크플로 설치 (한 번만)

준비된 워크플로 파일은 `docs/workflows/android-build.yml` 에 있다. GitHub 의 저장소 쓰기 권한(앱)에 `workflows` 범위가 없어
자동으로 `.github/workflows/` 에 넣지 못했다. 다음 중 하나로 설치한다.

1. GitHub 웹 → `1d4h/success-planner` → **Add file → Create new file** → 경로에 `.github/workflows/android-build.yml` 입력 →
   `docs/workflows/android-build.yml` 내용(상단 ⚠️ 안내 주석 포함)을 붙여넣고 Commit
2. 또는 로컬에서:

   ```bash
   mkdir -p .github/workflows && cp docs/workflows/android-build.yml .github/workflows/android-build.yml
   git add .github/workflows/android-build.yml && git commit -m "ci(android): 원격 빌드 워크플로 설치" && git push
   ```

설치 후 Actions 탭에 **Android build (Capacitor)** 가 생긴다.

## 빌드 방법

1. GitHub 저장소 `1d4h/success-planner` → **Actions** → **Android build (Capacitor)** → **Run workflow**
   (먼저 위의 “워크플로 설치”를 한 번 거쳐야 목록에 나온다)
2. 입력값
   - `variant`: `debug-apk`(실기기 설치용, 디버그 서명) 또는 `release-aab`(Play 업로드용)
   - `version_name` / `version_code`: Play Console에 올릴 버전 (비우면 `github.run_number`를 versionCode로 사용)
   - `admob_app_id`: 넣으면 `AndroidManifest.xml`에 AdMob `APPLICATION_ID` meta-data를 주입
3. 실행이 끝나면 아티팩트 `success-planner-android-<variant>-<run_number>` 에서
   `android/app/build/outputs/apk/debug/*.apk` 또는 `android/app/build/outputs/bundle/release/*.aab` 를 내려받는다.

로컬에서 동일하게 빌드하려면 JDK 21 + Android SDK 36이 필요하다. CLI만 확인할 때는:

```bash
npm ci
npm run build
npx cap sync android
cd android && ./gradlew assembleDebug   # JDK·SDK 필요
```

## 서명 (Play 업로드용 AAB)

Play는 **업로드 키로 서명된 AAB**를 요구한다. Play Console 등록 후 다음 Secrets를 넣으면 `release-aab`가 서명된다.

| Secret | 내용 |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | 업로드 키 keystore(.jks) 파일을 `base64 -w0` 한 문자열 |
| `ANDROID_KEYSTORE_PASSWORD` | keystore 비밀번호 |
| `ANDROID_KEY_ALIAS` | 키 별칭 |
| `ANDROID_KEY_PASSWORD` | 키 비밀번호 |

키는 로컬에서 한 번 만든 뒤 안전한 곳에 보관한다(분실하면 같은 패키지로 업데이트 불가).

```bash
keytool -genkeypair -v -keystore upload-key.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000
base64 -w0 upload-key.jks   # → ANDROID_KEYSTORE_BASE64
```

Secrets가 없으면 unsigned AAB가 나오며, 이는 검증용일 뿐 Play에 업로드할 수 없다.

## 검증 기록 (2026-12-09)

워크플로를 설치하기 전에, 워크플로와 같은 순서로 로컬에서 직접 빌드해 **명령이 실제로 동작하는지** 확인했다.
(JDK 21 Temurin · Android SDK platform-tools/platforms;android-36/build-tools;36.0.0 · Gradle 8.14.3 · Ubuntu x64)

| 단계 | 결과 |
|---|---|
| `npm ci` · `npm run build` | 통과 (dist 에 `terms.html`·`reward-policy.html`·`.well-known/assetlinks.json` 포함) |
| `npx cap sync android` | 통과 (Capacitor 8.5.0) |
| `./gradlew assembleDebug` | **BUILD SUCCESSFUL** → `app-debug.apk` 4.1MB (AdMob 플러그인 연결 전) |
| `./gradlew bundleRelease` (서명 없음) | **BUILD SUCCESSFUL** → `app-release.aab` 3.0MB (unsigned) |
| 서명 주입 후 `bundleRelease` | **BUILD SUCCESSFUL** — `jarsigner -verify` 로 서명 검증됨(테스트 keystore, 빌드 후 삭제) |

APK 메타데이터(`aapt2 dump badging`): `package=com.d4h.successplanner`, `versionCode 1`, `versionName 1.0`,
`compileSdk 36`, `targetSdk 36`, `minSdk 24`.

### AdMob 플러그인 + SSV 연결 후 재검증 (2026-12-09)

| 단계 | 결과 |
|---|---|
| `npm ci` · `npm test` | 274/274 통과 (`api/__tests__/ssv.test.js` 29건 포함) |
| `npm run build` · `npx cap sync android` | 통과 — `@capacitor-community/admob@8.5.1` 이 Android 플러그인으로 등록됨(`capacitor.settings.gradle`, `capacitor.build.gradle`, `capacitor.plugins.json`) |
| `./gradlew assembleDebug` | **BUILD SUCCESSFUL** → `app-debug.apk` 14.3MB (플러그인·Play Services Ads 포함) |
| `./gradlew bundleRelease` | **BUILD SUCCESSFUL** (1m 47s) → `app-release.aab` 9.4MB (unsigned) |
| 병합 매니페스트 | `com.google.android.gms.ads.APPLICATION_ID = ca-app-pub-7511857276293910~1613084007` 실제 값 확인. `AD_ID`·`ACCESS_ADSERVICES_AD_ID`·`ACCESS_NETWORK_STATE` 권한 자동 병합 확인 |

산출물: `downloads/success_planner_android/성공플래너-debug-admob-ssv-1.0-2026-12-09.apk`,
`downloads/success_planner_android/성공플래너-release-1.0-2026-12-09.aab`.

> 로컬 컨테이너에서 `npx cap sync` 는 `os.userInfo()` ENOENT 로 실패할 수 있다(패스워드 엔트리 없는 환경).
> CI(GitHub Actions)에서는 정상이며, 로컬에서는 `NODE_OPTIONS=--require <os.userInfo 패치>` 로 우회했다(저장소에 커밋하지 않음).

### 큰글씨·간결 UI 개편 후 재빌드 (2026-12-10, `6c738c2`)

| 단계 | 결과 |
|---|---|
| `npm test` · `npm run lint` | **292/292 통과**, 0 errors (7 warnings) |
| `npm run build` | 통과 — 기준 글자 16px·문구 축소 번들 |
| 웹 자산 동기화 | `npx cap sync` 는 이 컨테이너에서 `os.userInfo()` ENOENT 로 실패 → `dist/` 를 `android/app/src/main/assets/public/` 에 직접 복사(플러그인 구성은 12-09 동기화 그대로) |
| `./gradlew --offline assembleDebug` | **BUILD SUCCESSFUL** → `app-debug.apk` 14,998,363B |
| `./gradlew --offline bundleRelease` | **BUILD SUCCESSFUL** → `app-release.aab` 9,864,285B (unsigned, `jarsigner -verify` → `jar is unsigned`) |
| APK/AAB 자산 확인 | `assets/public/index.html` 에 `05~06시 +10P`·`모닝 인증 (+7P)`·`7일 채우면 +100P` 포함 = 새 UI 가 실제로 들어갔음 |
| APK 메타데이터 | `com.d4h.successplanner` · versionCode 1 · versionName 1.0 · minSdk 24 · targetSdk 36 |

산출물: `downloads/success_planner_android/성공플래너-debug-large-1.0-2026-12-10.apk`,
`downloads/success_planner_android/성공플래너-release-large-1.0-2026-12-10-unsigned.aab`.
직전 빌드(목표 탭 개편본)는 같은 폴더의 `...-goal-calendar-1.0-2026-12-10.apk` 로 보관.

### 라이트 테마 전환 후 재빌드 (2026-12-10, `580fbf9`)

| 단계 | 결과 |
|---|---|
| `npm test` | 285/285 통과 (api/ssv 37건 포함) |
| `npm run build` | 통과 — 라이트 테마 번들(배경 `#F6F8FC`, `theme-color` 메타 교체) |
| 웹 자산 동기화 | `npx cap sync` 는 이 컨테이너에서 `os.userInfo()` ENOENT 로 실패 → `dist/` 를 `android/app/src/main/assets/public/` 에 직접 복사(플러그인 구성은 12-09 동기화 그대로) |
| `./gradlew assembleDebug` | **BUILD SUCCESSFUL** → `app-debug.apk` 14.9MB |
| `./gradlew bundleRelease` | **BUILD SUCCESSFUL** → `app-release.aab` 9.4MB (unsigned, `jarsigner -verify` → `jar is unsigned`) |
| APK 자산 확인 | `assets/public/index.html` 에 `#F6F8FC` 포함·라이트 테마 제목(🌅 제거) 반영 |

산출물: `downloads/success_planner_android/성공플래너-debug-light-1.0-2026-12-10.apk`,
`downloads/success_planner_android/성공플래너-release-light-1.0-2026-12-10-unsigned.aab`.

> GitHub Actions 러너에서의 실제 실행은 워크플로 설치 후 `Run workflow`로 확인해야 한다.

### 목표 탭 개편·추천 카드 모달 간소화 후 재빌드 (2026-12-10, `265ed4b`)

| 단계 | 결과 |
|---|---|
| `npm test` | 292/292 통과 (목표 탭 레이아웃 7건 신설, 모달 간소화 스펙 갱신) |
| `npm run build` | 통과 — `dist/index.html` 에 「목표·달력」·「목표 설정 (년 → 월 → 일)」 포함, 「일기 & 습관 회고」 0건 |
| 웹 자산 동기화 | `npx cap sync` 는 `os.userInfo()` ENOENT 로 실패 → `dist/` 를 `android/app/src/main/assets/public/` 에 직접 덮어쓰기(플러그인 구성은 12-09 동기화 그대로) |
| `./gradlew assembleDebug --offline` | **BUILD SUCCESSFUL** → `app-debug.apk` 14,998,363B |
| `./gradlew bundleRelease --offline` | **BUILD SUCCESSFUL** → `app-release.aab` 9,864,663B (unsigned) |
| APK 자산 확인 | `assets/public/index.html` 에 「목표·달력」 포함·「일기 & 습관 회고」 없음(zipfile 로 확인) |

산출물: `downloads/success_planner_android/성공플래너-debug-goal-calendar-1.0-2026-12-10.apk`,
`downloads/success_planner_android/성공플래너-release-goal-calendar-1.0-2026-12-10-unsigned.aab`.

### 로그인 홈·계정 동기화 개편 후 재빌드 (2026-12-10, `a9d6cd6`)

| 단계 | 결과 |
|---|---|
| `npm test` · `npm run lint` | **350/350 통과**, 0 errors (6 warnings) |
| `npm run build` | 통과 — 로그인 홈 번들(`로그인 없이 체험하기`·`auth-email`) + Supabase 공개 키 주입 |
| 웹 자산 동기화 | `npx cap sync` 는 이 컨테이너에서 `os.userInfo()` ENOENT 로 실패 → `dist/` 를 `android/app/src/main/assets/public/` 에 직접 복사(플러그인 구성은 12-09 동기화 그대로) |
| `./gradlew --offline assembleDebug` | **BUILD SUCCESSFUL** → `app-debug.apk` 15,657,823B (a9d6cd6) → 최종 `8aeb0a6`(비밀번호 재설정 화면 추가) 재빌드 **15,814,285B** |
| `./gradlew --offline bundleRelease` | **BUILD SUCCESSFUL** → `app-release.aab` 10,410,922B → 최종 `8aeb0a6` **10,411,571B** (unsigned, `jarsigner -verify` → `jar is unsigned`) |
| APK 자산 확인 | `assets/public/index.html` 에 `로그인 없이 체험하기`·`auth-email`·`내 기록 초기화`·`계정 삭제`·`새 비밀번호 설정`·Supabase URL·공개 키 포함 = 새 화면이 실제로 들어갔음 |
| APK 메타데이터 | `com.d4h.successplanner` · versionCode 1 · versionName 1.0 · minSdk 24 · targetSdk 36 |

산출물: `downloads/success_planner_android/성공플래너-debug-auth-1.0-2026-12-10.apk`,
`downloads/success_planner_android/성공플래너-release-auth-1.0-2026-12-10-unsigned.aab`.
직전 큰글씨 빌드(`...-debug-large-...apk`)는 같은 폴더에 그대로 보관.

> **계정 기능을 쓰려면 Vercel 환경변수가 필요하다**(Production·Preview): `VITE_SUPABASE_URL`,
> `VITE_SUPABASE_ANON_KEY`(공개 키). 값이 없으면 APK 도 로그인 홈에서 "계정 서버에 연결되어 있지 않아요" 안내와
> 함께 게스트 모드로만 동작한다. APK 에는 빌드 시점 값이 그대로 들어가므로, 값을 바꾸면 APK 를 다시 빌드해야 한다.
> 계정 삭제 API(`/api/account/delete`)는 서버의 `SUPABASE_URL`·`SUPABASE_SERVICE_ROLE_KEY` 를 쓴다.

### 이용약관 v1.1·개인정보 처리방침 v1.3 반영 재빌드 (2026-12-10, `1ca5463`)

앱 JSX·로직은 바뀌지 않고 **정적 정책 페이지(`public/terms.html`·`public/privacy.html`)·테스트·문서만** 바뀌었지만,
Capacitor 앱은 `assets/public/` 의 정책 페이지를 webview 로 직접 열기 때문에(앱 푸터·계정 시트의 `/terms.html`·`/privacy.html` 링크)
APK 안의 약관·처리방침도 새 판이어야 한다. 그래서 웹 자산을 다시 동기화하고 두 산출물을 재빌드했다.

| 단계 | 결과 |
|---|---|
| `npm test` · `npm run lint` | **359/359 통과**, 0 errors (6 warnings) |
| `npm run build` | 통과 — 앱 번들은 그대로, `dist/terms.html`(v1.1)·`dist/privacy.html`(v1.3) 포함 |
| 웹 자산 동기화 | `NODE_OPTIONS=--require /workspace/scratch/userinfo-shim.cjs node node_modules/.bin/cap sync android` → **성공**(1 플러그인: admob 8.5.1) |
| `gradle assembleDebug --no-daemon --max-workers=1 -Xmx1400m` | **BUILD SUCCESSFUL** (2m58s) → `app-debug.apk` **15,814,134B** |
| `gradle bundleRelease ... -x lintVitalRelease` | **BUILD SUCCESSFUL** (1m26s) → `app-release.aab` **10,412,945B** (unsigned) |
| APK/AAB 자산 확인 | `assets/public/terms.html` 에 `버전 1.1`, `privacy.html` 에 `버전 1.3`·`timeapi.io` 포함 |
| APK 메타데이터 | `com.d4h.successplanner` · versionCode 1 · versionName 1.0 · minSdk 24 · targetSdk 36 |

산출물: `downloads/success_planner_android/성공플래너-debug-legal-1.0-2026-12-10.apk`,
`downloads/success_planner_android/성공플래너-release-legal-1.0-2026-12-10-unsigned.aab`.
MD5 — debug `3debf8301eaebe6257a6250242389b67`, AAB `38e550fd8f2e769610f8a79200f84ff2`.
직전 로그인 홈 빌드(`...-debug-auth-...apk`·`...-release-auth-...aab`)는 같은 폴더에 그대로 보관.

## 인증·동기화 치명버그 수정 후 재빌드 (2026-12-10, `e6d4dd1`)

| 단계 | 결과 |
|---|---|
| `npm test` · `npm run lint` | **390/390 통과**, 0 errors (6 warnings — 모두 기존 경고) |
| `npm run build` | 통과 — `dist/index.html` 448.10 kB(gzip 136.54 kB), `dist/terms.html`·`privacy.html` 정정분 포함 |
| 웹 자산 동기화 | `NODE_OPTIONS=--require /workspace/scratch/spfix/os-userinfo-patch.cjs npx cap sync android` → **성공**(1 플러그인: admob 8.5.1) |
| `./gradlew --offline assembleDebug` | **BUILD SUCCESSFUL** (1m56s) → `app-debug.apk` **15,816,779B** |
| `./gradlew --offline bundleRelease` | **BUILD SUCCESSFUL** (1m28s) → `app-release.aab` **10,415,383B** — `jarsigner -verify` → `jar is unsigned` |
| APK 자산 확인 | `assets/public/index.html` 에 `계정에 동기화된 기록도 같은 초기 상태로`·`sp_sync_meta` 포함 = 수정된 번들이 실제로 들어갔음 |
| APK 메타데이터 | `com.d4h.successplanner` · versionCode 1 · versionName 1.0 · minSdk 24 · targetSdk 36 · compileSdk 36 |

산출물: `downloads/success_planner_android/성공플래너-debug-fix-1.0-2026-12-10.apk`,
`downloads/success_planner_android/성공플래너-release-fix-1.0-2026-12-10-unsigned.aab`.
MD5 — debug `8ab847455ec9c56dc645616a95be62a8`, AAB `0a6f3dc06f9f70d51a5ff3455abea0fe1`.
직전 법무 문구 빌드(`...-debug-legal-...apk`·`...-release-legal-...aab`)는 같은 폴더에 그대로 보관.

## 아직 남은 것 (출시 전)

1. **AdMob 콘솔 SSV 콜백 URL 등록(사용자 1회)** — `https://success-planner-sand.vercel.app/api/admob-ssv`
   (자세한 절차: `docs/ssv-verification.md` §2). 등록 전에도 앱은 동작하며, 등록 후부터 거래가 서버 원장에 쌓인다.
2. **실광고 전환** — `VITE_ADMOB_TESTING=false` 로 바꾸는 순간부터 실제 광고가 재생된다.
   이때 서버 검증(`VITE_REWARD_SERVER_URL`)이 설정되어 있지 않으면 보상이 지급되지 않는다(fail-closed).
3. **거래 원장 영속화** — `supabase/admob_ssv_events.sql` + `SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY`
   (없으면 메모리 원장 — 중복 차단이 약해짐). `docs/ssv-verification.md` §5.
4. ~~**런처 아이콘**~~ — 2026-12-12 `6b4cb6f` 에서 `mipmap-*` 5밀도(일반·원형·foreground)와 어댑티브 아이콘 XML 을 스토어 아이콘(`downloads/success_planner_store/icon_512.png`) 기준으로 교체 완료.
5. ~~**앱 아이콘·매니페스트(PWA)**~~ — 2026-12-12 PWA 아이콘 라운드에서 해결. 매니페스트는 `public/manifest.webmanifest` 정적 파일이 아니라 `vite.config.js` 의 `VitePWA.manifest` 가 빌드 때 만든다(`dist/manifest.webmanifest`). 이 라운드에서 아이콘 3종을 스토어 아이콘 기준으로 다시 뽑고 maskable 을 별도 파일로 분리했다(아래 절).
6. **버전 코드 정책** — 매 업로드마다 `version_code`를 올려야 한다(Actions 실행 번호를 기본값으로 둠).
7. **Play 데이터 보안 신고** — 광고 ID 만이 아니라 **GA4 분석 항목까지** 신고한다:
   앱 활동>앱 내 상호작용(분석), 기기 또는 기타 ID(광고 ID·GA4 클라이언트 ID·SSV 기기 앱 식별자, 광고+분석),
   대략적 위치(IP 기반, 분석+광고). 항목별 표는 `work/success-planner-store-package/store-listing-ko.md` §4-1.
   개인정보 처리방침 v1.3(2026-12-10)이 GA4·광고·SSV 조항과 시간 동기화 외부 호출을 담고 있어 그 표와 일치시킨다.
8. **업로드 키 서명 AAB** — 현재 AAB 는 unsigned. Play 업로드 전 `ANDROID_KEYSTORE_*` Secrets 필요.

### 카카오·Google 간편로그인 후 재빌드 (2026-12-10, `d0548ec`)

| 단계 | 결과 |
|---|---|
| `npm test` · `npm run lint` | **405/405 통과**, 0 errors (6 warnings, 모두 기존 것) |
| `npm run build` | 통과 — 로그인 홈에 「카카오로 시작하기」·「Google로 시작하기」 포함 |
| `npx cap sync android` | 통과 — `NODE_OPTIONS=--require <os.userInfo 패치>` 우회로 `os.userInfo() ENOENT` 회피. 플러그인 3개 등록: `@capacitor-community/admob@8.5.1` · **`@capacitor/app@8.1.2`** · **`@capacitor/browser@8.0.5`** |
| `./gradlew assembleDebug` | **BUILD SUCCESSFUL** → `app-debug.apk` **15,583,887B** (androidx.browser 1.9.0 신규 다운로드 필요해 오프라인 모드 불가 → 온라인 빌드) |
| `./gradlew bundleRelease` | **BUILD SUCCESSFUL** → `app-release.aab` **10,433,459B** (unsigned, META-INF 서명 없음 확인) |
| APK 자산 확인 | `assets/public/index.html` 에 `카카오로 시작하기`·`Google로 시작하기`·`sp_oauth_pending` 포함 |
| 병합 매니페스트 확인 | `com.d4h.successplanner` 스킴 · host `auth` · pathPrefix `/callback` intent-filter 존재(VIEW·DEFAULT·BROWSABLE) |

산출물: `downloads/success_planner_android/성공플래너-debug-oauth-1.0-2026-12-10.apk`,
`downloads/success_planner_android/성공플래너-release-oauth-1.0-2026-12-10-unsigned.aab`.
설정·동작·남은 카카오 비즈 앱 조건은 `docs/oauth-login.md` 참고.

### 홈 4단 디자인 개편 후 재빌드 (2026-12-11, `66673e1` · 앱 변경 `7d35b99`)

루틴 탭 첫 화면을 「내 포인트 · 오늘 성공 · 오늘 할 일」 4단으로 재구성하고, 개인정보 처리방침을 v1.5 로 올린 판.
정책 페이지가 바뀌었으므로(`privacy.html` v1.5, `terms.html` 푸터 버전 1.2 로 정정) APK 안의 정책 문서도 새 판으로 다시 넣었다.

| 단계 | 결과 |
|---|---|
| `npm test` · `npm run lint` | **414/414 통과**(홈 3단 테스트 7건 신설), 0 errors (6 warnings — 모두 기존 경고) |
| `npm run build` | 통과 — `dist/index.html` 485.21 kB(gzip 146.69 kB), `dist/privacy.html`(v1.5)·`dist/terms.html`(v1.2) 포함 |
| `npx cap sync android` | 통과 — `NODE_OPTIONS=--require=/workspace/scratch/spfix/os-userinfo-patch.cjs` 로 `os.userInfo() ENOENT` 회피. 플러그인 3개(admob 8.5.1 · app 8.1.2 · browser 8.0.5) |
| `./gradlew assembleDebug` | **BUILD SUCCESSFUL** → `app-debug.apk` **15,755,230B** (androidx.browser 1.9.0 캐시가 없어 `--offline` 불가 → 온라인 빌드. 첫 시도에서 `mergeDebugAssets` 가 이전 산출물을 못 지워 실패해 `app/build/intermediates/assets/debug/mergeDebugAssets` 를 지우고 재실행 → 성공) |
| `./gradlew bundleRelease -x lintVitalRelease` | **BUILD SUCCESSFUL** → `app-release.aab` **10,440,326B** (unsigned — `META-INF/*.RSA·SF·DSA` 0건, `jarsigner -verify` → `no manifest`) |
| APK 자산 확인 | `assets/public/index.html` 에 `오늘 성공`·`포인트 내역` 포함, `<meta name="sp-phase2-commerce">` **없음**(1차 2탭 빌드 확인), `privacy.html` **v1.5**·`terms.html` **v1.2**·`account-deletion.html` **v1.2** |
| APK 메타데이터 | `com.d4h.successplanner` · versionCode 1 · versionName 1.0 · minSdk 24 · targetSdk 36 (변경 없음) |

산출물: `downloads/success_planner_android/성공플래너-debug-home-1.0-2026-12-11.apk`,
`downloads/success_planner_android/성공플래너-release-home-1.0-2026-12-11-unsigned.aab`.
MD5 — debug `cc9140fd5d37dd5845d3f75282b25777`, AAB `98cab532e4fed113bf3d8795b51f2f11`.
직전 카카오·Google 로그인 빌드(`...-debug-oauth-...apk`·`...-release-oauth-...aab`)는 같은 폴더에 그대로 보관.

### 터치 모달 「7일 완주 챌린지」 박스 제거 · 이용약관 v1.3 후 재빌드 (2026-12-11, 앱 변경 `ef02630` · 약관 `2e2e020`)

대표가 APK 를 직접 열어 「오늘의 추천 카드」 모달 안의 「7일 완주 챌린지」 안내 박스를 빼 달라고 한 판.
같은 날 월억 측 교차 확인에서 나온 P1(약관 §3 「닉네임·프로필 사진」 → 「닉네임」)도 함께 반영했다.

| 단계 | 결과 |
|---|---|
| `npm test` · `npm run lint` | **414/414 통과**(모달에 7일 완주·추천 카드·주간 출석 보기·`article` 이 없음을 고정, `legalPages` 는 약관 v1.3 기준), 0 errors (6 warnings — 모두 기존 경고) |
| `npm run build` | 통과 — `dist/index.html` 484.19 kB(gzip 146.55 kB), `dist/terms.html` **v1.3** |
| `npx cap sync android` | 통과 — `NODE_OPTIONS=--require=/workspace/scratch/spfix/os-userinfo-patch.cjs` 로 `os.userInfo() ENOENT` 회피. 플러그인 3개(admob 8.5.1 · app 8.1.2 · browser 8.0.5) |
| `./gradlew assembleDebug` | **BUILD SUCCESSFUL** (1m 26s) → `app-debug.apk` **15,754,918B** |
| `./gradlew bundleRelease -x lintVitalRelease` | **BUILD SUCCESSFUL** → `app-release.aab` **10,440,248B** (unsigned — `META-INF/*.RSA·SF·DSA` 0건, `jarsigner -verify` → `jar is unsigned`) |
| APK 자산 확인 | `assets/public/index.html` 에 `7일 완주 챌린지` **0건**·`오늘 성공` 포함, `terms.html` **v1.3**(「프로필 사진은 요청하지 않습니다」 포함), `<meta name="sp-phase2-commerce">` **없음**(1차 2탭 빌드) |
| APK 메타데이터 | `com.d4h.successplanner` · versionCode 1 · versionName 1.0 · minSdk 24 · targetSdk 36 · compileSdk 36 (변경 없음), debug 서명 `CN=Android Debug` |

산출물: `downloads/success_planner_android/성공플래너-debug-modal-1.0-2026-12-11.apk`,
`downloads/success_planner_android/성공플래너-release-modal-1.0-2026-12-11-unsigned.aab`.
MD5 — debug `d5b6a4184fd70e49ea1c50733649ed3b`, AAB `6ec28313817fb0c2e32750f400802959`.
직전 홈 4단 빌드(`...-debug-home-...apk`·`...-release-home-...aab`)는 같은 폴더에 그대로 보관.

> **2차 5탭 미리보기 빌드 방법(2026-12-11 변경)**: 이 컨테이너의 `vite build` 는 `.env.production`·`process.env` 의 `VITE_*` 값을
> `import.meta.env` 번들 객체에 넣지 않아, `VITE_ENABLE_PHASE2_COMMERCE=true` 만으로는 2탭으로 빌드됐다.
> 그래서 `preview/phase2-5tabs` 브랜치의 `index.source.html` 에만 `<meta name="sp-phase2-commerce" content="true">` 를 두고
> `featureFlags.ts` 가 그 meta 도 읽게 했다. main 에는 이 meta 가 없으므로 1차 2탭 빌드가 유지된다.

### 랜딩 Android 출시 안내 · GA4 계측 · 스토어 팩 갱신 (2026-12-12, `cf51376` · 앞선 `875c674`·`1515a33`·`9c5ec95`)

12-12 오전에 웹 랜딩(로그인 홈)·정적 자산·스토어 문안만 손본 라운드. 앱 JSX 화면과 리워드·동기화 로직, Android 리소스는 이 라운드에서 바뀌지 않았다.

| 커밋 | 내용 |
|---|---|
| `875c674` (09:58) | `public/app-ads.txt` 신설(`google.com, pub-7511857276293910, DIRECT, f08c47fec0942fa0`) · 광고정책의 개인정보 버전 참조 **v1.5** 정정 · `public/404.html` 신설 · 정책 canonical/manifest 한국어 |
| `1515a33` (10:53) | 로그인 홈에 「Android 앱은 Google Play 출시를 준비 중입니다」 안내 블록 신설 + GA4 커스텀 이벤트 4종(`login_start`·`guest_start`·`checkin`·`reward_granted`, `src/lib/analytics.ts`, GA4 `G-YE628CDJ78`) |
| `9c5ec95` (10:55) | 안내 블록을 로그인 카드 아래·정책 링크 위로 이동 — 375×812 첫 화면에서 로그인·게스트 버튼 위치 유지 |
| `cf51376` (10:58) | `isNativeApp()` 일 때 안내 블록을 렌더하지 않음 — 앱 설치 사용자에게 「출시 준비 중」이 사실과 다르므로(웹에서는 그대로). `AuthHome.jsx`·테스트 1건(433/433) |

- 스토어 팩: `downloads/success_planner_store_2026-12-12_pack.zip` — `store-listing-ko.md`, 스크린샷 4장(`auth-01_login`~`auth-04_account`, 10:50 촬영), `icon_512.png`(10:57 갱신), `feature_1024x500.png`(10:57 갱신).
  직전 아이콘·피처 그래픽은 `downloads/success_planner_store/_이전판_스토어그래픽_2026-12-12/` 에 보관.
- 이 라운드에서는 APK/AAB 를 새로 내보내지 않았다(웹 자산만 변경). 마지막으로 내보낸 산출물은 12-11 의 `...-modal-1.0-2026-12-11.apk`·`...-modal-1.0-2026-12-11-unsigned.aab` 이고, 그 뒤 빌드 검증은 아래 두 절(6b4cb6f·정리 커밋)에서 이어졌다.

### 런처 아이콘 5밀도 교체 (2026-12-12, `6b4cb6f`)

Capacitor 기본 런처 아이콘(흰 바탕 파란 X)이 스토어 그래픽(`downloads/success_planner_store/icon_512.png`)과 달라 설치 후 브랜드가 어긋나던 것을,
0원으로 만든 스토어 아이콘 기준으로 **Android 리소스만** 교체했다(웹·기능·테스트 코드 무변경).

- `mipmap-{m,h,x,xx,xxx}dpi/ic_launcher.png` — 48/72/96/144/192px, 원본 그대로 축소
- `mipmap-*/ic_launcher_round.png` — 위 아이콘에 원형 마스크(안티앨리어스)
- `mipmap-*/ic_launcher_foreground.png` — 108dp 캔버스(108/162/216/324/432px), 별만 흰색·투명 배경으로 중앙 정렬(내용 반경 25%, 안전영역 33% 이내)
- `mipmap-anydpi-v26/ic_launcher(.round).xml` — background `@drawable/ic_launcher_background`, foreground `@mipmap/ic_launcher_foreground`
- `drawable/ic_launcher_background.xml` — 좌상 `#6466F0` → 우하 `#EB489A` 그라데이션(Capacitor 기본 청록 격자 벡터 대체), `values/ic_launcher_background.xml` `#A857C5`

| 단계 | 결과 (커밋 `6b4cb6f` 기록) |
|---|---|
| `npm test` · `npm run lint` | **433/433 통과**, 0 errors (경고 6건은 기존) |
| `./gradlew --offline assembleDebug` | **BUILD SUCCESSFUL** (2m 30s) |
| APK 아이콘 | `aapt2 dump badging` → `icon=res/mipmap-anydpi-v26/ic_launcher.xml` |

### 미사용 Capacitor 기본 아이콘 정리 (2026-12-12, `6b4cb6f` 이후 정리 커밋)

`6b4cb6f` 가 어댑티브 아이콘 foreground 를 `@mipmap/ic_launcher_foreground`(5밀도 PNG)로 바꾸면서
`android/app/src/main/res/drawable-v24/ic_launcher_foreground.xml`(Capacitor 기본 벡터, 1,880B)은 참조가 끊겼다.
`grep -rn "ic_launcher_foreground"`(node_modules·build 제외) 결과가 `mipmap-anydpi-v26/ic_launcher.xml`·`ic_launcher_round.xml` 의 `@mipmap/ic_launcher_foreground` 2건뿐이고 `@drawable/ic_launcher_foreground` 참조는 0건임을 확인한 뒤 삭제했다(`drawable-v24/` 디렉터리도 함께 사라짐).
`drawable/ic_launcher_background.xml` 은 어댑티브 아이콘 background 가 계속 쓰므로 남긴다.

| 단계 | 결과 |
|---|---|
| `npm test` | **433/433 통과** (40 파일) |
| `npm run lint` | **0 errors**, 6 warnings(모두 기존) — 104 파일 |
| `./gradlew --offline assembleDebug` | **BUILD SUCCESSFUL** (1m 37s) → `app-debug.apk` **15,581,905B**, MD5 `c97644f593d5a5bf191bc3cfe45c3aa0` |
| APK 리소스 확인 | zip 목록에 `res/drawable-v24/*` **0건**. 아이콘은 `res/mipmap-{m,h,x,xx,xxx}dpi-v4/ic_launcher(_foreground|_round).png` + `res/mipmap-anydpi-v26/ic_launcher(.round).xml` + `res/drawable/ic_launcher_background.xml` 뿐 |
| APK 메타데이터 | `com.d4h.successplanner` · versionCode 1 · versionName 1.0 · compileSdk/targetSdk 36 · minSdk 24 · `application-icon=res/mipmap-anydpi-v26/ic_launcher.xml` |

> 첫 시도는 `:app:mergeDebugResources` 가 `merged_res_blame_folder/.../multi-v2` 를 지우지 못해(`Unable to delete directory … after 10 attempts`) 실패했다.
> 코드 문제가 아니라 이전 빌드 산출물이 남은 탓이므로 `android/app/build/intermediates/{merged_res_blame_folder,merged_res,incremental}` 를 지우고 재실행해 성공했다(`mergeDebugAssets` 때와 같은 종류의 잔재).

### 현행 빌드 기준 (2026-12-12 정리 커밋 시점)

> 이 절은 `6b4cb6f`·아이콘 정리 커밋까지의 상태다. 그 뒤 PWA 아이콘 라운드에서 `assets/public/` 을 12-12 웹 자산으로 다시 동기화하고 APK 를 새로 뽑았다 — 맨 아래 절 참고.

- 소스 `main` = 12-12 랜딩·정책 변경분(`875c674`·`1515a33`·`9c5ec95`·`cf51376`) + `6b4cb6f` 아이콘 판 + 이번 아이콘 정리.
- 다만 `android/app/src/main/assets/public/`(git 제외)은 **12-11 05:13 동기화분**이다(`terms.html` v1.3, 12-12 랜딩 문안·GA4 계측 없음).
  그래서 이번 `assembleDebug` 산출물 `app-debug.apk`(15,581,905B)은 **12-11 웹 번들 + 새 아이콘 리소스**이고,
  이번 정리에서 검증한 것은 "참조 없는 아이콘을 지워도 리소스 병합·빌드가 정상"이라는 점이다.
- 12-12 랜딩 문안·정책·GA4 를 APK 에 넣으려면 `npm run build` → `npx cap sync android`(이 컨테이너는 `NODE_OPTIONS=--require=/workspace/scratch/spfix/os-userinfo-patch.cjs` 로 `os.userInfo() ENOENT` 회피)
  → `assembleDebug`/`bundleRelease` 순서로 다시 뽑아 `downloads/success_planner_android/` 에 같은 이름 규칙으로 보관한다.
- 마지막으로 **내보낸** 설치용 산출물은 12-11 `...-modal-1.0-2026-12-11.apk`(15,754,918B)·`...-modal-...aab`(10,440,248B)이다.

### PWA 아이콘·파비콘 현행화 + 12-12 웹 자산 APK 동기화 (2026-12-12, `82153d2`)

`6b4cb6f` 가 안드로이드 런처 아이콘만 스토어 아이콘으로 바꿔 두고, 웹 쪽 PWA 매니페스트 아이콘은 12-10 렌더본 그대로였다.
이 라운드에서 웹 아이콘을 같은 기준으로 맞추고, `assets/public/` 이 12-11 번들에 멈춰 있던 것도 12-12 웹 자산으로 다시 동기화해 debug APK 를 새로 뽑았다.

**점검 결과 — 무엇이 문제였나**

| 항목 | 이전 상태 | 이번 처리 |
|---|---|---|
| 매니페스트 위치 | `public/manifest.webmanifest` 정적 파일이 아니라 `vite.config.js` 의 `VitePWA.manifest` → 빌드 산출 `dist/manifest.webmanifest` | 그대로(코드가 맞다). `public/icons/` 디렉터리는 없고 아이콘은 `public/` 루트에 있다 |
| `icon-192.png`·`icon-512.png`·`apple-touch-icon.png` | 12-10 15:53 렌더본 — 모서리가 둥글게 깎이고 모서리 픽셀이 투명 | 스토어 아이콘(`downloads/success_planner_store/icon_512.png`, 12-12 10:57)을 풀블리드로 축소(192/512/180) |
| maskable | `purpose:'maskable'` 이 `icon-512.png` 를 그대로 재사용 — maskable 규격은 풀블리드·불투명 배경을 요구하는데 둥근 모서리에 투명 픽셀이 있었다(런처 마스크 모양에 따라 모서리가 비어 보일 수 있음) | `icon-maskable-512.png` 신설. 별 무게중심 기준 최대 반경 182.6px < maskable 안전 반경 204.8px(80% 원) 확인 |
| `favicon.svg` | **Vite 기본 번개 로고**(`#863bff`) 그대로 — 브라우저 탭이 앱 브랜드와 무관 | 아이콘 실루엣을 해석적 기하(팁 캡 원호 + 곧은 허리 변)로 벡터화. 원본 대비 IoU **0.942**, 1,504B |
| `favicon.ico` | 12-10 렌더본 64px 1장 | 16·32·48·64 4크기, 모서리 22% 라운드(8,210B) |
| 매니페스트 contents | 아이콘 3개 중 maskable 이 중복 파일 | `purpose` 를 any·any·maskable 로 명시, `includeAssets` 에 아이콘 3종 추가 |

문서에 남아 있던 「매니페스트 아이콘이 flaticon 외부 URL」 은 사실이 아니었다 — `vite.config.js` 는 2026-12-10 부터 `/icon-192.png`·`/icon-512.png` 를 가리켰고, flaticon URL 은 갱신되지 않은 옛 스냅숏 `success planner-index/index.html` 에만 남아 있었다(테스트 `seoMeta` 가 이미 외부 CDN 미사용을 고정).

**검증**

| 단계 | 결과 |
|---|---|
| `npm test` | **435/435 통과** (40 파일) — seoMeta 에 2건 신설(PNG IHDR 실제 크기 192/512/512/180, 파비콘 SVG 가 Vite 기본 로고가 아님) |
| `npm run lint` | **0 errors**, 6 warnings(모두 기존) |
| `npm run build` | 통과 — `dist/index.html` 486.04 kB(gzip 147.20 kB), `dist/manifest.webmanifest` 에 maskable 항목 포함, 아이콘·파비콘 7종이 `dist/` 에 복사됨 |
| `npx cap sync android` | 통과 — `NODE_OPTIONS=--require=/workspace/scratch/spfix/os-userinfo-patch.cjs` 로 `os.userInfo() ENOENT` 회피. 플러그인 3개(admob 8.5.1 · app 8.1.2 · browser 8.0.5) |
| `./gradlew --offline assembleDebug` | **BUILD SUCCESSFUL** (2m 33s) → `app-debug.apk` **15,496,617B** |
| APK 아이콘·자산 | `aapt2 dump badging` → `application-icon-*: res/mipmap-anydpi-v26/ic_launcher.xml`, `res/drawable-v24/*` 0건. `assets/public/` 의 `icon-192.png`·`icon-512.png`·`icon-maskable-512.png`·`favicon.ico`·`favicon.svg`·`apple-touch-icon.png`·`manifest.webmanifest` **7종 모두 `dist/` 와 MD5 일치** |
| APK 웹 자산(12-12) | `assets/public/index.html` 에 「출시를 준비 중입니다」·GA4 이벤트 `login_start`·`guest_start`·`reward_granted` 포함, `terms.html` **v1.3**·`privacy.html` **v1.5**, `<meta name="sp-phase2-commerce">` **없음**(1차 2탭 빌드) |
| APK 메타데이터 | `com.d4h.successplanner` · versionCode 1 · versionName 1.0 · minSdk 24 · compileSdk/targetSdk 36 |

산출물: `downloads/success_planner_android/성공플래너-debug-2026-12-12.apk`(15,496,617B, MD5 `ec50d057ec88f9b60c160757b7d5b5bc`, SHA-256 `8819abc3acdb08d8985dbcac3b083f0e0c8467a9b7683cd24f047b735011365a`).
이번 라운드는 debug APK 만 뽑았다(AAB 는 스토어 업로드 시점에 서명 키와 함께 별도 빌드). 아이콘 원본·생성 스크립트는 `scratch/spicons/`(저장소 밖 보관).
