/* =====================================================================
   COMPLÉMENTS DE COMMANDE (12/12/2026)
   Un complément = des pièces en plus sur une commande en cours (non clôturée), que l'utilisateur rattache
   au lot de son choix. Ses quantités s'ajoutent toutes seules à la commande (suivi, coupe, exports, facture :
   une seule commande) et la consommation de toute la commande se recalcule. Le complément garde sa propre
   fiche de consommation (ses pièces seules), à côté de la fiche de la commande complète.
   Saisie : fichier Excel au format de la commande (le LOT du fichier n'est pas lu : c'est le lot choisi)
   ou saisie directe des pièces en plus. Données : S.lots[lot].cpls = [{n, d, q:[{client, lib, size, q, model}]}].
   Aucune donnée réelle dans ce fichier.
   ===================================================================== */
(function(){
"use strict";
function jour(){ return today(); }
function cpls(lot){ return ((S.lots[lot] || {}).cpls || []); }
function lotsOuverts(){ return typeof lotsActifs === "function" ? lotsActifs() : []; }
function anneeLot(lot){ var l = S.lines.filter(function(x){ return x.lot === lot; })[0]; return (l && l.year) || ((typeof lotMonth === "function" ? lotMonth(lot) : null) || {}).y || 0; }
function total(c){ return c.q.reduce(function(s, x){ return s + (+x.q || 0); }, 0); }

/* ajoute les pièces du complément à la commande (setLine : journal des modifications, coupe rouverte pour ces pièces) */
function ajouter(lot, q, d){
  var L = S.lots[lot]; if (!L) throw new Error("Commande " + lot + " introuvable.");
  if (L.closed) throw new Error("La commande " + lot + " est clôturée : choisissez une commande en cours.");
  q = (q || []).filter(function(x){ return +x.q > 0; });
  if (!q.length) throw new Error("Aucune pièce dans ce complément.");
  var an = anneeLot(lot);
  q.forEach(function(x){
    var l = findLine(lot, x.client, x.lib, normSize(x.size));
    setLine(lot, an, x.client, x.lib, x.size, (l ? l.qty : 0) + (+x.q));
    var l2 = findLine(lot, x.client, x.lib, normSize(x.size)); if (l2 && !l2.model) l2.model = modelOf(x.lib) || x.model || "";
  });
  var n = cpls(lot).reduce(function(m, c){ return Math.max(m, c.n); }, 0) + 1;
  (L.cpls = L.cpls || []).push({n:n, d:d || today(), q:q.map(function(x){ return {client:x.client, lib:x.lib, size:normSize(x.size), q:+x.q, model:x.model || ""}; })});
  return n;
}
/* retirer un complément : ses pièces sont retirées de la commande (impossible si la commande n'en a plus assez) */
function retirer(lot, n){
  var L = S.lots[lot], c = cpls(lot).filter(function(x){ return x.n === n; })[0]; if (!c) return;
  c.q.forEach(function(x){ var l = findLine(lot, x.client, x.lib, x.size), q = l ? l.qty : 0;
    if (q < x.q) throw new Error(x.lib + " " + x.size + " " + x.client + " : la commande n'a plus que " + q + " pièce(s), le complément en ajoutait " + x.q + ".");
    setLine(lot, anneeLot(lot), x.client, x.lib, x.size, q - x.q); });
  L.cpls = L.cpls.filter(function(x){ return x.n !== n; });
}
/* documents du complément : même calcul que la commande, avec les seules pièces du complément (théorique ;
   le réel — sorties du magasin — reste sur la fiche de toute la commande) */
function sousComplement(lot, n, fn){
  var c = cpls(lot).filter(function(x){ return x.n === n; })[0]; if (!c) throw new Error("Complément introuvable.");
  var garde = S.lines, sd = window.stockDispo, autres = S.lines.filter(function(l){ return l.lot !== lot; }), lignes = [];
  c.q.forEach(function(x){ var l = findLine(lot, x.client, x.lib, x.size) || {id:"cpl" + n + lignes.length, lot:lot, year:anneeLot(lot), client:x.client, model:modelOf(x.lib) || x.model, lib:x.lib, size:x.size};
    lignes.push(Object.assign({}, l, {qty:x.q, cc:0})); });
  S.lines = autres.concat(lignes); window.stockDispo = function(){ return false; };
  try { return fn(); } finally { S.lines = garde; window.stockDispo = sd; }
}
function titre(lot, c){ return "Complément N°" + c.n + " du " + dmyL(c.d) + " · " + fmt(total(c)) + " pièces"; }
function ficheConsoGrid(lot, n){
  var c = cpls(lot).filter(function(x){ return x.n === n; })[0];
  var g = sousComplement(lot, n, function(){ return ficheCommandeGrid(lot); });
  try { g.rows[0].cells[2].v = "Consommation du complément N°" + n + " (" + fmt(total(c)) + " pièces, du " + dmyL(c.d) + ") — la consommation de toute la commande inclut déjà ce complément"; } catch (e){}
  return g;
}
function ficheCoupeGrid(lot, n, centre){ return sousComplement(lot, n, function(){ return ficheGrid(lot, "*", "c", true, centre); }); }
function docs(lot){
  return cpls(lot).map(function(c){
    var centres = sousComplement(lot, c.n, function(){ return typeof ordreParCentre === "function" ? ordreParCentre(lot) : [["PROGES", 1]]; });
    return [{t:"Consommation du complément N°" + c.n, s:titre(lot, c) + " — tissus, colles et accessoires (théorique)", o:"landscape", nom:nomFichier("Consommation_COMPLEMENT" + c.n + "_" + lot + "_" + jour()),
      grilles:function(){ return [{name:"COMPLEMENT " + c.n, grid:ficheConsoGrid(lot, c.n)}]; }}]
      .concat(centres.map(function(x){ return {t:"Fiche de coupe du complément N°" + c.n + " (" + x[0] + ")", s:"Quantités à couper et tissu du complément seul", o:"landscape", nom:nomFichier("Coupe_COMPLEMENT" + c.n + "_" + x[0] + "_" + lot + "_" + jour()),
        grilles:function(){ return [{name:x[0], grid:ficheCoupeGrid(lot, c.n, x[0])}]; }}; }));
  }).reduce(function(a, b){ return a.concat(b); }, []);
}

/* ---------- écran ---------- */
function choixLot(defaut){
  var s = el("select", {class:"cpl-lot"}); lotsOuverts().forEach(function(l){ var o = el("option", {value:l, text:l}); if (l === defaut) o.selected = true; s.appendChild(o); }); return s;
}
function apercu(lot, q, d, apres){
  ui.pend = {modal:true}; var box = sxModal(), tot = q.reduce(function(s, x){ return s + x.q; }, 0), parCl = {};
  q.forEach(function(x){ parCl[x.client] = (parCl[x.client] || 0) + x.q; });
  var sel = choixLot(lot), dt = el("input", {type:"date", value:d || today()});
  box.appendChild(el("div", {class:"sx-cnum", style:"text-align:center", text:"➕ Complément de commande"}));
  box.appendChild(el("p", {class:"mut", text:fmt(tot) + " pièces (" + Object.keys(parCl).map(function(k){ return k + " " + fmt(parCl[k]); }).join(" · ") + ") à ajouter à la commande choisie. Ses quantités s'ajoutent à la commande ; le complément garde sa fiche de consommation."}));
  box.appendChild(el("label", {class:"mut", style:"display:flex;gap:8px;align-items:center;margin:6px 0"}, "Commande (lot) ", sel));
  box.appendChild(el("label", {class:"mut", style:"display:flex;gap:8px;align-items:center;margin:6px 0"}, "Date du complément ", dt));
  var lst = el("div", {class:"cpl-l"}); q.forEach(function(x){ lst.appendChild(el("div", {class:"dl"}, el("span", {text:x.lib + " " + x.size + " · " + x.client}), el("b", {text:"+" + fmt(x.q)}))); });
  box.appendChild(lst);
  box.appendChild(el("button", {class:"sx-go", style:"width:100%", "data-cpl-ok":"1", text:"✔ Ajouter le complément", onclick:function(){
    var n = 0, lt = sel.value; sxClose();
    if (commit(function(){ n = ajouter(lt, q, dt.value); ui.lot = lt; }, "Complément N°" + n + " ajouté")) { toast("Complément ajouté à la commande " + lt + " (+" + fmt(tot) + " pièces)" + (typeof rattacherExports === "function" ? rattacherExports() : "")); if (apres) apres(); }
  }}));
  box.appendChild(el("button", {class:"sx-annul", text:"Annuler", onclick:sxClose}));
}
function importer(file, lot){
  readWorkbook(file).then(function(sheets){
    var L = window.pkImportCommandes.lireClasseur(sheets).filter(function(c){ return c.q.length; });
    if (!L.length){ toast("Aucune quantité trouvée (fichier au format de la commande attendu : LIBELLE, Taille, NEOLYS / ALLOGA)."); return; }
    var q = [], err = []; L.forEach(function(c){ q = q.concat(c.q); c.err.forEach(function(e){ if (!/lot/i.test(e)) err.push(e); }); });
    if (err.length){ toast("Fichier illisible : " + err.slice(0, 3).join(" ; ")); return; }
    apercu(lot, q, today());
  }).catch(function(e){ toast(e.message); });
}
function saisie(lot){
  ui.pend = {modal:true}; var box = sxModal(), ins = [];
  box.appendChild(el("div", {class:"sx-cnum", style:"text-align:center", text:"➕ Saisir un complément · " + lot}));
  box.appendChild(el("p", {class:"mut", text:"Pièces EN PLUS de la commande actuelle, par client et par taille."}));
  var lst = el("div", {class:"cpl-l"});
  S.lines.filter(function(l){ return l.lot === lot; }).sort(function(a, b){ return a.client < b.client ? -1 : a.client > b.client ? 1 : a.lib < b.lib ? -1 : a.lib > b.lib ? 1 : sizeIdx(a.size) - sizeIdx(b.size); }).forEach(function(l){
    var i = el("input", {type:"number", min:"0", step:"1", inputmode:"numeric", style:"width:80px", "data-cpl-in":l.id}); ins.push([l, i]);
    lst.appendChild(el("div", {class:"dl"}, el("span", {text:l.client + " · " + l.lib + " " + l.size + " (" + fmt(l.qty) + ")"}), i)); });
  box.appendChild(lst);
  box.appendChild(el("button", {class:"sx-go", style:"width:100%", text:"Suivant", onclick:function(){
    var q = ins.map(function(y){ return {client:y[0].client, lib:y[0].lib, size:y[0].size, q:Math.max(0, parseInt(y[1].value, 10) || 0), model:y[0].model}; }).filter(function(x){ return x.q > 0; });
    if (!q.length){ toast("Saisissez au moins une quantité."); return; }
    sxClose(); apercu(lot, q, today());
  }}));
  box.appendChild(el("button", {class:"sx-annul", text:"Annuler", onclick:sxClose}));
}
function carte(lot){
  var L = S.lots[lot] || {}, C = cpls(lot);
  var fi = el("input", {type:"file", accept:".xlsx", style:"display:none"});
  fi.addEventListener("change", function(){ if (fi.files.length) importer(fi.files[0], lot); fi.value = ""; });
  var b = el("div", {class:"cpl-carte", style:"margin-top:12px;border-top:1px solid var(--line);padding-top:10px"},
    el("div", {style:"font-weight:700;margin-bottom:4px", text:"➕ Compléments de commande" + (C.length ? " (" + C.length + ")" : "")}),
    el("p", {class:"mut", style:"margin:0 0 6px", text:"Pièces en plus sur une commande en cours : elles s'ajoutent à la commande (la consommation de toute la commande se recalcule) et chaque complément a sa fiche de consommation dans Documents."}));
  C.forEach(function(c){
    b.appendChild(el("div", {class:"dl", "data-cpl":c.n}, el("span", {text:titre(lot, c)}),
      el("span", {style:"display:flex;gap:6px"},
        el("button", {class:"btn small sec", text:"📄 Consommation", onclick:function(){ imprimerDoc(pkExports.grlCss() + pkExports.grilleHtml(ficheConsoGrid(lot, c.n)), "A4 landscape", "8mm", nomFichier("Consommation_COMPLEMENT" + c.n + "_" + lot)); }}),
        L.closed ? null : confirmBtn("Retirer", "sec", function(){ commit(function(){ retirer(lot, c.n); }, "Complément N°" + c.n + " retiré"); }))));
  });
  if (!L.closed) b.appendChild(el("div", {class:"actions"},
    el("button", {class:"btn", "data-cpl-import":"1", text:"📤 Importer un complément (Excel)", onclick:function(){ fi.click(); }}),
    el("button", {class:"btn sec", "data-cpl-saisie":"1", text:"✍️ Saisir un complément", onclick:function(){ saisie(lot); }}), fi));
  return b;
}
window.pkComplements = {importer:importer, ajouter:ajouter, retirer:retirer, carte:carte, docs:docs, ficheConsoGrid:ficheConsoGrid, ficheCoupeGrid:ficheCoupeGrid, apercu:apercu, liste:cpls};
})();
