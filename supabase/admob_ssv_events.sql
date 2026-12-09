-- 성공플래너 AdMob SSV 보상 거래 원장 (Supabase / PostgreSQL)
--
-- 용도
--  - AdMob SSV 콜백(api/admob-ssv.js)이 서명 검증을 통과한 거래를 1행씩 기록한다.
--  - transaction_id UNIQUE 로 같은 광고의 중복 적립(리플레이)을 DB 차원에서 막는다.
--  - 앱은 api/rewards/verify 로 "이 거래가 검증됐는지"만 조회한다(적립은 여기서만).
--
-- 적용 방법 (Supabase 대시보드 → SQL Editor 에 붙여넣고 Run)
--  1) 아래 SQL 실행
--  2) Vercel `success-planner` 프로젝트 → Settings → Environment Variables 에
--       SUPABASE_URL              = https://<project>.supabase.co
--       SUPABASE_SERVICE_ROLE_KEY = <service_role 키>   ← 서버 전용. VITE_ 접두사 금지
--     (Production + Preview)
--  3) 재배포 → SSV 콜백이 이 테이블에 기록되는지 확인
--
-- 주의: service_role 키는 RLS 를 우회한다. 서버 함수 환경변수에만 두고 클라이언트 번들에 넣지 않는다.

create table if not exists public.admob_ssv_events (
  transaction_id  text primary key,
  ad_unit         text        not null,
  reward_amount   integer     not null default 0,
  reward_item     text        not null default 'point',
  user_id         text        not null,
  custom_data     text        not null,
  ad_timestamp    bigint      not null,          -- AdMob 이 보낸 epoch ms
  verified_at     timestamptz not null default now(),
  created_at      timestamptz not null default now()
);

comment on table public.admob_ssv_events is 'AdMob SSV 검증 통과 거래 원장 — transaction_id 1회만 인정';

create index if not exists admob_ssv_events_user_idx on public.admob_ssv_events (user_id, created_at desc);
create index if not exists admob_ssv_events_verified_idx on public.admob_ssv_events (verified_at);

-- RLS: 클라이언트(anon)는 직접 읽고 쓸 수 없다. 서버 함수는 service_role 로만 접근한다.
alter table public.admob_ssv_events enable row level security;

-- (정책 없음 = anon/authenticated 전면 차단. service_role 은 RLS 우회)

-- 보관 기간: 개인정보 처리방침 v1.1 에 따라 90일 후 파기.
-- Supabase 무료 플랜에는 pg_cron 이 기본 활성화되어 있지 않다. 대시보드에서 pg_cron 을 켠 경우 아래를 사용:
-- select cron.schedule('admob-ssv-purge', '30 4 * * *',
--   $$delete from public.admob_ssv_events where verified_at < now() - interval '90 days'$$);
-- 켜지 않은 경우에는 수동으로 같은 delete 를 주기 실행하거나, 테이블이 작을 때는 두어도 무해하다.
