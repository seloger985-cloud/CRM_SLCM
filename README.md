# CRM SE LOGER CM

Back-office de l'agence immobilière SE LOGER CM, à Douala. Un seul agent
l'utilise. Pas de build, pas de dépendances à installer : trois pages HTML,
six fichiers JavaScript, une feuille de style. On ouvre, ça marche.

Il accompagne le site public [selogercm.com](https://selogercm.com), dont il
lit les annonces en direct — sans jamais les recopier.

## Ce qu'il fait

| Écran | Rôle |
|---|---|
| **Tableau de bord** | Comment tourne l'activité : à traiter, interactions de la semaine (comparées à la précédente à la même date), nouvelles demandes, dossiers en cours ; activité des 4 dernières semaines, pipeline, contacts vus une fois et jamais recontactés. **Rien de financier** depuis le 10/11/2026 : le chiffre d'affaires et les retards de paiement vivent dans Paiements et Gérance. Chaque carte mène à l'écran où l'on agit. |
| **Aujourd'hui** | S'ouvre seul à la première ouverture de la journée. En retard, pour aujourd'hui, les clients vus **sans suite**, les visites sans issue, la dernière journée travaillée, les clients refroidis — chaque ligne avec son bouton. Lien direct `index.html#aujourdhui`. |
| **Saisie rapide** | Après une visite, sur le téléphone : nom, numéro, ce qui s'est passé, la suite. Un seul enregistrement crée le client s'il est nouveau, et l'activité. Lien direct `index.html#saisie-rapide`. |
| **Clients** | Fiches, statut dans le pipeline, contact WhatsApp ou appel — **noté au journal automatiquement** — et leurs **recherches**. |
| **Biens** | Les annonces publiées sur le site *et* les saisies internes, fusionnées. Un message reçu d'un confrère devient une fiche en un collage. |
| **Annonces des sites** | (depuis Biens) Les biens publiés à Douala sur CoinAfrique et Koutchoumi, relevés chaque matin : prix, quartier et lien vers l'annonce, rapprochés des recherches clients. Voir `sql/31_annonces_sites.sql`. |
| **Annonces des groupes** | (depuis Biens) La mémoire de tout ce qui circule dans les groupes WhatsApp de travail : l'export hebdomadaire de chaque groupe est découpé, trié, analysé, et chaque offre reste cherchable, rapprochée des demandes clients, transformable en fiche. Voir `sql/16_annonces_captees.sql`. |
| **Bilan de la semaine** | Du lundi au samedi : interactions par type, nouveaux clients, visites et leur issue, suites faites ou en souffrance, signatures, encaissements, clients refroidis, et **ce qu'il faut reprendre lundi**. Navigation vers les semaines précédentes. Le même bilan, sans montant, part sur Telegram le samedi à 18h00. Lien direct `index.html#bilan`. |
| **Activités** | Journal des appels, rendez-vous, e-mails, visites et conversations WhatsApp. Une visite, un rendez-vous ou un WhatsApp ne s'enregistre pas sans suite décidée. |
| **Paiements** | Encaissements rattachés à un client et à un bien. |
| **Factures** | Page dédiée (`facture.html`), numérotation automatique, export PDF. |
| **Facture de gérance** | (Gérance → Portefeuille par propriétaire → « Facturer la gérance », ou depuis la fiche d'un immeuble.) Une facture par propriétaire, tous ses immeubles cochés, sur une période libre : une ligne par logement, un sous-total par immeuble. La commission porte sur les loyers **encaissés** de la période (mois couvert) au taux du bail ; les impayés sont signalés, pas facturés. Chaque ligne garde les loyers qu'elle facture, et un loyer déjà facturé n'est plus proposé. |
| **Documents d'un bail** | (Fiche d'un bail → Documents.) L'état des lieux signé, le contrat ou toute pièce, en PDF ou en photos (l'appareil photo du téléphone est proposé), rangés sur le bail. Stockage privé : un fichier ne s'ouvre qu'avec un lien signé de 5 minutes. Voir `sql/28_documents_baux.sql`. |
| **État des lieux** | (Fiche d'un bail → Documents → « Faire l'état des lieux ».) Rempli au téléphone dans le logement : tout ce que le CRM sait est pré-rempli, une ligne par élément organisée par fonction (peinture, électricité, menuiserie, sols, plomberie), N/B/U/M ou « sans objet », signatures des deux parties au doigt. Produit un PDF noir et blanc, rangé sur le bail avec les réponses, et partageable au locataire (WhatsApp…). Brouillon gardé à chaque saisie. Modèle : `EDL_MODELE` dans `assets/js/etat-des-lieux.js`. |
| **Tâches** | Ce qu'il reste à faire, avec échéance. |
| **Automatisation** | Relances suggérées : visites proches, paiements en retard, clients sans activité. |
| **Pipeline** | Vue kanban, glisser-déposer pour faire avancer un client. |
| **Rapprochements** | Confronte les demandes des clients aux annonces en ligne. |

## Démarrer

Aucune installation. Ouvrir `index.html` dans un navigateur, ou servir le
dossier en statique. La page redirige vers `login.html` tant qu'aucune session
Supabase n'est ouverte.

Les identifiants du projet Supabase sont dans `assets/js/config.js`. **La clé
anon qui s'y trouve n'est pas un secret** : elle est servie à chaque
navigateur, on ne peut pas la cacher. C'est un identifiant de projet. Ce qui
protège réellement les données, c'est le RLS — voir [`sql/`](sql/).

## Comment c'est fait

```
index.html          le CRM
login.html          connexion
facture.html        facturation (autonome, avec son propre style)
assets/css/style.css
assets/js/
  config.js         client Supabase — source unique des identifiants
  auth.js           garde de session : pas de session, pas de page
  site.js           pont lecture seule vers la base du site public
  match.js          rapprochement demandes ↔ annonces, partage WhatsApp
  ui.js             toasts, modales, thème, autocomplétion
  app.js            les écrans
sql/                le schéma et les politiques de sécurité, versionnés
tests/              les contrôles — `node tests/run.js`
supabase/functions/ la seule chose qui ne tourne pas dans le navigateur
```

L'ordre de chargement des scripts est impératif : `config` → `auth` → `site`
→ `match` → `ui` → `app`. `app.js` attend l'événement `slcm:auth-ready`
avant d'interroger la base ; sans session, le RLS bloque tout et l'écran
resterait vide sans explication.

## Tests

```bash
node tests/run.js
```

Node seul, rien à installer. À lancer avant chaque commit. Les huit contrôles
ne sont pas génériques : chacun existe parce qu'un bug précis est passé au
travers d'une relecture. Voir [`tests/`](tests/).

## Deux projets Supabase

| Projet | Référence | Contenu | Accès |
|---|---|---|---|
| CRM | `dukwtseqticijlvrmkgz` | clients, biens, activités, tâches, paiements, factures | lecture / écriture, session requise |
| Site | `hozlyddiqodvjguqywty` | annonces publiques de selogercm.com | lecture seule, via `site.js` |

**Les annonces ne sont jamais copiées dans le CRM.** Un second client Supabase,
en lecture seule, interroge directement la base du site. Aucune
synchronisation à maintenir, aucune donnée périmée : une annonce modifiée sur
le site l'est instantanément ici.

Quand un bien a besoin de données propres au CRM — commission, contact
propriétaire, historique de négociation — on crée une fiche `properties`
portant `listing_id` et `listing_slug`. La fiche **pointe** vers l'annonce,
elle ne la duplique pas.

## Base de données

Le schéma, les contraintes, les index et les politiques RLS sont versionnés
dans [`sql/`](sql/), avec la requête qui permet de les régénérer depuis le
tableau de bord Supabase. **Ces fichiers font foi** — pas ce README.

Huit tables : `clients`, `demands`, `properties`, `activities`, `tasks`,
`payments`, `invoices`, `shared_listings`. Le RLS est actif sur toutes.

**Un seul vocabulaire de types de biens**, partagé par les annonces du site
(`listings.type`, hors de notre main), les fiches biens du CRM
(`properties.type`) et les critères d'une recherche (`demands.wanted_types`) :
appartement, studio, villa, maison, duplex, immeuble, terrain, entrepôt,
bureau, boutique, local commercial. Une divergence d'orthographe ne produit
aucune erreur — elle rend simplement le rapprochement muet, ce qui est pire.
`tests/check-columns.js` vérifie que le formulaire ne propose rien que la
contrainte refuse.

**Les quartiers de Douala sont proposés en liste, pas imposés.** Le formulaire
de recherche accepte aussi des quartiers libres — Yaoundé, Kribi, Bafoussam —
séparés par des virgules. Les deux se fondent dans la même colonne, sans
doublonner : « bonapriso » saisi à la main ne s'ajoute pas à côté de
« Bonapriso » coché.

**Un client peut porter plusieurs recherches.** Un studio pour lui, un
deux-chambres pour sa mère : ce sont deux lignes de `demands`, avec chacune
son budget, ses quartiers et son état. Jusqu'au 31/08/2026 la recherche vivait
dans la fiche client — une fiche, une recherche — et le seul contournement
était de créer deux fiches au même nom. Le rapprochement évalue désormais une
**recherche** face à une annonce, ce qui est plus juste : c'est la recherche
qui a un budget, pas la personne.

Une recherche ne se supprime pas, elle se met en pause : elle sort alors du
rapprochement sans que son historique disparaisse.

**Enregistrer un client enchaîne sur sa recherche.** C'est au moment où le
client appelle qu'on sait ce qu'il veut ; ne pas le lui demander là revient à
ne jamais le noter. Le formulaire de recherche s'ouvre donc juste après la
création, avec un bouton « Passer, sans recherche » pour les vendeurs et les
apporteurs. En modification, non : la fiche rappelle ses recherches en lecture
seule et renvoie vers l'écran dédié.

Deux champs de texte libre, deux rôles à ne pas confondre : les **notes du
client** décrivent la personne ; le **besoin en clair**, sur la recherche,
garde ce que le client a dit avec ses mots, à côté des critères.

## Depuis un message reçu

Un confrère envoie un bien par WhatsApp, en prose. Le bouton **« Depuis un
message »** de l'écran Biens ouvre une zone où le coller : l'Edge Function
`understand-inbox` en extrait une proposition de fiche, le formulaire s'ouvre
pré-rempli, et **ce que le message ne disait pas est signalé en tête** plutôt
que laissé vide en silence.

C'est le seul endroit du CRM où un modèle fait quelque chose qu'une règle ne
sait pas faire : l'entrée est du texte libre écrit par quelqu'un d'autre.
Partout ailleurs — doublons, suggestions, rapprochement — des règles suffisent,
et elles sont gratuites, instantanées et incapables d'halluciner.

La fonction n'écrit rien, et seul le message collé sort du CRM. Voir
[`supabase/functions/`](supabase/functions/).

## Un bien du CRM peut être proposé

Le rapprochement ne travaillait que sur les annonces de selogercm.com : une
fiche saisie dans le CRM n'était proposée à personne. C'était mécanique —
`evaluate()` exige `rent_sale`, `bedrooms` et `furnished`, que `properties` ne
portait pas.

Depuis le 31/08/2026 elle les porte, et `asListing()` traduit une fiche vers
la forme que le moteur connaît : identifiant préfixé `crm-12` pour ne pas
heurter un uuid du site, et `available` lu comme `active`. `match.js` reste
ignorant de l'existence du CRM, ce qui le garde testable sans base.

Une fiche rattachée à une annonce n'entre pas dans ce stock : elle est déjà
représentée par son annonce, la compter deux fois la proposerait en double.

**Sans transaction renseignée, un bien n'est proposé à personne** — c'est le
premier critère bloquant du moteur. Le formulaire le dit dans sa légende.

## Ce qu'une activité retient

Une activité porte, en plus de son type et de ses notes, **son issue** —
abouti, en attente d'un retour, n'a pas abouti, ne s'est pas tenu — et
**sa suite** : ce qu'il reste à faire, et pour quand.

C'était jusqu'au 31/08/2026 écrit en prose dans les notes (« Echec : pas
disponible », « en attente retour clt sur négo demandé »), donc illisible par
le CRM. Le tableau de bord réunit désormais dans « À faire » les tâches
ouvertes **et** les suites d'activité en attente, la plus urgente devant.

**Pour une visite, un rendez-vous ou une conversation WhatsApp, la suite est
obligatoire** (depuis le 10/11/2026). Le 09/11, un gros client a été perdu : rencontré en visite, jamais
relancé, et rien ne l'a rappelé. Le formulaire exige désormais soit une suite
**et** sa date, soit la case « Aucune suite nécessaire » : l'absence de suite
devient un choix, plus un oubli. Une visite propose d'office « Relancer pour
avoir son retour » pour le lendemain, un WhatsApp « Relancer sur WhatsApp »
à deux jours ; tout est modifiable. Appel et e-mail restent libres.

WhatsApp est un type d'activité depuis `sql/17_activity_whatsapp.sql` : un
prospect écrit sur une annonce du site, l'échange finit souvent par « je vous
reviens », et ce « je vous reviens » n'était rappelé par personne. La
référence de l'annonce se note dans le texte de l'activité. La case n'est pas stockée : elle autorise l'absence, rien de plus.

Le lendemain est celui de **Douala** (`dateLocale()`), pas celui d'UTC :
`toISOString()` rend la veille entre minuit et une heure du matin.

Aucune tâche n'est créée à partir d'une suite : elle vit sur l'activité où
elle a été écrite. La dupliquer dans `tasks` obligerait à synchroniser deux
endroits, et l'un des deux finirait par mentir.

## Saisie rapide

Le client perdu le 09/11/2026 avait été vu en visite, mais sa fiche n'a
jamais été créée : il fallait un formulaire client, puis un formulaire
d'activité sur un autre écran. Debout devant un immeuble, ça ne se fait pas.

L'écran **Saisie rapide** (deuxième entrée de la navigation, et bouton en
tête du tableau de bord) réunit les deux. Le type se choisit d'un appui, la
note se dicte avec le micro du clavier, la suite d'une visite est proposée
d'office. Le bien concerné et la source sont repliés sous « Plus de détails ».

- **Pas de doublon silencieux.** Dès que le numéro tapé correspond à une fiche
  (« 650 840 714 » et « +237650840714 » sont le même), le CRM le dit et
  propose « Utiliser cette fiche ». À l'enregistrement, un nom ou un numéro
  déjà connu arrête tout tant que l'agent n'a pas tranché.
- **Un nouveau client entre au pipeline** en « visite » s'il vient d'être
  vu en visite, en « nouvelle demande » sinon. Le statut d'un client
  existant n'est jamais modifié : la saisie rapide ne fait pas reculer un
  dossier en négociation.
- **Un échec réseau ne crée pas de doublon** : si la fiche est créée mais
  pas l'activité, le second essai rattache l'activité à la même fiche.
- **« Remplir depuis ma note »** envoie le texte dicté à la fonction
  `understand-note`, qui *propose* nom, numéro, type, issue, suite et date.
  Seuls les champs laissés vides sont remplis, rien n'est écrit avant
  « Enregistrer ». Sans la fonction déployée, le bouton affiche une erreur
  et tout le reste fonctionne.

Le lien `index.html#saisie-rapide` survit à la page de connexion : `auth.js`
garde le fragment dans `?next=`. C'est là que renverra le rappel Telegram du
soir.

## Aujourd'hui

Tout ce que le CRM savait de « ce qui attend » se calculait à l'ouverture
d'un écran — il fallait savoir lequel ouvrir. L'écran **Aujourd'hui** s'ouvre
de lui-même à la première ouverture du CRM de la journée (heure de Douala),
puis reste dans la navigation.

| Section | Règle |
|---|---|
| En retard / Pour aujourd'hui | Suites d'activité ouvertes et tâches non terminées, **datées**. |
| **Sans suite** | La dernière interaction réelle du client est une visite, un rendez-vous ou un WhatsApp, sans suite écrite, d'au moins un jour et d'au plus 30 jours, et rien n'est ouvert pour lui. C'est la règle qui aurait sauvé le client du 09/11/2026. |
| Visites sans issue | Visites jusqu'à aujourd'hui, de moins de 30 jours, sans issue notée. |
| Dernière journée | La date la plus récente avant aujourd'hui qui porte une activité — un lundi, souvent le samedi. |
| Clients refroidis | Sans activité depuis plus de 7 jours, hors signés. Même règle que l'écran Automatisation (`clientsRefroidis`, partagée). |

Ce qui **ne** fait **pas** remonter un client « sans suite » : une issue
tranchée (abouti, n'a pas abouti, ne s'est pas tenu) — c'est une décision ;
une suite déjà faite ; un client signé. « En attente d'un retour » sans
suite, si : c'est le « je vous reviens » que personne ne relance.

Les lignes écrites par le CRM lui-même (journal des contacts, changement de
colonne du pipeline) comptent comme activité — un client relancé n'est pas
refroidi — mais ne sont pas des interactions dont on attend une suite : un
clic sur WhatsApp ne fait pas taire le filet.

La borne de 30 jours est voulue : sans elle, les visites notées avant que
l'issue existe (31/08/2026) rempliraient l'écran. Au-delà, le client apparaît
dans les refroidis.

## Les rappels viennent à l'agent

Tout ce qui précède ne sert que si l'on ouvre le CRM. Depuis le 10/11/2026,
un bot **Telegram** envoie trois sortes de messages : à 07h30 du lundi au
samedi (la dernière journée, les clients sans suite, le retard, le jour), à
18h00 du lundi au vendredi (« Qui as-tu vu aujourd'hui ? », les visites du
jour sans issue), et le samedi à 18h00 le **bilan de la semaine**. Chacun
porte le lien qui ouvre le bon écran.

Pas de notification de navigateur : le CRM n'a ni manifeste ni service
worker, et elles sont capricieuses sur iPhone. Pas de numéro, de montant
ni de note dans les messages : un bot Telegram n'est pas chiffré de bout en
bout. Mise en route : `supabase/functions/README.md`, « Rappels Telegram ».

## Le journal des contacts

Les boutons WhatsApp de la liste Clients, le nouveau bouton **Appeler**, les
relances de l'écran Automatisation, le partage d'une annonce, l'envoi d'un
rapprochement et la relance de loyer **notent une activité** quand on les
touche. Sans ça, un client relancé depuis le CRM restait « sans activité ».

Ce qui est noté est honnête : « Contact initié depuis le CRM ». WhatsApp ne
dit pas si le message est parti, ni le téléphone si l'appel a abouti. Le
lien s'ouvre d'abord, la note part ensuite, en arrière-plan.

Pas de bruit : un second contact du même type avec le même client dans les
dix minutes n'ajoute rien, et les **confrères** ne sont pas journalisés. Ces
lignes n'exigent pas de suite — elles s'écrivent sans formulaire. Si la base
refuse (migration 17 non jouée), un message le dit à l'écran.

## Ce que le CRM ne fait pas

À savoir avant de chercher le bouton :

- **Rien ne se supprime, et c'est voulu.** Aucune fonction de suppression
  n'existe, pour aucune table. Sur des données de facturation, ne pas pouvoir
  effacer d'un clic est une sécurité plutôt qu'une limite.

  En pratique : une fiche créée par erreur se **corrige**, elle ne s'efface
  pas. En dernier recours, elle se retire depuis le *Table Editor* du
  tableau de bord Supabase.

  Le point de bascule à surveiller : une fiche erronée continue de compter
  dans les statistiques du tableau de bord — total clients, taux de
  conversion. Le jour où ces chiffres deviennent faux, la réponse n'est pas
  d'ajouter un `DELETE` mais une colonne `archived_at` : la fiche sort des
  listes et des calculs, la donnée reste.
- **Pas de suivi acompte / solde.** Un paiement porte un montant et un statut
  (`pending` ou `paid`), rien de plus. Une tentative avait été amorcée côté
  interface sans jamais atteindre la base ; elle a été retirée le 31/08/2026.
- **Pas d'envoi automatique.** L'écran Automatisation *propose* des relances ;
  c'est toujours l'agent qui déclenche l'envoi WhatsApp. C'est délibéré : un
  message mal ciblé coûte plus cher qu'une relance manquée.
- **Un seul utilisateur.** Les colonnes `owner_id` sont remplies et les
  politiques `owner_all` existent, mais des politiques plus larges les
  neutralisent. Le passage au multi-agent demande de supprimer ces dernières —
  voir l'en-tête de `sql/02_rls.sql`.

## Sur mobile

La mise en page bascule à 768 px : les grilles passent sur une colonne et la
barre latérale devient une rangée horizontale qui **défile**. Les dix entrées
tiennent sur une seule ligne au lieu de s'enrouler sur quatre, et l'entrée
active est ramenée dans le champ de vision.

Rien n'est replié derrière un menu, délibérément : masquer trois écrans
supposerait de savoir lesquels sont secondaires, et cela dépend de la façon
dont l'agence travaille, pas du CSS.

## Aide à la saisie

Deux conforts, sans intelligence artificielle non plus.

**Les suggestions rappellent, elles ne devinent pas.** L'adresse d'un bien
propose les adresses déjà saisies et les quartiers connus du rapprochement ;
le champ « Précisez » d'une source propose ce qui y a déjà été écrit. Le but
n'est pas de taper plus vite, c'est d'éviter les variantes : « Bonaprisso »
écrit une fois suffit à rendre un bien introuvable au rapprochement, sans
erreur ni message.

**Le dernier choix devient le défaut suivant.** Type d'activité, type et
statut d'un bien, statut d'un paiement : la valeur retenue est reprise à la
**création** suivante — jamais en modification, où elle écraserait une donnée
existante par une habitude. Ce repère vit dans le navigateur : c'est une
habitude de saisie, pas une donnée du CRM.

## Doublons

À l'enregistrement d'un client, le CRM signale les fiches qui lui ressemblent —
même numéro, ou même nom une fois les civilités et les accents retirés. **Sans
intelligence artificielle, délibérément** : rapprocher deux numéros se décide
par des règles, c'est gratuit, instantané, et ça ne se trompe pas de façon
imprévisible.

Rien n'est bloquant : on signale, l'agent tranche. Deux homonymes existent, et
un couple peut partager un téléphone. Mais la question est posée **avant**
l'écriture — une fois la fiche créée, la corriger coûte plus cher que d'y
renoncer, puisque le CRM ne sait pas supprimer.

## Saisie contextuelle

Les formulaires d'activité et de paiement acceptent un pré-remplissage :

```javascript
showActivityForm(activity, draft, back)
```

`activity` distingue modification et création, `draft` porte les valeurs de
départ, `back` indique l'écran de retour. C'est ce qui permet aux raccourcis
des lignes client et bien d'ouvrir un formulaire déjà rattaché à la bonne
fiche — et d'y ramener après l'enregistrement, plutôt que d'éjecter l'agent
dans une liste qu'il n'était pas en train de lire.
