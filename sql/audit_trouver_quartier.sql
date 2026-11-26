-- ═══════════════════════════════════════════════════════════════════
-- AUDIT « TROUVER MON QUARTIER » — PHASE 0 (26/11/2026)
-- À jouer dans le SQL Editor du CRM (projet dukwtseqticijlvrmkgz).
--
-- LECTURE SEULE : un seul SELECT, aucune écriture, aucun DDL.
-- Ne renvoie AUCUNE donnée personnelle : ni message, ni contact, ni
-- auteur, ni groupe. Seulement des comptes, des percentiles et, pour les
-- aberrations, id / type / prix / surface / quartier.
--
-- Le résultat tient dans UNE cellule JSON : la copier en entier
-- (clic sur la cellule → Copy) et la coller dans la conversation.
-- ═══════════════════════════════════════════════════════════════════

with base as (
  select a.*,
         case
           when a.type = 'plots-of-land' then 'terrain'
           when a.type in ('villa','house','duplex','building','apartment','studio') then 'bati'
           when a.type is null then 'inconnu'
           else 'autre'
         end as grp,
         case when a.price > 0 and a.surface_m2 > 0
              then a.price::numeric / a.surface_m2 end as ppm2
    from public.annonces_captees a
),
offres as (                       -- tout ce que l'analyse a reconnu comme un bien
  select * from base where statut in ('analysee','promue','ecartee')
),
ventes as (
  select * from offres where rent_sale = 'sale'
),
expl as (                         -- ventes exploitables : prix ET surface
  select * from ventes where ppm2 is not null
)
select jsonb_build_object(

  'total_lignes', (select count(*) from base),
  'par_statut',   (select jsonb_object_agg(statut, n) from
                    (select statut, count(*) n from base group by 1) s),
  'offres_par_transaction', (select jsonb_object_agg(coalesce(rent_sale,'null'), n) from
                    (select rent_sale, count(*) n from offres group by 1) s),

  'ventes_periode', (select jsonb_build_object(
                       'min_posted_at', min(posted_at), 'max_posted_at', max(posted_at),
                       'sans_date', count(*) filter (where posted_at is null))
                     from ventes),
  'ventes_par_mois', (select jsonb_object_agg(m, n order by m) from
                    (select to_char(coalesce(posted_at, created_at), 'YYYY-MM') m, count(*) n
                       from ventes group by 1) s),

  'ventes_par_type', (select jsonb_object_agg(coalesce(type,'null'), n) from
                    (select type, count(*) n from ventes group by 1) s),

  -- Taux de remplissage, sur les ventes
  'remplissage_ventes', (select jsonb_build_object(
      'n',            count(*),
      'type',         count(type),
      'price',        count(*) filter (where price > 0),
      'price_m2_annonce', count(*) filter (where price_m2 > 0),
      'surface_m2',   count(*) filter (where surface_m2 > 0),
      'district',     count(*) filter (where nullif(trim(district),'') is not null),
      'address',      count(*) filter (where nullif(trim(address),'') is not null),
      'district_ou_address', count(*) filter (where nullif(trim(district),'') is not null
                                               or nullif(trim(address),'') is not null),
      'posted_at',    count(posted_at),
      'bedrooms',     count(bedrooms),
      'titre_foncier_cite', count(*) filter (where message ~* '(titre[[:space:]]+foncier|\mT\.?F\M)'),
      'prix_et_surface', count(*) filter (where ppm2 is not null),
      'manquant_plusieurs_biens', count(*) filter (where 'plusieurs_biens' = any(manquant)),
      'manquant_prix_douteux',    count(*) filter (where 'prix_douteux'    = any(manquant)),
      'reliees_a_une_fiche',      count(property_id))
    from ventes),

  -- Valeurs distinctes de `district` sur les ventes, avec fréquence
  'district_valeurs', (select jsonb_agg(jsonb_build_array(d, n) order by n desc, d) from
                    (select coalesce(district,'∅') d, count(*) n from ventes group by 1) s),

  -- Ventes exploitables par quartier brut et par groupe, 12 derniers mois
  'exploitables_12m_par_quartier', (select jsonb_agg(jsonb_build_object(
          'district', d, 'terrain', t, 'bati', b, 'autre', o) order by t + b desc) from
        (select coalesce(district,'∅') d,
                count(*) filter (where grp = 'terrain') t,
                count(*) filter (where grp = 'bati') b,
                count(*) filter (where grp not in ('terrain','bati')) o
           from expl
          where coalesce(posted_at, created_at) >= now() - interval '12 months'
          group by 1) s),

  -- Distribution du prix au m² par groupe (toutes dates)
  'prix_m2_par_groupe', (select jsonb_object_agg(grp, st) from (
        select grp, jsonb_build_object(
          'n',   count(*),
          'min', round(min(ppm2)),
          'p01', round(percentile_cont(0.01) within group (order by ppm2)),
          'p05', round(percentile_cont(0.05) within group (order by ppm2)),
          'p25', round(percentile_cont(0.25) within group (order by ppm2)),
          'p50', round(percentile_cont(0.50) within group (order by ppm2)),
          'p75', round(percentile_cont(0.75) within group (order by ppm2)),
          'p95', round(percentile_cont(0.95) within group (order by ppm2)),
          'p99', round(percentile_cont(0.99) within group (order by ppm2)),
          'max', round(max(ppm2))) st
        from expl group by grp) s),

  -- Bornes suspectes (à confirmer à la lecture)
  'suspects', (select jsonb_build_object(
      'terrain_sous_2000_m2',  count(*) filter (where grp='terrain' and ppm2 < 2000),
      'terrain_sur_2M_m2',     count(*) filter (where grp='terrain' and ppm2 > 2000000),
      'bati_sous_20000_m2',    count(*) filter (where grp='bati' and ppm2 < 20000),
      'bati_sur_3M_m2',        count(*) filter (where grp='bati' and ppm2 > 3000000),
      'surface_sous_50',       count(*) filter (where surface_m2 < 50),
      'surface_sur_100000',    count(*) filter (where surface_m2 > 100000),
      'prix_sous_1M',          count(*) filter (where price < 1000000))
    from expl),

  -- Les 12 plus bas et 12 plus hauts prix/m² par groupe (sans texte)
  'extremes', (select jsonb_agg(jsonb_build_object('id',id,'grp',grp,'type',type,
                 'price',price,'surface',surface_m2,'ppm2',round(ppm2),'district',district,
                 'price_m2_annonce',price_m2) order by grp, ppm2) from (
        select *, row_number() over (partition by grp order by ppm2) r_bas,
                  row_number() over (partition by grp order by ppm2 desc) r_haut
          from expl where grp in ('terrain','bati')) s
       where r_bas <= 12 or r_haut <= 12),

  -- Doublons probables qui ont échappé à l'empreinte : même quartier,
  -- même surface, même prix, même type.
  'doublons_probables', (select jsonb_build_object(
        'groupes', count(*), 'lignes_en_trop', coalesce(sum(n - 1), 0)) from
      (select count(*) n from expl
        group by lower(coalesce(district,'')), surface_m2, price, type
       having count(*) > 1) s),

  -- Recouvrement avec le site : ventes captées devenues fiches, et fiches
  -- publiées (properties.listing_id renseigné).
  'recouvrement_site', (select jsonb_build_object(
        'ventes_promues', count(*) filter (where v.property_id is not null),
        'dont_publiees_sur_site', count(*) filter (where p.listing_id is not null))
      from ventes v left join public.properties p on p.id = v.property_id)

) as audit;
