-- À coller une seule fois dans Supabase : SQL Editor > New query > Run.
-- Une ligne par compte, qui contient toute la progression du site.
create table if not exists public.progression (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.progression enable row level security;

-- Chacun ne voit et ne modifie que sa propre ligne.
create policy "lire sa progression" on public.progression
  for select to authenticated using (auth.uid() = user_id);
create policy "créer sa progression" on public.progression
  for insert to authenticated with check (auth.uid() = user_id);
create policy "modifier sa progression" on public.progression
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Droits d'accès de l'API (nécessaires sur les projets récents, sinon erreur 403).
grant usage on schema public to authenticated;
grant select, insert, update on public.progression to authenticated;
