/* =====================================================================
   LISTING (catalogue d'articles) : DONNÉES — repris du CRM de l'associé (V4.6.8A), adapté à GTM Groupe
   - Une seule base pour tous les articles (Morgan, Macpi, Autres), enregistrée dans Firebase avec
     le reste de MGT : clé mgt_crm_listing, article par article (seul l'article modifié circule),
     partagée entre tous les appareils. Réglages (import, règles de prix) : clé mgt_crm_listing_meta.
   - Forme compacte : l'historique des prix et le journal ne sont enregistrés qu'à partir d'un
     changement ; le prix importé reste visible comme première ligne de l'historique.
   - Remplissage : bouton « Importer » (fichier HTML du CRM de l'associé, ou sauvegarde du Listing),
     fusion article par article, jamais d'écrasement d'un article plus récent.
   - Historique des prix daté : un changement de prix ajoute une ligne, les anciennes ne changent jamais.
   - Toutes les lectures et écritures passent par dm.listing* (même interface que chez l'associé).
   ===================================================================== */
(function(){
'use strict';
if(typeof dm==='undefined'){console.error('[LISTING] DataManager indisponible');return;}
var CLE='mgt_crm_listing', CLE_META='mgt_crm_listing_meta', LOCAL='mgtcrm_local_listing', LOCAL_META='mgtcrm_local_listing_meta';
var GROUPES=['MORGAN','MACPI','AUTRES'];
var CATEGORIES=['MACHINES','PIECES','LOGICIELS','SERVICES'];
var FAMILLE_DEFAUT={MACHINES:'MACHINE',PIECES:'PIÈCES DE RECHANGE',LOGICIELS:'LOGICIEL',SERVICES:'SERVICE'};
var PRICE_FIELDS=['prixCatalogue','remise','prixAchat','prixVente','devise'];
var TEXT_FIELDS=['groupe','marque','categorie','famille','sousFamille','reference','designation','notes'];
var cache=null;

function nowIso(){return new Date().toISOString();}
function today(){var d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function who(){try{return (typeof syncUser==='function'&&syncUser())||'';}catch(e){return '';}}
function rid(p){return p+'_'+Date.now().toString(36)+'_'+__mgtAlea().toString(36).slice(2,8);}
function num(v){if(v===''||v===null||v===undefined)return null;var n=typeof v==='number'?v:Number(String(v).replace(/\s/g,'').replace(',','.'));return Number.isFinite(n)?n:null;}
function clone(o){return o==null?o:JSON.parse(JSON.stringify(o));}
function str(v){return v==null?'':String(v).trim();}

/* ---------- stockage : GTM Groupe (Firebase), sinon cet appareil ---------- */
function hote(){try{var h=window.parent;return(h&&h!==window&&typeof h.getJSON==='function'&&typeof h.setJSON==='function')?h:null;}catch(e){return null;}}
function lireBrut(){var h=hote(),v;
  if(h){try{v=h.getJSON(CLE,[]);}catch(e){v=[];}}
  else{try{v=JSON.parse(localStorage.getItem(LOCAL)||'[]');}catch(e){v=[];}}
  return Array.isArray(v)?v.filter(function(a){return a&&a.id;}):[];}
function tous(){ if(!cache) cache=lireBrut(); return cache; }
function invalidate(){cache=null;try{document.dispatchEvent(new CustomEvent('mgt-listing-changed'));}catch(e){globalThis.__mgtC&&globalThis.__mgtC(136,e)}}
/* V4.7.1_A3 : remplacement d'articles entiers (prix d'achat chargés depuis la base centrale ou effacés), sans fusion d'historique */
/* GTM : le Listing est partagé dans Firebase entre tous les appareils (pas de copie locale par appareil ni de base Supabase
   « mgt_lp_* »). Effacer ici les prix d'achat d'un appareil « non autorisé » les effacerait pour tout le monde : refusé.
   Le masquage à l'écran selon le droit « Commandes – prix : voir » (A3) reste actif. */
dm.listingRemplacerA3=async function(list){try{console.info('[A3 GTM] remplacement refusé ('+((list||[]).length)+' article(s)) : Listing partagé GTM');}catch(e){}return 0;};
async function ecrire(liste){
  var h=hote();
  if(h){
    if(typeof attendreSyncPrete==='function'){var pret=await attendreSyncPrete(h,'crm_listing',25000);if(!pret)throw new Error('Synchronisation pas encore prête : réessayez dans quelques secondes.');}
    var ok;try{ok=h.setJSON(CLE,liste);}catch(e){ok=false;}
    if(ok===false) throw new Error('Enregistrement refusé (données pas encore chargées ou droits insuffisants).');
  } else { try{localStorage.setItem(LOCAL,JSON.stringify(liste));}catch(e){throw new Error('Enregistrement impossible sur cet appareil.');} }
  cache=liste; try{document.dispatchEvent(new CustomEvent('mgt-listing-changed'));}catch(e){}
}
function lireMeta(){var h=hote(),v=null;
  if(h){try{v=h.getJSON(CLE_META,null);}catch(e){v=null;}}
  else{try{v=JSON.parse(localStorage.getItem(LOCAL_META)||'null');}catch(e){v=null;}}
  return v&&typeof v==='object'?v:{};}
async function ecrireMeta(m){var h=hote();
  if(h){if(typeof attendreSyncPrete==='function')await attendreSyncPrete(h,'crm_listing_meta',25000);var ok;try{ok=h.setJSON(CLE_META,m);}catch(e){ok=false;}if(ok===false)throw new Error('Enregistrement refusé (droits insuffisants).');}
  else localStorage.setItem(LOCAL_META,JSON.stringify(m));}
async function settingGet(k){return clone(lireMeta()[k]);}
async function settingSet(k,v){var m=clone(lireMeta())||{};m[k]=v;await ecrireMeta(m);}
/* autre appareil : données reçues de Firebase */
window.addEventListener('message',function(ev){if(ev&&ev.data&&ev.data.type==='gtm-mgt-data-updated'){cache=null;}});

/* ---------- forme complète d'un article (lecture) / forme compacte (enregistrement) ---------- */
function complet(s){
  var a=Object.assign({notes:'',devise:'EUR',dateMajPrecision:'jour',famille:'',sousFamille:''},clone(s));
  ['prixCatalogue','remise','prixAchat','prixVente'].forEach(function(f){if(a[f]===undefined)a[f]=null;});
  a.anomalies=(a.anomalies||[]).map(function(x){return Object.assign({traitee:false},x);});
  if(!a.excel&&a.xl) a.excel={fichier:'Listing_Machines_et_Pieces.xlsx',ligne:a.xl,regleCalcul:a.xlRegle||null,remiseFormule:a.xlRemise==null?null:a.xlRemise};
  if(!Array.isArray(a.historiquePrix)||!a.historiquePrix.length){
    a.historiquePrix=[{id:'px_init_'+a.id,dateChangement:a._created_at||a.dateMaj||'',dateEffet:a.dateMaj||'',dateEffetPrecision:a.dateMajPrecision,prixCatalogue:a.prixCatalogue,remise:a.remise,prixAchat:a.prixAchat,prixVente:a.prixVente,devise:a.devise,source:a.xl?'IMPORT_EXCEL':'MANUEL',user:a.xl?'Import du Listing':(a._updated_by||''),note:a.xl?'Import initial — ligne Excel '+a.xl:'Création',implicite:true}];
  }
  if(!Array.isArray(a.journal)) a.journal=[];
  if(!a.journal.length&&a.xl) a.journal=[{ts:a._created_at||'',user:'Import du Listing',action:'IMPORT',detail:'Importé depuis le Listing Excel (ligne '+a.xl+')'}];
  return a;
}
function compact(a){
  var o={};
  ['id','groupe','marque','categorie','famille','sousFamille','reference','designation','notes','prixCatalogue','remise','prixAchat','prixVente','devise','dateMaj','dateMajPrecision','xl','xlRegle','xlRemise','_created_at','_updated_at','_updated_by','_origin','_deleted_at','_deleted_by'].forEach(function(k){var v=a[k];if(v===undefined||v===null||v==='')return;if(k==='devise'&&v==='EUR')return;if(k==='dateMajPrecision'&&v==='jour')return;o[k]=v;});
  if(a.excel&&!o.xl&&a.excel.ligne){o.xl=a.excel.ligne;if(a.excel.regleCalcul)o.xlRegle=a.excel.regleCalcul;if(a.excel.remiseFormule!=null)o.xlRemise=a.excel.remiseFormule;}
  if(Array.isArray(a.anomalies)&&a.anomalies.length) o.anomalies=a.anomalies.map(function(x){var y={code:x.code,detail:x.detail};if(x.traitee){y.traitee=true;y.traiteeLe=x.traiteeLe||null;y.traiteePar=x.traiteePar||null;}return y;});
  var h=(a.historiquePrix||[]).filter(function(e){return e&&!e.implicite;});
  if(h.length){ /* premier changement : la ligne implicite (prix importé) devient réelle */
    var imp=(a.historiquePrix||[]).filter(function(e){return e&&e.implicite;})[0];
    if(imp){imp=Object.assign({},imp);delete imp.implicite;h=[imp].concat(h);}
    o.historiquePrix=h;}
  var j=(a.journal||[]).filter(function(e){return e&&e.action!=='IMPORT';});
  if(j.length) o.journal=j;
  return o;
}
/* écriture groupée (dm.listingEnLot) : beaucoup de modifications, une seule écriture à la fin */
var LOT=null;
function getArtBrut(id){var l=LOT||tous();for(var i=0;i<l.length;i++)if(l[i].id===String(id))return l[i];return null;}
async function getArt(id){var s=getArtBrut(id);return s?complet(s):null;}
async function putArt(a){var c=compact(a),l=LOT||tous().slice(),k=l.findIndex(function(x){return x.id===c.id;});if(k>=0)l[k]=c;else l.push(c);if(LOT)return;await ecrire(l);}
dm.listingEnLot=async function(fn){if(LOT)return fn();LOT=tous().slice();var ok=false,r;try{r=await fn();ok=true;}finally{var l=LOT;LOT=null;if(ok)await ecrire(l);}return r;};
async function delArt(id){await ecrire(tous().filter(function(x){return x.id!==String(id);}));}

/* ---------- import : fichier du CRM de l'associé (Listing intégré) ou sauvegarde du Listing ---------- */
function depuisLigneExcel(cols,row,ts){
  var r={};cols.forEach(function(c,i){r[c]=row[i];});
  var a={id:r.id,groupe:r.groupe,marque:r.marque,categorie:r.categorie,famille:r.famille,sousFamille:r.sousFamille,reference:r.reference,designation:r.designation,
    prixCatalogue:r.prixCatalogue,remise:r.remise,prixAchat:r.prixAchat,prixVente:r.prixVente,dateMaj:r.dateMaj,dateMajPrecision:r.dateMajPrecision,
    xl:r.ligneExcel,xlRegle:r.regleCalculExcel||null,xlRemise:r.remiseFormuleExcel==null?null:r.remiseFormuleExcel,
    anomalies:(r.anomalies||[]).map(function(x){return {code:x[0],detail:x[1]};}),_created_at:ts,_updated_at:ts,_updated_by:'Import du Listing',_origin:'IMPORT_EXCEL'};
  return compact(a);
}
/* texte d'un fichier → {articles (forme compacte), source} */
dm.listingLireFichier=function(texte){
  var t=String(texte||''), seed=null;
  var m=/<script[^>]*id=["']mgt-v468-listing-seed["'][^>]*>([\s\S]*?)<\/script>/i.exec(t);
  if(m){try{seed=JSON.parse(m[1]);}catch(e){throw new Error('Listing illisible dans le fichier du CRM.');}}
  else { try{var o=JSON.parse(t);if(o&&o.format==='mgt-listing-seed')seed=o;else if(o&&o.type==='listing'&&Array.isArray(o.articles))return {articles:o.articles.filter(function(a){return a&&a.id;}).map(function(a){return compact(complet(a));}),source:'sauvegarde du Listing'+(o.exportedAt?' du '+String(o.exportedAt).slice(0,10):''),regles:Array.isArray(o.rules)?o.rules:null};}catch(e){} }
  if(!seed||!Array.isArray(seed.rows)||!Array.isArray(seed.cols)) throw new Error('Fichier non reconnu : choisissez le fichier HTML du CRM (V4.6.8 ou plus récent) ou une sauvegarde du Listing (.json).');
  var ts=nowIso(), arts=seed.rows.map(function(r){return depuisLigneExcel(seed.cols,r,ts);});
  var ids={};arts.forEach(function(a){ids[a.id]=1;});
  if(Object.keys(ids).length!==arts.length) throw new Error('Identifiants en double dans le fichier.');
  return {articles:arts,source:(seed.meta&&seed.meta.fichier)||'Listing Excel',info:seed.meta||null};
};
/* fusion article par article : ajout des nouveaux, remplacement seulement si le fichier est plus récent */
dm.listingFusionner=async function(lu){
  var cur=tous().slice(), byId={}, add=0, upd=0, kept=0;
  cur.forEach(function(a,i){byId[a.id]=i;});
  lu.articles.forEach(function(a){
    if(!(a.id in byId)){cur.push(a);byId[a.id]=cur.length-1;add++;return;}
    var c=cur[byId[a.id]];
    if(String(a._updated_at||'')>String(c._updated_at||'')&&a._origin!=='IMPORT_EXCEL'){
      var cc=complet(c),aa=complet(a),seen={},h=[];
      cc.historiquePrix.concat(aa.historiquePrix).forEach(function(e){if(e&&!e.implicite&&!seen[e.id]){seen[e.id]=1;h.push(e);}});
      h.sort(function(x,y){return String(x.dateChangement).localeCompare(String(y.dateChangement));});
      var sj={},j=[];cc.journal.concat(aa.journal).forEach(function(e){var k=e.ts+'|'+e.action+'|'+e.detail;if(!sj[k]){sj[k]=1;j.push(e);}});
      cur[byId[a.id]]=compact(Object.assign({},aa,{historiquePrix:h.length?h:aa.historiquePrix,journal:j}));upd++;
    } else kept++;
  });
  if(add||upd) await ecrire(cur);
  var meta=clone(lireMeta())||{};
  if(!meta.seed&&lu.info) meta.seed={date:nowIso(),nb:lu.articles.length,fichier:lu.source,user:who()};
  meta.dernierImport={date:nowIso(),source:lu.source,ajoutes:add,misAJour:upd,conserves:kept,user:who()};
  if(lu.regles&&!meta.price_rules) meta.price_rules=lu.regles;
  await ecrireMeta(meta);
  invalidate();
  return {ajoutes:add,misAJour:upd,conserves:kept};
};
dm.listingSeedIfNeeded=async function(){return {status:tous().length?'deja_importe':'vide'};};
dm.listingSeedInfo=async function(){var m=lireMeta();return m.seed||null;};

/* ---------- lecture ---------- */
dm.listingGetAll=async function(opts){
  opts=opts||{};
  var l=tous().filter(function(a){return opts.deleted?!!a._deleted_at:!a._deleted_at;});
  return opts.raw?l.map(function(a){return Object.assign({notes:'',devise:'EUR',dateMajPrecision:'jour'},a);}):l.map(complet);
};
dm.listingGetArticle=async function(id){return getArt(id);};
dm.listingFindByReference=async function(ref,exceptId){
  var k=str(ref).toLowerCase(); if(!k) return [];
  return tous().filter(function(a){return String(a.reference||'').trim().toLowerCase()===k&&a.id!==exceptId&&!a._deleted_at;}).map(complet);
};
/* recherche texte : référence, désignation, sous-famille, marque, famille */
var nrm=function(s){return String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();};
dm.listingSearch=async function(q,filters){
  filters=filters||{};
  var terms=nrm(q).split(/\s+/).filter(Boolean);
  return tous().filter(function(a){
    if(a._deleted_at) return false;
    if(filters.groupe&&a.groupe!==filters.groupe) return false;
    if(filters.categorie&&a.categorie!==filters.categorie) return false;
    if(!terms.length) return true;
    var hay=nrm([a.reference,a.designation,a.sousFamille,a.marque,a.famille,a.id].join(' | '));
    return terms.every(function(t){return hay.indexOf(t)>=0;});
  }).map(complet);
};
/* prix en vigueur à une date donnée (documents futurs : jamais de recalcul rétroactif) */
dm.listingPriceAt=async function(id,dateIso){
  var a=await getArt(id); if(!a) return null;
  var h=(a.historiquePrix||[]).slice();
  if(!dateIso) return clone(h[h.length-1]||null);
  var t=String(dateIso), best=null;
  h.forEach(function(e){var d=String(e.dateEffet||e.dateChangement||'').slice(0,10); if(d<=t.slice(0,10)) best=e;});
  return clone(best||h[0]||null);
};
/* instantané figé pour une ligne de facture / d'offre */
dm.listingSnapshot=async function(id){
  var a=await getArt(id); if(!a) return null;
  var h=a.historiquePrix||[], last=h[h.length-1]||{};
  return {articleId:a.id,reference:a.reference,designation:a.designation,marque:a.marque,groupe:a.groupe,categorie:a.categorie,
    prixCatalogue:a.prixCatalogue,prixAchat:a.prixAchat,prixVente:a.prixVente,devise:a.devise||'EUR',prixHistoriqueId:last.id||null,figeLe:nowIso()};
};

/* ---------- validation ---------- */
function validate(a){
  var e=[];
  if(GROUPES.indexOf(a.groupe)<0) e.push('Fenêtre (Morgan / Macpi / Autres) invalide');
  if(CATEGORIES.indexOf(a.categorie)<0) e.push('Catégorie invalide');
  if(!str(a.marque)) e.push('Marque obligatoire');
  if(!str(a.reference)) e.push('Référence obligatoire');
  if(!str(a.designation)) e.push('Désignation obligatoire');
  ['prixCatalogue','prixAchat','prixVente'].forEach(function(f){ if(a[f]!=null&&(!Number.isFinite(a[f])||a[f]<0)) e.push('Prix invalide : '+f); });
  if(a.remise!=null&&(!Number.isFinite(a.remise)||a.remise<0||a.remise>1)) e.push('Remise invalide (0 à 100 %)');
  return e;
}
function cleanPatch(p){
  var o={};
  TEXT_FIELDS.forEach(function(f){ if(p[f]!==undefined) o[f]=str(p[f]); });
  if(o.marque) o.marque=o.marque.toUpperCase();
  ['prixCatalogue','prixAchat','prixVente'].forEach(function(f){ if(p[f]!==undefined) o[f]=num(p[f]); });
  if(p.remise!==undefined){ o.remise=num(p.remise); }
  if(p.devise!==undefined) o.devise=str(p.devise)||'EUR';
  return o;
}

/* ---------- création ---------- */
dm.listingCreateArticle=async function(data,opts){
  opts=opts||{};
  var p=cleanPatch(data||{}), ts=nowIso(), u=who();
  var id='ART-'+today().replace(/-/g,'')+'-'+Math.random().toString(36).slice(2,6).toUpperCase();
  while(getArtBrut(id)) id='ART-'+today().replace(/-/g,'')+'-'+Math.random().toString(36).slice(2,6).toUpperCase();
  var a=Object.assign({id:id,groupe:'MORGAN',marque:'',categorie:'MACHINES',famille:'',sousFamille:'',reference:'',designation:'',notes:'',
    prixCatalogue:null,remise:null,prixAchat:null,prixVente:null,devise:'EUR'},p);
  if(!a.famille) a.famille=FAMILLE_DEFAUT[a.categorie]||'';
  var err=validate(a); if(err.length) throw new Error(err.join(' · '));
  var eff=opts.dateEffet||today();
  a.dateMaj=eff; a.dateMajPrecision='jour'; a.anomalies=[];
  a.historiquePrix=[{id:rid('px'),dateChangement:ts,dateEffet:eff,dateEffetPrecision:'jour',prixCatalogue:a.prixCatalogue,remise:a.remise,prixAchat:a.prixAchat,prixVente:a.prixVente,devise:a.devise,source:opts.source||'MANUEL',user:u,note:str(opts.note)||'Création'}];
  a.journal=[{ts:ts,user:u,action:'CREATION',detail:'Article créé'}];
  a._created_at=ts; a._updated_at=ts; a._updated_by=u; a._origin='MANUEL';
  await putArt(a); return complet(compact(a));
};

/* ---------- modification (prix => nouvelle ligne d'historique datée) ---------- */
dm.listingUpdateArticle=async function(id,patch,opts){
  opts=opts||{};
  var a=await getArt(id); if(!a) throw new Error('Article introuvable : '+id);
  if(a._deleted_at) throw new Error('Article supprimé : restaurez-le avant de le modifier');
  var p=cleanPatch(patch||{}), ts=nowIso(), u=who();
  var next=Object.assign({},a,p);
  var err=validate(next); if(err.length) throw new Error(err.join(' · '));
  var changes={};
  TEXT_FIELDS.forEach(function(f){ if(p[f]!==undefined&&str(a[f])!==p[f]) changes[f]=[a[f]==null?'':a[f],p[f]]; });
  var priceChanged=PRICE_FIELDS.some(function(f){return p[f]!==undefined&&(a[f]==null?null:a[f])!==(p[f]==null?null:p[f]);});
  if(!Object.keys(changes).length&&!priceChanged) return a;
  if(priceChanged){
    var eff=opts.dateEffet||today(), prev={};
    PRICE_FIELDS.forEach(function(f){prev[f]=a[f]==null?null:a[f];});
    next.historiquePrix=(a.historiquePrix||[]).concat([{id:rid('px'),dateChangement:ts,dateEffet:eff,dateEffetPrecision:'jour',
      prixCatalogue:next.prixCatalogue,remise:next.remise,prixAchat:next.prixAchat,prixVente:next.prixVente,devise:next.devise||'EUR',
      precedent:prev,source:opts.source||'MANUEL',user:u,note:str(opts.note)}]);
    if(!opts.keepDateMaj){next.dateMaj=eff; next.dateMajPrecision='jour';} /* V4.6.9H : la standardisation garde la date du tarif */
    PRICE_FIELDS.forEach(function(f){ if(p[f]!==undefined&&prev[f]!==p[f]) changes[f]=[prev[f],p[f]]; });
  }
  next.journal=(a.journal||[]).concat([{ts:ts,user:u,action:'MODIFICATION',detail:Object.keys(changes).join(', '),champs:changes,note:str(opts.note)}]);
  next._updated_at=ts; next._updated_by=u;
  await putArt(next); return complet(compact(next));
};
/* anomalie marquée traitée / non traitée (la trace est conservée) */
dm.listingSetAnomalyStatus=async function(id,code,traitee){
  var a=await getArt(id); if(!a) throw new Error('Article introuvable');
  var ts=nowIso(),u=who(),hit=false;
  (a.anomalies||[]).forEach(function(x){ if(x.code===code){x.traitee=!!traitee; x.traiteeLe=traitee?ts:null; x.traiteePar=traitee?u:null; hit=true;} });
  if(!hit) return a;
  a.journal=(a.journal||[]).concat([{ts:ts,user:u,action:traitee?'ANOMALIE_TRAITEE':'ANOMALIE_ROUVERTE',detail:code}]);
  a._updated_at=ts; a._updated_by=u; await putArt(a); return a;
};

/* ---------- corbeille / restauration / suppression définitive ---------- */
dm.listingSoftDelete=async function(id,reason){
  var a=await getArt(id); if(!a) throw new Error('Article introuvable');
  var ts=nowIso(),u=who();
  a._deleted_at=ts; a._deleted_by=u; a._updated_at=ts; a._updated_by=u;
  a.journal=(a.journal||[]).concat([{ts:ts,user:u,action:'SUPPRESSION',detail:str(reason)||'Placé dans la corbeille'}]);
  await putArt(a); return true;
};
dm.listingRestore=async function(id){
  var a=await getArt(id); if(!a) throw new Error('Article introuvable');
  var ts=nowIso(),u=who();
  delete a._deleted_at; delete a._deleted_by; a._updated_at=ts; a._updated_by=u;
  a.journal=(a.journal||[]).concat([{ts:ts,user:u,action:'RESTAURATION',detail:'Restauré depuis la corbeille'}]);
  await putArt(a); return true;
};
dm.listingPermanentDelete=async function(id){
  var a=getArtBrut(id); if(!a) return false;
  if(!a._deleted_at) throw new Error('Placez d\'abord l\'article dans la corbeille');
  await delArt(id); return true;
};

/* ---------- règles de prix : PROPOSITIONS uniquement, jamais appliquées automatiquement ---------- */
var DEFAULT_RULES=[
  {id:'R_MORGAN_MACH',label:'Morgan – Machines (et logiciels, services)',groupe:'MORGAN',categories:['MACHINES','LOGICIELS','SERVICES'],achat:{mode:'pct_catalogue',valeur:0.65},vente:{mode:'pct_catalogue',valeur:1.25},actif:true,origine:'Excel'},
  {id:'R_MORGAN_PIECES',label:'Morgan – Pièces / Maintenance',groupe:'MORGAN',categories:['PIECES'],achat:{mode:'pct_catalogue',valeur:0.75},vente:{mode:'pct_catalogue',valeur:1.25},actif:true,origine:'Excel'},
  {id:'R_MACPI',label:'Macpi – Machines et pièces',groupe:'MACPI',categories:['MACHINES','PIECES','LOGICIELS','SERVICES'],achat:{mode:'remise_catalogue',valeur:0.40},vente:{mode:'coef_achat',valeur:2},actif:true,origine:'Excel'},
  {id:'R_AUTRES',label:'Autres marques',groupe:'AUTRES',categories:['MACHINES','PIECES','LOGICIELS','SERVICES'],achat:{mode:'remise_catalogue',valeur:0.40},vente:{mode:'coef_achat',valeur:2},actif:true,origine:'Proposition'}
];
dm.listingDefaultRules=function(){return clone(DEFAULT_RULES);};
dm.listingGetRules=async function(){var r=await settingGet('price_rules');return Array.isArray(r)?r:clone(DEFAULT_RULES);};
dm.listingSaveRules=async function(rules){
  if(!Array.isArray(rules)) throw new Error('Règles invalides');
  rules.forEach(function(r){ if(!r.id) r.id=rid('R'); if(!Number.isFinite(Number(r.achat&&r.achat.valeur))||!Number.isFinite(Number(r.vente&&r.vente.valeur))) throw new Error('Valeur de règle invalide : '+(r.label||r.id)); });
  await settingSet('price_rules',clone(rules)); return true;
};
function round2(n){return n==null?null:Math.round(n*100)/100;}
dm.listingPropose=function(a,rules){
  var r=(rules||DEFAULT_RULES).find(function(x){return x.actif!==false&&x.groupe===a.groupe&&(x.categories||[]).indexOf(a.categorie)>=0;});
  if(!r) return {regle:null,prixAchat:null,prixVente:null,explication:'Aucune règle active pour cette fenêtre / catégorie'};
  var cat=num(a.prixCatalogue), ach=null, ven=null, ex=[];
  if(cat==null) return {regle:r,prixAchat:null,prixVente:null,explication:'Prix catalogue absent : aucune proposition possible'};
  if(r.achat.mode==='pct_catalogue'){if(r.achat.valeur!=null){ach=cat*r.achat.valeur; ex.push('Achat = catalogue × '+round2(r.achat.valeur*100)+' %');}}
  else { var rem=num(a.remise); if(rem==null&&a.excel&&a.excel.remiseFormule!=null) rem=a.excel.remiseFormule; if(rem==null) rem=r.achat.valeur; if(rem!=null){ach=cat*(1-rem); ex.push('Achat = catalogue × (1 − '+round2(rem*100)+' %)');} }
  if(r.vente.mode==='pct_catalogue'){ven=cat*r.vente.valeur; ex.push('Vente = catalogue × '+round2(r.vente.valeur*100)+' %');}
  else if(ach!=null&&r.vente.valeur!=null){ven=ach*r.vente.valeur; ex.push('Vente = achat × '+r.vente.valeur);}
  return {regle:r,prixAchat:round2(ach),prixVente:round2(ven),explication:ex.join(' · ')};
};

/* ---------- anomalies calculées (non enregistrées) ---------- */
dm.listingLiveFlags=function(a){
  var f=[];
  if(a.prixAchat==null) f.push({code:(a.anomalies||[]).some(function(x){return x.code==='LIEN_EXTERNE_ROMPU';})?'PRIX_ACHAT_A_SAISIR':'SANS_PRIX_ACHAT',detail:'Prix d\'achat non renseigné'});
  if(a.prixVente==null) f.push({code:'SANS_PRIX_VENTE',detail:'Prix de vente non renseigné'});
  if(a.prixCatalogue==null) f.push({code:'SANS_PRIX_CATALOGUE',detail:'Prix catalogue non renseigné'});
  if(a.prixAchat!=null&&a.prixVente!=null&&a.prixVente<a.prixAchat) f.push({code:'VENTE_INFERIEURE_ACHAT',detail:'Prix de vente inférieur au prix d\'achat'});
  return f;
};

/* ---------- sauvegarde du Listing (même format que chez l'associé) ---------- */
dm.listingExportData=async function(){
  return {app:'MGT SARL CRM',type:'listing',version:'GTM',exportedAt:nowIso(),exportedBy:who(),seed:lireMeta().seed||null,rules:await dm.listingGetRules(),articles:tous().map(complet)};
};
dm.listingImportData=async function(data){
  if(!data||data.type!=='listing'||!Array.isArray(data.articles)) throw new Error('Fichier non reconnu (sauvegarde Listing attendue)');
  return dm.listingFusionner({articles:data.articles.filter(function(a){return a&&a.id;}).map(function(a){return compact(complet(a));}),source:'sauvegarde du Listing',regles:Array.isArray(data.rules)?data.rules:null});
};

dm.listingStats=async function(){
  var l=tous(), s={total:0,groupes:{},supprimes:0};
  GROUPES.forEach(function(g){s.groupes[g]={total:0,categories:{MACHINES:0,PIECES:0,LOGICIELS:0,SERVICES:0},marques:{}};});
  l.forEach(function(a){if(a._deleted_at){s.supprimes++;return;}s.total++;var g=s.groupes[a.groupe]; if(!g) return; g.total++; if(g.categories[a.categorie]!=null) g.categories[a.categorie]++; g.marques[a.marque]=(g.marques[a.marque]||0)+1;});
  return s;
};

window.MGT_LISTING={version:'GTM',CLE:CLE,GROUPES:GROUPES,CATEGORIES:CATEGORIES,FAMILLE_DEFAUT:FAMILLE_DEFAUT};
})();
