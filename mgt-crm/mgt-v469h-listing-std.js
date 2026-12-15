/* =====================================================================
   MGT CRM V4.6.9H — LISTING : PRIX DE VENTE STANDARD = PRIX CATALOGUE
   Decision du client (09/11/2026) :
   - le prix de vente standard d'un article est son prix catalogue ; l'ancien prix de vente
     calcule avec un coefficient (catalogue x %, achat x coefficient) est abandonne ;
   - les articles sans prix catalogue n'ont plus de prix de vente : ils sont signales
     « Prix catalogue a saisir » (59 articles du fichier Excel) ;
   - le prix reste modifiable ligne par ligne sur l'offre de prix et sur la facture.
   Mise en oeuvre :
   - au demarrage, chaque article dont le prix de vente differe du prix catalogue est mis a
     jour par la fonction d'origine (dm.listingUpdateArticle) : nouvelle entree DATEE de
     l'historique des prix (source STANDARDISATION) ; l'ancien prix reste dans l'historique et
     dans l'origine Excel (aucune donnee supprimee) ; la date du tarif de l'article (date de
     mise a jour issue du fichier Excel) est conservee, car ni le catalogue ni l'achat ne changent ;
   - creation / modification / restauration / import : le prix de vente suit le catalogue ;
   - proposition de prix et regles : la vente = prix catalogue (le prix d'achat garde ses regles) ;
   - offres et factures existantes inchangees (lignes figees) ; les nouvelles lignes reprennent
     le prix standard.
   Le Listing est local a chaque appareil : la mise a jour se fait sur chaque appareil a l'ouverture.
   V4.6.9V2 — REGLES DE PRIX MORGAN (decision du client, articles de la fenetre Morgan seulement) :
     Machines  : achat = catalogue - 35 % ; vente = catalogue
     Pieces    : achat = catalogue - 25 % ; vente = catalogue + 25 %
     Logiciels : achat = catalogue - 25 % ; vente = catalogue
     Services  : inchanges (hors calcul de marge, V4.6.9S).
   Appliquees a l'ouverture (une fois par article, historique DATE, ancien prix conserve), a la creation,
   a la modification, a la restauration et a l'import d'un article Morgan ; propositions de prix alignees.
   Les autres fenetres (Macpi, Autres) sont inchangees. Offres et factures existantes : prix figes.
   ===================================================================== */
(function(){
'use strict';
var VERSION='V4.6.9H';
if(typeof dm==='undefined'||typeof dm.listingUpdateArticle!=='function'){console.error('[LISTING '+VERSION+'] Listing introuvable');return;}
function num(v){if(v==null||v==='')return null;var n=typeof v==='number'?v:Number(String(v).replace(/\s/g,'').replace(',','.'));return Number.isFinite(n)?n:null;}
function fmt(n){return n==null?'vide':Number(n).toLocaleString('fr-FR',{minimumFractionDigits:2,maximumFractionDigits:2})+' €';}
var base={create:dm.listingCreateArticle,update:dm.listingUpdateArticle,restore:dm.listingRestore,importData:dm.listingImportData,propose:dm.listingPropose,getRules:dm.listingGetRules,saveRules:dm.listingSaveRules,flags:dm.listingLiveFlags};
var NOTE='Prix de vente standard = prix catalogue (V4.6.9H)';
/* --- V4.6.9V2 : regles de prix Morgan --- */
var MORGAN={MACHINES:{achat:0.65,vente:1,label:'Machines',txt:'achat = catalogue − 35 % ; vente = catalogue'},PIECES:{achat:0.75,vente:1.25,label:'Pièces',txt:'achat = catalogue − 25 % ; vente = catalogue + 25 %'},LOGICIELS:{achat:0.75,vente:1,label:'Logiciels',txt:'achat = catalogue − 25 % ; vente = catalogue'}}; /* GTM : valeurs d'achat gardées (Listing partagé GTM, pas de base centrale séparée) */
function r2(n){return n==null?null:Math.round((n+Number.EPSILON)*100)/100;}
function isSvc(a){try{return !!(window.MGT_LINES&&MGT_LINES.isService&&MGT_LINES.isService(a));}catch(e){return false;}}
function morganRule(a){if(!a||String(a.groupe||'').trim().toUpperCase()!=='MORGAN') return null; var r=MORGAN[String(a.categorie||'').trim().toUpperCase()]; return (r&&!isSvc(a))?r:null;}
function targetPV(a,cat){if(cat==null) return null; var r=morganRule(a); return r?r2(cat*r.vente):cat;}
function targetPA(a,cat){var r=morganRule(a); return (r&&cat!=null&&r.achat!=null)?r2(cat*r.achat):undefined;} /* undefined : pas de regle, prix d'achat inchange */
function morganNote(a,old){var r=morganRule(a); return 'Règles de prix Morgan V4.6.9V2 ('+r.label+') : '+r.txt+' — ancien achat : '+fmt(old.pa)+' ; ancienne vente : '+fmt(old.pv);}

/* --- creation et modification : le prix de vente suit le prix catalogue --- */
dm.listingCreateArticle=function(data,opts){data=Object.assign({},data||{});var c0=num(data.prixCatalogue);data.prixVente=targetPV(data,c0);var a0=targetPA(data,c0);if(a0!==undefined)data.prixAchat=a0;return base.create.call(this,data,opts);};
dm.listingUpdateArticle=async function(id,patch,opts){patch=Object.assign({},patch||{});
  var a=await dm.listingGetArticle(id), m=Object.assign({},a||{},patch), cat=patch.prixCatalogue!==undefined?num(patch.prixCatalogue):(a?num(a.prixCatalogue):null);
  patch.prixVente=targetPV(m,cat); var pa=targetPA(m,cat); if(pa!==undefined) patch.prixAchat=pa; /* V4.6.9V2 : regles Morgan */
  return base.update.call(this,id,patch,opts);};
function needs(a){var cat=num(a.prixCatalogue),pv=num(a.prixVente),pa=num(a.prixAchat),tv=targetPV(a,cat),ta=targetPA(a,cat);return tv!==pv||(ta!==undefined&&ta!==pa);}
async function standardizeOne(a){var cat=num(a.prixCatalogue),pv=num(a.prixVente),pa=num(a.prixAchat),tv=targetPV(a,cat),ta=targetPA(a,cat),r=morganRule(a);
  if(!needs(a))return 0;
  if(r&&(ta!==undefined&&ta!==pa||r.vente!==1)){var patch={};if(tv!==pv)patch.prixVente=tv;if(ta!==undefined&&ta!==pa)patch.prixAchat=ta;
    await base.update.call(dm,a.id,patch,{keepDateMaj:true,source:'REGLE_MORGAN',note:morganNote(a,{pa:pa,pv:pv})});state.morgan++;return 1;}
  await base.update.call(dm,a.id,{prixVente:cat},{keepDateMaj:true,source:'STANDARDISATION',note:NOTE+(pv!=null?' — ancien prix de vente calculé : '+fmt(pv):'')+(cat==null?' — prix catalogue à saisir':'')});return 1;}
if(typeof base.restore==='function')dm.listingRestore=async function(id){var r=await base.restore.apply(this,arguments);try{var a=await dm.listingGetArticle(id);if(a)await standardizeOne(a);}catch(e){console.warn('[LISTING] standardisation',e);}return r;};
if(typeof base.importData==='function')dm.listingImportData=async function(){var r=await base.importData.apply(this,arguments);try{await standardizeAll();}catch(e){console.warn('[LISTING] standardisation',e);}return r;};

/* --- propositions et regles : vente = prix catalogue --- */
/* GTM : l'import passe par dm.listingFusionner (fichier du CRM ou sauvegarde) */
if(typeof dm.listingFusionner==='function'){var baseFus=dm.listingFusionner;dm.listingFusionner=async function(){var r=await baseFus.apply(this,arguments);try{await standardizeAll();}catch(e){console.warn('[LISTING] standardisation',e);}return r;};}
dm.listingPropose=function(a,rules){var p=base.propose.call(this,a,rules);var cat=num(a&&a.prixCatalogue),mr=morganRule(a);
  if(mr){return Object.assign({},p,{regle:{id:'R_MORGAN_'+String(a.categorie).toUpperCase(),label:'Morgan – '+mr.label+' (V4.6.9V2)'},prixAchat:(cat==null||mr.achat==null)?null:r2(cat*mr.achat),prixVente:targetPV(a,cat),explication:cat==null?'Prix catalogue absent : aucune proposition possible':'Règle Morgan '+mr.label+' : '+mr.txt});}
  p.prixVente=cat;p.explication=String(p.explication||'').split(' · ').filter(function(x){return !/^Vente/.test(x);}).concat(cat==null?[]:['Vente = prix catalogue (prix standard)']).join(' · ');return p;};
function forceRules(r){var out=(r||[]).filter(function(x){return String(x.groupe||'').toUpperCase()!=='MORGAN';}).map(function(x){return Object.assign({},x,{vente:{mode:'pct_catalogue',valeur:1}});});
  /* V4.6.9V2 : regles Morgan fixees par le client */
  return [{id:'R_MORGAN_MACH',label:'Morgan – Machines',groupe:'MORGAN',categories:['MACHINES'],achat:{mode:'pct_catalogue',valeur:0.65},vente:{mode:'pct_catalogue',valeur:1},actif:true,origine:'Client V4.6.9V2'},
    {id:'R_MORGAN_PIECES',label:'Morgan – Pièces',groupe:'MORGAN',categories:['PIECES'],achat:{mode:'pct_catalogue',valeur:0.75},vente:{mode:'pct_catalogue',valeur:1.25},actif:true,origine:'Client V4.6.9V2'},
    {id:'R_MORGAN_LOG',label:'Morgan – Logiciels',groupe:'MORGAN',categories:['LOGICIELS'],achat:{mode:'pct_catalogue',valeur:0.75},vente:{mode:'pct_catalogue',valeur:1},actif:true,origine:'Client V4.6.9V2'}].concat(out);}
if(typeof base.getRules==='function')dm.listingGetRules=async function(){return forceRules(await base.getRules.apply(this,arguments));};
if(typeof base.saveRules==='function')dm.listingSaveRules=function(rules){return base.saveRules.call(this,forceRules(rules));};
if(typeof base.defaultRules==='undefined'&&typeof dm.listingDefaultRules==='function'){var bd=dm.listingDefaultRules;dm.listingDefaultRules=function(){return forceRules(bd.apply(this,arguments));};}

/* --- signalement : « Prix catalogue a saisir » (remplace « sans prix de vente ») --- */
dm.listingLiveFlags=function(a){var f=base.flags.call(this,a);if(num(a&&a.prixCatalogue)==null)f=f.filter(function(x){return x.code!=='SANS_PRIX_VENTE';}).map(function(x){return x.code==='SANS_PRIX_CATALOGUE'?{code:x.code,detail:'Prix catalogue à saisir : il fixe le prix de vente standard'}:x;});return f;};

/* --- mise a jour des articles existants (a l'ouverture, une seule fois par article) --- */
var state={running:false,done:false,changed:0,cleared:0,morgan:0,at:null};
/* GTM : le Listing est partagé (Firebase) : on attend les données à jour, puis tout est écrit en UNE fois
   (dm.listingEnLot) ; seulement pour un compte qui peut modifier le Listing (les autres lisent le résultat). */
function hote(){try{var x=window.parent;return(x&&x!==window&&typeof x.getJSON==='function')?x:null;}catch(e){return null;}}
function peutModifier(){try{return typeof window.CRM_CAN!=='function'||window.CRM_CAN('stock','edit');}catch(e){return false;}}
async function standardizeAll(){if(state.running)return state;if(hote()&&!window.CRM_USER)return state;if(!peutModifier())return state;
  state.running=true;var mute=function(e){e.stopImmediatePropagation();};
  document.addEventListener('mgt-listing-changed',mute,true);
  try{var hx=hote();if(hx&&typeof attendreSyncPrete==='function'&&!(await attendreSyncPrete(hx,'crm_listing',25000))){state.running=false;document.removeEventListener('mgt-listing-changed',mute,true);return state;}
    var all=await dm.listingGetAll({raw:true}),todo=all.filter(needs),ch=0,cl=0;
    var lot=typeof dm.listingEnLot==='function'?dm.listingEnLot.bind(dm):function(fn){return fn();};
    await lot(async function(){for(var i=0;i<todo.length;i++){var a=todo[i];if(await standardizeOne(a)){ch++;if(num(a.prixCatalogue)==null)cl++;}}});
    state.changed+=ch;state.cleared+=cl;state.at=new Date().toISOString();state.done=true;
    if(ch){try{await dbSet('sync_logs',null,{timestamp:state.at,level:'info',message:'Listing : prix de vente standardisés (= prix catalogue)',details:ch+' article(s) mis à jour, dont '+cl+' sans prix catalogue et '+state.morgan+' selon les règles Morgan V4.6.9V2',category:'listing',device_id:(typeof DEVICE_ID!=='undefined'?DEVICE_ID:'')});}catch(e){globalThis.__mgtC&&globalThis.__mgtC(195,e)}}
  }finally{document.removeEventListener('mgt-listing-changed',mute,true);state.running=false;}
  try{document.dispatchEvent(new CustomEvent('mgt-listing-changed'));}catch(e){globalThis.__mgtC&&globalThis.__mgtC(196,e)}
  return state;}

/* --- formulaire d'article : le prix de vente affiche suit la saisie du prix catalogue --- */
function formSync(f){var g=function(k){return f.elements[k]?f.elements[k].value:'';},cat=num(g('prixCatalogue')),a={groupe:g('groupe'),categorie:g('categorie'),reference:g('reference')},v=f.elements.prixVente,pa=f.elements.prixAchat,r=morganRule(a),fr=function(n){return n==null?'':String(n);};
  if(v)v.value=r?fr(targetPV(a,cat)):g('prixCatalogue'); if(r&&pa&&cat!=null)pa.value=fr(targetPA(a,cat));
  [v,pa].forEach(function(el){if(!el)return;el.readOnly=!!r;el.title=r?'Règle Morgan '+r.label+' (V4.6.9V2) : '+r.txt:'';});
  [[v,r&&r.vente!==1?'Prix de vente (règle Morgan : catalogue + 25 %)':null],[pa,r?(r.achat==null?'Prix d\'achat (interne)':'Prix d\'achat (interne, règle Morgan : catalogue − '+Math.round((1-r.achat)*100)+' %)'):null]].forEach(function(x){var el=x[0];if(!el||!el.id)return;var sp=document.querySelector('label[for="'+el.id+'"]');if(!sp)return;if(sp.getAttribute('data-l0')==null)sp.setAttribute('data-l0',sp.textContent);sp.textContent=x[1]||sp.getAttribute('data-l0');});
  setTimeout(function(){var h=document.getElementById('lsPropose');if(!h||!r)return;h.innerHTML='<span><b>Règle Morgan '+r.label+'</b> appliquée automatiquement à l’enregistrement : '+(cat==null?'prix catalogue à saisir':(window.MGT_A3_PA?'achat '+fmt(targetPA(a,cat))+' · ':'')+'vente '+fmt(targetPV(a,cat)))+'<br><span class="lsSmall">'+r.txt+' (règles de prix Morgan V4.6.9V2).</span></span>';},0);}
document.addEventListener('input',function(e){var t=e.target;if(!t||!t.form||t.form.getAttribute('data-ls-form')!=='article'||['prixCatalogue','groupe','categorie','reference'].indexOf(t.name)<0)return;formSync(t.form);});
document.addEventListener('change',function(e){var t=e.target;if(!t||!t.form||t.form.getAttribute('data-ls-form')!=='article'||['groupe','categorie'].indexOf(t.name)<0)return;formSync(t.form);});
/* a l'ouverture du formulaire d'un article Morgan : prix d'achat et de vente en lecture seule (calcules par la regle) */
new MutationObserver(function(){var f=document.querySelector('form[data-ls-form="article"]');if(f&&!f.__mgtMorgan){f.__mgtMorgan=1;try{var r=morganRule({groupe:f.elements.groupe&&f.elements.groupe.value,categorie:f.elements.categorie&&f.elements.categorie.value,reference:f.elements.reference&&f.elements.reference.value});if(r)formSync(f);}catch(x){globalThis.__mgtC&&globalThis.__mgtC(197,x)}}}).observe(document.documentElement,{childList:true,subtree:true});

var ready=standardizeAll().catch(function(e){console.error('[LISTING '+VERSION+'] standardisation',e);});
window.MGT_LISTING_STD={version:VERSION,revision:'V4.6.9V2',morgan:{rules:MORGAN,rule:morganRule,achat:targetPA,vente:targetPV},ready:ready,state:function(){return Object.assign({},state);},standardizeAll:standardizeAll};
})();
