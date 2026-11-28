/* ═══════════════════════════════════════════════════════════════════
   ÉTAT DES LIEUX — formulaire sur la fiche d'un bail (28/11/2026)

   Chargé APRÈS app.js, dont il utilise les fonctions globales
   (supabaseClient, getAll, escHtml, escAttr, UI, mainContent, floorLabel,
   attachDateEcho, storeLeaseFile, showLeaseDetail).

   Le parcours, sur le téléphone, devant le logement :
     1. tout ce que le CRM sait déjà est pré-rempli (logement, bailleur,
        locataire, date du bail) ;
     2. une ligne par élément, organisée par FONCTION (peinture,
        électricité, menuiserie, sols, plomberie), un appui pour l'état ;
     3. les deux parties signent au doigt ;
     4. le PDF (noir et blanc, mise en page de la v3 papier) est rangé sur
        le bail, avec les réponses (lease_documents.content), puis envoyé
        au locataire par le partage du téléphone (WhatsApp…).

   Le brouillon est gardé dans le navigateur à chaque saisie : un appel
   entrant, une page rechargée ou un réseau qui tombe ne perdent rien.
   Si le rangement échoue (réseau, sql/28 pas jouée), le PDF reste
   téléchargeable : rien de ce qui a été signé ne se perd.
   ═══════════════════════════════════════════════════════════════════ */

const EDL_PIECES = ['Salon', 'Cuisine', 'Chambre 1', 'Chambre 2', 'Chambre 3',
                    'Salle de bain 1', 'Salle de bain 2', 'WC visiteur', 'Balcon'];

/* Le modèle de l'immeuble de Denver, validé le 28/11/2026 : sans parties
   communes, clés limitées aux portes fermant à clé (toilettes exclues),
   eau au forage sans facture. `version` est enregistré avec les réponses :
   si le modèle change, un ancien état des lieux reste lisible. */
const EDL_MODELE = {
  version: 1,
  eau: 'forage (pas de facture)',
  cles: ["Porte d'entrée", 'Salon — porte 1', 'Salon — porte 2', 'Cuisine — porte 1',
         'Cuisine — porte 2', 'Chambre 1', 'Chambre 2', 'Chambre 3'],
  fonctions: [
    { id: 'peinture',    titre: 'Peinture',    sous: 'murs et plafonds',                              lignes: EDL_PIECES },
    { id: 'electricite', titre: 'Électricité', sous: 'prises, interrupteurs, éclairage',              lignes: EDL_PIECES },
    { id: 'menuiserie',  titre: 'Menuiserie',  sous: 'portes, fenêtres, vitrages, placards, serrures', lignes: EDL_PIECES },
    { id: 'sols',        titre: 'Sols',        sous: 'carrelage, plinthes',                           lignes: EDL_PIECES },
    { id: 'plomberie',   titre: 'Plomberie',   sous: 'robinets, évacuations, appareils', lignes: [
        'Cuisine — évier, robinet', 'Salle de bain 1 — douche, lavabo', "Salle de bain 1 — WC, chasse d'eau",
        'Salle de bain 2 — douche, lavabo', "Salle de bain 2 — WC, chasse d'eau",
        'WC visiteur — cuvette, chasse, lavabo', 'Balcon — évacuation des eaux'] }
  ]
};

/* SO = sans objet : la pièce n'existe pas dans ce logement. C'est une
   réponse, pas un oubli — elle ne compte pas parmi les lignes manquantes. */
const EDL_ETATS = [['N', 'Neuf'], ['B', 'Bon'], ['U', 'Usagé'], ['M', 'Mauvais'], ['SO', 'Sans objet']];

const edlDraftKey = (leaseId) => 'slcm_edl_brouillon_' + Number(leaseId);

/* ─────────────── Les données (fonctions PURES, testées) ─────────────── */

function edlEmptyContent(ctx) {
  const c = ctx || {};
  const etats = {};
  EDL_MODELE.fonctions.forEach(f => {
    etats[f.id] = {};
    f.lignes.forEach(l => { etats[f.id][l] = { etat: '', obs: '' }; });
  });
  const cles = {};
  EDL_MODELE.cles.forEach(p => { cles[p] = { nb: '', obs: '' }; });
  return {
    modele: EDL_MODELE.version,
    type: '',
    date: c.today || '',
    bail_signe_le: c.bailSigneLe || '',
    logement: c.logement || '',
    adresse: c.adresse || '',
    bailleur: { nom: c.bailleurNom || '', tel: c.bailleurTel || '' },
    preneur: { nom: c.preneurNom || '', tel: c.preneurTel || '', cni: '' },
    compteur: { numero: '', solde: '' },
    eau: EDL_MODELE.eau,
    cles: cles,
    etats: etats,
    observations: '',
    photos: ''
  };
}

/* Les lignes sans état, dans l'ordre du formulaire. */
function edlMissing(content) {
  const out = [];
  EDL_MODELE.fonctions.forEach(f => f.lignes.forEach(l => {
    const v = content && content.etats && content.etats[f.id] && content.etats[f.id][l];
    if (!v || !v.etat) out.push(f.titre + ' · ' + l);
  }));
  return out;
}

/* Ce qui empêche de terminer. Les lignes manquantes ne bloquent pas : elles
   se confirment (un logement peut se constater en partie). */
function edlBlocking(content, sig) {
  const out = [];
  if (!content.type) out.push("choisir « Entrée » ou « Sortie »");
  if (!content.date) out.push("la date de l'état des lieux");
  if (!content.preneur.nom) out.push('le nom du preneur');
  if (!sig || !sig.bailleur) out.push('la signature du bailleur ou mandataire');
  if (!sig || !sig.preneur) out.push('la signature du preneur');
  return out;
}

const edlDateFR = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  return m ? m[3] + '/' + m[2] + '/' + m[1] : '';
};

/* ─────────────── L'écran ─────────────── */

let edl = null;   // { leaseId, content, sig: {bailleur, preneur}, savedAt }

async function showEtatDesLieux(leaseId) {
  UI.showLoading();
  const [leases, properties, clients] = await Promise.all([
    getAll('leases'), getAll('properties'), getAll('clients')
  ]);
  const l = leases.find(x => String(x.id) === String(leaseId));
  if (!l) { mainContent.innerHTML = '<h2>Bail introuvable</h2>'; return; }
  const bien = properties.find(p => String(p.id) === String(l.property_id)) || {};
  const im = bien.parent_id ? properties.find(p => String(p.id) === String(bien.parent_id)) : null;
  const bailleur = clients.find(c => String(c.id) === String(l.landlord_id || bien.landlord_id || (im && im.landlord_id))) || {};
  const preneur = clients.find(c => String(c.id) === String(l.tenant_id)) || {};

  /* L'adresse est celle de l'IMMEUBLE, complète : le complément (« près de
     l'école internationale DEWEY ») se range une fois pour toutes dans
     l'adresse de l'immeuble, et chaque état des lieux le reprend. */
  const adresse = [im ? im.title : '', (im || bien).address, (im || bien).district]
    .filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(' — ');
  const logement = bien.unit_label
    ? [floorLabel(bien.floor), bien.unit_label].filter(Boolean).join(' — ')
    : (bien.title || '');

  const neuf = edlEmptyContent({
    today: new Date().toISOString().slice(0, 10),
    bailSigneLe: String(l.start_date || '').slice(0, 10),
    logement: logement, adresse: adresse,
    bailleurNom: bailleur.name, bailleurTel: bailleur.phone,
    preneurNom: preneur.name, preneurTel: preneur.phone
  });

  let repris = null;
  try { repris = JSON.parse(localStorage.getItem(edlDraftKey(leaseId)) || 'null'); } catch (e) { repris = null; }
  edl = repris && repris.content && repris.content.modele === EDL_MODELE.version
    ? { leaseId: leaseId, content: repris.content, sig: repris.sig || {}, savedAt: repris.savedAt }
    : { leaseId: leaseId, content: neuf, sig: {}, savedAt: null };

  edlRender(!!repris);
}

function edlRender(repris) {
  const c = edl.content;
  const champ = (k, label, v, attrs) => `<div class="form-group">
      <label>${label}</label>
      <input data-k="${k}" value="${escAttr(v || '')}" ${attrs || ''}>
    </div>`;
  const radioType = (val, label) => `<label class="edl-chip"><input type="radio" name="edl-type" value="${val}" ${c.type === val ? 'checked' : ''}><span>${label}</span></label>`;

  mainContent.innerHTML = `
    <h2>État des lieux</h2>
    <p class="item-meta">${escHtml(c.logement)} · ${escHtml(c.adresse)}</p>
    ${repris ? `<div class="alert-match"><p>Brouillon repris${edl.savedAt ? ' (' + escHtml(new Date(edl.savedAt).toLocaleString('fr-FR')) + ')' : ''}.</p>
      <button type="button" class="ghost-btn" onclick="edlRestart()">Repartir d'un formulaire vide</button></div>` : ''}

    <form id="edl-form" class="edl" autocomplete="off">
      <div class="card">
        <div class="edl-chips">${radioType('entree', 'Entrée')}${radioType('sortie', 'Sortie')}</div>
        ${champ('date', "Date de l'état des lieux :", c.date, 'type="date" id="edl-date"')}
        <small class="item-meta" id="edl-date-echo"></small>
        ${champ('bail_signe_le', 'Bail signé le :', c.bail_signe_le, 'type="date" id="edl-bail"')}
        <small class="item-meta" id="edl-bail-echo"></small>
        ${champ('logement', 'Logement :', c.logement)}
        ${champ('adresse', 'Adresse :', c.adresse)}
      </div>

      <h3>Les parties</h3>
      <div class="card">
        ${champ('bailleur.nom', 'Bailleur ou mandataire — nom et prénom :', c.bailleur.nom)}
        <small class="item-meta">Pré-rempli avec le propriétaire. Si un mandataire signe à sa place, mets ici le nom du mandataire.</small>
        ${champ('bailleur.tel', 'Bailleur ou mandataire — téléphone :', c.bailleur.tel, 'type="tel"')}
        ${champ('preneur.nom', 'Preneur — nom et prénom :', c.preneur.nom)}
        ${champ('preneur.tel', 'Preneur — téléphone :', c.preneur.tel, 'type="tel"')}
        ${champ('preneur.cni', 'Preneur — n° de CNI :', c.preneur.cni)}
      </div>

      <h3>Compteurs</h3>
      <div class="card">
        ${champ('compteur.numero', 'Électricité prépayée — n° du compteur :', c.compteur.numero, 'inputmode="numeric"')}
        ${champ('compteur.solde', 'Solde (kWh) :', c.compteur.solde, 'inputmode="decimal"')}
        <p class="item-meta">Eau : ${escHtml(c.eau)}</p>
      </div>

      <h3>Clés remises</h3>
      <div class="card">
        ${EDL_MODELE.cles.map((p, i) => `<div class="edl-key">
          <span class="edl-label">${escHtml(p)}</span>
          <input class="edl-nb" data-cle="${i}" data-champ="nb" type="number" min="0" max="20" inputmode="numeric"
                 placeholder="Nb" value="${escAttr((c.cles[p] || {}).nb)}">
          <input class="edl-obs" data-cle="${i}" data-champ="obs" maxlength="60" placeholder="Observation"
                 value="${escAttr((c.cles[p] || {}).obs)}">
        </div>`).join('')}
      </div>

      <p class="item-meta"><strong>N</strong> neuf · <strong>B</strong> bon état · <strong>U</strong> usagé ·
        <strong>M</strong> mauvais état · <strong>—</strong> sans objet (la pièce n'existe pas).</p>

      ${EDL_MODELE.fonctions.map(f => `
        <h3>${escHtml(f.titre)} <small class="item-meta">— ${escHtml(f.sous)}</small></h3>
        <div class="card">
          ${f.lignes.map((ligne, i) => {
            const v = (c.etats[f.id] || {})[ligne] || {};
            return `<div class="edl-line">
              <span class="edl-label">${escHtml(ligne)}</span>
              <span class="edl-seg">${EDL_ETATS.map(([code, nom]) => `<label title="${escAttr(nom)}">
                <input type="radio" name="edl-${f.id}-${i}" value="${code}" ${v.etat === code ? 'checked' : ''}>
                <span>${code === 'SO' ? '—' : code}</span></label>`).join('')}</span>
              <input class="edl-obs" data-f="${f.id}" data-i="${i}" placeholder="Observation" value="${escAttr(v.obs)}">
            </div>`;
          }).join('')}
        </div>`).join('')}

      <h3>Observations générales et réserves</h3>
      <div class="card">
        <textarea data-k="observations" rows="4">${escHtml(c.observations)}</textarea>
        ${champ('photos', 'Photographies prises (nombre) :', c.photos, 'type="number" min="0" inputmode="numeric"')}
      </div>

      <h3>Signatures</h3>
      <p class="item-meta">Chaque partie signe au doigt dans son cadre. Le PDF portera la mention « Lu et approuvé ».</p>
      <div class="edl-sigs">
        ${['bailleur', 'preneur'].map(qui => `<div class="card">
          <strong>${qui === 'bailleur' ? 'Le bailleur ou mandataire' : 'Le preneur'}</strong>
          <canvas class="edl-pad" data-sig="${qui}"></canvas>
          <button type="button" class="ghost-btn" data-effacer="${qui}">Effacer</button>
        </div>`).join('')}
      </div>
    </form>

    <div class="toolbar edl-actions">
      <button type="button" id="edl-finir" class="btn btn-primary">Terminer : PDF et rangement sur le bail</button>
      <button type="button" onclick="edlQuit()" class="btn btn-outline">Retour au bail (brouillon gardé)</button>
    </div>
  `;

  attachDateEcho('edl-date', 'edl-date-echo');
  attachDateEcho('edl-bail', 'edl-bail-echo');

  const form = document.getElementById('edl-form');
  form.addEventListener('input', edlCollectAndSave);
  form.addEventListener('change', edlCollectAndSave);
  form.addEventListener('submit', e => e.preventDefault());
  document.querySelectorAll('.edl-pad').forEach(edlInitPad);
  document.querySelectorAll('[data-effacer]').forEach(b => b.addEventListener('click', () => {
    const qui = b.getAttribute('data-effacer');
    edl.sig[qui] = null;
    edlInitPad(document.querySelector('.edl-pad[data-sig="' + qui + '"]'));
    edlSave();
  }));
  document.getElementById('edl-finir').addEventListener('click', edlFinish);
}

/* Relit tout le formulaire. Plus simple et plus sûr qu'une mise à jour
   champ par champ : un seul chemin écrit dans `edl.content`. */
function edlCollectAndSave() {
  const c = edl.content;
  const form = document.getElementById('edl-form');
  if (!form) return;
  const type = form.querySelector('input[name="edl-type"]:checked');
  c.type = type ? type.value : '';
  form.querySelectorAll('[data-k]').forEach(el => {
    const parts = el.getAttribute('data-k').split('.');
    let o = c;
    for (let i = 0; i < parts.length - 1; i++) o = o[parts[i]];
    o[parts[parts.length - 1]] = el.value;
  });
  form.querySelectorAll('[data-cle]').forEach(el => {
    const p = EDL_MODELE.cles[Number(el.getAttribute('data-cle'))];
    c.cles[p][el.getAttribute('data-champ')] = el.value;
  });
  EDL_MODELE.fonctions.forEach(f => f.lignes.forEach((ligne, i) => {
    const r = form.querySelector('input[name="edl-' + f.id + '-' + i + '"]:checked');
    const o = form.querySelector('.edl-obs[data-f="' + f.id + '"][data-i="' + i + '"]');
    c.etats[f.id][ligne] = { etat: r ? r.value : '', obs: o ? o.value : '' };
  }));
  edlSave();
}

function edlSave() {
  edl.savedAt = new Date().toISOString();
  try {
    localStorage.setItem(edlDraftKey(edl.leaseId),
      JSON.stringify({ content: edl.content, sig: edl.sig, savedAt: edl.savedAt }));
  } catch (e) {
    /* Quota dépassé (deux signatures en PNG pèsent) : on le dit une fois. */
    if (!edl.quotaSignale) { edl.quotaSignale = true; UI.toast('Brouillon non sauvegardé dans le navigateur — termine sans recharger la page', 'error'); }
  }
}

async function edlRestart() {
  const ok = await UI.confirm('Effacer le brouillon et repartir d\'un formulaire vide ?',
    { title: 'Repartir de zéro', confirmLabel: 'Effacer le brouillon', danger: true });
  if (!ok) return;
  try { localStorage.removeItem(edlDraftKey(edl.leaseId)); } catch (e) {}
  showEtatDesLieux(edl.leaseId);
}

function edlQuit() {
  edlCollectAndSave();
  showLeaseDetail(edl.leaseId);
}

/* ─────────────── Signature au doigt ─────────────── */

function edlInitPad(canvas) {
  if (!canvas) return;
  const qui = canvas.getAttribute('data-sig');
  const ratio = window.devicePixelRatio || 1;
  const w = canvas.clientWidth || 300, h = canvas.clientHeight || 140;
  canvas.width = Math.round(w * ratio);
  canvas.height = Math.round(h * ratio);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
  ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#000';

  if (edl.sig[qui]) {
    const img = new Image();
    img.onload = () => ctx.drawImage(img, 0, 0, w, h);
    img.src = edl.sig[qui];
  }
  if (canvas.dataset.pret) return;   // les écouteurs ne se posent qu'une fois
  canvas.dataset.pret = '1';

  let trace = false;
  const pos = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  canvas.addEventListener('pointerdown', (e) => {
    trace = true; canvas.setPointerCapture(e.pointerId);
    const c2 = canvas.getContext('2d'); const [x, y] = pos(e);
    c2.beginPath(); c2.moveTo(x, y);
    e.preventDefault();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!trace) return;
    const c2 = canvas.getContext('2d'); const [x, y] = pos(e);
    c2.lineTo(x, y); c2.stroke();
    e.preventDefault();
  });
  const fin = () => {
    if (!trace) return;
    trace = false;
    edl.sig[qui] = canvas.toDataURL('image/png');
    edlSave();
  };
  canvas.addEventListener('pointerup', fin);
  canvas.addEventListener('pointercancel', fin);
}

/* ─────────────── Terminer ─────────────── */

async function edlFinish() {
  edlCollectAndSave();
  const c = edl.content;
  const bloque = edlBlocking(c, edl.sig);
  if (bloque.length) {
    UI.toast('Il manque : ' + bloque.join(', '), 'error');
    return;
  }
  const manquent = edlMissing(c);
  if (manquent.length) {
    const ok = await UI.confirm(manquent.length + ' ligne(s) sans état (par ex. ' + manquent.slice(0, 3).join(' ; ')
      + '). Elles resteront vides sur le PDF. Terminer quand même ?',
      { title: 'Lignes non renseignées', confirmLabel: 'Terminer quand même' });
    if (!ok) return;
  }

  const bouton = document.getElementById('edl-finir');
  bouton.disabled = true;
  bouton.textContent = 'Fabrication du PDF…';

  let fichier = null;
  try {
    await edlLoadJsPdf();
    const pdf = edlBuildPdf(c, edl.sig);
    const nom = 'Etat-des-lieux-' + (c.type === 'sortie' ? 'sortie' : 'entree') + '-'
      + docSafeName(c.logement) + '-' + c.date + '.pdf';
    fichier = new File([pdf.output('blob')], nom, { type: 'application/pdf' });

    bouton.textContent = 'Rangement sur le bail…';
    await storeLeaseFile(edl.leaseId, fichier, {
      kind: c.type === 'sortie' ? 'etat_lieux_sortie' : 'etat_lieux_entree',
      docDate: c.date,
      notes: 'Saisi dans le CRM, signé par les deux parties',
      content: c
    });
    try { localStorage.removeItem(edlDraftKey(edl.leaseId)); } catch (e) {}
    edlDone(fichier, true);
  } catch (e) {
    console.error('[etat-des-lieux] terminer:', e);
    bouton.disabled = false;
    bouton.textContent = 'Terminer : PDF et rangement sur le bail';
    if (fichier) {
      /* Le PDF existe mais n'a pas pu être rangé : on ne perd pas la
         signature. Le brouillon reste, le PDF se télécharge. */
      UI.toast('PDF prêt, mais non rangé sur le bail : ' + (e.message || e), 'error');
      edlDone(fichier, false);
    } else {
      UI.handleError(e);
    }
  }
}

function edlDone(fichier, range) {
  const url = URL.createObjectURL(fichier);
  const partageable = !!(navigator.canShare && navigator.canShare({ files: [fichier] }));
  mainContent.innerHTML = `
    <h2>État des lieux ${range ? 'rangé sur le bail' : 'prêt'}</h2>
    ${range ? '<p>Le PDF signé est rangé dans les documents du bail.</p>'
      : `<div class="alert-match"><p><strong>Le PDF n'est pas rangé sur le bail.</strong> Télécharge-le maintenant ;
         le brouillon est gardé, tu pourras le terminer à nouveau ou déposer ce PDF à la main.</p></div>`}
    <div class="toolbar">
      ${partageable ? '<button type="button" id="edl-partager" class="btn btn-primary">Envoyer au locataire (WhatsApp…)</button>' : ''}
      <a class="btn btn-outline" href="${url}" download="${escAttr(fichier.name)}">Télécharger le PDF</a>
      <button type="button" onclick="showLeaseDetail(${Number(edl.leaseId)})" class="btn btn-outline">Retour au bail</button>
    </div>
  `;
  const b = document.getElementById('edl-partager');
  if (b) b.addEventListener('click', async () => {
    try {
      await navigator.share({ files: [fichier], title: "État des lieux", text: "Votre exemplaire de l'état des lieux." });
    } catch (e) {
      if (e && e.name !== 'AbortError') UI.handleError(e);
    }
  });
}

/* jsPDF n'est chargé que pour cet écran : la page Facture l'embarque déjà,
   le reste du CRM n'en a pas besoin. Même version que facture.html. */
function edlLoadJsPdf() {
  if (window.jspdf && window.jspdf.jsPDF) return Promise.resolve();
  return new Promise((ok, ko) => {
    const s = document.createElement('script');
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';
    s.onload = () => ok();
    s.onerror = () => ko(new Error('le générateur de PDF ne s\'est pas chargé (connexion ?)'));
    document.head.appendChild(s);
  });
}

/* ─────────────── Le PDF : noir et blanc, mise en page de la v3 ───────────────
   Page 1 : en-tête, parties, compteurs, clés, peinture | électricité.
   Page 2 : menuiserie | sols, plomberie, observations, signatures. */
function edlBuildPdf(c, sig) {
  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  const M = 15, PW = 210, CW = PW - 2 * M, RX = M + CW, PH = 297;
  const PT = 0.352778;
  const lh = (s) => s * PT * 1.25;
  const font = (st, sz) => { pdf.setFont('helvetica', st); pdf.setFontSize(sz); pdf.setTextColor(0, 0, 0); };
  const ligne = (x1, y1, x2, y2, w, gris) => {
    pdf.setLineWidth(w || 0.2);
    pdf.setDrawColor(gris || 0, gris || 0, gris || 0);
    pdf.line(x1, y1, x2, y2);
  };
  const cb = (x, y, coche) => {   // case de 3,2 mm, (x, y) = coin haut gauche
    pdf.setLineWidth(0.25); pdf.setDrawColor(0, 0, 0); pdf.rect(x, y, 3.2, 3.2);
    if (coche) { pdf.setLineWidth(0.45); pdf.line(x + 0.6, y + 0.6, x + 2.6, y + 2.6); pdf.line(x + 2.6, y + 0.6, x + 0.6, y + 2.6); }
  };
  const titre2 = (x, y, w, t, sous) => {
    font('bold', 9.6); pdf.text(t.toUpperCase(), x, y);
    if (sous) { const tw = pdf.getTextWidth(t.toUpperCase()); font('normal', 7.8); pdf.text(' — ' + sous, x + tw, y); }
    ligne(x, y + 1.3, x + w, y + 1.3, 0.45);
    return y + 5.5;
  };

  /* Tableau d'une fonction : libellé | N B U M | observations. */
  const grille = (x, y, w, f, full) => {
    /* Pas de titre orphelin en bas de page : titre, en-tête et première
       ligne partent ensemble. */
    if (y + 22 > PH - 14) { pdf.addPage(); y = 16; }
    y = titre2(x, y, w, f.titre, f.sous);
    const lw = w * (full ? 0.38 : 0.34), bw = w * (full ? 0.045 : 0.06);
    const ox = x + lw + 4 * bw;
    font('bold', 7);
    ['N', 'B', 'U', 'M'].forEach((k, i) => pdf.text(k, x + lw + i * bw + bw / 2, y, { align: 'center' }));
    pdf.text('Observations', ox + 1.5, y);
    y += 1.2;
    f.lignes.forEach(l => {
      const v = (c.etats[f.id] || {})[l] || {};
      const so = v.etat === 'SO';
      /* L'observation n'est JAMAIS coupée : sur un document signé, un mot
         perdu peut être celui qui compte. La ligne grandit, et passe à la
         page suivante s'il le faut. */
      font('normal', 7);
      const obs = so ? ['Sans objet'] : pdf.splitTextToSize(String(v.obs || ''), w - (ox - x) - 3);
      const RH = Math.max(7.4, obs.length * lh(7) + 3);
      if (y + RH > PH - 14) { pdf.addPage(); y = 16; }
      font('normal', 8.2);
      if (so) pdf.setTextColor(120, 120, 120);
      const lab = pdf.splitTextToSize(l, lw - 2);
      const ly = y + RH / 2 - (lab.length - 1) * lh(8.2) / 2 + 1;
      lab.slice(0, 2).forEach((t, i) => pdf.text(t, x + 1, ly + i * lh(8.2)));
      if (so) { ligne(x + 1, y + RH / 2, x + lw - 2, y + RH / 2, 0.2, 120); }
      ['N', 'B', 'U', 'M'].forEach((k, i) => cb(x + lw + i * bw + bw / 2 - 1.6, y + RH / 2 - 1.6, v.etat === k));
      font(so ? 'italic' : 'normal', 7);
      obs.forEach((t, i) => pdf.text(t, ox + 1.5, y + RH / 2 - (obs.length - 1) * lh(7) / 2 + 1 + i * lh(7)));
      ligne(ox, y + 0.6, ox, y + RH - 0.6, 0.15, 190);
      ligne(x, y + RH, x + w, y + RH, 0.15, 150);
      y += RH;
    });
    return y;
  };

  /* Hauteur qu'occupera une grille, sans rien dessiner : mêmes calculs. */
  const hauteur = (w, f, full) => {
    const lw = w * (full ? 0.38 : 0.34), bw = w * (full ? 0.045 : 0.06);
    const obsW = w - lw - 4 * bw - 3;
    font('normal', 7);
    return 6.7 + f.lignes.reduce((s, l) => {
      const v = (c.etats[f.id] || {})[l] || {};
      const n = v.etat === 'SO' ? 1 : pdf.splitTextToSize(String(v.obs || ''), obsW).length;
      return s + Math.max(7.4, n * lh(7) + 3);
    }, 0);
  };

  /* Deux grilles côte à côte — sauf si l'une ne tient plus sur la page :
     elles passent alors l'une sous l'autre, en pleine largeur, plutôt que de
     se chevaucher sur deux pages. */
  const paire = (y0, fa, fb) => {
    if (y0 + Math.max(hauteur(half, fa), hauteur(half, fb)) <= PH - 14) {
      return Math.max(grille(M, y0, half, fa), grille(M + half + 6, y0, half, fb));
    }
    const ya = grille(M, y0, CW, fa, true) + 6;
    return grille(M, ya, CW, fb, true);
  };

  let y = 16;

  /* ── En-tête ── */
  font('bold', 16); pdf.text('ÉTAT DES LIEUX', PW / 2, y, { align: 'center', charSpace: 0.5 });
  y += 5.5;
  font('normal', 9.4);
  pdf.splitTextToSize(c.adresse || '', CW).forEach(t => { pdf.text(t, PW / 2, y, { align: 'center' }); y += lh(9.4); });
  y += 1;
  ligne(M, y, RX, y, 0.7);
  y += 6;

  /* ── Type, dates, logement ── */
  const boite = (x, yy, w, h) => { pdf.setLineWidth(0.25); pdf.setDrawColor(0, 0, 0); pdf.rect(x, yy, w, h); };
  boite(M, y, CW, 15);
  let by = y + 5.5;
  cb(M + 3, by - 2.8, c.type === 'entree'); font('bold', 9.4); pdf.text('Entrée', M + 7.5, by);
  cb(M + 24, by - 2.8, c.type === 'sortie'); pdf.text('Sortie', M + 28.5, by);
  font('normal', 9.4);
  pdf.text('Date : ' + edlDateFR(c.date), M + 50, by);
  pdf.text('Bail signé le : ' + (edlDateFR(c.bail_signe_le) || '—'), M + 100, by);
  by += 6;
  font('bold', 9.4); pdf.text('Logement :', M + 3, by);
  font('normal', 9.4); pdf.text(c.logement || '—', M + 23, by);
  y += 15 + 5;

  /* ── Parties ── */
  const half = (CW - 6) / 2;
  /* Les noms s'affichent EN ENTIER, sur plusieurs lignes au besoin (« Ets X,
     pour le compte de M. Y ») : les deux cadres prennent la hauteur du plus
     rempli. */
  const coupe = (k, v) => {
    font('normal', 9); const kw = pdf.getTextWidth(k + ' : ');
    font('bold', 9); return { k, kw, l: pdf.splitTextToSize(v || '—', half - 6 - kw) };
  };
  const pb = [coupe('Nom et prénom', c.bailleur.nom), coupe('Téléphone', c.bailleur.tel)];
  const pp = [coupe('Nom et prénom', c.preneur.nom), coupe('Téléphone', c.preneur.tel), coupe('CNI n°', c.preneur.cni)];
  const haut = (ls) => 10 + ls.reduce((s, x) => s + x.l.length * 4.6, 0) + 2;
  const ph = Math.max(22, haut(pb), haut(pp));
  boite(M, y, half, ph); boite(M + half + 6, y, half, ph);
  const partie = (x, titre, lignes) => {
    let yy = y + 5;
    font('bold', 8.4); pdf.text(titre, x + 3, yy); yy += 5;
    lignes.forEach(({ k, kw, l }) => {
      font('normal', 9); pdf.text(k + ' : ', x + 3, yy);
      font('bold', 9); l.forEach((t, i) => pdf.text(t, x + 3 + kw, yy + i * 4.6));
      yy += l.length * 4.6;
    });
  };
  partie(M, 'LE BAILLEUR OU MANDATAIRE', pb);
  partie(M + half + 6, 'LE PRENEUR (LOCATAIRE)', pp);
  y += ph + 5;

  /* ── Compteurs ── */
  boite(M, y, CW, 15);
  font('bold', 8.4); pdf.text('COMPTEURS', M + 3, y + 5);
  font('normal', 9);
  pdf.text('Électricité prépayée — compteur n° ' + (c.compteur.numero || '—')
    + '      solde : ' + (c.compteur.solde ? c.compteur.solde + ' kWh' : '—'), M + 3, y + 9.6);
  pdf.text('Eau : ' + c.eau, M + 3, y + 13.4);
  y += 15 + 7;

  /* ── Clés ── */
  y = titre2(M, y, CW, 'Clés remises', 'une ligne par porte fermant à clé (toilettes exclues)');
  const moitie = Math.ceil(EDL_MODELE.cles.length / 2);
  const kh = 6.6;
  font('bold', 7);
  [M, M + half + 6].forEach(x => { pdf.text('Porte', x + 1, y); pdf.text('Nb', x + half * 0.42, y); pdf.text('Observations', x + half * 0.52, y); });
  y += 1.2;
  for (let i = 0; i < moitie; i++) {
    [[M, EDL_MODELE.cles[i]], [M + half + 6, EDL_MODELE.cles[i + moitie]]].forEach(([x, p]) => {
      if (!p) return;
      const v = c.cles[p] || {};
      font('normal', 8.2); pdf.text(p, x + 1, y + kh / 2 + 1);
      font('bold', 8.6); pdf.text(String(v.nb || ''), x + half * 0.42, y + kh / 2 + 1);
      font('normal', 7); pdf.splitTextToSize(String(v.obs || ''), half * 0.48 - 2).slice(0, 2)
        .forEach((t, j, a) => pdf.text(t, x + half * 0.52, y + kh / 2 + 1 - (a.length - 1) * 1.3 + j * 2.6));
      ligne(x, y + kh, x + half, y + kh, 0.15, 150);
    });
    y += kh;
  }
  y += 5;

  /* ── Légende ── */
  font('normal', 7.8);
  const leg = pdf.splitTextToSize('État coché pour chaque ligne : N = neuf · B = bon état · U = usagé · M = mauvais état. '
    + 'Une ligne barrée « sans objet » : la pièce n\'existe pas dans ce logement.', CW - 6);
  boite(M, y, CW, leg.length * lh(7.8) + 3.5);
  pdf.setLineWidth(0.9); pdf.line(M, y, M, y + leg.length * lh(7.8) + 3.5);
  leg.forEach((t, i) => pdf.text(t, M + 3, y + 3.8 + i * lh(7.8)));
  y += leg.length * lh(7.8) + 3.5 + 6;

  const F = {};
  EDL_MODELE.fonctions.forEach(f => { F[f.id] = f; });
  y = paire(y, F.peinture, F.electricite);

  /* ── Page 2 ── */
  pdf.addPage();
  y = 16;
  y = paire(y, F.menuiserie, F.sols) + 6;
  y = grille(M, y, CW, F.plomberie, true) + 6;

  y = titre2(M, y, CW, 'Observations générales et réserves');
  font('normal', 8.6);
  const obs = pdf.splitTextToSize(String(c.observations || ''), CW - 6);
  const oh = Math.max(22, obs.length * lh(8.6) + 5);
  if (y + oh > PH - 14) { pdf.addPage(); y = 20; }
  boite(M, y - 2, CW, oh);
  font('normal', 8.6);
  obs.forEach((t, i) => pdf.text(t, M + 3, y + 2.5 + i * lh(8.6)));
  y += oh + 3;

  font('normal', 8.4);
  const mention = pdf.splitTextToSize('Photographies : ' + (Number(c.photos) > 0 ? c.photos : 'aucune')
    + '. Établi contradictoirement en deux exemplaires : l\'un remis au preneur, l\'autre conservé par le bailleur ou son mandataire. '
    + 'Les parties reconnaissent qu\'il reflète l\'état du logement à la date indiquée.', CW - 6);
  boite(M, y, CW, mention.length * lh(8.4) + 4);
  mention.forEach((t, i) => pdf.text(t, M + 3, y + 4 + i * lh(8.4)));
  y += mention.length * lh(8.4) + 4 + 6;

  font('bold', 9); pdf.text('Fait à Douala, le ' + edlDateFR(c.date), M, y);
  y += 4;

  /* ── Signatures ── */
  /* Des cadres trop bas sur la page seraient écrasés : ils passent à la
     suivante, avec la ligne « Fait à Douala ». */
  if (PH - 14 - y < 34) {
    pdf.addPage(); y = 20;
    font('bold', 9); pdf.text('Fait à Douala, le ' + edlDateFR(c.date), M, y); y += 4;
  }
  const sh = Math.min(40, PH - 14 - y);
  [['bailleur', 'Le bailleur ou mandataire', c.bailleur.nom], ['preneur', 'Le preneur', c.preneur.nom]].forEach(([k, t, nom], i) => {
    const x = M + i * (half + 6);
    boite(x, y, half, sh);
    font('bold', 8.6); pdf.text(t, x + 3, y + 4.5);
    /* Le nom en entier, comme dans le cadre des parties. */
    font('normal', 8.6);
    const nl = pdf.splitTextToSize(nom || '', half - 6);
    nl.forEach((t, j) => pdf.text(t, x + 3, y + 8.6 + j * 3.8));
    const dy = Math.max(0, nl.length - 1) * 3.8;
    font('italic', 7.6); pdf.text('Lu et approuvé', x + 3, y + 12.4 + dy);
    if (sig && sig[k]) {
      try {
        const p = pdf.getImageProperties(sig[k]);
        const mw = half - 6, mh = Math.max(8, sh - 15 - dy);
        const r = Math.min(mw / p.width, mh / p.height);
        pdf.addImage(sig[k], 'PNG', x + 3, y + 13.5 + dy, p.width * r, p.height * r);
      } catch (e) { console.error('[etat-des-lieux] signature:', e); }
    }
  });

  return pdf;
}
