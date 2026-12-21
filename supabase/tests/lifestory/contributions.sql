\set ON_ERROR_STOP on
begin;
set local lock_timeout='2s';
set local statement_timeout='10s';
set local idle_in_transaction_session_timeout='15s';
\if :{?rehearse}
\ir ../../migrations/20261218003449_lifestory_workplace_contributions.sql
\endif
do $fixtures$
declare
  r text; a uuid; root uuid; i int; m uuid;
  suffix text := substr(replace(gen_random_uuid()::text||gen_random_uuid()::text,'-',''),2);
begin
  foreach r in array array['anon','authenticated','service_role'] loop
    if has_schema_privilege(r,'lifestory','usage')
       or has_table_privilege(r,'lifestory.removed_media','select,insert,delete,update')
       or exists(select 1 from pg_proc where pronamespace='lifestory'::regnamespace
              and has_function_privilege(r,oid,'execute')) then
      raise exception 'Unexpected access for %',r;
    end if;
  end loop;
  foreach r in array array['photos','clips','stories'] loop
    if has_table_privilege('lifestory_app','lifestory.'||r,'delete')
       or has_column_privilege('lifestory_app','lifestory.'||r,'created_by','update') then
      raise exception 'Direct deletion or attribution change on %',r;
    end if;
  end loop;
  if has_table_privilege('lifestory_app','lifestory.removed_media','insert,update') then
    raise exception 'Direct queue insertion';
  end if;
  insert into lifestory.albums(title,principal) values('Test root','lifestory_app')
    on conflict (principal) do nothing;
  select id into strict root from lifestory.albums where principal='lifestory_app';
  insert into lifestory.albums(title,kind,owner_album) values('Test','workplace',root) returning id into a;
  -- Synthetic devices only. No sign-in maintenance on existing member devices.
  for i in 1..4 loop
    insert into lifestory.memberships(album_id,label,authority,login_hash,joined_at)
      values(a,'Sam',case i when 1 then 'organizer' when 4 then 'viewer' else 'contributor' end,
        i::text||suffix,now()) returning id into m;
    insert into lifestory.member_devices(device_hash,member_id,expires_at)
      values(i::text||suffix,m,now()+interval '1 hour');
  end loop;
  perform set_config('lifestory.fixture',suffix,true);
end $fixtures$;
set local role lifestory_app;
do $checks$
declare
  k text := current_setting('lifestory.fixture');
  a uuid; cc uuid; sam uuid; profile uuid; ch uuid; card uuid; photo uuid; tag uuid;
  question uuid; clip uuid; msg uuid; guest uuid := gen_random_uuid(); note uuid;
  other uuid; link text := '9'||k;
begin
  perform set_config('lifestory.scope','member:1'||k,true);
  select space,member into strict a,cc from lifestory.actor();
  insert into lifestory.chapters(album_id,title) values(a,'First role') returning id into ch;
  insert into lifestory.people(album_id,name) values(a,'Our boss') returning id into profile;
  insert into lifestory.photos(album_id,title,sha256,mime,bytes,width,height)
    values(a,'Shared card','1'||k,'image/jpeg',10,1,1) returning id into card;
  insert into lifestory.markers(album_id,photo_id,person_id,x,y)
    values(a,card,profile,0.1,0.2) returning id into tag;
  insert into lifestory.questions(album_id,photo_id,marker_id,prompt,invite_hash,expires_at)
    values(a,card,tag,'Who?',link,now()+interval '1 hour') returning id into question;
  if not lifestory.edit_workplace_question(question,'When?')
     then raise exception 'Organizer edit'; end if;
  if exists(select 1 from lifestory.open_question(link)) then raise exception 'Obsolete link'; end if;
  update lifestory.questions set invite_hash=link,expires_at=now()+interval '1 hour' where id=question;
  if lifestory.reply_once(link,guest,'Sam','A guest',null,null,null) is distinct from a
    then raise exception 'Guest reply'; end if;
  if exists(select 1 from lifestory.stories where id=guest and created_by is not null)
    then raise exception 'Guest inherited membership'; end if;
  if not lifestory.delete_workplace_item('marker',tag) or not lifestory.delete_workplace_item('question',question)
    then raise exception 'Remove label and question'; end if;
  if not exists(select 1 from lifestory.stories where id=guest and marker_id is null and question_id is null)
    then raise exception 'Guest story lost'; end if;

  perform set_config('lifestory.scope','member:2'||k,true);
  select member into strict sam from lifestory.actor();
  insert into lifestory.photos(album_id,title,chapter_id,sha256,mime,bytes,width,height,created_by)
    values(a,'Photo',ch,'2'||k,'image/jpeg',10,1,1,cc) returning id into photo;
  insert into lifestory.clips(album_id,title,chapter_id,sha256,mime,bytes)
    values(a,'Clip',ch,'3'||k,'video/mp4',10) returning id into clip;
  insert into lifestory.clip_tags values(a,clip,profile);
  delete from lifestory.clip_tags where clip_id=clip;
  if not found then raise exception 'Own clip tags'; end if;
  insert into lifestory.clip_tags values(a,clip,profile);
  insert into lifestory.stories(album_id,photo_id,narrator,body)
    values(a,card,'Sam','Thanks') returning id into note;
  update lifestory.photos set title='Changed' where id=photo and created_by=sam;
  if not found then raise exception 'Own photo'; end if;
  update lifestory.clips set title='Changed' where id=clip and created_by=sam;
  if not found then raise exception 'Own clip'; end if;
  update lifestory.stories set body='Changed' where id=note and created_by=sam;
  if not found then raise exception 'Own story'; end if;
  if lifestory.delete_workplace_item('story',guest) or lifestory.delete_workplace_item('photo',card)
    or lifestory.delete_workplace_item('chapter',ch) or lifestory.delete_workplace_item('person',profile)
    then raise exception 'Contributor changed shared items'; end if;

  perform set_config('lifestory.scope','member:3'||k,true);
  update lifestory.photos set title='Bad' where id=photo;
  if found then raise exception 'Other photo edited'; end if;
  update lifestory.stories set body='Bad' where id in (note,guest);
  if found then raise exception 'Other story edited'; end if;
  update lifestory.clips set title='Bad' where id=clip;
  if found then raise exception 'Other clip edited'; end if;
  delete from lifestory.clip_tags where clip_id=clip;
  if found then raise exception 'Other clip untagged'; end if;
  if lifestory.delete_workplace_item('photo',photo) or lifestory.delete_workplace_item('clip',clip)
    or lifestory.delete_workplace_item('story',note) then raise exception 'Same name matched'; end if;
  insert into lifestory.stories(album_id,photo_id,narrator,body,audio_mime,audio_bytes,audio_sha256)
    values(a,photo,'Sam','Thank you','audio/mp4',10,'5'||k) returning id into msg;

  perform set_config('lifestory.scope','member:1'||k,true);
  if not lifestory.delete_workplace_item('chapter',ch) or not lifestory.delete_workplace_item('person',profile)
    then raise exception 'Organizer controls'; end if;
  if not exists(select 1 from lifestory.photos where id=photo and chapter_id is null)
    or not exists(select 1 from lifestory.clips where id=clip and chapter_id is null)
    or exists(select 1 from lifestory.clip_tags where clip_id=clip) then raise exception 'Unexpected cascade'; end if;

  perform set_config('lifestory.scope','member:2'||k,true);
  if not lifestory.delete_workplace_item('photo',photo) or not lifestory.delete_workplace_item('clip',clip)
    or lifestory.delete_workplace_item('photo',photo) then raise exception 'Own deletion'; end if;
  if not exists(select 1 from lifestory.stories where id=msg and photo_id is null and audio_bytes=10)
     or lifestory.delete_workplace_item('story',msg)
     or (select count(*) from lifestory.removed_media)<>2 then raise exception 'Detached recording'; end if;
  perform set_config('lifestory.scope','member:3'||k,true);
  update lifestory.stories set body='A new message' where id=msg;
  if not found then raise exception 'Detached edit'; end if;
  perform set_config('lifestory.scope','member:4'||k,true);
  if lifestory.delete_workplace_item('story',msg) or exists(select 1 from lifestory.removed_media)
     then raise exception 'Viewer access'; end if;
  perform set_config('lifestory.scope','owner',true);
  select lifestory.new_album('Other','family','') into other;
  perform set_config('lifestory.scope','owner:'||other,true);
  insert into lifestory.photos(album_id,title,sha256,mime,bytes,width,height)
    values(other,'Other','1'||k,'image/jpeg',10,1,1) returning id into profile;
  if lifestory.delete_workplace_item('photo',profile) or lifestory.delete_workplace_item('story',msg)
     or exists(select 1 from lifestory.removed_media) then raise exception 'Family access'; end if;
  perform set_config('lifestory.scope','member:1'||k,true);
  if lifestory.delete_workplace_item('photo',profile) or not lifestory.remove_member(sam)
    then raise exception 'Album isolation'; end if;
  if not exists(select 1 from lifestory.stories where id=note and created_by is null)
    then raise exception 'Revoked contributions'; end if;
  perform set_config('lifestory.scope','member:2'||k,true);
  if lifestory.delete_workplace_item('story',note) or exists(select 1 from lifestory.removed_media)
     then raise exception 'Removed member'; end if;
  perform set_config('lifestory.scope','member:1'||k,true);
  if not lifestory.delete_workplace_item('story',msg) or not lifestory.delete_workplace_item('story',note)
     then raise exception 'Organizer deletion'; end if;
  if (select count(*) from lifestory.removed_media)<>3 or
     not exists(select 1 from lifestory.removed_media where item_id=msg and kind='story')
     then raise exception 'Unexpected file cleanup'; end if;
  delete from lifestory.removed_media where album_id=a;
end $checks$;
reset role;
rollback;
\echo Workplace authorship and removal checks passed. Test transaction rolled back.
