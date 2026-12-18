#!/usr/bin/env node
// Pointage et paie (18/12/2026) : noms des jours, dimanche non travaillé par défaut (jamais une absence, jamais
// pointé automatiquement), dimanche travaillé majoré de 100 %, heures supp. (hors dimanche, au-delà de la base) majorées
// de 75 %, sans cumul ; historique des corrections ; cohérence écran / Excel / PDF. Données inventées.
// Novembre 2026 : 21 jours de semaine (8,5 h) + 4 samedis (4 h) = 194,5 h ; dimanches 1, 8, 15, 22, 29.
// Lancement (dans tests/) : node rh-dimanche-paie.js
'use strict';
const {chromium} = require('playwright'); const serveur = require(__dirname + '/serveur.js');
let echecs = 0; const ok = (c, m, d) => { console.log((c ? 'ok   ' : 'ÉCHEC ') + m + (c || d === undefined ? '' : ' — ' + JSON.stringify(d))); if(!c) echecs++; };
(async () => {
  const s = serveur.demarrer(8872), b = await chromium.launch(), err = [];
  const p = await (await b.newContext({viewport: {width: 1440, height: 900}, serviceWorkers: 'block', acceptDownloads: true})).newPage();
  p.on('pageerror', e => { if (!/firebase/i.test(e.message)) err.push(e.message); });
  await p.route(u => !String(u).startsWith('http://localhost'), rt => rt.abort());
  await p.goto('http://localhost:8872/index.html'); await p.waitForFunction(() => typeof renderShell === 'function' && typeof rrDonnees === 'function' && typeof rhElementsPaie === 'function', null, {timeout: 20000});
  const R = await p.evaluate(() => {
    currentUser = {username:'admin', nom:'Administrateur', role:'admin', profil:'sysadmin', groupe:true, societes:{tek:true, gadh:true, mgt:true}}; activeSociete = 'tek'; activeModule = 'rh';
    hlDossiersCharges.add('tek');
    const set = (k, v) => setJSON(k, v);
    set('employees', {e1:{nom:'Amal Normal', matricule:'1'}, e2:{nom:'Bechir Dimanche', matricule:'2'}, e4:{nom:'Dalila Conge', matricule:'4'}, e5:{nom:'Emna Absente', matricule:'5'}});
    set('absence_periods', {p1:{empId:'e4', type:'conge', dateStart:'2026-11-06', dateEnd:'2026-11-09'}});
    const jours = []; for(let d = 1; d <= 30; d++) jours.push('2026-11-' + String(d).padStart(2, '0'));
    jours.forEach(d => { if(getSlotsForDate(d).length) set('attendance_' + d, {e1:{status:'present'}, e2:{status:'present'}, e5:{status:'present'}}); });
    set('attendance_2026-11-08', {e2:{status:'present', in:'08:00', out:'13:00'}});
    set('attendance_2026-11-15', {e5:{status:'absent'}});
    const out = {};
    const col = (D, nom) => D.entetes.indexOf(nom), ligne = (D, n) => D.lignes.find(l => l[1] === n);
    // 1. base 208 : mois normal sans dépassement
    set('rh_base_2026-11', 208);
    let D = rrDonnees('paie', '2026-11-01', '2026-11-30');
    out.ent = D.entetes; out.mat = D.matrice;
    const v = (D, n, c) => ligne(D, n)[col(D, c)];
    out.a208 = ['Jours travaillés', 'Heures normales', 'Heures supp.', 'Majoration heures supp. +75 % (h)', 'Heures dimanche', 'Majoration dimanche +100 % (h)', 'Total heures effectuées', 'Total heures à payer'].map(c => v(D, 'Amal Normal', c));
    out.b208 = ['Jours travaillés', 'Heures normales', 'Heures supp.', 'Heures dimanche', 'Majoration dimanche +100 % (h)', 'Total heures effectuées', 'Total heures à payer'].map(c => v(D, 'Bechir Dimanche', c));
    out.dimCase = ligne(D, 'Bechir Dimanche')[D.matrice.debut + 7]; out.dimCode = D.codes[D.lignes.indexOf(ligne(D, 'Bechir Dimanche'))][7];
    out.dimVide = ligne(D, 'Amal Normal')[D.matrice.debut + 7];
    out.conge = [v(D, 'Dalila Conge', 'Congés'), v(D, 'Dalila Conge', 'Abs. non justifiées')];
    out.absDim = v(D, 'Emna Absente', 'Abs. non justifiées');
    // 2. base 190 : dépassement, et dépassement + dimanche (le dimanche ne compte pas pour la base)
    set('rh_base_2026-11', 190);
    D = rrDonnees('paie', '2026-11-01', '2026-11-30'); out.D190 = D;
    out.a190 = ['Heures normales', 'Heures supp.', 'Majoration heures supp. +75 % (h)', 'Total heures à payer'].map(c => v(D, 'Amal Normal', c));
    out.b190 = ['Heures normales', 'Heures supp.', 'Majoration heures supp. +75 % (h)', 'Heures dimanche', 'Majoration dimanche +100 % (h)', 'Total heures effectuées', 'Total heures à payer'].map(c => v(D, 'Bechir Dimanche', c));
    out.stats = computeMonthlyStats('e2', '2026-11'); delete out.stats.days;
    out.resume = D.resume;
    // 3. base non définie : rien d'inventé
    setJSON('rh_base_2026-11', null);
    D = rrDonnees('paie', '2026-11-01', '2026-11-30');
    out.sansBase = ['Base mensuelle', 'Heures normales', 'Heures supp.', 'Total heures à payer', 'Heures dimanche', 'Total heures effectuées'].map(c => v(D, 'Bechir Dimanche', c));
    out.sansBaseResume = D.resume.find(r => r[0] === 'Base mensuelle')[1];
    set('rh_base_2026-11', 190);
    return out;
  });
  const m = R.mat;
  ok(R.ent[m.debut] === 'Di 01' && R.ent[m.debut + 1] === 'Lu 02' && R.ent[m.debut + 6] === 'Sa 07' && R.ent[m.fin] === 'Lu 30', 'en-têtes : nom du jour en deux lettres + date', R.ent.slice(m.debut, m.debut + 8));
  ok(JSON.stringify(R.a208) === JSON.stringify([25, 194.5, 0, 0, 0, 0, 194.5, 194.5]), 'mois normal sans dimanche (base 208) : 25 jours, 194,5 h normales, aucune majoration', R.a208);
  ok(R.dimVide === '', 'dimanche non travaillé : case vide, pas pointé');
  ok(R.dimCase === 5 && R.dimCode === 'D', 'dimanche travaillé 08:00 → 13:00 : 5 h réelles, code D', [R.dimCase, R.dimCode]);
  ok(JSON.stringify(R.b208) === JSON.stringify([26, 194.5, 0, 5, 5, 199.5, 204.5]), 'dimanche travaillé (base 208) : 5 h dimanche, majoration +100 % = 5 h, total à payer 204,5 h', R.b208);
  ok(JSON.stringify(R.conge) === JSON.stringify([3, 0]), 'congé du ven. 6 au lun. 9 : 3 jours (le dimanche n\'est pas compté)', R.conge);
  ok(R.absDim === 0, 'dimanche marqué absent : pas une absence');
  ok(JSON.stringify(R.a190) === JSON.stringify([190, 4.5, 3.38, 197.88]), 'dépassement de la base (190) : 4,5 h supp., majoration 75 % = 3,38 h', R.a190);
  ok(JSON.stringify(R.b190) === JSON.stringify([190, 4.5, 3.38, 5, 5, 199.5, 207.88]), 'heures supp. + dimanche : le dimanche reste à part (pas de double majoration)', R.b190);
  ok(R.stats.heuresSupp === 4.5 && R.stats.heuresDimanche === 5 && R.stats.heuresTravaillees === 199.5, 'tableau de bord / synthèse RH : mêmes heures supp. (4,5 h) et dimanche (5 h)', R.stats);
  ok(R.resume.some(r => r[0] === 'Heures supp. (total)' && r[1] === '13,5 h') && R.resume.some(r => r[0] === 'Heures du dimanche (total)' && r[1] === '5 h'), 'résumé : totaux heures supp. et dimanche', R.resume);
  ok(JSON.stringify(R.sansBase) === JSON.stringify(['', '', '', '', 5, 199.5]) && R.sansBaseResume === 'non définie', 'base non définie : heures supp. et total à payer vides (rien d\'inventé), dimanche calculé', R.sansBase);

  // Correction d'un pointage passé (le dimanche 08) + historique
  const corr = await p.evaluate(() => {
    renderShell(); rrChoisir('paie'); rrDates('2026-11-01', '2026-11-30');
    rrCorrigerChamp('e2', '2026-11-08', 'out', '15:00');
    const a = getAttendance('2026-11-08').e2, D = rrDonnees('paie', '2026-11-01', '2026-11-30'), l = D.lignes.find(x => x[1] === 'Bechir Dimanche');
    return {out:a.out, hist:a.hist, h:l[D.matrice.debut + 7], dim:l[D.entetes.indexOf('Heures dimanche')], modale:(document.getElementById('rh-modal-zone') || {}).innerHTML || ''};
  });
  await p.waitForTimeout(200);
  const modale = await p.evaluate(() => (document.getElementById('rh-modal-zone') || {}).innerHTML || '');
  ok(corr.out === '15:00' && corr.h === 7 && corr.dim === 7, 'correction d\'un pointage passé : départ 15:00 → 7 h, rapport à jour', corr);
  ok(Array.isArray(corr.hist) && corr.hist.length === 1 && corr.hist[0].avant.out === '13:00' && corr.hist[0].par === 'Administrateur', 'historique : état d\'avant gardé (départ 13:00, auteur)', corr.hist);
  ok(/Historique des corrections/.test(modale) && /Dimanche : jour non travaillé/.test(modale), 'fenêtre de correction : message dimanche + historique');
  const effacer = await p.evaluate(() => { rrCorrigerEtat('e2', '2026-11-08', 'vide'); const a = getAttendance('2026-11-08').e2; const r = resolveDayStatus('e2', '2026-11-08');
    rrCorrigerEtat('e2', '2026-11-08', 'present'); rrCorrigerChamp('e2', '2026-11-08', 'in', '08:00'); rrCorrigerChamp('e2', '2026-11-08', 'out', '13:00'); rhCloseModal();
    return {hist:(a.hist || []).length, statut:a.status, src:r.source}; });
  ok(effacer.hist === 2 && !effacer.statut && effacer.src === null, 'pointage effacé : historique conservé, compté comme non pointé', effacer);

  // Écran
  await p.evaluate(() => { rrChoisir('paie'); rrDates('2026-11-01', '2026-11-30'); }); await p.waitForTimeout(300);
  const ecran = await p.evaluate(() => ({dimH: document.querySelectorAll('.rr-t th.rr-dimh').length, th: [...document.querySelectorAll('.rr-t thead th.rr-j')].slice(0, 2).map(t => t.innerText.replace(/\s+/g, ' ')),
    dimC: document.querySelectorAll('.rr-t td.rr-dimc').length, d: document.querySelectorAll('.rr-t td.rr-k-D').length, base: [...document.querySelectorAll('button')].some(x => /la base mensuelle/.test(x.textContent)),
    fondDim: getComputedStyle(document.querySelector('.rr-t th.rr-dimh')).backgroundColor, fondJour: getComputedStyle(document.querySelectorAll('.rr-t thead th.rr-j')[1]).backgroundColor}));
  ok(ecran.dimH === 5 && ecran.th[0] === 'Di 01' && ecran.fondDim !== ecran.fondJour, 'écran : 5 dimanches avec une couleur d\'en-tête distincte, jour + date', ecran);
  ok(ecran.dimC === 4 * 5 - 1 && ecran.d === 1, 'écran : cases du dimanche colorées, dimanche travaillé en « D »', ecran);
  ok(ecran.base, 'écran : bouton « Modifier la base mensuelle » (Admin)');
  const base = await p.evaluate(() => { rrBase('2026-11'); document.getElementById('rr-base-input').value = '200'; rrBaseEnregistrer('2026-11'); return getMonthlyBase('2026-11'); });
  ok(base === 200, 'base mensuelle réglée depuis le rapport (200 h)', base);
  await p.evaluate(() => setMonthlyBase('2026-11', 190));

  // Pointage du dimanche : pas de « Tous présents », rien de pointé automatiquement
  const ptg = await p.evaluate(() => {
    rhAttDate = '2026-11-22'; nav('rh-pointage');
    const bouton = [...document.querySelectorAll('button')].some(x => /Tous présents/.test(x.textContent)), avant = JSON.stringify(getAttendance('2026-11-22'));
    if(typeof markAllPresent === 'function') markAllPresent();
    const carte = rhPointageCard({id:'e2', e:getEmployees().e2, r:resolveDayStatus('e2', '2026-11-08')}, true);
    return {bouton, inchange: avant === JSON.stringify(getAttendance('2026-11-22')), texte: document.body.innerText.indexOf('Dimanche — jour non travaillé') >= 0, carte: /Dimanche : 5,00 h \(\+100 %\)/.test(carte)};
  });
  ok(!ptg.bouton && ptg.inchange && ptg.texte, 'pointage d\'un dimanche : pas de « Tous présents », rien de pointé automatiquement', ptg);
  ok(ptg.carte, 'carte de pointage : heures du dimanche affichées (+100 %)');
  const semaine = await p.evaluate(() => { rhAttDate = '2026-11-23'; nav('rh-pointage'); return [...document.querySelectorAll('button')].some(x => /Tous présents/.test(x.textContent)); });
  ok(semaine, 'pointage d\'un jour de semaine : « Tous présents » toujours là');

  // Excel : mêmes valeurs que le tableau
  const xl = await p.evaluate(async () => {
    const feuilles = [];
    const ws = (n) => { const cells = {}, cell = (r, c) => (cells[r + ':' + c] = cells[r + ':' + c] || {}); const w = {name:n, cells, getCell:(r, c) => cell(r, c), getRow:(r) => ({getCell:(c) => cell(r, c), height:0}), mergeCells(){}, columns:[], views:[], pageSetup:{}}; feuilles.push(w); return w; };
    window.ExcelJS = {Workbook: function(){ this.addWorksheet = ws; this.getWorksheet = (n) => feuilles.find(f => f.name === n); this.xlsx = {writeBuffer: async () => new ArrayBuffer(1)}; }};
    window.chargerBib = async () => {};
    await rrExcel('paie', '2026-11-01', '2026-11-30');
    const D = rrDonnees('paie', '2026-11-01', '2026-11-30'), f = feuilles[0], k = D.lignes.findIndex(l => l[1] === 'Bechir Dimanche');
    const lig = D.lignes[k].map((v, i) => { const c = f.cells[(5 + k) + ':' + (i + 1)]; return c ? c.value : undefined; });
    const ent = D.entetes.map((h, i) => f.cells['4:' + (i + 1)].value), dimEnt = f.cells['4:' + (D.matrice.debut + 1)].fill.fgColor.argb, lunEnt = f.cells['4:' + (D.matrice.debut + 2)].fill.fgColor.argb;
    const dimVide = f.cells[(5 + D.lignes.findIndex(l => l[1] === 'Amal Normal')) + ':' + (D.matrice.debut + 8)].fill.fgColor.argb;
    return {egal: JSON.stringify(lig.map(v => v == null ? '' : v)) === JSON.stringify(D.lignes[k]), ent: JSON.stringify(ent) === JSON.stringify(D.entetes), dimEnt, lunEnt, dimVide};
  });
  ok(xl.egal && xl.ent, 'Excel : mêmes en-têtes et mêmes valeurs que le tableau');
  ok(xl.dimEnt === 'FF6D28D9' && xl.lunEnt !== xl.dimEnt && xl.dimVide === 'FFF3EEFF', 'Excel : dimanches en couleur (en-tête et cases)', xl);

  // PDF
  const dl = p.waitForEvent('download', {timeout: 20000}).catch(() => null);
  await p.evaluate(() => rrPdf('paie', '2026-11-01', '2026-11-30')); const f = await dl;
  let pdf = ''; if (f) pdf = require('fs').readFileSync(await f.path()).toString('latin1');
  if (process.env.PDF_DEBUG && f) require('fs').copyFileSync(await f.path(), process.env.PDF_DEBUG);
  // (autoTable coupe les en-têtes étroits sur plusieurs lignes : « Di » / « 08 », « Majoration » / « dimanche »…)
  const nb = (re) => (pdf.match(re) || []).length;
  ok(!!f && nb(/\(Di\)/g) === 5 && nb(/\(Majoration\)/g) === 2 && nb(/\(Total\)/g) === 2 && /\(199\.5\)/.test(pdf) && /\(207\.88\)/.test(pdf), 'PDF : 5 dimanches nommés, colonnes de majoration et mêmes totaux (199,5 h effectuées, 207,88 h à payer)', {f:!!f, di:nb(/\(Di\)/g), maj:nb(/\(Majoration\)/g), tot:nb(/\(Total\)/g)});
  ok(err.length === 0, 'aucune erreur JavaScript', err.slice(0, 5));
  await b.close(); s.close(); process.exit(echecs ? 1 : 0);
})();
