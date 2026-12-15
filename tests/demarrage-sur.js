#!/usr/bin/env node
// Démarrage sûr (14/12/2026) — plus d'écran blanc au lancement :
//  - publication en cours (page en 404) : l'application s'ouvre depuis la copie en cache ;
//  - pas de copie en cache et réseau bloqué : page d'attente au bout de 10 s, qui réessaie toute seule ;
//  - nouvelle version dont la page ne se télécharge pas : l'installation échoue, l'ancienne version et son cache restent ;
//  - démarrage bloqué (bibliothèque qui ne répond pas) : bandeau « Réessayer / Réparer l'application » après 20 s.
'use strict';
const {chromium} = require('playwright'); const http = require('http'); const serveur = require(__dirname + '/serveur.js');
let echecs = 0; function ok(c, m){ console.log((c ? 'ok   ' : 'ÉCHEC ') + m); if (!c) echecs++; }
(async () => {
  const s = serveur.demarrer(8861); let mode = 'normal';
  const relais = http.createServer((req, res) => {
    const page = /^\/(index\.html)?(\?.*)?$/.test(req.url), sw = /^\/sw\.js/.test(req.url);
    if (page && mode === '404') { res.writeHead(404, {'Content-Type':'text/html'}); return res.end('<h1>404</h1>'); }
    if (page && mode === 'lent') return setTimeout(() => { try { res.writeHead(504); res.end(); } catch(e) {} }, 40000);
    const r = http.request({host:'127.0.0.1', port:8861, path:req.url, method:req.method, headers:Object.assign({}, req.headers, {'accept-encoding':'identity'})}, rr => {
      if (sw && mode === '404') { let t = ''; rr.on('data', d => t += d); rr.on('end', () => { res.writeHead(200, {'Content-Type':'application/javascript', 'Cache-Control':'no-cache'}); res.end(t.replace(/groupe-v\d+/, 'groupe-vESSAI').replace(/('\.\/(index\.html)?': ')[0-9a-f]+/g, '$1000000000000')); }); return; }
      res.writeHead(rr.statusCode, rr.headers); rr.pipe(res); });
    r.on('error', () => { try { res.destroy(); } catch(e) {} }); req.pipe(r);
  }).listen(8862);
  const b = await chromium.launch(), U = 'http://localhost:8862/index.html';
  const ctx = await b.newContext({viewport:{width:390, height:800}});
  await ctx.route(u => !/^http:\/\/(localhost|127\.0\.0\.1):886/.test(String(u)), rt => rt.abort());
  const p = await ctx.newPage();
  await p.goto(U);
  await p.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller || false, null, {timeout:30000}).catch(() => {});
  if (!(await p.evaluate(() => !!navigator.serviceWorker.controller))) { await p.reload(); await p.waitForTimeout(1500); }
  await p.waitForFunction(() => caches.keys().then(k => k.some(x => /^groupe-v\d/.test(x))), null, {timeout:30000}); await p.waitForTimeout(3000);
  const v = await p.evaluate(() => caches.keys().then(k => k.find(x => /^groupe-v\d/.test(x))));
  ok(!!v, 'service worker actif, application en cache (' + v + ')');
  const appVisible = () => p.waitForFunction(() => !!document.querySelector('#app') && document.body.innerText.trim().length > 20 && !/404/.test(document.body.innerText), null, {timeout:15000}).then(() => true, () => false);
  // 1. publication en cours : page en 404
  mode = '404'; await p.goto(U).catch(() => {});
  ok(await appVisible(), 'page en erreur 404 sur le serveur : l\'application s\'ouvre depuis le cache');
  // 2. nouvelle version dont la page ne se télécharge pas : l'ancienne reste
  await p.evaluate(() => navigator.serviceWorker.getRegistration().then(r => r && r.update()).catch(() => {})); await p.waitForTimeout(4000);
  const etat = await p.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return {k:await caches.keys(), attente:!!(r.waiting || r.installing)}; });
  ok(etat.k.indexOf(v) >= 0 && !etat.attente, 'nouvelle version sans page téléchargeable : installation refusée, ancienne version et son cache gardés (' + etat.k.join(', ') + ')');
  // 3. aucune copie en cache et réseau bloqué : page d'attente puis reprise automatique
  mode = 'normal'; await p.evaluate(() => caches.keys().then(k => Promise.all(k.map(x => caches.delete(x)))));
  mode = 'lent'; const t0 = Date.now(); await p.goto(U, {waitUntil:'commit', timeout:30000}).catch(() => {});
  const attente = await p.waitForFunction(() => /ne répond pas/.test(document.body && document.body.innerText || ''), null, {timeout:16000}).then(() => true, () => false);
  ok(attente && Date.now() - t0 < 15000, 'sans cache et réseau bloqué : page d\'attente au lieu d\'un écran blanc (' + Math.round((Date.now() - t0) / 1000) + ' s)');
  mode = 'normal';
  const reprise = await p.waitForFunction(() => !!document.querySelector('#app'), null, {timeout:20000}).then(() => true, () => false);
  ok(reprise, 'réseau revenu : l\'application s\'ouvre toute seule');
  // 4. démarrage bloqué : bandeau de secours
  const p2 = await (await b.newContext({serviceWorkers:'block'})).newPage();
  await p2.route(/gstatic\.com/, () => {}); await p2.route(u => !/^http:\/\/(localhost|127\.0\.0\.1)/.test(String(u)) && !/gstatic/.test(String(u)), rt => rt.abort());
  p2.goto('http://localhost:8861/index.html', {waitUntil:'commit'}).catch(() => {});
  const bandeau = await p2.waitForSelector('#gtm-demarrage-lent', {timeout:26000}).then(() => true, () => false);
  ok(bandeau, 'démarrage bloqué plus de 20 s : bandeau « Réessayer / Réparer l\'application »');
  ok(bandeau && await p2.isVisible('#gtm-dl-reparer'), 'bouton « Réparer l\'application » visible');
  // démarrage normal : pas de bandeau
  const p3 = await (await b.newContext({serviceWorkers:'block'})).newPage(); await p3.route(u => !/^http:\/\/(localhost|127\.0\.0\.1)/.test(String(u)), rt => rt.abort());
  await p3.goto('http://localhost:8861/index.html'); await p3.waitForTimeout(21500);
  ok(await p3.evaluate(() => !document.querySelector('#app .gtm-splash') && !document.getElementById('gtm-demarrage-lent')), 'démarrage normal : écran de connexion, aucun bandeau');
  await b.close(); s.close(); relais.close(); process.exit(echecs ? 1 : 0);
})();
