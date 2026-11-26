-- ═══════════════════════════════════════════════════════════════════
-- 25 — PRÉCISION DE LA MÉDIANE ET NIVEAU DE PUBLICATION (26/11/2026)
-- À jouer dans le SQL Editor du CRM (projet dukwtseqticijlvrmkgz). Rejouable.
-- Dépend de 24.
-- ═══════════════════════════════════════════════════════════════════
--
-- POURQUOI : « n ≥ 15 » était une convention, pas une mesure. La
-- précision d'une médiane dépend autant de la DISPERSION des prix que du
-- nombre d'annonces : 8 annonces homogènes à Bonanjo valent 28 annonces à
-- Bonapriso ; 26 annonces dispersées à Lendi restent floues.
--
-- LA MESURE : intervalle de confiance à 95 % de la médiane, sans
-- hypothèse sur la forme de la distribution (méthode des rangs). Les
-- prix gardés d'un quartier étant triés, la médiane vraie se trouve entre
-- le k-ième et le (n−k+1)-ième avec une probabilité ≥ 95 %, où k est le
-- plus grand rang tel que P(Binomiale(n, ½) ≤ k−1) ≤ 2,5 %.
--   n = 8  → [1er ; 8e]  (toute l'étendue)
--   n = 10 → [2e ; 9e]
--   n = 15 → [4e ; 12e]
--   n = 30 → [10e ; 21e]
-- precision_mediane = (ic_haut − ic_bas) / (2 × médiane) : la
-- demi-largeur relative. 0,30 se lit « ± 30 % ».
--
-- ⚠ Une borne basse : ces intervalles supposent des annonces
-- indépendantes. Un confrère qui reposte une variante, un lotissement aux
-- lots identiques, des prix demandés et non conclus — l'incertitude réelle
-- est plus large.
--
-- LES NIVEAUX (décidés le 26/11/2026) :
--   fiable      : n ≥ seuil_n (10)            et précision ≤ 30 %
--                 → la page classe en 4 niveaux (P25 / médiane / P75) ;
--   indicatif   : n ≥ seuil_n_indicatif (8)   et précision ≤ 30 %
--                 → la page n'emploie que la médiane : « peu d'annonces » ;
--   insuffisant : le reste → « données insuffisantes ».
-- `publiable` = niveau ≠ 'insuffisant'.
-- ═══════════════════════════════════════════════════════════════════

do $$
begin
  if to_regclass('public.stats_quartiers') is null then
    raise exception 'Jouer sql/24_stats_quartiers.sql avant ce fichier.';
  end if;
end $$;


-- ─────────────────────────────────────────────────────────────────
-- 1 · PARAMÈTRES ET COLONNES (ajoutés, rien n'est retiré)
-- ─────────────────────────────────────────────────────────────────
alter table public.stats_quartiers_params
  add column if not exists seuil_n_indicatif integer not null default 8;
alter table public.stats_quartiers_params
  add column if not exists precision_max numeric not null default 0.30;

-- Décision du 26/11/2026 : le seuil « fiable » passe de 15 à 10, la
-- précision faisant désormais le tri. Seulement s'il vaut encore la
-- valeur d'origine : un réglage fait depuis n'est pas écrasé.
update public.stats_quartiers_params
   set seuil_n = 10, updated_at = now()
 where id = 1 and seuil_n = 15;

alter table public.stats_quartiers add column if not exists ic_bas            integer;
alter table public.stats_quartiers add column if not exists ic_haut           integer;
alter table public.stats_quartiers add column if not exists precision_mediane numeric;
alter table public.stats_quartiers add column if not exists niveau            text;
alter table public.stats_quartiers add column if not exists seuil_n_indicatif integer;
alter table public.stats_quartiers add column if not exists precision_max     numeric;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'stats_quartiers_niveau_check') then
    alter table public.stats_quartiers add constraint stats_quartiers_niveau_check
      check (niveau is null or niveau in ('fiable', 'indicatif', 'insuffisant'));
  end if;
end $$;


-- ─────────────────────────────────────────────────────────────────
-- 2 · LE RANG DE LA BORNE BASSE
-- Calcul exact de la loi binomiale, en logarithmes : pas de dépassement
-- quel que soit n. Rend au moins 1 (sous n = 6, l'intervalle ne peut
-- atteindre 95 % : il vaut alors toute l'étendue).
-- ─────────────────────────────────────────────────────────────────
create or replace function public.rang_ic_mediane(n integer, alpha float8 default 0.05)
returns integer
language plpgsql
immutable
parallel safe
as $$
declare
  log_pmf float8;
  cdf     float8 := 0;
  k       integer := 0;
begin
  if n is null or n < 1 then
    return null;
  end if;
  log_pmf := n * ln(0.5);                    -- P(B = 0)
  while k < n and cdf + exp(log_pmf) <= alpha / 2 loop
    cdf := cdf + exp(log_pmf);
    log_pmf := log_pmf + ln((n - k)::float8 / (k + 1));   -- P(B = k+1)
    k := k + 1;
  end loop;
  return greatest(k, 1);
end;
$$;


-- ─────────────────────────────────────────────────────────────────
-- 3 · LE RAFRAÎCHISSEMENT, AVEC PRÉCISION ET NIVEAU
-- Remplace celui de 24 : même nom, même signature, même tâche planifiée.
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
         false,                                   -- fixé ci-dessous
         p.fenetre_mois, p.seuil_n, now()
    from public.stats_terrains_tri t
   group by t.quartier_id;

  -- Bornes de l'intervalle : les prix de rang k et n−k+1 parmi les gardées.
  with g as (
    select quartier_id, prix_m2,
           row_number() over (partition by quartier_id order by prix_m2, id) as r,
           count(*)     over (partition by quartier_id) as n
      from public.stats_terrains_tri
     where tri = 'garde'
  ),
  ic as (
    select quartier_id,
           max(prix_m2) filter (where r = public.rang_ic_mediane(n::int))         as bas,
           max(prix_m2) filter (where r = n - public.rang_ic_mediane(n::int) + 1) as haut
      from g group by quartier_id
  )
  update public.stats_quartiers s
     set ic_bas  = ic.bas,
         ic_haut = ic.haut,
         precision_mediane = case when s.prix_m2_median > 0
                                  then round((ic.haut - ic.bas)::numeric / (2 * s.prix_m2_median), 3) end
    from ic
   where s.quartier_id = ic.quartier_id and s.type_bien = 'terrain';

  update public.stats_quartiers s
     set niveau = case
                    when s.n >= p.seuil_n           and s.precision_mediane <= p.precision_max then 'fiable'
                    when s.n >= p.seuil_n_indicatif and s.precision_mediane <= p.precision_max then 'indicatif'
                    else 'insuffisant'
                  end,
         seuil_n_indicatif = p.seuil_n_indicatif,
         precision_max     = p.precision_max
   where s.type_bien = 'terrain';

  update public.stats_quartiers
     set publiable = (niveau <> 'insuffisant')
   where type_bien = 'terrain';

  select jsonb_build_object(
           'rattachement', rattache,
           'quartiers', count(*),
           'fiables', count(*) filter (where niveau = 'fiable'),
           'indicatifs', count(*) filter (where niveau = 'indicatif'),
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
-- 4 · RECALCUL
-- ─────────────────────────────────────────────────────────────────
select public.stats_quartiers_rafraichir();


-- ─────────────────────────────────────────────────────────────────
-- CONTRÔLE — une cellule JSON.
-- Attendu : rangs_ic = {"8":1,"10":2,"15":4,"30":10}.
-- ─────────────────────────────────────────────────────────────────
select jsonb_build_object(
  'parametres', (select to_jsonb(p) from public.stats_quartiers_params p where id = 1),
  'rangs_ic', jsonb_build_object('8', public.rang_ic_mediane(8), '10', public.rang_ic_mediane(10),
                                 '15', public.rang_ic_mediane(15), '30', public.rang_ic_mediane(30)),
  'dernier_calcul', (select resultat from public.stats_quartiers_journal order by id desc limit 1),
  'par_quartier', (select jsonb_agg(jsonb_build_object(
        'q', q.nom, 'n', s.n, 'p25', s.prix_m2_p25, 'med', s.prix_m2_median, 'p75', s.prix_m2_p75,
        'ic', jsonb_build_array(s.ic_bas, s.ic_haut), 'prec', s.precision_mediane,
        'niveau', s.niveau) order by s.niveau, s.n desc)
      from public.stats_quartiers s join public.quartiers q on q.id = s.quartier_id
     where s.type_bien = 'terrain' and s.n >= 5)
) as controle;
