\set ON_ERROR_STOP on
begin;
set local lock_timeout='2s';
set local statement_timeout='8s';
set local idle_in_transaction_session_timeout='15s';
\if :{?rehearse}
\ir ../../migrations/20261220044027_lifestory_shared_details.sql
\endif
insert into lifestory.albums(title,principal) values ('Details trial','lifestory_app')
  on conflict(principal) do nothing;
do $grants$
declare r text;
begin
  foreach r in array array['anon','authenticated','service_role'] loop
    if has_any_column_privilege(r,'lifestory.photo_revisions','select,insert,update')
       or has_function_privilege(r,'lifestory.change_photo_fact(uuid,text,integer,text,text)','execute') then
      raise exception 'Unexpected access to photo history for %',r;
    end if;
  end loop;
  if has_any_column_privilege('lifestory_app','lifestory.photo_revisions','insert,update')
    or has_column_privilege('lifestory_app','lifestory.photo_revisions','member_id','select')
    or has_table_privilege('lifestory_app','lifestory.photo_revisions','delete,truncate') then
    raise exception 'History is writable or exposes member ids';
  end if;
end $grants$;
set local role lifestory_app;
set local lifestory.scope='owner';
do $test$
declare
  a uuid := lifestory.new_album('Test A','family','');
  b uuid := lifestory.new_album('Test B','family','');
  team uuid := lifestory.new_album('Test C','workplace','');
  p uuid; q uuid; m uuid; token text; device text; yan text; auth text;
begin
  perform set_config('lifestory.scope','owner:'||a,true);
  insert into lifestory.photos(album_id,title,taken,caption,sha256,mime,bytes,width,height)
    values (a,'Dinner','1984','My words',repeat('b',64),'image/webp',20,1,1) returning id into p;
  foreach auth in array array['contributor','viewer','organizer'] loop
    token:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
    device:=reverse(token);
    perform set_config('lifestory.scope','owner:'||a,true);
    m:=lifestory.invite_member('Writer '||auth,auth,token);
    if m is null or not lifestory.open_device(token,token,device) then raise exception 'Test invite'; end if;
    perform set_config('lifestory.scope','member:'||device,true);
    if auth='contributor' then
      yan:=device;
      update lifestory.photos set caption='Changed' where id=p;
      if found then raise exception 'Edited personal caption'; end if;
      if lifestory.change_photo_fact(p,'caption',0,'change','Not allowed') <> 'invalid'
        or lifestory.change_photo_fact(p,'taken',0,'change',repeat('x',65)) <> 'invalid'
        or lifestory.change_photo_fact(p,'title',0,'change',' ') <> 'invalid'
        or lifestory.change_photo_fact(p,'taken',1,'change','1985') <> 'stale'
        or lifestory.change_photo_fact(p,'taken',0,'merge','1985') <> 'stale'
        then raise exception 'Invalid edit'; end if;
      if lifestory.change_photo_fact(p,'taken',0,'change','1985') <> 'changed' then raise exception 'First date'; end if;
      if lifestory.change_photo_fact(p,'taken',0,'change','1985') <> 'same' then raise exception 'Retry'; end if;
      if lifestory.change_photo_fact(p,'taken',0,'change','1986') <> 'alternative' then raise exception 'Stale date'; end if;
      if lifestory.change_photo_fact(p,'taken',0,'change','1986') <> 'alternative' then raise exception 'Retry date'; end if;
      if lifestory.change_photo_fact(p,'place',0,'change','Toronto') <> 'changed' then raise exception 'Independent place'; end if;
      if lifestory.change_photo_fact(p,'taken',1,'merge','1985') <> 'stale'
        or lifestory.change_photo_fact(p,'taken',2,'undo','1985') <> 'stale'
        or lifestory.change_photo_fact(p,'place',1,'undo','Fake') <> 'stale'
        then raise exception 'Invalid merge or undo'; end if;
    elsif auth='viewer' then
      if (select count(*) from lifestory.photo_revisions where photo_id=p and author='Writer contributor')<>3
        or (select taken from lifestory.photos where id=p)<>'1985'
        or lifestory.change_photo_fact(p,'taken',2,'merge','1986') <> 'denied'
        then raise exception 'Viewer or duplicate handling'; end if;
    else
      if lifestory.change_photo_fact(p,'taken',2,'merge','1985 or 1986') <> 'changed'
        then raise exception 'Resolve'; end if;
      begin
        update lifestory.photos set taken='1999' where id=p;
        raise exception 'Full save overwrote a correction';
      exception when insufficient_privilege then null; end;
    end if;
  end loop;
  perform set_config('lifestory.scope','member:'||yan,true);
  if lifestory.change_photo_fact(p,'place',1,'undo','') <> 'changed' then raise exception 'Undo place'; end if;
  if not exists(select from lifestory.photos where id=p and place='' and taken='1985 or 1986' and caption='My words')
    then raise exception 'Lost detail'; end if;
  if lifestory.change_photo_fact(p,'taken',3,'alternative','1986') <> 'alternative'
    then raise exception 'Reopen'; end if;
  if lifestory.change_photo_fact(p,'taken',4,'merge','1986') <> 'changed'
    then raise exception 'Contributor could not resolve'; end if;
  perform set_config('lifestory.scope','owner:'||b,true);
  if exists(select 1 from lifestory.photo_revisions)
    or lifestory.change_photo_fact(p,'place',2,'change','Other family') <> 'missing'
    then raise exception 'Crossed albums'; end if;
  perform set_config('lifestory.scope','owner:'||team,true);
  insert into lifestory.photos(album_id,title,sha256,mime,bytes,width,height)
    values(team,'Goodbye',repeat('a',64),'image/webp',20,1,1) returning id into q;
  if lifestory.change_photo_fact(q,'place',0,'change','Work') <> 'denied'
    then raise exception 'Workplace access changed'; end if;
  update lifestory.photos set title='Farewell' where id=q;
  if not found then raise exception 'Workplace editor blocked'; end if;
  perform set_config('lifestory.scope','',true);
  if exists(select 1 from lifestory.photo_revisions)
    or lifestory.change_photo_fact(p,'place',2,'change','No scope') <> 'denied'
    then raise exception 'Scope missing'; end if;
end $test$;
rollback;
\echo Shared photo details, disagreement, undo and access checks passed. Rolled back.
