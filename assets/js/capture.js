/* ═══════════════════════════════════════════════════════════════════
   CAPTURE — lire un export de discussion WhatsApp (sql/16)

   L'agent exporte un groupe de travail (WhatsApp → Plus → Exporter la
   discussion → Sans médias) et dépose le fichier dans le CRM. Ce fichier
   ne fait que le LIRE : découper en messages, écarter ce qui n'est pas une
   offre, calculer une empreinte par annonce. Aucun réseau, aucun modèle :
   tout ici est une règle, donc testable et prévisible. L'analyse du contenu
   (type, prix, quartier) se fait ensuite, sur les seules annonces retenues,
   par la fonction capture-annonces.

   Chargé avant app.js. Expose window.SLCM_CAPTURE, et module.exports pour
   les tests sous Node.
   ═══════════════════════════════════════════════════════════════════ */
(function (racine) {
  'use strict';

  /* Les marques invisibles que WhatsApp sème dans ses exports (sens
     d'écriture, espace insécable étroit). Elles cassent les expressions
     régulières sans jamais se voir. */
  function nettoyer(t) {
    return String(t || '')
      .replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
      .replace(/[\u00a0\u202f]/g, ' ')
      .replace(/\r\n?/g, '\n');
  }

  /* Le début d'un message. Les deux formes rencontrées :
       Android  « 02/11/2026 11:40 - Paul: texte »   (« 02/11/2026 à 11:40 » selon les versions)
       iPhone   « [02/11/2026 11:40:12] Paul: texte »
     Année sur 2 ou 4 chiffres, heure en 24 h ou avec AM/PM. */
  const DEBUT = /^\[?(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4}),?(?:\s+à)?\s+(\d{1,2})[:h.](\d{2})(?:[:.](\d{2}))?(?:\s*([AaPp])\.?\s?[Mm]\.?)?\]?\s*(?:-\s+)?(.*)$/;

  /* Ce qui reste d'une pièce jointe dans un export « sans médias ». */
  const MEDIAS = /<\s*(médias? omis|media omitted|ce message a été modifié|this message was edited)\s*>|\b(image|vidéo|video|audio|gif|sticker|document) (absente?|omitted)\b|\(fichier joint\)/gi;
  const SUPPRIME = /^(ce message a été supprimé|vous avez supprimé ce message|this message was deleted|you deleted this message)\.?$/i;

  /* Une date d'export, lue à la française (jour d'abord). Un mois > 12 trahit
     un export réglé à l'américaine : on inverse. Le Cameroun est à UTC+1
     toute l'année, sans heure d'été : le décalage est fixe. */
  function dateIso(j, m, a, h, mi, s, ampm) {
    let jour = Number(j), mois = Number(m), an = Number(a), heure = Number(h);
    if (mois > 12 && jour <= 12) { const x = jour; jour = mois; mois = x; }
    if (an < 100) an += 2000;
    if (ampm) {
      const pm = /p/i.test(ampm);
      if (pm && heure < 12) heure += 12;
      if (!pm && heure === 12) heure = 0;
    }
    if (!(mois >= 1 && mois <= 12 && jour >= 1 && jour <= 31 && heure < 24)) return null;
    const deux = n => String(n).padStart(2, '0');
    return `${an}-${deux(mois)}-${deux(jour)}T${deux(heure)}:${deux(mi)}:${deux(s || 0)}+01:00`;
  }

  /** Le fichier en messages : [{ posted_at, auteur, texte }].
      Les messages système (« X a ajouté Y », changement de nom du groupe)
      n'ont pas d'auteur : ils sont comptés à part, pas renvoyés. */
  function decouper(texteBrut) {
    const lignes = nettoyer(texteBrut).split('\n');
    const messages = [];
    let courant = null;
    let systeme = 0;

    const clore = () => {
      if (!courant) return;
      const t = courant.lignes.join('\n').replace(MEDIAS, '').trim();
      if (t && !SUPPRIME.test(t)) messages.push({ posted_at: courant.posted_at, auteur: courant.auteur, texte: t });
      courant = null;
    };

    for (const ligne of lignes) {
      const m = ligne.match(DEBUT);
      if (!m) {
        /* Une ligne sans horodatage prolonge le message en cours : une
           annonce s'écrit volontiers sur plusieurs lignes. */
        if (courant) courant.lignes.push(ligne);
        continue;
      }
      clore();
      const reste = m[8];
      const sep = reste.indexOf(': ');
      if (sep <= 0) { systeme++; continue; }
      courant = {
        posted_at: dateIso(m[1], m[2], m[3], m[4], m[5], m[6], m[7]),
        auteur: reste.slice(0, sep).trim(),
        lignes: [reste.slice(sep + 2)]
      };
    }
    clore();
    return { messages, systeme };
  }

  /* ─────────────── Tri : une offre, ou du bavardage ? ───────────────

     Règle volontairement simple, réglée sur les messages des groupes de
     Douala. Elle doit surtout ne pas laisser passer « Bonjour à tous »,
     « Dispo ? », « Envoyé en privé » — chacun coûterait un appel d'analyse.
     Une offre douteuse qui passe sera écartée par l'analyse (« pas un
     bien ») ; une offre réelle écartée ici serait perdue. Dans le doute,
     on garde. */
  const BIEN = /\b(terrains?|parcelles?|lots?|apparts?|appartements?|studios?|chambres?|villas?|duplex|triplex|maisons?|immeubles?|magasins?|boutiques?|bureaux?|entrep[oô]ts?|locaux|local|hangars?|r[ée]sidences?|meubl[ée]e?s?|hectares?|ha|m2|m²|cases?)\b/i;
  const TRANSACTION = /\b(à|a)\s+(vendre|louer)\b|\bvend[sre]?\b|\bloue\b|\blocation\b|\bvente\b|\bdispo(nible)?s?\b|\bbail\b|\btitr[ée]e?\b|\bprix\b|\bloyer\b/i;
  const PRIX = /\d[\d\s.,]*\s*(k|m|mil+e?s?|millions?|mio|fcfa|cfa|frs?|f)\b|\b\d{2,3}[\s.]\d{3}\b/i;
  const SURFACE = /\d\s*(m2|m²|mètres?\s+carrés?|ha\b|hectares?)/i;
  /* Une DEMANDE (« je cherche un 2 chambres à Bonapriso ») ressemble à une
     offre — mêmes mots, souvent un budget. Elle n'en est pas une. */
  const DEMANDE = /\b(je|on|nous|mon client|ma cliente|client|cliente)\s+(cherche|recherche|veut|voudrait)\b|\brecherche\s+(un|une|des)\b|\bbesoin\s+d['’e]|\bqui\s+(a|aurait|dispose)\b/i;

  function ressembleAnnonce(texte) {
    const t = String(texte || '');
    if (t.replace(/\s+/g, ' ').trim().length < 30) return false;
    if (DEMANDE.test(t.slice(0, 120))) return false;
    if (!BIEN.test(t)) return false;
    return TRANSACTION.test(t) || PRIX.test(t) || SURFACE.test(t);
  }

  /* ─────────────── Empreinte ───────────────

     Le même texte, reposté ou partagé dans un autre groupe, doit donner la
     même empreinte, même si les espaces, la casse, les accents ou les émojis
     diffèrent. Deux hachages FNV-1a 32 bits de graines différentes, plus la
     longueur : une collision fortuite entre deux annonces réelles est
     négligeable à l'échelle de quelques milliers de messages. */
  function normaliser(texte) {
    return String(texte || '').toLowerCase()
      .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, ' ').trim();
  }

  function fnv(s, graine) {
    let h = graine >>> 0;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h.toString(16).padStart(8, '0');
  }

  function empreinte(texte) {
    const n = normaliser(texte);
    return fnv(n, 2166136261) + fnv(n, 0x9747b28c) + '-' + n.length.toString(36);
  }

  /** Le nom du groupe d'après le nom du fichier exporté. */
  function groupeDepuisFichier(nom) {
    const base = String(nom || '').replace(/\.(txt|zip)$/i, '');
    const m = base.match(/(?:discussion whatsapp avec|whatsapp chat with|chat whatsapp con|conversa do whatsapp com)\s+(.+)$/i);
    const g = (m ? m[1] : base).replace(/^_?chat$/i, '').trim();
    return g || null;
  }

  /** Tout l'export, prêt à enregistrer.
      Renvoie les compteurs pour l'écran, et les annonces retenues — une seule
      par empreinte, la plus ancienne : c'est elle qui date l'offre.
      `apparitions` garde en plus CHAQUE parution (qui, quand) : le même
      texte repris par un autre confrère n'est plus perdu (sql/29).
      `depuis` (date ISO ou ms, facultatif) : les messages plus anciens sont
      laissés de côté et comptés dans `anciens`. Un export contient TOUT
      l'historique du groupe (3 ans pour SHINE IMMO au 01/12/2026 : 8 947
      offres, dont 45 du dernier mois) ; sans cette limite, l'import enverrait
      des milliers de biens périmés à l'analyse payante. Un message dont la
      date n'a pas pu être lue est gardé : on ne sait pas l'écarter.
      `depuisPro` (facultatif, plus ancien que `depuis`) : un bien
      commercial (estPro) reste gardé jusqu'à cette date — ces biens sont
      rares et se louent lentement ; ils sont comptés dans `prosAnciens`. */
  function preparer(texteBrut, groupe, depuis, depuisPro) {
    const { messages, systeme } = decouper(texteBrut);
    const vues = new Map();
    const apparitions = new Map();
    const seuil = depuis ? new Date(depuis).getTime() : 0;
    const seuilPro = depuisPro ? new Date(depuisPro).getTime() : seuil;
    let ignores = 0, anciens = 0, prosAnciens = 0;
    for (const m of messages) {
      const t = m.posted_at ? Date.parse(m.posted_at) : NaN;
      if (seuil && t < seuil) {
        if (!(t >= seuilPro && estPro(m.texte) && ressembleAnnonce(m.texte))) { anciens++; continue; }
        prosAnciens++;
      }
      if (!ressembleAnnonce(m.texte)) { ignores++; continue; }
      const e = empreinte(m.texte);
      const g = groupe || null;
      const cle = [e, m.auteur, g, m.posted_at].join('|');
      if (!apparitions.has(cle)) apparitions.set(cle, { empreinte: e, auteur: m.auteur, groupe: g, posted_at: m.posted_at });
      if (vues.has(e)) continue;
      vues.set(e, { message: m.texte, empreinte: e, posted_at: m.posted_at, auteur: m.auteur, groupe: g });
    }
    return { total: messages.length, systeme, ignores, anciens, prosAnciens, annonces: [...vues.values()], apparitions: [...apparitions.values()] };
  }

  /* ─────────────── Biens professionnels ───────────────
     Entrepôts, bureaux, boutiques, locaux commerciaux : les commissions les
     plus fortes, noyées dans le flot des appartements. « magasin » seul
     n'en est pas un (au Cameroun, c'est le débarras d'une maison), ni « un
     bureau » au singulier (la pièce d'une villa). */
  const PRO = /\b(entrep[oô]ts?|hangars?|locaux|local (?:commercial|professionnel|[aà] usage)|espaces? (?:commercial|commerciaux|de bureaux?)|bureaux|plateaux? (?:de )?bureaux?|immeubles? (?:commercial|commerciaux|de bureaux)|boutiques?|show[- ]?rooms?|magasins? de stockage|usines?|zone industrielle)\b/i;
  const TYPES_PRO = ['warehouse', 'office', 'shop', 'commercial'];

  function estPro(texte) { return PRO.test(String(texte || '')); }

  /* ─────────────── Carte des confrères ───────────────
     Qui détient vraiment les biens, où, et qui ne fait que relayer. Chaque
     bien (annonces regroupées par regrouperMemesBiens) a une source :
     l'annonceur confirmé (sql/30), sinon le premier du classement s'il
     devance nettement le second. Les autres auteurs du bien le relaient ;
     leur prix, comparé à celui de la source, mesure la marge ajoutée.
     opts : { cleQuartier(a), nomQuartier(a), parutionsDe(a), numeroDe(auteur) } */
  function carteConfreres(annonces, opts) {
    const o = opts || {};
    const cleQ = o.cleQuartier || (a => normaliser(a.district));
    const nomQ = o.nomQuartier || (a => a.district || '');
    const groupes = regrouperMemesBiens(annonces || [], cleQ);
    const vus = new Set();
    const par = new Map();
    const fiche = auteur => {
      if (!par.has(auteur)) par.set(auteur, { auteur, biens: 0, sources: 0, relais: 0, ecarts: [],
        quartiers: new Map(), types: new Map(), derniere: null });
      return par.get(auteur);
    };
    const compter = (m, k) => { if (k) m.set(k, (m.get(k) || 0) + 1); };

    for (const a of annonces || []) {
      if (vus.has(a.id)) continue;
      const bien = groupes.get(a.id) || [a];
      bien.forEach(x => vus.add(x.id));
      const cands = classerAnnonceurs(bien, o.parutionsDe, o.numeroDe);
      const confirme = (bien.find(x => x.annonceur_principal) || {}).annonceur_principal;
      const net = cands.length === 1 || (cands.length > 1 && cands[0].score > cands[1].score);
      const source = confirme || (net ? cands[0].auteur : null);
      const prixSource = (cands.find(c => c.auteur === source) || {}).prix;
      const q = nomQ(a);
      for (const c of cands) {
        const f = fiche(c.auteur);
        f.biens++;
        compter(f.quartiers, q);
        compter(f.types, a.type);
        if (c.premiere && !(f.derniere && Date.parse(f.derniere) >= Date.parse(c.premiere))) f.derniere = c.premiere;
        if (source === c.auteur) f.sources++;
        else if (source) {
          f.relais++;
          if (prixSource && c.prix) f.ecarts.push(c.prix / prixSource - 1);
        }
      }
    }
    const trier = m => [...m.entries()].sort((x, y) => y[1] - x[1]);
    return [...par.values()].map(f => ({
      auteur: f.auteur, biens: f.biens, sources: f.sources, relais: f.relais,
      marge: f.ecarts.length ? f.ecarts.reduce((s, x) => s + x, 0) / f.ecarts.length : null,
      quartiers: trier(f.quartiers), types: trier(f.types), derniere: f.derniere
    })).sort((x, y) => y.sources - x.sources || y.biens - x.biens || x.auteur.localeCompare(y.auteur));
  }

  /** Les parutions d'une annonce, résumées pour l'affichage : un auteur par
      ligne, sa première date, son nombre de parutions et ses groupes, dans
      l'ordre d'arrivée. Le premier de la liste est le premier à avoir posté
      ce texte DANS LES GROUPES IMPORTÉS — un indice, pas une preuve : la
      source peut se trouver dans un groupe qu'on n'exporte pas. */
  function resumerApparitions(liste) {
    const parAuteur = new Map();
    for (const a of (liste || [])) {
      const k = String(a.auteur || '').trim() || '?';
      const r = parAuteur.get(k) || { auteur: k, premiere: null, fois: 0, groupes: [] };
      r.fois++;
      /* Comparées en millisecondes : la base renvoie « …+00:00 », l'export
         « …+01:00 » — comparer les textes mentirait d'une heure. */
      const t = Date.parse(a.posted_at);
      if (t && !(r.premiere && Date.parse(r.premiere) <= t)) r.premiere = a.posted_at;
      if (a.groupe && !r.groupes.includes(a.groupe)) r.groupes.push(a.groupe);
      parAuteur.set(k, r);
    }
    const date = r => Date.parse(r.premiere) || Infinity;
    return [...parAuteur.values()].sort((x, y) => date(x) - date(y));
  }

  /* ─────────────── Même bien, autres mots (01/12/2026) ───────────────

     Un confrère qui reprend l'annonce d'un autre la retouche : il ajoute
     « Mon direct officiel », change le contact, gonfle le prix de sa marge.
     L'empreinte ne les rapproche plus. Deux annonces analysées sont tenues
     pour LE MÊME BIEN si rien ne les contredit (transaction, type, surface,
     chambres, prix à 30 % près) et si, au choix :
       - leurs textes partagent l'essentiel de leurs mots (≥ 60 %) ;
       - ce sont deux ventes au même quartier, de même surface ;
       - leurs textes se ressemblent (≥ 40 %) au même quartier.
     Prudent à dessein : rien n'est fusionné, l'agent voit les annonces
     regroupées et tranche. */
  const MOTS_VIDES = new Set(['les', 'des', 'une', 'pour', 'avec', 'dans', 'sur', 'est', 'qui',
    'par', 'pas', 'plus', 'tres', 'bien', 'vous', 'nous', 'que', 'aux', 'son', 'ses', 'sans']);

  function motsDe(texte) {
    return new Set(normaliser(texte).split(' ').filter(m => m.length >= 3 && !MOTS_VIDES.has(m)));
  }

  /** Part des mots communs (indice de Jaccard), de 0 à 1. */
  function similarite(a, b) {
    const x = a instanceof Set ? a : motsDe(a), y = b instanceof Set ? b : motsDe(b);
    if (!x.size || !y.size) return 0;
    let communs = 0;
    for (const m of x) if (y.has(m)) communs++;
    return communs / (x.size + y.size - communs);
  }

  /* Deux montants compatibles : l'un des deux inconnu, ou écart ≤ 30 %
     (la marge qu'un relais ajoute volontiers). */
  function prixCompatibles(p, q) {
    const a = Number(p) || 0, b = Number(q) || 0;
    if (!(a > 0 && b > 0)) return true;
    return Math.abs(a - b) / Math.max(a, b) <= 0.3;
  }
  const egauxOuInconnus = (p, q) => !(Number(p) > 0 && Number(q) > 0) || Number(p) === Number(q);

  function memeBien(a, b, cleQuartier, motsA, motsB) {
    if (a.rent_sale && b.rent_sale && a.rent_sale !== b.rent_sale) return false;
    if (a.type && b.type && a.type !== b.type) return false;
    if (!egauxOuInconnus(a.surface_m2, b.surface_m2) || !egauxOuInconnus(a.bedrooms, b.bedrooms)) return false;
    if (!prixCompatibles(a.price, b.price) || !prixCompatibles(a.price_m2, b.price_m2)) return false;
    /* Deux quartiers connus et différents : deux biens, même si le texte
       se ressemble — un confrère réutilise son gabarit d'une annonce à
       l'autre (« Bjr les chefs, chambre à louer lieu dit… »). */
    const q = cleQuartier(a), qb = cleQuartier(b);
    if (q && qb && q !== qb) return false;
    const sim = similarite(motsA || a.message, motsB || b.message);
    if (sim >= 0.6) return true;
    if (!q || q !== qb) return false;
    if (a.rent_sale === 'sale' && b.rent_sale === 'sale' && a.type && a.type === b.type
        && Number(a.surface_m2) > 0 && Number(a.surface_m2) === Number(b.surface_m2)) return true;
    return sim >= 0.4;
  }

  /** Les annonces regroupées par bien : Map id → [annonces du même bien],
      pour les seules annonces qui ont au moins un double. `cleQuartier(a)`
      rend le quartier normalisé (l'écran connaît les secteurs, pas ce
      fichier) ; à défaut, le quartier lu par l'analyse. */
  function regrouperMemesBiens(annonces, cleQuartier) {
    const q = cleQuartier || (a => normaliser(a.district));
    const liste = (annonces || []).filter(a => a && a.id != null);
    const mots = new Map(liste.map(a => [a.id, motsDe(a.message)]));
    const parent = new Map(liste.map(a => [a.id, a.id]));
    const racine = id => { while (parent.get(id) !== id) id = parent.get(id); return id; };
    /* Seules des annonces de même transaction et même type peuvent être le
       même bien : on ne compare qu'à l'intérieur de ces familles. */
    const familles = new Map();
    liste.forEach(a => {
      const k = (a.rent_sale || '?') + '|' + (a.type || '?');
      if (!familles.has(k)) familles.set(k, []);
      familles.get(k).push(a);
    });
    for (const f of familles.values()) {
      for (let i = 0; i < f.length; i++) {
        for (let j = i + 1; j < f.length; j++) {
          if (racine(f[i].id) === racine(f[j].id)) continue;
          if (memeBien(f[i], f[j], q, mots.get(f[i].id), mots.get(f[j].id))) parent.set(racine(f[j].id), racine(f[i].id));
        }
      }
    }
    const groupes = new Map();
    liste.forEach(a => {
      const r = racine(a.id);
      if (!groupes.has(r)) groupes.set(r, []);
      groupes.get(r).push(a);
    });
    const out = new Map();
    for (const g of groupes.values()) if (g.length > 1) g.forEach(a => out.set(a.id, g));
    return out;
  }

  /* ─────────────── Qui est l'annonceur principal ? ───────────────

     Des indices, pas une preuve — l'agent confirme d'un clic :
       premier    +3  le premier à avoir posté le bien (groupes importés)
       cite       +3  son numéro figure dans l'annonce d'un AUTRE confrère
       direct     +2  il écrit « mon direct », « direct propriétaire »…
       moinsCher  +1  le prix le plus bas : un relais ajoute sa marge
       relaie     −2  il poste un numéro qui n'est pas le sien
       partage    −1  il écrit « collabo », « partage »… */
  const DIRECT = /\b(mon|en|du|ma)\s+direct\b|\bdirect\s+(officiel|proprio|propri[ée]taire|bailleur)\b|\bje suis (le |la )?(propri[ée]taire|bailleur)\b/i;
  const PARTAGE = /\bcollabo(ration)?\b|\bpartag[ée]e?s?\b|\bpartage\b/i;

  /** Un numéro camerounais réduit à ses chiffres utiles : 9 chiffres
      commençant par 6 (mobile), ou 8 après l'indicatif (ancien plan). Un
      prix (« 20.000.000 ») ne passe pas. */
  function cleNumero(s) {
    let d = String(s || '').replace(/\D/g, '');
    if (d.startsWith('00')) d = d.slice(2);
    const indicatif = d.startsWith('237');
    if (indicatif) d = d.slice(3);
    if (d.length === 9 && d[0] === '6') return d;
    if (indicatif && d.length === 8) return d;
    return '';
  }

  function numerosCites(texte) {
    return [...new Set((String(texte || '').match(/\+?\d[\d\s.-]{7,}\d/g) || []).map(cleNumero).filter(Boolean))];
  }

  /** Les candidats, du plus probable au moins probable :
      [{ auteur, score, premiere, prix, indices: [{code, ...}], annonces }].
      `parutionsDe(annonce)` rend ses parutions (sql/29) ; sans elles,
      l'auteur et la date de l'annonce tiennent lieu de parution unique.
      `numeroDe(auteur)` (facultatif) rend le numéro d'un auteur connu par
      son nom — l'écran le tire des fiches confrères. */
  function classerAnnonceurs(groupe, parutionsDe, numeroDe) {
    const cands = new Map();
    const cand = auteur => {
      if (!cands.has(auteur)) cands.set(auteur, { auteur, score: 0, premiere: null, prix: null, indices: [], annonces: [], textes: [] });
      return cands.get(auteur);
    };
    for (const a of (groupe || [])) {
      const ps = (parutionsDe && parutionsDe(a)) || [];
      const liste = ps.length ? ps : [{ auteur: a.auteur, posted_at: a.posted_at }];
      for (const p of liste) {
        const c = cand(String(p.auteur || '').trim() || '?');
        const t = Date.parse(p.posted_at);
        if (t && !(c.premiere && Date.parse(c.premiere) <= t)) c.premiere = p.posted_at;
        if (Number(a.price) > 0 && !(c.prix && c.prix <= Number(a.price))) c.prix = Number(a.price);
        if (!c.annonces.includes(a)) { c.annonces.push(a); c.textes.push(String(a.message || '')); }
      }
    }
    const tous = [...cands.values()];
    const marquer = (c, code, points, extra) => { c.score += points; c.indices.push(Object.assign({ code }, extra)); };

    const dates = tous.filter(c => c.premiere).sort((x, y) => Date.parse(x.premiere) - Date.parse(y.premiere));
    if (dates.length > 1 && Date.parse(dates[0].premiere) < Date.parse(dates[1].premiere)) marquer(dates[0], 'premier', 3);

    const numeros = new Map(tous.map(c => [c, cleNumero(c.auteur) || cleNumero(numeroDe && numeroDe(c.auteur))]));
    for (const c of tous) {
      const cites = new Set(c.textes.flatMap(numerosCites));
      if (c.textes.some(t => DIRECT.test(t))) marquer(c, 'direct', 2);
      if (c.textes.some(t => PARTAGE.test(t))) marquer(c, 'partage', -1);
      const moi = numeros.get(c);
      if (moi && cites.size && !cites.has(moi)) marquer(c, 'relaie', -2);
      for (const autre of tous) {
        const n = numeros.get(autre);
        if (autre !== c && n && cites.has(n)) marquer(autre, 'cite', 3, { par: c.auteur });
      }
    }

    const prix = tous.filter(c => c.prix).sort((x, y) => x.prix - y.prix);
    if (prix.length > 1 && prix[0].prix < prix[1].prix) marquer(prix[0], 'moinsCher', 1);

    tous.forEach(c => { delete c.textes; });
    return tous.sort((x, y) => y.score - x.score
      || (Date.parse(x.premiere) || Infinity) - (Date.parse(y.premiere) || Infinity));
  }

  /* ─────────────── Retrouver une annonce à partir de son texte ───────────────

     Les agents reprennent les annonces des confrères presque mot pour mot.
     Un texte collé retrouve donc ses traces : à l'identique par l'empreinte,
     retouché (« Mon direct », autre contact, prix gonflé) par la part de
     mots communs. Le premier à l'avoir posté est le meilleur indice de
     l'annonceur d'origine — dans les groupes importés seulement. */

  /** Les mots les plus longs du texte, pour présélectionner en base. */
  function motsDistinctifs(texte, n) {
    const vus = new Set();
    return (String(texte || '').toLowerCase().match(/[a-zà-öø-ÿ]{6,}/g) || [])
      .filter(m => !vus.has(m) && vus.add(m))
      .sort((a, b) => b.length - a.length)
      .slice(0, n || 4);
  }

  const parDate = (x, y) => (Date.parse(x.posted_at) || Infinity) - (Date.parse(y.posted_at) || Infinity);

  /**
   * `candidats` : annonces_captees ; `parutionsDe(empreinte)` : ses
   * parutions (sql/29). Retourne les annonces retrouvées (identique d'abord,
   * puis par ressemblance) et toutes leurs parutions dans l'ordre du temps.
   */
  function tracerAnnonce(texte, candidats, parutionsDe, seuil) {
    const e = empreinte(texte), mots = motsDe(texte);
    const min = seuil == null ? 0.5 : seuil;
    const traces = [];
    const dejaVues = new Set();
    for (const a of candidats || []) {
      if (dejaVues.has(a.id)) continue;
      dejaVues.add(a.id);
      const exact = a.empreinte === e;
      const sim = exact ? 1 : similarite(mots, motsDe(a.message));
      if (sim < min) continue;
      const liste = (parutionsDe && parutionsDe(a.empreinte)) || [];
      const parutions = (liste.length ? liste : [{ auteur: a.auteur, groupe: a.groupe, posted_at: a.posted_at }])
        .slice().sort(parDate);
      traces.push({ annonce: a, exact, sim, parutions });
    }
    traces.sort((x, y) => (y.exact - x.exact) || (y.sim - x.sim) || parDate(x.annonce, y.annonce));

    const cles = new Set();
    const toutes = [];
    traces.forEach(t => t.parutions.forEach(p => {
      const cle = [p.auteur, p.groupe, p.posted_at].join('|');
      if (cles.has(cle)) return;
      cles.add(cle);
      toutes.push(Object.assign({ exact: t.exact, sim: t.sim, annonce: t.annonce }, p));
    }));
    toutes.sort(parDate);
    return { empreinte: e, traces, parutions: toutes, premier: toutes[0] || null };
  }

  const api = { nettoyer, decouper, ressembleAnnonce, normaliser, empreinte, groupeDepuisFichier, preparer, resumerApparitions,
    similarite, regrouperMemesBiens, cleNumero, numerosCites, classerAnnonceurs, motsDistinctifs, tracerAnnonce,
    estPro, TYPES_PRO, carteConfreres };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (racine) racine.SLCM_CAPTURE = api;
})(typeof window !== 'undefined' ? window : null);
