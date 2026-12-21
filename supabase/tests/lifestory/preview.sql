\set ON_ERROR_STOP on
begin;
set local lock_timeout='2s';
set local statement_timeout='5s';
set local idle_in_transaction_session_timeout='10s';
\if :{?rehearse}
\ir ../../migrations/20261217084000_lifestory_preview.sql
\endif
do $$
declare r text;
begin
  if not (select relrowsecurity from pg_class where oid='lifestory.preview_links'::regclass)
    then raise exception 'Missing RLS'; end if;
  foreach r in array array['anon','authenticated','service_role','lifestory_app'] loop
    if has_table_privilege(r,'lifestory.preview_links','select,insert,delete,update,truncate') then
      raise exception 'Direct preview access for %',r;
    end if;
    if r <> 'lifestory_app' and (
      has_function_privilege(r,'lifestory.request_preview(text,text,text,text)','execute') or
      has_function_privilege(r,'lifestory.consume_preview(text)','execute')
    ) then raise exception 'Preview RPC access for %',r; end if;
  end loop;
  insert into lifestory.preview_links(token_hash, recipient_hash, destination, expires_at)
    values (repeat('f',64),repeat('e',64),'demo',now() - interval '1 second');
end;
$$;
set local role lifestory_app;
do $$
declare
  v text := repeat('a',64);
  r text := repeat('b',64);
  t text := repeat('c',64);
  t2 text := repeat('d',64);
begin
  if lifestory.consume_preview(repeat('f',64)) is not null then raise exception 'Expired token'; end if;
  if lifestory.request_preview(t,v,r,'/album') or lifestory.request_preview('bad',v,r,'demo')
    then raise exception 'Invalid input'; end if;
  if not lifestory.request_preview(t,v,r,'faces') then raise exception 'No reservation'; end if;
  if lifestory.request_preview(t2,v,r,'keeper') then raise exception 'Resend interval'; end if;
  if lifestory.consume_preview(t2) is not null then raise exception 'Unissued token'; end if;
  if lifestory.consume_preview(t) is distinct from 'faces' then raise exception 'Wrong destination'; end if;
  if lifestory.consume_preview(t) is not null then raise exception 'Replay'; end if;
  for i in 1..2 loop
    if not lifestory.request_preview(t2,v,r,'tree') then raise exception 'No new request'; end if;
    perform lifestory.consume_preview(t2);
  end loop;
  if lifestory.request_preview(t2,repeat('0',64),r,'demo') then raise exception 'Recipient limit'; end if;
  if not lifestory.request_preview(t2,v,repeat('1',64),'keeper') then raise exception 'Fifth request'; end if;
  if lifestory.request_preview(t,v,repeat('2',64),'demo') then raise exception 'Visitor limit'; end if;
end;
$$;
reset role;
-- This synthetic cap only exists until rollback.
update lifestory.signup_limits set attempts=80
  where window_start=date_trunc('hour',now(),'UTC') and fingerprint='total';
set local role lifestory_app;
do $$
begin
  if lifestory.request_preview(repeat('3',64),repeat('4',64),repeat('5',64),'demo')
    then raise exception 'Sender budget'; end if;
end;
$$;
rollback;
\echo Preview expiry, grants, one-time use, destinations and limits passed. Rolled back.
