# assetlinks.json — TWA 도메인 검증 (Digital Asset Links)

TWA(Trusted Web Activity)로 감싼 Android 앱이 이 웹사이트의 주인임을 증명하는 파일입니다.
이 파일이 없거나 서명 지문이 틀리면 앱을 실행했을 때 **상단에 주소창(Chrome 커스텀 탭)이 남아** 앱처럼 보이지 않습니다.

- 파일: `public/.well-known/assetlinks.json` → 빌드 시 `dist/.well-known/assetlinks.json` 로 복사
- 공개 URL: <https://success-planner-sand.vercel.app/.well-known/assetlinks.json>
- 패키지명: `com.d4h.successplanner` (TWA 생성 시 정한 값. 한 번 정하면 변경 불가)
- 현재 값은 **자리표시자**입니다. Play Console·키스토어에서 실제 지문을 받아 교체해야 검증이 통과합니다.

## 1. 교체해야 할 두 지문

| 순서 | 값 | 받는 곳 |
|---|---|---|
| 1 | `TODO_REPLACE_WITH_UPLOAD_KEY_SHA256` | 업로드 키(로컬 `android.keystore`)의 SHA-256 |
| 2 | `TODO_REPLACE_WITH_PLAY_APP_SIGNING_SHA256` | Play Console → 앱 → 테스트 및 출시 → 앱 무결성 → **앱 서명** 의 SHA-256 |

```bash
# 업로드 키 지문 (Bubblewrap 이 만든 키스토어)
keytool -list -v -keystore android.keystore -alias android | grep SHA256
```

Play 앱 서명을 쓰면 실제 배포 APK는 Google 키로 서명되므로 **두 지문을 모두** 넣어야 합니다.
형식: 대문자 16진수, 콜론(:) 구분 — 예) `AB:CD:EF:12:...:9F` (32바이트 = 32쌍)

## 2. 교체 후 확인

```bash
# 1) 200 + application/json + 리다이렉트 없음
curl -sI https://success-planner-sand.vercel.app/.well-known/assetlinks.json

# 2) Google Digital Asset Links 검증 (statements 배열에 우리 패키지가 나와야 통과)
curl -s "https://digitalassetlinks.googleapis.com/v1/statements:list?source.web.site=https://success-planner-sand.vercel.app&relation=delegate_permission/common.handle_all_urls"
```

기기에서는 보통 즉시 반영되지만, 안 되면 TWA 앱을 삭제하고 다시 설치합니다.

## 3. 주의

- 도메인을 바꾸면(예: 커스텀 도메인 연결) TWA의 `host`·assetlinks를 함께 바꾸고 **앱 업데이트**를 올려야 합니다.
- 이 파일은 삭제하지 마세요. 삭제되면 다음 실행부터 주소창이 다시 보입니다.
- 자리표시자 문자열은 올바른 JSON(문자열)이라 404·500 없이 200으로 응답합니다. 다만 **검증은 통과하지 않습니다.**
- Persona/Play 심사 자체는 이 파일과 무관하게 진행되지만, 실기기에서 앱다운 실행을 확인하려면 교체가 필요합니다.

## 4. 관련 페이지

- 개인정보 처리방침: `/privacy`, `/privacy.html`
- 계정·데이터 삭제 안내: `/account-deletion`, `/delete-account`
  (확장자 없는 경로는 `vercel.json` 의 rewrite 로 연결됩니다)
