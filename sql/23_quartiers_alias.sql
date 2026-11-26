-- ═══════════════════════════════════════════════════════════════════
-- 23 — QUARTIERS : ALIAS ET VILLES HORS ZONE (26/11/2026)
-- À jouer dans le SQL Editor du CRM (projet dukwtseqticijlvrmkgz). Rejouable.
-- Dépend de 22.
-- ═══════════════════════════════════════════════════════════════════
--
-- Ce que sql/controle_quartiers.sql a montré après 22 :
--
-- 1. Des variantes encore inconnues : « Bonadjo » (Bonanjo),
--    « Ndogbassi » (Ndogpassi), « Nkouabang », « Nkomtou », « Juivance »,
--    « Cité Palmier ». Et des lieux que les adresses situent :
--    « Borne 10 » et « Happy » à Odza, « Binguela » à Mbankomo,
--    « Yachika / Yatika » à Nyalla, « Ngombè » après Lendi (« douala 5e »).
--
-- 2. Des ventes hors de Douala ET de Yaoundé : Kribi, Mfou, Mbalmayo,
--    Edéa, Soa, Obala, Limbé, Bafoussam. Elles restaient « non
--    rattachées » et noyaient la liste à corriger. Elles sont désormais
--    reconnues, sous la ville « Autre », et écartées comme Yaoundé.
--
-- 3. Un ITINÉRAIRE n'est pas un lieu (même règle que sql/14 pour le code
--    ville) : dans « Japoma, route de Kribi », Kribi ne doit pas gagner.
--    quartier_trouver retire désormais de l'adresse « route / axe /
--    autoroute / direction / sortie / vers [de] <ville> » avant de chercher.
--
-- 4. « Madagascar » est cherché dans les adresses (« derrière la Mobil
--    Madagascar ») : dans une annonce de Douala, c'est le quartier.
--
-- La périphérie s'étend : PK28 à PK40 (« pk33 yabassi », « pk36 »),
-- Diwom, Dibamba, Souza.
-- ═══════════════════════════════════════════════════════════════════

do $$
begin
  if to_regclass('public.quartiers') is null then
    raise exception 'Jouer sql/22_quartiers.sql avant ce fichier.';
  end if;
end $$;

-- Élargie, pas restreinte : toute ligne valide hier l'est encore.
alter table public.quartiers drop constraint if exists quartiers_ville_check;
alter table public.quartiers add constraint quartiers_ville_check
  check (ville in ('Douala', 'Yaoundé', 'Autre'));


-- ─────────────────────────────────────────────────────────────────
-- 1 · NOUVEAUX LIEUX
-- ─────────────────────────────────────────────────────────────────
insert into public.quartiers (nom, slug, ville, zone, alias, recherche_libre) values
  ('Ngombè',     'ngombe',     'Douala',  'Douala V',   array['Ngombe']::text[], true),
  ('Diwom',      'diwom',      'Douala',  'Périphérie', array[]::text[], true),
  ('Dibamba',    'dibamba',    'Douala',  'Périphérie', array[]::text[], true),
  ('Souza',      'souza',      'Douala',  'Périphérie', array[]::text[], true),
  ('Nsimalen',   'nsimalen',   'Yaoundé', null, array[]::text[], true),
  ('Nkolafamba', 'nkolafamba', 'Yaoundé', null, array[]::text[], true),
  -- « coron yde, à côté de l'UCAC » : Yaoundé sans quartier dit. Écarté comme les autres.
  ('Yaoundé (sans quartier)', 'yaounde-sans-quartier', 'Yaoundé', null, array['Yaoundé', 'Yde']::text[], true),
  ('Kribi',      'kribi',      'Autre',   null, array['Londji', 'Ebome']::text[], true),
  ('Mfou',       'mfou',       'Autre',   null, array[]::text[], true),
  ('Mbalmayo',   'mbalmayo',   'Autre',   null, array[]::text[], true),
  ('Edéa',       'edea',       'Autre',   null, array[]::text[], true),
  ('Soa',        'soa',        'Autre',   null, array[]::text[], true),
  ('Obala',      'obala',      'Autre',   null, array['Batchenga']::text[], true),
  ('Limbé',      'limbe',      'Autre',   null, array[]::text[], true),
  ('Bafoussam',  'bafoussam',  'Autre',   null, array[]::text[], true)
on conflict (nom) do update set
  alias      = array(select distinct x from unnest(public.quartiers.alias || excluded.alias) x order by x),
  updated_at = now();

insert into public.quartiers (nom, slug, ville, zone, alias, recherche_libre)
select 'PK' || n, 'pk' || n, 'Douala', 'Périphérie', array[]::text[], true
  from generate_series(28, 40) n
on conflict (nom) do nothing;


-- ─────────────────────────────────────────────────────────────────
-- 2 · ALIAS
-- ─────────────────────────────────────────────────────────────────
with ajout(nom, alias) as (values
  ('Bonanjo',           array['Bonadjo']),
  ('Ndogpassi',         array['Ndogbassi']),
  ('Nkoabang',          array['Nkouabang']),
  ('Nkometou',          array['Nkomtou', 'Kometou']),
  ('Jouvence',          array['Juivance']),
  ('Cité des Palmiers', array['Cité Palmier']),
  ('Nyalla',            array['Yatika', 'Yachika', 'Yachica']),
  ('Odza',              array['Borne 10', 'Borne10', 'Happy']),
  ('Mbankomo',          array['Binguela', 'Binguela 2'])
)
update public.quartiers q
   set alias = array(select distinct x from unnest(q.alias || a.alias) x order by x),
       updated_at = now()
  from ajout a
 where q.nom = a.nom
   and not (q.alias @> a.alias);

update public.quartiers set recherche_libre = true, updated_at = now()
 where nom = 'Madagascar' and not recherche_libre;


-- ─────────────────────────────────────────────────────────────────
-- 3 · UN ITINÉRAIRE N'EST PAS UN LIEU
-- Même signature que dans 22 : seul le nettoyage de l'adresse change.
-- ─────────────────────────────────────────────────────────────────
create or replace function public.quartier_trouver(p_district text, p_address text)
returns table (quartier_id integer, source text)
language sql
stable
as $$
  with noms as (
    select q.id, q.recherche_libre,
           public.quartier_cle(n)  as cle,
           public.quartier_mots(n) as mots
      from public.quartiers q
     cross join lateral unnest(array[q.nom] || q.alias) as n
     where q.actif
  ),
  entree as (
    select public.quartier_cle(p_district)  as d_cle,
           public.quartier_mots(p_district) as d_mots,
           public.quartier_mots(regexp_replace(
             public.quartier_mots(p_address),
             ' (route|rte|axe|autoroute|direction|sortie|vers)( de| du| d| la)? (yaounde|kribi|edea|limbe|bafoussam|yabassi|mbanga|mfou|mbalmayo|soa|obala|douala)',
             ' ', 'g')) as a_mots
  ),
  candidats as (
    select 1 as rang, n.id, 'district' as src, 0 as pos, 0 as len
      from noms n, entree e where n.cle = e.d_cle
    union all
    select 2, n.id, 'district', strpos(e.d_mots, n.mots), length(n.mots)
      from noms n, entree e where n.recherche_libre and strpos(e.d_mots, n.mots) > 0
    union all
    select 3, n.id, 'adresse', strpos(e.a_mots, n.mots), length(n.mots)
      from noms n, entree e where n.recherche_libre and strpos(e.a_mots, n.mots) > 0
  )
  select id, src from candidats order by rang, pos, len desc, id limit 1;
$$;


-- ─────────────────────────────────────────────────────────────────
-- 4 · NOUVEAU RATTACHEMENT (les corrections « manuel » sont gardées)
-- ─────────────────────────────────────────────────────────────────
select public.quartiers_rattacher();


-- ─────────────────────────────────────────────────────────────────
-- CONTRÔLE — une cellule JSON. Attendu : alias_en_double = [].
-- ─────────────────────────────────────────────────────────────────
with v as (
  select a.*, q.ville, q.nom as q_nom
    from public.annonces_captees a
    left join public.quartiers q on q.id = a.quartier_id
   where a.rent_sale = 'sale' and a.statut in ('analysee', 'promue', 'ecartee')
)
select jsonb_build_object(
  'quartiers', (select jsonb_object_agg(ville, n) from
                 (select ville, count(*) n from public.quartiers group by 1) s),
  'alias_en_double', (select coalesce(jsonb_agg(c), '[]') from (
        select public.quartier_cle(n) c
          from public.quartiers q cross join lateral unnest(array[q.nom] || q.alias) n
         group by 1 having count(distinct q.id) > 1) d),
  'ventes_par_ville', (select jsonb_object_agg(coalesce(ville, 'non rattachée'), n)
                          from (select ville, count(*) n from v group by 1) s),
  'ventes_par_source', (select jsonb_object_agg(coalesce(quartier_source, 'aucun'), n)
                          from (select quartier_source, count(*) n from v group by 1) s),
  'terrains_douala_exploitables_par_quartier', (select jsonb_agg(jsonb_build_array(q_nom, n) order by n desc) from (
        select q_nom, count(*) n from v
         where ville = 'Douala' and type = 'plots-of-land' and price > 0 and surface_m2 > 0
         group by 1) s),
  'non_rattachees_terrains', (select count(*) from public.annonces_sans_quartier
                               where type = 'plots-of-land')
) as controle;
