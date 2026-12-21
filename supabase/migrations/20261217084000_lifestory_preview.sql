-- The demo has no account, album membership or marketing consent. The address
-- goes to the mail provider. Only digests and a fixed return choice reach SQL.
create table lifestory.preview_links (
  token_hash text primary key check (token_hash ~ '^[a-f0-9]{64}$'),
  recipient_hash text not null check (recipient_hash ~ '^[a-f0-9]{64}$'),
  destination text not null check (destination in ('demo','tree','keeper','faces')),
  expires_at timestamptz not null default (now() + interval '15 minutes')
);
alter table lifestory.preview_links enable row level security;
revoke all on table lifestory.preview_links from public, anon, authenticated, service_role, lifestory_app;

create function lifestory.request_preview(
  token_digest text, visitor text, recipient text, choice text
) returns boolean language plpgsql security definer set search_path = '' as $$
declare
  window_time timestamptz := date_trunc('hour', now(), 'UTC');
  used integer;
begin
  if token_digest is null or token_digest !~ '^[a-f0-9]{64}$' or
     visitor is null or visitor !~ '^[a-f0-9]{64}$' or
     recipient is null or recipient !~ '^[a-f0-9]{64}$' or
     choice is null or choice not in ('demo','tree','keeper','faces') then
    return false;
  end if;

  delete from lifestory.preview_links where expires_at <= now();
  delete from lifestory.signup_limits where window_start < window_time - interval '1 day';

  insert into lifestory.signup_limits(window_start,fingerprint) values (window_time,'preview-ip-' || visitor)
    on conflict (window_start,fingerprint) do update set attempts=lifestory.signup_limits.attempts+1
    returning attempts into used;
  if used > 5 then return false; end if;

  -- Serialize reservations per recipient before checking the resend interval.
  insert into lifestory.signup_limits(window_start,fingerprint,attempts)
    values (window_time,'preview-to-' || recipient,0)
    on conflict (window_start,fingerprint) do update set attempts=lifestory.signup_limits.attempts
    returning attempts into used;
  if used >= 3 or exists (
    select 1 from lifestory.preview_links
    where recipient_hash=recipient and expires_at > now() + interval '14 minutes'
  ) then return false; end if;

  -- The same sender budget applies to launch confirmations and demo links.
  insert into lifestory.signup_limits(window_start,fingerprint,attempts)
    values (window_time,'total',0)
    on conflict (window_start,fingerprint) do update set attempts=lifestory.signup_limits.attempts
    returning attempts into used;
  if used >= 80 then return false; end if;

  insert into lifestory.preview_links(token_hash,recipient_hash,destination)
    values (token_digest,recipient,choice);
  update lifestory.signup_limits set attempts=attempts+1
    where window_start=window_time and fingerprint in ('total','preview-to-' || recipient);
  return true;
end;
$$;

-- One DELETE arbitrates simultaneous taps. The same operation discards a
-- reservation if delivery fails, without looking up an email address.
create function lifestory.consume_preview(token_digest text)
returns text language sql security definer set search_path = '' as $$
  delete from lifestory.preview_links where token_hash=token_digest
    returning case when expires_at > now() then destination end;
$$;

revoke all on function lifestory.request_preview(text,text,text,text), lifestory.consume_preview(text)
  from public, anon, authenticated, service_role;
grant execute on function lifestory.request_preview(text,text,text,text), lifestory.consume_preview(text)
  to lifestory_app;
