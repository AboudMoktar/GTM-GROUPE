// ============================================================
// FACTURATION PERCKO (TEK-TREND) — facture d'export générée depuis l'étape « Emballage » du module Commandes
// ============================================================
// Une commande PERCKO a une destination (NEOLYS ou ALLOGA). La facture reprend les pièces emballées (par article et
// groupe de tailles), au prix du catalogue pour cette destination, plus des lignes libres (déclarations, frais, transport…).
// Facture en euros, TVA 0, imprimée sur le modèle TEK-TREND (adresse de livraison, colis, poids, composition, valeur matière).
// Le catalogue ci-dessous vient des factures FA26/025 et FA26/026 : à remplacer par la liste de prix officielle (écran « Catalogue & prix »).

const PERC_T = {S3:['XS', 'S', 'M'], L3:['L', 'XL', 'XXL'], X3:['XXXL'], G4:['L', 'XL', 'XXL', 'XXXL'], TOUT:['XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL']};
function percArt(code, lib, ref, tailles, etiq, nl, aa){ return {code, lib, ref, tailles, etiq, prix:{NEOLYS:nl, ALLOGA:aa == null ? nl : aa}}; }
const PERC_CATALOGUE_SEED = [
  percArt('ART0082', 'PHARMA HOMME COL V NOIR', 'PHARMA-HOMME__Noir', PERC_T.S3, 'XS S M', 11.70, 11.50),
  percArt('ART0083', 'PHARMA HOMME COL V NOIR', 'PHARMA-HOMME__Noir', PERC_T.L3, 'L XL XXL', 12.55),
  percArt('ART0084', 'PHARMA HOMME COL V NOIR', 'PHARMA-HOMME__Noir', PERC_T.X3, '3XL', 13.27),
  percArt('ART0088', 'PHARMA HOMME COL V GRIS', 'PHARMA-HOMME__Gris', PERC_T.S3, 'XS S M', 11.70),
  percArt('ART0089', 'PHARMA HOMME COL V GRIS', 'PHARMA-HOMME__Gris', PERC_T.L3, 'L XL XXL', 12.55),
  percArt('ART0090', 'PHARMA HOMME COL V GRIS', 'PHARMA-HOMME__Gris', PERC_T.X3, '3XL', 13.27),
  percArt('ART0097', 'PHARMA HOMME COL V SABLE', 'PHARMA-HOMME__Sable', PERC_T.S3, 'XS S M', 11.70),
  percArt('ART0098', 'PHARMA HOMME COL V SABLE', 'PHARMA-HOMME__Sable', PERC_T.L3, 'L XL XXL', 12.55),
  percArt('ART0099', 'PHARMA HOMME COL V SABLE', 'PHARMA-HOMME__Sable', PERC_T.X3, '3XL', 13.27),
  percArt('ART0085', 'PHARMA FEMME COL V NOIR', 'PHARMA-FEMME CV__Noir', PERC_T.S3, 'XS S M', 11.90, 11.70),
  percArt('ART0086', 'PHARMA FEMME COL V NOIR', 'PHARMA-FEMME CV__Noir', PERC_T.L3, 'L XL XXL', 12.75, 11.70),
  percArt('ART0087', 'PHARMA FEMME COL V NOIR', 'PHARMA-FEMME CV__Noir', PERC_T.X3, '3XL', 13.47),
  percArt('ART0091', 'PHARMA FEMME COL V ROSE', 'PHARMA-FEMME CV__Rose', PERC_T.S3, 'XS S M', 11.90),
  percArt('ART0092', 'PHARMA FEMME COL V ROSE', 'PHARMA-FEMME CV__Rose', PERC_T.L3, 'L XL XXL', 12.75),
  percArt('ART0093', 'PHARMA FEMME COL V ROSE', 'PHARMA-FEMME CV__Rose', PERC_T.X3, '3XL', 13.47),
  percArt('ART0094', 'PHARMA FEMME COL R ROSE', 'PHARMA-FEMME CR__Rose', PERC_T.S3, 'XS S M', 11.90),
  percArt('ART0095', 'PHARMA FEMME COL R ROSE', 'PHARMA-FEMME CR__Rose', PERC_T.L3, 'L XL XXL', 12.75),
  percArt('ART0096', 'PHARMA FEMME COL R ROSE', 'PHARMA-FEMME CR__Rose', PERC_T.X3, '3XL', 13.47),
  percArt('ART0045', 'SPORT-H-RE-MI', 'SPORT__Homme', PERC_T.S3, 'TAILLE XS-S-M', 11.99),
  percArt('ART0046', 'SPORT-H-RE-MI', 'SPORT__Homme', PERC_T.L3, 'TAILLE L-XL-2XL', 12.84),
  percArt('ART0047', 'SPORT-F-RE-MI', 'SPORT__Femme', PERC_T.S3, 'TAILLE XS-S-M', 11.99),
  percArt('ART0048', 'SPORT-F-RE-MI', 'SPORT__Femme', PERC_T.L3, 'TAILLE L-XL-2XL', 12.84),
  percArt('ART0025', 'GILLET HOMME NOIR', 'GILET-NOIR__Homme', PERC_T.S3, 'TAILLE XS S M', 14.42),
  percArt('ART0026', 'GILLET HOMME NOIR', 'GILET-NOIR__Homme', PERC_T.G4, 'L XL 2XL 3XL', 15.71),
  percArt('ART0027', 'GILLET-F-NOIR', 'GILET-NOIR__Femme', PERC_T.S3, 'TAILLE XS-S-M', 14.42),
  percArt('ART0028', 'GILLET -F-NOIR', 'GILET-NOIR__Femme', PERC_T.G4, 'TAILLE L-XL-2XL-3XL', 15.71),
  percArt('GILET PERCKO', 'PRO HOMME', 'LYNE-PRO__Homme', PERC_T.TOUT, '', 13.85),
  percArt('GILET -PERCKO', 'PRO FEMME', 'LYNE-PRO__Femme', PERC_T.TOUT, '', 13.85),
  percArt('ART0029', 'SV-CV-HOMME NOIR', '', [], 'TAILLE 2.3.4.5.6', 12.52),
  percArt('ART0030', 'SV-CV-HOMME NOIR', '', [], 'TAILLE XL-2XL', 13.37),
  percArt('ART0032', 'SV-CV-HOMME SABLE', '', [], 'TAILLE XL-2XL', 13.37)
];
const PERC_FRAIS_SEED = [
  {code:'ART0002', lib:'DECLARATION EXPORT DU ', pu:60}, {code:'ART0002', lib:'DECLARATION IMPORT DU ', pu:60},
  {code:'ART0002', lib:'FRAIS EXPORT DU ', pu:0}, {code:'ART0002', lib:'FRAIS VOYAGES', pu:290}, {code:'ART0002', lib:'FRAIS DE TRANSPORT', pu:0}
];
const PERC_DEST_SEED = {
  NEOLYS:{code:'001', livraison:"Percko chez Neolys\nParc d'activités de paris sud jaune\nGaronor 607/610\nBoulevard d'Italie\n77127 Lieusaint France", transport:'DDP'},
  ALLOGA:{code:'002', livraison:"PERCKO\nADRESS DE LIVRAISON : ALLOGA A ARRA\n970 ALLée de belgique\nZAC ARTOIPOLE 62128\n62128 WANCOURT FRANCE", transport:''}
};
const PERC_COMPO = [
  ['PHARMA', "COMPOSITION DE MATIERE\nSOUS VETEMENT PHARMA :\n80% POLYAMIDE + 20% ELASTAN"],
  ['SPORT', 'COMPOSITION SPORT REMI :\n85% POLYAMIDE + 15% ELASTANE'],
  ['GILET-NOIR', 'COMPOSITION GILET NOIR :\n80% POLYAMIDE + 20% ELASTANE'],
  ['LYNE-PRO', 'GILLET PRO :78% POLYAMIDE+\n22% ELASTANE']
];
// Coordonnées de la société : Facturation TEK-TREND › Réglages (base Firebase), plus dans le code (dépôt public).
const PERC_SOCIETE = {raison:'TEK-TREND', adresse:'', mf:'', tel:'', email:''};

// --- Données (rangées dans les réglages de facturation de TEK-TREND : aucune nouvelle règle Firebase) ---
function percReglages(){
  const P = factParams('tek');
  return {
    catalogue: Array.isArray(P.catalogue) ? P.catalogue : JSON.parse(JSON.stringify(PERC_CATALOGUE_SEED)),
    frais: Array.isArray(P.fraisTypes) ? P.fraisTypes : PERC_FRAIS_SEED.slice(),
    dest: Object.assign({}, JSON.parse(JSON.stringify(PERC_DEST_SEED)), P.destinations || {})
  };
}
function percEnregistrer(part){
  const cle = factCle('tek', 'fact_params'), s = getJSON(cle, {}) || {};
  Object.assign(s, part); setJSON(cle, s);
}
function percN(x, d){ return (Number(x) || 0).toLocaleString('fr-FR', {minimumFractionDigits:d, maximumFractionDigits:d}); }

// --- Quantités emballées d'une commande, par article ---
function percEmballe(cmdId){
  const cmd = getCmdCommandes()[cmdId]; if(!cmd) return null;
  const R = percReglages(), cum = cmdCumuls(cmdId), res = {}, couvert = {};
  R.catalogue.forEach(a => {
    if(!a.ref || !cum[a.ref]) return;
    let q = 0;
    (a.tailles || []).forEach(t => { const c = cum[a.ref][t]; if(c){ q += c.emballage || 0; couvert[a.ref + '|' + t] = true; } });
    if(q > 0) res[a.code + '|' + a.ref] = {art:a, qte:q};
  });
  const orphelins = [];
  Object.keys(cum).forEach(rk => Object.keys(cum[rk]).forEach(t => { const q = cum[rk][t].emballage || 0; if(q > 0 && !couvert[rk + '|' + t]) orphelins.push({ref:rk, taille:t, qte:q}); }));
  return {cmd, lignes:Object.values(res), orphelins};
}
function percDejaFacture(cmdId){
  const o = {};
  Object.values(factToutes('tek')).forEach(f => {
    if(f.type === 'avoir' || !f.origine || f.origine.type !== 'percko' || f.origine.cmdId !== cmdId) return;
    (f.lignes || []).forEach(l => { if(l.emb) o[l.code + '|' + l.refKey] = (o[l.code + '|' + l.refKey] || 0) + (Number(l.qte) || 0); });
  });
  return o;
}
function percReste(cmdId){
  const e = percEmballe(cmdId); if(!e) return null;
  const fait = percDejaFacture(cmdId);
  e.lignes.forEach(l => { l.deja = fait[l.art.code + '|' + l.art.ref] || 0; l.reste = Math.max(0, l.qte - l.deja); });
  e.total = e.lignes.reduce((s, l) => s + l.reste, 0);
  return e;
}

// ============================================================
// FACTURE GÉNÉRÉE DEPUIS UN EXPORT DU SUIVI (cartons) — 16/11/2026
// ============================================================
// Tarif officiel par article : famille, genre, fléché ou non, groupe de tailles. Les PRIX ne sont pas dans le code
// (dépôt public) : ils sont dans les réglages de facturation TEK-TREND (base Firebase), écran « Catalogue & prix ».
// Pour les PHARMA, la désignation de la ligne de facture porte le col, la couleur et le groupe de tailles.
const PERC_TX = (code, lib, fam, genre, fleches, tailles, etiq) => ({code, lib, fam, genre, fleches:!!fleches, tailles, etiq, prix:0});
const PERC_TARIF_SEED = (() => {
  const T = PERC_T, o = []; let n = 0; const c = () => 'ART' + String(++n).padStart(3, '0');
  [['H', 'PHARMA-HOMME'], ['F', 'PHARMA-FEMME']].forEach(([g, nom]) => { [false, true].forEach(fl => { [[T.S3, 'XS S M'], [T.L3, 'L XL XXL'], [T.X3, '3XL']].forEach(([tl, et]) => o.push(PERC_TX(c(), nom + (fl ? ' FLECHES' : ''), 'pharma', g, fl, tl, et))); }); });
  [['H', 'Sport-H-Re-Mi'], ['F', 'Sport-F-Re-Mi']].forEach(([g, nom]) => { [[T.S3, 'Taille XS,S,M'], [T.L3, 'Taille L,XL,2XL']].forEach(([tl, et]) => o.push(PERC_TX(c(), nom, 'sport', g, false, tl, et))); });
  [['H', 'Gilet-H-Noir'], ['F', 'Gilet-F-Noir']].forEach(([g, nom]) => { [[T.S3, 'Taille XS,S,M'], [T.G4, 'Taille L,XL,2XL,3XL']].forEach(([tl, et]) => o.push(PERC_TX(c(), nom, 'gilet', g, false, tl, et))); });
  o.push(PERC_TX(c(), 'Pro Homme', 'pro', 'H', false, T.TOUT, '')); o.push(PERC_TX(c(), 'Pro Femme', 'pro', 'F', false, T.TOUT, ''));
  [['H', 'Flex Homme'], ['F', 'Flex Femme']].forEach(([g, nom]) => { [[T.S3, 'Taille XS,S,M'], [T.G4, 'Taille L,XL,2XL,3XL']].forEach(([tl, et]) => o.push(PERC_TX(c(), nom, 'flex', g, false, tl, et))); });
  ['A-B', 'C-D', 'E-F', 'G-H'].forEach(b => ['S', 'M', 'L', 'XL', '2XL'].forEach(z => o.push(PERC_TX(c(), 'Soutien-gorge ' + z + ' ' + b, 'sg', 'F', false, [], ''))));
  o.push(PERC_TX(c(), 'EXOSQUELETTE', 'exo', '', false, [], ''));
  return o;
})();
function percTarif(){
  const P = factParams('tek'), enr = Array.isArray(P.tarifExport) ? P.tarifExport : null, parCode = {};
  (enr || []).forEach(a => { if(a && a.code) parCode[a.code] = a; });
  // la structure vient du code (familles, tailles) ; les prix et libellés modifiés viennent des réglages
  return PERC_TARIF_SEED.map(a => { const e = parCode[a.code] || {}; return Object.assign({}, a, {prix:Number(e.prix) || 0, lib:e.lib || a.lib}); });
}
// Modèle du suivi → famille tarifaire, genre, col, couleur.
function percLireModele(model, lib){
  const t = (String(model || '') + ' ' + String(lib || '')).toUpperCase().replace(/[_]/g, ' ').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const fam = /PHARMA/.test(t) ? 'pharma' : /SPORT/.test(t) ? 'sport' : /GILET|GILLET/.test(t) ? 'gilet' : /FLEX/.test(t) ? 'flex' : /LYNE|\bPRO\b/.test(t) ? 'pro' : /SOUTIEN/.test(t) ? 'sg' : /EXO/.test(t) ? 'exo' : '';
  const genre = /FEMME|-F-|\bF\b/.test(t) ? 'F' : 'H';
  const col = /COL ROND|COL R\b/.test(t) ? 'R' : /COL V/.test(t) ? 'V' : '';
  const couleur = /ROSE/.test(t) ? 'ROSE' : /SABLE/.test(t) ? 'SABLE' : /GRIS/.test(t) ? 'GRIS' : /NOIR/.test(t) ? 'NOIR' : '';
  return {fam, genre, col, couleur};
}
function percDesignationExport(a, m){
  if(a.fam === 'pharma') return 'PHARMA ' + (m.genre === 'F' ? 'FEMME' : 'HOMME') + (m.col ? ' COL ' + m.col : '') + (m.couleur ? ' ' + m.couleur : '') + (a.fleches ? ' FLECHES' : '') + (a.etiq ? '\n' + a.etiq : '');
  return a.lib + (a.etiq ? ' ' + a.etiq : '');
}
// Référence imprimée (09/12/2026) : un même tarif PHARMA couvre plusieurs articles (col, couleur) → chacun garde sa
// propre référence, celle des factures PERCKO (catalogue ci-dessus) ; à défaut (fléchés…), le code du tarif + col et couleur.
function percRefArticle(a, m){
  if(a.fam !== 'pharma') return a.code;
  const lib = 'PHARMA ' + (m.genre === 'F' ? 'FEMME' : 'HOMME') + (m.col ? ' COL ' + m.col : '') + (m.couleur ? ' ' + m.couleur : ''), tz = (a.tailles || []).join(',');
  const c = a.fleches ? null : PERC_CATALOGUE_SEED.find(x => x.lib === lib && (x.tailles || []).join(',') === tz);
  return c ? c.code : a.code + (m.col ? '-' + m.col : '') + (m.couleur ? '-' + m.couleur : '');
}
// pieces : [{model, lib, size, client, qte}] → lignes de facture (une par article du tarif ; par couleur et col pour les PHARMA)
function percLignesExport(pieces){
  const tarif = percTarif(), groupes = {}, ordre = [], inconnus = {};
  let packs = 0;
  (pieces || []).forEach(p => {
    const q = Number(p.qte) || 0; if(!q) return;
    if(p.pack){ packs += q; return; }   // packagings de l'export (hors commande) : ligne « Frais PACKAGING », 1 € le pack
    const m = percLireModele(p.model, p.lib), fl = /FL[EÉ]CH/i.test(p.client || '') || /FL[EÉ]CH/i.test(p.sp || '');
    // article sans tailles (exosquelette, 10/12/2026) : taille unique, son prix du tarif s'applique
    const i = tarif.findIndex(a => a.fam === m.fam && m.fam && (a.genre === m.genre || !a.genre) && a.fleches === fl && ((a.fam === 'exo' && !(a.tailles || []).length) || (a.tailles || []).indexOf(p.size) >= 0));
    if(i < 0){ const k = (p.lib || p.model || '?') + ' · ' + (p.size || '') + (fl ? ' · FLÉCHÉS' : ''); inconnus[k] = (inconnus[k] || 0) + q; return; }
    const a = tarif[i], k = a.code + '|' + (a.fam === 'pharma' ? m.col + '|' + m.couleur : '');
    if(!groupes[k]){ groupes[k] = {i, a, m, qte:0}; ordre.push(k); }
    groupes[k].qte += q;
  });
  const rangC = {NOIR:0, GRIS:1, SABLE:2, ROSE:3}, rangCol = {V:0, R:1, '':2};
  // même ordre que la facture papier : par modèle (genre, col, couleur), puis par groupe de tailles
  const cle = g => [g.a.fam === 'pharma' ? 0 : 1, g.a.fam === 'pharma' ? (g.a.fleches ? 1 : 0) : 0, g.a.fam === 'pharma' ? (g.m.genre === 'F' ? 1 : 0) : 0, g.a.fam === 'pharma' ? rangCol[g.m.col] : 0, g.a.fam === 'pharma' ? (rangC[g.m.couleur] || 0) : 0, g.i];
  const lignes = ordre.map(k => groupes[k]).sort((x, y) => { const a = cle(x), b = cle(y); for(let j = 0; j < a.length; j++) if(a[j] !== b[j]) return a[j] - b[j]; return 0; })
    .map(g => ({ref:percRefArticle(g.a, g.m), code:g.a.code, exp:true, designation:percDesignationExport(g.a, g.m), qte:g.qte, pu:Number(g.a.prix) || 0, remise:0}));
  Object.keys(inconnus).forEach(k => lignes.push({ref:'', exp:true, designation:k, qte:inconnus[k], pu:0, remise:0}));
  if(packs) lignes.push({ref:'PACKAGING', code:'PACKAGING', exp:true, pack:true, designation:'Frais PACKAGING', qte:packs, pu:1, remise:0});
  return {lignes, inconnus:Object.keys(inconnus), familles:Array.from(new Set(ordre.map(k => groupes[k].a.fam)))};
}
// Valeur matière première = pièces × valeur par pièce + exosquelettes × valeur par exosquelette (16/11/2026).
// Les deux valeurs unitaires sont dans les réglages (« Catalogue & prix »), pas dans le code.
function percValeurs(){ const P = factParams('tek'); return {piece:Number(P.valeurPiece) || 0, exo:Number(P.valeurExo) || 0}; }
// Référence imprimée devant la ligne « valeur matière première » : la sienne, pas celle des frais (ART0002).
function percRefValeur(){ const r = String(factParams('tek').refValeur || '').trim(); return r || 'ART048'; }
// La valeur est calculée tant qu'aucun montant n'a été saisi à la main (un champ vide ou à 0 = calcul automatique).
function percValeurEstAuto(p){ return !!p && (p.valeurAuto === true || !(Number(p.valeurMatiere) > 0)); }
function percValeurMatiere(f){
  const V = percValeurs(); if(!V.piece && !V.exo) return null;
  const tarif = percTarif(), fam = {}; tarif.forEach(a => { fam[a.code] = a.fam; });
  let pieces = 0, exos = 0;
  (f.lignes || []).forEach(l => {
    const fm = fam[l.code] || fam[l.ref], q = Number(l.qte) || 0, estExo = fm === 'exo' || /EXOSQUELETTE/i.test(l.designation || '');
    if(l.pack || l.ref === 'PACKAGING') return;   // packagings : pas de la matière première
    if(estExo) exos += q; else if(l.exp || l.emb || fm) pieces += q;
  });
  return {pieces, exos, valeur:Math.round((pieces * V.piece + exos * V.exo) * 100) / 100};
}
// composition faite seulement des textes du catalogue (donc calculée, pas écrite à la main)
function percCompoAuto(t){ let r = String(t || ''); PERC_COMPO.forEach(c => { r = r.split(c[1]).join(''); }); return !r.trim(); }
const PERC_COMPO_FAM = {pharma:'PHARMA', sport:'SPORT', gilet:'GILET-NOIR', pro:'LYNE-PRO'};
// État d'un export du suivi PERCKO : 'fini' (expédié, validé), 'cours', ou null (introuvable)
function percExportStatut(exportId){
  try {
    const d = typeof suiviLireDocs === 'function' ? suiviLireDocs() : {}, l = (d.exports && d.exports.liste) || [];
    const e = l.find(x => x && x.id === exportId); return e ? (e.st === 'fini' ? 'fini' : 'cours') : null;
  } catch(e){ return null; }
}
window.percExportStatut = percExportStatut;
function percFactureDeLExport(exportId){
  return Object.entries(factToutes('tek')).filter(([, f]) => f.type !== 'avoir' && f.origine && f.origine.type === 'export' && f.origine.exportId === exportId).map(([id, f]) => ({id, f}));
}
// Article (ART…) de chaque ligne d'une facture d'export, affecté tout seul (19/11/2026) : articles du tarif par
// le calcul des cartons ; exosquelette → son article ; frais, déclarations, transport… → ART0002.
function percRefsAuto(f){
  if(!f || !Array.isArray(f.lignes)) return f;
  const exo = (percTarif().find(a => a.fam === 'exo') || {}).code || 'ART047';
  f.lignes.forEach(l => { if(l.ref || !String(l.designation || '').trim()) return;
    if(/EXOSQUELETTE/i.test(l.designation)) l.ref = exo;
    else if(!l.exp) l.ref = 'ART0002'; });
  return f;
}
window.percRefsAuto = percRefsAuto;
// Liste des articles proposés dans le champ « Article » d'une ligne (code → libellé, prix)
function percArticlesListe(){
  const o = percTarif().map(a => ({code:a.code, lib:a.lib + (a.etiq ? ' ' + a.etiq : ''), prix:a.prix}));
  o.push({code:'ART0002', lib:'Frais / déclarations / transport', prix:0}); o.push({code:percRefValeur(), lib:'Valeur matière première', prix:0});
  return o;
}
window.percArticlesListe = percArticlesListe;
// Brouillon d'une facture d'export remis à jour sur les cartons ACTUELS de l'export (19/11/2026) : tant que l'export
// n'est pas expédié, des cartons s'ajoutent ou changent. Les lignes d'articles sont recalculées (prix modifié à la main
// conservé pour le même article), les lignes ajoutées à la main (frais, déclarations…) sont gardées telles quelles.
function percBrouillonSynchronise(f, x){
  if(!f || (f.statut !== 'brouillon' && f.statut !== 'emise') || !x || !Array.isArray(x.pieces)) return null;
  const L = percLignesExport(x.pieces); if(!L.lignes.length) return null;
  const anc = (f.lignes || []).filter(l => l.exp), autres = (f.lignes || []).filter(l => !l.exp), puAnc = {};
  anc.forEach(l => { puAnc[l.designation] = l; });
  // prix modifié : gardé ; quantité corrigée à la main (qteMain) : gardée ; article choisi à la main (refMain) : gardé
  const lignes = L.lignes.map(l => { const o = puAnc[l.designation]; if(!o) return l;
    const n = Object.assign({}, l); if(o.refMain && o.ref){ n.ref = o.ref; n.code = o.ref; n.refMain = true; } if(Number(o.pu) > 0) n.pu = Number(o.pu); if(o.qteMain){ n.qte = o.qte; n.qteMain = true; } if(Number(o.remise)) n.remise = o.remise; return n; }).concat(autres);
  const sig = ls => JSON.stringify(ls.map(l => [l.ref || '', l.designation, Number(l.qte) || 0, Number(l.pu) || 0, Number(l.remise) || 0]));
  const p = Object.assign({}, f.percko || {});
  const compo = PERC_COMPO.filter(([k]) => L.familles.some(fm => PERC_COMPO_FAM[fm] === k)).map(c => c[1]).join('\n');
  let change = sig(lignes) !== sig(f.lignes || []);
  if(x.colis && String(p.colis) !== String(x.colis)){ p.colis = x.colis; change = true; }
  if(x.poidsBrut && String(p.poidsBrut) !== String(x.poidsBrut)){ p.poidsBrut = x.poidsBrut; change = true; }
  // composition remise à jour avec les familles de l'export (09/12/2026), sauf si elle a été écrite à la main
  if(compo && percCompoAuto(p.composition) && String(p.composition || '') !== compo){ p.composition = compo; change = true; }
  if(lignes.some(l => !l.ref && !l.exp && String(l.designation || '').trim())) change = true;
  if(!change) return null;
  const g = percRefsAuto(Object.assign({}, f, {lignes:lignes.map(l => Object.assign({}, l)), percko:p}));
  if(percValeurEstAuto(p)){ const vm = percValeurMatiere(g); if(vm){ g.percko.valeurMatiere = vm.valeur; g.percko.valeurAuto = true; } }
  return g;
}
function percSynchroBrouillon(id, x, enregistrer){
  const l = factToutes('tek'), f = l[id], g = percBrouillonSynchronise(f, x); if(!g) return false;
  if(enregistrer){ delete g._id; l[id] = g; factEnregistrer('tek', l); }
  return g;
}
// creer : l'export est en cours et n'a encore aucune facture → son brouillon est créé tout seul.
// 19/11/2026 : la facture d'un export reçoit son NUMÉRO dès la création de l'export (brouillon numéroté : ne compte
// pas) ; elle compte dans le chiffre d'affaires quand on la VALIDE (bouton « Valider la facture ») et reste modifiable.
// Tant que l'export n'est pas expédié, brouillon ou facture validée suivent ses cartons ; à la validation « Fini » de
// l'export (final), dernière mise à jour ; ensuite, plus rien n'est touché.
function percPeutSuivre(f, final){ return f.statut === 'brouillon' || (f.statut === 'emise' && f.type !== 'avoir' && (final || (typeof percExportStatut === 'function' && percExportStatut(f.origine && f.origine.exportId) === 'cours'))); }
function percNumeroterSiBesoin(id){
  const l = factToutes('tek'), f = l[id]; if(!f || f.numero || f.type === 'avoir') return false;
  f.numero = factNumero('tek', 'facture', (f.date || getTodayISO()).slice(0, 4)); factEnregistrer('tek', l); return true;
}
window.percSynchroFactureExport = function(x, creer, final){
  if(!x || !x.exportId || typeof canEditFact !== 'function' || !canEditFact('tek')) return 0;
  const deja = percFactureDeLExport(x.exportId);
  if(!deja.length){ if(!creer) return 0; const r = percFacturerExport(x, false, true); return r && r.ok ? 1 : 0; }
  let n = 0; deja.forEach(d => { if(percNumeroterSiBesoin(d.id)) n++; if(percPeutSuivre(d.f, final) && percSynchroBrouillon(d.id, x, true)) n++; });
  return n;
};
// Poids net = poids brut − nombre de cartons (1 kg par carton), calculé (20/11/2026).
function percPoidsNet(p){ const b = Number(p && p.poidsBrut); if(!(b > 0)) return ''; return Math.round((b - (Number(p.colis) || 0)) * 100) / 100; }
// Appelée par le suivi (bouton « Facture » d'un export). x : {exportId, n, d, nat, colis, poidsBrut, pieces:[…]}
window.percFacturerExport = function(x, forcer, auto){
  if(!canEditFact('tek')) return {ok:false, message:'Votre profil ne permet pas de créer une facture TEK-TREND.'};
  const deja = percFactureDeLExport(x.exportId);
  if(deja.length && !forcer) deja.forEach(d => { percNumeroterSiBesoin(d.id); if(percPeutSuivre(d.f)) percSynchroBrouillon(d.id, x, true); });
  if(deja.length && !forcer) return {ok:false, existe:deja.map(d => ({id:d.id, numero:d.f.numero || 'brouillon', statut:d.f.statut}))};
  const L = percLignesExport(x.pieces);
  if(!L.lignes.length && !auto) return {ok:false, message:'Cet export ne contient aucune pièce à facturer.'};
  const R = percReglages(), dest = x.nat || 'NEOLYS', D = R.dest[dest] || {code:'', livraison:'', transport:''}, today = getTodayISO();
  const clients = factClients('tek'), cid = Object.keys(clients).find(k => (clients[k].nom || '').toUpperCase() === 'PERCKO') || Object.keys(clients)[0] || '';
  const jj = x.d ? x.d.slice(8, 10) + '/' + x.d.slice(5, 7) + '/' + x.d.slice(2, 4) : '';
  const compo = PERC_COMPO.filter(([k]) => L.familles.some(f => PERC_COMPO_FAM[f] === k)).map(c => c[1]).join('\n');
  const id = factCreer('tek', {clientId:cid, objet:'Export N°' + x.n + (jj ? ' du ' + jj : ''), devise:'EUR', tva:0, timbre:0, echeance:today, notes:'', lignes:L.lignes,
    origine:{type:'export', exportId:x.exportId, label:'N°' + x.n + (jj ? ' du ' + jj : '')},
    percko:{destination:dest, codeClient:D.code, livraison:D.livraison, transport:D.transport || '', colis:x.colis || '', poidsBrut:x.poidsBrut || '', poidsNet:'', valeurMatiere:'', valeurAuto:true, composition:compo}});
  percNumeroterSiBesoin(id);   // numéro donné dès la création (brouillon : ne compte pas avant validation)
  return {ok:true, id, sansPrix:L.lignes.filter(l => !l.pu).length, inconnus:L.inconnus};
};
// Données de la facture d'un export pour l'onglet « Documents » du suivi (aperçu, PDF, Excel), SANS rien enregistrer :
// la facture déjà préparée pour cet export si elle existe (avec ses modifications), sinon le calcul depuis les cartons.
// Facture d'un export, en mémoire : celle déjà préparée (émise de préférence, sinon le brouillon le plus récent), sinon calculée.
function percFactureDunExport(x){
  const deja = percFactureDeLExport(x.exportId), emises = deja.filter(d => d.f.statut === 'emise');
  if(deja.length){ const c = (emises.length ? emises : deja).sort((a, b) => String(b.f.date || '').localeCompare(String(a.f.date || '')))[0]; let f0 = factListe('tek')[c.id] || c.f; if(percPeutSuivre(f0)){ const g = percBrouillonSynchronise(f0, x); if(g) f0 = g; }
    // brouillon dont la valeur matière n'a pas été saisie : montrée calculée, comme à l'ouverture de la facture
    if(f0.statut === 'brouillon' && f0.percko && percValeurEstAuto(f0.percko)){ const vm = percValeurMatiere(f0); if(vm) return {f:Object.assign({}, f0, {percko:Object.assign({}, f0.percko, {valeurMatiere:vm.valeur})}), existe:true}; }
    return {f:f0, existe:true}; }
  const R = percReglages(), dest = x.nat || 'NEOLYS', D = R.dest[dest] || {code:'', livraison:'', transport:''};
  const L = percLignesExport(x.pieces), compo = PERC_COMPO.filter(([k]) => L.familles.some(fm => PERC_COMPO_FAM[fm] === k)).map(c => c[1]).join('\n');
  const clients = factClients('tek'), cid = Object.keys(clients).find(k => (clients[k].nom || '').toUpperCase() === 'PERCKO') || Object.keys(clients)[0] || '';
  const f = {type:'facture', numero:'', statut:'apercu', date:getTodayISO(), echeance:getTodayISO(), clientId:cid, lignes:L.lignes, tva:0, timbre:0, devise:'EUR', paiements:[],
    percko:{destination:dest, codeClient:D.code, livraison:D.livraison, transport:D.transport || '', colis:x.colis || '', poidsBrut:x.poidsBrut || '', poidsNet:'', valeurMatiere:'', valeurAuto:true, composition:compo}};
  const vm = percValeurMatiere(f); if(vm) f.percko.valeurMatiere = vm.valeur;
  return {f, existe:false};
}
// Aperçu (ou impression / PDF) de la facture d'un export, au modèle papier. mode : '' | 'imprimer' | 'pdf'
window.percApercuFactureExport = function(x, mode){
  const r = percFactureDunExport(x); if(!r.f.lignes || !r.f.lignes.length){ showToast('Aucune pièce à facturer dans cet export.'); return false; }
  percApercuModele(r.f, 'Facture ' + (r.f.numero || ('export N°' + x.n)), r.f.statut === 'emise' ? '' : r.existe ? 'BROUILLON' : 'APERÇU', mode || '');
  return true;
};
window.percApercuFacture = function(x){
  const deja = percFactureDeLExport(x.exportId).sort((a, b) => (a.f.statut === 'emise' ? 1 : 0) - (b.f.statut === 'emise' ? 1 : 0) || String(b.f.date || '').localeCompare(String(a.f.date || '')));
  const R = percReglages(), dest = x.nat || 'NEOLYS', D = R.dest[dest] || {code:'', livraison:'', transport:''}, P = factParams('tek');
  let f;
  if(deja.length) f = deja[deja.length - 1].f.statut === 'emise' ? deja[deja.length - 1].f : deja[0].f;
  if(f && percPeutSuivre(f)){ const g = percBrouillonSynchronise(f, x); if(g) f = g; }
  else {
    const L = percLignesExport(x.pieces), compo = PERC_COMPO.filter(([k]) => L.familles.some(fm => PERC_COMPO_FAM[fm] === k)).map(c => c[1]).join('\n');
    f = {numero:'', statut:'apercu', date:getTodayISO(), echeance:getTodayISO(), lignes:L.lignes, tva:0, timbre:0, devise:'EUR',
      percko:{destination:dest, codeClient:D.code, livraison:D.livraison, transport:D.transport || '', colis:x.colis || '', poidsBrut:x.poidsBrut || '', poidsNet:'', valeurMatiere:'', valeurAuto:true, composition:compo}};
    const vm = percValeurMatiere(f); if(vm) f.percko.valeurMatiere = vm.valeur;
  }
  const p = f.percko || {}, lignes = (f.lignes || []).map(l => { const q = Number(l.qte) || 0, pu = Number(l.pu) || 0, rem = Number(l.remise) || 0;
    return {ref:l.ref || '', designation:String(l.designation || ''), qte:q, pu, remise:rem, montant:Math.round(q * pu * (1 - rem / 100) * 100) / 100}; });
  const ht = Math.round(lignes.reduce((t, l) => t + l.montant, 0) * 100) / 100;
  const note = [p.valeurMatiere !== '' && p.valeurMatiere != null ? 'VALEUR MATIERE PREMIERE: ' + Number(p.valeurMatiere).toFixed(2) + ' €' : '', p.composition || '',
    [p.colis ? 'Nombre de colis: ' + p.colis : '', p.poidsBrut ? 'Poids Brut: ' + p.poidsBrut + ' KG' : '', percPoidsNet(p) !== '' ? 'Poids Net: ' + percPoidsNet(p) + ' KG' : ''].filter(Boolean).join('\n'),
    p.transport ? 'MODE DE TRANSPORT :' + p.transport : ''].filter(Boolean).join('\n').split('\n').map(t => t.trim()).filter(Boolean);
  return {existe:deja.length > 0, statut:f.statut, numero:f.numero || '', date:f.date || '', echeance:f.echeance || f.date || '', codeClient:p.codeClient || '', livraison:String(p.livraison || '').split('\n'),
    societe:{raison:P.raison && P.raison !== SOCIETES.tek.nom ? P.raison : PERC_SOCIETE.raison, adresse:String(P.adresse || PERC_SOCIETE.adresse || '').split('\n'), mf:P.mf || PERC_SOCIETE.mf, tel:P.tel || PERC_SOCIETE.tel, email:P.email || PERC_SOCIETE.email},
    lignes, note, refNote:percRefValeur(), ht, sansPrix:lignes.filter(l => !l.pu && l.qte).length};
};
// Ouvre la facture dans le module Facturation (depuis n'importe quel module).
window.percOuvrirFacture = function(id){
  activeSociete = 'tek'; activeModule = 'factures';
  if(typeof renderShell === 'function') renderShell();
  factOuvrir(id);
};

// --- Création de la facture ---
window.percChoisirCommande = () => {
  if(typeof getCmdCommandes !== 'function'){ showToast('Module Commandes indisponible'); return; }
  const l = Object.entries(getCmdCommandes()).map(([id, c]) => ({id, c, r:percReste(id)})).filter(x => x.r && x.r.total > 0)
    .sort((a, b) => (b.c.createdAt || 0) - (a.c.createdAt || 0));
  mgtModal('Facture PERCKO depuis l\'emballage', l.length
    ? `<p style="font-size:12.5px;color:var(--ink-soft);margin:0 0 10px;">Pièces emballées et pas encore facturées, par commande.</p>` + l.map(x => `<div class="session-row" style="cursor:pointer;" onclick="percCreer('${x.id}')"><div style="min-width:0;flex:1;"><b style="font-size:13.5px;">${esc(x.c.numero || x.c.lot || x.id)}</b><div style="font-size:11.5px;color:var(--ink-soft);">${esc(x.c.destination || '')}${x.c.dateReception ? ' · reçue le ' + mgtDate(x.c.dateReception) : ''}</div></div><div style="text-align:right;"><b>${x.r.total}</b> <span style="font-size:11.5px;color:var(--ink-soft);">pièces à facturer</span></div></div>`).join('')
    : '<div style="padding:14px;color:var(--ink-soft);font-size:13px;">Aucune pièce emballée à facturer. Les quantités viennent de l\'étape « Emballage » du module Commandes.</div>');
};
window.percCreer = (cmdId) => {
  const e = percReste(cmdId); if(!e) return;
  const R = percReglages(), dest = e.cmd.destination || 'NEOLYS', D = R.dest[dest] || {code:'', livraison:'', transport:''}, today = getTodayISO();
  const clients = factClients('tek'), cid = Object.keys(clients).find(k => (clients[k].nom || '').toUpperCase() === 'PERCKO') || Object.keys(clients)[0] || '';
  const lignes = e.lignes.filter(l => l.reste > 0).map(l => ({ref:l.art.code, code:l.art.code, refKey:l.art.ref, emb:true, designation:l.art.lib + (l.art.etiq ? '\n' + l.art.etiq : ''), qte:l.reste, pu:Number((l.art.prix || {})[dest]) || 0, remise:0}));
  const familles = new Set(e.lignes.filter(l => l.reste > 0).map(l => l.art.ref.split('__')[0]));
  const compo = PERC_COMPO.filter(([k]) => Array.from(familles).some(f => f.indexOf(k) === 0)).map(x => x[1]).join('\n');
  const id = factCreer('tek', {clientId:cid, objet:'Expédition ' + (e.cmd.numero || ''), devise:'EUR', tva:0, timbre:0, echeance:today, notes:'', lignes,
    origine:{type:'percko', cmdId, label:e.cmd.numero || ''},
    percko:{destination:dest, codeClient:D.code, livraison:D.livraison, transport:D.transport || '', colis:'', poidsBrut:'', poidsNet:'', valeurMatiere:'', composition:compo}});
  mgtFermer();
  const sansPrix = lignes.filter(l => !l.pu).length;
  showToast('Brouillon préparé' + (sansPrix ? ' : ' + sansPrix + ' prix à compléter' : '') + '. Ajoutez les frais puis émettez.');
  factOuvrir(id);
  if(e.orphelins.length) setTimeout(() => showToast(e.orphelins.reduce((s, o) => s + o.qte, 0) + ' pièces emballées n\'ont pas d\'article au catalogue'), 2500);
};

// --- Complément de l'écran facture : détails d'expédition, articles et frais ---
const percEditOrigine = window.renderFactEdit;
window.renderFactEdit = function(main){
  const soc = factSoc();
  // valeur matière première : recalculée tant qu'elle n'a pas été saisie à la main (brouillon)
  if(soc === 'tek'){ const l0 = factToutes('tek'), f0 = l0[factId];
    if(f0 && f0.percko && percValeurEstAuto(f0.percko) && f0.statut === 'brouillon'){ const vm = percValeurMatiere(f0); if(vm && (String(f0.percko.valeurMatiere) !== String(vm.valeur) || f0.percko.valeurAuto !== true)){ f0.percko.valeurMatiere = vm.valeur; f0.percko.valeurAuto = true; factEnregistrer('tek', l0); } } }
  const f = factToutes(soc)[factId];
  window.__devEUR = !!(f && f.devise === 'EUR');
  try { percEditOrigine(main); } finally { window.__devEUR = false; }
  if(soc === 'tek') main.querySelectorAll('div').forEach(d => { if(!d.children.length && /(dinar|euro)/i.test(d.textContent) && d.style.fontSize === '11.5px') d.remove(); });
  if(!f || !f.percko) return;
  window.__devEUR = true;
  const ed = canEditFact(soc) && (f.statut === 'brouillon' || (typeof factEstExport === 'function' && factEstExport(f))), dis = ed ? '' : 'disabled', p = f.percko, R = percReglages();
  const champ = (label, k, type, extra) => `<div style="flex:1;min-width:120px;">${mgtChamp(label, 'pk-' + k, p[k], type || 'text', `${dis} ${extra || ''} onchange="percMaj('${k}', this.value)"`)}</div>`;
  const carte = `<div class="card">
    <h3 style="margin:0 0 8px;font-size:14px;">Expédition ${esc(p.destination || '')}</h3>
    <div style="display:flex;gap:8px;flex-wrap:wrap;">${champ('N° client', 'codeClient')}${champ('Transport', 'transport', 'text', 'placeholder="ex. DDP"')}</div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;">${champ('Nombre de colis', 'colis', 'number', 'min="0"')}${champ('Poids brut (kg)', 'poidsBrut', 'number', 'min="0"')}<div style="flex:1;min-width:120px;">${mgtChamp('Poids net (kg) = brut − colis', 'pk-poidsNet', percPoidsNet(p), 'number', 'disabled title="Calculé : poids brut − nombre de cartons (1 kg par carton)"')}</div></div>
    ${champ('Valeur matière première (€)', 'valeurMatiere', 'number', 'min="0" step="0.01"')}
    ${(() => { const vm = percValeurMatiere(f), V = percValeurs(); if(!vm) return ''; const calc = `${percN(vm.pieces, 0)} pièce(s) × ${percN(V.piece, 2)} €${vm.exos ? ` + ${percN(vm.exos, 0)} exosquelette(s) × ${percN(V.exo, 2)} €` : ''} = ${percN(vm.valeur, 2)} €`;
      return `<div data-pk="valeur-calcul" style="font-size:12px;color:var(--ink-soft);margin:-4px 0 8px;">${p.valeurAuto ? 'Calculée : ' + calc : 'Saisie à la main. Calcul : ' + calc + (ed ? ` <button class="btn btn-ghost" style="padding:2px 10px;font-size:12px;" onclick="percValeurAuto()">Reprendre le calcul</button>` : '')}</div>`; })()}
    ${mgtZone('Adresse de livraison (imprimée)', 'pk-livraison', p.livraison).replace('<textarea', `<textarea ${dis} onchange="percMaj('livraison', this.value)"`)}
    ${mgtZone('Composition de matière', 'pk-composition', p.composition).replace('<textarea', `<textarea ${dis} onchange="percMaj('composition', this.value)"`)}
    ${ed ? `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px;">
      <select id="pk-add-art" class="mgt-in" style="flex:2;min-width:180px;"><option value="">+ Article du catalogue…</option>${R.catalogue.map((a, i) => `<option value="${i}">${esc(a.code + ' · ' + a.lib + ' ' + (a.etiq || ''))}</option>`).join('')}</select>
      <select id="pk-add-frais" class="mgt-in" style="flex:2;min-width:180px;"><option value="">+ Frais / déclaration…</option>${R.frais.map((x, i) => `<option value="${i}">${esc(x.lib.trim())}${x.pu ? ' (' + x.pu + ' €)' : ''}</option>`).join('')}</select>
    </div>` : ''}</div>`;
  const cartes = main.querySelectorAll('.card');
  const ligneCarte = Array.from(cartes).find(c => c.querySelector('.mgt-ligne')) || cartes[cartes.length - 1];
  if(ligneCarte) ligneCarte.insertAdjacentHTML('afterend', carte);
  window.__devEUR = false;
  const a = document.getElementById('pk-add-art'), x = document.getElementById('pk-add-frais');
  if(a) a.onchange = () => { if(a.value !== '') percAjouterArticle(+a.value); };
  if(x) x.onchange = () => { if(x.value !== '') percAjouterFrais(+x.value); };
};
window.percMaj = (k, v) => factModifier(f => { f.percko = f.percko || {}; f.percko[k] = v; if(k === 'valeurMatiere') f.percko.valeurAuto = !(Number(v) > 0) ? true : false; }, k === 'valeurMatiere' || k === 'poidsBrut' || k === 'colis');
window.percValeurAuto = () => factModifier(f => { f.percko = f.percko || {}; f.percko.valeurAuto = true; });
window.percAjouterArticle = (i) => { const a = percReglages().catalogue[i], f = factToutes('tek')[factId]; if(!a || !f) return;
  const dest = (f.percko && f.percko.destination) || 'NEOLYS';
  factModifier(f => { f.lignes.push({ref:a.code, code:a.code, refKey:a.ref, designation:a.lib + (a.etiq ? '\n' + a.etiq : ''), qte:1, pu:Number((a.prix || {})[dest]) || 0, remise:0}); }); };
window.percAjouterFrais = (i) => { const x = percReglages().frais[i]; if(!x) return;
  factModifier(f => { f.lignes.push({ref:x.code, designation:x.lib, qte:1, pu:x.pu || 0, remise:0}); }); };

// Devise, numéro et libellés propres aux factures PERCKO.
const percFmtDT = window.fmtDT;
window.fmtDT = function(n){ return (window.__devEUR || (typeof activeSociete !== 'undefined' && activeSociete === 'tek' && activeModule === 'factures')) ? percN(n, 2) + ' €' : percFmtDT(n); };
const percLigneOrigine = window.factLigne;
window.factLigne = function(id, f, toutes, avecClient){
  window.__devEUR = f.devise === 'EUR';
  try { return percLigneOrigine(id, f, toutes, avecClient); } finally { window.__devEUR = false; }
};
const percOrigineLabel = window.factOrigineLabel;
window.factOrigineLabel = function(o){ return o && o.type === 'percko' ? 'Emballage ' + (o.label || '') : o && o.type === 'export' ? 'Export ' + (o.label || '') : percOrigineLabel(o); };
const percNumero = window.factNumero;
window.factNumero = function(soc, type, annee){
  if(soc !== 'tek' || type === 'avoir') return percNumero(soc, type, annee);
  // Suite de la numérotation papier : FA26/027 après FA26/026.
  const cle = factCle('tek', 'fact_compteurs'), c = getJSON(cle, {}) || {}, t = c.FA || {}, base = annee === '2026' ? 26 : 0;
  t[annee] = Math.max(t[annee] || 0, base) + 1; c.FA = t; setJSON(cle, c);
  return 'FA' + String(annee).slice(2) + '/' + String(t[annee]).padStart(3, '0');
};
const percNavParent = window.navParent;
window.navParent = function(tab){ return tab === 'fact-catalogue' ? 'fact-liste' : percNavParent(tab); };

// --- Liste : accès rapide ---
const percListeOrigine = window.renderFactListe;
window.renderFactListe = function(main){
  percListeOrigine(main);
  const soc = factSoc(); if(soc !== 'tek' || !canEditFact(soc)) return;
  const b = document.getElementById('mgt-body'); if(!b) return;
  b.insertAdjacentHTML('afterbegin', `<div class="card fact-raccourci" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
    <div style="flex:1;min-width:200px;"><b style="font-size:14px;">Facture PERCKO</b><div style="font-size:12px;color:var(--ink-soft);">Préparée à partir des pièces emballées.</div></div>
    <button class="btn btn-primary" onclick="percChoisirCommande()">Depuis l'emballage</button>
    <button class="btn btn-ghost" onclick="nav('fact-catalogue')">Catalogue & prix</button></div>`);
};
// --- Liste : vue « Tableau » (23/11/2026), comme le classeur « Facture Percko » ---
// Une ligne par facture de l'année : numéro, mois, date, valeur, état, reste, pièces par famille
// (sous-vêtement, exosquelette, brassière), totaux en bas, export Excel. Lecture seule : un clic ouvre la facture.
let percVue = (() => { try { return localStorage.getItem('gtm_fact_vue') || 'liste'; } catch(e) { return 'liste'; } })();
let percAnnee = null;
const PERC_MOIS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
window.percVueSet = (v) => { percVue = v; try { localStorage.setItem('gtm_fact_vue', v); } catch(e) {} nav('fact-liste'); };
window.percAnneeSet = (a) => { percAnnee = a; nav('fact-liste'); };
function percPiecesFacture(f){
  const fam = {}; percTarif().forEach(a => { fam[a.code] = a.fam; });
  const r = {sv:0, exo:0, bra:0};
  (f.lignes || []).forEach(l => {
    const q = Number(l.qte) || 0, d = String(l.designation || ''), fm = fam[l.code] || fam[l.ref];
    if(!q) return;
    // Packagings et frais (11/12/2026) : ce ne sont pas des pièces, jamais comptés dans les quantités
    if(l.pack || /^PACKAGING$/i.test(String(l.ref || l.code || '')) || /PACKAGING/i.test(d)) return;
    if(fm === 'exo' || /EXOSQUELETTE/i.test(d)) r.exo += q;
    else if(fm === 'sg' || /SOUTIEN|BRASSI/i.test(d)) r.bra += q;
    else if(fm || l.exp || l.emb) r.sv += q;
  });
  return r;
}
function percTableauDonnees(annee){
  const toutes = factToutes('tek');
  const rows = Object.entries(toutes).filter(([, f]) => f && f.type !== 'avoir' && String(f.date || '').slice(0, 4) === annee)
    .sort((a, c) => { const ka = factCleNumero(a[1].numero), kc = factCleNumero(c[1].numero); return (a[1].statut === 'brouillon') - (c[1].statut === 'brouillon') || ka[0] - kc[0] || ka[1] - kc[1] || String(a[1].date).localeCompare(String(c[1].date)); })
    .map(([id, f]) => { const t = factTotaux(f, toutes), st = factStatut(f, toutes), p = percPiecesFacture(f); return {id, f, t, st, p, mois:Number(String(f.date).slice(5, 7)) - 1}; });
  const tot = rows.reduce((x, r) => { if(r.st !== 'brouillon'){ x.v += r.t.ttc; x.reste += r.t.reste; x.sv += r.p.sv; x.exo += r.p.exo; x.bra += r.p.bra; } return x; }, {v:0, reste:0, sv:0, exo:0, bra:0});
  return {rows, tot};
}
function percEntier(x){ return Math.round(Number(x) || 0).toLocaleString('fr-FR'); }
// Facture sans valeur (12/12/2026) : rien à payer, donc ni « payé » ni « non payé » : « — »
function percEtatTxt(r){ if(r.st !== 'brouillon' && r.t && r.t.ttc < 0.005) return '—'; return r.st === 'payee' ? 'payé' : r.st === 'brouillon' ? 'brouillon' : r.st === 'retard' ? 'en retard' : r.st === 'partielle' ? 'partiel' : 'non payé'; }
function percTableauHTML(annee){
  const D = percTableauDonnees(annee), n = (x) => x ? percEntier(x) : '';
  let moisPrec = -1;
  const lignes = D.rows.map(r => {
    const m = r.mois !== moisPrec ? PERC_MOIS[r.mois] || '' : ''; moisPrec = r.mois;
    const sansValeur = r.t.ttc < 0.005;
    return `<tr class="pt-${sansValeur && r.st !== 'brouillon' ? 'sansvaleur' : r.st}" onclick="factOuvrir('${r.id}')">
      <td class="pt-num">${r.f.numero ? esc(r.f.numero) : '<i>brouillon</i>'}</td><td class="pt-mois">${m}</td><td>${mgtDate(r.f.date)}</td>
      <td class="pt-n">${sansValeur ? 'Sans valeur' : fmtDT(r.t.ttc)}</td><td class="pt-etat">${percEtatTxt(r)}</td>
      <td class="pt-n">${r.t.reste > 0.005 && r.st !== 'brouillon' ? fmtDT(r.t.reste) : ''}</td>
      <td class="pt-n">${n(r.p.sv)}</td><td class="pt-n">${n(r.p.exo)}</td><td class="pt-n">${n(r.p.bra)}</td><td class="pt-n pt-tot">${n(r.p.sv + r.p.exo + r.p.bra)}</td></tr>`;
  }).join('');
  return `<div class="card pt-carte"><div class="pt-titre"><b>Factures PERCKO ${annee}</b><span>${D.rows.length} facture(s) · cliquez une ligne pour l'ouvrir</span>
      <button class="btn btn-ghost" onclick="percTableauExcel('${annee}')">📗 Excel</button></div>
    <div class="pt-scroll"><table class="pt-t"><thead><tr><th>Facture N°</th><th>Mois</th><th>Date</th><th>Valeur</th><th>État</th><th>Reste</th><th>Sous-vêtement</th><th>Exosquelette</th><th>Brassière</th><th>Total pièces</th></tr></thead>
    <tbody>${lignes || '<tr><td colspan="10" style="text-align:center;padding:18px;color:var(--ink-soft);">Aucune facture en ' + annee + '</td></tr>'}</tbody>
    <tfoot><tr><td colspan="3">Total (factures émises)</td><td class="pt-n">${fmtDT(D.tot.v)}</td><td></td><td class="pt-n">${D.tot.reste > 0.005 ? fmtDT(D.tot.reste) : ''}</td><td class="pt-n">${percEntier(D.tot.sv)}</td><td class="pt-n">${percEntier(D.tot.exo)}</td><td class="pt-n">${percEntier(D.tot.bra)}</td><td class="pt-n pt-tot">${percEntier(D.tot.sv + D.tot.exo + D.tot.bra)}</td></tr></tfoot></table></div></div>`;
}
window.percTableauExcel = async function(annee){
  try { await chargerBib('xlsx'); } catch(e) {}
  if(typeof XLSX === 'undefined'){ showToast('Bibliothèque Excel indisponible'); return; }
  const D = percTableauDonnees(annee); let mp = -1;
  const aoa = [['Facture Percko ' + annee], [], ['Facture N°', 'Mois', 'Date', 'Valeur (€)', 'État', 'Reste (€)', 'Sous-vêtement', 'Exosquelette', 'Brassière', 'Total pièces']]
    .concat(D.rows.map(r => { const m = r.mois !== mp ? PERC_MOIS[r.mois] || '' : ''; mp = r.mois; return [r.f.numero || 'brouillon', m, mgtDate(r.f.date), r.t.ttc < 0.005 ? 'Sans valeur' : Math.round(r.t.ttc * 100) / 100, percEtatTxt(r), r.t.reste > 0.005 && r.st !== 'brouillon' ? Math.round(r.t.reste * 100) / 100 : '', r.p.sv || '', r.p.exo || '', r.p.bra || '', (r.p.sv + r.p.exo + r.p.bra) || '']; }))
    .concat([['Total', '', '', Math.round(D.tot.v * 100) / 100, '', Math.round(D.tot.reste * 100) / 100, D.tot.sv, D.tot.exo, D.tot.bra, D.tot.sv + D.tot.exo + D.tot.bra]]);
  const ws = XLSX.utils.aoa_to_sheet(aoa); ws['!cols'] = [14, 11, 12, 14, 11, 13, 14, 13, 11, 13].map(w => ({wch:w})); ws['!merges'] = [{s:{r:0, c:0}, e:{r:0, c:9}}];
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Factures ' + annee);
  XLSX.writeFile(wb, 'TEK-TREND_Factures_PERCKO_' + annee + '.xlsx');
};
const percListeVue = window.renderFactListe;
window.renderFactListe = function(main){
  percListeVue(main);
  if(factSoc() !== 'tek') return;
  const b = document.getElementById('mgt-body'); if(!b) return;
  const annees = Array.from(new Set(Object.values(factToutes('tek')).map(f => String((f && f.date) || '').slice(0, 4)).filter(a => /^\d{4}$/.test(a)))).sort().reverse();
  if(!percAnnee || annees.indexOf(percAnnee) < 0) percAnnee = annees[0] || getTodayISO().slice(0, 4);
  const filt = b.querySelector('.fact-filtres');
  const barre = document.createElement('div'); barre.className = 'pt-vues';
  barre.innerHTML = `<div class="pt-seg"><button class="${percVue !== 'tableau' ? 'on' : ''}" onclick="percVueSet('liste')">☰ Liste</button><button class="${percVue === 'tableau' ? 'on' : ''}" onclick="percVueSet('tableau')">▦ Tableau</button></div>`
    + (percVue === 'tableau' && annees.length > 1 ? `<select onchange="percAnneeSet(this.value)">${annees.map(a => `<option${a === percAnnee ? ' selected' : ''}>${a}</option>`).join('')}</select>` : '');
  if(filt) b.insertBefore(barre, filt); else b.appendChild(barre);
  if(percVue !== 'tableau') return;
  if(filt) filt.style.display = 'none';
  const ligne = b.querySelector('.fact-ligne'), carteListe = ligne ? ligne.closest('.card') : null;
  if(carteListe) carteListe.style.display = 'none';
  b.querySelectorAll('.empty-state').forEach(e => { const c = e.closest('.card'); (c || e).style.display = 'none'; });
  barre.insertAdjacentHTML('afterend', percTableauHTML(percAnnee));
};
const percCssT = document.createElement('style');
percCssT.textContent = `
.pt-vues{display:flex;gap:8px;align-items:center;margin:0 0 10px;flex-wrap:wrap;}
.pt-seg{display:inline-flex;border:1px solid var(--border);border-radius:10px;overflow:hidden;background:var(--surface);}
.pt-seg button{border:none;background:none;padding:9px 16px;min-height:40px;font:inherit;font-weight:700;font-size:13.5px;color:var(--ink-soft);cursor:pointer;}
.pt-seg button.on{background:var(--accent);color:#fff;}
.pt-vues select{min-height:40px;border:1px solid var(--border);border-radius:10px;padding:0 10px;font:inherit;font-weight:700;background:var(--surface);color:var(--ink);}
.pt-carte{padding:12px !important;}
.pt-titre{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px;} .pt-titre b{font-size:16px;} .pt-titre span{flex:1;font-size:12.5px;color:var(--ink-soft);}
.pt-scroll{overflow:auto;max-height:72vh;border:1px solid var(--border);border-radius:10px;}
.pt-t{border-collapse:collapse;width:100%;font-size:13.5px;font-variant-numeric:tabular-nums;}
.pt-t th{position:sticky;top:0;z-index:2;background:#0F3D66 !important;color:#fff !important;padding:8px 10px;font-size:12px;white-space:nowrap;text-align:center;}
.pt-t td{padding:7px 10px;border-bottom:1px solid var(--border);white-space:nowrap;}
.pt-t td.pt-tot{font-weight:700;}
.pt-t tbody tr{cursor:pointer;} .pt-t tbody tr:hover td{background:var(--accent-bg) !important;}
.pt-t .pt-n{text-align:right;} .pt-t .pt-num{font-weight:800;position:sticky;left:0;background:var(--surface);z-index:1;} .pt-t th:first-child{left:0;z-index:3;}
.pt-t .pt-mois{font-weight:700;color:var(--ink-soft);} .pt-t .pt-etat{text-align:center;font-weight:700;}
.pt-t tr.pt-payee .pt-etat{color:#15803D;} .pt-t tr.pt-sansvaleur .pt-etat{color:var(--ink-soft);font-weight:400;} .pt-t tr.pt-impayee .pt-etat,.pt-t tr.pt-partielle .pt-etat{color:#B45309;} .pt-t tr.pt-retard .pt-etat{color:#B91C1C;}
.pt-t tr.pt-impayee td,.pt-t tr.pt-partielle td,.pt-t tr.pt-retard td{background:#F0FAF0;} .pt-t tr.pt-retard td{background:#FEF2F2;} .pt-t tr.pt-brouillon td{color:var(--ink-faint);font-style:italic;}
html[data-theme="dark"] .pt-t tr.pt-impayee td,html[data-theme="dark"] .pt-t tr.pt-partielle td,html[data-theme="dark"] .pt-t tr.pt-retard td{background:transparent;}
.pt-t tfoot td{position:sticky;bottom:0;background:#FFF4E5;font-weight:800;border-top:2px solid #F59E0B;}
html[data-theme="dark"] .pt-t tfoot td{background:var(--surface-2);}
@media print{.pt-vues,.pt-titre button{display:none !important;} .pt-scroll{max-height:none;overflow:visible;border:none;}}`;
document.head.appendChild(percCssT);

const percRouteur = window.renderFact;
window.renderFact = function(tab, main){ return tab === 'fact-catalogue' ? renderFactCatalogue(main) : percRouteur(tab, main); };

// --- Catalogue & prix ---
function renderFactCatalogue(main){
  const R = percReglages(), ed = canEditFact('tek');
  const b = mgtSection(main, `<span style="cursor:pointer;" onclick="nav('fact-liste')">‹</span> Catalogue & prix PERCKO`, ed ? `<button class="btn btn-primary" onclick="percSauverCatalogue()">Enregistrer</button>` : '');
  const inp = (cls, v, st) => `<input class="mgt-in ${cls}" type="number" min="0" step="0.01" value="${v || ''}" ${ed ? '' : 'disabled'} style="${st || 'width:84px;'}">`;
  b.innerHTML = `<div class="card"><p style="font-size:12.5px;color:var(--ink-soft);margin:0;">Prix unitaires HT en euros, par destination. Valeurs de départ reprises des factures FA26/025 et FA26/026 : à remplacer par la liste officielle.</p></div>
    <div class="card" style="padding:6px 10px;"><div style="display:grid;grid-template-columns:minmax(0,1fr) 84px 84px;gap:6px;font-size:11px;color:var(--ink-soft);padding:4px 0;"><div>Article</div><div>NEOLYS</div><div>ALLOGA</div></div>
      ${R.catalogue.map((a, i) => `<div class="pk-art" data-i="${i}" style="display:grid;grid-template-columns:minmax(0,1fr) 84px 84px;gap:6px;align-items:center;padding:5px 0;border-top:1px solid var(--border-soft);">
        <div style="min-width:0;"><b style="font-size:12.5px;">${esc(a.code)}</b><div style="font-size:11.5px;color:var(--ink-soft);overflow:hidden;text-overflow:ellipsis;">${esc(a.lib)} ${esc(a.etiq || '')}</div></div>
        ${inp('pk-nl', a.prix.NEOLYS, 'width:100%;')}${inp('pk-aa', a.prix.ALLOGA, 'width:100%;')}</div>`).join('')}</div>
    <div class="card" style="padding:6px 10px;" data-pk="tarif-export"><h3 style="margin:6px 0 2px;font-size:14px;">Tarif des factures d'export (liste officielle)</h3>
      <p style="font-size:12px;color:var(--ink-soft);margin:0 0 6px;">Prix unitaire HT en euros, utilisé quand la facture est créée depuis un export du suivi. Un prix vide = « prix à compléter » sur la facture.</p>
      ${percTarif().map(a => `<div class="pk-tx" data-code="${esc(a.code)}" style="display:grid;grid-template-columns:70px minmax(0,1fr) 96px;gap:8px;align-items:center;padding:5px 0;border-top:1px solid var(--border-soft);">
        <b style="font-size:12.5px;">${esc(a.code)}</b><div style="font-size:12.5px;min-width:0;">${esc(a.lib)} ${esc(a.etiq || '')}</div>${inp('pk-txp', a.prix, 'width:100%;')}</div>`).join('')}</div>
    <div class="card" data-pk="valeurs"><h3 style="margin:0 0 4px;font-size:14px;">Valeur matière première</h3>
      <p style="font-size:12px;color:var(--ink-soft);margin:0 0 8px;">Calculée sur chaque facture d'export : pièces × valeur par pièce + exosquelettes × valeur par exosquelette.</p>
      <div style="display:flex;gap:8px;"><div style="flex:1;"><label style="font-size:11px;color:var(--ink-soft);">Valeur par pièce (€)</label>${inp('pk-vp', percValeurs().piece, 'width:100%;')}</div>
      <div style="flex:1;"><label style="font-size:11px;color:var(--ink-soft);">Valeur par exosquelette (€)</label>${inp('pk-ve', percValeurs().exo, 'width:100%;')}</div>
      <div style="flex:1;"><label style="font-size:11px;color:var(--ink-soft);">Référence de la ligne</label><input class="mgt-in pk-vr" value="${esc(percRefValeur())}" ${ed ? '' : 'disabled'} style="width:100%;"></div></div></div>
    <div class="card"><h3 style="margin:0 0 8px;font-size:14px;">Destinations</h3>
      ${Object.entries(R.dest).map(([k, d]) => `<div class="pk-dest" data-k="${k}" style="margin-bottom:12px;"><b style="font-size:13px;">${esc(k)}</b>
        <div style="display:flex;gap:8px;"><div style="flex:1;"><label style="font-size:11px;color:var(--ink-soft);">N° client</label><input class="mgt-in pk-dc" value="${esc(d.code)}" ${ed ? '' : 'disabled'}></div>
        <div style="flex:1;"><label style="font-size:11px;color:var(--ink-soft);">Transport</label><input class="mgt-in pk-dt" value="${esc(d.transport || '')}" ${ed ? '' : 'disabled'}></div></div>
        <label style="font-size:11px;color:var(--ink-soft);">Adresse de livraison</label><textarea class="mgt-in pk-dl" rows="4" ${ed ? '' : 'disabled'}>${esc(d.livraison)}</textarea></div>`).join('')}</div>
    <div class="card"><h3 style="margin:0 0 4px;font-size:14px;">Frais et déclarations proposés</h3><p style="font-size:12px;color:var(--ink-soft);margin:0 0 8px;">Montant à 0 = à saisir à chaque facture.</p>
      ${R.frais.map((x, i) => `<div class="pk-frais session-row" data-i="${i}" style="gap:6px;"><input class="mgt-in pk-fl" value="${esc(x.lib)}" ${ed ? '' : 'disabled'} style="flex:1;min-width:0;"><input class="mgt-in pk-fp" type="number" min="0" step="0.01" value="${x.pu || ''}" ${ed ? '' : 'disabled'} style="width:84px;"></div>`).join('')}
      ${ed ? '<button class="btn btn-ghost" style="margin-top:8px;padding:6px 12px;font-size:12px;" onclick="percAjouterFraisType()">+ Frais</button>' : ''}</div>`;
}
window.percAjouterFraisType = () => { percSauverCatalogue(true); const R = percReglages(); R.frais.push({code:'ART0002', lib:'NOUVEAU FRAIS', pu:0}); percEnregistrer({fraisTypes:R.frais}); nav('fact-catalogue'); };
window.percSauverCatalogue = (silencieux) => {
  const R = percReglages();
  document.querySelectorAll('.pk-art').forEach(r => { const a = R.catalogue[+r.dataset.i]; if(!a) return; a.prix = {NEOLYS:parseFloat(r.querySelector('.pk-nl').value) || 0, ALLOGA:parseFloat(r.querySelector('.pk-aa').value) || 0}; });
  const dest = {};
  document.querySelectorAll('.pk-dest').forEach(r => { dest[r.dataset.k] = {code:r.querySelector('.pk-dc').value.trim(), transport:r.querySelector('.pk-dt').value.trim(), livraison:r.querySelector('.pk-dl').value}; });
  const frais = []; document.querySelectorAll('.pk-frais').forEach(r => { const lib = r.querySelector('.pk-fl').value; if(lib.trim()) frais.push({code:'ART0002', lib, pu:parseFloat(r.querySelector('.pk-fp').value) || 0}); });
  const tx = []; document.querySelectorAll('.pk-tx').forEach(r => { tx.push({code:r.dataset.code, prix:parseFloat(r.querySelector('.pk-txp').value) || 0}); });
  const vp = document.querySelector('.pk-vp'), ve = document.querySelector('.pk-ve');
  percEnregistrer(Object.assign({catalogue:R.catalogue, destinations:dest, fraisTypes:frais}, tx.length ? {tarifExport:tx} : {}, vp && ve ? {valeurPiece:parseFloat(vp.value) || 0, valeurExo:parseFloat(ve.value) || 0, refValeur:((document.querySelector('.pk-vr') || {}).value || '').trim()} : {}));
  if(!silencieux) showToast('Catalogue enregistré');
};

// --- Toute facture TEK-TREND est une facture PERCKO au modèle papier (euros, TVA 0) ---
const percCreerOrigine = window.factCreer;
window.factCreer = function(soc, data){
  data = data || {};
  if(soc === 'tek' && data.type !== 'avoir' && !data.percko){
    data = Object.assign({devise:'EUR', tva:0, timbre:0, echeance:getTodayISO(), notes:'', percko:{destination:'', codeClient:'', livraison:'', transport:'', colis:'', poidsBrut:'', poidsNet:'', valeurMatiere:'', composition:''}}, data);
  }
  return percCreerOrigine(soc, data);
};
const percNouvelleOrigine = window.factNouvelle;
window.factNouvelle = function(){
  if(factSoc() !== 'tek') return percNouvelleOrigine();
  const R = percReglages();
  mgtModal('Nouvelle facture', `<p style="font-size:12.5px;color:var(--ink-soft);margin:0 0 10px;">Destination de la livraison (reprend l'adresse et le n° client) :</p>`
    + Object.keys(R.dest).map(k => `<button class="btn btn-ghost" style="width:100%;margin-bottom:8px;" onclick="percNouvelleDest('${k}')">${esc(k)}</button>`).join('')
    + `<button class="btn btn-ghost" style="width:100%;" onclick="percNouvelleDest('')">Autre (adresse à saisir)</button>`);
};
window.percNouvelleDest = (k) => {
  const R = percReglages(), D = k ? R.dest[k] : null, cl = Object.keys(factClients('tek'));
  mgtFermer();
  factOuvrir(factCreer('tek', {clientId:cl[0] || '', lignes:[{ref:'', designation:'', qte:1, pu:0, remise:0}],
    percko:{destination:k, codeClient:D ? D.code : '', livraison:D ? D.livraison : '', transport:D ? D.transport || '' : '', colis:'', poidsBrut:'', poidsNet:'', valeurMatiere:'', composition:''}}));
};
// Les anciens brouillons TEK-TREND (sans détails d'expédition) reçoivent aussi la carte « Expédition ».
const percEditOrigine2 = window.renderFactEdit;
window.renderFactEdit = function(main){
  const f = factSoc() === 'tek' ? factToutes('tek')[factId] : null;
  if(f && !f.percko && f.type !== 'avoir' && f.statut === 'brouillon'){
    const l = factToutes('tek'); l[factId].percko = {destination:'', codeClient:'', livraison:'', transport:'', colis:'', poidsBrut:'', poidsNet:'', valeurMatiere:'', composition:''}; factEnregistrer('tek', l);
  }
  return percEditOrigine2(main);
};

// --- Impression au modèle TEK-TREND (en-tête, cadre du tableau et bas de page identiques aux factures papier) ---
const percImprimerOrigine = window.factImprimer;
window.factImprimer = function(id, relance){
  const soc = factSoc(), f = factListe(soc)[id];
  if(relance || soc !== 'tek' || !f) return percImprimerOrigine(id, relance);
  // aperçu dans l'application (plus de fenêtre séparée, souvent bloquée) : Imprimer ou PDF depuis la barre du haut
  percApercuModele(f, (f.type === 'avoir' ? 'Avoir ' : 'Facture ') + (f.numero || 'brouillon'));
};
// Page(s) A4 au modèle papier TEK-TREND. marque : texte en filigrane (« BROUILLON », « APERÇU ») ou '' ; auto : lance l'impression.
function percFactureModeleHtml(f, auto, marque){
  const P = factParams('tek'), eur = true, d = 2;
  const S = {raison:P.raison && P.raison !== SOCIETES.tek.nom ? P.raison : PERC_SOCIETE.raison, adresse:P.adresse || PERC_SOCIETE.adresse, mf:P.mf || PERC_SOCIETE.mf, tel:P.tel || PERC_SOCIETE.tel, email:P.email || PERC_SOCIETE.email};
  const p = f.percko || {}, t = factTotaux(f), nl = (x) => esc(x || '').replace(/\n/g, '<br>');
  const cli = f.statut === 'emise' && f.client ? f.client : (factClients('tek')[f.clientId] || {nom:''});
  const livraison = p.livraison || [cli.nom, cli.adresse].filter(Boolean).join('\n');
  const rows = (f.lignes || []).map(l => `<tr><td>${esc(l.ref || '')}</td><td>${nl(l.designation)}</td><td class="n">${percN(l.qte, 3)}</td><td class="n">${percN(l.pu, d)}&nbsp;€</td><td class="n">${l.remise ? percN(l.remise, 2) + '&nbsp;%' : ''}</td><td class="n">${l.remise ? percN(Number(l.qte) * Number(l.pu) * Number(l.remise) / 100, d) + '&nbsp;€' : ''}</td><td class="n">${percN(factMontantLigne(l), d)}&nbsp;€</td><td class="c">0</td></tr>`);
  const note = [p.valeurMatiere !== '' && p.valeurMatiere != null ? 'VALEUR MATIERE PREMIERE: ' + Number(p.valeurMatiere).toFixed(2) + ' €' : '', p.composition ? '\n' + p.composition : '',
    (p.colis !== '' && p.colis != null) || (p.poidsBrut !== '' && p.poidsBrut != null) ? '\n' + [p.colis ? 'Nombre de colis: ' + p.colis : '', p.poidsBrut ? 'Poids Brut: ' + p.poidsBrut + ' KG' : '', percPoidsNet(p) !== '' ? 'Poids Net: ' + percPoidsNet(p) + ' KG' : ''].filter(Boolean).join('\n') : '',
    // comme sur la facture papier : le mode de transport est dans le même bloc, après deux lignes vides
    p.transport ? '\n\n\nMODE DE TRANSPORT :' + p.transport : ''].filter(Boolean).join('\n');
  if(note) rows.push(`<tr><td>${esc(percRefValeur())}</td><td class="note">${nl(note.replace(/^\n+/, ''))}</td><td></td><td></td><td></td><td></td><td></td><td class="c">0</td></tr>`);
  const ent = `<div class="soc"><b>${esc(S.raison)}</b><b>${esc(S.adresse.split('\n')[0] || '')}</b><b>MF :${esc(S.mf)}</b><b>${esc(S.email)}</b><b>${esc(S.adresse.split('\n').slice(1).join(' '))}</b><span>Tél &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;: &nbsp;&nbsp;&nbsp;${esc(S.tel)}</span></div>
    <div class="b3"><div><span>${f.type === 'avoir' ? 'Avoir N°' : 'Facture N°'}</span><b>${esc(f.numero || 'BROUILLON')}</b></div><div><span>Date</span><b>${mgtDate(f.date)}</b></div><div><span>Client</span><b>${esc(p.codeClient || '')}</b></div></div>
    <div class="adr"><i></i><i></i><i></i><i></i><b>${nl(livraison)}</b></div>`;
  // 20/11/2026 : unité (€) sur les prix unitaires, les montants et les totaux
  const e2 = (x) => percN(x, d), e2u = (x) => e2(x) + '&nbsp;€', unite = 'Euros';
  const pied = `<div class="p1"><table class="code"><tr><th>Code</th><th>Base HT</th><th>Taux TVA</th><th>Montant TVA</th></tr><tr><td>0</td><td class="n">${e2u(t.ht)}</td><td></td><td></td></tr></table>
    <div class="tot"><div><span>Total HT</span><em>${e2u(t.ht)}</em></div><div><span><b>Net HT</b></span><em><b>${e2u(t.ht)}</b></em></div><div><span>Total TVA</span><em>${t.tva ? e2u(t.tva) : ''}</em></div><div><span>Total TTC</span><em>${e2u(t.ttc)}</em></div><div class="np"><span><b>NET A PAYER</b></span><em><b>${e2u(t.ttc)}</b></em></div></div></div>
    <div class="pay">Facture payable le ${mgtDate(f.echeance || f.date)} pour la somme de ${e2(t.ttc)} ${unite}.</div>
    <div class="legal">Pénalités de retard (taux annuel) : 8,00% - Escompte pour paiement anticipé (taux mensuel) : 1,50%<br><br><b>RESERVE DE PROPRIETE :</b> Nous nous réservons la propriété des marchandises jusqu'au paiement du prix par l'acheteur. Notre droit de revendication porte aussi bien sur les marchandises que sur leur prix si elles ont déjà été revendues (Loi du 12 mai 1980).</div>`;
  const thead = `<thead><tr><th style="width:12.5%;">Référence</th><th style="width:27%;">Désignation</th><th style="width:8%;">Quantité</th><th style="width:12%;">P.U. HT</th><th style="width:8%;">% REM</th><th style="width:12%;">Remise HT</th><th style="width:14.5%;">Montant HT</th><th style="width:6%;">TVA</th></tr></thead>`;
  const css = `@page{size:A4;margin:0} *{box-sizing:border-box} html,body{margin:0;padding:0;background:#fff} body{font:11.5px Arial,Helvetica,sans-serif;color:#000;-webkit-print-color-adjust:exact;print-color-adjust:exact;}
    .pg{position:relative;width:210mm;height:296.5mm;overflow:hidden;page-break-after:always;} .pg:last-child{page-break-after:auto;}
    .ent{position:absolute;left:8mm;top:7mm;width:194mm;height:80mm;} .soc{position:absolute;left:0;top:0;width:88mm;height:72mm;background:linear-gradient(#efefef,#f9f9f9 80%,#fff);padding:1mm 1.5mm;line-height:6.4mm;} .soc b,.soc span{display:block;font-size:11.5px;} .soc span{font-size:11.5px;}
    .b3{position:absolute;left:92mm;top:0;width:102mm;display:flex;gap:2.4mm;} .b3>div{flex:1;border:1.4px solid #000;border-radius:7px;text-align:center;height:13mm;overflow:hidden;} .b3 span{display:block;background:#efefef;font-weight:bold;border-bottom:1.4px solid #000;padding:1.3mm 0;font-size:12px;} .b3 b{display:block;padding:1.5mm 0;font-size:11.5px;}
    .adr{position:absolute;left:92mm;top:40mm;width:96mm;height:40mm;padding:3.5mm 4mm;line-height:6.4mm;} .adr b{font-size:11.5px;} .adr i{position:absolute;width:5mm;height:5mm;border:1.5px solid #000;} .adr i:nth-child(1){top:0;left:0;border-right:0;border-bottom:0} .adr i:nth-child(2){top:0;right:0;border-left:0;border-bottom:0} .adr i:nth-child(3){bottom:0;left:0;border-right:0;border-top:0} .adr i:nth-child(4){bottom:0;right:0;border-left:0;border-top:0}
    .cadre{position:absolute;left:8mm;top:88mm;width:194mm;border:1.4px solid #000;border-radius:7px;overflow:hidden;} table.l{width:100%;height:100%;border-collapse:collapse;table-layout:fixed;} table.l th{background:#efefef;border-bottom:1.4px solid #000;border-left:1.4px solid #000;padding:1.4mm 1mm;font-size:12px;height:6.5mm;} table.l th:first-child{border-left:0}
    table.l td{border-left:1.4px solid #000;padding:.4mm 1.3mm;vertical-align:top;font-size:12px;line-height:3.7mm;} table.l td:first-child{border-left:0} table.l td.n{text-align:right;white-space:nowrap} table.l td.c{text-align:center} table.l tr.fill td{height:auto} table.l tr.fill{height:100%}
    .bas{position:absolute;left:8mm;top:205mm;width:194mm;} .p1{display:flex;justify-content:space-between;align-items:flex-start;} table.code{border-collapse:separate;border-spacing:0;border:1.4px solid #000;border-radius:6px;overflow:hidden;width:86mm;} table.code th{background:#efefef;border-left:1.4px solid #000;border-bottom:1.4px solid #000;padding:1.2mm;font-size:12px;} table.code td{border-left:1.4px solid #000;padding:1.2mm;font-size:12px;height:6mm;} table.code th:first-child,table.code td:first-child{border-left:0;text-align:center} table.code td.n{text-align:right}
    .tot{width:88mm;border:1.4px solid #000;border-radius:6px;overflow:hidden;} .tot div{display:flex;border-top:1px solid #000;} .tot div:first-child{border-top:0} .tot span{flex:0 0 48%;background:#efefef;padding:1.5mm;font-size:12px;} .tot em{flex:1;font-style:normal;text-align:right;padding:1.5mm 1mm;font-size:12px;} .tot .np{border-top:1.4px solid #000}
    .pay{margin-top:20mm;font-size:12px;letter-spacing:.2px;} .legal{margin-top:12mm;font-size:7.5px;line-height:1.35;width:190mm;overflow-wrap:break-word;} table.l td.note{font-size:10.5px;line-height:3.5mm;} .brouillon{position:absolute;top:120mm;left:0;right:0;text-align:center;font-size:90px;color:rgba(200,0,0,.12);transform:rotate(-25deg);pointer-events:none;z-index:5}
    #mesure{position:absolute;left:-9999px;top:0;width:194mm;visibility:hidden}`;
  const filigrane = marque !== undefined ? marque : (f.statut !== 'emise' ? 'BROUILLON' : '');
  const donnees = JSON.stringify({rows, ent, pied, thead, brouillon:!!filigrane, marque:filigrane, auto:!!auto}).replace(/</g, '\\u003c');
  const script = `(function(){
    var D=${donnees}, mm=96/25.4, capN=(275-88-6.5)*mm, capF=(203-88-6.5)*mm, i, h=[];
    var m=document.getElementById('mesure'); m.innerHTML='<div class="cadre" style="position:static;"><table class="l">'+D.thead+'<tbody>'+D.rows.join('')+'</tbody></table></div>';
    var trs=m.querySelectorAll('tbody tr'); for(i=0;i<trs.length;i++) h.push(trs[i].getBoundingClientRect().height);
    var pages=[[]], cur=0, k;
    for(i=0;i<D.rows.length;i++){ if(cur+h[i]>capN && pages[pages.length-1].length){ pages.push([]); cur=0; } pages[pages.length-1].push(i); cur+=h[i]; }
    var last=pages[pages.length-1], tot=last.reduce(function(s,j){return s+h[j];},0);
    if(tot>capF){ var j=last.pop(); if(!last.length) pages.pop(); pages.push([j]); }
    var out=''; pages.forEach(function(pg,n){ var fin=n===pages.length-1, bas=fin?203:275;
      out+='<div class="pg">'+(D.brouillon?'<div class="brouillon">'+D.marque+'</div>':'')+'<div class="ent">'+D.ent+'</div><div class="cadre" style="height:'+(bas-88)+'mm;"><table class="l">'+D.thead+'<tbody>'+pg.map(function(j){return D.rows[j];}).join('')+'<tr class="fill"><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td></tr></tbody></table></div>'+(fin?'<div class="bas">'+D.pied+'</div>':'')+'</div>'; });
    document.body.insertAdjacentHTML('beforeend', out); m.remove(); if(D.auto) setTimeout(function(){window.print();}, 250);
  })();`;
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${esc(f.numero || 'Brouillon')}</title><style>${css}</style></head><body><div id="mesure"></div><script>${script}<\/script></body></html>`;
}
// Aperçu plein écran d'une facture au modèle papier (dans l'application), avec impression / enregistrement en PDF.
function percApercuModele(f, titre, marque, imprimerTout){
  const ancien = document.getElementById('pk-fact-apercu'); if(ancien) ancien.remove();
  const ov = document.createElement('div'); ov.id = 'pk-fact-apercu'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'Aperçu de la facture');
  ov.setAttribute('style', 'position:fixed;left:0;top:0;right:0;bottom:0;z-index:2147483000;display:flex;flex-direction:column;background:#525659;font-family:system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif');
  const bar = document.createElement('div'); bar.setAttribute('style', 'display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:8px 12px;background:#1F3864;color:#fff;box-shadow:0 2px 6px rgba(0,0,0,.3)');
  const t = document.createElement('div'); t.textContent = '👁 ' + titre + ' · A4 portrait'; t.setAttribute('style', 'flex:1 1 200px;min-width:0;font-weight:700;font-size:15px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap'); bar.appendChild(t);
  const fr = document.createElement('iframe'); fr.title = 'Aperçu de la facture'; fr.setAttribute('style', 'flex:1;width:100%;border:0;background:#525659');
  let zoom = 1, ajuste = true;
  const appliquer = () => { try { const b = fr.contentDocument && fr.contentDocument.body; if(!b) return; if(ajuste) zoom = Math.max(0.3, Math.min(3, (fr.clientWidth - 40) / (210 * 96 / 25.4))); b.style.zoom = String(zoom); } catch(e) {} };
  const retirer = () => { ov.remove(); document.removeEventListener('keydown', clavier); window.removeEventListener('resize', appliquer); };
  const fermer = typeof gtmFenetreRetour === 'function' ? gtmFenetreRetour(retirer) : retirer;   // le bouton « retour » du téléphone ferme l'aperçu
  const clavier = (ev) => { if(ev.key === 'Escape') fermer(); };
  const imprimer = () => { try { const b = fr.contentDocument.body, z = b.style.zoom; b.style.zoom = '1'; fr.contentWindow.focus(); fr.contentWindow.print(); b.style.zoom = z; } catch(e) { showToast('Impression impossible ici'); } };
  const bouton = (txt, aide, fn, fort) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = txt; b.title = aide; b.setAttribute('data-ap', aide);
    b.setAttribute('style', 'border:0;border-radius:10px;padding:8px 14px;min-height:40px;font:inherit;font-size:15px;font-weight:700;cursor:pointer;' + (fort ? 'background:#fff;color:#1F3864' : 'background:rgba(255,255,255,.16);color:#fff'));
    b.addEventListener('click', fn); bar.appendChild(b); return b; };
  bouton('🖨 Imprimer', 'Imprimer', imprimer, true);
  bouton('📕 PDF', 'Enregistrer en PDF', () => { showToast('Dans la fenêtre d\'impression, choisissez « Enregistrer au format PDF » comme imprimante.'); setTimeout(imprimer, 600); });
  bouton('−', 'Réduire', () => { ajuste = false; zoom = Math.max(0.3, zoom / 1.2); appliquer(); });
  bouton('↔ Ajuster', 'Ajuster à l\'écran', () => { ajuste = true; appliquer(); });
  bouton('+', 'Agrandir', () => { ajuste = false; zoom = Math.min(3, zoom * 1.2); appliquer(); });
  bouton('✕ Fermer', 'Fermer', fermer);
  ov.appendChild(bar); ov.appendChild(fr); document.body.appendChild(ov);
  ov.tabIndex = -1; try { ov.focus(); } catch(e) {}
  fr.addEventListener('load', () => { try { const st = fr.contentDocument.createElement('style'); st.textContent = '@media screen{html{background:#525659}body{background:transparent!important;width:210mm;margin:0 auto}.pg{background:#fff;margin:14px auto;box-shadow:0 2px 10px rgba(0,0,0,.45)}}'; fr.contentDocument.head.appendChild(st); } catch(e) {} setTimeout(appliquer, 60); if(imprimerTout) setTimeout(imprimerTout === 'pdf' ? () => bar.querySelector('[data-ap="Enregistrer en PDF"]').click() : imprimer, 500); });
  document.addEventListener('keydown', clavier); window.addEventListener('resize', appliquer);
  fr.srcdoc = percFactureModeleHtml(f, false, marque);
}

// TEK-TREND facture en euros : on remplace les libellés « DT » des écrans de facturation.
const percListe2 = window.renderFactListe;
window.renderFactListe = function(main){
  percListe2(main);
  if(factSoc() === 'tek') document.querySelectorAll('#mgt-body .kpi-mini div').forEach(d => { if(!d.children.length) d.textContent = d.textContent.replace(/^DT /, '€ ').replace(' DT', ' €'); });
};
const percPaiement = window.factFormPaiement;
window.factFormPaiement = function(id){ percPaiement(id); if(factSoc() === 'tek'){ const l = document.querySelector('#fp-montant'); if(l && l.previousElementSibling) l.previousElementSibling.textContent = 'Montant (€)'; } };

// TEK-TREND : ni TVA, ni timbre, ni remise.
const percMontantLigne = window.factMontantLigne;
window.factMontantLigne = function(l){ return (typeof activeSociete !== 'undefined' && activeSociete === 'tek') ? (Number(l.qte) || 0) * (Number(l.pu) || 0) : percMontantLigne(l); };
const percTotaux = window.factTotaux;
window.factTotaux = function(f, toutes){
  if((typeof activeSociete !== 'undefined' && activeSociete === 'tek') || f.percko || f.devise === 'EUR'){
    const g = Object.assign({}, f, {tva:0, timbre:0, lignes:(f.lignes || []).map(l => Object.assign({}, l, {remise:0}))});
    return percTotaux(g, toutes);
  }
  return percTotaux(f, toutes);
};
