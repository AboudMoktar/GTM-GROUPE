#!/usr/bin/env node
// Exports (10/12/2026) : packagings hors commande, par référence du stock (catégorie « Packaging »), quantités libres par
// carton → la liste de colisage (devant le N° de carton, taille « Standard »), les fiches cartons, la base NiceLabel et la facture (« Frais PACKAGING », 1 € le pack), sans toucher aux
// commandes ni à la production. Lancement (dans tests/) : node packaging-export.js
'use strict';
const {chromium} = require('playwright'); const serveur = require(__dirname + '/serveur.js');
(async () => {
  const s = serveur.demarrer(8835), b = await chromium.launch(), ctx = await b.newContext({viewport:{width:1300, height:900}}), p = await ctx.newPage();
  const err = []; p.on('pageerror', e => err.push(e.message)); p.on('dialog', d => d.accept());
  await p.goto('http://localhost:8835/suivi-commandes.html'); await p.waitForFunction(() => typeof S === 'object' && typeof vExports === 'function');
  const r = [], lib = 'PHARMA_HOMME COL V NOIR';
  await p.evaluate(lib => {
    S.mat['PAC-PACK-BRASSIERE'] = ['PACK BRASSIERE', 'Packaging', 'pc']; S.mat['PAC-PACK-FLEX-HOMME'] = ['PACK FLEX HOMME', 'Packaging', 'pc'];
    S.lines.push({id:'A', lot:'PK202612', year:2026, client:'NEOLYS', model:'PHARMA-HOMME', lib, size:'M', qty:100, cc:0});
    S.lots.PK202612 = {ready:true};
    S.exports = [{id:'X1', n:1, cl:'NEOLYS', d:'2026-12-12', st:'cours', cartons:[{id:'C1', n:1, kg:12, com:'', it:[['A', 60, 'PK202612', lib, 'M']]}]}];
    ui.tab = 'exp'; ui.xp = {id:'X1', carton:{nouveau:true}}; render();
  }, lib);
  r.push(['références Packaging du stock proposées dans le carton', await p.locator('[data-pack="PAC-PACK-BRASSIERE"]').count() === 1 && await p.locator('[data-pack="PAC-PACK-FLEX-HOMME"]').count() === 1]);
  await p.locator('[data-pack="PAC-PACK-BRASSIERE"]').fill('1500'); await p.locator('[data-pack="PAC-PACK-FLEX-HOMME"]').fill('690');
  await p.locator('button', {hasText:'Valider le carton'}).click(); await p.waitForTimeout(300);
  const x = await p.evaluate(() => { let x0; const e = S.exports[0], c2 = e.cartons.find(c => c.n === 2), col = pkExports.colisExport(e), f = pkExports.piecesFacture(e);
    const g = pkExports.totalExportGrid(e, col, false);
    const cg = pkExports.colisageGridX(e, col, false), rows = cg.rows.map(r => r.cells.map(c => c && c.v));
    const hdr = rows.find(r => r[0] === 'N° colis'), ip = rows.findIndex(r => r[2] === 'PACK BRASSIERE'), tot = rows.find(r => r[0] === 'Total t-shirt pour export');
    x0 = [hdr.slice(-2).join('|'), rows[ip][0] + '|' + rows[ip][1] + '|' + rows[ip][hdr.length - 2] + '|' + rows[ip][hdr.length - 1], tot[hdr.length - 1]].join(' / ');
    const fh = docCartonsHtml('NEOLYS', col, 4, 'PK202612'), fg = fichesCartonsGrid('PK202612', 'NEOLYS', col, 'grille').grid.rows.map(r => r.cells.map(c => c && c.v).filter(v => v !== '' && v != null).join('|')).filter(x => /PACK|^Total/.test(x));
    const fiche = (/CARTON N°2/.test(fh) && /Standard/.test(fh) && />2190</.test(fh)) + ' / ' + fg.join(',');
    const nl = niceLabelLignes('PK202612', 'NEOLYS', col).find(l => l[0] === '2');
    return {fiche:fiche, nl:nl && nl.join('|'), colis:x0, pks:c2 && JSON.stringify(c2.pks), it:c2 && c2.it.length, doc:col[1].items.map(i => i.lib + ':' + i.size + ':' + i.q).join(), fac:f.filter(y => y.pack).map(y => y.qte).join(), lines:S.lines.length, txt:document.getElementById('view').textContent,
      tot:g.rows.filter(r => r.cells[1] && /^PACK /.test(r.cells[1].v)).map(r => r.cells[1].v).join()}; });
  r.push(['carton : 1500 PACK BRASSIERE + 690 PACK FLEX HOMME, sans pièce de commande', x.pks === '{"PAC-PACK-BRASSIERE":1500,"PAC-PACK-FLEX-HOMME":690}' && x.it === 0]);
  r.push(['commandes inchangées', x.lines === 1]);
  r.push(['colisage : une ligne par référence devant le carton N°2', x.doc === 'PACK BRASSIERE:STANDARD:1500,PACK FLEX HOMME:STANDARD:690' || x.doc]);
  r.push(['liste total : pas de packs (seulement sur le colisage et la facture)', x.tot === '' || x.tot]);
  r.push(['colisage : colonne Standard, commande vide, total du carton = packs, total de l\'export = pièces seulement', x.colis === 'Standard|Total / 2||1500|2190 / 60' || x.colis]);
  r.push(['NiceLabel : les packs du carton (Standard / référence / quantité), total 2190', x.nl === '2|Standard\nStandard|PACK BRASSIERE\nPACK FLEX HOMME|1500\n690|2190' || JSON.stringify(x.nl)]);
  r.push(['fiches cartons : carton de packs (Standard, référence, quantité, total 2190)', x.fiche === 'true / Standard|PACK BRASSIERE|1500,Standard|PACK FLEX HOMME|690,Total|2190' || x.fiche]);
  r.push(['facture : 2190 packs transmis', x.fac === '2190']);
  r.push(['carte du carton : « 2190 packs »', /2\s?190 packs/.test(x.txt)]);
  // rechargement des données (Firebase) : les packs du carton sont gardés
  r.push(['packs gardés au rechargement des données', await p.evaluate(() => { const d = JSON.parse(JSON.stringify(desiredDocs())); applyDocs(d); const c = S.exports[0].cartons.find(c => c.n === 2); return JSON.stringify(c.pks); }) === '{"PAC-PACK-BRASSIERE":1500,"PAC-PACK-FLEX-HOMME":690}']);
  // carton rouvert : les quantités par référence sont reprises
  await p.evaluate(() => { const c = S.exports[0].cartons.find(c => c.n === 2); ui.xp = {id:'X1', carton:{id:c.id}}; render(); });
  r.push(['carton rouvert : 1500 / 690', await p.locator('[data-pack="PAC-PACK-BRASSIERE"]').inputValue() === '1500' && await p.locator('[data-pack="PAC-PACK-FLEX-HOMME"]').inputValue() === '690']);
  // ancien carton (packs sans référence) toujours lu
  r.push(['ancien carton « PACKAGING » toujours compté', await p.evaluate(() => { const e = S.exports[0]; e.cartons.push({id:'C9', n:9, kg:10, com:'', it:[], pk:5}); const ok = pkExports.colisExport(e).some(c => c.items.some(i => i.lib === 'PACKAGING' && i.q === 5 && i.pack)); e.cartons.pop(); return ok; })]);
  // facture : ligne « Frais PACKAGING » à 1 €, hors valeur matière
  const q = await ctx.newPage();   // index.html sans Firebase (hors ligne) : erreurs de connexion ignorées
  await q.goto('http://localhost:8835/index.html'); await q.waitForFunction(() => typeof percLignesExport === 'function');
  const F = await q.evaluate(() => { const R = percLignesExport([{model:'PHARMA-HOMME', lib:'PHARMA_HOMME COL V NOIR', size:'M', client:'NEOLYS', qte:60}, {model:'PACKAGING', lib:'PACKAGING', size:'TU', client:'', qte:2190, pack:true}]);
    const l = R.lignes.find(y => y.pack), v = percValeurMatiere({lignes:R.lignes}); const X = percLignesExport([{model:'EXOSQUELETTE', lib:'EXOSQUELETTE', size:'TU', client:'NEOLYS', qte:90}]); return {exo:X.inconnus.length === 0 && X.lignes[0].ref === 'ART047' && X.lignes[0].designation === 'EXOSQUELETTE', l:l && [l.ref, l.designation, l.qte, l.pu].join('|'), inconnus:R.inconnus.length, pieces:v ? v.pieces : 'sans valeur'}; });
  r.push(['facture : PACKAGING | Frais PACKAGING | 2190 | 1 €', F.l === 'PACKAGING|Frais PACKAGING|2190|1' && F.inconnus === 0]);
  r.push(['exosquelette : reconnu dans le tarif (ART047, son prix des réglages)', F.exo]);
  r.push(['valeur matière : packs non comptés', F.pieces === 60 || F.pieces === 'sans valeur']);
  r.push(['aucune erreur', err.length === 0 || err.join(' | ')]);
  r.forEach(([t, ok]) => console.log((ok === true ? 'ok   ' : 'ÉCHEC ') + t + (ok === true ? '' : ' : ' + ok)));
  await b.close(); s.close(); process.exit(r.every(x => x[1] === true) ? 0 : 1);
})();
