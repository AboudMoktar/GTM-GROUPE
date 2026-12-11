#!/usr/bin/env node
// Exports ALLOGA (11/12/2026) : bon de livraison (par lot et taille, péremption 3 ans après le mois du lot, code labo),
// N° BL = N° de la facture de l'export (sans « FA »), à la main tant qu'il n'y a pas de facture. Lancement (dans tests/) : node bon-livraison.js
'use strict';
const {chromium} = require('playwright'); const serveur = require(__dirname + '/serveur.js');
(async () => {
  const s = serveur.demarrer(8837), b = await chromium.launch(), p = await (await b.newContext({viewport:{width:1000, height:1200}})).newPage();
  const err = []; p.on('pageerror', e => err.push(e.message)); p.on('dialog', d => d.accept());
  await p.goto('http://localhost:8837/suivi-commandes.html'); await p.waitForFunction(() => typeof S === 'object' && typeof vExports === 'function');
  const r = [];
  const x = await p.evaluate(() => {
    const H = 'PHARMA_HOMME COL V NOIR', F = 'PHARMA_FEMME COL V NOIR';
    const L = (id, lot, lib, z, q) => S.lines.push({id, lot, year:2026, client:'ALLOGA', model:'PH', lib, size:z, qty:q, cc:0});
    L('a', 'PK202610-1', H, 'S', 480); L('b', 'PK202610-1', H, 'M', 360); L('c', 'PK202610-1', F, 'M', 720); L('d', 'PK202612', H, 'XXXL', 195);
    S.lots['PK202610-1'] = {ready:true}; S.lots.PK202612 = {ready:true};
    S.mat['PAC-PACK-BRASSIERE'] = ['PACK BRASSIERE', 'Packaging', 'pc'];
    S.exports = [{id:'X0', n:7, cl:'ALLOGA', d:'2026-10-30', st:'fini', bl:'26/029', cartons:[]},
      {id:'X1', n:8, cl:'ALLOGA', d:'2026-12-12', st:'cours', cartons:[{id:'C1', n:1, kg:12, com:'', it:[['a', 60, 'PK202610-1', H, 'S'], ['c', 20, 'PK202610-1', F, 'M']]}, {id:'C2', n:2, kg:12, com:'', it:[['b', 40, 'PK202610-1', H, 'M'], ['d', 30, 'PK202612', H, 'XXXL']], pks:{'PAC-PACK-BRASSIERE':100}}]}];
    const e = S.exports[1], g = pkExports.blGrid(e), v = (r, c) => g.rows[r] && g.rows[r].cells[c] && g.rows[r].cells[c].v;
    const rows = []; for (let i = 13; i < g.rows.length; i++) rows.push(g.rows[i].cells.map(c => c && c.v).join('|'));
    ui.tab = 'exp'; ui.xp = {id:'X1'}; render();
    const sans = pkExports.blNumero(e), H0 = window.HOST; window.HOST = {apercuFacture:() => ({existe:true, numero:'FA26/032', lignes:[1]})}; const avec = pkExports.blNumero(e), g2 = pkExports.blGrid(e); window.HOST = H0;
    return {prop:sans + ' / ' + avec + ' / ' + g2.rows[2].cells[3].v, bl:v(2, 3), lot:v(4, 3), exp:v(5, 3), labo:v(6, 3), dest:v(3, 4), rows:rows.join(' / '), titre:v(0, 0)};
  });
  r.push(['N° BL = N° de la facture sans « FA » (FA26/032 → 26/032) ; sans facture : vide (—)', x.prop === ' / 26/032 / 26/032' && x.bl === '—' || x.prop + ' ; ' + x.bl]);
  r.push(['lots et péremptions (3 ans après le mois du lot)', x.lot === 'PK202610-1 / PK202612' && x.exp === '01/11/2029 / 01/01/2030' || x.lot + ' ; ' + x.exp]);
  r.push(['code labo 444, destinataire ALLOGA', x.labo === '444' && /ALLOGA/.test(x.dest)]);
  r.push(['lignes par lot, modèle et taille, total 150, sans les packs', x.rows === 'PK202610-1|PHARMA-HOMME COL V NOIR|S|60|01/11/2029|444 / PK202610-1|PHARMA-HOMME COL V NOIR|M|40|01/11/2029|444 / PK202610-1|PHARMA-FEMME COL V NOIR|M|20|01/11/2029|444 / PK202612|PHARMA-HOMME COL V NOIR|XXXL|30|01/01/2030|444 / TOTAL|||150' || x.rows]);
  r.push(['document « Bon de livraison » dans l\'export ALLOGA, N° modifiable', await p.locator('.xp-doc[data-doc="bl"]').count() === 1 && await p.locator('[data-bl]').inputValue() === '']);
  await p.locator('[data-bl]').fill('26/031'); await p.locator('[data-bl]').dispatchEvent('change');
  r.push(['N° BL saisi gardé avec l\'export (et au rechargement)', await p.evaluate(() => { const d = JSON.parse(JSON.stringify(desiredDocs())); applyDocs(d); return S.exports.find(e => e.id === 'X1').bl; }) === '26/031']);
  r.push(['pas de bon de livraison sur un export NEOLYS', await p.evaluate(() => { S.exports.push({id:'X2', n:9, cl:'NEOLYS', d:'2026-12-12', st:'cours', cartons:[{id:'C9', n:1, kg:1, com:'', it:[]}]}); ui.xp = {id:'X2'}; render(); return document.querySelectorAll('.xp-doc[data-doc="bl"]').length === 0; })]);
  r.push(['aucune erreur', err.length === 0 || err.join(' | ')]);
  r.forEach(([t, ok]) => console.log((ok === true ? 'ok   ' : 'ÉCHEC ') + t + (ok === true ? '' : ' : ' + ok)));
  await b.close(); s.close(); process.exit(r.every(x => x[1] === true) ? 0 : 1);
})();
