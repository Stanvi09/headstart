-- =====================================================================
--  HeadStart · Supabase setup script
--  Paste into Supabase → SQL Editor → Run.
--  Safe to re-run: it resets all HeadStart tables and demo accounts.
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------
-- 0. Clean slate (re-runnable)
-- ---------------------------------------------------------------------
delete from auth.users where email like '%@headstart.demo';

drop table if exists public.migraine_attacks cascade;
drop table if exists public.diary_entries  cascade;
drop table if exists public.live_alerts    cascade;
drop table if exists public.health_passes  cascade;
drop table if exists public.habit_logs     cascade;
drop table if exists public.care_links     cascade;
drop table if exists public.profiles       cascade;

-- ---------------------------------------------------------------------
-- 1. Default privacy settings
--    Shape: { <viewer role>: { <resource>: true|false } }
-- ---------------------------------------------------------------------
create or replace function public.default_privacy()
returns jsonb language sql immutable as $$
  select '{
    "professor":     {"health_passes": true},
    "lab_assistant": {"health_passes": true, "live_alerts": true},
    "doctor":        {"habit_logs": true, "health_passes": true, "live_alerts": true, "diary": false},
    "roommate":      {"live_alerts": true},
    "warden":        {"live_alerts": true, "meal_flags": true},
    "parent":        {"weekly_digest": true, "live_alerts": true},
    "counselor":     {"anonymous_aggregate": true}
  }'::jsonb
$$;

-- ---------------------------------------------------------------------
-- 2. Tables
-- ---------------------------------------------------------------------
create table public.profiles (
  id                   uuid primary key references auth.users(id) on delete cascade,
  full_name            text not null default '',
  email                text unique,
  role                 text not null default 'student'
                       check (role in ('student','professor','lab_assistant','doctor','roommate','warden','parent','counselor')),
  department_or_hostel text,
  privacy_settings     jsonb not null default public.default_privacy(),
  created_at           timestamptz not null default now()
);

-- Consent-based care circle: a student explicitly adds each person who may see their data.
create table public.care_links (
  id          uuid primary key default gen_random_uuid(),
  student_id  uuid not null references public.profiles(id) on delete cascade,
  member_id   uuid not null references public.profiles(id) on delete cascade,
  created_at  timestamptz not null default now(),
  unique (student_id, member_id),
  check (student_id <> member_id)
);

create table public.habit_logs (
  id                       uuid primary key default gen_random_uuid(),
  student_id               uuid not null references public.profiles(id) on delete cascade,
  log_date                 date not null default current_date,
  logged_at                timestamptz not null default now(),
  sleep_hours              numeric(4,1) check (sleep_hours between 0 and 24),
  screen_time_hours        numeric(4,1) not null default 0 check (screen_time_hours between 0 and 24),
  auto_tracked_screen_mins int not null default 0 check (auto_tracked_screen_mins between 0 and 1440),
  hydration_liters         numeric(3,1) check (hydration_liters between 0 and 10),
  skipped_meals            boolean not null default false,
  caffeine_cups            int not null default 0 check (caffeine_cups between 0 and 20),
  pain_level               int not null default 0 check (pain_level between 0 and 10),
  painkiller_count         int not null default 0 check (painkiller_count between 0 and 20),
  symptoms                 text[] not null default '{}',
  risk_score               int not null default 0 check (risk_score between 0 and 100),
  unique (student_id, log_date)
);

create table public.health_passes (
  id                       uuid primary key default gen_random_uuid(),
  student_id               uuid not null references public.profiles(id) on delete cascade,
  created_at               timestamptz not null default now(),
  risk_score               int not null default 0,
  pain_level               int not null default 0,
  verified_trigger_summary text,
  screen_proof_mins        int not null default 0,
  status                   text not null default 'pending' check (status in ('pending','approved','declined')),
  approved_by              uuid references public.profiles(id) on delete set null,
  approver_name            text,
  approved_at              timestamptz,
  expires_at               timestamptz,
  target_role              text not null check (target_role in ('professor','lab_assistant')),
  request_note             text,
  review_note              text,
  verification_code        text unique
);

create table public.live_alerts (
  id           uuid primary key default gen_random_uuid(),
  student_id   uuid not null unique references public.profiles(id) on delete cascade,
  status_type  text not null,
  message      text,
  is_active    boolean not null default true,
  updated_at   timestamptz not null default now(),
  ack_by       uuid references public.profiles(id) on delete set null,
  ack_name     text,
  ack_at       timestamptz
);

-- Private diary. Visible only to the student (and their doctor if they opt in).
create table public.diary_entries (
  id          uuid primary key default gen_random_uuid(),
  student_id  uuid not null references public.profiles(id) on delete cascade,
  log_date    date not null default current_date,
  note        text not null,
  created_at  timestamptz not null default now(),
  unique (student_id, log_date)
);

create index on public.habit_logs (student_id, log_date desc);
create index on public.health_passes (student_id, created_at desc);
create index on public.care_links (member_id);

-- ---------------------------------------------------------------------
-- 3. Helper functions
-- ---------------------------------------------------------------------
create or replace function public.my_role()
returns text language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid()
$$;

-- True if the caller is the student, or is in the student's care circle
-- AND the student's privacy_settings allow the caller's role to see `p_resource`.
create or replace function public.can_view(p_student uuid, p_resource text)
returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() = p_student or exists (
    select 1
    from public.care_links cl
    join public.profiles m on m.id = cl.member_id
    join public.profiles s on s.id = cl.student_id
    where cl.student_id = p_student
      and cl.member_id  = auth.uid()
      and coalesce((s.privacy_settings -> m.role ->> p_resource)::boolean, false)
  )
$$;

-- Weighted risk engine (mirrors src/lib/risk.js)
create or replace function public.base_risk(
  p_sleep numeric, p_screen numeric, p_auto int, p_skipped boolean, p_caffeine int, p_hydration numeric)
returns int language sql immutable as $$
  select (case when p_sleep is not null and p_sleep < 5 then 30 else 0 end)
       + (case when greatest(coalesce(p_screen,0), coalesce(p_auto,0) / 60.0) > 4 then 25 else 0 end)
       + (case when coalesce(p_skipped,false) then 20 else 0 end)
       + (case when coalesce(p_caffeine,0) > 3 or (p_hydration is not null and p_hydration < 1.5) then 15 else 0 end)
$$;

-- ---------------------------------------------------------------------
-- 4. Triggers
-- ---------------------------------------------------------------------
-- 4a. Auto-create profile on registration
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare r text := coalesce(new.raw_user_meta_data ->> 'role', 'student');
begin
  if r not in ('student','professor','lab_assistant','doctor','roommate','warden','parent','counselor') then
    r := 'student';
  end if;
  insert into public.profiles (id, full_name, email, role, department_or_hostel)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(new.email, '@', 1)),
    lower(new.email),
    r,
    new.raw_user_meta_data ->> 'department_or_hostel'
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Backfill profiles for accounts that already existed before this script ran
insert into public.profiles (id, full_name, email, role)
select u.id,
       coalesce(nullif(u.raw_user_meta_data ->> 'full_name', ''), split_part(u.email, '@', 1)),
       lower(u.email),
       case when u.raw_user_meta_data ->> 'role' in ('student','professor','lab_assistant','doctor','roommate','warden','parent','counselor')
            then u.raw_user_meta_data ->> 'role' else 'student' end
from auth.users u
on conflict (id) do nothing;

-- 4b. Users can edit their name/department/privacy, never their role or email
create or replace function public.protect_profile()
returns trigger language plpgsql as $$
begin
  if auth.uid() is not null then
    new.id := old.id; new.role := old.role; new.email := old.email; new.created_at := old.created_at;
  end if;
  return new;
end $$;
create trigger protect_profile before update on public.profiles
  for each row execute function public.protect_profile();

-- 4c. Server-side risk score (clients cannot fake it)
create or replace function public.compute_habit_risk()
returns trigger language plpgsql as $$
declare b int; streak int;
begin
  b := public.base_risk(new.sleep_hours, new.screen_time_hours, new.auto_tracked_screen_mins,
                        new.skipped_meals, new.caffeine_cups, new.hydration_liters);
  select count(*) into streak
  from public.habit_logs h
  where h.student_id = new.student_id
    and h.log_date in (new.log_date - 1, new.log_date - 2)
    and public.base_risk(h.sleep_hours, h.screen_time_hours, h.auto_tracked_screen_mins,
                         h.skipped_meals, h.caffeine_cups, h.hydration_liters) >= 50;
  if b >= 50 and streak = 2 then b := b + 10; end if;   -- 3-day high-risk streak
  new.risk_score := least(b, 100);
  new.logged_at := now();
  return new;
end $$;
create trigger compute_habit_risk before insert or update on public.habit_logs
  for each row execute function public.compute_habit_risk();

-- 4d. Health Pass: verified server-side from the student's own logs
create or replace function public.verify_health_pass()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  l public.habit_logs%rowtype;
  short_sleep int; skipped int;
  parts text[] := '{}';
begin
  if new.verification_code is null then
    new.verification_code := upper(substr(md5(gen_random_uuid()::text), 1, 8));
  end if;
  if auth.uid() is null then return new; end if;            -- admin / seed

  if new.student_id is distinct from auth.uid() then
    raise exception 'You can only request a Health Pass for yourself';
  end if;

  select * into l from public.habit_logs
  where student_id = new.student_id and log_date >= current_date - 1
  order by log_date desc limit 1;

  if not found or l.risk_score < 75 or l.pain_level < 6 then
    raise exception 'Health Pass is locked: your latest log needs risk >= 75%% and pain >= 6';
  end if;

  if exists (select 1 from public.health_passes
             where student_id = new.student_id and target_role = new.target_role
               and status <> 'declined' and created_at > now() - interval '24 hours') then
    raise exception 'You already have an active pass for this role in the last 24 hours';
  end if;

  select count(*) filter (where sleep_hours < 5), count(*) filter (where skipped_meals)
    into short_sleep, skipped
  from public.habit_logs
  where student_id = new.student_id and log_date between l.log_date - 2 and l.log_date;

  if short_sleep > 0 then
    parts := parts || format('%s day%s <5h sleep', short_sleep, case when short_sleep > 1 then 's' else '' end);
  end if;
  if l.auto_tracked_screen_mins > 0 then
    parts := parts || format('%sh verified screen exposure', round(l.auto_tracked_screen_mins / 60.0, 1));
  end if;
  if l.screen_time_hours > coalesce(l.auto_tracked_screen_mins, 0) / 60.0 then
    parts := parts || format('%sh total screen time (self-reported)', l.screen_time_hours);
  end if;
  if skipped > 0 then
    parts := parts || format('%s skipped-meal day%s', skipped, case when skipped > 1 then 's' else '' end);
  end if;
  parts := parts || format('pain %s/10', l.pain_level);

  new.risk_score := l.risk_score;
  new.pain_level := l.pain_level;
  new.screen_proof_mins := l.auto_tracked_screen_mins;
  new.verified_trigger_summary := array_to_string(parts, ' + ');
  new.status := 'pending';
  new.approved_by := null; new.approver_name := null; new.approved_at := null;
  new.expires_at := null; new.review_note := null;
  new.created_at := now();
  return new;
end $$;
create trigger verify_health_pass before insert on public.health_passes
  for each row execute function public.verify_health_pass();

-- 4e. Only the targeted role may review; verified fields are frozen
create or replace function public.guard_health_pass_update()
returns trigger language plpgsql security definer set search_path = public as $$
declare r text; n text;
begin
  if auth.uid() is null then return new; end if;
  select role, full_name into r, n from public.profiles where id = auth.uid();
  if r is distinct from old.target_role then
    raise exception 'Only the targeted role can review this pass';
  end if;
  if new.status not in ('approved','declined') then
    raise exception 'Status must be approved or declined';
  end if;
  new.student_id := old.student_id;  new.risk_score := old.risk_score;
  new.pain_level := old.pain_level;  new.verified_trigger_summary := old.verified_trigger_summary;
  new.screen_proof_mins := old.screen_proof_mins; new.target_role := old.target_role;
  new.verification_code := old.verification_code; new.created_at := old.created_at;
  new.request_note := old.request_note;
  new.approved_by := auth.uid(); new.approver_name := n; new.approved_at := now();
  new.expires_at := case when new.status = 'approved' then now() + interval '24 hours' else null end;
  return new;
end $$;
create trigger guard_health_pass_update before update on public.health_passes
  for each row execute function public.guard_health_pass_update();

-- ---------------------------------------------------------------------
-- 5. Row Level Security
-- ---------------------------------------------------------------------
alter table public.profiles      enable row level security;
alter table public.care_links    enable row level security;
alter table public.habit_logs    enable row level security;
alter table public.health_passes enable row level security;
alter table public.live_alerts   enable row level security;
alter table public.diary_entries enable row level security;

-- profiles: yourself + people in a shared care circle
create policy "profiles: read self and circle" on public.profiles for select to authenticated using (
  id = auth.uid()
  or exists (select 1 from public.care_links cl
             where (cl.student_id = profiles.id and cl.member_id = auth.uid())
                or (cl.member_id = profiles.id and cl.student_id = auth.uid()))
);
create policy "profiles: update self" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- care_links: both sides can see; student adds (via RPC); either side can remove
create policy "care_links: read own" on public.care_links for select to authenticated
  using (student_id = auth.uid() or member_id = auth.uid());
create policy "care_links: remove own" on public.care_links for delete to authenticated
  using (student_id = auth.uid() or member_id = auth.uid());

-- habit_logs: student writes; viewers need 'habit_logs' permission (doctors by default)
create policy "habit_logs: read permitted" on public.habit_logs for select to authenticated
  using (public.can_view(student_id, 'habit_logs'));
create policy "habit_logs: student insert" on public.habit_logs for insert to authenticated
  with check (student_id = auth.uid() and public.my_role() = 'student');
create policy "habit_logs: student update" on public.habit_logs for update to authenticated
  using (student_id = auth.uid()) with check (student_id = auth.uid());
create policy "habit_logs: student delete" on public.habit_logs for delete to authenticated
  using (student_id = auth.uid());

-- health_passes: professors see professor passes, lab assistants see lab passes
create policy "passes: read permitted" on public.health_passes for select to authenticated using (
  student_id = auth.uid()
  or (public.can_view(student_id, 'health_passes')
      and (public.my_role() = target_role or public.my_role() = 'doctor'))
);
create policy "passes: student request" on public.health_passes for insert to authenticated
  with check (student_id = auth.uid() and public.my_role() = 'student');
create policy "passes: reviewer update" on public.health_passes for update to authenticated
  using (public.can_view(student_id, 'health_passes') and public.my_role() = target_role and student_id <> auth.uid())
  with check (true);
create policy "passes: student withdraw pending" on public.health_passes for delete to authenticated
  using (student_id = auth.uid() and status = 'pending');

-- live_alerts
create policy "alerts: read permitted" on public.live_alerts for select to authenticated
  using (public.can_view(student_id, 'live_alerts'));
create policy "alerts: student insert" on public.live_alerts for insert to authenticated
  with check (student_id = auth.uid());
create policy "alerts: student update" on public.live_alerts for update to authenticated
  using (student_id = auth.uid()) with check (student_id = auth.uid());
create policy "alerts: student delete" on public.live_alerts for delete to authenticated
  using (student_id = auth.uid());

-- diary
create policy "diary: read permitted" on public.diary_entries for select to authenticated
  using (public.can_view(student_id, 'diary'));
create policy "diary: student write" on public.diary_entries for all to authenticated
  using (student_id = auth.uid()) with check (student_id = auth.uid());

-- ---------------------------------------------------------------------
-- 6. RPC functions (privacy-preserving views of data)
-- ---------------------------------------------------------------------
-- Add someone to your care circle by email
create or replace function public.add_care_member(p_email text)
returns json language plpgsql security definer set search_path = public as $$
declare m public.profiles%rowtype;
begin
  if public.my_role() is distinct from 'student' then
    raise exception 'Only students can build a care circle';
  end if;
  select * into m from public.profiles where email = lower(trim(p_email));
  if not found then
    raise exception 'No HeadStart account uses %. Ask them to register first.', p_email;
  end if;
  if m.id = auth.uid() then raise exception 'You cannot add yourself'; end if;
  if m.role = 'student' then
    raise exception 'That account is registered as a student. Friends should register as Roommate / Peer Buddy.';
  end if;
  insert into public.care_links (student_id, member_id) values (auth.uid(), m.id)
  on conflict do nothing;
  return json_build_object('id', m.id, 'full_name', m.full_name, 'role', m.role, 'email', m.email);
end $$;

-- Student: who is in my circle
create or replace function public.my_care_circle()
returns table (link_id uuid, member_id uuid, full_name text, email text, role text, added_at timestamptz)
language sql stable security definer set search_path = public as $$
  select cl.id, p.id, p.full_name, p.email, p.role, cl.created_at
  from public.care_links cl join public.profiles p on p.id = cl.member_id
  where cl.student_id = auth.uid()
  order by cl.created_at
$$;

-- Care-team member: which students I support + what they let me see
create or replace function public.my_students()
returns table (link_id uuid, student_id uuid, full_name text, department_or_hostel text, permissions jsonb)
language sql stable security definer set search_path = public as $$
  select cl.id, s.id, s.full_name, s.department_or_hostel,
         coalesce(s.privacy_settings -> public.my_role(), '{}'::jsonb)
  from public.care_links cl join public.profiles s on s.id = cl.student_id
  where cl.member_id = auth.uid()
  order by s.full_name
$$;

-- "I'm on it" acknowledgement for a live alert
create or replace function public.acknowledge_alert(p_alert uuid)
returns void language plpgsql security definer set search_path = public as $$
declare s uuid;
begin
  select student_id into s from public.live_alerts where id = p_alert;
  if s is null or s = auth.uid() or not public.can_view(s, 'live_alerts') then
    raise exception 'Not allowed';
  end if;
  update public.live_alerts
     set ack_by = auth.uid(),
         ack_name = (select full_name from public.profiles where id = auth.uid()),
         ack_at = now()
   where id = p_alert;
end $$;

-- Auto screen-time sync (adds minutes to today's verified total)
create or replace function public.add_screen_minutes(p_delta int, p_date date)
returns int language plpgsql set search_path = public as $$
declare total int;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if p_delta < 1 or p_delta > 30 then raise exception 'Invalid delta'; end if;
  if abs(p_date - current_date) > 1 then raise exception 'Invalid date'; end if;
  insert into public.habit_logs (student_id, log_date, auto_tracked_screen_mins)
  values (auth.uid(), p_date, p_delta)
  on conflict (student_id, log_date)
  do update set auto_tracked_screen_mins = least(1440, public.habit_logs.auto_tracked_screen_mins + excluded.auto_tracked_screen_mins)
  returning auto_tracked_screen_mins into total;
  return total;
end $$;

-- Look up any Health Pass by its verification code (staff only)
create or replace function public.verify_pass(p_code text)
returns table (student_name text, created_at timestamptz, risk_score int, pain_level int,
               summary text, status text, target_role text, expires_at timestamptz)
language sql stable security definer set search_path = public as $$
  select split_part(p.full_name, ' ', 1) || ' ' || left(split_part(p.full_name, ' ', 2), 1) || '.',
         hp.created_at, hp.risk_score, hp.pain_level, hp.verified_trigger_summary,
         hp.status, hp.target_role, hp.expires_at
  from public.health_passes hp join public.profiles p on p.id = hp.student_id
  where hp.verification_code = upper(trim(p_code))
    and public.my_role() in ('professor','lab_assistant','doctor','counselor')
$$;

-- Warden: meal & care flags only (no raw diaries)
create or replace function public.warden_care_alerts()
returns table (student_id uuid, full_name text, hostel text, skipped_streak int,
               latest_pain int, latest_date date, severe boolean,
               active_status text, status_message text, alert_id uuid, ack_name text, status_updated timestamptz)
language sql stable security definer set search_path = public as $$
  select s.id, s.full_name, s.department_or_hostel,
         coalesce(st.streak, 0)::int,
         lt.pain_level, lt.log_date,
         coalesce(lt.pain_level >= 7, false),
         case when la.is_active then la.status_type end,
         case when la.is_active then la.message end,
         case when la.is_active then la.id end,
         case when la.is_active then la.ack_name end,
         la.updated_at
  from public.care_links cl
  join public.profiles s on s.id = cl.student_id
  left join lateral (
    select h.pain_level, h.log_date from public.habit_logs h
    where h.student_id = s.id and h.log_date >= current_date - 1 and h.sleep_hours is not null
    order by h.log_date desc limit 1
  ) lt on true
  left join lateral (
    with recent as (
      select h.skipped_meals, row_number() over (order by h.log_date desc) rn
      from public.habit_logs h where h.student_id = s.id and h.log_date > current_date - 14 and h.sleep_hours is not null
    )
    select coalesce((select min(rn) from recent where not skipped_meals) - 1, (select count(*) from recent)) as streak
  ) st on true
  left join public.live_alerts la on la.student_id = s.id
  where cl.member_id = auth.uid()
    and public.my_role() = 'warden'
    and coalesce((s.privacy_settings -> 'warden' ->> 'meal_flags')::boolean, false)
  order by coalesce(lt.pain_level, 0) desc
$$;

-- Parent: weekly digest (this week vs last week), no hourly tracking
create or replace function public.parent_weekly_digest()
returns table (student_id uuid, full_name text, week text, days_logged int, avg_sleep numeric,
               avg_pain numeric, headache_days int, severe_days int, avg_hydration numeric,
               skipped_meal_days int, passes_approved int)
language sql stable security definer set search_path = public as $$
  select s.id, s.full_name, w.label,
         count(h.id)::int,
         round(avg(h.sleep_hours), 1),
         round(avg(h.pain_level), 1),
         (count(*) filter (where h.pain_level >= 4))::int,
         (count(*) filter (where h.pain_level >= 7))::int,
         round(avg(h.hydration_liters), 1),
         (count(*) filter (where h.skipped_meals))::int,
         (select count(*)::int from public.health_passes hp
           where hp.student_id = s.id and hp.status = 'approved'
             and hp.created_at::date between w.start_d and w.end_d)
  from public.care_links cl
  join public.profiles s on s.id = cl.student_id
  cross join (values ('this_week', current_date - 6, current_date),
                     ('last_week', current_date - 13, current_date - 7)) as w(label, start_d, end_d)
  left join public.habit_logs h
    on h.student_id = s.id and h.log_date between w.start_d and w.end_d and h.sleep_hours is not null
  where cl.member_id = auth.uid()
    and public.my_role() = 'parent'
    and coalesce((s.privacy_settings -> 'parent' ->> 'weekly_digest')::boolean, false)
  group by s.id, s.full_name, w.label, w.start_d, w.end_d
$$;

-- Counselor / HOD: anonymous aggregate heatmap (cells with < 3 students suppressed)
create or replace function public.campus_burnout_heatmap(p_days int default 14)
returns table (day date, cohort text, n int, avg_sleep numeric, sleep_deprived_pct int,
               avg_pain numeric, headache_pct int, avg_screen numeric)
language sql stable security definer set search_path = public as $$
  with base as (
    select h.*, coalesce(nullif(split_part(p.department_or_hostel, ' · ', 1), ''), 'Unassigned') as cohort
    from public.habit_logs h join public.profiles p on p.id = h.student_id
    where public.my_role() = 'counselor'
      and h.log_date > current_date - least(greatest(p_days, 7), 60)
      and h.sleep_hours is not null
      and coalesce((p.privacy_settings -> 'counselor' ->> 'anonymous_aggregate')::boolean, true)
  )
  select log_date, c, count(*)::int,
         round(avg(sleep_hours), 1),
         round(100.0 * count(*) filter (where sleep_hours < 6) / count(*))::int,
         round(avg(pain_level), 1),
         round(100.0 * count(*) filter (where pain_level >= 4) / count(*))::int,
         round(avg(greatest(screen_time_hours, auto_tracked_screen_mins / 60.0)), 1)
  from (select log_date, cohort as c, sleep_hours, pain_level, screen_time_hours, auto_tracked_screen_mins from base
        union all
        select log_date, 'All students', sleep_hours, pain_level, screen_time_hours, auto_tracked_screen_mins from base) u
  group by log_date, c
  having count(*) >= 3
  order by log_date, c
$$;

-- Migraine attack log (Attack Mode)
create table if not exists public.migraine_attacks (
  id          uuid primary key default gen_random_uuid(),
  student_id  uuid not null references public.profiles(id) on delete cascade,
  started_at  timestamptz not null default now(),
  ended_at    timestamptz,
  peak_pain   int not null default 5 check (peak_pain between 0 and 10),
  med_taken_at timestamptz,
  relief      text[] not null default '{}',
  helped      text,
  notes       text,
  check (ended_at is null or ended_at >= started_at)
);
create index if not exists migraine_attacks_student_idx on public.migraine_attacks (student_id, started_at desc);
alter table public.migraine_attacks enable row level security;
drop policy if exists "attacks: read permitted" on public.migraine_attacks;
drop policy if exists "attacks: student write" on public.migraine_attacks;
create policy "attacks: read permitted" on public.migraine_attacks for select to authenticated
  using (public.can_view(student_id, 'habit_logs'));
create policy "attacks: student write" on public.migraine_attacks for all to authenticated
  using (student_id = auth.uid()) with check (student_id = auth.uid() and public.my_role() = 'student');
grant select, insert, update, delete on public.migraine_attacks to authenticated;
revoke all on public.migraine_attacks from anon;

-- ---------------------------------------------------------------------
-- 7. Grants + Realtime
-- ---------------------------------------------------------------------
revoke all on all tables in schema public from anon;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant execute on all functions in schema public to authenticated;

do $$ begin
  begin alter publication supabase_realtime add table public.live_alerts;   exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.health_passes; exception when duplicate_object then null; end;
end $$;

-- =====================================================================
-- 8. DEMO SEED DATA  (all demo accounts use password:  HeadStart@2026)
-- =====================================================================
do $$
declare
  u record;
  pw text := extensions.crypt('HeadStart@2026', extensions.gen_salt('bf'));
begin
  for u in select * from (values
    ('a0000000-0000-4000-8000-000000000001'::uuid, 'aarav@headstart.demo',   'Aarav Sharma',      'student',       'CSE · Hostel A, Room 214'),
    ('a0000000-0000-4000-8000-000000000002'::uuid, 'diya@headstart.demo',    'Diya Patel',        'student',       'CSE · Hostel B, Room 108'),
    ('a0000000-0000-4000-8000-000000000003'::uuid, 'rohan@headstart.demo',   'Rohan Iyer',        'student',       'CSE · Hostel A, Room 220'),
    ('a0000000-0000-4000-8000-000000000004'::uuid, 'meera@headstart.demo',   'Meera Nair',        'student',       'ECE · Hostel B, Room 112'),
    ('a0000000-0000-4000-8000-000000000005'::uuid, 'kabir@headstart.demo',   'Kabir Singh',       'student',       'ECE · Hostel A, Room 216'),
    ('a0000000-0000-4000-8000-000000000006'::uuid, 'ananya@headstart.demo',  'Ananya Rao',        'student',       'ECE · Hostel B, Room 115'),
    ('b0000000-0000-4000-8000-000000000001'::uuid, 'professor@headstart.demo','Dr. Kavita Menon', 'professor',     'Dept. of Computer Science'),
    ('b0000000-0000-4000-8000-000000000002'::uuid, 'lab@headstart.demo',     'Suresh Kumar',      'lab_assistant', 'Systems Lab 3'),
    ('b0000000-0000-4000-8000-000000000003'::uuid, 'doctor@headstart.demo',  'Dr. Farah Khan',    'doctor',        'Campus Health Centre'),
    ('b0000000-0000-4000-8000-000000000004'::uuid, 'roommate@headstart.demo','Vikram Joshi',      'roommate',      'Hostel A, Room 214'),
    ('b0000000-0000-4000-8000-000000000005'::uuid, 'warden@headstart.demo',  'Prakash Reddy',     'warden',        'Hostel A & B'),
    ('b0000000-0000-4000-8000-000000000006'::uuid, 'parent@headstart.demo',  'Sunita Sharma',     'parent',        null),
    ('b0000000-0000-4000-8000-000000000007'::uuid, 'counselor@headstart.demo','Dr. Neha Gupta',   'counselor',     'Student Wellness Cell')
  ) as t(id, email, name, role, dept)
  loop
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                            raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                            confirmation_token, recovery_token, email_change_token_new, email_change)
    values ('00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.email, pw, now(),
            '{"provider":"email","providers":["email"]}'::jsonb,
            jsonb_build_object('full_name', u.name, 'role', u.role, 'department_or_hostel', u.dept),
            now() - interval '20 days', now(), '', '', '', '');
    insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), u.id, u.id::text,
            jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
            'email', now(), now(), now());
  end loop;
end $$;

-- Care circles (consent links)
insert into public.care_links (student_id, member_id)
select s::uuid, m::uuid from (values
  -- Aarav: full circle
  ('a0000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000001'),
  ('a0000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000002'),
  ('a0000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000003'),
  ('a0000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000004'),
  ('a0000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000005'),
  ('a0000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000006'),
  -- Diya, Rohan
  ('a0000000-0000-4000-8000-000000000002','b0000000-0000-4000-8000-000000000001'),
  ('a0000000-0000-4000-8000-000000000002','b0000000-0000-4000-8000-000000000002'),
  ('a0000000-0000-4000-8000-000000000002','b0000000-0000-4000-8000-000000000003'),
  ('a0000000-0000-4000-8000-000000000002','b0000000-0000-4000-8000-000000000005'),
  ('a0000000-0000-4000-8000-000000000003','b0000000-0000-4000-8000-000000000001'),
  ('a0000000-0000-4000-8000-000000000003','b0000000-0000-4000-8000-000000000002'),
  ('a0000000-0000-4000-8000-000000000003','b0000000-0000-4000-8000-000000000003'),
  ('a0000000-0000-4000-8000-000000000003','b0000000-0000-4000-8000-000000000004'),
  ('a0000000-0000-4000-8000-000000000003','b0000000-0000-4000-8000-000000000005'),
  -- Meera, Kabir, Ananya
  ('a0000000-0000-4000-8000-000000000004','b0000000-0000-4000-8000-000000000001'),
  ('a0000000-0000-4000-8000-000000000004','b0000000-0000-4000-8000-000000000002'),
  ('a0000000-0000-4000-8000-000000000004','b0000000-0000-4000-8000-000000000005'),
  ('a0000000-0000-4000-8000-000000000005','b0000000-0000-4000-8000-000000000002'),
  ('a0000000-0000-4000-8000-000000000005','b0000000-0000-4000-8000-000000000004'),
  ('a0000000-0000-4000-8000-000000000005','b0000000-0000-4000-8000-000000000005'),
  ('a0000000-0000-4000-8000-000000000006','b0000000-0000-4000-8000-000000000003'),
  ('a0000000-0000-4000-8000-000000000006','b0000000-0000-4000-8000-000000000005')
) as t(s, m);

-- 14 days of habit logs per student. Days 2–6 ago are an exam week (less sleep, more screens).
do $$
declare
  s record; d int; dt date; exam boolean;
  sl numeric; sc numeric; au int; hy numeric; sk boolean; caf int; pain int; pk int; sym text[];
begin
  perform setseed(0.42);
  for s in select id, row_number() over (order by email)::int as k
           from public.profiles where role = 'student' and email like '%@headstart.demo'
  loop
    for d in reverse 13..0 loop
      dt   := current_date - d;
      exam := d between 2 and 6;
      sl   := round(((case when exam then 4.6 else 7.0 end) + random() * 1.8 - (s.k % 3) * 0.35)::numeric, 1);
      sc   := round(((case when exam then 5.4 else 3.0 end) + random() * 2.0)::numeric, 1);
      au   := round(sc * 60 * (0.55 + random() * 0.3))::int;
      hy   := round((1.2 + random() * 1.6)::numeric, 1);
      sk   := random() < (case when exam then 0.55 else 0.15 end);
      caf  := floor(random() * (case when exam then 5 else 3 end))::int;
      pain := least(10, greatest(0, round(
                (case when sl < 5 then 3 else 0 end) + (case when sc > 4 then 2 else 0 end)
              + (case when sk then 2 else 0 end) + (case when hy < 1.5 then 1 else 0 end)
              + random() * 2.5 - 0.8)))::int;
      pk   := case when pain >= 6 then 1 + (random() > 0.4)::int when pain >= 4 then (random() > 0.5)::int else 0 end;
      sym  := case when pain >= 6 then array['light_sensitivity','nausea'] when pain >= 4 then array['light_sensitivity'] else '{}' end;

      -- Aarav (k = 1): a clear story for live demos — high risk today
      if s.k = 1 and d <= 2 then
        sl := 4.1 + d * 0.2; sc := 6.2; au := 335; sk := true; caf := 4; hy := 1.1;
        pain := case when d = 0 then 7 else 5 end; pk := case when d = 0 then 2 else 1 end;
        sym := array['light_sensitivity','nausea','neck_pain'];
      end if;

      insert into public.habit_logs (student_id, log_date, sleep_hours, screen_time_hours, auto_tracked_screen_mins,
                                     hydration_liters, skipped_meals, caffeine_cups, pain_level, painkiller_count, symptoms)
      values (s.id, dt, sl, sc, au, hy, sk, caf, pain, pk, sym);
    end loop;
  end loop;
end $$;

insert into public.diary_entries (student_id, log_date, note) values
  ('a0000000-0000-4000-8000-000000000001', current_date - 1, 'Pulled a late night for the DBMS project. Lab lights were really harsh.'),
  ('a0000000-0000-4000-8000-000000000001', current_date,     'Woke up with throbbing on the left side. Skipped breakfast again.');

-- Health passes (inserted as admin, so the summaries are pre-written)
insert into public.health_passes (student_id, created_at, risk_score, pain_level, verified_trigger_summary, screen_proof_mins,
                                  status, approved_by, approver_name, approved_at, expires_at, target_role, request_note, review_note)
values
  ('a0000000-0000-4000-8000-000000000001', now() - interval '35 minutes', 100, 7,
   '3 days <5h sleep + 5.6h verified screen exposure + 3 skipped-meal days + pain 7/10', 335,
   'pending', null, null, null, null, 'professor', 'Requesting 24h extension on the DBMS mini-project (due tomorrow 9 AM).', null),
  ('a0000000-0000-4000-8000-000000000002', now() - interval '1 day 3 hours', 85, 6,
   '2 days <5h sleep + 4.8h verified screen exposure + pain 6/10', 288,
   'approved', 'b0000000-0000-4000-8000-000000000001', 'Dr. Kavita Menon', now() - interval '1 day 2 hours', now() - interval '2 hours',
   'professor', 'Quiz 3 re-attempt if possible.', 'Take the quiz Friday at 2 PM in my cabin.'),
  ('a0000000-0000-4000-8000-000000000003', now() - interval '2 hours', 80, 6,
   '2 days <5h sleep + 4.3h verified screen exposure + 1 skipped-meal day + pain 6/10', 258,
   'pending', null, null, null, null, 'lab_assistant', 'Need a low-brightness workstation and 15 extra minutes.', null);

-- Live alerts
insert into public.live_alerts (student_id, status_type, message, is_active, updated_at, ack_by, ack_name, ack_at) values
  ('a0000000-0000-4000-8000-000000000001', 'Photophobia / Needs Quiet', 'Lying down in the room, please keep lights off.', true, now() - interval '12 minutes', null, null, null),
  ('a0000000-0000-4000-8000-000000000003', 'Needs Water', 'In Systems Lab 3, forgot my bottle.', true, now() - interval '25 minutes',
   'b0000000-0000-4000-8000-000000000004', 'Vikram Joshi', now() - interval '20 minutes'),
  ('a0000000-0000-4000-8000-000000000004', 'Severe Pain', 'Leaving the lab early.', true, now() - interval '5 minutes', null, null, null);

-- Demo attacks (Attack Mode history)
insert into public.migraine_attacks (student_id, started_at, ended_at, peak_pain, med_taken_at, relief, helped, notes) values
  ('a0000000-0000-4000-8000-000000000001', now() - interval '9 days 5 hours', now() - interval '9 days 1 hour', 6, now() - interval '9 days 4 hours', array['dark_room','water','medicine'], 'dark_room', 'Started in the lab after 3 hours on the monitor.'),
  ('a0000000-0000-4000-8000-000000000001', now() - interval '4 days 8 hours', now() - interval '4 days 2 hours', 8, now() - interval '4 days 7 hours', array['dark_room','medicine','cold_compress','rest'], 'medicine', 'Exam week, slept 4 hours.'),
  ('a0000000-0000-4000-8000-000000000001', now() - interval '1 day 6 hours', now() - interval '1 day 3 hours', 7, now() - interval '1 day 5 hours', array['dark_room','water','snack'], 'water', null),
  ('a0000000-0000-4000-8000-000000000002', now() - interval '5 days 4 hours', now() - interval '5 days 1 hour', 6, null, array['rest','water'], 'rest', null);

-- Done ✔
