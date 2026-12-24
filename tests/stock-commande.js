#!/usr/bin/env node
// Démarrage du stock (inventaire puis gestion à partir d'une commande) et « Déduire du stock et clôturer » (24/12/2026), en format
// téléphone, par les vrais boutons. Données fictives.
'use strict';
const {chromium} = require('playwright'); const serveur = require(__dirname + '/serveur.js');
(async () => {
  const s = serveur.demarrer(8798), b = await chromium.launch(), p = await b.newPage({viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true}), err = [], R = [], cap = async n => { if (process.env.CAPTURES) await p.screenshot({path: process.env.CAPTURES + '/' + n + '.png'}); };
  p.on('pageerror', e => err.push(e.message)); await p.route(u => !String(u).startsWith('http://localhost'), r => r.abort());
  await p.goto('http://localhost:8798/suivi-commandes.html?vue=stock'); await p.waitForFunction(() => typeof deduireLot === 'function' && !!S.mat && !!S.lines); p.setDefaultTimeout(5000);
  const ok = (l, c, d) => R.push([l, !!c, d === undefined ? '' : typeof d === 'string' ? d : JSON.stringify(d)]), conf = async () => { await p.click('.s2-modale >> text=Confirmer'); await p.waitForTimeout(150); }, toastTxt = () => p.evaluate(() => (document.getElementById('toast') || {}).textContent || '');
  await p.evaluate(() => { normaliserAssemblage(); if (appliquerMajNomenclature()) assurerTissus(); Object.keys(S.mat).forEach(r => { S.sp[r] = {prop: propDe(r)}; });
    window.LIB = 'PHARMA_HOMME COL V NOIR'; const z = S.nomen.find(n => n.lib === LIB); window.cmd = (lot, q) => { S.lines.push({id: 'L' + lot, lot, year: 2027, client: 'NEOLYS', model: z.model, lib: LIB, size: z.size, qty: q, cc: 0}); S.lots[lot] = {ready: '2026-12-20'}; coefFiger(lot); };
    cmd('PK202612-1', 300); cmd('PK202701-1', 300); });
  // 1. démarrage
  ok('hors de GTM : aucune date de départ imposée', await p.evaluate(() => stkDebut() === '' && etatStock().cmd.length === 2));
  await p.evaluate(() => { stockAller('par'); }); await p.locator('.s2-ch', {hasText: 'Gérer le stock à partir de'}).locator('select').selectOption('202702'); await p.click('text=✔ Enregistrer les paramètres');
  const d1 = await p.evaluate(() => { const E = etatStock(); return {debut: S.scfg.cfg.debut, cmd: E.cmd.length, besoins: E.arts.filter(a => a.besoinRest || a.manque || a.res).length, achats: Object.keys(propositionsAchat(E)).length, ouvertes: ['PK202612-1', 'PK202701-1'].every(l => !S.lots[l].closed && !S.lots[l].stkClos), refus: refusLot('PK202701-1')}; });
  ok('commandes d\'avant février : aucun besoin ni achat, et rien de modifié dans le suivi', d1.debut === '202702' && !d1.cmd && !d1.besoins && !d1.achats && d1.ouvertes && /avant le démarrage/.test(d1.refus), d1);
  await p.evaluate(() => { S.mv.old = {id: 'old', t: 'S', ref: 'TIS-CARESSE-NOIR', q: 50, d: '2026-12-06', lot: 'PK202612-1', et: 'PROGES', ts: 1}; stockAller('tb'); }); await cap('demarrage'); ok('tableau de bord : étapes de mise en route', await p.locator('.cmd-et').count() === 3);
  await p.locator('.cmd-et', {hasText: 'PERCKO'}).locator('button').click(); ok('bouton Compter : ouvre le comptage du bon propriétaire', /Compter à l'écran · PERCKO/.test(await p.evaluate(() => document.getElementById('view').textContent)));
  // 2. inventaire : quantités comptées, dont 0
  await p.evaluate(() => { document.querySelectorAll('.tbx .s2-inv-q').forEach((i, n) => { i.value = n % 5 === 4 ? '0' : '1000'; i.dispatchEvent(new Event('input')); }); }); await p.locator('text=Valider le comptage').click(); await conf();
  await p.evaluate(() => { stockAller('tb'); }); ok('après comptage : étape PERCKO terminée, même pour les articles comptés à 0', await p.locator('.cmd-et.ok', {hasText: 'PERCKO'}).count() === 1, await p.evaluate(() => stockLignes().filter(l => l.pr === 'PERCKO' && l.jamais).map(l => l.ref)));
  await p.evaluate(() => { ui.invVue = 'compter'; ui.invF = {pr: 'TEK-TREND'}; stockAller('inv'); document.querySelectorAll('.tbx .s2-inv-q').forEach(i => { i.value = '1000'; i.dispatchEvent(new Event('input')); }); }); await p.locator('text=Valider le comptage').click(); await conf();
  ok('mise en route terminée : le cadre disparaît, ancienne sortie absorbée', await p.evaluate(() => { stockAller('tb'); return !document.querySelector('.cmd-et') && Object.values(physProprio()).every(q => q >= 0); }));
  // 3. commande de février
  await p.evaluate(() => { stockAller('prod'); }); ok('avant la commande de février : écran vide et clair', /Aucune commande à gérer/.test(await p.evaluate(() => document.getElementById('view').textContent)));
  await p.evaluate(() => { cmd('PK202702-1', 100); const b = besoinsMatieres('PK202702-1'); Object.keys(b).forEach((r, i) => { S.mv['x' + i] = {id: 'x' + i, t: 'A', st: 'correction', ref: r, q: r4((i === 0 ? 10 : b[r].tot * 2 + 500) - (physProprio()[r] || 0)), d: '2027-01-14', pr: propDe(r), ts: 50 + i}; }); window.R0 = Object.keys(b)[0]; stockAller('prod'); }); await cap('commande');
  await p.click('text=✔ Déduire du stock et clôturer'); ok('matière manquante : refus, rien d\'écrit', await p.evaluate(() => !document.querySelector('.s2-modale') && !mvListe().some(m => m.lot === 'PK202702-1')) && /insuffisant/.test(await toastTxt()), await toastTxt());
  await p.evaluate(() => { enregistrerReception('', '2027-01-15', 'BL9', {[R0]: 9000}, 'RR'); window.P0 = physProprio(); window.B0 = besoinsMatieres('PK202702-1'); window.R1 = Object.keys(B0)[1]; render(); });
  await p.locator('.tbx-cmd [data-ref="' + await p.evaluate(() => R1) + '"] input').fill('77'); await p.click('text=✔ Déduire du stock et clôturer'); await conf();
  const d3 = await p.evaluate(() => { const P = physProprio(), ko = Object.keys(B0).filter(r => Math.abs(P0[r] - P[r] - (r === R1 ? 77 : rU(r, B0[r].tot))) > 0.011), L = S.lots['PK202702-1']; return {ko, clos: !!L.stkClos, ouverte: !L.closed, besoin: etatStock().arts.filter(a => a.besoinRest).length, motif: mvListe().some(m => m.ref === R1 && m.lot === 'PK202702-1' && /quantité réelle/.test(m.motif)), etapes: new Set(mvListe().filter(m => m.lot === 'PK202702-1').map(m => m.et)).size > 1}; });
  ok('un seul bouton : stock diminué (quantité réelle respectée), besoins à zéro, commande toujours ouverte', JSON.stringify(d3) === JSON.stringify({ko: [], clos: true, ouverte: true, besoin: 0, motif: true, etapes: true}), JSON.stringify(d3) + await toastTxt()); await cap('deduite');
  ok('deuxième déduction impossible', await p.evaluate(() => { try { deduireLot('PK202702-1', {[R1]: 1}, 'ZZ'); return false; } catch (e) { return /clôturée/.test(e.message); } }));
  // 4. complément
  await p.evaluate(() => { S.lines.find(l => l.lot === 'PK202702-1').qty = 150; window.P1 = physProprio(); render(); }); await p.click('text=Déduire le complément'); await p.waitForTimeout(150); await p.click('text=✔ Déduire du stock et clôturer'); await conf();
  const d4 = await p.evaluate(() => { const b = besoinsMatieres('PK202702-1'), P = physProprio(); return Object.keys(b).filter(r => Math.abs(P1[r] - P[r] - rU(r, b[r].tot - B0[r].tot)) > 0.02).map(r => [r, P1[r] - P[r], b[r].tot - B0[r].tot]); }); ok('complément : seule la différence est déduite', !d4.length && await p.evaluate(() => !!S.lots['PK202702-1'].stkClos), d4);
  // 5. erreur
  await p.click('text=Annuler la déduction…'); await p.fill('.s2-motif', 'erreur'); await p.click('.s2-modale >> text=Confirmer'); await p.waitForTimeout(150);
  ok('annuler la déduction : stock rétabli, historique conservé', await p.evaluate(() => { const P = physProprio(); return Object.keys(B0).every(r => Math.abs(P[r] - P1[r]) < 0.02) && lotStockOuvert('PK202702-1') && S.lots['PK202702-1'].stkClosHist.length === 2; }), await toastTxt());
  ok('aucun stock négatif, page sans débordement, aucune erreur JavaScript', await p.evaluate(() => Object.values(physProprio()).every(q => q >= 0) && document.documentElement.scrollWidth === 390) && !err.length, err.join());
  await p.evaluate(() => { stockAller('sor'); }); ok('sorties : les anciennes commandes ne sont plus proposées', await p.evaluate(() => ![...document.querySelectorAll('select option')].some(o => /PK202612|PK202701/.test(o.value))));
  R.forEach(r => console.log((r[1] ? 'ok   ' : 'ÉCHEC ') + r[0] + (r[1] ? '' : ' — ' + r[2]))); await b.close(); s.close(); process.exit(R.every(r => r[1]) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
