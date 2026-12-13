#!/usr/bin/env node
// Historique TEK-TREND — détail des commandes (13/12/2026) : import du fichier Excel d'une commande (NEOLYS, ALLOGA,
// brassières), saisie comme la fiche de commande, récapitulatif de l'année (une colonne par commande, totaux par
// taille, libellé et modèle) avec les commandes du suivi, et son export Excel. Données inventées.
'use strict';
const {chromium} = require('playwright'); const serveur = require(__dirname + '/serveur.js'); const fs = require('fs');
let echecs = 0; function ok(c, m){ console.log((c ? 'ok   ' : 'ÉCHEC ') + m); if (!c) echecs++; }
(async () => {
  const s = serveur.demarrer(8851), b = await chromium.launch();
  const p = await (await b.newContext({viewport:{width:1366, height:900}, serviceWorkers:'block', acceptDownloads:true})).newPage(); const err = [];
  p.on('pageerror', e => { if (!/firebase/i.test(e.message)) err.push(e.message); }); p.on('dialog', d => d.accept());
  await p.route(u => !String(u).startsWith('http://localhost'), r => r.abort());
  await p.goto('http://localhost:8851/index.html'); await p.waitForFunction(() => typeof renderHistoriqueTek === 'function');
  await p.evaluate(() => {
    const H = 'PHARMA_HOMME COL V NOIR', F = 'PHARMA_FEMME COL V NOIR';
    memoryCache['grp1_suivi_index'] = ['cfg', 'lines-PK202611-1'];
    memoryCache['grp1_suivi_d_cfg'] = {nomen:[['PHARMA-HOMME', H, 'S'], ['PHARMA-HOMME', H, 'M'], ['PHARMA-HOMME', H, 'L'], ['PHARMA-FEMME COL V', F, 'S'], ['PHARMA-FEMME COL V', F, 'M'],
      ['BRASSIÈRE', 'BRASSIÈRE A-B', 'S'], ['BRASSIÈRE', 'BRASSIÈRE A-B', 'M']]};
    memoryCache['grp1_suivi_d_lines-PK202611-1'] = {lot:'PK202611-1', lines:[['a1', 0, 'NEOLYS', 'PHARMA-HOMME', H, 'M', 100], ['a2', 0, 'ALLOGA', 'PHARMA-HOMME', H, 'L', 40]]};
    hlEcritureAutorisee = () => true;
    currentUser = {username:'u', nom:'Essai', role:'admin', profil:'sysadmin', groupe:true, societes:{tek:true}};
    activeSociete = 'tek'; activeModule = 'factures'; renderShell(); nav('fact-historique');
  });
  await p.waitForTimeout(300);
  // fichier Excel d'une commande : NEOLYS sans titre de quantité, ALLOGA, feuille soutien-gorge
  const b64 = await p.evaluate(async () => { await chargerBib('xlsx');
    const wb = XLSX.utils.book_new(), add = (n, aoa) => XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), n);
    add('COMMANDE NEOLYS', [['Commande: JANVIER 2026', '', 'LOT'], ['', '', 'PK202601-1'], [], ['Model', 'LIBELLE', 'Taille', '', 'Total'],
      ['PHARMA-HOMME', 'pharma_homme col v noir ', 'S', 10], ['', 'PHARMA_HOMME COL V NOIR', 'M', 30], ['PHARMA-FEMME COL V', 'PHARMA_FEMME COL V NOIR', 'S', 5], ['', '', '', '', 45]]);
    add('COMMANDE ALLOGA', [['Commande: JANVIER', '', 'LOT'], ['', '', 'PK202601-1'], [], ['Model', 'LIBELLE', 'Taille', 'FR', 'Total'], ['PHARMA-HOMME', 'PHARMA_HOMME COL V NOIR', 'M', 20]]);
    add('SOUTIEN GORGE', [['Commande JANVIER', '', 'LOT'], ['', '', 'PK202601-1'], ['Model', 'Taille', 'Qté'], ['A-B', 'S', 7], ['', 'M', 3]]);
    const u8 = XLSX.write(wb, {type:'array', bookType:'xlsx'}); let bin = ''; new Uint8Array(u8).forEach(x => bin += String.fromCharCode(x)); return btoa(bin); });
  fs.writeFileSync('/tmp/hist-PK202601-1.xlsx', Buffer.from(b64, 'base64'));
  await p.locator('.hk-fichier input[type=file]').setInputFiles('/tmp/hist-PK202601-1.xlsx'); await p.waitForTimeout(800);
  const c1 = await p.evaluate(() => { const c = Object.values(getJSON('fact_historique', {}).commandes).find(x => x.num === 'PK202601-1'); return c && {sv:c.sv, br:c.br, exo:c.exo, l:c.lignes.map(a => a.slice(0, 4).join('|')).sort()}; });
  ok(c1 && c1.l.join(',') === 'ALLOGA|PHARMA_HOMME COL V NOIR|M|20,NEOLYS|BRASSIÈRE A-B|M|3,NEOLYS|BRASSIÈRE A-B|S|7,NEOLYS|PHARMA_FEMME COL V NOIR|S|5,NEOLYS|PHARMA_HOMME COL V NOIR|M|30,NEOLYS|PHARMA_HOMME COL V NOIR|S|10',
    'import Excel : NEOLYS, ALLOGA et brassières, libellés remis comme au catalogue (' + (c1 && c1.l.join(' ; ')) + ')');
  ok(c1 && c1.sv === 65 && c1.br === 10 && c1.exo === 0, 'totaux de la commande calculés du détail : 65 sous-vêtements, 10 brassières');
  // saisie comme la fiche de commande
  await p.fill('#hk-num', 'PK202602-1'); await p.click('text=Saisir le détail (modèles, tailles)'); await p.waitForTimeout(300);
  ok(await p.locator('#hk-edit').count() === 1 && await p.locator('#hk-edit .hk-eq').count() === 14, 'grille de saisie : 7 tailles du catalogue × NEOLYS, ALLOGA');
  const q = async (k, v) => { const i = p.locator(`#hk-edit .hk-eq[data-k="${k}"]`); await i.fill(String(v)); await i.dispatchEvent('input'); };
  await q('PHARMA_HOMME COL V NOIR|M|NEOLYS', 50); await q('PHARMA_HOMME COL V NOIR|L|ALLOGA', 12); await q('BRASSIÈRE A-B|S|NEOLYS', 8);
  ok((await p.textContent('#hk-etot')).replace(/\s/g, '') === '70', 'total de la saisie mis à jour en direct : 70');
  await p.click('text=Enregistrer la commande PK202602-1'); await p.waitForTimeout(300);
  const c2 = await p.evaluate(() => { const c = Object.values(getJSON('fact_historique', {}).commandes).find(x => x.num === 'PK202602-1'); return c && c.sv + '|' + c.br + '|' + c.lignes.length; });
  ok(c2 === '62|8|3', 'commande saisie enregistrée : 62 sous-vêtements, 8 brassières, 3 lignes');
  await p.fill('#hk-num', 'PK202611-1'); await p.click('text=Saisir le détail (modèles, tailles)'); await p.waitForTimeout(200);
  ok(await p.locator('#hk-edit').count() === 0, 'novembre 2026 : se saisit dans le suivi, pas ici');
  // récapitulatif
  const R = await p.evaluate(() => histRecapGrille());
  ok(R[2].join('|') === 'Model|LIBELLE|Taille|PK202601-1|PK202602-1|PK202611-1|Total 2026', 'récapitulatif : une colonne par commande, commande du suivi comprise (' + R[2].join('|') + ')');
  const ligne = (lib, z) => (R.find(r => r[1] === lib && r[2] === z) || []).join('|');
  ok(ligne('PHARMA_HOMME COL V NOIR', 'M') === 'PHARMA-HOMME|PHARMA_HOMME COL V NOIR|M|50|50|100|200', 'PHARMA_HOMME M : 50 + 50 + 100 = 200 (' + ligne('PHARMA_HOMME COL V NOIR', 'M') + ')');
  ok((R.find(r => r[1] === 'Total PHARMA_HOMME COL V NOIR') || []).slice(3).join('|') === '60|62|140|262', 'sous-total par libellé : 60, 62, 140 → 262');
  ok((R.find(r => r[1] === 'Total BRASSIÈRE A-B') || []).slice(3).join('|') === '10|8||18', 'brassières : 10, 8 → 18');
  ok(R[R.length - 1].join('|') === 'TOTAL 2026|||75|70|140|285', 'total général : 75, 70, 140 → 285 (' + R[R.length - 1].join('|') + ')');
  ok(await p.locator('#hk-recap tbody tr').count() === R.length - 4, 'récapitulatif affiché à l\'écran, mêmes lignes que l\'export');
  // export Excel : fichier capturé à sa création, puis relu (ExcelJS indisponible ici : export simple de secours)
  await p.evaluate(() => { const o = URL.createObjectURL; window.__blobs = []; URL.createObjectURL = (x) => { window.__blobs.push(x); return o(x); }; });
  await p.click('text=Télécharger (Excel)'); await p.waitForTimeout(1500);
  const X = await p.evaluate(async () => { const bl = window.__blobs.filter(x => x instanceof Blob && /sheet/.test(x.type)).pop(); if(!bl) return null;
    const wb = XLSX.read(await bl.arrayBuffer(), {type:'array'}), r = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], {header:1, defval:''});
    return {nom:wb.SheetNames[0], entete:r[2].join('|'), total:r[r.length - 1].join('|')}; });
  ok(X && X.nom === 'Commandes 2026' && X.entete === 'Model|LIBELLE|Taille|PK202601-1|PK202602-1|PK202611-1|Total 2026' && X.total === 'TOTAL 2026|||75|70|140|285', 'export Excel : même tableau (' + JSON.stringify(X) + ')');
  // modification d'une commande importée
  await p.locator('tr', {hasText:'PK202601-1'}).first().locator('button[title="Modifier le détail"]').click(); await p.waitForTimeout(300);
  ok(await p.inputValue('#hk-edit .hk-eq[data-k="PHARMA_HOMME COL V NOIR|M|NEOLYS"]') === '30', 'modifier : la grille reprend le détail importé');
  await q('PHARMA_HOMME COL V NOIR|M|NEOLYS', 35); await p.click('text=Enregistrer la commande PK202601-1'); await p.waitForTimeout(300);
  ok(await p.evaluate(() => Object.values(getJSON('fact_historique', {}).commandes).find(x => x.num === 'PK202601-1').sv) === 70, 'modification enregistrée : 70 sous-vêtements');
  // classeur de plusieurs commandes (une feuille par commande, feuille vide et mode d'emploi ignorés)
  const b64m = await p.evaluate(() => {
    const wb = XLSX.utils.book_new(), add = (n, aoa) => XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), n);
    const f = (num, q) => [['FICHE DE COMMANDE PERCKO'], [], ['LOT', 'ANNEE'], [num, 2026], [], ['Model', 'LIBELLE', 'Taille', 'NEOLYS', 'ALLOGA', 'FLÉCHÉS', 'Total'],
      ['PHARMA-HOMME', 'PHARMA_HOMME COL V NOIR', 'S', q[0], '', '', q[0]], ['', 'PHARMA_HOMME COL V NOIR', 'M', '', q[1], q[2], q[1] + q[2]], ['TOTAL', '', '', q[0], q[1], q[2], q[0] + q[1] + q[2]]];
    add("Mode d'emploi", [['Une feuille par commande'], ['Remplir les cases jaunes']]);
    add('PK202603-1 Mars', f('PK202603-1', [11, 22, 3])); add('PK202604-1 Avril', f('PK202604-1', ['', '', ''])); add('PK202605-1 Mai', f('PK202605-1', [4, '', '']));
    const u8 = XLSX.write(wb, {type:'array', bookType:'xlsx'}); let bin = ''; new Uint8Array(u8).forEach(x => bin += String.fromCharCode(x)); return btoa(bin); });
  fs.writeFileSync('/tmp/hist-classeur.xlsx', Buffer.from(b64m, 'base64'));
  await p.locator('.hk-fichier input[type=file]').setInputFiles('/tmp/hist-classeur.xlsx'); await p.waitForTimeout(800);
  const M = await p.evaluate(() => Object.values(getJSON('fact_historique', {}).commandes).filter(c => /PK20260[345]/.test(c.num)).map(c => c.num + ':' + c.lignes.map(a => a[0] + ' ' + a[2] + ' ' + a[3]).join(',')).sort().join(' ; '));
  ok(M === 'PK202603-1:NEOLYS S 11,ALLOGA M 22,FLÉCHÉS M 3 ; PK202605-1:NEOLYS S 4', 'un classeur, plusieurs commandes : mars et mai importés, avril vide ignoré (' + M + ')');
  // mobile
  await p.setViewportSize({width:390, height:800}); await p.waitForTimeout(200);
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= 392), 'mobile : la page ne déborde pas (tableaux défilants)');
  if(process.env.CAPTURE) await p.locator('#hk-recap').screenshot({path:'/tmp/recap.png'});
  ok(err.length === 0, 'aucune erreur' + (err.length ? ' : ' + err.join(' | ') : ''));
  await b.close(); s.close(); process.exit(echecs ? 1 : 0);
})();
