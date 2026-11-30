-- On sort ? : tables et règles d'accès.
-- À coller dans Supabase > SQL Editor, puis « Run ». Peut être relancé sans risque.

-- 1. Les membres du duo (seules ces adresses peuvent lire et écrire)
create table if not exists public.members (
  email text primary key,
  name  text not null
);
alter table public.members enable row level security;

create or replace function public.me()
returns text language sql stable
as $$ select lower(coalesce(auth.jwt() ->> 'email', '')) $$;

create or replace function public.is_member()
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.members m where lower(m.email) = public.me()) $$;

revoke all on function public.is_member() from public;
grant execute on function public.me() to authenticated;
grant execute on function public.is_member() to authenticated;

drop policy if exists "membres lisent membres" on public.members;
create policy "membres lisent membres" on public.members
  for select to authenticated using (public.is_member());

-- 2. Les swipes : chacun lit tout, chacun n'écrit que les siens
create table if not exists public.swipes (
  email       text not null default public.me(),
  activity_id text not null,
  v           smallint not null check (v in (-1, 1)),
  at          timestamptz not null default now(),
  primary key (email, activity_id)
);
alter table public.swipes enable row level security;
drop policy if exists "swipes lecture" on public.swipes;
drop policy if exists "swipes ajout" on public.swipes;
drop policy if exists "swipes modif" on public.swipes;
drop policy if exists "swipes suppression" on public.swipes;
create policy "swipes lecture" on public.swipes for select to authenticated using (public.is_member());
create policy "swipes ajout" on public.swipes for insert to authenticated with check (public.is_member() and email = public.me());
create policy "swipes modif" on public.swipes for update to authenticated using (public.is_member() and email = public.me()) with check (email = public.me());
create policy "swipes suppression" on public.swipes for delete to authenticated using (public.is_member() and email = public.me());

-- 3. Dates prévues et sorties faites, goûts communs, aperçus d'images
create table if not exists public.plans (
  activity_id text primary key,
  date        date,
  time        text,
  done        boolean not null default false,
  by          text default public.me(),
  at          timestamptz not null default now()
);
create table if not exists public.prefs (
  id   text primary key default 'duo',
  cats text[] not null
);
create table if not exists public.previews (
  activity_id text primary key,
  page        text,
  img         text,
  checked_at  timestamptz not null default now()
);
alter table public.plans    enable row level security;
alter table public.prefs    enable row level security;
alter table public.previews enable row level security;
drop policy if exists "membres plans" on public.plans;
drop policy if exists "membres prefs" on public.prefs;
drop policy if exists "membres previews" on public.previews;
create policy "membres plans"    on public.plans    for all to authenticated using (public.is_member()) with check (public.is_member());
create policy "membres prefs"    on public.prefs    for all to authenticated using (public.is_member()) with check (public.is_member());
create policy "membres previews" on public.previews for all to authenticated using (public.is_member()) with check (public.is_member());

alter table public.previews add column if not exists page text;

grant select on public.members to authenticated;
grant select, insert, update, delete on public.swipes, public.plans, public.prefs, public.previews to authenticated;

-- 4. Battement de cœur : une ligne publique que le réveil automatique lit tous les 2 jours
create table if not exists public.heartbeat (id int primary key, at timestamptz not null default now());
insert into public.heartbeat (id) values (1) on conflict do nothing;
alter table public.heartbeat enable row level security;
drop policy if exists "lecture publique" on public.heartbeat;
create policy "lecture publique" on public.heartbeat for select to anon, authenticated using (true);
grant select on public.heartbeat to anon, authenticated;

-- 5. Mises à jour en direct entre vos deux téléphones
do $$ begin
  alter publication supabase_realtime add table public.swipes, public.plans, public.prefs, public.previews;
exception when duplicate_object then null; end $$;

-- 6. Le duo
insert into public.members (email, name) values ('mymath95270@gmail.com', 'Mathieu')
on conflict (email) do update set name = excluded.name;
-- Pour Laura (remplace l'adresse) :
-- insert into public.members (email, name) values ('adresse-de-laura@exemple.fr', 'Laura') on conflict (email) do update set name = excluded.name;

-- Suggestions proposées par le duo (depuis un lien ou à la main)
create table if not exists public.suggestions (
  id uuid primary key default gen_random_uuid(),
  by text not null,
  data jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.suggestions enable row level security;
drop policy if exists "suggestions membres lecture" on public.suggestions;
create policy "suggestions membres lecture" on public.suggestions for select using (public.is_member());
drop policy if exists "suggestions ajout" on public.suggestions;
create policy "suggestions ajout" on public.suggestions for insert with check (public.is_member() and lower(by) = public.me());
drop policy if exists "suggestions suppression" on public.suggestions;
create policy "suggestions suppression" on public.suggestions for delete using (public.is_member() and lower(by) = public.me());
do $$ begin alter publication supabase_realtime add table public.suggestions; exception when others then null; end $$;
