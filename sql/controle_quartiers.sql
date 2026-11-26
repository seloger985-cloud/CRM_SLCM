-- ═══════════════════════════════════════════════════════════════════
-- CONTRÔLE DU RATTACHEMENT DES QUARTIERS (sql/22) — 26/11/2026
-- À jouer dans le SQL Editor du CRM. LECTURE SEULE, rejouable à volonté.
-- Ni message, ni contact, ni auteur, ni groupe : des quartiers, des
-- adresses normalisées et des comptes.
--
-- Sert à deux choses :
--   1. vérifier les rattachements faits par l'ADRESSE (étape 3), les plus
--      fragiles — en particulier ceux qui partent à Yaoundé ;
--   2. trouver, dans les adresses des ventes non rattachées, les mots qui
--      reviennent : chacun est un alias ou un quartier à ajouter.
-- ═══════════════════════════════════════════════════════════════════

with v as (
  select a.id, a.type, a.address, a.district, a.quartier_source, q.nom, q.ville
    from public.annonces_captees a
    left join public.quartiers q on q.id = a.quartier_id
   where a.rent_sale = 'sale' and a.statut in ('analysee', 'promue', 'ecartee')
),
stop(w) as (values ('terrain'),('terrains'),('vente'),('vendre'),('douala'),('route'),
  ('titre'),('foncier'),('situe'),('entre'),('apres'),('avant'),('pres'),('derriere'),
  ('face'),('cote'),('carrefour'),('lieu'),('dit'),('quartier'),('zone'),('axe'),
  ('goudron'),('metres'),('minutes'),('dans'),('vers'),('sortie'),('entree'),('ancien'),
  ('nouveau'),('lotissement'),('avec'),('sans'),('pour'),('cameroun'),('ville'))
select jsonb_build_object(

  'yaounde_par_adresse', (select jsonb_agg(jsonb_build_array(nom, n) order by n desc) from (
      select nom, count(*) n from v where ville = 'Yaoundé' and quartier_source = 'adresse'
       group by 1) s),

  'yaounde_par_adresse_exemples', (select jsonb_agg(jsonb_build_array(nom, adr, n) order by n desc) from (
      select nom, trim(public.quartier_mots(address)) adr, count(*) n
        from v where ville = 'Yaoundé' and quartier_source = 'adresse'
       group by 1, 2 order by 3 desc limit 40) s),

  'douala_par_adresse', (select jsonb_agg(jsonb_build_array(nom, n) order by n desc) from (
      select nom, count(*) n from v where ville = 'Douala' and quartier_source = 'adresse'
       group by 1) s),

  'douala_par_adresse_exemples', (select jsonb_agg(jsonb_build_array(nom, adr) order by nom) from (
      select distinct on (nom) nom, trim(public.quartier_mots(address)) adr
        from v where ville = 'Douala' and quartier_source = 'adresse'
       order by nom, id desc) s),

  'non_rattachees_mots', (select jsonb_agg(jsonb_build_array(w, n) order by n desc) from (
      select w, count(distinct s.id) n
        from public.annonces_sans_quartier s
       cross join lateral regexp_split_to_table(trim(public.quartier_mots(s.address)), ' ') w
       where length(w) >= 4 and w !~ '^[0-9]+$' and w not in (select w from stop)
       group by 1 having count(distinct s.id) >= 3
       order by 2 desc limit 80) x),

  'non_rattachees_adresses', (select jsonb_agg(jsonb_build_array(adr, n) order by n desc) from (
      select trim(public.quartier_mots(address)) adr, count(*) n
        from public.annonces_sans_quartier
       where address is not null
       group by 1 order by 2 desc limit 60) x),

  'non_rattachees_sans_adresse', (select count(*) from public.annonces_sans_quartier
                                   where nullif(trim(address), '') is null)

) as controle;
