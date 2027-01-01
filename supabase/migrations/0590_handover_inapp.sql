-- 0590 (lane r-join, I-167 R-11): the move ticket for "Öppna i Safari" (Messenger / Instagram -> the browser, same account).
-- handover_put + handover_take, same signatures and grants as 0175 (the newest definition; md5 of the 0175 bodies is checked by
-- supabase/tests/handover-inapp-0590.test.sql through the same behaviour for every other source).
--   src = 'inapp': 10 minutes and ONE take. All other sources (home screen, address move): 30 minutes, max 3 takes in 2 minutes, as before.
-- Without this file the client still works (the payload itself says 10 minutes); the server then keeps the ticket 30 minutes.
-- Additive, idempotent. Run order: any time after 0175.

create or replace function public.handover_put(p_id text, p_box text, p_src text default null)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  v_uid uuid := public.olnu_uid();
  v_exp timestamptz := now() + case when p_src = 'inapp' then interval '10 minutes' else interval '30 minutes' end;
begin
  if p_id is null or p_id !~ '^[A-Za-z0-9_-]{20,64}$' then raise exception 'bad_ticket'; end if;
  if p_box is null or char_length(p_box) < 24 or char_length(p_box) > 8000 or p_box !~ '^[A-Za-z0-9_-]+$' then
    raise exception 'bad_box';
  end if;
  if (select count(*) from public.handover_tickets t
       where t.user_id = v_uid and t.created_at > now() - interval '1 hour') >= 20 then
    raise exception 'rate_limited';
  end if;
  insert into public.handover_tickets (id_hash, user_id, box, src, expires_at)
  values (public.olnu_ho_hash(p_id), v_uid, p_box, left(coalesce(p_src, ''), 16), v_exp);
  return jsonb_build_object('ok', true, 'expires_at', v_exp);
exception when unique_violation then
  raise exception 'bad_ticket';
end;
$$;

create or replace function public.handover_take(p_id text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  r public.handover_tickets%rowtype;
begin
  if p_id is null or p_id !~ '^[A-Za-z0-9_-]{20,64}$' then raise exception 'handover_gone'; end if;
  select * into r from public.handover_tickets where id_hash = public.olnu_ho_hash(p_id) for update;
  if not found or r.done_at is not null or r.box = '' or r.expires_at < now() then raise exception 'handover_gone'; end if;
  if r.src = 'moved' then raise exception 'handover_gone'; end if;   -- a mark "the account is over there", never a ticket
  if r.taken_at is not null and (r.src = 'inapp' or now() - r.taken_at > interval '2 minutes' or r.takes >= 3) then
    raise exception 'handover_gone';
  end if;
  update public.handover_tickets
     set taken_at = coalesce(taken_at, now()), takes = takes + 1,
         box = case when r.src = 'inapp' then '' else box end
   where id_hash = r.id_hash;
  return jsonb_build_object('box', r.box, 'u', r.user_id);
end;
$$;

revoke all on function public.handover_put(text, text, text) from public, anon;
revoke all on function public.handover_take(text) from public;
grant execute on function public.handover_put(text, text, text) to authenticated;
grant execute on function public.handover_take(text) to anon, authenticated;

select public.olnu_strip_cr();
