\set ON_ERROR_STOP on
begin;
set local lock_timeout = '2s';
set local statement_timeout = '5s';
set local idle_in_transaction_session_timeout = '15s';
\if :{?rehearse}
\ir ../../migrations/20261219223000_lifestory_explicit_album_scope.sql
\endif

-- No real titles, names, links or media leave the database.
insert into lifestory.albums(title,principal) values('Scope test','lifestory_app')
  on conflict (principal) do nothing;
select id as root from lifestory.albums where principal='lifestory_app' \gset
insert into lifestory.albums(title,principal)
  values('Other household',gen_random_uuid()::text) returning id as other \gset
select set_config('test.root', :'root', true) is not null as root_ready,
       set_config('test.other', :'other', true) is not null as other_ready;

set local role lifestory_app;
do $empty$
begin
  if exists (select 1 from lifestory.actor()) or exists (select 1 from lifestory.albums)
    or exists (select 1 from lifestory.my_albums()) then
    raise exception 'A connection without an album scope must not resolve an actor';
  end if;
end $empty$;

savepoint before_owner;
set local lifestory.scope = 'owner';
do $owner$
declare
  root uuid := current_setting('test.root')::uuid;
  child uuid;
begin
  if (select space from lifestory.actor() where authority='owner') is distinct from root then
    raise exception 'An explicit owner must resolve the original album';
  end if;
  child := lifestory.new_album('Scope test','workplace','');
  perform set_config('lifestory.scope','owner:' || child,true);
  if child is null or (select id from lifestory.albums) is distinct from child then
    raise exception 'An explicit owner must be able to switch albums';
  end if;
end $owner$;
rollback to before_owner;

-- A local custom setting can become an empty string after rollback.
do $denied$
declare
  root uuid := current_setting('test.root')::uuid;
  invalid text;
begin
  if exists(select 1 from lifestory.actor()) then
    raise exception 'The owner scope survived rollback';
  end if;
  foreach invalid in array array['', 'owner:', 'owner:' || current_setting('test.other'),
                                'member:' || repeat('0',64), 'unrecognized'] loop
    perform set_config('lifestory.scope', invalid, true);
    if exists(select 1 from lifestory.actor()) or exists(select 1 from lifestory.albums)
       or exists(select 1 from lifestory.my_albums()) or exists(select 1 from lifestory.album_members())
       or lifestory.new_album('Denied','family','') is not null
       or lifestory.invite_member('Denied','viewer',repeat('0',64)) is not null then
      raise exception 'Missing or invalid scope allowed album access';
    end if;
    begin
      insert into lifestory.people(album_id,name) values(root,gen_random_uuid()::text);
      raise exception 'Missing or invalid scope allowed a write';
    exception when insufficient_privilege then null; end;
  end loop;
end $denied$;
rollback;
\echo 'Explicit owner, missing scope, rollback and unrelated household checks passed. Rolled back.'
