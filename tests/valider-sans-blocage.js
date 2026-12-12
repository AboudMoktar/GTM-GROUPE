#!/usr/bin/env node
// Validation d'un export sans blocage (12/12/2026) : pièces d'un lot précédent (reliquat de novembre) que le suivi ne
// compte plus emballées → « Emballage (auto) » ajouté à la validation, retiré si on rouvre l'export.
'use strict';
const {chromium} = require('playwright'); const serveur = require(__dirname + '/serveur.js');
(async () => {
  const s = serveur.demarrer(8837), b = await chromium.launch(), p = await (await b.newContext({viewport:{width:1300, height:900}})).newPage();
  const err = []; p.on('pageerror', e => err.push(e.message)); p.on('dialog', d => d.accept());
  await p.goto('http://localhost:8837/suivi-commandes.html'); await p.waitForFunction(() => typeof S === 'object' && typeof vExports === 'function');
  const r = [];
  const res = await p.evaluate(() => {
    const lib = 'PHARMA_HOMME COL V SABLE';
    S.lines.push({id:'N', lot:'PK202611-1', year:2026, client:'NEOLYS', model:'PHARMA-HOMME', lib, size:'XXL', qty:130, cc:0});
    S.lines.push({id:'D', lot:'PK202612-1', year:2026, client:'NEOLYS', model:'PHARMA-HOMME', lib, size:'XXL', qty:105, cc:0});
    S.lots['PK202611-1'] = {ready:true}; S.lots['PK202612-1'] = {ready:true};
    // novembre : 136 expédiées (export du 21/11) mais seulement 135 comptées emballées (correction à la main)
    ['cp', 'gadh', 'asm', 'ret', 'ctl'].forEach(k => S.moves.push({id:'m' + k, date:'2026-11-20', lineId:'N', stage:k, qty:136, nc:0}));
    S.moves.push({id:'me', date:'2026-11-20', lineId:'N', stage:'emb', qty:135, nc:0}); S.moves.push({id:'mx', date:'2026-11-21', lineId:'N', stage:'exp', qty:136, nc:0, ct:'X0'});
    S.exports = [{id:'X1', n:202612, cl:'NEOLYS', d:'2026-12-12', st:'cours', cartons:[]}];
    const e = S.exports[0], X = pkExports;
    X.enregistrerCartonExport(e, {id:'C1', n:1, kg:12, com:'', it:[['N', 1, 'PK202611-1', lib, 'XXL'], ['D', 112, 'PK202612-1', lib, 'XXL']]});
    let erreur = '';
    try { pkExports.validerExport(e); } catch (x) { erreur = x.message; }
    const tot = id => { const o = {}; S.moves.forEach(m => { if (m.lineId === id) o[m.stage] = (o[m.stage] || 0) + m.qty; }); return o; };
    const apres = {st:e.st, N:tot('N'), D:tot('D'), auto:S.moves.filter(m => /Emballage \(auto\)/.test(m.note || '')).map(m => m.lineId + ':' + m.qty)};
    pkExports.rouvrirExport(e);
    return {erreur, apres, rouvert:{st:e.st, N:tot('N'), auto:S.moves.filter(m => /Emballage \(auto\)/.test(m.note || '')).length}};
  });
  r.push(['validation acceptée', res.erreur === '' && res.apres.st === 'fini' || JSON.stringify(res)]);
  r.push(['novembre : emballée complétée (137 = 137 expédiées)', res.apres.N.emb === 137 && res.apres.N.exp === 137 && res.apres.auto.join() === 'N:1' || JSON.stringify(res.apres)]);
  r.push(['décembre : rien ajouté (112 emballées, 112 expédiées)', res.apres.D.emb === 112 && res.apres.D.exp === 112 || JSON.stringify(res.apres.D)]);
  r.push(['rouvrir : l\'emballage auto est retiré', res.rouvert.st === 'cours' && res.rouvert.auto === 0 && res.rouvert.N.emb === 136 && res.rouvert.N.exp === 136 || JSON.stringify(res.rouvert)]);
  r.push(['aucune erreur', err.length === 0 || err.join(' | ')]);
  r.forEach(([t, ok]) => console.log((ok === true ? 'ok   ' : 'ÉCHEC ') + t + (ok === true ? '' : ' : ' + ok)));
  await b.close(); s.close(); process.exit(r.every(x => x[1] === true) ? 0 : 1);
})();
