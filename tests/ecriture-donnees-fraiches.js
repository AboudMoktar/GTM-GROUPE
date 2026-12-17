#!/usr/bin/env node
// Garde-fou du 17/12/2026 : en ligne, aucune écriture tant que les données du serveur ne sont pas arrivées depuis
// l'ouverture (sinon la copie locale, peut-être ancienne, écrase les saisies faites sur un autre appareil).
// Hors ligne, la copie locale reste utilisable ; au-delà de 90 s sans réponse, on n'insiste plus.
'use strict';
const {chromium} = require('playwright'); const serveur = require(__dirname + '/serveur.js');
let echecs = 0; function ok(c, m, d){ console.log((c ? 'ok   ' : 'ÉCHEC ') + m + (c || d === undefined ? '' : ' — ' + d)); if(!c) echecs++; }
(async () => {
  const s = serveur.demarrer(8871), b = await chromium.launch(), p = await (await b.newContext({serviceWorkers:'block'})).newPage(), err = [];
  p.on('pageerror', e => { if(!/firebase/i.test(e.message)) err.push(e.message); });
  await p.route(u => !String(u).startsWith('http://localhost'), r => r.abort());
  await p.goto('http://localhost:8871/index.html'); await p.waitForFunction(() => typeof hlEcritureAutorisee === 'function' && typeof saveDay === 'function');
  const r = await p.evaluate(() => {
    window.firebaseConfigured = () => true; currentUser = {uid:'u1', username:'admin', nom:'Admin', role:'admin', profil:'sysadmin', groupe:true, societes:{tek:true}};
    hlDossiersCharges.add('tek'); fbSourcesEcoutees.add('tek'); fbEcouteDepuis.tek = Date.now(); fbSourcesRecues.delete('tek');
    const out = {};
    hlConnecte = true; out.enAttente = hlEcritureAutorisee('prod_2026-12-17');
    hlConnecte = false; out.horsLigne = hlEcritureAutorisee('prod_2026-12-17');
    hlConnecte = true; fbEcouteDepuis.tek = Date.now() - 95000; out.apres90s = hlEcritureAutorisee('prod_2026-12-17');
    fbEcouteDepuis.tek = Date.now(); fbSourcesRecues.add('tek'); out.recu = hlEcritureAutorisee('prod_2026-12-17');
    return out; });
  ok(r.enAttente === false, 'en ligne, données du serveur pas encore arrivées : écriture refusée');
  ok(r.horsLigne === true, 'hors ligne : écriture sur la copie locale permise, comme avant');
  ok(r.apres90s === true, 'au-delà de 90 s sans réponse : écriture permise');
  ok(r.recu === true, 'données du serveur arrivées : écriture permise');
  // Application cachée puis fermée : la copie locale doit contenir la dernière saisie sans attendre 1,5 s.
  const cache = await p.evaluate(async () => {
    hlSauverCopie('tek', {'prod_2026-12-17': {hours: {'9': {op1: 13}}}}, ['prod_2026-12-17']);
    Object.defineProperty(document, 'visibilityState', {configurable: true, get: () => 'hidden'});
    document.dispatchEvent(new Event('visibilitychange'));
    await new Promise(r => setTimeout(r, 300));
    const c = await hlLireCopie('tek'); return JSON.stringify(c && c.data && c.data['prod_2026-12-17']); });
  ok(cache === JSON.stringify({hours: {'9': {op1: 13}}}), 'application cachée : copie locale écrite tout de suite', cache);
  ok(!err.length, 'aucune erreur JavaScript', err.join(' / '));
  await b.close(); s.close(); process.exit(echecs ? 1 : 0);
})();
