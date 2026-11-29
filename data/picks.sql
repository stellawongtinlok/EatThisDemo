-- The one table the app writes to. Run once in the database's SQL editor.
create table if not exists public.picks (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  request_id  uuid not null unique,
  visitor     text,
  ask         text not null,
  tags        text[] not null default '{}',
  cuisines    text[] not null default '{}',
  area        text,
  party       int,
  day         int,
  minutes     int,
  shown       text[] not null,
  choice      text not null,
  position    int,
  source      text,
  memory_on   boolean,
  memory_changed boolean,  -- did the memory change which three were shown?
  memory_hits int          -- how many eligible restaurants had earlier picks
);

-- Locked to the server's secret key: no public reading or writing.
alter table public.picks enable row level security;

create index if not exists picks_tags_idx on public.picks using gin (tags);

-- Optional one-question feedback, one answer per browser.
create table if not exists public.feedback (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  visitor     text,
  answer      text not null,
  comment     text
);

alter table public.feedback enable row level security;
