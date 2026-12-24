/* =====================================================================
   GESTION DE STOCK TEK-TREND — DÉMARRAGE ET CONSOMMATION D'UNE COMMANDE EN UNE FOIS (24/12/2026)
   Règle décidée le 24/12/2026 : un inventaire donne le stock de départ ; la gestion commence avec la commande de
   février 2027. Les commandes d'avant sont considérées consommées : aucun besoin, aucune réservation, aucune sortie.
   Elles restent normales dans le suivi (production, exports, douane) : rien n'y est modifié.
   Ensuite, par commande : une seule action « Déduire du stock et clôturer ». La commande, elle, reste ouverte.
   ===================================================================== */
var STK_DEBUT_DEF = "202702";   /* modifiable dans Paramètres ; sans effet hors de GTM (page ouverte seule) */
function stkDebut(){ var c = scfg().debut; return c !== undefined && c !== null ? String(c) : HOST ? STK_DEBUT_DEF : ""; }
function lotMoisNum(lot){ var m = /(20\d\d)(0[1-9]|1[0-2])/.exec(String(lot || "")); return m ? m[1] + m[2] : ""; }
function lotAvantStock(lot){ var d = stkDebut(), m = lotMoisNum(lot); return !!d && d !== "0" && !!m && m < d; }
var CMD_MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
function moisTxt(d){ return /^\d{6}$/.test(d) ? CMD_MOIS[+d.slice(4) - 1] + " " + d.slice(0, 4) : ""; }

/* ---------- déduction ---------- */
/* ce qui reste à déduire : besoin − déjà sorti ; après une première déduction, seulement ce qui s'est ajouté depuis (complément) */
function resteADeduire(lot){
  var L = S.lots[lot] || {}, h = (L.stkClosHist || []).filter(function(x){ return x.ded && !x.annulee; }), der = L.stkClos && L.stkClos.ded ? L.stkClos.ded : h.length ? h[h.length - 1].ded : null, b = besoinsMatieres(lot), s = sortiesLot(lot), o = {};
  Object.keys(b).forEach(function(r){ var fait = Math.max(0, (s[r] || {}).tot || 0); if (der) fait = Math.max(0, ((der.bes || {})[r] || 0) + ((s[r] || {}).tot || 0) - ((der.sor || {})[r] || 0));   /* quantité réelle différente du calcul : le besoin d'alors est couvert */ o[r] = rU(r, Math.max(0, b[r].tot - fait)); });
  return o;
}
function ajoutDepuisDeduction(lot){ var L = S.lots[lot] || {}, o = {}; if (!L.stkClos || !L.stkClos.ded) return o; var r = resteADeduire(lot); Object.keys(r).forEach(function(k){ if (r[k] > 0.011) o[k] = r[k]; }); return o; }
/* sorties de toutes les étapes puis clôture du stock de la commande ; tout est contrôlé avant la première écriture */
function deduireLot(lot, qs, jeton, date){
  if (lotAvantStock(lot)) throw new Error(refusLot(lot)); var e0 = refusLot(lot); if (e0) throw new Error(e0);
  var bes = besoinsMatieres(lot), sor = sortiesLot(lot), dsp = dispoPourLot(lot), refs = Object.keys(qs).filter(function(r){ return qs[r]; }), manque = [];
  refs.forEach(function(r){ var q = qs[r]; if (isNaN(q) || q < 0) throw new Error(artNom(r) + " : quantité illisible."); if (rU(r, q) > (dsp[r] || 0) + 1e-6) manque.push(artNom(r) + " (" + fq(r, q) + " demandé, " + fq(r, Math.max(0, dsp[r] || 0)) + " disponible)"); });
  exigerProp(refs);
  if (manque.length) throw new Error("Stock insuffisant : " + manque.slice(0, 3).join(" · ") + (manque.length > 3 ? " (+" + (manque.length - 3) + ")" : "") + ". Enregistrez d'abord la réception, ou corrigez la quantité.");
  if (!refs.length && !Object.keys(sor).length) throw new Error("Aucune quantité à déduire.");
  var ids = [], reste = resteADeduire(lot);
  refs.forEach(function(r){
    var q = rU(r, qs[r]), ets = etapesSortie().map(function(e){ return e[0]; }).filter(function(e){ return (bes[r] || {})[e]; }), parts = ets.map(function(e){ return resteEtape(bes[r], sor[r], e); }), tot = parts.reduce(function(a, x){ return a + x; }, 0), fait = 0;
    if (!ets.length) ets = [etapesSortie()[0][0]]; if (!tot){ parts = ets.map(function(e, i){ return i ? 0 : 1; }); tot = 1; }
    ets.forEach(function(e, i){
      var der = parts.slice(i + 1).every(function(x){ return !x; }), x = der ? rU(r, q - fait) : rU(r, q * parts[i] / tot), id = "DED-" + jeton + "-" + ids.length; if (!parts[i] || x <= 0) return; fait = r4(fait + x);
      stkEcrire("mv", id, {id:id, d:date || today(), t:"S", ref:r, q:x, pr:propDe(r), lot:lot, et:e, doc:"Consommation de la commande", motif:Math.abs(q - (reste[r] || 0)) > 0.011 ? "quantité réelle (calculé " + fq(r, reste[r] || 0) + ")" : ""}); ids.push(id);
    });
  });
  var bt = {}, st = {}, s2 = sortiesLot(lot); Object.keys(bes).forEach(function(r){ bt[r] = r4(bes[r].tot); st[r] = r4((s2[r] || {}).tot || 0); });
  cloturerStockLot(lot, true, jeton + "C"); S.lots[lot].stkClos.ded = {ids:ids, bes:bt, sor:st};
  return ids.length;
}
/* erreur : les sorties de la déduction sont annulées par écriture inverse et le stock de la commande est rouvert */
function annulerDeduction(lot, motif){
  var c = (S.lots[lot] || {}).stkClos; if (!c || !c.ded) throw new Error("Aucune déduction à annuler."); var ids = (c.ded.ids || []).slice();
  rouvrirStockLot(lot, motif); var h = S.lots[lot].stkClosHist; h[h.length - 1].annulee = true;
  ids.reverse().forEach(function(id){ if (S.mv[id] && !mvAnnule(id)) annulerMouvement(id, motif); });
}

/* ---------- écran : une commande ---------- */
function cmdMsg(txt, btn){ return el("div", {class:"msg cmd-msg"}, el("span", {text:txt}), btn || null); }
function s2Commande(v, lot){
  var L = S.lots[lot] || {}, lec = lectureSeule(), B = besoinsCommande(lot), avant = lotAvantStock(lot), ouvert = lotStockOuvert(lot), reste = resteADeduire(lot), dsp = dispoPourLot(lot), npc = S.lines.filter(function(l){ return l.lot === lot; }).reduce(function(t, l){ return t + (+l.qty || 0); }, 0);
  var c = carteS2("Commande " + lot, "doc"), inc = taillesInconnues(lot), ins = {};
  c.appendChild(el("p", {class:"s2-info", text:fmt(npc, 0) + " pièces commandées · consommation calculée avec les marges de coupe" + (L.closed ? " · commande terminée" : "")}));
  if (inc.length) c.appendChild(el("div", {class:"msg err", text:"Taille(s) absente(s) de la nomenclature : " + inc.join(", ") + ". Leurs tissus ne sont pas comptés : complétez la nomenclature avant de déduire."}));
  if (avant) c.appendChild(cmdMsg("Commande d'avant " + moisTxt(stkDebut()) + " : considérée consommée, déjà déduite de votre stock de départ. Rien à faire ici."));
  else if (L.stkClos){
    var aj = ajoutDepuisDeduction(lot), n = Object.keys(aj).length;
    c.appendChild(cmdMsg((L.stkClos.ded ? "✔ Consommation déduite du stock le " : "Stock de la commande clôturé le ") + dmy(L.stkClos.d) + ". La commande reste ouverte dans le suivi.", lec ? null : L.stkClos.ded ? el("button", {class:"btn small sec", text:"Annuler la déduction…", onclick:function(){ demanderMotif("Annuler la déduction de " + lot, "Les quantités reviennent dans le stock et la commande redevient à déduire.", function(x){ commit(function(){ annulerDeduction(lot, x); }, "Déduction annulée, stock rétabli"); }); }}) : null));
    if (n && !lec && !L.closed) c.appendChild(cmdMsg("La commande a augmenté depuis : " + Object.keys(aj).slice(0, 3).map(function(r){ return artNom(r) + " " + fq(r, aj[r]); }).join(", ") + (n > 3 ? "…" : "") + ".", el("button", {class:"btn small", text:"Déduire le complément", onclick:function(){ commit(function(){ rouvrirStockLot(lot, "complément de la commande"); }, "Vérifiez puis déduisez le complément"); }})));
  }
  if (!B.length){ c.appendChild(videS2("Pas de consommation connue pour cette commande.")); v.appendChild(c); return; }
  var Q = (ui.dedQ && ui.dedQ.lot === lot) ? ui.dedQ.q : (ui.dedQ = {lot:lot, q:{}}).q, manq = 0;
  var heads = [["Matière", ""]].concat(ouvert ? [["À déduire", "n"], ["État", ""]] : [["Consommation", "n"], ["Déduit", "n"]]);
  var t = tbTable(heads, tbRanger(B), function(l){
    var ref = l.ref, tr = el("tr", {"data-ref":ref}, tdS2(el("span", null, el("b", {text:l.des}), ouvert ? el("small", {text:"consommation " + qS2(ref, l.th) + (l.sorti ? " · déjà sorti " + qS2(ref, l.sorti) : "")}) : null, ouvert ? el("small", {text:"disponible " + qS2(ref, Math.max(0, dsp[ref] || 0))}) : el("small", {text:ref}))));
    if (!ouvert){ tr.appendChild(tdS2(qS2(ref, l.th), "n")); tr.appendChild(tdS2(l.sorti ? qS2(ref, l.sorti) : "—", "n b")); return tr; }
    var d = Math.max(0, dsp[ref] || 0), i = el("input", {type:"text", inputmode:"decimal", class:"s2-inv-q", "aria-label":"À déduire " + l.des}), et = el("td"); i.value = Q[ref] !== undefined ? Q[ref] : String(reste[ref] || 0).replace(".", ","); i.disabled = lec; ins[ref] = i;
    var maj = function(){ var q = qteStricte(i.value) || 0, ko = isNaN(q) || q > d + 1e-6; et.innerHTML = ""; et.appendChild(badgeS2(isNaN(q) ? "Illisible" : ko ? "Manque " + qS2(ref, r4(q - d)) : q ? "OK" : "—", ko ? "bad" : q ? "ok" : "gris")); }; i.addEventListener("input", function(){ Q[ref] = i.value; maj(); }); maj(); if ((reste[ref] || 0) > d + 1e-6) manq++;
    tr.appendChild(tdS2(i, "n")); tr.appendChild(et); return tr;
  }); t.firstChild.classList.add("tbx-cmd"); c.appendChild(t);
  if (ouvert && !lec){
    if (manq) c.appendChild(el("p", {class:"msg err", text:manq + " matière(s) manquent en stock. Enregistrez leur réception avant de déduire."}));
    c.appendChild(el("p", {class:"mut s2-note", text:"Les quantités sont calculées ; corrigez-les si la consommation réelle est différente."}));
    c.appendChild(el("div", {class:"actions aff-pied"}, manq ? el("button", {class:"btn sec", text:"Saisir une réception", onclick:function(){ stockAller("rec"); ui.s2Form = "E"; render(); }}) : null, el("button", {class:"btn", text:"✔ Déduire du stock et clôturer", onclick:function(){
      var qs = {}, ko = ""; Object.keys(ins).forEach(function(r){ var q = qteStricte(ins[r].value); if (q !== null && (isNaN(q) || q < 0)) ko = r; qs[r] = q || 0; }); if (ko){ toast(artNom(ko) + " : quantité illisible."); return; }
      var m = Object.keys(qs).filter(function(r){ return rU(r, qs[r]) > (dispoPourLot(lot)[r] || 0) + 1e-6; }); if (m.length){ toast("Stock insuffisant : " + m.slice(0, 3).map(artNom).join(", ") + ". Enregistrez d'abord la réception."); return; }
      var jt = nid("J"), nb = Object.keys(qs).filter(function(r){ return qs[r]; }).length;
      confirmerS2("Déduire la consommation de " + lot, [["Matières déduites du stock", String(nb)], ["Attention", inc.length ? "taille(s) sans nomenclature : " + inc.join(", ") : ""]], "Le stock diminue maintenant et le besoin de cette commande disparaît. La commande reste ouverte dans le suivi. Vous pourrez annuler.", function(){ commit(function(){ deduireLot(lot, qs, jt); ui.dedQ = null; }, "Consommation déduite, stock de la commande clôturé"); });
    }})));
  }
  v.appendChild(c);
}
/* liste des commandes gérées, puis la commande choisie ; l'ancien écran détaillé reste sous « Détails et autres actions » */
function s2Production(v){
  var tous = sortedUnique(S.lines.map(function(l){ return l.lot; })).filter(lotReady), ger = tous.filter(function(l){ return !lotAvantStock(l); }), anc = tous.length - ger.length, c = carteS2("Consommation des commandes", "doc");
  if (stkDebut() && stkDebut() !== "0") c.appendChild(cmdMsg("Stock géré à partir de " + moisTxt(stkDebut()) + "." + (anc ? " Les " + anc + " commande(s) d'avant sont considérées consommées." : ""), lectureSeule() ? null : el("button", {class:"btn small sec", text:"Changer", onclick:function(){ stockAller("par"); }})));
  if (!ger.length){ c.appendChild(videS2("Aucune commande à gérer pour l'instant. Dès que la première sera validée dans le suivi, sa consommation apparaîtra ici.")); v.appendChild(c); return; }
  var ouv = ger.filter(lotStockOuvert), lot = ger.indexOf(ui.s2Lot) >= 0 ? ui.s2Lot : ouv[0] || ger[ger.length - 1];
  c.appendChild(el("div", {class:"s2-cmd-etat"}, ger.slice().reverse().slice(0, 24).map(function(x){ var o = lotStockOuvert(x); return el("button", {class:"s2-pill " + (o ? "bad" : "ok") + (x === lot ? " on" : ""), text:x + (o ? " · à déduire" : " ✓"), onclick:function(){ ui.s2Lot = x; render(true); }}); })));
  v.appendChild(c); s2Commande(v, lot);
  var d = el("details", {class:"card cmd-det"}, el("summary", {text:"Détails et autres actions (réserver, sortie partielle, coefficients, historique)"})); if (ui.cmdDet) d.open = true; d.addEventListener("toggle", function(){ ui.cmdDet = d.open; }); ui.s2Lot = lot; s2ProductionDetail(d); v.appendChild(d);
}

/* ---------- fin de la mise en route (24/12/2026) ----------
   Dès que le fichier du stock est chargé, « Mettre à zéro » et l'import du stock initial disparaissent et sont refusés.
   Quand le stock et la consommation sont chargés sans erreur, tous les boutons de chargement disparaissent (export et consultation restent).
   Paramètres › « Rouvrir » les réaffiche jusqu'au prochain chargement ; la remise à zéro, elle, ne revient pas. */
function chargeStock(){ var rz = razDerniere(); return Object.keys(S.scfg || {}).map(function(k){ return S.scfg[k]; }).filter(function(x){ return x && x.type === "xls" && !x.raz && !x.restaure && (x.refs || []).length && x.ts > rz; }); }
function chargeConso(){ return consoImports().map(function(k){ return S.scfg[k]; }).filter(function(x){ return !x.restaure; }); }
function stockCharge(){ return chargeStock().length > 0; }
function miseEnRouteFinie(){
  var der = function(L){ return L.sort(function(a, b){ return b.ts - a.ts; })[0]; }, s = der(chargeStock()), c = der(chargeConso()); if (!s || !c || s.ko || c.ko) return false;
  return !(scfg().rouvert > Math.max(s.ts, c.ts));
}
function exigerChargementOuvert(){ if (miseEnRouteFinie()) throw new Error("Les fichiers de départ sont déjà chargés. Pour en charger un autre : Paramètres › Rouvrir le chargement."); }

/* ---------- mise en route : affichée tant que le stock de départ n'est pas complet ---------- */
function s2Demarrage(v){
  if (lectureSeule() || miseEnRouteFinie()) return; var act = Object.keys(S.mat).filter(stkActif), conf = act.filter(function(r){ return !propDefini(r); }).length, L = stockLignes().filter(function(l){ return l.actif; });
  var et = function(p){ var x = L.filter(function(l){ return l.pr === p; }); return {n:x.length, f:x.filter(function(l){ return !l.jamais; }).length}; }, P = et("PERCKO"), T = et("TEK-TREND"); if (!conf && P.f === P.n && T.f === T.n) return;
  var c = carteS2("Mise en route du stock", "ok"), lg = function(n, fait, txt, sous, bt, go){ return el("div", {class:"cmd-et" + (fait ? " ok" : "")}, el("b", {class:"cmd-num", text:fait ? "✓" : String(n)}), el("div", null, el("b", {text:txt}), el("small", {text:sous})), fait ? null : el("button", {class:"btn small", text:bt, onclick:go})); };
  var cpt = function(p){ return function(){ ui.invVue = "compter"; ui.invF = {pr:p}; stockAller("inv"); }; };
  c.appendChild(lg(1, !conf, "Vérifier les articles", conf ? conf + " propriétaire(s) à enregistrer" : "tous les propriétaires sont enregistrés", "Ouvrir", function(){ stockAller("art"); }));
  c.appendChild(lg(2, P.n && P.f === P.n, "Compter le stock PERCKO", P.f + " article(s) compté(s) sur " + P.n, "Compter", cpt("PERCKO")));
  c.appendChild(lg(3, T.n && T.f === T.n, "Compter le stock TEK-TREND", T.f + " article(s) compté(s) sur " + T.n, "Compter", cpt("TEK-TREND")));
  var cs = consoImports().some(function(k){ return !S.scfg[k].restaure; }); c.appendChild(lg(4, cs, "Vérifier la consommation par modèle", cs ? "fichier enregistré" : "sous-vêtements, brassières, exosquelettes", "Ouvrir", function(){ stockAller("art"); ui.s2Vue = "conso"; render(); }));
  c.appendChild(el("div", {class:"msg cmd-msg"}, el("span", {text:"Ou tout en une fois : exporter, remplir dans Excel, renvoyer."}), el("button", {class:"btn small", text:"📗 Fichier Excel", onclick:function(){ stockAller("art"); ui.s2Vue = "xls"; render(); }})));
  if (moisTxt(stkDebut())) c.appendChild(el("p", {class:"mut s2-note", text:"Ensuite, la gestion commence avec la commande de " + moisTxt(stkDebut()) + ". Les commandes d'avant ne demandent rien."}));
  v.appendChild(c);
}
