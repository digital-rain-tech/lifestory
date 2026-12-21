-- Individual shared details on family photos. Nothing here grants general
-- contributor UPDATE rights on photos, stories, media, tags or memberships.
set local lock_timeout = '3s';
set local statement_timeout = '12s';

create table lifestory.photo_revisions (
  album_id uuid not null,
  photo_id uuid not null,
  field text not null check (field in ('title','taken','place')),
  version integer not null check (version > 0),
  based_on integer not null check (based_on >= 0 and based_on < version),
  kind text not null check (kind in ('change','alternative','merge','undo')),
  before text not null,
  value text not null check (length(value) <= case when field='taken' then 64 else 120 end
                            and (field <> 'title' or length(trim(value)) > 0)),
  member_id uuid,
  author text not null,
  created_at timestamptz not null default clock_timestamp(),
  primary key (album_id,photo_id,field,version),
  foreign key (album_id,photo_id) references lifestory.photos(album_id,id) on delete cascade,
  foreign key (album_id,member_id) references lifestory.memberships(album_id,id) on delete set null (member_id)
);
create index photo_edits_by_member on lifestory.photo_revisions (album_id,member_id)
  where member_id is not null;
alter table lifestory.photo_revisions enable row level security;
revoke all on lifestory.photo_revisions from public, anon, authenticated, service_role, lifestory_app;
grant select (album_id,photo_id,field,version,based_on,kind,before,value,author,created_at)
  on lifestory.photo_revisions to lifestory_app;
create policy read_family_edits on lifestory.photo_revisions for select to lifestory_app
  using (album_id in (select a.id from lifestory.actor() u join lifestory.albums a on a.id=u.space
    where a.kind='family'));

-- The scoped caller supplies only the photo, detail, version it saw, action
-- and new value. The function supplies album, actor, time and previous value.
create function lifestory.change_photo_fact(
  p_photo uuid, p_field text, p_base integer, p_kind text, p_value text
) returns text language plpgsql security definer set search_path = '' as $$
declare
  who record;
  current_value text;
  head lifestory.photo_revisions%rowtype;
  previous integer;
  action text := p_kind;
begin
  select u.* into who from lifestory.actor() u join lifestory.albums a on a.id=u.space
    where a.kind='family' and u.authority in ('owner','organizer','contributor');
  if not found then return 'denied'; end if;
  if p_field is null or p_field not in ('title','taken','place')
    or p_kind is null or p_kind not in ('change','alternative','merge','undo')
    or p_base is null or p_base < 0 or p_value is null
    or (p_field='title' and trim(p_value)='')
    or length(p_value) > (case when p_field='taken' then 64 else 120 end)
    then return 'invalid'; end if;

  -- Lock the photo first, including before version one exists. Other fields
  -- have their own version sequences and can combine in either save order.
  select case p_field when 'title' then p.title when 'taken' then p.taken else p.place end
    into current_value from lifestory.photos p
    where p.album_id=who.space and p.id=p_photo for update;
  if not found then return 'missing'; end if;
  select * into head from lifestory.photo_revisions
    where album_id=who.space and photo_id=p_photo and field=p_field
    order by version desc limit 1;
  previous := coalesce(head.version,0);
  if p_base > previous then return 'stale'; end if;

  if action in ('merge','undo') then
    if p_base <> previous or previous=0 then return 'stale'; end if;
    if action='merge' and head.kind <> 'alternative' then return 'stale'; end if;
    if action='undo' and (head.kind='alternative' or p_value <> head.before or p_value=current_value)
      then return 'stale'; end if;
  else
    if current_value=p_value then return 'same'; end if;
    -- Only compare with unresolved alternatives. A later disagreement may
    -- legitimately repeat a value from a previously resolved discussion.
    if head.kind='alternative' and exists (
      select 1 from lifestory.photo_revisions r
       where r.album_id=who.space and r.photo_id=p_photo and r.field=p_field
         and r.kind='alternative' and r.value=p_value and r.version > coalesce((
           select max(z.version) from lifestory.photo_revisions z
            where z.album_id=who.space and z.photo_id=p_photo and z.field=p_field and z.kind <> 'alternative'
         ),0)
    ) then return 'alternative'; end if;
    if p_base <> previous or head.kind='alternative' then action := 'alternative'; end if;
  end if;

  insert into lifestory.photo_revisions
    (album_id,photo_id,field,version,based_on,kind,before,value,member_id,author)
    values (who.space,p_photo,p_field,previous+1,p_base,action,current_value,p_value,who.member,who.label);
  if action='alternative' then return 'alternative'; end if;
  if p_field='taken' then
    update lifestory.photos set taken=p_value where album_id=who.space and id=p_photo;
  elsif p_field='title' then
    update lifestory.photos set title=p_value where album_id=who.space and id=p_photo;
  else
    update lifestory.photos set place=p_value where album_id=who.space and id=p_photo;
  end if;
  return 'changed';
end $$;
revoke all on function lifestory.change_photo_fact(uuid,text,integer,text,text)
  from public, anon, authenticated, service_role;
grant execute on function lifestory.change_photo_fact(uuid,text,integer,text,text) to lifestory_app;

-- Keep the legacy workplace editor working. Once a family photo has history,
-- an older full-form save must never overwrite it outside the function.
create function lifestory.guard_photo_details() returns trigger
  language plpgsql security invoker set search_path = '' as $$
begin
  if current_user='lifestory_app' and exists (
    select 1 from lifestory.photo_revisions r where r.album_id=old.album_id and r.photo_id=old.id
  ) then
    raise exception 'Reopen this photo to edit shared details' using errcode='42501';
  end if;
  return new;
end $$;
revoke all on function lifestory.guard_photo_details()
  from public, anon, authenticated, service_role, lifestory_app;
create trigger guard_photo_details before update of title,taken,place on lifestory.photos
  for each row when ((new.title,new.taken,new.place) is distinct from (old.title,old.taken,old.place))
  execute function lifestory.guard_photo_details();
