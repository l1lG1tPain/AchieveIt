-- AchieveIt — схема Supabase для синхронизации (local-first).
-- Выполните в Supabase → SQL Editor. Затем заполните .env (см. .env.example).
--
-- Каждая запись приложения (задача, событие истории, спринт, запись XP, награда, уведомление, настройки)
-- хранится как JSON-документ. Слияние на клиенте: по id, побеждает последнее изменение (ts).
-- Подробная реляционная схема для аналитики — supabase/relational-schema.draft.sql, её можно
-- наполнять из этой таблицы триггером или Edge Function, когда понадобится серверная аналитика.

create table if not exists public.achieveit_docs (
  user_id    uuid    not null default auth.uid() references auth.users on delete cascade,
  kind       text    not null check (kind in ('item','event','sprint','ledger','reward','notification','settings')),
  id         text    not null,
  data       jsonb   not null,
  ts         bigint  not null,              -- время изменения на клиенте, мс
  deleted    boolean not null default false,
  server_at  timestamptz not null default now(),
  primary key (user_id, kind, id)
);
create index if not exists achieveit_docs_ts on public.achieveit_docs (user_id, ts);

alter table public.achieveit_docs enable row level security;

drop policy if exists own_docs on public.achieveit_docs;
create policy own_docs on public.achieveit_docs
  for all using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- одна запись не больше 256 КБ
alter table public.achieveit_docs drop constraint if exists achieveit_docs_size;
alter table public.achieveit_docs add constraint achieveit_docs_size check (octet_length(data::text) <= 262144);

-- попытки входа через Telegram: доступ только у Edge Function (service role)
create table if not exists public.achieveit_tg_logins (
  id          text primary key,
  secret_hash text not null,
  code        text,                          -- хэш кода из бота
  attempts    int  not null default 0,
  status      text not null default 'wait',
  tg_id       bigint,
  name        text,
  created_at  timestamptz not null default now()
);
alter table public.achieveit_tg_logins enable row level security;
revoke all on public.achieveit_tg_logins from anon, authenticated;

create or replace function public.achieveit_touch() returns trigger language plpgsql set search_path = '' as $$
begin new.server_at := now(); return new; end $$;
drop trigger if exists achieveit_touch on public.achieveit_docs;
create trigger achieveit_touch before insert or update on public.achieveit_docs
  for each row execute function public.achieveit_touch();
