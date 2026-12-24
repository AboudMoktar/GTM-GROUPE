#!/usr/bin/env node
// Stock de départ par fichier Excel (24/12/2026) : remise à zéro, export, fichier rempli (vrai .xlsx), chargement, enregistrement en une
// fois, restauration. En format téléphone, par les vrais boutons. Données fictives.
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), {chromium} = require('playwright'); const serveur = require(__dirname + '/serveur.js');
(async () => {
  const s = serveur.demarrer(8799), b = await chromium.launch(), p = await b.newPage({viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true, acceptDownloads: true}), err = [], R = [], cap = async (n, pl) => { if (process.env.CAPTURES) await p.screenshot({path: process.env.CAPTURES + '/' + n + '.png', fullPage: !!pl}); };
  p.on('pageerror', e => err.push(e.message)); await p.route(u => !String(u).startsWith('http://localhost'), r => r.abort());
  await p.goto('http://localhost:8799/suivi-commandes.html?vue=stock'); await p.waitForFunction(() => typeof stockRemettreAZero === 'function' && !!S.mat && !!S.lines); p.setDefaultTimeout(6000);
  const ok = (l, c, d) => R.push([l, !!c, d === undefined ? '' : typeof d === 'string' ? d : JSON.stringify(d)]), conf = async () => { await p.click('.s2-modale >> text=Confirmer'); await p.waitForTimeout(200); };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stk-')), exporter = async () => { await p.evaluate(() => { window.__f = null; window.saveFile = (n, d) => { window.__f = {n, d: Array.from(d).map(c => String.fromCharCode(c)).join('')}; }; }); await p.click('text=📗 Exporter'); const x = await p.evaluate(() => window.__f), f = path.join(dir, x.n); fs.writeFileSync(f, Buffer.from(x.d, 'latin1')); return f; };
  // réécrit le classeur exporté comme le ferait Excel ; modif reçoit les lignes
  const remplir = async (f, modif, nom) => { const b64 = await p.evaluate(async ([x, fn]) => { await chargerXLSX(); const wb = XLSX.read(x, {type: 'base64'}), n = wb.SheetNames[0], rows = XLSX.utils.sheet_to_json(wb.Sheets[n], {header: 1, defval: '', raw: true}); (0, eval)('(' + fn + ')')(rows, k => rows[0].indexOf(k), r => rows.find(y => y[0] === r)); const w2 = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(w2, XLSX.utils.aoa_to_sheet(rows), n); return XLSX.write(w2, {type: 'base64', bookType: 'xlsx'}); }, [fs.readFileSync(f).toString('base64'), modif.toString()]); const o = path.join(dir, nom); fs.writeFileSync(o, Buffer.from(b64, 'base64')); return o; };
  const charger = async f => { await p.setInputFiles('#fStockComplet', f); await p.waitForSelector('.xls-apercu'); };
  await p.evaluate(() => { normaliserAssemblage(); if (appliquerMajNomenclature()) assurerTissus();
    S.mat['ZT-HUILE'] = ['HUILE ESSAI', 'Accessoire', 'kg']; S.mat['ZP-MIX'] = ['MIXTE ESSAI', 'Accessoire', 'm']; S.sp['ZP-MIX'] = {prop: 'PERCKO'};
    const mv = (id, t, ref, q, pr) => { S.mv[id] = Object.assign({id, t, ref, q, d: '2026-12-06', ts: 1000}, pr ? {pr} : {}); }; mv('a', 'S', 'TIS-CARESSE-NOIR', 50); mv('b', 'S', 'FIL-EPIC120-9700', 900); mv('c', 'E', 'ZT-HUILE', 12, 'TEK-TREND'); mv('d', 'E', 'ZP-MIX', 30, 'TEK-TREND'); mv('e', 'E', 'ZP-MIX', 7, 'PERCKO');
    stockAller('tb'); });
  await p.click('text=📗 Fichier Excel'); await cap('fichier');
  // 1. remise à zéro
  await p.click('text=Mettre à zéro…'); await conf();
  const r1 = await p.evaluate(() => ({pp: Object.values(physParProp()).every(o => Object.values(o).every(q => !q)), anciens: ['a', 'b', 'c', 'd', 'e'].every(k => S.mv[k] && S.mv[k].q > 0), jamais: stockLignes().every(l => l.jamais), refus: refusAnnulation(S.mv.c), n: Object.values(S.mv).filter(m => m.st === 'raz').length}));
  ok('remise à zéro : tout à 0 chez les deux propriétaires, anciens mouvements gardés, tout redevient à compter', r1.pp && r1.anciens && r1.jamais && r1.n === 5 && /avant la remise à zéro/.test(r1.refus), r1);
  // 2. export
  const f1 = await exporter(), g = await p.evaluate(async x => { await chargerXLSX(); const wb = XLSX.read(x, {type: 'base64'}); return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], {header: 1, defval: ''}); }, fs.readFileSync(f1).toString('base64')), art = g.slice(1).filter(r => r[0] && !/^■/.test(r[0])), iQ = g[0].indexOf('Stock physique compté'), iP = g[0].indexOf('Propriétaire');
  ok('export : tous les articles, quantités à 0, propriétaires remplis, familles en titres', art.length === await p.evaluate(() => Object.keys(S.mat).filter(stkActif).length) && art.every(r => r[iQ] === 0) && art.filter(r => /^TIS-/.test(r[0])).every(r => r[iP] === 'PERCKO') && g.some(r => /^■ STOCK PERCKO · MATIÈRES SOUS-VÊTEMENTS · TISSU/.test(r[0])) && g.some(r => /^■ STOCK TEK-TREND · FIL/.test(r[0])), art.filter(r => r[iQ] !== 0).slice(0, 3));
  if (process.env.CAPTURES) fs.copyFileSync(f1, process.env.CAPTURES + '/export.xlsx');
  // 3. remplissage
  const f2 = await remplir(f1, function (rows, i, L) {
    var Q = i('Stock physique compté'), P = i('Propriétaire'); L('TIS-CARESSE-NOIR')[Q] = 196.5; L('TIS-CARESSE-NOIR')[i('Fournisseur')] = 'FOURN A';
    var f = L('FIL-EPIC120-9700'); f[Q] = 12; f[i('Compté en')] = 'cône'; f[i('Conditionnement')] = 5000;
    var h = L('ZT-HUILE'); h[Q] = 8; h[i('Unité')] = 'litre'; h[i('Compté en')] = 'litre'; h[i('Désignation')] = 'Huile machine'; h[P] = 'TEK-TREND';
    L('FIL-EPIC120-9700')[i('Unité')] = 'cône';
    rows.forEach(function (r) { if (!r[P] && r[0] && !/^■/.test(r[0])) r[P] = 'PERCKO'; });
    var vide = rows[0].map(function () { return ''; }), a = vide.slice(), b = vide.slice(), c = vide.slice(); a[i('Désignation')] = 'Étiquette taille'; a[i('Famille matière')] = 'Étiquettes et cartons'; a[i('Unité')] = 'pcs'; a[P] = 'tek trend'; a[Q] = 300;
    b[i('Désignation')] = 'Sans propriétaire'; b[i('Famille matière')] = 'Accessoire'; b[i('Unité')] = 'm'; b[Q] = 5; rows.push(a, b);
    c[i('Désignation')] = 'Tissu essai'; c[i('Unité')] = 'm'; c[Q] = 44; rows.splice(rows.findIndex(function (r) { return /TISSU$/.test(r[0]); }) + 1, 0, c);
  }, 'rempli.xlsx');
  await charger(f2); await cap('apercu'); ok('aperçu : rien n\'est encore enregistré', await p.evaluate(() => Object.values(physProprio()).every(q => !q)));
  await p.click('text=✔ Enregistrer tout le fichier'); await cap('confirmer'); await conf();
  const r3 = await p.evaluate(() => { const P = physProprio(); return {tissu: P['TIS-CARESSE-NOIR'], fourn: (S.sp['TIS-CARESSE-NOIR'] || {}).fourn, prop: (S.sp['TIS-CARESSE-NOIR'] || {}).prop, fil: P['FIL-EPIC120-9700'], uFil: artUnite('FIL-EPIC120-9700'), huile: P['ZT-HUILE'], mHuile: S.mat['ZT-HUILE'].slice(0, 3), etiq: P['ETIQUETTE-TAILLE'], pEtiq: propDe('ETIQUETTE-TAILLE'), uEtiq: artUnite('ETIQUETTE-TAILLE'), essai: P['TISSU-ESSAI'], pEssai: (S.mat['TISSU-ESSAI'] || [])[1] + '/' + propDe('TISSU-ESSAI'), sans: !!S.mat['SANS-PROPRIETAIRE'], jamais: stockLignes().filter(l => l.actif && l.jamais).map(l => l.ref), msg: (document.getElementById('toast') || {}).textContent}; });
  const att = {tissu: 196.5, fourn: 'FOURN A', prop: 'PERCKO', fil: 60000, uFil: 'm', huile: 8, mHuile: ['HUILE MACHINE', 'Accessoire', 'litre'], etiq: 300, pEtiq: 'TEK-TREND', uEtiq: 'pièce', essai: 44, pEssai: 'Tissu/PERCKO', sans: false, jamais: []}, dif = Object.keys(att).filter(k => JSON.stringify(att[k]) !== JSON.stringify(r3[k]));
  ok('un seul bouton : quantités, cônes en mètres, unité, désignation, fournisseur, nouveaux articles ; ligne incomplète non reprise ; tout est compté', !dif.length, dif.map(k => k + '=' + JSON.stringify(r3[k])).join(' ') + ' ' + r3.msg);
  ok('tableau de bord : mise en route terminée', await p.evaluate(() => { stockAller('tb'); return !document.querySelector('.cmd-et'); }));
  // 4. même fichier renvoyé : quantités dépassées, jamais doublées
  await p.evaluate(() => { stockAller('art'); ui.s2Vue = 'xls'; render(); }); await charger(f2); await p.click('text=✔ Enregistrer tout le fichier'); await p.waitForTimeout(150); if (await p.locator('.s2-modale').count()) await conf();
  ok('même fichier chargé deux fois : stock inchangé', await p.evaluate(() => { const P = physProprio(); return P['TIS-CARESSE-NOIR'] === 196.5 && P['FIL-EPIC120-9700'] === 60000 && P['ETIQUETTE-TAILLE'] === 300; }));
  // 5. export suivant : une cellule non remplie ne change rien
  await p.evaluate(() => { ui.xls = null; render(true); }); const f3 = await exporter(); await charger(f3); await p.click('text=✔ Enregistrer tout le fichier'); await p.waitForTimeout(150); if (await p.locator('.s2-modale').count()) await conf();
  ok('export en cours d\'année renvoyé sans rien remplir : stock inchangé', await p.evaluate(() => { const P = physProprio(); return P['TIS-CARESSE-NOIR'] === 196.5 && P['FIL-EPIC120-9700'] === 60000; }));
  ok('remise à zéro non annulable après le stock de départ', await p.evaluate(() => { try { stockCompletRestaurer(Object.keys(S.scfg).find(k => S.scfg[k].raz), 'x'); return false; } catch (e) { return /ne peut plus/.test(e.message); } }));
  // 6. restauration de l'import
  ok('restaurer l\'import : quantités, unité et désignation d\'avant', await p.evaluate(() => { const id = Object.keys(S.scfg).find(k => (S.scfg[k].crees || []).length); stockCompletRestaurer(id, 'essai'); const P = physProprio(); return !P['TIS-CARESSE-NOIR'] && S.mat['ZT-HUILE'][2] === 'kg' && !stkActif('ETIQUETTE-TAILLE'); }));
  ok('page sans débordement, aucune erreur JavaScript', await p.evaluate(() => document.documentElement.scrollWidth === 390) && !err.length, err.join());
  R.forEach(r => console.log((r[1] ? 'ok   ' : 'ÉCHEC ') + r[0] + (r[1] ? '' : ' — ' + r[2]))); await b.close(); s.close(); process.exit(R.every(r => r[1]) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
