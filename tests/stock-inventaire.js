#!/usr/bin/env node
// Gestion de stock TEK-TREND · Inventaires (23/12/2026) : import des fichiers d'inventaire tels qu'ils sont tenus
// (matière avec famille en colonne A, matière PERCKO par sections, matériels, machines, production), comparaison
// avec l'existant, validation, feuille de comptage, comptage à l'écran, machines et maintenance. Données inventées.
// Lancement (dans tests/) : node stock-inventaire.js
'use strict';
const {chromium} = require('playwright'); const serveur = require(__dirname + '/serveur.js');
(async () => {
  const s = serveur.demarrer(8792), b = await chromium.launch(), p = await b.newPage({viewport: {width: 1366, height: 900}}), err = [];
  p.on('pageerror', e => err.push(e.message));
  await p.route(u => !String(u).startsWith('http://localhost'), r => r.abort());
  await p.goto('http://localhost:8792/suivi-commandes.html?vue=stock'); await p.waitForFunction(() => typeof invAnalyser === 'function' && typeof stockVue === 'function' && !!S.mat && !!S.sp);
  const R = await p.evaluate(() => {
    const out = [], ok = (l, c, d) => out.push([l, !!c, c ? '' : JSON.stringify(d, (k, v) => ['groupe', 'lignesG', 'lignesQ'].indexOf(k) >= 0 ? undefined : v)]);
    // parc machines du « parent » (page seule : window.parent === window)
    const store = {tek_machines: {mA: {nom: 'Presse Lotus 1', type: 'presse', marque: 'Lotus', serie: '', statut: 'service'}, mB: {nom: 'Surjet essai', type: 'couture', marque: 'ZZMARQUE', serie: 'SER-001', statut: 'service'}},
      tek_arrets: {a1: {machineId: 'mB', debut: '2026-12-01T08:00', fin: '2026-12-01T10:00', cause: 'mecanique'}, a2: {machineId: 'mB', debut: '2026-12-10T08:00', fin: '', cause: 'maintenance'}}};
    window.getJSON = (k, d) => store[k] !== undefined ? JSON.parse(JSON.stringify(store[k])) : d; window.setJSON = (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); return true; };
    // articles déjà dans GTM
    S.mat['ESS-FIL-A'] = ['Fil essai A 5000M', 'Accessoire', 'cône']; S.sp['ESS-FIL-A'] = {prop: 'TEK-TREND'};
    S.mat['ESS-TIS-B'] = ['ESSAI TISSU BLEU', 'Tissu', 'm']; S.sp['ESS-TIS-B'] = {prop: 'PERCKO', fourn: 'FOURN1'};
    S.mat['ESS-DBL-1'] = ['Velcro essai', 'Accessoire', 'm']; S.mat['ESS-DBL-2'] = ['VELCRO ESSAI', 'Accessoire', 'm'];
    S.mat['ESS-TIS-C'] = ['Tissu Vert essai', 'Tissu', 'm'];
    S.mat['FIL-ESS-120'] = ['COATS ESSAI 120', 'Accessoire', 'm']; S.sp['FIL-ESS-120'] = {prop: 'TEK-TREND', cond: 5000};
    S.mv['e0'] = {id: 'e0', d: '2026-12-01', t: 'E', ref: 'ESS-TIS-B', q: 40, pr: 'PERCKO', ts: 1};
    const tek = [
      {name: 'Machines', fichier: 'INVENTAIRE_ESSAI.xlsx', rows: [['Inventaire Machines'], [], ['Numéro', 'Référence', 'Désignation', 'Marque', 'Date Déclaration'],
        [1, 'SER-001', 'Machine Surjet 4 fils', 'ZZMARQUE', 'CF : 1 DU 01-01-2020'], [2, 'NEW-777', 'Machine Simple (Piqueuse)', 'ZZJUKI', 'CF : 1 DU 01-01-2020'], [3, 'LOT-9', 'Press Lotus LTS 690', 'Lotus', ''],
        ['', '', 'Désignation', 'Marque', ''], ['', '', 'Table Repassage', 'ZZCOMEL', ''], [4, 'NEW-777', 'Machine Simple (Piqueuse)', 'ZZJUKI', '']]},
      {name: 'Matériels', fichier: 'INVENTAIRE_ESSAI.xlsx', rows: [[], [], ['Numéro', 'Référence', 'Stock Réel', 'Date Déclaration'], [1, 'Chaise essai', 10, 'SN : 1 du 01-01-2020'], [2, 'Imprimante essai', 2, 'SN : 2'], [9, 'Imprimante essai', 1, 'SN : 3']]},
      {name: 'Matière', fichier: 'INVENTAIRE_ESSAI.xlsx', rows: [[], ['', 'Réf. Article', 'Unité', 'Désignation', 'Fournisseur', 'Stock physique ', 'Prix Unit', 'Total'],
        ['FIL A COUDRE', 'ESS-FIL-A', 'Cone', 'Fil essai A 5000M', 'ZZCOATS', '', '', ''], ['FIL A COUDRE', 'FC-ZZ', 'Cone', 'Fil ZZ COL 1 5000M', 'ZZCOATS', 3, '', ''], ['FIL A COUDRE', 'FC-ZZ', 'Cone', 'Fil ZZ autre', 'ZZFILDEA', 2, '', ''],
        [], ['COLLE', 'Colle essai', 'ML', 'Colle essai 175', 'ZZPLAST', '', '', ''], ['ACC. FINITION', 'EAU ESSAI', 'Litre', '', '', '', '', ''], ['', '      ', '', '', '', '', '', '']]},
      {name: 'PRODUCTION', fichier: 'INVENTAIRE_ESSAI.xlsx', rows: [['Inventaire PRODUCTION', '', 'Société'], ['Pièces Finis'], ['Article', 'QTE', 'PRIX U', 'TOTAL'], ['PHARMA HOMME', '', '', 0]]},
      {name: 'STOCK PERCKO', fichier: 'Inventaire_ESSAI_PERCKO.xlsx', rows: [['Inventaire Matiere Percko'], ['Réf. Article', 'Unité', 'Désignation', 'Stock physique '], ['Tissu ', '', '', ''],
        ['ESSAI TISSU BLEU', 'ML', 'tissu bleu essai', 32.5], ['ESSAI TISSU ROUGE', 'ML', 'tissu rouge essai', ''], ['Velcro', 'Velcro', 'Velcro', 'Velcro'], ['VELCRO ESSAI', 'ML', 'Velcro essai 50mm', ''], ['Brassière', '', '', ''], ['Coques essai 80', 'Pc', '', '']]}];
    const A = invAnalyser(tek), L = (c) => A.articles.find(l => l.code === c || l.des === c), M = (n) => A.machines.find(m => m.n === n);
    ok('production : information seulement', A.infos.length === 1 && /aucune quantité/.test(A.infos[0].msg), A.infos);
    ok('matière : famille en colonne A → catégorie', L('FC-ZZ').cat === 'Fil' && L('Colle essai').cat === 'Colle' && L('EAU ESSAI').cat === 'Produits de finition', A.articles.map(l => l.code + ':' + l.cat));
    ok('même code, autre fournisseur : code proposé', A.articles.filter(l => l.code === 'FC-ZZ')[1].codeNouv === 'FC-ZZ-ZZFILDEA');
    ok('ligne vide / espaces ignorée', A.articles.filter(l => l.feuille === 'Matière').length === 5);
    ok('article existant (même code) : différence de fournisseur (GTM vide)', L('ESS-FIL-A').choix === 'ESS-FIL-A' && L('ESS-FIL-A').statut === 'identique' && L('ESS-FIL-A').diff.some(d => d.k === 'fourn' && d.vide), L('ESS-FIL-A'));
    ok('unités converties (fil compté en cônes, stocké en mètres ; ML → m, Pc → pièce)', L('FC-ZZ').u === 'm' && L('FC-ZZ').uFich === 'cône' && L('FC-ZZ').cond === 5000 && L('ESSAI TISSU ROUGE').u === 'm' && L('Coques essai 80').u === 'pièce', L('FC-ZZ'));
    ok('fil sans mètres dans la désignation : quantité non reprise (conditionnement inconnu)', A.articles.filter(l => l.code === 'FC-ZZ')[1].qArt === null && /conditionnement inconnu/.test(A.articles.filter(l => l.code === 'FC-ZZ')[1].msgsC.join()));
    ok('désignation des nouveaux articles en MAJUSCULES', L('FC-ZZ').desMaj === 'FIL ZZ COL 1 5000M' && L('Chaise essai').desMaj === 'CHAISE ESSAI');
    const tb = L('ESSAI TISSU BLEU');
    ok('PERCKO : sections, propriétaire PERCKO, article existant reconnu par la désignation', tb.pr === 'PERCKO' && tb.choix === 'ESS-TIS-B' && L('Coques essai 80').fam === 'Brassière', tb);
    ok('quantité comptée comparée au stock théorique (32,5 / 40 → −7,5)', tb.th === 40 && tb.ecart === -7.5);
    ok('plusieurs articles possibles → à choisir', L('VELCRO ESSAI').statut === 'choisir' && L('VELCRO ESSAI').cands.length === 2, L('VELCRO ESSAI'));
    ok('matériels : même désignation = un seul article, chaque ligne garde sa quantité (total 3)', L('Imprimante essai').q === 2 && L('Imprimante essai').qTot === 3 && A.articles.filter(l => l.des === 'Imprimante essai')[1].statut === 'doublon' && L('Chaise essai').codeNouv === 'MAT-CHAISE-ESSAI' && L('Chaise essai').cat === 'Matériel', L('Imprimante essai'));
    ok('machines : n° de série connu → existante', M(4).statut === 'existe' && M(4).choix === 'mB');
    ok('machines : presse Lotus sans n° de série au parc → à compléter', M(6).statut === 'completer' && M(6).choix === 'mA', M(6));
    ok('machines : nouvelle, en-tête répété ignoré, n° en double', M(5).statut === 'nouveau' && A.machines.length === 5 && M(9).doublon === 5 && M(5).type === 'couture', A.machines);
    // validation impossible tant qu'il reste une ligne « à choisir »
    let refus = ''; try { invAppliquer(A, {creer: true, completer: true, qte: true, machines: true, pr: 'PERCKO'}, 'essai', 'J1'); } catch (e) { refus = e.message; }
    ok('validation refusée tant qu\'une ligne est à choisir', /choisissez l'article/.test(refus), refus);
    const flous = A.articles.filter(l => l.statut === 'choisir' && !l.cands.length);
    ok('articles seulement ressemblants : jamais créés ni associés d\'office (à choisir)', flous.length > 0 && flous.every(l => l.choix === '' && l.proches.length && /ressemblant/.test(l.msgs.join())), flous.length);
    flous.forEach(l => { l.choix = '+'; invComparer(l, physParProp()); (l.lignesG || []).forEach(x => invComparer(x, physParProp())); });
    const v = L('VELCRO ESSAI'); v.choix = 'ESS-DBL-1'; invComparer(v, physParProp());
    let sansPr = ''; try { invAppliquer(A, {creer: true, qte: true}, 'essai', 'J0'); } catch (e) { sansPr = e.message; }
    ok('propriétaire obligatoire', /propriétaire/.test(sansPr), sansPr);
    const res = invAppliquer(A, {creer: true, completer: true, remplacer: false, qte: true, machines: true, pr: 'TEK-TREND'}, 'essai', 'J1');
    ok('inventaire TEK-TREND : rien d\'écrit pour PERCKO', !S.mat['ESSAI-TISSU-ROUGE'] && physParProp()['ESS-TIS-B'].PERCKO === 40);
    const res2 = invAppliquer(A, {creer: true, completer: true, remplacer: false, qte: true, machines: true, pr: 'PERCKO'}, 'essai', 'J1P'); res.crees += res2.crees;
    ok('articles créés (nouveaux seulement)', !!S.mat['FC-ZZ'] && !!S.mat['FC-ZZ-ZZFILDEA'] && !!S.mat['MAT-IMPRIMANTE-ESSAI'] && S.mat['ESSAI-TISSU-ROUGE'][1] === 'Tissu' && S.mat['ESSAI-TISSU-ROUGE'][0] === 'TISSU ROUGE ESSAI' && S.mat['FC-ZZ'][2] === 'm' && S.sp['FC-ZZ'].cond === 5000 && res.crees === A.articles.filter(l => l.choix === '+' && l.statut !== 'doublon').length, res);
    ok('fiches : propriétaire, fournisseur, familles PERCKO, déclaration', S.sp['FC-ZZ'].prop === 'TEK-TREND' && S.sp['FC-ZZ'].fourn === 'ZZCOATS' && S.sp['ESSAI-TISSU-ROUGE'].prop === 'PERCKO' && S.sp['ESSAI-TISSU-ROUGE'].pfam[0] === 'Sous-vêtements' && S.sp['COQUES-ESSAI-80'].pfam[0] === 'Brassière' && /SN : 2 ; SN : 3/.test(S.sp['MAT-IMPRIMANTE-ESSAI'].decl), S.sp['MAT-IMPRIMANTE-ESSAI']);
    ok('fiche existante complétée (fournisseur vide), unité inchangée, désignation en MAJUSCULES', S.sp['ESS-FIL-A'].fourn === 'ZZCOATS' && S.mat['ESS-FIL-A'][2] === 'cône' && S.mat['ESS-FIL-A'][0] === 'FIL ESSAI A 5000M' && S.mat['ESS-DBL-1'][0] === 'VELCRO ESSAI' && S.sp['ESS-TIS-B'].fourn === 'FOURN1', S.mat['ESS-FIL-A']);
    const pp = physParProp();
    ok('déclarations : une entrée de stock par ligne (traçabilité)', Object.values(S.mv).filter(m => m.ref === 'MAT-IMPRIMANTE-ESSAI').map(m => m.q + ':' + m.com).sort().join() === '1:Déclaration SN : 3,2:Déclaration SN : 2');
    ok('quantités : stock initial pour les nouveaux (cônes × 5000 m), ajustement d\'inventaire pour les existants', pp['MAT-IMPRIMANTE-ESSAI']['TEK-TREND'] === 3 && pp['FC-ZZ']['TEK-TREND'] === 15000 && !pp['FC-ZZ-ZZFILDEA'] && pp['ESS-TIS-B'].PERCKO === 32.5 && Object.values(S.mv).some(m => m.ref === 'ESS-TIS-B' && m.t === 'A' && m.st === 'inventaire' && m.q === -7.5), pp['ESS-TIS-B']);
    ok('quantités vides : rien d\'inventé', !pp['ESSAI-TISSU-ROUGE'] && !pp['ESS-FIL-A']);
    ok('nouvelles catégories ajoutées aux paramètres', stkCats().indexOf('Produits de finition') >= 0 && stkCats().indexOf('Matériel') >= 0);
    const parc = store.tek_machines, nouv = Object.values(parc).filter(m => m.serie === 'NEW-777');
    ok('machines : nouvelle ajoutée au parc, presse complétée, existante inchangée', nouv.length === 1 && nouv[0].marque === 'ZZJUKI' && nouv[0].type === 'couture' && parc.mA.serie === 'LOT-9' && parc.mB.nom === 'Surjet essai' && Object.keys(parc).length === 4, parc);
    let deux = ''; try { invAppliquer(A, {creer: true, qte: true, pr: 'TEK-TREND'}, 'essai', 'J1'); } catch (e) { deux = e.message; }
    ok('même inventaire enregistré une seule fois', /déjà enregistré/.test(deux), deux);
    // feuille de comptage : rechargée → comparée et ajustée
    let grille = null; const sv = window.xlsxBuild, sf = window.saveFile; window.xlsxBuild = (sh) => { grille = sh[0].grid; return new Blob(['x']); }; window.saveFile = () => {};
    ui.invF = {pr: 'PERCKO'}; invFeuilleComptage(); window.xlsxBuild = sv; window.saveFile = sf;
    const lignes = grille.rows.map(r => (r.cells || []).map(c => c ? c.v : ''));
    ok('feuille de comptage : en-têtes et stock théorique, filtrée par propriétaire', lignes[3].join('|') === 'Code|Désignation|Catégorie|Propriétaire|Unité|Emplacement|Stock théorique|Stock compté|Écart' && lignes.slice(4).every(l => l[3] === 'PERCKO') && /^IF\(H5=""/.test(grille.rows[4].cells[8].f), lignes.slice(3, 6));
    const tis = lignes.findIndex(l => l[0] === 'ESS-TIS-B'); lignes[tis][7] = 30;
    const A2 = invAnalyser([{name: 'Comptage', fichier: 'Feuille_comptage.xlsx', rows: lignes}]), t2 = A2.articles.find(l => l.code === 'ESS-TIS-B');
    ok('feuille de comptage rechargée : article reconnu, écart calculé', t2.choix === 'ESS-TIS-B' && t2.pr === 'PERCKO' && t2.ecart === -2.5 && A2.articles.filter(l => l.statut === 'nouveau').length === 0, t2);
    // fichier corrigé avec « Code GTM » : correspondance directe, cônes convertis en mètres
    const A3 = invAnalyser([{name: 'Matières TEK-TREND', fichier: 'Proposition.xlsx', rows: [['Proposition'], [], ['Code GTM', 'Code fichier', 'Désignation', 'Unité', 'Fournisseur', 'Propriétaire', 'Catégorie', 'Stock physique', 'Remarque'],
      ['FIL-ESS-120', 'FC-OLD', 'COATS ESSAI 120 5000M', 'Cone', 'ZZCOATS', 'TEK-TREND', 'Fil', 2, 'sûr'], ['FIL-NEUF-1', 'FX-1', 'FIL NEUF 10000M', 'Cone', 'ZZF', 'TEK-TREND', 'Fil', '', 'nouveau']]}]);
    const g1 = A3.articles[0], g2 = A3.articles[1];
    ok('fichier corrigé : « Code GTM » reconnu, 2 cônes × 5000 = 10000 m', g1.choix === 'FIL-ESS-120' && g1.qArt === 10000 && g1.refF === 'FC-OLD' && g2.choix === '+' && g2.codeNouv === 'FIL-NEUF-1' && g2.cond === 10000, [g1, g2]);
    // désignations en majuscules : un tissu garde son nom de coupe
    stkMettreMajuscules('ESS-TIS-C');
    ok('tissu en majuscules : nom de coupe conservé (lien nomenclature)', S.mat['ESS-TIS-C'][0] === 'TISSU VERT ESSAI' && refTissu('Tissu Vert essai', true) === 'ESS-TIS-C');
    // deux feuilles de comptage : TEK-TREND et PERCKO
    let feuilles = null; window.xlsxBuild = (sh) => { feuilles = sh; return new Blob(['x']); }; window.saveFile = () => {};
    ui.invF = {}; invFeuilleComptage(); window.xlsxBuild = sv; window.saveFile = sf;
    const rowsOf = (sh) => sh.grid.rows.slice(4).map(r => r.cells[3].v);
    ok('feuilles de comptage séparées : TEK-TREND puis PERCKO, sans mélange', feuilles.map(f => f.name).join() === 'TEK-TREND,PERCKO' && rowsOf(feuilles[0]).every(x => x === 'TEK-TREND') && rowsOf(feuilles[1]).every(x => x === 'PERCKO'), feuilles.map(f => f.name));
    // comptage à l'écran
    localStorage.setItem('gtm_inv_brouillon', JSON.stringify({'FC-ZZ|TEK-TREND': '5', 'MAT-CHAISE-ESSAI|TEK-TREND': '10'}));
    ui.stk = 'inv'; ui.invVue = 'compter'; ui.invF = {}; render();
    const champs = document.querySelectorAll('.s2-inv-q').length;
    [...document.querySelectorAll('#view button')].find(x => /Valider le comptage/.test(x.textContent)).click();
    [...document.querySelectorAll('.s2-modale button')].find(x => /Confirmer/.test(x.textContent)).click();
    ok('comptage à l\'écran : TEK-TREND seul, seul l\'écart est régularisé (FC-ZZ 15000 → 5)', champs > 3 && !/ESS-TIS-B/.test(document.getElementById('view').innerText) && physParProp()['FC-ZZ']['TEK-TREND'] === 5 && physParProp()['MAT-CHAISE-ESSAI']['TEK-TREND'] === 10 && localStorage.getItem('gtm_inv_brouillon') === '{}', champs);
    // écrans
    const ecr = {}; ui.invImp = {A: invAnalyser(tek), nom: 'essai', jeton: 'J2', f: '', pr: ''}; ui.invVue = 'imp'; stockAller('inv');
    ok('écran import : propriétaire demandé avant tout', /Quel inventaire/.test(document.getElementById('view').innerText) && !/Valider l'inventaire/.test(document.getElementById('view').innerText)); ui.invImp.pr = 'TEK-TREND';
    [['inv', 'imp'], ['inv', 'hist'], ['mach']].forEach(([sec, vue]) => { ui.invVue = vue; stockAller(sec); ecr[sec + (vue || '')] = document.getElementById('view').innerText; });
    ok('quantités jamais cochées d\'office', ui.invImp.opt && ui.invImp.opt.qte === false);
    ok('écran import : comparaison, compteurs, machines', /Comparaison · TEK-TREND · essai/.test(ecr.invimp) && /nouveaux articles/.test(ecr.invimp) && /Machines \(5\)/i.test(ecr.invimp) && /aucune quantité remplie/.test(ecr.invimp), (ecr.invimp.match(/Machines[^\n]*/g) || []).join(' / '));
    ok('écran historique', /Historique des inventaires/.test(ecr.invhist) && /essai/.test(ecr.invhist));
    ok('écran machines et matériels', /Machines \(4\)/.test(ecr.mach) && /NEW-777/.test(ecr.mach) && /Matériels \(2\)/.test(ecr.mach) && /IMPRIMANTE ESSAI/.test(ecr.mach), ecr.mach.slice(0, 400));
    ok('machines : deux états seulement, bouton marche / arrêt', /En marche/.test(ecr.mach) && /À l'arrêt/.test(ecr.mach) && !/En panne|En maintenance|En service/.test(ecr.mach) && /Remettre en marche/.test(ecr.mach));
    ok('maintenance masquée du menu, écran et données conservés', !STK_SECS.some(s => s[0] === 'maint')); { const v = document.createElement('div'); document.body.appendChild(v); s2Maintenance(v); ecr.maint = v.innerText; v.remove(); }
    ok('écran maintenance : pannes et arrêt en cours par machine', /Surjet essai/.test(ecr.maint) && /Arrêtée/.test(ecr.maint), ecr.maint.slice(0, 300));
    return out;
  });
  // lecture Excel : cellules fusionnées recopiées
  const fus = await p.evaluate(async () => {
    await chargerXLSX(); const ws = XLSX.utils.aoa_to_sheet([['', 'Réf. Article', 'Unité', 'Désignation'], ['ACCESSOIRES', 'A1', 'PC', 'Boutons'], ['', 'A2', '', ''], ['', 'A3', '', '']]);
    ws['!merges'] = [{s: {r: 1, c: 0}, e: {r: 3, c: 0}}, {s: {r: 1, c: 2}, e: {r: 3, c: 2}}]; const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Matière');
    const f = new File([XLSX.write(wb, {type: 'array', bookType: 'xlsx'})], 'essai.xlsx'), sh = await lireInventaireXLSX(f);
    return sh[0].rows.slice(1).map(r => r[0] + '/' + r[2]).join(',');
  });
  R.push(['lecture Excel : cellules fusionnées recopiées (famille, unité)', fus === 'ACCESSOIRES/PC,ACCESSOIRES/PC,ACCESSOIRES/PC', fus]);
  R.push(['aucune erreur JavaScript', err.length === 0, JSON.stringify(err.slice(0, 3))]);
  let ko = 0; R.forEach(([l, c, d]) => { console.log((c ? 'ok   ' : 'ÉCHEC ') + l + (c || !d ? '' : ' — ' + d)); if (!c) ko++; });
  await b.close(); s.close(); process.exit(ko ? 1 : 0);
})();
