#!/usr/bin/env node
// Gestion de stock : ajouter et modifier un article depuis un téléphone (23/12/2026), par les vrais boutons. Données fictives.
'use strict';
const {chromium} = require('playwright'); const serveur = require(__dirname + '/serveur.js');
(async () => {
  const s = serveur.demarrer(8796), b = await chromium.launch(), p = await b.newPage({viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true}), err = [], R = [];
  p.on('pageerror', e => err.push(e.message)); await p.route(u => !String(u).startsWith('http://localhost'), r => r.abort());
  await p.goto('http://localhost:8796/suivi-commandes.html?vue=stock'); await p.waitForFunction(() => typeof s2Fiche === 'function' && !!S.mat && !!S.lines);
  p.setDefaultTimeout(5000);
  const ok = (l, c, d) => R.push([l, !!c, d]), ch = t => p.locator('.s2-ch', {hasText: t}).first(), enr = () => p.click('text=✔ Enregistrer l\'article'), toastTxt = () => p.evaluate(() => (document.getElementById('toast') || {}).textContent || '');
  await p.evaluate(() => { S.mat['ZN-A'] = ['ARTICLE SANS PROPRIETAIRE', 'Accessoire', 'm']; delete S.sp['ZN-A']; S.mv.z1 = {id: 'z1', t: 'E', ref: 'ZN-A', q: 10, d: '2026-12-01', ts: 1}; stockAller('art'); });
  // ajout
  await p.click('text=+ Nouvel article'); await ch('Code article').locator('input').fill('zz neuf'); await ch('Désignation').locator('input').fill('Article neuf'); await ch('Unité').locator('input').fill('pièce');
  await enr(); ok('nouvel article : propriétaire à choisir, jamais mis d\'office', await p.evaluate(() => !S.mat['ZZ-NEUF']), await toastTxt());
  await ch('Propriétaire').locator('select').selectOption('PERCKO'); await enr();
  ok('nouvel article enregistré', await p.evaluate(() => S.mat['ZZ-NEUF'] && S.mat['ZZ-NEUF'][0] === 'ARTICLE NEUF' && S.sp['ZZ-NEUF'].prop === 'PERCKO'), await toastTxt());
  // modification
  await p.evaluate(() => { ui.s2Voir = null; ui.stEdit = 'ZZ-NEUF'; stockAller2('art'); ui.stEdit = 'ZZ-NEUF'; ui.s2Voir = null; render(); });
  await ch('Désignation').locator('input').fill('nom corrigé'); await ch('Fournisseur principal').locator('input').fill('F1'); await enr();
  ok('article modifié, propriétaire inchangé, historique', await p.evaluate(() => S.mat['ZZ-NEUF'][0] === 'NOM CORRIGÉ' && S.sp['ZZ-NEUF'].fourn === 'F1' && S.sp['ZZ-NEUF'].prop === 'PERCKO' && Object.values(S.hi).some(h => h.ref === 'ZZ-NEUF' && h.ch.some(c => c.a === 'ARTICLE NEUF'))), await toastTxt());
  // article ancien sans propriétaire
  await p.evaluate(() => { ui.s2Voir = null; ui.stEdit = 'ZN-A'; render(); }); await ch('Désignation').locator('input').fill('renommé'); await enr();
  ok('ancien article sans propriétaire : modifiable, propriétaire laissé « à choisir »', await p.evaluate(() => S.mat['ZN-A'][0] === 'RENOMMÉ' && !propDefini('ZN-A')), await toastTxt());
  await p.evaluate(() => { ui.s2Voir = null; ui.stEdit = 'ZN-A'; render(); }); await ch('Propriétaire').locator('select').selectOption('PERCKO'); await p.locator('.s2-ch', {hasText: 'Motif du changement'}).locator('input').fill('première définition'); await enr();
  ok('première définition du propriétaire depuis la fiche', await p.evaluate(() => S.sp['ZN-A'].prop === 'PERCKO' && physProprio()['ZN-A'] === 10), await toastTxt());
  ok('aucune erreur JavaScript', !err.length, err.join());
  R.forEach(r => console.log((r[1] ? 'ok   ' : 'ÉCHEC ') + r[0] + (r[1] ? '' : ' — ' + r[2]))); await b.close(); s.close(); process.exit(R.every(r => r[1]) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
