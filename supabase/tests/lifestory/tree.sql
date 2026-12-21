\set ON_ERROR_STOP on
begin;
set local lock_timeout='2s';
set local statement_timeout='5s';
set local idle_in_transaction_session_timeout='10s';
\if :{?rehearse}
\ir ../../migrations/20261217072920_lifestory_relationships.sql
\ir ../../migrations/20261217072921_lifestory_clips.sql
\endif
\ir check.sql

-- check.sql provisioned two test families inside this transaction.
do $setup$
declare
  a uuid := current_setting('test.foreign_album')::uuid;
  first_person uuid := gen_random_uuid();
  second_person uuid := gen_random_uuid();
  clip uuid := gen_random_uuid();
begin
  if (select count(*) from pg_tables where schemaname='lifestory' and rowsecurity
      and tablename in ('relationships','clips','clip_tags')) <> 3
    or has_table_privilege('lifestory_app','lifestory.relationships','update')
    or has_table_privilege('lifestory_app','lifestory.clips','delete')
    or has_column_privilege('lifestory_app','lifestory.clips','sha256','update')
    or has_table_privilege('lifestory_app','lifestory.clip_tags','update') then
    raise exception 'Unexpected family tree grants';
  end if;
  insert into lifestory.people(album_id,id,name) values (a,first_person,'other1'), (a,second_person,'other2');
  insert into lifestory.relationships(album_id,from_id,to_id,kind) values (a,first_person,second_person,'sibling');
  insert into lifestory.clips(album_id,id,title,mime,sha256,bytes) values (a,clip,'other','video/mp4',repeat('a',64),100);
  insert into lifestory.clip_tags(album_id,clip_id,person_id) values (a,clip,first_person);
  perform set_config('test.foreign_member', first_person::text, true);
end
$setup$;

set local role lifestory_app;
set local lifestory.scope = 'owner';
do $test$
declare
  a uuid;
  other uuid := current_setting('test.foreign_album')::uuid;
  outsider uuid := current_setting('test.foreign_member')::uuid;
  p uuid := gen_random_uuid();
  c uuid := gen_random_uuid();
  g uuid := gen_random_uuid();
  s uuid := gen_random_uuid();
  clip uuid := gen_random_uuid();
begin
  select id into strict a from lifestory.albums;
  if exists (select 1 from lifestory.relationships where album_id=other)
     or exists (select 1 from lifestory.clips where album_id=other)
     or exists (select 1 from lifestory.clip_tags where album_id=other) then
    raise exception 'Cross-family read';
  end if;
  insert into lifestory.people(album_id,id,name) values
    (a,p,p::text),(a,c,c::text),(a,g,g::text),(a,s,s::text);
  insert into lifestory.relationships(album_id,from_id,to_id,kind)
    values(a,p,c,'parent'), (a,c,g,'parent'), (a,p,s,'partner'), (a,s,c,'parent');
  begin
    insert into lifestory.relationships(album_id,from_id,to_id,kind) values(a,g,p,'parent');
    raise exception 'Circular parentage accepted';
  exception when check_violation then null; end;
  begin
    insert into lifestory.relationships(album_id,from_id,to_id,kind) values(a,s,p,'partner');
    raise exception 'Duplicate reversed relationship accepted';
  exception when unique_violation then null; end;
  begin
    insert into lifestory.relationships(album_id,from_id,to_id,kind) values(a,p,p,'sibling');
    raise exception 'Self-link accepted';
  exception when check_violation then null; end;
  begin
    insert into lifestory.relationships(album_id,from_id,to_id,kind) values(a,p,outsider,'sibling');
    raise exception 'Foreign endpoint accepted';
  exception when foreign_key_violation then null; end;
  begin
    insert into lifestory.relationships(album_id,from_id,to_id,kind) values(other,p,g,'sibling');
    raise exception 'Foreign write accepted';
  exception when insufficient_privilege then null; end;
  insert into lifestory.clips(album_id,id,title,mime,sha256,bytes)
    values (a,clip,'sample','video/webm',repeat(replace(clip::text,'-',''),2),42);
  insert into lifestory.clip_tags(album_id,clip_id,person_id) values (a,clip,p),(a,clip,c);
  begin
    insert into lifestory.clip_tags(album_id,clip_id,person_id) values(a,clip,outsider);
    raise exception 'Clip tagged to unrelated family';
  exception when foreign_key_violation then null; end;
  delete from lifestory.relationships where from_id=p and to_id=c;
  if (select count(*) from lifestory.clip_tags where clip_id=clip) <> 2
    or (select count(*) from lifestory.people where id in (p,c)) <> 2 then
    raise exception 'Removing a relationship affected its people or clips';
  end if;
end
$test$;
reset role;
rollback;
\echo Tree and clip checks passed. Test transaction rolled back.
