#!/usr/bin/env node
// CRM MGT : messagerie interne (Chat MGT de l'associé) rangée dans GTM Groupe (Firebase, une fiche par message) —
// salons Général / Commercial / SAV, message reçu « en direct » sur un autre compte, non-lus, privé visible
// seulement des deux comptes, rien n'est effacé, règles Firebase (Secrétaire MGT). Données d'essai, émulateur.
// Lancement (dans tests/) : npm run mgt-chat
'use strict';
process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099'; process.env.FIREBASE_DATABASE_EMULATOR_HOST = '127.0.0.1:9000';
const path = require('path'), fs = require('fs'), TESTS = __dirname;
const {chromium} = require('playwright'); const admin = require(TESTS + '/admin.js'); const C = require(path.join(__dirname, '..', 'roles-config.js')); const serveur = require(TESTS + '/serveur.js');
const SDK = path.join(TESTS, 'node_modules', 'firebase'), MDP = 'Test2026ok';
(async () => {
  admin.initializeApp({projectId: 'demo-gtm-groupe', databaseURL: 'http://127.0.0.1:9000?ns=demo-gtm-groupe'});
  const comptes = {};
  for (const p of ['sysadmin', 'technico_mgt', 'secretaire_mgt', 'direction']){ const u = await admin.auth().createUser({email: p + '@tek-trend.app', password: MDP}), d = C.ROLES[p];
    comptes[u.uid] = {nom: d.label, username: p, role: d.role, profil: p, groupe: !!d.groupe, societes: d.societes}; }
  await admin.database().ref('/groupe1').set({users_v2: comptes});
  await fetch('http://127.0.0.1:9000/.settings/rules.json?ns=demo-gtm-groupe', {method: 'PUT', headers: {Authorization: 'Bearer owner'}, body: fs.readFileSync(path.join(__dirname, '..', 'database.rules.v2.json'), 'utf8')});
  const s = serveur.demarrer(8796), b = await chromium.launch(), err = [], r = [];
  async function session(login, w, h){
    const ctx = await b.newContext({viewport: {width: w || 1366, height: h || 900}, serviceWorkers: 'block', locale: 'fr-FR'});
    await ctx.route(x => { const t = String(x); return !(t.startsWith('http://localhost') || t.startsWith('http://127.0.0.1')); }, rt => { const m = /firebasejs\/[\d.]+\/(firebase-[a-z-]+-compat\.js)$/.exec(rt.request().url()); if(m && fs.existsSync(path.join(SDK, m[1]))) return rt.fulfill({contentType: 'application/javascript', body: fs.readFileSync(path.join(SDK, m[1]))}); return rt.abort(); });
    const p = await ctx.newPage(); p.on('pageerror', e => err.push(login + ': ' + e.message)); p.on('dialog', x => x.accept());
    await p.goto('http://localhost:8796/index.html'); await p.waitForSelector('#login-user');
    await p.fill('#login-user', login); await p.fill('#login-pass', MDP); await p.click('#login-form button[type=submit]');
    await p.waitForFunction(() => typeof currentUser !== 'undefined' && currentUser && !document.getElementById('login-user'), null, {timeout: 30000}); await p.waitForTimeout(2500);
    await p.evaluate(() => { try { kpiAller('mgt', 'mgt'); } catch(e) {} });
    let fr = null; for (let i = 0; i < 200 && !fr; i++){ fr = p.frames().find(f => /mgt-crm-app/.test(f.url())); if (!fr) await p.waitForTimeout(100); }
    await fr.waitForLoadState('load'); await fr.waitForFunction(() => window.MGT_CHAT && MGT_CHAT.etat().pret, null, {timeout: 40000});
    return {p, fr};
  }
  const A = await session('sysadmin'), T = await session('technico_mgt'), Sx = await session('secretaire_mgt', 390, 820);
  const salons = async x => x.fr.evaluate(() => MGT_CHAT.etat().salons.map(s => s.type === 'prive' ? '@' + s.cle_prive : s.nom).sort().join(','));
  r.push(['salons de départ : Général, Commercial, SAV (administrateur)', (await salons(A)) === 'Commercial,Général,SAV']);
  r.push(['Secrétaire : seulement Général tant qu\'elle n\'est pas membre', (await salons(Sx)) === 'Général']);
  // message dans Général par l'administrateur
  await A.fr.click('#mgtChatBulle'); await A.p.waitForTimeout(400);
  await A.fr.click('[data-mc-salon="general"]'); await A.p.waitForTimeout(600);
  await A.fr.fill('#mcTexte', 'Bonjour l\'équipe'); await A.fr.click('[data-mc="envoyer"]'); await A.p.waitForTimeout(2500);
  r.push(['message enregistré dans Firebase, une fiche par message', await (async () => { const v = (await admin.database().ref('/groupe1/mgt/mgt_chat_messages').once('value')).val() || {}; const k = Object.keys(v); return k.length === 1 && /Bonjour l/.test(String(v[k[0]])); })()]);
  await T.p.waitForTimeout(4000);
  r.push(['l\'autre compte le reçoit en direct (non lu sur la bulle)', await T.fr.evaluate(() => /1/.test((document.querySelector('#mgtChatBulle .mcNb') || {}).textContent || ''))]);
  // deux messages en même temps : aucun ne s'efface
  await T.fr.click('#mgtChatBulle'); await T.p.waitForTimeout(300); await T.fr.click('[data-mc-salon="general"]'); await T.p.waitForTimeout(600);
  await T.fr.fill('#mcTexte', 'Réponse technico'); await A.fr.fill('#mcTexte', 'Second message admin');
  await Promise.all([T.fr.click('[data-mc="envoyer"]'), A.fr.click('[data-mc="envoyer"]')]); await A.p.waitForTimeout(5000);
  const n = Object.keys((await admin.database().ref('/groupe1/mgt/mgt_chat_messages').once('value')).val() || {}).length;
  r.push(['deux messages envoyés en même temps : les trois sont gardés (' + n + ')', n === 3]);
  const trois = async x => x.fr.waitForFunction(() => (MGT_CHAT.etat().msgs.general || []).filter(m => !m._attente).length === 3, null, {timeout: 15000, polling: 500}).then(() => true, () => false);
  r.push(['chacun voit les trois messages', (await trois(A)) && (await trois(T))]);
  r.push(['la Secrétaire (téléphone) les lit aussi', await Sx.fr.evaluate(async () => { await MGT_CHAT.verifier(); return (MGT_CHAT.etat().nonlus.general || 0) === 3; })]);
  // privé administrateur → secrétaire
  await A.fr.evaluate(() => MGT_CHAT.etat().vue = 'liste'); await A.fr.click('[data-mc="fermer"]'); await A.fr.click('#mgtChatBulle'); await A.p.waitForTimeout(300);
  await A.fr.click('[data-mc="prive"]'); await A.p.waitForTimeout(300); await A.fr.click('[data-mc-prive="secretaire_mgt"]'); await A.p.waitForTimeout(800);
  await A.fr.fill('#mcTexte', 'Message privé'); await A.fr.click('[data-mc="envoyer"]'); await A.p.waitForTimeout(4500);
  r.push(['privé : visible de la Secrétaire', (await salons(Sx)).indexOf('@secretaire_mgt|sysadmin') >= 0]);
  r.push(['privé : invisible pour le Technico-commercial', (await salons(T)).indexOf('@') < 0 && await T.fr.evaluate(async () => !(await GTM_CHAT_SB.from('mgt_chat_messages').select('*')).data.some(m => m.texte === 'Message privé'))]);
  // retrait : masqué, jamais effacé
  const ret = await A.fr.evaluate(async () => { const id = MGT_CHAT.etat().msgs[MGT_CHAT.etat().cur].slice(-1)[0].id; const r = await GTM_CHAT_SB.from('mgt_chat_messages').update({retire: true}).eq('id', id).select('*'); const d = await GTM_CHAT_SB.from('mgt_chat_messages').delete().eq('id', id); return !!(r.data && r.data[0] && r.data[0].retire) && !!d.error; });
  r.push(['retirer masque le message, effacer est refusé', ret]);
  r.push(['un autre compte ne peut pas modifier mon message', await T.fr.evaluate(async () => { const m = (MGT_CHAT.etat().msgs.general || []).find(x => x.auteur === 'sysadmin'); const q = await GTM_CHAT_SB.from('mgt_chat_messages').update({texte: 'piraté'}).eq('id', m.id).select('*'); return !!q.error; })]);
  // pièce jointe (PDF de 2 Ko) dans Général : rangée dans fichiers/, relue par un autre compte
  await A.fr.evaluate(() => { MGT_CHAT.fermer(); MGT_CHAT.etat().vue = 'liste'; MGT_CHAT.ouvrir(); }); await A.p.waitForTimeout(300); await A.fr.click('[data-mc-salon="general"]'); await A.p.waitForTimeout(500);
  await A.fr.evaluate(async () => { const f = new File([new Uint8Array(2048).fill(37)], 'bon.pdf', {type: 'application/pdf'}); await MGT_CHAT._ajouterFichiers([f]); });
  await A.fr.click('[data-mc="envoyer"]'); await A.p.waitForTimeout(5000);
  r.push(['pièce jointe : fiche + fichier enregistrés', await (async () => { const v = (await admin.database().ref('/groupe1/mgt/mgt_chat_pieces').once('value')).val() || {}; return Object.keys(v).length === 1 && /"statut":"ok"/.test(String(Object.values(v)[0])); })()]);
  r.push(['pièce jointe relue par le Technico-commercial', await T.fr.evaluate(async () => { await MGT_CHAT.verifier(); const P = (await GTM_CHAT_SB.from('mgt_chat_pieces').select('*')).data; if (!P.length) return false; const d = await GTM_CHAT_SB.storage.from('mgt-chat-pieces').download(P[0].chemin); return !!(d.data && d.data.size === 2048); })]);
  r.push(['fichier de plus de 3 Mo refusé', await A.fr.evaluate(async () => { const f = new File([new Uint8Array(3.2 * 1048576)], 'gros.pdf', {type: 'application/pdf'}); await MGT_CHAT._ajouterFichiers([f]); const ok = !MGT_CHAT.etat().fichiers.length && /3 Mo/.test(MGT_CHAT.etat().msgErr || ''); return ok; })]);
  // gestion des salons : la Secrétaire ajoutée à Commercial
  await A.fr.evaluate(async () => { await GTM_CHAT_SB.from('mgt_chat_membres').insert({salon_id: 'commercial', user_id: 'secretaire_mgt', actif: true}).select('salon_id'); }); await A.p.waitForTimeout(4000);
  r.push(['membre ajouté par l\'administrateur : la Secrétaire voit Commercial', await Sx.fr.evaluate(async () => { await MGT_CHAT.verifier(); return MGT_CHAT.etat().salons.some(s => s.id === 'commercial'); })]);
  await Sx.fr.evaluate(() => { MGT_CHAT.ouvrir(); }); await Sx.p.waitForTimeout(400); await Sx.fr.click('[data-mc-salon="commercial"]'); await Sx.p.waitForTimeout(600);
  await Sx.fr.fill('#mcTexte', 'Message de la secrétaire'); await Sx.fr.click('[data-mc="envoyer"]'); await Sx.p.waitForTimeout(4000);
  r.push(['la Secrétaire écrit dans Commercial (règles Firebase)', /Message de la secr/.test(JSON.stringify((await admin.database().ref('/groupe1/mgt/mgt_chat_messages').once('value')).val()))]);
  await Sx.fr.evaluate(() => MGT_CHAT.fermer());
  r.push(['la Secrétaire ne peut pas créer de salon', await Sx.fr.evaluate(async () => !!(await GTM_CHAT_SB.from('mgt_chat_salons').insert({nom: 'X'}).select('id')).error)]);
  await Sx.fr.evaluate(() => { MGT_CHAT.etat().vue = 'liste'; MGT_CHAT.etat().cur = null; }); await Sx.fr.click('#mgtChatBulle'); await Sx.p.waitForTimeout(500); await Sx.p.screenshot({path: '/tmp/nav/chat-tel-liste.png'});
  await Sx.fr.click('[data-mc-salon="general"]'); await Sx.p.waitForTimeout(800); await Sx.p.screenshot({path: '/tmp/nav/chat-tel-general.png'});
  await A.p.screenshot({path: '/tmp/nav/chat-pc.png'});
  // Direction (lecture seule ailleurs) : écrit dans le chat (11/12/2026)
  const D = await session('direction');
  await D.fr.evaluate(() => { MGT_CHAT.ouvrir(); }); await D.p.waitForTimeout(400); await D.fr.click('[data-mc-salon="general"]'); await D.p.waitForTimeout(600);
  await D.fr.fill('#mcTexte', 'Message de la direction'); await D.fr.click('[data-mc="envoyer"]'); await D.p.waitForTimeout(4000);
  r.push(['la Direction écrit dans Général (règles Firebase)', /Message de la direction/.test(JSON.stringify((await admin.database().ref('/groupe1/mgt/mgt_chat_messages').once('value')).val()))]);
  r.push(['la Direction ne peut toujours pas modifier les clients du CRM', await (async () => { try { await D.p.evaluate(() => fbRootRef.child('mgt/mgt_crm_clients/zz').set('x')); return false; } catch(e) { return /permission/i.test(e.message); } })()]);
  r.push(['aucune erreur', err.length === 0]); if (err.length) console.log(err.join('\n'));
  r.forEach(([t, ok]) => console.log((ok ? 'ok   ' : 'ÉCHEC ') + t));
  await b.close(); process.exit(r.every(x => x[1]) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
