#!/usr/bin/env node
// Suivi PERCKO, onglet Exports : export libre sur plusieurs commandes, cartons, validation, documents (données d'essai, sans base).
// Lancement (dans tests/) : npm run exports
'use strict';
const {chromium} = require('playwright'); const serveur = require(__dirname + '/serveur.js');
(async () => {
  const s = serveur.demarrer(8790), b = await chromium.launch(), ctx = await b.newContext({viewport: {width: 412, height: 900}, isMobile: true, hasTouch: true});
  const p = await ctx.newPage(); const err = []; p.on('pageerror', e => err.push(e.message)); p.on('dialog', d => d.accept());
  await p.addInitScript(() => { window.print = () => {}; });
  await p.goto('http://localhost:8790/suivi-commandes.html'); await p.waitForFunction(() => typeof S === 'object' && typeof vExports === 'function');
  // deux commandes : PKA (ancienne) et PKB ; NEOLYS et ALLOGA (limité à sa commande)
  await p.evaluate(() => {
    const L = (id, lot, cl, lib, sz, q) => ({id, lot, year:2026, client:cl, model:'M', lib, size:sz, qty:q, cc:0});
    S.lines.push(L('A_S', 'PK202610', 'NEOLYS', 'LYNE PRO homme gris', 'S', 20), L('A_M', 'PK202610', 'NEOLYS', 'LYNE PRO homme gris', 'M', 10),
                 L('B_S', 'PK202611', 'NEOLYS', 'LYNE PRO homme gris', 'S', 30), L('B_M', 'PK202611', 'NEOLYS', 'LYNE PRO homme gris', 'M', 30),
                 L('B_G', 'PK202611', 'NEOLYS', 'Gilet homme noir', 'L', 12), L('B_AL', 'PK202611', 'ALLOGA', 'PHARMA_HOMME COL V NOIR', 'M', 60));
    const ret = {A_S: 8, A_M: 10, B_S: 30, B_M: 25, B_G: 12, B_AL: 64};
    Object.keys(ret).forEach((id, i) => ['cp', 'gadh', 'asm', 'ret', 'conf'].forEach((st, k) => S.moves.push({id:'M' + i + k, date:'2026-11-01', lineId:id, stage:st, qty:ret[id], nc:0, note:''})));
    S.lots.PK202610 = {ready:true}; S.lots.PK202611 = {ready:true};
    ui.tab = 'exp'; ui.xp = null; render();
  });
  const r = [];
  const etat = () => p.evaluate(() => JSON.parse(JSON.stringify({ex: S.exports, mv: S.moves.filter(m => m.ct)})));
  r.push(['onglet Exports présent', await p.locator('#tabs button', {hasText: 'Exports'}).count() === 1]);
  // 1. nouvel export NEOLYS
  await p.click('text=+ Nouvel export'); await p.waitForTimeout(200);
  await p.fill('.xp-form input[type=date]', '2026-11-07');
  r.push(['destinataire prérempli selon la nature', /NEOLYS/.test(await p.inputValue('.xp-form textarea'))]);
  await p.click('text=Créer l\'export et ajouter les cartons'); await p.waitForTimeout(300);
  let E = (await etat()).ex;
  r.push(['export créé (N°1, NEOLYS, en cours)', E.length === 1 && E[0].n === 1 && E[0].cl === 'NEOLYS' && E[0].st === 'cours' && E[0].d === '2026-11-07']);
  r.push(['éditeur du carton N°1 ouvert', /Carton N°1/.test(await p.locator('#view').textContent())]);
  // 2. carton en tableau : commande PK202610, modèles de la commande en lignes, tailles en colonnes
  const cell = (lib, sz) => p.locator('.xp-mx input[title^="' + String(lib).toUpperCase() + ' · ' + sz + ' "]');
  r.push(['bandeau : carton en cours toujours affiché', /Carton N°1/.test(await p.locator('.xp-sticky').textContent()) && /carton 1 sur 1/.test(await p.locator('.xp-sticky').textContent())]);
  r.push(['commandes enregistrées proposées', await p.locator('.xp-cmd .sx-chip').count() === 2]);
  await p.locator('.xp-cmd .sx-chip', {hasText: 'PK202610'}).click(); await p.waitForTimeout(150);
  r.push(['tableau : les modèles de la commande (+ exosquelettes et brassières, toujours proposés)', await p.evaluate(() => [...document.querySelectorAll('.xp-mx tbody tr')].filter(tr => !/exosquelette|brassi/i.test(tr.textContent)).length) === 1 && await cell('Lyne Pro Homme Gris', 'S').count() === 1 && await p.locator('text=Afficher tous les modèles').count() === 1]);
  r.push(['quantité de la commande restant à emballer en gris dans la case', await cell('Lyne Pro Homme Gris', 'S').getAttribute('placeholder') === '20']);
  const lim = await p.evaluate(() => cutQty(20, 'M'));
  await cell('Lyne Pro Homme Gris', 'S').fill(String(lim + 1));
  r.push(['au-delà de la quantité prévue à la coupe : case rouge', await cell('Lyne Pro Homme Gris', 'S').getAttribute('class') === 'trop']);
  await cell('Lyne Pro Homme Gris', 'S').fill(String(lim));
  r.push(['jusqu\'à la quantité à couper : pas de rouge', await cell('Lyne Pro Homme Gris', 'S').getAttribute('class') === 'plein']);
  await cell('Lyne Pro Homme Gris', 'S').fill('12'); await cell('Lyne Pro Homme Gris', 'M').fill('5');
  r.push(['saisie libre, total à jour', (await p.locator('.xp-sticky .xp-tot').textContent()) === '17']);
  await p.click('text=Afficher tous les modèles'); await p.waitForTimeout(150);
  r.push(['tous les modèles du catalogue sur demande', await p.locator('.xp-mx tbody tr').count() >= 5 && await cell('Lyne Pro Homme Gris', 'S').inputValue() === '12']);
  // 3. commande pas encore enregistrée
  await p.fill('input[placeholder^="Autre N°"]', 'pk202612'); await p.click('.xp-cmd button:has-text("OK")'); await p.waitForTimeout(150);
  r.push(['N° de lot libre accepté', await p.locator('.xp-cmd .sx-chip', {hasText: 'PK202612-1 (non enregistrée)'}).count() === 1 && /contient aussi 17 pièce/.test(await p.locator('#view').textContent())]);
  await cell('Gilet Homme Noir', 'L').fill('7');
  r.push(['total du carton (deux commandes)', (await p.locator('.xp-sticky .xp-tot').textContent()) === '24']);
  r.push(['poids automatique : 12 kg (moins de 90 pièces)', await p.inputValue('.xp-cedit .xp-kg') === '12']);
  r.push(['bouton de validation dans le bandeau, nombre de pièces en direct', (await p.locator('.xp-sticky button.xp-valh').textContent()) === '✔ Valider · 24 pc' && !(await p.locator('.xp-sticky button.xp-valh').isDisabled())]);
  await p.locator('.xp-sticky button.xp-valh2').click(); await p.waitForTimeout(300);
  ({ex: E} = await etat()); let c1 = E[0].cartons[0];
  const q = (c, id, lot, lib, sz) => c.it.filter(x => (id ? x[0] === id : (!x[0] && x[2] === lot && x[3] === lib && x[4] === sz))).reduce((a, x) => a + x[1], 0);
  r.push(['pièces rattachées à leur commande, ou libres', q(c1, 'A_S') === 12 && q(c1, 'A_M') === 5 && q(c1, null, 'PK202612-1', 'Gilet homme noir', 'L') === 7]);
  let mv = (await etat()).mv;
  r.push(['carton : seules les pièces des commandes enregistrées vont au suivi', mv.filter(m => m.ct === c1.id && m.stage === 'emb').reduce((a, m) => a + m.qty, 0) === 17]);
  r.push(['carton suivant ouvert (N°2, même commande)', /Carton N°2/.test(await p.locator('.xp-sticky').textContent()) && await p.locator('.xp-cmd .sx-chip.on', {hasText: 'PK202612-1'}).count() === 1]);
  r.push(['carton vide : validation du bandeau grisée', await p.locator('.xp-sticky button.xp-valh').isDisabled()]);
  await cell('Gilet Homme Noir', 'L').fill('7');
  await p.locator('.xp-cmd .sx-chip', {hasText: /^PK202610$/}).click(); await p.waitForTimeout(150);
  await cell('Lyne Pro Homme Gris', 'M').fill('5');
  await p.click('text=✔ Valider le carton N°2'); await p.waitForTimeout(300);
  ({ex: E} = await etat()); const c2 = E[0].cartons[1];
  r.push(['carton N°2 enregistré', E[0].cartons.length === 2 && q(c2, 'A_M') === 5 && q(c2, null, 'PK202612-1', 'Gilet homme noir', 'L') === 7 && !q(c2, 'A_S')]);
  // modifier un carton : le tableau montre ce qui est déjà dedans
  // 21/11/2026 : cartons repliés par défaut derrière un lien ; on les affiche pour la suite du test
  { const rep = await p.evaluate(() => { const a = document.querySelector('[data-xp-cartons]'), l = document.querySelector('.xp-cartons'); return !!a && /Afficher les/.test(a.textContent) && l && l.style.display === 'none'; });
    console.log((rep ? 'ok   ' : 'ÉCHEC ') + 'cartons repliés par défaut, lien « Afficher les … cartons »'); if (!rep) process.exitCode = 1;
    await p.click('[data-xp-cartons]'); await p.waitForTimeout(200);
    const vu = await p.evaluate(() => document.querySelector('.xp-cartons').style.display !== 'none' && /Masquer/.test(document.querySelector('[data-xp-cartons]').textContent));
    console.log((vu ? 'ok   ' : 'ÉCHEC ') + 'le lien affiche la liste des cartons'); if (!vu) process.exitCode = 1; }
  await p.evaluate(() => { ui.xpCartons = new Proxy({}, {get: () => true, set: () => true}); render(); }); await p.waitForTimeout(150);
  await p.locator('.xp-carton', {hasText: 'Carton N°1'}).locator('text=Modifier').click(); await p.waitForTimeout(200);
  r.push(['modifier : quantités déjà mises affichées', /Carton N°1/.test(await p.locator('.xp-sticky').textContent()) && await p.locator('.xp-cmd .sx-chip.on').count() === 1]);
  r.push(['modifier : tableau prérempli', await cell('Lyne Pro Homme Gris', 'S').inputValue() === '12' && await cell('Lyne Pro Homme Gris', 'M').inputValue() === '5']);
  await p.click('text=Annuler'); await p.waitForTimeout(200);
  // poids et commentaire d'un carton, modifiables sur la fiche de l'export
  r.push(['poids auto : 90 pièces = 18 kg, sinon 12 kg', await p.evaluate(() => pkExports.poidsAuto(90) === 18 && pkExports.poidsAuto(24) === 12 && S.exports[0].cartons[0].kg === null && pkExports.poidsDe(S.exports[0], S.exports[0].cartons[0]) === 12)]);
  await p.locator('.xp-carton', {hasText: 'Carton N°1'}).locator('.xp-kg').fill('15'); await p.keyboard.press('Tab'); await p.waitForTimeout(250);
  await p.locator('.xp-carton', {hasText: 'Carton N°1'}).locator('.xp-cin').fill('Carton renforcé'); await p.keyboard.press('Tab'); await p.waitForTimeout(250);
  ({ex: E} = await etat());
  r.push(['poids et commentaire du carton modifiés', E[0].cartons[0].kg === 15 && E[0].cartons[0].com === 'Carton renforcé' && /27 kg/.test(await p.locator('.xp-kpi').textContent())]);
  // toutes les informations de l'export modifiables (N°, commentaire…)
  const infos = async (n, com) => { await p.click('text=✏️ Modifier les informations'); await p.waitForTimeout(150); await p.fill('.xp-form input[type=number]', n); await p.locator('.xp-form textarea').nth(1).fill(com); await p.click('text=✔ Enregistrer'); await p.waitForTimeout(250); };
  await infos('5', 'Transporteur DHL');
  ({ex: E, mv} = await etat());
  r.push(['informations modifiées (N°, commentaire), suivi à jour', E[0].n === 5 && E[0].com === 'Transporteur DHL' && mv.every(m => /N°5/.test(m.note)) && /Transporteur DHL/.test(await p.locator('#view').textContent())]);
  await infos('1', 'Transporteur DHL');
  // 5. les cartons de l'export comptent dans le reste à emballer de la commande
  r.push(['reste à emballer de la commande à jour', await p.evaluate(() => dispoRetour('PK202610', 'A_S', null) === 0 && dispoRetour('PK202610', 'A_M', null) === 0)]);
  // 6. documents
  const html = await p.evaluate(() => { const e = S.exports[0], c = pkExports.colisExport(e); return {col: pkExports.colisageHtml(e, c), tot: pkExports.totalHtml(e, c), D: pkExports.totalDonneesExport(e, c)}; });
  const tc = await p.evaluate(() => { const e = S.exports[0], c = pkExports.colisExport(e), multi = c.find(x => new Set(x.items.map(i => i.lib + '|' + i.lot)).size > 1);
    if (!multi) return {ok: false, raison: 'aucun carton à plusieurs lignes'};
    const g = pkExports.colisageGridX(e, c), last = g.cols.length - 1, row = g.rows.findIndex(rw => rw && rw.cells && rw.cells[0] && String(rw.cells[0].v) === String(multi.n) && rw.cells[2] && rw.cells[2].v);
    const m = g.merges.find(x => x[0] === row && x[1] === last && x[3] === last), h = pkExports.colisageHtml(e, c);
    return {ok: row >= 0 && g.rows[row].cells[last].v === multi.q && !!m && m[2] > row, html: new RegExp('<td rowspan="\\d+"><b>' + multi.q + '</b></td>').test(h)}; });
  r.push(['colisage : total par carton (une case pour tout le carton, écran/PDF/Excel et HTML)', tc.ok && tc.html]);
  // code de la page : depuis le 15/12/2026, dans des fichiers à part (suivi-cmd/*.js) et non plus dans la page
  const fe = await p.evaluate(async () => { const st = [...document.querySelectorAll('style')].map(x => x.textContent).join(''); let code = document.documentElement.innerHTML;
    for (const sc of document.querySelectorAll('script[src*="suivi-cmd/"]')) code += await (await fetch(sc.src)).text();
    return /\.etq-dest\{flex:0 1 auto;margin-left:auto/.test(st) || /etq-dest\{flex:0 1 auto;margin-left:auto/.test(code); });
  r.push(['fiches cartons : destinataire calé à droite', fe]);
  r.push(['colisage : commande de chaque ligne', /PK202610/.test(html.col) && /PK202612-1/.test(html.col) && /Date d'export : le 07\/11\/2026/.test(html.col)]);
  const gt = await p.evaluate(() => { const e = S.exports[0], c = pkExports.colisExport(e), tot = (g) => { const r = g.rows[g.rows.length - 1]; return [r.cells[0].v, r.cells[3].v]; };
    const gA = pkExports.totalCommandeGrid(e, c, 'PK202610'), head = gA.rows[3].cells.map(x => x.v).join('|'), lyneS = gA.rows.find(r => r.cells[1] && r.cells[1].v === 'LYNE PRO homme gris' && r.cells[2].v === 'S');
    return {head, A: tot(gA), B: tot(pkExports.totalCommandeGrid(e, c, 'PK202612-1')), tout: tot(pkExports.totalCommandeGrid(e, c, null)), lot: gA.rows[1].cells[3].v, lyneS: lyneS && lyneS.cells[3].v, nRefs: gA.rows.length, vides: gA.rows.slice(4, -1).filter(r => !(r.cells[3].v > 0)).length}; });
  r.push(['liste total au format de la commande', gt.head === 'Model|LIBELLE|Taille|Quantité|Total' && gt.lot === 'PK202610' && gt.lyneS === 12]);
  r.push(['liste total : seulement les modèles et tailles avec quantité', gt.nRefs === 7 && gt.vides === 0]);
  r.push(['liste total : une par commande, ou sans lot', gt.A[1] === 22 && gt.B[1] === 14 && gt.tout[1] === 36 && /PK202610/.test(html.tot) && /PK202612-1/.test(html.tot)]);
  const rc = await p.evaluate(() => { const e = S.exports[0], c = pkExports.colisExport(e), v = (g, r) => g.rows[r].cells.map(x => x ? x.v : '');
    const g = pkExports.recapTotalGrid(e, c, false), gs = pkExports.recapTotalGrid(e, c, true), iT = g.rows.findIndex(r => r.cells[0] && r.cells[0].v === 'TOTAL'), iS = gs.rows.findIndex(r => r.cells[0] && r.cells[0].v === 'TOTAL');
    return {cl: e.cl, lots: v(g, 2).join('|'), head: v(g, 3).join('|'), tot: v(g, iT).slice(2).join('|'), ct: v(g, iT + 1).slice(2).join('|'), f: g.rows[iT].cells[4].f, headS: v(gs, 3).join('|'), totS: gs.rows[iS].cells[3].v,
      noms: pkExports.feuillesDoc(e, 'total').map(x => x.name).join('|'), html: !/Récapitulatif/.test(pkExports.totalHtml(e, c)) && /TOTAL/.test(pkExports.totalHtml(e, c, true))}; });
  r.push(['liste total : récapitulatif par commande et destination, et total', rc.lots === '||PK202610|PK202612-1|' && rc.head === 'Model|LIBELLE|' + rc.cl + '|' + rc.cl + '|TOTAL' && rc.tot === '22|14|36' && rc.ct === '2|2|2' && /^SUM\(C\d+:D\d+\)$/.test(rc.f) || JSON.stringify(rc)]);
  r.push(['récapitulatif sans lot (une colonne par destination)', rc.headS === 'Model|LIBELLE|' + rc.cl + '|TOTAL' && rc.totS === 36 || JSON.stringify(rc)]);
  r.push(['liste total de l\'export seule (le récapitulatif du jour est un document à part), imprimée, en PDF et en Excel', rc.html && rc.noms === 'Liste total']);
  const etA = html.D.etat.find(x => x.lot === 'PK202610');
  const ec = await p.evaluate(() => { const e = S.exports[0], g = pkExports.etatCommandeGrid(e, 'PK202610'), v = (r) => g.rows[r].cells.map(x => x ? x.v : '');
    const iS = g.rows.findIndex(r => r.cells[2] && r.cells[2].v === 'S'), iT = g.rows.length - 1;
    return {t0: v(0).join('|'), t1: v(1).join('|'), head: v(2).join('|'), s: v(iS).slice(1).join('|'), tot: v(iT).slice(3).join('|'), f: g.rows[iS].cells[g.rows[2].cells.map(x => x ? x.v : '').lastIndexOf('Reste')].f, gB: pkExports.etatCommandeGrid(e, 'PK202612-1'), noms: pkExports.feuillesDoc(e, 'etat').map(x => x.name).join('|')}; });
  r.push(['état des commandes au format de la commande', /^Commande: (NOVEMBRE|OCTOBRE)\|\|LOT\|ANNEE/.test(ec.t0) && /\|PK202610\|2026\|/.test(ec.t1) && ec.head === 'Model|LIBELLE|Taille|NEOLYS|Total|Total|Export prévu le 07/11\nNEOLYS|Total\nexporté|Reste' || ec.head]);   /* Statut, Emballés et clients sans quantité (ALLOGA, FLÉCHÉS, VESTIAIRES) : masqués */
    r.push(['état : quantités, exporté, reste (formule)', ec.s === 'LYNE PRO homme gris|S|20|20|30|12|12|8' && ec.tot === '30|30|30|22|22|8' && /^MAX\(0,E\d+-H\d+\)$/.test(ec.f) || JSON.stringify([ec.s, ec.tot, ec.f])]);
  const sur = await p.evaluate(() => { S.lines.push({id:'Z1', lot:'PKZ', year:2026, client:'NEOLYS', model:'M', lib:'LYNE PRO homme gris', size:'S', qty:50, cc:0}, {id:'Z2', lot:'PKZ', year:2026, client:'NEOLYS', model:'M', lib:'LYNE PRO homme gris', size:'M', qty:100, cc:0});
    ['cp','gadh','asm','ret','conf','ctl','emb'].forEach((st, k) => S.moves.push({id:'MZ' + k, date:'2026-11-02', lineId:'Z1', stage:st, qty:55, nc:0, note:''}));
    const g = pkExports.etatCommandeGrid(null, 'PKZ'), h = g.rows[2].cells.map(x => x ? x.v : ''), iR = h.lastIndexOf('Reste'), rs = g.rows.slice(3, -1).map(x => x.cells[iR].v), t = g.rows[g.rows.length - 1].cells[iR];
    S.lines = S.lines.filter(l => l.lot !== 'PKZ'); S.moves = S.moves.filter(m => !/^MZ/.test(m.id)); return {rs: rs.join('|'), t: t.v, f: t.f}; });
  r.push(['reste jamais négatif ; TOTAL = somme des restes des lignes', sur.rs === '0|100' && sur.t === 100 && /^SUM\(/.test(sur.f)]);
  r.push(['état : une page par commande',ec.noms === 'Etat PK202610|Etat PK202612-1']);
  r.push(['état des commandes (commandé, cet export, reste)', etA && etA.T.cde === 30 && etA.T.ce === 22 && etA.T.reste === 8]);
  const doc = (d, b) => p.locator('.xp-doc[data-doc="' + d + '"]').locator('button', {hasText: b});
  r.push(['chaque document à part : imprimer, PDF, Excel', await p.locator('.xp-doc').count() === 7 && await doc('recap', 'PDF').count() === 1 && await doc('total', 'PDF').count() === 1 && await doc('colis', 'Excel').count() === 1 && await p.locator('text=Tout en PDF').count() === 0]);
  await doc('total', 'Excel').click(); await p.waitForTimeout(300);
  r.push(['liste total en Excel', /Fichier prêt : Liste_total_Export1_NEOLYS_20261107\.xlsx/.test(await p.locator('#toast').textContent())]);
  const sl = await p.evaluate(() => { const e = S.exports[0], c = pkExports.colisExport(e); return {col: pkExports.colisageHtml(e, c, true), tot: pkExports.totalHtml(e, c, true), g: pkExports.totalGridX(e, c, true)}; });
  r.push(['liste de colisage sans lot', !/PK2026/.test(sl.col) && /PERCKO/.test(sl.col) && /Total t-shirt pour export/.test(sl.col)]);
  r.push(['liste total sans lot (un seul total)', /PK202610 \+ PK202612-1/.test(sl.tot) && />36</.test(sl.tot)]);
  const pdf = await p.evaluate(() => { const out = {}; const sv = window.saveFile; window.saveFile = (n, d) => { out[n] = Array.from(d).map(c => String.fromCharCode(c)).join(''); };
    ['fiches', 'colis', 'total', 'etat'].forEach(q => pkExports.pdfDoc(S.exports[0], q)); window.saveFile = sv; return Object.keys(out).map(n => ({n, ok: out[n].startsWith('%PDF-1.4'), logo: /\/Subtype \/Image/.test(out[n]) && /DCTDecode/.test(out[n])})); });
  r.push(['PDF de chaque document (fiches avec logo)', pdf.length === 4 && pdf.every(x => x.ok) && pdf.find(x => x.n === 'Fiches_cartons_Export1_NEOLYS_20261107.pdf').logo && !!pdf.find(x => x.n === 'Liste_total_Export1_NEOLYS_20261107.pdf')]);
  await p.click('text=Sans lot'); await p.waitForTimeout(150);
  r.push(['choix « sans lot » pour les documents', /Cet export/.test(await p.locator('.xp-doc[data-doc="total"]').textContent()) && !/une colonne par commande/.test(await p.locator('.xp-doc[data-doc="total"]').textContent()) && await p.locator('.xp-doc[data-doc="etat"]').count() === 0]);
  await p.click('text=Avec les lots (par commande)'); await p.waitForTimeout(150);
  await doc('total', 'Imprimer').click(); await p.waitForTimeout(300);
  r.push(['impression de la liste total seule', await p.evaluate(() => { const z = document.getElementById('pk-doc-zone'); return !!z && /LIBELLE/.test(z.innerHTML) && /PK202612-1/.test(z.innerHTML) && !/CARTON N°2/.test(z.innerHTML); })]);
  if (await p.locator('#pk-apercu').count()) await p.click('#pk-apercu [data-ap="Fermer"]');
  await doc('fiches', 'Imprimer').click(); await p.waitForTimeout(300);
  r.push(['impression des fiches cartons', await p.evaluate(() => { const z = document.getElementById('pk-doc-zone'); return !!z && /CARTON N°2/.test(z.innerHTML); })]);
  if (await p.locator('#pk-apercu').count()) await p.click('#pk-apercu [data-ap="Fermer"]');
  // 7. validation : pièces expédiées, affectées à leurs commandes
  await p.click('text=✔ Valider l\'export (Fini)'); await p.waitForTimeout(200);
  await p.click('text=✔ Oui, valider (pièces expédiées)'); await p.waitForTimeout(300);
  ({ex: E, mv} = await etat());
  const exp = (id) => mv.filter(m => m.ct === E[0].id && m.stage === 'exp' && m.lineId === id).reduce((a, m) => a + m.qty, 0);
  r.push(['export validé : FINI', E[0].st === 'fini']);
  r.push(['pièces expédiées sur leurs commandes', exp('A_S') === 12 && exp('A_M') === 10 && mv.filter(m => m.stage === 'exp').length === 3]);
  r.push(['export validé : ouvert dans l\'Archive avec ses détails', await p.evaluate(() => ui.tab === 'arch' && ui.amodeX === 'exp') && /Export validé \(archivé\)/.test(await p.locator('#view').textContent()) && await p.locator('.xp-carton').count() === 2 && await p.locator('.xp-doc').count() === 7]);
  await p.evaluate(() => { ui.tab = 'exp'; ui.xp = {}; render(); }); await p.waitForTimeout(150);
  r.push(['Exports : seulement les exports en cours', await p.locator('.xp-li').count() === 0 && /1 export\(s\) validé/.test(await p.locator('#view').textContent())]);
  await p.click('text=Voir les exports expédiés'); await p.waitForTimeout(150);
  r.push(['Archive : liste des exports expédiés', await p.evaluate(() => ui.tab === 'arch') && await p.locator('.xp-li.fini').count() === 1]);
  await p.locator('.xp-li.fini').click(); await p.waitForTimeout(150);
  const ec2 = await p.evaluate(() => pkExports.etatCommandeGrid(null, 'PK202610').rows[2].cells.map(x => x ? x.v : '').join('|'));
  r.push(['état de commande (tout le lot) depuis le suivi', ec2 === 'Model|LIBELLE|Taille|NEOLYS|Total|Total|Exporté 07/11\nNEOLYS|Total\nexporté|Reste' || ec2]);
  // colonne « Total exporté » par taille (22/12/2026) : expédié hors export + exports, reste = total − total exporté
  const tx = await p.evaluate(() => { const l = S.lines.find(x => x.lot === 'PK202610' && x.size === 'S'); S.moves.push({id:'MTX', date:'2026-11-03', lineId:l.id, stage:'exp', qty:3, nc:0, note:''});
    const g = pkExports.etatCommandeGrid(null, 'PK202610'), h = g.rows[2].cells.map(x => x ? x.v : ''), iX = h.indexOf('Total\nexporté'), iR = h.lastIndexOf('Reste'), iS = g.rows.findIndex(r => r.cells[2] && r.cells[2].v === 'S'), cols = h.map((v, i) => /^(Exporté|Expédié)/.test(v) ? i : -1).filter(i => i >= 0);
    const lig = g.rows[iS].cells, somme = cols.reduce((a, i) => a + (+lig[i].v || 0), 0), T = g.rows[g.rows.length - 1].cells;
    S.moves = S.moves.filter(m => m.id !== 'MTX');
    return {iX, avantReste: iX === iR - 1, v: lig[iX].v, somme, f: lig[iX].f, fR: lig[iR].f, tot: T[iX].v, totExp: cols.reduce((a, i) => a + (+T[i].v || 0), 0), nb: cols.length}; });
  r.push(['état de commande : colonne « Total exporté » par taille (expédié + exports), avant le reste', tx.nb === 2 && tx.avantReste && tx.v === tx.somme && tx.v === 15 && /^SUM\(G\d+:H\d+\)$/.test(tx.f) && /^MAX\(0,E\d+-I\d+\)$/.test(tx.fR) && tx.tot === tx.totExp || JSON.stringify(tx)]);
  const ec3 = await p.evaluate(() => { S.lots.PK202610.statuts = {'LYNE PRO homme gris':'En contrôle'}; const g = pkExports.etatCommandeGrid(null, 'PK202610'); delete S.lots.PK202610.statuts; return g.rows[2].cells.map(x => x ? x.v : '').join('|'); });
  r.push(['état de commande : colonne Statut affichée dès qu\'un statut est saisi', /\|Total\|Statut\|Exporté 07\/11\nNEOLYS\|Total\nexporté\|Reste$/.test(ec3) || ec3]);
  await p.evaluate(() => { ui.tab = 'suivi'; ui.lot = 'PK202610'; ui.smode = 'q'; render(); }); await p.waitForTimeout(150);
  r.push(['boutons « État de commande » dans le suivi', await p.locator('.xp-etat').count() === 1 && await p.locator('.xp-etat button', {hasText: 'PDF'}).count() === 1]);
  await p.evaluate(() => { ui.tab = 'arch'; ui.amodeX = 'exp'; ui.xpa = {id: S.exports[0].id}; render(); }); await p.waitForTimeout(150);
  // la commande PK202612-1 est enregistrée ensuite : rattachement
  await p.evaluate(() => { S.lines.push({id:'C_G', lot:'PK202612-1', year:2026, client:'NEOLYS', model:'M', lib:'Gilet homme noir', size:'L', qty:20, cc:0}); ['cp','gadh','asm','ret','conf'].forEach((st, k) => S.moves.push({id:'MC' + k, date:'2026-11-02', lineId:'C_G', stage:st, qty:20, nc:0, note:''})); render(); });
  r.push(['commande enregistrée ensuite : rattachement proposé', await p.locator('text=Rattacher aux commandes').count() === 1]);
  await p.click('text=Rattacher aux commandes'); await p.waitForTimeout(300);
  ({ex: E, mv} = await etat());
  r.push(['pièces rattachées : emballées et expédiées sur la commande', E[0].cartons.every(c => c.it.every(x => x[0])) && exp('C_G') === 14 && mv.filter(m => m.lineId === 'C_G' && m.stage === 'emb').reduce((a, m) => a + m.qty, 0) === 14]);
  r.push(['export fini : cartons non modifiables', await p.locator('text=+ Ajouter un carton').count() === 0]);
  // 8. sauvegarde : l'export est enregistré et relu
  const rt = await p.evaluate(() => { const d = desiredDocs(); const avant = JSON.stringify(S.exports); applyDocs(d); return {doc: !!d.exports, same: JSON.stringify(S.exports) === avant, mv: S.moves.filter(m => m.ct).length}; });
  r.push(['export enregistré et relu à l\'identique', rt.doc && rt.same && rt.mv === mv.length]);
  // 9. rouvrir puis supprimer : plus rien d'expédié ni d'emballé
  await p.evaluate(() => { ui.xp = {id: S.exports[0].id}; render(); });
  await p.click('text=Rouvrir l\'export'); await p.waitForTimeout(300);
  ({ex: E, mv} = await etat());
  r.push(['export rouvert : expédition annulée, retour dans « Exports en cours »', E[0].st === 'cours' && !mv.some(m => m.stage === 'exp') && await p.evaluate(() => ui.tab === 'exp')]);
  r.push(['état de commande : export en cours compté dans « Emballés, prêts à expédier » (pas de colonne à part)', await p.evaluate(() => { const h = pkExports.etatCommandeGrid(null, 'PK202610').rows[2].cells.map(x => x ? x.v : ''); return h.indexOf('Emballés,\nprêts à expédier\nle 07/11') > 0 && !h.some(v => /^Prêt à expédier le|^En cours/.test(String(v))); })]);
  await p.click('text=✔ Valider l\'export (Fini)'); await p.waitForTimeout(200);
  await p.click('text=✔ Oui, valider (pièces expédiées)'); await p.waitForTimeout(300);
  await p.click('text=Supprimer l\'export'); await p.waitForTimeout(300);
  ({ex: E, mv} = await etat());
  r.push(['export validé supprimé : plus rien d\'expédié ni d\'emballé', E.length === 0 && mv.length === 0]);
  r.push(['commande modifiable à toute étape (taille déjà traitée mise à 0)', await p.evaluate(() => { try { setLine('PK202611', 2026, 'NEOLYS', 'LYNE PRO homme gris', 'S', 0); } catch (e) { return false; } const l = lineById('B_S'); return !!l && l.qty === 0; })]);
  // 10. ALLOGA : une seule taille, limité à la commande
  const al = await p.evaluate(() => { const e = {id:'X2', n:2, d:'2026-11-08', cl:'ALLOGA', nat:'ALLOGA', dest:null, st:'cours', dv:'', cartons:[]}; S.exports.push(e); const l = lineById('B_AL'); return pkExports.dispoLigne(l, 'ALLOGA', null); });
  r.push(['ALLOGA : disponible indiqué (60 sur 64 revenues)', al === 60]);
  // 11. FLÉCHÉS / VESTIAIRES : des produits, pas des clients ; le client se choisit à la création des cartons (nature de l'export)
  await p.evaluate(() => { S.lines.push({id:'B_F', lot:'PK202611', year:2026, client:'FLÉCHÉS', model:'M', lib:'PHARMA_HOMME COL V NOIR', size:'S', qty:40, cc:0});
    ['cp','gadh','asm','ret','conf'].forEach((st, k) => S.moves.push({id:'MF' + k, date:'2026-11-02', lineId:'B_F', stage:st, qty:40, nc:0, note:''}));
    ui.tab = 'exp'; ui.xp = {nouveau:true}; render(); });
  const natures = await p.locator('.xp-form .seg button').allTextContents();
  r.push(['FLÉCHÉS : jamais une nature d\'export (seulement les clients)', natures.includes('NEOLYS') && natures.includes('ALLOGA') && !natures.some(t => /FLÉCHÉS|VESTIAIRES/.test(t))]);
  r.push(['FLÉCHÉS : disponible pour un export NEOLYS ou ALLOGA', await p.evaluate(() => pkExports.dispoLigne(lineById('B_F'), 'NEOLYS', null) === 40 && pkExports.dispoLigne(lineById('B_F'), 'ALLOGA', null) === 40)]);
  await p.evaluate(() => { S.exports.push({id:'X3', n:3, d:'2026-11-09', cl:'NEOLYS', nat:'NEOLYS', dest:null, st:'cours', dv:'', cartons:[]}); ui.xp = {id:'X3', carton:{nouveau:true}}; render(); });
  await p.locator('.xp-cmd .sx-chip', {hasText: /PK202611$/}).click(); await p.waitForTimeout(150);
  const cf = p.locator('.xp-mx input[data-sp="FLÉCHÉS"][title^="PHARMA HOMME COL V NOIR · FLÉCHÉS · S "]');
  r.push(['carton : ligne « FLÉCHÉS » à part, sous son modèle', await cf.count() === 1 && await p.locator('.xp-mx tr.sp .xp-tag.sp', {hasText: 'FLÉCHÉS'}).count() === 1 && await cf.getAttribute('placeholder') === '40']);
  await cf.fill('10'); await cell('Lyne Pro Homme Gris', 'S').fill('5');
  await p.click('text=✔ Valider le carton N°1'); await p.waitForTimeout(300);
  const x3 = await p.evaluate(() => JSON.parse(JSON.stringify(S.exports.find(e => e.id === 'X3'))));
  const itF = x3.cartons[0].it.find(x => x[0] === 'B_F');
  r.push(['carton : pièces FLÉCHÉS sur leur ligne, pour NEOLYS', !!itF && itF[1] === 10 && itF[5] === 'FLÉCHÉS' && await p.evaluate(() => S.moves.filter(m => m.lineId === 'B_F' && m.stage === 'emb').reduce((a, m) => a + m.qty, 0) === 10)]);
  r.push(['fiche de l\'export : étiquette FLÉCHÉS, pas « surplus »', await p.locator('.xp-carton .xp-tag.sp', {hasText: 'FLÉCHÉS'}).count() === 1 && !/surplus FLÉCHÉS/.test(await p.locator('#view').textContent())]);
  const fd = await p.evaluate(() => { const e = S.exports.find(x => x.id === 'X3'), c = pkExports.colisExport(e), it = c[0].items.find(x => x.sp === 'FLÉCHÉS');
    const g = pkExports.totalCommandeGrid(e, c, 'PK202611'), rf = g.rows.find(r => r.cells[1] && r.cells[1].v === 'PHARMA_HOMME COL V NOIR · FLÉCHÉS');
    const et = pkExports.etatCommandeGrid(null, 'PK202611'), head = et.rows[2].cells.map(x => x ? x.v : ''), iF = head.indexOf('FLÉCHÉS'), iX = head.indexOf('Emballés,\nprêts à expédier\nle 09/11');
    const rs = et.rows.find(r => r.cells[1] && r.cells[1].v === 'PHARMA_HOMME COL V NOIR' && r.cells[2] && r.cells[2].v === 'S');
    return {it: it && it.lib + '|' + it.src, col: /PHARMA HOMME COL V NOIR · FLÉCHÉS/i.test(pkExports.colisageHtml(e, c)), tot: rf && rf.cells[3].v, fl: rs && rs.cells[iF].v, ex: rs && rs.cells[iX].v, tot2: pkExports.totalDonneesExport(e, c).parLot.PK202611.libs.map(b => b.src).join(',')}; });
  r.push(['documents : « LIBELLÉ · FLÉCHÉS » pour le client de l\'export', fd.it === 'PHARMA_HOMME COL V NOIR · FLÉCHÉS|NEOLYS' && fd.col && fd.tot === 10 && fd.tot2 === 'NEOLYS,NEOLYS']);
  r.push(['état de commande : colonne FLÉCHÉS et export suivi', fd.fl === 40 && fd.ex === 10]);
  // 12. export préparé directement (étapes vides) : Coupe → Confection remplies automatiquement
  const am = await p.evaluate(() => {
    S.lines.push({id:'V1', lot:'PK202613', year:2026, client:'NEOLYS', model:'M', lib:'LYNE PRO homme gris', size:'S', qty:50, cc:0}, {id:'V2', lot:'PK202613', year:2026, client:'NEOLYS', model:'M', lib:'LYNE PRO homme gris', size:'M', qty:50, cc:0});
    S.moves.push({id:'MV0', date:'2026-11-01', lineId:'V2', stage:'cp', qty:40, nc:0, note:''}, {id:'MV1', date:'2026-11-01', lineId:'V2', stage:'gadh', qty:30, nc:0, note:''});
    const e = {id:'X9', n:9, d:'2026-11-10', cl:'NEOLYS', nat:'NEOLYS', dest:null, st:'cours', dv:'', cartons:[]}; S.exports.push(e);
    const c = {id:'XC9', n:1, kg:null, com:'', it:[['V1', 20, 'PK202613', 'LYNE PRO homme gris', 'S'], ['V2', 35, 'PK202613', 'LYNE PRO homme gris', 'M']]};
    pkExports.enregistrerCartonExport(e, c);
    const T = () => { const t = stageTotals(); return ['V1', 'V2'].map(id => ['cp', 'gadh', 'asm', 'ret', 'ctl', 'emb'].map(k => (t[id] || {})[k] || 0).join(',')).join(' | '); };
    const apres = T(), notes = S.moves.filter(m => m.lineId === 'V1' && /rempli automatiquement/.test(m.note)).length;
    pkExports.supprimerCartonExport(e, 'XC9'); const sup = T();
    return {apres, notes, sup};
  });
  r.push(['export direct : étapes vides remplies (coupe → retour/confection)', am.apres === '20,20,20,20,20,20 | 40,35,35,35,35,35' && am.notes === 4]);
  r.push(['étapes remplies gardées si le carton est supprimé', am.sup === '20,20,20,20,0,0 | 40,35,35,35,0,0']);
  r.push(['aucune erreur', err.length === 0]);
  r.forEach(([l, ok]) => console.log((ok ? 'ok   ' : 'ÉCHEC ') + l)); if(err.length) console.log(err);
  await b.close(); s.close(); process.exit(r.every(x => x[1]) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
