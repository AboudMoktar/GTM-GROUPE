#!/usr/bin/env node
// Suivi (Pilotage), vue simplifiée « Reste à passer » (12/12/2026) : chaque étape = pièces pas encore passées,
// lignes terminées masquées, saisie du reste (cumul = étape précédente − reste), bascule vers les cumuls.
'use strict';
const {chromium} = require('playwright'); const serveur = require(__dirname + '/serveur.js');
(async () => {
  const s = serveur.demarrer(8839), b = await chromium.launch(), r = [], err = [];
  const p = await (await b.newContext({viewport: {width: 1366, height: 900}})).newPage(); p.on('pageerror', e => err.push(e.message)); p.on('dialog', d => d.accept());
  await p.goto('http://localhost:8839/suivi-commandes.html'); await p.waitForFunction(() => typeof S === 'object' && typeof vPilotage === 'function');
  await p.evaluate(() => {
    const L = (id, cl, lib, sz, q) => ({id, lot:'PK202612-1', year:2026, client:cl, model:'PHARMA-HOMME', lib, size:sz, qty:q, cc:0});
    S.lines.push(L('G_S', 'NEOLYS', 'PHARMA_HOMME COL V GRIS', 'S', 50), L('G_M', 'NEOLYS', 'PHARMA_HOMME COL V GRIS', 'M', 130), L('G_L', 'NEOLYS', 'PHARMA_HOMME COL V GRIS', 'L', 40));
    const mv = {G_S:[50, 50, 50, 50, 40, 40, 30], G_M:[135, 130, 130, 120, 100, 100, 100], G_L:[44, 40, 40, 40, 40, 40, 40]};
    const st = ['cp', 'gadh', 'asm', 'ret', 'ctl', 'emb', 'exp'];
    Object.keys(mv).forEach((id, i) => mv[id].forEach((q, k) => S.moves.push({id:'M' + i + '_' + k, date:'2026-12-0' + (1 + k), lineId:id, stage:st[k], qty:q, nc:0, note:''})));
    S.lots['PK202612-1'] = {ready:'2026-12-01'};
    ui.lot = 'PK202612-1'; ui.client = '*'; ui.tab = 'flux'; ui.fmode = 'tableau'; ui.smode = null; ui.pil = null; render();
  });
  await p.waitForTimeout(250);
  const cel = (id, k) => p.locator('.ph-in[data-id="' + id + '"][data-k="' + k + '"]');
  r.push(['chiffres clés sur toute la commande (220 pcs, 170 expédiées), pas seulement les lignes à passer', await p.evaluate(() => { const k = [...document.querySelectorAll('.ph-kpi')].map(x => x.textContent.replace(/\s/g, '')); return k.some(x => /Qtécommandée220pcs/.test(x)) && k.some(x => /Expédiée170pcs/.test(x)); })]);
  r.push(['vue « Reste à passer » par défaut', await p.locator('[data-vue="reste"].on').count() === 1]);
  r.push(['en-têtes : Reste à couper, Reste à contrôler…', (await p.locator('.ph-t th').allTextContents()).join('|').includes('Reste à couper') && (await p.locator('.ph-t th').allTextContents()).join('|').includes('Reste à contrôler')]);
  r.push(['ligne terminée (L : tout expédié) masquée', await cel('G_L', 'ctl').count() === 0]);
  const v = async (id, k) => (await cel(id, k).inputValue()).trim();
  const acpM = await p.evaluate(() => cutQty(130, 'PHARMA-HOMME'));
  r.push(['M : restes par étape (couper ' + (acpM - 135 > 0 ? acpM - 135 : 0) + ', assemblage 0 (130 commandées déjà passées), retour 10, contrôle 20, emballage et expédition vides)', await v('G_M', 'cp') === String(Math.max(0, acpM - 135) || '') && await p.evaluate(() => { const r = pkPilotage.lignesPilotage('PK202612-1').filter(x => x.id === 'G_M')[0]; return pkPilotage.resteEtape(r, 'gadh') === 0; }) && await v('G_M', 'ret') === '10' && await v('G_M', 'ctl') === '20' && await v('G_M', 'emb') === '' && await v('G_M', 'exp') === '']);
  r.push(['total « Reste à couper » = somme des lignes affichées (un surplus de coupe sur une taille ne réduit pas le total)', await p.evaluate(() => {
    const rows = pkPilotage.lignesPilotage('PK202612-1').filter(x => x.id !== 'G_L'), som = rows.reduce((a, x) => a + pkPilotage.resteEtape(x, 'cp'), 0);
    const tg = document.querySelector('.ph-t tr.tg'), th = [...document.querySelectorAll('.ph-t thead tr:last-child th')].map(x => x.textContent.trim()), i = th.indexOf('Reste à couper');
    return !!tg && i >= 0 && tg.children[i - (th.length - tg.children.length)] && tg.children[i - (th.length - tg.children.length)].textContent.replace(/\D/g, '').startsWith(String(som)); })]);
  r.push(['S : reste à expédier 10 (40 emballées, 30 expédiées)', await v('G_S', 'exp') === '10']);
  await cel('G_M', 'ctl').fill('5'); await cel('G_M', 'ctl').press('Tab'); await p.waitForTimeout(150);
  r.push(['taper le reste (5 à contrôler) → contrôle = 120 − 5 = 115, en attente', await p.evaluate(() => (ui.pil.br['G_M|ctl'] || {}).v === 115)]);
  await p.locator('[data-vue="cumul"]').click(); await p.waitForTimeout(200);
  r.push(['bascule « Cumuls » : quantités passées, toutes les lignes', (await cel('G_L', 'ctl').count()) === 1 && (await cel('G_M', 'ctl').inputValue()).trim() === '115']);
  await p.locator('[data-vue="reste"]').click(); await p.setViewportSize({width: 390, height: 1500}); await p.evaluate(() => render()); await p.waitForTimeout(300); await p.locator('.ph-vue').scrollIntoViewIfNeeded(); await p.evaluate(() => window.scrollBy(0, -10)); await p.screenshot({path: '/tmp/suivi-reste.png'});
  r.push(['aucune erreur', err.length === 0 || err.join(' | ')]);
  r.forEach(([t, ok]) => console.log((ok === true ? 'ok   ' : 'ÉCHEC ') + t + (ok === true ? '' : ' : ' + ok)));
  await b.close(); s.close(); process.exit(r.every(x => x[1] === true) ? 0 : 1);
})();
