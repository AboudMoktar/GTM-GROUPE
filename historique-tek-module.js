// ============================================================
// TEK-TREND — HISTORIQUE (commandes et factures déjà traitées)
// ============================================================
// Pour garder l'historique de l'année sans refaire tout le suivi :
//  - Commandes : une ligne par commande (PK202601-1, PK202602-1…) avec les quantités totales
//    de sous-vêtements, de brassières et d'exosquelettes ; regroupées par mois, avec les totaux.
//  - Factures : saisie rapide « numéro, date, montant » (une ligne par facture, payée ou non).
//    Elles s'ajoutent aux factures TEK-TREND (émises, origine « historique ») et apparaissent
//    dans la liste des factures ; les numéros manquants de l'année sont signalés.
// Accès : Facturation › Historique et Suivi des Commandes › Historique (même écran).
// Modification : administrateurs ; lecture : comptes autorisés à la facturation.
//  - Détail des commandes (13/12/2026) : saisie comme la fiche de commande (modèle, libellé, taille, client) ou import
//    du fichier Excel de la commande ; récapitulatif de l'année (une colonne par commande, totaux par taille,
//    libellé et modèle) téléchargeable en Excel.
// Données : tek/fact_historique {commandes:{id:{num, sv, br, exo, lignes:[[client, libellé, taille, qté, modèle]]}}} et les factures existantes.
(function(){
const HK = () => factCle('tek', 'fact_historique');
const hN = (x) => (Number(x) || 0).toLocaleString('fr-FR');
const hE = (x) => (Number(x) || 0).toLocaleString('fr-FR', {minimumFractionDigits:2, maximumFractionDigits:2});
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
let hAnnee = String(new Date().getFullYear());
let hLignesFact = 3;     // lignes vides proposées dans la saisie rapide des factures

function hPeutModifier(){ return !!currentUser && currentUser.role === 'admin'; }
function hDonnees(){ const d = getJSON(HK(), {}) || {}; if(!d.commandes) d.commandes = {}; return d; }
function hEnregistrer(d){ setJSON(HK(), d); }
function hId(){ return 'h' + Date.now().toString(36) + Math.floor(Math.random() * 1e5).toString(36); }
// PK202601-1 → {annee:'2026', mois:1, rang:1}
function hLireNum(n){
  const m = String(n || '').toUpperCase().replace(/\s+/g, '').match(/^PK(\d{4})(\d{2})-(\d{1,3})$/);
  if(!m || +m[2] < 1 || +m[2] > 12) return null;
  return {num:'PK' + m[1] + m[2] + '-' + (+m[3]), annee:m[1], mois:+m[2], rang:+m[3]};
}
// Commande saisie avec son détail (13/12/2026) : lignes [client, libellé, taille, quantité, modèle], par import Excel
// ou par la grille de saisie ; les totaux sous-vêtements / brassières / exosquelettes se calculent alors des lignes.
function hCommandesSaisies(annee){
  return Object.entries(hDonnees().commandes).map(([id, c]) => {
    const o = Object.assign({id}, c, hLireNum(c.num) || {});
    const L = Array.isArray(c.lignes) ? c.lignes.filter(Boolean) : [];
    if(L.length){
      o.detail = true; o.sv = 0; o.br = 0; o.exo = 0;
      o.lignes = L.map(a => ({client:a[0] || 'NEOLYS', lib:a[1], size:a[2], q:Number(a[3]) || 0, model:hModele(a[1], a[4])})).filter(l => l.q > 0);
      o.lignes.forEach(l => { o[hCategorie(l.model, l.lib)] += l.q; });
    }
    return o;
  }).filter(c => c.annee === annee).sort((a, b) => a.mois - b.mois || a.rang - b.rang);
}
// Commandes reprises du suivi des commandes (23/11/2026) : à partir de novembre 2026, les quantités viennent
// directement des lignes du suivi (modèle, libellé, taille), 2e choix retiré. Une commande saisie à la main
// avec le même numéro reste prioritaire. Avant novembre 2026 : saisie à la main (ci-dessous).
const H_SUIVI_DEPUIS = '202611';
const H_TAILLES = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL', '4XL', '5XL', 'TU'];
// catalogue : libellés, tailles et modèles de la nomenclature du suivi et des commandes déjà passées
function hCatalogue(){
  const cat = {libs:{}, modele:{}};
  let L = {docs:{}, lignes:{}}; try { if(typeof suiviLignes === 'function') L = suiviLignes(); } catch(e) {}
  const add = (model, lib, size) => { lib = hTxt(lib); if(!lib) return; const z = hTaille(size);
    (cat.libs[lib] = cat.libs[lib] || {})[z || '?'] = 1; if(model && !cat.modele[lib]) cat.modele[lib] = hTxt(model); };
  ((L.docs && L.docs.cfg && L.docs.cfg.nomen) || []).forEach(n => add(n[0], n[1], n[2]));
  Object.values(L.lignes || {}).forEach(l => add(l.model, l.lib, l.size));
  Object.keys(cat.libs).forEach(l => delete cat.libs[l]['?']);
  return cat;
}
let hCat = null, hCatT = 0;
function hCatalogueCache(){ if(!hCat || Date.now() - hCatT > 2000){ hCat = hCatalogue(); hCatT = Date.now(); } return hCat; }
function hModele(lib, defaut){ return hCatalogueCache().modele[lib] || hTxt(defaut) || hTxt(lib); }
function hTxt(s){ return String(s == null ? '' : s).replace(/\u00a0|\t/g, ' ').replace(/\s+/g, ' ').trim(); }
function hMaj(s){ return hTxt(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase(); }
function hTaille(s){ s = hTxt(s).toUpperCase(); if(s === '3XL') return 'XXXL'; if(s === '2XL') return 'XXL'; const h = /^H\s*(\d)\s*[.\- ]?\s*P\s*(\d)$/.exec(s); return h ? 'H' + h[1] + '.P' + h[2] : s; }
function hOrdreTaille(a, b){ const i = H_TAILLES.indexOf(a), j = H_TAILLES.indexOf(b); return (i < 0 ? 99 : i) - (j < 0 ? 99 : j) || (a < b ? -1 : a > b ? 1 : 0); }
function hCmpLib(a, b){ return typeof compareLibelles === 'function' ? compareLibelles(a, b) : (a < b ? -1 : a > b ? 1 : 0); }
function hRangLib(lib){ return typeof rangLibelle === 'function' ? rangLibelle(lib) : 0; }
function hCategorie(model, lib){ const t = String(model || '') + ' ' + String(lib || ''); return /EXOSQUELETTE/i.test(t) ? 'exo' : /BRASSI/i.test(t) ? 'br' : 'sv'; }
function hCommandesSuivi(annee){
  if(typeof suiviLignes !== 'function') return [];
  let L; try { L = suiviLignes(); } catch(e) { return []; }
  const ch2 = {};
  Object.keys(L.docs).forEach(id => { if(id.indexOf('moves-') === 0) (L.docs[id].moves || []).forEach(m => { if(m[9]) ch2[m[2]] = (ch2[m[2]] || 0) + (m[6] || 0); }); });
  const parLot = {};
  Object.entries(L.lignes).forEach(([id, l]) => {
    const x = hLireNum(l.lot); if(!x || x.annee !== annee || x.annee + String(x.mois).padStart(2, '0') < H_SUIVI_DEPUIS) return;
    const q = Math.max(0, (Number(l.qty) || 0) - (ch2[id] || 0)); if(!q) return;
    const c = parLot[x.num] || (parLot[x.num] = Object.assign({id:'suivi-' + x.num, auto:true, sv:0, br:0, exo:0, ch2:0, lignes:[]}, x));
    c[hCategorie(l.model, l.lib)] += q; c.ch2 += ch2[id] || 0;
    c.lignes.push({model:hModele(l.lib, l.model), lib:l.lib, client:l.client || '', size:String(l.size || '').toUpperCase(), q});
  });
  return Object.values(parLot);
}
function hCommandes(annee){
  const saisies = hCommandesSaisies(annee), nums = new Set(saisies.map(c => c.num));
  return saisies.concat(hCommandesSuivi(annee).filter(c => !nums.has(c.num))).sort((a, b) => a.mois - b.mois || a.rang - b.rang);
}
// couleur de la case LIBELLÉ, comme dans la commande Excel (noir, gris, sable, rose…)
function hCouleurLib(lib){
  const t = String(lib || '').toLowerCase();
  if(/noir/.test(t)) return ['#595959', '#fff']; if(/sable|beige/.test(t)) return ['#DEDC86', '#000']; if(/rose/.test(t)) return ['#FFC0CB', '#000'];
  if(/gris/.test(t)) return ['#D9D9D9', '#000']; if(/blanc/.test(t)) return ['#FFFFFF', '#000']; if(/bleu|marine/.test(t)) return ['#BDD7EE', '#000'];
  return ['#FFFFFF', '#000'];
}
// détail d'une commande du suivi, au format de la commande Excel : Model et LIBELLE fusionnés, une ligne par taille,
// une colonne par client, total par taille et total par libellé (fusionné), total général en bas.
function hDetailCommande(c){
  const ordreT = (a, b) => { const i = H_TAILLES.indexOf(a), j = H_TAILLES.indexOf(b); return (i < 0 ? 99 : i) - (j < 0 ? 99 : j) || (a < b ? -1 : 1); };
  const clients = [...new Set(c.lignes.map(l => l.client || '—'))].sort();
  const parModele = {};
  c.lignes.forEach(l => { const m = parModele[l.model] || (parModele[l.model] = {}); const r = m[l.lib] || (m[l.lib] = {}); const z = r[l.size] || (r[l.size] = {}); const cl = l.client || '—'; z[cl] = (z[cl] || 0) + l.q; });
  const totCl = {}; let totG = 0;
  /* ordre demandé (ordre-modeles.js) : PHARMA-HOMME, PHARMA-FEMME COL V, … EXOSQUELETTE, BRASSIÈRE */
  const rg = lib => typeof rangLibelle === 'function' ? rangLibelle(lib) : 0, cmp = (a, b) => typeof compareLibelles === 'function' ? compareLibelles(a, b) : (a < b ? -1 : 1);
  const rgMod = mod => Math.min(...Object.keys(parModele[mod]).map(rg));
  const corps = Object.keys(parModele).sort((a, b) => (rgMod(a) - rgMod(b)) || (a < b ? -1 : 1)).map(mod => {
    const libs = Object.keys(parModele[mod]).sort(cmp);
    const nbLignes = libs.reduce((n, lib) => n + Object.keys(parModele[mod][lib]).length, 0);
    let premiereDuModele = true;
    return libs.map(lib => {
      const r = parModele[mod][lib], tailles = Object.keys(r).sort(ordreT), [bg, fg] = hCouleurLib(lib);
      const totLib = tailles.reduce((s, z) => s + clients.reduce((t, cl) => t + (r[z][cl] || 0), 0), 0); totG += totLib;
      return tailles.map((z, k) => {
        const tz = clients.reduce((t, cl) => t + (r[z][cl] || 0), 0); clients.forEach(cl => { totCl[cl] = (totCl[cl] || 0) + (r[z][cl] || 0); });
        const tdMod = premiereDuModele ? `<td class="hk-mod" rowspan="${nbLignes}">${esc(mod)}</td>` : ''; premiereDuModele = false;
        return `<tr${k === 0 ? ' class="hk-deb"' : ''}>${tdMod}${k === 0 ? `<td class="hk-lib" rowspan="${tailles.length}" style="background:${bg};color:${fg};">${esc(lib)}</td>` : ''}<td class="hk-z">${esc(z)}</td>${clients.map(cl => `<td class="hk-n">${r[z][cl] ? hN(r[z][cl]) : ''}</td>`).join('')}<td class="hk-n hk-t">${hN(tz)}</td>${k === 0 ? `<td class="hk-n hk-tl" rowspan="${tailles.length}">${hN(totLib)}</td>` : ''}</tr>`;
      }).join('');
    }).join('');
  }).join('');
  const mois = MOIS[c.mois - 1].charAt(0).toUpperCase() + MOIS[c.mois - 1].slice(1);
  const ed = !c.auto && hPeutModifier() ? ` <button class="btn btn-ghost hk-modif" onclick="event.preventDefault();histEditer('${esc(c.num)}')">✏️ Modifier</button>` : '';
  return `<details class="card hk-det"${c.auto ? ' open' : ''} data-num="${esc(c.num)}"><summary><b>${esc(c.num)}</b> · ${mois} ${c.annee} · ${hN(totG)} pièces <span class="hk-auto">${c.auto ? 'depuis le suivi' : 'saisie'}</span>${ed}${c.ch2 ? ` <span class="hk-ch2">${hN(c.ch2)} en 2e choix retirées</span>` : ''}</summary>
    <div class="hk-scroll"><table class="hk-tab hk-mat"><thead><tr><th>Model</th><th>LIBELLE</th><th>Taille</th>${clients.map(cl => `<th>${esc(cl)}</th>`).join('')}<th>Total</th><th>Total</th></tr></thead>
    <tbody>${corps}</tbody><tfoot><tr class="hk-total"><td class="hk-modf"></td><td colspan="2">TOTAL ${esc(c.num)}</td>${clients.map(cl => `<td class="hk-n">${hN(totCl[cl] || 0)}</td>`).join('')}<td class="hk-n">${hN(totG)}</td><td class="hk-n">${hN(totG)}</td></tr></tfoot></table></div></details>`;
}
// numéro proposé : la commande suivante (mois suivant, -1) après la dernière saisie
function hNumSuivant(annee){
  const l = hCommandesSaisies(annee);
  if(!l.length) return 'PK' + annee + '01-1';
  const d = l[l.length - 1], m = Math.min(12, d.mois + 1);
  return 'PK' + annee + String(m).padStart(2, '0') + '-1';
}
function hFactures(annee){
  const yy = String(annee).slice(2), l = factToutes('tek');
  return Object.entries(l).filter(([, f]) => f.type !== 'avoir' && f.statut === 'emise' && f.numero && f.numero.indexOf('FA' + yy + '/') === 0)
    .map(([id, f]) => ({id, f, rang:parseInt(f.numero.split('/')[1], 10) || 0, t:factTotaux(f, l)})).sort((a, b) => a.rang - b.rang);
}
function hManquants(annee){
  const l = hFactures(annee); if(!l.length) return [];
  const pris = new Set(l.map(x => x.rang)), max = l[l.length - 1].rang, out = [];
  for(let i = 1; i <= max; i++) if(!pris.has(i)) out.push(i);
  return out;
}
function hEcheance(d){ const P = factParams('tek'), j = Number(P.delai) || 30, x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + j); return x.toISOString().slice(0, 10); }
// facture saisie dans l'historique (montant seul) : modifiable directement dans la liste
function hEstHisto(f){ return !!(f.origine && f.origine.type === 'saisie' && /historique/.test(f.origine.label || '') && (f.lignes || []).length <= 1); }
function hLigneListe(x, ed){
  const f = x.f, st = factStatut(f, factToutes('tek')), etat = st === 'payee' ? 'Payée' : st === 'retard' ? '<span style="color:var(--bad);">En retard</span>' : 'À encaisser';
  if(!(ed && hEstHisto(f))) return `<tr class="hk-clic" onclick="factOuvrir('${x.id}')"><td><b>${esc(f.numero)}</b></td><td>${mgtDate(f.date)}</td><td class="hk-t">${hE(x.t.ttc)} €</td><td><span class="hk-obj">${esc(f.objet || (f.origine && f.origine.label) || '')}</span></td><td>${etat}</td><td></td></tr>`;
  const paye = (f.paiements || []).length > 0 || x.t.ttc === 0;
  return `<tr class="hk-le" data-id="${x.id}" oninput="histModif(this)" onchange="histModif(this)">
    <td><input class="mgt-in hk-en" value="${esc(f.numero)}" style="font-weight:700;text-transform:uppercase;"></td>
    <td><input class="mgt-in hk-ed" type="date" value="${esc(f.date || '')}"></td>
    <td><input class="mgt-in hk-em" type="number" min="0" step="0.01" inputmode="decimal" value="${x.t.ttc ? Math.round(x.t.ttc * 100) / 100 : ''}" placeholder="0,00"></td>
    <td><input class="mgt-in hk-ec" value="${esc(f.objet || '')}" placeholder="(facultatif)"></td>
    <td style="text-align:center;"><input class="hk-ep" type="checkbox" ${paye ? 'checked' : ''} style="width:22px;height:22px;" title="${st === 'retard' ? 'En retard' : st === 'payee' ? 'Payée' : 'À encaisser'}"></td>
    <td><button class="icon-btn" title="Supprimer cette facture" onclick="histSupprFact('${x.id}')">✕</button></td></tr>`;
}
function hNumFact(annee, rang){ return 'FA' + String(annee).slice(2) + '/' + String(rang).padStart(3, '0'); }

function renderHistorique(main){
  const ed = hPeutModifier(), annees = new Set([hAnnee, String(new Date().getFullYear())]);
  Object.values(hDonnees().commandes).forEach(c => { const x = hLireNum(c.num); if(x) annees.add(x.annee); });
  const body = mgtSection(main, 'Historique ' + hAnnee,
    `<select class="mgt-in" style="width:auto;" onchange="histAnnee(this.value)">${[...annees].sort().reverse().map(a => `<option ${a === hAnnee ? 'selected' : ''}>${a}</option>`).join('')}</select>`);
  const cmds = hCommandes(hAnnee), tot = cmds.reduce((s, c) => { s.sv += +c.sv || 0; s.br += +c.br || 0; s.exo += +c.exo || 0; return s; }, {sv:0, br:0, exo:0});
  const facts = hFactures(hAnnee), totF = facts.reduce((s, x) => s + x.t.ttc, 0), totRest = facts.reduce((s, x) => s + x.t.reste, 0), totEnc = Math.max(0, totF - totRest), manq = hManquants(hAnnee);
  const kpi = (v, l) => `<div class="card hk-kpi"><b>${v}</b><span>${l}</span></div>`;
  // regroupement par mois
  const parMois = {}; cmds.forEach(c => { (parMois[c.mois] = parMois[c.mois] || []).push(c); });
  const ligneCmd = (c) => c.detail && !c.auto ? `<tr data-id="${c.id}" title="Quantités calculées du détail de la commande">
      <td><b>${esc(c.num)}</b> <span class="hk-auto">détail</span></td>
      ${['sv', 'br', 'exo'].map(k => `<td>${hN(c[k])}</td>`).join('')}
      <td class="hk-t">${hN((+c.sv || 0) + (+c.br || 0) + (+c.exo || 0))}</td>
      <td style="white-space:nowrap;">${ed ? `<button class="icon-btn" title="Modifier le détail" onclick="histEditer('${esc(c.num)}')">✏️</button><button class="icon-btn" title="Supprimer" onclick="histSupprCmd('${c.id}')">✕</button>` : ''}</td></tr>` : c.auto ? `<tr data-id="${c.id}" class="hk-ligne-auto" title="Quantités reprises du suivi des commandes (2e choix retiré)">
      <td><b>${esc(c.num)}</b> <span class="hk-auto">suivi</span></td>
      ${['sv', 'br', 'exo'].map(k => `<td>${hN(c[k])}</td>`).join('')}
      <td class="hk-t">${hN((+c.sv || 0) + (+c.br || 0) + (+c.exo || 0))}</td><td></td></tr>` : `<tr data-id="${c.id}">
      <td><b>${esc(c.num)}</b></td>
      ${['sv', 'br', 'exo'].map(k => `<td>${ed ? `<input class="mgt-in hk-q" type="number" min="0" step="1" inputmode="numeric" value="${+c[k] || ''}" onchange="histMajCmd('${c.id}', '${k}', this.value)">` : hN(c[k])}</td>`).join('')}
      <td class="hk-t">${hN((+c.sv || 0) + (+c.br || 0) + (+c.exo || 0))}</td>
      <td style="white-space:nowrap;">${ed ? `<button class="icon-btn" title="Saisir le détail (modèles, tailles)" onclick="histEditer('${esc(c.num)}')">✏️</button><button class="icon-btn" title="Supprimer" onclick="histSupprCmd('${c.id}')">✕</button>` : ''}</td></tr>`;
  const tableau = Object.keys(parMois).map(Number).sort((a, b) => a - b).map(m => {
    const l = parMois[m], s = k => l.reduce((x, c) => x + (+c[k] || 0), 0);
    return `<tr class="hk-mois"><td>${MOIS[m - 1].charAt(0).toUpperCase() + MOIS[m - 1].slice(1)} ${hAnnee}</td><td>${hN(s('sv'))}</td><td>${hN(s('br'))}</td><td>${hN(s('exo'))}</td><td class="hk-t">${hN(s('sv') + s('br') + s('exo'))}</td><td></td></tr>` + l.map(ligneCmd).join('');
  }).join('');
  body.innerHTML = `
    <div class="hk-kpis">
      ${kpi(cmds.length, 'commandes')}${kpi(hN(tot.sv + tot.br + tot.exo), 'pièces au total')}${kpi(hN(tot.sv), 'sous-vêtements')}${kpi(hN(tot.br), 'brassières')}${kpi(hN(tot.exo), 'exosquelettes')}${kpi(hE(totF) + ' €', facts.length + ' facture(s)')}
    </div>
    <div class="card">
      <h3 style="margin:0 0 4px;font-size:15px;">Commandes ${hAnnee}</h3>
      <p style="margin:0 0 8px;font-size:12.5px;color:var(--ink-soft);">Quantités totales par commande, regroupées par mois. À partir de novembre 2026, les commandes viennent du suivi des commandes (« suivi ») ; avant, elles se saisissent ici.</p>
      <div class="hk-scroll"><table class="hk-tab">
        <thead><tr><th>N° commande</th><th>Sous-vêtements</th><th>Brassières</th><th>Exosquelettes</th><th>Total</th><th></th></tr></thead>
        <tbody>${tableau || `<tr><td colspan="6" class="hk-vide">Aucune commande saisie pour ${hAnnee}</td></tr>`}
          ${cmds.length ? `<tr class="hk-total"><td>Total ${hAnnee}</td><td>${hN(tot.sv)}</td><td>${hN(tot.br)}</td><td>${hN(tot.exo)}</td><td class="hk-t">${hN(tot.sv + tot.br + tot.exo)}</td><td></td></tr>` : ''}</tbody>
        ${ed ? `<tfoot><tr class="hk-ajout">
          <td><input id="hk-num" class="mgt-in" value="${hNumSuivant(hAnnee)}" placeholder="PK202601-1" style="font-weight:700;text-transform:uppercase;"></td>
          <td><input id="hk-sv" class="mgt-in hk-q" type="number" min="0" step="1" inputmode="numeric" placeholder="0"></td>
          <td><input id="hk-br" class="mgt-in hk-q" type="number" min="0" step="1" inputmode="numeric" placeholder="0"></td>
          <td><input id="hk-exo" class="mgt-in hk-q" type="number" min="0" step="1" inputmode="numeric" placeholder="0" onkeydown="if(event.key==='Enter') histAjouterCmd()"></td>
          <td colspan="2"><button class="btn btn-primary" style="width:100%;" onclick="histAjouterCmd()">Ajouter</button></td></tr></tfoot>` : ''}
      </table></div>
      ${ed ? `<div class="hk-actions">
        <button class="btn btn-primary" onclick="histEditer()">✏️ Saisir le détail (modèles, tailles)</button>
        <label class="btn btn-ghost hk-fichier">📥 Importer des commandes Excel<input type="file" accept=".xlsx,.xls,.xlsm" multiple onchange="histImporter(this)"></label>
        <span class="hk-aide">Saisie comme la fiche de commande, ou import du fichier Excel de la commande (plusieurs fichiers à la fois). Le numéro est lu dans le fichier (case LOT), sinon celui de la case « N° commande ».</span></div>` : ''}
    </div>
    ${hEd ? hEditeurHtml() : ''}
    ${hRecapHtml(cmds)}
    ${cmds.filter(c => c.lignes && c.lignes.length).map(hDetailCommande).join('')}
    <div class="card">
      <h3 style="margin:0 0 4px;font-size:15px;">Factures ${hAnnee}</h3>
      ${facts.length ? `<div class="hk-tots"><div><span>Total facturé</span><b>${hE(totF)} €</b></div><div><span>Encaissé</span><b style="color:#15803d;">${hE(totEnc)} €</b></div><div><span>Reste à encaisser</span><b style="color:${totRest > 0.004 ? '#b42318' : 'inherit'};">${hE(totRest)} €</b></div></div>` : ''}
      ${ed ? `<p style="margin:0 0 8px;font-size:12.5px;color:var(--ink-soft);">Saisie rapide des factures déjà faites : numéro, date et montant. Elles s'ajoutent à la liste des factures.</p>
      <p style="margin:0 0 8px;font-size:12.5px;color:var(--ink-soft);">Facture sans montant (annulée, à zéro) : laissez le montant vide, elle est enregistrée à 0 €.</p>
      <div class="hk-scroll"><table class="hk-tab hk-fs">
        <thead><tr><th>N° facture</th><th>Date</th><th>Montant €</th><th>Commande</th><th>Payée</th></tr></thead>
        <tbody id="hk-fact">${hLignesSaisie()}</tbody></table></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;">
        <button class="btn btn-ghost" onclick="histPlusFact()">+ Ligne</button>
        <button class="btn btn-primary" style="flex:1;min-width:200px;" onclick="histEnregistrerFact()">Enregistrer les factures</button></div>` : ''}
      ${manq.length ? `<div class="hk-manq">Numéros manquants : ${manq.slice(0, 40).map(r => hNumFact(hAnnee, r)).join(', ')}${manq.length > 40 ? '…' : ''}</div>` : ''}
      <div class="hk-scroll" style="margin-top:10px;"><table class="hk-tab hk-liste">
        <thead><tr><th>N° facture</th><th>Date</th><th>Montant €</th><th>Commande</th><th>${ed ? 'Payée' : 'État'}</th><th></th></tr></thead>
        <tbody id="hk-liste">${facts.length ? facts.map(x => hLigneListe(x, ed)).join('')
          : `<tr><td colspan="6" class="hk-vide">Aucune facture ${hAnnee}</td></tr>`}
          ${facts.length ? `<tr class="hk-total"><td>Total ${hAnnee}</td><td></td><td class="hk-t">${hE(totF)} €</td><td colspan="3"></td></tr>
            <tr class="hk-total hk-enc"><td>Total encaissé</td><td></td><td class="hk-t">${hE(totEnc)} €</td><td colspan="3"></td></tr>
            <tr class="hk-total hk-rest"><td>Reste à encaisser</td><td></td><td class="hk-t">${hE(totRest)} €</td><td colspan="3"></td></tr>` : ''}</tbody></table></div>
      ${ed && facts.some(x => hEstHisto(x.f)) ? `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;align-items:center;">
        <button class="btn btn-primary" id="hk-maj" style="flex:1;min-width:220px;" onclick="histEnregistrerModifs()" disabled>Enregistrer les modifications</button>
        <span style="font-size:12.5px;color:var(--ink-soft);">Les factures saisies à la main se modifient directement ici ; les autres s'ouvrent en touchant leur ligne.</span></div>` : ''}
    </div>`;
}
// lignes vides de la saisie rapide : numéros manquants d'abord, puis la suite
function hLignesSaisie(){
  const libres = hManquants(hAnnee), facts = hFactures(hAnnee); let suite = facts.length ? facts[facts.length - 1].rang : 0;
  const nums = []; for(let i = 0; i < hLignesFact; i++) nums.push(libres.length ? libres.shift() : ++suite);
  return nums.map(r => hLigneFact(hNumFact(hAnnee, r))).join('');
}
function hLigneFact(num){
  return `<tr class="hk-lf"><td><input class="mgt-in hk-fn" value="${num}" style="font-weight:700;text-transform:uppercase;"></td>
    <td><input class="mgt-in hk-fd" type="date" min="${hAnnee}-01-01" max="${hAnnee}-12-31"></td>
    <td><input class="mgt-in hk-fm" type="number" min="0" step="0.01" inputmode="decimal" placeholder="0,00"></td>
    <td><input class="mgt-in hk-fc" placeholder="(facultatif)"></td>
    <td style="text-align:center;"><input class="hk-fp" type="checkbox" checked style="width:22px;height:22px;"></td></tr>`;
}
window.histModif = (tr) => { tr.classList.add('hk-mod'); const b = document.getElementById('hk-maj'); if(b) b.disabled = false; };
// le compteur suit le plus grand numéro de l'année : la prochaine facture prend le numéro suivant
function hRecalerCompteur(annees){
  const l = factToutes('tek'), cle = factCle('tek', 'fact_compteurs'), cpt = getJSON(cle, {}) || {}, t = cpt.FA || {};
  annees.forEach(an => { const yy = String(an).slice(2); let max = 0;
    Object.values(l).forEach(f => { if(f.type !== 'avoir' && f.numero && f.numero.indexOf('FA' + yy + '/') === 0) max = Math.max(max, parseInt(f.numero.split('/')[1], 10) || 0); });
    t[an] = max; });
  cpt.FA = t; setJSON(cle, cpt);
}
window.histEnregistrerModifs = () => {
  if(!hPeutModifier()) return;
  const l = factToutes('tek'), lignes = [...document.querySelectorAll('#hk-liste .hk-le.hk-mod')], erreurs = [], annees = new Set([hAnnee]);
  if(!lignes.length){ showToast('Aucune modification'); return; }
  const autres = new Set(Object.entries(l).filter(([id]) => !lignes.some(tr => tr.dataset.id === id)).map(([, f]) => f.numero).filter(Boolean)), vus = new Set();
  const maj = [];
  lignes.forEach(tr => {
    tr.classList.remove('hk-err'); tr.removeAttribute('title');
    const num = tr.querySelector('.hk-en').value.toUpperCase().replace(/\s+/g, ''), date = tr.querySelector('.hk-ed').value, brut = tr.querySelector('.hk-em').value.trim(), m = brut ? parseFloat(brut.replace(',', '.')) : 0;
    const err = (t) => { tr.classList.add('hk-err'); tr.title = t; erreurs.push(t); };
    if(!/^FA\d{2}\/\d{1,4}$/.test(num)) return err('N° attendu au format FA26/001');
    if(autres.has(num) || vus.has(num)) return err(num + ' existe déjà');
    if(!date) return err('Date manquante pour ' + num);
    if('20' + num.slice(2, 4) !== date.slice(0, 4)) return err(num + ' : la date n\'est pas de l\'année 20' + num.slice(2, 4));
    if(!(m >= 0)) return err('Montant illisible pour ' + num);
    vus.add(num); maj.push({tr, num, date, m:Math.round(m * 100) / 100, cmd:tr.querySelector('.hk-ec').value.trim().toUpperCase(), paye:tr.querySelector('.hk-ep').checked});
  });
  maj.forEach(x => { const f = l[x.tr.dataset.id]; if(!f) return; annees.add(f.date ? f.date.slice(0, 4) : hAnnee); annees.add(x.date.slice(0, 4));
    f.numero = x.num; f.date = x.date; f.echeance = hEcheance(x.date); f.objet = x.cmd;
    f.lignes = [{designation:'Facture ' + x.num + (x.cmd ? ' — commande ' + x.cmd : ''), qte:1, pu:x.m, remise:0}];
    f.paiements = x.paye && x.m > 0 ? [{date:x.date, montant:x.m, mode:'virement', ref:''}] : []; });
  if(maj.length){ factEnregistrer('tek', l); hRecalerCompteur([...annees]); }
  const garder = erreurs.length;
  nav(activeTab);
  showToast(maj.length + ' facture(s) modifiée(s)' + (garder ? ' — ' + garder + ' non modifiée(s) : ' + erreurs[0] : ''));
};
window.histSupprFact = (id) => {
  if(!hPeutModifier()) return;
  const l = factToutes('tek'), f = l[id]; if(!f || !hEstHisto(f)) return;
  if(!confirm('Supprimer la facture ' + f.numero + ' de l\'historique ?')) return;
  const an = (f.date || hAnnee).slice(0, 4); delete l[id]; factEnregistrer('tek', l); hRecalerCompteur([an]);
  showToast('Facture ' + f.numero + ' supprimée'); nav(activeTab);
};
window.histAnnee = (a) => { hAnnee = a; hLignesFact = 3; nav(activeTab); };
window.histPlusFact = () => {
  const t = document.getElementById('hk-fact'); if(!t) return;
  const pris = [...t.querySelectorAll('.hk-fn')].map(i => parseInt((i.value.split('/')[1] || '0'), 10) || 0);
  const libres = hManquants(hAnnee).filter(r => pris.indexOf(r) < 0), facts = hFactures(hAnnee);
  const r = libres.length ? libres[0] : Math.max(facts.length ? facts[facts.length - 1].rang : 0, ...pris) + 1;
  t.insertAdjacentHTML('beforeend', hLigneFact(hNumFact(hAnnee, r)));
};
window.histAjouterCmd = () => {
  if(!hPeutModifier()) return;
  const x = hLireNum(mgtVal('hk-num'));
  if(!x){ showToast('N° de commande attendu au format PK202601-1'); return; }
  const d = hDonnees();
  if(Object.values(d.commandes).some(c => (hLireNum(c.num) || {}).num === x.num)){ showToast('La commande ' + x.num + ' est déjà saisie'); return; }
  const q = k => Math.max(0, parseInt(mgtVal('hk-' + k), 10) || 0), c = {num:x.num, sv:q('sv'), br:q('br'), exo:q('exo')};
  if(!c.sv && !c.br && !c.exo){ showToast('Saisissez au moins une quantité'); return; }
  d.commandes[hId()] = c; hEnregistrer(d);
  hAnnee = x.annee; showToast('Commande ' + x.num + ' ajoutée'); nav(activeTab);
  const n = document.getElementById('hk-sv'); if(n) n.focus();
};
window.histMajCmd = (id, k, v) => {
  if(!hPeutModifier()) return;
  const d = hDonnees(); if(!d.commandes[id]) return;
  d.commandes[id][k] = Math.max(0, parseInt(v, 10) || 0); hEnregistrer(d); nav(activeTab);
};
window.histSupprCmd = (id) => {
  if(!hPeutModifier()) return;
  const d = hDonnees(), c = d.commandes[id]; if(!c || !confirm('Supprimer la commande ' + c.num + ' de l\'historique ?')) return;
  delete d.commandes[id]; hEnregistrer(d); nav(activeTab);
};
window.histEnregistrerFact = () => {
  if(!hPeutModifier()) return;
  const l = factToutes('tek'), existants = new Set(Object.values(l).map(f => f.numero).filter(Boolean));
  const cl = factClients('tek'), cid = Object.keys(cl).find(k => (cl[k].nom || '').toUpperCase() === 'PERCKO') || Object.keys(cl)[0];
  if(!cid){ showToast('Ajoutez d\'abord le client PERCKO (Facturation › Clients)'); return; }
  const lignes = [...document.querySelectorAll('#hk-fact .hk-lf')], aCreer = [], vus = new Set(), erreurs = [];
  for(const tr of lignes){
    const num = tr.querySelector('.hk-fn').value.toUpperCase().replace(/\s+/g, ''), date = tr.querySelector('.hk-fd').value, brut = tr.querySelector('.hk-fm').value.trim(), m = parseFloat(brut.replace(',', '.'));
    tr.classList.remove('hk-err'); tr.removeAttribute('title');
    if(!date && !brut) continue;                                             // ligne laissée vide : ignorée
    const err = (t) => { tr.classList.add('hk-err'); tr.title = t; erreurs.push(t); };
    if(!/^FA\d{2}\/\d{1,4}$/.test(num)){ err('N° attendu au format FA26/001'); continue; }
    if(existants.has(num) || vus.has(num)){ err(num + ' existe déjà' + (existants.has(num) ? ' (voir la liste ci-dessous)' : ' (en double dans la saisie)')); continue; }
    if(!date){ err('Date manquante pour ' + num); continue; }
    if('20' + num.slice(2, 4) !== date.slice(0, 4)){ err(num + ' : la date n\'est pas de l\'année 20' + num.slice(2, 4)); continue; }
    if(brut && !(m >= 0)){ err('Montant illisible pour ' + num); continue; }
    vus.add(num);
    // facture sans montant (annulée, à zéro) : enregistrée à 0 pour garder la numérotation complète
    aCreer.push({tr, num, date, m:brut ? Math.round(m * 100) / 100 : 0, cmd:tr.querySelector('.hk-fc').value.trim().toUpperCase(), paye:tr.querySelector('.hk-fp').checked});
  }
  if(!aCreer.length){ showToast(erreurs.length ? erreurs[0] : 'Remplissez au moins une ligne : numéro et date'); return; }
  const c = cl[cid];
  aCreer.forEach(x => factCreer('tek', {numero:x.num, statut:'emise', date:x.date, echeance:hEcheance(x.date), clientId:cid, client:{nom:c.nom, adresse:c.adresse || '', mf:c.mf || ''},
    objet:x.cmd, lignes:[{designation:'Facture ' + x.num + (x.cmd ? ' — commande ' + x.cmd : ''), qte:1, pu:x.m, remise:0}], devise:'EUR', tva:0, timbre:0,
    paiements:x.paye && x.m > 0 ? [{date:x.date, montant:x.m, mode:'virement', ref:''}] : [], relances:[], origine:{type:'saisie', label:'historique (montant seul)'}}));
  // compteur : la prochaine facture continue après le plus grand numéro
  const cle = factCle('tek', 'fact_compteurs'), cpt = getJSON(cle, {}) || {}, t = cpt.FA || {};
  aCreer.forEach(x => { const an = '20' + x.num.slice(2, 4), r = parseInt(x.num.split('/')[1], 10); if((t[an] || 0) < r) t[an] = r; });
  cpt.FA = t; setJSON(cle, cpt);
  // les lignes en erreur restent à l'écran (avec leur saisie) pour être corrigées ; les autres sont enregistrées
  const garder = lignes.filter(tr => tr.classList.contains('hk-err')).map(tr => ({num:tr.querySelector('.hk-fn').value, date:tr.querySelector('.hk-fd').value, m:tr.querySelector('.hk-fm').value, cmd:tr.querySelector('.hk-fc').value, paye:tr.querySelector('.hk-fp').checked, t:tr.title}));
  hLignesFact = Math.max(1, 3 - garder.length); nav(activeTab);
  const zt = document.getElementById('hk-fact');
  if(zt && garder.length){
    zt.insertAdjacentHTML('afterbegin', garder.map(g => hLigneFact(g.num)).join(''));
    [...zt.querySelectorAll('.hk-lf')].slice(0, garder.length).forEach((tr, i) => { const g = garder[i]; tr.querySelector('.hk-fd').value = g.date; tr.querySelector('.hk-fm').value = g.m; tr.querySelector('.hk-fc').value = g.cmd; tr.querySelector('.hk-fp').checked = g.paye; tr.classList.add('hk-err'); tr.title = g.t; });
  }
  showToast(aCreer.length + ' facture(s) enregistrée(s)' + (garder.length ? ' — ' + garder.length + ' ligne(s) à corriger (en rouge) : ' + garder[0].t : ''));
};

// ---------- Détail des commandes : saisie comme la fiche de commande, import Excel, récapitulatif (13/12/2026) ----------
let hEd = null;   // saisie en cours : {num, clients:[…], q:{'lib|taille|client': n}}
const H_CLIENTS = [['NEOLYS', /NEOLYS/], ['ALLOGA', /ALLOGA/], ['FLÉCHÉS', /FLECH/], ['VESTIAIRES', /VESTIAIRE/]];
function hClient(t){ const u = hMaj(t); for(const [n, re] of H_CLIENTS) if(re.test(u)) return n; return ''; }
function hDansSuivi(x){ return x.annee + String(x.mois).padStart(2, '0') >= H_SUIVI_DEPUIS; }
function hCmdParNum(num){ return Object.entries(hDonnees().commandes).find(([, c]) => (hLireNum(c.num) || {}).num === num); }
// enregistre le détail d'une commande (crée la commande si besoin) ; lignes : [{client, lib, size, q, model}]
function hSauverDetail(num, lignes){
  const d = hDonnees(), ex = Object.entries(d.commandes).find(([, c]) => (hLireNum(c.num) || {}).num === num);
  const c = ex ? ex[1] : (d.commandes[hId()] = {num});
  c.num = num; c.lignes = lignes.filter(l => l.q > 0).map(l => [l.client, l.lib, l.size, l.q, l.model || '']);
  c.sv = 0; c.br = 0; c.exo = 0; lignes.forEach(l => { c[hCategorie(l.model, l.lib)] += l.q; });
  hEnregistrer(d); return !!ex;
}
// clients proposés : NEOLYS, ALLOGA, puis ceux des commandes de l'année
function hClientsAnnee(extra){
  const l = ['NEOLYS', 'ALLOGA'];
  hCommandes(hAnnee).forEach(c => (c.lignes || []).forEach(x => { if(x.client && l.indexOf(x.client) < 0) l.push(x.client); }));
  (extra || []).forEach(x => { if(x && l.indexOf(x) < 0) l.push(x); });
  return l;
}
window.histEditer = (num) => {
  if(!hPeutModifier()) return;
  const x = hLireNum(num || mgtVal('hk-num'));
  if(!x){ showToast('N° de commande attendu au format PK202601-1'); return; }
  if(hDansSuivi(x)){ showToast(x.num + ' : à partir de novembre 2026, les commandes se saisissent dans le suivi des commandes'); return; }
  const c = hCommandesSaisies(x.annee).find(k => k.num === x.num), q = {};
  ((c && c.lignes) || []).forEach(l => { const k = l.lib + '|' + l.size + '|' + l.client; q[k] = (q[k] || 0) + l.q; });
  hEd = {num:x.num, clients:hClientsAnnee(((c && c.lignes) || []).map(l => l.client)), q};
  hAnnee = x.annee; nav(activeTab);
  setTimeout(() => { const e = document.getElementById('hk-edit'); if(e && e.scrollIntoView) e.scrollIntoView({block:'start'}); }, 50);
};
function hEditeurHtml(){
  const cat = hCatalogueCache(), libs = {};
  Object.keys(cat.libs).forEach(l => { libs[l] = Object.keys(cat.libs[l]); });
  Object.keys(hEd.q).forEach(k => { const [lib, z] = k.split('|'); libs[lib] = libs[lib] || []; if(libs[lib].indexOf(z) < 0) libs[lib].push(z); });
  const parMod = {};
  Object.keys(libs).forEach(lib => { const m = hModele(lib); (parMod[m] = parMod[m] || []).push(lib); });
  const rgMod = m => Math.min(...parMod[m].map(hRangLib));
  const cl = hEd.clients, totCl = {}; let totG = 0;
  const corps = Object.keys(parMod).sort((a, b) => rgMod(a) - rgMod(b) || (a < b ? -1 : 1)).map(mod => {
    const ls = parMod[mod].sort(hCmpLib), n = ls.reduce((s, lib) => s + libs[lib].length, 0); let prem = true;
    return ls.map(lib => { const tz = libs[lib].sort(hOrdreTaille), [bg, fg] = hCouleurLib(lib);
      return tz.map((z, k) => {
        const vals = cl.map(c => hEd.q[lib + '|' + z + '|' + c] || 0), t = vals.reduce((a, b) => a + b, 0); totG += t; cl.forEach((c, i) => { totCl[c] = (totCl[c] || 0) + vals[i]; });
        const tdMod = prem ? `<td class="hk-mod" rowspan="${n}">${esc(mod)}</td>` : ''; prem = false;
        return `<tr${k === 0 ? ' class="hk-deb"' : ''}>${tdMod}${k === 0 ? `<td class="hk-lib" rowspan="${tz.length}" style="background:${bg};color:${fg};">${esc(lib)}</td>` : ''}<td class="hk-z">${esc(z)}</td>${cl.map((c, i) => `<td class="hk-c"><input class="mgt-in hk-eq" type="number" min="0" step="1" inputmode="numeric" data-k="${esc(lib + '|' + z + '|' + c)}" value="${vals[i] || ''}" oninput="histEdQ(this)"></td>`).join('')}<td class="hk-n hk-t hk-et">${t ? hN(t) : ''}</td></tr>`;
      }).join(''); }).join('');
  }).join('');
  const x = hLireNum(hEd.num), mois = MOIS[x.mois - 1];
  return `<div class="card" id="hk-edit">
    <h3 style="margin:0 0 4px;font-size:15px;">Saisie de la commande ${esc(hEd.num)} · ${mois.charAt(0).toUpperCase() + mois.slice(1)} ${x.annee}</h3>
    <p style="margin:0 0 8px;font-size:12.5px;color:var(--ink-soft);">Quantités par modèle, taille et client, comme la fiche de commande. Cases vides = 0.</p>
    ${corps ? `<div class="hk-scroll"><table class="hk-tab hk-mat hk-saisie"><thead><tr><th>Model</th><th>LIBELLE</th><th>Taille</th>${cl.map(c => `<th>${esc(c)}</th>`).join('')}<th>Total</th></tr></thead>
      <tbody>${corps}</tbody><tfoot><tr class="hk-total"><td class="hk-modf"></td><td colspan="2">TOTAL ${esc(hEd.num)}</td>${cl.map(c => `<td class="hk-n hk-ec" data-c="${esc(c)}">${hN(totCl[c] || 0)}</td>`).join('')}<td class="hk-n" id="hk-etot">${hN(totG)}</td></tr></tfoot></table></div>`
      : `<p class="hk-vide">Aucun modèle connu : importez le fichier Excel de la commande.</p>`}
    <div class="hk-actions"><button class="btn btn-primary" style="flex:1;min-width:200px;" onclick="histEdEnregistrer()">Enregistrer la commande ${esc(hEd.num)}</button>
      <button class="btn btn-ghost" onclick="histEdAnnuler()">Annuler</button></div></div>`;
}
window.histEdQ = (inp) => {
  if(!hEd) return;
  const v = Math.max(0, parseInt(inp.value, 10) || 0); if(v) hEd.q[inp.dataset.k] = v; else delete hEd.q[inp.dataset.k];
  const tr = inp.closest('tr'), t = [...tr.querySelectorAll('.hk-eq')].reduce((s, i) => s + (parseInt(i.value, 10) || 0), 0);
  tr.querySelector('.hk-et').textContent = t ? hN(t) : '';
  const tot = {}; let g = 0; Object.keys(hEd.q).forEach(k => { const c = k.split('|')[2]; tot[c] = (tot[c] || 0) + hEd.q[k]; g += hEd.q[k]; });
  document.querySelectorAll('#hk-edit .hk-ec').forEach(td => { td.textContent = hN(tot[td.dataset.c] || 0); });
  const e = document.getElementById('hk-etot'); if(e) e.textContent = hN(g);
};
window.histEdAnnuler = () => { hEd = null; nav(activeTab); };
window.histEdEnregistrer = () => {
  if(!hPeutModifier() || !hEd) return;
  const lignes = Object.keys(hEd.q).filter(k => hEd.q[k] > 0).map(k => { const [lib, size, client] = k.split('|'); return {client, lib, size, q:hEd.q[k], model:hModele(lib)}; });
  if(!lignes.length){ showToast('Saisissez au moins une quantité'); return; }
  const num = hEd.num, n = lignes.reduce((s, l) => s + l.q, 0);
  hSauverDetail(num, lignes); hEd = null; nav(activeTab);
  showToast('Commande ' + num + ' enregistrée : ' + hN(n) + ' pièces');
};
// lecture d'un classeur de commande, quelle que soit son organisation (même règles que l'import du suivi des commandes)
// un classeur peut porter plusieurs commandes (une feuille par commande, numéro dans la case LOT) ; numDefaut : feuilles sans numéro
function hLireClasseur(sheets, numDefaut){
  const cat = hCatalogueCache(), canon = {}; Object.keys(cat.libs).forEach(l => { canon[hMaj(l)] = l; });
  const qte = v => { if(v === '' || v == null) return null; const n = parseFloat(String(v).replace(',', '.')); return isNaN(n) ? null : Math.round(n); };
  const parNum = {}, notes = [];
  sheets.forEach(sh => {
    const rows = sh.rows || []; let hdr = -1, cT = -1;
    for(let i = 0; i < rows.length && i < 30 && hdr < 0; i++) for(let c = 0; c < (rows[i] || []).length; c++) if(hMaj(rows[i][c]) === 'TAILLE'){ hdr = i; cT = c; break; }
    if(hdr < 0) return;
    const H = rows[hdr]; let cLib = -1, cMod = -1; const cols = [];
    for(let c = 0; c < H.length; c++){ const h = hMaj(H[c]);
      if(/^(LIBELLE|DESIGNATION|REFERENCE)$/.test(h)) cLib = c;
      else if(/^MODELE?$/.test(h)) cMod = c;
      else if(c !== cT && !/TOTAL/.test(h)){ if(/^(FR|QUANTITES?|QTES?|QTY)$/.test(h)) cols.push({c, cl:''}); else if(hClient(h)) cols.push({c, cl:hClient(h)}); } }
    if(!cols.length) for(let c = cT + 1; c < H.length + 3 && !cols.length; c++){
      if(c === cLib || c === cMod || /TOTAL/.test(hMaj(H[c]))) continue;
      for(let i = hdr + 1; i < rows.length; i++) if(qte((rows[i] || [])[c]) !== null && hTxt((rows[i] || [])[cT])){ cols.push({c, cl:''}); break; } }
    if(!cols.length){ notes.push(sh.name + ' : colonne des quantités introuvable'); return; }
    let fl = '', titre = '';
    for(let i = 0; i < hdr; i++) for(let c = 0; c < (rows[i] || []).length; c++){
      const v = hTxt(rows[i][c]), u = hMaj(v);
      if((u === 'LOT' || u === 'LOT/REF') && rows[i + 1] && hTxt(rows[i + 1][c])) fl = fl || hTxt(rows[i + 1][c]);
      if(!fl && /^PK\d{6}/i.test(v)) fl = v;
      if(/COMMANDE/.test(u)) titre = v;
    }
    const x = hLireNum(fl) || hLireNum(numDefaut);
    if(!x){ notes.push(sh.name + ' : numéro de commande introuvable (case LOT)'); return; }
    const G = parNum[x.num] || (parNum[x.num] = {num:x.num, agg:{}, ordre:[]}), agg = G.agg, ordre = G.ordre;
    const clF = hClient(sh.name), bra = /SOUTIEN|BRASSI/.test(hMaj(sh.name + ' ' + titre)); let model = '';
    for(let i = hdr + 1; i < rows.length; i++){
      const row = rows[i] || [];
      if(cMod >= 0 && hTxt(row[cMod])) model = hTxt(row[cMod]);
      else if(cMod < 0 && cLib !== 0 && cT !== 0 && hTxt(row[0])) model = hTxt(row[0]);
      let lib = cLib >= 0 ? hTxt(row[cLib]) : '';
      if(!lib && model) lib = bra && !/BRASSI/i.test(model) ? 'BRASSIÈRE ' + model : model;
      lib = canon[hMaj(lib)] || lib;
      const z = hTaille(row[cT]); if(!lib || !z) continue;
      cols.forEach(o => { const q = qte(row[o.c]); if(q === null || q <= 0) return;
        const cl = o.cl || clF || 'NEOLYS', k = cl + '|' + lib + '|' + z;
        if(agg[k]) agg[k].q += q; else { agg[k] = {client:cl, lib, size:z, q, model:hModele(lib, bra ? 'BRASSIÈRE' : model)}; ordre.push(k); } });
    }
  });
  return {commandes:Object.values(parNum).map(G => ({num:G.num, lignes:G.ordre.map(k => G.agg[k])})).filter(c => c.lignes.length), notes};
}
function hLireFichier(f){
  return new Promise((ok, ko) => { const r = new FileReader();
    r.onload = () => { try { const wb = XLSX.read(r.result, {type:'array'}); ok(wb.SheetNames.map(n => ({name:n, rows:XLSX.utils.sheet_to_json(wb.Sheets[n], {header:1, defval:'', raw:true})}))); } catch(e) { ko(new Error(f.name + ' : fichier Excel illisible')); } };
    r.onerror = () => ko(new Error(f.name + ' : lecture impossible')); r.readAsArrayBuffer(f); });
}
window.histImporter = async (inp) => {
  if(!hPeutModifier()) return;
  const fichiers = [...(inp.files || [])]; inp.value = ''; if(!fichiers.length) return;
  try { if(typeof chargerBib === 'function') await chargerBib('xlsx'); } catch(e) {}
  if(typeof XLSX === 'undefined'){ showToast('Lecture Excel indisponible : vérifiez la connexion'); return; }
  const faits = [], refus = []; let annee = '';
  for(const f of fichiers){
    try {
      const r = hLireClasseur(await hLireFichier(f), fichiers.length === 1 ? mgtVal('hk-num') : '');
      r.notes.forEach(n => refus.push(f.name + ' · ' + n));
      if(!r.commandes.length){ refus.push(f.name + ' : aucune quantité trouvée'); continue; }
      for(const c of r.commandes){
        const x = hLireNum(c.num);
        if(hDansSuivi(x)){ refus.push(x.num + ' : commande du suivi (novembre 2026 et après), non importée ici'); continue; }
        const ex = hCmdParNum(x.num);
        if(ex && Array.isArray(ex[1].lignes) && ex[1].lignes.length && !confirm('La commande ' + x.num + ' a déjà un détail. Le remplacer par le fichier ' + f.name + ' ?')){ refus.push(x.num + ' : gardée telle quelle'); continue; }
        hSauverDetail(x.num, c.lignes); annee = x.annee;
        const parCl = {}; c.lignes.forEach(l => { parCl[l.client] = (parCl[l.client] || 0) + l.q; });
        faits.push(x.num + ' : ' + hN(c.lignes.reduce((s, l) => s + l.q, 0)) + ' pcs (' + Object.keys(parCl).map(k => k + ' ' + hN(parCl[k])).join(', ') + ')');
      }
    } catch(e) { refus.push(e.message); }
  }
  if(annee) hAnnee = annee;
  nav(activeTab);
  showToast((faits.length ? faits.length + ' commande(s) importée(s) : ' + faits.join(' · ') : 'Aucune commande importée') + (refus.length ? ' — ' + refus.join(' · ') : ''));
};
// Récapitulatif de l'année : une colonne par commande, une ligne par modèle / libellé / taille, total par taille,
// sous-total par libellé et par modèle, total général. Commandes saisies avec détail + commandes du suivi.
function hRecap(cmds){
  const cols = cmds.filter(c => c.lignes && c.lignes.length), sans = cmds.filter(c => !(c.lignes && c.lignes.length));
  const t = {};   // modèle → libellé → taille → num → q
  cols.forEach(c => c.lignes.forEach(l => { const m = t[l.model] || (t[l.model] = {}), b = m[l.lib] || (m[l.lib] = {}), z = b[l.size] || (b[l.size] = {}); z[c.num] = (z[c.num] || 0) + l.q; }));
  const rgMod = m => Math.min(...Object.keys(t[m]).map(hRangLib));
  const lignes = [];   // {type:'z'|'lib'|'mod', model, lib, size, v:{num:q}, tot}
  const somme = (v, w) => { Object.keys(w).forEach(k => { v[k] = (v[k] || 0) + w[k]; }); return v; };
  const total = v => Object.values(v).reduce((a, b) => a + b, 0);
  Object.keys(t).sort((a, b) => rgMod(a) - rgMod(b) || (a < b ? -1 : 1)).forEach(mod => {
    const libs = Object.keys(t[mod]).sort(hCmpLib), vm = {};
    libs.forEach(lib => { const vl = {};
      Object.keys(t[mod][lib]).sort(hOrdreTaille).forEach(z => { const v = t[mod][lib][z]; somme(vl, v); lignes.push({type:'z', model:mod, lib, size:z, v, tot:total(v)}); });
      somme(vm, vl); lignes.push({type:'lib', model:mod, lib, v:vl, tot:total(vl)}); });
    if(libs.length > 1) lignes.push({type:'mod', model:mod, v:vm, tot:total(vm)});
  });
  const vg = {}; lignes.filter(l => l.type === 'lib').forEach(l => somme(vg, l.v));
  return {cols, sans, lignes, vg, tot:total(vg)};
}
function hRecapHtml(cmds){
  const R = hRecap(cmds); if(!R.cols.length) return '';
  const moisC = c => MOIS[c.mois - 1].slice(0, 4) + (MOIS[c.mois - 1].length > 4 ? '.' : '');
  const nModLignes = {}; R.lignes.forEach(l => { nModLignes[l.model] = (nModLignes[l.model] || 0) + 1; });
  const nLib = {}; R.lignes.forEach(l => { if(l.type === 'z') nLib[l.model + '|' + l.lib] = (nLib[l.model + '|' + l.lib] || 0) + 1; });
  const vu = {}, vuL = {}, cell = v => `<td class="hk-n">${v ? hN(v) : ''}</td>`;
  const corps = R.lignes.map(l => {
    const tdMod = vu[l.model] ? '' : `<td class="hk-mod" rowspan="${nModLignes[l.model]}">${esc(l.model)}</td>`; vu[l.model] = 1;
    const vals = R.cols.map(c => cell(l.v[c.num] || 0)).join('');
    if(l.type === 'z'){ const kl = l.model + '|' + l.lib, [bg, fg] = hCouleurLib(l.lib), deb = !vuL[kl]; vuL[kl] = 1;
      return `<tr${deb ? ' class="hk-deb"' : ''}>${tdMod}${deb ? `<td class="hk-lib" rowspan="${nLib[kl]}" style="background:${bg};color:${fg};">${esc(l.lib)}</td>` : ''}<td class="hk-z">${esc(l.size)}</td>${vals}<td class="hk-n hk-t">${hN(l.tot)}</td></tr>`; }
    return `<tr class="${l.type === 'lib' ? 'hk-stl' : 'hk-stm'}">${tdMod}<td colspan="2">Total ${esc(l.type === 'lib' ? l.lib : l.model)}</td>${vals}<td class="hk-n">${hN(l.tot)}</td></tr>`;
  }).join('');
  return `<div class="card hk-recap" id="hk-recap">
    <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;justify-content:space-between;margin-bottom:6px;">
      <h3 style="margin:0;font-size:15px;">Récapitulatif ${hAnnee} par modèle et taille</h3>
      <button class="btn btn-ghost" onclick="histRecapExcel()">📊 Télécharger (Excel)</button></div>
    <p style="margin:0 0 8px;font-size:12.5px;color:var(--ink-soft);">Une colonne par commande ; total par taille, par libellé et par modèle.${R.sans.length ? ` Sans détail (non comptées ici) : ${R.sans.map(c => esc(c.num)).join(', ')}.` : ''}</p>
    <div class="hk-scroll"><table class="hk-tab hk-mat"><thead><tr><th>Model</th><th>LIBELLE</th><th>Taille</th>${R.cols.map(c => `<th>${esc(c.num)}<br><small>${moisC(c)}</small></th>`).join('')}<th>Total ${hAnnee}</th></tr></thead>
    <tbody>${corps}</tbody><tfoot><tr class="hk-total"><td class="hk-modf"></td><td colspan="2">TOTAL ${hAnnee}</td>${R.cols.map(c => `<td class="hk-n">${hN(R.vg[c.num] || 0)}</td>`).join('')}<td class="hk-n">${hN(R.tot)}</td></tr></tfoot></table></div></div>`;
}
// tableau du récapitulatif en lignes de cellules (pour l'export Excel)
function hRecapGrille(){
  const R = hRecap(hCommandes(hAnnee)), aoa = [], styles = [];
  aoa.push(['Récapitulatif des commandes ' + hAnnee + ' par modèle et taille']); styles.push('titre');
  aoa.push([]); styles.push('');
  aoa.push(['Model', 'LIBELLE', 'Taille'].concat(R.cols.map(c => c.num), ['Total ' + hAnnee])); styles.push('entete');
  R.lignes.forEach(l => {
    const v = R.cols.map(c => l.v[c.num] || null);
    if(l.type === 'z'){ aoa.push([l.model, l.lib, l.size].concat(v, [l.tot])); styles.push('z|' + l.lib); }
    else { aoa.push([l.type === 'mod' ? 'Total ' + l.model : '', l.type === 'lib' ? 'Total ' + l.lib : '', ''].concat(v, [l.tot])); styles.push(l.type); }
  });
  aoa.push(['TOTAL ' + hAnnee, '', ''].concat(R.cols.map(c => R.vg[c.num] || 0), [R.tot])); styles.push('total');
  return {aoa, styles, R};
}
function hTelecharger(buf, nom){
  const blob = new Blob([buf], {type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}), url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = nom; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 3000);
}
window.histRecapExcel = async () => {
  const G = hRecapGrille(), nom = 'Commandes_' + hAnnee + '_par_modele_et_taille.xlsx';
  if(!G.R.cols.length){ showToast('Aucune commande avec détail'); return; }
  try {
    await chargerBib('exceljs');
    const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet('Commandes ' + hAnnee, {views:[{state:'frozen', xSplit:3, ySplit:3}]});
    const n = G.aoa[2].length, bord = {top:{style:'thin'}, left:{style:'thin'}, bottom:{style:'thin'}, right:{style:'thin'}};
    ws.columns = [{width:20}, {width:36}, {width:8}].concat(G.R.cols.map(() => ({width:13})), [{width:13}]);
    G.aoa.forEach((r, i) => {
      const row = ws.addRow(r), st = G.styles[i];
      if(st === 'titre'){ row.font = {bold:true, size:13, color:{argb:'FF1D3557'}}; return; }
      if(!st) return;
      for(let c = 1; c <= n; c++){ const cell = row.getCell(c); cell.border = bord; cell.font = {name:'Arial', size:10, bold:st !== 'z' && !/^z\|/.test(st) || c === n};
        cell.alignment = {horizontal:c <= 2 ? 'left' : 'center', vertical:'middle'};
        if(c > 3) cell.numFmt = '#,##0';
        if(st === 'entete'){ cell.font = {name:'Arial', size:10, bold:true, color:{argb:'FFC00000'}}; cell.alignment = {horizontal:'center'}; }
        else if(st === 'lib') cell.fill = {type:'pattern', pattern:'solid', fgColor:{argb:'FFF2F2F2'}};
        else if(st === 'mod') cell.fill = {type:'pattern', pattern:'solid', fgColor:{argb:'FFDDEBF7'}};
        else if(st === 'total'){ cell.fill = {type:'pattern', pattern:'solid', fgColor:{argb:'FF1D3557'}}; cell.font = {name:'Arial', size:10, bold:true, color:{argb:'FFFFFFFF'}}; } }
      if(/^z\|/.test(st)){ const [bg, fg] = hCouleurLib(st.slice(2)); const cl = row.getCell(2); cl.fill = {type:'pattern', pattern:'solid', fgColor:{argb:'FF' + bg.slice(1)}}; cl.font = {name:'Arial', size:10, color:{argb:'FF' + fg.slice(1).replace(/^(.)(.)(.)$/, '$1$1$2$2$3$3')}}; }
    });
    hTelecharger(await wb.xlsx.writeBuffer(), nom);
  } catch(e) {
    try { await chargerBib('xlsx'); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(G.aoa), 'Commandes ' + hAnnee); hTelecharger(XLSX.write(wb, {type:'array', bookType:'xlsx'}), nom); }
    catch(e2) { showToast('Export Excel indisponible : vérifiez la connexion'); return; }
  }
  showToast('Fichier Excel téléchargé');
};
window.histRecapGrille = () => hRecapGrille().aoa;

// --- Raccordement : Facturation › Historique (TEK-TREND) et Suivi des Commandes › Historique ---
const hRouteur = window.renderFact;
window.renderFact = function(tab, main){ return tab === 'fact-historique' ? renderHistorique(main) : hRouteur(tab, main); };
window.renderHistoriqueTek = renderHistorique;
const hNavFact = window.factNavItems;
window.factNavItems = function(){
  const l = hNavFact();
  if(factSoc() === 'tek') l.splice(1, 0, {tab:'fact-historique', label:'Historique', icon:ICONS.historique, show:true});
  return l;
};
const hNav = window.navItems;
window.navItems = function(){
  const l = hNav();
  if(activeModule === 'commandes' && activeSociete === 'tek' && typeof canAccessFactures === 'function' && canAccessFactures())
    l.push({tab:'cmd-historique', label:'Historique', icon:ICONS.historique, show:true});
  return l;
};

const css = document.createElement('style');
css.textContent = `.hk-kpis{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:10px;margin-bottom:12px;}
.hk-kpi{margin:0!important;padding:12px!important;text-align:center;} .hk-kpi b{display:block;font-size:20px;font-weight:800;} .hk-kpi span{font-size:12px;color:var(--ink-soft);}
.hk-scroll{overflow-x:auto;} .hk-tab{width:100%;border-collapse:collapse;font-size:13.5px;}
.hk-tab th{text-align:left;font-size:12px;color:var(--ink-soft);font-weight:700;padding:6px;border-bottom:2px solid var(--border);white-space:nowrap;}
.hk-tab td{padding:5px 6px;border-bottom:1px solid var(--border-soft);vertical-align:middle;}
.hk-tab .hk-q{width:100%;min-width:70px;max-width:130px;} .hk-t{font-weight:700;font-variant-numeric:tabular-nums;}
.hk-mois td{background:var(--accent-bg);font-weight:800;color:var(--ink);} .hk-total td{font-weight:800;border-top:2px solid var(--border);}
.hk-vide{text-align:center;color:var(--ink-faint);padding:14px!important;} .hk-ajout td{padding-top:10px;}
.hk-fs input{width:100%;min-width:90px;} .hk-err td{background:rgba(220,38,38,.08);}
.hk-tots{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:6px 0 10px;} .hk-tots div{border:1px solid var(--border);border-radius:10px;padding:8px 10px;} .hk-tots span{display:block;font-size:12px;color:var(--ink-soft);} .hk-tots b{font-size:17px;font-variant-numeric:tabular-nums;}
.hk-enc td{color:#15803d;border-top:1px solid var(--border)!important;} .hk-rest td{color:#b42318;border-top:1px solid var(--border)!important;}
.hk-manq{margin-top:10px;padding:8px 10px;border-radius:8px;background:rgba(245,158,11,.12);font-size:12.5px;}
.hk-le.hk-mod td{background:rgba(22,119,232,.07);} .hk-liste input{width:100%;min-width:80px;}
.hk-auto{display:inline-block;font-size:11px;font-weight:700;padding:1px 7px;border-radius:999px;background:var(--accent-bg);color:var(--accent);vertical-align:1px;}
.hk-ch2{display:inline-block;font-size:11px;font-weight:700;padding:1px 7px;border-radius:999px;background:rgba(245,158,11,.15);color:#92400e;}
.hk-ligne-auto td{background:rgba(22,119,232,.035);} .hk-n{text-align:right;font-variant-numeric:tabular-nums;}
.hk-det summary{cursor:pointer;font-size:14px;margin-bottom:8px;}
.hk-mat{border-collapse:collapse;width:auto;min-width:100%;font-size:13px;text-transform:uppercase;}
.hk-mat th,.hk-mat td{border:1px solid #9AA9BE !important;padding:4px 10px !important;}
.hk-mat thead th{background:#FFFFFF !important;color:#C00000 !important;font-weight:800;text-align:center !important;text-transform:none !important;letter-spacing:0 !important;font-size:13px !important;}
.hk-mat .hk-mod{font-weight:800;text-align:center;vertical-align:middle;background:#FFFFFF;}
.hk-mat .hk-lib{white-space:nowrap;vertical-align:middle;font-weight:600;}
.hk-mat .hk-z{text-align:center;font-weight:700;} .hk-mat .hk-tl{font-weight:800;vertical-align:middle;text-align:center !important;font-size:14px;}
.hk-mat tr.hk-deb td{border-top:2px solid #44546A !important;}
.hk-mat tfoot td{font-weight:800;background:#F2F2F2;} .hk-mat .hk-modf{border-right:none !important;}
@media (max-width:700px){
  .hk-mat{font-size:12px;min-width:0;} .hk-mat th,.hk-mat td{padding:3px 5px !important;}
  .hk-mat .hk-mod,.hk-mat .hk-modf,.hk-mat thead th:first-child{display:none;}
  .hk-mat .hk-lib{white-space:normal;max-width:110px;font-size:11.5px;line-height:1.25;}
}
.hk-actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:10px;} .hk-aide{font-size:12px;color:var(--ink-soft);flex-basis:100%;}
.hk-fichier{position:relative;overflow:hidden;cursor:pointer;} .hk-fichier input{position:absolute;inset:0;opacity:0;cursor:pointer;}
.hk-saisie .hk-c{padding:2px 4px !important;} .hk-saisie .hk-eq{width:84px;min-width:60px;text-align:right;padding:4px 6px;}
.hk-mat tr.hk-stl td{background:#F2F2F2;font-weight:800;} .hk-mat tr.hk-stm td{background:#DDEBF7;font-weight:800;}
.hk-mat thead small{font-weight:600;color:var(--ink-soft);text-transform:none;} .hk-modif{font-size:12px;padding:3px 10px;margin-left:6px;}
.hk-clic{cursor:pointer;} .hk-clic:hover td{background:var(--accent-bg);} .hk-obj{font-size:12px;color:var(--ink-soft);}
@media (max-width:900px){ .hk-kpis{grid-template-columns:repeat(3,minmax(0,1fr));} }
@media (max-width:600px){ .hk-kpis{grid-template-columns:repeat(2,minmax(0,1fr));} .hk-tab{font-size:12.5px;} .hk-tab .hk-q{min-width:58px;} #hk-num{min-width:130px;}
  .hk-fs thead{display:none;} .hk-fs tr.hk-lf{display:grid;grid-template-columns:1fr 1fr;gap:6px;padding:8px 0;border-bottom:1px solid var(--border);}
  .hk-fs tr.hk-lf td{display:block;padding:0;border:0;} .hk-fs tr.hk-lf td:last-child{display:flex;align-items:center;gap:8px;font-size:13px;}
  .hk-fs tr.hk-lf td:last-child::before{content:'Payée';} .hk-fs input{min-width:0;} }`;
document.head.appendChild(css);
})();
