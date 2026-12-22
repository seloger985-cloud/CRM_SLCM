/* Client Supabase partagé — défini une seule fois dans assets/js/config.js.
   Les credentials ne sont plus dupliqués entre app.js et facture.html. */
const supabaseClient = window.SLCM_DB.getClient();

// DOM elements
const mainContent = document.getElementById('main-content');
const dashboardBtn = document.getElementById('dashboard-btn');
const clientsBtn = document.getElementById('clients-btn');
const propertiesBtn = document.getElementById('properties-btn');
const activitiesBtn = document.getElementById('activities-btn');
const paymentsBtn = document.getElementById('payments-btn');
const invoicesBtn = document.getElementById('invoices-btn');
const visualBtn = document.getElementById('visual-btn');
const reelsBtn = document.getElementById('reels-btn');
const reperesBtn = document.getElementById('reperes-btn');
const tasksBtn = document.getElementById('tasks-btn');
const automationBtn = document.getElementById('automation-btn');
const pipelineBtn = document.getElementById('pipeline-btn');
const matchingBtn = document.getElementById('matching-btn');
const leasesBtn = document.getElementById('leases-btn');

// Event listeners — wrappés pour marquer l'état actif dans la sidebar
function setActiveNav(btn) {
  document.querySelectorAll('header nav button').forEach(b => b.classList.remove('active'));
  if (!btn) return;
  btn.classList.add('active');

  /* Sur mobile la navigation est une rangée qui défile : sans ça, l'entrée
     active peut se trouver hors du champ de vision et on croit l'avoir perdue.
     Sans effet sur bureau, où la colonne n'a pas de débordement horizontal. */
  if (typeof btn.scrollIntoView === 'function') {
    btn.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
}

/* ── Tiroir de navigation sur téléphone (02/12/2026) ──
   ☰ ouvre les onglets à gauche ; un onglet choisi, un toucher sur le fond
   ou Échap le referment. Sur ordinateur le bouton est masqué : rien ne
   change. */
const menuToggle = document.getElementById('menu-toggle');
const tiroirFond = document.getElementById('tiroir-fond');
function basculerTiroir(ouvrir) {
  const ouvert = typeof ouvrir === 'boolean' ? ouvrir : !document.body.classList.contains('tiroir-ouvert');
  document.body.classList.toggle('tiroir-ouvert', ouvert);
  if (menuToggle) {
    menuToggle.setAttribute('aria-expanded', String(ouvert));
    menuToggle.setAttribute('aria-label', ouvert ? 'Fermer le menu' : 'Ouvrir le menu');
  }
  if (tiroirFond) tiroirFond.hidden = !ouvert;
}
if (menuToggle) menuToggle.addEventListener('click', () => basculerTiroir());
if (tiroirFond) tiroirFond.addEventListener('click', () => basculerTiroir(false));
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && document.body.classList.contains('tiroir-ouvert')) basculerTiroir(false);
});
document.querySelectorAll('header nav button').forEach(b => b.addEventListener('click', () => basculerTiroir(false)));

function navTo(btn, fn) {
  return () => {
    setActiveNav(btn);
    if (typeof fn === 'function') fn();
  };
}

dashboardBtn.addEventListener('click', navTo(dashboardBtn, showDashboard));
/* Saisie rapide : en deuxième position, parce que c'est l'écran du terrain.
   Sur téléphone, la navigation défile — les premières entrées sont les
   seules visibles sans geste. */
const bilanBtn = document.getElementById('bilan-btn');
bilanBtn.addEventListener('click', navTo(bilanBtn, () => showBilanSemaine()));
const todayBtn = document.getElementById('today-btn');
todayBtn.addEventListener('click', navTo(todayBtn, showAujourdhui));
const quickBtn = document.getElementById('quick-btn');
quickBtn.addEventListener('click', navTo(quickBtn, showSaisieRapide));
clientsBtn.addEventListener('click', navTo(clientsBtn, showClients));
propertiesBtn.addEventListener('click', navTo(propertiesBtn, showProperties));
activitiesBtn.addEventListener('click', navTo(activitiesBtn, showActivities));
paymentsBtn.addEventListener('click', navTo(paymentsBtn, showPayments));
invoicesBtn.addEventListener('click', () => { window.location.href = 'facture.html'; });
/* Pages autonomes : on quitte l'application, donc pas de navTo — il poserait
   l'etat actif sur un bouton qu'on ne reverra pas. */
visualBtn.addEventListener('click', () => { window.location.href = 'visuel-terrain-bonapriso.html'; });
reelsBtn.addEventListener('click', () => { window.location.href = 'reels.html'; });
reperesBtn.addEventListener('click', () => { window.location.href = 'reperes.html'; });
tasksBtn.addEventListener('click', navTo(tasksBtn, showTasks));
automationBtn.addEventListener('click', navTo(automationBtn, showAutomation));
pipelineBtn.addEventListener('click', navTo(pipelineBtn, showPipeline));
matchingBtn.addEventListener('click', navTo(matchingBtn, showMatching));
leasesBtn.addEventListener('click', navTo(leasesBtn, showLeases));
const siteDemandsBtn = document.getElementById('site-demands-btn');
if (siteDemandsBtn) siteDemandsBtn.addEventListener('click', navTo(siteDemandsBtn, showSiteDemands));

/* Redessine le tableau de bord au changement de thème, uniquement s'il est à
   l'écran : ses deux graphiques sont peints sur un canevas et ne suivent pas
   la cascade CSS. Les autres vues n'en ont pas besoin. */
document.addEventListener('slcm:theme-changed', () => {
  if (window.SLCM_SESSION && dashboardBtn.classList.contains('active')) showDashboard();
});

// Initialize — on n'interroge la base qu'une fois la session confirmée
// par auth.js. Sans session, RLS bloque tout et l'écran resterait vide.
mainContent.innerHTML = '<div class="loading"><div class="spinner"></div><div>Chargement…</div></div>';
setActiveNav(dashboardBtn);
if (window.SLCM_SESSION) {
  /* Différé d'un tour de boucle, et ce n'est pas un détail : appelée ici
     directement, showDashboard() s'exécute PENDANT le chargement du fichier
     et touche TABLE_COLS, déclarée bien plus bas. Une const dans sa zone
     morte lève « Cannot access before initialization », et l'écran affiche
     « Erreur » — uniquement quand la session est déjà là au chargement,
     c'est-à-dire au rechargement à chaud. La branche `else` n'avait pas le
     problème : son événement arrive après la fin du fichier. */
  queueMicrotask(() => ecranDeDepart());
} else {
  document.addEventListener('slcm:auth-ready', () => ecranDeDepart(), { once: true });
}

/* Écran d'arrivée. `index.html?publier=12` ouvre directement la publication
   avec photos de la fiche 12 : le générateur de visuel y renvoie les biens
   qui ne sont pas des terrains (un visuel seul compte pour UNE image, le
   site en exige trois hors terrain). Le paramètre est retiré de l'adresse,
   pour qu'un rechargement ne rouvre pas le formulaire. */
function ecranDeDepart() {
  const recherche = typeof location !== 'undefined' ? location.search : '';   /* absent des tests Node */
  const id = Number(new URLSearchParams(recherche).get('publier'));
  if (id > 0) {
    history.replaceState(null, '', location.pathname);
    return showPublishForm(id);
  }
  /* Liens profonds : `index.html#saisie-rapide`, envoyé par le rappel
     Telegram. Le fragment est retiré ensuite, comme `publier` : un
     rechargement ramène au tableau de bord, et un second clic sur le même
     lien redéclenche bien `hashchange`. */
  const frag = typeof location !== 'undefined' ? ecranDeFragment(location.hash) : null;
  if (frag) {
    history.replaceState(null, '', location.pathname + location.search);
    return ECRANS_FRAGMENT[frag]();
  }
  /* Première ouverture de la journée : l'écran « Aujourd'hui » d'abord.
     C'est l'habitude qu'on installe — repartir de ce qui attend, pas des
     graphiques. Les ouvertures suivantes reviennent au tableau de bord. */
  let vu = null;
  try { vu = localStorage.getItem('slcm-aujourdhui-vu'); } catch (e) { /* stockage bloqué */ }
  if (briefingAOuvrir(vu, dateLocale())) return showAujourdhui();
  return showDashboard();
}

/* Les écrans joignables par un lien `index.html#…`. Une table plutôt que
   des `if` : l'écran « Aujourd'hui » s'y ajoutera, et le test lit la table. */
const ECRANS_FRAGMENT = {
  'saisie-rapide': () => showSaisieRapide(),
  'aujourdhui': () => showAujourdhui(),
  /* Les cartes du tableau de bord sont des liens vers ces écrans. */
  'activites': () => navTo(activitiesBtn, showActivities)(),
  'clients': () => navTo(clientsBtn, showClients)(),
  'pipeline': () => navTo(pipelineBtn, showPipeline)(),
  /* Le bilan Telegram du samedi y renvoie. */
  'bilan': () => showBilanSemaine()
};

/** Le nom d'écran porté par un fragment d'adresse, s'il en désigne un. */
function ecranDeFragment(hash) {
  const k = String(hash || '').replace(/^#/, '');
  return Object.prototype.hasOwnProperty.call(ECRANS_FRAGMENT, k) ? k : null;
}

/* Le CRM est déjà ouvert et l'agent touche un lien `#saisie-rapide` : la
   page ne se recharge pas, seul le fragment change. */
window.addEventListener('hashchange', () => {
  if (!window.SLCM_SESSION || typeof location === 'undefined') return;
  const frag = ecranDeFragment(location.hash);
  if (!frag) return;
  history.replaceState(null, '', location.pathname + location.search);
  ECRANS_FRAGMENT[frag]();
});

window.addEventListener('error', event => {
  console.error('Erreur JavaScript détectée:', event.error || event.message);
  displayError('Une erreur est survenue dans l’application. Ouvre la console pour voir les détails.');
});

// Templates de messages prédéfinis
const messageTemplates = {
  whatsapp: {
    general: "Bonjour {name}, merci de votre intérêt pour nos services immobiliers. Comment pouvons-nous vous aider ?",
    followup: "Bonjour {name}, nous espérons que vous allez bien. Avez-vous des questions sur nos propriétés ?",
    visit_reminder: "Bonjour {name}, rappel de votre visite prévue le {date}. Nous vous attendons !",
    payment_reminder: "Bonjour {name}, nous vous rappelons que le paiement de {amount} FCFA est en attente.",
    congrats_signed: "Félicitations {name} ! Votre transaction immobilière est finalisée. Merci de votre confiance."
  },
  email: {
    general: "Bonjour {name},\n\nMerci de votre intérêt pour nos services immobiliers.\n\nCordialement,\nVotre équipe immobilière",
    followup: "Bonjour {name},\n\nNous espérons que vous allez bien. N'hésitez pas à nous contacter pour toute question.\n\nCordialement,\nVotre équipe immobilière",
    visit_reminder: "Bonjour {name},\n\nRappel de votre visite prévue le {date}.\n\nCordialement,\nVotre équipe immobilière"
  }
};

// Fonction pour remplacer les variables dans les templates
function replaceTemplateVars(template, data) {
  return template
    .replace(/{name}/g, data.name || '')
    .replace(/{date}/g, data.date || '')
    .replace(/{amount}/g, data.amount || '');
}

// Fonction pour obtenir les suggestions d'automatisation
function getAutomationSuggestions() {
  const suggestions = [];
  const now = new Date();

  return Promise.all([
    getAll('clients'),
    getAll('activities'),
    getAll('payments')
  ]).then(([clients, activities, payments]) => {

    // Rappels de visite (activités de type 'visit' dans les 7 prochains jours)
    activities.forEach(activity => {
      if (activity.type === 'visit') {
        const visitDate = new Date(activity.date);
        const daysDiff = Math.ceil((visitDate - now) / (1000 * 60 * 60 * 24));

        if (daysDiff >= 0 && daysDiff <= 7) {
          const client = clients.find(c => c.id === activity.client_id);
          if (client) {
            suggestions.push({
              type: 'visit_reminder',
              priority: daysDiff <= 1 ? 'high' : 'medium',
              message: `Rappel visite ${client.name} dans ${daysDiff} jour(s)`,
              action: () => sendWhatsApp(client.phone, replaceTemplateVars(messageTemplates.whatsapp.visit_reminder, {
                name: client.name,
                date: visitDate.toLocaleDateString('fr-FR')
              })),
              client: client,
              dueDate: visitDate
            });
          }
        }
      }
    });

    // Paiements en attente
    payments.forEach(payment => {
      if (payment.status === 'pending') {
        const paymentDate = new Date(payment.payment_date);
        const daysOverdue = Math.floor((now - paymentDate) / (1000 * 60 * 60 * 24));

        if (daysOverdue > 0) {
          const client = clients.find(c => c.id === payment.client_id);
          if (client) {
            suggestions.push({
              type: 'payment_reminder',
              priority: daysOverdue > 7 ? 'high' : 'medium',
              message: `Paiement en retard de ${daysOverdue} jour(s) - ${client.name}`,
              action: () => sendWhatsApp(client.phone, replaceTemplateVars(messageTemplates.whatsapp.payment_reminder, {
                name: client.name,
                amount: payment.amount
              })),
              client: client,
              overdue: daysOverdue
            });
          }
        }
      }
    });

    /* Clients sans activité récente : la règle vit dans clientsRefroidis,
       partagée avec l'écran « Aujourd'hui » — deux copies finiraient par
       ne plus signaler les mêmes personnes. */
    clientsRefroidis(clients, activities, dateLocale()).forEach(({ client, jours }) => {
      suggestions.push({
        type: 'followup',
        priority: jours > 14 ? 'high' : 'medium',
        message: `Relance ${client.name} - dernière activité il y a ${jours} jours`,
        action: () => sendWhatsApp(client.phone, replaceTemplateVars(messageTemplates.whatsapp.followup, {
          name: client.name
        })),
        client: client,
        daysInactive: jours
      });
    });

    return suggestions.sort((a, b) => {
      const priorityOrder = { high: 3, medium: 2, low: 1 };
      return priorityOrder[b.priority] - priorityOrder[a.priority];
    });
  });
}

// Configuration WhatsApp Business
const WHATSAPP_BUSINESS_NUMBER = '650840714';

/* Normalise un numéro camerounais au format international attendu par wa.me :
   "650 840 714", "+237650840714", "00237650840714" -> "237650840714" */
function normalizePhone(phone) {
  var d = String(phone || '').replace(/[^0-9]/g, '');
  if (!d) return '';
  if (d.indexOf('00') === 0) d = d.slice(2);
  if (d.indexOf('237') === 0) return d;
  if (d.length === 9) return '237' + d;          // numéro local
  return d;
}

/* ═══════════════ CONFRÈRES (sql/12) ═══════════════

   Un prospect appelle pour « le CF26-DLA-028 ». Le code ouvre la fiche, la fiche
   nomme le confrère qui détient le bien. Rien de tout cela ne sort sur un
   visuel : seul le code y figure. */

/* Le numéro auquel écrire à un confrère : son WhatsApp s'il en a donné un
   distinct, sinon son téléphone. */
function confrereWa(c) {
  return normalizePhone((c && (c.whatsapp || c.phone)) || '');
}

/* Les numéros contenus dans un texte libre (« Paul 6 99 12 45 78 »). */
const PHONE_IN_TEXT = /\+?\d[\d\s.-]{7,}\d/g;

/* Le confrère que désigne un contact extrait d'un message. Par le NUMÉRO
   seulement : deux confrères portent volontiers le même prénom, jamais le
   même numéro. null si aucun ne correspond. */
function findConfrere(contact, confreres) {
  const voulus = (String(contact || '').match(PHONE_IN_TEXT) || []).map(normalizePhone).filter(Boolean);
  if (!voulus.length) return null;
  return (confreres || []).find(c =>
    [c.phone, c.whatsapp].map(normalizePhone).some(n => n && voulus.indexOf(n) !== -1)
  ) || null;
}

/* Ce que le contact dit du nom, une fois les numéros retirés. */
function contactName(contact) {
  return String(contact || '').replace(PHONE_IN_TEXT, ' ')
    .replace(/\s+/g, ' ').replace(/^[\s,;:/-]+|[\s,;:/-]+$/g, '').trim();
}

/* Le message au confrère, dans SES mots : sa référence s'il en a donné une,
   sinon le titre et le lieu. */
function confrereMessage(p, c) {
  const quoi = p.confrere_ref ? `votre bien réf. ${p.confrere_ref}` : `votre bien « ${p.title || 'sans titre'} »`;
  const lieu = p.district || p.address || '';
  return `Bonjour ${(c && c.name) || ''}, j'ai un client intéressé par ${quoi}${lieu ? ' (' + lieu + ')' : ''}. Est-il toujours disponible ?`;
}

/* Bouton WhatsApp d'un bien de confrère (15/11/2026). Deux messages :
   « dispo » pour vérifier qu'il est toujours libre avant d'en parler au
   client, « medias » pour obtenir photos, vidéos et documents — le CRM ne
   les garde pas (export des groupes « sans médias », par économie de
   données). Le repère groupe + date aide le confrère à retrouver SON
   message. `cap` : l'annonce captée d'où vient la fiche, ou null. */
function confrereDemande(p, c, cap, kind) {
  p = p || {};
  const quoi = p.confrere_ref ? `votre bien réf. ${p.confrere_ref}` : `votre bien « ${p.title || 'sans titre'} »`;
  const lieu = p.district || p.address || '';
  /* Une fiche créée depuis un groupe s'appelle « Confrère 6 99… » ou
     « Confrère Paul » : on salue Paul, pas « Confrère 6 99… ». */
  const nom = String((c && c.name) || '').replace(/^Confrère\s+/i, '').trim();
  const bonjour = (nom && !/^[+\d\s.-]+$/.test(nom)) ? 'Bonjour ' + nom : 'Bonjour';
  let vu = '';
  if (cap && (cap.groupe || cap.posted_at)) {
    const d = cap.posted_at ? new Date(cap.posted_at) : null;
    const jour = (d && !isNaN(d)) ? d.toLocaleDateString('fr-FR', { timeZone: 'Africa/Douala', day: '2-digit', month: '2-digit', year: 'numeric' }) : '';
    vu = ', partagé' + (cap.groupe ? ` dans « ${cap.groupe} »` : '') + (jour ? ' le ' + jour : '');
  }
  const sujet = `${quoi}${lieu ? ' (' + lieu + ')' : ''}${vu}`;
  if (kind === 'medias') {
    const vente = p.type === 'plots-of-land' || p.rent_sale === 'sale';
    const docs = p.type === 'plots-of-land'
      ? 'les documents (titre foncier, plan de bornage…)'
      : (vente ? 'les documents (titre foncier…)' : '');
    return `${bonjour}, concernant ${sujet} : pourriez-vous m'envoyer les photos, les vidéos${docs ? ' et ' + docs : ''} ? J'ai un client intéressé.`;
  }
  return `${bonjour}, ${sujet} : est-il toujours disponible ? J'ai un client intéressé.`;
}

/* Le numéro auquel écrire pour ce bien : celui du confrère, sinon un numéro
   cité dans l'annonce captée, sinon l'auteur de l'export quand c'est un
   numéro. '' si aucun : WhatsApp fera alors choisir la conversation. */
function numeroConfrere(c, cap) {
  const direct = confrereWa(c);
  if (direct) return direct;
  const cite = (String((cap && cap.contact) || '').match(PHONE_IN_TEXT) || [])[0];
  if (cite) return normalizePhone(cite);
  const auteur = String((cap && cap.auteur) || '');
  return /^[+\d\s.()-]{8,}$/.test(auteur) ? normalizePhone(auteur) : '';
}

/* Le même terrain circule souvent chez plusieurs confrères. Deux fiches
   sont « le même bien » si elles partagent le quartier ET la surface ET un
   prix (total ou au m²). Exigeant à dessein : une fausse alerte sur deux
   terrains voisins de même taille coûte une seconde, un doublon publié
   coûte deux codes pour un seul bien. Rien n'est bloquant : l'agent tranche. */
function similarProperties(p, list) {
  const q = looseKey(p.district);
  const s = Number(p.surface_m2);
  if (!q || !(s > 0)) return [];
  return (list || []).filter(o =>
    o.id !== p.id &&
    looseKey(o.district) === q &&
    Number(o.surface_m2) === s &&
    ((p.price > 0 && Number(o.price) === Number(p.price)) ||
     (p.price_m2 > 0 && Number(o.price_m2) === Number(p.price_m2)))
  );
}

/* Relance à 15 jours (choix du 24/10/2026). Une offre de groupe se vend
   vite : un bien de confrère encore en ligne au bout de 15 jours mérite
   la question « toujours disponible ? ». Le compteur part de la dernière
   relance si elle est plus récente que la mise en ligne.
   `relances` : { [propertyId]: horodatage ms } (gardé dans le navigateur). */
const RELANCE_JOURS = 15;
function aRelancer(props, annonces, relances, maintenant) {
  const enLigne = new Map((annonces || []).map(l => [String(l.id), l]));
  const delai = RELANCE_JOURS * 86400000;
  return (props || []).filter(p => {
    if (!p.confrere_id || !p.listing_id || p.status !== 'available') return false;
    const l = enLigne.get(String(p.listing_id));
    if (!l || l.status !== 'active') return false;
    const depuis = Math.max(new Date(l.created_at).getTime() || 0, Number((relances || {})[p.id]) || 0);
    return maintenant - depuis >= delai;
  });
}

/* Le message de relance, dans les mots du confrère. */
function relanceMessage(p, c) {
  const quoi = p.confrere_ref ? `le bien réf. ${p.confrere_ref}` : `le bien « ${p.title || 'sans titre'} »`;
  const lieu = p.district || p.address || '';
  return `Bonjour ${(c && c.name) || ''}, ${quoi}${lieu ? ' (' + lieu + ')' : ''} est-il toujours disponible ? Il est en ligne chez nous sous la réf. ${p.code}.`;
}

/* La référence telle qu'on la tape vite. Format du site depuis sql/13 :
   CF26-DLA-028 (confrère) ou SL26-DLA-031 (mandat direct). « cf26-dla-028 »,
   « cf28 » et « 28 » désignent le même bien : le numéro est unique sur tout
   le portefeuille, quel que soit le préfixe. Accepte aussi l'ancien format
   (T-028), que garde `ancien_code` — des visuels le portent encore. */
function codeKeys(code) {
  if (!code) return '';
  const c = String(code).toLowerCase();
  const m = c.match(/^([a-z]+)(?:\d{2}-[a-z]{3})?-0*(\d+)$/);
  if (!m) return c;
  return c + ' ' + m[1] + m[2] + ' ' + m[2];
}

/* ═══════════════ JOURNAL DES CONTACTS LANCÉS DEPUIS LE CRM ═══════════════

   Les boutons WhatsApp et Appeler d'une fiche client n'étaient que des
   liens : un contact pris depuis le CRM n'y laissait aucune trace, et le
   client « sans activité depuis 7 jours » restait signalé alors qu'on
   venait de lui écrire.

   Ce qui est noté est HONNÊTE : « contact initié depuis le CRM ». WhatsApp
   s'ouvre ailleurs et ne dit pas si le message est parti ; le téléphone ne
   dit pas si l'appel a abouti. On ne prétend pas le savoir.

   Ce qui ne l'est pas, délibérément : les confrères (hors suivi client), et
   chaque clic — un second contact du même type avec le même client dans
   les dix minutes n'ajoute rien. Un journal noyé de bruit n'est plus lu.

   Aucune suite n'est exigée de ces lignes : elles s'écrivent sans
   formulaire. L'écran « Aujourd'hui » (lot 4) les reconnaît à leur note,
   qui commence toujours par JOURNAL_AUTO_NOTE. */
const JOURNAL_AUTO_NOTE = 'Contact initié depuis le CRM';
const JOURNAL_DELAI_MIN = 10;

/** Faut-il une nouvelle ligne ? Non si la même (client + type) date de
    moins de JOURNAL_DELAI_MIN minutes. Les instants sont passés en ms. */
function doitJournaliser(dernierMs, maintenantMs) {
  if (!dernierMs) return true;
  return maintenantMs - dernierMs >= JOURNAL_DELAI_MIN * 60000;
}

/** La note d'une ligne de journal : ce qui s'est passé, et ce qu'on ignore. */
function noteJournal(type, contexte) {
  const canal = type === 'call' ? 'appel' : 'WhatsApp';
  return JOURNAL_AUTO_NOTE + ' (' + canal + (contexte ? ' — ' + contexte : '') + '). '
    + (type === 'call' ? 'L’appel lui-même n’est pas vérifié.' : 'L’envoi du message n’est pas vérifié.');
}

/** Note le contact, sans jamais retarder l'ouverture de WhatsApp ou du
    téléphone : l'appelant a déjà ouvert le lien, ceci part en arrière-plan.
    L'anti-doublon vit dans le navigateur : c'est une protection contre le
    double appui, pas une règle métier. */
async function journaliserContact(clientId, type, contexte) {
  const id = Number(clientId);
  if (!id || (type !== 'whatsapp' && type !== 'call')) return;
  const cle = 'slcm-journal-' + id + '-' + type;
  let dernier = null;
  try { dernier = Number(localStorage.getItem(cle)) || null; } catch (e) { /* stockage bloqué */ }
  const maintenant = Date.now();
  if (!doitJournaliser(dernier, maintenant)) return;
  try { localStorage.setItem(cle, String(maintenant)); } catch (e) { /* idem */ }

  const { error } = await supabaseClient.from('activities').insert([{
    type, client_id: id, date: dateLocale(), notes: noteJournal(type, contexte)
  }]);
  if (error) {
    try { localStorage.removeItem(cle); } catch (e) { /* idem */ }
    console.error('[journal]', error);
    /* Dit à l'écran : si sql/17 n'a pas été joué, la base refuse le type
       « whatsapp », et ce serait sinon un trou silencieux dans le journal. */
    UI.toast('Contact non noté au journal : ' + (error.message || 'erreur'), 'error');
  }
}

/* Un seul gestionnaire pour tous les liens marqués `data-journal-client` :
   il ne bloque rien (pas de preventDefault), le lien s'ouvre normalement. */
document.addEventListener('click', (e) => {
  const lien = e.target && e.target.closest ? e.target.closest('[data-journal-client]') : null;
  if (!lien) return;
  journaliserContact(lien.getAttribute('data-journal-client'),
                     lien.getAttribute('data-journal-type'),
                     lien.getAttribute('data-journal-contexte'));
});

/* CORRECTIF 16/08/2026 — le paramètre `phone` était reçu puis ignoré :
   l'URL était construite avec WHATSAPP_BUSINESS_NUMBER, donc toutes les
   relances s'ouvraient sur une conversation avec soi-même. */
/* `journal` (facultatif) : { client_id, contexte } quand le destinataire
   est un client. L'ouverture passe AVANT l'écriture : window.open doit
   partir pendant le geste de l'agent, sinon le navigateur la bloque. */
function sendWhatsApp(phone, message, journal) {
  const target = normalizePhone(phone) || WHATSAPP_BUSINESS_NUMBER;
  const whatsappUrl = `https://wa.me/${target}?text=${encodeURIComponent(message)}`;
  window.open(whatsappUrl, '_blank');
  if (journal && journal.client_id) journaliserContact(journal.client_id, 'whatsapp', journal.contexte);
}

// Fonction pour afficher les suggestions d'automatisation
async function showAutomation() {
  mainContent.innerHTML = `
    <h2>Automatisation</h2>

    <div class="automation-section">
      <h3>Modèles de messages</h3>
      <div class="templates-grid">
        <div class="template-card">
          <h4>WhatsApp - Message général</h4>
          <p class="template-text">${messageTemplates.whatsapp.general}</p>
          <button onclick="copyTemplate('whatsapp', 'general')" class="btn btn-outline">Copier</button>
        </div>
        <div class="template-card">
          <h4>WhatsApp - Relance</h4>
          <p class="template-text">${messageTemplates.whatsapp.followup}</p>
          <button onclick="copyTemplate('whatsapp', 'followup')" class="btn btn-outline">Copier</button>
        </div>
        <div class="template-card">
          <h4>WhatsApp - Rappel visite</h4>
          <p class="template-text">${messageTemplates.whatsapp.visit_reminder}</p>
          <button onclick="copyTemplate('whatsapp', 'visit_reminder')" class="btn btn-outline">Copier</button>
        </div>
        <div class="template-card">
          <h4>WhatsApp - Rappel paiement</h4>
          <p class="template-text">${messageTemplates.whatsapp.payment_reminder}</p>
          <button onclick="copyTemplate('whatsapp', 'payment_reminder')" class="btn btn-outline">Copier</button>
        </div>
      </div>
    </div>

    <div class="automation-section">
      <h3>Relances suggérées</h3>
      <div id="suggestions-container">
        <div class="loading"><div class="spinner"></div>Analyse des données...</div>
      </div>
    </div>
  `;

  // Charger les suggestions
  const suggestions = await getAutomationSuggestions();
  displaySuggestions(suggestions);
}

function displaySuggestions(suggestions) {
  const container = document.getElementById('suggestions-container');

  if (suggestions.length === 0) {
    container.innerHTML = '<p class="no-suggestions">Aucune relance à proposer pour le moment.</p>';
    return;
  }

  container.innerHTML = `
    <div class="suggestions-list">
      ${suggestions.map((suggestion, index) => `
        <div class="suggestion-item ${suggestion.priority}">
          <div class="suggestion-header">
            <span class="priority-badge ${suggestion.priority}">${suggestion.priority === 'high' ? 'Urgent' : suggestion.priority === 'medium' ? 'À faire' : 'Quand possible'}</span>
            <span class="suggestion-type">${getSuggestionTypeLabel(suggestion.type)}</span>
          </div>
          <div class="suggestion-content">
            <p>${escHtml(suggestion.message)}</p>
            <div class="suggestion-actions">
              <button onclick="executeSuggestion(${index})" class="btn btn-primary">WhatsApp</button>
              <button onclick="createActivityFromSuggestion(${index})" class="btn btn-outline">Noter une activité</button>
            </div>
          </div>
        </div>
      `).join('')}
    </div>
  `;

  // Stocker les suggestions globalement pour les actions
  window.currentSuggestions = suggestions;
}

function getSuggestionTypeLabel(type) {
  const labels = {
    visit_reminder: 'Rappel de visite',
    payment_reminder: 'Rappel de paiement',
    followup: 'Relance client'
  };
  return labels[type] || type;
}

function copyTemplate(type, templateKey) {
  const template = messageTemplates[type][templateKey];
  navigator.clipboard.writeText(template).then(() => {
    UI.toast('Template copié dans le presse-papiers', 'success');
  });
}

function executeSuggestion(index) {
  const suggestion = window.currentSuggestions[index];
  if (suggestion && suggestion.action) {
    suggestion.action();
    /* Les trois suggestions (rappel de visite, paiement, relance) ouvrent
       toutes WhatsApp vers le client : on le note. */
    if (suggestion.client) journaliserContact(suggestion.client.id, 'whatsapp', suggestion.message);
  }
}

async function createActivityFromSuggestion(index) {
  const suggestion = window.currentSuggestions[index];
  if (!suggestion) return;

  // Créer une activité de relance
  const activity = {
    type: 'call',
    client_id: suggestion.client.id,
    notes: `Relance automatique: ${suggestion.message}`,
    date: new Date().toISOString().split('T')[0]
  };

  try {
    const { error } = await supabaseClient.from('activities').insert([activity]);
    if (error) throw error;

    UI.toast('Activité de relance créée', 'success');
    showAutomation(); // Rafraîchir
  } catch (error) {
    console.error('Erreur lors de la création de l\'activité:', error);
    UI.handleError(error);
  }
}

/* (doublon du bloc d'initialisation retiré — il rappelait showDashboard()
   sans attendre 'slcm:auth-ready'. Le premier rendu partait donc sans
   session, RLS renvoyait zéro ligne, et tout se redessinait ensuite.
   Le bloc du haut de fichier fait déjà le travail, dans le bon ordre.) */

/* (doublon du handler d'erreur global retiré — il était enregistré deux fois,
   ce qui affichait chaque erreur en double à l'utilisateur) */

/* ═══════════════ TABLEAU DE BORD ═══════════════

   Ce que cet écran doit répondre, en un regard :
     à faire   — ce qui attend une action de ma part
     entrant   — les demandes à qualifier
     en cours  — ce qui est engagé et pas encore conclu
     résultat  — ce qui est encaissé

   Les quatre cartes suivent cet ordre, de gauche à droite. C'est
   l'entonnoir de l'agence, pas une collection de statistiques.

   Refonte des données du 31/08/2026 : onze requêtes séquentielles, dont
   cinq redondantes — quatre comptages de statuts et un getRecent('clients')
   que getAll('clients') contenait déjà. Ramenées à quatre, en parallèle. */
/* ═══════════════ TABLEAU DE BORD : COMMENT TOURNE L'ACTIVITÉ ═══════════════

   Refondu le 10/11/2026, à la demande d'Armand : tout ce qui est financier
   en sort — chiffre d'affaires, paiements en retard. Ces chiffres ont leurs
   écrans (Paiements, Gérance) et leurs relances ; ici, ils prenaient la
   place de ce qui se pilote au quotidien.

   Deux écrans, deux questions, sans redite :
     · « Aujourd'hui » — que dois-je faire maintenant ?
     · le tableau de bord — comment tourne mon activité ?

   Chaque carte mène à l'écran où l'on agit. */

/* Trois jours : un contact vu lundi et pas recontacté jeudi commence à
   refroidir. Moins, la liste se remplirait de gens qu'on rappellera demain. */
const DEUXIEME_CONTACT_JOURS = 3;
const ETAPES_PIPELINE = ['nouvelle demande', 'visite', 'négociation', 'signé'];

/** Le lundi de la semaine qui contient `ymd`. */
function debutSemaine(ymd) {
  const t = Date.parse(String(ymd).slice(0, 10) + 'T12:00:00Z');
  if (!Number.isFinite(t)) return null;
  return ajouterJours(ymd, -((new Date(t).getUTCDay() + 6) % 7));
}

/**
 * Les chiffres du tableau de bord. Fonction PURE : elle reçoit la date.
 * Les lignes écrites par le CRM lui-même (journal des contacts, pipeline)
 * ne comptent pas comme interactions : une conversation WhatsApp notée
 * après un clic sur le bouton serait sinon comptée deux fois.
 */
function indicateursTableau(activities, clients, tasks, today) {
  const acts = activities || [];
  const b = briefingDuJour(acts, clients, tasks, today);
  const reelles = acts.filter(a => a.date && !estLigneAutomatique(a));

  /* Cette semaine contre la précédente, À LA MÊME DATE : un mercredi, lundi
     → mercredi contre lundi → mercredi. Comparer trois jours à sept ferait
     croire chaque début de semaine à un effondrement. */
  const lundi = debutSemaine(today);
  const lundiPrec = ajouterJours(lundi, -7);
  const memeJourPrec = ajouterJours(today, -7);
  const semaine = reelles.filter(a => a.date >= lundi && a.date <= today).length;
  const semainePrecedente = reelles.filter(a => a.date >= lundiPrec && a.date <= memeJourPrec).length;

  /* Quatre semaines pleines, la courante comprise, par type. */
  const semaines = [3, 2, 1, 0].map(k => {
    const debut = ajouterJours(lundi, -7 * k);
    const fin = ajouterJours(debut, 6);
    const parType = {};
    reelles.filter(a => a.date >= debut && a.date <= fin)
      .forEach(a => { parType[a.type] = (parType[a.type] || 0) + 1; });
    return { debut, parType };
  });

  const pipeline = ETAPES_PIPELINE.map(e => (clients || []).filter(c => (c.status || 'nouvelle demande') === e).length);
  const total = (clients || []).length;

  /* Vus une fois, jamais recontactés : une seule interaction réelle, d'au
     moins trois jours, et rien de prévu. Le « sans suite » d'« Aujourd'hui »
     ne regarde que les visites, rendez-vous et WhatsApp ; ici, un premier
     APPEL resté sans lendemain compte aussi. */
  const parClient = new Map();
  reelles.forEach(a => {
    if (a.client_id == null) return;
    const k = String(a.client_id);
    parClient.set(k, (parClient.get(k) || []).concat(a));
  });
  const suivis = new Set(openFollowUps(acts).map(a => String(a.client_id)));
  const sansDeuxieme = (clients || [])
    .filter(c => c.status !== 'signé' && !suivis.has(String(c.id)))
    .map(c => ({ client: c, activite: (parClient.get(String(c.id)) || [])[0], n: (parClient.get(String(c.id)) || []).length }))
    .filter(x => x.n === 1 && -daysUntil(x.activite.date, today) >= DEUXIEME_CONTACT_JOURS
      && -daysUntil(x.activite.date, today) <= FENETRE_BRIEFING_JOURS)
    .map(({ client, activite }) => ({ client, activite }))
    .sort((x, y) => y.activite.date.localeCompare(x.activite.date));

  return {
    aTraiter: b.enRetard.length + b.sansSuite.length,
    enRetard: b.enRetard.length,
    sansSuite: b.sansSuite.length,
    semaine, semainePrecedente, semaines,
    pipeline,
    enCours: pipeline[1] + pipeline[2],
    /* Le taux de signature reste : c'est un indicateur commercial, pas un
       montant. Arrondi à l'unité — une décimale sur quelques dizaines de
       clients est une précision que les données n'ont pas. */
    tauxSignature: total ? Math.round(pipeline[3] / total * 100) : 0,
    sansDeuxieme
  };
}

async function showDashboard() {
  refreshSiteDemandsCount();   /* sans attendre : le compteur suit quand il arrive */
  const [allClients, allTasks, allActivities, siteListings, shared, allDemands] = await Promise.all([
    getAll('clients'),
    getAll('tasks'),
    getAll('activities'),
    /* Les annonces du site sont en cache 5 minutes côté site.js, et les deux
       appels dégradent en silence : le tableau de bord reste utilisable même
       si selogercm.com ne répond pas. */
    window.SLCM_SITE.fetchListings(),
    window.SLCM_MATCH.loadShared(),
    getAll('demands')
  ]);

  /* Annonces parues depuis le dernier passage qui répondent à une recherche :
     une occasion commerciale, donc de l'opérationnel — elle reste. */
  const fresh = window.SLCM_MATCH.freshMatches(allDemands, siteListings, shared);
  window._freshListings = siteListings;

  const today = dateLocale();
  const k = indicateursTableau(allActivities, allClients, allTasks, today);
  const parId = new Map(allClients.map(c => [String(c.id), c]));
  /* getAll trie par created_at décroissant : les plus récentes en tête. */
  const recentActivities = allActivities.slice(0, 6);
  const ecart = k.semaine - k.semainePrecedente;

  mainContent.innerHTML = `
    <h2>Tableau de bord</h2>
    <button onclick="showSaisieRapide()" class="btn btn-primary quick-cta">+ Saisie rapide</button>

    <!-- Quatre cartes, chacune mène à l'écran où l'on agit. Des liens
         plutôt que des onclick sur un <div> : clavier et lecteur d'écran
         les trouvent sans rien ajouter. -->
    <div class="dashboard">
      <a href="#aujourdhui" class="card card-link${k.aTraiter ? ' attention' : ''}">
        <h3>À traiter</h3>
        <p class="metric">${k.aTraiter}</p>
        <small>${k.aTraiter ? k.enRetard + ' en retard · ' + k.sansSuite + ' sans suite' : 'Rien en retard, personne sans suite'}</small>
      </a>
      <a href="#activites" class="card card-link">
        <h3>Cette semaine</h3>
        <p class="metric">${k.semaine}</p>
        <small>${k.semaine > 1 ? 'interactions notées' : 'interaction notée'} · ${ecart === 0 ? 'autant que' : (ecart > 0 ? '+' : '') + ecart + ' par rapport à'} la semaine dernière à la même date</small>
      </a>
      <a href="#clients" class="card card-link">
        <h3>Nouvelles demandes</h3>
        <p class="metric">${k.pipeline[0]}</p>
        <small>${k.pipeline[0] ? 'à qualifier' : 'Aucune à qualifier'}</small>
      </a>
      <a href="#pipeline" class="card card-link">
        <h3>En cours</h3>
        <p class="metric">${k.enCours}</p>
        <small>${k.pipeline[1]} en visite · ${k.pipeline[2]} en négociation · ${k.tauxSignature} % des clients signés</small>
      </a>
    </div>

    <div class="dashboard-charts">
      <div class="chart-container">
        <h3>Activité des 4 dernières semaines</h3>
        <div class="chart-box"><canvas id="activityChart"></canvas></div>
      </div>
      <div class="chart-container">
        <h3>Pipeline</h3>
        <div class="chart-box"><canvas id="statusChart"></canvas></div>
      </div>
    </div>

    ${fresh.length ? `
    <div class="alerts">
      <h3>Occasions</h3>
      <div class="alert alert-match" id="fresh-alert">
        <strong>${fresh.length} nouvelle${fresh.length > 1 ? 's' : ''} annonce${fresh.length > 1 ? 's' : ''} sur selogercm.com trouve${fresh.length > 1 ? 'nt' : ''} preneur</strong>
        ${fresh.slice(0, 4).map(f => {
          const noms = [...new Set(f.demands.map(h => {
            const c = parId.get(String(h.demand.client_id));
            return (c && c.name) || 'sans nom';
          }))];
          return `<p>${escHtml(f.listing.title || 'Sans titre')} — ${noms.slice(0, 3).map(escHtml).join(', ')}${noms.length > 3 ? ' et ' + (noms.length - 3) + ' autre(s)' : ''}</p>`;
        }).join('')}
        ${fresh.length > 4 ? `<p class="item-meta">et ${fresh.length - 4} autre(s).</p>` : ''}
        <div class="alert-actions">
          <button onclick="goToMatching()" class="btn btn-primary">Ouvrir les rapprochements</button>
          <button onclick="dismissFreshAlert()" class="btn btn-outline">J'ai vu</button>
        </div>
      </div>
    </div>` : ''}

    <div class="dashboard-sections">
      <div class="list">
        <h3>Vus une fois, jamais recontactés</h3>
        ${k.sansDeuxieme.length
          ? k.sansDeuxieme.slice(0, 8).map(({ client: c, activite: a }) => `<div class="list-item">
              <div><strong>${escHtml(c.name)}</strong>
                <div class="item-meta">${escHtml(getActivityLabel(a.type))} du ${escHtml(jourEnLettres(a.date))}</div></div>
              <div>
                ${c.phone ? `<a href="${escAttr(getWhatsApp(c.phone, c, 'followup'))}" target="_blank" rel="noopener" class="whatsapp-btn" title="Relancer sur WhatsApp"
                   data-journal-client="${Number(c.id)}" data-journal-type="whatsapp" data-journal-contexte="second contact">${ICON_WHATSAPP}</a>` : ''}
                <button onclick="addActivityFor('client', ${Number(c.id)})" class="edit-btn" title="Noter une activité">${ICON_ACTIVITY}</button>
              </div>
            </div>`).join('')
            + (k.sansDeuxieme.length > 8 ? `<p class="item-meta">et ${k.sansDeuxieme.length - 8} autre(s).</p>` : '')
          : '<p class="item-meta">Tous les contacts récents ont eu un second échange.</p>'}
      </div>
      <div class="list">
        <h3>Dernières activités</h3>
        ${recentActivities.length
          ? recentActivities.map(a => `<div class="list-item">
              <div><strong>${escHtml(getActivityLabel(a.type))}</strong>${a.client_id != null && parId.get(String(a.client_id)) ? ' — ' + escHtml(parId.get(String(a.client_id)).name) : ''}
                ${a.outcome ? `<span class="src-badge ${a.outcome === 'failed' || a.outcome === 'no_show' ? 'src-crm' : 'src-site'}">${escHtml(outcomeLabel(a.outcome))}</span>` : ''}
                <div class="item-meta">${escHtml(a.notes)}</div></div>
              <span class="item-meta">${formatDate(a.date)}</span>
            </div>`).join('')
          : '<p class="item-meta">Aucune activité enregistrée.</p>'}
      </div>
    </div>
  `;

  setTimeout(() => initCharts(k), 100);
}

/* Lit un token du thème courant. Chart.js ne connaît pas les variables CSS :
   sans ça, ses axes et ses légendes restent en gris foncé et disparaissent
   sur le fond sombre. */
function token(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

/* ═══════════════ COULEURS DES GRAPHIQUES ═══════════════

   Validées le 31/08/2026 contre les deux surfaces réelles du CRM (#ffffff et
   #18181b) : bande de luminosité, seuil de saturation, séparation en vision
   déficiente (pire paire voisine ΔE 9,1 en protanopie, seuil 8) et contraste.
   Ce ne sont pas des couleurs choisies à l'œil.

   Deux jeux, parce que les deux graphiques ne font pas le même travail :

     RAMPE   pour le pipeline. Ses quatre étapes sont ORDONNÉES, et elles sont
             déjà nommées sous l'axe : quatre teintes sans rapport laissaient
             croire à quatre catégories indépendantes, et la couleur
             n'encodait rien. Une seule teinte, du clair au foncé, dit qu'on
             avance vers la signature.

     SOURCES pour des catégories indépendantes — l'origine des clients
             jusqu'au 10/11/2026, les types d'activité depuis : teintes
             fixes, jamais recyclées, toujours dans le même ordre.

   L'orange de marque #ED7A14 ne peut pas servir tel quel sur fond sombre —
   luminosité 0,698, hors de la bande 0,48–0,67. D'où l'échelon #D4720F, sur
   le même principe que --accent-text dans la feuille de style. */
const CHART_COLORS = {
  light: {
    ramp:    ['#E9A45F', '#DF8730', '#C4680C', '#824509'],
    sources: ['#2a78d6', '#ED7A14', '#1baf7a', '#eda100', '#e87ba4', '#008300']
  },
  dark: {
    ramp:    ['#F6C795', '#EDA05A', '#D4720F', '#8A4E0D'],
    sources: ['#3987e5', '#D4720F', '#199e70', '#c98500', '#d55181', '#008300']
  }
};

function chartColors() {
  return document.documentElement.getAttribute('data-theme') === 'dark'
    ? CHART_COLORS.dark : CHART_COLORS.light;
}

/* Les graphiques d'un rendu précédent. Un canevas réutilisé sans détruire
   son graphique fait lever Chart.js (« Canvas is already in use ») : c'est
   ce qui arrivait quand le thème changeait pendant le chargement. */
let graphiquesTableau = [];

function initCharts(k) {
  graphiquesTableau.forEach(g => { try { g.destroy(); } catch (e) { /* déjà parti */ } });
  graphiquesTableau = [];

  /* Axes, légendes et grilles suivent le thème. */
  Chart.defaults.color = token('--fg-1');
  Chart.defaults.borderColor = token('--border-1');
  const family = token('--font-sans');
  if (family) Chart.defaults.font.family = family;

  /* maintainAspectRatio: false délègue la hauteur au CSS (.chart-box, 300px).
     Sans ça, Chart.js ignore les attributs du <canvas>, se dimensionne sur un
     parent sans hauteur, et le graphique débordait de sa carte. */
  const baseOptions = { responsive: true, maintainAspectRatio: false };
  const palette = chartColors();

  /* Activité par semaine — les types sont des catégories indépendantes :
     teintes fixes du jeu SOURCES, toujours dans le même ordre. */
  const activityCtx = document.getElementById('activityChart');
  if (activityCtx) {
    const types = ['visit', 'call', 'whatsapp', 'meeting', 'email'];
    graphiquesTableau.push(new Chart(activityCtx, {
      type: 'bar',
      data: {
        labels: k.semaines.map((s, i) => i === k.semaines.length - 1 ? 'Cette semaine' : 'Sem. du ' + formatDate(s.debut).slice(0, 5)),
        datasets: types.map((t, i) => ({
          label: getActivityLabel(t),
          data: k.semaines.map(s => s.parType[t] || 0),
          backgroundColor: palette.sources[i],
          borderWidth: 0,
          maxBarThickness: 32
        }))
      },
      options: Object.assign({}, baseOptions, {
        plugins: { legend: { position: 'bottom' } },
        scales: {
          x: { stacked: true, grid: { display: false } },
          y: { stacked: true, beginAtZero: true, ticks: { stepSize: 1 } }
        }
      })
    }));
  }

  /* Pipeline — étapes ORDONNÉES : une seule teinte, du clair au foncé.
     Barres horizontales : les libellés se lisent sans pencher la tête, et un
     clic ouvre la vue kanban. */
  const statusCtx = document.getElementById('statusChart');
  if (statusCtx) {
    graphiquesTableau.push(new Chart(statusCtx, {
      type: 'bar',
      data: {
        labels: ['Nouvelles demandes', 'Visites', 'Négociations', 'Signés'],
        datasets: [{
          label: 'Clients',
          data: k.pipeline,
          backgroundColor: palette.ramp,
          borderWidth: 0,
          borderRadius: { topRight: 4, bottomRight: 4 },
          maxBarThickness: 24
        }]
      },
      options: Object.assign({}, baseOptions, {
        indexAxis: 'y',
        onClick: () => showPipeline(),
        plugins: { legend: { display: false } },
        scales: {
          x: { beginAtZero: true, ticks: { stepSize: 1 } },
          y: { grid: { display: false } }
        }
      })
    }));
  }
}

/* ═══════════════ RENDU DES LISTES ═══════════════

   Les icônes étaient recopiées à l'identique dans cinq listes — le crayon
   cinq fois, les deux WhatsApp deux fois. Chaque ligne de liste dépassait
   les 3 000 caractères, ce qui rendait impossible de vérifier d'un coup
   d'œil que les valeurs venant de la base sont bien échappées. C'était la
   vraie raison pour laquelle l'échappement manquait ici : personne ne peut
   relire ça.

   Règle, désormais uniforme sur tout le fichier :
     escHtml() pour du texte, escAttr() dans un attribut,
     Number() pour un identifiant passé à un onclick. */

/* Ramène l'agent là d'où il venait après un enregistrement contextuel.
   Sans ça, noter une visite depuis la fiche d'un client le catapultait dans
   l'écran Activités, au milieu d'une liste qu'il n'était pas en train de lire. */
function returnTo(back, fallback) {
  if (back === 'clients') return showClients();
  if (back === 'aujourdhui') return showAujourdhui();
  if (back === 'properties') return showProperties();
  return fallback();
}

const ICON_SEARCH = '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M15.5 14h-.79l-.28-.27a6.5 6.5 0 001.48-5.34c-.47-2.78-2.79-5-5.59-5.34a6.505 6.505 0 00-7.27 7.27c.34 2.8 2.56 5.12 5.34 5.59a6.5 6.5 0 005.34-1.48l.27.28v.79l4.25 4.25c.41.41 1.08.41 1.49 0 .41-.41.41-1.08 0-1.49L15.5 14zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z"/></svg>';

const ICON_ACTIVITY = '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M19 3h-1V1h-2v2H8V1H6v2H5c-1.11 0-1.99.9-1.99 2L3 19a2 2 0 002 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 16H5V8h14v11zM7 10h5v5H7z"/></svg>';

const ICON_PAYMENT = '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M11.8 10.9c-2.27-.59-3-1.2-3-2.15 0-1.09 1.01-1.85 2.7-1.85 1.78 0 2.44.85 2.5 2.1h2.21c-.07-1.72-1.12-3.3-3.21-3.81V3h-3v2.16c-1.94.42-3.5 1.68-3.5 3.61 0 2.31 1.91 3.46 4.7 4.13 2.5.6 3 1.48 3 2.41 0 .69-.49 1.79-2.7 1.79-2.06 0-2.87-.92-2.98-2.1h-2.2c.12 2.19 1.76 3.42 3.68 3.83V21h3v-2.15c1.95-.37 3.5-1.5 3.5-3.55 0-2.84-2.43-3.81-4.7-4.4z"/></svg>';

const ICON_EDIT = '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg>';

const ICON_WHATSAPP = '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893A11.821 11.821 0 0020.885 3.488"/></svg>';

const ICON_PHONE = '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6.62 10.79a15.05 15.05 0 006.59 6.59l2.2-2.2a1 1 0 011.02-.24 11.36 11.36 0 003.57.57 1 1 0 011 1V20a1 1 0 01-1 1A17 17 0 013 4a1 1 0 011-1h3.5a1 1 0 011 1c0 1.25.2 2.45.57 3.57a1 1 0 01-.25 1.02l-2.2 2.2z"/></svg>';

const ICON_RELANCE = '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/></svg>';

function clientRow(c) {
  const status = c.status || 'nouvelle demande';
  const source = c.source || 'Non renseignée';
  /* Compté par showClients, qui charge les recherches une seule fois. */
  const nb = (window._demandCount && window._demandCount[String(c.id)]) || 0;
  return `<div class="list-item">
    <div>
      <strong>${escHtml(c.name)}</strong> — ${escHtml(c.phone || 'pas de numéro')}
      <span class="status-badge" data-status="${escAttr(status)}">${escHtml(status)}</span>
    </div>
    <div class="item-meta">Source : ${escHtml(source)}${c.source_detail ? ' (' + escHtml(c.source_detail) + ')' : ''}</div>
    <div class="item-meta">${nb ? nb + ' recherche' + (nb > 1 ? 's' : '') + ' active' + (nb > 1 ? 's' : '') : 'aucune recherche'}</div>
    <div class="item-meta">${formatDate(c.created_at)}</div>
    <div>
      <a href="${escAttr(getWhatsApp(c.phone, c, 'general'))}" target="_blank" rel="noopener" class="whatsapp-btn" title="WhatsApp général"
         data-journal-client="${Number(c.id)}" data-journal-type="whatsapp" data-journal-contexte="message général">${ICON_WHATSAPP}</a>
      <a href="${escAttr(getWhatsApp(c.phone, c, 'followup'))}" target="_blank" rel="noopener" class="relance whatsapp-btn" title="Relance WhatsApp"
         data-journal-client="${Number(c.id)}" data-journal-type="whatsapp" data-journal-contexte="relance">${ICON_RELANCE}</a>
      ${c.phone ? `<a href="tel:+${escAttr(normalizePhone(c.phone))}" class="edit-btn" title="Appeler"
         data-journal-client="${Number(c.id)}" data-journal-type="call">${ICON_PHONE}</a>` : ''}
      <button onclick="showClientDemands(${Number(c.id)})" class="edit-btn" title="Ses recherches">${ICON_SEARCH}</button>
      <button onclick="addActivityFor('client', ${Number(c.id)})" class="edit-btn" title="Noter une activité pour ce client">${ICON_ACTIVITY}</button>
      <button onclick="addPaymentFor('client', ${Number(c.id)})" class="edit-btn" title="Enregistrer un paiement de ce client">${ICON_PAYMENT}</button>
      <button onclick="editClient(${Number(c.id)})" class="edit-btn" title="Modifier la fiche">${ICON_EDIT}</button>
    </div>
  </div>`;
}

async function showClients() {
  UI.showLoading();
  const [clients, demands] = await Promise.all([getAll('clients'), getAll('demands')]);

  /* Compteur de recherches actives, calculé une fois pour toute la liste
     plutôt qu'une requête par ligne. */
  window._demandCount = {};
  demands.filter(d => d.active !== false).forEach(d => {
    const k = String(d.client_id);
    window._demandCount[k] = (window._demandCount[k] || 0) + 1;
  });
  window._clients = clients;
  mainContent.innerHTML = `
    <h2>Clients</h2>
    <div class="toolbar">
      <input type="search" id="client-search" class="search-input" placeholder="Rechercher : nom, téléphone, statut, source…">
      <button onclick="showClientForm()" class="btn btn-primary">Ajouter Client</button>
      <button onclick="exportCSV('clients')" class="ghost-btn">Export CSV</button>
    </div>
    <div class="list" id="client-list">
      ${clients.length ? clients.map(clientRow).join('') : '<p class="item-meta">Aucun client pour le moment.</p>'}
    </div>
  `;

  const ci = document.getElementById('client-search');
  if (ci) {
    let ct = null;
    ci.addEventListener('input', () => {
      clearTimeout(ct);
      ct = setTimeout(() => {
        const q = ci.value.trim().toLowerCase();
        const terms = q ? q.split(/\s+/) : [];
        document.querySelectorAll('#client-list .list-item').forEach((el, i) => {
          const c = window._clients[i] || {};
          const hay = [c.name, c.phone, c.email, c.status, c.source, c.source_detail].join(' ').toLowerCase();
          el.style.display = terms.every(t => hay.indexOf(t) !== -1) ? '' : 'none';
        });
      }, 180);
    });
  }
}

function showClientForm(client = null) {
  mainContent.innerHTML = `
    <h2>${client ? 'Modifier' : 'Ajouter'} Client</h2>
    <form id="client-form">
      <div class="form-group">
        <label>Nom:</label>
        <input type="text" id="client-name" value="${escAttr((client && client.name) || '')}" required>
      </div>
      <div class="form-group">
        <label>Téléphone:</label>
        <input type="tel" id="client-phone" value="${escAttr((client && client.phone) || '')}">
      </div>
      <div class="form-group">
        <label>Email:</label>
        <input type="email" id="client-email" value="${escAttr((client && client.email) || '')}">
      </div>
      <div class="form-group">
        <label>Source de contact:</label>
        <select id="client-source" onchange="toggleClientSourceDetail()">
          <option value="">Sélectionner</option>
          <option value="facebook" ${client && client.source === 'facebook' ? 'selected' : ''}>Facebook</option>
          <option value="Koutchoumi" ${client && client.source === 'Koutchoumi' ? 'selected' : ''}>Koutchoumi</option>
          <option value="selogercm" ${client && client.source === 'selogercm' ? 'selected' : ''}>selogercm</option>
          <option value="Recommendations" ${client && client.source === 'Recommendations' ? 'selected' : ''}>Recommendations</option>
          <option value="autres" ${client && client.source === 'autres' ? 'selected' : ''}>Autres</option>
        </select>
      </div>
      <div class="form-group" id="client-source-detail-group" style="display: ${client && client.source === 'autres' ? 'block' : 'none'};">
        <label>Précisez:</label>
        <input type="text" id="client-source-detail" value="${escAttr(client ? (client.source_detail || '') : '')}">
      </div>
      <div class="form-group">
        <label>Type:</label>
        <select id="client-type">
          ${Object.keys(CLIENT_TYPE_FR).map(t =>
            `<option value="${escAttr(t)}" ${client && client.type === t ? 'selected' : ''}>${escHtml(CLIENT_TYPE_FR[t])}</option>`
          ).join('')}
        </select>
      </div>
      <div class="form-group">
        <label>Statut demande:</label>
        <select id="client-status">
          <option value="nouvelle demande" ${client && client.status === 'nouvelle demande' ? 'selected' : ''}>Nouvelle demande</option>
          <option value="visite" ${client && client.status === 'visite' ? 'selected' : ''}>Visite</option>
          <option value="négociation" ${client && client.status === 'négociation' ? 'selected' : ''}>Négociation</option>
          <option value="signé" ${client && client.status === 'signé' ? 'selected' : ''}>Signé</option>
        </select>
      </div>
      <!-- Le bloc « Sa recherche » a quitté ce formulaire le 31/08/2026 :
           un client peut porter plusieurs recherches. Elles vivent désormais
           dans leur propre table et se gèrent depuis la liste des clients. -->

      ${client ? '<div class="form-group" id="client-demands-summary"></div>' : ''}
      <div class="form-group">
        <label>Notes <span class="item-meta">— sur la personne. Ce qu'elle cherche se note dans ses recherches.</span></label>
        <textarea id="client-notes">${escHtml((client && client.notes) || '')}</textarea>
      </div>
      <button type="submit" class="btn btn-primary">${client ? 'Modifier' : 'Ajouter'}</button>
      <button type="button" onclick="showClients()" class="btn btn-outline">Annuler</button>
    </form>
  `;

  /* Le champ « Précisez » de la source « autres » se répète d'un client à
     l'autre : on rappelle ce qui a déjà été écrit. */
  wireSuggestions('client-source-detail', 'clients', 'source_detail');
  if (client) fillDemandsSummary(client.id);

  document.getElementById('client-form').addEventListener('submit', (e) => {
    e.preventDefault();
    saveClient(client ? client.id : null);
  });
}

async function saveClient(id) {
  const client = {
    name: document.getElementById('client-name').value,
    phone: document.getElementById('client-phone').value,
    email: document.getElementById('client-email').value,
    source: document.getElementById('client-source').value,
    source_detail: document.getElementById('client-source-detail') ? document.getElementById('client-source-detail').value : null,
    type: document.getElementById('client-type').value,
    status: document.getElementById('client-status').value,
    notes: document.getElementById('client-notes').value
  };

  /* Doublon : on demande avant d'écrire, pas après. Une fois la fiche créée,
     la corriger coûte plus cher que de renoncer — le CRM ne sait pas
     supprimer (voir le README). L'agent garde le dernier mot : deux
     homonymes existent, et un couple peut partager un numéro. */
  const jumeaux = findDuplicates({ id, name: client.name, phone: client.phone },
                                 await getAll('clients'));
  if (jumeaux.length) {
    const liste = jumeaux.slice(0, 3)
      .map(d => (d.client.name || 'sans nom') + ' (' + d.raison + ')').join(', ');
    const continuer = await UI.confirm(
      'Une fiche existe déjà : ' + liste + '.'
      + '\n\nSi c\'est la même personne avec une SECONDE recherche, créer une '
      + 'deuxième fiche est aujourd\'hui la seule façon de faire — le formulaire '
      + 'ne porte qu\'une demande par client.',
      { title: 'Fiche similaire', confirmLabel: 'Créer quand même', cancelLabel: 'Revenir à la saisie' });
    if (!continuer) return;
  }

  try {
    /* .select() renvoie la ligne telle qu'elle est en base — avec son id pour
       une création, et les valeurs réellement retenues. C'est cette ligne-là
       qu'on évalue ensuite, pas les champs du formulaire. */
    const { data, error } = id
      ? await supabaseClient.from('clients').update(client).eq('id', id).select()
      : await supabaseClient.from('clients').insert([client]).select();
    if (error) throw error;

    /* À la CRÉATION, on enchaîne sur la recherche : c'est au moment où le
       client appelle qu'on sait ce qu'il veut, et ne pas le lui demander là
       revient à ne jamais le noter. En modification, non : la fiche et ses
       recherches se gèrent séparément. */
    if (!id && data && data[0]) {
      UI.toast('Client enregistré. Que cherche-t-il ?', 'success', 6000);
      showDemandForm(null, { client_id: data[0].id }, 'clients');
    } else {
      showClients();
    }
  } catch (error) {
    console.error('Erreur lors de l\'enregistrement du client:', error);
    UI.handleError(error);
  }
}

function toggleClientSourceDetail() {
  const source = document.getElementById('client-source').value;
  const detailGroup = document.getElementById('client-source-detail-group');
  if (detailGroup) {
    detailGroup.style.display = source === 'autres' ? 'block' : 'none';
  }
}

/* État de la vue Propriétés : conservé entre les rendus pour que la
   recherche n'oblige pas à re-télécharger les données à chaque frappe. */
const propsView = { crm: [], site: [], confreres: [], q: '', src: 'all', loaded: false, showUnits: false };

/* Vocabulaire des types de biens, UNIQUE pour les trois endroits où il sert :
   les annonces du site (listings.type, hors de notre main), les fiches biens
   du CRM (properties.type, contrainte élargie par sql/04_property_types.sql)
   et les critères d'une recherche (demands.wanted_types).

   Les clés sont exactement celles de la base du site. Une divergence
   d'orthographe ne produit aucune erreur : elle rend simplement le
   rapprochement muet, ce qui est bien pire. */
const TYPE_FR = {
  apartment: 'Appartement', studio: 'Studio', villa: 'Villa', house: 'Maison',
  duplex: 'Duplex', building: 'Immeuble', 'plots-of-land': 'Terrain',
  warehouse: 'Entrepôt', office: 'Bureau', shop: 'Boutique', commercial: 'Local commercial'
};

/* Les quartiers de Douala, proposés en liste parce qu'ils reviennent tous les
   jours. La liste n'est pas fermée : le formulaire de recherche accepte aussi
   des quartiers libres — Yaoundé, Kribi, Bafoussam — voir freeDistricts(). */
const DEMAND_DISTRICTS = ['Bonapriso','Bali','Bonanjo','Bonamoussadi','Makepe','Logpom',
  'Logbessou','Akwa','Deido','Kotto','Bonabéri','Yassa','Bonadiwoto','Youpwe','Ndogbong'];

/* Ce qui, dans une recherche, ne vient pas de la liste ci-dessus. */
function freeDistricts(wanted) {
  return (wanted || []).filter(d => DEMAND_DISTRICTS.indexOf(d) === -1);
}

/* Fusionne la sélection en liste et la saisie libre, sans doublon et sans
   valeur vide. La comparaison ignore casse et accents : « bonapriso » saisi
   à la main ne doit pas s'ajouter à côté de « Bonapriso » coché. */
function mergeDistricts(selectId, freeInputId) {
  const listes = multiVals(selectId) || [];
  const brut = (document.getElementById(freeInputId) || {}).value || '';
  const libres = brut.split(/[,;\n]/).map(x => x.trim()).filter(Boolean);

  const out = [];
  const vus = new Set();
  listes.concat(libres).forEach(d => {
    const k = looseKey(d);
    if (!k || vus.has(k)) return;
    vus.add(k);
    out.push(d);
  });
  return out.length ? out : null;
}

function multiVals(id) {
  const el = document.getElementById(id);
  if (!el) return null;
  const v = Array.from(el.selectedOptions).map(o => o.value);
  return v.length ? v : null;
}
function numOrNull(id) {
  const el = document.getElementById(id);
  const n = el && el.value !== '' ? Number(el.value) : null;
  return Number.isFinite(n) ? n : null;
}

async function showProperties(force) {
  UI.showLoading();

  if (!propsView.loaded || force) {
    const [crm, site, confreres] = await Promise.all([
      getAll('properties'),
      (window.SLCM_SITE && window.SLCM_SITE.fetchListings) ? window.SLCM_SITE.fetchListings() : Promise.resolve([]),
      getAll('confreres')
    ]);
    propsView.crm = crm;
    propsView.site = site;
    propsView.confreres = confreres;
    propsView.loaded = true;
  }

  mainContent.innerHTML = `
    <h2>Propriétés</h2>
    <div class="toolbar">
      <input type="search" id="prop-search" class="search-input" placeholder="Rechercher : référence (CF26-DLA-028 ou 28), titre, quartier, confrère, référence…" value="${escAttr(propsView.q)}">
      <select id="prop-source" class="search-select">
        <option value="all"  ${propsView.src === 'all'  ? 'selected' : ''}>Toutes les sources</option>
        <option value="site" ${propsView.src === 'site' ? 'selected' : ''}>selogercm.com</option>
        <option value="crm"  ${propsView.src === 'crm'  ? 'selected' : ''}>Saisies CRM</option>
      </select>
      <button onclick="showPropertyForm()" class="btn btn-primary">Ajouter</button>
      <button onclick="showInbox()" class="ghost-btn" title="Coller un message reçu d'un confrère">Depuis un message</button>
      <button onclick="showConfreres()" class="ghost-btn" title="Le répertoire des confrères">Confrères</button>
      <button onclick="showCaptures()" class="ghost-btn" title="Tout ce qui circule dans les groupes WhatsApp, publié ou non">Annonces des groupes</button>
      <button onclick="showVeille()" class="ghost-btn" title="Les biens publiés chaque jour sur CoinAfrique et Koutchoumi">Annonces des sites</button>
      <button onclick="toggleUnits()" class="ghost-btn" id="units-toggle" title="Les logements d'un immeuble sont masqués par défaut">${propsView.showUnits ? 'Masquer' : 'Afficher'} les logements</button>
      <button onclick="exportCSV('properties')" class="ghost-btn" title="Exporter en CSV">Export CSV</button>
      <button onclick="showProperties(true)" class="ghost-btn" title="Recharger depuis selogercm.com">↻</button>
    </div>
    <details class="prop-pli" id="traces-pli">
      <summary>Retrouver une annonce à partir de son texte</summary>
      <p class="item-meta">Colle une annonce reçue : le CRM cherche dans les groupes importés qui l’a postée, où, quand — et qui l’a postée en premier.</p>
      <textarea id="traces-texte" rows="5" placeholder="Colle ici le texte de l’annonce, tel que tu l’as reçu."></textarea>
      <div class="capture-actions"><button onclick="retrouverAnnonce()" class="btn btn-primary" id="traces-chercher">Chercher</button></div>
      <div id="traces-resultat"></div>
    </details>
    <div id="relances"></div>
    <div class="quartier-filtres" id="prop-quartiers"></div>
    <p class="item-meta" id="prop-count"></p>
    <div class="list" id="prop-list"></div>
  `;
  renderRelances();

  const input = document.getElementById('prop-search');
  const sel = document.getElementById('prop-source');
  let t = null;
  input.addEventListener('input', () => {
    clearTimeout(t);
    t = setTimeout(() => { propsView.q = input.value; renderPropsList(); }, 180);
  });
  sel.addEventListener('change', () => { propsView.src = sel.value; renderPropsList(); });

  renderPropsList();
}

/* ═══════════════ VIGNETTES ═══════════════

   Deux titres se ressemblent souvent au point d'être indiscernables dans une
   liste — « Appartement 02ch Bonapriso » revient cinq fois. La photo est ce
   qui les sépare en un regard. */

/* La première photo de l'annonce, ou null. Tolère un champ absent, vide, ou
   contenant autre chose que des chaînes : la vignette est un confort, elle
   ne doit jamais faire échouer un rendu. */
function coverOf(listing) {
  const images = listing && listing.images;
  if (!Array.isArray(images)) return null;
  const url = images.find(u => typeof u === 'string' && u.trim());
  return url ? url.trim() : null;
}

/* Code court affiché quand il n'y a pas de photo. Écrit à la main plutôt que
   tronqué de TYPE_FR : « Terrain » et « Local commercial » donneraient TER et
   LOC par découpe, mais « Immeuble » donnerait IMM et « Maison » MAI — autant
   fixer le vocabulaire une fois. */
const TYPE_CODE = {
  apartment: 'APP', studio: 'STU', villa: 'VIL', house: 'MAI',
  duplex: 'DUP', building: 'IMM', 'plots-of-land': 'TER',
  warehouse: 'ENT', office: 'BUR', shop: 'BOU', commercial: 'LOC'
};

/* Teinte stable dérivée de l'identifiant. Le but n'est pas d'être joli mais
   de DISTINGUER : deux appartements du même quartier, sans photo ni l'un ni
   l'autre, doivent quand même porter deux pastilles différentes. */
function hueFrom(key) {
  const s = String(key || '');
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360;
  return h;
}

/* La vignette. La pastille colorée est TOUJOURS rendue, l'image se pose
   par-dessus. Donc : une fiche sans photo garde un repère visuel, et une URL
   cassée retire son <img> (onerror) en laissant la pastille — jamais l'icône
   d'image brisée du navigateur, jamais de saut de mise en page.

   `loading="lazy"` n'est pas un raffinement ici : la variante `public` de
   Cloudflare pèse ~95 Ko et la liste peut afficher 200 biens. */
function thumbHtml(cover, key, type) {
  const code = TYPE_CODE[type] || '—';
  const img = cover
    ? `<img src="${escAttr(cover)}" alt="" loading="lazy" decoding="async" onerror="this.remove()">`
    : '';
  return `<span class="thumb" style="--thumb-h:${hueFrom(key)}" data-code="${escAttr(code)}">${img}</span>`;
}

/* Fusionne les biens publiés sur selogercm.com et les saisies internes.
   Un bien du site déjà rattaché à une fiche CRM (listing_id) n'apparaît
   qu'une fois : la fiche CRM prime et porte le lien vers l'annonce. */
/* ═══════════════ FILTRE PAR QUARTIER (01/12/2026) ═══════════════
   Le quartier d'un bien, ramené au quartier principal (« Denver » →
   Bonamoussadi, via SECTEURS) et comparé sans casse ni accents : « Bonabéri »
   et « bonaberi » font un seul bouton. */
const QUARTIERS_VISIBLES = 12;
function quartierDuBien(r) {
  const q = quartierEtSecteur({ district: r.district, address: r.address }).quartier || r.address;
  const nom = String(q || '').split(',')[0].trim();
  return { cle: looseKey(nom), nom };
}

/* [{cle, nom, n}] du plus fourni au moins fourni ; l'orthographe affichée
   est la plus fréquente. */
function compterQuartiers(rows) {
  const par = new Map();
  (rows || []).forEach(r => {
    const { cle, nom } = quartierDuBien(r);
    if (!cle) return;
    if (!par.has(cle)) par.set(cle, { cle, n: 0, noms: new Map() });
    const e = par.get(cle);
    e.n++;
    e.noms.set(nom, (e.noms.get(nom) || 0) + 1);
  });
  return [...par.values()].map(e => {
    const nom = [...e.noms.entries()].sort((a, b) => b[1] - a[1])[0][0];
    return { cle: e.cle, n: e.n, nom: nom.charAt(0).toUpperCase() + nom.slice(1) };
  }).sort((a, b) => b.n - a.n || a.nom.localeCompare(b.nom, 'fr'));
}

function renderQuartiersBiens(rows) {
  const box = document.getElementById('prop-quartiers');
  if (!box) return;
  const liste = compterQuartiers(rows);
  if (!liste.length) { box.innerHTML = ''; return; }
  const choisi = propsView.quartier;
  let visibles = propsView.tousQuartiers ? liste : liste.slice(0, QUARTIERS_VISIBLES);
  if (choisi && !visibles.some(q => q.cle === choisi)) {
    const q = liste.find(x => x.cle === choisi);
    visibles = visibles.concat(q ? [q] : [{ cle: choisi, nom: choisi, n: 0 }]);
  }
  const bouton = (cle, libelle, n) => `<button type="button" class="quartier-puce${cle === choisi ? ' is-active' : ''}"
      onclick="choisirQuartierBiens('${escAttr(cle)}')">${escHtml(libelle)} <span class="quartier-n">${n}</span></button>`;
  const reste = liste.length - QUARTIERS_VISIBLES;
  box.innerHTML = bouton('', 'Tous', rows.length)
    + visibles.map(q => bouton(q.cle, q.nom, q.n)).join('')
    + (reste > 0 ? `<button type="button" class="ghost-btn quartier-plus" onclick="basculerQuartiersBiens()">${propsView.tousQuartiers ? 'Moins' : '+ ' + reste + ' autre' + (reste > 1 ? 's' : '')}</button>` : '');
}

function choisirQuartierBiens(cle) {
  propsView.quartier = propsView.quartier === cle ? '' : cle;
  renderPropsList();
}

function basculerQuartiersBiens() {
  propsView.tousQuartiers = !propsView.tousQuartiers;
  renderPropsList();
}

function mergeProperties() {
  const linked = new Set(propsView.crm.map(p => p.listing_id).filter(Boolean));
  /* Les annonces par identifiant : une fiche CRM rattachée ne porte que
     `listing_id`, jamais les photos. Sa vignette vient donc de l'annonce —
     qui reste dans propsView.site même quand on la retire de l'affichage. */
  const parId = new Map(propsView.site.map(l => [String(l.id), l]));
  const confParId = new Map((propsView.confreres || []).map(c => [c.id, c]));
  const crm = propsView.crm.map(p => Object.assign({}, p, {
    _src: p.listing_id ? 'site' : 'crm',
    _linked: !!p.listing_id,
    _cover: p.listing_id ? coverOf(parId.get(String(p.listing_id))) : null,
    _confrere: p.confrere_id ? confParId.get(p.confrere_id) || null : null,
    _ref: p.listing_id ? ((parId.get(String(p.listing_id)) || {}).ref || '') : '',
    /* Un logement d'immeuble. Masque par defaut dans la liste generale : un
       immeuble de douze appartements y noierait tout le reste du
       portefeuille, et on le consulte depuis sa fiche d'immeuble. */
    _unit: !!p.parent_id
  }));
  const site = propsView.site
    .filter(l => !linked.has(l.id))
    .map(l => ({
      id: null, _siteId: l.id, _slug: l.slug, _ref: l.ref || '', _src: 'site', _linked: false,
      title: l.title, address: [l.district, l.city].filter(Boolean).join(', '), district: l.district,
      price: l.price, status: l.status, type: l.type, created_at: l.created_at,
      _cover: coverOf(l)
    }));
  return crm.concat(site);
}

function renderPropsList() {
  const q = propsView.q.trim().toLowerCase();
  let rows = mergeProperties();
  if (!propsView.showUnits) rows = rows.filter(r => !r._unit);
  if (propsView.src !== 'all') rows = rows.filter(r => r._src === propsView.src);
  if (q) {
    const terms = q.split(/\s+/);
    rows = rows.filter(r => {
      const c = r._confrere;
      const hay = [r.title, r.address, r.type, r.status, r.price, r._slug, r._ref,
                   codeKeys(r.code), codeKeys(r.ancien_code), r.confrere_ref, c && c.name, c && c.agency].join(' ').toLowerCase();
      return terms.every(t => hay.indexOf(t) !== -1);
    });
  }
  /* Les compteurs suivent la source et la recherche, pas le quartier choisi :
     on voit ce que donnerait un autre quartier avant d'y cliquer. */
  renderQuartiersBiens(rows);
  if (propsView.quartier) rows = rows.filter(r => quartierDuBien(r).cle === propsView.quartier);

  const box = document.getElementById('prop-list');
  const cnt = document.getElementById('prop-count');
  if (cnt) {
    const nSite = propsView.site.length;
    cnt.textContent = `${rows.length} bien(s) affiché(s) · ${nSite} publié(s) sur selogercm.com · ${propsView.crm.length} fiche(s) CRM`;
  }
  if (!box) return;

  if (!rows.length) {
    box.innerHTML = '<p>Aucun bien ne correspond à cette recherche.</p>';
    return;
  }

  box.innerHTML = rows.map(p => {
    const badge = p._src === 'site'
      ? '<span class="src-badge src-site" title="Publié sur selogercm.com">SITE</span>'
      : '<span class="src-badge src-crm" title="Saisie interne">CRM</span>';
    /* Prix sur demande : le vrai prix reste visible ICI (usage interne),
       marqué pour rappeler qu'il n'est pas publié. */
    const price = (Number(p.price) > 0 ? Number(p.price).toLocaleString('fr-FR') + ' FCFA'
                   : (p.prix_sur_demande ? 'Prix sur demande' : 'Prix non renseigné'))
                + (p.prix_sur_demande && Number(p.price) > 0 ? ' · publié « sur demande »' : '');
    const slug = p._slug || p.listing_slug;
    const link = slug
      ? `<a href="https://selogercm.com/annonce/${encodeURIComponent(slug)}" target="_blank" rel="noopener" class="ghost-btn" title="Voir l'annonce en ligne">Voir</a>`
      : '';
    /* Partage : uniquement pour un bien ayant une page publique.
       Une fiche purement interne n'a pas d'URL à envoyer. */
    const sid = p._siteId || p.listing_id;
    const share = (slug && sid)
      ? `<button onclick="shareListing('${escAttr(sid)}')" class="ghost-btn share-btn" title="Partager à un client">Partager</button>`
      : '';
    const action = p.id
      ? `<button onclick="addActivityFor('property', ${Number(p.id)})" class="edit-btn" title="Noter une activité sur ce bien">${ICON_ACTIVITY}</button>`
        + `<button onclick="editProperty(${Number(p.id)})" class="edit-btn" title="Modifier la fiche">${ICON_EDIT}</button>`
      : `<button onclick="importListing('${escAttr(p._siteId)}')" class="edit-btn" title="Créer une fiche CRM pour ce bien">+ Fiche</button>`;
    /* Le code public en tête : c'est ce que cite le prospect au téléphone. */
    const code = p.code ? `<span class="src-badge" title="Code public, imprimé sur les visuels">${escHtml(p.code)}</span> ` : '';
    const c = p._confrere;
    const origine = c
      ? `<div class="item-meta">Via ${escHtml(c.name)}${c.agency ? ' (' + escHtml(c.agency) + ')' : ''}${p.confrere_ref ? ' · sa réf. ' + escHtml(p.confrere_ref) : ''}${p.commission ? ' · ' + escHtml(p.commission) : ''}</div>`
      : '';
    /* WhatsApp dès qu'un confrère est relié, même sans numéro connu (un
       export de groupe ne donne souvent que son nom) : WhatsApp fera alors
       choisir la conversation. Appeler exige un numéro. */
    const ecrire = (c && p.id)
      ? `<button onclick="contactConfrere(${Number(p.id)})" class="ghost-btn" title="Relancer le confrère ou lui demander les médias">WhatsApp</button>`
        + (confrereWa(c) ? `<a href="tel:+${escAttr(confrereWa(c))}" class="ghost-btn" title="Appeler le confrère">Appeler</a>` : '')
      : '';
    /* Vendu : la fiche passe « vendu » et, si le bien est en ligne, l'annonce
       du site aussi — une offre de groupe se vend vite. */
    const vendu = (p.id && p.status === 'available')
      ? `<button onclick="markSold(${Number(p.id)})" class="ghost-btn" title="Marquer vendu / loué (et sur le site)">Vendu</button>`
      : '';
    /* Le visuel part de la fiche : code public sur le badge, champs remplis.
       Utile surtout aux terrains ; les logements se publient avec leurs photos. */
    const visuel = p.id
      ? `<a href="visuel-terrain-bonapriso.html?bien=${Number(p.id)}" class="ghost-btn" title="Créer le visuel de ce bien">Visuel</a>`
      : '';
    const publier = (p.id && p.code && !p.listing_slug && p.status === 'available')
      ? `<button onclick="showPublishForm(${Number(p.id)})" class="ghost-btn" title="Publier sur selogercm.com avec des photos">Publier</button>`
      : '';
    /* Déjà en ligne : ajouter les photos ou la vidéo arrivées après coup
       (crm-medias). Seulement nos annonces CF/SL : le site refuse les autres. */
    const medias = (p.id && p.listing_slug && /^(CF|SL)\d{2}-/.test(p.code || ''))
      ? `<button onclick="showMediasForm(${Number(p.id)})" class="ghost-btn" title="Ajouter des photos ou une vidéo à l'annonce en ligne">Médias</button>`
      : '';
    return `<div class="list-item">
      ${thumbHtml(p._cover, p.id || p._siteId || p.title, p.type)}
      <div>${code}<strong>${escHtml(p.title || 'Sans titre')}</strong> ${badge}</div>
      <div class="item-meta">${escHtml(p.address || '')} — ${price}${p._ref ? ' · ' + escHtml(p._ref) : ''}</div>
      ${origine}
      <div class="item-meta">${formatDate(p.created_at)}</div>
      <div>${link}${share}${ecrire}${publier}${medias}${visuel}${vendu}${action}</div>
    </div>`;
  }).join('');
}

/* Crée une fiche CRM rattachée à une annonce du site.
   Le bien n'est pas dupliqué : la fiche porte listing_id + listing_slug
   et sert de point d'accroche aux activités, paiements et commissions. */
async function importListing(siteId) {
  const l = propsView.site.find(x => String(x.id) === String(siteId));
  if (!l) return;
  const { data, error } = await supabaseClient.from('properties').insert([{
    title: l.title,
    address: [l.district, l.city].filter(Boolean).join(', '),
    type: l.type === 'apartment' ? 'apartment' : 'house',
    price: l.price,
    status: l.status === 'active' ? 'available' : 'available',
    description: 'Importé depuis selogercm.com',
    listing_id: l.id,
    listing_slug: l.slug,
    source: 'site'
  }]).select();
  if (error) { UI.toast('Import impossible : ' + error.message, 'error'); return; }
  if (data && data[0]) propsView.crm.unshift(data[0]);
  UI.toast('Fiche CRM créée pour « ' + (l.title || 'ce bien') + ' »', 'success');
  renderPropsList();
  alertClientsForListing(l);
}

/* ═══════════════ PARTAGE À UN CLIENT ═══════════════ */

/* Sélecteur de client : on montre en tête ceux dont la demande
   correspond au bien, pour éviter de faire défiler toute la base. */
async function shareListing(siteId) {
  const listing = (propsView.site || []).find(x => String(x.id) === String(siteId))
    || await window.SLCM_SITE.fetchListing(siteId);
  if (!listing) { UI.toast('Annonce introuvable.', 'error'); return; }

  const clients = await getAll('clients');
  if (!clients.length) { UI.toast('Aucun client enregistré.', 'error'); return; }

  /* Les clients dont la demande colle au bien remontent en tête :
     inutile de faire défiler toute la base à chaque partage. */
  /* Un client peut porter plusieurs recherches : on retient la meilleure,
     puisque c'est la personne qu'on va contacter, pas sa recherche. */
  const demands = await getAll('demands');
  const meilleur = new Map();
  window.SLCM_MATCH.demandsForListing(listing, demands).forEach(h => {
    const k = String(h.demand.client_id);
    if (!meilleur.has(k) || meilleur.get(k) < h.score) meilleur.set(k, h.score);
  });

  const scored = clients.map(c => {
    const score = meilleur.get(String(c.id)) || 0;
    return { c, score, fit: score > 0 };
  }).sort((a, b) => b.score - a.score || String(a.c.name || '').localeCompare(String(b.c.name || '')));

  const body = document.createElement('div');
  body.innerHTML = `
    <p class="item-meta">${escHtml(listing.title || '')} — ${Number(listing.price) > 0 ? Number(listing.price).toLocaleString('fr-FR') + ' FCFA' : 'prix sur demande'}</p>
    <input type="search" id="pick-search" class="search-input" placeholder="Filtrer les clients…" style="margin:.6rem 0;width:100%">
    <div class="pick-list" id="pick-list">
      ${scored.map(({ c, score, fit }) => `
        <label class="pick-row"${c.phone ? '' : ' title="Pas de numéro : envoi impossible"'}>
          <input type="checkbox" value="${escAttr(c.id)}"${c.phone ? '' : ' disabled'}>
          <span class="pick-name">${escHtml(c.name || 'Sans nom')}</span>
          <span class="item-meta">${escHtml(c.phone || 'pas de numéro')}</span>
          ${fit ? `<span class="src-badge src-site">MATCH ${score}%</span>` : ''}
        </label>`).join('')}
    </div>
    <p class="item-meta" style="margin-top:.6rem">WhatsApp ouvre un onglet par client. Au-delà de trois ou quatre, le navigateur en bloque une partie.</p>`;

  const inp = body.querySelector('#pick-search');
  inp.addEventListener('input', () => {
    const q = inp.value.trim().toLowerCase();
    body.querySelectorAll('.pick-row').forEach(el => {
      el.style.display = el.textContent.toLowerCase().indexOf(q) !== -1 ? '' : 'none';
    });
  });

  UI.modal({
    title: 'Partager ce bien',
    body: body,
    actions: [
      { label: 'Annuler', variant: 'ghost' },
      {
        label: 'Envoyer sur WhatsApp',
        variant: 'primary',
        onClick: async () => {
          const ids = Array.from(body.querySelectorAll('#pick-list input:checked')).map(i => Number(i.value));
          if (!ids.length) { UI.toast('Aucun client sélectionné.', 'error'); return false; }
          let sent = 0;
          for (const id of ids) {
            const c = clients.find(x => x.id === id);
            if (!c || !c.phone) continue;
            sendWhatsApp(c.phone, window.SLCM_MATCH.shareMessage(listing, c),
                         { client_id: c.id, contexte: 'annonce partagée : ' + (listing.title || 'sans titre') });
            await window.SLCM_MATCH.markShared(id, listing);
            sent++;
          }
          UI.toast(sent + ' envoi(s) préparé(s).', 'success');
        }
      }
    ]
  });
}


/* Le repère « déjà vu » n'avance que sur action de l'agent : recharger deux
   fois le tableau de bord ne doit pas faire disparaître l'alerte en silence. */
function goToMatching() {
  /* Pas `navTo(...)()` : navTo fabrique un gestionnaire, elle ne navigue pas.
     C'est précisément la confusion qui rendait le bouton Rapprochements inerte
     avant le 31/08 — on ne la réintroduit pas dans un onclick. */
  setActiveNav(matchingBtn);
  showMatching();
}

function dismissFreshAlert() {
  window.SLCM_MATCH.markSeen(window._freshListings || []);
  const el = document.getElementById('fresh-alert');
  if (el) el.remove();
}

/* ═══════════════ SUGGESTIONS ET VALEURS RETENUES ═══════════════

   Deux conforts de saisie, sans intelligence artificielle non plus.

   Les suggestions ne devinent rien : elles rappellent ce qui a déjà été
   saisi. Le but n'est pas de taper moins vite, c'est d'éviter les variantes.
   « Bonapriso », « bonapriso » et « Bonaprisso » sont trois quartiers pour
   une base de données et un seul pour un humain — et c'est exactement ce
   genre d'écart qui rend un rapprochement muet sans qu'on comprenne
   pourquoi. */

function looseKey(v) {
  return String(v == null ? '' : v)
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().trim();
}

/** Fabrique un fetchSuggestions à partir de valeurs déjà en base. */
function suggestFrom(values, extra) {
  const uniques = [...new Set(
    (values || []).concat(extra || [])
      .filter(Boolean).map(v => String(v).trim()).filter(v => v.length > 1)
  )].sort((a, b) => a.localeCompare(b, 'fr'));

  return (q) => {
    const key = looseKey(q);
    return uniques
      .filter(v => looseKey(v).indexOf(key) !== -1)
      .slice(0, 8)
      .map(v => ({ label: v }));
  };
}

/* ─── Valeurs retenues d'une saisie à l'autre ───

   Un agent qui enregistre quatre visites d'affilée reprend quatre fois le
   même type. La dernière valeur choisie devient le défaut de la CRÉATION
   suivante — jamais d'une modification, où elle écraserait une donnée
   existante. Le repère est local au navigateur : c'est une habitude de
   saisie, pas une donnée du CRM. */

/** Branche l'autocomplétion d'un champ sur les valeurs déjà en base. */
async function wireSuggestions(inputId, table, column, extra) {
  const el = document.getElementById(inputId);
  if (!el || !window.UI || typeof UI.autocomplete !== 'function') return;
  const rows = await getAll(table);
  if (!el.isConnected) return;   // l'agent a quitté le formulaire entre-temps
  UI.autocomplete(el, {
    minChars: 1,
    fetchSuggestions: suggestFrom(rows.map(r => r[column]), extra)
  });
}

function rememberChoice(key, value) {
  try { if (value) localStorage.setItem('slcm-last-' + key, value); } catch (e) {}
}

function lastChoice(key, fallback) {
  try { return localStorage.getItem('slcm-last-' + key) || fallback; }
  catch (e) { return fallback; }
}

/* ═══════════════ DÉTECTION DE DOUBLONS ═══════════════

   Sans aucune intelligence artificielle, délibérément : rapprocher deux
   numéros ou deux noms se décide par des règles. C'est gratuit, instantané,
   ça ne peut pas se tromper de façon imprévisible, et un modèle n'aurait
   d'intérêt que là où une règle échoue vraiment — ce n'est pas le cas ici.

   Rien n'est bloquant : on signale, l'agent tranche. Deux personnes peuvent
   légitimement partager un numéro — un couple, une secrétaire — et deux
   homonymes existent. */

/* Nom comparable : sans accents, sans civilité, sans ponctuation.
   « M. Dicka », « Dicka » et « M DICKA » se rejoignent. */
/* Civilités retirées avant comparaison : « M. Dicka », « Dicka » et
   « M DICKA » désignent la même personne. */
const CIVILITES = /\b(m|mr|mme|mlle|dr|pr|monsieur|madame|mademoiselle)\b\.?/g;

function normalizeName(name) {
  return String(name || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')  // accents
    .toLowerCase()
    .replace(CIVILITES, ' ')
    .replace(/[^a-z0-9]+/g, ' ')                       // ponctuation, &, tirets
    .trim();
}

/**
 * Les fiches existantes qui ressemblent à celle qu'on s'apprête à créer.
 * @param {object} candidate  { id?, name, phone }
 * @param {array}  clients    le portefeuille
 */
function findDuplicates(candidate, clients) {
  const name = normalizeName(candidate.name);
  const phone = normalizePhone(candidate.phone);
  if (!name && !phone) return [];

  return clients.filter(c => {
    if (candidate.id && c.id === candidate.id) return false;   // pas soi-même
    /* Un numéro identique est le signal le plus fort : deux chaînes saisies
       « 650 840 714 » et « +237650840714 » désignent le même abonné. */
    if (phone && normalizePhone(c.phone) === phone) return true;
    return name && normalizeName(c.name) === name;
  }).map(c => ({
    client: c,
    raison: (phone && normalizePhone(c.phone) === phone) ? 'même numéro' : 'même nom'
  }));
}

/* Raccourcis de saisie contextuelle. Le formulaire s'ouvre déjà rattaché à
   la fiche d'où l'on vient, et l'annulation comme l'enregistrement y ramènent. */
function addActivityFor(kind, id, back) {
  const draft = kind === 'client' ? { client_id: id } : { property_id: id };
  if (kind === 'property') draft.type = 'visit';
  showActivityForm(null, draft, back || (kind === 'client' ? 'clients' : 'properties'));
}

function addPaymentFor(kind, id) {
  showPaymentForm(null, kind === 'client' ? { client_id: id } : { property_id: id },
                  kind === 'client' ? 'clients' : 'properties');
}

/* ═══════════════ ISSUE ET SUITE D'UNE ACTIVITÉ ═══════════════

   Une visite qui échoue, une négociation qui attend un retour : c'était
   écrit en prose dans les notes, donc invisible pour le CRM. Depuis le
   31/08/2026 (voir sql/05_activity_outcome.sql), l'activité porte son
   issue et sa suite.

   Aucune tâche n'est créée automatiquement : la suite vit sur l'activité
   où elle a été écrite. La dupliquer dans `tasks` obligerait à
   synchroniser deux endroits, et l'un des deux finirait par mentir. */

const OUTCOME_FR = {
  done:    'Abouti',
  pending: 'En attente d’un retour',
  failed:  'N’a pas abouti',
  no_show: 'Ne s’est pas tenu'
};

function outcomeLabel(o) {
  return OUTCOME_FR[o] || '';
}

/** Vrai si l'activité attend encore quelque chose de l'agent. */
function hasOpenFollowUp(a) {
  return !!(a && a.next_step && !a.next_done_at);
}

/** Les suites ouvertes, la plus urgente d'abord. Une suite sans date passe
    après celles qui en ont une — comme pour les tâches. */
function openFollowUps(activities) {
  return (activities || [])
    .filter(hasOpenFollowUp)
    .sort((a, b) => (a.next_date || '9999').localeCompare(b.next_date || '9999'));
}

/* ═══════════════ LA DATE DU JOUR, À DOUALA ═══════════════

   `new Date().toISOString().slice(0, 10)` donne la date UTC. Douala vit à
   UTC+1 : entre minuit et une heure du matin, ce calcul rend HIER. Une
   visite notée à 00h30 serait datée de la veille, et sa relance « pour
   demain » tomberait le jour même. Le code nouveau passe par ces deux
   fonctions ; l'existant n'est pas refondu sans nécessité. */
const FUSEAU_AGENCE = 'Africa/Douala';

/** La date du jour à Douala, AAAA-MM-JJ. `now` se passe en test : la
    fonction reçoit l'instant, elle ne le lit que s'il manque. */
function dateLocale(now) {
  const d = now instanceof Date ? now : new Date();
  try {
    /* formatToParts plutôt que format : le motif d'une locale (« en-CA »
       rend AAAA-MM-JJ) a déjà changé d'une version de navigateur à
       l'autre, les morceaux nommés, jamais. */
    const p = {};
    new Intl.DateTimeFormat('en-US', { timeZone: FUSEAU_AGENCE,
      year: 'numeric', month: '2-digit', day: '2-digit' })
      .formatToParts(d).forEach(x => { p[x.type] = x.value; });
    if (p.year && p.month && p.day) return p.year + '-' + p.month + '-' + p.day;
  } catch (e) { /* navigateur sans base de fuseaux : repli ci-dessous */ }
  /* Douala ne connaît pas l'heure d'été : UTC+1 fixe est exact toute l'année. */
  return new Date(d.getTime() + 3600000).toISOString().slice(0, 10);
}

/** AAAA-MM-JJ décalé de n jours. Calcul à midi UTC : à minuit, un
    changement d'heure suffirait à sauter ou doubler une journée. */
function ajouterJours(ymd, n) {
  const t = Date.parse(String(ymd || '').slice(0, 10) + 'T12:00:00Z');
  if (!Number.isFinite(t)) return null;
  return new Date(t + n * 86400000).toISOString().slice(0, 10);
}

/* ═══════════════ UNE VISITE APPELLE UNE SUITE ═══════════════

   Le 09/11/2026, un gros client a été perdu : rencontré en visite, jamais
   relancé. Le formulaire acceptait une visite sans rien prévoir après, et
   rien ne l'a rappelé. Pour une visite ou un rendez-vous, l'absence de
   suite est désormais un CHOIX — la case « Aucune suite nécessaire » —
   jamais un oubli.

   Appel et e-mail restent libres : beaucoup se suffisent à eux-mêmes, et
   une règle qu'il faut contourner à chaque saisie finit cochée par réflexe,
   ce qui la rend muette là où elle compte.

   WhatsApp s'y ajoute le 10/11/2026, à la demande d'Armand : un prospect
   écrit sur une annonce du site, et l'échange finit souvent par « je vous
   reviens ». Sans suite, ce « je vous reviens » n'est rappelé par personne.

   Ces noms et ce texte par défaut sont repris tels quels par la fonction
   Edge `daily-digest` (lot 5) : changer l'un, c'est changer l'autre. */
const TYPES_SUITE_REQUISE = ['visit', 'meeting', 'whatsapp'];
const SUITE_VISITE_DEFAUT = 'Relancer pour avoir son retour';
/* Deux jours plutôt qu'un : laisser le temps de réfléchir à celui qui a dit
   « je vous reviens », sans le laisser refroidir. */
const SUITE_WHATSAPP_DEFAUT = 'Relancer sur WhatsApp';
const DELAI_RELANCE_WHATSAPP = 2;

/** Vrai si ce type d'activité ne peut pas s'enregistrer sans suite décidée. */
function suiteRequise(type) {
  return TYPES_SUITE_REQUISE.includes(type);
}

/** La suite proposée d'office à une NOUVELLE activité. Une visite : le
    lendemain, on demande son retour. Un WhatsApp : on relance deux jours
    plus tard. Le rendez-vous n'en a pas — sa suite dépend de ce qui s'y
    est dit. Tout reste éditable. */
function suiteParDefaut(type, today) {
  if (type === 'visit') return { next_step: SUITE_VISITE_DEFAUT, next_date: ajouterJours(today, 1) || '' };
  if (type === 'whatsapp') {
    return { next_step: SUITE_WHATSAPP_DEFAUT, next_date: ajouterJours(today, DELAI_RELANCE_WHATSAPP) || '' };
  }
  return { next_step: '', next_date: '' };
}

/** Vrai si ce texte est une suite proposée d'office, que l'agent n'a donc
    pas choisie : on peut la remplacer sans écraser son travail. */
function estSuiteParDefaut(texte) {
  return texte === SUITE_VISITE_DEFAUT || texte === SUITE_WHATSAPP_DEFAUT;
}

/** null si l'activité peut s'enregistrer, sinon la phrase à montrer.
    La date est exigée aussi : une suite sans date ne passe jamais « en
    retard », elle reste en bas de la liste — c'est un oubli différé. */
function verifierSuite(a, aucuneSuite) {
  if (!a || !suiteRequise(a.type) || aucuneSuite) return null;
  const quoi = { visit: 'Une visite', meeting: 'Un rendez-vous', whatsapp: 'Une conversation WhatsApp' }[a.type];
  if (!String(a.next_step || '').trim()) {
    return quoi + ' appelle une suite : notez ce qu’il reste à faire et pour quand, '
      + 'ou cochez « Aucune suite nécessaire ».';
  }
  if (!a.next_date) {
    return 'Indiquez pour quand est la suite : sans date, elle ne passera jamais en retard.';
  }
  return null;
}

/* Les champs de la suite, communs au formulaire d'activité et à la saisie
   rapide. Un seul gabarit : deux copies divergeraient, et la règle de la
   suite obligatoire ne vaudrait plus que dans l'un des deux écrans. */
const HINT_SUITE_REQUISE = '— obligatoire pour une visite, un rendez-vous ou un WhatsApp';
const HINT_SUITE_LIBRE = '— laisser vide s’il n’y a rien';

function champsSuite(prefix, type, nextStep, nextDate) {
  const requise = suiteRequise(type);
  return `
        <div class="form-group">
          <label for="${prefix}-next-step">À faire ensuite <span class="item-meta" id="${prefix}-next-hint">${requise ? HINT_SUITE_REQUISE : HINT_SUITE_LIBRE}</span></label>
          <input type="text" id="${prefix}-next-step" value="${escAttr(nextStep || '')}"
                 placeholder="Proposer Bonapriso à la place" autocomplete="off">
        </div>
        <div class="form-group">
          <label for="${prefix}-next-date">Pour quand:</label>
          <input type="date" id="${prefix}-next-date" value="${escAttr(nextDate || '')}">
        </div>
        <div class="form-group" id="${prefix}-no-suite-row" style="${requise ? '' : 'display:none'}">
          <label class="check-line"><input type="checkbox" id="${prefix}-no-suite"> Aucune suite nécessaire</label>
        </div>`;
}

/* Le type décide de ce que la suite exige : on le suit en direct, pour que
   la case et la consigne correspondent toujours au type choisi.
   `onTypeChange(f)` branche f sur le changement de type — un <select> dans
   le formulaire d'activité, des boutons radio dans la saisie rapide. */
function cablerSuite(prefix, getType, editing, onTypeChange) {
  const el = (s) => document.getElementById(prefix + '-' + s);
  const stepEl = el('next-step');
  const dateEl = el('next-date');
  const aucuneEl = el('no-suite');
  /* Cocher « Aucune suite » grise les champs : un texte proposé d'office
     qui resterait affiché laisserait croire qu'une relance est prévue. */
  const majAucune = () => {
    stepEl.disabled = dateEl.disabled = !!aucuneEl.checked;
  };
  const majSuite = () => {
    const requise = suiteRequise(getType());
    el('no-suite-row').style.display = requise ? '' : 'none';
    el('next-hint').textContent = requise ? HINT_SUITE_REQUISE : HINT_SUITE_LIBRE;
    if (!requise && aucuneEl.checked) { aucuneEl.checked = false; majAucune(); }
    /* On ne réécrit que la suite proposée d'office, jamais un texte tapé. */
    if (!editing && (!stepEl.value || estSuiteParDefaut(stepEl.value))) {
      const d = suiteParDefaut(getType(), dateLocale());
      stepEl.value = d.next_step;
      dateEl.value = d.next_date;
    }
  };
  aucuneEl.addEventListener('change', majAucune);
  onTypeChange(majSuite);
}

/** Marque une suite comme faite. Rien ne se supprime : on horodate. */
async function closeFollowUp(id, back) {
  try {
    const { error } = await supabaseClient.from('activities')
      .update({ next_done_at: new Date().toISOString() }).eq('id', id);
    if (error) throw error;
    UI.toast('Suite marquée comme faite.', 'success');
    if (back === 'dashboard') showDashboard();
    else if (back === 'aujourdhui') showAujourdhui();
    else showActivities();
  } catch (error) {
    UI.handleError(error);
  }
}

/* ═══════════════ SAISIE RAPIDE ═══════════════

   Le 09/11/2026, le client perdu avait été rencontré en visite, mais sa fiche
   n'a jamais été créée : il fallait remplir le formulaire client, puis aller
   dans Activités et remplir un second formulaire. Debout devant un immeuble,
   après une visite, ça ne se fait pas.

   Cet écran fait les deux d'un coup : nom, téléphone, ce qui s'est passé, la
   suite. Un enregistrement crée le client s'il est nouveau, et l'activité.
   Le but est de tenir en moins de dix secondes sur un téléphone : tout ce
   qui n'est pas indispensable est replié sous « Plus de détails ».

   Lien direct : index.html#saisie-rapide (le rappel Telegram du soir y
   renvoie). */

/* Les types proposés, dans l'ordre du terrain : on visite plus qu'on écrit. */
const QUICK_TYPES = ['visit', 'call', 'whatsapp', 'meeting', 'email'];

/* État de l'écran entre deux rendus. `clientId` : la fiche existante choisie,
   ou celle que l'enregistrement vient de créer — pour qu'un second essai
   après un échec réseau ne crée pas un doublon. */
const quickView = { clients: null, clientId: null, creerQuandMeme: false, saving: false, typeTouche: false };

/** Le statut d'un NOUVEAU client, lu dans le pipeline : quelqu'un qu'on vient
    de faire visiter est à l'étape « visite », pas « nouvelle demande ».
    Pour un client existant, on ne touche pas au statut : la saisie rapide
    ne doit jamais faire reculer un dossier en négociation. */
function statutNouveauClient(type) {
  return type === 'visit' ? 'visite' : 'nouvelle demande';
}

/**
 * Prépare l'enregistrement d'une saisie rapide, SANS RIEN ÉCRIRE.
 * Rend l'un des trois :
 *   { erreur }   — ce qu'il faut corriger avant d'enregistrer
 *   { doublons } — une fiche ressemble à ce contact : l'agent doit trancher
 *   { nouveauClient | null, client_id | null, activite } — prêt à écrire
 * `today` est passé : la fonction ne lit pas l'horloge.
 */
function preparerSaisieRapide(s, clients, today) {
  const name = String(s.name || '').trim();
  const phone = String(s.phone || '').trim();
  if (!s.client_id && !name) {
    return { erreur: 'Il faut au moins un nom : sans lui, la fiche serait introuvable.' };
  }
  const nextStep = String(s.next_step || '').trim();
  const activite = {
    type: s.type,
    property_id: s.property_id || null,
    /* notes est obligatoire en base : une visite notée sans détail reste
       une visite, et c'est l'essentiel à garder. */
    notes: String(s.notes || '').trim() || 'Saisie rapide, sans détail',
    date: today,
    outcome: s.outcome || null,
    next_step: s.aucuneSuite ? null : (nextStep || null),
    next_date: s.aucuneSuite || !nextStep ? null : (s.next_date || null)
  };
  const manque = verifierSuite(activite, !!s.aucuneSuite);
  if (manque) return { erreur: manque };

  if (!s.client_id && !s.creerQuandMeme) {
    const doublons = findDuplicates({ name, phone }, clients || []);
    if (doublons.length) return { doublons };
  }
  return {
    nouveauClient: s.client_id ? null : {
      name, phone: phone || null,
      status: statutNouveauClient(s.type),
      source: s.source || null
    },
    client_id: s.client_id || null,
    activite
  };
}

/** Les fiches qui portent ce numéro, pour le signaler pendant la frappe.
    Seul le numéro compte ici : le nom n'est pas encore fini d'être tapé. */
function memeNumero(phone, clients) {
  const p = normalizePhone(phone);
  if (p.length < 9) return [];
  return (clients || []).filter(c => normalizePhone(c.phone) === p);
}

function showSaisieRapide(draft = null) {
  const v = draft || {};
  setActiveNav(document.getElementById('quick-btn'));
  quickView.clientId = null;
  quickView.creerQuandMeme = false;
  quickView.typeTouche = false;
  const type = v.type || lastChoice('quick-type', 'visit');
  const suite = suiteParDefaut(type, dateLocale());
  mainContent.innerHTML = `
    <h2>Saisie rapide</h2>
    <p class="item-meta">Un contact, ce qui s'est passé, la suite. Le client est créé s'il est nouveau.</p>
    <form id="quick-form" class="quick-form" autocomplete="off">
      <div class="form-group">
        <label for="quick-name">Nom</label>
        <input type="text" id="quick-name" value="${escAttr(v.name || '')}" autocapitalize="words" enterkeyhint="next">
      </div>
      <div class="form-group">
        <label for="quick-phone">Téléphone</label>
        <input type="tel" id="quick-phone" value="${escAttr(v.phone || '')}" inputmode="tel" enterkeyhint="next">
      </div>
      <div id="quick-match"></div>
      <div class="form-group">
        <span class="quick-label">Type</span>
        <div class="quick-types" role="radiogroup" aria-label="Type d'interaction">
          ${QUICK_TYPES.map(t => `<label class="quick-type"><input type="radio" name="quick-type" value="${escAttr(t)}" ${t === type ? 'checked' : ''}><span>${escHtml(getActivityLabel(t))}</span></label>`).join('')}
        </div>
      </div>
      <div class="form-group">
        <label for="quick-notes">Ce qui s'est passé <span class="item-meta">— le micro du clavier permet de dicter</span></label>
        <textarea id="quick-notes" rows="4" placeholder="A aimé le salon, trouve le loyer élevé, veut en parler à sa femme.">${escHtml(v.notes || '')}</textarea>
        <button type="button" class="ghost-btn" id="quick-understand">Remplir depuis ma note</button>
        <div id="quick-proposal"></div>
      </div>
      <div class="form-group">
        <label for="quick-outcome">Issue</label>
        <select id="quick-outcome">
          <option value="">Non renseignée</option>
          ${Object.keys(OUTCOME_FR).map(o => `<option value="${escAttr(o)}">${escHtml(OUTCOME_FR[o])}</option>`).join('')}
        </select>
      </div>
      ${champsSuite('quick', type, suite.next_step, suite.next_date)}
      <details class="quick-more">
        <summary>Plus de détails</summary>
        <div class="form-group">
          <label for="quick-property">Bien concerné</label>
          <select id="quick-property"><option value="">Aucun</option></select>
        </div>
        <div class="form-group">
          <label for="quick-source">Source <span class="item-meta">— pour un nouveau client</span></label>
          <select id="quick-source">
            <option value="">Non précisée</option>
            ${['facebook', 'Koutchoumi', 'selogercm', 'Recommendations', 'autres'].map(src =>
              `<option value="${escAttr(src)}" ${lastChoice('quick-source', '') === src ? 'selected' : ''}>${escHtml(src === 'autres' ? 'Autres' : src)}</option>`).join('')}
          </select>
        </div>
      </details>
      <button type="submit" class="btn btn-primary quick-save" id="quick-save">Enregistrer</button>
    </form>
  `;

  populateSelect('quick-property', 'properties', 'title', v.property_id);
  cablerSuite('quick', quickType, false, (f) => {
    document.querySelectorAll('input[name="quick-type"]').forEach(r => r.addEventListener('change', f));
  });
  /* Un type choisi à la main n'est plus remplacé par la lecture de la note. */
  document.querySelectorAll('input[name="quick-type"]').forEach(r =>
    r.addEventListener('click', () => { quickView.typeTouche = true; }));

  /* Le portefeuille est chargé en arrière-plan : la saisie commence tout de
     suite, la détection de doublon suit quand il arrive. */
  getAll('clients').then(rows => { quickView.clients = rows; majQuickMatch(); });
  document.getElementById('quick-phone').addEventListener('input', majQuickMatch);
  document.getElementById('quick-understand').addEventListener('click', comprendreNote);
  document.getElementById('quick-form').addEventListener('submit', (e) => {
    e.preventDefault();
    saveSaisieRapide();
  });
}

function quickType() {
  const r = document.querySelector('input[name="quick-type"]:checked');
  return (r && r.value) || 'visit';
}

/* Le bandeau sous le téléphone : la fiche retenue, ou celles qui portent le
   même numéro. On le signale PENDANT la frappe — au moment d'enregistrer,
   l'agent a déjà la tête ailleurs. */
function majQuickMatch() {
  const box = document.getElementById('quick-match');
  if (!box) return;
  if (quickView.clientId) {
    const c = (quickView.clients || []).find(x => x.id === quickView.clientId);
    box.innerHTML = `<div class="quick-match is-linked">Rattaché à la fiche <strong>${escHtml(c ? c.name : '#' + quickView.clientId)}</strong>
      <button type="button" class="ghost-btn" onclick="choisirFicheRapide(null)">Changer</button></div>`;
    return;
  }
  const memes = memeNumero(document.getElementById('quick-phone').value, quickView.clients);
  box.innerHTML = memes.length ? afficherDoublonsRapide(memes.map(c => ({ client: c, raison: 'même numéro' }))) : '';
}

function afficherDoublonsRapide(doublons) {
  return `<div class="quick-match">
    <div>Déjà au CRM :</div>
    ${doublons.slice(0, 3).map(d => `<div class="quick-match-row"><span><strong>${escHtml(d.client.name || 'Sans nom')}</strong> <span class="item-meta">(${escHtml(d.raison)})</span></span>
      <button type="button" class="btn btn-primary" onclick="choisirFicheRapide(${Number(d.client.id)})">Utiliser cette fiche</button></div>`).join('')}
    <button type="button" class="ghost-btn" onclick="creerFicheRapide()">Non, c'est une autre personne</button>
  </div>`;
}

function choisirFicheRapide(id) {
  quickView.clientId = id ? Number(id) : null;
  quickView.creerQuandMeme = false;
  majQuickMatch();
}

function creerFicheRapide() {
  quickView.creerQuandMeme = true;
  const box = document.getElementById('quick-match');
  if (box) box.innerHTML = '<div class="quick-match">Une nouvelle fiche sera créée.</div>';
}

function lireSaisieRapide() {
  const val = (id) => { const e = document.getElementById(id); return e ? e.value : ''; };
  return {
    name: val('quick-name'), phone: val('quick-phone'), type: quickType(),
    notes: val('quick-notes'), outcome: val('quick-outcome'),
    next_step: val('quick-next-step'), next_date: val('quick-next-date'),
    aucuneSuite: suiteRequise(quickType()) && !!document.getElementById('quick-no-suite').checked,
    property_id: val('quick-property') || null, source: val('quick-source'),
    client_id: quickView.clientId, creerQuandMeme: quickView.creerQuandMeme
  };
}

async function saveSaisieRapide() {
  /* Un double appui sur « Enregistrer » ne doit pas créer deux clients. */
  if (quickView.saving) return;
  quickView.saving = true;
  const bouton = document.getElementById('quick-save');
  if (bouton) bouton.disabled = true;
  try {
    const s = lireSaisieRapide();
    const clients = quickView.clients || await getAll('clients');
    const plan = preparerSaisieRapide(s, clients, dateLocale());
    if (plan.erreur) { UI.toast(plan.erreur, 'error'); return; }
    if (plan.doublons) {
      document.getElementById('quick-match').innerHTML = afficherDoublonsRapide(plan.doublons);
      UI.toast('Ce contact ressemble à une fiche existante : choisissez ci-dessous.', 'error');
      return;
    }

    let clientId = plan.client_id;
    if (plan.nouveauClient) {
      const { data, error } = await supabaseClient.from('clients').insert([plan.nouveauClient]).select();
      if (error) throw error;
      clientId = data[0].id;
      /* Retenue tout de suite : si l'activité échoue, le second essai
         rattache à cette fiche au lieu d'en créer une autre. */
      quickView.clientId = clientId;
      if (quickView.clients) quickView.clients.unshift(data[0]);
      majQuickMatch();
    }

    const { error } = await supabaseClient.from('activities')
      .insert([Object.assign({}, plan.activite, { client_id: clientId })]);
    if (error) {
      if (plan.nouveauClient) {
        UI.toast('La fiche client est créée, mais pas l’activité. Réessayez : elle sera rattachée à la même fiche.', 'error', 8000);
        return;
      }
      throw error;
    }

    rememberChoice('quick-type', s.type);
    if (plan.nouveauClient) rememberChoice('quick-source', s.source);
    const qui = plan.nouveauClient ? plan.nouveauClient.name
      : ((clients.find(c => c.id === clientId) || {}).name || 'le client');
    UI.toast(getActivityLabel(s.type) + ' notée pour ' + qui
      + (plan.activite.next_date ? ', suite le ' + formatDate(plan.activite.next_date) : '') + '.', 'success', 5000);
    /* On reste sur l'écran, vidé : après une visite, il y en a souvent une
       autre. */
    showSaisieRapide({ type: s.type });
  } catch (error) {
    console.error('[saisie rapide]', error);
    UI.handleError(error);
  } finally {
    quickView.saving = false;
    const b = document.getElementById('quick-save');
    if (b) b.disabled = false;
  }
}

/* ── Remplir depuis la note dictée (fonction Edge understand-note) ──

   L'IA PROPOSE, l'agent valide : la proposition ne remplit que les champs
   encore vides, jamais ce que l'agent a déjà tapé, et rien n'est écrit en
   base avant qu'il appuie sur « Enregistrer ». */

/** Les champs à remplir avec la proposition : seulement ceux que l'agent a
    laissés vides, et seulement avec des valeurs reconnues. */
function appliquerProposition(saisie, p) {
  const out = {};
  if (!p) return out;
  const vide = (k) => !String(saisie[k] || '').trim();
  if (p.name && vide('name')) out.name = p.name;
  if (p.phone && vide('phone')) out.phone = p.phone;
  if (p.type && QUICK_TYPES.includes(p.type) && !saisie.typeTouche && p.type !== saisie.type) out.type = p.type;
  if (p.outcome && OUTCOME_FR[p.outcome] && vide('outcome')) out.outcome = p.outcome;
  /* La suite proposée d'office n'est pas un choix de l'agent : la note
     peut la remplacer. Un texte qu'il a tapé, non. */
  const suiteLibre = vide('next_step') || estSuiteParDefaut(saisie.next_step);
  if (p.next_step && suiteLibre) out.next_step = p.next_step;
  if (p.next_date && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(p.next_date) && (suiteLibre || vide('next_date'))) {
    out.next_date = p.next_date;
  }
  return out;
}

async function comprendreNote() {
  const note = (document.getElementById('quick-notes').value || '').trim();
  if (!note) { UI.toast('Dictez ou écrivez d’abord ce qui s’est passé.', 'error'); return; }
  const bouton = document.getElementById('quick-understand');
  bouton.disabled = true;
  bouton.textContent = 'Lecture de la note…';
  try {
    const r = await callFunction('understand-note', { note, today: dateLocale() });
    const s = lireSaisieRapide();
    s.typeTouche = !!quickView.typeTouche;
    const champs = appliquerProposition(s, r && r.proposition);
    const set = (id, v) => { const e = document.getElementById(id); if (e && v != null) e.value = v; };
    set('quick-name', champs.name);
    set('quick-phone', champs.phone);
    set('quick-outcome', champs.outcome);
    if (champs.type) {
      const radio = document.querySelector('input[name="quick-type"][value="' + champs.type + '"]');
      if (radio) { radio.checked = true; radio.dispatchEvent(new Event('change')); }
    }
    set('quick-next-step', champs.next_step);
    set('quick-next-date', champs.next_date);
    majQuickMatch();
    const n = Object.keys(champs).length;
    const manquant = (r && r.proposition && r.proposition.manquant) || [];
    document.getElementById('quick-proposal').innerHTML = `<p class="item-meta">${n
      ? n + ' champ' + (n > 1 ? 's' : '') + ' rempli' + (n > 1 ? 's' : '') + ' depuis la note : vérifiez avant d’enregistrer.'
      : 'La note n’apporte rien de plus que ce qui est déjà saisi.'}${manquant.length
      ? ' La note ne dit pas : ' + escHtml(manquant.join(', ')) + '.' : ''}</p>`;
  } catch (error) {
    UI.toast('Lecture de la note impossible : ' + error.message, 'error', 8000);
  } finally {
    bouton.disabled = false;
    bouton.textContent = 'Remplir depuis ma note';
  }
}

/* ═══════════════ AUJOURD'HUI : L'OUVERTURE DE LA JOURNÉE ═══════════════

   Jusqu'au 10/11/2026, tout ce que le CRM savait de « ce qui attend » se
   calculait à l'ouverture d'un écran, et il fallait savoir lequel ouvrir.
   Le client perdu le 09/11 n'apparaissait nulle part : sa visite n'avait
   pas de suite, donc pas de « à faire », donc rien.

   Cet écran s'ouvre de lui-même à la première ouverture du CRM de la
   journée. Il dit, dans l'ordre :
     1. ce qui s'est passé la dernière journée travaillée ;
     2. ce qui est en retard, et ce qui est pour aujourd'hui ;
     3. les clients SANS SUITE — le filet de sécurité ;
     4. les visites dont l'issue n'est pas notée ;
     5. les clients refroidis.

   Aucune règle ne devine : tout vient de ce qui a été écrit.

   La fonction Edge `daily-digest` (lot 5) réimplante volontairement un
   sous-ensemble de ces règles pour le message Telegram du matin, avec les
   MÊMES constantes : SANS_SUITE_DELAI_JOURS, FENETRE_BRIEFING_JOURS,
   TYPES_SUITE_REQUISE, JOURNAL_AUTO_NOTE. Changer l'un, c'est changer
   l'autre. */

/* Un jour : la visite d'hier sans suite remonte ce matin, pas celle de
   ce matin, à qui on laisse la journée. */
const SANS_SUITE_DELAI_JOURS = 1;
/* Trente jours : au-delà, le client sort de « sans suite » et de « visites
   sans issue » pour n'apparaître que dans « refroidis ». Sans cette borne,
   les visites notées avant que l'issue existe (31/08/2026) rempliraient
   l'écran, et un écran plein cesse d'être lu. */
const FENETRE_BRIEFING_JOURS = 30;
/* La règle d'origine de l'écran Automatisation, inchangée. */
const REFROIDI_JOURS = 7;

/** Vrai pour une ligne écrite par le CRM lui-même, pas par l'agent : le
    journal des contacts (lot 3) et le changement de colonne du pipeline.
    Elles comptent comme activité (un client relancé n'est pas refroidi),
    mais ne sont pas des interactions dont on attend une suite. */
function estLigneAutomatique(a) {
  const n = String((a && a.notes) || '');
  return n.indexOf(JOURNAL_AUTO_NOTE) === 0 || n.indexOf('Progression pipeline') === 0;
}

/** Clients sans activité depuis plus de REFROIDI_JOURS, hors signés, le
    plus ancien d'abord. Un client sans aucune activité n'y figure pas :
    c'est la règle d'origine, et la saisie rapide crée toujours l'activité
    avec la fiche. Partagée par l'écran Automatisation et « Aujourd'hui ». */
function clientsRefroidis(clients, activities, today) {
  const derniere = new Map();
  (activities || []).forEach(a => {
    if (a.client_id == null || !a.date) return;
    const k = String(a.client_id);
    if (!derniere.has(k) || a.date > derniere.get(k)) derniere.set(k, a.date);
  });
  return (clients || [])
    .filter(c => c.status !== 'signé' && derniere.has(String(c.id)))
    .map(c => ({ client: c, jours: -daysUntil(derniere.get(String(c.id)), today) }))
    .filter(x => x.jours > REFROIDI_JOURS)
    .sort((a, b) => b.jours - a.jours);
}

/**
 * Le point du jour. Fonction PURE : elle reçoit la date, elle ne la lit pas.
 * @returns {{ derniere: {date, activites}, aujourdhui, enRetard, sansSuite,
 *             visitesSansIssue, refroidis }}
 */
function briefingDuJour(activities, clients, tasks, today) {
  const acts = activities || [];
  const age = (date) => -daysUntil(date, today);

  /* 1. La dernière journée qui porte au moins une activité, avant
        aujourd'hui. Un lundi, c'est souvent le samedi. */
  const date = acts.reduce((m, a) => (a.date && a.date < today && a.date > m ? a.date : m), '') || null;
  const derniere = { date, activites: date ? acts.filter(a => a.date === date) : [] };

  /* 2. Suites ouvertes et tâches, datées. Une suite sans date ne peut être
        ni en retard ni du jour : elle reste dans les écrans habituels. */
  const items = openFollowUps(acts).filter(a => a.next_date).map(a => ({
    kind: 'suite', id: a.id, quoi: a.next_step, quand: a.next_date, client_id: a.client_id, type: a.type
  })).concat((tasks || []).filter(t => t.status !== 'completed' && t.due_date).map(t => ({
    kind: 'task', id: t.id, quoi: t.title, quand: t.due_date, client_id: null
  })));
  const parDate = (x, y) => x.quand.localeCompare(y.quand);
  const aujourdhui = items.filter(x => x.quand === today);
  const enRetard = items.filter(x => x.quand < today).sort(parDate);

  /* 3. Sans suite : la dernière interaction RÉELLE du client appelait une
        suite (visite, rendez-vous, WhatsApp), aucune n'a été écrite, et
        rien n'est ouvert pour lui ailleurs. Une issue tranchée (abouti,
        échoué, ne s'est pas tenu) vaut décision : on ne la remonte pas.
        « En attente d'un retour » sans suite, si : c'est le « je vous
        reviens » que personne ne relance. */
  const derniereReelle = new Map();
  acts.forEach(a => {
    if (a.client_id == null || !a.date || estLigneAutomatique(a)) return;
    const k = String(a.client_id);
    const b = derniereReelle.get(k);
    if (!b || a.date > b.date || (a.date === b.date && String(a.created_at || '') > String(b.created_at || ''))) {
      derniereReelle.set(k, a);
    }
  });
  const suivis = new Set(openFollowUps(acts).map(a => String(a.client_id)));
  const sansSuite = (clients || [])
    .filter(c => c.status !== 'signé' && !suivis.has(String(c.id)))
    .map(c => ({ client: c, activite: derniereReelle.get(String(c.id)) }))
    .filter(({ activite: a }) => a && suiteRequise(a.type) && !a.next_step
      && (!a.outcome || a.outcome === 'pending')
      && age(a.date) >= SANS_SUITE_DELAI_JOURS && age(a.date) <= FENETRE_BRIEFING_JOURS)
    .sort((x, y) => y.activite.date.localeCompare(x.activite.date));

  /* 4. Visites jusqu'à aujourd'hui inclus dont l'issue n'est pas notée. */
  const visitesSansIssue = acts
    .filter(a => a.type === 'visit' && !a.outcome && a.date && a.date <= today
      && age(a.date) <= FENETRE_BRIEFING_JOURS && !estLigneAutomatique(a))
    .sort((x, y) => y.date.localeCompare(x.date));

  /* 5. Refroidis — sans répéter un client déjà dans « sans suite » :
        une seule ligne par personne, sinon on lit deux fois la même chose. */
  const dejaVus = new Set(sansSuite.map(x => String(x.client.id)));
  const refroidis = clientsRefroidis(clients, acts, today).filter(x => !dejaVus.has(String(x.client.id)));

  return { derniere, aujourdhui, enRetard, sansSuite, visitesSansIssue, refroidis };
}

/** L'écran s'ouvre de lui-même une fois par jour : à la première ouverture
    du CRM de la journée (heure de Douala). */
function briefingAOuvrir(dernierVu, today) {
  return dernierVu !== today;
}

const JOURS_FR = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];

/** « samedi 7 novembre » — un lundi, « samedi » dit plus que « 07/11 ». */
function jourEnLettres(ymd) {
  const t = Date.parse(String(ymd || '').slice(0, 10) + 'T12:00:00Z');
  if (!Number.isFinite(t)) return '';
  const d = new Date(t);
  return JOURS_FR[d.getUTCDay()] + ' ' + d.getUTCDate() + ' ' + MOIS_FR[d.getUTCMonth()];
}

async function showAujourdhui() {
  setActiveNav(document.getElementById('today-btn'));
  const today = dateLocale();
  UI.showLoading();
  const [activities, clients, tasks] = await Promise.all([
    getAll('activities'), getAll('clients'), getAll('tasks')
  ]);
  const b = briefingDuJour(activities, clients, tasks, today);
  const parId = new Map(clients.map(c => [String(c.id), c]));
  const nom = (id) => { const c = parId.get(String(id)); return c ? c.name : ''; };

  /* Les actions directes d'une ligne client : relancer (journalisé, lot 3),
     noter une activité. Rien qui écrive sans que l'agent l'ait décidé. */
  const actionsClient = (c, relance) => c ? `
      ${c.phone ? `<a href="${escAttr(getWhatsApp(c.phone, c, relance ? 'followup' : 'general'))}" target="_blank" rel="noopener" class="whatsapp-btn" title="WhatsApp"
         data-journal-client="${Number(c.id)}" data-journal-type="whatsapp" data-journal-contexte="depuis Aujourd’hui">${ICON_WHATSAPP}</a>` : ''}
      <button onclick="addActivityFor('client', ${Number(c.id)}, 'aujourdhui')" class="edit-btn" title="Noter une activité">${ICON_ACTIVITY}</button>` : '';

  const ligneAFaire = (x) => {
    const c = x.client_id != null ? parId.get(String(x.client_id)) : null;
    return `<div class="list-item">
      <div><strong>${escHtml(x.quoi)}</strong>${c ? ' — ' + escHtml(c.name) : ''}
        <div class="item-meta">${x.kind === 'task' ? 'Tâche' : 'Suite · ' + escHtml(getActivityLabel(x.type))} · ${escHtml(jourEnLettres(x.quand))}</div></div>
      <div>
        <button onclick="${x.kind === 'task' ? 'terminerTache' : 'closeFollowUp'}(${Number(x.id)}, 'aujourdhui')" class="ghost-btn">Fait</button>
        ${actionsClient(c, true)}
      </div>
    </div>`;
  };

  const section = (titre, n, explication, corps, vide) => `
    <section class="today-section${n ? ' has-items' : ''}">
      <h3>${titre} <span class="today-count">${n}</span></h3>
      ${explication ? `<p class="item-meta">${explication}</p>` : ''}
      <div class="list">${n ? corps : `<p class="item-meta">${vide}</p>`}</div>
    </section>`;

  mainContent.innerHTML = `
    <h2>Aujourd’hui <span class="item-meta">— ${escHtml(jourEnLettres(today))}</span></h2>
    <button onclick="showSaisieRapide()" class="btn btn-primary quick-cta">+ Saisie rapide</button>

    ${section('En retard', b.enRetard.length, '', b.enRetard.map(ligneAFaire).join(''), 'Rien en retard.')}
    ${section('Pour aujourd’hui', b.aujourdhui.length, '', b.aujourdhui.map(ligneAFaire).join(''), 'Rien de prévu aujourd’hui.')}

    ${section('Sans suite', b.sansSuite.length,
      'Vus en visite, en rendez-vous ou sur WhatsApp, et rien n’est prévu. C’est ici qu’un client se perd.',
      b.sansSuite.map(({ client: c, activite: a }) => `<div class="list-item">
        <div><strong>${escHtml(c.name)}</strong> — ${escHtml(getActivityLabel(a.type))} du ${escHtml(jourEnLettres(a.date))}
          <div class="item-meta">${escHtml(a.notes)}</div></div>
        <div>
          <button onclick="editActivity(${Number(a.id)}, 'aujourdhui')" class="ghost-btn">Prévoir la suite</button>
          ${actionsClient(c, true)}
        </div>
      </div>`).join(''), 'Tous les clients vus ont une suite.')}

    ${section('Visites sans issue', b.visitesSansIssue.length,
      'Sans issue notée, le CRM ne sait pas si la visite a plu.',
      b.visitesSansIssue.map(a => `<div class="list-item">
        <div><strong>${escHtml(nom(a.client_id) || 'Sans client')}</strong> — visite du ${escHtml(jourEnLettres(a.date))}
          <div class="item-meta">${escHtml(a.notes)}</div></div>
        <div><button onclick="editActivity(${Number(a.id)}, 'aujourdhui')" class="ghost-btn">Noter l’issue</button></div>
      </div>`).join(''), 'Toutes les visites ont leur issue.')}

    ${section('Dernière journée', b.derniere.activites.length,
      b.derniere.date ? 'Le ' + escHtml(jourEnLettres(b.derniere.date)) + '.' : '',
      b.derniere.activites.map(a => `<div class="list-item">
        <div><strong>${escHtml(getActivityLabel(a.type))}</strong>${a.client_id != null ? ' — ' + escHtml(nom(a.client_id)) : ''}
          ${a.outcome ? `<span class="src-badge ${a.outcome === 'failed' || a.outcome === 'no_show' ? 'src-crm' : 'src-site'}">${escHtml(outcomeLabel(a.outcome))}</span>` : ''}
          <div class="item-meta">${escHtml(a.notes)}</div></div>
      </div>`).join(''), 'Aucune activité enregistrée avant aujourd’hui.')}

    ${section('Clients refroidis', b.refroidis.length,
      'Sans aucune activité depuis plus de ' + REFROIDI_JOURS + ' jours.',
      b.refroidis.map(({ client: c, jours }) => `<div class="list-item">
        <div><strong>${escHtml(c.name)}</strong> <span class="item-meta">— ${Number(jours)} jours</span></div>
        <div>${actionsClient(c, true)}</div>
      </div>`).join(''), 'Personne ne refroidit.')}
  `;
  /* Noté APRÈS l'affichage : si la base ne répond pas, l'écran doit se
     rouvrir au prochain chargement plutôt que de compter comme vu. */
  try { localStorage.setItem('slcm-aujourdhui-vu', today); } catch (e) { /* stockage bloqué */ }
}

/** Marque une tâche comme terminée. Rien ne se supprime. */
async function terminerTache(id, back) {
  try {
    const { error } = await supabaseClient.from('tasks').update({ status: 'completed' }).eq('id', id);
    if (error) throw error;
    UI.toast('Tâche terminée.', 'success');
    if (back === 'aujourdhui') showAujourdhui(); else showTasks();
  } catch (error) {
    UI.handleError(error);
  }
}

/* ═══════════════ BILAN DE LA SEMAINE ═══════════════

   Le samedi, Armand veut compiler la semaine : combien d'interactions, quoi
   de neuf dans le portefeuille, ce qui a abouti, ce qui traîne, et ce qu'il
   faut reprendre lundi. Le même bilan part sur Telegram le samedi à 18h00
   (fonction `daily-digest`, kind « semaine », qui en recopie un
   sous-ensemble avec les mêmes règles — tests/test-digest.js compare).

   La semaine va du lundi au samedi : le dimanche n'est pas travaillé, et
   un bilan publié le samedi soir ne peut pas l'inclure. */

/** Une date AAAA-MM-JJ à Douala, depuis un horodatage de la base. Les
    colonnes `timestamp without time zone` (clients.created_at) sont en UTC
    mais sans le dire : lues telles quelles, un navigateur les prendrait
    pour de l'heure locale. On ajoute le Z qui manque. */
function dateDeHorodatage(ts) {
  if (!ts) return null;
  let s = String(ts).replace(' ', 'T');
  if (/T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(s)) s += 'Z';
  const d = new Date(s);
  return Number.isFinite(d.getTime()) ? dateLocale(d) : null;
}

/**
 * Le bilan d'une semaine. Fonction PURE : elle reçoit le lundi et la date
 * du jour (pour dire ce qui est « en retard » à ce jour).
 */
function bilanSemaine(activities, clients, payments, lundi, today) {
  const acts = activities || [];
  const samedi = ajouterJours(lundi, 5);
  /* Pour la semaine en cours, on arrête le compte à aujourd'hui. */
  const ref = today && today < samedi ? today : samedi;
  const dans = (d) => !!d && d >= lundi && d <= samedi;

  const reelles = acts.filter(a => dans(a.date) && !estLigneAutomatique(a));
  const parType = {};
  reelles.forEach(a => { parType[a.type] = (parType[a.type] || 0) + 1; });
  /* Les contacts lancés depuis le CRM (lot 3) sont comptés À PART : une
     conversation notée après un clic serait sinon comptée deux fois. */
  const contactsCrm = acts.filter(a => dans(a.date) && String(a.notes || '').indexOf(JOURNAL_AUTO_NOTE) === 0).length;

  const nouveauxClients = (clients || []).filter(c => dans(dateDeHorodatage(c.created_at)));

  const vis = reelles.filter(a => a.type === 'visit');
  const visites = {
    total: vis.length,
    abouties: vis.filter(a => a.outcome === 'done').length,
    enAttente: vis.filter(a => a.outcome === 'pending').length,
    echouees: vis.filter(a => a.outcome === 'failed' || a.outcome === 'no_show').length,
    sansIssue: vis.filter(a => !a.outcome).length
  };

  /* Les suites qui tombaient cette semaine : faites, ou encore ouvertes. */
  const dues = acts.filter(a => a.next_step && dans(a.next_date));
  const suites = {
    dues: dues.length,
    fermees: dues.filter(a => a.next_done_at).length,
    ouvertes: dues.filter(hasOpenFollowUp).length,
    enRetard: dues.filter(a => hasOpenFollowUp(a) && a.next_date < ref).length
  };

  /* Une signature n'a pas de date propre en base : c'est le passage en
     colonne « signé » du pipeline, que le CRM note en activité. */
  const signatures = acts.filter(a => dans(a.date) && /^Progression pipeline:\s*signé/.test(String(a.notes || '')))
    .map(a => a.client_id);

  const payes = (payments || []).filter(p => p.status === 'paid' && dans(p.payment_date));
  const encaissements = { nombre: payes.length, total: payes.reduce((s, p) => s + (Number(p.amount) || 0), 0) };

  const refroidis = clientsRefroidis(clients, acts.filter(a => a.date && a.date <= ref), ref);

  /* À reprendre lundi : ce que l'écran « Aujourd'hui » dira lundi matin. */
  const lundiSuivant = ajouterJours(lundi, 7);
  const b = briefingDuJour(acts, clients, [], lundiSuivant);
  const aReprendre = { suites: b.enRetard.concat(b.aujourdhui), sansSuite: b.sansSuite };

  return { lundi, samedi, interactions: reelles.length, parType, contactsCrm, nouveauxClients,
           visites, suites, signatures, encaissements, refroidis, aReprendre };
}

async function showBilanSemaine(lundi) {
  setActiveNav(document.getElementById('bilan-btn'));
  const cette = debutSemaine(dateLocale());
  const debut = lundi && lundi <= cette ? lundi : cette;
  UI.showLoading();
  const [activities, clients, payments] = await Promise.all([
    getAll('activities'), getAll('clients'), getAll('payments')
  ]);
  const b = bilanSemaine(activities, clients, payments, debut, dateLocale());
  const nom = (id) => { const c = clients.find(x => String(x.id) === String(id)); return c ? c.name : 'client inconnu'; };
  const carte = (titre, valeur, detail) => `<div class="card"><h3>${titre}</h3><p class="metric">${valeur}</p>${detail ? `<small>${detail}</small>` : ''}</div>`;
  const types = ['visit', 'call', 'whatsapp', 'meeting', 'email'].filter(t => b.parType[t]);

  mainContent.innerHTML = `
    <h2>Bilan de la semaine <span class="item-meta">— du ${escHtml(jourEnLettres(b.lundi))} au ${escHtml(jourEnLettres(b.samedi))}</span></h2>
    <div class="bilan-nav">
      <button onclick="showBilanSemaine('${escAttr(ajouterJours(b.lundi, -7))}')" class="btn btn-outline">← Semaine précédente</button>
      ${b.lundi < cette ? `<button onclick="showBilanSemaine('${escAttr(ajouterJours(b.lundi, 7))}')" class="btn btn-outline">Semaine suivante →</button>` : ''}
    </div>

    <div class="dashboard">
      ${carte('Interactions', b.interactions, types.length
        ? types.map(t => b.parType[t] + ' ' + escHtml(t === 'whatsapp' ? 'WhatsApp' : getActivityLabel(t).toLowerCase())
            + (b.parType[t] > 1 && (t === 'visit' || t === 'call' || t === 'email') ? 's' : '')).join(' · ')
          + (b.contactsCrm ? ' · et ' + b.contactsCrm + ' contact' + (b.contactsCrm > 1 ? 's' : '') + ' lancé' + (b.contactsCrm > 1 ? 's' : '') + ' depuis le CRM' : '')
        : 'Aucune interaction notée')}
      ${carte('Nouveaux clients', b.nouveauxClients.length, b.nouveauxClients.slice(0, 4).map(c => escHtml(c.name)).join(', ')
        + (b.nouveauxClients.length > 4 ? '…' : ''))}
      ${carte('Visites', b.visites.total, b.visites.total
        ? b.visites.abouties + (b.visites.abouties > 1 ? ' abouties' : ' aboutie') + ' · ' + b.visites.enAttente + ' en attente · '
          + b.visites.echouees + (b.visites.echouees > 1 ? ' échouées ou non tenues' : ' échouée ou non tenue') + ' · ' + b.visites.sansIssue + ' sans issue'
        : '')}
      ${carte('Suites prévues', b.suites.dues, b.suites.dues
        ? b.suites.fermees + (b.suites.fermees > 1 ? ' faites' : ' faite') + ' · ' + b.suites.ouvertes + (b.suites.ouvertes > 1 ? ' encore ouvertes' : ' encore ouverte')
          + (b.suites.enRetard ? ', dont ' + b.suites.enRetard + ' en retard' : '')
        : 'Aucune suite ne tombait cette semaine')}
      ${carte('Signatures', b.signatures.length, b.signatures.map(id => escHtml(nom(id))).join(', '))}
      ${carte('Encaissements', b.encaissements.nombre, b.encaissements.nombre ? formatMoney(b.encaissements.total) + ' FCFA' : '')}
    </div>

    <section class="today-section${b.aReprendre.suites.length + b.aReprendre.sansSuite.length ? ' has-items' : ''}">
      <h3>À reprendre lundi <span class="today-count">${b.aReprendre.suites.length + b.aReprendre.sansSuite.length}</span></h3>
      <div class="list">
        ${b.aReprendre.suites.map(x => `<div class="list-item"><div><strong>${escHtml(x.quoi)}</strong>${x.client_id != null ? ' — ' + escHtml(nom(x.client_id)) : ''}
          <div class="item-meta">${escHtml(jourEnLettres(x.quand))}</div></div></div>`).join('')}
        ${b.aReprendre.sansSuite.map(({ client: c, activite: a }) => `<div class="list-item"><div><strong>${escHtml(c.name)}</strong> — sans suite
          <div class="item-meta">${escHtml(getActivityLabel(a.type))} du ${escHtml(jourEnLettres(a.date))}</div></div></div>`).join('')}
        ${b.aReprendre.suites.length + b.aReprendre.sansSuite.length ? '' : '<p class="item-meta">Rien en suspens : la semaine prochaine part de zéro.</p>'}
      </div>
    </section>

    <section class="today-section${b.refroidis.length ? ' has-items' : ''}">
      <h3>Clients refroidis <span class="today-count">${b.refroidis.length}</span></h3>
      <div class="list">${b.refroidis.length
        ? b.refroidis.slice(0, 10).map(({ client: c, jours }) => `<div class="list-item"><div><strong>${escHtml(c.name)}</strong> <span class="item-meta">— ${Number(jours)} jours sans activité</span></div></div>`).join('')
        : '<p class="item-meta">Personne ne refroidit.</p>'}</div>
    </section>
  `;
}

/* ═══════════════ LES RECHERCHES D'UN CLIENT ═══════════════

   Un client peut chercher plusieurs choses à la fois — un studio pour lui,
   un deux-chambres pour sa mère. Jusqu'au 31/08/2026 la fiche client ne
   portait qu'une recherche, et le seul contournement était de créer deux
   fiches au même nom. Voir sql/03_demands.sql. */

/** Libellé lisible d'une recherche : celui saisi, sinon déduit des critères. */
function demandLabel(d) {
  if (d.label) return d.label;
  const bits = [];
  if (d.rent_sale) bits.push(d.rent_sale === 'rent' ? 'location' : 'achat');
  if (d.wanted_types && d.wanted_types.length) {
    bits.push(d.wanted_types.map(t => TYPE_FR[t] || t).join(' / '));
  }
  if (d.wanted_districts && d.wanted_districts.length) bits.push(d.wanted_districts.join(', '));
  if (d.min_bedrooms) bits.push(d.min_bedrooms + '+ ch.');
  if (d.budget_min && d.budget) bits.push(formatMoney(d.budget_min) + ' – ' + formatMoney(d.budget) + ' FCFA');
  else if (d.budget) bits.push('≤ ' + formatMoney(d.budget) + ' FCFA');
  else if (d.budget_min) bits.push('≥ ' + formatMoney(d.budget_min) + ' FCFA');
  if (d.wants_furnished) bits.push('meublé');
  return bits.join(' · ') || 'critères à préciser';
}

/* Rappel en lecture seule, dans la fiche client : ce qu'il cherche est sur
   un autre écran, et sans ce bloc on ouvre une fiche sans savoir pourquoi ce
   client est là. Ne modifie rien — le bouton renvoie vers l'écran dédié. */
async function fillDemandsSummary(clientId) {
  const box = document.getElementById('client-demands-summary');
  if (!box) return;
  const siennes = (await getAll('demands'))
    .filter(d => String(d.client_id) === String(clientId));
  if (!box.isConnected) return;

  box.innerHTML = `
    <label>Ses recherches</label>
    ${siennes.length
      ? `<div class="list">${siennes.map(d => `
          <div class="list-item">
            <div>${escHtml(demandLabel(d))} ${d.active ? '' : '<span class="src-badge src-crm">EN PAUSE</span>'}</div>
            <div class="item-meta">${escHtml(d.notes || '')}</div>
          </div>`).join('')}</div>`
      : "<p class=\"item-meta\">Aucune recherche enregistrée — ce client n'apparaîtra dans aucun rapprochement.</p>"}
    <button type="button" onclick="showClientDemands(${Number(clientId)})" class="ghost-btn" style="margin-top:var(--space-2)">
      ${siennes.length ? 'Gérer ses recherches' : 'Ajouter une recherche'}
    </button>`;
}

async function showClientDemands(clientId) {
  UI.showLoading();
  const [client, demands] = await Promise.all([
    getById('clients', clientId),
    getAll('demands')
  ]);
  if (!client) { UI.toast('Client introuvable.', 'error'); return showClients(); }
  const siennes = demands.filter(d => String(d.client_id) === String(clientId));

  mainContent.innerHTML = `
    <h2>Recherches de ${escHtml(client.name)}</h2>
    <div class="toolbar">
      <button onclick="showDemandForm(null, { client_id: ${Number(clientId)} })" class="btn btn-primary">Ajouter une recherche</button>
      <button onclick="showClients()" class="btn btn-outline">Retour aux clients</button>
    </div>
    ${siennes.length ? `<div class="list">${siennes.map(d => `
      <div class="list-item">
        <div><strong>${escHtml(demandLabel(d))}</strong>
          ${d.active ? '' : '<span class="src-badge src-crm">EN PAUSE</span>'}</div>
        <div class="item-meta">${escHtml(d.notes || '')}</div>
        <div class="item-meta">créée le ${formatDate(d.created_at)}</div>
        <div>
          <button onclick="editDemand(${Number(d.id)})" class="edit-btn" title="Modifier">${ICON_EDIT}</button>
          <button onclick="toggleDemand(${Number(d.id)}, ${d.active ? 'false' : 'true'})" class="ghost-btn">${d.active ? 'Mettre en pause' : 'Réactiver'}</button>
        </div>
      </div>`).join('')}</div>`
      : `<div class="empty-state">
           <p><strong>Aucune recherche enregistrée.</strong></p>
           <p>Sans recherche, ce client n'apparaît jamais dans les rapprochements.
           Une recherche porte un budget, des quartiers, un type de bien — et un
           même client peut en avoir plusieurs.</p>
         </div>`}
  `;
}

function showDemandForm(demand = null, draft = null, back = null) {
  const v = demand || draft || {};
  const editing = !!demand;
  const clientId = v.client_id;
  /* Arrivé depuis la création d'un client, « Passer » doit rendre la main à
     la liste : un vendeur ou un apporteur n'a pas de recherche, et on ne le
     coince pas sur un écran vide. */
  const annuler = back === 'clients' ? 'showClients()' : 'showClientDemands(' + Number(clientId) + ')';

  mainContent.innerHTML = `
    <h2>${editing ? 'Modifier' : 'Ajouter'} une recherche</h2>
    <form id="demand-form">
      <div class="form-group">
        <label>Intitulé <span class="item-meta">— facultatif, par exemple « pour sa mère »</span></label>
        <input type="text" id="demand-label" value="${escAttr(v.label || '')}"
               placeholder="À défaut, l'intitulé est déduit des critères">
      </div>
      <fieldset class="demand-block">
        <legend>Critères <span class="item-meta">— alimentent les rapprochements</span></legend>
        <div class="form-group">
          <label>Transaction:</label>
          <select id="demand-rentsale" required>
            <option value="">À préciser</option>
            <option value="rent" ${v.rent_sale === 'rent' ? 'selected' : ''}>Location</option>
            <option value="sale" ${v.rent_sale === 'sale' ? 'selected' : ''}>Achat</option>
          </select>
          <p class="item-meta">Sans transaction, aucun rapprochement n'est possible.</p>
        </div>
        <div class="form-group">
          <label>Types recherchés <span class="item-meta">(Ctrl / Cmd pour plusieurs)</span></label>
          <select id="demand-types" multiple size="5">
            ${Object.keys(TYPE_FR).map(t => `<option value="${escAttr(t)}" ${(v.wanted_types || []).indexOf(t) !== -1 ? 'selected' : ''}>${TYPE_FR[t]}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label>Quartiers visés:</label>
          <select id="demand-districts" multiple size="5">
            ${DEMAND_DISTRICTS.map(d => `<option value="${escAttr(d)}" ${(v.wanted_districts || []).indexOf(d) !== -1 ? 'selected' : ''}>${d}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label>Autres quartiers <span class="item-meta">— hors Douala, séparés par des virgules</span></label>
          <input type="text" id="demand-districts-free"
                 value="${escAttr(freeDistricts(v.wanted_districts).join(', '))}"
                 placeholder="Yaoundé, Kribi, Bafoussam…" autocomplete="off">
        </div>
        <div class="form-group">
          <label>Budget maximum (FCFA):</label>
          <input type="number" id="demand-budget" value="${escAttr(v.budget || '')}" placeholder="Loyer mensuel ou prix de vente">
        </div>
        <div class="form-group">
          <label>Budget minimum (FCFA) <span class="item-meta">— facultatif</span></label>
          <input type="number" id="demand-budget-min" value="${escAttr(v.budget_min || '')}" placeholder="Écarte les biens trop en dessous des attentes">
        </div>
        <div class="form-group">
          <label>Chambres minimum:</label>
          <input type="number" id="demand-bedrooms" min="0" value="${escAttr(v.min_bedrooms || '')}">
        </div>
        <div class="form-group">
          <label><input type="checkbox" id="demand-furnished" ${v.wants_furnished ? 'checked' : ''}> Meublé exigé</label>
        </div>
      </fieldset>
      <div class="form-group">
        <label>Le besoin en clair <span class="item-meta">— ce que le client a dit, avec ses mots</span></label>
        <textarea id="demand-notes" placeholder="« Cherche à emménager avant décembre, budget serré mais peut monter pour du meublé. »">${escHtml(v.notes || '')}</textarea>
      </div>
      <div class="form-group">
        <label><input type="checkbox" id="demand-active" ${v.active === false ? '' : 'checked'}> Active dans les rapprochements</label>
      </div>
      <button type="submit" class="btn btn-primary">${editing ? 'Enregistrer' : 'Ajouter'}</button>
      <button type="button" onclick="${annuler}" class="btn btn-outline">${back === 'clients' ? 'Passer, sans recherche' : 'Annuler'}</button>
    </form>
  `;

  document.getElementById('demand-form').addEventListener('submit', (e) => {
    e.preventDefault();
    saveDemand(editing ? demand.id : null, clientId);
  });
}

async function saveDemand(id, clientId) {
  const demand = {
    client_id: clientId,
    label: document.getElementById('demand-label').value || null,
    /* Critères — null quand non renseigné, jamais 0 ni '' : un 0 serait lu
       comme « budget nul » et bloquerait tout rapprochement. */
    rent_sale: document.getElementById('demand-rentsale').value || null,
    wanted_types: multiVals('demand-types'),
    wanted_districts: mergeDistricts('demand-districts', 'demand-districts-free'),
    budget: numOrNull('demand-budget'),
    budget_min: numOrNull('demand-budget-min'),
    min_bedrooms: numOrNull('demand-bedrooms'),
    wants_furnished: document.getElementById('demand-furnished').checked ? true : null,
    notes: document.getElementById('demand-notes').value || null,
    active: document.getElementById('demand-active').checked
  };

  try {
    const { data, error } = id
      ? await supabaseClient.from('demands').update(demand).eq('id', id).select()
      : await supabaseClient.from('demands').insert([demand]).select();
    if (error) throw error;

    showClientDemands(clientId);
    if (data && data[0]) alertMatchesForDemand(data[0]);
  } catch (error) {
    console.error('Erreur lors de l\'enregistrement de la recherche:', error);
    UI.handleError(error);
  }
}

async function editDemand(id) {
  const demand = await getById('demands', id);
  if (!demand) { UI.toast('Recherche introuvable.', 'error'); return; }
  showDemandForm(demand);
}

/** Met une recherche en pause, ou la réveille. Rien ne se supprime. */
async function toggleDemand(id, active) {
  const demand = await getById('demands', id);
  if (!demand) return;
  try {
    const { error } = await supabaseClient.from('demands').update({ active }).eq('id', id);
    if (error) throw error;
    UI.toast(active ? 'Recherche réactivée.' : 'Recherche mise en pause.', 'success');
    showClientDemands(demand.client_id);
  } catch (error) {
    UI.handleError(error);
  }
}

/* ═══════════════ BOÎTE DE RÉCEPTION ═══════════════

   Un confrère envoie un bien par WhatsApp, en prose. Le retaper prend cinq
   minutes ; le coller en prend cinq secondes. C'est le seul endroit du CRM
   où un modèle fait quelque chose qu'une règle ne sait pas faire : l'entrée
   est du texte libre écrit par quelqu'un d'autre.

   La fonction understand-inbox N'ÉCRIT RIEN. Elle propose une fiche, le
   formulaire s'ouvre pré-rempli, l'agent corrige et valide. Voir
   supabase/functions/README.md. */

/** Appelle une Edge Function du projet CRM.
 *
 * Passe par supabase-js plutôt que par un fetch à la main : le client sait
 * poser les DEUX en-têtes que la passerelle exige — `Authorization` avec le
 * jeton de session, et `apikey`. Un fetch maison qui n'envoie que le premier
 * se fait rejeter par la passerelle AVANT d'atteindre la fonction, avec un
 * 401 impossible à distinguer d'un refus applicatif. C'est ce qui s'est
 * passé le 03/09/2026.
 */
async function callFunction(name, payload) {
  const { data, error } = await supabaseClient.functions.invoke(name, { body: payload });

  if (error) {
    /* « Edge Function returned a non-2xx status code » ne dit rien. Le motif
       exact est dans le corps de la réponse — « session_invalide »,
       « message_too_long », « extraction_impossible ». On va le chercher, et
       à défaut on rend au moins le code HTTP, qui oriente déjà. */
    const ctx = error.context;
    const statut = ctx && typeof ctx.status === 'number' ? ctx.status : null;
    let motif = '';

    try {
      if (ctx && typeof ctx.json === 'function') {
        const corps = await ctx.clone().json();
        if (corps) motif = [corps.error, corps.detail].filter(Boolean).join(' — ');
      }
    } catch (_e) {
      /* Corps déjà lu, ou pas du JSON : on tente le texte brut. */
      try {
        if (ctx && typeof ctx.text === 'function') motif = (await ctx.clone().text()).slice(0, 200);
      } catch (_e2) { /* tant pis */ }
    }

    /* La console garde tout, l'écran garde l'essentiel. */
    console.error('[callFunction]', name, 'HTTP', statut, error);
    if (!motif) motif = error.message || 'appel impossible';
    throw new Error(statut ? motif + ' (HTTP ' + statut + ')' : motif);
  }
  return data;
}

function showInbox() {
  mainContent.innerHTML = `
    <h2>Ajouter un bien depuis un message</h2>
    <form id="inbox-form">
      <div class="form-group">
        <label>Le message reçu <span class="item-meta">— tel quel, sans le retoucher</span></label>
        <textarea id="inbox-message" rows="8" required
          placeholder="Bonjour, j'ai un appartement 3 chambres meublé à Bonapriso, 350k le mois. Libre immédiatement. Contact 699 12 45 78."></textarea>
      </div>
      <p class="item-meta">Seul ce message est envoyé pour analyse. Ton portefeuille ne sort pas du CRM.</p>
      <button type="submit" class="btn btn-primary" id="inbox-go">Analyser</button>
      <button type="button" onclick="showProperties()" class="btn btn-outline">Annuler</button>
    </form>
    <div id="inbox-result"></div>
  `;

  document.getElementById('inbox-form').addEventListener('submit', (e) => {
    e.preventDefault();
    analyzeInbox();
  });
}

async function analyzeInbox() {
  const champ = document.getElementById('inbox-message');
  const bouton = document.getElementById('inbox-go');
  const sortie = document.getElementById('inbox-result');
  const message = champ.value.trim();
  if (!message) return;

  bouton.disabled = true;
  bouton.textContent = 'Analyse…';
  sortie.innerHTML = '';

  try {
    const { bien, explication } = await callFunction('understand-inbox', { message });

    if (!bien) {
      /* Le modèle a jugé que le message ne décrit pas un bien. C'est une
         réponse valide, pas une panne : on la montre sans dramatiser. */
      sortie.innerHTML = `<div class="empty-state">
        <p><strong>Aucun bien reconnu dans ce message.</strong></p>
        <p>${escHtml(explication || '')}</p>
      </div>`;
      return;
    }

    /* Le contact n'a pas de colonne dans `properties` : plutôt que de le
       perdre, on le range dans la description, nommé. */
    const description = [bien.description, bien.contact ? 'Contact : ' + bien.contact : '']
      .filter(Boolean).join('\n\n');

    showPropertyForm(null, {
      title: bien.title, type: bien.type, price: bien.price,
      address: bien.address, district: bien.district,
      rent_sale: bien.rent_sale, bedrooms: bien.bedrooms,
      surface_m2: bien.surface_m2, price_m2: bien.price_m2,
      furnished: bien.furnished, description,
      /* Équipements repérés dans le message lui-même, par règle. */
      ...detecterEquipements(message),
      /* Le contact sert à retrouver ou créer le confrère (sql/12). Il reste
         aussi dans la description : si l'agent choisit « en direct », il
         n'est pas perdu pour autant. */
      _contact: bien.contact || null,
      _manquant: bien.manquant || []
    }, 'inbox');
  } catch (e) {
    sortie.innerHTML = `<div class="alert alert-warning">
      <strong>L'analyse n'a pas abouti.</strong>
      <p>${escHtml(e.message)}</p>
      <p class="item-meta">Le bien peut toujours être saisi à la main.</p>
    </div>`;
  } finally {
    bouton.disabled = false;
    bouton.textContent = 'Analyser';
  }
}

/* ═══════════════ ÉQUIPEMENTS (sql/15) ═══════════════

   Les sept cases du formulaire de publication du site, mêmes noms de
   colonnes : la publication les recopie telles quelles.

   Dans un message collé, on les repère par RÈGLE, sans modèle : un mot-clé
   suffit, et une règle ne se trompe pas de façon imprévisible. Une négation
   juste avant (« sans parking », « pas de piscine ») annule la détection.
   On ne coche que ce qui est dit : rien n'est jamais décoché. */
const EQUIPEMENTS = [
  { k: 'parking',           label: 'Parking',            re: /\b(parking|garage|stationnement|parc\s+auto)/i },
  { k: 'generator',         label: 'Groupe électrogène', re: /(groupe\s*)?[ée]lectrog[èe]ne|\bg[ée]n[ée]rat(eu|ri)r|\bgroupe\s+(de\s+)?secours/i },
  { k: 'pool',              label: 'Piscine',            re: /\bpiscine/i },
  { k: 'climatisation',     label: 'Climatisation',      re: /\bclim(atis[ée]e?s?|atisation|atiseurs?|s)?(?![a-zà-ÿ])|\bsplits?\b|\bair\s+conditionn[ée]/i },   /* pas de \b après « é » : il ne marche qu'en ASCII */
  { k: 'forage',            label: 'Forage',             re: /\bforage|ch[aâ]teau\s+d['’]eau|\bpuits\b|b[âa]che\s+[àa]\s+eau/i },
  { k: 'gardien',           label: 'Gardien',            re: /\bgardien(nage)?\b|\bvigile|\bs[ée]curit[ée]\s+24/i },
  { k: 'videosurveillance', label: 'Vidéosurveillance',  re: /vid[ée]o[\s-]?surveillance|\bcam[ée]ras?\b/i }
];

function detecterEquipements(texte) {
  const t = String(texte || '');
  const trouves = {};
  EQUIPEMENTS.forEach(e => {
    const m = e.re.exec(t);
    if (!m) return;
    /* « sans parking », « pas de piscine », « non meublé, ni clim » */
    const avant = t.slice(Math.max(0, m.index - 14), m.index).toLowerCase();
    if (/\b(sans|pas\s+de|pas\s+d['’]|ni|non)\s*$/.test(avant)) return;
    trouves[e.k] = true;
  });
  return trouves;
}

/* Ce que le message ne disait pas. Affiché en tête du formulaire plutôt que
   laissé vide en silence : un champ absent doit se voir, sinon on croit à
   une information vérifiée. */
const MANQUANT_FR = {
  title: 'le titre', type: 'le type de bien', rent_sale: 'location ou vente',
  price: 'le prix', address: "l'adresse", district: 'le quartier',
  bedrooms: 'le nombre de chambres', furnished: 'meublé ou non',
  description: 'la description', contact: 'le contact',
  surface_m2: 'la surface', price_m2: 'le prix au m²'
};

function manquantBanner(manquant) {
  if (!manquant || !manquant.length) return '';
  const noms = manquant.map(m => MANQUANT_FR[m] || m);
  return `<div class="alert alert-match">
    <strong>Le message ne disait pas tout</strong>
    <p>À compléter : ${escHtml(noms.join(', '))}.</p>
    <p class="item-meta">Sans transaction renseignée, ce bien ne sera proposé à personne.</p>
  </div>`;
}

/* ═══════════════ UN BIEN DU CRM VU PAR LE RAPPROCHEMENT ═══════════════

   Le moteur ne connaît qu'une forme : celle des annonces du site. Une fiche
   du CRM en diffère sur deux points, et deux seulement — son identifiant est
   un entier, et son état se dit « available » là où le moteur attend
   « active ».

   Plutôt que d'apprendre au moteur à connaître deux formes, on traduit ici.
   match.js reste ignorant de l'existence du CRM, ce qui le garde testable
   sans base de données.

   L'identifiant est préfixé : « crm-12 » ne peut pas entrer en collision
   avec un uuid du site dans l'historique d'envoi. */

function asListing(p) {
  return {
    id: 'crm-' + p.id,
    slug: p.listing_slug || null,
    title: p.title,
    /* Le moteur écarte tout ce qui n'est pas « active ». Un bien vendu ou
       loué n'a effectivement plus à être proposé. */
    status: p.status === 'available' ? 'active' : p.status,
    rent_sale: p.rent_sale || null,
    type: p.type || null,
    district: p.district || null,
    /* Pas de colonne `city` sur une fiche CRM : l'adresse en tient lieu
       dans les messages de partage. */
    city: null,
    price: p.price,
    bedrooms: p.bedrooms,
    furnished: p.furnished,
    created_at: p.created_at,
    _crm: true
  };
}

/* Le stock rapprochable : les annonces du site ET les fiches internes qui
   ne viennent pas du site — celles-là sont déjà représentées par leur
   annonce, les compter deux fois les proposerait en double. */
function matchableStock(siteListings, crmProperties) {
  const internes = (crmProperties || [])
    .filter(p => !p.listing_id)
    .map(asListing);
  return (siteListings || []).concat(internes);
}

/* ═══════════════ ALERTES DE RAPPROCHEMENT ═══════════════

   Le rapprochement existait déjà, mais il fallait aller le chercher : ouvrir
   l'écran Rapprochements et regarder. Une correspondance qui apparaît pendant
   qu'on est ailleurs n'existait pour personne.

   Trois moments de déclenchement, tous immédiats et sans tâche de fond :
     · une demande est enregistrée  → quelles annonces y répondent
     · un bien entre au portefeuille → quels clients l'attendaient
     · une annonce paraît sur le site → signalée au tableau de bord

   Rien n'est envoyé automatiquement, conformément au principe du fichier
   match.js : on signale, l'agent décide. */

/* Charge de quoi évaluer un rapprochement. Dégrade en silence : une alerte
   manquée ne doit jamais empêcher un enregistrement d'aboutir. */
async function matchContext() {
  try {
    const [listings, shared, props] = await Promise.all([
      window.SLCM_SITE.fetchListings(),
      window.SLCM_MATCH.loadShared(),
      getAll('properties')
    ]);
    return { listings: matchableStock(listings, props), shared };
  } catch (e) {
    console.error('[match] contexte indisponible :', e && e.message);
    return { listings: [], shared: new Set() };
  }
}

/** Après l'enregistrement d'une demande : ce qui y répond, s'il y a lieu. */
async function alertMatchesForDemand(demand) {
  if (!demand || !window.SLCM_MATCH.isLive(demand)) return;
  const { listings, shared } = await matchContext();
  const hits = window.SLCM_MATCH.matchesForDemand(demand, listings, shared);
  if (!hits.length) return;
  UI.toast(
    hits.length + ' annonce' + (hits.length > 1 ? 's correspondent' : ' correspond')
      + ' à cette recherche : ' + demandLabel(demand) + '.',
    'success', 7000);
}

/** Après l'entrée d'un bien : les clients qui l'attendaient. */
async function alertClientsForListing(listing) {
  if (!listing) return;
  const [{ shared }, demands, clients] = await Promise.all([
    matchContext(), getAll('demands'), getAll('clients')
  ]);
  const hits = window.SLCM_MATCH.demandsForListing(listing, demands, shared);
  if (!hits.length) return;

  /* Deux recherches d'un même client ne comptent que pour une personne :
     c'est à elle qu'on écrira, pas à sa recherche. */
  const parClient = new Map(clients.map(c => [String(c.id), c]));
  const noms = [...new Set(hits.map(h => {
    const c = parClient.get(String(h.demand.client_id));
    return (c && c.name) || 'sans nom';
  }))];
  UI.toast(
    noms.length + ' client' + (noms.length > 1 ? 's attendaient' : ' attendait')
      + ' ce bien : ' + noms.slice(0, 3).join(', ') + (noms.length > 3 ? '…' : ''),
    'success', 8000);
}

/* ═══════════════ MATCHING ═══════════════ */

async function showMatching() {
  UI.showLoading();

  const [clients, demands, siteListings, sent, crmProps] = await Promise.all([
    getAll('clients'),
    getAll('demands'),
    window.SLCM_SITE.fetchListings(),
    window.SLCM_MATCH.loadShared(),
    getAll('properties')
  ]);
  /* Les annonces du site ET les fiches internes : un bien reçu d'un confrère
     n'est pas publié, il doit quand même trouver preneur. */
  const listings = matchableStock(siteListings, crmProps);

  /* Le moteur ne connaît que des demandes ; l'écran doit nommer des gens.
     La jointure se fait ici, une fois, plutôt qu'à chaque affichage. */
  const parClient = new Map(clients.map(c => [String(c.id), c]));
  const vivantes = demands.filter(window.SLCM_MATCH.isLive);
  const matches = window.SLCM_MATCH.computeMatches(demands, listings, sent);

  if (!vivantes.length) {
    mainContent.innerHTML = `
      <h2>Rapprochements</h2>
      <div class="empty-state">
        <p><strong>Aucune recherche enregistrée.</strong></p>
        <p>Le rapprochement compare ce que cherchent vos clients aux
        ${listings.length} annonces publiées sur selogercm.com. Pour qu'il
        fonctionne, ouvrez une fiche client, puis « Recherches », et renseignez
        au moins une transaction et un critère. Un même client peut porter
        plusieurs recherches.</p>
        <button onclick="showClients()" class="btn btn-primary">Ouvrir les clients</button>
      </div>`;
    return;
  }

  window._matchCache = { listings, matches, parClient };

  const nbClients = new Set(vivantes.map(d => String(d.client_id))).size;

  mainContent.innerHTML = `
    <h2>Rapprochements</h2>
    <p class="item-meta">${vivantes.length} recherche(s) active(s) chez ${nbClients} client(s) · ${listings.length} annonce(s) en ligne · ${matches.length} recherche(s) avec au moins une correspondance</p>
    ${matches.length ? matches.map((m, mi) => {
      const client = parClient.get(String(m.demand.client_id));
      return `
      <div class="match-card">
        <div class="match-head">
          <strong>${escHtml((client && client.name) || 'Client inconnu')}</strong>
          <span class="item-meta">${escHtml(demandLabel(m.demand))}</span>
          <span class="src-badge src-site">${m.total} bien(s)</span>
        </div>
        <div class="list">
          ${m.hits.map((h, hi) => `
            <div class="list-item">
              ${thumbHtml(coverOf(h.listing), h.listing.id || h.listing.slug || h.listing.title, h.listing.type)}
              <div><strong>${escHtml(h.listing.title || 'Sans titre')}</strong>
                <span class="src-badge src-site">${h.score}%</span></div>
              <div class="item-meta">${escHtml([h.listing.district, h.listing.city].filter(Boolean).join(', '))} — ${Number(h.listing.price) > 0 ? formatMoney(h.listing.price) + ' FCFA' : 'prix sur demande'}</div>
              <div class="item-meta">${escHtml(h.reasons.join(' · '))}</div>
              <div>
                ${h.listing._crm ? '<span class="src-badge src-crm">FICHE CRM</span>' : ''}
                ${h.listing.slug ? `<a href="https://selogercm.com/annonce/${encodeURIComponent(h.listing.slug)}" target="_blank" rel="noopener" class="ghost-btn">Voir</a>` : ''}
                <button onclick="sendMatch(${mi},${hi})" class="ghost-btn share-btn">Envoyer</button>
              </div>
            </div>`).join('')}
        </div>
      </div>`; }).join('')
      : `<div class="empty-state"><p><strong>Aucune correspondance actuellement.</strong></p>
         <p>Les critères de vos clients ne trouvent pas d'écho dans le stock en ligne,
         ou les biens correspondants leur ont déjà été envoyés.</p></div>`}
  `;
}

/* Envoi d'un match : WhatsApp s'ouvre, la trace est enregistrée, et le bien
   disparaît des propositions suivantes — pour TOUTES les recherches de ce
   client, puisque l'historique est indexé sur la personne. */
async function sendMatch(mi, hi) {
  const cache = window._matchCache;
  const m = cache && cache.matches[mi];
  if (!m) return;
  const h = m.hits[hi];
  if (!h) return;
  const client = cache.parClient.get(String(m.demand.client_id));
  if (!client) { UI.toast('Client introuvable.', 'error'); return; }
  if (!client.phone) { UI.toast('Ce client n\'a pas de numéro.', 'error'); return; }

  sendWhatsApp(client.phone, window.SLCM_MATCH.shareMessage(h.listing, client),
               { client_id: client.id, contexte: 'rapprochement : ' + (h.listing.title || 'sans titre') });
  await window.SLCM_MATCH.markShared(client.id, h.listing);
  UI.toast('Envoyé à ' + (client.name || 'ce client') + '.', 'success');
  showMatching();
}


/* Export CSV — la seule protection contre la perte de données du CRM. */
async function exportCSV(table) {
  const rows = await getAll(table);
  if (!rows.length) { UI.toast('Rien à exporter.', 'error'); return; }
  const cols = Object.keys(rows[0]);
  const cell = (v) => {
    if (v === null || v === undefined) return '';
    const s = String(v).replace(/"/g, '""');
    return /[";\n]/.test(s) ? '"' + s + '"' : s;
  };
  const csv = '\uFEFF' + [cols.join(';')].concat(rows.map(r => cols.map(c => cell(r[c])).join(';'))).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `slcm-${table}-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
  UI.toast(`${rows.length} ligne(s) exportée(s).`, 'success');
}

function escHtml(v) {
  return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
function escAttr(v) {
  return escHtml(v).replace(/"/g, '&quot;');
}

function showPropertyForm(property = null, draft = null, back = null) {
  /* Seul « Créer la fiche » d'une annonce captée garde le lien (sql/16). */
  if (back !== 'captures') captureEnCours = null;
  /* Même règle pour une annonce des sites (veille.js, sql/31). */
  if (back !== 'veille') veilleEnCours = null;
  const v = property || draft || {};
  const editing = !!property;
  /* En création, on reprend le dernier choix de l'agent ; en modification,
     jamais — ce serait écraser une donnée existante par une habitude. */
  const defType   = v.type   || (editing ? '' : lastChoice('property-type', 'house'));
  const defStatus = v.status || (editing ? '' : lastChoice('property-status', 'available'));

  mainContent.innerHTML = `
    <h2>${editing ? 'Modifier' : 'Ajouter'} un bien</h2>
    ${manquantBanner(v._manquant)}
    <form id="property-form">
      <div class="form-group">
        <label>Titre:</label>
        <input type="text" id="property-title" value="${escAttr(v.title || '')}" required>
      </div>
      <div class="form-group">
        <label>Adresse:</label>
        <input type="text" id="property-address" value="${escAttr(v.address || '')}" required
               placeholder="Quartier, ville" autocomplete="off">
      </div>
      <div class="form-group">
        <label>Type:</label>
        <select id="property-type">
          ${Object.keys(TYPE_FR).map(t => `<option value="${escAttr(t)}" ${defType === t ? 'selected' : ''}>${TYPE_FR[t]}</option>`).join('')}
        </select>
      </div>
      <div class="form-group">
        <label>Surface (m²):</label>
        <input type="number" id="property-surface" min="0" value="${escAttr(v.surface_m2 || '')}">
      </div>
      <div class="form-group">
        <label>Prix au m² (FCFA):</label>
        <input type="number" id="property-price-m2" min="0" value="${escAttr(v.price_m2 || '')}"
               placeholder="Pour un terrain vendu au m²">
      </div>
      <div class="form-group">
        <label>Prix total (FCFA):</label>
        <input type="number" id="property-price" value="${escAttr(v.price || '')}">
        <small class="item-meta" id="property-price-hint"></small>
      </div>
      <div class="form-group">
        <label><input type="checkbox" id="property-prix-demande" ${v.prix_sur_demande ? 'checked' : ''}>
          Prix sur demande <span class="item-meta">— ventes : le prix reste ici, il n'est pas publié sur le site</span></label>
      </div>
      <div class="form-group">
        <label>Statut:</label>
        <select id="property-status">
          <option value="available" ${defStatus === 'available' ? 'selected' : ''}>Disponible</option>
          <option value="sold" ${defStatus === 'sold' ? 'selected' : ''}>Vendu</option>
          <option value="rented" ${defStatus === 'rented' ? 'selected' : ''}>Loué</option>
        </select>
      </div>
      <fieldset class="demand-block">
        <legend>Origine du bien <span class="item-meta">— jamais imprimée sur un visuel</span></legend>
        <p class="item-meta">${v.code
          ? 'Code public : <strong>' + escHtml(v.code) + '</strong> — c&#39;est lui que cite le prospect.'
          : 'La référence publique (CF26-DLA-…) est attribuée à l&#39;enregistrement.'}</p>
        <div class="form-group">
          <label>Confrère:</label>
          <select id="property-confrere">
            <option value="">En direct (pas de confrère)</option>
            <option value="__new">+ Nouveau confrère…</option>
          </select>
        </div>
        <div id="confrere-new" style="display:none">
          <div class="form-group">
            <label>Nom du confrère:</label>
            <input type="text" id="confrere-new-name" autocomplete="off">
          </div>
          <div class="form-group">
            <label>Téléphone / WhatsApp:</label>
            <input type="tel" id="confrere-new-phone" autocomplete="off">
          </div>
        </div>
        <div class="form-group">
          <label>Sa référence:</label>
          <input type="text" id="property-confrere-ref" value="${escAttr(v.confrere_ref || '')}" placeholder="La référence du confrère pour ce bien">
        </div>
        <div class="form-group">
          <label>Commission convenue:</label>
          <input type="text" id="property-commission" value="${escAttr(v.commission || '')}" placeholder="50/50, 5 % acheteur…">
        </div>
      </fieldset>
      <fieldset class="demand-block">
        <legend>Pour le rapprochement <span class="item-meta">— sans transaction, ce bien n'est proposé à personne</span></legend>
        <div class="form-group">
          <label>Transaction:</label>
          <select id="property-rentsale">
            <option value="">À préciser</option>
            <option value="rent" ${v.rent_sale === 'rent' ? 'selected' : ''}>Location</option>
            <option value="sale" ${v.rent_sale === 'sale' ? 'selected' : ''}>Vente</option>
          </select>
        </div>
        <div class="form-group">
          <label>Quartier:</label>
          <input type="text" id="property-district" value="${escAttr(v.district || '')}"
                 placeholder="Bonapriso" autocomplete="off">
        </div>
        <div class="form-group">
          <label>Chambres:</label>
          <input type="number" id="property-bedrooms" min="0" value="${escAttr(v.bedrooms || '')}">
        </div>
        <div class="form-group">
          <label><input type="checkbox" id="property-furnished" ${v.furnished ? 'checked' : ''}> Meublé</label>
        </div>
        <div class="form-group">
          <label>Équipements${draft && EQUIPEMENTS.some(e => draft[e.k]) ? ' <span class="item-meta">— cochés d&#39;après le message, à vérifier</span>' : ''}</label>
          <div style="display:flex;flex-wrap:wrap;gap:6px 16px">
            ${EQUIPEMENTS.map(e => `<label style="font-weight:400"><input type="checkbox" class="property-equip" value="${e.k}" ${v[e.k] ? 'checked' : ''}> ${e.label}</label>`).join('')}
          </div>
        </div>
      </fieldset>
      <div class="form-group">
        <label>Description:</label>
        <textarea id="property-description">${escHtml(v.description || '')}</textarea>
      </div>
      <button type="submit" class="btn btn-primary">${editing ? 'Enregistrer' : 'Ajouter'}</button>
      <button type="button" onclick="${back === 'inbox' ? 'showInbox()' : back === 'captures' ? 'showCaptures()' : back === 'veille' ? 'showVeille()' : 'showProperties()'}" class="btn btn-outline">Annuler</button>
    </form>
  `;

  /* Adresses déjà saisies + les quartiers connus du rapprochement : écrire
     « Bonaprisso » une fois suffit à rendre un bien introuvable. */
  wireSuggestions('property-address', 'properties', 'address', DEMAND_DISTRICTS);
  /* Suggestions : la liste du site d'abord, pour qu'un bien saisi ici se
     publie sans retouche de quartier. */
  quartiersSite().then(liste => wireSuggestions('property-district', 'properties', 'district', liste));
  fillConfrereSelect(v);
  wirePriceFromM2();

  document.getElementById('property-form').addEventListener('submit', (e) => {
    e.preventDefault();
    saveProperty(editing ? property.id : null);
  });
}

/* Le total d'un terrain vendu au m², calculé tant que l'agent ne l'a pas
   saisi lui-même. Un total tapé à la main fait foi (il peut inclure un
   geste) : on ne l'écrase jamais, on signale seulement l'écart. */
function totalFromM2(surface, prixM2) {
  const s = Number(surface), p = Number(prixM2);
  return s > 0 && p > 0 ? Math.round(s * p) : null;
}

function wirePriceFromM2() {
  const s = document.getElementById('property-surface');
  const m = document.getElementById('property-price-m2');
  const t = document.getElementById('property-price');
  const hint = document.getElementById('property-price-hint');
  if (!s || !m || !t) return;
  let auto = !t.value;                       /* vide au départ → on calcule */
  t.addEventListener('input', () => { auto = !t.value; maj(); });
  function maj() {
    const calc = totalFromM2(s.value, m.value);
    if (auto && calc) t.value = calc;
    hint.textContent = calc && Number(t.value) !== calc
      ? `Surface × prix au m² = ${calc.toLocaleString('fr-FR')} FCFA`
      : '';
  }
  s.addEventListener('input', maj);
  m.addEventListener('input', maj);
  maj();
}

/* Remplit la liste des confrères, puis choisit le bon :
   - en modification, celui de la fiche ;
   - depuis un message (draft._contact), celui dont le NUMÉRO figure dans le
     contact extrait ; à défaut, « Nouveau confrère » pré-rempli avec le nom
     et le numéro lus dans le message. Le contact ne se perd plus en prose. */
async function fillConfrereSelect(v) {
  const sel = document.getElementById('property-confrere');
  if (!sel) return;
  const bloc = document.getElementById('confrere-new');
  const basculer = () => { bloc.style.display = sel.value === '__new' ? '' : 'none'; };
  sel.addEventListener('change', basculer);

  const tous = await getAll('confreres');
  if (!sel.isConnected) return;
  propsView.confreres = tous;
  const nouveau = sel.querySelector('option[value="__new"]');
  tous.filter(c => c.active !== false || c.id === v.confrere_id).forEach(c => {
    const o = document.createElement('option');
    o.value = c.id;
    o.textContent = c.name + (c.agency ? ' — ' + c.agency : '') + (c.phone ? ' · ' + c.phone : '');
    sel.insertBefore(o, nouveau);
  });

  if (v.confrere_id) {
    sel.value = String(v.confrere_id);
  } else if (v._contact) {
    const connu = findConfrere(v._contact, tous);
    if (connu) {
      sel.value = String(connu.id);
    } else {
      sel.value = '__new';
      document.getElementById('confrere-new-name').value = contactName(v._contact);
      const num = (String(v._contact).match(PHONE_IN_TEXT) || [])[0];
      if (num) document.getElementById('confrere-new-phone').value = num.trim();
    }
  }
  basculer();
}

/* Le confrère choisi dans le formulaire, créé s'il est nouveau. Renvoie son
   id, null pour un bien en direct, ou undefined si la saisie est incomplète
   (le message a déjà été affiché). Un « nouveau » confrère dont le numéro
   est déjà connu n'est pas recréé : c'est le même, on le reprend. */
async function resolveConfrere() {
  const choix = document.getElementById('property-confrere').value;
  if (!choix) return null;
  if (choix !== '__new') return Number(choix);

  const name = document.getElementById('confrere-new-name').value.trim();
  const phone = document.getElementById('confrere-new-phone').value.trim();
  if (!name) { UI.toast('Indiquez au moins le nom du confrère.', 'error'); return undefined; }

  const deja = phone ? findConfrere(phone, await getAll('confreres')) : null;
  if (deja) return deja.id;

  const { data, error } = await supabaseClient.from('confreres')
    .insert([{ name, phone: phone || null }]).select();
  if (error) { UI.handleError(error); return undefined; }
  return data[0].id;
}

/* Vendu (ou loué) : la fiche d'abord, puis l'annonce du site par la même
   passerelle que reperes.html (listing-maj, session CRM validée côté
   serveur). Si le site échoue, la fiche reste juste et on le dit. */
async function markSold(propertyId) {
  const p = propsView.crm.find(x => x.id === propertyId);
  if (!p) return;
  const loc = p.rent_sale === 'rent';
  const ok = await UI.confirm(
    (p.code ? p.code + ' — ' : '') + (p.title || 'Ce bien') + ' : marquer ' + (loc ? 'loué' : 'vendu') + ' ?'
    + (p.listing_slug ? '\n\nL\'annonce du site passera aussi « ' + (loc ? 'loué' : 'vendu') + ' ».' : ''),
    { title: loc ? 'Bien loué' : 'Bien vendu', confirmLabel: 'Confirmer', cancelLabel: 'Annuler' });
  if (!ok) return;

  const { error } = await supabaseClient.from('properties')
    .update({ status: loc ? 'rented' : 'sold' }).eq('id', propertyId);
  if (error) { UI.handleError(error); return; }

  if (p.listing_slug) {
    try {
      const sess = (await supabaseClient.auth.getSession()).data.session;
      const r = await fetch('https://selogercm.com/.netlify/functions/listing-maj', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (sess && sess.access_token) },
        body: JSON.stringify({ slug: p.listing_slug, action: 'statut', vente: !loc })
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || ('HTTP ' + r.status));
      UI.toast('Fiche et annonce du site mises à jour', 'success');
    } catch (e) {
      UI.toast('Fiche mise à jour, mais pas le site : ' + ((e && e.message) || e), 'error');
    }
  } else {
    UI.toast('Fiche mise à jour', 'success');
  }
  propsView.loaded = false;
  showProperties();
}

/* ═══════════════ DEMANDES DU SITE (24/10/2026) ═══════════════

   Ce que les visiteurs de selogercm.com laissent avec un contact : le
   formulaire « Je cherche un bien », les rendez-vous, le contact. Le CRM
   vient les chercher (netlify/functions/crm-demandes.js, jeton du CRM
   validé côté site) et l'agent les importe EN UN CLIC : le système propose,
   l'agent valide — une demande fantaisiste ne pollue pas le fichier. */

const SOURCE_DEMANDE = { je_cherche: 'Je cherche', rdv: 'Rendez-vous', contact: 'Contact' };

/* La fiche client tirée d'une demande. Pure, donc testable. */
function demandeVersClient(d) {
  return {
    name: (d.name && d.name !== 'Anonymous') ? d.name : (d.phone ? '+' + d.phone : d.email || 'Visiteur du site'),
    phone: d.phone ? '+' + d.phone : null,
    email: d.email || null,
    type: d.rent_sale === 'sale' ? 'buyer' : (d.rent_sale === 'rent' ? 'renter' : null),
    source: 'site',
    source_detail: (SOURCE_DEMANDE[d.source] || d.source) + (d.listing_ref ? ' · réf. ' + d.listing_ref : ''),
    notes: d.message || null
  };
}

/* La recherche tirée d'une demande, ou null quand elle ne dit pas ce
   qui est cherché (un simple message de contact). Pure, donc testable. */
function demandeVersRecherche(d, clientId) {
  if (!d.rent_sale) return null;
  return {
    client_id: clientId,
    label: 'Site — ' + (SOURCE_DEMANDE[d.source] || d.source),
    rent_sale: d.rent_sale,
    wanted_types: d.type ? [d.type] : null,
    wanted_districts: (d.districts && d.districts.length) ? d.districts : null,
    budget: Number(d.budget_max) > 0 ? Number(d.budget_max) : null,
    budget_min: null,
    min_bedrooms: Number(d.bedrooms) > 0 ? Number(d.bedrooms) : null,
    wants_furnished: d.furnished === true ? true : null,
    notes: d.message || null,
    active: true
  };
}

/* Une ligne lisible : « Location · Appartement · 3 ch. · Bonapriso · 400 000 FCFA max ». */
function resumeDemande(d) {
  return [d.rent_sale === 'sale' ? 'Achat' : (d.rent_sale === 'rent' ? 'Location' : ''),
          TYPE_FR[d.type] || d.type || '',
          Number(d.bedrooms) > 0 ? d.bedrooms + ' ch.' : '',
          (d.districts || []).join(', '),
          Number(d.budget_max) > 0 ? Number(d.budget_max).toLocaleString('fr-FR') + ' FCFA max' : '',
          d.furnished === true ? 'meublé' : '']
    .filter(Boolean).join(' · ');
}

/* Relance WhatsApp du client qui a laissé la demande (18/11/2026).
   Le message reprend SES critères pour qu'il se reconnaisse, propose une
   visite et signe « SE LOGER CM ». En anglais si la demande l'était. Un
   critère absent est omis, jamais remplacé par un trou. Pure, donc testable. */
const TYPE_EN = {
  apartment: 'apartment', studio: 'studio', villa: 'villa', house: 'house',
  duplex: 'duplex', building: 'building', 'plots-of-land': 'plot of land',
  warehouse: 'warehouse', office: 'office', shop: 'shop', commercial: 'commercial space'
};
const TYPE_FEMININ = { villa: true, house: true, shop: true };

function relanceDemandeSite(d) {
  d = d || {};
  const en = d.lang === 'en';
  const nom = (d.name && d.name !== 'Anonymous') ? ' ' + d.name : '';
  const date = d.created_at ? new Date(d.created_at) : null;
  const jour = (date && !isNaN(date)) ? date.toLocaleDateString(en ? 'en-GB' : 'fr-FR',
    { timeZone: 'Africa/Douala', day: '2-digit', month: '2-digit', year: 'numeric' }) : '';
  const ch = Number(d.bedrooms) > 0 ? Number(d.bedrooms) : 0;
  const quartiers = (d.districts || []).filter(Boolean);
  const ou = en ? ' or ' : ' ou ';
  const lieux = quartiers.length > 1 ? quartiers.slice(0, -1).join(', ') + ou + quartiers[quartiers.length - 1] : (quartiers[0] || '');
  const budget = Number(d.budget_max) > 0
    ? Number(d.budget_max).toLocaleString(en ? 'en-US' : 'fr-FR') + ' FCFA max' : '';

  let bien = '';
  if (en) {
    bien = [ch ? ch + '-bedroom' : '', d.furnished === true ? 'furnished' : '',
            TYPE_EN[d.type] || (d.type ? d.type : (d.rent_sale ? 'property' : ''))].filter(Boolean).join(' ');
    if (bien && d.rent_sale) bien += d.rent_sale === 'sale' ? ' to buy' : ' to rent';
  } else {
    const type = TYPE_FR[d.type] ? TYPE_FR[d.type].toLowerCase() : (d.type || (d.rent_sale ? 'bien' : ''));
    bien = [type, ch ? ch + (ch > 1 ? ' chambres' : ' chambre') : '',
            d.furnished === true ? (TYPE_FEMININ[d.type] ? 'meublée' : 'meublé') : ''].filter(Boolean).join(' ');
    if (bien && d.rent_sale) bien += d.rent_sale === 'sale' ? ' à acheter' : ' à louer';
  }
  const ref = d.listing_ref ? (en ? 'listing ref. ' : 'annonce réf. ') + d.listing_ref : '';
  const criteres = [ref, bien, lieux, budget].filter(Boolean).join(', ');

  if (en) {
    const quoi = d.source === 'rdv' ? 'visit request' : (d.source === 'contact' ? 'message' : 'request');
    return `Hello${nom}, following your ${quoi}${jour ? ' of ' + jour : ''} on selogercm.com${criteres ? ' (' + criteres + ')' : ''}, `
      + `we have properties to show you. When are you available?\n\nSE LOGER CM`;
  }
  const quoi = d.source === 'rdv' ? 'demande de visite' : (d.source === 'contact' ? 'message' : 'demande');
  return `Bonjour${nom}, suite à votre ${quoi}${jour ? ' du ' + jour : ''} sur selogercm.com${criteres ? ' (' + criteres + ')' : ''}, `
    + `nous avons des biens à vous faire visiter. Quand êtes-vous disponible ?\n\nSE LOGER CM`;
}

/* Le geste : WhatsApp s'ouvre tout de suite, pendant l'appui. Ensuite
   seulement, si une fiche porte déjà ce numéro (client revenu par le site),
   le contact est noté à son journal. Une demande pas encore importée n'a
   pas de fiche : rien à noter. */
function relancerDemandeSite(id) {
  const d = siteDemandsView.list.find(x => x.id === id);
  if (!d || !d.phone) return;
  sendWhatsApp('+' + d.phone, relanceDemandeSite(d));
  getAll('clients').then(clients => {
    const tel = normalizePhone('+' + d.phone);
    const c = (clients || []).find(x => x.phone && normalizePhone(x.phone) === tel);
    if (c) journaliserContact(c.id, 'whatsapp', 'relance de la demande du site');
  }).catch(e => console.error('[relance]', e && e.message));
}

const siteDemandsView = { list: [] };

async function siteFetch(chemin, options) {
  const jeton = (await supabaseClient.auth.getSession()).data.session?.access_token;
  const r = await fetch(SITE_FN + chemin, Object.assign({}, options, {
    headers: Object.assign({ 'Content-Type': 'application/json', Authorization: 'Bearer ' + jeton }, (options || {}).headers || {})
  }));
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'HTTP ' + r.status);
  return j;
}

/* Le compteur de la navigation. Silencieux en cas d'échec : il n'est
   qu'un rappel, l'écran dira l'erreur si on l'ouvre. */
async function refreshSiteDemandsCount() {
  const badge = document.getElementById('site-demands-count');
  if (!badge) return;
  try {
    const { demandes } = await siteFetch('crm-demandes');
    siteDemandsView.list = demandes || [];
    badge.textContent = siteDemandsView.list.length;
    badge.hidden = !siteDemandsView.list.length;
  } catch (e) { badge.hidden = true; }
}

async function showSiteDemands() {
  UI.showLoading();
  try {
    const [{ demandes }, recentes, confreres] = await Promise.all([
      siteFetch('crm-demandes'),
      /* Les offres des groupes (sql/16). Si la table manque, l'écran des
         demandes reste utilisable : seules les correspondances manquent. */
      chargerCapturesRecentes().catch(e => { console.error('[capture]', e && e.message); return []; }),
      getAll('confreres')
    ]);
    siteDemandsView.list = demandes || [];
    capView.recentes = recentes;
    capView.confreres = confreres;
  } catch (e) {
    mainContent.innerHTML = `<h2>Demandes du site</h2><div class="alert alert-warning">
      <strong>Les demandes n'ont pas pu être lues.</strong><p>${escHtml(e.message)}</p></div>`;
    return;
  }
  const badge = document.getElementById('site-demands-count');
  if (badge) { badge.textContent = siteDemandsView.list.length; badge.hidden = !siteDemandsView.list.length; }

  const l = siteDemandsView.list;
  mainContent.innerHTML = `
    <h2>Demandes du site</h2>
    <p class="item-meta">${l.length ? l.length + ' demande(s) à traiter, la plus récente en premier.' : ''}
      « Importer » crée la fiche client (ou retrouve celle qui a ce numéro) et sa recherche, puis annonce les biens qui correspondent.</p>
    <div class="list">
      ${l.length ? l.map(d => `<div class="list-item">
        <div><span class="src-badge">${escHtml(SOURCE_DEMANDE[d.source] || d.source)}</span>
          <strong>${escHtml(d.name || 'Sans nom')}</strong>${d.lang === 'en' ? ' <span class="item-meta">(anglais)</span>' : ''}</div>
        <div class="item-meta">${escHtml([d.phone ? '+' + d.phone : '', d.email || ''].filter(Boolean).join(' · '))}</div>
        ${resumeDemande(d) ? `<div class="item-meta">${escHtml(resumeDemande(d))}</div>` : ''}
        ${d.listing_ref ? `<div class="item-meta">Annonce : réf. ${escHtml(d.listing_ref)}</div>` : ''}
        ${d.message ? `<div class="item-meta">« ${escHtml(d.message)} »</div>` : ''}
        <div class="item-meta">${formatDate(d.created_at)}</div>
        ${blocCapturesPourDemande(d)}
        <div>
          <button onclick="importSiteDemand(${Number(d.id)})" class="btn btn-primary">Importer</button>
          ${d.phone ? `<button onclick="relancerDemandeSite(${Number(d.id)})" class="ghost-btn" title="Relancer le client avec un message tiré de sa demande">WhatsApp</button>` : ''}
          <button onclick="dismissSiteDemand(${Number(d.id)})" class="ghost-btn" title="Essai, doublon ou message hors sujet">Écarter</button>
        </div>
      </div>`).join('') : '<p>Aucune demande en attente. Elles arrivent du formulaire « Je cherche un bien », des rendez-vous et du contact de selogercm.com.</p>'}
    </div>`;
}

/* Les offres des groupes qui répondent à une demande du site : les trois
   meilleures, et de quoi écrire au confrère qui détient le bien. */
function blocCapturesPourDemande(d) {
  const hits = capturesPourRecherche(demandeVersRecherche(d, 'site-' + d.id), capView.recentes);
  if (!hits.length) return '';
  const ligne = ({ capture: a }) => {
    const c = confrereDeAuteur(a.auteur, capView.confreres);
    const prix = a.price ? formatMoney(a.price) + ' FCFA' + (a.rent_sale === 'rent' ? ' / mois' : '') : 'prix non indiqué';
    const qui = c ? c.name : (a.auteur || 'auteur inconnu');
    return `<div class="capture-actions">
      <span><strong>${escHtml(titreCapture(a))}</strong> · ${escHtml(prix)} · ${escHtml(qui)} · ${escHtml(formatDate(a.posted_at))}</span>
      <span class="capture-actions">
        ${numeroAuteur(a, c) ? `<button onclick="ecrireAuteur(${Number(a.id)})" class="ghost-btn" title="Demander au confrère si le bien est toujours disponible">${ICON_WHATSAPP} Confrère</button>` : ''}
        ${d.phone && numeroAuteur(a, c) ? `<button onclick="envoyerOffreAuClient(${Number(d.id)}, ${Number(a.id)})" class="ghost-btn" title="Envoyer l’offre et le numéro du confrère au client">${ICON_WHATSAPP} Client</button>` : ''}
      </span>
    </div>`;
  };
  return `<div class="alert alert-match capture-match">
    <strong>${hits.length} offre(s) des groupes correspondent</strong> <span class="item-meta">(moins de ${CAPTURE_FRAICHEUR_JOURS} jours)</span>
    ${hits.slice(0, 3).map(ligne).join('')}
    ${hits.length > 3 ? `<div class="item-meta">Et ${hits.length - 3} autre(s) dans Biens → Annonces des groupes.</div>` : ''}
  </div>`;
}

/* Le message au client : l'offre, et le numéro du confrère qui la détient.
   L'agent choisit, selon la demande, entre ce geste et « Confrère » (vérifier
   d'abord la disponibilité). Pure, donc testable. */
function messageOffreClient(d, a, c, numero) {
  const nom = (d.name && d.name !== 'Anonymous') ? ' ' + d.name : '';
  const prix = a.price ? formatMoney(a.price) + ' FCFA' + (a.rent_sale === 'rent' ? ' par mois' : '')
    : (a.price_m2 ? formatMoney(a.price_m2) + ' FCFA le m²' : 'prix à confirmer');
  const lieu = a.district || a.address || '';
  const contact = [c ? c.name : '', numero ? '+' + numero : ''].filter(Boolean).join(', ');
  return `Bonjour${nom}, suite à votre demande sur selogercm.com, voici une offre qui peut vous intéresser : `
    + `${titreCapture(a)}${lieu && !titreCapture(a).includes(lieu) ? ' (' + lieu + ')' : ''}, ${prix}. `
    + `Pour la visiter, contactez ${contact || 'le propriétaire'} de notre part.`;
}

function envoyerOffreAuClient(demandeId, captureId) {
  const d = siteDemandsView.list.find(x => x.id === demandeId);
  const a = capView.recentes.find(r => r.id === captureId);
  if (!d || !a || !d.phone) return;
  const c = confrereDeAuteur(a.auteur, capView.confreres);
  sendWhatsApp('+' + d.phone, messageOffreClient(d, a, c, numeroAuteur(a, c)));
}

async function importSiteDemand(id) {
  const d = siteDemandsView.list.find(x => x.id === id);
  if (!d) return;
  try {
    /* 1. Le client : le même numéro = la même personne. Un nom seul ne
          suffit pas à décider, on demande. */
    const tous = await getAll('clients');
    const jumeaux = findDuplicates({ name: d.name, phone: d.phone ? '+' + d.phone : null }, tous);
    let client = null;
    const parTel = jumeaux.find(j => d.phone && normalizePhone(j.client.phone) === normalizePhone('+' + d.phone));
    if (parTel) {
      client = parTel.client;
    } else if (jumeaux.length) {
      const ok = await UI.confirm(
        'Une fiche porte déjà ce nom : ' + (jumeaux[0].client.name || '') + '. Lui rattacher cette demande ?',
        { title: 'Même personne ?', confirmLabel: 'Oui, la rattacher', cancelLabel: 'Non, nouvelle fiche' });
      if (ok) client = jumeaux[0].client;
    }
    if (!client) {
      const { data, error } = await supabaseClient.from('clients').insert([demandeVersClient(d)]).select();
      if (error) throw error;
      client = data[0];
    }

    /* 2. La recherche, s'il y a de quoi en faire une. */
    const recherche = demandeVersRecherche(d, client.id);
    let creee = null;
    if (recherche) {
      const { data, error } = await supabaseClient.from('demands').insert([recherche]).select();
      if (error) throw error;
      creee = data[0];
    }

    /* 3. Une trace dans les activités pour un rendez-vous ou un contact :
          c'est une demande à rappeler, avec la référence citée. */
    if (d.source !== 'je_cherche') {
      await supabaseClient.from('activities').insert([{
        type: d.source === 'rdv' ? 'meeting' : 'email', client_id: client.id,
        notes: (d.source === 'rdv' ? 'Demande de rendez-vous (site)' : 'Message de contact (site)')
          + (d.listing_ref ? ' — réf. ' + d.listing_ref : '') + (d.message ? ' — ' + d.message : ''),
        date: new Date().toISOString().slice(0, 10)
      }]);
    }

    /* 4. Côté site : la demande est traitée, rattachée à la fiche. */
    await siteFetch('crm-demandes', { method: 'POST', body: JSON.stringify({ id: d.id, action: 'importee', crm_client_id: client.id }) });

    UI.toast('Importée : ' + (client.name || 'client') + (creee ? ' — recherche créée' : ''), 'success');
    refreshSiteDemandsCount();
    showClientDemands(client.id);
    if (creee) alertMatchesForDemand(creee);
  } catch (e) {
    UI.toast('Import impossible : ' + ((e && e.message) || e), 'error');
  }
}

async function dismissSiteDemand(id) {
  const ok = await UI.confirm('Écarter cette demande sans l\'importer ? (essai, doublon, message hors sujet)',
    { title: 'Écarter', confirmLabel: 'Écarter', cancelLabel: 'Annuler' });
  if (!ok) return;
  try {
    await siteFetch('crm-demandes', { method: 'POST', body: JSON.stringify({ id, action: 'ecartee' }) });
    showSiteDemands();
  } catch (e) {
    UI.toast('Impossible : ' + ((e && e.message) || e), 'error');
  }
}

/* ═══════════════ RELANCES À 15 JOURS ═══════════════
   Le repère « relancé le… » vit dans le navigateur (localStorage) : c'est
   un rappel de travail pour un CRM à un seul utilisateur, pas une donnée
   métier — comme le repère « J'ai vu » des rapprochements. */
const RELANCES_CLE = 'slcm-relances';
function relancesFaites() {
  try { return JSON.parse(localStorage.getItem(RELANCES_CLE) || '{}') || {}; } catch (e) { return {}; }
}

function renderRelances() {
  const box = document.getElementById('relances');
  if (!box) return;
  const liste = aRelancer(propsView.crm, propsView.site, relancesFaites(), Date.now());
  if (!liste.length) { box.innerHTML = ''; return; }
  const conf = new Map((propsView.confreres || []).map(c => [c.id, c]));
  /* Replié par défaut (01/12/2026) : déplié, la liste repoussait les biens
     hors de l'écran. L'état ouvert/fermé survit à un « Relancer ». */
  const ouvert = box.querySelector('details[open]') ? ' open' : '';
  box.innerHTML = `<details class="prop-pli"${ouvert}>
    <summary>${liste.length} bien${liste.length > 1 ? 's' : ''} de confrère à relancer <span class="item-meta">— en ligne depuis ${RELANCE_JOURS} jours ou plus</span></summary>
    <p class="item-meta">Toujours disponibles ? Vendu : bouton « Vendu » sur la fiche.</p>
    ${liste.map(p => {
      const c = conf.get(p.confrere_id);
      return `<div class="relance-ligne">${escHtml(p.code)} — ${escHtml(p.title || '')}${c ? ' · ' + escHtml(c.name) : ''}
        ${c && confrereWa(c) ? `<button onclick="relancerConfrere(${Number(p.id)})" class="ghost-btn">Relancer</button>` : '<span class="item-meta">(pas de numéro)</span>'}</div>`;
    }).join('')}
  </details>`;
}

/* ═══════════════ RETROUVER UNE ANNONCE À PARTIR DE SON TEXTE ═══════════════
   Deux requêtes : l'empreinte exacte, et une présélection sur les mots les
   plus longs (une reprise retouchée en garde presque toujours). Le tri fin
   se fait ici (SLCM_CAPTURE.tracerAnnonce), puis les parutions (sql/29)
   donnent toutes les fois où le texte a circulé. */
async function chercherTraces(texte) {
  const C = window.SLCM_CAPTURE;
  const cols = TABLE_COLS.annonces_captees;
  const mots = C.motsDistinctifs(texte, 4);
  const reqs = [supabaseClient.from('annonces_captees').select(cols).eq('empreinte', C.empreinte(texte))];
  if (mots.length) {
    reqs.push(supabaseClient.from('annonces_captees').select(cols)
      .or(mots.map(m => `message.ilike.*${m}*`).join(','))
      .order('posted_at', { ascending: false, nullsFirst: false }).limit(500));
  }
  const res = await Promise.all(reqs);
  const err = res.find(r => r.error);
  if (err) throw err.error;
  const rows = res.flatMap(r => r.data || []);
  const retenues = C.tracerAnnonce(texte, rows, null).traces.map(t => t.annonce);
  const apparitions = await chargerApparitions(retenues);
  return C.tracerAnnonce(texte, retenues, e => apparitions.get(e));
}

function nomTrace(auteur) {
  const c = confrereDeAuteur(auteur, propsView.confreres);
  return c ? c.name : String(auteur || '');
}

function numeroTrace(auteur) {
  const c = confrereDeAuteur(auteur, propsView.confreres);
  if (c) return confrereWa(c);
  return auteurEstNumero(auteur) ? normalizePhone(auteur) : '';
}

/* Les fiches du CRM qui reprennent déjà ce texte : inutile de la ressaisir. */
function fichesProches(texte) {
  const C = window.SLCM_CAPTURE;
  return (propsView.crm || [])
    .map(p => ({ p, sim: C.similarite(texte, [p.title, p.description].filter(Boolean).join(' ')) }))
    .filter(x => x.sim >= 0.5).sort((a, b) => b.sim - a.sim).slice(0, 3);
}

let tracesDernier = null;

async function retrouverAnnonce() {
  const zone = document.getElementById('traces-texte');
  const out = document.getElementById('traces-resultat');
  const btn = document.getElementById('traces-chercher');
  if (!zone || !out) return;
  const texte = zone.value.trim();
  if (window.SLCM_CAPTURE.normaliser(texte).length < 40) {
    out.innerHTML = '<p class="item-meta">Colle l’annonce entière : quelques mots ne suffisent pas à la reconnaître.</p>';
    return;
  }
  btn.disabled = true;
  out.innerHTML = '<p class="item-meta">Recherche…</p>';
  try {
    tracesDernier = await chercherTraces(texte);
    out.innerHTML = renderTraces(tracesDernier, fichesProches(texte));
  } catch (e) {
    console.error('[traces]', e);
    out.innerHTML = `<p class="item-meta">Recherche impossible : ${escHtml((e && e.message) || String(e))}</p>`;
  } finally {
    btn.disabled = false;
  }
}

function renderTraces(r, fiches) {
  const blocFiches = fiches.length ? `<div class="item-meta">Déjà dans le CRM : ${fiches.map(x =>
    `<a href="#" onclick="editProperty(${Number(x.p.id)}); return false;">${escHtml(x.p.code || '')} — ${escHtml(x.p.title || '')}</a>`).join(' · ')}</div>` : '';
  if (!r.premier) {
    return `<p>Aucune trace dans les groupes importés.</p>
      <p class="item-meta">Soit le texte n’y est jamais passé, soit il date d’avant la période importée (60 jours), soit il a été réécrit en profondeur.</p>${blocFiches}`;
  }
  const p = r.premier;
  const identiques = r.parutions.filter(x => x.exact).length;
  const proches = r.parutions.length - identiques;
  const pluriel = (n, mot) => n + ' ' + mot + (n > 1 ? 's' : '');
  const ligne = x => `<div class="trace-ligne">
      <span>${escHtml(formatDate(x.posted_at))}</span>
      <strong>${escHtml(nomTrace(x.auteur))}</strong>
      <span class="item-meta">${escHtml(x.groupe || '')} · ${x.exact ? 'identique' : 'proche à ' + Math.round(x.sim * 100) + ' %'}</span>
    </div>`;
  return `<div class="capture-annonceur">
      <div><strong>Posté en premier par ${escHtml(nomTrace(p.auteur))}</strong>
        <span class="item-meta">— le ${escHtml(formatDate(p.posted_at))}${p.groupe ? ' dans « ' + escHtml(p.groupe) + ' »' : ''}${p.exact ? '' : ', texte proche à ' + Math.round(p.sim * 100) + ' %'}</span></div>
      <div class="item-meta">${pluriel(r.parutions.length, 'parution')} retrouvée${r.parutions.length > 1 ? 's' : ''} :
        ${identiques} au texte identique${proches ? ', ' + proches + ' au texte retouché' : ''}.
        Le premier dans les groupes importés n’est pas forcément l’annonceur d’origine : à confirmer avec lui.</div>
      ${numeroTrace(p.auteur) ? `<div class="capture-actions"><button onclick="ecrirePremierTrace()" class="ghost-btn">${ICON_WHATSAPP} ${escHtml(nomTrace(p.auteur))}</button></div>` : ''}
    </div>
    ${blocFiches}
    <div class="traces-liste">${r.parutions.map(ligne).join('')}</div>`;
}

function ecrirePremierTrace() {
  const p = tracesDernier && tracesDernier.premier;
  if (!p) return;
  const c = confrereDeAuteur(p.auteur, propsView.confreres);
  const msg = `Bonjour${c ? ' ' + c.name : ''}, au sujet de votre annonce du ${formatDate(p.posted_at)}`
    + `${p.groupe ? ' dans « ' + p.groupe + ' »' : ''} : « ${titreCapture(p.annonce)} ». Est-elle toujours disponible ?`;
  sendWhatsApp(numeroTrace(p.auteur), msg);
}

function relancerConfrere(propertyId) {
  const p = propsView.crm.find(x => x.id === propertyId);
  const c = p && (propsView.confreres || []).find(x => x.id === p.confrere_id);
  if (!p || !c || !confrereWa(c)) return;
  sendWhatsApp(confrereWa(c), relanceMessage(p, c));
  const r = relancesFaites();
  r[propertyId] = Date.now();
  try { localStorage.setItem(RELANCES_CLE, JSON.stringify(r)); } catch (e) { /* navigation privée : on relancera encore */ }
  renderRelances();
}

/* ═══════════════ PUBLIER AVEC DES PHOTOS ═══════════════

   Appartements, villas, studios : pas de visuel, des photos. Même chaîne
   que pour un terrain (netlify/functions/crm-publier.js) : référence = code,
   contact = l'agence, 30 jours. Les photos sont réduites en WebP ici, puis
   envoyées DIRECTEMENT à Cloudflare (crm-image-upload-url.js) — rien de
   lourd ne transite par une fonction, la data mobile ne paie que l'utile.

   Le texte public est reconstruit à partir des CHAMPS, jamais repris de la
   description : celle-ci vient souvent du message du confrère (son numéro,
   « commission 1 mois », « me laisser la visite »). */
const SITE_FN = 'https://selogercm.com/.netlify/functions/';

/* Les quartiers de Douala tels que le SITE les connaît (sa liste de filtres,
   servie par netlify/functions/quartiers.js). Une annonce publiée dans un
   quartier hors liste — ou mal orthographié, « Beedi » pour « Béedi » —
   n'était trouvée ni par le filtre ni par la barre de recherche du site.
   Repli sur DEMAND_DISTRICTS si le site ne répond pas. */
/* Depuis le 16/11/2026, TOUTES les villes du site, plus seulement Douala :
   Bastos, Odza… étaient déclarés « inconnus du site » alors que le site
   les connaissait, dans la liste de Yaoundé. La liste reste plate (les
   écrans n'ont besoin que des noms) ; villeDuQuartier() dit la ville. */
let _quartiersSite = null;
let _villeDe = {};   /* nom du quartier → ville, rempli avec la liste */
function quartiersSite() {
  if (!_quartiersSite) {
    _quartiersSite = fetch(SITE_FN + 'quartiers')
      .then(r => r.ok ? r.json() : Promise.reject(new Error('HTTP ' + r.status)))
      .then(j => {
        const villes = j.cities || {};
        if (!villes.Douala) return DEMAND_DISTRICTS;
        const liste = [];
        _villeDe = {};
        Object.keys(villes).forEach(v => (villes[v] || []).forEach(q => {
          if (!_villeDe[q]) { _villeDe[q] = v; liste.push(q); }
        }));
        return liste;
      })
      .catch(() => { _quartiersSite = null; return DEMAND_DISTRICTS; });
  }
  return _quartiersSite;
}
/* La ville d'un quartier de la liste du site ; Douala par défaut. */
function villeDuQuartier(q) {
  return _villeDe[q] || 'Douala';
}
/* Le quartier de la liste qui correspond à une saisie, même mal
   orthographiée (« Esos » → Essos, « Ange Rafael » → Ange Raphaël).
   COPIE de SLCM_CONFIG.trouverQuartier (assets/js/config.js du site),
   qui fait la même chose côté serveur à la publication : modifier les deux
   ensemble. Par ordre : même écriture (sans accents, casse, tirets ni
   espaces ; « Bonadiwoto » retrouve « Bonadiwoto (Grand Mall) »), même
   prononciation (ph = f, y = i, lettres doublées simples), puis une lettre
   d'écart (deux au-delà de dix). Jamais d'approximation sur un nom à
   chiffre (PK12 / PK21), ni entre deux quartiers aussi proches l'un que
   l'autre : « inconnu » vaut mieux qu'un bien publié au mauvais endroit. */
function quartierDeLaListe(liste, saisi) {
  const cle = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const son = s => cle(s).replace(/ph/g, 'f').replace(/y/g, 'i').replace(/(.)\1+/g, '$1');
  const nu = q => q.replace(/\s*\(.*\)\s*$/, '');
  const k = cle(saisi);
  if (!k) return null;
  const exact = liste.find(q => cle(q) === k) || liste.find(q => cle(nu(q)) === k);
  if (exact) return exact;
  if (/\d/.test(k)) return null;
  const s = son(saisi);
  const memeSon = liste.filter(q => son(q) === s || son(nu(q)) === s);
  if (memeSon.length) return memeSon.length === 1 ? memeSon[0] : null;
  const seuil = s.length >= 10 ? 2 : s.length >= 6 ? 1 : 0;
  if (!seuil) return null;
  const dist = (a, b) => {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[a.length][b.length];
  };
  let meilleure = Infinity, proches = [];
  liste.forEach(q => {
    if (/\d/.test(q)) return;
    const d = Math.min(dist(son(q), s), dist(son(nu(q)), s));
    if (d > seuil) return;
    if (d < meilleure) { meilleure = d; proches = [q]; } else if (d === meilleure) proches.push(q);
  });
  return proches.length === 1 ? proches[0] : null;
}

const PHOTOS_MIN = 3;             /* hors terrain — choix du 24/10/2026 */
const PHOTOS_MAX = 15;
const pubView = { p: null, photos: [] };   /* photos : [{ file, apercu }] */

/* Le texte public de départ, à partir des seuls champs de la fiche. */
function texteParDefaut(p) {
  const n = (v, mot) => Number(v) > 0 ? v + ' ' + mot + (Number(v) > 1 ? 's' : '') : '';
  let s = [TYPE_FR[p.type] || 'Bien', n(p.bedrooms, 'chambre'), n(p.bathrooms, 'douche')].filter(Boolean).join(', ');
  if (p.furnished) s += ', meublé';
  if (p.district) s += ' à ' + p.district;
  return s + '.';
}

/* Une photo réduite à 1600 px de côté, en WebP — comme publish.html. */
function photoEnWebp(file, maxCote = 1600, qualite = 0.82) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, maxCote / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      c.toBlob(b => b ? resolve(b) : reject(new Error('conversion impossible')), 'image/webp', qualite);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('format illisible : ' + (file.name || file.type))); };
    img.src = url;
  });
}

async function showPublishForm(propertyId) {
  const p = propsView.crm.find(x => x.id === propertyId) || await getById('properties', propertyId);
  if (!p) { UI.toast('Fiche introuvable', 'error'); return; }
  pubView.photos.forEach(x => URL.revokeObjectURL(x.apercu));
  pubView.p = p; pubView.photos = [];
  const terrain = p.type === 'plots-of-land';
  const prix = p.prix_sur_demande ? 'Prix sur demande'
    : (Number(p.price) > 0 ? Number(p.price).toLocaleString('fr-FR') + ' FCFA' : 'Prix manquant');

  mainContent.innerHTML = `
    <h2>Publier ${escHtml(p.code)} sur selogercm.com</h2>
    <p class="item-meta">${escHtml(p.title || '')} — ${escHtml(prix)}${p.rent_sale === 'rent' ? ' / mois' : ''} · ${escHtml(p.district || 'quartier manquant')}</p>
    <p class="item-meta">Référence publique : <strong>${escHtml(p.code)}</strong> · contact affiché : l&#39;agence · en ligne 30 jours.</p>
    <div class="form-group">
      <label for="pub-quartier">Quartier sur le site <span class="item-meta">— celui de la recherche du site, orthographe comprise</span></label>
      <select id="pub-quartier"><option value="">Chargement de la liste…</option></select>
      <p class="item-meta" id="pub-quartier-info"></p>
    </div>
    <div class="form-group">
      <label>Photos (${terrain ? '1' : PHOTOS_MIN} minimum, ${PHOTOS_MAX} maximum) — la première sert de couverture :</label>
      <input type="file" id="pub-photos" accept="image/*" multiple>
      <p class="item-meta" id="pub-compte"></p>
    </div>
    <div id="pub-grille" style="display:flex;flex-wrap:wrap;gap:10px;margin:10px 0"></div>
    <div class="form-group">
      <label>Texte public <span class="item-meta">— relis-le : rien de l&#39;annonceur ne doit y rester</span></label>
      <textarea id="pub-texte" rows="6">${escHtml(texteParDefaut(p))}</textarea>
      <p class="item-meta" id="pub-texte-info"></p>
    </div>
    <div class="form-group">
      <label><input type="checkbox" id="pub-propres">
        Aucune photo ne montre un numéro, un logo ou un nom d&#39;agence</label>
      <p class="item-meta">Le site efface un numéro écrit dans un texte, pas sur une image. Une seule photo tamponnée envoie ton client chez le confrère.</p>
    </div>
    <button type="button" id="pub-go" class="btn btn-primary">Publier</button>
    <button type="button" onclick="showProperties()" class="btn btn-outline">Annuler</button>
    <p class="item-meta" id="pub-etat"></p>`;

  /* Les photos s'AJOUTENT à chaque choix : sur certains téléphones, le
     sélecteur n'en rend qu'une à la fois (appareil photo, navigateur intégré
     d'une appli…). Le compteur dit où on en est et qu'on peut recommencer. */
  document.getElementById('pub-photos').addEventListener('change', e => {
    const choisies = [...e.target.files];
    /* Certains sélecteurs Android rendent un fichier sans type MIME : on
       se fie alors à l'extension plutôt que de l'écarter en silence. */
    const nouvelles = choisies.filter(f => /^image\//.test(f.type) || (!f.type && /\.(jpe?g|png|webp|gif|heic|heif)$/i.test(f.name || '')));
    let ajoutees = 0;
    for (const f of nouvelles) {
      if (pubView.photos.length >= PHOTOS_MAX) break;
      pubView.photos.push({ file: f, apercu: URL.createObjectURL(f) });
      ajoutees++;
    }
    e.target.value = '';
    dessinerPhotos();
    if (choisies.length && !ajoutees) {
      UI.toast(pubView.photos.length >= PHOTOS_MAX ? `Maximum ${PHOTOS_MAX} photos atteint.` : 'Fichier non reconnu comme une photo.', 'error');
    } else if (ajoutees) {
      UI.toast(`${ajoutees} photo${ajoutees > 1 ? 's' : ''} ajoutée${ajoutees > 1 ? 's' : ''}`, 'success');
    }
  });
  dessinerPhotos();
  document.getElementById('pub-go').addEventListener('click', publierAvecPhotos);
  preRemplirTexte(p);

  /* Quartier : présélectionné s'il correspond à un quartier du site, à
     choisir sinon (Malangue, Ndogbati… sont absents tant qu'on ne les y a
     pas ajoutés). */
  quartiersSite().then(liste => {
    const sel = document.getElementById('pub-quartier'), info = document.getElementById('pub-quartier-info');
    if (!sel || pubView.p !== p) return;   /* l'agent a quitté le formulaire */
    const trouve = quartierDeLaListe(liste, p.district);
    /* Groupés par ville : Douala et Yaoundé ont chacune leur liste. */
    const parVille = {};
    liste.forEach(q => { (parVille[villeDuQuartier(q)] = parVille[villeDuQuartier(q)] || []).push(q); });
    const option = q => `<option value="${escAttr(q)}"${q === trouve ? ' selected' : ''}>${escHtml(q)}</option>`;
    sel.innerHTML = '<option value="">— Choisir —</option>'
      + Object.keys(parVille).map(v => `<optgroup label="${escAttr(v)}">${parVille[v].map(option).join('')}</optgroup>`).join('');
    info.textContent = !p.district ? 'La fiche n’a pas de quartier : choisis-le.'
      : !trouve ? `« ${p.district} » n’est pas dans la liste du site : choisis le quartier le plus proche, ou demande son ajout. La fiche sera mise à jour.`
      : trouve !== p.district ? `« ${p.district} » sera publié sous l’orthographe du site : ${trouve}. La fiche sera mise à jour.`
      : '';
    info.style.color = trouve ? '' : '#b45309';
  });
}

/* Les vignettes, avec ← → pour l'ordre et ✕ pour retirer. */
function dessinerPhotos() {
  const g = document.getElementById('pub-grille');
  if (!g) return;
  const c = document.getElementById('pub-compte');
  if (c && pubView.p) {
    const min = pubView.p.type === 'plots-of-land' ? 1 : PHOTOS_MIN, n = pubView.photos.length;
    c.textContent = n >= min
      ? `${n} photo${n > 1 ? 's' : ''} — c'est suffisant (jusqu'à ${PHOTOS_MAX}).`
      : `${n} photo${n > 1 ? 's' : ''} sur ${min} minimum. Le sélecteur n'en prend qu'une ? Touchez-le de nouveau : chaque choix s'ajoute aux précédents.`;
    c.style.color = n >= min ? '' : '#b45309';
  }
  g.innerHTML = pubView.photos.map((x, i) => `
    <div style="width:150px">
      <img src="${escAttr(x.apercu)}" alt="" style="width:150px;height:110px;object-fit:cover;border-radius:8px;${i === 0 ? 'outline:3px solid var(--accent, #ED7A14)' : ''}">
      <div class="item-meta">${i === 0 ? 'Couverture' : 'Photo ' + (i + 1)}</div>
      <button type="button" class="ghost-btn" onclick="deplacerPhoto(${i},-1)" ${i === 0 ? 'disabled' : ''} title="Avant">←</button>
      <button type="button" class="ghost-btn" onclick="deplacerPhoto(${i},1)" ${i === pubView.photos.length - 1 ? 'disabled' : ''} title="Après">→</button>
      <button type="button" class="ghost-btn" onclick="retirerPhoto(${i})" title="Retirer">✕</button>
    </div>`).join('');
}
function deplacerPhoto(i, sens) {
  const j = i + sens, l = pubView.photos;
  if (j < 0 || j >= l.length) return;
  [l[i], l[j]] = [l[j], l[i]];
  dessinerPhotos();
}
function retirerPhoto(i) {
  const [x] = pubView.photos.splice(i, 1);
  if (x) URL.revokeObjectURL(x.apercu);
  dessinerPhotos();
}

/* Les confrères, pour savoir quels mots désignent l'annonceur. Le formulaire
   peut s'ouvrir depuis la page visuel (index.html?publier=…), avant que
   l'écran des biens les ait chargés. */
async function confreresConnus() {
  if (propsView.confreres && propsView.confreres.length) return propsView.confreres;
  try { return await getAll('confreres'); } catch (e) { return []; }
}

/* Texte public (15/11/2026) : celui gardé sur la fiche, sinon rédigé depuis
   le message d'origine de l'annonceur (assets/js/texte-public.js). Le texte
   court reste en place tant que rien n'arrive, et ce que l'agent a déjà
   commencé à taper n'est jamais écrasé. */
async function preRemplirTexte(p) {
  const zone = document.getElementById('pub-texte'), info = document.getElementById('pub-texte-info');
  if (!zone || !window.SLCM_TEXTE) return;
  const depart = zone.value;
  const dire = (t, alerte) => { if (info && info.isConnected) { info.textContent = t; info.style.color = alerte ? '#b45309' : ''; } };
  const poser = t => { if (zone.isConnected && pubView.p === p && zone.value === depart) zone.value = t; };
  const gardes = await SLCM_TEXTE.lireTextes(supabaseClient, [p.id]);
  if (gardes.get(p.id)) { poser(gardes.get(p.id)); dire('Texte gardé sur la fiche, rédigé depuis le message d’origine.'); return; }
  dire('Rédaction depuis le message d’origine de l’annonceur…');
  const r = (await SLCM_TEXTE.rediger(supabaseClient, [p], await confreresConnus())).get(p.id) || {};
  if (r.texte) {
    poser(r.texte);
    dire('Rédigé depuis le message d’origine, sans rien de l’annonceur. Relis-le, retouche si besoin.');
    SLCM_TEXTE.enregistrer(supabaseClient, p.id, r.texte);
  } else {
    dire('Texte court gardé : ' + SLCM_TEXTE.motif(r.erreur) + '.', r.erreur !== 'sans_message');
  }
}

async function publierAvecPhotos() {
  const p = pubView.p;
  const etat = t => { const e = document.getElementById('pub-etat'); if (e) e.textContent = t; };
  const terrain = p.type === 'plots-of-land';
  const min = terrain ? 1 : PHOTOS_MIN;
  if (pubView.photos.length < min) { UI.toast(`Au moins ${min} photo${min > 1 ? 's' : ''}.`, 'error'); return; }
  if (!document.getElementById('pub-propres').checked) {
    UI.toast('Vérifie d\'abord qu\'aucune photo ne montre le numéro ou le logo du confrère.', 'error'); return;
  }
  const quartier = (document.getElementById('pub-quartier') || {}).value || '';
  if (!p.rent_sale) { UI.toast('La fiche doit indiquer la transaction (location ou vente).', 'error'); return; }
  if (!quartier) { UI.toast('Choisis le quartier sur le site.', 'error'); return; }
  if (!(Number(p.price) > 0) && !(p.prix_sur_demande && p.rent_sale === 'sale')) {
    UI.toast('Prix manquant (ou « prix sur demande » pour une vente).', 'error'); return;
  }

  /* Dernier contrôle du texte, retouché à la main ou non : plus rien de
     l'annonceur. Puis il est gardé sur la fiche pour la prochaine fois. */
  const texte = document.getElementById('pub-texte').value.trim();
  if (window.SLCM_TEXTE) {
    const confs = await confreresConnus();
    const cap = await SLCM_TEXTE.captureDe(supabaseClient, p.id);
    const reste = SLCM_TEXTE.trace(texte, SLCM_TEXTE.interdits(confs.find(c => c.id === p.confrere_id), cap));
    if (reste && !(await UI.confirm(`Le texte public contient « ${reste} », qui désigne l'annonceur. Publier quand même ?`))) return;
    if (texte && texte !== texteParDefaut(p)) SLCM_TEXTE.enregistrer(supabaseClient, p.id, texte);
  }

  const btn = document.getElementById('pub-go');
  btn.disabled = true;
  try {
    const jeton = (await supabaseClient.auth.getSession()).data.session?.access_token;
    const auth = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + jeton };

    etat('Préparation des photos…');
    const blobs = [];
    for (let i = 0; i < pubView.photos.length; i++) {
      etat(`Réduction des photos… ${i + 1}/${pubView.photos.length}`);
      blobs.push(await photoEnWebp(pubView.photos[i].file));
    }

    const r1 = await fetch(SITE_FN + 'crm-image-upload-url', { method: 'POST', headers: auth, body: JSON.stringify({ n: blobs.length }) });
    const j1 = await r1.json().catch(() => ({}));
    if (!r1.ok) throw new Error(j1.error || 'URLs d\'envoi : HTTP ' + r1.status);

    for (let i = 0; i < blobs.length; i++) {
      etat(`Envoi des photos… ${i + 1}/${blobs.length}`);
      const envoyer = () => {
        const fd = new FormData();
        fd.append('file', blobs[i], `photo_${i + 1}.webp`);
        return fetch(j1.photos[i].uploadURL, { method: 'POST', body: fd });
      };
      /* Deux essais par photo : sur une connexion mobile, un échec isolé
         ne doit pas faire perdre toute la publication. */
      let r = await envoyer().catch(() => null);
      if (!r || !r.ok) r = await envoyer().catch(() => null);
      if (!r || !r.ok) throw new Error(`photo ${i + 1} non envoyée — réessaie (les photos déjà parties seront relevées par l'audit des images)`);
    }

    etat('Création de l\'annonce…');
    const corps = {
      code: p.code, title: p.title, type: p.type, rent_sale: p.rent_sale,
      price: p.prix_sur_demande ? null : p.price, prix_sur_demande: !!p.prix_sur_demande,
      surface_m2: p.surface_m2, district: quartier, city: villeDuQuartier(quartier),
      repere: (p.address && p.address !== p.district) ? p.address : null,
      description: texte,
      bedrooms: p.bedrooms, bathrooms: p.bathrooms, furnished: !!p.furnished,
      /* Équipements (sql/15) : mêmes colonnes que le site. */
      ...Object.fromEntries(EQUIPEMENTS.map(e => [e.k, p[e.k] === true])),
      images: j1.photos.map(x => x.url)
    };
    const r2 = await fetch(SITE_FN + 'crm-publier', { method: 'POST', headers: auth, body: JSON.stringify(corps) });
    const j2 = await r2.json().catch(() => ({}));
    if (!(r2.ok || r2.status === 409)) throw new Error(j2.error || 'HTTP ' + r2.status);

    /* La fiche prend le quartier tel que publié : CRM et site disent la même chose. */
    const { error } = await supabaseClient.from('properties').update({ listing_id: j2.id, listing_slug: j2.slug, district: quartier }).eq('id', p.id);
    if (error) throw new Error('annonce en ligne, mais fiche non rattachée : ' + error.message);

    UI.toast((r2.status === 409 ? 'Déjà en ligne — fiche rattachée : ' : 'En ligne : ') + 'selogercm.com/annonce/' + j2.slug, 'success');
    pubView.photos.forEach(x => URL.revokeObjectURL(x.apercu));
    pubView.photos = [];
    propsView.loaded = false;
    showProperties(true);
  } catch (e) {
    etat('');
    UI.toast('Publication impossible : ' + ((e && e.message) || e), 'error');
    btn.disabled = false;
  }
}

/* ═══════════════ MÉDIAS D'UNE ANNONCE EN LIGNE (16/11/2026) ═══════════════

   Le confrère envoie souvent ses photos APRÈS la publication. Jusqu'ici,
   aucune page ne permettait de les ajouter : l'annonce appartient au compte
   admin du site, et ni /mon-espace ni le tableau de bord admin ne savent
   changer des médias. On le fait donc d'ici (netlify/functions/crm-medias.js).

   Les règles vivent côté site, pas ici : le nouveau média passe en tête et
   devient la couverture ; l'affiche d'illustration est retirée. Une vidéo
   seule : on en tire une image, envoyée comme première photo — les cartes
   et la fiche montrent déjà la vidéo en tête, l'image sert à l'aperçu
   WhatsApp et aux pages quartier. */
const VIDEO_MAX_S = 90;              /* plafond posé par crm-video-upload-url */
const VIDEO_MAX_OCTETS = 200 * 1024 * 1024;   /* envoi simple Cloudflare Stream */
const medView = { p: null, slug: '', actuelles: [], retirees: new Set(), affiche: null, video_url: null, photos: [], video: null };

async function appelSite(fonction, corps) {
  const jeton = (await supabaseClient.auth.getSession()).data.session?.access_token;
  const r = await fetch(SITE_FN + fonction, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + jeton },
    body: JSON.stringify(corps)
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'HTTP ' + r.status);
  return j;
}

function medLiberer() {
  medView.photos.forEach(x => URL.revokeObjectURL(x.apercu));
  if (medView.video) URL.revokeObjectURL(medView.video.apercu);
  medView.photos = []; medView.video = null;
}

async function showMediasForm(propertyId) {
  const p = propsView.crm.find(x => x.id === propertyId) || await getById('properties', propertyId);
  if (!p || !p.listing_slug) { UI.toast('Ce bien n’est pas en ligne.', 'error'); return; }
  medLiberer();
  Object.assign(medView, { p, slug: p.listing_slug, actuelles: [], retirees: new Set(), affiche: null, video_url: null });
  mainContent.innerHTML = `<h2>Médias de ${escHtml(p.code || '')}</h2><p class="item-meta">Lecture de l’annonce en ligne…</p>`;
  let a;
  try { a = await appelSite('crm-medias', { slug: p.listing_slug, action: 'lire' }); }
  catch (e) {
    mainContent.innerHTML = `<h2>Médias de ${escHtml(p.code || '')}</h2>
      <p class="item-meta">Annonce illisible : ${escHtml(e.message || String(e))}</p>
      <button type="button" onclick="showProperties()" class="btn btn-outline">Retour</button>`;
    return;
  }
  if (medView.p !== p) return;   /* l'agent est parti ailleurs */
  medView.actuelles = Array.isArray(a.images) ? a.images : [];
  medView.affiche = a.illustration ? medView.actuelles[0] || null : null;
  medView.video_url = a.video_url || null;

  mainContent.innerHTML = `
    <h2>Médias de ${escHtml(p.code || '')}</h2>
    <p class="item-meta">${escHtml(a.title || p.title || '')} ·
      <a href="https://selogercm.com/annonce/${encodeURIComponent(p.listing_slug)}" target="_blank" rel="noopener">voir l’annonce</a></p>
    <p class="item-meta">Ce que tu ajoutes passe <strong>en tête</strong> : la première nouvelle photo devient la couverture.
      ${medView.affiche ? 'L’affiche d’illustration sera retirée.' : ''}</p>

    <h3>En ligne aujourd’hui</h3>
    <div id="med-actuelles" style="display:flex;flex-wrap:wrap;gap:10px;margin:10px 0"></div>
    ${medView.video_url ? '<p class="item-meta">Une vidéo est en ligne. En ajouter une nouvelle la remplacera.</p>' : ''}

    <h3>Ajouter</h3>
    <div class="form-group">
      <label>Photos (jusqu’à ${PHOTOS_MAX} au total)</label>
      <input type="file" id="med-photos" accept="image/*" multiple>
    </div>
    <div id="med-grille" style="display:flex;flex-wrap:wrap;gap:10px;margin:10px 0"></div>
    <div class="form-group">
      <label>Vidéo (${VIDEO_MAX_S} secondes maximum)</label>
      <input type="file" id="med-video" accept="video/*">
      <p class="item-meta" id="med-video-info"></p>
    </div>
    <div class="form-group">
      <label><input type="checkbox" id="med-propres">
        Aucune photo ni vidéo ne montre un numéro, un logo ou un nom d&#39;agence</label>
    </div>
    <button type="button" id="med-go" class="btn btn-primary">Mettre en ligne</button>
    <button type="button" onclick="showProperties()" class="btn btn-outline">Annuler</button>
    <p class="item-meta" id="med-etat"></p>`;

  /* Comme à la publication : chaque choix S'AJOUTE (sélecteurs à une photo). */
  document.getElementById('med-photos').addEventListener('change', e => {
    const nouvelles = [...e.target.files].filter(f => /^image\//.test(f.type) || (!f.type && /\.(jpe?g|png|webp|gif|heic|heif)$/i.test(f.name || '')));
    for (const f of nouvelles) {
      if (medTotal() >= PHOTOS_MAX) { UI.toast(`Maximum ${PHOTOS_MAX} photos.`, 'error'); break; }
      medView.photos.push({ file: f, apercu: URL.createObjectURL(f) });
    }
    e.target.value = '';
    medDessiner();
  });
  document.getElementById('med-video').addEventListener('change', async e => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    const info = document.getElementById('med-video-info');
    if (f.size > VIDEO_MAX_OCTETS) { UI.toast('Vidéo trop lourde (200 Mo maximum).', 'error'); return; }
    const duree = await dureeVideo(f);
    if (duree && duree > VIDEO_MAX_S + 1) {
      UI.toast(`Vidéo de ${Math.round(duree)} s : ${VIDEO_MAX_S} s maximum. Coupe-la avant de l’envoyer.`, 'error'); return;
    }
    if (medView.video) URL.revokeObjectURL(medView.video.apercu);
    medView.video = { file: f, apercu: URL.createObjectURL(f), duree };
    if (info) info.innerHTML = `${escHtml(f.name || 'vidéo')} — ${(f.size / 1048576).toFixed(1)} Mo${duree ? ', ' + Math.round(duree) + ' s' : ''}
      <button type="button" class="ghost-btn" onclick="medRetirerVideo()" title="Retirer">✕</button>`;
  });
  document.getElementById('med-go').addEventListener('click', medEnregistrer);
  medDessiner();
}

/* Photos en ligne qu'on garde + nouvelles : le plafond porte sur le total. */
function medTotal() {
  return medView.actuelles.filter(u => u !== medView.affiche && !medView.retirees.has(u)).length + medView.photos.length;
}

function medDessiner() {
  const act = document.getElementById('med-actuelles');
  if (act) {
    act.innerHTML = medView.actuelles.length ? medView.actuelles.map((u, i) => {
      const affiche = u === medView.affiche, retiree = medView.retirees.has(u);
      return `<div style="width:150px;${retiree || affiche ? 'opacity:.45' : ''}">
        <img src="${escAttr(u)}" alt="" style="width:150px;height:110px;object-fit:cover;border-radius:8px">
        <div class="item-meta">${affiche ? 'Affiche — sera retirée' : retiree ? 'Sera retirée' : (i === 0 ? 'Couverture actuelle' : 'Photo ' + (i + 1))}</div>
        ${affiche ? '' : `<button type="button" class="ghost-btn" onclick="medBasculer(${i})">${retiree ? 'Garder' : '✕ Retirer'}</button>`}
      </div>`;
    }).join('') : '<p class="item-meta">Aucune photo.</p>';
  }
  const g = document.getElementById('med-grille');
  if (g) {
    g.innerHTML = medView.photos.map((x, i) => `
      <div style="width:150px">
        <img src="${escAttr(x.apercu)}" alt="" style="width:150px;height:110px;object-fit:cover;border-radius:8px;${i === 0 ? 'outline:3px solid var(--accent, #ED7A14)' : ''}">
        <div class="item-meta">${i === 0 ? 'Nouvelle couverture' : 'Nouvelle ' + (i + 1)}</div>
        <button type="button" class="ghost-btn" onclick="medDeplacer(${i},-1)" ${i === 0 ? 'disabled' : ''} title="Avant">←</button>
        <button type="button" class="ghost-btn" onclick="medDeplacer(${i},1)" ${i === medView.photos.length - 1 ? 'disabled' : ''} title="Après">→</button>
        <button type="button" class="ghost-btn" onclick="medRetirer(${i})" title="Retirer">✕</button>
      </div>`).join('');
  }
}
function medBasculer(i) {
  const u = medView.actuelles[i];
  if (!u || u === medView.affiche) return;
  if (medView.retirees.has(u)) medView.retirees.delete(u); else medView.retirees.add(u);
  medDessiner();
}
function medDeplacer(i, sens) {
  const j = i + sens, l = medView.photos;
  if (j < 0 || j >= l.length) return;
  [l[i], l[j]] = [l[j], l[i]];
  medDessiner();
}
function medRetirer(i) {
  const [x] = medView.photos.splice(i, 1);
  if (x) URL.revokeObjectURL(x.apercu);
  medDessiner();
}
function medRetirerVideo() {
  if (medView.video) URL.revokeObjectURL(medView.video.apercu);
  medView.video = null;
  const info = document.getElementById('med-video-info');
  if (info) info.textContent = '';
}

/* Durée d'une vidéo en secondes, ou null si ce navigateur ne sait pas la lire. */
function dureeVideo(file) {
  return new Promise(resolve => {
    const url = URL.createObjectURL(file);
    const v = document.createElement('video');
    const fin = d => { URL.revokeObjectURL(url); resolve(d); };
    const delai = setTimeout(() => fin(null), 15000);
    v.preload = 'metadata';
    v.onloadedmetadata = () => { clearTimeout(delai); fin(isFinite(v.duration) ? v.duration : null); };
    v.onerror = () => { clearTimeout(delai); fin(null); };
    v.src = url;
  });
}

/* Une image de la vidéo (vers 1 s), en WebP : la couverture d'une annonce
   qui ne reçoit qu'une vidéo. Rejette si le navigateur ne la décode pas. */
function imageDeVideo(file, maxCote = 1600, qualite = 0.82) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement('video');
    let fini = false;
    const fin = (err, b) => { if (fini) return; fini = true; clearTimeout(delai); URL.revokeObjectURL(url); err ? reject(err) : resolve(b); };
    const delai = setTimeout(() => fin(new Error('image de la vidéo : délai dépassé')), 20000);
    v.muted = true; v.playsInline = true; v.preload = 'auto';
    v.onloadedmetadata = () => { v.currentTime = Math.min(1, (isFinite(v.duration) ? v.duration : 2) / 2); };
    v.onseeked = () => {
      if (!v.videoWidth) { fin(new Error('image de la vidéo vide')); return; }
      const k = Math.min(1, maxCote / Math.max(v.videoWidth, v.videoHeight));
      const c = document.createElement('canvas');
      c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k);
      c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
      c.toBlob(b => b ? fin(null, b) : fin(new Error('conversion impossible')), 'image/webp', qualite);
    };
    v.onerror = () => fin(new Error('vidéo illisible par ce navigateur'));
    v.src = url;
  });
}

async function medEnregistrer() {
  const p = medView.p;
  const etat = t => { const e = document.getElementById('med-etat'); if (e) e.textContent = t; };
  const garder = medView.actuelles.filter(u => u !== medView.affiche && !medView.retirees.has(u));
  if (!medView.photos.length && !medView.video) { UI.toast('Ajoute au moins une photo ou une vidéo.', 'error'); return; }
  if (!document.getElementById('med-propres').checked) {
    UI.toast('Vérifie d\'abord qu\'aucun média ne montre le numéro ou le logo du confrère.', 'error'); return;
  }
  if (medTotal() > PHOTOS_MAX) { UI.toast(`${PHOTOS_MAX} photos au plus : retires-en.`, 'error'); return; }

  const btn = document.getElementById('med-go');
  btn.disabled = true;
  try {
    etat('Préparation des photos…');
    const blobs = [];
    for (let i = 0; i < medView.photos.length; i++) {
      etat(`Réduction des photos… ${i + 1}/${medView.photos.length}`);
      blobs.push(await photoEnWebp(medView.photos[i].file));
    }
    /* Vidéo seule : son image devient la couverture. */
    if (medView.video && !blobs.length) {
      etat('Image de la vidéo…');
      try { blobs.push(await imageDeVideo(medView.video.file)); }
      catch (e) {
        if (!garder.length) throw new Error(e.message + ' — ajoute aussi une photo, elle servira de couverture');
      }
    }

    let ajout = [];
    if (blobs.length) {
      const j1 = await appelSite('crm-image-upload-url', { n: blobs.length });
      for (let i = 0; i < blobs.length; i++) {
        etat(`Envoi des photos… ${i + 1}/${blobs.length}`);
        const envoyer = () => {
          const fd = new FormData();
          fd.append('file', blobs[i], `photo_${i + 1}.webp`);
          return fetch(j1.photos[i].uploadURL, { method: 'POST', body: fd });
        };
        let r = await envoyer().catch(() => null);
        if (!r || !r.ok) r = await envoyer().catch(() => null);
        if (!r || !r.ok) throw new Error(`photo ${i + 1} non envoyée — réessaie`);
      }
      ajout = j1.photos.map(x => x.url);
    }

    let video_uid = null;
    if (medView.video) {
      const jv = await appelSite('crm-video-upload-url', { slug: medView.slug });
      await new Promise((resolve, reject) => {
        const fd = new FormData();
        fd.append('file', medView.video.file, medView.video.file.name || 'video.mp4');
        const xhr = new XMLHttpRequest();
        xhr.open('POST', jv.uploadURL);
        xhr.upload.onprogress = e => { if (e.lengthComputable) etat(`Envoi de la vidéo… ${Math.round(e.loaded / e.total * 100)} %`); };
        xhr.onload = () => xhr.status < 300 ? resolve() : reject(new Error('vidéo refusée par Cloudflare (HTTP ' + xhr.status + ')'));
        xhr.onerror = () => reject(new Error('envoi de la vidéo interrompu — vérifie la connexion'));
        xhr.send(fd);
      });
      video_uid = jv.uid;
    }

    etat('Mise à jour de l’annonce…');
    await appelSite('crm-medias', { slug: medView.slug, action: 'enregistrer', ajout, garder, video_uid });

    UI.toast('Médias en ligne. Le site les montre d’ici quelques minutes.', 'success');
    medLiberer();
    propsView.loaded = false;
    showProperties(true);
  } catch (e) {
    etat('');
    UI.toast('Mise à jour impossible : ' + ((e && e.message) || e), 'error');
    btn.disabled = false;
  }
}

/* Écrire au confrère qui détient ce bien : vérifier la disponibilité, ou
   demander médias et documents. L'annonce captée d'origine (s'il y en a
   une) donne le groupe, la date et, au besoin, le numéro. */
async function contactConfrere(propertyId) {
  const p = propsView.crm.find(x => x.id === propertyId);
  const c = p && (propsView.confreres || []).find(x => x.id === p.confrere_id);
  if (!p || !c) { UI.toast('Aucun confrère relié à ce bien.', 'error'); return; }
  let cap = null;
  try {
    const { data } = await supabaseClient.from('annonces_captees')
      .select('groupe,posted_at,auteur,contact').eq('property_id', p.id)
      .order('posted_at', { ascending: true }).limit(1);
    cap = (data && data[0]) || null;
  } catch (e) { /* sans repère, les messages restent valables */ }
  const numero = numeroConfrere(c, cap);
  /* Sans numéro : wa.me sans destinataire ouvre le choix de la conversation.
     Surtout pas sendWhatsApp, qui écrirait alors à notre propre numéro. */
  const ouvrir = (kind) => {
    const texte = encodeURIComponent(confrereDemande(p, c, cap, kind));
    window.open(numero ? `https://wa.me/${numero}?text=${texte}` : `https://wa.me/?text=${texte}`, '_blank');
  };
  const body = document.createElement('div');
  const alias = (cap && cap.auteur) || c.wa_alias || c.name;
  body.innerHTML = `<p><strong>${escHtml(c.name)}</strong>${numero ? ' · +' + escHtml(numero) : ''}</p>`
    + (numero ? '' : `<p class="item-meta">Numéro inconnu : WhatsApp te demandera de choisir la conversation de « ${escHtml(alias)} ».</p>`)
    + (cap ? `<p class="item-meta">Vu dans « ${escHtml(cap.groupe || 'un groupe')} » le ${escHtml(formatDate(cap.posted_at))}.</p>` : '');
  UI.modal({
    title: 'Écrire au confrère',
    body: body,
    actions: [
      { label: 'Annuler', variant: 'ghost' },
      { label: 'Demander médias et documents', variant: 'ghost', onClick: () => ouvrir('medias') },
      { label: 'Vérifier la disponibilité', variant: 'primary', onClick: () => ouvrir('dispo') }
    ]
  });
}

/* ═══════════════ RÉPERTOIRE DES CONFRÈRES ═══════════════
   Pas de suppression, comme partout dans le CRM : un confrère dont on ne
   veut plus passe « inactif » et disparaît des listes de choix, ses biens
   gardent leur origine. */
async function showConfreres() {
  UI.showLoading();
  const [tous, biens] = await Promise.all([getAll('confreres'), getAll('properties')]);
  const parConfrere = {};
  biens.forEach(b => { if (b.confrere_id) parConfrere[b.confrere_id] = (parConfrere[b.confrere_id] || 0) + 1; });

  mainContent.innerHTML = `
    <h2>Confrères</h2>
    <div class="toolbar">
      <button onclick="showConfrereForm()" class="btn btn-primary">Ajouter</button>
      <button onclick="showCarteConfreres()" class="ghost-btn" title="Qui détient les biens, où, et qui ne fait que relayer">Carte des confrères</button>
      <button onclick="showProperties()" class="ghost-btn">← Biens</button>
    </div>
    <div class="list">
      ${tous.length ? tous.map(c => `<div class="list-item">
        <div><strong>${escHtml(c.name)}</strong>${c.agency ? ' — ' + escHtml(c.agency) : ''}${c.active === false ? ' <span class="item-meta">(inactif)</span>' : ''}</div>
        <div class="item-meta">${escHtml(c.phone || 'Pas de numéro')}${c.zones ? ' · ' + escHtml(c.zones) : ''} · ${parConfrere[c.id] || 0} bien(s)</div>
        ${c.notes ? `<div class="item-meta">${escHtml(c.notes)}</div>` : ''}
        <div><button onclick="editConfrere(${Number(c.id)})" class="edit-btn" title="Modifier">${ICON_EDIT}</button></div>
      </div>`).join('') : '<p>Aucun confrère pour le moment. Ils se créent aussi depuis la fiche d&#39;un bien.</p>'}
    </div>`;
}

async function editConfrere(id) {
  const c = await getById('confreres', id);
  if (!c) { UI.toast('Confrère introuvable', 'error'); return; }
  showConfrereForm(c);
}

function showConfrereForm(c = null) {
  const v = c || {};
  mainContent.innerHTML = `
    <h2>${c ? 'Modifier' : 'Ajouter'} un confrère</h2>
    <form id="confrere-form">
      <div class="form-group"><label>Nom:</label>
        <input type="text" id="confrere-name" value="${escAttr(v.name || '')}" required></div>
      <div class="form-group"><label>Agence:</label>
        <input type="text" id="confrere-agency" value="${escAttr(v.agency || '')}"></div>
      <div class="form-group"><label>Téléphone:</label>
        <input type="tel" id="confrere-phone" value="${escAttr(v.phone || '')}"></div>
      <div class="form-group"><label>WhatsApp (si différent):</label>
        <input type="tel" id="confrere-whatsapp" value="${escAttr(v.whatsapp || '')}"></div>
      <div class="form-group"><label>Zones:</label>
        <input type="text" id="confrere-zones" value="${escAttr(v.zones || '')}" placeholder="Logpom, Kotto, PK14…"></div>
      <div class="form-group"><label>Notes:</label>
        <textarea id="confrere-notes" placeholder="Conditions habituelles, fiabilité…">${escHtml(v.notes || '')}</textarea></div>
      <div class="form-group"><label><input type="checkbox" id="confrere-active" ${v.active === false ? '' : 'checked'}> Actif</label></div>
      <button type="submit" class="btn btn-primary">${c ? 'Enregistrer' : 'Ajouter'}</button>
      <button type="button" onclick="showConfreres()" class="btn btn-outline">Annuler</button>
    </form>`;
  document.getElementById('confrere-form').addEventListener('submit', (e) => {
    e.preventDefault();
    saveConfrere(c ? c.id : null);
  });
}

async function saveConfrere(id) {
  const val = k => document.getElementById('confrere-' + k).value.trim() || null;
  const confrere = {
    name: val('name'), agency: val('agency'), phone: val('phone'),
    whatsapp: val('whatsapp'), zones: val('zones'), notes: val('notes'),
    active: document.getElementById('confrere-active').checked
  };
  const { error } = id
    ? await supabaseClient.from('confreres').update(confrere).eq('id', id)
    : await supabaseClient.from('confreres').insert([confrere]);
  if (error) { UI.handleError(error); return; }
  propsView.loaded = false;
  showConfreres();
}

/* ═══════════════ ANNONCES DES GROUPES (sql/16) ═══════════════

   La mémoire de tout ce qui circule dans les groupes de travail WhatsApp,
   publié ou non. L'agent importe chaque semaine l'export de chaque groupe ;
   assets/js/capture.js le découpe et écarte le bavardage, la fonction
   capture-annonces analyse les offres retenues, par paquets.

   Rien n'entre dans le portefeuille sans décision : une annonce captée
   devient une fiche par le bouton « Créer la fiche », qui ouvre le
   formulaire habituel pré-rempli. */

const CAPTURE_PAQUET = 25;          /* = PAQUET_MAX de capture-annonces */
/* Tarif public de Claude Haiku 5.5 au 02/11/2026, en dollars par jeton
   (0,10 $ / 0,50 $ le million). Sert à AFFICHER ce qu'une analyse a coûté. */
const CAPTURE_PRIX_ENTREE = 0.10 / 1e6;
const CAPTURE_PRIX_SORTIE = 0.50 / 1e6;
const CAPTURE_STATUT_FR = {
  a_analyser: 'À analyser', analysee: 'Offre', pas_un_bien: 'Pas une offre',
  erreur: 'Échec d’analyse', promue: 'Fiche créée', ecartee: 'Écartée'
};
const CAPTURE_STATUTS = {
  /* « Offres » : ce qui reste à traiter. Une annonce devenue fiche (publiée
     ou non) sort de la liste — choix du 06/11/2026 — et se retrouve sous
     « Devenues fiches ». */
  offres: ['analysee'],
  fiches: ['promue'],
  attente: ['a_analyser', 'erreur'],
  ecartees: ['pas_un_bien', 'ecartee'],
  toutes: null
};

const capView = {
  rows: [], confreres: [], demands: [], clients: [], attente: 0, import: null, orphelins: [],
  siteRecherches: [], recentes: [], lot: [], apparitions: new Map(), memesBiens: new Map(),
  q: '', rs: '', type: '', prixMax: '', periode: '90', statut: 'offres',
  loaded: false, enCours: false, stop: false
};
/* L'annonce en train de devenir une fiche : saveProperty la relie à la
   fiche créée. Remise à zéro par tout autre chemin vers le formulaire. */
let captureEnCours = null;

/* Un auteur d'export qui n'est qu'un numéro (« +237 6 99 12 45 78 »). */
function auteurEstNumero(auteur) {
  return /^\+?[\d\s().-]{8,}$/.test(String(auteur || '').trim());
}

/* Le confrère derrière un auteur d'export. Par le NUMÉRO quand l'auteur en
   est un (téléphone, WhatsApp, ou alias numérique) ; sinon par le NOM tel
   que le téléphone de l'agent l'affiche (wa_alias), ou le nom du confrère. */
function confrereDeAuteur(auteur, confreres) {
  const a = String(auteur || '').trim();
  if (!a) return null;
  const nums = (a.match(PHONE_IN_TEXT) || []).map(normalizePhone).filter(Boolean);
  const cle = looseKey(a);
  return (confreres || []).find(c => {
    if (nums.length) {
      return [c.phone, c.whatsapp, c.wa_alias].map(normalizePhone).some(n => n && nums.indexOf(n) !== -1);
    }
    return !!cle && (looseKey(c.wa_alias) === cle || looseKey(c.name) === cle);
  }) || null;
}

/* ── Secteurs d'un quartier (06/11/2026) ──
   Les confrères situent souvent un bien par son SECTEUR — « Denver »,
   « Santa Barbara », « Cité Chirac » — qui n'est pas un quartier du site.
   Le quartier est ce qui sert au rangement, au rapprochement et à la
   publication ; le secteur reste visible à côté, comme repère.
   La table s'enrichit au fil des annonces : une ligne par secteur, écrit
   en minuscules sans accents. Même liste dans capture-annonces. */
const SECTEURS = {
  'denver': 'Bonamoussadi',
  'santa barbara': 'Bonamoussadi',
  'cite chirac': 'Yassa'
};

/* Le quartier et le secteur d'une annonce. Le secteur est cherché dans le
   quartier lu par l'analyse (« Denver ») puis dans l'adresse (« Bonamoussadi
   (Denver) »). Pure. */
function quartierEtSecteur(a) {
  const district = String((a && a.district) || '').trim();
  const cle = looseKey(district).replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (SECTEURS[cle]) return { quartier: SECTEURS[cle], secteur: district };
  const texte = ' ' + looseKey([district, a && a.address].filter(Boolean).join(' ')).replace(/[^a-z0-9]+/g, ' ') + ' ';
  const trouve = Object.keys(SECTEURS).find(k => texte.includes(' ' + k + ' '));
  if (trouve) {
    const nom = trouve.replace(/\b\w/g, c => c.toUpperCase()).replace(/^Cite /, 'Cité ');
    return { quartier: district && looseKey(district) !== trouve ? district : SECTEURS[trouve], secteur: nom };
  }
  return { quartier: district || null, secteur: null };
}

/* Une annonce captée, à la forme qu'attend le moteur de rapprochement. */
function captureVersListing(a) {
  return {
    id: 'cap-' + a.id, title: a.title, status: 'active',
    rent_sale: a.rent_sale || null, type: a.type || null, district: quartierEtSecteur(a).quartier,
    city: null, price: a.price, bedrooms: a.bedrooms, furnished: a.furnished,
    created_at: a.posted_at || a.created_at
  };
}

/* Ce que l'analyse renvoie, réduit aux colonnes de la table. */
function champsCapture(b) {
  const garder = ['title', 'type', 'rent_sale', 'price', 'price_m2', 'surface_m2', 'district',
    'address', 'bedrooms', 'furnished', 'contact', 'manquant'];
  return Object.fromEntries(garder.map(k => [k, b[k] === undefined ? null : b[k]]));
}

/* Une offre de groupe se périme vite : au-delà de deux mois, la proposer à
   un client, c'est surtout lui annoncer un bien déjà parti. */
const CAPTURE_FRAICHEUR_JOURS = 60;
/* Sauf les biens pro, gardés un an : rares, ils se louent lentement. */
const CAPTURE_PRO_JOURS = 365;

/* Un bien pro (01/12/2026) : par le type lu à l'analyse ; par les mots du
   message seulement si l'analyse n'a pas donné de type (« proche des
   boutiques » dans une annonce d'appartement ne doit pas compter). */
function estCaptePro(a) {
  const C = window.SLCM_CAPTURE;
  return C.TYPES_PRO.includes(a.type) || (!a.type && C.estPro(a.message));
}

function showBiensPro() {
  Object.assign(capView, { type: 'pro', periode: '365', statut: 'offres', rs: '' });
  showCaptures(true);
}

/* ═══════════════ CARTE DES CONFRÈRES (01/12/2026) ═══════════════
   Qui détient vraiment les biens, dans quels quartiers, et qui ne fait que
   relayer (avec quelle marge). Calcul : SLCM_CAPTURE.carteConfreres, sur
   les offres analysées de la période. Les filtres (quartier, type)
   s'appliquent AVANT le calcul : « qui a les terrains de Logpom ? ». */
const carteView = { rows: [], apparitions: new Map(), liste: [], periode: '90', quartier: '', type: '', rs: '' };

async function chargerCarte() {
  const depuis = new Date(Date.now() - Number(carteView.periode) * 86400000).toISOString();
  const rows = [];
  for (let de = 0; de < 5000; de += 1000) {
    const { data, error } = await supabaseClient.from('annonces_captees').select(TABLE_COLS.annonces_captees)
      .in('statut', ['analysee', 'promue']).gte('posted_at', depuis)
      .order('posted_at', { ascending: false }).range(de, de + 999);
    if (error) throw error;
    rows.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  const [apparitions, confreres] = await Promise.all([chargerApparitions(rows), getAll('confreres'), chargerPrincipaux(rows)]);
  capView.confreres = confreres;
  Object.assign(carteView, { rows, apparitions });
}

async function showCarteConfreres(recharger) {
  UI.showLoading();
  try {
    if (recharger !== false) await chargerCarte();
  } catch (e) {
    mainContent.innerHTML = `<h2>Carte des confrères</h2><div class="alert alert-warning">${escHtml(e.message || String(e))}</div>
      <button onclick="showCaptures()" class="ghost-btn">← Annonces des groupes</button>`;
    return;
  }
  const opt = (val, cur, label) => `<option value="${escAttr(val)}" ${cur === val ? 'selected' : ''}>${escHtml(label)}</option>`;
  const quartiers = compterQuartiers(carteView.rows);
  mainContent.innerHTML = `
    <h2>Carte des confrères</h2>
    <p class="item-meta">Qui détient les biens qui circulent dans tes groupes, et qui ne fait que les relayer. « Source » : le premier à poster, celui dont les autres citent le numéro, ou celui que tu as confirmé.</p>
    <div class="toolbar">
      <select id="carte-quartier" class="search-select">
        ${opt('', carteView.quartier, 'Tous les quartiers')}${quartiers.map(q => opt(q.cle, carteView.quartier, q.nom + ' (' + q.n + ')')).join('')}
      </select>
      <select id="carte-type" class="search-select">
        ${opt('', carteView.type, 'Tous types')}${opt('pro', carteView.type, 'Biens pro')}${Object.keys(TYPE_FR).map(k => opt(k, carteView.type, TYPE_FR[k])).join('')}
      </select>
      <select id="carte-rs" class="search-select">
        ${opt('', carteView.rs, 'Vente et location')}${opt('sale', carteView.rs, 'Vente')}${opt('rent', carteView.rs, 'Location')}
      </select>
      <select id="carte-periode" class="search-select">
        ${opt('30', carteView.periode, '30 derniers jours')}${opt('90', carteView.periode, '3 derniers mois')}${opt('365', carteView.periode, '12 derniers mois')}
      </select>
      <button onclick="showCaptures()" class="ghost-btn">← Annonces des groupes</button>
    </div>
    <p class="item-meta" id="carte-count"></p>
    <div class="list" id="carte-list"></div>`;
  ['quartier', 'type', 'rs'].forEach(k => {
    const s = document.getElementById('carte-' + k);
    s.addEventListener('change', () => { carteView[k] = s.value; renderCarte(); });
  });
  const per = document.getElementById('carte-periode');
  per.addEventListener('change', () => { carteView.periode = per.value; showCarteConfreres(); });
  renderCarte();
}

function renderCarte() {
  const box = document.getElementById('carte-list');
  if (!box) return;
  const rows = carteView.rows.filter(a =>
    (!carteView.rs || a.rent_sale === carteView.rs)
    && (!carteView.type || (carteView.type === 'pro' ? estCaptePro(a) : a.type === carteView.type))
    && (!carteView.quartier || quartierDuBien(a).cle === carteView.quartier));
  const liste = window.SLCM_CAPTURE.carteConfreres(rows, {
    cleQuartier: a => quartierDuBien(a).cle,
    nomQuartier: a => quartierDuBien(a).nom,
    parutionsDe: a => carteView.apparitions.get(a.empreinte),
    numeroDe: numeroDeAuteur
  });
  carteView.liste = liste;
  const cnt = document.getElementById('carte-count');
  if (cnt) cnt.textContent = `${rows.length} offre(s) analysée(s) · ${liste.length} auteur(s)` + (liste.length > 80 ? ' — les 80 premiers affichés' : '');
  if (!liste.length) { box.innerHTML = '<p>Aucune offre analysée pour ces critères.</p>'; return; }
  const pct = x => (x >= 0 ? '+ ' : '− ') + Math.abs(Math.round(x * 100)) + ' %';
  box.innerHTML = liste.slice(0, 80).map((f, i) => {
    const profil = f.sources >= 3 && f.sources >= 2 * f.relais ? 'Détient des biens'
      : (f.relais > f.sources ? 'Surtout relais' : '');
    const top = (paires, nom) => paires.slice(0, 3).map(([k, n]) => escHtml(nom ? nom(k) : k) + ' ' + n).join(', ');
    return `<div class="list-item capture-card">
      <div><strong>${escHtml(nomAuteur(f.auteur))}</strong>${profil ? ` <span class="src-badge ${f.relais > f.sources ? 'src-crm' : 'src-site'}">${profil}</span>` : ''}</div>
      <div>Source de <strong>${f.sources}</strong> bien(s) · relaie ${f.relais} · présent sur ${f.biens}${f.marge != null && f.relais ? ` <span class="item-meta">— en relais, prix ${pct(f.marge)} en moyenne</span>` : ''}</div>
      <div class="item-meta">Surtout : ${top(f.quartiers) || '—'} · ${top(f.types, k => TYPE_FR[k] || k) || '—'}</div>
      <div class="item-meta">Dernière annonce : ${escHtml(formatDate(f.derniere))}</div>
      <div class="capture-actions">
        ${numeroDeAuteur(f.auteur) ? `<button onclick="ecrireConfrereCarte(${i})" class="ghost-btn">${ICON_WHATSAPP} WhatsApp</button>` : ''}
        <button onclick="voirAnnoncesAuteur(${i})" class="ghost-btn">Ses annonces</button>
      </div>
    </div>`;
  }).join('');
}

function ecrireConfrereCarte(i) {
  const f = carteView.liste[i];
  if (!f) return;
  const c = confrereDeAuteur(f.auteur, capView.confreres);
  sendWhatsApp(numeroDeAuteur(f.auteur), `Bonjour${c ? ' ' + c.name : ''}, `);
}

function voirAnnoncesAuteur(i) {
  const f = carteView.liste[i];
  if (!f) return;
  Object.assign(capView, { q: String(f.auteur || ''), type: carteView.type, rs: carteView.rs,
    periode: carteView.periode, statut: 'offres' });
  showCaptures(true);
}

/* Les demandes EN ATTENTE du site (pas encore importées), sous forme de
   recherches que match.js sait évaluer. Le client n'existe pas encore :
   `client_id` porte l'identifiant de la demande, `_nom` le nom à afficher.
   Une demande sans transaction (simple message de contact) ne cherche
   rien : elle est laissée de côté. */
function recherchesDuSite(demandes) {
  return (demandes || [])
    .map(d => {
      const r = demandeVersRecherche(d, 'site-' + d.id);
      return r ? Object.assign(r, { _site_id: d.id, _nom: (d.name && d.name !== 'Anonymous') ? d.name : 'Visiteur du site' }) : null;
    })
    .filter(Boolean);
}

/* Les annonces captées qui répondent à UNE recherche, meilleures d'abord.
   Mêmes règles que pour les biens du site et du portefeuille. */
function capturesPourRecherche(recherche, captures) {
  if (!recherche || !window.SLCM_MATCH.isLive(recherche)) return [];
  const parId = new Map((captures || []).map(a => [captureVersListing(a).id, a]));
  return (window.SLCM_MATCH.matchesForDemand(recherche, [...parId.values()].map(captureVersListing), new Set()) || [])
    .map(h => ({ capture: parId.get(h.listing.id), score: h.score, reasons: h.reasons }));
}

/* Les offres des groupes encore fraîches, de quoi rapprocher. */
async function chargerCapturesRecentes() {
  const depuis = new Date(Date.now() - CAPTURE_FRAICHEUR_JOURS * 86400000).toISOString();
  const { data, error } = await supabaseClient.from('annonces_captees').select(TABLE_COLS.annonces_captees)
    /* Le rapprochement, lui, garde les deux : une offre devenue fiche
       intéresse toujours un client. */
    .in('statut', ['analysee', 'promue']).gte('posted_at', depuis)
    .order('posted_at', { ascending: false }).limit(1000);
  if (error) throw error;
  return data || [];
}

async function compterAttente() {
  const { count, error } = await supabaseClient.from('annonces_captees')
    .select('id', { count: 'exact', head: true }).in('statut', CAPTURE_STATUTS.attente);
  return error ? 0 : (count || 0);
}

async function chargerCaptures() {
  let req = supabaseClient.from('annonces_captees').select(TABLE_COLS.annonces_captees)
    .order('posted_at', { ascending: false, nullsFirst: false }).limit(1000);
  if (capView.periode !== 'tout') {
    req = req.gte('posted_at', new Date(Date.now() - Number(capView.periode) * 86400000).toISOString());
  }
  const statuts = CAPTURE_STATUTS[capView.statut];
  if (statuts) req = req.in('statut', statuts);

  const [res, confreres, demands, clients, attente] = await Promise.all([
    req, getAll('confreres'), getAll('demands'), getAll('clients'), compterAttente()
  ]);
  if (res.error) throw res.error;
  /* Le site peut être injoignable : les correspondances avec ses demandes
     manqueront alors, mais l'écran s'affiche quand même. */
  let site = [];
  try { site = (await siteFetch('crm-demandes')).demandes || []; }
  catch (e) { console.error('[capture] demandes du site indisponibles :', e && e.message); }
  const rows = res.data || [];
  const [apparitions] = await Promise.all([chargerApparitions(rows), chargerPrincipaux(rows)]);
  Object.assign(capView, { rows, confreres, demands, clients, attente,
    siteRecherches: recherchesDuSite(site), apparitions, loaded: true });
  capView.memesBiens = window.SLCM_CAPTURE.regrouperMemesBiens(
    rows.filter(a => a.statut === 'analysee' || a.statut === 'promue'),
    a => looseKey(quartierEtSecteur(a).quartier));
}

/* L'annonceur principal confirmé par l'agent (sql/30), lu À PART de
   TABLE_COLS : sans la migration, la liste s'affiche quand même. Posé
   directement sur les lignes. */
async function chargerPrincipaux(rows) {
  try {
    const ids = (rows || []).map(r => r.id);
    for (let i = 0; i < ids.length; i += 150) {
      const { data, error } = await supabaseClient.from('annonces_captees')
        .select('id,annonceur_principal').in('id', ids.slice(i, i + 150)).not('annonceur_principal', 'is', null);
      if (error) throw error;
      const par = new Map((data || []).map(d => [d.id, d.annonceur_principal]));
      rows.forEach(r => { if (par.has(r.id)) r.annonceur_principal = par.get(r.id); });
    }
  } catch (e) {
    console.error('[capture] annonceur principal indisponible :', e && e.message);
  }
}

/* ── Annonceur principal (01/12/2026) ──
   Le même bien, repris par plusieurs confrères, est regroupé
   (SLCM_CAPTURE.regrouperMemesBiens) et ses auteurs classés par indices
   (classerAnnonceurs). L'agent confirme d'un clic ; la confirmation est
   posée sur toutes les annonces du groupe. */
const INDICE_FR = {
  premier: () => 'premier à poster',
  cite: i => 'son numéro figure dans l’annonce de ' + nomAuteur(i.par),
  direct: () => 'écrit « direct »',
  moinsCher: () => 'prix le plus bas'
};

function nomAuteur(auteur) {
  const c = confrereDeAuteur(auteur, capView.confreres);
  return c ? c.name : String(auteur || '');
}

function numeroDeAuteur(auteur) {
  const c = confrereDeAuteur(auteur, capView.confreres);
  if (c) return confrereWa(c);
  return auteurEstNumero(auteur) ? normalizePhone(auteur) : '';
}

function candidatsAnnonceur(a) {
  const groupe = (capView.memesBiens && capView.memesBiens.get(a.id)) || [a];
  return {
    groupe,
    cands: window.SLCM_CAPTURE.classerAnnonceurs(groupe,
      x => capView.apparitions && capView.apparitions.get(x.empreinte), numeroDeAuteur)
  };
}

function blocAnnonceur(a) {
  const { groupe, cands } = candidatsAnnonceur(a);
  if (cands.length < 2) return lignesApparitions(a);
  const confirme = (groupe.find(x => x.annonceur_principal) || {}).annonceur_principal || '';
  const principal = confirme || cands[0].auteur;
  const id = Number(a.id);
  const raisons = confirme ? '' : (cands[0].indices
    .filter(i => INDICE_FR[i.code]).map(i => INDICE_FR[i.code](i)).join(', ') || 'aucun indice net : à vérifier');
  const autres = cands.filter(c => c.auteur !== principal);
  const detail = c => [c.prix ? formatMoney(c.prix) + ' FCFA' : '', c.premiere ? formatDate(c.premiere) : ''].filter(Boolean).join(', ');
  const boutons = [];
  if (numeroDeAuteur(principal)) boutons.push(`<button onclick="ecrireAnnonceur(${id})" class="ghost-btn">${ICON_WHATSAPP} ${escHtml(nomAuteur(principal))}</button>`);
  if (!confirme) boutons.push(`<button onclick="confirmerAnnonceur(${id}, 0)" class="btn btn-primary">C’est bien lui</button>`);
  cands.forEach((c, i) => {
    if (c.auteur !== principal) boutons.push(`<button onclick="confirmerAnnonceur(${id}, ${i})" class="ghost-btn">Non, c’est ${escHtml(nomAuteur(c.auteur))}</button>`);
  });
  return `<div class="capture-annonceur">
    <div><strong>${confirme ? 'Annonceur principal' : 'Annonceur probable'} : ${escHtml(nomAuteur(principal))}</strong>
      <span class="item-meta">${confirme ? '— confirmé' : '— ' + escHtml(raisons)}</span></div>
    <div class="item-meta">Même bien proposé aussi par : ${autres.map(c => escHtml(nomAuteur(c.auteur)) + (detail(c) ? ' (' + escHtml(detail(c)) + ')' : '')).join(' · ')}${groupe.length > 1 ? ' — ' + groupe.length + ' annonces regroupées' : ''}</div>
    <div class="capture-actions">${boutons.join(' ')}</div>
  </div>`;
}

async function confirmerAnnonceur(id, rang) {
  const a = capView.rows.find(r => r.id === id) || capView.recentes.find(r => r.id === id);
  if (!a) return;
  const { groupe, cands } = candidatsAnnonceur(a);
  const choisi = cands[rang];
  if (!choisi) return;
  const ids = groupe.map(x => x.id);
  const { error } = await supabaseClient.from('annonces_captees')
    .update({ annonceur_principal: choisi.auteur }).in('id', ids);
  if (error) {
    UI.handleError(/annonceur_principal/.test(error.message || '')
      ? new Error('La migration sql/30_annonceur_principal.sql n’est pas encore jouée.') : error);
    return;
  }
  groupe.forEach(x => { x.annonceur_principal = choisi.auteur; });
  renderCaptures();
  UI.toast(`Annonceur principal : ${nomAuteur(choisi.auteur)}.`, 'success');
}

function ecrireAnnonceur(id) {
  const a = capView.rows.find(r => r.id === id) || capView.recentes.find(r => r.id === id);
  if (!a) return;
  const { groupe, cands } = candidatsAnnonceur(a);
  const auteur = (groupe.find(x => x.annonceur_principal) || {}).annonceur_principal || (cands[0] && cands[0].auteur);
  const sienne = groupe.find(x => x.auteur === auteur) || a;
  const c = confrereDeAuteur(auteur, capView.confreres);
  const msg = `Bonjour${c ? ' ' + c.name : ''}, au sujet de votre annonce du ${formatDate(sienne.posted_at)}`
    + `${sienne.groupe ? ' dans « ' + sienne.groupe + ' »' : ''} : « ${titreCapture(sienne)} ». Est-elle toujours disponible ?`;
  sendWhatsApp(numeroDeAuteur(auteur), msg);
}

/* Les parutions des annonces affichées, rangées par empreinte (sql/29).
   Facultatif : sans la migration, les cartes s'affichent sans la ligne
   « Aussi posté par ». */
async function chargerApparitions(rows) {
  const parEmpreinte = new Map();
  try {
    const empreintes = [...new Set((rows || []).map(r => r.empreinte).filter(Boolean))];
    for (let i = 0; i < empreintes.length; i += 150) {
      const { data, error } = await supabaseClient.from('annonce_apparitions')
        .select('empreinte,auteur,groupe,posted_at')
        .in('empreinte', empreintes.slice(i, i + 150));
      if (error) throw error;
      (data || []).forEach(a => {
        if (!parEmpreinte.has(a.empreinte)) parEmpreinte.set(a.empreinte, []);
        parEmpreinte.get(a.empreinte).push(a);
      });
    }
  } catch (e) {
    console.error('[capture] parutions indisponibles :', e && e.message);
  }
  return parEmpreinte;
}

/* « Aussi posté par » : les AUTRES auteurs du même texte, dans l'ordre où
   ils l'ont posté. Si l'auteur affiché n'est pas le premier, on le dit :
   c'est le premier indice de qui est l'annonceur principal. */
function lignesApparitions(a) {
  const liste = capView.apparitions && capView.apparitions.get(a.empreinte);
  if (!liste || !liste.length) return '';
  const resume = window.SLCM_CAPTURE.resumerApparitions(liste);
  const moi = String(a.auteur || '').trim();
  const autres = resume.filter(r => r.auteur !== moi);
  const reposts = (resume.find(r => r.auteur === moi) || { fois: 1 }).fois - 1;
  if (!autres.length && !reposts) return '';
  const nom = auteur => {
    const c = confrereDeAuteur(auteur, capView.confreres);
    return escHtml(c ? c.name : auteur);
  };
  const morceaux = [];
  if (autres.length) {
    morceaux.push('Aussi posté par ' + autres.map(r =>
      `${nom(r.auteur)} <span class="item-meta">(${escHtml(formatDate(r.premiere))}${r.groupes.length ? ', ' + r.groupes.map(escHtml).join(', ') : ''}${r.fois > 1 ? ', ' + r.fois + ' fois' : ''})</span>`).join(' · '));
  }
  if (reposts) morceaux.push(`${nom(moi)} l’a reposté ${reposts} fois`);
  const premier = resume[0];
  const alerte = premier && premier.auteur !== moi && Date.parse(premier.premiere) < Date.parse(a.posted_at)
    ? `<div><strong>Posté d’abord par ${nom(premier.auteur)}</strong> <span class="item-meta">— dans les groupes importés</span></div>` : '';
  return `<div class="capture-apparitions">${alerte}<div class="item-meta">${morceaux.join(' — ')}</div></div>`;
}

async function showCaptures(force) {
  UI.showLoading();
  try {
    if (!capView.loaded || force) await chargerCaptures();
  } catch (e) {
    mainContent.innerHTML = `<h2>Annonces des groupes</h2>
      <div class="alert alert-warning">
        <strong>La table des annonces captées n’est pas lisible.</strong>
        <p>${escHtml(e.message || String(e))}</p>
        <p class="item-meta">Si la migration sql/16_annonces_captees.sql n’a pas encore été jouée, c’est la cause.</p>
      </div>
      <button onclick="showProperties()" class="ghost-btn">← Biens</button>`;
    return;
  }

  const orphelins = auteursOrphelins().length;
  const opt = (val, cur, label) => `<option value="${val}" ${cur === val ? 'selected' : ''}>${label}</option>`;
  mainContent.innerHTML = `
    <h2>Annonces des groupes</h2>
    <p class="item-meta">Tout ce qui circule dans les groupes de travail, publié ou non. Chaque semaine, exporte chaque groupe : WhatsApp → ⋮ Plus → Exporter la discussion → Sans médias, puis dépose les fichiers ici.</p>
    <div class="toolbar">
      <label for="capture-fichiers" class="btn btn-primary">Importer des exports</label>
      <button onclick="showPublicationLot()" class="ghost-btn" title="Créer les fiches des ventes et les publier sur selogercm.com">Publier les ventes sur le site</button>
      <button onclick="showBiensPro()" class="ghost-btn" title="Entrepôts, bureaux, boutiques, locaux commerciaux des 12 derniers mois">Biens pro</button>
      <button onclick="showCarteConfreres()" class="ghost-btn" title="Qui détient les biens, où, et qui ne fait que relayer">Carte des confrères</button>
      <input type="file" id="capture-fichiers" accept=".txt,text/plain" multiple hidden>
      <input type="search" id="cap-search" class="search-input" placeholder="Rechercher : quartier, type, confrère, mot du message…" value="${escAttr(capView.q)}">
      <select id="cap-rs" class="search-select">
        ${opt('', capView.rs, 'Vente et location')}${opt('sale', capView.rs, 'Vente')}${opt('rent', capView.rs, 'Location')}
      </select>
      <select id="cap-type" class="search-select">
        ${opt('', capView.type, 'Tous types')}${opt('pro', capView.type, 'Biens pro (entrepôts, bureaux, boutiques)')}${Object.keys(TYPE_FR).map(k => opt(k, capView.type, escHtml(TYPE_FR[k]))).join('')}
      </select>
      <input type="number" id="cap-prix" class="search-input" min="0" step="1000" placeholder="Prix max (FCFA)" value="${escAttr(capView.prixMax)}">
      <select id="cap-periode" class="search-select">
        ${opt('30', capView.periode, '30 derniers jours')}${opt('90', capView.periode, '3 derniers mois')}${opt('365', capView.periode, '12 derniers mois')}${opt('tout', capView.periode, 'Depuis le début')}
      </select>
      <select id="cap-statut" class="search-select">
        ${opt('offres', capView.statut, 'Offres')}${opt('fiches', capView.statut, 'Devenues fiches')}${opt('attente', capView.statut, 'À analyser')}${opt('ecartees', capView.statut, 'Écartées')}${opt('toutes', capView.statut, 'Tout')}
      </select>
      <button onclick="showCaptures(true)" class="ghost-btn" title="Recharger">↻</button>
      <button onclick="showProperties()" class="ghost-btn">← Biens</button>
    </div>
    <div id="capture-import"></div>
    <div id="capture-progress"></div>
    ${capView.attente ? `<div class="alert alert-warning">
      <strong>${capView.attente} annonce(s) attendent l’analyse.</strong>
      <button onclick="lancerAnalyse()" class="btn btn-primary">Analyser maintenant</button>
    </div>` : ''}
    ${orphelins ? `<div class="alert alert-match">
      <strong>${orphelins} auteur(s) à relier à un confrère.</strong> Relié une fois, un auteur l’est pour toutes ses annonces.
      <button onclick="showCaptureAuteurs()" class="ghost-btn">Relier</button>
    </div>` : ''}
    <p class="item-meta" id="cap-count"></p>
    <div class="list" id="cap-list"></div>`;

  const champ = document.getElementById('cap-search');
  let t = null;
  champ.addEventListener('input', () => {
    clearTimeout(t);
    t = setTimeout(() => { capView.q = champ.value; renderCaptures(); }, 180);
  });
  const prix = document.getElementById('cap-prix');
  prix.addEventListener('input', () => { capView.prixMax = prix.value; renderCaptures(); });
  ['rs', 'type'].forEach(k => {
    const s = document.getElementById('cap-' + k);
    s.addEventListener('change', () => { capView[k] = s.value; renderCaptures(); });
  });
  /* Période et statut filtrent CÔTÉ BASE : on recharge. */
  ['periode', 'statut'].forEach(k => {
    const s = document.getElementById('cap-' + k);
    s.addEventListener('change', () => { capView[k] = s.value; showCaptures(true); });
  });
  const fichiers = document.getElementById('capture-fichiers');
  fichiers.addEventListener('change', () => preparerImport([...fichiers.files]));

  renderCaptures();
}

function renderCaptures() {
  const liste = document.getElementById('cap-list');
  if (!liste) return;
  const mots = looseKey(capView.q).split(/\s+/).filter(Boolean);
  const max = Number(capView.prixMax) || 0;
  const rows = capView.rows.filter(a => {
    if (capView.rs && a.rent_sale !== capView.rs) return false;
    if (capView.type === 'pro' ? !estCaptePro(a) : (capView.type && a.type !== capView.type)) return false;
    if (max && !(a.price > 0 && a.price <= max)) return false;
    if (!mots.length) return true;
    const c = confrereDeAuteur(a.auteur, capView.confreres);
    const tout = looseKey([a.title, a.district, a.address, a.message, a.auteur, a.groupe,
      TYPE_FR[a.type], c && c.name].filter(Boolean).join(' '));
    return mots.every(m => tout.includes(m));
  });
  const compteur = document.getElementById('cap-count');
  if (compteur) compteur.textContent = rows.length + ' annonce(s)' + (rows.length > 300 ? ' — les 300 plus récentes affichées' : '');
  /* Rangées par quartier (06/11/2026), les quartiers les plus fournis
     d'abord, les plus récentes en tête de chaque quartier. */
  const groupes = new Map();
  rows.slice(0, 300).forEach(a => {
    const q = quartierEtSecteur(a).quartier || 'Quartier non précisé';
    const k = looseKey(q);
    if (!groupes.has(k)) groupes.set(k, { nom: q, annonces: [] });
    groupes.get(k).annonces.push(a);
  });
  const ordre = [...groupes.values()].sort((x, y) =>
    (x.nom === 'Quartier non précisé') - (y.nom === 'Quartier non précisé')
    || y.annonces.length - x.annonces.length || x.nom.localeCompare(y.nom, 'fr'));
  liste.innerHTML = rows.length
    ? ordre.map(g => `<h3 class="capture-quartier">${escHtml(g.nom)} <span class="item-meta">${g.annonces.length}</span></h3>`
        + g.annonces.map(captureCard).join('')).join('')
    : '<p>Aucune annonce pour ces critères.</p>';
}

/* Les clients dont une recherche active correspond à l'annonce. Même moteur
   que pour les biens du portefeuille et du site : match.js. */
function clientsInteresses(a) {
  if (!(a.statut === 'analysee' || a.statut === 'promue')) return [];
  if (!capView.demands.length && !capView.siteRecherches.length) return [];
  const annonce = captureVersListing(a);
  const noms = new Map(capView.clients.map(c => [c.id, c.name]));
  const clients = (window.SLCM_MATCH.demandsForListing(annonce, capView.demands, new Set()) || [])
    .map(h => noms.get(h.demand.client_id));
  /* Les demandes du site pas encore importées : signalées comme telles,
     pour que l'agent sache qu'il faut d'abord les importer. */
  const site = (window.SLCM_MATCH.demandsForListing(annonce, capView.siteRecherches, new Set()) || [])
    .map(h => h.demand._nom + ' (demande du site)');
  return [...new Set(clients.concat(site).filter(Boolean))];
}

/* Le numéro auquel écrire au sujet d'une annonce : celui du confrère s'il
   est relié, sinon l'auteur s'il est un numéro, sinon le numéro cité. */
function numeroAuteur(a, c) {
  if (c) return confrereWa(c);
  if (auteurEstNumero(a.auteur)) return normalizePhone(a.auteur);
  return normalizePhone((String(a.contact || '').match(PHONE_IN_TEXT) || [])[0]);
}

function titreCapture(a) {
  const m = String(a.message || '').replace(/\s+/g, ' ').trim();
  return a.title || (m.length > 80 ? m.slice(0, 80) + '…' : m);
}

function captureCard(a) {
  const c = confrereDeAuteur(a.auteur, capView.confreres);
  const qui = c
    ? escHtml(c.name) + (c.agency ? ' — ' + escHtml(c.agency) : '')
    : escHtml(a.auteur || 'Auteur inconnu') + ' <span class="item-meta">(à relier)</span>';
  const prix = a.price
    ? formatMoney(a.price) + ' FCFA' + (a.rent_sale === 'rent' ? ' / mois' : '')
    : (a.price_m2 ? formatMoney(a.price_m2) + ' FCFA le m²' : 'Prix non indiqué');
  const quoi = [
    a.rent_sale === 'rent' ? 'Location' : a.rent_sale === 'sale' ? 'Vente' : '',
    TYPE_FR[a.type] || '',
    a.surface_m2 ? formatMoney(a.surface_m2) + ' m²' : '',
    a.bedrooms ? a.bedrooms + ' ch.' : '',
    (() => { const qs = quartierEtSecteur(a); return qs.quartier ? qs.quartier + (qs.secteur ? ' (' + qs.secteur + ')' : '') : (a.address || ''); })()
  ].filter(Boolean).join(' · ');
  const interesses = clientsInteresses(a);
  const id = Number(a.id);

  const actions = [];
  if (numeroAuteur(a, c)) actions.push(`<button onclick="ecrireAuteur(${id})" class="ghost-btn" title="Demander si le bien est toujours disponible">${ICON_WHATSAPP} Confrère</button>`);
  if (a.statut === 'promue' && a.property_id) {
    actions.push(`<button onclick="editProperty(${Number(a.property_id)})" class="ghost-btn">Voir la fiche</button>`);
  } else if (a.statut === 'analysee') {
    actions.push(`<button onclick="promouvoirCapture(${id})" class="btn btn-primary">Créer la fiche</button>`);
    actions.push(`<button onclick="statutCapture(${id}, 'ecartee')" class="ghost-btn">Écarter</button>`);
  } else if (a.statut === 'ecartee' || a.statut === 'pas_un_bien') {
    actions.push(`<button onclick="statutCapture(${id}, 'analysee')" class="ghost-btn">Rétablir</button>`);
  } else {
    actions.push(`<button onclick="lancerAnalyse()" class="ghost-btn">Analyser</button>`);
  }

  return `<div class="list-item capture-card">
    <div><strong>${escHtml(titreCapture(a))}</strong> <span class="item-meta">${escHtml(CAPTURE_STATUT_FR[a.statut] || a.statut)}</span></div>
    <div>${escHtml(quoi)}${quoi ? ' · ' : ''}<strong>${escHtml(prix)}</strong></div>
    <div class="item-meta">${qui} · ${escHtml(formatDate(a.posted_at))}${a.groupe ? ' · ' + escHtml(a.groupe) : ''}</div>
    ${blocAnnonceur(a)}
    ${interesses.length ? `<div class="alert alert-match"><strong>Intéresse :</strong> ${interesses.map(escHtml).join(', ')}</div>` : ''}
    ${a.erreur ? `<div class="item-meta">Échec : ${escHtml(a.erreur)}</div>` : ''}
    <details class="capture-details"><summary class="item-meta">Message d’origine</summary><div class="capture-message">${escHtml(a.message)}</div></details>
    <div class="capture-actions">${actions.join(' ')}</div>
  </div>`;
}

function ecrireAuteur(id) {
  const a = capView.rows.find(r => r.id === id) || capView.recentes.find(r => r.id === id);
  if (!a) return;
  const c = confrereDeAuteur(a.auteur, capView.confreres);
  const msg = `Bonjour${c ? ' ' + c.name : ''}, au sujet de votre annonce du ${formatDate(a.posted_at)}`
    + `${a.groupe ? ' dans « ' + a.groupe + ' »' : ''} : « ${titreCapture(a)} ». Est-elle toujours disponible ?`;
  sendWhatsApp(numeroAuteur(a, c), msg);
}

async function statutCapture(id, statut) {
  const { error } = await supabaseClient.from('annonces_captees').update({ statut }).eq('id', id);
  if (error) { UI.handleError(error); return; }
  const a = capView.rows.find(r => r.id === id);
  if (a) a.statut = statut;
  renderCaptures();
  UI.toast(statut === 'ecartee' ? 'Annonce écartée.' : 'Annonce rétablie.', 'success');
}

/* Le formulaire de fiche habituel, pré-rempli. Le message d'origine part en
   description : la publication sur le site ne la recopie jamais (elle bâtit
   son texte depuis les champs), le contact du confrère n'en sort donc pas. */
function promouvoirCapture(id) {
  const a = capView.rows.find(r => r.id === id);
  if (!a) return;
  const c = confrereDeAuteur(a.auteur, capView.confreres);
  showPropertyForm(null, {
    title: a.title, type: a.type, price: a.price, address: a.address, district: a.district,
    rent_sale: a.rent_sale, bedrooms: a.bedrooms, surface_m2: a.surface_m2, price_m2: a.price_m2,
    furnished: a.furnished,
    description: [a.message, 'Vu dans « ' + (a.groupe || 'un groupe') + ' » le ' + formatDate(a.posted_at)].join('\n\n'),
    ...detecterEquipements(a.message),
    confrere_id: c ? c.id : null,
    _contact: c ? null : (a.contact || a.auteur || null),
    _manquant: a.manquant || []
  }, 'captures');
  captureEnCours = id;
}

/* ─────────────── Import ─────────────── */

/* Seuls les messages des CAPTURE_FRAICHEUR_JOURS derniers jours sont
   importés : un export porte tout l'historique du groupe (3 ans, 8 947
   offres pour SHINE IMMO au 01/12/2026), et une offre de plus de 60 jours
   n'est de toute façon ni proposée ni publiée. Le seuil est figé au dépôt
   des fichiers pour que l'aperçu et l'enregistrement comptent pareil. */
async function preparerImport(fichiers) {
  const zone = document.getElementById('capture-import');
  if (!zone || !fichiers.length) return;
  const depuis = new Date(Date.now() - CAPTURE_FRAICHEUR_JOURS * 86400000).toISOString();
  /* Les biens pro restent gardés 12 mois : rares, ils se louent lentement. */
  const depuisPro = new Date(Date.now() - CAPTURE_PRO_JOURS * 86400000).toISOString();
  const lus = [];
  for (const f of fichiers) {
    if (/\.zip$/i.test(f.name)) {
      lus.push({ nom: f.name, erreur: 'Archive .zip : ouvre-la et dépose le fichier .txt qu’elle contient.' });
      continue;
    }
    const texte = await f.text();
    const groupe = window.SLCM_CAPTURE.groupeDepuisFichier(f.name) || '';
    lus.push({ nom: f.name, texte, groupe, depuis, depuisPro, p: window.SLCM_CAPTURE.preparer(texte, groupe, depuis, depuisPro) });
  }
  capView.import = lus;

  const offres = lus.reduce((s, l) => s + (l.p ? l.p.annonces.length : 0), 0);
  zone.innerHTML = `<div class="alert alert-match">
    <strong>${lus.length} fichier(s) lu(s), ${offres} offre(s) probable(s) depuis le ${escHtml(formatDate(depuis))}.</strong>
    <p class="item-meta">Vérifie le nom de chaque groupe : il accompagne chaque annonce. Les annonces déjà importées ne seront ni recréées ni réanalysées. Les messages de plus de ${CAPTURE_FRAICHEUR_JOURS} jours sont laissés de côté.</p>
    ${lus.map((l, i) => l.p ? `<div class="form-group">
      <label for="cap-groupe-${i}">${escHtml(l.nom)} — ${l.p.total - l.p.anciens} message(s) récent(s), ${l.p.annonces.length} offre(s) probable(s), ${l.p.ignores} écarté(s)${l.p.prosAnciens ? ` (dont ${l.p.prosAnciens} bien(s) pro de moins de 12 mois)` : ''}${l.p.anciens ? ` · ${l.p.anciens} plus ancien(s) ignoré(s)` : ''}</label>
      <input type="text" id="cap-groupe-${i}" value="${escAttr(l.groupe)}" placeholder="Nom du groupe">
    </div>` : `<p><strong>${escHtml(l.nom)}</strong> — ${escHtml(l.erreur)}</p>`).join('')}
    <div class="alert-actions">
      <button onclick="enregistrerImport()" class="btn btn-primary" id="cap-import-go" ${offres ? '' : 'disabled'}>Enregistrer et analyser</button>
      <button onclick="annulerImport()" class="ghost-btn">Annuler</button>
    </div>
  </div>`;
}

function annulerImport() {
  capView.import = null;
  const zone = document.getElementById('capture-import');
  if (zone) zone.innerHTML = '';
}

/* Chaque parution d'une annonce : qui l'a postée, où, quand (sql/29).
   Y compris les reprises du même texte par d'autres confrères, que la
   table des annonces ne garde pas (une ligne par empreinte). Sans erreur
   bloquante : si la migration 29 n'est pas jouée, les annonces sont déjà
   enregistrées — seule la trace des reprises manque, on le dit. */
async function enregistrerApparitions(apparitions) {
  try {
    for (let i = 0; i < apparitions.length; i += 300) {
      const { error } = await supabaseClient.from('annonce_apparitions')
        .upsert(apparitions.slice(i, i + 300), { onConflict: 'empreinte,auteur,groupe,posted_at', ignoreDuplicates: true });
      if (error) throw error;
    }
    return true;
  } catch (e) {
    console.error('[capture] apparitions non enregistrées :', e && e.message);
    UI.toast('Annonces enregistrées, mais pas la liste de qui les a postées (migration sql/29 jouée ?).', 'warning', 8000);
    return false;
  }
}

async function enregistrerImport() {
  const lus = capView.import || [];
  const bouton = document.getElementById('cap-import-go');
  if (bouton) { bouton.disabled = true; bouton.textContent = 'Enregistrement…'; }

  /* Toutes les annonces de tous les fichiers, une par empreinte : le même
     bien posté dans deux groupes garde sa PREMIÈRE parution. */
  const parEmpreinte = new Map();
  const apparitions = [];
  let lusTotal = 0;
  lus.forEach((l, i) => {
    if (!l.p) return;
    const champ = document.getElementById('cap-groupe-' + i);
    const groupe = (champ && champ.value.trim()) || null;
    const p = window.SLCM_CAPTURE.preparer(l.texte, groupe, l.depuis, l.depuisPro);
    lusTotal += p.total - p.anciens;
    apparitions.push(...p.apparitions);
    p.annonces.forEach(a => {
      const deja = parEmpreinte.get(a.empreinte);
      if (!deja || (a.posted_at && (!deja.posted_at || a.posted_at < deja.posted_at))) parEmpreinte.set(a.empreinte, a);
    });
  });
  const toutes = [...parEmpreinte.values()];

  try {
    /* Ce que la base connaît déjà. Par tranches : la liste voyage dans l'URL. */
    const connues = new Set();
    for (let i = 0; i < toutes.length; i += 150) {
      const { data, error } = await supabaseClient.from('annonces_captees').select('empreinte')
        .in('empreinte', toutes.slice(i, i + 150).map(a => a.empreinte));
      if (error) throw error;
      (data || []).forEach(r => connues.add(r.empreinte));
    }
    const nouvelles = toutes.filter(a => !connues.has(a.empreinte));
    /* L'index unique de la base reste le vrai garde-fou : deux imports
       simultanés ne créeraient pas de doublon pour autant. */
    for (let i = 0; i < nouvelles.length; i += 200) {
      const { error } = await supabaseClient.from('annonces_captees')
        .upsert(nouvelles.slice(i, i + 200), { onConflict: 'empreinte', ignoreDuplicates: true });
      if (error) throw error;
    }
    await enregistrerApparitions(apparitions);

    capView.import = null;
    UI.toast(`${lusTotal} message(s) lu(s) : ${toutes.length} offre(s) probable(s), dont ${toutes.length - nouvelles.length} déjà connue(s) et ${nouvelles.length} nouvelle(s).`, 'success', 8000);
    capView.loaded = false;
    if (nouvelles.length) await lancerAnalyse();
    else showCaptures(true);
  } catch (e) {
    UI.handleError(e);
    if (bouton) { bouton.disabled = false; bouton.textContent = 'Enregistrer et analyser'; }
  }
}

/* ─────────────── Analyse, par paquets ───────────────

   Les annonces sont d'abord ENREGISTRÉES (« à analyser »), puis analysées.
   Une coupure réseau au milieu ne perd donc rien : le bandeau « attendent
   l'analyse » permet de reprendre où on en était. */

function arreterAnalyse() {
  capView.stop = true;
}

async function lancerAnalyse() {
  if (capView.enCours) return;
  capView.enCours = true;
  capView.stop = false;
  const zone = () => document.getElementById('capture-progress');
  const afficher = (html) => { const z = zone(); if (z) z.innerHTML = html; };

  let faits = 0, offres = 0, jetonsEntree = 0, jetonsSortie = 0, echecsDeSuite = 0;
  const analysees = new Set();
  try {
    /* Un nouvel essai pour les échecs précédents : une panne passagère ne
       doit pas condamner une annonce. */
    await supabaseClient.from('annonces_captees').update({ statut: 'a_analyser', erreur: null }).eq('statut', 'erreur');
    const total = await compterAttente();

    while (!capView.stop) {
      const { data: paquet, error } = await supabaseClient.from('annonces_captees')
        .select('id,message').eq('statut', 'a_analyser').order('id').limit(CAPTURE_PAQUET);
      if (error) throw error;
      if (!paquet || !paquet.length) break;

      afficher(`<div class="alert alert-match"><strong>Analyse : ${faits} / ${total}</strong> — ${offres} offre(s) reconnue(s).
        <button onclick="arreterAnalyse()" class="ghost-btn">Arrêter</button></div>`);

      let rep;
      try {
        rep = await callFunction('capture-annonces', {
          messages: paquet.map(p => ({ id: p.id, texte: String(p.message).slice(0, 4000) }))
        });
        echecsDeSuite = 0;
      } catch (e) {
        await Promise.all(paquet.map(p => supabaseClient.from('annonces_captees')
          .update({ statut: 'erreur', erreur: String(e.message || e).slice(0, 300) }).eq('id', p.id)));
        faits += paquet.length;
        /* Deux paquets de suite en échec : ce n'est plus un accident, on
           s'arrête plutôt que de marquer tout le reste en échec. */
        if (++echecsDeSuite >= 2) throw e;
        continue;
      }

      if (rep && rep.usage) {
        jetonsEntree += rep.usage.input_tokens || 0;
        jetonsSortie += rep.usage.output_tokens || 0;
      }
      const parId = new Map(((rep && rep.resultats) || []).map(r => [Number(r.id), r]));
      await Promise.all(paquet.map(p => {
        const r = parId.get(Number(p.id));
        /* Un message sans résultat repasserait au paquet suivant, encore et
           encore : il est marqué en échec, la boucle avance toujours. */
        const maj = !r || r.erreur ? { statut: 'erreur', erreur: (r && r.erreur) || 'sans_resultat' }
          : !r.bien ? { statut: 'pas_un_bien' }
          : { statut: 'analysee', erreur: null, ...champsCapture(r.bien) };
        if (maj.statut === 'analysee') { offres++; analysees.add(p.id); }
        return supabaseClient.from('annonces_captees').update(maj).eq('id', p.id);
      }));
      faits += paquet.length;
    }

    const cout = jetonsEntree * CAPTURE_PRIX_ENTREE + jetonsSortie * CAPTURE_PRIX_SORTIE;
    UI.toast(`${capView.stop ? 'Analyse arrêtée' : 'Analyse terminée'} : ${offres} offre(s) sur ${faits} message(s) — coût ≈ ${cout.toFixed(3)} $.`, 'success', 8000);
  } catch (e) {
    UI.handleError(e);
  } finally {
    capView.enCours = false;
    capView.loaded = false;
    if (zone()) {
      await showCaptures(true);
      /* Le moment où une correspondance a le plus de valeur : l'offre vient
         d'arriver. On le dit tout de suite, sans attendre qu'on la cherche. */
      const touchees = capView.rows.filter(a => analysees.has(a.id) && clientsInteresses(a).length);
      if (touchees.length) {
        UI.toast(`${touchees.length} nouvelle(s) offre(s) répondent à une demande — repère « Intéresse » sur la carte.`, 'success', 10000);
      }
    }
  }
}

/* ─────────────── Publication en lot sur le site (06/11/2026) ───────────────

   Les ventes captées dans les groupes vivaient dans le CRM, que Google ne
   voit pas. Publiées sur selogercm.com, elles nourrissent les pages de vente.

   Chaque annonce choisie devient d'abord une FICHE reliée à son confrère :
   c'est ce qui lui donne sa référence CF26-DLA-…, celle que le client cite
   et que le CRM sait ramener au confrère. Puis le générateur de visuels la
   publie (visuel-terrain…?lot=…), avec une affiche d'illustration. */

const LOT_MAX = 20;   /* un lot raisonnable : Google se méfie des rafales de pages semblables */
/* En dessous, un montant de VENTE n'est pas un prix : c'est un frais
   (signature, dossier) ou un prix au m² mal rangé — constaté le 06/11/2026
   sur un terrain de 250 m² à Lendi publié à « 300 000 FCFA ». Même seuil
   que capture-annonces (PRIX_VENTE_MIN). */
const PRIX_VENTE_MIN = 1000000;

/* Le prix qu'on peut afficher pour une vente captée, ou null. Choix de
   l'utilisateur (06/11/2026) : un prix absent ou douteux part en « prix sur
   demande », jamais avec un faux montant — et l'annonce n'est pas écartée. */
function prixPubliable(a) {
  const p = Number(a.price);
  if (!(p >= PRIX_VENTE_MIN)) return null;
  if ((a.manquant || []).includes('prix_douteux')) return null;
  return p;
}

/* Pourquoi une vente ne peut pas partir, ou null si elle le peut. Pure.
   `quartiers` : la liste du site ; `portefeuille` : les fiches existantes. */
function raisonNonPubliable(a, quartiers, portefeuille) {
  if (a.statut !== 'analysee') return 'déjà une fiche';
  if (a.rent_sale !== 'sale') return 'pas une vente';
  if (!a.type) return 'type inconnu';
  if (a.type === 'plots-of-land' && !(Number(a.surface_m2) > 0)) return 'terrain sans surface';
  const qs = quartierEtSecteur(a);
  if (!qs.quartier) return 'sans quartier';
  const q = quartierDeLaListe(quartiers, qs.quartier);
  if (!q) return 'quartier inconnu du site';
  if (similarProperties({ id: null, district: q, surface_m2: a.surface_m2, price: a.price, price_m2: a.price_m2 }, portefeuille).length) {
    return 'déjà au portefeuille';
  }
  return null;
}

/* Les ventes publiables, une par bien (le même terrain posté par deux
   confrères n'est gardé qu'une fois), et les refus comptés par raison. Pure. */
function trierPourPublication(captures, quartiers, portefeuille) {
  const publiables = [], refus = {}, inconnus = {};
  const vus = new Set();
  (captures || []).forEach(a => {
    const r = raisonNonPubliable(a, quartiers, portefeuille);
    if (r) {
      refus[r] = (refus[r] || 0) + 1;
      if (r === 'quartier inconnu du site') {
        const nom = String(quartierEtSecteur(a).quartier).trim();
        const k = looseKey(nom);
        inconnus[k] = inconnus[k] || { nom, n: 0 };
        inconnus[k].n++;
      }
      return;
    }
    const q = quartierDeLaListe(quartiers, quartierEtSecteur(a).quartier);
    const cle = [looseKey(q), Number(a.surface_m2) || '', prixPubliable(a) || ''].join('|');
    if (vus.has(cle)) { refus['même bien, autre confrère'] = (refus['même bien, autre confrère'] || 0) + 1; return; }
    vus.add(cle);
    publiables.push(Object.assign({}, a, { _quartier: q }));
  });
  marquerDoublonsProbables(publiables, portefeuille);
  return { publiables, refus, inconnus: Object.values(inconnus).sort((x, y) => y.n - x.n) };
}

/* Doublons PROBABLES (08/11/2026). Le même terrain circule chez plusieurs
   confrères à des prix différents — constaté à Akwa : 806 m² au marché
   Congo, à 900 et à 725,4 millions, publiés deux fois dans le même lot.
   Le contrôle exact (quartier + surface + prix) ne pouvait pas le voir.

   Même quartier ET même surface suffisent donc à SIGNALER : dans le lot,
   l'offre la moins chère reste cochée (choix de l'utilisateur), les autres
   sont décochées avec la raison ; une offre qui ressemble à une fiche du
   portefeuille l'est aussi. Rien n'est écarté d'office : des lots de
   500 m² identiques existent dans un même morcellement, l'agent tranche. */
function marquerDoublonsProbables(publiables, portefeuille) {
  const cle = (quartier, surface) => Number(surface) > 0 ? looseKey(quartier) + '|' + Number(surface) : null;
  const groupes = new Map();
  publiables.forEach(a => {
    const k = cle(a._quartier, a.surface_m2);
    if (!k) return;
    if (!groupes.has(k)) groupes.set(k, []);
    groupes.get(k).push(a);
  });
  groupes.forEach(liste => {
    if (liste.length < 2) return;
    /* La moins chère d'abord ; un prix sur demande passe après les prix connus. */
    liste.sort((x, y) => (prixPubliable(x) || Infinity) - (prixPubliable(y) || Infinity));
    liste.slice(1).forEach(a => {
      a._doublon = 'même quartier et même surface qu’une offre moins chère du lot ('
        + (prixPubliable(liste[0]) ? formatMoney(prixPubliable(liste[0])) + ' FCFA' : 'prix sur demande') + ')';
    });
  });
  const fiches = new Map();
  (portefeuille || []).forEach(p => {
    const k = cle(p.district, p.surface_m2);
    if (k && !fiches.has(k)) fiches.set(k, p);
  });
  publiables.forEach(a => {
    const f = fiches.get(cle(a._quartier, a.surface_m2));
    if (f && !a._doublon) a._doublon = 'même quartier et même surface que la fiche ' + (f.code || '#' + f.id);
  });
  /* Les doublons probables en fin de liste : les cases cochées d'office
     (les LOT_MAX premières) restent des offres sans soupçon. */
  publiables.sort((x, y) => (!!x._doublon) - (!!y._doublon));
  return publiables;
}

async function showPublicationLot() {
  UI.showLoading();
  let tri;
  try {
    const [recentes, quartiers, portefeuille, confreres] = await Promise.all([
      chargerCapturesRecentes(), quartiersSite(), getAll('properties'), getAll('confreres')
    ]);
    capView.confreres = confreres;
    tri = trierPourPublication(recentes.filter(a => a.rent_sale === 'sale'), quartiers, portefeuille);
  } catch (e) {
    UI.handleError(e);
    return showCaptures();
  }
  capView.lot = tri.publiables;

  const ligne = (a, i) => {
    const c = confrereDeAuteur(a.auteur, capView.confreres);
    return `<label class="list-item capture-card">
      <div><input type="checkbox" class="lot-choix" value="${Number(a.id)}" ${i < LOT_MAX && !a._doublon ? 'checked' : ''}>
        <strong>${escHtml(titreCapture(a))}</strong></div>
      ${a._doublon ? `<div class="item-meta"><strong>Doublon probable</strong> : ${escHtml(a._doublon)}. Décochée — coche-la si ce n’est pas le même terrain.</div>` : ''}
      <div class="item-meta">${escHtml(TYPE_FR[a.type] || a.type)} · ${escHtml(a._quartier)}${a.surface_m2 ? ' · ' + formatMoney(a.surface_m2) + ' m²' : ''} · <strong>${prixPubliable(a) ? escHtml(formatMoney(prixPubliable(a))) + ' FCFA' : 'Prix sur demande'}</strong></div>
      <div class="item-meta">${escHtml(c ? c.name : (a.auteur || 'auteur inconnu') + ' (confrère créé à la publication)')} · ${escHtml(formatDate(a.posted_at))}${a.groupe ? ' · ' + escHtml(a.groupe) : ''}</div>
    </label>`;
  };
  const refus = Object.entries(tri.refus);
  mainContent.innerHTML = `
    <h2>Publier les ventes sur le site</h2>
    <p class="item-meta">Chaque vente cochée devient une fiche reliée à son confrère (référence CF26-DLA-…), puis part sur selogercm.com pour 30 jours avec une affiche d’illustration. Le contact affiché est celui de l’agence. Au plus ${LOT_MAX} par lot.</p>
    <div class="toolbar">
      <button onclick="creerFichesEtPublier()" class="btn btn-primary" ${tri.publiables.length ? '' : 'disabled'}>Créer les fiches et publier</button>
      <button onclick="showCaptures()" class="ghost-btn">← Annonces des groupes</button>
    </div>
    ${tri.inconnus.length ? `<div class="alert alert-warning">
      <strong>${tri.inconnus.length} quartier(s) inconnu(s) du site</strong> — leurs ventes ne peuvent pas partir tant qu’ils n’y sont pas ajoutés :
      <p>${tri.inconnus.map(q => escHtml(q.nom) + ' (' + q.n + ')').join(', ')}</p>
    </div>` : ''}
    ${refus.length ? `<p class="item-meta">Écartées : ${refus.map(([r, n]) => escHtml(r) + ' ' + n).join(' · ')}.</p>` : ''}
    <p class="item-meta">${tri.publiables.length} vente(s) publiable(s), offres de moins de ${CAPTURE_FRAICHEUR_JOURS} jours.</p>
    <div class="list">${tri.publiables.length ? tri.publiables.map(ligne).join('') : '<p>Aucune vente publiable pour le moment.</p>'}</div>`;
}

async function creerFichesEtPublier() {
  const choix = [...document.querySelectorAll('.lot-choix')].filter(c => c.checked).map(c => Number(c.value));
  if (!choix.length) { UI.toast('Coche au moins une vente.', 'error'); return; }
  if (choix.length > LOT_MAX) { UI.toast(`Au plus ${LOT_MAX} par lot : décoche-en ${choix.length - LOT_MAX}.`, 'error'); return; }
  const ok = await UI.confirm(`Créer ${choix.length} fiche(s) et les publier sur selogercm.com pour 30 jours ?\n\nLe contact affiché sera celui de l’agence, jamais celui du confrère.`,
    { title: 'Publier en lot', confirmLabel: 'Créer et publier', cancelLabel: 'Annuler' });
  if (!ok) return;

  UI.showLoading();
  const fiches = [], echecs = [];
  for (const id of choix) {
    const a = capView.lot.find(x => x.id === id);
    if (!a) continue;
    try {
      /* Le confrère : retrouvé par l'auteur de l'export, sinon créé avec
         l'auteur comme alias — la référence sera alors bien « CF ». */
      let c = confrereDeAuteur(a.auteur, capView.confreres);
      if (!c) {
        const numero = auteurEstNumero(a.auteur);
        const { data, error } = await supabaseClient.from('confreres').insert([{
          name: numero ? 'Confrère ' + a.auteur : (a.auteur || 'Confrère inconnu'),
          phone: numero ? a.auteur : null, wa_alias: a.auteur || null
        }]).select();
        if (error) throw error;
        c = data[0];
        capView.confreres.push(c);
      }
      const { data, error } = await supabaseClient.from('properties').insert([{
        title: a.title || titreCapture(a), type: a.type, rent_sale: 'sale',
        /* Prix absent ou douteux : la fiche part en « sur demande ». Le
           prix au m² est gardé dans la fiche, la publication le tait. */
        price: prixPubliable(a), price_m2: a.price_m2, surface_m2: a.surface_m2,
        prix_sur_demande: !prixPubliable(a),
        /* Le secteur (« Denver ») rejoint l'adresse : il devient le repère
           de l'annonce publiée (« Bonamoussadi, Denver »). */
        district: a._quartier,
        /* Hors de Douala, la ville rejoint l'adresse : c'est elle que lit
           property_city_code (sql/13-14) pour la référence. Sans elle, une
           vente à Odza recevait un code CF26-DLA. */
        address: (() => {
          const parts = [quartierEtSecteur(a).secteur, a.address].filter((x, i, t) => x && t.indexOf(x) === i);
          const ville = villeDuQuartier(a._quartier);
          if (ville !== 'Douala' && !looseKey(parts.join(' ')).includes(looseKey(ville))) parts.push(ville);
          return parts.join(', ') || null;
        })(),
        bedrooms: a.bedrooms, furnished: a.furnished,
        status: 'available', confrere_id: c.id,
        description: [a.message, 'Vu dans « ' + (a.groupe || 'un groupe') + ' » le ' + formatDate(a.posted_at)].join('\n\n'),
        ...detecterEquipements(a.message)
      }]).select();
      if (error) throw error;
      const fiche = data[0];
      await supabaseClient.from('annonces_captees').update({ statut: 'promue', property_id: fiche.id }).eq('id', a.id);
      fiches.push(fiche.id);
    } catch (e) {
      echecs.push(titreCapture(a) + ' : ' + ((e && e.message) || e));
    }
  }
  propsView.loaded = false;
  capView.loaded = false;
  if (echecs.length) console.error('[publication lot]', echecs);
  if (!fiches.length) {
    UI.toast('Aucune fiche créée. ' + (echecs[0] || ''), 'error', 10000);
    return showPublicationLot();
  }
  if (echecs.length) UI.toast(`${echecs.length} fiche(s) non créée(s) — détail dans la console.`, 'error', 8000);
  /* Le générateur de visuels prend la suite : affiche, publication,
     rattachement, une fiche après l'autre. */
  window.location.href = 'visuel-terrain-bonapriso.html?lot=' + fiches.join(',');
}

/* ─────────────── Relier les auteurs ─────────────── */

/* Les auteurs sans confrère, du plus prolifique au moins. */
function auteursOrphelins() {
  const compte = new Map();
  capView.rows.forEach(a => {
    if (a.auteur && !confrereDeAuteur(a.auteur, capView.confreres)) compte.set(a.auteur, (compte.get(a.auteur) || 0) + 1);
  });
  return [...compte.entries()].sort((x, y) => y[1] - x[1]);
}

function showCaptureAuteurs() {
  const liste = auteursOrphelins();
  capView.orphelins = liste.map(x => x[0]);
  const options = capView.confreres.filter(c => c.active !== false)
    .map(c => `<option value="${Number(c.id)}">${escHtml(c.name)}${c.agency ? ' — ' + escHtml(c.agency) : ''}${c.phone ? ' · ' + escHtml(c.phone) : ''}</option>`).join('');
  mainContent.innerHTML = `
    <h2>Relier les auteurs aux confrères</h2>
    <p class="item-meta">L’export nomme chaque auteur comme ton téléphone le connaît : par son nom s’il est enregistré, sinon par son numéro. Relie-le une fois : toutes ses annonces, passées et futures, porteront le confrère.</p>
    <div class="toolbar"><button onclick="showCaptures()" class="ghost-btn">← Annonces des groupes</button></div>
    <div class="list">${liste.length ? liste.map(([auteur, n], i) => `<div class="list-item">
      <div><strong>${escHtml(auteur)}</strong> <span class="item-meta">${n} annonce(s)</span></div>
      <div class="capture-actions">
        <select id="cap-auteur-${i}" class="search-select"><option value="__new">Nouveau confrère</option>${options}</select>
        <button onclick="relierAuteur(${i})" class="btn btn-primary">Relier</button>
      </div>
    </div>`).join('') : '<p>Tous les auteurs sont reliés à un confrère.</p>'}</div>`;
}

async function relierAuteur(i) {
  const auteur = capView.orphelins[i];
  const sel = document.getElementById('cap-auteur-' + i);
  if (!auteur || !sel) return;
  const numero = auteurEstNumero(auteur);
  let error;
  if (sel.value === '__new') {
    ({ error } = await supabaseClient.from('confreres').insert([{
      name: numero ? 'Confrère ' + auteur : auteur,
      phone: numero ? auteur : null,
      wa_alias: auteur
    }]));
  } else {
    const c = capView.confreres.find(x => x.id === Number(sel.value));
    /* Un seul alias par confrère : en remplacer un se fait en connaissance. */
    if (c && c.wa_alias && c.wa_alias !== auteur) {
      const ok = await UI.confirm(`${c.name} est déjà relié à « ${c.wa_alias} ». Le relier plutôt à « ${auteur} » ?`,
        { title: 'Remplacer l’alias ?', confirmLabel: 'Remplacer', cancelLabel: 'Annuler' });
      if (!ok) return;
    }
    ({ error } = await supabaseClient.from('confreres').update({ wa_alias: auteur }).eq('id', Number(sel.value)));
  }
  if (error) { UI.handleError(error); return; }
  capView.confreres = await getAll('confreres');
  propsView.loaded = false;
  UI.toast(numero && sel.value === '__new'
    ? 'Confrère créé. Donne-lui son vrai nom depuis l’écran Confrères.'
    : 'Auteur relié.', 'success');
  showCaptureAuteurs();
}

async function saveProperty(id) {
  const property = {
    title: document.getElementById('property-title').value,
    address: document.getElementById('property-address').value,
    type: document.getElementById('property-type').value,
    /* Même règle que due_date : le prix est facultatif, et '' est refusé
       par une colonne numérique. numOrNull fait déjà exactement ça. */
    price: numOrNull('property-price'),
    surface_m2: numOrNull('property-surface'),
    price_m2: numOrNull('property-price-m2'),
    prix_sur_demande: document.getElementById('property-prix-demande').checked,
    status: document.getElementById('property-status').value,
    description: document.getElementById('property-description').value,

    /* Ce que le rapprochement exige. Sans transaction, un bien reste
       invisible aux recherches — c'est le premier critère bloquant. */
    district: document.getElementById('property-district').value || null,
    rent_sale: document.getElementById('property-rentsale').value || null,
    bedrooms: numOrNull('property-bedrooms'),
    furnished: document.getElementById('property-furnished').checked ? true : null,
    /* Équipements (sql/15) : coché → true, sinon null (non renseigné). */
    ...Object.fromEntries(EQUIPEMENTS.map(e => {
      const c = document.querySelector(`.property-equip[value="${e.k}"]`);
      return [e.k, c && c.checked ? true : null];
    }))
  };

  try {
    /* L'origine du bien (sql/12). Résolue avant l'écriture : un nouveau
       confrère doit exister pour qu'on puisse y pointer. */
    /* Même terrain, autre confrère ? Seulement à la création. */
    if (!id) {
      const tous = await getAll('properties');
      const jumeaux = similarProperties(property, tous);
      if (jumeaux.length) {
        const conf = new Map((await getAll('confreres')).map(c => [c.id, c.name]));
        const liste = jumeaux.slice(0, 3).map(o => (o.code || '#' + o.id) + ' « ' + (o.title || 'sans titre') + ' »'
          + (o.confrere_id && conf.get(o.confrere_id) ? ' via ' + conf.get(o.confrere_id) : '')).join(', ');
        const continuer = await UI.confirm(
          'Ce bien ressemble à ' + liste + ' : même quartier, même surface, même prix.'
          + '\n\nUn terrain circule souvent chez plusieurs confrères. Le publier deux fois, '
          + 'c\'est deux codes pour un seul bien.',
          { title: 'Bien déjà connu ?', confirmLabel: 'Créer quand même', cancelLabel: 'Revenir à la saisie' });
        if (!continuer) return;
      }
    }

    const confrereId = await resolveConfrere();
    if (confrereId === undefined) return;
    property.confrere_id = confrereId;
    property.confrere_ref = document.getElementById('property-confrere-ref').value.trim() || null;
    property.commission = document.getElementById('property-commission').value.trim() || null;

    const { data, error } = id
      ? await supabaseClient.from('properties').update(property).eq('id', id).select()
      : await supabaseClient.from('properties').insert([property]).select();
    if (error) throw error;

    /* Fiche née d'une annonce captée (sql/16) : on relie les deux, pour que
       l'annonce affiche « Fiche créée » et ne soit pas proposée deux fois.
       Un échec ici ne défait pas la fiche, qui est l'essentiel. */
    if (!id && captureEnCours && data && data[0]) {
      const capId = captureEnCours;
      captureEnCours = null;
      const lien = await supabaseClient.from('annonces_captees')
        .update({ statut: 'promue', property_id: data[0].id }).eq('id', capId);
      if (lien.error) console.error('[capture] lien fiche impossible :', lien.error.message);
      const r = capView.rows.find(x => x.id === capId);
      if (r && !lien.error) { r.statut = 'promue'; r.property_id = data[0].id; }
    }
    if (!id && data && data[0]) await relierVeille(data[0].id);

    rememberChoice('property-type', property.type);
    rememberChoice('property-status', property.status);
    propsView.loaded = false;   /* le code public vient d'être attribué par la base */
    showProperties();
    if (data && data[0] && data[0].code && !id) UI.toast('Bien enregistré — code public ' + data[0].code, 'success');

    /* Une fiche interne peut désormais trouver preneur : on le dit tout de
       suite. Les fiches rattachées à une annonce sont déjà couvertes par
       l'annonce elle-même, les alerter deux fois serait du bruit. */
    if (data && data[0] && !data[0].listing_id) alertClientsForListing(asListing(data[0]));
  } catch (error) {
    console.error('Erreur lors de l\'enregistrement de la propriété:', error);
    UI.handleError(error);
  }
}

async function showActivities() {
  UI.showLoading();
  const activities = await getAll('activities');
  mainContent.innerHTML = `
    <h2>Journal d'activités</h2>
    <button onclick="showActivityForm()" class="btn btn-primary">Ajouter Activité</button>
    <div class="list">
      ${activities.length ? activities.map(a => `<div class="list-item">
        <div><strong>${getActivityLabel(a.type)}</strong> — ${escHtml(a.notes)}
          ${a.outcome ? `<span class="src-badge ${a.outcome === 'failed' || a.outcome === 'no_show' ? 'src-crm' : 'src-site'}">${escHtml(outcomeLabel(a.outcome))}</span>` : ''}</div>
        <div class="item-meta">${formatDate(a.date)}</div>
        <div class="item-meta">${hasOpenFollowUp(a)
          ? 'À faire : ' + escHtml(a.next_step) + (a.next_date ? ' — ' + formatDate(a.next_date) : '')
          : (a.next_step ? 'Suite faite' : '')}</div>
        <div>
          ${hasOpenFollowUp(a) ? `<button onclick="closeFollowUp(${Number(a.id)})" class="ghost-btn">Fait</button>` : ''}
          <button onclick="editActivity(${Number(a.id)})" class="edit-btn" title="Modifier">${ICON_EDIT}</button>
        </div>
      </div>`).join('') : '<p class="item-meta">Aucune activité pour le moment.</p>'}
    </div>
  `;
}

/* ═══════════════ SAISIE CONTEXTUELLE ═══════════════

   Les six formulaires du CRM étaient tous « globaux » : pour noter une visite
   chez Marthe, il fallait aller dans Activités puis retrouver Marthe dans une
   liste de vingt noms — alors qu'on venait de sa fiche, et que le CRM savait
   donc déjà de qui on parlait. C'était la vraie répétition de la saisie, plus
   que le fait de retaper des mots.

   Les formulaires acceptent désormais un second argument :
     · `draft`  les valeurs de départ d'un NOUVEL enregistrement
     · `back`   l'écran où revenir après l'enregistrement, pour ne pas
                éjecter l'agent de la liste qu'il était en train de parcourir

   Le premier argument garde son rôle : un objet = modification, null = création. */

function showActivityForm(activity = null, draft = null, back = null) {
  const v = activity || draft || {};
  const editing = !!activity;
  const defType = v.type || (editing ? '' : lastChoice('activity-type', 'call'));
  /* La suite par défaut ne s'applique qu'à une création : en modification,
     elle remplacerait ce qui a été écrit par une habitude. */
  const defSuite = editing ? { next_step: '', next_date: '' } : suiteParDefaut(defType, dateLocale());
  const nextStep = v.next_step || defSuite.next_step;
  const nextDate = v.next_date || (v.next_step ? '' : defSuite.next_date);
  mainContent.innerHTML = `
    <h2>${editing ? 'Modifier' : 'Ajouter'} une activité</h2>
    <form id="activity-form">
      <div class="form-group">
        <label>Type:</label>
        <select id="activity-type">
          <option value="call" ${defType === 'call' ? 'selected' : ''}>Appel</option>
          <option value="meeting" ${defType === 'meeting' ? 'selected' : ''}>Rendez-vous</option>
          <option value="email" ${defType === 'email' ? 'selected' : ''}>Email</option>
          <option value="visit" ${defType === 'visit' ? 'selected' : ''}>Visite</option>
          <option value="whatsapp" ${defType === 'whatsapp' ? 'selected' : ''}>WhatsApp</option>
        </select>
      </div>
      <div class="form-group">
        <label>Client (optionnel):</label>
        <select id="activity-client">
          <option value="">Aucun</option>
          <!-- Options will be populated -->
        </select>
      </div>
      <div class="form-group">
        <label>Propriété (optionnel):</label>
        <select id="activity-property">
          <option value="">Aucune</option>
          <!-- Options will be populated -->
        </select>
      </div>
      <div class="form-group">
        <label>Notes:</label>
        <textarea id="activity-notes" required>${escHtml(v.notes || '')}</textarea>
      </div>
      <div class="form-group">
        <label>Date:</label>
        <input type="date" id="activity-date" value="${escAttr(v.date || dateLocale())}" required>
      </div>
      <fieldset class="demand-block">
        <legend>Suite <span class="item-meta">— ce que le CRM doit retenir</span></legend>
        <div class="form-group">
          <label>Issue:</label>
          <select id="activity-outcome">
            <option value="">Non renseignée</option>
            ${Object.keys(OUTCOME_FR).map(o => `<option value="${escAttr(o)}" ${v.outcome === o ? 'selected' : ''}>${OUTCOME_FR[o]}</option>`).join('')}
          </select>
        </div>
        ${champsSuite('activity', defType, nextStep, nextDate)}
      </fieldset>
      <button type="submit" class="btn btn-primary">${editing ? 'Enregistrer' : 'Ajouter'}</button>
      <button type="button" onclick="${back === 'clients' ? 'showClients()' : back === 'properties' ? 'showProperties()' : back === 'aujourdhui' ? 'showAujourdhui()' : 'showActivities()'}" class="btn btn-outline">Annuler</button>
    </form>
  `;

  // Options + sélection courante, posées ensemble une fois les données là
  populateSelect('activity-client', 'clients', 'name', v.client_id);
  populateSelect('activity-property', 'properties', 'title', v.property_id);

  const typeEl = document.getElementById('activity-type');
  cablerSuite('activity', () => typeEl.value, editing, (f) => typeEl.addEventListener('change', f));

  document.getElementById('activity-form').addEventListener('submit', (e) => {
    e.preventDefault();
    saveActivity(editing ? activity.id : null, back);
  });
}

async function saveActivity(id, back) {
  const activity = {
    type: document.getElementById('activity-type').value,
    client_id: document.getElementById('activity-client').value || null,
    property_id: document.getElementById('activity-property').value || null,
    notes: document.getElementById('activity-notes').value,
    date: document.getElementById('activity-date').value,
    outcome: document.getElementById('activity-outcome').value || null,
    next_step: document.getElementById('activity-next-step').value || null,
    /* Une date sans rien à faire n'a pas de sens : on ne la garde pas. */
    next_date: document.getElementById('activity-next-step').value
      ? (document.getElementById('activity-next-date').value || null) : null
  };

  /* La case n'est pas stockée : elle autorise l'absence de suite, rien de
     plus. Cochée, elle l'emporte sur ce que les champs grisés contiennent. */
  const aucuneSuite = suiteRequise(activity.type)
    && !!document.getElementById('activity-no-suite').checked;
  if (aucuneSuite) { activity.next_step = null; activity.next_date = null; }
  const manque = verifierSuite(activity, aucuneSuite);
  if (manque) {
    UI.toast(manque, 'error');
    document.getElementById(activity.next_step ? 'activity-next-date' : 'activity-next-step').focus();
    return;
  }

  try {
    if (id) {
      const { error } = await supabaseClient.from('activities').update(activity).eq('id', id);
      if (error) throw error;
    } else {
      const { error } = await supabaseClient.from('activities').insert([activity]);
      if (error) throw error;
    }
    rememberChoice('activity-type', activity.type);
    returnTo(back, showActivities);
  } catch (error) {
    console.error('Erreur lors de l\'enregistrement de l\'activité:', error);
    UI.handleError(error);
  }
}

async function editActivity(id, back) {
  const activity = await getById('activities', id);
  if (!activity) {
    UI.toast('Activité non trouvée', 'error');
    return;
  }
  showActivityForm(activity, null, back || null);
}

async function showTasks() {
  UI.showLoading();
  const tasks = await getAll('tasks');
  mainContent.innerHTML = `
    <h2>Tâches</h2>
    <button onclick="showTaskForm()" class="btn btn-primary">Ajouter Tâche</button>
    <div class="list">
      ${tasks.length ? tasks.map(t => `<div class="list-item">
        <div><strong>${escHtml(t.title)}</strong> — ${getTaskStatusLabel(t.status)}</div>
        <div class="item-meta">${t.due_date ? 'Échéance ' + formatDate(t.due_date) : 'Sans échéance'} · créée le ${formatDate(t.created_at)}</div>
        <div><button onclick="editTask(${Number(t.id)})" class="edit-btn" title="Modifier">${ICON_EDIT}</button></div>
      </div>`).join('') : '<p class="item-meta">Aucune tâche pour le moment.</p>'}
    </div>
  `;
}

function showTaskForm(task = null) {
  mainContent.innerHTML = `
    <h2>${task ? 'Modifier' : 'Ajouter'} Tâche</h2>
    <form id="task-form">
      <div class="form-group">
        <label>Titre:</label>
        <input type="text" id="task-title" value="${escAttr((task && task.title) || '')}" required>
      </div>
      <div class="form-group">
        <label>Description:</label>
        <textarea id="task-description">${escHtml((task && task.description) || '')}</textarea>
      </div>
      <div class="form-group">
        <label>Date d'échéance:</label>
        <input type="date" id="task-due-date" value="${escAttr((task && task.due_date) || '')}">
      </div>
      <div class="form-group">
        <label>Statut:</label>
        <select id="task-status">
          <option value="pending" ${task && task.status === 'pending' ? 'selected' : ''}>En attente</option>
          <option value="completed" ${task && task.status === 'completed' ? 'selected' : ''}>Terminée</option>
        </select>
      </div>
      <button type="submit" class="btn btn-primary">${task ? 'Modifier' : 'Ajouter'}</button>
      <button type="button" onclick="showTasks()" class="btn btn-outline">Annuler</button>
    </form>
  `;

  document.getElementById('task-form').addEventListener('submit', (e) => {
    e.preventDefault();
    saveTask(task ? task.id : null);
  });
}

async function saveTask(id) {
  const task = {
    title: document.getElementById('task-title').value,
    description: document.getElementById('task-description').value,
    /* La date est facultative. Envoyer '' à une colonne `date` fait échouer
       tout l'enregistrement côté PostgreSQL ; c'est null qu'il attend. */
    due_date: document.getElementById('task-due-date').value || null,
    status: document.getElementById('task-status').value
  };

  try {
    if (id) {
      const { error } = await supabaseClient.from('tasks').update(task).eq('id', id);
      if (error) throw error;
    } else {
      const { error } = await supabaseClient.from('tasks').insert([task]);
      if (error) throw error;
    }
    showTasks();
  } catch (error) {
    console.error('Erreur lors de l\'enregistrement de la tâche:', error);
    UI.handleError(error);
  }
}

function displayError(message) {
  mainContent.innerHTML = `
    <div class="card">
      <h2>Erreur</h2>
      <p>${message}</p>
      <p>Vérifiez que les tables Supabase existent et que la clé est correcte.</p>
    </div>
  `;
}

// Pipeline de vente
async function showPipeline() {
  UI.showLoading();
  const clients = await getAll('clients');
  
  const stages = ['nouvelle demande', 'visite', 'négociation', 'signé'];
  const stageTitles = {
    'nouvelle demande': 'Nouvelles demandes',
    'visite': 'Visites',
    'négociation': 'Négociation',
    'signé': 'Signés'
  };

  // Grouper les clients par statut
  const grouped = {};
  stages.forEach(stage => {
    grouped[stage] = clients.filter(c => (c.status || 'nouvelle demande') === stage);
  });

  // Calculs
  const totalClients = clients.length;
  const conversionRate = totalClients > 0 ? (((grouped['signé']?.length || 0) / totalClients) * 100).toFixed(1) : 0;

  mainContent.innerHTML = `
    <h2>Pipeline de vente</h2>
    
    <div class="pipeline-stats">
      <div class="stat">
        <span class="stat-label">Total Clients</span>
        <span class="stat-value">${totalClients}</span>
      </div>
      <div class="stat">
        <span class="stat-label">Taux de Conversion</span>
        <span class="stat-value">${conversionRate}%</span>
      </div>
      <div class="stat">
        <span class="stat-label">Prévisions</span>
        <span class="stat-value">${grouped['signé']?.length || 0} signés</span>
      </div>
    </div>

    <div class="pipeline-container">
      ${stages.map(stage => `
        <div class="pipeline-column" data-status="${stage}">
          <div class="column-header">
            <h3>${stageTitles[stage]}</h3>
            <span class="column-count">${(grouped[stage]?.length || 0)}</span>
          </div>
          <div class="column-body" id="column-${stage}">
            ${(grouped[stage] || []).map(client => `
              <div class="pipeline-card" draggable="true" data-client-id="${Number(client.id)}" data-status="${escAttr(stage)}" onclick="viewClientDetails(${Number(client.id)})">
                <div class="card-header">
                  <strong>${escHtml(client.name)}</strong>
                  <span class="status-indicator"></span>
                </div>
                <div class="card-body">
                  <p class="card-phone">${escHtml(client.phone || 'Pas de numéro')}</p>
                  <p class="card-source">${escHtml(client.source || 'Non renseignée')}</p>
                  <div class="card-date">${formatDate(client.created_at)}</div>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      `).join('')}
    </div>

    <div class="pipeline-help">
      <p>Glissez-déposez une carte pour faire avancer un client dans le pipeline.</p>
    </div>
  `;

  // Initialiser le drag & drop
  initPipelineDragDrop();
}

function initPipelineDragDrop() {
  const cards = document.querySelectorAll('.pipeline-card');
  const columns = document.querySelectorAll('.column-body');

  cards.forEach(card => {
    card.addEventListener('dragstart', (e) => {
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('clientId', card.dataset.clientId);
      e.dataTransfer.setData('currentStatus', card.dataset.status);
      card.classList.add('dragging');
    });

    card.addEventListener('dragend', () => {
      card.classList.remove('dragging');
    });
  });

  columns.forEach(column => {
    column.addEventListener('dragover', (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      column.classList.add('drag-over');
    });

    column.addEventListener('dragleave', () => {
      column.classList.remove('drag-over');
    });

    column.addEventListener('drop', (e) => {
      e.preventDefault();
      const clientId = parseInt(e.dataTransfer.getData('clientId'));
      const newStatus = column.parentElement.dataset.status;
      
      column.classList.remove('drag-over');
      updateClientStatus(clientId, newStatus);
    });
  });
}

async function updateClientStatus(clientId, newStatus) {
  try {
    const { error } = await supabaseClient.from('clients').update({ status: newStatus }).eq('id', clientId);
    if (error) throw error;
    
    // Créer une activité pour tracer le changement
    await supabaseClient.from('activities').insert([{
      client_id: clientId,
      type: 'meeting',
      notes: `Progression pipeline: ${newStatus}`,
      date: new Date().toISOString().split('T')[0]
    }]);

    showPipeline(); // Rafraîchir
  } catch (error) {
    console.error('Erreur lors de la mise à jour:', error);
    UI.handleError(error);
  }
}

function viewClientDetails(clientId) {
  // Éditer le client
  editClient(clientId);
}


// Utility functions
/* (getCount et getStatusCount retirés le 31/08/2026 : le tableau de bord était
   leur seul appelant, et il dérive désormais ses compteurs de la liste des
   clients qu'il charge de toute façon. Cinq allers-retours réseau en moins.) */

/* Colonnes explicites : select('*') tirait toutes les colonnes de chaque
   table à chaque affichage, y compris les champs texte longs jamais utilisés
   dans les listes. Sur une connexion mobile, c'est du volume inutile. */
const TABLE_COLS = {
  clients:    'id,name,phone,email,type,status,source,source_detail,notes,created_at',
  /* parent_id / landlord_id / floor / unit_label / bathrooms ajoutes par
     sql/10 : `properties` etait plat, un immeuble et ses appartements y
     etaient des lignes sans lien, et le proprietaire n'existait que sur
     le bail — donc un logement vacant n'en avait pas. */
  properties: 'id,title,address,type,price,status,description,listing_id,listing_slug,source,created_at,district,rent_sale,bedrooms,furnished,parent_id,landlord_id,floor,unit_label,bathrooms,code,confrere_id,confrere_ref,commission,surface_m2,price_m2,ancien_code,prix_sur_demande,parking,generator,pool,climatisation,forage,gardien,videosurveillance',
  /* sql/12 : le confrère qui détient un bien, et le code court public. */
  confreres:  'id,name,agency,phone,whatsapp,zones,notes,active,created_at,wa_alias',
  /* sql/16 : les annonces captées dans les groupes WhatsApp. `wa_alias`
     ci-dessus est le nom d'un confrère dans les exports. */
  annonces_captees: 'id,message,empreinte,posted_at,groupe,auteur,statut,title,type,rent_sale,price,price_m2,surface_m2,district,address,bedrooms,furnished,contact,manquant,erreur,property_id,created_at',
  /* sql/31 : les annonces relevées sur les sites (veille.js). */
  annonces_sites: 'id,source,url,title,type,rent_sale,price,price_m2,surface_m2,bedrooms,district,ville,published_at,statut,property_id,created_at',
  veille_sources: 'code,nom,actif,dernier_le,dernier_neuf,erreur',
  activities: 'id,type,client_id,property_id,notes,date,created_at,outcome,next_step,next_date,next_done_at',
  tasks:      'id,title,description,due_date,status,created_at',
  /* CORRECTIF 31/08/2026 — `accompte` et `reste` étaient demandés ici alors
     qu'ils n'existent pas dans la table (voir sql/01_schema.sql). PostgREST
     rejetait donc TOUTE lecture de payments (42703), getAll() retournait un
     tableau vide, et par ricochet : écran Paiements toujours vide, chiffre
     d'affaires à 0, alerte retards muette, relances jamais proposées.
     Le suivi acompte / solde reste à construire, base comprise. */
  /* lease_id / period / kind ajoutes par sql/09 : une echeance de loyer EST
     un paiement attendu. Sans `period`, « le loyer d'octobre » n'est pas
     exprimable ; sans `kind`, on ne distingue plus un loyer d'un
     encaissement de facture. */
  payments:   'id,client_id,property_id,amount,status,payment_date,notes,created_at,lease_id,period,kind,last_reminder_at',
  leases:     'id,property_id,tenant_id,landlord_id,start_date,duration_months,rent_amount,payment_day,caution_months,avance_months,commission_rate,status,notes,created_at',
  incidents:  'id,property_id,lease_id,reported_at,reported_by,title,description,urgency,status,cost,resolved_at,resolution,created_at',
  /* sql/28 : les fichiers rangés sur un bail (état des lieux, contrat). */
  lease_documents: 'id,lease_id,kind,doc_date,file_path,file_name,mime_type,size_bytes,notes,created_at',
  demands:    'id,client_id,label,rent_sale,wanted_types,wanted_districts,budget,budget_min,min_bedrooms,wants_furnished,active,notes,created_at'
};

async function getAll(table) {
  const cols = TABLE_COLS[table] || '*';
  const { data, error } = await supabaseClient.from(table).select(cols).order('created_at', { ascending: false });
  if (error) {
    console.error(`Erreur Supabase table ${table}:`, error.message);
    return [];
  }
  return data || [];
}

async function getRecent(table, limit) {
  const cols = TABLE_COLS[table] || '*';
  const { data, error } = await supabaseClient.from(table).select(cols).order('created_at', { ascending: false }).limit(limit);
  if (error) {
    console.error(`Erreur Supabase table ${table}:`, error.message);
    return [];
  }
  return data || [];
}

function getActivityLabel(type) {
  switch (type) {
    case 'call': return 'Appel';
    case 'meeting': return 'Rendez-vous';
    case 'email': return 'Email';
    case 'visit': return 'Visite';
    case 'whatsapp': return 'WhatsApp';
    default: return type;
  }
}

/* Manquait, alors que ses deux jumelles existaient : le statut brut de la base
   — « pending » — s'affichait tel quel dans les tâches, sur le tableau de bord
   comme sur l'écran Tâches. */
function getTaskStatusLabel(status) {
  switch (status) {
    case 'pending': return 'En attente';
    case 'completed': return 'Terminée';
    default: return status;
  }
}

function getPaymentStatusLabel(status) {
  switch (status) {
    case 'pending': return 'En attente';
    case 'paid': return 'Payé';
    default: return status;
  }
}

function formatDate(value) {
  if (!value) return '';
  const date = new Date(value);
  return date.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  });
}

/* CORRECTIF 31/08/2026 — plusieurs montants passaient par toLocaleString() sans
   locale : le navigateur choisissait la sienne, et le tableau de bord affichait
   « 1,500,000 FCFA » à la virgule américaine pendant que les prix des biens
   s'écrivaient « 350 000 FCFA ». Même problème sur les dates, en pire : une
   activité du 1er septembre s'affichait « 9/1/2026 », lisible comme le 9
   janvier. Un format ne doit jamais dépendre du navigateur qui regarde. */
function formatMoney(value) {
  const n = Number(value);
  return (Number.isFinite(n) ? n : 0).toLocaleString('fr-FR');
}

/* CORRECTIF 31/08/2026 — même bug que sendWhatsApp le 16/08, corrigé ici
   seulement aujourd'hui : le paramètre `phone` était reçu puis ignoré au
   profit de WHATSAPP_BUSINESS_NUMBER. Les deux icônes WhatsApp de chaque
   ligne client ouvraient donc une conversation avec notre propre numéro.
   Même règle de repli que sendWhatsApp : à défaut de numéro client, on
   retombe sur la ligne business plutôt que de produire une URL invalide. */
function getWhatsApp(phone, client, messageType = 'general') {
  const target = normalizePhone(phone) || WHATSAPP_BUSINESS_NUMBER;

  let msg = '';
  switch (messageType) {
    case 'followup':
      msg = `Bonjour ${client.name}, suite à notre dernier échange, avez-vous des nouvelles concernant votre recherche immobilière ?`;
      break;
    case 'property':
      msg = `Bonjour ${client.name}, nous avons une nouvelle propriété qui pourrait vous intéresser.`;
      break;
    default:
      msg = `Bonjour ${client.name}, nous avons des nouvelles concernant votre recherche immobilière.`;
  }

  return `https://wa.me/${target}?text=${encodeURIComponent(msg)}`;
}

/* Remplit une liste déroulante depuis une table, et pose la valeur courante.
   Le 4e paramètre est indispensable : un <select> ignore SILENCIEUSEMENT
   toute valeur qu'il ne connaît pas encore. Comme le chargement des options
   passe par le réseau, poser la valeur depuis l'appelant, juste après
   l'appel, arrivait toujours trop tôt — la liste retombait sur « Aucun »,
   et l'enregistrement suivant écrasait le lien en base par null. */
async function populateSelect(selectId, table, field, selectedValue) {
  const select = document.getElementById(selectId);
  if (!select) return;

  const data = await getAll(table);

  /* L'agent a pu quitter le formulaire pendant le chargement : ne rien
     écrire dans un élément qui n'est plus dans la page. */
  if (!select.isConnected) return;

  data.forEach(item => {
    const option = document.createElement('option');
    option.value = item.id;
    option.textContent = item[field];
    select.appendChild(option);
  });

  if (selectedValue !== null && selectedValue !== undefined && selectedValue !== '') {
    select.value = String(selectedValue);
  }
}

async function getById(table, id) {
  const { data, error } = await supabaseClient.from(table).select('*').eq('id', id).single();
  if (error) {
    console.error(error);
    return null;
  }
  return data;
}

async function editClient(id) {
  const client = await getById('clients', id);
  if (!client) {
    UI.toast('Client non trouvé', 'error');
    return;
  }
  showClientForm(client);
}

async function editProperty(id) {
  const property = await getById('properties', id);
  if (!property) {
    UI.toast('Propriété non trouvée', 'error');
    return;
  }
  showPropertyForm(property);
}

async function editTask(id) {
  const task = await getById('tasks', id);
  if (!task) {
    UI.toast('Tâche non trouvée', 'error');
    return;
  }
  showTaskForm(task);
}

async function showPayments() {
  UI.showLoading();
  const payments = await getAll('payments');
  const clients = await getAll('clients');
  const properties = await getAll('properties');
  const findName = (id, list) => {
    const item = list.find(i => i.id === id);
    return item ? item.name || item.title : null;
  };

  mainContent.innerHTML = `
    <h2>Paiements</h2>
    <button onclick="showPaymentForm()" class="btn btn-primary">Ajouter Paiement</button>
    <div class="list">
      ${payments.length ? payments.map(p => `<div class="list-item">
        <div><strong>${formatMoney(p.amount)} FCFA</strong> — ${getPaymentStatusLabel(p.status)}</div>
        <div class="item-meta">${escHtml(findName(p.client_id, clients) || 'Client #' + p.client_id)} · ${escHtml(findName(p.property_id, properties) || 'Bien #' + p.property_id)}</div>
        <div class="item-meta">${formatDate(p.payment_date)}</div>
        <div><button onclick="editPayment(${Number(p.id)})" class="edit-btn" title="Modifier">${ICON_EDIT}</button></div>
      </div>`).join('') : '<p class="item-meta">Aucun paiement pour le moment.</p>'}
    </div>
  `;
}

function showPaymentForm(payment = null, draft = null, back = null) {
  const v = payment || draft || {};
  const editing = !!payment;
  const defStatus = v.status || (editing ? '' : lastChoice('payment-status', 'pending'));
  mainContent.innerHTML = `
    <h2>${editing ? 'Modifier' : 'Ajouter'} un paiement</h2>
    <form id="payment-form">
      <div class="form-group">
        <label>Client:</label>
        <select id="payment-client">
          <option value="">Sélectionne un client</option>
        </select>
      </div>
      <div class="form-group">
        <label>Propriété:</label>
        <select id="payment-property">
          <option value="">Sélectionne une propriété</option>
        </select>
      </div>
      <div class="form-group">
        <label>Montant (FCFA):</label>
        <input type="number" id="payment-amount" value="${escAttr(v.amount || '')}" required>
      </div>
      <div class="form-group">
        <label>Statut:</label>
        <select id="payment-status">
          <option value="pending" ${defStatus === 'pending' ? 'selected' : ''}>En attente</option>
          <option value="paid" ${defStatus === 'paid' ? 'selected' : ''}>Payé</option>
        </select>
      </div>
      <div class="form-group">
        <label>Date de paiement:</label>
        <input type="date" id="payment-date" value="${escAttr(v.payment_date || new Date().toISOString().split('T')[0])}" required>
      </div>
      <div class="form-group">
        <label>Notes:</label>
        <textarea id="payment-notes">${escHtml(v.notes || '')}</textarea>
      </div>
      <button type="submit" class="btn btn-primary">${editing ? 'Enregistrer' : 'Ajouter'}</button>
      <button type="button" onclick="${back === 'clients' ? 'showClients()' : back === 'properties' ? 'showProperties()' : 'showPayments()'}" class="btn btn-outline">Annuler</button>
    </form>
  `;

  populateSelect('payment-client', 'clients', 'name', v.client_id);
  populateSelect('payment-property', 'properties', 'title', v.property_id);

  document.getElementById('payment-form').addEventListener('submit', (e) => {
    e.preventDefault();
    savePayment(editing ? payment.id : null, back);
  });
}

async function savePayment(id, back) {
  const payment = {
    client_id: document.getElementById('payment-client').value || null,
    property_id: document.getElementById('payment-property').value || null,
    amount: document.getElementById('payment-amount').value,
    status: document.getElementById('payment-status').value,
    payment_date: document.getElementById('payment-date').value,
    notes: document.getElementById('payment-notes').value
  };

  try {
    if (id) {
      const { error } = await supabaseClient.from('payments').update(payment).eq('id', id);
      if (error) throw error;
    } else {
      const { error } = await supabaseClient.from('payments').insert([payment]);
      if (error) throw error;
    }
    rememberChoice('payment-status', payment.status);
    returnTo(back, showPayments);
  } catch (error) {
    console.error('Erreur lors de l\'enregistrement du paiement:', error);
    UI.handleError(error);
  }
}

async function editPayment(id) {
  const payment = await getById('payments', id);
  if (!payment) {
    UI.toast('Paiement non trouvé', 'error');
    return;
  }
  showPaymentForm(payment);
}

/* ═══════════════════════════════════════════════════════════════════
   GÉRANCE LOCATIVE — baux, échéances, relances, signalements

   Modèle décidé le 20/10/2026 : le locataire paie DIRECTEMENT le
   propriétaire. L'agence ne tient pas de compte de gérance — elle constate,
   elle relance, et elle facture sa commission à part avec le module Facture.
   Un seul flux d'argent à suivre.

   Les échéances ne vivent PAS dans une table à elles : ce sont des lignes de
   `payments` en 'pending', portant `lease_id` et `period`. Conséquence
   directe et voulue : l'alerte retard du tableau de bord, le chiffre
   d'affaires et l'écran Paiements les voient sans une ligne de code en plus.
   ═══════════════════════════════════════════════════════════════════ */

/* Le vocabulaire des clients, en UN seul endroit.
   `landlord` a été ajouté à la contrainte CHECK par sql/09 — mais pas au
   formulaire, qui ne proposait toujours que trois types. Un propriétaire
   bailleur devait donc être enregistré en « Vendeur », et toute lecture par
   type mentait. Construire les <option> depuis cette table plutôt que de les
   écrire à la main évite que le défaut se reproduise au prochain ajout. */
const CLIENT_TYPE_FR = {
  buyer:    'Acheteur',
  seller:   'Vendeur',
  renter:   'Locataire',
  landlord: 'Propriétaire (bailleur)'
};

const LEASE_STATUS_FR = { active: 'En cours', ended: 'Terminé', suspended: 'Suspendu' };
const INCIDENT_STATUS_FR = { ouvert: 'Ouvert', en_cours: 'En cours', resolu: 'Résolu' };
const INCIDENT_URGENCY_FR = { basse: 'Basse', normale: 'Normale', urgente: 'Urgente' };
const REPORTED_BY_FR = { tenant: 'Locataire', landlord: 'Propriétaire', agency: 'Agence' };

const MOIS_FR = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin',
  'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

/* « octobre 2026 » à partir de 2026-10-01. Construit à la main : toLocaleDateString
   dépend de la locale du navigateur, et l'écran affichait déjà deux formats de
   date différents côte à côte avant qu'on ne l'uniformise. */
function periodLabel(period) {
  if (!period) return '—';
  const p = String(period).split('-');
  const m = Number(p[1]) - 1;
  return (MOIS_FR[m] || '?') + ' ' + p[0];
}

/* « d'août 2026 », « de juillet 2026 » : août, avril et octobre élident. */
function dePeriod(period) {
  const l = periodLabel(period);
  return (/^[aeiouy]/i.test(l) ? 'd\'' : 'de ') + l;
}

/* Le premier du mois, en texte, sans passer par Date : un décalage de fuseau
   suffirait à faire reculer la période d'un mois dans l'hémisphère ouest. */
function firstOfMonth(annee, mois) {
  const m = ((mois % 12) + 12) % 12;
  const a = annee + Math.floor(mois / 12);
  return a + '-' + String(m + 1).padStart(2, '0') + '-01';
}

function addMonths(periode, n) {
  const p = String(periode).split('-');
  return firstOfMonth(Number(p[0]), Number(p[1]) - 1 + n);
}

/* Le DERNIER JOUR couvert par un bail.
 *
 * Ne pas confondre avec addMonths, qui travaille sur des PÉRIODES de loyer et
 * rend toujours un 1er du mois. Réutiliser addMonths ici — ce que faisait la
 * première version — jetait le jour du mois : un bail du 15 avril sur 12 mois
 * affichait « 01/04/2027 » au lieu du 14 avril.
 *
 * La règle est celle du QUANTIÈME : le bail court jusqu'à la veille du jour
 * anniversaire. Un bail de 12 mois commencé le 15 avril finit le 14 avril
 * suivant — sans ce « moins un jour » il durerait douze mois et un.
 *
 * Et quand le jour anniversaire n'existe pas — le 31 février —, le bail court
 * jusqu'au DERNIER JOUR du mois, sans retrancher. Un bail d'un mois commencé
 * le 31 janvier finit donc le 28 février, pas le 27 : la veille d'un
 * « 31 février » tombe après le 28, pas avant.
 *
 * Tout passe par Date.UTC : avec un Date local, un fuseau à l'ouest ferait
 * reculer la date d'une journée. */
function leaseEnd(startDate, months) {
  const n = Number(months);
  if (!startDate || !Number.isFinite(n) || n <= 0) return null;
  const p = String(startDate).slice(0, 10).split('-');
  const a = Number(p[0]), m = Number(p[1]) - 1, j = Number(p[2]);
  if (!Number.isFinite(a) || !Number.isFinite(m) || !Number.isFinite(j)) return null;

  const total = m + n;
  const annee = a + Math.floor(total / 12);
  const mois = ((total % 12) + 12) % 12;
  /* Jour 0 du mois suivant = dernier jour du mois visé. */
  const dernier = new Date(Date.UTC(annee, mois + 1, 0)).getUTCDate();

  /* Le quantième n'existe pas dans le mois d'arrivée : on s'arrête à son
     dernier jour, sans retirer de journée. */
  if (j > dernier) {
    return annee + '-' + String(mois + 1).padStart(2, '0') + '-' + String(dernier).padStart(2, '0');
  }
  const d = new Date(Date.UTC(annee, mois, j));
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

/* Jours entiers entre deux dates, positif si `date` est dans le futur.
   Comparaison faite à midi UTC : à minuit, un décalage d'heure d'été suffit à
   changer le résultat d'une unité. */
function daysUntil(date, today) {
  if (!date) return null;
  const j = (s) => Date.parse(String(s).slice(0, 10) + 'T12:00:00Z');
  const a = j(date), b = j(today || new Date().toISOString().slice(0, 10));
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.round((a - b) / 86400000);
}

/* L'état réel d'une échéance. 'late' n'est pas un statut en base : c'est
   'pending' dont la date est passée. Le calculer ici évite d'avoir à tenir
   une colonne à jour par un travail planifié qui n'existe pas. */
function rentState(p) {
  if (p.status === 'paid') return 'paid';
  const auj = new Date().toISOString().split('T')[0];
  return (p.payment_date && p.payment_date < auj) ? 'late' : 'due';
}

const RENT_STATE_FR = { paid: 'Payé', late: 'En retard', due: 'À venir' };

/* ─────────────── LISTE DES BAUX ─────────────── */

const leasesView = { showAll: false };

async function showLeases() {
  UI.showLoading();
  const [leases, clients, properties, payments] = await Promise.all([
    getAll('leases'), getAll('clients'), getAll('properties'), getAll('payments')
  ]);

  const parClient = new Map(clients.map(c => [String(c.id), c]));
  const parBien = new Map(properties.map(p => [String(p.id), p]));

  /* Les échéances par bail, pour afficher l'état sans un appel par ligne. */
  const parBail = new Map();
  payments.forEach(p => {
    if (!p.lease_id) return;
    const k = String(p.lease_id);
    if (!parBail.has(k)) parBail.set(k, []);
    parBail.get(k).push(p);
  });

  const rows = leasesView.showAll ? leases : leases.filter(l => l.status === 'active');
  /* Calcule a l'ouverture : rien ne tourne en arriere-plan dans ce CRM. */
  const alertes = geranceAlerts(leases, payments);

  mainContent.innerHTML = `
    <h2>Gérance</h2>
    ${geranceAlertBanner(alertes)}
    <div class="toolbar">
      <button onclick="showLeaseForm()" class="btn btn-primary">Nouveau bail</button>
      <button onclick="toggleLeaseFilter()" class="ghost-btn">${leasesView.showAll ? 'Voir les baux en cours' : 'Voir tous les baux'}</button>
      <button onclick="showLandlords()" class="ghost-btn">Portefeuille par propriétaire</button>
      <button onclick="showIncidents()" class="ghost-btn">Signalements</button>
    </div>
    <p class="item-meta">${rows.length} bail/baux affiché(s) · ${leases.filter(l => l.status === 'active').length} en cours</p>
    <div class="list">
      ${rows.length ? rows.map(l => {
        const bien = parBien.get(String(l.property_id));
        const loc = parClient.get(String(l.tenant_id));
        const ech = parBail.get(String(l.id)) || [];
        const retards = ech.filter(p => rentState(p) === 'late').length;
        const impayes = ech.filter(p => p.status !== 'paid').length;
        return `<div class="list-item${retards ? ' attention' : ''}">
          <div>
            <strong>${escHtml((bien && bien.title) || 'Bien #' + l.property_id)}</strong>
            <span class="src-badge ${l.status === 'active' ? 'src-site' : 'src-crm'}">${LEASE_STATUS_FR[l.status] || l.status}</span>
            <div class="item-meta">${escHtml((loc && loc.name) || 'Locataire #' + l.tenant_id)} · ${formatMoney(l.rent_amount)} FCFA/mois · échéance le ${Number(l.payment_day)}</div>
            <div class="item-meta">${retards
              ? '<strong>' + retards + ' loyer(s) en retard</strong>'
              : (impayes ? impayes + ' échéance(s) à venir' : 'Rien en attente')}</div>
          </div>
          <div>
            <button onclick="showLeaseDetail(${Number(l.id)})" class="btn btn-outline">Ouvrir</button>
            <button onclick="editLease(${Number(l.id)})" class="edit-btn" title="Modifier le bail">${ICON_EDIT}</button>
          </div>
        </div>`;
      }).join('') : `<div class="empty-state"><p><strong>Aucun bail ${leasesView.showAll ? '' : 'en cours'}.</strong></p>
        <p>Un bail relie un bien, un locataire et un propriétaire. Il porte le loyer,
        la durée et le jour d'échéance — c'est lui qui permet de générer les loyers à percevoir.</p></div>`}
    </div>
  `;
}

function toggleLeaseFilter() {
  leasesView.showAll = !leasesView.showAll;
  showLeases();
}

/* ─────────────── FICHE D'UN BAIL ─────────────── */

async function showLeaseDetail(id) {
  UI.showLoading();
  const [leases, clients, properties, payments, incidents] = await Promise.all([
    getAll('leases'), getAll('clients'), getAll('properties'), getAll('payments'), getAll('incidents')
  ]);

  const l = leases.find(x => String(x.id) === String(id));
  if (!l) { mainContent.innerHTML = '<h2>Bail introuvable</h2>'; return; }

  const bien = properties.find(p => String(p.id) === String(l.property_id));
  const loc = clients.find(c => String(c.id) === String(l.tenant_id));
  const bailleur = clients.find(c => String(c.id) === String(l.landlord_id));

  /* Les plus récentes en tête : c'est le mois courant qu'on vient consulter. */
  const ech = payments
    .filter(p => String(p.lease_id) === String(l.id))
    .sort((a, b) => String(b.period || '').localeCompare(String(a.period || '')));

  const sign = incidents
    .filter(i => String(i.lease_id) === String(l.id))
    .sort((a, b) => String(b.reported_at || '').localeCompare(String(a.reported_at || '')));

  /* leaseEnd, et surtout PAS addMonths : celle-ci travaille sur les périodes
     de loyer et rend toujours un 1er du mois. C'est la confusion qui affichait
     « 01/04/2027 » pour un bail commencé le 15 avril. */
  const fin = leaseEnd(l.start_date, l.duration_months);
  const joursAvantFin = fin ? daysUntil(fin) : null;
  const commission = Math.round(Number(l.rent_amount) * Number(l.commission_rate || 0) / 100);

  mainContent.innerHTML = `
    <h2>${escHtml((bien && bien.title) || 'Bien #' + l.property_id)}</h2>
    <p class="item-meta">
      <span class="src-badge ${l.status === 'active' ? 'src-site' : 'src-crm'}">${LEASE_STATUS_FR[l.status] || l.status}</span>
      ${escHtml((bien && bien.address) || '')}
    </p>

    <div class="dashboard">
      <div class="card"><h3>Loyer mensuel</h3><p class="metric">${formatMoney(l.rent_amount)}</p><small>FCFA · dû le ${Number(l.payment_day)} du mois</small></div>
      <div class="card"><h3>Locataire</h3><p class="metric" style="font-size:1.1rem">${escHtml((loc && loc.name) || '—')}</p><small>${escHtml((loc && loc.phone) || 'Pas de téléphone')}</small></div>
      <div class="card"><h3>Propriétaire</h3><p class="metric" style="font-size:1.1rem">${escHtml((bailleur && bailleur.name) || 'Non renseigné')}</p><small>${escHtml((bailleur && bailleur.phone) || '')}</small></div>
      <div class="card"><h3>Part agence</h3><p class="metric">${formatMoney(commission)}</p><small>${Number(l.commission_rate || 0)} % · à facturer séparément</small></div>
    </div>

    <h3>Le bail</h3>
    <div class="list">
      <div class="list-item"><div>Début</div><div class="item-meta">${formatDate(l.start_date)}</div></div>
      <div class="list-item"><div>Durée</div><div class="item-meta">${l.duration_months
        ? Number(l.duration_months) + ' mois — dernier jour couvert : ' + formatDate(fin)
          + (l.status === 'active' && joursAvantFin !== null
              ? (joursAvantFin < 0
                  ? ' <strong>(échu depuis ' + Math.abs(joursAvantFin) + ' jour(s))</strong>'
                  : joursAvantFin <= RENEWAL_NOTICE_DAYS
                    ? ' <strong>(dans ' + joursAvantFin + ' jour(s))</strong>'
                    : '')
              : '')
        : 'Durée indéterminée'}</div></div>
      <div class="list-item"><div>Caution</div><div class="item-meta">${Number(l.caution_months || 0)} mois (${formatMoney(Number(l.rent_amount) * Number(l.caution_months || 0))} FCFA)</div></div>
      <div class="list-item"><div>Avance</div><div class="item-meta">${Number(l.avance_months || 0)} mois (${formatMoney(Number(l.rent_amount) * Number(l.avance_months || 0))} FCFA)</div></div>
      ${l.notes ? `<div class="list-item"><div>Notes</div><div class="item-meta">${escHtml(l.notes)}</div></div>` : ''}
    </div>

    <h3>Documents</h3>
    <div id="lease-docs" data-lease="${Number(l.id)}"><p class="item-meta">Chargement…</p></div>

    <h3>Échéances</h3>
    <div class="toolbar">
      <button onclick="generateSchedule(${Number(l.id)})" class="btn btn-primary">Générer les prochains loyers</button>
      <button onclick="showIncidentForm(null, {lease_id:${Number(l.id)}, property_id:${Number(l.property_id)}}, 'lease-${Number(l.id)}')" class="ghost-btn">Signaler un problème</button>
      ${l.status === 'active' ? `<button onclick="endLease(${Number(l.id)})" class="ghost-btn">Clore le bail</button>` : ''}
    </div>
    <div class="list">
      ${ech.length ? ech.map(p => {
        const etat = rentState(p);
        return `<div class="list-item${etat === 'late' ? ' attention' : ''}">
          <div>
            <strong>${periodLabel(p.period)}</strong>
            <span class="src-badge ${etat === 'paid' ? 'src-site' : 'src-crm'}">${RENT_STATE_FR[etat]}</span>
            <div class="item-meta">${formatMoney(p.amount)} FCFA · dû le ${formatDate(p.payment_date)}</div>
          </div>
          <div>
            ${etat !== 'paid'
              ? `<button onclick="markRentPaid(${Number(p.id)}, ${Number(l.id)})" class="btn btn-outline">Marquer payé</button>
                 <button onclick="deleteRentDue(${Number(p.id)}, ${Number(l.id)})" class="ghost-btn" title="Supprimer cette échéance créée par erreur">Supprimer</button>`
              : `<button onclick="unmarkRentPaid(${Number(p.id)}, ${Number(l.id)})" class="ghost-btn" title="Le loyer redevient à percevoir">Annuler le paiement</button>`}
            ${etat === 'late' && loc && loc.phone ? `<button onclick="relanceRent(${Number(p.id)}, ${Number(l.id)})" class="edit-btn" title="Relancer par WhatsApp">${ICON_WHATSAPP}</button>` : ''}
          </div>
        </div>`;
      }).join('') : '<p class="item-meta">Aucune échéance générée. Le bouton ci-dessus crée les loyers à percevoir pour les mois à venir.</p>'}
    </div>

    <h3>Signalements</h3>
    <div class="list">
      ${sign.length ? sign.map(i => incidentRow(i)).join('')
        : '<p class="item-meta">Aucun signalement sur ce bail.</p>'}
    </div>

    <button onclick="showLeases()" class="btn btn-outline">Retour aux baux</button>
  `;
  renderLeaseDocs(l.id);
}

/* ─────────────── DOCUMENTS D'UN BAIL (sql/28) ───────────────

   Demandé le 28/11/2026 : l'état des lieux se signe sur papier en deux
   exemplaires ; le locataire garde le sien, l'agence photographie ou scanne
   le sien et le range ICI, sur le bail — donc sur le dossier du locataire.

   Le compartiment est PRIVÉ (nom, téléphone, CNI du locataire) : un fichier
   ne s'ouvre qu'avec un lien signé de 5 minutes. Plusieurs fichiers d'un
   coup : les deux pages photographiées font un seul geste. */

const DOCS_BUCKET = 'baux-documents';
const DOC_KIND_FR = {
  etat_lieux_entree: "État des lieux d'entrée",
  etat_lieux_sortie: 'État des lieux de sortie',
  contrat: 'Contrat de bail',
  autre: 'Autre document'
};
const DOC_MAX_BYTES = 15 * 1024 * 1024;   // = file_size_limit de sql/28

/* « EDL entrée.jpg » → « EDL-entree.jpg » : le stockage refuse certains
   caractères dans un chemin, et un nom de photo de téléphone en contient. */
function docSafeName(nom) {
  const s = String(nom || 'document')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9._-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
  return (s || 'document').slice(-80);
}

function docSize(n) {
  const v = Number(n) || 0;
  if (v >= 1024 * 1024) return (v / 1024 / 1024).toFixed(1).replace('.', ',') + ' Mo';
  return Math.max(1, Math.round(v / 1024)) + ' Ko';
}

async function renderLeaseDocs(leaseId) {
  const zone = document.getElementById('lease-docs');
  if (!zone) return;

  const { data, error } = await supabaseClient
    .from('lease_documents').select(TABLE_COLS.lease_documents)
    .eq('lease_id', leaseId).order('doc_date', { ascending: false });

  /* La fiche a pu être quittée pendant la lecture. */
  if (!zone.isConnected) return;

  if (error) {
    console.error('[documents] lecture:', error.message);
    zone.innerHTML = `<div class="alert-match"><p><strong>Les documents ne sont pas disponibles.</strong>
      La migration <code>sql/28_documents_baux.sql</code> n'a sans doute pas été jouée dans Supabase.</p></div>`;
    return;
  }

  const docs = data || [];
  const today = new Date().toISOString().slice(0, 10);
  zone.innerHTML = `
    <div class="toolbar">
      <button onclick="showEtatDesLieux(${Number(leaseId)})" class="btn btn-primary">Faire l'état des lieux</button>
    </div>
    <div class="list">
      ${docs.length ? docs.map(d => `<div class="list-item">
        <div>
          <strong>${escHtml(DOC_KIND_FR[d.kind] || d.kind)}</strong>
          <div class="item-meta">${formatDate(d.doc_date)} · ${escHtml(d.file_name || '')} · ${docSize(d.size_bytes)}</div>
          ${d.notes ? `<div class="item-meta">${escHtml(d.notes)}</div>` : ''}
        </div>
        <div>
          <button onclick="openLeaseDoc(${Number(d.id)})" class="btn btn-outline">Ouvrir</button>
          <button onclick="deleteLeaseDoc(${Number(d.id)}, ${Number(leaseId)})" class="ghost-btn">Supprimer</button>
        </div>
      </div>`).join('') : '<p class="item-meta">Aucun document rangé sur ce bail.</p>'}
    </div>
    <form id="doc-form" class="card" style="margin-top:8px">
      <div class="form-group">
        <label for="doc-kind">Type :</label>
        <select id="doc-kind">
          ${Object.keys(DOC_KIND_FR).map(k => `<option value="${k}">${escHtml(DOC_KIND_FR[k])}</option>`).join('')}
        </select>
      </div>
      <div class="form-group">
        <label for="doc-date">Date du document :</label>
        <input type="date" id="doc-date" value="${today}">
        <small class="item-meta" id="doc-date-echo"></small>
      </div>
      <div class="form-group">
        <label for="doc-files">Fichier(s) — PDF ou photos :</label>
        <input type="file" id="doc-files" accept="application/pdf,image/*" multiple required>
        <small class="item-meta">Sur le téléphone, l'appareil photo est proposé. Une photo par page ; 15 Mo maximum par fichier.</small>
      </div>
      <div class="form-group">
        <label for="doc-notes">Note (facultatif) :</label>
        <input type="text" id="doc-notes" placeholder="Ex. : signé par les deux parties, 2 pages">
      </div>
      <button type="submit" id="doc-submit" class="btn btn-primary">Ranger sur le bail</button>
    </form>
  `;
  attachDateEcho('doc-date', 'doc-date-echo');
  document.getElementById('doc-form').addEventListener('submit', (e) => {
    e.preventDefault();
    uploadLeaseDocs(leaseId);
  });
}

/* Range UN fichier sur le bail : envoi dans le stockage, puis la fiche.
   Partagée par le dépôt manuel et par le formulaire d'état des lieux
   (etat-des-lieux.js), pour qu'une seule fonction tienne la règle « pas de
   fichier orphelin ». `meta` : { kind, docDate, notes, content }. */
async function storeLeaseFile(leaseId, fichier, meta, rang) {
  const m = meta || {};
  const chemin = 'bail-' + Number(leaseId) + '/' + Date.now() + '-' + (rang || 0) + '-' + docSafeName(fichier.name);

  const { error: eu } = await supabaseClient.storage.from(DOCS_BUCKET)
    .upload(chemin, fichier, { contentType: fichier.type || 'application/octet-stream', upsert: false });
  if (eu) throw eu;

  const ligne = {
    lease_id: leaseId, kind: m.kind || 'autre', doc_date: m.docDate || null, file_path: chemin,
    file_name: fichier.name, mime_type: fichier.type || null, size_bytes: fichier.size, notes: m.notes || null
  };
  if (m.content) ligne.content = m.content;
  const { data, error: ei } = await supabaseClient.from('lease_documents').insert([ligne]).select().single();
  if (ei) {
    /* Le fichier est envoyé mais la fiche refusée : on le retire, sinon il
       resterait dans le stockage sans que le CRM le montre jamais. */
    await supabaseClient.storage.from(DOCS_BUCKET).remove([chemin]);
    throw ei;
  }
  return data;
}

async function uploadLeaseDocs(leaseId) {
  const input = document.getElementById('doc-files');
  const fichiers = [...(input.files || [])];
  if (!fichiers.length) { UI.toast('Choisis au moins un fichier', 'error'); return; }
  const tropGros = fichiers.filter(f => f.size > DOC_MAX_BYTES);
  if (tropGros.length) {
    UI.toast(tropGros.map(f => f.name).join(', ') + ' : plus de 15 Mo', 'error');
    return;
  }

  const kind = document.getElementById('doc-kind').value;
  const docDate = document.getElementById('doc-date').value || null;
  const notes = document.getElementById('doc-notes').value.trim() || null;
  const bouton = document.getElementById('doc-submit');
  bouton.disabled = true;

  let ranges = 0;
  try {
    for (let i = 0; i < fichiers.length; i++) {
      const f = fichiers[i];
      bouton.textContent = 'Envoi ' + (i + 1) + '/' + fichiers.length + '…';
      await storeLeaseFile(leaseId, f, { kind: kind, docDate: docDate, notes: notes }, i);
      ranges++;
    }
    UI.toast(ranges + ' document(s) rangé(s) sur le bail', 'success');
  } catch (e) {
    console.error('[documents] envoi:', e);
    const msg = String((e && e.message) || e);
    if (/bucket not found/i.test(msg)) {
      UI.toast('Stockage absent : joue sql/28_documents_baux.sql dans Supabase', 'error');
    } else {
      UI.toast((ranges ? ranges + ' rangé(s), puis échec : ' : 'Échec de l\'envoi : ') + msg, 'error');
    }
  } finally {
    renderLeaseDocs(leaseId);
  }
}

async function openLeaseDoc(docId) {
  /* La fenêtre s'ouvre AVANT l'attente : ouverte après un `await`, elle
     serait bloquée comme une fenêtre surgissante. */
  const fenetre = window.open('', '_blank');
  try {
    const { data: d, error } = await supabaseClient
      .from('lease_documents').select('file_path').eq('id', docId).single();
    if (error) throw error;
    const { data: lien, error: es } = await supabaseClient.storage.from(DOCS_BUCKET)
      .createSignedUrl(d.file_path, 300);
    if (es) throw es;
    if (fenetre) fenetre.location.href = lien.signedUrl;
    else window.location.href = lien.signedUrl;
  } catch (e) {
    if (fenetre) fenetre.close();
    console.error('[documents] ouverture:', e);
    UI.handleError(e);
  }
}

async function deleteLeaseDoc(docId, leaseId) {
  try {
    const { data: d, error } = await supabaseClient
      .from('lease_documents').select('id,kind,file_path,file_name').eq('id', docId).single();
    if (error) throw error;
    const ok = await UI.confirm('Supprimer « ' + (d.file_name || 'ce document') + ' » ('
      + (DOC_KIND_FR[d.kind] || d.kind) + ') ? Le fichier est effacé définitivement.',
      { title: 'Supprimer le document', confirmLabel: 'Supprimer', danger: true });
    if (!ok) return;

    /* Le fichier d'abord : si la fiche partait seule, le fichier resterait
       orphelin et invisible. Dans l'autre sens, une fiche sans fichier se
       voit (« Ouvrir » échoue) et se supprime. */
    const { error: es } = await supabaseClient.storage.from(DOCS_BUCKET).remove([d.file_path]);
    if (es) throw es;
    const { error: ed } = await supabaseClient.from('lease_documents').delete().eq('id', docId);
    if (ed) throw ed;
    UI.toast('Document supprimé', 'success');
  } catch (e) {
    console.error('[documents] suppression:', e);
    UI.handleError(e);
  } finally {
    renderLeaseDocs(leaseId);
  }
}

/* ─────────────── GÉNÉRATION DES ÉCHÉANCES ───────────────

   On génère à la demande, jamais automatiquement : rien dans ce CRM ne
   tourne en arrière-plan, et un travail planifié qui créerait des lignes
   sans qu'on le voie serait impossible à déboguer depuis le navigateur.

   La base refuse les doublons (index unique sur lease_id + period), donc
   relancer le bouton ne peut pas créer deux fois le loyer d'octobre. On
   s'appuie sur elle plutôt que sur une vérification en JavaScript qu'un
   second onglet contournerait. */
async function generateSchedule(leaseId) {
  try {
    const [leases, payments] = await Promise.all([getAll('leases'), getAll('payments')]);
    const l = leases.find(x => String(x.id) === String(leaseId));
    if (!l) throw new Error('Bail introuvable');

    const existantes = new Set(
      payments.filter(p => String(p.lease_id) === String(l.id) && p.period)
              .map(p => String(p.period))
    );

    const debut = String(l.start_date).slice(0, 7) + '-01';
    /* On s'arrête à la fin du bail quand elle est connue, sinon douze mois :
       au-delà, on génèrerait des loyers pour un bail qui aura peut-être été
       résilié, et il faudrait ensuite les effacer — or le CRM ne supprime rien. */
    const total = l.duration_months ? Number(l.duration_months) : 12;

    const aCreer = [];
    for (let i = 0; i < total; i++) {
      const periode = addMonths(debut, i);
      if (existantes.has(periode)) continue;
      aCreer.push({
        lease_id: l.id,
        client_id: l.tenant_id,
        property_id: l.property_id,
        amount: l.rent_amount,
        status: 'pending',
        /* La date d'exigibilité : le jour du mois convenu au bail. Distincte
           de `period`, qui désigne le mois couvert. */
        payment_date: periode.slice(0, 8) + String(l.payment_day).padStart(2, '0'),
        period: periode,
        kind: 'rent',
        notes: 'Loyer ' + periodLabel(periode)
      });
    }

    if (!aCreer.length) {
      UI.toast('Toutes les échéances sont déjà générées', 'info');
      return;
    }

    const continuer = await UI.confirm(
      aCreer.length + ' échéance(s) vont être créées, ' + dePeriod(aCreer[0].period)
      + ' à ' + periodLabel(aCreer[aCreer.length - 1].period) + '.',
      'Générer les loyers'
    );
    if (!continuer) return;

    const { error } = await supabaseClient.from('payments').insert(aCreer);
    if (error) throw error;
    UI.toast(aCreer.length + ' échéance(s) créée(s)', 'success');
    showLeaseDetail(leaseId);
  } catch (e) {
    console.error('[gerance] generateSchedule:', e);
    UI.handleError(e);
  }
}

/* ─────────────── CORRIGER UNE ÉCHÉANCE ───────────────

   Demandé le 27/11/2026 : « Marquer payé » n'avait pas de retour arrière, et
   une date de bail saisie à l'envers (10/02 lu comme le 2 octobre par un
   navigateur réglé en anglais) avait généré des loyers sur les mauvais mois,
   sans moyen de les retirer.

   Deux gardes, parce qu'un loyer peut déjà figurer sur une facture de
   gérance (payment_ids) :
     · annuler l'encaissement d'un loyer facturé demande confirmation — la
       commission resterait facturée sur de l'argent non reçu ;
     · supprimer n'est possible que pour une échéance NON payée, et la
       condition est posée sur la requête elle-même, pas seulement à l'écran. */

async function unmarkRentPaid(paymentId, leaseId) {
  try {
    const [leases, payments, factures] = await Promise.all([
      getAll('leases'), getAll('payments'), geranceInvoicedPayments()
    ]);
    const p = payments.find(x => String(x.id) === String(paymentId));
    const l = leases.find(x => String(x.id) === String(leaseId));
    if (!p || !l) throw new Error('Échéance introuvable');

    const facture = factures && factures.get(String(p.id));
    const message = 'Annuler l\'encaissement du loyer ' + dePeriod(p.period)
      + ' ? Il redeviendra à percevoir.'
      + (facture ? ' Attention : ce loyer est porté par la facture ' + facture
                   + '. La commission y resterait facturée — annule ou corrige cette facture.' : '');
    /* Le 2e argument de UI.confirm est un objet d'options : une chaîne y
       serait ignorée en silence. */
    if (!(await UI.confirm(message, {
      title: 'Annuler le paiement', confirmLabel: 'Annuler le paiement',
      cancelLabel: 'Garder', danger: !!facture
    }))) return;

    /* L'encaissement avait remplacé la date d'exigibilité par celle du jour :
       on remet l'échéance prévue au bail, sinon le loyer annulé paraîtrait
       dû le jour où il a été (faussement) encaissé. */
    const echeance = String(p.period).slice(0, 8) + String(l.payment_day || 5).padStart(2, '0');
    const { data, error } = await supabaseClient
      .from('payments')
      .update({ status: 'pending', payment_date: echeance })
      .eq('id', paymentId)
      .select();
    if (error) throw error;
    /* Zéro ligne modifiée ne lève aucune erreur côté PostgREST : sans ce
       contrôle, l'écran annoncerait une annulation qui n'a pas eu lieu. */
    if (!data || !data.length) throw new Error('Aucune échéance modifiée');
    UI.toast('Paiement annulé — loyer ' + dePeriod(p.period) + ' à percevoir', 'success');
    showLeaseDetail(leaseId);
  } catch (e) {
    console.error('[gerance] unmarkRentPaid:', e);
    UI.handleError(e);
  }
}

async function deleteRentDue(paymentId, leaseId) {
  try {
    const payments = await getAll('payments');
    const p = payments.find(x => String(x.id) === String(paymentId));
    if (!p) throw new Error('Échéance introuvable');
    if (p.status === 'paid') {
      UI.toast('Ce loyer est payé : annule d\'abord le paiement', 'error');
      return;
    }
    const ok = await UI.confirm('Supprimer l\'échéance ' + dePeriod(p.period) + ' ('
      + formatMoney(p.amount) + ' FCFA) ? À réserver à une échéance créée par erreur. '
      + 'Elle pourra être recréée par « Générer les prochains loyers ».',
      { title: 'Supprimer l\'échéance', confirmLabel: 'Supprimer', danger: true });
    if (!ok) return;

    const { data, error } = await supabaseClient
      .from('payments')
      .delete()
      .eq('id', paymentId)
      .neq('status', 'paid')
      .select();
    if (error) throw error;
    if (!data || !data.length) throw new Error('Rien supprimé : l\'échéance a peut-être été payée entre-temps');
    UI.toast('Échéance ' + dePeriod(p.period) + ' supprimée', 'success');
    showLeaseDetail(leaseId);
  } catch (e) {
    console.error('[gerance] deleteRentDue:', e);
    UI.handleError(e);
  }
}

async function markRentPaid(paymentId, leaseId) {
  try {
    const { error } = await supabaseClient
      .from('payments')
      .update({ status: 'paid', payment_date: new Date().toISOString().split('T')[0] })
      .eq('id', paymentId);
    if (error) throw error;
    UI.toast('Loyer encaissé', 'success');
    showLeaseDetail(leaseId);
  } catch (e) {
    console.error('[gerance] markRentPaid:', e);
    UI.handleError(e);
  }
}

/* La relance n'écrit RIEN : elle ouvre WhatsApp avec un message prêt. C'est
   l'agent qui envoie, parce qu'un message parti sans relecture engage
   l'agence auprès d'un client. */
async function relanceRent(paymentId, leaseId) {
  const [payments, clients, properties, leases] = await Promise.all([
    getAll('payments'), getAll('clients'), getAll('properties'), getAll('leases')
  ]);
  const p = payments.find(x => String(x.id) === String(paymentId));
  const l = leases.find(x => String(x.id) === String(leaseId));
  if (!p || !l) return;
  const loc = clients.find(c => String(c.id) === String(l.tenant_id));
  const bien = properties.find(b => String(b.id) === String(l.property_id));
  if (!loc || !loc.phone) { UI.toast('Pas de téléphone pour ce locataire', 'error'); return; }

  const message = 'Bonjour ' + (loc.name || '') + ', '
    + 'le loyer ' + dePeriod(p.period)
    + (bien && bien.title ? ' pour ' + bien.title : '')
    + ' (' + formatMoney(p.amount) + ' FCFA) était dû le ' + formatDate(p.payment_date) + '. '
    + 'Merci de régulariser dès que possible. SE LOGER CM.';
  sendWhatsApp(loc.phone, message, { client_id: loc.id, contexte: 'relance de loyer' });

  /* On note la date AVANT de savoir si le message est parti : WhatsApp s'ouvre
     ailleurs et ne nous dit rien. Entre redemander une relance demain et la
     redemander dans sept jours, la seconde erreur est la moins genante — un
     locataire relance deux fois par semaine se braque.

     Un echec d'ecriture n'est pas bloquant : le message, lui, est parti. */
  supabaseClient
    .from('payments')
    .update({ last_reminder_at: new Date().toISOString().slice(0, 10) })
    .eq('id', paymentId)
    .then(({ error }) => {
      if (error) console.error('[gerance] trace de relance:', error);
      else showLeaseDetail(leaseId);
    });
}

async function endLease(id) {
  const continuer = await UI.confirm(
    "Le bail passera en « Terminé » et le bien redeviendra disponible. "
    + 'Les échéances déjà générées sont conservées : elles font partie de ton historique.',
    'Clore le bail'
  );
  if (!continuer) return;
  try {
    const { data: l, error } = await supabaseClient
      .from('leases').update({ status: 'ended' }).eq('id', id).select().single();
    if (error) throw error;
    /* Le bien redevient proposable au rapprochement. Sans ça il resterait
       'rented' et n'apparaîtrait plus jamais dans les correspondances. */
    if (l && l.property_id) {
      await supabaseClient.from('properties').update({ status: 'available' }).eq('id', l.property_id);
    }
    UI.toast('Bail clos', 'success');
    showLeases();
  } catch (e) {
    console.error('[gerance] endLease:', e);
    UI.handleError(e);
  }
}

/* ─────────────── FORMULAIRE DE BAIL ─────────────── */

async function editLease(id) {
  const rows = await getAll('leases');
  const l = rows.find(x => String(x.id) === String(id));
  if (l) showLeaseForm(l);
}

/* « 10 février 2026 » à partir de « 2026-02-10 ».
 *
 * Le champ <input type="date"> s'affiche dans la langue du NAVIGATEUR, pas
 * dans celle de la page : réglé en anglais, il se lit mois/jour/année. Le
 * 27/11/2026, « 10/02/2026 » y a été compris comme le 2 octobre, et le bail
 * a généré ses loyers sur les mauvais mois. La date écrite en toutes lettres
 * sous le champ rend l'inversion visible avant d'enregistrer. */
function dateEnLettres(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  if (!m) return '';
  const mois = MOIS_FR[Number(m[2]) - 1];
  if (!mois) return '';
  const j = Number(m[3]);
  return (j === 1 ? '1er' : String(j)) + ' ' + mois + ' ' + m[1];
}

function attachDateEcho(inputId, echoId) {
  const input = document.getElementById(inputId);
  const echo = document.getElementById(echoId);
  if (!input || !echo) return;
  const maj = () => {
    const t = dateEnLettres(input.value);
    echo.innerHTML = t ? 'Soit le <strong>' + escHtml(t) + '</strong>' : '';
  };
  input.addEventListener('input', maj);
  input.addEventListener('change', maj);
  maj();
}

function showLeaseForm(lease = null, draft = null, back = null) {
  const v = lease || draft || {};
  const editing = !!lease;
  mainContent.innerHTML = `
    <h2>${editing ? 'Modifier le' : 'Nouveau'} bail</h2>
    <form id="lease-form">
      <div class="form-group">
        <label for="lease-property">Bien loué :</label>
        <select id="lease-property" required><option value="">Sélectionne un bien</option></select>
      </div>
      <div class="form-group">
        <label for="lease-tenant">Locataire :</label>
        <select id="lease-tenant" required><option value="">Sélectionne un client</option></select>
      </div>
      <div class="form-group">
        <label for="lease-landlord">Propriétaire bailleur :</label>
        <select id="lease-landlord"><option value="">Non renseigné</option></select>
        <small class="item-meta">Facultatif — le bail peut être saisi avant que sa fiche n'existe.</small>
      </div>
      <div class="form-group">
        <label for="lease-start">Début du bail :</label>
        <input type="date" id="lease-start" value="${escAttr(v.start_date || new Date().toISOString().split('T')[0])}" required>
        <small class="item-meta" id="lease-start-echo"></small>
      </div>
      <div class="form-group">
        <label for="lease-duration">Durée (mois) :</label>
        <input type="number" id="lease-duration" min="1" value="${escAttr(v.duration_months || '')}" placeholder="Laisser vide pour une durée indéterminée">
      </div>
      <div class="form-group">
        <label for="lease-rent">Loyer mensuel (FCFA) :</label>
        <input type="number" id="lease-rent" min="1" value="${escAttr(v.rent_amount || '')}" required>
      </div>
      <div class="form-group">
        <label for="lease-day">Jour d'échéance :</label>
        <input type="number" id="lease-day" min="1" max="28" value="${escAttr(v.payment_day || 5)}" required>
        <small class="item-meta">Entre 1 et 28 : un bail au 31 n'aurait pas d'échéance en février.</small>
      </div>
      <div class="form-group">
        <label for="lease-caution">Caution (mois) :</label>
        <input type="number" id="lease-caution" min="0" value="${escAttr(v.caution_months != null ? v.caution_months : 0)}">
      </div>
      <div class="form-group">
        <label for="lease-avance">Avance (mois) :</label>
        <input type="number" id="lease-avance" min="0" value="${escAttr(v.avance_months != null ? v.avance_months : 0)}">
      </div>
      <div class="form-group">
        <label for="lease-commission">Commission de gérance (%) :</label>
        <input type="number" id="lease-commission" min="0" max="100" step="0.5" value="${escAttr(v.commission_rate != null ? v.commission_rate : 0)}">
        <small class="item-meta">Se facture à part, avec le module Facture.</small>
      </div>
      ${editing ? `<div class="form-group">
        <label for="lease-status">Statut :</label>
        <select id="lease-status">
          <option value="active"    ${v.status === 'active' ? 'selected' : ''}>En cours</option>
          <option value="suspended" ${v.status === 'suspended' ? 'selected' : ''}>Suspendu</option>
          <option value="ended"     ${v.status === 'ended' ? 'selected' : ''}>Terminé</option>
        </select>
      </div>` : ''}
      <div class="form-group">
        <label for="lease-notes">Notes :</label>
        <textarea id="lease-notes">${escHtml(v.notes || '')}</textarea>
      </div>
      <button type="submit" class="btn btn-primary">${editing ? 'Enregistrer' : 'Créer le bail'}</button>
      <button type="button" onclick="showLeases()" class="btn btn-outline">Annuler</button>
    </form>
  `;

  attachDateEcho('lease-start', 'lease-start-echo');
  populateSelect('lease-property', 'properties', 'title', v.property_id);
  populateSelect('lease-tenant', 'clients', 'name', v.tenant_id);
  populateSelect('lease-landlord', 'clients', 'name', v.landlord_id);

  document.getElementById('lease-form').addEventListener('submit', (e) => {
    e.preventDefault();
    saveLease(editing ? lease.id : null);
  });
}

async function saveLease(id) {
  const lease = {
    property_id: document.getElementById('lease-property').value || null,
    tenant_id: document.getElementById('lease-tenant').value || null,
    landlord_id: document.getElementById('lease-landlord').value || null,
    start_date: document.getElementById('lease-start').value,
    duration_months: document.getElementById('lease-duration').value || null,
    rent_amount: document.getElementById('lease-rent').value,
    payment_day: document.getElementById('lease-day').value,
    caution_months: document.getElementById('lease-caution').value || 0,
    avance_months: document.getElementById('lease-avance').value || 0,
    commission_rate: document.getElementById('lease-commission').value || 0,
    notes: document.getElementById('lease-notes').value || null
  };
  const statusEl = document.getElementById('lease-status');
  if (statusEl) lease.status = statusEl.value;

  try {
    if (id) {
      const { error } = await supabaseClient.from('leases').update(lease).eq('id', id);
      if (error) throw error;
      UI.toast('Bail mis à jour', 'success');
    } else {
      const { data, error } = await supabaseClient.from('leases').insert([lease]).select().single();
      if (error) throw error;
      /* Le bien passe en loué : sans ça il continuerait d'être proposé aux
         clients en recherche, et on ferait visiter un appartement occupé. */
      await supabaseClient.from('properties').update({ status: 'rented' }).eq('id', lease.property_id);
      UI.toast('Bail créé — génère maintenant les échéances', 'success');
      showLeaseDetail(data.id);
      return;
    }
    showLeases();
  } catch (e) {
    console.error('[gerance] saveLease:', e);
    /* L'index unique sur (property_id) where status='active' remonte ici.
       Le message brut de PostgREST ne dirait rien à l'agent. */
    if (String(e.message || '').indexOf('uniq_lease_active_property') !== -1) {
      UI.toast('Ce bien porte déjà un bail en cours. Clos-le avant d’en créer un autre.', 'error');
      return;
    }
    UI.handleError(e);
  }
}

/* ─────────────── SIGNALEMENTS ─────────────── */

function incidentRow(i, bienNom) {
  const badge = i.status === 'resolu' ? 'src-site' : 'src-crm';
  return `<div class="list-item${i.status !== 'resolu' && i.urgency === 'urgente' ? ' attention' : ''}">
    <div>
      <strong>${escHtml(i.title)}</strong>
      <span class="src-badge ${badge}">${INCIDENT_STATUS_FR[i.status] || i.status}</span>
      ${i.urgency === 'urgente' && i.status !== 'resolu' ? '<span class="src-badge src-crm">URGENT</span>' : ''}
      <div class="item-meta">${bienNom ? escHtml(bienNom) + ' · ' : ''}Signalé par ${REPORTED_BY_FR[i.reported_by] || '—'} le ${formatDate(i.reported_at)}</div>
      ${i.description ? `<div class="item-meta">${escHtml(i.description)}</div>` : ''}
      ${i.cost != null ? `<div class="item-meta">Coût : ${formatMoney(i.cost)} FCFA</div>` : ''}
      ${i.resolution ? `<div class="item-meta">Résolution : ${escHtml(i.resolution)}</div>` : ''}
    </div>
    <div><button onclick="editIncident(${Number(i.id)})" class="edit-btn" title="Modifier">${ICON_EDIT}</button></div>
  </div>`;
}

const incidentsView = { showAll: false };

async function showIncidents() {
  UI.showLoading();
  const [incidents, properties] = await Promise.all([getAll('incidents'), getAll('properties')]);
  const parBien = new Map(properties.map(p => [String(p.id), p]));

  const rows = (incidentsView.showAll ? incidents : incidents.filter(i => i.status !== 'resolu'))
    .sort((a, b) => String(b.reported_at || '').localeCompare(String(a.reported_at || '')));
  const ouverts = incidents.filter(i => i.status !== 'resolu').length;

  mainContent.innerHTML = `
    <h2>Signalements</h2>
    <div class="toolbar">
      <button onclick="showIncidentForm()" class="btn btn-primary">Nouveau signalement</button>
      <button onclick="toggleIncidentFilter()" class="ghost-btn">${incidentsView.showAll ? 'Voir les non résolus' : 'Voir tous'}</button>
      <button onclick="showLeases()" class="ghost-btn">Retour aux baux</button>
    </div>
    <p class="item-meta">${rows.length} affiché(s) · ${ouverts} non résolu(s)</p>
    <div class="list">
      ${rows.length ? rows.map(i => {
        const b = parBien.get(String(i.property_id));
        return incidentRow(i, (b && b.title) || 'Bien #' + i.property_id);
      }).join('') : `<div class="empty-state"><p><strong>Aucun signalement${incidentsView.showAll ? '' : ' en cours'}.</strong></p>
        <p>Un signalement est un problème sur un bien — fuite, panne, dégradation —
        avec son cycle de vie : ouvert, en cours, résolu.</p></div>`}
    </div>
  `;
}

function toggleIncidentFilter() {
  incidentsView.showAll = !incidentsView.showAll;
  showIncidents();
}

async function editIncident(id) {
  const rows = await getAll('incidents');
  const i = rows.find(x => String(x.id) === String(id));
  if (i) showIncidentForm(i);
}

function showIncidentForm(incident = null, draft = null, back = null) {
  const v = incident || draft || {};
  const editing = !!incident;
  const retour = back && back.indexOf('lease-') === 0
    ? 'showLeaseDetail(' + Number(back.slice(6)) + ')'
    : 'showIncidents()';

  mainContent.innerHTML = `
    <h2>${editing ? 'Modifier le' : 'Nouveau'} signalement</h2>
    <form id="incident-form">
      <div class="form-group">
        <label for="incident-property">Bien concerné :</label>
        <select id="incident-property" required><option value="">Sélectionne un bien</option></select>
      </div>
      <div class="form-group">
        <label for="incident-title">Objet :</label>
        <input type="text" id="incident-title" value="${escAttr(v.title || '')}" required placeholder="Fuite d'eau à la cuisine">
      </div>
      <div class="form-group">
        <label for="incident-desc">Description :</label>
        <textarea id="incident-desc">${escHtml(v.description || '')}</textarea>
      </div>
      <div class="form-group">
        <label for="incident-by">Signalé par :</label>
        <select id="incident-by">
          <option value="tenant"   ${(v.reported_by || 'tenant') === 'tenant' ? 'selected' : ''}>Locataire</option>
          <option value="landlord" ${v.reported_by === 'landlord' ? 'selected' : ''}>Propriétaire</option>
          <option value="agency"   ${v.reported_by === 'agency' ? 'selected' : ''}>Agence</option>
        </select>
      </div>
      <div class="form-group">
        <label for="incident-date">Date du signalement :</label>
        <input type="date" id="incident-date" value="${escAttr(v.reported_at || new Date().toISOString().split('T')[0])}" required>
      </div>
      <div class="form-group">
        <label for="incident-urgency">Urgence :</label>
        <select id="incident-urgency">
          <option value="basse"   ${v.urgency === 'basse' ? 'selected' : ''}>Basse</option>
          <option value="normale" ${(v.urgency || 'normale') === 'normale' ? 'selected' : ''}>Normale</option>
          <option value="urgente" ${v.urgency === 'urgente' ? 'selected' : ''}>Urgente</option>
        </select>
      </div>
      <div class="form-group">
        <label for="incident-status">État :</label>
        <select id="incident-status">
          <option value="ouvert"   ${(v.status || 'ouvert') === 'ouvert' ? 'selected' : ''}>Ouvert</option>
          <option value="en_cours" ${v.status === 'en_cours' ? 'selected' : ''}>En cours</option>
          <option value="resolu"   ${v.status === 'resolu' ? 'selected' : ''}>Résolu</option>
        </select>
      </div>
      <div class="form-group">
        <label for="incident-cost">Coût de l'intervention (FCFA) :</label>
        <input type="number" id="incident-cost" min="0" value="${escAttr(v.cost != null ? v.cost : '')}" placeholder="Laisser vide tant qu'on ne sait pas">
      </div>
      <div class="form-group">
        <label for="incident-resolution">Résolution :</label>
        <textarea id="incident-resolution" placeholder="Ce qui a été fait">${escHtml(v.resolution || '')}</textarea>
      </div>
      <button type="submit" class="btn btn-primary">${editing ? 'Enregistrer' : 'Enregistrer le signalement'}</button>
      <button type="button" onclick="${retour}" class="btn btn-outline">Annuler</button>
    </form>
  `;

  populateSelect('incident-property', 'properties', 'title', v.property_id);
  document.getElementById('incident-form').addEventListener('submit', (e) => {
    e.preventDefault();
    saveIncident(editing ? incident.id : null, v.lease_id || null, back);
  });
}

async function saveIncident(id, leaseId, back) {
  const statut = document.getElementById('incident-status').value;
  const incident = {
    property_id: document.getElementById('incident-property').value || null,
    title: document.getElementById('incident-title').value,
    description: document.getElementById('incident-desc').value || null,
    reported_by: document.getElementById('incident-by').value,
    reported_at: document.getElementById('incident-date').value,
    urgency: document.getElementById('incident-urgency').value,
    status: statut,
    cost: document.getElementById('incident-cost').value || null,
    resolution: document.getElementById('incident-resolution').value || null,
    /* Horodaté à la clôture, et effacé si on rouvre : une date de résolution
       sur un signalement rouvert ferait croire le problème réglé. */
    resolved_at: statut === 'resolu' ? new Date().toISOString().split('T')[0] : null
  };
  if (leaseId) incident.lease_id = leaseId;

  try {
    if (id) {
      const { error } = await supabaseClient.from('incidents').update(incident).eq('id', id);
      if (error) throw error;
    } else {
      const { error } = await supabaseClient.from('incidents').insert([incident]);
      if (error) throw error;
    }
    UI.toast('Signalement enregistré', 'success');
    if (back && back.indexOf('lease-') === 0) showLeaseDetail(Number(back.slice(6)));
    else showIncidents();
  } catch (e) {
    console.error('[gerance] saveIncident:', e);
    UI.handleError(e);
  }
}

/* ═══════════════════════════════════════════════════════════════════
   IMMEUBLES ET LOGEMENTS — la structure du portefeuille

   `properties` était plat : un immeuble et ses appartements y étaient des
   lignes sans lien. On ne pouvait donc ni lister les logements d'un immeuble,
   ni compter ceux qui sont loués, ni présenter un portefeuille par
   propriétaire.

   Chaque logement est une VRAIE ligne `properties` pointant vers l'immeuble
   par `parent_id`, et non un compteur sur l'immeuble : les loyers diffèrent
   d'un appartement à l'autre, donc chacun porte son prix, son statut, son
   bail et son locataire.
   ═══════════════════════════════════════════════════════════════════ */

/* « RDC », « 1er étage », « 4e étage ». Le rez-de-chaussée est l'étage 0 :
   un entier se trie dans l'ordre du bâtiment, là où un texte placerait
   « 10e » avant « 2e ». */
function floorLabel(n) {
  const e = Number(n);
  if (!Number.isFinite(e)) return '';
  if (e === 0) return 'RDC';
  if (e === 1) return '1er étage';
  return e + 'e étage';
}

function unitTitle(immeubleNom, etage, libelle) {
  return [immeubleNom, floorLabel(etage), libelle].filter(Boolean).join(' — ');
}

/* Ce qui décrit un logement en un coup d'œil : « 2 ch · 2 dch · meublé ». */
function unitSpec(u) {
  const bits = [];
  if (u.bedrooms) bits.push(Number(u.bedrooms) + ' ch');
  if (u.bathrooms) bits.push(Number(u.bathrooms) + ' dch');
  if (u.furnished) bits.push('meublé');
  if (u.type && typeof TYPE_FR !== 'undefined' && TYPE_FR[u.type]) bits.unshift(TYPE_FR[u.type]);
  return bits.join(' · ');
}

/* ─────────────── PORTEFEUILLE PAR PROPRIÉTAIRE ─────────────── */

async function showLandlords() {
  UI.showLoading();
  const [properties, clients, leases] = await Promise.all([
    getAll('properties'), getAll('clients'), getAll('leases')
  ]);

  const parClient = new Map(clients.map(c => [String(c.id), c]));
  const bauxActifs = new Set(leases.filter(l => l.status === 'active').map(l => String(l.property_id)));

  /* Regroupement par propriétaire. Les biens sans bailleur forment un groupe
     à part plutôt que d'être tus : c'est la liste de ce qui reste à
     renseigner, et la cacher la rendrait invisible. */
  const groupes = new Map();
  properties.forEach(p => {
    const k = p.landlord_id ? String(p.landlord_id) : '';
    if (!groupes.has(k)) groupes.set(k, []);
    groupes.get(k).push(p);
  });

  const ordre = [...groupes.keys()].sort((a, b) => {
    if (!a) return 1;
    if (!b) return -1;
    const na = (parClient.get(a) || {}).name || '';
    const nb = (parClient.get(b) || {}).name || '';
    return na.localeCompare(nb);
  });

  mainContent.innerHTML = `
    <h2>Portefeuille par propriétaire</h2>
    <div class="toolbar">
      <button onclick="showBuildingForm()" class="btn btn-primary">Nouvel immeuble</button>
      <button onclick="showLeases()" class="ghost-btn">Retour aux baux</button>
    </div>
    ${ordre.length ? ordre.map(k => {
      const prop = k ? parClient.get(k) : null;
      const biens = groupes.get(k);
      const immeubles = biens.filter(b => b.type === 'building');
      const logements = biens.filter(b => b.parent_id);
      const isoles = biens.filter(b => !b.parent_id && b.type !== 'building');
      const unites = logements.concat(isoles);
      const loues = unites.filter(u => bauxActifs.has(String(u.id))).length;
      const loyers = unites.reduce((s, u) => s + (bauxActifs.has(String(u.id)) ? (Number(u.price) || 0) : 0), 0);

      return `<div class="match-card">
        <div class="match-head">
          <strong>${escHtml(prop ? prop.name : 'Propriétaire non renseigné')}</strong>
          ${prop && prop.phone ? `<span class="item-meta">${escHtml(prop.phone)}</span>` : ''}
          <span class="src-badge src-site">${unites.length} logement(s) · ${loues} loué(s)</span>
        </div>
        <p class="item-meta">${loyers ? formatMoney(loyers) + ' FCFA de loyers en cours' : 'Aucun loyer en cours'}</p>
        ${prop && immeubles.length ? `<div class="toolbar">
          <button onclick="showGeranceInvoice(${Number(k)})" class="btn btn-outline">Facturer la gérance</button>
        </div>` : ''}
        <div class="list">
          ${immeubles.map(im => {
            const siens = logements.filter(u => String(u.parent_id) === String(im.id));
            const sl = siens.filter(u => bauxActifs.has(String(u.id))).length;
            return `<div class="list-item">
              <div><strong>${escHtml(im.title)}</strong>
                <div class="item-meta">${escHtml(im.district || im.address || '')} · ${siens.length} logement(s) · ${sl} loué(s)</div>
              </div>
              <div><button onclick="showBuilding(${Number(im.id)})" class="btn btn-outline">Ouvrir</button></div>
            </div>`;
          }).join('')}
          ${isoles.map(b => `<div class="list-item">
            <div><strong>${escHtml(b.title)}</strong>
              <div class="item-meta">Bien isolé · ${escHtml(b.district || '')} ${b.price ? '· ' + formatMoney(b.price) + ' FCFA' : ''}</div>
            </div>
            <div><span class="src-badge ${bauxActifs.has(String(b.id)) ? 'src-site' : 'src-crm'}">${bauxActifs.has(String(b.id)) ? 'Loué' : 'Libre'}</span></div>
          </div>`).join('')}
        </div>
      </div>`;
    }).join('') : `<div class="empty-state"><p><strong>Aucun bien enregistré.</strong></p>
      <p>Commence par créer un immeuble : tu décris sa composition une fois,
      et chaque logement devient une fiche que tu peux louer séparément.</p></div>`}
  `;
}

/* ─────────────── FICHE D'UN IMMEUBLE ─────────────── */

async function showBuilding(id) {
  UI.showLoading();
  const [properties, clients, leases] = await Promise.all([
    getAll('properties'), getAll('clients'), getAll('leases')
  ]);

  const im = properties.find(p => String(p.id) === String(id));
  if (!im) { mainContent.innerHTML = '<h2>Immeuble introuvable</h2>'; return; }

  const prop = clients.find(c => String(c.id) === String(im.landlord_id));
  const bailParBien = new Map(
    leases.filter(l => l.status === 'active').map(l => [String(l.property_id), l])
  );
  const parClient = new Map(clients.map(c => [String(c.id), c]));

  /* Ordre du bâtiment : étage puis libellé. Sans le tri sur l'entier `floor`,
     le 10e étage s'intercalerait entre le 1er et le 2e. */
  const unites = properties
    .filter(p => String(p.parent_id) === String(im.id))
    .sort((a, b) => (Number(a.floor) || 0) - (Number(b.floor) || 0)
                 || String(a.unit_label || '').localeCompare(String(b.unit_label || '')));

  const loues = unites.filter(u => bailParBien.has(String(u.id))).length;
  const loyersEnCours = unites.reduce((s, u) =>
    s + (bailParBien.has(String(u.id)) ? (Number(bailParBien.get(String(u.id)).rent_amount) || 0) : 0), 0);
  const potentiel = unites.reduce((s, u) => s + (Number(u.price) || 0), 0);

  /* Les logements groupés par étage, pour que la fiche se lise comme le
     bâtiment et non comme une liste à plat. */
  const etages = new Map();
  unites.forEach(u => {
    const e = Number(u.floor) || 0;
    if (!etages.has(e)) etages.set(e, []);
    etages.get(e).push(u);
  });

  mainContent.innerHTML = `
    <h2>${escHtml(im.title)}</h2>
    <p class="item-meta">${escHtml(im.address || '')}${im.district ? ' · ' + escHtml(im.district) : ''}</p>

    <div class="dashboard">
      <div class="card"><h3>Logements</h3><p class="metric">${unites.length}</p><small>${loues} loué(s) · ${unites.length - loues} libre(s)</small></div>
      <div class="card"><h3>Loyers en cours</h3><p class="metric">${formatMoney(loyersEnCours)}</p><small>FCFA par mois</small></div>
      <div class="card"><h3>Potentiel</h3><p class="metric">${formatMoney(potentiel)}</p><small>FCFA si tout est loué</small></div>
      <div class="card"><h3>Propriétaire</h3><p class="metric" style="font-size:1.1rem">${escHtml(prop ? prop.name : 'Non renseigné')}</p><small>${escHtml((prop && prop.phone) || '')}</small></div>
    </div>

    <div class="toolbar">
      <button onclick="showUnitForm(null, {parent_id:${Number(im.id)}}, ${Number(im.id)})" class="btn btn-primary">Ajouter un logement</button>
      <button onclick="showBuildingForm(${Number(im.id)})" class="ghost-btn">Modifier l'immeuble</button>
      ${im.landlord_id ? `<button onclick="showGeranceInvoice(${Number(im.landlord_id)}, ${Number(im.id)})" class="ghost-btn">Facturer la gérance</button>` : ''}
      <button onclick="showLandlords()" class="ghost-btn">Retour au portefeuille</button>
    </div>

    ${unites.length ? [...etages.keys()].sort((a, b) => a - b).map(e => `
      <h3>${floorLabel(e)}</h3>
      <div class="list">
        ${etages.get(e).map(u => {
          const bail = bailParBien.get(String(u.id));
          const loc = bail ? parClient.get(String(bail.tenant_id)) : null;
          return `<div class="list-item">
            <div>
              <strong>${escHtml(u.unit_label || u.title)}</strong>
              <span class="src-badge ${bail ? 'src-site' : 'src-crm'}">${bail ? 'Loué' : 'Libre'}</span>
              <div class="item-meta">${escHtml(unitSpec(u) || '—')}</div>
              <div class="item-meta">${bail
                ? formatMoney(bail.rent_amount) + ' FCFA/mois · ' + escHtml((loc && loc.name) || 'Locataire #' + bail.tenant_id)
                : (u.price ? formatMoney(u.price) + ' FCFA/mois demandés' : 'Loyer non renseigné')}</div>
            </div>
            <div>
              ${bail
                ? `<button onclick="showLeaseDetail(${Number(bail.id)})" class="btn btn-outline">Le bail</button>`
                : `<button onclick="showLeaseForm(null, {property_id:${Number(u.id)}, landlord_id:${Number(u.landlord_id) || 0}, rent_amount:${Number(u.price) || 0}})" class="btn btn-outline">Louer</button>`}
              <button onclick="editUnit(${Number(u.id)}, ${Number(im.id)})" class="edit-btn" title="Modifier le logement">${ICON_EDIT}</button>
            </div>
          </div>`;
        }).join('')}
      </div>`).join('')
      : `<div class="empty-state"><p><strong>Cet immeuble n'a aucun logement.</strong></p>
         <p>Modifie l'immeuble pour en décrire la composition, ou ajoute les logements un par un.</p></div>`}
  `;
}

/* ─────────────── CRÉATION D'UN IMMEUBLE, AVEC SA COMPOSITION ─────────────── */

async function showBuildingForm(id = null) {
  let im = null;
  if (id) {
    const rows = await getAll('properties');
    im = rows.find(p => String(p.id) === String(id)) || null;
  }
  const v = im || {};
  const editing = !!im;

  mainContent.innerHTML = `
    <h2>${editing ? "Modifier l'immeuble" : 'Nouvel immeuble'}</h2>
    <form id="building-form">
      <div class="form-group">
        <label for="b-title">Nom de l'immeuble :</label>
        <input type="text" id="b-title" value="${escAttr(v.title || '')}" required placeholder="Immeuble Makepe">
      </div>
      <div class="form-group">
        <label for="b-landlord">Propriétaire :</label>
        <select id="b-landlord"><option value="">Non renseigné</option></select>
        <small class="item-meta">Chaque logement créé en hérite, et peut ensuite le surcharger.</small>
      </div>
      <div class="form-group">
        <label for="b-address">Adresse :</label>
        <input type="text" id="b-address" value="${escAttr(v.address || '')}" required>
      </div>
      <div class="form-group">
        <label for="b-district">Quartier :</label>
        <input type="text" id="b-district" value="${escAttr(v.district || '')}" placeholder="Makepe">
      </div>
      <div class="form-group">
        <label for="b-notes">Description :</label>
        <textarea id="b-notes">${escHtml(v.description || '')}</textarea>
      </div>

      ${editing ? '' : `
      <h3>Composition</h3>
      <p class="item-meta">Les logements sont créés d'un coup, puis tu ajustes chacun —
      loyer, chambres, douches. Laisse à 0 pour créer l'immeuble seul et ajouter
      les logements un par un.</p>
      <div class="form-group">
        <label for="b-floors">Nombre d'étages (hors rez-de-chaussée) :</label>
        <input type="number" id="b-floors" min="0" max="30" value="2">
      </div>
      <div class="form-group">
        <label for="b-rdc">Logements au rez-de-chaussée :</label>
        <input type="number" id="b-rdc" min="0" max="20" value="0">
      </div>
      <div class="form-group">
        <label for="b-per-floor">Logements par étage :</label>
        <input type="number" id="b-per-floor" min="0" max="20" value="2">
      </div>
      <div class="form-group">
        <label for="b-unit-type">Type des logements :</label>
        <select id="b-unit-type">
          ${Object.keys(TYPE_FR).map(t => `<option value="${escAttr(t)}" ${t === 'apartment' ? 'selected' : ''}>${escHtml(TYPE_FR[t])}</option>`).join('')}
        </select>
      </div>
      <div class="form-group">
        <label for="b-bed">Chambres par logement :</label>
        <input type="number" id="b-bed" min="0" max="10" value="2">
      </div>
      <div class="form-group">
        <label for="b-bath">Douches par logement :</label>
        <input type="number" id="b-bath" min="0" max="10" value="1">
      </div>
      <div class="form-group">
        <label for="b-rent">Loyer mensuel par défaut (FCFA) :</label>
        <input type="number" id="b-rent" min="0" value="" placeholder="Ajustable logement par logement">
      </div>`}

      <button type="submit" class="btn btn-primary">${editing ? 'Enregistrer' : "Créer l'immeuble"}</button>
      <button type="button" onclick="${editing ? 'showBuilding(' + Number(id) + ')' : 'showLandlords()'}" class="btn btn-outline">Annuler</button>
    </form>
  `;

  populateSelect('b-landlord', 'clients', 'name', v.landlord_id);

  document.getElementById('building-form').addEventListener('submit', (e) => {
    e.preventDefault();
    saveBuilding(editing ? im.id : null);
  });
}

async function saveBuilding(id) {
  const titre = document.getElementById('b-title').value.trim();
  const immeuble = {
    title: titre,
    type: 'building',
    address: document.getElementById('b-address').value.trim(),
    district: document.getElementById('b-district').value.trim() || null,
    description: document.getElementById('b-notes').value || null,
    landlord_id: document.getElementById('b-landlord').value || null,
    rent_sale: 'rent',
    status: 'available'
  };

  try {
    if (id) {
      const { error } = await supabaseClient.from('properties').update(immeuble).eq('id', id);
      if (error) throw error;
      UI.toast('Immeuble mis à jour', 'success');
      showBuilding(id);
      return;
    }

    const { data, error } = await supabaseClient
      .from('properties').insert([immeuble]).select().single();
    if (error) throw error;

    const etages = Number(document.getElementById('b-floors').value) || 0;
    const auRdc = Number(document.getElementById('b-rdc').value) || 0;
    const parEtage = Number(document.getElementById('b-per-floor').value) || 0;

    const modele = {
      type: document.getElementById('b-unit-type').value,
      bedrooms: Number(document.getElementById('b-bed').value) || null,
      bathrooms: Number(document.getElementById('b-bath').value) || null,
      price: Number(document.getElementById('b-rent').value) || null
    };

    const unites = [];
    const poser = (etage, nb) => {
      for (let k = 1; k <= nb; k++) {
        const libelle = 'App ' + k;
        unites.push(Object.assign({}, modele, {
          parent_id: data.id,
          landlord_id: immeuble.landlord_id,
          floor: etage,
          unit_label: libelle,
          /* Le titre reste la désignation complète : c'est lui que cherche la
             barre de recherche des Propriétés, et « App 2 » seul n'y
             distinguerait pas deux immeubles. */
          title: unitTitle(titre, etage, libelle),
          address: immeuble.address,
          district: immeuble.district,
          rent_sale: 'rent',
          status: 'available',
          source: 'crm'
        }));
      }
    };
    poser(0, auRdc);
    for (let e = 1; e <= etages; e++) poser(e, parEtage);

    if (unites.length) {
      const { error: eu } = await supabaseClient.from('properties').insert(unites);
      /* L'immeuble est créé : un échec ici ne doit pas le perdre. On le dit,
         et l'agent ajoute les logements un par un depuis la fiche. */
      if (eu) {
        console.error('[immeubles] creation des logements:', eu);
        UI.toast('Immeuble créé, mais les logements ont échoué : ' + eu.message, 'error');
        showBuilding(data.id);
        return;
      }
    }

    UI.toast(unites.length
      ? 'Immeuble créé avec ' + unites.length + ' logement(s)'
      : 'Immeuble créé', 'success');
    showBuilding(data.id);
  } catch (e) {
    console.error('[immeubles] saveBuilding:', e);
    UI.handleError(e);
  }
}

/* ─────────────── UN LOGEMENT ───────────────

   Formulaire distinct de celui des biens : un logement HÉRITE de l'adresse et
   du quartier de son immeuble. Les redemander inviterait à les faire diverger,
   et il faudrait ensuite deviner lequel fait foi. */

async function editUnit(id, buildingId) {
  const rows = await getAll('properties');
  const u = rows.find(p => String(p.id) === String(id));
  if (u) showUnitForm(u, null, buildingId || u.parent_id);
}

function showUnitForm(unit = null, draft = null, buildingId = null) {
  const v = unit || draft || {};
  const editing = !!unit;
  const retour = 'showBuilding(' + Number(buildingId || v.parent_id || 0) + ')';

  mainContent.innerHTML = `
    <h2>${editing ? 'Modifier le' : 'Nouveau'} logement</h2>
    <form id="unit-form">
      <div class="form-group">
        <label for="u-label">Libellé :</label>
        <input type="text" id="u-label" value="${escAttr(v.unit_label || '')}" required placeholder="App 3, Porte gauche, Boutique A">
      </div>
      <div class="form-group">
        <label for="u-floor">Étage :</label>
        <input type="number" id="u-floor" min="0" max="30" value="${escAttr(v.floor != null ? v.floor : 0)}" required>
        <small class="item-meta">0 pour le rez-de-chaussée.</small>
      </div>
      <div class="form-group">
        <label for="u-type">Type :</label>
        <select id="u-type">
          ${Object.keys(TYPE_FR).map(t => `<option value="${escAttr(t)}" ${(v.type || 'apartment') === t ? 'selected' : ''}>${escHtml(TYPE_FR[t])}</option>`).join('')}
        </select>
      </div>
      <div class="form-group">
        <label for="u-bed">Chambres :</label>
        <input type="number" id="u-bed" min="0" max="10" value="${escAttr(v.bedrooms != null ? v.bedrooms : '')}">
      </div>
      <div class="form-group">
        <label for="u-bath">Douches :</label>
        <input type="number" id="u-bath" min="0" max="10" value="${escAttr(v.bathrooms != null ? v.bathrooms : '')}">
      </div>
      <div class="form-group">
        <label for="u-price">Loyer mensuel demandé (FCFA) :</label>
        <input type="number" id="u-price" min="0" value="${escAttr(v.price || '')}">
        <small class="item-meta">Le loyer réellement convenu est porté par le bail.</small>
      </div>
      <div class="form-group">
        <label for="u-furnished">
          <input type="checkbox" id="u-furnished" ${v.furnished ? 'checked' : ''}> Meublé
        </label>
      </div>
      <div class="form-group">
        <label for="u-landlord">Propriétaire :</label>
        <select id="u-landlord"><option value="">Celui de l'immeuble</option></select>
        <small class="item-meta">À ne renseigner que si ce logement appartient à quelqu'un d'autre.</small>
      </div>
      <div class="form-group">
        <label for="u-desc">Description :</label>
        <textarea id="u-desc">${escHtml(v.description || '')}</textarea>
      </div>
      <button type="submit" class="btn btn-primary">${editing ? 'Enregistrer' : 'Ajouter le logement'}</button>
      <button type="button" onclick="${retour}" class="btn btn-outline">Annuler</button>
    </form>
  `;

  populateSelect('u-landlord', 'clients', 'name', v.landlord_id);
  document.getElementById('unit-form').addEventListener('submit', (e) => {
    e.preventDefault();
    saveUnit(editing ? unit.id : null, buildingId || v.parent_id);
  });
}

async function saveUnit(id, buildingId) {
  try {
    const biens = await getAll('properties');
    const im = biens.find(p => String(p.id) === String(buildingId));

    const libelle = document.getElementById('u-label').value.trim();
    const etage = Number(document.getElementById('u-floor').value) || 0;

    const unite = {
      parent_id: buildingId || null,
      unit_label: libelle,
      floor: etage,
      type: document.getElementById('u-type').value,
      bedrooms: Number(document.getElementById('u-bed').value) || null,
      bathrooms: Number(document.getElementById('u-bath').value) || null,
      price: Number(document.getElementById('u-price').value) || null,
      furnished: document.getElementById('u-furnished').checked,
      description: document.getElementById('u-desc').value || null,
      /* Vide = celui de l'immeuble. On RECOPIE au lieu de laisser NULL : une
         requête « les biens de ce propriétaire » doit répondre sans avoir à
         remonter la chaîne des parents. */
      landlord_id: document.getElementById('u-landlord').value || (im ? im.landlord_id : null) || null,
      /* Hérités de l'immeuble, jamais saisis deux fois. */
      title: unitTitle(im ? im.title : '', etage, libelle),
      address: im ? im.address : '',
      district: im ? im.district : null,
      rent_sale: 'rent',
      source: 'crm'
    };
    if (!id) unite.status = 'available';

    if (id) {
      const { error } = await supabaseClient.from('properties').update(unite).eq('id', id);
      if (error) throw error;
    } else {
      const { error } = await supabaseClient.from('properties').insert([unite]);
      if (error) throw error;
    }
    UI.toast('Logement enregistré', 'success');
    showBuilding(buildingId);
  } catch (e) {
    console.error('[immeubles] saveUnit:', e);
    UI.handleError(e);
  }
}


/* ═══════════════ FACTURE DE GÉRANCE ═══════════════

   Demandé le 27/11/2026, pour les immeubles de Makepe et de Denver
   (Bonamoussadi), qui ont le même propriétaire.

   Ce que décide l'utilisateur :
     · UNE facture par propriétaire, qui regroupe ses immeubles, avec un
       sous-total par immeuble ;
     · la commission porte sur les loyers ENCAISSÉS. Un loyer resté
       impayé ne rapporte rien à l'agence : il est signalé, pas facturé ;
     · la période est libre (mois de début, mois de fin). Plus tard ce sera
       tous les six mois — c'est la même chose avec un écart de six mois.

   Le rattachement à la période se fait sur `payments.period`, le MOIS
   COUVERT par le loyer, et non sur la date d'encaissement : « les loyers de
   juin à novembre » est ce que le propriétaire lit et vérifie.

   Garde contre la double facturation : chaque ligne enregistre les
   identifiants des loyers qu'elle facture (`payment_ids`). Un loyer déjà
   porté par une facture non annulée n'est plus proposé. Sans cela, deux
   périodes qui se chevauchent factureraient deux fois le même mois.

   Le CRM prépare, la page Facture émet : le brouillon passe par le
   localStorage (`GERANCE_DRAFT_KEY`), et la numérotation, l'enregistrement,
   le PDF et le reçu restent ceux de facture.html, sans copie. */

const GERANCE_DRAFT_KEY = 'slcm_facture_gerance_draft';

/* « juin à novembre 2026 (6 mois) », ou la liste si les mois ne se suivent
   pas : « juin 2026, août 2026 ». */
function geranceMonthsLabel(periods) {
  const p = [...new Set(periods || [])].sort();
  if (!p.length) return '';
  const suivis = p.every((x, i) => i === 0 || x === addMonths(p[i - 1], 1));
  if (p.length === 1) return periodLabel(p[0]);
  if (!suivis) return p.map(periodLabel).join(', ');
  const [m1, a1] = periodLabel(p[0]).split(' ');
  const fin = periodLabel(p[p.length - 1]);
  return (a1 === fin.split(' ')[1] ? m1 : m1 + ' ' + a1) + ' à ' + fin + ' (' + p.length + ' mois)';
}

/* Fonction PURE : tout lui est donné, rien n'est lu en base. C'est elle que
   vérifie tests/test-facture-gerance.js.

   `invoiced` : Map (ou Set) des identifiants de loyers déjà facturés. */
function geranceInvoiceData(o) {
  const properties = o.properties || [], leases = o.leases || [];
  const payments = o.payments || [], clients = o.clients || [];
  const deja = o.invoiced || new Set();
  const parBien = new Map(properties.map(p => [String(p.id), p]));
  const parClient = new Map(clients.map(c => [String(c.id), c]));

  const groups = [];
  /* sansEcheance : baux en cours qui n'ont AUCUN loyer sur la période —
     échéances jamais générées. Cas réel du 27/11/2026 : 4 baux sur 5 des
     immeubles Makepe et Denver étaient dans ce cas, et l'aperçu les taisait.
     La facture paraissait incomplète sans dire pourquoi. */
  const alertes = { sansTaux: [], nonEncaisses: [], dejaFactures: 0, sansEcheance: [] };

  (o.buildingIds || []).forEach(bid => {
    const im = parBien.get(String(bid));
    if (!im) return;

    /* Un logement en indivision peut avoir un autre propriétaire que son
       immeuble : il ne figure que sur la facture de SON propriétaire. */
    const unites = properties
      .filter(u => String(u.parent_id) === String(im.id)
                && String(u.landlord_id || im.landlord_id || '') === String(o.landlordId))
      .sort((a, b) => (Number(a.floor) || 0) - (Number(b.floor) || 0)
                   || String(a.unit_label || '').localeCompare(String(b.unit_label || '')));

    const lignes = [];
    unites.forEach(u => {
      /* Tous les baux, pas seulement l'actif : un bail clos en cours de
         période a pu encaisser des loyers qui restent à facturer. */
      leases.filter(l => String(l.property_id) === String(u.id)).forEach(l => {
        const ech = payments.filter(p =>
          String(p.lease_id) === String(l.id)
          && (!p.kind || p.kind === 'rent')
          && p.period
          && String(p.period).slice(0, 10) >= o.from
          && String(p.period).slice(0, 10) <= o.to);

        const payes = ech.filter(p => p.status === 'paid');
        const nouveaux = payes.filter(p => !deja.has(String(p.id)));
        alertes.dejaFactures += payes.length - nouveaux.length;

        const loc = parClient.get(String(l.tenant_id));
        const nomLogement = [floorLabel(u.floor), u.unit_label].filter(Boolean).join(' — ') || u.title;

        if (!ech.length && l.status === 'active') {
          alertes.sansEcheance.push({
            logement: nomLogement, immeuble: im.title, lease_id: l.id,
            locataire: (loc && loc.name) || ''
          });
        }

        ech.filter(p => p.status !== 'paid').forEach(p => alertes.nonEncaisses.push({
          logement: nomLogement, immeuble: im.title,
          locataire: (loc && loc.name) || '', period: String(p.period).slice(0, 10),
          amount: Number(p.amount) || 0
        }));
        if (!nouveaux.length) return;

        const taux = Number(l.commission_rate) || 0;
        if (!taux) alertes.sansTaux.push({ logement: nomLogement, immeuble: im.title, lease_id: l.id });

        const base = nouveaux.reduce((s, p) => s + (Number(p.amount) || 0), 0);
        const mois = nouveaux.map(p => String(p.period).slice(0, 10)).sort();
        lignes.push({
          property_id: u.id,
          lease_id: l.id,
          label: nomLogement,
          detail1: 'Locataire : ' + ((loc && loc.name) || '—'),
          detail2: 'Loyers encaissés : ' + geranceMonthsLabel(mois),
          periods: mois,
          base: base,
          rate: taux,
          amount: Math.round(base * taux / 100),
          payment_ids: nouveaux.map(p => p.id)
        });
      });
    });

    groups.push({
      id: im.id,
      title: im.title,
      district: im.district || '',
      lignes: lignes,
      total: lignes.reduce((s, x) => s + x.amount, 0)
    });
  });

  return { groups: groups, total: groups.reduce((s, g) => s + g.total, 0), alertes: alertes };
}

/* La période proposée à l'ouverture : du premier au dernier mois qui ont un
   loyer PAYÉ et pas encore facturé. C'est exactement ce qui est facturable.

   Avant le 27/11/2026, l'écran proposait les six derniers mois révolus
   (mai à octobre ce jour-là) : les loyers de novembre et décembre, payés
   d'avance, n'apparaissaient pas, et rien ne disait qu'il fallait déplacer
   le mois de fin. Ces six mois ne restent qu'en repli, quand il n'y a rien
   à facturer. Fonction PURE : `moisCourant` est passé, pas lu. */
function geranceDefaultPeriod(o, moisCourant) {
  const tout = geranceInvoiceData(Object.assign({}, o, { from: '0000-01-01', to: '9999-12-01' }));
  const mois = [];
  tout.groups.forEach(g => g.lignes.forEach(l => (l.periods || []).forEach(p => mois.push(p))));
  if (!mois.length) {
    return { from: addMonths(moisCourant, -6), to: addMonths(moisCourant, -1) };
  }
  mois.sort();
  return { from: mois[0], to: mois[mois.length - 1] };
}

/* Les loyers déjà portés par une facture de gérance non annulée.
   null si la lecture échoue : on ne sait pas, et on le dit — mieux vaut
   un avertissement qu'une garde silencieusement absente. */
async function geranceInvoicedPayments() {
  const { data, error } = await supabaseClient
    .from('invoices')
    .select('id,invoice_number,status,line_items')
    .or('status.is.null,status.neq.annulee');
  if (error) {
    console.error('[gerance] lecture des factures:', error.message);
    return null;
  }
  const ids = new Map();
  (data || []).forEach(inv => (inv.line_items || []).forEach(it => {
    if (it && it.type === 'gerance' && Array.isArray(it.payment_ids)) {
      it.payment_ids.forEach(id => ids.set(String(id), inv.invoice_number));
    }
  }));
  return ids;
}

/* <input type="month"> parle en « 2026-06 » ; les périodes en « 2026-06-01 ». */
const monthToPeriod = (v) => (/^\d{4}-\d{2}$/.test(v || '') ? v + '-01' : null);

async function showGeranceInvoice(landlordId, buildingId = null) {
  UI.showLoading();
  const [properties, clients, leases, payments, invoiced] = await Promise.all([
    getAll('properties'), getAll('clients'), getAll('leases'), getAll('payments'),
    geranceInvoicedPayments()
  ]);

  const prop = clients.find(c => String(c.id) === String(landlordId));
  const immeubles = properties
    .filter(p => p.type === 'building' && String(p.landlord_id) === String(landlordId))
    .sort((a, b) => String(a.title || '').localeCompare(String(b.title || '')));

  if (!prop || !immeubles.length) {
    mainContent.innerHTML = `<h2>Facturer la gérance</h2>
      <div class="empty-state"><p><strong>Aucun immeuble rattaché à ce propriétaire.</strong></p>
      <p>Le propriétaire se renseigne sur la fiche de l'immeuble.</p></div>
      <button onclick="showLandlords()" class="btn btn-outline">Retour au portefeuille</button>`;
    return;
  }

  const choisis = new Set(buildingId ? [String(buildingId)] : immeubles.map(i => String(i.id)));
  const { from: defFrom, to: defTo } = geranceDefaultPeriod({
    landlordId, buildingIds: [...choisis], properties, leases, payments, clients,
    invoiced: invoiced || new Set()
  }, new Date().toISOString().slice(0, 7) + '-01');

  mainContent.innerHTML = `
    <h2>Facturer la gérance</h2>
    <p class="item-meta">${escHtml(prop.name)}${prop.phone ? ' · ' + escHtml(prop.phone) : ''}
      — commission sur les loyers <strong>encaissés</strong> de la période.</p>
    ${invoiced === null ? `<div class="alert-match"><p><strong>Les factures existantes n'ont pas pu être lues.</strong>
      Impossible de vérifier qu'un loyer n'a pas déjà été facturé : relis la période avant d'émettre.</p></div>` : ''}
    <form id="gi-form">
      <div class="form-group">
        <label>Immeubles :</label>
        ${immeubles.map(im => `<label class="check-line" style="font-weight:normal">
          <input type="checkbox" class="gi-building" value="${escAttr(im.id)}" ${choisis.has(String(im.id)) ? 'checked' : ''}>
          ${escHtml(im.title)}${im.district ? ' — ' + escHtml(im.district) : ''}
        </label>`).join('')}
      </div>
      <div class="form-group">
        <label for="gi-from">Du mois de :</label>
        <input type="month" id="gi-from" value="${defFrom.slice(0, 7)}" required>
      </div>
      <div class="form-group">
        <label for="gi-to">Au mois de (inclus) :</label>
        <input type="month" id="gi-to" value="${defTo.slice(0, 7)}" required>
      </div>
    </form>
    <div id="gi-preview"></div>
    <div class="toolbar">
      <button id="gi-go" type="button" class="btn btn-primary">Préparer la facture</button>
      <button onclick="showLandlords()" type="button" class="btn btn-outline">Retour au portefeuille</button>
    </div>
  `;

  let calcul = null, from = null, to = null;

  const rafraichir = () => {
    from = monthToPeriod(document.getElementById('gi-from').value);
    to = monthToPeriod(document.getElementById('gi-to').value);
    const ids = [...document.querySelectorAll('.gi-building:checked')].map(c => c.value);
    const zone = document.getElementById('gi-preview');

    if (!from || !to || from > to) {
      calcul = null;
      zone.innerHTML = '<p class="item-meta"><strong>Le mois de début doit précéder le mois de fin.</strong></p>';
      return;
    }
    calcul = geranceInvoiceData({
      landlordId, buildingIds: ids, from, to,
      properties, leases, payments, clients, invoiced: invoiced || new Set()
    });
    const a = calcul.alertes;

    zone.innerHTML = `
      ${calcul.groups.map(g => `
        <h3>${escHtml(g.title)}${g.district ? ' — ' + escHtml(g.district) : ''}</h3>
        <div class="list">
          ${g.lignes.length ? g.lignes.map(l => `<div class="list-item">
            <div><strong>${escHtml(l.label)}</strong>
              <div class="item-meta">${escHtml(l.detail1)}</div>
              <div class="item-meta">${escHtml(l.detail2)}</div>
            </div>
            <div class="item-meta" style="text-align:right">
              ${formatMoney(l.base)} FCFA × ${escHtml(l.rate)} %<br>
              <strong>${formatMoney(l.amount)} FCFA</strong>
            </div>
          </div>`).join('') : '<p class="item-meta">Aucun loyer encaissé à facturer sur cette période.</p>'}
        </div>
        <p class="item-meta" style="text-align:right">Sous-total : <strong>${formatMoney(g.total)} FCFA</strong></p>
      `).join('')}
      ${a.sansEcheance.length ? `<div class="alert-match"><p><strong>${a.sansEcheance.length} bail/baux en cours sans aucun loyer sur la période</strong> — échéances jamais générées, donc rien à facturer.</p>
        <p class="item-meta">Ouvre le bail, clique « Générer les prochains loyers », puis « Marquer payé » sur les mois encaissés. Reviens ensuite ici.</p>
        <div class="list">${a.sansEcheance.map(x => `<div class="list-item">
          <div><strong>${escHtml(x.immeuble + ' · ' + x.logement)}</strong>
            <div class="item-meta">${escHtml(x.locataire || 'Locataire non renseigné')}</div></div>
          <div><button onclick="showLeaseDetail(${Number(x.lease_id)})" class="btn btn-outline">Ouvrir le bail</button></div>
        </div>`).join('')}</div></div>` : ''}
      <div class="card"><h3>Total de la commission</h3><p class="metric">${formatMoney(calcul.total)}</p><small>FCFA · ${escHtml(periodLabel(from))} → ${escHtml(periodLabel(to))}</small></div>
      ${a.sansTaux.length ? `<div class="alert-match"><p><strong>${a.sansTaux.length} bail/baux sans taux de commission</strong> — leur ligne vaut 0 :</p>
        <p class="item-meta">${a.sansTaux.map(x => escHtml(x.immeuble + ' · ' + x.logement)).join('<br>')}</p>
        <p class="item-meta">Le taux se corrige sur le bail (Gérance → Ouvrir → crayon).</p></div>` : ''}
      ${a.nonEncaisses.length ? `<div class="alert-match"><p><strong>${a.nonEncaisses.length} loyer(s) de la période non encaissé(s)</strong> — non facturés. Ils seront proposés sur une prochaine facture une fois marqués payés :</p>
        <p class="item-meta">${a.nonEncaisses.map(x => escHtml(x.immeuble + ' · ' + x.logement + ' · ' + periodLabel(x.period) + ' · ' + formatMoney(x.amount) + ' FCFA')).join('<br>')}</p></div>` : ''}
      ${a.dejaFactures ? `<p class="item-meta">${a.dejaFactures} loyer(s) de la période déjà porté(s) par une facture précédente : écartés.</p>` : ''}
    `;
  };

  document.getElementById('gi-form').addEventListener('change', rafraichir);
  document.getElementById('gi-form').addEventListener('input', rafraichir);
  rafraichir();

  document.getElementById('gi-go').addEventListener('click', async () => {
    if (!calcul) { UI.toast('Période invalide', 'error'); return; }
    const groupes = calcul.groups.filter(g => g.lignes.length);
    if (!groupes.length || calcul.total <= 0) {
      UI.toast('Rien à facturer : aucun loyer encaissé avec un taux sur cette période', 'error');
      return;
    }
    if (calcul.alertes.sansTaux.length) {
      const ok = await UI.confirm(calcul.alertes.sansTaux.length
        + ' logement(s) sans taux figureront à 0 FCFA. Préparer quand même ?',
        { title: 'Préparer la facture', confirmLabel: 'Préparer' });
      if (!ok) return;
    }
    const brouillon = {
      version: 1,
      prepared_at: new Date().toISOString(),
      landlord: {
        id: prop.id, name: prop.name || '', phone: prop.phone || '', email: prop.email || '',
        address: prop.address || '', district: prop.district || ''
      },
      from: from, to: to,
      groups: groupes.map(g => ({ id: g.id, title: g.title, district: g.district, lignes: g.lignes }))
    };
    try {
      localStorage.setItem(GERANCE_DRAFT_KEY, JSON.stringify(brouillon));
    } catch (e) {
      UI.toast("Le navigateur refuse d'enregistrer le brouillon (mode privé ?)", 'error');
      return;
    }
    window.location.href = 'facture.html?gerance=1';
  });
}


/* Bascule d'affichage des logements dans la liste generale des biens. */
function toggleUnits() {
  propsView.showUnits = !propsView.showUnits;
  const b = document.getElementById('units-toggle');
  if (b) b.textContent = (propsView.showUnits ? 'Masquer' : 'Afficher') + ' les logements';
  renderPropsList();
}

/* ═══════════════ RAPPELS DE GÉRANCE ═══════════════

   Trois cadences, demandées le 20/10/2026 :
     · échéance de loyer à venir  → prévenir 5 jours avant
     · fin de bail / renouvellement → prévenir 5 jours avant
     · loyer en retard            → relancer tous les 7 jours

   CE QUE CE N'EST PAS : des notifications poussées. Le CRM est un site
   statique, rien n'y tourne en arrière-plan — pas de tâche planifiée, pas de
   service worker. Ces alertes sont CALCULÉES à l'ouverture de l'écran. Tant
   que le CRM n'est pas ouvert, rien ne part. Le jour où un envoi automatique
   sera voulu, il faudra une fonction Edge déclenchée par un cron Supabase,
   et c'est un autre chantier.

   La cadence de 7 jours est RÉELLE et non cosmétique : elle s'appuie sur
   `payments.last_reminder_at`, posée à chaque relance envoyée (sql/11). Sans
   cette colonne on ne saurait que compter les jours depuis l'échéance, ce qui
   redemanderait une relance à chaque ouverture. */

const RENEWAL_NOTICE_DAYS = 5;
const RELANCE_EVERY_DAYS = 7;

/* Fonction PURE : elle reçoit la date du jour plutôt que de la lire, pour
   être vérifiable sans attendre le calendrier. */
function geranceAlerts(leases, payments, today) {
  const auj = today || new Date().toISOString().slice(0, 10);
  const baux = leases || [];
  const lignes = payments || [];

  /* ── Fins de bail ── */
  const renouvellements = [];
  baux.forEach(l => {
    if (l.status !== 'active' || !l.duration_months) return;
    const fin = leaseEnd(l.start_date, l.duration_months);
    const jours = daysUntil(fin, auj);
    if (jours === null || jours > RENEWAL_NOTICE_DAYS) return;
    renouvellements.push({ lease: l, fin: fin, jours: jours });
  });
  /* Le plus urgent d'abord : un bail déjà échu passe avant un bail qui finit
     dans cinq jours. */
  renouvellements.sort((a, b) => a.jours - b.jours);

  /* ── Loyers ── */
  const relances = [];
  const echeances = [];
  lignes.forEach(p => {
    if (!p.lease_id || p.status === 'paid') return;
    const jours = daysUntil(p.payment_date, auj);
    if (jours === null) return;

    if (jours < 0) {
      /* En retard. Relançable si on n'a jamais relancé, ou si la dernière
         relance remonte à au moins sept jours. */
      const depuis = p.last_reminder_at ? -daysUntil(p.last_reminder_at, auj) : null;
      if (depuis === null || depuis >= RELANCE_EVERY_DAYS) {
        relances.push({ payment: p, retard: -jours, depuis: depuis });
      }
    } else if (jours <= RENEWAL_NOTICE_DAYS) {
      echeances.push({ payment: p, jours: jours });
    }
  });
  relances.sort((a, b) => b.retard - a.retard);
  echeances.sort((a, b) => a.jours - b.jours);

  return { renouvellements: renouvellements, relances: relances, echeances: echeances };
}

/* Le bandeau, rendu en tête de l'écran Gérance. Rien si tout est calme :
   une alerte toujours présente cesse d'être lue. */
function geranceAlertBanner(alertes) {
  const r = alertes.renouvellements, rel = alertes.relances, ech = alertes.echeances;
  if (!r.length && !rel.length && !ech.length) return '';

  const bloc = [];

  if (rel.length) {
    bloc.push(`<p><strong>${rel.length} loyer(s) à relancer</strong>
      — jamais relancés, ou relancés il y a plus de ${RELANCE_EVERY_DAYS} jours.</p>`);
  }
  if (r.length) {
    const echus = r.filter(x => x.jours < 0).length;
    bloc.push(`<p><strong>${r.length} bail/baux à renouveler</strong>
      ${echus ? '— dont ' + echus + ' déjà échu(s)' : '— sous ' + RENEWAL_NOTICE_DAYS + ' jours'}.</p>`);
  }
  if (ech.length) {
    bloc.push(`<p>${ech.length} échéance(s) de loyer dans les ${RENEWAL_NOTICE_DAYS} jours.</p>`);
  }

  return `<div class="alert-match">${bloc.join('')}
    <p class="item-meta">Calculé à l'ouverture de cet écran : rien ne part tout seul.</p>
  </div>`;
}
