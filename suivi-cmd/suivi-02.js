"use strict";
var SZ = ["XS","S","M","L","XL","XXL","XXXL","H1.P1","H1.P2","H1.P3","H1.P4","H2.P2","H2.P3","H2.P4","TU"];   /* TU = taille unique (exosquelette) ; H1.P1 … H2.P4 : tailles des sous-vêtements SV */
/* Parcours : 1 Commande reçue · 2 Commande prête (validée) · puis 9 étapes avec quantités (cumul de pièces ayant atteint l'étape) */
var STAGES = [["cp","Coupée"],["gadh","Envoyée à la GADH"],["asm","En assemblage (GADH)"],["ret","Retour GADH, en confection"],["ctl","Contrôle"],["emb","Emballée, prête à expédier"],["exp","Expédiée"]];
/* « Emballage » et « Prêt à expédier » ne font qu'une étape (12/11/2026), de même que « Retour TEK-TREND » et « En confection »
   (13/11/2026 : les pièces revenues de la GADH partent directement en confection). Les anciens passages « pret » et « conf »
   restent dans les données, sans effet. */
var STG_KEYS = STAGES.map(function(x){ return x[0]; });
var STAGE_SHORT = {cp:"Coupe", gadh:"GADH", asm:"Assemb.", ret:"Confection", ctl:"Contrôle", emb:"Emballée", exp:"Expéd."};
var STAGE_HELP = {cp:"Quantités coupées par le centre de coupe (partielle ou complète). La coupe peut dépasser la commande (marge).", gadh:"Quantités coupées envoyées à la GADH.", asm:"Pièces reçues et lancées en assemblage à la GADH.", ret:"Pièces assemblées revenues de la GADH : elles partent directement en confection (retour partiel possible).", ctl:"Pièces passées au contrôle.", emb:"Pièces emballées, prêtes à expédier (partiel ou complet).", exp:"Pièces expédiées au client PERCKO (partiel ou complet)."};
var STAGE_STATUS = ["Commande coupée","Envoyée à la GADH","Assemblage à la GADH","Retour GADH, en confection","Contrôle","Emballée, prête à expédier","Expédiée"];
var STATE_NAMES = ["À couper","Coupées","Envoyées à la GADH","En assemblage (GADH)","En confection (revenues de la GADH)","Contrôlées conformes","Emballées, prêtes à expédier","Expédiées"];
var STATE_COL = ["#9aa6ba","#d9a400","#e07b39","#b5651d","#2a6f97","#5b8def","#7d5ba6","#0f5132"];
/* état actuel d'une ligne : chaque pièce est dans l'état de la dernière étape atteinte */
function stateVals(cut, s, n){
  n = n || {};
  var v = [Math.max(0, cut - (s.cp || 0) - (n.cp || 0))];
  for (var i = 0; i < STG_KEYS.length; i++){ var a = s[STG_KEYS[i]] || 0, b = i + 1 < STG_KEYS.length ? (s[STG_KEYS[i+1]] || 0) + (n[STG_KEYS[i+1]] || 0) : 0; v.push(Math.max(0, a - b)); }
  return v;
}
/* 2e choix (20/11/2026) : les pièces restantes d'une étape peuvent passer en 2e choix, taille par taille. Elles sont
   enregistrées comme un mouvement NC marqué ch2 (elles quittent le flux comme des NC) et RETIRÉES DE LA COMMANDE :
   la quantité commandée utile = commandée − 2e choix (reste à produire, avancement, cartons d'export). L'ordre de coupe
   (déjà fait) ne change pas. Annulable : le mouvement est supprimé. */
function ch2Totals(){ var t = {}; S.moves.forEach(function(m){ if (!m.ch2 || !m.nc) return; t[m.lineId] = (t[m.lineId] || 0) + m.nc; }); return t; }
function qteCmd(l, c2){ var c = c2 ? (c2[l.id] || 0) : (ch2Totals()[l.id] || 0); return Math.max(0, (l.qty || 0) - c); }
function ncTotals(){ var t = {}; S.moves.forEach(function(m){ if (!m.nc) return; (t[m.lineId] = t[m.lineId] || {})[m.stage] = ((t[m.lineId] || {})[m.stage] || 0) + m.nc; }); return t; }
function lotReady(lot){ var i = S.lots[lot]; if (i && i.ready) return true; if (i) return false; return S.lines.some(function(l){ return l.lot === lot; }) && S.moves.length > 0; }
function ensureLot(lot){ if (!S.lots[lot]) S.lots[lot] = {received:today(), ready:""}; }
/* mois de la commande : lu dans le lot (PK202611-1 = novembre 2026), ou choisi dans la commande (S.lots[lot].mois) */
function lotMonthAuto(lot){ var m = /(\d{4})(\d{2})/.exec(String(lot || "")); if (m && +m[2] >= 1 && +m[2] <= 12) return {y:+m[1], m:+m[2]}; return null; }
function lotMonth(lot){
  var a = lotMonthAuto(lot), o = typeof S !== "undefined" && S.lots && S.lots[lot] ? +S.lots[lot].mois : 0;
  if (o >= 1 && o <= 12){ var y = a ? a.y : ((typeof S !== "undefined" ? S.lines.filter(function(l){ return l.lot === lot; })[0] : null) || {}).year || new Date().getFullYear(); return {y:y, m:o, choisi:true}; }
  return a;
}
/* numéro de la commande dans le mois : PK202611-1 → « 1 » */
function lotSuffixe(lot){ var m = /\d{6}\s*-\s*([A-Za-z0-9]+)\s*$/.exec(String(lot || "")); return m ? m[1] : ""; }
/* « NOVEMBRE -1 » : en-tête des fiches de commande */
function libelleCommande(lot){ var lm = lotMonth(lot); if (!lm) return ""; var x = lotSuffixe(lot); return MOIS[lm.m - 1] + (x ? " -" + x : ""); }
var S = {lines:[], moves:[], rules:[], nomen:[], stock:{}, lots:{}, alertes:{proche:3, bloque:7}, motifs:[], colis:{}, colleU:"g", cartons:{}, stk:[], exports:[]};
/* ---------- application groupe (cadre) ---------- */
function hostStore(){ try { return (window.parent && window.parent !== window && window.parent.grpSuiviStore) || null; } catch (e) { return null; } }
var HOST = hostStore();
var VUE = (/[?&]vue=gadh\b/.test(location.search) || (HOST && HOST.vue() === "gadh")) ? "gadh" : "tek";
/* profil « Retours GADH » (06/12/2026) : seulement la fiche des retours (pièces assemblées + NC), comme la commande Excel */
var RETOURS = VUE === "gadh" && !!(HOST && typeof HOST.retoursSeul === "function" && HOST.retoursSeul());
/* fond du module TEK-TREND : photo de l'atelier (23/11/2026) */
if (VUE === "tek") document.documentElement.classList.add("fond-tek");
var GADH_STG = ["ret"];
var PC = window.innerWidth >= 800;   /* grand écran : tableaux plus lisibles (comme la version PC .exe) */
var dirty = false;
var ui = {tab:"dash", lot:"", client:"*"};
var dbh = null, storageMode = "memoire";
var lastSaved = {}, saveTimer = null, saving = Promise.resolve();
var uid = 0;
function nid(p){ uid++; return p + Date.now().toString(36) + uid.toString(36) + Math.floor(Math.random()*1296).toString(36); }

/* ---------- utilitaires ---------- */
function cleanTxt(s){ return String(s == null ? "" : s).replace(/ /g," ").replace(/\t/g," ").replace(/\s+/g," ").trim(); }
function normSize(s){ s = cleanTxt(s).toUpperCase(); if (s === "3XL") return "XXXL"; if (s === "2XL") return "XXL"; var h = /^H\s*(\d)\s*[.\- ]?\s*P\s*(\d)$/.exec(s); if (h) return "H" + h[1] + ".P" + h[2]; return s; }
function refP(lib,size){ return cleanTxt(lib).replace(/ /g,"-") + "_" + normSize(size); }
function sizeIdx(s){ var i = SZ.indexOf(s); return i < 0 ? 99 : i; }
function num(v){ var n = parseInt(v,10); return isNaN(n) ? 0 : n; }
function r2(x){ return Math.round(x*100)/100; }
/* stock (23/12/2026) : calculs gardés à 4 décimales, arrondi final selon l'unité (kg, litre : 3 ; autres : 2) */
function r4(x){ return Math.round((+x || 0)*10000)/10000; }
function rU(ref, q){ return /^(kg|kilo|l$|litre)/i.test(artUnite(ref)) ? Math.round((+q || 0)*1000)/1000 : r2(+q || 0); }
/* formateurs de nombres réutilisés (en créer un à chaque appel ralentit les grands tableaux) */
var FMT_NF = {};
function fmtNF(d){ d = d || 0; return FMT_NF[d] || (FMT_NF[d] = new Intl.NumberFormat("fr-FR", {minimumFractionDigits:d, maximumFractionDigits:d})); }
function fmt(n,d){ if (n === null || n === undefined || n === "") return ""; return fmtNF(d).format(Number(n)); }
function today(){ var d = new Date(); return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); }
function el(tag, props){
  var e = document.createElement(tag);
  if (props) Object.keys(props).forEach(function(k){
    var v = props[k];
    if (k === "class") e.className = v; else if (k === "text") e.textContent = v;
    else if (k.slice(0,2) === "on") e.addEventListener(k.slice(2), v);
    else if (k === "value") e.value = v; else e.setAttribute(k, v);
  });
  for (var i = 2; i < arguments.length; i++){ var c = arguments[i]; if (c == null) continue;
    if (Array.isArray(c)) c.forEach(function(x){ if (x != null) e.appendChild(typeof x === "object" ? x : document.createTextNode(String(x))); });
    else e.appendChild(typeof c === "object" ? c : document.createTextNode(String(c))); }
  return e;
}
var toastT;
function toast(t){ var x = document.getElementById("toast"); x.textContent = t; x.className = "on"; clearTimeout(toastT); toastT = setTimeout(function(){ x.className = ""; }, 2800); }
function sortedUnique(a){ return Array.from(new Set(a)).sort(); }

/* ---------- données ---------- */
/* nomenclature par libellé + taille. Avec un lot : le tissu 1 « figé » pour cette commande (S.lots[lot].tissus = {libellé: tissu})
   remplace celui de la nomenclature — une commande déjà coupée garde son tissu quand le tissu du modèle change ensuite. */
function nomIndex(lot){
  var m = {}, fige = lot ? ((S.lots[lot] || {}).tissus || null) : null, cf = typeof coefFige === "function" ? coefFige(lot) : null, src = S.nomen;
  if (cf){ var vus = {}; src = cf.nomen.map(function(a){ vus[a[1]] = 1; return {model:a[0], lib:a[1], size:a[2], t1:a[3], t2:a[4], cc:a[5], ca:a[6], ca2:a[7], colle:a[8] || 0}; }).concat(S.nomen.filter(function(n){ return !vus[n.lib]; })); }
  src.forEach(function(n){ var x = n; if (fige && fige[n.lib] && fige[n.lib] !== n.t1){ x = {}; for (var k in n) x[k] = n[k]; x.t1 = fige[n.lib]; } m[refP(n.lib,n.size)] = x; });
  return m;
}
/* Gilet noir (homme et femme) : tissu « Renew Cult Noir » pour la coupe (PROGES) et l'assemblage (GADH), à partir du 13/11/2026.
   Les commandes dont des gilets sont déjà coupés gardent leur tissu d'avant (Caresse Noir). Appliqué une seule fois. */
var GILET_RENEW = {libs:["Gilet homme noir", "Gilet femme noir"], tissu:"Renew Cult Noir"};
function giletRenewCult(){
  S.ajouts = S.ajouts || {};
  if (S.ajouts.giletRenewCult20261113 || VUE === "gadh" || lectureSeule()) return false;
  var libs = {}, avant = {}, coupe = {}, parId = {}, figes = [];
  GILET_RENEW.libs.forEach(function(l){ libs[l] = 1; });
  S.nomen.forEach(function(n){ if (libs[n.lib] && !avant[n.lib]) avant[n.lib] = n.t1; });
  /* rien à faire si le gilet n'existe pas ou est déjà dans ce tissu (données pas encore chargées, installation neuve) */
  if (!Object.keys(avant).some(function(l){ return avant[l] !== GILET_RENEW.tissu; })) return false;
  S.lines.forEach(function(l){ if (libs[l.lib]) parId[l.id] = l; });
  S.moves.forEach(function(m){ var l = parId[m.lineId]; if (l && m.stage === "cp") coupe[l.lot + "|" + l.lib] = (coupe[l.lot + "|" + l.lib] || 0) + (m.qty || 0); });
  Object.keys(coupe).forEach(function(k){ if (coupe[k] <= 0) return; var a = k.split("|"), lot = a[0], lib = a[1]; if (!avant[lib] || avant[lib] === GILET_RENEW.tissu) return;
    ensureLot(lot); var t = S.lots[lot].tissus = S.lots[lot].tissus || {}; if (!t[lib]){ t[lib] = avant[lib]; if (figes.indexOf(lot) < 0) figes.push(lot); } });
  S.nomen.forEach(function(n){ if (libs[n.lib]) n.t1 = GILET_RENEW.tissu; });
  S.ajouts.giletRenewCult20261113 = today();
  try { assurerTissus(); bomJournal("Gilet noir (homme, femme) : tissu « " + GILET_RENEW.tissu + " » pour la coupe et l'assemblage" + (figes.length ? " ; commande(s) déjà coupée(s) gardée(s) en tissu d'avant : " + figes.sort().join(", ") : "")); } catch (e) {}
  return true;
}
function libOrder(){
  /* ordre demandé (ordre-modeles.js), puis ordre de la nomenclature pour les autres (24/11/2026) */
  var m = {}, k = 0, vus = {}; S.nomen.forEach(function(n){ if (!(n.lib in vus)) vus[n.lib] = k++; });
  S.lines.forEach(function(l){ if (!(l.lib in vus)) vus[l.lib] = k++; });
  Object.keys(vus).forEach(function(lib){ m[lib] = rangLibelle(lib) * 1000 + vus[lib]; }); return m; }
function modelOf(lib){ lib = libBase(lib); for (var i = 0; i < S.nomen.length; i++) if (S.nomen[i].lib === lib) return S.nomen[i].model; return ""; }
function libList(){ var seen = {}, out = []; S.nomen.forEach(function(n){ if (!seen[n.lib]){ seen[n.lib] = {lib:n.lib, model:n.model, sizes:[]}; out.push(seen[n.lib]); } seen[n.lib].sizes.push(n.size); }); return out; }
/* quantité à couper = commande + marge. 0 pièce commandée : rien à couper, donc pas de marge (23/12/2026).
   Avec un lot validé, les marges figées à la validation sont utilisées. */
function cutQty(q, model, lot){
  if (!(+q > 0)) return 0;
  var r = null, i, c = lot && typeof coefFige === "function" ? coefFige(lot) : null, R = c && c.rules && c.rules.length ? c.rules : S.rules;
  for (i = 0; i < R.length; i++) if (String(R[i].model).toLowerCase() === String(model).toLowerCase()){ r = R[i]; break; }
  if (!r) for (i = 0; i < R.length; i++) if (R[i].model === "*") r = R[i];
  if (!r) return q;
  if (q < r.s1) return q + r.m1;
  if (q < r.s2) return q + r.m2;
  return q + r.m3;
}
function filtered(lot, client){
  var lo = libOrder();
  return S.lines.filter(function(l){ return (!lot || l.lot === lot) && (!client || client === "*" || l.client === client) && !(VUE === "gadh" && horsGadh(l)); })
   .sort(function(a,b){
     if (a.lot !== b.lot) return a.lot < b.lot ? -1 : 1;
     var ia = a.lib in lo ? lo[a.lib] : 1000, ib = b.lib in lo ? lo[b.lib] : 1000;
     if (ia !== ib) return ia - ib;
     if (a.lib !== b.lib) return a.lib < b.lib ? -1 : 1;
     if (a.client !== b.client) return a.client < b.client ? -1 : 1;
     return sizeIdx(a.size) - sizeIdx(b.size);
   });
}
function stageTotals(){ var t = {}; S.moves.forEach(function(m){ (t[m.lineId] = t[m.lineId] || {})[m.stage] = ((t[m.lineId] || {})[m.stage] || 0) + m.qty; }); return t; }
function findLine(lot, client, lib, size){ for (var i = 0; i < S.lines.length; i++){ var l = S.lines[i]; if (l.lot === lot && l.client === client && l.lib === lib && l.size === size) return l; } return null; }
function lineById(id){ for (var i = 0; i < S.lines.length; i++) if (S.lines[i].id === id) return S.lines[i]; return null; }

function setLine(lot, year, client, lib, size, qty){
  lot = cleanTxt(lot); client = cleanTxt(client).toUpperCase(); lib = cleanTxt(lib); size = normSize(size);
  if (!lot || !client || !lib || !size) throw new Error("Lot, client, libellé et taille sont obligatoires.");
  if (qty < 0) throw new Error("Quantité négative impossible.");
  var l = findLine(lot, client, lib, size);
  if (lotReady(lot)) figerEnvoiImplicite(lot);   /* garde l'ordre envoyé avant la modification */
  if (!l){ if (qty === 0) return; ensureLot(lot); S.lines.push({id:nid("L"), lot:lot, year:year||0, client:client, model:modelOf(lib), lib:lib, size:size, qty:qty}); noteModif(lot, client, lib, size, 0, qty); return; }
  if (qty === 0){
    /* taille déjà traitée (coupée, envoyée…) : la ligne reste, à 0, pour garder son historique ; sinon elle est retirée */
    if (S.moves.some(function(m){ return m.lineId === l.id; })){ var q00 = l.qty; l.qty = 0; noteModif(lot, client, lib, size, q00, 0); return; }
    S.lines = S.lines.filter(function(x){ return x.id !== l.id; }); noteModif(lot, client, lib, size, l.qty, 0); return;
  }
  var q0 = l.qty;
  if (qty > q0 && l.cc) l.cc = 0;   /* pièces ajoutées : la coupe de cette ligne se rouvre pour couper le complément */
  l.qty = qty; if (year) l.year = year;
  noteModif(lot, client, lib, size, q0, qty);
}
/* Des pièces peuvent être ajoutées (ou retirées) à une commande quel que soit son statut.
   Après validation, chaque changement est noté dans le journal du lot ; un ajout rouvre une commande clôturée avec écart. */
function noteModif(lot, client, lib, size, q0, q1){
  var L = S.lots[lot]; if (!L || q0 === q1) return;
  if (q1 > q0 && L.closed){ L.closed = ""; L.rouverte = today(); }
  if (!L.ready) return;
  (L.modifs = L.modifs || []).push({d:today(), c:client, l:lib, t:size, a:q0, n:q1});
}
/* centre de coupe de chaque modèle : PROGES par défaut ; brassières chez MMGT ; exosquelettes coupés chez TEK-TREND (Réglages) */
var CENTRES_COUPE = ["PROGES", "MMGT", "TEK-TREND"];
function centreCoupe(model){
  var c = (S.centres || {})[model]; if (CENTRES_COUPE.indexOf(c) >= 0) return c;
  if (/BRASSI/i.test(model)) return "MMGT"; if (/EXOSQUELETTE/i.test(model)) return "TEK-TREND";
  return "PROGES";
}
/* Exosquelette (22/11/2026) : tout se fait chez TEK-TREND (coupe, assemblage, confection, contrôle, emballage,
   expédition) ; il ne passe jamais par la GADH. Brassières (22/11/2026) : idem, sauf la coupe, chez MMGT. Ses étapes gardent les mêmes clés que les autres modèles :
   « gadh » = passée à l'assemblage (TEK-TREND), « asm » = en assemblage, « ret » = en confection. La GADH ne voit
   pas ces lignes (suivi, bons, fiche, rendement, facturation). */
function horsGadh(x){ var t = x && typeof x === "object" ? (x.model || "") + " " + (x.lib || "") : String(x || ""); return /EXOSQUELETTE|BRASSI/i.test(t); }
function estExo(x){ return /EXOSQUELETTE/i.test(x && typeof x === "object" ? (x.model || "") + " " + (x.lib || "") : String(x || "")); }
function estBra(x){ return /BRASSI/i.test(x && typeof x === "object" ? (x.model || "") + " " + (x.lib || "") : String(x || "")); }
function lotContient(lot, f){ return S.lines.some(function(l){ return l.lot === lot && f(l); }); }
function lotAvecExo(lot){ var e = 0, n = 0; S.lines.forEach(function(l){ if (l.lot !== lot) return; n++; if (horsGadh(l)) e++; }); return !e ? "" : e === n ? "exo" : "mixte"; }
var LIB_ORIG = null;
function libellesExo(lot){
  var mode = VUE === "gadh" || !lot ? "" : lotAvecExo(lot);
  window.pkModeExo = mode;
  if (libellesExo.m === mode) return; libellesExo.m = mode;
  if (!LIB_ORIG) LIB_ORIG = {st:STAGES.map(function(x){ return x[1]; }), sh:JSON.stringify(STAGE_SHORT), sx:SX.map(function(x){ return x[1]; }), en:STATE_NAMES.slice(), ss:STAGE_STATUS.slice(), dp:DP_ST.map(function(x){ return [x.nom, x.court]; }), ai:JSON.stringify(SX_AIDE)};
  STAGES.forEach(function(x, i){ x[1] = LIB_ORIG.st[i]; }); var sh = JSON.parse(LIB_ORIG.sh); Object.keys(sh).forEach(function(k){ STAGE_SHORT[k] = sh[k]; });
  SX.forEach(function(x, i){ x[1] = LIB_ORIG.sx[i]; }); LIB_ORIG.en.forEach(function(x, i){ STATE_NAMES[i] = x; }); LIB_ORIG.ss.forEach(function(x, i){ STAGE_STATUS[i] = x; });
  DP_ST.forEach(function(x, i){ x.nom = LIB_ORIG.dp[i][0]; x.court = LIB_ORIG.dp[i][1]; });
  var ai = JSON.parse(LIB_ORIG.ai); Object.keys(ai).forEach(function(k){ SX_AIDE[k] = ai[k]; });
  function st(k, v){ STAGES.forEach(function(x){ if (x[0] === k) x[1] = v; }); }
  function sx(k, v){ SX.forEach(function(x){ if (x[0] === k) x[1] = v; }); }
  function dp(k, nom, court){ DP_ST.forEach(function(x){ if (x.k === k){ x.nom = nom; x.court = court; } }); }
  if (mode === "exo"){
    st("gadh", "Passée à l'assemblage (TEK-TREND)"); st("asm", "En assemblage (TEK-TREND)"); st("ret", "En confection");
    STAGE_SHORT.gadh = "Assemb."; STAGE_SHORT.asm = "Assemb."; STAGE_SHORT.ret = "Confection";
    sx("gadh", "Assemblage"); sx("ret", "Confection");
    STATE_NAMES[2] = "Passées à l'assemblage"; STATE_NAMES[3] = "En assemblage"; STATE_NAMES[4] = "En confection";
    STAGE_STATUS[1] = "Assemblage"; STAGE_STATUS[2] = "Assemblage"; STAGE_STATUS[3] = "En confection";
    dp("gadh", "En assemblage", "Assemblage");
    SX_AIDE.gadh = "Comptez les pièces passées à l'assemblage (chez TEK-TREND)."; SX_AIDE.ret = "Comptez les pièces assemblées passées en confection.";
  } else if (mode === "mixte"){
    st("gadh", "Passée à l'assemblage (GADH ou TEK-TREND)"); st("asm", "En assemblage"); st("ret", "En confection");
    sx("gadh", "Envoi GADH / assemblage TEK");
    dp("gadh", "Chez la GADH (exosquelette, brassière : en assemblage)", "GADH / assemb.");
    SX_AIDE.ret = "Exosquelette et brassière seulement : comptez les pièces assemblées passées en confection (les autres modèles reviennent de la GADH).";
  }
  SX_NOM = {}; SX.forEach(function(x){ SX_NOM[x[0]] = x[1]; });
}
/* pièces à couper (avec marges) de chaque centre pour un lot, dans l'ordre PROGES, MMGT, TEK-TREND */
function ordreParCentre(lot){
  var o = {}; S.lines.forEach(function(l){ if (l.lot !== lot) return; var c = centreCoupe(l.model || modelOf(l.lib)); o[c] = (o[c] || 0) + cutQty(l.qty, l.model, l.lot); });
  return CENTRES_COUPE.filter(function(c){ return o[c]; }).map(function(c){ return [c, o[c]]; });
}
/* ordre de coupe total du lot (quantités + marges), et ce qui a déjà été envoyé au centre de coupe */
/* ordre envoyé au centre de coupe : sans les exosquelettes, coupés chez TEK-TREND (24/11/2026 : ils faisaient croire
   à un « complément à envoyer au centre de coupe ») */
function ordreLot(lot){ var t = 0; S.lines.forEach(function(l){ if (l.lot === lot && !estExo(l)) t += cutQty(l.qty, l.model, l.lot); }); return t; }
function premiereCoupe(lot){ var d = ""; S.moves.forEach(function(m){ if (m.stage !== "cp") return; var l = lineById(m.lineId); if (l && l.lot === lot && (!d || m.date < d)) d = m.date; }); return d; }
/* commandes déjà coupées avant cette étape : l'envoi est déduit de la première coupe */
function envoisCoupe(lot){
  var e = (S.lots[lot] || {}).envois;
  if (e && e.length) return e;
  var d = premiereCoupe(lot);
  return d ? [{d:d, q:ordreLot(lot), n:"déduit de la première coupe", implicite:true}] : [];
}
function figerEnvoiImplicite(lot){ var e = envoisCoupe(lot); if (e.length === 1 && e[0].implicite){ delete e[0].implicite; ensureLot(lot); S.lots[lot].envois = e; } }
function ordreEnvoye(lot){ var e = envoisCoupe(lot); return e.length ? e[e.length - 1].q : 0; }
function complementCoupe(lot){ var e = envoisCoupe(lot); return e.length ? Math.max(0, ordreLot(lot) - ordreEnvoye(lot)) : 0; }
function marquerEnvoiCoupe(lot, date, note){ ensureLot(lot); (S.lots[lot].envois = S.lots[lot].envois || []).push({d:date || today(), q:ordreLot(lot), n:note || ""}); figerPlans(lot); }

/* ---------- sauvegarde (base de données de la page, sinon mémoire du téléphone) ---------- */
function safeId(s){ return String(s).replace(/[^A-Za-z0-9_-]/g,"_"); }
function desiredDocs(){
  var d = {};
  d.cfg = {nomen: S.nomen.map(function(n){ var a = [n.model,n.lib,n.size,n.t1,n.t2,n.cc,n.ca,n.ca2]; if (n.colle) a.push(n.colle); return a; }),
           rules: S.rules.map(function(r){ return [r.model,r.s1,r.m1,r.s2,r.m2,r.m3]; }), stock: S.stock, lots: S.lots, ver: 2,
           alertes: S.alertes, motifs: S.motifs, colis: S.colis, colleU: S.colleU, centres: S.centres || {}, refs: S.refs, mat: S.mat, bom: S.bom, bomJ: S.bomJ || [], majNomen: S.majNomen || "", ajouts: S.ajouts || {}};
  var lots = sortedUnique(S.lines.map(function(l){ return l.lot; }));
  lots.forEach(function(lot){
    var ls = S.lines.filter(function(l){ return l.lot === lot; });
    var ids = {}; ls.forEach(function(l){ ids[l.id] = 1; });
    d["lines-"+safeId(lot)] = {lot:lot, lines: ls.map(function(l){ return [l.id,l.year,l.client,l.model,l.lib,l.size,l.qty,l.cc ? 1 : 0]; })};
    var ms = S.moves.filter(function(m){ return ids[m.lineId]; });
    for (var k = 0; k * 1200 < ms.length; k++)
      d["moves-"+safeId(lot)+"-"+k] = {lot:lot, k:k, moves: ms.slice(k*1200,(k+1)*1200).map(function(m){ var a = [m.id,m.date,m.lineId,m.stage,m.qty,m.note||"",m.nc||0]; if (m.motif || m.ct || m.ch2) a.push(m.motif || ""); if (m.ct || m.ch2) a.push(m.ct || ""); if (m.ch2) a.push(1); return a; })};
    if (S.cartons[lot] && S.cartons[lot].length) d["cartons-"+safeId(lot)] = {lot:lot, cartons:S.cartons[lot]};
  });
  if (S.exports && S.exports.length) d["exports"] = {liste:S.exports};
  if (S.stk.length) d["stock-mv"] = {mv:S.stk.map(function(m){ return [m.id, m.d, m.t, m.a, m.q, m.dest || "", m.lot || "", m.n || ""]; })};
  return JSON.parse(JSON.stringify(d)); /* Firebase refuse les valeurs « undefined » */
}
/* quitter le suivi (autre module, fermeture) juste après une saisie : enregistrer tout de suite, sans attendre le délai */
function flushNow(){ if (!dirty || !HOST) return; clearTimeout(saveTimer); try { flush(); dirty = false; } catch (e) {} }
window.addEventListener("pagehide", flushNow);
window.addEventListener("beforeunload", flushNow);
document.addEventListener("visibilitychange", function(){ if (document.visibilityState === "hidden") flushNow(); });
function persist(){ try { normaliserAssemblage(); } catch (e) { console.error(e); } dirty = true; clearTimeout(saveTimer); saveTimer = setTimeout(function(){ saving = saving.then(flush).then(function(){ dirty = false; }).catch(function(e){ toast("Enregistrement impossible : " + (e && e.message || e)); }); }, 500); }
function flush(){
  var want = desiredDocs(), ops = [];
  if (HOST){
    var ch = {}, n = 0, srv = null, fusionne = false;
    Object.keys(want).forEach(function(id){ var js = JSON.stringify(want[id]); if (lastSaved[id] === js) return;
      if (id === "cfg" && VUE === "gadh" && lastSaved.cfg) return;   /* la GADH n'écrit jamais les articles, nomenclatures et commandes de TEK-TREND */
      /* articles, nomenclatures, commandes : si un autre appareil les a changés depuis, seuls les éléments changés ici sont repris (fusion-donnees.js, 23/12/2026) */
      if (id === "cfg" && lastSaved.cfg){
        srv = HOST.lireDocs().cfg; var b0 = JSON.parse(lastSaved.cfg);
        if (srv && !gtmMemeDonnee(srv, b0)){ want.cfg = gtmFusion3(b0, JSON.parse(js), srv); js = JSON.stringify(want.cfg); fusionne = true; }
      }
      ch[id] = want[id]; lastSaved[id] = js; n++; });
    if (fusionne) setTimeout(function(){ if (!dirty && !ui.pend){ loadHost(); render(true); } }, 0);
    Object.keys(lastSaved).forEach(function(id){ if (!(id in want)){ ch[id] = null; delete lastSaved[id]; n++; } });
    if (n){ HOST.ecrireDocs(ch); if (typeof synchroFacturesExports === "function") synchroFacturesExports(); }
    return Promise.resolve();
  }
  if (dbh){
    Object.keys(want).forEach(function(id){ var js = JSON.stringify(want[id]); if (lastSaved[id] !== js){ ops.push([id, js]); } });
    Object.keys(lastSaved).forEach(function(id){ if (!(id in want)) ops.push([id, null]); });
    var p = Promise.resolve();
    ops.forEach(function(o){ p = p.then(function(){
      var ref = dbh.doc("pk/" + o[0]);
      if (o[1] === null) return ref.delete().then(function(){ delete lastSaved[o[0]]; });
      return ref.set(JSON.parse(o[1])).then(function(){ lastSaved[o[0]] = o[1]; });
    }); });
    return p;
  }
  try { localStorage.setItem("percko_v1", JSON.stringify(want)); } catch (e) { throw new Error("mémoire du téléphone indisponible"); }
  return Promise.resolve();
}
function applyDocs(docs){
  var lines = [], moves = [], ver = 0;
  S.nomen = []; S.rules = []; S.stock = {}; S.lots = {}; S.cartons = {}; S.stk = []; S.exports = [];
  Object.keys(docs).forEach(function(id){
    var d = docs[id];
    if (id === "cfg"){
      S.nomen = (d.nomen || []).map(function(a){ return {model:a[0],lib:a[1],size:a[2],t1:a[3],t2:a[4],cc:a[5],ca:a[6],ca2:a[7],colle:a[8] || 0}; });
      cfgOptions(d);
      S.rules = (d.rules || []).map(function(a){ return {model:a[0],s1:a[1],m1:a[2],s2:a[3],m2:a[4],m3:a[5]}; });
      S.stock = d.stock || {}; S.lots = d.lots || {}; ver = d.ver || 0;
    } else if (id.indexOf("lines-") === 0){
      (d.lines || []).forEach(function(a){ lines.push({id:a[0],lot:d.lot,year:a[1],client:a[2],model:a[3],lib:a[4],size:a[5],qty:a[6],cc:a[7] ? 1 : 0}); });
    } else if (id.indexOf("moves-") === 0){
      (d.moves || []).forEach(function(a){ var mv = {id:a[0],date:a[1],lineId:a[2],stage:a[3],qty:a[4],note:a[5],nc:a[6] || 0}; if (a[7]) mv.motif = a[7]; if (a[8]) mv.ct = a[8]; if (a[9]) mv.ch2 = 1; moves.push(mv); });
    } else if (id === "stock-mv"){
      S.stk = (d.mv || []).map(function(a){ return {id:a[0], d:a[1], t:a[2], a:a[3], q:+a[4] || 0, dest:a[5] || "", lot:a[6] || "", n:a[7] || ""}; });
    } else if (id === "exports"){
      S.exports = (d.liste || []).map(function(e){ return {id:e.id, n:e.n, d:e.d, cl:e.cl, nat:e.nat || e.cl, dest:e.dest || null, st:e.st === "fini" ? "fini" : "cours", dv:e.dv || "", com:e.com || "",
        cartons:(e.cartons || []).map(function(c){ var o = {id:c.id, n:c.n, kg:c.kg === undefined ? null : c.kg, com:c.com || "", it:(c.it || []).map(function(x){ var y = [x[0] || "", +x[1] || 0, x[2] || "", x[3] || "", x[4] || ""]; if (x[5]) y.push(x[5]); return y; })};
          /* packagings (10/12/2026) et produit spécial d'une case (x[5]) : gardés au rechargement */
          if (+c.pk) o.pk = +c.pk; if (c.pks && typeof c.pks === "object"){ var pk = {}; Object.keys(c.pks).forEach(function(r){ if (+c.pks[r] > 0) pk[r] = +c.pks[r]; }); if (Object.keys(pk).length) o.pks = pk; }
          return o; })}; });
      S.exports.forEach(function(x, i){ var b = (d.liste[i] || {}).bl; if (b) x.bl = String(b); });   /* N° de BL saisi à la main (11/12/2026) */
    } else if (id.indexOf("cartons-") === 0){
      S.cartons[d.lot] = (d.cartons || []).map(function(c){ return {id:c.id, n:c.n, cl:c.cl, d:c.d, it:(c.it || []).map(function(x){ return [x[0], x[1]]; }), kg:c.kg === undefined ? null : c.kg}; });
    }
  });
  S.lines = lines; S.moves = moves; dedoublerLots(); assurerTissus();
  if (ver < 2 && moves.length){   /* ancienne version : 5 étapes -> 9 étapes */
    var add = [];
    S.moves.forEach(function(m){
      var ns = m.stage === "gadh" ? "cp" : m.stage === "ass" ? "asm" : m.stage === "ctl" ? "conf" : m.stage === "emb" ? "pret" : "";
      if (m.stage === "ass") m.stage = "ret";
      if (ns) add.push({id:nid("M"), date:m.date, lineId:m.lineId, stage:ns, qty:m.qty, note:m.note || ""});
    });
    S.moves = S.moves.concat(add); setTimeout(persist, 0);
  }
}
function defaults(){
  S.nomen = DEF_NOMEN.map(function(a){ return {model:a[0],lib:a[1],size:a[2],t1:a[3],t2:a[4],cc:a[5],ca:a[6],ca2:a[7]}; });
  S.rules = DEF_RULES.map(function(a){ return {model:a[0],s1:a[1],m1:a[2],s2:a[3],m2:a[4],m3:a[5]}; });
  S.stock = {}; S.stk = S.stk || []; cfgOptions({}); assurerTissus();
}
/* réglages ajoutés : seuils d'alerte, motifs de non-conformité, règles de colisage par client, unité de la colle */
var DEF_MOTIFS = ["Défaut tissu","Erreur de coupe","Couture / assemblage","Collage","Tache / salissure","Mesure / taille","Autre"];
var DEF_COLIS = {ALLOGA:{n:60, kg:12, t1:1, cde:1}};
function cfgOptions(d){
  var a = d.alertes || {};
  S.alertes = {proche:a.proche >= 0 ? +a.proche : 3, bloque:a.bloque > 0 ? +a.bloque : 7};
  S.motifs = (d.motifs && d.motifs.length) ? d.motifs.slice() : DEF_MOTIFS.slice();
  S.colis = d.colis ? JSON.parse(JSON.stringify(d.colis)) : JSON.parse(JSON.stringify(DEF_COLIS));
  S.colleU = d.colleU || "g";
  S.centres = JSON.parse(JSON.stringify(d.centres || {}));
  S.refs = JSON.parse(JSON.stringify(d.refs || DEF_REFS));
  S.mat = JSON.parse(JSON.stringify(d.mat || DEF_MAT));
  S.bom = JSON.parse(JSON.stringify(d.bom || DEF_BOM));
  S.bomJ = (d.bomJ || []).slice();
  S.majNomen = d.majNomen || "";
  S.ajouts = JSON.parse(JSON.stringify(d.ajouts || {}));
}
function loadHost(){
  var docs = HOST.lireDocs();
  lastSaved = {}; Object.keys(docs).forEach(function(id){ lastSaved[id] = JSON.stringify(docs[id]); });
  defaults(); if (Object.keys(docs).length) applyDocs(docs); if (!docs.cfg) defaults();
  chargerStock();
  try { if (reprendreAnciensMouvements()) setTimeout(persist, 0); } catch (e) {}
  try { if (normaliserAssemblage()) setTimeout(persist, 0); } catch (e) { console.error(e); }
  try { if (appliquerMajNomenclature()){ assurerTissus(); setTimeout(persist, 0); } } catch (e) { console.error(e); }
  try { if (retirerSousVetementsSV()) setTimeout(persist, 0); } catch (e) { console.error(e); }
  try { if (majBrassiere()) setTimeout(persist, 0); } catch (e) { console.error(e); }
  try { if (giletRenewCult()) setTimeout(persist, 0); } catch (e) { console.error(e); }
  try { if (figerCoefsExistants()) setTimeout(persist, 0); } catch (e) { console.error(e); }
  try { if (figerMargesExistantes()) setTimeout(persist, 0); } catch (e) { console.error(e); }
  try { conditionnementsFils(); } catch (e) {}
  /* facture d'export toujours à jour, y compris après une modification faite sur un autre appareil (19/11/2026) */
  if (typeof synchroFacturesExports === "function") synchroFacturesExports();
}
/* appelé par l'application groupe à chaque mise à jour (autre appareil) ; on ne redessine pas sous une saisie en cours */
/* défilement (molette, doigt) : une mise à jour reçue pendant ce temps attend la fin du défilement */
var DERNIER_DEFIL = 0, RECHARGE_EN_ATTENTE = null;
["scroll", "wheel", "touchmove"].forEach(function(t){ document.addEventListener(t, function(){ DERNIER_DEFIL = Date.now(); }, {capture:true, passive:true}); });
window.suiviRecharger = function(){
  if (!HOST || dirty || ui.pend) return;
  var a = document.activeElement; if (a && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName)) return;
  var att = 900 - (Date.now() - DERNIER_DEFIL);
  if (att > 0){ clearTimeout(RECHARGE_EN_ATTENTE); RECHARGE_EN_ATTENTE = setTimeout(window.suiviRecharger, att + 50); return; }
  /* rien de nouveau (cas le plus fréquent : l'écho de notre propre enregistrement) : on ne touche à rien.
     Relire quand même remplaçait tous les objets en mémoire sans redessiner l'écran : un carton validé juste
     après était rangé dans une copie détachée de l'export et disparaissait, ses pièces restant comptées
     (carton N°45 disparu et N°33 manquant, 16/11/2026). */
  var docs = HOST.lireDocs(), ids = Object.keys(docs);
  if (ids.length === Object.keys(lastSaved).length && ids.every(function(id){ return lastSaved[id] === JSON.stringify(docs[id]); })) return;
  loadHost(); render(true);
};
function load(){
  if (HOST){ storageMode = "groupe"; loadHost(); return Promise.resolve(); }
  defaults();
  var useLocal = function(){
    storageMode = "telephone";
    try { var raw = localStorage.getItem("percko_v1"); if (raw){ var docs = JSON.parse(raw); applyDocs(docs); } } catch (e) {}
  };
  if (!(window.claude && window.claude.use)){ useLocal(); return Promise.resolve(); }
  return window.claude.use("db").then(function(db){
    if (!db){ useLocal(); return; }
    return db.collection("pk").get().then(function(snap){
      dbh = db; storageMode = "base";
      var docs = {};
      snap.docs.forEach(function(d){ docs[d.id] = d.data(); lastSaved[d.id] = JSON.stringify(d.data()); });
      if (docs.cfg || Object.keys(docs).length) applyDocs(docs);
      if (!docs.cfg){ defaults(); }
    }).catch(function(){ dbh = null; useLocal(); });
  }).catch(function(){ useLocal(); });
}

/* ---------- import Excel ---------- */
function upperHead(s){ return cleanTxt(s).toUpperCase().replace(/[ÉÈÊ]/g,"E"); }
function parseQty(v){ if (v === "" || v == null) return null; var n = parseFloat(String(v).replace(",",".")); return isNaN(n) ? null : Math.round(n); }
/* sheets : [{name, rows:[[...]]}] ; renvoie un compte rendu */
/* Import d'une commande, quelle que soit l'organisation du fichier (13/12/2026) : toutes les feuilles sont lues.
   - Entête : la ligne qui contient « Taille » ; LIBELLE (ou Désignation) et Model facultatifs.
   - Quantités : colonnes « FR / Quantité / Qté », colonnes au nom d'un client (NEOLYS, ALLOGA, FLÉCHÉS, VESTIAIRES),
     ou, sans titre, la première colonne de nombres à droite de la taille (le « Total » n'est jamais lu).
   - Client (affectation) : colonne au nom du client, sinon nom de la feuille (« COMMANDE NEOLYS », « COMMANDE ALLOGA »),
     sinon NEOLYS. Feuille « SOUTIEN GORGE » / brassières (Model A-B, C-D…) → libellés « BRASSIÈRE A-B »…
   - Lot : case sous « LOT » (ou un PK…… en en-tête) ; année : case « ANNEE », sinon l'année du titre ou du lot. */
var IMP_CLIENTS = [["NEOLYS", /NEOLYS/], ["ALLOGA", /ALLOGA/], ["FLÉCHÉS", /FLECH/], ["VESTIAIRES", /VESTIAIRE/]];
function impClient(t){ var u = upperHead(t); for (var k = 0; k < IMP_CLIENTS.length; k++) if (IMP_CLIENTS[k][1].test(u)) return IMP_CLIENTS[k][0]; return ""; }
function importOrder(sheets, lotForce){
  var lot = "", year = 0, res = [], unknown = {}, nb = 0, nom = nomIndex(), cat = {};
  (S.nomen || []).forEach(function(n){ cat[upperHead(n.lib)] = n.lib; });
  Object.keys(typeof BRA_COQUES === "object" ? BRA_COQUES : {}).forEach(function(l){ cat[upperHead(l)] = cat[upperHead(l)] || l; });
  function libCat(t){ var u = upperHead(t); return cat[u] || cleanTxt(t); }
  var parts = [];
  sheets.forEach(function(sh){
    var rows = sh.rows || [], hdr = -1, cT = -1, i, c;
    for (i = 0; i < rows.length && i < 30 && hdr < 0; i++) for (c = 0; c < (rows[i] || []).length; c++) if (upperHead(rows[i][c]) === "TAILLE"){ hdr = i; cT = c; break; }
    if (hdr < 0) return;   /* pas une feuille de commande */
    var H = rows[hdr], cLib = -1, cMod = -1, cols = [];
    for (c = 0; c < H.length; c++){ var h = upperHead(H[c]);
      if (/^(LIBELLE|DESIGNATION|REFERENCE)$/.test(h)) cLib = c;
      else if (/^MODEL(E)?$/.test(h)) cMod = c;
      else if (c !== cT && !/TOTAL/.test(h)){ if (/^(FR|QUANTITES?|QTES?|QTY)$/.test(h)) cols.push({c:c, cl:""}); else if (impClient(h)) cols.push({c:c, cl:impClient(h)}); } }
    if (!cols.length) for (c = cT + 1; c < H.length + 3 && !cols.length; c++){
      if (c === cLib || c === cMod || /TOTAL/.test(upperHead(H[c]))) continue;
      for (i = hdr + 1; i < rows.length; i++) if (parseQty((rows[i] || [])[c]) !== null && cleanTxt((rows[i] || [])[cT])){ cols.push({c:c, cl:""}); break; } }
    if (!cols.length){ res.push({name:sh.name, skipped:"colonne des quantités introuvable"}); return; }
    var fl = "", fy = 0, titre = "";
    for (i = 0; i < hdr; i++) for (c = 0; c < (rows[i] || []).length; c++){
      var v = cleanTxt(rows[i][c]), u = upperHead(v);
      if ((u === "LOT" || u === "LOT/REF") && rows[i + 1] && cleanTxt(rows[i + 1][c])) fl = fl || cleanTxt(rows[i + 1][c]);
      if (u === "ANNEE" && rows[i + 1]) fy = fy || parseInt(cleanTxt(rows[i + 1][c]), 10) || 0;
      if (!fl && /^PK\d{6}/i.test(v)) fl = v.toUpperCase();
      if (/COMMANDE/.test(u)) titre = v;
    }
    if (!fl) fl = cleanTxt(lotForce);
    if (fl){ var fl0 = fl; fl = lotLu(fl0); if (!fl) throw new Error("N° de commande « " + fl0 + " » : " + LOT_AIDE); }
    if (!fl){ res.push({name:sh.name, skipped:"numéro de lot introuvable"}); return; }
    if (!fy){ var my = /(20\d\d)/.exec(titre) || /^PK(20\d\d)/i.exec(fl); fy = my ? parseInt(my[1], 10) : 0; }
    if (!lot){ lot = fl; year = fy; } else if (fl !== lot){ res.push({name:sh.name, skipped:"autre lot (" + fl + ")"}); return; }
    if (!year && fy) year = fy;
    var clF = impClient(sh.name), bra = /SOUTIEN|BRASSI/.test(upperHead(sh.name + " " + titre)), model = "", agg = {}, ordre = [];
    for (i = hdr + 1; i < rows.length; i++){
      var row = rows[i] || [];
      if (cMod >= 0 && cleanTxt(row[cMod])) model = cleanTxt(row[cMod]);
      else if (cMod < 0 && cLib !== 0 && cT !== 0 && cleanTxt(row[0])) model = cleanTxt(row[0]);
      var lib = cLib >= 0 ? cleanTxt(row[cLib]) : "";
      if (!lib && model) lib = bra && !/BRASSI/i.test(model) ? "BRASSIÈRE " + model : model;
      lib = libCat(lib);
      var sz = normSize(row[cT]);
      if (!lib || !sz) continue;
      cols.forEach(function(x){ var q = parseQty(row[x.c]); if (q === null || q <= 0) return;
        var cl = x.cl || clF || "NEOLYS", k = cl + "|" + lib + "|" + sz;
        if (agg[k]) agg[k].q += q; else { agg[k] = {cl:cl, lib:lib, sz:sz, q:q, model:model}; ordre.push(k); } });
    }
    var s = {name:sh.name, client:"", created:0, updated:0, pcs:{}};
    ordre.forEach(function(k){ var e = agg[k]; parts.push(e); s.pcs[e.cl] = (s.pcs[e.cl] || 0) + e.q; });
    s.client = Object.keys(s.pcs).join(", ");
    if (!ordre.length) s.skipped = "aucune quantité";
    res.push(s);
  });
  parts.forEach(function(e){
    var s = res.filter(function(x){ return x.pcs && x.pcs[e.cl] !== undefined; })[0] || {};
    if (findLine(lot, e.cl, e.lib, e.sz)) s.updated = (s.updated || 0) + 1; else s.created = (s.created || 0) + 1;
    if (!nom[refP(e.lib, e.sz)]) unknown[e.lib + " " + e.sz] = 1;
    setLine(lot, year, e.cl, e.lib, e.sz, e.q);
    var l = findLine(lot, e.cl, e.lib, e.sz); if (l && !l.model) l.model = modelOf(e.lib) || e.model;
    nb++;
  });
  if (!nb) throw new Error("Aucune quantité trouvée dans le fichier (une colonne « Taille » et des quantités sont attendues).");
  return {lot:lot, year:year, sheets:res, unknown:Object.keys(unknown).sort()};
}
// Bibliothèque de lecture Excel (950 Ko) : chargée au premier import seulement (audit du 15/12/2026), plus à
// chaque ouverture du Suivi ou du Stock. Elle reste dans le cache de l'application (hors connexion aussi).
var chargementXLSX = null;
function chargerXLSX(){
  if (window.XLSX) return Promise.resolve();
  if (!chargementXLSX) chargementXLSX = new Promise(function(ok, ko){
    var sc = document.createElement("script"); sc.src = "./vendor/xlsx.full.min.js";
    sc.onload = function(){ ok(); }; sc.onerror = function(){ chargementXLSX = null; ko(); };
    document.head.appendChild(sc);
  });
  return chargementXLSX;
}
function readWorkbook(file){
  return chargerXLSX().then(function(){ return lireClasseurXLSX(file); }, function(){ return lireClasseurXLSX(file); });
}
function lireClasseurXLSX(file){
  return new Promise(function(resolve, reject){
    if (!window.XLSX){ reject(new Error("Lecture Excel indisponible (bibliothèque non chargée). Vérifiez la connexion.")); return; }
    var fr = new FileReader();
    fr.onload = function(){
      try {
        var wb = XLSX.read(fr.result, {type:"array"});
        resolve(wb.SheetNames.map(function(n){ return {name:n, rows:XLSX.utils.sheet_to_json(wb.Sheets[n], {header:1, defval:"", raw:true})}; }));
      } catch (e) { reject(new Error("Fichier Excel illisible (format .xlsx attendu).")); }
    };
    fr.onerror = function(){ reject(new Error("Lecture du fichier impossible.")); };
    fr.readAsArrayBuffer(file);
  });
}
function importNomen(sheets){
  for (var s = 0; s < sheets.length; s++){
    var rows = sheets[s].rows;
    for (var hi = 0; hi < rows.length && hi < 10; hi++){
      var col = {};
      rows[hi].forEach(function(v, c){ col[upperHead(v).replace(/ /g,"_")] = c; });
      if (!("LIBELLE" in col) || !("TAILLE" in col) || !("MODELE" in col)) continue;
      var out = [];
      var nf = function(r,k){ return k in col ? (parseFloat(String(r[col[k]]).replace(",",".")) || 0) : 0; };
      var tx = function(r,k){ return k in col ? cleanTxt(r[col[k]]) : ""; };
      for (var i = hi + 1; i < rows.length; i++){
        var r = rows[i], lib = cleanTxt(r[col.LIBELLE]);
        if (!lib) continue;
        out.push({model:cleanTxt(r[col.MODELE]), lib:lib, size:normSize(r[col.TAILLE]), t1:tx(r,"TISSU_1"), t2:tx(r,"TISSU_2"), cc:nf(r,"CONSO_COUPE_M"), ca:nf(r,"CONSO_ASSEMBLAGE_M"), ca2:nf(r,"CONSO_ASSEMBLAGE_T2_M"), colle:nf(r,"CONSO_COLLE")});
      }
      if (out.length) return out;
    }
  }
  throw new Error("Entêtes attendus : Modèle, Libellé, Taille, Tissu_1, Tissu_2, Conso_Coupe_m, Conso_Assemblage_m, Conso_Assemblage_T2_m (et Conso_Colle, facultatif)");
}

/* ---------- calculs ---------- */
/* consommation de coupe d'une pièce : nomenclature de coupe, sinon nomenclature des matières (coupe MMGT ou PROGES) */
function ccCoupe(lib, size, n){
  if (n && n.cc) return n.cc;
  var b = (typeof bomLignes === "function" ? bomLignes(lib, size) : []).filter(function(x){ return x.et === "MMGT" || x.et === "PROGES"; })[0];
  return b ? b.q : 0;
}
function conso(lot, client){
  var nom = nomIndex(lot), rows = [], fab = {}, colle = 0;
  filtered(lot, client).forEach(function(l){
    var cut = cutQty(l.qty, l.model, l.lot), n = nom[refP(l.lib, l.size)];
    if (n && horsGadh(l)) n = Object.assign({}, n, {ca:0, ca2:0, cc:ccCoupe(l.lib, l.size, n), ccBom:!n.cc});   /* pas d'assemblage GADH */
    var r = {client:l.client, model:l.model, lib:l.lib, size:l.size, qty:l.qty, cut:cut, known:!!n, t1:"", t2:"", cc:0, ca:0, ca2:0, needC:0, needA:0, needA2:0, needColle:0};
    if (n){
      r.t1 = n.t1; r.t2 = n.t2; r.cc = n.cc; r.ca = n.ca; r.ca2 = n.ca2;
      r.needC = r2(cut*n.cc); r.needA = r2(cut*n.ca); r.needA2 = r2(cut*n.ca2); r.needColle = r2(cut*(n.colle || 0)); colle += cut*(n.colle || 0);
      if (n.t1){ var v = fab[n.t1] || (fab[n.t1] = [0,0]); v[0] += n.ccBom ? 0 : cut*n.cc; v[1] += cut*n.ca; }   /* coupe lue dans la nomenclature des matières : déjà comptée par elle */
      if (n.t2){ var w = fab[n.t2] || (fab[n.t2] = [0,0]); w[1] += cut*n.ca2; }
    }
    rows.push(r);
  });
  var fabs = Object.keys(fab).sort().map(function(k){
    var f = {fabric:k, coupe:r2(fab[k][0]), ass:r2(fab[k][1])}; f.total = r2(f.coupe + f.ass);
    if (k in S.stock){ f.stock = S.stock[k]; f.solde = r2(S.stock[k] - f.total); f.statut = f.solde < 0 ? "MANQUE" : "OK"; } else f.statut = "Stock à saisir";
    return f;
  });
  return {rows:rows, fabs:fabs, colle:r2(colle)};
}
function suivi(lot, client){
  var tot = stageTotals(), ncT = ncTotals(), c2 = ch2Totals();
  return filtered(lot, client).map(function(l){
    var s = {}; STAGES.forEach(function(st){ s[st[0]] = (tot[l.id] || {})[st[0]] || 0; }); var n = ncT[l.id] || {};
    var fr = qteCmd(l, c2);
    return {id:l.id, lot:l.lot, client:l.client, model:l.model, lib:l.lib, size:l.size, fr:fr, ch2:c2[l.id] || 0, cut:cutQty(l.qty, l.model, l.lot), cutE:l.cc ? (s.cp + (n.cp || 0)) : cutQty(l.qty, l.model, l.lot), s:s, n:n, rest:Math.max(0, fr - s.exp)};
  });
}
/* Règle : seule la coupe peut dépasser la commande ; chaque étape suivante ne dépasse pas l'étape précédente,
   sauf le contrôle / l'emballage, qui peuvent dépasser la confection (pièces d'une commande précédente emballées avec celle-ci). Le « reste » se compare toujours à la quantité commandée. */
var CHAIN = STG_KEYS;
function chainErrFor(t, l, n){
  n = n || {};
  for (var i = 1; i < CHAIN.length; i++){ var k = CHAIN[i]; if (k === "ctl") continue; var used = (t[k] || 0) + (n[k] || 0); if (used > (t[CHAIN[i-1]] || 0)) return l.lib + " " + l.size + " : « " + stageName(k) + " » (" + (t[k] || 0) + (n[k] ? " + " + n[k] + " NC" : "") + ") dépasserait « " + stageName(CHAIN[i-1]) + " » (" + (t[CHAIN[i-1]] || 0) + ")"; }
  return "";
}
function stageName(k){ for (var i = 0; i < STAGES.length; i++) if (STAGES[i][0] === k) return STAGES[i][1]; return k; }
/* Coupe → assemblage automatique (23/11/2026) : sauf l'exosquelette et la brassière, toute pièce coupée passe
   d'elle-même à l'assemblage (« Envoyée à la GADH »), à la date de sa coupe. L'étape ne se saisit plus à la main ;
   normaliserAssemblage() garde « assemblage = coupe » pour les commandes en cours, anciennes coupes comprises. */
function coupeAutoAssemblage(l){ return !!l && !horsGadh(l); }
function normaliserAssemblage(){
  if (VUE === "gadh" || lectureSeule() || !S || !S.lines || !S.moves) return 0;
  var tot = stageTotals(), fini = {}, n = 0, par = {};
  try { dashData().forEach(function(d){ if (d.st && d.st.done) fini[d.lot] = 1; }); } catch (e) {}
  S.moves.forEach(function(m){ if (m.stage === "cp") (par[m.lineId] = par[m.lineId] || []).push(m); });
  S.lines.forEach(function(l){
    if (!coupeAutoAssemblage(l) || fini[l.lot]) return;
    var t = tot[l.id] || {}, cp = t.cp || 0, g = t.gadh || 0; if (cp === g) return;
    var cps = (par[l.id] || []).slice().sort(function(a, b){ return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
    var der = cps.length ? cps[cps.length - 1].date : today();
    if (cp < g){ S.moves.push({id:nid("M"), date:der, lineId:l.id, stage:"gadh", qty:cp - g, nc:0, note:"Assemblage automatique (coupe corrigée)"}); n++; return; }
    var parDate = {}, dates = [];
    cps.forEach(function(m){ if (!(m.date in parDate)){ parDate[m.date] = 0; dates.push(m.date); } parDate[m.date] += m.qty || 0; });
    var cum = 0, couvert = g;
    dates.forEach(function(d){ cum += parDate[d]; if (cum > couvert){ S.moves.push({id:nid("M"), date:d, lineId:l.id, stage:"gadh", qty:cum - couvert, nc:0, note:"Assemblage automatique (coupe)"}); couvert = cum; n++; } });
  });
  return n;
}
function checkMoves(newMoves, removeId){
  var tot = {}, nc = {}, ids = {};
  function add(m){ (tot[m.lineId] = tot[m.lineId] || {})[m.stage] = ((tot[m.lineId] || {})[m.stage] || 0) + (m.qty || 0); (nc[m.lineId] = nc[m.lineId] || {})[m.stage] = ((nc[m.lineId] || {})[m.stage] || 0) + (m.nc || 0); }
  S.moves.forEach(function(m){ if (m.id === removeId || (removeId && typeof removeId === "object" && removeId[m.id])){ ids[m.lineId] = 1; return; } add(m); });
  newMoves.forEach(function(m){ add(m); ids[m.lineId] = 1; });
  var errs = []; Object.keys(ids).forEach(function(id){ var l = lineById(id); if (!l) return;
    if (coupeAutoAssemblage(l) && VUE !== "gadh" && tot[id]) tot[id].gadh = tot[id].cp || 0;   /* l'assemblage suit la coupe */
    var e = chainErrFor(tot[id] || {}, l, nc[id] || {}); if (e) errs.push(e); });
  if (errs.length) throw new Error(errs[0] + (errs.length > 1 ? " (+" + (errs.length - 1) + " autre(s))" : ""));
}
function setStageTotal(id, stage, total){
  if (total < 0) throw new Error("Quantité négative impossible.");
  var cur = (stageTotals()[id] || {})[stage] || 0, d = total - cur;
  if (d !== 0) checkMoves([{lineId:id, stage:stage, qty:d}]);
  if (d !== 0) S.moves.push({id:nid("M"), date:today(), lineId:id, stage:stage, qty:d, nc:0, note:"Correction du cumul"});
}
function addMoves(stage, date, lot, client, lib, qty, note){
  var tot = stageTotals(), ops = [], errs = [];
  Object.keys(qty).forEach(function(sz){
    var q = qty[sz]; if (!q) return;
    var l = findLine(lot, client, lib, normSize(sz));
    if (!l){ errs.push("taille " + sz + " : non commandée pour ce libellé et ce client"); return; }
    if (((tot[l.id] || {})[stage] || 0) + q < 0){ errs.push("taille " + sz + " : correction supérieure au cumul"); return; }
    ops.push([l.id, q]);
  });
  if (errs.length) throw new Error(errs.join(" ; "));
  if (!ops.length) throw new Error("Aucune quantité saisie.");
  checkMoves(ops.map(function(o){ return {lineId:o[0], stage:stage, qty:o[1]}; }));
  ops.forEach(function(o){ S.moves.push({id:nid("M"), date:date || today(), lineId:o[0], stage:stage, qty:o[1], note:note || ""}); });
  return ops.length;
}

/* ---------- export Excel ---------- */
function saveXlsx(filename, sheets){
  var out = sheets.map(function(sh, i){
    var n = (sh.cols || []).length; sh.rows.forEach(function(r){ n = Math.max(n, r.length); });
    var g = {cols:[], rows:[], merges:[]}; for (var k = 0; k < n; k++) g.cols.push((sh.cols && sh.cols[k]) || 14);
    sh.rows.forEach(function(row){ var cells = []; row.forEach(function(v, ci){ cells[ci] = {v:v, st:(v === "" || v === null || v === undefined) ? {sz:10} : {sz:10, bd:"t"}}; }); g.rows.push({h:15, cells:cells}); });
    return {name:sh.name, grid:g, first:i === 0};
  });
  saveFile(filename, xlsxBuild(out));
}
function saveFile(filename, data){
  if (!(window.claude && window.claude.use)){
    try {
      var blob = new Blob([data], {type:/\.xlsx$/.test(filename) ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" : /\.pdf$/.test(filename) ? "application/pdf" : "application/octet-stream"});
      var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = filename; document.body.appendChild(a); a.click();
      setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); }, 2000); toast("Fichier prêt : " + filename);
    } catch (e) { toast("Téléchargement impossible ici."); }
    return;
  }
  window.claude.use("downloads").then(function(dl){
    if (!dl){ toast("Téléchargement indisponible ici."); return; }
    return dl.save({filename:filename, data:data}).then(function(){ toast("Fichier enregistré"); }, function(e){ if (e && e.code !== "cancelled") toast("Enregistrement refusé ou impossible."); });
  });
}
/* dates des mouvements par ligne et par étape : [["06/10", 300], ["08/10", 320]] (plusieurs dates possibles par étape) */
function dmy(d){ var p = String(d || "").split("-"); return p.length === 3 ? p[2] + "/" + p[1] + (p[0] !== String(new Date().getFullYear()) ? "/" + p[0].slice(2) : "") : String(d || ""); }
function stageDates(lot){
  var by = {};
  S.moves.forEach(function(m){ var l = lineById(m.lineId); if (!l || l.lot !== lot) return; var o = ((by[m.lineId] = by[m.lineId] || {})[m.stage] = by[m.lineId][m.stage] || {}); var e = o[m.date] || (o[m.date] = [0, 0]); e[0] += m.qty; e[1] += (m.nc || 0); });
  var out = {};
  Object.keys(by).forEach(function(id){ out[id] = {}; Object.keys(by[id]).forEach(function(st){ out[id][st] = Object.keys(by[id][st]).sort().filter(function(d){ return by[id][st][d][0] !== 0 || by[id][st][d][1] !== 0; }).map(function(d){ return [dmy(d), by[id][st][d][0], by[id][st][d][1]]; }); }); });
  return out;
}
/* tableau « Flux d'une commande » : même mise en forme que votre fichier (fusions Model / Total, colonne libellé colorée) */
var SG_HEAD = ["Coupées","Envoyées à la GADH","Assemblage (GADH)","Retour GADH, en confection","Contrôlées","Emballées, prêtes à expédier","Expédiées"];
var SG_BG = ["F2F2F2","FFE699","F8CBAD","F4B084","C6E0B4","BDD7EE","DDEBF7","D9D2E9","C6EFCE","A9D08E"];
/* mode "q" : cumul par étape · "s" : situation (état actuel des pièces) · "d" : dates des étapes */
function fluxGrid(lot, mode){
  mode = mode || "q";
  var rows = suivi(lot, "*"), year = 0, dts = stageDates(lot);
  S.lines.forEach(function(l){ if (l.lot === lot) year = l.year; });
  var heads = mode === "q" ? ["Commande Coupe"].concat(SG_HEAD) : mode === "s" ? STATE_NAMES : mode === "n" ? SG_HEAD.map(function(h){ return "NC — " + h; }) : SG_HEAD.map(function(h){ return "Dates — " + h; });
  var KEEP = (VUE === "gadh") ? ((mode === "q" || mode === "s") ? [2,4] : [1,3]) : null;
  var allHeads = heads; if (KEEP) heads = KEEP.map(function(i){ return allHeads[i]; });
  var nv = heads.length, NC = 5 + nv + 1, g = {cols:[22,34,8,10,10], rows:[], merges:[], landscape:true, onePage:true};
  for (var k = 0; k < nv; k++) g.cols.push(mode === "d" ? 15 : 12.5); g.cols.push(12);
  var fmm = {}; FM.forEach(function(m){ fmm[m[0]] = m; });
  var title = mode === "q" ? "Flux d'une commande" : mode === "s" ? "Situation des pièces (état actuel)" : mode === "n" ? "Pièces non conformes (NC) par étape" : "Dates des étapes";
  var H = {b:1, sz:10, fg:"C00000", al:"c", wrap:1, bd:"m"};
  gset(g, 0, 0, title, {b:1, sz:11, al:"l", bd:"t"}); gset(g, 0, 1, "", {bd:"t"}); gmerge(g, 0, 0, 0, 1);
  gset(g, 0, NC - 2, "ANNEE", {b:1, sz:10, al:"c", bd:"t"}); gset(g, 0, NC - 1, year ? String(year) : "", {b:1, sz:10, al:"c", bd:"t"});
  gset(g, 1, 0, "Commande :", {sz:10, al:"l", bd:"t"}); gset(g, 1, 1, "", {bd:"t"}); gmerge(g, 1, 0, 1, 1);
  gset(g, 1, 2, "LOT/REF", {b:1, sz:10, al:"c", bd:"t"}); gset(g, 1, 3, lot || "", {b:1, sz:11, al:"c", bd:"t"}); gset(g, 1, 4, "", {bd:"t"}); gmerge(g, 1, 3, 1, 4);
  g.rows[0].h = 18; g.rows[1].h = 16;
  ["Model","LIBELLE","Taille","Quantité","Total"].concat(heads).concat(["Destination"]).forEach(function(h, i){ gset(g, 3, i, h, H); });
  g.rows[3].h = 42; g.sticky = 4;
  var libTot = {}; rows.forEach(function(x){ var kk = x.lib + "|" + x.client; libTot[kk] = (libTot[kk] || 0) + x.fr; });
  var r = 4, mTop = null, mModel = null, lTop = null, lKey = null, sums = []; for (k = 0; k < nv; k++) sums.push(0);
  var tq = 0;
  rows.forEach(function(x){
    var m = fmm[x.lib], lk = x.lib + "|" + x.client;
    var nm = m ? {sz:10, fg:m[6], bg:m[5], al:"l", bd:"t", wrap:1} : {sz:10, al:"l", bd:"t", wrap:1};
    if (x.model !== mModel){ if (mTop !== null) gmerge(g, mTop, 0, r - 1, 0); mTop = r; mModel = x.model; }
    if (lk !== lKey){ if (lTop !== null) gmerge(g, lTop, 4, r - 1, 4); lTop = r; lKey = lk; }
    gset(g, r, 0, r === mTop ? x.model : "", {b:1, sz:10, al:"c", bd:"t", wrap:1});
    gset(g, r, 1, x.lib, nm); gset(g, r, 2, x.size, {b:1, sz:10, al:"c", bd:"t"});
    gset(g, r, 3, x.fr, {sz:11, al:"c", bd:"t"}); gset(g, r, 4, r === lTop ? libTot[lk] : "", {b:1, sz:11, al:"c", bd:"t"});
    var vals = mode === "q" ? [x.cut].concat(STG_KEYS.map(function(kk){ return x.s[kk]; })) : mode === "s" ? stateVals(x.cutE, x.s, x.n) : mode === "n" ? STG_KEYS.map(function(kk){ return x.n[kk] || 0; }) : null, mx = 1;
    for (k = 0; k < nv; k++){
      var o = KEEP ? KEEP[k] : k;
      if (vals){ var vv = vals[o]; sums[k] += vv; var st = {sz:11, al:"c", bd:"t"}; if (mode === "s" && vv) { st.bg = SG_BG[k]; st.b = 1; } if (mode === "n" && vv) { st.bg = "F4B6B6"; st.b = 1; } gset(g, r, 5 + k, (mode === "s" || mode === "n") && !vv ? "" : vv, st); }
      else { var d = (dts[x.id] || {})[STG_KEYS[o]] || []; mx = Math.max(mx, d.length); gset(g, r, 5 + k, d.map(function(e){ return e[0] + " : " + e[1] + (e[2] ? " (NC " + e[2] + ")" : ""); }).join("\n"), {sz:9, al:"c", bd:"t", wrap:1}); }
    }
    gset(g, r, NC - 1, x.client, {sz:10, al:"c", bd:"t"});
    g.rows[r].h = 15 * mx; tq += x.fr; r++;
  });
  if (mTop !== null) gmerge(g, mTop, 0, r - 1, 0);
  if (lTop !== null) gmerge(g, lTop, 4, r - 1, 4);
  var RT = {b:1, sz:10, fg:"FF0000", al:"c", bd:"t"};
  for (var c = 0; c < NC; c++) gset(g, r, c, "", RT);
  gset(g, r, 0, "TOTAL", RT); gset(g, r, 3, tq, RT);
  if (mode !== "d") for (k = 0; k < nv; k++) gset(g, r, 5 + k, sums[k], RT);
  g.rows[r].h = 16; g.isFlux = true;
  return g;
}
/* ---------- Rapport de commande : 2 pages maximum (PDF) / 2 feuilles (Excel) ----------
   Page 1 : synthèse chiffrée + tableau par libellé avec les tailles en colonnes et l'avancement par étape.
   Page 2 : situation actuelle des pièces, avancement par étape avec les dates, non-conformités par motif.
   (Remplace l'ancien export de 4 à 5 tableaux ligne par ligne, qui dépassait 20 pages.) */
function rapportDonnees(lot){
  var rows = suivi(lot, "*").filter(function(x){ return x.fr > 0 || STG_KEYS.some(function(k){ return (x.s[k] || 0) > 0; }); }), dts = stageDates(lot), fmm = {}, groupes = {}, ordre = [], year = 0;   /* tailles sans quantité masquées */
  FM.forEach(function(m, i){ fmm[m[0]] = {m:m, i:i}; });
  S.lines.forEach(function(l){ if (l.lot === lot && l.year) year = l.year; });
  var tailles = SZ.filter(function(z){ return rows.some(function(x){ return x.size === z; }); });
  rows.forEach(function(x){
    var k = x.lib + "|" + x.client, g = groupes[k];
    if (!g){ g = groupes[k] = {model:x.model, lib:x.lib, client:x.client, qte:{}, fr:0, cut:0, s:{}, n:{}, etat:[], dates:{}}; ordre.push(k); }
    g.qte[x.size] = (g.qte[x.size] || 0) + x.fr; g.fr += x.fr; g.cut += x.cutE || 0;
    STG_KEYS.forEach(function(st){ g.s[st] = (g.s[st] || 0) + (x.s[st] || 0); g.n[st] = (g.n[st] || 0) + (x.n[st] || 0);
      ((dts[x.id] || {})[st] || []).forEach(function(e){ var d = g.dates[st] || (g.dates[st] = {}); d[e[0]] = (d[e[0]] || 0) + e[1]; }); });
    stateVals(x.cutE, x.s, x.n).forEach(function(v, i){ g.etat[i] = (g.etat[i] || 0) + v; });
  });
  /* ordre de la nomenclature (FM), modèle par modèle */
  var rangModele = {}; ordre.forEach(function(k){ var g = groupes[k], i = rangLibelle(g.lib); if (!(g.model in rangModele) || i < rangModele[g.model]) rangModele[g.model] = i; });
  ordre.sort(function(a, b){ var A = groupes[a], B = groupes[b], ia = rangLibelle(A.lib), ib = rangLibelle(B.lib);
    return (rangModele[A.model] - rangModele[B.model]) || (A.model < B.model ? -1 : A.model > B.model ? 1 : 0) || ia - ib || (A.client < B.client ? -1 : A.client > B.client ? 1 : 0); });
  return {lot:lot, year:year, tailles:tailles, groupes:ordre.map(function(k){ return groupes[k]; }), fmm:fmm, info:S.lots[lot] || {}};
}
function rapportEtapes(){ return VUE === "gadh" ? ["gadh","asm","ret"] : ["cp","gadh","ret","ctl","emb","exp"]; }
function rapportEntete(g, nc, titre, D){
  var T = {b:1, sz:14, al:"l"}, I = {sz:9.5, al:"r", fg:"404040"};
  var mi = Math.max(1, Math.floor(nc / 2) - 1);
  gset(g, 0, 0, (VUE === "gadh" ? "GADH TUNISIA" : "TEK-TREND") + " — " + titre, T); gmerge(g, 0, 0, 0, mi);
  gset(g, 0, mi + 1, "Lot " + D.lot + (D.year ? " · " + D.year : "") + (D.info.livraison ? " · livraison prévue le " + dmy(D.info.livraison) : "") + " · édité le " + dmy(today()), I); gmerge(g, 0, mi + 1, 0, nc - 1);
  g.rows[0].h = 24;
}
function rapportKpis(g, r, nc, items){
  var w = Math.floor(nc / items.length), c = 0;
  items.forEach(function(it, i){
    var c2 = i === items.length - 1 ? nc - 1 : c + w - 1;
    gset(g, r, c, it[0], {sz:8.5, al:"c", fg:"595959", bg:"F2F4F7", bd:"t"}); for (var k = c + 1; k <= c2; k++) gset(g, r, k, "", {bg:"F2F4F7", bd:"t"}); gmerge(g, r, c, r, c2);
    gset(g, r + 1, c, it[1], {b:1, sz:13, al:"c", fg:it[2] || "000000", bd:"t"}); for (k = c + 1; k <= c2; k++) gset(g, r + 1, k, "", {bd:"t"}); gmerge(g, r + 1, c, r + 1, c2);
    c = c2 + 1;
  });
  g.rows[r].h = 14; g.rows[r + 1].h = 22;
}
function rapportPage1(D){
  var et = rapportEtapes(), T = D.tailles, nT = T.length, nc = 3 + nT + 1 + et.length + 3;
  var g = {cols:[16, 32, 9].concat(T.map(function(){ return 6.2; })).concat([8]).concat(et.map(function(){ return 8.6; })).concat([7, 8.6, 7.5]), rows:[], merges:[], landscape:true, onePage:true, plein:true};
  rapportEntete(g, nc, "Rapport de commande", D);
  var tot = {fr:0, s:{}, n:0}, cl = {};
  D.groupes.forEach(function(x){ tot.fr += x.fr; et.forEach(function(st){ tot.s[st] = (tot.s[st] || 0) + x.s[st]; }); STG_KEYS.forEach(function(st){ tot.n += x.n[st] || 0; }); cl[x.client] = (cl[x.client] || 0) + x.fr; });
  var fin = VUE === "gadh" ? "ret" : "exp", pct = tot.fr ? Math.round((tot.s[fin] || 0) / tot.fr * 100) : 0;
  var KL = {cp:"Coupées", gadh:"Env. GADH", asm:"Assemblage", ret:"Retour TEK", conf:"Confection", ctl:"Contrôlées", emb:"Emballées", pret:"Prêtes", exp:"Expédiées"};
  var kp = [["Commandées", fmt(tot.fr)]].concat(et.map(function(st){ return [KL[st] || stageName(st), fmt(tot.s[st] || 0)]; })).concat([["Non conformes", fmt(tot.n), tot.n ? "C00000" : ""], ["Avancement", Math.min(100, pct) + " %", pct >= 100 ? "00803C" : ""]]);
  rapportKpis(g, 2, nc, kp);
  var r = 5, H = {b:1, sz:9, fg:"FFFFFF", bg:"0B3C49", al:"c", wrap:1, bd:"t"};
  gset(g, r, 0, "Modèle", H); gset(g, r, 1, "Libellé", H); gset(g, r, 2, "Destination", H);
  for (var i = 0; i < nT; i++) gset(g, r, 3 + i, "", H);
  gset(g, r, 3, "Quantités commandées par taille", H); if (nT > 1) gmerge(g, r, 3, r, 2 + nT);
  gset(g, r, 3 + nT, "Total", H);
  for (i = 0; i < et.length; i++) gset(g, r, 4 + nT + i, "", H);
  gset(g, r, 4 + nT, "Avancement par étape (pièces)", H); if (et.length > 1) gmerge(g, r, 4 + nT, r, 3 + nT + et.length);
  ["NC", VUE === "gadh" ? "Reste à retourner" : "Reste à expédier", "%"].forEach(function(h, k){ gset(g, r, 4 + nT + et.length + k, h, H); });
  [0, 1, 2, 3 + nT].concat([4 + nT + et.length, 5 + nT + et.length, 6 + nT + et.length]).forEach(function(c){ gset(g, r + 1, c, "", H); gmerge(g, r, c, r + 1, c); });
  T.forEach(function(z, k){ gset(g, r + 1, 3 + k, z, H); });
  et.forEach(function(st, k){ gset(g, r + 1, 4 + nT + k, STAGE_SHORT[st], H); });
  g.rows[r].h = 15; g.rows[r + 1].h = 15; g.sticky = r + 2; r += 2;
  var mTop = r, mModel = null;
  D.groupes.forEach(function(x, idx){
    if (x.model !== mModel){ if (idx) gmerge(g, mTop, 0, r - 1, 0); mTop = r; mModel = x.model; }
    var m = D.fmm[x.lib] && D.fmm[x.lib].m, B = {sz:9, al:"c", bd:"t"}, zebra = idx % 2 ? "F7F9FB" : "";
    gset(g, r, 0, r === mTop ? x.model : "", {b:1, sz:9, al:"c", bd:"t", wrap:1});
    gset(g, r, 1, x.lib, m ? {sz:9, al:"l", bd:"t", bg:m[5], fg:m[6], wrap:1} : {sz:9, al:"l", bd:"t", wrap:1});
    gset(g, r, 2, x.client, {sz:9, al:"c", bd:"t", bg:zebra});
    T.forEach(function(z, k){ gset(g, r, 3 + k, x.qte[z] || "", {sz:9, al:"c", bd:"t", bg:zebra}); });
    gset(g, r, 3 + nT, x.fr, {b:1, sz:9.5, al:"c", bd:"t", bg:"EEF3F8"});
    et.forEach(function(st, k){ var v = x.s[st] || 0; gset(g, r, 4 + nT + k, v || "", {sz:9, al:"c", bd:"t", bg:v >= x.fr && v ? "E2F0D9" : zebra}); });
    var nc2 = 0; STG_KEYS.forEach(function(st){ nc2 += x.n[st] || 0; });
    var reste = Math.max(0, x.fr - (x.s[fin] || 0)), p = x.fr ? Math.round((x.s[fin] || 0) / x.fr * 100) : 0;
    gset(g, r, 4 + nT + et.length, nc2 || "", {sz:9, al:"c", bd:"t", fg:"C00000", b:nc2 ? 1 : 0, bg:zebra});
    gset(g, r, 5 + nT + et.length, reste || "—", {b:1, sz:9, al:"c", bd:"t", bg:zebra});
    gset(g, r, 6 + nT + et.length, Math.min(100, p) + " %", {sz:9, al:"c", bd:"t", fg:p >= 100 ? "00803C" : "000000", b:p >= 100 ? 1 : 0, bg:zebra});
    g.rows[r].h = x.lib.length > 30 || x.model.length > 18 ? 22 : 15; r++;
  });
  if (D.groupes.length) gmerge(g, mTop, 0, r - 1, 0);
  var RT = {b:1, sz:9.5, al:"c", bd:"m", bg:"DDE4EC"};
  for (var c = 0; c < nc; c++) gset(g, r, c, "", RT);
  gset(g, r, 0, "TOTAL", RT); gmerge(g, r, 0, r, 2);
  T.forEach(function(z, k){ var v = 0; D.groupes.forEach(function(x){ v += x.qte[z] || 0; }); gset(g, r, 3 + k, v || "", RT); });
  gset(g, r, 3 + nT, tot.fr, RT); et.forEach(function(st, k){ gset(g, r, 4 + nT + k, tot.s[st] || 0, RT); });
  gset(g, r, 4 + nT + et.length, tot.n || "", RT); gset(g, r, 5 + nT + et.length, Math.max(0, tot.fr - (tot.s[fin] || 0)), RT); gset(g, r, 6 + nT + et.length, Math.min(100, pct) + " %", RT);
  g.rows[r].h = 17; r += 2;
  gset(g, r, 0, "Par client : " + Object.keys(cl).sort().map(function(k){ return k + " " + fmt(cl[k]) + " pièces"; }).join("  ·  "), {sz:9, al:"l", fg:"404040"}); gmerge(g, r, 0, r, nc - 1);
  return g;
}
function rapportPage2(D){
  var et = rapportEtapes(), nc = 3 + et.length;
  var g = {cols:[34, 9, 9].concat(et.map(function(){ return 16; })), rows:[], merges:[], landscape:true, onePage:true, plein:true};
  rapportEntete(g, nc, "Étapes, dates et non-conformités", D);
  var etat = [], nomsEtat = VUE === "gadh" ? null : STATE_NAMES;
  D.groupes.forEach(function(x){ x.etat.forEach(function(v, i){ etat[i] = (etat[i] || 0) + v; }); });
  var kp = [];
  var apres = 0; for (var e = 4; e < etat.length; e++) apres += etat[e] || 0;
  if (VUE === "gadh") kp = [["Envoyées, pas encore lancées", fmt(Math.max(0, etat[2] || 0))], ["En assemblage", fmt(etat[3] || 0)], ["Retournées à TEK-TREND", fmt(apres)]];
  else STATE_NAMES.forEach(function(n, i){ if (etat[i]) kp.push([n, fmt(etat[i])]); });
  if (!kp.length) kp = [["Aucune pièce en cours", "—"]];
  var r = 2; gset(g, r, 0, "Situation actuelle des pièces (chaque pièce compte dans la dernière étape atteinte)", {b:1, sz:10, al:"l"}); gmerge(g, r, 0, r, nc - 1); r++;
  rapportKpis(g, r, nc, kp.slice(0, Math.min(kp.length, nc))); r += 3;
  var H = {b:1, sz:9, fg:"FFFFFF", bg:"0B3C49", al:"c", wrap:1, bd:"t"};
  ["Libellé", "Destination", "Commandé"].concat(et.map(function(st){ return stageName(st); })).forEach(function(h, k){ gset(g, r, k, h, H); });
  g.rows[r].h = 26; r++;
  D.groupes.forEach(function(x, idx){
    var m = D.fmm[x.lib] && D.fmm[x.lib].m, zebra = idx % 2 ? "F7F9FB" : "", maxL = 1;
    gset(g, r, 0, x.lib, m ? {sz:9, al:"l", bd:"t", bg:m[5], fg:m[6], wrap:1} : {sz:9, al:"l", bd:"t", wrap:1});
    gset(g, r, 1, x.client, {sz:9, al:"c", bd:"t", bg:zebra}); gset(g, r, 2, x.fr, {b:1, sz:9, al:"c", bd:"t", bg:zebra});
    et.forEach(function(st, k){
      var v = x.s[st] || 0, d = x.dates[st] || {}, ds = Object.keys(d), n = x.n[st] || 0;
      var txt = v ? fmt(v) + (n ? "  (NC " + n + ")" : "") + (ds.length ? "\n" + (ds.length > 3 ? ds[0] + " → " + ds[ds.length - 1] + " (" + ds.length + " dates)" : ds.join(" · ")) : "") : "";
      maxL = Math.max(maxL, txt ? txt.split("\n").length : 1);
      gset(g, r, 3 + k, txt, {sz:8.5, al:"c", bd:"t", wrap:1, bg:v && v >= x.fr ? "E2F0D9" : zebra, fg:n ? "C00000" : "000000"});
    });
    g.rows[r].h = maxL > 1 || x.lib.length > 34 ? 24 : 15; r++;
  });
  var nm = ncParMotif(D.lot);
  r++;
  if (nm.tot){
    gset(g, r, 0, "Non-conformités par motif (" + fmt(nm.tot) + " pièces)", {b:1, sz:10, al:"l"}); gmerge(g, r, 0, r, nc - 1); r++;
    nm.motifs.slice(0, 8).forEach(function(k){ var o = nm.t[k];
      gset(g, r, 0, k, {sz:9, al:"l", bd:"t"}); gset(g, r, 1, o.tot, {b:1, sz:9, al:"c", bd:"t", fg:"C00000"}); gset(g, r, 2, Math.round(o.tot / nm.tot * 100) + " %", {sz:9, al:"c", bd:"t"});
      gset(g, r, 3, nm.stages.filter(function(st){ return o[st]; }).map(function(st){ return STAGE_SHORT[st] + " " + o[st]; }).join(" · "), {sz:9, al:"l", bd:"t"}); gmerge(g, r, 3, r, nc - 1); r++; });
  } else { gset(g, r, 0, "Aucune pièce non conforme sur ce lot.", {sz:9.5, al:"l", fg:"00803C"}); gmerge(g, r, 0, r, nc - 1); }
  return g;
}
function fluxSheets(lot){ var D = rapportDonnees(lot); return [{name:"Rapport", grid:rapportPage1(D), first:1}, {name:"Étapes et dates", grid:rapportPage2(D)}]; }

function exportFlux(lot, base, pdf){
  var f = base + "_" + lot + "_" + today().replace(/-/g,"");
  if (pdf) saveFile(f + ".pdf", pdfBuild(fluxSheets(lot).map(function(x){ return x.grid; })));
  else saveFile(f + ".xlsx", xlsxBuild(fluxSheets(lot)));
}
function exportSuivi(){ exportFlux(ui.lot, "Flux", false); }
function exportSuiviPdf(){ exportFlux(ui.lot, "Flux", true); }
/* un fichier par centre : kind "c" = PROGES (coupe), "a" = GADH (assemblage) */
function nomFicheCentre(kind){ return "Consommation_" + ({c:"PROGES", a:"GADH", m:"COMMANDE"}[kind]) + "_" + ui.lot + "_" + today().replace(/-/g,""); }
/* fiches Excel / PDF : seulement les modèles et les tailles qui ont une quantité */
function grilleFiche(kind){ return kind === "m" ? ficheCommandeGrid(ui.lot) : ficheGrid(ui.lot, ui.client, kind, true); }
function exportFiches(kind){
  kind = kind === "a" || kind === "m" ? kind : "c";
  saveFile(nomFicheCentre(kind) + ".xlsx", xlsxBuild([{name:{c:"PROGES", a:"GADH", m:"COMMANDE"}[kind], grid:grilleFiche(kind), first:1}]));
}
function exportFichesPdf(kind){
  kind = kind === "a" || kind === "m" ? kind : "c";
  saveFile(nomFicheCentre(kind) + ".pdf", pdfBuild([grilleFiche(kind)]));
}
function exportFichesCentre(centre, pdf){
  var g = ficheGrid(ui.lot, "*", "c", true, centre), nom = "Consommation_" + centre + "_" + ui.lot + "_" + today().replace(/-/g, "");
  if (pdf) saveFile(nom + ".pdf", pdfBuild([g])); else saveFile(nom + ".xlsx", xlsxBuild([{name:centre, grid:g, first:1}]));
}
function exportCommande(year, pdf){
  var g = commandeGrid(ui.lot, year, "*"), nom = nomFichier("Commande_" + ui.lot);
  if (pdf) saveFile(nom + ".pdf", pdfBuild([g])); else saveFile(nom + ".xlsx", xlsxBuild([{name:"COMMANDE " + ui.lot, grid:g, first:1}]));
}

/* ---------- Mise en forme « tableau Excel » : une grille (cellules, fusions, styles) servant à l'écran ET à l'export .xlsx ---------- */
/* clé nomenclature, code patronage, model, nom (fiche), couleur, fond nom, texte nom, fond couleur, texte couleur, groupe fusion A/B, groupe fusion Tissu */
var FM = [
 ["PHARMA_HOMME COL V NOIR","PHARMA_HOMME","PHARMA_HOMME","PHARMA_HOMME COL V NOIR","Noir","595959","FFFFFF","000000","FFFFFF",0,0],
 ["PHARMA_HOMME COL V GRIS","PHARMA_HOMME","PHARMA_HOMME","PHARMA_HOMME COL V GRIS","GRIS","D9D9D9","000000","D9D9D9","000000",0,2],
 ["PHARMA_HOMME COL V SABLE","PHARMA_HOMME","PHARMA_HOMME","PHARMA_HOMME COL V SABLE","BEIGE","DEDC86","000000","DEDC86","000000",0,1],
 ["PHARMA_FEMME COL V NOIR","PHARMA_FEMME COL V","PHARMA_FEMME COL V","PHARMA_FEMME COL_V NOIR","Noir","595959","FFFFFF","000000","FFFFFF",1,3],
 ["PHARMA_FEMME COL V ROSE POUDRE","PHARMA_FEMME COL V","PHARMA_FEMME COL V","PHARMA_FEMME COL_V ROSE","ROSE","FFC0CB","000000","FFC0CB","000000",1,4],
 ["PHARMA_FEMME COL ROND NOIR","PHARMA_FEMME COL ROND","PHARMA_FEMME COL ROND","PHARMA_FEMME COL ROND NOIR","Noir","595959","FFFFFF","000000","FFFFFF",2,5],
 ["PHARMA_FEMME COL ROND ROSE POUDRE","PHARMA_FEMME COL ROND","PHARMA_FEMME COL ROND","PHARMA_FEMME COL ROND ROSE","ROSE","FFC0CB","000000","FFC0CB","000000",2,6],
 ["Tee-shirt Sport homme noir","Sport-H-Re-Mi","Sport-H-Re-Mi","Tee-shirt Sport homme noir","Noir","595959","FFFFFF","000000","FFFFFF",3,7],
 ["Tee-shirt Sport femme noir","Sport-F-Re-Mi","Sport-F-Re-Mi","Tee-shirt Sport femme noir","Noir","595959","FFFFFF","000000","FFFFFF",4,8],
 ["Gilet homme noir","Medilyne Homme","Gilet-H-Noir","Gilet homme noir","Noir","595959","FFFFFF","000000","FFFFFF",5,9],
 ["Gilet femme noir","Medilyne Femme","Gilet-F-Noir","Gilet femme noir","Noir","595959","FFFFFF","000000","FFFFFF",6,9],
 ["LYNE PRO homme gris","Gilet Homme","Pro Homme","LYNE PRO homme gris","Gris","666666","FFFFFF","666666","FFFFFF",7,10],
 ["LYNE PRO femme gris","Gilet Femme","Pro Femme","LYNE PRO femme gris","Gris","666666","FFFFFF","666666","FFFFFF",8,10],
 ["LYNE FLEX homme gris","Medilyne Homme","Flex Homme","LYNE FLEX homme gris","Cloud","D9D9D9","000000","D9D9D9","000000",9,11],
 ["LYNE FLEX femme gris","Medilyne Femme","Flex Femme","LYNE FLEX femme gris","Cloud","D9D9D9","000000","D9D9D9","000000",10,11]
];
var G_COLS = [19.7,19.7,37.6,13.3,7,7.5,9,19,3,19,12.6];   /* largeurs (caractères Excel) colonnes A..K */
function mkGrid(ncols){ return {cols:G_COLS.slice(0, ncols), rows:[], merges:[]}; }
function gset(g, r, c, v, st){
  while (g.rows.length <= r) g.rows.push({h:15, cells:[]});
  g.rows[r].cells[c] = {v:v, st:st || {}};
}
function gmerge(g, r1, c1, r2, c2){ if (r1 === r2 && c1 === c2) return; g.merges.push([r1,c1,r2,c2]); }
function roundv(x){ return Math.round(x*100)/100; }

/* fiche de commande pour un centre : kind "c" = coupe (PROGES), "a" = assemblage (GADH) */
/* compact : sans les modèles ni les tailles à 0 (fiches Excel et PDF) */
function ficheGrid(lot, client, kind, compact, centre){
  var c = conso(lot, client), by = {}, nom = nomIndex(lot);
  c.rows.forEach(function(r){ var b = by[r.lib] || (by[r.lib] = {sizes:{}, tot:0, ml1:0, ml2:0}); b.sizes[r.size] = (b.sizes[r.size] || 0) + r.cut; b.tot += r.cut; b.ml1 += kind === "c" ? r.needC : r.needA; b.ml2 += kind === "a" ? r.needA2 : 0; });
  var libs = libList(), blocks = [], used = {};
  /* fiche de coupe : seulement les modèles coupés par ce centre (PROGES, MMGT ou TEK-TREND) */
  if (kind === "c"){ centre = centre || "PROGES"; libs = libs.filter(function(li){ return centreCoupe(li.model) === centre; }); }
  if (kind === "a") libs = libs.filter(function(li){ return !horsGadh(li); });   /* fiche d'assemblage GADH : sans l'exosquelette */
  FM.forEach(function(m){ var li = libs.filter(function(l){ return l.lib === m[0]; })[0]; if (li){ blocks.push({m:m, li:li}); used[m[0]] = 1; } });
  var gx = 100;
  libs.forEach(function(li){ if (!used[li.lib]) blocks.push({m:[li.lib, li.model, li.model, li.lib, "", "FFFFFF","000000","FFFFFF","000000", gx, gx++], li:li}); });
  var g = mkGrid(8), RED = "FF0000", GREEN = "00B050"; g.plein = true; g.landscape = true; g.onePage = true;
  var name = kind === "c" ? centre : "GADH";
  var T = {b:1, sz:11, fg:GREEN, al:"c", bd:"m"};
  gset(g, 0, 0, "Commande", T); gset(g, 0, 1, "", T); gmerge(g, 0, 0, 0, 1);
  gset(g, 0, 2, lot || "", T);
  gset(g, 0, 3, "Consommation Tissu : " + name, T); for (var k = 4; k <= 7; k++) gset(g, 0, k, "", T); gmerge(g, 0, 3, 0, 7);
  g.rows[0].h = 18; gset(g, 1, 0, "", null); g.rows[1].h = 4.5;
  var HD = {b:1, sz:10, fg:"C00000", al:"c", wrap:1, bd:"m"};
  ["Code Patronage","Model","Nom","Couleur","Taille","Qté","Conso Bistrech","Nomenclature: Tissu"].forEach(function(h, i){ gset(g, 2, i, h, HD); });
  g.rows[2].h = 26.25; g.sticky = 3;
  var r = 3, fab = {}, forder = [], blockTop = [], gsA = {}, gsH = {};
  blocks.forEach(function(b, bi){
    var m = b.m, li = b.li, d = by[li.lib] || {sizes:{}, tot:0, ml1:0, ml2:0};
    var tz = compact ? li.sizes.filter(function(z){ return d.sizes[z] > 0; }) : li.sizes;
    if (!tz.length) return;
    var n = tz.length, top = r;
    var n1 = nom[refP(li.lib, li.sizes[0])] || {t1:"", t2:"", cc:0, ca:0, ca2:0};
    var t1 = n1.t1, t2 = kind === "a" ? n1.t2 : "";
    var conv = 0;
    if (kind === "c") conv = ccCoupe(li.lib, li.sizes[0], n1); else if (d.tot) conv = d.ml1 / d.tot;
    tz.forEach(function(s, i){
      var rr = r + i;
      gset(g, rr, 2, m[3], {sz:10, fg:m[6], bg:m[5], al:"l", bd:"t"});
      gset(g, rr, 3, m[4], {sz:11, fg:m[8], bg:m[7], al:"c", bd:"t"});
      gset(g, rr, 4, s, {b:1, sz:10, al:"c", bd:"t"});
      gset(g, rr, 5, d.sizes[s] ? d.sizes[s] : "", {sz:11, al:"c", bd:"t"});
      gset(g, rr, 6, i === 0 && conv ? Math.round(conv * 1000) / 1000 : "", {sz:11, al:"c", bd:"t"});
      g.rows[rr].h = 14.1;
    });
    var tr = r + n, RT = {b:1, sz:10, fg:RED, al:"c", bd:"t"};
    gset(g, tr, 2, "", RT); gset(g, tr, 3, "", RT); gset(g, tr, 4, "", RT);
    gset(g, tr, 5, d.tot || "", RT); gset(g, tr, 6, d.ml1 ? roundv(d.ml1) : "", RT); g.rows[tr].h = 14.1;
    var htxt = t1 ? (t1 + (t2 ? " + " + t2 : "")) : "";
    blockTop.push({top:top, end:tr, m:m, htxt:htxt});
    function add(f, v){ if (!f) return; if (!(f in fab)){ fab[f] = 0; forder.push(f); } fab[f] += v; }
    add(t1, d.ml1); add(t2, d.ml2);
    r = tr + 1;
  });
  /* fusions : Code Patronage + Model par groupe, Tissu par groupe */
  var gA = {}, gH = {};
  blockTop.forEach(function(b){
    var a = gA[b.m[9]] || (gA[b.m[9]] = {top:b.top, end:b.end, code:b.m[1], model:b.m[2]}); a.end = b.end;
    var h = gH[b.m[10]] || (gH[b.m[10]] = {top:b.top, end:b.end, txt:b.htxt}); h.end = b.end;
  });
  Object.keys(gA).forEach(function(k){ var a = gA[k], S1 = {b:1, sz:11, al:"c", bd:"t"};
    for (var rr = a.top; rr <= a.end; rr++){ gset(g, rr, 0, rr === a.top ? a.code : "", S1); gset(g, rr, 1, rr === a.top ? a.model : "", S1); }
    gmerge(g, a.top, 0, a.end, 0); gmerge(g, a.top, 1, a.end, 1); });
  Object.keys(gH).forEach(function(k){ var h = gH[k], S2 = {b:1, sz:10, al:"c", wrap:1, bd:"t"};
    for (var rr = h.top; rr <= h.end; rr++) gset(g, rr, 7, rr === h.top ? h.txt : "", S2);
    gmerge(g, h.top, 7, h.end, 7); });
  /* Besoin total en tissu : tableau sous la fiche (colonnes C:D) */
  var bt0 = r + 1, TT = {b:1, sz:11, fg:"FFFFFF", bg:"1D3557", al:"c", bd:"t"}, TH = {b:1, sz:10, fg:"C00000", al:"c", bd:"t"};
  g.screenRows = r;
  /* « Qté envoyée » : enlèvements du stock (onglet Stock) pour cette commande et ce centre */
  var env = envoyeParTissu(lot, name), showEnv = stockDispo();
  function envCell(rr, val, st){ if (!showEnv) return; gset(g, rr, 4, val, st); gset(g, rr, 5, "", st); gmerge(g, rr, 4, rr, 5); }
  gset(g, bt0, 2, "Consommation totale en tissu", TT); for (var tc = 3; tc <= (showEnv ? 5 : 3); tc++) gset(g, bt0, tc, "", TT); gmerge(g, bt0, 2, bt0, showEnv ? 5 : 3);
  gset(g, bt0 + 1, 2, "Réf (tissu)", TH); gset(g, bt0 + 1, 3, "Qté (ML)", TH); envCell(bt0 + 1, "Qté envoyée", TH);
  var sumML = 0, sumEnv = 0;
  forder.forEach(function(f, i){ gset(g, bt0 + 2 + i, 2, f, {b:1, sz:10, al:"l", bd:"t"}); gset(g, bt0 + 2 + i, 3, roundv(fab[f]), {sz:11, al:"c", bd:"t"}); envCell(bt0 + 2 + i, roundv(env[f] || 0), {sz:11, al:"c", bd:"t"}); sumML += fab[f]; sumEnv += env[f] || 0; });
  var bt1 = bt0 + 2 + forder.length;
  gset(g, bt1, 2, "TOTAL", {b:1, sz:10, fg:"FF0000", al:"l", bd:"t"}); gset(g, bt1, 3, roundv(sumML), {b:1, sz:11, fg:"FF0000", al:"c", bd:"t"}); envCell(bt1, roundv(sumEnv), {b:1, sz:11, fg:"FF0000", al:"c", bd:"t"});
  g.colle = kind === "a" ? c.colle : 0; g.colleEnv = kind === "a" ? (env.__colle || 0) : 0; g.showEnv = showEnv;
  if (g.colle || g.colleEnv){   /* colle adhésive (assemblage GADH) : sous le total tissu, hors total des mètres */
    gset(g, bt1 + 1, 2, "Colle adhésive (" + S.colleU + ")", {b:1, sz:10, al:"l", bd:"t"}); gset(g, bt1 + 1, 3, roundv(g.colle), {b:1, sz:11, al:"c", bd:"t"}); envCell(bt1 + 1, roundv(g.colleEnv), {b:1, sz:11, al:"c", bd:"t"});
    bt1++;
  }
  /* matières de la nomenclature consommées à cette étape (ex. colle VIX à l'assemblage GADH), hors tissus */
  g.extra = [];
  var bm = besoinsMatieres(lot), et = kind === "c" ? centre : "GADH";
  Object.keys(bm).sort().forEach(function(ref){
    var a = art(ref); if (!bm[ref][et] || a.fam === "Tissu" || ref === REF_COLLE_LEG) return;
    var e = env.__refs[ref] || 0; g.extra.push([ref, a.des, a.u, bm[ref][et], e]);
    gset(g, bt1 + 1, 2, a.des + " (" + a.u + ")", {b:1, sz:10, al:"l", bd:"t", wrap:1}); gset(g, bt1 + 1, 3, roundv(bm[ref][et]), {b:1, sz:11, al:"c", bd:"t"}); envCell(bt1 + 1, roundv(e), {b:1, sz:11, al:"c", bd:"t"});
    g.rows[bt1 + 1].h = 26; bt1++;
  });
  g.keep = [bt0, bt1]; g.sumML = roundv(sumML); g.sumEnv = roundv(sumEnv);
  g.fabs = forder.map(function(f){ return [f, roundv(fab[f]), roundv(env[f] || 0)]; });
  g.name = name; g.isFiche = true;
  return g;
}

/* fiche de commande au format de la commande initiale PERCKO :
   « Commande: MOIS » | LOT | ANNEE, puis Model | LIBELLE | Taille | NEOLYS | ALLOGA | Total | Total du libellé,
   seulement les modèles et les tailles commandés, ligne TOTAL ; sur une seule page.
   client = "*" (ou vide) : tous les clients de la commande ; sinon une seule colonne client. */
var MOIS = ["JANVIER","FÉVRIER","MARS","AVRIL","MAI","JUIN","JUILLET","AOÛT","SEPTEMBRE","OCTOBRE","NOVEMBRE","DÉCEMBRE"];
function commandeGrid(lot, year, client){
  return window.pkExports.etatCommandeGrid(null, lot, {commande:true, client:client && client !== "*" ? client : "", annee:year});
}

/* ---------- rendu écran ---------- */
function gridHTML(g){
  var mAt = {}, cov = {}, noSticky = true, tbl = el("table", {class:"xl"}), cg = el("colgroup");
  g.merges.forEach(function(m){ mAt[m[0] + "," + m[1]] = m; for (var r = m[0]; r <= m[2]; r++) for (var c = m[1]; c <= m[3]; c++) if (r !== m[0] || c !== m[1]) cov[r + "," + c] = 1; });
  g.cols.forEach(function(w, i){ cg.appendChild(el("col", {style:"width:" + Math.round((g.isFiche && i < 2 && !PC ? 15 : w) * (PC ? 7 : 5.8) + 4) + "px"})); });
  tbl.appendChild(cg);
  var tb = el("tbody"), top = 0;
  g.rows.forEach(function(row, ri){
    if (g.screenRows && ri >= g.screenRows) return;
    var tr = el("tr", {style:"height:" + Math.round(row.h * 1.3) + "px"});
    for (var c = 0; c < g.cols.length; c++){
      if (cov[ri + "," + c]) continue;
      var cell = row.cells[c], st = cell ? cell.st : {}, td = el("td");
      var m = mAt[ri + "," + c];
      if (m){ if (m[2] > m[0]) td.rowSpan = m[2] - m[0] + 1; if (m[3] > m[1]) td.colSpan = m[3] - m[1] + 1; }
      if (cell){
        td.textContent = cell.v === null || cell.v === undefined ? "" : (typeof cell.v === "number" ? fmt(cell.v, cell.v % 1 ? 2 : 0) : String(cell.v));
        var css = "font-size:" + Math.round((st.sz || 10) * (PC ? 1.3 : 1.1)) + "px;";
        if (st.b) css += "font-weight:700;";
        css += "color:#" + (st.fg || "000000") + ";";
        if (st.bg) css += "background:#" + st.bg + ";";
        css += "text-align:" + (st.al === "l" ? "left" : st.al === "r" ? "right" : "center") + ";";
        if (st.bd) css += "border:" + (st.bd === "m" ? "2px" : "1px") + " solid #000;";
        if (st.wrap || (g.isFiche && c < 2)) css += "white-space:" + (/\n/.test(String(cell.v)) ? "pre-line" : "normal") + ";overflow-wrap:break-word;";
        if (!noSticky && g.sticky && ri < g.sticky) css += "position:sticky;z-index:3;box-shadow:0 -2px 0 0 #fff;top:" + (ri === 0 ? 0 : ri === 1 ? 24 : 30) + "px;" + (st.bg ? "" : "background:#fff;");
        td.setAttribute("style", css);
      }
      if (!noSticky && !cell && g.sticky && ri < g.sticky) td.setAttribute("style", "position:sticky;z-index:3;box-shadow:0 -2px 0 0 #fff;top:" + (ri === 0 ? 0 : ri === 1 ? 24 : 30) + "px;background:#fff");
      tr.appendChild(td);
    }
    tb.appendChild(tr);
  });
  tbl.appendChild(tb);
  return tbl;
}

/* ---------- écriture PDF (A4, polices standard Helvetica, sans bibliothèque) ---------- */
var HN = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
var HB = HN.slice();
(function(){ var up = "ABCDEFGHIJKLMNOPQRSTUVWXYZ", ub = [722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611], lo = "abcdefghijklmnopqrstuvwxyz", lb = [556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500];
  for (var i = 0; i < 26; i++){ HB[up.charCodeAt(i) - 32] = ub[i]; HB[lo.charCodeAt(i) - 32] = lb[i]; } })();
function pdfW(t, size, bold){ var w = 0, tb = bold ? HB : HN; t = String(t).normalize("NFD").replace(/[̀-ͯ]/g, ""); for (var i = 0; i < t.length; i++){ var c = t.charCodeAt(i) - 32; w += (c >= 0 && c < 95 ? tb[c] : 556); } return w * size / 1000; }
/* caractères Unicode courants -> codes WinAnsi (sinon « ? » dans le PDF) */
var PDF_WIN = {"\u2014":"\x97", "\u2013":"\x96", "\u2019":"\x92", "\u2018":"\x91", "\u201C":"\x93", "\u201D":"\x94", "\u2026":"\x85", "\u20AC":"\x80", "\u0153":"\x9C", "\u0152":"\x8C", "\u2022":"\x95", "\u2192":"->", "\u2190":"<-", "\u202F":" ", "\u2009":" "};
function pdfTxt(t){ return String(t).replace(/[\u2014\u2013\u2019\u2018\u201C\u201D\u2026\u20AC\u0153\u0152\u2022\u2192\u2190\u202F\u2009]/g, function(c){ return PDF_WIN[c]; }).replace(/[^\x20-\xFF]/g, "?").replace(/[\\()]/g, "\\$&"); }
function pdfRGB(h){ h = h || "000000"; return (parseInt(h.slice(0,2),16)/255).toFixed(3) + " " + (parseInt(h.slice(2,4),16)/255).toFixed(3) + " " + (parseInt(h.slice(4,6),16)/255).toFixed(3); }
/* fiche sur une seule page (g.onePage) : choisit portrait ou paysage, celui où le texte est le plus grand
   (une fiche longue passe en portrait, une fiche large et courte en paysage). Renvoie "portrait" ou "landscape". */
function oriUnePage(g){
  if (!g || !g.onePage || g.fixeOri) return g && g.landscape ? "landscape" : "portrait";   /* g.fixeOri : orientation choisie par l'utilisateur */
  var tot = 0, hT = 0; g.cols.forEach(function(w){ tot += w * 5.35; }); g.rows.forEach(function(r){ hT += r.h; });
  function note(pays){ var W = (pays ? 841.89 : 595.28) - 56, H = (pays ? 595.28 : 841.89) - 58, sc = Math.min(g.plein ? 1.8 : 1.15, W / tot), kv = Math.min(1, H / (hT * sc * 1.05)); return {n:sc * Math.min(1, kv * 1.3), serre:kv * 1.3 < 1}; }
  /* on ne change l'orientation prévue que si la fiche y serait trop serrée */
  var ici = note(!!g.landscape), autre = note(!g.landscape);
  if (ici.serre && autre.n > ici.n * 1.1) g.landscape = !g.landscape;
  return g.landscape ? "landscape" : "portrait";
}
function pdfBuild(grids){   /* grids : [grid, ...] ; une ou plusieurs fiches à la suite */
  var PW0 = 595.28, PH0 = 841.89, M = 28, pages = [], PW = PW0, PH = PH0;
  function range(a, b){ var o = []; for (var i = a; i < b; i++) o.push(i); return o; }
  grids.forEach(function(g){
    /* g.format = "A3" (sinon A4) ; g.pied = texte de bas de page, avec « Page x / y » */
    oriUnePage(g);
    var W0 = g.format === "A3" ? 841.89 : PW0, H0 = g.format === "A3" ? 1190.55 : PH0, bas = g.pied ? 16 : 0;
    PW = g.landscape ? H0 : W0; PH = g.landscape ? W0 : H0;
    var colPt = g.cols.map(function(w){ return w * 5.35; }), total = 0; colPt.forEach(function(w){ total += w; });
    var sc = Math.min(g.plein ? 1.8 : 1.15, (PW - 2 * M) / total);   /* g.plein : le tableau occupe toute la largeur de la page A4 */
    /* g.onePage : toute la fiche sur une seule page — la largeur reste pleine, les lignes sont resserrées
       (hauteur minimale lisible ; au-delà, la suite passe sur une autre page) */
    var kv = 1;
    if (g.onePage){ var hTot = 0; g.rows.forEach(function(r){ hTot += r.h; }); kv = Math.min(1, (PH - 2 * M - bas - 2) / (hTot * sc * 1.05)); }
    var x0 = M + ((PW - 2 * M) - total * sc) / 2;
    var cx = [0]; colPt.forEach(function(w, i){ cx.push(cx[i] + w * sc); });
    var rh = g.rows.map(function(r){ var v = r.h * sc * 1.05; return kv < 1 ? Math.max(v * kv, Math.min(v, 5)) : v; }), nh = g.sticky || 0;
    var hdrH = 0; for (var i = 0; i < nh; i++) hdrH += rh[i];
    function legal(r){ for (var k = 0; k < g.merges.length; k++){ var m = g.merges[k]; if (m[0] < r && r <= m[2]) return false; } if (g.keep && g.keep[0] < r && r <= g.keep[1]) return false; return true; }
    var start = nh, sauts = (g.breaks || []).slice().sort(function(a, b){ return a - b; });
    while (start < g.rows.length){
      var avail = PH - 2 * M - hdrH - bas, used = 0, end = start, lastLegal = -1, lim = g.rows.length;
      for (var sb = 0; sb < sauts.length; sb++) if (sauts[sb] > start){ lim = sauts[sb]; break; }
      while (end < lim && used + rh[end] <= avail){ used += rh[end]; end++; if (end >= g.rows.length || legal(end)) lastLegal = end; }
      if (end < lim) end = lastLegal > start ? lastLegal : Math.max(end, start + 1);
      pages.push({g:g, rows:range(0, nh).concat(range(start, end)), cx:cx, x0:x0, sc:sc, rh:rh, PW:PW, PH:PH, serre:kv < 1});
      start = end;
    }
  });
  var contents = [];
  pages.forEach(function(p, pi){
    var g = p.g, c = "", y = p.PH - M, pos = {}, cov = {}, mAt = {};
    g.merges.forEach(function(m){ mAt[m[0] + "," + m[1]] = m; for (var r = m[0]; r <= m[2]; r++) for (var cc = m[1]; cc <= m[3]; cc++) if (r !== m[0] || cc !== m[1]) cov[r + "," + cc] = 1; });
    p.rows.forEach(function(ri){ pos[ri] = y; y -= p.rh[ri]; });
    p.rows.forEach(function(ri){
      var row = g.rows[ri];
      for (var ci = 0; ci < g.cols.length; ci++){
        var cell = row.cells[ci]; if (!cell || cov[ri + "," + ci]) continue;
        var st = cell.st || {}, m = mAt[ri + "," + ci], r2e = m ? m[2] : ri, c2e = m ? m[3] : ci;
        if (!(r2e in pos)) r2e = ri;
        var x = p.x0 + p.cx[ci], w = p.cx[c2e + 1] - p.cx[ci], top = pos[ri], h = top - (pos[r2e] - p.rh[r2e]);
        if (st.bg) c += pdfRGB(st.bg) + " rg " + x.toFixed(2) + " " + (top - h).toFixed(2) + " " + w.toFixed(2) + " " + h.toFixed(2) + " re f\n";
        if (st.bd) c += "0 0 0 RG " + (st.bd === "m" ? "1.2" : "0.45") + " w " + x.toFixed(2) + " " + (top - h).toFixed(2) + " " + w.toFixed(2) + " " + h.toFixed(2) + " re S\n";
        var v = cell.v; if (v === "" || v === null || v === undefined) continue;
        var txt = typeof v === "number" ? fmt(v, v % 1 ? 2 : 0).replace(/[  ]/g, " ") : String(v);
        var size = (st.sz || 10) * p.sc * 0.92, bold = !!st.b, lines = txt.split("\n");
        if (p.serre) size = Math.min(size, h * 0.78);   /* lignes resserrées : police à la hauteur de la ligne */
        if (lines.length === 1 && pdfW(txt, size, bold) > w - 4 && (st.wrap || ci < 2)){
          lines = []; var cur = "";
          txt.split(/(?<=[ _-])/).forEach(function(wd){ if (cur && pdfW(cur + wd, size, bold) > w - 4){ lines.push(cur.trim()); cur = wd; } else cur += wd; });
          if (cur) lines.push(cur.trim());
        }
        /* sur une seule page : si le texte coupé ne tient pas en hauteur, une seule ligne en police réduite */
        if (p.serre && lines.length * size * 1.12 > h - 1){ lines = [lines.join(" ")]; size = Math.max(3, Math.min(size, (w - 4) / pdfW(lines[0], 1, bold))); }
        var lh = size * 1.12, block = lines.length * lh, ty = top - h / 2 + block / 2 - size * 0.82;
        c += "q " + x.toFixed(2) + " " + (top - h).toFixed(2) + " " + w.toFixed(2) + " " + h.toFixed(2) + " re W n BT /" + (bold ? "F2" : "F1") + " " + size.toFixed(2) + " Tf " + pdfRGB(st.fg) + " rg\n";
        lines.forEach(function(ln, k){
          var tw = pdfW(ln, size, bold), tx = st.al === "l" ? x + 3 : st.al === "r" ? x + w - 3 - tw : x + (w - tw) / 2;
          c += "1 0 0 1 " + tx.toFixed(2) + " " + (ty - k * lh).toFixed(2) + " Tm (" + pdfTxt(ln) + ") Tj\n";
        });
        c += "ET Q\n";
      }
    });
    /* logo (JPEG) aux emplacements prévus pour l'Excel : position en EMU (1 pt = 12700 EMU) */
    if (g.img && g.anchors) g.anchors.forEach(function(a){
      if (!(a.row in pos)) return;
      var w = a.cx / 12700 * p.sc, h = a.cy / 12700 * p.sc, x = p.x0 + p.cx[a.col] + (a.colOff || 0) / 12700 * p.sc, top = pos[a.row] - (a.rowOff || 0) / 12700 * p.sc;
      c += "q " + w.toFixed(2) + " 0 0 " + h.toFixed(2) + " " + x.toFixed(2) + " " + (top - h).toFixed(2) + " cm /Im1 Do Q\n"; p.img = 1;
    });
    if (g.pied){
      var fy = M * 0.5, ft = pdfTxt(g.pied), num = "Page " + (pi + 1) + " / " + pages.length, nw = pdfW(num, 8, false);
      c += "0.6 0.6 0.6 RG 0.4 w " + M + " " + (fy + 11) + " m " + (p.PW - M).toFixed(2) + " " + (fy + 11) + " l S\n";
      c += "BT /F1 8 Tf 0.35 0.35 0.35 rg 1 0 0 1 " + M + " " + fy.toFixed(2) + " Tm (" + ft + ") Tj ET\n";
      c += "BT /F1 8 Tf 0.35 0.35 0.35 rg 1 0 0 1 " + (p.PW - M - nw).toFixed(2) + " " + fy.toFixed(2) + " Tm (" + pdfTxt(num) + ") Tj ET\n";
    }
    contents.push(c);
  });
  var n = pages.length, out = "%PDF-1.4\n", offs = [], i, imgG = null;
  pages.forEach(function(p){ if (p.img && !imgG) imgG = p.g.img; });
  function obj(id, body){ offs[id] = out.length; out += id + " 0 obj\n" + body + "\nendobj\n"; }
  /* dimensions d'un JPEG (marqueur SOF) */
  function jpegTaille(b){ var i2 = 2; while (i2 < b.length){ if (b[i2] !== 0xFF){ i2++; continue; } var mk = b[i2 + 1], ln = (b[i2 + 2] << 8) + b[i2 + 3]; if (mk >= 0xC0 && mk <= 0xCF && mk !== 0xC4 && mk !== 0xC8 && mk !== 0xCC) return {h:(b[i2 + 5] << 8) + b[i2 + 6], w:(b[i2 + 7] << 8) + b[i2 + 8], comp:b[i2 + 9]}; i2 += 2 + ln; } return null; }
  var imgId = 5 + 2 * n, imgT = imgG ? jpegTaille(imgG) : null; if (!imgT) imgG = null;
  obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
  var kids = []; for (i = 0; i < n; i++) kids.push((5 + 2 * i) + " 0 R");
  obj(2, "<< /Type /Pages /Kids [" + kids.join(" ") + "] /Count " + n + " >>");
  obj(3, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  obj(4, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
  for (i = 0; i < n; i++){
    obj(5 + 2 * i, "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + pages[i].PW + " " + pages[i].PH + "] /Resources << /Font << /F1 3 0 R /F2 4 0 R >>" + (imgG ? " /XObject << /Im1 " + imgId + " 0 R >>" : "") + " >> /Contents " + (6 + 2 * i) + " 0 R >>");
    obj(6 + 2 * i, "<< /Length " + contents[i].length + " >>\nstream\n" + contents[i] + "endstream");
  }
  if (imgG){ var bin = ""; for (i = 0; i < imgG.length; i++) bin += String.fromCharCode(imgG[i]);
    obj(imgId, "<< /Type /XObject /Subtype /Image /Width " + imgT.w + " /Height " + imgT.h + " /ColorSpace " + (imgT.comp === 1 ? "/DeviceGray" : imgT.comp === 4 ? "/DeviceCMYK" : "/DeviceRGB") + " /BitsPerComponent 8 /Filter /DCTDecode /Length " + imgG.length + " >>\nstream\n" + bin + "\nendstream"); }
  var xr = out.length, cnt = 5 + 2 * n + (imgG ? 1 : 0);
  out += "xref\n0 " + cnt + "\n0000000000 65535 f \n";
  for (i = 1; i < cnt; i++) out += ("0000000000" + offs[i]).slice(-10) + " 00000 n \n";
  out += "trailer\n<< /Size " + cnt + " /Root 1 0 R >>\nstartxref\n" + xr + "\n%%EOF";
  var u = new Uint8Array(out.length); for (i = 0; i < out.length; i++) u[i] = out.charCodeAt(i) & 255;
  return u;
}

/* ---------- écriture .xlsx (zip sans compression, styles, fusions) ---------- */
var CRCT = (function(){ var t = [], c, n, k; for (n = 0; n < 256; n++){ c = n; for (k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(b){ var c = 0xFFFFFFFF; for (var i = 0; i < b.length; i++) c = CRCT[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
function zipStore(files){
  var enc = new TextEncoder(), parts = [], cd = [], off = 0;
  function u16(n){ return [n & 255, (n >>> 8) & 255]; } function u32(n){ return [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255]; }
  files.forEach(function(f){
    var nb = enc.encode(f.name), db = (f.data instanceof Uint8Array) ? f.data : enc.encode(f.data), crc = crc32(db);
    var lh = [].concat(u32(0x04034b50), u16(20), u16(0x0800), u16(0), u16(0), u16(0x21), u32(crc), u32(db.length), u32(db.length), u16(nb.length), u16(0));
    parts.push(new Uint8Array(lh), nb, db);
    cd.push([].concat(u32(0x02014b50), u16(20), u16(20), u16(0x0800), u16(0), u16(0), u16(0x21), u32(crc), u32(db.length), u32(db.length), u16(nb.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(off)), Array.prototype.slice.call(nb));
    off += lh.length + nb.length + db.length;
  });
  var cdLen = 0; cd.forEach(function(a){ cdLen += a.length; });
  var flat = []; cd.forEach(function(a){ flat = flat.concat(a); });
  parts.push(new Uint8Array(flat));
  parts.push(new Uint8Array([].concat(u32(0x06054b50), u16(0), u16(0), u16(files.length), u16(files.length), u32(cdLen), u32(off), u16(0))));
  var total = 0; parts.forEach(function(p){ total += p.length; });
  var out = new Uint8Array(total), o = 0; parts.forEach(function(p){ out.set(p, o); o += p.length; });
  return out;
}
function xesc(s){ return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"); }
function colName(i){ var s = ""; i++; while (i > 0){ var m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }
/* noms définis du classeur : filtre automatique (g.filter) et lignes de titre répétées à l'impression (g.printTitles = [première, dernière]) */
function nomsDefinis(sheets){
  var d = [];
  sheets.forEach(function(sh, i){
    var g = sh.grid, nom = "'" + String(sh.name).replace(/[\\\/\?\*\[\]:]/g, " ").slice(0, 31).replace(/'/g, "''") + "'";
    if (g.filter){ var m = /^([A-Z]+)(\d+):([A-Z]+)(\d+)$/.exec(g.filter); if (m) d.push('<definedName name="_xlnm._FilterDatabase" localSheetId="' + i + '" hidden="1">' + xesc(nom + "!$" + m[1] + "$" + m[2] + ":$" + m[3] + "$" + m[4]) + '</definedName>'); }
    if (g.printTitles) d.push('<definedName name="_xlnm.Print_Titles" localSheetId="' + i + '">' + xesc(nom + "!$" + (g.printTitles[0] + 1) + ":$" + (g.printTitles[1] + 1)) + '</definedName>');
  });
  return d.length ? "<definedNames>" + d.join("") + "</definedNames>" : "";
}
function xlsxBuild(sheets){   /* sheets : [{name, grid}] */
  var sst = [], sstIdx = {};
  function sstId(t){ if (!(t in sstIdx)){ sstIdx[t] = sst.length; sst.push(t); } return sstIdx[t]; }
  var fonts = [], fills = [], xfs = [], fk = {}, flk = {}, xk = {};
  function fontId(st){ var k = (st.sz || 10) + "|" + (st.b ? 1 : 0) + "|" + (st.fg || "000000"); if (!(k in fk)){ fk[k] = fonts.length; fonts.push('<font>' + (st.b ? '<b/>' : '') + '<sz val="' + (st.sz || 10) + '"/><color rgb="FF' + (st.fg || "000000") + '"/><name val="Arial"/><family val="2"/></font>'); } return fk[k]; }
  function fillId(st){ if (!st.bg) return 0; if (!(st.bg in flk)){ flk[st.bg] = fills.length + 2; fills.push('<fill><patternFill patternType="solid"><fgColor rgb="FF' + st.bg + '"/><bgColor indexed="64"/></patternFill></fill>'); } return flk[st.bg]; }
  function xf(st){
    var k = JSON.stringify([st.sz, st.b, st.fg, st.bg, st.al, st.wrap, st.bd, st.nf]);
    if (!(k in xk)){ xk[k] = xfs.length + 1;
      var bd = st.bd === "m" ? 2 : st.bd === "t" ? 1 : 0, al = st.al === "l" ? "left" : st.al === "r" ? "right" : st.al === "c" ? "center" : "general";
      /* format des nombres : st.nf = "pct" (0,0 %), "int" (# ##0) */
      var nf = st.nf === "pct" ? 164 : st.nf === "int" ? 3 : 0;
      xfs.push('<xf numFmtId="' + nf + '"' + (nf ? ' applyNumberFormat="1"' : '') + ' fontId="' + fontId(st) + '" fillId="' + fillId(st) + '" borderId="' + bd + '" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="' + al + '" vertical="center"' + (st.wrap ? ' wrapText="1"' : '') + '/></xf>'); }
    return xk[k];
  }
  fontId({sz:10});  /* police 0 = défaut */
  var sheetXml = sheets.map(function(sh){
    var g = sh.grid, x = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0"' + (sh.first ? ' tabSelected="1"' : '') + '>' + (g.sticky ? '<pane ySplit="' + g.sticky + '" topLeftCell="A' + (g.sticky + 1) + '" activePane="bottomLeft" state="frozen"/>' : '') + '</sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>';
    g.cols.forEach(function(w, i){ x += '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"' + (g.hide && g.hide.indexOf(i) >= 0 ? ' hidden="1"' : '') + '/>'; });
    x += '</cols><sheetData>';
    /* g.onePage : une seule page à l'impression (Excel réduit l'échelle) ; lignes un peu resserrées pour rester lisible */
    oriUnePage(g);
    var kx = 1; if (g.onePage){ var hx0 = 0; g.rows.forEach(function(r0){ hx0 += r0.h; }); kx = Math.min(1, (g.landscape ? 520 : 770) / hx0); }
    g.rows.forEach(function(row, ri){
      var szMax = 0; row.cells.forEach(function(c0){ if (c0 && c0.v !== "" && c0.v !== null && c0.v !== undefined) szMax = Math.max(szMax, (c0.st && c0.st.sz) || 10); });
      var ht = kx < 1 ? Math.round(Math.max(row.h * kx, Math.min(row.h, szMax * 1.3 + 1)) * 4) / 4 : row.h;
      x += '<row r="' + (ri + 1) + '" ht="' + ht + '" customHeight="1">';
      for (var c = 0; c < g.cols.length; c++){
        var cell = row.cells[c]; if (!cell) continue;
        var ref = colName(c) + (ri + 1), s = xf(cell.st), v = cell.v;
        /* formule (cell.f, sans « = ») avec sa valeur calculée (recalculée par Excel à l'ouverture) */
        if (cell.f) x += '<c r="' + ref + '" s="' + s + '"' + (typeof v === "number" ? '' : ' t="str"') + '><f>' + xesc(cell.f) + '</f>' + (v === "" || v === null || v === undefined ? '' : '<v>' + xesc(String(v)) + '</v>') + '</c>';
        else if (v === "" || v === null || v === undefined) x += '<c r="' + ref + '" s="' + s + '"/>';
        else if (typeof v === "number") x += '<c r="' + ref + '" s="' + s + '"><v>' + v + '</v></c>';
        else x += '<c r="' + ref + '" s="' + s + '" t="s"><v>' + sstId(String(v)) + '</v></c>';
      }
      x += '</row>';
    });
    x += '</sheetData>';
    if (g.filter) x += '<autoFilter ref="' + g.filter + '"/>';
    if (g.merges.length){ x += '<mergeCells count="' + g.merges.length + '">'; g.merges.forEach(function(m){ x += '<mergeCell ref="' + colName(m[1]) + (m[0] + 1) + ':' + colName(m[3]) + (m[2] + 1) + '"/>'; }); x += '</mergeCells>'; }
    x += '<pageMargins left="0.5" right="0.5" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="' + (g.landscape ? "landscape" : "portrait") + '" fitToWidth="1" fitToHeight="' + (g.onePage ? 1 : 0) + '"/>';
    if (g.breaks && g.breaks.length) x += '<rowBreaks count="' + g.breaks.length + '" manualBreakCount="' + g.breaks.length + '">' + g.breaks.map(function(r){ return '<brk id="' + r + '" max="16383" man="1"/>'; }).join("") + '</rowBreaks>';
    if (sh.image && sh.anchors && sh.anchors.length) x += '<drawing r:id="rId1"/>';
    return x + '</worksheet>';
  });
  var styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="0.0%"/></numFmts><fonts count="' + fonts.length + '">' + fonts.join("") + '</fonts><fills count="' + (fills.length + 2) + '"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' + fills.join("") + '</fills>' +
    '<borders count="3"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color auto="1"/></left><right style="thin"><color auto="1"/></right><top style="thin"><color auto="1"/></top><bottom style="thin"><color auto="1"/></bottom><diagonal/></border><border><left style="medium"><color auto="1"/></left><right style="medium"><color auto="1"/></right><top style="medium"><color auto="1"/></top><bottom style="medium"><color auto="1"/></bottom><diagonal/></border></borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="' + (xfs.length + 1) + '"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' + xfs.join("") + '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
  var files = [
    {name:"[Content_Types].xml", data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpeg" ContentType="image/jpeg"/><Default Extension="png" ContentType="image/png"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>' + sheets.map(function(s, i){ return s.image && s.anchors && s.anchors.length ? '<Override PartName="/xl/drawings/drawing' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>' : ''; }).join("") + '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>' + sheets.map(function(s, i){ return '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'; }).join("") + '</Types>'},
    {name:"_rels/.rels", data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>'},
    {name:"docProps/core.xml", data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:creator>TEK-TREND</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">' + new Date().toISOString().slice(0, 19) + 'Z</dcterms:created></cp:coreProperties>'},
    {name:"docProps/app.xml", data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Microsoft Excel</Application></Properties>'},
    {name:"xl/workbook.xml", data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView xWindow="0" yWindow="0" windowWidth="16000" windowHeight="9000"/></bookViews><sheets>' + sheets.map(function(s, i){ return '<sheet name="' + xesc(s.name.replace(/[\\\/\?\*\[\]:]/g, " ").slice(0, 31)) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>'; }).join("") + '</sheets>' + nomsDefinis(sheets) + '<calcPr calcId="152511" fullCalcOnLoad="1"/></workbook>'},
    {name:"xl/_rels/workbook.xml.rels", data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + sheets.map(function(s, i){ return '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>'; }).join("") + '<Relationship Id="rId' + (sheets.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId' + (sheets.length + 2) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/></Relationships>'},
    {name:"xl/styles.xml", data:styles},
    {name:"xl/sharedStrings.xml", data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="' + sst.length + '" uniqueCount="' + sst.length + '">' + sst.map(function(t){ return '<si><t xml:space="preserve">' + xesc(t) + '</t></si>'; }).join("") + '</sst>'}
  ];
  sheetXml.forEach(function(x, i){ files.push({name:"xl/worksheets/sheet" + (i + 1) + ".xml", data:x}); });
  /* images (logo) : une image par feuille, placée à plusieurs endroits (sh.image = {data:Uint8Array, ext}, sh.anchors = [{row, col, cx, cy}] en EMU) */
  sheets.forEach(function(sh, i){
    if (!(sh.image && sh.anchors && sh.anchors.length)) return;
    var n = i + 1, ext = sh.image.ext || "jpeg", R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
    files.push({name:"xl/worksheets/_rels/sheet" + n + ".xml.rels", data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="' + R + '/drawing" Target="../drawings/drawing' + n + '.xml"/></Relationships>'});
    files.push({name:"xl/drawings/_rels/drawing" + n + ".xml.rels", data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="' + R + '/image" Target="../media/image' + n + '.' + ext + '"/></Relationships>'});
    files.push({name:"xl/drawings/drawing" + n + ".xml", data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="' + R + '">' +
      sh.anchors.map(function(a, k){ return '<xdr:oneCellAnchor><xdr:from><xdr:col>' + a.col + '</xdr:col><xdr:colOff>' + (a.colOff || 0) + '</xdr:colOff><xdr:row>' + a.row + '</xdr:row><xdr:rowOff>' + (a.rowOff || 0) + '</xdr:rowOff></xdr:from><xdr:ext cx="' + a.cx + '" cy="' + a.cy + '"/>' +
        '<xdr:pic><xdr:nvPicPr><xdr:cNvPr id="' + (k + 2) + '" name="Logo ' + (k + 1) + '"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr><xdr:blipFill><a:blip r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill>' +
        '<xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + a.cx + '" cy="' + a.cy + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor>'; }).join("") + '</xdr:wsDr>'});
    files.push({name:"xl/media/image" + n + "." + ext, data:sh.image.data});
  });
  return zipStore(files);
}

/* ---------- interface ---------- */
function refreshSelectors(){
  var lots = sortedUnique(S.lines.map(function(l){ return l.lot; }).concat(ui.lot ? [ui.lot] : []));
  var sl = document.getElementById("selLot"); sl.innerHTML = "";
  if (!lots.length) sl.appendChild(el("option", {value:"", text:"(aucun lot)"}));
  lots.forEach(function(x){ sl.appendChild(el("option", {value:x, text:x})); });
  if (lots.indexOf(ui.lot) < 0) ui.lot = lots.length ? lots[lots.length-1] : "";
  sl.value = ui.lot;
  ui.client = "*";
}
var ICONS = {
  dash:'<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
  cmd:'<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4h6v3H9z"/><path d="M8.5 12h7M8.5 16h5"/>',
  fiche:'<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/>',
  suivi:'<path d="M4 20V4M4 20h16"/><path d="M8 16v-5M12 16V8M16 16v-3"/>',
  flux:'<path d="M4 8h13l-3-3M20 16H7l3 3"/>',
  stock:'<path d="M3 8l9-5 9 5v12H3z"/><path d="M7 20v-7h10v7M7 16h10"/>',
  arch:'<path d="M4 6h16v4H4zM6 10v9h12v-9M10 14h4"/>',
  exp:'<path d="M3 7l9-4 9 4v10l-9 4-9-4z"/><path d="M3 7l9 4 9-4M12 11v10"/>',
  doc:'<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6M9 8h3"/>',
  reg:'<path d="M5 6h14M5 12h14M5 18h14"/><circle cx="9" cy="6" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="8" cy="18" r="2"/>'
};
var TABS = [["dash","Tableau","▦"],["cmd","Commandes","1"],["fiche","Fiches","2"],["suivi","Suivi","3"],["flux","Flux","4"],["exp","Exports","5"],["doc","Documents","📄"],["stock","Stock","▤"],["arch","Archive","▣"],["reg","Réglages","⚙"]];
function tabIcon(k){ var b = el("b"); b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + ICONS[k] + "</svg>"; return b; }
if (VUE === "gadh") TABS = [["dash","Tableau","▦"],["flux","Flux","4"],["fiche","Fiche GADH","2"],["suivi","Suivi","3"],["doc","Documents","📄"],["arch","Archive","▣"]];
if (RETOURS) TABS = [["flux","Fiche retours","4"]];
function drawTabs(){
  var t = document.getElementById("tabs"); t.innerHTML = ""; t.className = TABS.length > 7 ? "n8" : "";
  TABS.forEach(function(x){ t.appendChild(el("button", {class:ui.tab === x[0] ? "on" : "", onclick:function(){ ui.tab = x[0]; if (x[0] === "flux"){ ui.sxOpen = false; ui.pend = null; } render(); }}, tabIcon(x[0]), el("span", {text:x[1]}))); });
}
/* tableaux défilants de la vue : leur position est gardée quand l'écran est redessiné */
var SCROLLERS = ".tw,.xlwrap";
function render(keepScroll){
  if (RETOURS) ui.tab = "flux";   /* profil Retours GADH : la fiche des retours seulement */
  var v = document.getElementById("view");
  var sy = v.scrollTop, sx = Array.prototype.map.call(v.querySelectorAll(SCROLLERS), function(e){ return [e.scrollLeft, e.scrollTop]; });
  if (typeof STOCK_VUE !== "undefined" && STOCK_VUE){ v.innerHTML = ""; stockVue(v); if (keepScroll) v.scrollTop = sy; else v.scrollTop = 0; return; }
  refreshSelectors(); drawTabs(); v.innerHTML = ""; libellesExo(ui.lot);
  ({dash:vDash, cmd:vCmd, fiche:vFiches, suivi:vSuivi, flux:vFlux, exp:function(x){ if (typeof vExports === "function") vExports(x); }, doc:function(x){ if (typeof vDocuments === "function") vDocuments(x); }, stock:vStock, arch:vArch, reg:vReg})[ui.tab](v);
  if (keepScroll){ v.scrollTop = sy; Array.prototype.forEach.call(v.querySelectorAll(SCROLLERS), function(e,i){ if (sx[i]){ e.scrollLeft = sx[i][0]; e.scrollTop = sx[i][1]; } }); }
  else v.scrollTop = 0;
}
/* après une commande enregistrée ou importée : pièces des exports rattachées automatiquement (10/12/2026) */
function rattacherExports(){
  if (!(window.pkExports && pkExports.rattacherTout) || lectureSeule()) return "";
  var r = {n:0, err:[]}; try { r = pkExports.rattacherTout(); } catch (e) { return ""; }
  if (r.n) persist();
  return (r.n ? " · " + fmt(r.n) + " pièce(s) d'export rattachée(s)" : "") + (r.err.length ? " · à rattacher à la main : " + r.err.join(", ") : "");
}
/* avant chaque enregistrement : relire les données les plus récentes connues de GTM (mouvements, fiches ; dans la Gestion de
   stock, aussi les articles et les commandes). Les contrôles de stock portent ainsi toujours sur l'état actuel. */
function docsChanges(){ var docs = HOST.lireDocs(), ids = Object.keys(docs); return !(ids.length === Object.keys(lastSaved).length && ids.every(function(id){ return lastSaved[id] === JSON.stringify(docs[id]); })); }
function actualiserAvantEcriture(){
  if (!HOST || VUE === "gadh") return;
  if (typeof STOCK_VUE !== "undefined" && STOCK_VUE && !dirty && docsChanges()) loadHost(); else chargerStock();
}
function commit(fn, okMsg){
  if (lectureSeule()){ toast("Lecture seule : votre profil permet de consulter, pas de modifier."); return false; }
  try { actualiserAvantEcriture(); } catch (e) { console.error(e); }
  try { fn(); } catch (e) { toast(e.message); if (!ui.gardeForm) render(true); return false; }
  persist(); if (okMsg) toast(okMsg); render(true); return true;
}
function sizeGrid(prefix, sizes){
  var g = el("div", {class:"grid7"});
  SZ.forEach(function(s){
    var ok = !sizes || sizes.indexOf(s) >= 0;
    var i = el("input", {type:"number", inputmode:"numeric", min:"0", id:prefix + s});
    if (!ok){ i.disabled = true; i.title = "Taille absente de la nomenclature"; }
    g.appendChild(el("label", {text:s}, i));
  });
  return g;
}
function sel(options, value, id){
  var s = el("select", id ? {id:id} : null);
  options.forEach(function(o){ s.appendChild(el("option", {value:o[0], text:o[1]})); });
  if (value != null) s.value = value;
  return s;
}
function confirmBtn(label, cls, action){
  var armed = false, t;
  var b = el("button", {class:"btn small " + cls, text:label, onclick:function(){
    if (!armed){ armed = true; b.textContent = "Confirmer ?"; t = setTimeout(function(){ armed = false; b.textContent = label; }, 3000); return; }
    clearTimeout(t); action();
  }});
  return b;
}

/* colonnes d'une commande, sur la même feuille (comme la commande papier) :
   les clients NEOLYS et ALLOGA, puis les produits FLÉCHÉS et VESTIAIRES (modèle avec flèches blanches).
   FLÉCHÉS et VESTIAIRES ne sont pas des clients : le client (NEOLYS ou ALLOGA) se choisit à la création des cartons,
   par la nature de l'export. */
var CLIENTS_CMD = ["NEOLYS", "ALLOGA", "FLÉCHÉS", "VESTIAIRES"];
var PRODUITS_SPECIAUX = ["FLÉCHÉS", "VESTIAIRES"];
/* FLÉCHÉS et VESTIAIRES : des pièces comme les autres (avec flèches / vestiaires), livrées presque toujours chez NEOLYS (27/11/2026) */
var DEST_SPECIAUX = "NEOLYS";
function estSpecial(c){ return PRODUITS_SPECIAUX.indexOf(c) >= 0; }
/* libellé d'une pièce FLÉCHÉS / VESTIAIRES sur les documents d'export : « LIBELLÉ · FLÉCHÉS » */
function libAvecType(lib, sp){ return sp ? lib + " · " + sp : lib; }
function libBase(lib){ lib = String(lib); var i = lib.lastIndexOf(" · "); return i > 0 && estSpecial(lib.slice(i + 3)) ? lib.slice(0, i) : lib; }
function clientsCommande(lot){ return CLIENTS_CMD.concat(sortedUnique(S.lines.filter(function(l){ return lot && l.lot === lot; }).map(function(l){ return l.client; })).filter(function(c){ return CLIENTS_CMD.indexOf(c) < 0; })); }
/* toutes les références de la nomenclature, plus celles déjà saisies dans la commande (tous clients) */
function libsCommande(lot){
  var libs = libList().map(function(l){ return {lib:l.lib, model:l.model, sizes:l.sizes.slice()}; }), by = {};
  libs.forEach(function(l){ by[l.lib] = l; });
  S.lines.forEach(function(x){ if (!lot || x.lot !== lot) return; var l = by[x.lib]; if (!l){ l = by[x.lib] = {lib:x.lib, model:x.model, sizes:[]}; libs.push(l); } if (l.sizes.indexOf(x.size) < 0){ l.sizes.push(x.size); l.sizes.sort(function(a, b){ return sizeIdx(a) - sizeIdx(b); }); } });
  return libs;
}
/* Une commande ALLOGA ne contient que PHARMA-HOMME col V noir (S→XXXL) et PHARMA-FEMME col V noir (XS→XXL) */
var ALLOGA_ONLY = {"PHARMA_HOMME COL V NOIR":["S","M","L","XL","XXL","XXXL"], "PHARMA_FEMME COL V NOIR":["XS","S","M","L","XL","XXL"]};
function clientLibs(lot, cli){
  var libs = libList().map(function(l){ return {lib:l.lib, model:l.model, sizes:l.sizes.slice()}; });
  if (cli === "ALLOGA") libs = libs.filter(function(l){ return l.lib in ALLOGA_ONLY; }).map(function(l){ l.sizes = l.sizes.filter(function(s){ return ALLOGA_ONLY[l.lib].indexOf(s) >= 0; }); return l; });
  var by = {}; libs.forEach(function(l){ by[l.lib] = l; });
  S.lines.forEach(function(x){            /* lignes déjà saisies : toujours affichées */
    if (x.lot !== lot || x.client !== cli) return;
    var l = by[x.lib]; if (!l){ l = by[x.lib] = {lib:x.lib, model:x.model, sizes:[]}; libs.push(l); }
    if (l.sizes.indexOf(x.size) < 0){ l.sizes.push(x.size); l.sizes.sort(function(a,b){ return sizeIdx(a) - sizeIdx(b); }); }
  });
  return libs;
}
/* Importer une commande depuis un fichier Excel (13/12/2026) : bouton visible dès « Nouvelle commande ».
   Modèle des commandes (feuilles PK…, LOT, quantités NEOLYS / ALLOGA par modèle et taille) → aperçu puis import ;
   sinon fichier PERCKO (feuilles « COMMANDE NEOLYS » / « COMMANDE ALLOGA »). */
function boutonImportExcel(texte, complement){
  var fi = el("input", {type:"file", accept:".xlsx,.xlsm", style:"display:none"});
  fi.addEventListener("change", function(){ var f = fi.files[0]; fi.value = ""; if (!f) return;
    if (complement){ ui.cmdEd = null; pkComplements.importer(f, ui.lot); return; }
    readWorkbook(f).then(function(sheets){
      var L = window.pkImportCommandes ? pkImportCommandes.lireClasseur(sheets) : [];
      if (L.length){ ui.cmdEd = null; render(); pkImportCommandes.importer(f); return; }
      var r; try { r = importOrder(sheets, ""); } catch (e){ toast(e.message); return; }
      ui.cmdEd = null; persist(); var rx = rattacherExports(); ui.lot = r.lot; ui.client = "*"; render();
      toast("Commande " + r.lot + " importée : " + r.sheets.filter(function(x){ return x.pcs; }).map(function(x){ return x.name + " → " + Object.keys(x.pcs).map(function(k){ return k + " " + fmt(x.pcs[k]); }).join(", "); }).join(" · ") + (r.unknown.length ? " · absents de la nomenclature : " + r.unknown.slice(0, 4).join(", ") : "") + rx);
    }).catch(function(e){ toast(e.message); });
  });
  return el("span", null, el("button", {class:"btn", "data-import-excel":complement ? "cpl" : "cmd", text:texte, onclick:function(){ fi.click(); }}), fi);
}
/* --- 1. Commandes : la feuille « COMMANDE <CLIENT> » du fichier PERCKO (Model fusionné, LIBELLE, Taille, Quantité, Total) ; seule la colonne Quantité se saisit --- */
function vCmd(v){
var clients = sortedUnique(S.lines.map(function(l){ return l.client; }).concat(["NEOLYS","ALLOGA"]));
  if (!ui.cmdClient) ui.cmdClient = (ui.client !== "*" && ui.client) ? ui.client : "NEOLYS";
  var cli = ui.cmdClient, libs = clientLibs(ui.lot, cli);
  var cn = ui.cmdEd ? null : carteNumeros(); if (cn) v.appendChild(cn);
  vCmdSaisie(v, clients, cli, libs);
  if (ui.cmdEd) return;
  /* importer une commande (fichier PERCKO, ou modèle avec historique) */
  var res = el("div", {class:"importres"});
  var file = el("input", {type:"file", accept:".xlsx,.xlsm", id:"fImport"});
  v.appendChild(el("details", {class:"card"}, el("summary", {text:"Importer un fichier de commande PERCKO (Excel)"}),
    el("p", {class:"mut", text:"Feuilles « COMMANDE NEOLYS » / « COMMANDE ALLOGA » (Model, LIBELLE, Taille, Quantité ou FR, lot en en-tête). Réimporter met à jour les quantités."}),
    file, el("p", null, el("button", {class:"btn", text:"Importer", onclick:function(){
      if (!file.files.length){ toast("Choisissez un fichier .xlsx"); return; }
      readWorkbook(file.files[0]).then(function(sheets){
        var r; try { r = importOrder(sheets, ""); } catch (e) { toast(e.message); res.innerHTML = ""; res.appendChild(el("div", {class:"msg err", text:e.message})); return; }
        persist(); var rx = rattacherExports(); ui.lot = r.lot; ui.client = "*"; render();
        var box = el("div", {class:"msg"}, "Lot " + r.lot + " importé." + rx);
        r.sheets.forEach(function(s){ box.appendChild(el("div", {text:"• " + s.name + " : " + (s.skipped ? "ignorée (" + s.skipped + ")" : s.created + " créée(s), " + s.updated + " mise(s) à jour")})); });
        if (r.unknown.length) box.appendChild(el("div", {class:"msg err", text:"Absents de la nomenclature : " + r.unknown.join(", ")}));
        var holder = document.getElementById("view").querySelector(".importres"); if (holder){ holder.innerHTML = ""; holder.appendChild(box); }
      }).catch(function(e){ toast(e.message); });
    }})), res));

  if (window.carteImportCommandes && !lectureSeule()) v.appendChild(window.carteImportCommandes());
}
/* commande choisie : consultation (Modifier, Supprimer, Nouvelle) ou saisie en brouillon,
   enregistrée seulement après « Valider » et confirmation du message récapitulatif */
function vCmdSaisie(v, clients, cli, libs){
  var E = ui.cmdEd;
  if (E && !E.st) E.st = {};   /* statuts (note par libellé : « Manque tissu »…) */
  /* une saisie en cours sur une autre commande (changée en haut de l'écran) est abandonnée */
  if (E && !E.nouveau && E.lot !== ui.lot){ ui.cmdEd = E = null; toast("Modification non enregistrée abandonnée."); }
  var existe = !!ui.lot && S.lines.some(function(l){ return l.lot === ui.lot; }), RO = lectureSeule();
  var lotV = E ? (E.nouveau ? E.lot : E.lotN || ui.lot) : ui.lot;
  var yr0 = (S.lines.filter(function(l){ return l.lot === ui.lot; })[0] || {}).year || (lotMonth(ui.lot) ? lotMonth(ui.lot).y : new Date().getFullYear());
  var yr = E && E.year !== undefined ? E.year : (E && E.nouveau ? (lotMonth(E.lot) ? lotMonth(E.lot).y : new Date().getFullYear()) : yr0);
  var liv = E && E.liv !== undefined ? E.liv : (E && E.nouveau ? "" : (S.lots[ui.lot] || {}).livraison || "");
  function cle(c, lib, z){ return c + "|" + lib + "|" + z; }
  function qEnr(c, lib, z){ if (E && (E.nouveau || E.cpl)) return 0; var ln = findLine(ui.lot, c, lib, z); return ln ? ln.qty : 0; }
  function qVue(c, lib, z){ var k = cle(c, lib, z); return E && k in E.q ? E.q[k] : qEnr(c, lib, z); }

  /* ---- en-tête : commande affichée, boutons Modifier / Supprimer / Nouvelle ---- */
  var head = el("div", {class:"card"});
  if (E && E.cpl){   /* complément de commande (12/12/2026) : même feuille que la commande, on saisit les pièces EN PLUS */
    head.appendChild(el("div", {style:"display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:center"}, el("h2", {style:"margin:0 0 6px", text:"➕ Complément de la commande " + ui.lot}), boutonImportExcel("📤 Importer un fichier Excel", true)));
    head.appendChild(el("p", {class:"mut", style:"margin:0", text:"Saisissez seulement les pièces EN PLUS, comme sur la commande (NEOLYS, ALLOGA…). Après « Valider », vous choisissez la commande en cours à compléter : ses quantités s'ajoutent toutes seules, et le complément garde ses fiches de consommation (PROGES, GADH, TEK-TREND)."}));
  } else if (E){
    head.appendChild(el("div", {style:"display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:center"}, el("h2", {style:"margin:0 0 8px", text:E.nouveau ? "➕ Nouvelle commande" : "✏️ Modification de la commande " + ui.lot}),
      E.nouveau ? boutonImportExcel("📤 Importer un fichier Excel") : null));
    if (E.nouveau) head.appendChild(el("p", {class:"mut", style:"margin:0 0 8px", text:"Saisissez la commande ci-dessous, ou importez directement le fichier Excel (modèle, taille, quantité NEOLYS / ALLOGA) : il est lu tout seul et vérifié avant l'enregistrement."}));
    var iLot = el("input", {id:"mLot", value:lotV, placeholder:"PK202610-1"});
    iLot.addEventListener("change", function(){   /* toujours PK202701-1, -2… : complété tout seul (30/12/2026) */
      var t = cleanTxt(iLot.value).toUpperCase(), x = !E.nouveau && t === ui.lot ? t : lotPropose(t, E.nouveau ? "" : ui.lot); if (t && !x) toast(LOT_AIDE);
      if (E.nouveau) E.lot = x || t; else E.lotN = (x || t) === ui.lot ? "" : x || t; render(true); });
    var iYear = el("input", {id:"mYear", type:"number", inputmode:"numeric", value:yr});
    iYear.addEventListener("change", function(){ E.year = num(iYear.value); compter(); });
    var iLiv = el("input", {id:"mLiv", type:"date", value:liv});
    iLiv.addEventListener("change", function(){ E.liv = iLiv.value || ""; compter(); });
    /* date de saisie de la commande (« Commande reçue le … ») : aujourd'hui par défaut, modifiable, jamais dans le futur */
    var recCur = E.rec !== undefined ? E.rec : (E.nouveau ? today() : (S.lots[ui.lot] || {}).received || "");
    var iRec = el("input", {id:"mRec", type:"date", value:recCur, max:today()});
    iRec.addEventListener("change", function(){ var d = iRec.value || ""; if (d > today()){ toast("La date de saisie ne peut pas être dans le futur."); d = today(); iRec.value = d; } E.rec = d; compter(); });
    /* mois de la commande : automatique (lu dans le lot) ou choisi */
    var moisCur = E.mois !== undefined ? E.mois : (E.nouveau ? "" : String((S.lots[ui.lot] || {}).mois || "")), auto = lotMonthAuto(lotV);
    var iMois = el("select", {id:"mMois"});
    iMois.appendChild(el("option", {value:"", text:auto ? "Automatique : " + MOIS[auto.m - 1] : "— choisir —"}));
    MOIS.forEach(function(m, i){ iMois.appendChild(el("option", {value:String(i + 1), text:m})); });
    iMois.value = moisCur;
    iMois.addEventListener("change", function(){ E.mois = iMois.value; render(true); });
    var mEff = moisCur ? +moisCur : (auto ? auto.m : 0), suf = lotSuffixe(lotV);
    head.appendChild(el("div", {class:"row"}, el("label", {text:"LOT / REF"}, iLot), el("label", {text:"MOIS"}, iMois), el("label", {text:"ANNEE"}, iYear), el("label", {text:"DATE DE SAISIE"}, iRec), el("label", {text:"LIVRAISON PRÉVUE"}, iLiv)));
    head.appendChild(el("div", {class:"mut", style:"margin-top:6px", text:mEff ? "En-tête de la commande : COMMANDE : " + MOIS[mEff - 1] + (suf ? " -" + suf : "") + (moisCur ? " (mois choisi)" : " (mois lu dans le lot)") : "Astuce : le chiffre après l'année dans le lot est le n° du mois (PK202611-1 = novembre 2026, commande n° 1). Sinon, choisissez le mois."}));
  } else if (existe){
    var lmx = lotMonth(ui.lot), totx = 0; S.lines.forEach(function(l){ if (l.lot === ui.lot) totx += l.qty; });
    head.appendChild(el("h2", {style:"margin:0 0 4px", text:"📋 Commande " + ui.lot}));
    head.appendChild(el("div", {class:"mut", text:(lmx ? "Commande : " + libelleCommande(ui.lot) + " · " : "") + "Année " + yr0 + " · " + fmt(totx) + " pièces" + ((S.lots[ui.lot] || {}).received ? " · saisie le " + dmy(S.lots[ui.lot].received) : "") + ((S.lots[ui.lot] || {}).livraison ? " · livraison prévue le " + dmy(S.lots[ui.lot].livraison) : "") + (lotReady(ui.lot) ? " · validée" : " · à valider")}));
    if (!RO) head.appendChild(el("div", {class:"cm-act"},
      el("button", {class:"btn", text:"✏️ Modifier", onclick:function(){ ui.cmdEd = {lot:ui.lot, q:{}}; render(); }}),
      el("button", {class:"btn bad", text:"🗑 Supprimer", onclick:function(){ supprimerCommande(ui.lot); }}),
      el("button", {class:"btn sec", text:"➕ Nouvelle commande", onclick:function(){ ui.cmdEd = {nouveau:true, lot:"", q:{}}; render(); }})));
    head.appendChild(el("div", {class:"actions", style:"margin-top:8px"}, el("span", {class:"mut", style:"align-self:center;font-weight:700", text:"📄 Fiche de commande :"}),
      el("button", {class:"btn sec small", text:"📕 PDF", onclick:function(){ exportCommande(yr0, true); }}),
      el("button", {class:"btn sec small", text:"📗 Excel", onclick:function(){ exportCommande(yr0, false); }})));
    if (window.etatCommandeBoutons) head.appendChild(window.etatCommandeBoutons(ui.lot));
  } else {
    head.appendChild(el("h2", {style:"margin:0 0 4px", text:"📋 Commandes"}));
    head.appendChild(el("p", {class:"mut", text:"Aucune commande choisie. Choisissez une commande en haut de l'écran, ou créez-en une."}));
    if (!RO) head.appendChild(el("button", {class:"btn", text:"➕ Nouvelle commande", onclick:function(){ ui.cmdEd = {nouveau:true, lot:"", q:{}}; render(); }}));
  }
  v.appendChild(head);
  if (!E && !existe) return;

  /* ---- barre de saisie : nombre de modifications, Valider, Annuler ---- */
  var nbTxt = el("div", {class:"cm-n"});
  if (E){
    v.appendChild(el("div", {class:"card cm-barre"}, nbTxt,
      el("button", {class:"btn", text:"✔ Valider", onclick:function(){ confirmerSaisie(); }}),
      el("button", {class:"btn sec", text:"Annuler", onclick:function(){ var n = changements().length; if (n && !confirm("Abandonner " + n + " modification(s) non enregistrée(s) ?")) return; ui.cmdEd = null; render(); }})));
  }
  var stat = el("div", {class:"stat"});
  v.appendChild(stat);
  if (!E && !lotReady(ui.lot) && !RO){
    v.appendChild(el("div", {class:"card", style:"padding:10px 12px"},
      el("button", {class:"btn", style:"width:100%", text:"✔ Vérification faite : valider la commande et calculer les consommations", onclick:function(){ validateLot(ui.lot); }})));
  }
  /* ---- la commande sur une seule feuille, comme la commande papier :
     Model | LIBELLE | Taille | NEOLYS | ALLOGA | FLÉCHÉS | VESTIAIRES | Total | Total du libellé
     | SUIVI (automatique) : Statut | exporté (une colonne par export) | Emballés | Reste ---- */
  var lotT = E && (E.nouveau || E.cpl) ? "" : ui.lot, CL = clientsCommande(lotT), libsT = libsCommande(lotT);
  /* consultation : seulement les clients qui ont des quantités (ex. pas de FLÉCHÉS ni VESTIAIRES vides) ; saisie : tous (26/11/2026) */
  if (!E){ var CLq = CL.filter(function(c){ return libsT.some(function(li){ return li.sizes.some(function(z){ return qVue(c, li.lib, z) > 0; }); }); }); if (CLq.length) CL = CLq; }
  var SV = lotT && window.pkExports && pkExports.suiviCommande ? pkExports.suiviCommande(null, lotT) : null;
  var statuts = (S.lots[lotT] || {}).statuts || {};
  function stVue(lib){ return E && E.st && lib in E.st ? E.st[lib] : (statuts[lib] || ""); }
  function permis(c, lib, z){ return c !== "ALLOGA" || (ALLOGA_ONLY[lib] && ALLOGA_ONLY[lib].indexOf(z) >= 0) || qEnr(c, lib, z) > 0 || !!(E && E.cpl && findLine(ui.lot, c, lib, z)); }
  function totRef(lib, z){ var t = 0; CL.forEach(function(c){ t += qVue(c, lib, z); }); return t; }
  /* consultation : seulement les tailles commandées (ou déjà suivies) ; saisie : toutes */
  var blocs = libsT.map(function(li){ return {li:li, sizes:li.sizes.filter(function(z){ if (E) return true; if (totRef(li.lib, z) > 0) return true; var rs = SV && SV.R[li.lib + "|" + z]; return !!(rs && (rs.av || Object.keys(rs.ex).length)); })}; }).filter(function(b){ return b.sizes.length; });
  /* colonnes du suivi par date : expéditions hors export (« Expédié jj/mm ») et exports, dans l'ordre des dates */
  var COLS = SV ? SV.cols : [], nEx = COLS.length;
  /* sur téléphone : sans la colonne Model (le libellé la contient), libellé et taille fixés à gauche pendant le défilement */
  var TEL = !PC, nG = TEL ? 2 : 3;
  var t = el("table", {class:"xl cmdT" + (TEL ? " tel" : "")}), tb = el("tbody"), inputs = [], cellsTot = [], cellsLib = [], cellsReste = [], footCells = {};
  var W = PC ? {m:96, l:240, z:46, c:70, t:62, tl:64, st:110, e:72, emb:70, r:62} : {m:0, l:118, z:38, c:52, t:48, tl:52, st:90, e:58, emb:56, r:48};
  var cols = (TEL ? [] : [W.m]).concat([W.l, W.z]).concat(CL.map(function(){ return W.c; })).concat([W.t, W.tl]).concat(SV ? [W.st].concat(COLS.map(function(){ return W.e; })).concat([W.emb, W.r]) : []);
  var cg = el("colgroup"); cols.forEach(function(w){ cg.appendChild(el("col", {style:"width:" + w + "px"})); }); t.appendChild(cg);
  t.style.width = cols.reduce(function(a, b){ return a + b; }, 0) + "px";
  var h1 = el("tr", {class:"h1"}, el("th", {colspan:String(nG + CL.length + 2), class:"cmdTitre", text:(E && E.cpl ? "COMPLÉMENT · " : "") + (libelleCommande(lotT || (E && E.lot) || "") ? "COMMANDE : " + libelleCommande(lotT || (E && E.lot) || "") : "COMMANDE") + "   ·   LOT " + (lotT || (E && E.lot) || "—")}));
  if (SV) h1.appendChild(el("th", {colspan:String(1 + nEx + 2), class:"cmdSuivi", text:"SUIVI (automatique)"}));
  var h2 = el("tr", {class:"h2"}, (TEL ? [] : ["Model"]).concat(["LIBELLE", "Taille"]).concat(CL).concat(["Total", "Total"]).map(function(h){ return el("th", {text:h}); }));
  if (SV){ h2.appendChild(el("th", {class:"sv", text:"Statut"})); COLS.forEach(function(c){ h2.appendChild(el("th", {class:"sv" + (c.av ? " av" : ""), style:"white-space:pre-line;line-height:1.15", text:SV.titreCol(c)})); }); h2.appendChild(el("th", {class:"sv", style:"white-space:pre-line;line-height:1.15", text:SV.titreEmb || "Emballés, prêts à expédier"})); h2.appendChild(el("th", {class:"sv", text:"Reste"})); }
  t.appendChild(el("thead", null, h1, h2));
  var span = {}, prevM = null, curM = null;
  blocs.forEach(function(b, i){ if (b.li.model !== prevM){ curM = i; span[i] = 0; prevM = b.li.model; } span[curM] += b.sizes.length; });
  function couleur(lib){ var m = FM.filter(function(x){ return x[0] === lib; })[0]; if (m) return [m[5], m[6]]; var t0 = String(lib).toLowerCase(); if (/noir/.test(t0)) return ["595959", "FFFFFF"]; if (/sable|beige/.test(t0)) return ["DEDC86", "000000"]; if (/rose/.test(t0)) return ["FFC0CB", "000000"]; if (/gris/.test(t0)) return ["D9D9D9", "000000"]; return ["FFFFFF", "000000"]; }
  blocs.forEach(function(b, bi){
    var li = b.li, n = b.sizes.length, co = couleur(li.lib);
    var tdTL = el("td", {class:"tot tl b", rowspan:String(n)}); cellsLib.push({lib:li.lib, sizes:b.sizes, td:tdTL});
    b.sizes.forEach(function(z, i){
      var tr = el("tr", {class:i === 0 ? "gstart" : ""});
      if (!TEL && i === 0 && span[bi] !== undefined) tr.appendChild(el("td", {class:"mdl b", rowspan:String(span[bi]), text:li.model}));
      tr.appendChild(el("td", {class:"lib", style:"background:#" + co[0] + ";color:#" + co[1], text:li.lib}));
      tr.appendChild(el("td", {class:"sz", text:z}));
      CL.forEach(function(c){
        var k = cle(c, li.lib, z), q = qVue(c, li.lib, z), ok = permis(c, li.lib, z);
        var inp = el("input", {type:"number", inputmode:"numeric", min:"0", class:E && ok ? "ed" + (k in E.q ? " chg" : "") : "lu", value:q ? q : "", enterkeyhint:"next", "data-c":c, "data-lib":li.lib, "data-sz":z, "aria-label":c + " " + li.lib + " " + z});
        if (!E || !ok){ inp.readOnly = true; inp.tabIndex = -1; }
        var td = el("td", {class:"fr" + (ok ? "" : " off"), title:ok ? "" : "Taille non commandée par " + c}, inp); tr.appendChild(td);
        if (E && ok){
          inputs.push(inp);
          inp.addEventListener("change", function(){
            var nv = String(inp.value).trim() === "" ? 0 : Number(inp.value);
            if (!(nv >= 0) || Math.floor(nv) !== nv){ toast("Tapez un nombre entier (0 ou plus)."); inp.value = qVue(c, li.lib, z) || ""; return; }
            if (nv === qEnr(c, li.lib, z)) delete E.q[k]; else E.q[k] = nv;
            inp.classList.toggle("chg", k in E.q); upd();
          });
          inp.addEventListener("keydown", function(ev){ if (ev.key === "Enter"){ ev.preventDefault(); var x = inputs.indexOf(inp); if (inputs[x + 1]) inputs[x + 1].focus(); else inp.blur(); } });
          inp.addEventListener("focus", function(){ try { inp.select(); } catch (er) {} });
        }
      });
      var tdT = el("td", {class:"tot b"}); tr.appendChild(tdT); cellsTot.push({lib:li.lib, z:z, td:tdT});
      if (i === 0) tr.appendChild(tdTL);
      if (SV){
        if (i === 0){
          var tdS = el("td", {class:"st", rowspan:String(n)});
          if (E){ var ta = el("textarea", {rows:"2", class:"stIn" + (E.st && li.lib in E.st ? " chg" : ""), placeholder:"Ex. Manque tissu", "data-statut":li.lib}); ta.value = stVue(li.lib);
            ta.addEventListener("change", function(){ var vv = cleanTxt(ta.value); if (vv === (statuts[li.lib] || "")) delete E.st[li.lib]; else E.st[li.lib] = vv; ta.classList.toggle("chg", li.lib in E.st); compter(); });
            tdS.appendChild(ta); }
          else tdS.textContent = stVue(li.lib);
          tr.appendChild(tdS);
        }
        var rs = SV.R[li.lib + "|" + z] || {ex:{}, av:0};
        COLS.forEach(function(c){ tr.appendChild(el("td", {class:"sv" + (c.av ? "" : " b"), text:rs.ex[c.id] ? fmt(rs.ex[c.id]) : ""})); });
        var tdE = el("td", {class:"sv b"}), tdR = el("td", {class:"sv rst b"}); tr.appendChild(tdE); tr.appendChild(tdR); cellsReste.push({lib:li.lib, z:z, emb:tdE, reste:tdR});
      }
      tb.appendChild(tr);
    });
  });
  /* ligne TOTAL */
  var trT = el("tr", {class:"ttot"}, el("td", {colspan:String(nG), class:"b", text:"TOTAL"}));
  CL.forEach(function(c){ var td = el("td", {class:"b"}); footCells[c] = td; trT.appendChild(td); });
  footCells.__t = el("td", {class:"b"}); footCells.__tl = el("td", {class:"b rouge"}); trT.appendChild(footCells.__t); trT.appendChild(footCells.__tl);
  if (SV){ trT.appendChild(el("td")); footCells.__ex = COLS.map(function(){ return trT.appendChild(el("td", {class:"b"})); }); footCells.__emb = trT.appendChild(el("td", {class:"b"})); footCells.__r = trT.appendChild(el("td", {class:"b rouge"})); }
  tb.appendChild(trT);
  t.appendChild(tb);
  if (!blocs.length) v.appendChild(el("div", {class:"card"}, el("p", {class:"mut", text:"Aucune quantité dans cette commande. Appuyez sur ✏️ Modifier pour la saisir."})));
  else v.appendChild(el("div", {class:"xlwrap tall cmdWrap"}, t));
  /* en bas du tableau : mêmes boutons que la barre de saisie */
  if (E && blocs.length) v.appendChild(el("div", {class:"card cm-bas"},
    el("button", {class:"btn", text:"✔ Valider", onclick:function(){ confirmerSaisie(); }}),
    el("button", {class:"btn sec", text:"Annuler", onclick:function(){ var n0 = changements().length; if (n0 && !confirm("Abandonner " + n0 + " modification(s) non enregistrée(s) ?")) return; ui.cmdEd = null; render(); }})));
  function upd(){
    var gf = 0, gc = 0, parC = {}, tEmb = 0, tCtl = 0, tR = 0, tAv = 0, tEx = SV ? COLS.map(function(){ return 0; }) : [];
    CL.forEach(function(c){ parC[c] = 0; });
    cellsTot.forEach(function(x){ var tt = 0; CL.forEach(function(c){ var q = qVue(c, x.lib, x.z); tt += q; parC[c] += q; }); x.td.textContent = tt ? fmt(tt) : ""; gf += tt; if (tt) gc += cutQty(tt, modelOf(x.lib)); });
    cellsLib.forEach(function(x){ var tt = 0; x.sizes.forEach(function(z){ tt += totRef(x.lib, z); }); x.td.textContent = tt ? fmt(tt) : ""; });
    /* 2e choix retiré de la commande : le reste se calcule sur la quantité commandée utile (23/11/2026) */
    var c2R = ch2Totals(), ch2Ref = function(lib, z){ var n = 0; S.lines.forEach(function(l){ if (l.lot === lotT && l.lib === lib && l.size === z) n += c2R[l.id] || 0; }); return n; };
    cellsReste.forEach(function(x){ var ch = SV.chiffres(x.lib, x.z, Math.max(0, totRef(x.lib, x.z) - ch2Ref(x.lib, x.z))); if (ch2Ref(x.lib, x.z)) x.reste.title = ch2Ref(x.lib, x.z) + " pièce(s) en 2e choix, retirée(s) de la commande"; x.emb.textContent = ch.emballe ? fmt(ch.emballe) : ""; x.reste.textContent = fmt(ch.reste); tEmb += ch.emballe; tCtl += ch.controle; tR += ch.reste; });
    if (SV){ Object.keys(SV.R).forEach(function(k){ var r0 = SV.R[k]; COLS.forEach(function(c, i){ tEx[i] += r0.ex[c.id] || 0; }); }); }
    CL.forEach(function(c){ footCells[c].textContent = parC[c] ? fmt(parC[c]) : ""; });
    footCells.__t.textContent = fmt(gf); footCells.__tl.textContent = fmt(gf);
    if (SV){ footCells.__ex.forEach(function(td, i){ td.textContent = tEx[i] ? fmt(tEx[i]) : ""; }); footCells.__emb.textContent = tEmb ? fmt(tEmb) : ""; }
    /* reste à produire : Total − (Expédié + Emballé + Contrôlé) sur les totaux, jamais négatif (chaque ligne s'arrête à 0) */
    if (SV){ var tX = 0; tEx.forEach(function(q){ tX += q; }); tR = Math.max(0, gf - tX - tEmb - tCtl); footCells.__r.textContent = fmt(tR); }
    stat.innerHTML = "";
    stat.appendChild(el("div", null, el("b", {text:fmt(gf)}), el("span", {text:"pièces commandées" + (CL.filter(function(c){ return parC[c]; }).length ? " · " + CL.filter(function(c){ return parC[c]; }).map(function(c){ return c + " " + fmt(parC[c]); }).join(" · ") : "")})));
    stat.appendChild(el("div", null, el("b", {text:fmt(gc)}), el("span", {text:"pièces à couper (avec marge)"})));
    if (SV) stat.appendChild(el("div", null, el("b", {text:fmt(tR)}), el("span", {text:"reste à produire (total − expédié − emballé)"})));
    compter();
  }
  function compter(){ if (!E) return; var n = changements().length; nbTxt.textContent = n ? "✏️ Saisie en cours : " + n + " modification(s) non enregistrée(s)" : "✏️ Saisie en cours : modifiez les quantités puis appuyez sur Valider"; }
  /* liste des changements du brouillon (quantités, année, livraison) */
  function changements(){
    var out = [];
    Object.keys(E.q).forEach(function(k){ var a = k.split("|"), av = E.nouveau ? 0 : qEnr(a[0], a[1], a[2]); if (E.q[k] !== av) out.push({c:a[0], lib:a[1], z:a[2], a:av, n:E.q[k]}); });
    var lo = libOrder();
    out.sort(function(x, y){ return x.c < y.c ? -1 : x.c > y.c ? 1 : ((lo[x.lib] || 999) - (lo[y.lib] || 999)) || (x.lib < y.lib ? -1 : x.lib > y.lib ? 1 : sizeIdx(x.z) - sizeIdx(y.z)); });
    if (!E.nouveau && !E.cpl && E.lotN) out.push({info:"N° de commande : " + ui.lot + " → " + E.lotN});
    if (!E.nouveau && E.year !== undefined && E.year !== yr0) out.push({info:"Année : " + yr0 + " → " + E.year});
    Object.keys(E.st || {}).forEach(function(lib){ var av = ((S.lots[ui.lot] || {}).statuts || {})[lib] || ""; if (!E.nouveau && E.st[lib] !== av) out.push({info:"Statut " + lib + " : « " + (av || "—") + " » → « " + (E.st[lib] || "—") + " »"}); });
    if (E.mois !== undefined && String(E.mois || "") !== (E.nouveau ? "" : String((S.lots[ui.lot] || {}).mois || ""))){ var am = lotMonthAuto(E.nouveau ? E.lot : ui.lot), nomM = function(v){ return v ? MOIS[+v - 1] + " (choisi)" : (am ? MOIS[am.m - 1] + " (lu dans le lot)" : "—"); }; out.push({info:"Mois : " + nomM(E.nouveau ? "" : (S.lots[ui.lot] || {}).mois) + " → " + nomM(E.mois)}); }
    if (!E.nouveau && E.rec !== undefined && E.rec !== ((S.lots[ui.lot] || {}).received || "")) out.push({info:"Date de saisie : " + (((S.lots[ui.lot] || {}).received) ? dmy(S.lots[ui.lot].received) : "—") + " → " + (E.rec ? dmy(E.rec) : "—")});
    if (!E.nouveau && E.liv !== undefined && E.liv !== ((S.lots[ui.lot] || {}).livraison || "")) out.push({info:"Livraison prévue : " + (((S.lots[ui.lot] || {}).livraison) ? dmy(S.lots[ui.lot].livraison) : "—") + " → " + (E.liv ? dmy(E.liv) : "—")});
    return out;
  }
  /* message de confirmation : toutes les modifications (ou la création), puis enregistrement */
  function confirmerSaisie(){
    if (E.cpl){   /* complément : aperçu, choix de la commande en cours, puis ajout (suivi-complements.js) */
      var qc = changements().filter(function(c){ return !c.info && c.n > 0; }).map(function(c){ return {client:c.c, lib:c.lib, size:c.z, q:c.n, model:modelOf(c.lib)}; });
      if (!qc.length){ toast("Aucune quantité saisie."); return; }
      pkComplements.apercu(ui.lot, qc, today()); return;
    }
    var ch = changements(), lot = E.nouveau ? cleanTxt(E.lot).toUpperCase() : ui.lot, q = ch.filter(function(c){ return !c.info; });
    if (E.nouveau){
      if (!lot){ toast("Saisissez le N° de la commande (LOT / REF)."); var f = document.getElementById("mLot"); if (f) f.focus(); return; }
      var rf = refusNumero(lot, ""); if (rf){ toast(rf); return; }
      if (!q.some(function(c){ return c.n > 0; })){ toast("Aucune quantité saisie."); return; }
    } else if (!ch.length){ toast("Aucune modification à valider."); return; }
    else if (E.lotN){ var rn = refusNumero(E.lotN, ui.lot); if (rn){ toast(rn); return; } }
    var tot = stageTotals(), ready = lotReady(lot), avance = !E.nouveau && S.moves.some(function(m){ var l = lineById(m.lineId); return l && l.lot === lot; });
    var nom = {}; STAGES.forEach(function(x){ nom[x[0]] = x[1]; });
    var box = sxModal(), av0 = 0, ap0 = 0;
    if (!E.nouveau) S.lines.forEach(function(l){ if (l.lot === lot) av0 += l.qty; });
    ap0 = av0; q.forEach(function(c){ ap0 += c.n - c.a; });
    box.appendChild(el("div", {class:"sx-cnum", style:"text-align:center", text:E.nouveau ? "➕ Créer la commande " + lot + " ?" : "✏️ Enregistrer les modifications de " + lot + " ?"}));
    box.appendChild(el("div", {class:"mut", style:"text-align:center;margin:4px 0 8px", text:E.nouveau ? q.length + " taille(s) · " + fmt(ap0) + " pièces" : ch.length + " modification(s) · total " + fmt(av0) + " → " + fmt(ap0) + " pièces"}));
    if (ready && (q.length || !E.lotN)) box.appendChild(el("div", {class:"cm-av", text:"Commande déjà validée : l'ordre de coupe et les consommations seront recalculés" + (avance ? " ; une pièce ajoutée rouvre la coupe pour le complément." : ".")}));
    else if (!E.nouveau) box.appendChild(el("div", {class:"cm-av", text:"Commande pas encore validée : pensez à la valider ensuite pour calculer les consommations."}));
    var lst = el("div", {class:"cm-chg"});
    ch.forEach(function(c){
      if (c.info){ lst.appendChild(el("div", null, el("span", {text:c.info}))); return; }
      var d = c.n - c.a, ln = E.nouveau ? null : findLine(lot, c.c, c.lib, c.z), fait = 0, et = "";
      if (ln) STG_KEYS.forEach(function(sk){ var x = (tot[ln.id] || {})[sk] || 0; if (x > fait){ fait = x; et = nom[sk] || sk; } });
      var row = el("div", null, el("span", {text:c.c + " · " + c.lib + " " + c.z}), el("b", {class:d > 0 ? "plus" : "moins", text:E.nouveau ? fmt(c.n) : fmt(c.a) + " → " + fmt(c.n) + " (" + (d > 0 ? "+" : "") + fmt(d) + ")"}));
      lst.appendChild(row);
      if (fait > c.n) lst.appendChild(el("div", {class:"cm-av", text:"⚠ " + c.lib + " " + c.z + " : " + fmt(fait) + " pièce(s) déjà passées à « " + et + " » — plus que la nouvelle quantité (" + fmt(c.n) + ")."}));
    });
    box.appendChild(lst);
    if (!E.nouveau && E.lotN) box.appendChild(el("div", {class:"cm-av", text:"Le numéro change partout : étapes, cartons, exports et stock. Les fiches et étiquettes déjà imprimées gardent l'ancien numéro."}));
    box.appendChild(el("button", {class:"sx-go", style:"width:100%", text:E.nouveau ? "✔ Confirmer et créer la commande" : "✔ Confirmer et enregistrer", onclick:function(){
      sxClose();
      var Ed = E, ok = commit(function(){
        if (!Ed.nouveau && Ed.lotN){ renommerLot(lot, Ed.lotN); lot = Ed.lotN; }
        var year = Ed.year !== undefined ? Ed.year : (S.lines.filter(function(l){ return l.lot === lot; })[0] || {}).year || yr;
        q.forEach(function(c){ setLine(lot, year, c.c, c.lib, c.z, c.n); });
        if (Ed.year !== undefined) S.lines.forEach(function(l){ if (l.lot === lot) l.year = Ed.year; });
        if (Ed.liv !== undefined){ ensureLot(lot); S.lots[lot].livraison = Ed.liv || ""; }
        if (Ed.rec !== undefined && Ed.rec && Ed.rec <= today()){ ensureLot(lot); S.lots[lot].received = Ed.rec; }
        if (Ed.mois !== undefined){ ensureLot(lot); if (Ed.mois) S.lots[lot].mois = +Ed.mois; else delete S.lots[lot].mois; }
        Object.keys(Ed.st || {}).forEach(function(lib){ ensureLot(lot); var st = S.lots[lot].statuts = S.lots[lot].statuts || {}; if (Ed.st[lib]) st[lib] = Ed.st[lib]; else delete st[lib]; });
      }, null);
      if (ok){ var rx = rattacherExports(); ui.cmdEd = null; ui.lot = lot; render(); toast((Ed.nouveau ? "Commande " + lot + " créée" : ch.length + " modification(s) enregistrée(s) sur " + lot) + rx); }
    }}));
    box.appendChild(el("button", {class:"sx-annul", text:"Revenir à la saisie", onclick:sxClose}));
  }
  upd();
  if (E) return;
  if (ui.lot && filtered(ui.lot, "*").length){
    var ready = lotReady(ui.lot), info = S.lots[ui.lot] || {}, vc = el("div", {class:"card" + (ready ? "" : " confirm")});
    var cc = conso(ui.lot, "*"), perCli = {}, unk = {};
    cc.rows.forEach(function(r){ var o = perCli[r.client] || (perCli[r.client] = {q:0, c:0}); o.q += r.qty; o.c += r.cut; if (!r.known) unk[r.lib + " " + r.size] = 1; });
    vc.appendChild(el("h2", {text:ready ? "Commande validée" : "Vérification de la commande " + ui.lot}));
    Object.keys(perCli).sort().forEach(function(c){ vc.appendChild(el("div", {class:"mut", text:c + " : " + fmt(perCli[c].q) + " pièces commandées → " + fmt(perCli[c].c) + " à couper (avec marge)"})); });
    if (Object.keys(unk).length) vc.appendChild(el("div", {class:"msg err", text:"Absents de la nomenclature (consommation non calculée) : " + Object.keys(unk).join(", ")}));
    if (ready){
      vc.appendChild(el("p", {class:"mut", text:"Validée le " + dmy(info.ready || "") + " — fiches de consommation disponibles."}));
      vc.appendChild(el("p", {class:"mut", text:"Vous pouvez ajouter des pièces à tout moment, quel que soit l'avancement de la commande : l'ordre de coupe et les consommations se recalculent, la coupe se rouvre pour le complément" + (envoisCoupe(ui.lot).length ? " et le complément à envoyer au centre de coupe est signalé dans le Flux." : ".")}));
      var cpl = complementCoupe(ui.lot);
      if (cpl) vc.appendChild(el("div", {class:"msg", style:"background:#fff3cd;color:#5c3b00"}, el("b", {text:fmt(cpl) + " pièce(s) à couper ajoutée(s) depuis l'envoi au centre de coupe. "}), el("button", {class:"btn small", text:"Envoyer le complément", onclick:function(){ ui.tab = "flux"; ui.stage = "env"; ui.sxOpen = true; ui.fv = {}; ui.pend = null; render(); }})));
      var fp = fichesPrevuesCards(ui.lot);
      if (fp.length) vc.appendChild(el("div", {class:"msg"}, el("b", {text:"Fiches cartons prêtes : "}), fp.map(function(c){ return c.querySelector("h2").textContent; }).join(" · ") + " ", el("button", {class:"btn small", text:"Imprimer les fiches", onclick:function(){ ui.tab = "flux"; ui.stage = "env"; ui.sxOpen = true; ui.fv = {}; ui.pend = null; render(); }})));
      var mods = (info.modifs || []).slice(-15).reverse();
      if (mods.length){
        var jm = el("div", {style:"margin-top:10px"}, el("div", {class:"mut", style:"font-weight:600;margin-bottom:4px", text:"Modifications après validation (" + (info.modifs || []).length + ")"}));
        mods.forEach(function(m){ var d = m.n - m.a; jm.appendChild(el("div", {class:"dl"}, el("div", {class:"mut", text:dmy(m.d) + " · " + m.c + " · " + m.l + " " + m.t}), el("b", {style:"white-space:nowrap;color:" + (d > 0 ? "var(--ok)" : "var(--bad)"), text:fmt(m.a) + " → " + fmt(m.n) + " (" + (d > 0 ? "+" : "") + fmt(d) + ")"}))); });
        vc.appendChild(jm);
      }
      if (window.pkComplements) vc.appendChild(pkComplements.carte(ui.lot));   /* compléments de commande (12/12/2026) */
      vc.appendChild(el("div", {class:"actions"}, el("button", {class:"btn", text:"Voir les fiches de consommation", onclick:function(){ ui.tab = "fiche"; ui.fiche = "c"; render(); }}),
        confirmBtn("Annuler la validation", "sec", function(){ commit(function(){ if (S.moves.some(function(m){ var l = lineById(m.lineId); return l && l.lot === ui.lot; })) throw new Error("Des étapes sont déjà enregistrées : impossible de rouvrir."); ensureLot(ui.lot); S.lots[ui.lot].ready = ""; delete S.lots[ui.lot].coef; }, "Commande rouverte"); })));
    } else {
      vc.appendChild(el("p", {class:"mut", text:"Relisez les quantités ci-dessus (tous les clients du lot). Quand tout est correct, validez pour calculer les consommations de coupe et d'assemblage."}));
      vc.appendChild(el("button", {class:"btn", text:"✔ Valider la commande et calculer les consommations", onclick:function(){ validateLot(ui.lot); }}));
    }
    v.appendChild(vc);
  }
}
/* supprimer toute une commande (tous les clients, étapes, cartons) : confirmation en tapant EFFACER */
function supprimerCommande(lot){
  if (lectureSeule()){ toast("Lecture seule : votre profil permet de consulter, pas de modifier."); return; }
  var ids = {}, n = 0, pcs = 0; S.lines.forEach(function(l){ if (l.lot === lot){ ids[l.id] = 1; n++; pcs += l.qty; } });
  if (!n){ toast("Aucune commande " + lot + "."); return; }
  var mv = S.moves.filter(function(m){ return ids[m.lineId]; }).length;
  var exs = (S.exports || []).filter(function(e){ return e.cartons.some(function(c){ return c.it.some(function(y){ return ids[y[0]] || y[2] === lot; }); }); });
  var box = sxModal();
  box.appendChild(el("div", {class:"sx-cnum", style:"text-align:center;color:var(--bad)", text:"🗑 Supprimer la commande " + lot + " ?"}));
  box.appendChild(el("div", {class:"mut", style:"text-align:center;margin:4px 0 8px", text:n + " ligne(s) · " + fmt(pcs) + " pièces · " + sortedUnique(S.lines.filter(function(l){ return ids[l.id]; }).map(function(l){ return l.client; })).join(", ")}));
  if (exs.length){
    box.appendChild(el("div", {class:"msg err", text:"Impossible : des pièces de cette commande sont dans " + (exs.length > 1 ? "les exports" : "l'export") + " " + exs.map(function(e){ return "N°" + e.n + " du " + dmy(e.d); }).join(", ") + ". Retirez-les d'abord de l'export (onglet Exports)."}));
    box.appendChild(el("button", {class:"sx-annul", text:"Fermer", onclick:sxClose}));
    return;
  }
  box.appendChild(el("div", {class:"cm-av", text:"Tout sera effacé : les quantités, " + (mv ? mv + " saisie(s) d'étapes (coupe, GADH, confection…), " : "") + "les cartons et le journal de la commande. Les mouvements de stock ne sont pas touchés. Cette action ne peut pas être annulée."}));
  box.appendChild(el("div", {style:"margin-top:10px;font-weight:700", text:"Pour confirmer, tapez EFFACER :"}));
  var inp = el("input", {class:"cm-eff", autocomplete:"off", autocapitalize:"characters", spellcheck:"false", placeholder:"EFFACER"});
  var go = el("button", {class:"sx-go", style:"width:100%;background:var(--bad)", text:"🗑 Supprimer définitivement", disabled:"disabled", onclick:function(){
    if (cleanTxt(inp.value).toUpperCase() !== "EFFACER") return;
    sxClose();
    if (commit(function(){ S.lines = S.lines.filter(function(l){ return !ids[l.id]; }); S.moves = S.moves.filter(function(m){ return !ids[m.lineId]; }); delete S.lots[lot]; delete S.cartons[lot]; }, null)){
      ui.cmdEd = null; ui.lot = ""; render(); toast("Commande " + lot + " supprimée");
    }
  }});
  inp.addEventListener("input", function(){ go.disabled = cleanTxt(inp.value).toUpperCase() !== "EFFACER"; });
  box.appendChild(inp); box.appendChild(go);
  box.appendChild(el("button", {class:"sx-annul", text:"Annuler", onclick:sxClose}));
  setTimeout(function(){ try { inp.focus(); } catch (e) {} }, 50);
}
/* --- 2. Fiches de commande : coupe (PROGES) et assemblage (GADH), même présentation que les feuilles de votre tableau --- */
function gateCard(){
  var l = filtered(ui.lot, "*");
  return el("div", {class:"card"}, el("h2", {text:"Commande à valider"}), el("p", {class:"mut", text:l.length ? "Vérifiez les quantités dans l'onglet Commandes, puis validez : les consommations (coupe et assemblage) seront alors calculées." : "Aucune commande pour ce lot."}),
    el("button", {class:"btn", text:"Aller vérifier et valider", onclick:function(){ ui.tab = "cmd"; render(); }}));
}
function vFiches(v){
  if (!lotReady(ui.lot)){ v.appendChild(gateCard()); return; }
  if (!ui.fiche) ui.fiche = "c";
  if (VUE === "gadh") ui.fiche = "a";
  var seg = el("div", {class:"seg"});
  var FN = {c:"Coupe (PROGES)", a:"Assemblage (GADH)", x:"Exosquelette", b:"Brassière", m:"Toute la commande", t:"Total & stock"};
  var autresCentres = ordreParCentre(ui.lot).filter(function(x){ return x[0] !== "PROGES"; });
  var vx = VUE !== "gadh" && lotContient(ui.lot, estExo), vb = VUE !== "gadh" && lotContient(ui.lot, estBra), va = VUE === "gadh" || lotContient(ui.lot, function(l){ return !horsGadh(l); });
  var FK = ["c"].concat(va ? ["a"] : []).concat(vx ? ["x"] : []).concat(vb ? ["b"] : []).concat(["m","t"]);
  if (FK.indexOf(ui.fiche) < 0) ui.fiche = "c";
  FK.forEach(function(x){ seg.appendChild(el("button", {class:ui.fiche === x ? "on" : "", text:FN[x], onclick:function(){ ui.fiche = x; render(); }})); });
  if (VUE !== "gadh"){ v.appendChild(seg);
  v.appendChild(pager(FK, ui.fiche, function(k){ ui.fiche = k; render(); }, FN[ui.fiche])); }
  [["c", "PROGES"], ["a", "GADH"], ["m", "Commande"]].forEach(function(k){
    if (VUE === "gadh" && k[0] !== "a") return;
    if (ui.fiche !== "t" && ui.fiche !== k[0]) return;
    v.appendChild(el("div", {class:"actions"}, el("button", {class:"btn sec", text:"📗 " + k[1] + " (Excel)", onclick:function(){ exportFiches(k[0]); }}), el("button", {class:"btn sec", text:"📕 " + k[1] + " (PDF)", onclick:function(){ exportFichesPdf(k[0]); }})));
  });
  if (ui.fiche === "c" && autresCentres.length && VUE !== "gadh") v.appendChild(el("div", {class:"card"}, el("h2", {text:"Autres centres de coupe"}),
    el("p", {class:"mut", text:"La fiche ci-dessous ne contient que les modèles coupés par PROGES. Les autres modèles de cette commande ont leur propre fiche de coupe."}),
    autresCentres.map(function(x){ return el("div", {class:"actions"}, el("b", {style:"align-self:center;min-width:110px", text:x[0] + " · " + fmt(x[1]) + " pcs"}),
      el("button", {class:"btn sec small", text:"📗 Fiche " + x[0] + " (Excel)", onclick:function(){ exportFichesCentre(x[0], false); }}), el("button", {class:"btn sec small", text:"📕 Fiche " + x[0] + " (PDF)", onclick:function(){ exportFichesCentre(x[0], true); }})); })));
  if (ui.fiche === "t") return vTotal(v);
  if (ui.fiche === "m") return vFicheCommande(v);
  if (ui.fiche === "b"){
    var nomB = nomFichier("Consommation_BRASSIERE_" + ui.lot + "_" + today().replace(/-/g, ""));
    v.appendChild(el("div", {class:"actions"}, el("button", {class:"btn sec", text:"📗 Brassière (Excel)", onclick:function(){ saveFile(nomB + ".xlsx", xlsxBuild([{name:"BRASSIERE", grid:ficheBraGrid(ui.lot), first:1}])); }}),
      el("button", {class:"btn sec", text:"📕 Brassière (PDF)", onclick:function(){ saveFile(nomB + ".pdf", pdfBuild([ficheBraGrid(ui.lot)])); }})));
    v.appendChild(el("div", {class:"xlwrap tall"}, gridHTML(ficheBraGrid(ui.lot))));
    v.appendChild(el("p", {class:"mut", text:"Consommations : Réglages › Nomenclature. Tissu : 0,6 m au total par pièce ; la fiche de coupe MMGT (onglet Coupe) garde la consommation par modèle."}));
    return;
  }
  if (ui.fiche === "x"){
    var nomX = nomFichier("Consommation_EXOSQUELETTE_" + ui.lot + "_" + today().replace(/-/g, "")), gx = ficheExoGrid(ui.lot);
    v.appendChild(el("div", {class:"actions"}, el("button", {class:"btn sec", text:"📗 Exosquelette (Excel)", onclick:function(){ saveFile(nomX + ".xlsx", xlsxBuild([{name:"EXOSQUELETTE", grid:ficheExoGrid(ui.lot), first:1}])); }}),
      el("button", {class:"btn sec", text:"📕 Exosquelette (PDF)", onclick:function(){ saveFile(nomX + ".pdf", pdfBuild([ficheExoGrid(ui.lot)])); }})));
    v.appendChild(el("div", {class:"xlwrap tall"}, gridHTML(gx)));
    v.appendChild(el("p", {class:"mut", text:"Consommations par pièce : Réglages › Nomenclature (exosquelette). Emballage : 6 pièces par carton, 8 kg brut le carton."}));
    return;
  }
  var g = ficheGrid(ui.lot, ui.client, ui.fiche);
  var tbl = gridHTML(g);
  v.appendChild(el("div", {class:"xlwrap tall"}, tbl));
  var fb = el("div", {class:"card fabcard"}, el("h2", {text:"Consommation totale en tissu"}), el("div", {class:"mut", text:"Fiche " + (ui.fiche === "c" ? "coupe (PROGES)" : "assemblage (GADH)") + " — lot " + (ui.lot || "—")}));
  var ft = el("table", {class:"fabt"}), fbody = el("tbody");
  var se = g.showEnv;
  ft.appendChild(el("thead", null, el("tr", null, el("th", {class:"l", text:"Réf (tissu)"}), el("th", {text:"Qté (ML)"}), se ? el("th", {text:"Qté envoyée"}) : null)));
  (g.fabs || []).forEach(function(f){ fbody.appendChild(el("tr", null, el("td", {class:"l", text:f[0]}), el("td", {class:"b", text:fmt(f[1], 1)}), se ? el("td", {class:"b", text:fmt(f[2] || 0, 1)}) : null)); });
  fbody.appendChild(el("tr", {class:"tot"}, el("td", {class:"l", text:"TOTAL"}), el("td", {text:fmt(g.sumML || 0, 1)}), se ? el("td", {text:fmt(g.sumEnv || 0, 1)}) : null));
  ft.appendChild(fbody); fb.appendChild(ft);
  if (ui.fiche === "a") fb.appendChild(colleBloc(g.colle, se ? g.colleEnv : undefined, !(g.extra || []).length));
  (g.extra || []).forEach(function(x){ fb.appendChild(matBloc(x, se)); });
  if (se) fb.appendChild(envoyeNote(ui.lot, g.name));
  v.appendChild(fb);
}
/* colle adhésive de l'assemblage : total, ou rappel de la saisir dans la nomenclature */
/* matière hors tissu d'une fiche (ex. colle VIX) : quantité et quantité envoyée */
function matBloc(x, se){
  var dc = artDec(x[0], x[3]);
  return el("div", {class:"colle"}, el("span", {text:x[1]}), el("span", null, el("b", {text:fmt(x[3], dc) + " " + x[2]}), se ? el("small", {text:"envoyée : " + fmt(x[4], artDec(x[0], x[4])) + " " + x[2]}) : null));
}
function colleBloc(q, env, rappel){
  var envTxt = env === undefined ? null : el("small", {text:"envoyée : " + fmt(env, env % 1 ? 2 : 0) + " " + S.colleU});
  if (q) return el("div", {class:"colle"}, el("span", {text:"Colle adhésive"}), el("span", null, el("b", {text:fmt(q, q % 1 ? 2 : 0) + " " + S.colleU}), envTxt));
  if (rappel === false) return el("span");
  return el("p", {class:"mut", style:"margin:10px 0 0", text:"Colle adhésive : consommation par pièce à saisir dans Réglages › Nomenclature (colonne Colle) ou dans la nomenclature des matières."});
}
/* rappel sous les totaux : d'où vient la quantité envoyée */
function envoyeNote(lot, dest){
  return el("p", {class:"mut", style:"margin:8px 0 0;font-size:12px"}, "Qté envoyée = sorties du magasin pour cette commande vers " + dest + " (onglet Stock). ",
    el("button", {class:"btn small sec", text:"Saisir une sortie", onclick:function(){
      if (stockModule()){ try { window.parent.ouvrirStockSortie(lot, dest); return; } catch (e) {} }
      ui.tab = "stock"; ui.stSec = "sor"; ui.stT = "S"; ui.stLot = lot; ui.stDest = dest; ui.stQ = {}; render(); }}));
}
function fabTable(title, sub, fabs, key, env){
  var fb = el("div", {class:"card fabcard"}, el("h2", {text:title}), el("div", {class:"mut", text:sub}));
  var ft = el("table", {class:"fabt"}), tb = el("tbody"), sum = 0, se = 0;
  ft.appendChild(el("thead", null, el("tr", null, el("th", {class:"l", text:"Réf (tissu)"}), el("th", {text:"Qté (ML)"}), env ? el("th", {text:"Qté envoyée"}) : null)));
  fabs.forEach(function(f){ if (!f[key]) return; sum += f[key]; var e = env ? env[f.fabric] || 0 : 0; se += e; tb.appendChild(el("tr", null, el("td", {class:"l", text:f.fabric}), el("td", {class:"b", text:fmt(f[key], 1)}), env ? el("td", {class:"b", text:fmt(e, 1)}) : null)); });
  if (!sum) tb.appendChild(el("tr", null, el("td", {class:"l", text:"Aucune consommation"}), el("td"), env ? el("td") : null));
  tb.appendChild(el("tr", {class:"tot"}, el("td", {class:"l", text:"TOTAL"}), el("td", {text:fmt(sum, 1)}), env ? el("td", {text:fmt(se, 1)}) : null));
  ft.appendChild(tb); fb.appendChild(ft); return fb;
}
function vTotal(v){
  var c = conso(ui.lot, ui.client);
  if (!c.fabs.length){ v.appendChild(el("div", {class:"card"}, el("p", {class:"mut", text:"Aucune commande, ou références absentes de la nomenclature."}))); return; }
  var sd = stockDispo(), eP = sd ? envoyeParTissu(ui.lot, "PROGES") : null, eG = sd ? envoyeParTissu(ui.lot, "GADH") : null;
  v.appendChild(fabTable("Coupe (PROGES) — consommation totale", "Lot " + (ui.lot || "—"), c.fabs, "coupe", eP));
  var gA = ficheGrid(ui.lot, "*", "a");
  var fa = fabTable("Assemblage (GADH) — consommation totale", "Lot " + (ui.lot || "—"), c.fabs, "ass", eG); fa.appendChild(colleBloc(c.colle, sd ? eG.__colle : undefined, !(gA.extra || []).length));
  (gA.extra || []).forEach(function(x){ fa.appendChild(matBloc(x, sd)); });
  v.appendChild(fa);
  var card = el("div", {class:"card"}, el("h2", {text:"Stock de tissu (coupe + assemblage)"}));
  var t = el("table"), tb = el("tbody"), tt = 0;
  t.appendChild(el("thead", null, el("tr", null, el("th", {class:"l", text:"Tissu"}), el("th", {text:"Besoin"}), el("th", {text:"Stock réel"}), el("th", {text:"Solde"}), el("th", {text:"Statut"}))));
  c.fabs.forEach(function(f){
    var inp = el("input", {type:"number", inputmode:"decimal", step:"0.1", class:"ed", value:f.stock === undefined ? "" : f.stock});
    inp.addEventListener("change", function(){ commit(function(){ if (inp.value === "") delete S.stock[f.fabric]; else S.stock[f.fabric] = parseFloat(inp.value.replace(",", ".")) || 0; }); });
    tb.appendChild(el("tr", null, el("td", {class:"l", text:f.fabric}), el("td", {text:fmt(f.total,1), style:"font-weight:600"}), el("td", null, inp), el("td", {text:f.solde === undefined ? "" : fmt(f.solde,1)}),
      el("td", null, el("span", {class:"pill " + (f.statut === "MANQUE" ? "bad" : f.statut === "OK" ? "ok" : "na"), text:f.statut}))));
    tt += f.total;
  });
  tb.appendChild(el("tr", {class:"tot"}, el("td", {class:"l", text:"TOTAL"}), el("td", {text:fmt(tt,1)}), el("td"), el("td"), el("td")));
  t.appendChild(tb); card.appendChild(el("div", {class:"tw"}, t));
  card.appendChild(el("p", {class:"mut", text:"Saisissez le stock réel (cases jaunes) pour obtenir le solde."}));
  v.appendChild(card);
}
/* ====================================================================================
   GESTION DE STOCK TEK-TREND (tissus, colles, accessoires, packaging)
   - Référentiel articles et nomenclature des matières : dans cfg (dossier commun, lu aussi par la GADH pour sa fiche).
       S.mat = {ref: [désignation, famille, unité, nom du tissu dans la nomenclature de coupe]}
       S.bom = {libellé: [[ref, taille ou "*", conso par pièce, étape, lien]]}  lien "ca" = même conso que le tissu d'assemblage GADH
   - Stock (dossier tek/ seul, via la page groupe) : S.mv mouvements, S.cf commandes fournisseurs, S.sp paramètres par article.
   - Besoins : moteur existant conso() (quantité à couper = commande + marge) + lignes de la nomenclature des matières.
   - Réservations : calculées (besoin des commandes validées non clôturées − déjà sorti) : jamais de double réservation,
     et une commande modifiée ou annulée se réajuste seule ; les sorties restent tracées.
   ==================================================================================== */
var ETAPES_MAT = [["PROGES", "Coupe PROGES"], ["MMGT", "Coupe MMGT"], ["GADH", "Assemblage GADH"], ["CONF", "Confection TEK-TREND"], ["EMB", "Emballage TEK-TREND"]];
var DESTS = ETAPES_MAT;
var FAMILLES = ["Tissu", "Colle", "Accessoire", "Packaging"];
/* couleur de chaque famille : [foncé (titre, bordure), clair (fond)] — écran, Excel et PDF */
var FAM_COUL = {Tissu:["1F5F8B", "DCEAF5"], Colle:["B35C00", "FCE9D6"], Accessoire:["2E7D4F", "E0F1E6"], Packaging:["6B3FA0", "ECE3F6"], "?":["555555", "EEEEEE"]};
var FAM_PLUR = {Tissu:"Tissus", Colle:"Colles", Accessoire:"Accessoires", Packaging:"Packaging", "?":"Autres"};
function famCoul(f){ return FAM_COUL[f] || FAM_COUL["?"]; }
function famStyle(f){ var c = famCoul(f); return "--fc:#" + c[0] + ";--fb:#" + c[1]; }
function famPastille(f){ return el("span", {class:"fam-pas", style:famStyle(f), text:f === "?" ? "Autre" : f}); }
/* bloc coloré d'une famille : titre + tableau */
function famBloc(f, n, table){
  return el("div", {class:"fam-bloc", style:famStyle(f)}, el("div", {class:"fam-titre"}, el("span", {text:FAM_PLUR[f] || f}), el("b", {text:n + " article" + (n > 1 ? "s" : "")})), el("div", {class:"tw"}, table));
}
function famillesPresentes(fams){ var o = FAMILLES.filter(function(f){ return fams.indexOf(f) >= 0; }); if (fams.some(function(f){ return FAMILLES.indexOf(f) < 0; })) o.push("?"); return o; }
var REF_COLLE_LEG = "COLLE-ADHESIVE";   /* ancienne colonne « Colle » de la nomenclature de coupe */
var DEF_MAT = {
  "TIS-CARESSE-NOIR": ["Caresse Noir", "Tissu", "m", "Caresse Noir"],
  "ADH-VIX1711C-175": ["Colle adhésif VIX 1711C / 175 micron", "Colle", "m"],
  "TIS-MONOSTRECH-NOIR": ["Tissu MONOSTRECH NOIR (colletage)", "Tissu", "m"],
  "ACC-ATTACHE-NOIR": ["Attaches noir", "Accessoire", "pièce"]
};
var DEF_BOM = (function(){
  var l = [["ADH-VIX1711C-175", "*", 0, "GADH", "ca"], ["TIS-MONOSTRECH-NOIR", "*", 0.05, "CONF"], ["ACC-ATTACHE-NOIR", "*", 2, "CONF"]];
  return {"PHARMA_HOMME COL V NOIR": l, "PHARMA_FEMME COL V NOIR": l, "PHARMA_FEMME COL ROND NOIR": l};
})();
function etapeNom(e){ var E = typeof etapesSortie === "function" ? etapesSortie() : ETAPES_MAT; for (var i = 0; i < E.length; i++) if (E[i][0] === e) return E[i][1]; return e === "AUTRE" ? "Autres pièces de tissu (brassière)" : e || ""; }
function slugRef(s){ return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/[^A-Z0-9]+/g, "-").replace(/^-|-$/g, ""); }
/* chaque tissu de la nomenclature de coupe a une référence article */
function assurerTissus(){
  if (!S.mat) return;
  function un(nom){ if (!nom || refTissu(nom, true)) return; var r = "TIS-" + slugRef(nom), k = 2; while (S.mat[r]) r = "TIS-" + slugRef(nom) + "-" + k++; S.mat[r] = [nom, "Tissu", "m", nom]; }
  S.nomen.forEach(function(n){ un(n.t1); un(n.t2); });
  if (S.nomen.some(function(n){ return n.colle; }) && !S.mat[REF_COLLE_LEG]) S.mat[REF_COLLE_LEG] = ["Colle adhésive", "Colle", S.colleU || "g"];
}
function refTissu(nom, strict){
  var ks = Object.keys(S.mat || {});
  for (var i = 0; i < ks.length; i++){ var m = S.mat[ks[i]]; if (m[3] === nom) return ks[i]; }
  for (i = 0; i < ks.length; i++){ var m2 = S.mat[ks[i]]; if (m2[1] === "Tissu" && m2[0] === nom) return ks[i]; }
  return strict ? "" : "TIS-" + slugRef(nom);
}
function art(ref){ var m = (S.mat || {})[ref]; return m ? {ref:ref, des:m[0], fam:m[1], u:m[2]} : {ref:ref, des:ref, fam:"?", u:""}; }
function artNom(ref){ return art(ref).des; }
function artUnite(ref){ return art(ref).u; }
function artDec(ref, q){ var u = artUnite(ref); if (/^(pi[eè]ce|pc|u|unit|carton|rouleau|bo[iî]te)/i.test(u) || (q % 1 === 0)) return 0; if (/^(kg|kilo|l$|litre)/i.test(u)) return Math.abs(q * 100 % 1) > 0.001 && Math.abs(q * 100 % 1) < 0.999 ? 3 : 2; return Math.abs(q * 10 % 1) > 0.001 ? 2 : 1; }
function fq(ref, q){ return fmt(q, artDec(ref, q)) + " " + artUnite(ref); }
/* coefficients figés par commande (29/11/2026) : à la validation, la nomenclature des articles de la commande est recopiée dans S.lots[lot].coef ;
   les besoins, l'état PERCKO et la fiche douane de cette commande les utilisent, même si la nomenclature change ensuite. */
function coefFige(lot){ var c = lot && (S.lots[lot] || {}).coef; return c && c.nomen ? c : null; }
function coefInstantane(lot){
  var libs = {}; S.lines.forEach(function(l){ if (l.lot === lot) libs[l.lib] = 1; });
  var nomen = S.nomen.filter(function(n){ return libs[n.lib]; }).map(function(n){ return [n.model, n.lib, n.size, n.t1, n.t2, n.cc, n.ca, n.ca2, n.colle || 0]; }), bom = {};
  Object.keys(libs).forEach(function(lib){ if ((S.bom || {})[lib]) bom[lib] = S.bom[lib].map(function(b){ return b.slice(); }); });
  return {d:today(), u:typeof utilisateur === "function" ? utilisateur() : "", nomen:nomen, bom:bom, rules:JSON.parse(JSON.stringify(S.rules || []))};
}
function coefFiger(lot, motif){
  ensureLot(lot); var anc = S.lots[lot].coef, c = coefInstantane(lot);
  c.hist = ((anc && anc.hist) || []).concat(anc ? [{d:anc.d, u:anc.u, motif:motif || "", nomen:anc.nomen, bom:anc.bom, rules:anc.rules || null}] : []).slice(-10);   /* anciennes valeurs gardées */
  S.lots[lot].coef = c;
}
/* commandes validées avant le 29/11/2026 : coefficients figés une seule fois, avec la nomenclature du jour */
function figerCoefsExistants(){
  if (VUE === "gadh" || lectureSeule() || (S.ajouts || {}).coefs20261129) return false;
  sortedUnique(S.lines.map(function(l){ return l.lot; })).forEach(function(lot){ if (lotReady(lot) && !coefFige(lot)) coefFiger(lot); });
  S.ajouts = S.ajouts || {}; S.ajouts.coefs20261129 = today(); return true;
}
/* marges de coupe des commandes validées avant le 23/12/2026 : figées une seule fois, avec les marges du jour */
function figerMargesExistantes(){
  if (VUE === "gadh" || lectureSeule() || (S.ajouts || {}).marges20261223) return false;
  Object.keys(S.lots || {}).forEach(function(lot){ var c = coefFige(lot); if (c && !c.rules) c.rules = JSON.parse(JSON.stringify(S.rules || [])); });
  S.ajouts = S.ajouts || {}; S.ajouts.marges20261223 = today(); return true;
}
/* tailles commandées absentes de la nomenclature : leurs tissus ne peuvent pas être calculés */
function taillesInconnues(lot){
  var nom = nomIndex(lot), o = [], vus = {};
  S.lines.forEach(function(l){ if (l.lot !== lot || !(l.qty > 0) || nom[refP(l.lib, l.size)]) return; var k = l.lib + " " + l.size; if (!vus[k]){ vus[k] = 1; o.push(k); } });
  return o;
}
function bomLignes(lib, size, lot){ var c = coefFige(lot), src = c && c.bom[lib] ? c.bom[lib] : (S.bom || {})[lib]; return (src || []).filter(function(b){ return b[1] === "*" || normSize(b[1]) === size; }).map(function(b){ return {ref:b[0], sz:b[1], q:+b[2] || 0, et:b[3], lien:b[4] || ""}; }); }

/* besoin théorique d'une commande par article et par étape : {ref: {PROGES, GADH, CONF, EMB, tot}} */
function besoinsMatieres(lot){
  var c = conso(lot, "*"), o = {};
  function add(ref, et, q){ if (!q) return; var x = o[ref] || (o[ref] = {tot:0}); x[et] = (x[et] || 0) + q; x.tot += q; }
  c.fabs.forEach(function(f){ var ref = refTissu(f.fabric); add(ref, "PROGES", f.coupe); add(ref, "GADH", f.ass); });
  if (c.colle) add(REF_COLLE_LEG, "GADH", c.colle);
  c.rows.forEach(function(r){
    var hg = horsGadh(r), tis = 0, refT = "";
    bomLignes(r.lib, r.size, lot).forEach(function(b){
      var q = r.cut * (b.lien === "ca" ? r.ca : b.lien === "cc" ? r.cc : b.q);
      if (estBra(r) && b.ref === BRA_TISSU){ tis += q; refT = b.ref; }
      add(b.ref, hg && b.et === "GADH" ? "CONF" : b.et, q);   /* assemblage chez TEK-TREND */
    });
    /* brassière : 0,6 m de tissu au total par pièce, dont la coupe MMGT (22/11/2026) */
    if (estBra(r) && refT && r.cut) add(refT, "AUTRE", r.cut * braReste(bomLignes(r.lib, r.size, lot), tis / r.cut));
  });
  Object.keys(o).forEach(function(k){ var x = o[k]; Object.keys(x).forEach(function(e){ x[e] = rU(k, x[e]); }); });
  return o;
}

/* détail des besoins d'une commande (29/11/2026) : {ref: {étape: [{lib, size, cut, cu, q}]}} — mêmes règles que besoinsMatieres */
function besoinsDetail(lot){
  var c = conso(lot, "*"), o = {}, nom0 = nomIndex(lot);
  function add(ref, et, lib, size, cut, cu){ if (!cut || !cu) return; var x = o[ref] || (o[ref] = {}), a = x[et] || (x[et] = []); a.push({lib:lib, size:size, cut:cut, cu:cu, q:r4(cut * cu)}); }
  c.rows.forEach(function(r){
    if (r.known && r.t1){
      var n0 = nom0[refP(r.lib, r.size)];
      if (r.cc && !(horsGadh(r) && n0 && !n0.cc)) add(refTissu(r.t1), "PROGES", r.lib, r.size, r.cut, r.cc);   /* coupe déjà dans la nomenclature des matières (hors GADH) */
      if (r.ca) add(refTissu(r.t1), "GADH", r.lib, r.size, r.cut, r.ca);
      if (r.t2 && r.ca2) add(refTissu(r.t2), "GADH", r.lib, r.size, r.cut, r.ca2);
    }
    if (r.needColle && r.cut) add(REF_COLLE_LEG, "GADH", r.lib, r.size, r.cut, r.needColle / r.cut);
    var hg = horsGadh(r), tis = 0, refT = "";
    bomLignes(r.lib, r.size, lot).forEach(function(b){ var cu = b.lien === "ca" ? r.ca : b.lien === "cc" ? r.cc : b.q; if (estBra(r) && b.ref === BRA_TISSU){ tis += cu; refT = b.ref; } add(b.ref, hg && b.et === "GADH" ? "CONF" : b.et, r.lib, r.size, r.cut, cu); });
    if (estBra(r) && refT) add(refT, "AUTRE", r.lib, r.size, r.cut, braReste(bomLignes(r.lib, r.size, lot), tis));
  });
  return o;
}
/* étapes de sortie : celles de la nomenclature + celles ajoutées dans Gestion de stock › Paramètres */
function etapesSortie(){ var x = ((S.scfg || {}).cfg || {}).etapes || []; return ETAPES_MAT.concat(x.filter(function(e){ return e && e[0]; })); }

/* ---------- Nomenclature validée par Mokhtar le 21/10/2026 (fichier « Consommations par modèle » + PDF brassières et exosquelette) ----------
   Corrections validées : Sport femme coupe 0,47 (inchangé) ; tissu Sport renommé « REVOLUTIONAL MILD NOIR » ; gilet femme noir : MONOSTRECH NOIR et fils COL 9700 ;
   LYNE FLEX femme : PACK FLEX FEMME ; brassière : coupe bonnet = moyenne par modèle, chez MMGT (autre centre de coupe), bretelle TC1276/22 black,
   coques 1 pc = 1 paire ; accessoires brassière et matières exosquelette sortis en confection TEK-TREND ; exosquelette : sac lavage + pack à l'emballage.
   Appliquée une seule fois (S.majNomen), avec une ligne dans le journal de la nomenclature. */
var NOMEN_MAJ = {"v":"2026-10-21","renommer":{"Revolut Mild Noir":"REVOLUTIONAL MILD NOIR"},"mat":{"TIS-CARESSE-NOIR":["Caresse Noir","Tissu","m","Caresse Noir"],"ADH-VIX1711C-175":["Colle adhésif VIX 1711C/175","Colle","m"],"ACC-ATTACHE-NOIR":["ATTACHES NOIR","Accessoire","pièce"],"TIS-MONOSTRECH-NOIR":["MONOSTRECH NOIR","Tissu","m"],"FIL-EPIC120-9700":["COATS EPIC 120 NOIR COL 9700","Accessoire","m"],"FIL-GRAMAX160-9700":["COATS GRAMAX 160 NOIR COL 9700","Accessoire","m"],"PAC-PACK-PHARMA-HOMME":["PACK PHARMA_HOMME","Packaging","pièce"],"TIS-RENEW-FINE-GRIS":["Renew Fine Gris","Tissu","m","Renew Fine Gris"],"ACC-ATTACHE-GRIS":["ATTACHES GRIS","Accessoire","pièce"],"TIS-MONOSTRECH-GRIS":["MONOSTRECH GRIS","Tissu","m"],"FIL-EPIC120-9581":["COATS EPIC 120 GRIS COL 9581","Accessoire","m"],"FIL-GRAMAX160-9581":["COATS GRAMAX 160 GRIS COL 9581","Accessoire","m"],"TIS-CARESSE-BEIGE":["Caresse Beige","Tissu","m","Caresse Beige"],"ACC-ATTACHE-SABLE":["ATTACHES SABLE","Accessoire","pièce"],"TIS-MONOSTRECH-SABLE":["MONOSTRECH SABLE","Tissu","m"],"FIL-EPIC120-8178":["COATS EPIC 120 BEIGE COL 8178","Accessoire","m"],"FIL-GRAMAX160-8178":["COATS GRAMAX 160 BEIGE COL 8178","Accessoire","m"],"PAC-PACK-PHARMA-FEMME":["PACK PHARMA_FEMME","Packaging","pièce"],"TIS-CARESSE-ROSE":["Caresse Rose","Tissu","m","Caresse Rose"],"ACC-ATTACHE-ROSE":["ATTACHES ROSE","Accessoire","pièce"],"TIS-MONOSTRECH-ROSE":["MONOSTRECH ROSE","Tissu","m"],"FIL-EPIC120-3149":["COATS EPIC 120 ROSE COL 3149","Accessoire","m"],"FIL-GRAMAX160-3149":["COATS GRAMAX 160 ROSE COL 3149","Accessoire","m"],"TIS-REVOLUTIONAL-MILD-NOIR":["REVOLUTIONAL MILD NOIR","Tissu","m","REVOLUTIONAL MILD NOIR"],"PAC-PACK-SPORT":["PACK SPORT","Packaging","pièce"],"ACC-VELCRO-MALE-NOIR-100MM":["VELCRO MALE NOIR 100MM","Accessoire","m"],"ACC-VELCRO-FEMELLE-NOIR-100MM":["VELCRO FEMELLE NOIR 100MM","Accessoire","m"],"PAC-PACK-GILET-NOIR":["PACK GILET_NOIR","Packaging","pièce"],"TIS-VITA-TITANIUM":["Vita Titanium","Tissu","m","Vita Titanium"],"ACC-BOUCLE-MALE":["BOUCLE MALE","Accessoire","pièce"],"ACC-BOUCLE-FEMELLE":["BOUCLE FEMELLE","Accessoire","pièce"],"ACC-BOUTONS-PRESSION":["BOUTONS PRESSION","Accessoire","pièce"],"ACC-ELASTIQUE-624-2-H020-NOIR":["ELASTIQUE 624/2-H020-NOIR","Accessoire","m"],"FIL-M195":["Fil à Coudre GRIS COL M195  5000m","Accessoire","m"],"FIL-M424":["Fil à Coudre GRIS COL M424 10000m","Accessoire","m"],"FIL-M122":["Fil à Coudre COL M122 5000M","Accessoire","m"],"PAC-PACK-PRO-HOMME":["PACK PRO HOMME","Packaging","pièce"],"PAC-PACK-PRO-FEMME":["PACK PRO FEMME","Packaging","pièce"],"TIS-VITA-CLOUD":["Vita Cloud","Tissu","m","Vita Cloud"],"ACC-VELCRO-MALE-BLANC-100MM":["VELCRO MALE BLANC 100MM","Accessoire","m"],"ACC-VELCRO-FEMELLE-BLANC-100MM":["VELCRO FEMELLE BLANC 100MM","Accessoire","m"],"PAC-PACK-FLEX-HOMME":["PACK FLEX HOMME","Packaging","pièce"],"TIS-RENEW-CULT-NOIR":["Renew Cult Noir","Tissu","m","Renew Cult Noir"],"ACC-AGRAFE":["Agrafe","Accessoire","m"],"ACC-LAMINETTE-GOMME-0-5-6MM-S004":["LAMINETTE GOMME 0,5*6MM S004","Accessoire","kg"],"ACC-ATTACHE-REGLEUR-DH821":["Attaches régleurs DH 821 doré","Accessoire","pièce"],"ACC-COQUES-P152SQ10-80":["Coques P152SQ10 -80 (1 pc = 1 paire)","Accessoire","pièce"],"ACC-COQUES-P152SQ10-90":["Coques P152SQ10 -90 (1 pc = 1 paire)","Accessoire","pièce"],"ACC-COQUES-P152SQ10-100":["Coques P152SQ10 -100 (1 pc = 1 paire)","Accessoire","pièce"],"ACC-COQUES-P152SQ10-110":["Coques P152SQ10 -110 (1 pc = 1 paire)","Accessoire","pièce"],"ACC-COQUES-P152SQ10-120":["Coques P152SQ10 -120 (1 pc = 1 paire)","Accessoire","pièce"],"PAC-PACK-BRASSIERE":["PACK BRASSIERE","Packaging","pièce"],"ACC-COQUES-P152SQ10-130":["Coques P152SQ10 -130 (1 pc = 1 paire)","Accessoire","pièce"],"ACC-COQUES-P152SQ10-140":["Coques P152SQ10 -140 (1 pc = 1 paire)","Accessoire","pièce"],"ACC-BOUCLE-4813":["Boucle fixe retour tenseur baudrier (4813 - Wide Mouth sliplok 25 black)","Accessoire","pièce"],"ACC-BOUCLE-W670":["Boucle réglage armement tenseur épaule (W670 - Auto Spring Cam 25 black)","Accessoire","pièce"],"ACC-BOUCLE-7169AT":["Boucle sac à dos (7169-AT - Single Bar Duckbill 25 black)","Accessoire","pièce"],"ACC-BOUCLE-W550-M":["Boucle acétale baudrier mâle (W550 Champion 25 (M) black)","Accessoire","pièce"],"ACC-BOUCLE-W552-F":["Boucle acétale baudrier femelle (W552 Dual Champion 25 (F) black)","Accessoire","pièce"],"ACC-SANGLE-5825":["Sangle principale (5825 largeur 25 couleur 920 tirant rigide)","Accessoire","m"],"ACC-ELASTIQUE-5572":["Élastique tenseurs (5572 U99 largeur 25 sangle élastique)","Accessoire","m"],"ACC-AGRIPPANT-6944":["Élastique attache boucle baudrier (6944 largeur 50 couleur 920 bande agrippante)","Accessoire","m"],"ACC-BORDURE-6478":["Bordage filet (6478 largeur 25 couleur 920 bordure pliante)","Accessoire","m"],"ACC-BORDAGE-FRECCIATINO":["Bordage (NR FRECCIATINO PEC, with 25mm black)","Accessoire","m"],"TIS-MOUSSE-CAREFOAM43":["Mousse (CAREFOAM 43 NOIR - 2200×1100×5 MM SHORE 43 NOIR)","Tissu","panneau"],"TIS-FILET-SPIDER":["Filet (Spider)","Tissu","m"],"TIS-3D-RED-VISEU":["3D (Red Viseu - Laize 150cm)","Tissu","m"],"TIS-MAILLE-PVC-REGILLA6":["Maille PVC (Regilla 6 - Laize 150cm)","Tissu","m"],"PAC-SAC-LAVAGE":["SAC LAVAGE","Packaging","pièce"],"PAC-PACK-EXOSQUELETTE":["PACK EXOSQUELETTE","Packaging","pièce"],"PAC-PACK-FLEX-FEMME":["PACK FLEX FEMME","Packaging","pièce"],"ACC-BRETELLE-TC1276-22":["Bretelle TC1276/22 black","Accessoire","m"]},"bom":{"PHARMA_HOMME COL V NOIR":[["ADH-VIX1711C-175","XS",0.22,"GADH"],["ADH-VIX1711C-175","S",0.22,"GADH"],["ADH-VIX1711C-175","M",0.22,"GADH"],["ADH-VIX1711C-175","L",0.28,"GADH"],["ADH-VIX1711C-175","XL",0.28,"GADH"],["ADH-VIX1711C-175","XXL",0.28,"GADH"],["ADH-VIX1711C-175","XXXL",0.33,"GADH"],["ACC-ATTACHE-NOIR","*",2,"CONF"],["TIS-MONOSTRECH-NOIR","*",0.05,"CONF"],["FIL-EPIC120-9700","*",50,"CONF"],["FIL-GRAMAX160-9700","*",100,"CONF"],["PAC-PACK-PHARMA-HOMME","*",1,"EMB"]],"PHARMA_HOMME COL V GRIS":[["ADH-VIX1711C-175","XS",0.22,"GADH"],["ADH-VIX1711C-175","S",0.22,"GADH"],["ADH-VIX1711C-175","M",0.22,"GADH"],["ADH-VIX1711C-175","L",0.28,"GADH"],["ADH-VIX1711C-175","XL",0.28,"GADH"],["ADH-VIX1711C-175","XXL",0.28,"GADH"],["ADH-VIX1711C-175","XXXL",0.33,"GADH"],["ACC-ATTACHE-GRIS","*",2,"CONF"],["TIS-MONOSTRECH-GRIS","*",0.05,"CONF"],["FIL-EPIC120-9581","*",50,"CONF"],["FIL-GRAMAX160-9581","*",100,"CONF"],["PAC-PACK-PHARMA-HOMME","*",1,"EMB"]],"PHARMA_HOMME COL V SABLE":[["ADH-VIX1711C-175","XS",0.22,"GADH"],["ADH-VIX1711C-175","S",0.22,"GADH"],["ADH-VIX1711C-175","M",0.22,"GADH"],["ADH-VIX1711C-175","L",0.28,"GADH"],["ADH-VIX1711C-175","XL",0.28,"GADH"],["ADH-VIX1711C-175","XXL",0.28,"GADH"],["ADH-VIX1711C-175","XXXL",0.33,"GADH"],["ACC-ATTACHE-SABLE","*",2,"CONF"],["TIS-MONOSTRECH-SABLE","*",0.05,"CONF"],["FIL-EPIC120-8178","*",50,"CONF"],["FIL-GRAMAX160-8178","*",100,"CONF"],["PAC-PACK-PHARMA-HOMME","*",1,"EMB"]],"PHARMA_FEMME COL V NOIR":[["ADH-VIX1711C-175","XS",0.22,"GADH"],["ADH-VIX1711C-175","S",0.22,"GADH"],["ADH-VIX1711C-175","M",0.22,"GADH"],["ADH-VIX1711C-175","L",0.28,"GADH"],["ADH-VIX1711C-175","XL",0.28,"GADH"],["ADH-VIX1711C-175","XXL",0.28,"GADH"],["ADH-VIX1711C-175","XXXL",0.33,"GADH"],["ACC-ATTACHE-NOIR","*",2,"CONF"],["TIS-MONOSTRECH-NOIR","*",0.05,"CONF"],["FIL-EPIC120-9700","*",50,"CONF"],["FIL-GRAMAX160-9700","*",100,"CONF"],["PAC-PACK-PHARMA-FEMME","*",1,"EMB"]],"PHARMA_FEMME COL V ROSE POUDRE":[["ADH-VIX1711C-175","XS",0.22,"GADH"],["ADH-VIX1711C-175","S",0.22,"GADH"],["ADH-VIX1711C-175","M",0.22,"GADH"],["ADH-VIX1711C-175","L",0.28,"GADH"],["ADH-VIX1711C-175","XL",0.28,"GADH"],["ADH-VIX1711C-175","XXL",0.28,"GADH"],["ADH-VIX1711C-175","XXXL",0.33,"GADH"],["ACC-ATTACHE-ROSE","*",2,"CONF"],["TIS-MONOSTRECH-ROSE","*",0.05,"CONF"],["FIL-EPIC120-3149","*",50,"CONF"],["FIL-GRAMAX160-3149","*",100,"CONF"],["PAC-PACK-PHARMA-FEMME","*",1,"EMB"]],"PHARMA_FEMME COL ROND NOIR":[["ADH-VIX1711C-175","XS",0.22,"GADH"],["ADH-VIX1711C-175","S",0.22,"GADH"],["ADH-VIX1711C-175","M",0.22,"GADH"],["ADH-VIX1711C-175","L",0.28,"GADH"],["ADH-VIX1711C-175","XL",0.28,"GADH"],["ADH-VIX1711C-175","XXL",0.28,"GADH"],["ADH-VIX1711C-175","XXXL",0.33,"GADH"],["ACC-ATTACHE-NOIR","*",2,"CONF"],["TIS-MONOSTRECH-NOIR","*",0.05,"CONF"],["FIL-EPIC120-9700","*",50,"CONF"],["FIL-GRAMAX160-9700","*",100,"CONF"],["PAC-PACK-PHARMA-FEMME","*",1,"EMB"]],"PHARMA_FEMME COL ROND ROSE POUDRE":[["ADH-VIX1711C-175","XS",0.22,"GADH"],["ADH-VIX1711C-175","S",0.22,"GADH"],["ADH-VIX1711C-175","M",0.22,"GADH"],["ADH-VIX1711C-175","L",0.28,"GADH"],["ADH-VIX1711C-175","XL",0.28,"GADH"],["ADH-VIX1711C-175","XXL",0.28,"GADH"],["ADH-VIX1711C-175","XXXL",0.33,"GADH"],["ACC-ATTACHE-ROSE","*",2,"CONF"],["TIS-MONOSTRECH-ROSE","*",0.05,"CONF"],["FIL-EPIC120-3149","*",50,"CONF"],["FIL-GRAMAX160-3149","*",100,"CONF"],["PAC-PACK-PHARMA-FEMME","*",1,"EMB"]],"Tee-shirt Sport homme noir":[["ADH-VIX1711C-175","*",0.25,"GADH"],["ACC-ATTACHE-NOIR","*",2,"CONF"],["TIS-REVOLUTIONAL-MILD-NOIR","*",0.05,"CONF"],["FIL-EPIC120-9700","*",50,"CONF"],["FIL-GRAMAX160-9700","*",100,"CONF"],["PAC-PACK-SPORT","*",1,"EMB"]],"Tee-shirt Sport femme noir":[["ADH-VIX1711C-175","*",0.25,"GADH"],["ACC-ATTACHE-NOIR","*",2,"CONF"],["TIS-REVOLUTIONAL-MILD-NOIR","*",0.05,"CONF"],["FIL-EPIC120-9700","*",50,"CONF"],["FIL-GRAMAX160-9700","*",100,"CONF"],["PAC-PACK-SPORT","*",1,"EMB"]],"Gilet homme noir":[["ADH-VIX1711C-175","*",0.3,"GADH"],["ACC-VELCRO-MALE-NOIR-100MM","*",0.11,"CONF"],["ACC-VELCRO-FEMELLE-NOIR-100MM","*",0.3,"CONF"],["TIS-MONOSTRECH-NOIR","*",0.05,"CONF"],["FIL-EPIC120-9700","*",50,"CONF"],["FIL-GRAMAX160-9700","*",100,"CONF"],["PAC-PACK-GILET-NOIR","*",1,"EMB"]],"Gilet femme noir":[["ADH-VIX1711C-175","*",0.3,"GADH"],["ACC-VELCRO-MALE-NOIR-100MM","*",0.11,"CONF"],["ACC-VELCRO-FEMELLE-NOIR-100MM","*",0.3,"CONF"],["TIS-MONOSTRECH-NOIR","*",0.05,"CONF"],["FIL-EPIC120-9700","*",50,"CONF"],["FIL-GRAMAX160-9700","*",100,"CONF"],["PAC-PACK-GILET-NOIR","*",1,"EMB"]],"LYNE PRO homme gris":[["ADH-VIX1711C-175","*",0.3,"GADH"],["ACC-BOUCLE-MALE","*",1,"CONF"],["ACC-BOUCLE-FEMELLE","*",1,"CONF"],["ACC-BOUTONS-PRESSION","*",2,"CONF"],["ACC-ELASTIQUE-624-2-H020-NOIR","*",0.48,"CONF"],["TIS-VITA-TITANIUM","*",0.05,"CONF"],["FIL-M195","*",50,"CONF"],["FIL-M424","*",100,"CONF"],["FIL-M122","*",30,"CONF"],["PAC-PACK-PRO-HOMME","*",1,"EMB"]],"LYNE PRO femme gris":[["ADH-VIX1711C-175","*",0.3,"GADH"],["ACC-BOUCLE-MALE","*",1,"CONF"],["ACC-BOUCLE-FEMELLE","*",1,"CONF"],["ACC-BOUTONS-PRESSION","*",2,"CONF"],["ACC-ELASTIQUE-624-2-H020-NOIR","*",0.48,"CONF"],["TIS-VITA-TITANIUM","*",0.05,"CONF"],["FIL-M195","*",50,"CONF"],["FIL-M424","*",100,"CONF"],["FIL-M122","*",30,"CONF"],["PAC-PACK-PRO-FEMME","*",1,"EMB"]],"LYNE FLEX homme gris":[["ADH-VIX1711C-175","*",0.3,"GADH"],["ACC-VELCRO-MALE-BLANC-100MM","*",0.11,"CONF"],["ACC-VELCRO-FEMELLE-BLANC-100MM","*",0.3,"CONF"],["TIS-VITA-CLOUD","*",0.05,"CONF"],["FIL-EPIC120-9581","*",50,"CONF"],["FIL-GRAMAX160-9581","*",100,"CONF"],["PAC-PACK-FLEX-HOMME","*",1,"EMB"]],"LYNE FLEX femme gris":[["ADH-VIX1711C-175","*",0.3,"GADH"],["ACC-VELCRO-MALE-BLANC-100MM","*",0.11,"CONF"],["ACC-VELCRO-FEMELLE-BLANC-100MM","*",0.3,"CONF"],["TIS-VITA-CLOUD","*",0.05,"CONF"],["FIL-EPIC120-9581","*",50,"CONF"],["FIL-GRAMAX160-9581","*",100,"CONF"],["PAC-PACK-FLEX-FEMME","*",1,"EMB"]],"BRASSIÈRE A-B":[["TIS-RENEW-CULT-NOIR","*",0.115,"MMGT"],["ADH-VIX1711C-175","S",0.127,"GADH"],["ADH-VIX1711C-175","M",0.143,"GADH"],["ADH-VIX1711C-175","L",0.192,"GADH"],["ADH-VIX1711C-175","XL",0.24,"GADH"],["ADH-VIX1711C-175","XXL",0.3,"GADH"],["ACC-AGRAFE","S",0.09,"CONF"],["ACC-AGRAFE","M",0.11,"CONF"],["ACC-AGRAFE","L",0.13,"CONF"],["ACC-AGRAFE","XL",0.15,"CONF"],["ACC-AGRAFE","XXL",0.17,"CONF"],["ACC-LAMINETTE-GOMME-0-5-6MM-S004","*",0.00288,"CONF"],["ACC-ATTACHE-REGLEUR-DH821","*",4,"CONF"],["ACC-BRETELLE-TC1276-22","*",0.51,"CONF"],["ACC-COQUES-P152SQ10-80","S",1,"CONF"],["ACC-COQUES-P152SQ10-90","M",1,"CONF"],["ACC-COQUES-P152SQ10-100","L",1,"CONF"],["ACC-COQUES-P152SQ10-110","XL",1,"CONF"],["ACC-COQUES-P152SQ10-120","XXL",1,"CONF"],["PAC-PACK-BRASSIERE","*",1,"EMB"]],"BRASSIÈRE C-D":[["TIS-RENEW-CULT-NOIR","*",0.137,"MMGT"],["ADH-VIX1711C-175","S",0.158,"GADH"],["ADH-VIX1711C-175","M",0.168,"GADH"],["ADH-VIX1711C-175","L",0.162,"GADH"],["ADH-VIX1711C-175","XL",0.228,"GADH"],["ADH-VIX1711C-175","XXL",0.325,"GADH"],["ACC-AGRAFE","S",0.11,"CONF"],["ACC-AGRAFE","M",0.13,"CONF"],["ACC-AGRAFE","L",0.15,"CONF"],["ACC-AGRAFE","XL",0.17,"CONF"],["ACC-AGRAFE","XXL",0.19,"CONF"],["ACC-LAMINETTE-GOMME-0-5-6MM-S004","*",0.00288,"CONF"],["ACC-ATTACHE-REGLEUR-DH821","*",4,"CONF"],["ACC-BRETELLE-TC1276-22","*",0.41,"CONF"],["ACC-COQUES-P152SQ10-90","S",1,"CONF"],["ACC-COQUES-P152SQ10-100","M",1,"CONF"],["ACC-COQUES-P152SQ10-110","L",1,"CONF"],["ACC-COQUES-P152SQ10-120","XL",1,"CONF"],["ACC-COQUES-P152SQ10-130","XXL",1,"CONF"],["PAC-PACK-BRASSIERE","*",1,"EMB"]],"BRASSIÈRE E-F":[["TIS-RENEW-CULT-NOIR","*",0.157,"MMGT"],["ADH-VIX1711C-175","S",0.158,"GADH"],["ADH-VIX1711C-175","M",0.178,"GADH"],["ADH-VIX1711C-175","L",0.24,"GADH"],["ADH-VIX1711C-175","XL",0.235,"GADH"],["ADH-VIX1711C-175","XXL",0.33,"GADH"],["ACC-AGRAFE","S",0.13,"CONF"],["ACC-AGRAFE","M",0.15,"CONF"],["ACC-AGRAFE","L",0.17,"CONF"],["ACC-AGRAFE","XL",0.19,"CONF"],["ACC-AGRAFE","XXL",0.21,"CONF"],["ACC-LAMINETTE-GOMME-0-5-6MM-S004","*",0.00288,"CONF"],["ACC-ATTACHE-REGLEUR-DH821","*",4,"CONF"],["ACC-BRETELLE-TC1276-22","*",0.41,"CONF"],["ACC-COQUES-P152SQ10-100","S",1,"CONF"],["ACC-COQUES-P152SQ10-110","M",1,"CONF"],["ACC-COQUES-P152SQ10-120","L",1,"CONF"],["ACC-COQUES-P152SQ10-130","XL",1,"CONF"],["ACC-COQUES-P152SQ10-140","XXL",1,"CONF"],["PAC-PACK-BRASSIERE","*",1,"EMB"]],"BRASSIÈRE G-H":[["TIS-RENEW-CULT-NOIR","*",0.187,"MMGT"],["ADH-VIX1711C-175","S",0.158,"GADH"],["ADH-VIX1711C-175","M",0.225,"GADH"],["ADH-VIX1711C-175","L",0.195,"GADH"],["ADH-VIX1711C-175","XL",0.303,"GADH"],["ADH-VIX1711C-175","XXL",0.345,"GADH"],["ACC-AGRAFE","S",0.15,"CONF"],["ACC-AGRAFE","M",0.17,"CONF"],["ACC-AGRAFE","L",0.19,"CONF"],["ACC-AGRAFE","XL",0.21,"CONF"],["ACC-AGRAFE","XXL",0.23,"CONF"],["ACC-LAMINETTE-GOMME-0-5-6MM-S004","*",0.00288,"CONF"],["ACC-ATTACHE-REGLEUR-DH821","*",4,"CONF"],["ACC-BRETELLE-TC1276-22","*",0.41,"CONF"],["ACC-COQUES-P152SQ10-110","S",1,"CONF"],["ACC-COQUES-P152SQ10-120","M",1,"CONF"],["ACC-COQUES-P152SQ10-130","L",1,"CONF"],["ACC-COQUES-P152SQ10-140","XL",1,"CONF"],["ACC-COQUES-P152SQ10-140","XXL",1,"CONF"],["PAC-PACK-BRASSIERE","*",1,"EMB"]],"EXOSQUELETTE":[["ACC-BOUCLE-4813","*",4,"CONF"],["ACC-BOUCLE-W670","*",2,"CONF"],["ACC-BOUCLE-7169AT","*",2,"CONF"],["ACC-BOUCLE-W550-M","*",2,"CONF"],["ACC-BOUCLE-W552-F","*",2,"CONF"],["ACC-SANGLE-5825","*",3.9,"CONF"],["ACC-ELASTIQUE-5572","*",2.0,"CONF"],["ACC-AGRIPPANT-6944","*",0.3,"CONF"],["ACC-BORDURE-6478","*",0.3,"CONF"],["ACC-BORDAGE-FRECCIATINO","*",7.82,"CONF"],["TIS-MOUSSE-CAREFOAM43","*",0.25,"CONF"],["TIS-FILET-SPIDER","*",0.06,"CONF"],["TIS-3D-RED-VISEU","*",0.49,"CONF"],["TIS-MAILLE-PVC-REGILLA6","*",0.49,"CONF"],["PAC-SAC-LAVAGE","*",1,"EMB"],["PAC-PACK-EXOSQUELETTE","*",1,"EMB"]]},"nomen":[["BRASSIÈRE","BRASSIÈRE A-B","S","Renew Cult Noir","",0,0.253,0],["BRASSIÈRE","BRASSIÈRE A-B","M","Renew Cult Noir","",0,0.287,0],["BRASSIÈRE","BRASSIÈRE A-B","L","Renew Cult Noir","",0,0.384,0],["BRASSIÈRE","BRASSIÈRE A-B","XL","Renew Cult Noir","",0,0.48,0],["BRASSIÈRE","BRASSIÈRE A-B","XXL","Renew Cult Noir","",0,0.6,0],["BRASSIÈRE","BRASSIÈRE C-D","S","Renew Cult Noir","",0,0.316,0],["BRASSIÈRE","BRASSIÈRE C-D","M","Renew Cult Noir","",0,0.336,0],["BRASSIÈRE","BRASSIÈRE C-D","L","Renew Cult Noir","",0,0.323,0],["BRASSIÈRE","BRASSIÈRE C-D","XL","Renew Cult Noir","",0,0.455,0],["BRASSIÈRE","BRASSIÈRE C-D","XXL","Renew Cult Noir","",0,0.65,0],["BRASSIÈRE","BRASSIÈRE E-F","S","Renew Cult Noir","",0,0.316,0],["BRASSIÈRE","BRASSIÈRE E-F","M","Renew Cult Noir","",0,0.356,0],["BRASSIÈRE","BRASSIÈRE E-F","L","Renew Cult Noir","",0,0.48,0],["BRASSIÈRE","BRASSIÈRE E-F","XL","Renew Cult Noir","",0,0.47,0],["BRASSIÈRE","BRASSIÈRE E-F","XXL","Renew Cult Noir","",0,0.66,0],["BRASSIÈRE","BRASSIÈRE G-H","S","Renew Cult Noir","",0,0.316,0],["BRASSIÈRE","BRASSIÈRE G-H","M","Renew Cult Noir","",0,0.45,0],["BRASSIÈRE","BRASSIÈRE G-H","L","Renew Cult Noir","",0,0.39,0],["BRASSIÈRE","BRASSIÈRE G-H","XL","Renew Cult Noir","",0,0.607,0],["BRASSIÈRE","BRASSIÈRE G-H","XXL","Renew Cult Noir","",0,0.69,0],["EXOSQUELETTE","EXOSQUELETTE","TU","","",0,0,0]]};
/* Sous-vêtements SV (ajoutés le 06/11/2026, retirés le 07/11/2026 : plus utilisés) : 3 modèles, 7 coloris, tailles H1.P1 … H2.P4. */
var SV_TAILLES = ["H1.P1","H1.P2","H1.P3","H1.P4","H2.P2","H2.P3","H2.P4"];
var SV_MODELES = [["SV-CV-HOMME", ["Sous-vêtement homme col V noir", "Sous-vêtement homme col V sable", "Sous-vêtement homme col V gris"]],
  ["SV-CR-FEMME", ["Sous-vêtement femme col rond noir", "Sous-vêtement femme col rond rose poudré"]],
  ["SV-CV-FEMME", ["Sous-vêtement femme col V noir", "Sous-vêtement femme col V rose poudré"]]];
/* Sous-vêtements SV retirés le 07/11/2026 (plus utilisés) : enlevés une seule fois du catalogue et de la nomenclature
   des matières ; une référence déjà commandée (lignes de commande) est gardée. */
function retirerSousVetementsSV(){
  S.ajouts = S.ajouts || {};
  if (S.ajouts.svRetire20261107 || VUE === "gadh" || lectureSeule()) return false;
  var libs = {}; SV_MODELES.forEach(function(m){ m[1].forEach(function(lib){ libs[lib] = 1; }); });
  var utilises = {}; S.lines.forEach(function(l){ if (libs[l.lib]) utilises[l.lib] = 1; });
  S.nomen = S.nomen.filter(function(n){ return !(libs[n.lib] && !utilises[n.lib]); });
  if (S.bom) Object.keys(S.bom).forEach(function(lib){ if (libs[lib] && !utilises[lib]) delete S.bom[lib]; });
  S.ajouts.sv20261106 = S.ajouts.sv20261106 || today();
  S.ajouts.svRetire20261107 = today();
  return true;
}
function appliquerMajNomenclature(){
  var M = NOMEN_MAJ; if (S.majNomen === M.v || VUE === "gadh" || lectureSeule()) return false;
  var refsMv = {}; mvListe().forEach(function(m){ refsMv[m.ref] = 1; });
  Object.keys(M.renommer).forEach(function(old){
    var nw = M.renommer[old];
    S.nomen.forEach(function(n){ if (n.t1 === old) n.t1 = nw; if (n.t2 === old) n.t2 = nw; });
    if (old in S.stock){ S.stock[nw] = S.stock[old]; delete S.stock[old]; }
    Object.keys(S.mat).forEach(function(r){ var m = S.mat[r]; if (m[3] !== old && !(m[1] === "Tissu" && m[0] === old)) return; if (!refsMv[r]) delete S.mat[r]; else { m[0] = nw; m[3] = nw; } });
  });
  var nAj = 0;
  M.nomen.forEach(function(a){ if (S.nomen.some(function(n){ return n.lib === a[1] && n.size === a[2]; })) return; S.nomen.push({model:a[0], lib:a[1], size:a[2], t1:a[3], t2:a[4], cc:a[5], ca:a[6], ca2:a[7], colle:0}); nAj++; });
  var nArt = 0;
  Object.keys(M.mat).forEach(function(r){
    var e = M.mat[r].slice(), old = S.mat[r];
    if (old && refsMv[r] && old[2] !== e[2]) e[2] = old[2];   /* unité figée par les mouvements existants */
    if (!old) nArt++;
    S.mat[r] = e;
  });
  Object.keys(M.bom).forEach(function(lib){ S.bom[lib] = M.bom[lib].map(function(b){ return b.slice(); }); });
  S.majNomen = M.v;
  bomJournal("Nomenclature complète importée (validée le " + dmy(M.v) + ") : " + Object.keys(M.bom).length + " modèles, " + Object.keys(M.mat).length + " articles (" + nArt + " nouveaux), " + nAj + " tailles ajoutées (brassières, exosquelette)");
  return true;
}

/* Fils à coudre : comptés en mètres, achetés en cônes de 5000 m ou 10000 m (validé le 21/10) :
   longueur lue dans la désignation (« 5000m », « 10000m »), sinon COATS EPIC = 5000 m et COATS GRAMAX = 10000 m.
   Renseigné une seule fois si le conditionnement est vide (une valeur saisie dans Stock › Articles n'est jamais écrasée). */
function coneFil(ref){
  var m = S.mat[ref]; if (!m || ref.indexOf("FIL-") !== 0) return 0;
  var x = /(\d{4,5})\s*m\b/i.exec(m[0]); if (x) return +x[1];
  if (/EPIC/i.test(ref)) return 5000; if (/GRAMAX/i.test(ref)) return 10000; return 0;
}
function conditionnementsFils(){
  if (VUE === "gadh" || lectureSeule() || (HOST && !STK)) return 0;
  var n = 0;
  Object.keys(S.mat).forEach(function(r){
    var c = coneFil(r), sp = S.sp[r] || {}; if (!c || sp.cond) return;
    var nv = JSON.parse(JSON.stringify(sp)); nv.cond = c;
    try { stkEcrire("sp", r, nv); n++; } catch (e) {}
  });
  return n;
}

/* ---------- données de stock ---------- */
S.mv = {}; S.cf = {}; S.sp = {}; S.scfg = {}; S.hi = {};
function stockHote(){ try { return (window.parent && window.parent !== window && window.parent.grpStockStore) || null; } catch (e) { return null; } }
var STK = stockHote();
function stockDispo(){ return VUE !== "gadh" && (!STK || STK.dispo()); }
function lectureSeule(){ try { return !!(HOST && HOST.lectureSeule && HOST.lectureSeule()); } catch (e) { return false; } }
function chargerStock(){
  if (VUE === "gadh") return;
  if (STK){ var d = STK.lire(); S.mv = d.mv || {}; S.cf = d.cf || {}; S.sp = d.sp || {}; S.scfg = d.scfg || {}; S.hi = d.hi || {}; }
  else { try { var x = JSON.parse(localStorage.getItem("percko_stk") || "{}"); S.mv = x.mv || {}; S.cf = x.cf || {}; S.sp = x.sp || {}; S.scfg = x.scfg || {}; S.hi = x.hi || {}; } catch (e) {} }
  relireMvLots();
}
/* aucun nouveau mouvement tant que le propriétaire de l'article n'est pas défini : il est figé dans chaque mouvement */
function sansProp(refs){ var x = refs.filter(function(r){ return S.mat[r] && !propDefini(r); }); return x.length ? "Propriétaire non défini : " + x.slice(0, 5).map(artNom).join(", ") + (x.length > 5 ? " (+" + (x.length - 5) + ")" : "") + ". Définissez-le (PERCKO ou TEK-TREND) dans le tableau Articles." : ""; }
function exigerProp(refs){ var e = sansProp(refs); if (e) throw new Error(e); }
function stkEcrire(coll, id, rec){
  if (lectureSeule()) throw new Error("Lecture seule : votre profil ne permet pas de modifier le stock.");
  /* chaque mouvement garde tout ce qui l'identifie, figé à sa création : propriétaire, désignation, unité, auteur (23/12/2026) */
  if (coll === "mv" && rec){
    if (rec.pr !== "PERCKO" && rec.pr !== "TEK-TREND"){ if (propDefini(rec.ref)) rec.pr = propDe(rec.ref); else delete rec.pr; }
    if (!rec.des) rec.des = artNom(rec.ref); if (!rec.un) rec.un = artUnite(rec.ref);
    if (!rec.u) rec.u = utilisateur(); if (!rec.ts) rec.ts = Date.now();
    if (!rec.h && rec.d === today()) rec.h = new Date().toTimeString().slice(0, 5);
  }
  if (coll === "mv" && rec && rec.lot0){ rec = Object.assign({}, rec, {lot:rec.lot0}); delete rec.lot0; }   /* commande renommée : le mouvement garde son numéro d'origine */
  var spAvant = coll === "sp" ? S.sp[id] : null, motifH = coll === "sp" ? stkEcrire.motif : "";
  if (STK){ if (!STK.ecrire(coll, id, rec)) throw new Error("Enregistrement impossible (données pas encore chargées ou droits insuffisants)."); }
  if (rec === null) delete S[coll][id]; else S[coll][id] = rec;
  if (coll === "sp") histArticle(id, histDiff(HIST_SP, spAvant || {}, rec || {}), motifH);
  if (!STK) try { localStorage.setItem("percko_stk", JSON.stringify({mv:S.mv, cf:S.cf, sp:S.sp, scfg:S.scfg, hi:S.hi})); } catch (e) {}
  if (coll === "mv" && rec && rec.lot) relireMvLots();
}
/* historique des fiches articles (stk_hist) : ancienne valeur, nouvelle valeur, date, auteur, motif */
var HIST_SP = {prop:"Propriétaire", seuil:"Stock minimum", smax:"Stock maximum", prix:"Prix d'achat", cond:"Conditionnement", fourn:"Fournisseur", refF:"Référence fournisseur", cb:"Code-barres", empl:"Emplacement", delai:"Délai", inactif:"Article masqué", fi:"Famille", clientVisible:"Visible client", pfam:"Familles produit"};
function histDiff(champs, a, n){ var o = [], t = function(v){ return v === undefined || v === null || v === "" || v === false ? "" : v === true ? "oui" : Array.isArray(v) ? v.join(", ") : String(v); }; Object.keys(champs).forEach(function(k){ var x = t(a[k]), y = t(n[k]); if (x !== y) o.push({c:champs[k], a:x, n:y}); }); return o; }
function histArticle(ref, ch, motif){ if (!ch.length) return; var id = nid("H"); try { stkEcrire("hi", id, {id:id, ref:ref, d:today(), ts:Date.now(), u:utilisateur(), ch:ch, motif:motif || ""}); } catch (e) { console.error(e); } }
/* seule façon d'écrire la désignation, la catégorie et l'unité d'un article : la modification est tracée */
function matEcrire(ref, rec, motif){
  var a = S.mat[ref]; S.mat[ref] = rec;
  histArticle(ref, a ? histDiff({0:"Désignation", 1:"Catégorie", 2:"Unité"}, a, rec) : [{c:"Création", a:"", n:rec[0] + " · " + rec[2]}], motif);
}
/* fiche enregistrée avec un motif (changement de propriétaire, import) */
function spEcrire(ref, sp, motif){ stkEcrire.motif = motif || ""; try { stkEcrire("sp", ref, sp); } finally { stkEcrire.motif = ""; } }
/* changement de propriétaire : refusé tant qu'il reste du stock, une réservation ou des sorties en cours chez l'ancien ;
   les anciens mouvements gardent toujours leur propriétaire. Renvoie les champs à ajouter à la fiche. */
function changementProp(ref, nv, motif){   /* première définition (propriétaire encore vide) : possible si aucun mouvement n'est au nom de l'autre */
  var sp = S.sp[ref] || {}, anc = propDe(ref), defini = sp.prop === "PERCKO" || sp.prop === "TEK-TREND";
  if (PROPRIETAIRES.indexOf(nv) < 0) throw new Error("Choisissez le propriétaire : PERCKO ou TEK-TREND.");
  if (defini && nv === anc) return {};
  var ms = mvListe().filter(function(m){ return m.ref === ref; }); if (!ms.length) return {};
  var sans = ms.some(function(m){ return !m.pr; });
  if (nv === anc) return {};
  if (!cleanTxt(motif)) throw new Error("Changement de propriétaire de " + artNom(ref) + " : le motif est obligatoire.");
  var pp = physParProp()[ref] || {}, reste = 0;
  /* aucun mouvement n'a encore son propriétaire figé : c'est la correction d'une fiche mal remplie, pas un transfert (motif obligatoire, tracé) */
  if (defini && !sp.prop0 && ms.every(function(m){ return !m.pr; })) return {};
  if (defini) reste = pp[anc] || 0; else ms.forEach(function(m){ if (m.pr === anc) reste = r4(reste + mvEffet(m)); });
  if (reste) throw new Error(artNom(ref) + " : il reste " + fq(ref, reste) + " chez " + anc + ". Aucun stock ne change de propriétaire : créez un article séparé pour " + nv + ".");
  if (lotsActifs().some(function(lot){ return reservesLot(lot)[ref] || ((sortiesLot(lot)[ref] || {}).tot || 0) > 0 && lotStockOuvert(lot); })) throw new Error(artNom(ref) + " : une commande en cours utilise cet article. Clôturez-la d'abord ou créez un article séparé.");
  return defini && sans && !sp.prop0 ? {prop0:anc} : {};
}
function utilisateur(){ try { return (STK && STK.utilisateur()) || ""; } catch (e) { return ""; } }
/* enlèvements saisis avant la mise en place du stock (onglet Stock, première version) : repris une seule fois */
function reprendreAnciensMouvements(){
  if (!S.stk || !S.stk.length || VUE === "gadh" || (HOST && !STK)) return false;
  S.stk.forEach(function(m){
    if (S.mv[m.id]) return;
    var ref = m.a === "COLLE" ? REF_COLLE_LEG : refTissu(m.a);
    if (m.a === "COLLE" && !S.mat[REF_COLLE_LEG]) S.mat[REF_COLLE_LEG] = ["Colle adhésive", "Colle", S.colleU || "g"];
    if (m.a !== "COLLE" && !S.mat[ref]) S.mat[ref] = [m.a, "Tissu", "m", m.a];
    stkEcrire("mv", m.id, {id:m.id, d:m.d, t:m.t === "E" ? "E" : "S", ref:ref, q:m.q, lot:m.lot || "", et:m.dest || "", doc:m.n || "", motif:"", u:"", ts:Date.now()});
  });
  S.stk = []; return true;
}

/* ---------- calculs ---------- */
function mvListe(){ return Object.keys(S.mv).map(function(k){ return S.mv[k]; }); }
function mvEffet(m){ return m.t === "E" || m.t === "R" || m.t === "A" ? m.q : (m.t === "S" || m.t === "P") ? -m.q : 0; }
function physiques(){ var o = {}; mvListe().forEach(function(m){ o[m.ref] = r4((o[m.ref] || 0) + mvEffet(m)); }); return o; }
/* stock physique, quarantaine et utilisable du propriétaire de l'article (jamais les deux propriétaires additionnés) */
function physProprio(){ var pp = physParProp(), o = {}; Object.keys(pp).forEach(function(r){ o[r] = pp[r][propDe(r)] || 0; }); return o; }
function quarProprio(){ var q = indispoParProp(), o = {}; Object.keys(q).forEach(function(r){ o[r] = Math.max(0, q[r][propDe(r)] || 0); }); return o; }
/* disponible pour une commande : physique − quarantaine − réservations des AUTRES commandes */
function dispoPourLot(lot){
  var p = physProprio(), q = quarProprio(), rt = reservesTotales(), rl = lot ? reservesLot(lot) : {}, o = {};
  Object.keys(p).forEach(function(r){ o[r] = r4(p[r] - (q[r] || 0) - ((rt[r] || 0) - (rl[r] || 0))); }); return o;
}
/* sorties nettes (sorties − retours) d'une commande : {ref: {tot, PROGES, GADH, …}} */
function sortiesLot(lot){
  var o = {};
  mvListe().forEach(function(m){
    if (m.lot !== lot || (m.t !== "S" && m.t !== "R")) return;
    var q = m.t === "S" ? m.q : -m.q, x = o[m.ref] || (o[m.ref] = {tot:0}), e = m.et || "?";   /* « ? » : ancienne sortie saisie sans étape */
    x.tot = r4(x.tot + q); x[e] = r4((x[e] || 0) + q);
  });
  return o;
}
/* reste théorique à sortir pour une étape : jamais plus que le reste de la commande, même si une ancienne sortie n'a pas d'étape */
function resteEtape(b, s, et){ b = b || {}; s = s || {}; return Math.max(0, r4(Math.min((b[et] || 0) - (s[et] || 0), (b.tot || 0) - (s.tot || 0)))); }
/* quantité envoyée vers un centre pour une commande : {ref: q} */
function envoyeLot(lot, dest){ var s = sortiesLot(lot), o = {}; Object.keys(s).forEach(function(r){ if (s[r][dest]) o[r] = s[r][dest]; }); return o; }
/* même chose par nom de tissu (fiches PROGES / GADH) */
function envoyeParTissu(lot, dest){
  var e = envoyeLot(lot, dest), o = {};
  Object.keys(e).forEach(function(r){ var m = S.mat[r]; if (m && m[1] === "Tissu") o[m[3] || m[0]] = e[r]; });
  o.__colle = e[REF_COLLE_LEG] || 0; o.__refs = e;
  return o;
}
function lotsActifs(){
  return sortedUnique(S.lines.map(function(l){ return l.lot; })).filter(function(lot){ var L = S.lots[lot] || {}; return lotReady(lot) && !L.closed; })
    .sort(function(a, b){ var la = (S.lots[a] || {}).livraison || "9999", lb = (S.lots[b] || {}).livraison || "9999"; return la < lb ? -1 : la > lb ? 1 : a < b ? -1 : a > b ? 1 : 0; });
}
function cfRecu(cf){ var o = {}; mvListe().forEach(function(m){ if (m.t === "E" && m.cf === cf.id) o[m.ref] = r4((o[m.ref] || 0) + m.q); }); return o; }
function cfReliquats(cf){ var r = cfRecu(cf), o = {}; (cf.lignes || []).forEach(function(l){ var x = r2(Math.max(0, l.q - (r[l.ref] || 0))); if (x > 0) o[l.ref] = (o[l.ref] || 0) + x; }); return o; }
function cfListe(){ return Object.keys(S.cf).map(function(k){ return S.cf[k]; }).sort(function(a, b){ return a.d < b.d ? 1 : a.d > b.d ? -1 : 0; }); }
/* état complet : par article, par commande */
/* réservations (29/11/2026) : opération distincte de la sortie (mouvements « V », + réserve, − libère, sans effet sur le stock physique).
   Réservé d'une commande = réservations − sorties nettes déjà faites (jamais négatif) ; rien pour une commande clôturée (suivi ou stock). */
function lotStockOuvert(lot){ var L = S.lots[lot] || {}; return lotReady(lot) && !L.closed && !L.stkClos && !lotAvantStock(lot); }
/* réservé brut d'une commande, mouvement par mouvement dans l'ordre : une sortie consomme la réservation déjà faite, un retour la
   rétablit, une libération la retire. (Avant le 23/12/2026, les sorties faites AVANT la réservation en étaient aussi déduites.) */
function reservesBrutes(lot){
  var l = mvListe().filter(function(m){ return m.lot === lot && (m.t === "V" || m.t === "S" || m.t === "R"); }), res = {}, cons = {};
  if (!l.some(function(m){ return m.t === "V"; })) return res;
  l.sort(function(a, b){ return (a.ts || Date.parse(a.d) || 0) - (b.ts || Date.parse(b.d) || 0); }).forEach(function(m){
    var r = m.ref, q = m.t === "R" ? -m.q : m.q, x = res[r] || 0, c = cons[r] || 0, k;
    if (m.t === "V"){ x = Math.max(0, r4(x + q)); if (!x) c = 0; }
    else if (q > 0){ k = Math.min(x, q); x = r4(x - k); c = r4(c + k); }
    else { k = Math.min(c, -q); x = r4(x + k); c = r4(c - k); }
    res[r] = x; cons[r] = c;
  });
  return res;
}
function reservesLot(lot){
  var o = {}; if (!lotStockOuvert(lot)) return o;
  var v = reservesBrutes(lot), refs = Object.keys(v).filter(function(r){ return v[r] > 0; }); if (!refs.length) return o;
  /* jamais plus que ce que la commande doit encore sortir : une commande réduite libère d'elle-même le surplus (23/12/2026) */
  var s = sortiesLot(lot), b = besoinsMatieres(lot);
  refs.forEach(function(ref){ var r = r4(Math.min(v[ref], ((b[ref] || {}).tot || 0) - Math.max(0, (s[ref] || {}).tot || 0))); if (r > 0) o[ref] = r; });
  return o;
}
/* réservations inscrites au-delà du besoin restant (commande réduite) : à libérer dans l'historique */
function surplusReserve(lot){
  var o = {}; if (!lotStockOuvert(lot)) return o;
  var v = reservesBrutes(lot), rl = reservesLot(lot);
  Object.keys(v).forEach(function(ref){ var x = r4(v[ref] - (rl[ref] || 0)); if (x > 0.005) o[ref] = x; }); return o;
}
function ajusterReservations(lot, jeton){
  var x = surplusReserve(lot), refs = Object.keys(x); if (!refs.length) throw new Error("Les réservations correspondent déjà au besoin.");
  refs.forEach(function(ref, i){ var id = jeton + "-" + i; if (!S.mv[id]) stkEcrire("mv", id, {id:id, d:today(), t:"V", ref:ref, q:-x[ref], lot:lot, motif:"réservation ajustée au besoin de la commande"}); });
}
function reservesTotales(){ var o = {}; lotsActifs().forEach(function(lot){ var r = reservesLot(lot); Object.keys(r).forEach(function(ref){ o[ref] = r2((o[ref] || 0) + r[ref]); }); }); return o; }
/* réserver ce qui manque encore à la commande, dans la limite du stock libre ; libérer : tout ce qui reste réservé */
function reserverLot(lot, jeton, liberer){
  if (!lotStockOuvert(lot)) throw new Error("Commande non validée ou clôturée.");
  var rl = reservesLot(lot), ops = [];
  if (liberer){ var sx = surplusReserve(lot); sortedUnique(Object.keys(rl).concat(Object.keys(sx))).forEach(function(ref){ ops.push({ref:ref, q:-r4((rl[ref] || 0) + (sx[ref] || 0))}); }); }
  else {
    var b = besoinsMatieres(lot), s = sortiesLot(lot), phys = physProprio(), qr = quarProprio(), rt = reservesTotales();
    Object.keys(b).forEach(function(ref){
      var reste = r4(Math.max(0, b[ref].tot - Math.max(0, (s[ref] || {}).tot || 0)) - (rl[ref] || 0)), libre = r4(Math.max(0, (phys[ref] || 0) - (qr[ref] || 0) - (rt[ref] || 0))), q = rU(ref, Math.min(reste, libre));
      if (q > 0) ops.push({ref:ref, q:q});
    });
    var nd = ops.filter(function(o){ return !propDefini(o.ref); }).map(function(o){ return o.ref; }); if (nd.length && nd.length === ops.length) exigerProp(nd);
    ops = ops.filter(function(o){ return propDefini(o.ref); });
  }
  if (!ops.length) throw new Error(liberer ? "Rien n'est réservé pour cette commande." : "Rien à réserver : besoins déjà couverts ou stock libre épuisé.");
  var n = 0; ops.forEach(function(o, i){ var id = (jeton || nid("K")) + "-" + i; if (S.mv[id]) return; stkEcrire("mv", id, {id:id, d:today(), t:"V", ref:o.ref, q:o.q, lot:lot, motif:liberer ? "libération" : "réservation", u:utilisateur(), ts:Date.now()}); n++; });
  if (!n) throw new Error("Déjà enregistré.");
  return n;
}
/* clôture côté stock (règle A, 29/11/2026) : libère les réservations ; si « ajuster », enregistre la consommation réelle et l'écart par matière.
   Le stock physique ne change pas (chaque sortie et chaque retour sont déjà saisis). */
function consoReelleLot(lot){
  var b = besoinsMatieres(lot), o = {};
  mvListe().forEach(function(m){ if (m.lot !== lot || (m.t !== "S" && m.t !== "R")) return; var x = o[m.ref] || (o[m.ref] = {sorti:0, ret:0}); if (m.t === "S") x.sorti = r4(x.sorti + m.q); else x.ret = r4(x.ret + m.q); });
  Object.keys(b).forEach(function(ref){ o[ref] = o[ref] || {sorti:0, ret:0}; });
  Object.keys(o).forEach(function(ref){ var x = o[ref]; x.th = (b[ref] || {}).tot || 0; x.conso = r4(x.sorti - x.ret); x.ecart = r4(x.conso - x.th); });
  return o;
}
function cloturerStockLot(lot, ajuster, jeton){
  if (!lotStockOuvert(lot)) throw new Error("La consommation de " + lot + " est déjà clôturée (ou la commande n'est pas en cours).");
  var rl = reservesLot(lot); if (Object.keys(rl).length || Object.keys(surplusReserve(lot)).length) reserverLot(lot, jeton, true);
  ensureLot(lot); S.lots[lot].stkClos = {d:today(), ts:Date.now(), u:utilisateur(), ajuste:!!ajuster};
  if (ajuster) S.lots[lot].stkClos.lignes = consoReelleLot(lot);
}
/* réouverture : motif obligatoire ; la clôture annulée reste dans l'historique avec ses valeurs */
function rouvrirStockLot(lot, motif){
  var L = S.lots[lot] || {}; if (!L.stkClos) throw new Error("La consommation de " + lot + " n'est pas clôturée.");
  if (!cleanTxt(motif)) throw new Error("Le motif de réouverture est obligatoire.");
  (L.stkClosHist = L.stkClosHist || []).push(Object.assign({}, L.stkClos, {rouvert:{d:today(), ts:Date.now(), u:utilisateur(), motif:cleanTxt(motif)}})); delete L.stkClos;
}
function refusLot(lot){ var L = S.lots[lot] || {}; return lot && lotAvantStock(lot) ? "La commande " + lot + " est d'avant le démarrage du stock (" + moisTxt(stkDebut()) + ") : elle est considérée consommée." : !lot || !lotReady(lot) ? "La commande " + (lot || "") + " n'est pas validée." : L.stkClos ? "La consommation de " + lot + " est clôturée : rouvrez-la d'abord (écran Commandes), avec un motif." : L.closed ? "La commande " + lot + " est clôturée." : ""; }
function etatStock(){
  var phys = physProprio(), quar = quarProprio(), res = reservesTotales(), parLot = {}, att = {}, besoinTot = {}, besoinRest = {}, lots = lotsActifs().filter(lotStockOuvert);
  lots.forEach(function(lot){
    var b = besoinsMatieres(lot), s = sortiesLot(lot), o = parLot[lot] = {};
    Object.keys(b).forEach(function(ref){ var r = r4(Math.max(0, b[ref].tot - Math.max(0, (s[ref] || {}).tot || 0))); besoinTot[ref] = r4((besoinTot[ref] || 0) + b[ref].tot); if (r > 0){ o[ref] = r; besoinRest[ref] = r4((besoinRest[ref] || 0) + r); } });
  });
  cfListe().forEach(function(cf){ if (cf.st !== "commandee") return; var r = cfReliquats(cf); Object.keys(r).forEach(function(ref){ if (cf.pr && cf.pr !== propDe(ref)) return; att[ref] = r4((att[ref] || 0) + r[ref]); }); });
  var refs = sortedUnique(Object.keys(S.mat).concat(Object.keys(phys), Object.keys(res), Object.keys(att), Object.keys(besoinRest)));
  var arts = refs.map(function(ref){
    var a = art(ref), p = phys[ref] || 0, iv = quar[ref] || 0, util = r4(p - iv), rs = res[ref] || 0, at = att[ref] || 0, sp = S.sp[ref] || {}, seuil = +sp.seuil || 0;
    var br = besoinRest[ref] || 0;
    return {ref:ref, des:a.des, fam:a.fam, u:a.u, pr:propDe(ref), phys:p, ind:iv, util:util, res:rs, dispo:r4(util - rs), att:at, manque:r4(Math.max(0, br - util)), prev:r4(util + at - br), besoin:besoinTot[ref] || 0, besoinRest:br,
      seuil:seuil, sousSeuil:seuil > 0 && r4(util - rs) <= seuil, rupture:p <= 0 && (br > 0 || seuil > 0), fourn:sp.fourn || "", delai:+sp.delai || 0};
  });
  /* commandes : d'abord leurs réservations, puis le stock libre servi dans l'ordre de livraison */
  var reste = {}; Object.keys(phys).forEach(function(r){ reste[r] = Math.max(0, phys[r] - (quar[r] || 0) - (res[r] || 0)); });
  var cmd = lots.map(function(lot){
    var o = parLot[lot], manq = [], rl = reservesLot(lot);
    Object.keys(o).forEach(function(ref){ var besoin = Math.max(0, o[ref] - (rl[ref] || 0)), dsp = reste[ref] || 0; if (dsp + 1e-6 < besoin) manq.push({ref:ref, q:rU(ref, besoin - dsp)}); reste[ref] = Math.max(0, dsp - besoin); });
    return {lot:lot, liv:(S.lots[lot] || {}).livraison || "", besoins:o, manque:manq, ok:!manq.length, rien:!Object.keys(o).length, inconnues:taillesInconnues(lot)};
  });
  return {arts:arts, cmd:cmd, phys:phys};
}

/* ---------- écritures ---------- */
function nouveauJeton(){ ui.stTok = nid("K"); return ui.stTok; }
/* sortie ou retour de matières pour une commande ; qs = {ref: quantité} ; jeton = protection contre le double envoi */
function enregistrerSortie(t, lot, et, date, doc, motif, qs, forcer, jeton){
  var ref0 = refusLot(lot); if (ref0) throw new Error(ref0);
  if (!et) throw new Error("Choisissez l'étape de la commande.");
  exigerProp(Object.keys(qs).filter(function(r){ return rU(r, qs[r]) > 0; }));
  var dispo = dispoPourLot(lot), sor = sortiesLot(lot), bes = besoinsMatieres(lot), ops = [], errs = [];
  Object.keys(qs).forEach(function(ref, i){
    var q = rU(ref, qs[ref]), pr = propDe(ref); if (!q) return;
    if (q < 0){ errs.push(artNom(ref) + " : quantité négative (pour corriger, utilisez « Annuler » dans Mouvements)"); return; }
    if (t === "S"){
      if (q > (dispo[ref] || 0) + 1e-6) errs.push(artNom(ref) + " (" + pr + ") : " + fq(ref, q) + " demandé, " + fq(ref, Math.max(0, dispo[ref] || 0)) + " disponible (hors quarantaine et réservations des autres commandes). Saisissez d'abord la réception ou l'inventaire");
      var reste = r4(Math.max(0, ((bes[ref] || {}).tot || 0) - Math.max(0, (sor[ref] || {}).tot || 0)));
      if (q > reste + 0.011 && !cleanTxt(motif)) errs.push(artNom(ref) + " : " + fq(ref, q) + " dépasse le besoin restant de la commande (" + fq(ref, reste) + "). Si c'est voulu, indiquez le motif");
    }
    if (t === "R"){
      var so = sor[ref] || {}, deja = Math.min(Math.max(0, so.tot || 0), Math.max(0, so[et] || 0) + Math.max(0, so["?"] || 0));
      if (q > deja + 1e-6) errs.push(artNom(ref) + " : retour (" + fq(ref, q) + ") supérieur à la quantité sortie vers " + etapeNom(et) + " et pas encore retournée (" + fq(ref, deja) + ")");
      pr = propSortie(ref, lot);   /* le retour revient au propriétaire de la sortie d'origine */
    }
    ops.push({ref:ref, q:q, pr:pr, id:(jeton || nid("K")) + "-" + i});
  });
  if (errs.length) throw new Error(errs[0] + (errs.length > 1 ? " (+" + (errs.length - 1) + " autre(s))" : "") + ".");
  if (!ops.length) throw new Error("Aucune quantité saisie.");
  var n = 0;
  ops.forEach(function(o){ if (S.mv[o.id]) return; stkEcrire("mv", o.id, {id:o.id, d:date || today(), t:t, ref:o.ref, q:o.q, pr:o.pr, lot:lot, et:et, doc:doc || "", motif:motif || ""}); n++; });
  if (!n) throw new Error("Déjà enregistré.");
  return n;
}
/* propriétaire des sorties (nettes) d'un article : pour une commande, ou hors commande (lot vide) */
function propSortie(ref, lot){ var o = {}; mvListe().forEach(function(m){ if (m.ref !== ref || (m.lot || "") !== (lot || "") || (m.t !== "S" && m.t !== "R")) return; var p = mvProp(m); o[p] = r4((o[p] || 0) + (m.t === "S" ? m.q : -m.q)); }); return (o.PERCKO || 0) > (o["TEK-TREND"] || 0) ? "PERCKO" : (o["TEK-TREND"] || 0) > 0 ? "TEK-TREND" : propDe(ref); }
/* sorties hors commande pas encore retournées, par propriétaire */
function sortiesLibres(ref, pr){ return Math.max(0, mvListe().reduce(function(s, m){ return m.ref !== ref || m.lot || mvProp(m) !== pr ? s : r4(s + (m.t === "S" ? m.q : m.t === "R" ? -m.q : 0)); }, 0)); }
/* même entrée déjà enregistrée (et pas annulée) : même bon, ou même jour sans numéro de bon */
function entreeDejaSaisie(ref, q, d, doc){ return mvListe().some(function(m){ return m.t === "E" && !m.corr && m.st !== "init" && m.ref === ref && Math.abs(m.q - q) < 1e-6 && !mvAnnule(m.id) && (cleanTxt(doc) ? cleanTxt(m.doc).toUpperCase() === cleanTxt(doc).toUpperCase() : !m.doc && m.d === d); }); }
function enregistrerReception(cfId, date, doc, qs, jeton){
  var cf = cfId ? S.cf[cfId] : null, rel = cf ? cfReliquats(cf) : null, ops = [], errs = [];
  Object.keys(qs).forEach(function(ref, i){
    var q = rU(ref, qs[ref]); if (!q) return;
    if (q < 0){ errs.push(artNom(ref) + " : quantité négative"); return; }
    if (sansProp([ref])) errs.push(sansProp([ref]).replace(/\.$/, ""));
    if (cf && cf.pr && cf.pr !== propDe(ref)) errs.push(artNom(ref) + " appartient à " + propDe(ref) + ", la commande fournisseur est pour " + cf.pr);
    if (!S.mv[(jeton || "") + "-" + i] && entreeDejaSaisie(ref, q, date || today(), doc)) errs.push(artNom(ref) + " : cette réception est déjà enregistrée. S'il s'agit d'une autre livraison, indiquez son numéro de bon");
    if (cf && q > (rel[ref] || 0) + 1e-9) errs.push(artNom(ref) + " : reçu (" + fq(ref, q) + ") supérieur au reliquat de la commande (" + fq(ref, rel[ref] || 0) + ")");
    ops.push({ref:ref, q:q, id:(jeton || nid("K")) + "-" + i});
  });
  if (errs.length) throw new Error(errs[0]);
  if (!ops.length) throw new Error("Aucune quantité reçue saisie.");
  var n = 0;
  ops.forEach(function(o){ if (S.mv[o.id]) return; stkEcrire("mv", o.id, {id:o.id, d:date || today(), t:"E", ref:o.ref, q:o.q, cf:cfId || "", fourn:cf ? cf.fourn : "", doc:doc || "", motif:"", u:utilisateur(), ts:Date.now()}); n++; });
  if (!n) throw new Error("Déjà enregistré.");
  if (cf && !Object.keys(cfReliquats(cf)).length){ var c2 = JSON.parse(JSON.stringify(cf)); c2.st = "soldee"; c2.solde = today(); stkEcrire("cf", cf.id, c2); }
  return n;
}
/* perte / rebut au magasin, ajustement, inventaire (quantité comptée) */
function enregistrerAjustement(type, ref, q, date, motif){
  if (!S.mat[ref]) throw new Error("Choisissez l'article.");
  if (!cleanTxt(motif)) throw new Error("Le motif est obligatoire.");
  exigerProp([ref]);
  var pr = propDe(ref), p = physProprio()[ref] || 0, iv = quarProprio()[ref] || 0, lib = dispoPourLot("")[ref] || 0, id = nid("K"), t, qq, st = "";
  if (type === "P"){ if (!(q > 0)) throw new Error("Quantité perdue manquante."); t = "P"; qq = rU(ref, q); if (qq > lib + 1e-6) throw new Error("Quantité supérieure au disponible de " + pr + " (" + fq(ref, Math.max(0, lib)) + ")."); }
  else if (type === "I"){ if (!(q >= 0)) throw new Error("Quantité comptée manquante."); if (q < iv) throw new Error("Le compté est inférieur à la quarantaine (" + fq(ref, iv) + ") : libérez-la d'abord."); t = "A"; st = "inventaire"; qq = rU(ref, q - p); if (!qq) throw new Error("Aucun écart : le stock " + pr + " est déjà de " + fq(ref, p) + "."); motif = "Inventaire (compté " + fq(ref, q) + ", théorique " + fq(ref, p) + ") — " + motif; }
  else { if (!q) throw new Error("Quantité manquante (+ ou −)."); t = "A"; st = "correction"; qq = rU(ref, q); if (qq < 0 && -qq > p - iv + 1e-6) throw new Error("L'ajustement rendrait le stock " + pr + " négatif (" + fq(ref, p - iv) + " utilisable)."); }
  stkEcrire("mv", id, {id:id, d:date || today(), t:t, st:st, ref:ref, q:qq, pr:pr, doc:"", motif:motif});
}
/* écriture corrective : le mouvement d'origine reste, une écriture inverse l'annule */
function mvAnnule(id){ return mvListe().some(function(m){ return m.corr === id; }); }
/* contrôles (23/12/2026) : une annulation ne crée jamais de stock et ne le rend jamais négatif */
function refusAnnulation(m){
  if (!m) return "Mouvement introuvable.";
  if (m.corr) return "Une écriture corrective ne s'annule pas.";
  if (mvAnnule(m.id)) return "Mouvement déjà annulé.";
  if (m.st !== "raz" && (m.ts || 0) <= razDerniere()) return "Ce mouvement est d'avant la remise à zéro du stock : l'annuler fausserait le stock de départ.";
  if (m.t === "V") return "Une réservation ne s'annule pas ici : utilisez « Réserver » ou « Libérer » dans l'écran Commandes.";
  var pr = mvProp(m), ref = m.ref, L = m.lot ? S.lots[m.lot] || {} : {};
  if (m.lot && (m.t === "S" || m.t === "R") && (L.stkClos || L.closed || lotAvantStock(m.lot))) return refusLot(m.lot);
  var phys = (physParProp()[ref] || {})[pr] || 0, iv = Math.max(0, (indispoParProp()[ref] || {})[pr] || 0), res = pr === propDe(ref) ? reservesTotales()[ref] || 0 : 0;
  if (m.t === "S"){
    /* une sortie déjà retournée (en tout ou partie) : le retour s'annule d'abord */
    var net = mvListe().reduce(function(s, x){ return x.ref !== ref || (x.lot || "") !== (m.lot || "") || (x.et || "") !== (m.et || "") || mvProp(x) !== pr ? s : r4(s + (x.t === "S" ? x.q : x.t === "R" ? -x.q : 0)); }, 0);
    if (m.q > net + 1e-6) return "Une partie de cette sortie est déjà revenue au magasin : annulez d'abord le retour, puis la sortie.";
  }
  if (m.t === "E" || m.t === "R" || (m.t === "A" && m.q > 0)){
    if (m.q > phys - iv + 1e-6) return "Impossible : " + fq(ref, m.q) + " à retirer, mais il ne reste que " + fq(ref, Math.max(0, phys - iv)) + " utilisable chez " + pr + ". Annulez d'abord les sorties faites depuis.";
    if (m.q > phys - iv - res + 1e-6) return "Impossible : cette quantité est réservée à une commande. Libérez d'abord la réservation.";
  }
  if (m.t === "Q" && m.q > 0 && m.q > iv + 1e-6) return "Cette quarantaine a déjà été libérée.";
  if (m.t === "Q" && m.q < 0 && -m.q > phys - iv - res + 1e-6) return "La quantité libérée a déjà été utilisée ou réservée.";
  return "";
}
function annulerMouvement(id, motif){
  var m = S.mv[id], ref = refusAnnulation(m); if (ref) throw new Error(ref);
  if (!cleanTxt(motif)) throw new Error("Le motif de l'annulation est obligatoire.");
  if (m.t === "E" && m.cf){ var r = cfRecu({id:m.cf})[m.ref] || 0; if (r < m.q) throw new Error("Incohérence de réception."); }
  var nid2 = id + "-X", c = JSON.parse(JSON.stringify(m)); c.id = nid2; c.q = -m.q; c.corr = id; if (m.pr || propDefini(m.ref)) c.pr = mvProp(m); c.d = today(); delete c.h; c.motif = "Annulation : " + cleanTxt(motif); c.u = utilisateur(); c.ts = Date.now();
  stkEcrire("mv", nid2, c);
  if (m.t === "E" && m.cf && S.cf[m.cf] && S.cf[m.cf].st === "soldee" && S.cf[m.cf].solde){ var c2 = JSON.parse(JSON.stringify(S.cf[m.cf])); if (Object.keys(cfReliquats(c2)).length){ c2.st = "commandee"; delete c2.solde; stkEcrire("cf", c2.id, c2); } }
}
/* =====================================================================
   IMPORT « Fiche de stock PERCKO » (Excel multi-feuilles reçu du magasin) :
   met à jour le stock compté (inventaire) à partir des libellés déjà
   présents dans la nomenclature des articles (S.mat). Correspondance
   EXACTE sur le nom normalisé (pas d'approximation) : un libellé du
   fichier qui ne correspond à aucun article connu est simplement signalé,
   jamais deviné ni créé tout seul.
   Feuilles reprises (matière appartenant au client PERCKO, par opposition
   au Packaging produit qui reste propriété TEK-TREND) : Bistrech,
   Monostrech, Attaches, Accesoires Gilet, Velcro, Brassière, Exosquelette
   (sauf sa ligne « Packaging »). La feuille Packagings n'est pas reprise. */
var FICHE_STOCK_FEUILLES = {
  "Bistrech":1, "Monostrech":1, "Attaches":1, "Accesoires Gilet":1, "Velcro":1, "Brassière":1, "Exosquelette":1
};
/* Stock client PERCKO organisé par famille produit (et non par type de matière) :
   sous-vêtements (PHARMA-HOMME, PHARMA-FEMME, SPORT, GILET NOIR, LYNE PRO, LYNE FLEX), brassières, exosquelettes.
   Un article peut servir à plusieurs familles (ex. un accessoire utilisé pour les sous-vêtements ET l'exosquelette) :
   S.sp[ref].pfam est donc un TABLEAU de familles choisies à la main (voir Stock › Affectation), jamais déduit automatiquement. */
var PERCKO_FAMILLES = ["Sous-vêtements", "Brassière", "Exosquelette"];
/* ancien libellé (avant renommage en « Sous-vêtements ») conservé en lecture pour les données déjà enregistrées */
var PFAM_ALIAS = {"Tee-shirts":"Sous-vêtements"};
/* Propriétaire du stock : articles achetés/détenus par le client PERCKO, ou appartenant à TEK-TREND. */
var PROPRIETAIRES = ["PERCKO", "TEK-TREND"];
var FICHE_STOCK_PFAM = {
  "Bistrech":"Sous-vêtements", "Monostrech":"Sous-vêtements", "Attaches":"Sous-vêtements", "Accesoires Gilet":"Sous-vêtements", "Velcro":"Sous-vêtements",
  "Brassière":"Brassière", "Exosquelette":"Exosquelette"
};
/* familles de l'article (toujours un tableau, quel que soit l'ancien format enregistré) */
function pfamArr(ref){
  var p = (S.sp[ref] || {}).pfam; if (!p) return [];
  var arr = Array.isArray(p) ? p : [p];
  var out = [];
  arr.forEach(function(x){ x = PFAM_ALIAS[x] || x; if (PERCKO_FAMILLES.indexOf(x) >= 0 && out.indexOf(x) < 0) out.push(x); });
  return out;
}
/* Sous-famille d'un article (état client PERCKO et listes du stock) : choisie sur l'article (S.sp[ref].sfam),
   sinon déduite de la référence. Les fils à coudre restent à TEK-TREND : jamais dans l'état envoyé à PERCKO. */
var SFAM_ORDRE = ["Tissu bistrech", "Tissu monostrech", "Tissus techniques", "Attaches", "Velcro", "Boucles", "Élastiques et sangles", "Accessoires", "Packaging", "Colle", "Fils à coudre"];
function sfamDefaut(ref){
  var r = String(ref || "").toUpperCase(), m = S.mat[ref] || [];
  if (/^TIS-MONOSTRECH/.test(r)) return "Tissu monostrech";
  if (/^TIS-(CARESSE|RENEW|REVOLUTIONAL|VITA)/.test(r)) return "Tissu bistrech";
  if (/^FIL-/.test(r)) return "Fils à coudre";
  if (/^PAC-/.test(r) || m[1] === "Packaging") return "Packaging";
  if (/^ADH-/.test(r) || m[1] === "Colle") return "Colle";
  if (/^ACC-ATTACHE/.test(r)) return "Attaches";
  if (/^ACC-VELCRO/.test(r)) return "Velcro";
  if (/^ACC-BOUCLE/.test(r)) return "Boucles";
  if (/^ACC-(ELASTIQUE|AGRIPPANT|SANGLE)/.test(r)) return "Élastiques et sangles";
  if (/^TIS-/.test(r) || m[1] === "Tissu") return "Tissus techniques";
  return "Accessoires";
}
function sfamDe(ref){ var x = (S.sp[ref] || {}).sfam; return x ? String(x) : sfamDefaut(ref); }
function sfamRang(x){ var i = SFAM_ORDRE.indexOf(x); return i < 0 ? 50 : i; }
function triSfam(a, b){ var sa = sfamDe(a.ref), sb = sfamDe(b.ref); return (sfamRang(sa) - sfamRang(sb)) || (sa < sb ? -1 : sa > sb ? 1 : 0) || (artNom(a.ref) < artNom(b.ref) ? -1 : 1); }
function estFil(ref){ return String(ref || "").toUpperCase().indexOf("FIL-") === 0 || sfamDe(ref) === "Fils à coudre"; }
/* un article TEK-TREND peut être marqué « visible client » (packs, élastique, boutons pression…) pour figurer
   dans l'état envoyé à PERCKO, en plus des articles achetés par PERCKO (toujours inclus). Réglage qui reste
   par défaut d'un envoi à l'autre, modifiable à tout moment dans Stock › Affectation ou sur chaque article. */
function clientInclus(ref){ var sp = S.sp[ref] || {}; if (estFil(ref)) return false; return sp.prop === "PERCKO" || !!sp.clientVisible; }
/* couleurs et libellés des familles produit, pour l'affichage et l'état client (distinctes des familles « matière ») */
var PFAM_COUL = {"Sous-vêtements":["0B2C4D", "DCEAF5"], "Brassière":["006070", "DCF5F2"], "Exosquelette":["8B5E00", "FCEBD6"], "?":["555555", "EEEEEE"]};
var PFAM_PLUR = {"Sous-vêtements":"Sous-vêtements", "Brassière":"Brassières", "Exosquelette":"Exosquelettes", "?":"Non classés"};
function normNom(s){
  return cleanTxt(s).toUpperCase()
    .replace(/[ÀÂÄ]/g,"A").replace(/[ÉÈÊË]/g,"E").replace(/[ÎÏ]/g,"I").replace(/[ÔÖ]/g,"O").replace(/[ÙÛÜ]/g,"U").replace(/Ç/g,"C")
    .replace(/[^A-Z0-9]+/g," ").trim();
}
/* entête → index de colonne, sur les 10 premières lignes de la feuille */
function ficheStockEntete(rows, motCle){
  for (var hi = 0; hi < rows.length && hi < 10; hi++){
    var col = {}; rows[hi].forEach(function(v, c){ col[upperHead(v)] = c; });
    var pk = Object.keys(col).filter(function(k){ return k.indexOf(motCle) === 0; })[0];
    var qk = Object.keys(col).filter(function(k){ return k.indexOf("QUANTIT") === 0; })[0];
    if (pk !== undefined && qk !== undefined) return {hi:hi, pCol:col[pk], qCol:col[qk]};
  }
  return null;
}
function ficheStockLignes(feuille){
  var nom = cleanTxt(feuille.name), rows = feuille.rows, out = [];
  if (!FICHE_STOCK_FEUILLES[nom]) return out;
  var exosq = nom === "Exosquelette";
  var ent = ficheStockEntete(rows, exosq ? "PRODUIT" : nom === "Brassière" ? "DESCRIPTIF" : "PRODUIT");
  if (!ent) return out;
  for (var i = ent.hi + 1; i < rows.length; i++){
    var r = rows[i], p = cleanTxt(r[ent.pCol]); if (!p) continue;
    if (exosq && normNom(p) === "PACKAGING") continue;
    var qv = r[ent.qCol], q = (qv === "" || qv === null || qv === undefined) ? null : parseFloat(String(qv).replace(",", "."));
    if (q !== null && isNaN(q)) q = null;
    out.push({feuille:nom, nom:p, q:q});
  }
  return out;
}
function ficheStockIndex(){
  var idx = {};
  Object.keys(S.mat).forEach(function(ref){
    var m = S.mat[ref]; [m[0], m[3]].forEach(function(n){ if (n) idx[normNom(n)] = ref; });
  });
  return idx;
}
function ficheStockApparier(sheets){
  var idx = ficheStockIndex(), trouves = [], nonTrouves = [];
  sheets.forEach(function(f){
    ficheStockLignes(f).forEach(function(l){
      var ref = idx[normNom(l.nom)];
      if (ref) trouves.push({feuille:l.feuille, nom:l.nom, q:l.q, ref:ref});
      else nonTrouves.push({feuille:l.feuille, nom:l.nom, q:l.q});
    });
  });
  return {trouves:trouves, nonTrouves:nonTrouves};
}
function ficheStockImporter(sheets, nomFichierSrc){
  if (lectureSeule()) throw new Error("Lecture seule : votre profil permet de consulter, pas de modifier.");
  var ap = ficheStockApparier(sheets), motif = "Import fiche de stock PERCKO" + (nomFichierSrc ? " (" + nomFichierSrc + ")" : ""), importes = 0, inchanges = 0, erreurs = [];
  ap.trouves.forEach(function(l){
    var pfam = FICHE_STOCK_PFAM[l.feuille], sp0 = S.sp[l.ref] || {}, fams = pfamArr(l.ref), ajoutFam = pfam && fams.indexOf(pfam) < 0;
    if (ajoutFam || sp0.prop !== "PERCKO"){
      var sp = Object.assign({}, sp0, {prop:"PERCKO"});
      if (ajoutFam) sp.pfam = fams.concat([pfam]);
      stkEcrire("sp", l.ref, sp);
    }
    if (l.q === null){ inchanges++; return; }
    try { enregistrerAjustement("I", l.ref, l.q, today(), motif); importes++; }
    catch (e){ if (/Aucun écart/.test(e.message)) inchanges++; else erreurs.push(artNom(l.ref) + " : " + e.message); }
  });
  persist();
  return {importes:importes, inchanges:inchanges, erreurs:erreurs, nonTrouves:ap.nonTrouves};
}

/* ---------- Stock complet : export de tous les articles, puis rechargement CONTRÔLÉ (refait le 23/12/2026) ----------
   Le fichier rechargé est d'abord analysé : chaque ligne est reconnue, nouvelle, ambiguë, en double, non reconnue ou en
   erreur, avec les anciennes et les nouvelles valeurs. Rien n'est écrit avant la validation. Une cellule vide ne change rien.
   Aucune quantité n'est cochée d'office ; une quantité vide, en texte ou invalide n'est jamais lue comme 0.
   Chaque import garde les valeurs d'avant (stk_cfg « xls-… ») et peut être restauré. */
var STOCK_COMPLET_COLS = ["Référence", "Désignation", "Famille matière", "Unité", "Propriétaire", "Famille(s) produit", "Visible client", "Fournisseur", "Seuil", "Stock physique compté", "Compté en", "Conditionnement", "Stock théorique (information)", "Exporté le"];
function horodatage(){ var d = new Date(), p = function(x){ return String(x).padStart(2, "0"); }; return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + " " + p(d.getHours()) + ":" + p(d.getMinutes()) + ":" + p(d.getSeconds()); }
/* rangé comme les classeurs d'inventaire (propriétaire, famille), avec une ligne de titre « ■ … » par famille. Quantité proposée : 0 quand
   le stock de GTM est à zéro (l'utilisateur ne remplit que ce qui existe), vide sinon. Les fils au contenu connu se comptent en cônes. */
function stockCompletSections(){ var o = []; PROPRIETAIRES.forEach(function(p){ TB_FAM[p].forEach(function(f){ o.push({pr:p, k:f[0], t:"■ STOCK " + p + " · " + tbLib(f[0]).toUpperCase()}); }); }); return o; }
function propPropose(ref){ var sp = S.sp[ref] || {}, a = propAttendu(ref); return !propDefini(ref) ? a : a && a !== sp.prop && !sp.pv ? a : sp.prop; }
function stockCompletGrid(){
  var phys = physProprio(), h = horodatage(), rows = [STOCK_COMPLET_COLS.slice()], titres = {}, sec = stockCompletSections();
  tbRanger(Object.keys(S.mat).filter(stkActif).map(function(r){ return {ref:r, pr:propPropose(r) || "", des:artNom(r)}; }), null, true).forEach(function(g){
    titres[rows.length] = 1; rows.push([g.pr ? sec.filter(function(x){ return x.pr === g.pr && x.k === g.k; })[0].t : "■ PROPRIÉTAIRE À REMPLIR (PERCKO ou TEK-TREND)"]);
    g.items.forEach(function(l){
      var ref = l.ref, m = S.mat[ref], sp = S.sp[ref] || {}, cond = +sp.cond || (/^m$/i.test(m[2]) && (m[1] === "Fil" || /^(FIL|FC|FP)-/.test(ref)) ? invCondDes(m[0]) : 0), cone = cond > 1 && m[2] === "m" && /^(FIL|FC|FP)-/.test(ref);
      rows.push([ref, m[0], m[1], m[2], l.pr, pfamArr(ref).join(", "), sp.clientVisible ? "OUI" : "NON", sp.fourn || "", sp.seuil || "", phys[ref] ? "" : 0, cone ? "cône" : m[2], cond || "", phys[ref] || 0, h]);
    });
  });
  titres[rows.length] = 1; rows.push(["■ NOUVEAUX ARTICLES (désignation, famille, unité et propriétaire obligatoires ; la référence peut rester vide)"]);
  var g = grilleSimple(rows, [22, 34, 14, 7, 12, 26, 10, 16, 8, 16, 11, 16, 16, 19]); g.landscape = true;
  g.rows.forEach(function(r, i){
    if (titres[i]) for (var k = 0; k < STOCK_COMPLET_COLS.length; k++) r.cells[k] = {v:k ? "" : rows[i][0], st:{sz:10, b:1, bg:"BDD7EE", fg:"0B2C4D"}};
    else if (i) [9, 10].forEach(function(k){ r.cells[k] = {v:rows[i][k], st:{sz:11, b:1, bg:"FFF2CC", bd:"t"}}; });
  });
  return g;
}
function exportStockComplet(){ saveFile("Stock_complet_" + today().replace(/-/g, "") + ".xlsx", xlsxBuild([{name:"Stock complet", grid:stockCompletGrid(), first:true}])); }
function stockCompletEntete(rows){
  for (var ri = 0; ri < Math.min(5, rows.length); ri++){
    var row = rows[ri] || [], idx = {};
    for (var ci = 0; ci < row.length; ci++){
      STOCK_COMPLET_COLS.forEach(function(c){ if (upperHead(row[ci]) === upperHead(c)) idx[c] = ci; });
    }
    if (idx["Référence"] !== undefined) return {hi:ri, idx:idx};
  }
  return null;
}
function stockCompletFamille(t){ return t ? FAMILLES.concat(stkCats(), INV_CATS_NOUV).filter(function(x){ return invNorm(x) === invNorm(t); })[0] || "" : ""; }
var XLS_ST = {ok:["Reconnu", "ok"], identique:["Reconnu, sans changement", "gris"], nouveau:["Nouveau", "info"], ambigu:["Ambigu", "warn"], doublon:["Doublon", "bad"], inconnu:["Non reconnu", "bad"], erreur:["Erreur", "bad"]};
function stockCompletAnalyser(sheets, nomFichierSrc){ exigerChargementOuvert();
  var feuille = sheets[0]; if (!feuille || !feuille.rows.length) throw new Error("Fichier vide.");
  var ent = stockCompletEntete(feuille.rows); if (!ent) throw new Error("Colonne « Référence » introuvable dans le fichier.");
  var idx = ent.idx, phys = physProprio(), lignes = [], vus = {}, dates = {}, avert = [], secT = null, sections = stockCompletSections();
  var iCond = idx["Conditionnement"];   /* à défaut, colonne sans titre placée juste après les colonnes connues (« 5000 m / cone ») */
  if (iCond === undefined){
    var maxI = -1; Object.keys(idx).forEach(function(k){ if (idx[k] > maxI) maxI = idx[k]; });
    var cand = maxI + 1; if (!cleanTxt((feuille.rows[ent.hi] || [])[cand]) && feuille.rows.slice(ent.hi + 1).some(function(r){ return /\d/.test(String(r[cand] == null ? "" : r[cand])); })) iCond = cand;
  }
  var parDes = {}; Object.keys(S.mat).forEach(function(r){ var k = cleanTxt(S.mat[r][0]).toUpperCase(); (parDes[k] = parDes[k] || []).push(r); });
  feuille.rows.slice(ent.hi + 1).forEach(function(row, j){
    var c = function(k){ return idx[k] === undefined ? "" : cleanTxt(row[idx[k]]); }, brut = function(k){ return idx[k] === undefined ? "" : row[idx[k]]; };
    var ref = c("Référence"), auto = false, sec0 = null;
    if (/^■/.test(ref)){ secT = sections.filter(function(x){ return x.t === ref; })[0] || null; return; }   /* titre de famille */
    if (!ref && c("Désignation")){ ref = invCode(c("Désignation")); auto = true; }   /* nouvel article sans référence : elle est fabriquée */
    if (!ref){ if (row.some(function(x){ return cleanTxt(x); })) lignes.push({n:ent.hi + 2 + j, ref:"", des:c("Désignation"), st:"inconnu", msgs:["référence vide"], ch:[], okF:false, okQ:false}); return; }
    var L = {n:ent.hi + 2 + j, ref:ref, des:c("Désignation"), msgs:[], ch:[], sp:null, q:null, okF:false, okQ:false, st:"ok"}; lignes.push(L);
    if (vus[ref.toUpperCase()]){ L.st = "doublon"; L.msgs.push("même référence que la ligne " + vus[ref.toUpperCase()].n); vus[ref.toUpperCase()].dbl = 1; return; }
    vus[ref.toUpperCase()] = L;
    var neuf = !S.mat[ref];
    if (neuf){
      var famT = c("Famille matière"), fam = stockCompletFamille(famT || (secT ? (TB_CAT[secT.k] || ["Accessoire"])[0] : "")), un = c("Unité") && invUnite(c("Unité")), memes = parDes[L.des.toUpperCase()] || [];
      var pch = Object.keys(S.mat).filter(function(r){ return r.toUpperCase() === ref.toUpperCase(); });
      sec0 = secT; if (auto) L.msgs.push("référence créée : " + ref);
      if (pch.length || (L.des && memes.length)){ L.st = "ambigu"; L.msgs.push("correspondance incertaine avec " + pch.concat(memes).join(", ") + " : corrigez la référence dans le fichier"); return; }
      if (!/^[A-Za-z0-9_.\-]+$/.test(ref) || !L.des || !fam || !un){  L.st = "inconnu"; L.msgs.push(!L.des || !un ? "référence inconnue (désignation, famille et unité nécessaires pour créer l'article)" : !fam ? "famille matière « " + famT + " » non reconnue" : "référence invalide"); return; }
      if (fam === "Fil" && un === "cône"){ un = "m"; L.uC = "cône"; }   /* fils : stock en mètres, comptés en cônes */
      L.st = "nouveau"; L.mat = [L.des.toLocaleUpperCase("fr-FR"), fam, un];
    }
    var sp0 = S.sp[ref] || {}, sp = Object.assign({}, sp0), v, chM = [];
    if (auto && !neuf){ L.st = "ambigu"; L.msgs.push("référence vide mais l'article existe déjà : " + ref); return; }
    if (!neuf){   /* désignation, famille et unité d'un article existant */
      var m0 = S.mat[ref], mN = m0.slice(), dN = invMaj(L.des), fN = c("Famille matière"), uN = c("Unité") ? invUnite(c("Unité")) : "";
      if (dN && dN !== invMaj(m0[0])){ if (m0[1] === "Tissu" && !m0[3]) mN[3] = m0[0]; mN[0] = dN; }
      if (fN && upperHead(fN) !== upperHead(m0[1])){ var fk = stockCompletFamille(fN); if (!fk) L.msgs.push("famille matière « " + fN + " » non reconnue : ignorée"); else if (fk === "Tissu" || m0[1] === "Tissu") L.msgs.push("famille « Tissu » non modifiable par fichier : ignorée"); else mN[1] = fk; }
      if (uN && uN !== invUnite(m0[2])){ var rf = refusUnite(ref, uN); if (rf) L.msgs.push(rf + " Unité gardée : " + m0[2] + "."); else mN[2] = uN; }
      chM = histDiff({0:"Désignation", 1:"Catégorie", 2:"Unité"}, m0, mN); if (chM.length) L.matN = mN;
    }
    v = c("Propriétaire") || (neuf && sec0 ? sec0.pr : ""); if (v){ var mP = PROPRIETAIRES.filter(function(x){ return invNorm(x) === invNorm(v); })[0]; if (!mP){ L.st = "erreur"; L.msgs.push("propriétaire « " + v + " » non reconnu"); } else if (mP !== (sp0.prop || "")){ sp.prop = mP; if (!neuf) try { Object.assign(sp, changementProp(ref, mP, "contrôle")); if (sp0.prop) L.prop = true; } catch (e) { L.st = "erreur"; L.msgs.push(e.message); } } }
    else if (neuf){ L.st = "erreur"; L.msgs.push("propriétaire obligatoire pour un nouvel article"); }
    if (neuf && sec0 && sp.prop === sec0.pr && !/autre/.test(sec0.k)) sp.fi = sec0.k;
    v = c("Famille(s) produit"); if (v){
      var fams = [], bad = [];
      v.split(/[,;\/]+/).map(cleanTxt).filter(Boolean).forEach(function(t){ var mF = PERCKO_FAMILLES.filter(function(x){ return x.toUpperCase() === t.toUpperCase(); })[0] || (PFAM_ALIAS[t] && PERCKO_FAMILLES.indexOf(PFAM_ALIAS[t]) >= 0 ? PFAM_ALIAS[t] : null); if (mF){ if (fams.indexOf(mF) < 0) fams.push(mF); } else bad.push(t); });
      if (bad.length) L.msgs.push("famille(s) produit non reconnue(s) « " + bad.join(", ") + " » : ignorée(s)"); else if (JSON.stringify(fams) !== JSON.stringify(pfamArr(ref))) sp.pfam = fams;
    }
    v = c("Visible client").toUpperCase(); if (v){ if (["OUI", "VRAI", "YES", "1", "X", "TRUE"].indexOf(v) >= 0) sp.clientVisible = true; else if (["NON", "FAUX", "NO", "0", "FALSE"].indexOf(v) >= 0) delete sp.clientVisible; else L.msgs.push("« Visible client » : " + v + " ignoré"); }
    v = c("Fournisseur"); if (v) sp.fourn = v;
    var sq = qteStricte(brut("Seuil")); if (sq !== null){ if (isNaN(sq) || sq < 0) L.msgs.push("seuil « " + c("Seuil") + " » illisible : ignoré"); else if (sq !== (+sp0.seuil || 0)) sp.seuil = sq; }
    if (iCond !== undefined){ var cm = /(\d+(?:[.,]\d+)?)/.exec(String(row[iCond] == null ? "" : row[iCond]).replace(/\s(?=\d{3}\b)/g, "")); if (cm && numStk(cm[1]) !== (+sp0.cond || 0)) sp.cond = numStk(cm[1]); }
    L.ch = chM.concat(histDiff(HIST_SP, sp0, sp)); if (neuf) L.ch.unshift({c:"Création", a:"", n:L.mat.join(" · ")});
    if (L.ch.length) L.sp = sp;
    /* quantité comptée */
    L.av = phys[ref] || 0; var q = qteStricte(brut("Stock physique compté"));
    if (q !== null && (isNaN(q) || q < 0)) L.msgs.push("quantité « " + c("Stock physique compté") + " » invalide : ignorée (elle ne devient pas 0)");
    else if (q !== null){
      var uC = c("Compté en") ? invUnite(c("Compté en")) : L.uC || "", uG = invUnite((L.matN || L.mat || S.mat[ref])[2]), fc = 1;
      if (uC && uC !== uG){ fc = /^(cône|rouleau|bobine|carton|boîte|paire)$/.test(uC) ? +sp.cond || (uC === "cône" ? invCondDes(L.des || artNom(ref)) : 0) : 0; if (!fc && q) L.msgs.push("compté en « " + uC + " » : remplissez « Conditionnement » (combien de " + uG + " par " + uC + ") ; quantité ignorée"); else if (fc && q) L.msgs.push(fmt(q, 2) + " " + uC + " × " + fmt(fc, 0) + " = " + fmt(q * fc, 0) + " " + uG); }
      if (!neuf && !propDefini(ref) && !sp.prop){ L.msgs.push("propriétaire à remplir : quantité ignorée"); if (q) L.st = "erreur"; }
      else if (fc || !q) L.q = neuf || L.matN ? r4(q * (fc || 1)) : rU(ref, q * (fc || 1));
      else L.st = "erreur";
    }
    var th = qteStricte(brut("Stock théorique (information)")), ex = brut("Exporté le"); if (typeof ex === "string" && /^\d{4}-\d\d-\d\d/.test(ex)) dates[ex] = 1;
    if (neuf && L.q === 0) L.q0 = true;
    if (L.q !== null && !neuf){
      if (th === null || isNaN(th)){ L.perime = true; L.msgs.push("fichier sans stock théorique d'export : quantité peut-être ancienne"); }
      else if (Math.abs(th - L.av) > 0.005){ L.perime = true; L.msgs.push("le stock a changé depuis l'export (" + fq(ref, th) + " → " + fq(ref, L.av) + ") : recomptez avant de valider"); }
      if (Math.abs(L.q - L.av) < 1e-6) L.q0 = true;
    }
    if (L.st === "ok" && !L.ch.length && (L.q === null || L.q0)) L.st = "identique";
    L.okF = L.st === "ok" && L.ch.length > 0;   /* fiche reconnue : cochée ; nouvel article et quantité : à cocher soi-même */
  });
  lignes.forEach(function(L){ if (L.dbl){ L.st = "doublon"; L.okF = L.okQ = false; L.sp = null; L.q = null; L.msgs.push("référence présente plusieurs fois : aucune ligne n'est reprise"); } });
  var ds = Object.keys(dates).sort();
  if (!ds.length) avert.push("Ce fichier n'indique pas sa date d'export : c'est peut-être un ancien fichier. Exportez un fichier neuf en cas de doute.");
  else if (ds[0].slice(0, 10) < today()) avert.push("Fichier exporté le " + dmy(ds[0].slice(0, 10)) + " : les quantités peuvent être dépassées.");
  if (stkDocs2("xls").some(function(d){ return d.fichier === nomFichierSrc && !d.restaure; })) avert.push("Un fichier du même nom a déjà été importé.");
  return {nom:nomFichierSrc || "", lignes:lignes, avert:avert, exporte:ds[0] || ""};
}
function stkDocs2(type){ return Object.keys(S.scfg || {}).filter(function(k){ return S.scfg[k] && S.scfg[k].type === type; }).map(function(k){ return Object.assign({id:k}, S.scfg[k]); }).sort(function(a, b){ return (b.ts || 0) - (a.ts || 0); }); }
function stockCompletAppliquer(A, motif, jeton){
  if (lectureSeule()) throw new Error("Lecture seule : votre profil permet de consulter, pas de modifier.");
  if (S.scfg["xls-" + jeton]) throw new Error("Cet import est déjà enregistré.");
  var L = A.lignes.filter(function(l){ return (l.st === "ok" || l.st === "nouveau") && ((l.okF && l.sp) || (l.okQ && l.q !== null && !l.q0)); });
  /* articles comptés (même à 0 ou sans écart) : ils ne sont plus « à compter » */
  var comptes = A.lignes.filter(function(l){ return (l.st === "ok" || l.st === "identique" || l.st === "nouveau" && l.okF) && l.q !== null && (l.okQ || l.q0) && !(l.perime && !l.okQ); }).map(function(l){ return l.ref; });
  if (!L.length && !comptes.length) throw new Error("Aucune ligne cochée.");
  if (L.some(function(l){ return l.prop && l.okF; }) && !cleanTxt(motif)) throw new Error("Changement de propriétaire : indiquez le motif.");
  var phys = physProprio(), iv = quarProprio();
  L.forEach(function(l){   /* tous les contrôles avant la première écriture */
    if (l.st === "nouveau" && l.okQ && !l.okF) throw new Error("Ligne " + l.n + " : cochez d'abord la création de l'article " + l.ref + ".");
    if (l.st === "nouveau" && S.mat[l.ref]) throw new Error("L'article " + l.ref + " existe déjà : rechargez le fichier.");
    if (l.st !== "nouveau" && l.okQ && Math.abs((phys[l.ref] || 0) - l.av) > 1e-6) throw new Error(artNom(l.ref) + " : le stock vient de changer. Rechargez le fichier.");
    if (l.okQ && l.q < (iv[l.ref] || 0)) throw new Error(artNom(l.ref) + " : quantité inférieure à la quarantaine.");
    if (l.okF && l.prop) changementProp(l.ref, l.sp.prop, motif);
  });
  var T = {type:"xls", ts:Date.now(), d:today(), u:utilisateur(), fichier:A.nom, motif:cleanTxt(motif), fiches:[], mvs:[], crees:[], refs:comptes, ko:A.lignes.filter(function(l){ return /erreur|inconnu|ambigu|doublon/.test(l.st) || (l.perime && !l.okQ); }).length}, m0 = "Import Excel « " + A.nom + " »" + (cleanTxt(motif) ? " : " + cleanTxt(motif) : "");
  L.forEach(function(l, i){
    if (l.okF && l.sp){
      var av = S.sp[l.ref] ? JSON.stringify(S.sp[l.ref]) : "";
      if (l.st === "nouveau"){ matEcrire(l.ref, l.mat, m0); T.crees.push(l.ref); }
      var matAv = ""; if (l.matN){ matAv = JSON.stringify(S.mat[l.ref]); matEcrire(l.ref, l.matN, m0); }
      var sp = Object.assign({}, l.sp); Object.keys(sp).forEach(function(k){ if (!sp[k] || (Array.isArray(sp[k]) && !sp[k].length)) delete sp[k]; });
      if (JSON.stringify(sp) !== (av || "{}")) spEcrire(l.ref, Object.keys(sp).length ? sp : null, m0); T.fiches.push({ref:l.ref, av:av, ap:JSON.stringify(sp), matAv:matAv, matAp:l.matN ? JSON.stringify(l.matN) : ""});
    }
    if (l.okQ && l.q !== null && !l.q0){
      var ec = rU(l.ref, l.q - (phys[l.ref] || 0)), id = "XLS-" + jeton + "-" + i; if (!ec) return;
      stkEcrire("mv", id, {id:id, d:today(), t:"A", st:"inventaire", ref:l.ref, q:ec, pr:propDe(l.ref), doc:"Import Excel " + A.nom, motif:"Inventaire (compté " + fq(l.ref, l.q) + ", théorique " + fq(l.ref, phys[l.ref] || 0) + ")" + (cleanTxt(motif) ? " · " + cleanTxt(motif) : "")}); T.mvs.push({id:id, ref:l.ref, av:phys[l.ref] || 0, ap:l.q});
    }
  });
  var nc = []; L.forEach(function(l){ var m = l.okF && (l.matN || (l.st === "nouveau" && l.mat)); if (m && stkCats().indexOf(m[1]) < 0 && nc.indexOf(m[1]) < 0) nc.push(m[1]); });
  if (nc.length){ var cg = JSON.parse(JSON.stringify(scfg())); cg.cats = sortedUniqueKeep((cg.cats && cg.cats.length ? cg.cats : STK_CATS_DEF).concat(nc)); stkEcrireCfg(cg); }
  stkEcrire("scfg", "xls-" + jeton, T);
  return {fiches:T.fiches.length, qte:T.mvs.length, crees:T.crees.length};
}
/* restauration des valeurs d'avant un import : fiches remises, quantités annulées par écriture inverse, articles créés rendus
   inactifs (jamais effacés). Une fiche modifiée depuis n'est pas écrasée : elle est signalée. */
function stockCompletRestaurer(id, motif){
  var T = S.scfg[id]; if (!T || T.type !== "xls") throw new Error("Import introuvable."); if (T.restaure) throw new Error("Cet import est déjà restauré.");
  if (T.raz && mvListe().some(function(m){ return m.st !== "raz" && (m.ts || 0) > T.ts; })) throw new Error("Des quantités ont été enregistrées depuis la remise à zéro : elle ne peut plus être annulée.");
  if (!T.raz && T.ts <= razDerniere()) throw new Error("Cet import est d'avant la remise à zéro du stock.");
  if (!cleanTxt(motif)) throw new Error("Le motif est obligatoire.");
  var tri = function(x){ return JSON.stringify(x, Object.keys(x || {}).sort()); }, non = [], n = 0;
  (T.mvs || []).forEach(function(x){ var r = refusAnnulation(S.mv[x.id]); if (r){ if (!mvAnnule(x.id)) non.push(artNom(x.ref) + " (quantité) : " + r); return; } annulerMouvement(x.id, "restauration de l'import Excel · " + cleanTxt(motif)); n++; });
  (T.fiches || []).forEach(function(x){
    if (tri(S.sp[x.ref] || {}) !== tri(JSON.parse(x.ap || "{}"))){ non.push(artNom(x.ref) + " (fiche) : modifiée depuis l'import"); return; }
    if (x.matAv){ if (JSON.stringify(S.mat[x.ref]) !== x.matAp) non.push(artNom(x.ref) + " (désignation, unité) : modifiée depuis l'import"); else matEcrire(x.ref, JSON.parse(x.matAv), "Restauration de l'import Excel · " + cleanTxt(motif)); }
    var av = x.av ? JSON.parse(x.av) : {}; if ((T.crees || []).indexOf(x.ref) >= 0) av = Object.assign(JSON.parse(x.ap || "{}"), {inactif:true});
    else if ((av.prop || "") !== ((S.sp[x.ref] || {}).prop || "") && av.prop) try { changementProp(x.ref, av.prop, motif); } catch (e) { non.push(e.message); return; }
    spEcrire(x.ref, Object.keys(av).length ? av : null, "Restauration de l'import Excel · " + cleanTxt(motif)); n++;
  });
  stkEcrire("scfg", id, Object.assign({}, T, {restaure:{d:today(), ts:Date.now(), u:utilisateur(), motif:cleanTxt(motif), n:n, non:non}}));
  return {n:n, non:non};
}
/* ---------- remise à zéro avant le stock de départ (24/12/2026) ----------
   Une écriture de correction par article ramène chaque quantité à 0 ; aucun mouvement n'est effacé. Enregistrée comme un import :
   elle peut être restaurée. Après elle, tous les articles sont de nouveau « à compter ». */
function razDerniere(){ var t = 0; Object.keys(S.scfg || {}).forEach(function(k){ var x = S.scfg[k]; if (x && x.raz && !x.restaure && x.ts > t) t = x.ts; }); return t; }
function razLignes(){
  var o = {}; mvListe().forEach(function(m){ var e = mvEffet(m); if (!e) return; var k = m.ref + "|" + (m.pr || (propDefini(m.ref) ? mvProp(m) : "")); o[k] = r4((o[k] || 0) + e); });
  return Object.keys(o).filter(function(k){ return o[k]; }).map(function(k){ var i = k.lastIndexOf("|"); return {ref:k.slice(0, i), pr:k.slice(i + 1), q:o[k]}; });
}
function stockRemettreAZero(jeton){
  if (lectureSeule()) throw new Error("Lecture seule : votre profil permet de consulter, pas de modifier.");
  if (S.scfg["xls-" + jeton]) throw new Error("Cette remise à zéro est déjà enregistrée.");
  if (stockCharge()) throw new Error("Le stock de départ est déjà chargé : la remise à zéro n'est plus possible.");
  var iv = indispoParProp(), qz = Object.keys(iv).filter(function(r){ return Object.keys(iv[r]).some(function(p){ return iv[r][p] > 1e-6; }); });
  if (qz.length) throw new Error("Quarantaine à libérer d'abord : " + qz.slice(0, 3).map(artNom).join(", ") + ".");
  var ts = Date.now(), T = {type:"xls", raz:true, ts:ts, d:today(), u:utilisateur(), fichier:"Remise à zéro du stock", motif:"Stock de départ", fiches:[], mvs:[], crees:[]};
  razLignes().forEach(function(l, i){ var id = "RAZ-" + jeton + "-" + i, m = {id:id, d:today(), t:"A", st:"raz", ref:l.ref, q:r4(-l.q), doc:"Remise à zéro", motif:"Remise à zéro avant le stock de départ (stock affiché : " + fq(l.ref, l.q) + ")", ts:ts}; if (l.pr) m.pr = l.pr; stkEcrire("mv", id, m); T.mvs.push({id:id, ref:l.ref, av:l.q, ap:0}); });
  stkEcrire("scfg", "xls-" + jeton, T); return T.mvs.length;
}
/* tout ce qui est lisible dans le fichier, en une fois */
function stockCompletToutCocher(A){ A.lignes.forEach(function(l){ if (l.st !== "ok" && l.st !== "nouveau") return; if (l.sp) l.okF = true; if (l.q !== null && l.q !== undefined && !l.q0 && !l.perime) l.okQ = true; }); }
function stockCompletCard(){
  var c = el("div", {class:"card"}, el("h2", {text:"Tout le stock par fichier Excel"}));
  var f = el("input", {type:"file", accept:".xlsx", id:"fStockComplet"}); f.hidden = true;
  f.addEventListener("change", function(){ if (!f.files.length) return; var nomF = f.files[0].name; readWorkbook(f.files[0]).then(function(sh){ if (estFichierConso(sh)){ consoOuvrir(sh, nomF); render(); return; } ui.xls = {A:stockCompletAnalyser(sh, nomF), jeton:nid("X"), f:"", motif:"Import Excel"}; render(true); }).catch(function(e){ toast(e.message); }); });
  var lec = lectureSeule() || miseEnRouteFinie(), chg = stockCharge(), nz = razLignes().length, raz = razDerniere(), et = function(n, t, s, b){ return el("div", {class:"cmd-et"}, el("b", {class:"cmd-num", text:n}), el("div", null, el("b", {text:t}), el("small", {text:s})), b); };
  c.appendChild(f);
  if (!lec && !chg) c.appendChild(et("1", "Mettre tout le stock à zéro", nz ? nz + " article(s) n'affichent pas 0. À faire une seule fois, avant le stock de départ." : "✔ Tout est à zéro.", nz ? el("button", {class:"btn small sec", text:"Mettre à zéro…", onclick:function(){
    confirmerS2("Mettre tout le stock à zéro", [["Articles ramenés à 0", String(nz)], ["Attention", raz ? "le stock a déjà été remis à zéro le " + dmy(new Date(raz).toISOString().slice(0, 10)) + " : les quantités saisies depuis seront perdues du stock" : ""]], "Les articles, les fournisseurs et les commandes ne changent pas. Les anciens mouvements restent dans l'historique.", function(){ var jt = nid("Z"); commit(function(){ stockRemettreAZero(jt); }, "Tout le stock est à zéro"); });
  }}) : null));
  c.appendChild(et(lec || chg ? "1" : "2", "Exporter tout le stock", "Tous les articles, rangés par propriétaire et par famille.", el("button", {class:"btn small", text:"📗 Exporter", onclick:function(){ exportStockComplet(); }})));
  if (!lec){
    c.appendChild(et(chg ? "2" : "3", "Remplir le fichier", "Quantité dans la colonne jaune « Stock physique compté » (0 = rien en stock). Vous pouvez aussi corriger la désignation, l'unité, le propriétaire, le fournisseur, et ajouter des lignes. Ne changez pas les références existantes.", null));
    c.appendChild(et(chg ? "3" : "4", "Charger le fichier rempli", "L'application montre le résultat avant d'enregistrer.", el("button", {class:"btn small", text:"Charger un fichier…", onclick:function(){ f.click(); }})));
  }
  if (ui.xls){
    var I = ui.xls, A = I.A, nb = function(k){ return A.lignes.filter(function(l){ return l.st === k; }).length; };
    var bx = el("div", {class:"xls-apercu", style:"margin-top:10px"}, el("h3", {text:"Aperçu · " + A.nom}));
    A.avert.forEach(function(x){ bx.appendChild(el("div", {class:"msg err", style:"margin:4px 0", text:x})); });
    var pb = A.lignes.filter(function(l){ return /erreur|inconnu|ambigu|doublon/.test(l.st); }).length, nq = A.lignes.filter(function(l){ return (l.st === "ok" || l.st === "nouveau") && l.q !== null && l.q !== undefined && !l.q0; }).length;
    bx.appendChild(el("p", {class:"s2-info", text:A.lignes.length + " ligne(s) lues · " + nq + " quantité(s) à enregistrer · " + nb("nouveau") + " nouvel(s) article(s) · " + (pb ? pb + " ligne(s) à corriger dans le fichier (en haut du tableau) : elles ne seront pas enregistrées" : "aucune erreur")}));
    bx.appendChild(el("div", {class:"actions", style:"margin:8px 0"}, el("button", {class:"btn", text:"✔ Enregistrer tout le fichier", onclick:function(){ enr(true); }})));
    var sg = el("div", {class:"seg"}); [["", "Toutes (" + A.lignes.length + ")"]].concat(Object.keys(XLS_ST).filter(nb).map(function(k){ return [k, XLS_ST[k][0] + " (" + nb(k) + ")"]; })).forEach(function(x){ sg.appendChild(el("button", {class:I.f === x[0] ? "on" : "", text:x[1], onclick:function(){ I.f = x[0]; render(true); }})); }); bx.appendChild(sg);
    var t = el("table", {class:"stk", "data-fus":"1"}), tb = el("tbody"); t.appendChild(el("thead", null, el("tr", null, el("th", {class:"l", text:"Article"}), el("th", {class:"l", text:"Résultat"}), el("th", {class:"l", text:"Fiche : ancienne → nouvelle valeur"}), el("th", {class:"l", text:"Quantité : actuelle → comptée"}))));
    var ck = function(l, k, dis){ var i = el("input", {type:"checkbox"}); i.checked = !!l[k]; i.disabled = !!dis; i.addEventListener("change", function(){ l[k] = i.checked; }); return i; };
    A.lignes.filter(function(l){ return !I.f || l.st === I.f; }).sort(function(x, y){ var g = function(l){ return /erreur|inconnu|ambigu|doublon/.test(l.st) ? 0 : l.st === "identique" ? 2 : 1; }; return g(x) - g(y) || x.n - y.n; }).slice(0, 800).forEach(function(l){
      var ok = l.st === "ok" || l.st === "nouveau";
      tb.appendChild(el("tr", null, el("td", {class:"l"}, el("b", {text:l.des || (l.ref ? artNom(l.ref) : "—")}), el("div", {class:"enl-d", text:"ligne " + l.n + " · " + (l.ref || "—")})),
        el("td", {class:"l"}, el("span", {class:"s2-badge " + XLS_ST[l.st][1], text:XLS_ST[l.st][0]}), l.msgs.map(function(m){ return el("div", {class:"enl-d neg", text:m}); })),
        el("td", {class:"l"}, l.sp && ok ? el("label", {style:"display:flex;gap:6px;align-items:flex-start"}, ck(l, "okF"), el("span", null, l.ch.map(function(x){ return el("div", {class:"enl-d", text:x.c + " : " + (x.a || "vide") + " → " + (x.n || "vide")}); }))) : "—"),
        el("td", {class:"l"}, l.q !== null && l.q !== undefined && !l.q0 && ok ? el("label", {style:"display:flex;gap:6px"}, ck(l, "okQ"), el("span", {text:fmt(l.av, 2) + " → " + fmt(l.q, 2)})) : l.q0 ? "identique" : "—")));
    });
    t.appendChild(tb); bx.appendChild(el("div", {class:"tw"}, t));
    var mo = el("input", {type:"text", value:I.motif, placeholder:"obligatoire si un propriétaire change"}); mo.addEventListener("input", function(){ I.motif = mo.value; });
    bx.appendChild(el("div", {class:"row", style:"margin-top:8px"}, el("label", {text:"Motif"}, mo)));
    bx.appendChild(el("div", {class:"actions", style:"margin-top:8px"}, el("button", {class:"btn sec", text:"Abandonner", onclick:function(){ ui.xls = null; render(true); }}),
      el("button", {class:"btn sec", text:"Seulement les lignes cochées…", onclick:function(){ enr(false); }})));
    c.appendChild(bx);
    var enr = function(tout){
        if (tout) stockCompletToutCocher(A);
        var nF = A.lignes.filter(function(l){ return l.okF && l.sp; }).length, nQ = A.lignes.filter(function(l){ return l.okQ; }).length, nP = A.lignes.filter(function(l){ return l.okQ && l.perime; }).length;
        var n0 = A.lignes.filter(function(l){ return l.q0 && !l.perime; }).length; if (!nF && !nQ && !(tout && n0)){ toast("Aucune ligne à enregistrer."); return; }
        confirmerS2("Valider l'import", [["Fichier", A.nom], ["Fiches modifiées ou créées", String(nF)], ["Quantités enregistrées", String(nQ)], ["Quantités sans changement", n0 ? String(n0) : ""], ["Lignes à corriger, non reprises", pb ? String(pb) : ""], ["Quantités peut-être dépassées", nP ? String(nP) : ""]], "Les valeurs d'avant sont gardées : l'import peut être restauré.", function(){ commit(function(){ var r = stockCompletAppliquer(A, I.motif, I.jeton); ui.xls = null; return r; }, "Import enregistré"); });
    };
  }
  var D = stkDocs2("xls");
  if (D.length){
    var h = el("div", {style:"margin-top:12px"}, el("h3", {text:"Imports enregistrés"}));
    D.slice(0, 10).forEach(function(d){ h.appendChild(el("div", {class:"enl-d", style:"padding:6px 0"}, dmy(d.d) + " · " + d.fichier + " · " + (d.fiches || []).length + " fiche(s) · " + (d.mvs || []).length + " quantité(s) · " + (d.u || "") + " ", d.restaure ? el("span", {class:"s2-badge gris", text:"restauré le " + dmy(d.restaure.d) + ((d.restaure.non || []).length ? " · " + d.restaure.non.length + " non restauré(s)" : "")}) :
      lec ? null : el("button", {class:"btn small sec", text:"Restaurer les valeurs d'avant", onclick:function(){ demanderMotif("Restaurer les valeurs d'avant l'import", "Les fiches reprennent leurs anciennes valeurs et les quantités sont annulées par écriture inverse.", function(x){ var r; commit(function(){ r = stockCompletRestaurer(d.id, x); }, "Import restauré"); if (r && r.non.length) toast(r.non.length + " élément(s) non restauré(s) : " + r.non[0]); }); }}))); });
    c.appendChild(h);
  }
  return c;
}
function prochainNumCf(){ var y = today().slice(0, 4), n = 0; cfListe().forEach(function(c){ var m = /^CF-(\d{4})-(\d+)$/.exec(c.num || ""); if (m && m[1] === y) n = Math.max(n, +m[2]); }); return "CF-" + y + "-" + String(n + 1).padStart(3, "0"); }
function creerCommandeFournisseur(fourn, datePrev, lignes, note){
  fourn = cleanTxt(fourn); if (!fourn) throw new Error("Indiquez le fournisseur.");
  lignes = lignes.filter(function(l){ return l.q > 0 && S.mat[l.ref]; });
  if (!lignes.length) throw new Error("Aucune quantité à commander.");
  exigerProp(lignes.map(function(l){ return l.ref; }));
  var prs = sortedUnique(lignes.map(function(l){ return propDe(l.ref); })); if (prs.length > 1) throw new Error("Une commande fournisseur concerne un seul propriétaire : séparez PERCKO et TEK-TREND.");
  var id = nid("CF"); stkEcrire("cf", id, {id:id, num:prochainNumCf(), fourn:fourn, pr:prs[0], d:today(), prev:datePrev || "", lignes:lignes.map(function(l){ return {ref:l.ref, q:r2(l.q)}; }), st:"commandee", note:note || "", u:utilisateur(), ts:Date.now()});
  return id;
}
function changerStatutCf(id, st){
  var c = JSON.parse(JSON.stringify(S.cf[id] || null)); if (!c) throw new Error("Commande introuvable.");
  if (st === "annulee" && Object.keys(cfRecu(c)).length) throw new Error("Déjà en partie reçue : utilisez « Solder ».");
  c.st = st; c[st === "annulee" ? "annule" : "solde"] = today(); c.u2 = utilisateur(); stkEcrire("cf", id, c);
}
/* propositions d'achat : manque des commandes + seuil minimum − réceptions attendues, groupées par fournisseur */
/* Fils achetés au cône : le stock reste en mètres, mais les achats (propositions, commandes fournisseurs,
   réceptions) se saisissent et s'affichent en cônes (1 cône = conditionnement de l'article, ex. 5000 m). */
function cone(ref){ var c = +((S.sp[ref] || {}).cond) || 0; return ref.indexOf("FIL-") === 0 && c > 0 ? c : 0; }
function nbCones(ref, q){ var c = cone(ref); return c ? r2(q / c) : q; }
function uBase(ref){ var u = artUnite(ref); return cone(ref) && /c[oô]ne/i.test(u) ? "m" : u; }   /* fils : quantités en mètres, même si l'article indique « Cône » */
function txtCones(ref, q){ var n = nbCones(ref, q); return fmt(n, n % 1 ? 2 : 0) + " cône" + (n > 1 ? "s" : ""); }
/* fils : les deux unités, « 23 cônes · 115 000 m » */
function qAchat(ref, q){ var c = cone(ref); if (!c) return fmt(q, artDec(ref, q)); if (!q) return "0"; return txtCones(ref, q) + " · " + fmt(q, 0) + " " + uBase(ref); }
/* ---------- Bon de commande fournisseur (document imprimable / PDF et Excel) ----------
   En-tête TEK-TREND ; bloc fournisseur : coordonnées de FOURN_INFO (à compléter plus tard), sinon lignes à remplir. */
var FOURN_INFO = {};   /* ex. {"COATS": {lignes:["Adresse…", "Ville"], tel:"", email:"", contact:""}} */
function dComplet(d){ var x = String(d || "").split("-"); return x.length === 3 ? x[2] + "/" + x[1] + "/" + x[0] : String(d || ""); }
function fournInfo(nom){ var k = String(nom || "").toUpperCase(), f = null; Object.keys(FOURN_INFO).forEach(function(x){ if (x.toUpperCase() === k) f = FOURN_INFO[x]; }); return f; }
function bcLignes(cf){
  return (cf.lignes || []).map(function(l){ var cn = cone(l.ref), m = S.mat[l.ref] || [l.ref];
    return {ref:l.ref, des:m[0] || l.ref, q:cn ? fmt(nbCones(l.ref, l.q), nbCones(l.ref, l.q) % 1 ? 2 : 0) : fmt(l.q, artDec(l.ref, l.q)), u:cn ? "cône(s) de " + fmt(cn, 0) + " " + uBase(l.ref) : artUnite(l.ref), tot:cn ? fmt(l.q, 0) + " " + uBase(l.ref) : fmt(l.q, artDec(l.ref, l.q)) + " " + artUnite(l.ref)}; });
}
function bcHtml(cf){
  var e = PK_EXPEDITEUR, fi = fournInfo(cf.fourn), L = bcLignes(cf);
  var fLignes = fi ? (fi.lignes || []).concat(fi.contact ? ["Contact : " + fi.contact] : []).concat(fi.tel ? ["Tél. : " + fi.tel] : []).concat(fi.email ? ["Email : " + fi.email] : [])
    : ["Adresse : ……………………………………", "Contact : ……………………………………", "Tél. : ……………………", "Email : ……………………………"];
  return '<div class="bc">' +
    '<div class="bc-haut"><div class="bc-exp"><img src="./logo-tek.png" alt="TEK-TREND" class="bc-logo"><div><b>' + hx(e.nom) + '</b>' + e.lignes.map(function(x){ return "<br>" + hx(x); }).join("") + '<br>' + hx(e.pays) + '</div></div>' +
      '<div class="bc-titre"><div class="bc-t">BON DE COMMANDE</div><table class="bc-info"><tr><td>N°</td><td><b>' + hx(cf.num) + '</b></td></tr><tr><td>Date</td><td>' + hx(dComplet(cf.d)) + '</td></tr>' +
      (cf.prev ? '<tr><td>Livraison souhaitée</td><td>' + hx(dComplet(cf.prev)) + '</td></tr>' : '') + (cf.u ? '<tr><td>Établi par</td><td>' + hx(cf.u) + '</td></tr>' : '') + '</table></div></div>' +
    '<div class="bc-four"><div class="bc-lab">Fournisseur</div><b>' + hx(cf.fourn) + '</b>' + fLignes.map(function(x){ return "<br>" + hx(x); }).join("") + '</div>' +
    '<table class="bc-tab"><thead><tr><th>N°</th><th>Référence</th><th>Désignation</th><th>Quantité</th><th>Unité</th><th>Total</th></tr></thead><tbody>' +
      L.map(function(x, i){ return '<tr><td>' + (i + 1) + '</td><td class="g">' + hx(x.ref) + '</td><td class="g">' + hx(x.des) + '</td><td><b>' + hx(x.q) + '</b></td><td>' + hx(x.u) + '</td><td>' + hx(x.tot) + '</td></tr>'; }).join("") + '</tbody></table>' +
    (cf.note ? '<p class="bc-note">Remarque : ' + hx(cf.note) + '</p>' : '') +
    '<p class="bc-note">Merci de confirmer la réception de cette commande, le prix et la date de livraison. Merci de rappeler le N° ' + hx(cf.num) + ' sur le bon de livraison et la facture.</p>' +
    '<div class="bc-sign"><div>Pour ' + hx(e.nom) + '<br><br>Signature et cachet</div><div>Bon pour accord du fournisseur<br><br>Signature et cachet</div></div></div>';
}
var BC_CSS = "#pk-doc-zone .bc{font-family:Arial,Helvetica,sans-serif;font-size:10pt;color:#000}" +
  "#pk-doc-zone .bc-haut{display:flex;justify-content:space-between;gap:8mm;align-items:flex-start}" +
  "#pk-doc-zone .bc-exp{display:flex;gap:4mm;align-items:flex-start;line-height:1.35}#pk-doc-zone .bc-logo{width:30mm;height:auto}" +
  "#pk-doc-zone .bc-t{font-size:17pt;font-weight:bold;text-align:right;margin-bottom:2mm}#pk-doc-zone .bc-info td{border:none!important;padding:0.6mm 0 0.6mm 4mm;text-align:right}" +
  "#pk-doc-zone .bc-four{margin:7mm 0 6mm auto;width:85mm;border:1px solid #000;padding:3mm 4mm;line-height:1.45}#pk-doc-zone .bc-lab{font-size:8.5pt;color:#444;text-transform:uppercase;margin-bottom:1mm}" +
  "#pk-doc-zone .bc-tab{width:100%}#pk-doc-zone .bc-tab th{background:#eee!important;padding:1.8mm 1.5mm}#pk-doc-zone .bc-tab td{padding:1.8mm 1.5mm;text-align:center}#pk-doc-zone .bc-tab td.g{text-align:left}" +
  "#pk-doc-zone .bc-note{font-size:9pt;margin:5mm 0 0}#pk-doc-zone .bc-sign{display:flex;justify-content:space-between;gap:10mm;margin-top:12mm}#pk-doc-zone .bc-sign div{flex:1;border-top:1px solid #000;padding-top:2mm;min-height:22mm;font-size:9pt}";
function imprimerBonCommande(cf){ imprimerDoc("<style>" + BC_CSS + "</style>" + bcHtml(cf), "A4 portrait", "12mm", "Bon_de_commande_" + cf.num + "_" + cf.fourn); }
function excelBonCommande(cf){
  var e = PK_EXPEDITEUR, fi = fournInfo(cf.fourn), L = bcLignes(cf), g = {cols:[6, 22, 40, 11, 22, 16], rows:[], merges:[]}, r = 0;
  gset(g, r, 0, e.nom, {b:1, sz:14, al:"l"}); gmerge(g, r, 0, r, 2); gset(g, r, 3, "BON DE COMMANDE", {b:1, sz:14, al:"r"}); gmerge(g, r, 3, r, 5); r++;
  var gauche = e.lignes.concat([e.pays]), droite = ["N° " + cf.num, "Date : " + dComplet(cf.d)].concat(cf.prev ? ["Livraison souhaitée : " + dComplet(cf.prev)] : []).concat(cf.u ? ["Établi par : " + cf.u] : []);
  for (var i = 0; i < Math.max(gauche.length, droite.length); i++){ gset(g, r, 0, gauche[i] || "", {sz:10, al:"l"}); gmerge(g, r, 0, r, 2); gset(g, r, 3, droite[i] || "", {sz:10, al:"r", b:i === 0 ? 1 : 0}); gmerge(g, r, 3, r, 5); r++; }
  r++; gset(g, r, 3, "FOURNISSEUR", {sz:9, al:"l"}); gmerge(g, r, 3, r, 5); r++;
  gset(g, r, 3, cf.fourn, {b:1, sz:11, al:"l"}); gmerge(g, r, 3, r, 5); r++;
  (fi ? (fi.lignes || []).concat(fi.contact ? ["Contact : " + fi.contact] : []).concat(fi.tel ? ["Tél. : " + fi.tel] : []).concat(fi.email ? ["Email : " + fi.email] : []) : ["Adresse :", "Contact :", "Tél. :", "Email :"]).forEach(function(x){ gset(g, r, 3, x, {sz:10, al:"l"}); gmerge(g, r, 3, r, 5); r++; });
  r++;
  var H = {b:1, sz:10, al:"c", bd:"t", bg:"EEEEEE"}; ["N°", "Référence", "Désignation", "Quantité", "Unité", "Total"].forEach(function(h, k){ gset(g, r, k, h, H); }); r++;
  L.forEach(function(x, k){ [String(k + 1), x.ref, x.des, x.q, x.u, x.tot].forEach(function(v, c){ gset(g, r, c, v, {sz:10, al:c === 1 || c === 2 ? "l" : "c", bd:"t", b:c === 3 ? 1 : 0, wrap:1}); }); r++; });
  r++; gset(g, r, 0, "Merci de confirmer la réception de cette commande, le prix et la date de livraison, et de rappeler le N° " + cf.num + " sur le bon de livraison et la facture.", {sz:9, al:"l", wrap:1}); gmerge(g, r, 0, r, 5); g.rows[r].h = 30; r += 3;
  gset(g, r, 0, "Pour " + e.nom + " — signature et cachet", {sz:9, al:"l"}); gmerge(g, r, 0, r, 2); gset(g, r, 3, "Bon pour accord du fournisseur — signature et cachet", {sz:9, al:"l"}); gmerge(g, r, 3, r, 5);
  saveFile(nomFichier("Bon_de_commande_" + cf.num + "_" + cf.fourn) + ".xlsx", xlsxBuild([{name:"Bon de commande", grid:g, first:1}]));
}
/* besoin d'achat, par article donc par propriétaire (23/12/2026) :
   besoins de production restant à sortir + stock minimum − stock utilisable (physique − quarantaine) − déjà commandé.
   Les réservations ne sont pas déduites : elles couvrent les mêmes besoins. Rien n'est commandé automatiquement. */
function propositionsAchat(E){
  var o = {};
  E.arts.forEach(function(a){
    if (!S.mat[a.ref] || (S.sp[a.ref] || {}).inactif) return;
    var brut = r4(a.besoinRest + a.seuil - a.util - a.att), q = rU(a.ref, brut); if (q <= 0) return;
    var f = a.fourn || "Fournisseur à préciser", cond = +((S.sp[a.ref] || {}).cond) || 0, k = a.pr + "|" + f;
    if (cond > 0) q = r2(Math.ceil(q / cond - 1e-9) * cond);
    (o[k] = o[k] || []).push({ref:a.ref, pr:a.pr, fourn:f, q:q, net:rU(a.ref, brut), manque:a.manque, besoin:a.besoinRest, seuil:a.seuil, util:a.util, att:a.att});
  });
  return o;
}

/* ---------- écran ---------- */
var STK_SECTIONS = [["tb", "Tableau de bord"], ["aff", "Affectation"], ["sor", "Sorties"], ["ent", "Entrées"], ["ach", "Achats"], ["art", "Articles"], ["mv", "Mouvements"]];
/* module « Gestion de stock » de GTM accessible (29/11/2026) : l'onglet Stock du suivi y renvoie */
function stockModule(){ try { return !(typeof STOCK_VUE !== "undefined" && STOCK_VUE) && VUE !== "gadh" && !!(window.parent && window.parent !== window && typeof window.parent.ouvrirStockSortie === "function" && window.parent.stockModuleAccessible()); } catch (e) { return false; } }
function vStock(v){
  if (stockModule()){
    var E0 = etatStock(), al = E0.arts.filter(function(a){ return a.rupture || a.sousSeuil; }).length, mq = E0.cmd.filter(function(c){ return !c.ok; }).length;
    v.appendChild(el("div", {class:"card stk-lien"}, el("h2", {text:"Gestion de stock"}),
      el("p", {class:"mut", text:"Le stock (articles, réceptions, sorties par commande, mouvements, inventaires, rapports) se gère désormais dans le module Gestion de stock de TEK-TREND. Mêmes données : rien n'a été déplacé."}),
      el("p", null, el("b", {text:al + " alerte(s) de stock"}), " · ", el("b", {text:mq + " commande(s) avec matières manquantes"})),
      el("div", {class:"actions"}, el("button", {class:"btn", text:"Ouvrir la Gestion de stock", onclick:function(){ try { window.parent.ouvrirStockSortie("", "", "tb"); } catch (e) {} }}),
        el("button", {class:"btn sec", text:"Saisir une sortie", onclick:function(){ try { window.parent.ouvrirStockSortie(ui.lot || "", "PROGES"); } catch (e) {} }}))));
    return;
  }
  if (!stockDispo()){ v.appendChild(el("div", {class:"card"}, el("p", {class:"mut", text:"Le stock est réservé à TEK-TREND."}))); return; }
  if (!ui.stSec) ui.stSec = "tb";
  var seg = el("div", {class:"seg stk-seg"});
  STK_SECTIONS.forEach(function(s){ seg.appendChild(el("button", {class:ui.stSec === s[0] ? "on" : "", text:s[1], onclick:function(){ ui.stSec = s[0]; render(); }})); });
  v.appendChild(seg);
  if (lectureSeule()) v.appendChild(el("div", {class:"msg", text:"Lecture seule : vous consultez le stock sans pouvoir le modifier."}));
  var E = etatStock();
  ({tb:stkTableau, aff:stkAffectation, sor:stkSorties, ent:stkEntrees, ach:stkAchats, art:stkArticles, mv:stkMouvements})[ui.stSec](v, E);
}
function tuile(lbl, val, cls, go){ return el("button", {class:"stk-tuile " + (cls || ""), onclick:go || null}, el("b", {text:String(val)}), el("span", {text:lbl})); }
function filtreFamille(onch){
  var s = sel([["", "Toutes les familles"]].concat(FAMILLES.map(function(f){ return [f, f]; })), ui.stFam || "");
  s.addEventListener("change", function(){ ui.stFam = s.value; onch ? onch() : render(true); });
  return s;
}
function ligneArt(ref, extra){ return el("td", {class:"l"}, el("b", {text:artNom(ref)}), el("div", {class:"enl-d", text:ref + (extra ? " · " + extra : "")})); }
function ficheStockImportCard(){
  var c = el("div", {class:"card"}, el("h2", {text:"Importer la fiche de stock (Excel)"}),
    el("p", {class:"mut", style:"margin:0 0 8px", text:"Fichier reçu du magasin (feuilles Bistrech, Monostrech, Attaches, Accesoires Gilet, Velcro, Brassière, Exosquelette). Les libellés doivent correspondre exactement à ceux déjà dans la nomenclature des articles ; sinon la ligne est signalée ci-dessous, sans rien modifier."}));
  var f = el("input", {type:"file", accept:".xlsx", id:"fFicheStock"});
  c.appendChild(f);
  c.appendChild(el("p", null, el("button", {class:"btn small", text:"Importer", onclick:function(){
    if (!f.files.length){ toast("Choisissez un fichier .xlsx"); return; }
    var nomF = f.files[0].name;
    readWorkbook(f.files[0]).then(function(sh){
      var res;
      try { res = ficheStockImporter(sh, nomF); } catch (e){ toast(e.message); return; }
      ui.stImportRes = res; toast(res.importes + " article(s) mis à jour"); render();
    }).catch(function(e){ toast(e.message); });
  }})));
  if (ui.stImportRes){
    var r = ui.stImportRes;
    c.appendChild(el("p", {class:"mut", style:"margin:8px 0 0", text:r.importes + " mis à jour · " + r.inchanges + " déjà à jour · " + r.nonTrouves.length + " non reconnu(s)" + (r.erreurs.length ? " · " + r.erreurs.length + " erreur(s)" : "")}));
    if (r.erreurs.length) r.erreurs.forEach(function(m){ c.appendChild(el("div", {class:"enl-d neg"}, m)); });
    if (r.nonTrouves.length){
      c.appendChild(el("div", {class:"enl-d", style:"margin-top:6px", text:"À corriger (libellé absent de la nomenclature) :"}));
      var ul = el("div", {class:"stk-scroll", style:"max-height:200px;overflow:auto;margin-top:4px"});
      r.nonTrouves.forEach(function(l){ ul.appendChild(el("div", {class:"enl-d", style:"padding:2px 0", text:l.feuille + " — " + l.nom + (l.q !== null ? " (" + l.q + ")" : "")})); });
      c.appendChild(ul);
    }
  }
  return c;
}
function stkTableau(v, E){
  var arts = E.arts.filter(function(a){ return a.phys || a.res || a.att || a.seuil || a.besoin; });
  var sous = E.arts.filter(function(a){ return a.sousSeuil; }), rup = E.arts.filter(function(a){ return a.rupture; }), manq = E.arts.filter(function(a){ return a.manque > 0; });
  var bloq = E.cmd.filter(function(c){ return !c.ok; }), cfs = cfListe().filter(function(c){ return c.st === "commandee"; });
  v.appendChild(el("div", {class:"stk-tuiles"},
    tuile("Articles", Object.keys(S.mat).length, "", function(){ ui.stSec = "art"; render(); }),
    tuile("Sous le seuil", sous.length, sous.length ? "warn" : ""), tuile("Ruptures", rup.length, rup.length ? "bad" : ""),
    tuile("Besoins non couverts", manq.length, manq.length ? "bad" : ""), tuile("Commandes bloquées", bloq.length, bloq.length ? "bad" : "ok"),
    tuile("Achats en attente", cfs.length, "", function(){ ui.stSec = "ach"; render(); })));
  /* « Importer la fiche de stock » (rapprochement par nom) masqué le 23/12/2026 : seul l'import du stock initial est conservé */
  if (!lectureSeule()) v.appendChild(stockCompletCard());
  /* commandes */
  var c1 = el("div", {class:"card"}, el("h2", {text:"Commandes : matières"}));
  if (!E.cmd.length) c1.appendChild(el("p", {class:"mut", text:"Aucune commande validée en cours."}));
  E.cmd.forEach(function(c){
    var d = el("div", {class:"stk-cmd " + (c.ok ? "ok" : "bad")}, el("b", {text:c.lot}), el("span", {class:"pill " + (c.ok ? "ok" : "bad"), text:c.rien ? "Matières sorties" : c.ok ? "Peut démarrer" : "Bloquée : manque de matière"}),
      c.liv ? el("span", {class:"mut", text:" livraison " + dmy(c.liv)}) : null);
    if (c.manque.length) d.appendChild(el("div", {class:"enl-d neg", text:"Manque : " + c.manque.map(function(m){ return artNom(m.ref) + " " + fq(m.ref, m.q); }).join(" · ")}));
    c1.appendChild(d);
  });
  c1.appendChild(el("p", {class:"mut", style:"margin:6px 0 0;font-size:12px", text:"Réservé = quantités réservées pour les commandes (bouton « Réserver » dans Gestion de stock › Commandes) − déjà sorti. Manquant : le stock libre est servi dans l'ordre des dates de livraison."}));
  v.appendChild(c1);
  /* articles */
  var c2 = el("div", {class:"card"}, el("h2", {text:"Fiche stock par famille"}), el("div", {class:"row", style:"margin:6px 0"}, el("label", {text:"Famille"}, filtreFamille())));
  var tous = E.arts.filter(function(a){ return S.mat[a.ref] || a.phys || a.res || a.att; });
  famillesPresentes(tous.map(function(a){ return a.fam; })).filter(function(f){ return !ui.stFam || f === ui.stFam; }).forEach(function(f){
    var list = tous.filter(function(a){ return (FAMILLES.indexOf(a.fam) < 0 ? "?" : a.fam) === f; });
    var t = el("table", {class:"stk" + (PC ? "" : " enl")}), tb = el("tbody");
    t.appendChild(el("thead", null, el("tr", null, el("th", {class:"l", text:"Article"}), el("th", {text:"Physique"}), PC ? el("th", {text:"Réservé"}) : null, el("th", {text:"Disponible"}), PC ? el("th", {text:"Attendu"}) : null, PC ? el("th", {text:"Manque"}) : null)));
    list.forEach(function(a){
      var vide = !a.phys && !a.res && !a.att, d = function(q){ return fmt(q, artDec(a.ref, q)); };
      var sous = PC ? a.u + (a.seuil ? " · seuil " + d(a.seuil) : "") : [a.u, a.seuil ? "seuil " + d(a.seuil) : "", a.res ? "réservé " + d(a.res) : "", a.att ? "attendu " + d(a.att) : ""].filter(Boolean).join(" · ");
      var td0 = ligneArt(a.ref, sous);
      if (!PC && a.manque) td0.appendChild(el("div", {class:"enl-d neg", text:"Manque " + d(a.manque) + " " + a.u}));
      tb.appendChild(el("tr", {class:(a.rupture || a.manque ? "bad" : a.sousSeuil ? "warn" : "") + (vide ? " vide" : "")}, td0,
        el("td", {class:a.phys < 0 ? "neg" : "", text:d(a.phys)}), PC ? el("td", {text:a.res ? d(a.res) : ""}) : null,
        el("td", {class:"b" + (a.dispo < 0 ? " neg" : ""), text:d(a.dispo)}), PC ? el("td", {text:a.att ? d(a.att) : ""}) : null,
        PC ? el("td", {class:a.manque ? "neg" : "", text:a.manque ? d(a.manque) : ""}) : null));
    });
    t.appendChild(tb); c2.appendChild(famBloc(f, list.length, t));
  });
  if (!tous.length) c2.appendChild(el("p", {class:"mut", text:"Aucun article."}));
  c2.appendChild(el("div", {class:"actions", style:"margin-top:8px"}, el("button", {class:"btn small sec", text:"📗 Fiche stock (Excel)", onclick:function(){ exportStock(E); }}),
    el("button", {class:"btn small sec", text:"📕 Fiche stock (PDF)", onclick:function(){ exportStockPdf(E); }})));
  v.appendChild(c2);
  /* stock par propriétaire : PERCKO (organisé par famille produit) ou TEK-TREND (par famille matière), ou tout */
  var c2b = stkProprietaireCard(E);
  if (c2b) v.appendChild(c2b);
  /* derniers mouvements */
  var c3 = el("div", {class:"card"}, el("h2", {text:"Mouvements récents"}));
  var der = mvListe().sort(function(a, b){ return (b.ts || 0) - (a.ts || 0); }).slice(0, 6);
  if (!der.length) c3.appendChild(el("p", {class:"mut", text:"Aucun mouvement."}));
  der.forEach(function(m){ c3.appendChild(el("div", {class:"enl-d", style:"padding:4px 0;border-bottom:1px solid var(--line)"}, dmy(m.d) + " · " + mvLibelle(m) + " · ", el("b", {text:artNom(m.ref) + " " + (mvEffet(m) >= 0 ? "+" : "−") + fq(m.ref, Math.abs(m.q))}))); });
  v.appendChild(c3);
}
function pfamStyle(f){ var c = PFAM_COUL[f] || PFAM_COUL["?"]; return "--fc:#" + c[0] + ";--fb:#" + c[1]; }
function pfamBloc(f, n, table){
  return el("div", {class:"fam-bloc", style:pfamStyle(f)}, el("div", {class:"fam-titre"}, el("span", {text:PFAM_PLUR[f] || f}), el("b", {text:n + " article" + (n > 1 ? "s" : "")})), el("div", {class:"tw"}, table));
}
function stkArtTable(list){
  var t = el("table", {class:"stk" + (PC ? "" : " enl")}), tb = el("tbody");
  t.appendChild(el("thead", null, el("tr", null, el("th", {class:"l", text:"Article"}), el("th", {text:"Physique"}), el("th", {text:"Disponible"}))));
  var sfP = null;
  list.sort(triSfam).forEach(function(a){
    var d = function(q){ return fmt(q, artDec(a.ref, q)); }, sf = sfamDe(a.ref);
    if (sf !== sfP){ sfP = sf; tb.appendChild(el("tr", {class:"sfam"}, el("td", {colspan:"3", class:"l", style:"font-weight:800;font-size:12.5px;text-transform:uppercase;letter-spacing:.03em;background:var(--sub);color:var(--fc,var(--ink))", text:sf}))); }
    tb.appendChild(el("tr", {class:a.rupture || a.manque ? "bad" : a.sousSeuil ? "warn" : ""}, ligneArt(a.ref, a.u),
      el("td", {class:a.phys < 0 ? "neg" : "", text:d(a.phys)}), el("td", {class:"b" + (a.dispo < 0 ? " neg" : ""), text:d(a.dispo)})));
  });
  t.appendChild(tb); return t;
}
function stkProprietaireBloc(owner, list){
  var wrap = el("div", null);
  var groupes = owner === "PERCKO" ? PERCKO_FAMILLES : famillesPresentes(list.map(function(a){ return a.fam; }));
  var vus = 0;
  groupes.forEach(function(g){
    var sub = owner === "PERCKO" ? list.filter(function(a){ return pfamArr(a.ref).indexOf(g) >= 0; }) : list.filter(function(a){ return (FAMILLES.indexOf(a.fam) < 0 ? "?" : a.fam) === g; });
    if (!sub.length) return;
    vus += sub.length;
    wrap.appendChild(owner === "PERCKO" ? pfamBloc(g, sub.length, stkArtTable(sub)) : famBloc(g, sub.length, stkArtTable(sub)));
  });
  if (owner === "PERCKO"){
    var sansFam = list.filter(function(a){ return !pfamArr(a.ref).length; });
    if (sansFam.length){ vus += sansFam.length; wrap.appendChild(pfamBloc("?", sansFam.length, stkArtTable(sansFam))); }
  }
  return vus ? wrap : null;
}
function stkProprietaireCard(E){
  var tousP = E.arts.filter(function(a){ return (S.sp[a.ref] || {}).prop; });
  if (!tousP.length) return null;
  if (!ui.stProp) ui.stProp = "TOUT";
  var c = el("div", {class:"card"}, el("h2", {text:"Stock par propriétaire"}));
  var seg = el("div", {class:"seg", style:"margin:6px 0"});
  [["TOUT", "Tout"], ["PERCKO", "PERCKO"], ["TEK-TREND", "TEK-TREND"]].forEach(function(s){
    seg.appendChild(el("button", {class:ui.stProp === s[0] ? "on" : "", text:s[1], onclick:function(){ ui.stProp = s[0]; render(); }}));
  });
  c.appendChild(seg);
  var montre = ui.stProp === "TOUT" ? PROPRIETAIRES : [ui.stProp];
  var rien = true;
  montre.forEach(function(owner){
    var list = E.arts.filter(function(a){ return (S.sp[a.ref] || {}).prop === owner; });
    if (!list.length) return;
    if (ui.stProp === "TOUT") c.appendChild(el("h3", {style:"margin:10px 0 4px;font-size:14px", text:owner}));
    var bloc = stkProprietaireBloc(owner, list);
    if (bloc){ c.appendChild(bloc); rien = false; }
  });
  if (rien) c.appendChild(el("p", {class:"mut", text:"Aucun article " + (ui.stProp === "TOUT" ? "affecté." : "" + ui.stProp + ".")}));
  c.appendChild(el("p", {class:"mut", style:"margin:8px 0 0;font-size:12px", text:"Propriétaire, famille(s) et visibilité client modifiables en lot dans Stock › Affectation, ou sur chaque article (Stock › Articles › Modifier)."}));
  c.appendChild(el("div", {class:"actions", style:"margin-top:8px"},
    el("button", {class:"btn small sec", text:"📗 État client PERCKO (Excel)", onclick:function(){ exportFicheClientPercko(E); }}),
    el("button", {class:"btn small sec", text:"📕 État client PERCKO (PDF)", onclick:function(){ exportFicheClientPerckoPdf(E); }})));
  return c;
}
/* checkboxes des familles produit (choisies à la main : un article peut appartenir à plusieurs) */
function famCheckboxes(ref, idPrefix){
  var wrap = el("div", {style:"display:flex;flex-direction:column;gap:4px;align-items:flex-start"});
  PERCKO_FAMILLES.forEach(function(f, i){
    var cb = el("input", {type:"checkbox"}); cb.id = idPrefix + ref + "-" + i; cb.checked = pfamArr(ref).indexOf(f) >= 0;
    wrap.appendChild(el("label", {style:"display:flex;align-items:center;gap:4px;font-weight:400;white-space:nowrap"}, cb, el("span", {text:f})));
  });
  return wrap;
}
function famCheckboxesValeurs(ref, idPrefix){
  var out = [];
  PERCKO_FAMILLES.forEach(function(f, i){ var cb = document.getElementById(idPrefix + ref + "-" + i); if (cb && cb.checked) out.push(f); });
  return out;
}
/* propriétaire attendu d'après les inventaires du magasin : tous les tissus et accessoires du client à PERCKO ; fils, colle, boutons
   pression, élastique du gilet et packs à TEK-TREND. Vide = à choisir. */
function propAttendu(ref){
  var cat = (S.mat[ref] || [])[1];
  if (/^TIS-/.test(ref) || cat === "Tissu") return "PERCKO";
  if (/^(FIL-|ADH-|ACC-BOUTONS-PRESSION|ACC-ELASTIQUE-624)/.test(ref) || cat === "Colle" || cat === "Fil" || (/^PAC-PACK-/.test(ref) && !/BRASSI/.test(ref))) return "TEK-TREND";
  if (/^ACC-(ATTACHE|VELCRO|BOUCLE|SANGLE|AGRAFE|LAMINETTE|COQUES-P152|BORDURE|BORDAGE|AGRIPPANT|BRETELLE|ELASTIQUE-5572)/.test(ref)) return "PERCKO";
  return "";
}
function stkAffectation(v){ tbArticles(v); }   /* ancien écran : remplacé par le tableau des articles (stock-tableau.js) */
var MV_TYPES = {E:"Réception", S:"Sortie", R:"Retour", P:"Perte / rebut", A:"Ajustement", V:"Réservation", T:"Transfert", Q:"Quarantaine"};
function mvLibelle(m){
  var s = (m.corr ? "Annulation · " : "") + MV_TYPES[m.t];
  if (m.t === "S" || m.t === "R") s += " " + (m.lot || "") + (m.et ? " → " + etapeNom(m.et) : "");
  if (m.t === "E" && m.cf && S.cf[m.cf]) s += " " + S.cf[m.cf].num;
  return s;
}
function lotsValides(){ return sortedUnique(S.lines.map(function(l){ return l.lot; })).filter(lotReady); }
function stkSorties(v, E){
  var lots = lotsValides().filter(function(l){ return !lotAvantStock(l); });
  if (!ui.stLot || lots.indexOf(ui.stLot) < 0) ui.stLot = lots.indexOf(ui.lot) >= 0 ? ui.lot : (lots[lots.length - 1] || "");
  if (!ui.stDest) ui.stDest = "PROGES";
  if (!ui.stT) ui.stT = "S";
  if (!ui.stQ) ui.stQ = {};
  if (!ui.stTok) nouveauJeton();
  var c1 = el("div", {class:"card"}, el("h2", {text:ui.stT === "S" ? "Sortie pour une commande" : "Retour au magasin"}),
    el("p", {class:"mut", style:"margin:0 0 8px", text:ui.stT === "S" ? "Matières qui quittent le magasin pour une étape de la commande. La quantité sortie devient la « quantité envoyée » des fiches et la consommation réelle." : "Matières non utilisées qui reviennent au magasin : elles réduisent la consommation réelle de la commande."}));
  var sg0 = el("div", {class:"seg"});
  [["S", "Sortie"], ["R", "Retour au magasin"]].forEach(function(x){ sg0.appendChild(el("button", {class:ui.stT === x[0] ? "on" : "", text:x[1], onclick:function(){ ui.stT = x[0]; ui.stQ = {}; render(true); }})); });
  c1.appendChild(sg0);
  if (!lots.length){ c1.appendChild(el("p", {class:"mut", text:"Aucune commande à gérer pour l'instant" + (typeof moisTxt === "function" && moisTxt(stkDebut()) ? " (stock géré à partir de " + moisTxt(stkDebut()) + ")." : ".")})); v.appendChild(c1); return; }
  var sl = sel(lots.slice().reverse().map(function(x){ return [x, x]; }), ui.stLot);
  sl.addEventListener("change", function(){ ui.stLot = sl.value; ui.stQ = {}; render(true); });
  c1.appendChild(el("div", {class:"row", style:"margin:6px 0"}, el("label", {text:"Commande"}, sl)));
  var sg = el("div", {class:"seg"});
  etapesSortie().forEach(function(d){ sg.appendChild(el("button", {class:ui.stDest === d[0] ? "on" : "", text:d[1], onclick:function(){ ui.stDest = d[0]; ui.stQ = {}; render(true); }})); });
  c1.appendChild(sg);
  var bes = besoinsMatieres(ui.stLot), sor = sortiesLot(ui.stLot), refs = [], ins = {}, det = besoinsDetail(ui.stLot), dsp = dispoPourLot(ui.stLot), refuse = refusLot(ui.stLot), inconnues = taillesInconnues(ui.stLot);
  if (refuse) c1.appendChild(el("div", {class:"msg err", style:"margin:6px 0", text:refuse}));
  if (inconnues.length) c1.appendChild(el("div", {class:"msg err", style:"margin:6px 0", text:"Taille(s) absente(s) de la nomenclature : " + inconnues.join(", ") + ". Leurs matières ne sont pas comptées ci-dessous : complétez la nomenclature."}));
  Object.keys(bes).forEach(function(r){ if (bes[r][ui.stDest]) refs.push(r); });
  Object.keys(sor).forEach(function(r){ if (sor[r][ui.stDest] && refs.indexOf(r) < 0) refs.push(r); });
  refs.sort(function(a, b){ var fa = FAMILLES.indexOf(art(a).fam), fb = FAMILLES.indexOf(art(b).fam); return fa - fb || (artNom(a) < artNom(b) ? -1 : 1); });
  if (ui.stXtra && ui.stXtra.lot === ui.stLot && ui.stXtra.et === ui.stDest) ui.stXtra.refs.forEach(function(r){ if (refs.indexOf(r) < 0) refs.push(r); });
  if (!refs.length) c1.appendChild(el("p", {class:"mut", text:"Aucune matière prévue pour cette étape (nomenclature)."}));
  else {
    var t = el("table", {class:"stk enl"}), tb = el("tbody");
    if (ui.stT === "S") c1.appendChild(el("p", {class:"mut", style:"margin:6px 0", text:"Quantités proposées = reste théorique de la commande pour cette étape (pièces à couper × consommation unitaire − déjà sorti). Modifiez-les si besoin avant de valider."}));
    t.appendChild(el("thead", null, el("tr", null, el("th", {class:"l", text:"Article · besoin de la commande"}), el("th", {text:ui.stT === "S" ? "À sortir (proposé)" : "Retour"}))));
    refs.forEach(function(ref){
      var b = (bes[ref] || {})[ui.stDest] || 0, dj = (sor[ref] || {})[ui.stDest] || 0, sansEt = (sor[ref] || {})["?"] || 0, reste = rU(ref, resteEtape(bes[ref], sor[ref], ui.stDest)), st = dsp[ref] || 0, ph = E.phys[ref] || 0;
      /* sortie : quantité théorique restante proposée d'office, modifiable (29/11/2026) */
      var inp = el("input", {type:"number", inputmode:"decimal", step:"0.01", min:"0", class:"ed", value:ui.stQ[ref] === undefined ? (ui.stT === "S" && reste ? String(reste) : "") : ui.stQ[ref], placeholder:"0"});
      inp.addEventListener("input", function(){ ui.stQ[ref] = inp.value; });
      ins[ref] = inp;
      tb.appendChild(el("tr", {class:reste || ui.stT === "R" ? "" : "ok"}, el("td", {class:"l"}, el("b", {text:artNom(ref)}),
          el("div", {class:"enl-d"}, "Besoin " + fq(ref, b) + " · sorti " + fq(ref, dj) + (sansEt ? " (+ " + fq(ref, sansEt) + " sans étape)" : "") + " · ", ui.stT === "S" ? el("b", {class:reste ? "" : "okc", text:reste ? "reste " + fq(ref, reste) : "✔ complet"}) : null),
          el("div", {class:"enl-d" + (st < reste && ui.stT === "S" ? " neg" : "")}, propDe(ref) + " · en stock " + fq(ref, ph) + " · disponible pour cette commande " + fq(ref, Math.max(0, st))), consoDetail(ref, (det[ref] || {})[ui.stDest])),
        el("td", null, inp)));
    });
    t.appendChild(tb); c1.appendChild(el("div", {class:"tw"}, t));
  }
  /* article hors nomenclature */
  var autres = Object.keys(S.mat).filter(function(r){ return refs.indexOf(r) < 0; }).sort(function(a, b){ return artNom(a) < artNom(b) ? -1 : 1; });
  if (autres.length){
    var sx = sel([["", "+ Ajouter un article hors nomenclature…"]].concat(autres.map(function(r){ return [r, artNom(r) + " (" + artUnite(r) + ")"]; })), "");
    sx.addEventListener("change", function(){ if (!sx.value) return; if (!ui.stXtra || ui.stXtra.lot !== ui.stLot || ui.stXtra.et !== ui.stDest) ui.stXtra = {lot:ui.stLot, et:ui.stDest, refs:[]}; ui.stXtra.refs.push(sx.value); render(true); });
    c1.appendChild(el("div", {class:"row", style:"margin:8px 0 0"}, el("label", {text:"Autre article"}, sx)));
  }
  if (refs.length){
    var dt = el("input", {type:"date", value:ui.stDate || today()}); dt.addEventListener("change", function(){ ui.stDate = dt.value; });
    var nd = el("input", {type:"text", placeholder:"N° bon de sortie… (facultatif)", value:ui.stDoc || ""}); nd.addEventListener("input", function(){ ui.stDoc = nd.value; });
    var nm = el("input", {type:"text", placeholder:ui.stT === "R" ? "Motif du retour" : "Motif (obligatoire si la sortie dépasse le besoin)", value:ui.stMotif || ""}); nm.addEventListener("input", function(){ ui.stMotif = nm.value; });
    c1.appendChild(el("div", {class:"row", style:"margin-top:8px"}, el("label", {text:"Date"}, dt), el("label", {text:"Document"}, nd)));
    c1.appendChild(el("div", {class:"row", style:"margin-top:6px"}, el("label", {text:"Motif"}, nm)));
    var bv = el("button", {class:"btn", text:ui.stT === "S" ? "✔ Valider la sortie" : "✔ Valider le retour", onclick:function(){
      var qs = {}, faux = ""; Object.keys(ins).forEach(function(r){ if (isNaN(qteStricte(ins[r].value) || 0) || (ins[r].validity && ins[r].validity.badInput)) faux = r; qs[r] = numStk(ins[r].value); });
      if (faux){ toast(artNom(faux) + " : quantité illisible."); return; }
      var lot = ui.stLot, et = ui.stDest, t2 = ui.stT, jeton = ui.stTok;
      bv.disabled = true;
      var ok = commit(function(){ enregistrerSortie(t2, lot, et, ui.stDate || today(), ui.stDoc || "", ui.stMotif || "", qs, false, jeton); ui.stQ = {}; ui.stDoc = ""; ui.stMotif = ""; ui.stXtra = null; nouveauJeton(); },
        (t2 === "S" ? "Sortie enregistrée (" : "Retour enregistré (") + lot + " → " + etapeNom(et) + ")");
      if (!ok) bv.disabled = false;
    }});
    c1.appendChild(el("div", {class:"actions", style:"margin-top:8px"}, ui.stT === "S" ? el("button", {class:"btn sec", text:"Tout remettre à 0", onclick:function(){
      refs.forEach(function(r){ ui.stQ[r] = ""; ins[r].value = ""; });
    }}) : null, ui.stT === "S" ? el("button", {class:"btn sec", text:"Reproposer le théorique", onclick:function(){
      refs.forEach(function(r){ var x = rU(r, resteEtape(bes[r], sor[r], ui.stDest)); ui.stQ[r] = x ? String(x) : ""; ins[r].value = ui.stQ[r]; });
    }}) : null, bv));
  }
  v.appendChild(c1);
}
/* consommations unitaires d'une matière pour une étape : par article et taille (pièces à couper × conso) */
function consoDetail(ref, lignes){
  if (!lignes || !lignes.length) return null;
  var cus = sortedUnique(lignes.map(function(x){ return String(x.cu); })).map(Number), u = artUnite(ref), d = el("details", {class:"cu-det"});
  d.appendChild(el("summary", {text:"Conso unitaire " + (cus.length > 1 ? fmt(Math.min.apply(null, cus), 3) + " à " + fmt(Math.max.apply(null, cus), 3) : fmt(cus[0], 3)) + " " + u + " / pièce · détail"}));
  var t = el("table", {class:"stk cu-t"}), tb = el("tbody");
  t.appendChild(el("thead", null, el("tr", null, el("th", {class:"l", text:"Article"}), el("th", {text:"Taille"}), el("th", {text:"À couper"}), el("th", {text:"Conso / pièce"}), el("th", {text:"Théorique"}))));
  lignes.slice().sort(function(a, b){ return a.lib < b.lib ? -1 : a.lib > b.lib ? 1 : 0; }).forEach(function(x){ tb.appendChild(el("tr", null, el("td", {class:"l", text:x.lib}), el("td", {text:x.size}), el("td", {text:fmt(x.cut, 0)}), el("td", {text:fmt(x.cu, 3)}), el("td", {text:fq(ref, x.q)}))); });
  t.appendChild(tb); d.appendChild(t); return d;
}
function numStk(v){ var x = qteStricte(v); return x === null || isNaN(x) ? 0 : x; }
/* quantité lue strictement : null si vide, NaN si ce n'est pas un nombre (jamais 0 à la place d'un texte) ; « 1 500 » et « 1 500,5 » acceptés */
function qteStricte(v){
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number") return isFinite(v) ? v : NaN;
  var t = String(v).replace(/[\u00a0\u202f]/g, " ").trim(); if (!t) return null;
  if (/^[+-]?\d{1,3}( \d{3})+([.,]\d+)?$/.test(t)) t = t.replace(/ /g, "");
  return /^[+-]?(\d+([.,]\d*)?|[.,]\d+)$/.test(t) ? parseFloat(t.replace(",", ".")) : NaN;
}
/* fenêtre de motif (annulation, réouverture, dépassement, changement de propriétaire) : le motif est obligatoire */
function demanderMotif(titre, note, ok){
  var o = el("div", {class:"s2-modale", role:"dialog"}), b = el("div", {class:"s2-modale-b"}), i = el("input", {type:"text", placeholder:"Motif (obligatoire)", class:"s2-motif"}), fermer = function(){ o.remove(); };
  b.appendChild(el("h3", {text:titre})); if (note) b.appendChild(el("p", {class:"mut", text:note}));
  b.appendChild(el("label", {class:"s2-ch"}, el("span", {text:"Motif"}), i));
  b.appendChild(el("div", {class:"actions"}, el("button", {class:"btn sec", text:"Retour", onclick:fermer}), el("button", {class:"btn", text:"✔ Confirmer", onclick:function(e){ if (!cleanTxt(i.value)){ toast("Le motif est obligatoire."); i.focus(); return; } e.target.disabled = true; fermer(); ok(cleanTxt(i.value)); }})));
  o.appendChild(b); o.addEventListener("click", function(e){ if (e.target === o) fermer(); }); document.body.appendChild(o); i.focus();
}
function demanderAnnulation(m){
  var r = refusAnnulation(m); if (r){ toast(r); return; }
  demanderMotif("Annuler ce mouvement", mvLibelle(m) + " · " + artNom(m.ref) + " · " + fq(m.ref, Math.abs(m.q)) + " (" + mvProp(m) + "). Une écriture inverse est ajoutée ; le mouvement d'origine reste dans l'historique.", function(x){ commit(function(){ annulerMouvement(m.id, x); }, "Écriture corrective enregistrée"); });
}
function stkEntrees(v, E){
  if (!ui.stTok) nouveauJeton();
  var ouvertes = cfListe().filter(function(c){ return c.st === "commandee"; });
  var c1 = el("div", {class:"card"}, el("h2", {text:"Réception"}), el("p", {class:"mut", style:"margin:0 0 8px", text:"Seules les quantités réellement reçues augmentent le stock. Une réception peut être partielle : le reliquat reste attendu."}));
  if (ui.stCf && !S.cf[ui.stCf]) ui.stCf = "";
  var sc = sel([["", "Sans commande fournisseur"]].concat(ouvertes.map(function(c){ return [c.id, c.num + " · " + c.fourn]; })), ui.stCf || "");
  sc.addEventListener("change", function(){ ui.stCf = sc.value; ui.stRq = {}; render(true); });
  c1.appendChild(el("div", {class:"row", style:"margin:6px 0"}, el("label", {text:"Commande fournisseur"}, sc)));
  if (!ui.stRq) ui.stRq = {};
  var ins = {}, refs;
  if (ui.stCf){ var rel = cfReliquats(S.cf[ui.stCf]); refs = Object.keys(rel); }
  else { refs = ui.stRref ? [ui.stRref] : []; }
  var tb = el("tbody");
  refs.forEach(function(ref){
    var cn = cone(ref), inp = el("input", {type:"number", inputmode:"decimal", step:"0.01", min:"0", class:"ed", value:ui.stRq[ref] || "", placeholder:"0"});
    inp.addEventListener("input", function(){ ui.stRq[ref] = inp.value; }); ins[ref] = inp;
    tb.appendChild(el("tr", null, ligneArt(ref, (ui.stCf ? "reliquat " + (cn ? qAchat(ref, cfReliquats(S.cf[ui.stCf])[ref]) : fq(ref, cfReliquats(S.cf[ui.stCf])[ref])) : artUnite(ref)) + (cn ? " · reçu en cônes de " + fmt(cn, 0) + " " + uBase(ref) : "")),
      el("td", null, inp, cn ? el("div", {class:"mut", style:"font-size:12px;text-align:right;font-weight:700", text:"cônes"}) : null)));
  });
  if (!ui.stCf){
    var sa = sel([["", "Choisir l'article…"]].concat(Object.keys(S.mat).sort(function(a, b){ return artNom(a) < artNom(b) ? -1 : 1; }).map(function(r){ return [r, artNom(r) + " (" + artUnite(r) + ")"]; })), ui.stRref || "");
    sa.addEventListener("change", function(){ ui.stRref = sa.value; render(true); });
    c1.appendChild(el("div", {class:"row", style:"margin:6px 0"}, el("label", {text:"Article"}, sa)));
  }
  if (refs.length){
    var t = el("table", {class:"stk enl"}); t.appendChild(el("thead", null, el("tr", null, el("th", {class:"l", text:"Article"}), el("th", {text:"Reçu"})))); t.appendChild(tb);
    c1.appendChild(el("div", {class:"tw"}, t));
    var dt = el("input", {type:"date", value:today()}), nd = el("input", {type:"text", placeholder:"N° bon de livraison"});
    c1.appendChild(el("div", {class:"row", style:"margin-top:8px"}, el("label", {text:"Date"}, dt), el("label", {text:"Bon de livraison"}, nd)));
    var bv = el("button", {class:"btn", text:"✔ Valider la réception", onclick:function(){
      var qs = {}; Object.keys(ins).forEach(function(r){ qs[r] = r2(numStk(ins[r].value) * (cone(r) || 1)); });   /* cônes → mètres */
      var jeton = ui.stTok, cf = ui.stCf; bv.disabled = true;
      var ok = commit(function(){ enregistrerReception(cf, dt.value, nd.value, qs, jeton); ui.stRq = {}; nouveauJeton(); }, "Réception enregistrée");
      if (!ok) bv.disabled = false;
    }});
    c1.appendChild(el("div", {class:"actions", style:"margin-top:8px"}, ui.stCf ? el("button", {class:"btn sec", text:"Tout le reliquat", onclick:function(){ var rl = cfReliquats(S.cf[ui.stCf]); refs.forEach(function(r){ ui.stRq[r] = String(nbCones(r, rl[r])); ins[r].value = ui.stRq[r]; }); }}) : null, bv));
  }
  v.appendChild(c1);
  /* ajustements */
  var c2 = el("div", {class:"card"}, el("h2", {text:"Perte, ajustement ou inventaire"}), el("p", {class:"mut", style:"margin:0 0 8px", text:"Chaque correction reste dans l'historique avec son motif."}));
  if (!ui.stAj) ui.stAj = "I";
  var sg = el("div", {class:"seg"});
  [["I", "Inventaire (compté)"], ["P", "Perte / rebut magasin"], ["A", "Ajustement ±"]].forEach(function(x){ sg.appendChild(el("button", {class:ui.stAj === x[0] ? "on" : "", text:x[1], onclick:function(){ ui.stAj = x[0]; render(true); }})); });
  c2.appendChild(sg);
  var sa2 = sel([["", "Choisir l'article…"]].concat(Object.keys(S.mat).sort(function(a, b){ return artNom(a) < artNom(b) ? -1 : 1; }).map(function(r){ return [r, artNom(r) + " (" + artUnite(r) + ") · stock " + fmt(E.phys[r] || 0, artDec(r, E.phys[r] || 0))]; })), "");
  var qa = el("input", {type:"number", inputmode:"decimal", step:"0.01", placeholder:ui.stAj === "I" ? "Quantité comptée" : ui.stAj === "P" ? "Quantité perdue" : "+ ou − quantité"});
  var da = el("input", {type:"date", value:today()}), ma = el("input", {type:"text", placeholder:"Motif (obligatoire)"});
  c2.appendChild(el("div", {class:"row", style:"margin:6px 0"}, el("label", {text:"Article"}, sa2)));
  c2.appendChild(el("div", {class:"row"}, el("label", {text:"Quantité"}, qa), el("label", {text:"Date"}, da)));
  c2.appendChild(el("div", {class:"row", style:"margin-top:6px"}, el("label", {text:"Motif"}, ma)));
  c2.appendChild(el("div", {class:"actions", style:"margin-top:8px"}, el("button", {class:"btn", text:"✔ Enregistrer", onclick:function(){
    var type = ui.stAj; commit(function(){ enregistrerAjustement(type, sa2.value, qa.value === "" ? NaN : qteStricte(qa.value), da.value, ma.value); }, "Enregistré");
  }})));
  v.appendChild(c2);
}
function stkAchats(v, E){
  var props = propositionsAchat(E), fs = Object.keys(props).sort();
  var c1 = el("div", {class:"card"}, el("h2", {text:"Propositions d'achat"}), el("p", {class:"mut", style:"margin:0 0 8px", text:"Calcul, article par article et propriétaire par propriétaire : besoins des commandes restant à sortir + stock minimum − stock utilisable (physique − quarantaine) − déjà commandé et pas encore reçu, arrondi au conditionnement. Les réservations ne sont pas comptées deux fois. Les fils se commandent et se réceptionnent en cônes (le stock reste compté en mètres). Une proposition ne devient une commande fournisseur qu'après validation."}));
  if (!fs.length) c1.appendChild(el("p", {class:"mut", text:"Rien à acheter : les besoins sont couverts."}));
  fs.forEach(function(f){
    var box = el("div", {class:"stk-prop"}, el("h3", {text:props[f][0].fourn + " · " + props[f][0].pr})), ins = {}, tb = el("tbody");
    props[f].forEach(function(p){
      var a = art(p.ref), sp = S.sp[p.ref] || {}, cn = cone(p.ref), i = el("input", {type:"number", inputmode:"decimal", step:cn ? "1" : "0.01", min:"0", class:"ed", value:String(cn ? nbCones(p.ref, p.q) : p.q)}); ins[p.ref] = i;
      tb.appendChild(el("tr", null, ligneArt(p.ref, (cn ? "en cônes de " + fmt(cn, 0) + " " + uBase(p.ref) + " · soit " + fmt(p.q, 0) + " " + uBase(p.ref) : a.u + (sp.cond ? " · soit " + fmt(p.q / sp.cond, 0) + " × " + fmt(sp.cond, 0) + " " + a.u : "")) + " · besoins " + fq(p.ref, p.besoin) + " + minimum " + fq(p.ref, p.seuil) + " − utilisable " + fq(p.ref, p.util) + " − déjà commandé " + fq(p.ref, p.att) + " = " + fq(p.ref, p.net) + (sp.delai ? " · délai " + sp.delai + " j" : "")), el("td", null, i, cn ? el("div", {class:"mut", style:"font-size:12px;text-align:right;font-weight:700", text:"cônes"}) : null)));
    });
    var t = el("table", {class:"stk enl"}); t.appendChild(el("thead", null, el("tr", null, el("th", {class:"l", text:"Article"}), el("th", {text:"À commander"})))); t.appendChild(tb);
    box.appendChild(el("div", {class:"tw"}, t));
    var fi = el("input", {type:"text", value:props[f][0].fourn === "Fournisseur à préciser" ? "" : props[f][0].fourn, placeholder:"Fournisseur"});
    var dl = Math.max.apply(null, props[f].map(function(p){ return +((S.sp[p.ref] || {}).delai) || 0; }).concat([0]));
    var dp = el("input", {type:"date", value:dl ? isoPlus(today(), dl) : ""});
    box.appendChild(el("div", {class:"row", style:"margin-top:8px"}, el("label", {text:"Fournisseur"}, fi), el("label", {text:"Réception prévue"}, dp)));
    box.appendChild(el("div", {class:"actions", style:"margin-top:8px"}, el("button", {class:"btn", text:"✔ Valider : créer la commande fournisseur", onclick:function(){
      var lignes = Object.keys(ins).map(function(r){ return {ref:r, q:r2(numStk(ins[r].value) * (cone(r) || 1))}; });   /* cônes → mètres */
      var nId = null;
      var okC = commit(function(){ nId = creerCommandeFournisseur(fi.value, dp.value, lignes, ""); }, "Commande fournisseur créée");
      if (okC && nId && S.cf[nId] && confirm("Commande " + S.cf[nId].num + " créée.\nAfficher le bon de commande (imprimer ou enregistrer en PDF) ?")) imprimerBonCommande(S.cf[nId]);
    }})));
    c1.appendChild(box);
  });
  v.appendChild(c1);
  var c2 = el("div", {class:"card"}, el("h2", {text:"Commandes fournisseurs"}));
  var cfs = cfListe();
  if (!cfs.length) c2.appendChild(el("p", {class:"mut", text:"Aucune commande fournisseur."}));
  cfs.forEach(function(cf){
    var rec = cfRecu(cf), rel = cfReliquats(cf), st = cf.st === "commandee" ? (Object.keys(rec).length ? "Reçue en partie" : "Commandée") : cf.st === "soldee" ? "Soldée" : "Annulée";
    var box = el("div", {class:"stk-prop"}, el("h3", null, cf.num + " · " + cf.fourn + (cf.pr ? " · " + cf.pr : "") + " ", el("span", {class:"pill " + (cf.st === "commandee" ? "na" : cf.st === "soldee" ? "ok" : "bad"), text:st})),
      el("div", {class:"enl-d", text:"Commandée le " + dmy(cf.d) + (cf.prev ? " · réception prévue " + dmy(cf.prev) : "") + (cf.u ? " · par " + cf.u : "")}));
    var t = el("table", {class:"stk"}), tb = el("tbody");
    t.appendChild(el("thead", null, el("tr", null, el("th", {class:"l", text:"Article"}), el("th", {text:"Commandé"}), el("th", {text:"Reçu"}), el("th", {text:"Reliquat"}))));
    (cf.lignes || []).forEach(function(l){ var cn = cone(l.ref); tb.appendChild(el("tr", null, ligneArt(l.ref, cn ? "cônes de " + fmt(cn, 0) + " " + uBase(l.ref) : artUnite(l.ref)), el("td", {text:qAchat(l.ref, l.q)}), el("td", {text:qAchat(l.ref, rec[l.ref] || 0)}), el("td", {class:"b", text:cf.st === "commandee" && rel[l.ref] ? qAchat(l.ref, rel[l.ref]) : ""}))); });
    t.appendChild(tb); box.appendChild(el("div", {class:"tw"}, t));
    box.appendChild(el("div", {class:"actions", style:"margin-top:6px"},
      el("button", {class:"btn small sec", text:"📄 Bon de commande (imprimer / PDF)", onclick:function(){ imprimerBonCommande(cf); }}),
      el("button", {class:"btn small sec", text:"📗 Bon de commande (Excel)", onclick:function(){ excelBonCommande(cf); }})));
    if (cf.st === "commandee") box.appendChild(el("div", {class:"actions", style:"margin-top:6px"},
      el("button", {class:"btn small", text:"Réceptionner", onclick:function(){ ui.stSec = "ent"; ui.stCf = cf.id; ui.stRq = {}; render(); }}),
      Object.keys(rec).length ? confirmBtn("Solder (reliquat abandonné)", "sec", function(){ commit(function(){ changerStatutCf(cf.id, "soldee"); }, "Commande soldée"); })
        : confirmBtn("Annuler la commande", "bad", function(){ commit(function(){ changerStatutCf(cf.id, "annulee"); }, "Commande annulée"); })));
    c2.appendChild(box);
  });
  v.appendChild(c2);
}
function isoPlus(iso, j){ var p = iso.split("-"), d = new Date(+p[0], +p[1] - 1, +p[2] + j); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
function stkArticles(v, E){
  var c0 = el("div", {class:"card"}, el("h2", {text:"Articles"}), el("div", {class:"row", style:"margin:6px 0"}, el("label", {text:"Famille"}, filtreFamille())));
  var nbMv = {}; mvListe().forEach(function(m){ nbMv[m.ref] = (nbMv[m.ref] || 0) + 1; });
  var refs = Object.keys(S.mat).filter(function(r){ return !ui.stFam || S.mat[r][1] === ui.stFam; }).sort(function(a, b){ var fa = FAMILLES.indexOf(S.mat[a][1]), fb = FAMILLES.indexOf(S.mat[b][1]); return fa - fb || (S.mat[a][0] < S.mat[b][0] ? -1 : 1); });
  var tbs = {};
  refs.forEach(function(r){
    var m = S.mat[r], sp = S.sp[r] || {}, f = FAMILLES.indexOf(m[1]) < 0 ? "?" : m[1];
    if (!tbs[f]){ var t0 = el("table", {class:"stk"}); t0.appendChild(el("thead", null, el("tr", null, el("th", {class:"l", text:"Article"}), el("th", {text:"Unité"}), el("th", {text:"Seuil"}), el("th", {class:"l", text:"Fournisseur"}), el("th")))); tbs[f] = {t:t0, tb:el("tbody"), n:0}; t0.appendChild(tbs[f].tb); }
    var tb = tbs[f].tb; tbs[f].n++;
    tb.appendChild(el("tr", null, ligneArt(r, [sp.cond ? (r.indexOf("FIL-") === 0 ? "cône " : "cond. ") + fmt(sp.cond, 0) + " " + m[2] : "", sp.empl ? "empl. " + sp.empl : ""].filter(Boolean).join(" · ")), el("td", {text:m[2]}), el("td", {text:sp.seuil ? fmt(sp.seuil, artDec(r, sp.seuil)) : ""}), el("td", {class:"l", text:sp.fourn || ""}),
      el("td", null, el("button", {class:"btn small sec", text:"Modifier", onclick:function(){ ui.stEdit = r; render(true); setTimeout(function(){ var f = document.getElementById("stk-edit"); if (f) f.scrollIntoView({block:"start"}); }, 30); }}))));
  });
  famillesPresentes(Object.keys(tbs).map(function(f){ return f === "?" ? "_" : f; })).forEach(function(f){ if (tbs[f]) c0.appendChild(famBloc(f, tbs[f].n, tbs[f].t)); });
  c0.appendChild(el("div", {class:"actions", style:"margin-top:8px"}, el("button", {class:"btn small", text:"+ Nouvel article", onclick:function(){ ui.stEdit = "+"; render(true); setTimeout(function(){ var f = document.getElementById("stk-edit"); if (f) f.scrollIntoView({block:"start"}); }, 30); }})));
  v.appendChild(c0);
  if (ui.stEdit){
    var neuf = ui.stEdit === "+", r0 = neuf ? "" : ui.stEdit, m0 = neuf ? ["", "Accessoire", "pièce"] : S.mat[r0] || ["", "", ""], sp0 = neuf ? {} : (S.sp[r0] || {});
    var f = el("div", {class:"card", id:"stk-edit"}, el("h2", {text:neuf ? "Nouvel article" : "Modifier " + r0}));
    var iRef = el("input", {type:"text", value:r0, placeholder:"ex. ACC-BOUCLE-M-NOIR"}); if (!neuf) iRef.disabled = true;
    var iDes = el("input", {type:"text", value:m0[0]}), iFam = sel(FAMILLES.map(function(x){ return [x, x]; }), m0[1] || "Accessoire");
    var iU = el("input", {type:"text", value:m0[2], placeholder:"m, kg, pièce, rouleau…"}); if (!neuf && nbMv[r0]){ iU.disabled = true; iU.title = "Unité figée : l'article a déjà des mouvements"; }
    var iS = el("input", {type:"number", inputmode:"decimal", step:"0.01", value:sp0.seuil || ""}), iF = el("input", {type:"text", value:sp0.fourn || ""}), iE = el("input", {type:"text", value:sp0.empl || ""});
    var iC = el("input", {type:"number", inputmode:"decimal", step:"0.01", value:sp0.cond || "", placeholder:"ex. 50 (m par rouleau)"}), iD = el("input", {type:"number", inputmode:"numeric", value:sp0.delai || "", placeholder:"jours"});
    var iProp = sel([["", "—"]].concat(PROPRIETAIRES.map(function(x){ return [x, x]; })), sp0.prop || "");
    var idEdit = r0 || "+", iP = famCheckboxes(idEdit, "ed-fam-");
    var iCv = el("input", {type:"checkbox"}); iCv.checked = !!sp0.clientVisible;
    var dlSf = el("datalist", {id:"dl-sfam"}); sortedUnique(SFAM_ORDRE.concat(Object.keys(S.sp).map(function(r){ return (S.sp[r] || {}).sfam; }).filter(Boolean))).forEach(function(x){ dlSf.appendChild(el("option", {value:x})); });
    var iSf = el("input", {type:"text", value:sp0.sfam || "", placeholder:(neuf ? "" : "automatique : " + sfamDefaut(r0)), list:"dl-sfam"});
    f.appendChild(el("div", {class:"row"}, el("label", {text:"Référence"}, iRef), el("label", {text:"Famille"}, iFam)));
    f.appendChild(el("div", {class:"row", style:"margin-top:6px"}, el("label", {text:"Désignation"}, iDes)));
    f.appendChild(el("div", {class:"row", style:"margin-top:6px"}, el("label", {text:"Unité de stock"}, iU), el("label", {text:"Seuil minimum"}, iS)));
    f.appendChild(el("div", {class:"row", style:"margin-top:6px"}, el("label", {text:"Fournisseur"}, iF), el("label", {text:"Délai (jours)"}, iD)));
    f.appendChild(el("div", {class:"row", style:"margin-top:6px"}, el("label", {text:"Emplacement"}, iE), el("label", {text:"Conditionnement"}, iC)));
    f.appendChild(el("div", {class:"row", style:"margin-top:6px"}, el("label", {text:"Propriétaire"}, iProp), el("label", {text:"Sous-famille (ex. Tissu bistrech, Attaches)"}, iSf, dlSf)));
    f.appendChild(el("div", {class:"row", style:"margin-top:6px"}, el("label", {text:"Familles produit (PERCKO, plusieurs possibles)"}, iP)));
    f.appendChild(el("div", {class:"row", style:"margin-top:6px"}, el("label", {style:"display:flex;align-items:center;gap:6px"}, iCv, el("span", {text:"Visible dans l'état envoyé au client PERCKO (toujours le cas si Propriétaire = PERCKO)"}))));
    if (!neuf && nbMv[r0]) f.appendChild(el("p", {class:"mut", style:"font-size:12px", text:"L'unité ne peut plus changer : l'article a déjà " + nbMv[r0] + " mouvement(s)."}));
    f.appendChild(el("div", {class:"actions", style:"margin-top:8px"}, el("button", {class:"btn sec", text:"Fermer", onclick:function(){ ui.stEdit = null; render(true); }}),
      el("button", {class:"btn", text:"✔ Enregistrer l'article", onclick:function(){
        commit(function(){
          var ref = neuf ? slugRef(iRef.value) : r0;
          if (!ref) throw new Error("Référence obligatoire.");
          if (neuf && S.mat[ref]) throw new Error("La référence " + ref + " existe déjà.");
          var des = cleanTxt(iDes.value), u = cleanTxt(iU.value);
          if (!des) throw new Error("Désignation obligatoire."); if (!u) throw new Error("Unité obligatoire.");
          if (!neuf && nbMv[ref] && u !== S.mat[ref][2]) throw new Error("Unité figée (mouvements existants).");
          if (lectureSeule()) throw new Error("Lecture seule.");
          var old = S.mat[ref] || [], rec = [des, iFam.value, u]; if (old[3]) rec.push(old[3]);
          /* on garde les champs saisis dans Gestion de stock (réf. fournisseur, maximum, prix, caractéristiques…) */
          var sp = Object.assign(JSON.parse(JSON.stringify(S.sp[ref] || {})), {seuil:numStk(iS.value) || 0, fourn:cleanTxt(iF.value), empl:cleanTxt(iE.value), cond:numStk(iC.value) || 0, delai:Math.round(numStk(iD.value)) || 0, prop:iProp.value || "", sfam:cleanTxt(iSf.value), pfam:famCheckboxesValeurs(idEdit, "ed-fam-"), clientVisible:!!iCv.checked});
          Object.keys(sp).forEach(function(k){ if (!sp[k] || (Array.isArray(sp[k]) && !sp[k].length)) delete sp[k]; });
          if (!neuf && (sp.prop || "") !== ((S.sp[ref] || {}).prop || "")) throw new Error("Le propriétaire se change dans la fiche article de la Gestion de stock (motif obligatoire).");
          matEcrire(ref, rec); if (JSON.stringify(sp) !== JSON.stringify(S.sp[ref] || {})) spEcrire(ref, Object.keys(sp).length ? sp : null);
          ui.stEdit = null;
        }, "Article enregistré");
      }})));
    v.appendChild(f);
  }
}
function stkMouvements(v, E){
  var c = el("div", {class:"card"}, el("h2", {text:"Mouvements"}));
  var all = mvListe().sort(function(a, b){ return a.d < b.d ? 1 : a.d > b.d ? -1 : (b.ts || 0) - (a.ts || 0); });
  var fl = ui.stF || (ui.stF = {});
  function s(opts, k, lbl){ var x = sel([["", lbl]].concat(opts), fl[k] || ""); x.addEventListener("change", function(){ fl[k] = x.value; ui.stTout = false; render(true); }); return x; }
  c.appendChild(el("div", {class:"row", style:"margin:6px 0"},
    el("label", {text:"Article"}, s(sortedUnique(all.map(function(m){ return m.ref; })).map(function(r){ return [r, artNom(r)]; }), "ref", "Tous")),
    el("label", {text:"Commande"}, s(sortedUnique(all.map(function(m){ return m.lot; }).filter(Boolean)).map(function(x){ return [x, x]; }), "lot", "Toutes")),
    el("label", {text:"Type"}, s(Object.keys(MV_TYPES).map(function(k){ return [k, MV_TYPES[k]]; }), "t", "Tous"))));
  var du = el("input", {type:"date", value:fl.du || ""}), au = el("input", {type:"date", value:fl.au || ""});
  du.addEventListener("change", function(){ fl.du = du.value; render(true); }); au.addEventListener("change", function(){ fl.au = au.value; render(true); });
  c.appendChild(el("div", {class:"row", style:"margin:0 0 6px"}, el("label", {text:"Du"}, du), el("label", {text:"Au"}, au)));
  var mv = all.filter(function(m){ return (!fl.ref || m.ref === fl.ref) && (!fl.lot || m.lot === fl.lot) && (!fl.t || m.t === fl.t) && (!fl.du || m.d >= fl.du) && (!fl.au || m.d <= fl.au); });
  if (!mv.length) c.appendChild(el("p", {class:"mut", text:"Aucun mouvement."}));
  else {
    var t = el("table", {class:"stk enl"}), tb = el("tbody"), lim = ui.stTout ? mv.length : 40;
    t.appendChild(el("thead", null, el("tr", null, el("th", {class:"l", text:"Mouvement"}), el("th", {text:"Qté"}), el("th"))));
    mv.slice(0, lim).forEach(function(m){
      var ann = mvAnnule(m.id), eff = mvEffet(m);
      tb.appendChild(el("tr", {class:ann || m.corr ? "barre" : ""}, el("td", {class:"l"}, el("b", {text:artNom(m.ref)}),
          el("div", {class:"enl-d", text:dmy(m.d) + " · " + mvLibelle(m) + (m.doc ? " · " + m.doc : "") + (m.motif ? " · " + m.motif : "") + (m.u ? " · " + m.u : "") + (ann ? " · annulé" : "")})),
        el("td", {class:"b" + (eff < 0 ? " neg" : ""), text:(eff >= 0 ? "+" : "−") + fq(m.ref, Math.abs(eff))}),
        el("td", null, ann || m.corr ? null : el("button", {class:"btn small sec", text:"Annuler", onclick:function(){ demanderAnnulation(m); }}))));
    });
    t.appendChild(tb); c.appendChild(el("div", {class:"tw"}, t));
    if (mv.length > lim) c.appendChild(el("button", {class:"btn small sec", style:"margin-top:8px", text:"Tout afficher (" + mv.length + ")", onclick:function(){ ui.stTout = true; render(true); }}));
  }
  c.appendChild(el("p", {class:"mut", style:"margin:8px 0 0;font-size:12px", text:"Un mouvement ne s'efface jamais : « Annuler » ajoute une écriture inverse, visible dans l'historique."}));
  c.appendChild(el("div", {class:"actions", style:"margin-top:8px"}, el("button", {class:"btn small sec", text:"📗 Stock et mouvements (Excel)", onclick:function(){ exportStock(E); }})));
  v.appendChild(c);
}
/* fiche stock d'une famille (Excel / PDF) : bandeau et entêtes aux couleurs de la famille */
function ficheStockGrid(f, arts){
  var c = famCoul(f), g = {cols:[31, 38, 7, 10, 10, 10, 10, 10, 8, 16, 12], rows:[], merges:[], landscape:true, onePage:true}, n = 11;
  var T = {b:1, sz:13, fg:"FFFFFF", bg:c[0], al:"l", bd:"t"}, H = {b:1, sz:10, fg:c[0], bg:c[1], al:"c", wrap:1, bd:"m"};
  gset(g, 0, 0, "FICHE STOCK — " + (FAM_PLUR[f] || f).toUpperCase(), T); for (var k = 1; k < n; k++) gset(g, 0, k, "", T); gmerge(g, 0, 0, 0, 7);
  gset(g, 0, 8, "au " + dmy(today()) + "/" + today().slice(0, 4).slice(2), {b:1, sz:10, fg:"FFFFFF", bg:c[0], al:"r", bd:"t"}); gmerge(g, 0, 8, 0, 10); g.rows[0].h = 24;
  ["Référence", "Désignation", "Unité", "Physique", "Réservé", "Disponible", "Attendu", "Manque", "Seuil", "Fournisseur", "Emplacement"].forEach(function(h, i){ gset(g, 1, i, h, H); });
  g.rows[1].h = 28; g.sticky = 2;
  arts.forEach(function(a, i){
    var r = 2 + i, z = i % 2 ? {bg:"FAFAFA"} : {}, sp = S.sp[a.ref] || {};
    function st(o){ var x = {sz:10, al:"c", bd:"t"}; Object.keys(z).forEach(function(k){ x[k] = z[k]; }); Object.keys(o || {}).forEach(function(k){ x[k] = o[k]; }); return x; }
    gset(g, r, 0, a.ref, st({al:"l"})); gset(g, r, 1, a.des, st({al:"l", wrap:1})); gset(g, r, 2, a.u, st());
    gset(g, r, 3, roundv(a.phys), st({b:1, fg:a.phys < 0 ? "C00000" : "000000"})); gset(g, r, 4, a.res ? roundv(a.res) : "", st());
    gset(g, r, 5, roundv(a.dispo), st({b:1, fg:a.dispo < 0 ? "C00000" : "000000"})); gset(g, r, 6, a.att ? roundv(a.att) : "", st());
    gset(g, r, 7, a.manque ? roundv(a.manque) : "", st({b:1, fg:"C00000", bg:a.manque ? "F8D7D7" : z.bg})); gset(g, r, 8, a.seuil || "", st({bg:a.sousSeuil ? "FFF2CC" : z.bg}));
    gset(g, r, 9, a.fourn || "", st({al:"l"})); gset(g, r, 10, sp.empl || "", st({al:"l"}));
    g.rows[r].h = a.des.length > 40 || a.ref.length > 29 ? 28 : 16;
  });
  return g;
}
function fichesStock(E){
  var tous = E.arts.filter(function(a){ return S.mat[a.ref] || a.phys || a.res || a.att; });
  return famillesPresentes(tous.map(function(a){ return a.fam; })).map(function(f){ return {f:f, grid:ficheStockGrid(f, tous.filter(function(a){ return (FAMILLES.indexOf(a.fam) < 0 ? "?" : a.fam) === f; }))}; });
}
function exportStockPdf(E){ saveFile("Fiche_stock_TEK-TREND_" + today().replace(/-/g, "") + ".pdf", pdfBuild(fichesStock(E || etatStock()).map(function(x){ return x.grid; }))); }
function grilleSimple(rows, cols){
  var n = cols.length; rows.forEach(function(r){ n = Math.max(n, r.length); });
  var g = {cols:[], rows:[], merges:[]}; for (var k = 0; k < n; k++) g.cols.push(cols[k] || 14);
  rows.forEach(function(row, i){ var cells = []; row.forEach(function(v, ci){ cells[ci] = {v:v, st:i ? ((v === "" || v === null || v === undefined) ? {sz:10} : {sz:10, bd:"t"}) : {sz:10, b:1, fg:"FFFFFF", bg:"0B2C4D", al:"c", bd:"t"}}; }); g.rows.push({h:15, cells:cells}); });
  return g;
}
function exportStock(E){
  E = E || etatStock();
  var r2r = [["Date", "Mouvement", "Commande", "Étape", "Référence", "Article", "Unité", "Quantité", "Document", "Motif", "Utilisateur"]];
  mvListe().sort(function(a, b){ return a.d < b.d ? -1 : a.d > b.d ? 1 : (a.ts || 0) - (b.ts || 0); }).forEach(function(m){
    r2r.push([dmy(m.d), (m.corr ? "Annulation " : "") + MV_TYPES[m.t], m.lot || "", m.et ? etapeNom(m.et) : "", m.ref, artNom(m.ref), artUnite(m.ref), mvEffet(m), m.doc || "", m.motif || "", m.u || ""]);
  });
  var r3 = [["N°", "Fournisseur", "Date", "Réception prévue", "Statut", "Référence", "Article", "Commandé", "Reçu", "Reliquat"]];
  cfListe().forEach(function(cf){ var rec = cfRecu(cf), rel = cfReliquats(cf); (cf.lignes || []).forEach(function(l){ r3.push([cf.num, cf.fourn, dmy(cf.d), cf.prev ? dmy(cf.prev) : "", cf.st, l.ref, artNom(l.ref), l.q, rec[l.ref] || 0, cf.st === "commandee" ? (rel[l.ref] || 0) : 0]); }); });
  var sheets = fichesStock(E).map(function(x, i){ return {name:FAM_PLUR[x.f] || x.f, grid:x.grid, first:i === 0}; });
  sheets.push({name:"Mouvements", grid:grilleSimple(r2r, [10, 18, 13, 20, 22, 30, 8, 11, 14, 30, 14])}, {name:"Achats", grid:grilleSimple(r3, [13, 18, 10, 12, 11, 22, 30, 11, 11, 11])});
  saveFile("Fiche_stock_TEK-TREND_" + today().replace(/-/g, "") + ".xlsx", xlsxBuild(sheets));
}

/* ---------- État de stock envoyé au client PERCKO après chaque commande coupée ----------
   Une seule liste, classée par famille produit (Sous-vêtements / Brassière / Exosquelette),
   une colonne « Famille » fusionnée verticalement à gauche de chaque bloc (un article coché dans
   plusieurs familles apparaît dans chacune). Inclut tous les articles PERCKO, plus les articles
   TEK-TREND cochés « visible client » (packs, élastique, boutons pression…) — réglage fait une
   fois dans Stock › Affectation ou sur l'article, qui reste pour les prochains envois tant qu'il
   n'est pas changé.
   Colonnes : Famille, Référence, Désignation, Unité, Fournisseur, Seuil, Physique, En commande, Disponible.
     - Physique = quantité réellement en stock (comptée via les mouvements / l'import de la fiche de stock).
     - En commande = quantité déjà commandée au fournisseur, pas encore reçue.
     - Disponible = Physique − Réservé (réservé par les commandes PERCKO validées, non encore sorties) :
       c'est la quantité qui reste une fois toutes les commandes en cours déduites.
   Pour le PDF (qui peut répartir un même bloc de famille sur plusieurs pages), le libellé de famille
   est répété sur chaque ligne plutôt que fusionné, pour qu'il reste toujours visible ; pour l'Excel
   (pas de pagination), la cellule est une vraie fusion verticale sur tout le bloc. */
var ETAT_CLIENT_COLS = ["Famille", "Sous-famille", "Référence", "Désignation", "Unité", "Fournisseur", "Seuil", "Physique", "En commande", "Disponible"];
function fichesClientGroupes(E){
  var tous = E.arts.filter(function(a){ return clientInclus(a.ref); });
  return PERCKO_FAMILLES.concat(["?"]).map(function(f){
    var list = (f === "?" ? tous.filter(function(a){ return !pfamArr(a.ref).length; }) : tous.filter(function(a){ return pfamArr(a.ref).indexOf(f) >= 0; }));
    return {f:f, list:list.sort(triSfam)};
  }).filter(function(x){ return x.list.length; });
}
function ficheClientGridUnique(E, repeterFamille){
  var groupes = fichesClientGroupes(E);
  if (!groupes.length) return null;
  var cols = [15, 17, 22, 34, 7, 16, 8, 9, 11, 11], n = cols.length;
  var g = {cols:cols, rows:[], merges:[], landscape:true, onePage:true};
  var TBG = "0B2C4D";
  var T = {b:1, sz:13, fg:"FFFFFF", bg:TBG, al:"l", bd:"t"};
  for (var k = 0; k < n - 2; k++) gset(g, 0, k, k === 0 ? "ÉTAT DE STOCK PERCKO" : "", T); gmerge(g, 0, 0, 0, n - 3);
  gset(g, 0, n - 2, "au " + dmy(today()), {b:1, sz:10, fg:"FFFFFF", bg:TBG, al:"r", bd:"t"}); gset(g, 0, n - 1, "", {b:1, sz:10, fg:"FFFFFF", bg:TBG, al:"r", bd:"t"}); gmerge(g, 0, n - 2, 0, n - 1);
  g.rows[0].h = 24;
  var H = {b:1, sz:10, fg:"FFFFFF", bg:"17959F", al:"c", wrap:1, bd:"m"};
  ETAT_CLIENT_COLS.forEach(function(h, i){ gset(g, 1, i, h, H); });
  g.rows[1].h = 30; g.sticky = 2;
  var r = 2;
  groupes.forEach(function(grp){
    var c = PFAM_COUL[grp.f] || PFAM_COUL["?"], startR = r, sfR = r, sfPrec = null;
    grp.list.forEach(function(a, i){
      var sf = sfamDe(a.ref), nouv = sf !== sfPrec;
      if (nouv && !repeterFamille && sfPrec !== null && r - 1 > sfR) gmerge(g, sfR, 1, r - 1, 1);
      if (nouv){ sfR = r; sfPrec = sf; }
      var z = i % 2 ? {bg:"FAFAFA"} : {};
      function st(o){ var x = {sz:10, al:"c", bd:"t"}; Object.keys(z).forEach(function(k){ x[k] = z[k]; }); Object.keys(o || {}).forEach(function(k){ x[k] = o[k]; }); return x; }
      var famSt = {sz:10, b:1, al:"c", fg:"FFFFFF", bg:c[0], bd:"m", wrap:1};
      gset(g, r, 0, (repeterFamille || i === 0) ? (grp.f === "?" ? "Non classé" : grp.f) : "", famSt);
      gset(g, r, 1, (repeterFamille || nouv) ? sf : "", {sz:10, b:1, al:"c", fg:c[0], bg:c[1], bd:"m", wrap:1});
      gset(g, r, 2, a.ref, st({al:"l"})); gset(g, r, 3, a.des, st({al:"l", wrap:1})); gset(g, r, 4, a.u, st());
      gset(g, r, 5, a.fourn || "", st({al:"l"})); gset(g, r, 6, a.seuil || "", st());
      gset(g, r, 7, roundv(a.phys), st({b:1, fg:a.phys < 0 ? "C00000" : "000000"}));
      gset(g, r, 8, a.att ? roundv(a.att) : "", st());
      gset(g, r, 9, roundv(a.dispo), st({b:1, fg:a.dispo < 0 ? "C00000" : "000000"}));
      g.rows[r].h = a.des.length > 40 || a.ref.length > 29 ? 28 : 16;
      r++;
    });
    if (!repeterFamille && r - 1 > sfR) gmerge(g, sfR, 1, r - 1, 1);
    if (!repeterFamille && r - 1 > startR) gmerge(g, startR, 0, r - 1, 0);
  });
  return g;
}
function exportFicheClientPercko(E){
  var g = ficheClientGridUnique(E || etatStock(), false);
  if (!g){ toast("Aucun article à inclure (voir Stock › Affectation)."); return; }
  saveFile("Etat_stock_PERCKO_" + today().replace(/-/g, "") + ".xlsx", xlsxBuild([{name:"État PERCKO", grid:g, first:true}]));
}
function exportFicheClientPerckoPdf(E){
  var g = ficheClientGridUnique(E || etatStock(), true);
  if (!g){ toast("Aucun article à inclure (voir Stock › Affectation)."); return; }
  saveFile("Etat_stock_PERCKO_" + today().replace(/-/g, "") + ".pdf", pdfBuild([g]));
}

/* ---------- fiche de consommation de l'exosquelette (22/11/2026, modèle « Consommation unitaire matière exosquelette »)
   Consommation par pièce = nomenclature (Réglages) ; besoin = pièces à produire (commande + marge) × consommation ;
   réel = sorties du magasin pour la commande. Emballage : 6 pièces par carton, 8 kg brut le carton. ---------- */
var EXO_FICHE = [
  ["Boucle", [["ACC-BOUCLE-4813", "Boucle fixe retour tenseur baudrier", "4813 - Wide Mouth sliplok 25 black", "pc"],
    ["ACC-BOUCLE-W670", "Boucle réglage armement tenseur épaule", "W670 - Auto Spring Cam 25 black", "pc"],
    ["ACC-BOUCLE-7169AT", "Boucle sac à dos", "7169-AT - Single Bar Duckbill 25 black", "pc"],
    ["ACC-BOUCLE-W550-M", "Boucle acétale baudrier mâle", "W550 Champion 25 (M) black", "pc"],
    ["ACC-BOUCLE-W552-F", "Boucle acétale baudrier femelle", "W552 Dual Champion 25 (F) black", "pc"]]],
  ["Élastique + sangle", [["ACC-SANGLE-5825", "Sangle principale", "5825 largeur 25 couleur 920 tirant rigide", "ML"],
    ["ACC-ELASTIQUE-5572", "Élastique tenseurs", "5572 U99 largeur 25 sangle élastique", "ML"],
    ["ACC-AGRIPPANT-6944", "Élastique attache boucle baudrier", "6944 largeur 50 couleur 920 bande agrippante", "ML"],
    ["ACC-BORDURE-6478", "Bordage filet", "6478 largeur 25 couleur 920 bordure pliante", "ML"],
    ["ACC-BORDAGE-FRECCIATINO", "Bordage", "NR FRECCIATINO PEC, with 25mm black", "ML"]]],
  ["Matière principale", [["TIS-MOUSSE-CAREFOAM43", "Mousse", "CAREFOAM 43 NOIR - 2200×1100×5 MM SHORE 43 NOIR", "Pan"],
    ["TIS-FILET-SPIDER", "Filet", "Spider", "ML"],
    ["TIS-3D-RED-VISEU", "3D", "Red Viseu - Laize 150cm", "ML"],
    ["TIS-MAILLE-PVC-REGILLA6", "Maille PVC", "Regilla 6 - Laize 150cm", "ML"]]],
  ["Emballage", [["PAC-SAC-LAVAGE", "Sac de lavage", "", "pc"], ["PAC-PACK-EXOSQUELETTE", "Pack exosquelette", "", "pc"]]]
];
function ficheExoDonnees(lot){
  var lignes = S.lines.filter(function(l){ return l.lot === lot && estExo(l); }), cmd = 0, prod = 0, cons = {}, besoin = {};   /* sans les brassières (15/12/2026) */
  lignes.forEach(function(l){
    var c = cutQty(l.qty, l.model, l.lot); cmd += l.qty; prod += c;
    bomLignes(l.lib, l.size).forEach(function(b){ if (!(b.ref in cons)) cons[b.ref] = b.q; besoin[b.ref] = (besoin[b.ref] || 0) + c * b.q; });
  });
  var reel = stockDispo() ? sortiesLot(lot) : null, vus = {}, groupes = EXO_FICHE.map(function(G){
    return {nom:G[0], rows:G[1].map(function(x){ vus[x[0]] = 1; return {ref:x[0], des:x[1], four:x[2], u:x[3], cu:x[0] in cons ? cons[x[0]] : 0, besoin:r2(besoin[x[0]] || 0), reel:reel ? r2((reel[x[0]] || {}).tot || 0) : null}; })};
  });
  /* matières ajoutées plus tard à la nomenclature de l'exosquelette */
  var autres = Object.keys(cons).filter(function(r){ return !vus[r]; }).map(function(r){ return {ref:r, des:artNom(r), four:"", u:artUnite(r), cu:cons[r], besoin:r2(besoin[r] || 0), reel:reel ? r2((reel[r] || {}).tot || 0) : null}; });
  if (autres.length) groupes.push({nom:"Autres", rows:autres});
  return {cmd:cmd, prod:prod, cartons:Math.ceil(prod / 6), groupes:groupes, reel:!!reel};
}
function ficheExoGrid(lot){
  var D = ficheExoDonnees(lot), g = {cols:[16, 34, 40, 7, 10, 12, 12, 10], rows:[], merges:[], landscape:true, plein:true, onePage:true};
  var T = {b:1, sz:15, fg:"1F3864", al:"c"}, H = {b:1, sz:10, fg:"C00000", al:"c", wrap:1, bd:"m"}, C = {sz:10, al:"c", bd:"t"}, L = {sz:10, al:"l", bd:"t"}, LB = {b:1, sz:10, al:"l", bd:"t"}, V = {b:1, sz:10, fg:"2F75B5", al:"c", bd:"t"};
  gset(g, 0, 0, "Consommation unitaire matière exosquelette", T); for (var k = 1; k < 8; k++) gset(g, 0, k, "", T); gmerge(g, 0, 0, 0, 7); g.rows[0].h = 26;
  gset(g, 1, 0, "Commande " + lot + " · " + fmt(D.cmd) + " pièce(s) commandée(s) · " + fmt(D.prod) + " à produire (avec marge) · " + fmt(D.cartons) + " carton(s) de 6 pièces, " + fmt(D.cartons * 8) + " kg brut environ", {sz:10, al:"l"}); gmerge(g, 1, 0, 1, 7);
  gset(g, 2, 0, "Besoin = pièces à produire × consommation unitaire" + (D.reel ? " · Sorti = sorties du magasin pour la commande" : ""), {sz:9, al:"l", fg:"666666"}); gmerge(g, 2, 0, 2, 7);
  ["", "Descriptif", "Réf. fournisseur", "Unité", "Cons. unit.", "Besoin commande", "Sorti magasin", "Écart"].forEach(function(h, i){ gset(g, 3, i, h, H); }); g.rows[3].h = 26; g.sticky = 4;
  var r = 4;
  D.groupes.forEach(function(G){
    var r0 = r;
    G.rows.forEach(function(x){
      gset(g, r, 0, r === r0 ? G.nom : "", {b:1, sz:10, al:"c", bd:"t", wrap:1});
      gset(g, r, 1, x.des, LB); gset(g, r, 2, x.four, L); gset(g, r, 3, x.u, C); gset(g, r, 4, roundv(x.cu), V);
      gset(g, r, 5, roundv(x.besoin), {b:1, sz:11, al:"c", bd:"t"});
      gset(g, r, 6, x.reel === null ? "" : roundv(x.reel), {b:1, sz:11, al:"c", bd:"t"});
      var ec = x.reel === null ? null : r2(x.reel - x.besoin);
      gset(g, r, 7, ec === null || !x.reel ? "" : roundv(ec), {b:1, sz:11, al:"c", bd:"t", fg:ec > 0 ? "C00000" : ec < 0 ? "00B050" : "000000"});
      g.rows[r].h = 16; r++;
    });
    if (r - r0 > 1) gmerge(g, r0, 0, r - 1, 0);
  });
  gset(g, r, 0, "Carton", {b:1, sz:10, al:"c", bd:"t"}); gset(g, r, 1, "Carton d'expédition (6 pièces, 8 kg brut)", LB); gset(g, r, 2, "", L); gset(g, r, 3, "pc", C); gset(g, r, 4, "1/6", V);
  gset(g, r, 5, D.cartons, {b:1, sz:11, al:"c", bd:"t"}); gset(g, r, 6, "", C); gset(g, r, 7, "", C); g.rows[r].h = 16;
  return g;
}

/* ---------- brassières (22/11/2026) : coupe chez MMGT, puis tout chez TEK-TREND ----------
   Tissu : 0,6 m au total par pièce (la fiche de coupe MMGT garde sa consommation par modèle).
   Mise à jour unique de la nomenclature des matières d'après la fiche « Consommation unitaire » du 22/11/2026 :
   laminette 10 kg pour 3600 à 3700 pièces (0,00274 kg/pc) ; coques Santoul T54 et T56 à la place des -130 et -140. */
var BRA_TISSU = "TIS-RENEW-CULT-NOIR", BRA_TISSU_PC = 0.6;
var BRA_COQUES = {"BRASSIÈRE A-B":{S:"80", M:"90", L:"100", XL:"110", XXL:"120"}, "BRASSIÈRE C-D":{S:"90", M:"100", L:"110", XL:"120", XXL:"T54"},
  "BRASSIÈRE E-F":{S:"100", M:"110", L:"120", XL:"T54", XXL:"T56"}, "BRASSIÈRE G-H":{S:"110", M:"120", L:"T54", XL:"T56", XXL:"T56"}};
function refCoque(c){ return /^T/.test(c) ? "ACC-COQUES-SANTOUL-" + c : "ACC-COQUES-P152SQ10-" + c; }
function majBrassiere(){
  S.ajouts = S.ajouts || {};
  if (S.ajouts.brassiere20261122 || VUE === "gadh" || lectureSeule() || !S.bom) return false;
  S.mat = S.mat || {};
  ["T54", "T56"].forEach(function(t){ if (!S.mat[refCoque(t)]) S.mat[refCoque(t)] = ["Coques Santoul " + t + " (1 pc = 1 paire)", "Accessoire", "pièce"]; });
  var n = 0;
  Object.keys(BRA_COQUES).forEach(function(lib){
    var B = S.bom[lib]; if (!B) return;
    B.forEach(function(b){
      if (b[0] === "ACC-LAMINETTE-GOMME-0-5-6MM-S004" && b[2] !== 0.00274){ b[2] = 0.00274; n++; }
      if (/^ACC-COQUES-/.test(b[0]) && BRA_COQUES[lib][b[1]]){ var r = refCoque(BRA_COQUES[lib][b[1]]); if (b[0] !== r){ b[0] = r; n++; } }
    });
  });
  S.ajouts.brassiere20261122 = today();
  if (n) bomJournal("Brassières (fiche du 22/11/2026) : laminette 0,00274 kg par pièce, coques Santoul T54 / T56 (" + n + " ligne(s) modifiée(s))");
  return true;
}
function ficheBraDonnees(lot){
  var lignes = S.lines.filter(function(l){ return l.lot === lot && estBra(l); }), cmd = 0, prod = 0, parMod = {}, besoin = {}, ordre = [];
  lignes.forEach(function(l){
    var c = cutQty(l.qty, l.model, l.lot), m = String(l.lib).replace(/^BRASSI[EÈ]RE\s*/i, "") || l.lib; cmd += l.qty; prod += c;
    var pm = parMod[m] || (parMod[m] = {cmd:0, prod:0}); pm.cmd += l.qty; pm.prod += c;
    var tis = 0;
    bomLignes(l.lib, l.size).forEach(function(b){ var q = c * b.q; if (b.ref === BRA_TISSU) tis += q; if (!(b.ref in besoin)) ordre.push(b.ref); besoin[b.ref] = (besoin[b.ref] || 0) + q; });
    var tot = tis + (c ? c * braReste(bomLignes(l.lib, l.size), tis / c) : 0); if (tot > tis){ if (!(BRA_TISSU in besoin)) ordre.unshift(BRA_TISSU); besoin[BRA_TISSU] = (besoin[BRA_TISSU] || 0) + tot - tis; }
  });
  var reel = stockDispo() ? sortiesLot(lot) : null;
  var rows = ordre.map(function(r){ return {ref:r, des:artNom(r), u:artUnite(r), besoin:r2(besoin[r]), reel:reel ? r2((reel[r] || {}).tot || 0) : null}; });
  return {cmd:cmd, prod:prod, parMod:parMod, rows:rows, reel:!!reel};
}
function ficheBraGrid(lot){
  var D = ficheBraDonnees(lot), MOD = ["A-B", "C-D", "E-F", "G-H"], TZ = ["S", "M", "L", "XL", "XXL"];
  var g = {cols:[38, 9, 11, 11, 11, 11, 3, 30, 9, 12, 12, 10], rows:[], merges:[], landscape:true, plein:true, onePage:true};
  var T = {b:1, sz:15, fg:"1F3864", al:"c"}, H = {b:1, sz:10, fg:"C00000", al:"c", wrap:1, bd:"m"}, C = {sz:10, al:"c", bd:"t"}, L = {sz:10, al:"l", bd:"t"}, LB = {b:1, sz:10, al:"l", bd:"t"}, V = {sz:10, fg:"2F75B5", al:"c", bd:"t"};
  gset(g, 0, 0, "Consommation unitaire matière brassière", T); for (var k = 1; k < 12; k++) gset(g, 0, k, "", T); gmerge(g, 0, 0, 0, 11); g.rows[0].h = 26;
  gset(g, 1, 0, "Commande " + lot + " · " + fmt(D.cmd) + " pièce(s) commandée(s) · " + fmt(D.prod) + " à produire (avec marge) · " + MOD.filter(function(m){ return D.parMod[m]; }).map(function(m){ return m + " : " + fmt(D.parMod[m].prod); }).join(" · ") + " · coupe chez MMGT, assemblage et confection chez TEK-TREND", {sz:10, al:"l"}); gmerge(g, 1, 0, 1, 11);
  /* à gauche : consommation unitaire (comme la fiche) */
  ["Article", "Unité"].concat(MOD).forEach(function(h, i){ gset(g, 3, i, h, H); });
  ["Besoin de la commande", "Unité", "Besoin", "Sorti magasin", "Écart"].forEach(function(h, i){ gset(g, 3, 7 + i, h, H); }); g.rows[3].h = 22; g.sticky = 4;
  var r = 4;
  function bq(mod, size, ref){ var x = bomLignes("BRASSIÈRE " + mod, size).filter(function(b){ return b.ref === ref; })[0]; return x ? x.q : null; }
  function ligne(lab, u, vals, st){ gset(g, r, 0, lab, st || LB); gset(g, r, 1, u, C); vals.forEach(function(v, i){ gset(g, r, 2 + i, v === null || v === undefined ? "" : v, V); }); g.rows[r].h = 16; r++; }
  ligne("Renew Cult Noir (total par pièce)", "ML", MOD.map(function(m){ var L = bomLignes("BRASSIÈRE " + m, "M"), t = L.filter(function(b){ return b.ref === BRA_TISSU; }).reduce(function(s, b){ return s + b.q; }, 0); return L.length ? r5(t + braReste(L, t)) : BRA_TISSU_PC; }));
  ligne("Renew Cult Noir — coupe MMGT", "ML", MOD.map(function(m){ var q = bq(m, "M", BRA_TISSU); return q === null ? null : String(q).replace(".", ","); }), L);
  TZ.forEach(function(z, i){ ligne(i ? "" : "Agrafe (cm)", z, MOD.map(function(m){ var q = bq(m, z, "ACC-AGRAFE"); return q === null ? null : Math.round(q * 1000) / 10; })); });
  ligne("LAMINETTE GOMME 0,5*6MM S004", "kg", MOD.map(function(m){ var q = bq(m, "M", "ACC-LAMINETTE-GOMME-0-5-6MM-S004"); return q ? "10 kg / " + fmt(Math.round(10 / q / 10) * 10) + " pcs" : null; }));
  ligne("Attaches régleurs DH 821 doré", "pc", MOD.map(function(m){ return bq(m, "M", "ACC-ATTACHE-REGLEUR-DH821"); }));
  ligne("Bretelle (cm, les deux)", "cm", MOD.map(function(m){ var q = bq(m, "M", "ACC-BRETELLE-TC1276-22"); return q === null ? null : Math.round(q * 1000) / 10; }));
  var coques = {}; MOD.forEach(function(m){ TZ.forEach(function(z){ bomLignes("BRASSIÈRE " + m, z).forEach(function(b){ if (/^ACC-COQUES-/.test(b.ref) && normSize(b.sz) === z){ var c = coques[b.ref] || (coques[b.ref] = {}); (c[m] = c[m] || []).push(z); } }); }); });
  Object.keys(coques).sort(function(a, b){ function k(x){ var m = /-T?(\d+)$/.exec(x); return (/SANTOUL/.test(x) ? 1000 : 0) + (m ? +m[1] : 0); } return k(a) - k(b); })
    .forEach(function(ref){ ligne(artNom(ref).replace(/\s*\(1 pc = 1 paire\)/, ""), "paire", MOD.map(function(m){ return (coques[ref][m] || []).join("/") || null; }), L); });
  ligne("Pack brassière", "pc", MOD.map(function(m){ return bq(m, "M", "PAC-PACK-BRASSIERE"); }), L);
  /* à droite : besoin de la commande */
  D.rows.forEach(function(x, i){
    var rr = 4 + i; if (!g.rows[rr]) gset(g, rr, 0, "", null);
    gset(g, rr, 7, x.des, LB); gset(g, rr, 8, x.u, C); gset(g, rr, 9, roundv(x.besoin), {b:1, sz:11, al:"c", bd:"t"});
    gset(g, rr, 10, x.reel === null ? "" : roundv(x.reel), {b:1, sz:11, al:"c", bd:"t"});
    var ec = x.reel ? r2(x.reel - x.besoin) : null; gset(g, rr, 11, ec === null ? "" : roundv(ec), {b:1, sz:11, al:"c", bd:"t", fg:ec > 0 ? "C00000" : ec < 0 ? "00B050" : "000000"});
    if (!g.rows[rr].h) g.rows[rr].h = 16;
  });
  return g;
}

/* ---------- fiche « Consommation de toute la commande » (théorique et réel) ---------- */
function consoCommande(lot){
  var b = besoinsMatieres(lot), s = stockDispo() ? sortiesLot(lot) : {}, refs = sortedUnique(Object.keys(b).concat(Object.keys(s)));
  refs.sort(function(x, y){ var fx = FAMILLES.indexOf(art(x).fam), fy = FAMILLES.indexOf(art(y).fam); return (fx < 0 ? 9 : fx) - (fy < 0 ? 9 : fy) || (artNom(x) < artNom(y) ? -1 : 1); });
  return refs.map(function(r){ var x = b[r] || {tot:0}, re = (s[r] || {}).tot || 0; return {ref:r, des:artNom(r), fam:art(r).fam, u:artUnite(r), PROGES:x.PROGES || 0, MMGT:x.MMGT || 0, GADH:x.GADH || 0, CONF:x.CONF || 0, EMB:x.EMB || 0, theo:r2(x.tot), reel:r2(re), ecart:r2(re - x.tot)}; });
}
function ficheCommandeGrid(lot){
  var rows = consoCommande(lot), reel = stockDispo();
  var g = {cols:[11, 20, 32, 7, 11, 11, 11, 11, 11, 11, 11, 11], rows:[], merges:[], landscape:true, plein:true, onePage:true};
  var T = {b:1, sz:12, fg:"00B050", al:"c", bd:"m"}, H = {b:1, sz:10, fg:"C00000", al:"c", wrap:1, bd:"m"}, C = {sz:10, al:"c", bd:"t"}, L = {sz:10, al:"l", bd:"t"};
  gset(g, 0, 0, "Commande", T); gset(g, 0, 1, lot || "", T); gset(g, 0, 2, "Consommation de toute la commande (théorique et réel)", T);
  for (var k = 3; k < 12; k++) gset(g, 0, k, "", T); gmerge(g, 0, 2, 0, 11); g.rows[0].h = 20;
  gset(g, 1, 0, "Théorique = quantité à couper (commande + marge) × consommation de la nomenclature · Réel = sorties du magasin − retours" + (lotContient(lot, estBra) ? " · Brassière : tissu 0,6 m au total par pièce (coupe MMGT comprise)" : ""), {sz:9, al:"l"}); gmerge(g, 1, 0, 1, 11);
  var heads = ["Famille", "Référence", "Désignation", "Unité", "Coupe PROGES", "Coupe MMGT", "Assemblage GADH", "Confection", "Emballage", "Théorique", "Réel", "Écart"];
  heads.forEach(function(h, i){ gset(g, 3, i, h, H); }); g.rows[3].h = 28; g.sticky = 4;
  var r = 4, fam = "";
  rows.forEach(function(x){
    var fc = famCoul(x.fam), st = {b:1, sz:10, al:"l", bd:"t", fg:fc[0], bg:fc[1]}; fam = x.fam;
    gset(g, r, 0, FAM_PLUR[x.fam] || x.fam, st); gset(g, r, 1, x.ref, L); gset(g, r, 2, x.des, L); gset(g, r, 3, x.u, C);
    ["PROGES", "MMGT", "GADH", "CONF", "EMB"].forEach(function(e, i){ gset(g, r, 4 + i, x[e] ? roundv(x[e]) : "", C); });
    gset(g, r, 9, roundv(x.theo), {b:1, sz:11, al:"c", bd:"t"});
    gset(g, r, 10, reel ? roundv(x.reel) : "", {b:1, sz:11, al:"c", bd:"t"});
    gset(g, r, 11, reel && (x.reel || x.theo) ? roundv(x.ecart) : "", {b:1, sz:11, al:"c", bd:"t", fg:x.ecart > 0 ? "C00000" : x.ecart < 0 ? "00B050" : "000000"});
    g.rows[r].h = 16; r++;
  });
  if (!rows.length){ gset(g, r, 0, "Aucune consommation (références absentes de la nomenclature ?)", L); gmerge(g, r, 0, r, 11); r++; }
  g.isFiche = false; g.name = "COMMANDE"; g.lignes = rows;
  return g;
}
function vFicheCommande(v){
  var rows = consoCommande(ui.lot), reel = stockDispo();
  var card = el("div", {class:"card fabcard"}, el("h2", {text:"Consommation de toute la commande"}), el("div", {class:"mut", text:"Lot " + (ui.lot || "—") + " · tissus, colles et accessoires" + (reel ? " · théorique et réel" : "")}));
  var t = el("table", {class:"fabt"}), tb = el("tbody"), fam = "";
  t.appendChild(el("thead", null, el("tr", null, el("th", {class:"l", text:"Article"}), el("th", {text:"Théorique"}), reel ? el("th", {text:"Réel · écart", style:"min-width:78px"}) : null)));
  rows.forEach(function(x){
    if (x.fam !== fam){ fam = x.fam; tb.appendChild(el("tr", {class:"fam"}, el("td", {class:"l fam-c", style:famStyle(fam), colspan:reel ? "3" : "2", text:FAM_PLUR[fam] || fam}))); }
    var et = ETAPES_MAT.filter(function(e){ return x[e[0]]; }).map(function(e){ return e[1] + " " + fmt(x[e[0]], artDec(x.ref, x[e[0]])); }).join(" · ");
    tb.appendChild(el("tr", null, el("td", {class:"l"}, el("b", {text:x.des}), el("div", {class:"enl-d", text:x.u + (et ? " · " + et : "")})),
      el("td", {class:"b", text:fmt(x.theo, artDec(x.ref, x.theo))}),
      reel ? el("td", {class:"b"}, fmt(x.reel, artDec(x.ref, x.reel)), x.reel ? el("div", {class:"ecart " + (x.ecart > 0 ? "neg" : x.ecart < 0 ? "okc" : ""), text:x.ecart ? (x.ecart > 0 ? "+" : "") + fmt(x.ecart, artDec(x.ref, x.ecart)) : "= prévu"}) : null) : null));
  });
  if (!rows.length) tb.appendChild(el("tr", null, el("td", {class:"l", text:"Aucune consommation"}), el("td")));
  t.appendChild(tb); card.appendChild(el("div", {class:"tw"}, t));
  card.appendChild(el("p", {class:"mut", style:"margin:8px 0 0;font-size:12px", text:"Théorique = quantité à couper (commande + marge) × nomenclature. Réel = sorties du magasin − retours (onglet Stock). Écart positif = consommé plus que prévu."}));
  v.appendChild(card);
}
function pager(list, cur, setter, label){
  var i = list.indexOf(cur), n = list.length;
  var bp = el("button", {class:"btn sec", text:"◀ Précédent", onclick:function(){ if (i > 0) setter(list[i-1]); }}), bn = el("button", {class:"btn sec", text:"Suivant ▶", onclick:function(){ if (i < n - 1) setter(list[i+1]); }});
  if (i <= 0) bp.disabled = true; if (i >= n - 1) bn.disabled = true;
  return el("div", {class:"pager"}, bp, el("span", {class:"mut", text:label || ((i + 1) + " / " + n)}), bn);
}
/* --- 3. Suivi --- */
function vSuivi(v){
  var rows = suivi(ui.lot, ui.client);
  if (!ui.smode || ui.smode === "v") ui.smode = "p";
  if (VUE === "gadh" && ui.smode === "e") ui.smode = "p";
  var sm = el("div", {class:"seg"});
  [["p","📊 Pilotage"]].concat([["q","Flux"],["s","Situation"],["n","NC"],["d","Dates"]]).concat(VUE === "gadh" ? [] : [["e","Corriger"]]).forEach(function(x){ sm.appendChild(el("button", {class:ui.smode === x[0] ? "on" : "", text:x[1], onclick:function(){ ui.smode = x[0]; render(); }})); });
  v.appendChild(sm);
  /* pilotage de la commande (suivi-pilotage.js) */
  if (ui.smode === "p" && typeof window.vPilotage === "function"){
    if (VUE !== "gadh" && !lectureSeule()) v.appendChild(el("div", {class:"actions", style:"justify-content:space-between;align-items:center;margin:0 0 6px"},
      el("span", {class:"mut", text:"Consultation : le suivi se saisit dans l'onglet Flux."}),
      el("button", {class:"btn sec small", "data-aller-flux":"1", text:"✏️ Saisir dans Flux", onclick:function(){ ui.tab = "flux"; ui.fmode = "tableau"; render(); }})));
    window.vPilotage(v); return; }
  if (VUE !== "gadh" && window.etatCommandeBoutons && ui.lot) v.appendChild(window.etatCommandeBoutons(ui.lot));
  v.appendChild(el("div", {class:"actions"}, el("button", {class:"btn sec", text:"Exporter en Excel", onclick:exportSuivi}), el("button", {class:"btn sec", text:"Exporter en PDF", onclick:exportSuiviPdf})));
  if (!rows.length){ v.appendChild(el("div", {class:"card"}, el("p", {class:"mut", text:"Aucune commande pour ce lot. Ajoutez-en une dans l'onglet Commandes."}))); return; }
  var tot = {fr:0, cut:0, rest:0}; STAGES.forEach(function(s){ tot[s[0]] = 0; });
  rows.forEach(function(r){ tot.fr += r.fr; tot.cut += r.cut; tot.rest += r.rest; STAGES.forEach(function(s){ tot[s[0]] += r.s[s[0]]; }); });
  if (VUE === "gadh") v.appendChild(el("div", {class:"stat"}, el("div", null, el("b", {text:fmt(tot.gadh)}), el("span", {text:"envoyées à la GADH"})), el("div", null, el("b", {text:fmt(tot.ret)}), el("span", {text:"retournées"})), el("div", null, el("b", {text:fmt(Math.max(0, tot.gadh - tot.ret))}), el("span", {text:"encore à la GADH"}))));
  else v.appendChild(el("div", {class:"stat"}, el("div", null, el("b", {text:fmt(tot.fr)}), el("span", {text:"commandées"})), el("div", null, el("b", {text:fmt(tot.exp)}), el("span", {text:"expédiées"})), el("div", null, el("b", {text:fmt(tot.rest)}), el("span", {text:"reste à livrer"}))));
  if (ui.smode !== "e"){
    v.appendChild(el("div", {class:"xlwrap tall"}, gridHTML(fluxGrid(ui.lot, ui.smode))));
    if (ui.smode === "n") v.appendChild(ncMotifCard(ui.lot));
    v.appendChild(el("p", {class:"mut", text:ui.smode === "s" ? "Situation : où se trouvent les pièces à cet instant (chaque pièce est dans l'état de la dernière étape atteinte)." : ui.smode === "n" ? "Pièces non conformes (NC) trouvées à chaque étape : elles ne passent pas à l'étape suivante." : ui.smode === "d" ? "Dates de chaque étape, avec la quantité traitée à chaque date (et les NC)." : "Cumul des pièces ayant atteint chaque étape. Reste à livrer = quantité commandée − expédiées (jamais négatif). Pour corriger un cumul, choisissez « Corriger »."}));
    return;
  }
  var t = el("table"), tb = el("tbody");
  t.appendChild(el("thead", null, el("tr", null, ["Taille","Quantité","Cmde coupe"].concat(STAGES.map(function(s){ return s[1]; })).concat(["Reste"]).map(function(h, i){ return el("th", {class:i === 0 ? "l sticky" : "", text:h}); }))));
  var pl = "";
  rows.forEach(function(r){
    var lk = r.lib + "|" + r.client;
    if (lk !== pl){
      pl = lk; var lt = 0; rows.forEach(function(x){ if (x.lib === r.lib && x.client === r.client) lt += x.fr; });
      tb.appendChild(el("tr", {class:"gh"}, el("td", {class:"sticky", text:r.lib}), el("td", {colspan:"8", text:r.model + " · " + r.client + " · total " + fmt(lt)})));
    }
    var tr = el("tr");
    tr.appendChild(el("td", {class:"l sticky", text:r.size})); tr.appendChild(el("td", {text:fmt(r.fr)})); tr.appendChild(el("td", {text:fmt(r.cut)}));
    var prev = 1e9;
    STAGES.forEach(function(s){
      var val = r.s[s[0]], td = el("td", {class:val > prev ? "bad" : ""});
      var inp = el("input", {type:"number", inputmode:"numeric", min:"0", class:"ed", value:val});
      inp.addEventListener("change", function(){ commit(function(){ setStageTotal(r.id, s[0], num(inp.value)); }); });
      td.appendChild(inp); tr.appendChild(td); prev = val;
    });
    var rest = r.rest; tr.appendChild(el("td", {class:rest > 0 ? "" : "ok", text:fmt(rest)}));
    tb.appendChild(tr);
  });
  var tt = el("tr", {class:"tot"}, el("td", {class:"l sticky", text:"TOTAL"}), el("td", {text:fmt(tot.fr)}), el("td", {text:fmt(tot.cut)}));
  STAGES.forEach(function(s){ tt.appendChild(el("td", {text:fmt(tot[s[0]])})); }); tt.appendChild(el("td", {text:fmt(tot.rest)})); tb.appendChild(tt);
  var tp = el("tr", {class:"pc"}, el("td", {class:"l sticky", text:"% de la quantité commandée"}), el("td"), el("td", {text:tot.fr ? Math.round(tot.cut/tot.fr*1000)/10 + " %" : ""}));
  STAGES.forEach(function(s){ tp.appendChild(el("td", {text:tot.fr ? Math.min(100, Math.round(tot[s[0]]/tot.fr*1000)/10) + " %" : ""})); }); tp.appendChild(el("td")); tb.appendChild(tp);
  t.appendChild(tb);
  v.appendChild(el("div", {class:"tw", style:"max-height:66vh"}, t));
  v.appendChild(el("p", {class:"mut", text:"Les cases jaunes sont les cumuls : touchez une case pour la corriger (notée dans le journal). Une étape ne peut pas dépasser la précédente (la coupe peut dépasser la commande)."}));
}

/* --- correction des quantités déjà passées à une étape (Flux) ---
   Les cumuls (conformes et NC) deviennent modifiables ; à l'enregistrement, un mouvement de correction
   par ligne (noté dans le journal). Si une baisse rend une étape suivante plus grande que celle-ci,
   l'étape suivante est baissée aussi (affiché dans la confirmation). */
function correctionsPassage(rows, stage, vals){
  var tot = stageTotals(), ncT = ncTotals(), out = [], si = CHAIN.indexOf(stage), err = "";
  rows.forEach(function(l){
    var v = vals[l.id]; if (!v) return;
    var t = {}, n = {}; CHAIN.forEach(function(k){ t[k] = (tot[l.id] || {})[k] || 0; n[k] = (ncT[l.id] || {})[k] || 0; });
    var q = v.q === undefined ? t[stage] : v.q, nn = v.n === undefined ? n[stage] : v.n;
    if (q < 0 || nn < 0){ err = err || l.lib + " " + l.size + " : quantité négative impossible."; return; }
    if (q === t[stage] && nn === n[stage]) return;
    out.push({l:l, stage:stage, de:[t[stage], n[stage]], a:[q, nn], auto:false});
    t[stage] = q; n[stage] = nn;
    /* étape précédente : on ne peut pas passer plus que ce qui est arrivé (sauf coupe et contrôle) */
    var pk = si > 0 ? CHAIN[si - 1] : null;
    if (pk && stage !== "ctl" && q + nn > t[pk]) err = err || l.lib + " " + l.size + " : « " + stageName(stage) + " » (" + (q + nn) + ") dépasserait « " + stageName(pk) + " » (" + t[pk] + "). Corrigez d'abord « " + stageName(pk) + " ».";
    /* étapes suivantes : baissées si elles dépassent */
    for (var j = si + 1; j < CHAIN.length; j++){
      var k = CHAIN[j], lim = t[CHAIN[j - 1]]; if (k === "ctl") continue;
      var de = [t[k], n[k]], trop = t[k] + n[k] - lim; if (trop <= 0) continue;
      var dq = Math.min(t[k], trop); t[k] -= dq; trop -= dq; if (trop > 0) n[k] = Math.max(0, n[k] - trop);
      out.push({l:l, stage:k, de:de, a:[t[k], n[k]], auto:true});
    }
  });
  return {liste:out, err:err};
}
function corrigerPassages(v, lot, rows, stage, prevS, names){
  var tot = stageTotals(), ncT = ncTotals(), F = ui.fcv || (ui.fcv = {}), pl = "", tb = el("tbody"), inputs = [];
  function lire(){ var vals = {}; Object.keys(F).forEach(function(k){ var id = k.slice(0, -1), c = k.slice(-1); (vals[id] = vals[id] || {})[c] = F[k]; }); return vals; }
  rows.forEach(function(l){
    var t = tot[l.id] || {}, n = ncT[l.id] || {}, base = prevS ? (t[prevS] || 0) : cutQty(l.qty, l.model, l.lot), dq = t[stage] || 0, dn = n[stage] || 0;
    if (!base && !dq && !dn) return;   /* rien d'arrivé ni de passé : rien à corriger */
    var lk = l.lib + "|" + l.client; if (lk !== pl){ pl = lk; tb.appendChild(el("tr", {class:"gh"}, el("td", {colspan:"4", text:l.lib + " · " + l.client}))); }
    function champ(c, val0){
      var k = l.id + c, iv = el("input", {type:"number", inputmode:"numeric", min:"0", class:"ed", "data-corr":l.id + "|" + c, value:String(k in F ? F[k] : val0)});
      function marque(){ iv.classList.toggle("chg", num(iv.value) !== val0 || (iv.value === "" && val0 !== 0)); }
      iv.addEventListener("input", function(){ if (iv.value === "" ) delete F[k]; else F[k] = Math.max(0, num(iv.value)); if (F[k] === val0) delete F[k]; marque(); });
      iv.addEventListener("focus", function(){ try { iv.select(); } catch (e) {} });
      iv.addEventListener("keydown", function(e){ if (e.key === "Enter"){ e.preventDefault(); var x = inputs.indexOf(iv); if (inputs[x + 1]) inputs[x + 1].focus(); else iv.blur(); } });
      inputs.push(iv); marque(); return el("td", {class:"fr"}, iv);
    }
    tb.appendChild(el("tr", null, el("td", {class:"l", text:l.size}), el("td", {text:fmt(base)}), champ("q", dq), champ("n", dn)));
  });
  var t = el("table", {class:"flux corr"});
  t.appendChild(el("thead", null, el("tr", null, [["Taille", "l"], [prevS ? names[prevS] : "Ordre coupe", ""], ["Déjà passé (conformes)", ""], ["NC déjà passées", ""]].map(function(h){ return el("th", {class:h[1], text:h[0]}); }))));
  t.appendChild(tb);
  function annuler(){ ui.fcorr = null; ui.fcv = {}; ui.pend = null; render(true); }
  function enregistrer(){
    var C = correctionsPassage(rows, stage, lire());
    if (C.err){ toast(C.err); return; }
    if (!C.liste.length){ toast("Aucune quantité changée."); return; }
    var box = sxModal(); box.classList.add("corr-box");
    box.appendChild(el("div", {class:"sx-cnum", style:"text-align:center", text:"✏️ Confirmer " + C.liste.length + " correction(s)"}));
    var rec = el("div", {class:"sx-cdet"});
    function txt(x){ return fmt(x[0]) + (x[1] ? " + " + fmt(x[1]) + " NC" : ""); }
    C.liste.forEach(function(c){ rec.appendChild(el("div", {class:c.auto ? "auto" : ""}, el("span", {text:stageName(c.stage) + " · " + c.l.lib + " " + c.l.size + (c.auto ? " (suit la correction)" : "")}), el("b", {text:txt(c.de) + " → " + txt(c.a)}))); });
    box.appendChild(rec);
    box.appendChild(el("button", {class:"sx-go", style:"width:100%", text:"✔ Oui, enregistrer les corrections", onclick:function(){
      sxClose();
      var ok = commit(function(){
        /* la correction prend la date du dernier passage qu'elle corrige (pas la date du jour) */
        function datePassage(id, st){ var d = ""; S.moves.forEach(function(m){ if (m.lineId === id && m.stage === st && m.date && m.date > d) d = m.date; }); return d || today(); }
        var nm = C.liste.map(function(c){ return {id:nid("M"), date:datePassage(c.l.id, c.stage), lineId:c.l.id, stage:c.stage, qty:c.a[0] - c.de[0], nc:c.a[1] - c.de[1], note:"Correction (Flux)" + (c.auto ? " · suit « " + stageName(stage) + " »" : "")}; });
        checkMoves(nm); nm.forEach(function(m){ S.moves.push(m); });
        ui.fcorr = null; ui.fcv = {};
      }, C.liste.length + " correction(s) enregistrée(s) (voir « Derniers mouvements »)");
      if (!ok) render(true);
    }}));
    box.appendChild(el("button", {class:"sx-annul", text:"Non, revenir", onclick:sxClose}));
  }
  v.appendChild(el("div", {class:"card corr-card"},
    el("h2", {text:"✏️ Corriger les quantités passées — " + names[stage]}),
    el("p", {class:"mut", style:"margin:0", text:"Changez directement les quantités déjà passées à cette étape (conformes et NC), puis enregistrez. Si une baisse dépasse l'étape suivante, celle-ci est baissée aussi : tout est montré avant d'enregistrer, et noté dans le journal."})));
  var act = function(){ return el("div", {class:"actions"}, el("button", {class:"btn", text:"✔ Enregistrer les corrections", onclick:enregistrer}), el("button", {class:"btn sec", text:"Annuler", onclick:annuler})); };
  v.appendChild(act());
  v.appendChild(el("div", {class:"tw", style:"max-height:60vh"}, t));
  v.appendChild(act());
}

/* --- 2e choix (Flux) : pièces restantes à cette étape (disponibles, pas encore passées) → 2e choix, par taille et par
   modèle ; retirées de la commande. Liste des 2e choix du lot avec annulation. --- */
function deuxiemeChoix(v, lot, rows, stage, prevS, names){
  var tot = stageTotals(), ncT = ncTotals(), items = [], pl = "", tb = el("tbody"), f = ui.f2v || (ui.f2v = {});
  rows.forEach(function(l){ var t = tot[l.id] || {}, n = ncT[l.id] || {}, base = prevS ? (t[prevS] || 0) : 0, done = (t[stage] || 0) + (n[stage] || 0);
    items.push({l:l, disp:Math.max(0, base - done)}); });
  var avec = items.filter(function(it){ return it.disp > 0; });
  function groupe(lk){ return avec.filter(function(it){ return it.l.lib + "|" + it.l.client === lk; }); }
  avec.forEach(function(it){
    var l = it.l, lk = l.lib + "|" + l.client;
    if (lk !== pl){ pl = lk; var g = groupe(lk);
      tb.appendChild(el("tr", {class:"gh"}, el("td", {colspan:"3"}, l.lib + " · " + l.client + " ",
        el("button", {class:"btn small sec", style:"margin-left:8px", text:"Tout ce modèle (" + fmt(g.reduce(function(s, x){ return s + x.disp; }, 0)) + ")", onclick:function(){ g.forEach(function(x){ f[x.l.id] = x.disp; }); render(true); }}),
        el("button", {class:"btn small sec", style:"margin-left:4px", text:"Vider", onclick:function(){ g.forEach(function(x){ f[x.l.id] = 0; }); render(true); }})))); }
    var inp = el("input", {type:"number", inputmode:"numeric", class:"ed nc", min:"0", max:String(it.disp), "data-ch2l":l.id, value:f[l.id] ? f[l.id] : "", placeholder:"0"});
    inp.addEventListener("change", function(){ var q = Math.min(it.disp, num(inp.value)); inp.value = q || ""; f[l.id] = q; });
    it.inp = inp;
    tb.appendChild(el("tr", null, el("td", {class:"l", text:l.size}), el("td", {class:"b", text:fmt(it.disp)}), el("td", {class:"fr"}, inp)));
  });
  var t = el("table", {class:"flux"});
  t.appendChild(el("thead", null, el("tr", null, [["Taille","l"],["Reste (disponible)",""],["En 2e choix",""]].map(function(h){ return el("th", {class:h[1], text:h[0]}); }))));
  t.appendChild(tb);
  function annuler(){ ui.fch2 = null; ui.f2v = {}; render(true); }
  function enregistrer(){
    var sel2 = avec.map(function(it){ return {it:it, q:Math.min(it.disp, num(it.inp.value))}; }).filter(function(x){ return x.q > 0; });
    if (!sel2.length){ toast("Indiquez les quantités à passer en 2e choix."); return; }
    var nb = sel2.reduce(function(s, x){ return s + x.q; }, 0);
    var box = sxModal(); box.classList.add("corr-box");
    box.appendChild(el("div", {class:"sx-cnum", style:"text-align:center", text:"♻ " + fmt(nb) + " pièce(s) en 2e choix"}));
    var rec = el("div", {class:"sx-cdet"});
    sel2.forEach(function(x){ rec.appendChild(el("div", null, el("span", {text:x.it.l.lib + " " + x.it.l.size}), el("b", {text:fmt(x.q)}))); });
    box.appendChild(rec);
    box.appendChild(el("p", {class:"mut", style:"margin:8px 0", text:"Elles quittent l'étape « " + names[stage] + " » et sont retirées de la commande (quantité commandée et reste à produire baissent d'autant)."}));
    box.appendChild(el("button", {class:"sx-go", style:"width:100%", text:"✔ Oui, passer en 2e choix", onclick:function(){
      sxClose();
      var d = (document.getElementById("fDate") || {}).value || today();
      var ok = commit(function(){
        var nm = sel2.map(function(x){ return {id:nid("M"), date:d, lineId:x.it.l.id, stage:stage, qty:0, nc:x.q, ch2:1, motif:"2e choix", note:"2e choix · retiré de la commande"}; });
        checkMoves(nm); nm.forEach(function(m){ S.moves.push(m); });
        ui.f2v = {};   /* le panneau reste ouvert : la liste des 2e choix (avec « Annuler ») est juste en dessous */
      }, fmt(nb) + " pièce(s) passée(s) en 2e choix et retirée(s) de la commande");
      if (!ok) render(true);
    }}));
    box.appendChild(el("button", {class:"sx-annul", text:"Non, revenir", onclick:sxClose}));
  }
  var ids = {}; rows.forEach(function(l){ ids[l.id] = l; });
  var hist = S.moves.filter(function(m){ return m.ch2 && m.nc && ids[m.lineId]; });
  v.appendChild(el("div", {class:"card corr-card"},
    el("h2", {text:"♻ Pièces restantes en 2e choix — " + names[stage]}),
    el("p", {class:"mut", style:"margin:0", text:"Choisissez, taille par taille ou modèle par modèle, les pièces restantes à passer en 2e choix. Elles sont retirées de la commande : la quantité commandée, le reste à produire et l'avancement en tiennent compte."})));
  var act = function(){ return el("div", {class:"actions"},
    el("button", {class:"btn", text:"✔ Passer en 2e choix", onclick:enregistrer}),
    el("button", {class:"btn sec", text:"Tout le reste", onclick:function(){ avec.forEach(function(it){ f[it.l.id] = it.disp; }); render(true); }}),
    el("button", {class:"btn sec", text:"Annuler", onclick:annuler})); };
  if (avec.length){ v.appendChild(act()); v.appendChild(el("div", {class:"tw", style:"max-height:60vh"}, t)); v.appendChild(act()); }
  else v.appendChild(el("div", {class:"card"}, el("p", {class:"mut", style:"margin:0", text:"Aucune pièce restante à cette étape."}), el("div", {class:"actions"}, el("button", {class:"btn sec", text:"Fermer", onclick:annuler}))));
  if (hist.length){
    var hb = el("tbody");
    hist.slice().sort(function(a, b){ return (b.date || "").localeCompare(a.date || ""); }).forEach(function(m){ var l = ids[m.lineId];
      hb.appendChild(el("tr", null, el("td", {class:"l", text:dmy(m.date || "")}), el("td", {class:"l", text:l.lib + " " + l.size}), el("td", {class:"l", text:stageName(m.stage)}), el("td", {class:"b", text:fmt(m.nc)}),
        el("td", null, el("button", {class:"btn small sec", "data-ch2x":m.id, text:"Annuler", onclick:function(){ if (!confirm("Annuler ce 2e choix (" + fmt(m.nc) + " pièce(s) " + l.lib + " " + l.size + ") ? Elles reviennent dans la commande.")) return;
          commit(function(){ S.moves = S.moves.filter(function(x){ return x.id !== m.id; }); }, "2e choix annulé : pièces remises dans la commande"); }})))); });
    var ht = el("table", {class:"flux"}); ht.appendChild(el("thead", null, el("tr", null, ["Date", "Article", "Étape", "Pièces", ""].map(function(h){ return el("th", {class:"l", text:h}); })))); ht.appendChild(hb);
    v.appendChild(el("div", {class:"card"}, el("h2", {text:"2e choix de la commande " + lot + " · " + fmt(hist.reduce(function(s, m){ return s + m.nc; }, 0)) + " pièce(s)"}), el("div", {class:"tw"}, ht)));
  }
}

/* --- renvoyer des pièces à une étape précédente (Flux) ---
   Les pièces choisies quittent l'étape et doivent repasser par l'étape choisie (ex. emballées → à recontrôler).
   Rien n'est effacé : un mouvement « Renvoi » (quantité négative) par étape retirée, noté dans le journal.
   On ne renvoie que les pièces qui sont à cette étape (pas encore passées à la suivante), hors cartons d'export. */
function piecesALEtape(l, stage){
  var t = stageTotals()[l.id] || {}, n = ncTotals()[l.id] || {}, si = CHAIN.indexOf(stage), nx = si < CHAIN.length - 1 ? CHAIN[si + 1] : null;
  var ids = {}; (S.exports || []).forEach(function(e){ ids[e.id] = 1; (e.cartons || []).forEach(function(c){ ids[c.id] = 1; }); });
  function xp(st){ var q = 0; if (!st) return 0; S.moves.forEach(function(m){ if (m.lineId === l.id && m.stage === st && m.ct && ids[m.ct]) q += m.qty || 0; }); return q; }
  var ici = (t[stage] || 0) - (nx ? (t[nx] || 0) + (n[nx] || 0) : 0), dansExport = Math.max(0, xp(stage) - xp(nx));
  return {ici:Math.max(0, ici), export:Math.min(Math.max(0, ici), dansExport), libre:Math.max(0, ici - dansExport)};
}
function renvoisPassage(rows, stage, cible, vals){
  var etapes = CHAIN.slice(CHAIN.indexOf(cible), CHAIN.indexOf(stage) + 1), out = [], err = "";
  rows.forEach(function(l){ var q = vals[l.id] || 0; if (!q) return; var p = piecesALEtape(l, stage);
    if (q > p.libre){ err = err || nomDoc(l.lib) + " " + l.size + " : " + fmt(p.libre) + " pièce(s) seulement peuvent être renvoyées" + (p.export ? " (" + fmt(p.export) + " dans un carton d'export : retirez-les d'abord du carton)" : "") + "."; return; }
    etapes.forEach(function(k){ out.push({id:nid("M"), date:today(), lineId:l.id, stage:k, qty:-q, nc:0, note:"Renvoi : " + stageName(stage) + " → à refaire « " + stageName(cible) + " »"}); }); });
  return {mv:out, err:err, etapes:etapes};
}
function renvoyerPassages(v, lot, rows, stage, names){
  var si = CHAIN.indexOf(stage), F = ui.frv || (ui.frv = {}), cibles = CHAIN.slice(1, si + 1);
  if (!ui.frc || cibles.indexOf(ui.frc) < 0) ui.frc = si > 1 ? CHAIN[si - 1] : stage;
  var cible = ui.frc, tb = el("tbody"), inputs = [], pl = "", tot = {q:0}, items = [];
  function fermer(){ ui.fren = null; ui.frv = {}; ui.frc = null; render(true); }
  var c = el("div", {class:"card corr-card"},
    el("h2", {text:"↩ Renvoyer des pièces — " + names[stage]}),
    el("p", {class:"mut", style:"margin:0 0 8px", text:"Les pièces choisies quittent « " + names[stage] + " » et reviennent en attente : elles devront repasser par l'étape choisie. Rien n'est effacé, tout est noté dans le journal."}),
    el("div", {style:"font-weight:700;margin:4px 0 6px", text:"Elles doivent repasser par :"}));
  var ch = el("div", {class:"xp-cmd", style:"display:flex;flex-wrap:wrap;gap:6px"});
  cibles.slice().reverse().forEach(function(k){ ch.appendChild(el("button", {class:"sx-chip" + (k === cible ? " on" : ""), text:(k === cible ? "✓ " : "") + names[k], onclick:function(){ ui.frc = k; render(true); }})); });
  c.appendChild(ch);
  var etapes = CHAIN.slice(CHAIN.indexOf(cible), si + 1).map(function(k){ return names[k]; });
  c.appendChild(el("div", {class:"msg", style:"margin:10px 0 0", text:"Effet : " + (etapes.length > 1 ? "les étapes « " + etapes.join(" », « ") + " » sont retirées pour ces pièces." : "l'étape « " + etapes[0] + " » est retirée pour ces pièces : elles attendent de repasser à « " + etapes[0] + " ».")}));
  v.appendChild(c);
  rows.forEach(function(l){ var p = piecesALEtape(l, stage); if (!p.ici) return; items.push({l:l, p:p}); });
  if (!items.length){ v.appendChild(el("div", {class:"card"}, el("div", {class:"xp-vide", text:"Aucune pièce à l'étape « " + names[stage] + " » à renvoyer."}), el("div", {class:"actions"}, el("button", {class:"btn sec", text:"Fermer", onclick:fermer})))); return; }
  var totEl = el("b");
  function maj(){ var s2 = 0; items.forEach(function(it){ s2 += F[it.l.id] || 0; }); totEl.textContent = fmt(s2) + " pièce(s) à renvoyer"; }
  items.forEach(function(it){
    var l = it.l, lk = l.lib + "|" + l.client; if (lk !== pl){ pl = lk; tb.appendChild(el("tr", {class:"gh"}, el("td", {colspan:"4", text:l.lib + " · " + l.client}))); }
    var iv = el("input", {type:"number", inputmode:"numeric", min:"0", class:"ed", "data-renvoi":l.id, value:F[l.id] ? String(F[l.id]) : "", placeholder:"0", max:String(it.p.libre)});
    if (!it.p.libre){ iv.disabled = true; iv.placeholder = "—"; }
    iv.addEventListener("input", function(){ var q = Math.max(0, num(iv.value)); if (q > it.p.libre){ q = it.p.libre; iv.value = q || ""; } if (q) F[l.id] = q; else delete F[l.id]; iv.classList.toggle("chg", !!q); maj(); });
    iv.addEventListener("focus", function(){ try { iv.select(); } catch (e) {} });
    iv.addEventListener("keydown", function(e){ if (e.key === "Enter"){ e.preventDefault(); var x = inputs.indexOf(iv); if (inputs[x + 1]) inputs[x + 1].focus(); else iv.blur(); } });
    iv.classList.toggle("chg", !!F[l.id]); inputs.push(iv);
    var tout = el("button", {class:"btn small sec", text:"Tout", onclick:function(){ F[l.id] = it.p.libre; iv.value = it.p.libre; iv.classList.add("chg"); maj(); }});
    if (!it.p.libre) tout.disabled = true;
    tb.appendChild(el("tr", null, el("td", {class:"l", text:l.size}), el("td", {text:fmt(it.p.ici) + (it.p.export ? " (dont " + fmt(it.p.export) + " en carton d'export)" : "")}), el("td", {class:"fr"}, iv), el("td", null, tout)));
  });
  var t = el("table", {class:"flux corr"});
  t.appendChild(el("thead", null, el("tr", null, [["Taille", "l"], ["À l'étape « " + names[stage] + " »", ""], ["À renvoyer", ""], ["", ""]].map(function(h){ return el("th", {class:h[1], text:h[0]}); }))));
  t.appendChild(tb);
  function renvoyer(){
    var R = renvoisPassage(rows, stage, cible, F);
    if (R.err){ toast(R.err); return; }
    if (!R.mv.length){ toast("Indiquez les quantités à renvoyer."); return; }
    try { checkMoves(R.mv); } catch (e) { toast(e.message); return; }
    var nb = 0; Object.keys(F).forEach(function(k){ nb += F[k] || 0; });
    var box = sxModal(); box.classList.add("corr-box");
    box.appendChild(el("div", {class:"sx-cnum", style:"text-align:center", text:"↩ Renvoyer " + fmt(nb) + " pièce(s) ?"}));
    var rec = el("div", {class:"sx-cdet"});
    rows.forEach(function(l){ if (F[l.id]) rec.appendChild(el("div", null, el("span", {text:nomDoc(l.lib) + " " + l.size}), el("b", {text:fmt(F[l.id])}))); });
    box.appendChild(rec);
    box.appendChild(el("p", {class:"mut", style:"margin:8px 0", text:"Elles quittent « " + names[stage] + " » et devront repasser par « " + names[cible] + " »."}));
    box.appendChild(el("button", {class:"sx-go", style:"width:100%", text:"✔ Oui, renvoyer", onclick:function(){
      sxClose();
      var ok = commit(function(){ checkMoves(R.mv); R.mv.forEach(function(m){ S.moves.push(m); }); ui.fren = null; ui.frv = {}; ui.frc = null; }, fmt(nb) + " pièce(s) renvoyée(s) : à refaire « " + names[cible] + " »");
      if (!ok) render(true);
    }}));
    box.appendChild(el("button", {class:"sx-annul", text:"Non, revenir", onclick:sxClose}));
  }
  var act = function(){ return el("div", {class:"actions"}, el("button", {class:"btn", text:"↩ Renvoyer", onclick:renvoyer}),
    el("button", {class:"btn sec", text:"Tout renvoyer", onclick:function(){ items.forEach(function(it){ if (it.p.libre) F[it.l.id] = it.p.libre; }); render(true); }}),
    el("button", {class:"btn sec", text:"Vider", onclick:function(){ ui.frv = {}; render(true); }}),
    el("button", {class:"btn sec", text:"Annuler", onclick:fermer})); };
  var bar = el("div", {class:"card"}, el("div", {style:"font-size:18px;margin-bottom:6px"}, totEl), act());
  v.appendChild(bar);
  v.appendChild(el("div", {class:"tw", style:"max-height:60vh"}, t));
  v.appendChild(act());
  maj();
}

/* --- dates des passages déjà enregistrés à une étape : modifiables (ex. expédition saisie après coup) ---
   Un passage = les mouvements de l'étape à une même date. Les pièces d'un export gardent la date de l'export
   (elle se change dans l'export : « Modifier les informations »). */
function datesPassagesCard(lot, rows, stage, names){
  var ids = {}; rows.forEach(function(l){ ids[l.id] = 1; });
  var dansExport = {}, nomExport = {}; (S.exports || []).forEach(function(x){ dansExport[x.id] = x; (x.cartons || []).forEach(function(c){ dansExport[c.id] = x; }); });
  var par = {}, exps = {};
  S.moves.forEach(function(m){ if (!ids[m.lineId] || m.stage !== stage) return;
    var x = m.ct && dansExport[m.ct]; if (x){ exps[x.id] = x; return; }
    var d = m.date || "", p = par[d] || (par[d] = {d:d, q:0, nc:0, n:0}); p.q += m.qty || 0; p.nc += m.nc || 0; p.n++; });
  var L = Object.keys(par).map(function(d){ return par[d]; }).filter(function(p){ return p.q || p.nc; }).sort(function(a, b){ return a.d < b.d ? -1 : 1; });
  var c = el("div", {class:"card dp-card"}, el("h2", {text:"📅 Dates des passages — " + names[stage]}));
  if (!L.length && !Object.keys(exps).length){ c.appendChild(el("p", {class:"mut", style:"margin:0", text:"Aucun passage enregistré à cette étape pour l'instant."})); return c; }
  c.appendChild(el("p", {class:"mut", style:"margin:0 0 8px", text:"Chaque passage est enregistré à sa date. Si la date est fausse (ex. expédition saisie après coup), changez-la ici : le suivi et l'état de commande la reprennent."}));
  var t = el("table", {class:"flux dp"}), tb = el("tbody");
  t.appendChild(el("thead", null, el("tr", null, el("th", {class:"l", text:"Date enregistrée"}), el("th", {text:"Pièces"}), el("th", {text:"Nouvelle date"}), el("th", {text:""}))));
  L.forEach(function(p){
    var inp = el("input", {type:"date", value:p.d, "data-dp":p.d}), bt = el("button", {class:"btn small", text:"Changer", "data-dp-go":p.d});
    bt.addEventListener("click", function(){
      var nd = inp.value; if (!nd){ toast("Choisissez la nouvelle date."); return; } if (nd === p.d){ toast("La date est la même."); return; }
      if (nd > today()){ toast("La date ne peut pas être dans le futur."); return; }
      var box = sxModal();
      box.appendChild(el("div", {class:"sx-cnum", style:"text-align:center", text:"📅 Changer la date"}));
      var rec = el("div", {class:"sx-cdet"});
      rec.appendChild(el("div", null, el("span", {text:names[stage] + " · " + fmt(p.q) + " pièce(s)" + (p.nc ? " + " + fmt(p.nc) + " NC" : "")}), el("b", {text:(p.d ? dmyL(p.d) : "sans date") + " → " + dmyL(nd)})));
      box.appendChild(rec);
      box.appendChild(el("button", {class:"sx-go", style:"width:100%", text:"✔ Oui, changer la date", onclick:function(){
        sxClose();
        commit(function(){ S.moves.forEach(function(m){ if (ids[m.lineId] && m.stage === stage && (m.date || "") === p.d && !(m.ct && dansExport[m.ct])){ m.date = nd; m.note = String(m.note || "").replace(/ · date corrigée \(était [^)]*\)$/, "") + " · date corrigée (était " + (p.d ? dmyL(p.d) : "sans date") + ")"; } }); },
          names[stage] + " : passage du " + (p.d ? dmyL(p.d) : "sans date") + " enregistré au " + dmyL(nd));
      }}));
      box.appendChild(el("button", {class:"sx-annul", text:"Non, revenir", onclick:sxClose}));
    });
    tb.appendChild(el("tr", null, el("td", {class:"l b", text:p.d ? dmyL(p.d) : "sans date"}), el("td", {text:fmt(p.q) + (p.nc ? " + " + fmt(p.nc) + " NC" : "")}), el("td", {class:"fr"}, inp), el("td", null, bt)));
  });
  t.appendChild(tb);
  if (L.length) c.appendChild(el("div", {class:"tw"}, t));
  Object.keys(exps).forEach(function(id){ var x = exps[id]; c.appendChild(el("div", {class:"mut", style:"margin-top:8px;font-size:13px"}, "🚚 Export N°" + x.n + " du " + dmyL(x.d) + " : ses pièces ont la date de l'export. ", el("button", {class:"btn small sec", text:"Changer la date de l'export", onclick:function(){ ui.tab = "exp"; ui.xp = {id:x.id, modif:true}; render(); }}))); });
  return c;
}

/* --- 4. Flux : parcours de la commande, passage d'une étape à la suivante --- */
function stagePrev(stage){ var i = STG_KEYS.indexOf(stage); return i > 0 ? STG_KEYS[i-1] : null; }
function sumStates(lines, tot){
  var ncT = ncTotals(), c2 = ch2Totals(), A = {q:0, cut:0, ord:0, rest:0, restProd:0, ch2:0, t:{}, sv:[], nc:{}, ncTot:0}, i; STG_KEYS.forEach(function(k){ A.t[k] = 0; A.nc[k] = 0; }); for (i = 0; i <= STG_KEYS.length; i++) A.sv.push(0);
  lines.forEach(function(l){
    var t = tot[l.id] || {}, n = ncT[l.id] || {}, ord = cutQty(l.qty, l.model, l.lot), eff = l.cc ? (t.cp || 0) + (n.cp || 0) : ord;
    var qc = qteCmd(l, c2); A.q += qc; A.ch2 += c2[l.id] || 0; A.ord += ord; A.cut += eff; A.rest += Math.max(0, qc - (t.exp || 0));
    /* reste à produire (règle du 16/11/2026, comme l'état de commande) : commandée − (contrôlée, emballée ou expédiée) */
    A.restProd += Math.max(0, qc - Math.max(t.ctl || 0, t.emb || 0, t.exp || 0));
    STG_KEYS.forEach(function(k){ A.t[k] += t[k] || 0; A.nc[k] += n[k] || 0; A.ncTot += n[k] || 0; }); stateVals(eff, t, n).forEach(function(x, j){ A.sv[j] += x; });
  });
  return A;
}
function stateBar(sv, nc){
  var tot = 0, ncTot = 0; sv.forEach(function(x){ tot += x; }); if (nc) STG_KEYS.forEach(function(k){ ncTot += nc[k] || 0; });
  var w = el("div", {class:"stbox"}), bar = el("div", {class:"sbar"}), chips = el("div", {class:"chips"});
  sv.forEach(function(x, i){ if (!x) return; bar.appendChild(el("i", {style:"width:" + (x / tot * 100) + "%;background:" + STATE_COL[i]})); chips.appendChild(el("span", {class:"chip"}, el("s", {style:"background:" + STATE_COL[i]}), STATE_NAMES[i] + " : ", el("b", {text:fmt(x)}))); });
  if (ncTot) chips.appendChild(el("span", {class:"chip nc"}, el("s", {style:"background:#c0392b"}), "Non conformes (NC) : ", el("b", {text:fmt(ncTot)})));
  if (!tot && !ncTot) return el("div", {class:"mut", text:"Aucune pièce."});
  if (tot) w.appendChild(bar); w.appendChild(chips);
  if (ncTot){ var dt = []; STAGES.forEach(function(st){ if (nc[st[0]]) dt.push(st[1] + " " + nc[st[0]]); }); w.appendChild(el("div", {class:"mut", style:"margin-top:6px", text:"NC par étape : " + dt.join(" · ")})); }
  return w;
}
function validateLot(lot){
  var ok = commit(function(){ ensureLot(lot); S.lots[lot].ready = today(); coefFiger(lot); });
  if (ok){ toast("Commande validée : consommations calculées"); ui.tab = "fiche"; ui.fiche = "c"; render(); }
}
function vFlux(v){
  if (RETOURS){ ui.fmode = "detail"; ui.stage = "ret"; }
  var md = ui.fmode || (ui.fmode = fluxMode());
  if (VUE === "gadh" && md === "deplacer") md = ui.fmode = "simple";
  if (md === "tableau" && VUE === "gadh") md = ui.fmode = "simple";
  /* tableau de la commande : le même que Suivi → Pilotage — on tape le total arrivé à chaque étape, on corrige
     n'importe quelle étape en retapant le bon chiffre, puis « Valider » (24/11/2026) */
  if (md === "tableau"){ fluxOnglets(v); if (typeof window.vPilotage === "function") window.vPilotage(v, {saisie:true}); return; }
  if (md === "deplacer") return vDeplacer(v);
  if (md !== "detail") return vFluxSimple(v);
  if (VUE === "gadh" && !RETOURS) v.appendChild(el("div", {style:"text-align:right;margin-bottom:6px"}, el("button", {class:"btn sec small", text:"← Revenir au mode simple", onclick:function(){ setFluxMode("simple"); ui.sxOpen = false; render(); }})));
  else fluxOnglets(v);
  var lot = ui.lot, lines = filtered(lot, "*");
  if (!lines.length){ v.appendChild(el("div", {class:"card"}, el("p", {class:"mut", text:"Aucune commande dans ce lot. Ajoutez-en une dans l'onglet Commandes."}))); return; }
  if (VUE === "gadh" && ui.stage === "env") ui.stage = "ret";
  if (!ui.stage || (STG_KEYS.indexOf(ui.stage) < 0 && ui.stage !== "env")) ui.stage = (VUE !== "gadh" && lotReady(lot) && !envoisCoupe(lot).length && !S.moves.some(function(m){ var x = lineById(m.lineId); return x && x.lot === lot; })) ? "env" : "cp";
  if (VUE === "gadh" && GADH_STG.indexOf(ui.stage) < 0) ui.stage = "ret";
  if (!ui.fcli) ui.fcli = "*";
  if (!ui.fv) ui.fv = {};
  var clients = sortedUnique(lines.map(function(l){ return l.client; }));
  if (ui.fcli !== "*" && clients.indexOf(ui.fcli) < 0) ui.fcli = "*";
  var stage = ui.stage, si = STG_KEYS.indexOf(stage), prevS = (VUE === "gadh" && stage === "ret") ? "gadh" : stagePrev(stage), tot = stageTotals(), names = {}; STAGES.forEach(function(s){ names[s[0]] = s[1]; });
  var ready = lotReady(lot), info = S.lots[lot] || {};
  var rows = lines.filter(function(l){ return ui.fcli === "*" || l.client === ui.fcli; });
  var A = sumStates(rows, tot);
  function goStage(k){ ui.stage = k; ui.fv = {}; ui.fcorr = null; ui.fch2 = null; ui.fren = null; ui.pend = null; render(); }
  var sc = el("div", {class:"seg"});
  [["*","Toutes les commandes"]].concat(clients.map(function(c){ return [c, c]; })).forEach(function(x){ sc.appendChild(el("button", {class:x[0] === ui.fcli ? "on" : "", text:x[1], onclick:function(){ ui.fcli = x[0]; ui.fv = {}; ui.pend = null; render(); }})); });
  v.appendChild(sc);
  if (VUE !== "gadh") v.appendChild(el("div", {class:"card"}, el("h2", {text:"Où sont mes pièces ?"}), el("div", {class:"mut", style:"margin-bottom:8px", text:fmt(A.q) + " pièces commandées · " + fmt(A.ord) + " à couper (ordre de coupe) · reste à livrer " + fmt(A.rest)}), stateBar(A.sv, A.nc)));
  /* parcours */
  var pc = el("div", {class:"card"}, el("h2", {text:"Parcours de la commande — lot " + lot}));
  function step(n, label, sub, cls, right, onclick, on, pct){
    var b = el(onclick ? "button" : "div", {class:"step " + cls + (on ? " on" : "")}, el("span", {class:"n", text:cls === "done" && !right ? "✓" : String(n)}),
      el("span", {class:"nm"}, label, sub ? el("small", {text:sub}) : null, pct !== undefined ? el("div", {class:"mb"}, el("i", {style:"width:" + pct + "%"})) : null), right ? el("span", {class:"qt", text:right}) : null);
    if (onclick) b.addEventListener("click", onclick);
    return b;
  }
  if (VUE !== "gadh") pc.appendChild(step(1, "Commande reçue", info.received ? "le " + dmy(info.received) : "", "done", ""));
  if (VUE !== "gadh") pc.appendChild(step(2, "Commande prête (validée)", ready ? "validée le " + dmy(info.ready || "") : "à vérifier puis valider par TEK-TREND (onglet Commandes)", ready ? "done" : "todo", "", (ready || VUE === "gadh") ? null : function(){ ui.tab = "cmd"; render(); }));
  if (VUE !== "gadh"){
    var envs = envoisCoupe(lot), ordre = ordreLot(lot), compl = complementCoupe(lot), dern = envs[envs.length - 1];
    pc.appendChild(step(3, "Commande envoyée au centre de coupe", dern ? "envoyée le " + dmy(dern.d) + (envs.length > 1 ? " (" + envs.length + " envois)" : "") + (compl ? " · complément de " + fmt(compl) + " pièce(s) à envoyer" : "") : (ready ? "fiche de coupe à envoyer au centre de coupe (PROGES)" : ""),
      !dern ? "todo" : compl ? "part" : "done", fmt(dern ? ordreEnvoye(lot) : 0) + " / " + fmt(ordre), function(){ goStage("env"); }, stage === "env", ordre ? Math.min(100, Math.round((dern ? ordreEnvoye(lot) : 0) / ordre * 100)) : 0));
  }
  /* chaque étape : les pièces qui y sont en ce moment (une pièce n'est comptée qu'à sa dernière étape) ;
     « Expédiée » : tout ce qui est parti. Le total des étapes = les pièces coupées. */
  pc.appendChild(el("div", {class:"mut", style:"margin:-4px 0 8px;font-size:13px", text:"Chiffre de chaque étape = pièces qui sont à cette étape en ce moment. Une pièce passée à l'étape suivante n'est plus comptée ici."}));
  STAGES.forEach(function(s, i){
    if (VUE === "gadh" && GADH_STG.indexOf(s[0]) < 0) return;
    var t = A.t[s[0]], ici = A.sv[i + 1] || 0, target = i === 0 ? A.cut : Math.max(A.q, A.t.cp || 0), pct = target ? Math.min(100, Math.round(ici / target * 100)) : 0;
    var fini = t > 0 && t >= target, cls = ici > 0 ? "part" : fini ? "done" : "todo";
    var sub = ici > 0 ? (s[0] === "exp" ? "pièces expédiées" : "pièces à cette étape") : fini ? "terminée" : t > 0 ? "aucune pièce en attente ici" : "";
    pc.appendChild(step(i + 4, s[1], sub, cls, fmt(ici), (VUE === "gadh" && GADH_STG.indexOf(s[0]) < 0) ? null : function(){ goStage(s[0]); }, s[0] === stage, pct));
  });
  if (!RETOURS) v.appendChild(pc);
  if (stage === "env"){ v.appendChild(envoiCoupeCard(lot, ready)); return; }
  if (stage === "ret" && VUE !== "gadh" && rows.some(horsGadh)) rows = rows.filter(horsGadh);   /* exosquelette : confection saisie chez TEK-TREND */
  else if (stage === "ret" && VUE !== "gadh"){
    v.appendChild(el("div", {class:"card"}, el("h2", {text:"Étape 7 — Retour TEK-TREND"}), pager(["env"].concat(STG_KEYS), stage, goStage, "Étape 7 / " + (STG_KEYS.length + 3)),
      el("p", {class:"mut", text:"Le retour des pièces assemblées se saisit uniquement depuis la GADH. La confection reprend automatiquement les mêmes quantités, taille par taille."})));
    v.appendChild(bonsCard(lot, "ret"));
    return;
  }

  /* passage d'étape */
  var iDate = el("input", {type:"date", id:"fDate", value:ui.fdate || today()}); iDate.addEventListener("change", function(){ ui.fdate = iDate.value; });
  var note = el("input", {id:"fNote", placeholder:"BL, remarque…", value:ui.fnote || ""}); note.addEventListener("change", function(){ ui.fnote = note.value; });
  var mOpts = [["", "— choisir —"]].concat(S.motifs.map(function(x){ return [x, x]; }));
  if (ui.fmotif && S.motifs.indexOf(ui.fmotif) < 0) ui.fmotif = "";
  var iMotif = sel(mOpts, ui.fmotif || "", "fMotif"); iMotif.addEventListener("change", function(){ ui.fmotif = iMotif.value; });
  v.appendChild(el("div", {class:"card"}, el("h2", {text:(VUE === "gadh" ? "" : "Étape " + (si + 4) + " — ") + names[stage]}), (VUE === "gadh" ? null : pager(["env"].concat(STG_KEYS), stage, goStage, "Étape " + (si + 4) + " / " + (STG_KEYS.length + 3))),
    el("p", {class:"mut", style:"margin:4px 0 8px", text:STAGE_HELP[stage]}),
    el("div", {class:"row"}, el("label", {text:stage === "ret" ? "Date du retour (après assemblage)" : "Date"}, iDate), el("label", {text:"Référence"}, note), el("label", {text:"Motif des NC"}, iMotif)),
    el("p", {class:"mut", style:"margin-bottom:0", text:prevS ? "Disponible = pièces ayant atteint « " + names[prevS] + " » et pas encore passées ici. Modifiez pour un passage partiel." : "Disponible = commande coupe (quantité + marge) moins ce qui est déjà coupé."})));
  if (!ready) v.appendChild(el("div", {class:"msg err", style:"margin-bottom:10px"}, "Commande non validée : " + (VUE === "gadh" ? "TEK-TREND doit la valider avant les étapes. " : "validez-la dans l'onglet Commandes avant de lancer les étapes. "), VUE === "gadh" ? null : el("button", {class:"btn small", text:"Vérifier et valider", onclick:function(){ ui.tab = "cmd"; render(); }})));
  if (ui.fren === stage && VUE !== "gadh") renvoyerPassages(v, lot, rows, stage, names);
  else if (ui.fcorr === stage) corrigerPassages(v, lot, rows, stage, prevS, names);
  else if (ui.fch2 === stage) deuxiemeChoix(v, lot, rows, stage, prevS, names);
  else {
  var ncT = ncTotals(), inputs = [], pl = "", tb = el("tbody"), items = [], capped = stage !== "cp";
  var XR = VUE === "gadh" && stage === "ret";   /* fiche retours GADH : on voit aussi la commande et la coupe (06/12/2026) */
  rows.forEach(function(l){
    var t = tot[l.id] || {}, n = ncT[l.id] || {}, base = prevS ? (t[prevS] || 0) : cutQty(l.qty, l.model, l.lot), done = (t[stage] || 0) + (n[stage] || 0);
    items.push({l:l, base:base, done:done, disp:(!prevS && l.cc) ? 0 : Math.max(0, base - done), cmd:l.qty || 0, cp:t.cp || 0});
  });
  /* Tableau façon Excel : ligne de titres figée, une ligne de total par modèle (mise à jour pendant la saisie),
     flèches ↑ ↓ et Entrée pour descendre dans la même colonne. */
  var groupes = [], grp = null;
  function totLigne(g){
    var cq = el("td", {class:"xq"}), cn = el("td", {class:"xn"});
    g.maj = function(){ var q = 0, n = 0; g.items.forEach(function(it){ q += num(it.inp.value); n += num(it.inpN.value); }); cq.textContent = q ? fmt(q) : ""; cn.textContent = n ? fmt(n) : ""; };
    g.cell.setAttribute("rowspan", String(g.items.length + 1));
    tb.appendChild(el("tr", {class:"xtot"}, el("td", {class:"l", text:"Total"}), XR ? el("td", {text:fmt(g.c)}) : null, XR ? el("td", {text:fmt(g.k)}) : null, el("td", {text:fmt(g.b)}), el("td", {text:fmt(g.d)}), el("td", {class:"b", text:fmt(g.p)}), cq, cn));
  }
  function majTotaux(){ groupes.forEach(function(g){ if (g.maj) g.maj(); }); }
  items.forEach(function(it){
    var l = it.l, lk = l.lib + "|" + l.client, key = l.id + stage, keyN = key + "n";
    if (lk !== pl){ if (grp) totLigne(grp); pl = lk; grp = {items:[], b:0, d:0, p:0, c:0, k:0, cell:el("td", {class:"xm"}, el("b", {text:l.lib}), el("small", {text:l.client}))}; groupes.push(grp);
}
    grp.items.push(it); grp.b += it.base; grp.d += it.done; grp.p += it.disp; grp.c += it.cmd; grp.k += it.cp;
    var ncv = keyN in ui.fv ? ui.fv[keyN] : 0;
    var val = key in ui.fv ? ui.fv[key] : (capped ? Math.max(0, it.disp - ncv) : it.disp);
    var inp = el("input", {type:"number", inputmode:"numeric", class:"ed", value:val === 0 ? "" : val, enterkeyhint:"next"});
    var inpN = el("input", {type:"number", inputmode:"numeric", class:"ed nc", value:ncv ? ncv : "", placeholder:"0", enterkeyhint:"next"});
    function chk(){ var q = num(inp.value), n = num(inpN.value); if (capped){ if (n > it.disp){ n = it.disp; inpN.value = n; } if (q > it.disp - n) inp.value = Math.max(0, it.disp - n) || ""; } }
    inp.addEventListener("input", chk); chk();
    inpN.addEventListener("input", function(){ var n = num(inpN.value); if (capped && n > it.disp){ n = it.disp; inpN.value = n; } if (!(key in ui.fv) && capped) inp.value = Math.max(0, it.disp - n) || ""; chk(); });
    inp.addEventListener("change", function(){ chk(); ui.fv[key] = num(inp.value); ui.pend = null; });
    inpN.addEventListener("change", function(){ ui.fv[keyN] = num(inpN.value); ui.pend = null; });
    [inp, inpN].forEach(function(x){
      x.addEventListener("keydown", function(e){
        if (e.key !== "Enter" && e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
        e.preventDefault(); var k = inputs.indexOf(x), pas = e.key === "ArrowUp" ? -2 : 2, j = k + pas;
        while (inputs[j] && inputs[j].disabled) j += pas;
        if (inputs[j]) inputs[j].focus(); else if (e.key === "Enter") x.blur();
      });
      x.addEventListener("wheel", function(e){ if (document.activeElement === x) e.preventDefault(); }, {passive:false});
      x.addEventListener("input", majTotaux);
      x.addEventListener("focus", function(){ try { x.select(); } catch (e) {} var tr = x.closest("tr"); if (tr) tr.classList.add("xf"); });
      x.addEventListener("blur", function(){ var tr = x.closest("tr"); if (tr) tr.classList.remove("xf"); });
      inputs.push(x);
    });
    it.inp = inp; it.inpN = inpN; it.keyN = keyN;
    var z = function(v){ return el("td", {class:v ? "" : "z", text:fmt(v)}); };
    tb.appendChild(el("tr", {class:(it.disp ? "" : "vide") + (grp.items.length === 1 ? " x1" : "")}, grp.items.length === 1 ? grp.cell : null, el("td", {class:"l", text:l.size + (!prevS && l.cc ? " ✔" : "")}), XR ? z(it.cmd) : null, XR ? z(it.cp) : null, z(it.base), z(it.done), el("td", {class:"b" + (it.disp ? "" : " z"), text:fmt(it.disp)}), el("td", {class:"fr"}, inp), el("td", {class:"fr"}, inpN)));
  });
  if (grp) totLigne(grp);
  var t = el("table", {class:"flux xl"});
  /* comme la commande Excel (23/11/2026) : le modèle à gauche, écrit une fois sur ses tailles et leur total */
  t.appendChild(el("colgroup", null, (XR ? (PC ? [220, 70, 100, 100, 110, 100, 100, 120, 100] : [90, 38, 52, 52, 54, 50, 56, 66, 44]) : PC ? [220, 80, 130, 110, 110, 120, 100] : [96, 42, 58, 52, 62, 74, 46]).map(function(w){ return el("col", {style:"width:" + w + "px"}); })));
  t.appendChild(el("thead", null, el("tr", null, [["Modèle","l"],["Taille","l"]].concat(XR ? [["Commande",""],["Qté coupée",""]] : []).concat([[prevS ? names[prevS] : "Ordre coupe",""],[XR ? "Déjà retourné" : "Déjà passé",""],["Disponible",""],[XR ? "Retour (assemblées)" : "Conformes",""],["NC",""]]).map(function(h){ return el("th", {class:h[1], text:h[0]}); }))));
  t.appendChild(tb);
  function gather(){ var nm = [], tq = 0, tn = 0; items.forEach(function(it){ var q = num(it.inp.value), n = num(it.inpN.value); if (!q && !n) return; var mv = {id:nid("M"), date:iDate.value || today(), lineId:it.l.id, stage:stage, qty:q, nc:n, note:note.value || ""}; if (n && iMotif.value) mv.motif = iMotif.value; nm.push(mv); tq += q; tn += n; }); return {nm:nm, tq:tq, tn:tn}; }
  function gadhAsm(nm){
    if (stage !== "ret") return [];   /* GADH, ou confection de l'exosquelette chez TEK-TREND */
    var t0 = stageTotals(), n0 = ncTotals(), add = {}, out = [];
    nm.forEach(function(m){ add[m.lineId] = (add[m.lineId] || 0) + (m.qty || 0) + (m.nc || 0); });
    Object.keys(add).forEach(function(id){ var used = ((t0[id] || {}).ret || 0) + ((n0[id] || {}).ret || 0) + add[id], asm = (t0[id] || {}).asm || 0; if (asm < used) out.push({id:nid("M"), date:iDate.value || today(), lineId:id, stage:"asm", qty:used - asm, nc:0, note:"Assemblage (auto)"}); });
    return out;
  }
  function ask(next){
    if (!ready){ toast("Validez d'abord la commande (onglet Commandes)."); return; }
    var g = gather(); if (!g.nm.length){ toast("Aucune quantité à valider."); return; }
    if (g.tn && !iMotif.value){ toast("Choisissez le motif des non-conformités (NC)."); iMotif.focus(); return; }
    try { checkMoves(gadhAsm(g.nm).concat(stage === "ret" ? confAuto(g.nm) : []).concat(g.nm)); } catch (e) { toast(e.message); return; }
    ui.pend = {stage:stage, next:next, n:g.nm.length, tq:g.tq, tn:g.tn, date:iDate.value || today()}; render(true);
  }
  function doIt(){
    var g = gather(), next = ui.pend && ui.pend.next;
    var ok = commit(function(){ if (!g.nm.length) throw new Error("Aucune quantité à valider."); var ex = gadhAsm(g.nm).concat(stage === "ret" ? confAuto(g.nm) : []); checkMoves(ex.concat(g.nm)); ex.concat(g.nm).forEach(function(m){ S.moves.push(m); }); if (stage === "cp" && VUE !== "gadh" && !((S.lots[lot] || {}).envois || []).length) marquerEnvoiCoupe(lot, iDate.value || today(), "noté automatiquement à la première coupe"); ui.fv = {}; ui.pend = null; if (next && si < STG_KEYS.length - 1) ui.stage = STG_KEYS[si + 1]; });
    if (ok){ toast(names[stage] + " : " + fmt(g.tq) + " conformes" + (g.tn ? " + " + fmt(g.tn) + " NC" : "")); if (next) render(); }
  }
  if (ui.pend && ui.pend.stage === stage) v.appendChild(el("div", {class:"card confirm"}, el("h2", {text:"Confirmer le passage ?"}), el("p", {style:"margin:0 0 10px"}, el("b", {text:fmt(ui.pend.tq) + " pièces conformes"}), (ui.pend.tn ? " + " : ""), ui.pend.tn ? el("b", {text:fmt(ui.pend.tn) + " NC" + (iMotif.value ? " (" + iMotif.value + ")" : ""), style:"color:var(--bad)"}) : null, " (" + ui.pend.n + " ligne(s)) → « " + names[stage] + " » le " + dmy(ui.pend.date) + "."),
    el("div", {class:"actions"}, el("button", {class:"btn", text:"Confirmer", onclick:doIt}), el("button", {class:"btn sec", text:"Annuler", onclick:function(){ ui.pend = null; render(true); }}))));
  v.appendChild(el("div", {class:"actions"},
    el("button", {class:"btn", text:"Valider l'étape", onclick:function(){ ask(false); }}),
    VUE === "gadh" ? null : el("button", {class:"btn sec", text:"Valider et suivant ▶", onclick:function(){ ask(true); }}),
    el("button", {class:"btn sec", text:"Tout le disponible", onclick:function(){ ui.fv = {}; ui.pend = null; render(true); }}),
    el("button", {class:"btn sec", text:"Vider", onclick:function(){ items.forEach(function(it){ ui.fv[it.l.id + stage] = 0; ui.fv[it.keyN] = 0; }); ui.pend = null; render(true); }}),
    VUE === "gadh" && stage !== "ret" ? null : el("button", {class:"btn sec", "data-corr":"1", text:"✏️ Corriger les quantités passées", onclick:function(){ ui.fcorr = stage; ui.fcv = {}; ui.pend = null; render(true); }}),
    (VUE === "gadh" || !capped) ? null : el("button", {class:"btn sec", "data-ch2":"1", text:"♻ Reste en 2e choix", title:"Passer les pièces restantes en 2e choix : elles sont retirées de la commande", onclick:function(){ ui.fch2 = stage; ui.f2v = {}; ui.pend = null; render(true); }})));
  if (stage === "cp" && VUE !== "gadh"){
    var anyClosed = rows.some(function(l){ return l.cc; });
    v.appendChild(el("div", {class:"actions"},
      confirmBtn("Clôturer la coupe (écart accepté)", "sec", function(){ commit(function(){ rows.forEach(function(l){ var tt = tot[l.id] || {}, nn = ncT[l.id] || {}; if ((tt.cp || 0) + (nn.cp || 0) > 0) l.cc = 1; }); }, "Coupe clôturée : plus rien à couper pour ces lignes"); }),
      anyClosed ? confirmBtn("Rouvrir la coupe", "sec", function(){ commit(function(){ rows.forEach(function(l){ l.cc = 0; }); }, "Coupe rouverte"); }) : null));
  }
  if (capped && items.length && items.every(function(it){ return it.disp === 0; })){
    var nxt = si < STG_KEYS.length - 1 ? STG_KEYS[si + 1] : null;
    v.appendChild(el("div", {class:"msg", style:"margin-bottom:10px;background:#fff3cd;border:1px solid #e7cf6a;color:#4a3b00"},
      el("b", {text:"Rien à saisir à cette étape : "}), "tout ce qui était disponible est déjà passé (colonne « Déjà passé »). Les cases sont bloquées. ",
      nxt ? el("button", {class:"btn small", style:"margin-top:8px", text:"Aller à l'étape suivante ▶", onclick:function(){ ui.stage = nxt; ui.pend = null; render(true); }}) : null,
      " ", el("button", {class:"btn small sec", style:"margin-top:8px", text:"✏️ Corriger les quantités passées", onclick:function(){ ui.fcorr = stage; ui.fcv = {}; ui.pend = null; render(true); }}),
      VUE === "gadh" ? null : " ", VUE === "gadh" ? null : el("button", {class:"btn small sec", "data-ch2":"1", style:"margin-top:8px", text:"♻ 2e choix", onclick:function(){ ui.fch2 = stage; ui.f2v = {}; ui.pend = null; render(true); }})));
    items.forEach(function(it){ it.inp.disabled = true; it.inpN.disabled = true; it.inp.placeholder = "—"; it.inpN.placeholder = "—"; });
  } else {
    items.forEach(function(it){ if (capped && it.disp === 0){ it.inp.disabled = true; it.inpN.disabled = true; it.inp.placeholder = "—"; it.inpN.placeholder = "—"; } });
  }
  majTotaux();
  v.appendChild(el("div", {class:"tw xlz"}, t));
  v.appendChild(el("p", {class:"mut", text:"Astuce : Entrée ou ↓ pour descendre à la taille suivante, ↑ pour remonter (comme dans Excel)."}));
  v.appendChild(el("p", {class:"mut", text:stage === "cp" ? "La coupe peut couper plus ou moins que l'ordre de coupe : « Clôturer la coupe » accepte l'écart. Saisissez les pièces non conformes (NC) dans la colonne NC." : "Conformes + NC ne peuvent pas dépasser le disponible. Si vous saisissez des NC, les conformes se réduisent automatiquement. À l'emballage, la quantité proposée est celle qui est sortie du contrôle (conformes uniquement)."}));
  }

  v.appendChild(datesPassagesCard(lot, rows, stage, names));
  if (stage === "gadh" || stage === "ret") v.appendChild(bonsCard(lot, stage));
  if (VUE === "gadh" && stage === "ret") v.appendChild(bonsCard(lot, "gadh"));
  if (VUE !== "gadh" && (stage === "emb" || stage === "exp")) cartonsCards(lot, rows).forEach(function(c){ v.appendChild(c); });
  var jr = el("div", {class:"card"}, el("h2", {text:"Derniers mouvements"})), shown = 0;
  for (var i = S.moves.length - 1; i >= 0 && shown < 40; i--){
    (function(m){
      var l = lineById(m.lineId); if (!l || l.lot !== lot) return;
      shown++;
      jr.appendChild(el("div", {class:"ocard", style:"padding:8px 10px;margin-bottom:8px"},
        el("div", {class:"top", style:"margin-bottom:4px"}, el("div", {class:"nm", text:l.lib + " · " + l.size}), el("div", {style:"font-family:var(--cond);font-weight:600;color:" + (m.qty < 0 ? "var(--bad)" : "var(--ink)"), text:(m.qty > 0 ? "+" : "") + m.qty + (m.nc ? " · NC " + m.nc : "")})),
        el("div", {class:"mut", text:l.client + " · " + (names[m.stage] || m.stage) + (m.motif ? " · NC : " + m.motif : "") + (m.note ? " · " + m.note : "")}),
        (function(){ var di = el("input", {type:"date", value:m.date, style:"margin-top:4px;max-width:170px"}); di.addEventListener("change", function(){ if (!di.value) return; m.date = di.value; persist(); toast("Date modifiée"); }); return di; })(),
        el("div", {style:"text-align:right;margin-top:4px"}, confirmBtn("Annuler", "bad", function(){ commit(function(){ checkMoves([], m.id); S.moves = S.moves.filter(function(x){ return x.id !== m.id; }); }, "Mouvement annulé"); }))));
    })(S.moves[i]);
  }
  if (!shown) jr.appendChild(el("p", {class:"mut", text:"Aucun mouvement enregistré."}));
  v.appendChild(jr);
}

/* --- 0. Tableau de bord : commandes en cours et leur statut --- */
function statusOf(C){
  if (!C.q) return {txt:"—", cls:"na", done:false};
  if (C.rest === 0) return {txt:"Terminée", cls:"ok", done:true};
  if (C.closed) return {txt:"Clôturée (écart " + fmt(C.rest) + ")", cls:"ok", done:true};
  var hi = -1; STG_KEYS.forEach(function(k, i){ if ((C.t[k] || 0) > 0) hi = i; });
  if (hi < 0) return C.ready ? (C.envoi ? {txt:"Envoyée au centre de coupe", cls:"wip", done:false} : {txt:"Prête — à envoyer au centre de coupe", cls:"wip", done:false}) : {txt:"Reçue — à vérifier et valider", cls:"na", done:false};
  var full = C.t[STG_KEYS[hi]] >= (hi === 0 ? C.cut : C.q);
  return {txt:STAGE_STATUS[hi] + (full ? " (complète)" : " (partielle)"), cls:"wip", done:false};
}
function dashData(){
  var tot = stageTotals(), lots = {};
  S.lines.forEach(function(l){ if (VUE === "gadh" && horsGadh(l)) return; var L = lots[l.lot] || (lots[l.lot] = {lot:l.lot, year:l.year, lines:[], byc:{}}); L.lines.push(l); (L.byc[l.client] = L.byc[l.client] || []).push(l); });
  return Object.keys(lots).sort().reverse().map(function(k){
    var L = lots[k], ready = lotReady(k), info = S.lots[k] || {};
    var cl = Object.keys(L.byc).sort().map(function(c){ var C = sumStates(L.byc[c], tot); C.client = c; C.ready = ready; C.closed = !!info.closed; C.envoi = !!(info.envois && info.envois.length); C.st = statusOf(C); return C; });
    var all = sumStates(L.lines, tot); all.ready = ready; all.closed = !!info.closed; all.envoi = !!(info.envois && info.envois.length);
    return {lot:L.lot, year:L.year, ready:ready, received:info.received, clients:cl, all:all, st:statusOf(all)};
  });
}
/* ---------- Portefeuille des commandes, comme un ERP (24/11/2026) ----------
   Une ligne par commande : client, pièces, dates (commande, livraison prévue), cycle de la commande
   (coupe → assemblage → confection → contrôle → emballage → expédition, avec la date de début de chaque
   étape), avancement, reste à expédier, retard. Filtres En cours / Terminées / Toutes et recherche.
   Cycle complet (24/11/2026) : Confirmée (commande validée) → fabrication → Facturée (facture d'export émise)
   → Payée (factures soldées), lu dans la facturation ; une commande n'est « terminée » qu'une fois payée. */
function fmtEur(x){ return (Math.round((x || 0) * 100) / 100).toLocaleString("fr-FR", {minimumFractionDigits:2, maximumFractionDigits:2}) + " €"; }
/* factures liées aux exports qui contiennent des pièces de la commande (lues dans la facturation, lecture seule) */
function facturesDuLot(lot, F){
  var ex = {};
  (S.exports || []).forEach(function(e){ (e.cartons || []).forEach(function(c){ (c.it || []).forEach(function(x){ var l = lineById(x[0]); if ((l && l.lot === lot) || x[2] === lot) ex[e.id] = 1; }); }); });
  return (F || []).filter(function(f){ return ex[f.exportId]; });
}
function etapeCommerciale(d, F){
  var L = S.lots[d.lot] || {}, fs = facturesDuLot(d.lot, F), em = fs.filter(function(f){ return f.statut !== "brouillon"; });
  var ttc = 0, reste = 0; em.forEach(function(f){ ttc += f.ttc; reste += f.reste; });
  var paye = em.length > 0 && reste < 0.005, retard = em.some(function(f){ return f.statut === "retard"; });
  return {confirmee:!!(L.ready || lotReady(d.lot)), dateConf:L.ready || "", facturee:em.length > 0, brouillon:fs.length > 0 && !em.length, payee:paye, partielle:em.some(function(f){ return f.statut === "partielle"; }), retardPaiement:retard, ttc:ttc, reste:reste, factures:fs};
}
function cycleLot(d){
  var lot = d.lot, deb = {}, q = d.all.q || 0, t = d.all.t, lineLot = {};
  S.lines.forEach(function(l){ if (l.lot === lot) lineLot[l.id] = 1; });
  S.moves.forEach(function(m){ if (!lineLot[m.lineId] || !(m.qty > 0)) return; var k = m.stage === "asm" ? "gadh" : m.stage; if (!deb[k] || m.date < deb[k]) deb[k] = m.date; });
  var fab = [["cp", "Coupe"], ["gadh", "Assemblage"], ["ret", "Confection"], ["ctl", "Contrôle"], ["emb", "Emballage"], ["exp", "Expédition"]].map(function(e){
    var k = e[0], v = k === "gadh" ? Math.max(t.gadh || 0, t.asm || 0) : (t[k] || 0), cible = q;   /* coupe faite dès que la quantité commandée est coupée */
    var fini = d.st.done && k === "exp";
    return {k:k, nom:e[1], v:v, pct:cible ? Math.min(100, Math.round(v / cible * 100)) : 0, fait:fini || (cible > 0 && v >= cible), deb:deb[k] || "", info:fmt(v) + " pièce(s)"};
  });
  var C = d.com || {};
  var conf = {k:"conf", nom:"Confirmée", fait:!!C.confirmee, v:C.confirmee ? 1 : 0, pct:C.confirmee ? 100 : 0, deb:C.dateConf ? String(C.dateConf).slice(0, 10) : "", info:C.confirmee ? "commande vérifiée et validée" : "à vérifier et valider (onglet Commandes)"};
  var fac = {k:"fact", nom:"Facturée", fait:!!C.facturee, v:C.facturee || C.brouillon ? 1 : 0, pct:C.brouillon ? 50 : 0, deb:"", info:C.facturee ? C.factures.filter(function(f){ return f.statut !== "brouillon"; }).map(function(f){ return f.numero; }).join(", ") + " · " + fmtEur(C.ttc) : C.brouillon ? "facture en brouillon (pas encore émise)" : "pas encore facturée"};
  var pay = {k:"paye", nom:"Payée", fait:!!C.payee, v:C.payee || C.partielle ? 1 : 0, pct:C.partielle ? 50 : 0, deb:"", info:C.payee ? "payée" : C.facturee ? "reste à encaisser " + fmtEur(C.reste) + (C.retardPaiement ? " (paiement en retard)" : "") : "—"};
  return [conf].concat(fab).concat([fac, pay]);
}
function portefeuille(data){
  ui.pf = ui.pf || {f:"cours", q:""};
  var box = el("div", {class:"card pf"});
  var head = el("div", {class:"pf-head"}, el("h2", {style:"margin:0", text:"Portefeuille des commandes"}));
  var seg = el("div", {class:"seg", style:"margin:0"});
  [["cours", "En cours"], ["fini", "Terminées"], ["tout", "Toutes"]].forEach(function(x){ seg.appendChild(el("button", {class:ui.pf.f === x[0] ? "on" : "", text:x[1], onclick:function(){ ui.pf.f = x[0]; render(); }})); });
  var rq = el("input", {type:"search", placeholder:"🔍 N° de commande, client…", value:ui.pf.q || "", style:"max-width:240px;height:36px"});
  rq.addEventListener("input", function(){ ui.pf.q = rq.value; filtrer(); });
  head.appendChild(seg); head.appendChild(rq); box.appendChild(head);
  var auj = today(), tw = el("div", {class:"pf-tw"}), t = el("table", {class:"pf-t"});
  var FX = []; try { if (HOST && typeof HOST.facturesExports === "function") FX = HOST.facturesExports() || []; } catch (e) {}
  data.forEach(function(d){ d.com = etapeCommerciale(d, FX); });
  t.appendChild(el("thead", null, el("tr", null, ["Commande", "Destination", "Pièces", "Commandée", "Livraison", "Cycle : commande → fabrication → facture → paiement", "Avancement", "Reste à produire", "État", ""].map(function(x){ return el("th", {text:x}); }))));
  var tb = el("tbody"), lignes = [];
  data.slice().sort(function(a, b){ var la = (S.lots[a.lot] || {}).livraison || "9999", lb = (S.lots[b.lot] || {}).livraison || "9999"; return (a.st.done - b.st.done) || (la < lb ? -1 : la > lb ? 1 : 0) || (a.lot < b.lot ? 1 : -1); }).forEach(function(d){
    var L = S.lots[d.lot] || {}, q = d.all.q || 0, cy = cycleLot(d), t2 = d.all.t;
    var av = q ? Math.min(100, Math.round(Math.max(t2.ctl || 0, t2.emb || 0, t2.exp || 0) / q * 100)) : 0;
    var retard = !d.st.done && L.livraison && L.livraison < auj ? Math.round((new Date(auj) - new Date(L.livraison)) / 864e5) : 0;
    var proche = !d.st.done && !retard && L.livraison ? Math.round((new Date(L.livraison) - new Date(auj)) / 864e5) : null;
    var C = d.com, ap = !d.st.done ? null : C.payee ? {t:"✔ Payée", c:"ok"} : C.retardPaiement ? {t:"Paiement en retard", c:"bad"} : C.facturee ? {t:"Facturée · à encaisser", c:"warn"} : {t:"Expédiée · à facturer", c:"warn"};
    var etat = ap ? ap : retard ? {t:"En retard de " + retard + " j", c:"bad"} : (proche !== null && proche <= 7) ? {t:"Livraison dans " + proche + " j", c:"warn"} : {t:d.st.txt, c:"wip"};
    var cyc = el("div", {class:"pf-cy"});
    cy.forEach(function(e){ cyc.appendChild(el("span", {class:"pf-et " + (e.fait ? "fait" : e.v > 0 ? "cours" : "") + (e.k === "paye" && d.com.retardPaiement ? " retard" : ""), title:e.nom + " : " + e.info + (e.k !== "conf" && e.k !== "fact" && e.k !== "paye" ? ", " + e.pct + " %" : "") + (e.deb ? " · " + (e.k === "conf" ? "le " : "commencée le ") + dmy(e.deb) : ""), style:e.fait || !e.v ? "" : "--p:" + e.pct + "%"}, el("i", null), el("small", {text:e.nom}))); });
    var tr = el("tr", {class:"pf-" + (d.st.done ? "fini" : "cours"), "data-q":(d.lot + " " + d.clients.map(function(c){ return c.client; }).join(" ")).toLowerCase()});
    tr.appendChild(el("td", {class:"pf-n"}, el("b", {text:d.lot}), typeof libelleCommande === "function" && libelleCommande(d.lot) ? el("small", {text:libelleCommande(d.lot)}) : null));
    tr.appendChild(el("td", {text:d.clients.map(function(c){ return c.client; }).join(" + ")}));
    tr.appendChild(el("td", {class:"num", text:fmt(q)}));
    tr.appendChild(el("td", {text:L.dc ? dmy(L.dc) : (L.received ? dmy(String(L.received).slice(0, 10)) : "—")}));
    tr.appendChild(el("td", {class:retard ? "pf-rouge" : "", text:L.livraison ? dmy(L.livraison) : "—"}));
    tr.appendChild(el("td", null, cyc));
    tr.appendChild(el("td", null, el("div", {class:"pf-av"}, el("div", {class:"pf-bar"}, el("i", {style:"width:" + av + "%"})), el("b", {text:av + " %"}))));
    tr.appendChild(el("td", {class:"num", title:"Reste à expédier : " + fmt(d.all.rest), text:fmt(d.all.restProd)}));
    tr.appendChild(el("td", null, el("span", {class:"pill " + etat.c, text:etat.t})));
    var fx = C.factures[C.factures.length - 1];
    tr.appendChild(el("td", {style:"display:flex;gap:6px"}, el("button", {class:"btn small", text:"Ouvrir ▸", onclick:function(){ ui.lot = d.lot; ui.tab = "flux"; ui.fv = {}; render(); }}),
      fx && HOST && typeof HOST.ouvrirFacture === "function" ? el("button", {class:"btn small sec", text:"🧾", title:"Ouvrir la facture " + (fx.numero || ""), onclick:function(){ HOST.ouvrirFacture(fx.id); }}) : null));
    tb.appendChild(tr); lignes.push({tr:tr, d:d});
  });
  var vide = el("tr", null, el("td", {colspan:"10", class:"mut", style:"text-align:center;padding:16px", text:"Aucune commande ne correspond."}));
  tb.appendChild(vide);
  function filtrer(){
    var qq = String(ui.pf.q || "").trim().toLowerCase(), n = 0;
    lignes.forEach(function(x){ var clos = !!x.d.st.done && (x.d.com.payee || !HOST);   /* terminée = expédiée et payée (sans facturation : expédiée) */ var ok = (ui.pf.f === "tout" || (ui.pf.f === "fini") === clos) && (!qq || x.tr.getAttribute("data-q").indexOf(qq) >= 0); x.tr.style.display = ok ? "" : "none"; if (ok) n++; });
    vide.style.display = n ? "none" : "";
  }
  t.appendChild(tb); tw.appendChild(t); box.appendChild(tw); filtrer();
  return box;
}
function vDash(v){
  var data = dashData();
  if (!data.length){
    v.appendChild(el("div", {class:"card"}, el("h2", {text:"Aucune commande"}), el("p", {class:"mut", text:"Importez la commande PERCKO ou saisissez-la dans l'onglet Commandes : elle apparaîtra ici avec son statut."}),
      VUE === "gadh" ? null : el("button", {class:"btn", text:"Aller aux commandes", onclick:function(){ ui.tab = "cmd"; render(); }})));
    return;
  }
  var G = VUE === "gadh";
  function gOk(d){ return (d.all.t.gadh || 0) > 0 && (d.all.t.ret || 0) >= d.all.t.gadh; }
  var run = data.filter(function(d){ return G ? !gOk(d) : !d.st.done; }), fin = data.filter(function(d){ return G ? gOk(d) : d.st.done; });
  var rest = 0, restP = 0; run.forEach(function(d){ rest += G ? Math.max(0, (d.all.t.gadh || 0) - (d.all.t.ret || 0)) : d.all.rest; restP += d.all.restProd || 0; });
  /* 05/12/2026 : le reste à produire baisse dès que des pièces sont contrôlées ou emballées ; le reste à expédier seulement à l'expédition */
  v.appendChild(el("div", {class:"stat"}, el("div", null, el("b", {text:String(run.length)}), el("span", {text:"commande(s) en cours"})),
    G ? null : el("div", null, el("b", {text:fmt(restP)}), el("span", {text:"pièces restant à produire"})),
    el("div", null, el("b", {text:fmt(rest)}), el("span", {text:G ? "pièces encore à la GADH" : "pièces restant à expédier"}))));
  if (!G) v.appendChild(portefeuille(data));
  var act = lotActivite(), alerts = [];
  run.forEach(function(d){ d.alertes = lotAlertes(d, act[d.lot] || {}); d.alertes.forEach(function(a){ alerts.push({d:d, a:a}); }); });
  if (alerts.length){
    alerts.sort(function(x, y){ return (x.a.niv === "bad" ? 0 : 1) - (y.a.niv === "bad" ? 0 : 1); });
    var ac = el("div", {class:"card", id:"alertes"}, el("h2", {text:"À surveiller (" + alerts.length + ")"}));
    alerts.forEach(function(x){ ac.appendChild(el("button", {class:"alerte " + x.a.niv, onclick:function(){ ui.lot = x.d.lot; ui.tab = x.a.tab || "flux"; if (x.a.stage) ui.stage = x.a.stage; ui.sxOpen = !!x.a.stage; ui.fv = {}; ui.pend = null; render(); }}, el("b", {text:x.d.lot}), el("span", {text:x.a.txt}))); });
    v.appendChild(ac);
  }
  function card(d){
    var c = el("div", {class:"card ord " + d.st.cls});
    c.appendChild(el("div", {class:"top2"}, el("div", null, el("h2", {style:"margin:0", text:d.lot}), el("div", {class:"mut", text:"PERCKO" + (d.year ? " · " + d.year : "") + " · " + fmt(d.all.q) + " pièces" + (d.received ? " · reçue le " + dmy(d.received) : "") + (!G && (S.lots[d.lot] || {}).livraison ? " · livraison prévue le " + dmy(S.lots[d.lot].livraison) : "")})), el("span", {class:"pill " + (G ? "" : d.st.cls), text:G ? (gOk(d) ? "Retour complet" : (d.all.t.ret > 0 ? "Retour partiel" : ((d.all.t.gadh || 0) > 0 ? "À la GADH" : "Pas encore envoyée"))) : d.st.txt})));
    if (d.alertes && d.alertes.length){ var pr = el("div", {style:"display:flex;gap:6px;flex-wrap:wrap;margin-top:8px"}); d.alertes.forEach(function(a){ pr.appendChild(el("span", {class:"pill " + a.niv, text:"⚠ " + a.court})); }); c.appendChild(pr); }
    if (G){ var sg = d.all.t.gadh || 0, rt = d.all.t.ret || 0, pc2 = sg ? Math.min(100, Math.round(rt / sg * 100)) : 0;
      c.appendChild(el("div", {class:"cl"}, el("div", {class:"mut", style:"margin-bottom:6px", text:"Retournées " + fmt(rt) + " / " + fmt(sg) + " envoyées à la GADH"}), el("div", {style:"height:10px;background:var(--sub);border-radius:6px;overflow:hidden"}, el("i", {style:"display:block;height:100%;background:var(--acc);width:" + pc2 + "%"})))); }
    else c.appendChild(el("div", {class:"cl"}, el("div", {class:"mut", style:"margin-bottom:6px", text:"Où sont les pièces ?"}), stateBar(d.all.sv, d.all.nc)));
    if (d.clients.length > 1 && !G) d.clients.forEach(function(C){
      c.appendChild(el("div", {class:"cl"}, el("div", {class:"top2"}, el("b", {text:C.client}), el("span", {class:"mut", text:fmt(C.q) + " pièces · reste " + fmt(C.rest)}), el("span", {class:"pill " + C.st.cls, text:C.st.txt}))));
    });
    var bt = el("div", {style:"display:flex;gap:8px;flex-wrap:wrap;margin-top:10px"});
    if (!d.ready && VUE !== "gadh") bt.appendChild(el("button", {class:"btn small", text:"Vérifier et valider", onclick:function(){ ui.lot = d.lot; ui.tab = "cmd"; render(); }}));
    bt.appendChild(el("button", {class:"btn small" + (d.ready ? "" : " sec"), text:G ? "Saisir le retour" : "Faire avancer", onclick:function(){ ui.lot = d.lot; ui.tab = "flux"; ui.fv = {}; render(); }}));
    if (VUE !== "gadh" && d.ready && d.all.rest > 0 && d.all.t.exp > 0) bt.appendChild(confirmBtn("Clôturer avec écart", "sec", function(){ commit(function(){ ensureLot(d.lot); S.lots[d.lot].closed = today(); }, "Commande clôturée avec écart"); }));
    bt.appendChild(el("button", {class:"btn small sec", text:"Suivi", onclick:function(){ ui.lot = d.lot; ui.tab = "suivi"; render(); }}));
    bt.appendChild(el("button", {class:"btn small sec", text:"Fiches", onclick:function(){ ui.lot = d.lot; ui.tab = "fiche"; render(); }}));
    c.appendChild(bt);
    return c;
  }
  if (run.length) { v.appendChild(el("h2", {style:"font-size:15px;margin:4px 0 8px", text:"Commandes en cours"})); run.forEach(function(d){ v.appendChild(card(d)); }); }
  else v.appendChild(el("div", {class:"card"}, el("p", {class:"mut", text:G ? "Aucune commande en cours : tout est retourné." : "Aucune commande en cours : tout est expédié."})));
  if (fin.length) v.appendChild(el("div", {class:"card"}, el("p", {class:"mut", style:"margin:0 0 8px", text:fin.length + " commande(s) terminée(s) archivée(s)."}), el("button", {class:"btn small sec", text:"Ouvrir l'archive", onclick:function(){ ui.tab = "arch"; render(); }})));
}

/* alertes d'une commande en cours : livraison (retard / proche), pièces bloquées à la GADH, commande sans mouvement */
function lotActivite(){
  var lm = {}, o = {}, exoId = {}; S.lines.forEach(function(l){ lm[l.id] = l.lot; if (horsGadh(l)) exoId[l.id] = 1; });
  S.moves.forEach(function(m){ var lot = lm[m.lineId]; if (!lot) return; var a = o[lot] || (o[lot] = {last:"", lastG:""}); if (m.date > a.last) a.last = m.date; if ((m.stage === "gadh" || m.stage === "asm" || m.stage === "ret") && m.date > a.lastG && !exoId[m.lineId]) a.lastG = m.date; });
  return o;
}
function joursDepuis(d){ return Math.round((new Date(today() + "T00:00:00") - new Date(String(d).slice(0, 10) + "T00:00:00")) / 86400000); }
function lotAlertes(d, act){
  var out = [], L = S.lots[d.lot] || {}, A = S.alertes || {proche:3, bloque:7}, G = VUE === "gadh";
  if (!G && L.livraison && d.all.rest > 0){
    var j = -joursDepuis(L.livraison);
    if (j < 0) out.push({niv:"bad", court:"Retard " + (-j) + " j", txt:"En retard de " + (-j) + " jour(s) : livraison prévue le " + dmy(L.livraison) + ", reste " + fmt(d.all.rest) + " pièce(s) à expédier."});
    else if (j <= A.proche) out.push({niv:"warn", court:j === 0 ? "Livraison aujourd'hui" : "Livraison J-" + j, txt:(j === 0 ? "Livraison prévue aujourd'hui" : "Livraison dans " + j + " jour(s), le " + dmy(L.livraison)) + " : reste " + fmt(d.all.rest) + " pièce(s) à expédier."});
  }
  var compl = G ? 0 : complementCoupe(d.lot);
  if (compl) out.push({niv:"warn", court:"Complément coupe", txt:fmt(compl) + " pièce(s) ajoutée(s) après l'envoi : complément à envoyer au centre de coupe.", stage:"env"});
  var chez = (d.all.sv[2] || 0) + (d.all.sv[3] || 0);
  if (chez > 0 && act.lastG && joursDepuis(act.lastG) >= A.bloque){
    var jg = joursDepuis(act.lastG);
    out.push({niv:"warn", court:"GADH " + jg + " j", txt:fmt(chez) + " pièce(s) à la GADH sans retour depuis " + jg + " jours.", stage:"ret"});
  } else if (!G){
    var ref = act.last || (d.ready ? (L.ready || "") : (L.received || "")), jb = ref ? joursDepuis(ref) : 0;
    if (ref && jb >= A.bloque) out.push({niv:"warn", court:"Bloquée " + jb + " j", txt:d.ready ? "Aucun mouvement depuis " + jb + " jours (" + d.st.txt.toLowerCase() + ")." : "Reçue il y a " + jb + " jours et pas encore validée.", tab:d.ready ? "flux" : "cmd"});
  }
  return out;
}

/* --- Archive : commandes terminées, même format que le suivi --- */
function lastShip(lot){ var d = ""; S.moves.forEach(function(m){ var l = lineById(m.lineId); if (l && l.lot === lot && m.stage === "exp" && m.date > d) d = m.date; }); return d; }
function vArch(v){
  /* Archive : commandes terminées, et exports validés (expédiés) avec tous leurs détails */
  if (VUE !== "gadh" && typeof window.vExportsArchive === "function"){
    var nX = (S.exports || []).filter(function(x){ return x.st === "fini"; }).length;
    if (!ui.amodeX) ui.amodeX = "cmd";
    var sa = el("div", {class:"seg", style:"margin-bottom:10px"});
    [["cmd", "Commandes terminées"], ["exp", "Exports expédiés (" + nX + ")"]].forEach(function(x){ sa.appendChild(el("button", {class:ui.amodeX === x[0] ? "on" : "", text:x[1], onclick:function(){ ui.amodeX = x[0]; if (x[0] === "exp") ui.xpa = {}; render(); }})); });
    v.appendChild(sa);
    if (ui.amodeX === "exp"){ window.vExportsArchive(v); return; }
  }
  var fin = dashData().filter(function(d){ return d.st.done; });
  if (!fin.length){ v.appendChild(el("div", {class:"card"}, el("h2", {text:"Archive vide"}), el("p", {class:"mut", text:"Les commandes entièrement expédiées (reste à livrer = 0) arrivent ici automatiquement."}))); return; }
  var lots = fin.map(function(d){ return d.lot; });
  if (lots.indexOf(ui.alot) < 0) ui.alot = lots[0];
  var d = fin.filter(function(x){ return x.lot === ui.alot; })[0];
  v.appendChild(el("div", {class:"card"}, el("h2", {text:"Commandes terminées (" + fin.length + ")"}), (function(){ var sl = el("select"); fin.forEach(function(x){ var o = el("option", {value:x.lot, text:x.lot + " — " + fmt(x.all.q) + " pièces · expédiée le " + dmy(lastShip(x.lot))}); sl.appendChild(o); }); sl.value = ui.alot; sl.addEventListener("change", function(){ ui.alot = sl.value; render(); }); return sl; })(), pager(lots, ui.alot, function(k){ ui.alot = k; render(); })));
  if (VUE !== "gadh" && window.etatCommandeBoutons) v.appendChild(window.etatCommandeBoutons(ui.alot));
  v.appendChild(el("div", {class:"actions"}, el("button", {class:"btn sec", text:"Exporter en Excel", onclick:function(){ exportFlux(ui.alot, "Archive", false); }}), el("button", {class:"btn sec", text:"Exporter en PDF", onclick:function(){ exportFlux(ui.alot, "Archive", true); }})));
  var closedI = S.lots[ui.alot] && S.lots[ui.alot].closed;
  if (closedI && VUE !== "gadh") v.appendChild(el("div", {class:"msg", text:"Clôturée le " + dmy(closedI) + " avec un écart de " + fmt(d.all.rest) + " pièce(s) sur la quantité commandée. ", }, confirmBtn("Rouvrir la commande", "sec", function(){ commit(function(){ S.lots[ui.alot].closed = ""; }, "Commande rouverte"); })));
  if (!ui.amode) ui.amode = "q";
  var am = el("div", {class:"seg"});
  [["q","Flux"],["s","Situation"],["n","NC"],["d","Dates"]].forEach(function(x){ am.appendChild(el("button", {class:ui.amode === x[0] ? "on" : "", text:x[1], onclick:function(){ ui.amode = x[0]; render(); }})); });
  v.appendChild(am);
  v.appendChild(el("div", {class:"xlwrap tall"}, gridHTML(fluxGrid(ui.alot, ui.amode))));
  v.appendChild(el("p", {class:"mut", text:"Commande archivée : même tableau que le suivi, avec les dates de chaque étape (plusieurs dates possibles par étape)."}));
}
/* --- Réglages --- */
function vReg(v){
  var mode = storageMode === "groupe" ? "Données partagées dans l'application du groupe (TEK-TREND et GADH), synchronisées sur tous les appareils." : storageMode === "base" ? "Données conservées dans votre espace (disponibles sur tous vos appareils connectés)." : "Données conservées seulement dans la mémoire de ce téléphone. Faites des sauvegardes.";
  v.appendChild(el("div", {class:"card"}, el("h2", {text:"Enregistrement"}), el("p", {class:"mut", text:mode}),
    el("p", null, el("button", {class:"btn sec", text:"Télécharger une sauvegarde", onclick:function(){ saveFile("sauvegarde_percko_" + today().replace(/-/g,"") + ".json", JSON.stringify(desiredDocs())); }})),
    el("label", {class:"mut", text:"Restaurer une sauvegarde (.json)"}), el("input", {type:"file", accept:".json", id:"fRestore"}),
    el("p", null, confirmBtn("Restaurer", "bad", function(){
      var f = document.getElementById("fRestore").files[0]; if (!f){ toast("Choisissez un fichier .json"); return; }
      var rd = new FileReader(); rd.onload = function(){ try { applyDocs(JSON.parse(rd.result)); } catch (e) { toast("Sauvegarde invalide"); return; } persist(); toast("Sauvegarde restaurée"); render(); }; rd.readAsText(f);
    }))));
  var c1 = el("div", {class:"card"}, el("h2", {text:"Marges de coupe par modèle"}), el("p", {class:"mut", text:"Commande < seuil 1 : + marge 1 ; sinon < seuil 2 : + marge 2 ; sinon + marge 3. La ligne * vaut pour les modèles non listés."}));
  var t1 = el("table"), tb1 = el("tbody");
  t1.appendChild(el("thead", null, el("tr", null, ["Modèle","Seuil 1","Marge 1","Seuil 2","Marge 2","Marge 3",""].map(function(h, i){ return el("th", {class:i === 0 ? "l sticky" : "", text:h}); }))));
  function ruleRow(r){
    var tr = el("tr"), ins = {};
    ins.model = el("input", {value:r.model, style:"width:150px;text-align:left"}); tr.appendChild(el("td", {class:"l sticky"}, ins.model));
    ["s1","m1","s2","m2","m3"].forEach(function(k){ ins[k] = el("input", {type:"number", value:r[k]}); ins[k].className = "ed"; tr.appendChild(el("td", null, ins[k])); });
    tr.appendChild(el("td", null, el("button", {class:"btn small bad", text:"×", onclick:function(){ tb1.removeChild(tr); }})));
    tr._get = function(){ return {model:cleanTxt(ins.model.value), s1:num(ins.s1.value), m1:num(ins.m1.value), s2:num(ins.s2.value), m2:num(ins.m2.value), m3:num(ins.m3.value)}; };
    return tr;
  }
  S.rules.forEach(function(r){ tb1.appendChild(ruleRow(r)); }); t1.appendChild(tb1);
  c1.appendChild(el("div", {class:"tw"}, t1));
  c1.appendChild(el("p", null, el("button", {class:"btn sec small", text:"+ Ajouter un modèle", onclick:function(){ tb1.appendChild(ruleRow({model:"", s1:100, m1:5, s2:400, m2:10, m3:20})); }}), " ",
    el("button", {class:"btn small", text:"Enregistrer les marges", onclick:function(){ S.rules = Array.prototype.map.call(tb1.children, function(tr){ return tr._get(); }).filter(function(r){ return r.model; }); persist(); toast("Marges enregistrées"); }})));
  v.appendChild(c1);

  var c2 = el("div", {class:"card"}, el("h2", {text:"Nomenclature : tissus et consommations (m par pièce)"}));
  var nf = el("input", {type:"file", accept:".xlsx", id:"fNomen"});
  c2.appendChild(nf);
  c2.appendChild(el("p", {class:"mut", text:"Import Excel : entêtes Modèle, Libellé, Taille, Tissu_1, Tissu_2, Conso_Coupe_m, Conso_Assemblage_m, Conso_Assemblage_T2_m, Conso_Colle (facultatif). Remplace toute la nomenclature. Colle = consommation de colle adhésive par pièce à l'assemblage (GADH), dans l'unité choisie plus bas."}));
  c2.appendChild(el("p", null, confirmBtn("Importer la nomenclature", "sec", function(){
    if (!nf.files.length){ toast("Choisissez un fichier .xlsx"); return; }
    readWorkbook(nf.files[0]).then(function(sh){ var n = importNomen(sh); S.nomen = n; S.lines.forEach(function(l){ var m = modelOf(l.lib); if (m) l.model = m; }); persist(); toast(n.length + " lignes importées"); render(); }).catch(function(e){ toast(e.message); });
  })));
  var filt = el("input", {placeholder:"Filtrer par libellé…", id:"nFilt"});
  c2.appendChild(filt);
  var t2 = el("table"), tb2 = el("tbody");
  t2.appendChild(el("thead", null, el("tr", null, ["Libellé","Taille","Modèle","Tissu 1","Tissu 2","Coupe","Assem.","Ass. T2","Colle",""].map(function(h, i){ return el("th", {class:i === 0 ? "l sticky" : "", text:h}); }))));
  function nRow(n){
    var tr = el("tr"), ins = {};
    [["lib",210,"sticky"],["size",50],["model",130],["t1",110],["t2",110]].forEach(function(f){ ins[f[0]] = el("input", {value:n[f[0]] || "", style:"width:" + f[1] + "px;text-align:left"}); tr.appendChild(el("td", {class:"l " + (f[2] || "")}, ins[f[0]])); });
    ["cc","ca","ca2","colle"].forEach(function(k){ ins[k] = el("input", {type:"number", step:"0.01", value:n[k] || 0, style:"width:70px", class:"ed"}); tr.appendChild(el("td", null, ins[k])); });
    tr.appendChild(el("td", null, el("button", {class:"btn small bad", text:"×", onclick:function(){ tb2.removeChild(tr); }})));
    tr._get = function(){ return {model:cleanTxt(ins.model.value), lib:cleanTxt(ins.lib.value), size:normSize(ins.size.value), t1:cleanTxt(ins.t1.value), t2:cleanTxt(ins.t2.value), cc:parseFloat(ins.cc.value) || 0, ca:parseFloat(ins.ca.value) || 0, ca2:parseFloat(ins.ca2.value) || 0, colle:parseFloat(ins.colle.value) || 0}; };
    tr._lib = (n.lib || "").toLowerCase();
    return tr;
  }
  S.nomen.forEach(function(n){ tb2.appendChild(nRow(n)); }); t2.appendChild(tb2);
  filt.addEventListener("input", function(){ var q = filt.value.toLowerCase(); Array.prototype.forEach.call(tb2.children, function(tr){ tr.style.display = (tr.querySelector("input").value.toLowerCase().indexOf(q) >= 0) ? "" : "none"; }); });
  c2.appendChild(el("div", {class:"tw", style:"max-height:55vh;margin-top:8px"}, t2));
  c2.appendChild(el("p", null, el("button", {class:"btn sec small", text:"+ Ajouter une ligne", onclick:function(){ tb2.appendChild(nRow({})); }}), " ",
    el("button", {class:"btn small", text:"Enregistrer la nomenclature", onclick:function(){
      S.nomen = Array.prototype.map.call(tb2.children, function(tr){ return tr._get(); }).filter(function(r){ return r.lib && r.size; });
      S.lines.forEach(function(l){ var m = modelOf(l.lib); if (m) l.model = m; });
      persist(); toast("Nomenclature enregistrée");
    }})));
  v.appendChild(c2);
  regExtras(v);
}

/* =====================================================================
   AJOUTS : bons d'envoi / retour GADH, non-conformités par motif,
   cartons et documents d'export (à l'emballage), réglages associés.
   ===================================================================== */
function dmyL(d){ var p = String(d || "").split("-"); return p.length === 3 ? p[2] + "/" + p[1] + "/" + p[0] : String(d || ""); }
function maintenantFR(){ var d = new Date(); return dmyL(today()) + " à " + String(d.getHours()).padStart(2, "0") + "h" + String(d.getMinutes()).padStart(2, "0"); }
function nomFichier(s){ return String(s).replace(/[^\w.\-]+/g, "_"); }

/* ---------- Bons d'envoi (TEK-TREND → GADH) et de retour (GADH → TEK-TREND), un par date ---------- */
function bonsDates(lot, stage){
  var lm = {}, o = {};
  S.lines.forEach(function(l){ if (l.lot === lot && !horsGadh(l)) lm[l.id] = 1; });   /* l'exosquelette ne passe pas par la GADH */
  S.moves.forEach(function(m){ if (m.stage !== stage || !lm[m.lineId]) return; var e = o[m.date] || (o[m.date] = {q:0, nc:0}); e.q += m.qty; e.nc += m.nc || 0; });
  return Object.keys(o).sort().reverse().filter(function(d){ return o[d].q || o[d].nc; }).map(function(d){ return {date:d, q:o[d].q, nc:o[d].nc}; });
}
function bonNumero(lot, stage, date){ return (stage === "gadh" ? "BE-" : "BR-") + lot + "-" + String(date).replace(/-/g, ""); }
function bonGrid(lot, stage, date){
  var envoi = stage === "gadh", agg = {}, anyNc = false;
  S.moves.forEach(function(m){ if (m.stage === stage && m.date === date){ var a = agg[m.lineId] || (agg[m.lineId] = {q:0, nc:0, motifs:{}}); a.q += m.qty; a.nc += m.nc || 0; if (m.nc && m.motif) a.motifs[m.motif] = 1; } });
  var rows = filtered(lot, "*").filter(function(l){ if (horsGadh(l)) return false; var a = agg[l.id]; if (a && a.nc) anyNc = true; return a && (a.q || a.nc); });
  var heads = ["Model", "Libellé", "Taille", "Destination", envoi ? "Quantité envoyée" : "Quantité retournée"].concat(anyNc ? ["NC", "Motif NC"] : []);
  var nc = heads.length, last = nc - 1;
  var g = {cols:anyNc ? [17, 30, 7, 10, 11, 6, 16] : [20, 36, 8, 12, 14], rows:[], merges:[], onePage:true};
  var T = {b:1, sz:14, al:"l"}, I = {sz:10, al:"l"}, IB = {b:1, sz:10, al:"l"};
  gset(g, 0, 0, envoi ? "BON D'ENVOI — TEK-TREND → GADH" : "BON DE RETOUR — GADH → TEK-TREND", T); gmerge(g, 0, 0, 0, last); g.rows[0].h = 24;
  gset(g, 1, 0, "N° " + bonNumero(lot, stage, date), IB); gmerge(g, 1, 0, 1, 1);
  gset(g, 1, 2, "Date : " + dmyL(date), IB); gmerge(g, 1, 2, 1, last);
  gset(g, 2, 0, "Commande (lot) : " + lot, I); gmerge(g, 2, 0, 2, 1);
  gset(g, 2, 2, "Client final : PERCKO", I); gmerge(g, 2, 2, 2, last);
  gset(g, 3, 0, "Expéditeur : " + (envoi ? "TEK-TREND" : "GADH TUNISIA"), I); gmerge(g, 3, 0, 3, 1);
  gset(g, 3, 2, "Destinataire : " + (envoi ? "GADH TUNISIA (assemblage)" : "TEK-TREND"), I); gmerge(g, 3, 2, 3, last);
  gset(g, 4, 0, "", null); g.rows[4].h = 6;
  var H = {b:1, sz:10, fg:"C00000", al:"c", wrap:1, bd:"m"};
  heads.forEach(function(h, i){ gset(g, 5, i, h, H); }); g.rows[5].h = 28; g.sticky = 6;
  var r = 6, tq = 0, tn = 0, mTop = null, mModel = null;
  rows.forEach(function(l){
    var a = agg[l.id];
    if (l.model !== mModel){ if (mTop !== null) gmerge(g, mTop, 0, r - 1, 0); mTop = r; mModel = l.model; }
    gset(g, r, 0, r === mTop ? l.model : "", {b:1, sz:10, al:"c", bd:"t", wrap:1});
    gset(g, r, 1, l.lib, {sz:10, al:"l", bd:"t", wrap:1}); gset(g, r, 2, l.size, {b:1, sz:10, al:"c", bd:"t"});
    gset(g, r, 3, l.client, {sz:10, al:"c", bd:"t"}); gset(g, r, 4, a.q, {b:1, sz:11, al:"c", bd:"t"});
    if (anyNc){ gset(g, r, 5, a.nc || "", {sz:11, al:"c", bd:"t", fg:a.nc ? "C00000" : "000000"}); gset(g, r, 6, Object.keys(a.motifs).join(", "), {sz:9, al:"l", bd:"t", wrap:1}); }
    tq += a.q; tn += a.nc; r++;
  });
  if (mTop !== null) gmerge(g, mTop, 0, r - 1, 0);
  var RT = {b:1, sz:11, fg:"FF0000", al:"c", bd:"t"};
  for (var c = 0; c < nc; c++) gset(g, r, c, "", RT);
  gset(g, r, 0, "TOTAL", RT); gmerge(g, r, 0, r, 3); gset(g, r, 4, tq, RT); if (anyNc) gset(g, r, 5, tn || "", RT);
  g.rows[r].h = 18; r++;
  gset(g, r, 0, "", null); g.rows[r].h = 14; r++;
  var V = {b:1, sz:10, al:"l", bd:"t"};
  gset(g, r, 0, "Visa expéditeur :", V); gset(g, r, 1, "", V); gmerge(g, r, 0, r, 1);
  gset(g, r, 2, "Visa réception :", V); for (c = 3; c < nc; c++) gset(g, r, c, "", V); gmerge(g, r, 2, r, last);
  g.rows[r].h = 46;
  g.keep = [r - 2, r];
  return g;
}
function exportBon(lot, stage, date, pdf){
  var nom = nomFichier((stage === "gadh" ? "Bon_envoi_GADH_" : "Bon_retour_GADH_") + lot + "_" + String(date).replace(/-/g, ""));
  var g = bonGrid(lot, stage, date);
  if (pdf) saveFile(nom + ".pdf", pdfBuild([g]));
  else saveFile(nom + ".xlsx", xlsxBuild([{name:stage === "gadh" ? "Bon envoi" : "Bon retour", grid:g, first:1}]));
}
function bonsCard(lot, stage){
  var envoi = stage === "gadh", list = bonsDates(lot, stage);
  var c = el("div", {class:"card bons"}, el("h2", {text:envoi ? "Bons d'envoi à la GADH" : "Bons de retour de la GADH"}),
    el("p", {class:"mut", style:"margin:0 0 6px", text:"Un bon par date, avec toutes les quantités " + (envoi ? "envoyées" : "retournées") + " ce jour-là pour le lot " + lot + "."}));
  if (!list.length){ c.appendChild(el("p", {class:"mut", text:"Aucun " + (envoi ? "envoi" : "retour") + " enregistré pour ce lot."})); return c; }
  list.forEach(function(b){
    c.appendChild(el("div", {class:"dl"},
      el("div", {class:"mut"}, el("b", {text:dmyL(b.date)}), " · " + fmt(b.q) + " pièce(s)" + (b.nc ? " + " + fmt(b.nc) + " NC" : ""), el("div", {style:"font-size:12px", text:"N° " + bonNumero(lot, stage, b.date)})),
      el("button", {class:"btn small", text:"PDF", onclick:function(){ exportBon(lot, stage, b.date, true); }}),
      el("button", {class:"btn small sec", text:"Excel", onclick:function(){ exportBon(lot, stage, b.date, false); }})));
  });
  return c;
}

/* ---------- Non-conformités par motif ---------- */
function ncParMotif(lot){
  var lm = {}, t = {}, st = {}, tot = 0;
  S.lines.forEach(function(l){ if (l.lot === lot) lm[l.id] = 1; });
  S.moves.forEach(function(m){
    if (!m.nc || !lm[m.lineId]) return;
    var k = m.motif || "Motif non précisé", o = t[k] || (t[k] = {tot:0});
    o[m.stage] = (o[m.stage] || 0) + m.nc; o.tot += m.nc; st[m.stage] = 1; tot += m.nc;
  });
  var motifs = Object.keys(t).sort(function(a, b){ return t[b].tot - t[a].tot; });
  return {motifs:motifs, t:t, stages:STG_KEYS.filter(function(k){ return st[k]; }), tot:tot};
}
function ncMotifCard(lot){
  var d = ncParMotif(lot), c = el("div", {class:"card"}, el("h2", {text:"Non-conformités par motif"}));
  if (!d.tot){ c.appendChild(el("p", {class:"mut", text:"Aucune pièce non conforme pour ce lot."})); return c; }
  var t = el("table"), tb = el("tbody");
  t.appendChild(el("thead", null, el("tr", null, [el("th", {class:"l sticky", text:"Motif"})].concat(d.stages.map(function(k){ return el("th", {text:STAGE_SHORT[k]}); })).concat([el("th", {text:"Total"}), el("th", {text:"%"})]))));
  d.motifs.forEach(function(k){
    var o = d.t[k], tr = el("tr", null, el("td", {class:"l sticky", text:k}));
    d.stages.forEach(function(s){ tr.appendChild(el("td", {text:o[s] ? fmt(o[s]) : ""})); });
    tr.appendChild(el("td", {class:"b", text:fmt(o.tot)})); tr.appendChild(el("td", {text:Math.round(o.tot / d.tot * 100) + " %"}));
    tb.appendChild(tr);
  });
  var tt = el("tr", {class:"tot"}, el("td", {class:"l sticky", text:"TOTAL"}));
  d.stages.forEach(function(s){ var x = 0; d.motifs.forEach(function(k){ x += d.t[k][s] || 0; }); tt.appendChild(el("td", {text:fmt(x)})); });
  tt.appendChild(el("td", {text:fmt(d.tot)})); tt.appendChild(el("td", {text:"100 %"})); tb.appendChild(tt);
  t.appendChild(tb); c.appendChild(el("div", {class:"tw"}, t));
  return c;
}
function ncMotifGrid(lot){
  var d = ncParMotif(lot), n = d.stages.length, g = {cols:[28], rows:[], merges:[], landscape:false, onePage:true};
  d.stages.forEach(function(){ g.cols.push(11); }); g.cols.push(10, 8);
  var last = n + 2, H = {b:1, sz:10, fg:"C00000", al:"c", wrap:1, bd:"m"}, C = {sz:11, al:"c", bd:"t"};
  gset(g, 0, 0, "Non-conformités par motif — lot " + lot, {b:1, sz:11, al:"l"}); gmerge(g, 0, 0, 0, last); g.rows[0].h = 18;
  ["Motif"].concat(d.stages.map(function(k){ return SG_HEAD[STG_KEYS.indexOf(k)]; })).concat(["Total", "%"]).forEach(function(h, i){ gset(g, 2, i, h, H); });
  g.rows[2].h = 30; g.sticky = 3;
  var r = 3;
  d.motifs.forEach(function(k){
    var o = d.t[k]; gset(g, r, 0, k, {sz:10, al:"l", bd:"t"});
    d.stages.forEach(function(s, i){ gset(g, r, 1 + i, o[s] || "", C); });
    gset(g, r, n + 1, o.tot, {b:1, sz:11, al:"c", bd:"t"}); gset(g, r, n + 2, Math.round(o.tot / d.tot * 100) + " %", C); r++;
  });
  var RT = {b:1, sz:10, fg:"FF0000", al:"c", bd:"t"};
  gset(g, r, 0, "TOTAL", RT);
  d.stages.forEach(function(s, i){ var x = 0; d.motifs.forEach(function(k){ x += d.t[k][s] || 0; }); gset(g, r, 1 + i, x, RT); });
  gset(g, r, n + 1, d.tot, RT); gset(g, r, n + 2, d.tot ? "100 %" : "", RT);
  return g;
}

/* ---------- Cartons et documents d'export, formés À L'EMBALLAGE ----------
   Les cartons se remplissent au fil des passages à l'emballage (jour après jour, heure après heure),
   dans l'ordre des saisies : premier emballé, premier servi. Un carton déjà numéroté garde son numéro
   quand on emballe la suite. Une seule taille (et un seul libellé) par carton ; règle par client
   (ALLOGA : 60 pièces, 12 kg le carton plein, au prorata sinon). NEOLYS : règle à définir dans Réglages. */
var PK_LOGO = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/2wBDAQMDAwQDBAgEBAgQCwkLEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBD/wAARCACTAHwDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD6/wD2vv2yf+GU7vwxa/8ACuf+Eo/4SSO7k3f2x9i+z+QYhjHkS78+b7Yx3zx87/8AD4L/AKt3/wDLt/8AuKqf/BXz/kLfDD/r21b/ANCtq+AvDHhvWvGPiLTvCvhyxe81TVrmOzs7dPvSyucKo+pNAH6E/wDD4L/q3f8A8u3/AO4qP+HwX/Vu/wD5dv8A9xV8v/8ADCX7U/8A0SnUf++l/wAaX/hhH9qf/olOo/8AfS/40AfT/wDw+C/6t3/8u3/7ioH/AAWCGfm/Z4IHt4tz/wC2VfMP/DCP7U//AESrUP8Avpf8ahuf2GP2praNpD8JdVcKM4jAYn6AGgD7F0L/AIK4+AbyVE8Q/CPWdNU/eeDUo7kL/wCQ0Jr6Y+FP7XXwB+MaxxeEfHtpHeyEgWGof6LcD/gLcH8Ca/Fnxj8Hvil8PmZfGngHXNIC53Nc2bqowccnGBz61yUM01tKk8ErxSxsGV0baykdCCOhoA/o2or8k/2XP+Civjz4YXlp4T+K91ceJvCpIiW4kbN5ZA4G4OeXUY+6ffHJr9VPCPi7w5478O2PivwnqsGpaXqMQlt7iFsqwPb2I6EUAbFFFFABRXGfFD4xfDf4NaRBrfxI8U2mjWt3KYbczE7pnGMhQOTgHJ9K8w/4b1/ZY/6KhZ/9+2/woA+gqK89+Ffx6+FvxqN8Phv4kXVhpwU3DpC4Rd3QbiMZ9s5r0KgD81/+Cvn/ACFvhh/17at/6FbV8j/snf8AJzHwx/7GnTv/AEetfXH/AAV8/wCQt8MP+vbVv/Qravkf9k7/AJOY+GP/AGNOnf8Ao9aAP3gooqG9vLXTrOfUL6dILa2iaaaVzhURQSzE+gAJoAmoryr/AIap/Z0/6LH4Z/8AAwV6B4X8VeHPGuiW/iTwnrVrqul3W7ybq2kDxvtYqcH2IIoAu6hp2n6tZy6dqtjb3lpONssFxEskbjOcMrAg8gda+Rf2kf8AgnP8MPijYXGu/DK0g8JeJo42ZI4Qfsd4/UCRM/IT03Lx046mvsKigD+ePxv4H8T/AA58Uah4O8ZaTNpurabIYp7eVcEehHqCMEH0r6v/AOCdn7U198L/AB5b/CbxbqkjeEvEs4jt/Mbcthetwjr/AHVc4Vu3Q9q+hP8AgqL8BrDxL8O7f43aNpwGseGXS21KSJOZ7KRgoZ8DnY5HJ6BiK/LS1uZ7K5hvLWVo5oHWSN1OCrA5BFAH9Gled/HT45+Bv2f/AAJdeOPG16FVQ0djZIwE99cYyIowf1boo5PYHzzw7+1f4O8M/sq+GPjl8RdVTz73S0jNujgz319GCjIg/vMyFiegBz6Z/J39oT9oLxz+0V46uPGHi66aO3UmPTtOjY+RYwdkQevct1JJoAi+P3x98cftDeO7nxp4yvCI8mPT9PRj5FhB2jjH6k9SSSa1v2aP2avGf7R/jeLQNBge20i1ZX1TVHQ+VbRZ5Ge7nsKi/Zu/Zv8AGn7R3jiHw34dt3t9Mtysmqam6furWHPJz3Y9l7mv2m+D/wAH/BXwR8E2XgbwRpqW9rbIDNMVHm3UuPmkkPck/l0oAf8ACT4SeC/gr4KsvA3gfTEtbK1UGSTH7y5lx80sh7sa7SiigD81/wDgr5/yFvhh/wBe2rf+hW1fI/7J3/JzHwx/7GnTv/R619cf8FfP+Qt8MP8Ar21b/wBCtq+R/wBk7/k5j4Y/9jTp3/o9aAP3grk/i3/ySnxn/wBi9qP/AKTSV1lcn8W/+SU+M/8AsXtR/wDSaSgD+fLFftJ/wTs/5NP8J/8AXW9/9KHr8XK/aP8A4J2f8mn+E/8Arre/+lD0AfStFFFAHGfGjQrHxP8ACHxr4f1GLzLe/wBAv4XH1gfB+oOD+Ffz845we1fvH+1D8U/D3wj+CHivxJrt5FHLNplxZWEDPhrm6ljKRoo6nlgT6AV+Dmckk0Aa+q+LfEetaNpfh7UtXuZ9N0WN47G1Zv3cAdizYXpkljzXoH7Of7Onjf8AaL8cQ+F/DFs0VjCRJqepSKfJtIc8knu3oOpNR/s8/s9eN/2ivHVv4S8KWrR2iESajqLqfJsoe7MfXsB1JxX7U/BX4K+CPgP4HtPA/giwEUMQD3V06jzrybGDLIfU9h0A4HuAP+DXwa8EfAzwRaeB/A+nLBbQANcXDKPOu5scySHuT2HYcV3VFFABRRRQB+a//BXz/kLfDD/r21b/ANCtq+R/2Tv+TmPhj/2NOnf+j1r64/4K+f8AIW+GH/Xtq3/oVtXyP+yd/wAnMfDH/sadO/8AR60AfvBXJ/Fv/klPjP8A7F7Uf/SaSusrk/i3/wAkp8Z/9i9qP/pNJQB/PnX7R/8ABOz/AJNP8J/9db3/ANKHr8XK/aP/AIJ2f8mn+E/+ut7/AOlD0AfStcX8XPi34L+Cngm+8deOdTS1sbRD5cYP7y4lx8sUa/xMaf8AFf4seC/gx4LvfHPjrVEs7CzU7VzmSeTHyxxr1Zj6V+LX7TX7TPjT9pLxrJrutzPaaLaOyaVpSOfLto/U9mc9SffAoAb+0t+0t40/aR8bSa/r072ukWrMmlaWjnyraLPBI7uQASazv2fP2ffHH7RPjqDwh4RtSluhEmo6g6nybKDPLufXsB1J4FeXgd819y/8E2f2odD+Gmuz/BvxlFY2WmeJbtZbLVCixtHdkbQk0ndG4AycKc/3jQB+inwQ+CPgf4B+BrXwP4JsQkcYD3l46jzr2fGGlkP8h0A4Hcn0CiigAooooAKKKKAPzX/4K+f8hb4Yf9e2rf8AoVtXyP8Asnf8nMfDH/sadO/9HrX1x/wV8/5C3ww/69tW/wDQravkf9k7/k5j4Y/9jTp3/o9aAP3grk/i3/ySnxn/ANi9qP8A6TSV1lcn8W/+SU+M/wDsXtR/9JpKAP586/Xb9jz4qeCfg7+w/wCH/HHj3VlsNMs3vemGkmb7Q+EjTPzMewr8iK6PW/iB4r8QeFdD8E6lqsj6J4eWQWNmpxGju7O8hHdyWIz6ACgD0P8Aad/ae8Z/tJ+M31nWZHs9Cs3K6VpKv+7t0/vN2aQ9298CsP4B/ATxz+0J47tvBfgyyO3Ilv76QHyLK3yA0sje2eB1JwBkmq/wO+B3jb49+OLTwV4MsS7yEPdXbqfJtIc/NI59B6dTX7V/AD4CeCv2evAdt4N8I2imZlWTUb9h+9vp+fnc+gyQo6Ae+SQD46/ac/4Jv+G9A+DVjq/wWt7u68ReF7ctqKSkF9Wi6ySY/hdTkhRn5eM8ZP5tfvbab+OOWJvcMrA/oRX9G1fmF/wUT/Y3fwteXnx5+Gml/wDEmu5d+vWFtFgWcrHHnqq9I2J57AketAHsf/BPn9sOH4naDB8HviJqePFelRbdNu55MnUrdR9wk8+agHvuHuOftqv51vDviHWfCmuWXiPw/fy2WoafMs9tPE2GjdTkEV+1X7Hv7UmkftKeAFubt4LbxZo6JFrNkpC7mPAnjXrsbHOOATjuKAPf6KKKACiiigD81/8Agr5/yFvhh/17at/6FbV8j/snf8nMfDH/ALGnTv8A0etfXH/BXz/kLfDD/r21b/0K2r5H/ZO/5OY+GP8A2NOnf+j1oA/eCuT+Lf8AySnxn/2L2o/+k0ldZXJ/Fv8A5JT4z/7F7Uf/AEmkoA/nzrvvgp8FfG/x38b2ngnwVp7yyzMGuLlgfKtYv4pHbsB+tcD0r9i/+Ca/hDw5ov7NWk+JNN0qCHU9cubmS/ugv7ybZKyICfQBRxQB63+z1+z34J/Z28Dw+FPCtssl3KBJqOouo827mxySeyjsO1epUUUAFVdU0zT9a0650jVrOK7sryJoLiCVdySRsMFSPQirVFAH4xftvfsmX37O/jdtc8N2003gjXJWfT5iM/ZJDy1u59v4T3FeOfBj4v8Ai74H+P8ATvH/AIPvGiubNwJoSxEdzCfvxOO6kV+7HxM+HPhf4seCdU8BeMLFLrTdUhMbgqC0bfwyIT0ZTyCK/EP9o/8AZ/8AFX7OnxGvPBniCKSWycmfStQ2YS8tiTtcHpuHRh2INAH7S/BD4z+EPjv8PtP8e+ELxHjuECXdtn95aXAA3xOOxBPB7jBrv6/EH9kL9qHXf2bfiDHeySS3XhbVWWDWLDqCmeJU9HXqD3GQetftX4Y8S6L4x8Pad4p8OX8V7pmqW6XVrPEwKujDI6dx0I7EEHpQBp0UUUAfmv8A8FfP+Qt8MP8Ar21b/wBCtq+R/wBk7/k5j4Y/9jTp3/o9a+uP+Cvn/IW+GH/Xtq3/AKFbV8j/ALJ3/JzHwx/7GnTv/R60AfvBXJ/Fv/klPjP/ALF7Uf8A0mkrrK5P4t/8kp8Z/wDYvaj/AOk0lAH8+dftH/wTs/5NP8J/9db3/wBKHr8XK/aP/gnZ/wAmn+E/+ut7/wClD0AfStFFFABRRRQAV5D+01+zn4W/aQ+Hlz4U1lYrbVrYNPo+pFctaXGDjOOSh6MPTnqK9eooA/nn+IHgPxL8MvGGp+CPF2nyWeqaVO0EyOpAbB4dT3UjkGvrL/gn1+2D/wAKl1+P4T/EPUn/AOER1mbFncyPkabdMQATnpE3RumDg9iD9fft0/skWf7QHgw+K/CVgieOtBiLWrJgHULcAk27+rZ5Q+uRzkY/HW9s7zS72awv7aW3urWVopYnUq8bqcEEdiCKAP6MI5I5o0mhkV43UMrKchgehB7inV8Cf8E7f2x5PFlpZ/Af4l6oX1a0j8vQb+4kANzCo4tmY9XUDCdyPl7CvvugDw/9pH9kzwF+01caDc+M9V1Ozfw+lwlv9jYAMJjGW3Z9PLH515z8O/8Agm38Hfhv460Hx9pHiHXpr3w/fw6hbxzSLsaSNgyhvbIruf2ovj38Qfg7rXw88L/Dfwlo+u6v491WbSoY9TuHhjSRfK2fMpGMmTkn0rmNZ+K37dXhqwk1nVP2ffBV7Z2w3zxabrcktwUHJ2rnk4BoA+pKoa9o1n4j0LUfD2o+Z9k1S0msp/Lba3lyIUbB7HDHBryPwl+0tpPj79nXWvjl4X0h0uNFsb1rjTLtsGG9t49zQuR2yVPHY15l8PPjr+2x8T/BelePfCvwU+Hkmk6zCZ7VptcljcoGK8qWyOVNAGX/AMOrv2e/+gt4l/8AAsf4V9L/AAc+E/hz4JfD/Tvhz4UlupdN01pWie5ffIS7lzk/U1xfwv8AE/7V2qeLYLT4sfDHwXonh5o5DNd6Zq73E6uFOwBCcEFsA+1ef61+0T+0fr3xw8dfCf4PfC/whrFv4Ke1EtzqepSW0jrNErg4zg8sRx6UAfVNFfJni79of9rj4SaY3jL4qfADw5L4Wsv3mpT6DqzTz28II3OQSQAAepGK+i9M+JfgvVPh3B8VY9bhg8Mz6cNUN7OdqxwbdxLehHIIGeRgZoA6iivkOx/aJ/ae+PD3Wr/s4/DHStP8IxTyRWeueIpdjXqocF0jzjB6jHTPOa6PwF8c/wBozw58QtB+HHx9+D0SQ6/KbWz8QeH3M9uJsFgZhnCrjrjGBzzigD6Zorxq6+OmsQftV2n7PqaHZnTZ/Cw159QMjef5pklXYF+7txGPfk1q/H749+F/gN4S/tjVVa/1m/P2fRtHg5nv7k8KqqOducZNAHqFfM/xm/YA+B3xo8a3Pj3VV1PStUv/AJr37BKFjuJP+ehXHDnnJzz/AD9M8LfEfxR4f+DsvxN/aB07SvClxa27X97a2bu62cGBsRyxJMpJwQOMsB1zXiGm/HX9r343WZ8TfA74VaJoXhWWRjYaj4in2z30WSA6xnHynHUUAUNM/wCCXnwT0bUbbVtL8VeKba8s5VngmjuQrRupyGBA4INfYWnWsljp9tZTXct1JbwpE08v35SqgF29zjJ+tfL3hn9qr4l/D3x3pPw4/ao+H9n4YfWz5OneINOnM1hcTcYV26KTnHHT86+qaAPjn9vLxPpHgv4nfs8+LdfmeLTtI8Wz3l06IXZYkNsWIUck4HSus1//AIKBfA600yd/Cy6/4g1YoVtLC10qXdNL/CpOOAT3qt+154U1fxL8Yf2eJrLQZ9SsLDxg8moFYPMihiJt+ZOMBSFbrxwa+kLTwx4asJ1ubHw9plvMhyskVpGjA+xAzQB8kfC74ZeMfh1+xp8Vb3x7pLaTrXi0a34gl05uDaJNF8sZX+Fhg5HpiuV/Zm+Mf7T+gfAnwfo/g39nSHXdFtbFks9ROpeWbhPNc7tuOOSR+FfW3x8sL3VPgn4507TrWW5urjQL2OKGJSzuxibAAHU18n/s+ftZy/Cb4M+Fvh1rfwN+IFzfaHZtbzSwaefLZjI7ZGRnGGFAH0x8EvH/AMZ/G0uqp8V/hGng1LVYjZyLe+d9oLE7hjGeMDn/ABr5k0P49eD/AIH/ALZPxym8W6X4hvE1R9MWH+yNLkvCpS2jJ3hPujnvXu/wm/awtPit42tPBkPwm8Z6G11HLJ9t1Kz8u3TYhbDN2Jxge5FYXwM8Oa/p37XPx51u/wBHvLfT9QOk/ZbmSFlimxbrnax4PQ/lQBwXxS/a2i/aD8Oa/wDAj4B/DvxHq3iLxBpktpdvqln9iTT7eUbHldHO4gBhg+pqP9qDwPffBX9gzQvhbBqkjC2u9L0vU5UYgSLLOZJl903kgewFd9+1b8IPFdpq2m/tLfBWGVfH3hAA3VpCuRq+ngfvIXA5ZguQB3HHau713QPD37WP7PL6XrenXulR+JrAOYbiMx3Gn3qHglTz8ki55+8vPGaAPQvAukaVoHgvQtG0O2hgsLPTreK3jiUKgQRjGAPXr75rdr418B/H/wCMX7N+kWvww/aF+FviHWYtLQWuk+JNDtzdw3lui4UOFyd4XYPX15rrvCHx9+O/xr8eaQPhj8Kbjw34Fs7gNq+r+JYjFJdoD80cCdQcEe/4UAeXfHj4t6D8Ff28YvGuuwXF0Y/h0lvZWdsm+W7unnuBFEo/2mwM9hk0z9m7WJ/Fn7U2t6l+1Jo1zpnxLa2iuvB2l6gB9ktLRlLOLdTx5ygDnrw/cCvQ9f8Ah/ea3/wUT0XxdqPhSW80rS/AySQX0tsXggulmuApDEbQ43jHcEgjnFd9+1J+z6/xp8MWmteE7waV498KyG+8O6mhCMJRz5Lv/cYjvwDz3NAHm3/BSXULlfhT4P8ADrXzWula/wCMrGy1RgODbhJH5PpuVa+sNO0+y0nT7bStNtkt7SyhS3t4UGFjjRQqqPYAAV80Qabq/wC2Z+zhq3w/+JWgX3hLxlp0qwXRubQxpDqcBPl3EYPVCQc7emWHtXO+D/2pPil8FNMtvh1+0T8H/EtzqelRi2tte0W2N1bajCgCq5CjO/jk9D9c5AO4/b+0LRNW/Zb8XX2qmOO50ZbfUNOmONyXSzoFCnrlgxXj1r1n4Oahfat8IvA+q6nI0l5eeG9MuLh26tK9rGzE+5JNfLfimX4t/txalpfhWPwLqXgb4T2V9FeapeaqpjvNVMbZEaR9lyB24J5r7NsbK002yt9OsIFhtrWJIIYl6JGoAVR7AACgCeiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooA/9k=";
var PK_EXPEDITEUR = {nom:"TEK-TREND", lignes:["RUE SAKIET SIDI YOUSSEF", "SAHLINE", "5012 MONASTIR"], pays:"TUNISIE"};
var PK_DESTINATAIRES = {
  /* un seul client, PERCKO ; deux adresses de livraison (destinations), données le 27/11/2026 */
  ALLOGA: {nom:"PERCKO CHEZ ALLOGA À ARRAS", lignes:["970 ALLÉE DE BELGIQUE", "ZAC ARTOIPÔLE", "62128 WANCOURT", "FRANCE"], tel:"03 21 60 97 00"},
  NEOLYS: {nom:"PERCKO CHEZ NEOLYS", lignes:["PARC D'ACTIVITÉS DE PARIS SUD JAUNE", "GARONOR 607/610", "BOULEVARD D'ITALIE", "77127 LIEUSAINT", "FRANCE"], tel:""}
};
function colisRegle(client){ var r = (S.colis || {})[client]; return r && r.n > 0 ? r : null; }
function poidsCarton(r, q){ return Math.round((r.kg || 0) * q / r.n * 10) / 10; }
function poidsTotal(colis){ var p = 0; colis.forEach(function(c){ p += c.poids || 0; }); return Math.round(p * 10) / 10; }
/* Cartons d'une commande pour un client.
   - Cartons saisis à l'emballage (S.cartons[lot]) : un carton = un ou plusieurs modèles et tailles, numéro fixe, poids modifiable.
   - Sinon (anciennes saisies sans carton) : cartons formés automatiquement, premier emballé premier servi, selon la règle du client.
   Chaque carton : {n, id?, manuel, items:[{lineId, lib, size, q}], q, poids, ouvert} */
function cartonsDe(lot){ return (S.cartons[lot] = S.cartons[lot] || []); }
function cartonsManuels(lot, client){ return ((S.cartons || {})[lot] || []).filter(function(c){ return c.cl === client; }).sort(function(a, b){ return a.n - b.n; }); }
function cartonsLot(lot, client){
  var r = colisRegle(client), man = cartonsManuels(lot, client);
  if (man.length){
    return man.map(function(c){
      var items = [], q = 0;
      (c.it || []).forEach(function(x){ var l = lineById(x[0]); if (!l || !x[1]) return; items.push({lineId:l.id, lib:l.lib, size:l.size, q:x[1]}); q += x[1]; });
      items.sort(function(a, b){ return a.lib === b.lib ? sizeIdx(a.size) - sizeIdx(b.size) : compareLibelles(a.lib, b.lib); });
      var kg = (c.kg === null || c.kg === undefined || c.kg === "") ? (r ? poidsCarton(r, q) : 0) : +c.kg;
      return {n:c.n, id:c.id, manuel:true, items:items, q:q, poids:Math.round(kg * 10) / 10, ouvert:false, d:c.d};
    });
  }
  if (!r) return [];
  var lm = {}, colis = [], par = {};
  S.lines.forEach(function(l){ if (l.lot === lot && l.client === client) lm[l.id] = l; });
  S.moves.forEach(function(m){
    if (m.stage !== "emb" || !lm[m.lineId] || !m.qty) return;
    var l = lm[m.lineId], liste = par[l.id] || (par[l.id] = []), q = m.qty, c, n;
    if (q > 0){
      while (q > 0){ c = liste[liste.length - 1]; if (!c || c.q >= r.n){ c = {lineId:l.id, lib:l.lib, size:l.size, q:0}; liste.push(c); colis.push(c); } n = Math.min(r.n - c.q, q); c.q += n; q -= n; }
    } else {
      q = -q;
      while (q > 0 && liste.length){ c = liste[liste.length - 1]; n = Math.min(c.q, q); c.q -= n; q -= n; if (c.q === 0){ liste.pop(); colis.splice(colis.indexOf(c), 1); } }
    }
  });
  var tot = stageTotals(), ncT = ncTotals(), clos = (S.lots[lot] || {}).closed;
  colis.forEach(function(c, i){
    c.n = i + 1; c.poids = poidsCarton(r, c.q); c.ouvert = false; c.items = [{lineId:c.lineId, lib:c.lib, size:c.size, q:c.q}];
    var liste = par[c.lineId];
    if (!clos && c.q < r.n && liste[liste.length - 1] === c){
      /* dernier carton de cette taille, pas plein : il reste ouvert tant que des pièces peuvent encore arriver */
      var l = lm[c.lineId], t = tot[l.id] || {}, nn = ncT[l.id] || {}, rebut = 0;
      STG_KEYS.forEach(function(k){ rebut += nn[k] || 0; });
      c.ouvert = Math.max(t.cp || 0, l.qty) - rebut - (t.emb || 0) > 0;
    }
  });
  return colis;
}
function cartonResume(c){ return c.items.map(function(x){ return nomDoc(x.lib) + " T" + x.size + " : " + x.q; }).join(" · "); }
function plages(nums){
  var n = nums.slice().sort(function(a, b){ return a - b; }), out = [];
  for (var i = 0; i < n.length; i++){ var j = i; while (j + 1 < n.length && n[j + 1] === n[j] + 1) j++; out.push(j > i ? n[i] + "–" + n[j] : String(n[i])); i = j; }
  return out.join(", ");
}
function nomDoc(lib){ return String(lib).replace(/_/g, " ").replace(/\s+/g, " ").trim().toUpperCase(); }   /* noms des modèles en MAJUSCULES partout (24/11/2026) */
function hx(s){ return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
/* destinataire : celui du client, ou celui saisi sur l'export en cours d'impression */
var PK_DEST_FORCE = null;
function destDe(client){ if (PK_DEST_FORCE && PK_DEST_FORCE.client === client) return PK_DEST_FORCE.d; return PK_DESTINATAIRES[client] || {nom:client, lignes:[], tel:""}; }
/* lot(s) et péremption d'un carton : ceux de ses pièces (export sur plusieurs commandes), sinon ceux du lot */
function lotsCarton(c, lot){ return c && c.lots && c.lots.length ? c.lots : [lot]; }
function peremptionLots(lots){ return sortedUniqueKeep(lots.map(function(l){ return peremption(l); }).filter(Boolean)).join(" / "); }
function destHtml(client){
  var d = destDe(client);
  return "Destinataire:<br><b>" + hx(d.nom) + "</b>" + d.lignes.map(function(l){ return "<br><b>" + hx(l) + "</b>"; }).join("") + (d.tel ? "<br><b>TÉLÉPHONE :</b> " + hx(d.tel) : "");
}
function dernierExp(lot, client){ var d = ""; S.moves.forEach(function(m){ if (m.stage !== "exp" || m.qty <= 0) return; var l = lineById(m.lineId); if (l && l.lot === lot && l.client === client && m.date > d) d = m.date; }); return d; }
function docColisageHtml(lot, client, colis){
  var tailles = SZ.filter(function(t){ return colis.some(function(c){ return c.items.some(function(x){ return x.size === t; }); }); });
  var totT = {}, total = 0, e = PK_EXPEDITEUR, de = dernierExp(lot, client), ouverts = colis.some(function(c){ return c.ouvert; });
  tailles.forEach(function(t){ totT[t] = 0; });
  var corps = colis.map(function(c){
    /* une ligne par modèle du carton ; le n° de colis couvre toutes ses lignes */
    var libs = [], par = {};
    c.items.forEach(function(x){ if (!par[x.lib]){ par[x.lib] = {}; libs.push(x.lib); } par[x.lib][x.size] = (par[x.lib][x.size] || 0) + x.q; totT[x.size] += x.q; total += x.q; });
    return libs.map(function(lib, i){
      var s = 0; tailles.forEach(function(t){ s += par[lib][t] || 0; });
      return '<tr>' + (i === 0 ? '<td rowspan="' + libs.length + '">' + c.n + (c.ouvert ? " *" : "") + '</td>' : '') + '<td>PERCKO</td><td class="gauche">' + hx(nomDoc(lib)) + '</td>' +
        tailles.map(function(t){ return "<td>" + (par[lib][t] || "") + "</td>"; }).join("") + '<td><b>' + s + '</b></td></tr>';
    }).join("");
  }).join("");
  return '<div class="col-entete"><div>Expéditeur : <b>' + hx(e.nom) + '</b>' + e.lignes.map(function(l){ return "<br>" + hx(l); }).join("") + ' <b>' + hx(e.pays) + '</b>' +
      (de ? "<br>Date d'export : le " + dmyL(de) : "") + '</div><div>' + destHtml(client) + '</div></div>' +
    '<div class="col-info">Commande ' + hx(lot) + ' · ' + hx(client) + '</div>' +
    '<table class="col-tab"><thead><tr><th>N° colis</th><th>Commande</th><th>Référence</th>' + tailles.map(function(t){ return "<th>" + t + "</th>"; }).join("") + '<th>Total</th></tr></thead><tbody>' + corps +
    '</tbody><tfoot><tr><td colspan="3" class="gauche">Total t-shirt pour export</td>' + tailles.map(function(t){ return "<td>" + totT[t] + "</td>"; }).join("") + '<td>' + total + '</td></tr></tfoot></table>' +
    (ouverts ? '<div class="col-info">* carton en cours de remplissage</div>' : '') +
    '<table class="col-pied"><tr><td>Nombre de colis</td><td>' + colis.length + '</td></tr><tr><td>Poids brut</td><td>' + (poidsTotal(colis) ? poidsTotal(colis) + " kg" : "") + '</td></tr></table>';
}
/* ---------- ALLOGA : codes articles (ACL, EAN) et date de péremption ----------
   Codes repris du fichier ALLOGA (Name of the products, Size, SKU, EAN, ACL) ; modifiables dans Réglages.
   Péremption : 3 ans après le mois du lot, au 1er du mois suivant (PK202608 → 01/09/2029, PK202610 → 01/11/2029). */
var DEF_REFS = (function(){
  var o = {}, F = "PHARMA_FEMME COL V NOIR", H = "PHARMA_HOMME COL V NOIR";
  [["XS","3760248516196","6471698"],["S","3760248516189","6471699"],["M","3760248516172","6471701"],["L","3760248516165","6471702"],["XL","3760248516158","6471703"],["XXL","3760248516141","6471704"]]
    .forEach(function(x){ o[F + "|" + x[0]] = {nom:"T-shirt discret - femme - noir - col V", sku:"FR-SV-F-noir-col-V-" + x[0], ean:x[1], acl:x[2]}; });
  [["S","3760248516257","6471705"],["M","3760248516240","6471706"],["L","3760248516233","6471707"],["XL","3760248516226","6471708"],["XXL","3760248516219","6471709"],["XXXL","3760248516202","6471710"]]
    .forEach(function(x){ o[H + "|" + x[0]] = {nom:"T-shirt discret - homme - noir - col V", sku:"FR-SV-H-noir-col-V-" + x[0], ean:x[1], acl:x[2]}; });
  return o;
})();
function refArticle(lib, size){ return (S.refs || {})[lib + "|" + size] || null; }
function peremption(lot){
  var m = lotMonth(lot); if (!m) return "";
  var d = new Date(m.y + 3, m.m, 1);   /* m.m = mois du lot (1-12) → index du mois suivant */
  return "01/" + String(d.getMonth() + 1).padStart(2, "0") + "/" + d.getFullYear();
}
/* règle de colisage complète : t1 = une seule taille par carton, cde = limité à la quantité commandée (surplus vers un autre export) */
function regleColis(cl){
  var r = colisRegle(cl); if (!r) return null;
  return {n:r.n, kg:r.kg, t1:r.t1 !== undefined ? !!r.t1 : cl === "ALLOGA", cde:r.cde !== undefined ? !!r.cde : cl === "ALLOGA"};
}
/* pièces d'une ligne déjà mises dans les cartons d'un client (hors carton en cours de modification) */
function enCarton(lot, cl, lineId, saufId){
  var q = 0; ((S.cartons || {})[lot] || []).forEach(function(c){ if (c.cl !== cl || c.id === saufId) return; (c.it || []).forEach(function(x){ if (x[0] === lineId) q += x[1]; }); });
  return q + enCartonExports(lineId, saufId, cl);
}
function aclDe(item){ var r = refArticle(item.lib, item.size); return r && r.acl ? r.acl : ""; }
/* total d'une fiche carton : ses pièces ; un carton de packagings seuls : ses packs (10/12/2026) */
function totalFiche(c){ return c.q || (c.items || []).reduce(function(t, x){ return t + (x.pack ? +x.q || 0 : 0); }, 0); }
function docCartonsHtml(client, colis, pp, lot){
  var info = client === "ALLOGA";
  function etq(c){
    var lotC = lotsCarton(c, lot).join(" + "), per = info ? peremptionLots(lotsCarton(c, lot)) : "";
    /* une ligne par taille ; le nom du modèle n'est écrit qu'une fois pour toutes ses tailles */
    var grp = [], par = {};
    c.items.forEach(function(x){ var g = par[x.lib]; if (!g){ g = par[x.lib] = {lib:x.lib, it:[]}; grp.push(g); } g.it.push(x); });
    var lignes = grp.map(function(g){ return g.it.map(function(x, i){
      return '<tr' + (i === 0 ? ' class="etq-mod"' : '') + '>' + (i === 0 ? '<td class="etq-nom" rowspan="' + g.it.length + '">' + hx(nomDoc(g.lib)) + '</td>' : '') + '<td>' + hx(x.size === "STANDARD" ? "Standard" : x.size) + '</td>' + (info ? '<td>' + hx(aclDe(x)) + '</td>' : '') + '<td class="etq-q">' + x.q + '</td></tr>'; }).join(""); }).join("");
    if (c.items.length > 1) lignes += '<tr class="etq-tot"><td colspan="' + (info ? 3 : 2) + '">Total</td><td class="etq-q">' + totalFiche(c) + '</td></tr>';
    return '<div class="etq"><div class="etq-haut"><div class="etq-logo"><img src="' + PK_LOGO + '" alt="PERCKO"></div><div class="etq-dest">' + destHtml(client) + '</div></div>' +
      '<div class="etq-num">CARTON N°' + c.n + '</div>' +
      '<table class="etq-tab"><thead><tr><th>Modèle</th><th style="width:17%">Taille</th>' + (info ? '<th style="width:20%">Code ACL</th>' : '') + '<th style="width:17%">Qté</th></tr></thead><tbody>' + lignes + '</tbody></table>' +
      (info ? '<table class="etq-info"><tr><td>Lot</td><td><b>' + hx(lotC) + '</b></td></tr><tr><td>Date de péremption</td><td><b>' + hx(per) + '</b></td></tr></table>' : '') + '</div>';
  }
  /* Pages composées à l'avance : orientation et nombre de fiches par feuille choisis (1 à 4).
     Chaque feuille est une grille de cases égales ; une fiche occupe une case entière et n'est jamais coupée.
     Une fiche trop longue pour sa case est d'abord resserrée (police plus petite), sinon elle prend une feuille entière. */
  var ch = etqNorm(pp), G = ETQ_GEO[ch.ori], cr = etqGrille(ch.ori, ch.n), gap = 5, C = cr[0], R = cr[1];
  var cw = (G.W - gap * (C - 1)) / C, chh = (G.H - gap * (R - 1)) / R;
  function classe(w, h){ return h >= 180 && w >= 180 ? "s1" : (w >= 130 && h >= 125 ? "s2" : "s4"); }
  /* hauteur d'une fiche (mm), mesurée sur l'impression : base + par ligne (+ lot/péremption ALLOGA, + case étroite) */
  var A = {s1:[84, 68], s2:[64, 55], s4:[51, 40]}, B = {s1:[11, 7.4], s2:[8.3, 5.9], s4:[6, 4.8]}, I = {s1:[28, 20], s2:[25, 18], s4:[21, 19]}, E = {s1:19, s2:11, s4:2};
  function besoin(c, k, serre, etroit){ var j = serre ? 1 : 0, nl = c.items.length; return (A[k][j] + B[k][j] * nl + (info ? I[k][j] : 0) + (etroit ? E[k] : 0)) * 1.08 + 3; }   /* marge de sécurité 8 % */
  function place(c, w, h){   /* {k, serre, et} ou null si la fiche ne tient pas dans la case */
    var k = classe(w, h), et = w < 100;
    if (besoin(c, k, false, et) <= h) return {k:k, serre:false, et:et};
    if (besoin(c, k, true, et) <= h) return {k:k, serre:true, et:et};
    return null;
  }
  /* Une fiche trop longue pour une case en prend plusieurs (en hauteur s'il y a plusieurs rangées, sinon en largeur),
     sinon une feuille entière. Les cases restent dans l'ordre des numéros ; une case libre est remplie par la fiche suivante. */
  var vert = R > 1, maxSpan = vert ? R : C;
  function mesure(c){
    for (var k = 1; k <= maxSpan; k++){
      var w = vert ? cw : cw * k + gap * (k - 1), h = vert ? chh * k + gap * (k - 1) : chh, pl = place(c, w, h);
      if (pl){ pl.span = k; return pl; }
    }
    return null;
  }
  var pages = [], occ, cases;
  function nouvelle(){ occ = []; for (var r = 0; r < R; r++){ occ.push([]); for (var q = 0; q < C; q++) occ[r].push(false); } cases = []; }
  function fermer(){ if (cases.length) pages.push('<div class="etqv-page" style="width:' + G.W + 'mm;height:' + G.H + 'mm;grid-template-columns:repeat(' + C + ',minmax(0,1fr));grid-template-rows:repeat(' + R + ',minmax(0,1fr))">' + cases.join("") + '</div>'); nouvelle(); }
  function cellHtml(c, pl, pos){ return '<div class="etqv-cell ' + pl.k + (pl.serre ? ' serre' : '') + (pl.et ? ' etroit' : '') + '"' + (pos || "") + '>' + etq(c) + '</div>'; }
  function libre(span){   /* première position libre (ordre de lecture) pour une fiche de « span » cases */
    for (var r = 0; r < R; r++) for (var q = 0; q < C; q++){
      var ok = true;
      for (var t = 0; t < span && ok; t++){ var rr = vert ? r + t : r, qq = vert ? q : q + t; if (rr >= R || qq >= C || occ[rr][qq]) ok = false; }
      if (ok) return [r, q];
    }
    return null;
  }
  nouvelle();
  colis.forEach(function(c){
    var pl = mesure(c);
    if (!pl){   /* feuille entière pour cette fiche */
      fermer();
      var pg = place(c, G.W, G.H) || {k:"s1", serre:true, et:false, trop:true};
      pages.push('<div class="etqv-page' + (pg.trop ? ' seule' : '') + '" style="width:' + G.W + 'mm;height:' + G.H + 'mm;grid-template-columns:1fr;grid-template-rows:1fr">' + cellHtml(c, pg) + '</div>');
      return;
    }
    var pos = libre(pl.span);
    if (!pos){ fermer(); pos = libre(pl.span); }
    for (var t = 0; t < pl.span; t++){ if (vert) occ[pos[0] + t][pos[1]] = true; else occ[pos[0]][pos[1] + t] = true; }
    cases.push(cellHtml(c, pl, ' style="grid-row:' + (pos[0] + 1) + (vert ? ' / span ' + pl.span : '') + ';grid-column:' + (pos[1] + 1) + (vert ? '' : ' / span ' + pl.span) + '"'));
  });
  fermer();
  return '<div class="etqv">' + pages.join("") + '</div>';
}
/* Choix des fiches cartons (gardé sur l'appareil) : orientation et nombre de fiches par feuille A4 */
var ETQ_GEO = {portrait:{W:194, H:279}, landscape:{W:281, H:192}};
function etqGrille(ori, n){ return n === 4 ? [2, 2] : (ori === "portrait" ? [1, n] : [n, 1]); }   /* [colonnes, rangées] */
function etqNorm(pp){
  if (pp && typeof pp === "object" && (pp.ori === "portrait" || pp.ori === "landscape") && [1, 2, 3, 4].indexOf(pp.n) >= 0) return {ori:pp.ori, n:pp.n};
  if (pp === 1 || pp === 2 || pp === 4) return {ori:"portrait", n:pp};
  return {ori:"landscape", n:4};
}
function etqChoix(){ var c = null; try { c = JSON.parse(localStorage.getItem("pk_etq") || "null"); } catch (e){} return etqNorm(c || "4L"); }
function setEtqChoix(c){ try { localStorage.setItem("pk_etq", JSON.stringify(etqNorm(c))); } catch (e){} }
function etqFormat(){ return "A4 " + etqChoix().ori; }
function etqModeGrille(){ var c = etqChoix(); return c.ori === "portrait" && c.n <= 2 ? 2 : "4L"; }   /* fichier Excel : 2 par page portrait ou 4 paysage */
function etqChoixUI(){
  var c = etqChoix(), b = el("div", {class:"etq-choix"});
  var o = el("div", {class:"seg"}, el("span", {class:"mut", style:"align-self:center;font-weight:600", text:"Fiches cartons :"}));
  [["portrait", "Portrait"], ["landscape", "Paysage"]].forEach(function(x){ o.appendChild(el("button", {class:c.ori === x[0] ? "on" : "", text:x[1], onclick:function(){ setEtqChoix({ori:x[0], n:c.n}); render(true); }})); });
  var n = el("div", {class:"seg"}, el("span", {class:"mut", style:"align-self:center", text:"Par feuille :"}));
  [1, 2, 3, 4].forEach(function(k){ n.appendChild(el("button", {class:c.n === k ? "on" : "", text:String(k), onclick:function(){ setEtqChoix({ori:c.ori, n:k}); render(true); }})); });
  b.appendChild(o); b.appendChild(n);
  return b;
}
var PP_CHOIX = [1, 2, 4, "4L"];   /* fiches par page : 1, 2, 4 (portrait) ou 4 en paysage */
/* Fiches cartons en Excel (à imprimer) : une fiche par carton, deux par page A4, logo PERCKO à gauche */
function logoOctets(){ var b = atob(PK_LOGO.split(",")[1]), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
/* mode "4L" : 4 fiches par page A4 paysage (2 × 2) ; sinon 2 fiches par page A4 portrait */
function fichesCartonsGrid(lot, client, colis, mode){
  var L4 = mode === "4L", info = client === "ALLOGA", d = destDe(client);
  var W = L4 ? [9, 12, 11, 11, 11, 10] : [14, 18, 18, 18, 18, 16];
  var g = {cols:L4 ? W.concat([3]).concat(W) : W.slice(), rows:[], merges:[], breaks:[], landscape:L4}, anchors = [];
  var Z = L4 ? {hd:14, d0:9, d1:10, hn:32, sn:18, hh:20, sh:9, hi:26, si:12, sb:13, hl:24, sl:11, sv:13, cy:1140000}
             : {hd:18, d0:11, d1:13, hn:44, sn:26, hh:26, sh:12, hi:32, si:14, sb:16, hl:30, sl:14, sv:16, cy:1480000};
  var dest = ["Destinataire :", d.nom].concat(d.lignes).concat(d.tel ? ["TÉLÉPHONE : " + d.tel] : []);
  while (dest.length < 7) dest.push("");
  var B = "t", TH = {b:1, sz:Z.sh, al:"c", bd:B, bg:"EEEEEE"}, TD = {sz:Z.si, al:"c", bd:B, wrap:1}, TDB = {b:1, sz:Z.sb, al:"c", bd:B};
  function h(r, v){ while (g.rows.length <= r) g.rows.push({h:15, cells:[]}); g.rows[r].h = Math.max(g.rows[r].h === 15 ? 0 : g.rows[r].h, v); }
  function bloc(c, r, o){
    var r0 = r, cc;
    dest.forEach(function(txt, i){
      gset(g, r, o + 2, txt, {sz:i === 0 ? Z.d0 : Z.d1, b:i > 0 && txt.indexOf("TÉLÉPHONE") < 0 ? 1 : 0, al:"l"}); gmerge(g, r, o + 2, r, o + 5); h(r, Z.hd); r++;
    });
    anchors.push({row:r0, col:o, colOff:L4 ? 50000 : 90000, rowOff:40000, cx:Math.round(Z.cy * 124 / 147), cy:Z.cy});
    var Num = {b:1, sz:Z.sn, al:"c", bd:"m"};
    for (cc = 0; cc < 6; cc++) gset(g, r, o + cc, cc ? "" : "CARTON N°" + c.n, Num);
    gmerge(g, r, o, r, o + 5); h(r, Z.hn); r++;
    if (info){ gset(g, r, o, "Taille", TH); gset(g, r, o + 1, "Modèles", TH); gset(g, r, o + 2, "", TH); gset(g, r, o + 3, "", TH); gmerge(g, r, o + 1, r, o + 3); gset(g, r, o + 4, "Code ACL", TH); gset(g, r, o + 5, "Quantité", TH); }
    else { gset(g, r, o, "Taille", TH); gset(g, r, o + 1, "Modèles", TH); for (cc = 2; cc < 5; cc++) gset(g, r, o + cc, "", TH); gmerge(g, r, o + 1, r, o + 4); gset(g, r, o + 5, "Quantité", TH); }
    h(r, Z.hh); r++;
    c.items.forEach(function(x){
      gset(g, r, o, x.size === "STANDARD" ? "Standard" : "T" + x.size, TDB); gset(g, r, o + 1, nomDoc(x.lib), TD);
      if (info){ gset(g, r, o + 2, "", TD); gset(g, r, o + 3, "", TD); gmerge(g, r, o + 1, r, o + 3); gset(g, r, o + 4, aclDe(x), TDB); }
      else { for (cc = 2; cc < 5; cc++) gset(g, r, o + cc, "", TD); gmerge(g, r, o + 1, r, o + 4); }
      gset(g, r, o + 5, x.q, TDB); h(r, Z.hi); r++;
    });
    if (c.items.length > 1){ gset(g, r, o, "Total", TDB); for (cc = 1; cc < 5; cc++) gset(g, r, o + cc, "", TD); gmerge(g, r, o, r, o + 4); gset(g, r, o + 5, totalFiche(c), TDB); h(r, Z.hi); r++; }
    if (info){
      [["Lot", lotsCarton(c, lot).join(" + ")], ["Date de péremption", peremptionLots(lotsCarton(c, lot))]].forEach(function(p){
        gset(g, r, o, "  " + p[0], {sz:Z.sl, al:"l", bd:B}); gset(g, r, o + 1, "", {bd:B}); gset(g, r, o + 2, "", {bd:B}); gmerge(g, r, o, r, o + 2);
        gset(g, r, o + 3, p[1], {b:1, sz:Z.sv, al:"c", bd:B}); gset(g, r, o + 4, "", {bd:B}); gset(g, r, o + 5, "", {bd:B}); gmerge(g, r, o + 3, r, o + 5);
        h(r, Z.hl); r++;
      });
    }
    return r;
  }
  var r = 0, bande = 0, i;
  if (L4){
    for (i = 0; i < colis.length; i += 2){
      var fin = bloc(colis[i], r, 0);
      if (colis[i + 1]) fin = Math.max(fin, bloc(colis[i + 1], r, 7));
      r = fin; gset(g, r, 0, "", null); h(r, bande % 2 ? 4 : 18); r++;
      if (bande % 2 === 1 && i + 2 < colis.length) g.breaks.push(r);
      bande++;
    }
  } else {
    colis.forEach(function(c, k){
      r = bloc(c, r, 0); gset(g, r, 0, "", null); h(r, k % 2 ? 6 : 44); r++;
      if (k % 2 === 1 && k < colis.length - 1) g.breaks.push(r);
    });
  }
  return {grid:g, anchors:anchors};
}
function exportFichesCartons(lot, client, colis){
  colis = colis || cartonsLot(lot, client).filter(function(c){ return ui.etqOuv || !c.ouvert; });
  if (!colis.length){ toast("Aucun carton à imprimer pour l'instant."); return; }
  var f = fichesCartonsGrid(lot, client, colis, etqModeGrille());
  saveFile(nomFichier("Fiches_cartons_" + client + "_" + lot + "_" + today().replace(/-/g, "")) + ".xlsx",
    xlsxBuild([{name:"Cartons " + client, grid:f.grid, first:1, image:{data:logoOctets(), ext:"jpeg"}, anchors:f.anchors}]));
}

/* ---------- Cartons prévus (dès la validation de la commande) ----------
   Pour un client « une seule taille » (ALLOGA) : la commande est découpée en cartons de 60 pièces par taille
   (60, 60, … puis le reste), dans l'ordre des modèles et des tailles. Les fiches peuvent être imprimées avant la coupe.
   À l'envoi au centre de coupe, la liste est figée : les numéros ne changent plus ; des pièces ajoutées ensuite
   donnent de nouveaux cartons à la fin, des pièces retirées réduisent les derniers cartons de la taille. */
/* ordre des modèles dans les cartons (ex. commencer par PHARMA-FEMME) : S.lots[lot].ordre[client] = [libellés…] */
function lignesOrdonnees(lot, client){
  var ls = filtered(lot, client), ord = ((S.lots[lot] || {}).ordre || {})[client];
  if (!ord || !ord.length) return ls;
  function rang(l){ var i = ord.indexOf(l.lib); return i < 0 ? 999 : i; }
  return ls.map(function(l, i){ return [l, i]; }).sort(function(a, b){ return (rang(a[0]) - rang(b[0])) || (a[1] - b[1]); }).map(function(x){ return x[0]; });
}
function modelesDuClient(lot, client){ var o = []; lignesOrdonnees(lot, client).forEach(function(l){ if (o.indexOf(l.lib) < 0) o.push(l.lib); }); return o; }
function commencerPar(lot, client, lib){
  if (cartonsManuels(lot, client).length) throw new Error("Des cartons " + client + " sont déjà emballés : l'ordre des fiches ne peut plus changer.");
  ensureLot(lot); var L = S.lots[lot], m = modelesDuClient(lot, client);
  (L.ordre = L.ordre || {})[client] = [lib].concat(m.filter(function(x){ return x !== lib; }));
  if (L.plans && L.plans[client]){ delete L.plans[client]; figerPlans(lot); }   /* fiches pas encore utilisées : on renumérote */
}
/* met un modèle en premier dans les cartons prévus (avant le premier carton emballé) et prépare le carton N°1 de ce modèle */
function commencerAvant(lot, client, lib){
  var deja = !!(((S.lots[lot] || {}).plans || {})[client]);
  return commit(function(){ commencerPar(lot, client, lib); ui.ct = null; }, "Les cartons commencent par " + nomDoc(lib) + (deja ? " — numéros des fiches changés : réimprimez-les si elles étaient déjà imprimées" : ""));
}
function planBrut(lot, client, R){
  var out = [];
  lignesOrdonnees(lot, client).forEach(function(l){ var q = l.qty; while (q > 0){ var x = Math.min(R.n, q); out.push([l.id, x]); q -= x; } });
  return out;
}
function planAjuste(lot, client, R, plan){
  var p = plan.filter(function(x){ var l = lineById(x[0]); return l && l.lot === lot && l.client === client; }).map(function(x){ return [x[0], x[1]]; }), sum = {};
  p.forEach(function(x){ sum[x[0]] = (sum[x[0]] || 0) + x[1]; });
  filtered(lot, client).forEach(function(l){
    var d = l.qty - (sum[l.id] || 0);
    while (d > 0){ var x = Math.min(R.n, d); p.push([l.id, x]); d -= x; }
    if (d < 0){ var r = -d; for (var i = p.length - 1; i >= 0 && r > 0; i--){ if (p[i][0] !== l.id) continue; var k = Math.min(p[i][1], r); p[i][1] -= k; r -= k; } }
  });
  return p.filter(function(x){ return x[1] > 0; });
}
function planCartons(lot, client){
  var R = regleColis(client); if (!R || !R.t1 || !lotReady(lot)) return [];
  var fige = ((S.lots[lot] || {}).plans || {})[client];
  var p = fige ? planAjuste(lot, client, R, fige) : planBrut(lot, client, R);
  return p.map(function(x, i){ var l = lineById(x[0]); return {n:i + 1, prevu:true, items:[{lineId:l.id, lib:l.lib, size:l.size, q:x[1]}], q:x[1], poids:poidsCarton(R, x[1]), ouvert:false}; });
}
function figerPlans(lot){
  ensureLot(lot); var L = S.lots[lot];
  sortedUnique(filtered(lot, "*").map(function(l){ return l.client; })).forEach(function(cl){
    var R = regleColis(cl); if (!R || !R.t1) return;
    L.plans = L.plans || {};
    if (!L.plans[cl]) L.plans[cl] = planCartons(lot, cl).map(function(c){ return [c.items[0].lineId, c.q]; });
  });
}
/* Base de données pour NiceLabel 2017 : une ligne par carton (= une étiquette), noms de champs simples, valeurs en texte */
/* 10/12/2026 : le modèle NiceLabel (étiquette 100 × 150 mm, Zebra ZT411) contient déjà le logo PERCKO, le destinataire,
   les mots « Carton N° », « Taille », « Modèle », « Quantité » et le tableau : le fichier ne donne que ce qui change d'un carton
   à l'autre. Blocs : une ligne par modèle et taille du carton, séparées par un retour à la ligne (objets « Paragraphe »). */
var NL_CHAMPS = ["N_Colis", "Bloc_Tailles", "Bloc_Modeles", "Bloc_Quantites", "Total_Carton"];
/* blocs de l'étiquette colisage : une ligne par référence (modèle + taille) du carton ; une même référence venant de
   plusieurs commandes n'apparaît qu'une fois, quantités additionnées (03/12/2026) */
function blocsNiceLabel(c){
  var L = [], m = {};
  c.items.forEach(function(x){ var k = nomDoc(x.lib) + "|" + x.size; if (!m[k]){ m[k] = {t:x.size, mod:nomDoc(x.lib), q:0}; L.push(m[k]); } m[k].q += +x.q || 0; });
  /* carton de packagings seuls : son total = ses packs (10/12/2026) */
  var tot = c.q || c.items.reduce(function(t, x){ return t + (x.pack ? +x.q || 0 : 0); }, 0);
  return [L.map(function(x){ return x.t === "STANDARD" ? "Standard" : x.t; }).join("\n"), L.map(function(x){ return x.mod; }).join("\n"), L.map(function(x){ return String(x.q); }).join("\n"), String(tot)];
}
function niceLabelLignes(lot, client, colis){
  return colis.map(function(c){ return [String(c.n)].concat(blocsNiceLabel(c)); });
}
function exportNiceLabel(lot, client, colis){
  if (!colis || !colis.length){ toast("Aucun carton pour l'instant."); return; }
  var rows = [NL_CHAMPS].concat(niceLabelLignes(lot, client, colis));
  var nom = nomFichier("NiceLabel_cartons_" + client + "_" + lot) + ".xlsx", data;
  var g = {cols:NL_CHAMPS.map(function(h){ return Math.max(12, h.length + 2); }), rows:[], merges:[]};
  rows.forEach(function(r, i){ r.forEach(function(v, k){ gset(g, i, k, v, {sz:10}); }); });
  data = xlsxBuild([{name:"Feuil1", grid:g, first:1}]);
  saveFile(nom, data);
}
/* carte « Fiches cartons » des cartons prévus : imprimante normale (A4), Excel, base NiceLabel */
function fichesPrevuesCards(lot){
  var out = [];
  sortedUnique(filtered(lot, "*").map(function(l){ return l.client; })).forEach(function(cl){
    var plan = planCartons(lot, cl); if (!plan.length) return;
    var fige = !!(((S.lots[lot] || {}).plans || {})[cl]), parT = {}, ordre = [];
    plan.forEach(function(c){ var k = nomDoc(c.items[0].lib) + " " + c.items[0].size; if (!parT[k]){ parT[k] = {n:0, q:0}; ordre.push(k); } parT[k].n++; parT[k].q += c.q; });
    var card = el("div", {class:"card cartons"}, el("h2", {text:"Fiches cartons " + cl + " (" + plan.length + " cartons prévus)"}),
      el("p", {class:"mut", style:"margin:0 0 6px", text:(fige ? "Liste figée à l'envoi au centre de coupe : les numéros ne changent plus." : "Calculée sur la commande validée ; elle sera figée à l'envoi au centre de coupe.") + " Lot " + lot + " · péremption " + (peremption(lot) || "?") + "."}));
    var t = el("table"), tb = el("tbody");
    t.appendChild(el("thead", null, el("tr", null, el("th", {class:"l", text:"Article"}), el("th", {text:"Cartons"}), el("th", {text:"Pièces"}))));
    ordre.forEach(function(k){ tb.appendChild(el("tr", null, el("td", {class:"l", text:k}), el("td", {text:String(parT[k].n)}), el("td", {text:fmt(parT[k].q)}))); });
    t.appendChild(tb); card.appendChild(el("div", {class:"tw"}, t));
    var mods = modelesDuClient(lot, cl);
    if (mods.length > 1){
      var so = el("div", {class:"seg"}, el("span", {class:"mut", style:"align-self:center;font-weight:600", text:"Commencer par :"}));
      mods.forEach(function(lib, i){ so.appendChild(el("button", {class:i === 0 ? "on" : "", text:nomDoc(lib), onclick:function(){ if (i === 0) return; var deja = !!(((S.lots[lot] || {}).plans || {})[cl]); commit(function(){ commencerPar(lot, cl, lib); }, "Les cartons commencent par " + nomDoc(lib) + (deja ? " — numéros changés : réimprimez les fiches" : "")); }})); });
      card.appendChild(so);
    }
    card.appendChild(etqChoixUI());
    card.appendChild(toutDocsBloc(lot, cl));
    card.appendChild(el("div", {class:"actions", style:"margin:8px 0 0"},
      el("button", {class:"btn small", text:"🖨 Imprimer les fiches (imprimante normale)", onclick:function(){ imprimerDoc(docCartonsHtml(cl, plan, etqChoix(), lot), etqFormat(), "8mm", "Fiches_cartons_" + cl + "_" + lot); }}),
      el("button", {class:"btn small sec", text:"📗 Fiches cartons (Excel)", onclick:function(){ exportFichesCartons(lot, cl, plan); }}),
      el("button", {class:"btn small sec", text:"🏷 Base NiceLabel (Excel)", onclick:function(){ exportNiceLabel(lot, cl, plan); }})));
    card.appendChild(el("p", {class:"mut", style:"margin:8px 0 0;font-size:12px", text:"NiceLabel 2017 : dans votre étiquette (logo, destinataire, « Carton N° », « Taille », « Modèle », « Quantité » et tableau déjà dessinés), Base de données › Excel, choisissez ce fichier et la feuille « Feuil1 », comme dans votre modèle « colisage » (une ligne = une étiquette). Champs : N_Colis, Bloc_Tailles, Bloc_Modeles, Bloc_Quantites (une ligne par modèle et taille), Total_Carton."}));
    out.push(card);
  });
  return out;
}

/* liste total : quantités mises en carton pour ce client (y compris le surplus d'un autre client) ; sinon, quantités emballées */
function docTotalHtml(lot, client){
  var tot = stageTotals(), libs = [], by = {}, man = cartonsLot(lot, client).filter(function(c){ return c.manuel; });
  if (man.length){
    man.forEach(function(c){ c.items.forEach(function(x){ var b = by[x.lib]; if (!b){ b = by[x.lib] = {lib:x.lib, q:{}}; libs.push(b); } b.q[x.size] = (b.q[x.size] || 0) + x.q; }); });
  } else {
    filtered(lot, client).forEach(function(l){ var b = by[l.lib]; if (!b){ b = by[l.lib] = {lib:l.lib, q:{}}; libs.push(b); } b.q[l.size] = (tot[l.id] || {}).emb || 0; });
  }
  var total = 0, corps = libs.map(function(b){
    var nom = nomDoc(b.lib).toUpperCase(), sizes = (client === "ALLOGA" && ALLOGA_ONLY[b.lib]) ? ALLOGA_ONLY[b.lib] : SZ.filter(function(s){ return s in b.q; });
    return '<tr class="tot-grp"><td>' + hx(nom) + '</td><td></td></tr>' + sizes.map(function(s){
      var q = b.q[s] || 0; total += q;
      return '<tr><td>' + hx(nom) + ' ' + s + '</td><td>' + q + '</td></tr>';
    }).join("");
  }).join("");
  return '<div class="tot-info">Commande ' + hx(lot) + ' ' + hx((PK_DESTINATAIRES[client] || {}).nom || client) + '</div>' +
    '<table class="tot-tab"><thead><tr><th>MODELE</th><th>QUANTITE</th></tr></thead><tbody>' + corps + '</tbody><tfoot><tr><td>TOTAL</td><td>' + total + '</td></tr></tfoot></table>';
}
var PK_DOC_CSS = [
  "#pk-doc-zone{display:none;font-family:Arial,Helvetica,sans-serif;color:#000}",
  "@media print{body>*:not(#pk-doc-zone){display:none!important}html,body{background:#fff!important;padding:0!important;margin:0!important;height:auto!important;overflow:visible!important}#pk-doc-zone{display:block}}",
  "#pk-doc-zone *{-webkit-print-color-adjust:exact;print-color-adjust:exact;box-sizing:border-box;text-transform:none;letter-spacing:0}",
  "#pk-doc-zone table{border-collapse:collapse;width:auto;font-variant-numeric:normal}",
  "#pk-doc-zone th,#pk-doc-zone td{border:1px solid #000;font-size:inherit!important;color:#000!important;background:transparent;line-height:1.25;white-space:normal;position:static}",
  "#pk-doc-zone th{font-weight:bold!important}",
  "#pk-doc-zone .etq-page{display:grid;gap:6mm;break-after:page;page-break-after:always}",
  "#pk-doc-zone .etq-page:last-child{break-after:auto;page-break-after:auto}",
  "#pk-doc-zone .p1 .etq-page{grid-template-columns:1fr}",
  "#pk-doc-zone .p2 .etq-page{grid-template-columns:1fr;grid-template-rows:1fr 1fr;height:270mm}",
  "#pk-doc-zone .p4 .etq-page{grid-template-columns:1fr 1fr;grid-template-rows:1fr 1fr;height:270mm}",
  "#pk-doc-zone .etq{border:1px dashed #999;padding:4mm;font-family:Arial,Helvetica,sans-serif;background:#fff}",
  "#pk-doc-zone .etq-flux .etq{display:inline-block;vertical-align:top;margin:0 0 5mm;break-inside:avoid;page-break-inside:avoid}",
  "#pk-doc-zone .etq-flux.p4 .etq,#pk-doc-zone .etq-flux.p4l .etq{width:calc(50% - 2.5mm)}",
  "#pk-doc-zone .etq-flux.p4 .etq:nth-child(odd),#pk-doc-zone .etq-flux.p4l .etq:nth-child(odd){margin-right:5mm}",
  "#pk-doc-zone .etq-flux.p2 .etq{width:100%}",
  "#pk-doc-zone .etq-tab td.etq-nom{text-align:left;font-weight:bold;vertical-align:middle}",
  "#pk-doc-zone .etq-tab td.etq-q{font-weight:bold}",
  "#pk-doc-zone .etq-tab tr.etq-mod td{border-top:1.5px solid #000}",
  "#pk-doc-zone .etq-tab tr.etq-tot td{font-weight:bold;background:#eee}",
  "#pk-doc-zone .etq-haut{display:flex;gap:4mm;align-items:flex-start;justify-content:space-between}",
  "#pk-doc-zone .etq-logo{flex:0 0 38%}",
  "#pk-doc-zone .etq-logo img{display:block;height:auto;max-width:100%}",
  "#pk-doc-zone .p4 .etq-logo img{width:24mm}#pk-doc-zone .p2 .etq-logo img{width:34mm}#pk-doc-zone .p1 .etq-logo img{width:50mm}",
  "#pk-doc-zone .etq-dest{flex:0 1 auto;margin-left:auto;line-height:1.25}",   /* destinataire calé à droite de la fiche */
  "#pk-doc-zone .etq-num{border:1px solid #000;text-align:center;font-family:Arial,Helvetica,sans-serif;font-weight:bold;margin-top:3mm;padding:1mm}",
  "#pk-doc-zone .etq-tab{width:100%;font-family:Arial,Helvetica,sans-serif}",
  "#pk-doc-zone .etq-tab th,#pk-doc-zone .etq-tab td{text-align:center;padding:1mm 1.5mm;border-top:none}",
  "#pk-doc-zone .etq-tab th{background:#eee}",
  "#pk-doc-zone .p4 .etq-dest{font-size:8.5pt}#pk-doc-zone .p4 .etq-num{font-size:13pt}#pk-doc-zone .p4 .etq-tab{font-size:9.5pt}",
  "#pk-doc-zone .p2 .etq-dest{font-size:11pt}#pk-doc-zone .p2 .etq-num{font-size:18pt}#pk-doc-zone .p2 .etq-tab{font-size:12pt}",
  "#pk-doc-zone .etq-info{width:100%;margin-top:2mm;font-family:Arial,Helvetica,sans-serif}",
  "#pk-doc-zone .p4l .etq-page{grid-template-columns:1fr 1fr;grid-template-rows:1fr 1fr;height:190mm;gap:5mm}",
  "#pk-doc-zone .p4l .etq{padding:2.5mm 3.5mm}#pk-doc-zone .p4l .etq-logo{flex:0 0 26%}#pk-doc-zone .p4l .etq-logo img{width:19mm}#pk-doc-zone .p4l .etq-dest{font-size:8.5pt;line-height:1.2}",
  "#pk-doc-zone .p4l .etq-num{font-size:14pt;margin-top:1.5mm;padding:0.6mm}#pk-doc-zone .p4l .etq-tab{font-size:10pt}#pk-doc-zone .p4l .etq-tab th,#pk-doc-zone .p4l .etq-tab td{padding:0.7mm 1.5mm}#pk-doc-zone .p4l .etq-info{font-size:10pt}",
  "#pk-doc-zone .etq-flux.p4l .etq{margin-bottom:4mm}",
  "#pk-doc-zone .etq-info td{padding:1.2mm 2mm;text-align:left}#pk-doc-zone .etq-info td:first-child{width:45%}",
  "#pk-doc-zone .p4 .etq-info{font-size:9.5pt}#pk-doc-zone .p2 .etq-info{font-size:12pt}#pk-doc-zone .p1 .etq-info{font-size:16pt}",
  "#pk-doc-zone .p1 .etq-dest{font-size:15pt}#pk-doc-zone .p1 .etq-num{font-size:26pt}#pk-doc-zone .p1 .etq-tab{font-size:16pt}",
  "#pk-doc-zone .etqv-page{display:grid;gap:5mm;margin:0 auto;overflow:hidden;break-after:page;page-break-after:always;break-inside:avoid;page-break-inside:avoid}",
  "#pk-doc-zone .etqv-page:last-child{break-after:auto;page-break-after:auto}",
  "#pk-doc-zone .etqv-page.seule{height:auto!important;min-height:0;overflow:visible}",
  "#pk-doc-zone .etqv-cell{display:flex;min-width:0;min-height:0}",
  "#pk-doc-zone .etqv-cell .etq{flex:1 1 auto;min-width:0;overflow:hidden}",
  "#pk-doc-zone .etqv-cell .etq-logo{flex:0 0 auto}#pk-doc-zone .etqv-cell .etq-logo img{max-width:none}",
  "#pk-doc-zone .s1 .etq{padding:6mm}#pk-doc-zone .s1 .etq-logo img{width:48mm}#pk-doc-zone .s1 .etq-dest{font-size:14pt}#pk-doc-zone .s1 .etq-num{font-size:24pt;margin-top:5mm}#pk-doc-zone .s1 .etq-tab,#pk-doc-zone .s1 .etq-info{font-size:15pt}#pk-doc-zone .s1 .etq-tab td,#pk-doc-zone .s1 .etq-tab th{padding:1.6mm 2mm}",
  "#pk-doc-zone .s2 .etq{padding:4.5mm}#pk-doc-zone .s2 .etq-logo img{width:32mm}#pk-doc-zone .s2 .etq-dest{font-size:11pt}#pk-doc-zone .s2 .etq-num{font-size:18pt}#pk-doc-zone .s2 .etq-tab,#pk-doc-zone .s2 .etq-info{font-size:12pt}",
  "#pk-doc-zone .s4 .etq{padding:3mm}#pk-doc-zone .s4 .etq-logo img{width:22mm}#pk-doc-zone .s4 .etq-dest{font-size:8.5pt;line-height:1.2}#pk-doc-zone .s4 .etq-num{font-size:13pt;margin-top:2mm;padding:.6mm}#pk-doc-zone .s4 .etq-tab,#pk-doc-zone .s4 .etq-info{font-size:9.5pt}#pk-doc-zone .s4 .etq-tab td,#pk-doc-zone .s4 .etq-tab th{padding:.7mm 1.2mm}",
  "#pk-doc-zone .s1.serre .etq-dest{font-size:11pt}#pk-doc-zone .s1.serre .etq-num{font-size:18pt;margin-top:3mm}#pk-doc-zone .s1.serre .etq-tab,#pk-doc-zone .s1.serre .etq-info{font-size:11pt}#pk-doc-zone .s1.serre .etq-tab td{padding:.8mm 1.5mm}",
  "#pk-doc-zone .s2.serre .etq-dest{font-size:9pt}#pk-doc-zone .s2.serre .etq-num{font-size:14pt}#pk-doc-zone .s2.serre .etq-tab,#pk-doc-zone .s2.serre .etq-info{font-size:9.5pt}#pk-doc-zone .s2.serre .etq-tab td{padding:.5mm 1.2mm}",
  "#pk-doc-zone .s4.serre .etq-dest{font-size:7.5pt}#pk-doc-zone .s4.serre .etq-num{font-size:11pt;margin-top:1.2mm}#pk-doc-zone .s4.serre .etq-tab,#pk-doc-zone .s4.serre .etq-info{font-size:8pt}#pk-doc-zone .s4.serre .etq-tab td,#pk-doc-zone .s4.serre .etq-tab th{padding:.3mm 1mm}",
  "#pk-doc-zone .etroit .etq-logo img{width:18mm}#pk-doc-zone .etroit .etq-haut{gap:2mm}",
  "#pk-doc-zone .col-entete{display:flex;justify-content:space-between;gap:10mm;font-family:Georgia,'Times New Roman',serif;font-size:10pt;line-height:1.3}",
  "#pk-doc-zone .col-info{font-size:8.5pt;color:#333;margin:3mm 0 2mm}",
  "#pk-doc-zone .col-tab{width:100%;font-size:8.5pt}",
  "#pk-doc-zone .col-tab th{background:#eee!important;padding:1.5mm 1mm}",
  "#pk-doc-zone .col-tab td{text-align:center;padding:1mm}",
  "#pk-doc-zone .col-tab tr{break-inside:avoid;page-break-inside:avoid}",
  "#pk-doc-zone .col-tab thead{display:table-header-group}",
  "#pk-doc-zone .col-tab tfoot td{font-weight:bold;background:#eee}",
  "#pk-doc-zone .gauche{text-align:left!important}",
  "#pk-doc-zone .col-pied{margin-top:4mm;font-size:9pt;width:90mm}",
  "#pk-doc-zone .col-pied td{padding:1mm 2mm}#pk-doc-zone .col-pied td:first-child{width:55%}",
  "#pk-doc-zone .tot-info{font-size:12pt;font-weight:bold;color:#000;margin-bottom:3mm}",
  "#pk-doc-zone .tot-tab{width:150mm;font-size:10pt}",
  "#pk-doc-zone .tot-tab th{font-weight:normal!important;padding:1.5mm}",
  "#pk-doc-zone .tot-tab td{padding:1mm 1.5mm}",
  "#pk-doc-zone .tot-tab td:last-child,#pk-doc-zone .tot-tab th:last-child{width:35mm;text-align:center}",
  "#pk-doc-zone .tot-tab .tot-grp td{font-weight:bold;font-size:12.5pt!important}",
  "#pk-doc-zone .tot-tab tfoot td{font-weight:bold}",
  "#pk-doc-zone .tot-tab tr{break-inside:avoid;page-break-inside:avoid}"
].join("\n");
/* impression : dans la page du groupe (le cadre seul s'imprime mal sur téléphone), sinon ici */
/* Aperçu : le document s'ouvre en plein écran, à la largeur de l'écran (lisible), avec Imprimer,
   zoom (− Ajuster +) et Fermer. L'impression reste la même (A4, une page par fiche). */
function imprimerDoc(html, format, marge, titre){
  var full = "<style>@page{size:" + format + ";margin:" + marge + "}\n" + PK_DOC_CSS + "</style>" + html;
  titre = nomFichier(titre);
  var imprimer = function(){ if (HOST && typeof HOST.imprimer === "function") HOST.imprimer(full, titre); else imprimerIci(full, titre); };
  if (!(HOST && typeof HOST.imprimer === "function")) preparerZone(full);
  apercuDoc(full, titre, format, marge, imprimer);
}
function apercuDoc(full, titre, format, marge, imprimer){
  /* dans l'application : l'aperçu est construit et géré par la page principale (ses boutons restent actifs même si ce
     cadre est rechargé, et le bouton « retour » du téléphone le ferme) */
  if (HOST && typeof HOST.apercu === "function"){ try { return HOST.apercu(full, titre, format, marge); } catch (e) {} }
  var D = document;
  try { if (HOST && window.parent && window.parent !== window && window.parent.document && window.parent.document.body) D = window.parent.document; } catch (e) {}
  var ancien = D.getElementById("pk-apercu"); if (ancien) ancien.remove();
  var pays = /landscape/.test(format), pw = pays ? 297 : 210, ph = pays ? 210 : 297, zoom = 1, ajuste = true;
  var ov = D.createElement("div"); ov.id = "pk-apercu"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-label", "Aperçu avant impression");
  ov.setAttribute("style", "position:fixed;inset:0;z-index:2147483000;display:flex;flex-direction:column;background:#525659;font-family:system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif");
  var bar = D.createElement("div");
  bar.setAttribute("style", "display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:8px 12px;background:#1F3864;color:#fff;box-shadow:0 2px 6px rgba(0,0,0,.3)");
  var t = D.createElement("div"); t.textContent = "👁 " + String(titre).replace(/_/g, " ") + " · A4 " + (pays ? "paysage" : "portrait");
  t.setAttribute("style", "flex:1 1 200px;min-width:0;font-weight:700;font-size:15px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap");
  bar.appendChild(t);
  function bouton(txt, titreB, fn, fort){ var b = D.createElement("button"); b.type = "button"; b.textContent = txt; b.title = titreB; b.setAttribute("data-ap", titreB);
    b.setAttribute("style", "border:0;border-radius:10px;padding:8px 14px;min-height:40px;font:inherit;font-size:15px;font-weight:700;cursor:pointer;" + (fort ? "background:#fff;color:#1F3864" : "background:rgba(255,255,255,.16);color:#fff"));
    b.addEventListener("click", fn); bar.appendChild(b); return b; }
  var fr = D.createElement("iframe"); fr.title = "Aperçu"; fr.setAttribute("style", "flex:1;width:100%;border:0;background:#525659");
  function zone(){ try { return fr.contentDocument && fr.contentDocument.getElementById("pk-doc-zone"); } catch (e) { return null; } }
  function appliquer(){ var z = zone(); if (!z) return;
    if (ajuste){ var px = pw * 96 / 25.4; zoom = Math.max(0.3, Math.min(4, (fr.clientWidth - 28) / px)); }
    z.style.zoom = String(zoom); }
  function fermer(){ ov.remove(); D.removeEventListener("keydown", clavier); try { (D.defaultView || window).removeEventListener("resize", appliquer); } catch (e) {} }
  function clavier(ev){ if (ev.key === "Escape") fermer(); }
  bouton("🖨 Imprimer", "Imprimer", function(){ imprimer(); }, true);
  bouton("−", "Réduire", function(){ ajuste = false; zoom = Math.max(0.3, zoom / 1.2); appliquer(); });
  bouton("↔ Ajuster", "Ajuster à l'écran", function(){ ajuste = true; appliquer(); });
  bouton("+", "Agrandir", function(){ ajuste = false; zoom = Math.min(4, zoom * 1.2); appliquer(); });
  bouton("✕ Fermer", "Fermer", fermer);
  ov.appendChild(bar); ov.appendChild(fr); D.body.appendChild(ov);
  fr.addEventListener("load", appliquer);
  fr.srcdoc = '<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>' +
    'html,body{margin:0;padding:0;background:#525659}' +
    '#pk-doc-zone{display:block!important;box-sizing:border-box;width:' + pw + 'mm;min-height:' + ph + 'mm;padding:' + marge + ';margin:14px auto;background:#fff;box-shadow:0 2px 14px rgba(0,0,0,.45)}' +
    '#pk-doc-zone .grl-saut,#pk-doc-zone .sec-colis,#pk-doc-zone .sec-total{margin-top:8mm;padding-top:8mm;border-top:3px dashed #9aa4b5}' +
    '#pk-doc-zone .etq-page{margin-bottom:8mm;padding-bottom:8mm;border-bottom:3px dashed #9aa4b5}' +
    '</style></head><body><div id="pk-doc-zone">' + full + '</div></body></html>';
  D.addEventListener("keydown", clavier);
  try { (D.defaultView || window).addEventListener("resize", appliquer); } catch (e) {}
  return ov;
}
/* zone imprimée (cachée à l'écran) */
function preparerZone(full){
  var z = document.getElementById("pk-doc-zone"); if (z) z.remove();
  z = document.createElement("div"); z.id = "pk-doc-zone"; z.innerHTML = full; document.body.appendChild(z);
  return z;
}
function imprimerIci(full, titre){
  preparerZone(full);
  var avant = document.title;
  var fin = function(){ var x = document.getElementById("pk-doc-zone"); if (x) x.remove(); document.title = avant; window.removeEventListener("afterprint", fin); };
  window.addEventListener("afterprint", fin); document.title = titre;
  setTimeout(function(){ window.print(); }, 150);
}
/* orientation d'impression de la liste de colisage et de la liste total (retenue sur l'appareil) */
var ORI_DEF = {col:"landscape", tot:"portrait", rec:"portrait", etat:"portrait"};
function ori(k){ try { var o = JSON.parse(localStorage.getItem("pk_orient") || "{}"); if (o[k] === "portrait" || o[k] === "landscape") return o[k]; } catch (e) {} return ORI_DEF[k]; }
function setOri(k, v){ try { var o = JSON.parse(localStorage.getItem("pk_orient") || "{}"); o[k] = v; localStorage.setItem("pk_orient", JSON.stringify(o)); } catch (e) {} }
/* bouton Portrait / Paysage d'un document (k : col, tot, etat) ; le choix est gardé sur l'appareil */
function oriSeg(k){
  var b = el("div", {class:"seg"}, el("span", {class:"mut", style:"align-self:center", text:"Orientation :"}));
  [["portrait", "Portrait"], ["landscape", "Paysage"]].forEach(function(o){ b.appendChild(el("button", {class:ori(k) === o[0] ? "on" : "", text:o[1], onclick:function(){ setOri(k, o[0]); render(true); }})); });
  return b;
}
function oriBloc(){
  var b = el("div", {class:"seg", style:"flex-wrap:wrap;margin:8px 0 0"});
  [["col", "Liste de colisage"], ["tot", "Liste total"]].forEach(function(x){
    b.appendChild(el("span", {class:"mut", style:"align-self:center;font-weight:600", text:x[1] + " :"}));
    [["portrait", "Portrait"], ["landscape", "Paysage"]].forEach(function(o){ b.appendChild(el("button", {class:ori(x[0]) === o[0] ? "on" : "", text:o[1], onclick:function(){ setOri(x[0], o[0]); render(true); }})); });
  });
  return b;
}
function imprimerEmballage(lot, client, type){
  var r = colisRegle(client);
  if (type === "total"){ imprimerDoc(docTotalHtml(lot, client), "A4 " + ori("tot"), "10mm", "Liste_total_" + client + "_" + lot + "_" + today()); return; }
  if (!r && !cartonsManuels(lot, client).length){ toast("Aucun carton saisi pour " + client + " (étape Emballage)."); return; }
  var colis = cartonsLot(lot, client);
  if (type === "cartons"){
    colis = colis.filter(function(c){ return ui.etqOuv || !c.ouvert; });
    if (!colis.length){ toast("Aucun carton fermé à imprimer pour l'instant."); return; }
    imprimerDoc(docCartonsHtml(client, colis, etqChoix(), lot), etqFormat(), "8mm", "Cartons_" + client + "_" + lot + "_" + today());
  } else {
    if (!colis.length){ toast("Aucun carton pour l'instant."); return; }
    imprimerDoc(docColisageHtml(lot, client, colis), "A4 " + ori("col"), "10mm", "Colisage_" + client + "_" + lot + "_" + today());
  }
}
function cartonsCards(lot, lines){
  var clients = sortedUnique(lines.map(function(l){ return l.client; })), tot = stageTotals(), out = [];
  clients.forEach(function(cli){
    var r = colisRegle(cli), emb = 0, man = cartonsManuels(lot, cli).length > 0;
    lines.forEach(function(l){ if (l.client === cli) emb += (tot[l.id] || {}).emb || 0; });
    var card = el("div", {class:"card cartons"}, el("h2", {text:"Documents d'export " + cli}));
    var actions = el("div", {class:"actions", style:"margin:10px 0 0"});
    if (r || man) card.appendChild(toutDocsBloc(lot, cli));
    if (r || man){
      var colis = cartonsLot(lot, cli), fermes = colis.filter(function(c){ return !c.ouvert; }), ouverts = colis.filter(function(c){ return c.ouvert; }), enCarton = 0;
      colis.forEach(function(c){ enCarton += c.q; });
      card.appendChild(el("div", {class:"stat", style:"margin-bottom:8px"},
        el("div", null, el("b", {text:fmt(emb)}), el("span", {text:"pièces emballées"})),
        el("div", null, el("b", {text:String(colis.length)}), el("span", {text:man ? "carton(s)" : "carton(s) · " + fermes.length + " fermé(s)"})),
        el("div", null, el("b", {text:fmt(poidsTotal(colis), poidsTotal(colis) % 1 ? 1 : 0) + " kg"}), el("span", {text:"poids brut"}))));
      if (!man && r) card.appendChild(el("p", {class:"mut", style:"margin:0", text:"Cartons calculés automatiquement (règle " + cli + " : " + r.n + " pièces maximum, une seule taille, " + fmt(r.kg, r.kg % 1 ? 1 : 0) + " kg le carton plein). Les cartons saisis à l'étape Emballage remplacent ce calcul."}));
      lines.forEach(function(l){ if (l.client === cli) enCarton += enCartonExports(l.id, null, null); });
      if (man && enCarton !== emb) card.appendChild(el("div", {class:"msg err", text:fmt(emb - enCarton) + " pièce(s) emballée(s) hors carton (saisies en mode détaillé) : elles ne figurent pas sur la liste de colisage."}));
      if (ouverts.length) card.appendChild(el("div", {class:"msg", text:"En cours de remplissage : " + ouverts.map(function(c){ return "N°" + c.n + " " + cartonResume(c) + "/" + r.n; }).join(" · ")}));
      if (colis.length) card.appendChild(el("div", {class:"mut", style:"margin-top:6px", text:"Cartons N° " + plages(colis.map(function(c){ return c.n; }))}));
      card.appendChild(etqChoixUI());
      if (ouverts.length){
        var cb = el("input", {type:"checkbox", style:"width:18px;height:18px;min-height:0"}); cb.checked = !!ui.etqOuv;
        cb.addEventListener("change", function(){ ui.etqOuv = cb.checked; render(true); });
        card.appendChild(el("label", {class:"mut", style:"display:flex;align-items:center;gap:8px;margin:4px 0"}, cb, "inclure les cartons en cours de remplissage"));
      }
      actions.appendChild(el("button", {class:"btn small", text:"📦 Étiquettes cartons (" + (ui.etqOuv ? colis.length : fermes.length) + ")", onclick:function(){ imprimerEmballage(lot, cli, "cartons"); }}));
      actions.appendChild(el("button", {class:"btn small sec", text:"📗 Fiches cartons (Excel)", onclick:function(){ exportFichesCartons(lot, cli); }}));
      actions.appendChild(el("button", {class:"btn small sec", text:"🏷 Base NiceLabel (Excel)", onclick:function(){ exportNiceLabel(lot, cli, cartonsLot(lot, cli).filter(function(c){ return ui.etqOuv || !c.ouvert; })); }}));
      actions.appendChild(el("button", {class:"btn small sec", text:"📋 Liste de colisage", onclick:function(){ imprimerEmballage(lot, cli, "colisage"); }}));
    } else {
      card.appendChild(el("p", {class:"mut", style:"margin:0", text:fmt(emb) + " pièce(s) emballée(s). Saisissez les cartons à l'étape Emballage (ou définissez la règle de colisage " + cli + " dans Réglages) pour obtenir les étiquettes et la liste de colisage."}));
    }
    actions.appendChild(el("button", {class:"btn small sec", text:"Σ Liste total", onclick:function(){ imprimerEmballage(lot, cli, "total"); }}));
    card.appendChild(actions);
    card.appendChild(oriBloc());
    card.appendChild(el("p", {class:"mut", style:"margin:8px 0 0;font-size:12px", text:"Documents dynamiques : ils se mettent à jour à chaque carton."}));
    out.push(card);
  });
  return out;
}

/* ---------- Emballage par carton (mode simple) ----------
   On choisit le client, un ou plusieurs modèles, on remplit les quantités par taille et on valide le carton :
   il prend le numéro suivant, l'emballage et le contrôle sont enregistrés, la liste de colisage et la liste total se mettent à jour.
   Un carton peut être modifié ou supprimé (les cartons suivants sont renumérotés). */
function prochainNumero(lot, cl){ var n = 0; cartonsDe(lot).forEach(function(c){ if (c.cl === cl && c.n > n) n = c.n; }); return n + 1; }
/* ancien carton retiré (ids) + nouveaux mouvements : emballage et contrôle du même nombre de pièces */
function mouvementsCarton(c){
  /* pièces prises dans les pièces déjà contrôlées ; contrôle (auto) seulement pour ce qui manque */
  var out = [], parL = {};
  (c.it || []).forEach(function(x){ if (!x[1]) return; parL[x[0]] = (parL[x[0]] || 0) + x[1]; });
  Object.keys(parL).forEach(function(id){
    var ctl = 0, emb = 0; S.moves.forEach(function(m){ if (m.lineId !== id || (c.id && m.ct === c.id)) return; if (m.stage === "ctl") ctl += m.qty || 0; else if (m.stage === "emb") emb += (m.qty || 0) + (m.nc || 0); });
    var manque = emb + parL[id] - ctl;
    if (manque > 0) out.push({id:nid("M"), date:c.d, lineId:id, stage:"ctl", qty:manque, nc:0, note:"Contrôle (auto) · carton N°" + c.n, ct:c.id});
    out.push({id:nid("M"), date:c.d, lineId:id, stage:"emb", qty:parL[id], nc:0, note:"Carton N°" + c.n, ct:c.id});
  });
  return out;
}
/* Une pièce ne peut être mise en carton que si elle est revenue de la GADH :
   pièces en carton (tous clients, hors carton en cours de modification) ≤ retour GADH de la ligne. */
function totalEnCartons(lot, lineId, saufId){
  var q = 0; ((S.cartons || {})[lot] || []).forEach(function(c){ if (c.id === saufId) return; (c.it || []).forEach(function(x){ if (x[0] === lineId) q += x[1]; }); });
  return q + enCartonExports(lineId, saufId, null);
}
/* pièces d'une ligne mises dans les cartons des exports (tous, ou ceux d'un client) */
function enCartonExports(lineId, saufId, cl){
  var q = 0; (S.exports || []).forEach(function(e){ if (cl && e.cl !== cl) return; e.cartons.forEach(function(c){ if (c.id === saufId) return; c.it.forEach(function(x){ if (x[0] === lineId) q += x[1]; }); }); });
  return q;
}
function retourGadh(lineId){ return (stageTotals()[lineId] || {}).ret || 0; }
/* pièces d'une ligne expédiées en dehors des exports (passages « Expédition » saisis dans Flux ou Pilotage) */
function expHorsExports(lineId){
  var ids = {}; (S.exports || []).forEach(function(e){ ids[e.id] = 1; (e.cartons || []).forEach(function(c){ ids[c.id] = 1; }); });
  var q = 0; S.moves.forEach(function(m){ if (m.lineId === lineId && m.stage === "exp" && !(m.ct && ids[m.ct])) q += m.qty || 0; });
  return Math.max(0, q);
}
/* pièces d'une ligne déjà prises : toutes les pièces emballées (cartons d'export, cartons d'emballage, passages
   « Emballée » de Flux), hors le carton en cours de modification. Les pièces expédiées sont passées par
   l'emballage : elles y sont déjà comptées. */
function piecesPrises(lot, lineId, saufId){
  var q = 0; S.moves.forEach(function(m){ if (m.lineId === lineId && m.stage === "emb" && !(saufId && m.ct === saufId)) q += (m.qty || 0) + (m.nc || 0); });
  return Math.max(0, q, expHorsExports(lineId));
}
/* pièces d'une ligne déjà prises pour son client (limite de commande) : comme piecesPrises, cartons du client seulement */
function commandePrise(lot, cl, lineId, saufId){ return Math.max(enCarton(lot, cl, lineId, saufId), enCartonExports(lineId, saufId, cl) + expHorsExports(lineId)); }
function dispoRetour(lot, lineId, saufId){ return Math.max(0, retourGadh(lineId) - piecesPrises(lot, lineId, saufId)); }
function erreurRetour(l, demande, lot, saufId){
  var ret = retourGadh(l.id), deja = piecesPrises(lot, l.id, saufId), dispo = Math.max(0, ret - deja);
  if (demande <= dispo) return "";
  return nomDoc(l.lib) + " taille " + l.size + " : retour GADH " + fmt(ret) + ", déjà en carton ou expédié " + fmt(deja) + " — il reste " + fmt(dispo) + " pièce(s) à emballer" + (ret ? "" : " (saisissez d'abord le retour GADH)");
}
function verifierRetour(lot, cartons){
  var parL = {}; cartons.forEach(function(c){ (c.it || []).forEach(function(x){ if (x[1] > 0) parL[x[0]] = (parL[x[0]] || 0) + x[1]; }); });
  var saufId = cartons.length === 1 ? cartons[0].id : null;
  Object.keys(parL).forEach(function(id){ var l = lineById(id); if (!l) return; var e = erreurRetour(l, parL[id], lot, saufId); if (e) throw new Error(e + "."); });
}
function enregistrerCarton(lot, c){
  verifierRetour(lot, [c]);
  var anciens = {}; S.moves.forEach(function(m){ if (m.ct && m.ct === c.id) anciens[m.id] = 1; });
  var nm = mouvementsCarton(c);
  checkMoves(nm, anciens);
  S.moves = S.moves.filter(function(m){ return !anciens[m.id]; }).concat(nm);
  var C = cartonsDe(lot), i = C.findIndex(function(x){ return x.id === c.id; });
  if (i >= 0) C[i] = c; else C.push(c);
}
function supprimerCarton(lot, id){
  var C = cartonsDe(lot), c = C.filter(function(x){ return x.id === id; })[0]; if (!c) return;
  var anciens = {}; S.moves.forEach(function(m){ if (m.ct === id) anciens[m.id] = 1; });
  checkMoves([], anciens);
  S.moves = S.moves.filter(function(m){ return !anciens[m.id]; });
  S.cartons[lot] = C.filter(function(x){ return x.id !== id; });
  S.cartons[lot].forEach(function(x){ if (x.cl === c.cl && x.n > c.n){ x.n--; S.moves.forEach(function(m){ if (m.ct === x.id) m.note = (m.stage === "ctl" ? "Contrôle (auto) · carton N°" : "Carton N°") + x.n; }); } });
}
/* pièces défectueuses : retournées de la GADH − emballées (un surplus vient d'une commande précédente) */
function ecartCard(lot, rows){
  var tot = stageTotals(), lst = rows.filter(function(l){ var t = tot[l.id] || {}; return (t.ret || 0) || (t.emb || 0); });
  var c = el("div", {class:"card"}, el("h2", {text:"Pièces défectueuses"}), el("p", {class:"mut", style:"margin:0 0 8px", text:"Retournées de la GADH − emballées, par taille. L'écart est définitif quand l'emballage de la commande est terminé. Une quantité emballée plus grande vient d'une commande précédente."}));
  if (!lst.length){ c.appendChild(el("p", {class:"mut", text:"Rien de retourné ni d'emballé pour l'instant."})); return c; }
  var t = el("table"), tb = el("tbody"), sr = 0, se = 0, sd = 0;
  t.appendChild(el("thead", null, el("tr", null, el("th", {class:"l", text:"Article"}), el("th", {text:"Retour GADH"}), el("th", {text:"Emballées"}), el("th", {text:"Écart"}))));
  lst.forEach(function(l){
    var x = tot[l.id] || {}, r = x.ret || 0, e = x.emb || 0, d = r - e; sr += r; se += e; if (d > 0) sd += d;
    tb.appendChild(el("tr", null, el("td", {class:"l", text:nomDoc(l.lib) + " " + l.size + (rows.some(function(y){ return y.client !== l.client; }) ? " · " + l.client : "")}), el("td", {text:fmt(r)}), el("td", {text:fmt(e)}),
      el("td", {class:d > 0 ? "bad" : d < 0 ? "ok" : "", text:d > 0 ? d + " défaut" + (d > 1 ? "s" : "") : d < 0 ? "+" + (-d) + " (cde préc.)" : "—"})));
  });
  tb.appendChild(el("tr", {class:"tot"}, el("td", {class:"l", text:"TOTAL"}), el("td", {text:fmt(sr)}), el("td", {text:fmt(se)}), el("td", {text:sd ? fmt(sd) + " défaut(s)" : "—"})));
  t.appendChild(tb); c.appendChild(el("div", {class:"tw"}, t));
  return c;
}
function sxEmballage(v, lot, rows){
  if (VUE !== "gadh") v.appendChild(el("div", {class:"sx-tout", style:"margin-bottom:12px"},
    el("div", {style:"font-weight:700;font-size:16px", text:"📦 Les cartons se préparent dans l'onglet Exports"}),
    el("div", {class:"mut", style:"margin:4px 0 8px", text:"Un export peut contenir des pièces de plusieurs commandes. Cette page reste disponible pour les cartons déjà commencés ici."}),
    el("button", {class:"btn", text:"Aller aux exports", onclick:function(){ ui.tab = "exp"; ui.xp = null; render(); }})));
  var clients = sortedUnique(rows.map(function(l){ return l.client; })).filter(function(c){ return !estSpecial(c); });
  if (!ui.ecl || clients.indexOf(ui.ecl) < 0) ui.ecl = clients[0];
  if (clients.length > 1){
    var sc = el("div", {class:"seg"}, el("span", {class:"mut", style:"align-self:center;font-weight:600", text:"Cartons pour :"}));
    clients.forEach(function(c){ sc.appendChild(el("button", {class:c === ui.ecl ? "on" : "", text:c, onclick:function(){ ui.ecl = c; ui.ct = null; ui.ctEdit = null; render(); }})); });
    v.appendChild(sc);
  }
  var cl = ui.ecl, R = regleColis(cl), tot = stageTotals(), all = filtered(lot, "*");
  var edit = ui.ctEdit ? cartonsDe(lot).filter(function(c){ return c.id === ui.ctEdit; })[0] : null;
  if (!edit) ui.ctEdit = null;
  var editId = edit ? edit.id : null;
  /* articles : ceux du client, plus le surplus des clients limités à leur commande (ex. surplus ALLOGA sur l'export NEOLYS) */
  var arts = [], dansEdit = {};
  if (edit) edit.it.forEach(function(x){ dansEdit[x[0]] = 1; });
  function ajoutArt(src, lib, sur){ var k = src + "|" + lib; if (arts.some(function(a){ return a.key === k; })) return; arts.push({key:k, src:src, lib:lib, sur:sur, lines:all.filter(function(l){ return l.client === src && l.lib === lib; })}); }
  all.forEach(function(l){ if (l.client === cl) ajoutArt(cl, l.lib, false); });
  if (!(R && R.cde)) all.forEach(function(l){
    if (l.client === cl) return; var Ro = regleColis(l.client); if (!(Ro && Ro.cde)) return;
    if (((tot[l.id] || {}).ret || 0) > l.qty || dansEdit[l.id]) ajoutArt(l.client, l.lib, true);
  });
  if (!ui.ct || ui.ct.cl !== cl || ui.ct.lot !== lot){
    ui.ct = {cl:cl, lot:lot, sel:[], q:{}, kg:""};
    if (edit){ edit.it.forEach(function(x){ var l = lineById(x[0]); if (!l) return; ui.ct.q[l.id] = x[1]; var k = l.client + "|" + l.lib; if (ui.ct.sel.indexOf(k) < 0) ui.ct.sel.push(k); }); ui.ct.kg = edit.kg === null || edit.kg === undefined ? "" : String(edit.kg); }
  }
  var planCl = (!edit && R && R.t1) ? planCartons(lot, cl) : [], faitsN = {};
  cartonsManuels(lot, cl).forEach(function(c){ faitsN[c.n] = 1; });
  var prevu = planCl.filter(function(c){ return !faitsN[c.n]; })[0] || null;
  if (prevu && !ui.ct.manuel && !Object.keys(ui.ct.q).some(function(id){ return ui.ct.q[id] > 0; })){
    var l0 = lineById(prevu.items[0].lineId); ui.ct.sel = [l0.client + "|" + l0.lib]; ui.ct.q = {}; ui.ct.q[l0.id] = prevu.items[0].q; ui.ct.nPrevu = prevu.n;
  }
  var E = ui.ct, t1 = !!(R && R.t1), n = edit ? edit.n : (E.nPrevu && !faitsN[E.nPrevu] ? E.nPrevu : prochainNumero(lot, cl));
  function resteCde(l){ return (R && R.cde && l.client === cl) ? Math.max(0, l.qty - commandePrise(lot, cl, l.id, editId)) : Infinity; }
  /* reste à emballer : limité par la commande (règle du client) ET par le retour GADH */
  function reste(l){ return Math.min(resteCde(l), dispoRetour(lot, l.id, editId)); }
  var fmm = {}; FM.forEach(function(m){ fmm[m[0]] = m; });
  var head = el("div", {class:"sx-carton"}, el("div", {class:"sx-cnum", text:"📦 Carton N°" + n}), el("div", {class:"mut", text:(edit ? "Modification du carton — " : "Nouveau carton — ") + cl + (t1 ? " · une seule taille, " + R.n + " pièces" : "")}));
  if (cl === "ALLOGA") head.appendChild(el("div", {class:"mut", style:"margin-top:4px", text:"Lot " + lot + " · péremption " + (peremption(lot) || "?")}));
  if (!edit && E.nPrevu && n === E.nPrevu) head.appendChild(el("div", {class:"msg", style:"margin-top:8px", text:"Carton prévu : sa fiche est déjà prête. Remplissez-le comme indiqué puis validez."}));
  if (edit) head.appendChild(el("button", {class:"sx-chip", style:"margin-top:8px", text:"Annuler la modification", onclick:function(){ ui.ctEdit = null; ui.ct = null; render(true); }}));
  /* ordre des modèles dans les cartons : au choix tant qu'aucun carton n'est emballé (ex. commencer par PHARMA-FEMME) */
  var modsCl = planCl.length ? modelesDuClient(lot, cl) : [], aucunCarton = !cartonsManuels(lot, cl).length;
  if (!edit && modsCl.length > 1){
    if (aucunCarton){
      var so = el("div", {class:"seg"}, el("span", {class:"mut", style:"align-self:center;font-weight:600", text:"Commencer par :"}));
      modsCl.forEach(function(lib, i){ so.appendChild(el("button", {class:i === 0 ? "on" : "", text:nomDoc(lib), onclick:function(){ if (i === 0) return; commencerAvant(lot, cl, lib); }})); });
      v.appendChild(so);
      v.appendChild(el("p", {class:"mut", style:"margin:-4px 0 10px;font-size:12px", text:"Les cartons N°1, 2, 3… suivent cet ordre. Il se règle aussi tout seul : le premier modèle emballé passe en premier."}));
    } else v.appendChild(el("p", {class:"mut", style:"margin:0 0 10px;font-size:12px", text:"Ordre des cartons : " + modsCl.map(nomDoc).join(" puis ") + " (fixé au premier carton emballé)."}));
  }
  /* cartons déjà enregistrés avec plus de pièces que le retour GADH (saisie d'avant ce contrôle) */
  var trops = filtered(lot, "*").filter(function(l){ return totalEnCartons(lot, l.id, null) > retourGadh(l.id) && cartonsManuels(lot, cl).some(function(c){ return (c.it || []).some(function(x){ return x[0] === l.id; }); }); });
  if (trops.length) v.appendChild(el("div", {class:"sx-alerte", text:"⚠ Plus de pièces en carton que le retour GADH : " + trops.map(function(l){ return nomDoc(l.lib) + " " + l.size + " (+" + fmt(totalEnCartons(lot, l.id, null) - retourGadh(l.id)) + ")"; }).join(", ") + ". Modifiez ou supprimez le carton concerné, ou corrigez le retour GADH."}));
  var tv = (!edit && planCl.length) ? toutValiderCard(lot, cl) : null;
  if (tv) v.appendChild(tv);
  v.appendChild(head);
  v.appendChild(el("div", {class:"mut", style:"font-weight:600;margin:4px 0 6px", text:t1 ? "1. Choisissez le modèle" : "1. Choisissez le ou les modèles du carton"}));
  var ch = el("div", {class:"sx-opts"});
  arts.forEach(function(a){ var m = fmm[a.lib], on = E.sel.indexOf(a.key) >= 0;
    ch.appendChild(el("button", {class:"sx-chip" + (on ? " on" : ""), style:on && m ? "background:#" + m[5] + ";color:#" + m[6] + ";border-color:#" + m[5] : "", text:(on ? "✓ " : "") + nomDoc(a.lib) + (a.sur ? " (surplus " + a.src + ")" : ""), onclick:function(){
      var i = E.sel.indexOf(a.key);
      if (!edit && t1 && i < 0 && !a.sur && aucunCarton && modsCl.length > 1 && modsCl[0] !== a.lib){ commencerAvant(lot, cl, a.lib); return; }
      E.manuel = true; E.nPrevu = null;
      if (t1){ E.sel = i >= 0 ? [] : [a.key]; E.q = {}; }
      else if (i >= 0){ E.sel.splice(i, 1); a.lines.forEach(function(l){ delete E.q[l.id]; }); }
      else E.sel.push(a.key);
      render(true); }})); });
  v.appendChild(ch);
  var bar = el("div", {class:"sx-bar"}), barTxt = el("div", {class:"sx-bartxt"}), go = el("button", {class:"sx-go"});
  function contenu(){ var it = [], q = 0, sz = {}; Object.keys(E.q).forEach(function(id){ if (E.q[id] > 0){ it.push([id, E.q[id]]); q += E.q[id]; var l = lineById(id); if (l) sz[l.size] = 1; } }); return {it:it, q:q, nsz:Object.keys(sz).length}; }
  var avert = el("div", {class:"msg", style:"display:none;background:#fff3cd;color:#5c3b00"});
  function erreurs(){
    var t = contenu(), e = [];
    if (R && t1 && t.q > R.n) e.push(R.n + " pièces maximum par carton");
    if (t1 && t.nsz > 1) e.push("une seule taille par carton");
    t.it.forEach(function(x){ var l = lineById(x[0]); if (!l) return; var er = erreurRetour(l, x[1], lot, editId);
      if (er) e.push(er); else if (x[1] > resteCde(l)) e.push("commande " + cl + " : il reste " + resteCde(l) + " pièce(s) en taille " + l.size + " (le surplus se met sur un autre export)"); });
    return e;
  }
  function maj(){
    var t = contenu(); barTxt.innerHTML = ""; barTxt.appendChild(el("b", {text:fmt(t.q)})); barTxt.appendChild(document.createTextNode(" pièce(s)"));
    var e = erreurs(), a = [];
    if (R && !t1 && t.q > R.n) a.push("plus de " + R.n + " pièces (règle " + cl + ")");
    go.textContent = edit ? "✔ Enregistrer le carton" : "✔ Valider le carton"; go.disabled = !t.q || e.length > 0;
    var msgs = e.map(function(x){ return "⛔ " + x.charAt(0).toUpperCase() + x.slice(1) + "."; }).concat(a.map(function(x){ return "⚠ Attention : " + x + "."; }));
    avert.style.display = msgs.length ? "" : "none"; avert.textContent = msgs.join(" ");
  }
  function ligneSaisie(card, l, a){
    var t = tot[l.id] || {}, row = el("div", {class:"sx-row"}); row.appendChild(el("div", {class:"sx-sz", text:l.size}));
    var inp = el("input", {type:"number", inputmode:"numeric", min:"0", value:String(E.q[l.id] || 0)});
    function poser(q){ q = Math.max(0, q); E.q[l.id] = q; inp.value = String(q); maj(); }
    inp.addEventListener("focus", function(){ try { inp.select(); } catch (e) {} });
    inp.addEventListener("input", function(){ E.q[l.id] = Math.max(0, num(inp.value)); maj(); });
    inp.addEventListener("change", function(){ poser(num(inp.value)); });
    var trop = totalEnCartons(lot, l.id, editId) - (t.ret || 0);
    var infoTxt = a.sur ? "Surplus " + a.src + " : retour " + fmt(t.ret || 0) + " − commande " + fmt(l.qty) + " = " + fmt(Math.max(0, (t.ret || 0) - l.qty)) + " · déjà en carton " + fmt(enCarton(lot, cl, l.id, editId))
      : (R && R.cde) ? "Commande " + fmt(l.qty) + " · en carton " + fmt(enCarton(lot, cl, l.id, editId)) + " · reste " + fmt(reste(l)) + " · retour GADH " + fmt(t.ret || 0)
      : "Retour GADH " + fmt(t.ret || 0) + " · déjà en carton " + fmt(enCarton(lot, cl, l.id, editId)) + " · reste " + fmt(dispoRetour(lot, l.id, editId));
    if (trop > 0) infoTxt += " · ⚠ " + fmt(trop) + " pièce(s) en carton de plus que le retour GADH : corrigez un carton";
    row.appendChild(el("div", {class:"sx-mid"}, el("div", {class:"sx-af" + (trop > 0 ? " sx-trop" : ""), text:infoTxt}),
      el("div", {class:"sx-step"}, el("button", {text:"−", onclick:function(){ poser(num(inp.value) - 1); }}), inp, el("button", {text:"+", onclick:function(){ poser(num(inp.value) + 1); }}))));
    row.appendChild(R ? el("button", {class:"sx-def", title:"Remplir le carton", onclick:function(){ var rs = R.n; Object.keys(E.q).forEach(function(id){ if (id !== l.id) rs -= E.q[id] || 0; }); poser(Math.max(0, Math.min(rs, reste(l)))); }}, el("span", {text:"▣"}), el("span", {text:"Plein " + R.n})) : el("span"));
    card.appendChild(row);
  }
  if (E.sel.length){
    var sels = arts.filter(function(a){ return E.sel.indexOf(a.key) >= 0; });
    if (t1){
      var a = sels[0], choisi = null;
      Object.keys(E.q).forEach(function(id){ if (E.q[id] > 0 || E.q[id] === 0) choisi = choisi || lineById(id); });
      v.appendChild(el("div", {class:"mut", style:"font-weight:600;margin:10px 0 6px", text:"2. Choisissez la taille"}));
      var szs = el("div", {class:"sx-opts"});
      a.lines.forEach(function(l){ var on = choisi && choisi.id === l.id, rs = reste(l);
        szs.appendChild(el("button", {class:"sx-chip sx-szc" + (on ? " on" : "") + (rs === 0 && !on ? " vide" : ""), onclick:function(){ E.manuel = true; E.nPrevu = null; E.q = {}; E.q[l.id] = R ? Math.min(R.n, rs) : 0; render(true); }},
          el("b", {text:l.size}), el("span", {text:rs === Infinity ? "" : (rs ? "reste " + rs : "complet")}))); });
      v.appendChild(szs);
      if (choisi){
        v.appendChild(el("div", {class:"mut", style:"font-weight:600;margin:10px 0 6px", text:"3. Vérifiez la quantité"}));
        var m0 = fmm[a.lib], card0 = el("div", {class:"sx-art"});
        card0.appendChild(el("div", {class:"hd", style:m0 ? "background:#" + m0[5] + ";color:#" + m0[6] : ""}, el("span", {text:nomDoc(a.lib)}), el("span", {class:"cli", text:(cl === "ALLOGA" && refArticle(a.lib, choisi.size) ? "ACL " + refArticle(a.lib, choisi.size).acl : cl)})));
        ligneSaisie(card0, choisi, a);
        v.appendChild(card0);
      }
    } else {
      v.appendChild(el("div", {class:"mut", style:"font-weight:600;margin:10px 0 6px", text:"2. Remplissez les quantités par taille"}));
      sels.forEach(function(a){
        var m = fmm[a.lib], card = el("div", {class:"sx-art"});
        card.appendChild(el("div", {class:"hd", style:m ? "background:#" + m[5] + ";color:#" + m[6] : ""}, el("span", {text:nomDoc(a.lib)}), el("span", {class:"cli", text:a.sur ? "surplus " + a.src : cl})));
        a.lines.forEach(function(l){ ligneSaisie(card, l, a); });
        v.appendChild(card);
      });
    }
    var kgI = el("input", {type:"number", inputmode:"decimal", step:"0.1", min:"0", value:E.kg, placeholder:R ? "auto (" + R.kg + " kg le carton plein)" : "facultatif", style:"max-width:220px"});
    kgI.addEventListener("change", function(){ E.kg = kgI.value; });
    v.appendChild(el("div", {class:"row", style:"margin-bottom:6px"}, el("label", {text:"Poids brut du carton (kg)"}, kgI)));
    v.appendChild(avert);
    go.addEventListener("click", function(){
      var t = contenu(), e = erreurs();
      if (!t.it.length){ toast("Le carton est vide."); return; }
      if (e.length){ toast(e[0]); return; }
      var c = {id:edit ? edit.id : nid("C"), n:n, cl:cl, d:edit ? edit.d : today(), it:t.it, kg:E.kg === "" ? null : (parseFloat(String(E.kg).replace(",", ".")) || 0)};
      try { checkMoves(mouvementsCarton(c), (function(){ var o = {}; S.moves.forEach(function(m){ if (edit && m.ct === edit.id) o[m.id] = 1; }); return o; })()); } catch (er) { toast(er.message); return; }
      ui.pend = {carton:true};
      var box = sxModal();
      box.appendChild(el("div", {class:"sx-cnum", style:"text-align:center", text:"📦 Carton N°" + n}));
      var rec = el("div", {class:"sx-cdet"});
      t.it.forEach(function(x){ var l = lineById(x[0]), ref = cl === "ALLOGA" ? refArticle(l.lib, l.size) : null; rec.appendChild(el("div", null, el("span", {text:nomDoc(l.lib) + " · taille " + l.size + (ref ? " · ACL " + ref.acl : "")}), el("b", {text:fmt(x[1])}))); });
      if (cl === "ALLOGA"){ rec.appendChild(el("div", null, el("span", {text:"Lot"}), el("b", {text:lot}))); rec.appendChild(el("div", null, el("span", {text:"Péremption"}), el("b", {text:peremption(lot)}))); }
      rec.appendChild(el("div", {class:"tot"}, el("span", {text:"Total"}), el("b", {text:fmt(t.q) + " pièce(s)"})));
      box.appendChild(rec);
      box.appendChild(el("button", {class:"sx-go", style:"width:100%", text:edit ? "✔ Oui, enregistrer" : "✔ Oui, valider le carton", onclick:function(){
        var keep = E.sel.slice();
        var ok = commit(function(){ enregistrerCarton(lot, c); ui.pend = null; ui.ctEdit = null; ui.ct = planCl.length ? null : {cl:cl, lot:lot, sel:keep, q:{}, kg:""}; });
        if (!ok) return;
        if (edit){ toast("Carton N°" + n + " modifié"); render(true); return; }
        ui.pend = {bravo:true};
        var b = sxModal();
        b.appendChild(el("div", {class:"sx-bravo", text:"✓"}));
        b.appendChild(el("div", {class:"sx-nm", style:"text-align:center", text:"Carton N°" + n + " enregistré"}));
        b.appendChild(el("div", {class:"mut", style:"text-align:center;margin-bottom:14px", text:fmt(t.q) + " pièce(s). La liste de colisage et la liste total sont à jour."}));
        b.appendChild(el("button", {class:"sx-go", style:"width:100%", text:"Carton suivant (N°" + (n + 1) + ")", onclick:function(){ sxClose(); render(true); }}));
        b.appendChild(el("button", {class:"sx-annul", text:"Terminer", onclick:function(){ sxClose(); ui.ct = null; render(); }}));
      }}));
      box.appendChild(el("button", {class:"sx-annul", text:"Non, revenir", onclick:sxClose}));
    });
    bar.appendChild(barTxt); bar.appendChild(go); v.appendChild(bar); maj();
  } else v.appendChild(el("p", {class:"mut", text:"Touchez un modèle pour remplir le carton."}));
  /* cartons déjà faits */
  var faits = cartonsLot(lot, cl).filter(function(c){ return c.manuel; }).slice().reverse();
  var lc = el("div", {class:"card", style:"margin-top:14px"}, el("h2", {text:"Cartons " + cl + " (" + faits.length + ")"}));
  if (!faits.length) lc.appendChild(el("p", {class:"mut", text:"Aucun carton pour l'instant."}));
  faits.forEach(function(c){
    lc.appendChild(el("div", {class:"dl"},
      el("div", {class:"mut"}, el("b", {text:"N°" + c.n}), " · " + cartonResume(c), el("div", {style:"font-size:12px", text:fmt(c.q) + " pièce(s) · " + fmt(c.poids, c.poids % 1 ? 1 : 0) + " kg · " + dmy(c.d)})),
      el("button", {class:"btn small sec", text:"Modifier", onclick:function(){ ui.ctEdit = c.id; ui.ct = null; render(); }}),
      confirmBtn("Supprimer", "bad", function(){ commit(function(){ supprimerCarton(lot, c.id); if (ui.ctEdit === c.id){ ui.ctEdit = null; ui.ct = null; } }, "Carton N°" + c.n + " supprimé"); })));
  });
  v.appendChild(lc);
  cartonsCards(lot, all.filter(function(l){ return l.client === cl; })).forEach(function(c){ v.appendChild(c); });
  v.appendChild(ecartCard(lot, rows));
}

/* ---------- Documents d'export en un seul clic : fiches cartons + liste de colisage + liste total ----------
   Cartons utilisés : ceux réellement emballés ; à défaut, les cartons prévus (ALLOGA). */
function cartonsDocs(lot, client){ var c = cartonsLot(lot, client).filter(function(x){ return ui.etqOuv || !x.ouvert; }); return c.length ? c : planCartons(lot, client); }
function totalDonnees(lot, client, colis){
  var libs = [], by = {};
  colis.forEach(function(c){ c.items.forEach(function(x){ var b = by[x.lib]; if (!b){ b = by[x.lib] = {lib:x.lib, q:{}}; libs.push(b); } b.q[x.size] = (b.q[x.size] || 0) + x.q; }); });
  var total = 0;
  var grp = libs.map(function(b){
    var nom = nomDoc(b.lib).toUpperCase(), sizes = (client === "ALLOGA" && ALLOGA_ONLY[b.lib]) ? ALLOGA_ONLY[b.lib] : SZ.filter(function(s){ return s in b.q; });
    return {nom:nom, rows:sizes.map(function(s){ var q = b.q[s] || 0; total += q; return [nom + " " + s, q]; })};
  });
  return {grp:grp, total:total};
}
function totalHtmlColis(lot, client, colis){
  var d = totalDonnees(lot, client, colis);
  return '<div class="tot-info">Commande ' + hx(lot) + ' ' + hx((PK_DESTINATAIRES[client] || {}).nom || client) + '</div>' +
    '<table class="tot-tab"><thead><tr><th>MODELE</th><th>QUANTITE</th></tr></thead><tbody>' + d.grp.map(function(g){ return '<tr class="tot-grp"><td>' + hx(g.nom) + '</td><td></td></tr>' + g.rows.map(function(r){ return '<tr><td>' + hx(r[0]) + '</td><td>' + r[1] + '</td></tr>'; }).join(""); }).join("") +
    '</tbody><tfoot><tr><td>TOTAL</td><td>' + d.total + '</td></tr></tfoot></table>';
}
function colisageGrid(lot, client, colis){
  var tailles = SZ.filter(function(t){ return colis.some(function(c){ return c.items.some(function(x){ return x.size === t; }); }); });
  var nc = 4 + tailles.length, last = nc - 1, e = PK_EXPEDITEUR, d = PK_DESTINATAIRES[client] || {nom:client, lignes:[], tel:""}, de = dernierExp(lot, client);
  var g = {cols:[10, 13, 34].concat(tailles.map(function(){ return 8; })).concat([9]), rows:[], merges:[], landscape:ori("col") === "landscape", onePage:true}, r = 0, mid = Math.max(2, Math.floor(nc / 2));
  var gauche = ["Expéditeur : " + e.nom].concat(e.lignes).concat([e.pays]).concat(de ? ["Date d'export : le " + dmyL(de)] : []);
  var droite = ["Destinataire :", d.nom].concat(d.lignes).concat(d.tel ? ["TÉLÉPHONE : " + d.tel] : []);
  for (var i = 0; i < Math.max(gauche.length, droite.length); i++){
    gset(g, r, 0, gauche[i] || "", {sz:10, al:"l", b:i === 0 ? 1 : 0}); gmerge(g, r, 0, r, mid - 1);
    gset(g, r, mid, droite[i] || "", {sz:10, al:"l", b:i > 0 && i < droite.length && String(droite[i]).indexOf("TÉLÉPHONE") < 0 ? 1 : 0}); gmerge(g, r, mid, r, last); r++;
  }
  gset(g, r, 0, "Commande " + lot + " · " + client, {sz:9, al:"l"}); gmerge(g, r, 0, r, last); r += 2;
  var H = {b:1, sz:10, al:"c", bd:"t", bg:"EEEEEE"}, C = {sz:10, al:"c", bd:"t"};
  ["N° colis", "Commande", "Référence"].concat(tailles).concat(["Total"]).forEach(function(h, k){ gset(g, r, k, h, H); }); g.sticky = r + 1; r++;
  var totT = {}, total = 0; tailles.forEach(function(t){ totT[t] = 0; });
  colis.forEach(function(c){
    var libs = [], par = {};
    c.items.forEach(function(x){ if (!par[x.lib]){ par[x.lib] = {}; libs.push(x.lib); } par[x.lib][x.size] = (par[x.lib][x.size] || 0) + x.q; totT[x.size] += x.q; total += x.q; });
    var top = r;
    libs.forEach(function(lib, i){
      var s = 0; gset(g, r, 0, i ? "" : String(c.n) + (c.ouvert ? " *" : ""), C); gset(g, r, 1, "PERCKO", C); gset(g, r, 2, nomDoc(lib), {sz:10, al:"l", bd:"t"});
      tailles.forEach(function(t, k){ var q = par[lib][t] || 0; s += q; gset(g, r, 3 + k, q || "", C); });
      gset(g, r, last, s, {b:1, sz:10, al:"c", bd:"t"}); r++;
    });
    if (libs.length > 1) gmerge(g, top, 0, r - 1, 0);
  });
  var T = {b:1, sz:10, al:"c", bd:"t", bg:"EEEEEE"};
  gset(g, r, 0, "Total t-shirt pour export", {b:1, sz:10, al:"l", bd:"t", bg:"EEEEEE"}); gset(g, r, 1, "", T); gset(g, r, 2, "", T); gmerge(g, r, 0, r, 2);
  tailles.forEach(function(t, k){ gset(g, r, 3 + k, totT[t], T); }); gset(g, r, last, total, T); r += 2;
  gset(g, r, 0, "Nombre de colis", {sz:10, al:"l", bd:"t"}); gset(g, r, 1, "", {bd:"t"}); gmerge(g, r, 0, r, 1); gset(g, r, 2, colis.length, {b:1, sz:10, al:"l", bd:"t"}); r++;
  var pb = poidsTotal(colis);
  gset(g, r, 0, "Poids brut", {sz:10, al:"l", bd:"t"}); gset(g, r, 1, "", {bd:"t"}); gmerge(g, r, 0, r, 1); gset(g, r, 2, pb ? pb + " kg" : "", {b:1, sz:10, al:"l", bd:"t"});
  return g;
}
function totalGrid(lot, client, colis){
  var d = totalDonnees(lot, client, colis), g = {cols:[46, 16], rows:[], merges:[], landscape:ori("tot") === "landscape", onePage:true}, r = 0;
  gset(g, r, 0, "Commande " + lot + " " + ((PK_DESTINATAIRES[client] || {}).nom || client), {b:1, sz:12, al:"l"}); gmerge(g, r, 0, r, 1); r += 2;
  gset(g, r, 0, "MODELE", {sz:11, al:"c", bd:"t"}); gset(g, r, 1, "QUANTITE", {sz:11, al:"c", bd:"t"}); r++;
  d.grp.forEach(function(gr){
    gset(g, r, 0, gr.nom, {b:1, sz:13, al:"l", bd:"t"}); gset(g, r, 1, "", {bd:"t"}); g.rows[r].h = 20; r++;
    gr.rows.forEach(function(x){ gset(g, r, 0, x[0], {sz:11, al:"l", bd:"t"}); gset(g, r, 1, x[1], {sz:11, al:"c", bd:"t"}); r++; });
  });
  gset(g, r, 0, "TOTAL", {b:1, sz:11, al:"l", bd:"t"}); gset(g, r, 1, d.total, {b:1, sz:11, al:"c", bd:"t"});
  return g;
}
function toutImprimer(lot, client){
  var colis = cartonsDocs(lot, client); if (!colis.length){ toast("Aucun carton pour l'instant."); return; }
  var pp = etqChoix();
  var css = "<style>@page fiches{size:A4 " + pp.ori + ";margin:8mm}@page colis{size:A4 " + ori("col") + ";margin:10mm}@page total{size:A4 " + ori("tot") + ";margin:10mm}" +
    "#pk-doc-zone .sec-fiches{page:fiches}#pk-doc-zone .sec-colis{page:colis;break-before:page;page-break-before:always}#pk-doc-zone .sec-total{page:total;break-before:page;page-break-before:always}</style>";
  imprimerDoc(css + '<div class="sec-fiches">' + docCartonsHtml(client, colis, pp, lot) + '</div><div class="sec-colis">' + docColisageHtml(lot, client, colis) + '</div><div class="sec-total">' + totalHtmlColis(lot, client, colis) + '</div>',
    "A4 portrait", "8mm", "Export_" + client + "_" + lot + "_" + today());
}
function toutExcel(lot, client){
  var colis = cartonsDocs(lot, client); if (!colis.length){ toast("Aucun carton pour l'instant."); return; }
  var f = fichesCartonsGrid(lot, client, colis, etqModeGrille());
  saveFile(nomFichier("Export_" + client + "_" + lot + "_" + today().replace(/-/g, "")) + ".xlsx", xlsxBuild([
    {name:"Fiches cartons", grid:f.grid, first:1, image:{data:logoOctets(), ext:"jpeg"}, anchors:f.anchors},
    {name:"Liste de colisage", grid:colisageGrid(lot, client, colis)},
    {name:"Liste total", grid:totalGrid(lot, client, colis)}]));
}
/* carte « tout en un clic » */
function toutDocsBloc(lot, client){
  return el("div", {class:"sx-tout"},
    el("div", {class:"mut", style:"font-weight:700;margin-bottom:6px", text:"Tous les documents " + client + " en un clic : fiches cartons + liste de colisage + liste total"}),
    el("div", {class:"actions", style:"margin:0"},
      el("button", {class:"btn", text:"🖨 Tout imprimer", onclick:function(){ toutImprimer(lot, client); }}),
      el("button", {class:"btn sec", text:"📗 Tout en Excel (3 feuilles)", onclick:function(){ toutExcel(lot, client); }})),
    oriBloc());
}
/* Emballage : valider d'un coup tous les cartons prévus restants */
function cartonsPrevusRestants(lot, cl){ var faits = {}; cartonsManuels(lot, cl).forEach(function(c){ faits[c.n] = 1; }); return planCartons(lot, cl).filter(function(c){ return !faits[c.n]; }); }
function toutValiderCard(lot, cl){
  var rest = cartonsPrevusRestants(lot, cl); if (!rest.length) return null;
  var q = 0, mods = [], parM = {};
  rest.forEach(function(c){ q += c.q; var lib = c.items[0].lib; if (!parM[lib]){ parM[lib] = {n:0, q:0}; mods.push(lib); } parM[lib].n++; parM[lib].q += c.q; });
  var card = el("div", {class:"sx-tout"},
    el("div", {style:"font-weight:700;font-size:16px", text:"Tout valider d'un coup"}),
    el("div", {class:"mut", style:"margin:4px 0 8px", text:rest.length + " carton(s) prévu(s) restant(s) · " + fmt(q) + " pièces (N° " + plages(rest.map(function(c){ return c.n; })) + "). Les fiches, la liste de colisage et la liste total sont produites aussitôt."}),
    el("button", {class:"sx-go", style:"width:100%", text:"✔ Tout valider (" + rest.length + " cartons)", onclick:function(){ ouvrirToutValider(lot, cl, null); }}));
  if (mods.length > 1){
    var par = el("div", {class:"sx-opts", style:"margin:8px 0 0"});
    mods.forEach(function(lib){ par.appendChild(el("button", {class:"sx-chip", text:"✔ " + nomDoc(lib) + " (" + parM[lib].n + " carton" + (parM[lib].n > 1 ? "s" : "") + ")", onclick:function(){ ouvrirToutValider(lot, cl, lib); }})); });
    card.appendChild(el("div", {class:"mut", style:"margin-top:10px;font-weight:600", text:"Ou un seul modèle d'un coup :"}));
    card.appendChild(par);
  }
  return card;
}
/* valide d'un coup les cartons prévus restants (tous, ou ceux d'un modèle) */
function ouvrirToutValider(lot, cl, lib){
  if (lib && !cartonsManuels(lot, cl).length){ var mo = modelesDuClient(lot, cl); if (mo.length > 1 && mo[0] !== lib && !commencerAvant(lot, cl, lib)) return; }
  var rest = cartonsPrevusRestants(lot, cl).filter(function(c){ return !lib || c.items[0].lib === lib; }); if (!rest.length) return;
  var q = 0, parT = {}, ordre = [];
  rest.forEach(function(c){ q += c.q; var k = nomDoc(c.items[0].lib) + " " + c.items[0].size; if (!parT[k]){ parT[k] = 0; ordre.push(k); } parT[k]++; });
  ui.pend = {tout:true};
  var box = sxModal();
  box.appendChild(el("div", {class:"sx-cnum", style:"text-align:center", text:"📦 " + rest.length + " carton" + (rest.length > 1 ? "s" : "") + (lib ? " · " + nomDoc(lib) : "")}));
  var rec = el("div", {class:"sx-cdet"});
  ordre.forEach(function(k){ rec.appendChild(el("div", null, el("span", {text:k}), el("b", {text:parT[k] + " carton(s)"}))); });
  rec.appendChild(el("div", {class:"tot"}, el("span", {text:"Total · N° " + plages(rest.map(function(c){ return c.n; }))}), el("b", {text:fmt(q) + " pièces"})));
  box.appendChild(rec);
  box.appendChild(el("button", {class:"sx-go", style:"width:100%", text:"✔ Oui, tout valider", onclick:function(){
    var ok = commit(function(){
      var aValider = cartonsPrevusRestants(lot, cl).filter(function(c){ return !lib || c.items[0].lib === lib; }).map(function(c){ var it = c.items[0]; return {id:nid("C"), n:c.n, cl:cl, d:today(), it:[[it.lineId, it.q]], kg:null}; });
      verifierRetour(lot, aValider);
      aValider.forEach(function(c){ enregistrerCarton(lot, c); });
      ui.pend = null; ui.ct = null; ui.ctEdit = null;
    });
    if (!ok) return;
    ui.pend = {bravo:true};
    var b = sxModal();
    b.appendChild(el("div", {class:"sx-bravo", text:"✓"}));
    b.appendChild(el("div", {class:"sx-nm", style:"text-align:center", text:rest.length + " carton" + (rest.length > 1 ? "s" : "") + " enregistré" + (rest.length > 1 ? "s" : "")}));
    b.appendChild(el("div", {class:"mut", style:"text-align:center;margin-bottom:14px", text:"Fiches cartons, liste de colisage et liste total sont prêtes."}));
    b.appendChild(el("button", {class:"sx-go", style:"width:100%", text:"🖨 Tout imprimer", onclick:function(){ sxClose(); render(true); toutImprimer(lot, cl); }}));
    b.appendChild(el("button", {class:"sx-go", style:"width:100%;margin-top:8px;background:var(--pri)", text:"📗 Tout en Excel (3 feuilles)", onclick:function(){ sxClose(); render(true); toutExcel(lot, cl); }}));
    b.appendChild(el("button", {class:"sx-annul", text:"Fermer", onclick:function(){ sxClose(); render(true); }}));
  }}));
  box.appendChild(el("button", {class:"sx-annul", text:"Non, revenir", onclick:sxClose}));
}

/* ---------- Étape 3 : envoi de l'ordre de coupe au centre de coupe ---------- */
function envoiCoupeCard(lot, ready){
  var envs = envoisCoupe(lot), ordre = ordreLot(lot), compl = complementCoupe(lot), deja = envs.length ? ordreEnvoye(lot) : 0;
  var c = el("div", {class:"card"}, el("h2", {text:"Étape 3 — Commande envoyée au centre de coupe"}),
    pager(["env"].concat(STG_KEYS), "env", function(k){ ui.stage = k; ui.fv = {}; ui.pend = null; render(); }, "Étape 3 / " + (STG_KEYS.length + 3)),
    el("p", {class:"mut", style:"margin:4px 0 8px", text:"Envoi de l'ordre de coupe (fiche PROGES : quantités avec marges et consommation de tissu) au centre de coupe. Si des pièces sont ajoutées à la commande après l'envoi, le complément est signalé ici pour être envoyé à son tour."}));
  if (!ready){
    c.appendChild(el("div", {class:"msg err"}, "Commande non validée : validez-la dans l'onglet Commandes avant de l'envoyer au centre de coupe. ", el("button", {class:"btn small", text:"Vérifier et valider", onclick:function(){ ui.tab = "cmd"; render(); }})));
    return c;
  }
  var pc = ordreParCentre(lot);
  if (pc.length > 1 || (pc[0] && pc[0][0] !== "PROGES")) c.appendChild(el("div", {class:"msg", style:"margin-bottom:8px"}, el("b", {text:"Par centre de coupe : "}), pc.map(function(x){ return x[0] + " " + fmt(x[1]) + " pcs" + (x[0] === "TEK-TREND" ? " (coupe interne)" : ""); }).join(" · ")));
  c.appendChild(el("div", {class:"stat"},
    el("div", null, el("b", {text:fmt(ordre)}), el("span", {text:"pièces à couper (ordre de coupe)"})),
    el("div", null, el("b", {text:fmt(deja)}), el("span", {text:"déjà envoyées au centre de coupe"})),
    el("div", null, el("b", {text:envs.length ? fmt(compl) : fmt(ordre)}), el("span", {text:envs.length ? "complément à envoyer" : "à envoyer"}))));
  var iD = el("input", {type:"date", id:"eDate", value:ui.edate || today()}); iD.addEventListener("change", function(){ ui.edate = iD.value; });
  var iN = el("input", {id:"eNote", placeholder:"N° d'envoi, remarque…"});
  var a = el("div", {class:"actions", style:"margin:10px 0 0"});
  (pc.length ? pc : [["PROGES", 0]]).forEach(function(x){ a.appendChild(el("button", {class:"btn sec", text:"Fiche de coupe " + x[0] + " (PDF)", onclick:function(){ saveFile("Fiche_coupe_" + x[0] + "_" + lot + "_" + today().replace(/-/g, "") + ".pdf", pdfBuild([ficheGrid(lot, "*", "c", true, x[0])])); }})); });
  if (!envs.length || compl){
    c.appendChild(el("div", {class:"row"}, el("label", {text:"Date d'envoi"}, iD), el("label", {text:"Référence"}, iN)));
    a.appendChild(el("button", {class:"btn", text:envs.length ? "Valider l'envoi du complément (+" + fmt(compl) + ")" : "Valider l'envoi au centre de coupe", onclick:function(){
      var n = envs.length ? compl : ordre;
      if (commit(function(){ marquerEnvoiCoupe(lot, iD.value || today(), cleanTxt(iN.value)); ui.stage = "cp"; ui.fv = {}; ui.pend = null; }, (envs.length ? "Complément envoyé : " : "Commande envoyée au centre de coupe : ") + fmt(n) + " pièces")) render();
    }}));
  } else c.appendChild(el("div", {class:"msg", text:"Ordre de coupe envoyé en totalité au centre de coupe."}));
  c.appendChild(a);
  if (envs.length){
    var h = el("div", {style:"margin-top:12px"}, el("div", {class:"mut", style:"font-weight:600;margin-bottom:4px", text:"Envois au centre de coupe"}));
    envs.forEach(function(e, i){
      var avant = i ? envs[i - 1].q : 0;
      h.appendChild(el("div", {class:"dl"},
        el("div", {class:"mut"}, el("b", {text:dmy(e.d)}), " · " + (i ? "complément +" + fmt(Math.max(0, e.q - avant)) + " (ordre total " + fmt(e.q) + ")" : "ordre de coupe " + fmt(e.q) + " pièces") + (e.n ? " · " + e.n : "")),
        e.implicite ? null : confirmBtn("Annuler", "bad", function(){ commit(function(){ S.lots[lot].envois.splice(i, 1); }, "Envoi annulé"); })));
    });
    c.appendChild(h);
  }
  return el("div", null, [c].concat(fichesPrevuesCards(lot)));
}

/* ---------- Réglages ajoutés ---------- */
/* nomenclature des matières (en plus des tissus) : colles, accessoires, packaging, par libellé et taille ; chaque changement est journalisé */
function bomJournal(txt){ (S.bomJ = S.bomJ || []).push({d:today(), u:utilisateur(), t:txt}); if (S.bomJ.length > 300) S.bomJ = S.bomJ.slice(-300); }
function regBom(v){
  var c = el("div", {class:"card"}, el("h2", {text:"Nomenclature des matières (colles, accessoires, packaging)"}),
    el("p", {class:"mut", text:"Consommation par pièce, en plus des tissus de la nomenclature ci-dessus. Taille « toutes » = même consommation pour toutes les tailles. « = tissu GADH » reprend la consommation du tissu d'assemblage de chaque taille. Les articles se créent dans Stock › Articles."}));
  var libs = Object.keys(S.bom || {}).sort();
  if (!libs.length) c.appendChild(el("p", {class:"mut", text:"Aucune ligne."}));
  libs.forEach(function(lib){
    var t = el("table", {class:"stk"}), tb = el("tbody");
    t.appendChild(el("thead", null, el("tr", null, el("th", {class:"l", text:lib}), el("th", {text:"Taille"}), el("th", {text:"Conso / pc"}), el("th", {class:"l", text:"Étape"}), el("th"))));
    (S.bom[lib] || []).forEach(function(b, i){
      tb.appendChild(el("tr", null, el("td", {class:"l"}, el("b", {text:artNom(b[0])}), el("div", {class:"enl-d", text:b[0]})), el("td", {text:b[1] === "*" ? "toutes" : b[1]}),
        el("td", {text:b[4] === "ca" ? "= tissu GADH" : fmt(b[2], artDec(b[0], b[2])) + " " + artUnite(b[0])}), el("td", {class:"l", text:etapeNom(b[3])}),
        el("td", null, confirmBtn("×", "bad", function(){ commit(function(){ var l = S.bom[lib][i]; S.bom[lib].splice(i, 1); if (!S.bom[lib].length) delete S.bom[lib]; bomJournal("Retiré " + lib + " · " + l[0] + " (" + (l[1] === "*" ? "toutes" : l[1]) + ")"); }, "Ligne retirée"); }))));
    });
    t.appendChild(tb); c.appendChild(el("div", {class:"tw", style:"margin:8px 0"}, t));
  });
  var sL = sel(libList().map(function(l){ return [l.lib, l.lib]; }), libs[0] || "");
  var sT = sel([["*", "toutes"]].concat(SZ.map(function(z){ return [z, z]; })), "*");
  var sA = sel(Object.keys(S.mat).sort(function(a, b){ return artNom(a) < artNom(b) ? -1 : 1; }).map(function(r){ return [r, artNom(r) + " (" + artUnite(r) + ")"]; }), "");
  var iQ = el("input", {type:"number", inputmode:"decimal", step:"0.001", placeholder:"ex. 0,05"}), cbCa = el("input", {type:"checkbox"});
  var sE = sel(ETAPES_MAT, "CONF");
  c.appendChild(el("h3", {style:"margin:10px 0 4px;font-size:15px", text:"Ajouter une ligne"}));
  c.appendChild(el("div", {class:"row"}, el("label", {text:"Libellé"}, sL), el("label", {text:"Taille"}, sT)));
  c.appendChild(el("div", {class:"row", style:"margin-top:6px"}, el("label", {text:"Article"}, sA), el("label", {text:"Étape (sortie du magasin)"}, sE)));
  c.appendChild(el("div", {class:"row", style:"margin-top:6px"}, el("label", {text:"Consommation par pièce"}, iQ)));
  c.appendChild(el("label", {class:"mut", style:"display:flex;align-items:center;gap:8px;margin:6px 0"}, cbCa, "même consommation que le tissu d'assemblage GADH"));
  c.appendChild(el("div", {class:"actions"}, el("button", {class:"btn small", text:"+ Ajouter à la nomenclature", onclick:function(){
    commit(function(){
      var lib = sL.value, ref = sA.value, q = numStk(iQ.value), ca = cbCa.checked;
      if (!lib || !ref) throw new Error("Choisissez le libellé et l'article.");
      if (!ca && !(q > 0)) throw new Error("Consommation par pièce manquante.");
      var l = S.bom[lib] = S.bom[lib] || [];
      if (l.some(function(b){ return b[0] === ref && b[1] === sT.value; })) throw new Error("Cet article est déjà dans la nomenclature de " + lib + " pour cette taille (retirez la ligne pour la changer).");
      var ln = [ref, sT.value, ca ? 0 : q, sE.value]; if (ca) ln.push("ca"); l.push(ln);
      bomJournal("Ajouté " + lib + " · " + ref + " (" + (sT.value === "*" ? "toutes" : sT.value) + ") " + (ca ? "= tissu GADH" : q) + " · " + etapeNom(sE.value));
    }, "Nomenclature mise à jour");
  }})));
  var j = (S.bomJ || []).slice(-8).reverse();
  if (j.length) c.appendChild(el("div", {style:"margin-top:10px"}, el("div", {class:"mut", style:"font-weight:600", text:"Dernières modifications"}), j.map(function(e){ return el("div", {class:"enl-d", text:dmy(e.d) + (e.u ? " · " + e.u : "") + " · " + e.t}); })));
  v.appendChild(c);
}
function regCentres(v){
  var mods = sortedUnique(libList().map(function(l){ return l.model; }));
  var t = el("table"), tb = el("tbody");
  t.appendChild(el("thead", null, el("tr", null, el("th", {class:"l", text:"Modèle"}), el("th", {text:"Centre de coupe"}))));
  mods.forEach(function(m){
    var s = sel(CENTRES_COUPE.map(function(c){ return [c, c + (c === "TEK-TREND" ? " (coupe interne)" : "")]; }), centreCoupe(m));
    s.addEventListener("change", function(){ commit(function(){ S.centres = S.centres || {}; S.centres[m] = s.value; bomJournal("Centre de coupe de " + m + " : " + s.value); }, m + " : coupé chez " + s.value); });
    if (lectureSeule()) s.disabled = true;
    tb.appendChild(el("tr", null, el("td", {class:"l", text:m}), el("td", null, s)));
  });
  t.appendChild(tb);
  v.appendChild(el("div", {class:"card"}, el("h2", {text:"Centres de coupe"}),
    el("p", {class:"mut", text:"Qui coupe chaque modèle : la fiche de coupe de chaque centre ne contient que ses modèles. Par défaut : PROGES ; brassières chez MMGT ; exosquelettes coupés chez TEK-TREND."}),
    el("div", {class:"tw"}, t)));
}
function regExtras(v){
  regCentres(v);
  regBom(v);
  var a = S.alertes || {proche:3, bloque:7};
  var iP = el("input", {type:"number", inputmode:"numeric", min:"0", value:a.proche}), iB = el("input", {type:"number", inputmode:"numeric", min:"1", value:a.bloque});
  v.appendChild(el("div", {class:"card"}, el("h2", {text:"Alertes des commandes"}),
    el("p", {class:"mut", text:"Affichées dans le Tableau (« À surveiller ») et dans les notifications du groupe. La date de livraison prévue se saisit dans l'onglet Commandes."}),
    el("div", {class:"row"}, el("label", {text:"Livraison proche : alerter … jours avant"}, iP), el("label", {text:"Commande bloquée : aucun mouvement depuis … jours"}, iB)),
    el("p", null, el("button", {class:"btn small", text:"Enregistrer les alertes", onclick:function(){
      var p = num(iP.value), b = num(iB.value); if (b < 1){ toast("Le délai « bloquée » doit être d'au moins 1 jour."); return; }
      S.alertes = {proche:Math.max(0, p), bloque:b}; persist(); toast("Alertes enregistrées");
    }}))));
  var ta = el("textarea", {rows:"7", style:"width:100%"}); ta.value = S.motifs.join("\n");
  v.appendChild(el("div", {class:"card"}, el("h2", {text:"Motifs de non-conformité (NC)"}),
    el("p", {class:"mut", text:"Un motif par ligne. Le motif est demandé à chaque saisie de pièces NC (onglet Flux) ; le Suivi › NC affiche les NC par motif."}), ta,
    el("p", null, el("button", {class:"btn small", text:"Enregistrer les motifs", onclick:function(){
      var l = sortedUniqueKeep(ta.value.split("\n").map(cleanTxt).filter(Boolean));
      if (!l.length){ toast("Saisissez au moins un motif."); return; }
      S.motifs = l; persist(); toast("Motifs enregistrés");
    }}))));
  var clients = sortedUnique(S.lines.map(function(l){ return l.client; }).concat(["ALLOGA", "NEOLYS"]).concat(Object.keys(S.colis || {}))).filter(function(c){ return !estSpecial(c); });
  var t = el("table"), tb = el("tbody"), ins = {};
  t.appendChild(el("thead", null, el("tr", null, el("th", {class:"l", text:"Destination"}), el("th", {text:"Pièces par carton"}), el("th", {text:"Poids carton plein (kg)"}), el("th", {text:"Une seule taille"}), el("th", {text:"Limité à la commande"}))));
  clients.forEach(function(c){
    var r = (S.colis || {})[c] || {};
    ins[c] = {n:el("input", {type:"number", inputmode:"numeric", min:"0", class:"ed", value:r.n || "", placeholder:"—", style:"width:80px"}), kg:el("input", {type:"number", inputmode:"decimal", step:"0.1", min:"0", class:"ed", value:r.kg || "", placeholder:"—", style:"width:80px"})};
    var R0 = regleColis(c) || {t1:c === "ALLOGA", cde:c === "ALLOGA"};
    ins[c].t1 = el("input", {type:"checkbox", style:"width:22px;height:22px;min-height:0"}); ins[c].t1.checked = !!R0.t1;
    ins[c].cde = el("input", {type:"checkbox", style:"width:22px;height:22px;min-height:0"}); ins[c].cde.checked = !!R0.cde;
    tb.appendChild(el("tr", null, el("td", {class:"l", text:c}), el("td", null, ins[c].n), el("td", null, ins[c].kg), el("td", {style:"text-align:center"}, ins[c].t1), el("td", {style:"text-align:center"}, ins[c].cde)));
  });
  t.appendChild(tb);
  v.appendChild(el("div", {class:"card"}, el("h2", {text:"Colisage par client"}),
    el("p", {class:"mut", text:"Pièces maximum par carton et poids du carton plein. « Une seule taille » : un carton ne contient qu'une taille. « Limité à la commande » : on n'emballe pas plus que la quantité commandée ; le surplus se met sur l'export d'un autre client (ex. surplus ALLOGA sur l'export NEOLYS). Laissez vide si la règle n'est pas encore définie."}),
    el("div", {class:"tw"}, t),
    el("p", null, el("button", {class:"btn small", text:"Enregistrer le colisage", onclick:function(){
      var o = {};
      clients.forEach(function(c){ var n = num(ins[c].n.value), kg = parseFloat(String(ins[c].kg.value).replace(",", ".")) || 0; if (n > 0) o[c] = {n:n, kg:kg, t1:ins[c].t1.checked ? 1 : 0, cde:ins[c].cde.checked ? 1 : 0}; });
      S.colis = o; persist(); toast("Colisage enregistré");
    }}))));
  var tr2 = el("table"), tb3 = el("tbody"), insR = {};
  tr2.appendChild(el("thead", null, el("tr", null, el("th", {class:"l", text:"Article"}), el("th", {text:"Taille"}), el("th", {text:"Code ACL"}), el("th", {text:"EAN"}))));
  Object.keys(ALLOGA_ONLY).forEach(function(lib){ ALLOGA_ONLY[lib].forEach(function(sz){
    var k = lib + "|" + sz, r0 = (S.refs || {})[k] || {};
    insR[k] = {acl:el("input", {value:r0.acl || "", class:"ed", inputmode:"numeric", style:"width:110px"}), ean:el("input", {value:r0.ean || "", class:"ed", inputmode:"numeric", style:"width:150px"})};
    tb3.appendChild(el("tr", null, el("td", {class:"l", text:nomDoc(lib)}), el("td", {text:sz}), el("td", null, insR[k].acl), el("td", null, insR[k].ean)));
  }); });
  tr2.appendChild(tb3);
  v.appendChild(el("div", {class:"card"}, el("h2", {text:"Codes articles ALLOGA (ACL, EAN)"}),
    el("p", {class:"mut", text:"Le code article laboratoire (ACL) s'imprime sur les fiches cartons ALLOGA, avec le lot et la date de péremption (3 ans après le mois du lot, au 1er du mois suivant)."}),
    el("div", {class:"tw"}, tr2),
    el("p", null, el("button", {class:"btn small", text:"Enregistrer les codes", onclick:function(){
      Object.keys(insR).forEach(function(k){ var o = S.refs[k] || (S.refs[k] = {}); o.acl = cleanTxt(insR[k].acl.value); o.ean = cleanTxt(insR[k].ean.value); });
      persist(); toast("Codes articles enregistrés");
    }}))));
  var iU = el("input", {value:S.colleU || "g", style:"max-width:140px"});
  v.appendChild(el("div", {class:"card"}, el("h2", {text:"Colle adhésive (assemblage GADH)"}),
    el("p", {class:"mut", text:"Unité de la consommation de colle saisie par pièce dans la nomenclature (colonne Colle) : g, ml, m…"}),
    el("div", {class:"row"}, el("label", {text:"Unité"}, iU)),
    el("p", null, el("button", {class:"btn small", text:"Enregistrer l'unité", onclick:function(){ S.colleU = cleanTxt(iU.value) || "g"; persist(); toast("Unité enregistrée"); }}))));
}
function sortedUniqueKeep(a){ var seen = {}, o = []; a.forEach(function(x){ if (!seen[x]){ seen[x] = 1; o.push(x); } }); return o; }

/* =====================================================================
   FLUX — MODE SIMPLE (par défaut) : pensé pour le terrain.
   1) On choisit l'étape (grandes tuiles avec le nombre de pièces à faire).
   2) Une carte par article, une ligne par taille : la quantité à faire est déjà
      remplie ; on corrige avec − / + ; « Défaut » pour les pièces non conformes (motif en un toucher).
   3) Un seul gros bouton « Valider », une confirmation claire, puis l'étape suivante.
   L'étape intermédiaire « En assemblage » se remplit
   automatiquement (au retour GADH). Le mode détaillé reste disponible.
   ===================================================================== */
var SX = [["env","Envoi coupe"],["cp","Coupe"],["gadh","Envoi GADH"],["ret","Retour GADH, confection"],["ctl","Contrôle"],["emb","Emballage"],["exp","Expédition"]];
var SX_NOM = {}; SX.forEach(function(x){ SX_NOM[x[0]] = x[1]; });
var SX_PREV = {cp:null, gadh:"cp", ret:"gadh", ctl:"ret", emb:"ctl", exp:"emb"};
var SX_AUTO = {ret:"asm"};
/* Côté TEK-TREND, ces étapes ne se saisissent pas : le retour est saisi par la GADH, la confection reprend
   les quantités retournées, le contrôle est rempli à l'emballage (cartons). */
var SX_INFO = {gadh:"Automatique : les pièces coupées passent d'elles-mêmes à l'assemblage, à la date de leur coupe.", ret:"Saisi par la GADH : les pièces retournées après assemblage arrivent ici et partent directement en confection.", ctl:"Rempli automatiquement à l'emballage, avec les pièces mises en carton."};
function sxEstAuto(st, rows){ if ((st === "ret" || st === "gadh") && rows && rows.some(horsGadh)) return false; return VUE !== "gadh" && !!SX_INFO[st]; }
var SX_COL = {env:"#6b7a90", cp:"#c48a00", gadh:"#e07b39", ret:"#5a9a3f", conf:"#2a6f97", ctl:"#4d7fe0", emb:"#7d5ba6", exp:"#0f6b45"};
var SX_ICO = {
  env:'<path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4z"/>',
  cp:'<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.12 15.88M14.47 14.48 20 20M8.12 8.12 12 12"/>',
  gadh:'<path d="M1 4h14v12H1z"/><path d="M15 8h4l4 4v4h-8z"/><circle cx="5.5" cy="18.5" r="2.2"/><circle cx="18.5" cy="18.5" r="2.2"/>',
  ret:'<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  conf:'<path d="M20.4 3.5 16 2a4 4 0 0 1-8 0L3.6 3.5a2 2 0 0 0-1.3 2.2l.6 3.5a1 1 0 0 0 1 .8H6v10a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V10h2.1a1 1 0 0 0 1-.8l.6-3.5a2 2 0 0 0-1.3-2.2z"/>',
  ctl:'<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/><path d="m7.5 11 2.5 2.5 4.5-4.5"/>',
  emb:'<path d="M21 16V8a2 2 0 0 0-1-1.7l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.7l7 4a2 2 0 0 0 2 0l7-4a2 2 0 0 0 1-1.7z"/><path d="M3.3 7 12 12l8.7-5M12 22V12"/>',
  exp:'<path d="M4 22V4"/><path d="M4 4h13l-2.5 4L17 12H4"/>'
};
var SX_AIDE = {
  env:"Envoyez la fiche de coupe au centre de coupe, puis validez l'envoi.",
  cp:"Comptez les pièces coupées reçues du centre de coupe.",
  gadh:"Comptez les pièces envoyées à la GADH.",
  ret:"Comptez les pièces revenues de la GADH, assemblées.",
  ctl:"Comptez les pièces contrôlées. Une pièce avec un défaut : touchez « Défaut ».",
  emb:"Comptez les pièces mises en carton.",
  exp:"Comptez les pièces chargées pour l'expédition."
};
/* mode de Flux mémorisé sur l'appareil ; par défaut « Déplacer des pièces » (TEK-TREND) ou « simple » (GADH) */
/* 24/11/2026 : par défaut, le tableau de la commande (même tableau que Suivi → Pilotage) ; nouvelle clé pour que tout le monde y arrive */
function fluxMode(){ var d = VUE === "gadh" ? "simple" : "tableau"; try { return localStorage.getItem("pk_fmode3") || d; } catch (e) { return d; } }
function setFluxMode(m){ try { localStorage.setItem("pk_fmode3", m); } catch (e) {} ui.fmode = m; ui.fv = {}; ui.pend = null; }
function sxIcon(st, col){ var s = el("span", {class:"ic", style:"background:" + (col || SX_COL[st])}); s.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + SX_ICO[st] + "</svg>"; return s; }
/* pièces disponibles à une étape, par ligne de commande */
function sxItems(stage, rows){
  var tot = stageTotals(), ncT = ncTotals(), prev = SX_PREV[stage], auto = SX_AUTO[stage];
  return rows.map(function(l){
    var t = tot[l.id] || {}, n = ncT[l.id] || {};
    var base = prev ? (t[prev] || 0) - (auto ? (n[auto] || 0) : 0) : cutQty(l.qty, l.model, l.lot), done = (t[stage] || 0) + (n[stage] || 0);
    return {l:l, base:base, done:done, fait:t[stage] || 0, disp:(!prev && l.cc) ? 0 : Math.max(0, base - done), key:l.id + stage};
  });
}
function sxAFaire(stage, lot, rows){
  if (stage === "emb"){ var tt = stageTotals(), a0 = 0, f0 = 0; rows.forEach(function(l){ var x = tt[l.id] || {}; a0 += Math.max(0, (x.ret || 0) - (x.emb || 0)); f0 += x.emb || 0; }); return {a:a0, f:f0}; }
  if (stage === "env"){ if (!lotReady(lot)) return {a:0, f:0}; var e = envoisCoupe(lot); return {a:e.length ? complementCoupe(lot) : ordreLot(lot), f:e.length ? ordreEnvoye(lot) : 0}; }
  var a = 0, f = 0; sxItems(stage, rows).forEach(function(it){ a += it.disp; f += it.fait; }); return {a:a, f:f};
}
/* étapes intermédiaires remplies automatiquement (assemblage au retour, prêt à l'expédition) */
function sxAutoMoves(stage, nm, date){
  var auto = SX_AUTO[stage]; if (!auto) return [];
  var t0 = stageTotals(), n0 = ncTotals(), add = {}, out = [];
  nm.forEach(function(m){ add[m.lineId] = (add[m.lineId] || 0) + (m.qty || 0) + (m.nc || 0); });
  Object.keys(add).forEach(function(id){ var used = ((t0[id] || {})[stage] || 0) + ((n0[id] || {})[stage] || 0) + add[id], have = (t0[id] || {})[auto] || 0; if (have < used) out.push({id:nid("M"), date:date, lineId:id, stage:auto, qty:used - have, nc:0, note:(auto === "asm" ? "Assemblage" : "Prêt à expédier") + " (auto)"}); });
  return out;
}
/* « Retour GADH » et « Confection » ne font plus qu'une étape (13/11/2026) : plus de passage « conf » automatique */
function confAuto(){ return []; }
function sxFermer(){ Array.prototype.forEach.call(document.querySelectorAll(".sx-modal"), function(m){ m.remove(); }); }
/* tant qu'une fenêtre est ouverte, les mises à jour venant d'autres appareils ne redessinent pas l'écran (ui.pend) */
function sxClose(){ ui.pend = null; sxFermer(); }
function sxModal(){ sxFermer(); ui.pend = ui.pend || {modal:true}; var box = el("div", {class:"sx-box"}), m = el("div", {class:"sx-modal"}, box); m.addEventListener("click", function(e){ if (e.target === m){ ui.pend = null; sxFermer(); } }); document.body.appendChild(m); return box; }
function sxOuvrir(st){ ui.stage = st; ui.sxOpen = true; ui.fv = {}; ui.pend = null; render(); }

/* =====================================================================
   DÉPLACER DES PIÈCES (13/11/2026) — un seul écran pour faire passer des pièces d'un statut à un autre,
   en avant ou en arrière : on choisit « De » (où sont les pièces), « Vers » (où elles vont), puis les
   quantités par article et taille. Les étapes entre les deux sont ajoutées (en avant) ou retirées (en
   arrière), à la date choisie, avec la note « Déplacé : … → … ». Rien n'est effacé : tout reste au journal.
   Les pièces d'un carton d'export (emballées ou exportées) ne se déplacent pas ici : on passe par Exports.
   ===================================================================== */
var DP_ST = [
  {k:"pas", nom:"Pas encore coupées", court:"À couper", passe:[]},
  {k:"cp", nom:"Coupées", court:"Coupées", passe:["cp"]},
  {k:"gadh", nom:"Chez la GADH", court:"GADH", passe:["cp", "gadh"]},
  {k:"ret", nom:"En confection", court:"Confection", passe:["cp", "gadh", "asm", "ret"]},
  {k:"ctl", nom:"Contrôlées", court:"Contrôlées", passe:["cp", "gadh", "asm", "ret", "ctl"]},
  {k:"emb", nom:"Emballées, prêtes à expédier", court:"Emballées", passe:["cp", "gadh", "asm", "ret", "ctl", "emb"]},
  {k:"exp", nom:"Expédiées", court:"Expédiées", passe:["cp", "gadh", "asm", "ret", "ctl", "emb", "exp"]}
];
function dpIdx(k){ for (var i = 0; i < DP_ST.length; i++) if (DP_ST[i].k === k) return i; return -1; }
/* pièces d'une ligne à un statut : {ici, bloque (cartons d'export), libre} */
function dpIci(l, k){
  var t = stageTotals()[l.id] || {}, n = ncTotals()[l.id] || {}, g = function(x){ return t[x] || 0; }, gn = function(x){ return (t[x] || 0) + (n[x] || 0); };
  var ici = k === "pas" ? Math.max(0, l.qty - g("cp")) : k === "cp" ? g("cp") - gn("gadh") : k === "gadh" ? g("gadh") - gn("ret") : k === "ret" ? g("ret") - gn("ctl") :
    k === "ctl" ? g("ctl") - gn("emb") : k === "emb" ? g("emb") - gn("exp") : g("exp");
  ici = Math.max(0, ici);
  var bloque = 0;
  if (k === "emb" || k === "exp"){
    var ids = {}; (S.exports || []).forEach(function(e){ ids[e.id] = 1; (e.cartons || []).forEach(function(c){ ids[c.id] = 1; }); });
    var xp = function(st){ var q = 0; S.moves.forEach(function(m){ if (m.lineId === l.id && m.stage === st && m.ct && ids[m.ct]) q += m.qty || 0; }); return q; };
    bloque = Math.min(ici, Math.max(0, k === "emb" ? xp("emb") - xp("exp") : xp("exp")));
  }
  return {ici:ici, bloque:bloque, libre:k === "pas" ? Infinity : Math.max(0, ici - bloque)};
}
/* mouvements pour déplacer q pièces d'une ligne de « de » vers « vers » */
function dpMouvements(l, q, de, vers, date){
  var a = DP_ST[dpIdx(de)], b = DP_ST[dpIdx(vers)], av = dpIdx(vers) > dpIdx(de), out = [];
  var etapes = av ? b.passe.filter(function(x){ return a.passe.indexOf(x) < 0; }) : a.passe.filter(function(x){ return b.passe.indexOf(x) < 0; });
  if (!av) etapes = etapes.slice().reverse();
  etapes.forEach(function(st){ out.push({id:nid("M"), date:date, lineId:l.id, stage:st, qty:av ? q : -q, nc:0, note:"Déplacé : " + a.nom + " → " + b.nom}); });
  return out;
}
function vDeplacer(v){
  sxFermer();
  var lot = ui.lot, lines = filtered(lot, "*");
  fluxOnglets(v);
  if (!lines.length){ v.appendChild(el("div", {class:"card"}, el("p", {class:"mut", text:"Aucune commande dans ce lot. Ajoutez-en une dans l'onglet Commandes."}))); return; }
  if (!ui.fcli) ui.fcli = "*";
  var clients = sortedUnique(lines.map(function(l){ return l.client; }));
  if (ui.fcli !== "*" && clients.indexOf(ui.fcli) < 0) ui.fcli = "*";
  var rows = lines.filter(function(l){ return ui.fcli === "*" || l.client === ui.fcli; });
  var D = ui.dp || (ui.dp = {de:"ret", vers:"ctl", art:"*", vals:{}, date:today()});
  if (clients.length > 1){
    var sc = el("div", {class:"seg"});
    [["*", "Tous les clients"]].concat(clients.map(function(c){ return [c, c]; })).forEach(function(x){ sc.appendChild(el("button", {class:x[0] === ui.fcli ? "on" : "", text:x[1], onclick:function(){ ui.fcli = x[0]; D.vals = {}; render(true); }})); });
    v.appendChild(sc);
  }
  var tot = {}; DP_ST.forEach(function(s){ tot[s.k] = 0; });
  rows.forEach(function(l){ DP_ST.forEach(function(s){ if (s.k !== "pas") tot[s.k] += dpIci(l, s.k).ici; }); tot.pas += dpIci(l, "pas").ici; });
  var c = el("div", {class:"card dp-card"},
    el("h2", {text:"⇄ Déplacer des pièces"}),
    el("p", {class:"mut", style:"margin:0 0 8px", text:"Choisissez où sont les pièces, puis où elles vont — en avant ou en arrière. Les étapes entre les deux sont ajoutées ou retirées automatiquement."}),
    el("div", {class:"dp-lab", text:"1. De (où sont les pièces) :"}));
  var chDe = el("div", {class:"dp-chips"});
  DP_ST.forEach(function(s){ chDe.appendChild(el("button", {class:"sx-chip" + (s.k === D.de ? " on" : ""), "data-de":s.k, onclick:function(){ D.de = s.k; if (D.vers === s.k) D.vers = DP_ST[Math.min(DP_ST.length - 1, dpIdx(s.k) + 1)].k; if (D.vers === s.k) D.vers = DP_ST[dpIdx(s.k) - 1].k; D.vals = {}; D.art = "*"; render(true); }},
    el("span", {text:(s.k === D.de ? "✓ " : "") + s.court}), el("b", {text:" " + fmt(tot[s.k])}))); });
  c.appendChild(chDe);
  c.appendChild(el("div", {class:"dp-lab", text:"2. Vers (où elles vont) :"}));
  var chV = el("div", {class:"dp-chips"});
  DP_ST.forEach(function(s){ if (s.k === D.de) return; chV.appendChild(el("button", {class:"sx-chip" + (s.k === D.vers ? " on" : ""), "data-vers":s.k, text:(s.k === D.vers ? "✓ " : "") + (dpIdx(s.k) < dpIdx(D.de) ? "↩ " : "") + s.court, onclick:function(){ D.vers = s.k; render(true); }})); });
  c.appendChild(chV);
  var av = dpIdx(D.vers) > dpIdx(D.de), a = DP_ST[dpIdx(D.de)], b = DP_ST[dpIdx(D.vers)];
  var etapes = (av ? b.passe.filter(function(x){ return a.passe.indexOf(x) < 0; }) : a.passe.filter(function(x){ return b.passe.indexOf(x) < 0; })).filter(function(x){ return x !== "asm"; }).map(function(x){ return stageName(x); });
  c.appendChild(el("div", {class:"msg", style:"margin:10px 0 0", text:(av ? "➜ En avant : « " + a.nom + " » → « " + b.nom + " ». Étape(s) ajoutée(s) : " : "↩ En arrière : « " + a.nom + " » → « " + b.nom + " ». Étape(s) retirée(s) : ") + etapes.join(", ") + "."}));
  v.appendChild(c);
  /* articles qui ont des pièces au statut « De » */
  var items = [];
  rows.forEach(function(l){ var p = dpIci(l, D.de); if (p.ici > 0 || (D.de === "pas" && l.qty > 0)) items.push({l:l, p:p}); });
  var arts = sortedUnique(items.map(function(it){ return it.l.lib; }));
  if (D.art !== "*" && arts.indexOf(D.art) < 0) D.art = "*";
  if (!items.length){ v.appendChild(el("div", {class:"card"}, el("div", {class:"xp-vide", text:"Aucune pièce au statut « " + a.nom + " »" + (ui.fcli !== "*" ? " pour " + ui.fcli : "") + "."}))); return; }
  var sel = el("select", {class:"dp-art", onchange:function(){ D.art = sel.value; render(true); }});
  sel.appendChild(el("option", {value:"*", text:"Tous les articles (" + arts.length + ")"}));
  arts.forEach(function(x){ var q = 0; items.forEach(function(it){ if (it.l.lib === x) q += it.p.ici; }); sel.appendChild(el("option", {value:x, text:nomDoc(x) + " · " + fmt(q)})); });
  sel.value = D.art;
  var vis = items.filter(function(it){ return D.art === "*" || it.l.lib === D.art; });
  var totEl = el("b"), dateIn = el("input", {type:"date", value:D.date || today(), max:today(), class:"dp-date", onchange:function(){ D.date = dateIn.value || today(); }});
  function maj(){ var n = 0; Object.keys(D.vals).forEach(function(k){ n += D.vals[k] || 0; }); totEl.textContent = fmt(n) + " pièce(s) à déplacer"; }
  var barre = el("div", {class:"card dp-barre"},
    el("div", {class:"dp-lab", text:"3. Quantités par article et taille :"}), sel,
    el("div", {class:"dp-ligne"}, el("label", null, "Date ", dateIn), totEl),
    el("div", {class:"actions"}, el("button", {class:"btn", "data-dp-go":"1", text:"⇄ Déplacer", onclick:function(){ dpValider(lot, rows, D); }}),
      el("button", {class:"btn sec", text:"Tout", onclick:function(){ vis.forEach(function(it){ var m = it.p.libre === Infinity ? it.p.ici : it.p.libre; if (m) D.vals[it.l.id] = m; }); render(true); }}),
      el("button", {class:"btn sec", text:"Vider", onclick:function(){ D.vals = {}; render(true); }})));
  v.appendChild(barre);
  var tb = el("tbody"), pl = "", inputs = [];
  vis.forEach(function(it){
    var l = it.l, k = l.lib + "|" + l.client;
    if (k !== pl){ pl = k; var grp = vis.filter(function(x){ return x.l.lib === l.lib && x.l.client === l.client; });
      tb.appendChild(el("tr", {class:"gh"}, el("td", {colspan:"3", text:nomDoc(l.lib) + (clients.length > 1 ? " · " + l.client : "")}),
        el("td", null, el("button", {class:"btn small sec", text:"Tout", onclick:function(){ grp.forEach(function(x){ var m = x.p.libre === Infinity ? x.p.ici : x.p.libre; if (m) D.vals[x.l.id] = m; }); render(true); }})))); }
    var max = it.p.libre;
    var iv = el("input", {type:"number", inputmode:"numeric", min:"0", class:"ed", "data-dp":l.id, value:D.vals[l.id] ? String(D.vals[l.id]) : "", placeholder:"0"});
    if (max !== Infinity) iv.setAttribute("max", String(max));
    if (!max){ iv.disabled = true; iv.placeholder = "—"; }
    iv.addEventListener("input", function(){ var q = Math.max(0, num(iv.value)); if (max !== Infinity && q > max){ q = max; iv.value = q || ""; } if (q) D.vals[l.id] = q; else delete D.vals[l.id]; iv.classList.toggle("chg", !!q); maj(); });
    iv.addEventListener("focus", function(){ try { iv.select(); } catch (e) {} });
    iv.addEventListener("keydown", function(e){ if (e.key === "Enter"){ e.preventDefault(); var x = inputs.indexOf(iv); if (inputs[x + 1]) inputs[x + 1].focus(); else iv.blur(); } });
    iv.classList.toggle("chg", !!D.vals[l.id]); inputs.push(iv);
    var tout = el("button", {class:"btn small sec", text:"Tout", onclick:function(){ var m = max === Infinity ? it.p.ici : max; if (!m) return; D.vals[l.id] = m; iv.value = m; iv.classList.add("chg"); maj(); }});
    if (!max) tout.disabled = true;
    tb.appendChild(el("tr", null, el("td", {class:"l", text:l.size}),
      el("td", {text:fmt(it.p.ici) + (it.p.bloque ? " (dont " + fmt(it.p.bloque) + " en carton d'export)" : "")}), el("td", {class:"fr"}, iv), el("td", null, tout)));
  });
  var t = el("table", {class:"flux corr"});
  t.appendChild(el("thead", null, el("tr", null, [["Taille", "l"], ["Ici", ""], ["À déplacer", ""], ["", ""]].map(function(h){ return el("th", {class:h[1], text:h[0]}); }))));
  t.appendChild(tb);
  v.appendChild(el("div", {class:"tw", style:"max-height:62vh"}, t));
  maj();
}
function dpValider(lot, rows, D){
  var mv = [], err = "", nb = 0, det = [], d8 = D.date || today();
  if (d8 > today()){ toast("La date ne peut pas être dans le futur."); return; }
  rows.forEach(function(l){ var q = D.vals[l.id] || 0; if (!q) return; var p = dpIci(l, D.de);
    if (q > p.libre){ err = err || nomDoc(l.lib) + " " + l.size + " : " + fmt(p.libre) + " pièce(s) seulement" + (p.bloque ? " (" + fmt(p.bloque) + " dans un carton d'export : passez par Exports)" : "") + "."; return; }
    nb += q; det.push([l, q]); mv = mv.concat(dpMouvements(l, q, D.de, D.vers, d8)); });
  if (err){ toast(err); return; }
  if (!mv.length){ toast("Indiquez les quantités à déplacer."); return; }
  try { checkMoves(mv); } catch (e) { toast(e.message); return; }
  var a = DP_ST[dpIdx(D.de)], b = DP_ST[dpIdx(D.vers)];
  var box = sxModal(); box.classList.add("corr-box");
  box.appendChild(el("div", {class:"sx-cnum", style:"text-align:center", text:"⇄ Déplacer " + fmt(nb) + " pièce(s) ?"}));
  box.appendChild(el("p", {style:"text-align:center;margin:4px 0 8px"}, "« " + a.nom + " » → « ", el("b", {text:b.nom}), " » · le " + dmyL(d8)));
  var rec = el("div", {class:"sx-cdet"});
  det.forEach(function(x){ rec.appendChild(el("div", null, el("span", {text:nomDoc(x[0].lib) + " " + x[0].size}), el("b", {text:fmt(x[1])}))); });
  box.appendChild(rec);
  box.appendChild(el("button", {class:"sx-go", style:"width:100%", "data-dp-oui":"1", text:"✔ Oui, déplacer", onclick:function(){
    sxClose();
    var ok = commit(function(){ checkMoves(mv); mv.forEach(function(m){ S.moves.push(m); }); D.vals = {}; }, fmt(nb) + " pièce(s) déplacée(s) : « " + a.nom + " » → « " + b.nom + " »");
    if (!ok) render(true);
  }}));
  box.appendChild(el("button", {class:"sx-annul", text:"Non, revenir", onclick:sxClose}));
}
/* onglets de Flux (vue TEK-TREND) : Déplacer des pièces · Saisie par étape · Détaillé */
function fluxOnglets(v){
  if (VUE === "gadh") return;
  var sc = el("div", {class:"seg dp-onglets"});
  [["tableau", "📋 Tableau de la commande"], ["deplacer", "⇄ Déplacer des pièces"], ["simple", "Saisie par étape"], ["detail", "Détaillé (dates, défauts)"]].forEach(function(x){
    sc.appendChild(el("button", {class:x[0] === ui.fmode ? "on" : "", "data-fmode":x[0], text:x[1], onclick:function(){ setFluxMode(x[0]); ui.sxOpen = false; render(); }})); });
  v.appendChild(sc);
}

function vFluxSimple(v){
  sxFermer();
  if (!ui.fv) ui.fv = {};
  var lot = ui.lot, lines = filtered(lot, "*"), G = VUE === "gadh";
  if (!lines.length){ v.appendChild(el("div", {class:"card"}, el("p", {class:"mut", text:"Aucune commande dans ce lot. Ajoutez-en une dans l'onglet Commandes."}))); return; }
  if (!ui.fcli) ui.fcli = "*";
  var clients = sortedUnique(lines.map(function(l){ return l.client; }));
  if (ui.fcli !== "*" && clients.indexOf(ui.fcli) < 0) ui.fcli = "*";
  var rows = lines.filter(function(l){ return ui.fcli === "*" || l.client === ui.fcli; });
  if (ui.stage === "asm") ui.stage = "ret";
  if (ui.stage === "pret") ui.stage = "exp";
  if (ui.stage === "conf") ui.stage = "ret";
  if (G){ ui.stage = "ret"; ui.sxOpen = true; }
  if (!G) fluxOnglets(v);
  if (clients.length > 1){
    var sc = el("div", {class:"seg"});
    [["*", "Toutes"]].concat(clients.map(function(c){ return [c, c]; })).forEach(function(x){ sc.appendChild(el("button", {class:x[0] === ui.fcli ? "on" : "", text:x[1], onclick:function(){ ui.fcli = x[0]; ui.fv = {}; ui.pend = null; render(); }})); });
    v.appendChild(sc);
  }
  if (ui.sxOpen && SX_NOM[ui.stage]) return sxPoste(v, lot, rows, ui.stage);
  sxAccueil(v, lot, rows);
}

function sxAccueil(v, lot, rows){
  var ready = lotReady(lot), A = sumStates(rows, stageTotals());
  v.appendChild(el("div", {class:"card"}, el("h2", {text:"Où sont les pièces ?"}), stateBar(A.sv, A.nc)));
  if (!ready) v.appendChild(el("div", {class:"msg err", style:"margin:0 0 12px"}, "Commande pas encore validée : vérifiez-la et validez-la d'abord. ", el("button", {class:"btn small", text:"Vérifier et valider", onclick:function(){ ui.tab = "cmd"; render(); }})));
  v.appendChild(el("h2", {class:"sx-titre", text:"Choisissez l'étape"}));
  var g = el("div", {class:"sx-grid"}), suiv = null;
  SX.forEach(function(x, i){
    var st = x[0], r = sxAFaire(st, lot, rows), etat = r.a > 0 ? "go" : r.f > 0 ? "ok" : "wait", avant = st === "cp" && ready && !envoisCoupe(lot).length, auto = sxEstAuto(st, rows);
    if (avant) etat = "wait";
    if (auto){
      g.appendChild(el("button", {class:"sx-tile auto", style:"--c:" + SX_COL[st], onclick:function(){ sxOuvrir(st); }},
        el("span", {class:"num", text:String(i + 1)}), sxIcon(st, r.f ? null : "#9aa6ba"), el("span", {class:"nm", text:x[1]}),
        el("span", null, el("span", {class:"big", style:"font-size:22px", text:fmt(r.f)}), el("span", {class:"sm", text:" pièces"})), el("span", {class:"aut", text:"⟳ Automatique"})));
      return;
    }
    if (etat === "go" && !suiv) suiv = st;
    var b = el("button", {class:"sx-tile " + etat, style:"--c:" + SX_COL[st], onclick:function(){ sxOuvrir(st); }},
      el("span", {class:"num", text:String(i + 1)}), sxIcon(st, etat === "wait" ? "#9aa6ba" : null), el("span", {class:"nm", text:x[1]}),
      etat === "go" ? el("span", null, el("span", {class:"big", text:fmt(r.a)}), el("span", {class:"sm", text:" à faire"})) :
      etat === "ok" ? el("span", {class:"big okv", text:"✓ Terminé"}) : el("span", {class:"sm", text:avant ? "Après l'envoi au centre de coupe" : "Pas encore de pièces"}));
    g.appendChild(b);
  });
  v.appendChild(g);
  if (suiv) Array.prototype.forEach.call(g.children, function(b, i){ if (SX[i][0] === suiv) b.classList.add("first"); });
  v.appendChild(el("p", {class:"mut", style:"margin:10px 2px 0;font-size:13px", text:"⟳ Automatique : le retour est saisi par la GADH, la confection reprend les quantités retournées, le contrôle est rempli avec les cartons."}));
  v.appendChild(el("p", {style:"text-align:center;margin:16px 0 4px"}, el("button", {class:"btn sec small", text:"Afficher le mode détaillé (tableau)", onclick:function(){ setFluxMode("detail"); render(); }})));
}

function sxPoste(v, lot, rows, st){
  var G = VUE === "gadh", ready = lotReady(lot);
  if (!G && (st === "ret" || st === "gadh") && rows.some(horsGadh)) rows = rows.filter(horsGadh);   /* confection de l'exosquelette : saisie chez TEK-TREND */
  var hd = el("div", {class:"sx-head"});
  if (!G) hd.appendChild(el("button", {class:"sx-back", "aria-label":"Retour aux étapes", text:"←", onclick:function(){ ui.sxOpen = false; ui.fv = {}; ui.pend = null; render(); }}));
  hd.appendChild(sxIcon(st)); hd.appendChild(el("div", null, el("div", {class:"sx-nm", text:G ? "Retour à TEK-TREND" : SX_NOM[st]}), el("div", {class:"mut", text:SX_AIDE[st]})));
  v.appendChild(hd);
  if (st === "env"){ v.appendChild(envoiCoupeCard(lot, ready)); return; }
  if (sxEstAuto(st, rows)){
    var fa = sxAFaire(st, lot, rows).f;
    v.appendChild(el("div", {class:"sx-vide"}, el("div", {class:"sx-ok", text:"⟳"}), el("div", {class:"sx-nm", text:fmt(fa) + " pièce(s)"}), el("div", {class:"mut", text:SX_INFO[st]})));
    if (st === "ret") v.appendChild(bonsCard(lot, "ret"));
    if (st === "ctl") v.appendChild(ecartCard(lot, rows));
    return;
  }
  if (!ready){ v.appendChild(el("div", {class:"msg err"}, G ? "Commande pas encore validée par TEK-TREND." : "Commande pas encore validée : validez-la d'abord dans l'onglet Commandes.")); return; }
  if (st === "emb" && !G){ sxEmballage(v, lot, rows); return; }
  var items = sxItems(st, rows), capped = st !== "cp", total = 0, fait = 0;
  items.forEach(function(it){ total += it.disp; fait += it.fait; });
  function nc(it){ return ui.fv[it.key + "n"] || 0; }
  function val(it){ if (it.key in ui.fv) return ui.fv[it.key]; return capped ? Math.max(0, it.disp - nc(it)) : it.disp; }
  function extras(){
    if (st === "gadh" || st === "ret") v.appendChild(bonsCard(lot, st));
    if (G) v.appendChild(bonsCard(lot, "gadh"));
    if (!G && (st === "emb" || st === "exp")) cartonsCards(lot, rows).forEach(function(c){ v.appendChild(c); });
  }
  if (!items.some(function(it){ return it.disp > 0; })){
    var nx = null; SX.forEach(function(x, i){ if (!nx && !sxEstAuto(x[0], rows) && i > SX.map(function(y){ return y[0]; }).indexOf(st) && sxAFaire(x[0], lot, rows).a > 0) nx = x[0]; });
    v.appendChild(el("div", {class:"sx-vide"}, el("div", {class:"sx-ok", text:fait ? "✓" : "…"}),
      el("div", {class:"sx-nm", text:fait ? "Rien à faire ici pour l'instant" : "Pas encore de pièces à cette étape"}),
      el("div", {class:"mut", text:fait ? fmt(fait) + " pièce(s) déjà passée(s) à cette étape." : "Les pièces arrivent ici après « " + (SX_NOM[SX_PREV[st]] || "") + " »."}),
      (!G && nx) ? el("button", {class:"sx-go", style:"margin-top:14px;width:100%", text:"Aller à : " + SX_NOM[nx] + " (" + fmt(sxAFaire(nx, lot, rows).a) + " à faire)", onclick:function(){ sxOuvrir(nx); }}) : null));
    sxModifCard(v, lot, rows, st);
    extras(); return;
  }
  /* date et référence */
  var dTxt = (ui.fdate && ui.fdate !== today()) ? dmy(ui.fdate) : "Aujourd'hui";
  var opt = el("div", {class:"sx-opts"},
    el("button", {class:"sx-chip", text:"📅 " + dTxt, onclick:function(){ ui.sxDate = !ui.sxDate; render(true); }}),
    el("button", {class:"sx-chip", text:ui.fnote ? "📝 " + ui.fnote : "＋ Référence (BL…)", onclick:function(){ ui.sxRef = !ui.sxRef; render(true); }}));
  v.appendChild(opt);
  if (ui.sxDate){ var di = el("input", {type:"date", value:ui.fdate || today(), style:"margin-bottom:10px"}); di.addEventListener("change", function(){ ui.fdate = di.value || today(); ui.sxDate = false; render(true); }); v.appendChild(di); }
  if (ui.sxRef){ var ri = el("input", {placeholder:"N° de BL, remarque…", value:ui.fnote || "", style:"margin-bottom:10px"}); ri.addEventListener("change", function(){ ui.fnote = cleanTxt(ri.value); ui.sxRef = false; render(true); }); v.appendChild(ri); }
  v.appendChild(el("div", {class:"sx-opts"},
    el("button", {class:"sx-chip", text:"Tout remplir", onclick:function(){ items.forEach(function(it){ delete ui.fv[it.key]; }); render(true); }}),
    el("button", {class:"sx-chip", text:"Tout à zéro", onclick:function(){ items.forEach(function(it){ ui.fv[it.key] = 0; ui.fv[it.key + "n"] = 0; }); render(true); }})));
  /* une carte par article */
  var fmm = {}; FM.forEach(function(m){ fmm[m[0]] = m; });
  var groups = [], gk = {};
  items.forEach(function(it){ var k = it.l.lib + "|" + it.l.client; if (!gk[k]){ gk[k] = {l:it.l, its:[]}; groups.push(gk[k]); } gk[k].its.push(it); });
  var bar = el("div", {class:"sx-bar"}), barTxt = el("div", {class:"sx-bartxt"}), go = el("button", {class:"sx-go"});
  function totaux(){ var q = 0, n = 0; items.forEach(function(it){ if (it.disp > 0 || !capped){ q += val(it); n += nc(it); } }); return {q:q, n:n}; }
  function majBar(){ sxTotG.forEach(function(g){ var q = 0; g.its.forEach(function(it){ if (it.disp > 0 || !capped) q += val(it); }); g.el.textContent = fmt(q); }); var t = totaux(); barTxt.innerHTML = ""; barTxt.appendChild(el("b", {text:fmt(t.q)})); barTxt.appendChild(document.createTextNode(" bonne(s)")); if (t.n){ barTxt.appendChild(el("br")); barTxt.appendChild(el("span", {class:"bad", text:fmt(t.n) + " défaut(s)"})); } go.textContent = "✔ Valider"; go.disabled = !(t.q || t.n); }
  /* GADH (24/11/2026) : saisie en tableau, comme la commande Excel — le modèle écrit une fois à gauche, une ligne par
     taille (à faire, quantité, défauts), un total par modèle. Même saisie, mêmes règles que les cartes. */
  var sxTotG = [];
  if (G){
    var tb = el("tbody"), ins = [];
    groups.forEach(function(gr){
      var m = fmm[gr.l.lib], af = 0, td = el("td", {class:"sxt-mod", rowspan:String(gr.its.length + 1), style:m ? "background:#" + m[5] + ";color:#" + m[6] : ""}, el("b", {text:nomDoc(gr.l.lib)}), el("small", {text:gr.l.client}));
      gr.its.forEach(function(it, k){
        af += it.disp;
        var tr = el("tr", {class:(it.disp === 0 && capped ? "fini" : "") + (k === 0 ? " deb" : "")});
        if (k === 0) tr.appendChild(td);
        tr.appendChild(el("td", {class:"sxt-z", text:it.l.size}));
        tr.appendChild(el("td", {class:"sxt-n", text:fmt(it.disp)}));
        if (it.disp === 0 && capped){ tr.appendChild(el("td", {class:"sxt-ok", colspan:"2", text:it.fait ? "✓ fait (" + fmt(it.fait) + ")" : "—"})); tb.appendChild(tr); return; }
        var inp = el("input", {type:"number", inputmode:"numeric", min:"0", enterkeyhint:"next", value:String(val(it))});
        function poser(q){ q = Math.max(0, q); if (capped && q + nc(it) > it.disp) q = Math.max(0, it.disp - nc(it)); ui.fv[it.key] = q; inp.value = String(q); majBar(); }
        inp.addEventListener("focus", function(){ try { inp.select(); } catch (e) {} });
        inp.addEventListener("input", function(){ ui.fv[it.key] = num(inp.value); majBar(); });
        inp.addEventListener("change", function(){ poser(num(inp.value)); });
        inp.addEventListener("keydown", function(e){ if (e.key === "Enter" || e.key === "ArrowDown" || e.key === "ArrowUp"){ e.preventDefault(); poser(num(inp.value)); var x = ins.indexOf(inp) + (e.key === "ArrowUp" ? -1 : 1); if (ins[x]) ins[x].focus(); else inp.blur(); } });
        ins.push(inp);
        tr.appendChild(el("td", {class:"sxt-in"}, inp));
        var n = nc(it);
        tr.appendChild(el("td", {class:"sxt-def"}, el("button", {class:"sx-def" + (n ? " on" : ""), onclick:function(){ sxDefaut(it, capped); }}, el("span", {text:"⚠"}), el("span", {text:n ? String(n) : "Défaut"}))));
        tb.appendChild(tr);
      });
      var tot = el("td", {class:"sxt-n"});
      sxTotG.push({el:tot, its:gr.its});
      tb.appendChild(el("tr", {class:"sxt-tot"}, el("td", {class:"sxt-z", text:"Total"}), el("td", {class:"sxt-n", text:fmt(af)}), tot, el("td")));
    });
    var tbl = el("table", {class:"sxt"});
    tbl.appendChild(el("colgroup", null, (PC ? [240, 70, 90, 130, 110] : [96, 42, 50, 76, 52]).map(function(w){ return el("col", {style:"width:" + w + "px"}); })));
    tbl.appendChild(el("thead", null, el("tr", null, el("th", {text:"Modèle"}), el("th", {text:"Taille"}), el("th", {text:"À faire"}), el("th", {text:st === "ret" ? "Retour" : "Quantité"}), el("th", {text:"Défauts"}))));
    tbl.appendChild(tb);
    v.appendChild(el("div", {class:"sxt-w"}, tbl));
  }
  groups.forEach(function(gr){
    if (G) return;
    var m = fmm[gr.l.lib], card = el("div", {class:"sx-art"});
    card.appendChild(el("div", {class:"hd", style:m ? "background:#" + m[5] + ";color:#" + m[6] : ""}, el("span", {text:nomDoc(gr.l.lib)}), el("span", {class:"cli", text:gr.l.client})));
    gr.its.forEach(function(it){
      var row = el("div", {class:"sx-row" + (it.disp === 0 && capped ? " fini" : "")});
      row.appendChild(el("div", {class:"sx-sz", text:it.l.size}));
      if (it.disp === 0 && capped){
        row.appendChild(el("div", {class:"mut", text:it.fait ? "✓ Fait (" + fmt(it.fait) + ")" : "Rien à faire"})); row.appendChild(el("span"));
        card.appendChild(row); return;
      }
      var inp = el("input", {type:"number", inputmode:"numeric", min:"0", value:String(val(it))});
      function poser(q){ q = Math.max(0, q); if (capped && q + nc(it) > it.disp) q = Math.max(0, it.disp - nc(it)); ui.fv[it.key] = q; inp.value = String(q); majBar(); }
      inp.addEventListener("focus", function(){ try { inp.select(); } catch (e) {} });
      inp.addEventListener("input", function(){ ui.fv[it.key] = num(inp.value); majBar(); });
      inp.addEventListener("change", function(){ poser(num(inp.value)); });
      var mid = el("div", {class:"sx-mid"}, el("div", {class:"sx-af", text:(st === "cp" ? "À couper : " : "À faire : ") + fmt(it.disp)}),
        el("div", {class:"sx-step"}, el("button", {text:"−", "aria-label":"Moins", onclick:function(){ poser(num(inp.value) - 1); }}), inp, el("button", {text:"+", "aria-label":"Plus", onclick:function(){ poser(num(inp.value) + 1); }})));
      row.appendChild(mid);
      var n = nc(it);
      row.appendChild(el("button", {class:"sx-def" + (n ? " on" : ""), onclick:function(){ sxDefaut(it, capped); }}, el("span", {text:"⚠"}), el("span", {text:n ? n + " défaut" + (n > 1 ? "s" : "") : "Défaut"})));
      card.appendChild(row);
    });
    v.appendChild(card);
  });
  go.addEventListener("click", function(){ sxConfirmer(lot, st, items, val, nc); });
  bar.appendChild(barTxt); bar.appendChild(go); v.appendChild(bar); majBar();
  if (st === "cp") v.appendChild(el("div", {class:"actions", style:"margin-top:10px"},
    confirmBtn("Clôturer la coupe (accepter l'écart)", "sec", function(){ commit(function(){ var tot = stageTotals(), ncT = ncTotals(); rows.forEach(function(l){ if (((tot[l.id] || {}).cp || 0) + ((ncT[l.id] || {}).cp || 0) > 0) l.cc = 1; }); }, "Coupe clôturée"); })));
  sxModifCard(v, lot, rows, st);
  extras();
}

/* ---------- Modifier une étape déjà validée (mode simple) ----------
   Corrige le cumul (pièces bonnes) d'une étape, taille par taille. La correction est enregistrée comme un mouvement
   daté « Modification de l'étape » (le détail reste dans l'historique). Les règles restent les mêmes : une étape ne peut pas
   descendre sous l'étape suivante. Retour GADH : la confection automatique suit la correction ; Expédition / Retour :
   « prêt à expédier » / « assemblage » sont complétés si on ajoute des pièces. Coupe : possibilité de rouvrir une coupe clôturée. */
function modifierEtape(st, vals, motif, date){
  var tot = stageTotals(), mv = [], d8 = date || today(), note = "Modification de l'étape" + (cleanTxt(motif) ? " : " + cleanTxt(motif) : "");
  Object.keys(vals).forEach(function(id){
    var nv = vals[id], cur = (tot[id] || {})[st] || 0; if (nv === null || nv === undefined || isNaN(nv)) return;
    if (nv < 0) throw new Error("Quantité négative impossible.");
    var d = nv - cur; if (!d) return;
    mv.push({id:nid("M"), date:d8, lineId:id, stage:st, qty:d, nc:0, note:note});
  });
  if (!mv.length) throw new Error("Aucune quantité modifiée.");
  var auto = sxAutoMoves(st, mv.filter(function(m){ return m.stage === st && m.qty > 0; }), d8).filter(function(m){ return m.stage !== "conf"; });
  var all = mv.concat(auto);
  checkMoves(all);
  all.forEach(function(m){ S.moves.push(m); });
  return mv.filter(function(m){ return m.stage === st; }).length;
}
var SX_MODIF = {cp:1, gadh:1, exp:1};
function sxModifCard(v, lot, rows, st){
  var G = VUE === "gadh";
  if (!(SX_MODIF[st] || (G && st === "ret"))) return;
  var tot = stageTotals(), ncT = ncTotals(), fait = 0, rouv = st === "cp" && rows.some(function(l){ return l.cc; });
  rows.forEach(function(l){ fait += (tot[l.id] || {})[st] || 0; });
  if (!fait && !rouv) return;
  var nom = G ? "Retour à TEK-TREND" : SX_NOM[st];
  if (ui.sxMod !== st){
    v.appendChild(el("div", {class:"card sx-modif"}, el("button", {class:"btn sec", style:"width:100%", text:"✏️ Modifier « " + nom + " » (" + fmt(fait) + " pièce(s) validée(s))", onclick:function(){ ui.sxMod = st; ui.sxModV = {}; ui.sxModM = ""; render(true); setTimeout(function(){ var c = document.querySelector(".sx-modif"); if (c) c.scrollIntoView({block:"start"}); }, 30); }})));
    return;
  }
  var c = el("div", {class:"card sx-modif"}, el("h2", {text:"✏️ Modifier « " + nom + " »"}),
    el("p", {class:"mut", style:"margin:0 0 8px", text:"Changez la quantité validée (pièces bonnes) taille par taille, puis enregistrez. Une étape ne peut pas descendre sous l'étape suivante : corrigez d'abord l'étape suivante si besoin." + (st === "ret" ? " La confection suit automatiquement." : "")}));
  var fmm = {}; FM.forEach(function(m){ fmm[m[0]] = m; });
  var gk = {}, groups = [];
  rows.forEach(function(l){ var t = tot[l.id] || {}; if (!t[st] && !(st === "cp" ? cutQty(l.qty, l.model, l.lot) : 0) && !(SX_PREV[st] && t[SX_PREV[st]])) return; var k = l.lib + "|" + l.client; if (!gk[k]){ gk[k] = {l:l, ls:[]}; groups.push(gk[k]); } gk[k].ls.push(l); });
  var ins = {};
  groups.forEach(function(gr){
    var m = fmm[gr.l.lib], card = el("div", {class:"sx-art"});
    card.appendChild(el("div", {class:"hd", style:m ? "background:#" + m[5] + ";color:#" + m[6] : ""}, el("span", {text:nomDoc(gr.l.lib)}), el("span", {class:"cli", text:gr.l.client})));
    gr.ls.forEach(function(l){
      var t = tot[l.id] || {}, cur = t[st] || 0, n = (ncT[l.id] || {})[st] || 0, nxt = null;
      for (var i = STG_KEYS.indexOf(st) + 1; i < STG_KEYS.length && !nxt; i++) if (STG_KEYS[i] !== "ctl" && (t[STG_KEYS[i]] || 0)) nxt = STG_KEYS[i];
      var inp = el("input", {type:"number", inputmode:"numeric", min:"0", value:String(ui.sxModV[l.id] !== undefined ? ui.sxModV[l.id] : cur)});
      inp.addEventListener("focus", function(){ try { inp.select(); } catch (e) {} });
      inp.addEventListener("input", function(){ ui.sxModV[l.id] = inp.value === "" ? cur : num(inp.value); });
      ins[l.id] = inp;
      var info = "Validé : " + fmt(cur) + (n ? " · " + fmt(n) + " défaut(s)" : "") + (nxt ? " · minimum " + fmt(t[nxt] || 0) + " (" + stageName(nxt) + ")" : "");
      card.appendChild(el("div", {class:"sx-row"}, el("div", {class:"sx-sz", text:l.size}), el("div", {class:"sx-mid"}, el("div", {class:"sx-af", text:info}),
        el("div", {class:"sx-step"}, el("button", {text:"−", onclick:function(){ inp.value = String(Math.max(0, num(inp.value) - 1)); ui.sxModV[l.id] = num(inp.value); }}), inp, el("button", {text:"+", onclick:function(){ inp.value = String(num(inp.value) + 1); ui.sxModV[l.id] = num(inp.value); }}))), el("span")));
    });
    c.appendChild(card);
  });
  var mo = el("input", {placeholder:"Motif de la modification (ex. erreur de saisie)", value:ui.sxModM || ""});
  mo.addEventListener("input", function(){ ui.sxModM = mo.value; });
  c.appendChild(el("div", {class:"row", style:"margin-top:8px"}, el("label", {text:"Motif"}, mo)));
  var rv = null;
  if (rouv){ rv = el("input", {type:"checkbox"}); c.appendChild(el("label", {class:"mut", style:"display:flex;align-items:center;gap:8px;margin:8px 0 0"}, rv, "Rouvrir la coupe (elle était clôturée avec écart)")); }
  c.appendChild(el("div", {class:"actions", style:"margin-top:10px"},
    el("button", {class:"btn sec", text:"Annuler", onclick:function(){ ui.sxMod = null; ui.sxModV = {}; render(true); }}),
    confirmBtn("✔ Enregistrer les modifications", "", function(){
      var vals = {}; Object.keys(ins).forEach(function(id){ vals[id] = num(ins[id].value); });
      var ouvrir = rv && rv.checked, motif = ui.sxModM || "";
      var ok = commit(function(){
        var n = 0, err = null;
        try { n = modifierEtape(st, vals, motif); } catch (e) { if (!(ouvrir && /Aucune quantité/.test(e.message))) throw e; }
        if (ouvrir) rows.forEach(function(l){ l.cc = 0; });
        ui.sxMod = null; ui.sxModV = {}; ui.sxModM = "";
      }, "« " + nom + " » modifiée");
    })));
  v.appendChild(c);
}

/* pièces avec défaut : nombre + motif, en grands boutons */
function sxDefaut(it, capped){
  var box = sxModal(), n = ui.fv[it.key + "n"] || 0, motif = ui.fv[it.key + "m"] || "";
  var max = capped ? it.disp : 1e9;
  var aff = el("div", {class:"sx-ncval", text:String(n)});
  function poser(x){ n = Math.max(0, Math.min(max, x)); aff.textContent = String(n); ok.disabled = !!(n && !motif); }
  box.appendChild(el("div", {class:"sx-nm", text:"Pièces avec défaut"}));
  box.appendChild(el("div", {class:"mut", text:nomDoc(it.l.lib) + " · taille " + it.l.size + " · " + it.l.client}));
  box.appendChild(el("div", {class:"sx-ncstep"}, el("button", {text:"−", onclick:function(){ poser(n - 1); }}), aff, el("button", {text:"+", onclick:function(){ poser(n + 1); }})));
  box.appendChild(el("div", {class:"mut", style:"margin:4px 0 8px;font-weight:600", text:"Quel défaut ?"}));
  var grid = el("div", {class:"sx-motifs"});
  S.motifs.forEach(function(x){ var b = el("button", {class:x === motif ? "on" : "", text:x, onclick:function(){ motif = x; Array.prototype.forEach.call(grid.children, function(c){ c.classList.toggle("on", c === b); }); ok.disabled = !!(n && !motif); }}); grid.appendChild(b); });
  box.appendChild(grid);
  var ok = el("button", {class:"sx-go", style:"width:100%;margin-top:14px", text:"OK", onclick:function(){
    ui.fv[it.key + "n"] = n; ui.fv[it.key + "m"] = n ? motif : "";
    if (capped){ var q = it.key in ui.fv ? ui.fv[it.key] : it.disp; if (q + n > it.disp) ui.fv[it.key] = Math.max(0, it.disp - n); else if (!(it.key in ui.fv)) ui.fv[it.key] = Math.max(0, it.disp - n); }
    sxClose(); render(true);
  }});
  box.appendChild(ok);
  box.appendChild(el("button", {class:"sx-annul", text:"Annuler", onclick:sxClose}));
  poser(n);
}

function sxConfirmer(lot, st, items, val, nc){
  var date = ui.fdate || today(), nm = [], tq = 0, tn = 0, sansMotif = null;
  items.forEach(function(it){
    var q = val(it), n = nc(it); if (!q && !n) return;
    if (n && !ui.fv[it.key + "m"]) sansMotif = it;
    var m = {id:nid("M"), date:date, lineId:it.l.id, stage:st, qty:q, nc:n, note:ui.fnote || ""}; if (n && ui.fv[it.key + "m"]) m.motif = ui.fv[it.key + "m"];
    nm.push(m); tq += q; tn += n;
  });
  if (!nm.length){ toast("Aucune pièce à valider."); return; }
  if (sansMotif){ toast("Choisissez le défaut des pièces " + sansMotif.l.size + "."); sxDefaut(sansMotif, st !== "cp"); return; }
  var auto = sxAutoMoves(st, nm, date);
  try { checkMoves(auto.concat(nm)); } catch (e) { toast(e.message); return; }
  ui.pend = {stage:st, simple:true};
  var box = sxModal();
  box.appendChild(el("div", {class:"sx-conf-ic"}, sxIcon(st)));
  box.appendChild(el("div", {class:"sx-nm", style:"text-align:center", text:(VUE === "gadh" ? "Retour à TEK-TREND" : SX_NOM[st]) + " — on valide ?"}));
  var r = el("div", {class:"sx-recap"});
  r.appendChild(el("div", null, el("b", {text:fmt(tq)}), el("span", {text:"pièce(s) bonne(s)"})));
  if (tn) r.appendChild(el("div", {class:"bad"}, el("b", {text:fmt(tn)}), el("span", {text:"défaut(s)"})));
  box.appendChild(r);
  box.appendChild(el("div", {class:"mut", style:"text-align:center;margin-bottom:12px", text:"Date : " + (date === today() ? "aujourd'hui" : dmy(date)) + (ui.fnote ? " · " + ui.fnote : "") + " · lot " + lot}));
  box.appendChild(el("button", {class:"sx-go", style:"width:100%", text:"✔ Oui, valider", onclick:function(){
    var ok = commit(function(){
      checkMoves(auto.concat(nm));
      auto.concat(nm).forEach(function(m){ S.moves.push(m); });
      if (st === "cp" && VUE !== "gadh" && !((S.lots[lot] || {}).envois || []).length) marquerEnvoiCoupe(lot, date, "noté automatiquement à la première coupe");
      ui.fv = {}; ui.pend = null;
    });
    if (ok) sxBravo(lot, st, tq, tn);
  }}));
  box.appendChild(el("button", {class:"sx-annul", text:"Non, revenir", onclick:function(){ ui.pend = null; sxFermer(); }}));
}
function sxBravo(lot, st, tq, tn){
  var rows = filtered(lot, "*").filter(function(l){ return ui.fcli === "*" || !ui.fcli || l.client === ui.fcli; }), keys = SX.map(function(x){ return x[0]; }), nx = null;
  if (VUE !== "gadh") keys.slice(keys.indexOf(st) + 1).forEach(function(k){ if (!nx && !sxEstAuto(k, rows) && sxAFaire(k, lot, rows).a > 0) nx = k; });
  ui.pend = {bravo:true};
  var box = sxModal();
  box.appendChild(el("div", {class:"sx-bravo", text:"✓"}));
  box.appendChild(el("div", {class:"sx-nm", style:"text-align:center", text:"C'est enregistré"}));
  box.appendChild(el("div", {class:"mut", style:"text-align:center;margin-bottom:14px", text:fmt(tq) + " pièce(s) bonne(s)" + (tn ? " et " + fmt(tn) + " défaut(s)" : "") + " — " + (VUE === "gadh" ? "retour à TEK-TREND" : SX_NOM[st])}));
  if (nx) box.appendChild(el("button", {class:"sx-go", style:"width:100%", text:"Étape suivante : " + SX_NOM[nx] + " (" + fmt(sxAFaire(nx, lot, rows).a) + ")", onclick:function(){ sxClose(); sxOuvrir(nx); }}));
  box.appendChild(el("button", {class:nx ? "sx-annul" : "sx-go", style:nx ? "" : "width:100%", text:VUE === "gadh" ? "OK" : "Retour aux étapes", onclick:function(){ sxClose(); if (VUE !== "gadh"){ ui.sxOpen = false; } render(); }}));
}

/* ---------- démarrage ---------- */
if (VUE === "gadh"){ var hb = document.querySelector("header .brand"); if (hb) hb.innerHTML = '<span class="tt tt-logo"><img src="./logo-gadh.png" alt="GADH Tunisia"></span><div><h1>Commandes TEK-TREND</h1><div class="sub">envoi à la GADH · assemblage · retour</div></div>'; }
document.getElementById("selLot").addEventListener("change", function(e){ ui.lot = e.target.value; render(); });
render();
load().then(function(){ render(); });
