-- Only a transaction with an explicit server-verified scope may use the
-- album policies. PostgreSQL can return NULL on a new pooled connection and
-- an empty string after SET LOCAL ends. Neither grants owner permissions.
create or replace function lifestory.actor()
returns table(space uuid, member uuid, authority text, label text)
language sql stable security definer set search_path = '' as $$
  with scope as (select nullif(current_setting('lifestory.scope',true),'') as val)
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
revoke all on function lifestory.actor() from public, anon, authenticated, service_role;
grant execute on function lifestory.actor() to lifestory_app;
