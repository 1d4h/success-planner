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
| `./gradlew assembleDebug` | **BUILD SUCCESSFUL** (2m 34s) → `app-debug.apk` 4.1MB |
| `./gradlew bundleRelease` (서명 없음) | **BUILD SUCCESSFUL** (2m 50s) → `app-release.aab` 3.0MB (unsigned) |
| 서명 주입 후 `bundleRelease` | **BUILD SUCCESSFUL** — `jarsigner -verify` 로 서명 검증됨(테스트 keystore, 빌드 후 삭제) |

APK 메타데이터(`aapt2 dump badging`): `package=com.d4h.successplanner`, `versionCode 1`, `versionName 1.0`,
`compileSdk 36`, `targetSdk 36`, `minSdk 24`, 권한은 `INTERNET` 하나.

디버그 APK 는 `downloads/success_planner_android/성공플래너-debug-1.0-2026-12-09.apk` 에 보관했다(실기기 설치 확인용, 디버그 서명).

> GitHub Actions 러너에서의 실제 실행은 워크플로 설치 후 `Run workflow`로 확인해야 한다.

## 아직 연결하지 않은 것 (출시 전 결정 필요)

1. **AdMob 네이티브 광고** — 앱 코드의 `src/lib/admob.ts`는 `@capacitor-community/admob`을 동적 import하지만,
   이 저장소에는 플러그인이 설치되어 있지 않고 Vite 번들에도 포함되지 않는다. 따라서 네이티브 빌드에서도
   광고는 **5초 시뮬레이션**으로 대체된다. 실제 광고를 띄우려면 (a) 플러그인 설치 + 정적 import/`Capacitor.Plugins` 경로로
   연결, (b) `AndroidManifest.xml`의 AdMob App ID, (c) AdMob SSV 서버 검증이 필요하다.
   그 전까지 "오늘의 터치 3번"은 Play 심사에서 '가짜 광고'로 문제가 될 수 있으므로, 아래 중 하나를 골라야 한다.
   - 시뮬레이션 대신 광고 카드를 숨기고 1차 출시(출석·미라클 모닝만)로 간다
   - AdMob 플러그인 + SSV를 먼저 붙이고 출시한다
2. **런처 아이콘** — `android/app/src/main/res/mipmap-*` 는 Capacitor 기본 아이콘이다.
   스토어 아이콘(`downloads/success_planner_store/icon_512.png`)을 48·72·96·144·192px로 만들어 교체해야 한다.
3. **앱 아이콘·매니페스트(PWA)** — `vite.config.js` 매니페스트 아이콘이 아직 flaticon 외부 URL을 가리킨다.
   네이티브 앱에서는 영향이 없지만, 웹(PWA) 설치 아이콘은 로컬 PNG로 바꾸는 편이 좋다.
4. **버전 코드 정책** — 매 업로드마다 `version_code`를 올려야 한다(Actions 실행 번호를 기본값으로 둠).
5. **개인정보 처리방침의 광고 항목** — 현재 방침은 "광고를 게재하지 않음"으로 되어 있다.
   AdMob 실광고를 켜는 빌드를 올리기 전에 광고 식별자 처리 항목을 추가해야 한다(광고·포인트 정책은 v1.2에 반영됨).
