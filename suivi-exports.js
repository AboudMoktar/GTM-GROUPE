/* =====================================================================
   SUIVI PERCKO — EXPORTS LIBRES (onglet « Exports », TEK-TREND)
   ---------------------------------------------------------------------
   Un export = une expédition : date, nature (NEOLYS ou ALLOGA), destinataire,
   et des cartons. Saisie LIBRE : pour chaque carton, on choisit le N° de commande
   (lot), même s'il n'est pas encore enregistré, puis n'importe quel modèle du
   catalogue et les quantités par taille. Un export peut contenir plusieurs commandes.
   - Pièce d'une commande enregistrée : comptée dans le suivi (contrôle + emballage) ;
     un dépassement du retour GADH est signalé, jamais bloqué.
   - Pièce d'une commande pas encore enregistrée : figure sur les documents ; elle est
     rattachée au suivi (bouton « Rattacher ») une fois la commande enregistrée.
   - Valider l'export (« Fini ») = pièces expédiées, affectées à leurs commandes.
   - Documents, chacun à part (imprimer, PDF ou Excel) : fiches cartons, liste de colisage,
     liste total au format de la commande, état des commandes, base NiceLabel.
   - Poids d'un carton : automatique (90 pièces : 18 kg ; sinon 12 kg) ou saisi à la main.
   Données : S.exports (document « exports » du suivi).
   Chargé avant le script principal du suivi : n'utilise ses fonctions qu'à l'affichage.
   ===================================================================== */
(function(){
'use strict';
var CSS = [
  '.xp-tab{width:100%;border-collapse:collapse}.xp-tab th,.xp-tab td{padding:9px 10px;border-bottom:1px solid var(--line);text-align:left;vertical-align:middle}',
  '.xp-tab th{font-size:12.5px;color:var(--mut);font-weight:700;white-space:nowrap}.xp-tab td.n{text-align:right;font-weight:700}',
  '.xp-et{display:inline-block;padding:3px 10px;border-radius:99px;font-size:12px;font-weight:800}.xp-et.cours{background:#fff3cd;color:#7a4b00}.xp-et.fini{background:#dcf5e5;color:#11643a}',
  '.xp-head{display:flex;flex-wrap:wrap;gap:10px 18px;align-items:center;justify-content:space-between}',
  '.xp-meta{display:flex;flex-wrap:wrap;gap:6px 16px;font-size:14px;margin-top:4px}.xp-meta b{font-weight:800}',
  '.xp-carton{border:1px solid var(--line);border-radius:12px;padding:10px 12px;margin:0 0 8px;background:var(--card)}',
  '.xp-carton .t{display:flex;flex-wrap:wrap;gap:6px 12px;align-items:center;justify-content:space-between}',
  '.xp-carton .num{font-weight:800;font-size:16px}.xp-carton .lg{font-size:13.5px;margin-top:4px;color:var(--ink)}.xp-carton .lg span{color:var(--mut)}',
  '.xp-ligne{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:8px;align-items:center;padding:7px 0;border-top:1px solid var(--line);font-size:14px}',
  '.xp-ligne:first-child{border-top:0}.xp-x{border:1px solid var(--line);background:var(--sub);border-radius:8px;width:34px;height:34px;cursor:pointer;font-weight:800}',
  '.xp-dispo{font-size:12.5px;color:var(--mut);font-weight:600}.xp-dispo b{color:var(--ink)}',
  '.xp-cmd{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0 8px}',
  '.xp-vide{padding:18px;text-align:center;color:var(--mut);border:1px dashed var(--line);border-radius:12px}',
  '.xp-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px 14px}',
  '.xp-form label{display:flex;flex-direction:column;gap:4px;font-weight:600;font-size:13px}',
  '.xp-form textarea{min-height:96px;font:inherit}',
  '.xp-tot{font-size:22px;font-weight:800}',
  '.xp-ligne{grid-template-columns:minmax(0,1fr) auto auto}.xp-lot{max-width:150px;height:34px;padding:0 6px;font-size:13px;margin-top:4px}',
  '.xp-step{display:flex;align-items:center;gap:4px}.xp-step button{width:34px;height:38px;border-radius:9px;border:1px solid var(--line);background:var(--sub);color:var(--ink);font-size:20px;font-weight:700;cursor:pointer}',
  '.xp-step input{width:58px;height:38px;text-align:center;font-size:17px;font-weight:800;padding:0 2px;background:var(--edit);border-color:var(--edit-line)}',
  '.xp-choix{position:fixed;left:0;top:0;right:0;bottom:0;z-index:60;background:rgba(15,23,42,.55);display:flex;align-items:center;justify-content:center;padding:16px}',
  '.xp-choix-b{background:var(--card);border-radius:14px;padding:18px;max-width:440px;width:100%;box-shadow:0 20px 50px rgba(0,0,0,.3)}.xp-choix-b h3{margin:0 0 6px;font-size:17px}.xp-choix-b p{margin:0 0 12px}',
  '.xp-choix-b .btn{display:block;width:100%;text-align:left;margin:0 0 8px;padding:10px 12px;height:auto;white-space:normal}.xp-choix-b .btn b{display:block;font-size:14.5px}.xp-choix-b .btn span{display:block;font-size:12.5px;font-weight:500;opacity:.85;margin-top:2px}',
  '.xp-manq{border:2px solid #b45309;background:#fff7e6;color:#5c3a00;border-radius:12px;padding:10px 12px;margin:0 0 12px}.xp-manq .actions{margin:8px 0 0}',
  /* tableau des quantités d\'un carton : il défile dans son cadre, la ligne des tailles et la colonne des modèles restent visibles */
  '@media (min-width:1024px){.xp-mxw.xp-fixe{overflow:visible !important;max-height:none !important}.xp-fixe .xp-mx thead th{top:var(--xp-bandeau,78px) !important;z-index:5 !important}.xp-fixe .xp-mx tfoot td{position:static !important}}',
  '.xp-mxw.xp-fixe{overflow:auto;max-height:calc(100vh - 170px);min-height:220px;border:1px solid var(--line);border-radius:10px}.xp-fixe .xp-mx thead th{top:0;z-index:3;box-shadow:0 1px 0 var(--line)}.xp-fixe .xp-mx thead th.m{z-index:4}.xp-fixe .xp-mx tfoot td{position:sticky;bottom:0;z-index:3;box-shadow:0 -1px 0 var(--line)}.xp-fixe .xp-mx tfoot td.m{z-index:4;background:var(--sub)}',
  '.xp-mx td.m.coul{border-left:0}',
  '.xp-sticky{position:sticky;top:0;z-index:7;display:flex;align-items:center;gap:10px;margin:0 0 10px;padding:10px 12px;background:var(--card);border:2px solid var(--ink);border-radius:12px;box-shadow:0 4px 14px rgba(0,0,0,.12);flex-wrap:wrap}',
  '.xp-valbox{display:flex;gap:6px;align-items:center}.xp-valh{flex:0 0 auto;min-height:44px;padding:8px 16px;font-size:15px;border-radius:10px;white-space:nowrap;width:auto}.xp-valh:disabled,.xp-valh2:disabled{opacity:.45;cursor:not-allowed}.xp-valh2{min-height:44px;white-space:nowrap}',
  '@media (max-width:640px){.xp-valbox{flex:1 1 100%}.xp-valh{flex:1}}',
  '.xp-cnum{font-size:20px;font-weight:800}',
  '.xp-mx{border-collapse:separate;border-spacing:0;min-width:100%}.xp-mx th,.xp-mx td{border-bottom:1px solid var(--line);padding:3px;text-align:center;white-space:nowrap}',
  '.xp-mx th{font-size:12.5px;color:var(--mut);background:var(--sub);position:sticky;top:0}.xp-mx .m{text-align:left;position:sticky;left:0;background:var(--card);z-index:1;font-weight:700;font-size:13px;min-width:130px;max-width:170px;white-space:normal;padding:4px 8px}',
  '.xp-mx th.m{background:var(--sub);z-index:2}.xp-mx tr.dans .m{color:var(--ink)}.xp-mx tr:not(.dans) .m{color:var(--mut);font-weight:600}',
  '.xp-mx input{width:52px;height:38px;text-align:center;font-size:16px;font-weight:800;padding:0 2px;border:1px solid var(--line);border-radius:8px;background:var(--card)}',
  '.xp-mx input::placeholder{color:#a3acb9;font-weight:600}.xp-mx input.plein{background:var(--edit);border-color:var(--edit-line)}.xp-mx input.trop{background:#fde2e1;border-color:#b42318;color:#b42318}',
  '.xp-mx input::-webkit-inner-spin-button,.xp-mx input::-webkit-outer-spin-button{-webkit-appearance:none;margin:0}.xp-mx input{-moz-appearance:textfield;appearance:textfield}',
  '.xp-mx td.x{color:#c8ced6}.xp-mx td.t{font-weight:800;min-width:44px}.xp-mx tfoot td{background:var(--sub);font-weight:800}.xp-mxw{margin:0 0 10px}',
  '.xp-step input::-webkit-inner-spin-button,.xp-step input::-webkit-outer-spin-button{-webkit-appearance:none;margin:0}.xp-step input{-moz-appearance:textfield;appearance:textfield}',
  /* liste des exports en cartes */
  '.xp-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:12px;margin:0 0 14px}',
  '.xp-li{background:var(--card);border:1px solid var(--line);border-left:6px solid #d99a00;border-radius:14px;padding:12px 14px;cursor:pointer;display:flex;flex-direction:column;gap:5px;box-shadow:0 1px 3px rgba(0,0,0,.06)}',
  '.xp-li.fini{border-left-color:#1f9254}.xp-li:hover{box-shadow:0 4px 14px rgba(0,0,0,.12)}.xp-li .btn{align-self:flex-start;margin-top:6px}',
  '.xp-li-h{display:flex;justify-content:space-between;align-items:center;gap:8px}.xp-li-n{font-size:18px;font-weight:800}',
  '.xp-li-d{font-size:14.5px}.xp-li-c{font-size:13px;color:var(--mut)}.xp-li-s{display:flex;flex-wrap:wrap;gap:4px 14px;font-size:14px}.xp-li-s b{font-weight:800}',
  '.xp-li-com{font-size:13px;color:var(--mut);font-style:italic}',
  /* fiche de l'export */
  '.xp-kpi{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:12px 0 0}.xp-kpi div{background:var(--sub);border-radius:12px;padding:10px;text-align:center}',
  '.xp-kpi b{display:block;font-size:22px;font-weight:800}.xp-kpi span{font-size:12.5px;color:var(--mut);font-weight:600}',
  '.xp-com-box{margin-top:10px;padding:8px 12px;border-radius:10px;background:rgba(255,193,7,.14);border:1px solid rgba(217,154,0,.45);font-size:14px;white-space:pre-wrap}',
  '.xp-cartons{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:10px}.xp-cartons .xp-carton{margin:0;box-shadow:0 1px 3px rgba(0,0,0,.06)}',
  '.xp-cq{font-weight:800;font-size:14px;background:var(--sub);border-radius:99px;padding:3px 10px}',
  '.xp-rl{margin-top:8px}.xp-rl-n{display:flex;flex-wrap:wrap;gap:4px 8px;align-items:center;font-size:14px}',
  '.xp-tag.sp{background:#1F3864;color:#fff;margin-left:6px}.xp-mx tr.sp td.m{background:#eef2fb}.xp-tag{display:inline-block;line-height:1.5;white-space:nowrap;font-size:11.5px;font-weight:700;color:var(--mut);background:var(--sub);border-radius:99px;padding:1px 8px}.xp-tag.libre{background:#fff3cd;color:#7a4b00}',
  '.xp-pills{display:flex;flex-wrap:wrap;gap:5px;margin-top:5px}.xp-pill{border:1px solid var(--line);border-radius:8px;padding:2px 8px;font-size:13px;color:var(--mut)}.xp-pill b{color:var(--ink);font-weight:800}',
  '.xp-cedit{display:flex;flex-wrap:wrap;align-items:flex-end;gap:8px 10px;margin-top:10px;padding-top:8px;border-top:1px dashed var(--line)}',
  '.xp-cedit label{display:flex;flex-direction:column;gap:3px;font-size:12.5px;font-weight:700;color:var(--mut)}.xp-cedit input{height:38px}.xp-cedit label.lg2{flex:1 1 140px}',
  '.xp-kg{width:96px;font-weight:800;text-align:center}.xp-cin{width:100%}',
  /* documents : chacun à part */
  '.xp-docs{display:grid;gap:8px;margin-top:10px}',
  '.xp-doc{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px 12px;border:1px solid var(--line);border-radius:12px;padding:10px 12px;background:var(--card)}',
  '.xp-doc-n{font-size:15.5px;font-weight:800}.xp-doc-s{font-size:12.5px}.xp-doc-b{display:flex;flex-wrap:wrap;gap:6px}.xp-pp{margin-top:6px;flex-wrap:wrap}',
  '.xp-reg{margin-top:10px}.xp-reg summary{cursor:pointer;color:var(--mut);font-weight:600;font-size:13.5px}'
].join('\n');
function poserCss(){ if (document.getElementById('xp-css')) return; var st = document.createElement('style'); st.id = 'xp-css'; st.textContent = CSS; document.head.appendChild(st); }

/* ---------- données ---------- */
function EX(){ return S.exports || (S.exports = []); }
function exportDe(id){ return EX().filter(function(e){ return e.id === id; })[0] || null; }
/* natures d'export : les clients (NEOLYS, ALLOGA…), jamais FLÉCHÉS / VESTIAIRES (produits, pas clients) */
function clientsPossibles(){ var c = sortedUnique(S.lines.map(function(l){ return l.client; })).filter(function(x){ return !estSpecial(x); }); return c.length ? c : ["NEOLYS", "ALLOGA"]; }
function destDefaut(cl){ var d = PK_DESTINATAIRES[cl] || {nom:cl, lignes:[], tel:""}; return {nom:d.nom, lignes:d.lignes.slice(), tel:d.tel || ""}; }
function destTexte(d){ return [d.nom].concat(d.lignes || []).concat(d.tel ? ["Tél : " + d.tel] : []).join("\n"); }
function destDepuisTexte(t){ var ls = String(t || "").split(/\n/).map(function(x){ return x.trim(); }).filter(Boolean), tel = ""; ls = ls.filter(function(x){ var m = /^t[ée]l[ée]?(phone)?\s*:?\s*(.*)$/i.exec(x); if (m){ tel = m[2]; return false; } return true; }); return {nom:ls[0] || "", lignes:ls.slice(1), tel:tel}; }
/* pièce d'un carton : [lineId, quantité, lot, libellé, taille, produit FLÉCHÉS/VESTIAIRES éventuel] ; lineId vide = commande pas encore enregistrée */
function infoItem(x){ var l = x[0] ? lineById(x[0]) : null; return {l:l, lot:l ? l.lot : x[2], lib:l ? l.lib : x[3], size:l ? l.size : x[4], src:l ? l.client : null, sp:l ? (estSpecial(l.client) ? l.client : "") : (x[5] || "")}; }
/* ligne de commande correspondante : celle du client de l'export, sinon le surplus d'un client limité à sa commande */
function ligneDe(cl, lot, lib, size){
  var own = null, sur = null, R = regleColis(cl);
  /* FLÉCHÉS / VESTIAIRES : seulement la ligne de ce produit */
  if (estSpecial(cl)){ S.lines.forEach(function(l){ if (l.lot === lot && l.lib === lib && l.size === size && l.client === cl) own = l; }); return own; }
  S.lines.forEach(function(l){ if (l.lot !== lot || l.lib !== lib || l.size !== size) return; if (l.client === cl) own = l; else if (!(R && R.cde)){ var Ro = regleColis(l.client); if (Ro && Ro.cde && !sur) sur = l; } });
  return own || sur;
}
/* pièces saisies avant l'enregistrement de leur commande : rattachées dès que la commande existe */
function ligneItem(e, x){ return ligneDe(x[5] || e.cl, x[2], x[3], x[4]) || ligneDe(x[5] || e.cl, lotLu(x[2]), x[3], x[4]); }
function aRattacher(e){ var n = 0; e.cartons.forEach(function(c){ c.it.forEach(function(x){ if (!(x[0] && lineById(x[0])) && ligneItem(e, x)) n += x[1]; }); }); return n; }
function rattacher(e){
  e.cartons.forEach(function(c){ c.it.forEach(function(x){ var l = x[0] ? lineById(x[0]) : null; if (l){ x[2] = l.lot; x[3] = l.lib; x[4] = l.size; return; } var l2 = ligneItem(e, x); x[0] = l2 ? l2.id : ""; }); });
  e.cartons.slice().forEach(function(c){ enregistrerCartonExport(e, c); });
  if (e.st === "fini") validerExport(e);
}
/* commande enregistrée ou modifiée (10/12/2026) : les pièces des exports qui la concernent s'y rattachent toutes seules
   (avant : bouton « Rattacher aux commandes » à appuyer dans chaque export). Un export qui ne passe pas reste tel quel. */
function rattacherTout(){
  var n = 0, err = [];
  EX().forEach(function(e){ var a = aRattacher(e); if (!a) return;
    var sav = JSON.stringify(e), mv = S.moves.slice(), ln = S.lines.map(function(l){ return [l, l.qty]; });
    try { rattacher(e); n += a; }
    catch (x){ var b = JSON.parse(sav); Object.keys(e).forEach(function(k){ delete e[k]; }); Object.keys(b).forEach(function(k){ e[k] = b[k]; }); S.moves = mv; ln.forEach(function(y){ y[0].qty = y[1]; }); err.push("export N°" + e.n); } });
  return {n:n, err:err};
}
function qteCarton(c){ var q = 0; c.it.forEach(function(x){ q += x[1]; }); return q; }
function qteExport(e){ var q = 0; e.cartons.forEach(function(c){ q += qteCarton(c); }); return q; }
function lotsExport(e){ var o = {}; e.cartons.forEach(function(c){ c.it.forEach(function(x){ var i = infoItem(x); if (i.lot) o[i.lot] = 1; }); }); return Object.keys(o).sort(); }
function lotsDeCarton(c){ var o = {}; c.it.forEach(function(x){ var i = infoItem(x); if (i.lot) o[i.lot] = 1; }); return Object.keys(o).sort(); }
/* poids brut d'un carton : saisi à la main, sinon automatique (carton plein de 90 pièces : 18 kg ; sinon 12 kg) */
/* exosquelette (22/11/2026) : 6 pièces par carton, 8 kg brut le carton plein ; un carton incomplet au prorata */
var EXO_PAR_CARTON = 6, EXO_KG_CARTON = 8;
function exoDans(items){ var q = 0; (items || []).forEach(function(x){ if (/EXOSQUELETTE/i.test(infoItem(x).lib || "")) q += x[1] || 0; }); return q; }
function poidsAuto(q, items){
  var exo = Math.min(q, exoDans(items)), autres = q - exo;
  var kg = (autres > 0 ? (autres >= 90 ? 18 : 12) : 0) + (exo > 0 ? Math.round(exo * EXO_KG_CARTON / EXO_PAR_CARTON * 10) / 10 : 0);
  return q > 0 ? kg : 0;
}
function aPoidsSaisi(c){ return c.kg !== null && c.kg !== undefined && c.kg !== ""; }
function poidsDe(e, c){ return aPoidsSaisi(c) ? (+c.kg || 0) : poidsAuto(qteCarton(c), c.it); }
function fmtKg(x){ x = Math.round((+x || 0) * 10) / 10; return fmt(x, x % 1 ? 1 : 0); }
function lireKg(v){ v = String(v === null || v === undefined ? "" : v).trim().replace(",", "."); return v === "" ? null : (parseFloat(v) || 0); }

/* pièces encore disponibles pour l'export de nature cl, sur une ligne de commande (hors un carton en modification) */
function dispoLigne(l, cl, saufCt){
  var ret = dispoRetour(l.lot, l.id, saufCt), R = regleColis(cl);
  if (estSpecial(l.client)) return ret;   /* FLÉCHÉS / VESTIAIRES : pour l'export choisi (NEOLYS ou ALLOGA) */
  if (l.client === cl) return Math.min(ret, (R && R.cde) ? Math.max(0, qteCmd(l) - commandePrise(l.lot, cl, l.id, saufCt)) : Infinity);
  /* surplus d'un client limité à sa commande (ex. surplus ALLOGA sur un export NEOLYS) : ce qui dépasse sa commande */
  var Ro = regleColis(l.client); if (!(Ro && Ro.cde) || (R && R.cde)) return 0;
  return Math.max(0, ret - Math.max(0, qteCmd(l) - commandePrise(l.lot, l.client, l.id, null)));
}
/* ---------- mouvements (emballée, prête à expédier, par carton ; expédié à la validation) ----------
   Les pièces du carton sont prises dans les pièces déjà contrôlées. Le contrôle n'est ajouté (auto) que pour
   ce qui manque : pièces mises en carton sans avoir été contrôlées avant. */
function mvtsCarton(e, c, anc){
  var out = [], parL = {}; anc = anc || {};
  c.it.forEach(function(x){ if (!x[1] || !x[0] || !lineById(x[0])) return; parL[x[0]] = (parL[x[0]] || 0) + x[1]; });
  Object.keys(parL).forEach(function(id){
    var ctl = 0, emb = 0; S.moves.forEach(function(m){ if (m.lineId !== id || anc[m.id]) return; if (m.stage === "ctl") ctl += m.qty || 0; else if (m.stage === "emb") emb += (m.qty || 0) + (m.nc || 0); });
    var manque = emb + parL[id] - ctl;
    if (manque > 0) out.push({id:nid("M"), date:e.d, lineId:id, stage:"ctl", qty:manque, nc:0, note:"Contrôle (auto) · export N°" + e.n + " carton N°" + c.n, ct:c.id});
    out.push({id:nid("M"), date:e.d, lineId:id, stage:"emb", qty:parL[id], nc:0, note:"Export N°" + e.n + " · carton N°" + c.n, ct:c.id});
  });
  return out;
}
function anciensDe(id){ var o = {}; S.moves.forEach(function(m){ if (m.ct === id) o[m.id] = 1; }); return o; }
/* étapes d'avant (Coupe → Confection) en retard sur ce qui est mis en carton (ex. export préparé directement,
   étapes jamais saisies) : remplies automatiquement jusqu'au contrôle, de la confection vers la coupe
   (chaque étape au moins égale à la suivante + ses NC). Ces mouvements restent même si le carton est
   ensuite modifié ou supprimé : les pièces ont bien été coupées et confectionnées. */
var AMONT = ["cp", "gadh", "asm", "ret"];
function remplirAmont(e, c, nm, anc){
  var t = {}, n = {}, ids = {}, out = [];
  function add(m){ var a = t[m.lineId] = t[m.lineId] || {}, b = n[m.lineId] = n[m.lineId] || {}; a[m.stage] = (a[m.stage] || 0) + (m.qty || 0); b[m.stage] = (b[m.stage] || 0) + (m.nc || 0); }
  S.moves.forEach(function(m){ if (!anc[m.id]) add(m); }); nm.forEach(function(m){ add(m); ids[m.lineId] = 1; });
  Object.keys(ids).forEach(function(id){
    var a = t[id] || {}, b = n[id] || {}, besoin = (a.ctl || 0) + (b.ctl || 0);
    for (var i = AMONT.length - 1; i >= 0; i--){
      var k = AMONT[i], cur = a[k] || 0, d = besoin - cur;
      if (d > 0){ out.push({id:nid("M"), date:e.d, lineId:id, stage:k, qty:d, nc:0, note:stageName(k) + " (rempli automatiquement) · export N°" + e.n + " carton N°" + c.n}); a[k] = besoin; }
      besoin = (a[k] || 0) + (b[k] || 0);
    }
  });
  return out;
}
/* ---------- dépassement ALLOGA → NEOLYS (09/12/2026) ----------
   La commande ALLOGA est toujours fixe : sur un export ALLOGA (client limité à sa commande), les pièces au-delà
   de la commande ALLOGA d'une taille sont comptées sur la ligne NEOLYS du même lot (même modèle, même taille).
   Le carton garde une seule case par taille : la répartition est refaite à chaque enregistrement. */
function cdeLimitee(cl){ var R = regleColis(cl); return !estSpecial(cl) && !!(R && R.cde); }
function partenaire(l){ var p = null; S.lines.forEach(function(x){ if (x === l || x.lot !== l.lot || x.lib !== l.lib || x.size !== l.size || x.client === l.client || estSpecial(x.client) || cdeLimitee(x.client)) return; if (!p || x.client === "NEOLYS") p = x; }); return p; }
/* une case par modèle et par taille (les parts ALLOGA et NEOLYS d'une même taille réunies) */
function itemsReunis(cl, it){
  var o = [], par = {};
  it.forEach(function(x){ var i = infoItem(x), k = [i.lot, i.lib, i.size, i.sp || ""].join("|"), y = par[k];
    if (!y){ y = par[k] = x.slice(); o.push(y); return; }
    y[1] += x[1]; if (i.l && i.l.client === cl && !i.sp) y[0] = x[0]; });
  return o;
}
function repartirDepassement(e, c){
  if (!cdeLimitee(e.cl)) return;
  var out = [], pris = {};
  itemsReunis(e.cl, c.it).forEach(function(x){
    var A = x[0] ? lineById(x[0]) : null;
    if (A && A.client !== e.cl && !x[5]){ var own = ligneDe(e.cl, A.lot, A.lib, A.size); if (own && own.client === e.cl){ A = own; x[0] = own.id; } }   /* tout repasse d'abord par ALLOGA */
    var N = A && A.client === e.cl && !x[5] ? partenaire(A) : null;
    if (!N){ out.push(x); return; }
    if (!(A.id in pris)) pris[A.id] = commandePrise(A.lot, A.client, A.id, c.id);
    var place = Math.max(0, qteCmd(A) - pris[A.id]), a = Math.min(x[1], place), n = x[1] - a;
    pris[A.id] += a;
    if (a > 0){ x[1] = a; out.push(x); }
    if (n > 0) out.push([N.id, n, N.lot, N.lib, N.size]);
  });
  c.it = out;
}
function enregistrerCartonExport(e, c){
  repartirDepassement(e, c);
  var anc = anciensDe(c.id), nm = mvtsCarton(e, c, anc);
  nm = remplirAmont(e, c, nm, anc).concat(nm);
  checkMoves(nm, anc);
  S.moves = S.moves.filter(function(m){ return !anc[m.id]; }).concat(nm);
  var i = e.cartons.findIndex(function(x){ return x.id === c.id; });
  if (i >= 0) e.cartons[i] = c; else e.cartons.push(c);
}
/* ---------- numéros de cartons ----------
   Un numéro peut rester libre (carton supprimé « en gardant les numéros ») : il est signalé sur la fiche de
   l'export et le prochain carton créé le reprend. « Renuméroter » remet 1, 2, 3… sans trou. */
function numerosManquants(e){ var pris = {}, mx = 0, o = []; e.cartons.forEach(function(c){ pris[c.n] = 1; if (c.n > mx) mx = c.n; }); for (var i = 1; i < mx; i++) if (!pris[i]) o.push(i); return o; }
/* packagings (10/12/2026) : hors commande, par référence du stock (catégorie « Packaging »), quantités libres par carton.
   c.pks = {réf : packs} ; ancien c.pk (sans référence) = « PACKAGING ». Ni commandes, ni production, ni stock touchés. */
function refsPackaging(){
  var M = S.mat || {};
  return Object.keys(M).filter(function(r){ return M[r] && M[r][1] === "Packaging" && (typeof stkActif !== "function" || stkActif(r)); })
    .map(function(r){ return {ref:r, des:String(M[r][0] || r)}; }).sort(function(a, b){ return a.des < b.des ? -1 : 1; });
}
function nomPack(ref){ var m = (S.mat || {})[ref]; return ref === "PACKAGING" || !m ? "PACKAGING" : String(m[0] || ref); }
function packsDe(c){ var o = []; if (+c.pk) o.push(["PACKAGING", +c.pk]); Object.keys(c.pks || {}).forEach(function(r){ if (+c.pks[r] > 0) o.push([r, +c.pks[r]]); }); return o; }
/* packagings : sur la liste de colisage, les fiches cartons, la base NiceLabel et la facture (10/12/2026) ; ailleurs
   (liste total, récapitulatif) on les retire, et un carton qui n'a que des packs n'y apparaît pas */
function sansPacks(colis){ return colis.map(function(c){ return Object.assign({}, c, {items:c.items.filter(function(x){ return !x.pack; })}); }).filter(function(c){ return c.items.length; }); }
function nbPacks(c){ return packsDe(c).reduce(function(s, x){ return s + x[1]; }, 0); }
/* insertion d'un carton (10/12/2026) : les cartons N°n et suivants passent à +1 (notes des mouvements mises à jour) */
function decalerCartons(e, n){ e.cartons.slice().sort(function(a, b){ return b.n - a.n; }).forEach(function(x){ if (x.n >= n){ x.n++; noterNumero(e, x); } }); }
function numeroLibre(e){ var pris = {}, i = 1; e.cartons.forEach(function(c){ pris[c.n] = 1; }); while (pris[i]) i++; return i; }
function noterNumero(e, x){ S.moves.forEach(function(m){ if (m.ct === x.id) m.note = (m.stage === "ctl" ? "Contrôle (auto) · export N°" + e.n + " carton N°" : "Export N°" + e.n + " · carton N°") + x.n; }); }
function renumeroterCartons(e){ e.cartons.slice().sort(function(a, b){ return a.n - b.n; }).forEach(function(x, i){ if (x.n !== i + 1){ x.n = i + 1; noterNumero(e, x); } }); }
/* garder = true : les autres cartons gardent leur numéro (celui du carton supprimé reste libre) */
function supprimerCartonExport(e, id, garder){
  var c = e.cartons.filter(function(x){ return x.id === id; })[0]; if (!c) return;
  var anc = anciensDe(id); checkMoves([], anc);
  S.moves = S.moves.filter(function(m){ return !anc[m.id]; });
  e.cartons = e.cartons.filter(function(x){ return x.id !== id; });
  if (!garder) e.cartons.forEach(function(x){ if (x.n > c.n){ x.n--; noterNumero(e, x); } });
  /* ALLOGA : de la place libérée dans la commande → les dépassements comptés sur NEOLYS repassent sur ALLOGA */
  if (cdeLimitee(e.cl) && e.st !== "fini") e.cartons.slice().forEach(function(x){ if (x.it.some(function(y){ var l = y[0] ? lineById(y[0]) : null; return l && l.client !== e.cl && !y[5]; })) enregistrerCartonExport(e, x); });
}
/* petite fenêtre de choix (plusieurs réponses possibles, ce que confirm() ne permet pas) */
function choixCarton(titre, texte, boutons){
  var fond = el("div", {class:"xp-choix"}), boite = el("div", {class:"xp-choix-b"}, el("h3", {text:titre}), el("p", {class:"mut", text:texte}));
  function fermer(){ if (fond.parentNode) fond.parentNode.removeChild(fond); }
  boutons.forEach(function(b){ boite.appendChild(el("button", {class:"btn" + (b.sec ? " sec" : ""), style:b.rouge ? "color:#b42318" : "", "data-choix":b.cle, onclick:function(){ fermer(); if (b.fn) b.fn(); }}, el("b", {text:b.titre}), b.aide ? el("span", {text:b.aide}) : null)); });
  fond.addEventListener("click", function(ev){ if (ev.target === fond) fermer(); });
  fond.appendChild(boite); document.body.appendChild(fond);
}
function validerExport(e){
  if (!e.cartons.length) throw new Error("L'export n'a aucun carton.");
  var nm = [];
  e.cartons.forEach(function(c){
    c.it.forEach(function(x){ if (!x[1] || !x[0] || !lineById(x[0])) return;
    nm.push({id:nid("M"), date:e.d, lineId:x[0], stage:"exp", qty:x[1], nc:0, note:"Expédié · export N°" + e.n + " · carton N°" + c.n, ct:e.id}); }); });
  nm = completerEmballage(e, nm).concat(nm);
  checkMoves(nm, anciensDe(e.id));
  S.moves = S.moves.filter(function(m){ return m.ct !== e.id; }).concat(nm);
  e.st = "fini"; e.dv = today();
  if (typeof douaneAValider === "function") douaneAValider(e);   /* fiche de consommation douane figée à la validation (23/12/2026) */
}
/* Validation sans blocage (12/12/2026, demande de l'utilisateur) : des pièces bien présentes dans les cartons mais
   que le suivi ne compte plus « emballées » (ex. reliquat d'un lot précédent déjà soldé, export du 21/11 au-delà
   de la commande) ne bloquent plus la validation. Ce qui manque est ajouté : « Emballage (auto) », et au besoin
   « Contrôle (auto) » et les étapes d'avant, rattachés à l'export (retirés si on le rouvre). */
function completerEmballage(e, nm){
  var anc = anciensDe(e.id), t = {}, n = {}, ids = {}, out = [];
  function add(m){ var a = t[m.lineId] = t[m.lineId] || {}, b = n[m.lineId] = n[m.lineId] || {}; a[m.stage] = (a[m.stage] || 0) + (m.qty || 0); b[m.stage] = (b[m.stage] || 0) + (m.nc || 0); }
  S.moves.forEach(function(m){ if (!anc[m.id]) add(m); }); nm.forEach(function(m){ add(m); ids[m.lineId] = 1; });
  Object.keys(ids).forEach(function(id){
    var a = t[id] || {}, b = n[id] || {}, manqueEmb = (a.exp || 0) + (b.exp || 0) - (a.emb || 0);
    if (manqueEmb > 0){ out.push({id:nid("M"), date:e.d, lineId:id, stage:"emb", qty:manqueEmb, nc:0, note:"Emballage (auto) · validation de l'export N°" + e.n, ct:e.id}); a.emb = (a.emb || 0) + manqueEmb; }
    var manqueCtl = (a.emb || 0) + (b.emb || 0) - (a.ctl || 0);
    if (manqueEmb > 0 && manqueCtl > 0) out.push({id:nid("M"), date:e.d, lineId:id, stage:"ctl", qty:manqueCtl, nc:0, note:"Contrôle (auto) · validation de l'export N°" + e.n, ct:e.id});
  });
  if (!out.length) return out;
  return remplirAmont(e, {n:"(validation)"}, out, anc).concat(out);
}
function rouvrirExport(e){ var anc = anciensDe(e.id); checkMoves([], anc); S.moves = S.moves.filter(function(m){ return !anc[m.id]; }); e.st = "cours"; e.dv = ""; }
/* supprimer un export, même validé : ses mouvements (contrôle, emballage, prêt, expédié) sont retirés du suivi */
function supprimerExport(e){
  var anc = anciensDe(e.id); e.cartons.forEach(function(c){ var a = anciensDe(c.id); Object.keys(a).forEach(function(k){ anc[k] = 1; }); });
  checkMoves([], anc); S.moves = S.moves.filter(function(m){ return !anc[m.id]; });
  S.exports = EX().filter(function(x){ return x.id !== e.id; });
}

/* mouvements d'un carton d'export qui n'existe plus (ex. carton enregistré deux fois depuis deux écrans) :
   ses pièces resteraient comptées « emballées » ; on les signale avec un bouton pour les retirer */
function mvtsOrphelins(){
  var ids = {}; EX().forEach(function(e){ ids[e.id] = 1; e.cartons.forEach(function(c){ ids[c.id] = 1; }); });
  return S.moves.filter(function(m){ return m.ct && /^X/.test(m.ct) && !ids[m.ct]; });
}
/* cartons disparus : regroupe les mouvements par carton (numéro et export lus dans la note du mouvement) */
function cartonsDisparus(){
  var par = {};
  mvtsOrphelins().forEach(function(m){
    var g = par[m.ct] || (par[m.ct] = {ct:m.ct, n:0, exN:0, q:0, it:{}, mvts:[]}); g.mvts.push(m);
    var a = /carton N°(\d+)/.exec(m.note || ""), x = /export N°(\d+)/i.exec(m.note || ""); if (a) g.n = +a[1]; if (x) g.exN = +x[1];
    if (m.stage === "emb"){ g.q += m.qty || 0; g.it[m.lineId] = (g.it[m.lineId] || 0) + (m.qty || 0); } });
  return Object.keys(par).map(function(k){ var g = par[k];
    g.lignes = Object.keys(g.it).filter(function(id){ return g.it[id]; }).map(function(id){ var l = lineById(id); return {id:id, q:g.it[id], l:l}; });
    g.export = EX().filter(function(e){ return e.n === g.exN && e.st !== "fini"; })[0] || null;
    return g; });
}
/* remet le carton dans son export, avec les pièces déjà comptées (les mouvements ne changent pas) */
function recreerCartonDisparu(g){
  var e = g.export; if (!e) return false;
  var n = g.n && !e.cartons.some(function(c){ return c.n === g.n; }) ? g.n : numeroLibre(e);
  var c = {id:g.ct, n:n, kg:null, com:"", it:g.lignes.filter(function(x){ return x.l; }).map(function(x){ return [x.id, x.q, x.l.lot, x.l.lib, x.l.size]; })};
  if (!c.it.length) return false;
  e.cartons.push(c); if (n !== g.n) noterNumero(e, c);
  return n;
}
function alerteOrphelins(v){
  var G = cartonsDisparus(); if (!G.length) return;
  G.forEach(function(g){
    var nom = "Carton" + (g.n ? " N°" + g.n : "") + (g.exN ? " de l'export N°" + g.exN : "");
    var b = el("div", {class:"msg err xp-disparu", style:"margin:0 0 10px"},
      el("b", {text:"⚠ " + nom + " : il n'existe plus, mais ses " + fmt(g.q) + " pièce(s) restent comptées comme emballées."}),
      el("div", {style:"margin:4px 0 0", text:"Pièces concernées :"}));
    var ul = el("ul", {style:"margin:2px 0 6px 18px;padding:0"});
    g.lignes.forEach(function(x){ ul.appendChild(el("li", {text:(x.l ? nomDoc(x.l.lib) + " · taille " + x.l.size + " · commande " + x.l.lot : "ligne supprimée") + " : " + fmt(x.q) + " pièce(s)"})); });
    b.appendChild(ul);
    b.appendChild(el("div", {style:"font-size:13px", text:"Tant que ce n'est pas corrigé, ces pièces ne sont plus proposées pour d'autres cartons et l'état de commande les compte comme emballées."}));
    var acts = el("div", {class:"actions", style:"margin:8px 0 0"});
    if (g.export && g.lignes.some(function(x){ return x.l; })) acts.appendChild(el("button", {class:"btn small", "data-disparu":"recreer", text:"Remettre le carton" + (g.n ? " N°" + g.n : "") + " dans l'export", title:"Le carton revient dans l'export N°" + g.exN + " avec ces pièces", onclick:function(){
      var n; var ok = commit(function(){ n = recreerCartonDisparu(g); }); if (ok) toast(n ? "Carton N°" + n + " remis dans l'export N°" + g.exN : "Carton impossible à remettre");
    }}));
    acts.appendChild(el("button", {class:"btn small sec", "data-disparu":"retirer", text:"Libérer ces pièces", title:"Les pièces redeviennent disponibles pour d'autres cartons", onclick:function(){
      if (!confirm("Libérer les " + fmt(g.q) + " pièce(s) du " + nom.toLowerCase() + " ?\nElles ne seront plus comptées comme emballées et redeviendront disponibles.")) return;
      var ok = commit(function(){ var anc = {}; g.mvts.forEach(function(m){ anc[m.id] = 1; }); checkMoves([], anc); S.moves = S.moves.filter(function(m){ return !anc[m.id]; }); });
      if (ok) toast("Pièces libérées");
    }}));
    b.appendChild(acts); v.appendChild(b);
  });
}

/* ---------- vues ---------- */
window.vExports = function(v){
  poserCss(); sxFermer();
  alerteOrphelins(v);
  ui.xp = ui.xp || {};
  var e = ui.xp.id ? exportDe(ui.xp.id) : null;
  if (ui.xp.id && !e) ui.xp = {};
  if (ui.xp.nouveau || ui.xp.modif) return formExport(v, ui.xp.modif ? e : null);
  if (e && ui.xp.carton) return editeurCarton(v, e);
  if (e) return ficheExport(v, e);
  listeExports(v);
};
function trierExports(L){ return L.slice().sort(function(a, b){ return (b.d || "").localeCompare(a.d || "") || b.n - a.n; }); }
function listeExports(v){
  var tous = EX(), L = trierExports(tous.filter(function(e){ return e.st !== "fini"; })), nFini = tous.length - L.length;
  v.appendChild(el("div", {class:"card"},
    el("div", {class:"xp-head"}, el("div", null, el("h2", {style:"margin:0", text:"Exports en cours"}), el("div", {class:"mut", text:L.length + " en cours" + (nFini ? " · " + nFini + " expédié(s) dans l'Archive" : "")})),
      el("button", {class:"btn", text:"+ Nouvel export", onclick:function(){ ui.xp = {nouveau:true}; render(); }}))));
  if (nFini) v.appendChild(el("div", {class:"sx-tout", style:"margin-bottom:12px"}, el("div", {style:"font-weight:700", text:"📦 " + nFini + " export(s) validé(s) (expédiés) : ils sont dans l'Archive, avec tous leurs détails et documents."}),
    el("button", {class:"btn small sec", style:"margin-top:6px", text:"Voir les exports expédiés", onclick:function(){ ui.tab = "arch"; ui.amodeX = "exp"; ui.xpa = {}; render(); }})));
  if (!L.length && nFini){ v.appendChild(el("div", {class:"card"}, el("div", {class:"xp-vide", text:"Aucun export en cours. Touchez « + Nouvel export » pour en préparer un."}))); return; }
  if (!L.length){ v.appendChild(el("div", {class:"card"}, el("div", {class:"xp-vide", text:"Aucun export pour l'instant. Touchez « + Nouvel export » : date, nature (NEOLYS ou ALLOGA), puis les cartons."}))); return; }
  v.appendChild(grilleExports(L, false));
}
/* cartes des exports (Exports en cours, ou Archive) */
function grilleExports(L, arch){
  var grille = el("div", {class:"xp-list"});
  L.forEach(function(e){
    var ouvrir = function(){ if (arch){ ui.xpa = {id:e.id}; } else ui.xp = {id:e.id}; render(); }, fini = e.st === "fini", pds = 0; e.cartons.forEach(function(c){ pds += poidsDe(e, c); });
    grille.appendChild(el("div", {class:"xp-li " + (fini ? "fini" : "cours"), role:"button", tabindex:"0", onclick:ouvrir},
      el("div", {class:"xp-li-h"}, el("span", {class:"xp-li-n", text:"Export N°" + e.n}), el("span", {class:"xp-et " + (fini ? "fini" : "cours"), text:fini ? "FINI" : "EN COURS"})),
      el("div", {class:"xp-li-d"}, el("b", {text:e.nat || e.cl}), " · " + dmyL(e.d) + (fini && e.dv ? " · validé le " + dmyL(e.dv) : "")),
      el("div", {class:"xp-li-c", text:"Commandes : " + (lotsExport(e).join(", ") || "—")}),
      el("div", {class:"xp-li-s"}, el("span", null, el("b", {text:String(e.cartons.length)}), " carton(s)"), el("span", null, el("b", {text:fmt(qteExport(e))}), " pièces"), el("span", null, el("b", {text:fmtKg(pds)}), " kg")),
      e.com ? el("div", {class:"xp-li-com", text:"💬 " + e.com}) : null,
      el("button", {class:"btn small sec", text:"Ouvrir", onclick:function(ev){ ev.stopPropagation(); ouvrir(); }})));
  });
  return grille;
}
/* Archive : exports validés (expédiés), avec tous les détails et documents */
window.vExportsArchive = function(v){
  poserCss();
  ui.xpa = ui.xpa || {};
  var e = ui.xpa.id ? exportDe(ui.xpa.id) : null;
  if (e && e.st === "fini") return ficheExport(v, e, true);
  ui.xpa = {};
  var L = trierExports(EX().filter(function(x){ return x.st === "fini"; }));
  if (!L.length){ v.appendChild(el("div", {class:"card"}, el("h2", {text:"Aucun export expédié"}), el("p", {class:"mut", text:"Un export validé (« Valider l'export (Fini) ») arrive ici, avec ses cartons, ses quantités et ses documents."}))); return; }
  var q = 0; L.forEach(function(x){ q += qteExport(x); });
  v.appendChild(el("div", {class:"card"}, el("h2", {style:"margin:0", text:"Exports expédiés (" + L.length + ")"}), el("div", {class:"mut", text:fmt(q) + " pièces expédiées au total"})));
  v.appendChild(grilleExports(L, true));
};
function formExport(v, e){
  var cls = clientsPossibles(), cl = e ? e.cl : (cls.indexOf("NEOLYS") >= 0 ? "NEOLYS" : cls[0]);
  var dI = el("input", {type:"date", value:e ? e.d : today()});
  var dest = el("textarea", {rows:"5"}); dest.value = destTexte(e && e.dest ? e.dest : destDefaut(cl));
  var nI = e ? el("input", {type:"number", min:"1", inputmode:"numeric", value:String(e.n)}) : null;
  var com = el("textarea", {rows:"3", placeholder:"Ex. transporteur, remarque pour le client, palette…"}); com.value = e ? e.com || "" : "";
  var seg = el("div", {class:"seg"});
  function dessinerSeg(){ seg.innerHTML = ""; cls.forEach(function(c){ seg.appendChild(el("button", {class:c === cl ? "on" : "", text:c, onclick:function(){
    if (e && e.cartons.length && c !== e.cl){ toast("L'export a déjà des cartons : la nature ne peut plus changer (créez un nouvel export)."); return; }
    var defAvant = destTexte(destDefaut(cl)); cl = c; if (dest.value.trim() === defAvant.trim()) dest.value = destTexte(destDefaut(cl)); dessinerSeg(); }})); }); }
  dessinerSeg();
  v.appendChild(el("div", {class:"card"}, el("h2", {text:e ? "Modifier les informations de l'export N°" + e.n : "Nouvel export"}),
    el("div", {class:"xp-form"},
      nI ? el("label", null, "N° de l'export", nI) : null,
      el("label", null, "Date d'export", dI),
      el("label", null, "Nature (destination)", seg),
      el("label", {style:"grid-column:1/-1"}, "Destinataire (repris sur les fiches cartons et la liste de colisage)", dest),
      el("label", {style:"grid-column:1/-1"}, "Commentaire (pour vous, n'apparaît pas sur les documents)", com)),
    el("div", {class:"actions", style:"margin-top:12px"},
      el("button", {class:"btn", text:e ? "✔ Enregistrer" : "✔ Créer l'export et ajouter les cartons", onclick:function(){
        if (!dI.value){ toast("Choisissez la date d'export."); return; }
        var nN = nI ? parseInt(nI.value, 10) : 0;
        if (nI && !(nN > 0)){ toast("Écrivez le N° de l'export."); return; }
        if (nI && EX().some(function(x){ return x !== e && x.n === nN; })){ toast("Le N° " + nN + " est déjà pris par un autre export."); return; }
        var d = destDepuisTexte(dest.value), def = destDefaut(cl), memeDest = destTexte(d) === destTexte(def);
        var id = e ? e.id : nid("X");
        var ok = commit(function(){
          if (e){
            e.d = dI.value; e.cl = cl; e.nat = cl; e.dest = memeDest ? null : d; e.com = com.value.trim(); e.n = nN;
            /* date et libellé des mouvements : ceux de l'export */
            var ids = {}; e.cartons.forEach(function(c){ ids[c.id] = 1; }); ids[e.id] = 1;
            S.moves.forEach(function(m){ if (ids[m.ct]){ m.date = e.d; m.note = String(m.note || "").replace(/([Ee]xport N°)\d+/, "$1" + e.n); } });
          } else {
            var n = 0; EX().forEach(function(x){ if (x.n > n) n = x.n; });
            EX().push({id:id, n:n + 1, d:dI.value, cl:cl, nat:cl, dest:memeDest ? null : d, st:"cours", dv:"", com:com.value.trim(), cartons:[]});
          }
          var ra = e && ui.xp.retourArch && e.st === "fini";
          ui.xp = e ? (ra ? {} : {id:id}) : {id:id, carton:{nouveau:true}};
          if (ra){ ui.tab = "arch"; ui.amodeX = "exp"; ui.xpa = {id:id}; }
        });
        if (ok && !e) toast("Export créé : ajoutez le premier carton.");
      }}),
      el("button", {class:"btn sec", text:"Annuler", onclick:function(){ if (e && ui.xp.retourArch && e.st === "fini"){ ui.tab = "arch"; ui.amodeX = "exp"; ui.xpa = {id:e.id}; ui.xp = {}; } else ui.xp = e ? {id:e.id} : {}; render(); }}))));
}
function resumeCarton(c){
  var par = {}, ordre = [];
  c.it.forEach(function(x){ var i = infoItem(x), k = i.lib + "|" + i.lot + "|" + (i.sp || (cdeLimitee(ui.xpCl) ? "" : i.src) || "");   /* ALLOGA : la part NEOLYS (dépassement) avec le reste */ if (!par[k]){ par[k] = {i:i, t:[]}; ordre.push(k); } var ts = par[k].t.filter(function(y){ return y[0] === i.size; })[0]; if (ts) ts[1] += x[1]; else par[k].t.push([i.size, x[1]]); });
  return ordre.map(function(k){ var p = par[k], i = p.i; p.t.sort(function(a, b){ return sizeIdx(a[0]) - sizeIdx(b[0]); });
    return el("div", {class:"xp-rl"}, el("div", {class:"xp-rl-n"}, el("b", {text:nomDoc(i.lib)}), i.sp ? el("span", {class:"xp-tag sp", text:i.sp}) : null, el("span", {class:"xp-tag" + (!i.l ? " libre" : ""), text:i.lot + (!i.l ? " · non enregistrée" : !i.sp && i.src !== ui.xpCl && !cdeLimitee(ui.xpCl) ? " · surplus " + i.src : "")})),
      el("div", {class:"xp-pills"}, p.t.map(function(t){ return el("span", {class:"xp-pill"}, t[0] + " ", el("b", {text:String(t[1])})); }))); });
}
function ficheExport(v, e, arch){
  var fini = e.st === "fini", q = qteExport(e), pds = 0; e.cartons.forEach(function(c){ pds += poidsDe(e, c); });
  ui.xpCl = e.cl;
  var dest = e.dest || destDefaut(e.cl);
  v.appendChild(el("button", {class:"btn small sec", style:"margin-bottom:10px", text:arch ? "← Exports expédiés" : "← Exports en cours", onclick:function(){ if (arch) ui.xpa = {}; else ui.xp = {}; render(); }}));
  var head = el("div", {class:"card xp-fh"},
    el("div", {class:"xp-head"},
      el("div", null, el("h2", {style:"margin:0", text:"Export N°" + e.n + " · " + (e.nat || e.cl)}),
        el("div", {class:"xp-meta"}, el("span", null, "Date d'export : ", el("b", {text:dmyL(e.d)})), el("span", null, "Destinataire : ", el("b", {text:dest.nom})),
          el("span", null, "Commandes : ", el("b", {text:lotsExport(e).join(", ") || "—"})))),
      el("span", {class:"xp-et " + (fini ? "fini" : "cours"), text:fini ? "FINI · expédié" + (e.dv ? " (validé le " + dmyL(e.dv) + ")" : "") : "EN COURS"})),
    el("div", {class:"xp-kpi"},
      el("div", null, el("b", {text:String(e.cartons.length)}), el("span", {text:"carton(s)"})),
      el("div", null, el("b", {text:fmt(q)}), el("span", {text:"pièces"})),
      el("div", null, el("b", {text:fmtKg(pds) + " kg"}), el("span", {text:"poids brut"}))),
    e.com ? el("div", {class:"xp-com-box", text:"💬 " + e.com}) : null);
  var acts = el("div", {class:"actions", style:"margin:12px 0 0"});
  if (!fini) acts.appendChild(el("button", {class:"btn", text:"+ Ajouter un carton", onclick:function(){ ui.xp = {id:e.id, carton:{nouveau:true}}; render(); }}));
  /* facture TEK-TREND préparée à partir des cartons de l'export (module Facturation) */
  if (typeof HOST !== "undefined" && HOST && typeof HOST.facturerExport === "function" && VUE !== "gadh" && e.cartons.length)
    acts.appendChild(el("button", {class:"btn sec", "data-xp":"facture", text:"🧾 Facture", title:"Prépare la facture à partir des cartons de cet export (modifiable ensuite)", onclick:function(){ facturerExport(e); }}));
  acts.appendChild(el("button", {class:"btn sec", text:"✏️ Modifier les informations", title:"N°, date, nature, destinataire, commentaire", onclick:function(){ ui.tab = "exp"; ui.xp = {id:e.id, modif:true, retourArch:!!arch}; render(); }}));
  head.appendChild(acts);
  v.appendChild(head);
  var ar = aRattacher(e), libres = 0; e.cartons.forEach(function(c){ c.it.forEach(function(x){ if (!(x[0] && lineById(x[0]))) libres += x[1]; }); });
  if (ar) v.appendChild(el("div", {class:"sx-tout", style:"margin-bottom:12px"},
    el("div", {style:"font-weight:700", text:fmt(ar) + " pièce(s) concernent des commandes maintenant enregistrées."}),
    el("div", {class:"mut", style:"margin:4px 0 8px", text:"Rattachez-les pour qu'elles comptent dans le suivi de ces commandes (emballées" + (fini ? ", expédiées" : "") + ")."}),
    el("button", {class:"btn", text:"Rattacher aux commandes", onclick:function(){ commit(function(){ rattacher(e); }, "Pièces rattachées aux commandes"); }})));
  else if (libres) v.appendChild(el("div", {class:"msg", style:"margin:0 0 12px", text:fmt(libres) + " pièce(s) sur des commandes pas encore enregistrées : elles figurent sur les documents ; elles seront rattachées au suivi quand la commande sera enregistrée."}));
  var manq = numerosManquants(e);
  if (manq.length){
    var bm = el("div", {class:"xp-manq", "data-manq":manq.join(",")}, el("b", {text:(manq.length > 1 ? "Numéros de carton manquants : " : "Numéro de carton manquant : ") + manq.map(function(n){ return "N°" + n; }).join(", ")}),
      el("div", {style:"font-size:13px;margin-top:2px", text:fini ? "Rouvrez l'export pour corriger." : "Créez le carton manquant, ou renumérotez tous les cartons pour supprimer le trou."}));
    if (!fini){ var am = el("div", {class:"actions"});
      manq.slice(0, 4).forEach(function(n){ am.appendChild(el("button", {class:"btn small", text:"+ Créer le carton N°" + n, onclick:function(){ ui.xp = {id:e.id, carton:{nouveau:true, n:n}}; render(); }})); });
      am.appendChild(el("button", {class:"btn small sec", text:"Renuméroter sans trou", onclick:function(){ if (confirm("Renuméroter les cartons de 1 à " + e.cartons.length + " ?\nLes fiches cartons déjà imprimées ne correspondront plus.")) commit(function(){ renumeroterCartons(e); }, "Cartons renumérotés"); }}));
      bm.appendChild(am); }
    v.appendChild(bm);
  }
  /* cartons : contenu, poids et commentaire (modifiables à tout moment) */
  var cc = el("div", {class:"card"}, el("h2", {text:"Cartons"}));
  if (!e.cartons.length) cc.appendChild(el("div", {class:"xp-vide", text:"Pas encore de carton. Touchez « + Ajouter un carton »."}));
  /* 21/11/2026 : liste des cartons repliée par défaut (un lien pour l'afficher), pour ne pas avoir à tout parcourir */
  var ouv = ui.xpCartons || (ui.xpCartons = {}), nbC = e.cartons.length, ouvert = !!ouv[e.id];
  if (nbC){ var totP = e.cartons.reduce(function(t, c){ return t + qteCarton(c); }, 0);
    cc.appendChild(el("a", {href:"#", class:"xp-lien-cartons", "data-xp-cartons":"1", style:"display:inline-block;margin:2px 0 8px;font-weight:700;font-size:15px;color:var(--accent, #2563eb);text-decoration:none",
      text:(ouvert ? "▾ Masquer les " : "▸ Afficher les ") + nbC + " carton(s) · " + fmt(totP) + " pcs · " + fmtKg(poidsTotal(colisExport(e))) + " kg",
      onclick:function(ev){ ev.preventDefault(); ouv[e.id] = !ouvert; render(); }})); }
  var lst = el("div", {class:"xp-cartons"});
  if (nbC && !ouvert) lst.style.display = "none";
  e.cartons.slice().sort(function(a, b){ return a.n - b.n; }).forEach(function(c){
    var qc = qteCarton(c);
    var b = el("div", {class:"xp-carton"},
      el("div", {class:"t"}, el("span", {class:"num", text:"📦 Carton N°" + c.n}), el("span", {class:"xp-cq", text:(qc ? fmt(qc) + " pcs · " : "") + (nbPacks(c) ? fmt(nbPacks(c)) + " packs · " : "") + fmtKg(poidsDe(e, c)) + " kg"})));
    resumeCarton(c).forEach(function(x){ b.appendChild(x); });
    var kgIn = el("input", {type:"number", step:"0.1", min:"0", inputmode:"decimal", class:"xp-kg", value:aPoidsSaisi(c) ? String(c.kg) : "", placeholder:String(poidsAuto(qc, c.it)), title:"Vide = automatique (90 pièces : 18 kg ; sinon 12 kg ; exosquelette : 8 kg pour 6 pièces)"});
    kgIn.addEventListener("change", function(){ commit(function(){ c.kg = lireKg(kgIn.value); }, "Poids du carton N°" + c.n + " : " + fmtKg(poidsDe(e, c)) + " kg"); });
    var comIn = el("input", {type:"text", class:"xp-cin", value:c.com || "", placeholder:"Commentaire (facultatif)"});
    comIn.addEventListener("change", function(){ commit(function(){ c.com = comIn.value.trim(); }, "Commentaire du carton N°" + c.n + " enregistré"); });
    b.appendChild(el("div", {class:"xp-cedit"}, el("label", null, "Poids (kg)", kgIn), el("label", {class:"lg2"}, "Commentaire", comIn)));
    if (!fini) b.appendChild(el("div", {class:"actions", style:"margin:8px 0 0"},
      el("button", {class:"btn small sec", text:"Modifier", onclick:function(){ ui.xp = {id:e.id, carton:{id:c.id}}; render(); }}),
      el("button", {class:"btn small sec", "data-inserer":String(c.n), text:"➕ Insérer après", title:"Nouveau carton N°" + (c.n + 1) + " : les cartons suivants sont renumérotés (+1)", onclick:function(){ ui.xp = {id:e.id, carton:{nouveau:true, n:c.n + 1, inserer:true}}; render(); }}),
      el("button", {class:"btn small sec", text:"Refaire le même", title:"Nouveau carton avec le même contenu", onclick:function(){ ui.xp = {id:e.id, carton:{nouveau:true, depuis:c.id}}; render(); }}),
      el("button", {class:"btn small sec", style:"color:#b42318", text:"Supprimer", onclick:function(){
        var dernier = !e.cartons.some(function(x){ return x.n > c.n; });
        if (dernier){ if (confirm("Supprimer le carton N°" + c.n + " ?")) commit(function(){ supprimerCartonExport(e, c.id); }, "Carton supprimé"); return; }
        choixCarton("Supprimer le carton N°" + c.n, "Ses pièces redeviennent disponibles. Que faire des numéros des cartons suivants ?", [
          {cle:"renumeroter", titre:"Supprimer et renuméroter", aide:"Les cartons suivants reculent d'un numéro : aucun trou.", fn:function(){ commit(function(){ supprimerCartonExport(e, c.id); }, "Carton supprimé, cartons renumérotés"); }},
          {cle:"garder", sec:true, titre:"Supprimer et garder les numéros", aide:"Le N°" + c.n + " reste libre : à recréer ensuite (carton déjà étiqueté, par exemple).", fn:function(){ commit(function(){ supprimerCartonExport(e, c.id, true); }, "Carton supprimé — le N°" + c.n + " reste à recréer"); }},
          {cle:"annuler", sec:true, titre:"Annuler"}]);
      }})));
    lst.appendChild(b);
  });
  cc.appendChild(lst);
  if (e.cartons.length) cc.appendChild(el("div", {class:"mut", style:"font-size:12.5px;margin-top:4px", text:"Poids vide = automatique : 18 kg pour un carton de 90 pièces, sinon 12 kg ; exosquelette : 8 kg pour un carton de 6 pièces."}));
  v.appendChild(cc);
  /* documents */
  if (e.cartons.length) v.appendChild(docsCard(e));
  /* validation */
  var vc = el("div", {class:"card"});
  if (!fini){
    vc.appendChild(el("h2", {text:"Valider l'export"}));
    vc.appendChild(el("p", {class:"mut", style:"margin:0 0 10px", text:"À la validation, les pièces passent en « Expédiée » dans le suivi, chacune sur sa commande. L'export ne peut plus être modifié (sauf en le rouvrant)."}));
    vc.appendChild(el("div", {class:"actions"},
      el("button", {class:"btn", text:"✔ Valider l'export (Fini)", onclick:function(){ confirmerValidation(e); }}),
      el("button", {class:"btn sec", style:"color:#b42318", text:"Supprimer l'export", onclick:function(){ if (!confirm("Supprimer l'export N°" + e.n + " et ses " + e.cartons.length + " carton(s) ? Les pièces redeviennent à emballer.")) return; var ok = commit(function(){ supprimerExport(e); ui.xp = {}; }); if (ok) toast("Export supprimé"); }})));
  } else {
    vc.appendChild(el("h2", {text:"Export validé (archivé)"}));
    vc.appendChild(el("p", {class:"mut", style:"margin:0 0 10px", text:"Les pièces sont expédiées et affectées à leurs commandes. Pour corriger les cartons, rouvrez l'export (il revient dans « Exports en cours »)."}));
    vc.appendChild(el("div", {class:"actions"},
      el("button", {class:"btn sec", text:"Rouvrir l'export", onclick:function(){ if (!confirm("Rouvrir l'export N°" + e.n + " ? Les pièces ne seront plus comptées comme expédiées.")) return; commit(function(){ rouvrirExport(e); ui.tab = "exp"; ui.xp = {id:e.id}; }, "Export rouvert : il est dans « Exports en cours »"); }}),
      el("button", {class:"btn sec", style:"color:#b42318", text:"Supprimer l'export", onclick:function(){ if (!confirm("Supprimer l'export N°" + e.n + " (expédié) et ses " + e.cartons.length + " carton(s) ? Les pièces ne seront plus comptées ni expédiées ni emballées.")) return; var ok = commit(function(){ supprimerExport(e); ui.xpa = {}; ui.xp = {}; }); if (ok) toast("Export supprimé"); }})));
  }
  v.appendChild(vc);
}
/* pièces de l'export, par modèle / libellé / taille / client d'origine, pour la facture */
function piecesFacture(e){
  var par = {}, o = [];
  e.cartons.forEach(function(c){ c.it.forEach(function(y){ if (!y[1]) return; var i = infoItem(y), l = i.l, k = [l ? l.model : "", i.lib, i.size, i.sp || ""].join("|");
    if (!par[k]){ par[k] = {model:l ? l.model : (modelOf(i.lib) || ""), lib:i.lib, size:i.size, client:i.sp || (l ? l.client : ""), qte:0}; o.push(par[k]); }
    par[k].qte += y[1]; }); });
  var pk = 0; e.cartons.forEach(function(c){ pk += nbPacks(c); });
  if (pk) o.push({model:"PACKAGING", lib:"PACKAGING", size:"TU", client:"", qte:pk, pack:true});   /* « Frais PACKAGING », 1 € le pack */
  return o;
}
function demandeFacture(e){
  var kg = 0; e.cartons.forEach(function(c){ kg += poidsDe(e, c) || 0; });
  return {exportId:e.id, n:e.n, d:e.d, nat:e.nat || e.cl, colis:e.cartons.length, poidsBrut:Math.round(kg * 10) / 10, pieces:piecesFacture(e)};
}
/* Facture de l'export, pour l'onglet Documents (aperçu, PDF, Excel) : la facture préparée si elle existe, sinon le calcul
   depuis les cartons — donc disponible avant même que l'export soit validé. Rien n'est enregistré. */
function factureGrid(e){
  if (typeof HOST === "undefined" || !HOST || typeof HOST.apercuFacture !== "function") return null;
  var F = HOST.apercuFacture(demandeFacture(e)); if (!F || !F.lignes.length) return null;
  var g = {cols:[13, 42, 10, 11, 8, 11, 14, 6], rows:[], merges:[], plein:true, landscape:false}, r = 0, L = colName;
  var B = {b:1, sz:10, al:"l"}, N = {sz:10, al:"l"}, T = {b:1, sz:10, al:"c", bd:"m", bg:"EFEFEF"}, V = {b:1, sz:11, al:"c", bd:"m"};
  var etat = F.statut === "emise" ? "" : F.existe ? "BROUILLON" : "APERÇU — facture pas encore créée";
  var soc = [F.societe.raison].concat(F.societe.adresse.slice(0, 1)).concat(F.societe.mf ? ["MF : " + F.societe.mf] : []).concat(F.societe.email ? [F.societe.email] : []).concat(F.societe.adresse.slice(1)).concat(F.societe.tel ? ["Tél : " + F.societe.tel] : []).filter(Boolean);
  gset(g, 0, 3, "Facture N°", T); gset(g, 0, 4, "", T); gmerge(g, 0, 3, 0, 4); gset(g, 0, 5, "Date", T); gset(g, 0, 6, "Client", T); gset(g, 0, 7, "", T); gmerge(g, 0, 6, 0, 7);
  gset(g, 1, 3, F.numero || "BROUILLON", V); gset(g, 1, 4, "", V); gmerge(g, 1, 3, 1, 4); gset(g, 1, 5, dmyL(F.date), V); gset(g, 1, 6, F.codeClient, V); gset(g, 1, 7, "", V); gmerge(g, 1, 6, 1, 7);
  soc.forEach(function(t, i){ gset(g, i, 0, t, i === 0 ? {b:1, sz:11, al:"l"} : B); gmerge(g, i, 0, i, 1); });
  if (etat){ gset(g, 2, 3, etat, {b:1, sz:11, al:"c", fg:"C00000"}); gmerge(g, 2, 3, 2, 7); }
  var rl = 4; F.livraison.forEach(function(t, i){ gset(g, rl + i, 3, t, {b:1, sz:10, al:"l"}); gmerge(g, rl + i, 3, rl + i, 7); });
  r = Math.max(soc.length, rl + F.livraison.length) + 1;
  ["Référence", "Désignation", "Quantité", "P.U. HT", "% REM", "Remise HT", "Montant HT", "TVA"].forEach(function(h, i){ gset(g, r, i, h, T); }); g.rows[r].h = 18; g.sticky = r + 1;
  var tete = r; r++;
  var C = {sz:10, al:"l", bd:"t", wrap:1}, D = {sz:10, al:"r", bd:"t"}, deb = r + 1;
  F.lignes.forEach(function(l){
    var rr = r + 1, des = l.designation.replace(/\s*\n\s*/g, " ");
    gset(g, r, 0, l.ref, C); gset(g, r, 1, des, C); gset(g, r, 2, l.qte, D); gset(g, r, 3, l.pu || "", D); gset(g, r, 4, l.remise || "", D);
    gset(g, r, 5, l.remise ? roundv(l.qte * l.pu * l.remise / 100) : "", D);
    gset(g, r, 6, l.montant, {sz:10, al:"r", bd:"t", b:1}); g.rows[r].cells[6].f = "ROUND(" + L(2) + rr + "*" + L(3) + rr + "*(1-N(" + L(4) + rr + ")/100),2)";
    gset(g, r, 7, 0, {sz:10, al:"c", bd:"t"});
    g.rows[r].h = des.length > 44 ? 26 : 15; r++;
  });
  var fin = r;
  F.note.forEach(function(t, i){ gset(g, r, 0, i === 0 ? (F.refNote || "") : "", C); gset(g, r, 1, t, {sz:9, al:"l", bd:"t", wrap:1}); for (var k = 2; k < 8; k++) gset(g, r, k, "", D); g.rows[r].h = t.length > 46 ? 24 : 13; r++; });
  r++;
  [["Total HT", F.ht, 0], ["Net HT", F.ht, 1], ["Total TVA", "", 0], ["Total TTC", F.ht, 0], ["NET A PAYER", F.ht, 1]].forEach(function(x, i){
    gset(g, r, 4, x[0], {b:x[2], sz:10, al:"l", bd:"t", bg:"EFEFEF"}); gset(g, r, 5, "", {bd:"t", bg:"EFEFEF"}); gmerge(g, r, 4, r, 5);
    gset(g, r, 6, x[1], {b:x[2], sz:10, al:"r", bd:"t"}); gset(g, r, 7, "", {bd:"t"}); gmerge(g, r, 6, r, 7);
    if (x[1] !== "") g.rows[r].cells[6].f = i === 0 ? "SUM(" + L(6) + deb + ":" + L(6) + fin + ")" : L(6) + (r - i + 1);
    g.rows[r].h = 16; r++; });
  r++;
  gset(g, r, 0, "Facture payable le " + dmyL(F.echeance) + " pour la somme de " + fmt(F.ht, 2) + " Euros.", {sz:10, al:"l"}); gmerge(g, r, 0, r, 7); r++;
  if (F.sansPrix){ gset(g, r, 0, "⚠ " + F.sansPrix + " ligne(s) sans prix : à compléter avant d'émettre la facture.", {b:1, sz:10, al:"l", fg:"C00000"}); gmerge(g, r, 0, r, 7); r++; }
  g.facture = {existe:F.existe, statut:F.statut, numero:F.numero, ht:F.ht, sansPrix:F.sansPrix, tete:tete};
  return g;
}
/* Facture automatique et synchronisée (19/11/2026) : à chaque enregistrement du suivi (et à chaque mise à jour reçue
   d'un autre appareil), chaque export en cours a sa facture en brouillon, créée si besoin, remise à jour sur ses
   cartons ; un export validé (« Fini ») met à jour son brouillon une dernière fois. Une facture émise n'est jamais touchée. */
var SYNC_FACT_T = null;
window.synchroFacturesExports = function(){ synchroFacturesExports(); };
function synchroFacturesExports(){
  if (typeof HOST === "undefined" || !HOST || typeof HOST.synchroFactureExport !== "function" || VUE === "gadh") return;
  clearTimeout(SYNC_FACT_T);
  SYNC_FACT_T = setTimeout(function(){
    try { (S.exports || []).forEach(function(e){ if (e && e.st !== "fini") HOST.synchroFactureExport(demandeFacture(e), true); }); }
    catch (x) { console.error(x); }
  }, 400);
}
function facturerExport(e, forcer){
  if (typeof dirty !== "undefined" && dirty){ toast("Enregistrement en cours : réessayez dans un instant."); return; }
  /* la facture se prépare à tout moment (brouillon : voir, modifier, imprimer) ; elle n'est émise et ne compte
     (numéro, chiffre d'affaires, à encaisser) qu'après l'expédition de l'export (validation « Fini ») — 18/11/2026 */
  var r = HOST.facturerExport(demandeFacture(e), !!forcer);
  if (!r){ toast("Facturation indisponible."); return; }
  if (r.existe){
    var x = r.existe[0];
    choixCarton("Facture de l'export N°" + e.n, "Une facture existe déjà pour cet export (" + r.existe.map(function(f){ return f.numero; }).join(", ") + ").", [
      {cle:"ouvrir", titre:"Ouvrir la facture existante", aide:x.statut === "brouillon" ? "Brouillon : encore modifiable." : "Facture émise.", fn:function(){ HOST.ouvrirFacture(x.id); }},
      {cle:"nouvelle", sec:true, titre:"Créer une nouvelle facture", aide:"À partir des cartons actuels de l'export. L'ancienne n'est pas supprimée.", fn:function(){ facturerExport(e, true); }},
      {cle:"annuler", sec:true, titre:"Annuler"}]);
    return;
  }
  if (!r.ok){ toast(r.message || "Facture impossible."); return; }
  HOST.ouvrirFacture(r.id, r);
}
function confirmerValidation(e){
  var par = {}, lots = [];
  e.cartons.forEach(function(c){ c.it.forEach(function(x){ var i = infoItem(x); if (!(i.lot in par)){ par[i.lot] = 0; lots.push(i.lot); } par[i.lot] += x[1]; }); });
  lots.sort();
  ui.pend = {modal:true};
  var box = sxModal();
  box.appendChild(el("div", {class:"sx-cnum", style:"text-align:center", text:"🚚 Export N°" + e.n}));
  var rec = el("div", {class:"sx-cdet"});
  lots.forEach(function(lot){ rec.appendChild(el("div", null, el("span", {text:"Commande " + lot}), el("b", {text:fmt(par[lot]) + " pièce(s)"}))); });
  rec.appendChild(el("div", {class:"tot"}, el("span", {text:e.cartons.length + " carton(s) · " + dmyL(e.d)}), el("b", {text:fmt(qteExport(e)) + " pièces"})));
  box.appendChild(rec);
  box.appendChild(el("button", {class:"sx-go", style:"width:100%", text:"✔ Oui, valider (pièces expédiées)", onclick:function(){ sxClose(); commit(function(){ validerExport(e); try { if (typeof HOST !== "undefined" && HOST && typeof HOST.synchroFactureExport === "function" && VUE !== "gadh") HOST.synchroFactureExport(demandeFacture(e), false, true); } catch(x){} ui.tab = "arch"; ui.amodeX = "exp"; ui.xpa = {id:e.id}; ui.xp = {}; }, "Export N°" + e.n + " validé : pièces expédiées — il est maintenant dans l'Archive"); }}));
  box.appendChild(el("button", {class:"sx-annul", text:"Non, revenir", onclick:sxClose}));
}

/* ---------- éditeur de carton (saisie libre) ----------
   1. N° de commande (lot) : une commande enregistrée, ou un autre N° (commande pas encore inscrite).
   2. Tous les modèles du catalogue (nomenclature), ceux de la commande en premier, puis les exosquelettes
      et les brassières (toujours proposés).
   3. Quantités libres par taille : les chiffres de la commande (commandé, retour GADH, déjà en carton)
      sont affichés pour information ; un dépassement est signalé, jamais bloqué. */
function catalogueModeles(lot, cl){
  var o = [], par = {};
  /* FLÉCHÉS / VESTIAIRES : une ligne à part par modèle (« LIBELLÉ · FLÉCHÉS »), pour l'export choisi */
  function aj(lib, size, dans, sp){ var k = lib + "|" + (sp || ""), m = par[k]; if (!m){ m = par[k] = {lib:lib, sp:sp || "", key:k, sizes:[], dans:false}; o.push(m); } if (size && m.sizes.indexOf(size) < 0) m.sizes.push(size); if (dans) m.dans = true; }
  S.lines.forEach(function(l){ if (l.lot === lot) aj(l.lib, l.size, l.client === cl || (estSpecial(l.client) && cl === (typeof DEST_SPECIAUX === "string" ? DEST_SPECIAUX : "NEOLYS")), estSpecial(l.client) ? l.client : "");   /* FLÉCHÉS / VESTIAIRES en tête sur un export NEOLYS ; proposés plus bas sur ALLOGA */ });
  libList().forEach(function(x){ x.sizes.forEach(function(s){ aj(x.lib, s, false); }); });
  /* exosquelettes et brassières (24/11/2026) : hors nomenclature GADH, ils sont repris de toutes les commandes du suivi
     (avec leurs tailles) ; à défaut, les modèles de base (EXOSQUELETTE taille unique, brassières S à XXL) */
  var hg = {exo:false, bra:false};
  S.lines.forEach(function(l){ if (horsGadh(l)){ aj(l.lib, l.size, false); if (estExo(l)) hg.exo = true; if (estBra(l)) hg.bra = true; } });
  if (!hg.exo) aj("EXOSQUELETTE", "TU", false);
  if (!hg.bra && typeof BRA_COQUES === "object") Object.keys(BRA_COQUES).forEach(function(b){ ["S", "M", "L", "XL", "XXL"].forEach(function(z){ aj(b, z, false); }); });
  o.forEach(function(m){ m.sizes.sort(function(a, b){ return sizeIdx(a) - sizeIdx(b); }); });
  var ordre = libOrder();
  return o.sort(function(a, b){ return (b.dans - a.dans) || ((a.lib in ordre ? ordre[a.lib] : 999) - (b.lib in ordre ? ordre[b.lib] : 999)) || (a.lib < b.lib ? -1 : a.lib > b.lib ? 1 : 0) || (a.sp < b.sp ? -1 : a.sp > b.sp ? 1 : 0); });
}
function editeurCarton(v, e){
  if (e.st === "fini"){ ui.xp = {id:e.id}; return ficheExport(v, e); }
  var C = ui.xp.carton;
  if (!C.etat){
    var src = C.id ? e.cartons.filter(function(x){ return x.id === C.id; })[0] : C.depuis ? e.cartons.filter(function(x){ return x.id === C.depuis; })[0] : null;
    var n = 0; e.cartons.forEach(function(x){ if (x.n > n) n = x.n; });
    var dernier = null; e.cartons.forEach(function(c){ c.it.forEach(function(x){ dernier = infoItem(x).lot; }); });
    C.etat = {it:src ? itemsReunis(e.cl, src.it.map(function(x){ return x.slice(); })) : [], kg:C.id && src && aPoidsSaisi(src) ? String(src.kg) : "", com:C.id && src ? src.com || "" : "", pks:src ? (function(){ var o = {}; packsDe(src).forEach(function(x){ o[x[0]] = String(x[1]); }); return o; })() : {}, n:C.id && src ? src.n : (C.n && (C.inserer || !e.cartons.some(function(x){ return x.n === C.n; })) ? C.n : numeroLibre(e)),
      lot:(src && src.it[0] ? infoItem(src.it[0]).lot : dernier) || sortedUnique(S.lines.map(function(l){ return l.lot; })).pop() || null, tous:false};
  }
  var E = C.etat, saufCt = C.id || null, R = regleColis(e.cl), t1 = !!(R && R.t1), nbC = e.cartons.length + (C.id ? 0 : 1);
  var lotsConnus = sortedUnique(S.lines.map(function(l){ return l.lot; })).reverse();
  function itemDe(lot, lib, size, sp){ return E.it.filter(function(y){ var i = infoItem(y); return i.lot === lot && i.lib === lib && i.size === size && (i.sp || "") === (sp || ""); })[0]; }
  function total(){ var t = 0; E.it.forEach(function(x){ t += x[1]; }); return t; }
  /* bandeau toujours visible : dans quel carton on est */
  var totEl = el("b", {class:"xp-tot", text:fmt(total())});
  /* validation dans le bandeau (30/11/2026) : toujours à portée de main, le nombre de pièces se met à jour en direct */
  var bValH = el("button", {class:"sx-go xp-valh", onclick:function(){ enregistrer(false); }});
  var bSuivH = C.id ? null : el("button", {class:"btn sec xp-valh2", text:"+ suivant", title:"Valider et ouvrir le carton suivant", onclick:function(){ enregistrer(true); }});
  function majValH(){ var t = total(), pk = 0; Object.keys(E.pks || {}).forEach(function(r){ pk += Math.max(0, Math.round(+E.pks[r] || 0)); }); bValH.textContent = "✔ " + (C.id ? "Enregistrer" : "Valider") + (t ? " · " + fmt(t) + " pc" : "") + (pk ? " · " + fmt(pk) + " packs" : ""); bValH.disabled = !t && !pk; if (bSuivH) bSuivH.disabled = !t && !pk; }
  majValH();
  v.appendChild(el("div", {class:"xp-sticky"},
    el("button", {class:"btn small sec", text:"←", title:"Retour à l'export", onclick:function(){ ui.xp = {id:e.id}; render(); }}),
    el("div", {style:"flex:1;min-width:0"}, el("div", {class:"xp-cnum", text:"📦 Carton N°" + E.n + (C.id ? "" : " (nouveau)")}),
      el("div", {class:"mut", style:"font-size:12.5px", text:"Export N°" + e.n + " · " + e.cl + " · " + dmyL(e.d) + " · carton " + E.n + " sur " + Math.max(nbC, E.n)})),
    el("div", {style:"text-align:right"}, totEl, el("div", {class:"mut", style:"font-size:12px", text:"pièces"})),
    el("div", {class:"xp-valbox"}, bValH, bSuivH)));
  /* N° du nouveau carton (10/12/2026) : un numéro déjà pris = carton inséré, les suivants passent à +1 */
  if (!C.id){
    var nI = el("input", {type:"number", min:"1", step:"1", class:"xp-kg", value:String(E.n), "data-num":"1", style:"width:80px"}), nInfo = el("span", {class:"mut", style:"font-size:12.5px"});
    var majN = function(){ var pris = e.cartons.some(function(x){ return x.n === E.n; }); nInfo.textContent = pris ? "Inséré : les cartons N°" + E.n + " et suivants passent à +1." : ""; };
    nI.addEventListener("change", function(){ var v = Math.max(1, Math.round(+nI.value || 1)), mx = 1; e.cartons.forEach(function(x){ if (x.n + 1 > mx) mx = x.n + 1; }); E.n = Math.min(v, mx); nI.value = String(E.n); majN(); });
    majN();
    v.appendChild(el("div", {class:"card", style:"display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:10px 14px"}, el("b", {text:"N° du carton"}), nI, nInfo));
  }
  /* 1. commande (lot) */
  var cc = el("div", {class:"card"}, el("div", {class:"mut", style:"font-weight:700;margin:0 0 6px", text:"Commande (N° de lot)"}));
  var lc = el("div", {class:"xp-cmd"});
  var lotsLibres = lotsExport(e).concat(E.it.map(function(x){ return infoItem(x).lot; })).concat(E.lot ? [E.lot] : []).filter(function(l){ return l && lotsConnus.indexOf(l) < 0; });
  sortedUnique(lotsConnus.concat(lotsLibres)).reverse().forEach(function(lot){ lc.appendChild(el("button", {class:"sx-chip" + (E.lot === lot ? " on" : ""), text:(E.lot === lot ? "✓ " : "") + lot + (lotsConnus.indexOf(lot) < 0 ? " (non enregistrée)" : ""), onclick:function(){ E.lot = lot; render(true); }})); });
  var autre = el("input", {type:"text", placeholder:"Autre N° (ex. PK202612-1)", style:"max-width:200px;text-transform:uppercase"});
  function prendreAutre(){ var t = String(autre.value || "").trim().toUpperCase().replace(/\s+/g, ""); if (!t){ toast("Écrivez le N° de lot."); return; } var lu = lotLu(t); if (!lu){ toast(LOT_AIDE); return; } E.lot = lu; render(true); }
  autre.addEventListener("keydown", function(ev){ if (ev.key === "Enter"){ ev.preventDefault(); prendreAutre(); } });
  lc.appendChild(el("span", {style:"display:inline-flex;gap:6px;align-items:center"}, autre, el("button", {class:"btn small sec", text:"OK", onclick:prendreAutre})));
  cc.appendChild(lc);
  var autresLots = {}; E.it.forEach(function(x){ var i = infoItem(x); if (i.lot !== E.lot) autresLots[i.lot] = (autresLots[i.lot] || 0) + x[1]; });
  Object.keys(autresLots).forEach(function(lot){ cc.appendChild(el("div", {class:"msg", style:"margin:8px 0 0"}, "Ce carton contient aussi " + fmt(autresLots[lot]) + " pièce(s) de la commande " + lot + ". ", el("button", {class:"btn small sec", text:"Voir " + lot, onclick:function(){ E.lot = lot; render(true); }}))); });
  v.appendChild(cc);
  if (!E.lot){ v.appendChild(el("div", {class:"card"}, el("div", {class:"xp-vide", text:"Choisissez la commande (N° de lot)."}))); return; }
  /* 2. tableau : un modèle par ligne, une taille par colonne ; on tape les quantités directement */
  var mods = catalogueModeles(E.lot, e.cl), dansCmd = mods.some(function(m){ return m.dans; });
  var dansCarton = {}; E.it.forEach(function(x){ var i = infoItem(x); if (i.lot === E.lot) dansCarton[i.lib + "|" + (i.sp || "")] = 1; });
  var montres = mods.filter(function(m){ return E.tous || !dansCmd || m.dans || dansCarton[m.key] || horsGadh(m.lib); });   /* exosquelettes et brassières toujours proposés */
  var groupes = [], parG = {};
  montres.forEach(function(m){ var k = m.sizes.every(function(z){ return /^H\d/.test(z); }) ? "H" : (m.sizes.length === 1 && m.sizes[0] === "TU") ? "TU" : "STD";
    var g = parG[k]; if (!g){ g = parG[k] = {k:k, mods:[], tailles:[]}; groupes.push(g); } g.mods.push(m); m.sizes.forEach(function(z){ if (g.tailles.indexOf(z) < 0) g.tailles.push(z); }); });
  groupes.forEach(function(g){ g.tailles.sort(function(a, b){ return sizeIdx(a) - sizeIdx(b); }); });
  groupes.sort(function(a, b){ return ["STD", "H", "TU"].indexOf(a.k) - ["STD", "H", "TU"].indexOf(b.k); });
  var mx = el("div", {class:"card"}, el("div", {class:"xp-head"}, el("div", {class:"mut", style:"font-weight:700", text:"Quantités du carton — commande " + E.lot}),
    dansCmd ? el("button", {class:"btn small sec", text:E.tous ? "Seulement les modèles de la commande" : "Afficher tous les modèles", onclick:function(){ E.tous = !E.tous; render(true); }}) : null));
  mx.appendChild(el("div", {class:"mut", style:"font-size:12.5px;margin:4px 0 8px", text:"Chiffre gris dans une case = quantité de la commande restant à emballer (commandé − déjà en carton ou dans Flux). Choisissez librement les modèles et les quantités. Case rouge = plus que la quantité prévue à la coupe (commande + marge) : c'est permis, à vérifier. Les étapes d'avant (coupe → confection) sont complétées automatiquement à l'enregistrement du carton."}));
  var majs = [];
  function recalc(){ totEl.textContent = fmt(total()); majValH(); majs.forEach(function(f){ f(); }); }
  groupes.forEach(function(g){
    var t = el("table", {class:"xp-mx"}), th = el("tr", null, el("th", {class:"m", text:"Modèle"}));
    g.tailles.forEach(function(z){ th.appendChild(el("th", {text:z})); }); th.appendChild(el("th", {text:"Total"}));
    t.appendChild(el("thead", null, th));
    var tb = el("tbody");
    g.mods.forEach(function(m){
      var cl2 = couleurLib(m.lib);   /* mêmes couleurs que la commande */
      var tr = el("tr", {class:(m.dans ? "dans" : "") + (m.sp ? " sp" : "")}, el("td", {class:"m coul", style:"background:#" + cl2[0] + ";color:#" + cl2[1]}, nomDoc(m.lib), m.sp ? el("span", {class:"xp-tag sp", text:m.sp}) : null));
      var totRow = el("td", {class:"t"});
      g.tailles.forEach(function(z){
        if (m.sizes.indexOf(z) < 0){ tr.appendChild(el("td", {class:"x", text:"·"})); return; }
        var l = ligneDe(m.sp || e.cl, E.lot, m.lib, z), pris = l ? piecesPrises(l.lot, l.id, saufCt) : 0, it0 = itemDe(E.lot, m.lib, z, m.sp);
        /* 30/11/2026 : gris = commandé restant à emballer ; rouge = au-delà de la quantité prévue à la coupe (commande + marge) */
        var reste = l ? Math.max(0, (+l.qty || 0) - pris) : null, limite = l ? Math.max(0, cutQty(l.qty, l.model, l.lot) - pris) : null;
        var inp = el("input", {type:"number", inputmode:"numeric", min:"0", "data-sp":m.sp, value:it0 ? String(it0[1]) : "", placeholder:reste ? String(reste) : "", title:nomDoc(m.lib) + (m.sp ? " · " + m.sp : "") + " · " + z + (l ? " — commandé " + l.qty + ", retour GADH " + retourGadh(l.id) + (pris ? ", déjà emballé ou expédié " + pris : "") + ", reste à emballer " + reste + ", maximum prévu (coupe) " + limite : " — hors commande")});
        function marquer(){ var x = itemDe(E.lot, m.lib, z, m.sp), q = x ? x[1] : 0; inp.className = (q && l && q > limite) ? "trop" : q ? "plein" : ""; }
        inp.addEventListener("focus", function(){ try { inp.select(); } catch (er) {} });
        inp.addEventListener("input", function(){
          var q = Math.max(0, num(inp.value)), x = itemDe(E.lot, m.lib, z, m.sp);
          if (x){ if (q) x[1] = q; else E.it.splice(E.it.indexOf(x), 1); } else if (q) E.it.push(m.sp ? [l ? l.id : "", q, E.lot, m.lib, z, m.sp] : [l ? l.id : "", q, E.lot, m.lib, z]);
          marquer(); recalc(); });
        marquer();
        tr.appendChild(el("td", null, inp));
      });
      majs.push(function(){ var s = 0; m.sizes.forEach(function(z){ var x = itemDe(E.lot, m.lib, z, m.sp); if (x) s += x[1]; }); totRow.textContent = s ? fmt(s) : ""; });
      tr.appendChild(totRow); tb.appendChild(tr);
    });
    t.appendChild(tb);
    var tf = el("tr", null, el("td", {class:"m", text:"Total"}));
    g.tailles.forEach(function(z){ var td = el("td", {class:"t"}); majs.push(function(){ var s = 0; g.mods.forEach(function(m){ var x = itemDe(E.lot, m.lib, z, m.sp); if (x) s += x[1]; }); td.textContent = s ? fmt(s) : ""; }); tf.appendChild(td); });
    var tdT = el("td", {class:"t"}); majs.push(function(){ var s = 0; g.mods.forEach(function(m){ m.sizes.forEach(function(z){ var x = itemDe(E.lot, m.lib, z, m.sp); if (x) s += x[1]; }); }); tdT.textContent = s ? fmt(s) : ""; }); tf.appendChild(tdT);
    t.appendChild(el("tfoot", null, tf));
    mx.appendChild(el("div", {class:"tw xp-mxw xp-fixe"}, t));
  });
  v.appendChild(mx);
  /* hauteur réelle du bandeau du carton : la ligne des tailles se fige juste dessous */
  setTimeout(function(){ var bd = v.querySelector(".xp-sticky"); if (bd) v.style.setProperty("--xp-bandeau", (bd.offsetHeight - 1) + "px"); }, 0);
  recalc();
  /* 3. valider */
  var fin = el("div", {class:"card"});
  /* poids : automatique (90 pièces : 18 kg ; sinon 12 kg) tant qu'on ne le change pas */
  var kgI = el("input", {type:"number", inputmode:"decimal", step:"0.1", min:"0", class:"xp-kg"}), kgInfo = el("div", {class:"mut", style:"font-size:12.5px;margin-top:4px"});
  var kgAuto = el("button", {class:"btn small sec", text:"Automatique", onclick:function(){ E.kg = ""; majKg(); }});
  function majKg(){ var a = E.kg === ""; var pa = poidsAuto(total(), E.it), nx = exoDans(E.it); if (a) kgI.value = pa ? String(pa) : ""; kgAuto.style.display = a ? "none" : "";
    kgInfo.textContent = (a ? (nx ? "Automatique : exosquelette 8 kg pour un carton de 6 pièces. Changez le chiffre si besoin." : "Automatique : 18 kg pour 90 pièces, sinon 12 kg. Changez le chiffre si besoin.") : "Poids saisi à la main.") +
      (nx > EXO_PAR_CARTON ? " ⚠ " + nx + " exosquelettes : un carton en contient 6." : ""); }
  kgI.addEventListener("input", function(){ E.kg = kgI.value; majKg(); });
  if (E.kg !== "") kgI.value = E.kg;
  majs.push(majKg); majKg();
  var comI = el("input", {type:"text", class:"xp-cin", value:E.com || "", placeholder:"Commentaire (facultatif)"});
  comI.addEventListener("input", function(){ E.com = comI.value; });
  /* packagings (10/12/2026) : hors commande, 1 € le pack sur la facture (« Frais PACKAGING ») ; ne touchent ni les commandes ni la production */
  E.pks = E.pks || {};
  var refsP = refsPackaging(); Object.keys(E.pks).forEach(function(r){ if (!refsP.some(function(x){ return x.ref === r; })) refsP.push({ref:r, des:nomPack(r)}); });
  if (refsP.length){
    var pkT = el("table", {class:"xp-pk-t", style:"width:auto;margin:4px 0 10px"}), pkB = el("tbody");
    pkT.appendChild(el("thead", null, el("tr", null, el("th", {class:"l", text:"📦 Packagings (hors commande)"}), el("th", {text:"Packs"}))));
    refsP.forEach(function(x){
      var inp = el("input", {type:"number", min:"0", step:"1", inputmode:"numeric", class:"xp-kg", value:E.pks[x.ref] || "", placeholder:"0", "data-pack":x.ref, title:x.des + " (hors commande)"});
      inp.addEventListener("input", function(){ if (inp.value === "" || +inp.value <= 0) delete E.pks[x.ref]; else E.pks[x.ref] = inp.value; recalc(); });
      pkB.appendChild(el("tr", null, el("td", {class:"l", text:x.des}), el("td", null, inp)));
    });
    pkT.appendChild(pkB); fin.appendChild(pkT);
  }
  fin.appendChild(el("div", {class:"xp-cedit", style:"margin-bottom:10px"},
    el("label", null, "Poids brut (kg)", el("span", {style:"display:flex;gap:6px;align-items:center"}, kgI, kgAuto)),
    el("label", {class:"lg2"}, "Commentaire du carton", comI)));
  fin.appendChild(kgInfo);
  function enregistrer(suivant){
    /* l'export affiché a pu être relu depuis le serveur entre-temps : on enregistre toujours dans l'export en mémoire,
       jamais dans une copie détachée (sinon les pièces sont comptées et le carton n'apparaît nulle part) */
    var actuel = exportDe(e.id);
    if (!actuel){ toast("Cet export n'existe plus : le carton n'a pas été enregistré."); return; }
    e = actuel;
    var inserer = !C.id && e.cartons.some(function(x){ return x.n === E.n; });   /* numéro pris : insertion, les suivants passent à +1 */
    var c = {id:C.id || nid("XC"), n:E.n, kg:lireKg(E.kg), com:String(E.com || "").trim(), it:E.it.filter(function(x){ return x[1] > 0; }).map(function(x){ return x.slice(); })};
    var pks = {}, pk = 0; Object.keys(E.pks || {}).forEach(function(r){ var v = Math.max(0, Math.round(+E.pks[r] || 0)); if (v){ pks[r] = v; pk += v; } }); if (pk) c.pks = pks;
    if (!c.it.length && !pk){ toast("Le carton est vide."); return; }
    var szs = {}; c.it.forEach(function(x){ szs[infoItem(x).size] = 1; });
    var av = []; if (R && t1 && Object.keys(szs).length > 1) av.push("plusieurs tailles (règle " + e.cl + " : une seule)"); if (R && total() > R.n) av.push("plus de " + R.n + " pièces (règle " + e.cl + ")");
    if (av.length && !confirm("Attention : " + av.join(", ") + ".\nValider quand même ?")) return;
    var ok = commit(function(){ if (inserer) decalerCartons(e, c.n); enregistrerCartonExport(e, c); ui.xp = suivant ? {id:e.id, carton:{nouveau:true}} : {id:e.id}; if (suivant) ui.xp.carton.etat = {it:[], kg:"", com:"", pks:{}, n:inserer ? c.n + 1 : numeroLibre(e), lot:E.lot, tous:E.tous}; });
    var dep = 0, depCl = ""; if (ok && cdeLimitee(e.cl)) c.it.forEach(function(y){ var l = y[0] ? lineById(y[0]) : null; if (l && l.client !== e.cl && !y[5]){ dep += y[1]; depCl = l.client; } });
    if (ok) toast("Carton N°" + c.n + (C.id ? " modifié" : " enregistré") + (suivant ? " — carton N°" + numeroLibre(e) : "") + (dep ? " · " + fmt(dep) + " pièce(s) au-delà de la commande " + e.cl + ", comptées sur " + depCl : ""));
  }
  fin.appendChild(el("div", {class:"actions"},
    el("button", {class:"sx-go", style:"flex:1 1 220px", text:C.id ? "✔ Enregistrer le carton N°" + E.n : "✔ Valider le carton N°" + E.n, onclick:function(){ enregistrer(false); }}),
    C.id ? null : el("button", {class:"btn sec", text:"✔ Valider et carton suivant", onclick:function(){ enregistrer(true); }}),
    el("button", {class:"btn sec", text:"Annuler", onclick:function(){ ui.xp = {id:e.id}; render(); }})));
  v.appendChild(fin);
}

/* ---------- documents ---------- */
/* ---------- liste total au format de la commande PERCKO ----------
   Model | LIBELLE | Taille | Quantité | Total : toutes les références du client (comme la commande),
   avec les quantités de l'export (par commande, ou pour tout l'export « sans lot »). */
function couleurLib(lib){
  lib = libBase(lib);
  var m = FM.filter(function(x){ return x[0] === lib; })[0]; if (m) return [m[5], m[6]];
  var t = String(lib).toLowerCase();
  if (/noir/.test(t)) return ["595959", "FFFFFF"]; if (/sable|beige/.test(t)) return ["DEDC86", "000000"]; if (/rose/.test(t)) return ["FFC0CB", "000000"]; if (/gris/.test(t)) return ["D9D9D9", "000000"];
  return ["FFFFFF", "000000"];
}
function totalCommandeGrid(e, colis, lot){
  var q = {}, lotsE = lotsExport(e);
  colis.forEach(function(c){ c.items.forEach(function(x){ if (lot && x.lot !== lot) return; var k = x.lib + "|" + x.size; q[k] = (q[k] || 0) + x.q; }); });
  var libs = clientLibs(lot || lotsE[0] || "", e.cl), vus = {};
  libs.forEach(function(l){ vus[l.lib] = l; });
  Object.keys(q).forEach(function(k){ var p = k.split("|"); if (!vus[p[0]]){ vus[p[0]] = {lib:p[0], model:modelOf(p[0]) || p[0], sizes:[]};
    /* « LIBELLÉ · FLÉCHÉS » juste après son modèle */
    var ib = -1; libs.forEach(function(x, j){ if (libBase(x.lib) === libBase(p[0]) || x.model === vus[p[0]].model) ib = j; }); if (ib >= 0) libs.splice(ib + 1, 0, vus[p[0]]); else libs.push(vus[p[0]]); } if (vus[p[0]].sizes.indexOf(p[1]) < 0){ vus[p[0]].sizes.push(p[1]); vus[p[0]].sizes.sort(function(a, b){ return sizeIdx(a) - sizeIdx(b); }); } });
  var g = {cols:[20, 44, 8, 12, 12], rows:[], merges:[], plein:true, onePage:true, landscape:ori("tot") === "landscape"}, B = {b:1, sz:11, al:"c", bd:"t"};
  gset(g, 0, 0, "Export N°" + e.n + " — " + dmyL(e.d) + " — " + (e.dest || destDefaut(e.cl)).nom, {b:1, sz:11}); gmerge(g, 0, 0, 0, 2);
  gset(g, 0, 3, "LOT", B); gset(g, 0, 4, "DATE", B);
  gset(g, 1, 3, lot || lotsE.join(" + ") || "", B); gset(g, 1, 4, dmyL(e.d), B);
  ["Model", "LIBELLE", "Taille", "Quantité", "Total"].forEach(function(h, i){ gset(g, 3, i, h, {b:1, sz:11, fg:"C00000", al:"c", bd:"m"}); });
  var r = 4, pm = null, tops = {}, mtop = null, grand = 0;
  libs.forEach(function(li){
    /* seulement les modèles et les tailles qui ont une quantité dans l'export */
    var tz = li.sizes.filter(function(z){ return q[li.lib + "|" + z] > 0; });
    if (!tz.length) return;
    var top = r, tot = 0, col = couleurLib(li.lib);
    tz.forEach(function(z){
      var v = q[li.lib + "|" + z] || 0; tot += v;
      gset(g, r, 0, "", {b:1, sz:10, al:"c", bd:"t"}); gset(g, r, 1, li.lib, {sz:9, al:"l", bd:"t", bg:col[0], fg:col[1]});
      gset(g, r, 2, z, {b:1, sz:10, al:"c", bd:"t"}); gset(g, r, 3, v || "", {b:1, sz:11, al:"c", bd:"t"}); gset(g, r, 4, "", {b:1, sz:11, al:"c", bd:"t"}); r++;
    });
    g.rows[top].cells[4].v = tot || ""; if (r - 1 > top) gmerge(g, top, 4, r - 1, 4); grand += tot;
    if (li.model !== pm){ mtop = top; g.rows[top].cells[0].v = li.model; pm = li.model; tops[top] = r - 1; } else tops[mtop] = r - 1;
  });
  Object.keys(tops).forEach(function(t){ if (tops[t] > +t) gmerge(g, +t, 0, tops[t], 0); });
  gset(g, r, 0, "TOTAL", {b:1, sz:11, al:"l", bd:"m", bg:"EEEEEE"}); gset(g, r, 1, "", {bd:"m", bg:"EEEEEE"}); gset(g, r, 2, "", {bd:"m", bg:"EEEEEE"}); gmerge(g, r, 0, r, 2);
  gset(g, r, 3, grand, {b:1, sz:11, al:"c", bd:"m", bg:"EEEEEE"}); gset(g, r, 4, grand, {b:1, sz:11, al:"c", bd:"m", bg:"EEEEEE"});
  g.sticky = 4;
  return g;
}
/* ---------- liste total, une seule page pour tout l'export (10/12/2026, modèle de la feuille papier) ----------
   Model | LIBELLE | Taille | une colonne par commande (lot), à la destination de l'export | Total | Total du modèle.
   Seulement les tailles qui ont des pièces (10/12/2026) ; totaux en formules dans l'Excel. Sans lot : une colonne par destination. */
/* exportsDuJour(e) : les exports qui ont la même date (ex. NEOLYS et ALLOGA), NEOLYS d'abord */
function exportsDuJour(e){
  var exs = EX().filter(function(x){ return x.d === e.d && x.cartons.length; }); if (!exs.some(function(x){ return x.id === e.id; })) exs.push(e);
  return exs.sort(function(a, b){ return (a.cl === "NEOLYS" ? 0 : a.cl === "ALLOGA" ? 1 : 2) - (b.cl === "NEOLYS" ? 0 : b.cl === "ALLOGA" ? 1 : 2) || a.n - b.n; });
}
/* multi = true : récapitulatif détaillé (10/12/2026) de tous les exports du même jour, même présentation que la liste total,
   une colonne par commande et par destination, + nombre de cartons */
function totalExportGrid(e, colis, sansLot, multi){
  var parts = (multi ? exportsDuJour(e) : [e]).map(function(x){ return {e:x, colis:sansPacks(x.id === e.id ? colis : colisExport(x))}; });
  colis = parts.filter(function(p){ return p.e.id === e.id; })[0].colis;
  var lotsE = sortedUnique([].concat.apply([], parts.map(function(p){ return lotsExport(p.e); }))), lots = sansLot ? [""] : (lotsE.length ? lotsE.slice() : [""]), q = {}, cliLot = {}, libs = [], vus = {}, ctn = {};
  function clDe(x){ var l = x.lineId ? lineById(x.lineId) : null; return l ? l.client : (x.src || e.cl); }
  function ajLib(lib, model, sz){ var b = vus[lib]; if (!b){ b = vus[lib] = {lib:lib, model:model || modelOf(lib) || lib, sizes:[]}; libs.push(b); }
    (sz || []).forEach(function(z){ if (b.sizes.indexOf(z) < 0) b.sizes.push(z); }); }
  (lotsE.length ? lotsE : [""]).forEach(function(lot){
    var cls = sortedUnique(S.lines.filter(function(l){ return l.lot === lot && !estSpecial(l.client); }).map(function(l){ return l.client; }));
    var k = sansLot ? "" : lot; cliLot[k] = [];   /* une colonne par commande et par destination d'export (10/12/2026) */
    cls.forEach(function(c){ clientLibs(lot, c).forEach(function(b){ ajLib(b.lib, b.model, b.sizes); }); });
  });
  parts.forEach(function(P){ P.colis.forEach(function(c){ var vu = {};
    c.items.forEach(function(x){ var k = sansLot ? "" : (x.lot || ""), cl = P.e.cl;   /* tout ce qui part dans un export compte pour sa destination */
      cliLot[k] = cliLot[k] || []; if (cliLot[k].indexOf(cl) < 0) cliLot[k].push(cl); if (lots.indexOf(k) < 0) lots.push(k);
      ajLib(x.lib, x.pack ? "PACKAGING" : null, [x.size]); var key = k + "|" + cl + "|" + x.lib + "|" + x.size; q[key] = (q[key] || 0) + x.q; vu[k + "|" + cl] = 1; });
    Object.keys(vu).forEach(function(k){ ctn[k] = (ctn[k] || 0) + 1; }); }); });
  lots = lots.filter(function(k){ return (cliLot[k] || []).length; }); if (!lots.length) lots = [sansLot ? "" : lotsE[0] || ""];
  var lo = libOrder();
  libs.forEach(function(b, i){ b.i = i; b.sizes.sort(function(a, c){ return sizeIdx(a) - sizeIdx(c); }); });
  libs.sort(function(a, b){ var A = libBase(a.lib), B = libBase(b.lib); return ((A in lo ? lo[A] : 999) - (B in lo ? lo[B] : 999)) || (a.i - b.i); });
  var ordreCl = function(a, b){ return (a === "NEOLYS" ? 0 : a === "ALLOGA" ? 1 : 2) - (b === "NEOLYS" ? 0 : b === "ALLOGA" ? 1 : 2) || (a < b ? -1 : 1); };
  var cols = []; lots.forEach(function(k){ ((cliLot[k] || []).length ? cliLot[k] : [e.cl]).sort(ordreCl).forEach(function(cl){ cols.push({lot:k, cl:cl}); }); });
  var nC = cols.length, c0 = 3, cT = c0 + nC, cM = cT + 1, L = colName;
  var g = {cols:[20, 40, 8].concat(cols.map(function(){ return 10; })).concat([10, 11]), rows:[], merges:[], plein:true, onePage:true, landscape:ori("tot") === "landscape"};
  var H = {b:1, sz:10, fg:"C00000", al:"c", bd:"m"}, B = {b:1, sz:11, al:"c", bd:"m"}, C = {sz:10, al:"c", bd:"t"}, TT = {b:1, sz:11, al:"c", bd:"m", bg:"EEEEEE"};
  gset(g, 0, 0, "Commande :", B); gset(g, 0, 1, sansLot ? (lotsE.join(" + ") || "—") : lotsE.join(" + ") || "—", B);
  gset(g, 0, 2, multi ? "Récapitulatif — enlèvement du " + dmyL(e.d) + " — " + parts.map(function(p){ return "export N°" + p.e.n + " (" + p.e.cl + ")"; }).join(" + ") : "Export : " + dmyL(e.d) + " — " + (e.dest || destDefaut(e.cl)).nom, B); for (var j = 3; j <= cM; j++) gset(g, 0, j, "", B); gmerge(g, 0, 2, 0, cM); g.rows[0].h = 20;
  /* ligne 2 : la commande au-dessus de ses colonnes ; ligne 3 : titres */
  gset(g, 2, 0, "", {bd:"t"}); gset(g, 2, 1, "", {bd:"t"}); gset(g, 2, 2, "", {bd:"t"});
  var x0 = 0; lots.forEach(function(k){ var n = cols.filter(function(c){ return c.lot === k; }).length; if (!n) return;
    for (var j = 0; j < n; j++) gset(g, 2, c0 + x0 + j, j ? "" : (k || (sansLot ? "Destinations" : "PACKAGING")), B); if (n > 1) gmerge(g, 2, c0 + x0, 2, c0 + x0 + n - 1); x0 += n; });
  gset(g, 2, cT, "", {bd:"t"}); gset(g, 2, cM, "", {bd:"t"});
  ["Model", "LIBELLE", "Taille"].concat(cols.map(function(c){ return c.cl; })).concat(["Total", "Total"]).forEach(function(h, i){ gset(g, 3, i, h, i === cM ? {b:1, sz:12, fg:"C00000", al:"c", bd:"m"} : H); });
  var r = 4, deb = 5, pm = null, mtop = 4, fins = {}, colT = cols.map(function(){ return 0; }), grand = 0;
  libs.forEach(function(b){
    /* seulement les tailles qui ont des pièces dans l'export (10/12/2026) */
    b.sizes = b.sizes.filter(function(z){ return cols.some(function(c){ return q[c.lot + "|" + c.cl + "|" + b.lib + "|" + z] > 0; }); });
    if (!b.sizes.length) return;
    var col = couleurLib(b.lib), top = r, tm = 0;
    b.sizes.forEach(function(z){
      var t = 0;
      gset(g, r, 0, "", {b:1, sz:10, al:"c", bd:"t"}); gset(g, r, 1, b.lib, {sz:9, al:"l", bd:"t", bg:col[0], fg:col[1]}); gset(g, r, 2, z === "TU" ? "Unique" : z, {sz:10, al:"c", bd:"t"});
      cols.forEach(function(c, i){ var v = q[c.lot + "|" + c.cl + "|" + b.lib + "|" + z] || 0; t += v; colT[i] += v; gset(g, r, c0 + i, v || "", C); });
      gset(g, r, cT, t, C); if (nC) g.rows[r].cells[cT].f = "SUM(" + L(c0) + (r + 1) + ":" + L(c0 + nC - 1) + (r + 1) + ")";
      gset(g, r, cM, "", {b:1, sz:12, al:"c", bd:"t"}); g.rows[r].h = 14; tm += t; r++;
    });
    g.rows[top].cells[cM].v = tm; g.rows[top].cells[cM].f = "SUM(" + L(cT) + (top + 1) + ":" + L(cT) + r + ")"; if (r - 1 > top) gmerge(g, top, cM, r - 1, cM); grand += tm;
    if (b.model !== pm){ mtop = top; g.rows[top].cells[0].v = b.model; pm = b.model; } fins[mtop] = r - 1;
  });
  Object.keys(fins).forEach(function(t){ if (fins[t] > +t) gmerge(g, +t, 0, fins[t], 0); });
  var fin = r;
  gset(g, r, 0, "TOTAL", {b:1, sz:11, al:"l", bd:"m", bg:"EEEEEE"}); gset(g, r, 1, "", TT); gset(g, r, 2, "", TT); gmerge(g, r, 0, r, 2);
  cols.forEach(function(c, i){ gset(g, r, c0 + i, colT[i], TT); g.rows[r].cells[c0 + i].f = "SUM(" + L(c0 + i) + deb + ":" + L(c0 + i) + fin + ")"; });
  gset(g, r, cT, grand, TT); g.rows[r].cells[cT].f = "SUM(" + L(cT) + deb + ":" + L(cT) + fin + ")";
  gset(g, r, cM, grand, {b:1, sz:12, al:"c", bd:"m", bg:"EEEEEE", fg:"C00000"}); g.rows[r].cells[cM].f = "SUM(" + L(cM) + deb + ":" + L(cM) + fin + ")"; g.rows[r].h = 18;
  if (multi){ r++; var nbT = 0; parts.forEach(function(p){ nbT += p.e.cartons.length; });
    gset(g, r, 0, "Nombre de cartons", {b:1, sz:10, al:"l", bd:"t"}); gset(g, r, 1, "", {bd:"t"}); gset(g, r, 2, "", {bd:"t"}); gmerge(g, r, 0, r, 2);
    cols.forEach(function(c, i){ gset(g, r, c0 + i, ctn[c.lot + "|" + c.cl] || 0, C); }); gset(g, r, cT, "", {bd:"t"}); gset(g, r, cM, nbT, {b:1, sz:11, al:"c", bd:"t"}); g.rows[r].h = 16;
    if (cols.length > 1){ r++; gset(g, r, 0, "Un carton peut contenir plusieurs commandes : le nombre total de cartons est celui des exports.", {sz:8, fg:"666666", al:"l"}); gmerge(g, r, 0, r, cM); } }
  g.sticky = 4;
  return g;
}
/* ---------- récapitulatif de la liste total ----------
   Une ligne par référence (Model, LIBELLE), une colonne par commande (lot) puis le total ;
   en bas : total des pièces par commande et nombre de cartons. Sans lot : seulement le total.
   Sommes en formules dans l'Excel. */
function recapTotalGrid(e, colis, sansLot){
  colis = sansPacks(colis);
  /* 10/12/2026 : un seul récapitulatif pour les exports qui partent le même jour (ex. NEOLYS et ALLOGA) ;
     colonnes par commande (lot) et destination, puis le total ; les packagings dans la colonne « PACKAGING » */
  var exs = EX().filter(function(x){ return x.d === e.d && x.cartons.length; }); if (!exs.some(function(x){ return x.id === e.id; })) exs.push(e);
  exs.sort(function(a, b){ return (a.cl === "NEOLYS" ? 0 : a.cl === "ALLOGA" ? 1 : 2) - (b.cl === "NEOLYS" ? 0 : b.cl === "ALLOGA" ? 1 : 2) || a.n - b.n; });
  var q = {}, ordre = [], lo = libOrder(), cartons = {}, packs = {}, cols = [], vusC = {}, nbCartons = 0;
  exs.forEach(function(x){ var col = x.id === e.id ? colis : sansPacks(colisExport(x)); nbCartons += col.length;
    col.forEach(function(c){ var vus = {};
      c.items.forEach(function(it){ var lot = sansLot ? "" : (it.pack ? "PACKAGING" : it.lot || ""), k = lot + "|" + x.cl;
        if (it.pack) packs[it.lib] = 1;
        if (!vusC[k]){ vusC[k] = 1; cols.push({lot:lot, cl:x.cl, k:k}); }
        if (!q[it.lib]){ q[it.lib] = {}; ordre.push(it.lib); } q[it.lib][k] = (q[it.lib][k] || 0) + it.q; q[it.lib].__t = (q[it.lib].__t || 0) + it.q; vus[k] = 1; });
      Object.keys(vus).forEach(function(k){ cartons[k] = (cartons[k] || 0) + 1; }); }); });
  var rgCl = function(c){ return c === "NEOLYS" ? 0 : c === "ALLOGA" ? 1 : 2; };
  cols.sort(function(a, b){ var pa = a.lot === "PACKAGING", pb = b.lot === "PACKAGING"; if (pa !== pb) return pa ? 1 : -1; return (a.lot < b.lot ? -1 : a.lot > b.lot ? 1 : 0) || rgCl(a.cl) - rgCl(b.cl); });
  ordre.sort(function(a, b){ if (!packs[a] !== !packs[b]) return packs[a] ? 1 : -1; var A = libBase(a), B = libBase(b); return ((A in lo ? lo[A] : 999) - (B in lo ? lo[B] : 999)) || (a < b ? -1 : 1); });
  var nC = cols.length, c0 = 2, cT = c0 + nC, L = colName;
  var g = {cols:[20, 34].concat(cols.map(function(){ return 11; })).concat([13]), rows:[], merges:[], plein:true, onePage:true, landscape:ori("tot") === "landscape"};
  var H = {b:1, sz:10, fg:"C00000", al:"c", bd:"m"}, B = {b:1, sz:10, al:"c", bd:"m"}, C = {sz:10, al:"c", bd:"t"}, TT = {b:1, sz:11, al:"c", bd:"m", bg:"EEEEEE"};
  gset(g, 0, 0, "Récapitulatif — enlèvement du " + dmyL(e.d) + " — " + exs.map(function(x){ return "export N°" + x.n + " (" + x.cl + ")"; }).join(" + "), {b:1, sz:12, al:"l"}); gmerge(g, 0, 0, 0, cT); g.rows[0].h = 20;
  /* ligne 2 : commande au-dessus de ses destinations ; ligne 3 : titres */
  gset(g, 2, 0, "", {bd:"t"}); gset(g, 2, 1, "", {bd:"t"});
  var x0 = 0; while (x0 < nC){ var lot = cols[x0].lot, n = 0; while (x0 + n < nC && cols[x0 + n].lot === lot) n++;
    for (var j2 = 0; j2 < n; j2++) gset(g, 2, c0 + x0 + j2, j2 ? "" : (lot || "Destinations"), B); if (n > 1) gmerge(g, 2, c0 + x0, 2, c0 + x0 + n - 1); x0 += n; }
  gset(g, 2, cT, "", {bd:"t"});
  ["Model", "LIBELLE"].concat(cols.map(function(c){ return c.cl; })).concat(["TOTAL"]).forEach(function(h, i){ gset(g, 3, i, h, i === cT ? {b:1, sz:11, fg:"C00000", al:"c", bd:"m"} : H); }); g.rows[3].h = 18;
  var r = 4, deb = 5, pm = null, mtop = 4, fins = {};
  ordre.forEach(function(lib){
    var mod = packs[lib] ? "PACKAGING" : modelOf(lib) || lib, col = couleurLib(lib);
    gset(g, r, 0, mod !== pm ? mod : "", {b:1, sz:10, al:"c", bd:"t"});
    if (mod !== pm){ mtop = r; pm = mod; } fins[mtop] = r;
    gset(g, r, 1, lib, {sz:9, al:"l", bd:"t", bg:packs[lib] ? null : col[0], fg:packs[lib] ? null : col[1]});
    cols.forEach(function(c, i){ gset(g, r, c0 + i, q[lib][c.k] || "", C); });
    gset(g, r, cT, q[lib].__t, {b:1, sz:11, al:"c", bd:"t"});
    if (nC) g.rows[r].cells[cT].f = "SUM(" + L(c0) + (r + 1) + ":" + L(c0 + nC - 1) + (r + 1) + ")";
    g.rows[r].h = 15; r++;
  });
  Object.keys(fins).forEach(function(t){ if (fins[t] > +t) gmerge(g, +t, 0, fins[t], 0); });
  var fin = r, tot = 0; ordre.forEach(function(lib){ tot += q[lib].__t; });
  gset(g, r, 0, "TOTAL", {b:1, sz:11, al:"l", bd:"m", bg:"EEEEEE"}); gset(g, r, 1, "", TT); gmerge(g, r, 0, r, 1);
  cols.forEach(function(c, i){ var s2 = 0; ordre.forEach(function(lib){ s2 += q[lib][c.k] || 0; }); gset(g, r, c0 + i, s2, TT); g.rows[r].cells[c0 + i].f = "SUM(" + L(c0 + i) + deb + ":" + L(c0 + i) + fin + ")"; });
  gset(g, r, cT, tot, {b:1, sz:12, al:"c", bd:"m", bg:"EEEEEE", fg:"C00000"}); g.rows[r].cells[cT].f = "SUM(" + L(cT) + deb + ":" + L(cT) + fin + ")"; g.rows[r].h = 18; r++;
  gset(g, r, 0, "Nombre de cartons", {b:1, sz:10, al:"l", bd:"t"}); gset(g, r, 1, "", {bd:"t"}); gmerge(g, r, 0, r, 1);
  cols.forEach(function(c, i){ gset(g, r, c0 + i, cartons[c.k] || 0, C); });
  gset(g, r, cT, nbCartons, {b:1, sz:10, al:"c", bd:"t"}); g.rows[r].h = 16;
  if (nC > 1){ r++; gset(g, r, 0, "Un carton peut contenir plusieurs commandes : le total des cartons est celui des exports.", {sz:8, fg:"666666", al:"l"}); gmerge(g, r, 0, r, cT); }
  g.sticky = 4;
  return g;
}
/* grille → tableau HTML pour l'impression (fusions, couleurs, gras)
   g.onePage : toute la fiche sur une seule page A4 (portrait, ou paysage si g.landscape) — mêmes
   calculs que le PDF : largeur pleine, lignes resserrées, police à la hauteur de la ligne et à la
   largeur de la colonne (sans retour à la ligne). */
function grilleHtml(g){
  var cov = {}, mAt = {}, tot = 0; g.cols.forEach(function(w){ tot += w; });
  g.merges.forEach(function(m){ mAt[m[0] + "," + m[1]] = m; for (var r = m[0]; r <= m[2]; r++) for (var c = m[1]; c <= m[3]; c++) if (r !== m[0] || c !== m[1]) cov[r + "," + c] = 1; });
  var U = null;
  if (g.onePage){
    /* page A4 moins les marges d'impression (10 mm) et une petite réserve, en points */
    var PWp = (g.landscape ? 297 : 210) * 2.835 - 57 - 6, PHp = (g.landscape ? 210 : 297) * 2.835 - 57 - 20;
    var sc = Math.min(g.plein ? 1.8 : 1.15, PWp / (tot * 5.35)), hT = 0; g.rows.forEach(function(r){ hT += r.h; });
    var kv = Math.min(1, PHp / (hT * sc * 1.05));
    U = {sc:sc, rh:g.rows.map(function(r){ var v = r.h * sc * 1.05; return kv < 1 ? Math.max(v * kv, Math.min(v, 5)) : v; }), cw:g.cols.map(function(w){ return w * 5.35 * PWp / (tot * 5.35); })};
  }
  function largeur(t, b){ return typeof pdfW === "function" ? pdfW(t, 1, b) : String(t).length * 0.56; }
  var h = '<table class="grl' + (U ? ' grl-1p' : '') + '"' + (U ? ' style="table-layout:fixed"' : '') + '><colgroup>' + g.cols.map(function(w){ return '<col style="width:' + (100 * w / tot).toFixed(2) + '%">'; }).join("") + '</colgroup>';
  g.rows.forEach(function(row, ri){
    h += U ? '<tr style="height:' + U.rh[ri].toFixed(2) + 'pt">' : "<tr>";
    for (var ci = 0; ci < g.cols.length; ci++){
      if (cov[ri + "," + ci]) continue;
      var cell = row.cells[ci], m = mAt[ri + "," + ci], st = (cell && cell.st) || {}, v = cell ? cell.v : "";
      var txt = v === "" || v === null || v === undefined ? "" : (typeof v === "number" ? fmt(v, v % 1 ? 2 : 0) : String(v));
      var taille = st.sz ? (st.sz * 0.85).toFixed(1) + "pt" : "", plus = "";
      if (U){
        var r2 = m ? m[2] : ri, c2 = m ? m[3] : ci, hh = 0, ww = 0, k;
        for (k = ri; k <= r2; k++) hh += U.rh[k]; for (k = ci; k <= c2; k++) ww += U.cw[k];
        var f = Math.min((st.sz || 10) * U.sc * 0.92, (st.sz || 10) * 0.95), uneLigne = r2 === ri || hh < 2.4 * f;
        var lgs = txt.split("\n");
        if (lgs.length > 1 && st.wrap){   /* titre sur plusieurs lignes (ex. « Emballés, / prêts à expédier / le 21/11 ») */
          f = Math.min(f, hh * 0.86 / lgs.length); var lmax = 0; lgs.forEach(function(x){ lmax = Math.max(lmax, largeur(x, !!st.b)); });
          f = Math.max(3, Math.min(f, (ww - 6) / lmax)); uneLigne = false;
        }
        else if (uneLigne){ f = Math.min(f, U.rh[ri] * 0.78 * (r2 - ri + 1)); if (txt) f = Math.max(3, Math.min(f, (ww - 6) / largeur(txt.split("\n").join(" "), !!st.b))); }
        taille = f.toFixed(2) + "pt";
        plus = "padding:0 1.2mm!important;line-height:1.05!important;overflow:hidden;" + (uneLigne ? "white-space:nowrap;" : txt.indexOf("\n") >= 0 ? "white-space:pre-line;" : "white-space:normal;");
      }
      var css = (st.bd ? "border:" + (st.bd === "m" ? "1.5px" : "1px") + " solid #000;" : "border:0;") + (st.bg ? "background:#" + st.bg + ";" : "") + (st.fg ? "color:#" + st.fg + "!important;" : "") + (st.b ? "font-weight:bold;" : "") + "text-align:" + (st.al === "l" ? "left" : st.al === "r" ? "right" : "center") + ";" + (taille ? "font-size:" + taille + "!important;" : "") + plus;
      if (txt && txt.indexOf("\n") >= 0 && css.indexOf("white-space") < 0) css += "white-space:pre-line;";   /* texte sur plusieurs lignes (adresses du BL) */
      h += "<td" + (m ? ' rowspan="' + (m[2] - m[0] + 1) + '" colspan="' + (m[3] - m[1] + 1) + '"' : "") + ' style="' + css + '">' + hx(txt) + "</td>";
    }
    h += "</tr>";
  });
  return h + "</table>";
}


function colisExport(e){
  return e.cartons.slice().sort(function(a, b){ return a.n - b.n; }).map(function(c){
    var items = [], q = 0;
    /* FLÉCHÉS / VESTIAIRES : « LIBELLÉ · FLÉCHÉS » sur les documents, pour le client de l'export */
    (cdeLimitee(e.cl) ? itemsReunis(e.cl, c.it) : c.it).forEach(function(x){ if (!x[1]) return; var i = infoItem(x); items.push({lineId:i.l ? i.l.id : null, lib:libAvecType(i.lib, i.sp), size:i.size, q:x[1], lot:i.lot, src:i.sp ? e.cl : (i.src || e.cl), sp:i.sp}); q += x[1]; });
    packsDe(c).forEach(function(x){ items.push({lineId:null, lib:nomPack(x[0]), size:"STANDARD", q:x[1], lot:"", src:e.cl, pack:true, ref:x[0]}); });   /* packagings hors commande : pas comptés dans les pièces */
    items.sort(function(a, b){ if (!a.pack !== !b.pack) return a.pack ? 1 : -1; if (a.pack) return a.lib < b.lib ? -1 : a.lib > b.lib ? 1 : 0; return a.lib === b.lib ? (a.lot === b.lot ? sizeIdx(a.size) - sizeIdx(b.size) : (a.lot < b.lot ? -1 : 1)) : compareLibelles(a.lib, b.lib); });
    return {n:c.n, id:c.id, manuel:true, items:items, q:q, poids:Math.round(poidsDe(e, c) * 10) / 10, ouvert:false, lots:lotsDeCarton(c)};
  });
}
function avecDest(e, fn){ var avant = PK_DEST_FORCE; PK_DEST_FORCE = e.dest ? {client:e.cl, d:e.dest} : null; try { return fn(); } finally { PK_DEST_FORCE = avant; } }
function libelleLots(e){ return lotsExport(e).join(" + ") || "—"; }
function titreFichier(e, quoi){ return nomFichier(quoi + "_Export" + e.n + "_" + e.cl + "_" + e.d.replace(/-/g, "")); }
/* liste de colisage : une ligne par modèle et par commande dans chaque carton */
function colisageHtml(e, colis, sansLot){
  var tailles = SZ.filter(function(t){ return colis.some(function(c){ return c.items.some(function(x){ return x.size === t; }); }); });
  var totT = {}, total = 0, ex = PK_EXPEDITEUR; tailles.forEach(function(t){ totT[t] = 0; });
  var corps = colis.map(function(c){
    var cles = [], par = {};
    c.items.forEach(function(x){ var k = sansLot ? x.lib : x.lib + "|" + x.lot; if (!par[k]){ par[k] = {lib:x.lib, lot:x.lot, q:{}}; cles.push(k); } par[k].q[x.size] = (par[k].q[x.size] || 0) + x.q; totT[x.size] += x.q; total += x.q; });
    var totC = 0; cles.forEach(function(k){ tailles.forEach(function(t){ totC += par[k].q[t] || 0; }); });
    return cles.map(function(k, i){ var p = par[k];
      return '<tr>' + (i === 0 ? '<td rowspan="' + cles.length + '">' + c.n + '</td>' : '') + '<td>' + hx(sansLot ? "PERCKO" : p.lot) + '</td><td class="gauche">' + hx(nomDoc(p.lib)) + '</td>' + tailles.map(function(t){ return "<td>" + (p.q[t] || "") + "</td>"; }).join("") + (i === 0 ? '<td rowspan="' + cles.length + '"><b>' + totC + '</b></td>' : '') + '</tr>'; }).join("");
  }).join("");
  return '<div class="col-entete"><div>Expéditeur : <b>' + hx(ex.nom) + '</b>' + ex.lignes.map(function(l){ return "<br>" + hx(l); }).join("") + ' <b>' + hx(ex.pays) + '</b><br>Date d\'export : le ' + dmyL(e.d) + '</div><div>' + destHtml(e.cl) + '</div></div>' +
    '<div class="col-info">Export N°' + e.n + ' · ' + hx(e.nat || e.cl) + (sansLot ? '' : ' · commandes ' + hx(lotsExport(e).join(", "))) + '</div>' +
    '<table class="col-tab"><thead><tr><th>N° colis</th><th>Commande</th><th>Référence</th>' + tailles.map(function(t){ return "<th>" + t + "</th>"; }).join("") + '<th>Total</th></tr></thead><tbody>' + corps +
    '</tbody><tfoot><tr><td colspan="3" class="gauche">Total t-shirt pour export</td>' + tailles.map(function(t){ return "<td>" + totT[t] + "</td>"; }).join("") + '<td>' + total + '</td></tr></tfoot></table>' +
    '<table class="col-pied"><tr><td>Nombre de colis</td><td>' + colis.length + '</td></tr><tr><td>Poids brut</td><td>' + (poidsTotal(colis) ? poidsTotal(colis) + " kg" : "") + '</td></tr></table>';
}
/* quantités de l'export par commande, puis état de chaque commande (commandé, expédié avant, cet export, reste) */
function totalDonneesExport(e, colis){
  var parLot = {}, lots = [];
  colis.forEach(function(c){ c.items.forEach(function(x){ var P = parLot[x.lot]; if (!P){ P = parLot[x.lot] = {libs:[], by:{}, total:0}; lots.push(x.lot); }
    var k = x.lib + "|" + x.src, b = P.by[k]; if (!b){ b = P.by[k] = {lib:x.lib, src:x.src, q:{}}; P.libs.push(b); } b.q[x.size] = (b.q[x.size] || 0) + x.q; P.total += x.q; }); });
  lots.sort();
  var cetExport = {}, libres = {}; colis.forEach(function(c){ c.items.forEach(function(x){ if (x.lineId) cetExport[x.lineId] = (cetExport[x.lineId] || 0) + x.q; else { var k = x.lot + "|" + x.lib + "|" + x.size; libres[k] = (libres[k] || 0) + x.q; } }); });
  var avant = {}; S.moves.forEach(function(m){ if (m.stage === "exp" && m.ct !== e.id) avant[m.lineId] = (avant[m.lineId] || 0) + m.qty; });
  var etat = lots.map(function(lot){
    var rows = S.lines.filter(function(l){ return l.lot === lot && l.client === e.cl; }).sort(function(a, b){ return a.lib === b.lib ? sizeIdx(a.size) - sizeIdx(b.size) : compareLibelles(a.lib, b.lib); })
      .map(function(l){ var av = Math.max(0, avant[l.id] || 0), ce = cetExport[l.id] || 0; return {nom:nomDoc(l.lib).toUpperCase() + " " + l.size, cde:qteCmd(l), av:av, ce:ce, reste:Math.max(0, qteCmd(l) - av - ce)}; });
    /* pièces sur une commande pas encore enregistrée */
    Object.keys(libres).filter(function(k){ return k.split("|")[0] === lot; }).sort(function(a, b){ var A = a.split("|"), B = b.split("|"); return A[1] === B[1] ? sizeIdx(A[2]) - sizeIdx(B[2]) : (A[1] < B[1] ? -1 : 1); })
      .forEach(function(k){ var p = k.split("|"); rows.push({nom:nomDoc(p[1]).toUpperCase() + " " + p[2] + " (non enregistrée)", cde:null, av:null, ce:libres[k], reste:null}); });
    var T = {cde:0, av:0, ce:0, reste:0}; rows.forEach(function(r){ T.cde += r.cde || 0; T.av += r.av || 0; T.ce += r.ce; T.reste += r.reste || 0; });
    return {lot:lot, rows:rows, T:T};
  });
  return {lots:lots, parLot:parLot, etat:etat, total:colis.reduce(function(s, c){ return s + c.q; }, 0)};
}
/* liste total sans lot : quantités de tout l'export par modèle et taille (format habituel) */
function totalSansLot(colis){
  var libs = [], by = {}, total = 0;
  colis.forEach(function(c){ c.items.forEach(function(x){ var b = by[x.lib]; if (!b){ b = by[x.lib] = {lib:x.lib, q:{}}; libs.push(b); } b.q[x.size] = (b.q[x.size] || 0) + x.q; total += x.q; }); });
  return {grp:libs.map(function(b){ var nom = nomDoc(b.lib).toUpperCase(); return {nom:nom, rows:SZ.filter(function(z){ return z in b.q; }).map(function(z){ return [nom + " " + z, b.q[z]]; })}; }), total:total};
}
function totalHtml(e, colis, sansLot){
  var css = GRL_CSS;
  var recap;
  /* une page par commande, puis le récapitulatif sur sa page ; chaque page tient sur une seule feuille A4 */
  var pays = ori("tot") === "landscape", G = function(g){ g.landscape = pays; return grilleHtml(g); };
  return css + G(totalExportGrid(e, colis, sansLot));   /* la liste de l'export seule ; le récapitulatif du jour est un document à part */
}
function totalHtmlAncien(e, colis, sansLot){
  if (sansLot){ var T = totalSansLot(colis);
    return '<div class="tot-info">Export N°' + e.n + ' du ' + dmyL(e.d) + ' ' + hx((e.dest || destDefaut(e.cl)).nom) + '</div><table class="tot-tab"><thead><tr><th>MODELE</th><th>QUANTITE</th></tr></thead><tbody>' +
      T.grp.map(function(g){ return '<tr class="tot-grp"><td>' + hx(g.nom) + '</td><td></td></tr>' + g.rows.map(function(r){ return '<tr><td>' + hx(r[0]) + '</td><td>' + r[1] + '</td></tr>'; }).join(""); }).join("") +
      '</tbody><tfoot><tr><td>TOTAL</td><td>' + T.total + '</td></tr></tfoot></table>'; }
  var D = totalDonneesExport(e, colis), h = '<div class="tot-info">Export N°' + e.n + ' du ' + dmyL(e.d) + ' · ' + hx((e.dest || destDefaut(e.cl)).nom) + '</div>';
  D.lots.forEach(function(lot){
    var P = D.parLot[lot];
    h += '<div class="tot-info" style="margin-top:4mm">Commande ' + hx(lot) + '</div><table class="tot-tab"><thead><tr><th>MODELE</th><th>QUANTITE</th></tr></thead><tbody>' +
      P.libs.map(function(b){ var nom = nomDoc(b.lib).toUpperCase() + (b.src !== e.cl ? " (SURPLUS " + b.src + ")" : ""), sizes = SZ.filter(function(s){ return s in b.q; });
        return '<tr class="tot-grp"><td>' + hx(nom) + '</td><td></td></tr>' + sizes.map(function(s){ return '<tr><td>' + hx(nomDoc(b.lib).toUpperCase()) + ' ' + s + '</td><td>' + b.q[s] + '</td></tr>'; }).join(""); }).join("") +
      '</tbody><tfoot><tr><td>TOTAL COMMANDE ' + hx(lot) + '</td><td>' + P.total + '</td></tr></tfoot></table>';
  });
  h += '<table class="tot-tab" style="margin-top:4mm"><tfoot><tr><td>TOTAL DE L\'EXPORT</td><td>' + D.total + '</td></tr></tfoot></table>';
  h += '<div class="tot-info" style="margin-top:6mm;break-before:page;page-break-before:always">État des commandes ' + hx(e.cl) + ' après cet export</div>';
  D.etat.forEach(function(E){
    h += '<div class="tot-info" style="font-size:11pt;margin-top:3mm">Commande ' + hx(E.lot) + '</div><table class="col-tab"><thead><tr><th>Modèle / taille</th><th>Commandé</th><th>Expédié avant</th><th>Cet export</th><th>Reste à expédier</th></tr></thead><tbody>' +
      E.rows.map(function(r){ var t = function(v){ return v === null ? "—" : v; }; return '<tr><td class="gauche">' + hx(r.nom) + '</td><td>' + t(r.cde) + '</td><td>' + t(r.av) + '</td><td><b>' + r.ce + '</b></td><td>' + t(r.reste) + '</td></tr>'; }).join("") +
      '</tbody><tfoot><tr><td class="gauche">Total ' + hx(E.lot) + '</td><td>' + E.T.cde + '</td><td>' + E.T.av + '</td><td>' + E.T.ce + '</td><td>' + E.T.reste + '</td></tr></tfoot></table>';
  });
  return h;
}
function colisageGridX(e, colis, sansLot){
  var tailles = SZ.filter(function(t){ return colis.some(function(c){ return c.items.some(function(x){ return x.size === t; }); }); });
  if (colis.some(function(c){ return c.items.some(function(x){ return x.pack; }); })) tailles.push("STANDARD");   /* packagings */
  var nc = 4 + tailles.length, last = nc - 1, ex = PK_EXPEDITEUR, d = destDe(e.cl);
  /* 21/11/2026 : lignes aérées (hauteur, police, cartons sur fond alterné) ; sur une page seulement si elle reste lisible */
  var g = {cols:[10, 13, 34].concat(tailles.map(function(){ return 8; })).concat([9]), rows:[], merges:[], landscape:ori("col") === "landscape", plein:true, onePage:true}, r = 0, mid = Math.max(2, Math.floor(nc / 2));
  var gauche = ["Expéditeur : " + ex.nom].concat(ex.lignes).concat([ex.pays, "Date d'export : le " + dmyL(e.d)]);
  var droite = ["Destinataire :", d.nom].concat(d.lignes).concat(d.tel ? ["TÉLÉPHONE : " + d.tel] : []);
  for (var i = 0; i < Math.max(gauche.length, droite.length); i++){
    gset(g, r, 0, gauche[i] || "", {sz:10, al:"l", b:i === 0 ? 1 : 0}); gmerge(g, r, 0, r, mid - 1);
    gset(g, r, mid, droite[i] || "", {sz:10, al:"l", b:i > 0 && String(droite[i] || "").indexOf("TÉLÉPHONE") < 0 ? 1 : 0}); gmerge(g, r, mid, r, last); r++;
  }
  gset(g, r, 0, "Export N°" + e.n + " · " + (e.nat || e.cl) + (sansLot ? "" : " · commandes " + lotsExport(e).join(", ")), {sz:9, al:"l"}); gmerge(g, r, 0, r, last); r += 2;
  var H = {b:1, sz:11, al:"c", bd:"t", bg:"DDE4EE"};
  ["N° colis", "Commande", "Référence"].concat(tailles.map(function(t){ return t === "STANDARD" ? "Standard" : t; })).concat(["Total"]).forEach(function(h, k){ gset(g, r, k, h, H); }); g.rows[r].h = 24; g.sticky = r + 1; r++;
  var totT = {}, total = 0, nCol = 0, packsT = 0; tailles.forEach(function(t){ totT[t] = 0; }); totT.STANDARD = 0;
  colis.forEach(function(c){
    var cles = [], par = {};
    c.items.forEach(function(x){ var k = sansLot ? x.lib : x.lib + "|" + x.lot; if (!par[k]){ par[k] = {lib:x.lib, lot:x.lot, q:{}, pack:x.pack}; cles.push(k); } par[k].q[x.size] = (par[k].q[x.size] || 0) + x.q;
      if (x.pack) packsT += x.q; else { totT[x.size] += x.q; total += x.q; } });   /* les packs sont listés mais pas comptés */
    var top = r, totC = 0, fond = (nCol++ % 2) ? "F3F6FA" : null; cles.forEach(function(k){ if (!par[k].pack) tailles.forEach(function(t){ totC += par[k].q[t] || 0; }); });
    if (!totC) cles.forEach(function(k){ totC += par[k].q.STANDARD || 0; });   /* carton de packs seuls : son nombre de packs */
    var Cc = {sz:10.5, al:"c", bd:"t", bg:fond}, Ll = {sz:10.5, al:"l", bd:"t", bg:fond};
    cles.forEach(function(k, j){ var p = par[k];
      gset(g, r, 0, j ? "" : String(c.n), {b:1, sz:11, al:"c", bd:"t", bg:fond}); gset(g, r, 1, p.pack ? "" : sansLot ? "PERCKO" : p.lot, Cc); gset(g, r, 2, nomDoc(p.lib), Ll);
      tailles.forEach(function(t, kk){ var q = p.q[t] || 0; gset(g, r, 3 + kk, q || "", Cc); });
      /* total du carton (une seule case pour tout le carton) */
      gset(g, r, last, j ? "" : totC, {b:1, sz:11, al:"c", bd:"t", bg:fond}); g.rows[r].h = 21; r++; });
    if (cles.length > 1){ gmerge(g, top, 0, r - 1, 0); gmerge(g, top, last, r - 1, last); }
  });
  var T = {b:1, sz:11, al:"c", bd:"t", bg:"DDE4EE"};
  gset(g, r, 0, "Total t-shirt pour export", {b:1, sz:11, al:"l", bd:"t", bg:"DDE4EE"}); g.rows[r].h = 24; gset(g, r, 1, "", T); gset(g, r, 2, "", T); gmerge(g, r, 0, r, 2);
  tailles.forEach(function(t, k){ gset(g, r, 3 + k, t === "STANDARD" ? "" : totT[t], T); }); gset(g, r, last, total, T); r++;
  if (packsT){ gset(g, r, 0, "Packagings (non comptés dans le total) : " + fmt(packsT) + " packs", {sz:9.5, al:"l", fg:"555555"}); gmerge(g, r, 0, r, last); r++; }
  r++;
  gset(g, r, 0, "Nombre de colis", {sz:10, al:"l", bd:"t"}); gset(g, r, 1, "", {bd:"t"}); gmerge(g, r, 0, r, 1); gset(g, r, 2, colis.length, {b:1, sz:10, al:"l", bd:"t"}); r++;
  var pb = poidsTotal(colis);
  gset(g, r, 0, "Poids brut", {sz:10, al:"l", bd:"t"}); gset(g, r, 1, "", {bd:"t"}); gmerge(g, r, 0, r, 1); gset(g, r, 2, pb ? pb + " kg" : "", {b:1, sz:10, al:"l", bd:"t"});
  /* une seule page tant que les lignes restent lisibles ; sinon plusieurs pages, lignes pleines */
  var hT = 0; g.rows.forEach(function(x){ hT += x.h; }); if (hT > (g.landscape ? 520 : 770) * 1.15) g.onePage = false;
  return g;
}
function totalGridX(e, colis, sansLot){
  var g = {cols:[46, 16], rows:[], merges:[], landscape:ori("tot") === "landscape", onePage:true}, r = 0;
  if (sansLot){ var T = totalSansLot(colis);
    gset(g, r, 0, "Export N°" + e.n + " du " + dmyL(e.d) + " " + (e.dest || destDefaut(e.cl)).nom, {b:1, sz:12, al:"l"}); gmerge(g, r, 0, r, 1); r += 2;
    gset(g, r, 0, "MODELE", {sz:11, al:"c", bd:"t"}); gset(g, r, 1, "QUANTITE", {sz:11, al:"c", bd:"t"}); r++;
    T.grp.forEach(function(gr){ gset(g, r, 0, gr.nom, {b:1, sz:13, al:"l", bd:"t"}); gset(g, r, 1, "", {bd:"t"}); g.rows[r].h = 20; r++;
      gr.rows.forEach(function(x){ gset(g, r, 0, x[0], {sz:11, al:"l", bd:"t"}); gset(g, r, 1, x[1], {sz:11, al:"c", bd:"t"}); r++; }); });
    gset(g, r, 0, "TOTAL", {b:1, sz:11, al:"l", bd:"t"}); gset(g, r, 1, T.total, {b:1, sz:11, al:"c", bd:"t"});
    return g; }
  var D = totalDonneesExport(e, colis);
  gset(g, r, 0, "Export N°" + e.n + " du " + dmyL(e.d) + " · " + (e.dest || destDefaut(e.cl)).nom, {b:1, sz:12, al:"l"}); gmerge(g, r, 0, r, 1); r += 2;
  D.lots.forEach(function(lot){
    var P = D.parLot[lot];
    gset(g, r, 0, "Commande " + lot, {b:1, sz:12, al:"l"}); gmerge(g, r, 0, r, 1); r++;
    gset(g, r, 0, "MODELE", {sz:11, al:"c", bd:"t"}); gset(g, r, 1, "QUANTITE", {sz:11, al:"c", bd:"t"}); r++;
    P.libs.forEach(function(b){ var nom = nomDoc(b.lib).toUpperCase();
      gset(g, r, 0, nom + (b.src !== e.cl ? " (SURPLUS " + b.src + ")" : ""), {b:1, sz:13, al:"l", bd:"t"}); gset(g, r, 1, "", {bd:"t"}); g.rows[r].h = 20; r++;
      SZ.filter(function(s){ return s in b.q; }).forEach(function(s){ gset(g, r, 0, nom + " " + s, {sz:11, al:"l", bd:"t"}); gset(g, r, 1, b.q[s], {sz:11, al:"c", bd:"t"}); r++; }); });
    gset(g, r, 0, "TOTAL COMMANDE " + lot, {b:1, sz:11, al:"l", bd:"t"}); gset(g, r, 1, P.total, {b:1, sz:11, al:"c", bd:"t"}); r += 2;
  });
  gset(g, r, 0, "TOTAL DE L'EXPORT", {b:1, sz:12, al:"l", bd:"t", bg:"EEEEEE"}); gset(g, r, 1, D.total, {b:1, sz:12, al:"c", bd:"t", bg:"EEEEEE"});
  return g;
}
/* ---------- état d'une commande, au format de la commande initiale ----------
   Model | LIBELLE | Taille | un client par colonne (NEOLYS, ALLOGA…) | Total | Total du libellé
   | SUIVI : expédié avant les exports (ancien suivi), une colonne « Exporté jj/mm » par export
   de cette commande jusqu'à celui-ci | Reste = total − (expédié + emballé), jamais négatif.
   Seulement les tailles commandées (ou exportées). Totaux en formules dans l'Excel. */
/* suivi d'une commande, par référence (libellé|taille) : exports de cette commande jusqu'à e (ou tous),
   expédié par l'ancien suivi (hors exports), emballé, expédié (étapes). Sert à l'état de commande et à l'écran Commandes. */
function suiviCommande(e, lot){
  var lignes = S.lines.filter(function(l){ return l.lot === lot; }), R = {};
  function ref(lib, z){ var k = lib + "|" + z; return R[k] || (R[k] = {ex:{}, av:0, emb:0, exp:0}); }
  /* état de la commande (sans export) : une colonne par export validé ; les cartons des exports en cours sont
     comptés dans « Emballés, prêts à expédier » (une seule colonne, 12/11/2026) */
  var exs = EX().filter(function(x){ return (e ? (x.d < e.d || (x.d === e.d && x.n <= e.n)) : x.st === "fini") && x.cartons.some(function(c){ return c.it.some(function(y){ return infoItem(y).lot === lot; }); }); })
    .sort(function(a, b){ return a.d < b.d ? -1 : a.d > b.d ? 1 : a.n - b.n; });
  var idsX = {}; EX().forEach(function(x){ idsX[x.id] = 1; x.cartons.forEach(function(c){ idsX[c.id] = 1; }); });
  exs.forEach(function(x){ x.cartons.forEach(function(c){ c.it.forEach(function(y){ var i = infoItem(y); if (i.lot !== lot || !y[1]) return; var r = ref(i.lib, i.size); r.ex[x.id] = (r.ex[x.id] || 0) + y[1]; }); }); });
  var parId = {}; lignes.forEach(function(l){ parId[l.id] = l; });
  S.moves.forEach(function(m){ var l = parId[m.lineId]; if (!l) return; var r;
    if (m.stage === "emb"){ r = ref(l.lib, l.size); r.emb += m.qty; }
    else if (m.stage === "ctl"){ r = ref(l.lib, l.size); r.ctl = (r.ctl || 0) + m.qty; }
    else if (m.stage === "exp"){ r = ref(l.lib, l.size); r.exp += m.qty; if (!idsX[m.ct]){ r.av += m.qty; var kd = "av:" + (m.date || ""); r.ex[kd] = (r.ex[kd] || 0) + m.qty; } } });
  var dates = {}; exs.forEach(function(x){ var d = dmyL(x.d).slice(0, 5); dates[d] = (dates[d] || 0) + 1; });
  /* colonnes du suivi, par date : expéditions faites hors export (« Expédié jj/mm », date du passage) et exports (« Exporté jj/mm ») */
  /* une correction négative (ex. −5 saisi plus tard) se retire des passages précédents, du plus récent au plus ancien */
  Object.keys(R).forEach(function(k){ var ex = R[k].ex, ds = Object.keys(ex).filter(function(id){ return id.indexOf("av:") === 0; }).sort();
    ds.forEach(function(id, i){ if (!(ex[id] < 0)) return; for (var j = i - 1; j >= 0 && ex[id] < 0; j--){ var pr = ds[j], t = Math.min(ex[pr] || 0, -ex[id]); if (t > 0){ ex[pr] -= t; ex[id] += t; } } }); });
  var avD = {}; Object.keys(R).forEach(function(k){ Object.keys(R[k].ex).forEach(function(id){ if (id.indexOf("av:") === 0 && R[k].ex[id]) avD[id.slice(3)] = 1; }); });
  var cols = Object.keys(avD).map(function(d){ return {id:"av:" + d, d:d, av:true}; }).concat(exs.map(function(x){ return {id:x.id, d:x.d, x:x}; }))
    .sort(function(a, b){ return a.d < b.d ? -1 : a.d > b.d ? 1 : (b.av ? 1 : 0) - (a.av ? 1 : 0) || (a.x && b.x ? a.x.n - b.x.n : 0); });
  var titre = function(x){ var d = dmyL(x.d).slice(0, 5); return (x.st !== "fini" ? (e ? "Export prévu le " : "Prêt à expédier le ") : "Exporté ") + d + (dates[d] > 1 ? " (N°" + x.n + ")" : ""); };
  /* date prévue d'expédition des pièces emballées : celle des exports en cours qui contiennent cette commande
     (suit la date de l'export quand elle change) */
  var prevus = sortedUnique(EX().filter(function(x){ return x.st !== "fini" && x.cartons.some(function(c){ return c.it.some(function(y){ return infoItem(y).lot === lot; }); }); }).map(function(x){ return x.d; })).sort();
  var titreEmb = "Emballés,\nprêts à expédier" + (!e && prevus.length ? "\nle " + prevus.map(function(d){ return dmyL(d).slice(0, 5); }).join(" / ") : "");
  return {exs:exs, R:R, avant:Object.keys(R).some(function(k){ return R[k].av; }), cols:cols, titreEmb:titreEmb, prevus:prevus,
    /* 11/12/2026 : la destination de l'export (NEOLYS / ALLOGA) sous le titre de chaque colonne */
    titreCol:function(c){ return c.av ? "Expédié " + (c.d ? dmyL(c.d).slice(0, 5) : "(sans date)") : titre(c.x) + (c.x.cl ? "\n" + c.x.cl : ""); },
    titre:titre,
    /* pièces d'une référence : exportées (ou expédiées avant), emballées en attente d'export, reste */
    chiffres:function(lib, z, tot){ var r = R[lib + "|" + z] || {ex:{}, av:0, emb:0, exp:0}, sx = r.av; exs.forEach(function(x){ sx += r.ex[x.id] || 0; });
      /* reste = total − (expédié + emballé), jamais négatif ; les pièces seulement contrôlées ne comptent plus (09/12/2026) */
      var emb = Math.max(0, r.emb - Math.max(r.exp, sx));
      return {exporte:sx, emballe:emb, controle:0, reste:Math.max(0, tot - sx - emb)}; }};
}
/* colonnes de la commande : clients NEOLYS, ALLOGA, produits FLÉCHÉS, VESTIAIRES, puis les autres */
function clientsColonnes(lot, client){
  if (client) return [client];
  var std = typeof CLIENTS_CMD !== "undefined" ? CLIENTS_CMD.slice() : ["NEOLYS", "ALLOGA"];
  return std.concat(sortedUnique(S.lines.filter(function(l){ return l.lot === lot; }).map(function(l){ return l.client; })).filter(function(c){ return std.indexOf(c) < 0; }));
}
/* ---------- état d'une commande, au format de la commande initiale ----------
   Model | LIBELLE | Taille | NEOLYS | ALLOGA | FLÉCHÉS | VESTIAIRES | Total | Total du libellé
   | SUIVI : Statut (note par libellé), expédié avant les exports, une colonne par export, Emballés (en attente
   d'export), Reste à produire = total − (expédié + emballé), jamais négatif ; TOTAL du reste = somme des lignes. Seulement les tailles commandées (ou exportées). Totaux en formules. */
function etatCommandeGrid(e, lot, opt){
  /* opt.commande : la fiche de commande seule (sans SUIVI) ; opt.client : un seul client ; opt.annee */
  opt = opt || {};
  var CM = !!opt.commande;
  var lignes = S.lines.filter(function(l){ return l.lot === lot && (!opt.client || l.client === opt.client); }), lo = libOrder();
  var cls = clientsColonnes(lot, opt.client || "");
  var R = {}, cle = function(lib, z){ return lib + "|" + z; };
  function ref(lib, z){ var k = cle(lib, z); return R[k] || (R[k] = {lib:lib, size:z, q:{}, tot:0}); }
  var c2 = ch2Totals(); /* 2e choix retiré de la commande */
  lignes.forEach(function(l){ var q = qteCmd(l, c2); if (!(q > 0)) return; var x = ref(l.lib, l.size); x.q[l.client] = (x.q[l.client] || 0) + q; x.tot += q; });
  /* seulement les clients qui ont des quantités dans cette commande (FLÉCHÉS, VESTIAIRES… vides : colonne retirée) (26/11/2026) */
  var clsQ = cls.filter(function(c){ return Object.keys(R).some(function(k){ return R[k].q[c] > 0; }); }); if (clsQ.length) cls = clsQ;
  var SV = CM ? null : suiviCommande(e, lot), cols = SV ? SV.cols : [];
  if (SV) Object.keys(SV.R).forEach(function(k){ var p = k.split("|"), r = SV.R[k]; if (Object.keys(r.ex).some(function(id){ return r.ex[id]; }) || r.av) ref(p[0], p[1]); });
  var statuts = ((S.lots[lot] || {}).statuts) || {};
  var refs = Object.keys(R).map(function(k){ return R[k]; }).sort(function(a, b){ return ((a.lib in lo ? lo[a.lib] : 999) - (b.lib in lo ? lo[b.lib] : 999)) || (a.lib < b.lib ? -1 : a.lib > b.lib ? 1 : sizeIdx(a.size) - sizeIdx(b.size)); });
  /* colonnes */
  /* colonnes Statut et « Emballés, prêts à expédier » masquées quand elles sont vides (25/11/2026) */
  var hSt = !CM && refs.some(function(x){ return statuts[x.lib]; }), hEmb = !CM && refs.some(function(x){ return SV.chiffres(x.lib, x.size, x.tot).emballe > 0; });
  /* colonne « Total exporté » par taille (22/12/2026) : somme des colonnes d'export (et d'expédition hors export), juste après elles */
  var hTX = !CM && cols.length > 0;
  var cC = 3, cT = cC + cls.length, cTL = cT + 1, cSt = hSt ? cTL + 1 : -1, cE = cTL + 1 + (hSt ? 1 : 0), cTX = hTX ? cE + cols.length : -1, cEmb = hEmb ? cE + cols.length + (hTX ? 1 : 0) : -1, cR = cE + cols.length + (hTX ? 1 : 0) + (hEmb ? 1 : 0), L = colName;
  var cS0 = hSt ? cSt : cE;   /* première colonne du SUIVI */
  var g = {cols:[22, 34, 11].concat(cls.map(function(){ return 9; })).concat([9, 9]).concat(hSt ? [14] : []).concat(cols.map(function(){ return 12; })).concat(hTX ? [11] : []).concat(CM ? [] : (hEmb ? [15, 9] : [9])), rows:[], merges:[], plein:true, onePage:true};
  var Tt = {b:1, sz:11, al:"c", bd:"m", bg:"DDEBF7"}, H = {b:1, sz:10, al:"c", bd:"m", bg:"1F3864", fg:"FFFFFF", wrap:1};
  var dRef = e ? e.d : today(), lm = lotMonth(lot), mois = MOIS[lm ? lm.m - 1 : +dRef.slice(5, 7) - 1], annee = opt.annee || (lignes[0] || {}).year || (lm ? lm.y : dRef.slice(0, 4));
  gset(g, 0, 0, "Commande: " + (typeof libelleCommande === "function" && libelleCommande(lot) ? libelleCommande(lot) : mois), Tt); gset(g, 0, 1, "", Tt); gset(g, 1, 0, "", Tt); gset(g, 1, 1, "", Tt); gmerge(g, 0, 0, 1, 1);
  gset(g, 0, 2, "LOT", {b:1, sz:10, al:"c", bd:"m", bg:"DDEBF7", fg:"C00000"}); gset(g, 1, 2, lot, {b:1, sz:10, al:"c", bd:"m", bg:"DDEBF7"});
  for (var k = cC; k <= cTL; k++){ gset(g, 0, k, k === cC ? "ANNEE" : "", Tt); gset(g, 1, k, k === cC ? String(annee) : "", Tt); }
  gmerge(g, 0, cC, 0, cTL); gmerge(g, 1, cC, 1, cTL);
  if (!CM){ for (k = cS0; k <= cR; k++){ gset(g, 0, k, k === cS0 ? "SUIVI" : "", Tt); gset(g, 1, k, "", Tt); }
    gmerge(g, 0, cS0, 1, cR); }
  g.rows[0].h = 18; g.rows[1].h = 16;
  ["Model", "LIBELLE", "Taille"].concat(cls).concat(["Total", "Total"]).concat(hSt ? ["Statut"] : [])
    .concat(cols.map(function(c){ return SV.titreCol(c); })).concat(hTX ? ["Total\nexporté"] : []).concat(CM ? [] : (hEmb ? [SV.titreEmb, "Reste"] : ["Reste"]))
    .forEach(function(h, i){ gset(g, 2, i, h, H); });
  g.rows[2].h = CM ? 28 : 40;
  var r = 3, deb = 4, pm = null, tm = {}, pl = null, tl = {}, mt = 3, lt = 3, C = {sz:10, al:"c", bd:"t"}, tCtl = 0, ctlNote = [];
  refs.forEach(function(x){
    var rr = r + 1, col = couleurLib(x.lib), mod = modelOf(x.lib) || x.lib;
    if (mod !== pm){ mt = r; pm = mod; } tm[mt] = r;
    if (x.lib !== pl){ lt = r; pl = x.lib; } tl[lt] = r;
    gset(g, r, 0, r === mt ? mod : "", {b:1, sz:10, al:"c", bd:"t", wrap:1});
    gset(g, r, 1, x.lib, {sz:9, al:"l", bd:"t", bg:col[0], fg:col[1]});
    gset(g, r, 2, x.size, {b:1, sz:10, al:"c", bd:"t"});
    cls.forEach(function(c, i){ gset(g, r, cC + i, x.q[c] || "", C); });
    gset(g, r, cT, x.tot || "", {b:1, sz:10, al:"c", bd:"t"}); if (cls.length) g.rows[r].cells[cT].f = "SUM(" + L(cC) + rr + ":" + L(cT - 1) + rr + ")";
    gset(g, r, cTL, "", {b:1, sz:12, al:"c", bd:"t"});
    if (!CM){
      var ch = SV.chiffres(x.lib, x.size, x.tot), rx = SV.R[x.lib + "|" + x.size] || {ex:{}, av:0};
      if (hSt) gset(g, r, cSt, "", {b:1, sz:10, al:"c", bd:"t", wrap:1});
      var sTX = 0;
      cols.forEach(function(c, i){ var v = rx.ex[c.id] || 0; sTX += v; gset(g, r, cE + i, v || "", c.av ? C : {b:1, sz:10, al:"c", bd:"t"}); });
      if (hTX){ gset(g, r, cTX, sTX || "", {b:1, sz:10, al:"c", bd:"t", bg:"E2EFDA"}); g.rows[r].cells[cTX].f = "SUM(" + L(cE) + rr + ":" + L(cTX - 1) + rr + ")"; }
      if (hEmb) gset(g, r, cEmb, ch.emballe || "", {b:1, sz:10, al:"c", bd:"t"});
      tCtl += ch.controle; if (ch.controle) ctlNote.push({lib:x.lib, size:x.size, q:ch.controle});
      /* les pièces contrôlées (pas encore emballées) n'ont pas de colonne : elles sont retirées du reste (16/11/2026) */
      gset(g, r, cR, ch.reste, {b:1, sz:10, al:"c", bd:"t"});
      /* reste = total − total exporté − emballés (le « Total exporté » remplace la somme des colonnes d'export) */
      g.rows[r].cells[cR].f = "MAX(0," + L(cT) + rr + (hTX ? "-" + L(cTX) + rr : "") + (hEmb ? "-" + L(cEmb) + rr : "") + (ch.controle ? "-" + ch.controle : "") + ")";
    }
    g.rows[r].h = 15; r++;
  });
  Object.keys(tm).forEach(function(t){ if (tm[t] > +t) gmerge(g, +t, 0, tm[t], 0); });
  Object.keys(tl).forEach(function(t){ var a = +t, b = tl[t], s2 = 0; refs.slice(a - 3, b - 2).forEach(function(x){ s2 += x.tot; });
    g.rows[a].cells[cTL].v = s2 || ""; g.rows[a].cells[cTL].f = "SUM(" + L(cT) + (a + 1) + ":" + L(cT) + (b + 1) + ")"; if (b > a) gmerge(g, a, cTL, b, cTL);
    if (hSt){ g.rows[a].cells[cSt].v = statuts[g.rows[a].cells[1].v] || ""; if (b > a) gmerge(g, a, cSt, b, cSt); } });
  var fin = r, TT = {b:1, sz:11, al:"c", bd:"m", bg:"EEEEEE"};
  gset(g, r, 0, "TOTAL", {b:1, sz:11, al:"l", bd:"m", bg:"EEEEEE"}); gset(g, r, 1, "", TT); gset(g, r, 2, "", TT); gmerge(g, r, 0, r, 2);
  for (k = cC; k <= (CM ? cTL : cR); k++){
    if (!CM && k === cSt){ gset(g, r, k, "", TT); continue; }
    var sv = 0; for (var i2 = 3; i2 < fin; i2++){ var cv = g.rows[i2].cells[k]; if (cv && typeof cv.v === "number") sv += cv.v; }
    gset(g, r, k, sv, k === cR || (CM && k === cTL) ? {b:1, sz:11, al:"c", bd:"m", bg:"EEEEEE", fg:"C00000"} : k === cTX ? {b:1, sz:11, al:"c", bd:"m", bg:"C6E0B4"} : TT); g.rows[r].cells[k].f = "SUM(" + L(k) + deb + ":" + L(k) + fin + ")";
  }
  /* TOTAL du reste = somme des restes des lignes (23/11/2026) : les pièces en trop sur une taille
     (ex. 59 expédiées pour 55 commandées) ne diminuent plus le reste des autres tailles. */
  g.rows[r].h = 18; g.sticky = 3;
  /* renvoi sous le tableau : pièces contrôlées pas encore emballées (déjà retirées du reste, sans colonne à elles) */
  if (!CM && ctlNote.length){
    var last = cR, par = {}, ordre = [];
    ctlNote.forEach(function(n){ if (!par[n.lib]){ par[n.lib] = []; ordre.push(n.lib); } par[n.lib].push(n.size + " : " + n.q); });
    r += 2; gset(g, r, 0, "Contrôlés, pas encore emballés (déjà déduits du reste) — " + tCtl + " pièce" + (tCtl > 1 ? "s" : ""), {b:1, sz:10, al:"l"}); gmerge(g, r, 0, r, last); g.rows[r].h = 16;
    ordre.forEach(function(lib){ r++; gset(g, r, 0, "• " + nomDoc(lib) + " — " + par[lib].join(" · "), {sz:10, al:"l"}); gmerge(g, r, 0, r, last); g.rows[r].h = 15; });
  }
  return g;
}
/* état de la commande (tout le lot, tous ses exports) : depuis le suivi, la commande ou l'archive */
window.etatCommande = function(lot, mode){
  if (!lot){ toast("Choisissez la commande (lot)."); return; }
  if (!S.lines.some(function(l){ return l.lot === lot; })){ toast("Aucune ligne de commande pour " + lot + "."); return; }
  var g = etatCommandeGrid(null, lot), nom = nomFichier("Etat_commande_" + lot + "_" + today().replace(/-/g, ""));
  if (mode === "pdf") return saveFile(nom + ".pdf", pdfBuild([g]));
  if (mode === "xlsx") return saveFile(nom + ".xlsx", xlsxBuild([{name:"Etat " + lot, grid:g, first:1}]));
  imprimerDoc(GRL_CSS + grilleHtml(g), "A4 " + oriUnePage(g), "10mm", nom);
};
window.etatCommandeBoutons = function(lot){
  return el("div", {class:"actions xp-etat"}, el("span", {class:"mut", style:"align-self:center;font-weight:700", text:"📋 État de commande :"}),
    el("button", {class:"btn small sec", text:"🖨 Imprimer", onclick:function(){ window.etatCommande(lot, "print"); }}),
    el("button", {class:"btn small sec", text:"📕 PDF", onclick:function(){ window.etatCommande(lot, "pdf"); }}),
    el("button", {class:"btn small sec", text:"📗 Excel", onclick:function(){ window.etatCommande(lot, "xlsx"); }}));
};
function etatsCommandes(e){ return lotsExport(e).map(function(lot){ return {lot:lot, grid:etatCommandeGrid(e, lot)}; }); }
function etatGridX(e, colis){
  var D = totalDonneesExport(e, colis), g = {cols:[40, 13, 15, 13, 17], rows:[], merges:[], onePage:true}, r = 0, H = {b:1, sz:10, al:"c", bd:"t", bg:"EEEEEE"}, Cc = {sz:10, al:"c", bd:"t"};
  gset(g, r, 0, "État des commandes " + e.cl + " après l'export N°" + e.n + " du " + dmyL(e.d), {b:1, sz:12, al:"l"}); gmerge(g, r, 0, r, 4); r += 2;
  D.etat.forEach(function(E){
    gset(g, r, 0, "Commande " + E.lot, {b:1, sz:11, al:"l"}); gmerge(g, r, 0, r, 4); r++;
    ["Modèle / taille", "Commandé", "Expédié avant", "Cet export", "Reste à expédier"].forEach(function(h, k){ gset(g, r, k, h, H); }); r++;
    E.rows.forEach(function(x){ var t = function(v){ return v === null ? "—" : v; }; gset(g, r, 0, x.nom, {sz:10, al:"l", bd:"t"}); gset(g, r, 1, t(x.cde), Cc); gset(g, r, 2, t(x.av), Cc); gset(g, r, 3, x.ce, {b:1, sz:10, al:"c", bd:"t"}); gset(g, r, 4, t(x.reste), Cc); r++; });
    gset(g, r, 0, "Total " + E.lot, {b:1, sz:10, al:"l", bd:"t", bg:"EEEEEE"}); [E.T.cde, E.T.av, E.T.ce, E.T.reste].forEach(function(q, k){ gset(g, r, 1 + k, q, H); }); r += 2;
  });
  return g;
}
var GRL_CSS = '<style>#pk-doc-zone table.grl{width:100%;border-collapse:collapse;font-size:9pt}#pk-doc-zone table.grl td{padding:1.2mm 1.8mm;line-height:1.3}#pk-doc-zone table.grl tr{break-inside:avoid;page-break-inside:avoid}#pk-doc-zone .grl-saut{break-before:page;page-break-before:always}#pk-doc-zone .grl-recap{margin-top:8mm;break-inside:avoid;page-break-inside:avoid}</style>';
function suffixe(){ return ui.xpSansLot ? "_sans_lot" : ""; }
/* ---------- bon de livraison ALLOGA (11/12/2026, modèle BL 26-029) ----------
   Ce qui part dans l'export, par lot, modèle et taille, avec la date de péremption (3 ans après le mois du lot, au 1er du mois
   suivant) et le code labo. N° BL « AA/NNN » : proposé à la suite du dernier, modifiable, gardé avec l'export. Sans les packagings. */
var BL_EXPEDITEUR = ["Société TEK-TREND", "Rue Sakiet Sidi Youssef", "Sahline 5012 – Monastir – Tunisie", "Tél. : 00216 73 525 567"];
var BL_CLIENT = "PERCKO 178 Rue du Faubourg Saint Denis – 75010 PARIS", BL_CODE_LABO = "444";
/* N° BL = N° de la facture de l'export sans « FA » (FA26/032 → 26/032) ; sans facture : le N° saisi à la main */
function blFacture(e){
  if (typeof HOST === "undefined" || !HOST || typeof HOST.apercuFacture !== "function") return "";
  /* la facture de cet export, sinon celle d'un export du même jour (une seule facture pour NEOLYS + ALLOGA) */
  var L = [e].concat(exportsDuJour(e).filter(function(x){ return x.id !== e.id; }));
  for (var i = 0; i < L.length; i++){ try { var F = HOST.apercuFacture(demandeFacture(L[i])); if (F && F.existe && F.numero) return String(F.numero); } catch (x){} }
  return "";
}
function blNumero(e){ var f = blFacture(e); return f ? f.replace(/^[A-Za-z]+\s*/, "") : String(e.bl || "").trim(); }
function blGrid(e){
  var colis = sansPacks(colisExport(e)), q = {}, cles = [], lo = libOrder();
  colis.forEach(function(c){ c.items.forEach(function(x){ var k = (x.lot || "") + "|" + x.lib + "|" + x.size; if (!(k in q)){ q[k] = 0; cles.push({k:k, lot:x.lot || "", lib:x.lib, size:x.size}); } q[k] += x.q; }); });
  cles.sort(function(a, b){ var A = libBase(a.lib), B = libBase(b.lib); return (a.lot < b.lot ? -1 : a.lot > b.lot ? 1 : 0) || ((A in lo ? lo[A] : 999) - (B in lo ? lo[B] : 999)) || (a.lib < b.lib ? -1 : a.lib > b.lib ? 1 : 0) || sizeIdx(a.size) - sizeIdx(b.size); });
  var lots = lotsExport(e), dest = e.dest || destDefaut(e.cl), D = [dest.nom].concat(dest.lignes || []).concat(dest.tel ? ["Tél. : " + dest.tel] : []);
  /* 12/12/2026 : en paysage, colonnes du milieu élargies, un lot (et sa date d'expiration) par ligne */
  var g = {cols:[16, 40, 18, 20, 22, 17], rows:[], merges:[], plein:true, onePage:false, landscape:true};
  var T = {b:1, sz:12.5, bg:"D9E1F2", al:"l", bd:"m"}, V = {sz:12, al:"l", bd:"t"}, Lb = {b:1, sz:12, al:"l", bd:"t", bg:"EEF2F8", wrap:1}, Vc = {sz:12, al:"c", bd:"t"}, Vi = {sz:12.5, al:"c", bd:"t", wrap:1};
  gset(g, 0, 0, "BON DE LIVRAISON EXPORT ALLOGA DU " + dmyL(e.d), {b:1, sz:18, al:"c"}); gmerge(g, 0, 0, 0, 5); g.rows[0].h = 30;
  var info = [["N° BL", blNumero(e) || "—"], ["Date", dmyL(e.d)], ["N° de lot", lots.join("\n") || "—"], ["Date d'expiration", lots.map(peremption).filter(Boolean).join("\n")], ["Code labo", BL_CODE_LABO]];
  gset(g, 2, 0, "EXPÉDITEUR", T); gset(g, 2, 1, "", T); gmerge(g, 2, 0, 2, 1);
  gset(g, 2, 4, "DESTINATAIRE", T); gset(g, 2, 5, "", T); gmerge(g, 2, 4, 2, 5);
  /* adresses (11/12/2026) : un seul cadre, ligne après ligne, sans traits entre les lignes ; colonnes du milieu inchangées */
  var AD = {sz:12, al:"l", bd:"t", wrap:1};
  for (var i = 0; i < 5; i++){ var r = 2 + i;
    if (i){ gset(g, r, 0, i === 1 ? BL_EXPEDITEUR.join("\n") : "", AD); gset(g, r, 1, "", AD); gset(g, r, 4, i === 1 ? D.join("\n") : "", AD); gset(g, r, 5, "", AD); }
    gset(g, r, 2, info[i][0], Lb); gset(g, r, 3, info[i][1], Vi); g.rows[r].h = Math.max(20, Math.ceil(Math.max(BL_EXPEDITEUR.length, D.length) * 14.5 / 4), String(info[i][1]).split("\n").length * 15 + 4); }
  gmerge(g, 3, 0, 6, 1); gmerge(g, 3, 4, 6, 5);
  gset(g, 9, 0, "CLIENT", T); for (var j = 1; j < 6; j++) gset(g, 9, j, "", T); gmerge(g, 9, 0, 9, 5);
  gset(g, 10, 0, BL_CLIENT, {sz:12.5, al:"l", bd:"t"}); for (j = 1; j < 6; j++) gset(g, 10, j, "", {bd:"t"}); gmerge(g, 10, 0, 10, 5);
  var H = {b:1, sz:12, al:"c", bd:"m", bg:"D9E1F2"};
  ["N° de lot", "Référence / Désignation", "Taille", "Quantité", "Date d'expiration", "Code labo"].forEach(function(h, k){ gset(g, 12, k, h, H); });
  var r = 13, deb = 14, tot = 0;
  cles.forEach(function(x){ var n = q[x.k]; tot += n;
    gset(g, r, 0, x.lot, Vc); gset(g, r, 1, String(x.lib).replace(/_/g, "-"), V); gset(g, r, 2, x.size === "TU" ? "Unique" : x.size, Vc); gset(g, r, 3, n, Vc);
    gset(g, r, 4, peremption(x.lot), Vc); gset(g, r, 5, BL_CODE_LABO, Vc); g.rows[r].h = 18; r++; });
  gset(g, r, 0, "TOTAL", {b:1, sz:12.5, al:"c", bd:"m"}); gset(g, r, 1, "", {bd:"m"}); gset(g, r, 2, "", {bd:"m"}); gmerge(g, r, 0, r, 2);
  gset(g, r, 3, tot, {b:1, sz:12.5, al:"c", bd:"m"}); if (r > deb - 1) g.rows[r].cells[3].f = "SUM(D" + deb + ":D" + r + ")"; g.rows[r].h = 18;
  g.sticky = 13;
  return g;
}
function imprimerX(e, quoi, o){
  var colis = colisExport(e), pp = etqChoix(), lot = libelleLots(e), sl = !!ui.xpSansLot, suf = suffixe();
  avecDest(e, function(){
    if (quoi === "fiches") return imprimerDoc(docCartonsHtml(e.cl, colis, pp, lot), etqFormat(), "8mm", titreFichier(e, "Fiches_cartons"));
    if (quoi === "colis"){ var gc = colisageGridX(e, colis, sl); if (o){ gc.landscape = o === "landscape"; gc.fixeOri = true; } var oc = oriUnePage(gc); return imprimerDoc(GRL_CSS + grilleHtml(gc), "A4 " + oc, "10mm", titreFichier(e, "Colisage") + suf); }
    if (quoi === "total"){ if (o) setOri("tot", o); return imprimerDoc(totalHtml(e, colis, sl), "A4 " + ori("tot"), "10mm", titreFichier(e, "Liste_total") + suf); }
    if (quoi === "bl"){ return imprimerDoc(GRL_CSS + grilleHtml(blGrid(e)), "A4 landscape", "10mm", nomDocX(e, "bl")); }
    if (quoi === "recap"){ if (o) setOri("rec", o); var gr = totalExportGrid(e, colis, sl, true); gr.landscape = ori("rec") === "landscape"; return imprimerDoc(GRL_CSS + grilleHtml(gr), "A4 " + ori("rec"), "10mm", titreRecap(e) + suf); }
    if (quoi === "etat"){ var oe = o || "portrait", ets = etatsCommandes(e); ets.forEach(function(x){ x.grid.landscape = oe === "landscape"; x.grid.fixeOri = true; }); return imprimerDoc(GRL_CSS + ets.map(function(x, i){ return '<div' + (i ? ' class="grl-saut"' : '') + '>' + grilleHtml(x.grid) + '</div>'; }).join(""), "A4 " + oe, "10mm", titreFichier(e, "Etat_commandes")); }
  });
}
/* un document de l'export, en feuilles (Excel) ou en pages (PDF) : chacun à part */
var DOCS = {fiches:"Fiches_cartons", colis:"Colisage", total:"Liste_total", recap:"Recapitulatif", bl:"BL", etat:"Etat_commandes"};
function titreRecap(e){ return nomFichier("Recapitulatif_" + exportsDuJour(e).map(function(x){ return "Export" + x.n + "_" + x.cl; }).join("_") + "_" + e.d.replace(/-/g, "")); }
function feuillesDoc(e, quoi, o){
  var f = feuillesDocBrut(e, quoi);
  /* orientation choisie (onglet Documents) : tous les documents sauf les fiches cartons */
  if (o && quoi !== "fiches") f.forEach(function(x){ x.grid.landscape = o === "landscape"; x.grid.fixeOri = true; });
  return f;
}
function feuillesDocBrut(e, quoi){
  var colis = colisExport(e), sl = !!ui.xpSansLot;
  if (quoi === "fiches"){ var f = fichesCartonsGrid(libelleLots(e), e.cl, colis, etqModeGrille()); f.grid.img = logoOctets(); f.grid.anchors = f.anchors;
    return [{name:"Fiches cartons", grid:f.grid, first:1, image:{data:logoOctets(), ext:"jpeg"}, anchors:f.anchors}]; }
  if (quoi === "colis") return [{name:"Liste de colisage", grid:colisageGridX(e, colis, sl)}];
  if (quoi === "total") return [{name:"Liste total", grid:totalExportGrid(e, colis, sl)}];
  if (quoi === "recap") return [{name:"Récapitulatif", grid:totalExportGrid(e, colis, sl, true)}];
  if (quoi === "bl"){ return [{name:"Bon de livraison", grid:blGrid(e)}]; }
  return etatsCommandes(e).map(function(x){ return {name:"Etat " + x.lot, grid:x.grid}; });
}
function nomDocX(e, quoi){ if (quoi === "bl") return nomFichier("BL_" + (blNumero(e) || "sans_numero").replace("/", "-") + "_Export" + e.n + "_" + e.cl); return (quoi === "recap" ? titreRecap(e) : titreFichier(e, DOCS[quoi])) + (quoi === "colis" || quoi === "total" || quoi === "recap" ? suffixe() : ""); }
function pdfDoc(e, quoi, o){ avecDest(e, function(){ saveFile(nomDocX(e, quoi) + ".pdf", pdfBuild(feuillesDoc(e, quoi, o).map(function(f){ return f.grid; }))); }); }
function excelDoc(e, quoi, o){ avecDest(e, function(){ saveFile(nomDocX(e, quoi) + ".xlsx", xlsxBuild(feuillesDoc(e, quoi, o))); }); }
function niceLabelX(e){
  var colis = colisExport(e);
  avecDest(e, function(){
    var rows = [NL_CHAMPS].concat(niceLabelLignes(libelleLots(e), e.cl, colis)   /* avec les packagings, comme dans le carton (10/12/2026) */);
    var g = {cols:NL_CHAMPS.map(function(h){ return Math.max(12, h.length + 2); }), rows:[], merges:[]};
    rows.forEach(function(r, i){ r.forEach(function(v, k){ gset(g, i, k, v, {sz:10}); }); });
    saveFile(titreFichier(e, "NiceLabel_cartons") + ".xlsx", xlsxBuild([{name:"Feuil1", grid:g, first:1}]));
  });
}
/* ---- Mail d'expédition (12/12/2026) : le mail explicatif envoyé avec chaque expédition, au modèle de l'utilisateur ----
   Tous les exports de la même date d'enlèvement (NEOLYS d'abord), cartons par export (ALLOGA : pastilles bleues),
   pièces (sans les packs), et les exceptions : packagings et cartons qui les contiennent. Pas de poids.
   Pièces jointes : la liste total de chaque export + le BL si un export ALLOGA. Le texte reste modifiable avant l'envoi. */
function plages(ns){ ns = ns.slice().sort(function(a, b){ return a - b; }); var o = [], i = 0;
  while (i < ns.length){ var j = i; while (j + 1 < ns.length && ns[j + 1] === ns[j] + 1) j++; o.push(j === i ? String(ns[i]) : j === i + 1 ? ns[i] + ", " + ns[j] : ns[i] + " à " + ns[j]); i = j + 1; }
  return o.length > 1 ? o.slice(0, -1).join(", ") + " et " + o[o.length - 1] : (o[0] || ""); }
function entierFr(n){ return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " "); }
function mailPrenom(){ try { return localStorage.getItem("pk_mail_prenom") || "Corine"; } catch(x){ return "Corine"; } }
function mailExpedition(e, prenom){
  var exs = exportsDuJour(e), L = [], packsTxt = [];
  L.push("Bonjour " + (prenom || "") + ",");
  L.push("veuillez trouver ci-joint l'état des exportations réalisées pour " + exs.map(function(x){ return x.cl; }).filter(function(c, i, a){ return a.indexOf(c) === i; }).join(" et ") + " :");
  exs.forEach(function(x){
    var colis = colisExport(x), nums = colis.map(function(c){ return c.n; }), pcs = colis.reduce(function(s, c){ return s + (+c.q || 0); }, 0), pk = {}, ctPk = [];
    x.cartons.forEach(function(c){ var p = packsDe(c); if (p.length){ ctPk.push(c.n); p.forEach(function(y){ var nm = nomPack(y[0]); pk[nm] = (pk[nm] || 0) + y[1]; }); } });
    L.push("");
    L.push("Informations pour " + x.cl + (exs.filter(function(y){ return y.cl === x.cl; }).length > 1 ? " (export N°" + x.n + ")" : "") + " :");
    L.push("- " + nums.length + " carton" + (nums.length > 1 ? "s" : "") + (nums.length ? ", numérotés " + (nums.length > 1 ? "de " + plages(nums).replace(/^(\d+) à (\d+)$/, "$1 à $2") : "N°" + nums[0]) : "") + (x.cl === "ALLOGA" ? ", identifiés avec des pastilles bleues" : ""));
    L.push("- " + entierFr(pcs) + " pièce" + (pcs > 1 ? "s" : "") + (lotsExport(x).length ? " (lot" + (lotsExport(x).length > 1 ? "s " : " ") + lotsExport(x).join(", ") + ")" : ""));
    if (x.cl === "ALLOGA" && blNumero(x)) L.push("- Bon de livraison N°" + blNumero(x));
    var tot = Object.keys(pk).reduce(function(a, k){ return a + pk[k]; }, 0);
    if (tot){
      packsTxt.push("");
      packsTxt.push("Tous les packs (" + entierFr(tot) + " pack" + (tot > 1 ? "s" : "") + ") sont répartis dans " + ctPk.length + " carton" + (ctPk.length > 1 ? "s" : "") + " de l'export " + x.cl + ", " + (ctPk.length > 1 ? "numérotés de " + plages(ctPk) : "le carton N°" + ctPk[0]) + ", avec la référence ESAT apposée sur les packs :");
      Object.keys(pk).sort(function(a, b){ return pk[b] - pk[a]; }).forEach(function(k){ packsTxt.push(entierFr(pk[k]) + " pack" + (pk[k] > 1 ? "s" : "") + " " + k.replace(/^PACKS?\s+/i, "")); });
    }
  });
  L = L.concat(packsTxt);
  var pj = exs.map(function(x){ return "Liste total " + x.cl + (exs.filter(function(y){ return y.cl === x.cl; }).length > 1 ? " N°" + x.n : ""); });
  exs.forEach(function(x){ if (x.cl === "ALLOGA") pj.push("Bon de livraison ALLOGA"); });
  L.push(""); L.push("Pièces jointes : " + pj.join(", ") + ".");
  L.push(""); L.push("Cordialement,");
  return {objet:"Export du " + dmyL(e.d) + " – " + exs.map(function(x){ return x.cl; }).join(" / "), texte:L.join("\n"), exs:exs};
}
function mailCarte(e){
  var prenomI = el("input", {type:"text", class:"xp-kg", value:mailPrenom(), style:"width:120px", title:"Prénom du destinataire (gardé pour la prochaine fois)"});
  var M = mailExpedition(e, prenomI.value);
  var obj = el("input", {type:"text", value:M.objet, style:"width:100%;box-sizing:border-box;padding:6px 8px;border:1px solid var(--bd,#ccd);border-radius:8px", "data-mail-objet":"1"});
  var ta = el("textarea", {"data-mail":"1", style:"width:100%;box-sizing:border-box;min-height:300px;font:13px/1.45 inherit;padding:8px;border:1px solid var(--bd,#ccd);border-radius:8px;white-space:pre-wrap"});
  ta.value = M.texte;
  prenomI.addEventListener("change", function(){ try { localStorage.setItem("pk_mail_prenom", prenomI.value.trim()); } catch(x){} ta.value = mailExpedition(e, prenomI.value.trim()).texte; });
  function copier(){
    (navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(ta.value) : Promise.reject()).then(function(){ toast("Texte du mail copié"); }, function(){ ta.select(); try { document.execCommand("copy"); toast("Texte du mail copié"); } catch(x){ toast("Sélectionnez le texte et copiez-le"); } }); }
  /* Gmail (12/12/2026) : nouveau message Gmail déjà rempli (objet + texte).
     Téléphone Android : l'application Gmail directement (lien « intent », repli sur le site si elle manque) ;
     iPhone : l'application Gmail (googlegmail://), puis le site si rien ne s'ouvre ; ordinateur : le site, nouvel onglet. */
  function ouvrir(){ var su = encodeURIComponent(obj.value), bo = encodeURIComponent(ta.value), ua = navigator.userAgent || "";
    var web = "https://mail.google.com/mail/?view=cm&fs=1&su=" + su + "&body=" + bo;
    function aller(u, cible){ var a = document.createElement("a"); a.href = u; a.target = cible; a.rel = "noopener"; document.body.appendChild(a); a.click(); a.remove(); }
    if (/Android/i.test(ua)){ aller("intent:?subject=" + su + "&body=" + bo + "#Intent;scheme=mailto;package=com.google.android.gm;S.browser_fallback_url=" + encodeURIComponent(web) + ";end", "_top"); return; }
    if (/iPhone|iPad|iPod/i.test(ua)){ var parti = false, f = function(){ parti = true; }; window.addEventListener("pagehide", f); document.addEventListener("visibilitychange", f);
      aller("googlegmail:///co?subject=" + su + "&body=" + bo, "_top");
      setTimeout(function(){ window.removeEventListener("pagehide", f); document.removeEventListener("visibilitychange", f); if (!parti && document.visibilityState === "visible") aller(web, "_blank"); }, 1600); return; }
    var w = null; try { w = window.open(web, "_blank", "noopener"); } catch(x){}
    if (!w) aller(web, "_blank"); }
  function pj(){ M.exs.forEach(function(x, i){ setTimeout(function(){ pdfDoc(x, "total", ori("tot")); }, i * 700); });
    M.exs.forEach(function(x, i){ if (x.cl === "ALLOGA") setTimeout(function(){ pdfDoc(x, "bl"); }, (M.exs.length + i) * 700); }); }
  return el("div", {class:"xp-mail", style:"margin-top:10px;display:flex;flex-direction:column;gap:8px"},
    el("label", {class:"mut", style:"display:flex;gap:6px;align-items:center"}, "Bonjour", prenomI),
    el("label", {class:"mut"}, "Objet"), obj, ta,
    el("div", {style:"display:flex;gap:8px;flex-wrap:wrap"},
      el("button", {class:"btn small", text:"📋 Copier le texte", onclick:copier}),
      el("button", {class:"btn small sec", text:"✉️ Ouvrir dans Gmail", "data-gmail":"1", onclick:ouvrir}),
      el("button", {class:"btn small sec", text:"📎 Pièces jointes (PDF)", title:"Télécharge la liste total de chaque export" + (M.exs.some(function(x){ return x.cl === "ALLOGA"; }) ? " et le bon de livraison ALLOGA" : ""), onclick:pj})),
    el("div", {class:"mut", style:"font-size:12px"}, "Gmail ne peut pas joindre les fichiers tout seul : téléchargez les pièces jointes puis ajoutez-les au mail (trombone 📎)."));
}
function docsCard(e){
  var sansLot = !!ui.xpSansLot;
  var c = el("div", {class:"card cartons"}, el("h2", {text:"Documents de l'export"}));
  var sl = el("div", {class:"seg", style:"flex-wrap:wrap"}, el("span", {class:"mut", style:"align-self:center;font-weight:600", text:"Colisage et liste total :"}));
  [[false, "Avec les lots (par commande)"], [true, "Sans lot"]].forEach(function(o){ sl.appendChild(el("button", {class:sansLot === o[0] ? "on" : "", text:o[1], onclick:function(){ ui.xpSansLot = o[0]; render(true); }})); });
  c.appendChild(sl);
  var pp = etqChoixUI();
  var docs = [
    ["fiches", "📦 Fiches cartons", "Une fiche à coller sur chaque carton", pp],
    ["colis", "📋 Liste de colisage", sansLot ? "Sans N° de commande" : "Avec le N° de commande de chaque ligne", oriSeg("col"), "col"],
    ["total", "🧾 Liste total", "Cet export (" + e.cl + ")" + (sansLot ? "" : ", une colonne par commande"), oriSeg("tot"), "tot"],
    ["recap", "📑 Récapitulatif du " + dmyL(e.d), "Détaillé, tous les exports de cette date : " + exportsDuJour(e).map(function(x){ return "N°" + x.n + " " + x.cl; }).join(" + "), oriSeg("rec"), "rec"]
  ];
  if (e.cl === "ALLOGA"){
    var blF = blFacture(e), blI = el("input", {type:"text", class:"xp-kg", value:blNumero(e), "data-bl":"1", style:"width:90px", placeholder:"AA/NNN",
      title:blF ? "N° de la facture " + blF + " (sans « FA »)" : "Pas encore de facture : N° à saisir à la main"});
    if (blF) blI.disabled = true;
    blI.addEventListener("change", function(){ var v = blI.value.trim(); commit(function(){ if (v) e.bl = v; else delete e.bl; }, v ? "N° BL : " + v : "N° BL effacé"); });
    docs.splice(0, 0, ["bl", "🚚 Bon de livraison", "Par lot et taille, péremption et code labo " + BL_CODE_LABO, el("label", {class:"mut", style:"display:flex;gap:6px;align-items:center;margin-top:4px;flex-wrap:wrap"}, "N° BL", blI, el("span", {style:"font-size:12px", text:blF ? "= facture " + blF : "= N° de la facture (pas encore créée)"}))]);
  }
  if (!sansLot) docs.push(["etat", "📊 État des commandes", "Au format de la commande : NEOLYS, ALLOGA, FLÉCHÉS, VESTIAIRES, total, exporté, reste", oriSeg("etat"), "etat"]);
  var L = el("div", {class:"xp-docs"});
  docs.forEach(function(d){
    L.appendChild(el("div", {class:"xp-doc", "data-doc":d[0]},
      el("div", {class:"xp-doc-i"}, el("div", {class:"xp-doc-n", text:d[1]}), el("div", {class:"mut xp-doc-s", text:d[2]}), d[3] || null),
      el("div", {class:"xp-doc-b"},
        el("button", {class:"btn small", text:"🖨 Imprimer", onclick:function(){ imprimerX(e, d[0], d[4] ? ori(d[4]) : undefined); }}),
        el("button", {class:"btn small sec", text:"📕 PDF", title:"Fichier PDF : s'imprime avec n'importe quel lecteur PDF", onclick:function(){ pdfDoc(e, d[0], d[4] ? ori(d[4]) : undefined); }}),
        el("button", {class:"btn small sec", text:"📗 Excel", onclick:function(){ excelDoc(e, d[0], d[4] ? ori(d[4]) : undefined); }}))));
  });
  var mailOuvert = ui.xpMail === e.id;
  L.appendChild(el("div", {class:"xp-doc", "data-doc":"mail", style:"flex-wrap:wrap"},
    el("div", {class:"xp-doc-i"}, el("div", {class:"xp-doc-n", text:"✉️ Mail d'expédition"}), el("div", {class:"mut xp-doc-s", text:"Explications pour le client : tous les exports du " + dmyL(e.d) + ", cartons, packagings, pièces jointes"})),
    el("div", {class:"xp-doc-b"}, el("button", {class:"btn small" + (mailOuvert ? " sec" : ""), "data-mail-btn":"1", text:mailOuvert ? "Fermer" : "Préparer le mail", onclick:function(){ ui.xpMail = mailOuvert ? null : e.id; render(true); }})),
    mailOuvert ? el("div", {style:"flex-basis:100%"}, mailCarte(e)) : null));
  L.appendChild(el("div", {class:"xp-doc", "data-doc":"nicelabel"},
    el("div", {class:"xp-doc-i"}, el("div", {class:"xp-doc-n", text:"🏷 Base NiceLabel"}), el("div", {class:"mut xp-doc-s", text:"Pour imprimer les étiquettes des cartons"})),
    el("div", {class:"xp-doc-b"}, el("button", {class:"btn small sec", text:"📗 Excel", onclick:function(){ niceLabelX(e); }}))));
  c.appendChild(L);
  return c;
}
/* pour les tests */
window.pkExports = {mailExpedition:mailExpedition, plages:plages, blGrid:blGrid, blNumero:blNumero, decalerCartons:decalerCartons, grilleHtml:grilleHtml, recapTotalGrid:recapTotalGrid, colisageGridX:colisageGridX, piecesFacture:piecesFacture, totalExportGrid:totalExportGrid, totalHtml:totalHtml, rattacherTout:rattacherTout, enregistrerCartonExport:enregistrerCartonExport, supprimerCartonExport:supprimerCartonExport, colisExport:colisExport, poidsAuto:poidsAuto, colisageGridX:colisageGridX, grilleHtml:grilleHtml, grlCss:function(){ return GRL_CSS; }, piecesFacture:piecesFacture, demandeFacture:demandeFacture, factureGrid:factureGrid, facturerExport:facturerExport, titreFichier:titreFichier, numerosManquants:numerosManquants, numeroLibre:numeroLibre, renumeroterCartons:renumeroterCartons, supprimerCartonExport:supprimerCartonExport, mvtsOrphelins:mvtsOrphelins, suiviCommande:suiviCommande, clientsColonnes:clientsColonnes, rattacher:rattacher, aRattacher:aRattacher, ligneDe:ligneDe, dispoLigne:dispoLigne, enregistrerCartonExport:enregistrerCartonExport, supprimerCartonExport:supprimerCartonExport, validerExport:validerExport, rouvrirExport:rouvrirExport, supprimerExport:supprimerExport, colisExport:colisExport, totalDonneesExport:totalDonneesExport, colisageHtml:colisageHtml, totalHtml:totalHtml, colisageGridX:colisageGridX, totalGridX:totalGridX, totalCommandeGrid:totalCommandeGrid, recapTotalGrid:recapTotalGrid, etatCommandeGrid:etatCommandeGrid, imprimerX:imprimerX, GRL_CSS:GRL_CSS, nomDocX:nomDocX, grilleExports:grilleExports, grilleHtml:grilleHtml, pdfDoc:pdfDoc, excelDoc:excelDoc, feuillesDoc:feuillesDoc, poidsAuto:poidsAuto, poidsDe:poidsDe};
})();
