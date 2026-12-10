-- Gezinslijst: database voor de boodschappen-app
-- Plak dit hele bestand in Supabase > SQL Editor > New query, en klik Run.
-- Je kunt het veilig opnieuw draaien.

-- 1. Gezinscode en leden ---------------------------------------------------
create table if not exists public.family (
  id int primary key default 1 check (id = 1),
  code_hash text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.members (
  user_id uuid primary key,
  joined_at timestamptz not null default now()
);

create table if not exists public.join_attempts (
  user_id uuid not null,
  at timestamptz not null default now()
);

alter table public.family enable row level security;
alter table public.members enable row level security;
alter table public.join_attempts enable row level security;
-- Geen policies: deze tabellen zijn alleen via de functies hieronder te gebruiken.

create or replace function public.is_member()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.members where user_id = auth.uid());
$$;

-- Eerste keer: stelt de gezinscode in. Daarna: controleert de code.
create or replace function public.join_family(code text)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  h text := encode(sha256(convert_to(lower(trim(code)), 'UTF8')), 'hex');
  existing text;
begin
  if auth.uid() is null then
    return 'no_session';
  end if;
  if length(trim(code)) < 6 then
    return 'too_short';
  end if;
  if (select count(*) from public.join_attempts
      where user_id = auth.uid() and at > now() - interval '1 hour') >= 10 then
    return 'too_many';
  end if;

  select code_hash into existing from public.family where id = 1;
  if existing is null then
    insert into public.family (id, code_hash) values (1, h);
    insert into public.members (user_id) values (auth.uid()) on conflict do nothing;
    return 'created';
  elsif existing = h then
    insert into public.members (user_id) values (auth.uid()) on conflict do nothing;
    return 'joined';
  else
    insert into public.join_attempts (user_id) values (auth.uid());
    return 'wrong';
  end if;
end;
$$;

revoke all on function public.join_family(text) from public;
grant execute on function public.join_family(text) to authenticated;
grant execute on function public.is_member() to authenticated;

-- 2. De gegevens ---------------------------------------------------------------
create table if not exists public.lists (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  emoji text not null default '',
  kind text not null default 'shop' check (kind in ('shop', 'tasks', 'staples')),
  target_list_id uuid references public.lists(id) on delete set null,
  pinned boolean not null default false,
  sort double precision not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references public.lists(id) on delete cascade,
  name text not null,
  emoji text not null default '',
  sort double precision not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.items (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references public.lists(id) on delete cascade,
  category_id uuid references public.categories(id) on delete set null,
  text text not null,
  done boolean not null default false,
  done_at timestamptz,
  assignee text,
  source text,
  sort double precision not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.recipes (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  grp text not null default 'Overig',
  nightshade text not null default 'auto' check (nightshade in ('auto', 'ja', 'nee')),
  side text not null default '',
  ingredients text not null default '',
  notes text not null default '',
  url text not null default '',
  planned boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.people (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  sort double precision not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists items_list_idx on public.items(list_id);
create index if not exists categories_list_idx on public.categories(list_id);

-- 3. Alleen gezinsleden mogen lezen en schrijven ---------------------------
do $$
declare t text;
begin
  foreach t in array array['lists', 'categories', 'items', 'recipes', 'people'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "gezin" on public.%I', t);
    execute format('create policy "gezin" on public.%I for all to authenticated using (public.is_member()) with check (public.is_member())', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

-- 4. Live meekijken (realtime) aanzetten ----------------------------------
do $$
declare t text;
begin
  foreach t in array array['lists', 'categories', 'items', 'recipes', 'people'] loop
    if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
       and not exists (select 1 from pg_publication_tables
                       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- Klaar. Vergeten welke code je gekozen had? Draai dan:
--   delete from public.family;
-- en kies in de app een nieuwe code (bestaande telefoons moeten opnieuw inloggen).
