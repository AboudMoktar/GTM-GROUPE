#!/usr/bin/env node
// Horaires exceptionnels (samedi long, dimanche travaillé) et retards dans l'objectif du rendement (05/12/2026).
// Données inventées. Lancement (dans tests/) : node horaires-retards.js
'use strict';
const {chromium} = require('playwright'); const serveur = require(__dirname + '/serveur.js');
(async () => {
  const s = serveur.demarrer(8821), b = await chromium.launch(), r = [], err = [];
  const p = await (await b.newContext({viewport:{width:1280, height:900}, serviceWorkers:'block'})).newPage();
  await p.clock.setFixedTime(new Date('2026-12-06T16:00:00'));
  p.on('pageerror', e => { if (!/firebase/i.test(e.message)) err.push(e.message); }); p.on('dialog', d => d.accept());
  await p.route(u => !String(u).startsWith('http://localhost'), rt => rt.abort());
  await p.goto('http://localhost:8821/index.html'); await p.waitForFunction(() => typeof renderShell === 'function' && typeof rhSlotFraction === 'function');
  await p.evaluate(() => {
    window.hlEcritureAutorisee = () => true;
    currentUser = {username:'admin', nom:'Admin', role:'admin', profil:'sysadmin', groupe:true, societes:{tek:true, gadh:true, mgt:true}}; activeSociete = 'tek'; activeModule = 'rendement';
    setJSON('ops_history', {op1:[{nom:'Marwa Test', dateDebut:'2000-01-01', actif:true}], op2:[{nom:'Hela Test', dateDebut:'2000-01-01', actif:true}], op3:[{nom:'Amel Test', dateDebut:'2000-01-01', actif:true}], op4:[{nom:'Sonia Test', dateDebut:'2000-01-01', actif:true}]});
    setJSON('employees', {e1:{nom:'Marwa Test', poste:'CONTROLE'}, e2:{nom:'Hela Test'}, e3:{nom:'Amel Test'}, e4:{nom:'Sonia Test'}});
    renderShell();
  });
  const A = await p.evaluate(() => ({sam:getHoursForDate('2026-12-05').length, dim:getHoursForDate('2026-12-06').length}));
  r.push(['par défaut : samedi 4 créneaux, dimanche non travaillé', A.sam === 4 && A.dim === 0]);
  // Paramètres : samedi long et dimanche travaillé
  await p.evaluate(() => nav('params')); await p.waitForTimeout(300);
  for (const d of ['2026-12-05', '2026-12-06']){ await p.fill('#hx_date', d); await p.click('text=+ Ajouter ce jour'); await p.waitForTimeout(300); }
  const B = await p.evaluate(() => ({sam:getSlotsForDate('2026-12-05').reduce((t, x) => t + x.minutes, 0) / 60, dim:getSlotsForDate('2026-12-06').reduce((t, x) => t + x.minutes, 0) / 60, liste:document.getElementById('hx_liste').textContent, autre:getHoursForDate('2026-11-28').length, ref:getRefStartMin('2026-12-06')}));
  r.push(['samedi long 08h00 → 17h00 (8,5 h) et dimanche travaillé ; les autres samedis gardent 4 h', B.sam === 8.5 && B.dim === 8.5 && B.autre === 4 && /Sam\. 05\/12\/2026/.test(B.liste) && /Dim\. 06\/12\/2026/.test(B.liste)]);
  r.push(['pointage : heure de référence du dimanche = début de l\'horaire exceptionnel', B.ref === 480]);
  await p.evaluate(() => { document.getElementById('setting_rate').value = '20'; saveParams(); });
  r.push(['« Appliquer » les paramètres garde les horaires exceptionnels', await p.evaluate(() => Object.keys(getScheduleSettings().jours).length === 2)]);
  // retard : objectif réduit, même avec un chiffre saisi
  const C = await p.evaluate(() => {
    const iso = '2026-12-04'; setJSON('attendance_' + iso, {e1:{status:'present', in:'08:30', out:'17:00'}});
    const H = getHoursForDate(iso), x = {date:iso, hours:{}}; H.forEach(h => x.hours[h] = {op1:'10', op2:'10', op3:'10', op4:'10', obs:''});
    const vide = {date:iso, hours:{}};
    return {h1:getHourTarget(H[0], x), h2:getHourTarget(H[1], x), v1:getHourTarget(H[0], vide), rate:getObjHoraireOp()};
  });
  r.push(['retard de 30 min : objectif de la 1re heure réduit (chiffre saisi)', C.h1 === Math.round(C.rate * 3.5) && C.h2 === C.rate * 4]);
  r.push(['retard : réduit aussi avant toute saisie', C.v1 === Math.round(C.rate * 3.5)]);
  // bouton rapide sur la saisie d'un dimanche
  await p.evaluate(() => { retirerHoraireJour('2026-12-06'); }); await p.waitForTimeout(200);
  await p.evaluate(() => { saisieDate = '2026-12-06'; nav('saisie'); }); await p.waitForTimeout(300);
  const bt = p.locator('button:has-text("Travailler ce dimanche")');
  r.push(['saisie d\'un dimanche : bouton « Travailler ce dimanche jusqu\'à 17:00 »', await bt.count() === 1]);
  await bt.click(); await p.waitForTimeout(400);
  r.push(['le dimanche devient saisissable', await p.evaluate(() => getHoursForDate('2026-12-06').length === 9) && await p.locator('text=ESPACE SAISIE').count() >= 1 && await p.locator('text=Horaire exceptionnel').count() === 1]);
  r.push(['aucune erreur JavaScript', !err.length]);
  await b.close(); s.close && s.close();
  let ok = 0; r.forEach(([l, c]) => { if(c) ok++; console.log((c ? '  ok    ' : '  ÉCHEC ') + l); }); if(err.length) console.log(err.join('\n'));
  console.log(`Horaires et retards : ${ok}/${r.length} contrôles conformes`); process.exit(ok === r.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
