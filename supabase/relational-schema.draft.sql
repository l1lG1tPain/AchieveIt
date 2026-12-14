-- AchieveIt — схема Postgres для Supabase (черновик, под правила из PRODUCT.md)
-- Каждая таблица защищена RLS: пользователь видит только свои строки.

create type item_kind    as enum ('task','meeting','reminder');
create type timer_mode   as enum ('free','timer','until');
create type item_status  as enum ('planned','in_progress','paused','done','failed','moved');
create type felt_level   as enum ('easier','same','harder');

create table profiles (
  id uuid primary key references auth.users on delete cascade,
  username text unique,
  display_name text,
  avatar_url text,
  tz text not null default 'Asia/Tashkent',
  week_start smallint not null default 1,          -- 1 = понедельник
  theme text not null default 'dark',              -- dark | light | auto
  accent text not null default '#FF4D62',
  glass_enabled boolean not null default true,
  app_icon text not null default 'warm',
  quiet_from time default '23:00', quiet_to time default '08:00',
  default_timer_min int not null default 50,
  xp_total int not null default 0,
  coins int not null default 0,
  streak_days int not null default 0,
  streak_freezes_left smallint not null default 1,
  created_at timestamptz not null default now()
);

create table tags (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles on delete cascade,  -- null = системный тег
  name text not null check (name !~ '^#'),             -- «#» в начале отбрасывается до вставки
  color text
);
create unique index tags_unique_name on tags (coalesce(user_id,'00000000-0000-0000-0000-000000000000'), lower(name));

create table meeting_types (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles on delete cascade,  -- null = системный (Daily, 1-2-1, PBR…)
  name text not null, default_min int, hint text
);
create unique index meeting_types_unique_name on meeting_types (coalesce(user_id,'00000000-0000-0000-0000-000000000000'), lower(name));

create table categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles on delete cascade,
  name text not null, color text
);
create unique index categories_unique_name on categories (coalesce(user_id,'00000000-0000-0000-0000-000000000000'), lower(name));

create table sprints (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles on delete cascade,
  name text not null,
  start_date date not null,
  length_weeks smallint not null check (length_weeks in (2,3,4)),
  end_date date generated always as (start_date + (length_weeks*7 - 1)) stored,
  goal_pct smallint not null default 80 check (goal_pct in (70,80,90,100)),
  finished_at timestamptz,
  result_pct numeric(5,2),
  bonus_xp int
);
-- одновременно активен только один спринт
create unique index one_active_sprint on sprints(user_id) where finished_at is null;

create table items (
  id uuid primary key default gen_random_uuid(),
  client_id text not null,                 -- id, созданный офлайн на устройстве (для слияния)
  user_id uuid not null references profiles on delete cascade,
  kind item_kind not null,
  title text not null,
  description text,
  date date, start_time time, end_time time,
  timer_mode timer_mode, duration_min int, deadline_at timestamptz,
  difficulty smallint check (difficulty between 1 and 5),
  meeting_type_id uuid references meeting_types,
  category_id uuid references categories,
  link text, participants text[],
  repeat_rule text,                        -- RRULE
  reminders int[] default '{10}',          -- минуты до начала: 0,10,60,1440
  sprint_id uuid references sprints,       -- подставляется по date
  status item_status not null default 'planned',
  moved_count int not null default 0,
  planned_min int, actual_min int,
  felt felt_level, note text, proof text,
  xp_awarded int not null default 0,
  updated_at timestamptz not null default now(),
  unique (user_id, client_id)
);

create table item_tags (item_id uuid references items on delete cascade, tag_id uuid references tags on delete cascade, primary key (item_id, tag_id));

create table subtasks (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references items on delete cascade,
  title text not null, done boolean not null default false, position int
);

-- История: каждое событие задачи
create table item_events (
  id bigserial primary key,
  item_id uuid not null references items on delete cascade,
  user_id uuid not null references profiles on delete cascade,
  type text not null,  -- created|edited|started|paused|resumed|time_added|overtime_started|moved_auto|moved_manual|failed|done
  at timestamptz not null default now(),
  payload jsonb        -- {minutes}, {reason_text, reason_chips[]}, {felt, note, proof, xp}, {from_date,to_date}
);

create table xp_ledger (
  id bigserial primary key,
  user_id uuid not null references profiles on delete cascade,
  source text not null,   -- task|focus|on_time|meeting|reminder|note|estimate|break|day|week|sprint|month|import
  item_id uuid references items, sprint_id uuid references sprints,
  xp int not null, coins int not null default 0, multiplier numeric(3,2) default 1,
  at timestamptz not null default now()
);

create table titles_earned (user_id uuid references profiles on delete cascade, track text, tier text, earned_at timestamptz default now(), primary key (user_id, track, tier));

create table custom_rewards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles on delete cascade,
  title text not null, cost_coins int not null, claimed_at timestamptz
);

create table notifications (
  id bigserial primary key,
  user_id uuid not null references profiles on delete cascade,
  kind text not null,  -- reminder|reward|tip|sprint
  title text not null, body text, actions jsonb, read_at timestamptz, created_at timestamptz default now()
);

-- RLS (повторить для каждой таблицы с user_id)
alter table items enable row level security;
create policy own_items on items for all using (user_id = auth.uid()) with check (user_id = auth.uid());
