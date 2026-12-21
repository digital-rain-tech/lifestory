-- Let workplace members leave a message that is not attached to a photo, and
-- let a question link say which album it is from and when it expires.
-- Both changes are additive. An older app version keeps working.
set local lock_timeout = '3s';
set local statement_timeout = '12s';

-- Family albums keep every new story on a photo. In a workplace farewell a
-- message can stand alone, like a line in a card. A story without a photo still
-- cannot carry a tag or a question (detached_story_has_no_tags), and the
-- existing insert policies still limit who can add one.
alter policy attached_at_creation on lifestory.stories with check (
  photo_id is not null
  or album_id in (select id from lifestory.albums where kind = 'workplace'));

-- The guest answer page shows the album title, whether it is a family or
-- workplace album, and the link's expiry. It returns nothing for an unknown,
-- used or expired link, under the same conditions as open_question.
create function lifestory.question_details(token_digest text)
returns table(album text, kind text, expires_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select a.title,a.kind,q.expires_at
    from lifestory.questions q
    join lifestory.albums a on a.id=q.album_id
   where q.invite_hash=token_digest and q.expires_at>now()
     and (a.principal='lifestory_app' or a.owner_album=(select root.id from lifestory.albums root where root.principal='lifestory_app'))
$$;
revoke all on function lifestory.question_details(text)
  from public, anon, authenticated, service_role;
grant execute on function lifestory.question_details(text) to lifestory_app;
