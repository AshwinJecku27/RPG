-- ITHERA core schema. Every table has Row Level Security.
-- Clients only ever use the publishable key; all protection lives in these policies and functions.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (char_length(username) between 3 and 20 and username ~ '^[A-Za-z0-9_]+$'),
  created_at timestamptz not null default now()
);

create table if not exists public.characters (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null default 'Castaway',
  class text,
  path text,
  level int not null default 1 check (level between 1 and 100),
  xp bigint not null default 0,
  stats jsonb not null default '{}'::jsonb,
  story_flags jsonb not null default '{}'::jsonb,
  position jsonb,
  discovered_secrets jsonb not null default '[]'::jsonb,
  loadout_presets jsonb not null default '[]'::jsonb,
  glory int not null default 0,
  gold int not null default 0,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists characters_user_idx on public.characters(user_id);

create table if not exists public.inventory_items (
  id uuid primary key default gen_random_uuid(),
  character_id uuid not null references public.characters(id) on delete cascade,
  item_def_id text not null,
  rarity text not null default 'common',
  qty int not null default 1,
  rolled_stats jsonb not null default '{}'::jsonb,
  sockets jsonb not null default '[]'::jsonb,
  location text not null default 'bag' check (location in ('bag', 'bank', 'equipped')),
  slot text
);
create index if not exists inventory_character_idx on public.inventory_items(character_id);

create table if not exists public.unlocks (
  character_id uuid not null references public.characters(id) on delete cascade,
  unlock_id text not null,
  source text not null default 'unknown',
  primary key (character_id, unlock_id)
);

create table if not exists public.boss_kills (
  character_id uuid not null references public.characters(id) on delete cascade,
  boss_id text not null,
  count int not null default 0,
  last_killed_at timestamptz,
  primary key (character_id, boss_id)
);

create table if not exists public.pets (
  id uuid primary key default gen_random_uuid(),
  character_id uuid not null references public.characters(id) on delete cascade,
  pet_def_id text not null,
  name text not null,
  level int not null default 1,
  xp int not null default 0,
  is_active boolean not null default false
);
create index if not exists pets_character_idx on public.pets(character_id);

create table if not exists public.world_state (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- RLS
alter table public.profiles enable row level security;
alter table public.characters enable row level security;
alter table public.inventory_items enable row level security;
alter table public.unlocks enable row level security;
alter table public.boss_kills enable row level security;
alter table public.pets enable row level security;
alter table public.world_state enable row level security;

create policy "profiles readable by players" on public.profiles for select to authenticated using (true);
create policy "own profile insert" on public.profiles for insert to authenticated with check (id = (select auth.uid()));
create policy "own profile update" on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "own characters select" on public.characters for select to authenticated using (user_id = (select auth.uid()));
create policy "own characters insert" on public.characters for insert to authenticated with check (user_id = (select auth.uid()));
create policy "own characters update" on public.characters for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own characters delete" on public.characters for delete to authenticated using (user_id = (select auth.uid()));

create or replace function public.owns_character(cid uuid) returns boolean
language sql stable security invoker set search_path = '' as $$
  select exists (select 1 from public.characters c where c.id = cid and c.user_id = (select auth.uid()));
$$;

create policy "own items" on public.inventory_items for all to authenticated using (public.owns_character(character_id)) with check (public.owns_character(character_id));
create policy "own unlocks" on public.unlocks for all to authenticated using (public.owns_character(character_id)) with check (public.owns_character(character_id));
create policy "own boss kills" on public.boss_kills for all to authenticated using (public.owns_character(character_id)) with check (public.owns_character(character_id));
create policy "own pets" on public.pets for all to authenticated using (public.owns_character(character_id)) with check (public.owns_character(character_id));

-- world state is public to read; writes only go through the functions below
create policy "world state readable" on public.world_state for select to anon, authenticated using (true);

-- ---------------------------------------------------------------- profiles from sign-up metadata
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, username)
  values (new.id, coalesce(nullif(new.raw_user_meta_data ->> 'username', ''), 'player_' || substr(new.id::text, 1, 8)))
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create or replace function public.username_available(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.profiles where lower(username) = lower(p_name));
$$;
grant execute on function public.username_available(text) to anon, authenticated;

-- ---------------------------------------------------------------- world authority lease
-- The longest-connected client is elected via Presence; it also holds this lease so the
-- database only accepts world writes from the current authority.
create or replace function public.claim_authority(p_lease_seconds int default 30) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  cur jsonb;
  me uuid := auth.uid();
begin
  if me is null then return false; end if;
  select value into cur from public.world_state where key = 'authority' for update;
  if cur is null
     or (cur ->> 'user_id')::uuid = me
     or (cur ->> 'expires_at')::timestamptz < now() then
    insert into public.world_state (key, value, updated_at)
    values ('authority', jsonb_build_object('user_id', me, 'expires_at', now() + make_interval(secs => p_lease_seconds)), now())
    on conflict (key) do update set value = excluded.value, updated_at = now();
    return true;
  end if;
  return false;
end $$;
grant execute on function public.claim_authority(int) to authenticated;

create or replace function public.set_world_state(p_key text, p_value jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  cur jsonb;
begin
  if p_key = 'authority' then return false; end if;
  select value into cur from public.world_state where key = 'authority';
  if cur is null or (cur ->> 'user_id')::uuid is distinct from auth.uid() or (cur ->> 'expires_at')::timestamptz < now() then
    return false;
  end if;
  insert into public.world_state (key, value, updated_at) values (p_key, p_value, now())
  on conflict (key) do update set value = excluded.value, updated_at = now();
  return true;
end $$;
grant execute on function public.set_world_state(text, jsonb) to authenticated;

-- ---------------------------------------------------------------- atomic character save
-- Runs as the caller (security invoker) so every write is still checked by RLS.
create or replace function public.save_character(p_character jsonb, p_items jsonb, p_unlocks jsonb, p_pets jsonb, p_boss_kills jsonb)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  cid uuid := nullif(p_character ->> 'id', '')::uuid;
  me uuid := auth.uid();
begin
  if me is null then raise exception 'not signed in'; end if;
  if cid is null or not exists (select 1 from public.characters where id = cid and user_id = me) then
    insert into public.characters (user_id) values (me) returning id into cid;
  end if;
  update public.characters set
    name = coalesce(p_character ->> 'name', name),
    class = p_character ->> 'class',
    path = p_character ->> 'path',
    level = coalesce((p_character ->> 'level')::int, level),
    xp = coalesce((p_character ->> 'xp')::bigint, xp),
    stats = coalesce(p_character -> 'stats', stats),
    story_flags = coalesce(p_character -> 'story_flags', story_flags),
    position = p_character -> 'position',
    discovered_secrets = coalesce(p_character -> 'discovered_secrets', discovered_secrets),
    loadout_presets = coalesce(p_character -> 'loadout_presets', loadout_presets),
    glory = coalesce((p_character ->> 'glory')::int, glory),
    gold = coalesce((p_character ->> 'gold')::int, gold),
    data = coalesce(p_character -> 'data', data),
    updated_at = now()
  where id = cid and user_id = me;

  if p_items is not null then
    delete from public.inventory_items where character_id = cid;
    insert into public.inventory_items (character_id, item_def_id, rarity, qty, rolled_stats, sockets, location, slot)
    select cid, i ->> 'item_def_id', coalesce(i ->> 'rarity', 'common'), coalesce((i ->> 'qty')::int, 1),
           coalesce(i -> 'rolled_stats', '{}'::jsonb), coalesce(i -> 'sockets', '[]'::jsonb), coalesce(i ->> 'location', 'bag'), i ->> 'slot'
    from jsonb_array_elements(p_items) i;
  end if;
  if p_unlocks is not null then
    delete from public.unlocks where character_id = cid;
    insert into public.unlocks (character_id, unlock_id, source)
    select cid, u ->> 'unlock_id', coalesce(u ->> 'source', 'unknown') from jsonb_array_elements(p_unlocks) u
    on conflict do nothing;
  end if;
  if p_pets is not null then
    delete from public.pets where character_id = cid;
    insert into public.pets (character_id, pet_def_id, name, level, xp, is_active)
    select cid, p ->> 'pet_def_id', coalesce(p ->> 'name', 'Pet'), coalesce((p ->> 'level')::int, 1), coalesce((p ->> 'xp')::int, 0), coalesce((p ->> 'is_active')::boolean, false)
    from jsonb_array_elements(p_pets) p;
  end if;
  if p_boss_kills is not null then
    delete from public.boss_kills where character_id = cid;
    insert into public.boss_kills (character_id, boss_id, count, last_killed_at)
    select cid, b ->> 'boss_id', coalesce((b ->> 'count')::int, 0), (b ->> 'last_killed_at')::timestamptz
    from jsonb_array_elements(p_boss_kills) b;
  end if;
  return cid;
end $$;
grant execute on function public.save_character(jsonb, jsonb, jsonb, jsonb, jsonb) to authenticated;
revoke execute on function public.save_character(jsonb, jsonb, jsonb, jsonb, jsonb) from anon;

-- tighten grants (advisor recommendations)
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.claim_authority(int) from public, anon;
revoke execute on function public.set_world_state(text, jsonb) from public, anon;
revoke execute on function public.owns_character(uuid) from public, anon;
grant execute on function public.owns_character(uuid) to authenticated;
grant execute on function public.claim_authority(int) to authenticated;
grant execute on function public.set_world_state(text, jsonb) to authenticated;
