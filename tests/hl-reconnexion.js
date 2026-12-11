#!/usr/bin/env node
// Reconnexion forcée : Firebase « hors ligne » alors qu'Internet marche (téléphone revenu d'arrière-plan) →
// au retour sur l'application la connexion est relancée tout de suite. Émulateur. Lancement : npm run hl-reconnexion
'use strict';
process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099'; process.env.FIREBASE_DATABASE_EMULATOR_HOST = '127.0.0.1:9000';
const path = require('path'), fs = require('fs'), TESTS = __dirname;
const {chromium} = require('playwright'); const admin = require(TESTS + '/admin.js'); const C = require(path.join(__dirname, '..', 'roles-config.js')); const serveur = require(TESTS + '/serveur.js');
const SDK = path.join(TESTS, 'node_modules', 'firebase'), MDP = 'Test2026ok';
(async () => {
  admin.initializeApp({projectId: 'demo-gtm-groupe', databaseURL: 'http://127.0.0.1:9000?ns=demo-gtm-groupe'});
  const u = await admin.auth().createUser({email: 'sysadmin@tek-trend.app', password: MDP}), d = C.ROLES.sysadmin;
  await admin.database().ref('/groupe1').set({users_v2: {[u.uid]: {nom: d.label, username: 'sysadmin', role: d.role, profil: 'sysadmin', groupe: !!d.groupe, societes: d.societes}}});
  await fetch('http://127.0.0.1:9000/.settings/rules.json?ns=demo-gtm-groupe', {method: 'PUT', headers: {Authorization: 'Bearer owner'}, body: fs.readFileSync(path.join(__dirname, '..', 'database.rules.v2.json'), 'utf8')});
  const s = serveur.demarrer(8797), b = await chromium.launch(), r = [];
  const ctx = await b.newContext({viewport: {width: 390, height: 820}, serviceWorkers: 'block', locale: 'fr-FR'});
  await ctx.route(x => { const t = String(x); return !(t.startsWith('http://localhost') || t.startsWith('http://127.0.0.1')); }, rt => { const m = /firebasejs\/[\d.]+\/(firebase-[a-z-]+-compat\.js)$/.exec(rt.request().url()); if(m && fs.existsSync(path.join(SDK, m[1]))) return rt.fulfill({contentType: 'application/javascript', body: fs.readFileSync(path.join(SDK, m[1]))}); return rt.abort(); });
  const p = await ctx.newPage();
  await p.goto('http://localhost:8797/index.html'); await p.waitForSelector('#login-user');
  await p.fill('#login-user', 'sysadmin'); await p.fill('#login-pass', MDP); await p.click('#login-form button[type=submit]');
  await p.waitForFunction(() => typeof hlConnecte !== 'undefined' && hlConnecte === true, null, {timeout: 30000, polling: 300});
  // connexion coupée « par Firebase » (pas par le réseau) : l'application se croit hors ligne
  await p.evaluate(() => { const db = firebase.database(); db.goOffline(); setTimeout(() => { /* simule une connexion qui ne revient pas seule */ db.goOnline = (function(o){ let n = 0; return function(){ n++; window.__relances = n; return o.apply(this, arguments); }; })(db.goOnline); }, 0); });
  await p.waitForFunction(() => hlConnecte === false, null, {timeout: 10000, polling: 200});
  r.push(['l\'application passe « hors ligne » quand Firebase ne répond plus', true]);
  await p.evaluate(() => { Object.defineProperty(document, 'visibilityState', {value: 'visible', configurable: true}); document.dispatchEvent(new Event('visibilitychange')); });
  const ok = await p.waitForFunction(() => hlConnecte === true, null, {timeout: 6000, polling: 200}).then(() => true, () => false);
  r.push(['retour sur l\'application : reconnecté en moins de 6 s', ok && await p.evaluate(() => window.__relances >= 1)]);
  r.push(['le bandeau « Hors ligne » disparaît', await p.evaluate(() => !document.getElementById('hl-bandeau'))]);
  r.forEach(([t, ok]) => console.log((ok ? 'ok   ' : 'ÉCHEC ') + t));
  await b.close(); process.exit(r.every(x => x[1]) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
