/* =====================================================================
   GESTION DE STOCK TEK-TREND — ARTICLES ET ÉTAT DU STOCK EN TABLEAU (23/12/2026)
   Même rangement que les classeurs d'inventaire du magasin :
   - PERCKO : matières sous-vêtements (tissus, attaches, velcro, accessoires gilet…), exosquelette, brassières ;
   - TEK-TREND : fil à coudre, accessoires gilet, colle, packaging, étiquettes et cartons, finition, matériels.
   Le rangement est déduit de l'article ; un autre choix fait à l'écran est gardé dans la fiche (sp.fi).
   Articles : tableau modifiable (rien n'est écrit avant « Enregistrer »), ajout dans une famille, suppression.
   Un article qui a déjà servi n'est jamais effacé : il est masqué, son historique reste. Aucune donnée réelle ici.
   ===================================================================== */
var TB_FAM = {
  "PERCKO":[["sv-tissu", "Matières sous-vêtements", "Tissu"], ["sv-attache", "Matières sous-vêtements", "Attaches et agrafes"], ["sv-velcro", "Matières sous-vêtements", "Velcro"], ["sv-gilet", "Matières sous-vêtements", "Accessoires gilet"],
    ["sv-pack", "Matières sous-vêtements", "Packaging"], ["sv-autre", "Matières sous-vêtements", "Autres"], ["exo", "Matières exosquelette", ""], ["bra", "Matières brassières", ""]],
  "TEK-TREND":[["t-fil", "Fil à coudre", ""], ["t-gilet", "Accessoires gilet", ""], ["t-colle", "Colle", ""], ["t-pack", "Packaging", ""], ["t-etiq", "Étiquettes et cartons", ""], ["t-fin", "Accessoires de finition", ""], ["t-mat", "Matériels", ""], ["t-tissu", "Tissu", ""], ["t-autre", "Autres", ""]]
};
/* catégorie de fiche donnée à un nouvel article ajouté dans une famille */
var TB_CAT = {"sv-tissu":["Tissu", "m"], "sv-pack":["Packaging", "pièce"], "sv-velcro":["Accessoire", "m"], "t-fil":["Fil", "m"], "t-colle":["Colle", "m"], "t-pack":["Packaging", "pièce"], "t-etiq":["Étiquettes et cartons", "pièce"], "t-fin":["Produits de finition", "litre"], "t-mat":["Matériel", "pièce"], "t-tissu":["Tissu", "m"]};
function tbLib(k){ var o = ""; PROPRIETAIRES.forEach(function(p){ TB_FAM[p].forEach(function(f){ if (f[0] === k) o = f[1] + (f[2] ? " · " + f[2] : ""); }); }); return o; }
function tbFamille(ref, pr, choix){
  var sp = S.sp[ref] || {}, m = S.mat[ref] || ["", "", ""], ok = function(k){ return TB_FAM[pr].some(function(f){ return f[0] === k; }); }, fi = choix || sp.fi;
  if (!TB_FAM[pr]) return ""; if (fi && ok(fi)) return fi;
  var x = invNorm(ref + " " + m[0]), cat = m[1];
  if (pr === "PERCKO"){
    var pf = pfamArr(ref);
    if (/BAUDRIER|TENSEUR|SAC A DOS|4813|W670|7169|W55[02]|5825|5572|6944|6478|FRECCIATINO|CAREFOAM|MOUSSE|SPIDER|RED VISEU|RE[GJ]ILLA|MAILLE PVC|EXOSQ/.test(x)) return "exo";
    if (/RENEW CULT|LAMINETTE|REGLEUR|BRETELLE|COQUE|BRASSI|AGRAFE/.test(x)) return "bra";
    if (pf.length === 1 && pf[0] === "Exosquelette") return "exo"; if (pf.length === 1 && pf[0] === "Brassière") return "bra";
    return cat === "Tissu" || /^TIS /.test(x) ? "sv-tissu" : /ATTACHE/.test(x) ? "sv-attache" : /VELCRO/.test(x) ? "sv-velcro" : /BOUCLE|SANGLE|GILET/.test(x) && cat !== "Packaging" ? "sv-gilet" : cat === "Packaging" ? "sv-pack" : "sv-autre";
  }
  return cat === "Fil" || /^(FIL|FC|FP) /.test(x) ? "t-fil" : cat === "Colle" || /^ADH |COLLE/.test(x) ? "t-colle" : cat === "Packaging" ? "t-pack" : cat === "Étiquettes et cartons" ? "t-etiq" : cat === "Produits de finition" ? "t-fin" : cat === "Matériel" ? "t-mat" :
    cat === "Tissu" ? "t-tissu" : /BOUTON|PRESSION|ELASTIQUE|SANGLE|BOUCLE|GILET/.test(x) ? "t-gilet" : "t-autre";
}
/* range des lignes {ref, pr, des} : [{pr, sec, sub, k, items}] dans l'ordre des classeurs */
function tbRanger(lignes, fam, tout){
  var out = [];
  PROPRIETAIRES.concat("").forEach(function(pr){
    var L = lignes.filter(function(l){ return l.pr === pr; });
    if (!pr){ if (L.length) out.unshift({pr:"", sec:"À classer : propriétaire à choisir", sub:"", k:"", items:L}); return; }
    TB_FAM[pr].forEach(function(f){ var it = L.filter(function(l){ return (fam ? fam(l) : tbFamille(l.ref, pr)) === f[0]; }).sort(function(a, b){ return a.des < b.des ? -1 : a.des > b.des ? 1 : 0; }); if (it.length || (tout && !/autre|t-tissu/.test(f[0]))) out.push({pr:pr, sec:f[1], sub:f[2], k:f[0], items:it}); });
  });
  return out;
}
/* tableau type Excel : titres de propriétaire, de famille et de classe, puis les lignes */
function tbTable(heads, groupes, ligne, plus, cls0){
  var t = el("table", {class:"tbx " + (cls0 || ""), "data-fus":"1"}), h = el("tr"), b = el("tbody"), n = heads.length, prA = null, secA = null, deux = groupes.some(function(g){ return g.pr === "PERCKO"; }) && groupes.some(function(g){ return g.pr === "TEK-TREND"; });
  heads.forEach(function(x){ h.appendChild(el("th", {class:x[1] || "", text:x[0]})); }); t.appendChild(el("thead", null, h));
  var titre = function(cls, txt, k){ var td = el("td", {colspan:String(n)}, el("div", null, el("span", {text:txt}), k && plus ? plus(k) : null)); b.appendChild(el("tr", {class:cls}, td)); };
  groupes.forEach(function(g){
    if (deux && g.pr && g.pr !== prA){ titre("tbx-pr " + (g.pr === "PERCKO" ? "percko" : "tek"), "STOCK " + g.pr); secA = null; } prA = g.pr;
    if (g.sec !== secA) titre("tbx-sec", g.sec.toLocaleUpperCase("fr-FR"), g.sub ? null : g.k); secA = g.sec;
    if (g.sub) titre("tbx-sub", g.sub, g.k);
    g.items.forEach(function(l){ b.appendChild(ligne(l)); });
  });
  t.appendChild(b); return el("div", {class:"tw tbx-w"}, t);
}
function tbOnglets(cle, avecDeux, apres){
  var s = el("div", {class:"s2-seg"}); (avecDeux ? [["", "Les deux"]] : []).concat([["PERCKO", "PERCKO"], ["TEK-TREND", "TEK-TREND"]]).forEach(function(x){ s.appendChild(el("button", {class:(ui[cle] || "") === x[0] ? "on" : "", text:x[1], onclick:function(){ ui[cle] = x[0]; apres ? apres() : render(true); }})); }); return s;
}
function tbRecherche(cle, filtrer){ var i = el("input", {type:"search", placeholder:"Rechercher un article", value:ui[cle] || ""}); i.addEventListener("input", function(){ ui[cle] = i.value; filtrer(); }); return el("label", {class:"s2-rech"}, i); }
/* cache les lignes qui ne correspondent pas, et les titres sans ligne */
function tbFiltrer(w, q){
  q = slugRef(q || ""); var rs = Array.prototype.slice.call(w.querySelectorAll("tbody tr")), niv = {"tbx-pr":0, "tbx-sec":1, "tbx-sub":2}, vus = [false, false, false];
  rs.reverse().forEach(function(r){ var k = Object.keys(niv).filter(function(c){ return r.classList.contains(c); })[0];
    if (k === undefined){ var ok = !q || slugRef(r.getAttribute("data-q") || "").indexOf(q) >= 0; r.hidden = !ok; if (ok) vus = [true, true, true]; }
    else { r.hidden = !!q && !vus[niv[k]]; for (var i = niv[k]; i < 3; i++) vus[i] = false; } });
}

/* ---------- état du stock ---------- */
function tbLignesEtat(pr){ return stockLignes().filter(function(l){ return l.actif && (!pr || l.pr === pr); }); }
var TB_ETAT = [["Réf. article", ""], ["Désignation", ""], ["Unité", ""], ["Fournisseur", ""], ["Stock physique", "n"], ["Réservé", "n"], ["Disponible", "n"], ["Minimum", "n"], ["État", ""]];
function s2Etat(v){
  var c = carteS2("État du stock", "boite", el("span", {class:"s2-act"}, el("button", {class:"btn small", text:"Excel", onclick:function(){ tbExport("xlsx"); }}), el("button", {class:"btn small sec", text:"PDF", onclick:function(){ tbExport("pdf"); }})));
  c.appendChild(tbOnglets("tbPr", true));
  var L = tbLignesEtat(ui.tbPr), nc = L.filter(function(l){ return l.jamais; }).length, f = ui.tbSt || "";
  var sv = sel([["", "Tous les articles"], ["alerte", "Alertes seulement"], ["dispo", "En stock"], ["zero", "Sans stock"]], f); sv.addEventListener("change", function(){ ui.tbSt = sv.value; render(true); });
  var w, br = tbRecherche("tbQ", function(){ tbFiltrer(w, ui.tbQ); }); c.appendChild(el("div", {class:"s2-filtres"}, br, sv));
  if (nc) c.appendChild(el("p", {class:"s2-info"}, nc + " article(s) jamais comptés : leur stock réel n'est pas encore connu. ", lectureSeule() ? null : el("button", {class:"btn small sec", text:"Compter maintenant", onclick:function(){ ui.invVue = "compter"; stockAller("inv"); }})));
  L = L.filter(function(l){ return !f || (f === "alerte" ? stkAlerte(l) : f === "dispo" ? l.dispo > 0 : l.phys <= 0); });
  if (!L.length){ c.appendChild(videS2("Aucun article ne correspond.")); v.appendChild(c); return; }
  w = tbTable(TB_ETAT, tbRanger(L), function(l){
    var s = stkStatut(l), Q = function(q){ return q ? qS2(l.ref, q) : "0"; };
    return el("tr", {"data-q":l.ref + " " + l.des, class:s[1] === "bad" ? "s2-alerte" : ""}, tdS2(l.ref, "code"), tdS2(el("button", {class:"s2-nom", title:"Ouvrir la fiche", onclick:function(){ ui.s2Voir = l.ref; stockAller2("art"); }}, el("b", {text:l.des}))), tdS2(l.u), tdS2((S.sp[l.ref] || {}).fourn || ""),
      tdS2(l.jamais && !l.phys ? "—" : el("span", null, Q(l.phys), tbCones(l.ref, l.phys)), "n b" + (l.phys < 0 ? " neg" : "")), tdS2(l.res ? Q(l.res) : "", "n"), tdS2(l.jamais && !l.phys ? "—" : Q(l.dispo), "n" + (l.dispo < 0 ? " neg" : "")), tdS2(l.seuil ? Q(l.seuil) : "", "n"), tdS2(badgeS2(s[0], s[1])));
  });
  w.firstChild.classList.add("tbx-etat"); c.appendChild(w); if (ui.tbQ) tbFiltrer(w, ui.tbQ);
  c.appendChild(el("p", {class:"mut s2-note", text:"Disponible = stock physique − réservé − quarantaine. Touchez un article pour voir sa fiche et ses mouvements."}));
  v.appendChild(c);
}
/* même présentation que les classeurs d'inventaire : une feuille par propriétaire, une bande par famille */
function tbGrille(pr){
  var g = {cols:[24, 46, 9, 16, 14, 12, 14, 12, 24], rows:[], merges:[], landscape:true, pied:"TEK-TREND · État du stock " + pr}, H = {b:1, bg:"0B2C4D", fg:"FFFFFF", al:"c", bd:"t", wrap:1}, r = 3, secA = null;
  gset(g, 0, 0, "État du stock " + pr, {b:1, sz:14, fg:"0B2C4D"}); gmerge(g, 0, 0, 0, 8); gset(g, 1, 0, "TEK-TREND · édité le " + dmyL(today()), {sz:9, fg:"666666"}); gmerge(g, 1, 0, 1, 8);
  TB_ETAT.forEach(function(h, i){ gset(g, 2, i, h[0], H); }); g.printTitles = [2, 2];
  tbRanger(tbLignesEtat(pr)).forEach(function(x){
    if (x.sec !== secA){ gset(g, r, 0, x.sec.toLocaleUpperCase("fr-FR"), {b:1, bg:"BDD7EE", bd:"t"}); gmerge(g, r, 0, r, 8); r++; } secA = x.sec;
    if (x.sub){ gset(g, r, 0, x.sub, {b:1, bg:"DDEBF7", bd:"t"}); gmerge(g, r, 0, r, 8); r++; }
    x.items.forEach(function(l){ [l.ref, l.des, l.u, (S.sp[l.ref] || {}).fourn || "", rU(l.ref, l.phys), l.res ? rU(l.ref, l.res) : "", rU(l.ref, l.dispo), l.seuil || "", stkStatut(l)[0]].forEach(function(z, i){ gset(g, r, i, z, {bd:"t", al:i > 3 && i < 8 ? "r" : "l", fg:i === 4 && l.phys < 0 ? "C00000" : "000000"}); }); r++; });
  });
  return g;
}
function tbExport(k){
  try { var prs = ui.tbPr ? [ui.tbPr] : ["PERCKO", "TEK-TREND"], G = prs.map(tbGrille), nom = "Etat_stock_" + prs.join("_") + "_" + today();
    if (k === "pdf") saveFile(nom + ".pdf", pdfBuild(G)); else saveFile(nom + ".xlsx", xlsxBuild(G.map(function(g, i){ return {name:prs[i], grid:g, first:3}; })));
  } catch (e) { toast(e.message); }
}

/* ---------- unités ---------- */
/* unité dans laquelle les consommations par pièce sont écrites (nomenclature) ; vide si l'article n'y est pas */
function uniteNomen(ref){
  var m = S.mat[ref] || [], nom = [m[0], m[3]].filter(Boolean), dans = Object.keys(S.bom || {}).some(function(l){ return (S.bom[l] || []).some(function(b){ return b[0] === ref; }); }) || (m[1] === "Tissu" && (S.nomen || []).some(function(n){ return nom.indexOf(n.t1) >= 0 || nom.indexOf(n.t2) >= 0; }));
  return dans ? (((NOMEN_MAJ || {}).mat || {})[ref] || [])[2] || m[2] : "";
}
/* changer l'unité d'un article de la nomenclature fausserait les besoins (50 m de fil deviendraient 50 cônes) */
function refusUnite(ref, u){
  if (!S.mat[ref] || u === S.mat[ref][2]) return ""; var un = uniteNomen(ref);
  if (un && u === un) return "";
  if (un) return "Unité bloquée : les consommations par pièce de « " + artNom(ref) + " » sont écrites en « " + un + " ». Pour un cône ou un rouleau, indiquez son contenu dans « Contenu ».";
  var rz = razDerniere();   /* depuis la remise à zéro et avant tout nouveau mouvement, l'unité peut être corrigée */
  return mvListe().some(function(m){ return m.ref === ref && !(rz && (m.ts || 0) <= rz); }) ? "Unité bloquée : « " + artNom(ref) + " » a déjà des mouvements." : "";
}
/* « ≈ 3 cônes » sous le stock d'un fil dont le contenu est renseigné */
function tbCones(ref, q){ var c = +(S.sp[ref] || {}).cond || 0; return c > 1 && q > 0 && artUnite(ref) === "m" && /^(FIL|FC|FP)-/.test(ref) ? el("small", {class:"tbx-eq", text:"≈ " + fmt(q / c, 1) + " cône(s)"}) : null; }

/* ---------- articles : tableau modifiable ---------- */
/* propriétaire affiché : choix en cours, sinon celui de la fiche ; une fiche contraire aux inventaires est proposée à la correction */
function tbProp(ref){ var x = (ui.affV || {})[ref] || {}, sp = S.sp[ref] || {}, a = propAttendu(ref); if (x.prop !== undefined) return x.prop; return !propDefini(ref) ? a : a && a !== sp.prop && !sp.pv ? a : sp.prop; }
function tbVal(ref){ var x = (ui.affV || {})[ref] || {}, sp = S.sp[ref] || {}, m = S.mat[ref], pr = tbProp(ref); return {prop:pr, fi:pr ? tbFamille(ref, pr, x.fi) : "", des:x.des !== undefined ? x.des : m[0], fourn:x.fourn !== undefined ? x.fourn : sp.fourn || "", seuil:x.seuil !== undefined ? x.seuil : sp.seuil ? String(sp.seuil) : "", cond:x.cond !== undefined ? x.cond : sp.cond ? String(sp.cond) : "", u:x.u !== undefined ? x.u : m[2]}; }
function tbChange(ref){ var x = tbVal(ref), sp = S.sp[ref] || {}; return x.prop !== (propDefini(ref) ? sp.prop : "") || invMaj(x.des) !== invMaj(S.mat[ref][0]) || invTxt(x.fourn) !== (sp.fourn || "") || (qteStricte(x.seuil) || 0) !== (+sp.seuil || 0) || (qteStricte(x.cond) || 0) !== (+sp.cond || 0) || x.u !== S.mat[ref][2] || (!!((ui.affV || {})[ref] || {}).fi && x.fi !== tbFamille(ref, x.prop)); }
function tbArticles(v){
  var V = ui.affV || (ui.affV = {}), lec = lectureSeule(), masques = Object.keys(S.mat).filter(function(r){ return !stkActif(r); }), refs = Object.keys(S.mat).filter(stkActif);
  var c = carteS2("Articles", "boite", el("span", {class:"s2-act"}, el("button", {class:"btn small sec", text:"Consommation par modèle", onclick:function(){ ui.s2Vue = "conso"; render(); }}), lec ? null : el("button", {class:"btn small sec", text:miseEnRouteFinie() ? "Exporter (Excel)" : "Importer / exporter (Excel)", onclick:function(){ ui.s2Vue = "xls"; render(); }}), masques.length ? el("button", {class:"btn small sec", text:"Articles masqués (" + masques.length + ")", onclick:function(){ ui.s2Vue = "masq"; render(); }}) : null, lec ? null : el("button", {class:"btn small", text:"+ Nouvel article", onclick:function(){ ui.stNeuf = null; ui.stEdit = "+"; render(); }})));
  if (!ui.tbArtPr) ui.tbArtPr = "PERCKO";
  c.appendChild(tbOnglets("tbArtPr", false));
  var ec = refs.filter(tbChange), conf = refs.filter(function(r){ var sp = S.sp[r] || {}; return tbProp(r) && (!propDefini(r) || tbProp(r) !== sp.prop) && V[r] === undefined; }).length, sans = refs.filter(function(r){ return !tbProp(r); }).length;
  var info = el("p", {class:"s2-info"}), majInfo = function(){ var n = refs.filter(tbChange).length; info.textContent = (conf ? conf + " propriétaire(s) proposé(s) d'après vos inventaires : vérifiez les deux onglets, puis Enregistrer. " : "") + (sans ? sans + " article(s) sans propriétaire : en haut du tableau. " : "") + (n ? n + " ligne(s) à enregistrer." : "Tout est enregistré."); }; c.appendChild(info);
  var w; c.appendChild(el("div", {class:"s2-filtres"}, tbRecherche("tbArtQ", function(){ tbFiltrer(w, ui.tbArtQ); })));
  var L = refs.map(function(r){ return {ref:r, pr:tbProp(r), des:tbVal(r).des}; }).filter(function(l){ return !l.pr || l.pr === ui.tbArtPr; }), phys = physProprio();
  function noter(ref, k, x, tr){ (V[ref] = V[ref] || {})[k] = x; tr.classList.toggle("tbx-mod", tbChange(ref)); majInfo(); }
  function champ(ref, k, val, tr, attrs){ var i = el("input", Object.assign({type:"text", value:val, "aria-label":k}, attrs || {})); i.disabled = lec; i.addEventListener("input", function(){ noter(ref, k, i.value, tr); }); return i; }
  function nomCell(ref, val, tr){ var a = el("textarea", {class:"tbx-des", rows:"2", "aria-label":"des"}); a.value = val; a.disabled = lec; a.addEventListener("input", function(){ noter(ref, "des", a.value, tr); }); return el("span", null, a, el("small", {class:"tbx-ref", text:ref})); }
  function uniteCell(ref, u, tr){
    var un = uniteNomen(ref);
    if (un && u !== un) return el("span", null, el("b", {class:"neg", text:u + " ⚠"}), lec ? null : el("button", {class:"btn small", text:"Remettre « " + un + " »", onclick:function(){ (V[ref] = V[ref] || {}).u = un; render(true); toast("Unité remise en « " + un + " ». Pensez à enregistrer."); }}));
    if (lec || refusUnite(ref, "\u0000")) return el("button", {class:"tbx-bl", text:u, title:"Unité bloquée", onclick:function(){ if (!lec) toast(refusUnite(ref, "\u0000")); }});
    var s = sel(sortedUniqueKeep([u].concat(STK_UNITES)).map(function(k){ return [k, k]; }), u); s.addEventListener("change", function(){ noter(ref, "u", s.value, tr); }); return s;
  }
  w = tbTable([["Réf. article", ""], ["Désignation", ""], ["Unité", ""], ["Contenu", "n"], ["Fournisseur", ""], ["Stock", "n"], ["Minimum", "n"], ["Propriétaire", ""], ["Famille", ""], ["", ""]], tbRanger(L, function(l){ return tbVal(l.ref).fi; }, !lec).filter(function(g){ return !g.pr || g.pr === ui.tbArtPr; }), function(l){
    var ref = l.ref, x = tbVal(ref), tr = el("tr", {"data-q":ref + " " + x.des, "data-ref":ref, class:tbChange(ref) ? "tbx-mod" : ""});
    var sp = sel((x.prop ? [] : [["", "— à choisir —"]]).concat(PROPRIETAIRES.map(function(p){ return [p, p]; })), x.prop); sp.id = "aff-prop-" + ref; sp.disabled = lec; sp.addEventListener("change", function(){ (V[ref] = V[ref] || {}).prop = sp.value; delete V[ref].fi; render(true); toast(artNom(ref) + " → " + sp.value + (sp.value !== ui.tbArtPr ? " (autre onglet)" : "") + ". Pensez à enregistrer."); });
    var sf = x.prop ? sel(TB_FAM[x.prop].map(function(f){ return [f[0], f[1] + (f[2] ? " · " + f[2] : "")]; }), x.fi) : el("span"); if (x.prop){ sf.disabled = lec; sf.addEventListener("change", function(){ (V[ref] = V[ref] || {}).fi = sf.value; render(true); }); }
    [tdS2(ref, "code"), tdS2(nomCell(ref, x.des, tr)), tdS2(uniteCell(ref, x.u, tr)), tdS2(champ(ref, "cond", x.cond, tr, {inputmode:"decimal", class:"tbx-q", title:"Contenu d'un cône, rouleau ou carton (ex. 5000 m)"}), "n"), tdS2(champ(ref, "fourn", x.fourn, tr)), tdS2(phys[ref] ? qS2(ref, phys[ref]) : "0", "n" + (phys[ref] < 0 ? " neg" : "")), tdS2(champ(ref, "seuil", x.seuil, tr, {inputmode:"decimal", class:"tbx-q"}), "n"), tdS2(sp), tdS2(sf),
      tdS2(el("span", {class:"s2-act"}, el("button", {class:"btn small sec", text:"Fiche", onclick:function(){ ui.s2Voir = ref; render(); }}), lec ? null : el("button", {class:"btn small sec tbx-sup", text:"Supprimer", onclick:function(){ articleSupprimerUI(ref); }})))].forEach(function(td){ tr.appendChild(td); });
    return tr;
  }, lec ? null : function(k){ return el("button", {class:"btn small sec", text:"+ Ajouter", title:"Nouvel article : " + tbLib(k), onclick:function(){ var t = TB_CAT[k] || ["Accessoire", "pièce"]; ui.stNeuf = {cat:t[0], u:t[1], sf:"", pr:ui.tbArtPr, fi:k}; ui.stEdit = "+"; render(); }}); });
  w.firstChild.classList.add("tbx-art"); c.appendChild(w); if (ui.tbArtQ) tbFiltrer(w, ui.tbArtQ); majInfo();
  if (!lec) c.appendChild(el("div", {class:"actions aff-pied"}, ec.length ? el("button", {class:"btn sec", text:"Annuler", onclick:function(){ ui.affV = {}; render(true); }}) : null, el("button", {class:"btn", text:"✔ Enregistrer", onclick:tbEnregistrer})));
  v.appendChild(c);
}
function tbEnregistrer(){
  try { actualiserAvantEcriture(); } catch (e) {}
  var refs = Object.keys(S.mat).filter(stkActif).filter(tbChange), lignes = [], err = "";
  if (!refs.length){ toast("Aucun changement."); return; }
  refs.forEach(function(r){ var x = tbVal(r), q = qteStricte(x.seuil); if (!invTxt(x.des)) err = err || r + " : désignation vide."; if (q !== null && (isNaN(q) || q < 0)) err = err || artNom(r) + " : minimum illisible."; q = qteStricte(x.cond); if (q !== null && (isNaN(q) || q < 0)) err = err || artNom(r) + " : contenu illisible."; err = err || refusUnite(r, x.u); });
  if (err){ toast(err); return; }
  var chg = refs.filter(function(r){ return propDefini(r) && tbProp(r) && tbProp(r) !== S.sp[r].prop; }), n = {PERCKO:0, "TEK-TREND":0}; refs.forEach(function(r){ if (tbProp(r) && !propDefini(r)) n[tbProp(r)]++; });
  var go = function(motif){
    var ok = 0, ko = [];
    refs.forEach(function(ref){
      var x = tbVal(ref), sp0 = S.sp[ref] || {}, sp = Object.assign({}, sp0), fi = ((ui.affV || {})[ref] || {}).fi, m = S.mat[ref].slice(), des = invMaj(x.des);
      try {
        if (x.prop && x.prop !== (propDefini(ref) ? sp0.prop : "")){ Object.assign(sp, changementProp(ref, x.prop, motif || "Première définition du propriétaire"), {prop:x.prop}); if (propAttendu(ref) && propAttendu(ref) !== x.prop) sp.pv = 1; else delete sp.pv; delete sp.fi; }
        else if (x.prop && propAttendu(ref) && propAttendu(ref) !== x.prop) sp.pv = 1;
        if (fi) sp.fi = fi; sp.fourn = invTxt(x.fourn); sp.seuil = qteStricte(x.seuil) || 0; sp.cond = qteStricte(x.cond) || 0;
        Object.keys(sp).forEach(function(k){ if (!sp[k] || (Array.isArray(sp[k]) && !sp[k].length)) delete sp[k]; });
        if (JSON.stringify(sp) !== JSON.stringify(sp0)) spEcrire(ref, Object.keys(sp).length ? sp : null, motif || "");
        if (des !== invMaj(m[0]) || x.u !== m[2]){ if (des !== invMaj(m[0]) && m[1] === "Tissu" && !m[3]) m[3] = m[0]; if (des !== invMaj(m[0])) m[0] = des; m[2] = x.u; matEcrire(ref, m, motif || ""); }
        delete ui.affV[ref]; ok++;
      } catch (e) { ko.push(e.message); }
    });
    if (ok) persist(); render(true); toast(ko.length ? ok + " enregistré(s), " + ko.length + " refusé(s) : " + ko[0] : ok + " article(s) enregistré(s)");
  };
  if (chg.length){ demanderMotif("Changer le propriétaire de " + chg.length + " article(s)", chg.slice(0, 6).map(function(r){ return artNom(r) + " : " + S.sp[r].prop + " → " + tbProp(r); }).join(" · ") + (chg.length > 6 ? " · …" : ""), go); return; }
  confirmerS2("Enregistrer les articles", [["Lignes modifiées", String(refs.length)], ["Propriétaire PERCKO", n.PERCKO ? String(n.PERCKO) : ""], ["Propriétaire TEK-TREND", n["TEK-TREND"] ? String(n["TEK-TREND"]) : ""]], "Les quantités en stock ne changent pas.", function(){ go(""); });
}

/* ---------- suppression ---------- */
/* {bloque:texte} : utilisé par la nomenclature ; {masquer:texte} : a déjà servi ; {} : peut être effacé */
function articleUsage(ref){
  var libs = Object.keys(S.bom || {}).filter(function(l){ return (S.bom[l] || []).some(function(b){ return b[0] === ref; }); }), m = S.mat[ref] || [], nom = [m[0], m[3]].filter(Boolean);
  (S.nomen || []).forEach(function(n){ if (m[1] === "Tissu" && (nom.indexOf(n.t1) >= 0 || nom.indexOf(n.t2) >= 0) && libs.indexOf(n.lib) < 0) libs.push(n.lib); });
  if (libs.length) return {bloque:"Il est utilisé dans la consommation de : " + libs.slice(0, 4).join(", ") + (libs.length > 4 ? " (+" + (libs.length - 4) + ")" : "") + ". Le supprimer fausserait les besoins. Retirez-le d'abord de ces modèles (Suivi des commandes › Réglages)."};
  var nm = mvListe().filter(function(x){ return x.ref === ref; }).length, nc = cfListe().filter(function(c){ return (c.lignes || []).some(function(l){ return l.ref === ref; }); }).length;
  var fige = Object.keys(S.lots || {}).some(function(k){ var c = (S.lots[k] || {}).coef; return c && Object.keys(c.bom || {}).some(function(l){ return (c.bom[l] || []).some(function(b){ return b[0] === ref; }); }); });
  if (nm || nc || fige) return {masquer:[nm ? nm + " mouvement(s)" : "", nc ? nc + " commande(s) fournisseur" : "", fige ? "une commande validée" : ""].filter(Boolean).join(", "), stock:PROPRIETAIRES.filter(function(p){ return (physParProp()[ref] || {})[p]; }).length};
  return {};
}
function articleSupprimer(ref){
  var u = articleUsage(ref), sp; if (u.bloque) throw new Error(u.bloque);
  if (u.masquer){ sp = Object.assign({}, S.sp[ref] || {}, {inactif:true}); spEcrire(ref, sp, "article supprimé de la liste (historique conservé)"); return "masque"; }
  histArticle(ref, [{c:"Suppression", a:artNom(ref) + " · " + artUnite(ref), n:""}], "article jamais utilisé"); if (S.sp[ref]) stkEcrire("sp", ref, null); delete S.mat[ref]; return "efface";
}
function articleSupprimerUI(ref){
  var u = articleUsage(ref), nom = artNom(ref);
  if (u.bloque){ confirmerS2("Suppression impossible", [["Article", nom]], u.bloque, function(){}); return; }
  confirmerS2("Supprimer cet article ?", [["Article", nom + " (" + ref + ")"], ["Déjà utilisé", u.masquer || ""], ["Attention", u.stock ? "il reste du stock ou un stock négatif sur cet article" : ""]], u.masquer ? "Il disparaît des listes. Son historique est conservé et vous pourrez le réafficher (Articles masqués)." : "Il n'a jamais servi : il est effacé définitivement.", function(){
    commit(function(){ articleSupprimer(ref); if (ui.affV) delete ui.affV[ref]; ui.s2Voir = null; ui.stEdit = null; }, u.masquer ? nom + " : retiré des listes" : nom + " : supprimé");
  });
}
function tbMasques(v){
  var c = carteS2("Articles masqués", "boite", el("button", {class:"btn small sec", text:"← Articles", onclick:function(){ ui.s2Vue = null; render(); }})), L = Object.keys(S.mat).filter(function(r){ return !stkActif(r); });
  c.appendChild(L.length ? tableS2([["Réf. article"], ["Désignation"], ["Propriétaire"], [""]], L.map(function(r){ return el("tr", null, tdS2(r, "code"), tdS2(artNom(r)), tdS2(propBadge(propDe(r))), tdS2(lectureSeule() ? "" : el("button", {class:"btn small sec", text:"Réafficher", onclick:function(){ commit(function(){ var sp = Object.assign({}, S.sp[r]); delete sp.inactif; spEcrire(r, Object.keys(sp).length ? sp : null, "article réaffiché"); }, artNom(r) + " : réaffiché"); }}))); })) : videS2("Aucun article masqué."));
  v.appendChild(c);
}
