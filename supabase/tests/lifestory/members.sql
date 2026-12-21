\set ON_ERROR_STOP on
begin;
set local lock_timeout='2s';
set local statement_timeout='8s';
set local idle_in_transaction_session_timeout='15s';
-- For a database that has only the original album and waitlist, verify all
-- four pending migrations together in a single transaction before any push.
\if :{?rehearse_all}
\ir ../../migrations/20261217072920_lifestory_relationships.sql
\ir ../../migrations/20261217072921_lifestory_clips.sql
\set rehearse 1
\endif
\if :{?rehearse}
\ir ../../migrations/20261217072922_lifestory_memberships.sql
\ir ../../migrations/20261217072923_lifestory_chapters.sql
\endif
do $checks$
declare r text;
begin
  foreach r in array array['anon','authenticated','service_role'] loop
    if has_schema_privilege(r,'lifestory','usage')
       or exists(select 1 from pg_proc where pronamespace='lifestory'::regnamespace
            and has_function_privilege(r,oid,'execute')) then
      raise exception 'Unexpected access for %',r;
    end if;
  end loop;
  if has_table_privilege('lifestory_app','lifestory.memberships','select,insert,update,delete')
    or has_table_privilege('lifestory_app','lifestory.member_devices','select,insert,update,delete') then
    raise exception 'Direct membership access';
  end if;
end $checks$;
insert into lifestory.albums(title,principal) values ('synthetic','lifestory_app') on conflict (principal) do nothing;
set local role lifestory_app;
set local lifestory.scope = 'owner';
do $members$
declare
  original uuid; colleague uuid; guest uuid; editor uuid;
  a uuid; p uuid; ch uuid; q uuid; wrong uuid;
  token text := '9'||substr(replace(gen_random_uuid()::text||gen_random_uuid()::text,'-',''),2);
  editor_token text := reverse(token);
  prefix text := substr(token,2);
begin
  select id into strict original from lifestory.albums;
  select lifestory.new_album('Team','workplace','Thanks') into a;
  select lifestory.new_album('Other','family','') into wrong;
  if a is null or wrong is null then raise exception 'Album creation failed'; end if;
  perform set_config('lifestory.scope','owner:'||a,true);
  if (select id from lifestory.albums) is distinct from a then raise exception 'Owner scope'; end if;
  insert into lifestory.chapters(album_id,title,period) values(a,'First role','2000–03') returning id into ch;
  insert into lifestory.photos(album_id,title,chapter_id,format,digitized,sha256,mime,bytes,width,height)
    values(a,'work',ch,'scan','2020',token,'image/jpeg',20,1,1) returning id into p;
  insert into lifestory.questions(album_id,photo_id,prompt,invite_hash,expires_at)
    values(a,p,'When?',token,now()+interval '1 hour') returning id into q;
  select lifestory.invite_member('Organizer','organizer',editor_token) into editor;
  if not lifestory.open_device(editor_token,'a'||prefix,'b'||prefix)
     or lifestory.open_device(editor_token,'c'||prefix,'d'||prefix) then raise exception 'Invite replay'; end if;
  perform set_config('lifestory.scope','member:b'||prefix,true);
  if (select count(*) from lifestory.my_albums())<>1
     or (select id from lifestory.my_albums()) is distinct from a
     or lifestory.new_album('Denied','workplace','') is not null
     or lifestory.invite_member('Denied','organizer','d'||prefix) is not null
     or lifestory.remove_member(editor) then raise exception 'Organizer permissions'; end if;
  select lifestory.invite_member('Viewer','viewer','e'||prefix) into guest;
  select lifestory.invite_member('Contributor','contributor','f'||prefix) into colleague;
  if not lifestory.open_device('e'||prefix,'1'||prefix,'2'||prefix)
     or not lifestory.open_device('f'||prefix,'3'||prefix,'4'||prefix)
     or not lifestory.open_device('1'||prefix,null,'5'||prefix) then raise exception 'New devices'; end if;
  perform set_config('lifestory.scope','member:4'||prefix,true);
  insert into lifestory.stories(album_id,photo_id,narrator,body) values(a,p,'Someone','Thanks');
  update lifestory.photos set title='unauthorized' where id=p;
  if found then raise exception 'Contributor edit'; end if;
  if exists(select 1 from lifestory.questions) or exists(select 1 from lifestory.album_members())
     or lifestory.describe_album('test','') then raise exception 'Contributor administration'; end if;
  begin
    insert into lifestory.people(album_id,name) values(a,'not allowed');
    raise exception 'Contributor edited people';
  exception when insufficient_privilege then null; end;
  perform set_config('lifestory.scope','member:2'||prefix,true);
  if (select title from lifestory.photos) is distinct from 'work' or lifestory.remove_member(colleague) then raise exception 'Viewer rights'; end if;
  begin
    insert into lifestory.stories(album_id,photo_id,narrator,body) values (a,p,'Forbidden','x');
    raise exception 'Viewer wrote a story';
  exception when insufficient_privilege then null; end;
  perform set_config('lifestory.scope','member:b'||prefix,true);
  if not lifestory.remove_member(guest) or lifestory.open_device('1'||prefix,null,'9'||prefix)
     then raise exception 'Revocation'; end if;
  perform set_config('lifestory.scope','member:5'||prefix,true);
  if exists(select 1 from lifestory.albums) or exists(select 1 from lifestory.photos)
    or exists(select 1 from lifestory.my_albums()) then raise exception 'Session fallback'; end if;
  if (select id from lifestory.open_question(token)) is distinct from p
    or lifestory.reply_once(token,gen_random_uuid(),'Guest','Yesterday',null,null,null) is distinct from a
    or lifestory.reply_once(token,gen_random_uuid(),'Guest','Again',null,null,null) is not null then
    raise exception 'Question claim'; end if;
  perform set_config('lifestory.scope','owner:'||original,true);
  if exists(select 1 from lifestory.photos where id=p) or lifestory.remove_member(editor) then
    raise exception 'Owner action crossed album'; end if;
  begin
    insert into lifestory.photos(album_id,title,chapter_id,sha256,mime,bytes,width,height)
      values(original,'leak',ch,token,'image/jpeg',20,1,1);
    raise exception 'Cross-album role';
  exception when foreign_key_violation then null; end;
end $members$;
reset role;
rollback;
\echo Membership, role and album access checks passed. Test transaction rolled back.
