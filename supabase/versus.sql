-- =====================================================================
--  RAMMA RUNNER — Modo 1 vs 1 ONLINE
--  Pegar TODO este archivo en: Supabase → SQL Editor → New query → Run
--  Se puede volver a ejecutar sin problemas.
--  (Necesita que antes hayas corrido ranking.sql Y cuentas.sql: usa client_ip(), max_distance() y my_username()).
--  Desde la versión con cuentas, para jugar online hay que iniciar sesión: el nombre del jugador es el de su cuenta.
--
--  Reglas del duelo (las decide el SERVIDOR, no el navegador):
--   · Los dos corren la MISMA pista (misma semilla) al mismo tiempo, con cuenta regresiva sincronizada.
--   · Si uno choca y el otro ya había llegado más lejos  → el otro gana al instante.
--   · Si uno choca y el otro todavía NO llegó a esa distancia → el otro sigue corriendo:
--        gana apenas la supera, y si choca antes pierde (gana quien llegó más lejos; igual = empate).
--   · Si alguien se desconecta (10 s sin avisar) o se va, pierde.
--  Seguridad: tabla cerrada (RLS), todo pasa por funciones; distancias imposibles se rechazan;
--  límite de salas por IP. Solo usa la clave "publishable".
-- =====================================================================

create table if not exists public.versus_rooms (
  code         text primary key,
  seed         integer not null,
  is_public    boolean not null default false,
  status       text not null default 'waiting',      -- waiting | playing | finished | expired
  created_at   timestamptz not null default now(),
  start_at     timestamptz,
  finished_at  timestamptz,
  winner       integer,                               -- 1, 2 ó 0 (empate)
  win_reason   text,
  ip           text,
  p1_token uuid, p1_name text, p1_dist numeric not null default 0, p1_dead boolean not null default false, p1_dead_dist numeric, p1_seen timestamptz,
  p2_token uuid, p2_name text, p2_dist numeric not null default 0, p2_dead boolean not null default false, p2_dead_dist numeric, p2_seen timestamptz
);
create index if not exists versus_rooms_find_idx on public.versus_rooms (is_public, status, created_at);
create index if not exists versus_rooms_ip_idx   on public.versus_rooms (ip, created_at);
-- revancha: la sala nueva que armó uno de los dos jugadores
alter table public.versus_rooms add column if not exists rematch text;
alter table public.versus_rooms add column if not exists rematch_by integer;
alter table public.versus_rooms add column if not exists rematch_token uuid;
alter table public.versus_rooms enable row level security;
revoke all on public.versus_rooms from anon, authenticated;

-- nombre limpio (igual que en el ranking)
create or replace function public.versus_clean_name(p text) returns text
language plpgsql immutable as $$
declare c text;
begin
  c := btrim(regexp_replace(regexp_replace(coalesce(p,''), '[\x01-\x1f\x7f<>"`\\]', '', 'g'), '\s+', ' ', 'g'));
  if char_length(c) < 1 or char_length(c) > 16 then raise exception 'nombre invalido'; end if;
  return c;
end $$;

-- limpieza + límite de uso por IP
create or replace function public.versus_guard() returns void
language plpgsql security definer set search_path = public as $$
declare v_ip text := public.client_ip();
begin
  delete from public.versus_rooms where created_at < now() - interval '1 day';
  update public.versus_rooms set status = 'expired' where status = 'waiting' and created_at < now() - interval '3 minutes';
  if (select count(*) from public.versus_rooms where ip = v_ip and created_at > now() - interval '10 minutes') >= 30 then
    raise exception 'demasiados intentos, esperá un rato';
  end if;
  if (select count(*) from public.versus_rooms where created_at > now() - interval '1 minute') >= 400 then
    raise exception 'servidor ocupado, probá de nuevo';
  end if;
end $$;

create or replace function public.versus_new_code() returns text
language plpgsql volatile as $$
declare alpha text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; c text; i int;
begin
  loop
    c := '';
    for i in 1..5 loop c := c || substr(alpha, 1 + floor(random() * length(alpha))::int, 1); end loop;
    exit when not exists (select 1 from public.versus_rooms where code = c);
  end loop;
  return c;
end $$;

-- 1) Crear sala (con amigo: privada; buscando rival: pública)
create or replace function public.versus_create(p_name text, p_public boolean default false) returns json
language plpgsql security definer set search_path = public as $$
declare r public.versus_rooms; nm text := public.my_username(); tk uuid := gen_random_uuid();
begin
  perform public.versus_guard();
  insert into public.versus_rooms (code, seed, is_public, ip, p1_token, p1_name, p1_seen)
  values (public.versus_new_code(), floor(random() * 2147483000)::int + 1, coalesce(p_public,false), public.client_ip(), tk, nm, now())
  returning * into r;
  return json_build_object('code', r.code, 'token', tk, 'slot', 1, 'seed', r.seed);
end $$;

-- helper: arranca la partida (cuenta regresiva de 4 s)
create or replace function public.versus_start(p_code text, p_name text, p_slot_token uuid) returns void
language sql security definer set search_path = public as $$
  update public.versus_rooms
     set p2_token = p_slot_token, p2_name = p_name, p2_seen = now(), status = 'playing',
         start_at = now() + interval '4 seconds', p1_seen = now()
   where code = p_code;
$$;

-- 2) Unirse con código de un amigo
create or replace function public.versus_join(p_code text, p_name text) returns json
language plpgsql security definer set search_path = public as $$
declare r public.versus_rooms; nm text := public.my_username(); tk uuid := gen_random_uuid(); c text := upper(btrim(coalesce(p_code,'')));
begin
  perform public.versus_guard();
  select * into r from public.versus_rooms where code = c for update;
  if not found or r.status <> 'waiting' then raise exception 'sala no disponible'; end if;
  perform public.versus_start(c, nm, tk);
  return json_build_object('code', r.code, 'token', tk, 'slot', 2, 'seed', r.seed);
end $$;

-- 3) Buscar rival al azar: se une a una sala pública que espera, o crea una
create or replace function public.versus_find(p_name text) returns json
language plpgsql security definer set search_path = public as $$
declare r public.versus_rooms; nm text := public.my_username(); tk uuid := gen_random_uuid();
begin
  perform public.versus_guard();
  select * into r from public.versus_rooms
   where is_public and status = 'waiting' and created_at > now() - interval '70 seconds'
   order by created_at limit 1 for update skip locked;
  if found then
    perform public.versus_start(r.code, nm, tk);
    return json_build_object('code', r.code, 'token', tk, 'slot', 2, 'seed', r.seed);
  end if;
  return public.versus_create(nm, true);
end $$;

-- 4) Sincronizar: el cliente manda su distancia cada ~0,4 s y recibe el estado del rival.
create or replace function public.versus_sync(p_code text, p_token uuid, p_dist numeric, p_dead boolean default false) returns json
language plpgsql security definer set search_path = public as $$
declare
  r public.versus_rooms; me int; el numeric; cap numeric; d numeric;
  my_dist numeric; opp_dist numeric; my_dead boolean; opp_dead boolean; my_dd numeric; opp_dd numeric;
  w int; why text;
begin
  select * into r from public.versus_rooms where code = upper(p_code) for update;
  if not found then raise exception 'sala no disponible'; end if;
  if r.p1_token = p_token then me := 1; elsif r.p2_token = p_token then me := 2; else raise exception 'sala no disponible'; end if;

  if r.status = 'playing' then
    el := extract(epoch from (now() - r.start_at));
    cap := public.max_distance(greatest(el, 0) + 2) * 1.05 + 25;
    d := greatest(coalesce(p_dist, 0), 0);
    if d > cap then raise exception 'distancia invalida'; end if;
    if me = 1 then
      if not r.p1_dead then
        r.p1_dist := greatest(r.p1_dist, d); r.p1_seen := now();
        if coalesce(p_dead,false) then r.p1_dead := true; r.p1_dead_dist := r.p1_dist; end if;
      end if;
    else
      if not r.p2_dead then
        r.p2_dist := greatest(r.p2_dist, d); r.p2_seen := now();
        if coalesce(p_dead,false) then r.p2_dead := true; r.p2_dead_dist := r.p2_dist; end if;
      end if;
    end if;
    -- el que murió ya no manda más, pero sigue "presente"
    if r.p1_dead then r.p1_seen := now(); end if;
    if r.p2_dead then r.p2_seen := now(); end if;

    -- ¿quién ganó?
    w := null;
    if r.p1_dead and r.p2_dead then
      w := case when r.p1_dead_dist > r.p2_dead_dist then 1 when r.p2_dead_dist > r.p1_dead_dist then 2 else 0 end; why := 'ambos';
    elsif r.p1_dead and r.p2_dist > r.p1_dead_dist then w := 2; why := 'supero';
    elsif r.p2_dead and r.p1_dist > r.p2_dead_dist then w := 1; why := 'supero';
    end if;
    if w is null and now() > r.start_at + interval '10 seconds' then       -- desconexión (solo cuenta una vez empezada)
      if now() - r.p1_seen > interval '10 seconds' and now() - r.p2_seen <= interval '10 seconds' then w := 2; why := 'desconexion';
      elsif now() - r.p2_seen > interval '10 seconds' and now() - r.p1_seen <= interval '10 seconds' then w := 1; why := 'desconexion';
      elsif now() - r.p1_seen > interval '10 seconds' and now() - r.p2_seen > interval '10 seconds' then w := 0; why := 'desconexion'; end if;
    end if;
    if w is not null then r.status := 'finished'; r.winner := w; r.win_reason := why; r.finished_at := now(); end if;

    update public.versus_rooms set
      p1_dist = r.p1_dist, p1_dead = r.p1_dead, p1_dead_dist = r.p1_dead_dist, p1_seen = r.p1_seen,
      p2_dist = r.p2_dist, p2_dead = r.p2_dead, p2_dead_dist = r.p2_dead_dist, p2_seen = r.p2_seen,
      status = r.status, winner = r.winner, win_reason = r.win_reason, finished_at = r.finished_at
    where code = r.code;
  elsif r.status = 'waiting' then
    update public.versus_rooms set p1_seen = now() where code = r.code and me = 1;
  end if;

  if me = 1 then my_dist := r.p1_dist; opp_dist := r.p2_dist; my_dead := r.p1_dead; opp_dead := r.p2_dead; my_dd := r.p1_dead_dist; opp_dd := r.p2_dead_dist;
  else my_dist := r.p2_dist; opp_dist := r.p1_dist; my_dead := r.p2_dead; opp_dead := r.p1_dead; my_dd := r.p2_dead_dist; opp_dd := r.p1_dead_dist; end if;

  return json_build_object(
    'status', r.status, 'slot', me, 'now', now(), 'start_at', r.start_at, 'seed', r.seed,
    'opp_name', case when me = 1 then r.p2_name else r.p1_name end,
    'opp_dist', opp_dist, 'opp_dead', opp_dead, 'opp_dead_dist', opp_dd,
    'my_dist', my_dist, 'my_dead', my_dead,
    'winner', r.winner, 'win_reason', r.win_reason,
    'result', case when r.winner is null then null when r.winner = 0 then 'draw' when r.winner = me then 'win' else 'lose' end
  );
end $$;

-- 5) Salir: si la sala espera, se borra; si ya se estaba jugando, se pierde.
create or replace function public.versus_leave(p_code text, p_token uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r public.versus_rooms; me int;
begin
  select * into r from public.versus_rooms where code = upper(p_code) for update;
  if not found then return; end if;
  if r.p1_token = p_token then me := 1; elsif r.p2_token = p_token then me := 2; else return; end if;
  if r.status = 'waiting' then
    delete from public.versus_rooms where code = r.code;
  elsif r.status = 'playing' then
    update public.versus_rooms set status = 'finished', winner = 3 - me, win_reason = 'abandono', finished_at = now() where code = r.code;
  end if;
end $$;

-- 6) Revancha contra el mismo rival: el primero que la pide crea la sala nueva, el segundo se une y arranca.
create or replace function public.versus_rematch(p_code text, p_token uuid) returns json
language plpgsql security definer set search_path = public as $$
declare r public.versus_rooms; n public.versus_rooms; me int; nm text := public.my_username(); tk uuid := gen_random_uuid();
begin
  select * into r from public.versus_rooms where code = upper(p_code) for update;
  if not found then raise exception 'sala no disponible'; end if;
  if r.p1_token = p_token then me := 1; elsif r.p2_token = p_token then me := 2; else raise exception 'sala no disponible'; end if;
  if r.status <> 'finished' then raise exception 'sala no disponible'; end if;

  if r.rematch is not null then
    select * into n from public.versus_rooms where code = r.rematch for update;
    if found and n.status = 'waiting' then
      if r.rematch_by = me then      -- ya la había pedido yo: sigo esperando en la misma sala
        return json_build_object('code', n.code, 'token', r.rematch_token, 'slot', 1, 'seed', n.seed);
      end if;
      perform public.versus_start(n.code, nm, tk);   -- el rival ya la pidió: me uno y arranca
      return json_build_object('code', n.code, 'token', tk, 'slot', 2, 'seed', n.seed);
    end if;
  end if;

  perform public.versus_guard();
  insert into public.versus_rooms (code, seed, is_public, ip, p1_token, p1_name, p1_seen)
  values (public.versus_new_code(), floor(random() * 2147483000)::int + 1, false, public.client_ip(), tk, nm, now())
  returning * into n;
  update public.versus_rooms set rematch = n.code, rematch_by = me, rematch_token = tk where code = r.code;
  return json_build_object('code', n.code, 'token', tk, 'slot', 1, 'seed', n.seed);
end $$;

revoke all on function public.versus_clean_name(text), public.versus_guard(), public.versus_new_code(),
  public.versus_start(text, text, uuid) from public;
revoke all on function public.versus_create(text, boolean), public.versus_join(text, text), public.versus_find(text),
  public.versus_sync(text, uuid, numeric, boolean), public.versus_leave(text, uuid), public.versus_rematch(text, uuid) from public;
grant execute on function public.versus_create(text, boolean), public.versus_join(text, text), public.versus_find(text),
  public.versus_sync(text, uuid, numeric, boolean), public.versus_leave(text, uuid), public.versus_rematch(text, uuid) to anon, authenticated;
