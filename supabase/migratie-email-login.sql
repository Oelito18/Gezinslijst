-- Inloggen met e-mail en wachtwoord (in plaats van gezinscode).
-- Plak dit in Supabase > SQL Editor > New query en klik Run. Veilig om opnieuw te draaien.

-- Iedereen die een account heeft, hoort bij het gezin.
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

-- De oude gezinscode is niet meer nodig
drop function if exists public.join_family(text);
drop table if exists public.join_attempts;
drop table if exists public.family;
