/* =====================================================================
   MGT CRM V4.7.1_A3 — PRIX D'ACHAT PROTÉGÉS
   - Le fichier ne contient plus de prix d'achat, remises, formules d'achat ni règles de prix :
     ils sont dans Supabase (tables mgt_lp_prix, mgt_lp_historique, mgt_lp_regles), lisibles
     seulement avec le droit « Commandes – prix : voir » (règles RLS côté serveur).
   - Personne autorisée : prix chargés depuis Supabase à la connexion et fusionnés dans le Listing
     de l'appareil (copie hors ligne, option dans Paramètres) ; chaque modification de prix est
     envoyée à Supabase avec une entrée d'historique datée.
   - Personne sans le droit : aucun prix d'achat, remise ni marge à l'écran ; la copie locale est
     effacée APRÈS vérification que la base centrale est en place (mgt_lp_etat) et après dépôt
     des prix modifiés à la main sur l'appareil (mgt_lp_deposer : écrire sans lire).
   - Première mise en place : envoi des prix de l'appareil de référence, après aperçu et accord.
   - Lecture / écriture du Listing : uniquement par les fonctions dm.listing* (DataManager).
   ===================================================================== */
(function(){
'use strict';
var VERSION='V4.7.1_A3';
if(typeof dm==='undefined'||typeof dm.listingGetAll!=='function'||typeof dm.listingRemplacerA3!=='function'){console.error('[A3] Listing introuvable');return;}
var K_COPIE='mgt_a3_copie', K_REGLES='mgt_a3_regles', K_ATTENTE='mgt_a3_attente', K_SYNC='mgt_a3_sync';
var AUTO=['IMPORT_EXCEL','STANDARDISATION','REGLE_MORGAN','SUPABASE','MISE_EN_PLACE'];
var EXCEL_SURS=['fichier','feuille','ligne','referenceBrute','designationBrute','dateBrute','sha256'];
var ANO_TXT={REMISE_NON_UTILISEE:'Remise indiquée mais non utilisée par la formule Excel (détail réservé aux personnes autorisées).',
  LIEN_EXTERNE_ROMPU:'Prix d’achat calculé dans Excel par un lien vers un autre classeur non disponible : à saisir (détail réservé aux personnes autorisées).',
  REGLE_INCREMENTEE:'Libellé de règle probablement incrémenté par recopie Excel (détail réservé aux personnes autorisées).'};
var S={etat:'inconnu',peutModifier:false,central:null,derniere:null,occupe:false,erreur:null,chargement:null,purge:null,depot:null};

function $(id){return document.getElementById(id);}
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(m){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m];});}
function num(v){if(v==null||v==='')return null;var n=typeof v==='number'?v:Number(String(v).replace(/\s/g,'').replace(',','.'));return Number.isFinite(n)?n:null;}
function clone(o){return o==null?o:JSON.parse(JSON.stringify(o));}
function nowIso(){return new Date().toISOString();}
function lsGet(k,d){try{var v=localStorage.getItem(k);return v==null?d:JSON.parse(v);}catch(e){return d;}}
function lsSet(k,v){try{if(v==null)localStorage.removeItem(k);else localStorage.setItem(k,JSON.stringify(v));}catch(e){globalThis.__mgtC&&globalThis.__mgtC(440,e)}}
function say(t){try{if(typeof toast==='function')toast(t);}catch(e){globalThis.__mgtC&&globalThis.__mgtC(441,e)}}
function client(){try{return (typeof SyncManager!=='undefined'&&SyncManager&&(SyncManager._client||SyncManager._clientV2))||null;}catch(e){return null;}}
function frDate(s){try{return new Date(s).toLocaleString('fr-FR',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});}catch(e){return String(s||'');}}
function copieActive(){return lsGet(K_COPIE,true)!==false;}

/* ---------- droit : décidé seulement quand le compte est connu ; en attendant, rien n'est affiché ---------- */
function droit(){
  var u=window.CRM_USER; if(!u) return null;
  try{ if(u.is_super) return true; var p=u.permissions&&u.permissions['commandes-prix']; return !!(p&&p.view); }catch(e){ return false; }
}
function droitModifier(){
  var u=window.CRM_USER; if(!u) return false;
  try{ if(u.is_super) return true; var p=u.permissions&&u.permissions.commandes; return !!(droit()&&p&&p.edit); }catch(e){ return false; }
}
function marquer(){
  var e=S.etat==='oui'?'oui':'non';
  document.documentElement.setAttribute('data-mgt-pa',e);
  window.MGT_A3_PA=(e==='oui');
  syncMarges();
}
/* choix « Avec marges (interne) » de la liste des offres : suit le droit dès qu'il change (même règle que le module Offres) */
function syncMarges(){
  try{ var s=document.getElementById('oevMode'), o=s&&s.querySelector('option[value="int"]'); if(!o) return;
    var ok=window.MGT_A3_PA===true&&(typeof window.CRM_CAN!=='function'||window.CRM_CAN('offres','export'));
    o.disabled=!ok; if(!ok&&s.value==='int'){ s.value='ext'; s.dispatchEvent(new Event('change',{bubbles:true})); } }catch(x){globalThis.__mgtC&&globalThis.__mgtC(442,x)}
}

/* ---------- règles de prix (Morgan + Listing) : seulement pour les personnes autorisées ---------- */
var MORGAN_LIB={MACHINES:'Machines',PIECES:'Pièces',LOGICIELS:'Logiciels'};
function pctTxt(p){return (p<0?'− ':'+ ')+Math.abs(p).toLocaleString('fr-FR')+' %';}
function appliquerRegles(R){
  var std=window.MGT_LISTING_STD&&MGT_LISTING_STD.morgan&&MGT_LISTING_STD.morgan.rules; if(!std) return;
  Object.keys(MORGAN_LIB).forEach(function(k){
    var r=std[k]; if(!r) return; var m=R&&R.morgan&&R.morgan[k];
    var va=m&&num(m.achat_pct_catalogue), vv=m&&num(m.vente_pct_catalogue);
    if(R&&va!=null){ r.achat=Math.round((1+va/100)*10000)/10000; }
    /* GTM : pas de base centrale séparée, la valeur d'achat d'origine est gardée (l'affichage reste masqué sans le droit) */
    var vente=vv==null?(r.vente===1?'vente = catalogue':'vente = catalogue '+pctTxt(Math.round((r.vente-1)*100))):(vv===0?'vente = catalogue':'vente = catalogue '+pctTxt(vv));
    r.txt=(r.achat!=null?'achat = catalogue '+pctTxt(Math.round((r.achat-1)*100))+' ; ':'')+vente;
  });
}
function reglesListing(){var R=lsGet(K_REGLES,null);return R&&S.etat==='oui'?R:null;}
function completerRegles(list,defautSeul){
  var R=reglesListing(); if(!R) return list;
  var src=defautSeul?Object.assign({},R.listing_defaut||{}):Object.assign({},R.listing_defaut||{},R.listing_regles||{});
  return (list||[]).map(function(r){
    if(!r||!r.achat||r.achat.valeur!=null) return r;
    var v=src[r.id]; if(!v||num(v.achat_valeur)==null) return r;
    var o=clone(r); o.achat.valeur=num(v.achat_valeur); if(v.achat_mode) o.achat.mode=v.achat_mode;
    if(o.vente&&o.vente.valeur==null&&num(v.vente_valeur)!=null){o.vente.valeur=num(v.vente_valeur); if(v.vente_mode) o.vente.mode=v.vente_mode;}
    return o;
  });
}
function reglesPourEnvoi(list){
  var o={}; (list||[]).forEach(function(r){ if(r&&r.id&&r.achat&&num(r.achat.valeur)!=null&&String(r.groupe||'').toUpperCase()!=='MORGAN') o[r.id]={achat_mode:r.achat.mode,achat_valeur:num(r.achat.valeur),vente_mode:r.vente&&r.vente.mode,vente_valeur:r.vente&&num(r.vente.valeur),label:r.label,groupe:r.groupe,categories:r.categories,actif:r.actif!==false}; });
  return o;
}

/* ---------- nettoyage d'un article (appareil sans le droit) ---------- */
function sensible(a){
  if(!a) return false;
  if(a.prixAchat!=null||a.remise!=null) return true;
  var ex=a.excel||{}; if(ex.formuleAchat||ex.formuleVente||ex.regleCalcul||ex.remiseFormule!=null) return true;
  if((a.anomalies||[]).some(function(x){return ANO_TXT[x.code]&&x.detail!==ANO_TXT[x.code];})) return true;
  if((a.historiquePrix||[]).some(function(h){return h&&(h.prixAchat!=null||h.remise!=null||h.precedent||noteSensible(h.note)||(h.source==='IMPORT_EXCEL'&&h.prixVente!=null&&h.prixVente!==a.prixCatalogue&&h.prixVente!==a.prixVente));})) return true;
  if((a.journal||[]).some(function(j){return j&&(champsPrix(j.champs)||noteSensible(j.note));})) return true;
  return false;
}
var CH_PRIX=['prixAchat','remise','prixVente'];
function champsPrix(c){return !!c&&Object.keys(c).some(function(k){return CH_PRIX.indexOf(k)>=0;});}
function noteSensible(n){return !!n&&/achat|remise|prix de vente calcul|catalogue [−-]/i.test(String(n));}
function nettoyer(a){
  var o=clone(a);
  o.prixAchat=null; o.remise=null;
  if(o.excel){var ex={}; EXCEL_SURS.forEach(function(k){if(o.excel[k]!==undefined)ex[k]=o.excel[k];}); o.excel=ex;}
  o.anomalies=(o.anomalies||[]).map(function(x){return ANO_TXT[x.code]?Object.assign({},x,{detail:ANO_TXT[x.code]}):x;});
  o.historiquePrix=(o.historiquePrix||[]).map(function(h){
    var v=h.prixVente; if(h.source==='IMPORT_EXCEL'&&v!=null&&v!==o.prixCatalogue&&v!==o.prixVente) v=null;
    var k={id:h.id,dateChangement:h.dateChangement,dateEffet:h.dateEffet,dateEffetPrecision:h.dateEffetPrecision,prixCatalogue:h.prixCatalogue,prixVente:v,devise:h.devise,source:h.source,user:h.user};
    if(h.note&&!noteSensible(h.note)) k.note=h.note; return k;
  });
  o.journal=(o.journal||[]).map(function(j){var k={ts:j.ts,user:j.user,action:j.action,detail:j.detail};
    if(j.champs){var c={};Object.keys(j.champs).forEach(function(f){if(CH_PRIX.indexOf(f)<0)c[f]=j.champs[f];});if(Object.keys(c).length)k.champs=c;}
    if(j.note&&!noteSensible(j.note))k.note=j.note; return k;});
  o._updated_at=nowIso(); o._a3_nettoye=VERSION;
  return o;
}
async function tousArticles(){
  var a=await dm.listingGetAll({raw:true}), d=await dm.listingGetAll({raw:true,deleted:true});
  return a.concat(d);
}

/* ---------- conversions Supabase <-> Listing ---------- */
function ligneHisto(a,h){
  return {local_id:String(h.id),article_id:a.id,date_changement:h.dateChangement||null,date_effet:h.dateEffet==null?null:String(h.dateEffet),
    prix_achat:num(h.prixAchat),remise:num(h.remise),prix_catalogue:num(h.prixCatalogue),prix_vente:num(h.prixVente),devise:h.devise||'EUR',
    source:h.source||null,utilisateur:h.user||null,note:h.note||null,donnees:h};
}
function lignesJournal(a){
  return (a.journal||[]).filter(function(j){return j&&j.champs&&Object.keys(j.champs).some(function(k){return ['prixAchat','remise','prixVente','prixCatalogue'].indexOf(k)>=0;});})
    .map(function(j){return {local_id:'jr:'+a.id+':'+j.ts+':'+j.action,article_id:a.id,date_changement:j.ts||null,date_effet:null,prix_achat:null,remise:null,prix_catalogue:null,prix_vente:null,devise:'EUR',
      source:'JOURNAL_'+(j.action||''),utilisateur:j.user||null,note:j.note||null,donnees:j};});
}
function ligneArticle(a,source){
  return {article_id:a.id,reference:String(a.reference||''),groupe:a.groupe||null,categorie:a.categorie||null,prix_achat:num(a.prixAchat),remise:num(a.remise),devise:a.devise||'EUR',
    excel_origine:{excel:a.excel||null,anomalies:a.anomalies||[]},source:source||'MODIFICATION',supprime_le:a._deleted_at||null};
}
async function toutLire(c,table,ordre){
  var out=[],pas=1000;
  for(var i=0;i<200;i++){
    var r=await c.from(table).select('*').order(ordre).range(i*pas,i*pas+pas-1);
    if(r.error) throw new Error(r.error.message||String(r.error));
    out=out.concat(r.data||[]); if(!r.data||r.data.length<pas) break;
  }
  return out;
}

/* ---------- personne autorisée : charger les prix depuis Supabase ---------- */
async function etatCentral(c){
  var r=await c.rpc('mgt_lp_etat'); if(r.error) throw new Error(r.error.message||String(r.error));
  return r.data||null;
}
async function charger(){
  var c=client(); if(!c||S.etat!=='oui') return {statut:'hors-ligne'};
  S.occupe=true; S.erreur=null; peindre();
  try{
    var e=await etatCentral(c); S.central=e;
    var regles=await toutLire(c,'mgt_lp_regles','cle'), R={at:nowIso()};
    regles.forEach(function(x){R[x.cle]=x.valeur;});
    if(copieActive()) lsSet(K_REGLES,R); else S.reglesMem=R;
    appliquerRegles(R); await standardiser();
    if(!e||!e.articles){ S.derniere=nowIso(); return {statut:'a-mettre-en-place'}; }
    await envoyerAttente();
    var prix=await toutLire(c,'mgt_lp_prix','article_id'), histo=await toutLire(c,'mgt_lp_historique','cree_le');
    var P={},H={}; prix.forEach(function(p){P[p.article_id]=p;}); histo.forEach(function(h){(H[h.article_id]=H[h.article_id]||[]).push(h);});
    var locaux=await tousArticles(), maj=[];
    locaux.forEach(function(a){
      var p=P[a.id]; if(!p) return;
      var o=clone(a), ch=false, hs=(H[a.id]||[]).map(function(h){return h.donnees||{};}).concat(o.historiquePrix||[]).sort(function(x,y){return String(x.dateChangement||'').localeCompare(String(y.dateChangement||''));});
      var pa=exact(num(p.prix_achat),hs,'prixAchat'), rm=exact(num(p.remise),hs,'remise');
      if(!proche(o.prixAchat,pa)){o.prixAchat=pa;ch=true;}
      if(!proche(o.remise,rm)){o.remise=rm;ch=true;}
      var ex=p.excel_origine&&p.excel_origine.excel;
      if(ex&&typeof ex==='object'){var cur=o.excel||{};Object.keys(ex).forEach(function(k){if(cur[k]==null&&ex[k]!=null){cur[k]=ex[k];ch=true;}});o.excel=cur;}
      var an=p.excel_origine&&p.excel_origine.anomalies;
      if(Array.isArray(an)&&an.length){var byC={};an.forEach(function(x){byC[x.code]=x;});o.anomalies=(o.anomalies||[]).map(function(x){var y=byC[x.code];if(y&&y.detail&&y.detail!==x.detail){ch=true;return Object.assign({},x,{detail:y.detail});}return x;});}
      var vus={};(o.historiquePrix||[]).forEach(function(h){vus[h.id]=h;});
      (H[a.id]||[]).forEach(function(h){
        if(/^jr:/.test(h.local_id||'')||h.source==='DEPOT_APPAREIL') return;
        var d=h.donnees&&h.donnees.id?h.donnees:null; if(!d) return;
        var cur=vus[d.id];
        if(!cur&&d.source==='IMPORT_EXCEL'){var av=(o.historiquePrix||[]).length;o.historiquePrix=(o.historiquePrix||[]).filter(function(x){return !(x.source==='IMPORT_EXCEL'&&x.id!==d.id&&x.prixAchat==null);});if(o.historiquePrix.length!==av)ch=true;}
        if(!cur){vus[d.id]=d;o.historiquePrix=(o.historiquePrix||[]).concat([d]);ch=true;}
        else if(cur.prixAchat==null&&d.prixAchat!=null||cur.remise==null&&d.remise!=null||(!cur.note&&d.note)||(!cur.precedent&&d.precedent)){Object.assign(cur,d);ch=true;}
      });
      if(ch){o.historiquePrix.sort(function(x,y){return String(x.dateChangement).localeCompare(String(y.dateChangement));});delete o._a3_nettoye;maj.push(o);}
    });
    if(maj.length) await dm.listingRemplacerA3(maj);
    S.derniere=nowIso(); lsSet(K_SYNC,{at:S.derniere,articles:prix.length,user:(window.CRM_USER||{}).user_id||null});
    if(maj.length) signaler();
    return {statut:'ok',articles:prix.length,misAJour:maj.length};
  }catch(err){ S.erreur=String(err&&err.message||err); console.warn('[A3] chargement des prix',err); return {statut:'erreur',erreur:S.erreur}; }
  finally{ S.occupe=false; peindre(); }
}
/* la base centrale garde 4 décimales : on reprend la valeur exacte (Excel) de l'historique quand elle correspond */
function proche(x,y){x=num(x);y=num(y);if(x==null||y==null)return x===y;return Math.abs(x-y)<5e-5;}
function exact(v,hs,k){if(v==null)return null;for(var i=hs.length-1;i>=0;i--){var x=hs[i]&&num(hs[i][k]);if(x!=null&&proche(x,v))return x;}return v;}
/* règles Morgan connues (personne autorisée) : même calcul standard qu'en V4.6.9V2, relancé une fois les règles chargées
   (sans effet sur un appareil déjà à jour ; utile sur un appareil mis à jour depuis une ancienne version) */
async function standardiser(){try{if(window.MGT_LISTING_STD&&typeof MGT_LISTING_STD.standardizeAll==='function')await MGT_LISTING_STD.standardizeAll();}catch(e){console.warn('[A3] standardisation',e);}}
function signaler(){try{document.dispatchEvent(new CustomEvent('mgt-listing-changed'));}catch(e){globalThis.__mgtC&&globalThis.__mgtC(443,e)}}

/* ---------- modifications par une personne autorisée : envoi à Supabase (file d'attente hors ligne) ---------- */
function mettreEnAttente(a,source){
  if(S.etat!=='oui'||!droitModifier()) return;
  var h=(a.historiquePrix||[]); var last=h[h.length-1];
  var q=lsGet(K_ATTENTE,[]); q=q.filter(function(x){return x.article.article_id!==a.id;});
  q.push({article:ligneArticle(a,source),histo:h.map(function(e){return ligneHisto(a,e);}).slice(-20),journal:lignesJournal(a).slice(-10),at:nowIso(),dernier:last&&last.id});
  lsSet(K_ATTENTE,q); envoyerAttente();
}
var envoiEnCours=null;
function envoyerAttente(){
  if(envoiEnCours) return envoiEnCours;
  envoiEnCours=(async function(){
    var c=client(), q=lsGet(K_ATTENTE,[]); if(!c||!q.length||S.etat!=='oui'||!droitModifier()) return 0;
    try{ var e=S.central||await etatCentral(c); if(!e||!e.articles) return 0; }catch(x){ return 0; }
    var n=0, reste=[];
    for(var i=0;i<q.length;i++){
      var it=q[i];
      try{
        var r1=await c.from('mgt_lp_prix').upsert(it.article,{onConflict:'article_id'}); if(r1.error) throw r1.error;
        var hs=(it.histo||[]).concat(it.journal||[]);
        if(hs.length){var r2=await c.from('mgt_lp_historique').upsert(hs,{onConflict:'local_id',ignoreDuplicates:true}); if(r2.error) throw r2.error;}
        n++;
      }catch(err){ reste.push(it); S.erreur='Envoi des prix : '+(err&&err.message||err); }
    }
    lsSet(K_ATTENTE,reste.length?reste:null); peindre(); return n;
  })().finally(function(){envoiEnCours=null;});
  return envoiEnCours;
}
function prixDe(a){return a?[num(a.prixAchat),num(a.remise),num(a.prixCatalogue),num(a.prixVente),(a.historiquePrix||[]).length].join('|'):'';}
function envelopper(nom,source,idArg){
  var f=dm[nom]; if(typeof f!=='function') return;
  dm[nom]=async function(){
    var id=idArg!=null?arguments[idArg]:null, avant=null;
    if(id!=null){try{avant=prixDe(await dm.listingGetArticle(id));}catch(e){globalThis.__mgtC&&globalThis.__mgtC(444,e)}}
    var r=await f.apply(this,arguments);
    try{
      var cible=id!=null?id:(r&&r.id);
      if(cible!=null&&S.etat==='oui'){var a=await dm.listingGetArticle(cible); if(a&&prixDe(a)!==avant) mettreEnAttente(a,source);}
    }catch(e){console.warn('[A3] envoi',e);}
    return r;
  };
}

/* ---------- appareil sans le droit : mise à l'abri puis effacement de la copie locale ---------- */
function entreesADeposer(a){
  return (a.historiquePrix||[]).filter(function(h){return h&&AUTO.indexOf(h.source)<0&&(h.prixAchat!=null||h.remise!=null);}).map(function(h){var l=ligneHisto(a,h);l.local_id='dep:'+(DEVICE_ID_()||'appareil')+':'+h.id;return l;});
}
function DEVICE_ID_(){try{return typeof DEVICE_ID!=='undefined'?String(DEVICE_ID):'';}catch(e){return '';}}
async function effacerSiNecessaire(){
  if(S.etat!=='non') return {statut:'sans-objet'};
  var list=await tousArticles(), sales=list.filter(sensible);
  var regles=false; try{var rr=await dm.listingGetRules();regles=(rr||[]).some(function(r){return r&&r.achat&&num(r.achat.valeur)!=null&&String(r.groupe||'').toUpperCase()!=='MORGAN';});}catch(e){globalThis.__mgtC&&globalThis.__mgtC(445,e)}
  lsSet(K_REGLES,null); lsSet(K_ATTENTE,null); appliquerRegles(null);
  if(!sales.length&&!regles){S.purge={statut:'propre',at:nowIso()};return S.purge;}
  var c=client(); if(!c){S.purge={statut:'en-attente',raison:'hors ligne',articles:sales.length};return S.purge;}
  try{
    var e=await etatCentral(c); S.central=e;
    if(!e||!e.articles){S.purge={statut:'en-attente',raison:'base centrale pas encore en place',articles:sales.length};return S.purge;}
    var dep=[]; sales.forEach(function(a){dep=dep.concat(entreesADeposer(a));});
    var depose=0;
    for(var i=0;i<dep.length;i+=1000){var r=await c.rpc('mgt_lp_deposer',{p_entrees:dep.slice(i,i+1000)}); if(r.error) throw new Error(r.error.message||String(r.error)); depose+=Number(r.data)||0;}
    S.depot={proposees:dep.length,ajoutees:depose,at:nowIso()};
    if(sales.length) await dm.listingRemplacerA3(sales.map(nettoyer));
    if(regles){try{var cur=await dm.listingGetRules();await dm.listingSaveReglesA3((cur||[]).map(function(r){var o=clone(r);if(o.achat&&String(o.groupe||'').toUpperCase()!=='MORGAN')o.achat.valeur=null;return o;}));}catch(x){console.warn('[A3] règles',x);}}
    S.purge={statut:'efface',articles:sales.length,depot:S.depot,at:nowIso()};
    signaler(); return S.purge;
  }catch(err){S.purge={statut:'erreur',erreur:String(err&&err.message||err),articles:sales.length};console.warn('[A3] effacement',err);return S.purge;}
}

/* ---------- première mise en place (appareil de référence) ---------- */
async function apercu(){
  var list=await tousArticles(), pa=0,rem=0,h=0,man=0,modif=0,dbl=0,regles=null;
  list.forEach(function(a){
    if(a.prixAchat!=null)pa++; if(a.remise!=null)rem++;
    var hp=a.historiquePrix||[]; h+=hp.length; man+=hp.filter(function(x){return AUTO.indexOf(x.source)<0;}).length;
    var ex=hp.find(function(x){return x.source==='IMPORT_EXCEL';}); if(ex&&num(ex.prixAchat)!==num(a.prixAchat)) modif++;
    if((a.anomalies||[]).some(function(x){return x.code==='REFERENCE_EN_DOUBLE';})) dbl++;
  });
  try{regles=reglesPourEnvoi(await dm.listingGetRules());}catch(e){globalThis.__mgtC&&globalThis.__mgtC(446,e)}
  return {articles:list.length,supprimes:list.filter(function(a){return a._deleted_at;}).length,prixAchat:pa,remises:rem,historique:h,manuelles:man,modifiesDepuisExcel:modif,doublons:dbl,regles:regles?Object.keys(regles).length:0,_list:list,_regles:regles};
}
async function mettreEnPlace(ap,suivi){
  var c=client(); if(!c) throw new Error('Pas de connexion à Supabase');
  if(S.etat!=='oui'||!droitModifier()) throw new Error('Droit insuffisant');
  var e=await etatCentral(c); if(e&&e.articles) throw new Error('La base centrale contient déjà '+e.articles+' articles : la mise en place a déjà été faite');
  var list=ap._list, rows=list.map(function(a){return ligneArticle(a,'MISE_EN_PLACE');}), H=[];
  list.forEach(function(a){(a.historiquePrix||[]).forEach(function(h){if(h&&h.id)H.push(ligneHisto(a,h));});H=H.concat(lignesJournal(a));});
  var tot=rows.length+H.length, fait=0, step=function(){if(suivi)suivi(fait,tot);};
  for(var i=0;i<rows.length;i+=500){var r=await c.from('mgt_lp_prix').upsert(rows.slice(i,i+500),{onConflict:'article_id'}); if(r.error) throw new Error(r.error.message||String(r.error)); fait+=Math.min(500,rows.length-i); step();}
  for(var j=0;j<H.length;j+=500){var r2=await c.from('mgt_lp_historique').upsert(H.slice(j,j+500),{onConflict:'local_id',ignoreDuplicates:true}); if(r2.error) throw new Error(r2.error.message||String(r2.error)); fait+=Math.min(500,H.length-j); step();}
  if(ap._regles&&Object.keys(ap._regles).length){var r3=await c.from('mgt_lp_regles').upsert({cle:'listing_regles',valeur:ap._regles},{onConflict:'cle'}); if(r3.error) throw new Error(r3.error.message||String(r3.error));}
  var e2=await etatCentral(c); S.central=e2;
  if(!e2||e2.articles!==rows.length) throw new Error('Contrôle : '+(e2&&e2.articles)+' articles dans Supabase pour '+rows.length+' envoyés');
  var res=await charger();
  return {articles:rows.length,historique:H.length,controle:e2.articles,chargement:res};
}

/* ---------- Paramètres : section « Prix d'achat protégés » ---------- */
function peindre(){
  var box=$('mgtA3Box'); if(!box) return;
  var aut=S.etat==='oui', mod=droitModifier(), e=S.central, sync=lsGet(K_SYNC,null), att=(lsGet(K_ATTENTE,[])||[]).length;
  var chip=aut?'<span class="mgtA3Chip ok">'+LOCK+'Votre droit : autorisé</span>':(S.etat==='non'?'<span class="mgtA3Chip">'+LOCK+'Votre droit : non autorisé</span>':'<span class="mgtA3Chip">'+LOCK+'Compte non encore identifié</span>');
  var info='';
  if(aut){
    info=(e&&e.articles?esc(e.articles.toLocaleString('fr-FR'))+' articles dans la base centrale':(e?'Base centrale vide : première mise en place à faire':'État de la base centrale inconnu (hors ligne)'))
      +(sync&&sync.at?' · dernière mise à jour : '+esc(frDate(sync.at)):'')+(att?' · '+att+' modification(s) en attente d’envoi':'');
  } else if(S.etat==='non'){
    var p=S.purge||{};
    info=p.statut==='efface'?'Prix d’achat effacés de cet appareil ('+p.articles+' article(s)) après mise à l’abri dans la base centrale.':
      p.statut==='en-attente'?'Prix d’achat masqués ; effacement de cet appareil en attente ('+esc(p.raison)+').':
      p.statut==='erreur'?'Prix d’achat masqués ; effacement non terminé : '+esc(p.erreur):'Aucun prix d’achat sur cet appareil.';
  }
  box.querySelector('.mgtA3Etat').innerHTML=chip+'<span>'+info+'</span>'+(S.occupe?'<span class="mgtA3Small">Mise à jour en cours…</span>':'')+(S.erreur&&aut?'<span class="mgtA3Err" role="status">'+esc(S.erreur)+'</span>':'');
  var acts=box.querySelector('.mgtA3Acts'), h='';
  if(aut){
    h+='<label class="mgtA3Opt"><input type="checkbox" data-a3="copie"'+(copieActive()?' checked':'')+'> Garder une copie sur cet appareil (Listing utilisable hors ligne)</label><div class="mgtA3Btns">';
    h+='<button type="button" class="mgtA3Btn" data-a3="maj"'+(S.occupe?' disabled':'')+'>Mettre à jour maintenant</button>';
    if(mod&&e&&!e.articles) h+='<button type="button" class="mgtA3Btn primary" data-a3="miseEnPlace"'+(S.occupe?' disabled':'')+'>Première mise en place : envoyer les prix de cet appareil…</button>';
    h+='</div>';
  }
  acts.innerHTML=h;
}
var LOCK='<svg class="mgtA3I" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>';
function installerSection(){
  return; /* GTM : pas de base Supabase « prix d'achat protégés » ; les prix restent dans le Listing GTM (Firebase), masqués à l'écran sans le droit « Commandes – prix » */
  if($('mgtA3Box')) return;
  var ancre=$('mgtA4Err'); if(!ancre||!ancre.parentNode) return;
  var s=document.createElement('section'); s.id='mgtA3Box'; s.className='mgtA3Box'; s.setAttribute('aria-labelledby','mgtA3Titre');
  s.innerHTML='<div class="mgtA3Head"><h3 id="mgtA3Titre">Prix d’achat protégés</h3><span class="mgtA3Small">Prix d’achat, remises et règles de prix : stockés dans Supabase, visibles seulement avec le droit « Commandes – prix »</span></div>'
    +'<div class="mgtA3Body"><div class="mgtA3Etat" aria-live="polite"></div><div class="mgtA3Acts"></div>'
    +'<p class="mgtA3Small">Sur les appareils sans ce droit : aucun prix d’achat, aucune remise, aucune marge (ni à l’écran, ni dans le fichier, ni dans la copie locale du Listing).</p></div>';
  ancre.parentNode.insertBefore(s,ancre.nextSibling); peindre();
}
document.addEventListener('click',function(ev){
  var b=ev.target&&ev.target.closest&&ev.target.closest('[data-a3]'); if(!b) return;
  var k=b.getAttribute('data-a3');
  if(k==='maj'){charger().then(function(r){say(r.statut==='ok'?'Prix d’achat à jour ('+r.articles+' articles)':r.statut==='a-mettre-en-place'?'Base centrale vide : première mise en place à faire':r.statut==='hors-ligne'?'Hors ligne : mise à jour impossible':'Mise à jour impossible : '+r.erreur);});}
  if(k==='miseEnPlace') ouvrirApercu();
  if(k==='envoyer') lancerMiseEnPlace();
  if(k==='fermer') fermerDlg();
  if(k==='reprendre') reprendre(b);
});
document.addEventListener('change',function(ev){
  var t=ev.target; if(!t||t.getAttribute('data-a3')!=='copie') return;
  lsSet(K_COPIE,!!t.checked);
  if(t.checked){var R=S.reglesMem||lsGet(K_REGLES,null); if(R) lsSet(K_REGLES,R); say('Copie hors ligne activée');}
  else { S.reglesMem=lsGet(K_REGLES,null); lsSet(K_REGLES,null); say('Copie hors ligne désactivée : les prix seront effacés de cet appareil à la prochaine ouverture du CRM, puis rechargés en ligne'); }
});
var dernierApercu=null;
function dlg(){
  var d=$('mgtA3Dlg'); if(d) return d;
  d=document.createElement('div'); d.id='mgtA3Dlg'; d.className='mgtA3Dlg'; d.hidden=true;
  d.innerHTML='<div class="mgtA3Panel" role="dialog" aria-modal="true" aria-labelledby="mgtA3DlgT"><div class="mgtA3DlgHead"><h3 id="mgtA3DlgT">Première mise en place des prix d’achat</h3><button type="button" class="mgtA3X" data-a3="fermer" aria-label="Fermer">×</button></div><div class="mgtA3DlgBody"></div></div>';
  document.body.appendChild(d);
  d.addEventListener('keydown',function(e){if(e.key==='Escape')fermerDlg();});
  return d;
}
function fermerDlg(){var d=$('mgtA3Dlg'); if(d&&!S.envoi) d.hidden=true;}
async function ouvrirApercu(){
  var d=dlg(), body=d.querySelector('.mgtA3DlgBody'); d.hidden=false; body.innerHTML='<p>Préparation de l’aperçu…</p>';
  try{
    var ap=dernierApercu=await apercu();
    body.innerHTML='<p>Les prix d’achat de <b>cet appareil</b> vont être envoyés dans la base centrale protégée. Vérifiez avant d’envoyer :</p>'
      +'<table class="mgtA3T"><tbody>'
      +[['Articles du Listing (dont corbeille)',ap.articles+' (dont '+ap.supprimes+' dans la corbeille)'],['Prix d’achat renseignés',ap.prixAchat],['Remises renseignées',ap.remises],['Entrées d’historique daté',ap.historique+' (dont '+ap.manuelles+' modifications à la main)'],['Articles dont le prix d’achat a changé depuis le fichier Excel',ap.modifiesDepuisExcel],['Articles signalés « Référence en double »',ap.doublons],['Règles de prix enregistrées sur cet appareil',ap.regles]]
        .map(function(r){return '<tr><th scope="row">'+esc(r[0])+'</th><td>'+esc(r[1])+'</td></tr>';}).join('')
      +'</tbody></table><p class="mgtA3Small">Rien n’est supprimé sur cet appareil. L’envoi n’est possible qu’une fois : ensuite, chaque modification de prix est envoyée une par une.</p>'
      +'<div class="mgtA3Prog" hidden><progress max="100" value="0"></progress> <span></span></div>'
      +'<div class="mgtA3Btns"><button type="button" class="mgtA3Btn" data-a3="fermer">Annuler</button><button type="button" class="mgtA3Btn primary" data-a3="envoyer">Envoyer les prix</button></div>';
    var f=body.querySelector('[data-a3="envoyer"]'); if(f) f.focus();
  }catch(err){body.innerHTML='<p class="mgtA3Err">Aperçu impossible : '+esc(err&&err.message||err)+'</p><div class="mgtA3Btns"><button type="button" class="mgtA3Btn" data-a3="fermer">Fermer</button></div>';}
}
async function lancerMiseEnPlace(){
  var d=dlg(), body=d.querySelector('.mgtA3DlgBody'), pr=body.querySelector('.mgtA3Prog'); if(!dernierApercu||S.envoi) return;
  S.envoi=true; pr.hidden=false; body.querySelectorAll('button').forEach(function(b){b.disabled=true;});
  try{
    var r=await mettreEnPlace(dernierApercu,function(f,t){pr.querySelector('progress').value=Math.round(f*100/t);pr.querySelector('span').textContent=f+' / '+t;});
    body.innerHTML='<p class="mgtA3Ok"><b>Mise en place terminée.</b> '+r.controle+' articles et '+r.historique+' entrées d’historique sont dans la base centrale (contrôle relu dans Supabase).</p><div class="mgtA3Btns"><button type="button" class="mgtA3Btn primary" data-a3="fermer">Fermer</button></div>';
  }catch(err){
    body.innerHTML='<p class="mgtA3Err">Envoi interrompu : '+esc(err&&err.message||err)+'</p><p class="mgtA3Small">Rien n’a été modifié sur cet appareil. Vous pouvez relancer : les lignes déjà envoyées ne sont pas dupliquées.</p><div class="mgtA3Btns"><button type="button" class="mgtA3Btn" data-a3="fermer">Fermer</button></div>';
  }finally{S.envoi=false; peindre();}
}

/* ---------- lignes d'offres / factures : bouton « Reprendre les prix d'achat du Listing » ---------- */
function installerReprise(){
  var L=window.MGT_LINES; if(!L||L.__a3) return; L.__a3=1;
  var ce=L.createEditor;
  L.createEditor=function(host){
    var api=ce.apply(this,arguments);
    try{host.__a3api=api; majReprise(host);}catch(e){globalThis.__mgtC&&globalThis.__mgtC(447,e)}
    var sl=api.setLines; api.setLines=function(){var r=sl.apply(this,arguments);try{majReprise(host);}catch(e){globalThis.__mgtC&&globalThis.__mgtC(448,e)}return r;};
    host.addEventListener('input',function(){setTimeout(function(){majReprise(host);},0);});
    host.addEventListener('click',function(){setTimeout(function(){majReprise(host);},0);});
    return api;
  };
}
function aReprendre(api){return (api.rawLines()||[]).filter(function(l){return l&&l.source==='LISTING'&&l.articleId&&l.prixAchat==null&&!(window.MGT_LINES.isService&&MGT_LINES.isService(l));});}
function majReprise(host){
  var api=host.__a3api; if(!api) return; var zone=host.querySelector('.lnHeadBtns'); if(!zone) return;
  var b=zone.querySelector('[data-a3="reprendre"]'), n=S.etat==='oui'?aReprendre(api).length:0;
  if(!n){if(b)b.remove();return;}
  if(!b){b=document.createElement('button');b.type='button';b.className='lnBtn';b.setAttribute('data-a3','reprendre');zone.appendChild(b);}
  b.textContent='Reprendre les prix d’achat du Listing ('+n+')';
}
async function reprendre(b){
  var host=b.closest('.lnEditor'), api=host&&host.__a3api; if(!api||S.etat!=='oui') return;
  var lines=api.rawLines(), n=0;
  for(var i=0;i<lines.length;i++){var l=lines[i]; if(!(l&&l.source==='LISTING'&&l.articleId&&l.prixAchat==null)) continue;
    var a=await dm.listingGetArticle(l.articleId); if(a&&a.prixAchat!=null){lines[i]=Object.assign({},l,{prixAchat:a.prixAchat,prixAchatCatalogue:a.prixAchat,a3Reprise:nowIso()});n++;}}
  api.setLines(lines); say(n?n+' prix d’achat repris du Listing':'Aucun prix d’achat disponible dans le Listing pour ces lignes');
}

/* ---------- personne sans le droit : marges non calculées, export et règles sans prix d'achat ---------- */
function installerCalculs(){
  var L=window.MGT_LINES; if(!L||L.__a3c) return; L.__a3c=1;
  var cl=L.calcLine, ct=L.calcTotals;
  function sansPA(l){return Object.assign({},l,{prixAchat:null});}
  L.calcLine=function(l){return window.MGT_A3_PA?cl.apply(this,arguments):cl.call(this,sansPA(l||{}));};
  L.calcTotals=function(lines){return window.MGT_A3_PA?ct.apply(this,arguments):ct.call(this,(lines||[]).map(sansPA));};
}
var exp=dm.listingExportData;
if(typeof exp==='function') dm.listingExportData=async function(){var d=await exp.apply(this,arguments); if(window.MGT_A3_PA) return d; d=clone(d); d.articles=(d.articles||[]).map(nettoyer); d.rules=(d.rules||[]).map(function(r){var o=clone(r);if(o.achat)o.achat.valeur=null;return o;}); d.sansPrixAchat=VERSION; return d;};
var gr=dm.listingGetRules;
if(typeof gr==='function') dm.listingGetRules=async function(){return completerRegles(await gr.apply(this,arguments));};
var dr=dm.listingDefaultRules;
if(typeof dr==='function') dm.listingDefaultRules=function(){return completerRegles(dr.apply(this,arguments));};
/* proposition sans règles fournies : le Listing prend ses règles par défaut, dont les valeurs d'achat sont retirées du fichier ;
   pour une personne autorisée, elles viennent de la base protégée (« listing_defaut », mêmes valeurs qu'en A5) */
var pp=dm.listingPropose;
if(typeof pp==='function'&&typeof dr==='function') dm.listingPropose=function(a,rules){
  if(rules==null&&window.MGT_A3_PA===true&&reglesListing()){ try{ rules=completerRegles(dr.call(dm),true); }catch(e){ rules=undefined; } }
  var r=pp.call(this,a,rules); if(r&&typeof r.explication==='string') r.explication=r.explication.replace(/^\s*·\s*/,''); return r;
};
var sr=dm.listingSaveRules;
if(typeof sr==='function'){
  dm.listingSaveReglesA3=function(r){return Promise.resolve(0);}; /* GTM : règles partagées dans Firebase, jamais effacées par appareil */
  dm.listingSaveRules=async function(rules){
    if(!window.MGT_A3_PA) throw new Error('Règles de prix réservées aux personnes autorisées');
    var r=await sr.apply(this,arguments);
    try{var c=client(); if(c&&droitModifier()){var e=S.central||await etatCentral(c); if(e&&e.articles){var o=reglesPourEnvoi(rules); var x=await c.from('mgt_lp_regles').upsert({cle:'listing_regles',valeur:o},{onConflict:'cle'}); if(!x.error){var R=lsGet(K_REGLES,null)||{};R.listing_regles=o;if(copieActive())lsSet(K_REGLES,R);}}}}catch(e){console.warn('[A3] règles',e);}
    return r;
  };
}
var lf=dm.listingLiveFlags;
if(typeof lf==='function') dm.listingLiveFlags=function(a){var f=lf.apply(this,arguments)||[]; return window.MGT_A3_PA?f:f.filter(function(x){return !/ACHAT/.test(x.code);});};
envelopper('listingUpdateArticle','MODIFICATION',0);
envelopper('listingCreateArticle','CREATION',null);
envelopper('listingRestore','RESTAURATION',0);
var imp=dm.listingImportData;
if(typeof imp==='function') dm.listingImportData=async function(){
  var avant={}; try{(await tousArticles()).forEach(function(a){avant[a.id]=prixDe(a);});}catch(e){globalThis.__mgtC&&globalThis.__mgtC(449,e)}
  var r=await imp.apply(this,arguments);
  try{ if(S.etat==='oui'){(await tousArticles()).forEach(function(a){if(prixDe(a)!==avant[a.id]) mettreEnAttente(a,'RESTAURATION');});} }catch(e){console.warn('[A3] envoi',e);}
  return r;
};

/* documents internes (prix d'achat, coûts, marges) : refusés sans le droit, même si un bouton reste accessible */
document.addEventListener('click',function(ev){
  if(window.MGT_A3_PA===true) return;
  var b=ev.target&&ev.target.closest&&ev.target.closest('[data-ofx^="interne"],[data-svm="bonInterne"],[data-ofp-kind="interne"]'); if(!b) return;
  ev.preventDefault(); ev.stopImmediatePropagation(); say('Document interne réservé aux personnes autorisées à voir les prix d’achat');
},true);

/* ---------- démarrage ---------- */
async function decider(){
  var d=droit(), avant=S.etat;
  S.etat=d===null?'inconnu':(d?'oui':'non'); S.peutModifier=droitModifier(); marquer();
  if(S.etat==='oui'){
    var R=copieActive()?lsGet(K_REGLES,null):(S.reglesMem||null); appliquerRegles(R);
    S.chargement=(async function(){ if(R) await standardiser(); return charger(); })();
  } else if(S.etat==='non'){
    appliquerRegles(null); S.chargement=effacerSiNecessaire().then(function(){peindre();});
  }
  if(avant!==S.etat) signaler();
  peindre(); return S.chargement;
}
async function demarrer(){
  marquer(); appliquerRegles(null);
  installerCalculs(); installerReprise();
  /* copie hors ligne désactivée : effacement à l'ouverture, avant toute connexion */
  if(!copieActive()){
    try{var l=await tousArticles(), s=l.filter(sensible); if(s.length) await dm.listingRemplacerA3(s.map(nettoyer)); lsSet(K_REGLES,null);}catch(e){console.warn('[A3] copie',e);}
  }
}
/* à la connexion, l'affichage du droit est fixé AVANT les autres modules (écoute en phase de capture sur window) : leurs propres
   réactions à « mgt-crm-user-ready » (choix « Avec marges », exports internes…) voient déjà le bon droit ; le chargement suit ensuite */
window.addEventListener('mgt-crm-user-ready',function(){try{var d=droit(),e=d===true?'oui':'non';document.documentElement.setAttribute('data-mgt-pa',e);window.MGT_A3_PA=(e==='oui');syncMarges();}catch(x){globalThis.__mgtC&&globalThis.__mgtC(450,x)}},true);
document.addEventListener('mgt-crm-user-ready',function(){pret.then(decider);});
window.addEventListener('online',function(){if(S.etat==='oui'){envoyerAttente();} else if(S.etat==='non'&&S.purge&&S.purge.statut!=='efface'&&S.purge.statut!=='propre'){effacerSiNecessaire().then(peindre);}});
/* colonnes et tuiles de marge (Bénéfice, Taux, Coût, Marge, Prix d'achat) : marquées puis masquées sans le droit */
var RE_INT=/^(b[ée]n[ée]fice.*|taux|taux de marge.*|marge.*|co[uû]t d.achat.*|co[uû]t|prix d.achat.*|prix achat.*|achat)$/i;
function txt(e){return String(e&&e.textContent||'').replace(/\s+/g,' ').trim();}
function marquerTable(t){
  var head=t.tHead&&t.tHead.rows.length?t.tHead.rows[t.tHead.rows.length-1]:null; if(!head) return;
  var cols={},x=0; [].forEach.call(head.cells,function(c){var n=c.colSpan||1; if(RE_INT.test(txt(c))) for(var k=0;k<n;k++) cols[x+k]=1; x+=n;});
  if(!Object.keys(cols).length) return;
  [].forEach.call(t.rows,function(r){var x2=0; [].forEach.call(r.cells,function(c){var n=c.colSpan||1,all=true; for(var k=0;k<n;k++) if(!cols[x2+k]) all=false; if(all) c.setAttribute('data-a3-int',''); x2+=n;});});
}
function marquerInternes(){
  if(window.MGT_A3_PA===true) return;
  document.querySelectorAll('table').forEach(function(t){ if(t.offsetParent!==null||t.closest('details')) marquerTable(t); });
  document.querySelectorAll('.sitKpi,.fdKpi,.billProfitStat,.rgSummary>*').forEach(function(k){var l=k.querySelector('span,small,label')||k; if(/^(b[ée]n[ée]fice|marge|co[uû]t d.achat|taux de marge)/i.test(txt(l))) k.setAttribute('data-a3-int','');});
  document.querySelectorAll('.sitToggle,.rgLegend').forEach(function(k){ if(/b[ée]n[ée]fice|marge/i.test(txt(k))) k.setAttribute('data-a3-int',''); });
  document.querySelectorAll('.fdLeg').forEach(function(k){ if(/b[ée]n[ée]fice/i.test(txt(k))) k.setAttribute('data-a3-int',''); });
}
var obsT=0;
new MutationObserver(function(){
  if(!$('mgtA3Box')&&$('mgtA4Err'))installerSection();
  if(window.MGT_A3_PA!==true&&!obsT) obsT=requestAnimationFrame(function(){obsT=0;marquerInternes();});
}).observe(document.documentElement,{childList:true,subtree:true});
var pret=(window.MGT_LISTING_STD&&MGT_LISTING_STD.ready||Promise.resolve()).then(demarrer).catch(function(e){console.error('[A3] démarrage',e);});
pret.then(function(){if(window.CRM_USER)decider();});
window.MGT_A3={version:VERSION,marquer:marquerInternes,pret:pret,etat:function(){return {etat:S.etat,peutModifier:S.peutModifier,central:S.central,derniere:S.derniere,erreur:S.erreur,purge:S.purge,depot:S.depot,copie:copieActive(),attente:(lsGet(K_ATTENTE,[])||[]).length};},
  charger:charger,decider:decider,apercu:function(){return apercu().then(function(a){var o=Object.assign({},a);delete o._list;delete o._regles;return o;});},
  mettreEnPlace:function(){return apercu().then(function(a){return mettreEnPlace(a);});},effacer:effacerSiNecessaire,envoyerAttente:envoyerAttente,sensible:sensible,nettoyer:nettoyer};
})();
