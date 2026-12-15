/* V4.7.1_A14 : Assistant MGT — statistiques libres (maquette validée : « Ok je la valide »).
   Une question = QUOI (CA, quantités, offres, taux de transformation, tâches, visites, SAV…) × PAR (marque, catégorie, famille, article,
   client, commercial, type de tâche, mois…) × FILTRES (pièces, MACPI, de Sana, client…) × PÉRIODE × COMPARAISON (« comparé à 2025 »).
   - Sans IA : mots-clés et synonymes ; si la question peut se lire de plusieurs façons, les lectures possibles sont proposées.
   - Lecture seule : aucune écriture (ni DataManager, ni Supabase, ni stockage de l'appareil). Le Listing est seulement lu (marque, catégorie, famille).
   - Selon les droits : chaque source exige le droit « voir » de son module ; la marge exige le droit « prix d'achat » (A3).
   - Mêmes règles de calcul que l'A13 et les modules (montants des offres, résultat, lien offre → facture, tâches terminées…).
   Définitions validées : part des pièces par marque = part du CA pièces (quantités en 2e colonne) ;
   tâches de bureau = Administratif, Rapport, Présentation, Mailing, Email ; taux = visites terminées ÷ tâches de bureau de la période.
   V4.7.1_A14B (4 points validés : « Validé les 4 points / ok rajouter ça facture ») :
   1. taux de vente par article : toutes les références (qté, part, CA, part, factures, clients, comparaison N-1), tri CA ou quantités, export ;
   2. une référence précise : parts dans sa marque / catégorie / total, ventes par mois, dernière vente, prix moyen facturé / prix du Listing
      (prix d'achat seulement avec le droit « prix d'achat ») ;
   3. articles du Listing vendus : X / N articles actifs, par marque et catégorie, liste des jamais vendus (export) ;
   4. classement des clients par visites (terminées, prévues, réalisation, dernière visite, commercial ; CA facturé avec le droit Facturation).
   Articles existants = lignes de factures reliées au Listing (identifiant ou référence) ; lignes manuelles = « hors Listing » ;
   factures sans lignes = non ventilables (la réponse le dit). */
(function(){'use strict';
var VERSION='V4.7.1_A14B';
var T=null;function outils(){if(!T){var m=window.MGT_A13_ASSISTANT;T=m&&m.outils||null;}return T;}

/* ---------- petits outils ---------- */
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(m){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m];});}
function nrm(s){return String(s==null?'':s).normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[’']/g,' ').replace(/[^a-z0-9]+/g,' ').trim();}
function num(v){if(v==null||v==='')return null;var n=typeof v==='number'?v:Number(String(v).replace(/\s/g,'').replace(',','.').replace(/[^0-9.\-]/g,''));return Number.isFinite(n)?n:null;}
function up(s){return String(s==null?'':s).trim().toUpperCase();}
function refKey(s){return nrm(s).replace(/ /g,'');}
function pad(n){return (n<10?'0':'')+n;}
function iso(d){return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());}
function today(){return iso(new Date());}
function nb(n){return Number(n||0).toLocaleString('fr-FR');}
function eur0(n){return n==null||!Number.isFinite(Number(n))?'—':Math.round(Number(n)).toLocaleString('fr-FR')+' €';}
function p1(x){return (Math.round(x*10)/10).toLocaleString('fr-FR',{minimumFractionDigits:1,maximumFractionDigits:1});}
function pc(x){return x==null||!Number.isFinite(x)?'—':p1(x)+' %';}
function pc0(x){return x==null||!Number.isFinite(x)?'—':Math.round(x)+' %';}
function frD(s){var m=/^(\d{4})-(\d{2})-(\d{2})/.exec(String(s||''));return m?m[3]+'/'+m[2]+'/'+m[1]:'—';}
function jours(a,b){var x=Date.parse(String(a).slice(0,10)+'T00:00:00'),y=Date.parse(String(b).slice(0,10)+'T00:00:00');return (Number.isFinite(x)&&Number.isFinite(y))?Math.round((y-x)/86400000):null;}
function isoDe(v){if(!v)return '';var m=/^(\d{4})-(\d{2})-(\d{2})/.exec(String(v));if(m)return m[0];try{var d=typeof parseDateValue==='function'?parseDateValue(v):null;return d&&!isNaN(d)?iso(d):'';}catch(e){return '';}}
function dans(d,P){return !P||(!!d&&d>=P.du&&d<=P.au);}
var MOIS_FR=['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'];
var MOIS_C=['jan','fév','mar','avr','mai','jun','jul','aoû','sep','oct','nov','déc'];
var MOIS_N=['janvier','fevrier','mars','avril','mai','juin','juillet','aout','septembre','octobre','novembre','decembre'];
function evo(a,b){return b?(a-b)/Math.abs(b)*100:null;}
function fleche(d,u){if(d==null||!Number.isFinite(d))return {t:'—',cls:''};var a=Math.abs(d)<0.05;return {t:(a?'= ':d>0?'▲ ':'▼ ')+p1(Math.abs(d))+(u||''),cls:a?'':d>0?'up':'down'};}

/* ---------- Listing (lecture seule, à la demande) ---------- */
var LST={pret:false,charge:null,parId:{},parRef:{},marques:{},familles:{},arts:[]};
function catListing(v){var n=nrm(v);if(!n)return '';if(/^machine/.test(n))return 'MACHINES';if(/^(piece|pdr|consommable)/.test(n))return 'PIECES';if(/^logiciel/.test(n))return 'LOGICIELS';if(/^(service|intervention|maintenance)/.test(n))return 'SERVICES';if(/^formation/.test(n))return 'FORMATIONS';if(/^commission/.test(n))return 'COMMISSIONS';return 'AUTRES';}
function prechauffer(){if(LST.pret)return Promise.resolve(true);if(LST.charge)return LST.charge;
  LST.charge=(async function(){try{if(typeof dm==='undefined'||!dm||typeof dm.listingGetAll!=='function')return false;var L=await dm.listingGetAll({raw:true});var I={},R={},M={},Fa={},AR=[];
      (Array.isArray(L)?L:[]).forEach(function(a){if(!a||a.deleted||a._deleted_at)return;var e={id:String(a.id||''),r:String(a.reference||'').trim(),m:up(a.marque||a.groupe),c:catListing(a.categorie),f:String(a.famille||'').trim(),d:String(a.designation||'').trim(),pv:num(a.prixVente),pa:num(a.prixAchat)};
        if(!e.id)e.id='ref:'+refKey(a.reference);AR.push(e);
        if(a.id)I[a.id]=e;var k=refKey(a.reference);if(k&&!R[k])R[k]=e;if(e.m)M[nrm(e.m)]=e.m;if(e.f)Fa[nrm(e.f)]=e.f;});
      LST.parId=I;LST.parRef=R;LST.marques=M;LST.familles=Fa;LST.arts=AR;LST.pret=true;return true;}
    catch(e){globalThis.__mgtC&&globalThis.__mgtC(1401,e);return false;}finally{LST.charge=null;}})();return LST.charge;}
document.addEventListener('mgt-listing-changed',function(){LST.pret=false;});

/* ---------- catégories ---------- */
var CATS={MACHINES:'Machines',PIECES:'Pièces',LOGICIELS:'Logiciels',SERVICES:'Services',FORMATIONS:'Formations',COMMISSIONS:'Commissions',AUTRES:'Autres'};
var ORDRE_CAT=['MACHINES','PIECES','LOGICIELS','SERVICES','FORMATIONS','COMMISSIONS','AUTRES'];
function catFacture(t){return {MACHINE:'MACHINES',PIECE:'PIECES',INTERVENTION:'SERVICES',COMMISSION:'COMMISSIONS',FORMATION:'FORMATIONS'}[up(t)]||'AUTRES';}
function catTexte(v){return catListing(v)||'AUTRES';}

/* ---------- sources de données ---------- */
function ventes(){var A=outils(),OF=null,out=[];
  function offreDe(x){var oo=x.f&&x.f.offreOrigine;if(!oo||!oo.offerId)return null;if(!OF){OF={};A.offres().forEach(function(o){if(o.id)OF[A.cid(o.c)+'|'+o.id]=o;});}return OF[A.cid(x.c)+'|'+oo.offerId]||null;}
  A.factures().forEach(function(x){var f=x.f,cond=f.conditions||{},oo=offreDe(x),mF=up(cond.marque||(oo&&oo.marque)||''),com=String(cond.commercial||(oo&&oo.com)||'').trim(),cF=catFacture(f.type);
    var base={x:x,date:x.date,c:x.c,com:com,fid:String(f.id||f.number||'')},L=Array.isArray(f.lignes)?f.lignes:[];
    if(L.length){var tt=L.map(function(l){var t=null;try{t=window.MGT_LINES?MGT_LINES.calcLine(l):null;}catch(e){t=null;}return t||{total:num(l.total)||0,margeTotale:num(l.margeTotale)};});
      var S=tt.reduce(function(s,t){return s+(num(t.total)||0);},0),k=S>0&&x.a>0?x.a/S:1;
      L.forEach(function(l,i){var a=(l.articleId&&LST.parId[l.articleId])||LST.parRef[refKey(l.reference)]||null,srv=false;try{srv=!!(window.MGT_LINES&&MGT_LINES.isService&&MGT_LINES.isService(l));}catch(e){srv=!!l.service;}
        var cat=l.categorie?catListing(l.categorie):a&&a.c?a.c:srv?'SERVICES':cF,mg=num(tt[i].margeTotale);
        out.push({x:x,date:x.date,c:x.c,com:com,fid:base.fid,ligne:true,ht:(num(tt[i].total)||0)*k,qte:num(l.quantite),marge:mg!=null&&num(l.prixAchat)!=null?mg*k:null,
          marque:up(l.marque||(a&&a.m)||mF),cat:cat,famille:(a&&a.f)||'',ref:String(l.reference||'').trim(),des:String(l.designation||(a&&a.d)||'').trim(),art:a});});}
    else out.push({x:x,date:x.date,c:x.c,com:com,fid:base.fid,ligne:false,ht:x.a,qte:null,marge:null,marque:mF,cat:cF,famille:'',ref:'',des:'',art:null});});
  return out;}
function offresS(){var A=outils();return A.offres().map(function(x){var d=String(x.o.sentDate||'').slice(0,10);return {x:x,date:d,c:x.c,com:x.com,marque:up(x.marque),cat:catTexte(x.type||x.o.type),
  ht:x.m.dev==='EUR'?x.m.ht:null,k:x.k,etat:x.etat,p:x.p,fdate:x.f&&x.f.date?String(x.f.date).slice(0,10):''};});}
var GROUPES=[['visite','Visite'],['sav','SAV'],['appel','Appel'],['bureau','Bureau'],['offre','Offre'],['rappel','Rappel / relance'],['autre','Autre']];
var BUREAU={administrative:'Administratif',administratif:'Administratif',rapport:'Rapport',presentation:'Présentation',mailing:'Mailing',email:'Email',mail:'Email'};
function typeTache(t){var n=nrm(t);if(!n)return {g:'autre',l:'Autre'};
  if(/visit/.test(n))return {g:'visite',l:'Visite'};if(/sav|intervention|depannage/.test(n))return {g:'sav',l:'SAV'};if(/appel|telephone/.test(n))return {g:'appel',l:'Appel'};
  for(var k in BUREAU){if(n.indexOf(k)>=0)return {g:'bureau',l:BUREAU[k]};}
  if(/offre|devis/.test(n))return {g:'offre',l:'Offre'};if(/rappel|relance/.test(n))return {g:'rappel',l:'Rappel / relance'};return {g:'autre',l:'Autre'};}
function fait(a){var s=nrm(a&&a.status);return s.indexOf('realise')>=0||s.indexOf('termine')>=0;}
function taches(){var A=outils(),vu={},out=[];
  function ajoute(a){if(!a)return;var s=nrm(a.status);if(s.indexOf('archive')>=0||s.indexOf('annule')>=0)return;var k=a._int?'int-'+a._int.id:String(a._from||'')+'|'+String(a.clientId||'')+'|'+String(a.eventId||'')+'|'+String(a.date||'');if(vu[k])return;vu[k]=1;
    var d=fait(a)?(isoDe(a.doneAt)||isoDe(a.date)):isoDe(a.date||a.nextVisit||a.visitDate);var ty=typeTache(a.type),com='';
    try{com=typeof actionCommercial==='function'?String(actionCommercial(a)||''):String(a.commercial||'');}catch(e){com=String(a.commercial||'');}
    out.push({a:a,date:d,c:a._int?null:a.client,com:com.trim(),g:ty.g,l:ty.l,fait:fait(a),interne:!!a._int});}
  try{(typeof allPlanningActions==='function'?allPlanningActions():[]).forEach(function(a){if(a&&a._from!=='generated'&&!a._int)ajoute(a);});}catch(e){globalThis.__mgtC&&globalThis.__mgtC(1402,e)}
  /* tâches internes : le module Tâches retire les terminées de sa liste ; le calendrier des tâches internes (MGT_TI1) les garde. Une entrée par tâche. */
  var vusI={},I=[];function addI(t){if(t&&t.id!=null&&!vusI[t.id]){vusI[t.id]=1;I.push(t);}}
  try{if(window.MGT_TI1&&typeof MGT_TI1.elements==='function')MGT_TI1.elements().forEach(function(e){addI(e&&e._int);});}catch(e){globalThis.__mgtC&&globalThis.__mgtC(1403,e)}
  try{(typeof window.__tkIntActions==='function'?window.__tkIntActions():[]).forEach(function(a){addI(a&&a._int);});}catch(e){globalThis.__mgtC&&globalThis.__mgtC(1404,e)}
  I.forEach(function(t){ajoute({_int:t,_from:'internal',type:t.type,status:t.status,date:t.date||'',doneAt:t.doneAt||'',commercial:t.commercial||''});});
  return out;}
function savS(){var A=outils();return A.savs().map(function(r){var iv=r.iv||{};return {r:r,date:String(iv.date||'').slice(0,10),client:r.client||'',type:A.savType(iv.type),statut:A.savStatut(iv.statut),tech:String(iv.technicien||'').trim(),
  delai:iv.createdAt&&iv.date?jours(String(iv.createdAt).slice(0,10),iv.date):null};});}
function derniereVisite(c,TT){var A=outils(),best='';function v(d){d=isoDe(d);if(d&&d>best)best=d;}
  v(c[A.F('lastVisit')]);(Array.isArray(c.Visites)?c.Visites:[]).forEach(function(x){v(x&&x.date);});
  (TT||[]).forEach(function(t){if(t.g==='visite'&&t.fait&&t.c===c)v(t.date);});return best;}

/* ---------- lecture de la question ---------- */
function has(n,re){return re.test(n);}
var RE_STAT=/ (taux|part|parts|pourcentage|pourcent|ratio|repartition|reparti|repartis|evolution|evolue|compare|comparer|comparaison|comparatif|par rapport|versus|vs|moyen|moyenne|moyens|delai|delais|panier|statistique|statistiques|stats|transformation|conversion|realisation|realisees?|terminees?|non visites?|sans visite|pas visites?|jamais visites?|nouveaux clients?|nouveau client|en baisse|en hausse|en recul|qualite|sans lignes?|non ventilees?|sans echeance|sans commercial|quantite|quantites|qte|par famille|par familles|par article|par articles|par reference|par references|par ville|par villes|par region|par regions|par gouvernorat|par secteur|par secteurs|par trimestre|par semaine|par technicien|par techniciens|par statut|par type|par types|mais pas) /;
var RE_CAT=/ (piece|pieces|pdr|consommable|consommables|logiciel|logiciels) /;
var RE_VENTE=/ (vente|ventes|vendu|vendus|vendue|vendues|vend) /;
var RE_TACHE=/ (visite|visites|bureau|bureautique|administratif|administrative|administratives|appel|appels|email|emails|mail|mails|rapport|rapports|presentation|presentations|mailing|mailings) /;
function marquesConnues(){var A=outils(),M={};Object.keys(LST.marques).forEach(function(k){M[k]=LST.marques[k];});A.offres().forEach(function(x){if(x.marque)M[nrm(x.marque)]=up(x.marque);});['morgan','macpi','lotus'].forEach(function(k){if(!M[k])M[k]=k.toUpperCase();});return M;}
function marquesDe(n){var M=marquesConnues(),W=n.split(' '),res=[];W.forEach(function(w){if(w&&M[w]&&res.indexOf(M[w])<0)res.push(M[w]);});
  Object.keys(M).forEach(function(k){if(k.indexOf(' ')>0&&n.indexOf(' '+k+' ')>=0&&res.indexOf(M[k])<0)res.push(M[k]);});return res;}
function catsDe(n){var r=[];function a(k){if(r.indexOf(k)<0)r.push(k);}
  if(/ (machine|machines|materiel|materiels|equipement|equipements) /.test(n))a('MACHINES');if(/ (piece|pieces|pdr|consommable|consommables|pieces detachees) /.test(n))a('PIECES');
  if(/ (logiciel|logiciels) /.test(n))a('LOGICIELS');if(/ (service|services|prestation|prestations) /.test(n))a('SERVICES');if(/ (formation|formations) /.test(n))a('FORMATIONS');if(/ (commission|commissions) /.test(n))a('COMMISSIONS');return r;}
function groupesDe(n){var r=[],pos=[];function a(g,re){var m=re.exec(n);if(m&&r.indexOf(g)<0){r.push(g);pos.push(m.index);}}
  a('visite',/ visites? /);a('bureau',/ (bureau|bureautique|administratif|administrative|administratives|rapports?|presentations?|mailings?|emails?|mails?) /);a('appel',/ appels? /);a('sav',/ (sav|interventions?) /);a('offre',/ (taches? offres?|devis) /);a('rappel',/ (rappels?|relances?) /);
  var o=r.map(function(g,i){return [g,pos[i]];}).sort(function(x,y){return x[1]-y[1];});return o.map(function(x){return x[0];});}
function dimDe(n,src){
  if(/ par (marque|marques) | chaque marque | selon la marque /.test(n))return 'marque';
  if(/ par (famille|familles) /.test(n))return 'famille';
  if(/ par (article|articles|reference|references|produit|produits) /.test(n))return 'article';
  if(/ par (categorie|categories) /.test(n)||(src!=='taches'&&/ par (type|types) /.test(n)&&src!=='sav'))return src==='ventes'||src==='offres'?'cat':'type';
  if(/ par (commercial|commerciaux|commerciale|vendeur|vendeurs) /.test(n))return 'com';
  if(/ par (client|clients) /.test(n))return 'client';
  if(/ par (ville|villes|delegation|delegations) /.test(n))return 'ville';
  if(/ par (region|regions|gouvernorat|gouvernorats|zone|zones) /.test(n))return 'region';
  if(/ par (secteur|secteurs|activite|activites) /.test(n))return 'secteur';
  if(/ par (technicien|techniciens) /.test(n))return 'tech';
  if(/ par (statut|statuts|etat|etats) /.test(n))return 'statut';
  if(/ par (type|types) /.test(n))return 'type';
  if(/ par (mois) | mensuel | mensuelle | mensuels | mois par mois | chaque mois /.test(n))return 'mois';
  if(/ par (trimestre|trimestres) | trimestriel /.test(n))return 'trimestre';
  if(/ par (semaine|semaines) | hebdomadaire /.test(n))return 'semaine';
  if(/ par (an|annee|annees) | annuel /.test(n))return 'annee';
  return null;}
/* période : comme l'A13 + « depuis janvier », « 90 derniers jours », « 12 derniers mois », « ce trimestre », « trimestre dernier », « depuis toujours » */
function periodeEtendue(n,defaut){var A=outils(),d=new Date(),Y=d.getFullYear(),M=d.getMonth()+1,m;
  n=n.replace(/ par (semaine|semaines|mois|trimestre|trimestres|an|annee|annees) /g,' ').replace(/ (mois par mois|chaque mois|hebdomadaire) /g,' ');
  if(/ (depuis toujours|depuis le debut|toutes periodes|tout le temps|toutes les annees) /.test(n))return {du:'0000-01-01',au:'9999-12-31',label:'toutes périodes',tout:true};
  if((m=/ (\d{1,3}) (derniers|dernieres) jours /.exec(n))){var a=new Date(d);a.setDate(a.getDate()-Number(m[1])+1);return {du:iso(a),au:today(),label:m[1]+' derniers jours'};}
  if((m=/ (\d{1,2}) derniers mois /.exec(n))){var b=new Date(Y,M-Number(m[1]),1);return {du:iso(b),au:today(),label:m[1]+' derniers mois'};}
  if(/ (ce trimestre|trimestre en cours|trimestre courant) /.test(n)){var t=Math.ceil(M/3);return {du:Y+'-'+pad(3*t-2)+'-01',au:iso(new Date(Y,3*t,0)),label:'T'+t+' '+Y};}
  if(/ (trimestre dernier|trimestre precedent|dernier trimestre) /.test(n)){var t2=Math.ceil(M/3)-1,y2=Y;if(t2<1){t2=4;y2=Y-1;}return {du:y2+'-'+pad(3*t2-2)+'-01',au:iso(new Date(y2,3*t2,0)),label:'T'+t2+' '+y2};}
  if((m=/ depuis (?:le |l |la )?(?:debut )?(?:de |d )?(janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre)(?: (20\d\d))? /.exec(n))){var mo=MOIS_N.indexOf(m[1])+1,yy=m[2]?Number(m[2]):(mo>M?Y-1:Y);return {du:yy+'-'+pad(mo)+'-01',au:today(),label:'depuis '+MOIS_FR[mo-1]+' '+yy};}
  if(/ depuis (le )?debut (de l )?annee /.test(n))return {du:Y+'-01-01',au:today(),label:'depuis janvier '+Y};
  return A.periode(n,defaut);}
function decale(P,ans){if(!P||P.tout)return null;function f(s){var y=Number(s.slice(0,4))+ans,md=s.slice(5);if(md==='02-29')md='02-28';return y+'-'+md;}
  var au=P.au;if(/-(02-28|02-29)$/.test(au)){var y=Number(au.slice(0,4))+ans;au=iso(new Date(y,2,0));}else au=f(au);
  var lab=/^(20\d\d)$/.test(P.label)?String(Number(P.label)+ans):P.label.replace(/20\d\d/,function(x){return String(Number(x)+ans);});if(lab===P.label)lab=lab+' (année '+(ans<0?'précédente':'suivante')+')';return {du:f(P.du),au:au,label:lab};}
function precedente(P){if(!P||P.tout)return null;var a=new Date(P.du+'T00:00:00'),b=new Date(P.au+'T00:00:00');
  if(P.du.slice(8)==='01'&&iso(new Date(b.getFullYear(),b.getMonth()+1,0))===P.au){var nm=(b.getFullYear()-a.getFullYear())*12+b.getMonth()-a.getMonth()+1,du=new Date(a.getFullYear(),a.getMonth()-nm,1),au=new Date(a.getFullYear(),a.getMonth(),0);
    var lab=nm===1?MOIS_FR[du.getMonth()]+' '+du.getFullYear():nm===3?'T'+(Math.floor(du.getMonth()/3)+1)+' '+du.getFullYear():nm===12?String(du.getFullYear()):frD(iso(du))+' – '+frD(iso(au));return {du:iso(du),au:iso(au),label:lab};}
  var L=jours(P.du,P.au)+1,x=new Date(a);x.setDate(x.getDate()-L);var y=new Date(a);y.setDate(y.getDate()-1);return {du:iso(x),au:iso(y),label:frD(iso(x))+' – '+frD(iso(y))};}
/* comparaison : « comparé à 2025 », « par rapport à l’an dernier », « vs mois dernier »… (pas « MACPI par rapport à Morgan ») */
var RE_CMP=/ (comparee?s?|compare|comparer|comparaison|par rapport|versus|vs|contre|face) (a |au |aux |avec |de )?/;
function comparaison(n){var m=RE_CMP.exec(n);if(!m)return {main:n,cmp:null};var apres=' '+n.slice(m.index+m[0].length)+' ';
  if(marquesDe(apres).length||groupesDe(apres.replace(/ par rapport /g,' ')).length)return {main:n,cmp:null};
  if(/ (20\d\d|an dernier|annee derniere|annee precedente|l an passe|annee passee|n 1|mois dernier|mois precedent|trimestre dernier|trimestre precedent|periode precedente|l an|meme periode|meme mois) /.test(apres))return {main:n.slice(0,m.index)+' ',cmp:apres};
  return {main:n,cmp:null};}
function analyser(q){var A=outils(),n=' '+nrm(q)+' ',s={q:q,n:n};
  if(/ (situation|fiche|avancement) /.test(n))return null;
  if(/ (parc|installee|installees|installes) /.test(n)&&!/ (age|ancien|anciennete|par marque et|repartition|part) /.test(n))return null;
  if(/ (impaye|impayee|impayees|impayes|reste a payer|creance|creances) /.test(n)&&!/ (moyen|delai|par commercial|plus de|taux) /.test(n))return null;
  var stat=RE_STAT.test(n),nT=n.replace(/ par rapport /g,' ');s.nT=nT;
  var br=marquesDe(n),cats=catsDe(n);s.marques=br;s.cats=cats;s.autres=/ (autres?|reste|le reste) /.test(n);
  /* source */
  var src=null,art1=null;
  /* A14B : une référence précise (Listing ou lignes manuelles), couverture du Listing, classement des clients par visites */
  if((RE_VENTE.test(n)||/ (taux|ca|chiffre|quantite|quantites|qte|facture|factures|facturation|statistique|statistiques|stats|evolution|combien|part|parts|clients?|article|reference) /.test(n))&&(art1=refDe(q)))src='article1';
  else if((/ (listing|catalogue) /.test(n)&&(RE_VENTE.test(n)||/ (jamais|invendus?|couverture|taux) /.test(n)))||/ (articles?|references?|produits?) .*(jamais vendus?|jamais vendues?|non vendus?|non vendues?|pas vendus?|pas vendues?) /.test(n)||/ invendus? /.test(n))src='couverture';
  else if(/ clients? /.test(n)&&/ (visite|visites|visitee|visitees) /.test(n)&&/ (classement|classer|top|les plus visites?|le plus visite|les moins visites?|le moins visite|moins visites?|par visites|par nombre de visites|visites par client|nombre de visites par client|plus souvent|moins souvent) /.test(n))src='classvisites';
  else if(/ (qualite|sans lignes?|non ventilees?|sans echeance|sans commercial|donnees incompletes|donnees manquantes) /.test(n))src='qualite';
  else if(/ (non visites?|sans visite|pas visites?|jamais visites?|plus visites?|pas ete visites?) /.test(n))src='nonvisites';
  else if(/ (nouveaux clients?|nouveau client|clients? (crees|ajoutes|nouveaux)) /.test(n))src='nouveaux';
  else if(/ clients? .*(en baisse|en recul|en hausse|en progression|qui baissent|qui progressent) /.test(n))src='evolclients';
  else if(/ clients? .*mais pas /.test(n)&&br.length>=2)src='maispas';
  else if(/ clients? sans (facture|factures|achat|achats|commande|commandes) /.test(n))src='sansfacture';
  else if(/ (sav|intervention|interventions|depannage|technicien|techniciens) /.test(n)&&!RE_VENTE.test(n))src=stat?'sav':null;
  else if(/ (transformation|conversion|taux de reussite|taux de succes|taux de gain|taux de signature) /.test(n)||/ (offre|offres|devis|pipeline) /.test(n)&&!/ (taches? offres?) /.test(n))src='offres';
  else if(RE_TACHE.test(nT)||/ (tache|taches|realisation|realisees?) /.test(n))src='taches';
  else if(/ (ca|chiffre|chiffres|facture|factures|facturation|facture|panier|marge|benefice|article|articles|reference|references|famille|familles|quantite|quantites|qte|produit|produits) /.test(n)||RE_VENTE.test(n)||cats.length||br.length)src='ventes';
  if(!src)return null;
  /* revendiquer seulement les questions statistiques (le reste reste à l'A13, inchangé) */
  var claim=stat||src==='article1'||src==='couverture'||src==='classvisites'||src==='qualite'||src==='nonvisites'||src==='nouveaux'||src==='evolclients'||src==='maispas'||src==='sansfacture'||
    (src==='taches'&&RE_TACHE.test(nT))||(src==='ventes'&&(RE_CAT.test(n)||RE_VENTE.test(n)||(br.length&&/ (ca|chiffre|facture|factures|facturation) /.test(n))||/ (article|articles|reference|references|famille|familles|produit|produits) /.test(n)||(cats.length&&/ (ca|chiffre|facture|factures) /.test(n)&&/ (machine|machines|service|services|formation|formations|commission|commissions) /.test(n)&&/ (part|repartition|compar|vs|par rapport|evolution) /.test(n))))||
    (src==='offres'&&/ (transformation|conversion|taux|delai|part|repartition|moyen|compar|evolution) /.test(n));
  if(!claim)return null;
  s.src=src;s.art1=art1;
  var C=comparaison(art1?n.replace(' '+nrm(art1.raw)+' ',' '):n);s.cmpTxt=C.cmp;var nm=C.main;
  var defP=src==='taches'?periodeMois():src==='nonvisites'||src==='qualite'?null:undefined;
  s.P=periodeEtendue(nm,defP);
  if(C.cmp){var ys=(C.cmp.match(/20\d\d/g)||[]);if(ys.length&&s.P&&!s.P.tout){var dy=Number(ys[0])-Number((s.P.du||'').slice(0,4));s.Pc=dy?decale(s.P,dy):null;if(!s.Pc)s.Pc=decale(s.P,-1);}
    else if(/ (mois dernier|mois precedent|trimestre dernier|trimestre precedent|periode precedente) /.test(C.cmp))s.Pc=precedente(s.P);else s.Pc=decale(s.P,-1);}
  s.dim=dimDe(n,src);s.top=null;var t=/ top (\d{1,3}) /.exec(n)||/ (\d{1,3}) (premiers|premieres|meilleurs|meilleures|plus gros|plus vendus|plus vendues) /.exec(n);if(t)s.top=Math.max(1,Math.min(100,Number(t[1])));else if(/ (top|classement|plus vendus|plus vendues|meilleurs|meilleures) /.test(n))s.top=10;
  s.topX=t?s.top:/ top /.test(n)?10:null;/* A14B : « classement » seul = liste complète (articles, visites) */
  s.tableau=/ (tableau|en tableau|en liste) /.test(n);
  s.com=s.dim==='com'?null:A.trouverCommercial(q);
  var cl=A.trouverClients(q);s.client=cl.length===1&&s.dim!=='client'?cl[0]:null;
  return s;}
function periodeMois(){var d=new Date(),Y=d.getFullYear(),M=d.getMonth()+1;return {du:Y+'-'+pad(M)+'-01',au:iso(new Date(Y,M,0)),label:MOIS_FR[M-1]+' '+Y};}

/* ---------- réponse ---------- */
function rep(titre){var A=outils(),r=A.R(titre);r.a14={compris:[],grille:null,colonnes:null,phrase:'',phraseAvant:'',suites:[]};return r;}
function modifier(r,s){r.a14.modifier=s.q;}
function refus(r,mod){return outils().refus(mod);}
function libP(P){return P?P.label:'toutes périodes';}
function regroupe(items,cle,lab){var G={},o=[];items.forEach(function(it){var k=cle(it);if(k==null)return;if(!G[k]){G[k]={k:k,l:lab?lab(it,k):k,it:[]};o.push(G[k]);}G[k].it.push(it);});return o;}
function cleDim(dim,A){
  switch(dim){
    case 'marque':return function(it){return it.marque||'~';};
    case 'cat':return function(it){return it.cat||'AUTRES';};
    case 'famille':return function(it){return it.famille||'~';};
    case 'article':return function(it){return it.ref?refKey(it.ref):'~';};
    case 'client':return function(it){return it.c?A.cid(it.c):(it.client||'~');};
    case 'com':return function(it){return it.com||'~';};
    case 'mois':return function(it){return it.date?it.date.slice(0,7):null;};
    case 'trimestre':return function(it){return it.date?it.date.slice(0,4)+'-T'+Math.ceil(Number(it.date.slice(5,7))/3):null;};
    case 'annee':return function(it){return it.date?it.date.slice(0,4):null;};
    case 'semaine':return function(it){if(!it.date)return null;var d=new Date(it.date+'T00:00:00'),j=(d.getDay()+6)%7;d.setDate(d.getDate()-j);return iso(d);};
    case 'ville':return function(it){return it.c&&String(it.c[A.F('city')]||'').trim()||'~';};
    case 'region':return function(it){return it.c&&String(it.c[A.F('region')]||'').trim()||'~';};
    case 'secteur':return function(it){return it.c&&String(it.c[A.F('activity')]||'').trim()||'~';};
    case 'type':return function(it){return it.l||it.type||'~';};
    case 'tech':return function(it){return it.tech||'~';};
    case 'statut':return function(it){return it.statut||it.etat||'~';};
  }return function(){return 'Total';};}
function labelDim(dim,k,it,A){if(k==='~')return {marque:'Marque non renseignée',famille:'Famille non renseignée',article:'Sans article (factures sans lignes)',com:'Commercial non renseigné',ville:'Ville non renseignée',region:'Région non renseignée',secteur:'Secteur non renseigné',client:'Client non renseigné',tech:'Technicien non renseigné'}[dim]||'Non renseigné';
  if(dim==='cat')return CATS[k]||k;if(dim==='client')return it.c?A.cname(it.c):String(k);if(dim==='mois'){var m=Number(k.slice(5,7));return MOIS_FR[m-1]+' '+k.slice(0,4);}
  if(dim==='semaine')return 'semaine du '+frD(k);if(dim==='article')return (it.ref||k)+(it.des?' · '+it.des:'');return String(k);}
var NOM_DIM={marque:'Marque',cat:'Catégorie',famille:'Famille',article:'Article',client:'Client',com:'Commercial',mois:'Mois',trimestre:'Trimestre',annee:'Année',semaine:'Semaine',ville:'Ville',region:'Région',secteur:'Secteur',type:'Type',tech:'Technicien',statut:'Statut'};
var PAR_DIM={marque:'par marque',cat:'par catégorie',famille:'par famille',article:'par article',client:'par client',com:'par commercial',mois:'par mois',trimestre:'par trimestre',annee:'par année',semaine:'par semaine',ville:'par ville',region:'par région',secteur:'par secteur',type:'par type',tech:'par technicien',statut:'par statut'};
function trier(dim,G,val){if(dim==='mois'||dim==='trimestre'||dim==='annee'||dim==='semaine')return G.sort(function(a,b){return a.k<b.k?-1:1;});
  if(dim==='cat')return G.sort(function(a,b){var x=ORDRE_CAT.indexOf(a.k),y=ORDRE_CAT.indexOf(b.k);return val(b)-val(a)||x-y;});
  return G.sort(function(a,b){if(a.k==='~')return 1;if(b.k==='~')return -1;return val(b)-val(a);});}
function barre(v,mx){return mx>0?Math.max(0,Math.min(100,v/mx*100)):0;}
/* séparer « marques nommées » / « autres marques » quand la question nomme des marques et parle des autres (ou qu'il y en a trop) */
function grouperMarques(G,s){var nom=s.marques||[];nom.forEach(function(b){if(!G.some(function(g){return g.k===b;}))G.splice(G.length-(G.length&&G[G.length-1].k==='~'?1:0),0,{k:b,l:b,it:[]});});if(!nom.length&&G.length<=8)return G;var garde=[],autres={k:'#autres',l:'Autres marques',it:[]},nr=null;
  G.forEach(function(g){if(g.k==='~'){nr=g;return;}if(nom.length?nom.indexOf(g.k)>=0:garde.length<6)garde.push(g);else autres.it=autres.it.concat(g.it);});
  if(autres.it.length)garde.push(autres);if(nr)garde.push(nr);return garde;}

/* ---------- VENTES ---------- */
var MES_V={ca:'CA facturé HT',qte:'quantités vendues',nb:'nombre de factures',panier:'panier moyen par facture',marge:'marge'};
function repVentes(s){var A=outils(),n=s.n;if(!A.CAN('billing'))return refus(null,'billing');
  var mes=/ (quantite|quantites|qte|unites|combien de pieces|nombre de pieces|en quantite|en quantites) /.test(n)?'qte':/ panier /.test(n)?'panier':/ (nombre de factures|nb de factures|combien de factures) /.test(n)?'nb':/ (marge|marges|benefice|benefices|rentabilite) /.test(n)?'marge':'ca';
  if(mes==='marge'&&!A.PA()){var rr=rep('Marge : information réservée');rr.sous='La marge n’est visible qu’avec le droit « prix d’achat ».';rr.note='Réponse adaptée à vos droits.';return rr;}
  var vague=RE_VENTE.test(n)&&!s.cats.length&&!s.dim&&!/ (ca|chiffre|facture|factures|quantite|quantites|qte|panier|marge|article|articles|produits?|reference|references) /.test(n)&&!RE_STAT.test(n);
  if(vague&&s.marques.length){var B=s.marques[0],Y=libP(s.P),ra=rep('« '+B+' » : que voulez-vous mesurer ?');ra.sous='J’ai reconnu la marque '+B+', mais la question peut se lire de plusieurs façons :';
    ra.suggestions=['CA facturé '+B+' '+Y,'pièces '+B+' vendues '+Y,'machines '+B+' vendues '+Y,'offres '+B+' en cours','parc machines '+B];ra.note='Sans IA, je ne devine pas : je vous propose les lectures possibles.';return ra;}
  var tout=ventes(),dim=s.dim,cmpP=s.Pc;
  if(!dim&&/ (articles?|references?|produits?) /.test(n))dim='article';
  if(!dim){if(/ (part|parts|repartition|pourcentage|taux|ratio) /.test(n)||s.marques.length>=2||(s.marques.length&&s.autres))dim=s.marques.length||!(s.cats.length===0)?'marque':'cat';
    else if(s.top)dim=/ clients? /.test(n)?'client':'article';else if(/ evolution /.test(n))dim='mois';else if(s.marques.length&&s.cats.length)dim='article';else if(s.marques.length||s.cats.length)dim=s.cats.length?'marque':'cat';}
  if(dim==='article'&&(mes==='ca'||mes==='qte'))return repArticles(s,mes);/* A14B */
  if(dim==='article'&&!s.top)s.top=20;
  function filtre(it,P){return dans(it.date,P)&&(!s.cats.length||dim==='cat'||s.cats.indexOf(it.cat)>=0)&&(!s.marques.length||dim==='marque'||s.marques.indexOf(it.marque)>=0)&&(!s.com||nrm(it.com)===nrm(s.com))&&(!s.client||it.c===s.client);}
  var L=tout.filter(function(it){return filtre(it,s.P);}),Lc=cmpP?tout.filter(function(it){return filtre(it,cmpP);}):null;
  var catLab=s.cats.length?s.cats.map(function(k){return CATS[k].toLowerCase();}).join(' + '):'';
  var titreObj=mes==='qte'?'Quantités vendues':mes==='nb'?'Factures':mes==='panier'?'Panier moyen':mes==='marge'?'Marge':(catLab?CATS[s.cats[0]]+(s.cats.length>1?' + …':'')+' vendu'+(s.cats[0]==='PIECES'?'es':'s'):'Chiffre d’affaires facturé');
  var r=rep(titreObj+(dim?' '+PAR_DIM[dim]:'')+' · '+libP(s.P));
  r.a14.compris=[MES_V[mes]].concat(s.cats.map(function(k){return 'catégorie '+CATS[k];}),dim==='marque'?[]:s.marques.map(function(b){return 'marque '+b;}),s.com?['commercial '+s.com]:[],s.client?['client '+A.cname(s.client)]:[],dim?[PAR_DIM[dim]]:[],[libP(s.P)],cmpP?['comparé à '+cmpP.label]:[]);modifier(r,s);
  function agr(items){var ht=0,q=0,qn=0,mg=0,mgn=0,F={};items.forEach(function(it){ht+=it.ht||0;if(it.qte!=null){q+=it.qte;qn++;}if(it.marge!=null){mg+=it.marge;mgn++;}F[it.fid]=1;});var nf=Object.keys(F).length;
    return {ca:ht,qte:qn?q:null,nb:nf,panier:nf?ht/nf:null,marge:mgn?mg:null,n:items.length};}
  var tot=agr(L),totc=Lc?agr(Lc):null,val=function(a){return a[mes]==null?0:a[mes];};
  var sansL={},sansHT=0;L.forEach(function(it){if(!it.ligne){sansL[it.fid]=1;sansHT+=it.ht||0;}});var nSans=Object.keys(sansL).length;
  var fmt=function(v){return v==null?'—':mes==='qte'||mes==='nb'?nb(v):eur0(v);};
  r.kpis=[{v:fmt(val(tot)),l:MES_V[mes]}];
  if(mes==='ca'){r.kpis.push({v:tot.qte==null?'—':nb(tot.qte),l:'quantités (lignes)'});}
  if(totc){var e=evo(val(tot),val(totc)),fl=fleche(e,' %');r.kpis.push({v:fl.t,l:'vs '+cmpP.label+' ('+fmt(val(totc))+')',cls:fl.cls==='up'?'ok':fl.cls==='down'?'bad':''});}
  else if(mes==='ca')r.kpis.push({v:nb(tot.nb),l:'facture'+(tot.nb>1?'s':'')});
  var parts=mes==='ca'||mes==='qte'||mes==='marge'||mes==='nb';
  if(dim){var key=cleDim(dim,A),G=regroupe(L,key,function(it,k){return labelDim(dim,k,it,A);});G.forEach(function(g){g.a=agr(g.it);});
    var Gc={};if(Lc)regroupe(Lc,key).forEach(function(g){Gc[g.k]=agr(g.it);});
    trier(dim,G,function(g){return val(g.a);});if(dim==='marque'){var GG=grouperMarques(G,s);GG.forEach(function(g){if(!g.a)g.a=agr(g.it);});
      if(Lc&&GG.some(function(g){return g.k==='#autres';})){var nomm=s.marques;Gc['#autres']=agr(Lc.filter(function(it){return it.marque&&nomm.indexOf(it.marque)<0;}));}G=GG;}
    var total=val(tot),mx=0;G.forEach(function(g){mx=Math.max(mx,val(g.a));});
    var lim=s.top&&G.length>s.top?s.top:0,affiche=lim?G.slice(0,lim):G;
    if((dim==='mois'||dim==='semaine')&&!s.tableau&&!Lc&&mes!=='panier'){
      var ser=serieMois(L,s.P,dim,function(items){return val(agr(items));});r.a14.colonnes={pts:ser,fmt:mes==='qte'||mes==='nb'?'n':'k'};
      var best=ser.reduce(function(b,x){return x.v>b.v?x:b;},{v:-1});r.a14.phrase=(best.v>0?'Meilleur '+(dim==='mois'?'mois':'semaine')+' : <b>'+esc(best.l)+' ('+esc(fmt(best.v))+')</b>. ':'')+'Total : <b>'+esc(fmt(total))+'</b>.';
      r.a14.suites=[[s.q+' en tableau','Tableau']];if(!s.Pc)r.a14.suites.push([s.q+' comparé à l’an dernier','Comparer à l’an dernier']);}
    else{var cols=[NOM_DIM[dim],mes==='qte'?'Qté':mes==='nb'?'Factures':mes==='panier'?'Panier':mes==='marge'?'Marge':'CA HT'],w=[30,22];
      if(parts){cols.push('Part');w.push(20);}if(mes==='ca'){cols.push('Qté');w.push(12);}if(Lc){cols.push('vs '+cmpP.label.replace(/ \(.*\)$/,'')+(parts?' (pts)':''));w.push(18);}
      var rows=affiche.map(function(g){var v=val(g.a),c=[{t:g.l},{t:fmt(v)}];if(parts)c.push({t:pc(total?v/total*100:0),bar:barre(v,mx)});else c[1].bar=barre(v,mx);if(mes==='ca')c.push({t:g.a.qte==null?'—':nb(g.a.qte)});
        if(Lc){var gc=Gc[g.k],vc=gc?val(gc):0,tc=val(totc);var d=parts?((total?v/total*100:0)-(tc?vc/tc*100:0)):evo(v,vc);var f=fleche(d,parts?'':' %');c.push({t:gc||parts?f.t:'nouveau',cls:f.cls});}return c;});
      var tr=[{t:lim?'Total ('+G.length+')':'Total'},{t:fmt(total)}];if(parts)tr.push({t:'100 %'});if(mes==='ca')tr.push({t:tot.qte==null?'—':nb(tot.qte)});if(Lc){var ft=fleche(evo(total,val(totc)),' %');tr.push({t:ft.t,cls:ft.cls});}
      r.a14.grille={cols:cols,w:w,rows:rows,total:tr};
      /* phrase */
      if(dim==='marque'&&s.marques.length>=2&&parts){var ga=G.filter(function(g){return g.k===s.marques[0];})[0],gb=G.filter(function(g){return g.k===s.marques[1];})[0],va=ga?val(ga.a):0,vb=gb?val(gb.a):0;
        r.a14.phrase=esc(s.marques[0])+' représente <b>'+pc(total?va/total*100:0)+'</b>'+(catLab?' des '+esc(catLab)+' vendu'+(s.cats[0]==='PIECES'?'es':'s'):' du total')+(mes==='ca'?' (en CA)':'')+', contre '+pc(total?vb/total*100:0)+' pour '+esc(s.marques[1])+(vb?' : <b>'+p1(va/vb).replace(/,0$/,'')+(mes==='ca'?' €':'')+'</b> de '+esc(s.marques[0])+' pour 1'+(mes==='ca'?' €':'')+' de '+esc(s.marques[1])+'.':'.');}
      else if(affiche.length&&total>0&&parts){var g0=affiche[0];if(g0.k!=='~'&&dim!=='mois'&&dim!=='trimestre'&&dim!=='annee'&&dim!=='semaine')r.a14.phrase='En tête : <b>'+esc(g0.l)+'</b> avec '+esc(fmt(val(g0.a)))+' ('+pc(val(g0.a)/total*100)+').';}
      if(totc&&!r.a14.phrase){r.a14.phrase='Total : <b>'+esc(fmt(total))+'</b>, '+esc(fleche(evo(total,val(totc)),' %').t)+' par rapport à '+esc(cmpP.label)+' ('+esc(fmt(val(totc)))+').';}
      r.exportRows={cols:cols,rows:rows.map(function(c){return c.map(function(x){return x.t;});}).concat([tr.map(function(x){return x.t;})]),mod:'billing'};
      var sui=[];if(dim!=='mois')sui.push([base(s.q)+' par mois','Par mois']);if(dim!=='client')sui.push([base(s.q)+' par client','Par client']);if(mes==='ca'&&dim!=='article')sui.push([base(s.q)+' en quantités','En quantités']);if(!Lc)sui.push([s.q+' comparé à l’an dernier','Comparer à l’an dernier']);r.a14.suites=sui.slice(0,4);
      if(dim==='marque'&&s.marques.length){var B0=s.marques[0];r.suggestions=['top 20 des '+(catLab||'articles')+' '+B0+' '+libP(s.P)];if(s.marques.length>=2)r.suggestions.push('clients qui achètent '+B0+' mais pas '+s.marques[1]+' '+libP(s.P));}}}
  else{r.a14.phrase=tot.n?'':'Aucune vente trouvée pour cette période et ces filtres.';r.a14.suites=[[base(s.q)+' par mois','Par mois'],[base(s.q)+' par marque','Par marque'],[base(s.q)+' par catégorie','Par catégorie']];}
  var notes=[];if(nSans)notes.push(nSans+' facture'+(nSans>1?'s':'')+' ('+eur0(sansHT)+' HT) sans lignes d’articles : comptée'+(nSans>1?'s':'')+' avec la catégorie de la facture et la marque de son offre d’origine'+(dim==='article'||mes==='qte'?' (sans quantités ni articles)':'')+'.');
  if(!LST.pret)notes.push('Listing en cours de lecture : relancez la question pour la ventilation par article du Listing.');
  if(mes==='marge')notes.push('Marge des lignes ayant un prix d’achat.');notes.push('Commercial et marque d’une facture : ceux de son offre d’origine quand la ligne ne les porte pas.');
  r.note=notes.join(' ');return r;}
function base(q){return String(q).replace(/\s+(par (mois|client|clients|marque|marques|categorie|catégorie|famille|article|commercial|commerciaux)|en quantit[ée]s?|en tableau|compar[ée]e?s? .*|par rapport .*20\d\d.*)$/i,'').trim();}
function serieMois(L,P,dim,f){var out=[];if(dim==='mois'){var d0=P&&!P.tout?P.du:null,d1=P&&!P.tout?P.au:null;if(!d0){var ds=L.map(function(it){return it.date;}).filter(Boolean).sort();d0=ds[0]||today();d1=ds[ds.length-1]||today();}
    var y=Number(d0.slice(0,4)),m=Number(d0.slice(5,7)),fin=d1.slice(0,7),lim=today().slice(0,7),g=0;while(g++<60){var k=y+'-'+pad(m);if(k>fin||(k>lim&&out.length))break;out.push({k:k,l:MOIS_C[m-1]+(P&&P.du.slice(0,4)!==P.au.slice(0,4)?' '+String(y).slice(2):''),lt:MOIS_FR[m-1]+' '+y,v:0,it:[]});m++;if(m>12){m=1;y++;}}
    L.forEach(function(it){var o=out.filter(function(x){return x.k===it.date.slice(0,7);})[0];if(o)o.it.push(it);});}
  else{var key=cleDim('semaine'),G={};L.forEach(function(it){var k=key(it);if(!k)return;(G[k]=G[k]||[]).push(it);});Object.keys(G).sort().forEach(function(k){out.push({k:k,l:frD(k).slice(0,5),lt:'semaine du '+frD(k),v:0,it:G[k]});});}
  out.forEach(function(x){x.v=x.it.length?f(x.it):0;x.l2=x.lt;});out.forEach(function(x){x.l=x.l||x.k;});return out.map(function(x){return {k:x.k,l:x.l,lt:x.lt,v:x.v};});}

/* ---------- OFFRES ---------- */
function repOffres(s){var A=outils(),n=s.n;if(!A.CAN('offres'))return refus(null,'offres');
  var mes=/ (transformation|conversion|taux de reussite|taux de succes|taux de gain|taux de signature|gagnees? (et|ou|\/) perdues?) /.test(n)||(/ taux /.test(n)&&/ (gagne|gagnee|gagnees|gagnes|perdu|perdue|perdues|perdus) /.test(n))?'transfo':/ (delai|delais|duree|temps) /.test(n)?'delai':'nombre';
  var enMontant=/ en (montant|valeur|euros?) /.test(n);
  var tout=offresS(),dim=s.dim,P=s.P;if(!dim&&/ (part|repartition) /.test(n))dim=s.marques.length?'marque':'cat';if(!dim&&s.marques.length>=2)dim='marque';
  function filtre(it,PP){return dans(it.date,PP)&&(!s.cats.length||dim==='cat'||s.cats.indexOf(it.cat)>=0)&&(!s.marques.length||dim==='marque'||s.marques.indexOf(it.marque)>=0)&&(!s.com||nrm(it.com)===nrm(s.com))&&(!s.client||it.c===s.client);}
  var L=tout.filter(function(it){return filtre(it,P);}),Lc=s.Pc?tout.filter(function(it){return filtre(it,s.Pc);}):null;
  function agr(items){var w=0,l=0,ww=0,lw=0,run=0,ht=0,pd=0,dl=[];items.forEach(function(it){var v=it.ht||0;ht+=v;if(it.k==='win'){w++;ww+=v;}else if(it.k==='lost'){l++;lw+=v;}else if(it.etat==='en cours'){run++;pd+=v*(it.p||0)/100;}
      if(it.fdate&&it.date){var d=jours(it.date,it.fdate);if(d!=null&&d>=0)dl.push(d);}});
    return {n:items.length,w:w,l:l,run:run,ht:ht,pd:pd,taux:w+l?w/(w+l)*100:null,tauxM:ww+lw?ww/(ww+lw)*100:null,delai:dl.length?dl.reduce(function(a,b){return a+b;},0)/dl.length:null,nd:dl.length};}
  var tot=agr(L),totc=Lc?agr(Lc):null;
  var titre=mes==='transfo'?'Taux de transformation des offres':mes==='delai'?'Délai moyen entre l’offre et la facture':'Offres';
  var r=rep(titre+(dim?' '+PAR_DIM[dim]:'')+' · '+libP(P));
  r.a14.compris=(mes==='transfo'?['offres décidées',enMontant?'montant gagné ÷ montant décidé':'gagnées ÷ (gagnées + perdues)']:mes==='delai'?['offres facturées','jours entre envoi et facture']:['offres envoyées','nombre et montant HT']).concat(
    s.cats.map(function(k){return 'catégorie '+CATS[k];}),dim==='marque'?[]:s.marques.map(function(b){return 'marque '+b;}),s.com?['commercial '+s.com]:[],s.client?['client '+A.cname(s.client)]:[],dim?[PAR_DIM[dim]]:[],[libP(P)],s.Pc?['comparé à '+s.Pc.label]:[]);modifier(r,s);
  var vt=function(a){return mes==='transfo'?(enMontant?a.tauxM:a.taux):mes==='delai'?a.delai:a.n;};
  if(mes==='transfo')r.kpis=[{v:pc0(vt(tot)),l:'taux de transformation'},{v:nb(tot.w)+' / '+nb(tot.l),l:'gagnées / perdues'},{v:nb(tot.run),l:'en cours (non comptées)'}];
  else if(mes==='delai')r.kpis=[{v:tot.delai==null?'—':Math.round(tot.delai)+' j',l:'délai moyen'},{v:nb(tot.nd),l:'offres facturées'},{v:nb(tot.n),l:'offres envoyées'}];
  else r.kpis=[{v:nb(tot.n),l:'offre'+(tot.n>1?'s':'')},{v:eur0(tot.ht),l:'montant HT'},{v:eur0(tot.pd),l:'pondéré (en cours)'}];
  if(totc){var dd=mes==='nombre'?evo(tot.n,totc.n):(vt(tot)!=null&&vt(totc)!=null?vt(tot)-vt(totc):null),f=fleche(dd,mes==='transfo'?' pts':mes==='delai'?' j':' %');r.kpis.push({v:f.t,l:'vs '+s.Pc.label,cls:f.cls==='up'?(mes==='delai'?'bad':'ok'):f.cls==='down'?(mes==='delai'?'ok':'bad'):''});}
  if(dim){var key=cleDim(dim,A),G=regroupe(L,key,function(it,k){return labelDim(dim,k,it,A);});G.forEach(function(g){g.a=agr(g.it);});var Gc={};if(Lc)regroupe(Lc,key).forEach(function(g){Gc[g.k]=agr(g.it);});
    trier(dim,G,function(g){var v=vt(g.a);return v==null?-1:v;});if(dim==='marque')G=grouperMarques(G,s).map(function(g){if(!g.a)g.a=agr(g.it);return g;});
    if(s.top)G=G.slice(0,s.top);var cols,w,rows;
    if(mes==='transfo'){cols=[NOM_DIM[dim],'Gagnées','Perdues','Taux'];w=[28,18,18,36];rows=G.map(function(g){var t=vt(g.a);return [{t:g.l},{t:nb(g.a.w)},{t:nb(g.a.l)},{t:pc0(t),bar:t||0}];});}
    else if(mes==='delai'){cols=[NOM_DIM[dim],'Facturées','Délai moyen'];w=[40,22,38];var mx=0;G.forEach(function(g){mx=Math.max(mx,g.a.delai||0);});rows=G.map(function(g){return [{t:g.l},{t:nb(g.a.nd)},{t:g.a.delai==null?'—':Math.round(g.a.delai)+' j',bar:barre(g.a.delai||0,mx)}];});}
    else{cols=[NOM_DIM[dim],'Offres','Montant HT','Part'];w=[30,16,30,24];var th=tot.ht;rows=G.map(function(g){return [{t:g.l},{t:nb(g.a.n)},{t:eur0(g.a.ht)},{t:pc(th?g.a.ht/th*100:0),bar:th?g.a.ht/th*100:0}];});}
    if(Lc){cols.push('vs '+s.Pc.label);w.push(18);rows.forEach(function(c,i){var g=G[i],gc=Gc[g.k];var d=gc?(mes==='nombre'?evo(g.a.n,gc.n):(vt(g.a)!=null&&vt(gc)!=null?vt(g.a)-vt(gc):null)):null,f=fleche(d,mes==='transfo'?' pts':mes==='delai'?' j':' %');c.push({t:gc?f.t:'nouveau',cls:f.cls});});}
    var tr=mes==='transfo'?[{t:'Total'},{t:nb(tot.w)},{t:nb(tot.l)},{t:pc0(vt(tot))}]:mes==='delai'?[{t:'Total'},{t:nb(tot.nd)},{t:tot.delai==null?'—':Math.round(tot.delai)+' j'}]:[{t:'Total'},{t:nb(tot.n)},{t:eur0(tot.ht)},{t:'100 %'}];if(Lc)tr.push({t:''});
    r.a14.grille={cols:cols,w:w,rows:rows,total:tr};r.exportRows={cols:cols,rows:rows.map(function(c){return c.map(function(x){return x.t;});}).concat([tr.map(function(x){return x.t;})]),mod:'offres'};}
  if(mes==='transfo')r.a14.phrase='Les '+nb(tot.run)+' offre'+(tot.run>1?'s':'')+' encore en cours ne '+(tot.run>1?'sont':'est')+' pas comptée'+(tot.run>1?'s':'')+' : ni gagnée'+(tot.run>1?'s':'')+' ni perdue'+(tot.run>1?'s':'')+'.';
  r.a14.suites=[];if(mes==='transfo'&&!enMontant)r.a14.suites.push([s.q+' en montant','En montant']);if(dim!=='marque')r.a14.suites.push([base(s.q)+' par marque','Par marque']);if(dim!=='com')r.a14.suites.push([base(s.q)+' par commercial','Par commercial']);if(!Lc)r.a14.suites.push([s.q+' comparé à l’an dernier','Comparer à l’an dernier']);
  r.note='Période : date d’envoi de l’offre. Gagnée / perdue : résultat saisi dans l’offre (mêmes règles que le module Offres).';return r;}

/* ---------- TÂCHES ---------- */
function repTaches(s){var A=outils(),n=s.n;if(!A.CAN('communication'))return refus(null,'communication');
  var gs=groupesDe(s.nT||n),ratio=gs.length>=2&&/ (par rapport|sur|vs|versus|ratio|divise|compare|comparees?|contre|\/) /.test(' '+nrm(s.q.replace(/\//g,' sur '))+' ');
  var tout=taches(),P=s.P,dim=s.dim||(ratio?null:'type');
  function filtre(t,PP){return dans(t.date,PP)&&(!s.com||nrm(t.com)===nrm(s.com))&&(!s.client||t.c===s.client);}
  var L=tout.filter(function(t){return filtre(t,P);});
  function cpt(items,g){var p=0,f=0;items.forEach(function(t){if(!g||t.g===g){p++;if(t.fait)f++;}});return {p:p,f:f};}
  if(ratio){var a=gs[0],b=gs[1],na=GROUPES.filter(function(x){return x[0]===a;})[0][1],nbb=GROUPES.filter(function(x){return x[0]===b;})[0][1];
    var num_=cpt(L,a).f,den=cpt(L,b).p,tx=den?num_/den*100:null,Pp=s.Pc||precedente(P),Lp=Pp?tout.filter(function(t){return filtre(t,Pp);}):null,txp=null;if(Lp){var dp=cpt(Lp,b).p;txp=dp?cpt(Lp,a).f/dp*100:null;}
    var lb=b==='bureau'?'tâches de bureau':nbb.toLowerCase()+'s',la=(na==='Visite'?'visites':na.toLowerCase()+'s')+' terminées';
    var r=rep(na+(na==='Visite'?'s':'')+' terminées / '+lb+' · '+libP(P));
    r.a14.compris=['tâches','type '+na+' (terminées)','divisé par '+lb+' (toutes)',libP(P)].concat(s.com?['commercial '+s.com]:[],Pp?['comparé à '+Pp.label]:[]);modifier(r,s);
    r.kpis=[{v:nb(num_),l:la},{v:nb(den),l:lb},{v:pc0(tx),l:'taux'}];
    r.a14.phraseAvant='Soit <b>'+(tx==null?'—':Math.round(tx))+' '+esc(la)+' pour 100 '+esc(lb)+'</b>'+(Pp?' ('+esc(Pp.label)+' : '+pc0(txp)+(tx!=null&&txp!=null?', <span class="'+fleche(tx-txp).cls+'">'+esc(fleche(tx-txp,' pts').t)+'</span>':'')+')':'')+'.';
    r.a14.grille=grilleTypes(L);r.exportRows={cols:r.a14.grille.cols,rows:r.a14.grille.rows.map(function(c){return c.map(function(x){return x.t;});}),mod:'communication'};
    r.a14.suites=[[base(s.q)+' par commercial','Par commercial'],['tâches par semaine '+libP(P),'Par semaine']];r.suggestions=['visites prévues non faites '+libP(P),'clients non visités depuis 6 mois'];
    r.note='Tâches de bureau = Administratif, Email, Rapport, Présentation, Mailing (définition validée). Terminée = état « réalisé » ou « terminé ». Tâches du planning des clients et tâches internes ; les propositions automatiques du calendrier ne sont pas comptées.';return r;}
  var nonFaites=/ (non faites?|non realisees?|pas faites?|manquees?|non terminees?) /.test(n);
  if(nonFaites){var g0=gs[0]||'visite',LL=L.filter(function(t){return t.g===g0&&!t.fait&&t.date&&t.date<=today();}),rn=rep((g0==='visite'?'Visites':'Tâches')+' prévues non faites · '+libP(P));
    rn.a14.compris=['tâches','type '+GROUPES.filter(function(x){return x[0]===g0;})[0][1],'non terminées','date passée',libP(P)];modifier(rn,s);rn.kpis=[{v:nb(LL.length),l:'non faites',cls:LL.length?'warn':''}];
    LL.sort(function(x,y){return x.date<y.date?-1:1;}).slice(0,12).forEach(function(t){rn.lignes.push({g:(t.c?A.cname(t.c):'Interne')+(t.com?' · '+t.com:''),d:frD(t.date),cls:'warn',act:t.c?{fn:'client',args:[A.cid(t.c)]}:null});});
    rn.exportRows={cols:['Client','Commercial','Type','Date'],rows:LL.map(function(t){return [t.c?A.cname(t.c):'Interne',t.com,t.l,frD(t.date)];}),mod:'communication'};return rn;}
  var r2=rep((dim==='type'?'Tâches par type':'Tâches '+PAR_DIM[dim])+' · '+libP(P));
  var LF=gs.length===1&&dim!=='type'?L.filter(function(t){return t.g===gs[0];}):L;
  r2.a14.compris=['tâches','prévues et terminées'].concat(gs.length===1&&dim!=='type'?['type '+GROUPES.filter(function(x){return x[0]===gs[0];})[0][1]]:[],s.com?['commercial '+s.com]:[],[PAR_DIM[dim]||'par type',libP(P)]);modifier(r2,s);
  var t0=cpt(LF);r2.kpis=[{v:nb(t0.p),l:'tâches prévues'},{v:nb(t0.f),l:'terminées'},{v:pc0(t0.p?t0.f/t0.p*100:null),l:'réalisation'}];
  if(dim==='type')r2.a14.grille=grilleTypes(LF);
  else{var key=cleDim(dim,A),G=regroupe(LF,key,function(it,k){return labelDim(dim,k,it,A);});G.forEach(function(g){g.a=cpt(g.it);});trier(dim,G,function(g){return g.a.p;});if(s.top)G=G.slice(0,s.top);
    r2.a14.grille={cols:[NOM_DIM[dim],'Prévues','Terminées','Réalisation'],w:[38,17,19,26],rows:G.map(function(g){var t=g.a.p?g.a.f/g.a.p*100:0;return [{t:g.l},{t:nb(g.a.p)},{t:nb(g.a.f)},{t:pc0(t),bar:t}];}),total:[{t:'Total'},{t:nb(t0.p)},{t:nb(t0.f)},{t:pc0(t0.p?t0.f/t0.p*100:null)}]};}
  r2.exportRows={cols:r2.a14.grille.cols,rows:r2.a14.grille.rows.map(function(c){return c.map(function(x){return x.t;});}),mod:'communication'};
  r2.a14.suites=[];if(dim!=='com')r2.a14.suites.push([base(s.q)+' par commercial','Par commercial']);if(dim!=='semaine')r2.a14.suites.push(['tâches par semaine '+libP(P),'Par semaine']);r2.suggestions=['taux de visites terminées par rapport aux tâches de bureau '+libP(P)];
  r2.note='Prévues = tâches datées dans la période (hors annulées) ; terminées = état « réalisé » ou « terminé ». Planning des clients et tâches internes ; propositions automatiques exclues.';return r2;}
function grilleTypes(L){function cpt(g,l){var p=0,f=0;L.forEach(function(t){if(t.g===g&&(!l||t.l===l)){p++;if(t.fait)f++;}});return {p:p,f:f};}
  var rows=[],tp=0,tf=0;function ligne(lab,c,sous,barreOk){var t=c.p?c.f/c.p*100:0;rows.push([{t:lab},{t:nb(c.p)},{t:nb(c.f)},{t:c.p?pc0(t):'—',bar:barreOk?t:null}]);}
  GROUPES.forEach(function(G){var c=cpt(G[0]);tp+=c.p;tf+=c.f;if(G[0]==='bureau'){ligne('Bureau (total)',c,false,true);['Administratif','Email','Rapport','Présentation','Mailing'].forEach(function(l){var cc=cpt('bureau',l);if(cc.p)ligne('· '+l,cc,true,false);});}
    else if(c.p||G[0]==='visite')ligne(G[1],c,false,true);});
  return {cols:['Type de tâche','Prévues','Terminées','Réalisation'],w:[38,17,19,26],rows:rows,total:[{t:'Total'},{t:nb(tp)},{t:nb(tf)},{t:pc0(tp?tf/tp*100:null)}]};}

/* ---------- SAV ---------- */
function repSav(s){var A=outils(),n=s.n;if(!A.CAN('sav'))return refus(null,'sav');var mes=/ (delai|delais|duree|temps) /.test(n)?'delai':'nombre',dim=s.dim||'type';
  var L=savS().filter(function(x){return dans(x.date,s.P)&&(!s.client||x.client===A.cname(s.client));});
  var r=rep((mes==='delai'?'Délai moyen d’intervention':'Interventions SAV')+' '+PAR_DIM[dim]+' · '+libP(s.P));r.a14.compris=['interventions SAV',mes==='delai'?'jours entre création et intervention':'nombre',PAR_DIM[dim],libP(s.P)];modifier(r,s);
  var key=cleDim(dim,A),G=regroupe(L,key,function(it,k){return labelDim(dim,k,it,A);});function moy(it){var d=it.map(function(x){return x.delai;}).filter(function(x){return x!=null&&x>=0;});return d.length?d.reduce(function(a,b){return a+b;},0)/d.length:null;}
  G.forEach(function(g){g.n=g.it.length;g.d=moy(g.it);});trier(dim,G,function(g){return mes==='delai'?(g.d||0):g.n;});var mx=0;G.forEach(function(g){mx=Math.max(mx,mes==='delai'?(g.d||0):g.n);});
  r.kpis=[{v:nb(L.length),l:'interventions'},{v:moy(L)==null?'—':Math.round(moy(L))+' j',l:'délai moyen'}];
  r.a14.grille={cols:[NOM_DIM[dim],'Interventions','Délai moyen'],w:[44,24,32],rows:G.map(function(g){return [{t:g.l},{t:nb(g.n),bar:mes==='nombre'?barre(g.n,mx):null},{t:g.d==null?'—':Math.round(g.d)+' j',bar:mes==='delai'?barre(g.d||0,mx):null}];}),total:[{t:'Total'},{t:nb(L.length)},{t:moy(L)==null?'—':Math.round(moy(L))+' j'}]};
  r.exportRows={cols:r.a14.grille.cols,rows:r.a14.grille.rows.map(function(c){return c.map(function(x){return x.t;});}),mod:'sav'};r.a14.suites=[['interventions SAV par technicien '+libP(s.P),'Par technicien'],['interventions SAV par mois '+libP(s.P),'Par mois']];
  r.note='Délai = jours entre la création de l’intervention et sa date prévue.';return r;}

/* ---------- CLIENTS ---------- */
function repNonVisites(s){var A=outils(),n=s.n;if(!A.CAN('clients'))return refus(null,'clients');var m=/ (\d{1,2}) mois /.exec(n),mois=m?Number(m[1]):6,lim=new Date();lim.setMonth(lim.getMonth()-mois);var L0=iso(lim);
  var avecOffre=/ (avec|ayant) (une )?(offres?|devis)( en cours)? | offres? en cours /.test(n),TT=A.CAN('communication')?taches():[],OC={};
  if(avecOffre&&A.CAN('offres'))A.offres().forEach(function(x){if(x.etat==='en cours'){var k=A.cid(x.c);OC[k]=OC[k]||{n:0,ht:0};OC[k].n++;OC[k].ht+=x.m.dev==='EUR'&&x.m.ht?x.m.ht:0;}});
  var L=A.clients().map(function(c){return {c:c,d:derniereVisite(c,TT),o:OC[A.cid(c)]};}).filter(function(x){return !x.d||x.d<L0;});
  var LL=avecOffre?L.filter(function(x){return x.o;}):L;
  var r=rep(nb(LL.length)+' client'+(LL.length>1?'s':'')+(avecOffre?' avec offre en cours,':'')+' sans visite depuis '+mois+' mois');
  r.a14.compris=['clients','dernière visite > '+mois+' mois'].concat(avecOffre?['avec offre en cours']:[]);modifier(r,s);
  r.kpis=[{v:nb(L.length),l:'clients sans visite '+mois+' mois'}];if(avecOffre){var ht=LL.reduce(function(a,x){return a+x.o.ht;},0);r.kpis.push({v:nb(LL.length),l:'dont avec offre',cls:LL.length?'warn':''},{v:eur0(ht),l:'HT en offre'});}
  LL.sort(function(a,b){if(avecOffre&&b.o.ht!==a.o.ht)return b.o.ht-a.o.ht;return (a.d||'')<(b.d||'')?-1:1;});
  LL.slice(0,12).forEach(function(x){r.lignes.push({g:A.cname(x.c),d:(x.d?'visite '+frD(x.d):'jamais visité')+(x.o?' · '+eur0(x.o.ht):''),act:{fn:'client',args:[A.cid(x.c)]}});});
  r.exportRows={cols:['Client','Dernière visite','Offres en cours','Montant HT'],rows:LL.map(function(x){return [A.cname(x.c),x.d?frD(x.d):'jamais',x.o?String(x.o.n):'0',x.o?eur0(x.o.ht):''];}),mod:'clients'};
  if(!avecOffre)r.suggestions=['clients non visités depuis '+mois+' mois avec offre en cours'];r.a14.suites=[['clients non visités depuis 3 mois','3 mois'],['clients non visités depuis 12 mois','12 mois']];
  r.note='Dernière visite : date de la fiche, historique des visites et visites terminées du planning.';return r;}
function repNouveaux(s){var A=outils();if(!A.CAN('clients'))return refus(null,'clients');var P=s.P,L=A.clients().filter(function(c){return dans(isoDe(c._created_at),P);});
  var r=rep(nb(L.length)+' nouveau'+(L.length>1?'x':'')+' client'+(L.length>1?'s':'')+' · '+libP(P));r.a14.compris=['clients','date de création',libP(P)];modifier(r,s);
  L.sort(function(a,b){return String(b._created_at)<String(a._created_at)?-1:1;}).slice(0,12).forEach(function(c){r.lignes.push({g:A.cname(c),d:frD(isoDe(c._created_at)),act:{fn:'client',args:[A.cid(c)]}});});
  r.exportRows={cols:['Client','Créé le'],rows:L.map(function(c){return [A.cname(c),frD(isoDe(c._created_at))];}),mod:'clients'};r.note='D’après la date de création de la fiche.';return r;}
function repEvolClients(s){var A=outils();if(!A.CAN('billing'))return refus(null,'billing');var P=s.P,Pc=s.Pc||decale(P,-1),hausse=/ (en hausse|en progression|qui progressent) /.test(s.n),V={};
  A.factures().forEach(function(x){var k=A.cid(x.c);V[k]=V[k]||{c:x.c,a:0,b:0};if(dans(x.date,P))V[k].a+=x.a;if(dans(x.date,Pc))V[k].b+=x.a;});
  var L=Object.keys(V).map(function(k){return V[k];}).filter(function(x){return hausse?x.a>x.b:x.a<x.b;}).sort(function(x,y){return hausse?(y.a-y.b)-(x.a-x.b):(x.a-x.b)-(y.a-y.b);});
  var r=rep('Clients '+(hausse?'en hausse':'en baisse')+' · '+libP(P)+' comparé à '+Pc.label);r.a14.compris=['CA facturé HT','par client',libP(P),'comparé à '+Pc.label];modifier(r,s);
  r.kpis=[{v:nb(L.length),l:'clients '+(hausse?'en hausse':'en baisse'),cls:hausse?'ok':L.length?'warn':''}];
  r.a14.grille={cols:['Client',libP(P),Pc.label,'Écart'],w:[34,22,22,22],rows:L.slice(0,s.top||15).map(function(x){var f=fleche(evo(x.a,x.b),' %');return [{t:A.cname(x.c)},{t:eur0(x.a)},{t:eur0(x.b)},{t:x.b?f.t:'nouveau',cls:f.cls}];})};
  r.exportRows={cols:r.a14.grille.cols,rows:L.map(function(x){return [A.cname(x.c),eur0(x.a),eur0(x.b),eur0(x.a-x.b)];}),mod:'billing'};r.note='CA facturé HT de chaque client sur les deux périodes.';return r;}
function repSansFacture(s){var A=outils();if(!A.CAN('billing'))return refus(null,'billing');var m=/ (\d{1,2}) mois /.exec(s.n),mois=m?Number(m[1]):12,lim=new Date();lim.setMonth(lim.getMonth()-mois);var L0=iso(lim),D={};
  A.factures().forEach(function(x){var k=A.cid(x.c);if(!D[k]||x.date>D[k])D[k]=x.date;});var L=A.clients().filter(function(c){var d=D[A.cid(c)];return !d||d<L0;});
  var r=rep(nb(L.length)+' client'+(L.length>1?'s':'')+' sans facture depuis '+mois+' mois');r.a14.compris=['clients','dernière facture > '+mois+' mois'];modifier(r,s);
  L.slice(0,12).forEach(function(c){var d=D[A.cid(c)];r.lignes.push({g:A.cname(c),d:d?'dernière facture '+frD(d):'jamais facturé',act:{fn:'client',args:[A.cid(c)]}});});
  r.exportRows={cols:['Client','Dernière facture'],rows:L.map(function(c){var d=D[A.cid(c)];return [A.cname(c),d?frD(d):'jamais'];}),mod:'billing'};return r;}
function repMaisPas(s){var A=outils();if(!A.CAN('billing'))return refus(null,'billing');var a=s.marques[0],b=s.marques[1],P=s.P,X={};
  ventes().forEach(function(it){if(!dans(it.date,P)||(s.cats.length&&s.cats.indexOf(it.cat)<0))return;var k=A.cid(it.c);X[k]=X[k]||{c:it.c,a:0,b:false};if(it.marque===a)X[k].a+=it.ht||0;if(it.marque===b)X[k].b=true;});
  var L=Object.keys(X).map(function(k){return X[k];}).filter(function(x){return x.a>0&&!x.b;}).sort(function(x,y){return y.a-x.a;});
  var r=rep(nb(L.length)+' client'+(L.length>1?'s':'')+' qui achète'+(L.length>1?'nt':'')+' '+a+' mais pas '+b+' · '+libP(P));r.a14.compris=['clients','achats '+a,'aucun achat '+b].concat(s.cats.map(function(k){return 'catégorie '+CATS[k];}),[libP(P)]);modifier(r,s);
  L.slice(0,12).forEach(function(x){r.lignes.push({g:A.cname(x.c),d:eur0(x.a)+' '+a,act:{fn:'client',args:[A.cid(x.c)]}});});
  r.exportRows={cols:['Client','CA '+a+' HT'],rows:L.map(function(x){return [A.cname(x.c),eur0(x.a)];}),mod:'billing'};r.note='D’après les factures de la période (marque de la ligne, sinon de l’offre d’origine).';return r;}

/* ---------- QUALITÉ DES DONNÉES ---------- */
function repQualite(s){var A=outils(),n=s.n,Y=String(new Date().getFullYear()),P=s.P||{du:Y+'-01-01',au:Y+'-12-31',label:Y};
  var seul=/ (sans lignes?|non ventilees?) /.test(n)?'lignes':/ sans echeance /.test(n)?'echeance':/ sans commercial /.test(n)?'commercial':null;var r;
  if(seul==='lignes'){if(!A.CAN('billing'))return refus(null,'billing');var F=A.factures().filter(function(x){return dans(x.date,P);}),S=F.filter(function(x){return !(Array.isArray(x.f.lignes)&&x.f.lignes.length);}),ht=S.reduce(function(a,x){return a+x.a;},0),tot=F.reduce(function(a,x){return a+x.a;},0);
    r=rep('Qualité des données · factures sans lignes d’articles');r.a14.compris=['factures','sans lignes d’articles',libP(P)];modifier(r,s);
    r.kpis=[{v:nb(S.length),l:'factures '+libP(P),cls:S.length?'warn':''},{v:eur0(ht),l:'HT non ventilés'},{v:pc(tot?ht/tot*100:0),l:'du CA '+libP(P)}];
    r.a14.phraseAvant='Ces factures comptent dans le CA total. Dans les statistiques par marque ou catégorie, elles prennent la catégorie de la facture et la marque de son offre d’origine ; elles n’ont ni article ni quantité.';
    S.slice(0,10).forEach(function(x){r.lignes.push({g:'Facture '+(x.f.number||x.f.id||'')+' · '+A.cname(x.c),d:eur0(x.a)+' · '+frD(x.date),act:{fn:'client',args:[A.cid(x.c)]}});});
    r.exportRows={cols:['Facture','Client','Date','Montant HT'],rows:S.map(function(x){return [String(x.f.number||x.f.id||''),A.cname(x.c),frD(x.date),eur0(x.a)];}),mod:'billing'};return r;}
  r=rep('Qualité des données');r.sous='Points à compléter pour des statistiques fiables.';r.a14.compris=['contrôles des données',libP(P)];modifier(r,s);
  if(A.CAN('billing')){var F2=A.factures().filter(function(x){return dans(x.date,P);}),S2=F2.filter(function(x){return !(Array.isArray(x.f.lignes)&&x.f.lignes.length);});r.lignes.push({g:'Factures '+libP(P)+' sans lignes d’articles',d:nb(S2.length)+' / '+nb(F2.length),cls:S2.length?'warn':'ok'});}
  if(A.CAN('offres')){var O=A.offres(),R=O.filter(function(x){return x.etat==='en cours';});
    if(!seul||seul==='echeance')r.lignes.push({g:'Offres en cours sans échéance',d:nb(R.filter(function(x){return !x.o.echeance;}).length)+' / '+nb(R.length),cls:R.some(function(x){return !x.o.echeance;})?'warn':'ok'});
    if(!seul||seul==='commercial')r.lignes.push({g:'Offres sans commercial',d:nb(O.filter(function(x){return !x.com;}).length)+' / '+nb(O.length),cls:O.some(function(x){return !x.com;})?'warn':'ok'});
    if(!seul)r.lignes.push({g:'Offres sans marque',d:nb(O.filter(function(x){return !x.marque;}).length)+' / '+nb(O.length),cls:O.some(function(x){return !x.marque;})?'warn':'ok'});}
  if(!seul&&A.CAN('clients')){var C=A.clients();r.lignes.push({g:'Clients sans ville',d:nb(C.filter(function(c){return !String(c[A.F('city')]||'').trim();}).length)+' / '+nb(C.length),cls:'warn'});}
  if(!r.lignes.length)return refus(null,'clients');r.a14.suites=[['factures sans lignes '+libP(P),'Factures sans lignes']];return r;}

/* ---------- A14B : articles (taux de vente par référence, une référence, couverture du Listing) ---------- */
function eur2(n){return n==null||!Number.isFinite(Number(n))?'—':Number(n).toLocaleString('fr-FR',{minimumFractionDigits:2,maximumFractionDigits:2})+' €';}
function r2(x){return Math.round(x*100)/100;}
function r1(x){return Math.round(x*10)/10;}
/* référence citée dans la question : un mot (ou 2-3 mots collés) dont la clé est une référence du Listing, sinon d'une ligne manuelle de facture.
   Garde-fous : au moins 4 caractères et un chiffre ; jamais une année ; un nombre seul doit avoir 6 chiffres ou un séparateur (pas « 5000 €»). */
function refDe(q){if(!LST.pret)return null;var A=outils();
  var W=String(q||'').split(/\s+/).map(function(w){return w.replace(/^(?:l|d)[’']/i,'').replace(/^[«"“(\[]+|[»"”)\].,;:!?]+$/g,'');}).filter(Boolean);
  function ok(raw,k){if(k.length<4||!/\d/.test(k)||/^(19|20)\d\d$/.test(k))return false;if(/^\d+$/.test(k)&&k.length<6&&!/[-./]/.test(raw))return false;return true;}
  var C=[];for(var len=3;len>=1;len--)for(var i=0;i+len<=W.length;i++){var raw=W.slice(i,i+len).join(' '),k=refKey(raw);if(ok(raw,k))C.push({raw:raw,k:k});}
  for(var j=0;j<C.length;j++)if(LST.parRef[C[j].k])return {k:C[j].k,raw:C[j].raw,art:LST.parRef[C[j].k],ref:LST.parRef[C[j].k].r,des:LST.parRef[C[j].k].d};
  if(!C.length)return null;var M={};
  try{A.factures().forEach(function(x){(Array.isArray(x.f.lignes)?x.f.lignes:[]).forEach(function(l){var k=refKey(l.reference);if(k&&!M[k]&&!(l.articleId&&LST.parId[l.articleId]))M[k]={r:String(l.reference||'').trim(),d:String(l.designation||'').trim()};});});}catch(e){globalThis.__mgtC&&globalThis.__mgtC(1410,e)}
  for(var m=0;m<C.length;m++)if(M[C[m].k])return {k:C[m].k,raw:C[m].raw,art:null,ref:M[C[m].k].r,des:M[C[m].k].d};
  return null;}
function cleArt(it){return it.art?'L:'+it.art.id:it.ligne?'#hors':'#sans';}
function agrArt(items,A){var ht=0,q=0,F={},C={};items.forEach(function(it){ht+=it.ht||0;q+=it.qte||0;var c=A.cid(it.c);F[it.fid+'|'+c]=1;C[c]=1;});return {ht:ht,q:q,nf:Object.keys(F).length,nc:Object.keys(C).length};}
function filtresCompris(s,A){return s.cats.map(function(k){return 'catégorie '+CATS[k];}).concat(s.marques.map(function(b){return 'marque '+b;}),s.com?['commercial '+s.com]:[],s.client?['client '+A.cname(s.client)]:[]);}

/* 1. taux de vente par article : toutes les références du Listing vendues, tri CA (ou quantités), comparaison à l'année précédente */
function repArticles(s,mes){var A=outils(),n=s.n,P=s.P,Pc=s.Pc||(P&&!P.tout?decale(P,-1):null);
  var parQ=mes==='qte'||/ (par quantite|par quantites|en quantite|en quantites|selon la quantite|selon les quantites) /.test(n),inv=/ (moins vendus?|moins vendues?|plus faibles?) /.test(n),top=s.topX;
  function filtre(it,PP){return dans(it.date,PP)&&(!s.cats.length||s.cats.indexOf(it.cat)>=0)&&(!s.marques.length||s.marques.indexOf(it.marque)>=0)&&(!s.com||nrm(it.com)===nrm(s.com))&&(!s.client||it.c===s.client);}
  var tout=ventes(),L=tout.filter(function(it){return filtre(it,P);}),Lc=Pc?tout.filter(function(it){return filtre(it,Pc);}):null;
  var G={},ord=[];L.forEach(function(it){var k=cleArt(it);if(!G[k]){G[k]={k:k,it:[],art:it.art,ref:it.art?(it.art.r||it.ref):'',des:it.art?(it.art.d||it.des):''};ord.push(G[k]);}G[k].it.push(it);});
  ord.forEach(function(g){g.a=agrArt(g.it,A);});
  var Gc={};if(Lc){var tmp={};Lc.forEach(function(it){var k=cleArt(it);(tmp[k]=tmp[k]||[]).push(it);});Object.keys(tmp).forEach(function(k){Gc[k]=agrArt(tmp[k],A);});}
  var arts=ord.filter(function(g){return g.art;}),hors=G['#hors']||null,sans=G['#sans']||null;
  var tl=agrArt(L.filter(function(it){return it.ligne;}),A),tc=Lc?agrArt(Lc.filter(function(it){return it.ligne;}),A):null;
  var vk=function(a){return parQ?a.q:a.ht;};
  arts.sort(function(x,y){var d=(vk(y.a)-vk(x.a))||(parQ?y.a.ht-x.a.ht:y.a.q-x.a.q);if(inv)d=-d;return d||(x.ref<y.ref?-1:x.ref>y.ref?1:0);});
  var choix=top&&arts.length>top?arts.slice(0,top):arts,aff=choix.length>200?choix.slice(0,200):choix,labC=Pc?Pc.label:'';
  var r=rep((parQ?'Quantités vendues':'Taux de vente')+' par article · '+libP(P));
  r.a14.compris=[parQ?'quantités vendues':'CA facturé HT','par article (référence)','lignes de factures'].concat(filtresCompris(s,A),[parQ?'tri par quantités':'tri par CA'],inv?['du moins vendu au plus vendu']:[],top?['top '+top]:[],[libP(P)],Pc?['comparé à '+labC]:[]);modifier(r,s);
  r.kpis=[{v:eur0(tl.ht),l:'CA HT des lignes'},{v:nb(arts.length),l:'référence'+(arts.length>1?'s':'')+' du Listing vendue'+(arts.length>1?'s':'')},{v:nb(tl.q),l:'quantités'}];
  if(tc){var fk=fleche(evo(tl.ht,tc.ht),' %');r.kpis.push({v:fk.t,l:'vs '+labC+' ('+eur0(tc.ht)+')',cls:fk.cls==='up'?'ok':fk.cls==='down'?'bad':''});}
  var cols=['Article','Qté','Part qté','CA HT','Part CA','Fact.','Clients'],w=[30,9,11,15,12,8,9];if(Pc){cols.push('vs '+labC);w.push(13);}
  var mx=0;aff.forEach(function(g){mx=Math.max(mx,vk(g.a));});
  function ligneG(g,lab,sub){var c=[{t:sub?lab+' · '+sub:lab,h1:lab,sub:sub||''},{t:nb(g.a.q)},{t:pc(tl.q?g.a.q/tl.q*100:0),bar:parQ?barre(g.a.q,mx):null},{t:eur0(g.a.ht)},{t:pc(tl.ht?g.a.ht/tl.ht*100:0),bar:parQ?null:barre(g.a.ht,mx)},{t:nb(g.a.nf)},{t:nb(g.a.nc)}];
    if(Pc){var gc=Gc[g.k],ff=fleche(evo(g.a.ht,gc?gc.ht:0),' %');c.push(gc&&gc.ht?{t:ff.t,cls:ff.cls}:{t:'nouveau'});}return c;}
  var rows=aff.map(function(g){return ligneG(g,g.ref||'(sans référence)',g.des);});
  if(hors&&!top)rows.push(ligneG(hors,'Hors Listing',nb(hors.it.length)+' ligne'+(hors.it.length>1?'s':'')+' manuelle'+(hors.it.length>1?'s':'')));
  var tr=[{t:'Total des lignes'},{t:nb(tl.q)},{t:'100 %'},{t:eur0(tl.ht)},{t:'100 %'},{t:nb(tl.nf)},{t:nb(tl.nc)}];if(Pc){var ft=fleche(evo(tl.ht,tc.ht),' %');tr.push({t:ft.t,cls:ft.cls});}
  r.a14.grille={cols:cols,w:w,rows:rows,total:tr,large:true,titre:'Taux de vente par article'};
  if(aff.length){var g0=aff[0],v0=vk(g0.a),t0=parQ?tl.q:tl.ht;r.a14.phrase=(inv?'Le moins vendu : ':'En tête : ')+'<b>'+esc(g0.ref)+'</b>'+(g0.des?' ('+esc(g0.des)+')':'')+' avec '+esc(parQ?nb(v0)+' unité'+(v0>1?'s':''):eur0(v0))+', soit '+pc(t0?v0/t0*100:0)+(parQ?' des quantités.':' du CA des lignes.');}
  else r.a14.phrase='Aucune ligne d’article vendue pour cette période et ces filtres.';
  if(hors)r.a14.phrase+=' Hors Listing : '+esc(eur0(hors.a.ht))+' ('+pc(tl.ht?hors.a.ht/tl.ht*100:0)+').';
  var exC=['Référence','Désignation','Marque','Catégorie','Qté','Part qté (%)','CA HT','Part CA (%)','Factures','Clients'];if(Pc)exC.push('CA HT '+labC);
  function exL(g,ref,des,m,c){var x=[ref,des,m,c,g.a.q,r1(tl.q?g.a.q/tl.q*100:0),r2(g.a.ht),r1(tl.ht?g.a.ht/tl.ht*100:0),g.a.nf,g.a.nc];if(Pc)x.push(r2(Gc[g.k]?Gc[g.k].ht:0));return x;}
  var exR=choix.map(function(g){return exL(g,g.ref,g.des,g.art.m,CATS[g.art.c]||g.art.c);});if(hors&&!top)exR.push(exL(hors,'','Hors Listing (lignes manuelles)','',''));
  r.exportRows={cols:exC,rows:exR,mod:'billing'};
  r.a14.suites=[parQ?['taux de vente par article '+libP(P),'Trier par CA']:['quantités vendues par article '+libP(P),'Trier par quantités'],['articles du Listing vendus '+libP(P),'Couverture du Listing']];
  if(!inv)r.a14.suites.push(['articles les moins vendus '+libP(P),'Les moins vendus']);
  var notes=['Articles = lignes de factures reliées au Listing (identifiant ou référence). Parts : sur le total des lignes (Listing + hors Listing).'];
  if(hors)notes.push('Hors Listing = lignes saisies à la main, sans article du Listing, comptées à part.');
  if(sans)notes.push(nb(sans.it.length)+' facture'+(sans.it.length>1?'s':'')+' sans lignes ('+eur0(sans.a.ht)+' HT) ne peu'+(sans.it.length>1?'vent':'t')+' pas être répartie'+(sans.it.length>1?'s':'')+' par article : '+(sans.it.length>1?'elles ne sont':'elle n’est')+' pas dans ce tableau.');
  if(choix.length>aff.length)notes.push('Les 200 premières références sont affichées ; l’export CSV contient les '+nb(choix.length)+'.');
  if(!LST.pret)notes.push('Listing en cours de lecture : relancez la question.');
  r.note=notes.join(' ');return r;}

/* 2. une référence précise */
function repArticle1(s){var A=outils();if(!A.CAN('billing'))return refus(null,'billing');var P=s.P,Pc=s.Pc||(P&&!P.tout?decale(P,-1):null),R1=s.art1,a=R1.art,k=R1.k;
  function est(it){return it.ligne&&(a?(it.art&&it.art.id===a.id):(!it.art&&refKey(it.ref)===k));}
  var tout=ventes(),M=tout.filter(est),L=M.filter(function(it){return dans(it.date,P);}),Lc=Pc?M.filter(function(it){return dans(it.date,Pc);}):null;
  var x0=L[0]||M[0]||{},ref=a?a.r:R1.ref,des=a?a.d:R1.des,mq=a?a.m:(x0.marque||''),cat=a?a.c:(x0.cat||'');
  var t=agrArt(L,A),tc=Lc?agrArt(Lc,A):null,LP=tout.filter(function(it){return it.ligne&&dans(it.date,P);});
  var Tm=agrArt(LP.filter(function(it){return mq&&it.marque===mq;}),A),Tk=agrArt(LP.filter(function(it){return cat&&it.cat===cat;}),A),Tt=agrArt(LP,A);
  var r=rep('Article '+ref+' · '+libP(P));
  r.sous=[des,mq,CATS[cat]||'',a&&a.f?'famille '+a.f:''].filter(Boolean).join(' · ')+(a?'':' · hors Listing (lignes manuelles)');
  r.a14.compris=['article '+ref,'lignes de factures',libP(P)].concat(Pc?['comparé à '+Pc.label]:[]);modifier(r,s);
  r.kpis=[{v:nb(t.q),l:'quantités vendues'},{v:eur0(t.ht),l:'CA HT'},{v:nb(t.nf),l:'facture'+(t.nf>1?'s':'')},{v:nb(t.nc),l:'client'+(t.nc>1?'s':'')}];
  if(tc){var fk=fleche(evo(t.ht,tc.ht),' %');r.kpis.push({v:tc.ht?fk.t:(t.ht?'nouveau':'—'),l:'CA vs '+Pc.label+' ('+eur0(tc.ht)+', '+nb(tc.q)+' u.)',cls:tc.ht?(fk.cls==='up'?'ok':fk.cls==='down'?'bad':''):''});}
  function prt(v,T){return T?v/T*100:0;}
  var G1={titre:'Part de l’article (taux de vente)',cols:['Part de l’article','en CA','en quantités'],w:[46,27,27],rows:[]};
  if(mq)G1.rows.push([{t:'dans la marque '+mq},{t:pc(prt(t.ht,Tm.ht)),bar:prt(t.ht,Tm.ht)},{t:pc(prt(t.q,Tm.q))}]);
  if(cat)G1.rows.push([{t:'dans la catégorie '+(CATS[cat]||cat)},{t:pc(prt(t.ht,Tk.ht)),bar:prt(t.ht,Tk.ht)},{t:pc(prt(t.q,Tk.q))}]);
  G1.rows.push([{t:'dans le total des lignes'},{t:pc(prt(t.ht,Tt.ht)),bar:prt(t.ht,Tt.ht)},{t:pc(prt(t.q,Tt.q))}]);
  var pu=t.q?t.ht/t.q:null,e=a&&a.pv&&pu!=null?evo(pu,a.pv):null;
  var G2={titre:'Prix unitaire HT',cols:['Prix unitaire HT','Montant','Écart / Listing'],w:[46,27,27],rows:[[{t:'Prix moyen facturé'},{t:eur2(pu)},{t:e==null?'—':(e>0.05?'+':e<-0.05?'−':'')+p1(Math.abs(e))+' %'}]]};
  if(a)G2.rows.push([{t:'Prix de vente du Listing'},{t:eur2(a.pv)},{t:''}]);
  /* prix d'achat : seulement avec le droit « prix d'achat », d'après les lignes de factures qui en ont un (le Listing ne le garde pas en clair depuis l'A3) */
  if(A.PA()){var mg=0,hm=0,qm=0;L.forEach(function(it){if(it.marge!=null&&it.qte){mg+=it.marge;hm+=it.ht||0;qm+=it.qte;}});
    if(qm){G2.rows.push([{t:'Prix d’achat moyen des lignes'},{t:eur2((hm-mg)/qm)},{t:''}]);G2.rows.push([{t:'Marge moyenne des lignes'},{t:pc(hm?mg/hm*100:null)},{t:''}]);}}
  r.a14.grilles=[G1,G2];
  r.a14.colonnes={pts:serieMois(L,P,'mois',function(items){return items.reduce(function(acc,it){return acc+(it.qte||0);},0);}),fmt:'n',unite:'quantités vendues par mois'};
  var der=M.slice().sort(function(x,y){return x.date<y.date?1:x.date>y.date?-1:0;})[0];
  r.a14.phrase=(L.length?'':'Aucune vente de cet article sur la période. ')+(der?'Dernière vente : <b>'+frD(der.date)+'</b> ('+esc(A.cname(der.c))+(der.fid?', facture '+esc(der.fid):'')+(jours(der.date,today())>=0?', il y a '+nb(jours(der.date,today()))+' j':'')+').':'Aucune vente enregistrée de cet article.');
  var C={},co=[];L.forEach(function(it){var c=A.cid(it.c);if(!C[c]){C[c]={c:it.c,q:0,ht:0};co.push(C[c]);}C[c].q+=it.qte||0;C[c].ht+=it.ht||0;});
  co.sort(function(x,y){return y.ht-x.ht;}).slice(0,8).forEach(function(x){r.lignes.push({g:A.cname(x.c),d:nb(x.q)+' u. · '+eur0(x.ht),act:{fn:'client',args:[A.cid(x.c)]}});});
  r.exportRows={cols:['Date','Facture','Client','Commercial','Qté','PU moyen HT','Montant HT'],rows:L.slice().sort(function(x,y){return x.date<y.date?-1:1;}).map(function(it){return [frD(it.date),it.fid,A.cname(it.c),it.com,it.qte==null?'':it.qte,it.qte?r2((it.ht||0)/it.qte):'',r2(it.ht||0)];}),mod:'billing'};
  r.a14.suites=[['taux de vente par article '+libP(P),'Tous les articles']];if(mq)r.a14.suites.push(['taux de vente par article '+mq+' '+libP(P),'Articles '+mq]);r.a14.suites.push(['articles du Listing vendus '+libP(P),'Couverture du Listing']);
  r.note='Ventes = lignes de factures reliées à cet article (identifiant ou référence). Prix moyen facturé = CA HT ÷ quantités, remises comprises. Prix du Listing = prix de vente actuel.'+(A.PA()?' Prix d’achat et marge : lignes de factures ayant un prix d’achat.':'');return r;}

/* 3. articles du Listing vendus (couverture) */
function repCouverture(s){var A=outils(),P=s.P;if(!A.CAN('billing'))return refus(null,'billing');
  if(!LST.pret){var rw=rep('Articles du Listing vendus');rw.sous='Le Listing est en cours de lecture : relancez la question dans un instant.';return rw;}
  var AR=LST.arts.filter(function(a){return (!s.marques.length||s.marques.indexOf(a.m)>=0)&&(!s.cats.length||s.cats.indexOf(a.c)>=0);});
  var V={},D={};ventes().forEach(function(it){if(!it.art)return;var id=it.art.id;if(!D[id]||it.date>D[id])D[id]=it.date;if(dans(it.date,P)&&(!s.com||nrm(it.com)===nrm(s.com))&&(!s.client||it.c===s.client))V[id]=1;});
  var vend=AR.filter(function(a){return V[a.id];}),jam=AR.filter(function(a){return !V[a.id];}).sort(function(x,y){return x.r<y.r?-1:x.r>y.r?1:0;}),tx=AR.length?vend.length/AR.length*100:null;
  var r=rep('Articles du Listing vendus · '+libP(P));
  r.a14.compris=['articles actifs du Listing','vendu = au moins une ligne de facture'].concat(filtresCompris(s,A),[libP(P)]);modifier(r,s);
  r.kpis=[{v:nb(vend.length)+' / '+nb(AR.length),l:'articles vendus'},{v:pc(tx),l:'taux de couverture'},{v:nb(jam.length),l:'non vendus · '+libP(P),cls:jam.length?'warn':''}];
  function grp(cle,lab,ordre){var G={};AR.forEach(function(a){var k=cle(a)||'~';G[k]=G[k]||{k:k,n:0,v:0};G[k].n++;if(V[a.id])G[k].v++;});var L=Object.keys(G).map(function(k){return G[k];});
    if(ordre)L.sort(function(x,y){var i=ordre.indexOf(x.k),j=ordre.indexOf(y.k);return (i<0?99:i)-(j<0?99:j);});else L.sort(function(x,y){return y.n-x.n||(x.k<y.k?-1:1);});
    if(!ordre&&L.length>9){var reste={k:'#autres',n:0,v:0};L.slice(8).forEach(function(g){reste.n+=g.n;reste.v+=g.v;});L=L.slice(0,8).concat([reste]);}
    return L.map(function(g){var t=g.n?g.v/g.n*100:0;return [{t:g.k==='#autres'?'Autres marques':g.k==='~'?'Non renseignée':lab(g.k)},{t:nb(g.n)},{t:nb(g.v)},{t:pc(t),bar:t}];});}
  var tot=[{t:'Total'},{t:nb(AR.length)},{t:nb(vend.length)},{t:pc(tx)}];
  r.a14.grilles=[{titre:'Par marque',cols:['Marque','Actifs','Vendus','Taux'],w:[34,18,18,30],rows:grp(function(a){return a.m;},function(k){return k;}),total:tot},
    {titre:'Par catégorie',cols:['Catégorie','Actifs','Vendus','Taux'],w:[34,18,18,30],rows:grp(function(a){return a.c;},function(k){return CATS[k]||k;},ORDRE_CAT),total:tot}];
  r.a14.phraseAvant='<b>'+nb(vend.length)+'</b> article'+(vend.length>1?'s':'')+' du Listing sur '+nb(AR.length)+' '+(vend.length>1?'ont':'a')+' été vendu'+(vend.length>1?'s':'')+(P&&!P.tout?' ('+esc(P.label)+')':'')+' : <b>'+pc(tx)+'</b>.';
  if(jam.length)r.a14.grilles.push({titre:'Non vendus'+(P&&!P.tout?' ('+P.label+')':'')+(jam.length>10?' : les 10 premiers sur '+nb(jam.length):''),cols:['Article','Marque','Dernière vente'],w:[50,22,28],
    rows:jam.slice(0,10).map(function(a){return [{t:a.r+(a.d?' · '+a.d:''),h1:a.r,sub:a.d},{t:a.m||'—'},{t:D[a.id]?frD(D[a.id]):'jamais'}];})});
  if(jam.length>10)r.a14.phrase=A.CAN('billing','export')?'Liste complète des '+nb(jam.length)+' articles non vendus : bouton « Exporter (CSV) ».':'La liste complète s’exporte avec le droit d’export.';
  r.exportRows={cols:['Référence','Désignation','Marque','Catégorie','Famille','Prix de vente Listing','Dernière vente'],rows:jam.map(function(a){return [a.r,a.d,a.m,CATS[a.c]||a.c,a.f,a.pv==null?'':a.pv,D[a.id]?frD(D[a.id]):'jamais'];}),mod:'billing'};
  r.a14.suites=[['taux de vente par article '+libP(P),'Taux de vente par article']];if(P&&!P.tout)r.a14.suites.push(['articles du Listing vendus depuis toujours','Toutes périodes']);
  r.note='Articles actifs = articles du Listing hors corbeille ('+nb(LST.arts.length)+' au total). Vendu = au moins une ligne de facture de la période reliée à l’article (identifiant ou référence). Lignes manuelles hors Listing et factures sans lignes non comptées. L’export CSV donne la liste des articles non vendus sur la période.';return r;}

/* ---------- A14B : classement des clients par visites ---------- */
function repClassVisites(s){var A=outils(),n=s.n,P=s.P;if(!A.CAN('communication'))return refus(null,'communication');if(!A.CAN('clients'))return refus(null,'clients');
  var inv=/ (moins visites?|le moins visite|les moins|moins souvent) /.test(n),top=s.topX,TT=taches(),V={},TOUS={};
  TT.forEach(function(t){if(t.g!=='visite'||!t.c)return;var k=A.cid(t.c);if(t.com&&(!TOUS[k]||(t.date||'')>=TOUS[k].d))TOUS[k]={d:t.date||'',com:t.com};
    if(!dans(t.date,P)||(s.com&&nrm(t.com)!==nrm(s.com)))return;V[k]=V[k]||{p:0,f:0,com:'',dc:''};V[k].p++;if(t.fait)V[k].f++;if(t.com&&(t.date||'')>=V[k].dc){V[k].dc=t.date||'';V[k].com=t.com;}});
  /* filtres : ville / gouvernorat cités dans la question, marque = type de client de la fiche */
  var FV=A.F('city'),FR=A.F('region'),FT=A.F('clientType'),villes={},vus=[];
  A.clients().forEach(function(c){[c[FV],c[FR]].forEach(function(v){var k=nrm(v);if(k.length>=3&&!villes[k]&&n.indexOf(' '+k+' ')>=0){villes[k]=String(v).trim();vus.push(String(v).trim());}});});
  var CL=A.clients().filter(function(c){if(vus.length&&!villes[nrm(c[FV])]&&!villes[nrm(c[FR])])return false;if(s.marques.length){var ty=' '+nrm(c[FT])+' ';if(!s.marques.some(function(b){return ty.indexOf(' '+nrm(b)+' ')>=0;}))return false;}return true;});
  var bill=A.CAN('billing'),CA={};if(bill)A.factures().forEach(function(x){if(dans(x.date,P)){var k=A.cid(x.c);CA[k]=(CA[k]||0)+x.a;}});
  var td=today(),L=CL.map(function(c){var k=A.cid(c),v=V[k]||{p:0,f:0,com:''},d=derniereVisite(c,TT);return {c:c,k:k,p:v.p,f:v.f,com:v.com||(TOUS[k]&&TOUS[k].com)||'',d:d,j:d?jours(d,td):null,ca:bill?(CA[k]||0):null};});
  L.sort(function(x,y){var d=(y.f-x.f)||(y.p-x.p);if(inv)d=-d;return d||A.cname(x.c).localeCompare(A.cname(y.c),'fr');});
  var rg=0,prev=null;L.forEach(function(x,i){if(prev===null||x.f!==prev)rg=i+1;prev=x.f;x.rang=rg;});
  var choix=top&&L.length>top?L.slice(0,top):L,aff=choix.length>200?choix.slice(0,200):choix;
  var tf=0,tp=0,nv=0,tca=0;L.forEach(function(x){tf+=x.f;tp+=x.p;if(x.f>0)nv++;tca+=x.ca||0;});
  var r=rep((inv?'Clients les moins visités':'Classement des clients par visites')+' · '+libP(P));
  r.a14.compris=['visites du planning','terminées et prévues','par client',inv?'du moins au plus visité':'du plus au moins visité'].concat(s.com?['commercial '+s.com]:[],vus.map(function(v){return 'ville '+v;}),s.marques.map(function(b){return 'clients '+b+' (type de client)';}),top?['top '+top]:[],[libP(P)]);modifier(r,s);
  r.kpis=[{v:nb(nv)+' / '+nb(L.length),l:'clients visités'},{v:nb(tf),l:'visites terminées'},{v:nb(tp),l:'visites prévues'},{v:pc0(tp?tf/tp*100:null),l:'réalisation'}];
  var cols=['Rang','Client','Terminées','Prévues','Réalis.','Dernière visite','Jours','Commercial'],w=[7,25,11,10,10,14,8,15];if(bill){cols.push('CA facturé');w.push(14);}
  var mx=0;aff.forEach(function(x){mx=Math.max(mx,x.f);});
  var rows=aff.map(function(x){var c=[{t:String(x.rang)},{t:A.cname(x.c)},{t:nb(x.f),bar:barre(x.f,mx)},{t:nb(x.p)},{t:x.p?pc0(x.f/x.p*100):'—'},{t:x.d?frD(x.d):'jamais'},{t:x.j==null?'—':nb(x.j)},{t:x.com||'—'}];if(bill)c.push({t:eur0(x.ca)});return c;});
  var tr=[{t:''},{t:'Total ('+nb(L.length)+' clients)'},{t:nb(tf)},{t:nb(tp)},{t:pc0(tp?tf/tp*100:null)},{t:''},{t:''},{t:''}];if(bill)tr.push({t:eur0(tca)});
  r.a14.grille={cols:cols,w:w,rows:rows,total:tr,large:true,gauche:[1],titre:'Classement des clients par visites'};
  if(aff.length&&!inv&&aff[0].f>0)r.a14.phrase='En tête : <b>'+esc(A.cname(aff[0].c))+'</b> avec '+nb(aff[0].f)+' visite'+(aff[0].f>1?'s':'')+' terminée'+(aff[0].f>1?'s':'')+(aff[0].p?' sur '+nb(aff[0].p)+' prévue'+(aff[0].p>1?'s':''):'')+'. ';
  else r.a14.phrase='';
  r.a14.phrase+=nb(L.length-nv)+' client'+(L.length-nv>1?'s':'')+' sans visite terminée sur la période'+(inv||top?'':' (en bas du classement, à 0)')+'.';
  var exC=['Rang','Client','Ville','Visites terminées','Visites prévues','Réalisation (%)','Dernière visite','Jours depuis','Commercial'];if(bill)exC.push('CA facturé HT');
  r.exportRows={cols:exC,rows:choix.map(function(x){var e=[x.rang,A.cname(x.c),String(x.c[FV]||'').trim(),x.f,x.p,x.p?Math.round(x.f/x.p*100):'',x.d?frD(x.d):'jamais',x.j==null?'':x.j,x.com];if(bill)e.push(r2(x.ca||0));return e;}),mod:'communication'};
  r.a14.suites=[[(inv?'clients les plus visités ':'clients les moins visités ')+libP(P),inv?'Les plus visités':'Les moins visités'],['visites terminées par commercial '+libP(P),'Par commercial'],['clients non visités depuis 6 mois','Non visités 6 mois']];
  var notes=['Visites = tâches « visite » du planning des clients : terminées = réalisé ou terminé ; prévues = toutes les visites datées dans la période, terminées comprises. Dernière visite : fiche, historique et planning, toutes périodes. Commercial : celui de la dernière visite.'];
  if(s.marques.length)notes.push('Marque : type de client de la fiche.');if(bill)notes.push('CA facturé HT de la période (droit Facturation).');if(choix.length>aff.length)notes.push('Les 200 premiers clients sont affichés ; l’export CSV contient les '+nb(choix.length)+'.');
  r.note=notes.join(' ');return r;}

/* ---------- aiguillage A14 (appelé par l'A13 avant ses propres réponses) ---------- */
function repondre(q){var A=outils();if(!A)return null;if(!LST.pret)prechauffer();var n=' '+nrm(q)+' ';
  if(/ (aide|comment) .*(statistique|statistiques|stats|stat) /.test(n)||/ (statistiques?|stats) (aide|exemples?) /.test(n))return aide();
  var s=analyser(q);if(!s)return null;
  switch(s.src){case 'ventes':return repVentes(s);case 'offres':return repOffres(s);case 'taches':return repTaches(s);case 'sav':return repSav(s);case 'nonvisites':return repNonVisites(s);
    case 'article1':return repArticle1(s);case 'couverture':return repCouverture(s);case 'classvisites':return repClassVisites(s);
    case 'nouveaux':return repNouveaux(s);case 'evolclients':return repEvolClients(s);case 'sansfacture':return repSansFacture(s);case 'maispas':return repMaisPas(s);case 'qualite':return repQualite(s);}
  return null;}
function aide(){var r=rep('Posez une question statistique librement');r.sous='Combinez librement ces éléments, dans l’ordre que vous voulez :';
  r.a14.aide=[['Quoi','CA, pièces vendues, quantités, offres, taux de transformation, visites, tâches, SAV, délais, marge*'],['Par','marque, catégorie, famille, article, client, commercial, type de tâche, mois, trimestre, ville'],
    ['Filtre','« pièces », « MACPI », « de Sana », « client Sotufil »…'],['Période','ce mois, T2, 2026, depuis janvier, 90 derniers jours'],['Comparer','« comparé à 2025 », « par rapport à l’an dernier », « évolution », « part », « top 10 »'],
    ['Articles','« taux de vente par article 2026 », « taux de vente de l’article 10-503-22-100 2026 », « articles du Listing vendus 2026 »'],['Visites','« classement des clients par visites 2026 », « clients les moins visités »']];
  var Y=new Date().getFullYear();r.suggestions=['part des pièces MACPI, Morgan, Lotus et autres '+Y,'visites terminées par rapport aux tâches de bureau ce mois','taux de transformation par commercial '+Y,'CA '+Y+' par catégorie comparé à '+(Y-1)];
  r.note='* marge : seulement avec le droit « prix d’achat ».';return r;}

/* ---------- affichage (appelé par le rendu de l'A13) ---------- */
function cell(c){var b=c.bar!=null?'<div class="a13Bar" aria-hidden="true"><i style="width:'+Math.round(Math.max(0,Math.min(100,c.bar)))+'%"></i></div>':'';
  if(c.h1!=null)return '<b class="a14Ref">'+esc(c.h1)+'</b>'+(c.sub?'<small class="a14Des">'+esc(c.sub)+'</small>':'')+b;return esc(c.t)+b;}
/* une grille (A14B : titre, colonnes alignées à gauche, tableau large qui défile à l'horizontale sur un écran étroit) */
function grilleHTML(G,avecTitre){var tpl=G.w.map(function(x){return 'minmax(0,'+x+'fr)';}).join(' '),g=G.gauche||[];function cl(i){return i===0||g.indexOf(i)>=0?'c1':'';}
  var t='<div class="a14T" role="table"'+(G.titre?' aria-label="'+esc(G.titre)+'"':'')+' style="--a14c:'+tpl+(G.large?';min-width:'+(G.cols.length*80)+'px':'')+'"><div class="a14R" role="row">'+G.cols.map(function(c,i){return '<span role="columnheader" class="h '+cl(i)+'">'+esc(c)+'</span>';}).join('')+'</div>'+
    G.rows.map(function(row){return '<div class="a14R" role="row">'+row.map(function(c,i){return '<span role="cell" class="'+cl(i)+' '+esc(c.cls||'')+'">'+cell(c)+'</span>';}).join('')+'</div>';}).join('')+
    (G.total?'<div class="a14R t" role="row">'+G.total.map(function(c,i){return '<span role="cell" class="'+cl(i)+' '+esc(c.cls||'')+'">'+esc(c.t)+'</span>';}).join('')+'</div>':'')+'</div>';
  if(G.large)t='<div class="a14Wide" tabindex="0" role="region" aria-label="'+esc((G.titre||'Tableau')+' (faire défiler horizontalement)')+'">'+t+'</div><div class="a14Unite">Tableau large : faites-le défiler sur le côté pour voir toutes les colonnes.</div>';
  return (avecTitre&&G.titre?'<div class="a14GT">'+esc(G.titre)+'</div>':'')+t;}
function rendre(r,ou){var X=r&&r.a14;if(!X)return '';var h='';
  if(ou==='haut'){if(X.compris&&X.compris.length)h+='<div class="a14Compris">Compris : '+X.compris.filter(Boolean).map(function(v){return '<i>'+esc(v)+'</i>';}).join('')+(X.modifier?'<button type="button" data-mgt-btn="aucun" class="a14Mod" data-a13-q="'+esc(X.modifier+'…')+'">modifier</button>':'')+'</div>';return h;}
  if(X.aide)h+='<ul class="a14Aide">'+X.aide.map(function(a){return '<li><b>'+esc(a[0])+'</b><span>'+esc(a[1])+'</span></li>';}).join('')+'</ul>';
  if(X.phraseAvant)h+='<p class="a14Phrase">'+X.phraseAvant+'</p>';
  if(X.colonnes){var pts=X.colonnes.pts,mx=0;pts.forEach(function(p){mx=Math.max(mx,p.v);});var best=-1,worst=-1;pts.forEach(function(p,i){if(best<0||p.v>pts[best].v)best=i;if(p.v>0&&(worst<0||p.v<pts[worst].v))worst=i;});
    var f=function(v){return X.colonnes.fmt==='n'?nb(v):(Math.round(v/100)/10).toLocaleString('fr-FR');};
    h+='<div class="a14Col" role="img" aria-label="'+esc(pts.map(function(p){return p.lt+' : '+f(p.v);}).join(' ; '))+'">'+pts.map(function(p,i){var lab=(i===best||i===worst||i===pts.length-1)&&p.v>0?f(p.v):'';
      return '<div title="'+esc(p.lt+' : '+(X.colonnes.fmt==='n'?nb(p.v):eur0(p.v)))+'"><b>'+esc(lab)+'</b><i style="height:'+(mx>0?Math.max(p.v>0?2:0,Math.round(p.v/mx*92)):0)+'%"></i></div>';}).join('')+'</div>';
    h+='<div class="a14Mois" aria-hidden="true">'+pts.map(function(p){return '<span>'+esc(p.l)+'</span>';}).join('')+'</div>'+(X.colonnes.unite?'<div class="a14Unite">'+esc(X.colonnes.unite)+'</div>':X.colonnes.fmt==='n'?'':'<div class="a14Unite">en milliers d’euros HT</div>');}
  if(X.grille)h+=grilleHTML(X.grille,false);
  if(X.grilles)X.grilles.forEach(function(G){h+=grilleHTML(G,true);});
  if(X.phrase)h+='<p class="a14Phrase">'+X.phrase+'</p>';
  if(X.suites&&X.suites.length)h+='<div class="a13Btns a14Suites">'+X.suites.map(function(s){return '<button type="button" data-mgt-btn="aucun" data-a13-q="'+esc(s[0])+'">'+esc(s[1])+'</button>';}).join('')+'</div>';
  return h;}
function texte(r){var X=r&&r.a14,L=[];if(!X)return L;if(X.compris&&X.compris.length)L.push('Compris : '+X.compris.join(' · '));
  var strip=function(h){return String(h||'').replace(/<[^>]+>/g,'').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'");};
  if(X.phraseAvant)L.push(strip(X.phraseAvant));if(X.colonnes)X.colonnes.pts.forEach(function(p){L.push('- '+p.lt+' : '+(X.colonnes.fmt==='n'?nb(p.v):eur0(p.v)));});
  function gT(G,titre){if(titre&&G.titre)L.push(G.titre+' :');L.push(G.cols.join(' | '));G.rows.forEach(function(row){L.push('- '+row.map(function(c){return c.t;}).join(' | '));});if(G.total)L.push('- '+G.total.map(function(c){return c.t;}).join(' | '));}
  if(X.grille)gT(X.grille,false);if(X.grilles)X.grilles.forEach(function(G){gT(G,true);});
  if(X.phrase)L.push(strip(X.phrase));return L;}

window.MGT_A14_STATS={version:VERSION,repondre:repondre,analyser:analyser,rendre:rendre,texte:texte,prechauffer:prechauffer,pret:function(){return LST.pret?Promise.resolve(true):prechauffer();},
  _sources:{ventes:ventes,offres:offresS,taches:taches,sav:savS},typeTache:typeTache,periode:periodeEtendue};
})();
