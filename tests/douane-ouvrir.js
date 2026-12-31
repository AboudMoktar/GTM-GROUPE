#!/usr/bin/env node
// Fiches douane : « Ouvrir » montre tout de suite la fiche de l'export choisi (31/12/2026), en format téléphone. Données fictives.
'use strict';
const {chromium} = require('playwright'); const serveur = require(__dirname + '/serveur.js');
(async () => {
  const s = serveur.demarrer(8794), b = await chromium.launch(), p = await b.newPage({viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true}), err = [], R = []; p.setDefaultTimeout(6000);
  p.on('pageerror', e => err.push(e.message)); await p.route(u => !String(u).startsWith('http://localhost'), r => r.abort());
  await p.goto('http://localhost:8794/suivi-commandes.html?vue=stock'); await p.waitForFunction(() => typeof ficheDouaneGrid === 'function' && !!S.mat && !!S.lines);
  await p.evaluate(() => { const L = 'PHARMA_HOMME COL V NOIR'; S.lines.push({id: 'a', lot: 'PK202612-1', year: 2026, client: 'NEOLYS', model: modelOf(L), lib: L, size: 'M', qty: 900, cc: 0}); S.lots['PK202612-1'] = {ready: '2026-12-01'};
    S.exports = []; for (let i = 1; i <= 16; i++) S.exports.push({id: 'E' + i, n: 202600 + i, d: '2026-12-' + String(i).padStart(2, '0'), cl: i % 2 ? 'NEOLYS' : 'ALLOGA', nat: i % 2 ? 'NEOLYS' : 'ALLOGA', st: 'cours', cartons: [{id: 'c' + i, n: 1, it: [['a', 10 + i, 'PK202612-1', L, 'M']]}]}); ui.s2Rap = 'douane'; stockAller('rap'); });
  const vue = () => p.evaluate(() => { const t = document.getElementById('dou-fiche'); if (!t) return null; const r = t.getBoundingClientRect(); return {y: Math.round(r.top), h: innerHeight, txt: t.textContent.slice(0, 60)}; });
  for (const n of [202603, 202616, 202608]){ await p.locator('tr', {hasText: 'N°' + n}).first().locator('button').tap(); await p.waitForTimeout(700); const v = await vue(); R.push(['« Ouvrir » N°' + n + ' : la fiche de cet export est à l\'écran', !!v && v.txt.includes(String(n)) && v.y >= -5 && v.y < v.h / 2, JSON.stringify(v)]); if (process.env.CAPTURES) await p.screenshot({path: process.env.CAPTURES + '/ouvrir.png'}); await p.evaluate(() => { const l = document.querySelector('#dou-liste'); if (l) l.scrollIntoView(); }); }
  await p.click('text=↑ Liste des exports'); await p.locator('td', {hasText: 'N°202612'}).first().tap(); await p.waitForTimeout(300); { const v = await vue(); R.push(['toucher la ligne ouvre aussi la fiche', v.txt.includes('202612') && v.y >= -5 && v.y < v.h / 2, JSON.stringify(v)]); }
  R.push(['quantités visibles sans faire glisser le tableau', await p.evaluate(() => [...document.querySelectorAll('#dou-fiche table')].every(t => t.getBoundingClientRect().right <= t.parentElement.getBoundingClientRect().right + 1)), '']);
  R.push(['aucune erreur JavaScript', !err.length, err.join()]);
  R.forEach(r => console.log((r[1] ? 'ok   ' : 'ÉCHEC ') + r[0] + (r[1] ? '' : ' — ' + r[2]))); await b.close(); s.close(); process.exit(R.every(r => r[1]) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
