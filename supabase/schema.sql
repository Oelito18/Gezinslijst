-- Gezinslijst: database voor de boodschappen-app
-- Plak dit hele bestand in Supabase > SQL Editor > New query, en klik Run.
-- Je kunt het veilig opnieuw draaien.

-- 1. Leden (iedereen met een account) ---------------------------------------------------
create table if not exists public.members (
  user_id uuid primary key,
  joined_at timestamptz not null default now()
);

alter table public.members enable row level security;
-- Geen policies: alleen via de functies hieronder te gebruiken.

create or replace function public.is_member()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.members where user_id = auth.uid());
$$;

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

-- 5. Accounts automatisch aan het gezin koppelen
-- Accounts maak je zelf aan in Supabase (zelf aanmelden staat uit).
create or replace function public.add_member()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  insert into public.members (user_id) values (new.id) on conflict do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.add_member();

-- Accounts die al bestaan meteen toevoegen
insert into public.members (user_id)
select id from auth.users on conflict do nothing;

-- Als een account verwijderd wordt, verdwijnt het ook uit het gezin
create or replace function public.remove_member()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  delete from public.members where user_id = old.id;
  return old;
end;
$$;

drop trigger if exists on_auth_user_deleted on auth.users;
create trigger on_auth_user_deleted
  after delete on auth.users
  for each row execute function public.remove_member();

