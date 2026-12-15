#!/usr/bin/env node
// ============================================================
// Mesures de performance de l'audit du 15/12/2026 (avant / après optimisation).
// Lancement (dans tests/, émulateurs Auth + Database) :
//   npx firebase emulators:exec --config firebase-fonctions.json --only auth,database --project demo-gtm-groupe "node perf/mesures-audit.js"
// Données d'essai du même volume que la base réelle (sauvegarde du 14/12/2026 : tek 139 Ko, gadh 154 Ko,
// liaison 422 Ko, mgt 6,2 Mo dont fiches clients 2,4 Mo et liste du CRM 3,4 Mo) — aucune donnée réelle.
// Téléphone lent = processeur ÷4 + « Slow 4G » ; PC = processeur normal + même réseau.
// Serveur comme GitHub Pages : compression gzip, max-age=600, ETag / 304.
// Résultat : JSON (variable OUT = fichier de sortie).
// ============================================================
'use strict';
process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099';
process.env.FIREBASE_DATABASE_EMULATOR_HOST = '127.0.0.1:9000';
const fs = require('fs'), path = require('path');
const T = path.join(__dirname, '..');
const admin = require(path.join(T, 'admin.js')); const {chromium} = require('playwright');
const C = require(path.join(T, '..', 'roles-config.js'));
const {donneesInitiales} = require(path.join(T, 'scenarios.js'));
const serveurTest = require(path.join(T, 'serveur.js'));
const RACINE = path.join(T, '..'), PORT = 8811, PROJET = 'demo-gtm-groupe', DOM = '@tek-trend.app', MDP = 'Test2026ok';
const SDK = path.join(T, 'node_modules', 'firebase'), SITE = `http://localhost:${PORT}/index.html`;
const RESEAU = {offline:false, latency:150, downloadThroughput:1.6 * 1024 * 1024 / 8, uploadThroughput:750 * 1024 / 8};
const RAPIDE = {offline:false, latency:0, downloadThroughput:-1, uploadThroughput:-1};
const PROFILS = (process.env.PROFILS || 'sysadmin,direction,responsable,secretaire_tek,agent_chaine,resp_gadh,technico_mgt,secretaire_mgt').split(',');
const sec = x => Math.round(x / 100) / 10, ko = x => Math.round(x / 1024);
let serveur = {req:0, octets:0, n304:0, fichiers:{}}; let transformer = null;
const compteur = (p, n, st) => { serveur.req++; serveur.octets += n; if(st === 304) serveur.n304++; serveur.fichiers[p] = (serveur.fichiers[p] || 0) + 1; };

function donnees(){
  const b = donneesInitiales(), g = b.groupe1, rnd = (i, n) => 'x'.repeat(n) + i;
  // TEK ≈ 140 Ko : 60 jours de rendement et de pointage, 30 personnes
  const emp = {}; for(let i = 0; i < 30; i++) emp['e' + i] = {nom:'Salarié ' + i, matricule:1000 + i}; g.tek.employees = emp;
  for(let j = 0; j < 60; j++){ const d = new Date(Date.UTC(2026, 9, 1) + j * 864e5).toISOString().slice(0, 10), hours = {};
    ['08:00', '10:00', '14:00'].forEach(h => { const o = {}; for(let i = 0; i < 30; i++) o['e' + i] = String(10 + (i + j) % 9); hours[h] = o; });
    g.tek['prod_' + d] = {date:d, status:'validated', hours}; const a = {}; for(let i = 0; i < 30; i++) a['e' + i] = {statut:'present'}; g.tek['attendance_' + d] = a; }
  // GADH ≈ 150 Ko
  const ge = {}; for(let i = 0; i < 60; i++) ge['g' + i] = {nom:'Ouvrière ' + i, poste:'Assemblage'}; g.gadh.gadh_employees = ge;
  for(let j = 0; j < 60; j++){ const d = new Date(Date.UTC(2026, 9, 1) + j * 864e5).toISOString().slice(0, 10), a = {}; for(let i = 0; i < 60; i++) a['g' + i] = {statut:'present', h:'07:30'}; g.gadh['gadh_attendance_' + d] = a; }
  // Liaison ≈ 420 Ko : 6 commandes du suivi
  const idx = ['cfg']; g.liaison['suivi_d_cfg'] = {nomen:[]};
  for(let k = 1; k <= 6; k++){ const lot = 'PK2026' + String(6 + k).padStart(2, '0') + '-1', L = [];
    for(let i = 0; i < 700; i++) L.push(['l' + k + '_' + i, 0, i % 2 ? 'ALLOGA' : 'NEOLYS', 'PHARMA-HOMME', 'PHARMA_HOMME COL V NOIR ' + (i % 40), ['S', 'M', 'L', 'XL', 'XXL'][i % 5], 10 + i % 50]);
    g.liaison['suivi_d_lines-' + lot] = {lot, lines:L}; idx.push('lines-' + lot); }
  g.liaison.suivi_index = idx;
  // MGT ≈ 6,2 Mo : fiches clients 2,4 Mo (une par client), historique 340 Ko, liste du CRM 3,4 Mo (à la demande)
  const fiche = i => ({ID:'C' + i, Nom:'Client ' + i, Ville:'Monastir', Factures:Array.from({length:6}, (_, k) => ({id:'F' + i + '_' + k, date:'2026-0' + (1 + k) + '-1' + (k % 9), amount:1000 + i + k, paid:(i + k) % 3 ? 1000 + i + k : 400, status:(i + k) % 3 ? 'payée' : 'partielle'})),
    Offres:Array.from({length:4}, (_, k) => ({id:'O' + i + '_' + k, date:'2026-03-0' + (1 + k), statut:'envoyée', texte:'Offre détaillée '.repeat(18)})), Notes:'Remarques '.repeat(38)});
  const cl = {}; for(let i = 0; i < 730; i++) cl['C' + i] = '__gtm_json_v1:' + JSON.stringify(fiche(i)); g.mgt.mgt_crm_clients = cl;
  const hi = {}; for(let i = 0; i < 1500; i++) hi['h' + i] = '__gtm_json_v1:' + JSON.stringify({id:'h' + i, client:'C' + (i % 730), date:'2026-05-01', texte:rnd(i, 180)}); g.mgt.mgt_crm_history = hi;
  const li = {}; for(let i = 0; i < 5200; i++) li['a' + i] = '__gtm_json_v1:' + JSON.stringify({id:'a' + i, ref:'REF-' + i, designation:'Pièce détachée machine à coudre ' + rnd(i, 560), prix:12 + i % 90}); g.mgt.mgt_crm_listing = li;
  return b;
}
async function contexte(b, cpu, reseau){
  const ctx = await b.newContext({viewport:{width:412, height:900}, isMobile:true, hasTouch:true});
  await ctx.route(u => { const s = String(u); return !(s.startsWith('http://localhost') || s.startsWith('http://127.0.0.1')); }, rt => {
    const m = /firebasejs\/[\d.]+\/(firebase-[a-z-]+-compat\.js)$/.exec(rt.request().url());
    if(m && fs.existsSync(path.join(SDK, m[1]))) return rt.fulfill({contentType:'application/javascript', body:fs.readFileSync(path.join(SDK, m[1]), 'utf8')});
    return rt.abort(); });
  ctx.cpu = cpu; ctx.reseau = reseau || RESEAU; return ctx;
}
async function page(ctx){
  const p = await ctx.newPage(), cdp = await ctx.newCDPSession(p);
  if(ctx.cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', {rate:ctx.cpu});
  await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', ctx.reseau); await cdp.send('Performance.enable');
  Object.assign(p, {cdp, ws:0, wsN:0, ecoutes:0, erreurs:[]});
  cdp.on('Network.webSocketFrameReceived', e => { p.ws += (e.response.payloadData || '').length; p.wsN++; });
  cdp.on('Network.webSocketFrameSent', e => { if(/"a":"q"/.test(e.response.payloadData || '')) p.ecoutes++; });
  p.on('pageerror', e => p.erreurs.push(e.message.slice(0, 120)));
  return p;
}
async function proc(p){ const m = (await p.cdp.send('Performance.getMetrics')).metrics, g = n => (m.find(x => x.name === n) || {}).value || 0; return g('TaskDuration'); }
async function calme(p, t0, max){ let last = p.wsN, c = 0; while(c < 6 && Date.now() - t0 < (max || 120000)){ await p.waitForTimeout(500); if(p.wsN === last) c++; else { c = 0; last = p.wsN; } } return Date.now() - t0 - 3000; }
const PRET = () => typeof currentUser !== 'undefined' && currentUser && !document.getElementById('login-user') && document.getElementById('app')
  && (document.getElementById('app').innerText.trim().length > 20 || !!document.getElementById('mgt-crm-frame') || !!document.getElementById('suivi-frame'));
async function ecranConnexion(p){ const t = Date.now(); await p.goto(SITE, {waitUntil:'commit'});
  try { await p.waitForSelector('#login-user', {timeout:120000}); }
  catch(e){ console.error('ÉCRAN DE CONNEXION ABSENT', JSON.stringify(await p.evaluate(() => ({user:typeof currentUser !== 'undefined' && currentUser && currentUser.username, txt:document.body.innerText.slice(0, 200)})).catch(x => String(x))), p.erreurs.join(' | ').slice(0, 400)); throw e; }
  return Date.now() - t; }
async function sortir(p){
  const boite = await p.evaluate(() => typeof hlBoite === 'function' ? Object.keys(hlBoite()) : []).catch(() => []);
  if(boite.length) console.error('ÉCRITURES EN ATTENTE À LA DÉCONNEXION', JSON.stringify(boite).slice(0, 400));
  p.once('dialog', d => d.accept());
  await p.evaluate(() => { try { logout(); } catch(e) {} }).catch(() => {}); await p.waitForTimeout(1500); }

(async () => {
  admin.initializeApp({projectId:PROJET, databaseURL:`http://127.0.0.1:9000?ns=${PROJET}`});
  const comptes = {};
  for(const r of PROFILS){ const u = await admin.auth().createUser({email:r.replace(/_/g, '') + DOM, password:MDP}); const d = C.ROLES[r];
    comptes[u.uid] = {nom:d.label, username:r.replace(/_/g, ''), role:d.role, profil:r, groupe:!!d.groupe, societes:d.societes}; }
  const base = donnees(); base.groupe1.users_v2 = comptes; delete base.groupe1.sessions;
  const tailles = {}; ['tek', 'gadh', 'liaison', 'mgt'].forEach(k => { tailles[k] = ko(JSON.stringify(base.groupe1[k]).length); });
  await admin.database().ref('/').set(base);
  await fetch(`http://127.0.0.1:9000/.settings/rules.json?ns=${PROJET}`, {method:'PUT', headers:{Authorization:'Bearer owner'}, body:fs.readFileSync(path.join(RACINE, 'database.rules.v2.json'), 'utf8')});
  const srv = serveurTest.demarrer(PORT, {gzip:true, cache:'max-age=600', etag:true, compteur, transformer:(p, c) => transformer ? transformer(p, c) : c});
  const b = await chromium.launch(), R = {date:new Date().toISOString(), base_ko:tailles, demarrage:{}, mise_a_jour:{}, profils:{}, reouverture:{}, navigation:{}};
  try {
    // 1. Démarrage : 1re ouverture, réouverture (réseau lent puis rapide), téléphone lent et PC
    for(const [nom, cpu] of (process.env.SAUT_DEMARRAGE ? [] : [['telephone', 4], ['pc', 1]])){
      const ctx = await contexte(b, cpu), p = await page(ctx); serveur = {req:0, octets:0, n304:0, fichiers:{}};
      const t1 = await ecranConnexion(p), pr1 = await proc(p); const premiere = {s:sec(t1), requetes:serveur.req, ko:ko(serveur.octets), processeur_s:Math.round(pr1 * 10) / 10};
      await p.waitForTimeout(20000); const precache = {requetes:serveur.req - premiere.requetes, ko:ko(serveur.octets) - premiere.ko};
      const mes = [];
      for(const reseau of [RESEAU, RAPIDE]){ for(let k = 0; k < 3; k++){ const q = await page(ctx); await q.cdp.send('Network.emulateNetworkConditions', reseau); serveur = {req:0, octets:0, n304:0, fichiers:{}};
        const t = await ecranConnexion(q); mes.push({reseau:reseau === RESEAU ? 'lent' : 'rapide', s:t / 1000, requetes:serveur.req, ko:ko(serveur.octets), processeur_s:await proc(q)}); await q.close(); } }
      const moy = (r, k) => { const v = mes.filter(m => m.reseau === r).map(m => m[k]); return Math.round(v.reduce((a, x) => a + x, 0) / v.length * 10) / 10; };
      R.demarrage[nom] = {premiere_ouverture:premiere, precache_apres:precache,
        reouverture_reseau_lent:{s:moy('lent', 's'), requetes:moy('lent', 'requetes'), ko:moy('lent', 'ko'), processeur_s:moy('lent', 'processeur_s')},
        reouverture_reseau_rapide:{s:moy('rapide', 's'), requetes:moy('rapide', 'requetes'), processeur_s:moy('rapide', 'processeur_s')}};
      // 2. Mise à jour (téléphone) : nouvelle version publiée, un seul fichier modifié
      if(nom === 'telephone'){
        transformer = (pth, c) => { if(pth === '/sw.js') return Buffer.from(String(c).replace(/groupe-v\d+/, 'groupe-vMESURE')); if(pth === '/historique-tek-module.js') return Buffer.concat([c, Buffer.from('\n// modifié pour la mesure\n')]); return c; };
        if(fs.existsSync(path.join(RACINE, 'outils', 'version-fichiers.js'))) transformer = require(path.join(RACINE, 'outils', 'version-fichiers.js')).transformerMesure(RACINE, '/historique-tek-module.js');
        serveur = {req:0, octets:0, n304:0, fichiers:{}};
        await p.evaluate(() => navigator.serviceWorker.getRegistration().then(r => r && r.update())).catch(() => {});
        await p.waitForFunction(() => caches.keys().then(k => k.some(x => /MESURE|vMESURE/.test(x))), null, {timeout:90000}).catch(() => {});
        await p.waitForTimeout(15000);
        R.mise_a_jour = {requetes:serveur.req, reponses_304:serveur.n304, ko_telecharges:ko(serveur.octets)};
        transformer = null;
      }
      await ctx.close();
    }
    // 3. Données Firebase par profil (téléphone lent, cache chaud), puis réouverture
    const ctx = await contexte(b, 4); { const p = await page(ctx); await ecranConnexion(p); await p.waitForTimeout(15000); await p.close(); }
    for(const r of PROFILS){
      const q = await page(ctx); await ecranConnexion(q); const pr0 = await proc(q); q.ws = 0; q.ecoutes = 0;
      await q.fill('#login-user', r.replace(/_/g, '')); await q.fill('#login-pass', MDP); const t = Date.now(); await q.click('#login-form button[type=submit]');
      let ok = true; await q.waitForFunction(PRET, null, {timeout:120000, polling:100}).catch(() => { ok = false; });
      const tPret = Date.now() - t, tCalme = await calme(q, t);
      R.profils[r] = {accueil_s:ok ? sec(tPret) : 'échec', donnees_a_jour_s:sec(tCalme), donnees_ko:ko(q.ws), ecoutes_firebase:q.ecoutes, processeur_s:Math.round((await proc(q) - pr0) * 10) / 10, erreurs:q.erreurs.length};
      if(r === 'sysadmin' || r === 'technico_mgt' || r === 'agent_chaine'){
        await q.waitForTimeout(3000);
        const z = await page(ctx); const t2 = Date.now(); await z.goto(SITE, {waitUntil:'commit'});
        let ok2 = true; await z.waitForFunction(PRET, null, {timeout:120000, polling:100}).catch(() => { ok2 = false; });
        const tA = Date.now() - t2, tC = await calme(z, t2);
        R.reouverture[r] = {affichage_s:ok2 ? sec(tA) : 'échec', donnees_a_jour_s:sec(tC), donnees_ko:ko(z.ws), ecoutes_firebase:z.ecoutes, processeur_s:Math.round(await proc(z) * 10) / 10};
        if(r === 'sysadmin'){
          // 4. Navigation (téléphone lent) : Suivi, aller-retour, CRM MGT, aller-retour
          const chrono = async (fn, pret) => { const t0 = Date.now(); await z.evaluate(fn); await z.waitForFunction(pret, null, {timeout:60000, polling:50}).catch(() => {}); return sec(Date.now() - t0); };
          const suiviPret = () => { const f = document.getElementById('suivi-frame'); try { return !!(f && f.offsetParent !== null && f.contentWindow.S && f.contentWindow.document.body.innerText.length > 200); } catch(e) { return false; } };
          const crmPret = () => { const f = document.getElementById('mgt-crm-frame'); try { return !!(f && f.style.display !== 'none' && f.contentWindow.document.readyState === 'complete' && typeof f.contentWindow.readArr === 'function' && f.contentWindow.document.body.innerText.length > 300); } catch(e) { return false; } };
          R.navigation.suivi_1re = await chrono(() => kpiAller('tek', 'commandes', 'commandes-home'), suiviPret);
          R.navigation.rendement = await chrono(() => kpiAller('tek', 'rendement'), () => !document.getElementById('suivi-frame') || document.getElementById('suivi-frame').offsetParent === null);
          R.navigation.suivi_retour = await chrono(() => kpiAller('tek', 'commandes', 'commandes-home'), suiviPret);
          R.navigation.crm_1re = await chrono(() => kpiAller('mgt', 'mgt'), crmPret);
          await z.evaluate(() => { try { switchSociete(); } catch(e) {} }); await z.waitForTimeout(1500);
          R.navigation.crm_retour = await chrono(() => kpiAller('mgt', 'mgt'), crmPret);
          R.navigation.erreurs = z.erreurs.slice(0, 5);
        }
        await sortir(z); await z.close();
      } else await sortir(q);
      await q.close().catch(() => {});
    }
    await ctx.close();
  } finally { await b.close(); srv.close(); }
  const s = JSON.stringify(R, null, 1); if(process.env.OUT) fs.writeFileSync(process.env.OUT, s); console.log(s);
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
