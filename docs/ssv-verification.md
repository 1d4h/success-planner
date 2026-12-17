# 보상형 광고(AdMob) SSV 서버 검증 — 구현·등록·운영

> 상태: **구현·배포 완료(2026-12-09)** — AdMob 보상형 광고 + SSV 콜백 검증 엔드포인트가 이 저장소에 있다.
> 남은 것은 **AdMob 콘솔에 콜백 URL 등록**(§2)과, 영속 원장이 필요할 때 §5 의 Supabase 설정이다.

## 0. 원칙
- **브라우저 단독 적립 금지.** 클라이언트의 "광고 다 봤음"은 조작 가능하다.
- **AdSense 리워드 유도 금지.** 보상형은 AdMob Rewarded 전용. AdSense 배너/사이드 광고를 보상과 연결하지 않는다.
- **실패-안전(fail-closed).** 서명·시각·광고단위·사용자·보상 종류 중 하나라도 검증되지 않으면 기록·지급하지 않는다.
- **키는 환경변수.** 시크릿은 `VITE_` 접두사를 쓰지 않는다(빌드 번들에 들어간다).

## 1. 구성 요소 (이 저장소)

| 경로 | 역할 |
|---|---|
| `src/lib/admob.ts` | 보상형 광고 1회 표시. 네이티브는 `@capacitor-community/admob` 실제 광고, 웹은 5초 시뮬레이션. `ssv: { userId, customData }` 로 보상 종류·기기 식별자를 넘긴다. |
| `src/lib/deviceId.ts` | SSV `user_id` 로 쓰는 기기 앱 식별자(`d`+32자리 16진수). 개인정보 아님(앱 데이터 삭제 시 소멸). |
| `src/lib/rewardServer.ts` | 광고 후 `POST {VITE_REWARD_SERVER_URL}/rewards/verify` 로 서버 검증 통과 여부 확인(PENDING 이면 최대 4회 재조회). |
| `api/admob-ssv.js` | **SSV 콜백** `GET /api/admob-ssv` — Google 공개키로 서명 검증 후 거래 원장 기록. |
| `api/rewards/verify.js` | **보상 확인** `POST /api/rewards/verify` — 그 거래가 검증됐는지 조회(적립은 SSV 쪽에서만). |
| `api/_lib/ssv.js` | 파싱·공개키 캐시(`verifier-keys.json`, 12시간)·ECDSA P-256/SHA-256 검증·모든 검사 규칙. |
| `api/_lib/store.js` | 거래 원장. 기본 메모리, `SUPABASE_URL`+`SUPABASE_SERVICE_ROLE_KEY` 가 있으면 Supabase REST. |
| `api/__tests__/ssv.test.js` | 단위 테스트 29건(서명 위조·만료·광고단위·중복·핸들러·CORS·Supabase 계약). |
| `android/app/src/main/AndroidManifest.xml` | AdMob `APPLICATION_ID` meta-data(`${admobAppId}`) + AD_ID 권한. |

### 검증 규칙 (요약)

| 항목 | 처리 |
|---|---|
| `signature` / `key_id` | `&signature=` **앞의 원본 쿼리 문자열**을 message 로, `key_id` 공개키로 ECDSA-SHA256 검증(DER, 실패 시 raw r‖s 재시도). 공개키 목록은 Google URL 에서 받아 12시간 캐시, 실패 시 마지막 성공 목록 사용. |
| `timestamp` | epoch ms. 1시간 초과 → `EXPIRED`, 5분 이상 미래 → `FUTURE_TIMESTAMP`. |
| `ad_unit` | env `ADMOB_REWARDED_AD_UNIT_ID`(기본 `ca-app-pub-7511857276293910/8042760985`)와 일치해야 함. |
| `reward_amount` | env `ADMOB_REWARD_AMOUNT` 가 있을 때만 비교(없으면 생략). |
| `user_id` | 필수. `^[A-Za-z0-9_.:-]{6,128}$`. |
| `custom_data` | 필수. 허용 보상 종류(`mission`·`morning`·`evening`·`weekly-bonus`·`step`·`streak-freeze`·`lucky-box`)만. |
| `transaction_id` | 원장에 1행만. 재전송이면 `200 DUPLICATE`(AdMob 재시도 중단)로 응답하고 추가 지급 없음. |
| 인프라 오류 | 공개키 조회·원장 저장 실패는 `500` → AdMob 이 재시도. |

> 운영 진단 헤더: `x-ssv-keys: live|fallback` — Google 공개키 원본을 읽었는지, 비상 사본(`api/_lib/verifier-keys-fallback.js`)을 썼는지 보여준다.
> 사본을 쓰는 경우 `x-ssv-keys-error` 에 원인(`KEYS_EMPTY` 등)이 함께 온다. 원본 조회는 매 콜드 스타트마다 재시도하므로 회복되면 자동으로 live 로 돌아간다.
> 2026-12-09 실서버 확인: `live` (원본 조회 성공) · 위조 서명 → `400 BAD_SIGNATURE`.

### 응답 코드
- `200 OK` 검증 통과 / `200 DUPLICATE` 이미 처리된 거래 / `200 PROBE_OK` AdMob 콘솔 URL 확인용 테스트 요청(지급 없음)
- `400` 검증 실패(사유 문자열: `BAD_SIGNATURE`, `EXPIRED`, `AD_UNIT_MISMATCH`, `INVALID_CUSTOM_DATA` …)
- `405` GET/HEAD 외 · `500` 키·저장소 장애

## 2. AdMob 콘솔 등록 (사용자가 하는 일 — 1회)

1. https://admob.google.com → **앱** → `성공플래너` → **광고 단위** → `success-planner-rewarded`
2. **서버 측 확인(SSV)** 항목의 *콜백 URL* 에 아래를 넣고 저장
   ```
   https://success-planner-sand.vercel.app/api/admob-ssv
   ```
   이때 콘솔의 **URL 확인(Verify URL)** 도구는 고정 테스트 광고 단위(`ad_unit=1234567890`,
   `transaction_id=123456789`, `reward_item=Reward`, user-agent `Google-AdMob-Reward-Verification`)로
   Google 실제 키 서명을 붙인 테스트 콜백을 보낸다(2026-12-18 실측). 서버는 이 요청을
   `200 PROBE_OK` 로 받아주며 원장에는 남기지 않는다(`api/_lib/ssv.js` `isConsoleProbe`).
   실제 지급 거래는 우리 광고 단위 ID 로만 오므로 검증 규칙은 그대로 fail-closed 다.
3. (선택) **보상** 설정이 `1` / `point` 인지 확인 — 서버 env `ADMOB_REWARD_AMOUNT=1` 과 맞춘다.
4. 저장 후 24시간 이내 적용. 실제 광고가 재생되면 콜백이 들어오고, Vercel 함수 로그(`Functions → admob-ssv`)에
   `{"evt":"ssv_ok","transactionId":...}` 가 찍히면 연결 완료다.

> 등록만으로 광고·앱 동작이 바뀌지는 않는다(콜백은 Google→서버 방향). 실패한 콜백은 앱 화면에 영향이 없다.

## 3. 클라이언트 ↔ 서버 흐름

1. 앱: `showRewardedAd({ customData: kind, userId: getDeviceUserId() })` → `prepareRewardVideoAd({ adId, isTesting, ssv })`
2. 광고 시청 완료 → AdMob 이 §2 URL 로 SSV 콜백 전송 → 서버 검증·원장 기록
3. 앱: `POST /api/rewards/verify { transactionId, kind, userId, adUnitId }`
   - `{ granted: true }` → 적립 확정
   - `{ granted: false, reason: 'PENDING' }` → 0.8초 간격 최대 4회 재조회
4. `VITE_REWARD_SERVER_URL` 이 없으면(현재 기본값) 테스트 광고에 한해 **로컬 데모 적립** + 화면 경고.
   `VITE_ADMOB_TESTING=false`(실광고) 상태에서 서버 URL 이 없으면 **적립하지 않는다**(fail-closed).

## 4. 테스트

```bash
npm test          # 274건 (api/__tests__/ssv.test.js 29건 포함)
npm run lint
npm run build
```

로컬에서 서명 검증 흐름을 직접 확인하려면 `api/__tests__/ssv.test.js` 의 `makeQuery()` 처럼
테스트 키 쌍으로 서명한 쿼리를 만들면 된다(운영 키로는 만들 수 없다).

## 5. 거래 원장(중복 적립 차단) — 영속 저장소

- 기본값: **프로세스 메모리**(같은 인스턴스 안에서만 유효). 콜드 스타트·인스턴스 분산 시 중복 차단이 약해진다.
- 운영 권장: **Supabase 무료 티어**
  1. `supabase/admob_ssv_events.sql` 을 Supabase SQL Editor 에서 실행(table + RLS)
  2. Vercel `success-planner` → Settings → Environment Variables 에 `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`
  3. 재배포 → 같은 transaction_id 재전송이 `DUPLICATE` 로 응답하는지 확인
- Vercel 은 함수 파일마다 인스턴스가 다르므로, 두 엔드포인트가 같은 원장을 보려면 영속 저장소가 필요하다.

## 6. 결제(Toss Payments) 승인 — 아직 미구현(참고)
- `?payment=success&plan=master` 같은 URL 파라미터만으로 플랜을 열지 않는다(현재: "서버 검증 대기중" 배너).
- `POST /payments/confirm { paymentKey, orderId, amount, plan }` → 저장된 주문 확인 → Toss 승인 API → 플랜 갱신.

## 7. 환경변수

| 변수 | 위치 | 용도 |
|---|---|---|
| `VITE_ADMOB_APP_ID` | 앱 빌드 | AdMob 앱 ID(없으면 Google 테스트 ID). 네이티브는 `AndroidManifest` 의 `admobAppId` 가 실제 값을 넣는다 |
| `VITE_ADMOB_REWARDED_AD_UNIT_ID` | 앱 빌드 | 보상형 광고 단위(없으면 테스트 ID) |
| `VITE_ADMOB_TESTING` | 앱 빌드 | `false` 일 때만 실광고 |
| `VITE_REWARD_SERVER_URL` | 앱 빌드 | 보상 확인 서버(`https://success-planner-sand.vercel.app/api`) |
| `VITE_REWARD_LOCAL_DEMO` | 앱 빌드 | `false` 면 서버 없이 데모 적립도 차단 |
| `ADMOB_REWARDED_AD_UNIT_ID`, `ADMOB_REWARD_AMOUNT`, `ADMOB_SSV_KEYS_URL`, `ADMOB_SSV_MAX_AGE_MS` | 서버 | SSV 검증 |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | 서버 | 거래 원장 |
| `TOSS_SECRET_KEY` | 서버 | Toss 승인(미구현) |

### 7-1. 발급된 AdMob ID 매핑 (2026-12-01 발급)

AdMob 콘솔(`jinung.biz@gmail.com`)에서 만든 값이다. 앱 ID는 공개 식별자로 APK 안에 들어가며,
광고 단위 ID는 런타임에 전달된다. Vercel `success-planner` 의 Production·Preview 환경변수에도 등록돼 있다.

| 항목 | AdMob 콘솔 이름 | 값 |
|---|---|---|
| 앱 (Android) | `성공플래너` (appId `1613084007`) | `ca-app-pub-7511857276293910~1613084007` |
| 보상형 광고 단위 | `success-planner-rewarded` | `ca-app-pub-7511857276293910/8042760985` |
| 테스트 모드 | — | `VITE_ADMOB_TESTING=true` (출시 직전 `false` 로 전환) |

### 7-2. Android 매니페스트 연결 (2026-12-09)

- `AndroidManifest.xml`: `com.google.android.gms.ads.APPLICATION_ID` = `${admobAppId}`,
  `AD_ID`·`ACCESS_NETWORK_STATE` 권한, SDK 초기화·광고 로딩 최적화 meta-data.
- `app/build.gradle`: `manifestPlaceholders.admobAppId` 기본값 = 실제 앱 ID.
  교체: `ADMOB_APP_ID` 환경변수 또는 `-PadmobAppId=...`.
- 빌드 산출물의 병합 매니페스트에서 실제 값이 들어간 것을 확인했다(2026-12-09).
- Play **데이터 보안**에는 "광고 ID 수집·이용(광고·보상 검증)"을 신고해야 한다.
