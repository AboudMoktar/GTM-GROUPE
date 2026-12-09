#!/usr/bin/env node
// Suivi PERCKO, Exports (09/12/2026) : un export ALLOGA qui prend plus que la commande ALLOGA d'une taille
// retire le surplus de la commande NEOLYS du même lot (dans la limite de NEOLYS) ; total du lot inchangé ;
// production NEOLYS déjà faite passée sur ALLOGA (pas comptée deux fois) ; tout revient si le carton est supprimé.
// Lancement (dans tests/) : node alloga-transfert.js
'use strict';
const {chromium} = require('playwright'); const serveur = require(__dirname + '/serveur.js');
(async () => {
  const s = serveur.demarrer(8831), b = await chromium.launch(), p = await (await b.newContext({viewport:{width:1300, height:900}})).newPage();
  const err = []; p.on('pageerror', e => err.push(e.message)); p.on('dialog', d => d.accept());
  await p.goto('http://localhost:8831/suivi-commandes.html'); await p.waitForFunction(() => typeof S === 'object' && typeof vExports === 'function');
  const r = [];
  const lib = 'PHARMA_HOMME COL V NOIR';
  const etat = () => p.evaluate(() => { const t = stageTotals(), g = id => S.lines.find(l => l.id === id); const A = g('A'), N = g('N');
    const tot = id => ['cp', 'gadh', 'asm', 'ret', 'ctl', 'emb'].map(k => (t[id] || {})[k] || 0);
    return {a:A.qty, n:N.qty, atr:A.tr || 0, ntr:N.tr || 0, ta:tot('A'), tn:tot('N'), cpTot:((t.A || {}).cp || 0) + ((t.N || {}).cp || 0)}; });
  await p.evaluate(lib => {
    const L = (id, cl, q) => ({id, lot:'PK202612', year:2026, client:cl, model:'PH', lib, size:'M', qty:q, cc:0});
    S.lines.push(L('A', 'ALLOGA', 50), L('N', 'NEOLYS', 100));
    ['cp', 'gadh', 'asm', 'ret', 'ctl'].forEach((st, k) => { S.moves.push({id:'a' + k, date:'2026-12-01', lineId:'A', stage:st, qty:50, nc:0, note:''}); S.moves.push({id:'n' + k, date:'2026-12-01', lineId:'N', stage:st, qty:100, nc:0, note:''}); });
    S.lots.PK202612 = {ready:true};
    S.exports = [{id:'X1', n:1, cl:'ALLOGA', d:'2026-12-09', st:'cours', cartons:[]}];
  }, lib);
  // carton ALLOGA de 60 pièces (commande ALLOGA : 50)
  await p.evaluate(lib => { const e = S.exports[0]; commit(() => pkExports.enregistrerCartonExport(e, {id:'C1', n:1, kg:null, com:'', it:[['A', 60, 'PK202612', lib, 'M']]})); }, lib);
  let x = await etat();
  r.push(['ALLOGA 50 → 60, NEOLYS 100 → 90 (total du lot inchangé)', x.a === 60 && x.n === 90 && x.atr === 10 && x.ntr === -10]);
  r.push(['production NEOLYS déjà faite passée sur ALLOGA (coupe → contrôle : 10 pièces), pas recréée', x.ta.join() === '60,60,60,60,60,60' && x.tn.join() === '90,90,90,90,90,0' && x.cpTot === 150]);
  // retour à 55 : le transfert suit
  await p.evaluate(lib => { const e = S.exports[0]; commit(() => pkExports.enregistrerCartonExport(e, {id:'C1', n:1, kg:null, com:'', it:[['A', 55, 'PK202612', lib, 'M']]})); }, lib);
  x = await etat();
  console.log(JSON.stringify(x)); r.push(['carton modifié (55) : ALLOGA 55, NEOLYS 95, production rendue', x.a === 55 && x.n === 95 && x.tn.join() === '95,95,95,95,95,0' && x.cpTot === 150]);
  // carton supprimé : tout revient
  await p.evaluate(() => { const e = S.exports[0]; commit(() => pkExports.supprimerCartonExport(e, 'C1', false)); });
  x = await etat();
  r.push(['carton supprimé : ALLOGA 50, NEOLYS 100, production d\'origine', x.a === 50 && x.n === 100 && !x.atr && !x.ntr && x.ta.join() === '50,50,50,50,50,0' && x.tn.join() === '100,100,100,100,100,0']);
  // dans la commande ALLOGA : rien ne bouge
  await p.evaluate(lib => { const e = S.exports[0]; commit(() => pkExports.enregistrerCartonExport(e, {id:'C2', n:1, kg:null, com:'', it:[['A', 40, 'PK202612', lib, 'M']]})); }, lib);
  x = await etat();
  r.push(['dans la commande ALLOGA (40) : aucun transfert', x.a === 50 && x.n === 100 && !x.atr && !x.ntr]);
  // carton plus gros : 200 pièces → limité à la commande NEOLYS (100) ; au-delà, production recréée comme avant
  await p.evaluate(lib => { const e = S.exports[0]; commit(() => pkExports.enregistrerCartonExport(e, {id:'C2', n:1, kg:null, com:'', it:[['A', 200, 'PK202612', lib, 'M']]})); }, lib);
  x = await etat();
  r.push(['limité à la commande NEOLYS : ALLOGA 150, NEOLYS 0', x.a === 150 && x.n === 0 && x.atr === 100 && x.ntr === -100]);
  // transfert gardé après rechargement des données (enregistré avec la ligne)
  await p.evaluate(lib => { const e = S.exports[0]; commit(() => pkExports.enregistrerCartonExport(e, {id:'C2', n:1, kg:null, com:'', it:[['A', 70, 'PK202612', lib, 'M']]})); }, lib);
  r.push(['transfert enregistré avec la ligne (relu au rechargement)', await p.evaluate(() => { const d = desiredDocs(); const k = Object.keys(d).find(k => /^lines-/.test(k) && d[k].lot === 'PK202612'); return d[k].lines.find(a => a[0] === 'A')[8] === 20 && d[k].lines.find(a => a[0] === 'N')[8] === -20; })]);
  // commande réimportée : la quantité importée redevient la commande de base, le transfert se recalcule par-dessus
  await p.evaluate(lib => commit(() => setLine('PK202612', 2026, 'NEOLYS', lib, 'M', 120)), lib);
  x = await etat();
  r.push(['commande NEOLYS réimportée à 120 : NEOLYS 100 (120 − 20), ALLOGA 70', x.n === 100 && x.ntr === -20 && x.a === 70]);
  // export NEOLYS : pas concerné
  r.push(['aucune erreur', err.length === 0 || err.join(' | ')]);
  r.forEach(([t, ok]) => console.log((ok === true ? 'ok   ' : 'ÉCHEC ') + t + (ok === true ? '' : ' : ' + ok)));
  await b.close(); s.close(); process.exit(r.every(x => x[1] === true) ? 0 : 1);
})();
