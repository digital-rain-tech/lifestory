-- The original album remains the default for the existing restricted server login.
-- Additional albums belong to its owner. No Supabase Data API users gain access.
alter table lifestory.albums
  alter column principal drop not null,
  add column owner_album uuid references lifestory.albums(id),
  add column kind text not null default 'family' check (kind in ('family','workplace')),
  add column dedication text not null default '' check (length(dedication)<=600),
  add constraint one_owner check (num_nonnulls(principal,owner_album)=1);
create index albums_by_owner on lifestory.albums (owner_album);

-- A person in a photograph and a person with sign-in rights are separate records.
-- Only one of a pending invitation and a member return code may be active.
create table lifestory.memberships (
  id uuid primary key default gen_random_uuid(),
  album_id uuid not null references lifestory.albums(id),
  label text not null check (length(trim(label)) between 1 and 100),
  authority text not null check (authority in ('organizer','contributor','viewer')),
  invite_hash text unique check (invite_hash ~ '^[a-f0-9]{64}$'),
  expires_at timestamptz,
  joined_at timestamptz,
  login_hash text unique check (login_hash ~ '^[a-f0-9]{64}$'),
  created_at timestamptz not null default now(),
  unique(album_id,id),
  check ((invite_hash is null)=(expires_at is null)),
  check ((login_hash is null)=(joined_at is null)),
  check (num_nonnulls(invite_hash,login_hash)=1)
);
create table lifestory.member_devices (
  device_hash text primary key check (device_hash ~ '^[a-f0-9]{64}$'),
  member_id uuid not null references lifestory.memberships(id) on delete cascade,
  expires_at timestamptz not null
);
create index devices_by_member on lifestory.member_devices(member_id);
create index devices_expiry on lifestory.member_devices(expires_at);
alter table lifestory.memberships enable row level security;
alter table lifestory.member_devices enable row level security;
revoke all on lifestory.memberships,lifestory.member_devices
  from public, anon, authenticated, service_role, lifestory_app;

-- The web server verifies the existing owner cookie before using an owner scope.
-- A member scope is a digest of a random device secret, never a caller's album ID.
-- set_config(..., true) lasts for exactly one transaction on the pooled connection.
create function lifestory.actor()
returns table(space uuid, member uuid, authority text, label text)
language sql stable security definer set search_path = '' as $$
  with scope as (select coalesce(nullif(current_setting('lifestory.scope',true),''),'owner') as val)
  select a.id,null::uuid,'owner'::text,'Owner'::text
    from lifestory.albums a,scope s
    where (s.val='owner' and a.principal='lifestory_app')
       or (s.val='owner:'||a.id::text and
          (a.principal='lifestory_app' or
           a.owner_album=(select id from lifestory.albums where principal='lifestory_app')))
  union all
  select m.album_id,m.id,m.authority,m.label
    from lifestory.member_devices d
    join lifestory.memberships m on m.id=d.member_id,scope s
   where s.val like 'member:%' and d.device_hash=substr(s.val,8)
     and d.expires_at>now() and m.joined_at is not null
$$;
alter policy own_album on lifestory.albums using (id=(select space from lifestory.actor()));

-- These functions expose only display fields, never a credential or digest.
create function lifestory.my_albums()
returns table(id uuid,title text,kind text)
language sql stable security definer set search_path = '' as $$
  select a.id,a.title,a.kind from lifestory.albums a,lifestory.actor() u
   where a.id=u.space or (u.authority='owner' and
     (a.principal='lifestory_app' or a.owner_album=(select root.id from lifestory.albums root where root.principal='lifestory_app')))
   order by a.created_at,a.id
$$;
create function lifestory.new_album(album_name text, purpose text, message text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare result uuid;
begin
  if not exists(select 1 from lifestory.actor() where authority='owner') then return null; end if;
  insert into lifestory.albums(title,kind,dedication,owner_album)
    select album_name,purpose,message,id from lifestory.albums where principal='lifestory_app'
    returning id into result;
  return result;
end $$;
create function lifestory.album_members()
returns table(id uuid,label text,authority text,joined_at timestamptz,expires_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select m.id,m.label,m.authority,m.joined_at,m.expires_at
    from lifestory.memberships m,lifestory.actor() u
   where m.album_id=u.space and u.authority in ('owner','organizer')
   order by m.created_at desc
$$;
create function lifestory.invite_member(who text, level_name text, token_digest text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare result uuid;
begin
  insert into lifestory.memberships(album_id,label,authority,invite_hash,expires_at)
    select space,who,level_name,token_digest,now()+interval '7 days' from lifestory.actor()
     where authority='owner' or (authority='organizer' and level_name in ('contributor','viewer'))
    returning id into result;
  return result;
end $$;
create function lifestory.remove_member(target uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  delete from lifestory.memberships m using lifestory.actor() u
   where m.album_id=u.space and m.id=target
     and (u.authority='owner' or (u.authority='organizer' and m.authority in ('viewer','contributor')));
  return found;
end $$;
create function lifestory.inspect_invite(token_digest text)
returns table(title text,kind text,label text,authority text)
language sql stable security definer set search_path = '' as $$
  select a.title,a.kind,m.label,m.authority from lifestory.memberships m
    join lifestory.albums a on a.id=m.album_id
   where m.invite_hash=token_digest and m.expires_at>now()
$$;
-- Accept once, or sign in on another device with the member's independent return code.
create function lifestory.open_device(token_digest text, new_login_digest text, device_digest text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare target uuid;
begin
  if new_login_digest is not null then
    update lifestory.memberships set joined_at=now(),invite_hash=null,expires_at=null,login_hash=new_login_digest
      where invite_hash=token_digest and expires_at>now() returning id into target;
  else
    select id into target from lifestory.memberships where login_hash=token_digest for share;
  end if;
  if target is null then return false; end if;
  delete from lifestory.member_devices where expires_at<=now();
  insert into lifestory.member_devices(device_hash,member_id,expires_at)
    values(device_digest,target,now()+interval '14 days');
  return true;
end $$;
create function lifestory.close_device(device_digest text)
returns void language sql security definer set search_path = '' as $$
  delete from lifestory.member_devices where device_hash=device_digest
$$;

-- One-question guests never receive membership or general read access.
create function lifestory.open_question(token_digest text)
returns table(album_id uuid,id uuid,title text,place text,taken text,prompt text,x float8,y float8,name text)
language sql stable security definer set search_path = '' as $$
  select p.album_id,p.id,p.title,p.place,p.taken,q.prompt,m.x,m.y,n.name
    from lifestory.questions q
    join lifestory.albums a on a.id=q.album_id
    join lifestory.photos p on (p.album_id,p.id)=(q.album_id,q.photo_id)
    left join lifestory.markers m on (m.album_id,m.photo_id,m.id)=(q.album_id,q.photo_id,q.marker_id)
    left join lifestory.people n on (n.album_id,n.id)=(m.album_id,m.person_id)
   where q.invite_hash=token_digest and q.expires_at>now()
     and (a.principal='lifestory_app' or a.owner_album=(select root.id from lifestory.albums root where root.principal='lifestory_app'))
$$;
create function lifestory.reply_once(token_digest text,story_id uuid,speaker text,reply text,media_type text,media_bytes integer,checksum text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare target lifestory.questions%rowtype;
begin
  update lifestory.questions q set invite_hash=null,expires_at=null
   where q.invite_hash=token_digest and q.expires_at>now()
     and q.album_id=(select album_id from lifestory.open_question(token_digest))
   returning * into target;
  if not found then return null; end if;
  insert into lifestory.stories(album_id,photo_id,id,marker_id,question_id,narrator,body,audio_mime,audio_bytes,audio_sha256)
    values(target.album_id,target.photo_id,story_id,target.marker_id,target.id,speaker,reply,media_type,media_bytes,checksum);
  return target.album_id;
end $$;

-- Restrict every new entry point, including default grants on managed databases.
do $privileges$
declare sig regprocedure;
begin
  for sig in select oid::regprocedure from pg_proc
     where pronamespace='lifestory'::regnamespace and proname in
        ('actor','my_albums','new_album','album_members','invite_member','remove_member',
         'inspect_invite','open_device','close_device','open_question','reply_once')
  loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role',sig);
    execute format('grant execute on function %s to lifestory_app',sig);
  end loop;
end $privileges$;

-- The existing family policies enforce album isolation. These additional policies
-- restrict write operations even if an application control is bypassed.
do $policies$
declare tab text;
begin
  foreach tab in array array['photos','people','markers','questions','stories','relationships','clips','clip_tags']
  loop
    execute format('create policy editor_update on lifestory.%I as restrictive for update to lifestory_app
        using ((select authority from lifestory.actor()) in (''owner'',''organizer''))',tab);
    execute format('create policy editor_delete on lifestory.%I as restrictive for delete to lifestory_app
        using ((select authority from lifestory.actor()) in (''owner'',''organizer''))',tab);
    execute format('create policy allowed_add on lifestory.%I as restrictive for insert to lifestory_app
        with check ((select authority from lifestory.actor()) in (''owner'',''organizer''%s))',
        tab,case when tab in ('photos','stories','clips','clip_tags') then ',''contributor''' else '' end);
  end loop;
end $policies$;
create policy editor_questions on lifestory.questions as restrictive for select to lifestory_app
  using ((select authority from lifestory.actor()) in ('owner','organizer'));
create policy reply_as_editor on lifestory.stories as restrictive for insert to lifestory_app
  with check (question_id is null or (select authority from lifestory.actor()) in ('owner','organizer'));
