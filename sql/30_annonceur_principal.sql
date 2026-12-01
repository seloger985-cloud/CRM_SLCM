-- ═══════════════════════════════════════════════════════════════════
-- 30 — L'ANNONCEUR PRINCIPAL CONFIRMÉ D'UNE ANNONCE (01/12/2026)
-- À jouer dans le SQL Editor du CRM (projet dukwtseqticijlvrmkgz). Rejouable.
-- Suppose 16_annonces_captees.sql déjà jouée.
-- ═══════════════════════════════════════════════════════════════════
--
-- POURQUOI :
-- Le même bien circule chez plusieurs confrères. Le CRM regroupe les
-- annonces qui décrivent le même bien et propose l'annonceur le plus
-- probable (premier à poster, numéro cité par les autres, « mon direct »,
-- prix le plus bas). Ce ne sont que des indices : l'agent confirme d'un
-- clic, et sa réponse doit rester.
--
-- CHOIX : une colonne sur chaque annonce du groupe, pas une table de
-- « biens ». Les regroupements sont recalculés à l'affichage (ils changent
-- à chaque import) ; la confirmation, elle, est posée sur toutes les
-- annonces regroupées à ce moment-là. Elle porte l'auteur TEL QU'ÉCRIT
-- dans l'export, comme `annonces_captees.auteur`.
--
-- Le CRM lit cette colonne À PART (pas dans TABLE_COLS) : tant que ce
-- fichier n'est pas joué, la liste des annonces s'affiche quand même, sans
-- la confirmation.
-- ═══════════════════════════════════════════════════════════════════

alter table public.annonces_captees add column if not exists annonceur_principal text;

-- Contrôle : « 1 » — la colonne existe.
select count(*) as colonne
from information_schema.columns
where table_schema = 'public' and table_name = 'annonces_captees' and column_name = 'annonceur_principal';
