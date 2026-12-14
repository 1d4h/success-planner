# 목표·달력 탭 — 연간·월간·일간 세 칸 개편 — 2026-12-14

배경: 2026-12-14 이유영 님(공동 운영)이 `성공플래너`(`/app`)를 직접 써 보고 남긴 요청 —
"목표·달력 탭이 복잡해 보인다. 순차적 트리형 작성 대신 **연간 / 월간 / 일간 칸을 나눠** 목표를 적고
매일 한눈에 확인·체크할 수 있게 해 달라." 같은 날 스토어팩 교차 검토의 P2-B(로그인 홈 카카오 문안)와
앱 안 「운영자 블로그에서 더 보기」 링크 삭제 요청도 함께 반영했다.

## 화면 구조 (목표·달력 탭)

| 순서 | 섹션 | 내용 |
|---|---|---|
| 1 | 연속 달성 배너 | 기존 그대로(출석체크는 루틴 탭 한 곳) |
| 2 | 목표 관리(요약) | 연간 % · 월간 % · 오늘 n/m 세 칸 요약 + 목표가 없을 때 예시 |
| 3 | 연간 — 올해 목표 | 연 목표 목록(진행률·삭제) + 추가 입력 — 맨 위 고정 |
| 4 | 월간 — 월간 목표 | 월 목표 목록(진행률·삭제) + 추가 입력 |
| 5 | 일간 — 오늘 할 일 | 오늘 체크하는 실행 항목 목록(48px 터치) + 추가 입력 |
| 6 | 월간 성취 달력 | 기존 달력(출석 초록) · 날짜별 달성 현황 |

- 접기/펴기(`aria-expanded`) 버튼을 없앴다. 세 칸이 항상 펼쳐져 있어 앱을 열면 **올해 목표가 맨 위에** 보이고
  ("연 목표가 가장 위로 올라와서 동기부여가 되게끔 지속 노출" — 2026-12-14 2차 요청), 매일 체크하는 일간 칸은 달력 바로 위에 온다.
- 큰 글씨 기준 유지: 본문 15~16px · 제목 19~20px · 달력 날짜 16px. 터치 44px 이상(일간 행 48px, 삭제 44px).

## 저장 구조 — 예전 데이터 그대로

`sp_goals_tree`(localStorage)와 Supabase `user_app_state` 동기화 사본은 **같은 트리 모양**을 쓴다.

```
[ { id, title, months: [ { id, title, days: [ { id, title, completed, doneDates? } ] } ], periodYear? } ]
```

- 새로 만드는 연/월 노드에만 `periodYear` · `periodMonth` 를 덧붙인다. 예전 노드는 제목의 「2026년」·「12월」에서 읽는다(`goalTree.js`).
- 실행 항목 체크는 `doneDates: ['YYYY-MM-DD']` 로 날짜별로 남긴다. 예전 데이터(`completed` 하나)는 그 날 체크된 것으로 읽고,
  `completed`(한 번이라도 완료)도 계속 함께 갱신해 기존 진행률 계산과 문안이 그대로 성립한다.
- 일간 칸에서 항목을 추가할 때 오늘 연·월 노드가 없으면 「2026년 목표」·「12월 목표」를 만들어 붙인다(사용자가 보는 화면에 그대로 나타난다).

## 바뀐 파일

- `src/components/GoalTracking.jsx` — 세 칸 UI(2026-12-14 2차: 연간 → 월간 → 일간 순서)
- `src/lib/goalTree.js` — `toggleTaskOnDate` · `isDoneOn` · `findPeriodContext` · `ensurePeriodContext` · `ensureYearNode` · `collectDayItems` · `countDoneOn`
- `src/i18n.js` — 세 칸 라벨(ko·en·ja)
- `src/components/AuthHome.jsx` — 「카카오·Google 계정이나 이메일로」 → 「Google 계정이나 이메일로」, 운영자 블로그 링크 삭제
- `src/components/FooterMeta.jsx` — 고객지원의 운영자 블로그 링크 삭제(이메일·운영 시간만)
- `public/guide/goal-tree.html` · `public/landing.html` · 나머지 가이드 3면 — 세 칸 UI에 맞춘 문안(URL `/guide/goal-tree.html` 유지)
- `public/terms.html` — §2 목표 항목 문구, 개정 이력의 개인정보 처리방침 참조 v1.5 → v1.6
- `public/privacy.html` · `public/account-deletion.html` — 「목표 트리」 → 「목표(연간·월간·일간)」 표기
