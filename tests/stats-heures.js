#!/usr/bin/env node
// Statistiques TEK (30/11/2026) : heures travaillées par jour, absences, graphique histogramme + courbe et analyse
// de la période (clôture du mois), à l'écran, dans le PDF et dans l'Excel. Les totaux, objectifs et rendements
// restent ceux du calcul existant. Données inventées. Lancement (dans tests/) : node stats-heures.js
'use strict';
const {chromium} = require('playwright'); const serveur = require(__dirname + '/serveur.js');
const AUJ = '2026-11-30';
(async () => {
  const s = serveur.demarrer(8817), b = await chromium.launch(), r = [], err = [];
  const ctx = await b.newContext({viewport: {width: 1440, height: 900}, serviceWorkers: 'block'});
  const p = await ctx.newPage();
  await p.clock.setFixedTime(new Date(AUJ + 'T16:00:00'));
  p.on('pageerror', e => { if (!/firebase/i.test(e.message)) err.push(e.message); });
  p.on('console', m => { if (m.type() === 'error' && !/firebase|net::|Failed to load|Service Worker/i.test(m.text())) err.push(m.text()); });
  await p.route(u => !String(u).startsWith('http://localhost'), rt => rt.abort());
  await p.goto('http://localhost:8817/index.html'); await p.waitForFunction(() => typeof renderShell === 'function' && typeof rpTekPeriode === 'function', null, {timeout: 20000});
  await p.evaluate(() => {
    currentUser = {username:'admin', nom:'Administrateur', role:'admin', profil:'sysadmin', groupe:true, societes:{tek:true, gadh:true, mgt:true}}; activeSociete = 'tek'; activeModule = 'rendement';
    const set = (k, v) => localStorage.setItem(CACHE_PREFIX + k, JSON.stringify(v));
    set('ops_history', {op1:[{nom:'Awatef Test', dateDebut:'2000-01-01', actif:true}], op2:[{nom:'Hela Test', dateDebut:'2000-01-01', actif:true}],
      op3:[{nom:'Marwa Test', dateDebut:'2000-01-01', actif:true}], op4:[{nom:'Mabrouka Test', dateDebut:'2000-01-01', actif:true}]});
    set('employees', {e1:{nom:'Awatef Test'}, e2:{nom:'Hela Test'}, e3:{nom:'Marwa Test'}, e4:{nom:'Mabrouka Test'}});
    // 2 au 28 novembre : production chaque jour travaillé ; Marwa absente le 24 et le 25
    for(let d = 2; d <= 28; d++){
      const iso = '2026-11-' + String(d).padStart(2, '0'), h = getHoursForDate(iso); if(!h.length) continue;
      const v = String(12 + (d % 7)), x = {date:iso, status:'validated', hours:{}};
      h.forEach(hh => x.hours[hh] = {op1:v, op2:v, op3:(d === 24 || d === 25) ? '' : v, op4:v, obs:''});
      set('prod_' + iso, x);
    }
    set('attendance_2026-11-24', {e3:{status:'absent'}}); set('attendance_2026-11-25', {e3:{status:'absent'}});
  });
  const D = await p.evaluate(() => { const D = rpTekPeriode('2026-11-01', '2026-11-30'); return {n:D.jours.length, heures:D.heures, hAbs:D.hAbs, absences:D.absences, absNom:D.absNom,
    j24:D.jours.find(j => j.iso === '2026-11-24'), j23:D.jours.find(j => j.iso === '2026-11-23'), j28:D.jours.find(j => j.iso === '2026-11-28'), rend:D.rend, total:D.total, obj:D.obj,
    ref:(() => { let t = 0, o = 0; for(let d = 1; d <= 30; d++){ const iso = '2026-11-' + String(d).padStart(2, '0'), x = getDay(iso), c = computeTotals(x), ob = getObjForDay(x); if(ob > 0 && c.totalGeneral > 0){ t += c.totalGeneral; o += ob; } } return {t, o}; })()}; });
  r.push(['totaux et objectif = calcul existant', D.total === D.ref.t && D.obj === D.ref.o && D.total > 0]);
  r.push(['heures du 23 = heures de la journée (8 h 30), aucune absence', D.j23.h === 8.5 && D.j23.hAbs === 0]);
  r.push(['samedi 28 = 4 h', D.j28.h === 4]);
  r.push(['24/11 : Marwa absente, 8 h 30 travaillées, 8 h 30 d\'absence (1 poste)', D.j24.abs.join() === 'Marwa Test' && D.j24.h === 8.5 && D.j24.hAbs === 8.5]);
  r.push(['absences par opératrice : Marwa 2 jours', D.absences === 2 && D.absNom[0].nom === 'Marwa Test' && D.absNom[0].abs === 2]);
  // écran
  await p.evaluate(() => { renderShell(); statActivePeriod = 'perso'; statRangeStart = '2026-11-01'; statRangeEnd = '2026-11-30'; nav('stats'); }); await p.waitForTimeout(700);
  const E = await p.evaluate(() => ({heures:(document.getElementById('st-heures') || {}).textContent || '', habs:(document.getElementById('st-habs') || {}).textContent || '',
    barres:document.querySelectorAll('#st-graph svg rect[fill]').length, courbe:!!document.querySelector('#st-graph svg polyline'),
    ana:(document.getElementById('st-analyse') || {}).textContent || '', titres:[...document.querySelectorAll('#main h2')].map(h => h.textContent),
    lignes:document.querySelectorAll('#st-jours tbody tr').length, marwa:/Marwa Test/.test((document.getElementById('st-jours') || {}).textContent || ''),
    large:document.documentElement.scrollWidth <= innerWidth + 1}));
  r.push(['écran : KPI heures travaillées et heures d\'absence', /Heures travaillées/.test(E.heures) && /\d+ h/.test(E.heures) && /Heures d'absence/.test(E.habs)]);
  r.push(['écran : histogramme (une barre par jour) + courbe', E.barres >= D.n && E.courbe]);
  r.push(['écran : analyse de clôture du mois de novembre', E.titres.some(t => /Analyse de clôture du mois — novembre 2026/.test(t)) && /Absences/.test(E.ana) && /Points d'action/.test(E.ana)]);
  r.push(['écran : détail par jour avec heures et absentes', E.lignes === D.n + 1 && E.marwa]);
  r.push(['écran : pas de débordement horizontal', E.large]);
  // dynamique : une autre période change les chiffres
  await p.evaluate(() => { statRangeStart = '2026-11-02'; statRangeEnd = '2026-11-07'; renderStats(document.getElementById('main')); }); await p.waitForTimeout(300);
  const E2 = await p.evaluate(() => ({lignes:document.querySelectorAll('#st-jours tbody tr').length, titre:[...document.querySelectorAll('#main h2')].map(h => h.textContent).join('|'), habs:document.getElementById('st-habs').textContent}));
  r.push(['dynamique : semaine → 6 jours, titre « Analyse de la période », 0 h d\'absence', E2.lignes === 7 && /Analyse de la période/.test(E2.titre) && /0 h/.test(E2.habs)]);
  if (process.env.CAPTURES){ await p.evaluate(() => { statRangeStart = '2026-11-01'; statRangeEnd = '2026-11-30'; renderStats(document.getElementById('main')); }); await p.waitForTimeout(300);
    await p.screenshot({path: process.env.CAPTURES + '/stats-pc.png', fullPage:true}); }
  // PDF
  await p.evaluate(() => { window.__html = []; window.open = () => ({document:{open(){}, write(x){ window.__html.push(x); }, close(){}}}); rpTekPeriodePdf('2026-11-01', '2026-11-30'); });
  const html = await p.evaluate(() => window.__html.pop());
  r.push(['PDF : colonnes Heures et Absences, KPI, graphique, analyse, absences par opératrice', /<th class="n">Heures<\/th><th class="n">Absences<\/th>/.test(html) && /Heures travaillées/.test(html) && /<svg class="rp-graph"/.test(html) && /Analyse de clôture du mois/.test(html) && /Absences par opératrice/.test(html)]);
  const v = await ctx.newPage(); await v.setContent(html.replace(/<script>[\s\S]*?<\/script>/, ''), {waitUntil:'load'});
  if (process.env.CAPTURES) await v.screenshot({path: process.env.CAPTURES + '/stats-pdf.png', fullPage:true});
  const pdf = await v.pdf({preferCSSPageSize:true}); const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length; await v.close();
  r.push(['PDF imprimable (' + pages + ' pages)', pages >= 1 && pages <= 4]);
  // Excel : feuille Analyse
  const X = await p.evaluate(() => new Promise(res => { const o = window.rpExcel; window.rpExcel = (n, f) => { window.rpExcel = o; res(f.map(x => ({nom:x.nom, l0:x.lignes[3], n:x.lignes.length}))); }; rpTekPeriodeExcel('2026-11-01', '2026-11-30'); }));
  r.push(['Excel : feuilles Synthèse, Par jour (Heures, H. absence, Absentes), Analyse', X.map(x => x.nom).join() === 'Synthèse,Par jour,Analyse' && /Heures,H\. absence,Absentes/.test(X[1].l0.join())]);
  // mobile
  await p.setViewportSize({width:390, height:844}); await p.evaluate(() => renderStats(document.getElementById('main'))); await p.waitForTimeout(400);
  r.push(['mobile : pas de débordement de page', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)]);
  if (process.env.CAPTURES) await p.screenshot({path: process.env.CAPTURES + '/stats-mobile.png', fullPage:true});
  r.push(['aucune erreur JavaScript', !err.length]);
  await b.close(); s.close && s.close();
  let ok = 0; r.forEach(([l, c]) => { if(c) ok++; console.log((c ? '  ok    ' : '  ÉCHEC ') + l); });
  if(err.length) console.log(err.join('\n'));
  console.log(`Statistiques heures et analyse : ${ok}/${r.length} contrôles conformes`);
  process.exit(ok === r.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
