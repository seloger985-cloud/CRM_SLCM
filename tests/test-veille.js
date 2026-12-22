/* Annonces des sites (sql/31, veille-sites, veille.js).
 *
 * Raison d'être : ces règles lisent des pages que d'autres écrivent. Un prix
 * au m² pris pour un prix total, ou une location prise pour une vente, et la
 * liste ment sans une erreur visible. Les extraits reprennent la structure
 * réelle des deux sites au 22/12/2026, avec des annonces inventées.
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const lire = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

const MAINTENANT = Date.parse('2026-12-22T08:00:00Z');
const carteCoin = (cat, ref, titre, prix, lieu, photo, age) => `<div class="card ad__card round"><a href="/annonce/${cat}/x-y-${ref}" title="t">`
  + `<img src="https://i/thumb_${ref}_uploaded_image1_${photo}.jpg"><span data-ad-price="${prix}" data-ad-title="${titre}"></span>`
  + `<div class="card-title ad__card-timesince"><span class="time">${age}</span></div></a>`
  + `<p class="ad__card-location"><i>location_on</i><span>${lieu}, Cameroun</span></p></div>`;
const carteKout = (ref, slug, tete, court, alt, age) => `<div class="card card-list"><a href="/fr/${ref}/${slug}"><img src="x" alt="${alt}"></a>`
  + `<h2 class="t"><a href='/fr/${ref}/${slug}'>${tete}</a></h2><h3 class="card-title mb-2"><a href='#'>${court}</a></h3>`
  + `<span>Publié <strong>${age}</strong></span></div>`;

function run() {
  const src = lire('supabase/functions/veille-sites/index.ts');
  const bloc = src.slice(src.indexOf('// ── RÈGLES'), src.indexOf('// ── FIN DES RÈGLES'));
  const R = new Function(bloc + '\nreturn { lireCoinafrique, lireKoutchoumi, typeDe, venteOuLocation };')();
  const checks = [];
  const ok = (l, c) => checks.push([l, !!c]);

  const J = 86400;
  const s = MAINTENANT / 1000;
  const coin = R.lireCoinafrique([
    carteCoin('terrains', 11, '500m² Makepe 100m du goudron', 250000, 'Douala', s - 2 * J, '2 jours'),
    carteCoin('terrains', 12, 'Terrain 677m² pk9', 120000000, 'Douala', s - J, '1 jour'),
    carteCoin('terrains', 13, 'Terrain a Odza', 20000, 'Yaoundé', s - J, '1 jour'),
    carteCoin('appartements', 14, 'Appartement KOTTO 699 12 34 56 &amp; vue', 450000, 'Douala', s - J, '1 jour'),
    carteCoin('appartements', 15, 'Appartement ancien', 450000, 'Douala', s - 60 * J, '2 mois'),
    carteCoin('villas', 16, 'Maison Bepanda', 3000000, 'Douala', s - J, '1 jour'),
    carteCoin('terrains', 11, '500m² Makepe 100m du goudron', 250000, 'Douala', s - 2 * J, '2 jours')
  ].join(''), MAINTENANT);
  const c = Object.fromEntries(coin.map(a => [a.source_ref, a]));
  ok('CoinAfrique : Yaoundé, annonces de plus d’un mois et doublons écartés → ' + coin.length, coin.length === 4);
  ok('terrain à 250 000 : prix au m², total calculé', c[11].price_m2 === 250000 && c[11].price === 125000000 && c[11].surface_m2 === 500);
  ok('terrain à 120 000 000 : prix total', c[12].price === 120000000 && c[12].price_m2 === null);
  ok('un téléphone dans le titre n’est pas gardé', c[14].title === 'Appartement KOTTO & vue');
  ok('sans « à louer », 450 000 est un loyer', c[14].rent_sale === 'rent');
  ok('montant ambigu : on ne devine pas', c[16].rent_sale === null);
  ok('le lien mène à l’annonce', c[11].url === 'https://cm.coinafrique.com/annonce/terrains/x-y-11');

  const kout = R.lireKoutchoumi([
    carteKout(21, 'terrain-a-vendre-douala-yassa-600-m2', '21 000 000 F | Yassa, Douala', 'Terrain 600 m2 à vendre',
      'Terrain à vendre - Douala, Yassa, vers le stade - 600 m2 - 21 000 000 FCFA', 'il y a 3 jours'),
    carteKout(22, 'appartement-a-louer-douala-bali-1-chambre', '300 000 F | Bali, Douala', 'Appartement 1 chambre à louer', '', 'il y a 3 semaines'),
    carteKout(23, 'magasin-a-louer-a-douala-akwa', '900 000 F | Akwa I, Douala', 'Magasin à louer', '', 'il y a plus d&#039;1 mois')
  ].join(''), MAINTENANT);
  const k = Object.fromEntries(kout.map(a => [a.source_ref, a]));
  ok('Koutchoumi : « plus d’1 mois » écarté → ' + kout.length, kout.length === 2);
  ok('terrain : prix total, prix au m², quartier et précision', k[21].price === 21000000 && k[21].price_m2 === 35000
    && k[21].district === 'Yassa' && k[21].title === 'Terrain 600 m2 à vendre — Yassa — vers le stade');
  ok('« appartement 1 chambre » reste un appartement', k[22].type === 'apartment' && k[22].bedrooms === 1 && k[22].rent_sale === 'rent');
  ok('une page méconnaissable ne donne rien (la fonction le signale)', R.lireCoinafrique('<html></html>', MAINTENANT).length === 0);

  /* L'écran */
  const app = lire('assets/js/app.js');
  const window = { SLCM_DB: { getClient: () => null } };
  new Function('window', lire('assets/js/match.js'))(window);
  const pris = re => app.match(re)[0];
  const E = new Function('window', [
    pris(/const TYPE_FR = \{[\s\S]*?\n\};/), pris(/function looseKey[\s\S]*?\n}/), pris(/function formatMoney[\s\S]*?\n}/),
    pris(/function formatDate\([\s\S]*?\n}/), pris(/function escHtml[\s\S]*?\n}/), pris(/function escAttr[\s\S]*?\n}/),
    lire('assets/js/veille.js'), 'return { veilleCard, filtrerVeille, veilleView };'
  ].join('\n').replace(/\r/g, ''))(window);
  const ligne = { id: 1, source: 'coinafrique', url: 'https://cm.coinafrique.com/annonce/a-1', title: 'Appart <img src=x onerror=1> Bali',
    type: 'apartment', rent_sale: 'rent', price: 300000, bedrooms: 3, district: 'Bali', ville: 'Douala',
    published_at: '2026-12-21T10:00:00Z', statut: 'nouvelle' };
  E.veilleView.clients = [{ id: 7, name: 'Mme Ngo' }];
  E.veilleView.demands = [{ id: 1, client_id: 7, active: true, rent_sale: 'rent', wanted_types: ['apartment'],
    wanted_districts: ['Bali'], budget: 400000, created_at: '2026-12-20T10:00:00Z' }];
  const html = E.veilleCard(ligne);
  ok('le titre venu du site est neutralisé', html.includes('&lt;img') && !html.includes('<img'));
  ok('le lien s’ouvre à part', html.includes('target="_blank" rel="noopener noreferrer"'));
  ok('le client dont la recherche correspond est signalé', html.includes('Mme Ngo'));
  ok('une adresse autre que https ne devient pas un lien', !E.veilleCard({ ...ligne, url: 'javascript:alert(1)' }).includes('javascript:'));
  ok('filtre par quartier, sans accents', E.filtrerVeille([ligne], { q: 'bali appartement' }).length === 1
    && E.filtrerVeille([ligne], { q: 'akwa' }).length === 0);
  const prix = m => E.filtrerVeille([ligne, { ...ligne, id: 2, price: 500000 }, { ...ligne, id: 3, price: null, price_m2: 15000 }],
    { q: '', prixMax: m }).map(a => a.id).join();
  ok('budget max : plafond compris, sans prix total masqué, vide = tout', prix('300000') === '1' && prix('') === '1,2,3');
  const index = lire('index.html');
  ok('index.html charge veille.js APRÈS app.js', index.indexOf('assets/js/veille.js') > index.indexOf('assets/js/app.js'));
  return { title: 'Annonces des sites', checks };
}
module.exports = { run };
