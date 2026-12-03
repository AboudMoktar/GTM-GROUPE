#!/usr/bin/env node
// Base NiceLabel (03/12/2026) : champs N_Colis, Bloc_Tailles, Bloc_Modeles, Bloc_Quantites (une ligne par modèle/taille,
// séparées par un retour à la ligne) pour l'étiquette « colisage » 100 × 150 mm. Données inventées.
// Lancement (dans tests/) : node nicelabel-blocs.js
'use strict';
const {chromium} = require('playwright'); const serveur = require(__dirname + '/serveur.js'); const fs = require('fs');
(async () => {
  const s = serveur.demarrer(8820), b = await chromium.launch(), p = await (await b.newContext()).newPage(), err = [], r = [];
  p.on('pageerror', e => err.push(e.message));
  await p.goto('http://localhost:8820/suivi-commandes.html'); await p.waitForFunction(() => typeof niceLabelLignes === 'function' && typeof xlsxBuild === 'function');
  const R = await p.evaluate(() => {
    const colis = [{n:1, q:60, items:[{lineId:'x', lib:'PHARMA_FEMME COL V NOIR', size:'M', q:60}]},
                   {n:2, q:100, items:[{lineId:'y', lib:'Gilet noir homme', size:'XXXL', q:40}, {lineId:'z', lib:'Gilet pro femme', size:'L', q:60}]},
                   {n:3, q:50, items:[{lineId:'a', lib:'Gilet pro femme', size:'L', q:20}, {lineId:'b', lib:'Gilet pro femme', size:'XL', q:10}, {lineId:'c', lib:'GILET PRO FEMME', size:'L', q:20}]}];
    const L = niceLabelLignes('PK202611', 'ALLOGA', colis), i = k => NL_CHAMPS.indexOf(k);
    const g = {cols:NL_CHAMPS.map(() => 12), rows:[], merges:[]}; [NL_CHAMPS].concat(L).forEach((row, a) => row.forEach((v, c) => gset(g, a, c, v, {sz:10})));
    return {champs:NL_CHAMPS.slice(-5), c1:[L[0][i('N_Colis')], L[0][i('Bloc_Tailles')], L[0][i('Bloc_Modeles')], L[0][i('Bloc_Quantites')]],
      c2:[L[1][i('Bloc_Tailles')], L[1][i('Bloc_Modeles')], L[1][i('Bloc_Quantites')], L[1][i('Total_Carton')]], ancien:L[1][i('MODELE')], c3:[L[2][i('Bloc_Tailles')], L[2][i('Bloc_Quantites')]],
      xlsx:Array.from(xlsxBuild([{name:'Etiquettes', grid:g, first:1}]))};
  });
  r.push(['champs de l\'étiquette colisage ajoutés', R.champs.join() === 'N_Colis,Bloc_Tailles,Bloc_Modeles,Bloc_Quantites,Total_Carton']);
  r.push(['carton 1 : M / PHARMA FEMME COL V NOIR / 60', R.c1.join('|') === '1|M|PHARMA FEMME COL V NOIR|60']);
  r.push(['carton mixte : une ligne par modèle et taille', R.c2.join('|') === 'XXXL\nL|GILET NOIR HOMME\nGILET PRO FEMME|40\n60|100']);
  r.push(['même référence de deux commandes : une seule ligne, quantités additionnées', R.c3.join('|') === 'L\nXL|40\n10']);
  r.push(['anciens champs inchangés (MODELE joint par « + »)', R.ancien === 'GILET NOIR HOMME + GILET PRO FEMME']);
  fs.writeFileSync('/tmp/nl-test.xlsx', Buffer.from(R.xlsx));
  const X = Buffer.from(R.xlsx);
  r.push(['retour à la ligne conservé dans le fichier Excel', X.includes('GILET NOIR HOMME\nGILET PRO FEMME') && X.includes('XXXL\nL')]);
  r.push(['aucune erreur JavaScript', !err.length]);
  await b.close(); s.close && s.close();
  let ok = 0; r.forEach(([l, c]) => { if(c) ok++; console.log((c ? '  ok    ' : '  ÉCHEC ') + l); }); if(err.length) console.log(err.join('\n'));
  console.log(`Base NiceLabel blocs : ${ok}/${r.length} contrôles conformes`); process.exit(ok === r.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
