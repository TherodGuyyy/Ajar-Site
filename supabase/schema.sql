-- Ajar email alerts: run this once in Supabase (SQL Editor > New query > paste > Run).
-- Plain words: one small table holds the email of each person who said yes to alerts.
-- Row Level Security (RLS) means each signed-in person can only see and change their own row.

create table if not exists public.subscriptions (
  user_id           uuid primary key references auth.users (id) on delete cascade,
  email             text not null,
  fields            text[] not null default '{}',
  consented_at      timestamptz not null default now(),
  unsubscribe_token uuid not null default gen_random_uuid(),
  last_emailed_at   timestamptz,
  constraint fields_known check (fields <@ array[
    'Customer support', 'Admin and assistant', 'Writing and content', 'Data and AI review',
    'Web3 and crypto', 'Software and tech', 'Other roles'
  ]::text[])
);

alter table public.subscriptions enable row level security;

drop policy if exists "read own row" on public.subscriptions;
drop policy if exists "add own row" on public.subscriptions;
drop policy if exists "change own row" on public.subscriptions;
drop policy if exists "delete own row" on public.subscriptions;

create policy "read own row" on public.subscriptions
  for select to authenticated using (auth.uid() = user_id);
create policy "add own row" on public.subscriptions
  for insert to authenticated
  with check (auth.uid() = user_id and email = (auth.jwt() ->> 'email'));
create policy "change own row" on public.subscriptions
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "delete own row" on public.subscriptions
  for delete to authenticated using (auth.uid() = user_id);

-- Column-level permissions: a person can never edit the mailing bookkeeping or the token.
revoke all on public.subscriptions from anon, authenticated;
grant select (user_id, email, fields, consented_at) on public.subscriptions to authenticated;
grant insert (user_id, email, fields, consented_at) on public.subscriptions to authenticated;
grant update (fields) on public.subscriptions to authenticated;
grant delete on public.subscriptions to authenticated;

-- The unsubscribe link in every email works without signing in. The secret token in the link
-- proves the email owner clicked it. It deletes the row, so no details are kept.
create or replace function public.unsubscribe(token uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare removed integer;
begin
  delete from public.subscriptions where unsubscribe_token = token;
  get diagnostics removed = row_count;
  return removed > 0;
end $$;

revoke all on function public.unsubscribe(uuid) from public;
grant execute on function public.unsubscribe(uuid) to anon, authenticated;
