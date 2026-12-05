-- Необязательная заготовка схемы каталога для будущего этапа.
-- Выполнять только после настройки проекта Supabase и проверки модели данных.
create extension if not exists pgcrypto;

create table if not exists public.people (
  id uuid primary key default gen_random_uuid(),
  display_name text not null,
  ticker text not null unique,
  public_role text,
  biography text,
  photo_url text,
  status_note text,
  verified_at date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  display_name text not null,
  ticker text unique,
  organization_type text,
  description text,
  website_url text,
  verified_at date,
  created_at timestamptz not null default now()
);

create table if not exists public.sources (
  id uuid primary key default gen_random_uuid(),
  person_id uuid references public.people(id) on delete cascade,
  organization_id uuid references public.organizations(id) on delete cascade,
  source_url text not null,
  source_title text,
  checked_at date not null default current_date,
  note text,
  constraint source_has_subject check (person_id is not null or organization_id is not null)
);

alter table public.people enable row level security;
alter table public.organizations enable row level security;
alter table public.sources enable row level security;

drop policy if exists "public read people" on public.people;
create policy "public read people" on public.people for select using (true);
drop policy if exists "public read organizations" on public.organizations;
create policy "public read organizations" on public.organizations for select using (true);
drop policy if exists "public read sources" on public.sources;
create policy "public read sources" on public.sources for select using (true);

-- Запись и редактирование оставлены закрытыми до создания проверенного редакторского процесса.


-- Законопроекты и общественные голоса.
-- Публиковать реальные инициативы следует только с названием, текстом,
-- автором/органом, датами и ссылками на первоисточники.
create table if not exists public.bills (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  title text not null,
  summary text,
  source_url text,
  status text not null default 'draft',
  published_at timestamptz,
  closes_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.bill_votes (
  id uuid primary key default gen_random_uuid(),
  bill_id uuid not null references public.bills(id) on delete cascade,
  choice text not null check (choice in ('support', 'oppose', 'abstain')),
  voter_key_hash text not null,
  created_at timestamptz not null default now(),
  unique (bill_id, voter_key_hash)
);

alter table public.bills enable row level security;
alter table public.bill_votes enable row level security;

drop policy if exists "public read published bills" on public.bills;
create policy "public read published bills" on public.bills
  for select using (status = 'published');

-- Голосование закрыто для прямой записи из браузера.
-- Перед запуском публичного голосования добавьте серверную функцию/API,
-- проверку повторных голосов, защиту от ботов, rate limits и политику приватности.
-- Не открывайте INSERT для anon без такой защиты.
