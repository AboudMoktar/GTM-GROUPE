#!/usr/bin/env node
// Charte graphique TEK-TREND (30/11/2026) : bandeau commun (titre du sous-module, fenêtre, photo, deux lignes diagonales)
// et barre d'état sur toutes les fenêtres TEK-TREND ; rien pour GADH et MGT ; pages inchangées (bandeau hors de <main>).
// Lancement (dans tests/) : node tek-charte.js
'use strict';
const {chromium} = require('playwright'); const serveur = require(__dirname + '/serveur.js');
(async () => {
  const s = serveur.demarrer(8822), b = await chromium.launch(), r = [], err = [];
  const c = await b.newContext({viewport:{width:1440, height:900}, serviceWorkers:'block'}), q = await c.newPage();
  q.on('pageerror', e => { if (!/firebase/i.test(e.message)) err.push(e.message); });
  await q.route(u => !String(u).startsWith('http://localhost'), rt => rt.abort());
  await q.goto('http://localhost:8822/index.html'); await q.waitForFunction(() => typeof renderShell === 'function' && typeof tkCharteAppliquer === 'function');
  await q.evaluate(() => { currentUser = {username:'admin', nom:'Administrateur', role:'admin', profil:'sysadmin', groupe:true, societes:{tek:true, gadh:true, mgt:true}}; activeSociete = 'tek'; });
  const mods = await q.evaluate(() => modulesDeSociete('tek')), ko = [];
  for (const m of mods){
    await q.evaluate(m => { activeModule = m; renderShell(); }, m); await q.waitForTimeout(250);
    const tabs = await q.evaluate(() => navItems().map(x => x.tab));
    for (const t of tabs){
      const e = await q.evaluate(t => { nav(t); const b = document.getElementById('tk-bandeau'), main = document.getElementById('main');
        return {b:!!b, avant:b && b.nextElementSibling === main, dans:!!(main && main.querySelector('#tk-bandeau')), h1:b ? b.querySelector('h1').textContent : '', l:b ? b.querySelectorAll('.tk-bd-l').length : 0,
          photo:b ? getComputedStyle(b.querySelector('.tk-bd-photo')).backgroundImage : '', pied:!!document.getElementById('tk-pied'), cls:document.documentElement.classList.contains('tk-charte')}; }, t);
      if (!(e.b && e.avant && !e.dans && e.h1 && e.l === 2 && /bandeau-tek\.jpg/.test(e.photo) && e.pied && e.cls)) ko.push(m + '/' + t + ' ' + JSON.stringify(e));
    }
  }
  r.push(['bandeau commun (titre, 2 lignes diagonales, photo) et barre d\'état sur ' + mods.length + ' sous-modules TEK-TREND' + (ko.length ? ' : ' + ko.slice(0, 3).join(' | ') : ''), ko.length === 0]);
  r.push(['titres : Gestion de stock · Articles', await q.evaluate(() => { activeModule = 'stock'; renderShell(); nav('stock-art'); const b = document.getElementById('tk-bandeau'); return b.querySelector('h1').textContent === 'Gestion de stock' && b.querySelector('p').textContent === 'Articles'; })]);
  r.push(['tableau de bord : TEK-TREND · Performance • Qualité • Excellence', await q.evaluate(() => { activeModule = 'tek-dashboard'; renderShell(); const b = document.getElementById('tk-bandeau'); return b.querySelector('h1').textContent === 'TEK-TREND' && /Performance • Qualité • Excellence/.test(b.querySelector('p').textContent); })]);
  r.push(['barre d\'état : GTM Groupe • TEK-TREND, date et heure', await q.evaluate(() => { const p = document.getElementById('tk-pied'); return /GTM Groupe/.test(p.textContent) && /TEK-TREND/.test(p.textContent) && /\d\d:\d\d/.test(p.textContent); })]);
  r.push(['le bandeau reste quand la page se redessine (hors de <main>)', await q.evaluate(() => { activeModule = 'rendement'; renderShell(); nav('dashboard'); renderDashboard(document.getElementById('main')); return !!document.getElementById('tk-bandeau'); })]);
  r.push(['GADH et MGT : pas de bandeau TEK-TREND', await q.evaluate(() => { const o = []; ['gadh', 'mgt'].forEach(soc => { activeSociete = soc; const m = modulesDeSociete(soc)[0]; activeModule = m; renderShell(); o.push(!document.getElementById('tk-bandeau') && !document.getElementById('tk-pied') && !document.documentElement.classList.contains('tk-charte')); }); return o.every(Boolean); })]);
  r.push(['retour au choix des modules : bandeau retiré', await q.evaluate(() => { activeSociete = 'tek'; activeModule = 'rh'; renderShell(); renderModuleSelect(); return !document.getElementById('tk-bandeau') && !document.getElementById('tk-pied'); })]);
  r.push(['Gestion de stock dans GTM : l\'ancien bandeau du module est masqué (pas de doublon)', await (async () => {
    await q.evaluate(() => { activeSociete = 'tek'; activeModule = 'stock'; renderShell(); nav('stock-tb'); });
    await q.waitForFunction(() => { const f = document.getElementById('stock-frame'); return f && f.contentWindow && f.contentWindow.document.querySelector('.s2-kpis'); }, null, {timeout:20000});
    return q.evaluate(() => { const d = document.getElementById('stock-frame').contentWindow.document, h = d.querySelector('.s2-hero'); return d.documentElement.classList.contains('embarque') && (!h || getComputedStyle(h).display === 'none'); });
  })()]);
  r.push(['images : cônes noirs et gris (bandeau optimisé < 120 ko)', require('fs').statSync(__dirname + '/../bandeau-tek.jpg').size < 120000]);
  r.push(['aucune erreur', err.length === 0]);
  r.forEach(([l, ok]) => console.log((ok ? 'ok   ' : 'ÉCHEC ') + l)); if (err.length) console.log(err);
  await b.close(); s.close(); process.exit(r.every(x => x[1]) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
