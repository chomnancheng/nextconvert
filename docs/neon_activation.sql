-- NextConvert: account activation + per-machine device limit (Neon Auth + Data API).
-- Apply once against the Neon database (SQL Editor or psql). Safe to re-run.
--
-- Activate an account (admin, run in Neon SQL Editor):
--   update public.profiles set activated = true where email = 'user@example.com';
-- Change an account's machine limit:
--   update public.profiles set max_devices = 3 where email = 'user@example.com';
-- Make someone an admin:
--   update public.profiles set is_admin = true where email = 'you@example.com';

begin;

create table if not exists public.profiles (
  user_id     text primary key,
  email       text,
  activated   boolean not null default false,
  is_admin    boolean not null default false,
  max_devices integer not null default 2 check (max_devices >= 1),
  created_at  timestamptz not null default now()
);

create table if not exists public.devices (
  id            uuid primary key default gen_random_uuid(),
  user_id       text not null references public.profiles(user_id) on delete cascade,
  device_id     text not null,
  device_name   text not null,
  registered_at timestamptz not null default now(),
  last_seen     timestamptz not null default now(),
  unique (user_id, device_id)
);

alter table public.profiles enable row level security;
alter table public.devices  enable row level security;

-- Clients can only READ their own rows; every write goes through the functions below.
drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own on public.profiles
  for select to authenticated using (user_id = auth.user_id());

drop policy if exists devices_select_own on public.devices;
create policy devices_select_own on public.devices
  for select to authenticated using (user_id = auth.user_id());

revoke all on public.profiles, public.devices from public, anonymous, authenticated;
grant select on public.profiles, public.devices to authenticated;

-- Register / verify this machine. Returns {allowed, reason?, is_admin}.
create or replace function public.check_device(p_device_id text, p_device_name text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  uid  text := auth.user_id();
  prof public.profiles%rowtype;
  n    integer;
begin
  if uid is null then
    return jsonb_build_object('allowed', false, 'reason', 'unauthenticated');
  end if;
  if p_device_id is null or length(trim(p_device_id)) = 0 then
    return jsonb_build_object('allowed', false, 'reason', 'invalid_device');
  end if;

  insert into public.profiles (user_id, email)
  values (uid, (select email from neon_auth."user" where id::text = uid))
  on conflict (user_id) do nothing;

  select * into prof from public.profiles where user_id = uid;

  if not prof.activated then
    return jsonb_build_object('allowed', false, 'reason', 'not_activated');
  end if;

  if exists (select 1 from public.devices where user_id = uid and device_id = p_device_id) then
    update public.devices
       set last_seen = now(), device_name = left(coalesce(p_device_name, device_name), 120)
     where user_id = uid and device_id = p_device_id;
    return jsonb_build_object('allowed', true, 'is_admin', prof.is_admin);
  end if;

  select count(*) into n from public.devices where user_id = uid;
  if n >= prof.max_devices then
    return jsonb_build_object('allowed', false, 'reason', 'device_limit_reached');
  end if;

  insert into public.devices (user_id, device_id, device_name)
  values (uid, p_device_id, left(coalesce(nullif(trim(p_device_name), ''), 'Unknown device'), 120));
  return jsonb_build_object('allowed', true, 'is_admin', prof.is_admin);
end;
$$;

-- Remove one of the caller's own machines (frees a slot).
create or replace function public.remove_device(p_device_id text)
returns void
language sql
security definer
set search_path = public, pg_temp
as $$
  delete from public.devices where user_id = auth.user_id() and device_id = p_device_id;
$$;

revoke all on function public.check_device(text, text) from public, anonymous;
revoke all on function public.remove_device(text)      from public, anonymous;
grant execute on function public.check_device(text, text) to authenticated;
grant execute on function public.remove_device(text)      to authenticated;

commit;

-- Ask the Data API (PostgREST) to pick up the new schema.
notify pgrst, 'reload schema';
