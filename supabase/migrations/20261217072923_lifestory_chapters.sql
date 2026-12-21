-- A chapter describes a period working together. It confers no access rights.
create table lifestory.chapters (
  album_id uuid not null references lifestory.albums(id),
  id uuid not null default gen_random_uuid(),
  title text not null check (length(trim(title)) between 1 and 120),
  period text not null default '' check (length(period)<=64),
  summary text not null default '' check (length(summary)<=2000),
  created_at timestamptz not null default now(),
  primary key (album_id,id)
);
alter table lifestory.chapters enable row level security;
revoke all on lifestory.chapters from public,anon,authenticated,service_role;
grant select,insert,update(title,period,summary) on lifestory.chapters to lifestory_app;
create policy read_chapters on lifestory.chapters for select to lifestory_app
  using (album_id in (select id from lifestory.albums));
create policy organize_chapters on lifestory.chapters to lifestory_app
  using (album_id in (select id from lifestory.albums where kind='workplace')
    and (select authority from lifestory.actor()) in ('owner','organizer'));
create policy family_only on lifestory.relationships as restrictive to lifestory_app
  using (album_id in (select id from lifestory.albums where kind='family'));

-- Preserve the event date, the copy date (if known) and the actual upload separately.
alter table lifestory.photos
  add column chapter_id uuid,
  add column format text not null default 'unknown' check (format in ('unknown','original','scan','rephoto')),
  add column digitized text not null default '' check (length(digitized)<=64),
  add constraint copy_date check (format in ('scan','rephoto') or digitized=''),
  add foreign key (album_id,chapter_id) references lifestory.chapters(album_id,id);
alter table lifestory.clips
  add column chapter_id uuid,
  add column taken text not null default '' check (length(taken)<=64),
  add column place text not null default '' check (length(place)<=120),
  add foreign key (album_id,chapter_id) references lifestory.chapters(album_id,id);
create index photos_by_chapter on lifestory.photos(album_id,chapter_id);
create index clips_by_chapter on lifestory.clips(album_id,chapter_id);
grant update(chapter_id,format,digitized) on lifestory.photos to lifestory_app;
grant update(chapter_id,taken,place) on lifestory.clips to lifestory_app;

-- Only an owner or organizer can rename a space or change the dedication.
create function lifestory.describe_album(album_name text, message text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update lifestory.albums a set title=album_name,dedication=message
    from lifestory.actor() u where a.id=u.space and u.authority in ('owner','organizer');
  return found;
end $$;
revoke all on function lifestory.describe_album(text,text) from public,anon,authenticated,service_role;
grant execute on function lifestory.describe_album(text,text) to lifestory_app;
