#!/usr/bin/env node
// Fiche chaîne (30/11/2026) : saisie réservée aux opératrices SUR MACHINE (finition, contrôle, emballage… exclues) ;
// avec un modèle sans affectation, une ligne de saisie par poste (opération). Données inventées.
// Lancement (dans tests/) : node chaine-machine.js
'use strict';
const {chromium} = require('playwright'); const serveur = require(__dirname + '/serveur.js');
const J = '2026-11-30';
(async () => {
  const s = serveur.demarrer(8818), b = await chromium.launch(), r = [], err = [];
  const ctx = await b.newContext({viewport: {width: 412, height: 900}, serviceWorkers: 'block'}), p = await ctx.newPage();
  await p.clock.setFixedTime(new Date(J + 'T10:30:00'));
  p.on('pageerror', e => { if (!/firebase/i.test(e.message)) err.push(e.message); });
  await p.route(u => !String(u).startsWith('http://localhost'), rt => rt.abort());
  await p.goto('http://localhost:8818/index.html'); await p.waitForFunction(() => typeof renderShell === 'function' && typeof fcActifs === 'function', null, {timeout: 20000});
  await p.evaluate(() => {
    window.hlEcritureAutorisee = () => true; // pas de Firebase dans le test
    currentUser = {username:'admin', nom:'Administrateur', role:'admin', profil:'sysadmin', groupe:true, societes:{tek:true, gadh:true, mgt:true}}; activeSociete = 'tek'; activeModule = 'chaine';
    const set = (k, v) => localStorage.setItem(CACHE_PREFIX + k, JSON.stringify(v));
    set('employees', {e1:{nom:'Amel Machine', poste:'SUR MACHINE', statut:'actif'}, e2:{nom:'Basma Machine', poste:'SUR MACHINE', statut:'actif'}, e3:{nom:'Chaima Finition', poste:'FINITION', statut:'actif'},
      e4:{nom:'Dorra Controle', poste:'CONTROLE', statut:'actif'}, e5:{nom:'Emna Emballage', poste:'EMBALLAGE', statut:'actif'}, e6:{nom:'Fatma SansPoste', statut:'actif'}});
    set('fc_modeles', [{id:'m1', nom:'PHARMA-HOMME', ops:[{nom:'Montage col', cadence:30}, {nom:'Pose poche', cadence:25}, {nom:'Surpiqûre', cadence:40}]}]);
  });
  const noms = () => p.evaluate(() => [...document.querySelectorAll('.fc-t tbody .fc-nom b')].map(x => x.textContent.trim()));
  // sans modèle
  await p.evaluate(() => { renderShell(); nav('fiche-chaine'); }); await p.waitForTimeout(500);
  let n = await noms();
  r.push(['sans modèle : seulement les opératrices sur machine (+ poste RH vide)', n.join() === 'Amel Machine,Basma Machine,Fatma SansPoste']);
  const G = await p.evaluate(() => { const p = fcParams(); p.obj = {e1:80, e2:20}; p.chain = ['e1', 'e2']; fcSaveParams(p); const d = fcJour(fcDate); const sl = getSlotsForDate(fcDate);
    d.rows = {e1:{h:{[sl[0].label]:'70'}}, e2:{h:{[sl[0].label]:'18'}}}; const T = fcTotaux(fcDate, d);
    return {o:T.o, q:T.q, attendu:sl.reduce((t, s) => t + Math.round(20 * s.minutes / 60), 0), nom:T.goulot && T.goulot.nom}; });
  r.push(['objectif chaîne = poste le plus lent (20/h) × heures ; pièces = plus petite saisie (18)', G.o === G.attendu && G.q === 18 && /Basma Machine \(20\/h\)/.test(G.nom)]);
  await p.evaluate(() => { const p = fcParams(); p.obj = {}; delete p.chain; fcSaveParams(p); });
  await p.evaluate(() => fcChoisir()); await p.waitForTimeout(200);
  const liste = await p.evaluate(() => [...document.querySelectorAll('.fc-ck')].map(x => x.value).join());
  r.push(['« Choisir les ouvrières » : finition, contrôle, emballage absentes de la liste', liste === 'e1,e2,e6']);
  await p.evaluate(() => fcFermer && fcFermer());
  // modèle sans affectation
  await p.evaluate((J) => { localStorage.setItem(CACHE_PREFIX + 'fc_' + J, JSON.stringify({modeles:['m1']})); nav('fiche-chaine'); }, J); await p.waitForTimeout(500);
  n = await noms();
  r.push(['modèle sans affectation : une ligne par poste (opération)', n.join() === 'Montage col,Pose poche,Surpiqûre']);
  const inp = p.locator('.fc-t tbody tr:has-text("Pose poche") input.fc-q').first();
  await inp.fill('22'); await inp.press('Tab'); await p.waitForTimeout(300);
  const T = await p.evaluate((J) => { const T = fcTotaux(J, fcJour(J)); return {par:T.groupes[0].par.map(x => x.nom + ':' + x.q + '/' + x.o), n:T.n, q:T.q}; }, J);
  r.push(['saisie par poste enregistrée (Pose poche 22), sans compter d\'ouvrière', /Pose poche:22\//.test(T.par.join()) && T.n === 0]);
  if (process.env.CAPTURES) await p.screenshot({path: process.env.CAPTURES + '/chaine-postes.png', fullPage:true});
  // affectation d'une ouvrière à un poste : la ligne du poste devient celle de l'ouvrière
  await p.evaluate((J) => { const d = getJSON('fc_' + J, {}); d.aff = {'m1:0':['e1']}; setJSON('fc_' + J, d); nav('fiche-chaine'); }, J); await p.waitForTimeout(400);
  n = await noms();
  r.push(['poste affecté : ligne de l\'ouvrière ; autres postes : ligne du poste', n.join() === 'Amel Machine,Pose poche,Surpiqûre']);
  r.push(['aucune erreur JavaScript', !err.length]);
  await b.close(); s.close && s.close();
  let ok = 0; r.forEach(([l, c]) => { if(c) ok++; console.log((c ? '  ok    ' : '  ÉCHEC ') + l); }); if(err.length) console.log(err.join('\n'));
  console.log(`Fiche chaîne machine / postes : ${ok}/${r.length} contrôles conformes`); process.exit(ok === r.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
