#!/usr/bin/env node
// Numéro de commande toujours PK202701-1, -2… (30/12/2026) : complété à la saisie, commandes existantes renommées partout sans perte.
// En format téléphone, par les vrais boutons. Données fictives.
'use strict';
const {chromium} = require('playwright'); const serveur = require(__dirname + '/serveur.js');
(async () => {
  const s = serveur.demarrer(8795), b = await chromium.launch(), p = await b.newPage({viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true}), err = [], R = [], cap = async n => { if (process.env.CAPTURES) await p.screenshot({path: process.env.CAPTURES + '/' + n + '.png'}); };
  p.on('pageerror', e => err.push(e.message)); await p.route(u => !String(u).startsWith('http://localhost'), r => r.abort()); p.setDefaultTimeout(6000);
  await p.goto('http://localhost:8795/suivi-commandes.html'); await p.waitForFunction(() => typeof renommerLot === 'function' && !!S.lines && !!S.mat);
  const ok = (l, c, d) => R.push([l, !!c, d === undefined ? '' : typeof d === 'string' ? d : JSON.stringify(d)]), toastTxt = () => p.evaluate(() => (document.getElementById('toast') || {}).textContent || '');
  ok('écriture : complétée, nettoyée ou refusée', await p.evaluate(() => [lotPropose('pk 202702'), lotPropose('202702/01'), lotPropose('PK202702-3'), lotPropose('PK202713'), lotPropose('PK202702-0'), lotPropose('ABC')].join() === 'PK202702-1,PK202702-1,PK202702-3,,,'), await p.evaluate(() => [lotPropose('pk 202702'), lotPropose('202702/01'), lotPropose('PK202702-3'), lotPropose('PK202713'), lotPropose('PK202702-0'), lotPropose('ABC')].join()));
  await p.evaluate(() => { const L = 'PHARMA_HOMME COL V NOIR', m = modelOf(L), ln = (id, lot, q, y) => S.lines.push({id, lot, year: y || 2027, client: 'NEOLYS', model: m, lib: L, size: 'M', qty: q, cc: 0});
    ln('a', 'PK202701', 100); ln('b', 'PK202612-1', 40, 2026); ln('c', 'PK202612', 30, 2026); ln('d', 'PK202611-1', 5, 2026);
    S.lots = {PK202701: {received: '2026-12-13', ready: '2026-12-14', livraison: '2027-01-31', cpls: [{n: 1, d: '2026-12-20', q: []}]}, 'PK202612-1': {ready: '2026-11-10'}, PK202612: {ready: ''}, 'PK202611-1': {ready: '2026-10-10'}}; coefFiger('PK202701');
    S.moves.push({id: 'm1', date: '2026-12-15', lineId: 'a', stage: 'cp', qty: 60, nc: 0}, {id: 'm2', date: '2026-12-16', lineId: 'a', stage: 'gadh', qty: 60, nc: 0}); S.cartons.PK202701 = [{id: 'k1', n: 1, cl: 'NEOLYS', d: '2026-12-20', it: [['a', 10]], kg: 5}];
    S.exports = [{id: 'x1', n: 9, d: '2026-12-21', cl: 'NEOLYS', nat: 'NEOLYS', st: 'cours', cartons: [{id: 'q', n: 1, kg: null, com: '', it: [['a', 10, 'PK202701', L, 'M']]}]}];
    S.mv.s1 = {id: 's1', t: 'S', ref: 'TIS-CARESSE-NOIR', q: 7, d: '2026-12-06', lot: 'PK202701', et: 'PROGES', pr: 'PERCKO', ts: 1000}; localStorage.setItem('percko_stk', JSON.stringify({mv: S.mv, cf: S.cf, sp: S.sp, scfg: S.scfg, hi: S.hi}));
    normaliserAssemblage(); window.photo = lot => JSON.stringify([S.lines.filter(l => l.lot === lot).map(l => [l.id, l.qty]), S.moves.length, stageTotals().a, besoinsMatieres(lot), sortiesLot(lot), S.lots[lot].livraison, S.lots[lot].cpls]); window.P0 = photo('PK202701'); ui.lot = 'PK202701'; ui.tab = 'cmd'; render(); });
  await cap('num1');
  // 1. depuis « Modifier »
  await p.click('.cm-act >> text=Modifier'); const modif = async v => { await p.fill('#mLot', v); await p.dispatchEvent('#mLot', 'change'); await p.waitForTimeout(100); };
  await modif('PK202611-1'); await p.locator('.cm-barre button:has-text("Valider")').click(); ok('numéro déjà pris : refusé', /existe déjà/.test(await toastTxt()) && !await p.locator('.sx-modal').count(), await toastTxt());
  await modif('janvier'); ok('numéro illisible : expliqué', /PK202702-1/.test(await toastTxt()), await toastTxt());
  await modif('PK202701'); await p.click('.cm-barre button:has-text("Annuler")').catch(() => {}); await p.click('.cm-act >> text=Modifier');
  await modif('pk202701-1'); await p.locator('.cm-barre button:has-text("Valider")').click(); await p.waitForTimeout(100); await cap('num2'); ok('confirmation : ancien et nouveau numéro', /PK202701 → PK202701-1/.test(await p.locator('.sx-modal').textContent())); await p.click('.sx-modal .sx-go'); await p.waitForTimeout(900);
  const r1 = await p.evaluate(() => { const D = desiredDocs(), N = 'PK202701-1'; return {photo: photo(N) === P0, lot: ui.lot, reste: S.lines.some(l => l.lot === 'PK202701') || !!S.lots.PK202701 || !!S.cartons.PK202701, carton: (S.cartons[N] || []).length, exp: S.exports[0].cartons[0].it[0][2], docs: Object.keys(D).filter(k => /PK202701/.test(k)).sort().join(), mvOrig: JSON.parse(localStorage.getItem('percko_stk')).mv.s1.lot}; });
  ok('renommée partout, rien de perdu : quantités, étapes, besoins, sorties, livraison, complément, cartons, exports', r1.photo && r1.lot === 'PK202701-1' && !r1.reste && r1.carton === 1 && r1.exp === 'PK202701-1' && r1.docs === 'cartons-PK202701-1,lines-PK202701-1,moves-PK202701-1-0' && r1.mvOrig === 'PK202701', r1);
  // 2. rechargement complet, et double vue pendant l'envoi
  ok('après rechargement : identique, mouvement de stock relu sous le nouveau numéro', await p.evaluate(() => { const D = desiredDocs(); applyDocs(JSON.parse(JSON.stringify(D))); chargerStock(); return photo('PK202701-1') === P0; }));
  ok('ancienne et nouvelle commande reçues ensemble : une seule gardée', await p.evaluate(() => { const D = JSON.parse(JSON.stringify(desiredDocs())); ['lines-', 'cartons-'].forEach(k => { D[k + 'PK202701'] = Object.assign(JSON.parse(JSON.stringify(D[k + 'PK202701-1'])), {lot: 'PK202701'}); }); D['moves-PK202701-0'] = Object.assign(JSON.parse(JSON.stringify(D['moves-PK202701-1-0'])), {lot: 'PK202701'}); applyDocs(D); chargerStock(); return photo('PK202701-1') === P0 && !lotConnu('PK202701') && !S.cartons.PK202701; }));
  ok('un mouvement de stock réécrit garde son numéro d\'origine (exigé par Firebase)', await p.evaluate(() => { stkEcrire('mv', 's1', Object.assign({}, S.mv.s1, {note: 'x'})); return JSON.parse(localStorage.getItem('percko_stk')).mv.s1.lot === 'PK202701' && S.mv.s1.lot === 'PK202701-1'; }));
  // 3. tous les autres en un bouton
  await p.evaluate(() => { ui.lot = 'PK202612'; render(); }); const c = await p.locator('#numeros').textContent(); await p.locator('#numeros button').click(); await p.click('.sx-modal .sx-go'); await p.waitForTimeout(300);
  ok('correction en un bouton : premier numéro libre du mois, puis la carte disparaît', /PK202612→ PK202612-2/.test(c) && await p.evaluate(() => S.lines.find(l => l.id === 'c').lot === 'PK202612-2' && S.lines.find(l => l.id === 'b').lot === 'PK202612-1' && !document.getElementById('numeros')), c);
  // 4. nouvelle commande
  await p.click('.cm-act >> text=Nouvelle commande'); await modif('PK202701'); ok('nouvelle commande : numéro suivant proposé', await p.inputValue('#mLot') === 'PK202701-2', await p.inputValue('#mLot'));
  ok('fichier importé sans « -1 » : rattaché à la commande existante', await p.evaluate(() => lotLu('PK202701') === 'PK202701-1' && lotLu('PK202705') === 'PK202705-1' && lotLu('XX') === ''));
  ok('page sans débordement, aucune erreur JavaScript', await p.evaluate(() => document.documentElement.scrollWidth <= 390) && !err.length, err.join());
  R.forEach(r => console.log((r[1] ? 'ok   ' : 'ÉCHEC ') + r[0] + (r[1] ? '' : ' — ' + r[2]))); await b.close(); s.close(); process.exit(R.every(r => r[1]) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
