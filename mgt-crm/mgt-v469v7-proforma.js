/* =====================================================================
   MGT CRM V4.6.9V7 — OFFRES : APERCU « FACTURE PROFORMA »
   - 3e onglet de la fenetre « Aperçu » des offres (client / proforma / interne).
   - Document client : jamais de prix d'achat ni de marge. Offres machine : une ligne par POS
     (meme regle que l'offre client).
   - Modalites modifiables offre par offre (panneau a gauche) : date, mode de reglement,
     validite (jours), delai de livraison, modalite de paiement, modalite de vente (documents
     demandes), remarque, acompte -> solde du, colis, poids brut, disponibilite par ligne.
   - Modele par defaut modifiable (reglages du CRM, cle « offres_proforma_modele », via dms,
     sans acces direct a Supabase) ; il preremplit chaque nouvelle proforma.
   - Numero FAPROAAAAMMJJ-NN attribue une seule fois, au 1er enregistrement, conserve dans
     l'offre (champ « proforma », les autres champs de l'offre sont conserves ; historique).
   - Ecriture : meme mecanisme que les lignes d'offre (dm.updateClient + file de synchronisation).
   - Export PDF (jsPDF + autotable deja integres) ; impression par le bouton « Imprimer ».
   V4.6.9V14 : mise en page identique a la proforma MGT d'origine (tableau haut jusqu'aux totaux, colonnes
     REFERENCE / DESIGNATION / QUANTITE / PRIX.UNI. HT / MONTANT HT / Dispo., totaux sur 7 colonnes, cachet et
     signature MGT sur le tableau, pied de page) ; meme moteur pour l'apercu et le PDF ; champs Adresse / Ville /
     Code client / Reference ; section « Disponibilite des articles » (une case par article, boutons rapides).
   ===================================================================== */
(function(){
'use strict';
var VERSION='V4.6.9V14', TPL_KEY='offres_proforma_modele';
/* cachet et signature MGT (image fournie par MGT, fond transparent) ; remplacable dans « Coordonnees MGT » */
var CACHET=''; /* GTM : dépôt public — le cachet et la signature de MGT ne sont pas dans le code ; ils sont ajoutés une fois dans « Coordonnées MGT » (Remplacer…) et enregistrés dans le modèle (base) */
function $(id){return document.getElementById(id);}
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(m){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m];});}
function can(a){try{return typeof window.CRM_CAN!=='function'||window.CRM_CAN('offres',a);}catch(e){return true;}}
function num(v){if(v===''||v==null)return null;var n=typeof v==='number'?v:Number(String(v).replace(/[\s  ]/g,'').replace(',','.'));return Number.isFinite(n)?n:null;}
function r2(n){return Math.round(n*100)/100;}
function n2(n){return n==null||n===''?'':Number(n).toLocaleString('fr-FR',{minimumFractionDigits:2,maximumFractionDigits:2}).replace(/[  ]/g,' ');}
function cur$(dev){return !dev||dev==='EUR'?'€':dev;}
function money(n,dev){return n==null?'':n2(n)+' '+cur$(dev);}
function qty(n){return n==null?'':String(n).replace('.',',');}
function iso(d){d=d||new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function frDate(s){s=String(s||'');return /^\d{4}-\d{2}-\d{2}/.test(s)?s.slice(8,10)+'/'+s.slice(5,7)+'/'+s.slice(0,4):s;}
function addDays(s,n){var m=/^(\d{4})-(\d{2})-(\d{2})/.exec(String(s||''));if(!m||!(n>0))return '';var d=new Date(+m[1],+m[2]-1,+m[3]);d.setDate(d.getDate()+Number(n));return iso(d);}
function who(){try{return (typeof syncUser==='function'&&syncUser())||'';}catch(e){return '';}}
function F(k){try{return fields[k];}catch(e){return k;}}
function clone(o){return JSON.parse(JSON.stringify(o));}
function safeName(s){return String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^A-Za-z0-9._-]+/g,'_').replace(/^_+|_+$/g,'').slice(0,60)||'proforma';}
function logoImg(){var i=document.querySelector('header .logoBox img, .logoBox img');return i&&/^data:image\/(png|jpe?g)/.test(i.getAttribute('src')||'')?{src:i.getAttribute('src'),w:i.naturalWidth||1,h:i.naturalHeight||1}:null;}

/* ---------- modele par defaut ---------- */
var DEFAULT={
  modeReglement:'EN AVANCE', validiteJours:20, delaiLivraison:'',
  modalitePaiement:'Paiement anticipé par virement bancaire à la commande.',
  modaliteVenteIntro:'En cas de confirmation de notre offre, veuillez nous envoyer les documents suivants :',
  modaliteVente:['Attestation d’exonération de TVA.','Bon de commande signé et visé par votre douane.','Copie du registre de commerce / RNE.','Confirmation de la présente facture proforma (cachet et signature).','La commande ne sera prise en compte qu’à réception du virement bancaire.'],
  dispoDefaut:'',
  /* GTM : dépôt public — coordonnées de MGT (adresse, codes douane / TVA, RC, RIB) lues dans le modèle enregistré
     dans la base (Paramètres partagés, clé offres_proforma_modele), jamais écrites dans le code. */
  societe:{nom:'MGT sarl',adresse:'',tel:'',email:'',codeDouane:'',codeTva:'',rc:'',rib:'',banque:'',slogan:'We aim to be Number One'}
};
var TPL_FIELDS=['modeReglement','validiteJours','delaiLivraison','modalitePaiement','modaliteVenteIntro','modaliteVente','dispoDefaut','societe'];
var tplCache=null;
function normTpl(t){var o=clone(DEFAULT);if(t&&typeof t==='object'){TPL_FIELDS.forEach(function(k){if(t[k]!==undefined&&t[k]!==null)o[k]=k==='societe'?Object.assign({},DEFAULT.societe,t[k]):t[k];});}
  if(!Array.isArray(o.modaliteVente))o.modaliteVente=String(o.modaliteVente||'').split('\n');o.modaliteVente=o.modaliteVente.map(function(x){return String(x).trim();}).filter(Boolean);
  o.validiteJours=num(o.validiteJours)>0?Math.round(num(o.validiteJours)):DEFAULT.validiteJours;return o;}
async function loadTpl(){try{var raw=typeof dms!=='undefined'?await dms.get(TPL_KEY):undefined;tplCache=normTpl(raw?JSON.parse(raw):null);}catch(e){tplCache=normTpl(null);}return tplCache;}
function tpl(){return tplCache||normTpl(null);}
async function saveTpl(d){var t=clone(tpl()),cachet=t.societe&&t.societe.cachet;TPL_FIELDS.forEach(function(k){if(d[k]!==undefined)t[k]=clone(d[k]);});if(cachet)t.societe.cachet=cachet;else if(t.societe)delete t.societe.cachet;t=normTpl(t);t.majLe=new Date().toISOString();t.majPar=who();
  await dms.set(TPL_KEY,JSON.stringify(t),'Modèle de facture proforma (offres)','offres');tplCache=normTpl(t);return tplCache;}

/* ---------- offre cible ---------- */
function clientOf(cid){try{return CLIENTS.find(function(x){return String(x[F('id')])===String(cid);})||null;}catch(e){return null;}}
function target(c){var s=c&&c.src;if(!s)return null;
  if(s.cid!=null&&s.index!=null)return {cid:String(s.cid),index:Number(s.index)};
  if(s.editor==='edit'){try{var x=window.MGT_OFFERS_LINES.ctx();if(x&&x.cid!=null&&x.index!=null)return {cid:String(x.cid),index:Number(x.index)};}catch(e){globalThis.__mgtC&&globalThis.__mgtC(260,e)}}
  return null;}
function offerAt(t){var c=t&&clientOf(t.cid);return c&&Array.isArray(c.Offres)?c.Offres[t.index]||null:null;}
function allNumbers(){var a=[];try{(CLIENTS||[]).forEach(function(c){(Array.isArray(c.Offres)?c.Offres:[]).forEach(function(o){if(o&&o.proforma&&o.proforma.numero)a.push(String(o.proforma.numero));});});}catch(e){globalThis.__mgtC&&globalThis.__mgtC(261,e)}return a;}
function nextNumber(dateIso,extra){var ymd=String(dateIso||iso()).replace(/-/g,'').slice(0,8),pre='FAPRO'+ymd+'-',max=0;
  allNumbers().concat(extra||[]).forEach(function(n){if(n.indexOf(pre)===0){var k=parseInt(n.slice(pre.length),10);if(k>max)max=k;}});return pre+String(max+1).padStart(2,'0');}

/* ---------- lignes de la proforma (sans prix d'achat ni marge) ---------- */
function rows(m){
  var T=m.totals;
  if(!m.detail)return [{key:'G',ref:'',des:(m.objet||m.type||'Offre de prix')+' — montant global',qty:1,pu:T.totalHT,remise:0,total:T.totalHT}];
  if(m.pos){ /* V4.7.1_A12 : une section par POS (une machine et ses accessoires) : bandeau, lignes avec leurs vraies références, sous-total */
    if(!m.pos.every(function(g){return Array.isArray(g.lines);}))return m.pos.map(function(g){return {key:'POS.'+g.n,ref:'POS.'+g.n,des:g.libelle||('Position '+g.n),qty:1,pu:g.totals.totalHT,remise:0,total:g.totals.totalHT};});
    var out=[];m.pos.forEach(function(g){
      out.push({key:'POS.'+g.n,kind:'pos',ref:'POS.'+g.n,des:g.libelle||('Position '+g.n),qty:null,pu:null,remise:0,total:null});
      g.lines.forEach(function(l){var k=(m.lines||[]).indexOf(l);out.push({key:(k<0?'p'+g.n:k)+'|'+l.reference,kind:'line',ref:l.reference,des:l.designation,qty:l.quantite,pu:l.prixVente,remise:l.remise||0,total:l.total});});
      out.push({key:'SUB.'+g.n,kind:'sub',ref:'',des:'Sous-total POS.'+g.n,qty:null,pu:null,remise:0,total:g.totals.totalHT});});
    return out;}
  return m.lines.map(function(l,i){return {key:i+'|'+l.reference,ref:l.reference,des:l.designation,qty:l.quantite,pu:l.prixVente,remise:l.remise||0,total:l.total};});
}
function calc(m,d){var T=m.totals,ht=num(T.totalHT)||0,rem=num(T.remises)||0,ac=num(d.acompte);
  return {ht:ht,remises:rem,taux:rem>0.004&&ht+rem>0?r2(rem/(ht+rem)*100):null,acompte:ac,solde:ac!=null?r2(ht-ac):null};}

/* ---------- V4.6.9V14 : mise en page identique a la proforma MGT d'origine (Word) ----------
   Un seul moteur de mise en page en millimetres (A4) produit une liste d'operations de dessin,
   rendues a l'identique en PDF (jsPDF) et en apercu HTML (positions absolues en mm).
   Mesures relevees sur la proforma d'origine FAPRO20261006-01. */
var CX=[7.6,29.6,109.9,130,152.9,177.4,197.4];            /* colonnes du tableau des articles */
var TX=[10.4,33.7,59.1,89.6,115,137.6,165.8,194.4];       /* colonnes du tableau des totaux */
var LH=3.95;                                              /* interligne des conditions */
var measurer=null;
function meas(){if(measurer)return measurer;var J=window.jspdf&&window.jspdf.jsPDF;if(!J)return null;measurer=new J({unit:'mm',format:'a4'});return measurer;}
function split(text,w,size,bold,font){var d=meas();text=clean(text);if(!d)return [text];d.setFont(font||'helvetica',bold?'bold':'normal');d.setFontSize(size);return d.splitTextToSize(text,w);}
function tw(text,size,bold,font){var d=meas();if(!d)return String(text).length*size*0.18;d.setFont(font||'helvetica',bold?'bold':'normal');d.setFontSize(size);return d.getTextWidth(clean(text));}
function layout(m,d){
  var FAC=!!d.facture, X=FAC?[7.6,29.6,129.9,150,172.9,197.4,197.4]:CX, DW=FAC?97:77; /* V4.7.1_A11 : option « facture » (aperçu d'une facture du registre) : sans colonne Dispo., sans conditions */
  var S=d.societe||DEFAULT.societe,cl=m.client,dev=m.devise,R=rows(m),C=calc(m,d),pages=[],ops=[],lg=logoImg();
  var T=function(x,y,s,o){o=o||{};ops.push({t:'text',x:x,y:y,s:String(s==null?'':s),size:o.size||9,bold:!!o.bold,italic:!!o.italic,font:o.font||'helvetica',align:o.align||'left',u:!!o.u,color:o.color||null});};
  var Rc=function(x,y,w,h,r,lw){ops.push({t:'rect',x:x,y:y,w:w,h:h,r:r||0,lw:lw||0.35});};
  var Ln=function(x1,y1,x2,y2,lw){ops.push({t:'line',x1:x1,y1:y1,x2:x2,y2:y2,lw:lw||0.3});};
  var newPage=function(){if(ops.length)pages.push(ops);ops=[];};
  var numero=d.numero||'PROVISOIRE',devL=cur$(dev);
  /* --- conditions (bas de page) : hauteur variable --- */
  var cond=[];var until=addDays(d.date,d.validiteJours);
  if(!FAC){
  cond.push({lab:'Validité : ',txt:d.validiteJours+' jours.',size:9.5});
  if(String(d.delaiLivraison||'').trim())cond.push({lab:'Délai de livraison : ',txt:d.delaiLivraison,size:9.5});
  cond.push({lab:'Modalité de paiement : ',txt:d.modalitePaiement||'',size:9.5,u:true});
  cond.push({lab:'MODALITÉ DE VENTE : ',txt:d.modaliteVenteIntro||'',size:8,labSize:8});
  (d.modaliteVente||[]).forEach(function(x){cond.push({bul:true,txt:x,size:9});});
  }
  var condLines=[];cond.forEach(function(c){var lw=c.lab?tw(c.lab,c.labSize||c.size,true):3.2,ls=split(c.txt,186-lw,c.size,false);ls.forEach(function(s,i){condLines.push({c:c,s:s,first:i===0,lw:lw});});});
  var extra=Math.max(0,condLines.length-8)*LH, TB=216-extra;          /* bas du tableau des articles sur la derniere page */
  /* --- lignes d'articles --- */
  var hasRem=R.some(function(r){return r.remise>0;});
  var items=R.map(function(r){var des=String(r.des||'')+(r.remise?' (remise '+String(r.remise).replace('.',',')+' %)':'');var dl=split(des,DW,9,false),rl=split(r.ref||'',21,8,false),dsp=split((d.dispo||{})[r.key]||'',19,8.2,false);
    return {r:r,dl:dl,rl:rl,dsp:dsp,h:Math.max(dl.length,rl.length,dsp.length,1)*3.9+0.5};});
  items.forEach(function(it,k){var r=it.r; /* V4.7.1_A12 : sections POS */
    if(r.kind==='pos'){it.dl=split('POS.'+String(r.ref).replace(/^POS\./,'')+' — '+String(r.des||''),X[2]-X[0]-3,9,true);it.rl=[];it.gap=k>0?2.2:0;it.h=it.dl.length*3.9+2.1+it.gap;}
    else if(r.kind==='sub'){it.dl=[];it.rl=[];it.dsp=[];it.h=4.8;}});
  /* --- en-tete (1re page) --- */
  var head=function(){
    if(lg){var h=21,w=Math.min(72,h*lg.w/lg.h);ops.push({t:'img',src:lg.src,x:10,y:5,w:w,h:h});}else T(10,22,'m.g.t',{size:30,bold:true,color:[232,89,12]});
    Rc(4.6,30.5,96.4,6.9,1.6);T(6.2,35.3,(FAC?'Facture en ':'Facture Proforma en ')+devL+' N° : '+numero,{size:10.5,bold:true});
    Rc(4.6,40.6,96.4,20.8,0);['Code Douane : '+S.codeDouane,'Code T.V.A : '+S.codeTva,'R.C : '+S.rc,'RIB : '+S.rib+' '+S.banque].forEach(function(s,i){T(6.2,45.2+i*4.3,s,{size:9.5,bold:true});});
    Rc(113.6,30.5,81.8,32.5,3);var cy=37.6;
    var cline=function(lab,val,max){if(!String(val||'').trim())return;var lw=tw(lab,9.5,true),ls=split(val,77-lw,9.5,true).slice(0,max||2);T(115.6,cy,lab,{size:9.5,bold:true});ls.forEach(function(s,i){T(115.6+lw,cy+i*4.1,s,{size:9.5,bold:true});});cy+=ls.length*4.1+0.3;};
    cline('Client : ',cl.nom,2);cline('Adresse : ',d.clientAdresse,3);cline('Ville : ',d.clientVille,1);
    var kv=function(x,y,lab,val,size,bold,maxW,labBold,maxL){labBold=labBold!==false;T(x,y,lab,{size:size,bold:labBold});var lw=tw(lab,size,labBold);var vs=split(val||'',maxW-lw,size,bold).slice(0,maxL||1);vs.forEach(function(v,i){T(x+lw+0.6,y+i*3.6,v,{size:size,bold:bold});});};
    kv(11,69,'Référence : ',d.reference,8.5,false,98,false);kv(11,74.5,'Remarque : ',d.remarque,8.5,false,98,false,4);
    kv(114.8,69,'DATE :',frDate(d.date),8,true,34);kv(150.6,69,'Code Client : ',d.codeClient,8,true,46);kv(114.8,74.5,'MODE DE REGLEMENT : ',String(d.modeReglement||'').toUpperCase(),8,true,82,true,4);
  };
  var tableFrame=function(top,bottom){var hb=top+5.1;Rc(X[0],top,X[6]-X[0],bottom-top,0);Ln(X[0],hb,X[6],hb);for(var i=1;i<(FAC?5:6);i++)Ln(X[i],top,X[i],bottom);
    var hy=top+3.6,hs=7.5;T(X[0]+1,hy,'REFERENCE',{size:hs,bold:true});T(X[1]+1,hy,'DESIGNATION',{size:hs,bold:true});T((X[2]+X[3])/2,hy,'QUANTITE',{size:hs,bold:true,align:'center'});
    T((X[3]+X[4])/2,hy,'PRIX.UNI. HT',{size:hs,bold:true,align:'center'});T((X[4]+X[5])/2,hy,'MONTANT HT '+devL,{size:hs,bold:true,align:'center'});if(!FAC)T((X[5]+X[6])/2,hy,'Dispo.',{size:hs,bold:true,align:'center'});return hb+3.6;};
  var drawItem=function(it,y){var r=it.r;
    if(r.kind==='pos'){y+=it.gap;var bt=y-3.3,bh=it.dl.length*3.9+1.5;ops.push({t:'fill',x:X[0],y:bt,w:X[6]-X[0],h:bh,color:[233,233,233]});Ln(X[0],bt,X[6],bt,0.25);Ln(X[0],bt+bh,X[6],bt+bh,0.25);
      it.dl.forEach(function(s,i){T(X[0]+1.5,y+i*3.9,s,{size:9,bold:true});});it.dsp.forEach(function(s,i){T(X[6]-2,y+i*3.9,s,{size:8.2,align:'right'});});return;}
    if(r.kind==='sub'){T(X[2]-2,y+0.4,r.des,{size:8,bold:true,align:'right'});T(X[5]-2.2,y+0.4,money(r.total,dev),{size:8.2,bold:true,align:'right'});return;}
   it.rl.forEach(function(s,i){T(X[0]+1.5,y+i*3.9,s,{size:8});});it.dl.forEach(function(s,i){T(X[1]+1.8,y+i*3.9,s,{size:9});});
    T((X[2]+X[3])/2,y,qty(r.qty),{size:8.2,align:'center'});T(X[4]-2.2,y,money(r.pu,dev),{size:8.2,align:'right'});T(X[5]-2.2,y,money(r.total,dev),{size:8.2,align:'right'});
    it.dsp.forEach(function(s,i){T(X[6]-2,y+i*3.9,s,{size:8.2,align:'right'});});};
  /* --- pagination : le tableau descend jusqu'aux totaux ; s'il deborde, il continue sur les pages suivantes --- */
  head();var pageTop=98.8,idx=0;
  while(true){var y=pageTop+5.1+3.6,need=items.slice(idx).reduce(function(s,it){return s+it.h;},0);
    if(y+need<=TB-1){tableFrame(pageTop,TB);for(;idx<items.length;idx++){drawItem(items[idx],y);y+=items[idx].h;}break;}
    tableFrame(pageTop,286);var drawn=0;while(idx<items.length&&(y+items[idx].h+(items[idx].r.kind==='pos'&&items[idx+1]?items[idx+1].h:0)<=285||drawn===0)){drawItem(items[idx],y);y+=items[idx].h;idx++;drawn++;}
    T(X[6],290,'Suite page suivante',{size:7.5,italic:true,align:'right'});newPage();
    T(7.6,11,(FAC?'Facture en ':'Facture Proforma en ')+devL+' N° : '+numero+' (suite)',{size:9.5,bold:true});pageTop=15;}
  /* --- cachet + signature (au-dessus du bas du tableau) --- */
  var stamp=d.cachet!==false&&(tpl().societe.cachet||CACHET);if(stamp)ops.push({t:'img',src:stamp,x:72.7,y:TB-20.5,w:60,h:60*334/700});
  /* --- totaux --- */
  var ty=TB+3.6,th=6.2,tv=6.5;Rc(TX[0],ty,TX[7]-TX[0],th+tv,0);Ln(TX[0],ty+th,TX[7],ty+th);for(var i=1;i<7;i++)Ln(TX[i],ty,TX[i],ty+th+tv);
  var heads=['Nbre.Colis','Poid Brut ...','Tx.Remise:','Total H.T.','Acompte','Solde Du','Total H.T'];heads.forEach(function(h,i){T((TX[i]+TX[i+1])/2,ty+4.5,h,{size:10.5,bold:true,align:'center'});});
  var vals=[d.colis||'',d.poids||'',C.taux!=null?String(C.taux).replace('.',',')+' %':'',money(C.ht,dev),C.acompte!=null?money(C.acompte,dev):'',C.solde!=null?money(C.solde,dev):'',money(C.ht,dev)];
  vals.forEach(function(v,i){T((TX[i]+TX[i+1])/2,ty+th+4.7,v,{size:10.5,align:'center'});});
  /* --- conditions --- */
  var cy=ty+th+tv+3.9;condLines.forEach(function(l){var c=l.c;
    if(c.bul){T(11.8,cy,l.first?'-':'',{size:9});T(15,cy,l.s,{size:9});}
    else{if(l.first)T(11.8,cy,c.lab,{size:c.labSize||c.size,bold:true});T(11.8+l.lw+(l.first?0.5:0),cy,l.s,{size:c.size,u:!!c.u});}
    cy+=LH;});
  /* --- pied de page --- */
  var fy=Math.max(265.8,cy+0.3),ctr=105;
  T(ctr,fy,S.nom||'MGT sarl',{size:8,bold:true,font:'times',align:'center'});
  T(ctr,fy+3.4,String(S.adresse||'').toUpperCase(),{size:7.5,font:'times',align:'center'});
  T(ctr,fy+6.9,'TEL. '+(S.tel||'')+(S.email?' - Mail. '+S.email:''),{size:7.5,font:'times',align:'center'});
  T(ctr,fy+11.5,'CODE DOUANE: '+(S.codeDouane||'')+' - CODE TVA: '+(S.codeTva||'')+' - R.C: '+(S.rc||''),{size:7.5,font:'times',align:'center'});
  T(ctr,fy+16.8,'RIB  BANCAIRE: '+String((S.rib||'')+' '+(S.banque||'')).toUpperCase(),{size:11.5,bold:true,font:'times',align:'center'});
  if(S.slogan)T(ctr,fy+21.9,S.slogan,{size:12,italic:true,font:'times',align:'center'});
  pages.push(ops);
  if(d.filigrane){var wm=filigrane(d.filigrane);if(wm)pages.forEach(function(p){p.unshift({t:'img',src:wm,x:0,y:0,w:210,h:297});});} /* V4.7.1_A12 : derrière tout le contenu */
  return pages;
}
/* V4.7.1_A12 : mention en arrière-plan (ex. « COPIE INTERNE »), en biais, grise et floue ; une image PNG transparente,
   la même à l'écran, dans le PDF et à l'impression (le flou est fait par l'ombre du canevas, disponible partout) */
var wmCache={};
function filigrane(txt){txt=String(txt||'').trim();if(!txt)return null;if(wmCache[txt])return wmCache[txt];
  try{var W=1240,H=1754,a=document.createElement('canvas'),b=document.createElement('canvas');a.width=b.width=W;a.height=b.height=H;var g=a.getContext('2d'),h=b.getContext('2d');if(!g||!h)return null;
    var px=133;g.font='bold '+px+'px Arial, Helvetica, sans-serif';while(g.measureText(txt).width>W*1.1&&px>40){px-=6;g.font='bold '+px+'px Arial, Helvetica, sans-serif';}
    g.translate(W/2,H/2);g.rotate(-35*Math.PI/180);g.textAlign='center';g.textBaseline='middle';g.fillStyle='#000';g.fillText(txt,0,0);
    h.shadowColor='rgba(70,80,95,0.17)';h.shadowBlur=7;h.shadowOffsetX=W;h.drawImage(a,-W,0);
    return wmCache[txt]=b.toDataURL('image/png');}catch(e){globalThis.__mgtC&&globalThis.__mgtC(457,e);return null;}}
/* rendu HTML : memes operations, positions absolues en mm */
function html(m,d){
  var pages=layout(m,d),PT=0.3528;
  var fam=function(f){return f==='times'?"'Times New Roman',Times,'Liberation Serif',serif":"Arial,Helvetica,'Liberation Sans',sans-serif";};
  var body=pages.map(function(ops){return '<div class="pg">'+ops.map(function(o){
    if(o.t==='text'){var tr=o.align==='center'?'translateX(-50%)':o.align==='right'?'translateX(-100%)':'none',top=o.y-o.size*PT*0.78;
      return '<span style="left:'+o.x+'mm;top:'+top.toFixed(2)+'mm;font-size:'+o.size+'pt;font-family:'+fam(o.font)+';'+(o.bold?'font-weight:700;':'')+(o.italic?'font-style:italic;':'')+(o.u?'text-decoration:underline;':'')+(o.color?'color:rgb('+o.color.join(',')+');':'')+'transform:'+tr+'">'+esc(clean(o.s))+'</span>';}
    if(o.t==='rect')return '<div class="bx" style="left:'+o.x+'mm;top:'+o.y+'mm;width:'+o.w+'mm;height:'+o.h+'mm;border-radius:'+o.r+'mm;border-width:'+o.lw+'mm"></div>';
    if(o.t==='line')return '<div class="ln" style="left:'+Math.min(o.x1,o.x2)+'mm;top:'+Math.min(o.y1,o.y2)+'mm;width:'+Math.max(o.lw,Math.abs(o.x2-o.x1))+'mm;height:'+Math.max(o.lw,Math.abs(o.y2-o.y1))+'mm"></div>';
    if(o.t==='fill')return '<div class="fl" style="left:'+o.x+'mm;top:'+o.y+'mm;width:'+o.w+'mm;height:'+o.h+'mm;background:rgb('+o.color.join(',')+')"></div>'; /* V4.7.1_A12 */
    if(o.t==='img')return '<img alt="" src="'+esc(o.src)+'" style="left:'+o.x+'mm;top:'+o.y+'mm;width:'+o.w+'mm;height:'+o.h+'mm">';return '';}).join('')+'</div>';}).join('');
  var css='*{box-sizing:border-box}html,body{margin:0;background:#e9ecf0}body{padding:10px 0}.pg{position:relative;width:210mm;height:297mm;margin:0 auto 12px;background:#fff;color:#111;overflow:hidden;box-shadow:0 2px 12px rgba(0,0,0,.18)}'
   +'.pg span{position:absolute;white-space:pre;line-height:1}.pg .bx{position:absolute;border:solid #111}.pg .ln{position:absolute;background:#111}.pg img{position:absolute}.pg .fl{position:absolute;-webkit-print-color-adjust:exact;print-color-adjust:exact}'
   +'@media print{html,body{background:#fff;padding:0}.pg{margin:0;box-shadow:none;page-break-after:always}@page{size:A4;margin:0}}';
  return '<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc((d.facture?'Facture ':'Facture proforma ')+(d.numero||''))+'</title><style>'+css+'</style></head><body>'+body+'<script>(function(){function fit(){var p=document.querySelector(".pg");if(!p)return;document.body.style.zoom="";var w=p.getBoundingClientRect().width,s=Math.min(1,(window.innerWidth-16)/w);document.body.style.zoom=s<1?String(s):"";}fit();window.addEventListener("resize",fit);})();<\/script></body></html>';
}
/* rendu PDF : memes operations */
function clean(s){return String(s==null?'':s).replace(/[   ]/g,' ').replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/…/g,'...').replace(/[–—]/g,'-').replace(/−/g,'-');}
function pdfDoc(m,d){
  var J=window.jspdf&&window.jspdf.jsPDF;if(!J)throw new Error('Moteur PDF indisponible');
  var pages=layout(m,d),doc=new J({orientation:'portrait',unit:'mm',format:'a4'});
  doc.setProperties({title:clean((d.facture?'Facture ':'Facture proforma ')+(d.numero||'')),subject:d.facture?'Facture':'Facture proforma',author:'MGT SARL',creator:'CRM MGT '+VERSION});
  pages.forEach(function(ops,pi){if(pi)doc.addPage();ops.forEach(function(o){
    if(o.t==='text'){doc.setFont(o.font,o.bold&&o.italic?'bolditalic':o.bold?'bold':o.italic?'italic':'normal');doc.setFontSize(o.size);if(o.color)doc.setTextColor(o.color[0],o.color[1],o.color[2]);else doc.setTextColor(17,17,17);
      var s=clean(o.s);doc.text(s,o.x,o.y,{align:o.align});if(o.u&&s){var w=doc.getTextWidth(s),x0=o.align==='center'?o.x-w/2:o.align==='right'?o.x-w:o.x;doc.setLineWidth(0.2);doc.setDrawColor(17);doc.line(x0,o.y+0.7,x0+w,o.y+0.7);}}
    else if(o.t==='rect'){doc.setDrawColor(17);doc.setLineWidth(o.lw);if(o.r)doc.roundedRect(o.x,o.y,o.w,o.h,o.r,o.r,'S');else doc.rect(o.x,o.y,o.w,o.h,'S');}
    else if(o.t==='line'){doc.setDrawColor(17);doc.setLineWidth(o.lw);doc.line(o.x1,o.y1,o.x2,o.y2);}
    else if(o.t==='fill'){doc.setFillColor(o.color[0],o.color[1],o.color[2]);doc.rect(o.x,o.y,o.w,o.h,'F');} /* V4.7.1_A12 */
    else if(o.t==='img'){try{doc.addImage(o.src,/image\/png/i.test(String(o.src).slice(0,30))?'PNG':'JPEG',o.x,o.y,o.w,o.h);}catch(e){globalThis.__mgtC&&globalThis.__mgtC(262,e)}}});});
  if(pages.length>1){var n=pages.length;for(var p=1;p<=n;p++){doc.setPage(p);doc.setFont('helvetica','normal');doc.setFontSize(7.5);doc.setTextColor(60);doc.text('Page '+p+' / '+n,197.4,294,{align:'right'});}}
  return doc;
}

function fileName(m,d){return 'Proforma_'+safeName(d.numero||'PROVISOIRE')+'_'+safeName(m.client.nom)+'.pdf';}

/* ---------- etat courant ---------- */
var st=null; /* {cur,data,dirty,t,side,frame} */
function initialData(c){
  var T=tpl(),t=target(c),o=offerAt(t),saved=o&&o.proforma&&typeof o.proforma==='object'?clone(o.proforma):null;
  var cl0=(c.model&&c.model.client)||{};var d={numero:'',reference:String(c.model&&c.model.numero||''),codeClient:t?String(t.cid):'',clientAdresse:String(cl0.ville||''),clientVille:String(cl0.region||''),cachet:true,date:iso(),modeReglement:T.modeReglement,validiteJours:T.validiteJours,delaiLivraison:T.delaiLivraison,modalitePaiement:T.modalitePaiement,modaliteVenteIntro:T.modaliteVenteIntro,modaliteVente:T.modaliteVente.slice(),remarque:'',acompte:null,colis:'',poids:'',dispo:{},societe:clone(T.societe)};
  if(saved){Object.keys(d).forEach(function(k){if(saved[k]!==undefined&&saved[k]!==null)d[k]=k==='societe'?Object.assign({},T.societe,saved[k]):saved[k];});}
  else if(T.dispoDefaut){rows(c.model).forEach(function(r){d.dispo[r.key]=T.dispoDefaut;});}
  delete d.societe.cachet;
  if(!Array.isArray(d.modaliteVente))d.modaliteVente=String(d.modaliteVente||'').split('\n').filter(Boolean);
  return {d:d,saved:!!saved,t:t};
}
function model(){return st.cur.model;}
function canSave(){return !!(st&&st.t&&can('edit'));}

/* ---------- panneau de saisie ---------- */
var MODES=['EN AVANCE','Virement bancaire à la commande','Chèque à la commande','Traite','Paiement à réception de facture','Lettre de crédit'];
function f(id,label,input,hint){return '<div class="ofpF"><label for="'+id+'">'+label+'</label>'+input+(hint!=null?'<div class="ofpH" id="'+id+'H" aria-live="polite">'+hint+'</div>':'')+'</div>';}
function panel(){
  var openDet=st.side?[].slice.call(st.side.querySelectorAll('details')).map(function(x){return x.open;}):[],scr=st.side?st.side.scrollTop:0;
  var d=st.d,R=rows(model()).filter(function(r){return r.kind!=='sub';}),S=d.societe,ro=canSave()?'':' disabled';
  var dis=R.map(function(r,i){var v=(d.dispo||{})[r.key]||'';return '<div class="ofpDisRow" data-pro-row="'+i+'"><label for="ofpDis'+i+'"><b>'+esc(r.ref||('Ligne '+(i+1)))+'</b> '+esc(r.des||'')+' <span class="ofpDisQ">× '+esc(qty(r.qty))+'</span></label><div class="ofpDisIn"><input id="ofpDis'+i+'" data-pro-dispo="'+esc(r.key)+'" value="'+esc(v)+'" list="ofpDispoList" placeholder="ex. Dispo, Non dispo., 4 semaines"><button type="button" class="ofpBtn ofpQ'+(v==='Dispo'?' on':'')+'" data-pro-dset="'+i+'" data-v="Dispo" aria-label="Dispo pour '+esc(r.ref||('ligne '+(i+1)))+'">Dispo</button><button type="button" class="ofpBtn ofpQ'+(v==='Non dispo.'?' on':'')+'" data-pro-dset="'+i+'" data-v="Non dispo." aria-label="Non dispo. pour '+esc(r.ref||('ligne '+(i+1)))+'">Non dispo.</button></div></div>';}).join('')
    +'<datalist id="ofpDispoList"><option value="Dispo"><option value="Non dispo."><option value="Sur commande"><option value="1 semaine"><option value="2 semaines"><option value="4 semaines"><option value="6 à 8 semaines"></datalist>';
  var socCachet='<div class="ofpF"><span class="ofpL">Cachet et signature MGT (modèle)</span><div class="ofpCachet">'+((tpl().societe.cachet||CACHET)?'<img alt="Cachet MGT" src="'+esc(tpl().societe.cachet||CACHET)+'">':'<span class="ofpH">Aucun cachet : choisissez l’image du cachet et de la signature (« Remplacer… »).</span>')+'<div><label class="ofpBtn ofpFile">Remplacer…<input type="file" accept="image/png,image/jpeg" id="ofpCachetFile" hidden></label><button type="button" class="ofpBtn" data-pro-act="cachetReset">Retirer le cachet</button></div></div><div class="ofpH">Le cachet est enregistré dans le modèle (bouton « Enregistrer comme modèle »).</div></div>';
  var soc=[['nom','Raison sociale'],['adresse','Adresse'],['tel','Téléphone'],['email','Email'],['codeDouane','Code douane'],['codeTva','Code TVA'],['rc','R.C'],['rib','RIB'],['banque','Banque'],['slogan','Devise (pied de page)']]
    .map(function(x){return f('ofpSoc_'+x[0],x[1],'<input id="ofpSoc_'+x[0]+'" data-pro-soc="'+x[0]+'" value="'+esc(S[x[0]]||'')+'">');}).join('');
  var note=!st.t?'<p class="ofpProInfo" role="note">Offre non encore enregistrée : la proforma peut être consultée et imprimée ; enregistrez d’abord l’offre pour lui attribuer un numéro et conserver ses modalités.</p>'
    :!can('edit')?'<p class="ofpProInfo" role="note">Lecture seule : vous n’avez pas le droit de modifier les offres.</p>':'';
  st.side.innerHTML='<div class="ofpProTop"><div class="ofpProTitle">Modalités de la proforma</div><div class="ofpProNum">N° <b id="ofpProNum">'+esc(d.numero||'attribué à l’enregistrement')+'</b></div>'+note+'</div>'
   +'<form id="ofpProForm" class="ofpProForm" autocomplete="off" onsubmit="return false">'
   +'<section class="ofpDispo" aria-labelledby="ofpDispoT"><h4 id="ofpDispoT">Disponibilité des articles <span>(colonne « Dispo. »)</span></h4><div class="ofpDispoAll"><span>Tous les articles :</span><button type="button" class="ofpBtn ofpQ" data-pro-dall="Dispo">Dispo</button><button type="button" class="ofpBtn ofpQ" data-pro-dall="Non dispo.">Non dispo.</button><button type="button" class="ofpBtn ofpQ" data-pro-dall="">Effacer</button></div>'+dis+'</section>'
   +'<details class="ofpDet" open><summary>Client et références sur la proforma</summary>'+f('ofpProAdr','Adresse du client','<textarea id="ofpProAdr" data-pro="clientAdresse" rows="2">'+esc(d.clientAdresse||'')+'</textarea>')
   +'<div class="ofpG2">'+f('ofpProVille','Ville','<input id="ofpProVille" data-pro="clientVille" value="'+esc(d.clientVille||'')+'">')+f('ofpProCode','Code client','<input id="ofpProCode" data-pro="codeClient" value="'+esc(d.codeClient||'')+'">')+'</div>'
   +f('ofpProRef','Référence','<input id="ofpProRef" data-pro="reference" value="'+esc(d.reference||'')+'">')
   +'<label class="ofpChk"><input type="checkbox" id="ofpProCachet" data-pro-chk="cachet"'+(d.cachet!==false?' checked':'')+'> Apposer le cachet et la signature MGT</label></details>'
   +'<div class="ofpG2">'+f('ofpProDate','Date','<input type="date" id="ofpProDate" data-pro="date" value="'+esc(d.date)+'">')+f('ofpProValid','Validité (jours)','<input type="number" min="1" max="365" step="1" id="ofpProValid" data-pro="validiteJours" value="'+esc(d.validiteJours)+'">','')+'</div>'
   +f('ofpProMode','Mode de règlement','<input id="ofpProMode" data-pro="modeReglement" list="ofpProModes" value="'+esc(d.modeReglement)+'"><datalist id="ofpProModes">'+MODES.map(function(x){return '<option value="'+esc(x)+'">';}).join('')+'</datalist>')
   +f('ofpProDelai','Délai de livraison','<input id="ofpProDelai" data-pro="delaiLivraison" value="'+esc(d.delaiLivraison)+'" placeholder="ex. 4 à 6 semaines après réception du virement">')
   +f('ofpProPay','Modalité de paiement','<textarea id="ofpProPay" data-pro="modalitePaiement" rows="2">'+esc(d.modalitePaiement)+'</textarea>')
   +f('ofpProVI','Modalité de vente — introduction','<textarea id="ofpProVI" data-pro="modaliteVenteIntro" rows="2">'+esc(d.modaliteVenteIntro)+'</textarea>')
   +f('ofpProV','Modalité de vente — documents et conditions (un par ligne)','<textarea id="ofpProV" data-pro="modaliteVente" rows="5">'+esc((d.modaliteVente||[]).join('\n'))+'</textarea>')
   +f('ofpProRem','Remarque','<input id="ofpProRem" data-pro="remarque" value="'+esc(d.remarque||'')+'">')
   +'<div class="ofpG3">'+f('ofpProAc','Acompte ('+esc(cur$(model().devise))+')','<input type="number" min="0" step="0.01" id="ofpProAc" data-pro="acompte" value="'+esc(d.acompte==null?'':d.acompte)+'">')+f('ofpProColis','Nbre colis','<input id="ofpProColis" data-pro="colis" value="'+esc(d.colis||'')+'">')+f('ofpProPoids','Poids brut','<input id="ofpProPoids" data-pro="poids" value="'+esc(d.poids||'')+'" placeholder="ex. 120 kg">')+'</div>'

   +'<details class="ofpDet"><summary>Coordonnées MGT (en-tête et pied de page)</summary>'+soc+socCachet+'</details>'
   +'</form>'
   +'<div class="ofpProActs"><button type="button" class="ofpBtn ofpPri" data-pro-act="save"'+ro+'>Enregistrer dans l’offre</button><button type="button" class="ofpBtn" data-pro-act="reset">Rétablir le modèle</button><button type="button" class="ofpBtn" data-pro-act="tpl"'+(can('edit')?'':' disabled')+'>Enregistrer comme modèle</button></div>'
   +'<div class="ofpProMsg" id="ofpProMsg" role="status" aria-live="polite"></div>';
  /* lecture seule si l'utilisateur n'a pas le droit de modifier (une offre non enregistree reste modifiable pour l'apercu) */
  if(st.t&&!can('edit'))st.side.querySelectorAll('#ofpProForm input,#ofpProForm textarea').forEach(function(x){x.readOnly=true;});
  if(openDet.length){st.side.querySelectorAll('details').forEach(function(x,i){if(i<openDet.length)x.open=openDet[i];});st.side.scrollTop=scr;}
  hint();
}
function hint(){var h=$('ofpProValidH'),u=addDays(st.d.date,st.d.validiteJours);if(h)h.textContent=u?'jusqu’au '+frDate(u):'';}
function readForm(){
  var d=st.d,side=st.side;
  side.querySelectorAll('[data-pro]').forEach(function(x){var k=x.getAttribute('data-pro'),v=x.value;
    if(k==='modaliteVente')d[k]=String(v).split('\n').map(function(s){return s.trim();}).filter(Boolean);
    else if(k==='validiteJours'){var n=num(v);d[k]=n>0?Math.min(365,Math.round(n)):d[k];}
    else if(k==='acompte'){var a=num(v);d[k]=a!=null&&a>=0?r2(a):null;}
    else d[k]=v;});
  d.dispo=d.dispo||{};side.querySelectorAll('[data-pro-dispo]').forEach(function(x){var v=String(x.value).trim();if(v)d.dispo[x.getAttribute('data-pro-dispo')]=v;else delete d.dispo[x.getAttribute('data-pro-dispo')];});
  side.querySelectorAll('[data-pro-soc]').forEach(function(x){d.societe[x.getAttribute('data-pro-soc')]=x.value;});
  side.querySelectorAll('[data-pro-chk]').forEach(function(x){d[x.getAttribute('data-pro-chk')]=!!x.checked;});
}
function msg(t,bad){var e=$('ofpProMsg');if(e){e.textContent=t||'';e.classList.toggle('bad',!!bad);}}
var tm=null;
function refreshDoc(){if(!st)return;st.frame.srcdoc=html(model(),st.d);}
function syncQ(){if(!st||!st.side)return;st.side.querySelectorAll('[data-pro-row]').forEach(function(row){var v=row.querySelector('input').value.trim();row.querySelectorAll('[data-pro-dset]').forEach(function(q){q.classList.toggle('on',q.getAttribute('data-v')===v);});});}
function onInput(e){if(!st||!e.target.closest('#ofpProForm'))return;if(e.target.hasAttribute('data-pro-dispo'))syncQ();readForm();st.dirty=true;hint();msg('');clearTimeout(tm);tm=setTimeout(refreshDoc,250);
  var C=calc(model(),st.d);if(C.acompte!=null&&C.acompte>C.ht+0.004)msg('Attention : l’acompte dépasse le total HT.',true);}

/* ---------- enregistrement dans l'offre ---------- */
async function save(silent){
  if(!canSave())throw new Error(!st.t?'enregistrez d’abord l’offre':'droit insuffisant pour modifier les offres');
  readForm();var t=st.t,ac=st.d.acompte,C=calc(model(),st.d);
  if(ac!=null&&ac>C.ht+0.004)throw new Error('l’acompte ('+n2(ac)+') dépasse le total HT ('+n2(C.ht)+')');
  var fresh=await dbGet('crm_clients',t.cid);if(!fresh)throw new Error('client introuvable');
  var list=(Array.isArray(fresh.Offres)?fresh.Offres:[]).slice(),o0=list[t.index];if(!o0)throw new Error('offre introuvable');
  var mine=offerAt(t);if(mine&&o0.offerId!==mine.offerId)throw new Error('l’offre a changé entre-temps, rouvrez l’aperçu');
  var o=Object.assign({},o0),prev=o.proforma&&typeof o.proforma==='object'?o.proforma:null,ts=new Date().toISOString(),d=clone(st.d);
  if(prev&&prev.numero)d.numero=prev.numero; /* numero attribue une seule fois */
  if(!d.numero)d.numero=nextNumber(d.date,list.map(function(x){return x&&x.proforma&&x.proforma.numero||'';}));
  d.majLe=ts;d.majPar=who();if(prev&&prev.creeLe){d.creeLe=prev.creeLe;d.creePar=prev.creePar;}else{d.creeLe=ts;d.creePar=who();}
  delete d.societe.cachet;var keys=['reference','codeClient','clientAdresse','clientVille','cachet','date','modeReglement','validiteJours','delaiLivraison','modalitePaiement','modaliteVenteIntro','modaliteVente','remarque','acompte','colis','poids','dispo','societe'];
  var ch=prev?keys.filter(function(k){return JSON.stringify(prev[k])!==JSON.stringify(d[k]);}):['création'];
  if(prev&&!ch.length&&prev.numero===d.numero){st.dirty=false;return {numero:d.numero,changed:false};}
  o.proforma=d;
  o.historique=(Array.isArray(o.historique)?o.historique:[]).concat([{ts:ts,user:who(),action:prev?'PROFORMA_MODIFIEE':'PROFORMA_CREEE',detail:'Proforma '+d.numero+(prev?' : '+ch.join(', '):' créée')+' · validité '+d.validiteJours+' j · règlement '+d.modeReglement}]);
  list[t.index]=o;
  var res=await dm.updateClient(String(t.cid),{Offres:list});if(!res)throw new Error('enregistrement refusé');
  try{mgtFileSync('UPDATE',String(t.cid),null,{events:[]});}catch(e){}
  try{var c=clientOf(t.cid);if(c&&c.Offres!==list)c.Offres=list;}catch(e){}
  st.d=clone(d);st.dirty=false;var nb=$('ofpProNum');if(nb)nb.textContent=d.numero;refreshDoc();
  try{if(window.MGT_OFFERS_LINES&&typeof window.renderOffresModule==='function')window.renderOffresModule();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(265,e)}
  return {numero:d.numero,changed:true};
}
async function act(a){
  try{
    if(a==='save'){var r=await save();msg(r.changed?'Proforma '+r.numero+' enregistrée dans l’offre.':'Aucune modification à enregistrer (proforma '+r.numero+').');}
    if(a==='reset'){if(st.dirty||st.saved){if(!await MGT_DLG.confirmer('Rétablir les modalités du modèle par défaut ? Les saisies de cette proforma seront remplacées (le numéro est conservé).'))return;}
      var T=tpl(),num0=st.d.numero,dt=st.d.date,keep={reference:st.d.reference,codeClient:st.d.codeClient,clientAdresse:st.d.clientAdresse,clientVille:st.d.clientVille,cachet:st.d.cachet};st.d={numero:num0,date:dt,modeReglement:T.modeReglement,validiteJours:T.validiteJours,delaiLivraison:T.delaiLivraison,modalitePaiement:T.modalitePaiement,modaliteVenteIntro:T.modaliteVenteIntro,modaliteVente:T.modaliteVente.slice(),remarque:'',acompte:null,colis:'',poids:'',dispo:{},societe:clone(T.societe)};
      if(T.dispoDefaut)rows(model()).forEach(function(r){st.d.dispo[r.key]=T.dispoDefaut;});Object.assign(st.d,keep);delete st.d.societe.cachet;st.dirty=true;panel();refreshDoc();msg('Modèle rétabli (non enregistré).');}
    if(a==='tpl'){if(!can('edit'))return;readForm();if(!await MGT_DLG.confirmer('Enregistrer ces modalités (mode de règlement, validité, délai, modalités de paiement et de vente, coordonnées MGT) comme modèle par défaut des prochaines proformas ? Les proformas déjà enregistrées ne changent pas.'))return;await saveTpl(st.d);msg('Modèle par défaut enregistré.');}
    if(a==='cachetReset'){var tt=clone(tpl());delete tt.societe.cachet;tplCache=normTpl(tt);pendingCachet='';st.dirty=true;panel();refreshDoc();msg('Cachet retiré (enregistrez le modèle pour le conserver).');}
    if(a==='dispoAll'){var v=String(($('ofpDisAll')||{}).value||'').trim();st.side.querySelectorAll('[data-pro-dispo]').forEach(function(x){x.value=v;});readForm();st.dirty=true;refreshDoc();msg(v?'« '+v+' » appliqué à toutes les lignes.':'Disponibilités effacées.');}
  }catch(e){msg('Impossible : '+e.message+'.',true);}
}
async function pdf(){
  if(!st)return;
  try{
    if(!(window.jspdf&&window.jspdf.jsPDF&&window.jspdf.jsPDF.API&&window.jspdf.jsPDF.API.autoTable)&&window.MGT_EXPORTS&&typeof MGT_EXPORTS.chargerPdf==='function') await MGT_EXPORTS.chargerPdf(); /* GTM : moteur PDF chargé au premier export */

    readForm();
    if(canSave()&&(st.dirty||!st.d.numero)){await save();}
    else if(!st.d.numero){if(!await MGT_DLG.confirmer(!st.t?'Offre non enregistrée : la proforma sera exportée avec la mention « PROVISOIRE » (sans numéro). Continuer ?':'Numéro de proforma non attribué (lecture seule) : exporter avec la mention « PROVISOIRE » ?'))return;}
    var m=model(),doc=pdfDoc(m,st.d),name=fileName(m,st.d);doc.save(name);msg('PDF exporté : '+name);return name;
  }catch(e){msg('Export impossible : '+e.message+'.',true);MGT_DLG.informer('Export PDF impossible : '+e.message);}
}

/* ---------- API pour la fenetre d'apercu ---------- */
function show(cur,side,frame){
  if(!st||st.cur!==cur){var i=initialData(cur);st={cur:cur,d:i.d,saved:i.saved,t:i.t,dirty:false,side:side,frame:frame};side.hidden=false;panel();}
  else{side.hidden=false;}
  refreshDoc();
  if(!meas()&&window.MGT_EXPORTS&&typeof MGT_EXPORTS.chargerPdf==='function')MGT_EXPORTS.chargerPdf().then(function(){if(st)refreshDoc();}).catch(function(){}); /* GTM : moteur PDF chargé à l'ouverture (mise en page exacte) */
}
function hide(){if(st&&st.side)st.side.hidden=true;}
function canClose(apres){if(st&&st.dirty&&canSave()){var st0=st;MGT_DLG.confirmer('Fermer sans enregistrer les modalités de la proforma ?').then(function(ok){if(ok&&st===st0){st=null;if(typeof apres==='function')apres();}});return false;}st=null;return true;}
var pendingCachet=null;
document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('#ofpSide [data-pro-dset],#ofpSide [data-pro-dall]');if(!b||!st)return;e.preventDefault();
  var set=function(inp,v){inp.value=v;};if(b.hasAttribute('data-pro-dall')){var v=b.getAttribute('data-pro-dall');st.side.querySelectorAll('[data-pro-dispo]').forEach(function(x){set(x,v);});}
  else{var i=b.getAttribute('data-pro-dset'),inp=$('ofpDis'+i);set(inp,b.getAttribute('data-v'));}
  st.side.querySelectorAll('[data-pro-row]').forEach(function(row){var v=row.querySelector('input').value;row.querySelectorAll('[data-pro-dset]').forEach(function(q){q.classList.toggle('on',q.getAttribute('data-v')===v);});});
  readForm();st.dirty=true;clearTimeout(tm);tm=setTimeout(refreshDoc,120);},true);
document.addEventListener('change',function(e){if(!st||!e.target||e.target.id!=='ofpCachetFile')return;var f=e.target.files&&e.target.files[0];if(!f)return;if(!/^image\/(png|jpe?g)$/.test(f.type)){MGT_DLG.informer('Choisissez une image PNG ou JPEG.');return;}if(f.size>1.5*1024*1024){MGT_DLG.informer('Image trop lourde (1,5 Mo au maximum).');return;}
  var r=new FileReader();r.onload=function(){var tt=clone(tpl());tt.societe.cachet=String(r.result);tplCache=normTpl(tt);st.dirty=true;panel();refreshDoc();msg('Nouveau cachet appliqué (bouton « Enregistrer comme modèle » pour le conserver).');};r.readAsDataURL(f);},true);
document.addEventListener('input',onInput,true);
document.addEventListener('change',onInput,true);
document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('#ofpSide [data-pro-act]');if(!b||b.disabled)return;e.preventDefault();act(b.getAttribute('data-pro-act'));},true);
document.addEventListener('keydown',function(e){if(e.key==='Enter'&&e.target.closest&&e.target.closest('#ofpProForm')&&e.target.tagName==='INPUT')e.preventDefault();},true);
loadTpl();
document.addEventListener('mgt-crm-user-ready',function(){loadTpl();});
window.MGT_PROFORMA={version:VERSION,DEFAULT:DEFAULT,show:show,hide:hide,canClose:canClose,pdf:pdf,html:html,pdfDoc:pdfDoc,rows:rows,calc:calc,nextNumber:nextNumber,loadTpl:loadTpl,saveTpl:saveTpl,tpl:tpl,save:save,
  state:function(){return st?{data:clone(st.d),dirty:st.dirty,saved:st.saved,target:st.t}:null;}};
})();
