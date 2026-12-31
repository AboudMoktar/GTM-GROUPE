#!/usr/bin/env node
// Gestion de stock TEK-TREND (vue ?vue=stock du suivi) : propriétaires, stock disponible, mouvements, fiche article, écrans (données d'essai).
// Lancement (dans tests/) : node stock-tek.js   ·   captures : CAPTURES=/tmp/dossier node stock-tek.js
'use strict';
const {chromium} = require('playwright'); const serveur = require(__dirname + '/serveur.js');
const CAP = process.env.CAPTURES || '';
(async () => {
  const s = serveur.demarrer(8791), b = await chromium.launch(), p = await b.newPage({viewport:{width:1366, height:900}}); const err = []; p.on('pageerror', e => err.push(e.message));
  await p.goto('http://localhost:8791/suivi-commandes.html?vue=stock'); await p.waitForFunction(() => typeof S === 'object' && typeof stockVue === 'function' && typeof etatStock === 'function' && !!S.mat && !!S.sp);
  const r = await p.evaluate(() => {
    const out = [];
    S.mat['ESS-FIL-NOIR'] = ['Fil polyester noir (essai)', 'Accessoire', 'cône'];
    S.mat['ESS-TISSU-A'] = ['Tissu essai A', 'Tissu', 'm'];
    S.mat['ESS-PIECE'] = ['Courroie machine (essai)', 'Accessoire', 'pièce'];
    S.sp['ESS-FIL-NOIR'] = {prop:'TEK-TREND', seuil:10, prix:2.5};
    S.sp['ESS-TISSU-A'] = {prop:'PERCKO', seuil:5};
    S.sp['ESS-PIECE'] = {prop:'TEK-TREND', seuil:1, pfam:['Brassière'], delai:7};
    const mv = (id, o) => { S.mv[id] = Object.assign({id, d:'2026-11-20', ts:Date.now()}, o); };
    mv('m1', {t:'E', ref:'ESS-FIL-NOIR', q:30});
    mv('m2', {t:'S', ref:'ESS-FIL-NOIR', q:8, st:'production'});
    mv('m3', {t:'E', ref:'ESS-TISSU-A', q:100});
    mv('m4', {t:'E', ref:'ESS-TISSU-A', q:20, pr:'TEK-TREND'});   // même référence, quantité TEK-TREND
    mv('m5', {t:'Q', ref:'ESS-TISSU-A', q:15});                    // quarantaine (propriétaire de l'article : PERCKO)
    mv('m6', {t:'T', ref:'ESS-TISSU-A', q:10, emp:'Magasin', emp2:'Atelier'});
    const L = stockLignes(), l = (ref, pr) => L.filter(x => x.ref === ref && x.pr === pr)[0] || {};
    out.push(['physique par propriétaire', l('ESS-TISSU-A', 'PERCKO').phys === 100 && l('ESS-TISSU-A', 'TEK-TREND').phys === 20]);
    out.push(['une seule fiche article pour deux propriétaires', Object.keys(S.mat).filter(k => k === 'ESS-TISSU-A').length === 1]);
    out.push(['quarantaine : physique inchangé, disponible réduit', l('ESS-TISSU-A', 'PERCKO').ind === 15 && l('ESS-TISSU-A', 'PERCKO').dispo === 85]);
    out.push(['transfert sans effet sur la quantité', physiques()['ESS-TISSU-A'] === 120]);
    out.push(['sortie déduite', l('ESS-FIL-NOIR', 'TEK-TREND').phys === 22 && l('ESS-FIL-NOIR', 'TEK-TREND').dispo === 22]);
    mv('m7', {t:'S', ref:'ESS-FIL-NOIR', q:14, st:'maintenance'});
    const l2 = stockLignes().filter(x => x.ref === 'ESS-FIL-NOIR')[0];
    out.push(['alerte sous le minimum', l2.phys === 8 && l2.sousSeuil && stkStatut(l2)[0] === 'Sous le minimum']);
    annulerMouvement('m7', 'essai');
    out.push(['annulation par écriture inverse (rien effacé)', !!S.mv['m7'] && !!S.mv['m7-X'] && stockLignes().filter(x => x.ref === 'ESS-FIL-NOIR')[0].phys === 22]);
    out.push(['libellés des mouvements', nomType({t:'Q', q:-3}) === 'Sortie de quarantaine' && nomType({t:'S', st:'maintenance'}) === 'Sortie · Maintenance (machine)' && nomType({t:'A', st:'regul'}) === 'Régularisation']);
    out.push(['catégories : base + paramètres', stkCats().indexOf('Tissu') === 0 && stkCats().indexOf('Pièce de rechange') >= 0]);
    // écrans : chaque section s'affiche
    const secs = STK_SECS.map(x => x[0]), ko = [];
    secs.forEach(sec => { try { stockAller(sec); if (!document.querySelector('#view .s2-carte, #view .s2-kpis')) ko.push(sec); } catch (e) { ko.push(sec + ':' + e.message); } });
    out.push(['les 11 sections s\'affichent (Maintenance masquée)', ko.length === 0 ? true : (console.log(ko), false)]);
    stockAller('tb');
    out.push(['tableau de bord : KPI réels', document.querySelectorAll('.s2-k').length === 4 && /Références actives/.test(document.querySelector('.s2-kpis').textContent)]);
    out.push(['en-tête et onglets du suivi masqués', getComputedStyle(document.querySelector('#app>header')).display === 'none' && getComputedStyle(document.getElementById('tabs')).display === 'none']);
    // fiche article : les autres réglages sont conservés
    ui.stEdit = 'ESS-PIECE'; stockAller('art'); ui.stEdit = 'ESS-PIECE'; render();
    const champs = document.querySelectorAll('.s2-ch input');
    const iRF = Array.from(document.querySelectorAll('.s2-ch')).filter(c => /Référence fournisseur/.test(c.textContent))[0].querySelector('input'); iRF.value = 'REF-F-1';
    Array.from(document.querySelectorAll('.s2-pied-f .btn')).filter(x => /Enregistrer/.test(x.textContent))[0].click();
    const sp = S.sp['ESS-PIECE'];
    out.push(['fiche article enregistrée sans perdre les réglages ' , champs.length > 5 && sp.refF === 'REF-F-1' && sp.delai === 7 && sp.pfam && sp.pfam[0] === 'Brassière' && sp.prop === 'TEK-TREND']);
    return out;
  });
  // besoins par commande : le détail (conso unitaire × pièces à couper) redonne exactement les besoins de la nomenclature
  r.push(...await p.evaluate(() => {
    const out = []; normaliserAssemblage(); if (appliquerMajNomenclature()) assurerTissus(); majBrassiere(); giletRenewCult();
    ['S', 'M', 'L', 'XL', 'XXL'].forEach(z => { if (!S.nomen.some(n => n.lib === 'BRASSIÈRE A-B' && n.size === z)) S.nomen.push({model:'BRASSIÈRE', lib:'BRASSIÈRE A-B', size:z, t1:'Renew Cult Noir', t2:'', cc:0, ca:0.287, ca2:0, colle:0}); });
    if (!S.nomen.some(n => n.lib === 'EXOSQUELETTE')) S.nomen.push({model:'EXOSQUELETTE', lib:'EXOSQUELETTE', size:'TU', t1:'', t2:'', cc:0, ca:0, ca2:0, colle:0});
    const L = (id, lib, sz, q) => ({id, lot:'PK202612-1', year:2026, client:'NEOLYS', model:modelOf(lib), lib, size:sz, qty:q, cc:0});
    S.lines.push(L('P1', 'PHARMA_HOMME COL V NOIR', 'M', 100), L('P2', 'PHARMA_HOMME COL V NOIR', 'XXXL', 40), L('G1', 'Gilet homme noir', 'L', 60), L('B1', 'BRASSIÈRE A-B', 'M', 50), L('E1', 'EXOSQUELETTE', 'TU', 20));
    S.lots['PK202612-1'] = {ready:'2026-11-29'};
    const a = besoinsMatieres('PK202612-1'), d = besoinsDetail('PK202612-1'); let ko = [];
    Object.keys(a).forEach(r => Object.keys(a[r]).forEach(e => { if (e === 'tot') return; const t = r2((d[r] && d[r][e] || []).reduce((x, y) => x + y.q, 0)); if (Math.abs(t - a[r][e]) > 0.02) ko.push(r + '/' + e + ' ' + t + '≠' + a[r][e]); }));
    out.push(['détail des consommations = besoins de la commande (' + Object.keys(a).length + ' matières)' + (ko.length ? ' : ' + ko.slice(0, 6).join(' | ') : ''), ko.length === 0]);
    const pc = (d['ADH-VIX1711C-175'] || {}).GADH || [];
    out.push(['conso unitaire par taille (colle Pharma XXXL 0,33)', pc.some(x => x.size === 'XXXL' && x.cu === 0.33)]);
    // coefficients figés : une modification de la nomenclature ne change pas les besoins d'une commande validée
    coefFiger('PK202612-1'); const avant = besoinsMatieres('PK202612-1')['PAC-PACK-PHARMA-HOMME'].tot;
    S.bom['PHARMA_HOMME COL V NOIR'].filter(b => b[0] === 'PAC-PACK-PHARMA-HOMME')[0][2] = 2;
    out.push(['coefficients figés à la validation', besoinsMatieres('PK202612-1')['PAC-PACK-PHARMA-HOMME'].tot === avant]);
    coefFiger('PK202612-1', 'essai'); out.push(['mise à jour volontaire des coefficients (historique gardé)', besoinsMatieres('PK202612-1')['PAC-PACK-PHARMA-HOMME'].tot === avant * 2 && S.lots['PK202612-1'].coef.hist.length === 1]);
    S.bom['PHARMA_HOMME COL V NOIR'].filter(b => b[0] === 'PAC-PACK-PHARMA-HOMME')[0][2] = 1; coefFiger('PK202612-1', 'retour');
    // réservations : distinctes de la sortie, sans effet sur le stock physique
    const R = 'PAC-PACK-PHARMA-HOMME', th = besoinsMatieres('PK202612-1')[R].tot;   // 100 + 40 → pièces à couper
    { let ndf = ''; S.mv['init0'] = {id:'init0', d:'2026-11-28', t:'E', ref:R, q:1, ts:1}; try { reserverLot('PK202612-1', 'RES0', false); } catch (e) { ndf = e.message; } delete S.mv.init0; out.push(['propriétaire non défini : aucun nouveau mouvement', /Propriétaire non défini/.test(ndf)]); }
    Object.keys(S.mat).forEach(x => { if (!propDefini(x)) S.sp[x] = Object.assign({}, S.sp[x], {prop:'PERCKO'}); });
    S.mv['init1'] = {id:'init1', d:'2026-11-28', t:'E', ref:R, q:100, ts:1};
    const ph0 = physiques()[R]; reserverLot('PK202612-1', 'RES1', false);
    out.push(['réserver : limité au stock libre, physique inchangé', reservesLot('PK202612-1')[R] === 100 && physiques()[R] === ph0 && etatStock().arts.filter(a => a.ref === R)[0].dispo === 0]);
    let refus = false; try { reserverLot('PK202612-1', 'RES1', false); } catch (e) { refus = true; }
    out.push(['pas de double réservation (même jeton ou rien de libre)', refus]);
    enregistrerSortie('S', 'PK202612-1', 'EMB', '2026-11-29', '', '', {[R]:30}, false, 'SOR1');
    out.push(['la sortie consomme la réservation', reservesLot('PK202612-1')[R] === 70 && physiques()[R] === 70]);
    const lg = besoinsCommande('PK202612-1').filter(l => l.ref === R)[0];
    out.push(['besoins de la commande : théorique, sorti, réservé, disponible, manquant', lg.th === th && lg.sorti === 30 && lg.res === 70 && lg.dispo === 0 && lg.manque === r2(th - 30 - 70) && lg.cuMin === 1 && lg.pcs > 0]);
    cloturerStockLot('PK202612-1', true, 'CLO1');
    const cl = S.lots['PK202612-1'].stkClos;
    out.push(['clôture « ajuster = oui » : réservations libérées, consommation et écart enregistrés, stock inchangé', !Object.keys(reservesLot('PK202612-1')).length && cl.ajuste && cl.lignes[R].conso === 30 && cl.lignes[R].ecart === r2(30 - th) && physiques()[R] === 70 && mvListe().some(m => m.t === 'V' && m.q === -70)]);
    delete S.lots['PK202612-1'].stkClos;
    // import du stock initial : aperçu, anomalies, entrées traçables, pas de double import
    const H = ['Code article', 'Désignation', 'Catégorie', 'Propriétaire', 'Unité', 'Quantité physique', 'Emplacement', 'N° de lot', 'Commentaire'];
    const A = analyserImport([{name:'Stock initial', rows:[['titre'], [], H,
      ['ESS-FIL-NOIR', '', '', '', 'cône', 12, 'Rayon 1', '', ''],
      ['ESS-FIL-NOIR', '', '', '', 'cône', 3, 'Rayon 1', '', ''],
      ['INCONNU-1', '', '', '', 'm', 5, '', '', ''],
      ['ESS-TISSU-A', '', '', '', 'kg', 5, '', '', ''],
      ['ESS-TISSU-A', '', '', 'TEK-TREND', 'm', '40,5', 'Magasin', 'L-77', ''],
      ['ESS-TISSU-A', '', '', 'PERCKO', 'm', '40,5', 'Magasin', 'L-77', ''],
      ['ESS-PIECE', '', '', '', '', -2, '', '', ''],
      ['ESS-PIECE', '', '', '', '', '', '', '', '']]}]);
    const st = A.lignes.map(l => l.statut).join(',');
    out.push(['import : contrôles (doublon, inconnue, unité, propriétaire, négatif, vide) ' + st, st === 'avert,erreur,erreur,erreur,erreur,ok,erreur,vide' && A.lignes[5].q === 40.5]);
    out.push(['import : autre propriétaire refusé (article séparé)', /appartient à PERCKO/.test(A.lignes[4].msgs.join())]);
    out.push(['import : ligne en double jamais validée d\'office (à cocher)', !impPrise(A.lignes[0]) && A.lignes.filter(impPrise).length === 1]); A.lignes[0].valide = true;
    const p0 = physiques()['ESS-FIL-NOIR'] || 0, n = importerStockInitial(A, 'essai.xlsx', 'IMP1');
    const mi = mvListe().filter(m => m.st === 'init');
    out.push(['import : une entrée « Stock initial » par ligne valide, propriétaire et emplacement gardés', n === 2 && mi.length === 2 && physiques()['ESS-FIL-NOIR'] === r2(p0 + 12) && mi.some(m => m.pr === 'PERCKO' && m.ref === 'ESS-TISSU-A' && m.des && m.un === 'm' && m.emp === 'Magasin' && m.lotN === 'L-77') && S.scfg['imp-IMP1'].lignes === 2]);
    let dbl = false; try { importerStockInitial(A, 'essai.xlsx', 'IMP1'); } catch (e) { dbl = true; }
    out.push(['import : pas de double import', dbl && mvListe().filter(m => m.st === 'init').length === 2]);
    const gm = modeleImportGrid(); out.push(['modèle d\'import : une ligne par article', gm.rows.length >= Object.keys(S.mat).length + 4]);
    // état de consommation PERCKO : quantités à couper × coefficients figés = besoins de la commande
    const D = etatPerckoDonnees('PK202612-1', false), bm = besoinsMatieres('PK202612-1');
    out.push(['état PERCKO : totaux = besoins théoriques de la commande', Object.keys(bm).every(r => Math.abs((D.tot[r] || 0) - bm[r].tot) < 0.05) && D.produits.length === 5]);
    let okDoc = true; try { pdfBuild([etatPerckoGrid(D)]); xlsxBuild([{name:'Etat', grid:etatPerckoGrid(D)}]); } catch (e) { okDoc = e.message; }
    out.push(['état PERCKO : PDF et Excel générés ' + (okDoc === true ? '' : okDoc), okDoc === true]);
    // fiche douane : exports partiels d'une même commande, sans double comptage
    S.exports = [{id:'X1', n:12, d:'2026-12-10', cl:'NEOLYS', st:'fini', cartons:[{id:'c1', n:1, it:[['P1', 50, 'PK202612-1']]}]},
                 {id:'X2', n:13, d:'2026-12-20', cl:'NEOLYS', st:'cours', cartons:[{id:'c2', n:1, it:[['P1', 40, 'PK202612-1'], ['G1', 60, 'PK202612-1']]}, {id:'c3', n:2, it:[['P2', 10, 'PK202612-1']]}]}];
    const F1 = ficheDouaneDonnees(S.exports[0]), F2 = ficheDouaneDonnees(S.exports[1]);
    out.push(['douane : quantité exportée × coefficient (pack 1 par pièce, colle M 0,22)', F1.tot['PAC-PACK-PHARMA-HOMME'] === 50 && F1.tot['ADH-VIX1711C-175'] === r2(50 * 0.22) && F2.tot['PAC-PACK-PHARMA-HOMME'] === 50 && F2.tot['PAC-PACK-GILET-NOIR'] === 60]);
    out.push(['douane : exports partiels séparés (P1 : 50 puis 40, jamais 90 deux fois)', F1.produits[0].q === 50 && F2.produits.filter(p => p.lib === 'PHARMA_HOMME COL V NOIR' && p.size === 'M')[0].q === 40 && !F2.fini]);
    let okD = true; try { pdfBuild([ficheDouaneGrid(F2)]); xlsxBuild([{name:'Douane', grid:ficheDouaneGrid(F2)}]); } catch (e) { okD = e.message; }
    out.push(['douane : PDF (zones signature, visa, cachet) ' + (okD === true ? '' : okD), okD === true && JSON.stringify(ficheDouaneGrid(F2).rows.map(r => r && r.cells && r.cells.map(c => c && c.v))).indexOf('Visa du douanier') >= 0]);
    // une page, totaux des tissus, colles et packs seulement (31/12/2026)
    const D9 = JSON.parse(JSON.stringify(F2)); Object.keys(S.mat).filter(r => douFamille(r, artNom(r)) || r === 'PAC-SAC-LAVAGE' || r === 'FIL-EPIC120-9700').forEach(r => { D9.tot[r] = 10; }); const pages = z => (String.fromCharCode(...pdfBuild([z]).slice(0, 4)) && Array.from(pdfBuild([z])).map(x => String.fromCharCode(x)).join('').match(/\/Type\s*\/Page\b/g) || []).length, G9 = ficheDouaneGrid(D9), v9 = G9.rows.map(r => ((r && r.cells) || []).map(x => x && x.v)), refs9 = v9.map(x => x[0]).filter(x => S.mat[x]);
    out.push(['douane : une seule page même avec toutes les matières', pages(G9) === 1 && refs9.length > 25]);
    out.push(['douane : tissus, colles et packs seulement, avec totaux, sans détail', refs9.every(r => S.mat[r][1] === 'Tissu' || /^(TIS|ADH|PAC-PACK)-/.test(r)) && refs9.indexOf('PAC-SAC-LAVAGE') < 0 && ['Total tissus', 'Total colles et adhésifs', 'Total packs'].every(x => v9.some(l => l[0] === x)) && !v9.some(l => l.indexOf('Taille') >= 0 || l.indexOf('Coefficient') >= 0)]);
    { const z = douResume(F2).find(x => x.k === 'pack'); out.push(['douane : total des packs = somme des packs', z.tot[0].q === z.lignes.reduce((a, x) => a + x.q, 0) && z.tot[0].q === 110]); }
    { const nat0 = S.exports.map(e => [e.d, e.cl]); S.exports[1].d = S.exports[0].d; S.exports[1].cl = 'ALLOGA'; const J = douMemeJour(S.exports[1]).map(ficheDouaneDonnees), gj = ficheDouaneGrid(J), w = gj.rows.map(r => ((r && r.cells) || []).map(x => x && x.v)), lp = w.find(l => l[0] === 'Total packs'), t1 = ficheDouaneGrid(J[1]).rows[0].cells[1].v;
      out.push(['douane : une fiche par export, destination en titre ; page commune NEOLYS + ALLOGA avec total', /ALLOGA/.test(t1) && !/NEOLYS/.test(t1) && pages(gj) === 1 && w.some(l => l[4] === 'N°12 NEOLYS' && l[5] === 'N°13 ALLOGA' && l[6] === 'Total') && lp[4] === 50 && lp[5] === 110 && lp[6] === 160]);
      S.exports.forEach((e, i) => { e.d = nat0[i][0]; e.cl = nat0[i][1]; }); }
    archiverDoc('douane', 'X2', 'pdf', F2); out.push(['archive des éditions par export', stkDocs().some(d => d.type === 'douane' && d.cle === 'X2' && d.D.tot['PAC-PACK-GILET-NOIR'] === 60)]);
    // Sorties de la Gestion de stock : commande choisie, conso unitaire affichée
    window.parent.STOCK_ALLER = null; ui.stk = null; stockAller('sor'); ui.stLot = 'PK202612-1'; ui.stDest = 'GADH'; render();
    { const ins = Array.from(document.querySelectorAll('#view .s2-ancien input.ed')), bm2 = besoinsMatieres('PK202612-1'), so2 = sortiesLot('PK202612-1');
      const attendu = Object.keys(bm2).filter(r => bm2[r].GADH).map(r => r2(Math.max(0, bm2[r].GADH - ((so2[r] || {}).GADH || 0)))).filter(x => x > 0);
      out.push(['sortie : quantités théoriques proposées d\'office (' + ins.length + ' matières)', ins.length > 0 && ins.length === attendu.length && ins.every(i => +i.value > 0)]); }
    out.push(['sortie par commande en tête des Sorties, avec la conso unitaire', !!document.querySelector('#view .s2-ancien details.cu-det') && /Conso unitaire/.test(document.querySelector('#view .s2-ancien').textContent)]);
    return out;
  }));
  // saisie d'une sortie avec confirmation et contrôle de quantité
  await p.evaluate(() => { stockAller('sor'); ui.s2Form = 'S'; render(); });
  await p.fill('.s2-ch input[data-lc-liste="s2-dl-art"]', 'ESS-FIL-NOIR'); await p.dispatchEvent('.s2-ch input[data-lc-liste="s2-dl-art"]', 'change');
  const qte = p.locator('.s2-ch', {hasText:'Quantité'}).locator('input'); await qte.fill('500');
  await p.click('text=Vérifier et valider');
  r.push(['sortie supérieure au disponible refusée', await p.evaluate(() => !document.querySelector('.s2-modale'))]);
  await qte.fill('5'); await p.click('text=Vérifier et valider');
  r.push(['sortie hors commande sans motif refusée', await p.evaluate(() => !document.querySelector('.s2-modale'))]);
  await p.locator('.s2-ch', {hasText:'Motif'}).locator('input').fill('essai atelier'); await p.click('text=Vérifier et valider');
  r.push(['confirmation avant validation', await p.locator('.s2-modale').isVisible()]);
  await p.click('.s2-modale button:has-text("Confirmer")');
  r.push(['sortie enregistrée une seule fois', await p.evaluate(() => mvListe().filter(m => m.t === 'S' && m.ref === 'ESS-FIL-NOIR' && m.q === 5 && m.pr === 'TEK-TREND' && !!m.h).length === 1 && stockLignes().filter(x => x.ref === 'ESS-FIL-NOIR')[0].phys === 29)]);   // 22 + 12 (import) − 5
  if (CAP){
    for (const [sec, nom] of [['tb', 'tableau'], ['art', 'articles'], ['etat', 'stock'], ['mv', 'mouvements']]){
      await p.evaluate(x => stockAller(x), sec); await p.waitForTimeout(150); await p.screenshot({path:`${CAP}/stock-${nom}-pc.png`, fullPage:true});
    }
    await p.evaluate(() => { stockAller('sor'); ui.stLot = 'PK202612-1'; ui.stDest = 'CONF'; render(); const d = document.querySelector('details.cu-det'); if (d) d.open = true; }); await p.waitForTimeout(150); await p.screenshot({path:`${CAP}/stock-sorties-commande-pc.png`, fullPage:true});
    await p.evaluate(() => { try { reserverLot('PK202612-1', 'RESCAP', false); } catch (e) {} ui.s2Lot = 'PK202612-1'; stockAller('prod'); }); await p.waitForTimeout(150); await p.screenshot({path:`${CAP}/stock-besoins-commande-pc.png`, fullPage:true});
    await p.evaluate(() => { stockAller('rec'); const H = ['Code article', 'Désignation', 'Catégorie', 'Propriétaire', 'Unité', 'Quantité physique', 'Emplacement', 'N° de lot'];
      ui.s2Vue = 'import'; ui.s2Imp = {nom:'Stock_initial_essai.xlsx', jeton:'CAP', A:analyserImport([{name:'Stock initial', rows:[H, ['ESS-FIL-NOIR', '', '', '', 'cône', 12, 'Rayon 1', ''], ['ESS-TISSU-A', '', '', 'TEK-TREND', 'm', 40.5, 'Magasin', 'L-77'], ['ESS-TISSU-A', '', '', '', 'kg', 5, '', ''], ['INCONNU-1', '', '', '', 'm', 5, '', ''], ['ESS-PIECE', '', '', '', '', '', '', '']]}])}; render(); });
    await p.waitForTimeout(150); await p.screenshot({path:`${CAP}/stock-import-apercu-pc.png`, fullPage:true}); await p.evaluate(() => { ui.s2Imp = null; ui.s2Vue = null; });
    await p.evaluate(() => { ui.s2Rap = 'douane'; ui.s2Exp = 'X2'; stockAller('rap'); }); await p.waitForTimeout(150); await p.screenshot({path:`${CAP}/stock-fiche-douane-pc.png`, fullPage:true});
    await p.evaluate(() => { ui.s2Rap = 'percko'; ui.s2Lot = 'PK202612-1'; stockAller('rap'); }); await p.waitForTimeout(150); await p.screenshot({path:`${CAP}/stock-etat-percko-pc.png`});
    const pdfs = await p.evaluate(() => { const F2 = ficheDouaneDonnees(S.exports[1]); return logoTekJpg().then(img => { const g = ficheDouaneGrid(F2); if (img) g.img = img; else g.anchors = null; const g2 = etatPerckoGrid(etatPerckoDonnees('PK202612-1', false)); if (img) g2.img = img; else g2.anchors = null; return [Array.from(pdfBuild([g])), Array.from(pdfBuild([g2]))]; }); });
    require('fs').writeFileSync(`${CAP}/fiche-douane-essai.pdf`, Buffer.from(pdfs[0])); require('fs').writeFileSync(`${CAP}/etat-percko-essai.pdf`, Buffer.from(pdfs[1]));
    await p.setViewportSize({width:390, height:844}); await p.evaluate(() => stockAller('tb')); await p.waitForTimeout(150); await p.screenshot({path:`${CAP}/stock-tableau-mobile.png`, fullPage:true});
  }
  // dans GTM : carte d'accueil, barre latérale à 12 sections, iframe vue=stock pilotée par la barre
  for (const [larg, haut, nom] of [[1440, 900, 'pc'], [390, 844, 'mobile']]){
    const ctx = await b.newContext({viewport:{width:larg, height:haut}, serviceWorkers:'block'}), q = await ctx.newPage();
    q.on('pageerror', e => { if (!/firebase/i.test(e.message)) err.push(e.message); });
    await q.route(u => !String(u).startsWith('http://localhost'), rt => rt.abort());
    await q.goto('http://localhost:8791/index.html'); await q.waitForFunction(() => typeof renderShell === 'function' && typeof renderStockFrame === 'function', null, {timeout:20000});
    const g = await q.evaluate(() => {
      currentUser = {username:'admin', nom:'Administrateur', role:'admin', profil:'sysadmin', groupe:true, societes:{tek:true, gadh:true, mgt:true}}; activeSociete = 'tek';
      return {mods:modulesDeSociete('tek')};
    });
    if (nom === 'pc') r.push(['module « stock » proposé dans TEK-TREND', g.mods.indexOf('stock') >= 0]);
    await q.evaluate(() => { activeModule = 'stock'; renderShell(); nav('stock-tb'); });
    await q.waitForFunction(() => { const f = document.getElementById('stock-frame'); return f && f.contentWindow && f.contentWindow.document.querySelector('.s2-kpis'); }, null, {timeout:20000});
    if (nom === 'pc'){
      r.push(['barre latérale : 11 sections', await q.evaluate(() => navItems().length === 11 && navItems()[0].tab === 'stock-tb')]);
      await q.evaluate(() => nav('stock-mv')); await q.waitForTimeout(300);
      r.push(['la barre change de section sans recharger l\'iframe', await q.evaluate(() => { const f = document.getElementById('stock-frame'); return f.contentWindow.ui.stk === 'mv' && !!f.contentWindow.document.querySelector('.s2-mv, .s2-vide'); })]);
      await q.evaluate(() => nav('stock-tb')); await q.waitForTimeout(300);
    }
    if (nom === 'pc'){
      // « Saisir une sortie » depuis une commande : la Gestion de stock s'ouvre sur les Sorties de la commande
      await q.evaluate(() => { activeModule = 'commandes'; renderShell(); ouvrirStockSortie('PKX', 'GADH'); });
      await q.waitForFunction(() => { const f = document.getElementById('stock-frame'); return f && f.contentWindow && f.contentWindow.ui && f.contentWindow.ui.stk === 'sor'; }, null, {timeout:20000}).catch(() => {});
      const z = await q.evaluate(() => { const w = document.getElementById('stock-frame').contentWindow; return [activeModule, activeTab, w.ui.s2Lot, w.ui.stDest, !!window.STOCK_ALLER]; });
      r.push(['« Saisir une sortie » ouvre Gestion de stock › Sorties sur la commande ', z.join('|') === 'stock|stock-sor|PKX|GADH|false']);
      r.push(['onglet Stock du suivi : accès direct au module', await q.evaluate(() => stockModuleAccessible())]);
      await q.evaluate(() => nav('stock-tb')); await q.waitForTimeout(300);
    }
    if (CAP) await q.screenshot({path:`${CAP}/stock-gtm-${nom}.png`});
    await ctx.close();
  }
  r.push(['aucune erreur', err.length === 0]);
  r.forEach(([l, ok]) => console.log((ok ? 'ok   ' : 'ÉCHEC ') + l)); if(err.length) console.log(err);
  await b.close(); s.close(); process.exit(r.every(x => x[1]) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
