-- A shared voice story may start without a picture. A later illustration is
-- independent of the speakers, subjects, and original membership attribution.
set local lock_timeout = '3s';
set local statement_timeout = '12s';

alter policy attached_at_creation on lifestory.stories with check (
  photo_id is not null or audio_mime is not null
  or album_id in (select id from lifestory.albums where kind='workplace'));

-- stamp_contribution records workplace members only. On a standalone
-- family recording, also identify the signed-in recorder. This is not
-- a speaker credit. Never derive either identity from the other.
create function lifestory.stamp_voice_recorder() returns trigger
  language plpgsql security invoker set search_path = '' as $$
begin
  if current_user='lifestory_app' and exists (
    select from lifestory.albums where id=new.album_id and kind='family'
  ) then
    select member into new.created_by from lifestory.actor() where space=new.album_id;
  end if;
  return new;
end $$;
revoke all on function lifestory.stamp_voice_recorder()
  from public, anon, authenticated, service_role, lifestory_app;
create trigger stamp_voice_recorder before insert on lifestory.stories
  for each row when (new.photo_id is null and new.audio_mime is not null)
  execute function lifestory.stamp_voice_recorder();

create table lifestory.voice_notes (
  album_id uuid not null,
  story_id uuid not null,
  photo_id uuid,
  duration_ms integer check (duration_ms > 0),
  version uuid not null default gen_random_uuid(),
  primary key (album_id,story_id),
  foreign key (album_id,story_id) references lifestory.stories(album_id,id) on delete cascade,
  foreign key (album_id,photo_id) references lifestory.photos(album_id,id)
);
create index voice_notes_by_photo on lifestory.voice_notes(album_id,photo_id);

-- Times are offsets in the audio actually shared. A typed credit remains
-- independent of people in the tree, even with an identical spelling.
create table lifestory.voice_cues (
  album_id uuid not null,
  story_id uuid not null,
  at_ms integer not null check (at_ms >= 0),
  speaker text not null check (length(speaker)<=100),
  speaker_id uuid,
  subject text not null default '' check (length(subject)<=100),
  subject_id uuid,
  primary key (album_id, story_id, at_ms),
  foreign key (album_id,story_id) references lifestory.voice_notes(album_id,story_id) on delete cascade,
  foreign key (album_id,speaker_id) references lifestory.people(album_id,id),
  foreign key (album_id,subject_id) references lifestory.people(album_id,id),
  check ((speaker_id is null and length(trim(speaker))>0) or
         (speaker_id is not null and speaker='')),
  check (subject_id is null or subject='')
);
create index cues_by_speaker on lifestory.voice_cues(album_id,speaker_id);
create index cues_by_subject on lifestory.voice_cues(album_id,subject_id);

alter table lifestory.voice_notes enable row level security;
alter table lifestory.voice_cues enable row level security;
revoke all on lifestory.voice_notes, lifestory.voice_cues
  from public, anon, authenticated, service_role, lifestory_app;
grant select, insert on lifestory.voice_notes, lifestory.voice_cues to lifestory_app;
grant update (photo_id,version) on lifestory.voice_notes to lifestory_app;
grant delete on lifestory.voice_cues to lifestory_app;

create policy hear_notes on lifestory.voice_notes for select to lifestory_app
  using (album_id in (select id from lifestory.albums where kind='family'));
create policy share_note on lifestory.voice_notes for insert to lifestory_app
  with check (
    photo_id is null
    and album_id in (select id from lifestory.albums where kind='family')
    and exists (
      select 1 from lifestory.stories s join lifestory.actor() a on s.album_id=a.space
      where (s.album_id,s.id)=(voice_notes.album_id,voice_notes.story_id)
        and s.photo_id is null and s.audio_mime is not null
        and (a.authority in ('owner','organizer') or
             (a.authority='contributor' and s.created_by=a.member))
    )
  );
create policy edit_note on lifestory.voice_notes for update to lifestory_app
  using (album_id in (select space from lifestory.actor() where authority in ('owner','organizer'))
        and album_id in (select id from lifestory.albums where kind='family'));

create policy hear_cues on lifestory.voice_cues for select to lifestory_app
  using (album_id in (select id from lifestory.albums where kind='family'));
create policy add_credit on lifestory.voice_cues for insert to lifestory_app
  with check (
    exists (
      select 1 from lifestory.voice_notes n
      join lifestory.stories s on (s.album_id,s.id)=(n.album_id,n.story_id)
      join lifestory.actor() a on n.album_id=a.space
      where (n.album_id,n.story_id)=(voice_cues.album_id,voice_cues.story_id)
        and (at_ms=0 or at_ms<n.duration_ms)
        and (a.authority in ('owner','organizer') or
             (a.authority='contributor' and s.created_by=a.member
              and at_ms=0 and speaker_id is null and subject_id is null))
    )
  );
create policy replace_credit on lifestory.voice_cues for delete to lifestory_app
  using (album_id in (select space from lifestory.actor() where authority in ('owner','organizer'))
        and album_id in (select id from lifestory.albums where kind='family'));
