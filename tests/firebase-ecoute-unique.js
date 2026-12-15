#!/usr/bin/env node
// Un seul téléchargement par source Firebase (audit du 15/12/2026) : chaque dossier n'est demandé qu'une fois au
// serveur à l'ouverture, et les modifications d'un autre appareil (ajout, modification, suppression) arrivent
// toujours, puis sont gardées dans la copie locale (IndexedDB, une entrée par clé).
// Lancement : dans l'émulateur (voir lancer-tout.js).
'use strict';
process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099';
process.env.FIREBASE_DATABASE_EMULATOR_HOST = '127.0.0.1:9000';
const fs = require('fs'), path = require('path');
const admin = require('./admin.js'); const {chromium} = require('playwright');
const C = require('../roles-config.js'); const {donneesInitiales} = require('./scenarios.js');
const PROJET = 'demo-gtm-groupe', DOM = '@tek-trend.app', MDP = 'Test2026ok', SITE = 'http://localhost:8790/index.html';
admin.initializeApp({projectId: PROJET, databaseURL: `http://127.0.0.1:9000?ns=${PROJET}`});
const SDK = path.join(__dirname, 'node_modules', 'firebase');
let echecs = 0; function ok(c, m, d){ console.log((c ? 'ok    ' : 'ÉCHEC ') + m + (c || d === undefined ? '' : ' — ' + d)); if(!c) echecs++; }
(async () => {
  const comptes = {}, r = 'responsable', u = await admin.auth().createUser({email: r + DOM, password: MDP}), d = C.ROLES[r];
  comptes[u.uid] = {nom: d.label, username: r, role: d.role, profil: r, groupe: !!d.groupe, societes: d.societes};
  const base = donneesInitiales(); base.groupe1.users_v2 = comptes; delete base.groupe1.sessions;
  await admin.database().ref('/').set(base);
  const rep = await fetch(`http://127.0.0.1:9000/.settings/rules.json?ns=${PROJET}`, {method: 'PUT', headers: {Authorization: 'Bearer owner'}, body: fs.readFileSync(path.join(__dirname, '..', 'database.rules.v2.json'), 'utf8')});
  if(!rep.ok) throw new Error('Règles non chargées');
  require('./serveur.js').demarrer(8790);
  const b = await chromium.launch(), ctx = await b.newContext(), p = await ctx.newPage(), cdp = await ctx.newCDPSession(p), err = [], ecoutes = [];
  p.on('pageerror', e => err.push(e.message));
  await cdp.send('Network.enable');
  cdp.on('Network.webSocketFrameSent', e => { const m = /"a":"q","b":\{"p":"([^"]*)"/.exec(e.response.payloadData || ''); if(m) ecoutes.push(m[1]); });
  await p.route(u2 => { const s = String(u2); return !(s.startsWith('http://localhost') || s.startsWith('http://127.0.0.1')); }, rt => {
    const m = /firebasejs\/[\d.]+\/(firebase-[a-z-]+-compat\.js)$/.exec(rt.request().url());
    if(m && fs.existsSync(path.join(SDK, m[1]))) return rt.fulfill({contentType: 'application/javascript', body: fs.readFileSync(path.join(SDK, m[1]), 'utf8')});
    return rt.abort(); });
  await p.goto(SITE); await p.waitForSelector('#login-user', {timeout: 30000});
  await p.fill('#login-user', r); await p.fill('#login-pass', MDP); await p.click('#login-form button[type=submit]');
  await p.waitForFunction(() => typeof currentUser !== 'undefined' && currentUser && firebaseDossiersLisibles().every(s => hlDossiersCharges.has(s)), null, {timeout: 30000});
  await p.waitForTimeout(2000);
  const parDossier = {}; ecoutes.forEach(x => { parDossier[x] = (parDossier[x] || 0) + 1; });
  ok(['/groupe1/tek', '/groupe1/gadh', '/groupe1/liaison'].every(x => parDossier[x] === 1), 'chaque dossier demandé une seule fois au serveur', JSON.stringify(parDossier));
  const lire = k => p.evaluate(k2 => getJSON(k2, null), k), attendre = async (k, f) => { for(let i = 0; i < 40; i++){ const v = await lire(k); if(f(v)) return v; await p.waitForTimeout(250); } return lire(k); };
  await admin.database().ref('/groupe1/tek/essai_ecoute').set({n: 1});
  ok((await attendre('essai_ecoute', v => v && v.n === 1) || {}).n === 1, 'ajout par un autre appareil reçu');
  await admin.database().ref('/groupe1/tek/essai_ecoute').set({n: 2});
  ok((await attendre('essai_ecoute', v => v && v.n === 2) || {}).n === 2, 'modification par un autre appareil reçue');
  await p.waitForTimeout(2500);
  const copie = async k => p.evaluate(k2 => new Promise(res => { const req = indexedDB.open('gtm-hors-ligne'); req.onsuccess = () => { const db = req.result, st = db.transaction('cles').objectStore('cles'), q = st.get(hlCleCopie('tek') + '|' + k2); q.onsuccess = () => res(q.result ? q.result.v : null); q.onerror = () => res('erreur'); }; req.onerror = () => res('erreur'); }), k);
  ok(JSON.stringify(await copie('essai_ecoute')) === '{"n":2}', 'copie locale (IndexedDB) : seule la clé reçue est réécrite, à jour', JSON.stringify(await copie('essai_ecoute')));
  await admin.database().ref('/groupe1/tek/essai_ecoute').remove();
  ok(await attendre('essai_ecoute', v => v === null) === null, 'suppression par un autre appareil reçue');
  await p.waitForTimeout(2500);
  ok(await copie('essai_ecoute') === null, 'suppression reportée dans la copie locale');
  ok(Object.values(parDossier).every(n => n === 1), 'aucune écoute en double, toutes sources confondues', JSON.stringify(parDossier));
  ok(!err.length, 'aucune erreur JavaScript', err.join(' / '));
  await b.close(); process.exit(echecs ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
