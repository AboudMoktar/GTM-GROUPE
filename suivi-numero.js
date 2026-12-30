/* =====================================================================
   NUMÉRO DE COMMANDE (30/12/2026) — toujours PK + année + mois + « - » + numéro : PK202701-1, PK202701-2…
   - un numéro tapé ou importé sans « -1 » est complété ; un numéro illisible est refusé ;
   - une commande existante se renomme partout en une fois : lignes, étapes, cartons, exports, infos de la commande ;
   - les mouvements de stock ne se modifient jamais (règle Firebase) : l'ancien numéro est gardé dans S.lots[lot].anc = [{n, ts}]
     et ces mouvements sont relus sous le nouveau numéro.
   Chargé avant le script principal du suivi : n'utilise ses fonctions qu'à l'appel.
   ===================================================================== */
var LOT_OK = /^PK20\d\d(0[1-9]|1[0-2])-[1-9]\d?$/, LOT_AIDE = "Le numéro s'écrit PK + année + mois + tiret + numéro, par exemple PK202702-1.";
function lotConnu(n){ return S.lines.some(function(l){ return l.lot === n; }); }
/* écriture normale : « pk 202702 » → PK202702 ; « 202702/01 » → PK202702-1 ; illisible → "" */
function lotEcrit(t){
  var m = /^(?:PK)?(20\d\d)(0[1-9]|1[0-2])(?:[-_\/.](\d{1,2}))?$/.exec(cleanTxt(t).toUpperCase().replace(/\s+/g, "").replace(/[–—]/g, "-"));
  if (!m || (m[3] !== undefined && !+m[3])) return ""; return "PK" + m[1] + m[2] + (m[3] ? "-" + (+m[3]) : "");
}
function lotLibre(base, sauf, pris){ for (var n = 1; n < 100; n++){ var x = base + "-" + n; if (pris && pris[x]) continue; if (x !== sauf && lotConnu(x)) continue; if (n === 1 && base !== sauf && lotConnu(base)) continue; return x; } return ""; }
/* nouvelle commande ou nouveau numéro : complété avec le premier numéro libre du mois */
function lotPropose(t, sauf){ var x = lotEcrit(t); return !x ? "" : LOT_OK.test(x) ? x : lotLibre(x, sauf); }
/* numéro lu dans un fichier ou tapé dans un export : la commande existante d'abord, sinon « -1 » */
function lotLu(t){
  var b = cleanTxt(t).toUpperCase(); if (!b || lotConnu(b)) return b; var x = lotEcrit(b); if (!x) return ""; if (lotConnu(x)) return x;
  if (!LOT_OK.test(x)) return x + "-1"; var base = x.replace(/-1$/, ""); return base !== x && lotConnu(base) ? base : x;
}
/* raison du refus, ou "" */
function refusNumero(nv, anc){
  if (!LOT_OK.test(nv)) return LOT_AIDE; if (nv === anc) return "";
  if (lotConnu(nv)) return "La commande " + nv + " existe déjà" + (anc ? " : choisissez un autre numéro." : " : choisissez-la et utilisez « Modifier ».");
  var base = nv.replace(/-1$/, ""); return base !== nv && base !== anc && lotConnu(base) ? "La commande " + base + " existe déjà sans numéro : corrigez d'abord son numéro." : "";
}
function renommerLot(anc, nv){
  if (VUE === "gadh" || lectureSeule()) throw new Error("Votre profil ne permet pas de changer le numéro d'une commande.");
  if (!lotConnu(anc)) throw new Error("Commande " + anc + " introuvable."); var e = refusNumero(nv, anc); if (e) throw new Error(e); if (anc === nv) return;
  var a = lotMonthAuto(anc), n = lotMonthAuto(nv), I = JSON.parse(JSON.stringify(S.lots[anc] || {received:"", ready:lotReady(anc) ? today() : ""})), ts = Date.now();
  S.lines.forEach(function(l){ if (l.lot !== anc) return; l.lot = nv; if (n && (!l.year || (a && l.year === a.y))) l.year = n.y; });
  I.anc = (I.anc || []).concat([{n:anc, ts:ts, d:today()}]); delete S.lots[anc]; S.lots[nv] = I;
  if (S.cartons[anc]){ S.cartons[nv] = S.cartons[anc]; delete S.cartons[anc]; }
  (S.exports || []).forEach(function(x){ (x.cartons || []).forEach(function(c){ (c.it || []).forEach(function(y){ if (y[2] === anc) y[2] = nv; }); }); });
  (S.stk || []).forEach(function(m){ if (m.lot === anc) m.lot = nv; });
  relireMvLots();
  ["lot", "alot", "stLot", "s2Lot"].forEach(function(k){ if (ui[k] === anc) ui[k] = nv; });
}
/* mouvements de stock écrits sous un ancien numéro (avant le changement) : copies relues sous le numéro actuel */
function relireMvLots(){
  var A = []; Object.keys(S.lots || {}).forEach(function(k){ ((S.lots[k] || {}).anc || []).forEach(function(x){ A.push({n:x.n, ts:x.ts || 0, lot:k}); }); }); if (!A.length) return;
  var mv = {}; Object.keys(S.mv || {}).forEach(function(id){ var m = S.mv[id], o = m && (m.lot0 || m.lot), r = o ? A.filter(function(x){ return x.n === o && (m.ts || 0) <= x.ts; }).sort(function(x, y){ return x.ts - y.ts; })[0] : null; mv[id] = r && r.lot !== m.lot ? Object.assign({}, m, {lot:r.lot, lot0:o}) : m; }); S.mv = mv;
}
/* pendant l'envoi d'un changement de numéro, un autre appareil peut voir un instant l'ancienne et la nouvelle commande : une seule est gardée */
function dedoublerLots(){
  var A = {}; Object.keys(S.lots || {}).forEach(function(k){ ((S.lots[k] || {}).anc || []).forEach(function(x){ (A[x.n] = A[x.n] || []).push(k); }); }); if (!Object.keys(A).length) return;
  var par = {}; S.lines.forEach(function(l){ (par[l.id] = par[l.id] || []).push(l.lot); }); var trop = false;
  S.lines = S.lines.filter(function(l){ var ko = A[l.lot] && par[l.id].some(function(k){ return k !== l.lot && A[l.lot].indexOf(k) >= 0; }); if (ko) trop = true; return !ko; });
  if (!trop) return; var vus = {}; S.moves = S.moves.filter(function(m){ if (vus[m.id]) return false; vus[m.id] = 1; return true; });
  Object.keys(A).forEach(function(n){ if (!lotConnu(n)) delete S.cartons[n]; });
}
/* commandes sans « -1 » : corrigées ensemble, en un bouton */
function lotsACorriger(){
  var pris = {}; return sortedUnique(S.lines.map(function(l){ return l.lot; })).filter(function(l){ return !LOT_OK.test(l); }).map(function(l){ var x = lotEcrit(l), nv = !x ? "" : LOT_OK.test(x) ? (lotConnu(x) || pris[x] ? "" : x) : lotLibre(x, x, pris); if (nv) pris[nv] = 1; return {a:l, n:nv}; });
}
function carteNumeros(){
  var L = lotsACorriger(), ok = L.filter(function(x){ return x.n; }), ko = L.filter(function(x){ return !x.n; }); if (!L.length || VUE === "gadh" || lectureSeule()) return null;
  return el("div", {class:"card", id:"numeros"}, el("h2", {text:"Numéros de commande à corriger"}), el("p", {class:"mut", text:"Un numéro s'écrit toujours PK202701-1, PK202701-2… Rien n'est perdu : étapes, cartons, exports et stock suivent le nouveau numéro."}),
    ok.map(function(x){ return el("div", {class:"dl"}, el("span", {text:x.a}), el("b", {text:"→ " + x.n})); }),
    ko.length ? el("p", {class:"msg err", text:"À corriger avec « Modifier » : " + ko.map(function(x){ return x.a; }).join(", ")}) : null,
    ok.length ? el("div", {class:"actions"}, el("button", {class:"btn", text:"✔ Corriger " + (ok.length > 1 ? "ces " + ok.length + " numéros" : "ce numéro"), onclick:function(){
      var box = sxModal(); box.appendChild(el("div", {class:"sx-cnum", style:"text-align:center", text:"Corriger " + ok.length + " numéro(s) ?"}));
      box.appendChild(el("div", {class:"cm-av", text:"Les fiches et étiquettes déjà imprimées gardent l'ancien numéro. Personne ne doit saisir dans ces commandes pendant le changement."}));
      box.appendChild(el("button", {class:"sx-go", style:"width:100%", text:"✔ Confirmer", onclick:function(){ sxClose(); commit(function(){ ok.forEach(function(x){ renommerLot(x.a, x.n); }); }, ok.length + " numéro(s) corrigé(s)"); }}));
      box.appendChild(el("button", {class:"sx-annul", text:"Annuler", onclick:sxClose}));
    }})) : null);
}
