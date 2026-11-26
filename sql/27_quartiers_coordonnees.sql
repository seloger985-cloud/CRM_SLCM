-- ═══════════════════════════════════════════════════════════════════
-- 27 — COORDONNÉES DES QUARTIERS PUBLIÉS (26/11/2026)
-- À jouer dans le SQL Editor du CRM (projet dukwtseqticijlvrmkgz). Rejouable.
-- Dépend de 22.
-- ═══════════════════════════════════════════════════════════════════
--
-- Les quartiers que publie « Trouver mon quartier » doivent être sur la
-- carte. Source : OpenStreetMap (Nominatim), centre du quartier
-- (« suburb » / « village »), recherché le 26/11/2026, validé par l'agent.
--
-- 1. MANQUANTES : Yassa, Japoma, Lendi, Bonadiwoto (Grand Mall).
-- 2. FAUSSES dans assets/js/config.js du site, d'où 22 les avait reprises :
--      Logpom   4.039, 9.739 → 4.0769, 9.7712  (4 km : il était posé à Bilongue)
--      Kotto    4.064, 9.768 → 4.0950, 9.7568  (3,5 km ; centre pris à la
--               chefferie de Kotto-Bassa, Nominatim n'ayant pas le quartier)
-- 3. DÉCALÉES de 1,4 à 2,5 km, alignées sur OSM :
--      Bonamoussadi 4.072, 9.743 → 4.0944, 9.7394
--      Makepe       4.085, 9.752 → 4.0638, 9.7410
--      Logbaba      4.017, 9.765 → 4.0329, 9.7603
--      Bonapriso    4.0157, 9.6834 → 4.0256, 9.6930
--      Bonanjo      4.034, 9.696 → 4.0430, 9.6865
--
-- Une coordonnée n'est remplacée que si elle vaut encore l'ancienne
-- valeur (ou rien) : une correction faite à la main depuis est gardée.
-- Les anciennes valeurs sont ci-dessus, pour revenir en arrière.
--
-- ⚠ Le site garde les anciennes dans assets/js/config.js (cartes des
-- annonces) : à corriger à part.
-- ═══════════════════════════════════════════════════════════════════

with c(nom, ancien_lat, ancien_lng, lat, lng) as (values
  ('Yassa',                   null::float8, null::float8, 3.9913, 9.8104),
  ('Japoma',                  null, null,               4.0323, 9.8227),
  ('Lendi',                   null, null,               4.1248, 9.7753),
  ('Bonadiwoto (Grand Mall)', null, null,               4.0162, 9.7217),
  ('Logpom',                  4.039,  9.739,            4.0769, 9.7712),
  ('Kotto',                   4.064,  9.768,            4.0950, 9.7568),
  ('Bonamoussadi',            4.072,  9.743,            4.0944, 9.7394),
  ('Makepe',                  4.085,  9.752,            4.0638, 9.7410),
  ('Logbaba',                 4.017,  9.765,            4.0329, 9.7603),
  ('Bonapriso',               4.0157, 9.6834,           4.0256, 9.6930),
  ('Bonanjo',                 4.034,  9.696,            4.0430, 9.6865)
)
update public.quartiers q
   set lat = c.lat, lng = c.lng, updated_at = now()
  from c
 where q.nom = c.nom
   and (q.lat is null or (q.lat = c.ancien_lat and q.lng = c.ancien_lng));

-- Contrôle : les onze, avec leurs coordonnées après mise à jour.
select nom, lat, lng
  from public.quartiers
 where nom in ('Yassa', 'Japoma', 'Lendi', 'Bonadiwoto (Grand Mall)', 'Logpom', 'Kotto',
               'Bonamoussadi', 'Makepe', 'Logbaba', 'Bonapriso', 'Bonanjo')
 order by nom;
