-- Private family archive. Keep this schema out of PostgREST's exposed schemas.
-- This role starts without a password or login. Provision that separately.
create role lifestory_app nologin noinherit nocreatedb nocreaterole connection limit 6;
grant lifestory_app to postgres;
create schema lifestory;
revoke all on schema lifestory from public, anon, authenticated, service_role;
grant usage on schema lifestory to lifestory_app;

create table lifestory.albums (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) between 1 and 100),
  principal name not null unique,
  created_at timestamptz not null default now()
);
alter table lifestory.albums enable row level security;
create policy own_album on lifestory.albums for select to lifestory_app
  using (principal = current_user);
grant select on lifestory.albums to lifestory_app;

-- Object keys derive from album and photo UUIDs. Neither captions nor family
-- names are part of an R2 key. The original is never replaced with a preview.
create table lifestory.photos (
  album_id uuid not null references lifestory.albums(id),
  id uuid not null default gen_random_uuid(),
  title text not null check (length(trim(title)) between 1 and 120),
  place text not null default '' check (length(place) <= 120),
  taken text not null default '' check (length(taken) <= 64),
  caption text not null default '' check (length(caption) <= 4000),
  source text not null default '' check (length(source) <= 1000),
  sha256 text not null check (sha256 ~ '^[a-f0-9]{64}$'),
  mime text not null check (mime in ('image/jpeg','image/png','image/webp')),
  bytes integer not null check (bytes between 1 and 16777216),
  width integer not null check (width > 0),
  height integer not null check (height > 0),
  created_at timestamptz not null default now(),
  primary key (album_id, id),
  unique (album_id, sha256)
);

create table lifestory.people (
  album_id uuid not null references lifestory.albums(id),
  id uuid not null default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 100),
  created_at timestamptz not null default now(),
  primary key (album_id, id)
);
create unique index people_name on lifestory.people (album_id, lower(trim(name)));

-- A point can be unnamed. Never turn the order of names in a caption into
-- identities. The family explicitly chooses a name for each point.
create table lifestory.markers (
  album_id uuid not null,
  photo_id uuid not null,
  id uuid not null default gen_random_uuid(),
  person_id uuid,
  x double precision not null check (x between 0 and 1),
  y double precision not null check (y between 0 and 1),
  created_at timestamptz not null default now(),
  primary key (album_id, photo_id, id),
  foreign key (album_id, photo_id) references lifestory.photos(album_id, id),
  foreign key (album_id, person_id) references lifestory.people(album_id, id),
  unique (album_id, photo_id, person_id)
);
create index markers_by_person on lifestory.markers (album_id, person_id);

create table lifestory.questions (
  album_id uuid not null,
  photo_id uuid not null,
  id uuid not null default gen_random_uuid(),
  marker_id uuid,
  prompt text not null check (length(trim(prompt)) between 1 and 500),
  invite_hash text unique check (invite_hash ~ '^[a-f0-9]{64}$'),
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (album_id, photo_id, id),
  foreign key (album_id, photo_id) references lifestory.photos(album_id, id),
  foreign key (album_id, photo_id, marker_id) references lifestory.markers(album_id, photo_id, id),
  check ((invite_hash is null) = (expires_at is null))
);
create index questions_by_marker on lifestory.questions (album_id, photo_id, marker_id);

create table lifestory.stories (
  album_id uuid not null,
  photo_id uuid not null,
  id uuid not null default gen_random_uuid(),
  marker_id uuid,
  question_id uuid,
  narrator text not null check (length(trim(narrator)) between 1 and 100),
  body text not null default '' check (length(body) <= 12000),
  audio_mime text check (audio_mime in ('audio/webm','audio/mp4','audio/ogg','audio/mpeg','audio/wav')),
  audio_bytes integer check (audio_bytes between 1 and 12582912),
  audio_sha256 text check (audio_sha256 ~ '^[a-f0-9]{64}$'),
  created_at timestamptz not null default now(),
  primary key (album_id, photo_id, id),
  foreign key (album_id, photo_id) references lifestory.photos(album_id, id),
  foreign key (album_id, photo_id, marker_id) references lifestory.markers(album_id, photo_id, id),
  foreign key (album_id, photo_id, question_id) references lifestory.questions(album_id, photo_id, id),
  check (num_nonnulls(audio_mime, audio_bytes, audio_sha256) in (0, 3)),
  check (length(trim(body)) > 0 or audio_mime is not null)
);
create index stories_by_marker on lifestory.stories (album_id, photo_id, marker_id);
create index stories_by_question on lifestory.stories (album_id, photo_id, question_id);

revoke all on all tables in schema lifestory from public, anon, authenticated, service_role;
do $policies$
declare
  relation text;
begin
  foreach relation in array array['photos','people','markers','questions','stories']
  loop
    execute format('alter table lifestory.%I enable row level security', relation);
    execute format(
      'create policy family on lifestory.%I to lifestory_app
       using (album_id in (select id from lifestory.albums))
       with check (album_id in (select id from lifestory.albums))', relation);
    execute format('grant select, insert on lifestory.%I to lifestory_app', relation);
  end loop;
end
$policies$;
grant update (title, place, taken, caption) on lifestory.photos to lifestory_app;
grant update (name) on lifestory.people to lifestory_app;
grant update (person_id, x, y), delete on lifestory.markers to lifestory_app;
grant update (invite_hash, expires_at) on lifestory.questions to lifestory_app;
grant update (narrator, body) on lifestory.stories to lifestory_app;
