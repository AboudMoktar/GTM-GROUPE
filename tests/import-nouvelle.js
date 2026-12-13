#!/usr/bin/env node
// « Nouvelle commande » : bouton « 📤 Importer un fichier Excel » visible pendant la saisie (13/12/2026) —
// modèle des commandes (par modèle, taille et quantité) lu tout seul, aperçu puis import.
'use strict';
const {chromium} = require('playwright'); const serveur = require(__dirname + '/serveur.js'); const fs = require('fs');
(async () => {
  const s = serveur.demarrer(8841), b = await chromium.launch(), r = [], err = [];
  const p = await (await b.newContext({viewport: {width: 1300, height: 900}})).newPage(); p.on('pageerror', e => err.push(e.message)); p.on('dialog', d => d.accept());
  await p.goto('http://localhost:8841/suivi-commandes.html'); await p.waitForFunction(() => typeof S === 'object' && !!window.pkImportCommandes);
  const b64 = await p.evaluate(async () => {
    const g = pkImportCommandes.feuilleModele('PK209905-1'); let hr = -1, cL = -1, cT = -1, cN = -1, cA = -1, n = 0;
    g.rows.forEach((row, i) => (row.cells || []).forEach((c, j) => { const v = String((c || {}).v || '').toUpperCase(); if (v === 'LIBELLE'){ hr = i; cL = j; } if (v === 'TAILLE' && hr === i) cT = j; if (v === 'NEOLYS' && hr === i) cN = j; if (v === 'ALLOGA' && hr === i) cA = j; }));
    for (let i = hr + 1; i < g.rows.length && n < 2; i++){ const c = g.rows[i].cells || []; if (/PHARMA_HOMME COL V NOIR/.test(String((c[cL] || {}).v)) && /^(M|L)$/.test(String((c[cT] || {}).v))){ c[cN] = {v: 100, st: {}}; c[cA] = {v: 50, st: {}}; n++; } }
    g.rows.forEach(row => (row.cells || []).forEach(c => { if (c && /^PK\\d{6}/.test(String(c.v || ''))) c.v = 'PK209905-1'; }));
    const d = xlsxBuild([{name: 'PK209905', grid: g}]); const blob = d instanceof Blob ? d : new Blob([d]); const u8 = new Uint8Array(await blob.arrayBuffer()); let bin = ''; u8.forEach(x => bin += String.fromCharCode(x)); return btoa(bin);
  });
  fs.writeFileSync('/tmp/cmd-test.xlsx', Buffer.from(b64, 'base64'));
  await p.evaluate(() => { ui.tab = 'cmd'; ui.cmdEd = {nouveau: true, lot: '', q: {}}; render(); }); await p.waitForTimeout(200);
  r.push(['bouton « Importer un fichier Excel » dans Nouvelle commande', await p.locator('[data-import-excel="cmd"]').count() === 1]);
  await p.locator('[data-import-excel="cmd"] + input[type=file]').setInputFiles('/tmp/cmd-test.xlsx'); await p.waitForTimeout(800);
  const txt = await p.locator('.sx-box').textContent().catch(() => '');
  r.push(['aperçu de la commande lue (NEOLYS 200 · ALLOGA 100)', /NEOLYS 200 · ALLOGA 100/.test(txt) || txt.slice(0, 200)]);
  await p.locator('.sx-go').click().catch(() => {}); await p.waitForTimeout(400);
  r.push(['commande importée : 4 lignes, 300 pièces', await p.evaluate(() => { const L = S.lines.filter(l => /^PK209905/.test(l.lot)); return L.length === 4 && L.reduce((a, l) => a + l.qty, 0) === 300; }) || await p.evaluate(() => JSON.stringify(S.lines.map(l => l.lot + ':' + l.qty)))]);
  r.push(['aucune erreur', err.length === 0 || err.join(' | ')]);
  r.forEach(([t, ok]) => console.log((ok === true ? 'ok   ' : 'ÉCHEC ') + t + (ok === true ? '' : ' : ' + ok)));
  await b.close(); s.close(); process.exit(r.every(x => x[1] === true) ? 0 : 1);
})();
