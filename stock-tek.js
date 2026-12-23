/* =====================================================================
   GESTION DE STOCK TEK-TREND — module « Gestion de stock » de GTM (27/11/2026)
   Vue « stock » de suivi-commandes.html (?vue=stock) : la même page que le Suivi PERCKO, donc les MÊMES
   données et les mêmes calculs (articles, nomenclatures, besoins par commande, mouvements) — rien n'est dupliqué.
   Données (Firebase, dossier tek/, une fiche par enregistrement) :
   - articles : désignation, catégorie, unité dans la configuration du suivi (S.mat) ; le reste de la fiche
     (propriétaire, sous-catégorie, fournisseur, référence fournisseur, seuils, emplacement, prix, caractéristiques)
     dans stk_params/<code> ;
   - mouvements : stk_mv/<id>, jamais modifiés ni effacés ; une erreur se corrige par une écriture inverse ;
     chaque mouvement garde son propriétaire (PERCKO ou TEK-TREND) : une même référence peut avoir des
     quantités des deux propriétaires, sans fiche en double ;
   - paramètres du module (catégories, unités, emplacements) : stk_cfg/cfg.
   Types : E entrée, S sortie, R retour de production, P perte / rebut, A ajustement (+/−), T transfert
   d'emplacement (sans effet sur la quantité), Q quarantaine (+ mise en quarantaine, − libération : le stock
   physique ne change pas, le disponible oui).
   Stock disponible = physique − réservé − indisponible ; réservé = besoins restants des commandes en cours
   (nomenclatures du suivi). Aucune donnée réelle dans ce fichier.
   ===================================================================== */
var STOCK_VUE = /[?&]vue=stock\b/.test(location.search);
var STK_SECS = [["tb", "Tableau de bord"], ["art", "Articles"], ["etat", "Stock actuel"], ["mv", "Mouvements"], ["rec", "Réceptions"], ["sor", "Sorties"],
  ["inv", "Inventaires"], ["prod", "Stock production"], ["mach", "Machines et matériels"], ["rap", "Rapports"], ["par", "Paramètres"]];
/* « Maintenance » (s2Maintenance) est masquée depuis le 23/12/2026 : écran et données conservés, simplement plus proposés */
var STK_UNITES = ["pièce", "m", "kg", "g", "bobine", "cône", "rouleau", "boîte", "carton", "paire", "litre"];
var STK_CATS_DEF = ["Fil", "Élastique", "Bouton pression", "Pièce de rechange", "Consommable"];
var STK_ST = {
  E:[["achat", "Achat local TEK-TREND"], ["import", "Importation"], ["client", "Fourni par PERCKO"], ["conso", "Consommables"], ["init", "Stock initial"], ["autre", "Autre entrée"]],
  S:[["production", "Production"], ["coupe", "Coupe"], ["assemblage", "Assemblage"], ["confection", "Confection"], ["maintenance", "Maintenance (machine)"], ["conso", "Consommable"], ["autre", "Autre sortie (motif)"]],
  A:[["inventaire", "Ajustement d'inventaire"], ["correction", "Correction de stock"], ["regul", "Régularisation"]]
};
var STK_TYPES_N = {E:"Entrée", S:"Sortie", R:"Retour de production", P:"Mise au rebut", A:"Ajustement", T:"Transfert", Q:"Quarantaine", V:"Réservation"};

/* ---------- paramètres du module ---------- */
function scfg(){ return (S.scfg && S.scfg.cfg) || {}; }
function stkCats(){ var c = scfg().cats; return sortedUniqueKeep(FAMILLES.concat(c && c.length ? c : STK_CATS_DEF)); }
function stkUnites(){ return sortedUniqueKeep(STK_UNITES.concat(scfg().unites || []).concat(Object.keys(S.mat || {}).map(function(r){ return S.mat[r][2]; }).filter(Boolean))); }
function stkEmps(){ return sortedUniqueKeep((scfg().emps || []).concat(Object.keys(S.sp || {}).map(function(r){ return (S.sp[r] || {}).empl; }).filter(Boolean)).concat(mvListe().map(function(m){ return m.emp; }).filter(Boolean))); }
/* sorties sans commande proposées à la saisie (les autres types ne servent plus qu'à lire les anciens mouvements) */
var STK_ST_LIBRE = ["conso", "maintenance", "autre"];
function stkEcrireCfg(c){ stkEcrire("scfg", "cfg", c); }

/* ---------- calculs ---------- */
function propDe(ref){ var p = (S.sp[ref] || {}).prop; return p === "PERCKO" ? "PERCKO" : "TEK-TREND"; }
/* propriétaire figé dans le mouvement ; pour un ancien mouvement sans propriétaire : celui de la fiche avant tout changement (prop0) */
function propDefini(ref){ var p = (S.sp[ref] || {}).prop; return p === "PERCKO" || p === "TEK-TREND"; }
function mvProp(m){ if (m.pr === "PERCKO" || m.pr === "TEK-TREND") return m.pr; var p0 = (S.sp[m.ref] || {}).prop0; return p0 === "PERCKO" || p0 === "TEK-TREND" ? p0 : propDe(m.ref); }
function stkActif(ref){ return !(S.sp[ref] || {}).inactif; }
/* {ref: {PERCKO:q, "TEK-TREND":q}} : stock physique par propriétaire */
function physParProp(){ var o = {}; mvListe().forEach(function(m){ var e = mvEffet(m); if (!e) return; var x = o[m.ref] || (o[m.ref] = {}), p = mvProp(m); x[p] = r4((x[p] || 0) + e); }); return o; }
/* quantité en quarantaine (indisponible) par article et propriétaire */
function indispoParProp(){ var o = {}; mvListe().forEach(function(m){ if (m.t !== "Q") return; var x = o[m.ref] || (o[m.ref] = {}), p = mvProp(m); x[p] = r4((x[p] || 0) + m.q); }); return o; }
/* une ligne par article et par propriétaire ayant du stock ou des besoins */
function stockLignes(){
  var E = etatStock(), pp = physParProp(), ind = indispoParProp(), out = [];
  E.arts.forEach(function(a){
    if (!S.mat[a.ref] && !a.phys) return;
    var props = Object.keys(pp[a.ref] || {}).filter(function(p){ return pp[a.ref][p]; }), def = propDe(a.ref);
    if (props.indexOf(def) < 0) props.unshift(def);
    props.forEach(function(p){
      var ph = (pp[a.ref] || {})[p] || 0, rs = p === def ? a.res : 0, iv = Math.max(0, (ind[a.ref] || {})[p] || 0), sp = S.sp[a.ref] || {};
      var dsp = r4(ph - rs - iv), mq = p === def ? a.manque : 0, seuil = p === def ? a.seuil : 0;
      out.push({ref:a.ref, des:a.des, cat:a.fam, u:a.u, pr:p, phys:ph, res:rs, ind:iv, dispo:dsp, seuil:seuil, smax:+sp.smax || 0, empl:sp.empl || "", sfam:sp.sfam || "",
        actif:stkActif(a.ref), negatif:ph < 0, rupture:ph <= 0 && (rs > 0 || seuil > 0 || (p === def && a.besoinRest > 0)), sousSeuil:seuil > 0 && dsp <= seuil, manque:mq, besoin:p === def ? a.besoinRest : 0, prix:+sp.prix || 0});
    });
  });
  return out;
}
function stkAlerte(l){ return l.actif && (l.negatif || l.rupture || l.sousSeuil || l.dispo < 0 || l.manque > 0); }
function stkStatut(l){ return l.negatif ? ["Négatif : à vérifier", "bad"] : l.rupture ? ["Rupture", "bad"] : l.dispo < 0 ? ["Insuffisant", "bad"] : l.manque > 0 ? ["Manque " + qS2(l.ref, l.manque), "bad"] : l.sousSeuil ? ["Sous le minimum", "warn"] : l.smax && l.phys > l.smax ? ["Au-dessus du maximum", "info"] : ["Disponible", "ok"]; }
function nomType(m){ var s = STK_TYPES_N[m.t] || MV_TYPES[m.t] || m.t, l = (STK_ST[m.t] || []).filter(function(x){ return x[0] === m.st; })[0]; if (m.t === "Q") s = m.q < 0 ? "Sortie de quarantaine" : "Mise en quarantaine"; if (m.t === "V") s = m.q < 0 ? "Libération de réservation" : "Réservation"; if (m.t === "A") s = (l ? l[1] : "Ajustement"); else if (l) s += " · " + l[1]; return (m.corr ? "Annulation · " : "") + s; }
function heureDe(m){ return m.h || (m.ts ? new Date(m.ts).toTimeString().slice(0, 5) : ""); }

/* ---------- petits éléments d'interface ---------- */
var STK_ICO = {
  boite:'<path d="M12 2.5l8.5 4.6v9.8L12 21.5l-8.5-4.6V7.1z"/><path d="M3.5 7.1L12 11.7l8.5-4.6M12 11.7v9.8"/>',
  alerte:'<path d="M12 3L2 20.5h20z"/><path d="M12 10v4.6M12 17.4v.2"/>',
  horloge:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  cle:'<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.8-3.8a6 6 0 0 1-7.9 7.9l-6.9 6.9a2.1 2.1 0 0 1-3-3l6.9-6.9a6 6 0 0 1 7.9-7.9z"/>',
  doc:'<path d="M14 2.5H6.5a2 2 0 0 0-2 2v15a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V8z"/><path d="M14 2.5V8h5.5M8.5 13h7M8.5 17h5"/>',
  camembert:'<path d="M21 12a9 9 0 1 1-9-9v9z"/><path d="M14 3.3A9 9 0 0 1 20.7 10H14z"/>',
  ok:'<path d="M5 12.5l4.5 4.5L19 7.5"/>'
};
function ico(k){ var s = el("span", {class:"s2-ico"}); s.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + STK_ICO[k] + "</svg>"; return s; }
function carteS2(titre, k, extra){ var c = el("section", {class:"s2-carte"}), t = el("div", {class:"s2-tete"}, ico(k), el("h3", {text:titre})); if (extra) t.appendChild(extra); c.appendChild(t); return c; }
function badgeS2(txt, cls){ return el("span", {class:"s2-badge " + (cls || ""), text:txt}); }
function propBadge(p){ return badgeS2(p, p === "PERCKO" ? "percko" : "tek"); }
function lienS2(txt, sec){ return el("button", {class:"s2-lien", text:txt + " →", onclick:function(){ stockAller(sec); }}); }
function tableS2(heads, rows, cls){
  var t = el("table", {class:"s2-t " + (cls || ""), "data-fus":"1"}), h = el("tr");   /* data-fus : pas de fusion de cases (suivi-fusion.js) */
  heads.forEach(function(x){ h.appendChild(el("th", {class:x[1] || "", text:x[0]})); });
  t.appendChild(el("thead", null, h)); var b = el("tbody"); rows.forEach(function(r){ b.appendChild(r); }); t.appendChild(b);
  return el("div", {class:"tw s2-tw"}, t);
}
function tdS2(v, cls){ var td = el("td", {class:cls || ""}); if (v && v.nodeType) td.appendChild(v); else td.textContent = v == null ? "" : String(v); return td; }
function qS2(ref, q){ return fq(ref, q); }
function videS2(t){ return el("p", {class:"mut s2-vide", text:t}); }

/* ---------- navigation (appelée par GTM : barre latérale du module) ---------- */
/* demande venue du Suivi des commandes : {sec, lot, dest} (« Saisir une sortie ») */
function stockDemande(){
  var d = null; try { d = window.parent && window.parent.STOCK_ALLER; if (d) window.parent.STOCK_ALLER = null; } catch (e) {}
  if (!d) return;
  if (d.sec) ui.stk = d.sec;
  if (d.lot){ ui.stLot = d.lot; ui.s2Lot = d.lot; }
  if (d.dest) ui.stDest = d.dest;
  if (d.sec === "sor"){ ui.stT = "S"; ui.stQ = {}; ui.s2Form = null; }
}
window.stockAller = function(sec){ if (!STK_SECS.some(function(s){ return s[0] === sec; })) sec = "tb"; ui.stk = sec; ui.stEdit = null; ui.s2Form = null; ui.s2Voir = null; ui.s2Vue = null; stockDemande(); render(); };
/* données reçues d'un autre appareil : mouvements, fiches ET articles, nomenclatures, commandes (avant le 23/12/2026, seuls les
   mouvements étaient relus : une session ouverte depuis longtemps gardait d'anciens articles et pouvait les réécrire). */
window.stockRecharger = function(){
  var a = document.activeElement; if (document.querySelector(".s2-modale") || (a && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName))){ ui.s2AMaj = true; stockAttenteMaj(); return; }
  stockRelire();
};
function stockRelire(){ ui.s2AMaj = false; try { if (HOST && !dirty && docsChanges()) loadHost(); else chargerStock(); render(true); } catch (e) { console.error(e); } }
/* opérations pas encore confirmées par le serveur : bandeau en haut du module et mention sur chaque mouvement concerné */
function stockAttente(){ try { return (STK && STK.attente && STK.attente()) || {mv:{}, n:0}; } catch (e) { return {mv:{}, n:0}; } }
window.stockAttenteMaj = function(){
  if (!STOCK_VUE) return; var A = stockAttente(), b = document.getElementById("s2-attente"), l = [];
  if (A.n) l.push(A.n + " opération(s) en attente d'envoi" + (A.horsLigne ? " : appareil hors ligne. Elles ne sont définitives qu'après confirmation du serveur" : "…")); else if (A.horsLigne) l.push("Hors ligne : les données affichées peuvent dater");
  if (ui.s2AMaj) l.push("Des données plus récentes sont arrivées : touchez ici pour actualiser");
  if (b){ b.textContent = l.join(" · "); b.hidden = !l.length; }
  Array.prototype.forEach.call(document.querySelectorAll("[data-att]"), function(x){ x.hidden = !A.mv[x.getAttribute("data-att")]; });
};

function stockVue(v){
  if (!S.mat || !S.lines){ v.appendChild(el("p", {class:"mut", text:"Chargement du stock…"})); return; }
  if (!ui.stk){ var h = (location.hash || "").slice(1); ui.stk = STK_SECS.some(function(s){ return s[0] === h; }) ? h : "tb"; stockDemande(); }
  var nom = (STK_SECS.filter(function(s){ return s[0] === ui.stk; })[0] || STK_SECS[0])[1];
  var hero = el("div", {class:"s2-hero"}, el("div", {class:"s2-hero-photo"}),
    el("div", {class:"s2-hero-tx"}, el("h1", {text:ui.stk === "tb" ? "Gestion de stock" : nom}), el("p", {text:"TEK-TREND" + (ui.stk === "tb" ? " · matières, consommables, machines" : " · Gestion de stock")})),
    el("div", {class:"s2-hero-date", text:new Date().toLocaleDateString("fr-FR", {weekday:"long", day:"numeric", month:"long", year:"numeric"})}));
  v.appendChild(hero);
  if (!HOST || !window.parent || window.parent === window){   /* page ouverte seule (essais) : navigation interne */
    var nav = el("nav", {class:"s2-nav"}); STK_SECS.forEach(function(s){ nav.appendChild(el("button", {class:ui.stk === s[0] ? "on" : "", text:s[1], onclick:function(){ stockAller(s[0]); }})); }); v.appendChild(nav);
  }
  if (lectureSeule()) v.appendChild(el("div", {class:"msg", text:"Lecture seule : vous consultez le stock sans pouvoir le modifier."}));
  var bAtt = el("div", {class:"msg", id:"s2-attente", role:"status", onclick:function(){ if (ui.s2AMaj) stockRelire(); }}); bAtt.hidden = true; v.appendChild(bAtt);
  ({tb:s2Tableau, art:s2Articles, etat:s2Etat, mv:s2Mouvements, rec:s2Receptions, sor:s2Sorties, inv:s2Inventaires, prod:s2Production, mach:s2Machines, maint:s2Maintenance, rap:s2Rapports, par:s2Parametres})[ui.stk](v);
  stockAttenteMaj();
}

/* ---------- 1. Tableau de bord ---------- */
function s2Tableau(v){
  var L = stockLignes(), refs = Object.keys(S.mat).filter(stkActif), mvs = mvListe();
  var enStock = function(p){ return L.filter(function(l){ return l.pr === p && l.phys > 0; }); };
  var tissu = function(p){ return r2(L.filter(function(l){ return l.pr === p && l.cat === "Tissu" && l.u === "m"; }).reduce(function(s, l){ return s + Math.max(0, l.phys); }, 0)); };
  var valTek = r2(L.filter(function(l){ return l.pr === "TEK-TREND"; }).reduce(function(s, l){ return s + Math.max(0, l.phys) * l.prix; }, 0));
  var alertes = L.filter(stkAlerte);
  var k = el("div", {class:"s2-kpis"});
  function kpi(cls, icone, val, lib, sous, sec){ k.appendChild(el("button", {class:"s2-k " + cls, onclick:function(){ stockAller(sec); }}, ico(icone), el("span", {class:"s2-k-tx"}, el("span", {class:"s2-k-lib", text:lib}), el("b", {text:val}), el("em", {text:sous})))); }
  kpi("bleu", "boite", fmt(refs.length, 0), "Références actives", Object.keys(S.mat).length - refs.length ? (Object.keys(S.mat).length - refs.length) + " inactive(s)" : "articles de la fiche", "art");
  var tT = tissu("TEK-TREND"), tP = tissu("PERCKO");
  kpi("vert", "boite", fmt(enStock("TEK-TREND").length, 0) + " art.", "Stock TEK-TREND", (tT ? fmt(tT, 0) + " m de tissu · " : "") + (valTek ? "valeur indicative " + fmt(valTek, 0) : "valeur : prix à saisir"), "etat");
  kpi("violet", "boite", fmt(enStock("PERCKO").length, 0) + " art.", "Stock PERCKO", tP ? fmt(tP, 0) + " m de tissu" : "matières du client", "etat");
  kpi(alertes.length ? "rouge" : "gris", "alerte", fmt(alertes.length, 0), "Alertes stock", alertes.length ? "minimum, rupture ou besoin non couvert" : "aucune alerte", "etat");
  /* carte principale (identité « Gestion du rendement », 30/11/2026) : mêmes valeurs que les tuiles, hiérarchisées */
  if (typeof tkHero === "function"){
    var actS = L.filter(function(l){ return l.actif; }), tauxS = actS.length ? actS.filter(function(l){ return l.dispo > 0; }).length / actS.length * 100 : null, resS = L.filter(function(l){ return l.res > 0; }).length;
    var zh = el("div"); zh.innerHTML = tkHero({
      anneau:{pct:tauxS, lib:"Disponibilité", etat:tauxS == null ? "nul" : tauxS >= 90 ? "ok" : tauxS >= 70 ? "warn" : "bad"},
      chiffre:{val:fmt(refs.length, 0), lib:"Références actives", icone:"cube"},
      puces:[{val:fmt(alertes.length, 0), lib:"alertes", etat:alertes.length ? "bad" : "ok", clic:"stockAller('etat')"},
        {val:fmt(enStock("TEK-TREND").length, 0) + " art.", lib:"stock TEK-TREND", clic:"stockAller('etat')"},
        {val:fmt(enStock("PERCKO").length, 0) + " art.", lib:"stock PERCKO", clic:"stockAller('etat')"},
        {val:fmt(resS, 0), lib:"matières réservées", clic:"stockAller('prod')"}].concat(valTek ? [{val:fmt(valTek, 0), lib:"valeur indicative TEK-TREND", clic:"stockAller('rap')"}] : []),
      devise:"Ensemble pour la performance"});
    v.appendChild(zh.firstChild);
    k.classList.add("s2-kpis-sec");
  }
  v.appendChild(k);
  var inc = []; lotsActifs().filter(lotStockOuvert).forEach(function(lot){ var t = taillesInconnues(lot); if (t.length) inc.push(lot + " : " + t.join(", ")); });
  var sansP = Object.keys(S.mat).filter(function(r){ return stkActif(r) && !propDefini(r); }).length;
  if (sansP) v.appendChild(el("div", {class:"msg"}, sansP + " article(s) sans propriétaire défini : ils sont comptés TEK-TREND en attendant. ", lectureSeule() ? null : el("button", {class:"btn small sec", text:"Définir les propriétaires", onclick:function(){ stockAller("art"); ui.s2Vue = "aff"; render(); }})));
  if (inc.length) v.appendChild(el("div", {class:"msg err", text:"Taille(s) absente(s) de la nomenclature, matières non calculées. " + inc.join(" · ")}));

  var g1 = el("div", {class:"s2-grille2"});
  var cm = carteS2("Mouvements récents", "horloge", lienS2("Voir tous", "mv"));
  var rec = mvs.slice().sort(function(a, b){ return (b.ts || 0) - (a.ts || 0) || (a.d < b.d ? 1 : -1); }).slice(0, 6);
  cm.appendChild(rec.length ? tableS2([["Date"], ["Type"], ["Article"], ["Propriétaire"], ["Quantité", "n"], ["Référence"]], rec.map(function(m){
    var e = mvEffet(m), t = (m.t === "T" || m.t === "V") ? "info" : e > 0 ? "ok" : e < 0 ? "bad" : "info";
    return el("tr", null, tdS2(dmy(m.d) + " " + heureDe(m)), tdS2(badgeS2(nomType(m).split(" · ")[0], t)), tdS2(artNom(m.ref)), tdS2(propBadge(mvProp(m))), tdS2((e > 0 ? "+" : "") + qS2(m.ref, e || m.q), "n " + t), tdS2(m.lot || m.doc || ""));
  })) : videS2("Aucun mouvement enregistré pour l'instant."));
  g1.appendChild(cm);
  var cp = carteS2("Stock par propriétaire", "camembert"), nT = enStock("TEK-TREND").length, nP = enStock("PERCKO").length, tot = nT + nP;
  var pctP = tot ? Math.round(nP / tot * 100) : 0;
  var donut = el("div", {class:"s2-donut", style:"background:conic-gradient(var(--s2-percko) 0 " + pctP + "%, var(--s2-tek) " + pctP + "% 100%)" + (tot ? "" : ";background:var(--line)")}, el("div", null, el("b", {text:String(tot)}), el("span", {text:"articles en stock"})));
  cp.appendChild(el("div", {class:"s2-repart"}, donut, el("ul", {class:"s2-leg"},
    el("li", null, el("i", {class:"percko"}), el("span", null, el("b", {text:"PERCKO"}), el("small", {text:nP + " article(s)" + (tP ? " · " + fmt(tP, 0) + " m de tissu" : "")})), el("strong", {text:tot ? pctP + " %" : "—"})),
    el("li", null, el("i", {class:"tek"}), el("span", null, el("b", {text:"TEK-TREND"}), el("small", {text:nT + " article(s)" + (tT ? " · " + fmt(tT, 0) + " m de tissu" : "")})), el("strong", {text:tot ? (100 - pctP) + " %" : "—"})))));
  g1.appendChild(cp); v.appendChild(g1);

  var g2 = el("div", {class:"s2-grille3"});
  var ce = carteS2("État du stock", "boite"), sous = L.filter(function(l){ return l.actif && l.sousSeuil && !l.rupture; }).length, rup = L.filter(function(l){ return l.actif && l.rupture; }).length;
  var resv = L.filter(function(l){ return l.res > 0; }).length, act = L.filter(function(l){ return l.actif; }), taux = act.length ? Math.round(act.filter(function(l){ return l.dispo > 0; }).length / act.length * 100) : 0;
  ce.appendChild(el("div", {class:"s2-etat"}, [[sous, "Sous le seuil", "warn"], [rup, "En rupture", "bad"], [resv, "Matières réservées", "info"], [taux + " %", "Taux de disponibilité", "ok"]].map(function(x){ return el("div", {class:"s2-etat-c " + x[2]}, el("b", {text:String(x[0])}), el("span", {text:x[1]})); })));
  g2.appendChild(ce);
  var cs = carteS2("Sorties par commande", "doc", lienS2("Voir plus", "prod")), par = {};
  mvs.forEach(function(m){ if (m.t !== "S" || !m.lot) return; var x = par[m.lot] || (par[m.lot] = {n:0, d:""}); x.n++; if (m.d > x.d) x.d = m.d; });
  var lots = Object.keys(par).sort(function(a, b){ return par[a].d < par[b].d ? 1 : -1; }).slice(0, 3);
  cs.appendChild(lots.length ? el("div", {class:"s2-cmds"}, lots.map(function(l){ return el("button", {class:"s2-cmd", onclick:function(){ ui.s2Lot = l; stockAller("prod"); }}, el("b", {text:l}), el("span", {text:par[l].n + " sortie(s) de matières"}), el("em", {text:"dernière le " + dmy(par[l].d)})); })) : videS2("Aucune sortie de matières vers une commande."));
  g2.appendChild(cs);
  var cmac = carteS2("État des machines", "cle", lienS2("Voir plus", "mach")), M = machinesTek();
  if (!M.liste.length) cmac.appendChild(videS2("Aucune machine enregistrée pour TEK-TREND."));
  else {
    var pc = Math.round(M.n.service / M.liste.length * 100);
    cmac.appendChild(el("div", {class:"s2-repart"}, el("div", {class:"s2-donut vert", style:"background:conic-gradient(var(--s2-ok) 0 " + pc + "%, var(--line) " + pc + "% 100%)"}, el("div", null, el("b", {text:pc + " %"}), el("span", {text:"en marche"}))),
      el("ul", {class:"s2-leg"}, [["En marche", M.n.service, "ok"], ["À l'arrêt", M.liste.length - M.n.service, "bad"]].map(function(x){ return el("li", null, el("i", {class:x[2]}), el("span", null, el("b", {text:x[0]})), el("strong", {text:String(x[1])})); }))));
  }
  g2.appendChild(cmac); v.appendChild(g2);
  if (alertes.length){
    var ca = carteS2("Alertes de stock", "alerte", lienS2("Stock actuel", "etat"));
    ca.appendChild(tableS2([["Article"], ["Propriétaire"], ["Disponible", "n"], ["Minimum", "n"], ["État"]], alertes.slice(0, 8).map(function(l){ var s = stkStatut(l); return el("tr", null, tdS2(l.des), tdS2(propBadge(l.pr)), tdS2(qS2(l.ref, l.dispo), "n"), tdS2(l.seuil ? qS2(l.ref, l.seuil) : "—", "n"), tdS2(badgeS2(s[0], s[1]))); })));
    v.appendChild(ca);
  }
}
/* machines TEK-TREND (module Machines : tek_machines, tek_arrets) — lecture seule ici */
function machinesTek(){
  var m = {}, a = {}; try { m = window.parent.getJSON("tek_machines", {}) || {}; a = window.parent.getJSON("tek_arrets", {}) || {}; } catch (e) {}
  var ouverts = {}; Object.keys(a).forEach(function(k){ var x = a[k]; if (x && !x.fin) ouverts[x.machineId] = x; });
  var n = {service:0, maintenance:0, panne:0, hors:0};
  var liste = Object.keys(m).map(function(id){ var x = m[id] || {}, ar = ouverts[id], et = x.statut === "retiree" ? "hors" : ar ? (ar.cause === "maintenance" || ar.cause === "reglage" ? "maintenance" : "panne") : "service"; n[et]++; return {id:id, nom:x.nom || id, type:x.type || "", marque:x.marque || "", serie:x.serie || "", etat:et, arret:ar || null}; });
  return {liste:liste, n:n};
}

/* ---------- 2. Articles ---------- */
function s2Filtres(opts){
  var f = ui.s2F || (ui.s2F = {}), row = el("div", {class:"s2-filtres"});
  var q = el("input", {type:"search", placeholder:"Rechercher : code, désignation, code-barres…", value:f.q || ""});
  q.addEventListener("input", function(){ f.q = q.value; clearTimeout(ui.s2T); ui.s2T = setTimeout(function(){ render(true); var x = document.querySelector(".s2-filtres input[type=search]"); if (x){ x.focus(); x.setSelectionRange(x.value.length, x.value.length); } }, 250); });
  row.appendChild(el("label", {class:"s2-rech"}, q));
  function s(k, lbl, list){ var x = sel([["", lbl]].concat(list.map(function(o){ return Array.isArray(o) ? o : [o, o]; })), f[k] || ""); x.addEventListener("change", function(){ f[k] = x.value; render(true); }); row.appendChild(x); }
  s("pr", "Tous les propriétaires", PROPRIETAIRES);
  s("cat", "Toutes les catégories", stkCats());
  if (!opts || opts.emp !== false) s("emp", "Tous les emplacements", stkEmps());
  return row;
}
function s2Garde(l){
  var f = ui.s2F || {}, q = slugRef(f.q || "").toLowerCase();
  if (f.pr && l.pr !== f.pr) return false;
  if (f.cat && l.cat !== f.cat) return false;
  if (f.emp && l.empl !== f.emp) return false;
  if (q && (slugRef(l.ref + " " + l.des + " " + ((S.sp[l.ref] || {}).refF || "") + " " + ((S.sp[l.ref] || {}).cb || "")).toLowerCase().indexOf(q) < 0)) return false;
  return true;
}
function s2Articles(v){
  if (ui.stEdit){ s2Fiche(v, ui.stEdit); return; }
  if (ui.s2Voir){ s2ArticleDetail(v, ui.s2Voir); return; }
  if (ui.s2Vue === "aff" || ui.s2Vue === "xls"){
    v.appendChild(el("div", {class:"s2-retour"}, el("button", {class:"btn small sec", text:"← Articles", onclick:function(){ ui.s2Vue = null; render(); }})));
    var z = el("div", {class:"s2-ancien"}); if (ui.s2Vue === "aff") stkAffectation(z, etatStock()); else z.appendChild(stockCompletCard()); v.appendChild(z); return;
  }
  var c = carteS2("Articles", "boite", lectureSeule() ? null : el("span", {class:"s2-act"},
    el("button", {class:"btn small sec", text:"Par famille · propriétaires", title:"Tous les articles par famille et par classe : propriétaire, ajout, modification", onclick:function(){ ui.s2Vue = "aff"; render(); }}),
    el("button", {class:"btn small sec", text:"Excel (export / import)", onclick:function(){ ui.s2Vue = "xls"; render(); }}),
    el("button", {class:"btn small", text:"+ Nouvel article", onclick:function(){ ui.stNeuf = {cat:(ui.s2F || {}).cat || "", sf:""}; ui.stEdit = "+"; render(); }})));
  c.appendChild(s2Filtres());
  var L = stockLignes(), par = {}; L.forEach(function(l){ (par[l.ref] = par[l.ref] || []).push(l); });
  var refs = Object.keys(S.mat).map(function(r){ var sp = S.sp[r] || {}; return {ref:r, des:S.mat[r][0], cat:S.mat[r][1], u:S.mat[r][2], pr:propDe(r), empl:sp.empl || "", actif:stkActif(r)}; })
    .filter(s2Garde).sort(function(a, b){ return stkCats().indexOf(a.cat) - stkCats().indexOf(b.cat) || (a.des < b.des ? -1 : 1); });
  c.appendChild(el("p", {class:"mut s2-compte", text:refs.length + " article(s)"}));
  c.appendChild(refs.length ? tableS2([["Code"], ["Désignation"], ["Catégorie"], ["Propriétaire"], ["Unité"], ["Stock", "n"], ["Emplacement"], [""]], refs.map(function(a){
    var ls = (par[a.ref] || []), st = ls.filter(function(l){ return l.pr === a.pr; }).reduce(function(s, l){ return s + l.phys; }, 0), au = ls.filter(function(l){ return l.pr !== a.pr && l.phys; }), sp = S.sp[a.ref] || {};
    var tr = el("tr", {class:a.actif ? "" : "inactif"}, tdS2(a.ref, "code"), tdS2(el("span", null, el("b", {text:a.des}), sp.sfam ? el("small", {text:sp.sfam}) : null)), tdS2(a.cat), tdS2(propBadge(a.pr)), tdS2(a.u), tdS2(el("span", null, qS2(a.ref, st), au.map(function(l){ return el("small", {class:"neg", text:"+ ancien stock " + l.pr + " : " + qS2(a.ref, l.phys)}); })), "n" + (st < 0 ? " neg" : "")), tdS2(a.empl || "—"),
      tdS2(el("span", {class:"s2-act"}, el("button", {class:"btn small sec", text:"Voir", onclick:function(){ ui.s2Voir = a.ref; render(); }}), lectureSeule() ? null : el("button", {class:"btn small sec", text:"Modifier", onclick:function(){ ui.stEdit = a.ref; render(); }}))));
    return tr;
  }), "s2-arts") : videS2("Aucun article ne correspond."));
  v.appendChild(c);
}
function s2ArticleDetail(v, ref){
  var a = art(ref), sp = S.sp[ref] || {}, L = stockLignes().filter(function(l){ return l.ref === ref; });
  var c = carteS2(a.des, "boite", el("span", {class:"s2-act"}, el("button", {class:"btn small sec", text:"← Articles", onclick:function(){ ui.s2Voir = null; render(); }}), lectureSeule() ? null : el("button", {class:"btn small", text:"Modifier", onclick:function(){ ui.s2Voir = null; ui.stEdit = ref; render(); }})));
  var info = [["Code", ref], ["Catégorie", a.fam + (sp.sfam ? " · " + sp.sfam : "")], ["Propriétaire", propDe(ref)], ["Unité", a.u], ["Fournisseur", sp.fourn], ["Réf. fournisseur", sp.refF], ["Emplacement", sp.empl],
    ["Stock minimum", sp.seuil ? qS2(ref, sp.seuil) : ""], ["Stock maximum", sp.smax ? qS2(ref, sp.smax) : ""], ["Prix d'achat", propDe(ref) === "TEK-TREND" && sp.prix ? fmt(sp.prix, 3) + " / " + a.u : ""]];
  var car = sp.car || {}; Object.keys(CAR_LIB).forEach(function(k){ if (car[k]) info.push([CAR_LIB[k], car[k]]); });
  c.appendChild(el("dl", {class:"s2-dl"}, info.filter(function(x){ return x[1]; }).map(function(x){ return el("div", null, el("dt", {text:x[0]}), el("dd", {text:String(x[1])})); })));
  c.appendChild(tableS2([["Propriétaire"], ["Physique", "n"], ["Réservé", "n"], ["Indisponible", "n"], ["Disponible", "n"], ["État"]], L.map(function(l){ var s = stkStatut(l); return el("tr", null, tdS2(propBadge(l.pr)), tdS2(qS2(ref, l.phys), "n"), tdS2(qS2(ref, l.res), "n"), tdS2(qS2(ref, l.ind), "n"), tdS2(qS2(ref, l.dispo), "n b"), tdS2(badgeS2(s[0], s[1]))); })));
  v.appendChild(c);
  var h = carteS2("Historique des mouvements", "horloge"), ms = mvListe().filter(function(m){ return m.ref === ref; }).sort(function(x, y){ return x.d < y.d ? 1 : x.d > y.d ? -1 : (y.ts || 0) - (x.ts || 0); });
  h.appendChild(ms.length ? mvTable(ms) : videS2("Aucun mouvement pour cet article."));
  v.appendChild(h);
  var hi = Object.keys(S.hi || {}).map(function(k){ return S.hi[k]; }).filter(function(x){ return x && x.ref === ref; }).sort(function(x, y){ return (y.ts || 0) - (x.ts || 0); });
  var lj = (S.bomJ || []).filter(function(j){ return String(j.t).indexOf(ref) >= 0; }).slice(-20).reverse();
  var ch = carteS2("Historique des modifications de la fiche", "doc");
  ch.appendChild(hi.length ? tableS2([["Date"], ["Champ"], ["Ancienne valeur"], ["Nouvelle valeur"], ["Motif"], ["Par"]], [].concat.apply([], hi.map(function(x){ return (x.ch || []).map(function(y){ return el("tr", null, tdS2(dmy(x.d) + " " + (x.ts ? new Date(x.ts).toTimeString().slice(0, 5) : "")), tdS2(y.c, "b"), tdS2(y.a || "vide"), tdS2(y.n || "vide"), tdS2(x.motif || ""), tdS2(x.u || "")); }); })), "s2-hist") : videS2("Aucune modification enregistrée (historique tenu depuis le 23/12/2026)."));
  if (lj.length) ch.appendChild(tableS2([["Date"], ["Consommations (nomenclature)"], ["Par"]], lj.map(function(j){ return el("tr", null, tdS2(dmy(j.d)), tdS2(j.t), tdS2(j.u || "")); })));
  v.appendChild(ch);
}
var CAR_LIB = {compo:"Composition", coul:"Couleur", larg:"Largeur", gram:"Grammage", lotN:"N° de lot", type:"Type", dims:"Dimensions", emb:"Caractéristiques d'emballage"};
var CAR_PAR_CAT = {Tissu:["compo", "coul", "larg", "gram", "lotN"], Fil:["coul", "type"], Packaging:["type", "dims", "emb"]};
function s2Fiche(v, ref0){
  var neuf = ref0 === "+", pre = (neuf && ui.stNeuf) || {}, m0 = neuf ? ["", pre.cat || "Accessoire", ({Tissu:"m", Colle:"m", Fil:"m"})[pre.cat] || (/fil|velcro|sangle/i.test(pre.sf || "") ? "m" : "pièce")] : (S.mat[ref0] || ["", "", ""]), sp0 = neuf ? {} : (S.sp[ref0] || {}), car0 = sp0.car || {};
  var nbMv = neuf ? 0 : mvListe().filter(function(m){ return m.ref === ref0; }).length;
  var c = carteS2(neuf ? "Nouvel article" : "Modifier l'article " + ref0, "boite");
  function champ(lbl, inp, aide){ return el("label", {class:"s2-ch"}, el("span", {text:lbl}), inp, aide ? el("small", {text:aide}) : null); }
  function liste(id, vals){ var d = el("datalist", {id:id}); vals.forEach(function(x){ d.appendChild(el("option", {value:x})); }); return d; }
  var iRef = el("input", {type:"text", value:neuf ? "" : ref0, placeholder:"ex. FIL-POLY-NOIR"}); if (!neuf) iRef.disabled = true;
  var iDes = el("input", {type:"text", value:m0[0]});
  var iCat = sel(stkCats().map(function(x){ return [x, x]; }), m0[1] || "Accessoire");
  var iSf = el("input", {type:"text", value:sp0.sfam || pre.sf || "", list:"s2-dl-sf"});
  var iProp = sel((!neuf && propDefini(ref0) ? [] : [["", "— à choisir —"]]).concat(PROPRIETAIRES.map(function(x){ return [x, x]; })), !neuf && propDefini(ref0) ? sp0.prop : "");   /* jamais choisi d'office (23/12/2026) */
  var iU = el("input", {type:"text", value:m0[2], list:"s2-dl-u"}); if (nbMv){ iU.disabled = true; iU.title = "Unité figée : l'article a déjà des mouvements"; }
  var iRF = el("input", {type:"text", value:sp0.refF || ""}), iF = el("input", {type:"text", value:sp0.fourn || ""}), iCb = el("input", {type:"text", value:sp0.cb || "", placeholder:"facultatif"});
  var iMin = el("input", {type:"number", inputmode:"decimal", step:"0.01", value:sp0.seuil || ""}), iMax = el("input", {type:"number", inputmode:"decimal", step:"0.01", value:sp0.smax || "", placeholder:"facultatif"});
  var iE = el("input", {type:"text", value:sp0.empl || "", list:"s2-dl-e"}), iP = el("input", {type:"number", inputmode:"decimal", step:"0.001", value:sp0.prix || ""});
  var iAct = el("input", {type:"checkbox"}); iAct.checked = !sp0.inactif;
  var iDocs = el("input", {type:"text", value:sp0.docs || "", placeholder:"lien vers la fiche technique (facultatif)"});
  var iCond = el("input", {type:"number", inputmode:"decimal", step:"0.01", value:sp0.cond || "", placeholder:"ex. 5000 (m par cône)"}), iDel = el("input", {type:"number", inputmode:"numeric", value:sp0.delai || "", placeholder:"jours"});
  var iCv = el("input", {type:"checkbox"}); iCv.checked = !!sp0.clientVisible;
  var idF = neuf ? "_neuf" : ref0, wFam = el("div", {class:"s2-ch"}, el("span", {text:"Familles produit PERCKO"}), famCheckboxes(idF, "s2-fam-"));
  var gCar = el("div", {class:"s2-champs"}), iCar = {};
  function majCar(){ gCar.innerHTML = ""; (CAR_PAR_CAT[iCat.value] || []).forEach(function(k){ iCar[k] = iCar[k] || el("input", {type:"text", value:car0[k] || ""}); gCar.appendChild(champ(CAR_LIB[k], iCar[k])); }); gCar.hidden = !gCar.children.length; }
  iCat.addEventListener("change", majCar);
  var iMP = el("input", {type:"text", placeholder:"obligatoire"}), wMP = champ("Motif du changement de propriétaire", iMP, "aucun stock n'est transféré ; les anciens mouvements gardent leur propriétaire");
  function majPrix(){ wPrix.hidden = iProp.value !== "TEK-TREND"; wMP.hidden = neuf || !iProp.value || iProp.value === propDe(ref0) || (!nbMv && !propDefini(ref0)); }
  var wPrix = champ("Prix d'achat (par unité)", iP, "articles TEK-TREND seulement"); iProp.addEventListener("change", majPrix);
  c.appendChild(liste("s2-dl-sf", sortedUnique(Object.keys(S.sp).map(function(r){ return (S.sp[r] || {}).sfam; }).filter(Boolean).concat(SFAM_ORDRE)))); c.appendChild(liste("s2-dl-u", stkUnites())); c.appendChild(liste("s2-dl-e", stkEmps()));
  c.appendChild(el("h4", {class:"s2-sous", text:"Identification"}));
  c.appendChild(el("div", {class:"s2-champs"}, champ("Code article", iRef, neuf ? "majuscules, sans espace : le code ne change plus ensuite" : ""), champ("Désignation", iDes), champ("Catégorie", iCat, "liste dans Paramètres"), champ("Sous-catégorie", iSf), champ("Propriétaire", iProp, "un article a un seul propriétaire"), wMP, champ("Unité de mesure", iU, nbMv ? "figée : " + nbMv + " mouvement(s)" : "")));
  c.appendChild(el("h4", {class:"s2-sous", text:"Approvisionnement et stock"}));
  c.appendChild(el("div", {class:"s2-champs"}, champ("Fournisseur principal", iF), champ("Référence fournisseur", iRF), champ("Code-barres", iCb), champ("Stock minimum", iMin), champ("Stock maximum", iMax), champ("Emplacement principal", iE), champ("Conditionnement", iCond, "quantité par cône, rouleau, carton…"), champ("Délai d'approvisionnement", iDel, "en jours"), wPrix));
  c.appendChild(el("h4", {class:"s2-sous", text:"Client PERCKO"}));
  c.appendChild(el("div", {class:"s2-champs"}, wFam, el("label", {class:"s2-coche"}, iCv, el("span", {text:"Visible dans l'état envoyé au client PERCKO"}))));
  c.appendChild(el("h4", {class:"s2-sous", text:"Caractéristiques"})); c.appendChild(gCar);
  c.appendChild(el("div", {class:"s2-champs"}, champ("Documents / fiche technique", iDocs), el("label", {class:"s2-coche"}, iAct, el("span", {text:"Article actif"}))));
  majCar(); majPrix();
  c.appendChild(el("div", {class:"actions s2-pied-f"}, el("button", {class:"btn sec", text:"Annuler", onclick:function(){ ui.stEdit = null; render(); }}),
    el("button", {class:"btn", text:"✔ Enregistrer l'article", onclick:function(){
      ui.gardeForm = true;   /* en cas d'erreur, la saisie reste à l'écran */
      try { commit(function(){
        var ref = neuf ? slugRef(iRef.value) : ref0;
        if (!ref) throw new Error("Code article obligatoire.");
        if (neuf && S.mat[ref]) throw new Error("Le code " + ref + " existe déjà.");
        var des = cleanTxt(iDes.value).toLocaleUpperCase("fr-FR"), u = cleanTxt(iU.value);   /* désignations en MAJUSCULES (23/12/2026) */
        if (!des) throw new Error("Désignation obligatoire."); if (!u) throw new Error("Unité obligatoire.");
        if (nbMv && u !== S.mat[ref][2]) throw new Error("Unité figée (mouvements existants).");
        var mn = numStk(iMin.value), mx = numStk(iMax.value); if (mx && mn && mx < mn) throw new Error("Le stock maximum est inférieur au minimum.");
        var car = {}; Object.keys(iCar).forEach(function(k){ if ((CAR_PAR_CAT[iCat.value] || []).indexOf(k) >= 0 && cleanTxt(iCar[k].value)) car[k] = cleanTxt(iCar[k].value); });
        /* on GARDE les autres réglages de l'article (familles produit, conditionnement, délai…) */
        var sp = JSON.parse(JSON.stringify(S.sp[ref] || {}));
        Object.assign(sp, {prop:iProp.value, sfam:cleanTxt(iSf.value), fourn:cleanTxt(iF.value), refF:cleanTxt(iRF.value), cb:cleanTxt(iCb.value), seuil:mn || 0, smax:mx || 0, empl:cleanTxt(iE.value),
          prix:iProp.value === "TEK-TREND" ? numStk(iP.value) || 0 : iProp.value ? 0 : sp0.prix || 0, car:car, docs:cleanTxt(iDocs.value), inactif:!iAct.checked,
          cond:numStk(iCond.value) || 0, delai:Math.round(numStk(iDel.value)) || 0, clientVisible:!!iCv.checked, pfam:pfamArr(ref).filter(function(f){ return PERCKO_FAMILLES.indexOf(f) < 0; }).concat(famCheckboxesValeurs(idF, "s2-fam-"))});
        Object.keys(sp).forEach(function(k){ var x = sp[k]; if (!x || (Array.isArray(x) && !x.length) || (typeof x === "object" && !Array.isArray(x) && !Object.keys(x).length)) delete sp[k]; });
        var mp = cleanTxt(iMP.value); if (neuf && !iProp.value) throw new Error("Choisissez le propriétaire : PERCKO ou TEK-TREND.");
        if (!neuf && iProp.value && (S.sp[ref] || {}).prop !== iProp.value) Object.assign(sp, changementProp(ref, iProp.value, mp));
        if (neuf && Object.keys(S.mat).some(function(r){ return S.mat[r][0].toLocaleUpperCase("fr-FR") === des && propDe(r) === iProp.value; })) throw new Error("Un article " + iProp.value + " porte déjà la désignation « " + des + " ».");
        var old = S.mat[ref] || [], rec = [des, iCat.value, u]; if (old[3]) rec.push(old[3]);
        else if (old[1] === "Tissu" && old[0] && old[0] !== des && old[0].toLocaleUpperCase("fr-FR") === des) rec.push(old[0]);   /* passage en majuscules : le nom de coupe reste lié */
        matEcrire(ref, rec, mp);
        if (JSON.stringify(sp) !== JSON.stringify(S.sp[ref] || {})) spEcrire(ref, Object.keys(sp).length ? sp : null, mp);
        if (ui.affV) delete ui.affV[ref]; ui.stEdit = null; ui.stNeuf = null; ui.s2Voir = ui.s2Vue === "aff" ? null : ref;   /* ouvert depuis « Par famille » : on y revient */
      }, "Article enregistré"); } finally { ui.gardeForm = false; }
    }})));
  v.appendChild(c);
}

/* ---------- 3. Stock actuel ---------- */
function s2Etat(v){
  var c = carteS2("Stock actuel", "boite");
  c.appendChild(s2Filtres());
  var f = ui.s2F || {}, sv = sel([["", "Tous les états"], ["alerte", "Alertes (minimum, rupture, manque)"], ["dispo", "Disponibles"], ["zero", "Sans stock"]], f.st || "");
  sv.addEventListener("change", function(){ f.st = sv.value; ui.s2F = f; render(true); }); c.querySelector(".s2-filtres").appendChild(sv);
  var L = stockLignes().filter(function(l){ return l.actif && s2Garde(l) && (!f.st || (f.st === "alerte" ? stkAlerte(l) : f.st === "dispo" ? l.dispo > 0 : l.phys <= 0)); })
    .sort(function(a, b){ return stkCats().indexOf(a.cat) - stkCats().indexOf(b.cat) || (a.des < b.des ? -1 : 1) || (a.pr < b.pr ? -1 : 1); });
  c.appendChild(el("p", {class:"mut s2-compte", text:L.length + " ligne(s) · disponible = physique − réservé − indisponible"}));
  c.appendChild(L.length ? tableS2([["Article"], ["Catégorie"], ["Propriétaire"], ["Physique", "n"], ["Réservé", "n"], ["Indisponible", "n"], ["Disponible", "n"], ["Minimum", "n"], ["Emplacement"], ["État"]], L.map(function(l){
    var s = stkStatut(l);
    return el("tr", {class:s[1] === "bad" ? "s2-alerte" : ""}, tdS2(el("button", {class:"s2-nom", onclick:function(){ ui.s2Voir = l.ref; stockAller2("art"); }}, el("b", {text:l.des}), el("small", {text:l.ref}))), tdS2(l.cat), tdS2(propBadge(l.pr)),
      tdS2(qS2(l.ref, l.phys), "n"), tdS2(l.res ? qS2(l.ref, l.res) : "—", "n"), tdS2(l.ind ? qS2(l.ref, l.ind) : "—", "n"), tdS2(qS2(l.ref, l.dispo), "n b" + (l.dispo < 0 ? " neg" : "")), tdS2(l.seuil ? qS2(l.ref, l.seuil) : "—", "n"), tdS2(l.empl || "—"), tdS2(badgeS2(s[0], s[1])));
  }), "s2-etat-t") : videS2("Aucun article ne correspond."));
  c.appendChild(el("p", {class:"mut s2-note", text:"Réservé = matières réservées aux commandes (Stock production) et pas encore sorties. Indisponible = en quarantaine. Manque = besoins des commandes en cours que le stock utilisable ne couvre pas."}));
  v.appendChild(c);
}
function stockAller2(sec){ var voir = ui.s2Voir; ui.stk = sec; ui.stEdit = null; ui.s2Form = null; ui.s2Voir = voir; render(); }

/* ---------- 4. Mouvements ---------- */
function mvTable(ms){
  return tableS2([["Date"], ["Type"], ["Article"], ["Propriétaire"], ["Quantité", "n"], ["Emplacement"], ["Commande / doc."], ["Motif"], ["Par"], [""]], ms.map(function(m){
    var e = mvEffet(m), cls = (m.t === "T" || m.t === "Q" || m.t === "V") ? "info" : e > 0 ? "ok" : "bad", ann = mvAnnule(m.id);
    return el("tr", {class:ann || m.corr ? "annule" : ""}, tdS2(dmy(m.d) + (heureDe(m) ? " " + heureDe(m) : "")), tdS2(el("span", null, badgeS2(nomType(m), cls), attBadge(m.id))), tdS2(el("span", null, el("b", {text:m.des || artNom(m.ref)}), el("small", {text:m.ref}))), tdS2(propBadge(mvProp(m))),
      tdS2(((m.t === "T" || m.t === "Q" || m.t === "V") ? "" : e > 0 ? "+" : "") + qS2(m.ref, (m.t === "T" || m.t === "Q" || m.t === "V") ? m.q : e), "n " + cls), tdS2(m.t === "T" ? (m.emp || "?") + " → " + (m.emp2 || "?") : (m.emp || "")),
      tdS2([m.lot, m.doc, m.mach ? "machine " + m.mach : ""].filter(Boolean).join(" · ")), tdS2([m.motif, m.com].filter(Boolean).join(" · ")), tdS2(m.u || ""),
      tdS2(ann || m.corr || lectureSeule() ? (ann ? badgeS2("annulé", "gris") : null) : m.t === "V" ? null : el("button", {class:"btn small sec", text:"Annuler", onclick:function(){ demanderAnnulation(m); }})));
  }), "s2-mv");
}
function attBadge(id){ var b = el("span", {class:"s2-badge warn", "data-att":id, text:"en attente d'envoi"}); b.hidden = !stockAttente().mv[id]; return b; }
function s2Mouvements(v){
  if (ui.s2Form){ s2Saisie(v, ui.s2Form); return; }
  var c = carteS2("Historique des mouvements", "horloge", lectureSeule() ? null : el("span", {class:"s2-act"},
    el("button", {class:"btn small", text:"+ Ajustement / correction", onclick:function(){ ui.s2Form = "A"; render(); }}),
    el("button", {class:"btn small sec", text:"Transfert", onclick:function(){ ui.s2Form = "T"; render(); }}),
    el("button", {class:"btn small sec", text:"Quarantaine", onclick:function(){ ui.s2Form = "Q"; render(); }}),
    el("button", {class:"btn small sec", text:"Retour hors commande", onclick:function(){ ui.s2Form = "R"; render(); }})));
  var f = ui.s2F || (ui.s2F = {});
  c.appendChild(s2Filtres({emp:false}));
  var row = c.querySelector(".s2-filtres"), st = sel([["", "Tous les types"]].concat(Object.keys(STK_TYPES_N).map(function(k){ return [k, STK_TYPES_N[k]]; })), f.t || "");
  st.addEventListener("change", function(){ f.t = st.value; render(true); }); row.appendChild(st);
  var du = el("input", {type:"date", value:f.du || "", title:"Du"}), au = el("input", {type:"date", value:f.au || "", title:"Au"});
  du.addEventListener("change", function(){ f.du = du.value; render(true); }); au.addEventListener("change", function(){ f.au = au.value; render(true); }); row.appendChild(du); row.appendChild(au);
  var q = slugRef(f.q || "").toLowerCase();
  var ms = mvListe().filter(function(m){ return (!f.t || m.t === f.t) && (!f.pr || mvProp(m) === f.pr) && (!f.cat || art(m.ref).fam === f.cat) && (!f.du || m.d >= f.du) && (!f.au || m.d <= f.au)
    && (!q || slugRef(m.ref + " " + artNom(m.ref) + " " + (m.lot || "") + " " + (m.doc || "")).toLowerCase().indexOf(q) >= 0); })
    .sort(function(a, b){ return a.d < b.d ? 1 : a.d > b.d ? -1 : (b.ts || 0) - (a.ts || 0); });
  c.appendChild(el("p", {class:"mut s2-compte", text:ms.length + " mouvement(s)" + (ms.length > 300 ? " · 300 premiers affichés" : "")}));
  c.appendChild(ms.length ? mvTable(ms.slice(0, 300)) : videS2("Aucun mouvement ne correspond."));
  c.appendChild(el("p", {class:"mut s2-note", text:"Un mouvement validé ne s'efface jamais : « Annuler » demande un motif et ajoute une écriture inverse, visible ici avec son auteur. Un retour s'annule avant la sortie correspondante."}));
  v.appendChild(c);
}

/* ---------- saisie d'un mouvement (entrée, sortie, retour, rebut, ajustement, transfert, quarantaine) ---------- */
var S2_TITRES = {E:"Réception de matières", S:"Sortie hors commande", R:"Retour hors commande", P:"Mise au rebut", A:"Ajustement, correction ou régularisation", T:"Transfert entre emplacements", Q:"Quarantaine (stock indisponible)"};
function s2Saisie(v, t){
  var c = carteS2(S2_TITRES[t], "doc", el("button", {class:"btn small sec", text:"Fermer", onclick:function(){ ui.s2Form = null; render(); }}));
  if (lectureSeule()){ c.appendChild(videS2("Lecture seule.")); v.appendChild(c); return; }
  function champ(lbl, inp, aide){ return el("label", {class:"s2-ch"}, el("span", {text:lbl}), inp, aide ? el("small", {text:aide}) : null); }
  var refs = Object.keys(S.mat).filter(stkActif).sort(function(a, b){ return S.mat[a][0] < S.mat[b][0] ? -1 : 1; });
  var dl = el("datalist", {id:"s2-dl-art"}); refs.forEach(function(r){ dl.appendChild(el("option", {value:r + " — " + S.mat[r][0]})); }); c.appendChild(dl);
  var iArt = el("input", {type:"text", list:"s2-dl-art", placeholder:"code, désignation ou code-barres"});
  var iPr = el("select"), iQ = el("input", {type:"number", inputmode:"decimal", step:"0.01", placeholder:t === "A" || t === "Q" ? "+ ajoute, − retire" : ""});
  var maintenant = new Date(), iD = el("input", {type:"date", value:today()}), iH = el("input", {type:"time", value:String(maintenant.getHours()).padStart(2, "0") + ":" + String(maintenant.getMinutes()).padStart(2, "0")});
  var emps = stkEmps(); var dle = el("datalist", {id:"s2-dl-emp"}); emps.forEach(function(x){ dle.appendChild(el("option", {value:x})); }); c.appendChild(dle);
  var iEmp = el("input", {type:"text", list:"s2-dl-emp"}), iEmp2 = el("input", {type:"text", list:"s2-dl-emp"});
  var lst = t === "S" ? STK_ST.S.filter(function(x){ return STK_ST_LIBRE.indexOf(x[0]) >= 0; }).sort(function(a, b){ return STK_ST_LIBRE.indexOf(a[0]) - STK_ST_LIBRE.indexOf(b[0]); }) : STK_ST[t];
  var iSt = lst ? sel(lst, lst[0][0]) : null, iMotif = el("input", {type:"text", placeholder:t === "A" || t === "P" || t === "Q" || t === "S" || t === "R" ? "obligatoire" : "facultatif"});
  var lots = lotsValides ? lotsValides() : [], iLot = sel([["", "—"]].concat(lots.slice().reverse().map(function(l){ return [l, l]; })), "");
  var M = machinesTek(), iMach = sel([["", "—"]].concat(M.liste.map(function(m){ return [m.id, m.nom + (m.serie ? " (" + m.serie + ")" : "")]; })), "");
  var iDoc = el("input", {type:"text", placeholder:t === "E" ? "bon de livraison, facture…" : "facultatif"}), iCom = el("input", {type:"text", placeholder:"facultatif"});
  var info = el("p", {class:"s2-info"});
  function refChoisie(){ var x = cleanTxt(iArt.value).split(" — ")[0], up = x.toUpperCase(); if (S.mat[x]) return x; if (S.mat[up]) return up; var cb = refs.filter(function(r){ return (S.sp[r] || {}).cb === x; })[0]; return cb || ""; }
  /* propriétaire : celui de la fiche ; l'autre n'est proposé que s'il reste un ancien stock à son nom (jamais pour une entrée) */
  function majProps(ref){ var pp = physParProp()[ref] || {}, d = propDe(ref), l = [d].concat(t === "E" ? [] : PROPRIETAIRES.filter(function(p){ return p !== d && pp[p]; })); iPr.innerHTML = ""; l.forEach(function(x){ iPr.appendChild(el("option", {value:x, text:x})); }); iPr.value = d; iPr.disabled = l.length < 2; }
  function majInfo(){
    var ref = refChoisie(); info.textContent = ""; if (!ref) return;
    if (!iArt.dataset.fait || iArt.dataset.fait !== ref){ iArt.dataset.fait = ref; majProps(ref); if (!iEmp.value) iEmp.value = (S.sp[ref] || {}).empl || ""; }
    var l = stockLignes().filter(function(x){ return x.ref === ref && x.pr === iPr.value; })[0];
    info.textContent = artNom(ref) + " · " + iPr.value + " : physique " + qS2(ref, l ? l.phys : 0) + " · disponible " + qS2(ref, l ? l.dispo : 0) + " · unité " + artUnite(ref) + (propDefini(ref) ? "" : " · PROPRIÉTAIRE NON DÉFINI dans la fiche : définissez-le avant de saisir");
  }
  iArt.addEventListener("input", majInfo); iArt.addEventListener("change", majInfo); iPr.addEventListener("change", majInfo);
  var g = el("div", {class:"s2-champs"}, champ("Article", iArt), champ("Propriétaire", iPr), champ(t === "A" || t === "Q" ? "Quantité (+ / −)" : "Quantité", iQ), champ("Date", iD), champ("Heure", iH));
  if (iSt) g.appendChild(champ(t === "A" ? "Nature" : "Type", iSt));
  if (t === "T"){ g.appendChild(champ("De l'emplacement", iEmp)); g.appendChild(champ("Vers l'emplacement", iEmp2)); } else g.appendChild(champ("Emplacement", iEmp));
  if (t === "P") g.appendChild(champ("Commande (OF)", iLot, "pour information : le rebut ne compte pas dans la consommation"));
  if (t === "S") c.appendChild(el("p", {class:"s2-info", text:"Consommables, maintenance ou autre motif seulement. Pour une commande, utilisez « Sortie pour une commande » : c'est la seule façon de compter la consommation de la commande."}));
  if (t === "R") c.appendChild(el("p", {class:"s2-info", text:"Retour d'une matière sortie hors commande. Pour une commande : Sorties › Retour au magasin."}));
  if (t === "S" || t === "P") g.appendChild(champ("Machine", iMach, "pièce de rechange, maintenance"));
  g.appendChild(champ("Motif", iMotif)); g.appendChild(champ("Document", iDoc)); g.appendChild(champ("Commentaire", iCom));
  c.appendChild(g); c.appendChild(info);
  var jeton = ui.s2Jeton || (ui.s2Jeton = nid("K"));
  c.appendChild(el("div", {class:"actions s2-pied-f"}, el("button", {class:"btn sec", text:"Annuler", onclick:function(){ ui.s2Form = null; ui.s2Jeton = null; render(); }}),
    el("button", {class:"btn", text:"Vérifier et valider", onclick:function(){
      var ref = refChoisie(), q = rU(ref, numStk(iQ.value)), sub = iSt ? iSt.value : "", pr = iPr.value, err = "";
      if (!ref) err = "Choisissez un article de la liste.";
      else if (!q) err = "Saisissez une quantité.";
      else if (t !== "A" && t !== "Q" && q < 0) err = "Quantité positive : pour corriger, utilisez un ajustement.";
      else if (t !== "E" && t !== "T" && !cleanTxt(iMotif.value) || (sub === "autre" && !cleanTxt(iMotif.value))) err = "Motif obligatoire pour ce mouvement.";
      else if (t === "T" && (!cleanTxt(iEmp.value) || !cleanTxt(iEmp2.value) || cleanTxt(iEmp.value) === cleanTxt(iEmp2.value))) err = "Indiquez deux emplacements différents.";
      else if (sub === "maintenance" && !iMach.value) err = "Choisissez la machine.";
      if (err){ toast(err); return; }
      var rec = {id:jeton + "-0", d:iD.value || today(), h:iH.value || "", t:t, ref:ref, q:q, pr:pr, emp:cleanTxt(iEmp.value), st:sub, motif:cleanTxt(iMotif.value), lot:t === "P" ? iLot.value : "", mach:iMach.value || "", doc:cleanTxt(iDoc.value), com:cleanTxt(iCom.value), u:utilisateur(), ts:Date.now()};
      if (t === "T") rec.emp2 = cleanTxt(iEmp2.value);
      Object.keys(rec).forEach(function(k){ if (rec[k] === "") delete rec[k]; });
      err = refusMouvement(rec); if (err){ toast(err); return; }
      s2Confirmer(rec, function(){
        commit(function(){ if (S.mv[rec.id]) throw new Error("Déjà enregistré."); var e2 = refusMouvement(rec); if (e2) throw new Error(e2); stkEcrire("mv", rec.id, rec); ui.s2Form = null; ui.s2Jeton = null; }, "Mouvement enregistré");
      });
    }})));
  v.appendChild(c);
  if (ui.s2Pref){ iArt.value = ui.s2Pref + " — " + artNom(ui.s2Pref); ui.s2Pref = null; majInfo(); }
}
/* contrôles d'un mouvement saisi hors commande (refaits au moment de l'enregistrement) */
function refusMouvement(m){
  if (!S.mat[m.ref]) return "Article inconnu.";
  if (sansProp([m.ref])) return sansProp([m.ref]);
  var pp = (physParProp()[m.ref] || {})[m.pr] || 0, iv = Math.max(0, (indispoParProp()[m.ref] || {})[m.pr] || 0), def = propDe(m.ref), res = m.pr === def ? reservesTotales()[m.ref] || 0 : 0, dsp = r4(pp - iv - res), Q = function(x){ return qS2(m.ref, Math.max(0, x)); };
  if (m.t === "E"){
    if (m.pr !== def) return "Cet article appartient à " + def + " : pour " + m.pr + ", créez un article séparé.";
    if (entreeDejaSaisie(m.ref, m.q, m.d, m.doc)) return "Cette réception est déjà enregistrée. S'il s'agit d'une autre livraison, indiquez son numéro de document.";
  }
  if (m.t === "S"){
    var L = lotsActifs().filter(lotStockOuvert).filter(function(lot){ var b = (besoinsMatieres(lot)[m.ref] || {}).tot || 0; return b && r4(b - Math.max(0, (sortiesLot(lot)[m.ref] || {}).tot || 0)) > 0.005; });
    if (L.length && m.pr === def) return "Cette matière est attendue par " + L.join(", ") + " : passez par « Sortie pour une commande », sinon elle serait comptée deux fois.";
  }
  if ((m.t === "S" || m.t === "P") && m.q > dsp + 1e-6) return "Stock disponible " + m.pr + " insuffisant : " + Q(dsp) + " (hors quarantaine et réservations).";
  if (m.t === "R"){ var lib = sortiesLibres(m.ref, m.pr); if (m.q > lib + 1e-6) return "Retour supérieur aux sorties hors commande pas encore retournées (" + Q(lib) + ", " + m.pr + "). Pour une commande : Sorties › Retour au magasin."; }
  if (m.t === "A" && m.q < 0 && -m.q > pp - iv + 1e-6) return "L'ajustement rendrait le stock " + m.pr + " négatif (" + Q(pp - iv) + " hors quarantaine).";
  if (m.t === "T" && m.q > pp + 1e-6) return "Quantité supérieure au stock " + m.pr + " (" + Q(pp) + ").";
  if (m.t === "Q" && m.q > 0 && m.q > dsp + 1e-6) return m.q > pp - iv + 1e-6 ? "Quantité supérieure au stock non encore en quarantaine (" + Q(pp - iv) + ")." : "Une partie de ce stock est réservée : libérez d'abord la réservation (disponible " + Q(dsp) + ").";
  if (m.t === "Q" && m.q < 0 && -m.q > iv + 1e-6) return "Quantité supérieure au stock en quarantaine (" + Q(iv) + ").";
  return "";
}
/* confirmation avant validation (récapitulatif) */
function s2Confirmer(rec, ok){
  var o = el("div", {class:"s2-modale", role:"dialog"}), b = el("div", {class:"s2-modale-b"});
  var lignes = [["Mouvement", nomType(rec)], ["Article", artNom(rec.ref) + " (" + rec.ref + ")"], ["Propriétaire", rec.pr], ["Quantité", qS2(rec.ref, rec.q)], ["Date", dmy(rec.d) + (rec.h ? " " + rec.h : "")],
    ["Emplacement", rec.t === "T" ? rec.emp + " → " + rec.emp2 : rec.emp], ["Commande", rec.lot], ["Machine", rec.mach], ["Motif", rec.motif], ["Document", rec.doc]].filter(function(x){ return x[1]; });
  b.appendChild(el("h3", {text:"Confirmer le mouvement"}));
  b.appendChild(el("dl", {class:"s2-dl"}, lignes.map(function(x){ return el("div", null, el("dt", {text:x[0]}), el("dd", {text:x[1]})); })));
  b.appendChild(el("p", {class:"mut", text:"Un mouvement validé ne peut plus être modifié : une erreur se corrige par une écriture inverse."}));
  var fermer = function(){ o.remove(); };
  b.appendChild(el("div", {class:"actions"}, el("button", {class:"btn sec", text:"Retour", onclick:fermer}), el("button", {class:"btn", text:"✔ Confirmer", onclick:function(e){ e.target.disabled = true; fermer(); ok(); }})));
  o.appendChild(b); o.addEventListener("click", function(e){ if (e.target === o) fermer(); }); document.body.appendChild(o);
}

/* ---------- 5. Réceptions · 6. Sorties ---------- */
function s2Receptions(v){
  if (ui.s2Form){ s2Saisie(v, ui.s2Form); return; }
  if (ui.s2Vue === "import"){ s2Import(v); return; }
  var c = carteS2("Réceptions", "doc", lectureSeule() ? null : el("span", {class:"s2-act"}, el("button", {class:"btn small sec", text:"Importer le stock initial (Excel)", onclick:function(){ ui.s2Vue = "import"; render(); }}), el("button", {class:"btn small", text:"+ Réception libre", onclick:function(){ ui.s2Form = "E"; render(); }})));
  var rec = mvListe().filter(function(m){ return m.t === "E"; }).sort(function(a, b){ return a.d < b.d ? 1 : a.d > b.d ? -1 : (b.ts || 0) - (a.ts || 0); }).slice(0, 12);
  c.appendChild(el("p", {class:"mut", text:"Une réception se fait au nom du propriétaire de l'article. Réception libre : matières fournies par PERCKO, achats sans commande, consommables. Réception d'une commande fournisseur (même partielle) : ci-dessous."}));
  c.appendChild(rec.length ? mvTable(rec) : videS2("Aucune réception."));
  v.appendChild(c);
  var E = etatStock(), z = el("div", {class:"s2-ancien"}); stkEntrees(z, E); stkAchats(z, E); v.appendChild(z);
}
function s2Sorties(v){
  if (ui.s2Form){ s2Saisie(v, ui.s2Form); return; }
  var E = etatStock(), z = el("div", {class:"s2-ancien"}); stkSorties(z, E); v.appendChild(z);
  var c = carteS2("Autres sorties et dernières sorties", "doc", lectureSeule() ? null : el("span", {class:"s2-act"}, el("button", {class:"btn small", text:"+ Sortie hors commande", onclick:function(){ ui.s2Form = "S"; render(); }}), el("button", {class:"btn small sec", text:"Mise au rebut", onclick:function(){ ui.s2Form = "P"; render(); }})));
  var rec = mvListe().filter(function(m){ return m.t === "S" || m.t === "P"; }).sort(function(a, b){ return a.d < b.d ? 1 : a.d > b.d ? -1 : (b.ts || 0) - (a.ts || 0); }).slice(0, 12);
  c.appendChild(el("p", {class:"mut", text:"Sorties hors commande : consommables, maintenance, rebut, autre motif (obligatoire). Les matières d'une commande sortent uniquement ci-dessus."}));
  c.appendChild(rec.length ? mvTable(rec) : videS2("Aucune sortie."));
  v.appendChild(c);
}

/* ---------- 8. Stock production : besoins par commande, réservations, clôture ---------- */
/* lignes du tableau des besoins d'une commande (spécification 29/11/2026) */
function besoinsCommande(lot){
  var b = besoinsMatieres(lot), d = besoinsDetail(lot), so = sortiesLot(lot), rl = reservesLot(lot), phys = physProprio(), rt = reservesTotales(), ind = quarProprio(), out = [];
  Object.keys(b).forEach(function(ref){
    var lg = [], pcs = {}; Object.keys(d[ref] || {}).forEach(function(et){ (d[ref][et] || []).forEach(function(x){ lg.push(x); pcs[x.lib + "|" + x.size] = x.cut; }); });
    var cus = lg.map(function(x){ return x.cu; }), npc = Object.keys(pcs).reduce(function(t, k){ return t + pcs[k]; }, 0);
    var th = b[ref].tot, sorti = r4(Math.max(0, (so[ref] || {}).tot || 0)), res = rl[ref] || 0, ph = phys[ref] || 0;
    var iv = ind[ref] || 0, dsp = r4(ph - (rt[ref] || 0) - iv);
    var reste = rU(ref, Math.max(0, th - sorti)), manque = rU(ref, Math.max(0, th - sorti - res - Math.max(0, dsp)));
    out.push({ref:ref, des:artNom(ref), pr:propDe(ref), u:artUnite(ref), cuMin:cus.length ? Math.min.apply(null, cus) : 0, cuMax:cus.length ? Math.max.apply(null, cus) : 0, pcs:npc,
      th:th, sorti:sorti, reste:reste, res:res, phys:ph, dispo:dsp, manque:manque});
  });
  return out.sort(function(a, c){ return stkCats().indexOf(art(a.ref).fam) - stkCats().indexOf(art(c.ref).fam) || (a.des < c.des ? -1 : 1); });
}
function cuTxt(l){ return l.cuMin === l.cuMax ? fmt(l.cuMin, 3) : fmt(l.cuMin, 3) + " – " + fmt(l.cuMax, 3); }
function s2Production(v){
  var tous = sortedUnique(S.lines.map(function(l){ return l.lot; })).filter(lotReady), actifs = lotsActifs();
  var c = carteS2("Besoins en matières par commande", "doc");
  if (!tous.length){ c.appendChild(videS2("Aucune commande validée.")); v.appendChild(c); return; }
  var lot = ui.s2Lot && tous.indexOf(ui.s2Lot) >= 0 ? ui.s2Lot : (actifs[0] || tous[tous.length - 1]), L = S.lots[lot] || {}, E = etatStock();
  var s = sel(tous.slice().reverse().map(function(x){ var k = (E.cmd.filter(function(y){ return y.lot === x; })[0]); return [x, x + ((S.lots[x] || {}).closed || (S.lots[x] || {}).stkClos ? " · clôturée" : k ? (k.ok ? " · matières disponibles" : " · " + k.manque.length + " manquante(s)") : "")]; }), lot);
  s.addEventListener("change", function(){ ui.s2Lot = s.value; render(true); });
  c.appendChild(el("div", {class:"s2-filtres"}, s));
  c.appendChild(el("div", {class:"s2-cmd-etat"}, E.cmd.map(function(x){ return el("button", {class:"s2-pill " + (x.ok ? "ok" : "bad") + (x.lot === lot ? " on" : ""), text:x.lot + (x.ok ? " ✓" : " · " + x.manque.length + " manque"), onclick:function(){ ui.s2Lot = x.lot; render(true); }}); })));
  /* état de la commande : coefficients, quantités, clôture */
  var cf = coefFige(lot), npc = S.lines.filter(function(l){ return l.lot === lot; }).reduce(function(t, l){ return t + (+l.qty || 0); }, 0);
  var ncut = S.lines.filter(function(l){ return l.lot === lot; }).reduce(function(t, l){ return t + cutQty(l.qty, l.model, l.lot); }, 0);
  c.appendChild(el("div", {class:"s2-info"}, el("b", {text:lot}), " · " + fmt(npc, 0) + " pièces commandées · " + fmt(ncut, 0) + " à couper (marge comprise) · validée le " + dmy(L.ready || "") +
    (cf ? " · coefficients figés le " + dmy(cf.d) : " · coefficients : nomenclature actuelle") + (L.stkClos ? " · consommation clôturée le " + dmy(L.stkClos.d) : L.closed ? " · commande clôturée" : "")));
  var inc = taillesInconnues(lot), sx = surplusReserve(lot);
  if (inc.length) c.appendChild(el("div", {class:"msg err", text:"Taille(s) absente(s) de la nomenclature : " + inc.join(", ") + ". Leurs tissus ne sont PAS comptés dans les besoins : complétez la nomenclature, puis mettez à jour les coefficients de la commande."}));
  if (Object.keys(sx).length && !lectureSeule()) c.appendChild(el("div", {class:"msg"}, "La commande a été réduite : " + Object.keys(sx).length + " réservation(s) dépassent le besoin (" + Object.keys(sx).slice(0, 4).map(function(r){ return artNom(r) + " " + qS2(r, sx[r]); }).join(", ") + "). Ce surplus n'est déjà plus compté comme réservé. ", el("button", {class:"btn small sec", text:"Libérer le surplus dans l'historique", onclick:function(){ var jx = nid("J"); commit(function(){ ajusterReservations(lot, jx); }, "Réservations ajustées au besoin"); }})));
  var B = besoinsCommande(lot);
  c.appendChild(B.length ? tableS2([["Matière"], ["Propriétaire"], ["Unité"], ["Conso unitaire", "n"], ["Pièces à couper", "n"], ["Besoin théorique", "n"], ["Déjà sorti", "n"], ["Réservé", "n"], ["Stock physique", "n"], ["Disponible", "n"], ["Manquant", "n"]], B.map(function(l){
    return el("tr", {class:l.manque ? "s2-alerte" : ""}, tdS2(el("span", null, el("b", {text:l.des}), el("small", {text:l.ref}))), tdS2(propBadge(l.pr)), tdS2(l.u), tdS2(cuTxt(l), "n"), tdS2(fmt(l.pcs, 0), "n"),
      tdS2(qS2(l.ref, l.th), "n b"), tdS2(qS2(l.ref, l.sorti), "n"), tdS2(l.res ? qS2(l.ref, l.res) : "—", "n info"), tdS2(qS2(l.ref, l.phys), "n"), tdS2(qS2(l.ref, l.dispo), "n" + (l.dispo < 0 ? " neg" : "")), tdS2(l.manque ? qS2(l.ref, l.manque) : "—", "n" + (l.manque ? " neg b" : "")));
  }), "s2-prod") : videS2("Pas de nomenclature de matières pour cette commande."));
  c.appendChild(el("p", {class:"mut s2-note", text:"Besoin théorique = pièces à couper × consommation unitaire (coefficients figés à la validation de la commande). La validation de la commande ne touche pas au stock : la réservation est une action séparée, la sortie physique aussi (Sorties)."}));
  if (!lectureSeule() && lotStockOuvert(lot)){
    var jt = ui.s2JetonR || (ui.s2JetonR = nid("K")), act = el("div", {class:"actions s2-pied-f"});
    act.appendChild(el("button", {class:"btn sec", text:"Saisir une sortie", onclick:function(){ ui.stLot = lot; ui.stT = "S"; ui.stQ = {}; stockAller2("sor"); }}));
    act.appendChild(el("button", {class:"btn sec", text:"État PERCKO", onclick:function(){ ui.s2Rap = "percko"; ui.s2Lot = lot; ui.stk = "rap"; render(); }}));
    if (Object.keys(reservesLot(lot)).length) act.appendChild(confirmBtn("Libérer les réservations", "sec", function(){ commit(function(){ reserverLot(lot, jt, true); ui.s2JetonR = null; }, "Réservations libérées"); }));
    act.appendChild(confirmBtn("Réserver les matières disponibles", "", function(){ commit(function(){ var n = reserverLot(lot, jt, false); ui.s2JetonR = null; return n; }, "Matières réservées"); }));
    act.appendChild(el("button", {class:"btn sec", text:"Clôturer la consommation…", onclick:function(){ s2Cloture(lot); }}));
    if (cf) act.appendChild(el("button", {class:"btn sec", text:"Mettre à jour les coefficients…", onclick:function(){ demanderMotif("Mettre à jour les coefficients de " + lot, "Les consommations et les marges figées sont remplacées par celles de la nomenclature actuelle. Les anciennes valeurs restent dans l'historique ; les fiches douane déjà figées ne changent pas.", function(x){ commit(function(){ coefFiger(lot, x); }, "Coefficients mis à jour (nomenclature actuelle)"); }); }}));
    c.appendChild(act);
  }
  if (!lectureSeule() && L.stkClos) c.appendChild(el("div", {class:"actions s2-pied-f"}, el("button", {class:"btn sec", text:"Rouvrir la consommation…", onclick:function(){ demanderMotif("Rouvrir la consommation de " + lot, "La clôture du " + dmy(L.stkClos.d) + " et ses valeurs restent dans l'historique.", function(x){ commit(function(){ rouvrirStockLot(lot, x); }, "Consommation rouverte"); }); }})));
  if ((L.stkClosHist || []).length) c.appendChild(el("p", {class:"mut s2-note", text:"Clôtures annulées : " + L.stkClosHist.map(function(x){ return "clôture du " + dmy(x.d) + (x.u ? " (" + x.u + ")" : "") + " rouverte le " + dmy(x.rouvert.d) + " par " + (x.rouvert.u || "?") + " : " + x.rouvert.motif; }).join(" · ")}));
  if (cf && (cf.hist || []).length) c.appendChild(el("p", {class:"mut s2-note", text:"Coefficients remplacés : " + cf.hist.map(function(x){ return "version du " + dmy(x.d) + (x.motif ? " (" + x.motif + ")" : ""); }).join(" · ")}));
  v.appendChild(c);
  /* distinction des quantités (théorique, sorti, retourné, consommé, exporté, consommation douane) */
  if (typeof ficheDouaneDonnees === "function"){
    var cr = consoReelleLot(lot), dou = {}, pexp = 0;
    (S.exports || []).forEach(function(e){ var D = ficheDouaneDonnees(e); D.produits.forEach(function(p){ if (p.lot === lot) pexp += p.q; }); D.lignes.forEach(function(x){ if (x.lot === lot) dou[x.ref] = r4((dou[x.ref] || 0) + x.q); }); });
    var qc = carteS2("Quantités de la commande · " + fmt(pexp, 0) + " pièce(s) exportée(s)", "camembert");
    qc.appendChild(tableS2([["Matière"], ["Théorique", "n"], ["Sorti", "n"], ["Retourné", "n"], ["Consommé (sorti − retourné)", "n"], ["Conso douane (exporté × coef.)", "n"]], Object.keys(cr).filter(function(r){ return cr[r].th || cr[r].sorti || dou[r]; }).sort(ordreMat).map(function(ref){ var x = cr[ref];
      return el("tr", null, tdS2(artNom(ref)), tdS2(qS2(ref, x.th), "n"), tdS2(qS2(ref, x.sorti), "n"), tdS2(qS2(ref, x.ret), "n"), tdS2(qS2(ref, x.conso), "n b"), tdS2(dou[ref] ? qS2(ref, dou[ref]) : "—", "n info")); })));
    v.appendChild(qc);
  }
  if (L.stkClos && L.stkClos.lignes){
    var cl = carteS2("Consommation réelle à la clôture (" + dmy(L.stkClos.d) + ")", "ok"), lg = L.stkClos.lignes;
    cl.appendChild(tableS2([["Matière"], ["Théorique", "n"], ["Sorti", "n"], ["Retourné", "n"], ["Consommé", "n"], ["Écart", "n"]], Object.keys(lg).map(function(ref){ var x = lg[ref];
      return el("tr", null, tdS2(artNom(ref)), tdS2(qS2(ref, x.th), "n"), tdS2(qS2(ref, x.sorti), "n"), tdS2(qS2(ref, x.ret), "n"), tdS2(qS2(ref, x.conso), "n b"), tdS2((x.ecart > 0 ? "+" : "") + qS2(ref, x.ecart), "n" + (x.ecart > 0 ? " neg" : x.ecart < 0 ? " info" : ""))); })));
    v.appendChild(cl);
  }
  var h = carteS2("Mouvements de la commande · " + lot, "horloge"), ms = mvListe().filter(function(m){ return m.lot === lot; }).sort(function(x, y){ return x.d < y.d ? 1 : -1; });
  h.appendChild(ms.length ? mvTable(ms) : videS2("Aucune réservation, sortie ni retour pour cette commande."));
  v.appendChild(h);
}
/* clôture de la consommation : « Ajuster ? Oui / Non » (règle A : le stock physique ne bouge pas) */
function s2Cloture(lot){
  var o = el("div", {class:"s2-modale", role:"dialog"}), b = el("div", {class:"s2-modale-b"}), lg = consoReelleLot(lot), refs = Object.keys(lg).filter(function(r){ return lg[r].th || lg[r].conso; });
  b.appendChild(el("h3", {text:"Clôturer la consommation · " + lot}));
  b.appendChild(el("p", {class:"mut", text:"Les réservations restantes sont libérées. Ajuster : enregistre la consommation réelle (sorti − retourné) et l'écart avec le théorique, matière par matière. Le stock physique ne change pas."}));
  b.appendChild(tableS2([["Matière"], ["Théorique", "n"], ["Consommé", "n"], ["Écart", "n"]], refs.map(function(r){ var x = lg[r]; return el("tr", null, tdS2(artNom(r)), tdS2(qS2(r, x.th), "n"), tdS2(qS2(r, x.conso), "n"), tdS2((x.ecart > 0 ? "+" : "") + qS2(r, x.ecart), "n")); })));
  var fermer = function(){ o.remove(); }, jt = nid("K");
  function go(aj){ return function(e){ e.target.disabled = true; fermer(); commit(function(){ cloturerStockLot(lot, aj, jt); }, aj ? "Consommation clôturée et ajustée" : "Consommation clôturée (sans ajustement)"); }; }
  b.appendChild(el("p", {class:"s2-question", text:"Ajuster la consommation de la commande ?"}));
  b.appendChild(el("div", {class:"actions"}, el("button", {class:"btn sec", text:"Annuler", onclick:fermer}), el("button", {class:"btn sec", text:"Non", onclick:go(false)}), el("button", {class:"btn", text:"Oui, ajuster", onclick:go(true)})));
  o.appendChild(b); o.addEventListener("click", function(e){ if (e.target === o) fermer(); }); document.body.appendChild(o);
}

/* ---------- 9. Machines · 7. Inventaires · 10. Maintenance : voir stock-inventaire.js (23/12/2026) ---------- */
function etapeSuivante(t, l){ return el("div", {class:"s2-suite"}, el("b", {text:t + " · prévu"}), el("ul", null, l.map(function(x){ return el("li", {text:x}); }))); }

/* ---------- 11. Rapports et exports (Excel, PDF : bibliothèques déjà présentes) ---------- */
function grilleS2(titre, heads, rows, larg){
  var g = {cols:larg || heads.map(function(){ return 16; }), rows:[], merges:[]}, H = {b:1, bg:"1F3864", fg:"FFFFFF", al:"c", bd:"t", wrap:1};
  gset(g, 0, 0, "TEK-TREND · " + titre, {b:1, sz:13}); gset(g, 1, 0, "Édité le " + dmyL(today()), {sz:9});
  heads.forEach(function(h, i){ gset(g, 3, i, h, H); });
  rows.forEach(function(r, j){ r.forEach(function(x, i){ gset(g, 4 + j, i, x, {bd:"t", al:typeof x === "number" ? "r" : "l"}); }); });
  return g;
}
function rapportsS2(){
  var L = stockLignes().filter(function(l){ return l.actif; }), ms = mvListe().slice().sort(function(a, b){ return a.d < b.d ? -1 : 1; });
  var ligne = function(l){ return [l.ref, l.des, l.cat, l.pr, l.u, l.phys, l.res, l.ind, l.dispo, l.seuil || "", l.empl, stkStatut(l)[0]]; };
  var hE = ["Code", "Désignation", "Catégorie", "Propriétaire", "Unité", "Physique", "Réservé", "Indisponible", "Disponible", "Minimum", "Emplacement", "État"], lE = [14, 34, 14, 13, 8, 11, 11, 11, 11, 10, 14, 16];
  return [
    ["etat", "État actuel du stock", function(){ return grilleS2("État actuel du stock", hE, L.map(ligne), lE); }],
    ["percko", "Matières appartenant à PERCKO", function(){ return grilleS2("Matières PERCKO", hE, L.filter(function(l){ return l.pr === "PERCKO"; }).map(ligne), lE); }],
    ["min", "Articles sous le stock minimum", function(){ return grilleS2("Articles sous le minimum ou en rupture", hE, L.filter(stkAlerte).map(ligne), lE); }],
    ["valo", "Valorisation indicative du stock TEK-TREND", function(){ var t = 0, R = L.filter(function(l){ return l.pr === "TEK-TREND"; }).map(function(l){ var v2 = r2(Math.max(0, l.phys) * l.prix); t += v2; return [l.ref, l.des, l.cat, l.u, l.phys, l.prix || "", v2]; }); R.push(["", "TOTAL", "", "", "", "", r2(t)]); return grilleS2("Valorisation du stock TEK-TREND", ["Code", "Désignation", "Catégorie", "Unité", "Quantité", "Prix d'achat", "Valeur"], R, [14, 34, 14, 8, 12, 12, 14]); }],
    ["mv", "Historique des mouvements", function(){ return grilleS2("Historique des mouvements", ["Date", "Heure", "Type", "Code", "Article", "Propriétaire", "Quantité", "Unité", "Emplacement", "Commande", "Motif", "Document", "Par"], ms.map(function(m){ var e = mvEffet(m); return [dmyL(m.d), heureDe(m), nomType(m), m.ref, m.des || artNom(m.ref), mvProp(m), (m.t === "T" || m.t === "Q" || m.t === "V") ? m.q : e, m.un || artUnite(m.ref), m.t === "T" ? (m.emp || "") + " → " + (m.emp2 || "") : m.emp || "", m.lot || "", m.motif || "", m.doc || "", m.u || ""]; }), [11, 7, 22, 14, 30, 12, 10, 8, 16, 12, 22, 14, 14]); }],
    ["es", "Entrées et sorties par propriétaire", function(){
      var o = {}; ms.forEach(function(m){ var k = mvProp(m) + "|" + m.ref, x = o[k] || (o[k] = {E:0, S:0, R:0, P:0, A:0, f:0}), e = mvEffet(m); if (!e) return; x[m.t] = r4(x[m.t] + m.q); x.f = r4(x.f + e); });
      var R = Object.keys(o).sort(function(a, b){ return a < b ? -1 : 1; }).map(function(k){ var p = k.split("|"), x = o[k], q = function(v){ return rU(p[1], v); }; return [p[0], p[1], artNom(p[1]), artUnite(p[1]), q(x.E), q(x.S), q(x.R), q(x.P), q(x.A), q(x.S - x.R), q(x.f)]; });
      return grilleS2("Entrées et sorties par propriétaire", ["Propriétaire", "Code", "Article", "Unité", "Entrées", "Sorties", "Retours", "Rebuts", "Ajustements", "Consommé (sorti − retourné)", "Stock final"], R, [13, 16, 34, 8, 12, 12, 12, 10, 12, 16, 12]); }],
    ["achat", "Besoins d'achat par propriétaire", function(){ var P = propositionsAchat(etatStock()), R = []; Object.keys(P).sort().forEach(function(k){ P[k].forEach(function(p){ R.push([p.pr, p.fourn, p.ref, artNom(p.ref), artUnite(p.ref), rU(p.ref, p.besoin), p.seuil, rU(p.ref, p.util), rU(p.ref, p.att), p.net, p.q]); }); });
      return grilleS2("Besoins d'achat (production + minimum − stock utilisable − déjà commandé)", ["Propriétaire", "Fournisseur", "Code", "Article", "Unité", "Besoins de production", "Stock minimum", "Stock utilisable", "Déjà commandé", "À acheter", "Arrondi conditionnement"], R, [13, 18, 16, 34, 8, 13, 11, 12, 12, 12, 14]); }],
    ["of", "Consommation par commande (OF)", function(){ var R = []; lotsActifs().forEach(function(lot){ var b = besoinsMatieres(lot), so = consoReelleLot(lot), rl = reservesLot(lot); Object.keys(b).forEach(function(r){ var x = so[r] || {sorti:0, ret:0, conso:0}; R.push([lot, r, artNom(r), propDe(r), artUnite(r), rU(r, b[r].tot), rU(r, rl[r] || 0), rU(r, x.sorti), rU(r, x.ret), rU(r, x.conso), rU(r, Math.max(0, b[r].tot - x.conso))]); }); }); return grilleS2("Consommation par commande", ["Commande", "Code", "Matière", "Propriétaire", "Unité", "Besoin théorique", "Réservé", "Sorti", "Retourné", "Consommé", "Reste"], R, [14, 14, 32, 13, 8, 14, 11, 12, 12, 12, 12]); }]
  ];
}
function s2Rapports(v){
  var seg = el("div", {class:"s2-seg"}); [["stock", "Rapports de stock"], ["percko", "État de consommation PERCKO"], ["douane", "Fiches douane (exports)"]].forEach(function(x){ seg.appendChild(el("button", {class:(ui.s2Rap || "stock") === x[0] ? "on" : "", text:x[1], onclick:function(){ ui.s2Rap = x[0]; render(); }})); });
  v.appendChild(seg);
  if (ui.s2Rap === "percko"){ s2EtatPercko(v); return; }
  if (ui.s2Rap === "douane"){ s2FicheDouane(v); return; }
  var c = carteS2("Rapports et exports", "doc");
  c.appendChild(el("div", {class:"s2-rapports"}, rapportsS2().map(function(r){
    return el("div", {class:"s2-rap"}, el("b", {text:r[1]}), el("span", {class:"s2-act"},
      el("button", {class:"btn small", text:"Excel", onclick:function(){ try { saveFile("Stock_" + r[0] + "_" + today() + ".xlsx", xlsxBuild([{name:r[1].slice(0, 30), grid:r[2](), first:4}])); } catch (e) { toast(e.message); } }}),
      el("button", {class:"btn small sec", text:"PDF", onclick:function(){ try { saveFile("Stock_" + r[0] + "_" + today() + ".pdf", pdfBuild([r[2]()])); } catch (e) { toast(e.message); } }})));
  })));
  v.appendChild(c);
}

/* ---------- 12. Paramètres ---------- */
function s2Parametres(v){
  var c = carteS2("Paramètres du stock", "cle"), cfg = JSON.parse(JSON.stringify(scfg()));
  function bloc(titre, cle, def, aide){
    var vals = (cfg[cle] && cfg[cle].length ? cfg[cle] : def).slice(), ta = el("textarea", {rows:"5"}); ta.value = vals.join("\n");
    return el("label", {class:"s2-ch"}, el("span", {text:titre}), ta, el("small", {text:aide}));
  }
  var et0 = (cfg.etapes || []).map(function(e){ return e[1]; }), taE = el("textarea", {rows:"4"}); taE.value = et0.join("\n");
  var bEt = el("label", {class:"s2-ch"}, el("span", {text:"Étapes de sortie ajoutées"}), taE, el("small", {text:"une par ligne, en plus de : " + ETAPES_MAT.map(function(e){ return e[1]; }).join(", ")}));
  var bC = bloc("Catégories ajoutées", "cats", STK_CATS_DEF, "une par ligne ; Tissu, Colle, Accessoire et Packaging existent toujours"), bU = bloc("Unités ajoutées", "unites", [], "une par ligne, en plus de : " + STK_UNITES.join(", ")), bE = bloc("Emplacements", "emps", [], "une par ligne (ex. Magasin A, Rayon 2, Atelier coupe)");
  c.appendChild(el("div", {class:"s2-champs"}, bC, bU, bE, bEt));
  if (!lectureSeule()) c.appendChild(el("div", {class:"actions s2-pied-f"}, el("button", {class:"btn", text:"✔ Enregistrer les paramètres", onclick:function(){
    var lire = function(b){ return sortedUniqueKeep(b.querySelector("textarea").value.split(/\n/).map(cleanTxt).filter(Boolean)); };
    var anc = {}; (cfg.etapes || []).forEach(function(e){ anc[e[1]] = e[0]; });
    var etapes = lire(bEt).map(function(n){ return [anc[n] || "X-" + slugRef(n).slice(0, 20), n]; });
    commit(function(){ stkEcrireCfg({cats:lire(bC), unites:lire(bU), emps:lire(bE), etapes:etapes, maj:today(), u:utilisateur()}); }, "Paramètres enregistrés");
  }})));
  v.appendChild(c);
}
