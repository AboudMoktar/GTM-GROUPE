#!/usr/bin/env node
// Exports (10/12/2026) : packagings hors commande dans les cartons → documents et facture (« Frais PACKAGING », 1 € le pack),
// sans toucher aux commandes ni à la production. Lancement (dans tests/) : node packaging-export.js
'use strict';
const {chromium} = require('playwright'); const serveur = require(__dirname + '/serveur.js');
(async () => {
  const s = serveur.demarrer(8835), b = await chromium.launch(), ctx = await b.newContext({viewport:{width:1300, height:900}}), p = await ctx.newPage();
  const err = []; p.on('pageerror', e => err.push(e.message)); p.on('dialog', d => d.accept());
  await p.goto('http://localhost:8835/suivi-commandes.html'); await p.waitForFunction(() => typeof S === 'object' && typeof vExports === 'function');
  const r = [], lib = 'PHARMA_HOMME COL V NOIR';
  await p.evaluate(lib => {
    S.lines.push({id:'A', lot:'PK202612', year:2026, client:'NEOLYS', model:'PHARMA-HOMME', lib, size:'M', qty:100, cc:0});
    ['cp', 'gadh', 'asm', 'ret', 'ctl'].forEach((st, k) => S.moves.push({id:'m' + k, date:'2026-12-01', lineId:'A', stage:st, qty:100, nc:0, note:''}));
    S.lots.PK202612 = {ready:true};
    S.exports = [{id:'X1', n:1, cl:'NEOLYS', d:'2026-12-12', st:'cours', cartons:[{id:'C1', n:1, kg:12, com:'', it:[['A', 60, 'PK202612', lib, 'M']]}]}];
    ui.tab = 'exp'; ui.xp = {id:'X1', carton:{nouveau:true}}; render();
  }, lib);
  // carton de packagings seuls, saisi dans l'écran
  await p.locator('input[title^="Packs mis dans ce carton"]').fill('2190');
  await p.locator('button', {hasText:'Valider le carton'}).click(); await p.waitForTimeout(300);
  const x = await p.evaluate(() => { const e = S.exports[0], c2 = e.cartons.find(c => c.n === 2), col = pkExports.colisExport(e), f = pkExports.piecesFacture(e), t = stageTotals().A || {};
    return {pk:c2 && c2.pk, it:c2 && c2.it.length, doc:col[1].items.map(i => i.lib + ':' + i.size + ':' + i.q).join(), fac:f.filter(y => y.pack).map(y => y.qte).join(), lines:S.lines.length, emb:t.emb || 0, txt:document.getElementById('view').textContent,
      tot:pkExports.totalExportGrid(e, col, false).rows.some(r => r.cells[1] && r.cells[1].v === 'PACKAGING')}; });
  r.push(['carton de 2190 packs enregistré sans pièce de commande', x.pk === 2190 && x.it === 0]);
  r.push(['commandes et production inchangées', x.lines === 1 && x.emb === 0]);
  r.push(['documents : PACKAGING TU 2190 ; liste total : ligne PACKAGING', x.doc === 'PACKAGING:TU:2190' && x.tot]);
  r.push(['facture : 2190 packs transmis', x.fac === '2190']);
  r.push(['carte du carton : « 2190 packs »', /2\s?190 packs/.test(x.txt)]);
  // répartition : 2190 packs, 300 par carton → 7 × 300 + 90 dans de nouveaux cartons
  await p.evaluate(() => { ui.xp = {id:'X1'}; ui.xpPacks = 'X1'; ui.xpPacksMode = 'nouveaux'; render(); });
  await p.locator('[data-pk="total"]').fill('2190'); await p.locator('[data-pk="par"]').fill('300'); await p.locator('[data-pk="kg"]').fill('15');
  await p.locator('[data-pk="ok"]').click(); await p.waitForTimeout(200);
  const R1 = await p.evaluate(() => S.exports[0].cartons.filter(c => c.n > 2).map(c => c.n + ':' + c.pk + ':' + c.kg).join());
  r.push(['répartition dans de nouveaux cartons : 7 × 300 + 90, poids 15 kg', R1 === '3:300:15,4:300:15,5:300:15,6:300:15,7:300:15,8:300:15,9:300:15,10:90:15' || R1]);
  // répartition dans des cartons existants N°1 à 2 : 101 packs → 51 + 50
  await p.evaluate(() => { ui.xpPacks = 'X1'; ui.xpPacksMode = 'existants'; render(); });
  await p.locator('[data-pk="total"]').fill('101'); await p.locator('[data-pk="de"]').fill('1'); await p.locator('[data-pk="a"]').fill('2'); await p.locator('[data-pk="ok"]').click(); await p.waitForTimeout(200);
  const R2 = await p.evaluate(() => S.exports[0].cartons.filter(c => c.n <= 2).sort((a, b) => a.n - b.n).map(c => c.n + ':' + (c.pk || 0)).join());
  r.push(['répartition dans les cartons N°1 et 2 : +51 et +50', R2 === '1:51,2:2240' || R2]);
  const LT = await p.evaluate(() => { const e = S.exports[0], g = pkExports.totalExportGrid(e, pkExports.colisExport(e), false), row = g.rows.find(r => r.cells[1] && r.cells[1].v === 'PACKAGING'); return row ? row.cells.map(c => c.v).filter(v => v !== '').join('|') : 'absent'; });
  r.push(['liste total : PACKAGING = 51 + 2240 + 2190 = 4481', /4481/.test(LT) || LT]);
  // facture : ligne « Frais PACKAGING » à 1 €, hors valeur matière
  const q = await ctx.newPage();   // index.html sans Firebase (hors ligne) : erreurs de connexion ignorées
  await q.goto('http://localhost:8835/index.html'); await q.waitForFunction(() => typeof percLignesExport === 'function');
  const F = await q.evaluate(() => { const R = percLignesExport([{model:'PHARMA-HOMME', lib:'PHARMA_HOMME COL V NOIR', size:'M', client:'NEOLYS', qte:60}, {model:'PACKAGING', lib:'PACKAGING', size:'TU', client:'', qte:2190, pack:true}]);
    const l = R.lignes.find(y => y.pack), v = percValeurMatiere({lignes:R.lignes}); return {l:l && [l.ref, l.designation, l.qte, l.pu].join('|'), inconnus:R.inconnus.length, pieces:v ? v.pieces : 'sans valeur'}; });
  r.push(['facture : PACKAGING | Frais PACKAGING | 2190 | 1 €', F.l === 'PACKAGING|Frais PACKAGING|2190|1' && F.inconnus === 0]);
  r.push(['valeur matière : packs non comptés', F.pieces === 60 || F.pieces === 'sans valeur']);
  r.push(['aucune erreur', err.length === 0 || err.join(' | ')]);
  r.forEach(([t, ok]) => console.log((ok === true ? 'ok   ' : 'ÉCHEC ') + t + (ok === true ? '' : ' : ' + ok)));
  await b.close(); s.close(); process.exit(r.every(x => x[1] === true) ? 0 : 1);
})();
