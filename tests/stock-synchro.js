#!/usr/bin/env node
// Fiabilisation de la gestion de stock (23/12/2026) : scénarios 18 à 22 sur l'émulateur Firebase, avec les règles du dépôt.
//  18. PC → téléphone  19. téléphone → PC  20. hors connexion puis reconnexion (et application fermée hors ligne)
//  21. ancienne session qui voudrait écraser des données récentes  22. profils non autorisés (côté base, pas seulement à l'écran)
// Données fictives. RAPPORT=/tmp/x.json écrit aussi le tableau. Lancement : dans l'émulateur (voir lancer-tout.js).
'use strict';
process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099'; process.env.FIREBASE_DATABASE_EMULATOR_HOST = '127.0.0.1:9000';
const fs = require('fs'), path = require('path');
const {chromium} = require('playwright'), admin = require('./admin.js'), C = require('../roles-config.js'), serveur = require('./serveur.js');
const PROJET = 'demo-gtm-groupe', MDP = 'Test2026ok', SDK = path.join(__dirname, 'node_modules', 'firebase');
const CONFIG = `const firebaseConfig = {apiKey:'demo-cle', authDomain:'localhost', databaseURL:'http://127.0.0.1:9000?ns=${PROJET}', projectId:'${PROJET}'};
(function(){ const init = firebase.initializeApp.bind(firebase); firebase.initializeApp = function(c, n){ const app = init(c, n);
  try { app.auth().useEmulator('http://127.0.0.1:9099', {disableWarnings:true}); } catch(e) {} try { app.database().useEmulator('127.0.0.1', 9000); } catch(e) {} return app; }; })();`;
const R = [], T = (n, sc, attendu, obtenu, ok) => { const r = {n, sc, attendu, obtenu: typeof obtenu === 'string' ? obtenu : JSON.stringify(obtenu), ok: ok === undefined ? JSON.stringify(attendu) === JSON.stringify(obtenu) : !!ok}; R.push(r); console.log((r.ok ? 'ok   ' : 'ÉCHEC ') + '[' + n + '] ' + sc + (r.ok ? '' : ' — attendu ' + JSON.stringify(attendu) + ' · obtenu ' + r.obtenu)); };
(async () => {
  admin.initializeApp({projectId: PROJET, databaseURL: `http://127.0.0.1:9000?ns=${PROJET}`});
  const db = admin.database(), comptes = {}, lire = async c => (await db.ref('/groupe1/' + c).once('value')).val();
  for (const r of ['sysadmin', 'responsable', 'resp_gadh', 'retours_gadh', 'direction']){ const u = await admin.auth().createUser({email: r.replace(/_/g, '') + '@tek-trend.app', password: MDP}), d = C.ROLES[r]; comptes[u.uid] = {nom: d.label, username: r.replace(/_/g, ''), role: d.role, profil: r, groupe: !!d.groupe, societes: d.societes}; }
  const cfg = {ver: 2, nomen: [['ZZMOD', 'ZZ MODELE', 'M', '', '', 0, 0, 0]], rules: [['ZZMOD', 1000, 5, 2000, 5, 5], ['*', 1000, 0, 2000, 0, 0]], lots: {ZK1: {ready: '2026-12-01', received: '2026-11-30'}},
    mat: {'ZP-A': ['MATIERE A', 'Accessoire', 'm'], 'ZT-B': ['MATIERE B', 'Accessoire', 'm']}, bom: {'ZZ MODELE': [['ZP-A', '*', 1, 'CONF']]}, bomJ: [{d: '2026-12-01', u: 'x', t: 'début'}]};
  await db.ref('/').set({groupe1: {users_v2: comptes, liaison: {suivi_index: ['cfg', 'lines-ZK1'], suivi_d_cfg: cfg, 'suivi_d_lines-ZK1': {lot: 'ZK1', lines: [['L1', 2026, 'NEOLYS', 'ZZMOD', 'ZZ MODELE', 'M', 95, 0]]}},
    tek: {stk_params: {'ZP-A': {prop: 'PERCKO'}, 'ZT-B': {prop: 'TEK-TREND'}}, stk_mv: {m0: {id: 'm0', t: 'E', ref: 'ZP-A', q: 500, d: '2026-12-01', pr: 'PERCKO', ts: 1}}}}});
  const rep = await fetch(`http://127.0.0.1:9000/.settings/rules.json?ns=${PROJET}`, {method: 'PUT', headers: {Authorization: 'Bearer owner'}, body: fs.readFileSync(path.join(__dirname, '..', 'database.rules.v2.json'), 'utf8')});
  if (!rep.ok) throw new Error('Règles refusées : ' + await rep.text());
  const s = serveur.demarrer(8790), b = await chromium.launch(), err = [], refus = {};
  const attendre = async (f, ms) => { const t0 = Date.now(); for (;;){ const v = await f().catch(() => null); if (v) return v; if (Date.now() - t0 > (ms || 15000)) return null; await new Promise(r => setTimeout(r, 200)); } };
  const contexte = async mobile => { const ctx = await b.newContext(mobile ? {viewport: {width: 412, height: 900}, isMobile: true, hasTouch: true, serviceWorkers: 'block', locale: 'fr-FR'} : {viewport: {width: 1366, height: 900}, serviceWorkers: 'block', locale: 'fr-FR'});
    await ctx.route(u => { const t = String(u); return !(t.startsWith('http://localhost') || t.startsWith('http://127.0.0.1')); }, rt => { const m = /firebasejs\/[\d.]+\/(firebase-[a-z-]+-compat\.js)$/.exec(rt.request().url()); return m && fs.existsSync(path.join(SDK, m[1])) ? rt.fulfill({contentType: 'application/javascript', body: fs.readFileSync(path.join(SDK, m[1]), 'utf8')}) : rt.abort(); });
    await ctx.route('**/firebase-config.js', rt => rt.fulfill({contentType: 'application/javascript', body: CONFIG})); return ctx; };
  const ouvrir = async (ctx, login, connecte) => { const p = await ctx.newPage(); refus[login] = refus[login] || []; p.on('console', m => { if (/permission_denied/i.test(m.text())) refus[login].push(m.text().slice(0, 200)); }); p.on('pageerror', e => err.push(login + ' : ' + e.message)); p.on('dialog', d => d.accept());
    await p.goto('http://localhost:8790/index.html');
    if (!connecte){ await p.waitForSelector('#login-user'); await p.fill('#login-user', login); await p.fill('#login-pass', MDP); await p.click('#login-form button[type=submit]'); }
    await p.waitForFunction(() => typeof currentUser !== 'undefined' && currentUser && !document.getElementById('login-user'), null, {timeout: 30000}); return p; };
  const stock = async p => { await p.waitForFunction(() => typeof renderStockFrame === 'function' && typeof hlDossiersCharges !== 'undefined' && !!getJSON('suivi_d_cfg', null), null, {timeout: 30000});
    await p.evaluate(() => { activeSociete = 'tek'; activeModule = 'stock'; renderShell(); nav('stock-tb'); }); let f = null; f = await attendre(async () => { const x = p.frames().find(y => /vue=stock/.test(y.url())); return x && await x.evaluate(() => typeof S === 'object' && S.mat && !!S.mat['ZP-A']) ? x : null; }, 30000); if (!f) throw new Error('Gestion de stock non ouverte'); return f; };
  const phys = f => f.evaluate(() => physProprio()['ZP-A']);
  const ctxPC = await contexte(false), ctxTel = await contexte(true);
  const pc = await ouvrir(ctxPC, 'sysadmin'), fPC = await stock(pc), tel = await ouvrir(ctxTel, 'sysadmin'), fT = await stock(tel);
  await pc.waitForTimeout(2500);   // premières mises à jour automatiques (coefficients et marges figés)
  // 18 — PC → téléphone
  const ok18 = await fPC.evaluate(() => { const a = commit(() => enregistrerReception('', today(), 'BL-18', {'ZP-A': 100}, 'J18')); const c = commit(() => { matEcrire('ZT-NEUF', ['ARTICLE NEUF', 'Accessoire', 'm']); spEcrire('ZT-NEUF', {prop: 'TEK-TREND'}); }); return a && c; });
  await attendre(() => fT.evaluate(() => physProprio()['ZP-A'] === 600 && !!S.mat['ZT-NEUF']));
  T(18, 'PC → téléphone : réception de 100 et nouvel article', {ok: true, stock: 600, article: 'ARTICLE NEUF', prop: 'TEK-TREND'}, {ok: ok18, stock: await phys(fT), article: await fT.evaluate(() => (S.mat['ZT-NEUF'] || [])[0]), prop: await fT.evaluate(() => (S.sp['ZT-NEUF'] || {}).prop)});
  // 19 — téléphone → PC
  await fT.evaluate(() => { commit(() => enregistrerSortie('S', 'ZK1', 'CONF', today(), '', '', {'ZP-A': 40}, false, 'J19')); commit(() => reserverLot('ZK1', 'J19R', false)); });
  await attendre(() => fPC.evaluate(() => physProprio()['ZP-A'] === 560 && reservesLot('ZK1')['ZP-A'] === 60));
  T(19, 'Téléphone → PC : sortie de 40 et réservation du reste (100 − 40)', {stock: 560, reserve: 60}, {stock: await phys(fPC), reserve: await fPC.evaluate(() => reservesLot('ZK1')['ZP-A'])});
  // 20 — hors connexion
  await tel.evaluate(() => firebase.database().goOffline()); await attendre(() => tel.evaluate(() => hlConnecte === false));
  await fT.evaluate(() => { commit(() => enregistrerSortie('S', 'ZK1', 'CONF', today(), '', '', {'ZP-A': 10}, false, 'J20')); commit(() => { matEcrire('ZT-B', ['MATIERE B MODIFIEE HORS LIGNE', 'Accessoire', 'm'], 'essai'); }); ui.stk = 'mv'; render(); });
  const att = await fT.evaluate(() => ({bandeau: document.getElementById('s2-attente').textContent, badges: [...document.querySelectorAll('[data-att]')].filter(x => !x.hidden).length})), srv0 = await lire('tek/stk_mv/J20-0');
  T(20, 'Hors ligne : opération affichée « en attente », pas encore sur le serveur', 'bandeau et mention sur le mouvement', att.bandeau + ' · ' + att.badges + ' mouvement(s)', /en attente d'envoi/.test(att.bandeau) && att.badges === 1 && srv0 === null);
  await fPC.evaluate(() => { commit(() => { matEcrire('ZT-PC', ['CREE SUR PC PENDANT CE TEMPS', 'Accessoire', 'm']); spEcrire('ZT-PC', {prop: 'TEK-TREND'}); }); commit(() => enregistrerReception('', today(), 'BL-20', {'ZP-A': 7}, 'J20B')); }); await pc.waitForTimeout(1500);
  await tel.evaluate(() => firebase.database().goOnline());
  await attendre(async () => (await lire('tek/stk_mv/J20-0')) && ((await lire('liaison/suivi_d_cfg/mat/ZT-B')) || [])[0] === 'MATIERE B MODIFIEE HORS LIGNE'); await attendre(() => tel.evaluate(() => hlNbAttente() === 0)); await tel.waitForTimeout(1500);
  const mat20 = await lire('liaison/suivi_d_cfg/mat'), mv20 = Object.values(await lire('tek/stk_mv'));
  T(20, 'Reconnexion : tout est envoyé une seule fois, les deux appareils sont gardés', {sortie: 1, horsLigne: 'MATIERE B MODIFIEE HORS LIGNE', pc: 'CREE SUR PC PENDANT CE TEMPS', stock: [557, 557], attente: ''},
    {sortie: mv20.filter(m => m.t === 'S' && m.q === 10).length, horsLigne: mat20['ZT-B'][0], pc: (mat20['ZT-PC'] || [])[0], stock: [await phys(fPC), await phys(fT)], attente: await fT.evaluate(() => { const b = document.getElementById('s2-attente'); return b.hidden ? '' : b.textContent; })});
  // 20 bis — application fermée hors ligne avec des opérations en attente
  await tel.evaluate(() => firebase.database().goOffline()); await attendre(() => tel.evaluate(() => hlConnecte === false));
  await fT.evaluate(() => { commit(() => enregistrerSortie('S', 'ZK1', 'CONF', today(), '', '', {'ZP-A': 5}, false, 'J20C')); commit(() => matEcrire('ZT-NEUF', ['RENOMME AVANT FERMETURE', 'Accessoire', 'm'])); }); await tel.waitForTimeout(400); await tel.close();
  await fPC.evaluate(() => commit(() => matEcrire('ZT-PC', ['RENOMME SUR PC', 'Accessoire', 'm']))); await pc.waitForTimeout(1500);
  const tel2 = await ouvrir(ctxTel, 'sysadmin', true); await attendre(async () => (await lire('tek/stk_mv/J20C-0')) && ((await lire('liaison/suivi_d_cfg/mat/ZT-NEUF')) || [])[0] === 'RENOMME AVANT FERMETURE', 25000);
  const mat20b = await lire('liaison/suivi_d_cfg/mat'); T(20, 'Application fermée hors ligne puis rouverte : opérations envoyées, PC non écrasé', {sortie: 5, tel: 'RENOMME AVANT FERMETURE', pc: 'RENOMME SUR PC', conflits: 0}, {sortie: ((await lire('tek/stk_mv/J20C-0')) || {}).q, tel: mat20b['ZT-NEUF'][0], pc: mat20b['ZT-PC'][0], conflits: await tel2.evaluate(() => hlConflits().length)});
  const fT2 = await stock(tel2); await tel2.waitForTimeout(1500);
  // 21 — ancienne session : l'écran du PC garde de vieilles données (champ en cours de saisie), le téléphone enregistre, puis le PC enregistre
  await fPC.evaluate(() => { stockAller('art'); document.querySelector('.s2-filtres input').focus(); window.__vieux = JSON.stringify(S.mat); });
  await fT2.evaluate(() => { commit(() => matEcrire('ZT-B', ['VERSION RECENTE DU TELEPHONE', 'Accessoire', 'm'])); commit(() => { matEcrire('ZT-TEL', ['ARTICLE DU TELEPHONE', 'Accessoire', 'm']); S.lots.ZK1.livraison = '2027-01-15'; }); }); await attendre(async () => (await lire('liaison/suivi_d_cfg/mat/ZT-TEL'))); await pc.waitForTimeout(1500);
  const vieux = await fPC.evaluate(() => JSON.stringify(S.mat) === window.__vieux);
  await fPC.evaluate(() => { matEcrire('ZP-A', ['MATIERE A CORRIGEE SUR PC', 'Accessoire', 'm']); persist(); }); await attendre(async () => ((await lire('liaison/suivi_d_cfg/mat/ZP-A')) || [])[0] === 'MATIERE A CORRIGEE SUR PC'); await pc.waitForTimeout(1500);
  const c21 = await lire('liaison/suivi_d_cfg'); T(21, 'Session restée sur d\'anciennes données, puis enregistrement', {ancien: true, pc: 'MATIERE A CORRIGEE SUR PC', recent: 'VERSION RECENTE DU TELEPHONE', cree: 'ARTICLE DU TELEPHONE', livraison: '2027-01-15'}, {ancien: vieux, pc: c21.mat['ZP-A'][0], recent: c21.mat['ZT-B'][0], cree: (c21.mat['ZT-TEL'] || [])[0], livraison: c21.lots.ZK1.livraison});
  await fPC.evaluate(() => { document.activeElement.blur(); }); await fPC.evaluate(() => stockRelire()); T(21, 'L\'écran ancien se met à jour', 'VERSION RECENTE DU TELEPHONE', await fPC.evaluate(() => S.mat['ZT-B'][0]));
  // 22 — droits côté base
  const ecrire = (p, ch, v) => p.evaluate(([c, x]) => firebase.database().ref('groupe1/' + c).set(x).then(() => 'accepté').catch(e => /permission/i.test(e.code + e.message) ? 'refusé' : e.message), [ch, v]);
  const D = {}; for (const r of ['resp_gadh', 'retours_gadh', 'direction', 'responsable']) D[r] = await ouvrir(await contexte(false), r.replace(/_/g, ''));
  const mv = {id: 'x', t: 'E', ref: 'ZP-A', q: 1, d: '2026-12-23', pr: 'PERCKO'};
  for (const r of ['resp_gadh', 'retours_gadh', 'direction']) T(22, 'Profil « ' + C.ROLES[r].label + ' » : article, coefficient, configuration, mouvement, fiche, historique', ['refusé', 'refusé', 'refusé', 'refusé', 'refusé', 'refusé'],
    [await ecrire(D[r], 'liaison/suivi_d_cfg/mat/ZP-A', ['PIRATE', 'Tissu', 'm']), await ecrire(D[r], 'liaison/suivi_d_cfg/bom', {x: 1}), await ecrire(D[r], 'liaison/suivi_d_cfg', cfg), await ecrire(D[r], 'tek/stk_mv/pirate', mv), await ecrire(D[r], 'tek/stk_params/ZP-A', {prop: 'TEK-TREND'}), await ecrire(D[r], 'tek/stk_hist/h', {a: 1})]);
  T(22, 'La GADH garde ses retours (mouvements du suivi)', ['accepté', 'accepté'], [await ecrire(D.resp_gadh, 'liaison/suivi_d_moves-ZK1-0', {lot: 'ZK1', k: 0, moves: [['M1', '2026-12-20', 'L1', 'cp', 5, '', 0]]}), await ecrire(D.retours_gadh, 'liaison/suivi_d_moves-ZK1-0', {lot: 'ZK1', k: 0, moves: [['M1', '2026-12-20', 'L1', 'cp', 6, '', 0]]})]);
  T(22, 'Responsable TEK-TREND : créer un mouvement, le renvoyer à l\'identique, le modifier, l\'effacer, remplacer toute la liste', ['accepté', 'accepté', 'refusé', 'refusé', 'refusé'], [await ecrire(D.responsable, 'tek/stk_mv/r1', mv), await ecrire(D.responsable, 'tek/stk_mv/r1', mv), await ecrire(D.responsable, 'tek/stk_mv/r1', Object.assign({}, mv, {q: 9})), await ecrire(D.responsable, 'tek/stk_mv/r1', null), await ecrire(D.responsable, 'tek/stk_mv', {r1: mv})]);
  // l'écran GADH s'ouvre et enregistre un retour sans toucher à la configuration
  const g = D.resp_gadh; refus.respgadh = []; const cAvant = JSON.stringify(await lire('liaison/suivi_d_cfg')); await g.evaluate(() => { activeSociete = 'gadh'; activeModule = 'gadh'; renderShell(); nav('commandes-home'); });
  const fg = await attendre(async () => { const x = g.frames().find(y => /vue=gadh/.test(y.url())); return x && await x.evaluate(() => typeof S === 'object' && S.lines && S.lines.length > 0) ? x : null; }, 25000);
  const okG = fg && await fg.evaluate(() => commit(() => { S.moves.push({id: 'MG1', date: today(), lineId: 'L1', stage: 'gadh', qty: 3, nc: 0, note: ''}); })); await g.waitForTimeout(2500);
  const mg = JSON.stringify(await lire('liaison/suivi_d_moves-ZK1-0')); T(22, 'Écran GADH : enregistrement d\'un mouvement, configuration intacte, aucun refus', {ok: true, ecrit: true, cfg: true, refus: 0}, {ok: okG, ecrit: /MG1/.test(mg), cfg: cAvant === JSON.stringify(await lire('liaison/suivi_d_cfg')), refus: refus.respgadh.length});
  // écriture refusée : l'écran revient à la version du serveur
  await db.ref('/groupe1/users_v2').once('value').then(async sn => { const u = Object.entries(sn.val()).find(x => x[1].profil === 'sysadmin'); await db.ref('/groupe1/users_v2/' + u[0] + '/profil').set('direction'); });
  await fPC.evaluate(() => commit(() => enregistrerReception('', today(), 'BL-REFUS', {'ZP-A': 1000}, 'JREFUS'))); await attendre(() => fPC.evaluate(() => !S.mv['JREFUS-0'])); T(22, 'Écriture refusée par le serveur : non affichée comme faite', false, await fPC.evaluate(() => !!S.mv['JREFUS-0']));
  T('+', 'Aucun refus inattendu ni erreur JavaScript', '[]', JSON.stringify(err.slice(0, 4)), !err.length);
  if (process.env.RAPPORT) fs.writeFileSync(process.env.RAPPORT, JSON.stringify(R));
  await b.close(); s.close(); process.exit(R.every(r => r.ok) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
