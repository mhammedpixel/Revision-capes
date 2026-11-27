-- Pseudos : à coller une seule fois dans Supabase (SQL Editor > New query > Run), après supabase-table.sql.
-- Chaque compte a un pseudo unique, qui permet de se connecter sans taper son adresse.
create table if not exists public.pseudos (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  pseudo text not null unique check (pseudo ~ '^[a-z0-9._-]{3,20}$')
);

alter table public.pseudos enable row level security;

create policy "lire son pseudo" on public.pseudos
  for select to authenticated using (auth.uid() = user_id);
create policy "créer son pseudo" on public.pseudos
  for insert to authenticated with check (auth.uid() = user_id);
create policy "modifier son pseudo" on public.pseudos
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

grant select, insert, update on public.pseudos to authenticated;

-- Retrouve l'adresse liée à un pseudo, pour la connexion (le mot de passe reste vérifié par Supabase).
create or replace function public.email_du_pseudo(p text) returns text
language sql stable security definer set search_path = '' as $$
  select u.email::text from public.pseudos s join auth.users u on u.id = s.user_id
  where s.pseudo = lower(trim(p));
$$;

-- Indique si un pseudo est encore libre, pour l'inscription.
create or replace function public.pseudo_libre(p text) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.pseudos where pseudo = lower(trim(p)));
$$;

revoke execute on function public.email_du_pseudo(text) from public;
revoke execute on function public.pseudo_libre(text) from public;
grant execute on function public.email_du_pseudo(text) to anon, authenticated;
grant execute on function public.pseudo_libre(text) to anon, authenticated;
