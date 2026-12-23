#!/usr/bin/env node
// Fiabilisation de la gestion de stock (23/12/2026) : scénarios métier obligatoires 1 à 17, avec données fictives.
// (18 à 22 — synchronisation, hors connexion, ancienne session, droits — : stock-synchro.js, sur l'émulateur Firebase.)
// Chaque ligne : scénario, résultat attendu, résultat obtenu. RAPPORT=/tmp/x.json écrit aussi le tableau.
// Lancement (dans tests/) : node stock-fiabilite.js
'use strict';
const {chromium} = require('playwright'); const serveur = require(__dirname + '/serveur.js');
(async () => {
  const s = serveur.demarrer(8793), b = await chromium.launch(), p = await b.newPage({viewport: {width: 1366, height: 900}}), err = [];
  p.on('pageerror', e => err.push(e.message));
  await p.route(u => !String(u).startsWith('http://localhost'), r => r.abort());
  await p.goto('http://localhost:8793/suivi-commandes.html?vue=stock'); await p.waitForFunction(() => typeof invAnalyser === 'function' && typeof douaneFiger === 'function' && !!S.mat && !!S.sp && !!S.lines);
  const R = await p.evaluate(() => {
    const out = [], T = (n, sc, attendu, obtenu, ok) => out.push({n, sc, attendu, obtenu: typeof obtenu === 'string' ? obtenu : JSON.stringify(obtenu), ok: ok === undefined ? JSON.stringify(attendu) === JSON.stringify(obtenu) : !!ok});
    const non = fn => { try { fn(); return 'ACCEPTÉ'; } catch (e) { return 'refusé : ' + e.message; } }, refuse = x => x.indexOf('refusé') === 0;
    const ph = (r, pr) => ((physParProp()[r] || {})[pr]) || 0;
    let nj = 0; const j = () => 'T' + (++nj);
    // articles fictifs
    const A = (r, d, f, u, pr, x) => { S.mat[r] = [d, f, u]; S.sp[r] = Object.assign({prop: pr}, x || {}); };
    A('ZP-VELCRO', 'VELCRO ESSAI', 'Accessoire', 'm', 'PERCKO', {fourn: 'FZ'}); A('ZT-VELCRO', 'VELCRO ESSAI', 'Accessoire', 'm', 'TEK-TREND', {fourn: 'FZ'});
    A('ZP-PACK', 'PACK ESSAI', 'Packaging', 'pièce', 'PERCKO', {seuil: 20, fourn: 'FZ'}); A('ZT-LAM', 'LAMINETTE ESSAI', 'Accessoire', 'kg', 'TEK-TREND', {fourn: 'FZ'}); A('ZT-HUILE', 'HUILE ESSAI', 'Accessoire', 'litre', 'TEK-TREND');
    // modèle fictif : 3 tailles, marge de coupe +5
    ['S', 'M', 'L'].forEach(z => S.nomen.push({model: 'ZZMOD', lib: 'ZZ MODELE', size: z, t1: '', t2: '', cc: 0, ca: 0, ca2: 0, colle: 0}));
    S.bom['ZZ MODELE'] = [['ZP-VELCRO', '*', 0.5, 'CONF'], ['ZP-PACK', '*', 1, 'EMB'], ['ZT-LAM', '*', 0.00274, 'CONF']];
    S.rules.push({model: 'ZZMOD', s1: 1000, m1: 5, s2: 2000, m2: 5, m3: 5});
    const cmd = (lot, q) => { Object.keys(q).forEach(z => S.lines.push({id: lot + z, lot, year: 2026, client: 'NEOLYS', model: 'ZZMOD', lib: 'ZZ MODELE', size: z, qty: q[z], cc: 0})); S.lots[lot] = {ready: '2026-12-01', received: '2026-11-30'}; coefFiger(lot); };
    const bes = (lot, r) => ((besoinsMatieres(lot)[r] || {}).tot) || 0, ach = r => { const P = propositionsAchat(etatStock()); return Object.keys(P).reduce((t, k) => t.concat(P[k]), []).find(x => x.ref === r); };

    // 1 — PERCKO
    cmd('ZK1', {M: 95});   // 100 à couper : velcro 50 m, pack 100, laminette 0,274 kg
    enregistrerReception('', '2026-12-02', 'BL1', {'ZP-VELCRO': 80, 'ZP-PACK': 150}, j());
    enregistrerSortie('S', 'ZK1', 'CONF', '2026-12-03', '', '', {'ZP-VELCRO': 50}, false, j());
    enregistrerSortie('R', 'ZK1', 'CONF', '2026-12-04', '', 'reste', {'ZP-VELCRO': 8}, false, j());
    T(1, 'PERCKO : entrée 80, sortie 50, retour 8', {stock: 38, conso: 42, tek: 0}, {stock: ph('ZP-VELCRO', 'PERCKO'), conso: consoReelleLot('ZK1')['ZP-VELCRO'].conso, tek: ph('ZP-VELCRO', 'TEK-TREND')});
    const m1 = mvListe().find(m => m.ref === 'ZP-VELCRO' && m.t === 'S');
    T(1, 'Chaque mouvement garde article, désignation, propriétaire, type, quantité, unité, date, commande, auteur', 'tous présents', ['ref', 'des', 'pr', 't', 'q', 'un', 'd', 'lot', 'et', 'ts'].filter(k => m1[k] === undefined).join() || 'tous présents');
    // 2 — TEK-TREND
    enregistrerReception('', '2026-12-02', 'BL2', {'ZT-LAM': 1, 'ZT-HUILE': 10}, j());
    enregistrerSortie('S', 'ZK1', 'CONF', '2026-12-03', '', '', {'ZT-LAM': 0.274}, false, j());
    enregistrerSortie('R', 'ZK1', 'CONF', '2026-12-04', '', 'reste', {'ZT-LAM': 0.024}, false, j());
    T(2, 'TEK-TREND : entrée 1 kg, sortie 0,274, retour 0,024', {stock: 0.75, percko: 0}, {stock: ph('ZT-LAM', 'TEK-TREND'), percko: ph('ZT-LAM', 'PERCKO')});
    // 3 — même désignation
    enregistrerReception('', '2026-12-02', 'BL3', {'ZT-VELCRO': 30}, j());
    T(3, 'Même désignation, deux propriétaires : stocks indépendants', {percko: 38, tek: 30}, {percko: physProprio()['ZP-VELCRO'], tek: physProprio()['ZT-VELCRO']});
    const autre = {t: 'E', ref: 'ZP-VELCRO', q: 5, pr: 'TEK-TREND', d: today()}; let x = refusMouvement(autre);
    T(3, 'Entrée TEK-TREND sur un article PERCKO', 'refusée', x, /appartient à PERCKO/.test(x));
    // 4 — sortie supérieure au disponible
    x = non(() => enregistrerSortie('S', 'ZK1', 'EMB', '2026-12-05', '', 'essai', {'ZP-PACK': 151}, true, j())); T(4, 'Sortie de 151 packs, 150 disponibles (même en « forçant »)', 'refusée', x, refuse(x) && /150/.test(x));
    x = refusMouvement({t: 'S', st: 'conso', ref: 'ZT-HUILE', q: 11, pr: 'TEK-TREND', d: today()}); T(4, 'Sortie hors commande de 11 L, 10 disponibles', 'refusée', x, /insuffisant/.test(x));
    S.mv.zq = {id: 'zq', t: 'Q', ref: 'ZP-PACK', q: 60, d: '2026-12-05', pr: 'PERCKO', ts: 1};
    x = non(() => enregistrerSortie('S', 'ZK1', 'EMB', '2026-12-05', '', '', {'ZP-PACK': 100}, false, j())); T(4, 'Quarantaine de 60 exclue : sortie de 100 sur 150', 'refusée (90 disponibles)', x, refuse(x) && /90/.test(x)); delete S.mv.zq;
    // 5 — double sortie
    const jt = j(); enregistrerSortie('S', 'ZK1', 'EMB', '2026-12-05', '', '', {'ZP-PACK': 100}, false, jt);
    x = non(() => enregistrerSortie('S', 'ZK1', 'EMB', '2026-12-05', '', '', {'ZP-PACK': 100}, false, jt)); T(5, 'Même sortie envoyée deux fois', 'refusée, stock 50', x + ' ; stock ' + ph('ZP-PACK', 'PERCKO'), refuse(x) && ph('ZP-PACK', 'PERCKO') === 50);
    x = non(() => enregistrerSortie('S', 'ZK1', 'EMB', '2026-12-05', '', '', {'ZP-PACK': 10}, false, j())); T(5, 'Nouvelle sortie alors que le besoin est déjà servi, sans motif', 'refusée', x, refuse(x) && /dépasse le besoin/.test(x));
    const jt2 = j(), dbl = () => enregistrerSortie('S', 'ZK1', 'EMB', '2026-12-05', '', 'packs abîmés', {'ZP-PACK': 10}, false, jt2); dbl(); x = non(dbl);
    T(5, 'Double appui sur « Valider » (même opération, stock suffisant)', 'une seule écriture, stock 40', x + ' ; stock ' + ph('ZP-PACK', 'PERCKO'), /Déjà enregistré/.test(x) && ph('ZP-PACK', 'PERCKO') === 40); annulerMouvement(jt2 + '-0', 'essai');
    cmd('ZK2', {M: 15}); x = refusMouvement({t: 'S', st: 'autre', ref: 'ZP-PACK', q: 5, pr: 'PERCKO', d: today(), motif: 'x'}); T(5, 'Sortie libre d\'une matière attendue par une commande', 'refusée', x, /Sortie pour une commande/.test(x));
    x = non(() => enregistrerReception('', '2026-12-02', 'BL1', {'ZP-PACK': 150}, j())); T(5, 'Même bon de livraison saisi deux fois', 'refusé', x, refuse(x));
    // 6 — retour
    x = non(() => enregistrerSortie('R', 'ZK1', 'CONF', '2026-12-06', '', '', {'ZP-VELCRO': 43}, false, j())); T(6, 'Retour de 43 m, 42 sortis non retournés', 'refusé', x, refuse(x) && /42/.test(x));
    x = refusMouvement({t: 'R', ref: 'ZT-HUILE', q: 1, pr: 'TEK-TREND', d: today(), motif: 'x'}); T(6, 'Retour libre sans sortie d\'origine', 'refusé', x, /Retour supérieur/.test(x));
    T(6, 'Propriétaire du retour = celui de la sortie', 'PERCKO', mvListe().find(m => m.t === 'R' && m.ref === 'ZP-VELCRO').pr);
    // 7 — annulations
    const sV = mvListe().find(m => m.t === 'S' && m.ref === 'ZP-VELCRO'), rV = mvListe().find(m => m.t === 'R' && m.ref === 'ZP-VELCRO'), eV = mvListe().find(m => m.t === 'E' && m.ref === 'ZP-VELCRO');
    x = non(() => annulerMouvement(sV.id, 'erreur')); T(7, 'Annuler la sortie avant son retour', 'refusé', x, refuse(x) && /annulez d'abord le retour/.test(x));
    x = non(() => annulerMouvement(eV.id, 'erreur')); T(7, 'Annuler une réception déjà consommée', 'refusé (stock négatif évité)', x, refuse(x));
    x = non(() => annulerMouvement(rV.id, '')); T(7, 'Annuler sans motif', 'refusé', x, refuse(x) && /motif/.test(x));
    annulerMouvement(rV.id, 'erreur de saisie'); annulerMouvement(sV.id, 'erreur de saisie');
    T(7, 'Retour puis sortie annulés, historique conservé', {stock: 80, gardes: true, conso: 0}, {stock: ph('ZP-VELCRO', 'PERCKO'), gardes: !!S.mv[sV.id] && !!S.mv[rV.id] && !!S.mv[sV.id + '-X'], conso: consoReelleLot('ZK1')['ZP-VELCRO'].conso});
    x = non(() => annulerMouvement(sV.id, 'encore')); T(7, 'Annuler deux fois', 'refusé', x, refuse(x));
    // 8 — clôture
    enregistrerSortie('S', 'ZK1', 'CONF', '2026-12-07', '', '', {'ZP-VELCRO': 50}, false, j()); cloturerStockLot('ZK1', true, j());
    x = non(() => enregistrerSortie('S', 'ZK1', 'CONF', '2026-12-08', '', 'x', {'ZP-VELCRO': 1}, false, j())); T(8, 'Sortie après clôture', 'refusée', x, refuse(x) && /clôturée/.test(x));
    const sC = mvListe().find(m => m.t === 'S' && m.lot === 'ZK1' && m.ref === 'ZP-VELCRO' && !m.corr && !mvAnnule(m.id)); x = non(() => annulerMouvement(sC.id, 'x')); T(8, 'Annuler une sortie d\'une commande clôturée', 'refusé', x, refuse(x) && /clôturée/.test(x));
    x = non(() => rouvrirStockLot('ZK1', '')); T(8, 'Réouverture sans motif', 'refusée', x, refuse(x));
    rouvrirStockLot('ZK1', 'complément oublié'); const h = S.lots.ZK1.stkClosHist[0];
    T(8, 'Réouverture motivée : date, motif et anciennes valeurs gardés', {ouvert: true, motif: 'complément oublié', conso: 50}, {ouvert: lotStockOuvert('ZK1'), motif: h.rouvert.motif, conso: h.lignes['ZP-VELCRO'].conso}); cloturerStockLot('ZK1', true, j());
    // 9 — réservations
    S.mv.ze = {id: 'ze', t: 'E', ref: 'ZP-PACK', q: 100, d: '2026-12-08', pr: 'PERCKO', ts: 2};   // stock 150
    S.lines.find(l => l.lot === 'ZK2').qty = 95; reserverLot('ZK2', j(), false); const res1 = reservesLot('ZK2')['ZP-PACK'];
    S.lines.find(l => l.lot === 'ZK2').qty = 20;
    T(9, 'Commande réduite de 95 à 20 : réservation 100 → besoin 25', {avant: 100, apres: 25, surplus: 75, dispo: 125}, {avant: res1, apres: reservesLot('ZK2')['ZP-PACK'], surplus: surplusReserve('ZK2')['ZP-PACK'], dispo: etatStock().arts.find(a => a.ref === 'ZP-PACK').dispo});
    ajusterReservations('ZK2', j()); T(9, 'Surplus libéré dans l\'historique', {reserve: 25, surplus: 0}, {reserve: reservesLot('ZK2')['ZP-PACK'], surplus: surplusReserve('ZK2')['ZP-PACK'] || 0});
    S.mv.zq2 = {id: 'zq2', t: 'Q', ref: 'ZP-PACK', q: 120, d: '2026-12-08', pr: 'PERCKO', ts: 3}; cmd('ZK3', {M: 45}); reserverLot('ZK3', j(), false);
    T(9, 'Réservation hors quarantaine (150 − 120 − 25 réservés = 5)', 5, reservesLot('ZK3')['ZP-PACK']); delete S.mv.zq2;
    reserverLot('ZK3', j(), true); reserverLot('ZK2', j(), true); T(9, 'Libération', 0, reservesTotales()['ZP-PACK'] || 0); delete S.lots.ZK3; S.lines = S.lines.filter(l => l.lot !== 'ZK3');
    cmd('ZK7', {M: 95}); enregistrerSortie('S', 'ZK7', 'EMB', today(), '', '', {'ZP-PACK': 40}, false, j()); reserverLot('ZK7', j(), false); const r7 = [reservesLot('ZK7')['ZP-PACK']]; const js7 = j(); enregistrerSortie('S', 'ZK7', 'EMB', today(), '', '', {'ZP-PACK': 25}, false, js7); r7.push(reservesLot('ZK7')['ZP-PACK']); annulerMouvement(js7 + '-0', 'x'); r7.push(reservesLot('ZK7')['ZP-PACK']);
    T(9, 'Réservation faite après une première sortie de 40 : reste 60 ; sortie de 25 → 35 ; annulée → 60', [60, 35, 60], r7); reserverLot('ZK7', j(), true); mvListe().filter(m => m.lot === 'ZK7' && m.t === 'S' && !m.corr && !mvAnnule(m.id)).forEach(m => annulerMouvement(m.id, 'x')); delete S.lots.ZK7; S.lines = S.lines.filter(l => l.lot !== 'ZK7');
    // 10 — taille à 0
    cmd('ZK4', {S: 30, M: 0}); T(10, 'Taille M à 0 : ni pièce à couper ni marge', {M: 0, S: 35, pack: 35}, {M: cutQty(0, 'ZZMOD', 'ZK4'), S: cutQty(30, 'ZZMOD', 'ZK4'), pack: bes('ZK4', 'ZP-PACK')});
    S.lines.push({id: 'ZK4X', lot: 'ZK4', year: 2026, client: 'NEOLYS', model: 'ZZMOD', lib: 'ZZ MODELE', size: 'XXXL', qty: 10, cc: 0});
    T(10, 'Taille absente de la nomenclature : signalée', ['ZZ MODELE XXXL'], taillesInconnues('ZK4')); S.lines = S.lines.filter(l => l.id !== 'ZK4X');
    // 11 — nomenclature et marges figées
    const av = bes('ZK4', 'ZP-PACK'); S.bom['ZZ MODELE'][1][2] = 3; S.rules.find(r => r.model === 'ZZMOD').m1 = 50;
    T(11, 'Consommation ×3 et marge +50 après validation : besoin inchangé', av, bes('ZK4', 'ZP-PACK')); cmd('ZK5', {M: 10}); T(11, 'Nouvelle commande : nouvelles valeurs (60 × 3)', 180, bes('ZK5', 'ZP-PACK'));
    coefFiger('ZK4', 'nouvelle nomenclature'); T(11, 'Mise à jour volontaire : anciennes valeurs conservées', {motif: 'nouvelle nomenclature', ancien: 1, marge: 5}, {motif: S.lots.ZK4.coef.hist[0].motif, ancien: S.lots.ZK4.coef.hist[0].bom['ZZ MODELE'][1][2], marge: S.lots.ZK4.coef.hist[0].rules.find(r => r.model === 'ZZMOD').m1});
    S.bom['ZZ MODELE'][1][2] = 1; S.rules.find(r => r.model === 'ZZMOD').m1 = 5; ['ZK4', 'ZK5'].forEach(l => { delete S.lots[l]; S.lines = S.lines.filter(y => y.lot !== l); });
    // 12 — changement de propriétaire
    x = non(() => changementProp('ZT-HUILE', 'PERCKO', 'cession')); T(12, 'Changer le propriétaire avec 10 L en stock', 'refusé (aucun transfert silencieux)', x, refuse(x) && /il reste/.test(x));
    enregistrerAjustement('A', 'ZT-HUILE', -10, today(), 'fin de stock'); x = non(() => changementProp('ZT-HUILE', 'PERCKO', '')); T(12, 'Stock à 0 mais sans motif', 'refusé', x, refuse(x));
    S.mv.zold = {id: 'zold', t: 'E', ref: 'ZT-HUILE', q: 4, d: '2026-01-01', ts: 1}; S.mv.zold2 = {id: 'zold2', t: 'P', ref: 'ZT-HUILE', q: 4, d: '2026-01-02', ts: 1};   // anciens mouvements sans propriétaire
    const avMv = JSON.stringify(mvListe().filter(m => m.ref === 'ZT-HUILE')); spEcrire('ZT-HUILE', Object.assign({}, S.sp['ZT-HUILE'], changementProp('ZT-HUILE', 'PERCKO', 'cession'), {prop: 'PERCKO'}), 'cession');
    T(12, 'Changement motivé : anciens mouvements intacts et toujours TEK-TREND', {intacts: true, anciens: ['TEK-TREND'], nouveau: 'PERCKO'}, {intacts: avMv === JSON.stringify(mvListe().filter(m => m.ref === 'ZT-HUILE')), anciens: [...new Set(mvListe().filter(m => m.ref === 'ZT-HUILE').map(mvProp))], nouveau: propDe('ZT-HUILE')});
    const hi = Object.values(S.hi).filter(y => y.ref === 'ZT-HUILE').pop(); T(12, 'Historique : ancienne valeur, nouvelle valeur, motif', {a: 'TEK-TREND', n: 'PERCKO', motif: 'cession'}, {a: hi.ch.find(c => c.c === 'Propriétaire').a, n: hi.ch.find(c => c.c === 'Propriétaire').n, motif: hi.motif});
    // 13 — import Excel « Stock complet »
    const C = STOCK_COMPLET_COLS, L = (r, o) => C.map(c => c === 'Référence' ? r : (o[c] === undefined ? '' : o[c])), Q = 'Stock physique compté', TH = 'Stock théorique (information)', D = 'Exporté le', auj = horodatage(), pv = ph('ZP-VELCRO', 'PERCKO'), pk = ph('ZP-PACK', 'PERCKO');
    const X = stockCompletAnalyser([{name: 'x', rows: [C, L('ZP-VELCRO', {[Q]: '', [TH]: pv, [D]: auj}), L('ZP-PACK', {[Q]: 'non compté', [TH]: pk, [D]: auj}), L('ZT-LAM', {[Q]: '1 500,5', [TH]: 0.75, [D]: auj, Fournisseur: 'NOUVF'}),
      L('ZT-VELCRO', {[Q]: 100, [TH]: 70, [D]: '2026-11-01 08:00:00'}), L('ZT-HUILE', {[Q]: 3}), L('ZT-HUILE', {[Q]: 9}), L('ZX-NEUF', {Désignation: 'ARTICLE NEUF ESSAI', 'Famille matière': 'Accessoire', Unité: 'm', Propriétaire: 'PERCKO', [Q]: 12}),
      L('ZX-FLOU', {Désignation: 'Velcro essai', 'Famille matière': 'Accessoire', Unité: 'm', Propriétaire: 'PERCKO'}), L('ZX-INCONNU', {})]}], 'essai.xlsx'), l = r => X.lignes.find(y => y.ref === r);
    T(13, 'Quantité vide', 'aucun changement', l('ZP-VELCRO').q === null && l('ZP-VELCRO').st === 'identique' ? 'aucun changement' : l('ZP-VELCRO'));
    T(13, 'Quantité en texte (« non compté »)', 'ignorée, jamais 0', (l('ZP-PACK').q === null ? 'ignorée' : 'q=' + l('ZP-PACK').q) + ' : ' + l('ZP-PACK').msgs[0], l('ZP-PACK').q === null && /ne devient pas 0/.test(l('ZP-PACK').msgs[0]));
    T(13, '« 1 500,5 » lu correctement', 1500.5, l('ZT-LAM').q); T(13, 'Référence en double', 'aucune ligne reprise', X.lignes.filter(y => y.ref === 'ZT-HUILE').every(y => y.st === 'doublon' && y.q === null) ? 'aucune ligne reprise' : 'reprise');
    T(13, 'Ancienne quantité (stock changé depuis l\'export)', 'signalée', l('ZT-VELCRO').msgs.join(), l('ZT-VELCRO').perime && /a changé/.test(l('ZT-VELCRO').msgs.join())); T(13, 'Fichier exporté avant aujourd\'hui', 'avertissement', X.avert.join(), /exporté le/.test(X.avert.join()));
    T(13, 'Nouveau / ambigu / non reconnu distingués', ['nouveau', 'ambigu', 'inconnu'], ['ZX-NEUF', 'ZX-FLOU', 'ZX-INCONNU'].map(r => l(r).st)); T(13, 'Aucune quantité ni création cochée d\'office', 0, X.lignes.filter(y => y.okQ || (y.st === 'nouveau' && y.okF)).length);
    const rA = stockCompletAppliquer(X, '', 'ZI1'); T(13, 'Validation sans cocher de quantité : fiche seule modifiée', {fiches: 1, qte: 0, stock: 0.75, fourn: 'NOUVF'}, {fiches: rA.fiches, qte: rA.qte, stock: ph('ZT-LAM', 'TEK-TREND'), fourn: S.sp['ZT-LAM'].fourn});
    const Y = stockCompletAnalyser([{name: 'x', rows: [C, L('ZT-LAM', {[Q]: 2, [TH]: 0.75, [D]: auj, Fournisseur: 'F3'}), L('ZX-NEUF', {Désignation: 'ARTICLE NEUF ESSAI', 'Famille matière': 'Accessoire', Unité: 'm', Propriétaire: 'PERCKO', [Q]: 12})]}], 'e2.xlsx'); Y.lignes.forEach(y => { y.okF = y.okQ = true; }); stockCompletAppliquer(Y, 'comptage', 'ZI2');
    const ap = [ph('ZT-LAM', 'TEK-TREND'), ph('ZX-NEUF', 'PERCKO'), S.sp['ZT-LAM'].fourn]; const rr = stockCompletRestaurer('xls-ZI2', 'mauvais fichier');
    T(13, 'Import validé puis restauré', {ap: [2, 12, 'F3'], stock: 0.75, neuf: 0, fourn: 'NOUVF', inactif: true, non: 0}, {ap, stock: ph('ZT-LAM', 'TEK-TREND'), neuf: ph('ZX-NEUF', 'PERCKO'), fourn: S.sp['ZT-LAM'].fourn, inactif: !stkActif('ZX-NEUF'), non: rr.non.length});
    // 14 — inventaires
    const tete = ['Code GTM', 'Désignation', 'Unité', 'Propriétaire', 'Stock physique'], I = invAnalyser([{name: 'Inv', fichier: 'i.xlsx', rows: [['Inventaire'], tete, ['ZP-VELCRO', 'VELCRO ESSAI', 'm', 'PERCKO', 25], ['ZT-VELCRO', 'VELCRO ESSAI', 'm', 'TEK-TREND', 28], ['ZP-PACK', 'PACK ESSAI', 'pièce', 'TEK-TREND', 7]]}]);
    x = non(() => invAppliquer(I, {qte: true, creer: true}, 'i', 'ZV0')); T(14, 'Inventaire sans propriétaire choisi', 'refusé', x, refuse(x));
    T(14, 'Écart théorique / compté montré avant validation', [30, 28, -2], [I.articles[1].th, I.articles[1].q, I.articles[1].ecart]); T(14, 'Article PERCKO compté dans l\'inventaire TEK-TREND', 'jamais associé', I.articles[2].choix === 'ZP-PACK' ? 'associé' : 'jamais associé');
    I.articles[2].ignorer = true; invAppliquer(I, {qte: true, creer: false, completer: false, majuscules: false, pr: 'TEK-TREND'}, 'i', 'ZV1'); T(14, 'Inventaire TEK-TREND validé : PERCKO inchangé', {tek: 28, percko: pv}, {tek: ph('ZT-VELCRO', 'TEK-TREND'), percko: ph('ZP-VELCRO', 'PERCKO')});
    // 15 — achats
    cmd('ZK6', {M: 295}); /* besoins : ZK2 25 + ZK6 300 = 325 ; minimum 20 ; stock 150 */ const a1 = ach('ZP-PACK'); reserverLot('ZK6', j(), false); const a2 = ach('ZP-PACK'); creerCommandeFournisseur('FZ', '', [{ref: 'ZP-PACK', q: 60}], ''); const a3 = ach('ZP-PACK');
    enregistrerSortie('S', 'ZK6', 'EMB', today(), '', '', {'ZP-PACK': 100}, false, j()); const a4 = ach('ZP-PACK');
    T(15, 'Besoin d\'achat 325 + 20 − 150 = 195 ; réservation sans effet ; −60 commandé ; sortie sans effet', [195, 195, 135, 135], [a1.q, a2.q, a3.q, a4.q]); T(15, 'Propriétaire de la proposition', 'PERCKO', a4.pr);
    x = non(() => creerCommandeFournisseur('FZ', '', [{ref: 'ZP-PACK', q: 1}, {ref: 'ZT-LAM', q: 1}], '')); T(15, 'Commande fournisseur mélangeant deux propriétaires', 'refusée', x, refuse(x));
    // 16 — laminette
    const lam = {}; [3, 37, 200].forEach(q => { ['S', 'M', 'L'].forEach(z => S.lines.push({id: 'ZL' + q + z, lot: 'ZL' + q, year: 2026, client: 'NEOLYS', model: 'ZZMOD', lib: 'ZZ MODELE', size: z, qty: q, cc: 0})); S.lots['ZL' + q] = {ready: '2026-12-01'}; const R0 = S.rules.find(r => r.model === 'ZZMOD'), m = R0.m1; R0.m1 = 0; coefFiger('ZL' + q); R0.m1 = m; lam[q] = bes('ZL' + q, 'ZT-LAM'); });
    T(16, 'Laminette, 3 tailles × 3 / 37 / 200 pièces × 0,00274 kg, arrondi final au gramme', {3: 0.025, 37: 0.304, 200: 1.644}, lam); T(16, 'Même total dans l\'état PERCKO', 1.644, etatPerckoDonnees('ZL200', false).tot['ZT-LAM']);
    [3, 37, 200].forEach(q => { delete S.lots['ZL' + q]; S.lines = S.lines.filter(y => y.lot !== 'ZL' + q); });
    // 17 — fiche douane
    const E = {id: 'ZE1', n: 901, d: '2026-12-20', cl: 'NEOLYS', st: 'cours', cartons: [{id: 'c', n: 1, it: [['ZK6M', 200, 'ZK6']]}]}; S.exports.push(E); E.st = 'fini'; douaneAValider(E);
    const d1 = ficheDouaneDonnees(E); S.bom['ZZ MODELE'][1][2] = 2; coefFiger('ZK6', 'changement'); S.mat['ZP-PACK'][0] = 'PACK RENOMMÉ'; const d2 = ficheDouaneDonnees(E);
    T(17, 'Fiche validée puis coefficients ×2 et article renommé', {avant: 200, apres: 200, des: 'PACK ESSAI', version: 1}, {avant: d1.tot['ZP-PACK'], apres: d2.tot['ZP-PACK'], des: dMat(d2, 'ZP-PACK', 0), version: d2.version});
    douaneFiger(E, 'coefficient corrigé'); const d3 = ficheDouaneDonnees(E); T(17, 'Version corrigée : v2 = 400, v1 conservée à 200', {v: 2, t2: 400, t1: 200, n: 2}, {v: d3.version, t2: d3.tot['ZP-PACK'], t1: douVersions('ZE1')[1].D.tot['ZP-PACK'], n: douVersions('ZE1').length});
    let okD = 'ok'; try { pdfBuild([ficheDouaneGrid(d3)]); xlsxBuild([{name: 'D', grid: ficheDouaneGrid(d3)}]); } catch (e) { okD = e.message; } T(17, 'PDF et Excel de la fiche figée', 'ok', okD);
    // alertes, rapports, écrans
    const an = []; mvListe().forEach(m => { if (Object.values(physParProp()[m.ref] || {}).some(q => q < 0)) an.push(m.ref); }); T('+', 'Aucun stock négatif après tous les scénarios', [], an);
    let ec = []; STK_SECS.map(z => z[0]).forEach(z => { try { stockAller(z); } catch (e) { ec.push(z + ' ' + e.message); } }); try { ui.s2Voir = 'ZT-HUILE'; ui.stk = 'art'; render(); if (!/cession/.test(document.getElementById('view').textContent)) ec.push('historique'); ui.s2Voir = null; ui.s2Vue = 'xls'; render(); ui.xls = {A: X, jeton: 'q', f: '', motif: ''}; render(); if (!/Aperçu/.test(document.getElementById('view').textContent)) ec.push('xls'); ui.xls = null; ui.s2Vue = null; } catch (e) { ec.push(e.message); }
    rapportsS2().forEach(z => { try { xlsxBuild([{name: 'r', grid: z[2]()}]); } catch (e) { ec.push(z[0] + ' ' + e.message); } }); ui.s2Rap = 'douane'; ui.s2Exp = 'ZE1'; stockAller('rap'); if (!/Version 2 figée/.test(document.getElementById('view').textContent)) ec.push('douane'); T('+', 'Écrans et rapports affichés sans erreur', [], ec);
    return out;
  });
  R.push({n: '+', sc: 'Aucune erreur JavaScript', attendu: '0', obtenu: JSON.stringify(err.slice(0, 3)), ok: !err.length});
  R.forEach(r => console.log((r.ok ? 'ok   ' : 'ÉCHEC ') + '[' + r.n + '] ' + r.sc + (r.ok ? '' : ' — attendu ' + JSON.stringify(r.attendu) + ' · obtenu ' + r.obtenu)));
  if (process.env.RAPPORT) require('fs').writeFileSync(process.env.RAPPORT, JSON.stringify(R));
  await b.close(); s.close(); process.exit(R.every(r => r.ok) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
