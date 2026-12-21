\set ON_ERROR_STOP on
begin;
set local lock_timeout='2s';
set local statement_timeout='8s';
set local idle_in_transaction_session_timeout='15s';
\if :{?rehearse}
\ir ../../migrations/20261220003338_lifestory_family_voice.sql
\endif
insert into lifestory.albums(title,principal) values ('Voice trial','lifestory_app')
  on conflict(principal) do nothing;
do $grants$
declare r text;
begin
  foreach r in array array['anon','authenticated','service_role'] loop
    if has_table_privilege(r,'lifestory.voice_notes','select,insert,update,delete')
       or has_table_privilege(r,'lifestory.voice_cues','select,insert,update,delete') then
      raise exception 'Unexpected access to voices for %',r;
    end if;
  end loop;
end $grants$;
set local role lifestory_app;
set local lifestory.scope='owner';
do $test$
declare
  a uuid := lifestory.new_album('Test A','family','');
  b uuid := lifestory.new_album('Test B','family','');
  team uuid := lifestory.new_album('Test C','workplace','');
  person uuid; photo uuid; recording uuid; other uuid;
  token text; device text; auth text;
begin
  perform set_config('lifestory.scope','owner:'||b,true);
  insert into lifestory.people(album_id,name) values(b,'Other Mei') returning id into person;
  insert into lifestory.photos(album_id,title,sha256,mime,bytes,width,height)
    values (b,'Test',repeat('a',64),'image/webp',20,1,1) returning id into photo;
  perform set_config('lifestory.scope','owner:'||a,true);
  insert into lifestory.stories(album_id,narrator,audio_mime,audio_sha256,audio_bytes)
    values(a,'Wai','audio/mpeg',repeat('1',64),50) returning id into recording;
  insert into lifestory.voice_notes(album_id,story_id,duration_ms) values(a,recording,3100);
  insert into lifestory.voice_cues(album_id,story_id,at_ms,speaker,subject)
    values(a,recording,0,'Wai','Mei'),(a,recording,2000,'Mei','Wai');
  begin
    insert into lifestory.voice_cues(album_id,story_id,at_ms,speaker_id,speaker)
      values(a,recording,1700,person,'');
    raise exception 'Credited a person from another album';
  exception when foreign_key_violation then null; end;
  begin
    update lifestory.voice_notes set photo_id=photo where story_id=recording;
    raise exception 'Attached another family’s photo';
  exception when foreign_key_violation then null; end;
  begin
    insert into lifestory.voice_cues(album_id,story_id,at_ms,speaker)
      values(a,recording,3100,'Past the end');
    raise exception 'Credit at or past the end accepted';
  exception when insufficient_privilege then null; end;
  foreach auth in array array['contributor','viewer','organizer'] loop
    token:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
    device:=reverse(token);
    perform set_config('lifestory.scope','owner:'||a,true);
    if lifestory.invite_member('Test',auth,token) is null or
       not lifestory.open_device(token,token,device) then raise exception 'Test invite'; end if;
    perform set_config('lifestory.scope','member:'||device,true);
    if (select count(*) from lifestory.voice_cues where story_id=recording)<>2 then
      raise exception 'Member cannot hear the shared cut';
    end if;
    if auth='organizer' then
      update lifestory.voice_notes set version=gen_random_uuid() where story_id=recording;
      if not found then raise exception 'Keeper blocked'; end if;
    else
      update lifestory.voice_notes set version=gen_random_uuid() where story_id=recording;
      if found then raise exception 'Changed another person’s recording'; end if;
      delete from lifestory.voice_cues where story_id=recording;
      if found then raise exception 'Erased another person’s credits'; end if;
      begin
        insert into lifestory.voice_cues(album_id,story_id,at_ms,speaker)
          values(a,recording,1440,'Incorrect');
        raise exception 'Added a speaker to someone else’s recording';
      exception when insufficient_privilege then null; end;
    end if;
    if auth='contributor' then
      insert into lifestory.stories(album_id,narrator,audio_mime,audio_sha256,audio_bytes)
        values(a,'Yan','audio/mpeg',repeat('2',64),40) returning id into other;
      insert into lifestory.voice_notes(album_id,story_id) values(a,other);
      insert into lifestory.voice_cues(album_id,story_id,at_ms,speaker)
        values(a,other,0,'Yan');
    end if;
  end loop;
  perform set_config('lifestory.scope','owner:'||b,true);
  if exists(select from lifestory.voice_cues) or exists(select from lifestory.voice_notes) then
    raise exception 'Read across families'; end if;
  perform set_config('lifestory.scope','owner:'||team,true);
  insert into lifestory.stories(album_id,narrator,audio_mime,audio_sha256,audio_bytes)
    values(team,'Test','audio/mpeg',repeat('3',64),30) returning id into other;
  begin
    insert into lifestory.voice_notes(album_id,story_id) values(team,other);
    raise exception 'Workplace recording became a family voice note';
  exception when insufficient_privilege then null; end;
end $test$;
rollback;
\echo 'Voice credit, album, timeline and membership checks passed. Rolled back.'
