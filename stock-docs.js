/* =====================================================================
   GESTION DE STOCK TEK-TREND — import du stock initial, état de consommation PERCKO, fiche de consommation douane (29/11/2026)
   Chargé après stock-tek.js dans suivi-commandes.html (vue ?vue=stock). Aucune donnée réelle dans ce fichier.
   - Import du stock initial : modèle Excel, aperçu complet avec anomalies (références inconnues, doublons, unités,
     propriétaires, quantités), puis entrées « Stock initial » traçables (une par ligne, jeton contre le double import).
     Rien n'est modifié ni effacé : l'import ajoute des entrées ; une erreur se corrige par une écriture inverse.
   - État de consommation PERCKO : par commande, quantités commandées et à couper × consommations unitaires figées.
   - Fiche douane : par export (Suivi › Exports), quantités réellement exportées × coefficients figés de chaque commande.
     Jamais les consommations réelles. Chaque export ne compte que ses propres cartons : pas de double comptage.
   ===================================================================== */

/* ---------- utilitaires ---------- */
function normEnt(t){ return String(t == null ? "" : t).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); }
function nbXls(v){ return qteStricte(v); }
function stkDocs(){ var o = []; Object.keys(S.scfg || {}).forEach(function(k){ var d = S.scfg[k]; if (d && d.type && k !== "cfg") o.push(Object.assign({id:k}, d)); }); return o.sort(function(a, b){ return (b.ts || 0) - (a.ts || 0); }); }
var LOGO_TEK_JPG = null;
function logoTekJpg(){
  if (LOGO_TEK_JPG) return Promise.resolve(LOGO_TEK_JPG);
  try { return fetch("./logo-tek.jpg").then(function(r){ if (!r.ok) throw new Error(); return r.arrayBuffer(); }).then(function(b){ LOGO_TEK_JPG = new Uint8Array(b); return LOGO_TEK_JPG; }).catch(function(){ return null; }); }
  catch (e) { return Promise.resolve(null); }
}
/* en-tête TEK-TREND des documents (logo à gauche, titre, sous-titre) ; renvoie la ligne suivante */
function enteteDoc(g, titre, sous, nc, c0, sz){
  c0 = c0 || 2;
  gset(g, 0, 0, "", {}); g.rows[0].h = 46;
  gset(g, 0, c0, titre, {b:1, sz:sz || 15, fg:"0B2C4D"}); gmerge(g, 0, c0, 0, nc - 1);
  gset(g, 1, c0, sous, {sz:10, fg:"333333"}); gmerge(g, 1, c0, 1, nc - 1);
  gset(g, 2, 0, "TEK-TREND · Technical wear · Gestion de stock GTM · édité le " + dmyL(today()) + " par " + (utilisateur() || "—"), {sz:8, fg:"666666"}); gmerge(g, 2, 0, 2, nc - 1);
  g.anchors = [{row:0, col:0, colOff:20000, rowOff:20000, cx:Math.round(520000 * 640 / 417), cy:520000}];
  return 4;
}
function avecLogo(g){ return logoTekJpg().then(function(img){ if (img) g.img = img; else g.anchors = null; return g; }); }
function exporterDoc(nom, titre, grid){
  return avecLogo(grid).then(function(g){
    var sh = {name:titre.slice(0, 30), grid:g, first:4}; if (g.img) { sh.image = {data:g.img, ext:"jpeg"}; sh.anchors = g.anchors; }
    return {xlsx:function(){ saveFile(nom + ".xlsx", xlsxBuild([sh])); }, pdf:function(){ saveFile(nom + ".pdf", pdfBuild([g])); }, imprimer:function(){ imprimerPdf(pdfBuild([g])); }};
  });
}
function imprimerPdf(bytes){
  try {
    var url = URL.createObjectURL(new Blob([bytes], {type:"application/pdf"})), w = window.open(url, "_blank");
    if (!w) toast("Autorisez les fenêtres pour imprimer (ou téléchargez le PDF).");
    setTimeout(function(){ URL.revokeObjectURL(url); }, 60000);
  } catch (e) { toast(e.message); }
}
function boutonsDoc(nom, titre, gridFn, archiver){
  function go(k){ return function(){ try { exporterDoc(nom, titre, gridFn()).then(function(x){ x[k](); if (archiver) archiver(k); }); } catch (e) { toast(e.message); } }; }
  return el("span", {class:"s2-act"}, el("button", {class:"btn small", text:"PDF", onclick:go("pdf")}), el("button", {class:"btn small sec", text:"Excel", onclick:go("xlsx")}), el("button", {class:"btn small sec", text:"Imprimer", onclick:go("imprimer")}));
}

/* =====================================================================
   IMPORT DU STOCK INITIAL (Excel)
   ===================================================================== */
var IMP_COLS = [["code", "Code article", ["code article", "code", "reference", "ref", "ref matiere", "reference matiere"]], ["des", "Désignation", ["designation", "designation matiere", "article"]],
  ["cat", "Catégorie", ["categorie", "famille", "famille matiere"]], ["pr", "Propriétaire", ["proprietaire", "proprietaire percko tek trend"]], ["u", "Unité", ["unite", "unite de mesure"]],
  ["q", "Quantité physique", ["quantite physique", "quantite", "qte", "stock", "stock physique", "stock physique compte", "quantite comptee"]], ["emp", "Emplacement", ["emplacement", "magasin", "rayon"]],
  ["lotN", "N° de lot", ["n de lot", "lot", "numero de lot", "no lot", "n lot"]], ["com", "Commentaire", ["commentaire", "remarque", "observation"]]];
function modeleImportGrid(){
  var g = {cols:[22, 40, 14, 14, 9, 14, 18, 14, 30], rows:[], merges:[]}, H = {b:1, bg:"0B2C4D", fg:"FFFFFF", al:"c", bd:"t", wrap:1}, J = {bd:"t", bg:"FFF2CC"};
  gset(g, 0, 0, "TEK-TREND · Stock initial à importer dans GTM", {b:1, sz:13, fg:"0B2C4D"}); gmerge(g, 0, 0, 0, 8);
  gset(g, 1, 0, "Remplir « Quantité physique » (jaune) pour chaque article compté ; Emplacement et N° de lot facultatifs. Une ligne par article, propriétaire, emplacement et lot. Ne pas modifier les codes.", {sz:9, wrap:1}); gmerge(g, 1, 0, 1, 8); g.rows[1].h = 30;
  IMP_COLS.forEach(function(c, i){ gset(g, 3, i, c[1], H); });
  Object.keys(S.mat).sort(function(a, b){ return stkCats().indexOf(S.mat[a][1]) - stkCats().indexOf(S.mat[b][1]) || (S.mat[a][0] < S.mat[b][0] ? -1 : 1); }).forEach(function(ref, j){
    var m = S.mat[ref], sp = S.sp[ref] || {}, r = 4 + j;
    [ref, m[0], m[1], propDe(ref), m[2], "", sp.empl || "", "", ""].forEach(function(v, i){ gset(g, r, i, v, i === 5 ? J : {bd:"t"}); });
  });
  return g;
}
/* analyse d'un classeur : {lignes:[{n, code, des, pr, u, q, emp, lotN, com, ref, statut, msgs, ok}], entete, feuille} */
function analyserImport(sheets){
  var best = null;
  sheets.forEach(function(sh){
    for (var r = 0; r < Math.min(sh.rows.length, 15); r++){
      var row = sh.rows[r] || [], idx = {};
      row.forEach(function(v, i){ var t = normEnt(v); IMP_COLS.forEach(function(c){ if (idx[c[0]] === undefined && c[2].indexOf(t) >= 0) idx[c[0]] = i; }); });
      if (idx.code !== undefined && idx.q !== undefined && (!best || Object.keys(idx).length > Object.keys(best.idx).length)) best = {sh:sh, r:r, idx:idx};
    }
  });
  if (!best) throw new Error("Colonnes « Code article » et « Quantité physique » introuvables. Utilisez le modèle à télécharger.");
  var idx = best.idx, lignes = [], vus = {}, cb = {}, dejaInit = {};
  mvListe().forEach(function(m){ if (m.t === "E" && m.st === "init"){ var k = m.ref + "|" + mvProp(m); dejaInit[k] = r4((dejaInit[k] || 0) + m.q); if (!dejaInit[k]) delete dejaInit[k]; } });
  Object.keys(S.sp).forEach(function(r){ var c = (S.sp[r] || {}).cb; if (c) cb[String(c).trim()] = r; });
  best.sh.rows.slice(best.r + 1).forEach(function(row, k){
    function col(c){ return idx[c] === undefined ? "" : row[idx[c]]; }
    var code = cleanTxt(col("code")), q = nbXls(col("q")), n = best.r + 2 + k;
    if (!code && (q === null || q === "")) return;
    var L = {n:n, code:code, des:cleanTxt(col("des")), pr:cleanTxt(col("pr")).toUpperCase().replace(/\s+/g, "-"), u:cleanTxt(col("u")), q:q, emp:cleanTxt(col("emp")), lotN:cleanTxt(col("lotN")), com:cleanTxt(col("com")), msgs:[], ok:true, avert:false};
    if (L.pr === "TEKTREND") L.pr = "TEK-TREND";
    L.ref = S.mat[code] ? code : S.mat[code.toUpperCase()] ? code.toUpperCase() : cb[code] || "";
    if (q === null){ L.statut = "vide"; L.ok = false; L.msgs.push("quantité vide : ligne ignorée"); lignes.push(L); return; }
    if (!L.ref){ L.ok = false; L.msgs.push("référence inconnue (créer l'article d'abord)"); }
    if (isNaN(q)){ L.ok = false; L.msgs.push("quantité illisible"); } else if (q < 0){ L.ok = false; L.msgs.push("quantité négative"); }
    if (L.ref){
      var m = S.mat[L.ref];
      if (L.u && normEnt(L.u) !== normEnt(m[2]) && !(normEnt(L.u) === "piece" && normEnt(m[2]) === "pc")){ L.ok = false; L.msgs.push("unité « " + L.u + " » ≠ unité de l'article « " + m[2] + " »"); }
      if (!L.pr) L.pr = propDe(L.ref);
      else if (PROPRIETAIRES.indexOf(L.pr) < 0){ L.ok = false; L.msgs.push("propriétaire inconnu « " + L.pr + " » (PERCKO ou TEK-TREND)"); }
      else if (!propDefini(L.ref) && L.pr !== propDe(L.ref)){ L.ok = false; L.msgs.push("propriétaire non défini dans la fiche article : définissez-le d'abord (" + L.pr + ")"); }
      else if (L.pr !== propDe(L.ref)){ L.ok = false; L.msgs.push("l'article appartient à " + propDe(L.ref) + " : créez un article séparé pour " + L.pr); }
      if (L.des && normEnt(L.des) !== normEnt(m[0])) { L.avert = true; L.msgs.push("désignation différente de la fiche (« " + m[0] + " »)"); }
      var cle = [L.ref, L.pr, normEnt(L.emp), normEnt(L.lotN)].join("|");
      if (vus[cle]){ L.ok = false; L.msgs.push("doublon de la ligne " + vus[cle].n); vus[cle].avert = true; vus[cle].msgs.push("même article à la ligne " + n + " : vérifiez la bonne quantité"); if (vus[cle].ok) vus[cle].statut = "avert"; } else vus[cle] = L;
      if (dejaInit[L.ref + "|" + L.pr]){ L.avert = true; L.msgs.push("stock initial déjà enregistré (" + fq(L.ref, dejaInit[L.ref + "|" + L.pr]) + ") : la quantité s'AJOUTERAIT"); }
    }
    if (L.ok && q === 0){ L.avert = true; L.msgs.push("quantité 0 : rien ne sera importé"); }
    L.statut = !L.ok ? "erreur" : L.avert ? "avert" : "ok";
    lignes.push(L);
  });
  return {lignes:lignes, feuille:best.sh.name};
}
/* ligne reprise : correcte, ou avec avertissement et cochée par l'utilisateur (une correspondance douteuse n'est jamais validée d'office) */
function impPrise(l){ return l.ok && l.q > 0 && (l.statut === "ok" || !!l.valide); }
/* écriture : une entrée « Stock initial » par ligne valide (quantité > 0) ; jeton = numéro d'import */
function importerStockInitial(A, nomFichier, jeton){
  var ok = A.lignes.filter(impPrise);
  if (!ok.length) throw new Error("Aucune ligne à importer.");
  if (S.scfg["imp-" + jeton]) throw new Error("Cet import est déjà enregistré.");
  var n = 0, d = today(), h = new Date().toTimeString().slice(0, 5);
  ok.forEach(function(l, i){
    var id = "INIT-" + jeton + "-" + i; if (S.mv[id]) return;
    var rec = {id:id, d:d, h:h, t:"E", st:"init", ref:l.ref, q:rU(l.ref, l.q), pr:l.pr, emp:l.emp, com:[l.lotN ? "lot " + l.lotN : "", l.com].filter(Boolean).join(" · "), doc:"Import " + nomFichier, motif:"stock initial", u:utilisateur(), ts:Date.now()};
    if (l.lotN) rec.lotN = l.lotN;
    Object.keys(rec).forEach(function(k){ if (rec[k] === "") delete rec[k]; });
    stkEcrire("mv", id, rec); n++;
  });
  stkEcrire("scfg", "imp-" + jeton, {type:"import", ts:Date.now(), d:d, u:utilisateur(), fichier:nomFichier, lignes:n, ignorees:A.lignes.length - n, erreurs:A.lignes.filter(function(l){ return !l.ok && l.statut !== "vide"; }).length});
  return n;
}
function s2Import(v){
  var c = carteS2("Import du stock initial (Excel)", "doc", el("button", {class:"btn small sec", text:"← Réceptions", onclick:function(){ ui.s2Vue = null; ui.s2Imp = null; render(); }}));
  var deja = stkDocs().filter(function(d){ return d.type === "import"; });
  c.appendChild(el("ol", {class:"s2-etapes"}, el("li", {text:"Téléchargez le modèle (tous les articles de GTM, avec leur propriétaire et leur unité)."}), el("li", {text:"Remplissez la quantité physique comptée, l'emplacement et le n° de lot si besoin."}),
    el("li", {text:"Chargez le fichier : GTM affiche un aperçu complet et signale les anomalies. Rien n'est enregistré avant votre validation."})));
  var bM = el("button", {class:"btn sec", text:"Télécharger le modèle", onclick:function(){ try { saveFile("TEK-TREND_Stock_initial_modele_" + today() + ".xlsx", xlsxBuild([{name:"Stock initial", grid:modeleImportGrid(), first:4}])); } catch (e) { toast(e.message); } }});
  var fi = el("input", {type:"file", accept:".xlsx,.xls"}); fi.hidden = true;
  fi.addEventListener("change", function(){ var f = fi.files[0]; if (!f) return; readWorkbook(f).then(function(sh){ ui.s2Imp = {A:analyserImport(sh), nom:f.name, jeton:nid("I")}; render(); }).catch(function(e){ toast(e.message); }); });
  c.appendChild(el("div", {class:"actions"}, bM, lectureSeule() ? null : el("button", {class:"btn", text:"Charger le fichier rempli…", onclick:function(){ fi.click(); }}), fi));
  if (deja.length) c.appendChild(el("p", {class:"s2-info", text:"Déjà importé : " + deja.map(function(d){ return dmy(d.d) + " (" + d.lignes + " ligne(s), " + d.fichier + ", " + d.u + ")"; }).join(" · ") + ". Un nouvel import AJOUTE ses quantités au stock existant."}));
  v.appendChild(c);
  var I = ui.s2Imp; if (!I) return;
  var A = I.A, nb = function(st){ return A.lignes.filter(function(l){ return l.statut === st; }).length; }, aImp = A.lignes.filter(impPrise);
  var p = carteS2("Aperçu · " + I.nom + " (feuille « " + A.feuille + " »)", "ok");
  p.appendChild(el("div", {class:"s2-etat s2-etat4"}, [[aImp.length, "à importer", "ok"], [nb("avert"), "à vérifier et cocher", "warn"], [nb("erreur"), "en erreur (non importées)", "bad"], [nb("vide"), "sans quantité (ignorées)", "info"]].map(function(x){ return el("div", {class:"s2-etat-c " + x[2]}, el("b", {text:String(x[0])}), el("span", {text:x[1]})); })));
  var f = ui.s2ImpF || "", sf = sel([["", "Toutes les lignes"], ["erreur", "Erreurs"], ["avert", "Avertissements"], ["ok", "Correctes"], ["vide", "Sans quantité"]], f);
  sf.addEventListener("change", function(){ ui.s2ImpF = sf.value; render(true); }); p.appendChild(el("div", {class:"s2-filtres"}, sf));
  var L = A.lignes.filter(function(l){ return !f || l.statut === f; });
  p.appendChild(tableS2([["Ligne", "n"], ["Code"], ["Article GTM"], ["Propriétaire"], ["Unité"], ["Quantité", "n"], ["Emplacement"], ["Lot"], ["Contrôle"]], L.slice(0, 500).map(function(l){
    var st = l.statut === "ok" ? badgeS2("OK", "ok") : l.statut === "avert" ? badgeS2("Avertissement", "warn") : l.statut === "vide" ? badgeS2("Ignorée", "gris") : badgeS2("Erreur", "bad");
    return el("tr", {class:l.statut === "erreur" ? "s2-alerte" : ""}, tdS2(String(l.n), "n"), tdS2(l.code, "code"), tdS2(l.ref ? artNom(l.ref) : "—"), tdS2(l.pr ? propBadge(l.pr) : "—"), tdS2(l.u || (l.ref ? artUnite(l.ref) : "")),
      tdS2(l.q === null ? "—" : isNaN(l.q) ? "?" : l.ref ? qS2(l.ref, l.q) : fmt(l.q, 2), "n"), tdS2(l.emp), tdS2(l.lotN), tdS2(el("span", null, l.statut === "avert" && l.q > 0 ? (function(){ var i = el("input", {type:"checkbox", title:"Reprendre cette ligne"}); i.checked = !!l.valide; i.addEventListener("change", function(){ l.valide = i.checked; render(true); }); return i; })() : null, st, l.msgs.length ? el("small", {text:l.msgs.join(" · ")}) : null)));
  }), "s2-imp"));
  if (!lectureSeule()) p.appendChild(el("div", {class:"actions s2-pied-f"}, el("button", {class:"btn sec", text:"Abandonner", onclick:function(){ ui.s2Imp = null; render(); }}),
    aImp.length ? el("button", {class:"btn", text:"Importer " + aImp.length + " ligne(s)…", onclick:function(){
      var tot = {}; aImp.forEach(function(l){ tot[l.pr] = (tot[l.pr] || 0) + 1; });
      confirmerS2("Importer le stock initial", [["Fichier", I.nom], ["Lignes importées", String(aImp.length)], ["Par propriétaire", Object.keys(tot).map(function(k){ return k + " : " + tot[k]; }).join(" · ")], ["Lignes non importées", String(A.lignes.length - aImp.length)]],
        "Chaque ligne devient une entrée « Stock initial » (traçable, annulable par écriture inverse). Le stock existant n'est ni modifié ni effacé : les quantités s'ajoutent.", function(){
          commit(function(){ var n = importerStockInitial(A, I.nom, I.jeton); ui.s2Imp = null; ui.s2Vue = null; return n; }, "Stock initial importé (" + aImp.length + " ligne(s))");
        });
    }}) : null));
  v.appendChild(p);
}
/* confirmation générique (récapitulatif) */
function confirmerS2(titre, lignes, note, ok){
  var o = el("div", {class:"s2-modale", role:"dialog"}), b = el("div", {class:"s2-modale-b"}), fermer = function(){ o.remove(); };
  b.appendChild(el("h3", {text:titre}));
  b.appendChild(el("dl", {class:"s2-dl"}, lignes.filter(function(x){ return x[1]; }).map(function(x){ return el("div", null, el("dt", {text:x[0]}), el("dd", {text:x[1]})); })));
  if (note) b.appendChild(el("p", {class:"mut", text:note}));
  b.appendChild(el("div", {class:"actions"}, el("button", {class:"btn sec", text:"Retour", onclick:fermer}), el("button", {class:"btn", text:"✔ Confirmer", onclick:function(e){ e.target.disabled = true; fermer(); ok(); }})));
  o.appendChild(b); o.addEventListener("click", function(e){ if (e.target === o) fermer(); }); document.body.appendChild(o);
}

/* =====================================================================
   CONSOMMATIONS THÉORIQUES PAR PIÈCE (coefficients figés de la commande)
   ===================================================================== */
/* {lib|taille: {ref: conso par pièce, toutes étapes}} pour une commande */
function coefsParPiece(lot){
  var d = besoinsDetail(lot), o = {}, vus = {};
  Object.keys(d).forEach(function(ref){ Object.keys(d[ref]).forEach(function(et){ d[ref][et].forEach(function(x){
    var k = x.lib + "|" + x.size, cle = k + "|" + ref + "|" + et; if (vus[cle]) return; vus[cle] = 1;
    var m = o[k] || (o[k] = {}); m[ref] = (m[ref] || 0) + x.cu;
  }); }); });
  return o;
}
function refProduit(lib, size){ var r = typeof refArticle === "function" ? refArticle(lib, size) : null; return (r && (r.acl || r.ean)) || refP(lib, size); }
function desProduit(lib){ return typeof nomDoc === "function" ? nomDoc(lib) : lib; }
function ordreMat(a, b){ return stkCats().indexOf(art(a).fam) - stkCats().indexOf(art(b).fam) || (artNom(a) < artNom(b) ? -1 : 1); }

/* =====================================================================
   ÉTAT DE CONSOMMATION PAR COMMANDE (client PERCKO)
   ===================================================================== */
function etatPerckoDonnees(lot, visiblesSeuls){
  var cp = coefsParPiece(lot), prod = {}, ordre = [];
  S.lines.forEach(function(l){ if (l.lot !== lot) return; var k = l.lib + "|" + l.size; if (!prod[k]){ prod[k] = {lib:l.lib, size:l.size, qty:0, cut:0}; ordre.push(k); } prod[k].qty += +l.qty || 0; prod[k].cut += cutQty(l.qty, l.model, l.lot); });
  var lignes = [], tot = {};
  ordre.forEach(function(k){ var p = prod[k], m = cp[k] || {};
    Object.keys(m).sort(ordreMat).forEach(function(ref){
      if (visiblesSeuls && !(S.sp[ref] || {}).clientVisible) return;
      var q = r4(p.cut * m[ref]); lignes.push({lib:p.lib, size:p.size, qty:p.qty, cut:p.cut, ref:ref, cu:m[ref], q:q});
      tot[ref] = r4((tot[ref] || 0) + q);
    });
  });
  arrondirDoc(lignes, tot);
  var L = S.lots[lot] || {}, cf = coefFige(lot);
  return {lot:lot, date:L.received || L.ready || "", valid:L.ready || "", coef:cf ? cf.d : "", produits:ordre.map(function(k){ return prod[k]; }), lignes:lignes, tot:tot, inconnues:taillesInconnues(lot)};
}
/* arrondi une seule fois, à la fin, selon l'unité (colle, laminette en kg : 3 décimales) */
function arrondirDoc(lignes, tot){ lignes.forEach(function(x){ x.q = rU(x.ref, x.q); }); Object.keys(tot).forEach(function(r){ tot[r] = rU(r, tot[r]); }); }
function etatPerckoGrid(D){
  var g = {cols:[26, 9, 10, 10, 26, 34, 12, 11, 8, 13], rows:[], merges:[], landscape:true, pied:"TEK-TREND · État de consommation " + D.lot};
  var r = enteteDoc(g, "État de consommation théorique · Commande " + D.lot, "Client PERCKO · commande reçue le " + dmyL(D.date) + (D.valid ? " · validée le " + dmyL(D.valid) : "") + (D.coef ? " · coefficients figés le " + dmyL(D.coef) : ""), 10);
  var H = {b:1, bg:"0B2C4D", fg:"FFFFFF", al:"c", bd:"t", wrap:1}, T = {b:1, sz:11, fg:"0B2C4D"}, C = {bd:"t"}, N = {bd:"t", al:"r"}, B = {bd:"t", al:"r", b:1};
  gset(g, r, 0, "1. Produits de la commande", T); gmerge(g, r, 0, r, 9); r++;
  ["Référence produit", "Taille", "Qté commandée", "Qté à couper"].forEach(function(h, i){ gset(g, r, i, h, H); }); gset(g, r, 4, "Désignation", H); gmerge(g, r, 4, r, 6); r++;
  D.produits.forEach(function(p){ gset(g, r, 0, refProduit(p.lib, p.size), C); gset(g, r, 1, p.size, C); gset(g, r, 2, p.qty, N); gset(g, r, 3, p.cut, N); gset(g, r, 4, desProduit(p.lib), C); gmerge(g, r, 4, r, 6); r++; });
  r++; gset(g, r, 0, "2. Consommations théoriques par produit (quantité à couper × consommation unitaire)", T); gmerge(g, r, 0, r, 9); r++;
  ["Produit", "Taille", "Qté commandée", "Qté à couper", "Réf. matière", "Désignation matière", "Propriétaire", "Conso unitaire", "Unité", "Quantité théorique"].forEach(function(h, i){ gset(g, r, i, h, H); }); g.printTitles = [r, r]; r++;
  D.lignes.forEach(function(x){ [desProduit(x.lib), x.size, x.qty, x.cut, x.ref, artNom(x.ref), propDe(x.ref), Math.round(x.cu * 100000) / 100000, artUnite(x.ref), x.q].forEach(function(v, i){ gset(g, r, i, v, i >= 2 && i !== 4 && i !== 5 && i !== 6 && i !== 8 ? N : C); }); r++; });
  r++; gset(g, r, 0, "3. Total par matière", T); gmerge(g, r, 0, r, 9); r++;
  ["Réf. matière", "Désignation matière", "Propriétaire", "Unité", "Quantité théorique totale"].forEach(function(h, i){ gset(g, r, i, h, H); }); r++;
  Object.keys(D.tot).sort(ordreMat).forEach(function(ref){ gset(g, r, 0, ref, C); gset(g, r, 1, artNom(ref), C); gset(g, r, 2, propDe(ref), C); gset(g, r, 3, artUnite(ref), C); gset(g, r, 4, D.tot[ref], B); r++; });
  if ((D.inconnues || []).length){ r++; gset(g, r, 0, "ATTENTION : taille(s) absente(s) de la nomenclature, matières non comptées : " + D.inconnues.join(", "), {b:1, fg:"C00000", wrap:1}); gmerge(g, r, 0, r, 9); r++; }
  r++; gset(g, r, 0, "Consommations théoriques calculées sur la quantité à couper (marge de coupe comprise) avec les coefficients figés de la commande ; elles ne tiennent pas compte des consommations réelles.", {sz:8, fg:"555555", wrap:1}); gmerge(g, r, 0, r, 9); g.rows[r].h = 24;
  return g;
}
/* archive : chaque édition est enregistrée (date, auteur, format, totaux) et rééditable à l'identique */
function archiverDoc(type, cle, format, D){
  try { var id = "doc-" + type + "-" + nid("D"); stkEcrire("scfg", id, {type:type, cle:cle, format:format, ts:Date.now(), d:today(), u:utilisateur(), D:D}); } catch (e) {}
  setTimeout(function(){ render(true); }, 0);
}
function s2EtatPercko(v){
  var lots = sortedUnique(S.lines.map(function(l){ return l.lot; })).filter(lotReady);
  var c = carteS2("État de consommation par commande (client PERCKO)", "doc");
  if (!lots.length){ c.appendChild(videS2("Aucune commande validée.")); v.appendChild(c); return; }
  var lot = ui.s2Lot && lots.indexOf(ui.s2Lot) >= 0 ? ui.s2Lot : lots[lots.length - 1], vis = !!ui.s2Vis;
  var s = sel(lots.slice().reverse().map(function(x){ return [x, x]; }), lot); s.addEventListener("change", function(){ ui.s2Lot = s.value; render(true); });
  var cv = el("input", {type:"checkbox"}); cv.checked = vis; cv.addEventListener("change", function(){ ui.s2Vis = cv.checked; render(true); });
  var D = etatPerckoDonnees(lot, vis);
  c.appendChild(el("div", {class:"s2-filtres"}, s, el("label", {class:"s2-coche"}, cv, el("span", {text:"Seulement les articles « visibles client »"}))));
  c.appendChild(el("div", {class:"s2-tete-doc"}, el("span", {class:"s2-info", text:D.produits.length + " produit(s) · " + Object.keys(D.tot).length + " matière(s) · coefficients " + (D.coef ? "figés le " + dmy(D.coef) : "actuels")}),
    boutonsDoc("Etat_consommation_PERCKO_" + lot, "Etat de consommation", function(){ return etatPerckoGrid(D); }, function(k){ archiverDoc("percko", lot, k, D); })));
  if (D.inconnues.length) c.appendChild(el("p", {class:"msg err", text:"Taille(s) absente(s) de la nomenclature, matières non comptées : " + D.inconnues.join(", ")}));
  c.appendChild(el("h4", {class:"s2-sous", text:"Total par matière"}));
  c.appendChild(tableS2([["Réf. matière"], ["Désignation"], ["Propriétaire"], ["Unité"], ["Quantité théorique", "n"]], Object.keys(D.tot).sort(ordreMat).map(function(ref){ return el("tr", null, tdS2(ref, "code"), tdS2(artNom(ref)), tdS2(propBadge(propDe(ref))), tdS2(artUnite(ref)), tdS2(qS2(ref, D.tot[ref]), "n b")); })));
  c.appendChild(el("h4", {class:"s2-sous", text:"Détail par produit"}));
  c.appendChild(tableS2([["Produit"], ["Taille"], ["Commandée", "n"], ["À couper", "n"], ["Matière"], ["Propriétaire"], ["Conso unitaire", "n"], ["Quantité théorique", "n"]], D.lignes.slice(0, 400).map(function(x){
    return el("tr", null, tdS2(desProduit(x.lib)), tdS2(x.size), tdS2(fmt(x.qty, 0), "n"), tdS2(fmt(x.cut, 0), "n"), tdS2(el("span", null, el("b", {text:artNom(x.ref)}), el("small", {text:x.ref}))), tdS2(propBadge(propDe(x.ref))), tdS2(fmt(x.cu, 3) + " " + artUnite(x.ref), "n"), tdS2(qS2(x.ref, x.q), "n"));
  })));
  v.appendChild(c);
  v.appendChild(archivesDoc("percko", lot, function(D2){ return etatPerckoGrid(D2); }, "Etat_consommation_PERCKO_" + lot));
}
function archivesDoc(type, cle, gridFn, nom){
  var a = stkDocs().filter(function(d){ return d.type === type && d.cle === cle; }), c = carteS2("Archive des éditions · " + cle, "horloge");
  c.appendChild(a.length ? tableS2([["Édité le"], ["Par"], ["Format"], [""]], a.map(function(d){ return el("tr", null, tdS2(dmy(d.d) + " " + new Date(d.ts).toTimeString().slice(0, 5)), tdS2(d.u || ""), tdS2(String(d.format || "").toUpperCase()),
    tdS2(d.D ? boutonsDoc(nom + "_" + d.d, "Archive", function(){ return gridFn(d.D); }) : "")); })) : videS2("Aucune édition archivée pour l'instant (PDF, Excel ou impression : chaque édition est archivée)."));
  return c;
}

/* =====================================================================
   FICHE DE CONSOMMATION PAR EXPORT (douane)
   Consommation douanière = quantité réellement exportée × coefficient unitaire figé de la commande.
   ===================================================================== */
function exportsListe(){ return (S.exports || []).slice().sort(function(a, b){ return a.d < b.d ? 1 : a.d > b.d ? -1 : 0; }); }
/* Fiche d'un export validé : la version FIGÉE la plus récente (23/12/2026). Elle garde les coefficients, désignations, unités et
   propriétaires du jour de la validation ; rien n'est recalculé ensuite. Une correction crée une nouvelle version, les anciennes restent. */
function ficheDouaneDonnees(e){ var v = e.st === "fini" ? douVersions(e.id)[0] : null; return v ? Object.assign({}, v.D, {version:v.v, figeLe:v.d}) : ficheDouaneCalcul(e); }
function douVersions(exportId){ return Object.keys(S.scfg || {}).map(function(k){ return S.scfg[k]; }).filter(function(x){ return x && x.type === "douv" && x.cle === exportId; }).sort(function(a, b){ return b.v - a.v; }); }
function douMemes(a, b){ var k = function(D){ return JSON.stringify([D.d, D.lots, D.produits.map(function(p){ return [p.lot, p.lib, p.size, p.q]; }), D.lignes.map(function(x){ return [x.lot, x.lib, x.size, x.ref, x.qe, x.cu, x.q]; }), D.sansCoef || []]); }; return k(a) === k(b); }
/* fige une version ; sans effet si rien n'a changé depuis la dernière */
function douaneFiger(e, motif){
  if (e.st !== "fini") throw new Error("L'export N°" + e.n + " n'est pas encore validé.");
  var vs = douVersions(e.id), D = JSON.parse(JSON.stringify(ficheDouaneCalcul(e))); if (vs.length && douMemes(vs[0].D, D)) return null;
  D.mat = {}; Object.keys(D.tot).forEach(function(r){ D.mat[r] = [artNom(r), propDe(r), artUnite(r)]; });
  var n = vs.length ? vs[0].v + 1 : 1, id = "dou-" + String(e.id).replace(/[.#$\/\[\]]/g, "_") + "-v" + n;
  if (S.scfg[id]) throw new Error("Cette version existe déjà.");
  stkEcrire("scfg", id, {type:"douv", cle:e.id, v:n, n:e.n, motif:motif || "", d:today(), ts:Date.now(), u:utilisateur(), D:D}); return n;
}
/* à la validation d'un export (Suivi › Exports) */
function douaneAValider(e){ try { if (VUE !== "gadh" && stockDispo() && !lectureSeule()) douaneFiger(e, douVersions(e.id).length ? "export modifié puis validé de nouveau" : "validation de l'export"); } catch (x) { console.error(x); } }
function dMat(D, ref, i){ return D.mat && D.mat[ref] ? D.mat[ref][i] : [artNom(ref), propDe(ref), artUnite(ref)][i]; }
function ficheDouaneCalcul(e){
  var prods = {}, ordre = [], cps = {}, lots = {};
  (e.cartons || []).forEach(function(c){ (c.it || []).forEach(function(x){
    var l0 = x[0] ? lineById(x[0]) : null, inf = l0 ? {lot:l0.lot, lib:l0.lib, size:l0.size} : {lot:x[2], lib:x[3], size:x[4]}, q = +x[1] || 0; if (!q || !inf.lib) return;
    var k = inf.lot + "|" + inf.lib + "|" + inf.size; lots[inf.lot] = 1;
    if (!prods[k]){ prods[k] = {lot:inf.lot, lib:inf.lib, size:inf.size, q:0}; ordre.push(k); } prods[k].q += q;
  }); });
  var lignes = [], tot = {}, sansCoef = [];
  ordre.forEach(function(k){ var p = prods[k], cp = cps[p.lot] || (cps[p.lot] = coefsParPiece(p.lot)), m = cp[p.lib + "|" + p.size];
    if (!m){ sansCoef.push(desProduit(p.lib) + " " + p.size); return; }
    Object.keys(m).sort(ordreMat).forEach(function(ref){ var q = r4(p.q * m[ref]); lignes.push({lot:p.lot, lib:p.lib, size:p.size, qe:p.q, ref:ref, cu:m[ref], q:q}); tot[ref] = r4((tot[ref] || 0) + q); });
  });
  arrondirDoc(lignes, tot);
  Object.keys(lots).forEach(function(lot){ var inc = taillesInconnues(lot); ordre.forEach(function(k){ var p = prods[k], t = p.lib + " " + p.size, t2 = desProduit(p.lib) + " " + p.size; if (p.lot === lot && inc.indexOf(t) >= 0 && sansCoef.indexOf(t2) < 0) sansCoef.push(t2); }); });
  return {id:e.id, n:e.n, d:e.d, cl:"PERCKO", dest:(e.dest && (e.dest.nom || e.dest.n)) || e.cl || "", fini:e.st === "fini", lots:Object.keys(lots).sort(), produits:ordre.map(function(k){ return prods[k]; }), lignes:lignes, tot:tot, sansCoef:sansCoef};
}
/* Fiche à signer (31/12/2026) : UNE page, seulement les totaux des tissus, des colles et adhésifs et des packs. Ni fils, ni accessoires,
   ni sac de lavage, ni détail par commande, produit ou taille ; le calcul complet reste dans « Détail du calcul » (usage interne). */
var DOU_FAM = [["tissu", "Tissus"], ["colle", "Colles et adhésifs"], ["pack", "Packs"]];
function douFamille(ref, des){
  var f = (S.mat[ref] || [])[1] || ""; if (f === "Tissu" || /^TIS-/.test(ref)) return "tissu"; if (f === "Colle" || /^ADH-/.test(ref)) return "colle";
  return /^PAC-PACK/.test(ref) || (f === "Packaging" && /^PACK\b/.test(normEnt(des).toUpperCase())) ? "pack" : "";
}
function douResume(D){
  return DOU_FAM.map(function(f){
    var L = Object.keys(D.tot).filter(function(r){ return D.tot[r] > 0 && douFamille(r, dMat(D, r, 0)) === f[0]; }).sort(ordreMat).map(function(r){ return {ref:r, des:dMat(D, r, 0), un:dMat(D, r, 2), q:D.tot[r]}; }), u = {};
    L.forEach(function(x){ u[x.un] = r4((u[x.un] || 0) + x.q); }); return {k:f[0], t:f[1], lignes:L, tot:Object.keys(u).map(function(k){ return {un:k, q:u[k]}; })};
  }).filter(function(x){ return x.lignes.length; });
}
/* destination de l'export : NEOLYS ou ALLOGA */
function douNat(D){ var e = (S.exports || []).filter(function(x){ return x.id === D.id; })[0]; return (e && (e.nat || e.cl)) || D.dest || ""; }
/* exports partis le même jour (NEOLYS d'abord) : une page commune, une colonne par export et le total */
function douMemeJour(e){ var o = function(x){ return x.cl === "NEOLYS" ? 0 : x.cl === "ALLOGA" ? 1 : 2; }; return (S.exports || []).filter(function(x){ return x.d === e.d && (x.id === e.id || (x.cartons || []).some(function(c){ return (c.it || []).length; })); }).sort(function(x, y){ return o(x) - o(y) || x.n - y.n; }); }
/* une fiche (D) ou une page commune ([D, D…]) */
function ficheDouaneGrid(X){
  var L = Array.isArray(X) ? X : [X], n = L.length, multi = n > 1, NC = multi ? 5 + n : 5, last = NC - 1, noms = L.map(function(D){ return "N°" + D.n + " " + douNat(D); }), prov = L.some(function(D){ return !D.fini; });
  var g = {cols:multi ? [31, 5, Math.max(18, 42 - 8 * n), 9].concat(L.map(function(){ return 14; })).concat([13]) : [31, 5, 38, 10, 16], rows:[], merges:[], onePage:true, fixeOri:true, pied:"TEK-TREND · Fiche de consommation · export " + noms.join(" + ")};
  var pieces = function(D){ return D.produits.reduce(function(s, p){ return s + p.q; }, 0); }, np = L.reduce(function(s, D){ return s + pieces(D); }, 0), lots = sortedUnique([].concat.apply([], L.map(function(D){ return D.lots; })));
  var r = enteteDoc(g, "Fiche de consommation · " + (multi ? "Exports " + L.map(douNat).join(" + ") : "Export N°" + L[0].n + " · " + douNat(L[0])), "Date d'exportation : " + dmyL(L[0].d) + " · Client : PERCKO", NC, 1, 13);
  var H = {b:1, bg:"0B2C4D", fg:"FFFFFF", al:"c", bd:"t", wrap:1}, C = {bd:"t", al:"l", wrap:1}, U = {bd:"t", al:"c"}, N = {bd:"t", al:"r"}, S1 = {b:1, bd:"t", al:"c", bg:"E8F0FB", wrap:1}, F1 = {b:1, bd:"t", bg:"BDD7EE", fg:"0B2C4D", al:"l"}, T1 = {b:1, bd:"t", bg:"EEF3F9", al:"l"}, T2 = {b:1, bd:"t", bg:"EEF3F9", al:"r"}, T3 = {b:1, bd:"t", bg:"EEF3F9", al:"c"};
  gset(g, r, 0, "Commande(s) : " + lots.join(", "), {b:1}); gmerge(g, r, 0, r, last); r++;
  gset(g, r, 0, "Quantité exportée : " + (multi ? L.map(function(D, i){ return noms[i] + " : " + fmt(pieces(D), 0); }).join(" · ") + " · total " : "") + fmt(np, 0) + " pièces" + (prov ? " · EXPORT NON VALIDÉ (provisoire)" : !multi && L[0].version ? " · fiche version " + L[0].version + " figée le " + dmyL(L[0].figeLe) : ""), {b:1, fg:prov ? "C00000" : "000000"}); gmerge(g, r, 0, r, last); r += 2;
  gset(g, r, 0, "Référence", H); gset(g, r, 1, "Désignation", H); gmerge(g, r, 1, r, 2); gset(g, r, 3, "Unité", H);
  if (multi) L.forEach(function(D, i){ gset(g, r, 4 + i, noms[i], H); }); gset(g, r, last, multi ? "Total" : "Quantité totale", H); if (multi) g.rows[r].h = 30; r++;
  var R = L.map(douResume), val = function(i, k, ref, un){ var f = R[i].filter(function(x){ return x.k === k; })[0], x = f && (ref ? f.lignes.filter(function(y){ return y.ref === ref; }) : f.tot.filter(function(y){ return y.un === un; }))[0]; return x ? x.q : 0; };
  var poser = function(q, st){ if (multi) q.forEach(function(v, i){ gset(g, r, 4 + i, v || "", st); }); gset(g, r, last, r4(q.reduce(function(s, v){ return s + v; }, 0)), multi ? T2 : st); r++; };
  DOU_FAM.forEach(function(f){
    var vus = {}, un = []; R.forEach(function(Q){ Q.forEach(function(x){ if (x.k !== f[0]) return; x.lignes.forEach(function(y){ vus[y.ref] = vus[y.ref] || y; }); x.tot.forEach(function(y){ if (un.indexOf(y.un) < 0) un.push(y.un); }); }); }); var refs = Object.keys(vus).sort(ordreMat); if (!refs.length) return;
    gset(g, r, 0, f[1], F1); gmerge(g, r, 0, r, last); r++;
    refs.forEach(function(ref){ gset(g, r, 0, ref, C); gset(g, r, 1, vus[ref].des, C); gmerge(g, r, 1, r, 2); if (vus[ref].des.length > g.cols[1] + g.cols[2] - 2) g.rows[r].h = 28; gset(g, r, 3, vus[ref].un, U); poser(L.map(function(D, i){ return val(i, f[0], ref); }), N); });
    un.forEach(function(u){ gset(g, r, 0, "Total " + f[1].toLowerCase(), T1); gmerge(g, r, 0, r, 2); gset(g, r, 3, u, T3); poser(L.map(function(D, i){ return val(i, f[0], "", u); }), T2); });
  });
  var sc = sortedUnique([].concat.apply([], L.map(function(D){ return D.sansCoef || []; })));
  if (sc.length){ gset(g, r, 0, "ATTENTION, matières non comptées (sans nomenclature) : " + sc.join(", "), {b:1, sz:9, fg:"C00000", wrap:1}); gmerge(g, r, 0, r, last); g.rows[r].h = 26; r++; }
  r++; [["Responsable TEK-TREND (nom, signature)", 0, 1], ["Visa du douanier", 2, multi ? 3 : 2], ["Cachet et date", multi ? 4 : 3, last]].forEach(function(x){ gset(g, r, x[1], x[0], S1); gset(g, r + 1, x[1], "", C); if (x[2] > x[1]){ gmerge(g, r, x[1], r, x[2]); gmerge(g, r + 1, x[1], r + 1, x[2]); } });
  g.rows[r].h = 32; g.rows[r + 1].h = 80;
  return g;
}
/* calcul complet, toutes matières, par produit et taille : contrôle interne, pas à signer */
function ficheDouaneDetailGrid(D){
  var g = {cols:[24, 26, 9, 12, 24, 32, 13, 11, 8, 14], rows:[], merges:[], landscape:true, pied:"TEK-TREND · Fiche de consommation · export N°" + D.n};
  var r = enteteDoc(g, "Détail du calcul (interne) · Export N°" + D.n, "Date d'exportation : " + dmyL(D.d) + " · Client : PERCKO" + (D.dest ? " (" + D.dest + ")" : "") + " · Commande(s) : " + D.lots.join(", ") + (D.fini ? (D.version ? " · version " + D.version + " figée le " + dmyL(D.figeLe) : "") : " · EXPORT NON VALIDÉ (provisoire)"), 10);
  var H = {b:1, bg:"0B2C4D", fg:"FFFFFF", al:"c", bd:"t", wrap:1}, T = {b:1, sz:11, fg:"0B2C4D"}, C = {bd:"t"}, N = {bd:"t", al:"r"}, B = {bd:"t", al:"r", b:1};
  gset(g, r, 0, "1. Produits réellement exportés", T); gmerge(g, r, 0, r, 9); r++;
  ["Commande", "Référence produit", "Taille", "Qté exportée"].forEach(function(h, i){ gset(g, r, i, h, H); }); gset(g, r, 4, "Désignation", H); gmerge(g, r, 4, r, 6); r++;
  var tq = 0; D.produits.forEach(function(p){ tq += p.q; gset(g, r, 0, p.lot, C); gset(g, r, 1, refProduit(p.lib, p.size), C); gset(g, r, 2, p.size, C); gset(g, r, 3, p.q, N); gset(g, r, 4, desProduit(p.lib), C); gmerge(g, r, 4, r, 6); r++; });
  gset(g, r, 2, "Total", {b:1, bd:"t"}); gset(g, r, 3, tq, B); r += 2;
  gset(g, r, 0, "2. Matières consommées (quantité exportée × coefficient unitaire)", T); gmerge(g, r, 0, r, 9); r++;
  ["Réf. matière", "Désignation matière"].forEach(function(h, i){ gset(g, r, i, h, H); }); gmerge(g, r, 1, r, 3); ["Propriétaire", "Unité", "Quantité totale"].forEach(function(h, i){ gset(g, r, 4 + i, h, H); }); r++;
  Object.keys(D.tot).sort(ordreMat).forEach(function(ref){ gset(g, r, 0, ref, C); gset(g, r, 1, dMat(D, ref, 0), C); gmerge(g, r, 1, r, 3); gset(g, r, 4, dMat(D, ref, 1), C); gset(g, r, 5, dMat(D, ref, 2), C); gset(g, r, 6, D.tot[ref], B); r++; });
  r++; gset(g, r, 0, "3. Détail du calcul", T); gmerge(g, r, 0, r, 9); r++;
  ["Commande", "Produit", "Taille", "Qté exportée", "Réf. matière", "Désignation matière", "Propriétaire", "Coefficient", "Unité", "Quantité"].forEach(function(h, i){ gset(g, r, i, h, H); }); r++;
  D.lignes.forEach(function(x){ [x.lot, desProduit(x.lib), x.size, x.qe, x.ref, dMat(D, x.ref, 0), dMat(D, x.ref, 1), Math.round(x.cu * 100000) / 100000, dMat(D, x.ref, 2), x.q].forEach(function(v, i){ gset(g, r, i, v, i === 3 || i === 7 || i === 9 ? N : C); }); r++; });
  if ((D.sansCoef || []).length){ r++; gset(g, r, 0, "ATTENTION : sans nomenclature complète (matières non comptées) : " + D.sansCoef.join(", "), {b:1, fg:"C00000", wrap:1}); gmerge(g, r, 0, r, 9); r++; }
  r++; gset(g, r, 0, "Calcul établi exclusivement à partir des coefficients unitaires validés (figés à la validation de chaque commande) et des quantités réellement exportées dans cet export ; les consommations réelles de production ne sont pas utilisées.", {sz:8, fg:"555555", wrap:1}); gmerge(g, r, 0, r, 9); g.rows[r].h = 24; r += 2;
  return g;
}
/* la fiche est sous la liste : on l'amène à l'écran (31/12/2026 : « Ouvrir » semblait ne rien faire) */
function douVoir(id){ var x = document.getElementById(id); if (x) x.scrollIntoView({block:"start"}); }
function douAller(id){ ui.s2Exp = id; render(true); douVoir("dou-fiche"); }
function s2FicheDouane(v){
  var E = exportsListe(), c = carteS2("Fiches de consommation par export (douane)", "doc");
  if (!E.length){ c.appendChild(videS2("Aucun export saisi dans Suivi des commandes › Exports.")); v.appendChild(c); return; }
  var f = ui.s2DF || (ui.s2DF = {}), q = el("input", {type:"search", placeholder:"N° d'export, NEOLYS, ALLOGA ou commande", value:f.q || ""});
  q.addEventListener("change", function(){ f.q = q.value; render(true); });
  var du = el("input", {type:"date", value:f.du || ""}), au = el("input", {type:"date", value:f.au || ""});
  du.addEventListener("change", function(){ f.du = du.value; render(true); }); au.addEventListener("change", function(){ f.au = au.value; render(true); });
  c.appendChild(el("div", {class:"s2-filtres"}, el("label", {class:"s2-rech"}, q), du, au));
  var t = normEnt(f.q || "");
  var L = E.filter(function(e){ if (f.du && e.d < f.du) return false; if (f.au && e.d > f.au) return false; if (!t) return true; var D0 = ficheDouaneDonnees(e); return normEnt("n" + e.n + " " + e.n + " " + (e.nat || e.cl || "") + " " + D0.lots.join(" ")).indexOf(t) >= 0; });
  var sel0 = ui.s2Exp && E.some(function(e){ return e.id === ui.s2Exp; }) ? ui.s2Exp : (L[0] || E[0]).id;
  c.appendChild(tableS2([["N° export"], ["Destination"], ["Date"], ["Commandes"], ["Pièces", "n"], ["État"], ["Éditions"], [""]], L.map(function(e){
    var D0 = ficheDouaneDonnees(e), np = D0.produits.reduce(function(s, p){ return s + p.q; }, 0), na = stkDocs().filter(function(d){ return d.type === "douane" && d.cle === e.id; }).length;
    return el("tr", {class:e.id === sel0 ? "s2-sel" : "", style:"cursor:pointer", onclick:function(ev){ if (!/^BUTTON$/.test(ev.target.tagName)) douAller(e.id); }}, tdS2("N°" + e.n, "b"), tdS2(e.nat || e.cl || "", "b"), tdS2(dmy(e.d)), tdS2(D0.lots.join(", ")), tdS2(fmt(np, 0), "n"), tdS2(badgeS2(e.st === "fini" ? "Exporté" : "En cours", e.st === "fini" ? "ok" : "warn")), tdS2(na ? na + " archivée(s)" : "—"),
      tdS2(el("button", {class:"btn small sec", text:"Ouvrir", onclick:function(){ douAller(e.id); }})));
  })));
  c.id = "dou-liste"; v.appendChild(c);
  var ex = E.filter(function(e){ return e.id === sel0; })[0], D = ficheDouaneDonnees(ex);
  var d = carteS2("Export N°" + ex.n + " · " + douNat(D), "doc", boutonsDoc("Fiche_douane_export_" + ex.n + "_" + normEnt(douNat(D)).toUpperCase().replace(/ /g, "_"), "Fiche douane", function(){ return ficheDouaneGrid(D); }, function(k){ archiverDoc("douane", ex.id, k, D); }));
  d.id = "dou-fiche"; var vs = douVersions(ex.id), mj = douMemeJour(ex);
  if (mj.length > 1) d.appendChild(el("div", {class:"msg cmd-msg"}, el("span", {text:"Même jour : " + mj.map(function(x){ return "N°" + x.n + " " + (x.nat || x.cl); }).join(" + ") + ". Une page commune, une colonne par export."}), boutonsDoc("Fiche_douane_exports_" + mj.map(function(x){ return x.n; }).join("_"), "Fiche douane", function(){ return ficheDouaneGrid(mj.map(ficheDouaneDonnees)); })));
  if (D.fini && vs.length) d.appendChild(el("p", {class:"s2-info", text:"Version " + D.version + " figée le " + dmy(D.figeLe) + " : les coefficients peuvent changer ensuite, cette fiche ne change plus."}));
  if (D.fini && !vs.length) d.appendChild(el("p", {class:"msg err", text:"Fiche pas encore figée : elle suit encore les coefficients de la commande. Figez-la pour qu'elle ne change plus."}));
  if (D.fini && !lectureSeule()) d.appendChild(el("div", {class:"actions"}, vs.length ? el("button", {class:"btn small sec", text:"Créer une version corrigée…", onclick:function(){
      if (douMemes(vs[0].D, ficheDouaneCalcul(ex))){ toast("Aucune différence avec la version figée : rien à corriger."); return; }
      demanderMotif("Version corrigée de la fiche · export N°" + ex.n, "La fiche est recalculée avec les coefficients actuels de la commande et les quantités de l'export. La version " + vs[0].v + " reste consultable.", function(x){ commit(function(){ douaneFiger(ex, x); }, "Version " + (vs[0].v + 1) + " créée"); }); }}) :
    el("button", {class:"btn small", text:"Figer cette fiche (version 1)", onclick:function(){ commit(function(){ douaneFiger(ex, "figée depuis Gestion de stock"); }, "Fiche figée"); }})));
  d.classList.add("dou-carte"); d.insertBefore(el("p", {class:"s2-info", text:dmy(ex.d) + " · " + D.lots.join(", ") + " · " + fmt(D.produits.reduce(function(s, p){ return s + p.q; }, 0), 0) + " pièces"}), d.children[1] || null);
  if (E.length > 1) d.insertBefore(el("button", {class:"btn small sec", text:"↑ Liste des exports", style:"margin-bottom:8px", onclick:function(){ douVoir("dou-liste"); }}), d.children[1] || null);
  if (!D.fini) d.appendChild(el("p", {class:"msg", text:"Export pas encore validé : la fiche est provisoire (elle se met à jour avec les cartons)."}));
  if (D.sansCoef.length) d.appendChild(el("p", {class:"msg err", text:"Sans nomenclature (non comptés) : " + D.sansCoef.join(", ")}));
  douResume(D).forEach(function(f){ d.appendChild(el("h4", {class:"s2-sous", text:f.t}));
    d.appendChild(tableS2([["Désignation"], ["Quantité", "n"]], f.lignes.map(function(x){ return el("tr", null, tdS2(x.des), tdS2(fmt(x.q, 2) + " " + x.un, "n")); }).concat(f.tot.map(function(x){ return el("tr", {class:"s2-sel"}, tdS2("Total " + f.t.toLowerCase(), "b"), tdS2(fmt(x.q, 2) + " " + x.un, "n b")); })))); });
  d.appendChild(el("div", {class:"actions"}, el("button", {class:"btn small sec", text:"Détail du calcul (Excel, interne)", onclick:function(){ exporterDoc("Detail_calcul_export_" + ex.n, "Détail du calcul", ficheDouaneDetailGrid(D)).then(function(x){ x.xlsx(); }).catch(function(e){ toast(e.message); }); }})));
  d.appendChild(el("p", {class:"mut s2-note", text:"Quantité exportée × coefficient unitaire figé de chaque commande. Un export partiel ne compte que ses propres cartons : les exports suivants de la même commande comptent les leurs, sans double comptage."}));
  v.appendChild(d);
  if (vs.length){ var cv = carteS2("Versions de la fiche · export N°" + ex.n, "horloge"); cv.appendChild(tableS2([["Version"], ["Figée le"], ["Par"], ["Motif"], [""]], vs.map(function(x){ return el("tr", null, tdS2("Version " + x.v, "b"), tdS2(dmy(x.d)), tdS2(x.u || ""), tdS2(x.motif || ""), tdS2(boutonsDoc("Fiche_douane_export_" + ex.n + "_v" + x.v, "Fiche douane", function(){ return ficheDouaneGrid(Object.assign({}, x.D, {version:x.v, figeLe:x.d})); }))); }))); v.appendChild(cv); }
  v.appendChild(archivesDoc("douane", ex.id, function(D2){ return ficheDouaneGrid(D2); }, "Fiche_douane_export_" + ex.n));
}
