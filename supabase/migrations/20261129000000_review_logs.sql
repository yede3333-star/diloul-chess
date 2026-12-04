-- Review logs (SPEC §10, §13): one row per graded answer of a spaced-repetition card, kept to tune
-- FSRS later. Append-only for players. Follows the project rule: table → RLS → policies → explicit grants.

create table public.review_logs (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  card_id text not null check (char_length(card_id) between 1 and 200),
  rating smallint not null check (rating between 1 and 4),
  elapsed_ms integer not null default 0 check (elapsed_ms >= 0),
  reviewed_at timestamptz not null default now()
);

create index review_logs_user_time on public.review_logs (user_id, reviewed_at);

alter table public.review_logs enable row level security;

create policy "review_logs: read own" on public.review_logs
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "review_logs: insert own" on public.review_logs
  for insert to authenticated with check ((select auth.uid()) = user_id);
-- No update or delete for players: logs are append-only. Deleting the account cascades.

revoke all on public.review_logs from anon;
grant select, insert on public.review_logs to authenticated;
grant select, insert, update, delete on public.review_logs to service_role;
