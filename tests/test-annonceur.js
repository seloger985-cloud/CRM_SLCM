/* Annonceur principal d'un bien — assets/js/capture.js (01/12/2026).
 *
 * Raison d'être : le même bien circule chez plusieurs confrères, retouché
 * (« Mon direct officiel », autre contact, prix gonflé). Le CRM doit
 * regrouper ces annonces SANS confondre deux biens voisins, puis désigner
 * l'annonceur le plus probable. Une erreur de regroupement ne se voit pas :
 * l'agent appellerait le mauvais confrère en toute confiance.
 */
const C = require('../assets/js/capture.js');

const TERRAIN = 'Terrain titré à vendre à Logpom Montana city, 500 m², plat et sec, accès bitumé, 1 signataire, mutation totale, 140 000 le m²';

function run() {
  const checks = [];
  const ok = (label, cond) => checks.push([label, !!cond]);

  /* ── Regroupement ── */
  const source = { id: 1, auteur: '+237 6 99 11 22 33', posted_at: '2026-11-20T09:00:00+01:00', rent_sale: 'sale', type: 'plots-of-land',
    district: 'Logpom', surface_m2: 500, price: 70000000, message: 'Mon direct officiel. ' + TERRAIN };
  const relais = { id: 2, auteur: 'Immo_Relais', posted_at: '2026-11-22T10:00:00+01:00', rent_sale: 'sale', type: 'plots-of-land',
    district: 'Logpom', surface_m2: 500, price: 80000000, message: TERRAIN + ' — contact 6 99 11 22 33, en collabo' };
  const voisin = { id: 3, auteur: 'Immo_Autre', posted_at: '2026-11-21T10:00:00+01:00', rent_sale: 'sale', type: 'plots-of-land',
    district: 'Logpom', surface_m2: 400, price: 50000000, message: TERRAIN.replace('500', '400') };
  const ailleurs = { id: 4, auteur: 'Immo_Gabarit', posted_at: '2026-11-21T10:00:00+01:00', rent_sale: 'sale', type: 'plots-of-land',
    district: 'Makepe', surface_m2: 500, price: 70000000, message: TERRAIN.replace('Logpom Montana city', 'Makepe') };
  const location = { id: 5, auteur: 'Immo_Loc', posted_at: '2026-11-21T10:00:00+01:00', rent_sale: 'rent', type: 'plots-of-land',
    district: 'Logpom', surface_m2: 500, price: 70000000, message: TERRAIN };
  const reecrit = { id: 6, auteur: 'Immo_Reecrit', posted_at: '2026-11-23T10:00:00+01:00', rent_sale: 'sale', type: 'plots-of-land',
    district: 'Logpom', surface_m2: 500, price: 72000000, message: 'Bonjour les chefs, belle parcelle de 500 m2 à Logpom, papiers en règle, prix 72 M' };

  const g = C.regrouperMemesBiens([source, relais, voisin, ailleurs, location, reecrit]);
  const ids = id => (g.get(id) || []).map(a => a.id).sort().join(',');
  ok('le relais (texte retouché, prix + 14 %) rejoint la source', ids(1).split(',').includes('2'));
  ok('une annonce réécrite au même quartier, même surface, prix proche rejoint aussi', ids(1).split(',').includes('6'));
  ok('un terrain voisin de surface différente reste à part', !g.has(3));
  ok('même texte mais autre quartier : deux biens (gabarit réutilisé)', !g.has(4));
  ok('une location ne se mêle pas à une vente', !g.has(5));
  ok('prix trop éloignés (+ 60 %) : deux biens',
    !C.regrouperMemesBiens([source, Object.assign({}, relais, { price: 112000000 })]).size);

  /* ── Classement ── */
  const cl = C.classerAnnonceurs([relais, source, reecrit]);
  const tete = cl[0];
  ok('la source arrive en tête', tete.auteur === source.auteur);
  const codes = tete.indices.map(i => i.code).sort().join(',');
  ok('… avec ses indices : premier, cité, direct, moins cher', codes === 'cite,direct,moinsCher,premier');
  const r = cl.find(c => c.auteur === 'Immo_Relais');
  ok('le relais qui écrit « collabo » perd un point', r.indices.some(i => i.code === 'partage') && r.score < 0);

  const numero = C.classerAnnonceurs([
    Object.assign({}, relais, { auteur: '+237 6 55 44 33 22' }), source
  ]).find(c => c.auteur === '+237 6 55 44 33 22');
  ok('un auteur-numéro qui poste le numéro d’un autre est marqué « relaie »', numero.indices.some(i => i.code === 'relaie'));

  const parNom = C.classerAnnonceurs([relais, Object.assign({}, source, { auteur: 'Paul Logpom' })],
    null, a => (a === 'Paul Logpom' ? '237699112233' : ''));
  ok('un auteur connu par son NOM est reconnu quand son numéro est cité (fiche confrère)',
    parNom[0].auteur === 'Paul Logpom' && parNom[0].indices.some(i => i.code === 'cite'));

  const parutions = C.classerAnnonceurs([source], () => [
    { auteur: 'Immo_Copieur', posted_at: '2026-11-25T10:00:00+01:00' },
    { auteur: source.auteur, posted_at: source.posted_at }
  ]);
  ok('les reprises mot pour mot (sql/29) comptent comme candidats', parutions.length === 2 && parutions[0].auteur === source.auteur);

  ok('égalité de dates : personne n’est déclaré premier',
    !C.classerAnnonceurs([source, Object.assign({}, relais, { posted_at: source.posted_at, price: source.price })])
      .some(c => c.indices.some(i => i.code === 'premier' || i.code === 'moinsCher')));

  /* ── Numéros ── */
  ok('numéro mobile reconnu avec ou sans indicatif', C.cleNumero('+237 6 99 11 22 33') === '699112233' && C.cleNumero('699 11 22 33') === '699112233');
  ok('ancien numéro à 8 chiffres reconnu après +237', C.cleNumero('+237 97629143') === '97629143');
  ok('un prix n’est pas pris pour un numéro', C.numerosCites('Prix 20.000.000 FCFA ou 150 000 000').length === 0);

  /* ── Retrouver une annonce à partir de son texte ── */
  const captees = [
    Object.assign({}, source, { empreinte: C.empreinte(source.message) }),
    Object.assign({}, relais, { empreinte: C.empreinte(relais.message) }),
    Object.assign({}, ailleurs, { id: 7, message: 'Appartement meublé 3 chambres à Bonapriso, 80 000 la nuitée', empreinte: 'x' })
  ];
  const parutionsSource = [
    { auteur: 'Immo_Copieur', groupe: 'G2', posted_at: '2026-11-25T10:00:00+01:00' },
    { auteur: source.auteur, groupe: 'G1', posted_at: source.posted_at }
  ];
  const t = C.tracerAnnonce(' MON DIRECT officiel !! ' + TERRAIN, captees,
    e => (e === captees[0].empreinte ? parutionsSource : null));
  ok('texte identique (casse, espaces, ponctuation) : retrouvé à l’identique',
    t.traces[0] && t.traces[0].annonce.id === 1 && t.traces[0].exact);
  ok('la reprise retouchée est retrouvée aussi, par ressemblance', t.traces.some(x => x.annonce.id === 2 && !x.exact));
  ok('une annonce sans rapport n’est pas retrouvée', !t.traces.some(x => x.annonce.id === 7));
  ok('le premier à l’avoir posté est désigné, toutes parutions confondues', t.premier && t.premier.auteur === source.auteur);
  ok('les parutions sont dans l’ordre du temps, sans doublon',
    t.parutions.length === 3 && t.parutions.map(p => p.auteur).join(',') === [source.auteur, 'Immo_Relais', 'Immo_Copieur'].join(','));
  ok('rien de retrouvé : pas de premier', C.tracerAnnonce('Studio à louer', captees).premier === null);
  const mots = C.motsDistinctifs('Terrain titré à vendre à Logpom Montana, accès bitumé, mutation totale');
  ok('mots de présélection : les plus longs, sans chiffres ni ponctuation',
    mots.length === 4 && mots.includes('mutation') && mots.every(m => /^[a-zà-ÿ]+$/.test(m)));

  /* ── Biens professionnels ── */
  ok('entrepôt, bureaux, boutique, local commercial : reconnus comme biens pro',
    ['Entrepôt de 700 m² à Bonabéri', 'Plateau de bureaux à Akwa', 'Boutique à louer au marché', 'Local commercial à Bonapriso',
      'Espace de bureaux climatisé'].every(C.estPro));
  ok('« magasin » (débarras) et « un bureau » (pièce de villa) ne le sont pas',
    !C.estPro('Villa 4 chambres, salon, cuisine, magasin, un bureau, Makepe'));

  const export1 = [
    '01/03/2026, 09:00 - Paul: Entrepôt à louer à Bonabéri, 700 m², quai de chargement, 2 500 000 FCFA par mois',
    '01/03/2026, 09:05 - Paul: Appartement à louer à Makepe, 3 chambres, salon, 250 000 FCFA par mois',
    '28/11/2026, 10:00 - Jean: Studio à louer à Logpom, 60 000 FCFA par mois, eau et électricité'
  ].join('\n');
  const prep = C.preparer(export1, 'G', '2026-10-02T00:00:00Z', '2025-12-01T00:00:00Z');
  ok('import : un bien pro de 9 mois est gardé, un appartement du même jour ne l’est pas',
    prep.annonces.length === 2 && prep.annonces.some(a => /Entrepôt/.test(a.message)) && prep.prosAnciens === 1 && prep.anciens === 1);
  ok('import : sans date limite pro, la limite des 60 jours s’applique à tout',
    C.preparer(export1, 'G', '2026-10-02T00:00:00Z').annonces.length === 1);

  /* ── Carte des confrères ── */
  const carte = C.carteConfreres([source, relais, voisin], { numeroDe: () => '' });
  const fiche = a => carte.find(f => f.auteur === a);
  ok('carte : la source compte un bien source, le relais un relais', fiche(source.auteur).sources === 1 && fiche('Immo_Relais').relais === 1);
  ok('carte : la marge du relais est mesurée (+ 14 %)', Math.round(fiche('Immo_Relais').marge * 100) === 14);
  ok('carte : un bien à un seul auteur compte comme source', fiche('Immo_Autre').sources === 1 && fiche('Immo_Autre').relais === 0);
  ok('carte : les quartiers et types sont comptés', fiche(source.auteur).quartiers[0][0] === 'Logpom' && fiche(source.auteur).types[0][0] === 'plots-of-land');
  const confirme = C.carteConfreres([Object.assign({}, source, { annonceur_principal: 'Immo_Relais' }),
    Object.assign({}, relais, { annonceur_principal: 'Immo_Relais' })]);
  ok('carte : l’annonceur confirmé par l’agent prime sur le classement',
    confirme.find(f => f.auteur === 'Immo_Relais').sources === 1 && confirme.find(f => f.auteur === source.auteur).relais === 1);
  const egalite = C.carteConfreres([Object.assign({}, source, { message: TERRAIN }), Object.assign({}, relais, { message: TERRAIN, posted_at: source.posted_at, price: source.price })]);
  ok('carte : à égalité d’indices, personne n’est déclaré source', egalite.every(f => f.sources === 0 && f.relais === 0 && f.biens === 1));

  return { title: 'Annonceur principal d’un bien', checks };
}

module.exports = { run };
