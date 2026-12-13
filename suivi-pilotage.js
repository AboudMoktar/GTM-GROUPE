/* =====================================================================
   SUIVI PERCKO — PILOTAGE DE LA COMMANDE (onglet « Suivi », vue « Pilotage »)
   ---------------------------------------------------------------------
   Tableau de pilotage d'un lot : en-tête de la commande, chiffres clés, frise des
   étapes, puis une ligne par référence × taille × client avec les quantités de
   chaque étape (cumuls des mouvements du suivi), sous-totaux par modèle et total.
   - Reste à produire = quantité commandée − pièces déjà contrôlées, emballées ou expédiées
     (la plus avancée des trois ; jamais négatif ; 18/11/2026). Un surplus expédié est indiqué à part.
   - Avancement = pièces contrôlées, emballées ou expédiées (la plus avancée, au plus la commande)
     / quantité commandée (18/11/2026) ; « Terminée » reste réservé à une commande tout expédiée.
   - Tri, filtres, recherche, colonnes redimensionnables (largeurs gardées sur
     l'appareil), cases à cocher (pour les exports).
   Étape 1 : consultation. Les étapes « En assemblage (GADH) » et « Prêt à
   expédier » restent enregistrées mais n'ont pas de colonne.
   Chargé avant le script principal du suivi : n'utilise ses fonctions qu'à l'affichage.
   ===================================================================== */
(function(){
'use strict';
var CSS = [
  '.ph-head{display:flex;flex-wrap:wrap;gap:10px;align-items:stretch;margin:0 0 12px}',
  '.ph-titre{display:flex;align-items:center;gap:12px;background:#1d3557;color:#fff;border-radius:14px;padding:10px 16px;flex:1 1 280px}',
  '.ph-titre img{height:42px;width:auto;background:#fff;border-radius:8px;padding:3px 6px}.ph-titre b{display:block;font-size:20px;font-weight:800}.ph-titre span{font-size:14px;opacity:.9}',
  '.ph-info{display:flex;flex-direction:column;justify-content:center;gap:2px;background:var(--card);border:1px solid var(--line);border-radius:12px;padding:8px 14px;flex:0 1 auto;min-width:120px}',
  '.ph-info small{font-size:12px;color:var(--mut);font-weight:600}.ph-info b{font-size:16px;font-weight:800}.ph-info input{height:32px;padding:0 6px;font-size:14px;font-weight:700}',
  '.ph-etat{align-self:center;border-radius:99px;padding:8px 18px;font-weight:800;font-size:15px}.ph-etat.cours{background:#e7f1ff;color:#1d4f91}.ph-etat.fini{background:#dcf5e5;color:#11643a}.ph-etat.retard{background:#fde2e1;color:#b42318}.ph-etat.att{background:var(--sub);color:var(--mut)}',
  '.ph-kpis{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px;margin:0 0 12px}',
  '.ph-kpi{background:var(--card);border:1px solid var(--line);border-top:4px solid var(--c);border-radius:12px;padding:9px 11px}',
  '.ph-kpi small{display:block;font-size:12.5px;font-weight:700;color:var(--mut);min-height:30px}.ph-kpi b{display:block;font-size:21px;font-weight:800;font-variant-numeric:tabular-nums}',
  '.ph-kpi .p{font-size:13px;font-weight:700;color:var(--c)}.ph-bar{height:7px;border-radius:99px;background:var(--sub);overflow:hidden;margin-top:5px}.ph-bar i{display:block;height:100%;background:var(--c);border-radius:99px}',
  '.ph-frise{display:flex;align-items:flex-start;gap:0;overflow-x:auto;margin:0 0 12px;padding:6px 2px 2px}',
  '.ph-et{flex:1 0 92px;display:flex;flex-direction:column;align-items:center;text-align:center;position:relative;font-size:12.5px;font-weight:700}',
  '.ph-et:not(:last-child)::after{content:"";position:absolute;top:16px;left:calc(50% + 20px);right:calc(-50% + 20px);height:3px;background:var(--line);border-radius:3px}',
  '.ph-et.fait:not(:last-child)::after{background:#1f9254}.ph-et .o{width:34px;height:34px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:16px;font-weight:800;margin-bottom:4px;background:var(--sub);color:var(--mut);border:2px solid var(--line)}',
  '.ph-et.fait .o{background:#1f9254;color:#fff;border-color:#1f9254}.ph-et.cours .o{background:#fff3cd;color:#7a4b00;border-color:#d99a00}.ph-et span{color:var(--mut);font-weight:600;font-size:11.5px}',
  '.ph-outils{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:0 0 10px}.ph-outils input[type=search]{flex:1 1 220px;height:38px}.ph-outils select{height:38px;max-width:180px}',
  '.ph-sel{font-size:13px;font-weight:700;color:var(--mut)}',
  '.ph-tw{overflow:auto;max-height:72vh;border:1px solid var(--line);border-radius:12px;background:var(--card)}',
  '.ph-t{border-collapse:separate;border-spacing:0;table-layout:fixed;font-size:13px}',
  '.ph-t th{position:sticky;top:0;z-index:3;background:#1d3557;color:#fff;font-weight:700;font-size:12px;padding:7px 6px;text-align:center;line-height:1.2;white-space:normal;user-select:none;cursor:pointer;border-right:1px solid rgba(255,255,255,.15)}',
  '.ph-t th .rz{position:absolute;top:0;right:-3px;width:8px;height:100%;cursor:col-resize;z-index:4}.ph-t th .tri{font-size:10px;margin-left:2px}',
  '.ph-t td{padding:5px 6px;border-bottom:1px solid var(--line);border-right:1px solid var(--line);text-align:center;font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;background:var(--card)}',
  '.ph-t td.lib{font-weight:700}.ph-t tr.cochee td.lib{box-shadow:inset 4px 0 0 #e8b400}',
  '.ph-t td.g{text-align:left}.ph-t td.mod{font-weight:800;white-space:normal;background:#eef4fb;color:#1d3557;text-align:center;vertical-align:middle}',
  '.ph-t td.cou{font-weight:700;font-size:12px}.ph-t td.bad{background:#fde2e1;color:#b42318;font-weight:800}.ph-t td.ok{color:#11643a;font-weight:800}',
  '.ph-t tr.st td{background:#e3edf8;font-weight:800;color:#1d3557}.ph-t tr.tg td{background:#1d3557;color:#fff;font-weight:800;font-size:14px;border-color:#1d3557}',
  '.ph-lab{position:sticky;left:42px;display:inline-block}',
  '.ph-t tr.gh td{background:#eef4fb;color:#1d3557;font-weight:800;text-align:left}',
  '.ph-t tr.cochee td:not(.mod){background:#fffbe6}',
  '.ph-av{display:flex;align-items:center;gap:6px}.ph-av .ph-bar{flex:1;margin:0;height:9px}.ph-av b{min-width:42px;text-align:right;font-size:12.5px}',
  '.ph-t .sk{position:sticky;z-index:2}.ph-t th.sk{z-index:5}',
  '.ph-vide{padding:22px;text-align:center;color:var(--mut)}',
  '.ph-t td.e{padding:0;background:var(--edit)}.ph-t tr.cochee td.e{background:#fff0b3}',
  '.ph-in{width:100%;height:30px;border:0!important;border-radius:0;background:transparent!important;text-align:center;font:inherit;font-weight:700;font-variant-numeric:tabular-nums;padding:0 4px;min-height:0;box-shadow:none;color:inherit}',
  '.ph-in:focus{outline:2px solid #2563eb;outline-offset:-2px;background:#fff!important}.ph-t td.e.bad{background:#fde2e1}',
  /* saisie en attente de validation */
  '.ph-t td.e.chg{background:#ffd8a8!important;box-shadow:inset 0 0 0 2px #e8590c}',
  '.ph-t td.e.rg{background:#cfe2ff!important;box-shadow:inset 0 0 0 2px #2563eb}',
  '.ph-aide{font-size:12px;color:var(--mut);margin:6px 2px 0}.ph-aide kbd{font:inherit;font-weight:700;background:var(--sub);border:1px solid var(--line);border-radius:5px;padding:0 5px}',
  '.ph-attente{position:sticky;top:0;z-index:7;display:flex;flex-wrap:wrap;align-items:center;gap:8px 10px;margin:0 0 8px;padding:10px 12px;border:2px solid #e8590c;border-radius:12px;background:#fff4e6}',
  '.ph-attente b{flex:1 1 200px;color:#5c2b00}',
  '.ph-chg{max-height:46vh;overflow:auto;border:1px solid var(--line);border-radius:12px;margin:8px 0}.ph-chg>div{display:flex;justify-content:space-between;gap:10px;padding:7px 10px;border-bottom:1px solid var(--line);font-size:14px}.ph-chg>div:last-child{border-bottom:0}.ph-chg b{white-space:nowrap}',
  '.ph-alerte{margin:6px 0;padding:8px 10px;border-radius:10px;background:#fff3cd;color:#5c3b00;font-size:13.5px}',
  /* dates des étapes dans la confirmation */
  '.ph-dates{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px;margin:8px 0;padding:10px;border:1px solid var(--line);border-radius:12px;background:var(--sub)}',
  '.ph-dates label{display:grid;gap:3px;font-size:13px;font-weight:700}.ph-dates input{min-height:42px;font-size:15px}.ph-dates .t{grid-column:1/-1;font-size:13px;color:var(--mut);font-weight:600}',
  '.ph-t td .v{display:block}.ph-tout{display:block;margin:3px auto 0;border:1px solid #2563eb;background:#fff;color:#1d4f91;border-radius:7px;font-size:11px;font-weight:800;padding:2px 6px;cursor:pointer;white-space:nowrap;max-width:100%;overflow:hidden;text-overflow:ellipsis}',
  '.ph-t tr.tg .ph-tout{border-color:#fff}.ph-tout:hover{background:#e7f1ff}',
  '.ph-exp{background:var(--sub);border-radius:12px;padding:8px 10px}',
  '.ph-imp{max-height:46vh;overflow:auto;border:1px solid var(--line);border-radius:10px;margin:0 0 12px}.ph-imp div{display:flex;justify-content:space-between;gap:10px;padding:6px 10px;border-bottom:1px solid var(--line);font-size:13px}.ph-imp div b{white-space:nowrap}',
  '.ph-dsai{display:inline-flex;align-items:center;gap:6px;font-size:13px;font-weight:700;color:var(--mut)}.ph-dsai input{height:38px}',
  '.ph-t input[type=checkbox]{width:17px;height:17px;min-height:0;margin:0;padding:0;vertical-align:middle;cursor:pointer}',
  '@media (min-width:1200px){.ph-kpis{grid-template-columns:repeat(10,minmax(0,1fr))}.ph-kpi b{font-size:19px}}',
  '.ph-plie{margin:0 0 10px;border:1px solid var(--line);border-radius:12px;background:var(--card)}.ph-plie>summary{cursor:pointer;padding:11px 14px;font-weight:700;font-size:14px;color:var(--ink);list-style:none;min-height:44px;box-sizing:border-box;display:flex;align-items:center;gap:8px}.ph-plie>summary::-webkit-details-marker{display:none}.ph-plie>summary::before{content:"▸";color:var(--mut);transition:transform .15s}.ph-plie[open]>summary::before{transform:rotate(90deg)}.ph-plie>.ph-outils{padding:0 12px 4px}.ph-plie>*:last-child{margin-bottom:12px}.ph-plie>div:not(.ph-outils){padding:0 12px}',
  '@media (max-width:700px){.ph-titre{flex-basis:100%}.ph-info{flex:1 1 40%;min-width:0;padding:6px 10px}.ph-info b{font-size:15px}.ph-etat{flex:1 1 40%;text-align:center}.ph-titre b{font-size:17px}.ph-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.ph-et{flex-basis:80px}}',
  /* téléphone (refonte 23/11/2026) : en-tête resserré, chiffres clés sur une bande qui défile, tableau plus tôt à l'écran */
  '@media (max-width:700px){.ph-head{gap:6px}.ph-titre{padding:8px 12px}.ph-titre img{height:32px}.ph-info{flex:1 1 30%;padding:5px 8px;border-radius:10px}.ph-info small{font-size:11px}.ph-info b{font-size:13.5px}.ph-info input{height:28px;font-size:13px;width:100%;min-width:0;padding:0 2px}.ph-info:nth-child(2){flex-basis:100%}.ph-etat{padding:6px 12px;font-size:13.5px}.ph-kpis{display:flex;overflow-x:auto;gap:8px;scroll-snap-type:x proximity;padding-bottom:4px;scrollbar-width:none}.ph-kpis::-webkit-scrollbar{display:none}.ph-kpi{flex:0 0 140px;scroll-snap-align:start;padding:8px 10px}.ph-kpi small{min-height:31px;font-size:12px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}.ph-kpi b{font-size:18px}.ph-frise{margin-bottom:8px}}'
].join('\n');
function poserCss(){ if (document.getElementById('ph-css')) return; var st = document.createElement('style'); st.id = 'ph-css'; st.textContent = CSS; document.head.appendChild(st); }

/* étapes affichées (colonnes) et couleurs : TEK-TREND (toutes les étapes) ou GADH (réception et retour) */
var ETAPES_TEK = [
  ["cp", "Qté coupée", "Coupe", "#22a06b"],
  ["gadh", "Passée à l'assemblage (GADH)", "Assemblage GADH", "#e8830c"],
  ["ret", "Revenue de la GADH, en confection", "Retour GADH / confection", "#c2410c"],
  ["ctl", "Contrôlée", "Contrôle", "#0e7490"],
  ["emb", "Emballée", "Emballage", "#15803d"],
  ["exp", "Expédiée", "Expédition", "#2563eb"]
];
var ETAPES_GADH = [
  ["gadh", "Reçue de TEK-TREND", "Réception", "#e8830c"],
  ["ret", "Retournée à TEK-TREND (assemblée)", "Retour TEK-TREND", "#1f9254"]
];
var G = false, ETAPES = ETAPES_TEK, COLS = [];
/* exosquelette (22/11/2026) : assemblage et confection chez TEK-TREND, mêmes colonnes (voir libellesExo) */
var LIB_TEK = ETAPES_TEK.map(function(e){ return [e[1], e[2]]; });
function libellesEtapes(){
  var m = window.pkModeExo || "";
  ETAPES_TEK.forEach(function(e, i){ e[1] = LIB_TEK[i][0]; e[2] = LIB_TEK[i][1]; });
  function f(k, t, c){ ETAPES_TEK.forEach(function(e){ if (e[0] === k){ e[1] = t; e[2] = c; } }); }
  if (m === "exo"){ f("gadh", "Passée à l'assemblage (TEK-TREND)", "Assemblage"); f("ret", "En confection", "Confection"); }
  else if (m === "mixte"){ f("gadh", "Passée à l'assemblage", "Assemblage"); f("ret", "En confection", "Confection"); }
}
function configurer(){
  G = VUE === "gadh"; if (!G) libellesEtapes(); ETAPES = G ? ETAPES_GADH : ETAPES_TEK;
  COLS = [
  {k:"sel", t:"", w:34},
  {k:"model", t:"Model", w:104, txt:1, cm:1},
  {k:"lib", t:"LIBELLE", w:220, txt:1},
  {k:"coul", t:"Couleur", w:80, txt:1},
  {k:"size", t:"Taille", w:56, txt:1},
  {k:"client", t:"Destination", w:84, txt:1},   /* un seul client, PERCKO ; NEOLYS et ALLOGA = destinations (27/11/2026) */
  {k:"fr", t:"Qté commandée", w:78}
].concat(G ? [] : [{k:"acp", t:"Qté à couper", w:78}])   /* 06/12/2026 : quantité à couper (commande + marge de coupe) */
 .concat(ETAPES.map(function(e){ return {k:e[0], t:e[1], w:e[0] === "gadh" || e[0] === "ret" ? 96 : 80}; }))
 .concat([{k:"rest", t:G ? "Encore à la GADH" : "Reste à produire", w:84}, {k:"av", t:G ? "Retourné" : "Avancement", w:122}]);
}
/* colonnes que l'utilisateur peut saisir : TEK-TREND = la commande et toutes les étapes ; GADH = le retour */
/* « Reste à produire » (24/11/2026) : taper 0 (ou un autre reste) ajuste la quantité commandée de la taille
   = pièces déjà passées + reste tapé. Pratique quand une quantité est expédiée ou passée et que le reste est abandonné. */
/* Suivi = consulter, Flux = saisir (13/12/2026) : l'onglet Suivi montre le tableau sans cases à saisir (TEK-TREND) ;
   la saisie des étapes se fait dans Flux. La vue GADH garde sa saisie des retours. */
var CONSULT = false;
function saisissables(){ if (lectureSeule() || (CONSULT && !G)) return {}; var o = {}; if (G) o.ret = 1; else { o.fr = 1; ETAPES.forEach(function(e){ o[e[0]] = 1; }); o.rest = 1; } return o; }
var CLE_LARG = "pk_pilotage_cols";
function largeurs(){ var o = {}; try { o = JSON.parse(localStorage.getItem(CLE_LARG) || "{}") || {}; } catch (e) {} return o; }
function garderLargeur(k, w){ try { var o = largeurs(); o[k] = w; localStorage.setItem(CLE_LARG, JSON.stringify(o)); } catch (e) {} }

/* couleur lue dans le libellé (tableau des fiches, sinon mot-clé) */
function couleurDe(lib){
  var m = (typeof FM !== "undefined" ? FM : []).filter(function(x){ return x[0] === lib; })[0];
  if (m && m[4]) return {t:String(m[4]).toUpperCase(), bg:m[7] || "FFFFFF", fg:m[8] || "000000"};
  var s = String(lib || "").toLowerCase();
  var L = [[/rose/, "ROSE", "FFC0CB", "000000"], [/sable|beige/, "BEIGE", "DEDC86", "000000"], [/gris/, "GRIS", "D9D9D9", "000000"], [/noir/, "NOIR", "595959", "FFFFFF"], [/blanc/, "BLANC", "FFFFFF", "000000"], [/bleu|marine/, "BLEU", "BDD7EE", "000000"], [/vert/, "VERT", "C6E0B4", "000000"], [/rouge/, "ROUGE", "F4B084", "000000"]];
  for (var i = 0; i < L.length; i++) if (L[i][0].test(s)) return {t:L[i][1], bg:L[i][2], fg:L[i][3]};
  return {t:"", bg:"FFFFFF", fg:"000000"};
}
/* référence sans le nom de son modèle : « PHARMA_HOMME COL V NOIR » (modèle PHARMA-HOMME) → « COL V NOIR » */
function libCourt(lib, model){
  var n = function(x){ return String(x || "").toUpperCase().replace(/[_\-]+/g, " ").replace(/\s+/g, " ").trim(); };
  var a = n(lib), m = n(model);
  if (m && a.indexOf(m + " ") === 0){ var reste = a.slice(m.length).trim(); if (reste) return reste; }
  return lib;
}
function pct(a, b){ return b ? Math.round(a / b * 1000) / 10 : 0; }
var NF_PCT = new Intl.NumberFormat("fr-FR", {minimumFractionDigits:1, maximumFractionDigits:1});
function fmtPct(x){ return NF_PCT.format(Math.round(x * 10) / 10) + " %"; }

/* ---------- données ---------- */
/* une ligne par référence × taille × client ; quantités = cumuls des mouvements de chaque étape */
function lignesPilotage(lot){
  var lo = libOrder();
  return suivi(lot, "*").map(function(r){
    var c = couleurDe(r.lib), o = {id:r.id, model:r.model, lib:r.lib, coul:c.t, cbg:c.bg, cfg:c.fg, size:r.size, client:r.client, fr:r.fr, acp:r.cut || 0, ord:r.lib in lo ? lo[r.lib] : 1000};
    ETAPES_TEK.forEach(function(e){ o[e[0]] = r.s[e[0]] || 0; });
    if (G){ o.rest = Math.max(0, o.gadh - o.ret); o.surplus = 0; o.av = pct(o.ret, o.gadh); }
    else { o.rest = Math.max(0, o.fr - Math.max(o.ctl, o.emb, o.exp)); o.aExp = Math.max(0, o.fr - o.exp); o.surplus = Math.max(0, o.exp - o.fr); o.av = pct(o.fr - o.rest, o.fr); }
    return o;
  }).filter(function(o){ return o.fr > 0 || ETAPES_TEK.some(function(e){ return o[e[0]] > 0; }); });   /* seulement les tailles qui ont des quantités (24/11/2026) */
}
/* comme la commande (27/11/2026) : une ligne par référence × taille, une colonne par client (seulement les clients
   de la commande : NEOLYS, ALLOGA, FLÉCHÉS, VESTIAIRES… s'ils ont des quantités) et un Total ; les étapes = somme des clients */
var ORDRE_CLIENTS = ["NEOLYS", "ALLOGA", "FLÉCHÉS", "VESTIAIRES"];
/* destinations (NEOLYS, ALLOGA) ; FLÉCHÉS / VESTIAIRES = pièces livrées presque toujours chez NEOLYS */
function destTxt(cl){ var sp = typeof estSpecial === "function" ? cl.filter(estSpecial) : [], d = cl.filter(function(c){ return sp.indexOf(c) < 0; }); return d.join(" + ") + (sp.length ? " (" + sp.join(", ") + " chez " + (typeof DEST_SPECIAUX === "string" ? DEST_SPECIAUX : "NEOLYS") + ")" : ""); }
function clientsOrdonnes(rows){
  var u = sortedUnique(rows.map(function(r){ return r.client; }).filter(Boolean));
  return u.sort(function(a, b){ var ia = ORDRE_CLIENTS.indexOf(a), ib = ORDRE_CLIENTS.indexOf(b); return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || (a < b ? -1 : a > b ? 1 : 0); });
}
function agreger(rows, clients){
  var par = {}, out = [];
  rows.forEach(function(r){
    var k = r.lib + "|" + r.size, a = par[k];
    if (!a){ a = par[k] = {id:"agg:" + k, agg:true, ids:[], par:{}, qc:{}, model:r.model, lib:r.lib, coul:r.coul, cbg:r.cbg, cfg:r.cfg, size:r.size, client:"", ord:r.ord, fr:0, acp:0, rest:0, aExp:0, surplus:0};
      ETAPES_TEK.forEach(function(e){ a[e[0]] = 0; }); out.push(a); }
    a.ids.push(r.id); a.par[r.client] = r; a.qc[r.client] = (a.qc[r.client] || 0) + r.fr; a.client = a.client ? a.client + " " + r.client : r.client;
    a.fr += r.fr; a.acp += r.acp || 0; a.rest += r.rest; a.aExp += (r.aExp === undefined ? r.rest : r.aExp); a.surplus += r.surplus || 0;
    ETAPES_TEK.forEach(function(e){ a[e[0]] += r[e[0]]; });
  });
  out.forEach(function(a){ a.ids.sort(function(x, y){ var cx = (rows.filter(function(r){ return r.id === x; })[0] || {}).client, cy = (rows.filter(function(r){ return r.id === y; })[0] || {}).client; return clients.indexOf(cx) - clients.indexOf(cy); });
    a.av = G ? pct(a.ret, a.gadh) : pct(a.fr - a.rest, a.fr); });
  return out;
}
/* une saisie sur une ligne agrégée (étape) est répartie entre les lignes des clients : hausse = d'abord ce qui est
   disponible à l'étape précédente de chaque client (dans l'ordre des clients), le reste sur le client le plus commandé ;
   baisse = d'abord ce qui n'est pas encore passé à l'étape suivante, en partant du dernier client */
function repartir(changes){
  var tot = stageTotals(), ks = ETAPES.map(function(e){ return e[0]; }), cur = {}, out = [];
  function val(id, k){ var key = id + "|" + k; if (key in cur) return cur[key]; if (k === "fr"){ var l = lineById(id); return l ? qteCmd(l) : 0; } return (tot[id] || {})[k] || 0; }
  changes.filter(function(c){ return !/^agg:/.test(c.id); }).forEach(function(c){ cur[c.id + "|" + c.k] = c.v; out.push(c); });
  var agg = changes.filter(function(c){ return /^agg:/.test(c.id); });
  agg.sort(function(a, b){ return ks.indexOf(a.k) - ks.indexOf(b.k); });
  agg.forEach(function(c){
    var ids = c.ids || [], i = ks.indexOf(c.k), avant = ids.reduce(function(t, id){ return t + val(id, c.k); }, 0), d = c.v - avant;
    if (!d || !ids.length) return;
    var nv = {}; ids.forEach(function(id){ nv[id] = val(id, c.k); });
    if (d > 0){
      ids.forEach(function(id){ if (d <= 0) return; var prev = i <= 0 ? val(id, "fr") : val(id, ks[i - 1]), dispo = Math.max(0, prev - nv[id]), m = Math.min(dispo, d); nv[id] += m; d -= m; });
      if (d > 0){ var big = ids.slice().sort(function(x, y){ return val(y, "fr") - val(x, "fr"); })[0]; nv[big] += d; }
    } else {
      d = -d; var inv = ids.slice().reverse();
      inv.forEach(function(id){ if (d <= 0) return; var nxt = i >= 0 && i < ks.length - 1 ? val(id, ks[i + 1]) : 0, libre = Math.max(0, nv[id] - nxt), m = Math.min(libre, d); nv[id] -= m; d -= m; });
      inv.forEach(function(id){ if (d <= 0) return; var m = Math.min(nv[id], d); nv[id] -= m; d -= m; });
    }
    ids.forEach(function(id){ if (nv[id] !== val(id, c.k)){ cur[id + "|" + c.k] = nv[id]; out.push({id:id, k:c.k, v:nv[id]}); } });
  });
  return out;
}
/* Correction à n'importe quelle étape (04/12/2026) : une BAISSE à une étape fait baisser d'autant les étapes
   suivantes qui la dépasseraient (étapes cachées comprises, ex. « En assemblage »), au lieu de tout refuser.
   Les lignes ajoutées sont montrées dans la confirmation (« suit la correction »). Une étape saisie à la main
   n'est jamais changée : si elle reste incohérente, rien n'est enregistré (tout ou rien, comme avant). */
function cascadeBaisses(changes){
  var tot = stageTotals(), ncT = ncTotals(), par = {}, out = [];
  changes.forEach(function(c){ if (c.k === "fr" || /^agg:/.test(c.id)) return; (par[c.id] = par[c.id] || {})[c.k] = c.v; });
  Object.keys(par).forEach(function(id){
    var l = lineById(id); if (!l) return;
    var base = tot[id] || {}, n = ncT[id] || {}, t = {}, depuis = -1;
    CHAIN.forEach(function(k, i){ t[k] = k in par[id] ? par[id][k] : (base[k] || 0); if (k in par[id] && par[id][k] < (base[k] || 0) && depuis < 0) depuis = i; });
    if (depuis < 0) return;
    for (var i = depuis + 1; i < CHAIN.length; i++){
      var k = CHAIN[i]; if (k === "ctl" || k in par[id]) continue;
      var lim = t[CHAIN[i - 1]], nk = n[k] || 0;
      if (t[k] + nk > lim){ t[k] = Math.max(0, lim - nk); out.push({id:id, k:k, v:t[k], avant:base[k] || 0, auto:true}); }
    }
  });
  return out;
}
function sommer(rows){
  var t = {fr:0, rest:0, aExp:0, surplus:0, n:rows.length}; ETAPES_TEK.forEach(function(e){ t[e[0]] = 0; });
  rows.forEach(function(r){ t.fr += r.fr; t.acp = (t.acp || 0) + (r.acp || 0); t.rest += r.rest; t.aExp += (r.aExp === undefined ? r.rest : r.aExp); t.surplus += r.surplus; ETAPES_TEK.forEach(function(e){ t[e[0]] += r[e[0]]; }); });
  t.av = G ? pct(t.ret, t.gadh) : pct(t.fr - t.rest, t.fr);
  return t;
}
/* une étape qui dépasse l'étape précédente (sauf coupe > commande, contrôle / emballage > confection) */
function incoherent(r, k){
  var i = ETAPES.map(function(e){ return e[0]; }).indexOf(k); if (i <= 0) return false;
  if (k === "ctl" || k === "emb") return false;
  return r[k] > r[ETAPES[i - 1][0]];
}
function filtres(){ var P = ui.pil = ui.pil || {}; P.f = P.f || {}; P.sel = P.sel || {}; if (P.grp === undefined) P.grp = true; if (P.reste === undefined) P.reste = true; return P; }
/* Vue simplifiée « Reste à passer » (12/12/2026, TEK-TREND) : chaque étape montre seulement les pièces qui ne l'ont
   pas encore passée (coupe = à couper − coupé ; assemblage = coupé − passé à l'assemblage ; …). Les lignes terminées
   sont masquées. Taper un nombre = le nouveau reste ; le cumul enregistré = étape précédente − reste. */
var RESTE_T = {cp:"Reste à couper", gadh:"Reste à passer à l'assemblage", ret:"Reste à revenir (confection)", ctl:"Reste à contrôler", emb:"Reste à emballer", exp:"Reste à expédier"};
function vueReste(){ return !G && !!filtres().reste; }
function etPrec(k){ if (k === "cp") return "acp"; var i = ETAPES.map(function(e){ return e[0]; }).indexOf(k); return i > 0 ? ETAPES[i - 1][0] : null; }
/* après la coupe, on ne compte que les pièces utiles à la commande : les pièces coupées en plus (marge) ne restent pas « à passer » */
function basePrec(r, k, cum){ var p = etPrec(k); if (!p) return 0; var v = cum ? cum(p) : r[p] || 0; if (k !== "cp") v = Math.min(v, cum ? cum("fr") : r.fr || 0); return v; }
function resteEtape(r, k, cum){ if (!etPrec(k)) return 0; return Math.max(0, basePrec(r, k, cum) - (cum ? cum(k) : r[k] || 0)); }
function aPasser(r){ if (r.fr > 0 && r.exp >= r.fr) return false;   /* tout expédié : terminée (même s'il reste de la marge de coupe) */
  return ETAPES.some(function(e){ return resteEtape(r, e[0]) > 0; }); }
function appliquerFiltres(rows){
  var P = filtres(), f = P.f, q = String(P.q || "").trim().toLowerCase();
  return rows.filter(function(r){
    if (f.model && r.model !== f.model) return false; if (f.coul && r.coul !== f.coul) return false;
    if (f.size && r.size !== f.size) return false; if (f.client && r.client !== f.client) return false;
    if (f.etat === "rien" && (r.cp || r.exp)) return false;
    if (f.etat === "cours" && !(r.rest > 0 && (r.cp || r.gadh || r.exp))) return false;
    if (f.etat === "fini" && (r.aExp === undefined ? r.rest : r.aExp) > 0) return false;
    if (f.etat === "reste" && !(r.rest > 0)) return false;
    if (q && (r.lib + " " + r.model + " " + r.size + " " + r.coul + " " + r.client).toLowerCase().indexOf(q) < 0) return false;
    return true;
  });
}
function trier(rows){
  var P = filtres(), k = P.tri, sens = P.sens === "desc" ? -1 : 1;
  var base = function(a, b){ return (a.ord - b.ord) || (a.lib < b.lib ? -1 : a.lib > b.lib ? 1 : 0) || (sizeIdx(a.size) - sizeIdx(b.size)) || (a.client < b.client ? -1 : a.client > b.client ? 1 : 0); };
  return rows.slice().sort(function(a, b){
    if (k){ var c = k === "size" ? sizeIdx(a.size) - sizeIdx(b.size) : (typeof a[k] === "number" ? a[k] - b[k] : String(a[k]).localeCompare(String(b[k]), "fr")); if (c) return c * sens; }
    return base(a, b);
  });
}
/* groupes par modèle (dans l'ordre de la commande) */
function grouper(rows){
  var g = [], par = {};
  rows.forEach(function(r){ var x = par[r.model]; if (!x){ x = par[r.model] = {model:r.model, rows:[], ord:r.ord}; g.push(x); } x.rows.push(r); x.ord = Math.min(x.ord, r.ord); });
  g.sort(function(a, b){ return a.ord - b.ord; });   /* les modèles restent dans l'ordre de la commande ; le tri se fait dans chaque modèle */
  return g;
}
function etatLot(lot, T){
  var L = S.lots[lot] || {};
  if (!T.fr) return {t:"Sans quantité", c:"att"};
  if ((T.aExp === undefined ? T.rest : T.aExp) === 0) return {t:"✔ Terminée", c:"fini"};   /* terminée = tout expédié */
  if (L.closed) return {t:"Clôturée", c:"fini"};
  if (L.livraison && L.livraison < today()) return {t:"En retard", c:"retard"};
  if (!lotReady(lot)) return {t:"À valider", c:"att"};
  return {t:"En cours", c:"cours"};
}
function derniereMaj(lot){
  var ids = {}, d = ""; S.lines.forEach(function(l){ if (l.lot === lot) ids[l.id] = 1; });
  S.moves.forEach(function(m){ if (ids[m.lineId] && m.date > d) d = m.date; });
  return d;
}

/* ---------- export Excel ----------
   Feuille « Suivi » : une ligne par référence × taille × client, sous-totaux par modèle (SOUS.TOTAL),
   total général, reste et avancement en formules, filtres automatiques, en-tête figé et répété à
   l'impression, code de ligne (colonne masquée) pour réimporter le fichier. Feuille « Récapitulatif ». */
var X_ENT = 3;   /* ligne (0 = première) des titres de colonnes */
function colsExcel(clients){
  return COLS.filter(function(c){ return c.k !== "sel" && c.k !== "acp" && !(c.k === "client" && clients.length < 2); }).concat([{k:"code", t:"Code (ne pas modifier)"}]);
}
function grilleExcel(lot, rows, portee, grp){
  var clients = sortedUnique(lignesPilotage(lot).map(function(r){ return r.client; })), cx = colsExcel(clients), ci = {};
  cx.forEach(function(c, i){ ci[c.k] = i; });
  var L = colName, nC = cx.length, g = {cols:cx.map(function(c){ return c.k === "lib" ? 34 : c.k === "model" ? 20 : c.k === "coul" ? 13 : c.k === "size" ? 8 : c.k === "client" ? 11 : c.k === "code" ? 12 : c.k === "av" ? 12 : 13; }), rows:[], merges:[], landscape:true, plein:true, sticky:X_ENT + 1, hide:[ci.code], printTitles:[X_ENT, X_ENT]};
  var info = S.lots[lot] || {}, annee = (S.lines.filter(function(l){ return l.lot === lot; })[0] || {}).year || "", T0 = sommer(rows);
  gset(g, 0, 1, (G ? "GADH — " : "TEK-TREND — ") + "Suivi de commande N° " + lot, {b:1, sz:15, fg:"1D3557", al:"l"}); gmerge(g, 0, 1, 0, Math.min(nC - 2, 5)); g.rows[0].h = 34;
  gset(g, 1, 1, ["Lot : " + lot, "Client : PERCKO · Destination(s) : " + clients.join(" + "), "Année : " + (annee || "—"), "Date commande : " + (info.dc ? dmyL(info.dc) : "—"), info.livraison ? "Livraison prévue : " + dmyL(info.livraison) : "", "Export : " + portee, "Édité le " + dmyL(today())].filter(Boolean).join("   ·   "), {sz:10, al:"l"});
  gmerge(g, 1, 1, 1, nC - 2); g.rows[1].h = 18;
  var H = {b:1, sz:10, fg:"FFFFFF", bg:"1D3557", al:"c", wrap:1, bd:"t"};
  cx.forEach(function(c, i){ gset(g, X_ENT, i, c.t, H); }); g.rows[X_ENT].h = 32;
  var SA = saisissables(); delete SA.rest; var r = X_ENT + 1, deb = r, nums = cx.filter(function(c){ return !c.txt && c.k !== "code"; }).map(function(c){ return c.k; });
  var kFr = G ? "gadh" : "fr", kFin = G ? "ret" : "exp";
  function fRest(rr){
    if (G) return "MAX(0," + L(ci[kFr]) + rr + "-" + L(ci[kFin]) + rr + ")";
    var av = ["ctl", "emb", "exp"].filter(function(k){ return ci[k] !== undefined; }).map(function(k){ return L(ci[k]) + rr; });
    return "MAX(0," + L(ci[kFr]) + rr + "-MAX(0" + (av.length ? "," + av.join(",") : "") + "))";
  }
  function fAv(rr){
    if (G) return "IF(" + L(ci[kFr]) + rr + "=0,0," + L(ci[kFin]) + rr + "/" + L(ci[kFr]) + rr + ")";
    var F = L(ci[kFr]) + rr, fait = ci.rest !== undefined ? F + "-" + L(ci.rest) + rr : F + "-(" + fRest(rr) + ")";
    return "IF(" + F + "=0,0,(" + fait + ")/" + F + ")";
  }
  function ligne(x){
    var rr = r + 1;
    cx.forEach(function(c, i){
      var st = {sz:10, al:c.txt && c.k !== "size" ? "l" : "c", bd:"t"};
      if (c.k === "coul"){ st.bg = x.cbg; st.fg = x.cfg; st.b = 1; st.al = "c"; }
      if (c.k === "size") st.b = 1;
      if (SA[c.k]) st.bg = "FFF3BF";
      if (c.k === "rest") gset(g, r, i, x.rest, {sz:10, al:"c", bd:"t", b:1, nf:"int"}), g.rows[r].cells[i].f = fRest(rr);
      else if (c.k === "av") gset(g, r, i, x.av / 100, {sz:10, al:"c", bd:"t", nf:"pct"}), g.rows[r].cells[i].f = fAv(rr);
      else if (c.k === "code") gset(g, r, i, x.id, {sz:8, fg:"808080", al:"l"});
      else gset(g, r, i, c.txt ? x[c.k] : x[c.k], c.txt ? st : (st.nf = "int", st));
    });
    g.rows[r].h = 16; r++;
  }
  function total(lab, rs, a, b, stl){
    var rr = r + 1, Sx = sommer(rs);
    cx.forEach(function(c, i){
      if (c.k === "code"){ gset(g, r, i, "", {}); return; }
      if (c.txt){ gset(g, r, i, i === 0 ? lab : "", stl); return; }
      var st = JSON.parse(JSON.stringify(stl)); st.al = "c"; st.nf = c.k === "av" ? "pct" : "int";
      gset(g, r, i, c.k === "av" ? Sx.av / 100 : Sx[c.k], st);
      g.rows[r].cells[i].f = c.k === "av" ? fAv(rr) : "SUBTOTAL(9," + L(i) + a + ":" + L(i) + b + ")";
    });
    /* pas de cellules fusionnées dans la zone filtrée (le tri d'Excel les refuse) : seulement sur le total général */
    if (lab === "TOTAL GÉNÉRAL"){ var nT = cx.filter(function(c){ return c.txt; }).length; gmerge(g, r, 0, r, nT - 1); }
    g.rows[r].h = 18; r++;
  }
  if (grp){
    grouper(rows).forEach(function(gr){ var a = r + 1; gr.rows.forEach(ligne); total("Sous-total " + gr.model, gr.rows, a, r, {b:1, sz:10, bg:"E3EDF8", fg:"1D3557", bd:"t", al:"l"}); });
  } else rows.forEach(ligne);
  var fin = r;   /* dernière ligne du filtre (numérotation Excel) */
  g.filter = "A" + (X_ENT + 1) + ":" + L(nC - 1) + fin;
  total("TOTAL GÉNÉRAL", rows, deb + 1, fin, {b:1, sz:11, bg:"1D3557", fg:"FFFFFF", bd:"t", al:"l"});
  g.totalLigne = r;   /* numéro Excel de la ligne du total */
  g.ci = ci; g.T = T0;
  return g;
}
function recapExcel(lot, gS){
  var g = {cols:[34, 16, 18], rows:[], merges:[], plein:true}, ci = gS.ci, tl = gS.totalLigne, ref = function(k){ return "Suivi!" + colName(ci[k]) + tl; };
  gset(g, 0, 0, "Récapitulatif — commande " + lot, {b:1, sz:14, fg:"1D3557", al:"l"}); gmerge(g, 0, 0, 0, 2); g.rows[0].h = 26;
  gset(g, 1, 0, "Chiffres repris du total de la feuille « Suivi » (lignes affichées par les filtres).", {sz:9, fg:"555555", al:"l"}); gmerge(g, 1, 0, 1, 2);
  var H = {b:1, sz:10, fg:"FFFFFF", bg:"1D3557", al:"c", bd:"t"};
  ["Étape", "Quantité", G ? "% du reçu" : "% de la commandée"].forEach(function(h, i){ gset(g, 3, i, h, H); });
  var kFr = G ? "gadh" : "fr", lignes = [["fr", "Qté commandée"]].concat(ETAPES.map(function(e){ return [e[0], e[1]]; })).concat([["rest", G ? "Encore à la GADH" : "Reste à produire"]]);
  if (G) lignes = [["fr", "Qté commandée"]].concat(ETAPES.map(function(e){ return [e[0], e[1]]; })).concat([["rest", "Encore à la GADH"]]);
  var r = 4, rFr = 0;
  lignes.forEach(function(x){ if (x[0] === kFr) rFr = r + 1; });
  lignes.forEach(function(x){
    var v = gS.T[x[0]] || 0;
    gset(g, r, 0, x[1], {b:1, sz:11, al:"l", bd:"t"});
    gset(g, r, 1, v, {sz:11, al:"c", bd:"t", nf:"int"}); g.rows[r].cells[1].f = ref(x[0]);
    gset(g, r, 2, gS.T[kFr] ? v / gS.T[kFr] : 0, {sz:11, al:"c", bd:"t", nf:"pct"}); g.rows[r].cells[2].f = "IF(B" + rFr + "=0,0,B" + (r + 1) + "/B" + rFr + ")";
    g.rows[r].h = 18; r++;
  });
  gset(g, r, 0, G ? "Retourné (sur reçu)" : "Avancement (contrôlée, emballée ou expédiée ÷ commandée)", {b:1, sz:11, al:"l", bd:"t", bg:"1D3557", fg:"FFFFFF"}); gset(g, r, 1, "", {bd:"t", bg:"1D3557"});
  gset(g, r, 2, gS.T.av / 100, {b:1, sz:12, al:"c", bd:"t", nf:"pct", bg:"1D3557", fg:"FFFFFF"}); g.rows[r].cells[2].f = ref("av"); g.rows[r].h = 20;
  return g;
}
var LOGO_TEK = null;
function chargerLogo(){
  if (LOGO_TEK) return Promise.resolve(LOGO_TEK);
  try { return fetch(G ? "./logo-gadh.png" : "./logo-tek.png").then(function(r){ if (!r.ok) throw new Error(); return r.arrayBuffer(); }).then(function(b){ LOGO_TEK = new Uint8Array(b); return LOGO_TEK; }).catch(function(){ return null; }); }
  catch (e) { return Promise.resolve(null); }
}
function exporterExcel(lot, rows, portee, grp, suffixe, ori){
  if (!rows.length){ toast("Aucune ligne à exporter."); return Promise.resolve(false); }
  var gS = grilleExcel(lot, rows, portee, grp), gR = recapExcel(lot, gS), nom = nomFichier("Suivi_" + lot + "_" + today().replace(/-/g, "") + (suffixe || "")) + ".xlsx";
  return chargerLogo().then(function(img){
    var f1 = {name:"Suivi", grid:gS, first:1};
    if (img) { f1.image = {data:img, ext:"png"}; f1.anchors = [{row:0, col:0, colOff:60000, rowOff:30000, cx:Math.round(380000 * 640 / 417), cy:380000}]; }
    if (ori){ gS.landscape = gR.landscape = ori !== "portrait"; }
    saveFile(nom, xlsxBuild([f1, {name:"Récapitulatif", grid:gR}]));
    return true;
  });
}
/* ---------- export PDF ----------
   Même contenu que l'Excel (sans formules ni code de ligne) : logo et informations de la commande, tableau
   avec sous-totaux et total général, titres répétés sur chaque page, pagination ; puis le récapitulatif.
   Format A4 ou A3 paysage. */
var LOGO_JPG = {};
function logoJpeg(){
  var src = G ? "./logo-gadh.png" : "./logo-tek.png";
  if (LOGO_JPG[src] !== undefined) return Promise.resolve(LOGO_JPG[src]);
  return new Promise(function(ok){
    var im = new Image();
    im.onload = function(){
      try {
        var w = 480, h = Math.round(480 * im.height / im.width), cv = document.createElement("canvas"); cv.width = w; cv.height = h;
        var cx = cv.getContext("2d"); cx.fillStyle = "#fff"; cx.fillRect(0, 0, w, h); cx.drawImage(im, 0, 0, w, h);
        var b = atob(cv.toDataURL("image/jpeg", 0.92).split(",")[1]), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
        LOGO_JPG[src] = {d:u, r:w / h}; ok(LOGO_JPG[src]);
      } catch (e) { LOGO_JPG[src] = null; ok(null); }
    };
    im.onerror = function(){ LOGO_JPG[src] = null; ok(null); };
    im.src = src;
  });
}
/* grille Excel → grille PDF : sans la colonne masquée, pourcentages écrits en texte */
function versPdf(g){
  var cache = (g.hide || []).slice().sort(function(a, b){ return b - a; });
  cache.forEach(function(ci){ g.cols.splice(ci, 1); g.rows.forEach(function(r){ r.cells.splice(ci, 1); }); g.merges = g.merges.filter(function(m){ return m[1] !== ci; }).map(function(m){ return [m[0], m[1], m[2], Math.min(m[3], g.cols.length - 1)]; }); });
  g.rows.forEach(function(r){ r.cells.forEach(function(c){ if (!c) return; delete c.f; if (c.st && c.st.bg === "FFF3BF"){ c.st = JSON.parse(JSON.stringify(c.st)); delete c.st.bg; }   /* le jaune « à saisir » ne sert qu'à l'écran et dans l'Excel */
    if (c.st && c.st.nf === "pct" && typeof c.v === "number") c.v = fmtPct(c.v * 100); }); });
  delete g.hide; delete g.filter; delete g.printTitles;
  return g;
}
function exporterPdf(lot, rows, portee, grp, suffixe, format, ori){
  if (!rows.length){ toast("Aucune ligne à exporter."); return Promise.resolve(false); }
  var gS = grilleExcel(lot, rows, portee, grp), gR = recapExcel(lot, gS), A3 = format === "A3";
  var nom = nomFichier("Suivi_" + lot + "_" + today().replace(/-/g, "") + (suffixe || "") + (A3 ? "_A3" : "")) + ".pdf";
  /* sous-totaux : libellé sur toute la largeur des colonnes de texte (pas de filtre dans un PDF) */
  var nT = colsExcel(sortedUnique(lignesPilotage(lot).map(function(r){ return r.client; }))).filter(function(c){ return c.txt; }).length;
  gS.rows.forEach(function(r, ri){ var c0 = r.cells[0]; if (c0 && /^Sous-total /.test(String(c0.v))) gmerge(gS, ri, 0, ri, nT - 1); });
  gS.cols = gS.cols.map(function(w, i){ return i === 0 ? Math.max(w, 22) : i === 1 ? Math.max(w, 36) : w; });
  versPdf(gS); versPdf(gR);
  if (gR.rows[1] && gR.rows[1].cells[0]) gR.rows[1].cells[0].v = "Lignes : " + portee + " · total général du tableau.";
  var pied = (G ? "GADH" : "TEK-TREND") + " · Suivi de commande " + lot + " · " + portee + " · édité le " + dmyL(today());
  gS.format = gR.format = A3 ? "A3" : "A4"; gS.pied = gR.pied = pied; gS.landscape = gR.landscape = ori !== "portrait";
  gR.cols = [44, 22, 24];
  return logoJpeg().then(function(L){
    if (L){ gS.img = L.d; var cy = 380000; gS.anchors = [{row:0, col:0, colOff:60000, rowOff:30000, cx:Math.round(cy * L.r), cy:cy}]; }
    saveFile(nom, pdfBuild([gS, gR]));
    return true;
  });
}
/* ---------- réimport du fichier Excel ----------
   Relit la feuille « Suivi » exportée (code de ligne en colonne masquée) et propose les écarts avec le
   suivi actuel ; seules les colonnes saisissables sont reprises ; rien n'est enregistré sans validation. */
function lireImport(lot, sheets){
  var SA = saisissables(); delete SA.rest; var sh = sheets.filter(function(x){ return x.name === "Suivi"; })[0] || sheets[0];
  if (!sh) throw new Error("Fichier vide.");
  var rows = sh.rows, hi = -1, col = {};
  var titres = {}; COLS.forEach(function(c){ titres[String(c.t).toLowerCase()] = c.k; }); titres["code (ne pas modifier)"] = "code"; titres["modèle"] = "model"; titres["référence"] = "lib"; titres["libellé"] = "lib"; titres["client"] = "client";   /* anciens fichiers (avant le 24/11/2026) */
  for (var i = 0; i < rows.length && i < 15; i++){
    var m = {}; rows[i].forEach(function(v, c){ var k = titres[String(v).trim().toLowerCase()]; if (k) m[k] = c; });
    if ("code" in m && "lib" in m){ hi = i; col = m; break; }
  }
  if (hi < 0) throw new Error("Ce fichier n'est pas un export du pilotage (colonne « Code » introuvable). Exportez d'abord le tableau en Excel.");
  var tot = stageTotals(), ch = [], vus = 0, autres = 0, err = [];
  for (var r = hi + 1; r < rows.length; r++){
    var code = String(rows[r][col.code] || "").trim(); if (!code) continue;
    var l = lineById(code);
    if (!l || l.lot !== lot){ autres++; continue; }
    vus++;
    Object.keys(SA).forEach(function(k){
      if (!(k in col)) return;
      var v = rows[r][col[k]];
      if (v === "" || v === null || v === undefined) return;
      var n = typeof v === "number" ? v : Number(String(v).replace(/[\s\u00a0\u202f]/g, "").replace(",", "."));
      if (!isFinite(n) || n < 0 || Math.round(n) !== n){ err.push(l.lib + " " + l.size + " : « " + v + " »"); return; }
      var cur = k === "fr" ? qteCmd(l) : ((tot[l.id] || {})[k] || 0);
      if (n !== cur) ch.push({id:l.id, k:k, v:n, avant:cur, lib:l.lib, size:l.size, client:l.client});
    });
  }
  if (!vus) throw new Error(autres ? "Ce fichier concerne une autre commande que " + lot + "." : "Aucune ligne de commande trouvée dans le fichier.");
  return {changes:ch, lignes:vus, autres:autres, err:err};
}

/* ---------- vue ---------- */
window.vPilotage = function(v, opt){
  poserCss(); configurer(); CONSULT = !(opt && opt.saisie);
  var lot = ui.lot;
  if (!lot){ v.appendChild(el("div", {class:"card"}, el("div", {class:"ph-vide", text:"Choisissez une commande (lot) en haut de l'écran."}))); return; }
  var toutes = lignesPilotage(lot);
  if (!toutes.length){ v.appendChild(el("div", {class:"card"}, el("div", {class:"ph-vide", text:"Aucune ligne pour ce lot. Ajoutez la commande dans l'onglet Commandes."}))); return; }
  var P = filtres();
  if (P.lot !== lot){ P.lot = lot; P.f = {}; P.q = ""; P.sel = {}; P.br = {}; P.hist = []; P.plage = null; P.ancre = null; }
  P.br = P.br || {};
  if (!P.init && ui.client && ui.client !== "*"){ P.f.client = ui.client; } P.init = true;
  var Tall = sommer(toutes), L = S.lots[lot] || {};
  var annee = (S.lines.filter(function(l){ return l.lot === lot; })[0] || {}).year || "";
  var clients = clientsOrdonnes(toutes), AGG = {};
  function pivot(){ return clients.length > 1 && !P.f.client && !P.parClient; }
  function vue(rows){ if (!pivot()) return rows; var a = agreger(rows, clients); AGG = {}; a.forEach(function(x){ AGG[x.id] = x; }); return a; }
  /* lignes réelles (exports, coches) derrière les lignes agrégées */
  function aplatir(rows){ var o = []; rows.forEach(function(r){ if (r.agg) r.ids.forEach(function(id){ var x = toutes.filter(function(t){ return t.id === id; })[0]; if (x) o.push(x); }); else o.push(r); }); return o; }
  /* en-tête */
  var modif = !lectureSeule() && VUE !== "gadh";
  var dc;
  if (modif){
    dc = el("input", {type:"date", value:L.dc || "", title:"Date de la commande"});
    dc.addEventListener("change", function(){ commit(function(){ ensureLot(lot); S.lots[lot].dc = dc.value || ""; }, dc.value ? "Date de commande : " + dmy(dc.value) : "Date de commande effacée"); });
  } else dc = el("b", {text:L.dc ? dmyL(L.dc) : "—"});
  var E = etatLot(lot, Tall), maj = derniereMaj(lot);
  v.appendChild(el("div", {class:"ph-head"},
    el("div", {class:"ph-titre"}, el("img", {src:G ? "./logo-gadh.png" : "./logo-tek.png", alt:G ? "GADH" : "TEK-TREND"}), el("div", null, el("b", {text:"Suivi de commande"}), el("span", {text:"N° : " + lot + " · PERCKO · " + destTxt(clients)}))),
    el("div", {class:"ph-info"}, el("small", {text:"Date commande"}), dc),
    el("div", {class:"ph-info"}, el("small", {text:"Lot"}), el("b", {text:lot})),
    typeof libelleCommande === "function" && libelleCommande(lot) ? el("div", {class:"ph-info"}, el("small", {text:"Commande"}), el("b", {text:libelleCommande(lot)})) : null,
    el("div", {class:"ph-info"}, el("small", {text:"Année"}), el("b", {text:String(annee || "—")})),
    L.livraison ? el("div", {class:"ph-info"}, el("small", {text:"Livraison prévue"}), el("b", {text:dmyL(L.livraison)})) : null,
    el("div", {class:"ph-info"}, el("small", {text:"Dernière mise à jour"}), el("b", {text:maj ? dmyL(maj) : "—"})),
    el("span", {class:"ph-etat " + E.c, text:E.t})));
  var zone = el("div"), barre = el("div", {class:"ph-attente"});
  v.appendChild(zone);
  dessiner();
  if (window.matchMedia){ var mq = window.matchMedia("(max-width:700px)"), sur = function(){ if (!document.body.contains(zone)){ if (mq.removeEventListener) mq.removeEventListener("change", sur); return; } dessiner(); };
    if (mq.addEventListener) mq.addEventListener("change", sur); }

  /* ---- saisies en attente : rien n'est enregistré avant « Valider » et la confirmation du message ---- */
  function nbAttente(){ return Object.keys(P.br).length; }
  function majBarre(){
    var n = nbAttente(); barre.innerHTML = ""; barre.style.display = n ? "" : "none"; if (!n) return;
    barre.appendChild(el("b", {text:"✏️ " + n + " modification(s) en attente, pas encore enregistrée(s)"}));
    barre.appendChild(el("button", {class:"btn small", text:"✔ Valider", onclick:confirmerAttente}));
    if (P.hist.length) barre.appendChild(el("button", {class:"btn small sec", text:"↶ Annuler la dernière", title:"Ctrl+Z", onclick:annuler}));
    barre.appendChild(el("button", {class:"btn small sec", text:"Annuler", onclick:function(){ if (!confirm("Abandonner " + nbAttente() + " modification(s) ?")) return; P.br = {}; P.hist = []; dessiner(); }}));
  }
  /* annuler (Ctrl+Z) : une photo des saisies en attente avant chaque changement (24/11/2026) */
  P.hist = P.hist || [];
  function photo(){ var o = {}; Object.keys(P.br).forEach(function(c){ o[c] = P.br[c]; }); P.hist.push(o); if (P.hist.length > 50) P.hist.shift(); }
  function annuler(){ if (!P.hist.length){ toast("Rien à annuler."); return; } P.br = P.hist.pop(); P.plage = null; P.ancre = null; P.fin = null; dessiner(); toast("Dernière saisie annulée."); }
  window.pkPilotageAnnuler = annuler;
  function noter(id, k, v){
    var cle = id + "|" + k;
    if (/^agg:/.test(id)){ var a = AGG[id]; if (!a) return; var st = stageTotals(), cu = a.ids.reduce(function(t, x){ return t + ((st[x] || {})[k] || 0); }, 0);
      if (v === cu) delete P.br[cle]; else P.br[cle] = {id:id, k:k, v:v, avant:cu, ids:a.ids.slice(), lib:a.lib, size:a.size}; return; }
    var l = lineById(id); if (!l) return;
    var cur = k === "fr" ? qteCmd(l) : ((stageTotals()[id] || {})[k] || 0);
    if (v === cur) delete P.br[cle]; else P.br[cle] = {id:id, k:k, v:v, avant:cur};
  }
  function confirmerAttente(){
    var ch = Object.keys(P.br).map(function(c){ return P.br[c]; }), noms = {}; COLS.forEach(function(c){ noms[c.k] = c.t; });
    if (!ch.length) return;
    var ordre = {fr:-1}; ETAPES.forEach(function(e, i){ ordre[e[0]] = i; });
    ch.sort(function(a, b){ var la = lineById(a.id) || a, lb = lineById(b.id) || b; return (la.lib < lb.lib ? -1 : la.lib > lb.lib ? 1 : sizeIdx(la.size) - sizeIdx(lb.size)) || (la.client < lb.client ? -1 : la.client > lb.client ? 1 : 0) || ordre[a.k] - ordre[b.k]; });
    ui.pend = {modal:true};
    var box = sxModal();
    box.appendChild(el("div", {class:"sx-cnum", style:"text-align:center", text:"✏️ Enregistrer " + ch.length + " modification(s) ?"}));
    box.appendChild(el("div", {class:"mut", style:"text-align:center;margin:4px 0 8px", text:"Commande " + lot + " · date de saisie " + dmy(P.date || today())}));
    if (ch.some(function(c){ return c.k === "fr"; })) box.appendChild(el("div", {class:"ph-alerte", text:"Les quantités commandées changent : l'ordre de coupe et les consommations seront recalculés" + (ch.some(function(c){ return c.k === "fr" && c.v === 0; }) ? " ; une taille à 0 sort de la commande (elle reste affichée à 0 si elle a déjà été traitée)." : ".")}));
    var reel0 = null, suite = [];
    try { reel0 = repartir(ch.map(function(c){ return {id:c.id, k:c.k, v:c.v, ids:c.ids}; })); suite = cascadeBaisses(reel0); } catch (e) { reel0 = null; suite = []; }
    var lst = el("div", {class:"ph-chg"});
    ch.concat(suite).forEach(function(c){ var l = lineById(c.id) || {lib:c.lib, size:c.size, client:c.ids ? "toutes destinations" : ""}, d = c.v - c.avant;
      lst.appendChild(el("div", null, el("span", {text:l.lib + " " + l.size + (clients.length > 1 ? " · " + l.client : "") + " — " + (c.k === "fr" && clients.length > 1 ? "Qté " + l.client : (noms[c.k] || stageName(c.k))) + (c.auto ? " (suit la correction)" : "")}), el("b", {style:"color:" + (d > 0 ? "var(--ok)" : "var(--bad)"), text:fmt(c.avant) + " → " + fmt(c.v) + " (" + (d > 0 ? "+" : "") + fmt(d) + ")"}))); });
    box.appendChild(lst);
    var lireDates = blocDates(box, ch);
    box.appendChild(el("div", {class:"mut", style:"font-size:12.5px;margin-bottom:8px", text:(suite.length ? "Une baisse fait aussi baisser les étapes suivantes qui la dépasseraient (lignes « suit la correction »). " : "") + "Tout ou rien : si une quantité ne suit pas l'étape précédente, rien n'est enregistré et vos saisies restent en attente pour être corrigées."}));
    box.appendChild(el("button", {class:"sx-go", style:"width:100%", text:"✔ Confirmer et enregistrer", onclick:function(){
      sxClose(); var garde = P.br; P.br = {}; P.hist = [];
      var reel = reel0 ? reel0.concat(suite) : null;
      if (!reel || !appliquer(reel, ch.length + " modification(s) enregistrée(s)", lireDates())){ P.br = garde; render(true); }
    }}));
    box.appendChild(el("button", {class:"sx-annul", text:"Revenir à la saisie", onclick:sxClose}));
  }

  function dessiner(){
    zone.innerHTML = "";
    var visL = appliquerFiltres(toutes), filtre = visL.length !== toutes.length, T = sommer(visL);   /* chiffres clés et frise : toute la commande (filtres compris), jamais seulement les lignes « à passer » */
    if (vueReste()) visL = visL.filter(aPasser);
    var vis = trier(vue(visL));
    /* chiffres clés (sur les lignes affichées) */
    var kp = el("div", {class:"ph-kpis"});
    function carte(titre, val, p, coul, sous){ return el("div", {class:"ph-kpi", style:"--c:" + coul}, el("small", {text:titre}), el("b", {text:val}), p === null ? (sous ? el("div", {class:"p", text:sous}) : null) : el("div", {class:"p", text:fmtPct(p)}), p === null ? null : el("div", {class:"ph-bar"}, el("i", {style:"width:" + Math.min(100, p) + "%"}))); }
    kp.appendChild(carte("Qté commandée" + (filtre ? " (filtre)" : ""), fmt(T.fr) + " pcs", null, "#1d3557", vis.length + " ligne(s)" + (pivot() ? " · " + clients.join(" + ") : "")));
    ETAPES.forEach(function(e){ kp.appendChild(carte(e[1], fmt(T[e[0]]) + " pcs", pct(T[e[0]], T.fr), e[3])); });
    if (G) kp.appendChild(carte("Encore à la GADH", fmt(T.rest) + " pcs", null, "#b42318", "reçue − retournée"));
    else kp.appendChild(carte("Reste à produire", fmt(T.rest) + " pcs", null, "#b42318", T.surplus ? "+ " + fmt(T.surplus) + " en surplus" : "commandée − (contrôlée, emballée ou expédiée)"));
    kp.appendChild(carte(G ? "Retourné (sur reçu)" : "Avancement", fmtPct(T.av), T.av, T.av >= 100 ? "#1f9254" : "#2563eb"));
    zone.appendChild(kp);
    /* frise des étapes */
    var fr = el("div", {class:"ph-frise"});
    var etC = lotReady(lot) ? "fait" : "cours";
    fr.appendChild(el("div", {class:"ph-et " + etC}, el("div", {class:"o", text:etC === "fait" ? "✓" : "1"}), "Commande", el("span", {text:fmt(T.fr) + " pcs"})));
    ETAPES.forEach(function(e, i){ var q = T[e[0]], c = T.fr && q >= T.fr ? "fait" : q > 0 ? "cours" : "";
      fr.appendChild(el("div", {class:"ph-et " + c}, el("div", {class:"o", text:c === "fait" ? "✓" : String(i + 2)}), e[2], el("span", {text:fmtPct(pct(q, T.fr))}))); });
    zone.appendChild(fr);
    /* outils : recherche, filtres ; sur téléphone, filtres et exports repliés sous la recherche (refonte 23/11/2026) */
    var etroitO = window.matchMedia && window.matchMedia("(max-width:700px)").matches;
    var o = el("div", {class:"ph-outils"});
    if (!G) zone.appendChild(el("div", {class:"seg ph-vue", style:"margin:6px 0"},
      el("button", {class:P.reste ? "on" : "", "data-vue":"reste", text:"⏳ Reste à passer", title:"Seulement les pièces qui n'ont pas encore passé chaque étape", onclick:function(){ P.reste = true; dessiner(); }}),
      el("button", {class:P.reste ? "" : "on", "data-vue":"cumul", text:"Σ Cumuls", title:"Quantités passées à chaque étape (cumuls)", onclick:function(){ P.reste = false; dessiner(); }})));
    var rq = el("input", {type:"search", placeholder:"🔍 Rechercher une référence, un modèle, une taille…", value:P.q || ""});
    rq.addEventListener("input", function(){ P.q = rq.value; var pos = rq.selectionStart; dessiner(); var n = zone.querySelector(".ph-outils input[type=search]"); if (n){ n.focus(); try { n.setSelectionRange(pos, pos); } catch (er) {} } });
    o.appendChild(rq);
    if (Object.keys(saisissables()).length){
      var dS = el("input", {type:"date", value:P.date || today(), title:"Date notée sur les quantités saisies"});
      dS.addEventListener("change", function(){ P.date = dS.value || today(); });
      o.appendChild(el("label", {class:"ph-dsai"}, "Date de saisie ", dS));
    }
    function choix(cle, titre, valeurs){
      var s = el("select", {title:titre}); s.appendChild(el("option", {value:"", text:titre + " : tous"}));
      valeurs.forEach(function(x){ s.appendChild(el("option", {value:x[0], text:x[1]})); }); s.value = P.f[cle] || "";
      s.addEventListener("change", function(){ P.f[cle] = s.value; dessiner(); }); return s;
    }
    var uniq = function(k, tri){ var u = sortedUnique(toutes.map(function(r){ return r[k]; }).filter(Boolean)); if (tri) u.sort(tri); return u.map(function(x){ return [x, x]; }); };
    o.appendChild(choix("model", "Modèle", uniq("model")));
    o.appendChild(choix("coul", "Couleur", uniq("coul")));
    o.appendChild(choix("size", "Taille", uniq("size", function(a, b){ return sizeIdx(a) - sizeIdx(b); })));
    if (clients.length > 1) o.appendChild(choix("client", "Destination", uniq("client")));
    o.appendChild(choix("etat", "État", [["reste", "Reste à produire"], ["cours", "En cours"], ["rien", "Pas commencé"], ["fini", "Terminé (expédié)"]]));
    o.appendChild(el("button", {class:"btn small sec", text:P.grp ? "Sans sous-totaux" : "Sous-totaux par modèle", onclick:function(){ P.grp = !P.grp; dessiner(); }}));
    if (clients.length > 1 && !P.f.client) o.appendChild(el("button", {class:"btn small sec", text:P.parClient ? "Une colonne par destination" : "Une ligne par destination", title:"Comme la commande : une colonne par destination (PERCKO chez NEOLYS, chez ALLOGA…) et un total ; ou une ligne par destination", onclick:function(){ P.parClient = !P.parClient; P.br = {}; P.hist = []; dessiner(); }}));
    if (filtre || P.tri) o.appendChild(el("button", {class:"btn small sec", text:"✕ Tout afficher", onclick:function(){ P.f = {}; P.q = ""; P.tri = ""; P.sens = ""; dessiner(); }}));
    var nSel = Object.keys(P.sel).filter(function(id){ return P.sel[id]; }).length;
    if (nSel) o.appendChild(el("span", {class:"ph-sel"}, nSel + " ligne(s) cochée(s) ", el("button", {class:"btn small sec", text:"Décocher", onclick:function(){ P.sel = {}; dessiner(); }})));
    var pli = null;
    if (etroitO){
      var nF = Object.keys(P.f).filter(function(k){ return P.f[k]; }).length;
      pli = el("details", {class:"ph-plie"}); if (P.outilsOuverts) pli.open = true;
      pli.addEventListener("toggle", function(){ P.outilsOuverts = pli.open; });
      pli.appendChild(el("summary", {text:"Filtres, date de saisie et exports" + (nF ? " · " + nF + " filtre(s) actif(s)" : "")}));
      var rech = el("div", {class:"ph-outils"}); rech.appendChild(rq); zone.appendChild(rech);
      pli.appendChild(o); zone.appendChild(pli);
    } else zone.appendChild(o);
    /* export Excel (toute la commande, lignes affichées ou cochées) et réimport */
    var coches = aplatir(vis.filter(function(r){ return P.sel[r.id]; })).concat(pivot() ? [] : []).filter(function(r, i, a){ return a.indexOf(r) === i; });
    var portees = [["tout", "Toute la commande (" + toutes.length + " lignes)"]];
    if (filtre) portees.push(["filtre", "Lignes affichées (" + visL.length + ")"]);
    if (coches.length) portees.push(["coche", "Lignes cochées (" + coches.length + ")"]);
    /* par défaut : les lignes cochées s'il y en a, sinon les lignes affichées, sinon toute la commande */
    if (!P.porteeChoisie || !portees.some(function(x){ return x[0] === P.portee; })){ P.portee = coches.length ? "coche" : filtre ? "filtre" : "tout"; P.porteeChoisie = false; }
    var sp = el("select", {title:"Lignes à exporter"}); portees.forEach(function(x){ sp.appendChild(el("option", {value:x[0], text:x[1]})); }); sp.value = P.portee;
    sp.addEventListener("change", function(){ P.portee = sp.value; P.porteeChoisie = true; });
    var bx = el("div", {class:"ph-outils ph-exp"}, el("span", {class:"ph-dsai", text:"Exporter :"}), sp,
      el("button", {class:"btn small", text:"📗 Excel", onclick:function(){ var a = argsExport(); exporterExcel(lot, a.rows, a.portee, P.grp, a.suf); }}));
    function argsExport(){ var q = P.portee; return {rows:q === "coche" ? trier(coches) : q === "filtre" ? trier(visL) : trier(toutes), portee:(portees.filter(function(x){ return x[0] === q; })[0] || portees[0])[1], suf:q === "coche" ? "_selection" : q === "filtre" ? "_filtre" : ""}; }
    var sf = el("select", {title:"Format du PDF"}); [["A4", "PDF A4 paysage"], ["A3", "PDF A3 paysage"]].forEach(function(x){ sf.appendChild(el("option", {value:x[0], text:x[1]})); });
    sf.value = P.format || "A4"; sf.addEventListener("change", function(){ P.format = sf.value; });
    bx.appendChild(sf);
    bx.appendChild(el("button", {class:"btn small", text:"📕 PDF", onclick:function(){ var a = argsExport(); exporterPdf(lot, a.rows, a.portee, P.grp, a.suf, P.format || "A4"); }}));
    if (Object.keys(saisissables()).length){
      var fi = el("input", {type:"file", accept:".xlsx", style:"display:none"});
      fi.addEventListener("change", function(){ if (fi.files.length) reimporter(fi.files[0]); fi.value = ""; });
      bx.appendChild(fi);
      bx.appendChild(el("button", {class:"btn small sec", text:"📥 Réimporter un Excel", title:"Reprendre les quantités modifiées dans un fichier exporté d'ici", onclick:function(){ fi.click(); }}));
    }
    (pli || zone).appendChild(bx);
    if (!G && window.etatCommandeBoutons) (pli || zone).appendChild(window.etatCommandeBoutons(lot));
    zone.appendChild(barre);
    zone.appendChild(tableau(vis, T, visL));
    if (!lectureSeule() && !(window.matchMedia && window.matchMedia("(max-width:700px)").matches)){
      var ai = el("div", {class:"ph-aide"}); ai.innerHTML = "Comme dans Excel : <kbd>Entrée</kbd>/<kbd>↓</kbd> ligne suivante · <kbd>Tab</kbd> colonne suivante · <kbd>Maj</kbd>+flèches sélectionner · <kbd>Ctrl</kbd>+<kbd>C</kbd> copier · <kbd>Ctrl</kbd>+<kbd>V</kbd> coller un bloc d'Excel · <kbd>Ctrl</kbd>+<kbd>Entrée</kbd> même chiffre dans la sélection · <kbd>Ctrl</kbd>+<kbd>D</kbd> recopier vers le bas · <kbd>Ctrl</kbd>+<kbd>Z</kbd> annuler · <kbd>Échap</kbd> abandonner la case.";
      zone.appendChild(ai);
    }
    majBarre();
    var aide = Object.keys(saisissables()).length ? "Cases jaunes : tapez la quantité totale passée à l'étape, puis Entrée (case du dessous) ou Tab (case à droite). Vous pouvez coller un bloc copié depuis Excel. « Tout » passe d'un coup toutes les pièces disponibles du modèle à l'étape. Les cases modifiées passent en orange : rien n'est enregistré avant « ✔ Valider » et la confirmation. " : "";
    if (vueReste()) aide = "Vue « Reste à passer » : chaque colonne montre les pièces qui n'ont pas encore passé l'étape (une case vide = rien en attente) ; les tailles terminées sont masquées. Tapez le nouveau reste (ex. 0 quand tout est passé), puis Valider. « Σ Cumuls » affiche les quantités passées.";
    zone.appendChild(el("p", {class:"mut", style:"font-size:12.5px;margin:6px 0 0", text:aide + (G ? "Encore à la GADH = reçue − retournée. " : "Quantités = cumul des pièces passées à chaque étape. Reste à produire = commandée − pièces déjà contrôlées, emballées ou expédiées. Avancement = pièces contrôlées conformes ÷ commandée (les pièces emballées ou expédiées ont été contrôlées). ") + "Case rouge : quantité plus grande que l'étape précédente. Touchez un titre de colonne pour trier ; faites glisser son bord pour la largeur."}));
    /* après un enregistrement : retour à la case suivante et à la même position dans le tableau */
    var tw = zone.querySelector(".ph-tw");
    if (tw){ if (P.scroll){ tw.scrollTop = P.scroll[0]; tw.scrollLeft = P.scroll[1]; } tw.addEventListener("scroll", function(){ P.scroll = [tw.scrollTop, tw.scrollLeft]; }); }
    if (P.focus){ var f = zone.querySelector('.ph-in[data-r="' + P.focus[0] + '"][data-c="' + P.focus[1] + '"]'); P.focus = null; if (f){ f.focus(); try { f.select(); } catch (er) {} } }
  }

  /* ---------- saisie dans le tableau ----------
     Chaque case = quantité totale (cumul) passée à l'étape. Une modification devient un mouvement daté
     « Modification de l'étape : Pilotage · utilisateur » (historique du suivi) ; les étapes automatiques
     suivent comme dans le flux (retour GADH → assemblage et confection ; expédition → prêt à expédier).
     Qté commandée : modifie la commande (journal du lot). Tout ou rien : en cas d'incohérence, rien n'est enregistré. */
  /* une date par étape concernée (commande déjà en partie expédiée, reprise d'un historique…) ; par défaut la date de saisie */
  function blocDates(box, ch){
    var ks = ETAPES.map(function(e){ return e[0]; }).filter(function(k){ return ch.some(function(c){ return c.k === k; }); }), champs = {};
    if (!ks.length) return function(){ return {}; };
    var b = el("div", {class:"ph-dates"}, el("div", {class:"t", text:"📅 Date de chaque étape (modifiable, par exemple pour une commande déjà en partie expédiée)"}));
    ks.forEach(function(k){ var e = ETAPES.filter(function(x){ return x[0] === k; })[0], i = el("input", {type:"date", value:(P.dates && P.dates[k]) || P.date || today(), "data-etape":k}); champs[k] = i; b.appendChild(el("label", null, e[2], i)); });
    box.appendChild(b);
    return function(){ var d = {}; ks.forEach(function(k){ d[k] = champs[k].value || P.date || today(); }); P.dates = Object.assign({}, P.dates || {}, d); return d; };
  }
  function appliquer(changes, msg, dates){
    if (!changes.length) return false;
    return commit(function(){
      var m0 = S.moves.slice(), lines0 = S.lines.slice(), q0 = S.lines.map(function(l){ return [l, l.qty, l.cc]; }), lots0 = JSON.stringify(S.lots);
      try {
        var d = P.date || today(), u = utilisateur(), motif = "Pilotage" + (u ? " · " + u : "");
        changes.filter(function(c){ return c.k === "fr"; }).forEach(function(c){ var l = lineById(c.id), v2 = l ? c.v + (l.qty - qteCmd(l)) : 0; /* 2e choix gardé */ if (l && l.qty !== v2) setLine(l.lot, l.year, l.client, l.lib, l.size, v2); });
        var ks = ETAPES.map(function(e){ return e[0]; });
        function passe(ordre, monte){
          ordre.forEach(function(k){
            var tot = stageTotals(), vals = {}, n = 0;
            changes.forEach(function(c){ if (c.k !== k) return; var cur = (tot[c.id] || {})[k] || 0; if (monte ? c.v > cur : c.v < cur){ vals[c.id] = c.v; n++; } });
            if (n) modifierEtape(k, vals, motif, (dates && dates[k]) || d);
          });
        }
        passe(ks, true); passe(STG_KEYS.slice().reverse(), false);   /* baisses : toutes les étapes, cachées comprises (cascade) */   /* hausses de l'amont vers l'aval, puis baisses de l'aval vers l'amont */
      } catch (e){ S.moves = m0; S.lines = lines0; q0.forEach(function(x){ x[0].qty = x[1]; x[0].cc = x[2]; }); S.lots = JSON.parse(lots0); throw e; }
    }, msg);
  }
  function lireNombre(t){ t = String(t === null || t === undefined ? "" : t).replace(/[\s\u00a0\u202f]/g, ""); if (t === "") return null; if (!/^\d+$/.test(t)) return NaN; return parseInt(t, 10); }
  function reimporter(file){
    readWorkbook(file).then(function(sheets){
      var R; try { R = lireImport(lot, sheets); } catch (e) { toast(e.message); return; }
      if (R.err.length){ toast("Valeurs non valides (nombres entiers attendus) : " + R.err.slice(0, 3).join(" ; ") + (R.err.length > 3 ? "…" : "")); return; }
      if (!R.changes.length){ toast("Aucune différence avec le suivi actuel (" + R.lignes + " ligne(s) lue(s))."); return; }
      ui.pend = {modal:true};
      var box = sxModal(), noms = {}; COLS.forEach(function(c){ noms[c.k] = c.t; });
      box.appendChild(el("div", {class:"sx-cnum", style:"text-align:center", text:"📥 Réimporter le fichier"}));
      box.appendChild(el("div", {class:"mut", style:"text-align:center;margin:4px 0 10px", text:R.changes.length + " quantité(s) différente(s) sur " + R.lignes + " ligne(s) lue(s)" + (R.autres ? " · " + R.autres + " ligne(s) d'une autre commande ignorée(s)" : "")}));
      var lst = el("div", {class:"ph-imp"});
      R.changes.slice(0, 60).forEach(function(c){ lst.appendChild(el("div", null, el("span", {text:c.lib + " " + c.size + (c.client ? " · " + c.client : "") + " — " + noms[c.k]}), el("b", {text:fmt(c.avant) + " → " + fmt(c.v)}))); });
      if (R.changes.length > 60) lst.appendChild(el("div", {class:"mut", text:"… et " + (R.changes.length - 60) + " autre(s)"}));
      box.appendChild(lst);
      var lireD = blocDates(box, R.changes);
      box.appendChild(el("button", {class:"sx-go", style:"width:100%", text:"✔ Appliquer ces " + R.changes.length + " modification(s)", onclick:function(){ sxClose(); appliquer(R.changes.map(function(c){ return {id:c.id, k:c.k, v:c.v}; }), R.changes.length + " quantité(s) reprises du fichier Excel", lireD()); }}));
      box.appendChild(el("button", {class:"sx-annul", text:"Annuler", onclick:sxClose}));
    }).catch(function(e){ toast(e.message); });
  }
  /* « Tout » : toutes les pièces disponibles (étape précédente − déjà passées) des lignes données */
  function dispoTout(k, rows){
    var lines = aplatir(rows).map(function(r){ return lineById(r.id); }).filter(Boolean), out = {}, n = 0;
    sxItems(k, lines).forEach(function(it){ if (it.disp > 0){ out[it.l.id] = it.fait + it.disp; n += it.disp; } });
    return {vals:out, n:n};
  }
  function toutPasser(k, rows, nom){
    var D = dispoTout(k, rows), et = ETAPES.filter(function(e){ return e[0] === k; })[0];
    if (!D.n){ toast("Rien à passer : l'étape précédente est déjà entièrement passée."); return; }
    photo(); Object.keys(D.vals).forEach(function(id){ noter(id, k, D.vals[id]); });
    dessiner(); toast(fmt(D.n) + " pièce(s) de " + nom + " à « " + et[1] + " » : en attente, appuyez sur Valider pour enregistrer.");
  }

  function tableau(vis, T, visL){
    var W = largeurs(), etroit = window.matchMedia && window.matchMedia("(max-width:700px)").matches;
    /* sur téléphone, la colonne Modèle devient une ligne de titre au-dessus de chaque groupe */
    /* colonne Client seulement si la commande a plusieurs clients ; téléphone (refonte 23/11/2026) : pas de colonne
       Couleur (la couleur borde la référence), référence sans le nom du modèle (déjà en titre du groupe), chiffres plus serrés */
    /* comme la commande Excel (24/11/2026) : Model | LIBELLE (dans sa couleur) | Taille… — plus de colonne Couleur à l'écran */
    var cols = COLS.filter(function(c){ return !(c.cm && etroit) && !(c.k === "client" && clients.length < 2) && c.k !== "coul" && !(vueReste() && c.k === "acp"); });
    var PV = pivot(), SA = saisissables();
    if (PV){   /* une colonne par client puis le Total (comme la commande) */
      var cc = clients.map(function(cl){ return {k:"q:" + cl, t:cl, w:72, cli:cl, titre:typeof estSpecial === "function" && estSpecial(cl) ? "Pièces " + cl + " : livrées presque toujours chez " + (typeof DEST_SPECIAUX === "string" ? DEST_SPECIAUX : "NEOLYS") : "PERCKO chez " + cl}; });
      cols = cols.reduce(function(o, c){ if (c.k === "client") return o; if (c.k === "fr") return o.concat(cc).concat([{k:"fr", t:"Total", w:74, tot:1}]); return o.concat([c]); }, []);
      var SA2 = {}; Object.keys(SA).forEach(function(k){ if (k !== "fr" && k !== "rest") SA2[k] = 1; }); if (SA.fr) clients.forEach(function(cl){ SA2["q:" + cl] = 1; }); SA = SA2;
    }
    if (etroit) cols = cols.map(function(c){ var d = {}; for (var k in c) d[k] = c[k]; if (!W[c.k]){ if (c.k === "lib") d.w = 138; else if (c.k === "av") d.w = 96; else if (c.cli) d.w = 64; else if (!c.txt && c.k !== "sel") d.w = Math.min(c.w, 70); } return d; });
    var t = el("table", {class:"ph-t"}), cg = el("colgroup"), tot = 0;
    cols.forEach(function(c){ var w = W[c.k] || c.w; cg.appendChild(el("col", {style:"width:" + w + "px"})); tot += w; });
    t.appendChild(cg); t.style.width = tot + "px";
    /* colonnes fixes à gauche : case à cocher et référence (et modèle sur ordinateur) */
    var gauche = {}, x = 0; ["sel", "model", "lib"].forEach(function(k){ var c = cols.filter(function(y){ return y.k === k; })[0]; if (!c) return; gauche[k] = x; x += W[k] || c.w; });
    function sk(td, k){ if (k in gauche){ td.classList.add("sk"); td.style.left = gauche[k] + "px"; } return td; }
    var hr = el("tr");
    cols.forEach(function(c, i){
      var th = sk(el("th", {title:c.titre || c.t}), c.k);
      if (c.k === "sel"){
        var tous = vis.length && vis.every(function(r){ return P.sel[r.id]; });
        var cb = el("input", {type:"checkbox", title:"Cocher toutes les lignes affichées"}); cb.checked = !!tous;
        cb.addEventListener("click", function(ev){ ev.stopPropagation(); vis.forEach(function(r){ P.sel[r.id] = cb.checked; }); dessiner(); });
        th.appendChild(cb); th.style.cursor = "default";
      } else {
        th.appendChild(document.createTextNode(vueReste() && RESTE_T[c.k] ? RESTE_T[c.k] : c.t));
        if (P.tri === c.k) th.appendChild(el("span", {class:"tri", text:P.sens === "desc" ? "▼" : "▲"}));
        th.addEventListener("click", function(){ if (P.tri !== c.k){ P.tri = c.k; P.sens = "asc"; } else if (P.sens === "asc") P.sens = "desc"; else { P.tri = ""; P.sens = ""; } dessiner(); });
      }
      /* redimensionner la colonne */
      var rz = el("span", {class:"rz", title:"Faire glisser pour changer la largeur"});
      function debut(ev){
        ev.preventDefault(); ev.stopPropagation();
        var x0 = (ev.touches ? ev.touches[0] : ev).clientX, w0 = W[c.k] || c.w, col = cg.children[i], w = w0;
        function bouge(e2){ var xx = (e2.touches ? e2.touches[0] : e2).clientX; w = Math.max(30, Math.round(w0 + xx - x0)); col.style.width = w + "px"; t.style.width = (tot - w0 + w) + "px"; }
        function fin(){ document.removeEventListener("mousemove", bouge); document.removeEventListener("mouseup", fin); document.removeEventListener("touchmove", bouge); document.removeEventListener("touchend", fin); garderLargeur(c.k, w); dessiner(); }
        document.addEventListener("mousemove", bouge); document.addEventListener("mouseup", fin); document.addEventListener("touchmove", bouge, {passive:false}); document.addEventListener("touchend", fin);
      }
      rz.addEventListener("mousedown", debut); rz.addEventListener("touchstart", debut, {passive:false}); rz.addEventListener("click", function(ev){ ev.stopPropagation(); });
      th.appendChild(rz);
      hr.appendChild(th);
    });
    t.appendChild(el("thead", null, hr));
    var tb = el("tbody");
    if (!vis.length){ var tr0 = el("tr"); tr0.appendChild(el("td", {colspan:String(cols.length), class:"ph-vide", text:"Aucune ligne ne correspond à la recherche ou aux filtres."})); tb.appendChild(tr0); }
    var ecols = cols.filter(function(c){ return SA[c.k]; }).map(function(c){ return c.k; }), nl = 0;
    /* une case « Reste à produire » s'enregistre comme quantité commandée = déjà passé + reste */
    function versCommande(c, f){ if (c.k === "rest"){ c.k = "fr"; c.v = (+f.getAttribute("data-fait") || 0) + c.v; } return c; }
    function cellule(rr, cc){ return zone.querySelector('.ph-in[data-r="' + rr + '"][data-c="' + cc + '"]'); }
    function plage(a, b){
      Array.prototype.forEach.call(zone.querySelectorAll("td.rg"), function(x){ x.classList.remove("rg"); });
      if (!a || !b){ P.plage = null; P.fin = null; return; }
      var R = {r0:Math.min(a[0], b[0]), r1:Math.max(a[0], b[0]), c0:Math.min(a[1], b[1]), c1:Math.max(a[1], b[1])}; P.plage = R; P.fin = b;
      for (var rr = R.r0; rr <= R.r1; rr++) for (var cc = R.c0; cc <= R.c1; cc++){ var f = cellule(rr, cc); if (f) f.parentNode.classList.add("rg"); }
      var nb = (R.r1 - R.r0 + 1) * (R.c1 - R.c0 + 1); if (nb > 1) toast(nb + " case(s) sélectionnée(s) : Ctrl+C copier · Ctrl+Entrée mettre le même chiffre · Ctrl+D recopier vers le bas");
    }
    function copier(R){
      var L = []; for (var rr = R.r0; rr <= R.r1; rr++){ var c = []; for (var cc = R.c0; cc <= R.c1; cc++){ var f = cellule(rr, cc); c.push(f ? f.value : ""); } L.push(c.join("\t")); }
      var t = L.join("\n");
      try { navigator.clipboard.writeText(t).then(function(){ toast("Copié : collez-le dans Excel."); }, function(){ toast("Copie impossible sur cet appareil."); }); } catch (e) { toast("Copie impossible sur cet appareil."); }
    }
    function remplir(R, valeur){
      var ch = [];
      for (var rr = R.r0; rr <= R.r1; rr++) for (var cc = R.c0; cc <= R.c1; cc++){ var f = cellule(rr, cc); if (!f) continue; var n = valeur(rr, cc); if (n === null || isNaN(n)) continue; ch.push(versCommande({id:f.getAttribute("data-id"), k:f.getAttribute("data-k"), v:n}, f)); }
      if (!ch.length) return;
      if (ch.some(function(c){ return c.k === "fr" && c.v === 0; })){ toast("Une quantité commandée vaudrait 0 : retirez la ligne à part."); return; }
      photo(); ch.forEach(function(c){ noter(c.id, c.k, c.v); }); P.plage = null; P.ancre = null; P.fin = null; dessiner();
      toast(ch.length + " case(s) remplie(s) : en attente, Valider pour enregistrer (Ctrl+Z pour annuler).");
    }
    function cellSaisie(r, k, ri, kc){ kc = kc || k;
      var kk = k === "rest" ? "fr" : k, fait = r.fr - r.rest;   /* reste à produire : enregistré comme quantité commandée */
      var RS = vueReste() && !!RESTE_T[k], cum = function(x){ var a = P.br[r.id + "|" + x]; return a ? a.v : (r[x] || 0); };
      var att = P.br[r.id + "|" + kk], v0 = r[k], vu = RS ? resteEtape(r, k, cum) : att ? (k === "rest" ? Math.max(0, att.v - fait) : att.v) : v0;
      var td = el("td", {class:"e" + (!RS && incoherent(r, k) ? " bad" : "") + (att ? " chg" : "")});
      var inp = el("input", {type:"text", inputmode:"numeric", class:"ph-in", value:RS && !vu ? "" : String(vu), "data-r":String(ri), "data-c":String(ecols.indexOf(kc)), title:r.lib + " · " + r.size + " — " + (COLS.filter(function(c){ return c.k === k; })[0] || {}).t});
      /* la saisie est notée « en attente » (case orange) : enregistrée seulement après Valider et confirmation */
      function valider(cible){
        var n = lireNombre(inp.value);
        if (n === null) n = 0;
        if (isNaN(n)){ toast("Tapez un nombre entier."); inp.value = RS && !vu ? "" : String(vu); return; }
        if (RS && n !== vu){   /* vue « Reste à passer » : le reste tapé → cumul = étape précédente − reste */
          var pv = basePrec(r, k, cum);
          if (n > pv){ toast("Le reste ne peut pas dépasser l'étape précédente (" + fmt(pv) + ")."); inp.value = vu ? String(vu) : ""; return; }
          photo(); noter(r.id, k, pv - n); vu = n; td.classList.toggle("chg", !!P.br[r.id + "|" + k]); majBarre();
        } else if (n !== vu){
          if (k === "rest" && fait + n <= 0){ toast("Rien n'est encore passé sur cette taille : retirez plutôt la ligne de la commande."); inp.value = String(vu); return; }
          photo(); noter(r.id, kk, k === "rest" ? fait + n : n); vu = n; td.classList.toggle("chg", !!P.br[r.id + "|" + kk]); majBarre();
          if (k === "rest") toast("Quantité commandée " + r.size + " : " + fmt(r.fr) + " → " + fmt(fait + n) + " (en attente, Valider pour enregistrer).");
        }
        if (cible){ var f = zone.querySelector('.ph-in[data-r="' + cible[0] + '"][data-c="' + cible[1] + '"]'); if (f){ f.focus(); try { f.select(); } catch (er) {} } }
      }
      inp.addEventListener("focus", function(){ try { inp.select(); } catch (er) {} });
      inp.addEventListener("change", function(){ valider(null); });
      inp.addEventListener("mousedown", function(ev){ if (ev.shiftKey && P.ancre){ ev.preventDefault(); plage(P.ancre, [ri, ecols.indexOf(kc)]); inp.focus(); } else { P.ancre = [ri, ecols.indexOf(kc)]; plage(null); } });
      inp.addEventListener("keydown", function(ev){
        var c = ecols.indexOf(kc), to = null, mod = ev.ctrlKey || ev.metaKey;
        /* comme Excel (24/11/2026) : Ctrl+Z annuler · Maj+flèches sélectionner une plage · Ctrl+C copier ·
           Ctrl+Entrée mettre ce chiffre dans toute la plage · Ctrl+D recopier vers le bas */
        if (mod && (ev.key === "z" || ev.key === "Z")){ ev.preventDefault(); annuler(); return; }
        if (ev.shiftKey && /^Arrow/.test(ev.key)){
          ev.preventDefault(); if (!P.plage){ P.ancre = [ri, c]; P.fin = [ri, c]; } var a = P.ancre, f0 = P.fin;
          var d = {ArrowDown:[1, 0], ArrowUp:[-1, 0], ArrowRight:[0, 1], ArrowLeft:[0, -1]}[ev.key], nf = [f0[0] + d[0], f0[1] + d[1]];
          if (zone.querySelector('.ph-in[data-r="' + nf[0] + '"][data-c="' + nf[1] + '"]')){ P.ancre = a; plage(a, nf); }
          return;
        }
        var R = P.plage;
        if (mod && (ev.key === "c" || ev.key === "C") && R){ ev.preventDefault(); copier(R); return; }
        if (mod && ev.key === "Enter" && R){ ev.preventDefault(); var n0 = lireNombre(inp.value); if (n0 === null || isNaN(n0)){ toast("Tapez un nombre entier."); return; } remplir(R, function(){ return n0; }); return; }
        if (mod && (ev.key === "d" || ev.key === "D") && R){ ev.preventDefault(); remplir(R, function(rr, cc){ var f = cellule(R.r0, cc); return f ? lireNombre(f.value) : null; }); return; }
        if (!ev.shiftKey && /^(Arrow|Enter|Tab)/.test(ev.key)) { P.ancre = null; plage(null); }
        if (ev.key === "Enter" || ev.key === "ArrowDown") to = [ri + (ev.shiftKey ? -1 : 1), c];
        else if (ev.key === "ArrowUp") to = [ri - 1, c];
        else if (ev.key === "Tab") to = ev.shiftKey ? (c > 0 ? [ri, c - 1] : [ri - 1, ecols.length - 1]) : (c < ecols.length - 1 ? [ri, c + 1] : [ri + 1, 0]);
        else if (ev.key === "ArrowRight" && inp.selectionStart === inp.value.length && inp.selectionEnd === inp.value.length) to = [ri, c + 1];
        else if (ev.key === "ArrowLeft" && inp.selectionStart === 0 && inp.selectionEnd === 0) to = [ri, c - 1];
        else if (ev.key === "Escape"){ inp.value = String(vu); inp.blur(); return; }
        if (!to) return;
        ev.preventDefault(); valider(to);
      });
      /* coller un bloc copié depuis Excel (plusieurs cases) */
      inp.addEventListener("paste", function(ev){
        var t = (ev.clipboardData || window.clipboardData).getData("text") || "";
        if (!/[\t\n]/.test(t.replace(/\r?\n$/, ""))) return;
        ev.preventDefault();
        var lignes = t.replace(/\r/g, "").replace(/\n$/, "").split("\n").map(function(x){ return x.split("\t"); });
        var ch = [], err = 0, c0 = ecols.indexOf(kc);
        lignes.forEach(function(cells, i){ cells.forEach(function(val, j){
          var f = zone.querySelector('.ph-in[data-r="' + (ri + i) + '"][data-c="' + (c0 + j) + '"]'); if (!f) return;
          var n = lireNombre(val); if (n === null) return; if (isNaN(n)){ err++; return; }
          ch.push(versCommande({id:f.getAttribute("data-id"), k:f.getAttribute("data-k"), v:n}, f));
        }); });
        if (err){ toast(err + " case(s) collée(s) ne sont pas des nombres entiers : rien n'est collé."); return; }
        if (!ch.length){ toast("Rien à coller ici."); return; }
        if (ch.some(function(c){ return c.k === "fr" && c.v === 0; })){ toast("Une quantité commandée collée vaut 0 : retirez la ligne à part."); return; }
        photo(); ch.forEach(function(c){ noter(c.id, c.k, c.v); });
        dessiner(); toast(ch.length + " quantité(s) collée(s) : en attente, appuyez sur Valider pour enregistrer (Ctrl+Z pour annuler).");
      });
      inp.setAttribute("data-id", r.id); inp.setAttribute("data-k", k); if (k === "rest") inp.setAttribute("data-fait", String(r.fr - r.rest));
      td.appendChild(inp);
      return td;
    }
    function cellNum(r, k){ if (vueReste() && RESTE_T[k]){ var rv = resteEtape(r, k); return el("td", {text:rv ? fmt(rv) : ""}); } var v0 = r[k], td = el("td", {text:v0 ? fmt(v0) : "0"}); if (incoherent(r, k)) { td.className = "bad"; td.title = "Plus que l'étape précédente"; } if (k === "rest"){ td.textContent = fmt(v0); if (!v0) td.className = "ok"; if (r.surplus) td.title = "+ " + r.surplus + " en surplus"; } if (!v0 && k !== "rest") td.style.color = "var(--mut)"; return td; }
    function avance(p){ var c = p >= 100 ? "#1f9254" : p >= 50 ? "#2563eb" : "#e8830c"; return el("div", {class:"ph-av"}, el("div", {class:"ph-bar"}, el("i", {style:"width:" + Math.min(100, p) + "%;background:" + c})), el("b", {text:fmtPct(p)})); }
    function ligne(r, rowspan, avecMod){
      var ri = nl++, tr = el("tr", {class:P.sel[r.id] ? "cochee" : ""});
      cols.forEach(function(c){
        var td;
        if (c.k === "sel"){ td = el("td"); var cb = el("input", {type:"checkbox"}); cb.checked = !!P.sel[r.id]; cb.addEventListener("change", function(){ P.sel[r.id] = cb.checked; dessiner(); }); td.appendChild(cb); }
        else if (c.k === "model"){ if (!avecMod) return; td = el("td", {class:"mod", text:r.model}); if (rowspan > 1) td.rowSpan = rowspan; }
        else if (c.k === "lib"){ td = el("td", {class:"g lib", text:etroit ? libCourt(r.lib, r.model) : r.lib, title:r.lib + (r.coul ? " · " + r.coul : "")}); if (r.cbg){ td.style.background = "#" + r.cbg; td.style.color = "#" + (r.cfg || "000000"); } }
        else if (c.k === "coul"){ td = el("td", {class:"cou", text:r.coul}); td.style.background = "#" + r.cbg; td.style.color = "#" + r.cfg; }
        else if (c.k === "size") td = el("td", {text:r.size, style:"font-weight:800"});
        else if (c.k === "client") td = el("td", {text:r.client});
        else if (c.cli){ var sub = r.par && r.par[c.cli]; if (!sub) td = el("td", {text:"", class:"vide"}); else if (SA[c.k]) td = cellSaisie(sub, "fr", ri, c.k); else { td = el("td", {text:fmt(sub.fr)}); } }
        else if (c.k === "av"){ td = el("td"); td.appendChild(avance(r.av)); }
        else if (SA[c.k] && !(c.k === "gadh" && !G && typeof coupeAutoAssemblage === "function" && coupeAutoAssemblage(lineById(r.agg ? r.ids[0] : r.id)))) td = cellSaisie(r, c.k, ri);   /* assemblage automatique */
        else td = cellNum(r, c.k);
        tr.appendChild(sk(td, c.k));
      });
      return tr;
    }
    function totalLigne(lib, S2, cls, rowsT, nomT){
      var tr = el("tr", {class:cls}), nTxt = cols.filter(function(c){ return c.txt; }).length;
      tr.appendChild(sk(el("td"), "sel"));
      var lab = el("td", {class:"g", colspan:String(nTxt)}, el("span", {class:"ph-lab", text:lib})); if ("model" in gauche){ lab.classList.add("sk"); lab.style.left = gauche.model + "px"; } tr.appendChild(lab);
      cols.forEach(function(c){ if (c.k === "sel" || c.txt) return; var td;
        if (c.k === "av"){ td = el("td"); td.appendChild(avance(S2.av)); }
        else if (c.cli){ var sc = 0; (rowsT || []).forEach(function(x){ sc += x.qc ? (x.qc[c.cli] || 0) : (x.client === c.cli ? x.fr : 0); }); td = el("td", null, el("span", {class:"v", text:fmt(sc)})); }
        else { td = el("td", null, el("span", {class:"v", text:vueReste() && RESTE_T[c.k] ? fmt(rowsT ? rowsT.reduce(function(a, r){ return a + resteEtape(r, c.k); }, 0) : resteEtape(S2, c.k)) : fmt(S2[c.k])   /* total = somme des restes des lignes (13/12/2026) */}));
          /* « Tout » : passer d'un coup toutes les pièces disponibles du modèle (ou de la commande) */
          if (SA[c.k] && c.k !== "fr" && rowsT && !(c.k === "gadh" && !G && aplatir(rowsT).every(function(x){ return typeof coupeAutoAssemblage === "function" && coupeAutoAssemblage(lineById(x.id)); }))){ var D = dispoTout(c.k, rowsT); if (D.n) td.appendChild(el("button", {class:"ph-tout", text:"Tout +" + fmt(D.n), title:"Passer les " + fmt(D.n) + " pièce(s) disponibles de " + nomT + " à cette étape", onclick:function(){ toutPasser(c.k, rowsT, nomT); }})); } }
        tr.appendChild(td); });
      return tr;
    }
    if (P.grp){
      grouper(vis).forEach(function(g){
        if (etroit){ var gh = el("tr", {class:"gh"}); var ght = el("td", {colspan:String(cols.length)}, el("span", {class:"ph-lab", text:g.model})); gh.appendChild(ght); tb.appendChild(gh); }
        g.rows.forEach(function(r, i){ tb.appendChild(ligne(r, g.rows.length, i === 0)); });
        tb.appendChild(totalLigne("Sous-total " + g.model, sommer(g.rows), "st", g.rows, "« " + g.model + " »"));
      });
    } else vis.forEach(function(r){ tb.appendChild(ligne(r, 1, true)); });
    if (vis.length) tb.appendChild(totalLigne("TOTAL GÉNÉRAL" + (visL.length !== toutes.length ? " (lignes affichées)" : ""), sommer(visL), "tg", vis, visL.length !== toutes.length ? "toutes les lignes affichées" : "toute la commande"));
    t.appendChild(tb);
    return el("div", {class:"ph-tw"}, t);
  }
};
/* onglet Documents : pilotage de toute la commande */
function docPilotage(lot, mode, ori){
  ori = ori === "portrait" ? "portrait" : "landscape";
  configurer();
  var rows = trier(lignesPilotage(lot)), P = filtres(), portee = "Toute la commande (" + rows.length + " lignes)";
  if (mode === "pdf") return exporterPdf(lot, rows, portee, P.grp !== false, "", "A4", ori);
  if (mode === "xlsx") return exporterExcel(lot, rows, portee, P.grp !== false, "", ori);
  var gS = grilleExcel(lot, rows, portee, P.grp !== false), gR = recapExcel(lot, gS); versPdf(gS); versPdf(gR);
  var X = window.pkExports;
  imprimerDoc(X.GRL_CSS + X.grilleHtml(gS) + '<div class="grl-saut">' + X.grilleHtml(gR) + '</div>', "A4 " + ori, "8mm", "Pilotage_" + lot);
}
/* pour les tests */
window.pkPilotage = {resteEtape:resteEtape, lignesPilotage:lignesPilotage, sommer:sommer, couleurDe:couleurDe, appliquerFiltres:appliquerFiltres, trier:trier, grilleExcel:grilleExcel, recapExcel:recapExcel, lireImport:lireImport, exporterExcel:exporterExcel, exporterPdf:exporterPdf, docPilotage:docPilotage};
})();
