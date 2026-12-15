-- 0547 (lane lastbus2): the edge function `lastbus` reads the Trafiklab key from Supabase Vault when the secret TRAFIKLAB_KEY is not set.
-- COORDINATOR-RUN, staging first. Client: none. Server: supabase/functions/lastbus/index.ts (RPC lastbus_key, service-role client).
-- The key is in Vault under the name 'trafiklab_key' (stored by the coordinator, never in a file). This file holds no key.
-- What it adds: public.lastbus_key() returns text. Only the service role can run it. Other roles get an error and no data.
-- Additive and idempotent (create or replace). Safe to run two times.
create or replace function public.lastbus_key()
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- current_user is always the owner inside security definer, so check the JWT role and the login role (helper review 15 Dec).
  if coalesce(auth.role(), '') <> 'service_role' and session_user not in ('postgres', 'supabase_admin') then
    raise exception 'lastbus_key: service role only' using errcode = '42501';
  end if;
  return (select decrypted_secret from vault.decrypted_secrets where name = 'trafiklab_key' limit 1);
end;
$$;

revoke execute on function public.lastbus_key() from public, anon, authenticated;
grant execute on function public.lastbus_key() to service_role;

select public.olnu_strip_cr();
