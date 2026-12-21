\set ON_ERROR_STOP on
begin;
set local lock_timeout='2s';
set local statement_timeout='5s';
set local idle_in_transaction_session_timeout='15s';
\if :{?rehearse}
\ir ../../migrations/20261220000018_lifestory_face_review.sql
\endif
insert into lifestory.albums(title,principal) values ('synthetic','lifestory_app') on conflict(principal) do nothing;
do $grants$
declare r text;
begin
  foreach r in array array['anon','authenticated','service_role'] loop
    if has_table_privilege(r,'lifestory.face_undo','select,insert,update,delete')
      or has_table_privilege(r,'lifestory.face_exclusions','select,insert,update,delete')
      or has_function_privilege(r,'lifestory.check_face_change()','execute') then
      raise exception 'Unexpected face review access for %',r;
    end if;
  end loop;
end $grants$;
set local role lifestory_app;
set local lifestory.scope='owner';
do $review$
declare
  a uuid := lifestory.new_album('Synthetic review','family','');
  team uuid := lifestory.new_album('Team','workplace','');
  other uuid := lifestory.new_album('Other','family','');
  photo uuid; second_photo uuid; mei uuid; ling uuid; face uuid; another uuid; foreign_person uuid;
  token text; device text; role_name text;
begin
  perform set_config('lifestory.scope','owner:'||other,true);
  insert into lifestory.people(album_id,name) values (other,'Mei') returning id into foreign_person;
  perform set_config('lifestory.scope','owner:'||a,true);
  insert into lifestory.people(album_id,name) values (a,'Mei') returning id into mei;
  insert into lifestory.people(album_id,name) values (a,'Ling') returning id into ling;
  insert into lifestory.photos(album_id,title,sha256,mime,bytes,width,height)
    values (a,'Kitchen',repeat('a',64),'image/webp',20,1,1) returning id into photo;
  insert into lifestory.photos(album_id,title,sha256,mime,bytes,width,height)
    values (a,'Park',repeat('b',64),'image/webp',20,1,1) returning id into second_photo;
  insert into lifestory.markers(album_id,photo_id,person_id,x,y) values (a,photo,mei,0.2,0.3) returning id into face;
  insert into lifestory.markers(album_id,photo_id,person_id,x,y) values (a,second_photo,mei,0.6,0.5) returning id into another;
  update lifestory.markers set pinned=true where id=face;
  if (select revision from lifestory.markers where id=face) <> 1 then raise exception 'Revision stayed stale'; end if;
  begin
    update lifestory.markers set pinned=true where id=another;
    raise exception 'Two portraits for one person';
  exception when unique_violation then null; end;
  begin
    update lifestory.markers set person_id=null where id=face;
    raise exception 'Unnamed portrait accepted';
  exception when check_violation then null; end;
  insert into lifestory.questions(album_id,photo_id,marker_id,prompt) values(a,photo,face,'Who is here?');
  begin
    update lifestory.markers set person_id=ling,pinned=false where id=face;
    raise exception 'Question moved with the wrong name';
  exception when foreign_key_violation then null; end;
  insert into lifestory.stories(album_id,photo_id,marker_id,narrator,body)
    values (a,second_photo,another,'Wai','Our house.');
  begin
    update lifestory.markers set person_id=null where id=another;
    raise exception 'Story detached from the speaker';
  exception when foreign_key_violation then null; end;
  begin
    insert into lifestory.face_exclusions values(a,face,foreign_person);
    raise exception 'Exclusion used a different household';
  exception when foreign_key_violation then null; end;
  insert into lifestory.face_exclusions values(a,face,ling);
  insert into lifestory.face_undo(album_id,marker_id,operation,previous,after_digest)
    values(a,face,'portrait','[{}]',repeat('a',64));
  foreach role_name in array array['contributor','viewer','organizer'] loop
    token:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
    device:=reverse(token);
    perform set_config('lifestory.scope','owner:'||a,true);
    if lifestory.invite_member('Test',role_name,token) is null or
       not lifestory.open_device(token,token,device) then raise exception 'Could not open test membership'; end if;
    perform set_config('lifestory.scope','member:'||device,true);
    if role_name='organizer' then
      if (select count(*) from lifestory.face_undo)<>1 or (select count(*) from lifestory.face_exclusions)<>1
        then raise exception 'Organizer cannot review'; end if;
    else
      if exists(select from lifestory.face_undo) or exists(select from lifestory.face_exclusions)
        then raise exception 'Member saw internal review data'; end if;
      update lifestory.markers set pinned=false where id=face;
      if found then raise exception 'Ordinary member changed portrait'; end if;
      begin
        insert into lifestory.face_exclusions values(a,another,ling);
        raise exception 'Ordinary member registered a rejection';
      exception when insufficient_privilege then null; end;
    end if;
  end loop;
  perform set_config('lifestory.scope','owner:'||other,true);
  if exists(select from lifestory.face_undo) or exists(select from lifestory.face_exclusions)
    then raise exception 'Reviews crossed households'; end if;
  perform set_config('lifestory.scope','owner:'||team,true);
  insert into lifestory.photos(album_id,title,sha256,mime,bytes,width,height)
    values (team,'Team',repeat('a',64),'image/webp',20,1,1) returning id into photo;
  insert into lifestory.people(album_id,name) values (team,'Boss') returning id into mei;
  insert into lifestory.markers(album_id,photo_id,person_id,x,y) values(team,photo,mei,0.3,0.6) returning id into face;
  begin
    update lifestory.markers set pinned=true where id=face;
    raise exception 'Workplace used a family portrait';
  exception when check_violation then null; end;
  begin
    insert into lifestory.face_exclusions values(team,face,mei);
    raise exception 'Workplace started a family review';
  exception when insufficient_privilege then null; end;
end $review$;
rollback;
\echo 'Face review grants, portraits, story safeguards and album isolation passed. Rolled back.'
