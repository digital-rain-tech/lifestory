\set ON_ERROR_STOP on
begin;
set local lock_timeout='2s';
set local statement_timeout='5s';
set local idle_in_transaction_session_timeout='10s';
\if :{?rehearse}
\ir ../../migrations/20261217041415_lifestory_waitlist.sql
\endif
do $$
declare r text;
begin
 foreach r in array array['anon','authenticated','service_role','lifestory_app'] loop
   if has_table_privilege(r,'lifestory.waitlist','select,insert,delete,update') or
      has_table_privilege(r,'lifestory.signup_limits','select,insert,delete,update') then raise exception 'Direct access for %',r; end if;
   if r <> 'lifestory_app' and has_function_privilege(r,'lifestory.request_signup(text,text,text,text)','execute') then
      raise exception 'Signup access for %',r;
   end if;
 end loop;
end;
$$;
set local role lifestory_app;
do $$
declare
  v text := repeat('b',64);
  a text := repeat('1',64);
  b text := repeat('2',64);
  addr text := 'test-'||gen_random_uuid()::text||'@example.invalid';
begin
  if not lifestory.request_signup(addr,a,b,v) then raise exception 'Valid signup rejected'; end if;
  if lifestory.request_signup(upper(addr),a,b,v) then raise exception 'Duplicate accepted'; end if;
  if lifestory.confirm_signup(b) then raise exception 'Wrong token accepted'; end if;
  if not lifestory.confirm_signup(a) then raise exception 'Confirmation failed'; end if;
  if lifestory.confirm_signup(a) then raise exception 'Token used twice'; end if;
  perform lifestory.failed_signup(a);
  if lifestory.request_signup(addr,a,b,v) then raise exception 'Confirmed address re-requested'; end if;
  perform lifestory.cancel_signup(b);
  if not lifestory.request_signup(addr,a,b,v) then raise exception 'Opt-in after cancellation rejected'; end if;
  perform lifestory.failed_signup(a);
  if not lifestory.request_signup(addr,a,b,v) then raise exception 'Failed request not retriable'; end if;
  perform lifestory.cancel_signup(b);
  if lifestory.request_signup(addr,a,b,v) then raise exception 'Visitor rate limit bypassed'; end if;
end;
$$;
rollback;
\echo Waitlist consent, rate limits and grants passed. Test transaction rolled back.
