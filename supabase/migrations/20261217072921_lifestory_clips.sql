-- Standalone owner uploads can be tagged to several people without a photo.
-- File names are not stored. The object key uses the album and clip UUIDs.
create table lifestory.clips (
  album_id uuid not null references lifestory.albums(id),
  id uuid not null default gen_random_uuid(),
  title text not null check (length(trim(title)) between 1 and 120),
  mime text not null check (mime in ('audio/webm','audio/mp4','audio/mpeg','audio/ogg',
    'audio/wav','video/mp4','video/webm')),
  sha256 text not null check (sha256 ~ '^[a-f0-9]{64}$'),
  bytes integer not null check (bytes between 1 and 16777216),
  created_at timestamptz not null default now(),
  primary key (album_id, id),
  unique (album_id, sha256)
);
create table lifestory.clip_tags (
  album_id uuid not null,
  clip_id uuid not null,
  person_id uuid not null,
  primary key (album_id, clip_id, person_id),
  foreign key (album_id, clip_id) references lifestory.clips(album_id, id),
  foreign key (album_id, person_id) references lifestory.people(album_id, id)
);
create index clips_by_person on lifestory.clip_tags (album_id, person_id);

alter table lifestory.clips enable row level security;
alter table lifestory.clip_tags enable row level security;
revoke all on lifestory.clips, lifestory.clip_tags from public, anon, authenticated, service_role;
create policy family on lifestory.clips to lifestory_app
  using (album_id in (select id from lifestory.albums))
  with check (album_id in (select id from lifestory.albums));
create policy family on lifestory.clip_tags to lifestory_app
  using (album_id in (select id from lifestory.albums))
  with check (album_id in (select id from lifestory.albums));
grant select, insert on lifestory.clips, lifestory.clip_tags to lifestory_app;
grant update (title) on lifestory.clips to lifestory_app;
grant delete on lifestory.clip_tags to lifestory_app;
