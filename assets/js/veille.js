/* ═══════════════════════════════════════════════════════════════════
   ANNONCES DES SITES — CoinAfrique, Koutchoumi (22/12/2026)

   Chargé APRÈS app.js, dont il utilise les fonctions globales. La fonction
   Edge `veille-sites` relève les sites chaque matin (sql/31) ; cet écran
   lit `annonces_sites`, ouvre l'annonce d'origine et permet de trier.
   ═══════════════════════════════════════════════════════════════════ */

const VEILLE_STATUTS = { atrier: ['nouvelle'], gardees: ['gardee'], fiches: ['promue'], ecartees: ['ecartee'] };
const veilleView = { rows: [], sources: [], demands: [], clients: [], statut: 'atrier', source: '', rs: '', type: '',
  periode: '7', q: '', prixMax: '', loaded: false };

/* L'annonce en cours de transformation en fiche : lue par app.js à
   l'enregistrement, pour relier les deux. */
let veilleEnCours = null;

/* À la forme qu'attend match.js. */
function veilleVersListing(a) {
  return {
    id: 'site-' + a.id, title: a.title, status: 'active', rent_sale: a.rent_sale || null, type: a.type || null,
    district: a.district || null, city: a.ville === 'Douala' ? 'Douala' : null, price: a.price,
    bedrooms: a.bedrooms, furnished: null, created_at: a.published_at || a.created_at
  };
}

async function chargerVeille() {
  let req = supabaseClient.from('annonces_sites').select(TABLE_COLS.annonces_sites)
    .in('statut', VEILLE_STATUTS[veilleView.statut])
    .order('published_at', { ascending: false, nullsFirst: false }).limit(500);
  if (veilleView.periode !== 'tout') {
    req = req.gte('published_at', new Date(Date.now() - Number(veilleView.periode) * 86400000).toISOString());
  }
  const [res, sources, demands, clients] = await Promise.all([
    req, supabaseClient.from('veille_sources').select(TABLE_COLS.veille_sources).order('nom'),
    getAll('demands'), getAll('clients')
  ]);
  if (res.error) throw res.error;
  if (sources.error) throw sources.error;
  Object.assign(veilleView, { rows: res.data || [], sources: sources.data || [], demands, clients, loaded: true });
}

function etatSource(s) {
  if (!s.actif) return `${escHtml(s.nom)} : pas encore activé`;
  if (!s.dernier_le) return `${escHtml(s.nom)} : jamais relevé`;
  const quand = new Date(s.dernier_le).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  return s.erreur
    ? `<strong>${escHtml(s.nom)} : échec le ${escHtml(quand)}</strong> (${escHtml(s.erreur)})`
    : `${escHtml(s.nom)} : relevé le ${escHtml(quand)}, ${Number(s.dernier_neuf) || 0} nouvelle(s)`;
}

async function showVeille(force) {
  mainContent.innerHTML = '<p>Chargement…</p>';
  try {
    if (!veilleView.loaded || force) await chargerVeille();
  } catch (e) {
    mainContent.innerHTML = `<h2>Annonces des sites</h2>
      <div class="toolbar"><button onclick="showProperties()" class="ghost-btn">← Biens</button></div>
      <p>Lecture impossible : ${escHtml((e && e.message) || e)}</p>
      <p class="item-meta">Si la migration sql/31_annonces_sites.sql n’a pas encore été jouée, c’est la cause.</p>`;
    return;
  }
  const opt = (v, cur, txt) => `<option value="${escAttr(v)}" ${v === cur ? 'selected' : ''}>${escHtml(txt)}</option>`;
  mainContent.innerHTML = `
    <h2>Annonces des sites</h2>
    <p class="item-meta">Les biens publiés à Douala sur les sites d’annonces, relevés chaque matin. Le contact et les photos se lisent sur l’annonce d’origine. Prix affichés par l’annonceur, non vérifiés.</p>
    <p class="item-meta">${veilleView.sources.map(etatSource).join('<br>')}</p>
    <div class="toolbar">
      <button onclick="showProperties()" class="ghost-btn">← Biens</button>
      <button onclick="releverSites()" class="btn btn-primary" id="veille-relever">Relever maintenant</button>
    </div>
    <div class="toolbar">
      <input type="search" id="veille-q" class="search-input" placeholder="Quartier, mot du titre…" value="${escAttr(veilleView.q)}">
    </div>
    <div class="veille-filtres">
      <select id="veille-statut" class="search-select">${opt('atrier', veilleView.statut, 'À trier')}${opt('gardees', veilleView.statut, 'Gardées')}${opt('fiches', veilleView.statut, 'Devenues fiches')}${opt('ecartees', veilleView.statut, 'Écartées')}</select>
      <select id="veille-periode" class="search-select">${opt('1', veilleView.periode, 'Dernières 24 h')}${opt('7', veilleView.periode, '7 jours')}${opt('30', veilleView.periode, '30 jours')}${opt('tout', veilleView.periode, 'Tout')}</select>
      <select id="veille-source" class="search-select">${opt('', veilleView.source, 'Tous les sites')}${veilleView.sources.map(s => opt(s.code, veilleView.source, s.nom)).join('')}</select>
      <select id="veille-rs" class="search-select">${opt('', veilleView.rs, 'Vente et location')}${opt('sale', veilleView.rs, 'Vente')}${opt('rent', veilleView.rs, 'Location')}</select>
      <select id="veille-type" class="search-select">${opt('', veilleView.type, 'Tous les types')}${Object.keys(TYPE_FR).map(t => opt(t, veilleView.type, TYPE_FR[t])).join('')}</select>
      <input type="number" id="veille-prix" class="search-input" min="0" step="any" inputmode="numeric" placeholder="Budget max (FCFA)" aria-label="Budget maximum en FCFA" value="${escAttr(veilleView.prixMax)}">
    </div>
    <p class="item-meta" id="veille-count"></p>
    <div id="veille-list"></div>`;

  document.getElementById('veille-q').addEventListener('input', e => { veilleView.q = e.target.value; renderVeille(); });
  document.getElementById('veille-prix').addEventListener('input', e => { veilleView.prixMax = e.target.value; renderVeille(); });
  ['source', 'rs', 'type'].forEach(k => document.getElementById('veille-' + k)
    .addEventListener('change', e => { veilleView[k] = e.target.value; renderVeille(); }));
  ['statut', 'periode'].forEach(k => document.getElementById('veille-' + k)
    .addEventListener('change', e => { veilleView[k] = e.target.value; showVeille(true); }));
  renderVeille();
}

/* Budget : sur le prix TOTAL (ou le loyer). Une annonce sans prix total —
   souvent un terrain affiché au m² sans surface — est masquée, et renderVeille
   dit combien : même règle que les annonces des groupes. */
function filtrerVeille(rows, v) {
  const max = Number(v.prixMax) || 0;
  const mots = looseKey(v.q).split(/\s+/).filter(Boolean);
  return rows.filter(a => {
    if (v.source && a.source !== v.source) return false;
    if (v.rs && a.rent_sale !== v.rs) return false;
    if (v.type && a.type !== v.type) return false;
    if (max && !(a.price > 0 && a.price <= max)) return false;
    const tout = looseKey([a.title, a.district, TYPE_FR[a.type]].filter(Boolean).join(' '));
    return mots.every(m => tout.includes(m));
  });
}

function renderVeille() {
  const liste = document.getElementById('veille-list');
  if (!liste) return;
  const rows = filtrerVeille(veilleView.rows, veilleView);
  const compteur = document.getElementById('veille-count');
  if (compteur) {
    const sansPrix = Number(veilleView.prixMax) > 0
      ? filtrerVeille(veilleView.rows, { ...veilleView, prixMax: '' }).filter(a => !(a.price > 0)).length : 0;
    compteur.textContent = rows.length + ' annonce(s), les plus récentes d’abord'
      + (sansPrix ? ' — ' + sansPrix + ' sans prix total, masquée(s) par le budget' : '');
  }
  liste.innerHTML = rows.length ? rows.map(veilleCard).join('') : '<p>Aucune annonce pour ces critères.</p>';
}

function veilleCard(a) {
  const prix = [
    a.price ? formatMoney(a.price) + ' FCFA' + (a.rent_sale === 'rent' ? ' / mois' : '') : '',
    a.price_m2 ? formatMoney(a.price_m2) + ' FCFA le m²' : ''
  ].filter(Boolean).join(' · ') || 'Prix non indiqué';
  const quoi = [
    a.rent_sale === 'rent' ? 'Location' : a.rent_sale === 'sale' ? 'Vente' : 'Vente ou location à préciser',
    TYPE_FR[a.type] || '', a.surface_m2 ? formatMoney(a.surface_m2) + ' m²' : '', a.bedrooms ? a.bedrooms + ' ch.' : '',
    (a.district || 'Quartier non précisé') + (a.ville && a.ville !== 'Douala' ? ' (hors Douala)' : '')
  ].filter(Boolean).join(' · ');
  const noms = new Map(veilleView.clients.map(c => [c.id, c.name]));
  const interesses = a.statut === 'ecartee' ? [] : [...new Set(
    (window.SLCM_MATCH.demandsForListing(veilleVersListing(a), veilleView.demands, new Set()) || [])
      .map(h => noms.get(h.demand.client_id)).filter(Boolean))];
  const source = veilleView.sources.find(s => s.code === a.source);
  const id = Number(a.id);
  /* Seule une adresse https part dans un lien : la base la reçoit d'un site tiers. */
  const actions = /^https:\/\//.test(a.url || '')
    ? [`<a href="${escAttr(a.url)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary">Voir l’annonce</a>`] : [];
  if (a.statut === 'promue' && a.property_id) {
    actions.push(`<button onclick="editProperty(${Number(a.property_id)})" class="ghost-btn">Voir la fiche</button>`);
  } else if (a.statut === 'ecartee') {
    actions.push(`<button onclick="statutVeille(${id}, 'nouvelle')" class="ghost-btn">Rétablir</button>`);
  } else {
    if (a.statut === 'nouvelle') actions.push(`<button onclick="statutVeille(${id}, 'gardee')" class="ghost-btn">Garder</button>`);
    actions.push(`<button onclick="promouvoirVeille(${id})" class="ghost-btn">Créer la fiche</button>`);
    actions.push(`<button onclick="statutVeille(${id}, 'ecartee')" class="ghost-btn">Écarter</button>`);
  }
  return `<div class="list-item capture-card">
    <div><strong>${escHtml(a.title)}</strong></div>
    <div>${escHtml(quoi)} · <strong>${escHtml(prix)}</strong></div>
    <div class="item-meta">${escHtml(source ? source.nom : a.source)} · publié le ${escHtml(formatDate(a.published_at))}</div>
    ${interesses.length ? `<div class="alert alert-match"><strong>Intéresse :</strong> ${interesses.map(escHtml).join(', ')}</div>` : ''}
    <div class="capture-actions">${actions.join(' ')}</div>
  </div>`;
}

async function statutVeille(id, statut) {
  const { error } = await supabaseClient.from('annonces_sites').update({ statut }).eq('id', id);
  if (error) { UI.handleError(error); return; }
  /* L'annonce quitte la liste affichée : c'est ce qui permet de la vider. */
  veilleView.rows = veilleView.rows.filter(r => r.id !== id);
  renderVeille();
  UI.toast(statut === 'gardee' ? 'Annonce gardée.' : statut === 'ecartee' ? 'Annonce écartée.' : 'Annonce rétablie.', 'success');
}

function promouvoirVeille(id) {
  const a = veilleView.rows.find(r => r.id === id);
  if (!a) return;
  const source = veilleView.sources.find(s => s.code === a.source);
  showPropertyForm(null, {
    title: a.title, type: a.type, price: a.price, district: a.district, rent_sale: a.rent_sale,
    bedrooms: a.bedrooms, surface_m2: a.surface_m2, price_m2: a.price_m2,
    description: 'Vu sur ' + (source ? source.nom : a.source) + ' le ' + formatDate(a.published_at) + ' : ' + a.url
  }, 'veille');
  veilleEnCours = id;
}

/* Appelée par app.js une fois la fiche enregistrée. */
async function relierVeille(propertyId) {
  const id = veilleEnCours;
  veilleEnCours = null;
  if (!id) return;
  const { error } = await supabaseClient.from('annonces_sites')
    .update({ statut: 'promue', property_id: propertyId }).eq('id', id);
  if (error) console.error('[veille] lien fiche impossible :', error.message);
  veilleView.loaded = false;
}

async function releverSites() {
  const bouton = document.getElementById('veille-relever');
  if (bouton) { bouton.disabled = true; bouton.textContent = 'Relevé en cours…'; }
  try {
    const { resultats } = await callFunction('veille-sites', {});
    const texte = (resultats || []).map(r => r.source + ' : '
      + (r.repos ? 'déjà relevé il y a moins d’une heure' : r.erreur ? 'échec (' + r.erreur + ')' : r.nouvelles + ' nouvelle(s)')).join(' — ');
    UI.toast(texte || 'Aucun site activé.', (resultats || []).some(r => r.erreur) ? 'error' : 'success');
    await showVeille(true);
  } catch (e) {
    UI.handleError(e);
    if (bouton) { bouton.disabled = false; bouton.textContent = 'Relever maintenant'; }
  }
}
