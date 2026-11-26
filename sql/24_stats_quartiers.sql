-- ═══════════════════════════════════════════════════════════════════
-- 24 — STATISTIQUES DE PRIX PAR QUARTIER (26/11/2026)
-- À jouer dans le SQL Editor du CRM (projet dukwtseqticijlvrmkgz). Rejouable.
-- Dépend de 16, 18 (pg_cron), 22 et 23.
-- ═══════════════════════════════════════════════════════════════════
--
-- POURQUOI : la page publique « Trouver mon quartier » de selogercm.com
-- compare un budget au prix/m² DEMANDÉ dans chaque quartier. Elle ne lira
-- jamais cette base : un export (phase 3) en tirera un JSON statique
-- d'agrégats. Ici, on calcule les agrégats.
--
-- PÉRIMÈTRE (décidé le 26/11/2026) : TERRAINS seuls, à Douala et sa
-- périphérie (quartiers.ville = 'Douala'). Le bâti attend qu'on sache
-- distinguer surface du terrain et surface bâtie.
--
-- CE SONT DES PRIX DEMANDÉS dans des annonces de groupes, pas des prix de
-- transaction.
--
-- MÉTHODE, dans l'ordre — chaque annonce reçoit un sort (vue
-- stats_terrains_tri), relisible une par une :
--
--   0. Retenue : vente, offre reconnue (analysee / promue / ecartee),
--      terrain, quartier de Douala, prix ET surface, publiée dans la
--      fenêtre (12 mois par défaut).
--   1. « doublon » : même quartier, même surface, même prix. L'empreinte
--      de sql/16 n'attrape que le texte identique ; un bien reformulé ou
--      reposté par un autre confrère passait. On garde la plus récente.
--   2. « hors_bornes » : surface hors de 50–20 000 m², ou prix/m² hors de
--      2 000–3 000 000 FCFA. Au-delà de 2 ha, c'est un autre marché
--      (grandes terres à 500 FCFA/m²) ; sous 2 000 FCFA/m² ou au-delà de
--      3 M, l'audit n'a trouvé que des erreurs de lecture (un frais pris
--      pour un prix, un total pris pour un prix au m²).
--   3. « aberrant » : par quartier, sur le LOGARITHME du prix/m², hors de
--      [Q1 − 1,5 × IQR ; Q3 + 1,5 × IQR] (Tukey). Le logarithme, parce que
--      les prix se répartissent en multiplicatif : 30 000 et 120 000 sont
--      aussi éloignés de 60 000. Par quartier, parce qu'un 1,4 M/m² est
--      normal à Bonanjo et absurde à Lendi. Appliqué seulement si le
--      quartier a au moins 8 annonces après l'étape 2 : en dessous, un
--      quartile ne veut rien dire.
--   4. « garde » : tout le reste. P25, médiane, P75 sont calculés sur
--      elles. Un quartier est PUBLIABLE à partir de 15 annonces gardées.
--
-- Tous les seuils sont dans stats_quartiers_params (une ligne), modifiables
-- sans toucher au code ; le rafraîchissement suivant les applique.
-- ═══════════════════════════════════════════════════════════════════

do $$
begin
  if to_regclass('public.quartiers') is null
     or not exists (select 1 from information_schema.columns
                     where table_schema = 'public' and table_name = 'annonces_captees'
                       and column_name = 'quartier_id') then
    raise exception 'Jouer sql/22_quartiers.sql (et 23) avant ce fichier.';
  end if;
end $$;


-- ─────────────────────────────────────────────────────────────────
-- 1 · LES PARAMÈTRES — une seule ligne
-- ─────────────────────────────────────────────────────────────────
create table if not exists public.stats_quartiers_params (
  id            integer primary key default 1 check (id = 1),
  fenetre_mois  integer not null default 12  check (fenetre_mois between 1 and 60),
  seuil_n       integer not null default 15  check (seuil_n >= 1),
  surface_min   integer not null default 50,
  surface_max   integer not null default 20000,
  ppm2_min      integer not null default 2000,
  ppm2_max      integer not null default 3000000,
  iqr_k         numeric not null default 1.5 check (iqr_k > 0),
  iqr_n_min     integer not null default 8   check (iqr_n_min >= 4),
  updated_at    timestamptz not null default now()
);

insert into public.stats_quartiers_params (id) values (1) on conflict (id) do nothing;


-- ─────────────────────────────────────────────────────────────────
-- 2 · LES AGRÉGATS ET LEUR JOURNAL
-- ─────────────────────────────────────────────────────────────────
create table if not exists public.stats_quartiers (
  quartier_id         integer not null references public.quartiers(id) on delete cascade,
  type_bien           text not null check (type_bien in ('terrain', 'bati')),
  n_brut              integer not null,   -- annonces retenues (étape 0)
  n_doublons          integer not null,
  n_hors_bornes       integer not null,
  n_aberrantes        integer not null,
  n                   integer not null,   -- annonces gardées : la base du calcul
  prix_m2_p25         integer,
  prix_m2_median      integer,
  prix_m2_p75         integer,
  prix_m2_min         integer,
  prix_m2_max         integer,
  part_titre_foncier  numeric,            -- part des gardées citant un titre foncier
  premiere_annonce    timestamptz,
  derniere_annonce    timestamptz,
  publiable           boolean not null,   -- n >= seuil_n ; sinon « données insuffisantes »
  fenetre_mois        integer not null,
  seuil_n             integer not null,
  calcule_le          timestamptz not null default now(),
  primary key (quartier_id, type_bien)
);

create table if not exists public.stats_quartiers_journal (
  id          serial primary key,
  calcule_le  timestamptz not null default now(),
  parametres  jsonb not null,
  resultat    jsonb not null
);

do $$
declare t text; a text;
begin
  foreach t in array array['stats_quartiers_params', 'stats_quartiers', 'stats_quartiers_journal'] loop
    execute format('alter table public.%I enable row level security', t);
    foreach a in array array['select', 'insert', 'update', 'delete'] loop
      if not exists (select 1 from pg_policies
                      where schemaname = 'public' and tablename = t and policyname = t || '_auth_' || a) then
        execute format(
          'create policy %I on public.%I as permissive for %s to authenticated %s',
          t || '_auth_' || a, t, a,
          case a
            when 'insert' then 'with check (true)'
            when 'update' then 'using (true) with check (true)'
            else 'using (true)'
          end);
      end if;
    end loop;
  end loop;
end $$;


-- ─────────────────────────────────────────────────────────────────
-- 3 · LE SORT DE CHAQUE ANNONCE
-- security_invoker : RLS de celui qui lit, la clé anon n'y voit rien.
-- Aucun texte d'annonce, aucun contact : des nombres et un booléen.
-- ─────────────────────────────────────────────────────────────────
create or replace view public.stats_terrains_tri
with (security_invoker = true) as
with p as (
  select * from public.stats_quartiers_params where id = 1
),
base as (
  select a.id, a.quartier_id,
         coalesce(a.posted_at, a.created_at) as date_annonce,
         a.price, a.surface_m2,
         a.price::numeric / a.surface_m2 as ppm2,
         coalesce(a.message ~* '(titre[[:space:]]+foncier|\mT\.?F\M)', false) as titre_foncier_cite,
         row_number() over (partition by a.quartier_id, a.surface_m2, a.price
                            order by coalesce(a.posted_at, a.created_at) desc, a.id desc) as rang_doublon
    from public.annonces_captees a
    join public.quartiers q on q.id = a.quartier_id and q.ville = 'Douala'
   cross join p
   where a.rent_sale = 'sale'
     and a.statut in ('analysee', 'promue', 'ecartee')
     and a.type = 'plots-of-land'
     and a.price > 0 and a.surface_m2 > 0
     and coalesce(a.posted_at, a.created_at) >= now() - make_interval(months => p.fenetre_mois)
),
bornes as (
  select b.*,
         case
           when b.rang_doublon > 1 then 'doublon'
           when b.surface_m2 < p.surface_min or b.surface_m2 > p.surface_max
             or b.ppm2 < p.ppm2_min or b.ppm2 > p.ppm2_max then 'hors_bornes'
         end as tri_avant_iqr
    from base b cross join p
),
quartiles as (
  select quartier_id, count(*) as n,
         percentile_cont(0.25) within group (order by ln(ppm2)::float8) as q1,
         percentile_cont(0.75) within group (order by ln(ppm2)::float8) as q3
    from bornes
   where tri_avant_iqr is null
   group by quartier_id
)
select b.id, b.quartier_id, b.date_annonce, b.price, b.surface_m2,
       round(b.ppm2)::integer as prix_m2,
       b.titre_foncier_cite,
       coalesce(b.tri_avant_iqr,
         case when qq.n >= p.iqr_n_min
               and (ln(b.ppm2)::float8 < qq.q1 - p.iqr_k * (qq.q3 - qq.q1)
                 or ln(b.ppm2)::float8 > qq.q3 + p.iqr_k * (qq.q3 - qq.q1))
              then 'aberrant' else 'garde' end) as tri
  from bornes b
 cross join p
  left join quartiles qq on qq.quartier_id = b.quartier_id;

revoke all on public.stats_terrains_tri from anon;


-- ─────────────────────────────────────────────────────────────────
-- 4 · LE RAFRAÎCHISSEMENT
-- Relance d'abord le rattachement (les annonces importées depuis le
-- dernier passage n'ont pas encore de quartier), puis recalcule tout.
-- Une seule transaction : un lecteur voit l'ancien état ou le nouveau,
-- jamais un mélange.
-- ─────────────────────────────────────────────────────────────────
create or replace function public.stats_quartiers_rafraichir()
returns jsonb
language plpgsql
as $$
declare
  p          public.stats_quartiers_params%rowtype;
  rattache   jsonb;
  resultat   jsonb;
begin
  select * into p from public.stats_quartiers_params where id = 1;
  if not found then
    raise exception 'stats_quartiers_params vide : rejouer sql/24.';
  end if;

  rattache := public.quartiers_rattacher();

  delete from public.stats_quartiers where type_bien = 'terrain';

  insert into public.stats_quartiers (
    quartier_id, type_bien, n_brut, n_doublons, n_hors_bornes, n_aberrantes, n,
    prix_m2_p25, prix_m2_median, prix_m2_p75, prix_m2_min, prix_m2_max,
    part_titre_foncier, premiere_annonce, derniere_annonce,
    publiable, fenetre_mois, seuil_n, calcule_le)
  select t.quartier_id, 'terrain',
         count(*),
         count(*) filter (where t.tri = 'doublon'),
         count(*) filter (where t.tri = 'hors_bornes'),
         count(*) filter (where t.tri = 'aberrant'),
         count(*) filter (where t.tri = 'garde'),
         round(percentile_cont(0.25) within group (order by t.prix_m2) filter (where t.tri = 'garde')),
         round(percentile_cont(0.50) within group (order by t.prix_m2) filter (where t.tri = 'garde')),
         round(percentile_cont(0.75) within group (order by t.prix_m2) filter (where t.tri = 'garde')),
         min(t.prix_m2) filter (where t.tri = 'garde'),
         max(t.prix_m2) filter (where t.tri = 'garde'),
         round(avg(t.titre_foncier_cite::int) filter (where t.tri = 'garde'), 2),
         min(t.date_annonce) filter (where t.tri = 'garde'),
         max(t.date_annonce) filter (where t.tri = 'garde'),
         count(*) filter (where t.tri = 'garde') >= p.seuil_n,
         p.fenetre_mois, p.seuil_n, now()
    from public.stats_terrains_tri t
   group by t.quartier_id;

  select jsonb_build_object(
           'rattachement', rattache,
           'quartiers', count(*),
           'publiables', count(*) filter (where publiable),
           'annonces_brutes', coalesce(sum(n_brut), 0),
           'annonces_gardees', coalesce(sum(n), 0),
           'annonces_gardees_publiables', coalesce(sum(n) filter (where publiable), 0))
    into resultat
    from public.stats_quartiers where type_bien = 'terrain';

  insert into public.stats_quartiers_journal (parametres, resultat)
  values (to_jsonb(p), resultat);

  return resultat;
end;
$$;

revoke execute on function public.stats_quartiers_rafraichir() from public, anon;
grant  execute on function public.stats_quartiers_rafraichir() to authenticated;


-- ─────────────────────────────────────────────────────────────────
-- 5 · CHAQUE LUNDI À 5H00 (Douala) = 4H00 UTC
-- Après les exports de groupes du week-end. cron.schedule remplace la
-- tâche du même nom : rejouer ne crée pas de doublon. pg_cron est activé
-- par sql/18.
-- ─────────────────────────────────────────────────────────────────
do $$
begin
  if to_regnamespace('cron') is null then
    raise notice 'pg_cron absent : jouer sql/18 puis rejouer ce fichier, ou rafraîchir à la main.';
  else
    perform cron.schedule('stats-quartiers-hebdo', '0 4 * * 1',
                          'select public.stats_quartiers_rafraichir();');
  end if;
end $$;


-- ─────────────────────────────────────────────────────────────────
-- 6 · PREMIER CALCUL
-- ─────────────────────────────────────────────────────────────────
select public.stats_quartiers_rafraichir();


-- ─────────────────────────────────────────────────────────────────
-- CONTRÔLE — une cellule JSON, à recopier.
-- ─────────────────────────────────────────────────────────────────
select jsonb_build_object(
  'tache_planifiee', (select jsonb_build_object('nom', jobname, 'horaire', schedule, 'active', active)
                        from cron.job where jobname = 'stats-quartiers-hebdo'),
  'dernier_calcul', (select resultat from public.stats_quartiers_journal order by id desc limit 1),
  'sorts', (select jsonb_object_agg(tri, n) from
             (select tri, count(*) n from public.stats_terrains_tri group by 1) s),
  'douala_garde', (select jsonb_build_object(
        'n', count(*),
        'p25', round(percentile_cont(0.25) within group (order by prix_m2)),
        'p50', round(percentile_cont(0.50) within group (order by prix_m2)),
        'p75', round(percentile_cont(0.75) within group (order by prix_m2)))
      from public.stats_terrains_tri where tri = 'garde'),
  'par_quartier', (select jsonb_agg(jsonb_build_object(
        'q', q.nom, 'zone', q.zone, 'brut', s.n_brut, 'dbl', s.n_doublons,
        'born', s.n_hors_bornes, 'aber', s.n_aberrantes, 'n', s.n,
        'p25', s.prix_m2_p25, 'med', s.prix_m2_median, 'p75', s.prix_m2_p75,
        'min', s.prix_m2_min, 'max', s.prix_m2_max, 'tf', s.part_titre_foncier,
        'pub', s.publiable) order by s.n desc, q.nom)
      from public.stats_quartiers s join public.quartiers q on q.id = s.quartier_id
     where s.type_bien = 'terrain' and s.n_brut >= 5)
) as controle;
