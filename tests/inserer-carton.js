#!/usr/bin/env node
// Exports (10/12/2026) : insérer un carton entre deux cartons existants ; les suivants passent à +1.
// Lancement (dans tests/) : node inserer-carton.js
'use strict';
const {chromium} = require('playwright'); const serveur = require(__dirname + '/serveur.js');
(async () => {
  const s = serveur.demarrer(8836), b = await chromium.launch(), p = await (await b.newContext({viewport:{width:1300, height:900}})).newPage();
  const err = []; p.on('pageerror', e => err.push(e.message)); p.on('dialog', d => d.accept());
  await p.goto('http://localhost:8836/suivi-commandes.html'); await p.waitForFunction(() => typeof S === 'object' && typeof vExports === 'function');
  const r = [], lib = 'PHARMA_HOMME COL V NOIR';
  await p.evaluate(lib => {
    S.lines.push({id:'A', lot:'PK202612', year:2026, client:'NEOLYS', model:'PHARMA-HOMME', lib, size:'M', qty:500, cc:0});
    ['cp', 'gadh', 'asm', 'ret', 'ctl'].forEach((st, k) => S.moves.push({id:'m' + k, date:'2026-12-01', lineId:'A', stage:st, qty:500, nc:0, note:''}));
    S.lots.PK202612 = {ready:true};
    S.exports = [{id:'X1', n:1, cl:'NEOLYS', d:'2026-12-12', st:'cours', cartons:[]}];
    const e = S.exports[0]; [1, 2, 3].forEach(n => commit(() => pkExports.enregistrerCartonExport(e, {id:'C' + n, n, kg:12, com:'', it:[['A', 10 * n, 'PK202612', lib, 'M']]})));
    ui.tab = 'exp'; ui.xp = {id:'X1'}; ui.xpCartons = {X1:true}; render();
  }, lib);
  await p.locator('[data-inserer="1"]').click();
  r.push(['« Insérer après » le carton 1 : nouveau carton N°2', await p.locator('[data-num]').inputValue() === '2' && /les cartons N°2 et suivants passent à \+1/.test(await p.locator('#view').textContent())]);
  await p.locator('.xp-mx input[title*=" · M "]').first().fill('5');
  await p.locator('button', {hasText:'Valider le carton'}).click(); await p.waitForTimeout(300);
  const x = await p.evaluate(() => S.exports[0].cartons.slice().sort((a, b) => a.n - b.n).map(c => c.n + ':' + c.it[0][1]).join());
  r.push(['cartons renumérotés : 1:10, 2:5 (inséré), 3:20, 4:30', x === '1:10,2:5,3:20,4:30' || x]);
  r.push(['notes des mouvements mises à jour', await p.evaluate(() => S.moves.some(m => m.ct === 'C3' && /carton N°4/.test(m.note || '')))]);
  r.push(['aucune erreur', err.length === 0 || err.join(' | ')]);
  r.forEach(([t, ok]) => console.log((ok === true ? 'ok   ' : 'ÉCHEC ') + t + (ok === true ? '' : ' : ' + ok)));
  await b.close(); s.close(); process.exit(r.every(x => x[1] === true) ? 0 : 1);
})();
