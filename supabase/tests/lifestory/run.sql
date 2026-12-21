\set ON_ERROR_STOP on
begin;
set local lock_timeout='2s';
set local statement_timeout='5s';
set local idle_in_transaction_session_timeout='10s';
\if :{?rehearse}
\ir ../../migrations/20261217031028_lifestory_album.sql
\endif
\ir check.sql
rollback;
