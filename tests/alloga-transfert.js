#!/usr/bin/env node
// Suivi PERCKO, Exports (09/12/2026) : la commande ALLOGA est fixe ; sur un export ALLOGA, les pièces au-delà
// de la commande ALLOGA d'une taille sont comptées sur la ligne NEOLYS du même lot (le reste NEOLYS baisse).
// Une seule case par taille dans le carton et sur les documents.
// Lancement (dans tests/) : node alloga-transfert.js
'use strict';
const {chromium} = require('playwright'); const serveur = require(__dirname + '/serveur.js');
(async () => {
  const s = serveur.demarrer(8831), b = await chromium.launch(), p = await (await b.newContext({viewport:{width:1300, height:900}})).newPage();
  const err = []; p.on('pageerror', e => err.push(e.message)); p.on('dialog', d => d.accept());
  await p.goto('http://localhost:8831/suivi-commandes.html'); await p.waitForFunction(() => typeof S === 'object' && typeof vExports === 'function');
  const r = [], lib = 'PHARMA_HOMME COL V NOIR';
  await p.evaluate(lib => {
    const L = (id, cl, q) => ({id, lot:'PK202612', year:2026, client:cl, model:'PH', lib, size:'M', qty:q, cc:0});
    S.lines.push(L('A', 'ALLOGA', 50), L('N', 'NEOLYS', 100));
    ['cp', 'gadh', 'asm', 'ret', 'ctl'].forEach((st, k) => { S.moves.push({id:'a' + k, date:'2026-12-01', lineId:'A', stage:st, qty:50, nc:0, note:''}); S.moves.push({id:'n' + k, date:'2026-12-01', lineId:'N', stage:st, qty:100, nc:0, note:''}); });
    S.lots.PK202612 = {ready:true};
    S.exports = [{id:'X1', n:1, cl:'ALLOGA', d:'2026-12-09', st:'cours', cartons:[]}];
    window.__sav = (id, n, q) => commit(() => pkExports.enregistrerCartonExport(S.exports[0], {id, n, kg:null, com:'', it:[['A', q, 'PK202612', lib, 'M']]}));
    window.__et = () => { const t = stageTotals(), c = S.exports[0].cartons; return {qa:S.lines[S.lines.length - 2].qty, qn:S.lines[S.lines.length - 1].qty, ea:(t.A || {}).emb || 0, en:(t.N || {}).emb || 0, xa:(t.A || {}).exp || 0, xn:(t.N || {}).exp || 0, it:c.map(x => x.it.map(y => y[0] + ':' + y[1]).join(',')).join(' / ')}; };
  }, lib);
  let x = await p.evaluate(() => { __sav('C1', 1, 60); return __et(); });
  r.push(['carton ALLOGA de 60 (commande 50) : 50 sur ALLOGA, 10 sur NEOLYS ; commandes inchangées', x.it === 'A:50,N:10' && x.ea === 50 && x.en === 10 && x.qa === 50 && x.qn === 100]);
  // fiche du carton et documents : une seule case M = 60
  r.push(['documents : une seule ligne M = 60', await p.evaluate(() => { const c = pkExports.colisExport(S.exports[0])[0]; return c.items.length === 1 && c.items[0].q === 60 && c.q === 60; })]);
  // éditeur du carton : une seule case M = 60
  await p.evaluate(() => { ui.tab = 'exp'; ui.xp = {id:'X1', carton:{id:'C1'}}; render(); });
  r.push(['carton rouvert : une case M = 60', await p.locator('.xp-mx input[title*=" · M "]').first().inputValue() === '60']);
  x = await p.evaluate(() => { __sav('C1', 1, 45); return __et(); });
  r.push(['carton ramené à 45 : tout sur ALLOGA', x.it === 'A:45' && x.ea === 45 && x.en === 0]);
  x = await p.evaluate(() => { __sav('C2', 2, 20); return __et(); });
  r.push(['carton suivant de 20 : 5 sur ALLOGA (commande atteinte), 15 sur NEOLYS', x.it === 'A:45 / A:5,N:15' && x.ea === 50 && x.en === 15]);
  x = await p.evaluate(() => { commit(() => { const e = S.exports[0]; e.cartons.forEach(c => pkExports.enregistrerCartonExport(e, c)); }); return __et(); });
  r.push(['réenregistré tel quel : même répartition', x.it === 'A:45 / A:5,N:15']);
  x = await p.evaluate(() => { commit(() => pkExports.supprimerCartonExport(S.exports[0], 'C1', false)); return __et(); });
  r.push(['premier carton supprimé : le dépassement de l\'autre carton repasse sur ALLOGA', x.it === 'A:20' && x.ea === 20 && x.en === 0]);
  r.push(['aucune erreur', err.length === 0 || err.join(' | ')]);
  r.forEach(([t, ok]) => console.log((ok === true ? 'ok   ' : 'ÉCHEC ') + t + (ok === true ? '' : ' : ' + ok)));
  await b.close(); s.close(); process.exit(r.every(x => x[1] === true) ? 0 : 1);
})();
