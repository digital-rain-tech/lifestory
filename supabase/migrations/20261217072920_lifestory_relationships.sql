-- A relationship is a fact the owner entered. A tag alone never creates one.
-- For a parent link, from_id is the parent. The other two kinds go both ways.
create table lifestory.relationships (
  album_id uuid not null,
  id uuid not null default gen_random_uuid(),
  from_id uuid not null,
  to_id uuid not null,
  kind text not null check (kind in ('parent','partner','sibling')),
  created_at timestamptz not null default now(),
  primary key (album_id, id),
  foreign key (album_id, from_id) references lifestory.people(album_id, id),
  foreign key (album_id, to_id) references lifestory.people(album_id, id),
  check (from_id <> to_id)
);
create unique index family_pair on lifestory.relationships
  (album_id, least(from_id, to_id), greatest(from_id, to_id));
create index family_from on lifestory.relationships (album_id, from_id);
create index family_to on lifestory.relationships (album_id, to_id);

alter table lifestory.relationships enable row level security;
revoke all on lifestory.relationships from public, anon, authenticated, service_role;
create policy family on lifestory.relationships to lifestory_app
  using (album_id in (select id from lifestory.albums))
  with check (album_id in (select id from lifestory.albums));
grant select, insert, delete on lifestory.relationships to lifestory_app;

-- Serialize parent changes for one album before walking its existing edges.
-- The application uses READ COMMITTED. UNION also deduplicates shared ancestors.
create function lifestory.check_parentage() returns trigger
  language plpgsql security invoker set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.album_id::text, 5487));
  if exists (
    with recursive ancestors(person_id) as (
      select new.from_id
      union
      select r.from_id from lifestory.relationships r
        join ancestors a on a.person_id = r.to_id
       where r.album_id = new.album_id and r.kind = 'parent'
    )
    select 1 from ancestors where person_id = new.to_id
  ) then
    raise exception 'Circular parent relationship' using errcode = '23514',
      constraint = 'family_parent_cycle';
  end if;
  return new;
end $$;
revoke all on function lifestory.check_parentage() from public, anon, authenticated, service_role;
create trigger check_parentage before insert on lifestory.relationships
  for each row when (new.kind = 'parent') execute function lifestory.check_parentage();

-- Preserve the crop of each tagged face independently as people age. Untouched
-- tags keep their original automatic framing.
alter table lifestory.markers add column zoom float8 check (zoom between 1 and 14);
grant update (zoom) on lifestory.markers to lifestory_app;
