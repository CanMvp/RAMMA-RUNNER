-- =====================================================================
--  RAMMA RUNNER — Ranking en Supabase (versión con más seguridad)
--  Pegar TODO este archivo en: Supabase → SQL Editor → New query → Run
--  Se puede volver a ejecutar sin problemas (no borra los puntajes existentes).
--
--  Qué agrega respecto de la versión anterior:
--   · Distancia máxima REAL: el servidor calcula cuánto se puede haber recorrido en ese tiempo
--     (velocidad inicial 17, +0.35/s hasta 38) y rechaza puntajes imposibles.
--   · Límite de uso por IP: pocas partidas iniciadas y pocos envíos por hora desde la misma IP.
--   · Un puntaje por ticket, ticket vence a las 2 h, y un envío no puede llegar "antes de tiempo".
--   · Nombres limpiados (sin caracteres de control ni < > " `, sin espacios repetidos).
--   · Límite global anti-spam de tickets.
--  Aviso honesto: en un juego que corre en el navegador nunca se puede garantizar 100 % que
--  nadie haga trampa; esto lo hace mucho más difícil y evita los puntajes absurdos.
-- =====================================================================

create table if not exists public.runs (
  id         uuid primary key default gen_random_uuid(),
  started_at timestamptz not null default now(),
  used       boolean not null default false
);
alter table public.runs add column if not exists ip text;
create index if not exists runs_ip_idx on public.runs (ip, started_at);

create table if not exists public.scores (
  id         bigint generated always as identity primary key,
  name       text    not null check (char_length(name) between 1 and 16),
  score      integer not null check (score between 0 and 5000000),
  coins      integer not null check (coins between 0 and 100000),
  duration   numeric not null check (duration between 3 and 7200),
  created_at timestamptz not null default now()
);
alter table public.scores add column if not exists ip text;
create index if not exists scores_score_idx on public.scores (score desc);
create index if not exists scores_ip_idx on public.scores (ip, created_at);

alter table public.runs   enable row level security;
alter table public.scores enable row level security;
revoke all on public.runs, public.scores from anon, authenticated;

create or replace view public.leaderboard as
  select name, max(score)::int as score
  from public.scores
  group by lower(name), name
  order by score desc
  limit 100;
grant select on public.leaderboard to anon, authenticated;

-- IP del que llama (Supabase la manda en el header x-forwarded-for)
create or replace function public.client_ip() returns text
language plpgsql stable as $$
declare h json; v text;
begin
  begin h := current_setting('request.headers', true)::json; exception when others then h := null; end;
  v := coalesce(h->>'x-forwarded-for', h->>'cf-connecting-ip', 'sin-ip');
  return btrim(split_part(v, ',', 1));
end $$;

-- Distancia máxima (unidades) que se puede recorrer en t segundos
create or replace function public.max_distance(t numeric) returns numeric
language sql immutable as $$
  select case when t <= 60 then 17*t + 0.175*t*t else 1650 + 38*(t-60) end
$$;

-- 1) Al EMPEZAR una partida el juego pide un "ticket"
create or replace function public.start_run() returns uuid
language plpgsql security definer set search_path = public as $$
declare rid uuid; v_ip text := public.client_ip();
begin
  delete from public.runs where started_at < now() - interval '1 day';
  if (select count(*) from public.runs where runs.ip = v_ip and started_at > now() - interval '10 minutes') >= 40 then
    raise exception 'demasiados intentos, esperá un rato';
  end if;
  if (select count(*) from public.runs where started_at > now() - interval '1 minute') >= 600 then
    raise exception 'servidor ocupado, probá de nuevo';
  end if;
  insert into public.runs (ip) values (v_ip) returning id into rid;
  return rid;
end $$;

-- 2) Al TERMINAR manda el puntaje con ese ticket; el servidor valida que sea creíble
drop function if exists public.submit_score(uuid, text, int, int, numeric);
create or replace function public.submit_score(
  p_run uuid, p_name text, p_score int, p_coins int, p_duration numeric, p_smashed int default 0
) returns void
language plpgsql security definer set search_path = public as $$
declare r public.runs; clean text; elapsed numeric; dist numeric; cap numeric; v_ip text := public.client_ip();
begin
  select * into r from public.runs where id = p_run for update;
  if not found or r.used then raise exception 'ticket invalido'; end if;

  if (select count(*) from public.scores where scores.ip = v_ip and created_at > now() - interval '1 hour') >= 12 then
    raise exception 'demasiados envios, esperá un rato';
  end if;

  clean := btrim(regexp_replace(regexp_replace(coalesce(p_name,''), '[\x01-\x1f\x7f<>"`\\]', '', 'g'), '\s+', ' ', 'g'));
  if char_length(clean) < 1 or char_length(clean) > 16 then raise exception 'nombre invalido'; end if;

  elapsed := extract(epoch from (now() - r.started_at));          -- tiempo REAL transcurrido (hora del servidor)
  if elapsed > 7200 then raise exception 'ticket invalido'; end if;
  if p_duration is null or p_duration < 3 or p_duration > elapsed + 3 then raise exception 'duracion invalida'; end if;
  if p_duration < elapsed - 900 then raise exception 'duracion invalida'; end if;   -- no se puede inflar el tiempo ni "guardar" un ticket mucho rato

  -- monedas: con anteojos cada una vale x2; tope generoso pero finito
  if p_coins < 0 or p_coins > p_duration * 50 + 20 then raise exception 'monedas invalidas'; end if;
  -- obstáculos destruidos con la miel (+200 c/u)
  if p_smashed < 0 or p_smashed > p_duration * 4 + 5 then raise exception 'puntaje invalido'; end if;

  -- puntaje máximo posible: (distancia máx + 10 por moneda + 200 por obstáculo) x2 (piano) + margen
  dist := public.max_distance(p_duration);
  cap  := (dist + p_coins * 10 + p_smashed * 200) * 2 * 1.05 + 100;
  if p_score < 0 or p_score > cap then raise exception 'puntaje invalido'; end if;

  update public.runs set used = true where id = p_run;            -- cada ticket sirve una sola vez
  insert into public.scores(name, score, coins, duration, ip) values (clean, p_score, p_coins, p_duration, v_ip);
end $$;

revoke all on function public.start_run()   from public;
revoke all on function public.submit_score(uuid, text, int, int, numeric, int) from public;
revoke all on function public.client_ip()   from public;
grant execute on function public.start_run()   to anon, authenticated;
grant execute on function public.submit_score(uuid, text, int, int, numeric, int) to anon, authenticated;
