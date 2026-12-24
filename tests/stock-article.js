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
  // tableau des articles, état du stock, suppression
  await p.evaluate(() => { normaliserAssemblage(); if (appliquerMajNomenclature()) assurerTissus(); delete S.mat['ZZ-NEUF']; delete S.mat['ZN-A']; S.sp = {'TIS-CARESSE-NOIR': {prop: 'TEK-TREND', seuil: 3}}; S.mv = {}; ['PAC-PACK-SPORT', 'ACC-ATTACHE-NOIR', 'TIS-CARESSE-NOIR'].forEach((r, i) => { S.mv['y' + i] = {id: 'y' + i, t: 'S', ref: r, q: 5, d: '2026-12-06', ts: i + 1}; }); ui.affV = null; ui.tbArtPr = null; stockAller('etat'); });
  const etat = await p.evaluate(() => { const o = {}; let pr = '', sec = ''; document.querySelectorAll('.tbx tbody tr').forEach(r => { const x = r.textContent.replace('+ Ajouter', '').trim(); if (r.className.indexOf('tbx-pr') === 0) pr = x; else if (r.className === 'tbx-sec') sec = pr + '/' + x; else if (r.className === 'tbx-sub') sec = sec.split('>')[0] + '>' + x; else (o[sec] = o[sec] || []).push(r.children[0].textContent); }); return o; });
  const cles = Object.keys(etat), dans = (r, k) => (etat[k] || []).indexOf(r) >= 0;
  ok('état du stock : familles PERCKO (sous-vêtements par classe, exosquelette, brassières) puis TEK-TREND', cles.indexOf('STOCK PERCKO/MATIÈRES SOUS-VÊTEMENTS>Tissu') === 0 && cles.indexOf('STOCK PERCKO/MATIÈRES EXOSQUELETTE') > 0 && cles.indexOf('STOCK PERCKO/MATIÈRES BRASSIÈRES') > 0 && cles.indexOf('STOCK TEK-TREND/FIL À COUDRE') > 0, JSON.stringify(cles));
  const tissusTek = Object.keys(etat).filter(k => /TEK-TREND/.test(k)).reduce((l, k) => l.concat(etat[k]), []).filter(r => /^TIS-/.test(r));
  ok('aucun tissu dans TEK-TREND, sauf une fiche déjà enregistrée ainsi (à corriger)', tissusTek.join() === 'TIS-CARESSE-NOIR', tissusTek.join());
  ok('classement', dans('ACC-ATTACHE-NOIR', 'STOCK PERCKO/MATIÈRES SOUS-VÊTEMENTS>Attaches et agrafes') && dans('TIS-FILET-SPIDER', 'STOCK PERCKO/MATIÈRES EXOSQUELETTE') && dans('TIS-RENEW-CULT-NOIR', 'STOCK PERCKO/MATIÈRES BRASSIÈRES') && dans('ACC-COQUES-P152SQ10-80', 'STOCK PERCKO/MATIÈRES BRASSIÈRES') && dans('FIL-M424', 'STOCK TEK-TREND/FIL À COUDRE') && dans('ACC-BOUTONS-PRESSION', 'STOCK TEK-TREND/ACCESSOIRES GILET') && dans('ADH-VIX1711C-175', 'STOCK TEK-TREND/COLLE'), JSON.stringify(etat));
  if (process.env.CAPTURES) { await p.evaluate(() => { document.getElementById('toast').style.display = 'none'; }); await p.screenshot({path: process.env.CAPTURES + '/etat.png'}); await p.setViewportSize({width: 1366, height: 800}); await p.screenshot({path: process.env.CAPTURES + '/pc.png'}); await p.setViewportSize({width: 390, height: 844}); }
  ok('Excel et PDF de l\'état', await p.evaluate(() => { try { const g = ['PERCKO', 'TEK-TREND'].map(tbGrille); pdfBuild(g); xlsxBuild(g.map((x, i) => ({name: 'f' + i, grid: x, first: 3}))); return g[0].rows.length > 40; } catch (e) { return e.message; } }) === true);
  await p.evaluate(() => stockAller('art')); if (process.env.CAPTURES) await p.screenshot({path: process.env.CAPTURES + '/articles.png'});
  const v0 = await p.evaluate(() => ({att: document.getElementById('aff-prop-ACC-ATTACHE-NOIR').value, tis: document.getElementById('aff-prop-TIS-CARESSE-NOIR').value, sac: document.getElementById('aff-prop-PAC-SAC-LAVAGE').value, fil: !!document.getElementById('aff-prop-FIL-M424'), ecrit: propDefini('ACC-ATTACHE-NOIR'), larg: document.documentElement.scrollWidth}));
  ok('tableau PERCKO : propriétaires proposés, fiche contraire proposée à la correction, rien d\'écrit', JSON.stringify(v0) === JSON.stringify({att: 'PERCKO', tis: 'PERCKO', sac: '', fil: false, ecrit: false, larg: 390}), JSON.stringify(v0));
  await p.locator('[data-ref="TIS-CARESSE-BEIGE"] [aria-label=fourn]').fill('CHAMATEX'); await p.locator('[data-ref="TIS-CARESSE-BEIGE"] [aria-label=seuil]').fill('50');
  await p.locator('tr.tbx-sub', {hasText: 'Attaches'}).locator('button').click();
  ok('ajout dans une famille : propriétaire et catégorie déjà remplis', await ch('Propriétaire').locator('select').inputValue() === 'PERCKO' && await ch('Catégorie').locator('select').inputValue() === 'Accessoire');
  await ch('Code article').locator('input').fill('zz-verte'); await ch('Désignation').locator('input').fill('ruban vert'); await enr();
  ok('retour au tableau : nouvel article dans sa famille, saisie en cours gardée', await p.evaluate(() => { const l = document.querySelector('[data-ref="ZZ-VERTE"]'); let t = l; while (t && t.className !== 'tbx-sub') t = t.previousElementSibling; return !!t && /Attaches/.test(t.textContent) && document.querySelector('[data-ref="TIS-CARESSE-BEIGE"] [aria-label=seuil]').value === '50'; }), await toastTxt());
  await p.click('.aff-pied >> text=✔ Enregistrer'); await p.fill('.s2-motif', 'tissu du client'); await p.click('.s2-modale >> text=Confirmer'); await p.waitForTimeout(200);
  const v1 = await p.evaluate(() => ({att: S.sp['ACC-ATTACHE-NOIR'].prop, tis: S.sp['TIS-CARESSE-NOIR'].prop, seuilGarde: S.sp['TIS-CARESSE-NOIR'].seuil, fourn: S.sp['TIS-CARESSE-BEIGE'].fourn, min: S.sp['TIS-CARESSE-BEIGE'].seuil, tissuTek: Object.keys(S.mat).filter(r => S.mat[r][1] === 'Tissu' && propDe(r) !== 'PERCKO').length, reste: Object.keys(S.mat).filter(r => !propDefini(r)).sort().join(), stock: physParProp()['TIS-CARESSE-NOIR']}));
  ok('enregistrement : tous les tissus à PERCKO, sorties du 06/12 rattachées, quantités inchangées', JSON.stringify(v1) === JSON.stringify({att: 'PERCKO', tis: 'PERCKO', seuilGarde: 3, fourn: 'CHAMATEX', min: 50, tissuTek: 0, reste: 'PAC-PACK-BRASSIERE,PAC-SAC-LAVAGE', stock: {PERCKO: -5}}), JSON.stringify(v1) + await toastTxt());
  // unités : bloquées pour la nomenclature, réparables, modifiables ailleurs ; contenu d'un cône
  await p.evaluate(() => { S.mat['FIL-EPIC120-9581'][2] = 'Cône'; S.mat['ZZ-LIBRE'] = ['ARTICLE LIBRE', 'Accessoire', 'm']; S.sp['ZZ-LIBRE'] = {prop: 'TEK-TREND'}; ui.tbArtPr = 'TEK-TREND'; ui.affV = {}; stockAller('art'); });
  const F9 = '[data-ref="FIL-EPIC120-9581"]';
  ok('unité d\'un fil de la nomenclature : bloquée ailleurs, réparation proposée si elle a été changée', await p.evaluate(() => /écrites en « m »/.test(refusUnite('FIL-M424', 'Cône')) && !!document.querySelector('[data-ref="FIL-M424"] .tbx-bl')) && await p.locator(F9 + ' >> text=Remettre « m »').count() === 1);
  await p.locator(F9 + ' >> text=Remettre « m »').click(); await p.locator(F9 + ' [aria-label=cond]').fill('5000'); await p.locator('[data-ref="ZZ-LIBRE"] select').first().selectOption('pièce');
  if (process.env.CAPTURES){ await p.evaluate(() => { const w = document.querySelector('.tbx-w'); w.scrollLeft = 90; }); await p.screenshot({path: process.env.CAPTURES + '/unites.png'}); }
  ok('titre de famille visible quand le tableau est déplacé', await p.evaluate(() => { const w = document.querySelector('.tbx-w'); w.scrollLeft = 200; const a = w.getBoundingClientRect(), b = document.querySelector('.tbx-sec td>div').getBoundingClientRect(); w.scrollLeft = 0; return Math.abs(a.left - b.left) < 4; }));
  await p.click('.aff-pied >> text=✔ Enregistrer'); await p.click('.s2-modale >> text=Confirmer'); await p.waitForTimeout(200);
  ok('unité remise en m, contenu 5000, unité libre changée', await p.evaluate(() => S.mat['FIL-EPIC120-9581'][2] === 'm' && S.sp['FIL-EPIC120-9581'].cond === 5000 && S.mat['ZZ-LIBRE'][2] === 'pièce'), await toastTxt());
  // suppression
  const sup = async r => { await p.evaluate(x => { ui.tbArtPr = propDe(x); ui.s2Vue = null; stockAller('art'); }, r); await p.locator('[data-ref="' + r + '"] .tbx-sup').click(); const t = await p.locator('.s2-modale').textContent(); await p.click('.s2-modale >> text=Confirmer'); return t; };
  await sup('ZZ-VERTE'); ok('supprimer un article jamais utilisé : effacé, trace gardée', await p.evaluate(() => !S.mat['ZZ-VERTE'] && !S.sp['ZZ-VERTE'] && Object.values(S.hi).some(h => h.ref === 'ZZ-VERTE' && h.ch[0].c === 'Suppression')));
  const t2 = await sup('TIS-CARESSE-NOIR'); ok('supprimer un article de la nomenclature : refusé avec explication', /utilisé dans la consommation/.test(t2) && await p.evaluate(() => stkActif('TIS-CARESSE-NOIR')), t2);
  await p.evaluate(() => { S.mat['ZZ-VIEUX'] = ['VIEIL ARTICLE', 'Accessoire', 'm']; S.sp['ZZ-VIEUX'] = {prop: 'PERCKO'}; S.mv.w = {id: 'w', t: 'E', ref: 'ZZ-VIEUX', q: 4, d: '2026-12-01', pr: 'PERCKO', ts: 9}; });
  await sup('ZZ-VIEUX'); ok('supprimer un article déjà utilisé : masqué, mouvements conservés, réaffichable', await p.evaluate(() => { const a = !stkActif('ZZ-VIEUX') && !!S.mv.w; ui.s2Vue = 'masq'; render(); return a && /VIEIL ARTICLE/.test(document.getElementById('view').textContent); }));
  await p.click('text=Réafficher'); ok('article réaffiché', await p.evaluate(() => stkActif('ZZ-VIEUX')));
  await p.evaluate(() => { ui.invVue = 'compter'; ui.invF = {pr: 'PERCKO'}; stockAller('inv'); }); if (process.env.CAPTURES) await p.screenshot({path: process.env.CAPTURES + '/compter.png'});
  ok('comptage rangé par famille', await p.evaluate(() => document.querySelectorAll('.tbx .s2-inv-q').length > 40 && document.querySelectorAll('.tbx-sec').length >= 3));
  ok('aucune erreur JavaScript', !err.length, err.join());
  R.forEach(r => console.log((r[1] ? 'ok   ' : 'ÉCHEC ') + r[0] + (r[1] ? '' : ' — ' + r[2]))); await b.close(); s.close(); process.exit(R.every(r => r[1]) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
