// ════════════════════════════════════════════════════════════════════
//  veille-sites — les nouvelles annonces de CoinAfrique et Koutchoumi.
//
//  À DÉPLOYER depuis le dashboard Supabase du projet dukwtseqticijlvrmkgz :
//  Edge Functions → Deploy a new function → nom « veille-sites » → coller
//  ce fichier entier. Puis DÉSACTIVER « Verify JWT » : l'appelant du matin
//  est pg_cron. Secret : CRON_SECRET, déjà posé pour daily-digest.
//
//  ── Ce qu'elle fait ──
//  Appelée une fois par jour (sql/31), ou par le bouton « Relever » du CRM :
//  elle lit les pages de LISTE publiques des sites allumés dans
//  `veille_sources`, et range les annonces inconnues dans `annonces_sites`.
//
//  ── Ce qu'elle ne fait PAS, délibérément ──
//  · Elle n'ouvre pas les annonces une à une et ne lit donc ni téléphone,
//    ni nom d'annonceur, ni description. Les photos ne sont pas gardées.
//  · Elle ne contourne rien : un refus du site est noté et on s'arrête.
//  · Elle n'appelle aucune IA : elle ne coûte pas de crédits.
//
//  Le bloc RÈGLES est du JavaScript pur : tests/test-veille.js l'exécute.
// ════════════════════════════════════════════════════════════════════

// @ts-nocheck — voir daily-digest : le bloc RÈGLES tourne aussi sous Node.
import { createClient } from 'npm:@supabase/supabase-js@2.49.0';

/* À incrémenter dès qu'on touche ce fichier. */
const VERSION = '2026-12-22-a';

// ── RÈGLES (JavaScript pur — exécuté par tests/test-veille.js) ──

const AGE_MAX_JOURS = 31;
/* En dessous, le « prix » d'un terrain est un prix au m² : l'usage sur
   CoinAfrique (« 500m² Makepe », 250 000). */
const TERRAIN_PRIX_M2_MAX = 1000000;
/* Sans « à louer » ni « à vendre » dans le titre, le montant tranche. Entre
   les deux seuils, on ne devine pas. */
const LOYER_MAX = 2000000;
const VENTE_MIN = 3500000;

const PAGES = {
  coinafrique: ['https://cm.coinafrique.com/ville/douala/immobilier'],
  koutchoumi: ['terrains-a-vendre', 'maisons-a-vendre', 'maisons-a-louer', 'appartements-a-louer',
    'chambres-a-louer', 'boutiques-a-louer', 'magasins-a-louer', 'entrepots-a-louer']
    .map((p) => 'https://www.koutchoumi.com/' + p + '-a-douala-cameroun.html')
};

function texteDe(html) {
  return String(html || '').replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&#0?39;|&#x27;|&apos;/gi, '’').replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ').trim();
}

/* Un numéro glissé dans un titre n'a rien à faire dans la base. */
function sansTelephone(t) {
  return t.replace(/(?:\+?\s?237[\s.-]?)?\b[62](?:[\s.-]?\d){8}\b/g, '').replace(/\s+/g, ' ').trim();
}

function sansAccents(t) {
  return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function entier(t) {
  const n = Number(String(t == null ? '' : t).replace(/[^\d]/g, ''));
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

/* « il y a 3 jours » → une date ; null au-delà d'un mois ou si illisible. */
function dateRelative(t, maintenant) {
  const m = sansAccents(t).match(/(\d+)\s*(minute|heure|jour|semaine)/);
  if (!m) return null;
  const ms = { minute: 60000, heure: 3600000, jour: 86400000, semaine: 7 * 86400000 }[m[2]];
  return new Date(maintenant - Number(m[1]) * ms).toISOString();
}

function surfaceDe(t) {
  const s = sansAccents(t);
  const m = s.match(/(\d[\d\s.]*)\s*m(?:²|2)(?!\d)/) || s.match(/terrains?\s+(?:de\s+)?(\d{2,6})\s*m\b/);
  const n = m && entier(m[1]);
  return n && n >= 9 && n <= 5000000 ? n : null;
}

function typeDe(categorie, titre) {
  const s = sansAccents(titre);
  if (/terrain/.test(categorie)) return 'plots-of-land';
  if (/bureaux|boutique|magasin/.test(categorie)) {
    if (/entrepot|hangar/.test(s)) return 'warehouse';
    if (/\bbureau/.test(s) && !/commerc/.test(s)) return 'office';
    return /boutique/.test(s) ? 'shop' : 'commercial';
  }
  if (/entrepot/.test(categorie)) return 'warehouse';
  if (/duplex|triplex/.test(s)) return 'duplex';
  if (/immeuble/.test(categorie)) return 'building';
  if (/studio|\bchambre (moderne|simple)/.test(s) || /^chambres/.test(categorie)) return 'studio';
  if (/appartement/.test(categorie) || /appartement/.test(s)) return 'apartment';
  if (/villa/.test(s)) return 'villa';
  return 'house';
}

function venteOuLocation(titre, type, prix) {
  const s = sansAccents(titre);
  const loue = /\blou(er|e|ee)\b|\balouer\b|\blocation\b/.test(s);
  const vend = /\bvend(re|s|u)?\b|\bvente\b/.test(s);
  if (loue !== vend) return loue ? 'rent' : 'sale';
  if (type === 'plots-of-land') return 'sale';
  if (prix && prix <= LOYER_MAX) return 'rent';
  if (prix && prix >= VENTE_MIN) return 'sale';
  return null;
}

function prixDe(montant, type, surface) {
  if (!montant) return { price: null, price_m2: null };
  if (type === 'plots-of-land' && montant < TERRAIN_PRIX_M2_MAX) {
    return { price: surface ? montant * surface : null, price_m2: montant };
  }
  return { price: montant, price_m2: null };
}

function chambresDe(t) {
  const m = sansAccents(t).match(/\b(\d{1,2})\s*(?:chambres?|ch)\b/);
  return m && Number(m[1]) > 0 && Number(m[1]) < 30 ? Number(m[1]) : null;
}

function recente(iso, maintenant) {
  return !!iso && maintenant - Date.parse(iso) <= AGE_MAX_JOURS * 86400000;
}

function lireCoinafrique(html, maintenant) {
  const vues = new Map();
  for (const bloc of String(html).split('class="card ad__card').slice(1)) {
    const lien = bloc.match(/href="(\/annonce\/([a-z0-9-]+)\/[a-z0-9-]*?-?(\d+))"/);
    const titre = bloc.match(/data-ad-title="([^"]*)"/);
    if (!lien || !titre) continue;
    const lieu = texteDe((bloc.match(/ad__card-location[\s\S]*?<span>([^<]*)/) || [])[1]);
    if (lieu && !/douala/i.test(lieu)) continue;
    /* La photo porte l'heure exacte du dépôt ; à défaut, « 2 jours ». */
    const depot = Number((bloc.match(/uploaded_image\d+_(\d{10})/) || [])[1]) * 1000;
    const publie = depot && depot <= maintenant + 3600000 ? new Date(depot).toISOString()
      : dateRelative(texteDe((bloc.match(/ad__card-timesince[\s\S]*?<\/div>/) || [])[0]), maintenant);
    if (!recente(publie, maintenant)) continue;
    const title = sansTelephone(texteDe(titre[1])).slice(0, 200) || 'Annonce sans titre';
    const type = typeDe(lien[2], title);
    const surface = surfaceDe(title);
    const montant = entier((bloc.match(/data-ad-price="([^"]*)"/) || [])[1]);
    vues.set(lien[3], {
      source: 'coinafrique', source_ref: lien[3], url: 'https://cm.coinafrique.com' + lien[1],
      title, type, rent_sale: venteOuLocation(title, type, montant), ...prixDe(montant, type, surface),
      surface_m2: surface, bedrooms: chambresDe(title), district: null, published_at: publie
    });
  }
  return [...vues.values()];
}

function lireKoutchoumi(html, maintenant) {
  const vues = new Map();
  for (const bloc of String(html).split('class="card card-list"').slice(1)) {
    const lien = bloc.match(/href=["'](\/fr\/(\d+)\/([a-z0-9-]+))["']/);
    const court = texteDe((bloc.match(/class="card-title[^>]*>([\s\S]*?)<\/h3>/) || [])[1]);
    if (!lien || !court) continue;
    const publie = dateRelative(
      /plus d/i.test((bloc.match(/Publi[\s\S]*?<\/strong>/) || [''])[0]) ? ''
        : texteDe((bloc.match(/Publi[\s\S]*?<\/strong>/) || [])[0]), maintenant);
    if (!recente(publie, maintenant)) continue;
    /* « 21 000 000 F | Yassa, Douala » */
    const tete = texteDe((bloc.match(/<h2[^>]*>([\s\S]*?)<\/h2>/) || [])[1]);
    const [montantTexte, lieu] = tete.split('|');
    const district = texteDe(lieu).replace(/,?\s*Douala.*$/i, '').trim() || null;
    /* « Terrain à vendre - Douala, Yassa, <précision> - 600 m2 - … » */
    const alt = texteDe((bloc.match(/<img[^>]*\balt="([^"]*)"/) || [])[1]);
    const debut = district ? alt.indexOf('Douala, ' + district + ',') : -1;
    const precision = debut === -1 ? ''
      : alt.slice(debut + ('Douala, ' + district + ',').length).split(' - ')[0].trim();
    const title = sansTelephone([court, district, precision].filter(Boolean).join(' — ')).slice(0, 200);
    const categorie = lien[3].split('-')[0];
    const type = typeDe(categorie, title + ' ' + lien[3].split('-').slice(0, 2).join(' '));
    const surface = surfaceDe(court) || surfaceDe(alt);
    const montant = entier(montantTexte);
    vues.set(lien[2], {
      source: 'koutchoumi', source_ref: lien[2], url: 'https://www.koutchoumi.com' + lien[1],
      title, type, rent_sale: /-a-louer-/.test(lien[3]) ? 'rent' : 'sale',
      /* Ici le site affiche toujours le prix TOTAL, terrains compris. */
      price: montant, price_m2: type === 'plots-of-land' && montant && surface ? Math.round(montant / surface) : null,
      surface_m2: surface, bedrooms: chambresDe(court), district, published_at: publie
    });
  }
  return [...vues.values()];
}

const LECTEURS = { coinafrique: lireCoinafrique, koutchoumi: lireKoutchoumi };

// ── FIN DES RÈGLES ──

/* Entre deux relevés d'un même site : le bouton du CRM ne doit pas pouvoir
   le solliciter en rafale. */
const REPOS_MINUTES = 60;
const PAUSE_MS = 1500;
const AGENT = 'Mozilla/5.0 (compatible; veille-annonces/1.0)';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

function memeSecret(a: string, b: string) {
  if (!a || !b || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/* pg_cron par le secret partagé, ou l'agent connecté par sa session. */
async function autorise(req: Request, url: string) {
  if (memeSecret(req.headers.get('x-cron-secret') ?? '', Deno.env.get('CRON_SECRET') ?? '')) return true;
  const entete = req.headers.get('Authorization');
  const cle = Deno.env.get('SUPABASE_ANON_KEY') ?? Deno.env.get('SUPABASE_PUBLISHABLE_KEY');
  if (!entete || !cle) return false;
  const { data, error } = await createClient(url, cle, { global: { headers: { Authorization: entete } } }).auth.getUser();
  return !error && !!data?.user;
}

async function relever(db, source) {
  const maintenant = Date.now();
  const annonces = new Map();
  let premiere = true;
  for (const page of PAGES[source.code] ?? []) {
    if (!premiere) await new Promise((r) => setTimeout(r, PAUSE_MS));
    premiere = false;
    const rep = await fetch(page, { headers: { 'User-Agent': AGENT }, signal: AbortSignal.timeout(20000) });
    if (!rep.ok) throw new Error('le site répond ' + rep.status);
    for (const a of LECTEURS[source.code](await rep.text(), maintenant)) annonces.set(a.source_ref, a);
  }
  /* Zéro annonce lue : la page a changé. Le dire, plutôt que « rien de neuf ». */
  if (!annonces.size) throw new Error('aucune annonce lue : la page du site a peut-être changé');
  const { data, error } = await db.from('annonces_sites')
    .upsert([...annonces.values()], { onConflict: 'source,source_ref', ignoreDuplicates: true }).select('id');
  if (error) throw new Error('écriture : ' + error.message);
  return { lues: annonces.size, nouvelles: (data ?? []).length };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed', version: VERSION }, 405);
  console.log('[veille-sites] version', VERSION);

  const url = Deno.env.get('SUPABASE_URL');
  const cleService = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !cleService) return json({ error: 'config_incomplete', version: VERSION }, 500);
  if (!(await autorise(req, url))) return json({ error: 'session_invalide', version: VERSION }, 401);

  const db = createClient(url, cleService, { auth: { persistSession: false } });
  const { data: sources, error } = await db.from('veille_sources').select('*').eq('actif', true);
  if (error) return json({ error: 'lecture_sources', detail: error.message, version: VERSION }, 500);

  const resultats = [];
  for (const s of sources ?? []) {
    if (s.dernier_le && Date.now() - Date.parse(s.dernier_le) < REPOS_MINUTES * 60000) {
      resultats.push({ source: s.nom, repos: true });
      continue;
    }
    const trace: Record<string, unknown> = { dernier_le: new Date().toISOString(), erreur: null };
    try {
      const r = await relever(db, s);
      trace.dernier_lu = r.lues;
      trace.dernier_neuf = r.nouvelles;
      resultats.push({ source: s.nom, ...r });
    } catch (e) {
      trace.erreur = String((e && e.message) || e).slice(0, 300);
      console.error('[veille-sites]', s.code, trace.erreur);
      resultats.push({ source: s.nom, erreur: trace.erreur });
    }
    const maj = await db.from('veille_sources').update(trace).eq('code', s.code);
    if (maj.error) console.error('[veille-sites] trace :', maj.error.message);
  }
  return json({ resultats, version: VERSION });
});
