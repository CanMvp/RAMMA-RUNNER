-- =====================================================================
--  RAMMA RUNNER — CUENTAS DE USUARIO (email + contraseña) y progreso en la nube
--  Pegar TODO este archivo en: Supabase → SQL Editor → New query → Run
--  Se puede volver a ejecutar sin problemas (no borra nada).
--
--  ORDEN: 1) ranking.sql (si todavía no lo corriste)  2) ESTE archivo  3) versus.sql (versión nueva)
--  Si algún día volvés a correr ranking.sql, corré este archivo de nuevo después.
--
--  Qué hace:
--   · Tabla "profiles": una fila por cuenta con el nombre de usuario (el que sale en el ranking),
--     monedas, mejor puntaje, nivel de las mejoras y las misiones/racha.
--   · El ranking y el 1 vs 1 pasan a usar SIEMPRE el nombre de la cuenta (el servidor lo saca de la
--     sesión, el navegador ya no puede mandar cualquier nombre ni un puntaje "anónimo").
--   · Todo pasa por funciones; la tabla está cerrada (RLS) y cada usuario solo puede leer/guardar lo suyo.
--
--  En Supabase también tenés que revisar (ver instrucciones en el chat):
--   Authentication → Providers → Email (activado) · Authentication → URL Configuration (Site URL).
-- =====================================================================

create table if not exists public.profiles (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  username   text    not null check (char_length(username) between 3 and 16),
  coins      integer not null default 0 check (coins between 0 and 100000000),
  best       integer not null default 0 check (best between 0 and 5000000),
  up_magnet  integer not null default 0 check (up_magnet  between 0 and 20),
  up_glasses integer not null default 0 check (up_glasses between 0 and 20),
  up_piano   integer not null default 0 check (up_piano   between 0 and 20),
  up_honey   integer not null default 0 check (up_honey   between 0 and 20),
  extra      jsonb   not null default '{}'::jsonb,        -- misiones diarias y racha
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists profiles_username_key on public.profiles (lower(username));
alter table public.profiles enable row level security;
revoke all on public.profiles from anon, authenticated;

-- Los puntajes ahora se asocian a la cuenta
alter table public.scores add column if not exists user_id uuid references auth.users(id) on delete set null;
create index if not exists scores_user_idx on public.scores (user_id, score desc);

-- Ranking: mejor puntaje de cada cuenta (con su nombre de usuario actual) + los puntajes viejos sin cuenta
create or replace view public.leaderboard as
  select name, score from (
    select p.username as name, max(s.score)::int as score
      from public.scores s join public.profiles p on p.user_id = s.user_id
     group by p.user_id, p.username
    union all
    select name, max(score)::int as score
      from public.scores where user_id is null
     group by lower(name), name
  ) t
  order by score desc
  limit 100;
grant select on public.leaderboard to anon, authenticated;

-- ------------------------- helpers -------------------------
create or replace function public.clean_username(p text) returns text
language plpgsql immutable as $$
declare c text := btrim(coalesce(p, ''));
begin
  if c !~ '^[[:alnum:]_.-]{3,16}$' then raise exception 'nombre invalido'; end if;
  return c;
end $$;

-- Nombre de usuario de quien llama (sale de la sesión; lo usan el ranking y el 1 vs 1)
create or replace function public.my_username() returns text
language plpgsql stable security definer set search_path = public as $$
declare u text;
begin
  if auth.uid() is null then raise exception 'inicia sesion'; end if;
  select username into u from public.profiles where user_id = auth.uid();
  if u is null then raise exception 'inicia sesion'; end if;
  return u;
end $$;

create or replace function public.profile_json(p public.profiles) returns json
language sql immutable as $$
  select json_build_object('username', p.username, 'coins', p.coins, 'best', p.best,
    'up_magnet', p.up_magnet, 'up_glasses', p.up_glasses, 'up_piano', p.up_piano, 'up_honey', p.up_honey, 'extra', p.extra)
$$;

-- ¿Está libre ese nombre? (se puede llamar sin sesión, para avisar al crear la cuenta)
create or replace function public.username_free(p_name text) returns boolean
language plpgsql stable security definer set search_path = public as $$
begin
  return not exists (select 1 from public.profiles where lower(username) = lower(public.clean_username(p_name)));
end $$;

-- ------------------------- perfil -------------------------
create or replace function public.profile_get() returns json
language plpgsql stable security definer set search_path = public as $$
declare p public.profiles;
begin
  if auth.uid() is null then raise exception 'inicia sesion'; end if;
  select * into p from public.profiles where user_id = auth.uid();
  if not found then return null; end if;
  return public.profile_json(p);
end $$;

-- Crea el perfil la primera vez que entra la cuenta. Sube el progreso que ya tenía en ese dispositivo
-- (con topes razonables). Si el perfil ya existe no toca nada y devuelve el existente.
create or replace function public.profile_create(
  p_username text, p_coins int default 0, p_best int default 0,
  p_up_magnet int default 0, p_up_glasses int default 0, p_up_piano int default 0, p_up_honey int default 0,
  p_extra jsonb default '{}'::jsonb
) returns json
language plpgsql security definer set search_path = public as $$
declare p public.profiles; nm text;
begin
  if auth.uid() is null then raise exception 'inicia sesion'; end if;
  select * into p from public.profiles where user_id = auth.uid();
  if found then return public.profile_json(p); end if;
  nm := public.clean_username(p_username);
  begin
    insert into public.profiles (user_id, username, coins, best, up_magnet, up_glasses, up_piano, up_honey, extra)
    values (auth.uid(), nm,
      greatest(0, least(coalesce(p_coins, 0), 5000000)), greatest(0, least(coalesce(p_best, 0), 5000000)),
      greatest(0, least(coalesce(p_up_magnet, 0), 20)), greatest(0, least(coalesce(p_up_glasses, 0), 20)),
      greatest(0, least(coalesce(p_up_piano, 0), 20)),  greatest(0, least(coalesce(p_up_honey, 0), 20)),
      case when p_extra is not null and pg_column_size(p_extra) < 20000 then p_extra else '{}'::jsonb end)
    returning * into p;
  exception when unique_violation then
    raise exception 'usuario en uso';
  end;
  return public.profile_json(p);
end $$;

-- Guarda el progreso (monedas, mejoras, misiones). El mejor puntaje NO se manda desde el navegador:
-- lo actualiza el servidor cuando se guarda un puntaje válido en el ranking.
create or replace function public.profile_save(
  p_coins int, p_up_magnet int, p_up_glasses int, p_up_piano int, p_up_honey int, p_extra jsonb default null
) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'inicia sesion'; end if;
  update public.profiles set
    coins = greatest(0, least(coalesce(p_coins, coins), 100000000)),
    up_magnet  = greatest(0, least(coalesce(p_up_magnet,  up_magnet),  20)),
    up_glasses = greatest(0, least(coalesce(p_up_glasses, up_glasses), 20)),
    up_piano   = greatest(0, least(coalesce(p_up_piano,   up_piano),   20)),
    up_honey   = greatest(0, least(coalesce(p_up_honey,   up_honey),   20)),
    extra = case when p_extra is not null and pg_column_size(p_extra) < 20000 then p_extra else extra end,
    updated_at = now()
  where user_id = auth.uid();
end $$;

-- ------------------------- ranking con cuenta -------------------------
drop function if exists public.submit_score(uuid, text, int, int, numeric, int);   -- la versión vieja (anónima, con nombre) ya no existe

create or replace function public.submit_score(
  p_run uuid, p_score int, p_coins int, p_duration numeric, p_smashed int default 0
) returns void
language plpgsql security definer set search_path = public as $$
declare r public.runs; uid uuid := auth.uid(); elapsed numeric; dist numeric; cap numeric; v_ip text := public.client_ip();
begin
  if uid is null then raise exception 'inicia sesion'; end if;
  perform public.my_username();                                    -- tiene que tener perfil

  select * into r from public.runs where id = p_run for update;
  if not found or r.used then raise exception 'ticket invalido'; end if;

  if (select count(*) from public.scores where scores.ip = v_ip and created_at > now() - interval '1 hour') >= 40 then
    raise exception 'demasiados envios, esperá un rato';
  end if;
  if (select count(*) from public.scores where scores.user_id = uid and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'demasiados envios, esperá un rato';
  end if;

  elapsed := extract(epoch from (now() - r.started_at));
  if elapsed > 7200 then raise exception 'ticket invalido'; end if;
  if p_duration is null or p_duration < 3 or p_duration > elapsed + 3 then raise exception 'duracion invalida'; end if;
  if p_duration < elapsed - 900 then raise exception 'duracion invalida'; end if;

  if p_coins < 0 or p_coins > p_duration * 50 + 20 then raise exception 'monedas invalidas'; end if;
  if p_smashed < 0 or p_smashed > p_duration * 4 + 5 then raise exception 'puntaje invalido'; end if;

  dist := public.max_distance(p_duration);
  cap  := (dist + p_coins * 10 + p_smashed * 200) * 2 * 1.05 + 100;
  if p_score < 0 or p_score > cap then raise exception 'puntaje invalido'; end if;

  update public.runs set used = true where id = p_run;
  insert into public.scores(name, score, coins, duration, ip, user_id)
    values (public.my_username(), p_score, p_coins, p_duration, v_ip, uid);
  update public.profiles set best = greatest(best, least(p_score, 5000000)) where user_id = uid;
end $$;

revoke all on function public.clean_username(text), public.my_username(), public.profile_json(public.profiles),
  public.username_free(text), public.profile_get(),
  public.profile_create(text, int, int, int, int, int, int, jsonb),
  public.profile_save(int, int, int, int, int, jsonb),
  public.submit_score(uuid, int, int, numeric, int) from public;
grant execute on function public.username_free(text) to anon, authenticated;
grant execute on function public.my_username(), public.profile_get(),
  public.profile_create(text, int, int, int, int, int, int, jsonb),
  public.profile_save(int, int, int, int, int, jsonb),
  public.submit_score(uuid, int, int, numeric, int) to authenticated;
