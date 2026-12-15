-- Bonjour Clem – base de données Supabase
-- À coller une seule fois dans Supabase › SQL Editor › New query, puis « Run ».
-- Avant de lancer : remplace CHANGE-MOI (tout en bas) par ton code d'accès personnel.
-- Personne ne peut lire ni écrire les tables directement : tout passe par les
-- fonctions ci-dessous, qui vérifient ce code à chaque appel.

create table if not exists bc_days (
  day date primary key,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
create table if not exists bc_state (
  key text primary key,
  value jsonb,
  updated_at timestamptz not null default now()
);
create table if not exists bc_config (
  id int primary key default 1 check (id = 1),
  secret text not null,
  tz text not null default 'Europe/Paris'
);

alter table bc_days enable row level security;
alter table bc_state enable row level security;
alter table bc_config enable row level security;
-- Aucune règle d'accès : les tables restent fermées au public.

create or replace function bc_check(p_secret text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from bc_config where id = 1 and secret = p_secret) then
    raise exception 'Code d''accès incorrect' using errcode = '28000';
  end if;
end $$;

create or replace function bc_local_date() returns date
language sql stable security definer set search_path = public as $$
  select (now() at time zone (select tz from bc_config where id = 1))::date
$$;

-- Tout récupérer (l'app au démarrage)
create or replace function bc_pull(p_secret text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform bc_check(p_secret);
  return jsonb_build_object(
    'days',  coalesce((select jsonb_object_agg(day::text, data) from bc_days), '{}'::jsonb),
    'state', coalesce((select jsonb_object_agg(key, value) from bc_state), '{}'::jsonb)
  );
end $$;

-- Fusionner des infos dans une journée
create or replace function bc_patch_day(p_secret text, p_date date, p_patch jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r jsonb;
begin
  perform bc_check(p_secret);
  insert into bc_days(day, data) values (p_date, p_patch)
  on conflict (day) do update set data = bc_days.data || excluded.data, updated_at = now()
  returning data into r;
  return r;
end $$;

-- Enregistrer routines, pense-bête, préférences
create or replace function bc_put_state(p_secret text, p_key text, p_value jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform bc_check(p_secret);
  insert into bc_state(key, value) values (p_key, p_value)
  on conflict (key) do update set value = excluded.value, updated_at = now();
end $$;

-- Raccourcis : envoyer les données du jour (tous les champs sont facultatifs)
-- p_bed / p_wake au format HH:MM, p_events = liste de {t, title, sub}
create or replace function bc_ingest(
  p_secret text,
  p_steps numeric default null,
  p_bed text default null,
  p_wake text default null,
  p_screen_min numeric default null,
  p_events jsonb default null,
  p_date date default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  d date := coalesce(p_date, bc_local_date());
  patch jsonb := '{}'::jsonb;
  m int;
begin
  perform bc_check(p_secret);
  if p_steps is not null then patch := patch || jsonb_build_object('steps', round(p_steps)); end if;
  if p_screen_min is not null then patch := patch || jsonb_build_object('screenMin', round(p_screen_min)); end if;
  if p_events is not null then patch := patch || jsonb_build_object('events', p_events); end if;
  if p_bed is not null and p_wake is not null then
    m := extract(epoch from (p_wake::time - p_bed::time)) / 60;
    if m < 0 then m := m + 1440; end if;
    patch := patch || jsonb_build_object('sleep', jsonb_build_object('bed', left(p_bed, 5), 'wake', left(p_wake, 5), 'min', m));
  end if;
  return bc_patch_day(p_secret, d, patch);
end $$;

-- Raccourcis / widget : compter une séance (salle ou natation)
create or replace function bc_add_session(p_secret text, p_type text default 'salle') returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  d date := bc_local_date();
  t text := to_char(now() at time zone (select tz from bc_config where id = 1), 'HH24:MI');
  cur jsonb;
begin
  perform bc_check(p_secret);
  select coalesce(data->'sessions', '[]'::jsonb) into cur from bc_days where day = d;
  return bc_patch_day(p_secret, d, jsonb_build_object('sessions',
    coalesce(cur, '[]'::jsonb) || jsonb_build_array(jsonb_build_object('type', case when lower(p_type) like 'nat%' then 'natation' else 'salle' end, 't', t))));
end $$;

-- Siri / Raccourcis : ajouter une ligne au pense-bête
create or replace function bc_add_todo(p_secret text, p_text text) returns void
language plpgsql security definer set search_path = public as $$
declare cur jsonb;
begin
  perform bc_check(p_secret);
  select coalesce(value, '[]'::jsonb) into cur from bc_state where key = 'todos';
  perform bc_put_state(p_secret, 'todos', coalesce(cur, '[]'::jsonb) || jsonb_build_array(jsonb_build_object(
    'id', to_hex((extract(epoch from clock_timestamp()) * 1000)::bigint), 'text', p_text, 'done', false)));
end $$;

-- Widget : la journée en cours + routines + pense-bête
create or replace function bc_today(p_secret text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d date := bc_local_date();
begin
  perform bc_check(p_secret);
  return jsonb_build_object(
    'date', d::text,
    'now', to_char(now() at time zone (select tz from bc_config where id = 1), 'HH24:MI'),
    'day', coalesce((select data from bc_days where day = d), '{}'::jsonb),
    'last7', coalesce((select jsonb_object_agg(day::text, data) from bc_days where day > d - 7), '{}'::jsonb),
    'routines', (select value from bc_state where key = 'routines'),
    'todos', (select value from bc_state where key = 'todos'),
    'prefs', (select value from bc_state where key = 'prefs')
  );
end $$;

-- Droits : seules les fonctions sont appelables depuis l'extérieur
revoke all on function bc_check(text) from public, anon, authenticated;
revoke all on function bc_local_date() from public, anon, authenticated;
grant execute on function bc_pull(text) to anon;
grant execute on function bc_patch_day(text, date, jsonb) to anon;
grant execute on function bc_put_state(text, text, jsonb) to anon;
grant execute on function bc_ingest(text, numeric, text, text, numeric, jsonb, date) to anon;
grant execute on function bc_add_session(text, text) to anon;
grant execute on function bc_add_todo(text, text) to anon;
grant execute on function bc_today(text) to anon;

-- Raccourcis : noter l'heure du coucher ou du lever « maintenant »
-- (automatisations iOS « Le coucher commence » / « Réveil »).
-- Un coucher après midi compte pour la nuit qui mène au lendemain.
create or replace function bc_sleep_mark(p_secret text, p_kind text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  tz text := (select tz from bc_config where id = 1);
  loc timestamp := now() at time zone tz;
  t text := to_char(loc, 'HH24:MI');
  d date := loc::date;
  s jsonb;
  m int;
begin
  perform bc_check(p_secret);
  if lower(p_kind) like 'couch%' and extract(hour from loc) >= 12 then d := d + 1; end if;
  select coalesce(data->'sleep', '{}'::jsonb) into s from bc_days where day = d;
  s := coalesce(s, '{}'::jsonb);
  if lower(p_kind) like 'couch%' then s := s || jsonb_build_object('bed', t);
  else s := s || jsonb_build_object('wake', t); end if;
  if s ? 'bed' and s ? 'wake' then
    m := extract(epoch from ((s->>'wake')::time - (s->>'bed')::time)) / 60;
    if m < 0 then m := m + 1440; end if;
    s := s || jsonb_build_object('min', m);
  end if;
  return bc_patch_day(p_secret, d, jsonb_build_object('sleep', s));
end $$;
grant execute on function bc_sleep_mark(text, text) to anon;

-- Google Agenda : adresse secrète au format iCal, lue par la fonction « bc »
alter table bc_config add column if not exists ical text;
create or replace function bc_get_ical(p_secret text) returns text
language plpgsql security definer set search_path = public as $$
begin
  perform bc_check(p_secret);
  return (select ical from bc_config where id = 1);
end $$;
create or replace function bc_set_ical(p_secret text, p_url text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform bc_check(p_secret);
  update bc_config set ical = nullif(trim(p_url), '') where id = 1;
end $$;
grant execute on function bc_get_ical(text) to anon;
grant execute on function bc_set_ical(text, text) to anon;

-- Ton code d'accès (choisis une phrase longue, par ex. 4 mots au hasard)
insert into bc_config(id, secret) values (1, 'CHANGE-MOI')
on conflict (id) do update set secret = excluded.secret;
