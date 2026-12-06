#!/usr/bin/env node
// Profil « Retours GADH » (06/12/2026) : une seule fiche, comme la commande Excel — commande, coupée, reçue,
// déjà retournée, disponible, retour (assemblées) et NC. Données inventées. Lancement (dans tests/) : node retours-gadh.js
'use strict';
const {chromium} = require('playwright'); const serveur = require(__dirname + '/serveur.js');
(async () => {
  const s = serveur.demarrer(8822), b = await chromium.launch(), r = [], err = [];
  const p = await (await b.newContext({viewport:{width:1280, height:900}})).newPage(); p.on('pageerror', e => err.push(e.message)); p.on('dialog', d => d.accept());
  await p.goto('http://localhost:8822/suivi-commandes.html?vue=gadh'); await p.waitForFunction(() => typeof S === 'object' && typeof vFlux === 'function');
  await p.evaluate(() => {
    RETOURS = true; TABS = [["flux", "Fiche retours", "4"]];
    const L = (id, lib, sz, q) => ({id, lot:'PK202612-1', year:2026, client:'NEOLYS', model:'PHARMA-HOMME', lib, size:sz, qty:q, cc:0});
    S.lines.push(L('A_S', 'PHARMA_HOMME COL V GRIS', 'S', 50), L('A_M', 'PHARMA_HOMME COL V GRIS', 'M', 130));
    [['A_S', 'cp', 52], ['A_S', 'gadh', 52], ['A_M', 'cp', 135], ['A_M', 'gadh', 135], ['A_M', 'asm', 40], ['A_M', 'ret', 40]].forEach((x, i) => S.moves.push({id:'M' + i, date:'2026-12-02', lineId:x[0], stage:x[1], qty:x[2], nc:0, note:''}));
    S.lots['PK202612-1'] = {ready:'2026-12-01'}; if (S.motifs.indexOf('Couture') < 0) S.motifs.push('Couture');
    ui.lot = 'PK202612-1'; ui.tab = 'dash'; render();
  });
  await p.waitForTimeout(300);
  const A = await p.evaluate(() => ({onglets:[...document.querySelectorAll('#tabs button')].map(b => b.textContent.trim()), tab:ui.tab,
    th:[...document.querySelectorAll('table.flux.xl thead th')].map(t => t.textContent), parcours:/Parcours de la commande/.test(document.getElementById('view').textContent),
    lignes:[...document.querySelectorAll('table.flux.xl tbody tr:not(.xtot)')].map(tr => [...tr.querySelectorAll('td')].map(td => td.textContent.trim()))}));
  r.push(['une seule fiche « Fiche retours » (pas de Tableau, Suivi, Documents…)', A.tab === 'flux' && !A.parcours && A.onglets.length === 1 && /Fiche retours/.test(A.onglets[0])]);
  r.push(['colonnes comme la commande : Modèle, Taille, Commande, Qté coupée, Reçue, Déjà retourné, Disponible, Retour, NC', A.th.join('|') === 'Modèle|Taille|Commande|Qté coupée|Envoyée à la GADH|Déjà retourné|Disponible|Retour (assemblées)|NC']);
  r.push(['taille M : commande 130, coupée 135, déjà retournée 40, disponible 95', A.lignes.some(l => l.join('|').indexOf('M|130|135|135|40|95') >= 0)]);
 if (process.env.CAPTURES) await p.screenshot({path:process.env.CAPTURES + '/retours-gadh-avant.png', fullPage:true});
  // saisie : 30 retournées + 2 NC sur la taille S
  const row = p.locator('table.flux.xl tbody tr', {hasText: /^S/}).first();
  const ins = p.locator('table.flux.xl tbody tr').filter({has: p.locator('td.l', {hasText: /^S$/})}).locator('input');
  await ins.nth(0).fill('30'); await ins.nth(0).dispatchEvent('change'); await ins.nth(1).fill('2'); await ins.nth(1).dispatchEvent('input'); await ins.nth(1).dispatchEvent('change');
  await p.selectOption('#fMotif', 'Couture');
  await p.click('text=Valider l\'étape'); await p.waitForTimeout(300); await p.click('.card.confirm button:has-text("Confirmer")'); await p.waitForTimeout(400);
  const B = await p.evaluate(() => { const t = stageTotals().A_S || {}, n = ncTotals().A_S || {}; return {ret:t.ret, nc:n.ret, asm:t.asm}; });
  r.push(['retour enregistré : 30 assemblées + 2 NC (assemblage auto)', B.ret === 30 && B.nc === 2 && B.asm >= 32]);
  r.push(['aucune erreur JavaScript', !err.length]);
  if (process.env.CAPTURES) await p.screenshot({path:process.env.CAPTURES + '/retours-gadh.png', fullPage:true});
  await b.close(); s.close && s.close();
  let ok = 0; r.forEach(([l, c]) => { if(c) ok++; console.log((c ? '  ok    ' : '  ÉCHEC ') + l); }); if(err.length) console.log(err.join('\n'));
  console.log(`Retours GADH : ${ok}/${r.length} contrôles conformes`); process.exit(ok === r.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
