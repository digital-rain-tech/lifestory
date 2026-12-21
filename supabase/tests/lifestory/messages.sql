\set ON_ERROR_STOP on
begin;
set local lock_timeout='2s';
set local statement_timeout='10s';
set local idle_in_transaction_session_timeout='15s';
\if :{?rehearse}
\ir ../../migrations/20261219090000_lifestory_messages_and_question_details.sql
\endif
do $fixtures$
declare
  r text; a uuid; root uuid; i int; m uuid;
  suffix text := substr(replace(gen_random_uuid()::text||gen_random_uuid()::text,'-',''),2);
begin
  foreach r in array array['anon','authenticated','service_role'] loop
    if has_function_privilege(r,'lifestory.question_details(text)','execute') then
      raise exception 'Unexpected access for %',r;
    end if;
  end loop;
  insert into lifestory.albums(title,principal) values('Test root','lifestory_app')
    on conflict (principal) do nothing;
  select id into strict root from lifestory.albums where principal='lifestory_app';
  insert into lifestory.albums(title,kind,owner_album) values('For Chris','workplace',root) returning id into a;
  -- Synthetic devices only: 1 contributor, 2 viewer.
  for i in 1..2 loop
    insert into lifestory.memberships(album_id,label,authority,login_hash,joined_at)
      values(a,'Sam',case i when 1 then 'contributor' else 'viewer' end,i::text||suffix,now())
      returning id into m;
    insert into lifestory.member_devices(device_hash,member_id,expires_at)
      values(i::text||suffix,m,now()+interval '1 hour');
  end loop;
  perform set_config('lifestory.fixture',suffix,true);
end $fixtures$;
set local role lifestory_app;
do $checks$
declare
  k text := current_setting('lifestory.fixture');
  a uuid; sam uuid; note uuid; other uuid; photo uuid; link text := 'a'||k; late text := 'b'||k;
  info record;
begin
  -- A workplace contributor can leave a message without a photo, signed as themself.
  perform set_config('lifestory.scope','member:1'||k,true);
  select space,member into strict a,sam from lifestory.actor();
  insert into lifestory.stories(album_id,photo_id,narrator,body)
    values(a,null,'Sam','Thanks for everything') returning id into note;
  if not exists(select 1 from lifestory.stories where id=note and created_by=sam)
    then raise exception 'Message author'; end if;
  update lifestory.stories set body='Thanks again' where id=note;
  if not found then raise exception 'Own message edit'; end if;

  -- A viewer still cannot add anything.
  perform set_config('lifestory.scope','member:2'||k,true);
  begin
    insert into lifestory.stories(album_id,photo_id,narrator,body) values(a,null,'Sam','No');
    raise exception 'Viewer message';
  exception when insufficient_privilege then null;
  end;

  -- Family albums keep every story on a photo.
  perform set_config('lifestory.scope','owner',true);
  select lifestory.new_album('Family','family','') into other;
  perform set_config('lifestory.scope','owner:'||other,true);
  begin
    insert into lifestory.stories(album_id,photo_id,narrator,body) values(other,null,'Mum','No');
    raise exception 'Family message without a photo';
  exception when insufficient_privilege then null;
  end;

  -- A live question link names its album, the kind and the expiry. Nothing else.
  insert into lifestory.photos(album_id,title,sha256,mime,bytes,width,height)
    values(other,'Kitchen','1'||k,'image/jpeg',10,1,1) returning id into photo;
  insert into lifestory.questions(album_id,photo_id,prompt,invite_hash,expires_at)
    values(other,photo,'Who?',link,now()+interval '7 days');
  insert into lifestory.questions(album_id,photo_id,prompt,invite_hash,expires_at)
    values(other,photo,'When?',late,now()+interval '1 second');
  select * into strict info from lifestory.question_details(link);
  if info.album <> 'Family' or info.kind <> 'family'
     or info.expires_at < now()+interval '6 days' then raise exception 'Question details'; end if;
  if exists(select 1 from lifestory.question_details('c'||k))
    then raise exception 'Unknown link'; end if;
end $checks$;
reset role;
-- An expired link shows nothing.
update lifestory.questions set expires_at=now()-interval '1 second'
  where invite_hash='b'||current_setting('lifestory.fixture');
set local role lifestory_app;
do $expired$
begin
  if exists(select 1 from lifestory.question_details('b'||current_setting('lifestory.fixture')))
    then raise exception 'Expired link'; end if;
end $expired$;
reset role;
rollback;
\echo Message and question link checks passed. Test transaction rolled back.
