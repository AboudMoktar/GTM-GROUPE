#!/usr/bin/env node
// Coût sur un téléphone lent simulé (processeur ÷ 6) des écritures faites par les collègues (saisie de rendement,
// fiche chaîne, pointage…) quand le dossier TEK-TREND contient beaucoup de jours. Données inventées.
// Lancement (dans tests/, émulateurs Auth + Database) : node mesure-ecritures.js
'use strict';
process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099'; process.env.FIREBASE_DATABASE_EMULATOR_HOST = '127.0.0.1:9000';
const fs = require('fs'), path = require('path'), admin = require('./admin.js'), {chromium} = require('playwright');
const C = require(path.join(__dirname, '..', 'roles-config.js')), {donneesInitiales} = require(path.join(__dirname, 'scenarios.js')), serveurTest = require('./serveur.js');
const PORT = 8792, PROJET = 'demo-gtm-groupe', DOM = '@tek-trend.app', MDP = 'Test2026ok', SDK = path.join(__dirname, 'node_modules', 'firebase');
const JOURS = +(process.env.JOURS || 300);
(async () => {
  admin.initializeApp({projectId:PROJET, databaseURL:`http://127.0.0.1:9000?ns=${PROJET}`});
  const comptes = {}; for(const r of ['sysadmin', 'responsable']){ const u = await admin.auth().createUser({email:r + DOM, password:MDP}); const d = C.ROLES[r]; comptes[u.uid] = {nom:d.label, username:r, role:d.role, profil:r, groupe:!!d.groupe, societes:d.societes}; }
  const base = donneesInitiales(); base.groupe1.users_v2 = comptes; delete base.groupe1.sessions;
  const tek = base.groupe1.tek = base.groupe1.tek || {}, H = ['08H00 - 09H00','09H00 - 10H00','10H00 - 11H00','11H00 - 12H00','12H30 - 13H30','13H30 - 14H30','14H30 - 15H30','15H30 - 16H30','16H30 - 17H00'];
  for(let k = 0; k < JOURS; k++){
    const d = new Date(2026, 0, 2 + k), iso = d.toISOString().slice(0, 10); const hours = {}, att = {}, rows = {};
    H.forEach(h => { const o = {obs:''}; for(let i = 1; i <= 20; i++) o['op' + i] = String(10 + (i + k) % 9); hours[h] = o; });
    for(let i = 1; i <= 20; i++){ att['e' + i] = {status:'present', arrivee:'08:00', sortie:'17:00'}; rows['e' + i] = {h:Object.fromEntries(H.map(h => [h, String(70 + i % 10)]))}; }
    tek['prod_' + iso] = {date:iso, status:'validated', hours}; tek['attendance_' + iso] = att; tek['fc_' + iso] = {rows};
  }
  await admin.database().ref('/').set(base);
  await fetch(`http://127.0.0.1:9000/.settings/rules.json?ns=${PROJET}`, {method:'PUT', headers:{Authorization:'Bearer owner'}, body:fs.readFileSync(path.join(__dirname, '..', 'database.rules.v2.json'), 'utf8')});
  const taille = JSON.stringify(tek).length;
  const srv = serveurTest.demarrer(PORT, {gzip:true}), b = await chromium.launch();
  const ctx = await b.newContext({viewport:{width:412, height:900}, isMobile:true, hasTouch:true, serviceWorkers:'block'});
  await ctx.route(u => { const s = String(u); return !(s.startsWith('http://localhost') || s.startsWith('http://127.0.0.1')); }, rt => {
    const m = /firebasejs\/[\d.]+\/(firebase-[a-z-]+-compat\.js)$/.exec(rt.request().url());
    if(m && fs.existsSync(path.join(SDK, m[1]))) return rt.fulfill({contentType:'application/javascript', body:fs.readFileSync(path.join(SDK, m[1]), 'utf8')}); return rt.abort(); });
  const p = await ctx.newPage(), cdp = await ctx.newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', {rate:6});
  await p.addInitScript(() => { window.__lt = []; try { new PerformanceObserver(l => l.getEntries().forEach(e => window.__lt.push(e.duration))).observe({type:'longtask', buffered:true}); } catch(e) {} });
  await p.goto(`http://localhost:${PORT}/index.html`); await p.waitForSelector('#login-user', {timeout:120000});
  await p.fill('#login-user', 'responsable'); await p.fill('#login-pass', MDP);
  const t0 = Date.now(); await p.click('#login-form button[type=submit]');
  await p.waitForFunction(() => typeof currentUser !== 'undefined' && currentUser && typeof hlDossiersCharges !== 'undefined' && firebaseDossiersLisibles().every(s => hlDossiersCharges.has(s)), null, {timeout:180000, polling:200});
  const connexion = Date.now() - t0; await p.waitForTimeout(3000);
  await p.evaluate(() => { window.__lt = []; });
  const jour = new Date(2026, 0, 2 + JOURS - 1).toISOString().slice(0, 10);
  for(let k = 0; k < 10; k++){ await admin.database().ref('/groupe1/tek/prod_' + jour + '/hours/08H00 - 09H00/op1').set(String(20 + k)); await p.waitForTimeout(1000); }
  await p.waitForTimeout(2500);
  const lt = await p.evaluate(() => window.__lt.slice()), recu = await p.evaluate(j => { const d = getJSON('prod_' + j, {}); return d.hours && d.hours['08H00 - 09H00'] && d.hours['08H00 - 09H00'].op1; }, jour);
  console.log(JSON.stringify({jours:JOURS, dossier_tek_Mo:(taille / 1e6).toFixed(2), connexion_ms:connexion, ecritures:10, travail_bloquant_ms:Math.round(lt.reduce((a, b) => a + b, 0)), taches_longues:lt.length, plus_longue_ms:Math.round(Math.max(0, ...lt)), derniere_valeur_recue:recu, erreurs:[]}));
  await b.close(); srv.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
