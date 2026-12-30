#!/usr/bin/env node
// Import d'une commande quelle que soit l'organisation du fichier (13/12/2026) : feuille NEOLYS sans titre de colonne
// des quantités, feuille ALLOGA avec « FR », feuille « SOUTIEN GORGE » (Model A-B / C-D, Qté) → toutes importées,
// chacune sur son client. Données d'essai.
'use strict';
const {chromium} = require('playwright'); const serveur = require(__dirname + '/serveur.js'); const fs = require('fs');
(async () => {
  const s = serveur.demarrer(8843), b = await chromium.launch(), r = [], err = [];
  const p = await b.newPage(); p.on('pageerror', e => err.push(e.message)); p.on('dialog', d => d.accept());
  await p.goto('http://localhost:8843/suivi-commandes.html'); await p.waitForFunction(() => typeof S === 'object' && !!window.pkImportCommandes); await p.evaluate(() => chargerXLSX());   // bibliothèque Excel chargée à la demande (15/12/2026)
  const b64 = await p.evaluate(() => {
    const wb = XLSX.utils.book_new(), add = (n, aoa) => XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), n);
    add('COMMANDE NEOLYS', [['Commande: MARS 2099', '', 'LOT'], ['', '', 'PK209903'], [], ['Model', 'LIBELLE', 'Taille', '', 'Total'],
      ['PHARMA-HOMME', 'PHARMA_HOMME COL V NOIR ', 'XS', 10, 40], ['', 'PHARMA_HOMME COL V NOIR ', 'S', ''], ['', 'PHARMA_HOMME COL V NOIR ', 'M', 30], ['', '', '', '', 40], ['', 'EXOSQUELETTE ']]);
    add('COMMANDE ALLOGA', [['Commande: MARS', '', 'LOT', 'ANNEE'], ['', '', 'PK209903', 2099], [], ['Model', 'LIBELLE', 'Taille', 'FR', 'Total'],
      ['PHARMA-HOMME', 'PHARMA_HOMME COL V NOIR ', 'M', 20, 25], ['', 'PHARMA_HOMME COL V NOIR ', 'L', 5]]);
    add('SOUTIEN GORGE', [[], ['Commande MARS', '', '', '', '', 'LOT'], ['', '', '', '', '', 'PK209903'], ['Model', 'Taille', 'Qté', '', '', '', '', 'Total'], [],
      ['A-B', 'S', 7, '', '', '', '', 12], ['', '2XL', 5], ['C-D', 'S', ''], ['', 'M', 3], ['', '', 15, 0, 0, 0, 0, 15]]);
    const u8 = XLSX.write(wb, {type: 'array', bookType: 'xlsx'}); let bin = ''; new Uint8Array(u8).forEach(x => bin += String.fromCharCode(x)); return btoa(bin);
  });
  fs.writeFileSync('/tmp/import-souple.xlsx', Buffer.from(b64, 'base64'));
  await p.evaluate(() => { ui.tab = 'cmd'; ui.cmdEd = {nouveau: true, lot: '', q: {}}; render(); }); await p.waitForTimeout(200);
  await p.locator('[data-import-excel="cmd"] + input[type=file]').setInputFiles('/tmp/import-souple.xlsx'); await p.waitForTimeout(1200);
  const L = await p.evaluate(() => S.lines.filter(l => l.lot === 'PK209903-1').map(l => l.client + '|' + l.lib + '|' + l.size + '|' + l.qty + '|' + l.year).sort());
  const has = x => L.indexOf(x) >= 0;
  r.push(['NEOLYS sans titre de colonne : XS 10, M 30', has('NEOLYS|PHARMA_HOMME COL V NOIR|XS|10|2099') && has('NEOLYS|PHARMA_HOMME COL V NOIR|M|30|2099')]);
  r.push(['ALLOGA (colonne FR) : M 20, L 5', has('ALLOGA|PHARMA_HOMME COL V NOIR|M|20|2099') && has('ALLOGA|PHARMA_HOMME COL V NOIR|L|5|2099')]);
  r.push(['brassières (feuille SOUTIEN GORGE) : A-B S 7, A-B XXL 5, C-D M 3', has('NEOLYS|BRASSIÈRE A-B|S|7|2099') && has('NEOLYS|BRASSIÈRE A-B|XXL|5|2099') && has('NEOLYS|BRASSIÈRE C-D|M|3|2099')]);
  r.push(['rien d\'autre (totaux et lignes vides ignorés) : 7 lignes', L.length === 7 || L.join(' ; ')]);
  r.push(['aucune erreur', err.length === 0 || err.join(' | ')]);
  r.forEach(([t, ok]) => console.log((ok === true ? 'ok   ' : 'ÉCHEC ') + t + (ok === true ? '' : ' : ' + ok)));
  await b.close(); s.close(); process.exit(r.every(x => x[1] === true) ? 0 : 1);
})();
