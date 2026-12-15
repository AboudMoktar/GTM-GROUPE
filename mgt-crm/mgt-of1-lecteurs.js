/* MGT CRM — lecture d'une OFFRE en PDF (prototype OF0), au-dessus du lecteur commun MGT_LP_PARSE (lp_parse.js).
   Entrée : pages = [{ items: [{ s, x, y (haut → bas), w, h }] }] (pdf.js pour un PDF numérique, OCR pour un scan).
   Sortie : émetteur, client, n° d'offre, date, validité, devise, total, rubriques (POS des offres machine) et lignes
   (article, description, quantité, prix de l'offre, remise, montant, rubrique) + contrôles.
   Le lecteur ne fait que LIRE : aucun prix catalogue ni prix d'achat n'est déduit du PDF. */
(function (root) {
  'use strict';
  var LP = (typeof module !== 'undefined' && module.exports) ? require('../lp/lp_parse.js') : root.MGT_LP_PARSE;
  var RE_DATE = /(\d{2})[\/.](\d{2})[\/.](\d{4}|\d{2})/;
  var RE_ART = /^[A-Z0-9][A-Z0-9.\-_\/]{2,}$/;
  function iso(m) { return m ? (m[3].length === 2 ? '20' + m[3] : m[3]) + '-' + m[2] + '-' + m[1] : null; }
  function norm(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
  function rows(page) {
    var it = page.items.map(function (i) { var s = String(i.s).replace(/^[|\[\]]+|[|\[\]]+$/g, ''); return s === i.s ? i : Object.assign({}, i, { s: s }); })
      .filter(function (i) { return String(i.s).trim() !== ''; }).sort(function (a, b) { return a.y - b.y || a.x - b.x; }), out = [];
    it.forEach(function (i) { var h = i.h || 8, r = out.length ? out[out.length - 1] : null;
      if (r && Math.abs(r.y - i.y) <= Math.max(2.5, h * 0.45)) r.items.push(i); else out.push({ y: i.y, items: [i] }); });
    out.forEach(function (r) { r.items.sort(function (a, b) { return a.x - b.x; }); r.t = r.items.map(function (i) { return i.s; }).join(' ').replace(/\s+/g, ' ').trim(); });
    return out;
  }
  function isHead(t) { var n = norm(t); return /quantit|quantity|\bqty\b/.test(n) && /prezzo|price|prix/.test(n); }
  function isNumTok(s) { return /^-?\d[\d.,]*$/.test(String(s || '').trim()); }
  /* page sans en-tête de tableau (suite d'un tableau sur la page suivante) : l'en-tête de la page précédente est recopié en tête */
  function reporterEntete(pages) {
    var last = null;
    return pages.map(function (p) { var R = rows(p), hi = R.findIndex(function (r) { return isHead(r.t); });
      var ti = R.findIndex(function (r) { var f = r.items[0]; return f && RE_ART.test(String(f.s).trim().toUpperCase()) && r.items.filter(function (i) { return isNumTok(i.s); }).length >= 2; });
      var prec = last;
      if (hi >= 0) last = R.slice(Math.max(0, hi - 1), hi + 2).filter(function (r, k) { return r === R[hi] || /item|code|articolo|codice|description|descrizione|amount|importo/i.test(r.t); });
      /* des lignes du tableau précèdent le premier en-tête de la page (ou la page n'en a pas) : l'en-tête précédent est recopié en tête */
      if (!prec || ti < 0 || (hi >= 0 && ti > hi)) return p;
      last = hi >= 0 ? last : prec; var src = prec;
      var y0 = Math.min.apply(null, p.items.map(function (i) { return i.y; })) - 30, extra = [];
      src.forEach(function (r, k) { r.items.forEach(function (i) { extra.push(Object.assign({}, i, { y: y0 + k * 9 })); }); });
      return { items: extra.concat(p.items), entete_reporte: true };
    });
  }
  function client(all) {
    for (var i = 0; i < all.length; i++) { var t = all[i].t, m = /(spett\.?le|messrs|messieurs)\b[\s\/:]*(?:messrs)?[\s:]*(.*)$/i.exec(t);
      if (!m) continue; var rest = m[2].replace(/^\/?\s*messrs\s*/i, '').trim(); if (rest.length > 2) return rest;
      for (var j = i + 1; j < Math.min(all.length, i + 4); j++) { var s = all[j].t.trim(); if (s.length > 1 && !/attenzione|attention/i.test(s)) return s; } }
    return null;
  }
  function analyser(pages) {
    var P2 = reporterEntete(pages), all = [], text = '';
    var tab = P2.map(function (p) { return rows(p).some(function (r) { var f = r.items[0]; return (f && RE_ART.test(String(f.s).trim().toUpperCase()) && r.items.filter(function (i) { return isNumTok(i.s); }).length >= 2) || /total(e)?\s*(documento|document)|^termini|totale\s*\/\s*total/i.test(r.t); }); });
    var PT = P2.map(function (p, i) { return tab[i] ? p : { items: [] }; }), res = LP.analyser(PT);
    P2.forEach(function (p, pi) { rows(p).forEach(function (r) { r.page = pi; all.push(r); text += r.t + '\n'; }); });
    var o = { type: /offerta|quotation|\boffre\b|\bdevis\b|angebot/i.test(text) ? 'offre' : res.type, emetteur: res.fournisseur, client: client(all), numero: null, date: null, validite: null,
      devise: res.devise, locale: res.locale, total: res.total, rubriques: [], lignes: [], alertes: res.alertes.slice() };
    /* n° : premier libellé « offre / proforma / devis / quotation » suivi d'un identifiant qui n'est pas une date */
    var RN = /(?:facture\s+proforma|proforma|offre de prix|offerta\s*\/\s*quotation|quotation|offerta|offre|devis)\s*(?:nr\.?|n[°o.]?|no\.?)?\s*[:\s]\s*([A-Z0-9][A-Z0-9\/\-.]*\d[A-Z0-9\/\-.]*)/gi, mm;
    while ((mm = RN.exec(text))) { if (!/^\d{2}[\/.]\d{2}[\/.]\d{2,4}$/.test(mm[1])) { o.numero = mm[1].replace(/[.\-\/]+$/, ''); break; } }
    var md = /data\s*\/\s*date\s*[:\s]\s*(\d{2}[\/.]\d{2}[\/.]\d{2,4})/i.exec(text) || /date de l.offre\s*:?\s*(\d{2}[\/.]\d{2}[\/.]\d{2,4})/i.exec(text) || /\bdate\s*[:\s]\s*(\d{2}[\/.]\d{2}[\/.]\d{2,4})/i.exec(text); o.date = md ? iso(RE_DATE.exec(md[1])) : null;
    var mv = /(?:validit[aàeé]|validity|expiration|valable jusqu)[^\d\n]{0,30}(\d{2}[\/.]\d{2}[\/.]\d{2,4})/i.exec(text); o.validite = mv ? iso(RE_DATE.exec(mv[1])) : null;
    if (!o.validite && o.date) { var mj = /(?:validit[aàeé]?|validity)[^\d]{0,40}?(\d{1,3})\s*(?:jours|days|giorni|gg)\b/i.exec(text);
      if (mj) { var dd = new Date(o.date + 'T12:00:00Z'); dd.setUTCDate(dd.getUTCDate() + Number(mj[1])); o.validite = dd.toISOString().slice(0, 10); o.validite_calculee = mj[1] + ' jours'; } }
    if (!o.emetteur) { var me = /morgan\s*tecnica|\bmacpi\b|\blotus\b/i.exec(text); if (me) o.emetteur = /morgan/i.test(me[0]) ? 'MORGAN' : me[0].toUpperCase(); }
    o.offre_fournisseur = !!(o.client && /\bMGT\b/i.test(o.client));
    /* lignes du lecteur commun ; rattachement aux rangées pour situer rubriques et descriptions */
    var BLOC = /^(\S+)\s+No\.?\s*(\d+(?:[.,]\d+)?)\s+Prix\s*:?\s*(-?\d[\d.,]*)\s*€?\s*$/i, POS = /^Pos\.?\s*(\d+)\b.*?Prix\s*:?\s*(-?\d[\d.,]*)\s*€?\s*$/i, blocs = [], posRows = [];
    if (!res.lignes.length) { all.forEach(function (r, ri) { var m = BLOC.exec(r.t), mp = POS.exec(r.t);
        if (mp) { posRows.push({ ri: ri, n: Number(mp[1]), st: LP.num(mp[2], res.locale) }); return; }
        if (!m || !RE_ART.test(m[1].toUpperCase())) return; var q = LP.num(m[2], res.locale), pr = LP.num(m[3], res.locale), nx = all[ri + 1];
        var desc = nx && !BLOC.test(nx.t) && !POS.test(nx.t) && !/^(total|remise|montant)/i.test(nx.t) && nx.page === r.page ? nx.t : '';
        blocs.push({ ri: ri, l: { article: m[1].toUpperCase(), description: desc, qte: q, prix: pr, remise: null, montant: q != null && pr != null ? Math.round(q * pr * 100) / 100 : null, montant_calcule: true, page: r.page + 1 } }); });
      if (blocs.length) { res.lignes = blocs.map(function (b) { return b.l; }); o.mode_lignes = 'blocs'; } }
    if (o.total == null) { all.forEach(function (r) { if (/montant total net|total net|net [aà] payer|totale netto/i.test(r.t)) { var n = r.items.filter(function (i) { return /\d[.,]\d{2}$/.test(String(i.s).replace(/€/g, '').trim()); }); if (n.length) o.total = LP.num(n[n.length - 1].s, res.locale); }
      if (/total(e)? documento de liste|total liste|prix de liste/i.test(r.t)) { var n2 = r.items.filter(function (i) { return /\d[.,]\d{2}$/.test(String(i.s).replace(/€/g, '').trim()); }); if (n2.length) o.total_liste = LP.num(n2[n2.length - 1].s, res.locale); }
      if (/^remise\s*:/i.test(r.t)) { var n3 = r.items.filter(function (i) { return /\d[.,]\d{2}$/.test(String(i.s).replace(/€/g, '').trim()); }); if (n3.length) o.remise_globale = LP.num(n3[n3.length - 1].s, res.locale); } }); }
    var L = res.lignes.map(function (l) { return { article: l.article, lu: l.lu, incertain: l.incertain, sans_entete: l.sans_entete, description: l.description || '', qte: l.qte, prix: l.prix, remise: l.remise, montant: l.montant, page: l.page }; });
    /* OCR : « O » lu à la place de « 0 » en fin de référence (SERVO2 -> SERV02) : corrigé et signalé */
    function fixO(a) { return a.replace(/([A-Z])O(\d+)$/, '$10$2'); }
    L.forEach(function (l) { var b = fixO(l.article); if (b !== l.article) { l.lu = l.lu || l.article; l.article = b; l.incertain = true; } });
    var arts = {}; L.forEach(function (l) { arts[l.article] = 1; });
    var artX = []; all.forEach(function (r) { var f = r.items[0]; if (f && arts[fixO(String(f.s).trim().toUpperCase())]) artX.push(f.x); });
    var ax = artX.length ? artX.slice().sort(function (a, b) { return a - b; })[Math.floor(artX.length / 2)] : 0;
    /* rangée qui commence par une référence mais à laquelle il manque UN nombre (mal lu par l'OCR) : la valeur manquante est déduite
       (quantité = montant / prix si le résultat est entier, ou prix = montant / quantité) ; la ligne est marquée « à vérifier » */
    function deduire(r) { var f = r.items[0], a0 = String(f.s).trim(), a = fixO(a0.replace(/[$§]/g, 'S').toUpperCase());
      if (!RE_ART.test(a) || !/\d/.test(a) || Math.abs(f.x - ax) > 12 || isNumTok(a0)) return null;
      var v = r.items.slice(1).filter(function (i) { return isNumTok(i.s); }).map(function (i) { return LP.num(i.s, res.locale); }).filter(function (x) { return x != null; });
      var money = r.items.slice(1).filter(function (i) { return /\d[.,]\d{2}$/.test(String(i.s).trim()); }).length;
      var desc = r.items.slice(1).filter(function (i) { return !isNumTok(i.s); }).map(function (i) { return i.s; }).join(' ').replace(/\s+/g, ' ').trim();
      var base = { article: a, lu: a !== a0 ? a0 : undefined, incertain: true, deduit: true, description: desc, remise: null, page: r.page + 1 };
      if (v.length === 2 && money === 2 && v[0] > 0) { var q = v[1] / v[0]; if (Math.abs(q - Math.round(q)) < 1e-6 && q >= 1 && q <= 1000) return Object.assign(base, { qte: Math.round(q), prix: v[0], montant: v[1], motif: 'quantité déduite (montant ÷ prix)' }); }
      if (v.length === 2 && money === 1 && v[0] >= 1 && v[0] <= 1000 && Math.abs(v[0] - Math.round(v[0])) < 1e-9) return Object.assign(base, { qte: v[0], prix: Math.round(v[1] / v[0] * 100) / 100, montant: v[1], motif: 'prix déduit (montant ÷ quantité)' });
      return null; }
    var k = 0, seq = [], debT = all.findIndex(function (r) { return arts[fixO(String((r.items[0] || {}).s || '').trim().toUpperCase())]; });
    all.forEach(function (r, ri) { var f = r.items[0]; if (!f) return; var a = fixO(String(f.s).trim().replace(/[$§]/g, 'S').toUpperCase());
      if (k < L.length && a === L[k].article && r.page === L[k].page - 1) { seq.push({ ligne: k, r: r }); k++; return; }
      var d = ri >= debT && debT >= 0 && !arts[a] ? deduire(r) : null;
      if (d) { L.splice(k, 0, d); seq.push({ ligne: k, r: r }); k++; return; }
      seq.push({ r: r }); });
    if (L.some(function (l) { return l.deduit; })) o.alertes.push('Valeur(s) mal lue(s) sur certaines lignes : déduite(s) du calcul, à vérifier.');
    var RE_FOOT = [/^(\d+)\s*[×x]\s+(.+?)\s+(-?\d[\d.,]*)$/, /^(TOTAL\s+.+?)\s+(-?\d[\d.,]*)$/i, /^(.+?)\s+Tot\.?\s*EURO?\s*(-?\d[\d.,]*)(?:\s+EURO?\s*-?\d[\d.,]*)?$/i];
    function foot(t) { for (var i = 0; i < RE_FOOT.length; i++) { var m = RE_FOOT[i].exec(t); if (m) { var titre = i === 0 ? m[2] : m[1], v = LP.num(m[m.length - 1], o.locale);
      if (/^(totale|total)\s*(\/|documento|document|amount|$)/i.test(titre) || /termini|importo|valuta/i.test(titre)) return null; return { titre: titre.replace(/\s+/g, ' ').trim(), sous_total: v }; } } return null; }
    var debut = seq.findIndex(function (x) { return x.ligne != null; }), fin = -1; seq.forEach(function (x, i) { if (x.ligne != null) fin = i; });
    var footers = seq.filter(function (x, i) { return i > debut && foot(x.r.t); });
    var mode = o.mode_lignes === 'blocs' ? 'pos' : footers.length ? 'pied' : 'titre', groupes = [], courant = [];
    /* OF2 : rubrique terminée par une rangée « TITRE  sous-total » sans autre mot-clé (offres Morgan bilingues « Articolo / Item ») :
       acceptée UNIQUEMENT si le montant est égal (± 0,05) à la somme des lignes lues depuis la rubrique précédente ; il faut au moins
       2 rubriques et toutes les lignes rattachées, sinon rien n'est changé (lecture habituelle par titres). */
    var RE_FOOT2 = /^(.*[A-Za-z].*?)\s+(-?\d{1,3}(?:[.,\s]\d{3})*[.,]\d{2})\s*€?$/;
    function foot2(r) { var m = RE_FOOT2.exec(r.t); if (!m) return null; var titre = m[1].replace(/\s+/g, ' ').trim();
      if (r.items.filter(function (i) { return /\d[.,]\d{2}$/.test(String(i.s).replace(/€/g, '').trim()); }).length !== 1) return null;
      if ((titre.match(/[A-Za-z]/g) || []).length < 4 || /^(totale?|total|tot\.|subtotal|sous-total|importo|amount|termini|valuta|iva|vat|remise|sconto|discount)\b/i.test(titre) || isHead(titre)) return null;
      return { titre: titre, sous_total: LP.num(m[2], o.locale || res.locale) }; }
    if (mode === 'titre' && debut >= 0) { var g2 = [], c2 = [];
      seq.forEach(function (x, i) { if (i < debut) return; if (x.ligne != null) { c2.push(x.ligne); return; } if (!c2.length) return;
        var f2 = foot2(x.r); if (!f2 || f2.sous_total == null) return;
        var s2 = Math.round(c2.reduce(function (a, j) { return a + (L[j].montant || 0); }, 0) * 100) / 100;
        if (Math.abs(s2 - f2.sous_total) <= 0.05) { g2.push({ titre: f2.titre, sous_total: f2.sous_total, lignes: c2 }); c2 = []; } });
      if (g2.length >= 2 && !c2.length) { mode = 'pied2'; groupes = g2; } }
    if (mode === 'pos') { posRows.forEach(function (pr, k) { var fin2 = k + 1 < posRows.length ? posRows[k + 1].ri : 1e9, idx = [];
        blocs.forEach(function (b, j) { if (b.ri > pr.ri && b.ri < fin2) idx.push(j); }); if (idx.length) groupes.push({ titre: 'Pos. ' + pr.n, sous_total: pr.st, lignes: idx }); }); }
    function heading(r) { var f = r.items[0], t = r.t; if (!f || Math.abs(f.x - ax) > 14) return false; if (r.items.some(function (i) { return isNumTok(i.s); }) && /\d[.,]\d{2}\b/.test(t)) return false;
      if (isHead(t) || /^(item|articolo|code|codice|description|descrizione)\b/i.test(t) || /\d+\s*\/\s*\d+\s*$/.test(t)) return false;
      var lettres = t.replace(/[^A-Za-z]/g, ''); return lettres.length >= 4 && t === t.toUpperCase() && t.length <= 70; }
    if (mode === 'pos' || mode === 'pied2') { /* déjà fait */ } else if (mode === 'pied') {
      seq.forEach(function (x, i) { if (i < debut) return; if (x.ligne != null) { courant.push(x.ligne); return; }
        var f = foot(x.r.t); if (f && courant.length) { groupes.push({ titre: f.titre, sous_total: f.sous_total, lignes: courant }); courant = []; } });
      if (courant.length) groupes.push({ titre: '', sous_total: null, lignes: courant });
    } else {
      var titre = null, pend = null;
      seq.forEach(function (x, i) { if (i < debut - 2 || i > fin) return;
        if (x.ligne != null) { if (pend != null) { if (courant.length) groupes.push({ titre: titre || '', lignes: courant }); courant = []; titre = pend; pend = null;
            if (!L[x.ligne].description) L[x.ligne].description = titre; }
          courant.push(x.ligne); return; }
        if (heading(x.r)) pend = (pend ? pend + ' ' : '') + x.r.t; });
      if (courant.length) groupes.push({ titre: titre || '', lignes: courant });
    }
    groupes.forEach(function (g, gi) { g.lignes.forEach(function (j) { L[j].pos = gi + 1; }); });
    o.rubriques = groupes.map(function (g, gi) { var s = Math.round(g.lignes.reduce(function (a, j) { return a + (L[j].montant || 0); }, 0) * 100) / 100;
      return { n: gi + 1, titre: g.titre, lignes: g.lignes.length, somme: s, sous_total: g.sous_total == null ? null : g.sous_total, ok: g.sous_total == null ? null : Math.abs(g.sous_total - s) <= 0.05 }; });
    if (o.rubriques.length === 1 && (!o.rubriques[0].titre || /^pos\.?\s*\d+$/i.test(o.rubriques[0].titre))) { o.rubriques = []; L.forEach(function (l) { delete l.pos; }); }
    o.lignes = L; o.mode_rubriques = o.rubriques.length ? mode : null;
    o.controles = LP.controler({ lignes: L, total: o.total });
    o.controles.rubriques = o.rubriques.filter(function (r) { return r.ok === false; }).map(function (r) { return r.n + ' ' + r.titre + ' : somme ' + r.somme + ' ≠ ' + r.sous_total; });
    if (!o.numero) o.alertes.push('Numéro d\'offre non trouvé.'); if (!o.client) o.alertes.push('Client non trouvé.');
    if (o.controles.total && !o.controles.total.ok) o.alertes.push('La somme des lignes (' + o.controles.total.somme + ') ne correspond pas au total imprimé (' + o.total + ').');
    if (P2.some(function (p) { return p.entete_reporte; })) o.entete_reporte = true;
    return o;
  }
  var API = { analyser: analyser };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.MGT_OF_PARSE = API;
})(typeof window !== 'undefined' ? window : this);
/* MGT CRM — lecture d'une OFFRE au format Word (.docx), prototype OF0b.
   Entrée : le texte XML de word/document.xml (extrait du .docx par le lecteur zip du CRM). Aucune OCR : le texte est exact.
   Sortie : même forme que MGT_OF_PARSE.analyser (client, n°, date, validité, lignes, contrôles), méthode « word ».
   Le tableau des lignes est repéré par sa rangée d'en-tête (Référence / Désignation / Qté / P. Unitaire / P. Total).
   Lignes incomplètes (sans prix, total ≠ quantité × prix…) : gardées telles quelles et signalées « à vérifier ». */
(function (root) {
  'use strict';
  function dec(s) { return String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, function (m, n) { return String.fromCharCode(+n); }).replace(/&amp;/g, '&'); }
  function paras(xml) { return (xml.match(/<w:p[ >][\s\S]*?<\/w:p>/g) || []).map(function (p) { return dec((p.match(/<w:t[^>]*>[^<]*<\/w:t>/g) || []).map(function (t) { return t.replace(/<[^>]+>/g, ''); }).join('')).replace(/ /g, ' ').replace(/\s+/g, ' ').trim(); }).filter(function (t) { return t; }); }
  function cells(tr) { return (tr.match(/<w:tc>[\s\S]*?<\/w:tc>/g) || []).map(paras); }
  function norm(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
  function num(s) { s = String(s || '').replace(/[€\s  ]/g, ''); if (!/^-?[\d.,]+$/.test(s)) return null;
    if (/,\d{1,6}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.'); else s = s.replace(/,/g, ''); var n = Number(s); return Number.isFinite(n) ? n : null; }
  function iso(t) { var m = /(\d{2})[\/.](\d{2})[\/.](\d{4}|\d{2})/.exec(t || ''); return m ? (m[3].length === 2 ? '20' + m[3] : m[3]) + '-' + m[2] + '-' + m[1] : null; }
  function analyser(xml) {
    var body = String(xml), tables = body.match(/<w:tbl>[\s\S]*?<\/w:tbl>/g) || [], all = paras(body), text = all.join('\n');
    var o = { type: 'offre', methode: 'word', emetteur: null, client: null, numero: null, date: null, validite: null, devise: /€|\bEUR\b/.test(text) ? 'EUR' : null, total: null, rubriques: [], lignes: [], alertes: [] };
    var mc = /^client\s*:\s*(.+)$/im.exec(text); o.client = mc ? mc[1].trim() : null;
    var mn = /(?:offre de prix|offre|devis|proforma)\s*(?:n[°o.]?|nr\.?)\s*:?\s*([A-Z0-9][A-Z0-9\/\-.]*\d[A-Z0-9\/\-.]*)/i.exec(text); o.numero = mn ? mn[1] : null;
    var md = /\bdate\s*:?\s*(\d{2}[\/.]\d{2}[\/.]\d{2,4})/i.exec(text); o.date = md ? iso(md[1]) : null;
    var mv = /validit[eé][^\n\d]{0,40}?(\d{2}[\/.]\d{2}[\/.]\d{2,4})/i.exec(text); o.validite = mv ? iso(mv[1]) : null;
    if (!o.validite && o.date) { var mj = /validit[eé][^\n\d]{0,40}?(\d{1,3})\s*(?:jours|days)/i.exec(text); if (mj) { var d = new Date(o.date + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + Number(mj[1])); o.validite = d.toISOString().slice(0, 10); o.validite_calculee = mj[1] + ' jours'; } }
    if (/\bMGT\b/.test(text) || /MTUN-/.test(o.numero || '')) o.emetteur = 'MGT';
    var mt = /(?:^|\n)[ \t]*(?:total\s*(?:g[eé]n[eé]ral|ht|net)?|montant total)[ \t]*:?[ \t]*(-?\d[\d \u00a0.,]*\d)[ \t]*€?/i.exec(text.split(/condition|contrat de vente/i)[0]); if (mt) o.total = num(mt[1]);
    /* tableau des lignes : rangée d'en-tête avec « réf » et « qté / quantité » et « prix / p. unitaire » */
    tables.forEach(function (tb) { var rows = (tb.match(/<w:tr[ >][\s\S]*?<\/w:tr>/g) || []).map(cells), h = -1, C = null;
      rows.forEach(function (r, i) { if (C) return; var t = r.map(function (c) { return norm(c.join(' ')); });
        var ref = t.findIndex(function (x) { return /^r[eé]f|^code|^article/.test(x); }), qt = t.findIndex(function (x) { return /^qt|^quantit/.test(x); }), pu = t.findIndex(function (x) { return /unitaire|^p\.?\s*u|^prix/.test(x); }), ptot = t.findIndex(function (x) { return /total|montant/.test(x); }), des = t.findIndex(function (x) { return /d[eé]signation|description/.test(x); });
        if (ref >= 0 && qt >= 0 && pu >= 0) { C = { ref: ref, des: des, qte: qt, pu: pu, tot: ptot }; h = i; } });
      if (!C) return;
      rows.slice(h + 1).forEach(function (r) { var g = function (k) { return k >= 0 && r[k] ? r[k] : []; }, ref = (g(C.ref)[0] || '').trim(); if (!ref || !/\d/.test(ref) || ref.length > 40) return;
        var D = g(C.des), q = num(g(C.qte).join('')), p = num(g(C.pu).join('')), m = num(g(C.tot).join('')), l = { article: ref.toUpperCase(), designation: D[0] || '', description: D.slice(1).join('\n'), qte: q, prix: p, remise: null, montant: m };
        var av = []; if (q == null && p == null && m == null) av.push('ligne sans quantité ni prix'); else { if (p == null) av.push('prix absent'); if (q == null) av.push('quantité absente');
          if (q != null && p != null && m != null && Math.abs(q * p - m) > 0.011) av.push('total imprimé ' + m + ' ≠ ' + q + ' × ' + p); if (m == null && p != null && q != null) { l.montant = Math.round(q * p * 100) / 100; l.montant_calcule = true; } }
        if (av.length) { l.incertain = true; l.motif = av.join(' ; '); }
        o.lignes.push(l); }); });
    var ok = o.lignes.filter(function (l) { return !l.incertain; }).length; o.controles = { lignes: o.lignes.map(function (l) { return { ok: l.incertain ? false : true, motif: l.motif }; }), total: null };
    if (o.total != null) { var s = Math.round(o.lignes.reduce(function (a, l) { return a + (l.montant || 0); }, 0) * 100) / 100; o.controles.total = { somme: s, total: o.total, ok: Math.abs(s - o.total) <= 0.02 }; }
    if (!o.lignes.length) o.alertes.push('Aucun tableau de lignes reconnu dans le document Word.');
    if (o.lignes.length - ok) o.alertes.push((o.lignes.length - ok) + ' ligne(s) à vérifier : ' + o.lignes.filter(function (l) { return l.incertain; }).map(function (l) { return l.article + ' (' + l.motif + ')'; }).join(', ') + '.');
    if (o.total == null) o.alertes.push('Aucun total général imprimé : le total de l’offre sera la somme des lignes.');
    o.offre_fournisseur = !!(o.client && /\bMGT\b/i.test(o.client));
    return o;
  }
  var API = { analyser: analyser };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.MGT_OF_DOCX = API;
})(typeof window !== 'undefined' ? window : this);
