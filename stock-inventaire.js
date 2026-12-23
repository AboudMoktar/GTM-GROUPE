/* =====================================================================
   GESTION DE STOCK TEK-TREND — INVENTAIRES, MACHINES ET MATÉRIELS, MAINTENANCE (23/12/2026)
   1. Import des fichiers d'inventaire tels qu'ils sont tenus au magasin (INVENTAIRE TEK-TREND : Matière,
      Matériels, Machines, Production ; Inventaire PERCKO : matières du client), ou de la feuille de comptage
      exportée par GTM. Chaque ligne est COMPARÉE à ce qui existe déjà dans GTM :
        - articles : même code, même désignation ou même référence fournisseur → article existant (avec les
          différences d'unité, de propriétaire, de fournisseur, de catégorie) ; plusieurs possibilités → à choisir ;
          rien → nouvel article (des articles proches sont proposés) ;
        - machines : même n° de série / référence → machine existante ; machine du même type et de la même
          marque sans n° de série → à compléter ; sinon nouvelle machine ;
        - quantités : seulement celles remplies dans le fichier (jamais inventées), comparées au stock théorique.
      Rien n'est enregistré avant la validation : nouveaux articles, fiches complétées, quantités (entrée « stock
      initial » pour un nouvel article, ajustement d'inventaire pour un article existant), machines du parc.
      L'unité d'un article existant n'est jamais changée (elle donne le sens des quantités) : un écart est signalé.
   2. Feuille de comptage (Excel) et comptage à l'écran (téléphone ou PC) : écarts calculés, validation →
      ajustements d'inventaire par propriétaire, historique.
   3. Machines et matériels : parc machines TEK-TREND (même données que « Machines et arrêts ») et matériels
      (articles de la catégorie « Matériel »). 4. Maintenance : arrêts, pannes et pièces sorties par machine.
   Aucune donnée réelle dans ce fichier.
   ===================================================================== */
var INV_CAT_MAT = "Matériel";
var INV_CATS_NOUV = ["Fil", "Étiquettes et cartons", "Produits de finition", INV_CAT_MAT];
function invNorm(s){ return String(s == null ? "" : s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim(); }
function invTxt(s){ return String(s == null ? "" : s).replace(/\s+/g, " ").trim(); }
function invNum(v){ if (v === "" || v === null || v === undefined) return null; if (typeof v === "number") return isFinite(v) ? v : null; var t = String(v).replace(/\s/g, "").replace(",", "."); if (!t) return null; var n = Number(t); return isFinite(n) ? n : NaN; }
/* unités du fichier → unités de GTM */
function invUnite(u){
  var n = invNorm(u);
  if (!n) return "";
  if (/^(ML|M|METRE|METRES|MT)$/.test(n)) return "m";
  if (/^(PC|PCS|PCE|PIECE|PIECES|U|UNITE)$/.test(n)) return "pièce";
  if (/^(CONE|CONES)$/.test(n)) return "cône";
  if (n === "KG") return "kg"; if (n === "G") return "g";
  if (/^(L|LITRE|LITRES)$/.test(n)) return "litre";
  if (/^ROULEAU/.test(n)) return "rouleau"; if (/^BOBINE/.test(n)) return "bobine"; if (/^CARTON/.test(n)) return "carton"; if (/^BOITE/.test(n)) return "boîte"; if (/^PAIRE/.test(n)) return "paire";
  return String(u).trim().toLowerCase();
}
function invMemeUnite(a, b){ var x = invUnite(a), y = invUnite(b); return !x || !y || x === y; }
/* catégorie GTM d'après la famille (colonne A ou titre de section) */
function invCategorie(fam, code, kind){
  if (kind === "materiel") return INV_CAT_MAT;
  var f = invNorm(fam), c = invNorm(code);
  if (/PACKAGING/.test(c)) return "Packaging";
  if (/FIL A COUDRE|^FIL/.test(f)) return "Fil";
  if (/COLLE/.test(f)) return "Colle";
  if (/PACKAGING/.test(f)) return "Packaging";
  if (/ETIQUETTE|CARTON/.test(f)) return "Étiquettes et cartons";
  if (/FINITION/.test(f)) return "Produits de finition";
  if (/TISSU/.test(f) || /^TISSU/.test(c)) return "Tissu";
  return "Accessoire";
}
function invFamillesProduit(fam){ var f = invNorm(fam); return /BRASSIERE/.test(f) ? ["Brassière"] : /EXOSQUELETTE/.test(f) ? ["Exosquelette"] : ["Sous-vêtements"]; }
function invCode(s){ return typeof slugRef === "function" ? slugRef(s) : invNorm(s).replace(/ /g, "-"); }

/* lecture Excel en recopiant la valeur des cellules fusionnées dans toutes les cases de la fusion */
function lireInventaireXLSX(file){
  return chargerXLSX().then(function(){
    return new Promise(function(ok, ko){
      var fr = new FileReader();
      fr.onload = function(){
        try {
          var wb = XLSX.read(fr.result, {type:"array"});
          ok(wb.SheetNames.map(function(n){
            var ws = wb.Sheets[n], rows = XLSX.utils.sheet_to_json(ws, {header:1, defval:"", raw:true});
            (ws["!merges"] || []).forEach(function(m){
              var v = (rows[m.s.r] || [])[m.s.c]; if (v === "" || v === undefined) return;
              for (var r = m.s.r; r <= m.e.r; r++){ rows[r] = rows[r] || []; for (var c = m.s.c; c <= m.e.c; c++){ if (r === m.s.r && c === m.s.c) continue; if (rows[r][c] === "" || rows[r][c] === undefined) rows[r][c] = v; } }
            });
            return {name:n, rows:rows, fichier:file.name};
          }));
        } catch (e) { ko(new Error("Fichier Excel illisible (format .xlsx attendu).")); }
      };
      fr.onerror = function(){ ko(new Error("Lecture du fichier impossible.")); };
      fr.readAsArrayBuffer(file);
    });
  });
}

/* ---------- 1. lecture des feuilles ---------- */
var INV_COLS = {
  code:/^(REF ARTICLE|REFERENCE|REF|CODE|CODE ARTICLE)$/, u:/^(UNITE|U)$/, des:/^(DESIGNATION|LIBELLE|ARTICLE GTM)$/, fourn:/^FOURNISSEUR$/,
  q:/^(STOCK PHYSIQUE|STOCK REEL|STOCK COMPTE|QUANTITE COMPTEE|STOCK PHYSIQUE COMPTE|QTE COMPTEE)$/, prix:/^(PRIX UNIT|PRIX U|PRIX UNITAIRE|PRIX)$/,
  decl:/^(DATE DECLARATION|DECLARATION)$/, num:/^(NUMERO|N|NO)$/, marque:/^MARQUE$/, pr:/^PROPRIETAIRE$/, cat:/^(CATEGORIE|FAMILLE MATIERE)$/, emp:/^EMPLACEMENT$/, qp:/^(QTE)$/
};
function invEntete(row){
  var idx = {}, n = 0;
  (row || []).forEach(function(v, i){ var h = invNorm(v); if (!h) return; Object.keys(INV_COLS).forEach(function(k){ if (idx[k] === undefined && INV_COLS[k].test(h)){ idx[k] = i; n++; } }); });
  return n >= 2 ? idx : null;
}
/* {articles:[…], machines:[…], infos:[…]} ; chaque ligne garde sa feuille et son numéro de ligne Excel */
function invLireFeuilles(sheets){
  var A = [], M = [], infos = [];
  sheets.forEach(function(sh){
    var rows = sh.rows || [], percko = /PERCKO/i.test(sh.name + " " + (sh.fichier || "") + " " + invTxt((rows[0] || []).join(" "))), idx = null, hi = -1, section = "";
    for (var i = 0; i < Math.min(rows.length, 12) && !idx; i++){ var e = invEntete(rows[i]); if (e && (e.code !== undefined || e.des !== undefined || (e.qp !== undefined && e.prix !== undefined))){ idx = e; hi = i; } }
    if (!idx){ if (rows.some(function(r){ return r.some(function(v){ return invTxt(v); }); })) infos.push({feuille:sh.name, msg:"aucun tableau reconnu (pas de colonne Référence / Désignation) : feuille non reprise"}); return; }
    /* feuille « Production » (en-cours : Article / QTE / PRIX U) : pas un article de stock matière */
    if (idx.qp !== undefined && idx.code === undefined && idx.u === undefined && idx.marque === undefined){
      var nq = 0; rows.slice(hi + 1).forEach(function(r){ var q = invNum(r[idx.qp]); if (q) nq++; });
      infos.push({feuille:sh.name, msg:nq ? nq + " quantité(s) d'en-cours de production : à suivre dans le Suivi des commandes (pas un stock matière)" : "en-cours de production : aucune quantité remplie, rien à reprendre"}); return;
    }
    var machines = idx.marque !== undefined, materiel = !machines && idx.decl !== undefined && idx.u === undefined;
    var vu = {}; Object.keys(idx).forEach(function(k){ vu[idx[k]] = 1; });
    var colFam = !machines && idx.code !== undefined && idx.code > 0 && !vu[0] ? 0 : -1;
    rows.slice(hi + 1).forEach(function(r, j){
      var n = hi + j + 2, cel = function(k){ return idx[k] === undefined ? "" : r[idx[k]]; };
      var code = invTxt(cel("code")), des = invTxt(cel("des")), u = invTxt(cel("u"));
      if (materiel && !des){ des = code; code = ""; }   /* feuille Matériels : la colonne « Référence » porte la désignation */
      if (!code && !des) return;
      if (invEntete(r)) return;   /* en-tête répété plus bas */
      var autres = r.filter(function(v, c){ return c !== idx.code && c !== idx.des && c !== colFam && invTxt(v); }).length;
      /* titre de section (« Tissu », « Velcro »…) : une seule case remplie (ou recopiée par fusion sur toute la ligne) */
      var ligneTitre = (!u && !autres && !(code && des && code !== des)) || (code && des && code === des && invTxt(r[idx.u]) === code);
      if (!machines && ligneTitre){ section = code || des; return; }
      if (machines){
        if (!des && !code) return;
        M.push({feuille:sh.name, n:n, num:invTxt(cel("num")), serie:code, nom:des || code, marque:invTxt(cel("marque")), decl:invTxt(cel("decl"))}); return;
      }
      var q = invNum(cel("q")), fam = colFam >= 0 ? invTxt(r[colFam]) : "";
      A.push({feuille:sh.name, n:n, kind:materiel ? "materiel" : "mat", code:code, des:des, u:materiel ? "pièce" : u, fourn:invTxt(cel("fourn")), q:q, prix:invNum(cel("prix")),
        decl:invTxt(cel("decl")), num:invTxt(cel("num")), fam:fam || section, emp:invTxt(cel("emp")),
        pr:(function(){ var p = invNorm(cel("pr")); return p === "PERCKO" ? "PERCKO" : p === "TEK TREND" ? "TEK-TREND" : percko ? "PERCKO" : "TEK-TREND"; })(), cat:invTxt(cel("cat"))});
    });
  });
  return {articles:A, machines:M, infos:infos};
}

/* ---------- 2. comparaison avec GTM ---------- */
function invIndex(){
  var parCode = {}, parDes = {}, parRefF = {};
  Object.keys(S.mat || {}).forEach(function(ref){
    var m = S.mat[ref], sp = S.sp[ref] || {}, add = function(o, k){ k = invNorm(k); if (k) (o[k] = o[k] || []).indexOf(ref) < 0 && o[k].push(ref); };
    parCode[ref.toUpperCase()] = ref; add(parDes, m[0]); if (m[3]) add(parDes, m[3]); if (sp.refF) add(parRefF, sp.refF);
  });
  return {parCode:parCode, parDes:parDes, parRefF:parRefF};
}
function invMots(s){ return invNorm(s).split(" ").filter(function(w){ return w.length > 1; }); }
function invProches(l, max){
  var a = invMots(l.code + " " + l.des), out = [];
  if (!a.length) return [];
  Object.keys(S.mat || {}).forEach(function(ref){
    var b = invMots(ref + " " + S.mat[ref][0]), com = a.filter(function(w){ return b.indexOf(w) >= 0; }).length;
    var sc = com / Math.max(1, Math.min(a.length, b.length)); if (sc >= 0.6 && com >= 1) out.push({ref:ref, sc:sc});
  });
  return out.sort(function(x, y){ return y.sc - x.sc; }).slice(0, max || 4).map(function(x){ return x.ref; });
}
function invCandidats(l, I){
  var c = [], add = function(r){ if (r && c.indexOf(r) < 0) c.push(r); };
  if (l.code){ add(I.parCode[l.code.toUpperCase()]); add(I.parCode[invCode(l.code)]); (I.parRefF[invNorm(l.code)] || []).forEach(add); }
  if (!c.length){ (I.parDes[invNorm(l.code)] || []).forEach(add); (I.parDes[invNorm(l.des)] || []).forEach(add); }
  if (c.length > 1 && l.fourn){ var f = c.filter(function(r){ return invNorm((S.sp[r] || {}).fourn) === invNorm(l.fourn); }); if (f.length === 1) c = f; }
  return c;
}
function invAnalyser(sheets){
  var F = invLireFeuilles(sheets), I = invIndex(), pp = physParProp(), codes = {}, cibles = {};
  F.articles.forEach(function(l){
    l.msgs = [];
    var base = l.kind === "materiel" ? "MAT-" + invCode(l.des).slice(0, 40) : invCode(l.code || l.des);
    /* même code dans le fichier pour deux articles différents (ex. même fil chez deux fournisseurs) */
    var k = base, d0 = codes[k];
    if (d0 && invNorm(d0.des) === invNorm(l.des) && invNorm(d0.fourn) === invNorm(l.fourn)){
      /* même article sur deux lignes (ex. matériel acheté en deux fois) : quantités additionnées sur la première ligne */
      l.doublon = d0.n; l.msgs.push("regroupé avec la ligne " + d0.n + (l.q ? " (quantités additionnées)" : ""));
      if (l.q !== null && !isNaN(l.q)){ d0.q = r2((d0.q || 0) + l.q); d0.msgs.push("+ " + fmt(l.q, 2) + " de la ligne " + l.n); }
      if (l.decl && (d0.decl || "").indexOf(l.decl) < 0) d0.decl = [d0.decl, l.decl].filter(Boolean).join(" ; ");
    }
    else if (d0){ k = base + "-" + (l.fourn && invNorm(l.fourn) !== invNorm(d0.fourn) ? invCode(l.fourn) : String(l.n)); var i2 = 2; while (codes[k]){ k = base + "-" + i2++; } l.msgs.push("même code que la ligne " + d0.n + " : code " + k + " proposé"); }
    if (!l.doublon) codes[k] = l;
    l.codeNouv = k; l.cat = l.cat || invCategorie(l.fam, l.code, l.kind); l.u = l.u ? invUnite(l.u) : "";
    var c = l.doublon ? [] : invCandidats(l, I);
    if (l.kind === "materiel" && !c.length) (I.parDes[invNorm(l.des)] || []).forEach(function(r){ if (c.indexOf(r) < 0) c.push(r); });
    l.cands = c; l.choix = c.length === 1 ? c[0] : c.length > 1 ? "" : "+"; l.proches = c.length ? [] : invProches(l, 4);
    if (isNaN(l.q)) { l.msgs.push("quantité illisible : ignorée"); l.q = null; }
    if (l.q !== null && l.q < 0){ l.msgs.push("quantité négative : ignorée"); l.q = null; }
    if (!l.doublon && l.choix === "+" && !l.u) l.msgs.push("unité manquante : « pièce » par défaut");
  });
  F.articles.forEach(function(l){ invComparer(l, pp); if (l.choix && l.choix !== "+") (cibles[l.choix] = cibles[l.choix] || []).push(l.n); });
  Object.keys(cibles).forEach(function(r){ if (cibles[r].length > 1) F.articles.forEach(function(l){ if (l.choix === r) l.msgs.push("plusieurs lignes du fichier pour " + r + " (lignes " + cibles[r].join(", ") + ")"); }); });
  /* machines */
  var parc = machinesParc(), libres = {};
  Object.keys(parc).forEach(function(id){ if (!invNorm(parc[id].serie)) libres[id] = 1; });
  var series = {};
  F.machines.forEach(function(m){
    m.type = invTypeMachine(m.nom); m.msgs = [];
    var s = invNorm(m.serie), ex = s ? Object.keys(parc).filter(function(id){ return invNorm(parc[id].serie) === s; }) : [];
    if (s && series[s]){ m.doublon = series[s]; m.msgs.push("même n° que la ligne " + series[s]); }
    if (s) series[s] = series[s] || m.n;
    if (ex.length){ m.choix = ex[0]; m.statut = "existe"; var x = parc[ex[0]]; m.diff = [];
      if (invNorm(x.marque) !== invNorm(m.marque) && m.marque) m.diff.push("marque : " + (x.marque || "—") + " → " + m.marque);
      if (invNorm(x.nom) !== invNorm(m.nom)) m.diff.push("nom : " + (x.nom || "—") + " → " + m.nom); }
    else {
      var semb = Object.keys(libres).filter(function(id){ var x = parc[id]; return invNorm(x.marque) === invNorm(m.marque) && (x.type || "") === m.type; });
      if (semb.length){ m.choix = semb[0]; delete libres[semb[0]]; m.statut = "completer"; m.msgs.push("« " + parc[semb[0]].nom + " » n'a pas de n° de série : il sera complété (ou choisissez « nouvelle machine »)"); }
      else { m.choix = "+"; m.statut = "nouveau"; }
    }
    if (m.doublon) m.choix = "-";
  });
  return F;
}
function invComparer(l, pp){
  l.diff = []; l.th = null; l.ecart = null;
  if (l.doublon){ l.statut = "doublon"; return; }
  if (l.choix === "+"){ l.statut = "nouveau"; return; }
  if (!l.choix){ l.statut = "choisir"; return; }
  var r = l.choix, m = S.mat[r] || [r, "", ""], sp = S.sp[r] || {};
  if (l.u && !invMemeUnite(l.u, m[2])) l.diff.push({k:"u", t:"unité : GTM " + (m[2] || "—") + " / fichier " + l.u + " (non modifiée)"});
  if (l.pr !== propDe(r)) l.diff.push({k:"pr", t:"propriétaire : GTM " + propDe(r) + " / fichier " + l.pr});
  if (l.fourn && invNorm(sp.fourn) !== invNorm(l.fourn)) l.diff.push({k:"fourn", t:"fournisseur : GTM " + (sp.fourn || "vide") + " / fichier " + l.fourn, vide:!sp.fourn});
  if (l.des && invNorm(l.des) !== invNorm(m[0]) && invNorm(l.code) !== invNorm(m[0])) l.diff.push({k:"des", t:"désignation : GTM « " + m[0] + " » / fichier « " + l.des + " » (non modifiée)"});
  if (l.decl && sp.decl !== l.decl) l.diff.push({k:"decl", t:"déclaration : " + l.decl, vide:!sp.decl});
  if (l.q !== null){ l.th = r2(((pp[r] || {})[l.pr]) || 0); l.ecart = r2(l.q - l.th); }
  l.statut = l.diff.some(function(d){ return !d.vide; }) ? "diff" : "identique";
}
function invTypeMachine(nom){ var n = invNorm(nom); return /PRESS/.test(n) ? "presse" : /LASER/.test(n) ? "laser" : /COUPE|PLOTTEUR/.test(n) ? "coupe" : /^MACHINE (SIMPLE|SURJET|RECOUVREMENT|BRIDEUSE|DOUBLE|ZIGZAG|INVISIBLE)/.test(n) || /PIQUEUSE|SURJET|RECOUVREMENT|BRIDEUSE/.test(n) ? "couture" : "autre"; }
function machinesParc(){ try { return window.parent.getJSON("tek_machines", {}) || {}; } catch (e) { return {}; } }

/* ---------- 3. enregistrement (après validation) ---------- */
function invAppliquer(A, opt, nomFichier, jeton){
  if (lectureSeule()) throw new Error("Lecture seule : votre profil permet de consulter, pas de modifier.");
  if (S.scfg["inv-" + jeton]) throw new Error("Cet inventaire est déjà enregistré.");
  var R = {crees:0, fiches:0, qte:0, machAj:0, machMaj:0}, d = today(), h = new Date().toTimeString().slice(0, 5), u = utilisateur(), doc = "Inventaire " + nomFichier;
  var cats = stkCats(), nouvCats = [];
  /* contrôles avant toute écriture */
  A.articles.forEach(function(l){ if (l.statut === "choisir") throw new Error("Ligne " + l.feuille + " " + l.n + " : choisissez l'article GTM correspondant (ou « nouvel article »)."); });
  var pp = physParProp(), k = 0;
  A.articles.forEach(function(l){
    if (l.statut === "doublon" || l.ignorer) return;
    var ref = l.choix;
    if (ref === "+"){
      if (!opt.creer) return;
      ref = l.codeNouv; if (S.mat[ref]) throw new Error("Le code " + ref + " existe déjà : choisissez cet article sur la ligne " + l.n + ".");
      if (cats.indexOf(l.cat) < 0 && nouvCats.indexOf(l.cat) < 0) nouvCats.push(l.cat);
      S.mat[ref] = [l.des || l.code, l.cat, l.u || "pièce"];
      var sp = {prop:l.pr};
      if (l.fourn) sp.fourn = l.fourn; if (l.code && invCode(l.code) !== ref) sp.refF = l.code; else if (l.code && l.code !== ref) sp.refF = l.code;
      if (l.kind === "materiel"){ if (l.decl) sp.decl = l.decl; if (l.num) sp.numInv = l.num; }
      else if (l.pr === "PERCKO") sp.pfam = invFamillesProduit(l.fam);
      if (l.prix > 0) sp.prix = l.prix; if (l.emp) sp.empl = l.emp;
      stkEcrire("sp", ref, sp); R.crees++;
      if (opt.qte && l.q > 0){ var id = "INV-" + jeton + "-" + (k++); stkEcrire("mv", id, {id:id, d:d, h:h, t:"E", st:"init", ref:ref, q:r2(l.q), pr:l.pr, doc:doc, motif:"stock initial (inventaire)", u:u, ts:Date.now()}); R.qte++; }
      return;
    }
    /* article existant : compléter (champs vides) ou remplacer (si demandé) ; l'unité et la désignation ne changent pas */
    var sp0 = S.sp[ref] || {}, sp1 = Object.assign({}, sp0), ch = false;
    l.diff.forEach(function(x){
      if (x.k === "fourn" && ((x.vide && opt.completer) || (!x.vide && opt.remplacer))){ sp1.fourn = l.fourn; ch = true; }
      if (x.k === "decl" && ((x.vide && opt.completer) || (!x.vide && opt.remplacer))){ sp1.decl = l.decl; ch = true; }
      if (x.k === "pr" && opt.remplacer){ sp1.prop = l.pr; ch = true; }
    });
    if (ch){ stkEcrire("sp", ref, sp1); R.fiches++; }
    if (opt.qte && l.q !== null){
      var th = r2(((pp[ref] || {})[l.pr]) || 0), ec = r2(l.q - th);
      if (ec){ var id2 = "INV-" + jeton + "-" + (k++); stkEcrire("mv", id2, {id:id2, d:d, h:h, t:"A", st:"inventaire", ref:ref, q:ec, pr:l.pr, doc:doc, motif:"Inventaire (compté " + fq(ref, l.q) + ", théorique " + fq(ref, th) + ")", u:u, ts:Date.now()}); R.qte++; }
    }
  });
  if (nouvCats.length){ var c = JSON.parse(JSON.stringify(scfg())); c.cats = sortedUniqueKeep((c.cats && c.cats.length ? c.cats : STK_CATS_DEF).concat(nouvCats)); stkEcrireCfg(c); }
  /* machines du parc TEK-TREND (mêmes données que « Machines et arrêts ») */
  if (opt.machines && A.machines.some(function(m){ return m.choix && m.choix !== "-"; })){
    var parc = JSON.parse(JSON.stringify(machinesParc()));
    A.machines.forEach(function(m){
      if (!m.choix || m.choix === "-" || m.ignorer) return;
      if (m.choix === "+"){ var idm = "m" + jeton.toLowerCase() + m.n; parc[idm] = {nom:m.nom, type:m.type, marque:m.marque, serie:m.serie, cadence:"", statut:"service", notes:"", num:m.num, decl:m.decl, src:doc}; R.machAj++; }
      else if (parc[m.choix]){ var x = parc[m.choix], av = JSON.stringify(x); if (!x.serie && m.serie) x.serie = m.serie; if (!x.marque && m.marque) x.marque = m.marque; if (!x.num && m.num) x.num = m.num; if (!x.decl && m.decl) x.decl = m.decl; if (JSON.stringify(x) !== av) R.machMaj++; }
    });
    if (R.machAj || R.machMaj){ var okM = false; try { okM = window.parent.setJSON("tek_machines", parc) !== false; } catch (e) { okM = false; } if (!okM) throw new Error("Parc machines : enregistrement impossible (données pas encore chargées ou droits insuffisants). Les articles sont enregistrés ; relancez l'import pour les machines."); }
  }
  stkEcrire("scfg", "inv-" + jeton, {type:"inventaire", ts:Date.now(), d:d, u:u, fichier:nomFichier, crees:R.crees, fiches:R.fiches, lignes:R.qte, machines:R.machAj + R.machMaj});
  return R;
}

/* ---------- 4. écrans ---------- */
var INV_ST = {identique:["Existe déjà", "ok"], diff:["Existe · différences", "warn"], nouveau:["Nouveau", "info"], choisir:["À choisir", "bad"], doublon:["Regroupé", "gris"], existe:["Existe déjà", "ok"], completer:["À compléter", "warn"]};
function s2Inventaires(v){
  var seg = el("div", {class:"s2-seg"});
  [["imp", "Importer un fichier d'inventaire"], ["compter", "Compter à l'écran"], ["hist", "Historique"]].forEach(function(x){ seg.appendChild(el("button", {class:(ui.invVue || "imp") === x[0] ? "on" : "", text:x[1], onclick:function(){ ui.invVue = x[0]; render(); }})); });
  v.appendChild(seg);
  if (ui.invVue === "compter"){ invCompter(v); return; }
  if (ui.invVue === "hist"){ invHistorique(v); return; }
  invImport(v);
}
function invImport(v){
  var c = carteS2("Inventaire · import et comparaison", "doc");
  c.appendChild(el("ol", {class:"s2-etapes"},
    el("li", {text:"Chargez vos fichiers tels qu'ils sont (INVENTAIRE TEK-TREND : Matière, Matériels, Machines ; Inventaire PERCKO) ou la feuille de comptage de GTM remplie."}),
    el("li", {text:"GTM compare chaque ligne avec l'existant : articles et machines déjà connus, différences, nouveautés, quantités et écarts."}),
    el("li", {text:"Vérifiez, corrigez si besoin (article correspondant, catégorie), puis validez : rien n'est enregistré avant."})));
  var fi = el("input", {type:"file", accept:".xlsx,.xls", multiple:"multiple"}); fi.hidden = true;
  fi.addEventListener("change", function(){
    var fs = Array.prototype.slice.call(fi.files || []); if (!fs.length) return;
    Promise.all(fs.map(lireInventaireXLSX)).then(function(L){ var sh = [].concat.apply([], L); ui.invImp = {A:invAnalyser(sh), nom:fs.map(function(f){ return f.name; }).join(" + "), jeton:nid("V"), f:""}; render(); }).catch(function(e){ toast(e.message); });
  });
  var bF = el("button", {class:"btn sec", text:"Feuille de comptage (Excel)", onclick:function(){ try { invFeuilleComptage(); } catch (e) { toast(e.message); } }});
  c.appendChild(el("div", {class:"actions"}, lectureSeule() ? null : el("button", {class:"btn", text:"Charger un ou plusieurs fichiers…", onclick:function(){ fi.click(); }}), fi, bF));
  v.appendChild(c);
  var I = ui.invImp; if (!I) return;
  var A = I.A, nb = function(st){ return A.articles.filter(function(l){ return l.statut === st; }).length; }, nbM = function(st){ return A.machines.filter(function(m){ return m.statut === st && !m.doublon; }).length; };
  var nq = A.articles.filter(function(l){ return l.q !== null && l.statut !== "doublon"; }).length, nec = A.articles.filter(function(l){ return l.ecart; }).length;
  var p = carteS2("Comparaison · " + I.nom, "ok", el("span", {class:"s2-act"}, el("button", {class:"btn small sec", text:"Excel de la comparaison", onclick:function(){ try { invExcelComparaison(I); } catch (e) { toast(e.message); } }})));
  p.appendChild(el("div", {class:"s2-etat s2-etat4"}, [[nb("identique"), "articles déjà dans GTM", "ok"], [nb("diff"), "existants avec différences", "warn"], [nb("nouveau"), "nouveaux articles", "info"], [nb("choisir"), "à choisir (plusieurs possibles)", "bad"]].map(function(x){ return el("div", {class:"s2-etat-c " + x[2]}, el("b", {text:String(x[0])}), el("span", {text:x[1]})); })));
  p.appendChild(el("div", {class:"s2-etat s2-etat4"}, [[nq, "quantités remplies", "info"], [nec, "écarts avec le stock théorique", nec ? "warn" : "ok"], [nbM("existe"), "machines déjà au parc", "ok"], [nbM("nouveau") + nbM("completer"), "machines nouvelles / à compléter", "info"]].map(function(x){ return el("div", {class:"s2-etat-c " + x[2]}, el("b", {text:String(x[0])}), el("span", {text:x[1]})); })));
  A.infos.forEach(function(x){ p.appendChild(el("p", {class:"s2-info", text:"Feuille « " + x.feuille + " » : " + x.msg + "."})); });
  if (!nq) p.appendChild(el("p", {class:"s2-info", text:"Aucune quantité n'est remplie dans la colonne « Stock physique » : seuls les articles et les machines seront repris. Les quantités se saisissent ensuite (feuille de comptage ou comptage à l'écran)."}));
  var seg = el("div", {class:"s2-seg"});
  [["", "Tout"], ["nouveau", "Nouveaux"], ["diff", "Différences"], ["choisir", "À choisir"], ["ecart", "Écarts"], ["mach", "Machines"]].forEach(function(x){ seg.appendChild(el("button", {class:I.f === x[0] ? "on" : "", text:x[1], onclick:function(){ I.f = x[0]; render(true); }})); });
  p.appendChild(seg);
  if (I.f !== "mach"){
    var L = A.articles.filter(function(l){ return !I.f || (I.f === "ecart" ? l.ecart : I.f === "diff" ? l.statut === "diff" : l.statut === I.f); });
    p.appendChild(L.length ? tableS2([["Ligne"], ["Fichier"], ["Dans GTM"], ["Propriétaire"], ["Catégorie"], ["Compté", "n"], ["Théorique", "n"], ["Écart", "n"], ["Comparaison"]], L.slice(0, 600).map(function(l){ return invLigneArticle(l, I); }), "s2-inv") : videS2("Aucune ligne."));
  }
  if (!I.f || I.f === "mach"){
    if (A.machines.length) p.appendChild(el("h4", {class:"s2-sous", text:"Machines (" + A.machines.length + ")"}));
    if (A.machines.length) p.appendChild(tableS2([["Ligne"], ["N°"], ["Machine"], ["Marque"], ["Référence / n° de série"], ["Déclaration"], ["Dans le parc"], ["Comparaison"]], A.machines.map(function(m){ return invLigneMachine(m, I); }), "s2-inv"));
  }
  if (!lectureSeule()){
    var o = I.opt || (I.opt = {creer:true, completer:true, remplacer:false, qte:true, machines:true});
    var coche = function(k, txt){ var i = el("input", {type:"checkbox"}); i.checked = !!o[k]; i.addEventListener("change", function(){ o[k] = i.checked; }); return el("label", {class:"s2-coche"}, i, el("span", {text:txt})); };
    p.appendChild(el("div", {class:"s2-options"}, coche("creer", "Créer les " + nb("nouveau") + " nouveaux articles"), coche("completer", "Compléter les fiches existantes (fournisseur, déclaration vides)"),
      coche("remplacer", "Remplacer les valeurs différentes (fournisseur, propriétaire) par celles du fichier"), coche("qte", "Enregistrer les " + nq + " quantité(s) remplie(s) (stock initial / ajustement d'inventaire)"),
      A.machines.length ? coche("machines", "Ajouter les machines nouvelles et compléter celles du parc") : null));
    p.appendChild(el("div", {class:"actions s2-pied-f"}, el("button", {class:"btn sec", text:"Abandonner", onclick:function(){ ui.invImp = null; render(); }}),
      el("button", {class:"btn", text:"Valider l'inventaire…", onclick:function(){
        if (nb("choisir")){ toast(nb("choisir") + " ligne(s) « À choisir » : indiquez l'article GTM correspondant."); I.f = "choisir"; render(true); return; }
        var nM = A.machines.filter(function(m){ return m.choix === "+"; }).length, nC = A.machines.filter(function(m){ return m.choix && m.choix !== "+" && m.choix !== "-" && m.statut === "completer"; }).length;
        confirmerS2("Valider l'inventaire", [["Fichier(s)", I.nom], ["Nouveaux articles", o.creer ? String(A.articles.filter(function(l){ return l.choix === "+" && l.statut !== "doublon"; }).length) : "non"],
          ["Fiches existantes", o.completer || o.remplacer ? (o.remplacer ? "complétées et corrigées" : "complétées (champs vides seulement)") : "inchangées"], ["Quantités", o.qte ? nq + " ligne(s)" : "non"],
          ["Machines", o.machines && A.machines.length ? nM + " nouvelle(s) · " + nC + " complétée(s)" : "non"]],
          "Les nouveaux articles et les quantités sont enregistrés dans la Gestion de stock (mouvements traçables, annulables par écriture inverse). L'unité et la désignation des articles existants ne changent pas.", function(){
            var res; commit(function(){ res = invAppliquer(A, o, I.nom, I.jeton); ui.invImp = null; ui.invRes = res; }, "Inventaire enregistré");
          });
      }})));
  }
  v.appendChild(p);
}
function invLigneArticle(l, I){
  var st = INV_ST[l.statut] || ["", ""], gtm;
  if (l.statut === "doublon") gtm = el("span", {class:"mut", text:"—"});
  else if (lectureSeule() || (l.cands.length === 1 && l.statut !== "choisir")) gtm = l.choix === "+" ? el("span", null, el("b", {text:l.codeNouv}), el("small", {text:"nouvel article"})) : el("span", null, el("b", {text:artNom(l.choix)}), el("small", {text:l.choix}));
  else {
    var opts = [["", "— choisir —"]].concat(l.cands.concat(l.proches.filter(function(r){ return l.cands.indexOf(r) < 0; })).map(function(r){ return [r, artNom(r) + " (" + r + ")"]; })).concat([["+", "Nouvel article : " + l.codeNouv]]);
    var s = sel(opts, l.choix); s.addEventListener("change", function(){ l.choix = s.value; invComparer(l, physParProp()); render(true); }); gtm = s;
  }
  var cat = l.choix === "+" && !lectureSeule() ? (function(){ var cs = sortedUniqueKeep(stkCats().concat(INV_CATS_NOUV)), s2 = sel(cs.map(function(x){ return [x, x]; }), l.cat); s2.addEventListener("change", function(){ l.cat = s2.value; }); return s2; })() : (l.choix && l.choix !== "+" ? art(l.choix).fam : l.cat);
  var fich = el("span", null, el("b", {text:l.code || l.des}), el("small", {text:[l.code && l.des !== l.code ? l.des : "", l.u, l.fourn, l.decl].filter(Boolean).join(" · ")}));
  return el("tr", {class:l.statut === "choisir" ? "s2-alerte" : ""}, tdS2(l.feuille + " · " + l.n), tdS2(fich), tdS2(gtm), tdS2(propBadge(l.pr)), tdS2(cat),
    tdS2(l.q === null ? "—" : fmt(l.q, 2), "n"), tdS2(l.th === null ? "" : fmt(l.th, 2), "n"), tdS2(l.ecart ? (l.ecart > 0 ? "+" : "") + fmt(l.ecart, 2) : l.q !== null && l.th !== null ? "0" : "", "n" + (l.ecart ? " b" : "")),
    tdS2(el("span", null, badgeS2(st[0], st[1]), l.diff.length || l.msgs.length ? el("small", {text:l.diff.map(function(d){ return d.t; }).concat(l.msgs).join(" · ")}) : null)));
}
function invLigneMachine(m, I){
  var parc = machinesParc(), st = m.doublon ? ["En double", "gris"] : INV_ST[m.statut], dans;
  if (m.doublon) dans = el("span", {class:"mut", text:"—"});
  else if (lectureSeule()) dans = el("span", {text:m.choix === "+" ? "nouvelle machine" : (parc[m.choix] || {}).nom || ""});
  else {
    var sans = Object.keys(parc).filter(function(id){ return id === m.choix || !invNorm(parc[id].serie); });
    var s = sel([["+", "Nouvelle machine"]].concat(sans.map(function(id){ return [id, (id === m.choix && m.statut === "existe" ? "" : "compléter : ") + parc[id].nom + (parc[id].serie ? " (" + parc[id].serie + ")" : "")]; })).concat([["-", "Ne pas reprendre"]]), m.choix);
    s.addEventListener("change", function(){ m.choix = s.value; m.statut = s.value === "+" ? "nouveau" : s.value === "-" ? m.statut : (invNorm((parc[s.value] || {}).serie) === invNorm(m.serie) ? "existe" : "completer"); render(true); }); dans = s;
  }
  return el("tr", null, tdS2(m.feuille + " · " + m.n), tdS2(m.num), tdS2(m.nom), tdS2(m.marque), tdS2(m.serie), tdS2(m.decl), tdS2(dans),
    tdS2(el("span", null, badgeS2(st[0], st[1]), (m.diff || []).length || m.msgs.length ? el("small", {text:(m.diff || []).concat(m.msgs).join(" · ")}) : null)));
}
function invExcelComparaison(I){
  var A = I.A, rows = A.articles.map(function(l){ return [l.feuille, l.n, l.code, l.des, l.u, l.fourn, l.pr, l.choix === "+" ? l.codeNouv + " (nouveau)" : l.choix ? l.choix + " · " + artNom(l.choix) : "à choisir", (INV_ST[l.statut] || [""])[0], l.q === null ? "" : l.q, l.th === null ? "" : l.th, l.ecart === null ? "" : l.ecart, l.diff.map(function(d){ return d.t; }).concat(l.msgs).join(" · ")]; });
  var g = grilleS2("Comparaison inventaire / GTM — " + I.nom, ["Feuille", "Ligne", "Code fichier", "Désignation", "Unité", "Fournisseur", "Propriétaire", "Article GTM", "Résultat", "Compté", "Théorique", "Écart", "Différences"], rows, [12, 7, 18, 34, 8, 14, 12, 30, 18, 10, 10, 10, 50]);
  var sh = [{name:"Articles", grid:g, first:4}];
  if (A.machines.length){ var parc = machinesParc(); sh.push({name:"Machines", grid:grilleS2("Machines — " + I.nom, ["Feuille", "Ligne", "N°", "Machine", "Marque", "Référence", "Déclaration", "Dans le parc", "Résultat"], A.machines.map(function(m){ return [m.feuille, m.n, m.num, m.nom, m.marque, m.serie, m.decl, m.choix === "+" ? "nouvelle" : m.choix === "-" ? "non reprise" : (parc[m.choix] || {}).nom || "", (m.doublon ? ["En double"] : INV_ST[m.statut])[0]]; }), [12, 7, 6, 34, 14, 18, 26, 26, 16]), first:4}); }
  saveFile("Comparaison_inventaire_" + today() + ".xlsx", xlsxBuild(sh));
}
/* feuille de comptage : un article par propriétaire, stock théorique, colonne « Stock compté » à remplir (rechargeable ici) */
function invLignesComptage(f){
  f = f || {};
  return stockLignes().filter(function(l){ return l.actif && (!f.cat || l.cat === f.cat) && (!f.pr || l.pr === f.pr) && (!f.empl || l.empl === f.empl); })
    .sort(function(a, b){ return stkCats().indexOf(a.cat) - stkCats().indexOf(b.cat) || (a.des < b.des ? -1 : 1) || (a.pr < b.pr ? -1 : 1); });
}
function invFeuilleComptage(){
  var f = ui.invF || {}, L = invLignesComptage(f);
  if (!L.length) throw new Error("Aucun article pour ces filtres.");
  var g = grilleS2("Feuille de comptage" + (f.cat ? " · " + f.cat : "") + (f.pr ? " · " + f.pr : ""), ["Code", "Désignation", "Catégorie", "Propriétaire", "Unité", "Emplacement", "Stock théorique", "Stock compté", "Écart"], L.map(function(l){ return [l.ref, l.des, l.cat, l.pr, l.u, l.empl, l.phys, "", ""]; }), [18, 40, 16, 13, 8, 14, 14, 14, 10]);
  L.forEach(function(l, j){ var r = 4 + j, c = g.rows[r].cells[8]; c.f = 'IF(H' + (r + 1) + '="","",H' + (r + 1) + '-G' + (r + 1) + ')'; c.v = ""; });
  saveFile("Feuille_comptage_" + today() + ".xlsx", xlsxBuild([{name:"Comptage", grid:g, first:4}]));
}
/* comptage à l'écran : la saisie reste sur cet appareil jusqu'à la validation */
function invBrouillon(){ try { return JSON.parse(localStorage.getItem("gtm_inv_brouillon") || "{}") || {}; } catch (e) { return {}; } }
function invBrouillonEcrire(b){ try { localStorage.setItem("gtm_inv_brouillon", JSON.stringify(b)); } catch (e) {} }
function invCompter(v){
  var f = ui.invF || (ui.invF = {}), B = invBrouillon(), c = carteS2("Compter à l'écran", "boite");
  var row = el("div", {class:"s2-filtres"}), s = function(k, lbl, list){ var x = sel([["", lbl]].concat(list.map(function(o){ return [o, o]; })), f[k] || ""); x.addEventListener("change", function(){ f[k] = x.value; render(true); }); row.appendChild(x); };
  s("cat", "Toutes les catégories", stkCats()); s("pr", "Tous les propriétaires", PROPRIETAIRES); s("empl", "Tous les emplacements", stkEmps());
  c.appendChild(row);
  var L = invLignesComptage(f), cle = function(l){ return l.ref + "|" + l.pr; }, saisis = Object.keys(B).filter(function(k){ return B[k] !== "" && B[k] !== null; });
  c.appendChild(el("p", {class:"mut", text:L.length + " article(s) · " + saisis.length + " compté(s) en cours sur cet appareil. Saisissez la quantité réellement comptée ; laissez vide ce qui n'est pas compté."}));
  c.appendChild(L.length ? tableS2([["Article"], ["Propriétaire"], ["Emplacement"], ["Théorique", "n"], ["Compté", "n"], ["Écart", "n"]], L.map(function(l){
    var k = cle(l), i = el("input", {type:"number", inputmode:"decimal", step:"any", min:"0", value:B[k] == null ? "" : B[k], class:"s2-inv-q"}), ec = el("span");
    var maj = function(){ var q = invNum(i.value); ec.textContent = q === null || isNaN(q) ? "" : (r2(q - l.phys) > 0 ? "+" : "") + fmt(r2(q - l.phys), 2); ec.className = q !== null && r2(q - l.phys) ? "b" : ""; };
    i.addEventListener("input", function(){ var b = invBrouillon(); if (i.value === "") delete b[k]; else b[k] = i.value; invBrouillonEcrire(b); maj(); }); maj();
    return el("tr", null, tdS2(el("span", null, el("b", {text:l.des}), el("small", {text:l.ref}))), tdS2(propBadge(l.pr)), tdS2(l.empl), tdS2(qS2(l.ref, l.phys), "n"), tdS2(i, "n"), tdS2(ec, "n"));
  }), "s2-inv") : videS2("Aucun article pour ces filtres."));
  if (!lectureSeule()) c.appendChild(el("div", {class:"actions s2-pied-f"}, el("button", {class:"btn sec", text:"Effacer la saisie", onclick:function(){ invBrouillonEcrire({}); render(true); }}),
    el("button", {class:"btn", text:"Valider le comptage…", onclick:function(){
      var b = invBrouillon(), Ls = stockLignes(), lignes = [];
      Object.keys(b).forEach(function(k){ var p = k.split("|"), l = Ls.filter(function(x){ return x.ref === p[0] && x.pr === p[1]; })[0], q = invNum(b[k]); if (!l || q === null || isNaN(q) || q < 0) return; lignes.push({ref:l.ref, pr:l.pr, q:q, th:l.phys, ec:r2(q - l.phys)}); });
      if (!lignes.length){ toast("Aucune quantité saisie."); return; }
      var ecarts = lignes.filter(function(x){ return x.ec; });
      confirmerS2("Valider le comptage", [["Articles comptés", String(lignes.length)], ["Écarts à régulariser", String(ecarts.length)], ["Sans écart", String(lignes.length - ecarts.length)]],
        "Chaque écart devient un ajustement d'inventaire (traçable, annulable par écriture inverse).", function(){
          var jt = nid("C");
          commit(function(){ var d = today(), u = utilisateur(); ecarts.forEach(function(x, i){ var id = "CPT-" + jt + "-" + i; stkEcrire("mv", id, {id:id, d:d, t:"A", st:"inventaire", ref:x.ref, q:x.ec, pr:x.pr, doc:"Comptage du " + dmy(d), motif:"Inventaire (compté " + fq(x.ref, x.q) + ", théorique " + fq(x.ref, x.th) + ")", u:u, ts:Date.now()}); });
            stkEcrire("scfg", "inv-" + jt, {type:"inventaire", ts:Date.now(), d:d, u:u, fichier:"Comptage à l'écran", lignes:ecarts.length, comptes:lignes.length}); invBrouillonEcrire({}); }, "Comptage validé : " + ecarts.length + " écart(s) régularisé(s)");
        });
    }})));
  v.appendChild(c);
}
function invHistorique(v){
  var c = carteS2("Historique des inventaires", "horloge"), D = stkDocs().filter(function(d){ return d.type === "inventaire" || d.type === "import"; });
  if (ui.invRes){ var r = ui.invRes; c.appendChild(el("p", {class:"s2-info", text:"Dernier inventaire : " + r.crees + " article(s) créé(s) · " + r.fiches + " fiche(s) complétée(s) · " + r.qte + " quantité(s) enregistrée(s) · " + (r.machAj + r.machMaj) + " machine(s)."})); }
  c.appendChild(D.length ? tableS2([["Date"], ["Source"], ["Articles créés", "n"], ["Quantités", "n"], ["Machines", "n"], ["Par"]], D.map(function(d){ return el("tr", null, tdS2(dmy(d.d)), tdS2(d.fichier || ""), tdS2(String(d.crees || 0), "n"), tdS2(String(d.lignes || 0), "n"), tdS2(String(d.machines || 0), "n"), tdS2(d.u || "")); })) : videS2("Aucun inventaire enregistré."));
  c.appendChild(el("p", {class:"mut", text:"Les quantités d'un inventaire sont des mouvements « Stock initial » ou « Ajustement d'inventaire » (Mouvements) : une erreur se corrige par une écriture inverse."}));
  v.appendChild(c);
}

/* ---------- 5. Machines et matériels ---------- */
var INV_TYPES_M = {presse:"Presse", laser:"Découpe laser", couture:"Machine à coudre", coupe:"Table de coupe", autre:"Autre"};
function s2Machines(v){
  var M = machinesTek(), parc = machinesParc(), c = carteS2("Machines (" + M.liste.length + ")", "cle");
  var NOMS = {service:["En service", "ok"], maintenance:["En maintenance", "warn"], panne:["En panne", "bad"], hors:["Hors service", "gris"]};
  var q = invNorm(ui.machQ || ""), row = el("div", {class:"s2-filtres"}), rq = el("input", {type:"search", placeholder:"Rechercher : machine, marque, n° de série…", value:ui.machQ || ""});
  rq.addEventListener("input", function(){ ui.machQ = rq.value; clearTimeout(ui.machT); ui.machT = setTimeout(function(){ render(true); var x = document.querySelector(".s2-mach-q"); if (x){ x.focus(); x.setSelectionRange(x.value.length, x.value.length); } }, 250); });
  rq.className = "s2-mach-q"; row.appendChild(el("label", {class:"s2-rech"}, rq)); c.appendChild(row);
  var L = M.liste.filter(function(m){ var x = parc[m.id] || {}; return !q || invNorm([m.nom, m.marque, m.serie, x.num].join(" ")).indexOf(q) >= 0; })
    .sort(function(a, b){ var na = +((parc[a.id] || {}).num) || 1e9, nb = +((parc[b.id] || {}).num) || 1e9; return na - nb || (a.nom < b.nom ? -1 : 1); });
  c.appendChild(L.length ? tableS2([["N°"], ["Machine"], ["Type"], ["Marque"], ["Référence / n° de série"], ["Déclaration"], ["État"]], L.map(function(m){ var x = parc[m.id] || {};
    return el("tr", null, tdS2(x.num || ""), tdS2(m.nom), tdS2(INV_TYPES_M[m.type] || m.type || ""), tdS2(m.marque), tdS2(m.serie || "—"), tdS2(x.decl || ""), tdS2(badgeS2(NOMS[m.etat][0], NOMS[m.etat][1]))); })) : videS2(M.liste.length ? "Aucune machine pour cette recherche." : "Aucune machine enregistrée pour TEK-TREND : importez l'inventaire (Inventaires) ou ajoutez-les dans Machines et arrêts."));
  c.appendChild(el("p", {class:"mut", text:"Mêmes machines que le module « Machines et arrêts » (pannes, réglages, disponibilité) : une machine ajoutée ou modifiée là-bas apparaît ici."}));
  v.appendChild(c);
  var Lm = stockLignes().filter(function(l){ return l.cat === INV_CAT_MAT; }), m2 = carteS2("Matériels (" + Lm.length + ")", "boite");
  m2.appendChild(Lm.length ? tableS2([["Matériel"], ["Quantité", "n"], ["Emplacement"], ["Déclaration"], ["N° inventaire"]], Lm.sort(function(a, b){ return (+((S.sp[a.ref] || {}).numInv) || 1e9) - (+((S.sp[b.ref] || {}).numInv) || 1e9) || (a.des < b.des ? -1 : 1); }).map(function(l){ var sp = S.sp[l.ref] || {};
    return el("tr", null, tdS2(el("span", null, el("b", {text:l.des}), el("small", {text:l.ref}))), tdS2(qS2(l.ref, l.phys), "n"), tdS2(l.empl), tdS2(sp.decl || ""), tdS2(sp.numInv || "")); })) : videS2("Aucun matériel : importez la feuille « Matériels » de l'inventaire (Inventaires)."));
  v.appendChild(m2);
}

/* ---------- 6. Maintenance : arrêts (Machines et arrêts) et pièces sorties pour une machine ---------- */
function s2Maintenance(v){
  var parc = machinesParc(), arr = {}; try { arr = window.parent.getJSON("tek_arrets", {}) || {}; } catch (e) {}
  var parM = {};
  Object.keys(arr).forEach(function(k){ var a = arr[k]; if (!a || !a.machineId) return; var x = parM[a.machineId] || (parM[a.machineId] = {arrets:[], pieces:[]}); x.arrets.push(a); });
  mvListe().forEach(function(m){ if (m.t !== "S" || m.st !== "maintenance") return; var id = m.mach && parc[m.mach] ? m.mach : Object.keys(parc).filter(function(i){ return m.mach && invNorm(parc[i].nom) === invNorm(m.mach); })[0] || ("?" + (m.mach || "")); var x = parM[id] || (parM[id] = {arrets:[], pieces:[]}); x.pieces.push(m); });
  var c = carteS2("Maintenance par machine", "cle"), ids = Object.keys(parM);
  var duree = function(a){ var f = a.fin ? new Date(a.fin).getTime() : Date.now(), d = new Date(a.debut).getTime(); return isFinite(f - d) ? Math.max(0, (f - d) / 3600000) : 0; };
  c.appendChild(ids.length ? tableS2([["Machine"], ["Pannes", "n"], ["Maintenances / réglages", "n"], ["Heures d'arrêt", "n"], ["Dernière intervention"], ["En cours"], ["Pièces sorties", "n"]], ids.sort(function(a, b){ return parM[b].arrets.length - parM[a].arrets.length; }).map(function(id){
    var x = parM[id], m = parc[id] || {nom:id.charAt(0) === "?" ? (id.slice(1) || "Sans machine") : id}, pan = x.arrets.filter(function(a){ return a.cause !== "maintenance" && a.cause !== "reglage"; }).length;
    var der = x.arrets.map(function(a){ return a.debut; }).concat(x.pieces.map(function(p){ return p.d; })).sort().pop() || "", cours = x.arrets.filter(function(a){ return !a.fin; })[0];
    return el("tr", {class:cours ? "s2-alerte" : ""}, tdS2(el("span", null, el("b", {text:m.nom}), el("small", {text:[m.marque, m.serie].filter(Boolean).join(" · ")}))), tdS2(String(pan), "n"), tdS2(String(x.arrets.length - pan), "n"), tdS2(fmt(r2(x.arrets.reduce(function(t, a){ return t + duree(a); }, 0)), 1), "n"),
      tdS2(der ? dmy(der.slice(0, 10)) : "—"), tdS2(cours ? badgeS2("Arrêtée", "bad") : ""), tdS2(String(x.pieces.length), "n"));
  })) : videS2("Aucun arrêt ni aucune sortie de pièce pour une machine."));
  c.appendChild(el("p", {class:"mut", text:"Les pannes et maintenances se déclarent dans « Machines et arrêts » ; les pièces de rechange se sortent dans Sorties (type « Maintenance (machine) »). Ce tableau les rassemble par machine."}));
  v.appendChild(c);
}
