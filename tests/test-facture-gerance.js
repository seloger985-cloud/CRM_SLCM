/* Facture de gérance : ce qui est facturé, et ce qui ne l'est pas.
 *
 * Raison d'être : une facture de gérance part chez le propriétaire, qui la
 * vérifie loyer par loyer. Trois erreurs y seraient coûteuses et invisibles
 * à la relecture du code :
 *   · facturer un loyer IMPAYÉ — l'agence réclamerait une commission sur de
 *     l'argent que le propriétaire n'a pas reçu ;
 *   · facturer DEUX FOIS le même mois, quand deux périodes se chevauchent ;
 *   · facturer au propriétaire de l'immeuble un logement qui appartient à
 *     quelqu'un d'autre (indivision).
 *
 * geranceInvoiceData est PURE : on lui donne un petit portefeuille — deux
 * immeubles, Makepe et Denver, même propriétaire — et on lit ce qu'elle rend.
 * Côté facture.html, on vérifie que la ligne de gérance est bien prise en
 * compte partout où un total est calculé, et que la réouverture ne casse pas.
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');

function codeOnly(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
}

function run() {
  const src = fs.readFileSync(path.join(ROOT, 'assets/js/app.js'), 'utf8');
  const grab = (re, label) => {
    const m = src.match(re);
    if (!m) throw new Error('introuvable dans app.js : ' + label);
    return m[0];
  };
  const scope = new Function([
    grab(/const MOIS_FR = \[[\s\S]*?\];/, 'MOIS_FR'),
    grab(/function periodLabel[\s\S]*?\n}/, 'periodLabel'),
    grab(/function firstOfMonth[\s\S]*?\n}/, 'firstOfMonth'),
    grab(/function addMonths[\s\S]*?\n}/, 'addMonths'),
    grab(/function floorLabel[\s\S]*?\n}/, 'floorLabel'),
    grab(/function geranceMonthsLabel[\s\S]*?\n}/, 'geranceMonthsLabel'),
    grab(/function geranceInvoiceData[\s\S]*?\n}/, 'geranceInvoiceData')
  ].join('\n') + '\nreturn { geranceInvoiceData, geranceMonthsLabel };')();
  const { geranceInvoiceData, geranceMonthsLabel } = scope;

  const checks = [];
  const ok = (label, cond) => checks.push([label, !!cond]);
  const eq = (label, got, attendu) =>
    checks.push([`${label} → ${attendu}` + (got === attendu ? '' : ` (obtenu ${got})`), got === attendu]);

  /* ── Le portefeuille ── */
  const PROPRIO = 7, AUTRE = 8;
  const clients = [
    { id: PROPRIO, name: 'M. Bailleur' }, { id: AUTRE, name: 'Mme Indivise' },
    { id: 20, name: 'Locataire A' }, { id: 21, name: 'Locataire B' },
    { id: 22, name: 'Locataire C' }, { id: 23, name: 'Locataire D' }
  ];
  const properties = [
    { id: 1, type: 'building', title: 'Immeuble Makepe', district: 'Makepe', landlord_id: PROPRIO },
    { id: 2, type: 'building', title: 'Immeuble Denver', district: 'Bonamoussadi', landlord_id: PROPRIO },
    { id: 11, parent_id: 1, floor: 1, unit_label: 'App 2', landlord_id: PROPRIO },
    { id: 10, parent_id: 1, floor: 0, unit_label: 'App 1', landlord_id: PROPRIO },
    { id: 12, parent_id: 1, floor: 1, unit_label: 'App 3', landlord_id: AUTRE },   // indivision
    { id: 13, parent_id: 2, floor: 0, unit_label: 'Boutique', landlord_id: null }, // hérite de l'immeuble
    { id: 14, parent_id: 2, floor: 1, unit_label: 'App 2', landlord_id: PROPRIO }  // bail sans échéances
  ];
  const leases = [
    { id: 100, property_id: 10, tenant_id: 20, commission_rate: 10 },
    { id: 101, property_id: 11, tenant_id: 21, commission_rate: 8 },
    { id: 102, property_id: 12, tenant_id: 22, commission_rate: 10 },
    { id: 103, property_id: 13, tenant_id: 23, commission_rate: 0 },
    /* Cas réel du 27/11/2026 (Denver) : bail en cours, loyers jamais générés. */
    { id: 104, property_id: 14, tenant_id: 22, commission_rate: 3, status: 'active' }
  ];
  const pay = (id, lease, period, amount, status, kind) =>
    ({ id, lease_id: lease, period, amount, status, kind: kind === undefined ? 'rent' : kind });
  const payments = [
    pay(1, 100, '2026-06-01', 150000, 'paid'),
    pay(2, 100, '2026-07-01', 150000, 'paid'),
    pay(3, 100, '2026-08-01', 150000, 'pending'),   // impayé : pas facturé
    pay(4, 100, '2026-05-01', 150000, 'paid'),      // hors période
    pay(5, 100, '2026-06-01', 300000, 'paid', 'caution'), // une caution n'est pas un loyer
    pay(6, 101, '2026-06-01', 200000, 'paid'),
    pay(7, 101, '2026-07-01', 200000, 'paid'),      // déjà facturé (voir plus bas)
    pay(8, 102, '2026-06-01', 120000, 'paid'),      // autre propriétaire
    pay(9, 103, '2026-06-01', 80000, 'paid'),       // bail sans taux
    pay(10, 101, '2026-08-01T00:00:00', 100000, 'paid', null) // kind absent = loyer
  ];

  const r = geranceInvoiceData({
    landlordId: PROPRIO, buildingIds: [1, 2], from: '2026-06-01', to: '2026-08-01',
    properties, leases, payments, clients, invoiced: new Map([['7', 'FAC-2026-0040']])
  });

  const makepe = r.groups[0], denver = r.groups[1];
  eq('deux groupes, dans l’ordre demandé', r.groups.map(g => g.title).join(' | '), 'Immeuble Makepe | Immeuble Denver');
  eq('Makepe : logements du propriétaire seulement, dans l’ordre du bâtiment',
     makepe.lignes.map(l => l.label).join(' | '), 'RDC — App 1 | 1er étage — App 2');

  const app1 = makepe.lignes[0];
  eq('App 1 : base = loyers ENCAISSÉS de la période (juin + juillet)', app1.base, 300000);
  eq('App 1 : commission 10 %', app1.amount, 30000);
  ok('App 1 : la caution et le loyer de mai sont écartés',
     app1.payment_ids.indexOf(5) === -1 && app1.payment_ids.indexOf(4) === -1);
  eq('App 1 : libellé des mois', app1.detail2, 'Loyers encaissés : juin à juillet 2026 (2 mois)');

  const app2 = makepe.lignes[1];
  eq('App 2 : juillet déjà facturé n’est pas repris ; août sans `kind` compte comme loyer',
     app2.payment_ids.join(','), '6,10');
  eq('App 2 : (200 000 + 100 000) × 8 %', app2.amount, 24000);
  eq('App 2 : mois non consécutifs listés', app2.detail2, 'Loyers encaissés : juin 2026, août 2026');

  eq('sous-total Makepe', makepe.total, 54000);
  eq('Denver : la boutique hérite du propriétaire de l’immeuble', denver.lignes.length, 1);
  eq('Denver : bail sans taux → 0', denver.lignes[0].amount, 0);
  eq('total', r.total, 54000);

  eq('alerte : un bail sans taux', r.alertes.sansTaux.length, 1);
  eq('alerte : un loyer de la période non encaissé', r.alertes.nonEncaisses.length, 1);
  eq('alerte : un loyer déjà facturé écarté', r.alertes.dejaFactures, 1);
  eq('alerte : le bail en cours sans aucune échéance est signalé, pas tu',
     r.alertes.sansEcheance.map(x => x.lease_id).join(','), '104');
  eq('et il n’ajoute pas de ligne à zéro', denver.lignes.length, 1);

  const autre = geranceInvoiceData({
    landlordId: AUTRE, buildingIds: [1], from: '2026-06-01', to: '2026-08-01',
    properties, leases, payments, clients
  });
  eq('le logement en indivision va sur la facture de SON propriétaire',
     autre.groups[0].lignes.map(l => l.label).join(), '1er étage — App 3');

  /* ── Libellé des mois ── */
  eq('mois à cheval sur deux années',
     geranceMonthsLabel(['2026-12-01', '2027-01-01']), 'décembre 2026 à janvier 2027 (2 mois)');
  eq('mois non consécutifs : liste', geranceMonthsLabel(['2026-06-01', '2026-08-01']), 'juin 2026, août 2026');
  eq('un seul mois', geranceMonthsLabel(['2026-06-01']), 'juin 2026');

  /* ── facture.html ── */
  const facture = fs.readFileSync(path.join(ROOT, 'facture.html'), 'utf8');
  const script = codeOnly((facture.match(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/) || [])[1] || '');

  ok('bouton de prestation « Gérance » présent', /data-type="gerance"/.test(facture));
  ok('la page lit la même clé de brouillon que le CRM',
     /GERANCE_DRAFT_KEY = 'slcm_facture_gerance_draft'/.test(script)
     && /GERANCE_DRAFT_KEY = 'slcm_facture_gerance_draft'/.test(src));
  ok('les lignes enregistrées gardent leurs payment_ids (garde anti-doublon)', /payment_ids:/.test(script));
  /* Le sous-total ne se calcule qu'à UN endroit : sinon l'écran, la
     sauvegarde et le PDF peuvent diverger, et le PDF imprimer un autre total
     que celui enregistré. */
  eq('un seul calcul du sous-total : activeSubtotal, défini une fois, appelé par écran, sauvegarde et PDF',
     (script.match(/(?<!function )activeSubtotal\(\)/g) || []).length, 3);
  ok('aucune boucle de total résiduelle sur la liste figée des types',
     !/\['location',\s*'vente',\s*'visite',\s*'commercial'\]\.forEach\(t\s*=>\s*\{\s*if\s*\((typeof activeTypes[^)]*\|\|\s*)?activeTypes\.has\(t\)\)\s*sub/.test(script));
  ok('à la réouverture, une ligne de gérance ne cherche pas de champ #desc-gerance-*',
     /item\.type === 'gerance'\) return;/.test(script));
  ok('pas de flèche → dans ce qui part au PDF (glyphe absent des polices jsPDF)',
     !/'\s*→\s*'/.test(script));

  /* ── Période proposée à l'ouverture ──
     Cas réel du 27/11/2026 : loyers payés d'avance jusqu'à décembre, et
     l'écran proposait mai → octobre. */
  const periode = new Function([
    grab(/const MOIS_FR = \[[\s\S]*?\];/, 'MOIS_FR'),
    grab(/function periodLabel[\s\S]*?\n}/, 'periodLabel'),
    grab(/function firstOfMonth[\s\S]*?\n}/, 'firstOfMonth'),
    grab(/function addMonths[\s\S]*?\n}/, 'addMonths'),
    grab(/function floorLabel[\s\S]*?\n}/, 'floorLabel'),
    grab(/function geranceMonthsLabel[\s\S]*?\n}/, 'geranceMonthsLabel'),
    grab(/function geranceInvoiceData[\s\S]*?\n}/, 'geranceInvoiceData'),
    grab(/function geranceDefaultPeriod[\s\S]*?\n}/, 'geranceDefaultPeriod')
  ].join('\n') + '\nreturn geranceDefaultPeriod;')();

  const avance = payments.concat([
    pay(40, 100, '2026-11-01', 150000, 'paid'),
    pay(41, 100, '2026-12-01', 150000, 'paid')   // payé d'avance
  ]);
  const p1 = periode({ landlordId: PROPRIO, buildingIds: [1, 2], properties, leases,
    payments: avance, clients, invoiced: new Map([['7', 'FAC-2026-0040']]) }, '2026-11-01');
  eq('période proposée : jusqu’au dernier loyer payé, décembre compris', p1.to, '2026-12-01');
  eq('période proposée : depuis le premier loyer payé non facturé', p1.from, '2026-05-01');

  const p2 = periode({ landlordId: PROPRIO, buildingIds: [1, 2], properties, leases,
    payments: [], clients }, '2026-11-01');
  eq('rien à facturer : repli sur les six derniers mois révolus', p2.from + ' → ' + p2.to, '2026-05-01 → 2026-10-01');

  /* ── Corriger une échéance, saisir une date sans inversion ── */
  const dates = new Function([
    grab(/const MOIS_FR = \[[\s\S]*?\];/, 'MOIS_FR'),
    grab(/function dateEnLettres[\s\S]*?\n}/, 'dateEnLettres')
  ].join('\n') + '\nreturn dateEnLettres;')();
  eq('date en lettres : le cas du bail 3', dates('2026-02-10'), '10 février 2026');
  eq('date en lettres : l’inversion se voit', dates('2026-10-02'), '2 octobre 2026');
  eq('date en lettres : premier du mois', dates('2026-08-01'), '1er août 2026');
  eq('date en lettres : vide si invalide', dates(''), '');

  const de = new Function([
    grab(/const MOIS_FR = \[[\s\S]*?\];/, 'MOIS_FR'),
    grab(/function periodLabel[\s\S]*?\n}/, 'periodLabel'),
    grab(/function dePeriod[\s\S]*?\n}/, 'dePeriod')
  ].join('\n') + '\nreturn dePeriod;')();
  eq('élision : août', de('2026-08-01'), 'd\'août 2026');
  eq('pas d’élision : juillet', de('2026-07-01'), 'de juillet 2026');

  const app = codeOnly(src);
  const corps = (nom) => (app.match(new RegExp('async function ' + nom + '[\\s\\S]*?\\n}')) || [''])[0];
  const annuler = corps('unmarkRentPaid'), supprimer = corps('deleteRentDue');
  ok('« Annuler le paiement » repasse le loyer en pending', /status:\s*'pending'/.test(annuler));
  ok('« Annuler le paiement » prévient si le loyer est sur une facture de gérance',
     /geranceInvoicedPayments\(\)/.test(annuler));
  ok('« Annuler le paiement » vérifie qu’une ligne a bien été modifiée', /!data\.length/.test(annuler));
  ok('« Supprimer » ne peut pas effacer un loyer payé, même si l’écran se trompe',
     /\.delete\(\)[\s\S]*?\.neq\(\s*'status'\s*,\s*'paid'\s*\)/.test(supprimer));
  ok('les deux boutons sont proposés sur la fiche du bail',
     /onclick="unmarkRentPaid\(/.test(src) && /onclick="deleteRentDue\(/.test(src));
  ok('aucun UI.confirm ne reçoit une chaîne en 2e argument (ce sont des options)',
     ![annuler, supprimer, corps('showGeranceInvoice')].some(c => /UI\.confirm\([^;]*?,\s*'[^']*'\s*\)/.test(c)));

  return { title: 'Facture de gérance', checks };
}

module.exports = { run };
