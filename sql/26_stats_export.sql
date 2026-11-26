-- ═══════════════════════════════════════════════════════════════════
-- 26 — EXPORT PUBLIC DES STATISTIQUES DE QUARTIER (26/11/2026)
-- À jouer dans le SQL Editor du CRM (projet dukwtseqticijlvrmkgz). Rejouable.
-- Dépend de 22 et 25.
-- ═══════════════════════════════════════════════════════════════════
--
-- Ce que la page publique « Trouver mon quartier » de selogercm.com a le
-- droit de savoir, et RIEN d'autre, en un seul objet JSON. Le script
-- tools/export-quartiers.js du dépôt du site l'appelle, vérifie le
-- résultat et l'écrit dans data/quartiers-terrains.json, servi tel quel
-- par Netlify. La page ne parle jamais à cette base.
--
-- CE QUI SORT, par quartier de Douala ayant au moins une annonce gardée :
--   · fiable      : n, P25, médiane, P75, part citant un titre foncier,
--                   date de la dernière annonce ;
--   · indicatif   : n, médiane seule (les quartiles d'un si petit
--                   échantillon ne veulent rien dire) ;
--   · insuffisant : n seul, pour afficher « données insuffisantes ».
--   Plus le nom, la zone et les coordonnées du quartier.
--
-- CE QUI NE SORT PAS : ni annonce, ni texte, ni contact, ni auteur, ni
-- groupe ; pas de minimum ni de maximum (ce sont les prix d'annonces
-- isolées) ; pas d'intervalle de confiance (outil interne).
--
-- Les prix sont arrondis au millier de FCFA : 126 250 devient 126 000.
-- Afficher l'unité aurait laissé croire à une précision que des prix
-- demandés n'ont pas.
-- ═══════════════════════════════════════════════════════════════════

do $$
begin
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'stats_quartiers'
                    and column_name = 'niveau') then
    raise exception 'Jouer sql/25_stats_precision.sql avant ce fichier.';
  end if;
end $$;

create or replace function public.stats_quartiers_export()
returns jsonb
language sql
stable
as $$
  with p as (
    select * from public.stats_quartiers_params where id = 1
  ),
  s as (
    select s.*, q.slug, q.nom, q.zone, q.lat, q.lng
      from public.stats_quartiers s
      join public.quartiers q on q.id = s.quartier_id and q.ville = 'Douala'
     where s.type_bien = 'terrain' and s.n > 0
  ),
  arr as (
    select s.*,
           (round(s.prix_m2_p25    / 1000.0) * 1000)::integer as p25_r,
           (round(s.prix_m2_median / 1000.0) * 1000)::integer as med_r,
           (round(s.prix_m2_p75    / 1000.0) * 1000)::integer as p75_r
      from s
  )
  select jsonb_build_object(
    'version', 1,
    'type_bien', 'terrain',
    'ville', 'Douala',
    'avertissement', 'Prix demandés dans les annonces, indicatifs, hors négociation.',
    'calcule_le', (select max(calcule_le) from arr),
    'periode', jsonb_build_object(
        'debut', (select to_char(min(premiere_annonce), 'YYYY-MM-DD') from arr),
        'fin',   (select to_char(max(derniere_annonce), 'YYYY-MM-DD') from arr)),
    'methode', (select jsonb_build_object(
        'fenetre_mois', p.fenetre_mois,
        'seuil_fiable', p.seuil_n,
        'seuil_indicatif', p.seuil_n_indicatif,
        'precision_max', p.precision_max,
        'surface_m2', jsonb_build_array(p.surface_min, p.surface_max),
        'prix_m2', jsonb_build_array(p.ppm2_min, p.ppm2_max)) from p),
    'quartiers', coalesce((select jsonb_agg(
        case a.niveau
          when 'fiable' then jsonb_build_object(
            'slug', a.slug, 'nom', a.nom, 'zone', a.zone, 'lat', a.lat, 'lng', a.lng,
            'niveau', 'fiable', 'n', a.n,
            'p25', a.p25_r, 'mediane', a.med_r, 'p75', a.p75_r,
            'part_titre_foncier', a.part_titre_foncier,
            'derniere_annonce', to_char(a.derniere_annonce, 'YYYY-MM-DD'))
          when 'indicatif' then jsonb_build_object(
            'slug', a.slug, 'nom', a.nom, 'zone', a.zone, 'lat', a.lat, 'lng', a.lng,
            'niveau', 'indicatif', 'n', a.n,
            'mediane', a.med_r,
            'derniere_annonce', to_char(a.derniere_annonce, 'YYYY-MM-DD'))
          else jsonb_build_object(
            'slug', a.slug, 'nom', a.nom, 'zone', a.zone, 'lat', a.lat, 'lng', a.lng,
            'niveau', 'insuffisant', 'n', a.n)
        end
        order by case a.niveau when 'fiable' then 0 when 'indicatif' then 1 else 2 end,
                 a.prix_m2_median, a.nom)
      from arr a), '[]'::jsonb)
  );
$$;

-- Le script l'appelle avec la clé service_role. Ni anon, ni le public :
-- rien n'est exposé avant d'être relu et commité dans le dépôt du site.
revoke execute on function public.stats_quartiers_export() from public, anon;
grant  execute on function public.stats_quartiers_export() to authenticated, service_role;


-- CONTRÔLE : l'export tel que le script le recevra.
select public.stats_quartiers_export() as export;
