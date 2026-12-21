-- Personal editing in workplace albums only. Earlier uploads, owners and one-off
-- replies have no member identity. Never guess one from a display name.
set local lock_timeout = '3s';
set local statement_timeout = '12s';

create function lifestory.stamp_contribution()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.created_by := null;
  if current_user = 'lifestory_app' then
    select u.member into new.created_by
      from lifestory.actor() u join lifestory.albums a on a.id = u.space
      where a.kind = 'workplace' and u.space = new.album_id;
  end if;
  return new;
end $$;
revoke all on function lifestory.stamp_contribution()
  from public, anon, authenticated, service_role, lifestory_app;

-- Both the existing album isolation policy and the restrictive write policy
-- must allow the change. No grant lets a member change created_by later.
do $work$
declare tab text;
  writer text := $policy$
    (select authority from lifestory.actor()) in ('owner','organizer')
    or (created_by = (select member from lifestory.actor())
        and (select authority from lifestory.actor()) = 'contributor'
        and album_id in (select id from lifestory.albums where kind = 'workplace'))
  $policy$;
begin
  foreach tab in array array['photos','stories','clips'] loop
    execute format('alter table lifestory.%I add column created_by uuid,
      add foreign key (album_id,created_by) references lifestory.memberships(album_id,id)
        on delete set null (created_by)',tab);
    execute format('create index %I on lifestory.%I (album_id,created_by)',tab||'_by_author',tab);
    execute format('create trigger stamp_contribution before insert on lifestory.%I
      for each row execute function lifestory.stamp_contribution()',tab);
    execute format('alter policy editor_update on lifestory.%I using (%s) with check (%s)',tab,writer,writer);
  end loop;
end $work$;

-- Clip tags are edited as part of the clip. In the workplace a contributor
-- can only change tags on their own upload. Keep family behavior unchanged.
alter policy editor_delete on lifestory.clip_tags using (
  (select authority from lifestory.actor()) in ('owner','organizer')
  or ((select authority from lifestory.actor()) = 'contributor'
    and album_id in (select id from lifestory.albums where kind = 'workplace')
    and clip_id in (select id from lifestory.clips where created_by = (select member from lifestory.actor())))
);
alter policy allowed_add on lifestory.clip_tags with check (
  (select authority from lifestory.actor()) in ('owner','organizer')
  or ((select authority from lifestory.actor()) = 'contributor' and (
    album_id in (select id from lifestory.albums where kind = 'family')
    or clip_id in (select id from lifestory.clips where created_by = (select member from lifestory.actor()))))
);

-- The API addresses questions and tags by ID within the current album.
create unique index questions_by_id on lifestory.questions (album_id,id);
create unique index markers_by_id on lifestory.markers (album_id,id);

-- A recording is already addressed by (album_id,id) in storage. Decouple its
-- identity from the photo so deleting one photo cannot erase another's words.
alter table lifestory.stories drop constraint stories_pkey;
alter table lifestory.stories
  alter column photo_id drop not null,
  add primary key (album_id,id),
  add constraint detached_story_has_no_tags check
    (photo_id is not null or (marker_id is null and question_id is null));
create policy attached_at_creation on lifestory.stories as restrictive for insert to lifestory_app
  with check (photo_id is not null);

-- The app only receives committed cleanup jobs for the current album. It
-- cannot add jobs or send arbitrary object names. A failed R2 request can retry.
create table lifestory.removed_media (
  album_id uuid not null references lifestory.albums(id),
  item_id uuid not null,
  kind text not null check (kind in ('photo','clip','story')),
  removed_at timestamptz not null default now(),
  primary key (album_id,item_id,kind)
);
alter table lifestory.removed_media enable row level security;
revoke all on lifestory.removed_media from public,anon,authenticated,service_role,lifestory_app;
grant select,delete on lifestory.removed_media to lifestory_app;
create policy cleanup_workplace on lifestory.removed_media to lifestory_app
  using (album_id in (select id from lifestory.albums where kind = 'workplace')
    and (select authority from lifestory.actor()) in ('owner','organizer','contributor'));

-- Editing a shared prompt cancels the old question link, not a submitted reply.
create function lifestory.edit_workplace_question(target uuid, wording text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update lifestory.questions q set prompt=wording, invite_hash=null, expires_at=null
    from lifestory.actor() u join lifestory.albums a on a.id=u.space
    where u.authority in ('owner','organizer') and a.kind='workplace'
      and q.album_id=u.space and q.id=target;
  return found;
end $$;

-- Only this transaction can remove content. Verify the authenticated role and
-- ownership first, then detach references and enqueue files in that same commit.
create function lifestory.delete_workplace_item(item text, target uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  a uuid; m uuid; role_name text; manage boolean; media boolean := false;
begin
  select u.space,u.member,u.authority into a,m,role_name
    from lifestory.actor() u join lifestory.albums space on space.id=u.space
    where space.kind='workplace' and u.authority in ('owner','organizer','contributor');
  if not found then return false; end if;
  manage := role_name in ('owner','organizer');
  case
    when item = 'story' then
      delete from lifestory.stories where album_id=a and id=target and (manage or created_by=m)
        returning audio_mime is not null into media;
      if not found then return false; end if;
    when item = 'clip' then
      perform 1 from lifestory.clips where album_id=a and id=target and (manage or created_by=m) for update;
      if not found then return false; end if;
      delete from lifestory.clip_tags where album_id=a and clip_id=target;
      delete from lifestory.clips where album_id=a and id=target;
      media := true;
    when item = 'photo' then
      perform 1 from lifestory.photos where album_id=a and id=target and (manage or created_by=m) for update;
      if not found then return false; end if;
      update lifestory.stories set photo_id=null,marker_id=null,question_id=null
        where album_id=a and photo_id=target;
      delete from lifestory.questions where album_id=a and photo_id=target;
      delete from lifestory.markers where album_id=a and photo_id=target;
      delete from lifestory.photos where album_id=a and id=target;
      media := true;
    when manage and item = 'chapter' then
      perform 1 from lifestory.chapters where album_id=a and id=target for update;
      if not found then return false; end if;
      update lifestory.photos set chapter_id=null where album_id=a and chapter_id=target;
      update lifestory.clips set chapter_id=null where album_id=a and chapter_id=target;
      delete from lifestory.chapters where album_id=a and id=target;
    when manage and item = 'person' then
      perform 1 from lifestory.people where album_id=a and id=target for update;
      if not found then return false; end if;
      update lifestory.markers set person_id=null where album_id=a and person_id=target;
      delete from lifestory.clip_tags where album_id=a and person_id=target;
      delete from lifestory.people where album_id=a and id=target;
    when manage and item = 'question' then
      perform 1 from lifestory.questions where album_id=a and id=target for update;
      if not found then return false; end if;
      update lifestory.stories set question_id=null where album_id=a and question_id=target;
      delete from lifestory.questions where album_id=a and id=target;
    when manage and item = 'marker' then
      perform 1 from lifestory.markers where album_id=a and id=target for update;
      if not found then return false; end if;
      update lifestory.stories set marker_id=null where album_id=a and marker_id=target;
      update lifestory.questions set marker_id=null where album_id=a and marker_id=target;
      delete from lifestory.markers where album_id=a and id=target;
    else return false;
  end case;
  if media then
    insert into lifestory.removed_media(album_id,item_id,kind) values (a,target,item);
  end if;
  return true;
end $$;

revoke all on function lifestory.delete_workplace_item(text,uuid),
  lifestory.edit_workplace_question(uuid,text) from public,anon,authenticated,service_role;
grant execute on function lifestory.delete_workplace_item(text,uuid),
  lifestory.edit_workplace_question(uuid,text) to lifestory_app;
