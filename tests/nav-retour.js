#!/usr/bin/env node
// Boutons Retour (‹) et Accueil (maison) de la barre du haut sur TEK-TREND et GADH, sur ordinateur et téléphone.
'use strict';
const {chromium} = require('playwright'); const serveur = require(__dirname + '/serveur.js');
(async () => {
  const s = serveur.demarrer(8804), b = await chromium.launch(), r = [], err = [];
  for (const [w, h] of [[1366, 768], [390, 800]]) {
    const p = await (await b.newContext({viewport: {width: w, height: h}, serviceWorkers: 'block'})).newPage();
    p.on('pageerror', e => { if (!/firebase/i.test(e.message)) err.push(e.message); });
    await p.route(u => !String(u).startsWith('http://localhost'), rt => rt.abort());
    await p.goto('http://localhost:8804/index.html'); await p.waitForFunction(() => typeof renderShell === 'function' && typeof gtmhNomGroupe === 'function', null, {timeout: 20000});
    await p.evaluate(() => { currentUser = {username:'admin', nom:'Administrateur', role:'admin', profil:'sysadmin', groupe:true, societes:{tek:true, gadh:true, mgt:true}}; });
    for (const soc of ['tek', 'gadh']) {
      await p.evaluate(soc => { switchSociete(); chooseSociete(soc); }, soc); await p.waitForTimeout(400);
      await p.evaluate(soc => { activeSociete = soc; chooseModule(soc === 'tek' ? 'rendement' : 'gadh-rh'); }, soc); await p.waitForTimeout(600);
      const tabs = await p.evaluate(() => [...document.querySelectorAll('.sidebar nav button[data-tab]')].map(x => x.getAttribute('data-tab')));
      await p.evaluate(t => nav(t), tabs[1]); await p.waitForTimeout(400);
      // sur téléphone, les écrans en profondeur de GADH ont déjà leur barre compacte ← 🏠 (deepbar)
      const vis = await p.evaluate(() => { const v = q => { const x = document.querySelector(q); return !!x && x.offsetWidth > 0; };
        return (v('.topbar .tb-retour') && v('.topbar .tb-maison')) || (v('#deepbar button[aria-label="Retour"]') && v('#deepbar button[aria-label="Accueil"]')); });
      await p.click('.topbar .tb-retour:visible, #deepbar button[aria-label="Retour"]:visible'); await p.waitForTimeout(600);
      const apres = await p.evaluate(() => activeTab);
      r.push([soc + ' ' + w + 'px : Retour et Accueil visibles', vis]);
      r.push([soc + ' ' + w + 'px : Retour revient à l\'onglet précédent (' + tabs[0] + ')', apres === tabs[0]]);
      await p.evaluate(() => { if (document.getElementById('deepbar') && document.getElementById('deepbar').offsetWidth) navAccueil(); }); await p.waitForTimeout(300);
      await p.click('.topbar .tb-maison'); await p.waitForTimeout(600);
      r.push([soc + ' ' + w + 'px : Accueil ramène au choix du module', await p.evaluate(s => !!document.querySelector('.gtmh-mod') && activeSociete === s && !activeModule, soc)]);
    }
  }
  r.push(['aucune erreur', err.length === 0]); if (err.length) console.log(err.join('\n'));
  r.forEach(([t, ok]) => console.log((ok ? 'ok   ' : 'ÉCHEC ') + t));
  await b.close(); process.exit(r.every(x => x[1]) ? 0 : 1);
})();
