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
function nbXls(v){ if (typeof v === "number") return v; var t = String(v == null ? "" : v).replace(/\s/g, "").replace(",", "."); if (t === "") return null; var x = parseFloat(t); return isNaN(x) ? NaN : x; }
function stkDocs(){ var o = []; Object.keys(S.scfg || {}).forEach(function(k){ var d = S.scfg[k]; if (d && d.type && k !== "cfg") o.push(Object.assign({id:k}, d)); }); return o.sort(function(a, b){ return (b.ts || 0) - (a.ts || 0); }); }
var LOGO_TEK_JPG = null;
function logoTekJpg(){
  if (LOGO_TEK_JPG) return Promise.resolve(LOGO_TEK_JPG);
  try { return fetch("./logo-tek.jpg").then(function(r){ if (!r.ok) throw new Error(); return r.arrayBuffer(); }).then(function(b){ LOGO_TEK_JPG = new Uint8Array(b); return LOGO_TEK_JPG; }).catch(function(){ return null; }); }
  catch (e) { return Promise.resolve(null); }
}
/* en-tête TEK-TREND des documents (logo à gauche, titre, sous-titre) ; renvoie la ligne suivante */
function enteteDoc(g, titre, sous, nc){
  gset(g, 0, 0, "", {}); g.rows[0].h = 46;
  gset(g, 0, 2, titre, {b:1, sz:15, fg:"0B2C4D"}); gmerge(g, 0, 2, 0, nc - 1);
  gset(g, 1, 2, sous, {sz:10, fg:"333333"}); gmerge(g, 1, 2, 1, nc - 1);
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
  var idx = best.idx, lignes = [], vus = {}, cb = {};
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
      else if (L.pr !== propDe(L.ref)){ L.avert = true; L.msgs.push("propriétaire différent de celui de la fiche (" + propDe(L.ref) + ")"); }
      if (L.des && normEnt(L.des) !== normEnt(m[0])) { L.avert = true; L.msgs.push("désignation différente de la fiche (« " + m[0] + " »)"); }
      var cle = [L.ref, L.pr, normEnt(L.emp), normEnt(L.lotN)].join("|");
      if (vus[cle]){ L.ok = false; L.msgs.push("doublon de la ligne " + vus[cle]); } else vus[cle] = n;
    }
    if (L.ok && q === 0){ L.avert = true; L.msgs.push("quantité 0 : rien ne sera importé"); }
    L.statut = !L.ok ? "erreur" : L.avert ? "avert" : "ok";
    lignes.push(L);
  });
  return {lignes:lignes, feuille:best.sh.name};
}
/* écriture : une entrée « Stock initial » par ligne valide (quantité > 0) ; jeton = numéro d'import */
function importerStockInitial(A, nomFichier, jeton){
  var ok = A.lignes.filter(function(l){ return l.ok && l.q > 0; });
  if (!ok.length) throw new Error("Aucune ligne à importer.");
  if (S.scfg["imp-" + jeton]) throw new Error("Cet import est déjà enregistré.");
  var n = 0, d = today(), h = new Date().toTimeString().slice(0, 5);
  ok.forEach(function(l, i){
    var id = "INIT-" + jeton + "-" + i; if (S.mv[id]) return;
    var rec = {id:id, d:d, h:h, t:"E", st:"init", ref:l.ref, q:r2(l.q), pr:l.pr, emp:l.emp, com:[l.lotN ? "lot " + l.lotN : "", l.com].filter(Boolean).join(" · "), doc:"Import " + nomFichier, motif:"stock initial", u:utilisateur(), ts:Date.now()};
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
  var A = I.A, nb = function(st){ return A.lignes.filter(function(l){ return l.statut === st; }).length; }, aImp = A.lignes.filter(function(l){ return l.ok && l.q > 0; });
  var p = carteS2("Aperçu · " + I.nom + " (feuille « " + A.feuille + " »)", "ok");
  p.appendChild(el("div", {class:"s2-etat s2-etat4"}, [[aImp.length, "à importer", "ok"], [nb("avert"), "avec avertissement", "warn"], [nb("erreur"), "en erreur (non importées)", "bad"], [nb("vide"), "sans quantité (ignorées)", "info"]].map(function(x){ return el("div", {class:"s2-etat-c " + x[2]}, el("b", {text:String(x[0])}), el("span", {text:x[1]})); })));
  var f = ui.s2ImpF || "", sf = sel([["", "Toutes les lignes"], ["erreur", "Erreurs"], ["avert", "Avertissements"], ["ok", "Correctes"], ["vide", "Sans quantité"]], f);
  sf.addEventListener("change", function(){ ui.s2ImpF = sf.value; render(true); }); p.appendChild(el("div", {class:"s2-filtres"}, sf));
  var L = A.lignes.filter(function(l){ return !f || l.statut === f; });
  p.appendChild(tableS2([["Ligne", "n"], ["Code"], ["Article GTM"], ["Propriétaire"], ["Unité"], ["Quantité", "n"], ["Emplacement"], ["Lot"], ["Contrôle"]], L.slice(0, 500).map(function(l){
    var st = l.statut === "ok" ? badgeS2("OK", "ok") : l.statut === "avert" ? badgeS2("Avertissement", "warn") : l.statut === "vide" ? badgeS2("Ignorée", "gris") : badgeS2("Erreur", "bad");
    return el("tr", {class:l.statut === "erreur" ? "s2-alerte" : ""}, tdS2(String(l.n), "n"), tdS2(l.code, "code"), tdS2(l.ref ? artNom(l.ref) : "—"), tdS2(l.pr ? propBadge(l.pr) : "—"), tdS2(l.u || (l.ref ? artUnite(l.ref) : "")),
      tdS2(l.q === null ? "—" : isNaN(l.q) ? "?" : l.ref ? qS2(l.ref, l.q) : fmt(l.q, 2), "n"), tdS2(l.emp), tdS2(l.lotN), tdS2(el("span", null, st, l.msgs.length ? el("small", {text:l.msgs.join(" · ")}) : null)));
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
