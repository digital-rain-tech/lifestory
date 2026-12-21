-- Run in a transaction as postgres. No real photo or story is read.
do $checks$
declare
  r text;
begin
  foreach r in array array['anon','authenticated','service_role']
  loop
    if has_schema_privilege(r, 'lifestory','usage')
       or exists (select 1 from pg_class where relnamespace = 'lifestory'::regnamespace and relkind='r'
         and has_table_privilege(r,oid,'select,insert,update,delete')) then
      raise exception 'Unexpected grant to %',r;
    end if;
  end loop;
  if (select count(*) from pg_tables where schemaname = 'lifestory' and rowsecurity
      and tablename in ('albums','photos','people','markers','questions','stories')) <> 6
     or exists(select 1 from pg_tables where schemaname='lifestory' and not rowsecurity)
     or exists(select 1 from pg_roles where rolname='lifestory_app'
       and (rolbypassrls or rolcreaterole or rolsuper or rolcreatedb or rolreplication))
     or has_schema_privilege('lifestory_app','lifestory','create')
     or has_table_privilege('lifestory_app','lifestory.albums','insert,update,delete')
     or has_table_privilege('lifestory_app','lifestory.photos','delete')
     or has_column_privilege('lifestory_app','lifestory.photos','sha256','update') then
    raise exception 'Unexpected privileges or missing row security';
  end if;
end
$checks$;

insert into lifestory.albums(title, principal) values ('test', 'lifestory_app')
  on conflict (principal) do nothing;
insert into lifestory.albums(title, principal) values ('foreign test', 'unrelated_test_family');
insert into lifestory.people (album_id, name)
  select id, 'outside test' from lifestory.albums where principal = 'unrelated_test_family';
select id as other from lifestory.albums where principal='unrelated_test_family' \gset
select set_config('test.foreign_album', :'other', true) is not null as test_ready;
set local role lifestory_app;
set local lifestory.scope = 'owner';
do $workflow$
declare
  a uuid;
  p uuid;
  m uuid;
  q uuid;
  member uuid;
  foreign_album uuid := current_setting('test.foreign_album')::uuid;
begin
  select id into strict a from lifestory.albums;
  if exists(select 1 from lifestory.people where album_id=foreign_album) then
    raise exception 'Cross-family read';
  end if;
  begin
    insert into lifestory.people(album_id,name) values (foreign_album,'test');
    raise exception 'Cross-family write';
  exception when insufficient_privilege then null; end;
  insert into lifestory.photos(album_id,title,sha256,mime,bytes,width,height)
    values (a,'test',replace(gen_random_uuid()::text,'-','')||repeat('a',32),'image/jpeg',100,1,1) returning id into p;
  insert into lifestory.people(album_id,name) values (a,gen_random_uuid()::text) returning id into member;
  insert into lifestory.markers(album_id,photo_id,x,y) values(a,p,.3,.6) returning id into m;
  update lifestory.markers set person_id=member where album_id=a and photo_id=p and id=m;
  insert into lifestory.questions(album_id,photo_id,marker_id,prompt) values(a,p,m,'How?') returning id into q;
  insert into lifestory.stories(album_id,photo_id,marker_id,question_id,narrator,body)
    values(a,p,m,q,'tester','story');
  if not exists(select 1 from lifestory.stories where photo_id=p and question_id=q) then
    raise exception 'Family write missing';
  end if;
end
$workflow$;
reset role;
