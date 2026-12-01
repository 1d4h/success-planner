# 보상형 광고(AdMob) SSV 서버 검증 & 결제 승인 체크리스트

> 현재 저장소는 **정적 웹앱**이라 서버가 없다. 웹에서는 5초 시뮬레이션 광고 + "로컬 데모 적립"만 동작하며
> 화면에 *데모 모드 / 서버 미검증* 경고를 표시한다. 실서비스(실제 광고·기프티콘 교환) 전에 아래 항목을
> **서버**에 구현해야 한다. 관련 코드: `src/lib/admob.ts`, `src/lib/rewardServer.ts`, `src/lib/paymentServer.ts`.

## 0. 원칙
- **브라우저 단독 적립 금지.** 클라이언트의 "광고 다 봤음"은 조작 가능하다. 포인트 원장은 서버 DB에만 둔다.
- **AdSense 리워드 유도 금지.** 보상형은 AdMob Rewarded 전용. AdSense 배너/사이드 광고를 보상과 연결하지 않는다.
- **실패-안전(fail-closed).** 검증 단계 중 하나라도 실패·미구현·오류면 지급하지 않는다.
- **키는 환경변수.** 실제 App ID / 광고단위 ID / 시크릿 키는 저장소에 커밋하지 않는다.

## 1. AdMob SSV 콜백 검증 항목
AdMob 콘솔 → 광고 단위 → *서버 측 확인* 에 콜백 URL(예: `https://api.example.com/admob/ssv`)을 등록하면,
보상 시점에 AdMob이 GET 요청으로 아래 쿼리를 보낸다.

| 항목 | 검증 내용 |
|---|---|
| **signature / key_id** | `&signature=` 앞의 원본 쿼리 문자열을 message로, `key_id`에 해당하는 공개키(ECDSA P-256, SHA-256)로 검증. 공개키는 `https://www.gstatic.com/admob/reward/verifier-keys.json`에서 받아 캐시(키 회전 대비 주기적 갱신). 서명 값은 base64url DER. |
| **transaction_id** | 서버 DB `ad_rewards.transaction_id`에 **UNIQUE 제약**. 이미 있으면 200 응답하되 지급하지 않음(멱등). INSERT와 포인트 적립을 한 트랜잭션으로. |
| **timestamp** | epoch ms. 현재 시각 대비 너무 오래됨(예: 1시간 초과) 또는 미래(5분 초과)면 거부 → 재전송 공격 방지. |
| **ad_unit** | 서버 env `ADMOB_REWARDED_AD_UNIT_ID`와 일치해야 함(다른 앱·테스트 광고단위 차단). |
| **reward_amount / reward_item** | AdMob 콘솔에 설정한 값(env `ADMOB_REWARD_AMOUNT`)과 일치. 실제 지급 포인트는 **서버가 결정**(클라이언트 값 신뢰 금지). |
| **user_id / custom_data** | 앱에서 `ssv.userId`/`ssv.customData`로 넘긴 값. 서버 세션의 사용자와 일치하는지, 미션 종류(mission/morning)가 유효한지 확인. |
| **중복·한도** | 서버에서도 일일 5회, 60초 쿨다운, 체크인 보너스는 체크인당 1회(미라클 모닝)를 다시 검사(클라이언트 검사는 UX용). |
| **ad_network** | 미디에이션 사용 시 허용 네트워크인지 확인(선택). |

검증 스텁: `verifySsvCallback()` (`src/lib/rewardServer.ts`) — 서명 검증 함수가 주입되지 않으면 `SIGNATURE_NOT_IMPLEMENTED`로 항상 실패.

## 2. 클라이언트 ↔ 서버 흐름(권장)
1. 앱: `generateTransactionId()`로 멱등키 생성 → `prepareRewardVideoAd({ ssv: { userId, customData } })`.
2. AdMob → 서버 SSV 콜백 → 서버 검증 통과 시 원장 적립.
3. 앱: 광고 종료 후 `POST {VITE_REWARD_SERVER_URL}/rewards/verify` 로 지급 여부 조회 → `{ granted: true }`일 때만 UI 반영.
4. 서버 응답이 없거나 `granted !== true`면 **미적립** 표시.

## 3. 결제(Toss Payments) 승인
- `?payment=success&plan=master` 같은 **URL 파라미터만으로 플랜을 열지 않는다**(현재 구현: "서버 검증 대기중" 배너만 표시).
- 서버 `POST /payments/confirm { paymentKey, orderId, amount, plan }`:
  1. `orderId`로 서버에 저장된 주문(금액·플랜·사용자) 조회, `amount` 일치 확인
  2. `POST https://api.tosspayments.com/v1/payments/confirm` (Authorization: `Basic base64(TOSS_SECRET_KEY:)`)
  3. `status === 'DONE'`·금액 일치 시 서버 DB의 사용자 플랜 갱신
  4. `{ verified: true, plan }` 응답 → 클라이언트는 `VITE_PAYMENT_SERVER_URL` 설정 + `verified===true` + plan 일치일 때만 적용
- 시크릿 키(`TOSS_SECRET_KEY`)는 서버 환경변수에만. 클라이언트 키(`test_ck_…`)만 프론트에 둔다.

## 4. 환경변수
| 변수 | 위치 | 용도 |
|---|---|---|
| `VITE_ADMOB_APP_ID` | 앱 빌드 | AdMob App ID (없으면 Google 테스트 ID) |
| `VITE_ADMOB_REWARDED_AD_UNIT_ID` | 앱 빌드 | 보상형 광고단위 ID (없으면 테스트 ID) |
| `VITE_ADMOB_TESTING` | 앱 빌드 | `false`일 때만 실광고 |
| `VITE_REWARD_SERVER_URL` | 앱 빌드 | 보상 지급 확인 서버 (없으면 데모 모드) |
| `VITE_REWARD_LOCAL_DEMO` | 앱 빌드 | `false`면 서버 없이 데모 적립도 차단 |
| `VITE_PAYMENT_SERVER_URL` | 앱 빌드 | 결제 승인 서버 (없으면 플랜 미개방) |
| `ADMOB_SSV_KEYS_URL`, `ADMOB_REWARDED_AD_UNIT_ID`, `ADMOB_REWARD_AMOUNT` | 서버 | SSV 검증 |
| `TOSS_SECRET_KEY` | 서버 | Toss 승인 API |

### 4-1. 발급된 AdMob ID 매핑 (2026-12-01)

AdMob 콘솔(`jinung.biz@gmail.com`)에서 만든 값이며, **Vercel `success-planner` 의 Production·Preview 두 환경에 등록**되어 있다.
저장소에는 값을 커밋하지 않는다(`.env.example` 는 빈 값).

| 항목 | AdMob 콘솔 이름 | 값 |
|---|---|---|
| 앱 (Android) | `성공플래너` (appId `1613084007`) | `ca-app-pub-7511857276293910~1613084007` |
| 보상형 광고 단위 | `success-planner-rewarded` | `ca-app-pub-7511857276293910/8042760985` |
| 테스트 모드 | — | `VITE_ADMOB_TESTING=true` (스토어 심사·출시 전까지 유지) |

- 앱 ID(`~`)는 네이티브 패키징 시 `android/app/src/main/AndroidManifest.xml` 의
  `<meta-data android:name="com.google.android.gms.ads.APPLICATION_ID" android:value="…"/>` 에도 넣어야 AdMob SDK 가 초기화된다.
  (이 저장소에는 아직 Capacitor/Android 프로젝트가 없다.)
- 광고 단위 ID(`/`)는 `prepareRewardVideoAd({ adId })` 로 런타임에 전달된다.
- SSV 서버 검증에서 `ad_unit` 비교 기준값도 같은 광고 단위 ID 이다(서버 env `ADMOB_REWARDED_AD_UNIT_ID`).
- 웹 브라우저에서는 AdMob 네이티브 SDK 가 없어 5초 시뮬레이션으로 폴백한다. 실제 광고는 Android 앱(Capacitor) 빌드에서만 로드된다.
