/* MGT CRM — socle de lecture des documents fournisseurs (prototype LP0 → LP4).
   Entrée : pages = [{ items: [{ s: texte, x, y (haut → bas), w, h }] }] en points PDF, issues de pdf.js (texte du PDF numérique)
   ou de l'OCR (mots reconnus sur l'image). Sortie : type de document, fournisseur, n°, date, référence(s) de commande, devise,
   total, lignes (article, description, quantité, prix, remise, montant, date de livraison, commande) et contrôles.
   Aucune dépendance ; fonctionne dans le navigateur et dans Node. */
(function (root) {
  'use strict';
  var RE_ART = /^[A-Z0-9][A-Z0-9.\-_\/]{2,}$/;
  var RE_DATE = /^(\d{2})[\/.](\d{2})[\/.](\d{2}|\d{4})$/;   /* jj/mm/aaaa ou jj/mm/aa (MACPI, Lotus) */
  function norm(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
  function rows(page) {
    /* bordures de tableau lues par l'OCR (« | », « [ », « ] ») retirées des mots */
    var it = page.items.map(function (i) { var s = String(i.s).replace(/^[|\[\]]+|[|\[\]]+$/g, ''); return s === i.s ? i : Object.assign({}, i, { s: s }); }).filter(function (i) { return String(i.s).trim() !== ''; }).sort(function (a, b) { return a.y - b.y || a.x - b.x; }), out = [];
    it.forEach(function (i) { var h = i.h || 8, r = out.length ? out[out.length - 1] : null;
      if (r && Math.abs(r.y - i.y) <= Math.max(2.5, h * 0.45)) r.items.push(i); else out.push({ y: i.y, items: [i] }); });
    out.forEach(function (r) { r.items.sort(function (a, b) { return a.x - b.x; }); r.t = r.items.map(function (i) { return i.s; }).join(' ').replace(/\s+/g, ' ').trim(); });
    return out;
  }
  /* séparateur décimal du document : « 1.000,00 » (européen) ou « 1,000.00 » (anglais) */
  /* OF0 : comptage sur des nombres ENTIERS (avant, « 13.400,00 » comptait aussi comme anglais via « 13.400 » : égalité -> anglais à tort) */
  function locale(text) { var t = String(text).split(/[\s|]+/).map(function (x) { return x.replace(/^[^\d-]+|[^\d]+$/g, ''); }),
      eu = t.filter(function (x) { return /^-?\d{1,3}(?:\.\d{3})*,\d{2,6}$/.test(x); }).length, en = t.filter(function (x) { return /^-?\d{1,3}(?:,\d{3})*\.\d{2,6}$/.test(x); }).length; return eu > en ? 'eu' : 'en'; }
  function num(s, loc) { s = String(s || '').replace(/\s/g, '').replace(/[€%]/g, ''); if (!/^-?[\d.,]+$/.test(s)) return null;
    if (loc === 'eu') s = s.replace(/\./g, '').replace(',', '.'); else s = s.replace(/,/g, ''); var n = Number(s); return Number.isFinite(n) ? n : null; }
  function isNum(s) { return /^-?\d[\d.,]*$/.test(String(s || '').trim()); }
  function dateIso(s) { var m = RE_DATE.exec(String(s || '').trim()); return m ? (m[3].length === 2 ? '20' + m[3] : m[3]) + '-' + m[2] + '-' + m[1] : null; }
  function refsCommande(t) { return (String(t).match(/\bCD\s?\d{3}[-.]\d{3}\b/gi) || []).map(function (r) { return r.toUpperCase().replace(/\s/g, ''); }); }
  function typeDoc(t) { var n = norm(t);
    if (/conferma (d.)?ordine|order confirmation|confirmation de commande|auftragsbestatigung/.test(n)) return 'confirmation';
    if (/\bfattura\b|\binvoice\b|\bfacture\b/.test(n)) return 'facture';
    if (/\bddt\b.*documento di trasporto|delivery note|bon de livraison/.test(n) && !/fattura|invoice/.test(n)) return 'livraison';
    if (/ordine d.acquisto|purchase order|bon de commande|commande fournisseur/.test(n)) return 'commande';
    return null; }
  function fournisseur(t) { var n = norm(t); if (/morgan\s*tecnica/.test(n)) return 'MORGAN'; if (/macpi/.test(n)) return 'MACPI'; if (/lotus/.test(n)) return 'LOTUS'; return null; }
  /* valeur sous une étiquette : élément de la (des) rangée(s) suivante(s) le plus proche horizontalement */
  function sous(R, re, test) { for (var i = 0; i < R.length; i++) { var lab = R[i].items.find(function (it) { return re.test(it.s); }); if (!lab) continue;
      for (var j = i; j < Math.min(R.length, i + 3); j++) { var c = R[j].items.filter(function (it) { return it !== lab && test(it.s) && Math.abs(it.x - lab.x) < 90; });
        if (c.length) { c.sort(function (a, b) { return Math.abs(a.x - lab.x) - Math.abs(b.x - lab.x); }); return c[0].s.trim(); } } }
    return null; }
  function colonnes(R) { /* rangée d'en-tête du tableau */
    for (var i = 0; i < R.length; i++) { var t = norm(R[i].t); if (!/(articolo|item|article|cod\.? ?art)/.test(t) || !/(quantit|quantity|qte)/.test(t)) continue;
      var c = {}, g = function (re) { var it = R[i].items.find(function (x) { return re.test(norm(x.s)); }) || (R[i + 1] && R[i + 1].items.find(function (x) { return re.test(norm(x.s)); })); return it ? { l: it.x, r: it.x + (it.w || 0) } : null; };
      c.art = g(/^(articolo|item|article|cod\.? ?art)/) || g(/^cod\.?$/) || { l: R[i].items[0].x, r: R[i].items[0].x }; c.qte = g(/^(quantit|quantity|qte)/); c.um = g(/^u\.?m\.?$/); c.prix = g(/^(prezzo unitario|prezzo|unit price|price|prix)/); c.remise = g(/(scont|discount|remise|^\+\/-)/);
      c.montant = g(/^(importo|amount|montant|prezzo netto)/) || g(/^netto$/); c.tva = g(/(c\. ?iva|vat c)/); c.liv = g(/(consegna|del date|livraison)/); c.row = i; return c; }
    return null; }
  function analyser(pages) {
    var all = [], text = '';
    pages.forEach(function (p, pi) { var R = rows(p); R.forEach(function (r) { r.page = pi; }); all = all.concat(R); text += R.map(function (r) { return r.t; }).join('\n') + '\n'; });
    var loc = locale(text), res = { type: typeDoc(text), fournisseur: fournisseur(text), locale: loc, numero: null, date: null, ref_commande: [], devise: null, total: null, lignes: [], alertes: [] };
    res.numero = sous(all, /^(OdV|Numero|Number|N°)\b|^NO\.$|^INVOICE( N\.?)?$/i, function (s) { return /^(OR\d{2}-\d{3,6}|\d{1,6}\/\d{1,4}|[A-Z]{1,4}\d{2,}[-\/.]?\d*|\d{2,8})$/.test(s.trim()); });
    var d = sous(all, /^Del\b|^Date\b|^Data\b|^DATE$/i, function (s) { return RE_DATE.test(s.trim()); }); res.date = dateIso(d);
    res.ref_commande = Array.from(new Set(refsCommande(text))); var cur = (/\b(EUR|USD|TND|GBP|CHF)\b/.exec(text) || [])[1]; res.devise = cur || null;
    /* n° du bon de livraison cité (Morgan « DDT Nr. 896 », Lotus « BOLLA num. 582 ») : lien avec la réception */
    res.ddt = (/(?:\bDDT\b|\bBOLLA\b)[^\d\n]{0,20}(\d{2,8})/i.exec(text) || [])[1] || null;
    /* lignes : page par page (l'en-tête du tableau est répété sur chaque page) */
    var refCourante = res.ref_commande.length === 1 ? res.ref_commande[0] : null;
    pages.forEach(function (p, pi) { var R = all.filter(function (r) { return r.page === pi; }), C = colonnes(R); if (!C || !C.qte) return;
      for (var i = C.row + 1; i < R.length; i++) { var r = R[i], rc = refsCommande(r.t); if (/rif\.? vs\.? ord|your ref|vs\. rif/i.test(r.t) && rc.length) { refCourante = rc[0]; continue; }
        var first = r.items[0]; if (!first || first.x > C.art.l + 12 || first.x < C.art.l - 45) continue;
        /* confusions typiques de l'OCR dans les références ($ ou § lus à la place de S) : corrigées et signalées « lecture incertaine » */
        var art0 = first.s.trim(), art = art0.replace(/S[$§]/g, 'S').replace(/[$§]/g, 'S').toUpperCase(), douteux = art !== art0.toUpperCase(); if (!RE_ART.test(art)) continue;
        var nums = r.items.filter(function (it) { return it !== first && it.x > C.qte.l - 60 && (isNum(it.s) || RE_DATE.test(it.s.trim())); }); if (!nums.length) continue;
        var near = function (col) { if (!col) return null; var best = null, bd = 1e9; nums.forEach(function (it) { var dd = Math.abs((it.x + (it.w || 0)) - col.r); if (dd < bd) { bd = dd; best = it; } }); return bd < 38 ? best : null; };
        var q = near(C.qte), pr = near(C.prix), rm = near(C.remise), mt = near(C.montant), lv = null;
        nums.forEach(function (it) { if (RE_DATE.test(it.s.trim())) lv = it; });
        if (!q || !mt) continue;
        var desc = r.items.filter(function (it) { return it !== first && it.x < C.qte.l - 40; }).map(function (it) { return it.s; }).join(' ').replace(/\s+/g, ' ').trim();
        var L = { article: art, lu: douteux ? art0 : undefined, incertain: douteux || undefined, description: desc, qte: num(q.s, loc), prix: pr ? num(pr.s, loc) : null, remise: rm && rm !== pr && rm !== mt ? num(rm.s, loc) : null, montant: num(mt.s, loc), livraison: lv ? dateIso(lv.s) : null, commande: refCourante, page: pi + 1 };
        res.lignes.push(L); } });
    /* repli : aucune rangée d'en-tête lisible (en-tête petit sur fond gris, mal lu par l'OCR) : on retient les rangées qui commencent
       par une référence et contiennent au moins 3 nombres ; quantité, prix, remise et montant sont déduits du calcul (q × p × (1 − r) = m) */
    if (!res.lignes.length) pages.forEach(function (p, pi) { var R = all.filter(function (r) { return r.page === pi; });
      /* une référence peut ressembler à un nombre (MACPI « 346.37 ») : acceptée si elle est dans la marge gauche du tableau */
      var cand = R.filter(function (r) { return r.items[0] && r.items.slice(1).filter(function (it) { return isNum(it.s) && !RE_DATE.test(it.s.trim()); }).length >= 3; }), minX = Math.min.apply(null, cand.map(function (r) { return r.items[0].x; }).concat([1e9]));
      R.forEach(function (r) { var first = r.items[0]; if (!first || first.x > minX + 12) return; var art = first.s.trim().replace(/S[$§]/g, 'S').replace(/[$§]/g, 'S').toUpperCase(); if (!RE_ART.test(art)) return;
        var toks = r.items.slice(1).filter(function (it) { return isNum(it.s) && !RE_DATE.test(it.s.trim()); }), dt = r.items.find(function (it) { return RE_DATE.test(it.s.trim()); });
        if (toks.length < 3) return; var v = toks.map(function (it) { return num(it.s, loc); }), best = null;
        for (var a = 0; a < v.length && !best; a++) for (var b = a + 1; b < v.length && !best; b++) for (var m = b + 1; m < v.length && !best; m++) {
          var rr = m > b + 1 && v[b + 1] != null && v[b + 1] >= 0 && v[b + 1] < 100 ? v[b + 1] : 0, net = v[a] * v[b] * (1 - rr / 100);
          if (v[a] > 0 && v[m] != null && Math.abs(net - v[m]) <= Math.max(0.011, v[a] * 0.005 + 0.01)) best = { q: v[a], p: v[b], r: rr || null, m: v[m] }; }
        if (!best) return;
        res.lignes.push({ article: art, incertain: true, sans_entete: true, description: r.items.filter(function (it) { return it !== first && !isNum(it.s) && !RE_DATE.test(it.s.trim()) && it.x < (toks[0].x - 10); }).map(function (it) { return it.s; }).join(' ').replace(/\s+/g, ' ').trim(),
          qte: best.q, prix: best.p, remise: best.r, montant: best.m, livraison: dt ? dateIso(dt.s) : null, commande: refCourante, page: pi + 1 }); }); });
    if (res.lignes.some(function (l) { return l.sans_entete; })) res.alertes.push('En-tête du tableau illisible : colonnes déduites du calcul de chaque ligne (à vérifier).');
    /* total : dernière étiquette « Totale / Total » ; valeur numérique la plus à droite sur cette rangée ou les deux suivantes */
    for (var k = all.length - 1; k >= 0; k--) { if (!/total(e)?\b.*(total|amount|fattura)|totale fattura|total amount|^totale \/ total|totale ordine|totale documento|total euro/i.test(all[k].t)) continue;
      for (var j = k; j < Math.min(all.length, k + 3); j++) { var n2 = all[j].items.filter(function (it) { return isNum(it.s) && /[.,]\d{2}$/.test(it.s.trim()); }); if (n2.length) { res.total = num(n2[n2.length - 1].s, loc); break; } }
      if (res.total != null) break; }
    res.controles = controler(res); return res;
  }
  /* contrôles : quantité × prix (− remise) = montant imprimé ; somme des lignes = total (tolérance d'arrondi) */
  function controler(res) { var c = { lignes: [], total: null };
    res.lignes.forEach(function (l) { if (l.qte == null || l.prix == null || l.montant == null) { c.lignes.push({ ok: null, motif: 'valeur illisible' }); return; }
      var net = l.qte * l.prix * (1 - (l.remise || 0) / 100), tol = Math.max(0.011, l.qte * 0.005 * (1 - (l.remise || 0) / 100) + 0.01);
      c.lignes.push({ ok: Math.abs(net - l.montant) <= tol, calcule: Math.round(net * 100) / 100, ecart: Math.round((l.montant - net) * 100) / 100, pu_net: Math.round(l.montant / l.qte * 1e6) / 1e6 }); });
    if (res.total != null && res.lignes.length) { var s = res.lignes.reduce(function (a, l) { return a + (l.montant || 0); }, 0); s = Math.round(s * 100) / 100;
      c.total = { somme: s, total: res.total, ecart: Math.round((res.total - s) * 100) / 100, ok: Math.abs(res.total - s) <= Math.max(0.02, 0.01 * res.lignes.length) }; }
    return c; }
  var API = { analyser: analyser, controler: controler, num: num, locale: locale, typeDoc: typeDoc, refsCommande: refsCommande };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.MGT_LP_PARSE = API;
})(typeof window !== 'undefined' ? window : this);
/* =====================================================================
   MGT CRM V4.6.9_CF2 — MODULE « COMMANDES FOURNISSEURS » (étapes CF2 + CF3 : lignes, prix du Listing, calculs + CF4 : affectations par client + CF5 : import / export Excel + CF6 : statuts, réception, pièces jointes + CF7 : stock par article, vue par client + CF8 : documents fournisseurs, lecture des PDF, confirmations, factures, livraisons + CF9 : lisibilité en thème clair + CF10 : trois fenêtres Commandes / Confirmations / Livraisons-Factures)
   - Tuile d'accueil « Commandes fournisseurs » (après « Listing »), masquée sans le droit « Voir ».
   - Liste des commandes (n°, fournisseur, date, statut, ajoutée par, nb de lignes), filtres
     (fournisseur, statut, période, recherche), tri par date décroissante.
   - Fiche d'en-tête : créer / modifier / supprimer (suppression douce), n° proposé (CD026.015 après
     CD026.014) modifiable, doublon refusé, contrôle de version (pas d'écrasement d'un collègue),
     historique de chaque action.
   - Fournisseurs : ajout, modification, désactivation (liste extensible).
   Stockage : UNIQUEMENT les tables Supabase mgt_cf_… (créées en CF1b, protégées en CF1c), via la
   connexion déjà ouverte de l'utilisateur (SyncManager._client, lecture seule de la référence).
   Aucun accès au DataManager, à la synchronisation des clients ni aux tables existantes.
   Cache local en lecture seule dans une base IndexedDB SÉPARÉE « mgt_cf » (hors connexion).
   Chargement à l'ouverture du module uniquement (pas au démarrage du CRM).
   ===================================================================== */
(function(){
'use strict';
var VERSION='V4.7.1_A14B';
function $(id){return document.getElementById(id);}
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(m){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m];});}
function can(a){try{return typeof window.CRM_CAN!=='function'||window.CRM_CAN('commandes',a);}catch(e){return false;}}
function iso(d){d=d||new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function frDate(s){s=String(s||'');return /^\d{4}-\d{2}-\d{2}/.test(s)?s.slice(8,10)+'/'+s.slice(5,7)+'/'+s.slice(0,4):s;}
function frDT(s){if(!s)return '';var d=new Date(s);return isNaN(d)?'':d.toLocaleDateString('fr-FR')+' '+d.toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'});}
function me(){var u=window.CRM_USER||{};var n=u.full_name||u.username||'';try{if(!n&&typeof syncUser==='function')n=syncUser()||'';}catch(e){globalThis.__mgtC&&globalThis.__mgtC(314,e)}return n||'Utilisateur';}
function norm(s){return String(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').trim();}
function toast2(t,bad){try{if(typeof toast==='function')toast(t,!!bad);}catch(e){globalThis.__mgtC&&globalThis.__mgtC(315,e)}}
var STATUTS=[['brouillon','Brouillon'],['envoyee','Envoyée'],['confirmee','Confirmée'],['expediee','Expédiée'],['recue_partielle','Reçue partiellement'],['recue','Reçue'],['annulee','Annulée']];
function stLabel(k){var s=STATUTS.find(function(x){return x[0]===k;});return s?s[1]:k;}

/* =================== 1) ACCÈS AUX DONNÉES (tables mgt_cf_ seulement) =================== */
function client(){return window.GTM_CF_SB||null;} /* GTM : tables rangées dans GTM Groupe (Firebase), voir gtm-v469-adaptateur */
function online(){return !!client();} /* GTM : Firebase garde les écritures hors ligne */
function frErr(e){var m=String(e&&(e.message||e.details||e)||'');
  if(e&&e.code==='23505'||/duplicate key|unique/i.test(m)){if(/fournisseurs/.test(m))return 'Ce fournisseur existe déjà.';return 'Ce numéro de commande existe déjà.';}
  if(e&&(e.code==='42501'||/row-level security|permission denied/i.test(m)))return 'Droit insuffisant pour cette action.';
  if(/Failed to fetch|NetworkError|network/i.test(m))return 'Connexion impossible (Internet).';
  return m||'Erreur inconnue';}
async function q(p){var r=await p;if(r.error)throw r.error;return r.data;}
var API={
  fournisseurs:async function(){try{return await q(client().from('mgt_cf_fournisseurs').select('id,nom,code,marque_listing,contact,email,telephone,notes,actif,updated_at,maj_listing').order('nom',{ascending:true}));}
    catch(e){if(/maj_listing|42703|PGRST204/.test(String(e&&(e.message||e.code))))return q(client().from('mgt_cf_fournisseurs').select('id,nom,code,marque_listing,contact,email,telephone,notes,actif,updated_at').order('nom',{ascending:true}));throw e;}},
  commandes:function(){return q(client().from('mgt_cf_commandes').select('id,numero,fournisseur_id,date_commande,statut,remarque,ajoute_par_nom,created_at,updated_at,version,deleted_at,mgt_cf_lignes(count)').is('deleted_at',null).order('date_commande',{ascending:false}).order('numero',{ascending:false}));},
  numeros:function(){return q(client().from('mgt_cf_commandes').select('numero'));},
  creer:async function(o){var r=await q(client().from('mgt_cf_commandes').insert(o).select('*'));return r[0];},
  modifier:async function(id,version,patch){var r=await q(client().from('mgt_cf_commandes').update(patch).eq('id',id).eq('version',version).select('*'));return r[0]||null;},
  lire:async function(id){var r=await q(client().from('mgt_cf_commandes').select('id,version,deleted_at,numero').eq('id',id));return r[0]||null;},
  histo:function(cid){return q(client().from('mgt_cf_historique').select('ts,user_nom,action,detail').eq('commande_id',cid).order('ts',{ascending:false}).limit(50));},
  journal:function(cid,numero,action,detail){return q(client().from('mgt_cf_historique').insert({commande_id:cid,numero:numero,action:action,detail:detail||null,user_nom:me()}));},
  fCreer:async function(o){var r=await q(client().from('mgt_cf_fournisseurs').insert(o).select('*'));return r[0];},
  fModifier:async function(id,patch){var r=await q(client().from('mgt_cf_fournisseurs').update(patch).eq('id',id).select('*'));return r[0]||null;}
};

/* =================== 2) CACHE LOCAL (base IndexedDB séparée « mgt_cf ») =================== */
var CACHE={db:null,
  open:function(){var self=this;if(self.db)return Promise.resolve(self.db);return new Promise(function(res){try{var r=indexedDB.open('mgt_cf',1);r.onupgradeneeded=function(){r.result.createObjectStore('cache');};r.onsuccess=function(){self.db=r.result;res(self.db);};r.onerror=function(){res(null);};}catch(e){res(null);}});},
  get:async function(k){var db=await this.open();if(!db)return null;return new Promise(function(res){try{var t=db.transaction('cache','readonly').objectStore('cache').get(k);t.onsuccess=function(){res(t.result||null);};t.onerror=function(){res(null);};}catch(e){res(null);}});},
  set:async function(k,v){var db=await this.open();if(!db)return;return new Promise(function(res){try{var t=db.transaction('cache','readwrite');t.objectStore('cache').put(v,k);t.oncomplete=function(){res();};t.onerror=function(){res();};}catch(e){res();}});}
};

/* =================== 3) ÉTAT =================== */
var S={cmds:[],fours:[],loaded:false,offline:false,loadedAt:null,err:'',f:{four:'',statut:'',du:'',au:'',q:''},busy:false};
function fourById(id){return S.fours.find(function(f){return f.id===id;})||null;}
function nbLignes(c){var l=c.mgt_cf_lignes;return Array.isArray(l)&&l[0]&&l[0].count!=null?l[0].count:0;}
/* n° suivant : CD026.014 -> CD026.015 (même préfixe, compteur +1, même largeur) ; tous les n° (y compris supprimés) */
function nextNumero(list){var best=null;(list||[]).forEach(function(n){var m=/^\s*CD(\d+)\.(\d+)\s*$/i.exec(String(n||''));if(!m)return;var a=parseInt(m[1],10),b=parseInt(m[2],10);
    if(!best||a>best.a||(a===best.a&&b>best.b))best={a:a,b:b,wa:m[1].length,wb:m[2].length};});
  if(!best){var y=String(new Date().getFullYear()%1000).padStart(3,'0');return 'CD'+y+'.001';}
  return 'CD'+String(best.a).padStart(best.wa,'0')+'.'+String(best.b+1).padStart(best.wb,'0');}

async function charger(){S.err='';render();
  if(!online()){var c=await CACHE.get('commandes'),f=await CACHE.get('fournisseurs');S.offline=true;
    if(c){S.cmds=c.data||[];S.fours=(f&&f.data)||[];S.loadedAt=c.at;S.loaded=true;}else{S.err=client()?'Hors ligne : aucune liste enregistrée sur cet appareil.':'Ouvrez le CRM depuis GTM Groupe pour utiliser les commandes fournisseurs.';}
    render();return;}
  try{var r=await Promise.all([API.fournisseurs(),API.commandes()]);S.fours=r[0]||[];S.cmds=r[1]||[];S.offline=false;S.loaded=true;S.loadedAt=new Date().toISOString();
    CACHE.set('commandes',{at:S.loadedAt,data:S.cmds});CACHE.set('fournisseurs',{at:S.loadedAt,data:S.fours});}
  catch(e){var c2=await CACHE.get('commandes'),f2=await CACHE.get('fournisseurs');S.err='Chargement impossible : '+frErr(e)+(c2?' Affichage de la dernière liste enregistrée (lecture seule).':'');
    if(c2){S.cmds=c2.data||[];S.fours=(f2&&f2.data)||[];S.loadedAt=c2.at;S.offline=true;S.loaded=true;}}
  render();chargerDocsCompteurs();}

/* =================== 4) AFFICHAGE =================== */
var mod=document.createElement('section');mod.id='cfModule';mod.className='cfModule';mod.hidden=true;mod.setAttribute('aria-labelledby','cfTitle');
mod.innerHTML='<div class="cfHead"><div><div class="cfEyebrow">Module achats</div><h2 id="cfTitle">Achats fournisseurs</h2><div class="cfSub" id="cfSub"></div></div>'
 +'<div class="cfHeadR"><button type="button" class="cfBtn cfPri" data-cf="new">+ Nouvelle commande</button><button type="button" class="cfBtn" data-cf="imp">Importer une commande Excel</button><button type="button" class="cfBtn" data-cf="fours">Fournisseurs</button><button type="button" class="cfBtn" data-cf="reload" aria-label="Actualiser la liste">Actualiser</button><button type="button" class="cfBtn cfClose" data-cf="close" aria-label="Fermer le module et revenir à l’accueil">Fermer</button></div></div>'
 +'<div class="cfBanner" id="cfBanner" role="status" aria-live="polite" hidden></div>'
 +'<div class="cfFilters" id="cfFilters"></div><div class="cfCount" id="cfCount" role="status" aria-live="polite"></div><div class="cfList" id="cfList"></div>';
document.body.appendChild(mod);
function filtered(){var f=S.f,qq=norm(f.q);return S.cmds.filter(function(c){if(f.four&&c.fournisseur_id!==f.four)return false;if(f.statut&&c.statut!==f.statut)return false;
  if(f.du&&String(c.date_commande)<f.du)return false;if(f.au&&String(c.date_commande)>f.au)return false;
  if(qq){var fo=fourById(c.fournisseur_id);var hay=norm([c.numero,fo&&fo.nom,c.remarque,c.ajoute_par_nom].join(' '));if(hay.indexOf(qq)<0)return false;}return true;});}
function filtersHtml(){var o=function(v,t,s){return '<option value="'+esc(v)+'"'+(v===s?' selected':'')+'>'+esc(t)+'</option>';},f=S.f;
  return '<label class="cfFl"><span>Fournisseur</span><select data-cf-f="four">'+o('','Tous',f.four)+S.fours.map(function(x){return o(x.id,x.nom+(x.actif?'':' (inactif)'),f.four);}).join('')+'</select></label>'
   +'<label class="cfFl"><span>Statut</span><select data-cf-f="statut">'+o('','Tous',f.statut)+STATUTS.map(function(s){return o(s[0],s[1],f.statut);}).join('')+'</select></label>'
   +'<label class="cfFl"><span>Du</span><input type="date" data-cf-f="du" value="'+esc(f.du)+'"></label><label class="cfFl"><span>Au</span><input type="date" data-cf-f="au" value="'+esc(f.au)+'"></label>'
   +'<label class="cfFl cfFq"><span>Recherche</span><input type="search" data-cf-f="q" value="'+esc(f.q)+'" placeholder="N°, fournisseur, remarque…"></label>'
   +'<button type="button" class="cfBtn" data-cf="clearf">Effacer les filtres</button>';}
function render(){if(mod.hidden)return;
  var ro=S.offline||!online();
  $('cfSub').textContent=S.loadedAt?('Liste chargée le '+frDT(S.loadedAt)+(S.offline?' · hors ligne (lecture seule)':'')):'';
  var b=$('cfBanner');var msg=S.err||(S.offline?'Hors ligne : consultation de la dernière liste enregistrée sur cet appareil. Création et modification indisponibles.':'');b.hidden=!msg;b.textContent=msg;b.classList.toggle('cfErr',!!S.err);
  mod.querySelector('[data-cf="new"]').hidden=!can('create')||fenAutre();mod.querySelector('[data-cf="new"]').disabled=ro;mod.querySelector('[data-cf="imp"]').hidden=!can('create')||fenAutre();mod.querySelector('[data-cf="imp"]').disabled=ro||!S.loaded;mod.querySelector('[data-cf="fours"]').disabled=!S.loaded;
  /* la barre de filtres n'est redessinée que si la liste des fournisseurs change (sinon un clic en cours serait perdu) */
  var fl=$('cfFilters'),fk=S.fours.map(function(x){return x.id+(x.actif?'1':'0')+x.nom;}).join('|');if(fl.getAttribute('data-k')!==fk){fl.innerHTML=filtersHtml();fl.setAttribute('data-k',fk);}
  if(!S.loaded){$('cfList').innerHTML=S.err?'':'<p class="cfEmpty">Chargement…</p>';$('cfCount').textContent='';return;}
  var L=filtered();$('cfCount').textContent=L.length+' commande(s)'+(L.length!==S.cmds.length?' sur '+S.cmds.length:'');
  if(!L.length){$('cfList').innerHTML='<p class="cfEmpty">'+(S.cmds.length?'Aucune commande pour ces filtres.':'Aucune commande pour le moment.'+(can('create')&&!ro?' Cliquez sur « + Nouvelle commande ».':''))+'</p>';return;}
  var act=function(c){return '<button type="button" class="cfBtn cfSm" data-cf-open="'+c.id+'" aria-label="Ouvrir la commande '+esc(c.numero)+'">Ouvrir</button>'+(can('delete')&&!ro?'<button type="button" class="cfBtn cfSm cfDanger" data-cf-del="'+c.id+'">Supprimer</button>':'');};
  $('cfList').innerHTML='<table class="cfTable"><thead><tr><th>N°</th><th>Fournisseur</th><th>Date</th><th>Statut</th><th>Ajoutée par</th><th class="n">Lignes</th><th>Suivi</th><th><span class="cfSr">Actions</span></th></tr></thead><tbody>'
   +L.map(function(c){var fo=fourById(c.fournisseur_id);return '<tr data-cf-row="'+c.id+'"><td class="b">'+esc(c.numero)+'</td><td>'+esc(fo?fo.nom:'—')+'</td><td>'+esc(frDate(c.date_commande))+'</td><td><span class="cfSt cfSt-'+esc(c.statut)+'">'+esc(stLabel(c.statut))+'</span></td><td>'+esc(c.ajoute_par_nom||'')+'</td><td class="n">'+nbLignes(c)+'</td><td class="cfSvC">'+suiviDe(c)+'</td><td class="cfAct">'+act(c)+'</td></tr>';}).join('')+'</tbody></table>'
   +'<div class="cfCards">'+L.map(function(c){var fo=fourById(c.fournisseur_id);return '<article class="cfCard" data-cf-card="'+c.id+'"><div class="cfCardH"><b>'+esc(c.numero)+'</b><span class="cfSt cfSt-'+esc(c.statut)+'">'+esc(stLabel(c.statut))+'</span></div><div class="cfCardM">'+esc(fo?fo.nom:'—')+' · '+esc(frDate(c.date_commande))+' · '+nbLignes(c)+' ligne(s)</div><div class="cfCardM">Ajoutée par '+esc(c.ajoute_par_nom||'—')+'</div>'+(suiviDe(c)?'<div class="cfCardM cfSvC">'+suiviDe(c)+'</div>':'')+'<div class="cfCardA">'+act(c)+'</div></article>';}).join('')+'</div>';}

/* =================== 5) FICHE D'EN-TÊTE =================== */
var dlg=document.createElement('div');dlg.id='cfDlg';dlg.className='cfDlg';dlg.hidden=true;dlg.setAttribute('role','dialog');dlg.setAttribute('aria-modal','true');dlg.setAttribute('aria-labelledby','cfDlgT');
dlg.innerHTML='<div class="cfDlgBox"><div class="cfDlgH"><h3 id="cfDlgT">Commande</h3><button type="button" class="cfBtn cfX" data-cfd="close" aria-label="Fermer">✕</button></div><div class="cfDlgB" id="cfDlgB"></div><div class="cfDlgF" id="cfDlgF"></div></div>';
document.body.appendChild(dlg);
var D=null,lastFocus=null;
function openDlg(title,body,foot,focusSel){if(!dlg.contains(document.activeElement))lastFocus=document.activeElement;$('cfDlgT').textContent=title;$('cfDlgB').innerHTML=body;$('cfDlgF').innerHTML=foot;dlg.hidden=false;document.body.classList.add('cfDlgOpen');
  if(focusSel!==false)setTimeout(function(){var f=dlg.querySelector(focusSel||'input,select,textarea,button');if(f)try{f.focus();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(316,e)}},30);}
function closeDlg(){if(dlg.hidden)return;if(D&&D.dirty){var D_=D;MGT_DLG.confirmer('Fermer sans enregistrer ?').then(function(ok){if(ok&&D===D_&&!dlg.hidden){D.dirty=false;closeDlg();}});return;}dlg.hidden=true;dlg.classList.remove('cfDlgWide');if(D&&D.imp)IMP=null;if(D&&D.docf&&DOCF){try{URL.revokeObjectURL(DOCF.url);}catch(e){globalThis.__mgtC&&globalThis.__mgtC(317,e)}DOCF=null;}document.body.classList.remove('cfDlgOpen');D=null;if(lastFocus&&lastFocus.focus&&document.contains(lastFocus))try{lastFocus.focus();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(318,e)}}
function fourOpts(sel){return S.fours.filter(function(f){return f.actif||f.id===sel;}).map(function(f){return '<option value="'+esc(f.id)+'"'+(f.id===sel?' selected':'')+'>'+esc(f.nom)+(f.actif?'':' (inactif)')+'</option>';}).join('');}
async function ouvrirCommande(c){var neu=!c,ro=S.offline||!online()||(neu?!can('create'):!can('edit'));
  var num=c?c.numero:'',hint='';
  if(neu){try{num=nextNumero((await API.numeros()).map(function(x){return x.numero;}));hint='Numéro proposé (suivant du dernier) — modifiable.';}catch(e){num=nextNumero(S.cmds.map(function(x){return x.numero;}));hint='Numéro proposé d’après la liste chargée — modifiable.';}}
  D={c:c,neu:neu,dirty:false,ro:ro};
  var body='<form id="cfForm" class="cfForm" onsubmit="return false" autocomplete="off">'
   +'<label class="cfF"><span>N° de commande</span><input id="cfNum" required maxlength="40" value="'+esc(num)+'"'+(ro?' readonly':'')+'>'+(hint?'<small>'+esc(hint)+'</small>':'')+'</label>'
   +'<label class="cfF"><span>Fournisseur</span><select id="cfFour" required'+(ro?' disabled':'')+'><option value="">— Choisir —</option>'+fourOpts(c&&c.fournisseur_id)+'</select></label>'
   +'<label class="cfF"><span>Date de la commande</span><input id="cfDate" type="date" required value="'+esc(c?c.date_commande:iso())+'"'+(ro?' readonly':'')+'></label>'
   +'<label class="cfF"><span>Statut</span><select id="cfStat"'+(ro?' disabled':'')+'>'+STATUTS.map(function(s){return '<option value="'+s[0]+'"'+((c?c.statut:'brouillon')===s[0]?' selected':'')+'>'+s[1]+'</option>';}).join('')+'</select></label>'
   +'<label class="cfF cfF2"><span>Remarque</span><textarea id="cfRem" rows="2" maxlength="1000"'+(ro?' readonly':'')+'>'+esc(c&&c.remarque||'')+'</textarea></label>'
   +'<div class="cfF cfF2 cfMeta">Ajoutée par <b>'+esc(c?(c.ajoute_par_nom||'—'):me())+'</b>'+(c?' le '+esc(frDT(c.created_at))+' · modifiée le '+esc(frDT(c.updated_at))+' · version '+c.version:'')+'</div>'
   +'<div class="cfErrMsg" id="cfFormErr" role="alert"></div></form>'
   +(c?'<details class="cfHist"><summary>Historique</summary><div id="cfHistL"><p class="cfEmpty">Chargement…</p></div></details>':'<p class="cfNote">Après la création, la commande s’ouvre : ajoutez-y les articles.</p>');
  var foot=(ro?'':'<button type="button" class="cfBtn cfPri" data-cfd="save">'+(neu?'Créer la commande':'Enregistrer')+'</button>')+'<button type="button" class="cfBtn" data-cfd="close">'+(ro?'Fermer':'Annuler')+'</button>';
  openDlg(neu?'Nouvelle commande fournisseur':(ro?'Commande ':'Modifier la commande ')+c.numero,body,foot,ro?'[data-cfd="close"]':'#cfNum');
  if(c&&online())API.histo(c.id).then(function(h){var e=$('cfHistL');if(!e)return;e.innerHTML=h.length?'<ul class="cfHistL">'+h.map(function(x){return '<li><b>'+esc(frDT(x.ts))+'</b> · '+esc(x.user_nom||'')+' · '+esc(x.action)+(x.detail&&x.detail.resume?' — '+esc(x.detail.resume):'')+'</li>';}).join('')+'</ul>':'<p class="cfEmpty">Aucune action enregistrée.</p>';}).catch(function(e){var el=$('cfHistL');if(el)el.innerHTML='<p class="cfEmpty">'+esc(frErr(e))+'</p>';});}
function lireForm(){return {numero:String($('cfNum').value||'').trim().toUpperCase(),fournisseur_id:$('cfFour').value,date_commande:$('cfDate').value,statut:$('cfStat').value,remarque:String($('cfRem').value||'').trim()||null};}
async function enregistrer(){if(!D||S.busy)return;var v=lireForm(),err=$('cfFormErr');err.textContent='';
  if(!/^[A-Z0-9][A-Z0-9 ._\/-]{1,39}$/.test(v.numero)){err.textContent='N° de commande obligatoire (lettres, chiffres, point, tiret).';$('cfNum').focus();return;}
  if(!v.fournisseur_id){err.textContent='Choisissez le fournisseur.';$('cfFour').focus();return;}
  if(!/^\d{4}-\d{2}-\d{2}$/.test(v.date_commande)){err.textContent='Date de la commande obligatoire.';$('cfDate').focus();return;}
  if(!online()){err.textContent='Hors ligne : enregistrement impossible.';return;}
  S.busy=true;var btn=dlg.querySelector('[data-cfd="save"]');if(btn){btn.disabled=true;btn.textContent='Enregistrement…';}
  try{
    if(D.neu){var row=await API.creer(Object.assign({},v,{ajoute_par_nom:me()}));await API.journal(row.id,row.numero,'CREATION',{resume:'Commande créée ('+(fourById(v.fournisseur_id)||{}).nom+', '+frDate(v.date_commande)+', '+stLabel(v.statut)+')'}).catch(function(){});
      D.dirty=false;closeDlg();toast2('Commande '+row.numero+' créée.');S.openAfter=row.id;}
    else{var c=D.c,ch=[];['numero','fournisseur_id','date_commande','statut','remarque'].forEach(function(k){if(String(c[k]==null?'':c[k])!==String(v[k]==null?'':v[k]))ch.push(k);});
      if(!ch.length){D.dirty=false;closeDlg();toast2('Aucune modification.');}
      else{var up=await API.modifier(c.id,c.version,v);
        if(!up){var cur=await API.lire(c.id);throw new Error(cur&&cur.version!==c.version?'Cette commande a été modifiée par un collègue pendant votre saisie. Fermez la fiche, actualisez la liste puis recommencez (vos changements n’ont pas été enregistrés).':'Droit insuffisant ou commande supprimée.');}
        var lab={numero:'n°',fournisseur_id:'fournisseur',date_commande:'date',statut:'statut',remarque:'remarque'};
        await API.journal(c.id,up.numero,'MODIFICATION',{champs:ch,resume:ch.map(function(k){return lab[k]+(k==='statut'?' : '+stLabel(c.statut)+' → '+stLabel(v.statut):'');}).join(', ')}).catch(function(){});
        D.dirty=false;closeDlg();toast2('Commande '+up.numero+' enregistrée.');}}
    await charger();
    if(O){var nc=S.cmds.find(function(x){return x.id===O.c.id;});if(nc){O.c=nc;renderOrd();}}
    if(S.openAfter){var oc=S.cmds.find(function(x){return x.id===S.openAfter;});S.openAfter=null;if(oc)ouvrirFiche(oc);}}
  catch(e){err.textContent=frErr(e);}finally{S.busy=false;if(btn&&document.contains(btn)){btn.disabled=false;btn.textContent=D&&D.neu?'Créer la commande':'Enregistrer';}keepFocus();}}
async function supprimer(c){if(!c||!can('delete'))return;if(!online()){toast2('Hors ligne : suppression impossible.',true);return;}
  if(!await MGT_DLG.confirmer('Supprimer la commande '+c.numero+' ?\nElle sera masquée de la liste mais conservée (historique compris).'))return;
  try{var up=await API.modifier(c.id,c.version,{deleted_at:new Date().toISOString(),deleted_by:(window.CRM_USER&&window.CRM_USER.user_id)||null});
    if(!up){var cur=await API.lire(c.id);throw new Error(cur&&cur.version!==c.version?'La commande a été modifiée entre-temps : actualisez la liste puis recommencez.':'Droit insuffisant.');}
    await API.journal(c.id,c.numero,'SUPPRESSION',{resume:'Commande supprimée (masquée, conservée)'}).catch(function(){});toast2('Commande '+c.numero+' supprimée.');await charger();}
  catch(e){MGT_DLG.informer('Suppression impossible : '+frErr(e));}}

/* =================== 6) FOURNISSEURS =================== */
function fourList(){var ro=S.offline||!online(),ed=can('edit')&&!ro,cr=(can('create')||can('edit'))&&!ro;
  return '<div class="cfFourAdd">'+(cr?'<button type="button" class="cfBtn cfPri" data-cfd="fnew">+ Ajouter un fournisseur</button>':'')+'</div><table class="cfTable cfTableF"><thead><tr><th>Nom</th><th>Code</th><th>Marque (Listing)</th><th>Contact</th><th>État</th><th><span class="cfSr">Actions</span></th></tr></thead><tbody>'
   +S.fours.map(function(f){return '<tr><td class="b">'+esc(f.nom)+'</td><td>'+esc(f.code||'')+'</td><td>'+esc(f.marque_listing||'')+'</td><td>'+esc([f.contact,f.email,f.telephone].filter(Boolean).join(' · '))+'</td><td>'+(f.actif?'Actif':'Inactif')+'</td><td class="cfAct">'+(ed?'<button type="button" class="cfBtn cfSm" data-cfd-fedit="'+f.id+'">Modifier</button><button type="button" class="cfBtn cfSm" data-cfd-ftog="'+f.id+'">'+(f.actif?'Désactiver':'Réactiver')+'</button>':'')+'</td></tr>';}).join('')+'</tbody></table>';}
function ouvrirFours(){D={fours:true,dirty:false};openDlg('Fournisseurs',fourList(),'<button type="button" class="cfBtn" data-cfd="close">Fermer</button>');}
function ouvrirFour(f){D={four:f||null,dirty:false};var x=f||{};var fld=function(id,l,v,t){return '<label class="cfF"><span>'+l+'</span><input id="'+id+'" '+(t?'type="'+t+'" ':'')+'value="'+esc(v||'')+'" maxlength="120"></label>';};
  openDlg(f?'Modifier le fournisseur '+f.nom:'Nouveau fournisseur','<form class="cfForm" onsubmit="return false" autocomplete="off">'+fld('cfFNom','Nom',x.nom)+fld('cfFCode','Code',x.code)+fld('cfFMarque','Marque dans le Listing (pour les prix)',x.marque_listing)+fld('cfFContact','Contact',x.contact)+fld('cfFEmail','E-mail',x.email,'email')+fld('cfFTel','Téléphone',x.telephone,'tel')+'<label class="cfF cfF2"><span>Une confirmation validée met à jour dans le Listing</span><select id="cfFMaj"><option value="achat"'+(x.maj_listing!=='achat_catalogue'?' selected':'')+'>le prix d’achat seul</option><option value="achat_catalogue"'+(x.maj_listing==='achat_catalogue'?' selected':'')+'>le prix d’achat et le prix catalogue</option></select></label><label class="cfF cfF2"><span>Notes</span><textarea id="cfFNotes" rows="2" maxlength="1000">'+esc(x.notes||'')+'</textarea></label><div class="cfErrMsg" id="cfFormErr" role="alert"></div></form>',
    '<button type="button" class="cfBtn cfPri" data-cfd="fsave">Enregistrer</button><button type="button" class="cfBtn" data-cfd="fback">Retour</button>','#cfFNom');}
async function enregistrerFour(){var g=function(id){return String(($(id)||{}).value||'').trim();},v={nom:g('cfFNom').toUpperCase(),code:g('cfFCode')||null,marque_listing:g('cfFMarque').toUpperCase()||null,contact:g('cfFContact')||null,email:g('cfFEmail')||null,telephone:g('cfFTel')||null,notes:g('cfFNotes')||null},err=$('cfFormErr');if($('cfFMaj'))v.maj_listing=$('cfFMaj').value;
  if(!v.nom){err.textContent='Nom du fournisseur obligatoire.';return;}
  try{if(D.four)await API.fModifier(D.four.id,v);else await API.fCreer(v);D.dirty=false;await charger();ouvrirFours();toast2('Fournisseur '+v.nom+' enregistré.');}catch(e){err.textContent=frErr(e);}}
async function basculerFour(id){var f=fourById(id);if(!f)return;if(f.actif&&!await MGT_DLG.confirmer('Désactiver le fournisseur '+f.nom+' ?\nIl ne sera plus proposé pour les nouvelles commandes ; ses commandes existantes sont conservées.'))return;
  try{await API.fModifier(id,{actif:!f.actif});await charger();ouvrirFours();}catch(e){MGT_DLG.informer('Impossible : '+frErr(e));}}

/* =================== 6b) FICHE COMMANDE : LIGNES ET CALCULS (CF3) ===================
   Colonnes du modèle CD026.014 : Indice, Article, Description, Qté, P. CATALOGUE, PU.A, PT.A, STOCK RÉEL,
   Qté CD clients, Qté STCK, PU.V, PT Qté vendu, VALEUR STOCK (en PA) + date de livraison (décision validée).
   Formules : PT.A = PU.A × Qté ; Qté STCK = Qté − Qté CD ; PT vendu = PU.V × Qté CD ; Valeur stock = Qté STCK × PU.A.
   Qté CD clients = somme des affectations (saisie en CF4).
   Prix : repris du Listing (P. catalogue, PU.A, PU.V) au moment de l'ajout ; PU.V modifiable ; PU.A saisi à la main
   seulement si l'article est absent du Listing. Sans le droit « commandes-prix » : ni P. catalogue, ni PU.A, ni PT.A,
   ni valeur du stock (Supabase ne les renvoie pas). Lignes spéciales frais / transport / remise : montant en PU.A,
   la remise est déduite du total. */
function canPrix(){try{return typeof window.CRM_CAN!=='function'||window.CRM_CAN('commandes-prix','view');}catch(e){return false;}}
function num(v){if(v==null)return null;var s=String(v).replace(/[\s  ]/g,'').replace(',','.');if(s==='')return null;var n=Number(s);return Number.isFinite(n)?n:NaN;}
function r3(x){return Math.round(x*1000)/1000;}
function fN(n,min){if(n==null||!Number.isFinite(+n))return '—';return (+n).toLocaleString('fr-FR',{minimumFractionDigits:min==null?2:min,maximumFractionDigits:3});}
function fQ(n){return fN(n,0);}
function inV(n){return n==null?'':String(+n).replace('.',',');}
var TYPES={article:'Article',frais:'Frais',transport:'Transport',remise:'Remise'};
var LAPI={
  lignes:function(cid){return q(client().from('mgt_cf_lignes').select('id,commande_id,indice,article,description,qte,pu_vente,pu_vente_source,stock_reel,qte_recue,type_ligne,date_livraison,ref_fournisseur,listing_id,updated_at').eq('commande_id',cid).order('indice',{ascending:true}));},
  prix:function(ids){return ids.length?q(client().from('mgt_cf_prix_achat').select('ligne_id,pu_achat,prix_catalogue,source').in('ligne_id',ids)):Promise.resolve([]);},
  aff:function(ids){return ids.length?q(client().from('mgt_cf_affectations').select('id,ligne_id,client_id,client_nom,qte,created_at').in('ligne_id',ids).order('created_at',{ascending:true})):Promise.resolve([]);},
  affCreer:async function(o){var r=await q(client().from('mgt_cf_affectations').insert(o).select('*'));return r[0];},
  affSuppr:function(id){return q(client().from('mgt_cf_affectations').delete().eq('id',id).select('id'));},
  creer:async function(o){var r=await q(client().from('mgt_cf_lignes').insert(o).select('*'));return r[0];},
  modifier:async function(id,stamp,patch){var r=await q(client().from('mgt_cf_lignes').update(patch).eq('id',id).eq('updated_at',stamp).select('*'));return r[0]||null;},
  supprimer:function(id){return q(client().from('mgt_cf_lignes').delete().eq('id',id));},
  setPrix:function(lid,pa,cat,src){return q(client().rpc('mgt_cf_set_prix_achat',{p_ligne_id:lid,p_pu_achat:pa,p_prix_catalogue:cat,p_source:src}));}
};
var O=null; /* fiche ouverte : {c, lignes, prix:{id:{…}}, aff:{id:qte}, err, loaded, offline} */
var ord=document.createElement('section');ord.id='cfOrd';ord.className='cfModule cfOrd';ord.hidden=true;ord.setAttribute('aria-labelledby','cfOrdT');document.body.appendChild(ord);
function calc(l){var t=l.type_ligne||'article',qq=+l.qte||0,p=O.prix[l.id],pa=p&&p.pu_achat!=null?+p.pu_achat:null,pv=l.pu_vente!=null?+l.pu_vente:null,cd=O.aff[l.id]||0;
  if(t!=='article'){var sg=t==='remise'?-1:1;return {spec:true,pa:pa,ptA:pa==null?null:sg*pa*qq};}
  var qs=qq-cd;return {pa:pa,cat:p&&p.prix_catalogue!=null?+p.prix_catalogue:null,pv:pv,cd:cd,qs:qs,ptA:pa==null?null:pa*qq,ptV:pv==null?null:pv*cd,vs:pa==null?null:qs*pa};}
function totaux(){var t={a:0,v:0,s:0,sansPA:0,sansPV:0};(O.lignes||[]).forEach(function(l){var k=calc(l);if(k.ptA!=null)t.a+=k.ptA;else t.sansPA++;if(!k.spec){if(k.ptV!=null)t.v+=k.ptV;else if(k.cd)t.sansPV++;if(k.vs!=null)t.s+=k.vs;}});t.a=r3(t.a);t.v=r3(t.v);t.s=r3(t.s);return t;}
function doublons(){var g={},d={};(O.lignes||[]).forEach(function(l){if((l.type_ligne||'article')!=='article')return;var k=String(l.article||'').trim().toUpperCase();(g[k]=g[k]||[]).push(l);});Object.keys(g).forEach(function(k){var a=g[k];if(a.length>1)a.forEach(function(l){d[l.id]=a.filter(function(x){return x!==l;}).map(function(x){return x.indice;}).join(', ');});});return d;}
function roO(){return !O||O.offline||!online()||O.err==='CF3A';}
function srcTag(s,lst){if(s==='listing')return '<small class="cfSrc">Listing</small>';if(s==='manuel')return '<small class="cfSrc cfSrcM">'+(lst?'modifié à la main':'saisi à la main')+'</small>';if(s==='pdf')return '<small class="cfSrc">lu dans le PDF</small>';if(s==='pdf_corrige')return '<small class="cfSrc cfSrcM">corrigé à la main</small>';return '';}
function renderOrd(){if(!O||ord.hidden)return;var c=O.c,fo=fourById(c.fournisseur_id),P=canPrix(),ro=roO(),addOk=!ro&&(can('create')||can('edit')),edOk=!ro&&can('edit'),dbl=O.loaded?doublons():{};
  var h='<div class="cfHead"><div><button type="button" class="cfBtn cfBack" data-cfo="back" aria-label="Retour à la liste des commandes">← Liste</button><h2 id="cfOrdT" tabindex="-1">Commande '+esc(c.numero)+'</h2>'
   +'<div class="cfSub">'+esc(fo?fo.nom:'—')+' · '+esc(frDate(c.date_commande))+' · <span class="cfSt cfSt-'+esc(c.statut)+'">'+esc(stLabel(c.statut))+'</span> · ajoutée par '+esc(c.ajoute_par_nom||'—')+'</div>'+stepper(c)+'</div>'
   +'<div class="cfHeadR">'+(addOk?'<button type="button" class="cfBtn cfPri" data-cfo="add">+ Article</button>':'')+(addOk&&P?'<button type="button" class="cfBtn" data-cfo="addsp">+ Frais / transport / remise</button>':'')+(addOk&&O.loaded?'<button type="button" class="cfBtn" data-cfo="imp">Importer Excel</button>':'')+(can('export')&&O.loaded?'<button type="button" class="cfBtn" data-cfo="exp">Exporter Excel</button>':'')+(edOk&&nextStatut(c.statut)?'<button type="button" class="cfBtn" data-cfo="next">Passer à « '+esc(stLabel(nextStatut(c.statut)))+' »</button>':'')+(O.loaded&&c.statut!=='brouillon'&&c.statut!=='annulee'&&(O.lignes||[]).length?'<button type="button" class="cfBtn" data-cfo="rec">Réception</button>':'')
   +'<button type="button" class="cfBtn" data-cf-edit="'+esc(c.id)+'">'+(edOk?'Modifier l’en-tête':'En-tête et historique')+'</button></div></div>';
  var msg=O.err==='CF3A'?'Le script CF3a n’a pas encore été exécuté dans Supabase : les lignes ne peuvent pas être affichées ni saisies. Exécutez « CF3a_colonnes_lignes.sql » (après un Backup complet).':(O.err||(O.offline?'Hors ligne : lignes enregistrées sur cet appareil le '+frDT(O.at)+', en lecture seule.':''));
  h+='<div class="cfFlow" id="cfParcours" role="group" aria-label="Parcours de la commande"></div>';
  h+='<div class="cfBanner'+(O.err?' cfErr':'')+'" role="status"'+(msg?'':' hidden')+'>'+esc(msg)+'</div>';
  if(!O.loaded){ord.innerHTML=h+(O.err?'':'<p class="cfEmpty">Chargement des lignes…</p>');return;}
  var L=O.lignes,T=totaux();
  if(!L.length)h+='<p class="cfEmpty">Aucune ligne pour le moment.'+(addOk?' Cliquez sur « + Article » pour ajouter un article du Listing.':'')+'</p>';
  else{
    var th='<th class="n">Ind.</th><th>Article</th><th>Description</th><th class="n">Qté</th>'+(P?'<th class="n">P. catalogue</th><th class="n">PU.A</th><th class="n">PT.A</th>':'')+'<th class="n">Stock réel</th><th class="n">Qté CD clients</th><th class="n">Qté stock</th><th class="n">PU.V</th><th class="n">PT vendu</th>'+(P?'<th class="n">Valeur stock (PA)</th>':'')+'<th>Livraison</th><th><span class="cfSr">Actions</span></th>';
    var acts=function(l){return (edOk?'<button type="button" class="cfBtn cfSm" data-cfo-edit="'+l.id+'" aria-label="Modifier la ligne '+l.indice+'">Modifier</button><button type="button" class="cfBtn cfSm cfDanger cfIco" data-cfo-del="'+l.id+'" aria-label="Supprimer la ligne '+l.indice+'" title="Supprimer la ligne"><span class="cfIcoD" aria-hidden="true">✕</span><span class="cfIcoT">Suppr.</span></button>':'<button type="button" class="cfBtn cfSm" data-cfo-edit="'+l.id+'" aria-label="Voir la ligne '+l.indice+'">Voir</button>');};
    var warnPA=function(l,k){return P&&k.pa==null?' <span class="cfWarn">PU.A manquant</span>':'';};
    h+='<div class="cfTblWrap"><table class="cfTable cfLig"><thead><tr>'+th+'</tr></thead><tbody>'+L.map(function(l){var k=calc(l),sp=k.spec;
      return '<tr data-cfo-row="'+l.id+'"'+(sp?' class="cfSpec"':'')+'><td class="n">'+esc(l.indice)+'</td><td class="b">'+esc(sp?TYPES[l.type_ligne]:l.article)+(dbl[l.id]?' <span class="cfWarn">en double (l. '+dbl[l.id]+')</span>':'')+(l.ref_fournisseur?'<small class="cfSrc">réf. fourn. '+esc(l.ref_fournisseur)+'</small>':'')+'</td><td>'+esc(l.description||'')+'</td><td class="n">'+fQ(l.qte)+(+l.qte_recue?'<small class="cfSrc cfRecu">reçu '+fQ(l.qte_recue)+'</small>':'')+'</td>'
       +(P?'<td class="n">'+(sp?'—':fN(k.cat))+'</td><td class="n">'+fN(k.pa)+(O.prix[l.id]?srcTag(O.prix[l.id].source,!!l.listing_id):'')+warnPA(l,k)+'</td><td class="n b">'+fN(k.ptA)+'</td>':'')
       +(sp?'<td class="n">—</td><td class="n">—</td><td class="n">—</td><td class="n">—</td><td class="n">—</td>'+(P?'<td class="n">—</td>':''):'<td class="n">'+(l.stock_reel==null?'—':fQ(l.stock_reel))+'</td><td class="n cfCdCell">'+affBtn(l,k)+'</td><td class="n'+(k.qs<0?' cfNeg':'')+'">'+fQ(k.qs)+'</td><td class="n">'+fN(k.pv)+srcTag(l.pu_vente_source,!!l.listing_id)+'</td><td class="n">'+fN(k.ptV)+'</td>'+(P?'<td class="n">'+fN(k.vs)+'</td>':''))
       +'<td>'+esc(l.date_livraison?frDate(l.date_livraison):'')+'</td><td class="cfAct">'+acts(l)+'</td></tr>';}).join('')+'</tbody></table></div>';
    h+='<div class="cfCards">'+L.map(function(l){var k=calc(l),sp=k.spec;return '<article class="cfCard cfLCard'+(sp?' cfSpec':'')+'" data-cfo-card="'+l.id+'"><div class="cfCardH"><b>'+esc(l.indice)+'. '+esc(sp?TYPES[l.type_ligne]:l.article)+'</b><span>'+(sp?'':'Qté '+fQ(l.qte))+'</span></div>'
      +'<div class="cfCardM">'+esc(l.description||'')+(dbl[l.id]?' <span class="cfWarn">en double (l. '+dbl[l.id]+')</span>':'')+'</div>'
      +(sp?(P?'<div class="cfKV"><span>Montant</span><b>'+fN(k.ptA)+'</b></div>':''):
        (P?'<div class="cfKV"><span>PU.A</span><b>'+fN(k.pa)+warnPA(l,k)+'</b></div><div class="cfKV"><span>PT.A</span><b>'+fN(k.ptA)+'</b></div>':'')
        +'<div class="cfKV"><span>PU.V</span><b>'+fN(k.pv)+'</b></div><div class="cfKV"><span>Qté CD clients / stock</span><b>'+fQ(k.cd)+' / '+fQ(k.qs)+'</b></div>'+(affNoms(l)?'<div class="cfKV"><span>Clients</span><b>'+esc(affNoms(l))+'</b></div>':'')+'<div class="cfKV"><span>PT vendu</span><b>'+fN(k.ptV)+'</b></div>'+(P?'<div class="cfKV"><span>Valeur stock</span><b>'+fN(k.vs)+'</b></div>':'')
        +(l.date_livraison?'<div class="cfKV"><span>Livraison</span><b>'+esc(frDate(l.date_livraison))+'</b></div>':''))
      +'<div class="cfCardA">'+(sp?'':'<button type="button" class="cfBtn cfSm" data-cfo-aff="'+l.id+'">Clients ('+fQ(k.cd)+')</button>')+acts(l)+'</div></article>';}).join('')+'</div>';
  }
  h+='<div class="cfTot" role="group" aria-label="Totaux de la commande">'+(P?'<div><span>Total de la commande (PT.A)</span><b id="cfTotA">'+fN(T.a)+'</b></div>':'')+'<div><span>Total des articles vendus (PT vendu)</span><b id="cfTotV">'+fN(T.v)+'</b></div>'+(P?'<div><span>Valeur du stock (en PA)</span><b id="cfTotS">'+fN(T.s)+'</b></div>':'')+'</div>';
  if(L.length)h+=recapClients(P);
  h+='<details class="cfHist cfPJ" id="cfDocsF"></details><details class="cfHist cfPJ" id="cfPJ"></details>';
  var notes=[];if(P&&T.sansPA)notes.push(T.sansPA+' ligne(s) sans PU.A, non comptée(s) dans le total de la commande.');
  notes.push('« Qté CD clients » = quantités affectées aux clients (cliquez la quantité pour affecter) ; le reste de la quantité commandée est compté en stock.');
  if(!P)notes.push('Prix d’achat, total de la commande et valeur du stock masqués selon vos droits.');
  h+='<p class="cfNote">'+notes.map(esc).join('<br>')+'</p>';
  ord.innerHTML=h;renderPJ();renderDocsFiche();}
async function chargerFiche(){var c=O.c,key='lignes:'+c.id;O.err='';
  if(!online()){var k=await CACHE.get(key);O.offline=true;if(k){O.lignes=k.lignes;O.prix=canPrix()?k.prix||{}:{};O.aff=k.aff||{};O.affL=k.affL||{};O.at=k.at;O.loaded=true;}else O.err='Hors ligne : les lignes de cette commande n’ont pas encore été ouvertes sur cet appareil.';renderOrd();return;}
  try{var L=await LAPI.lignes(c.id),ids=L.map(function(l){return l.id;});
    var r=await Promise.all([canPrix()?LAPI.prix(ids):Promise.resolve([]),LAPI.aff(ids)]),pr={},af={};
    r[0].forEach(function(p){pr[p.ligne_id]=p;});var al={};r[1].forEach(function(a){af[a.ligne_id]=r3((af[a.ligne_id]||0)+(+a.qte||0));(al[a.ligne_id]=al[a.ligne_id]||[]).push(a);});
    O.lignes=L;O.prix=pr;O.aff=af;O.affL=al;O.loaded=true;O.offline=false;O.at=new Date().toISOString();
    CACHE.set(key,{at:O.at,lignes:L,prix:canPrix()?pr:{},aff:af,affL:al});}
  catch(e){var m=String(e&&(e.message||'')),cd=e&&e.code;
    if(cd==='42703'||cd==='PGRST204'||/type_ligne|date_livraison|listing_id|ref_fournisseur/.test(m)&&/does not exist|column/.test(m))O.err='CF3A';
    else{var k2=await CACHE.get(key);O.err='Chargement des lignes impossible : '+frErr(e)+(k2?' Affichage de la dernière version enregistrée (lecture seule).':'');if(k2){O.lignes=k2.lignes;O.prix=canPrix()?k2.prix||{}:{};O.aff=k2.aff||{};O.affL=k2.affL||{};O.at=k2.at;O.loaded=true;O.offline=true;}}}
  renderOrd();}
var ordLast=null;
function ouvrirFiche(c){if(!c)return;ordLast=document.activeElement;O={c:c,lignes:[],prix:{},aff:{},affL:{},loaded:false};ord.hidden=false;document.body.classList.add('cfOrdOpen');renderOrd();chargerFiche().then(function(){chargerPieces();chargerDocsFiche();var t=$('cfOrdT');if(t)try{t.focus();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(319,e)}});}
function fermerFiche(){if(ord.hidden)return;var cid=O&&O.c.id;ord.hidden=true;O=null;document.body.classList.remove('cfOrdOpen');render();if(V.view==='docs'){DOCS.data=null;chargerDocs();}else if(V.view!=='cmds'){V.data=null;chargerVues();}
  /* le focus revient sur le bouton « Ouvrir » de cette commande (celui qui est visible : tableau sur PC, carte sur téléphone) */
  var t=cid?[].slice.call(mod.querySelectorAll('[data-cf-open="'+cid+'"]')).filter(function(x){return x.offsetParent!==null;})[0]:null;try{(t||mod.querySelector('[data-cf="close"]')).focus();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(320,e)}}
/* ---- fenêtre « ligne » ---- */
function fourDeO(){return O&&fourById(O.c.fournisseur_id);}
function ouvrirLigne(l,typeSpec){var P=canPrix(),sp=typeSpec||(l&&l.type_ligne&&l.type_ligne!=='article'?l.type_ligne:null),ro=roO()||(l?!can('edit'):!(can('create')||can('edit')));
  var p=l?O.prix[l.id]||null:null,next=(O.lignes||[]).reduce(function(m,x){return Math.max(m,+x.indice||0);},0)+1;
  D={ligne:true,l:l||null,sp:sp,dirty:false,ro:ro,lst:null,listingId:l?l.listing_id||null:null,lpv:null};
  var RO=ro?' readonly':'',DIS=ro?' disabled':'',fo=fourDeO();
  var b='<form class="cfForm" id="cfLForm" onsubmit="return false" autocomplete="off">';
  if(sp){b+='<label class="cfF"><span>Type de ligne</span><select id="cfLType"'+DIS+'>'+['frais','transport','remise'].map(function(t){return '<option value="'+t+'"'+(sp===t?' selected':'')+'>'+TYPES[t]+'</option>';}).join('')+'</select></label>'
      +'<label class="cfF"><span>Montant HT'+(sp==='remise'?' (déduit du total)':'')+'</span><input id="cfLPa" inputmode="decimal" value="'+esc(inV(p&&p.pu_achat))+'"'+RO+'></label>'
      +'<label class="cfF cfF2"><span>Description</span><input id="cfLDesc" maxlength="200" value="'+esc(l&&l.description||'')+'"'+RO+'></label>';}
  else{b+='<div class="cfF cfF2 cfLA"><label for="cfLArt" class="cfLbl">Article (référence) — recherche dans le Listing'+(fo&&fo.marque_listing?' ('+esc(fo.marque_listing)+')':'')+'</label><input id="cfLArt" maxlength="60" value="'+esc(l&&l.article||'')+'"'+RO+' aria-describedby="cfLInfo" aria-controls="cfLRes" aria-autocomplete="list">'
      +'<div id="cfLRes" class="cfLRes" role="listbox" aria-label="Articles du Listing" hidden></div>'+(fo&&fo.marque_listing&&!ro?'<label class="cfChk" for="cfLAll"><input type="checkbox" id="cfLAll"> Chercher dans tout le Listing (toutes marques)</label>':'')+'<small id="cfLInfo" class="cfLInfo"></small></div>'
      +'<label class="cfF cfF2"><span>Description</span><input id="cfLDesc" maxlength="200" value="'+esc(l&&l.description||'')+'"'+RO+'></label>'
      +'<label class="cfF"><span>Quantité</span><input id="cfLQte" inputmode="decimal" value="'+esc(inV(l?l.qte:1))+'"'+RO+'></label>'
      +'<label class="cfF"><span>PU.V (prix de vente unitaire)</span><input id="cfLPv" inputmode="decimal" value="'+esc(inV(l&&l.pu_vente))+'"'+RO+'><small id="cfLPvInfo"></small></label>'
      +(P?'<label class="cfF"><span>P. catalogue</span><input id="cfLCat" inputmode="decimal" value="'+esc(inV(p&&p.prix_catalogue))+'"'+RO+'></label><label class="cfF"><span>PU.A (prix d’achat unitaire)</span><input id="cfLPa" inputmode="decimal" value="'+esc(inV(p&&p.pu_achat))+'"'+RO+'><small id="cfLPaInfo"></small></label>'
          :'<p class="cfF cfF2 cfNote" id="cfLPaInfo"></p>')
      +'<label class="cfF"><span>Stock réel (optionnel)</span><input id="cfLStock" inputmode="decimal" value="'+esc(inV(l&&l.stock_reel))+'"'+RO+'></label>'
      +'<label class="cfF"><span>Date de livraison (optionnelle)</span><input id="cfLDate" type="date" value="'+esc(l&&l.date_livraison||'')+'"'+RO+'></label>'
      +'<label class="cfF"><span>Référence fournisseur (optionnelle)</span><input id="cfLRef" maxlength="60" value="'+esc(l&&l.ref_fournisseur||'')+'"'+RO+'></label>';}
  b+='<label class="cfF"><span>Indice (n° de ligne)</span><input id="cfLInd" inputmode="numeric" value="'+esc(l?l.indice:next)+'"'+RO+'></label><div class="cfErrMsg" id="cfFormErr" role="alert"></div></form>';
  var title=(l?(ro?'Ligne ':'Modifier la ligne ')+l.indice:(sp?'Nouvelle ligne de frais / transport / remise':'Nouvel article'))+' — '+O.c.numero;
  openDlg(title,b,(ro?'':'<button type="button" class="cfBtn cfPri" data-cfd="lsave">'+(l?'Enregistrer':'Ajouter la ligne')+'</button>')+'<button type="button" class="cfBtn" data-cfd="close">'+(ro?'Fermer':'Annuler')+'</button>',ro?'[data-cfd="close"]':(sp?'#cfLPa':'#cfLArt'));
  if(!sp)majInfos();}
function majInfos(){if(!D||!D.ligne||D.sp)return;var P=canPrix(),li=$('cfLInfo'),pai=$('cfLPaInfo'),pvi=$('cfLPvInfo'),lk=!!D.listingId;
  if(li)li.textContent=lk?'Article du Listing : prix repris du Listing.':(String(($('cfLArt')||{}).value||'').trim()?'Article absent du Listing (ou non choisi dans la liste) : prix saisis à la main.':'Tapez une référence ou une désignation, puis choisissez l’article dans la liste.');
  if(P){['cfLPa','cfLCat'].forEach(function(id){var e=$(id);if(e&&!D.ro){e.readOnly=lk;e.classList.toggle('cfLocked',lk);}});if(pai)pai.textContent=lk?'Repris du Listing (non modifiable).':'À saisir : article absent du Listing.';}
  else if(pai)pai.textContent=lk?'Prix d’achat repris du Listing (non affiché selon vos droits).':'Article absent du Listing : le prix d’achat sera complété par une personne autorisée.';
  if(pvi){var v=num(($('cfLPv')||{}).value);pvi.textContent=D.lpv!=null?('Listing : '+fN(D.lpv)+(v!=null&&Math.abs(v-D.lpv)>0.0005?' — modifié à la main':'')):'';}}
var lsTimer=null,lsSeq=0;
function lsSearch(){clearTimeout(lsTimer);lsTimer=setTimeout(async function(){if(!D||!D.ligne||D.sp||D.ro)return;var qv=String(($('cfLArt')||{}).value||'').trim(),res=$('cfLRes'),my=++lsSeq;if(!res)return;
  if(qv.length<2||typeof dm==='undefined'||!dm.listingSearch){res.hidden=true;res.innerHTML='';return;}
  var all=await dm.listingSearch(qv).catch(function(){return [];});if(my!==lsSeq||!D)return;var fo=fourDeO(),mq=fo&&fo.marque_listing&&!(($('cfLAll')||{}).checked)?norm(fo.marque_listing):'';
  var L=mq?all.filter(function(a){return norm(a.marque)===mq;}):all;L.sort(function(a,b){var A=norm(a.reference)===norm(qv)?0:1,B=norm(b.reference)===norm(qv)?0:1;return A-B;});
  var top=L.slice(0,8);res.innerHTML=top.length?top.map(function(a){return '<button type="button" role="option" class="cfLOpt" data-cfl-pick="'+esc(a.id)+'"><b>'+esc(a.reference)+'</b> '+esc(a.designation||'')+'<small>'+esc(a.marque||'')+' · vente '+fN(a.prixVente)+'</small></button>';}).join('')+(L.length>8?'<small class="cfLMore">'+(L.length-8)+' autre(s) : précisez.</small>':'')
    :'<small class="cfLMore">Aucun article'+(mq?' '+esc(fo.marque_listing):'')+' trouvé dans le Listing'+(mq&&all.length?' ('+all.length+' dans d’autres marques : cochez « tout le Listing »)':'')+'.</small>';res.hidden=false;},180);}
async function choisirArticle(id){var a=typeof dm!=='undefined'&&dm.listingGetArticle?await dm.listingGetArticle(id):null;if(!a||!D)return;var P=canPrix();
  D.listingId=a.id;D.lpv=a.prixVente!=null?+a.prixVente:null;D.lpa=a.prixAchat!=null?+a.prixAchat:null;D.lcat=a.prixCatalogue!=null?+a.prixCatalogue:null;D.dirty=true;
  $('cfLArt').value=a.reference||'';$('cfLDesc').value=a.designation||'';$('cfLPv').value=inV(D.lpv);if(P){$('cfLPa').value=inV(D.lpa);$('cfLCat').value=inV(D.lcat);}
  var r=$('cfLRes');r.hidden=true;r.innerHTML='';majInfos();try{$('cfLQte').focus();$('cfLQte').select();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(321,e)}}
async function enregistrerLigne(){if(!D||!D.ligne||S.busy)return;var err=$('cfFormErr'),P=canPrix(),l=D.l,sp=D.sp;err.textContent='';
  var g=function(id){return ($(id)||{}).value;},ind=num(g('cfLInd'));
  if(!(ind>0)||Math.round(ind)!==ind){err.textContent='Indice : nombre entier positif.';return;}
  var row={indice:ind},pa=null,cat=null,src=null;
  if(sp){var typ=g('cfLType');pa=num(g('cfLPa'));if(pa==null||isNaN(pa)||pa<=0){err.textContent='Montant HT obligatoire (nombre positif).';$('cfLPa').focus();return;}
    Object.assign(row,{type_ligne:typ,article:typ.toUpperCase(),description:String(g('cfLDesc')||'').trim()||null,qte:1,pu_vente:null,pu_vente_source:null,listing_id:null});src='manuel';}
  else{var art=String(g('cfLArt')||'').trim().toUpperCase(),qte=num(g('cfLQte')),pv=num(g('cfLPv')),st=num(g('cfLStock'));
    if(!art){err.textContent='Article obligatoire.';$('cfLArt').focus();return;}
    if(qte==null||isNaN(qte)||qte<=0){err.textContent='Quantité obligatoire (nombre positif).';$('cfLQte').focus();return;}
    if(isNaN(pv)||pv!=null&&pv<0){err.textContent='PU.V invalide.';$('cfLPv').focus();return;}
    if(isNaN(st)||st!=null&&st<0){err.textContent='Stock réel invalide.';return;}
    /* article tapé sans le choisir dans la liste mais présent dans le Listing : rattaché automatiquement (PU.A = Listing) */
    if(!D.listingId&&typeof dm!=='undefined'&&dm.listingFindByReference){var f=await dm.listingFindByReference(art).catch(function(){return [];});var fo=fourDeO(),mq=fo&&fo.marque_listing?norm(fo.marque_listing):'';var f2=mq?f.filter(function(a){return norm(a.marque)===mq;}):f;if(f2.length===1)f=f2;
      if(f.length===1){var a=f[0];D.listingId=a.id;D.lpv=a.prixVente!=null?+a.prixVente:null;D.lpa=a.prixAchat!=null?+a.prixAchat:null;D.lcat=a.prixCatalogue!=null?+a.prixCatalogue:null;if(pv==null)pv=D.lpv;if(!String(g('cfLDesc')||'').trim())$('cfLDesc').value=a.designation||'';toast2('Article '+art+' trouvé dans le Listing : prix d’achat repris du Listing.');}}
    var dbl=(O.lignes||[]).find(function(x){return (!l||x.id!==l.id)&&(x.type_ligne||'article')==='article'&&String(x.article||'').trim().toUpperCase()===art;});
    if(dbl&&!await MGT_DLG.confirmer('L’article '+art+' figure déjà ligne '+dbl.indice+'.\nAjouter quand même une seconde ligne ?'))return;
    var linkChanged=!l||D.listingId!==(l.listing_id||null)||art!==String(l.article||'').toUpperCase();
    if(D.listingId){if(linkChanged){pa=D.lpa;cat=D.lcat;src='listing';}}
    else if(P){pa=num(g('cfLPa'));cat=num(g('cfLCat'));if(isNaN(pa)||isNaN(cat)||pa!=null&&pa<0||cat!=null&&cat<0){err.textContent='PU.A ou P. catalogue invalide.';return;}src=pa==null&&cat==null?null:'manuel';
      var old=l&&O.prix[l.id];if(l&&old&&!linkChanged&&+old.pu_achat===pa&&+old.prix_catalogue===cat)src='inchange';}
    var lpv=D.lpv!=null?D.lpv:(l&&l.listing_id&&!linkChanged&&l.pu_vente_source==='listing'?+l.pu_vente:null);
    Object.assign(row,{type_ligne:'article',article:art,description:String(g('cfLDesc')||'').trim()||null,qte:r3(qte),pu_vente:pv==null?null:r3(pv),
      pu_vente_source:pv==null?null:(D.listingId&&lpv!=null&&Math.abs(pv-lpv)<0.0005?'listing':(l&&!linkChanged&&l.pu_vente_source&&+l.pu_vente===pv?l.pu_vente_source:'manuel')),
      stock_reel:st==null?null:r3(st),date_livraison:g('cfLDate')||null,ref_fournisseur:String(g('cfLRef')||'').trim()||null,listing_id:D.listingId||null});}
  if(!online()){err.textContent='Hors ligne : enregistrement impossible.';return;}
  S.busy=true;var btn=dlg.querySelector('[data-cfd="lsave"]');if(btn){btn.disabled=true;btn.textContent='Enregistrement…';}
  try{var saved,act;
    if(!l){saved=await LAPI.creer(Object.assign({commande_id:O.c.id},row));act='LIGNE_AJOUT';}
    else{saved=await LAPI.modifier(l.id,l.updated_at,row);act='LIGNE_MODIFICATION';
      if(!saved)throw new Error('Cette ligne a été modifiée ou supprimée par un collègue pendant votre saisie : fermez, la fiche va se recharger (vos changements n’ont pas été enregistrés).');}
    if(src&&src!=='inchange'&&(pa!=null||cat!=null||src==='manuel'))await LAPI.setPrix(saved.id,pa,cat,src);
    var res=(sp?TYPES[row.type_ligne]:row.article+' × '+fQ(row.qte))+(row.pu_vente!=null?' · PU.V '+fN(row.pu_vente):'');
    await API.journal(O.c.id,O.c.numero,act,{ligne:saved.indice,resume:'Ligne '+saved.indice+' : '+res}).catch(function(){});
    D.dirty=false;closeDlg();toast2('Ligne '+saved.indice+' enregistrée.');await chargerFiche();charger();}
  catch(e){err.textContent=frErr(e);if(/collègue/.test(String(e.message))&&O)chargerFiche();}
  finally{S.busy=false;if(btn&&document.contains(btn)){btn.disabled=false;btn.textContent=l?'Enregistrer':'Ajouter la ligne';}keepFocus();}}
async function supprimerLigne(id){var l=(O&&O.lignes||[]).find(function(x){return x.id===id;});if(!l||!can('edit'))return;if(!online()){toast2('Hors ligne : suppression impossible.',true);return;}
  var lab=(l.type_ligne||'article')==='article'?l.article:TYPES[l.type_ligne];if(!await MGT_DLG.confirmer('Supprimer la ligne '+l.indice+' ('+lab+') de la commande '+O.c.numero+' ?'))return;
  try{await LAPI.supprimer(l.id);await API.journal(O.c.id,O.c.numero,'LIGNE_SUPPRESSION',{ligne:l.indice,resume:'Ligne '+l.indice+' supprimée : '+lab+((l.type_ligne||'article')==='article'?' × '+fQ(l.qte):'')}).catch(function(){});
    toast2('Ligne '+l.indice+' supprimée.');await chargerFiche();charger();}catch(e){MGT_DLG.informer('Suppression impossible : '+frErr(e));}}
ord.addEventListener('click',function(e){var b=e.target.closest('[data-cfo],[data-cfo-edit],[data-cfo-del],[data-cf-edit],[data-cfo-aff],[data-cfo-pjo],[data-cfo-pjd]');if(!b||!O)return;
  if(b.hasAttribute('data-cfo-aff')){ouvrirAff(b.getAttribute('data-cfo-aff'));return;}
  if(b.hasAttribute('data-cfo-pjo')){ouvrirPJ(b.getAttribute('data-cfo-pjo'));return;}if(b.hasAttribute('data-cfo-pjd')){supprimerPJ(b.getAttribute('data-cfo-pjd'));return;}
  if(b.hasAttribute('data-cf-edit')){var c=S.cmds.find(function(x){return x.id===O.c.id;})||O.c;ouvrirCommande(c);return;}
  if(b.hasAttribute('data-cfo-edit')){ouvrirLigne(O.lignes.find(function(x){return x.id===b.getAttribute('data-cfo-edit');}));return;}
  if(b.hasAttribute('data-cfo-del')){supprimerLigne(b.getAttribute('data-cfo-del'));return;}
  var a=b.getAttribute('data-cfo');if(a==='back')fermerFiche();if(a==='add')ouvrirLigne(null);if(a==='addsp')ouvrirLigne(null,'frais');if(a==='imp')ouvrirImport(O.c);if(a==='exp')menuExport();if(a==='next')statutSuivant();if(a==='rec')ouvrirReception();if(a==='pjadd')choisirPJ();});
dlg.addEventListener('input',function(e){if(!D||!D.ligne)return;if(e.target.id==='cfLArt'){if(D.listingId){D.listingId=null;D.lpv=null;}majInfos();lsSearch();}if(e.target.id==='cfLPv')majInfos();});
dlg.addEventListener('change',function(e){if(D&&D.ligne&&e.target.id==='cfLAll')lsSearch();if(D&&D.ligne&&D.sp&&e.target.id==='cfLType'){D.sp=e.target.value;}});
dlg.addEventListener('click',function(e){var b=e.target.closest('[data-cfl-pick]');if(b){e.stopPropagation();choisirArticle(b.getAttribute('data-cfl-pick'));}});

/* =================== 6c) AFFECTATIONS PAR CLIENT (CF4) ===================
   Une ligne d'article peut être répartie entre plusieurs clients (dont MMGT, Millet Molten Groupe Tunisie) ;
   Qté CD clients = somme des affectations ; le reste (Qté − Qté CD) est le stock. Le client est choisi dans les fiches
   clients du CRM (lecture seule : rien n'est écrit dans les clients) ou saisi librement. La somme ne peut pas dépasser
   la quantité commandée. Ajout : droit « créer » ou « modifier » ; suppression : droit « modifier » (règles CF1c). */
function crmClients(){try{var L=typeof CLIENTS!=='undefined'&&Array.isArray(CLIENTS)?CLIENTS:[],nk=typeof fields!=='undefined'&&fields.name?fields.name:'Societe';
  return L.map(function(c){return {id:String(c.ID||c.id||''),nom:String(c[nk]||'').trim()};}).filter(function(c){return c.nom;});}catch(e){return [];}}
function affNoms(l){return (O.affL[l.id]||[]).map(function(a){return a.client_nom+' '+fQ(a.qte);}).join(' · ');}
function affBtn(l,k){var n=affNoms(l),tip=n?' — '+n:'';
  return '<button type="button" class="cfCd" data-cfo-aff="'+l.id+'" aria-label="Affectations clients de la ligne '+l.indice+' : '+fQ(k.cd)+esc(tip)+'" title="Affecter aux clients'+esc(tip)+'"><b>'+fQ(k.cd)+'</b>'+(n?'<small>'+esc(n)+'</small>':'')+'</button>';}
function recapClients(P){var m={};(O.lignes||[]).forEach(function(l){if((l.type_ligne||'article')!=='article')return;var pv=l.pu_vente!=null?+l.pu_vente:null;
    (O.affL[l.id]||[]).forEach(function(a){var k=a.client_nom.trim().toUpperCase(),e=m[k]=m[k]||{nom:a.client_nom.trim(),lignes:0,qte:0,v:0,sansPV:0};e.lignes++;e.qte+=+a.qte;if(pv==null)e.sansPV++;else e.v+=pv*(+a.qte);});});
  var K=Object.keys(m).sort(function(a,b){return m[b].v-m[a].v;}),T=totaux(),stockQ=0;(O.lignes||[]).forEach(function(l){var k=calc(l);if(!k.spec)stockQ+=k.qs;});
  return '<details class="cfHist cfRecap"'+(K.length?' open':'')+'><summary>Répartition par client ('+K.length+')</summary>'+(K.length?'<table class="cfTable cfRecapT"><thead><tr><th>Client</th><th class="n">Lignes</th><th class="n">Qté</th><th class="n">PT vendu</th></tr></thead><tbody>'
    +K.map(function(k){var e=m[k];return '<tr><td class="b">'+esc(e.nom)+'</td><td class="n">'+e.lignes+'</td><td class="n">'+fQ(r3(e.qte))+'</td><td class="n">'+fN(r3(e.v))+(e.sansPV?' <span class="cfWarn">'+e.sansPV+' sans PU.V</span>':'')+'</td></tr>';}).join('')
    +'<tr class="cfRecapS"><td class="b">Stock (non affecté)</td><td class="n">—</td><td class="n">'+fQ(r3(stockQ))+'</td><td class="n">'+(P?'valeur '+fN(T.s):'—')+'</td></tr></tbody></table>':'<p class="cfEmpty">Aucune quantité affectée : tout est en stock.</p>')+'</details>';}
function ouvrirAff(lid){var l=(O.lignes||[]).find(function(x){return x.id===lid;});if(!l)return;var k=calc(l),ro=roO()||!(can('create')||can('edit')),del=!roO()&&can('edit'),A=O.affL[l.id]||[],reste=r3((+l.qte||0)-k.cd);
  D={aff:true,l:l,ro:ro,dirty:false};var cl=crmClients();
  var b='<p class="cfAffH"><b>Ligne '+esc(l.indice)+' · '+esc(l.article)+'</b> — '+esc(l.description||'')+'<br>Quantité commandée <b>'+fQ(l.qte)+'</b> · affectée <b id="cfAffCd">'+fQ(k.cd)+'</b> · stock <b id="cfAffSt">'+fQ(k.qs)+'</b></p>'
   +(A.length?'<table class="cfTable cfAffT"><thead><tr><th>Client</th><th class="n">Qté</th><th>Fiche CRM</th><th><span class="cfSr">Actions</span></th></tr></thead><tbody>'+A.map(function(a){return '<tr><td class="b">'+esc(a.client_nom)+'</td><td class="n">'+fQ(a.qte)+'</td><td>'+(a.client_id?'oui':'—')+'</td><td class="cfAct">'+(del?'<button type="button" class="cfBtn cfSm cfDanger" data-cfd-adel="'+a.id+'" aria-label="Retirer l’affectation '+esc(a.client_nom)+'">Retirer</button>':'')+'</td></tr>';}).join('')+'</tbody></table>':'<p class="cfEmpty">Aucune affectation : toute la quantité est en stock.</p>');
  if(!ro)b+='<form class="cfForm cfAffF" onsubmit="return false" autocomplete="off"><label class="cfF"><span>Client (fiche CRM ou nom libre, ex. MMGT)</span><input id="cfAffCli" list="cfAffList" maxlength="120"></label>'
   +'<datalist id="cfAffList">'+cl.map(function(c){return '<option value="'+esc(c.nom)+'"></option>';}).join('')+'</datalist>'
   +'<label class="cfF"><span>Quantité (reste : '+fQ(reste)+')</span><input id="cfAffQte" inputmode="decimal" value="'+esc(reste>0?inV(reste):'')+'"></label><div class="cfErrMsg" id="cfFormErr" role="alert"></div></form>';
  openDlg('Clients de la ligne '+l.indice+' — '+O.c.numero,b,(ro?'':'<button type="button" class="cfBtn cfPri" data-cfd="aadd"'+(reste>0?'':' disabled')+'>Affecter</button>')+'<button type="button" class="cfBtn" data-cfd="close">Fermer</button>',ro?'[data-cfd="close"]':'#cfAffCli');}
async function ajouterAff(){if(!D||!D.aff||S.busy)return;var l=D.l,err=$('cfFormErr'),nom=String(($('cfAffCli')||{}).value||'').trim(),qte=num(($('cfAffQte')||{}).value);err.textContent='';
  if(!nom){err.textContent='Client obligatoire.';$('cfAffCli').focus();return;}
  if(qte==null||isNaN(qte)||qte<=0){err.textContent='Quantité obligatoire (nombre positif).';$('cfAffQte').focus();return;}
  if(!online()){err.textContent='Hors ligne : enregistrement impossible.';return;}
  S.busy=true;try{
    /* contrôle sur les affectations à jour (un collègue a pu en ajouter entre-temps) */
    var cur=await LAPI.aff([l.id]),deja=r3(cur.reduce(function(s,a){return s+(+a.qte||0);},0));
    if(r3(deja+qte)>r3(+l.qte)+0.0005){err.textContent='Total affecté ('+fQ(r3(deja+qte))+') supérieur à la quantité commandée ('+fQ(l.qte)+'). Reste disponible : '+fQ(r3(+l.qte-deja))+'.';return;}
    var cl=crmClients().find(function(c){return norm(c.nom)===norm(nom);});
    await LAPI.affCreer({ligne_id:l.id,client_id:cl?cl.id:null,client_nom:cl?cl.nom:nom.toUpperCase(),qte:r3(qte)});
    await API.journal(O.c.id,O.c.numero,'AFFECTATION_AJOUT',{ligne:l.indice,resume:'Ligne '+l.indice+' '+l.article+' : '+(cl?cl.nom:nom.toUpperCase())+' × '+fQ(qte)}).catch(function(){});
    D.dirty=false;await chargerFiche();if(O)ouvrirAff(l.id);toast2('Affectation enregistrée.');}
  catch(e){err.textContent=frErr(e);}finally{S.busy=false;}}
async function supprimerAff(id){if(!D||!D.aff)return;var l=D.l,a=(O.affL[l.id]||[]).find(function(x){return x.id===id;});if(!a)return;
  if(!await MGT_DLG.confirmer('Retirer l’affectation de '+fQ(a.qte)+' à '+a.client_nom+' (ligne '+l.indice+') ?\nLa quantité revient au stock.'))return;
  try{var r=await LAPI.affSuppr(id);if(!r||!r.length)throw new Error('Droit insuffisant ou affectation déjà retirée.');
    await API.journal(O.c.id,O.c.numero,'AFFECTATION_SUPPRESSION',{ligne:l.indice,resume:'Ligne '+l.indice+' '+l.article+' : '+a.client_nom+' × '+fQ(a.qte)+' retiré'}).catch(function(){});
    await chargerFiche();if(O)ouvrirAff(l.id);toast2('Affectation retirée.');}catch(e){var er=$('cfFormErr');if(er)er.textContent=frErr(e);else MGT_DLG.informer(frErr(e));}}

/* =================== 6d) IMPORT / EXPORT EXCEL (CF5) ===================
   Import d'un tableau au format CD026.014 (Indice, Article, Description, fournisseur, Qté, P. CATALOGUE, PU.A, PT.A, CLIENT,
   STOCK REEL, Qté CD Clients, Qté STCK, PU.V, PT. Qté Vendu, VALEUR.STOCK) : lecture locale du fichier (rien n'est envoyé
   ailleurs que dans les tables mgt_cf_), aperçu ligne par ligne avec contrôles, puis création des lignes, prix et affectations.
   Toutes les valeurs du fichier sont conservées (PU.A et PU.V de l'Excel par défaut) ; les écarts avec le Listing sont signalés,
   et l'on peut choisir de reprendre le PU.A du Listing. Les formules de l'Excel ne sont pas imposées : le CRM recalcule et
   signale seulement les différences.
   Export Excel : « interne » (avec P. catalogue, PU.A, PT.A, valeur du stock ; droit prix + droit export) ou « sans prix d'achat ». */
/* ---- lecture .xlsx sans bibliothèque externe (zip + DecompressionStream « deflate-raw » du navigateur) ---- */
async function unzip(buf){var u=new Uint8Array(buf),dv=new DataView(buf),out={},e=-1;
  for(var i=u.length-22;i>=Math.max(0,u.length-65557);i--){if(dv.getUint32(i,true)===0x06054b50){e=i;break;}}
  if(e<0)throw new Error('Fichier non reconnu (ce n’est pas un classeur Excel .xlsx).');
  var n=dv.getUint16(e+10,true),off=dv.getUint32(e+16,true),td=new TextDecoder();
  for(var k=0;k<n;k++){var m=dv.getUint16(off+10,true),cs=dv.getUint32(off+20,true),fl=dv.getUint16(off+28,true),xl=dv.getUint16(off+30,true),cl=dv.getUint16(off+32,true),lo=dv.getUint32(off+42,true);
    var name=td.decode(u.subarray(off+46,off+46+fl));off+=46+fl+xl+cl;
    var ln=dv.getUint16(lo+26,true),lx=dv.getUint16(lo+28,true),data=u.subarray(lo+30+ln+lx,lo+30+ln+lx+cs);
    if(m===0)out[name]=data;else if(m===8){if(typeof DecompressionStream==='undefined')throw new Error('Navigateur trop ancien pour lire ce fichier.');out[name]=new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());}}
  return out;}
async function lireXlsx(file){var z=await unzip(await file.arrayBuffer()),td=new TextDecoder(),P=new DOMParser(),x=function(n){return z[n]?P.parseFromString(td.decode(z[n]),'application/xml'):null;};
  var ss=[],sx=x('xl/sharedStrings.xml');if(sx)[].forEach.call(sx.getElementsByTagName('si'),function(si){ss.push([].map.call(si.getElementsByTagName('t'),function(t){return t.textContent;}).join(''));});
  var wb=x('xl/workbook.xml'),rel=x('xl/_rels/workbook.xml.rels'),first=wb&&wb.getElementsByTagName('sheet')[0],path='xl/worksheets/sheet1.xml';
  if(first&&rel){var rid=first.getAttribute('r:id')||first.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id');[].forEach.call(rel.getElementsByTagName('Relationship'),function(r){if(r.getAttribute('Id')===rid){var t=r.getAttribute('Target').replace(/^\//,'');path=t.indexOf('xl/')===0?t:'xl/'+t;}});}
  var sh=x(path);if(!sh)throw new Error('Première feuille introuvable dans le classeur.');var rows=[];
  [].forEach.call(sh.getElementsByTagName('row'),function(r){var cells=[];[].forEach.call(r.getElementsByTagName('c'),function(c){var ref=c.getAttribute('r')||'',col=0;ref.replace(/^[A-Z]+/,function(L){for(var i=0;i<L.length;i++)col=col*26+(L.charCodeAt(i)-64);return L;});col--;
      var t=c.getAttribute('t'),v=c.getElementsByTagName('v')[0],val=null;if(t==='s')val=v?ss[+v.textContent]:null;else if(t==='inlineStr'){var is=c.getElementsByTagName('t')[0];val=is?is.textContent:null;}else if(t==='str'||t==='e')val=v?v.textContent:null;else if(t==='b')val=v?v.textContent==='1':null;else val=v&&v.textContent!==''?+v.textContent:null;
      if(col<0)col=cells.length;cells[col]=val;});rows.push(cells);});
  return rows;}
/* ---- correspondance des colonnes du modèle ---- */
var XCOLS={indice:/^indice$/,article:/^article$|^ref(erence)?$/,description:/^description$|^designation$/,fournisseur:/^fournisseur$/,qte:/^qte$|^quantite$/,cat:/^p\.?\s*catalogue$|^prix catalogue$/,pa:/^pu\.?\s*a$/,pta:/^pt\.?\s*a$/,client:/^client$/,stock:/^stock\s*reel$/,cd:/^qte\s*cd\s*clients?$/,qs:/^qte\s*stck$|^qte\s*stock$/,pv:/^pu\.?\s*v$/,ptv:/^pt\.?\s*qte\s*vendu$/,vs:/^valeur\.?\s*stock/};
function hnorm(s){return norm(s).replace(/\s+/g,' ').replace(/\s*\.\s*/g,'.').replace(/\.(?=[a-z])/g,'. ').replace(/\.\s/g,'. ').replace(/\s+/g,' ').trim();}
function analyser(rows){var hi=-1,map={};for(var i=0;i<Math.min(rows.length,15);i++){var r=rows[i]||[],m={};r.forEach(function(v,ci){var h=hnorm(v).replace(/\.\s/g,'.').replace(/\.$/,'');Object.keys(XCOLS).forEach(function(k){if(m[k]==null&&XCOLS[k].test(h.replace(/\./g,'. ').replace(/\s+/g,' ').replace(/\. $/,'.'))||m[k]==null&&XCOLS[k].test(h))m[k]=ci;});});if(m.article!=null&&m.qte!=null){hi=i;map=m;break;}}
  if(hi<0)throw new Error('En-tête introuvable : la feuille doit contenir au moins les colonnes « Article » et « Qté » (modèle CD026.014).');
  var L=[],tot=null,g=function(r,k){return map[k]==null?null:r[map[k]];},nb=function(v){if(v==null||v==='')return null;if(typeof v==='number')return v;var n=num(v);return isNaN(n)?NaN:n;};
  for(var j=hi+1;j<rows.length;j++){var r=rows[j]||[],art=g(r,'article');if(art==null||String(art).trim()===''){continue;}
    if(/^somme$|^total/i.test(String(art).trim())){tot={pta:nb(g(r,'pta')),ptv:nb(g(r,'ptv')),vs:nb(g(r,'vs'))};continue;}
    L.push({row:j+1,indice:nb(g(r,'indice')),article:String(art).trim().toUpperCase(),description:g(r,'description')==null?'':String(g(r,'description')).trim(),fournisseur:g(r,'fournisseur')==null?'':String(g(r,'fournisseur')).trim(),
      qte:nb(g(r,'qte')),cat:nb(g(r,'cat')),pa:nb(g(r,'pa')),pta:nb(g(r,'pta')),client:g(r,'client')==null?'':String(g(r,'client')).trim(),stock:nb(g(r,'stock')),cd:nb(g(r,'cd')),qs:nb(g(r,'qs')),pv:nb(g(r,'pv')),ptv:nb(g(r,'ptv')),vs:nb(g(r,'vs'))});}
  return {lignes:L,totaux:tot,cols:Object.keys(map)};}
/* « MMGT +STOCK » -> client MMGT (le reste va au stock) ; « STOCK » -> aucune affectation */
function clientDe(t){var s=String(t||'').replace(/\+?\s*stock\s*$/i,'').replace(/^\s*stock\s*\+?/i,'').replace(/\s*\+\s*$/,'').trim();return s.toUpperCase();}
var IMP=null;
function near(a,b){return a!=null&&b!=null&&Math.abs(a-b)<=0.0051;}
async function preparerImport(rows,fname){var A=analyser(rows),fo=null,num0=(/(CD\s*\d+\.\d+)/i.exec(fname||'')||[])[1];
  var fs=A.lignes.map(function(l){return norm(l.fournisseur);}).filter(Boolean),f0=fs[0];if(f0)fo=S.fours.find(function(f){return f.actif&&(norm(f.nom)===f0||norm(f.marque_listing)===f0);})||null;
  var cl=crmClients(),seen={};
  for(var i=0;i<A.lignes.length;i++){var l=A.lignes[i],w=[],e=[];
    if(!(l.qte>0))e.push('quantité absente ou invalide');
    ['cat','pa','pv','stock','cd'].forEach(function(k){if(isNaN(l[k]))e.push('valeur non numérique ('+k+')');});
    if(l.pa!=null&&l.qte>0&&l.pta!=null&&!near(r3(l.pa*l.qte),l.pta))w.push('PT.A de l’Excel '+fN(l.pta)+' ≠ PU.A × Qté = '+fN(r3(l.pa*l.qte)));
    var cd=l.cd||0;if(cd>l.qte)e.push('Qté CD clients ('+fQ(cd)+') supérieure à la quantité ('+fQ(l.qte)+')');
    if(l.qs!=null&&l.qte>0&&!near(l.qte-cd,l.qs))w.push('Qté STCK de l’Excel '+fQ(l.qs)+' ≠ Qté − Qté CD = '+fQ(r3(l.qte-cd)));
    if(l.pv!=null&&l.ptv!=null&&!near(r3(l.pv*cd),l.ptv))w.push('PT vendu de l’Excel '+fN(l.ptv)+' ≠ PU.V × Qté CD = '+fN(r3(l.pv*cd)));
    if(l.pa!=null&&l.vs!=null&&l.qte>0&&!near(r3((l.qte-cd)*l.pa),l.vs))w.push('Valeur stock de l’Excel '+fN(l.vs)+' ≠ '+fN(r3((l.qte-cd)*l.pa)));
    if(seen[l.article])w.push('article en double (ligne '+seen[l.article]+' de l’Excel)');else seen[l.article]=l.indice||l.row;
    l.cli=clientDe(l.client);if(cd>0&&!l.cli)w.push('Qté CD clients sans nom de client : mise en stock');
    if(l.cli&&!(cd>0))w.push('client « '+l.client+' » sans Qté CD clients : rien n’est affecté');
    if(l.cli){var c=cl.find(function(x){return norm(x.nom)===norm(l.cli);});l.cliId=c?c.id:null;if(c)l.cli=c.nom;}
    var f=typeof dm!=='undefined'&&dm.listingFindByReference?await dm.listingFindByReference(l.article).catch(function(){return [];}):[];
    var mq=fo&&fo.marque_listing?norm(fo.marque_listing):'',f2=mq?f.filter(function(a){return norm(a.marque)===mq;}):f;if(f2.length)f=f2;
    if(f.length===1){var a=f[0];l.lst={id:a.id,pa:a.prixAchat,pv:a.prixVente,cat:a.prixCatalogue,des:a.designation};
      if(l.pa!=null&&a.prixAchat!=null&&!near(l.pa,a.prixAchat))w.push('PU.A '+fN(l.pa)+' ≠ Listing '+fN(a.prixAchat)+' ('+(l.pa>a.prixAchat?'+':'')+fN(r3(l.pa-a.prixAchat))+')');
      if(a.designation&&l.description&&norm(a.designation).indexOf(norm(l.description))<0&&norm(l.description).indexOf(norm(a.designation))<0)w.push('désignation différente du Listing : « '+a.designation+' »');}
    else if(f.length>1)w.push('référence présente '+f.length+' fois dans le Listing : non rattachée');
    else w.push('article absent du Listing');
    if(l.pa==null&&!l.lst)w.push('PU.A absent');
    l.w=w;l.e=e;}
  var T={pta:0,ptv:0,vs:0};A.lignes.forEach(function(l){if(l.e.length)return;var cd=l.cd||0;if(l.pa!=null){T.pta+=l.pa*l.qte;T.vs+=(l.qte-cd)*l.pa;}if(l.pv!=null)T.ptv+=l.pv*cd;});T.pta=r3(T.pta);T.ptv=r3(T.ptv);T.vs=r3(T.vs);
  var tw=[];if(A.totaux){if(A.totaux.pta!=null&&!near(A.totaux.pta,T.pta))tw.push('total PT.A de l’Excel '+fN(A.totaux.pta)+' ≠ '+fN(T.pta));if(A.totaux.ptv!=null&&!near(A.totaux.ptv,T.ptv))tw.push('total vendu de l’Excel '+fN(A.totaux.ptv)+' ≠ '+fN(T.ptv));if(A.totaux.vs!=null&&!near(A.totaux.vs,T.vs))tw.push('valeur du stock de l’Excel '+fN(A.totaux.vs)+' ≠ '+fN(T.vs));}
  return {A:A,fname:fname,numero:num0?num0.replace(/\s/g,'').toUpperCase():'',four:fo,T:T,tw:tw};}
function ouvrirImport(cible){var inp=document.createElement('input');inp.type='file';inp.accept='.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';inp.style.display='none';document.body.appendChild(inp);
  inp.addEventListener('change',async function(){var f=inp.files&&inp.files[0];inp.remove();if(!f)return;await importerFichier(f,cible);});inp.click();}
async function importerFichier(f,cible){try{var rows=await lireXlsx(f);IMP=await preparerImport(rows,f.name);IMP.cible=cible||null;afficherImport();}
  catch(e){openDlg('Import Excel','<p class="cfErrMsg" role="alert">'+esc(e.message||String(e))+'</p>','<button type="button" class="cfBtn" data-cfd="close">Fermer</button>');}}
function afficherImport(){var I=IMP,P=canPrix(),L=I.A.lignes,nE=L.filter(function(l){return l.e.length;}).length,nW=L.filter(function(l){return l.w.length;}).length,neu=!I.cible;
  D={imp:true,dirty:false};
  var b='<div class="cfImpH"><b>'+esc(I.fname)+'</b> — '+L.length+' ligne(s) lue(s), colonnes reconnues : '+esc(I.A.cols.join(', '))+'.</div>';
  if(neu)b+='<form class="cfForm" onsubmit="return false"><label class="cfF"><span>N° de la nouvelle commande</span><input id="cfImpNum" maxlength="40" value="'+esc(I.numero)+'"><small>Repris du nom du fichier — modifiable.</small></label>'
    +'<label class="cfF"><span>Fournisseur</span><select id="cfImpFour"><option value="">— Choisir —</option>'+fourOpts(I.four&&I.four.id)+'</select>'+(I.four?'<small>Reconnu d’après la colonne « fournisseur ».</small>':'')+'</label></form>';
  else b+='<p class="cfNote">Les lignes seront ajoutées à la commande <b>'+esc(I.cible.numero)+'</b> (après ses lignes actuelles).</p>';
  if(P)b+='<fieldset class="cfImpOpt"><legend>Prix d’achat (PU.A) des articles présents dans le Listing</legend><label class="cfChk" for="cfImpPaX"><input type="radio" name="cfImpPa" id="cfImpPaX" value="excel" checked> Garder le PU.A de l’Excel (valeur du fichier, conservée telle quelle)</label><label class="cfChk" for="cfImpPaL"><input type="radio" name="cfImpPa" id="cfImpPaL" value="listing"> Reprendre le PU.A et le P. catalogue du Listing</label></fieldset>';
  b+='<div class="cfImpSum" role="status">'+(nE?'<span class="cfWarn">'+nE+' ligne(s) en erreur : non importée(s)</span> ':'')+(nW?'<span class="cfWarnS">'+nW+' ligne(s) à vérifier</span> ':'')+(!nE&&!nW?'<span class="cfOkS">Aucune anomalie</span>':'')+'</div>';
  /* sans le droit « prix » : aucun total en prix d'achat (PT.A, valeur du stock), même dans les contrôles */
  var tw=P?I.tw:I.tw.filter(function(x){return /vendu/.test(x);});
  if(tw.length)b+='<p class="cfWarnBox">Totaux : '+tw.map(esc).join(' ; ')+'.</p>';
  else if(I.A.totaux&&!I.tw.length)b+='<p class="cfOkBox">Totaux de l’Excel retrouvés'+(P?' : commande '+fN(I.T.pta)+' · ':' : ')+'vendu '+fN(I.T.ptv)+(P?' · valeur du stock '+fN(I.T.vs):'')+'.</p>';
  b+='<div class="cfTblWrap"><table class="cfTable cfImpT"><thead><tr><th class="n">Ind.</th><th>Article</th><th>Description</th><th class="n">Qté</th>'+(P?'<th class="n">PU.A</th>':'')+'<th class="n">PU.V</th><th>Client</th><th class="n">Qté CD</th><th>Contrôles</th></tr></thead><tbody>'
   +L.map(function(l){return '<tr class="'+(l.e.length?'cfImpE':l.w.length?'cfImpW':'')+'"><td class="n">'+esc(l.indice==null?'':l.indice)+'</td><td class="b">'+esc(l.article)+(l.lst?'<small class="cfSrc">Listing</small>':'')+'</td><td>'+esc(l.description)+'</td><td class="n">'+fQ(l.qte)+'</td>'+(P?'<td class="n">'+fN(l.pa)+'</td>':'')+'<td class="n">'+fN(l.pv)+'</td><td>'+esc(l.cli||'')+(l.cli&&l.cliId?'<small class="cfSrc">fiche CRM</small>':'')+'</td><td class="n">'+fQ(l.cd||0)+'</td><td class="cfImpC">'+l.e.map(function(x){return '<span class="cfWarn">'+esc(x)+'</span>';}).join(' ')+(P?l.w:l.w.filter(function(x){return !/PU\.A|PT\.A|Valeur stock/.test(x);})).map(function(x){return '<span class="cfImpWt">'+esc(x)+'</span>';}).join('')+(!l.e.length&&!l.w.length?'OK':'')+'</td></tr>';}).join('')+'</tbody></table></div><div class="cfErrMsg" id="cfFormErr" role="alert"></div>';
  openDlg(neu?'Importer une commande depuis Excel':'Importer des lignes depuis Excel',b,'<button type="button" class="cfBtn cfPri" data-cfd="impgo"'+(L.length-nE?'':' disabled')+'>Importer '+(L.length-nE)+' ligne(s)</button><button type="button" class="cfBtn" data-cfd="close">Annuler</button>',neu?'#cfImpNum':'[data-cfd="impgo"]');
  document.getElementById('cfDlg').classList.add('cfDlgWide');}
async function lancerImport(){if(!IMP||S.busy)return;var I=IMP,err=$('cfFormErr'),P=canPrix(),useL=P&&($('cfImpPaL')||{}).checked,c=I.cible;err.textContent='';
  if(!online()){err.textContent='Hors ligne : import impossible.';return;}
  S.busy=true;var btn=dlg.querySelector('[data-cfd="impgo"]');if(btn){btn.disabled=true;btn.textContent='Import en cours…';}
  try{if(!c){var numero=String(($('cfImpNum')||{}).value||'').trim().toUpperCase(),fid=($('cfImpFour')||{}).value;
      if(!/^[A-Z0-9][A-Z0-9 ._\/-]{1,39}$/.test(numero))throw new Error('N° de commande obligatoire.');if(!fid)throw new Error('Choisissez le fournisseur.');
      if(!can('create'))throw new Error('Droit insuffisant pour créer une commande.');
      c=await API.creer({numero:numero,fournisseur_id:fid,date_commande:iso(),statut:'brouillon',ajoute_par_nom:me(),remarque:'Importée depuis '+I.fname});
      await API.journal(c.id,c.numero,'CREATION',{resume:'Commande créée par import du fichier '+I.fname}).catch(function(){});}
    var ex=await LAPI.lignes(c.id),base=ex.reduce(function(m,x){return Math.max(m,+x.indice||0);},0),n=0,na=0,ok=I.A.lignes.filter(function(l){return !l.e.length;});
    for(var i=0;i<ok.length;i++){var l=ok[i],pv=l.pv!=null?l.pv:(l.lst&&l.lst.pv!=null?+l.lst.pv:null);
      var row=await LAPI.creer({commande_id:c.id,indice:base+(i+1),article:l.article,description:l.description||(l.lst&&l.lst.des)||null,qte:r3(l.qte),pu_vente:pv==null?null:r3(pv),
        pu_vente_source:pv==null?null:(l.pv==null||l.lst&&near(l.pv,l.lst.pv)?'listing':'manuel'),stock_reel:l.stock==null?null:r3(l.stock),type_ligne:'article',listing_id:l.lst?l.lst.id:null});
      var pa=useL&&l.lst&&l.lst.pa!=null?+l.lst.pa:(l.pa!=null?l.pa:(l.lst&&l.lst.pa!=null?+l.lst.pa:null)),cat=useL&&l.lst?l.lst.cat:(l.cat!=null?l.cat:(l.lst?l.lst.cat:null)),src=(useL&&l.lst||l.pa==null&&l.lst)?'listing':(l.lst&&near(l.pa,l.lst.pa)?'listing':'manuel');
      if(pa!=null||cat!=null)await LAPI.setPrix(row.id,pa==null?null:r3(pa),cat==null?null:r3(cat),src);
      if(l.cli&&l.cd>0){await LAPI.affCreer({ligne_id:row.id,client_id:l.cliId||null,client_nom:l.cli,qte:r3(l.cd)});na++;}
      n++;if(btn)btn.textContent='Import… '+n+' / '+ok.length;}
    await API.journal(c.id,c.numero,'IMPORT_EXCEL',{resume:n+' ligne(s) et '+na+' affectation(s) importées depuis '+I.fname+(I.A.lignes.length-ok.length?' ; '+(I.A.lignes.length-ok.length)+' ligne(s) en erreur ignorée(s)':'')}).catch(function(){});
    IMP=null;D.dirty=false;closeDlg();document.getElementById('cfDlg').classList.remove('cfDlgWide');toast2(n+' ligne(s) importée(s) dans '+c.numero+'.');await charger();
    var oc=S.cmds.find(function(x){return x.id===c.id;})||c;if(O&&O.c.id===c.id){await chargerFiche();}else ouvrirFiche(oc);}
  catch(e){err.textContent=frErr(e);}finally{S.busy=false;if(btn&&document.contains(btn)){btn.disabled=false;btn.textContent='Importer';}}}
/* ---- export .xlsx (écriture sans bibliothèque : zip « stocké » + CRC32) ---- */
var CRC=null;function crc32(u){if(!CRC){CRC=new Uint32Array(256);for(var n=0;n<256;n++){var c=n;for(var k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;CRC[n]=c>>>0;}}var x=0xFFFFFFFF;for(var i=0;i<u.length;i++)x=CRC[(x^u[i])&255]^(x>>>8);return (x^0xFFFFFFFF)>>>0;}
function zipBlob(files){var te=new TextEncoder(),parts=[],cen=[],off=0;Object.keys(files).forEach(function(name){var d=te.encode(files[name]),nm=te.encode(name),c=crc32(d),h=new DataView(new ArrayBuffer(30));
    h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(8,0,true);h.setUint32(14,c,true);h.setUint32(18,d.length,true);h.setUint32(22,d.length,true);h.setUint16(26,nm.length,true);parts.push(h.buffer,nm,d);
    var ch=new DataView(new ArrayBuffer(46));ch.setUint32(0,0x02014b50,true);ch.setUint16(4,20,true);ch.setUint16(6,20,true);ch.setUint32(16,c,true);ch.setUint32(20,d.length,true);ch.setUint32(24,d.length,true);ch.setUint16(28,nm.length,true);ch.setUint32(42,off,true);cen.push(ch.buffer,nm);off+=30+nm.length+d.length;});
  var cs=cen.reduce(function(s,b){return s+(b.byteLength||b.length);},0),e=new DataView(new ArrayBuffer(22));e.setUint32(0,0x06054b50,true);e.setUint16(8,Object.keys(files).length,true);e.setUint16(10,Object.keys(files).length,true);e.setUint32(12,cs,true);e.setUint32(16,off,true);
  return new Blob(parts.concat(cen,[e.buffer]),{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});}
function xe(s){return String(s).replace(/[&<>"]/g,function(m){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[m];}).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'');}
function colL(i){var s='';i++;while(i>0){var m=(i-1)%26;s=String.fromCharCode(65+m)+s;i=Math.floor((i-1)/26);}return s;}
function xlsx(sheet,rows,widths,hdrRow){var x='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  var cell=function(v,ref,st){if(v==null||v==='')return st?'<c r="'+ref+'" s="'+st+'"/>':'';if(typeof v==='number'&&Number.isFinite(v))return '<c r="'+ref+'" s="'+(st===1?4:st===3?5:2)+'"><v>'+v+'</v></c>';return '<c r="'+ref+'" t="inlineStr"'+(st?' s="'+st+'"':'')+'><is><t xml:space="preserve">'+xe(v)+'</t></is></c>';};
  var sd=rows.map(function(r,ri){return '<row r="'+(ri+1)+'">'+r.c.map(function(v,ci){return cell(v,colL(ci)+(ri+1),r.s||0);}).join('')+'</row>';}).join('');
  var ws=x+'<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0" tabSelected="1"><pane ySplit="'+hdrRow+'" topLeftCell="A'+(hdrRow+1)+'" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>'+widths.map(function(w,i){return '<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+w+'" customWidth="1"/>';}).join('')+'</cols><sheetData>'+sd+'</sheetData><pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape"/></worksheet>';
  var st=x+'<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00#"/></numFmts><fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="13"/><name val="Calibri"/></font></fonts>'
   +'<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFECEFF3"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFDECEE"/><bgColor indexed="64"/></patternFill></fill></fills>'
   +'<borders count="2"><border/><border><left style="thin"><color rgb="FFC4C9D1"/></left><right style="thin"><color rgb="FFC4C9D1"/></right><top style="thin"><color rgb="FFC4C9D1"/></top><bottom style="thin"><color rgb="FFC4C9D1"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
   +'<cellXfs count="7"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"><alignment wrapText="1" vertical="center"/></xf><xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/><xf numFmtId="0" fontId="1" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1"/><xf numFmtId="164" fontId="1" fillId="2" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/><xf numFmtId="164" fontId="1" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1"/><xf numFmtId="0" fontId="2" fillId="3" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
  return zipBlob({'[Content_Types].xml':x+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>',
    '_rels/.rels':x+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    'xl/workbook.xml':x+'<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="'+xe(sheet)+'" sheetId="1" r:id="rId1"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels':x+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>',
    'xl/styles.xml':st,'xl/worksheets/sheet1.xml':ws});}
function telecharger(blob,nom){var a=document.createElement('a'),u=URL.createObjectURL(blob);a.href=u;a.download=nom;document.body.appendChild(a);a.click();setTimeout(function(){URL.revokeObjectURL(u);a.remove();},1500);}
function exporterFiche(interne){if(!O||!O.loaded)return;if(!can('export')){toast2('Droit insuffisant : export non autorisé pour votre profil.',true);return;}
  interne=!!interne&&canPrix();var c=O.c,fo=fourById(c.fournisseur_id),T=totaux(),rows=[],hdr;
  rows.push({c:[(interne?'DOCUMENT INTERNE — NE PAS TRANSMETTRE AU CLIENT — ':'')+'Commande fournisseur '+c.numero+' — '+(fo?fo.nom:'')+' — '+frDate(c.date_commande)+' — '+stLabel(c.statut)],s:interne?6:3});
  rows.push({c:['Exporté le '+frDT(new Date().toISOString())+' par '+me()]});
  hdr=interne?['Indice','Article','Description','fournisseur','Qté','P. CATALOGUE','PU.A','PT.A','CLIENT','STOCK REEL','Qté CD Clients','Qté STCK','PU.V','PT. Qté Vendu','VALEUR.STOCK (en PA)','Livraison','Réf. fournisseur']
             :['Indice','Article','Description','fournisseur','Qté','CLIENT','STOCK REEL','Qté CD Clients','Qté STCK','PU.V','PT. Qté Vendu','Livraison','Réf. fournisseur'];
  rows.push({c:hdr,s:1});
  (O.lignes||[]).forEach(function(l){var k=calc(l),sp=k.spec,cli=(O.affL[l.id]||[]).map(function(a){return a.client_nom+(+a.qte!==k.cd||(O.affL[l.id]||[]).length>1?' '+fQ(a.qte):'');}).join(' + ')+(!sp&&k.qs>0&&k.cd>0?' + STOCK':(!sp&&k.cd===0?'STOCK':'')),fn=fo?(fo.marque_listing||fo.nom).toLowerCase():'';
    var art=sp?TYPES[l.type_ligne].toUpperCase():l.article,liv=l.date_livraison?frDate(l.date_livraison):'';
    if(interne)rows.push({c:[+l.indice,art,l.description||'',fn,+l.qte,sp?null:k.cat,k.pa,k.ptA==null?null:r3(k.ptA),sp?'':cli,sp?null:(l.stock_reel==null?null:+l.stock_reel),sp?null:k.cd,sp?null:r3(k.qs),sp?null:k.pv,sp?null:(k.ptV==null?null:r3(k.ptV)),sp?null:(k.vs==null?null:r3(k.vs)),liv,l.ref_fournisseur||'']});
    else{if(sp)return;rows.push({c:[+l.indice,art,l.description||'',fn,+l.qte,cli,l.stock_reel==null?null:+l.stock_reel,k.cd,r3(k.qs),k.pv,k.ptV==null?null:r3(k.ptV),liv,l.ref_fournisseur||'']});}});
  if(interne)rows.push({c:[null,'somme',null,null,'TOTAL DU COMMANDE',null,null,T.a,'TOTAL DES ARTICLES VENDU',null,null,null,null,T.v,T.s],s:3});
  else rows.push({c:[null,'somme',null,null,null,'TOTAL DES ARTICLES VENDU',null,null,null,null,T.v],s:3});
  var w=interne?[7,18,38,11,8,12,11,12,22,10,11,10,11,13,14,12,16]:[7,18,38,11,8,22,10,11,10,11,13,12,16];
  var nom=(interne?'INTERNE_':'')+c.numero+'_'+(fo?fo.nom:'')+(interne?'':'_sans_prix_achat')+'.xlsx';
  telecharger(xlsx(c.numero,rows,w,3),nom.replace(/[\\\/:*?"<>|]+/g,'_'));
  API.journal(c.id,c.numero,'EXPORT_EXCEL',{resume:'Export Excel '+(interne?'interne (avec prix d’achat)':'sans prix d’achat')}).catch(function(){});
  return nom;}
function menuExport(){if(!O||!O.loaded)return;var P=canPrix();D={exp:true,dirty:false};
  openDlg('Exporter la commande '+O.c.numero+' (Excel)','<p class="cfNote">Le fichier reprend les colonnes du tableau CD026.014, les totaux et les affectations clients.</p>'
   +(P?'<button type="button" class="cfBtn cfExpB" data-cfd="expi"><b>Document interne</b><span>avec P. catalogue, PU.A, PT.A et valeur du stock — à ne pas transmettre au client</span></button>':'')
   +'<button type="button" class="cfBtn cfExpB" data-cfd="exps"><b>Sans prix d’achat</b><span>quantités, clients, PU.V et total vendu</span></button>','<button type="button" class="cfBtn" data-cfd="close">Fermer</button>',P?'[data-cfd="expi"]':'[data-cfd="exps"]');}

/* =================== 6e) STATUTS, RÉCEPTION, PIÈCES JOINTES (CF6) ===================
   Statuts : barre d'avancement brouillon → envoyée → confirmée → expédiée → reçue partiellement → reçue (+ annulée) et bouton
   « statut suivant » (contrôle de version comme pour l'en-tête). Réception : saisie des quantités reçues par ligne
   (mgt_cf_lignes.qte_recue, cumulées, jamais au-delà de la quantité commandée) ; le statut passe automatiquement à
   « reçue partiellement » ou « reçue ». La réception NE modifie PAS le Listing (décision : le Listing ne change qu'à la
   validation des quantités dans l'étape « bon de réception »). Pièces jointes : bucket privé mgt-cf-pieces + table mgt_cf_pieces
   (ajout : créer/modifier ; suppression : supprimer — règles CF1c) ; PDF, images, Excel, Word, 15 Mo maximum. */
var FLOW=['brouillon','envoyee','confirmee','expediee','recue_partielle','recue'];
function nextStatut(s){var i=FLOW.indexOf(s);if(i<0||i>=FLOW.length-1)return null;var n=FLOW[i+1];return n==='recue_partielle'||n==='recue'?null:n;}
function stepper(c){if(c.statut==='annulee')return '<div class="cfStep cfStepX" role="status">Commande annulée</div>';var i=FLOW.indexOf(c.statut);
  return '<ol class="cfStep" aria-label="Avancement de la commande">'+FLOW.map(function(s,j){return '<li class="'+(j<i?'done':j===i?'cur':'')+'"'+(j===i?' aria-current="step"':'')+'>'+esc(stLabel(s))+'</li>';}).join('')+'</ol>';}
async function changerStatut(nv,motif){if(!O)return false;var c=S.cmds.find(function(x){return x.id===O.c.id;})||O.c;
  var up=await API.modifier(c.id,c.version,{statut:nv});
  if(!up){var cur=await API.lire(c.id);throw new Error(cur&&cur.version!==c.version?'La commande a été modifiée par un collègue : actualisez puis recommencez.':'Droit insuffisant.');}
  await API.journal(c.id,c.numero,'STATUT',{de:c.statut,vers:nv,resume:'statut : '+stLabel(c.statut)+' → '+stLabel(nv)+(motif?' ('+motif+')':'')}).catch(function(){});
  await charger();var nc=S.cmds.find(function(x){return x.id===c.id;});if(nc&&O){O.c=nc;renderOrd();}return true;}
async function statutSuivant(){if(!O)return;var n=nextStatut(O.c.statut);if(!n)return;if(!await MGT_DLG.confirmer('Passer la commande '+O.c.numero+' de « '+stLabel(O.c.statut)+' » à « '+stLabel(n)+' » ?'))return;
  try{await changerStatut(n);toast2('Commande '+O.c.numero+' : '+stLabel(n)+'.');}catch(e){MGT_DLG.informer('Changement de statut impossible : '+frErr(e));}}
/* ---- réception ---- */
function ouvrirReception(){if(!O||!O.loaded)return;var L=(O.lignes||[]).filter(function(l){return (l.type_ligne||'article')==='article';}),ro=roO()||!can('edit');D={rec:true,dirty:false,ro:ro};
  var b='<p class="cfNote">Saisissez les quantités <b>reçues avec cette livraison</b> ; elles s’ajoutent à celles déjà reçues. Le Listing n’est pas modifié.</p>'
   +(ro?'':'<div class="cfRecAll"><button type="button" class="cfBtn" data-cfd="rall">Tout le reste est reçu</button><button type="button" class="cfBtn" data-cfd="rnone">Effacer la saisie</button></div>')
   +'<div class="cfTblWrap"><table class="cfTable cfRecT"><thead><tr><th class="n">Ind.</th><th>Article</th><th>Description</th><th class="n">Commandé</th><th class="n">Déjà reçu</th><th class="n">Reste</th><th class="n">Reçu maintenant</th></tr></thead><tbody>'
   +L.map(function(l){var dj=+l.qte_recue||0,rs=r3(Math.max(0,(+l.qte||0)-dj));return '<tr data-cfr="'+l.id+'"><td class="n">'+esc(l.indice)+'</td><td class="b">'+esc(l.article)+'</td><td>'+esc(l.description||'')+'</td><td class="n">'+fQ(l.qte)+'</td><td class="n">'+fQ(dj)+'</td><td class="n'+(rs?'':' cfOkT')+'">'+(rs?fQ(rs):'complet')+'</td><td class="n">'
     +(ro||!rs?'—':'<input class="cfRecIn" data-cfr-in="'+l.id+'" data-max="'+rs+'" inputmode="decimal" aria-label="Quantité reçue maintenant, ligne '+l.indice+' '+esc(l.article)+' (reste '+fQ(rs)+')">')+'</td></tr>';}).join('')+'</tbody></table></div><div class="cfErrMsg" id="cfFormErr" role="alert"></div>';
  openDlg('Réception — '+O.c.numero,b,(ro?'':'<button type="button" class="cfBtn cfPri" data-cfd="rsave">Enregistrer la réception</button>')+'<button type="button" class="cfBtn" data-cfd="close">'+(ro?'Fermer':'Annuler')+'</button>',ro?'[data-cfd="close"]':'.cfRecIn');
  dlg.classList.add('cfDlgWide');}
async function enregistrerReception(){if(!D||!D.rec||S.busy)return;var err=$('cfFormErr'),saisies=[];err.textContent='';
  [].forEach.call(dlg.querySelectorAll('[data-cfr-in]'),function(i){var v=num(i.value);if(v==null)return;saisies.push({id:i.getAttribute('data-cfr-in'),v:v,max:+i.getAttribute('data-max'),el:i});});
  for(var k=0;k<saisies.length;k++){var s0=saisies[k];if(isNaN(s0.v)||s0.v<0){err.textContent='Quantité invalide.';s0.el.focus();return;}if(s0.v>s0.max+0.0005){err.textContent='Quantité reçue supérieure au reste à recevoir ('+fQ(s0.max)+').';s0.el.focus();return;}}
  saisies=saisies.filter(function(x){return x.v>0;});if(!saisies.length){err.textContent='Aucune quantité saisie.';return;}
  if(!online()){err.textContent='Hors ligne : enregistrement impossible.';return;}
  S.busy=true;var btn=dlg.querySelector('[data-cfd="rsave"]');if(btn){btn.disabled=true;btn.textContent='Enregistrement…';}
  try{var det=[];for(var i=0;i<saisies.length;i++){var s1=saisies[i],l=O.lignes.find(function(x){return x.id===s1.id;}),nv=r3((+l.qte_recue||0)+s1.v);
      var up=await LAPI.modifier(l.id,l.updated_at,{qte_recue:nv});if(!up)throw new Error('La ligne '+l.indice+' a été modifiée par un collègue pendant la saisie : rien n’a été enregistré pour elle et les suivantes. Rouvrez la réception.');
      l.qte_recue=up.qte_recue;l.updated_at=up.updated_at;det.push(l.article+' × '+fQ(s1.v));}
    await API.journal(O.c.id,O.c.numero,'RECEPTION',{lignes:det,resume:'Réception : '+det.join(', ')}).catch(function(){});
    await chargerFiche();var A=O.lignes.filter(function(l){return (l.type_ligne||'article')==='article';}),tout=A.every(function(l){return (+l.qte_recue||0)>=(+l.qte||0)-0.0005;}),rien=A.every(function(l){return !(+l.qte_recue);});
    var st=tout?'recue':(rien?null:'recue_partielle');if(st&&st!==O.c.statut&&O.c.statut!=='annulee')await changerStatut(st,'réception');
    D.dirty=false;closeDlg();toast2('Réception enregistrée'+(st?' : commande '+stLabel(st).toLowerCase():'')+'.');renderOrd();}
  catch(e){err.textContent=frErr(e);await chargerFiche();}finally{S.busy=false;if(btn&&document.contains(btn)){btn.disabled=false;btn.textContent='Enregistrer la réception';}}}
/* ---- pièces jointes ---- */
var PJ_MAX=15*1024*1024,PJ_TYPES=/\.(pdf|png|jpe?g|webp|gif|xlsx?|docx?|csv|txt|msg|eml)$/i;
var PAPI={liste:function(cid){return q(client().from('mgt_cf_pieces').select('id,chemin,nom_fichier,type_mime,taille,created_at').eq('commande_id',cid).order('created_at',{ascending:false}));},
  ajouter:async function(cid,f){var nom=f.name.replace(/[^\w.\- ()]+/g,'_').slice(-120),chemin=cid+'/'+Date.now()+'_'+nom.replace(/\s+/g,'_');
    var r=await client().storage.from('mgt-cf-pieces').upload(chemin,f,{contentType:f.type||'application/octet-stream',upsert:false});if(r.error)throw r.error;
    try{var row=await q(client().from('mgt_cf_pieces').insert({commande_id:cid,chemin:chemin,nom_fichier:f.name.slice(0,200),type_mime:f.type||null,taille:f.size}).select('*'));return row[0];}
    catch(e){await client().storage.from('mgt-cf-pieces').remove([chemin]).catch(function(){});throw e;}},
  ouvrir:async function(p){var r=await client().storage.from('mgt-cf-pieces').download(p.chemin);if(r.error)throw r.error;return r.data;},
  supprimer:async function(p){var r=await q(client().from('mgt_cf_pieces').delete().eq('id',p.id).select('id'));if(!r.length)throw new Error('Droit insuffisant pour supprimer cette pièce.');
    var s=await client().storage.from('mgt-cf-pieces').remove([p.chemin]);if(s.error)throw s.error;}};
function fTaille(n){n=+n||0;return n>=1048576?fN(r3(n/1048576),1).replace(/,(\d)\d*$/,',$1')+' Mo':Math.max(1,Math.round(n/1024))+' Ko';}
async function chargerPieces(){if(!O||!online())return;try{O.pieces=await PAPI.liste(O.c.id);}catch(e){O.pieces=null;O.pjErr=frErr(e);}renderPJ();}
function renderPJ(){var el=ord.querySelector('#cfPJ');if(!el||!O)return;var P=O.pieces,add=!roO()&&(can('create')||can('edit')),del=!roO()&&can('delete');
  el.innerHTML='<summary>Pièces jointes ('+(P?P.length:'…')+')</summary>'+(add?'<div class="cfPJAdd"><button type="button" class="cfBtn" data-cfo="pjadd">+ Ajouter un fichier</button><small>PDF, images, Excel, Word… 15 Mo au plus.</small></div>':'')
   +(!online()?'<p class="cfEmpty">Pièces jointes consultables en ligne seulement.</p>':P==null?'<p class="cfEmpty">'+esc(O.pjErr||'Chargement…')+'</p>':!P.length?'<p class="cfEmpty">Aucune pièce jointe.</p>':
    '<ul class="cfPJL">'+P.map(function(p){return '<li><button type="button" class="cfLinkB" data-cfo-pjo="'+p.id+'">'+esc(p.nom_fichier)+'</button><small>'+esc(fTaille(p.taille))+' · '+esc(frDT(p.created_at))+'</small>'+(del?'<button type="button" class="cfBtn cfSm cfDanger" data-cfo-pjd="'+p.id+'" aria-label="Supprimer la pièce '+esc(p.nom_fichier)+'">Supprimer</button>':'')+'</li>';}).join('')+'</ul>');
  if(O.pjOpen)el.open=true;}
function choisirPJ(){var inp=document.createElement('input');inp.type='file';inp.multiple=true;inp.style.display='none';document.body.appendChild(inp);inp.addEventListener('change',function(){var f=[].slice.call(inp.files||[]);inp.remove();ajouterPJ(f);});inp.click();}
async function ajouterPJ(files){if(!O||!files.length)return;var c=O.c,ok=0,bad=[];O.pjOpen=true;
  for(var i=0;i<files.length;i++){var f=files[i];if(f.size>PJ_MAX){bad.push(f.name+' (plus de 15 Mo)');continue;}if(!PJ_TYPES.test(f.name)){bad.push(f.name+' (type non accepté)');continue;}
    try{await PAPI.ajouter(c.id,f);ok++;await API.journal(c.id,c.numero,'PIECE_AJOUT',{resume:'Pièce jointe ajoutée : '+f.name}).catch(function(){});}catch(e){bad.push(f.name+' ('+frErr(e)+')');}}
  await chargerPieces();if(ok)toast2(ok+' pièce(s) jointe(s) ajoutée(s).');if(bad.length)MGT_DLG.informer('Non ajouté(s) :\n'+bad.join('\n'));}
async function ouvrirPJ(id){var p=(O.pieces||[]).find(function(x){return x.id===id;});if(!p)return;try{var b=await PAPI.ouvrir(p);var u=URL.createObjectURL(b);var a=document.createElement('a');a.href=u;a.download=p.nom_fichier;a.rel='noopener';document.body.appendChild(a);a.click();setTimeout(function(){URL.revokeObjectURL(u);a.remove();},2000);}catch(e){MGT_DLG.informer('Ouverture impossible : '+frErr(e));}}
async function supprimerPJ(id){var p=(O.pieces||[]).find(function(x){return x.id===id;});if(!p||!await MGT_DLG.confirmer('Supprimer la pièce jointe « '+p.nom_fichier+' » ?'))return;
  try{await PAPI.supprimer(p);await API.journal(O.c.id,O.c.numero,'PIECE_SUPPRESSION',{resume:'Pièce jointe supprimée : '+p.nom_fichier}).catch(function(){});O.pjOpen=true;await chargerPieces();toast2('Pièce jointe supprimée.');}catch(e){MGT_DLG.informer('Suppression impossible : '+frErr(e));}}

ord.addEventListener('toggle',function(e){if(e.target&&e.target.id==='cfPJ'&&O)O.pjOpen=e.target.open;},true);

/* =================== 6f) STOCK PAR ARTICLE ET VUE PAR CLIENT (CF7) ===================
   Le Listing n'a pas de quantité en stock : le stock est calculé à partir des commandes (hors commandes annulées ou supprimées).
   Par article : commandé (Σ Qté), reçu (Σ qté reçue), pour clients (Σ affectations), stock = Σ (Qté − Qté CD) comme la colonne
   « Qté STCK » de l'Excel, stock disponible = Σ max(0, reçu − Qté CD) (les clients sont servis en premier), valeur du stock en PA
   (droit prix). Par client : chaque affectation avec sa commande, son statut et ce qui est déjà reçu.
   Lecture seule ; export Excel (droit export) ; chaque n° de commande ouvre la fiche. */
var V={view:'cmds',data:null,loading:false,err:'',f:{four:'',q:'',stk:false}};
async function chargerVues(){if(!online()){V.err='Hors ligne : les vues « stock » et « par client » sont disponibles en ligne seulement.';V.data=null;renderVue();return;}
  V.loading=true;V.err='';renderVue();
  try{var cm=S.cmds.filter(function(c){return c.statut!=='annulee';}),ids=cm.map(function(c){return c.id;}),L=[];
    for(var i=0;i<ids.length;i+=80){L=L.concat(await q(client().from('mgt_cf_lignes').select('id,commande_id,indice,article,description,qte,qte_recue,pu_vente,type_ligne,listing_id').in('commande_id',ids.slice(i,i+80))));}
    L=L.filter(function(l){return (l.type_ligne||'article')==='article';});var lid=L.map(function(l){return l.id;}),A=[],P=[];
    for(var j=0;j<lid.length;j+=150){var part=lid.slice(j,j+150);A=A.concat(await LAPI.aff(part));if(canPrix())P=P.concat(await LAPI.prix(part));}
    var pr={},af={},afL={};P.forEach(function(p){pr[p.ligne_id]=p;});A.forEach(function(a){af[a.ligne_id]=r3((af[a.ligne_id]||0)+(+a.qte||0));(afL[a.ligne_id]=afL[a.ligne_id]||[]).push(a);});
    V.data={L:L,pr:pr,af:af,afL:afL,cm:cm,at:new Date().toISOString()};}
  catch(e){V.err='Chargement impossible : '+frErr(e);V.data=null;}finally{V.loading=false;renderVue();}}
function cmdDe(id){return S.cmds.find(function(c){return c.id===id;})||null;}
function parArticle(){var D0=V.data,m={};D0.L.forEach(function(l){var c=cmdDe(l.commande_id);if(!c)return;if(V.f.four&&c.fournisseur_id!==V.f.four)return;var k=String(l.article).trim().toUpperCase(),cd=D0.af[l.id]||0,p=D0.pr[l.id],pa=p&&p.pu_achat!=null?+p.pu_achat:null;
    var e=m[k]=m[k]||{article:k,desc:l.description||'',qte:0,recu:0,cd:0,stock:0,dispo:0,val:0,sansPA:0,cmds:{}};if(!e.desc&&l.description)e.desc=l.description;
    e.qte+=+l.qte||0;e.recu+=+l.qte_recue||0;e.cd+=cd;e.stock+=(+l.qte||0)-cd;e.dispo+=Math.max(0,(+l.qte_recue||0)-cd);if(pa==null)e.sansPA++;else e.val+=((+l.qte||0)-cd)*pa;e.cmds[c.numero]=c.id;});
  var qq=norm(V.f.q);return Object.keys(m).map(function(k){return m[k];}).filter(function(e){if(V.f.stk&&!(e.stock>0.0005))return false;return !qq||norm(e.article+' '+e.desc+' '+Object.keys(e.cmds).join(' ')).indexOf(qq)>=0;}).sort(function(a,b){return a.article<b.article?-1:1;});}
function parClient(){var D0=V.data,m={};D0.L.forEach(function(l){var c=cmdDe(l.commande_id);if(!c)return;if(V.f.four&&c.fournisseur_id!==V.f.four)return;var cdT=D0.af[l.id]||0;
    (D0.afL[l.id]||[]).forEach(function(a){var k=a.client_nom.trim().toUpperCase(),e=m[k]=m[k]||{nom:a.client_nom.trim(),fiche:!!a.client_id,lignes:[],qte:0,v:0,recu:0};
      var recuL=+l.qte_recue||0,partRecue=cdT?Math.min(+a.qte,Math.max(0,recuL*(+a.qte)/cdT)):0;
      e.lignes.push({c:c,l:l,q:+a.qte,rec:r3(partRecue),v:l.pu_vente!=null?(+l.pu_vente)*(+a.qte):null});e.qte+=+a.qte;e.recu+=partRecue;if(l.pu_vente!=null)e.v+=(+l.pu_vente)*(+a.qte);});});
  var qq=norm(V.f.q);return Object.keys(m).map(function(k){return m[k];}).filter(function(e){return !qq||norm(e.nom+' '+e.lignes.map(function(x){return x.l.article+' '+x.c.numero;}).join(' ')).indexOf(qq)>=0;}).sort(function(a,b){return b.v-a.v;});}
var vue=document.createElement('div');vue.id='cfVue';vue.className='cfVue';vue.hidden=true;
(function(){var lst=$('cfList');lst.parentNode.insertBefore(vue,lst.nextSibling);
  var tabs=document.createElement('div');tabs.className='cfTabs';tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','Vues du module');
  tabs.innerHTML=[['cmds','Commandes'],['stock','Stock par article'],['clients','Par client']].map(function(t,i){return '<button type="button" role="tab" class="cfTab" id="cfTab-'+t[0]+'" data-cf-view="'+t[0]+'" aria-selected="'+(i===0)+'">'+t[1]+'</button>';}).join('');
  var fl=$('cfFilters');fl.parentNode.insertBefore(tabs,fl);})();
function setVue(v){V.view=v;[].forEach.call(mod.querySelectorAll('[data-cf-view]'),function(b){b.setAttribute('aria-selected',String(b.getAttribute('data-cf-view')===v));});
  var cm=v==='cmds';$('cfFilters').hidden=!cm;$('cfCount').hidden=!cm;$('cfList').hidden=!cm;vue.hidden=cm||v==='docs';var dEl=$('cfDocs');if(dEl)dEl.hidden=v!=='docs';
  if(v==='docs'){if(!DOCS.data)chargerDocs();else renderDocs();return;}if(!cm&&!V.data&&!V.loading)chargerVues();else renderVue();}
function renderVue(){if(V.view==='cmds'||mod.hidden)return;var P=canPrix(),st=V.view==='stock';
  var fo='<option value="">Tous</option>'+S.fours.map(function(f){return '<option value="'+esc(f.id)+'"'+(V.f.four===f.id?' selected':'')+'>'+esc(f.nom)+'</option>';}).join('');
  var h='<div class="cfFilters cfVueF"><label class="cfFl"><span>Fournisseur</span><select data-cfv-f="four">'+fo+'</select></label><label class="cfFl cfFq"><span>Recherche</span><input type="search" data-cfv-f="q" value="'+esc(V.f.q)+'" placeholder="'+(st?'Article, description, n° de commande…':'Client, article, n° de commande…')+'"></label>'
   +(st?'<label class="cfChk"><input type="checkbox" data-cfv-f="stk"'+(V.f.stk?' checked':'')+'> Seulement les articles en stock</label>':'')
   +'<button type="button" class="cfBtn" data-cfv="reload">Actualiser</button>'+(can('export')&&V.data?'<button type="button" class="cfBtn" data-cfv="xls">Exporter Excel</button>':'')+'</div>';
  if(V.err){vue.innerHTML=h+'<div class="cfBanner cfErr" role="status">'+esc(V.err)+'</div>';return;}
  if(V.loading||!V.data){vue.innerHTML=h+'<p class="cfEmpty">Chargement…</p>';return;}
  var lien=function(num,id){return '<button type="button" class="cfLinkB cfLinkS" data-cf-open="'+esc(id)+'">'+esc(num)+'</button>';};
  if(st){var R=parArticle(),T={qte:0,recu:0,cd:0,stock:0,dispo:0,val:0};R.forEach(function(e){['qte','recu','cd','stock','dispo','val'].forEach(function(k){T[k]+=e[k];});});
    h+='<p class="cfCount" role="status">'+R.length+' article(s) — commandé '+fQ(r3(T.qte))+' · reçu '+fQ(r3(T.recu))+' · pour clients '+fQ(r3(T.cd))+' · stock '+fQ(r3(T.stock))+(P?' · valeur '+fN(r3(T.val)):'')+'</p>';
    h+=R.length?'<div class="cfTblWrap"><table class="cfTable cfVueT" id="cfStockT"><thead><tr><th>Article</th><th>Description</th><th class="n">Commandé</th><th class="n">Reçu</th><th class="n">Pour clients</th><th class="n">Stock (commandé)</th><th class="n">Stock disponible (reçu)</th>'+(P?'<th class="n">Valeur stock (PA)</th>':'')+'<th>Commandes</th></tr></thead><tbody>'
      +R.map(function(e){return '<tr><td class="b">'+esc(e.article)+'</td><td>'+esc(e.desc)+'</td><td class="n">'+fQ(r3(e.qte))+'</td><td class="n">'+fQ(r3(e.recu))+'</td><td class="n">'+fQ(r3(e.cd))+'</td><td class="n b">'+fQ(r3(e.stock))+'</td><td class="n">'+fQ(r3(e.dispo))+'</td>'+(P?'<td class="n">'+fN(r3(e.val))+(e.sansPA?' <span class="cfWarn">'+e.sansPA+' sans PU.A</span>':'')+'</td>':'')+'<td>'+Object.keys(e.cmds).sort().map(function(n){return lien(n,e.cmds[n]);}).join(' ')+'</td></tr>';}).join('')+'</tbody></table></div>':'<p class="cfEmpty">Aucun article pour ces filtres.</p>';}
  else{var C=parClient();h+='<p class="cfCount" role="status">'+C.length+' client(s)</p>';
    h+=C.length?C.map(function(e){return '<details class="cfHist cfCli" open><summary><b>'+esc(e.nom)+'</b>'+(e.fiche?' <small class="cfSrc">fiche CRM</small>':'')+' — '+e.lignes.length+' ligne(s) · qté '+fQ(r3(e.qte))+' · reçu '+fQ(r3(e.recu))+' · PT vendu '+fN(r3(e.v))+'</summary>'
      +'<div class="cfTblWrap"><table class="cfTable cfVueT"><thead><tr><th>Commande</th><th>Statut</th><th>Article</th><th>Description</th><th class="n">Qté</th><th class="n">Reçu</th><th class="n">PU.V</th><th class="n">PT vendu</th></tr></thead><tbody>'
      +e.lignes.map(function(x){return '<tr><td>'+lien(x.c.numero,x.c.id)+'</td><td><span class="cfSt cfSt-'+esc(x.c.statut)+'">'+esc(stLabel(x.c.statut))+'</span></td><td class="b">'+esc(x.l.article)+'</td><td>'+esc(x.l.description||'')+'</td><td class="n">'+fQ(x.q)+'</td><td class="n">'+fQ(x.rec)+'</td><td class="n">'+fN(x.l.pu_vente)+'</td><td class="n">'+fN(x.v==null?null:r3(x.v))+'</td></tr>';}).join('')+'</tbody></table></div></details>';}).join(''):'<p class="cfEmpty">Aucune affectation client pour ces filtres.</p>';}
  h+='<p class="cfNote">Calculé à partir des commandes (hors annulées et supprimées) le '+esc(frDT(V.data.at))+'. Le Listing n’est pas modifié.'+(P?'':' Valeurs en prix d’achat masquées selon vos droits.')+'</p>';
  var a=document.activeElement,k=a&&vue.contains(a)?a.getAttribute('data-cfv-f'):null,pos=k&&a.selectionStart;vue.innerHTML=h;if(k){var n=vue.querySelector('[data-cfv-f="'+k+'"]');if(n){n.focus();try{if(pos!=null)n.setSelectionRange(pos,pos);}catch(e){globalThis.__mgtC&&globalThis.__mgtC(322,e)}}}}
function exporterVue(){if(!V.data||!can('export'))return;var P=canPrix(),st=V.view==='stock',rows=[],w;
  rows.push({c:[(st?'Stock par article':'Commandes par client')+' — calculé à partir des commandes fournisseurs'+(P&&st?' — DOCUMENT INTERNE':'')],s:st&&P?6:3});rows.push({c:['Exporté le '+frDT(new Date().toISOString())+' par '+me()]});
  if(st){rows.push({c:['Article','Description','Commandé','Reçu','Pour clients','Stock (commandé)','Stock disponible (reçu)'].concat(P?['Valeur stock (PA)']:[]).concat(['Commandes']),s:1});
    parArticle().forEach(function(e){rows.push({c:[e.article,e.desc,r3(e.qte),r3(e.recu),r3(e.cd),r3(e.stock),r3(e.dispo)].concat(P?[r3(e.val)]:[]).concat([Object.keys(e.cmds).sort().join(', ')])});});w=[18,38,11,10,12,14,16].concat(P?[15]:[]).concat([30]);}
  else{rows.push({c:['Client','Commande','Statut','Article','Description','Qté','Reçu','PU.V','PT vendu'],s:1});
    parClient().forEach(function(e){e.lignes.forEach(function(x){rows.push({c:[e.nom,x.c.numero,stLabel(x.c.statut),x.l.article,x.l.description||'',x.q,x.rec,x.l.pu_vente==null?null:+x.l.pu_vente,x.v==null?null:r3(x.v)]});});});w=[22,13,16,18,38,8,8,11,12];}
  var nom=(st&&P?'INTERNE_':'')+(st?'Stock_par_article':'Commandes_par_client')+'_'+iso()+'.xlsx';telecharger(xlsx(st?'Stock':'Par client',rows,w,3),nom);return nom;}
vue.addEventListener('click',function(e){var b=e.target.closest('[data-cfv],[data-cf-open]');if(!b)return;if(b.hasAttribute('data-cf-open')){var c=cmdDe(b.getAttribute('data-cf-open'));if(c)ouvrirFiche(c);return;}
  var a=b.getAttribute('data-cfv');if(a==='reload'){V.data=null;charger().then(chargerVues);}if(a==='xls')exporterVue();});
vue.addEventListener('input',function(e){var t=e.target.closest('[data-cfv-f]');if(!t)return;var k=t.getAttribute('data-cfv-f');V.f[k]=t.type==='checkbox'?t.checked:t.value;renderVue();});
vue.addEventListener('change',function(e){var t=e.target.closest('[data-cfv-f]');if(!t)return;var k=t.getAttribute('data-cfv-f');V.f[k]=t.type==='checkbox'?t.checked:t.value;renderVue();});
mod.addEventListener('click',function(e){var b=e.target.closest('[data-cf-view]');if(b)setVue(b.getAttribute('data-cf-view'));});
mod.addEventListener('keydown',function(e){var b=e.target.closest&&e.target.closest('[data-cf-view]');if(!b||(e.key!=='ArrowRight'&&e.key!=='ArrowLeft'))return;var T=[].slice.call(mod.querySelectorAll('[data-cf-view]')),i=T.indexOf(b),n=T[(i+(e.key==='ArrowRight'?1:T.length-1))%T.length];e.preventDefault();n.focus();setVue(n.getAttribute('data-cf-view'));});

/* =================== 6g) DOCUMENTS FOURNISSEURS : LECTURE DES PDF (LP1–LP5), IMPORT PDF D'UNE COMMANDE (CF5b),
   CONFIRMATIONS (CC), FACTURES ET LIVRAISONS / RÉCEPTIONS (BR) =====================================================
   - Lecture : le PDF est gardé en mémoire le temps du formulaire (« voir le PDF »), puis jeté ; seuls son nom et son empreinte
     (SHA-256, contre les doubles imports) sont enregistrés. Texte du PDF par pdf.js ; si la page n'a pas de texte (scan), OCR
     Tesseract (français, italien, anglais). Les deux bibliothèques sont chargées à la demande, au premier usage (Internet).
   - Lecteur commun (MGT_LP_PARSE, mesuré en LP0 : 100 % sur 7 PDF Morgan / MACPI / Lotus) : type, fournisseur, n°, date, commandes
     citées, total, lignes ; contrôles quantité × prix (− remise) = montant et somme des lignes = total (tolérance d'arrondi).
   - Formulaire : bandeau « lu / contrôles / à vérifier », chaque valeur modifiable (trace « lu dans le PDF » / « corrigé à la main »),
     écart avec le Listing sous chaque prix (LP5), rapprochement des lignes avec les lignes des commandes citées.
   - Validation (Admin et Superviseur seulement ; Supabase le contrôle aussi) :
       confirmation : le prix confirmé (montant ÷ quantité) remplace le PU.A de la commande (ancien prix gardé dans l'historique),
                      date de livraison reprise ; Listing mis à jour selon le réglage du fournisseur (prix d'achat seul, ou prix
                      d'achat + prix catalogue), avec l'historique daté du Listing ;
       livraison / facture « vaut réception » : quantités reçues ajoutées aux lignes des commandes (une ou plusieurs commandes) ;
       la réception ne modifie pas le Listing (il n'a pas de stock).
   - Sans le droit « commandes-prix » : aucun prix ni montant affiché (ils sont enregistrés par la fonction protégée). */
var LIBS={}; /* GTM : bibliothèques servies par le site (vendor/) */
var TDOC={commande:'Commande fournisseur',confirmation:'Confirmation de commande',facture:'Facture fournisseur',livraison:'Bon de livraison'};
var SDOC={brouillon:'Brouillon',a_valider:'À valider',valide:'Validé',rejete:'Rejeté'};
/* un PDF de commande est intégré directement à la commande créée : son statut affiché est « Intégré » */
function sdoc(d){return d.type_doc==='commande'?'Intégré à la commande':(SDOC[d.statut]||d.statut);}
function peutValider(){var u=window.CRM_USER;return !u||!!(u.is_super||u.is_admin);}
var _pdfjs=null,_tess=null,_ocr=null;
/* le CRM est ouvert comme fichier local : un « worker » ne peut pas y démarrer ; le module de lecture de pdf.js est donc chargé
   dans la page (mode prévu par pdf.js : globalThis.pdfjsWorker), ce qui suffit largement pour des documents de quelques pages */
async function chargerPdfjs(){if(_pdfjs)return _pdfjs;_pdfjs=await window.GTM_PDFJS();return _pdfjs;} /* GTM : pdf.js du site */
function chargerScript(src){return new Promise(function(res,rej){var s=document.createElement('script');s.src=src;s.onload=res;s.onerror=function(){rej(new Error('Chargement impossible : '+src));};document.head.appendChild(s);});}
async function chargerOcr(etat){if(_ocr)return _ocr;_ocr=await window.GTM_OCR(etat);return _ocr;} /* GTM : OCR du site */
async function empreinte(buf){try{if(window.crypto&&crypto.subtle){var h=await crypto.subtle.digest('SHA-256',buf);return [].map.call(new Uint8Array(h),function(b){return ('0'+b.toString(16)).slice(-2);}).join('');}}catch(e){globalThis.__mgtC&&globalThis.__mgtC(323,e)}
  var u=new Uint8Array(buf),a=0x811c9dc5,b=0x01000193,x=0;for(var i=0;i<u.length;i++){a=Math.imul(a^u[i],16777619)>>>0;x=(x+u[i]*(i%251+1))>>>0;}return 'fnv'+a.toString(16)+x.toString(16)+u.length.toString(16);}
/* lit un PDF : texte (pdf.js) ou OCR si les pages n'ont pas de texte ; renvoie {pages, methode, angle} */
async function lirePdf(buf,etat){etat('Lecture du PDF…');var pj=await chargerPdfjs(),doc=await pj.getDocument({data:new Uint8Array(buf.slice(0)),isEvalSupported:false}).promise,pages=[],nbTxt=0;
  for(var i=1;i<=doc.numPages;i++){var pg=await doc.getPage(i),vp=pg.getViewport({scale:1}),tc=await pg.getTextContent();
    /* positions ramenées à une page de largeur standard (612 points) : certains PDF (scanners) déclarent une page de taille inhabituelle */
    var nz=vp.width>0&&(vp.width<450||vp.width>800)?612/vp.width:1;
    var it=tc.items.filter(function(t){return t.str&&t.str.trim();}).map(function(t){return {s:t.str,x:t.transform[4]*nz,y:(vp.height-t.transform[5])*nz,w:t.width*nz,h:(Math.abs(t.transform[3])||t.height)*nz};});nbTxt+=it.length;pages.push({items:it,pg:pg,vp:vp,nz:nz});}
  if(nbTxt>=20*doc.numPages)return {pages:pages,methode:'texte'};
  /* scan : OCR page par page (image à 300 dpi), coordonnées redressées selon l'angle des lignes reconnues */
  var w=await chargerOcr(etat),out=[];
  for(var j=0;j<pages.length;j++){etat('OCR de la page '+(j+1)+' / '+pages.length+'… (plus lent sur téléphone)');var p=pages[j],sc=Math.min(Math.max(300/72,2480/p.vp.width),6000/p.vp.width),cv=document.createElement('canvas'),v2=p.pg.getViewport({scale:sc});cv.width=v2.width;cv.height=v2.height;
    await p.pg.render({canvasContext:cv.getContext('2d'),viewport:v2}).promise;var r=await w.recognize(cv,{},{blocks:true}),words=[],ang=[];
    (r.data.blocks||[]).forEach(function(b){b.paragraphs.forEach(function(pa){pa.lines.forEach(function(l){var bl=l.baseline;if(bl&&bl.x1-bl.x0>200)ang.push(Math.atan2(bl.y1-bl.y0,bl.x1-bl.x0));l.words.forEach(function(x){words.push(x);});});});});
    ang.sort(function(a,b){return a-b;});var t=ang.length?-ang[Math.floor(ang.length/2)]:0,cs=Math.cos(t),sn=Math.sin(t),k=(p.vp.width>0?612/p.vp.width:1)/sc;
    out.push({items:words.map(function(x){var cx=x.bbox.x0,cy=(x.bbox.y0+x.bbox.y1)/2;return {s:x.text,x:(cx*cs-cy*sn)*k,y:(cx*sn+cy*cs)*k,w:(x.bbox.x1-x.bbox.x0)*k,h:(x.bbox.y1-x.bbox.y0)*k,conf:x.confidence};})});}
  return {pages:out,methode:'ocr'};}
var DAPI={
  docs:function(){return q(client().from('mgt_cf_documents').select('id,fournisseur_id,type_doc,numero,date_doc,devise,ddt_ref,fichier_nom,empreinte,statut,lecture,remarque,valide_par_nom,valide_le,ajoute_par_nom,created_at,version').is('deleted_at',null).order('created_at',{ascending:false}));},
  liens:function(){return q(client().from('mgt_cf_document_commandes').select('document_id,commande_id'));},
  parEmpreinte:function(h){return q(client().from('mgt_cf_documents').select('id,numero,type_doc').eq('empreinte',h).is('deleted_at',null));},
  creer:async function(o){var r=await q(client().from('mgt_cf_documents').insert(o).select('*'));return r[0];},
  lier:function(rows){return rows.length?q(client().from('mgt_cf_document_commandes').insert(rows)):Promise.resolve();},
  lignes:function(did){return q(client().from('mgt_cf_document_lignes').select('*').eq('document_id',did).order('indice',{ascending:true}));},
  creerLignes:function(rows){return q(client().from('mgt_cf_document_lignes').insert(rows).select('id,indice'));},
  majLigne:function(id,patch){return q(client().from('mgt_cf_document_lignes').update(patch).eq('id',id).select('id'));},
  prix:function(ids){return ids.length?q(client().from('mgt_cf_document_prix').select('*').in('ligne_id',ids)):Promise.resolve([]);},
  total:function(did){return q(client().from('mgt_cf_document_totaux').select('*').eq('document_id',did));},
  setPrix:function(l,p){return q(client().rpc('mgt_cf_set_document_prix',{p_ligne_id:l,p_prix:p.prix,p_remise:p.remise,p_montant:p.montant,p_pu_net:p.pu_net,p_origine:p.origine}));},
  setTotal:function(d,t,s){return q(client().rpc('mgt_cf_set_document_total',{p_document_id:d,p_total:t,p_somme:s}));},
  modifier:async function(id,version,patch){var r=await q(client().from('mgt_cf_documents').update(patch).eq('id',id).eq('version',version).select('*'));return r[0]||null;},
  lignesCmd:function(ids){return ids.length?q(client().from('mgt_cf_lignes').select('id,commande_id,indice,article,description,qte,qte_recue,listing_id,type_ligne,date_livraison,updated_at').in('commande_id',ids).order('indice',{ascending:true})):Promise.resolve([]);}
};
function cmdParRef(ref){var n=String(ref||'').toUpperCase().replace(/\s/g,'').replace(/-/g,'.');return S.cmds.find(function(c){return String(c.numero).toUpperCase().replace(/-/g,'.')===n;})||null;}
function fourParNom(n){if(!n)return null;var k=norm(n);return S.fours.find(function(f){return norm(f.nom)===k||norm(f.marque_listing)===k||norm(f.nom).indexOf(k)===0;})||null;}
async function listingDe(article){if(typeof dm==='undefined'||!dm.listingFindByReference)return null;var f=await dm.listingFindByReference(article).catch(function(){return [];});return f.length===1?f[0]:(f.length>1?{multiple:f.length}:null);}
/* ---- import : choix du fichier puis formulaire ---- */
var DOCF=null; /* formulaire d'import en cours */
function choisirPdf(cible){var inp=document.createElement('input');inp.type='file';inp.accept='application/pdf,.pdf';inp.style.display='none';document.body.appendChild(inp);
  inp.addEventListener('change',function(){var f=inp.files&&inp.files[0];inp.remove();if(f)importerPdf(f,cible);});inp.click();}
async function importerPdf(file,cible){if(!online()){toast2('Hors ligne : import impossible.',true);return;}
  var etat=function(t){openDlg('Lecture du PDF',' <p class="cfLpEtat" role="status" aria-live="polite"><span class="cfSpin" aria-hidden="true"></span>'+esc(t)+'</p><p class="cfNote">'+esc(file.name)+' — le fichier reste dans le navigateur.</p>','<button type="button" class="cfBtn" data-cfd="close">Annuler</button>');D={lecture:true};};
  try{etat('Calcul de l’empreinte…');var buf=await file.arrayBuffer(),h=await empreinte(buf),dj=await DAPI.parEmpreinte(h).catch(function(){return [];});
    if(dj.length){openDlg('Document déjà importé','<p class="cfErrMsg" role="alert">Ce fichier a déjà été importé : '+esc(TDOC[dj[0].type_doc]||dj[0].type_doc)+' n° '+esc(dj[0].numero)+'. Il n’est pas importé une seconde fois.</p>','<button type="button" class="cfBtn" data-cfd="close">Fermer</button>');return;}
    var t0=Date.now(),L=await lirePdf(buf,etat);if(dlg.hidden)return;var res=MGT_LP_PARSE.analyser(L.pages);res.methode=L.methode;res.duree=Date.now()-t0;
    var url=URL.createObjectURL(new Blob([buf],{type:'application/pdf'}));
    var fo=fourParNom(res.fournisseur)||(cible?fourById(cible.fournisseur_id):null),cmds=res.ref_commande.map(cmdParRef).filter(Boolean);if(cible&&cmds.indexOf(cible)<0)cmds.unshift(cible);
    DOCF={file:file.name,h:h,url:url,res:res,type:res.type||(cible?'confirmation':(FEN.f==='conf'?'confirmation':FEN.f==='liv'?'facture':'commande')),four:fo?fo.id:'',numero:res.numero||'',date:res.date||'',devise:res.devise||'EUR',ddt:res.ddt||'',cmds:cmds.map(function(c){return c.id;}),refsInconnues:res.ref_commande.filter(function(r){return !cmdParRef(r);}),
      lignes:res.lignes.map(function(l,i){var c=res.controles.lignes[i]||{};return {i:i,article:l.article,description:l.description||'',qte:l.qte,prix:l.prix,remise:l.remise,montant:l.montant,livraison:l.livraison||'',commande:(l.commande&&cmdParRef(l.commande)||{}).id||(cmds[0]||{}).id||'',type:/procedura doganale|dogana|customs|trasporto|transport|spedizione|frais/i.test(l.description||'')&&!/^[A-Z]-?\d/.test(l.article)?'frais':'article',
        incertain:!!l.incertain,lu:l.lu,orig:{article:l.article,qte:l.qte,prix:l.prix,remise:l.remise,montant:l.montant,livraison:l.livraison||''},lst:undefined};}),total:res.total,origTotal:res.total};
    for(var k=0;k<DOCF.lignes.length;k++){DOCF.lignes[k].lst=await listingDe(DOCF.lignes[k].article);}
    await rapprocher();afficherDocForm();}
  catch(e){openDlg('Lecture impossible','<p class="cfErrMsg" role="alert">'+esc(frErr(e))+'</p><p class="cfNote">Si le message parle de chargement : la lecture des PDF nécessite Internet la première fois (bibliothèque de lecture'+(/tesseract|OCR/i.test(String(e&&e.message))?' et OCR':'')+').</p>','<button type="button" class="cfBtn" data-cfd="close">Fermer</button>');}}
/* rapprochement : chaque ligne du document avec une ligne (même article) des commandes citées */
async function rapprocher(){var F=DOCF;F.lc=await DAPI.lignesCmd(F.cmds).catch(function(){return [];});var pris={};
  F.lignes.forEach(function(l){if(l.type!=='article'){l.lc='';return;}var c=F.lc.find(function(x){return !pris[x.id]&&String(x.article).toUpperCase()===String(l.article).toUpperCase()&&(!l.commande||x.commande_id===l.commande);})||F.lc.find(function(x){return !pris[x.id]&&String(x.article).toUpperCase()===String(l.article).toUpperCase();});
    l.lc=c?c.id:'';if(c){pris[c.id]=1;if(!l.commande)l.commande=c.commande_id;}});}
function ctrlLigne(l){if(l.type!=='article'&&l.type!=='frais')return {ok:true};if(l.qte==null||l.prix==null||l.montant==null||isNaN(l.qte)||isNaN(l.prix)||isNaN(l.montant))return {ok:false,motif:'valeur illisible'};
  var r=MGT_LP_PARSE.controler({lignes:[{qte:l.qte,prix:l.prix,remise:l.remise,montant:l.montant}],total:null}).lignes[0];return {ok:r.ok,calcule:r.calcule,pu_net:r.pu_net,motif:r.ok?'':'quantité × prix'+(l.remise?' − remise':'')+' ≠ montant ('+fN(r.calcule)+')'};}
function ctrlTotal(){var F=DOCF,s=r3(F.lignes.reduce(function(a,l){return a+(l.type==='remise'?-1:1)*(+l.montant||0);},0));if(F.total==null)return null;return {somme:s,ok:Math.abs(F.total-s)<=Math.max(0.02,0.01*F.lignes.length),ecart:r3(F.total-s)};}
function ecartListing(l){var a=l.lst;if(!a||a.multiple||l.type!=='article')return '';var pu=l.qte?(+l.montant)/(+l.qte):null,t=DOCF.type,ref=t==='confirmation'&&l.remise?(a.prixCatalogue):(a.prixAchat),val=t==='confirmation'&&l.remise?l.prix:pu;
  if(ref==null||val==null||isNaN(val))return '<small class="cfSrc">Listing : '+(a.prixAchat==null?'sans prix d’achat':'PA '+fN(a.prixAchat))+'</small>';
  var d=r3(val-ref),pc=ref?Math.round(d/ref*1000)/10:0,lib=t==='confirmation'&&l.remise?'cat.':'PA';
  return '<small class="cfSrc'+(Math.abs(d)>0.005?' cfSrcM':'')+'">Listing '+lib+' '+fN(ref)+(a.dateMaj?' (maj '+esc(frDate(a.dateMaj))+')':'')+(Math.abs(d)>0.005?' · écart '+(d>0?'+':'')+fN(d)+' € ('+(d>0?'+':'')+String(pc).replace('.',',')+' %)':' · identique')+'</small>';}
function aVerifier(){var F=DOCF,P=canPrix(),v=[];if(!F.type)v.push('Type de document à choisir.');if(!F.four)v.push('Fournisseur non reconnu : à choisir.');if(!F.numero)v.push('N° du document illisible : à saisir.');if(!F.date)v.push('Date illisible.');
  if(F.type!=='commande'&&!F.cmds.length)v.push('Aucune commande MGT reconnue : choisissez la ou les commandes concernées.');
  F.refsInconnues.forEach(function(r){v.push('Commande citée « '+r+' » absente du CRM.');});
  F.lignes.forEach(function(l,i){var c=ctrlLigne(l);if(!c.ok)v.push('Ligne '+(i+1)+' ('+l.article+') : '+(P?c.motif:'contrôle du montant en échec')+'.');if(l.incertain)v.push('Ligne '+(i+1)+' : lecture incertaine'+(l.lu?' (lu « '+l.lu+' »)':'')+'.');
    if(l.type==='article'&&!l.lst)v.push('Ligne '+(i+1)+' : article '+l.article+' inconnu du Listing.');if(l.type==='article'&&l.lst&&l.lst.multiple)v.push('Ligne '+(i+1)+' : '+l.article+' présent '+l.lst.multiple+' fois dans le Listing.');
    if(F.type!=='commande'&&l.type==='article'&&!l.lc)v.push('Ligne '+(i+1)+' : '+l.article+' introuvable dans la ou les commandes choisies.');});
  var t=ctrlTotal();if(t&&!t.ok)v.push('Total du document ≠ somme des lignes'+(P?' (écart '+fN(t.ecart)+')':'')+'.');if(F.res.alertes)F.res.alertes.forEach(function(a){v.push(a);});return v;}
function afficherDocForm(){var F=DOCF,P=canPrix(),t=ctrlTotal(),nOk=F.lignes.filter(function(l){return ctrlLigne(l).ok;}).length,V=aVerifier();D={docf:true,dirty:true};
  var cmdOpts=function(sel){return '<option value="">—</option>'+F.cmds.map(function(id){var c=cmdDe(id);return '<option value="'+esc(id)+'"'+(id===sel?' selected':'')+'>'+esc(c?c.numero:id)+'</option>';}).join('');};
  var b='<div class="cfLpBand" role="region" aria-label="Résumé de la lecture">'
   +'<div class="cfLpB1"><b>Lu</b> : '+esc(F.file)+' — '+(F.res.methode==='ocr'?'OCR (scan)':'texte du PDF')+', '+F.lignes.length+' ligne(s), '+(F.res.duree/1000).toFixed(1).replace('.',',')+' s · <a href="'+F.url+'" target="_blank" rel="noopener" class="cfLinkB" data-cflp-voir>voir le PDF</a></div>'
   +'<div class="cfLpB2"><b>Contrôles</b> : '+nOk+' / '+F.lignes.length+' ligne(s) quantité × prix = montant'+(t?' · total '+(t.ok?'= somme des lignes':'≠ somme des lignes'+(P?' (écart '+fN(t.ecart)+')':'')):' · total illisible')+'</div>'
   +'<div class="cfLpB3"><b>À vérifier</b> : '+(V.length?'<ul>'+V.map(function(x){return '<li>'+esc(x)+'</li>';}).join('')+'</ul>':'rien — tout est cohérent.')+'</div></div>';
  b+='<form class="cfForm cfLpH" onsubmit="return false" autocomplete="off">'
   +'<label class="cfF"><span>Type de document (reconnu : '+esc(TDOC[F.res.type]||'non reconnu')+')</span><select id="cfLpType">'+Object.keys(TDOC).map(function(k){return '<option value="'+k+'"'+(F.type===k?' selected':'')+'>'+TDOC[k]+'</option>';}).join('')+'</select></label>'
   +'<label class="cfF"><span>Fournisseur</span><select id="cfLpFour"><option value="">— Choisir —</option>'+fourOpts(F.four)+'</select></label>'
   +'<label class="cfF"><span>N° du document</span><input id="cfLpNum" value="'+esc(F.numero)+'"></label><label class="cfF"><span>Date</span><input id="cfLpDate" type="date" value="'+esc(F.date)+'"></label>'
   +(F.type==='commande'?'':'<div class="cfF cfF2"><span class="cfLbl">Commande(s) MGT concernée(s)</span><div class="cfLpCmds">'+F.cmds.map(function(id){var c=cmdDe(id);return '<span class="cfChip">'+esc(c?c.numero:id)+'<button type="button" class="cfChipX" data-cflp-rm="'+esc(id)+'" aria-label="Retirer la commande '+esc(c?c.numero:'')+'">✕</button></span>';}).join('')
     +'<select id="cfLpAdd" aria-label="Ajouter une commande"><option value="">+ Ajouter une commande…</option>'+S.cmds.filter(function(c){return F.cmds.indexOf(c.id)<0&&(!F.four||c.fournisseur_id===F.four);}).map(function(c){return '<option value="'+esc(c.id)+'">'+esc(c.numero)+'</option>';}).join('')+'</select></div></div>')
   +(F.type==='facture'||F.type==='livraison'?'<label class="cfF"><span>N° du bon de livraison (DDT)</span><input id="cfLpDdt" value="'+esc(F.ddt)+'"></label>':'')
   +(P?'<label class="cfF"><span>Total du document</span><input id="cfLpTot" inputmode="decimal" value="'+esc(inV(F.total))+'"><small>'+(F.origTotal!=null&&F.total!==F.origTotal?'corrigé à la main (lu '+fN(F.origTotal)+')':'lu dans le PDF')+'</small></label>':'')
   +'</form>';
  var src=function(l,k){var o=l.orig[k],v=l[k];return (o===v||(o==null&&(v==null||v===''))?'<small class="cfSrc">lu dans le PDF</small>':'<small class="cfSrc cfSrcM">corrigé (lu '+esc(o==null?'—':typeof o==='number'?fN(o,0):o)+')</small>');};
  b+='<div class="cfTblWrap"><table class="cfTable cfLpT"><thead><tr><th>Type</th><th>Article</th><th>Description</th><th class="n">Qté</th>'+(P?'<th class="n">Prix</th><th class="n">Remise %</th><th class="n">Montant</th>':'')+'<th>Livraison</th>'+(F.type==='commande'?'':'<th>Commande / ligne</th>')+'<th>Contrôle</th></tr></thead><tbody>'
   +F.lignes.map(function(l,i){var c=ctrlLigne(l),lc=F.lc&&l.lc?F.lc.find(function(x){return x.id===l.lc;}):null;
     return '<tr class="'+(c.ok?'':'cfImpE')+(l.incertain?' cfImpW':'')+'"><td><select data-cflp="type" data-i="'+i+'" aria-label="Type de la ligne '+(i+1)+'">'+['article','frais','transport','remise'].map(function(t){return '<option value="'+t+'"'+(l.type===t?' selected':'')+'>'+TYPES[t]+'</option>';}).join('')+'</select></td>'
      +'<td><input data-cflp="article" data-i="'+i+'" value="'+esc(l.article)+'" aria-label="Article ligne '+(i+1)+'" class="cfLpA">'+src(l,'article')+'</td><td class="cfLpD">'+esc(l.description)+'</td>'
      +'<td class="n"><input data-cflp="qte" data-i="'+i+'" inputmode="decimal" value="'+esc(inV(l.qte))+'" class="cfLpN" aria-label="Quantité ligne '+(i+1)+'">'+src(l,'qte')+'</td>'
      +(P?'<td class="n"><input data-cflp="prix" data-i="'+i+'" inputmode="decimal" value="'+esc(inV(l.prix))+'" class="cfLpN" aria-label="Prix ligne '+(i+1)+'">'+src(l,'prix')+ecartListing(l)+'</td><td class="n"><input data-cflp="remise" data-i="'+i+'" inputmode="decimal" value="'+esc(inV(l.remise))+'" class="cfLpN cfLpS" aria-label="Remise ligne '+(i+1)+'"></td><td class="n"><input data-cflp="montant" data-i="'+i+'" inputmode="decimal" value="'+esc(inV(l.montant))+'" class="cfLpN" aria-label="Montant ligne '+(i+1)+'">'+src(l,'montant')+'</td>':'')
      +'<td><input data-cflp="livraison" data-i="'+i+'" type="date" value="'+esc(l.livraison)+'" aria-label="Livraison ligne '+(i+1)+'"></td>'
      +(F.type==='commande'?'':'<td><select data-cflp="commande" data-i="'+i+'" aria-label="Commande de la ligne '+(i+1)+'">'+cmdOpts(l.commande)+'</select><small class="cfSrc">'+(lc?'ligne '+lc.indice+' (qté '+fQ(lc.qte)+')':(l.type==='article'?'<span class="cfWarn">non rapprochée</span>':''))+'</small></td>')
      +'<td>'+(c.ok?'OK':'<span class="cfWarn">'+(P?esc(c.motif):'à vérifier')+'</span>')+(c.ok&&P&&c.pu_net!=null&&l.remise?'<small class="cfSrc">net '+fN(c.pu_net)+'</small>':'')+'</td></tr>';}).join('')+'</tbody></table></div>'
   +(F.type==='commande'?'<p class="cfNote">Enregistrer crée une nouvelle commande avec ces lignes (PU.A = montant ÷ quantité, « lu dans le PDF »).</p>':'<p class="cfNote">Enregistrer range le document « à valider » : la commande et le Listing ne changent qu’à la validation par un Admin ou un Superviseur.</p>')
   +'<div class="cfErrMsg" id="cfFormErr" role="alert"></div>';
  var keep=document.activeElement&&dlg.contains(document.activeElement)?{k:document.activeElement.getAttribute('data-cflp')||document.activeElement.id,i:document.activeElement.getAttribute('data-i')}:null;
  openDlg((TDOC[F.type]||'Document')+' — import du PDF',b,'<button type="button" class="cfBtn cfPri" data-cfd="lpsave">'+(F.type==='commande'?'Créer la commande':'Enregistrer (à valider)')+'</button><button type="button" class="cfBtn" data-cfd="close">Annuler</button>',keep?false:'#cfLpType');
  dlg.classList.add('cfDlgWide');if(keep){var el=keep.i!=null?dlg.querySelector('[data-cflp="'+keep.k+'"][data-i="'+keep.i+'"]'):$(keep.k);if(el)try{el.focus();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(324,e)}}}
function majDocF(e){if(!DOCF||!D||!D.docf)return false;var t=e.target,k=t.getAttribute('data-cflp'),i=+t.getAttribute('data-i');
  if(k){var l=DOCF.lignes[i];if(k==='article'){l.article=t.value.trim().toUpperCase();}else if(k==='livraison'||k==='commande'||k==='type')l[k]=t.value;else{var v=num(t.value);l[k]=v==null?null:v;}
    if(e.type==='change'&&(k==='article'||k==='type'||k==='commande')){(k==='article'?listingDe(l.article).then(function(a){l.lst=a;}):Promise.resolve()).then(rapprocher).then(afficherDocForm);}
    else if(e.type==='change')afficherDocForm();return true;}
  if(t.id==='cfLpType'){DOCF.type=t.value;if(e.type==='change')afficherDocForm();return true;}if(t.id==='cfLpFour'){DOCF.four=t.value;if(e.type==='change')afficherDocForm();return true;}
  if(t.id==='cfLpNum'){DOCF.numero=t.value.trim();return true;}if(t.id==='cfLpDate'){DOCF.date=t.value;return true;}if(t.id==='cfLpDdt'){DOCF.ddt=t.value.trim();return true;}
  if(t.id==='cfLpTot'){var v2=num(t.value);DOCF.total=v2==null||isNaN(v2)?null:v2;if(e.type==='change')afficherDocForm();return true;}
  if(t.id==='cfLpAdd'&&e.type==='change'&&t.value){DOCF.cmds.push(t.value);DOCF.lignes.forEach(function(l){if(!l.commande)l.commande=t.value;});rapprocher().then(afficherDocForm);return true;}
  return false;}
async function enregistrerDoc(){var F=DOCF,err=$('cfFormErr'),P=canPrix();if(!F||S.busy)return;err.textContent='';
  if(!F.four){err.textContent='Choisissez le fournisseur.';return;}if(!F.numero){err.textContent='N° du document obligatoire.';return;}
  var L=F.lignes.filter(function(l){return l.article&&l.qte>0;});if(!L.length){err.textContent='Aucune ligne valable à enregistrer.';return;}
  if(F.type!=='commande'&&!F.cmds.length){err.textContent='Choisissez au moins une commande MGT concernée.';return;}
  if(!online()){err.textContent='Hors ligne : enregistrement impossible.';return;}
  S.busy=true;var btn=dlg.querySelector('[data-cfd="lpsave"]');if(btn){btn.disabled=true;btn.textContent='Enregistrement…';}
  var orig=function(l){return ['article','qte','prix','remise','montant'].some(function(k){var o=l.orig[k];return !(o===l[k]||(o==null&&(l[k]==null||l[k]==='')));})?'pdf_corrige':'pdf';};
  try{var t=ctrlTotal(),V=aVerifier(),lecture={methode:F.res.methode,lignes:F.lignes.length,controles_ok:F.lignes.filter(function(l){return ctrlLigne(l).ok;}).length,total_ok:t?t.ok:null,a_verifier:V.length,alertes:V.slice(0,30).map(function(x){return P?x:x.replace(/\s*\(écart[^)]*\)/,'');})};
    var cmdCree=null,cids=F.cmds.slice();
    if(F.type==='commande'){if(!can('create'))throw new Error('Droit insuffisant pour créer une commande.');
      var numC=(F.res.ref_commande[0]||F.numero).toUpperCase().replace(/-/g,'.');
      cmdCree=await API.creer({numero:numC,fournisseur_id:F.four,date_commande:F.date||iso(),statut:'brouillon',ajoute_par_nom:me(),remarque:'Importée depuis le PDF '+F.file});cids=[cmdCree.id];
      await API.journal(cmdCree.id,cmdCree.numero,'CREATION',{resume:'Commande créée par import du PDF '+F.file}).catch(function(){});
      for(var i=0;i<L.length;i++){var l=L[i],pv=l.lst&&!l.lst.multiple&&l.lst.prixVente!=null?+l.lst.prixVente:null,pu=l.qte?r3(l.montant/l.qte*1000)/1000:null;
        var row=await LAPI.creer({commande_id:cmdCree.id,indice:i+1,type_ligne:l.type,article:l.type==='article'?l.article:l.type.toUpperCase(),description:l.description||(l.lst&&l.lst.designation)||null,qte:r3(l.qte),pu_vente:l.type==='article'?pv:null,pu_vente_source:pv!=null&&l.type==='article'?'listing':null,date_livraison:l.livraison||null,listing_id:l.lst&&!l.lst.multiple?l.lst.id:null});
        if(l.montant!=null&&l.qte)await LAPI.setPrix(row.id,Math.round(l.montant/l.qte*1e6)/1e6,l.remise?l.prix:(l.lst&&!l.lst.multiple?l.lst.prixCatalogue:null),orig(l));}}
    var doc=await DAPI.creer({fournisseur_id:F.four,type_doc:F.type,numero:F.numero,date_doc:F.date||null,devise:F.devise||null,ddt_ref:F.ddt||null,fichier_nom:F.file,empreinte:F.h,statut:F.type==='commande'?'brouillon':'a_valider',lecture:lecture,ajoute_par_nom:me()}).catch(function(e){if(/duplicate|unique|23505/i.test(String(e&&(e.code||e.message))))throw new Error('Ce document est déjà dans le CRM (même fournisseur, même type, même n°).');throw e;});
    await DAPI.lier(cids.map(function(c){return {document_id:doc.id,commande_id:c};}));
    var rows=await DAPI.creerLignes(L.map(function(l,k){return {document_id:doc.id,indice:k+1,type_ligne:l.type,article:l.article,description:l.description||null,qte:l.qte==null?null:r3(l.qte),date_livraison:l.livraison||null,commande_id:cmdCree?cmdCree.id:(l.commande||null),ligne_commande_id:cmdCree?null:(l.lc||null),origine:orig(l),incertain:!!l.incertain};}));
    for(var j=0;j<rows.length;j++){var l2=L[rows[j].indice-1],pn=l2.qte&&l2.montant!=null?Math.round(l2.montant/l2.qte*1e6)/1e6:null,pp={prix:l2.prix,remise:l2.remise,montant:l2.montant,pu_net:pn,origine:orig(l2)};
      if(P)await q(client().from('mgt_cf_document_prix').insert({ligne_id:rows[j].id,prix:pp.prix,remise:pp.remise,montant:pp.montant,pu_net:pp.pu_net,origine:pp.origine}));else await DAPI.setPrix(rows[j].id,pp);}
    if(F.total!=null){var som=t?t.somme:null;if(P)await q(client().from('mgt_cf_document_totaux').insert({document_id:doc.id,total:F.total,somme_lignes:som}));else await DAPI.setTotal(doc.id,F.total,som);}
    for(var m=0;m<cids.length;m++){var cc=cmdDe(cids[m])||cmdCree;await API.journal(cids[m],cc?cc.numero:'',F.type==='commande'?'IMPORT_PDF':'DOCUMENT_AJOUT',{document:doc.id,resume:(TDOC[F.type]||F.type)+' n° '+F.numero+' importé(e) depuis '+F.file+' ('+lecture.controles_ok+'/'+lecture.lignes+' lignes contrôlées'+(V.length?', '+V.length+' point(s) à vérifier':'')+')'}).catch(function(){});}
    URL.revokeObjectURL(F.url);DOCF=null;D.dirty=false;closeDlg();dlg.classList.remove('cfDlgWide');toast2((TDOC[F.type]||'Document')+' n° '+F.numero+' enregistré'+(F.type==='commande'?' : commande '+cmdCree.numero+' créée.':' (à valider).'));
    await charger();DOCS.data=null;if(cmdCree){ouvrirFiche(S.cmds.find(function(x){return x.id===cmdCree.id;})||cmdCree);}else if(O){await chargerFiche();chargerDocsFiche();}else if(V2view()==='docs'){var fs=famDe(F.type);if(FEN.f!=='cmd'&&fs!=='cmd'&&fs!==FEN.f){setFen(fs);toast2('Rangé dans la fenêtre '+FENT[fs]+'.');}else chargerDocs();}}
  catch(e){err.textContent=frErr(e);}finally{S.busy=false;if(btn&&document.contains(btn)){btn.disabled=false;btn.textContent=F.type==='commande'?'Créer la commande':'Enregistrer (à valider)';}}}
/* ---- liste des documents (onglet) et documents d'une commande (fiche) ---- */
var DOCS={data:null,f:{type:'',statut:''}};
function V2view(){return typeof V!=='undefined'?V.view:'cmds';}
async function chargerDocs(){var el=$('cfDocs');if(!el)return;if(!online()){el.innerHTML='<div class="cfBanner" role="status">Hors ligne : les documents sont consultables en ligne seulement.</div>';return;}
  el.innerHTML='<p class="cfEmpty">Chargement…</p>';try{var r=await Promise.all([DAPI.docs(),DAPI.liens()]);DOCS.data={docs:r[0],liens:r[1]};majCompteurs();}catch(e){el.innerHTML='<div class="cfBanner cfErr" role="status">'+esc(/mgt_cf_documents|does not exist|42P01|PGRST205/.test(String(e&&(e.message||e.code)))?'Le script CC0 n’a pas encore été exécuté dans Supabase : les documents fournisseurs sont indisponibles.':'Chargement impossible : '+frErr(e))+'</div>';return;}renderDocs();}
function cmdsDuDoc(id){return (DOCS.data?DOCS.data.liens:[]).filter(function(x){return x.document_id===id;}).map(function(x){var c=cmdDe(x.commande_id);return c?c.numero:'?';});}
function renderDocs(){var el=$('cfDocs');if(!el||!DOCS.data)return;var f=DOCS.f,L=DOCS.data.docs.filter(function(d){return (!f.type||d.type_doc===f.type)&&(!f.statut||d.statut===f.statut)&&(FEN.f==='cmd'||famDe(d.type_doc)===FEN.f);}),add=online()&&(can('create')||can('edit'));
  var o=function(v,t,s){return '<option value="'+v+'"'+(v===s?' selected':'')+'>'+esc(t)+'</option>';};
  el.innerHTML='<div class="cfFilters cfVueF">'+(add?'<button type="button" class="cfBtn cfPri" data-cfdoc="imp">'+(FEN.f==='conf'?'+ Importer une confirmation (PDF)':FEN.f==='liv'?'+ Importer une facture ou un bon de livraison (PDF)':'Importer un PDF')+'</button>':'')+'<label class="cfFl"'+(FEN.f==='conf'?' hidden':'')+'><span>Type</span><select data-cfdoc-f="type">'+o('','Tous',f.type)+typesFen().map(function(k){return o(k,TDOC[k],f.type);}).join('')+'</select></label><label class="cfFl"><span>Statut</span><select data-cfdoc-f="statut">'+o('','Tous',f.statut)+Object.keys(SDOC).map(function(k){return o(k,SDOC[k],f.statut);}).join('')+'</select></label><button type="button" class="cfBtn" data-cfdoc="reload">Actualiser</button></div>'
   +'<p class="cfCount" role="status">'+L.length+' document(s)</p>'+(L.length?'<div class="cfTblWrap"><table class="cfTable cfVueT" id="cfDocsT"><thead><tr><th>Type</th><th>N°</th><th>Fournisseur</th><th>Date</th><th>Commande(s)</th><th>Statut</th><th>Lecture</th><th>Ajouté par</th><th><span class="cfSr">Actions</span></th></tr></thead><tbody>'
   +L.map(function(d){var fo=fourById(d.fournisseur_id),lc=d.lecture||{};return '<tr><td>'+esc(TDOC[d.type_doc]||d.type_doc)+'</td><td class="b">'+esc(d.numero)+'</td><td>'+esc(fo?fo.nom:'—')+'</td><td>'+esc(frDate(d.date_doc))+'</td><td>'+esc(cmdsDuDoc(d.id).join(', '))+'</td><td><span class="cfSt cfDst-'+esc(d.statut)+'">'+esc(sdoc(d))+'</span></td><td>'+(lc.lignes!=null?esc(lc.controles_ok+'/'+lc.lignes+' contrôlées')+(lc.a_verifier?' · <span class="cfWarn">'+lc.a_verifier+' à vérifier</span>':''):'')+'</td><td>'+esc(d.ajoute_par_nom||'')+'</td><td class="cfAct"><button type="button" class="cfBtn cfSm" data-cfdoc-open="'+esc(d.id)+'">Ouvrir</button></td></tr>';}).join('')+'</tbody></table></div>':'<p class="cfEmpty">Aucun document'+(add?(FEN.f==='conf'?' : cliquez « Importer une confirmation (PDF) ».':FEN.f==='liv'?' : cliquez « Importer une facture ou un bon de livraison (PDF) ».':' : cliquez « Importer un PDF » (confirmation, facture, bon de livraison ou commande).'):'.')+'</p>');}
async function chargerDocsFiche(){if(!O||!online())return;try{var lk=await q(client().from('mgt_cf_document_commandes').select('document_id').eq('commande_id',O.c.id)),ids=lk.map(function(x){return x.document_id;});
    O.docs=ids.length?await q(client().from('mgt_cf_documents').select('id,type_doc,numero,date_doc,statut,lecture,fournisseur_id').in('id',ids).is('deleted_at',null).order('date_doc',{ascending:true})):[];}catch(e){O.docs=null;}renderDocsFiche();}
function renderDocsFiche(){var el=ord.querySelector('#cfDocsF');if(!el||!O)return;var Dd=O.docs,add=!roO()&&(can('create')||can('edit'));
  el.innerHTML='<summary>Documents fournisseurs ('+(Dd?Dd.length:'…')+')</summary>'+(add?'<div class="cfPJAdd"><button type="button" class="cfBtn" data-cfo="lpimp">Importer un PDF (confirmation, facture, livraison)</button></div>':'')
   +(Dd==null?'<p class="cfEmpty">'+(online()?'Indisponible (script CC0 non exécuté ?).':'En ligne seulement.')+'</p>':!Dd.length?'<p class="cfEmpty">Aucun document pour cette commande.</p>':'<ul class="cfPJL">'+Dd.map(function(d){return '<li><button type="button" class="cfLinkB" data-cfdoc-open="'+esc(d.id)+'">'+esc(TDOC[d.type_doc]||d.type_doc)+' n° '+esc(d.numero)+'</button><small>'+esc(frDate(d.date_doc))+'</small><span class="cfSt cfDst-'+esc(d.statut)+'">'+esc(sdoc(d))+'</span></li>';}).join('')+'</ul>');
  /* ouverte d'office quand il y a des documents ou que l'on peut en importer (sinon le bouton d'import serait caché) */
  if(O.docsOpen!==false&&(add||(Dd&&Dd.length)))el.open=true;renderParcours();}
/* ---- fiche d'un document : comparaison avec la commande, validation ---- */
var DV=null;
async function ouvrirDocument(id){if(!online()){toast2('Hors ligne : documents consultables en ligne seulement.',true);return;}var P=canPrix();
  try{var d=(await q(client().from('mgt_cf_documents').select('*').eq('id',id)))[0];if(!d)throw new Error('Document introuvable.');
    var lk=await q(client().from('mgt_cf_document_commandes').select('commande_id').eq('document_id',id)),cids=lk.map(function(x){return x.commande_id;}),L=await DAPI.lignes(id),ids=L.map(function(l){return l.id;});
    var pr=P?await DAPI.prix(ids):[],tot=P?(await DAPI.total(id))[0]:null,LC=await DAPI.lignesCmd(cids),PA=P&&LC.length?await LAPI.prix(LC.map(function(x){return x.id;})):[];
    var pm={},pam={};pr.forEach(function(x){pm[x.ligne_id]=x;});PA.forEach(function(x){pam[x.ligne_id]=x;});
    for(var i=0;i<L.length;i++){var lc=LC.find(function(x){return x.id===L[i].ligne_commande_id;});L[i]._lc=lc||null;L[i]._p=pm[L[i].id]||null;L[i]._pa=lc?pam[lc.id]||null:null;L[i]._lst=lc&&lc.listing_id&&typeof dm!=='undefined'?await dm.listingGetArticle(lc.listing_id).catch(function(){return null;}):await listingDe(L[i].article);}
    DV={d:d,cids:cids,L:L,LC:LC,tot:tot};afficherDocument();}
  catch(e){MGT_DLG.informer('Ouverture impossible : '+frErr(e));}}
function afficherDocument(){var X=DV,d=X.d,P=canPrix(),fo=fourById(d.fournisseur_id),lc=d.lecture||{},val=d.statut==='valide',ed=online()&&!val&&can('edit'),pv=peutValider()&&online();
  D={docv:true,dirty:false};
  var b='<p class="cfImpH"><b>'+esc(TDOC[d.type_doc]||d.type_doc)+' n° '+esc(d.numero)+'</b> — '+esc(fo?fo.nom:'')+' — '+esc(frDate(d.date_doc))+' — commande(s) '+esc(X.cids.map(function(c){var x=cmdDe(c);return x?x.numero:'?';}).join(', '))+(d.ddt_ref?' — DDT '+esc(d.ddt_ref):'')+'<br>Statut : <span class="cfSt cfDst-'+esc(d.statut)+'">'+esc(sdoc(d))+'</span>'+(d.valide_le?' par '+esc(d.valide_par_nom||'')+' le '+esc(frDT(d.valide_le)):'')+' · importé de '+esc(d.fichier_nom||'')+' par '+esc(d.ajoute_par_nom||'')+' ('+esc(lc.methode==='ocr'?'OCR':'texte du PDF')+', '+esc((lc.controles_ok||0)+'/'+(lc.lignes||0))+' lignes contrôlées)</p>';
  if(lc.alertes&&lc.alertes.length)b+='<details class="cfHist"><summary>À vérifier lors de l’import ('+lc.alertes.length+')</summary><ul class="cfHistL">'+lc.alertes.map(function(a){return '<li>'+esc(a)+'</li>';}).join('')+'</ul></details>';
  b+='<div class="cfTblWrap"><table class="cfTable cfLpT"><thead><tr><th class="n">Ind.</th><th>Article</th><th>Description</th><th class="n">Qté doc.</th><th class="n">Qté commande</th>'+(P?'<th class="n">Prix net doc.</th><th class="n">PU.A commande</th><th class="n">Écart</th>':'')+'<th>Livraison</th><th>Commande / ligne</th></tr></thead><tbody>'
   +X.L.map(function(l){var lc2=l._lc,p=l._p,pa=l._pa,c=lc2?cmdDe(lc2.commande_id):null,ec=p&&pa&&p.pu_net!=null&&pa.pu_achat!=null?r3(p.pu_net-pa.pu_achat):null,qd=lc2&&l.qte!=null&&Math.abs(l.qte-lc2.qte)>0.0005;
     return '<tr><td class="n">'+l.indice+'</td><td class="b">'+esc(l.article)+(l.incertain?' <span class="cfWarn">incertain</span>':'')+'<small class="cfSrc'+(l.origine!=='pdf'?' cfSrcM':'')+'">'+(l.origine==='pdf'?'lu dans le PDF':l.origine==='pdf_corrige'?'corrigé à la main':'saisi')+'</small></td><td>'+esc(l.description||'')+'</td><td class="n">'+fQ(l.qte)+'</td><td class="n'+(qd?' cfNeg':'')+'">'+(lc2?fQ(lc2.qte):'—')+'</td>'
      +(P?'<td class="n">'+fN(p&&p.pu_net)+(l._lst&&!l._lst.multiple&&l._lst.prixAchat!=null?'<small class="cfSrc">Listing PA '+fN(l._lst.prixAchat)+(l._lst.dateMaj?' (maj '+esc(frDate(l._lst.dateMaj))+')':'')+'</small>':'')+'</td><td class="n">'+fN(pa&&pa.pu_achat)+'</td><td class="n'+(ec?' cfNeg':'')+'">'+(ec==null?'—':(ec>0?'+':'')+fN(ec))+'</td>':'')
      +'<td>'+esc(l.date_livraison?frDate(l.date_livraison):'')+'</td><td>'+(c?esc(c.numero)+' · l. '+lc2.indice:'<span class="cfWarn">non rapprochée</span>')+'</td></tr>';}).join('')+'</tbody></table></div>';
  if(P&&X.tot)b+='<p class="cfNote">Total du document '+fN(X.tot.total)+' · somme des lignes '+fN(X.tot.somme_lignes)+'.</p>';
  var morg=fo&&/morgan/i.test(fo.nom+' '+(fo.marque_listing||'')),effet=d.type_doc==='confirmation'?'Valider : le prix confirmé (montant ÷ quantité) remplace le PU.A des lignes rapprochées (ancien prix gardé dans l’historique), les dates de livraison sont reprises, et le Listing est mis à jour ('+(fo&&fo.maj_listing==='achat_catalogue'?'prix d’achat et prix catalogue':'prix d’achat')+', réglage du fournisseur '+esc(fo?fo.nom:'')+').'+(morg?(fo.maj_listing==='achat_catalogue'?' Pour MORGAN, les règles de prix du Listing recalculent l’achat (règle Morgan) et la VENTE (catalogue + 25 % pour les pièces) à partir du nouveau prix catalogue.':' Attention : pour MORGAN, le prix d’achat du Listing est calculé à partir du prix catalogue (règles de prix) ; avec le réglage « prix d’achat seul », le Listing ne pourra pas être modifié.'):'')
    :d.type_doc==='livraison'?'Valider : les quantités livrées sont ajoutées aux quantités reçues des lignes rapprochées (une ou plusieurs commandes). Le Listing n’est pas modifié.'
    :d.type_doc==='facture'?'Valider : la facture est marquée contrôlée ; cochez « vaut réception » pour ajouter aussi ses quantités aux quantités reçues.':'Document de commande (déjà intégré à la commande).';
  if(!val&&d.type_doc!=='commande')b+='<p class="cfNote"><b>'+esc(effet)+'</b>'+(pv?'':' — Validation réservée aux rôles Admin et Superviseur.')+'</p>'+(pv&&d.type_doc==='facture'?'<label class="cfChk" for="cfDvRec"><input type="checkbox" id="cfDvRec"'+(d.ddt_ref?' checked':'')+'> Cette facture vaut réception (ajouter ses quantités aux quantités reçues)</label>':'');
  b+='<div class="cfErrMsg" id="cfFormErr" role="alert"></div>';
  var foot=(!val&&pv&&d.type_doc!=='commande'?'<button type="button" class="cfBtn cfPri" data-cfd="dvval">Valider</button><button type="button" class="cfBtn cfDanger" data-cfd="dvrej">Rejeter</button>':'')+(val&&pv?'<button type="button" class="cfBtn" data-cfd="dvrouv">Rouvrir</button>':'')
   +(can('export')?'<button type="button" class="cfBtn" data-cfd="dvxls">Exporter Excel</button>':'')+(!val&&online()&&can('delete')?'<button type="button" class="cfBtn cfDanger" data-cfd="dvdel">Supprimer</button>':'')+'<button type="button" class="cfBtn" data-cfd="close">Fermer</button>';
  openDlg((TDOC[d.type_doc]||'Document')+' n° '+d.numero,b,foot,'[data-cfd="close"]');dlg.classList.add('cfDlgWide');}
async function appliquerReception(map,motif){/* map : ligne_commande_id -> quantité reçue ; renvoie le détail par commande */var parCmd={},trop=[];
  for(var id in map){var l=DV.LC.find(function(x){return x.id===id;});if(!l)continue;var rs=r3(Math.max(0,(+l.qte||0)-(+l.qte_recue||0))),q2=Math.min(map[id],rs);if(map[id]>rs+0.0005)trop.push(l.article+' (reçu '+fQ(map[id])+', reste '+fQ(rs)+')');if(!(q2>0))continue;
    var up=await LAPI.modifier(l.id,l.updated_at,{qte_recue:r3((+l.qte_recue||0)+q2)});if(!up)throw new Error('Ligne '+l.article+' modifiée par un collègue : rouvrez le document.');(parCmd[l.commande_id]=parCmd[l.commande_id]||[]).push(l.article+' × '+fQ(q2));}
  for(var cid in parCmd){var c=cmdDe(cid);await API.journal(cid,c?c.numero:'','RECEPTION',{lignes:parCmd[cid],resume:'Réception ('+motif+') : '+parCmd[cid].join(', ')}).catch(function(){});
    var A=(await LAPI.lignes(cid)).filter(function(l){return (l.type_ligne||'article')==='article';}),tout=A.every(function(l){return (+l.qte_recue||0)>=(+l.qte||0)-0.0005;}),rien=A.every(function(l){return !(+l.qte_recue);}),st=tout?'recue':(rien?null:'recue_partielle');
    if(c&&st&&st!==c.statut&&c.statut!=='annulee'){var u2=await API.modifier(c.id,c.version,{statut:st});if(u2){await API.journal(c.id,c.numero,'STATUT',{de:c.statut,vers:st,resume:'statut : '+stLabel(c.statut)+' → '+stLabel(st)+' (réception '+motif+')'}).catch(function(){});c.statut=st;c.version=u2.version;}}}
  return {parCmd:parCmd,trop:trop};}
async function validerDocument(){var X=DV,d=X.d,err=$('cfFormErr');if(!peutValider()){err.textContent='Validation réservée aux rôles Admin et Superviseur.';return;}if(S.busy)return;
  var fo=fourById(d.fournisseur_id),recFact=d.type_doc==='facture'&&($('cfDvRec')||{}).checked,nonR=X.L.filter(function(l){return l.type_ligne==='article'&&!l._lc;}).length;
  if(!await MGT_DLG.confirmer('Valider '+(TDOC[d.type_doc]||'le document').toLowerCase()+' n° '+d.numero+' ?'+(nonR?'\n'+nonR+' ligne(s) non rapprochée(s) ne seront pas appliquées.':'')))return;
  S.busy=true;var btn=dlg.querySelector('[data-cfd="dvval"]');if(btn){btn.disabled=true;btn.textContent='Validation…';}var bilan=[];
  try{if(d.type_doc==='confirmation'){var majL=0,majC=0,identL=0,regleL=[];
      for(var i=0;i<X.L.length;i++){var l=X.L[i];if(!l._lc||!l._p||l._p.pu_net==null)continue;var old=l._pa&&l._pa.pu_achat!=null?+l._pa.pu_achat:null,nv=+l._p.pu_net,cat=l._p.remise?+l._p.prix:(l._pa?l._pa.prix_catalogue:null);
        await LAPI.setPrix(l._lc.id,nv,cat,l.origine==='pdf_corrige'?'pdf_corrige':'pdf');majC++;
        if(l.date_livraison&&l.date_livraison!==l._lc.date_livraison)await LAPI.modifier(l._lc.id,l._lc.updated_at,{date_livraison:l.date_livraison}).catch(function(){});
        var c=cmdDe(l._lc.commande_id);await API.journal(l._lc.commande_id,c?c.numero:'','PRIX_CONFIRME',{ligne:l._lc.indice,document:d.id,resume:'Ligne '+l._lc.indice+' '+l.article+' : PU.A confirmé par '+d.numero}).catch(function(){});
        /* le détail ancien / nouveau prix reste dans les tables protégées (prix d'achat) ; l'historique visible de tous ne montre aucun prix */
        var a=l._lc.listing_id&&typeof dm!=='undefined'?await dm.listingGetArticle(l._lc.listing_id).catch(function(){return null;}):null;
        if(a){var patch={prixAchat:Math.round(nv*100)/100},avecCat=fo&&fo.maj_listing==='achat_catalogue'&&l._p.remise&&l._p.prix!=null;if(avecCat)patch.prixCatalogue=Math.round(+l._p.prix*100)/100;
          /* écart d'un centime au plus (arrondi des règles de prix) : considéré déjà à jour */
          var deja=Math.abs((+a.prixAchat||0)-patch.prixAchat)<=0.011&&(!avecCat||Math.abs((+a.prixCatalogue||0)-patch.prixCatalogue)<=0.011);
          if(deja){identL++;}else{var a2=await dm.listingUpdateArticle(a.id,patch,{dateEffet:d.date_doc||iso(),source:'CONFIRMATION',note:'Confirmation '+(fo?fo.nom+' ':'')+d.numero+' validée par '+me()+(old!=null?' (PU.A commande précédent '+fN(old)+')':'')});
            /* règles de prix du Listing (V4.6.9V2, Morgan : achat calculé depuis le catalogue) : si le prix d'achat est recalculé, la mise à jour seule du prix d'achat est sans effet */
            if(Math.abs((+a2.prixAchat||0)-patch.prixAchat)>0.011&&!avecCat)regleL.push(l.article);else majL++;}}}
      bilan.push(majC+' prix de commande mis à jour, '+majL+' article(s) du Listing mis à jour'+(identL?', '+identL+' déjà à jour':'')+(regleL.length?' ; Listing NON modifié pour '+regleL.length+' article(s) ('+regleL.slice(0,5).join(', ')+') : leur prix d’achat est calculé à partir du prix catalogue (règles de prix du Listing) — choisissez « prix d’achat et prix catalogue » dans la fiche du fournisseur pour qu’une confirmation mette le Listing à jour':''));}
    if(d.type_doc==='livraison'||recFact){var map={};X.L.forEach(function(l){if(l._lc&&l.qte>0)map[l._lc.id]=(map[l._lc.id]||0)+(+l.qte);});var r=await appliquerReception(map,(TDOC[d.type_doc]||'')+' '+d.numero+(d.ddt_ref?' / DDT '+d.ddt_ref:''));
      bilan.push('réception enregistrée sur '+Object.keys(r.parCmd).length+' commande(s)');if(r.trop.length)bilan.push('quantités limitées au reste à recevoir : '+r.trop.join(', '));}
    var up=await DAPI.modifier(d.id,d.version,{statut:'valide',valide_par:(window.CRM_USER&&window.CRM_USER.user_id)||null,valide_par_nom:me(),valide_le:new Date().toISOString()});
    if(!up)throw new Error('Le document a été modifié entre-temps (ou droit insuffisant) : rouvrez-le.');
    for(var k=0;k<X.cids.length;k++){var c2=cmdDe(X.cids[k]);await API.journal(X.cids[k],c2?c2.numero:'','DOCUMENT_VALIDE',{document:d.id,resume:(TDOC[d.type_doc]||'')+' n° '+d.numero+' validé(e) : '+bilan.join(' ; ')}).catch(function(){});}
    closeDlg();dlg.classList.remove('cfDlgWide');toast2((TDOC[d.type_doc]||'Document')+' n° '+d.numero+' validé : '+bilan.join(' ; ')+'.');await charger();if(O){await chargerFiche();chargerDocsFiche();}DOCS.data=null;if(V2view()==='docs')chargerDocs();}
  catch(e){err.textContent=frErr(e);}finally{S.busy=false;if(btn&&document.contains(btn)){btn.disabled=false;btn.textContent='Valider';}}}
async function statutDocument(nv,question){var d=DV.d;if(!await MGT_DLG.confirmer(question))return;try{var up=await DAPI.modifier(d.id,d.version,nv==='supprime'?{deleted_at:new Date().toISOString(),deleted_by:(window.CRM_USER&&window.CRM_USER.user_id)||null}:{statut:nv});if(!up)throw new Error('Droit insuffisant ou document modifié entre-temps.');
    for(var k=0;k<DV.cids.length;k++){var c=cmdDe(DV.cids[k]);await API.journal(DV.cids[k],c?c.numero:'','DOCUMENT_'+(nv==='supprime'?'SUPPRIME':nv==='rejete'?'REJETE':'ROUVERT'),{document:d.id,resume:(TDOC[d.type_doc]||'')+' n° '+d.numero+(nv==='supprime'?' supprimé':nv==='rejete'?' rejeté':' rouvert')}).catch(function(){});}
    closeDlg();dlg.classList.remove('cfDlgWide');DOCS.data=null;if(O)chargerDocsFiche();if(V2view()==='docs')chargerDocs();}catch(e){var er=$('cfFormErr');if(er)er.textContent=frErr(e);}}
function exporterDocument(){var X=DV,d=X.d,P=canPrix(),fo=fourById(d.fournisseur_id),rows=[];if(!can('export'))return;
  rows.push({c:[(P?'DOCUMENT INTERNE — ':'')+(TDOC[d.type_doc]||'')+' n° '+d.numero+' — '+(fo?fo.nom:'')+' — '+frDate(d.date_doc)+' — '+sdoc(d)],s:P?6:3});rows.push({c:['Commande(s) : '+X.cids.map(function(c){var x=cmdDe(c);return x?x.numero:'';}).join(', ')+(d.ddt_ref?' · DDT '+d.ddt_ref:'')+' · exporté le '+frDT(new Date().toISOString())+' par '+me()]});
  rows.push({c:['Ind.','Article','Description','Qté document','Qté commande'].concat(P?['Prix','Remise %','Montant','Prix net','PU.A commande']:[]).concat(['Livraison','Commande','Origine']),s:1});
  X.L.forEach(function(l){var c=l._lc?cmdDe(l._lc.commande_id):null;rows.push({c:[l.indice,l.article,l.description||'',l.qte==null?null:+l.qte,l._lc?+l._lc.qte:null].concat(P?[l._p?+l._p.prix:null,l._p&&l._p.remise!=null?+l._p.remise:null,l._p?+l._p.montant:null,l._p&&l._p.pu_net!=null?+l._p.pu_net:null,l._pa?+l._pa.pu_achat:null]:[]).concat([l.date_livraison?frDate(l.date_livraison):'',c?c.numero+' l.'+l._lc.indice:'',l.origine==='pdf'?'lu dans le PDF':l.origine==='pdf_corrige'?'corrigé à la main':'saisi'])});});
  var nom=(P?'INTERNE_':'')+(d.type_doc)+'_'+String(d.numero).replace(/[\\\/:*?"<>|]+/g,'-')+'_'+(fo?fo.nom:'')+'.xlsx';telecharger(xlsx(String(d.numero).slice(0,28),rows,P?[6,16,34,11,12,11,9,12,12,12,12,20,16]:[6,16,34,11,12,12,20,16],3),nom);return nom;}
/* onglet « Documents » */
(function(){var tabs=mod.querySelector('.cfTabs');if(!tabs)return;var b=document.createElement('button');b.type='button';b.setAttribute('role','tab');b.className='cfTab';b.id='cfTab-docs';b.setAttribute('data-cf-view','docs');b.setAttribute('aria-selected','false');b.textContent='Documents';tabs.appendChild(b);
  var el=document.createElement('div');el.id='cfDocs';el.className='cfVue';el.hidden=true;vue.parentNode.insertBefore(el,vue.nextSibling);})();
$('cfDocs').addEventListener('click',function(e){var b=e.target.closest('[data-cfdoc],[data-cfdoc-open]');if(!b)return;if(b.hasAttribute('data-cfdoc-open')){ouvrirDocument(b.getAttribute('data-cfdoc-open'));return;}var a=b.getAttribute('data-cfdoc');if(a==='imp')choisirPdf(null);if(a==='reload'){DOCS.data=null;charger().then(chargerDocs);}});
$('cfDocs').addEventListener('change',function(e){var t=e.target.closest('[data-cfdoc-f]');if(!t)return;DOCS.f[t.getAttribute('data-cfdoc-f')]=t.value;renderDocs();});
ord.addEventListener('click',function(e){var b=e.target.closest('[data-cfdoc-open],[data-cfo="lpimp"]');if(!b||!O)return;if(b.hasAttribute('data-cfdoc-open'))ouvrirDocument(b.getAttribute('data-cfdoc-open'));else choisirPdf(O.c);});
ord.addEventListener('toggle',function(e){if(e.target&&e.target.id==='cfDocsF'&&O)O.docsOpen=e.target.open;},true);
dlg.addEventListener('input',function(e){if(majDocF(e))e.stopPropagation();},true);
dlg.addEventListener('change',function(e){if(majDocF(e))e.stopPropagation();},true);
dlg.addEventListener('click',function(e){var b=e.target.closest('[data-cflp-rm],[data-cfd="lpsave"],[data-cfd="dvval"],[data-cfd="dvrej"],[data-cfd="dvrouv"],[data-cfd="dvxls"],[data-cfd="dvdel"]');if(!b)return;e.stopPropagation();
  if(b.hasAttribute('data-cflp-rm')){var id=b.getAttribute('data-cflp-rm');DOCF.cmds=DOCF.cmds.filter(function(x){return x!==id;});DOCF.lignes.forEach(function(l){if(l.commande===id)l.commande=DOCF.cmds[0]||'';});rapprocher().then(afficherDocForm);return;}
  var a=b.getAttribute('data-cfd');if(a==='lpsave')enregistrerDoc();if(a==='dvval')validerDocument();if(a==='dvrej')statutDocument('rejete','Rejeter ce document ? Il restera dans le CRM, marqué « Rejeté ».');if(a==='dvrouv')statutDocument('a_valider','Rouvrir ce document validé ? (les effets déjà appliqués à la commande et au Listing ne sont pas annulés)');
  if(a==='dvxls')exporterDocument();if(a==='dvdel')statutDocument('supprime','Supprimer ce document ? Il sera masqué ; vous pourrez réimporter le PDF.');},true);

/* =================== CF10 : TROIS FENÊTRES (① Commandes · ② Confirmations d'ordre · ③ Livraisons / Factures) ===================
   Même logique dans chaque fenêtre : actions → filtres → liste → fiche (Valider / Rejeter pour Admin et Superviseur).
   ① reprend les onglets Commandes / Stock par article / Par client ; ② et ③ reprennent la liste des documents, filtrée par famille.
   Aucune donnée, règle ni droit ne change : seule la présentation est réorganisée. */
var FEN={f:'cmd'};
var FENS=[['cmd','① Commandes','commandes fournisseurs'],['conf','② Confirmations d’ordre','confirmations des fournisseurs'],['liv','③ Livraisons / Factures','factures et bons de livraison']];
var FENT={cmd:'① Commandes',conf:'② Confirmations d’ordre',liv:'③ Livraisons / Factures'};
function famDe(t){return t==='confirmation'?'conf':(t==='facture'||t==='livraison')?'liv':'cmd';}
function typesFen(){return FEN.f==='conf'?['confirmation']:FEN.f==='liv'?['facture','livraison']:Object.keys(TDOC);}
(function(){var tabs=mod.querySelector('.cfTabs');var bar=document.createElement('div');bar.className='cfWins';bar.setAttribute('role','tablist');bar.setAttribute('aria-label','Fenêtres du module');
  bar.innerHTML=FENS.map(function(w,i){return '<button type="button" role="tab" class="cfWin" id="cfWin-'+w[0]+'" data-cf-fen="'+w[0]+'" aria-selected="'+(i===0)+'"><span class="cfWinN" data-cf-fenn="'+w[0]+'" hidden></span><b>'+esc(w[1])+'</b><small>'+esc(w[2])+'</small></button>';}).join('');
  if(tabs)tabs.parentNode.insertBefore(bar,tabs);else{var fl=$('cfFilters');fl.parentNode.insertBefore(bar,fl);}
  var td=$('cfTab-docs');if(td)td.hidden=true;})();
function setFen(f){if(!FENT[f])f='cmd';if(FEN.f==='cmd'&&V.view!=='docs')FEN.v1=V.view;FEN.f=f;[].forEach.call(mod.querySelectorAll('[data-cf-fen]'),function(b){b.setAttribute('aria-selected',String(b.getAttribute('data-cf-fen')===f));});
  var tabs=mod.querySelector('.cfTabs');if(tabs)tabs.hidden=f!=='cmd';
  if(f==='cmd'){setVue(V.view==='docs'?(FEN.v1||'cmds'):V.view);}else{DOCS.f.type='';setVue('docs');}
  render();}
/* compteurs « à valider » et colonne « Suivi » : documents et liens chargés avec la liste (silencieux si CC0 absent ou hors ligne) */
async function chargerDocsCompteurs(){if(!online())return;try{var r=await Promise.all([DAPI.docs(),DAPI.liens()]);DOCS.data={docs:r[0],liens:r[1]};DOCS.err=false;}catch(e){DOCS.err=true;return;}
  majCompteurs();render();if(V.view==='docs'&&!$('cfDocs').hidden)renderDocs();}
function majCompteurs(){var n={conf:0,liv:0},docs=DOCS.data?DOCS.data.docs:[];docs.forEach(function(d){var f=famDe(d.type_doc);if(d.statut==='a_valider'&&n[f]!=null)n[f]++;});
  ['conf','liv'].forEach(function(f){var el=mod.querySelector('[data-cf-fenn="'+f+'"]');if(!el)return;el.hidden=!n[f];el.textContent=n[f]+' à valider';
    var b=$('cfWin-'+f);if(b)b.setAttribute('aria-label',FENT[f]+(n[f]?' — '+n[f]+' document(s) à valider':''));});}
function suiviDe(c){if(!DOCS.data)return '';var ids={};DOCS.data.liens.forEach(function(x){if(x.commande_id===c.id)ids[x.document_id]=1;});
  var D2=DOCS.data.docs.filter(function(d){return ids[d.id]&&d.type_doc!=='commande';});
  var conf=D2.filter(function(d){return famDe(d.type_doc)==='conf';}),liv=D2.filter(function(d){return famDe(d.type_doc)==='liv';});
  var chip=function(d){var s=d.statut==='valide'?' ✓':d.statut==='rejete'?' ✕':d.statut==='a_valider'?' · à valider':'';return '<span class="cfSv cfDst-'+esc(d.statut)+'" title="'+esc((TDOC[d.type_doc]||d.type_doc)+' — '+sdoc(d))+'">'+esc(d.numero+s)+'</span>';};
  var attente=function(t){return '<span class="cfSv cfSvW">'+t+' en attente</span>';};
  if(c.statut==='brouillon'&&!D2.length)return '';
  return (conf.length?conf.map(chip).join(''):attente('confirmation'))+(liv.length?liv.map(chip).join(''):(conf.length?attente('livraison / facture'):''));}
/* fiche commande : parcours Commande → Confirmation → Livraison / Facture */
function renderParcours(){var el=ord.querySelector('#cfParcours');if(!el||!O)return;var Dd=O.docs,c=O.c;
  var step=function(n,titre,docs,vide){var cls=!docs?'':docs.some(function(d){return d.statut==='a_valider';})?' cfFlAv':docs.some(function(d){return d.statut==='valide';})?' cfFlOk':'';
    return '<div class="cfFlStep'+cls+'"><b>'+n+' '+esc(titre)+'</b>'+(docs==null?'<small>…</small>':!docs.length?'<small>'+esc(vide)+'</small>':docs.map(function(d){return '<button type="button" class="cfLinkB cfLinkS" data-cfdoc-open="'+esc(d.id)+'">'+esc(d.numero)+'</button><small>'+esc(sdoc(d))+'</small>';}).join(''))+'</div>';};
  var conf=Dd&&Dd.filter(function(d){return famDe(d.type_doc)==='conf';}),liv=Dd&&Dd.filter(function(d){return famDe(d.type_doc)==='liv';});
  el.innerHTML='<div class="cfFlStep cfFlOk"><b>① Commande</b><small>'+esc(stLabel(c.statut))+' · '+esc(frDate(c.date_commande))+'</small></div><span class="cfFlA" aria-hidden="true">→</span>'
    +step('②','Confirmation',Dd==null?null:conf,'en attente')+'<span class="cfFlA" aria-hidden="true">→</span>'+step('③','Livraison / Facture',Dd==null?null:liv,'en attente');
  el.hidden=Dd===null&&!online();}
/* import depuis une fenêtre : le type reconnu décide de la fenêtre où le document est rangé ; avertissement s'il diffère */
var _afficherDocForm=afficherDocForm;
afficherDocForm=function(){_afficherDocForm.apply(this,arguments);var F=DOCF;if(!F||FEN.f==='cmd'||!F.res||!F.res.type)return;var fd=famDe(F.type);if(fd===FEN.f)return;
  var b=$('cfDlgB');if(!b||b.querySelector('.cfFenAv'))return;var p=document.createElement('div');p.className='cfBanner cfFenAv';p.setAttribute('role','status');
  p.textContent='Ce PDF a été reconnu comme « '+(TDOC[F.type]||F.type)+' » : il sera rangé dans la fenêtre '+(FENT[fd]||'① Commandes')+' (et non dans '+FENT[FEN.f]+'). Si le type est mal reconnu, changez-le ci-dessous. Rien n’est enregistré avant votre clic sur « '+(F.type==='commande'?'Créer la commande':'Enregistrer')+' ».';
  b.insertBefore(p,b.firstChild);};
mod.addEventListener('click',function(e){var b=e.target.closest('[data-cf-fen]');if(!b)return;setFen(b.getAttribute('data-cf-fen'));});
mod.addEventListener('keydown',function(e){var b=e.target.closest('[data-cf-fen]');if(!b||(e.key!=='ArrowRight'&&e.key!=='ArrowLeft'))return;var L=[].slice.call(mod.querySelectorAll('[data-cf-fen]')),i=L.indexOf(b),n=L[(i+(e.key==='ArrowRight'?1:L.length-1))%L.length];n.focus();n.click();e.preventDefault();});
function fenAutre(){return !!(FEN&&FEN.f!=='cmd');}

/* =================== 7) ÉVÉNEMENTS =================== */
mod.addEventListener('click',function(e){var b=e.target.closest('[data-cf],[data-cf-open],[data-cf-del]');if(!b)return;
  if(b.hasAttribute('data-cf-open')){var c=S.cmds.find(function(x){return x.id===b.getAttribute('data-cf-open');});if(c)ouvrirFiche(c);return;}
  if(b.hasAttribute('data-cf-del')){supprimer(S.cmds.find(function(x){return x.id===b.getAttribute('data-cf-del');}));return;}
  var a=b.getAttribute('data-cf');if(a==='close')fermer();if(a==='new')ouvrirCommande(null);if(a==='imp')ouvrirImport(null);if(a==='reload')charger();if(a==='fours')ouvrirFours();
  if(a==='clearf'){S.f={four:'',statut:'',du:'',au:'',q:''};$('cfFilters').removeAttribute('data-k');render();try{mod.querySelector('[data-cf-f="four"]').focus();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(325,e)}}});
mod.addEventListener('input',function(e){var t=e.target.closest('[data-cf-f]');if(!t)return;S.f[t.getAttribute('data-cf-f')]=t.value;render();});
mod.addEventListener('change',function(e){var t=e.target.closest('[data-cf-f]');if(!t)return;S.f[t.getAttribute('data-cf-f')]=t.value;render();});
dlg.addEventListener('click',function(e){if(e.target===dlg){closeDlg();return;}var b=e.target.closest('[data-cfd],[data-cfd-fedit],[data-cfd-ftog],[data-cfd-adel]');if(!b)return;
  if(b.hasAttribute('data-cfd-fedit')){ouvrirFour(fourById(b.getAttribute('data-cfd-fedit')));return;}if(b.hasAttribute('data-cfd-ftog')){basculerFour(b.getAttribute('data-cfd-ftog'));return;}
  if(b.hasAttribute('data-cfd-adel')){supprimerAff(b.getAttribute('data-cfd-adel'));return;}
  var a=b.getAttribute('data-cfd');if(a==='close')closeDlg();if(a==='save')enregistrer();if(a==='lsave')enregistrerLigne();if(a==='aadd')ajouterAff();if(a==='impgo')lancerImport();if(a==='expi'){exporterFiche(true);closeDlg();}if(a==='exps'){exporterFiche(false);closeDlg();}if(a==='rsave')enregistrerReception();if(a==='rall'){[].forEach.call(dlg.querySelectorAll('[data-cfr-in]'),function(i){i.value=inV(+i.getAttribute('data-max'));});if(D)D.dirty=true;}if(a==='rnone'){[].forEach.call(dlg.querySelectorAll('[data-cfr-in]'),function(i){i.value='';});}if(a==='fnew')ouvrirFour(null);if(a==='fsave')enregistrerFour();if(a==='fback'){D.dirty=false;ouvrirFours();}});
dlg.addEventListener('input',function(){if(D)D.dirty=true;});
dlg.addEventListener('keydown',function(e){
  if(e.key==='Enter'&&e.target.tagName==='INPUT'&&e.target.type!=='checkbox'&&D&&!D.fours){e.preventDefault();
    if(D.aff){if(!D.ro)ajouterAff();return;}
    if(D.imp||D.exp||D.docf||D.docv||D.lecture)return;
    if(D.rec){if(!D.ro)enregistrerReception();return;}
    if(D.ligne){var r=$('cfLRes'),o=r&&!r.hidden&&r.querySelector('[data-cfl-pick]');if(e.target.id==='cfLArt'&&o){choisirArticle(o.getAttribute('data-cfl-pick'));return;}if(!D.ro)enregistrerLigne();return;}
    if(D.four!==undefined)enregistrerFour();else enregistrer();}
  if(e.key==='Tab'){var f=[].slice.call(dlg.querySelectorAll('button,input,select,textarea,summary')).filter(function(x){return x.offsetParent!==null&&!x.disabled;});if(!f.length)return;var a=f[0],z=f[f.length-1];if(e.shiftKey&&document.activeElement===a){e.preventDefault();z.focus();}else if(!e.shiftKey&&document.activeElement===z){e.preventDefault();a.focus();}}},true);
document.addEventListener('keydown',function(e){if(e.key!=='Escape'||e.defaultPrevented)return;
  if(!dlg.hidden){e.preventDefault();e.stopPropagation();var lr=$('cfLRes');if(lr&&!lr.hidden){lr.hidden=true;return;}closeDlg();return;}
  if(!ord.hidden){e.preventDefault();e.stopPropagation();fermerFiche();return;}
  if(!mod.hidden){var o=document.querySelector('.ofpModal:not([hidden]),.dpvModal:not([hidden]),.ostModal:not([hidden])');if(o)return;e.preventDefault();e.stopPropagation();fermer();}},true);
/* le bouton Enregistrer est désactivé pendant l'envoi : le focus est ramené dans la fiche */
function keepFocus(){if(!dlg.hidden&&!dlg.contains(document.activeElement)){var f=dlg.querySelector('#cfFormErr:not(:empty)')?dlg.querySelector('input:not([readonly]),select:not([disabled])'):null;try{(f||dlg.querySelector('[data-cfd="close"]')).focus();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(326,e)}}}
window.addEventListener('online',function(){if(!mod.hidden)charger();if(O)chargerFiche();});window.addEventListener('offline',function(){if(!mod.hidden){S.offline=true;render();}if(O){O.offline=true;renderOrd();}});

/* =================== 8) OUVERTURE / TUILE D'ACCUEIL =================== */
var homeLast=null;
function ouvrir(){if(!can('view')){toast2('Accès refusé : le module « Commandes fournisseurs » n’est pas autorisé pour votre profil.',true);return;}
  homeLast=document.activeElement;mod.hidden=false;document.body.classList.add('cfOpen');render();charger();setTimeout(function(){try{var n=mod.querySelector('[data-cf="new"]');(n&&!n.hidden&&!n.disabled?n:mod.querySelector('[data-cf="close"]')).focus();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(327,e)}},50);}
function fermer(){if(mod.hidden)return;if(O){ord.hidden=true;O=null;document.body.classList.remove('cfOrdOpen');}mod.hidden=true;document.body.classList.remove('cfOpen');if(homeLast&&homeLast.focus&&document.contains(homeLast))try{homeLast.focus();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(328,e)}}
var IC='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7h11v9H3z"/><path d="M14 10h4l3 3v3h-7"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/><path d="M5.5 10.5h5"/></svg>';
function tuile(){document.querySelectorAll('.mgtHomeGrid').forEach(function(g){var t=g.querySelector('[data-cf-home]');
  if(!t){t=document.createElement('button');t.type='button';t.className='mgtHomeCard cfHomeCard';t.setAttribute('data-cf-home','1');t.setAttribute('aria-label','Ouvrir Commandes fournisseurs');t.title='Commandes fournisseurs : liste, création, suivi';
    t.innerHTML='<span class="mgtHomeIcon">'+IC+'</span><span class="mgtHomeLabel">Commandes fournisseurs</span>';
    var lst=g.querySelector('[data-home-module="stock"]');if(lst&&lst.parentNode===g)g.insertBefore(t,lst.nextSibling);else g.appendChild(t);}
  t.hidden=!can('view');});}
document.addEventListener('click',function(e){var t=e.target.closest&&e.target.closest('[data-cf-home]');if(!t)return;e.preventDefault();e.stopPropagation();ouvrir();},true);
(function(){var tm=null;new MutationObserver(function(){clearTimeout(tm);tm=setTimeout(function(){try{tuile();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(329,e)}},80);}).observe(document.body,{childList:true,subtree:true});})();
document.addEventListener('mgt-crm-user-ready',function(){try{tuile();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(330,e)}});
try{tuile();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(331,e)}

window.MGT_CF={version:VERSION,ouvrir:ouvrir,fermer:fermer,charger:charger,nextNumero:nextNumero,state:function(){return S;},api:API,cache:CACHE,
  ouvrirAff:function(lid){ouvrirAff(lid);},importerFichier:importerFichier,fen:function(){return FEN.f;},setFen:function(f){setFen(f);},importerPdf:function(f,c){return importerPdf(f,c);},docForm:function(){return DOCF;},docVue:function(){return DV;},docs:function(){return DOCS;},ouvrirDocument:function(id){return ouvrirDocument(id);},vue:function(v){setVue(v);},vueData:function(){return V;},exporterVue:function(){return exporterVue();},ajouterPJ:function(f){return ajouterPJ(f);},pieces:function(){return O&&O.pieces;},lireXlsx:lireXlsx,exporter:function(i){return exporterFiche(i);},
  ouvrirFiche:function(id){var c=S.cmds.find(function(x){return x.id===id||x.numero===id;});if(c)ouvrirFiche(c);},fiche:function(){return O;},totaux:function(){return O&&O.loaded?totaux():null;},lapi:LAPI};
})();
