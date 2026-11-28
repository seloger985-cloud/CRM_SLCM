/* État des lieux saisi dans le CRM (assets/js/etat-des-lieux.js).
 *
 * Raison d'être : c'est un document signé, remis au locataire. Ce qui doit
 * tenir, et ne se voit pas en relisant :
 *   · le modèle validé le 28/11/2026 (Denver) — porte d'entrée dans les
 *     clés, eau au forage sans facture, AUCUNE partie commune, aucune
 *     mention de l'agence ;
 *   · « sans objet » est une réponse, pas un oubli ;
 *   · on ne termine pas sans le type, la date, le preneur et les DEUX
 *     signatures ;
 *   · le document se range avec un `kind` que la base accepte.
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');

function run() {
  const src = fs.readFileSync(path.join(ROOT, 'assets/js/etat-des-lieux.js'), 'utf8');
  const sql = fs.readFileSync(path.join(ROOT, 'sql/28_documents_baux.sql'), 'utf8');
  const index = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const facture = fs.readFileSync(path.join(ROOT, 'facture.html'), 'utf8');
  const grab = (re, label) => {
    const m = src.match(re);
    if (!m) throw new Error('introuvable dans etat-des-lieux.js : ' + label);
    return m[0];
  };
  const S = new Function([
    grab(/const EDL_PIECES = [\s\S]*?\];/, 'EDL_PIECES'),
    grab(/const EDL_MODELE = \{[\s\S]*?\n\};/, 'EDL_MODELE'),
    grab(/function edlEmptyContent[\s\S]*?\n}/, 'edlEmptyContent'),
    grab(/function edlMissing[\s\S]*?\n}/, 'edlMissing'),
    grab(/function edlBlocking[\s\S]*?\n}/, 'edlBlocking')
  ].join('\n') + '\nreturn { EDL_MODELE, edlEmptyContent, edlMissing, edlBlocking };')();

  const checks = [];
  const ok = (label, cond) => checks.push([label, !!cond]);
  const eq = (label, got, attendu) =>
    checks.push([`${label} → ${attendu}` + (got === attendu ? '' : ` (obtenu ${got})`), got === attendu]);

  /* ── Le modèle validé ── */
  const M = S.EDL_MODELE;
  eq('clés : la porte d’entrée en premier', M.cles[0], "Porte d'entrée");
  ok('clés : salon et cuisine ont porte 1 et porte 2',
     ['Salon — porte 1', 'Salon — porte 2', 'Cuisine — porte 1', 'Cuisine — porte 2'].every(p => M.cles.indexOf(p) !== -1));
  ok('clés : ni toilettes, ni WC', !M.cles.some(p => /toilette|WC/i.test(p)));
  eq('eau', M.eau, 'forage (pas de facture)');
  ok('aucune partie commune', !JSON.stringify(M).match(/parties? communes?/i));
  eq('fonctions, dans l’ordre du document', M.fonctions.map(f => f.id).join(','),
     'peinture,electricite,menuiserie,sols,plomberie');
  ok('aucune mention de l’agence dans le formulaire ni dans le PDF',
     !/SELOGER|SE LOGER|selogercm/i.test(src));

  /* ── Pré-remplissage ── */
  const c = S.edlEmptyContent({ today: '2026-11-28', bailSigneLe: '2026-07-22', logement: 'RDC — App 2',
    adresse: 'Immeuble Denver — Bonamoussadi', bailleurNom: 'B', preneurNom: 'P' });
  eq('date du jour', c.date, '2026-11-28');
  eq('bail signé le : la date de début du bail', c.bail_signe_le, '2026-07-22');
  eq('toutes les lignes à remplir au départ', S.edlMissing(c).length,
     M.fonctions.reduce((n, f) => n + f.lignes.length, 0));

  /* ── Sans objet ── */
  c.etats.peinture['Chambre 3'].etat = 'SO';
  c.etats.peinture['Salon'].etat = 'B';
  eq('« sans objet » et un état comptent comme répondus', S.edlMissing(c).length,
     M.fonctions.reduce((n, f) => n + f.lignes.length, 0) - 2);

  /* ── Ce qui bloque ── */
  const b1 = S.edlBlocking(c, { bailleur: 'data:x' });
  ok('sans type ni signature du preneur : bloqué', b1.some(t => /Entrée/.test(t)) && b1.some(t => /preneur/.test(t)));
  c.type = 'entree';
  eq('type, date, preneur et deux signatures : rien ne bloque',
     S.edlBlocking(c, { bailleur: 'data:x', preneur: 'data:y' }).length, 0);

  /* ── Rangement ── */
  const autorises = ((sql.match(/lease_documents_kind_check[\s\S]*?array\[([\s\S]*?)\]/) || [])[1] || '');
  ok('les deux kinds écrits (entrée, sortie) sont acceptés par la base',
     /'etat_lieux_sortie' : 'etat_lieux_entree'/.test(src)
     && autorises.indexOf("'etat_lieux_entree'") !== -1 && autorises.indexOf("'etat_lieux_sortie'") !== -1);
  ok('les réponses sont rangées avec le PDF (lease_documents.content)',
     /content: c\b/.test(src) && /content\s+jsonb/.test(sql));
  ok('le brouillon n’est effacé qu’APRÈS le rangement réussi',
     src.indexOf('await storeLeaseFile(') < src.indexOf('localStorage.removeItem(edlDraftKey(edl.leaseId))', src.indexOf('await storeLeaseFile(')));
  ok('rangement en échec : le PDF reste téléchargeable', /edlDone\(fichier, false\)/.test(src));

  /* ── Le PDF ne perd rien ── */
  const pdfSrc = (src.match(/function edlBuildPdf[\s\S]*$/) || [''])[0];
  ok('le PDF ne coupe aucune observation (pas de « … », pas de troncature)',
     pdfSrc && !/…|\\u2026|tronque/.test(pdfSrc));
  ok('le PDF passe à la page suivante plutôt que de déborder', /pdf\.addPage\(\); y = 16;/.test(pdfSrc));

  /* ── Chargement ── */
  ok('index.html charge etat-des-lieux.js APRÈS app.js',
     index.indexOf('assets/js/app.js') !== -1 && index.indexOf('assets/js/etat-des-lieux.js') > index.indexOf('assets/js/app.js'));
  const v = (s) => (s.match(/jspdf\/([\d.]+)\/jspdf\.umd\.min\.js/) || [])[1];
  ok('même version de jsPDF que facture.html', v(src) && v(src) === v(facture));

  return { title: 'État des lieux dans le CRM', checks };
}

module.exports = { run };
