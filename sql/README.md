# sql/ — le schéma de la base, versionné

Ce dossier existe pour une raison précise : **toute la sécurité du CRM repose
sur le RLS de Supabase.**

La clé anon publiée dans `assets/js/config.js` est publique par construction —
elle est servie à chaque navigateur, on ne peut pas la cacher. Ce n'est pas un
secret, c'est un identifiant de projet. Ce qui protège réellement les données,
ce sont les politiques `row level security` déclarées côté base.

Tant que ces politiques ne vivent que dans le tableau de bord Supabase :

- personne ne peut les relire sans y avoir accès ;
- rien ne signale qu'une politique a été désactivée ou modifiée ;
- le projet n'est pas reconstructible s'il est perdu ;
- toute question sur le schéma exige un aller-retour manuel dans le dashboard.

## Les fichiers

| Fichier | Rôle |
|---|---|
| `00_introspection.sql` | Ne modifie rien. Lit la base et régénère les deux fichiers ci-dessous. |
| `01_schema.sql` | Tables, colonnes, contraintes, index. |
| `02_rls.sql` | Activation du RLS et politiques de sécurité. C'est le fichier que `config.js` cite en référence. |
| `05_activity_outcome.sql` | **Migration** — donne à une activité son issue et sa suite. À jouer AVANT d'utiliser le bloc « Suite » du formulaire. |
| `06_property_matching.sql` | **Migration** — rend une fiche bien du CRM rapprochable : `rent_sale`, `bedrooms`, `furnished`, et `shared_listings.listing_id` élargi en `text`. |
| `03_demands.sql` | **Migration** — sort les critères de recherche de la fiche client vers une table `demands`. Contrairement aux autres, ce fichier modifie la base. |
| `04_property_types.sql` | **Migration** — élargit `properties_type_check` aux onze types du site. À jouer AVANT d'enregistrer un bien d'un type autre que maison ou appartement. |
| `17_activity_whatsapp.sql` | **Migration** — élargit `activities_type_check` au type `whatsapp`. **À jouer AVANT de déployer le CRM** du 10/11/2026 : sans elle, toute activité WhatsApp est refusée — saisie comme journal automatique (un message d'erreur le signale). Contrôle attendu : une ligne citant les cinq types. |
| `18_notifications_telegram.sql` | **Migration** — `notif_prefs` (qui reçoit les rappels, sur quel chat Telegram) et `notif_log` (un envoi par agent, par sorte, par jour), cloisonnées par agent ; active `pg_cron` et `pg_net` et planifie les rappels du matin et du soir. **À jouer APRÈS** avoir déployé `daily-digest` et rangé le secret du cron dans le coffre — procédure complète dans `supabase/functions/README.md`. Contrôle attendu : `2, 2, 1, 2, 1`, diagnostic `0, 0, 0`. |
| `19_bilan_semaine.sql` | **Migration** — planifie le bilan Telegram du samedi 18h00 (`daily-digest-semaine`). Dépend de `18` et de `daily-digest` version `2026-11-10-b` ou plus. Contrôle attendu : `3` (les trois tâches planifiées). |
| `16_annonces_captees.sql` | **Migration** — table `annonces_captees` (les offres des groupes WhatsApp, une par empreinte) et `confreres.wa_alias` (le nom d'un confrère dans les exports). **À jouer AVANT de déployer le CRM** : `TABLE_COLS.confreres` demande `wa_alias`, sans la colonne la liste des confrères se vide. Contrôle attendu : `1, 23, 1, 4`. |
| `22_quartiers.sql` | **Migration** — référentiel `quartiers` (liste du site, périphérie, Yaoundé, alias), colonnes ajoutées `annonces_captees.quartier_id` / `quartier_source`, fonction `quartiers_rattacher()` (rejouable, ne touche pas aux corrections `manuel`), vue `annonces_sans_quartier` à corriger à la main. Dépend de `16`. Contrôle : une cellule JSON, `alias_en_double` vide. |
| `23_quartiers_alias.sql` | **Migration** — alias issus du contrôle, villes hors zone (`ville = 'Autre'` : Kribi, Mfou, Edéa…), périphérie PK28–PK40, et `quartier_trouver` ignore les itinéraires (« route de Kribi »). Relance le rattachement. Dépend de `22`. |
| `24_stats_quartiers.sql` | **Migration** — prix/m² des TERRAINS par quartier de Douala (P25, médiane, P75) pour « Trouver mon quartier » : `stats_quartiers_params` (fenêtre, seuil n ≥ 15, bornes, IQR), vue `stats_terrains_tri` (le sort de chaque annonce : doublon, hors_bornes, aberrant, garde), `stats_quartiers` + journal, `stats_quartiers_rafraichir()` planifiée le lundi 5h00 (`stats-quartiers-hebdo`). Dépend de `18`, `22`, `23`. |
| `25_stats_precision.sql` | **Migration** — intervalle de confiance à 95 % de la médiane (méthode des rangs, `rang_ic_mediane`), `precision_mediane`, et `niveau` : `fiable` (n ≥ 10 et ± 30 %), `indicatif` (n ≥ 8 et ± 30 %), `insuffisant`. Le seuil passe de 15 à 10. Remplace `stats_quartiers_rafraichir()`. Dépend de `24`. |
| `26_stats_export.sql` | **Migration** — `stats_quartiers_export()` : l'objet JSON public de « Trouver mon quartier » (agrégats arrondis, aucun minimum, aucune annonce), appelé par `tools/export-quartiers.js` du dépôt du site avec la clé service_role. Interdit à anon. Dépend de `25`. |
| `27_quartiers_coordonnees.sql` | **Données** — coordonnées OpenStreetMap des quartiers publiés : quatre manquantes (Yassa, Japoma, Lendi, Bonadiwoto), deux fausses (Logpom, Kotto), cinq recalées. Ne remplace que les anciennes valeurs. Dépend de `22`. |
| `28_documents_baux.sql` | **Migration** — compartiment de stockage PRIVÉ `baux-documents` (15 Mo, PDF et images) et table `lease_documents` (état des lieux d'entrée / de sortie, contrat, autre ; un fichier par ligne, rattaché au bail ; `content` garde les réponses d'un état des lieux saisi dans le CRM). **À jouer AVANT d'utiliser** la section « Documents » de la fiche d'un bail : sans elle, la section l'annonce. Dépend de `09`. Contrôle attendu : `manquant` vide, `5`. |

## Mettre à jour après un changement de schéma

1. Dashboard Supabase → projet **`dukwtseqticijlvrmkgz`**
   (le CRM — **pas** `hozlyddiqodvjguqywty`, qui est la base du site public).
2. **SQL Editor → New query**, coller `00_introspection.sql`, **Run**.
3. Exporter le résultat, puis recopier les lignes dans `01_schema.sql`
   (séquences 1 à 3) et `02_rls.sql` (séquences 4 et 5).
4. Committer. Le dépôt redevient la source de vérité.

## Deux projets Supabase, à ne pas confondre

| Projet | Référence | Contenu | Accès depuis le CRM |
|---|---|---|---|
| CRM | `dukwtseqticijlvrmkgz` | clients, biens, activités, tâches, paiements, factures, historique d'envois | lecture / écriture, session authentifiée |
| Site | `hozlyddiqodvjguqywty` | annonces publiques de selogercm.com | lecture seule, via `assets/js/site.js` |

Ce dossier ne décrit **que** la base du CRM. Les annonces du site ne sont jamais
copiées dans le CRM : elles sont lues en direct (voir l'en-tête de `site.js`).

## Migrations

## Dans l'ordre des numéros, toujours

Une migration peut s'appuyer sur une table créée par une précédente.
`10_immeubles.sql` lit `leases`, que `09_gestion_locative.sql` crée : le
20/10/2026, jouer 10 avant 09 a fait échouer **tout** le fichier sur
« relation public.leases does not exist », y compris les colonnes ajoutées
plus haut qui n'avaient aucune dépendance.

Deux réponses, et il faut les deux :

- chaque fichier qui dépend d'un autre le **dit en tête**, et enveloppe la
  partie dépendante dans une garde `to_regclass` pour ne pas tout perdre ;
- `tests/check-migrations.js` refuse qu'une migration s'appuie sur une table
  créée plus tard — ce serait injouable quel que soit le soin de l'opérateur.

Tous les fichiers sont **rejouables** : rejouer 10 après 09 fait la reprise
qui avait été sautée.

Les fichiers numérotés à partir de `03_` **modifient** la base, contrairement
à `00`–`02` qui la décrivent. Après en avoir joué un : relancer
`00_introspection.sql`, remplacer `01_schema.sql` et `02_rls.sql`, puis
`node tests/run.js` — sans quoi `check-columns` compare le code à un schéma
périmé et dit le contraire de la réalité.

## Écarts entre le code et le schéma — au 31/08/2026

Relevés en comparant l'export à `assets/js/app.js`. Le détail est en fin de
`01_schema.sql`.

- **`payments` : bloquant.** `TABLE_COLS.payments` réclame des colonnes
  `accompte` et `reste` qui n'existent pas. PostgREST rejette donc toute
  lecture de la table : l'écran Paiements est toujours vide, le chiffre
  d'affaires du tableau de bord vaut toujours 0, et aucune relance de
  paiement n'est jamais proposée. Le formulaire propose en plus les statuts
  `accompte` et `reste`, que `payments_status_check` refuse.
- **`clients` : cosmétique.** `address`, `district` et `niu` existent, sont
  renseignées par `facture.html`, mais n'apparaissent pas dans le formulaire
  client du CRM. Aucune perte de données.
- **`invoices` : à savoir.** Seule table sans `owner_id`.

## Points confirmés

- `properties_type_check` élargie aux onze types du site (31/08/2026,
  migration `04` jouée). Le portefeuille ne comptait alors que des
  appartements et des maisons : aucune donnée à reprendre, la contrainte
  ayant été élargie et non restreinte.

- La table `demands` (31/08/2026) : treize colonnes, types et valeurs par
  défaut confirmés par introspection. `owner_id` a bien `auth.uid()` en
  défaut, `active` est `not null default true`, `created_at` porte le fuseau.

- `shared_listings` est correctement construite : `owner_id` par défaut à
  `auth.uid()`, index `uniq_shared` unique sur `(owner_id, client_id,
  listing_id)` — condition technique du `onConflict` de `match.js` — et une
  politique unique, réellement cloisonnée par agent.
- `activities` accepte bien le type `visit`, contrairement à ce qu'indique
  l'ancien README à la racine du dépôt.
- Le RLS est actif sur les sept tables.
- `properties` est protégée contre l'import en double d'une même annonce par
  l'index partiel `uniq_properties_listing`.
