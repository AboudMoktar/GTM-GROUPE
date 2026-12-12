#!/usr/bin/env node
// Mail d'expédition (12/12/2026) : au modèle de l'utilisateur — tous les exports de la même date (NEOLYS puis ALLOGA),
// cartons (ALLOGA : pastilles bleues), pièces sans les packs, packagings et cartons qui les contiennent, pièces jointes
// (liste total de chaque export + BL ALLOGA), pas de poids. Lancement (dans tests/) : node mail-expedition.js
'use strict';
const {chromium} = require('playwright'); const serveur = require(__dirname + '/serveur.js');
(async () => {
  const s = serveur.demarrer(8836), b = await chromium.launch(), ctx = await b.newContext({viewport:{width:1300, height:1000}}), p = await ctx.newPage();
  const err = []; p.on('pageerror', e => err.push(e.message)); p.on('dialog', d => d.accept());
  await p.goto('http://localhost:8836/suivi-commandes.html'); await p.waitForFunction(() => typeof S === 'object' && typeof vExports === 'function');
  const r = [], lib = 'PHARMA_HOMME COL V NOIR';
  await p.evaluate(lib => {
    S.mat['PAC-LYNE-F'] = ['PACK LYNE UP FEMME', 'Packaging', 'pc']; S.mat['PAC-LYNE-H'] = ['PACK LYNE UP HOMME', 'Packaging', 'pc']; S.mat['PAC-SPORT'] = ['PACK SPORT', 'Packaging', 'pc']; S.mat['PAC-GILET'] = ['PACK GILET NOIR', 'Packaging', 'pc'];
    S.lines.push({id:'A', lot:'PK202612', year:2026, client:'NEOLYS', model:'PHARMA-HOMME', lib, size:'M', qty:900, cc:0});
    S.lines.push({id:'B', lot:'PK202612', year:2026, client:'ALLOGA', model:'PHARMA-HOMME', lib, size:'M', qty:300, cc:0});
    S.lots.PK202612 = {ready:true};
    const ct = (n, q, l) => ({id:'C' + n, n, kg:10, com:'', it:q ? [[l, q, 'PK202612', lib, 'M']] : []});
    const N = []; for (let n = 1; n <= 133; n++) N.push(ct(n, 5, 'A'));
    [[134, {'PAC-LYNE-F':300}], [135, {'PAC-LYNE-F':300}], [136, {'PAC-LYNE-F':300}], [137, {'PAC-LYNE-F':300}], [138, {'PAC-LYNE-F':250, 'PAC-LYNE-H':40}], [139, {'PAC-SPORT':400}], [140, {'PAC-GILET':300}]].forEach(([n, pk]) => { const c = ct(n, 0); c.pks = pk; N.push(c); });
    const A = []; for (let n = 141; n <= 150; n++) A.push(ct(n, 20, 'B'));
    S.exports = [{id:'X1', n:1, cl:'NEOLYS', d:'2026-12-12', st:'cours', cartons:N}, {id:'X2', n:2, cl:'ALLOGA', d:'2026-12-12', st:'cours', bl:'26/033', cartons:A}];
    ui.tab = 'exp'; ui.xp = {id:'X2'}; render();
  }, lib);
  const M = await p.evaluate(() => pkExports.mailExpedition(S.exports[1], 'Corine'));
  console.log(M.texte);
  r.push(['bonjour + les deux destinations', /^Bonjour Corine,\nveuillez trouver ci-joint l'état des exportations réalisées pour NEOLYS et ALLOGA :/.test(M.texte)]);
  r.push(['NEOLYS d\'abord : 140 cartons de 1 à 140, 665 pièces (sans les packs)', /Informations pour NEOLYS :\n- 140 cartons, numérotés de 1 à 140\n- 665 pièces/.test(M.texte)]);
  r.push(['ALLOGA : 10 cartons 141 à 150, pastilles bleues, 200 pièces, BL', /Informations pour ALLOGA :\n- 10 cartons, numérotés de 141 à 150, identifiés avec des pastilles bleues\n- 200 pièces[^\n]*\n- Bon de livraison N°26\/033/.test(M.texte)]);
  r.push(['packs : 2 190 dans 7 cartons de 134 à 140, détail par référence', /Tous les packs \(2 190 packs\) sont répartis dans 7 cartons de l'export NEOLYS, numérotés de 134 à 140, avec la référence ESAT apposée sur les packs :\n1 450 packs LYNE UP FEMME\n400 packs SPORT\n300 packs GILET NOIR\n40 packs LYNE UP HOMME/.test(M.texte)]);
  r.push(['pièces jointes : listes total + BL, pas de poids', /Pièces jointes : Liste total NEOLYS, Liste total ALLOGA, Bon de livraison ALLOGA\./.test(M.texte) && !/kg|poids/i.test(M.texte)]);
  r.push(['objet', M.objet === 'Export du 12/12/2026 – NEOLYS / ALLOGA']);
  r.push(['plages de numéros', await p.evaluate(() => pkExports.plages([1, 2, 3, 5, 7, 8]) === '1 à 3, 5 et 7, 8')]);
  await p.locator('[data-mail-btn]').click(); await p.waitForTimeout(300);
  r.push(['écran : texte modifiable avec les boutons', await p.locator('textarea[data-mail]').count() === 1 && await p.locator('button', {hasText:'Copier le texte'}).count() === 1 && await p.locator('button', {hasText:'Pièces jointes'}).count() === 1]);
  await ctx.route('https://mail.google.com/**', rt => rt.fulfill({contentType: 'text/html', body: 'gmail'}));
  const [pop] = await Promise.all([ctx.waitForEvent('page', {timeout: 5000}).catch(() => null), p.locator('[data-gmail]').click()]);
  if (pop) await pop.waitForLoadState().catch(() => {});
  r.push(['Ouvrir dans Gmail : nouveau message rempli', !!pop && /^https:\/\/mail\.google\.com\/mail\/\?view=cm&fs=1&su=Export%20du%2012%2F12%2F2026.*&body=Bonjour%20Corine/.test(pop.url())]);
  if (pop) await pop.close().catch(() => {});
  // téléphone Android : l'application Gmail (lien intent vers com.google.android.gm, repli sur le site)
  const liens = await p.evaluate(() => { const vus = []; const o = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function(){ vus.push(this.href); };
    Object.defineProperty(navigator, 'userAgent', {value: 'Mozilla/5.0 (Linux; Android 14; SM-A546B) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36', configurable: true});
    document.querySelector('[data-gmail]').click(); HTMLAnchorElement.prototype.click = o; return vus; });
  r.push(['Android : ouvre l\'application Gmail', liens.length === 1 && /^intent:\?subject=Export%20du.*&body=Bonjour%20Corine.*#Intent;scheme=mailto;package=com\.google\.android\.gm;S\.browser_fallback_url=https%3A%2F%2Fmail\.google\.com.*;end$/.test(liens[0]) || liens.join(' | ').slice(0, 300)]);
  await p.locator('[data-doc="mail"]').screenshot({path:'/tmp/nav/mail.png'});
  r.push(['aucune erreur', err.length === 0 || err.join(' | ')]);
  r.forEach(([t, ok]) => console.log((ok === true ? 'ok   ' : 'ÉCHEC ') + t + (ok === true ? '' : ' : ' + ok)));
  await b.close(); s.close(); process.exit(r.every(x => x[1] === true) ? 0 : 1);
})();
