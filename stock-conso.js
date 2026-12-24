/* =====================================================================
   GESTION DE STOCK TEK-TREND — ARTICLES ET CONSOMMATION PAR MODÈLE (24/12/2026)
   Une seule vue de ce que consomme une pièce de chaque modèle : tissus (nomenclature de coupe) et matières (nomenclature des
   matières), pour les sous-vêtements, les brassières et l'exosquelette. Corrigée dans Excel puis renvoyée en une fois.
   - une feuille par famille, une ligne par article et par étape ; une ligne effacée retire l'article du modèle ;
   - un modèle qui contient une erreur n'est pas repris du tout : il garde sa consommation d'avant ;
   - les commandes déjà validées gardent leurs coefficients figés, sauf celles gérées en stock et sans aucune sortie ;
   - chaque import peut être restauré.
   ===================================================================== */
var CONSO_COLS = ["Modèle", "Référence", "Article", "Unité", "Étape", "Rôle", "Toutes les tailles"];
var CONSO_FAM = [["sv", "Sous-vêtements"], ["bra", "Brassières"], ["exo", "Exosquelettes"]];
var CONSO_ROLES = {t1:"Tissu principal", t2:"Tissu 2", mat:""};
function consoFam(lib){ return estExo(lib) ? "exo" : estBra(lib) ? "bra" : "sv"; }
function consoLibs(f){ var o = libOrder(); return libList().filter(function(l){ return !f || consoFam(l.model + " " + l.lib) === f; }).sort(function(a, b){ return (o[a.lib] || 0) - (o[b.lib] || 0); }); }
function consoTailles(lib){ return S.nomen.filter(function(n){ return n.lib === lib; }).map(function(n){ return normSize(n.size); }); }
function r5(x){ return Math.round((+x || 0) * 100000) / 100000; }
function nomTissu(ref){ var m = S.mat[ref] || []; return m[3] || m[0] || ""; }
/* complément de tissu d'une brassière : compté à part tant que la consommation du modèle n'a pas été validée ligne par ligne */
function braReste(lignes, tis){ return lignes.some(function(b){ return b.ref === BRA_TISSU && b.lien === "fix"; }) ? 0 : Math.max(0, r5(BRA_TISSU_PC - tis)); }
/* consommation d'un modèle : [{ref, et, role, q:{taille:quantité}}] */
function consoModele(lib){
  var ns = S.nomen.filter(function(n){ return n.lib === lib; }), hg = ns.length ? horsGadh(ns[0]) : horsGadh(lib), idx = {}, out = [];
  var add = function(ref, et, role, sz, q){ if (!(q > 0) || !ref) return; var k = role + "|" + ref + "|" + et, x = idx[k]; if (!x){ x = idx[k] = {ref:ref, et:et, role:role, q:{}}; out.push(x); } x.q[sz] = r5((x.q[sz] || 0) + q); };
  ns.forEach(function(n){ var z = normSize(n.size); if (!hg){ if (n.t1){ add(refTissu(n.t1), "PROGES", "t1", z, +n.cc); add(refTissu(n.t1), "GADH", "t1", z, +n.ca); } if (n.t2) add(refTissu(n.t2), "GADH", "t2", z, +n.ca2); } if (n.colle) add(REF_COLLE_LEG, "GADH", "mat", z, +n.colle); });
  ns.forEach(function(n){ var z = normSize(n.size), L = bomLignes(lib, z), tis = 0, a = false;
    L.forEach(function(b){ var q = b.lien === "ca" ? (hg ? 0 : +n.ca) : b.lien === "cc" ? +n.cc : b.q; if (estBra(n) && b.ref === BRA_TISSU){ tis += q; a = true; } add(b.ref, hg && b.et === "GADH" ? "CONF" : b.et, "mat", z, q); });
    if (a) add(BRA_TISSU, "AUTRE", "mat", z, braReste(L, tis)); });
  var rg = {t1:0, t2:1, mat:2}, re = {}; etapesSortie().forEach(function(e, i){ re[e[0]] = i; }); re.AUTRE = 1.5;
  var fam = function(r){ return {Tissu:0, Colle:1, Packaging:3}[(S.mat[r] || [])[1]] === undefined ? 2 : {Tissu:0, Colle:1, Packaging:3}[S.mat[r][1]]; };
  return out.map(function(x, i){ x.i = i; return x; }).sort(function(a, b){ return rg[a.role] - rg[b.role] || fam(a.ref) - fam(b.ref) || (re[a.et] || 0) - (re[b.et] || 0) || a.i - b.i; });
}
function consoCle(L){ return JSON.stringify(L.map(function(x){ return x.role + "|" + x.ref + "|" + x.et + "|" + Object.keys(x.q).filter(function(z){ return x.q[z] > 0; }).sort().map(function(z){ return z + "=" + r5(x.q[z]); }).join(","); }).sort()); }
/* la même valeur pour toutes les tailles du modèle, sinon null */
function consoUnique(x, tailles){ var v = x.q[tailles[0]]; return v > 0 && tailles.every(function(z){ return x.q[z] === v; }) ? v : null; }
function consoTxt(x, tailles){ if (!x) return "—"; var v = consoUnique(x, tailles); return (v !== null ? fmt5(v) : tailles.filter(function(z){ return x.q[z] > 0; }).map(function(z){ return z + " " + fmt5(x.q[z]); }).join(" · ")) + " " + artUnite(x.ref); }
function fmt5(v){ return String(r5(v)).replace(".", ","); }
function consoEtape(t){ var n = invNorm(t); return etapesSortie().concat([["AUTRE", etapeNom("AUTRE")]]).filter(function(e){ return invNorm(e[0]) === n || invNorm(e[1]) === n; }).map(function(e){ return e[0]; })[0] || ""; }

/* ---------- export ---------- */
function consoGrid(f){
  var libs = consoLibs(f), tz = []; libs.forEach(function(l){ consoTailles(l.lib).forEach(function(z){ if (tz.indexOf(z) < 0) tz.push(z); }); }); tz.sort(function(a, b){ return sizeIdx(a) - sizeIdx(b); }); if (tz.length < 2) tz = [];
  var rows = [CONSO_COLS.concat(tz)], titres = {}, vides = {};
  libs.forEach(function(l){
    var T = consoTailles(l.lib); titres[rows.length] = 1; rows.push(["■ " + l.lib]);
    consoModele(l.lib).forEach(function(x){ var u = consoUnique(x, T); rows.push([l.lib, x.ref, artNom(x.ref), artUnite(x.ref), etapeNom(x.et), CONSO_ROLES[x.role], u !== null ? u : ""].concat(tz.map(function(z){ return u !== null || !(x.q[z] > 0) ? "" : x.q[z]; }))); });
    for (var i = 0; i < 2; i++){ vides[rows.length] = 1; rows.push([l.lib, "", "", "", "", "", ""].concat(tz.map(function(){ return ""; }))); }   /* lignes libres : ajouter un article */
  });
  var g = grilleSimple(rows, [32, 30, 38, 8, 24, 15, 12].concat(tz.map(function(){ return 8; }))); g.landscape = true; g.sticky = 1;
  g.rows.forEach(function(r, i){
    if (titres[i]) for (var k = 0; k < rows[0].length; k++) r.cells[k] = {v:k ? "" : rows[i][0], st:{sz:11, b:1, bg:"BDD7EE", fg:"0B2C4D"}};
    else if (i) for (k = 0; k < rows[0].length; k++) r.cells[k] = {v:rows[i][k], st:k >= 6 ? {sz:11, b:1, bg:"FFF2CC", bd:"t", al:"c"} : {sz:10, bd:"t", fg:vides[i] ? "9AA5B1" : "000000"}};
  });
  return g;
}
function exportConso(){
  var art0 = [["Référence (à copier)", "Article", "Famille", "Unité"]].concat(Object.keys(S.mat).filter(stkActif).sort(function(a, b){ return artNom(a) < artNom(b) ? -1 : 1; }).map(function(r){ return [r, artNom(r), S.mat[r][1], artUnite(r)]; }));
  saveFile("Consommation_par_modele_" + today().replace(/-/g, "") + ".xlsx", xlsxBuild(CONSO_FAM.filter(function(f){ return consoLibs(f[0]).length; }).map(function(f, i){ return {name:f[1], grid:consoGrid(f[0]), first:!i}; }).concat([{name:"Liste des articles", grid:grilleSimple(art0, [32, 44, 20, 9])}])));
}

/* ---------- lecture du fichier ---------- */
function consoEntete(rows){
  for (var i = 0; i < Math.min(5, rows.length); i++){ var idx = {}, tz = {}; (rows[i] || []).forEach(function(c, k){ var n = invNorm(c), h = CONSO_COLS.filter(function(x){ return invNorm(x) === n; })[0]; if (h) idx[h] = k; else if (cleanTxt(c)) tz[normSize(c)] = k; }); if (idx["Modèle"] !== undefined && idx["Toutes les tailles"] !== undefined && idx["Étape"] !== undefined) return {hi:i, idx:idx, tz:tz}; }
  return null;
}
function estFichierConso(sh){ return (sh || []).some(function(s){ return !!consoEntete(s.rows || []); }); }
function consoAnalyser(sheets, fichier){ exigerChargementOuvert();
  var M = {}, ordre = [], hors = [], parNom = {}, libs = {}; libList().forEach(function(l){ libs[invNorm(l.lib)] = l; });
  Object.keys(S.mat).forEach(function(r){ [S.mat[r][0], S.mat[r][3]].forEach(function(n, i){ if (!n || (i && n === S.mat[r][0])) return; var k = invNorm(n); (parNom[k] = parNom[k] || []).push(r); }); });
  sheets.forEach(function(sh){
    var E = consoEntete(sh.rows || []); if (!E) return; var titre = "";
    sh.rows.slice(E.hi + 1).forEach(function(row, k){
      var c = function(h){ return E.idx[h] === undefined ? "" : cleanTxt(row[E.idx[h]]); }, a = c("Modèle"), ou = sh.name + " ligne " + (E.hi + k + 2);
      if (/^■/.test(a)){ titre = cleanTxt(a.slice(1)); var l0 = libs[invNorm(titre)]; if (l0 && !M[l0.lib]){ M[l0.lib] = {lib:l0.lib, model:l0.model, tailles:consoTailles(l0.lib), lignes:[], err:[], info:[]}; ordre.push(l0.lib); } return; }
      var refT = c("Référence"), des = c("Article"), qs = [E.idx["Toutes les tailles"]].concat(Object.keys(E.tz).map(function(z){ return E.tz[z]; })).some(function(i){ return cleanTxt(row[i]) !== ""; });
      if (!refT && !des && !qs) return;
      var L = libs[invNorm(a || titre)]; if (!L){ hors.push(ou + " : modèle « " + (a || "vide") + " » inconnu"); return; }
      var m = M[L.lib]; if (!m){ m = M[L.lib] = {lib:L.lib, model:L.model, tailles:consoTailles(L.lib), lignes:[], err:[], info:[]}; ordre.push(L.lib); }
      var ko = function(t){ m.err.push(ou + " : " + t); }, ref = refT && Object.keys(S.mat).filter(function(r){ return r.toUpperCase() === refT.toUpperCase(); })[0] || "", pn = des ? parNom[invNorm(des)] || [] : [];
      if (refT && !ref) return ko("référence « " + refT + " » inconnue : chargez d'abord le fichier du stock, ou copiez la référence depuis la feuille « Liste des articles »");
      if (!ref){ if (pn.length !== 1) return ko(des ? "article « " + des + " » " + (pn.length ? "en plusieurs exemplaires : mettez la référence" : "introuvable : chargez d'abord le fichier du stock") : "article manquant"); ref = pn[0]; }
      else if (pn.length && pn.indexOf(ref) < 0) return ko("la référence " + ref + " est « " + artNom(ref) + " », pas « " + des + " » : corrigez la référence");
      if (!stkActif(ref)) return ko("« " + artNom(ref) + " » est masqué dans les articles");
      if (c("Unité") && invUnite(c("Unité")) !== invUnite(artUnite(ref))) return ko("« " + artNom(ref) + " » est géré en " + artUnite(ref) + ", pas en " + c("Unité") + " : donnez la consommation en " + artUnite(ref));
      var rT = invNorm(c("Rôle")), role = !rT ? "mat" : rT === invNorm(CONSO_ROLES.t1) ? "t1" : rT === invNorm(CONSO_ROLES.t2) ? "t2" : "", hg = horsGadh(L); if (!role) return ko("rôle « " + c("Rôle") + " » inconnu (Tissu principal, Tissu 2 ou vide)"); if (hg) role = "mat";
      if (role !== "mat" && S.mat[ref][1] !== "Tissu") return ko("« " + artNom(ref) + " » n'est pas un tissu");
      var et = consoEtape(c("Étape")); if (!et){ if (c("Étape")) return ko("étape « " + c("Étape") + " » inconnue (" + etapesSortie().map(function(e){ return e[1]; }).join(", ") + ")"); et = (S.mat[ref] || [])[1] === "Packaging" ? "EMB" : "CONF"; m.info.push(artNom(ref) + " : étape vide → " + etapeNom(et)); }
      if (hg && et === "GADH") et = "CONF"; if (role !== "mat" && et !== "PROGES" && et !== "GADH") return ko("un tissu principal est sorti à la coupe ou à l'assemblage GADH"); if (role === "t2" && et !== "GADH") return ko("le tissu 2 est sorti à l'assemblage GADH");
      var lire = function(i){ var v = qteStricte(row[i]); return v === null ? null : v; }, tous = lire(E.idx["Toutes les tailles"]), q = {}, bad = false;
      if (tous !== null && (isNaN(tous) || tous < 0)) return ko(artNom(ref) + " : consommation illisible");
      if (tous) m.tailles.concat(Object.keys(m.neuves || {})).forEach(function(z){ q[z] = r5(tous); });
      Object.keys(E.tz).forEach(function(z){ var v = lire(E.tz[z]); if (v === null) return; if (isNaN(v) || v < 0){ bad = true; return; }
        if (m.tailles.indexOf(z) < 0){ if (!v) return; if (role === "t1" && SZ.indexOf(z) >= 0){ m.neuves = m.neuves || {}; m.neuves[z] = 1; } else if (!(m.neuves || {})[z]){ ko("taille " + z + " : elle n'existe pas pour ce modèle"); return; } }
        q[z] = r5(v); });
      if (bad) return ko(artNom(ref) + " : consommation illisible");
      if (!Object.keys(q).some(function(z){ return q[z] > 0; })){ m.info.push(artNom(ref) + " : consommation vide, article non repris"); return; }
      if (m.lignes.some(function(x){ return x.ref === ref && x.et === et && x.role === role; })) return ko("« " + artNom(ref) + " » est deux fois à la même étape");
      m.lignes.push({ref:ref, et:et, role:role, q:q});
    });
  });
  if (!ordre.length && !hors.length) throw new Error("Ce fichier n'est pas une « Consommation par modèle ». Utilisez le fichier exporté par l'application.");
  var out = ordre.map(function(lib){
    var m = M[lib], av = consoModele(lib), T = m.tailles.concat(Object.keys(m.neuves || {}));
    if (!m.lignes.length && av.length && !m.err.length) m.err.push("aucun article lu pour ce modèle");
    if (!horsGadh(m)) ["t1", "t2"].forEach(function(ro){ T.forEach(function(z){ var rs = m.lignes.filter(function(x){ return x.role === ro && x.q[z] > 0; }), noms = sortedUnique(rs.map(function(x){ return x.ref; })); if (noms.length > 1) m.err.push(CONSO_ROLES[ro] + ", taille " + z + " : deux tissus différents"); if (ro === "t1" && av.some(function(x){ return x.role === "t1" && x.et === "PROGES"; }) && !rs.some(function(x){ return x.et === "PROGES"; })) m.err.push("tissu principal : consommation de coupe manquante en taille " + z); }); });
    var cle = function(x){ return x.role + "|" + x.ref + "|" + x.et; }, a = {}, n = {}, ch = []; av.forEach(function(x){ a[cle(x)] = x; }); m.lignes.forEach(function(x){ n[cle(x)] = x; });
    m.lignes.concat(av.filter(function(x){ return !n[cle(x)]; })).forEach(function(x){ var k = cle(x), A = a[k], N = n[k]; if (A && N && consoCle([A]) === consoCle([N])) return; ch.push({ref:x.ref, et:x.et, t:!A ? "Ajouté" : !N ? "Retiré" : "Modifié", a:A ? consoTxt(A, m.tailles) : "", n:N ? consoTxt(N, T) : ""}); });
    m.ch = ch; m.st = m.err.length ? "erreur" : ch.length ? "modifie" : "identique"; return m;
  });
  return {fichier:fichier || "", modeles:out, hors:hors, absents:libList().map(function(l){ return l.lib; }).filter(function(l){ return !M[l]; })};
}

/* ---------- écriture ---------- */
function consoEtatLib(lib){ return JSON.stringify({n:S.nomen.filter(function(n){ return n.lib === lib; }), b:(S.bom || {})[lib] || []}); }
function consoPoser(lib, e){
  var pos = -1, r = []; S.nomen.forEach(function(n){ if (n.lib === lib){ if (pos < 0) pos = r.length; } else r.push(n); });
  S.nomen = r.slice(0, pos < 0 ? r.length : pos).concat(e.n, pos < 0 ? [] : r.slice(pos)); if (e.b.length) S.bom[lib] = e.b; else delete S.bom[lib];
}
function consoEcrireModele(m){
  var hg = horsGadh(m), e = JSON.parse(consoEtatLib(m.lib)), mod = (e.n[0] || {}).model || m.model;
  Object.keys(m.neuves || {}).forEach(function(z){ e.n.push({model:mod, lib:m.lib, size:z, t1:"", t2:"", cc:0, ca:0, ca2:0, colle:0}); }); e.n.sort(function(a, b){ return sizeIdx(normSize(a.size)) - sizeIdx(normSize(b.size)); });
  var T = e.n.map(function(n){ return normSize(n.size); }), g = function(ro, et, z){ return m.lignes.filter(function(x){ return x.role === ro && x.et === et && x.q[z] > 0; })[0]; };
  e.n.forEach(function(n){ var z = normSize(n.size); n.colle = 0;   /* la colle est une matière comme les autres */
    if (!hg){ var c = g("t1", "PROGES", z), a = g("t1", "GADH", z), d = g("t2", "GADH", z); if (c || a) n.t1 = nomTissu((c || a).ref); n.cc = c ? c.q[z] : 0; n.ca = a ? a.q[z] : 0; n.t2 = d ? nomTissu(d.ref) : ""; n.ca2 = d ? d.q[z] : 0; return; }
    var tc = m.lignes.filter(function(x){ return (x.et === "MMGT" || x.et === "PROGES") && x.q[z] > 0 && S.mat[x.ref][1] === "Tissu"; })[0]; if (tc && n.t1) n.t1 = nomTissu(tc.ref); });
  e.b = []; m.lignes.filter(function(x){ return x.role === "mat"; }).forEach(function(x){
    var u = consoUnique(x, T), fx = estBra(m) && x.ref === BRA_TISSU, ln = function(z, q){ var b = [x.ref, z, q, x.et]; if (fx) b.push("fix"); e.b.push(b); };
    if (u !== null) ln("*", u); else T.forEach(function(z){ if (x.q[z] > 0) ln(z, x.q[z]); });
  });
  consoPoser(m.lib, e);
}
/* commandes gérées en stock, ouvertes et sans aucune sortie : elles prennent la nouvelle consommation */
function consoLotsARefiger(libs){ return sortedUnique(S.lines.filter(function(l){ return libs.indexOf(l.lib) >= 0; }).map(function(l){ return l.lot; })).filter(function(lot){ return lotStockOuvert(lot) && coefFige(lot) && !mvListe().some(function(m){ return m.lot === lot && !m.corr && !mvAnnule(m.id); }); }); }
function consoAppliquer(A, jeton){
  if (lectureSeule()) throw new Error("Lecture seule : votre profil permet de consulter, pas de modifier.");
  if (S.scfg["conso-" + jeton]) throw new Error("Ce fichier est déjà enregistré.");
  var L = A.modeles.filter(function(m){ return m.st === "modifie"; }), T = {type:"conso", d:today(), ts:Date.now(), u:utilisateur(), fichier:A.fichier, lus:A.modeles.length, ko:A.modeles.filter(function(m){ return m.st === "erreur"; }).length + A.hors.length, libs:[]};
  S.bom = S.bom || {}; L.forEach(function(m){ var av = consoEtatLib(m.lib); consoEcrireModele(m); T.libs.push({lib:m.lib, av:av, ap:consoEtatLib(m.lib)}); bomJournal("Consommation de " + m.lib + " (fichier Excel) : " + m.ch.slice(0, 6).map(function(c){ return c.t.toLowerCase() + " " + artNom(c.ref) + (c.n ? " " + c.n : ""); }).join(" ; ") + (m.ch.length > 6 ? " ; …" : "")); });
  assurerTissus(); var lots = consoLotsARefiger(L.map(function(m){ return m.lib; })); lots.forEach(function(x){ coefFiger(x, "Consommation par modèle (fichier Excel)"); }); T.lots = lots;
  stkEcrire("scfg", "conso-" + jeton, T); return T;
}
function consoRestaurer(id){
  var T = S.scfg[id]; if (!T || T.restaure) throw new Error("Cet import est déjà restauré."); var non = T.libs.filter(function(x){ return consoEtatLib(x.lib) !== x.ap; }).map(function(x){ return x.lib; });
  if (non.length) throw new Error("Modifié depuis cet import : " + non.slice(0, 3).join(", ") + ". Restaurez d'abord l'import le plus récent.");
  T.libs.forEach(function(x){ consoPoser(x.lib, JSON.parse(x.av)); }); bomJournal("Consommation restaurée (import du " + dmy(T.d) + ") : " + T.libs.length + " modèle(s)");
  consoLotsARefiger(T.libs.map(function(x){ return x.lib; })).forEach(function(x){ coefFiger(x, "Consommation restaurée"); });
  T = JSON.parse(JSON.stringify(T)); T.restaure = today(); stkEcrire("scfg", id, T);
}
function consoImports(){ return Object.keys(S.scfg || {}).filter(function(k){ return S.scfg[k] && S.scfg[k].type === "conso"; }).sort(function(a, b){ return S.scfg[b].ts - S.scfg[a].ts; }); }

/* ---------- écran ---------- */
function consoOuvrir(sh, nom){ ui.conso = {A:consoAnalyser(sh, nom), jeton:nid("K")}; ui.s2Vue = "conso"; }
function s2Conso(v){
  var lec = lectureSeule() || miseEnRouteFinie(), c = carteS2("Articles et consommation par modèle", "doc", el("button", {class:"btn small sec", text:"← Articles", onclick:function(){ ui.s2Vue = null; render(); }}));
  var et = function(n, t, s, b){ return el("div", {class:"cmd-et"}, el("b", {class:"cmd-num", text:n}), el("div", null, el("b", {text:t}), el("small", {text:s})), b); };
  var f = el("input", {type:"file", accept:".xlsx", id:"fConso", style:"display:none"}); f.addEventListener("change", function(){ if (!f.files.length) return; var n = f.files[0].name; readWorkbook(f.files[0]).then(function(sh){ var sc = stockCompletEntete((sh[0] || {}).rows || []); if (sc && sc.idx["Exporté le"] !== undefined){ ui.xls = {A:stockCompletAnalyser(sh, n), jeton:nid("X"), f:"", motif:"Import Excel"}; ui.s2Vue = "xls"; render(); return; } consoOuvrir(sh, n); render(true); }).catch(function(e){ toast(e.message); }); });
  c.appendChild(f); c.appendChild(et("1", "Exporter la consommation", "3 feuilles : sous-vêtements, brassières, exosquelettes. Remplies avec les valeurs actuelles.", el("button", {class:"btn small", text:"📗 Exporter", onclick:exportConso})));
  if (!lec){ c.appendChild(et("2", "Corriger dans Excel", "Colonnes jaunes : consommation pour UNE pièce, sans marge. « Toutes les tailles », ou une valeur par taille. Pour ajouter un article, remplissez une ligne vide du modèle ; pour le retirer, effacez sa ligne.", null));
    c.appendChild(et("3", "Charger le fichier corrigé", "L'application montre les changements avant d'enregistrer.", el("button", {class:"btn small", text:"Charger un fichier…", onclick:function(){ f.click(); }}))); }
  if (ui.conso) consoApercu(c); v.appendChild(c);
  var d = carteS2("Voir un modèle", "boite"), k = ui.consoF || "sv", libs = consoLibs(k), lib = libs.some(function(l){ return l.lib === ui.consoL; }) ? ui.consoL : (libs[0] || {}).lib;
  d.appendChild(el("div", {class:"seg"}, CONSO_FAM.map(function(x){ return el("button", {class:x[0] === k ? "on" : "", text:x[1], onclick:function(){ ui.consoF = x[0]; ui.consoL = null; render(true); }}); })));
  if (lib){ var s = sel(libs.map(function(l){ return [l.lib, l.lib]; }), lib); s.addEventListener("change", function(){ ui.consoL = s.value; render(true); }); d.appendChild(el("label", {class:"s2-ch"}, el("span", {text:"Modèle"}), s)); var T = consoTailles(lib);
    d.appendChild(tableS2([["Article"], ["Consommation / pièce", "n"]], consoModele(lib).map(function(x){ return el("tr", {"data-ref":x.ref}, tdS2(el("span", null, el("b", {text:artNom(x.ref)}), el("small", {class:"conso-s", text:etapeNom(x.et) + (x.role !== "mat" ? " · " + CONSO_ROLES[x.role].toLowerCase() : "")}))), tdS2(consoTxt(x, T), "n")); }))); }
  else d.appendChild(videS2("Aucun modèle.")); v.appendChild(d);
  var I = consoImports(); if (I.length){ var h = carteS2("Fichiers enregistrés", "doc"); I.slice(0, 5).forEach(function(id){ var T = S.scfg[id]; h.appendChild(el("div", {class:"msg cmd-msg"}, el("span", {text:dmy(T.d) + " · " + (T.fichier || "") + " · " + (T.libs || []).length + " modèle(s) modifié(s)" + (T.restaure ? " · restauré" : "")}), lec || T.restaure || !(T.libs || []).length ? null : el("button", {class:"btn small sec", text:"Restaurer les valeurs d'avant", onclick:function(){ confirmerS2("Restaurer la consommation d'avant", [["Modèles", String(T.libs.length)]], "Les consommations reviennent à leur valeur d'avant ce fichier.", function(){ commit(function(){ consoRestaurer(id); }, "Consommation restaurée"); }); }}))); }); v.appendChild(h); }
}
function consoApercu(c){
  var A = ui.conso.A, n = function(s){ return A.modeles.filter(function(m){ return m.st === s; }).length; }, bx = el("div", {class:"conso-apercu"}, el("h3", {text:"Aperçu · " + A.fichier}));
  bx.appendChild(el("p", {class:"s2-info", text:A.modeles.length + " modèle(s) lus · " + n("modifie") + " modifié(s) · " + n("identique") + " sans changement · " + (n("erreur") ? n("erreur") + " avec erreur : ils ne seront pas enregistrés" : "aucune erreur") + (A.absents.length ? " · " + A.absents.length + " modèle(s) absent(s) du fichier, inchangés" : "")}));
  A.hors.forEach(function(t){ bx.appendChild(el("div", {class:"msg err", text:t})); });
  A.modeles.slice().sort(function(a, b){ var g = {erreur:0, modifie:1, identique:2}; return g[a.st] - g[b.st]; }).filter(function(m){ return m.st !== "identique" || m.info.length; }).forEach(function(m){
    bx.appendChild(el("details", {class:"conso-m", open:"open"}, el("summary", null, el("b", {text:m.lib + " "}), badgeS2(m.st === "erreur" ? "À corriger" : m.st === "modifie" ? m.ch.length + " changement(s)" : "Sans changement", m.st === "erreur" ? "bad" : m.st === "modifie" ? "ok" : "gris")),
      m.err.map(function(t){ return el("div", {class:"msg err", text:t}); }), m.st === "erreur" ? null : m.ch.map(function(x){ return el("div", {class:"conso-c"}, el("b", {text:x.t + " : " + artNom(x.ref)}), el("small", {class:"conso-s", text:etapeNom(x.et) + " · " + (x.a && x.n ? x.a + " → " + x.n : x.n || x.a)})); }), m.info.map(function(t){ return el("div", {class:"mut", text:t}); })));
  });
  bx.appendChild(el("div", {class:"actions aff-pied"}, el("button", {class:"btn sec", text:"Fermer", onclick:function(){ ui.conso = null; render(true); }}), el("button", {class:"btn", text:"✔ Enregistrer la consommation", onclick:function(){
    if (!n("modifie") && n("erreur")){ toast("Corrigez les erreurs dans le fichier, puis rechargez-le."); return; }
    var lots = consoLotsARefiger(A.modeles.filter(function(m){ return m.st === "modifie"; }).map(function(m){ return m.lib; }));
    confirmerS2("Enregistrer la consommation par modèle", [["Modèles modifiés", String(n("modifie"))], ["Modèles sans changement", n("identique") ? String(n("identique")) : ""], ["Modèles avec erreur, non repris", n("erreur") ? String(n("erreur")) : ""], ["Commandes recalculées", lots.join(", ")]], "Utilisée pour les prochaines commandes validées. Les commandes déjà consommées ne changent pas. Vous pourrez restaurer.", function(){ var j = ui.conso.jeton; commit(function(){ consoAppliquer(A, j); ui.conso = null; }, "Consommation enregistrée"); });
  }})));
  c.appendChild(bx);
}
