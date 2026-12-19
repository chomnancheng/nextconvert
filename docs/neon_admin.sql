-- NextConvert admin functions (in-app Admin page).
-- Run once in the Neon SQL Editor, after docs/neon_activation.sql. Safe to re-run.
--
-- Every function checks that the caller's profile has is_admin = true; anyone else gets an error.
-- Make yourself admin first (sign in to the app once so your profile exists):
--   update public.profiles set is_admin = true where email = 'you@example.com';

begin;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce((select is_admin from public.profiles where user_id = auth.user_id()), false);
$$;

-- Every Better Auth (Neon Auth) user — including ones who never opened the app — with their activation and devices.
create or replace function public.admin_list_users()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  return coalesce((
    select jsonb_agg(row_to_json(x) order by x.created_at desc nulls last)
    from (
      select
        coalesce(p.user_id, u.id::text)                       as user_id,
        coalesce(p.email, u.email)                            as email,
        to_jsonb(u) ->> 'name'                                as name,
        -- Better Auth (Neon Auth) user fields, read via jsonb so a missing column can't break the function.
        coalesce((to_jsonb(u) ->> 'emailVerified')::boolean, false) as email_verified,
        coalesce(p.activated, false)                          as activated,
        coalesce(p.is_admin, false)                           as is_admin,
        coalesce(p.max_devices, 2)                            as max_devices,
        coalesce(p.created_at, (to_jsonb(u) ->> 'createdAt')::timestamptz) as created_at,
        (p.user_id is not null)                               as has_profile,
        coalesce((
          select jsonb_agg(jsonb_build_object(
                   'device_id', d.device_id,
                   'device_name', d.device_name,
                   'registered_at', d.registered_at,
                   'last_seen', d.last_seen) order by d.last_seen desc)
          from public.devices d
          where d.user_id = coalesce(p.user_id, u.id::text)
        ), '[]'::jsonb)                                       as devices
      from neon_auth."user" u
      full join public.profiles p on p.user_id = u.id::text
    ) x
  ), '[]'::jsonb);
end;
$$;

-- Activate / block and set the device limit. NULL leaves a value unchanged.
-- Creates the profile when the user signed up but never opened the app.
create or replace function public.admin_update_user(
  p_user_id text,
  p_activated boolean default null,
  p_max_devices integer default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_max_devices is not null and (p_max_devices < 1 or p_max_devices > 1000) then
    raise exception 'max_devices must be between 1 and 1000';
  end if;
  if p_user_id = auth.user_id() and p_activated = false then
    raise exception 'You cannot block your own account';
  end if;

  insert into public.profiles (user_id, email)
  values (p_user_id, (select email from neon_auth."user" where id::text = p_user_id))
  on conflict (user_id) do nothing;

  update public.profiles
     set activated   = coalesce(p_activated, activated),
         max_devices = coalesce(p_max_devices, max_devices)
   where user_id = p_user_id;
end;
$$;

-- Remove one of a user's machines (frees a slot).
create or replace function public.admin_remove_device(p_user_id text, p_device_id text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  delete from public.devices where user_id = p_user_id and device_id = p_device_id;
end;
$$;

revoke all on function public.is_admin()                                  from public, anonymous;
revoke all on function public.admin_list_users()                          from public, anonymous;
revoke all on function public.admin_update_user(text, boolean, integer)   from public, anonymous;
revoke all on function public.admin_remove_device(text, text)             from public, anonymous;
grant execute on function public.is_admin()                                to authenticated;
grant execute on function public.admin_list_users()                        to authenticated;
grant execute on function public.admin_update_user(text, boolean, integer) to authenticated;
grant execute on function public.admin_remove_device(text, text)           to authenticated;

commit;

notify pgrst, 'reload schema';
