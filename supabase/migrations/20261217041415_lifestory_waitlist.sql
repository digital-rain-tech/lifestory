-- The app can request, confirm and cancel a signup, never read the mailing list.
-- These tables are separate from the family album and inaccessible through the Data API.
create table lifestory.waitlist (
  email text primary key check (email=lower(trim(email)) and length(email) between 3 and 254),
  requested_at timestamptz not null default now(),
  confirm_hash text unique check (confirm_hash ~ '^[a-f0-9]{64}$'),
  cancel_hash text not null unique check (cancel_hash ~ '^[a-f0-9]{64}$'),
  confirmed_at timestamptz,
  consent_version text not null default 'launch-2026-12',
  check ((confirmed_at is null) = (confirm_hash is not null))
);
create index waitlist_unconfirmed on lifestory.waitlist(requested_at) where confirmed_at is null;
create table lifestory.signup_limits (
  window_start timestamptz not null,
  fingerprint text not null,
  attempts integer not null default 1,
  primary key (window_start, fingerprint)
);
alter table lifestory.waitlist enable row level security;
alter table lifestory.signup_limits enable row level security;
revoke all on table lifestory.waitlist, lifestory.signup_limits
  from public, anon, authenticated, service_role, lifestory_app;

-- Only the functions' owner can modify the tables. No dynamic SQL or user-provided object names.
create function lifestory.request_signup(address text, confirm_digest text, cancel_digest text, visitor text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  window_time timestamptz := date_trunc('hour',now(),'UTC');
  used integer;
begin
  if visitor is null or visitor !~ '^[a-f0-9]{64}$' or confirm_digest is null or cancel_digest is null or
    address is null or address !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' then return false; end if;

  delete from lifestory.signup_limits where window_start < window_time - interval '1 day';
  delete from lifestory.waitlist where confirmed_at is null and requested_at < now() - interval '7 days';

  insert into lifestory.signup_limits(window_start,fingerprint) values (window_time,visitor)
    on conflict (window_start,fingerprint) do update set attempts=lifestory.signup_limits.attempts+1
    returning attempts into used;
  if used>5 then return false; end if;

  -- Serialize the small launch sender's budget before deciding whether a new mail is due.
  insert into lifestory.signup_limits(window_start,fingerprint,attempts) values (window_time,'total',0)
    on conflict (window_start,fingerprint) do update set attempts=lifestory.signup_limits.attempts
    returning attempts into used;
  if used>=80 then return false; end if;
  insert into lifestory.waitlist(email,confirm_hash,cancel_hash)
    values (lower(trim(address)),confirm_digest,cancel_digest)
    on conflict (email) do update set requested_at=now(), confirm_hash=excluded.confirm_hash, cancel_hash=excluded.cancel_hash
    where lifestory.waitlist.confirmed_at is null and lifestory.waitlist.requested_at < now() - interval '15 minutes';
  if not found then return false; end if;
  update lifestory.signup_limits set attempts=attempts+1 where window_start=window_time and fingerprint='total';
  return true;
end;
$$;
create function lifestory.confirm_signup(token_hash text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update lifestory.waitlist set confirmed_at=now(), confirm_hash=null
    where confirm_hash=token_hash and confirmed_at is null and requested_at > now() - interval '48 hours';
  return found;
end;
$$;
create function lifestory.cancel_signup(token_hash text)
returns void language sql security definer set search_path = '' as $$
  delete from lifestory.waitlist where cancel_hash=token_hash;
$$;
-- If the provider rejects a message, free only that particular pending request for a retry.
create function lifestory.failed_signup(token_hash text)
returns void language sql security definer set search_path = '' as $$
  delete from lifestory.waitlist where confirm_hash=token_hash and confirmed_at is null;
$$;

revoke all on function lifestory.request_signup(text,text,text,text), lifestory.confirm_signup(text),
  lifestory.cancel_signup(text), lifestory.failed_signup(text) from public, anon, authenticated, service_role;
grant execute on function lifestory.request_signup(text,text,text,text), lifestory.confirm_signup(text),
  lifestory.cancel_signup(text), lifestory.failed_signup(text) to lifestory_app;
