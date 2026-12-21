-- A portrait is one named appearance, independent of the person's other tags.
-- No biometric templates, image crops or private text belong in these tables.
set local lock_timeout = '3s';
set local statement_timeout = '12s';

alter table lifestory.markers
  add column pinned boolean not null default false,
  add column revision integer not null default 0,
  add constraint named_portrait check (not pinned or person_id is not null);
create unique index one_pinned_portrait on lifestory.markers (album_id,person_id) where pinned;
grant update (pinned) on lifestory.markers to lifestory_app;

-- Every edit, including moving the crop back to its old location, invalidates
-- older previews. A name change must never move an existing story by accident.
create function lifestory.check_face_change() returns trigger
  language plpgsql security invoker set search_path = '' as $$
begin
  if new.pinned and not exists (
    select 1 from lifestory.albums where id = new.album_id and kind = 'family'
  ) then
    raise exception 'Portraits require a family album' using errcode = '23514';
  end if;
  if tg_op = 'UPDATE' then
    new.revision := old.revision + 1;
    if new.person_id is distinct from old.person_id and old.person_id is not null
       and exists(select 1 from lifestory.albums where id=old.album_id and kind='family')
       and (exists(select 1 from lifestory.stories
                   where (album_id,photo_id,marker_id) = (old.album_id,old.photo_id,old.id))
         or exists(select 1 from lifestory.questions
                   where (album_id,photo_id,marker_id) = (old.album_id,old.photo_id,old.id))) then
      raise exception 'Review linked memories first' using errcode = '23503';
    end if;
  end if;
  return new;
end $$;
revoke all on function lifestory.check_face_change() from public, anon, authenticated, service_role, lifestory_app;
create trigger check_face_change before insert or update on lifestory.markers
  for each row execute function lifestory.check_face_change();

-- A rejection is local to one occurrence and one person, never a whole cluster.
create table lifestory.face_exclusions (
  album_id uuid not null,
  marker_id uuid not null,
  person_id uuid not null,
  primary key(album_id,marker_id,person_id),
  foreign key(album_id,marker_id) references lifestory.markers(album_id,id) on delete cascade,
  foreign key(album_id,person_id) references lifestory.people(album_id,id) on delete cascade
);
create index exclusions_by_person on lifestory.face_exclusions(album_id,person_id);

-- Keep one reversible decision per album. Only store the small set of tags
-- touched by the action. The server compares the saved state before undo.
create table lifestory.face_undo (
  album_id uuid primary key references lifestory.albums(id),
  id uuid not null default gen_random_uuid(),
  marker_id uuid not null,
  actor_id uuid,
  operation text not null check (operation in ('portrait','assign','reject')),
  previous jsonb not null check (jsonb_typeof(previous) = 'array' and jsonb_array_length(previous) between 1 and 2),
  after_digest text not null check (after_digest ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  foreign key(album_id,marker_id) references lifestory.markers(album_id,id) on delete cascade,
  foreign key(album_id,actor_id) references lifestory.memberships(album_id,id) on delete set null (actor_id)
);

do $policies$
declare tab text;
begin
  foreach tab in array array['face_exclusions','face_undo'] loop
    execute format('alter table lifestory.%I enable row level security',tab);
    execute format('revoke all on lifestory.%I from public, anon, authenticated, service_role',tab);
    execute format('grant select, insert, delete on lifestory.%I to lifestory_app',tab);
    execute format('create policy family_keepers on lifestory.%I to lifestory_app
      using (album_id in (select a.id from lifestory.albums a join lifestory.actor() u on u.space=a.id
                          where a.kind=''family'' and u.authority in (''owner'',''organizer'')))
      with check (album_id in (select a.id from lifestory.albums a join lifestory.actor() u on u.space=a.id
                          where a.kind=''family'' and u.authority in (''owner'',''organizer'')))',tab);
  end loop;
end $policies$;
