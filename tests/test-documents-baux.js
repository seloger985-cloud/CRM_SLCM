/* Documents d'un bail (sql/28) : un état des lieux est une pièce privée.
 *
 * Raison d'être : il porte le nom, le téléphone et la CNI du locataire. Les
 * erreurs qui comptent ici ne se voient pas à l'écran :
 *   · un compartiment public, ou un lien public, et le document circule ;
 *   · un fichier envoyé dont la fiche échoue reste dans le stockage, invisible ;
 *   · le CRM et la migration qui ne parlent pas du même compartiment, et
 *     tout envoi échoue le jour où l'agent revient du terrain.
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');

function codeOnly(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
}

function run() {
  const src = fs.readFileSync(path.join(ROOT, 'assets/js/app.js'), 'utf8');
  const app = codeOnly(src);
  const sql = fs.readFileSync(path.join(ROOT, 'sql/28_documents_baux.sql'), 'utf8');
  const checks = [];
  const ok = (label, cond) => checks.push([label, !!cond]);
  const eq = (label, got, attendu) =>
    checks.push([`${label} → ${attendu}` + (got === attendu ? '' : ` (obtenu ${got})`), got === attendu]);
  /* Depuis le source BRUT : `accept="application/pdf,image/*"` contient « /* »,
     que codeOnly prend pour un début de commentaire — il avale alors tout
     jusqu'au prochain « *\/ », fonctions comprises. */
  const corps = (nom) => (src.match(new RegExp('(?:async )?function ' + nom + '[\\s\\S]*?\\n}')) || [''])[0];

  /* ── Le compartiment ── */
  const bucket = (app.match(/const DOCS_BUCKET = '([^']+)'/) || [])[1];
  ok('le CRM et sql/28 nomment le même compartiment', bucket && sql.indexOf("'" + bucket + "'") !== -1);
  ok('le compartiment est créé PRIVÉ', /values \('baux-documents', 'baux-documents', false/.test(sql));
  ok('un fichier ne s’ouvre que par un lien signé, jamais public',
     /createSignedUrl\(/.test(corps('openLeaseDoc')) && !/getPublicUrl\(/.test(app));
  const limiteSql = Number((sql.match(/false, (\d+),/) || [])[1]);
  ok('la limite de taille du CRM est celle du compartiment (15 Mo)', limiteSql === 15 * 1024 * 1024
     && /DOC_MAX_BYTES = 15 \* 1024 \* 1024/.test(app));

  /* ── Types : <option> du formulaire contre CHECK ── */
  const kinds = Object.keys(new Function(
    (src.match(/const DOC_KIND_FR = \{[\s\S]*?\};/) || [''])[0] + '\nreturn DOC_KIND_FR;')());
  const autorises = ((sql.match(/lease_documents_kind_check[\s\S]*?array\[([\s\S]*?)\]/) || [])[1] || '')
    .match(/'([^']+)'/g).map(s => s.slice(1, -1));
  ok(`les ${kinds.length} types proposés sont acceptés par la base`,
     kinds.length > 0 && kinds.every(k => autorises.indexOf(k) !== -1));

  /* ── Pas de fichier orphelin ── */
  const envoi = corps('storeLeaseFile');
  ok('fiche refusée → le fichier envoyé est retiré du stockage', /if \(ei\)[\s\S]*?\.remove\(\[chemin\]\)/.test(envoi));
  ok('le dépôt manuel passe par storeLeaseFile (une seule règle anti-orphelin)',
     /storeLeaseFile\(/.test(corps('uploadLeaseDocs')));
  const suppr = corps('deleteLeaseDoc');
  ok('suppression : le fichier part AVANT la fiche',
     suppr.indexOf('.remove(') !== -1 && suppr.indexOf('.remove(') < suppr.indexOf(".from('lease_documents').delete()"));
  ok('suppression : confirmation en rouge demandée', /danger: true/.test(suppr));

  /* ── Noms de fichiers ── */
  const safe = new Function((src.match(/function docSafeName[\s\S]*?\n}/) || [''])[0] + '\nreturn docSafeName;')();
  eq('nom de photo de téléphone nettoyé', safe('État des lieux (entrée) 1.jpg'), 'Etat-des-lieux-entree-1.jpg');
  eq('nom vide', safe(''), 'document');

  ok('la fiche du bail affiche ses documents', /renderLeaseDocs\(l\.id\)/.test(app));
  return { title: 'Documents d’un bail (sql/28)', checks };
}

module.exports = { run };
