/* =====================================================================
   SUIVI PERCKO — ONGLET « DOCUMENTS »
   ---------------------------------------------------------------------
   Tous les documents de la commande choisie, au même endroit, chacun avec :
   👁 Aperçu (vue à imprimer depuis le navigateur), 📕 PDF, 📗 Excel.
   Format A4, pleine page, en portrait ou en paysage selon le document.
   Groupes : commande, fiches de consommation, suivi, exports de la commande, stock.
   Vue GADH : fiche d'assemblage, rapport et pilotage seulement.
   Les documents eux-mêmes sont fabriqués par les autres modules (mêmes fichiers
   qu'ailleurs dans l'application) ; cet onglet ne fait que les rassembler.
   Chargé avant le script principal du suivi : n'utilise ses fonctions qu'à l'affichage.
   ===================================================================== */
(function(){
'use strict';
var CSS = [
  '.dc-head{display:flex;flex-wrap:wrap;gap:8px 16px;align-items:center;justify-content:space-between}',
  '.dc-grp{margin:0 0 14px}.dc-grp h2{display:flex;align-items:center;gap:8px;margin:0 0 8px}.dc-grp h2 small{font-size:12.5px;color:var(--mut);font-weight:600}',
  '.dc-l{display:grid;gap:8px}',
  '.dc-d{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px 12px;border:1px solid var(--line);border-radius:12px;padding:10px 12px;background:var(--card)}',
  '.dc-n{font-size:15.5px;font-weight:800}.dc-s{font-size:12.5px;color:var(--mut)}.dc-f{display:inline-block;margin-left:6px;font-size:11px;font-weight:800;color:#1d4f91;background:#e7f1ff;border-radius:99px;padding:1px 8px;vertical-align:middle}',
  '.dc-b{display:flex;flex-wrap:wrap;gap:6px}',
  '.dc-o{display:inline-flex;border:1px solid var(--line);border-radius:10px;overflow:hidden;margin-right:4px}.dc-o button{border:0;background:var(--card);color:var(--ink);font:inherit;font-size:13px;font-weight:700;padding:6px 10px;min-height:36px;cursor:pointer}.dc-o button.on{background:#1d4f91;color:#fff}'
].join('\n');
function poserCss(){ if (document.getElementById('dc-css')) return; var st = document.createElement('style'); st.id = 'dc-css'; st.textContent = CSS; document.head.appendChild(st); }
function X(){ return window.pkExports || {}; }
function jour(){ return today().replace(/-/g, ""); }

/* ---------- orientation choisie par document (retenue sur l'appareil) ---------- */
function oriChoisie(d){ try { var o = JSON.parse(localStorage.getItem("pk_doc_ori") || "{}")[d.t]; return o === "portrait" || o === "landscape" ? o : ""; } catch (e) { return ""; } }
function choisirOri(d, o){ try { var x = JSON.parse(localStorage.getItem("pk_doc_ori") || "{}"); x[d.t] = o; localStorage.setItem("pk_doc_ori", JSON.stringify(x)); } catch (e) {} }
function ori(d){ return oriChoisie(d) || d.o; }
/* ---------- actions communes ---------- */
/* d = {t, s, o:"portrait"|"landscape", nom, grilles:function → [{name, grid}], apercu?, pdf?, excel?} */
function apercu(d){
  if (d.apercu) return d.apercu();
  var gs = d.grilles(); if (!gs.length){ toast(d.vide || "Rien à afficher."); return; }
  /* chaque fiche sur une page A4 : orientation choisie, sinon celle du document (une fiche longue passe en portrait) */
  var ch = oriChoisie(d);
  gs.forEach(function(x){ x.grid.landscape = ori(d) === "landscape"; if (ch) x.grid.fixeOri = true; });
  var o = oriUnePage(gs[0].grid); gs.forEach(function(x){ x.grid.landscape = o === "landscape"; });
  var h = X().GRL_CSS + gs.map(function(x, i){ return '<div' + (i ? ' class="grl-saut"' : '') + '>' + X().grilleHtml(x.grid) + '</div>'; }).join("");
  imprimerDoc(h, "A4 " + o, "10mm", d.nom);
}
function pdf(d){
  if (d.pdf) return d.pdf();
  var gs = d.grilles(); if (!gs.length){ toast(d.vide || "Rien à exporter."); return; }
  var ch = oriChoisie(d);
  saveFile(d.nom + ".pdf", pdfBuild(gs.map(function(x){ x.grid.plein = true; x.grid.landscape = ori(d) === "landscape"; if (ch) x.grid.fixeOri = true; return x.grid; })));
}
function excel(d){
  if (d.excel) return d.excel();
  var gs = d.grilles(); if (!gs.length){ toast(d.vide || "Rien à exporter."); return; }
  var ch = oriChoisie(d);
  saveFile(d.nom + ".xlsx", xlsxBuild(gs.map(function(x, i){ x.grid.landscape = ori(d) === "landscape"; if (ch) x.grid.fixeOri = true; var f = {name:x.name, grid:x.grid, first:i === 0}; if (x.image){ f.image = x.image; f.anchors = x.anchors; } return f; })));
}

/* ---------- liste des documents ---------- */
function groupes(lot){
  var G = VUE === "gadh", out = [];
  var lignes = S.lines.filter(function(l){ return l.lot === lot; }), annee = (lignes[0] || {}).year || "";
  var clients = sortedUnique(lignes.map(function(l){ return l.client; }));
  if (!G){
    out.push({t:"📋 Commande", docs:[
      {t:"Fiche de commande", s:"Comme la commande initiale : Model, LIBELLE, Taille, " + (clients.length ? clients.join(", ") + ", " : "") + "Total — une seule page", o:"portrait", nom:nomFichier("Commande_" + lot),
        grilles:function(){ return [{name:"COMMANDE " + lot, grid:commandeGrid(lot, annee, "*")}]; }},
      {t:"État de commande", s:"Au format de la commande : par client, total, exporté (une colonne par export), reste — une seule page", o:"portrait", nom:nomFichier("Etat_commande_" + lot + "_" + jour()),
        grilles:function(){ return X().etatCommandeGrid ? [{name:"Etat " + lot, grid:X().etatCommandeGrid(null, lot)}] : []; }}
    ]});
    out.push({t:"🧵 Fiches de consommation", docs:[
/* une fiche de coupe par centre de coupe présent dans la commande (PROGES, MMGT, TEK-TREND) */
    ].concat((typeof ordreParCentre === "function" ? ordreParCentre(lot) : [["PROGES", 1]]).map(function(x){ var c = x[0];
      return {t:"Fiche de coupe (" + c + ")", s:"Quantités à couper et consommation de tissu" + (c === "TEK-TREND" ? " — coupe interne" : ""), o:"landscape", nom:nomFichier("Consommation_" + c + "_" + lot + "_" + jour()),
        grilles:function(){ return [{name:c, grid:ficheGrid(lot, "*", "c", true, c)}]; }}; })).concat([
    ]).concat(lignes.some(function(l){ return typeof estExo === "function" && estExo(l); }) ? [   /* exosquelette seulement (pas les brassières, 15/12/2026) */
      {t:"Fiche de consommation exosquelette", s:"Matières par pièce, besoin de la commande, sorties du magasin, cartons de 6 pièces", o:"landscape", nom:nomFichier("Consommation_EXOSQUELETTE_" + lot + "_" + jour()),
        grilles:function(){ return [{name:"EXOSQUELETTE", grid:ficheExoGrid(lot)}]; }}] : []).concat(lignes.some(function(l){ return typeof estBra === "function" && estBra(l); }) ? [
      {t:"Fiche de consommation brassière", s:"Consommation unitaire par modèle et taille (agrafes, coques…), tissu 0,6 m par pièce, besoin de la commande", o:"landscape", nom:nomFichier("Consommation_BRASSIERE_" + lot + "_" + jour()),
        grilles:function(){ return [{name:"BRASSIERE", grid:ficheBraGrid(lot)}]; }}] : []).concat(lignes.some(function(l){ return !(typeof horsGadh === "function" && horsGadh(l)); }) ? [
      {t:"Fiche d'assemblage (GADH)", s:"Quantités et tissus pour l'assemblage", o:"landscape", nom:nomFichier("Consommation_GADH_" + lot + "_" + jour()),
        grilles:function(){ return [{name:"GADH", grid:ficheGrid(lot, "*", "a", true)}]; }}] : []).concat([
      {t:"Consommation de toute la commande", s:"Tissus, colles et accessoires : théorique et réel" + (window.pkComplements && pkComplements.liste(lot).length ? " — compléments compris" : ""), o:"landscape", nom:nomFichier("Consommation_COMMANDE_" + lot + "_" + jour()),
        grilles:function(){ return [{name:"COMMANDE", grid:ficheCommandeGrid(lot)}]; }}
    ]).concat(window.pkComplements ? pkComplements.docs(lot) : [])});   /* une fiche par complément (12/12/2026) */
  } else {
    out.push({t:"🧵 Fiche", docs:[
      {t:"Fiche d'assemblage (GADH)", s:"Quantités et tissus pour l'assemblage", o:"landscape", nom:nomFichier("Consommation_GADH_" + lot + "_" + jour()),
        grilles:function(){ return [{name:"GADH", grid:ficheGrid(lot, "*", "a", true)}]; }}
    ]});
  }
  var P = window.pkPilotage;
  out.push({t:"📈 Suivi", docs:[
    {t:"Rapport de commande", s:"Avancement par étape, puis étapes, dates et non-conformités", o:"landscape", nom:nomFichier("Rapport_" + lot + "_" + jour()),
      grilles:function(){ return fluxSheets(lot); }},
    P && P.docPilotage ? {t:"Pilotage de la commande", s:"Tableau par modèle et taille, sous-totaux, total, récapitulatif", o:"landscape", nom:"",
      apercu:function(){ P.docPilotage(lot, "print", ori(this)); }, pdf:function(){ P.docPilotage(lot, "pdf", ori(this)); }, excel:function(){ P.docPilotage(lot, "xlsx", ori(this)); }} : null
  ].filter(Boolean)});
  /* exports qui contiennent cette commande */
  if (!G && X().imprimerX){
    var exs = (S.exports || []).filter(function(e){ return e.cartons.some(function(c){ return c.it.some(function(y){ var l = y[0] ? lineById(y[0]) : null; return (l ? l.lot : y[2]) === lot; }); }); })
      .sort(function(a, b){ return a.d < b.d ? -1 : a.d > b.d ? 1 : a.n - b.n; });
    exs.forEach(function(e){
      var titre = "🚚 Export N°" + e.n + " du " + dmyL(e.d) + " · " + (e.nat || e.cl) + (e.st === "fini" ? " · expédié" : " · en cours");
      function d(quoi, t, s, o){ return {t:t, s:s, o:o, sansOri:quoi === "fiches", fiches:quoi === "fiches", apercu:function(){ X().imprimerX(e, quoi, quoi === "fiches" ? null : ori(this)); }, pdf:function(){ X().pdfDoc(e, quoi, quoi === "fiches" ? null : ori(this)); }, excel:function(){ X().excelDoc(e, quoi, quoi === "fiches" ? null : ori(this)); }}; }
      out.push({t:titre, docs:[
        d("fiches", "Fiches cartons", "Une fiche par carton, avec le logo", "landscape"),
        d("colis", "Liste de colisage", "Commande de chaque ligne, total, nombre de colis, poids", "landscape"),
        d("total", "Liste total", "Au format de la commande, une page par commande, récapitulatif", "portrait"),
        d("etat", "État des commandes", "Au format de la commande : par client, total, exporté, reste", "portrait")
      ].concat(X().factureGrid && typeof HOST !== "undefined" && HOST && HOST.apercuFacture ? [{t:"Facture", o:"portrait", vide:"Aucune pièce à facturer dans cet export.",
        s:e.st === "fini" ? "Facture de l'export, au prix du tarif" : "Disponible avant la validation de l'export : calculée depuis les cartons, ou la facture préparée si elle existe",
        nom:X().titreFichier ? X().titreFichier(e, "Facture") : nomFichier("Facture_export_" + e.n),
        /* aperçu et PDF : au modèle papier TEK-TREND (identique à la facture imprimée) ; Excel : le même contenu en tableau */
        sansOri:true,
        apercu:function(){ if (HOST.apercuFactureModele) HOST.apercuFactureModele(X().demandeFacture(e), ""); },
        pdf:function(){ if (HOST.apercuFactureModele) HOST.apercuFactureModele(X().demandeFacture(e), "pdf"); },
        grilles:function(){ var g = X().factureGrid(e); return g ? [{name:"Facture", grid:g}] : []; },
        plus:{t:"✏️ Modifier", titre:"Ouvre la facture dans Facturation pour la modifier ou l'émettre", fn:function(){ X().facturerExport(e); }}}] : [])});
    });
  }
  if (!G){
    out.push({t:"📦 Stock", stock:true, docs:[
      {t:"État de stock PERCKO", s:"Articles PERCKO et articles visibles par le client, par famille", o:"portrait", vide:"Aucun article à inclure (voir Stock › Affectation).", nom:nomFichier("Etat_stock_PERCKO_" + jour()),
        grilles:function(){ var g = ficheClientGridUnique(etatStock(), true); return g ? [{name:"État PERCKO", grid:g}] : []; }},
      {t:"Fiche de stock TEK-TREND", s:"Tous les articles, par famille", o:"landscape", nom:nomFichier("Fiche_stock_TEK-TREND_" + jour()),
        grilles:function(){ return fichesStock(etatStock()).map(function(x){ return {name:FAM_PLUR[x.f] || x.f, grid:x.grid}; }); }}
    ]});
  }
  return out;
}

/* ---------- vue ---------- */
window.vDocuments = function(v){
  poserCss();
  var lot = ui.lot;
  v.appendChild(el("div", {class:"card"}, el("div", {class:"dc-head"},
    el("div", null, el("h2", {style:"margin:0", text:"📄 Documents" + (lot ? " — commande " + lot : "")}),
      el("div", {class:"mut", text:"Tous les documents au même endroit : 👁 Aperçu (pour imprimer), 📕 PDF ou 📗 Excel. Format A4, chaque fiche sur une seule page (une fiche très longue passe en portrait pour rester lisible)."})))));
  var avecLot = !!lot && S.lines.some(function(l){ return l.lot === lot; });
  if (!avecLot) v.appendChild(el("div", {class:"card"}, el("p", {class:"mut", text:"Choisissez une commande (lot) en haut de l'écran pour ses documents."})));
  groupes(lot).filter(function(g){ return avecLot || g.stock; }).forEach(function(g){
    if (!g.docs.length) return;
    var c = el("div", {class:"card dc-grp"}, el("h2", null, g.t)), l = el("div", {class:"dc-l"});
    g.docs.forEach(function(d){
      l.appendChild(el("div", {class:"dc-d", "data-doc":d.t},
        el("div", null, el("div", {class:"dc-n"}, d.t, el("span", {class:"dc-f", text:d.fiches && typeof etqChoix === "function" ? "A4 " + (etqChoix().ori === "landscape" ? "paysage" : "portrait") + " · " + etqChoix().n + " par feuille" : "A4 " + (ori(d) === "landscape" ? "paysage" : "portrait")})), el("div", {class:"dc-s", text:d.s}),
          d.fiches && typeof etqChoixUI === "function" ? etqChoixUI() : null),
        el("div", {class:"dc-b"},
          d.sansOri ? null : el("div", {class:"dc-o", role:"group", "aria-label":"Orientation de l'impression"},
            [["portrait", "▯ Portrait"], ["landscape", "▭ Paysage"]].map(function(o){ return el("button", {type:"button", class:ori(d) === o[0] ? "on" : "", "data-ori":o[0], "aria-pressed":String(ori(d) === o[0]), text:o[1], onclick:function(){ choisirOri(d, o[0]); render(true); }}); })),
          el("button", {class:"btn small", text:"👁 Aperçu", onclick:function(){ try { apercu(d); } catch (e) { toast(e.message); } }}),
          el("button", {class:"btn small sec", text:"📕 PDF", onclick:function(){ try { pdf(d); } catch (e) { toast(e.message); } }}),
          el("button", {class:"btn small sec", text:"📗 Excel", onclick:function(){ try { excel(d); } catch (e) { toast(e.message); } }}),
          d.plus ? el("button", {class:"btn small sec", "data-plus":"1", text:d.plus.t, title:d.plus.titre || "", onclick:function(){ try { d.plus.fn(); } catch (e) { toast(e.message); } }}) : null)));
    });
    c.appendChild(l); v.appendChild(c);
  });
};
window.pkDocuments = {groupes:groupes};
})();
