#!/usr/bin/env node
// Consommation par modèle (24/12/2026) : export, fichier corrigé (vrai .xlsx), aperçu, enregistrement en une fois, erreurs, restauration.
// En format téléphone, par les vrais boutons. Données fictives.
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), {chromium} = require('playwright'); const serveur = require(__dirname + '/serveur.js');
(async () => {
  const s = serveur.demarrer(8796), b = await chromium.launch(), p = await b.newPage({viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true}), err = [], R = [], cap = async n => { if (process.env.CAPTURES) await p.screenshot({path: process.env.CAPTURES + '/' + n + '.png'}); };
  p.on('pageerror', e => err.push(e.message)); await p.route(u => !String(u).startsWith('http://localhost'), r => r.abort());
  await p.goto('http://localhost:8796/suivi-commandes.html?vue=stock'); await p.waitForFunction(() => typeof consoAppliquer === 'function' && !!S.mat && !!S.lines); p.setDefaultTimeout(6000);
  const ok = (l, c, d) => R.push([l, !!c, d === undefined ? '' : typeof d === 'string' ? d : JSON.stringify(d)]), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cns-'));
  const conf = async () => { await p.click('.s2-modale >> text=Confirmer'); await p.waitForTimeout(200); }, charger = async f => { await p.setInputFiles('#fConso', f); await p.waitForSelector('.conso-apercu'); };
  const remplir = async (f, modif, nom) => { const b64 = await p.evaluate(async ([x, fn]) => { await chargerXLSX(); const wb = XLSX.read(x, {type: 'base64'}), F = {}; wb.SheetNames.forEach(n => { F[n] = XLSX.utils.sheet_to_json(wb.Sheets[n], {header: 1, defval: '', raw: true}); }); (0, eval)('(' + fn + ')')(F); const w2 = XLSX.utils.book_new(); wb.SheetNames.forEach(n => XLSX.utils.book_append_sheet(w2, XLSX.utils.aoa_to_sheet(F[n]), n)); return XLSX.write(w2, {type: 'base64', bookType: 'xlsx'}); }, [fs.readFileSync(f).toString('base64'), modif.toString()]); const o = path.join(dir, nom); fs.writeFileSync(o, Buffer.from(b64, 'base64')); return o; };
  // besoins de référence, calculés par l'application elle-même, avant et après
  await p.evaluate(() => { normaliserAssemblage(); if (appliquerMajNomenclature()) assurerTissus(); majBrassiere(); S.mat['ACC-ESSAI'] = ['ARTICLE ESSAI', 'Accessoire', 'pièce'];
    window.cmd = (lot, libs) => { libs.forEach(l => S.nomen.filter(n => n.lib === l).forEach(n => S.lines.push({id: lot + n.lib + n.size, lot, year: 2027, client: 'NEOLYS', model: n.model, lib: n.lib, size: n.size, qty: 50, cc: 0}))); S.lots[lot] = {ready: '2026-12-20'}; coefFiger(lot); };
    window.TOUS = libList().map(l => l.lib); cmd('PK202702-1', TOUS); cmd('PK202703-1', ['PHARMA_HOMME COL V NOIR']); S.mv.x = {id: 'x', t: 'S', ref: 'ACC-ATTACHE-NOIR', q: 1, d: '2027-01-01', lot: 'PK202703-1', et: 'CONF', pr: 'PERCKO', ts: 1};
    window.B0 = JSON.stringify(besoinsMatieres('PK202702-1')); window.C0 = JSON.stringify(besoinsMatieres('PK202703-1')); stockAller('art'); });
  await p.click('text=Consommation par modèle'); await cap('conso');
  await p.evaluate(() => { window.saveFile = (n, d) => { window.__f = {n, d: Array.from(d).map(c => String.fromCharCode(c)).join('')}; }; }); await p.click('text=📗 Exporter'); const x = await p.evaluate(() => window.__f), f1 = path.join(dir, x.n); fs.writeFileSync(f1, Buffer.from(x.d, 'latin1')); if (process.env.CAPTURES) fs.copyFileSync(f1, process.env.CAPTURES + '/conso.xlsx');
  // 1. la vue par modèle dit exactement ce que l'application calcule
  const e1 = await p.evaluate(() => { const bad = []; TOUS.forEach((lib, i) => { const lot = 'ZZ' + i; S.nomen.filter(n => n.lib === lib).forEach(n => { S.lines.push({id: lot + n.size, lot, year: 2027, client: 'N', model: n.model, lib, size: n.size, qty: 1000, cc: 0}); const b = besoinsMatieres(lot), c = cutQty(1000, n.model, lot), a = {}; consoModele(lib).forEach(y => { a[y.ref] = (a[y.ref] || 0) + (y.q[normSize(n.size)] || 0) * c; }); new Set(Object.keys(b).concat(Object.keys(a).filter(r => a[r]))).forEach(r => { if (Math.abs((b[r] || {tot: 0}).tot - (a[r] || 0)) > 0.02) bad.push([lib, n.size, r, (b[r] || {}).tot, a[r]]); }); S.lines.pop(); }); }); return bad.slice(0, 5); });
  ok('tous les modèles et tailles : la consommation montrée = celle utilisée par les besoins', !e1.length, e1);
  // 2. renvoyé sans rien changer
  await charger(f1); const r2 = await p.evaluate(() => ({n: ui.conso.A.modeles.length, st: [...new Set(ui.conso.A.modeles.map(m => m.st))], err: [].concat(...ui.conso.A.modeles.map(m => m.err)).slice(0, 3), ch: [].concat(...ui.conso.A.modeles.map(m => m.ch)).slice(0, 3)})); ok('fichier renvoyé sans changement : 20 modèles identiques', r2.n === 20 && r2.st.join() === 'identique', r2);
  await p.click('text=Fermer');
  // 3. corrigé
  const f2 = await remplir(f1, function (F) {
    var sv = F['Sous-vêtements'], br = F['Brassières'], ex = F['Exosquelettes'], q = 6, L = function (f, lib, ref, et) { return f.find(function (r) { return r[0] === lib && r[1] === ref && (!et || new RegExp(et).test(r[4])); }); }, z = function (f, t) { return f[0].indexOf(t); }, N = 'PHARMA_HOMME COL V NOIR';
    L(sv, N, 'FIL-EPIC120-9700')[q] = '62,5'; var c = L(sv, N, 'TIS-CARESSE-NOIR', 'PROGES'); c[z(sv, 'M')] = 0.7; L(sv, N, 'ADH-VIX1711C-175')[z(sv, 'XS')] = 0.2;
    sv.splice(sv.indexOf(L(sv, N, 'TIS-MONOSTRECH-NOIR')), 1); var v = sv.find(function (r) { return r[0] === N && !r[1] && !r[2]; }); v[2] = 'article essai'; v[4] = 'emballage tek-trend'; v[q] = 3;
    L(sv, 'Gilet homme noir', 'PAC-PACK-GILET-NOIR')[1] = 'PAC-INCONNU'; L(sv, 'Gilet homme noir', 'FIL-EPIC120-9700')[q] = 99;
    var t = L(sv, 'Tee-shirt Sport homme noir', 'TIS-REVOLUTIONAL-MILD-NOIR', 'PROGES'); t[z(sv, 'XXXL')] = 0.6;
    L(br, 'BRASSIÈRE A-B', 'TIS-RENEW-CULT-NOIR', 'Autres')[q] = 0.4; L(ex, 'EXOSQUELETTE', 'ACC-SANGLE-5825')[q] = 4.1; var fe = L(sv, 'LYNE PRO femme gris', 'FIL-M195'); fe[3] = 'cône';
  }, 'corrige.xlsx');
  await charger(f2); await cap('conso2'); const r3 = await p.evaluate(() => { const o = {}; ui.conso.A.modeles.forEach(m => { if (m.st !== 'identique') o[m.lib] = m.st + ':' + (m.st === 'erreur' ? m.err.join('/') : m.ch.map(c => c.t + ' ' + c.ref).join(',')); }); return o; });
  ok('aperçu : changements et erreurs par modèle, rien d\'écrit', Object.keys(r3).length === 6 && /erreur.*inconnue/.test(r3['Gilet homme noir']) && /erreur.*géré en m/.test(r3['LYNE PRO femme gris']) && await p.evaluate(() => !consoImports().length && S.bom['PHARMA_HOMME COL V NOIR'].some(b => b[0] === 'TIS-MONOSTRECH-NOIR')), r3);
  await p.click('text=✔ Enregistrer la consommation'); await conf();
  const r4 = await p.evaluate(() => { const N = 'PHARMA_HOMME COL V NOIR', g = (lib, ref, et, z) => { const y = consoModele(lib).find(k => k.ref === ref && (!et || k.et === et)); return y ? y.q[z] : null; }, sp = 'Tee-shirt Sport homme noir'; return {fil: g(N, 'FIL-EPIC120-9700', '', 'L'), coupeM: g(N, 'TIS-CARESSE-NOIR', 'PROGES', 'M'), coupeL: g(N, 'TIS-CARESSE-NOIR', 'PROGES', 'L'), colXS: g(N, 'ADH-VIX1711C-175', '', 'XS'), retire: g(N, 'TIS-MONOSTRECH-NOIR', '', 'M'), ajout: g(N, 'ACC-ESSAI', 'EMB', 'S'), gilet: g('Gilet homme noir', 'FIL-EPIC120-9700', '', 'L'), sportN: S.nomen.filter(n => n.lib === sp).length, sport: g(sp, 'TIS-REVOLUTIONAL-MILD-NOIR', 'PROGES', 'XXXL'), sportFil: g(sp, 'FIL-EPIC120-9700', '', 'XXXL'), bra: g('BRASSIÈRE A-B', 'TIS-RENEW-CULT-NOIR', 'AUTRE', 'M'), exo: g('EXOSQUELETTE', 'ACC-SANGLE-5825', '', 'TU')}; });
  const att = {fil: 62.5, coupeM: 0.7, coupeL: 0.65, colXS: 0.2, retire: null, ajout: 3, gilet: 50, sportN: 6, sport: 0.6, sportFil: 50, bra: 0.4, exo: 4.1}; ok('enregistré en une fois : valeurs reprises, modèle en erreur inchangé, taille ajoutée', Object.keys(att).every(k => att[k] === r4[k]), r4);
  ok('brassière : le total tissu suit le fichier (0,115 + 0,4)', await p.evaluate(() => { const l = {id: 'q', lot: 'QQ', year: 2027, client: 'N', model: 'BRASSIÈRE', lib: 'BRASSIÈRE A-B', size: 'M', qty: 1000, cc: 0}; S.lines.push(l); const c = cutQty(1000, l.model, 'QQ'), t = besoinsMatieres('QQ')[BRA_TISSU].tot, d = besoinsDetail('QQ')[BRA_TISSU]; S.lines.pop(); return Math.abs(t - c * 0.515) < 0.02 && Math.abs(d.AUTRE[0].q - c * 0.4) < 0.02; }));
  ok('commande sans sortie recalculée, commande déjà commencée inchangée', await p.evaluate(() => JSON.stringify(besoinsMatieres('PK202702-1')) !== B0 && JSON.stringify(besoinsMatieres('PK202703-1')) === C0));
  // 4. deux fois le même fichier, puis restauration
  await charger(f2); ok('même fichier rechargé : plus aucun changement', await p.evaluate(() => ui.conso.A.modeles.every(m => m.st !== 'modifie'))); await p.click('text=Fermer');
  await p.click('text=Restaurer les valeurs d\'avant'); await conf(); ok('restauration : besoins identiques à ceux d\'avant', await p.evaluate(() => JSON.stringify(besoinsMatieres('PK202702-1')) === B0 && S.nomen.filter(n => n.lib === 'Tee-shirt Sport homme noir').length === 5));
  // 5. mauvais écran
  await p.evaluate(() => { ui.s2Vue = 'xls'; render(); }); await p.setInputFiles('#fStockComplet', f1); await p.waitForSelector('.conso-apercu'); ok('chargé depuis l\'écran du stock : reconnu et ouvert au bon endroit', true);
  ok('page sans débordement, aucune erreur JavaScript', await p.evaluate(() => document.documentElement.scrollWidth === 390) && !err.length, err.join());
  R.forEach(r => console.log((r[1] ? 'ok   ' : 'ÉCHEC ') + r[0] + (r[1] ? '' : ' — ' + r[2]))); await b.close(); s.close(); process.exit(R.every(r => r[1]) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
