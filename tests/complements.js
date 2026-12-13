#!/usr/bin/env node
// Compléments de commande (12/12/2026) : les pièces s'ajoutent à la commande choisie (en cours), la consommation de toute
// la commande se recalcule, le complément a sa propre fiche de consommation ; retirer / commande clôturée. Données d'essai.
'use strict';
const {chromium} = require('playwright'); const serveur = require(__dirname + '/serveur.js');
(async () => {
  const s = serveur.demarrer(8838), b = await chromium.launch(), p = await b.newPage({viewport:{width:1300, height:900}}); const err = []; p.on('pageerror', e => err.push(e.message)); p.on('dialog', d => d.accept());
  await p.goto('http://localhost:8838/suivi-commandes.html'); await p.waitForFunction(() => typeof S === 'object' && typeof besoinsMatieres === 'function' && !!window.pkComplements && !!S.nomen);
  const r = await p.evaluate(() => {
    const out = []; normaliserAssemblage(); if (appliquerMajNomenclature()) assurerTissus();
    const L = (id, lib, sz, q, cl) => ({id, lot:'PK202612-1', year:2026, client:cl || 'NEOLYS', model:modelOf(lib), lib, size:sz, qty:q, cc:0});
    S.lines.push(L('P1', 'PHARMA_HOMME COL V NOIR', 'M', 100), L('P2', 'PHARMA_HOMME COL V NOIR', 'XXXL', 40));
    S.lots['PK202612-1'] = {ready:'2026-11-29'}; coefFiger('PK202612-1');
    const R = 'PAC-PACK-PHARMA-HOMME', avant = besoinsMatieres('PK202612-1')[R].tot;
    const n = pkComplements.ajouter('PK202612-1', [{client:'NEOLYS', lib:'PHARMA_HOMME COL V NOIR', size:'M', q:20}, {client:'ALLOGA', lib:'PHARMA_HOMME COL V NOIR', size:'L', q:30}], '2026-12-12');
    out.push(['complément N°1 enregistré sur la commande', n === 1 && pkComplements.liste('PK202612-1').length === 1]);
    out.push(['quantités de la commande ajustées toutes seules (M 100 → 120, L ALLOGA ajoutée : 30)', lineById('P1').qty === 120 && (findLine('PK202612-1', 'ALLOGA', 'PHARMA_HOMME COL V NOIR', 'L') || {}).qty === 30]);
    const apres = besoinsMatieres('PK202612-1')[R].tot;
    const g = pkComplements.ficheConsoGrid('PK202612-1', 1), x = (g.lignes || []).filter(y => y.ref === R)[0] || {};
    const attendu = cutQty(20, 'PHARMA-HOMME') + cutQty(30, 'PHARMA-HOMME');
    out.push(['fiche du complément : ses pièces seules (' + x.theo + ' = ' + attendu + ' packs à couper)', Math.abs((x.theo || 0) - attendu) < 0.01]);
    out.push(['consommation de toute la commande ajustée (' + avant + ' → ' + apres + ')', apres > avant && Math.abs(apres - avant - (cutQty(120, 'PHARMA-HOMME') - cutQty(100, 'PHARMA-HOMME') + cutQty(30, 'PHARMA-HOMME'))) < 0.01]);
    out.push(['titre de la fiche du complément', /Consommation du complément N°1 \(50 pièces/.test(g.rows[0].cells[2].v)]);
    out.push(['commande inchangée après la fiche du complément', lineById('P1').qty === 120 && S.lines.filter(l => l.lot === 'PK202612-1').length === 3]);
    applyDocs(JSON.parse(JSON.stringify(desiredDocs())));   /* fermer et rouvrir l'application : relu depuis la sauvegarde */
    out.push(['après rechargement : complément, quantités et fiche toujours là', pkComplements.liste('PK202612-1').length === 1 && lineById('P1').qty === 120 && Math.abs(((pkComplements.ficheConsoGrid('PK202612-1', 1).lignes || []).filter(y => y.ref === R)[0] || {}).theo - attendu) < 0.01]);
    const docs = pkComplements.docs('PK202612-1').map(d => d.t);
    out.push(['documents : consommation + fiche de coupe du complément', docs.indexOf('Consommation du complément N°1') >= 0 && docs.some(t => /^Fiche de coupe du complément N°1/.test(t)) && docs.some(t => /^Fiche d'assemblage du complément N°1 \(GADH\)/.test(t))]);
    pkComplements.retirer('PK202612-1', 1);
    out.push(['retirer le complément : commande revenue à 100', lineById('P1').qty === 100 && !(findLine('PK202612-1', 'ALLOGA', 'PHARMA_HOMME COL V NOIR', 'L') || {}).qty && !pkComplements.liste('PK202612-1').length]);
    S.lots['PK202612-1'].closed = '2026-12-12'; let e2 = '';
    try { pkComplements.ajouter('PK202612-1', [{client:'NEOLYS', lib:'PHARMA_HOMME COL V NOIR', size:'M', q:5}]); } catch (e) { e2 = e.message; }
    out.push(['commande clôturée : refusé', /clôturée/.test(e2)]); S.lots['PK202612-1'].closed = '';
    return out;
  });
  // écran : carte dans la commande, saisie et aperçu (choix du lot)
  await p.evaluate(() => { ui.tab = 'cmd'; ui.lot = 'PK202612-1'; render(); });
  await p.waitForTimeout(300);
  r.push(['carte « Compléments de commande » dans la commande', await p.locator('.cpl-carte').count() === 1]);
  await p.locator('[data-cpl-saisie]').click(); await p.waitForTimeout(300);
  r.push(['saisie identique à la commande : même feuille (NEOLYS, ALLOGA…), vide', /Complément de la commande PK202612-1/.test(await p.locator('#view h2').first().textContent()) && (await p.locator('table.cmdT tr.h2 th').allTextContents()).join('|').includes('NEOLYS|ALLOGA') && await p.locator('table.cmdT input[data-c="NEOLYS"][data-lib="PHARMA_HOMME COL V NOIR"][data-sz="M"]').inputValue() === '']);
  const cel = p.locator('table.cmdT input[data-c="NEOLYS"][data-lib="PHARMA_HOMME COL V NOIR"][data-sz="M"]'); await cel.fill('15'); await cel.press('Enter'); await p.waitForTimeout(150);
  await p.screenshot({path:'/tmp/cpl-saisie.png'});
  await p.locator('.cm-barre button:has-text("Valider")').click(); await p.waitForTimeout(250);
  await p.screenshot({path:'/tmp/cpl-apercu.png'});
  r.push(['aperçu : choix de la commande en cours', await p.locator('select.cpl-lot option').count() >= 1]);
  await p.locator('[data-cpl-ok]').click(); await p.waitForTimeout(400);
  r.push(['saisie directe : +15 sur M', await p.evaluate(() => lineById('P1').qty === 115 && pkComplements.liste('PK202612-1').length === 1)]);
  await p.evaluate(() => { ui.tab = 'cmd'; ui.lot = 'PK202612-1'; render(); }); await p.waitForTimeout(250);
  r.push(['fiches du complément par centre (coupe, assemblage GADH, consommation)', (await p.locator('[data-cpl-fiche]').allTextContents()).join('|').includes('Assemblage GADH') && (await p.locator('[data-cpl-fiche]').allTextContents()).some(x => /^Coupe /.test(x))]);
  await p.locator('.cpl-carte').screenshot({path:'/tmp/cpl-carte.png'});
  // import Excel : fichier au format de la commande (modèle), LOT du fichier ignoré → lot choisi
  await p.evaluate(async () => {
    const g = pkImportCommandes.feuilleModele('PK209901'); let hr = -1, cL = -1, cT = -1, cN = -1;
    g.rows.forEach((row, i) => (row.cells || []).forEach((c, j) => { const v = String((c || {}).v || '').toUpperCase(); if (v === 'LIBELLE'){ hr = i; cL = j; } if (v === 'TAILLE') cT = j; if (v === 'NEOLYS' && hr === i) cN = j; }));
    for (let i = hr + 1; i < g.rows.length; i++){ const c = g.rows[i].cells || []; if (/PHARMA_HOMME COL V NOIR/.test(String((c[cL] || {}).v)) && String((c[cT] || {}).v) === 'XXXL'){ c[cN] = {v:7, st:{}}; break; } }
    const data = xlsxBuild([{name:'C', grid:g}]), blob = data instanceof Blob ? data : new Blob([data]);
    pkComplements.importer(new File([blob], 'complement.xlsx'), 'PK202612-1');
  });
  await p.waitForSelector('[data-cpl-ok]', {timeout:8000}).catch(() => {});
  const txt = await p.locator('.sx-box').textContent().catch(() => '');
  await p.locator('[data-cpl-ok]').click().catch(() => {}); await p.waitForTimeout(400);
  r.push(['import Excel : complément N°2 (+7 XXXL) sur le lot choisi', /\+7/.test(txt) && await p.evaluate(() => lineById('P2').qty === 47 && pkComplements.liste('PK202612-1').some(c => c.n === 2)) || txt.slice(0, 200)]);
  r.push(['aucune erreur', err.length === 0 || err.join(' | ')]);
  r.forEach(([t, ok]) => console.log((ok === true ? 'ok   ' : 'ÉCHEC ') + t + (ok === true ? '' : ' : ' + ok)));
  await b.close(); s.close(); process.exit(r.every(x => x[1] === true) ? 0 : 1);
})();
