-- 지옥 하강 산책 · Supabase 설정 (SQL Editor 에 통째로 붙여 넣고 Run)
-- 여러 번 실행해도 안전합니다.
-- 사전 설정: Authentication → Sign In / Providers → "Allow anonymous sign-ins" 켜기
--
-- 담는 것: 대나무숲 익명 글, 촛불 공감, 신고, 관리자 목록
-- 담지 않는 것: 개인 답변, 밑줄, 비공개 책 제목, 독서 시간 (모두 방문자 브라우저에만 저장)

-- 1) 익명 글
create table if not exists public.bamboo_posts (
  id bigint generated always as identity primary key,
  author uuid not null default auth.uid() references auth.users(id) on delete cascade,
  alias text not null check (char_length(alias) between 2 and 24),
  cat text not null check (cat in ('pride','desire','wrath','violence','life','lethe')),
  body text not null check (char_length(btrim(body)) between 1 and 150),
  candles integer not null default 0,
  reports integer not null default 0,
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists bamboo_posts_new on public.bamboo_posts (created_at desc) where not hidden;
create index if not exists bamboo_posts_top on public.bamboo_posts (candles desc, created_at desc) where not hidden;

-- 2) 촛불: 한 사람이 한 글에 한 번만
create table if not exists public.bamboo_candles (
  post_id bigint not null references public.bamboo_posts(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

-- 3) 신고: 한 사람이 한 글에 한 번만. 3건이 모이면 자동으로 숨김
create table if not exists public.bamboo_reports (
  post_id bigint not null references public.bamboo_posts(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

-- 4) 관리자: 관리자의 익명 사용자 id 를 여기에 넣습니다 (아래 안내 참고)
create table if not exists public.bamboo_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);

-- RLS: 표는 직접 읽지 못하게 막고, 쓰기는 자기 이름으로만
alter table public.bamboo_posts enable row level security;
alter table public.bamboo_candles enable row level security;
alter table public.bamboo_reports enable row level security;
alter table public.bamboo_admins enable row level security;

revoke all on public.bamboo_posts, public.bamboo_candles, public.bamboo_reports, public.bamboo_admins from anon, authenticated;
grant insert (alias, cat, body) on public.bamboo_posts to authenticated;
grant insert (post_id) on public.bamboo_candles to authenticated;
grant insert (post_id) on public.bamboo_reports to authenticated;

drop policy if exists "write own post" on public.bamboo_posts;
create policy "write own post" on public.bamboo_posts for insert to authenticated with check (author = auth.uid());
drop policy if exists "light own candle" on public.bamboo_candles;
create policy "light own candle" on public.bamboo_candles for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "file own report" on public.bamboo_reports;
create policy "file own report" on public.bamboo_reports for insert to authenticated with check (user_id = auth.uid());

-- 공개 목록: 작성자 id 는 내보내지 않고, 내 글인지(mine)와 내가 촛불을 켰는지(lit)만 알려 줍니다
create or replace view public.bamboo_feed with (security_barrier = true) as
  select p.id, p.alias, p.cat, p.body, p.candles, p.created_at,
         (p.author = auth.uid()) as mine,
         exists (select 1 from public.bamboo_candles c where c.post_id = p.id and c.user_id = auth.uid()) as lit
  from public.bamboo_posts p
  where not p.hidden;
revoke all on public.bamboo_feed from anon, authenticated;
grant select on public.bamboo_feed to anon, authenticated;

-- 도배 막기: 1분에 1개, 하루 10개
create or replace function public.bamboo_post_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from bamboo_posts where author = new.author and created_at > now() - interval '60 seconds') then
    raise exception 'too_fast' using errcode = 'P0001';
  end if;
  if (select count(*) from bamboo_posts where author = new.author and created_at > now() - interval '1 day') >= 10 then
    raise exception 'daily_limit' using errcode = 'P0001';
  end if;
  new.candles := 0; new.reports := 0; new.hidden := false; new.created_at := now();
  return new;
end $$;
drop trigger if exists bamboo_post_guard on public.bamboo_posts;
create trigger bamboo_post_guard before insert on public.bamboo_posts for each row execute function public.bamboo_post_guard();

-- 촛불·신고 수 세기 (실제 기록 수만 반영)
create or replace function public.bamboo_count() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'bamboo_candles' then
    update bamboo_posts set candles = (select count(*) from bamboo_candles where post_id = new.post_id) where id = new.post_id;
  else
    update bamboo_posts set reports = (select count(*) from bamboo_reports where post_id = new.post_id),
                            hidden = hidden or (select count(*) from bamboo_reports where post_id = new.post_id) >= 3
     where id = new.post_id;
  end if;
  return null;
end $$;
drop trigger if exists bamboo_candle_count on public.bamboo_candles;
create trigger bamboo_candle_count after insert on public.bamboo_candles for each row execute function public.bamboo_count();
drop trigger if exists bamboo_report_count on public.bamboo_reports;
create trigger bamboo_report_count after insert on public.bamboo_reports for each row execute function public.bamboo_count();

-- 촛불은 1분에 20번까지
create or replace function public.bamboo_candle_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from bamboo_candles where user_id = new.user_id and created_at > now() - interval '60 seconds') >= 20 then
    raise exception 'too_fast' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists bamboo_candle_guard on public.bamboo_candles;
create trigger bamboo_candle_guard before insert on public.bamboo_candles for each row execute function public.bamboo_candle_guard();

-- 내 글 지우기: 서버에서 작성자 본인인지 확인
create or replace function public.delete_my_post(pid bigint) returns void language plpgsql security definer set search_path = public as $$
begin
  delete from bamboo_posts where id = pid and author = auth.uid();
  if not found then raise exception 'not_yours' using errcode = 'P0001'; end if;
end $$;
revoke all on function public.delete_my_post(bigint) from public, anon;
grant execute on function public.delete_my_post(bigint) to authenticated;

-- 관리자 숨김/보이기: 서버에서 관리자 목록에 있는지 확인
create or replace function public.admin_hide_post(pid bigint, hide boolean default true) returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from bamboo_admins where user_id = auth.uid()) then raise exception 'not_admin' using errcode = 'P0001'; end if;
  update bamboo_posts set hidden = hide where id = pid;
end $$;
revoke all on function public.admin_hide_post(bigint, boolean) from public, anon;
grant execute on function public.admin_hide_post(bigint, boolean) to authenticated;

-- 관리자 지정 방법:
--   1) 관리자가 쓰는 브라우저에서 사이트를 연 뒤, 주소창 끝에 #whoami 를 붙여 열면 화면 아래에 내 익명 id 가 보입니다.
--   2) insert into public.bamboo_admins (user_id) values ('그 id');
-- 대시보드에서 직접 숨기기: Table Editor → bamboo_posts → hidden 을 true 로.
