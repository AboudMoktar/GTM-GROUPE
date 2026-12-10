#!/usr/bin/env node
// Suivi PERCKO (10/12/2026) : des cartons d'export saisis sur une taille pas encore commandée (« non enregistrée »)
// se rattachent tout seuls quand la commande est enregistrée ou modifiée (plus besoin du bouton dans chaque export).
// Lancement (dans tests/) : node rattacher-auto.js
'use strict';
const {chromium} = require('playwright'); const serveur = require(__dirname + '/serveur.js');
(async () => {
  const s = serveur.demarrer(8834), b = await chromium.launch(), p = await (await b.newContext({viewport:{width:1300, height:900}})).newPage();
  const err = []; p.on('pageerror', e => err.push(e.message)); p.on('dialog', d => d.accept());
  await p.goto('http://localhost:8834/suivi-commandes.html'); await p.waitForFunction(() => typeof S === 'object' && typeof vExports === 'function');
  const r = [], lib = 'PHARMA_HOMME COL V NOIR';
  await p.evaluate(lib => {
    S.lines.push({id:'A', lot:'PK202612-1', year:2026, client:'ALLOGA', model:'PH', lib, size:'XXL', qty:120, cc:0});
    S.lots['PK202612-1'] = {ready:true};
    S.exports = [{id:'X1', n:1, cl:'ALLOGA', d:'2026-12-10', st:'cours', cartons:[{id:'C13', n:13, kg:12, com:'', it:[['', 60, 'PK202612-1', lib, 'XXXL']]}, {id:'C14', n:14, kg:12, com:'', it:[['', 60, 'PK202612-1', lib, 'XXXL']]}]}];
    ui.tab = 'exp'; ui.xp = {id:'X1'}; render();
  }, lib);
  r.push(['avant : 120 pièces XXXL non enregistrées', await p.evaluate(() => /non enregistrée/.test(document.getElementById('view').textContent))]);
  // la commande ALLOGA XXXL 195 est enregistrée (écran Commandes)
  const msg = await p.evaluate(lib => { commit(() => setLine('PK202612-1', 2026, 'ALLOGA', lib, 'XXXL', 195), null); return rattacherExports(); }, lib);
  const x = await p.evaluate(() => { const l = S.lines.find(l => l.size === 'XXXL'), t = stageTotals()[l.id] || {}; render(); return {it:S.exports[0].cartons.map(c => c.it.map(y => (y[0] === l.id ? 'L' : y[0]) + ':' + y[1]).join()).join(' / '), emb:t.emb || 0, txt:document.getElementById('view').textContent}; });
  r.push(['commande enregistrée : les 2 cartons rattachés tout seuls, 120 pièces emballées', x.it === 'L:60 / L:60' && x.emb === 120]);
  r.push(['message : pièces rattachées', /120 pièce\(s\) d'export rattachée/.test(msg) || msg]);
  r.push(['plus de « non enregistrée » ni de bouton à appuyer', !/non enregistrée|Rattacher aux commandes/.test(x.txt)]);
  r.push(['aucune erreur', err.length === 0 || err.join(' | ')]);
  r.forEach(([t, ok]) => console.log((ok === true ? 'ok   ' : 'ÉCHEC ') + t + (ok === true ? '' : ' : ' + ok)));
  await b.close(); s.close(); process.exit(r.every(x => x[1] === true) ? 0 : 1);
})();
