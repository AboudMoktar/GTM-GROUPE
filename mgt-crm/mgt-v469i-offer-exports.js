/* =====================================================================
   MGT CRM V4.6.9I — EXPORT DES OFFRES DE PRIX (PDF / EXCEL)
   Pour chaque offre, deux documents :
   - OFFRE CLIENT : reference, designation, quantite, prix unitaire HT, remise,
     total HT. JAMAIS de prix d'achat, de cout ni de marge (ni visibles, ni caches,
     ni dans les proprietes du fichier).
   - DOCUMENT INTERNE : en plus, prix de reference (Listing), prix net, prix d'achat,
     cout d'achat, marge unitaire, marge totale, taux de marge par ligne et totaux.
     Mention « DOCUMENT INTERNE » sur chaque page.
   Calculs : ceux du composant de lignes (MGT_LINES.calcLine / calcTotals), sans
   modification. Lecture seule : aucune donnee n'est ecrite.
   Point d'entree : bouton « Exporter » sur chaque carte d'offre et dans la
   fenetre « Modifier l'offre » (exporte alors l'etat affiche, meme non enregistre).
   ===================================================================== */
(function(){
'use strict';
if(!window.MGT_LINES){console.error('[EXPORT OFFRES V4.6.9I] composant de lignes absent');return;}
var LN=window.MGT_LINES, VERSION='V4.6.9I';
function $(id){return document.getElementById(id);}
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(m){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m];});}
function num(v){if(v===''||v==null)return null;var n=typeof v==='number'?v:Number(String(v).replace(/[\s  ]/g,'').replace(',','.'));return Number.isFinite(n)?n:null;}
function r2(n){return n==null?null:Math.round((n+Number.EPSILON)*100)/100;}
function n2(n){return n==null?'':Number(n).toLocaleString('fr-FR',{minimumFractionDigits:2,maximumFractionDigits:2}).replace(/[  ]/g,' ');}
function qty(n){return n==null?'':Number(n).toLocaleString('fr-FR',{maximumFractionDigits:3}).replace(/[  ]/g,' ');}
function pc(n){return n==null?'—':(Math.round(n*100)/100).toLocaleString('fr-FR',{maximumFractionDigits:2}).replace(/[  ]/g,' ')+' %';}
function frDate(s){s=String(s||'');return /^\d{4}-\d{2}-\d{2}/.test(s)?s.slice(8,10)+'/'+s.slice(5,7)+'/'+s.slice(0,4):s;}
function who(){try{return (typeof syncUser==='function'&&syncUser())||'';}catch(e){return '';}}
function can(a){try{return typeof window.CRM_CAN!=='function'||window.CRM_CAN('offres',a);}catch(e){return true;}}
function say(t){try{if(typeof toast==='function')toast(t);}catch(e){globalThis.__mgtC&&globalThis.__mgtC(198,e)}}
function F(k){try{return fields[k];}catch(e){return null;}}
function cur(dev){return !dev||dev==='EUR'?'€':dev;}
function money(n,dev){return n==null?'—':n2(n)+' '+cur(dev);}
function stamp(){var d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function nowFr(){var d=new Date();return d.toLocaleDateString('fr-FR')+' à '+d.toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'});}
function safeName(s){return String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^A-Za-z0-9._-]+/g,'_').replace(/^_+|_+$/g,'').slice(0,60)||'offre';}
function logo(){var i=document.querySelector('header .logoBox img, .logoBox img');return i&&/^data:image\/(png|jpe?g)/.test(i.getAttribute('src')||'')?{src:i.getAttribute('src'),w:i.naturalWidth||1,h:i.naturalHeight||1}:null;}

/* ---------------------------------------------------------------
   1) MODELE : une offre -> donnees du document (client / interne)
   --------------------------------------------------------------- */
function clientOf(cid){try{return CLIENTS.find(function(x){return String(x[F('id')])===String(cid);})||null;}catch(e){return null;}}
function offerRef(c,o,i){try{if(typeof offerReference==='function')return offerReference(c,o,i);}catch(e){globalThis.__mgtC&&globalThis.__mgtC(199,e)}return String(o.offerId||'');}
function typeLabel(o){try{if(typeof offerTypeLabel==='function')return offerTypeLabel(o);}catch(e){globalThis.__mgtC&&globalThis.__mgtC(200,e)}return o.type||'';}
function buildModel(c,o,index,override){
  override=override||{};
  var meta=Object.assign({offerId:o.offerId,sentDate:o.sentDate||o.date||o.sent||'',echeance:o.echeance||'',marque:o.marque||'',commercial:o.commercial||'',machine:o.machine||'',type:o.type||'',devise:o.devise||'EUR',amount:o.amount},override.meta||{});
  var src=override.lines||o.lignes||[];
  var lines=src.map(function(l){var c2=LN.calcLine(l);var pn=Number(l.pos);return {pos:Number.isInteger(pn)&&pn>=1?pn:1,service:!!c2.service,reference:String(l.reference||''),designation:String(l.designation||''),marque:l.marque||'',quantite:num(l.quantite),prixVente:num(l.prixVente),remise:num(l.remise)||0,
    prixAchat:c2.service?null:num(l.prixAchat),prixNet:c2.prixNet,total:c2.total,cout:c2.cout,margeUnit:c2.margeUnit,margeTotale:c2.margeTotale,
    taux:c2.margeTotale!=null&&c2.total?r2(c2.margeTotale/c2.total*100):null};});
  var t=LN.calcTotals(src), detail=lines.length>0;
  /* V4.6.9V1 : offre de type Machine = decomposition en POS (POS.1 par defaut) */
  var posMode=detail&&/machine/i.test(String(typeLabel({type:meta.type})||'')), groups=null;
  if(posMode){var P=override.positions!==undefined?(override.positions||[]):(Array.isArray(o.positions)?o.positions:[]), max=1;
    lines.forEach(function(l){if(l.pos>max)max=l.pos;}); var n=Math.max(max,P.length,1); groups=[];
    for(var g=1;g<=n;g++){var gl=lines.filter(function(l){return l.pos===g;}), gs=src.filter(function(l,i){return lines[i].pos===g;}), gt=LN.calcTotals(gs);
      var ti=String(P[g-1]&&P[g-1].titre||'').trim(); groups.push({n:g,titre:ti,libelle:ti||(gl[0]?gl[0].designation:''),lines:gl,totals:{totalHT:gt.totalHT,cout:gt.cout,marge:gt.marge,taux:gt.tauxMarge,sansPA:gt.sansPrixAchat,services:gt.services,totalServices:gt.totalServices,remises:gt.remiseTotale}});}
    groups=groups.filter(function(x){return x.lines.length||x.titre;});}
  var amount=detail?t.totalHT:num(meta.amount);
  var kp=null; try{kp=(c&&typeof validContacts==='function')?(validContacts(c).find(function(x){return x&&x.key;})||null):null;}catch(e){kp=null;} /* VI9 : personne cle seulement */
  var cl={nom:String((c&&c[F('name')])||'Client'),contact:kp?[kp.name,kp.position].map(function(v){return String(v||'').trim();}).filter(Boolean).join(' — '):'',ville:String((c&&c[F('city')])||''),region:String((c&&c[F('region')])||''),tel:kp?String(kp.mobile||'').trim():'',email:kp?String(kp.email||'').trim():''};
  var numero=meta.offerId||offerRef(c,o,index);
  return {numero:String(numero||''),date:meta.sentDate,validite:meta.echeance,marque:meta.marque,commercial:meta.commercial,objet:meta.machine,type:typeLabel({type:meta.type}),
    devise:detail?'EUR':(meta.devise||'EUR'),client:cl,lines:lines,detail:detail,pos:groups,
    totals:{totalHT:amount,remises:detail?t.remiseTotale:0,cout:detail?t.cout:null,marge:detail?t.marge:null,taux:detail?t.tauxMarge:null,sansPA:detail?t.sansPrixAchat:0,nb:lines.length,services:detail?t.services:0,totalServices:detail?t.totalServices:0},
    generated:nowFr(),user:who()};
}
function modelFor(cid,index){
  var c=clientOf(cid); if(!c) throw new Error('client introuvable');
  var o=(Array.isArray(c.Offres)?c.Offres:[])[Number(index)]; if(!o) throw new Error('offre introuvable');
  return buildModel(c,o,Number(index));
}
/* fenetre « Modifier l'offre » : etat affiche (lignes et champs), meme non enregistre */
function modelFromEditor(){
  var api=window.MGT_OFFERS_LINES, ctx=api&&api.ctx&&api.ctx(); if(!ctx) throw new Error('aucune offre ouverte');
  var c=clientOf(ctx.cid), o=(c&&c.Offres||[])[ctx.index]||ctx.offer||{}, body=$('offreEditBody');
  var fv=function(f){var el=body&&body.querySelector('[data-offer-field="'+f+'"]');return el?String(el.value||'').trim():null;};
  var meta={}; ['offerId','sentDate','echeance','marque','commercial','machine','type','devise','amount'].forEach(function(k){var v=fv(k);if(v!=null)meta[k]=v;});
  return buildModel(c,o,ctx.index,{meta:meta,lines:api.editEditor.getLines(),positions:window.MGT_OFFERS_POS?MGT_OFFERS_POS.positions('edit'):undefined});
}
/* fenetre « Ajouter une nouvelle offre » : etat affiche (V4.6.9V1, apercu) */
function modelFromNew(){
  var api=window.MGT_OFFERS_LINES, g=function(id){var el=$(id);return el?String(el.value||'').trim():'';};
  var c=clientOf(g('newOfferClient')); if(!c) throw new Error('choisissez d\'abord le client');
  var meta={offerId:g('newOfferRef'),sentDate:g('newOfferDate'),echeance:g('newOfferEcheance')||g('newOfferValidite'),marque:g('newOfferMarque'),commercial:g('newOfferCommercial'),machine:g('newOfferMachine'),type:g('newOfferType'),devise:g('newOfferDevise')||'EUR',amount:g('newOfferAmount')};
  return buildModel(c,{},0,{meta:meta,lines:api.newEditor.getLines(),positions:window.MGT_OFFERS_POS?MGT_OFFERS_POS.positions('new'):undefined});
}
function fileBase(m,kind){return (kind==='interne'?'INTERNE_Offre_':'Offre_')+safeName(m.numero)+'_'+safeName(m.client.nom)+(kind==='interne'?'_marges':'')+'_'+stamp();}

/* ---------------------------------------------------------------
   2) PDF (jsPDF + autotable, deja integres au CRM)
   --------------------------------------------------------------- */
function clean(s){return String(s==null?'':s).replace(/[   ]/g,' ').replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/…/g,'...');}
function infoRows(m){
  var cl=m.client, a=[['Société',cl.nom]];
  var loc=[cl.ville,cl.region].filter(Boolean).join(' — '); if(loc) a.push(['Adresse',loc]); if(cl.contact) a.push(['Personne clé',cl.contact]);
  if(cl.tel) a.push(['Téléphone',cl.tel]); if(cl.email) a.push(['Email',cl.email]);
  var b=[['N° d\'offre',m.numero||'—'],['Date',frDate(m.date)||'—']]; if(m.validite) b.push(['Valable jusqu\'au',frDate(m.validite)]);
  if(m.objet) b.push(['Objet',m.objet]); if(m.marque) b.push(['Marque',m.marque]); if(m.commercial) b.push(['Commercial',m.commercial]);
  return {client:a,offre:b};
}
function pdfDoc(m,kind,opts){
  opts=opts||{}; var internal=kind==='interne';
  var J=window.jspdf&&window.jspdf.jsPDF; if(!J) throw new Error('Moteur PDF indisponible');
  var doc=new J({orientation:internal?'landscape':'portrait',unit:'mm',format:'a4'}); if(typeof doc.autoTable!=='function') throw new Error('Extension de tableau PDF indisponible');
  var W=internal?297:210, H=internal?210:297, L=12, R=W-12, lg=logo(), y=12, dev=m.devise;
  doc.setProperties({title:clean((internal?'DOCUMENT INTERNE - ':'')+'Offre de prix '+m.numero),subject:internal?'Offre de prix - calcul des marges (interne)':'Offre de prix',author:'MGT SARL',creator:'CRM MGT '+VERSION});
  if(lg){var h=13,w=Math.min(46,h*lg.w/lg.h);try{doc.addImage(lg.src,lg.src.indexOf('image/png')>0?'PNG':'JPEG',L,y,w,h);}catch(e){globalThis.__mgtC&&globalThis.__mgtC(201,e)}}
  else {doc.setFont('helvetica','bold');doc.setFontSize(15);doc.text('MGT SARL',L,y+8);}
  doc.setFont('helvetica','bold');doc.setFontSize(internal?15:17);doc.setTextColor(17,17,17);
  doc.text(internal?'OFFRE DE PRIX - CALCUL DES MARGES':'OFFRE DE PRIX',R,y+6,{align:'right'});
  doc.setFont('helvetica','normal');doc.setFontSize(9.5);doc.text(clean('N° '+(m.numero||'—')+'   ·   '+(frDate(m.date)||'')),R,y+12,{align:'right'});
  y+=18;
  if(internal){doc.setFillColor(253,236,238);doc.setDrawColor(180,35,58);doc.rect(L,y,R-L,8,'FD');doc.setTextColor(180,35,58);doc.setFont('helvetica','bold');doc.setFontSize(9.5);
    doc.text('DOCUMENT INTERNE - contient les prix d\'achat et les marges - NE PAS TRANSMETTRE AU CLIENT',W/2,y+5.3,{align:'center'});doc.setTextColor(17,17,17);y+=11;}
  /* blocs client / offre */
  var info=infoRows(m), colW=(R-L-6)/2, sty={font:'helvetica',fontSize:8.8,cellPadding:{top:0.9,bottom:0.9,left:2,right:2},textColor:[17,17,17],lineWidth:0};
  var block=function(title,rows,x){doc.autoTable({startY:y,margin:{left:x,right:W-x-colW},tableWidth:colW,theme:'plain',head:[[{content:title,colSpan:2}]],body:rows.map(function(r){return [clean(r[0]),clean(r[1])];}),
    styles:sty,headStyles:{fillColor:[236,239,243],textColor:[17,17,17],fontStyle:'bold',fontSize:9},columnStyles:{0:{cellWidth:internal?32:30,textColor:[85,93,105]},1:{fontStyle:'bold'}}});return doc.lastAutoTable.finalY;};
  var y1=block('Client',info.client,L), y2=block('Offre',info.offre,L+colW+6); y=Math.max(y1,y2)+5;
  /* lignes */
  var head, body, cols, foot=[];
  var meta=null; /* V4.6.9V1 : ligne d'article de chaque rangee (null = titre ou sous-total de POS) */
  if(internal){
    head=[['Référence','Désignation','Qté','Prix vente HT','Remise','Prix net HT','Total HT','Prix d\'achat','Coût d\'achat','Marge unit.','Marge totale','Taux']];
    var lineRow=function(l){return [l.reference,l.designation,qty(l.quantite),n2(l.prixVente),l.remise?pc(l.remise):'—',n2(l.prixNet),n2(l.total),l.service?'service':l.prixAchat==null?'inconnu':n2(l.prixAchat),l.cout==null?'—':n2(l.cout),l.margeUnit==null?'—':n2(l.margeUnit),l.margeTotale==null?'—':n2(l.margeTotale),pc(l.taux)];};
    if(m.pos){body=[];meta=[];m.pos.forEach(function(g){
      body.push([{content:clean('POS.'+g.n+(g.libelle?' — '+g.libelle:'')),colSpan:12,styles:{fillColor:[223,229,238],fontStyle:'bold',fontSize:8.4}}]);meta.push(null);
      g.lines.forEach(function(l){body.push(lineRow(l));meta.push(l);});
      var T2=g.totals;body.push([{content:clean('Total POS.'+g.n),colSpan:6,styles:{fontStyle:'bold',halign:'right'}},{content:n2(T2.totalHT),styles:{fontStyle:'bold'}},'',{content:n2(T2.cout)+(T2.sansPA?' *':''),styles:{fontStyle:'bold'}},'',{content:n2(T2.marge)+(T2.sansPA?' *':''),styles:{fontStyle:'bold',textColor:T2.marge<0?[180,35,58]:[17,17,17]}},{content:pc(T2.taux),styles:{fontStyle:'bold'}}]);meta.push(null);});}
    else body=m.lines.map(function(l){return [l.reference,l.designation,qty(l.quantite),n2(l.prixVente),l.remise?pc(l.remise):'—',n2(l.prixNet),n2(l.total),l.service?'service':l.prixAchat==null?'inconnu':n2(l.prixAchat),l.cout==null?'—':n2(l.cout),l.margeUnit==null?'—':n2(l.margeUnit),l.margeTotale==null?'—':n2(l.margeTotale),pc(l.taux)];});
    cols={0:{cellWidth:26},1:{cellWidth:'auto'},2:{cellWidth:11,halign:'right'},3:{cellWidth:21,halign:'right'},4:{cellWidth:14,halign:'right'},5:{cellWidth:21,halign:'right'},6:{cellWidth:23,halign:'right',fontStyle:'bold'},
      7:{cellWidth:21,halign:'right',fillColor:[241,244,250]},8:{cellWidth:21,halign:'right',fillColor:[241,244,250]},9:{cellWidth:20,halign:'right',fillColor:[241,244,250]},10:{cellWidth:22,halign:'right',fillColor:[241,244,250],fontStyle:'bold'},11:{cellWidth:14,halign:'right',fillColor:[241,244,250]}};
  } else {
    var hasRem=m.lines.some(function(l){return l.remise>0;});
    head=[['Référence','Désignation','Quantité','Prix unitaire HT'].concat(hasRem?['Remise']:[]).concat(['Total HT'])];
    body=m.lines.map(function(l){return [l.reference,l.designation,qty(l.quantite),n2(l.prixVente)].concat(hasRem?[l.remise?pc(l.remise):'—']:[]).concat([n2(l.total)]);});
    cols={0:{cellWidth:28},1:{cellWidth:'auto'},2:{cellWidth:18,halign:'right'},3:{cellWidth:27,halign:'right'}}; if(hasRem){cols[4]={cellWidth:17,halign:'right'};cols[5]={cellWidth:28,halign:'right',fontStyle:'bold'};} else cols[4]={cellWidth:28,halign:'right',fontStyle:'bold'};
    if(m.pos){ /* offre client decomposee en POS : une ligne par POS (total seulement) */
      head=[['POS','Désignation','Total HT']]; body=m.pos.map(function(g){return ['POS.'+g.n,g.libelle||'—',n2(g.totals.totalHT)];});
      cols={0:{cellWidth:22,fontStyle:'bold'},1:{cellWidth:'auto'},2:{cellWidth:34,halign:'right',fontStyle:'bold'}}; }
  }
  if(!m.detail){ /* offre sans lignes d'articles : montant global saisi */
    var nc=head[0].length; body=[[{content:clean((m.objet||typeLabel({type:m.type})||'Offre de prix')+' — montant global de l\'offre'),colSpan:nc-1},n2(m.totals.totalHT)]];
  }
  doc.autoTable({startY:y,margin:{left:L,right:W-R,top:14,bottom:16},theme:'grid',showHead:'everyPage',head:head,body:body.map(function(r){return r.map(function(x){return typeof x==='object'&&x?x:clean(x);});}),
    styles:{font:'helvetica',fontSize:internal?7.6:8.8,cellPadding:internal?1.3:1.8,lineColor:[170,177,187],lineWidth:0.1,textColor:[17,17,17],overflow:'linebreak',valign:'middle'},
    headStyles:{fillColor:[36,48,64],textColor:[255,255,255],fontStyle:'bold',halign:'center',fontSize:internal?7.4:8.6},columnStyles:m.detail?cols:{},
    didParseCell:function(h){if(h.section!=='body'||!internal||!m.detail)return;var l=meta?meta[h.row.index]:m.lines[h.row.index];if(!l)return;
      if(h.column.index===7&&l.prixAchat==null&&!l.service){h.cell.styles.textColor=[163,50,10];h.cell.styles.fontStyle='bold';}
      if((h.column.index===10||h.column.index===9)&&l.margeTotale!=null&&l.margeTotale<0)h.cell.styles.textColor=[180,35,58];},
    didDrawPage:function(){var p=doc.internal.getNumberOfPages();doc.setFont('helvetica','normal');doc.setFontSize(7.5);doc.setTextColor(90,90,90);
      doc.text(clean(internal?'MGT SARL - Offre '+m.numero+' - DOCUMENT INTERNE (prix d\'achat et marges)':'MGT SARL - Offre de prix '+m.numero),L,H-7);doc.text('Page '+p+' / {total}',R,H-7,{align:'right'});
      if(internal&&p>1){doc.setTextColor(180,35,58);doc.setFont('helvetica','bold');doc.text('DOCUMENT INTERNE',R,8,{align:'right'});}doc.setTextColor(17,17,17);}});
  y=doc.lastAutoTable.finalY+4;
  /* totaux */
  var T=m.totals, tot=[['Total HT',money(T.totalHT,dev)]];
  if(T.remises>0.004) tot.unshift(['Dont remises',money(T.remises,dev)]);
  if(internal){
    if(m.detail){
      if(T.services) tot.push(['Dont services (hors marge)',money(T.totalServices,dev)]);
      tot.push(['Coût d\'achat',money(T.cout,dev)+(T.sansPA?' *':'')],['Marge totale',money(T.marge,dev)+(T.sansPA?' *':'')],['Taux de marge',pc(T.taux)+(T.sansPA?' *':'')]); }
    else tot.push(['Marge','non calculable']);
  }
  var tw=internal?110:86; if(y+tot.length*6+8>H-18){doc.addPage();y=16;}
  doc.autoTable({startY:y,margin:{left:R-tw,right:W-R},tableWidth:tw,theme:'grid',body:tot.map(function(r){return [clean(r[0]),clean(r[1])];}),
    styles:{font:'helvetica',fontSize:internal?8.6:9.4,cellPadding:1.8,lineColor:[170,177,187],lineWidth:0.1,textColor:[17,17,17]},columnStyles:{0:{cellWidth:tw-(internal?40:36)},1:{halign:'right',fontStyle:'bold'}},
    didParseCell:function(h){var lab=tot[h.row.index][0];if(lab==='Total HT'){h.cell.styles.fillColor=[236,239,243];h.cell.styles.fontStyle='bold';h.cell.styles.fontSize=internal?9.4:10.5;}
      if(lab==='Marge totale'||lab==='Taux de marge'){h.cell.styles.fillColor=[241,244,250];if(h.column.index===1&&T.marge<0)h.cell.styles.textColor=[180,35,58];}}});
  y=doc.lastAutoTable.finalY+5;
  /* notes */
  var notes=[];
  if(internal){
    notes.push('Calculs : prix net = prix de vente x (1 - remise) ; total HT = quantité x prix net ; coût d\'achat = quantité x prix d\'achat ; marge totale = total HT - coût d\'achat ; taux de marge = marge / total HT.');
    if(T.sansPA) notes.push('* '+T.sansPA+' ligne(s) sans prix d\'achat : coût, marge et taux partiels.');
    if(m.pos) notes.push('Offre décomposée en '+m.pos.length+' POS : chaque POS a son sous-total (vente, coût, marge, taux) ; le total de l\'offre additionne toutes les POS.');
    if(!m.detail) notes.push('Offre sans lignes d\'articles : seul le montant global est connu, la marge ne peut pas être calculée.');
    notes.push('Généré le '+m.generated+(m.user?' par '+m.user:'')+'.');
  } else {
    notes.push('Montants exprimés en '+(dev==='EUR'?'euros':dev)+' hors taxes.'+(m.validite?' Offre valable jusqu\'au '+frDate(m.validite)+'.':''));
  }
  doc.setFont('helvetica','normal');doc.setFontSize(internal?7.6:8.6);doc.setTextColor(60,60,60);
  notes.forEach(function(n){var t=doc.splitTextToSize(clean(n),R-L);if(y+t.length*4>H-14){doc.addPage();y=16;}doc.text(t,L,y);y+=t.length*(internal?3.4:3.9)+1;});
  doc.setTextColor(17,17,17);
  if(typeof doc.putTotalPages==='function') doc.putTotalPages('{total}');
  if(opts.returnDoc) return doc;
  doc.save(fileBase(m,kind)+'.pdf'); return doc;
}

/* ---------------------------------------------------------------
   3) EXCEL .xlsx (sans bibliotheque) — formules de calcul + valeurs
   --------------------------------------------------------------- */
var CRC=(function(){var t=[];for(var n=0;n<256;n++){var c=n;for(var k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0;}return t;})();
function crc32(u){var c=0xFFFFFFFF;for(var i=0;i<u.length;i++)c=CRC[(c^u[i])&0xFF]^(c>>>8);return (c^0xFFFFFFFF)>>>0;}
function zip(files){
  var parts=[],central=[],off=0,enc=new TextEncoder();
  files.forEach(function(f){var nm=enc.encode(f.name),d=f.data,crc=crc32(d),h=new Uint8Array(30+nm.length),v=new DataView(h.buffer);
    v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,0x0800,true);v.setUint16(8,0,true);v.setUint16(10,0,true);v.setUint16(12,0x21,true);
    v.setUint32(14,crc,true);v.setUint32(18,d.length,true);v.setUint32(22,d.length,true);v.setUint16(26,nm.length,true);v.setUint16(28,0,true);h.set(nm,30);
    var c=new Uint8Array(46+nm.length),w=new DataView(c.buffer);w.setUint32(0,0x02014b50,true);w.setUint16(4,20,true);w.setUint16(6,20,true);w.setUint16(8,0x0800,true);w.setUint16(10,0,true);w.setUint16(12,0,true);w.setUint16(14,0x21,true);
    w.setUint32(16,crc,true);w.setUint32(20,d.length,true);w.setUint32(24,d.length,true);w.setUint16(28,nm.length,true);w.setUint32(42,off,true);c.set(nm,46);
    parts.push(h,d);central.push(c);off+=h.length+d.length;});
  var cs=central.reduce(function(s,c){return s+c.length;},0),e=new Uint8Array(22),z=new DataView(e.buffer);
  z.setUint32(0,0x06054b50,true);z.setUint16(8,files.length,true);z.setUint16(10,files.length,true);z.setUint32(12,cs,true);z.setUint32(16,off,true);
  return new Blob(parts.concat(central,[e]),{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
function xe(s){return String(s==null?'':s).replace(/[&<>"]/g,function(m){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[m];}).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'');}
function colL(i){var s='';i++;while(i>0){var m=(i-1)%26;s=String.fromCharCode(65+m)+s;i=Math.floor((i-1)/26);}return s;}
/* styles : 0 texte | 1 en-tete | 2 montant | 3 montant gras (total) | 4 pourcentage | 5 libelle gras fond | 6 titre | 7 note | 8 bandeau interne | 9 quantite | 10 libelle info | 11 valeur info | 12 montant interne (fond) | 13 pct interne (fond) | 14 montant gras interne */
var STYLES='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
 +'<numFmts count="3"><numFmt numFmtId="164" formatCode="#,##0.00"/><numFmt numFmtId="165" formatCode="0.00%"/><numFmt numFmtId="166" formatCode="#,##0.###"/></numFmts>'
 +'<fonts count="6"><font><sz val="10"/><name val="Arial"/></font><font><b/><sz val="10"/><name val="Arial"/></font><font><b/><sz val="15"/><name val="Arial"/></font><font><b/><sz val="10"/><color rgb="FFB4233A"/><name val="Arial"/></font><font><i/><sz val="9"/><color rgb="FF444444"/><name val="Arial"/></font><font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Arial"/></font></fonts>'
 +'<fills count="6"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF243040"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFECEFF3"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFDECEE"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF1F4FA"/></patternFill></fill></fills>'
 +'<borders count="2"><border/><border><left style="thin"><color rgb="FFAAB1BB"/></left><right style="thin"><color rgb="FFAAB1BB"/></right><top style="thin"><color rgb="FFAAB1BB"/></top><bottom style="thin"><color rgb="FFAAB1BB"/></bottom></border></borders>'
 +'<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="15">'
 +'<xf xfId="0" numFmtId="0" fontId="0" fillId="0" borderId="1" applyBorder="1"><alignment vertical="top" wrapText="1"/></xf>'
 +'<xf xfId="0" numFmtId="0" fontId="5" fillId="2" borderId="1" applyFont="1" applyFill="1" applyBorder="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>'
 +'<xf xfId="0" numFmtId="164" fontId="0" fillId="0" borderId="1" applyNumberFormat="1" applyBorder="1"/>'
 +'<xf xfId="0" numFmtId="164" fontId="1" fillId="3" borderId="1" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>'
 +'<xf xfId="0" numFmtId="165" fontId="0" fillId="0" borderId="1" applyNumberFormat="1" applyBorder="1"/>'
 +'<xf xfId="0" numFmtId="0" fontId="1" fillId="3" borderId="1" applyFont="1" applyFill="1" applyBorder="1"/>'
 +'<xf xfId="0" numFmtId="0" fontId="2" fillId="0" borderId="0" applyFont="1"/>'
 +'<xf xfId="0" numFmtId="0" fontId="4" fillId="0" borderId="0" applyFont="1"/>'
 +'<xf xfId="0" numFmtId="0" fontId="3" fillId="4" borderId="1" applyFont="1" applyFill="1" applyBorder="1"/>'
 +'<xf xfId="0" numFmtId="166" fontId="0" fillId="0" borderId="1" applyNumberFormat="1" applyBorder="1"/>'
 +'<xf xfId="0" numFmtId="0" fontId="0" fillId="0" borderId="0"><alignment vertical="top"/></xf>'
 +'<xf xfId="0" numFmtId="0" fontId="1" fillId="0" borderId="0" applyFont="1"><alignment vertical="top"/></xf>'
 +'<xf xfId="0" numFmtId="164" fontId="0" fillId="5" borderId="1" applyNumberFormat="1" applyFill="1" applyBorder="1"/>'
 +'<xf xfId="0" numFmtId="165" fontId="0" fillId="5" borderId="1" applyNumberFormat="1" applyFill="1" applyBorder="1"/>'
 +'<xf xfId="0" numFmtId="164" fontId="1" fillId="5" borderId="1" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>'
 +'</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles><dxfs count="0"/><tableStyles count="0"/></styleSheet>';
/* cellule : {t:texte} | {v:nombre} | {f:formule, v:valeur calculee} ; s = style */
function cellXml(ref,c){
  if(c==null) return '';
  var s=' s="'+(c.s||0)+'"';
  if(c.f!=null){var v=c.v; if(typeof v==='number'&&isFinite(v)) return '<c r="'+ref+'"'+s+'><f>'+xe(c.f)+'</f><v>'+v+'</v></c>';
    return '<c r="'+ref+'"'+s+' t="str"><f>'+xe(c.f)+'</f><v>'+xe(v==null?'':v)+'</v></c>';}
  if(typeof c.v==='number'&&isFinite(c.v)) return '<c r="'+ref+'"'+s+'><v>'+c.v+'</v></c>';
  if(c.t==null||c.t==='') return c.s?'<c r="'+ref+'"'+s+'/>':'';
  return '<c r="'+ref+'"'+s+' t="inlineStr"><is><t xml:space="preserve">'+xe(c.t)+'</t></is></c>';
}
function xlsxBlob(m,kind){
  var internal=kind==='interne', rows=[], merges=[], r=0;
  function row(cells,ht){r++;rows.push('<row r="'+r+'"'+(ht?' ht="'+ht+'" customHeight="1"':'')+'>'+cells.map(function(c,i){return cellXml(colL(i)+r,c);}).join('')+'</row>');return r;}
  var cols=internal
    ?[['Référence',16],['Désignation',40],['Qté',7],['Prix vente HT',13],['Remise',9],['Prix net HT',13],['Total HT',14],['Prix d\'achat',13],['Coût d\'achat',14],['Marge unit.',13],['Marge totale',14],['Taux de marge',11]]
    :[['Référence',18],['Désignation',46],['Quantité',10],['Prix unitaire HT',16],['Remise',10],['Total HT',16]];
  var NC=cols.length, last=colL(NC-1), info=infoRows(m);
  row([{t:'MGT SARL — '+(internal?'Offre de prix : calcul des marges':'Offre de prix'),s:6}],24); merges.push('A1:'+last+'1');
  if(internal){var b=row([{t:'DOCUMENT INTERNE — contient les prix d\'achat et les marges — NE PAS TRANSMETTRE AU CLIENT',s:8}].concat(new Array(NC-1).fill({s:8})));merges.push('A'+b+':'+last+b);}
  r++;
  var n=Math.max(info.client.length,info.offre.length), oc=internal?7:3;
  for(var i=0;i<n;i++){var cells=new Array(NC).fill(null), a=info.client[i], o=info.offre[i];
    if(a){cells[0]={t:a[0],s:10};cells[1]={t:a[1],s:11};}
    if(o){cells[oc]={t:o[0],s:10};cells[oc+1]={t:o[1],s:11};}
    var rr=row(cells); if(o&&!internal) merges.push(colL(oc+1)+rr+':'+colL(NC-1)+rr); if(o&&internal) merges.push(colL(oc+1)+rr+':'+colL(oc+3)+rr);}
  r++;
  var headRow=row(cols.map(function(c){return {t:c[0],s:1};}),30), first=headRow+1, lastL;
  var svcRows=[], subRows=[]; /* V4.6.9V1 : sous-totaux de POS (document interne) */
  var lineXml=function(l){var k=r+1, C=function(x){return x+k;}; if(l.service) svcRows.push(k);
      var rem=r2((l.remise||0)/100*1e4)/1e4;
      if(internal){
        row([{t:l.reference},{t:l.designation},{v:l.quantite,s:9},{v:l.prixVente,s:2},{v:rem,s:4},
          {f:'ROUND('+C('D')+'*(1-'+C('E')+'),2)',v:l.prixNet,s:2},
          {f:'ROUND('+C('C')+'*'+C('D')+'*(1-'+C('E')+'),2)',v:l.total,s:3},
          l.prixAchat==null?{t:'',s:12}:{v:l.prixAchat,s:12},
          {f:'IF('+C('H')+'="","",ROUND('+C('C')+'*'+C('H')+',2))',v:l.cout==null?'':l.cout,s:12},
          {f:'IF('+C('H')+'="","",ROUND('+C('D')+'*(1-'+C('E')+')-'+C('H')+',2))',v:l.margeUnit==null?'':l.margeUnit,s:12},
          {f:'IF('+C('H')+'="","",'+C('G')+'-'+C('I')+')',v:l.margeTotale==null?'':l.margeTotale,s:14},
          {f:'IF(OR('+C('H')+'="",'+C('G')+'=0),"",'+C('K')+'/'+C('G')+')',v:l.taux==null?'':r2(l.taux/100*1e4)/1e4,s:13}]);
      } else {
        row([{t:l.reference},{t:l.designation},{v:l.quantite,s:9},{v:l.prixVente,s:2},{v:rem,s:4},{f:'ROUND('+C('C')+'*'+C('D')+'*(1-'+C('E')+'),2)',v:l.total,s:3}]);
      }
      return k;};
  if(m.detail&&m.pos&&internal){
    m.pos.forEach(function(g){
      var hr=row([{t:'POS.'+g.n+(g.libelle?' — '+g.libelle:''),s:5}].concat(new Array(NC-1).fill({t:'',s:5}))); merges.push('A'+hr+':'+last+hr);
      var ks=g.lines.map(lineXml), a=ks[0], b=ks[ks.length-1], gs=svcRows.filter(function(k){return k>=a&&k<=b;}), T2=g.totals;
      var sum=function(c){return ks.length?{f:'SUM('+c+a+':'+c+b+')'}:{v:0};};
      var x=r+1, base=gs.length?'(G'+x+'-('+gs.map(function(k){return 'G'+k;}).join('+')+'))':'G'+x;
      var cells=[{t:'',s:5},{t:'Total POS.'+g.n,s:5},{t:'',s:5},{t:'',s:5},{t:'',s:5},{t:'',s:5},Object.assign(sum('G'),{v:T2.totalHT,s:3}),{t:'',s:12},Object.assign(sum('I'),{v:T2.cout,s:14}),{t:'',s:12},Object.assign(sum('K'),{v:T2.marge,s:14}),
        {f:'IF('+base+'<=0,"",K'+x+'/'+base+')',v:T2.taux==null?'':r2(T2.taux/100*1e4)/1e4,s:13}];
      subRows.push(row(cells)); merges.push('B'+x+':F'+x);
    });
  } else if(m.detail&&m.pos){ /* offre client decomposee en POS : une ligne par POS */
    m.pos.forEach(function(g){row([{t:'POS.'+g.n},{t:g.libelle||'—'},{t:''},{t:''},{t:''},{v:g.totals.totalHT,s:3}]);});
  } else if(m.detail){
    m.lines.forEach(lineXml);
  } else {
    var lab=(m.objet||typeLabel({type:m.type})||'Offre de prix')+' — montant global de l\'offre';
    var rr=row(internal?[{t:''},{t:lab},{t:''},{t:''},{t:''},{t:''},{v:m.totals.totalHT,s:3},{t:'',s:12},{t:'',s:12},{t:'',s:12},{t:'',s:12},{t:'',s:12}]:[{t:''},{t:lab},{t:''},{t:''},{t:''},{v:m.totals.totalHT,s:3}]);
  }
  lastL=r; r++;
  var T=m.totals, tc=internal?'G':'F', labCol=internal?5:4, put=function(label,cell){var cells=new Array(NC).fill(null);cells[labCol-1]={t:label,s:5};cells[labCol]={t:'',s:5};cells[labCol+1]=cell;var x=row(cells);merges.push(colL(labCol-1)+x+':'+colL(labCol)+x);return x;};
  var rng=function(x){return x+first+':'+x+lastL;};
  var SUBS=function(c){return subRows.map(function(k){return c+k;}).join('+');};
  var totRow=put('Total HT',subRows.length?{f:SUBS('G'),v:T.totalHT,s:3}:{f:'SUM('+rng(tc)+')',v:T.totalHT,s:3});
  if(m.detail&&T.remises>0.004) put('Dont remises',(m.pos&&!internal)?{v:T.remises,s:2}:internal?{f:'ROUND(SUMPRODUCT('+rng('C')+','+rng('D')+')-'+tc+totRow+',2)',v:T.remises,s:2}:{f:'ROUND(SUMPRODUCT('+rng('C')+','+rng('D')+')-'+tc+totRow+',2)',v:T.remises,s:2});
  if(internal&&m.detail){
    var cr=null,mr=null;
    var sr=svcRows.length?put('Dont services (hors marge)',{f:svcRows.map(function(k){return 'G'+k;}).join('+'),v:T.totalServices,s:2}):null;
    cr=put('Coût d\'achat'+(T.sansPA?' (partiel)':''),{f:subRows.length?SUBS('I'):'SUM('+rng('I')+')',v:T.cout,s:14});
    mr=put('Marge totale'+(T.sansPA?' (partielle)':''),{f:subRows.length?SUBS('K'):'SUM('+rng('K')+')',v:T.marge,s:14});
    var base=sr?'('+tc+totRow+'-G'+sr+')':tc+totRow;
    put('Taux de marge'+(sr?' (hors services)':''),{f:'IF('+base+'<=0,"",G'+mr+'/'+base+')',v:T.taux==null?'':r2(T.taux/100*1e4)/1e4,s:13});
  }
  if(internal&&!m.detail) put('Marge',{t:'non calculable',s:5});
  r++;
  var notes=internal
    ?['Calculs : prix net = prix de vente × (1 − remise) ; total HT = quantité × prix net ; coût d\'achat = quantité × prix d\'achat ; marge = total HT − coût d\'achat ; taux = marge / total HT. Les cellules calculées sont des formules.']
       .concat(T.sansPA?[T.sansPA+' ligne(s) sans prix d\'achat : coût, marge et taux partiels.']:[]).concat(T.services?[T.services+' ligne(s) de service : comptée(s) dans le total HT, hors coût, marge et taux (taux = marge / total HT hors services).']:[]).concat(m.pos?['Offre décomposée en '+m.pos.length+' POS : chaque POS a son sous-total (formules) ; les totaux de l\'offre additionnent les sous-totaux des POS.']:[]).concat(m.detail?[]:['Offre sans lignes d\'articles : marge non calculable.']).concat(['Généré le '+m.generated+(m.user?' par '+m.user:'')+' — CRM MGT '+VERSION+'.'])
    :['Montants exprimés en '+(m.devise==='EUR'?'euros':m.devise)+' hors taxes.'+(m.validite?' Offre valable jusqu\'au '+frDate(m.validite)+'.':'')];
  notes.forEach(function(t){var x=row([{t:t,s:7}]);merges.push('A'+x+':'+last+x);});
  var sheetName=internal?'Offre interne':'Offre client';
  var sheet='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
    +'<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="A1:'+last+r+'"/>'
    +'<sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane ySplit="'+headRow+'" topLeftCell="A'+(headRow+1)+'" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'
    +'<sheetFormatPr defaultRowHeight="15"/><cols>'+cols.map(function(c,i){return '<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+c[1]+'" customWidth="1"/>';}).join('')+'</cols>'
    +'<sheetData>'+rows.join('')+'</sheetData>'
    +(merges.length?'<mergeCells count="'+merges.length+'">'+merges.map(function(x){return '<mergeCell ref="'+x+'"/>';}).join('')+'</mergeCells>':'')
    +'<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.6" header="0.2" footer="0.25"/>'
    +'<pageSetup paperSize="9" orientation="'+(internal?'landscape':'portrait')+'" fitToWidth="1" fitToHeight="0"/>'
    +'<headerFooter><oddFooter>&amp;L'+xe(internal?'MGT SARL — Offre '+m.numero+' — DOCUMENT INTERNE':'MGT SARL — Offre de prix '+m.numero)+'&amp;RPage &amp;P / &amp;N</oddFooter></headerFooter></worksheet>';
  var wb='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><workbookPr/><sheets><sheet name="'+sheetName+'" sheetId="1" r:id="rId1"/></sheets>'
    +'<definedNames><definedName name="_xlnm.Print_Titles" localSheetId="0">\''+sheetName+'\'!$'+headRow+':$'+headRow+'</definedName></definedNames><calcPr calcId="0" fullCalcOnLoad="1"/></workbook>';
  var enc=new TextEncoder(), FX=function(n,s){return {name:n,data:enc.encode(s)};};
  return zip([
    FX('[Content_Types].xml','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>'),
    FX('_rels/.rels','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>'),
    FX('docProps/core.xml','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>'+xe((internal?'DOCUMENT INTERNE — ':'')+'Offre de prix '+m.numero)+'</dc:title><dc:creator>MGT SARL</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">'+new Date().toISOString().slice(0,19)+'Z</dcterms:created></cp:coreProperties>'),
    FX('xl/workbook.xml',wb),
    FX('xl/_rels/workbook.xml.rels','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'),
    FX('xl/styles.xml',STYLES),
    FX('xl/worksheets/sheet1.xml',sheet)
  ]);
}
function download(blob,name){var u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;document.body.appendChild(a);a.click();setTimeout(function(){URL.revokeObjectURL(u);a.remove();},1500);}

/* ---------------------------------------------------------------
   4) EXECUTION + MENU « EXPORTER »
   --------------------------------------------------------------- */
function exportModel(m,kind,format){
  if(!can('export')){MGT_DLG.informer('Droit insuffisant : vous ne pouvez pas exporter dans « Offres ».');return null;}
  try{
    var name=fileBase(m,kind);
    if(format==='pdf'){/* GTM : moteur PDF chargé au premier export */var go=function(){pdfDoc(m,kind);say((kind==='interne'?'Document interne':'Offre client')+' exporté(e) en PDF : '+name+'.pdf');return name+'.pdf';};
      if(!(window.jspdf&&window.jspdf.jsPDF&&window.jspdf.jsPDF.API&&window.jspdf.jsPDF.API.autoTable)&&window.MGT_EXPORTS&&typeof MGT_EXPORTS.chargerPdf==='function')return MGT_EXPORTS.chargerPdf().then(go).catch(function(e){console.error('[EXPORT OFFRES '+VERSION+']',e);alert('Export impossible : '+e.message);return null;});
      return go();}
    download(xlsxBlob(m,kind),name+'.xlsx');say((kind==='interne'?'Document interne':'Offre client')+' exporté(e) en Excel : '+name+'.xlsx');return name+'.xlsx';
  }catch(e){console.error('[EXPORT OFFRES '+VERSION+']',e);MGT_DLG.informer('Export impossible : '+e.message);return null;}
}
function run(kind,format,cid,index){return exportModel(modelFor(cid,index),kind,format);}
function runEditor(kind,format){return exportModel(modelFromEditor(),kind,format);}

var IC_DL='<svg class="ofxI" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 15V3"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/></svg>';
var IC_LOCK='<svg class="ofxI" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>';
var IC_USER='<svg class="ofxI" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/></svg>';
var menu=document.createElement('div'); menu.id='ofxMenu'; menu.className='ofxMenu'; menu.hidden=true; menu.setAttribute('role','dialog'); menu.setAttribute('aria-label','Exporter l\'offre');
menu.innerHTML='<div class="ofxHead"><b>Exporter l\'offre</b><span class="ofxSub"></span><button type="button" class="ofxClose" data-ofx-close aria-label="Fermer" title="Fermer"><svg class="ofxI ofxX" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button></div>'
  +'<div class="ofxGroup"><div class="ofxTitle">'+IC_USER+'Offre client</div><div class="ofxNote">Sans prix d\'achat ni marges : à envoyer au client.</div><div class="ofxBtns"><button type="button" data-ofx="client|pdf">PDF</button><button type="button" data-ofx="client|xlsx">Excel</button></div></div>'
  +'<div class="ofxGroup ofxInt"><div class="ofxTitle">'+IC_LOCK+'Document interne</div><div class="ofxNote">Prix d\'achat, marges par ligne, marge totale et taux. Usage interne uniquement.</div><div class="ofxBtns"><button type="button" data-ofx="interne|pdf">PDF</button><button type="button" data-ofx="interne|xlsx">Excel</button></div></div>';
document.body.appendChild(menu);
var target=null, opener=null, openedAt=0, openY=0;
function closeMenu(){if(menu.hidden)return;menu.hidden=true;target=null;if(opener){opener.setAttribute('aria-expanded','false');try{opener.focus({preventScroll:true});}catch(e){globalThis.__mgtC&&globalThis.__mgtC(202,e)}}opener=null;}
function openMenu(btn,tgt,label){
  if(!can('export')){MGT_DLG.informer('Droit insuffisant : vous ne pouvez pas exporter dans « Offres ».');return;}
  if(opener===btn&&!menu.hidden){closeMenu();return;}
  target=tgt; opener=btn; btn.setAttribute('aria-expanded','true');
  menu.querySelector('.ofxSub').textContent=label||''; menu.hidden=false;
  var phone=window.innerWidth<=600; menu.classList.toggle('ofxSheet',phone);
  if(phone){menu.style.left='';menu.style.top='';}
  else {var r=btn.getBoundingClientRect(), mw=menu.offsetWidth, mh=menu.offsetHeight, x=Math.min(Math.max(8,r.right-mw),window.innerWidth-mw-8), y=r.bottom+6; if(y+mh>window.innerHeight-8) y=Math.max(8,r.top-mh-6); menu.style.left=x+'px'; menu.style.top=y+'px';}
  openedAt=Date.now(); openY=window.scrollY;
  var f=menu.querySelector('[data-ofx]'); if(f) try{f.focus({preventScroll:true});}catch(e){globalThis.__mgtC&&globalThis.__mgtC(203,e)}
}
document.addEventListener('click',function(e){
  var t=e.target;
  var b=t.closest&&t.closest('[data-ofx-open]');
  if(b){e.preventDefault();e.stopPropagation();var v=b.getAttribute('data-ofx-open');
    if(v==='editor'){var ctx=window.MGT_OFFERS_LINES&&MGT_OFFERS_LINES.ctx();openMenu(b,{editor:true},ctx?'Offre '+(ctx.offerId||'')+' (état affiché)':'');}
    else{var p=v.split('|');var c=clientOf(p[0]),o=c&&(c.Offres||[])[Number(p[1])];openMenu(b,{cid:p[0],index:Number(p[1])},o?offerRef(c,o,Number(p[1]))+' — '+(c[F('name')]||''):'');}
    return;}
  var x=t.closest&&t.closest('#ofxMenu [data-ofx]');
  if(x){e.preventDefault();var k=x.getAttribute('data-ofx').split('|'), tg=target; closeMenu(); if(!tg) return;
    try{ if(tg.editor) runEditor(k[0],k[1]); else run(k[0],k[1],tg.cid,tg.index);}catch(err){console.error(err);MGT_DLG.informer('Export impossible : '+err.message);} return;}
  if(t.closest&&t.closest('[data-ofx-close]')){closeMenu();return;}
  if(!menu.hidden&&!(t.closest&&t.closest('#ofxMenu'))) closeMenu();
},true);
document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!menu.hidden){e.stopPropagation();closeMenu();}},true);
window.addEventListener('resize',function(){closeMenu();});
/* defilement reel de la page (et non un recalage automatique juste apres l'ouverture) : le menu se ferme */
document.addEventListener('scroll',function(e){if(menu.hidden||menu.contains(e.target)||menu.classList.contains('ofxSheet'))return;if(Date.now()-openedAt<400)return;if(e.target===document&&Math.abs(window.scrollY-openY)<24)return;closeMenu();},true);

/* bouton sur chaque carte d'offre (module Offres) */
function decorate(){
  var ok=can('export');
  document.querySelectorAll('article.offresCard').forEach(function(card){
    var ed=card.querySelector('[data-offre-edit]'); if(!ed) return; var key=ed.getAttribute('data-offre-edit');
    var b=card.querySelector('[data-ofx-open]');
    if(b&&b.getAttribute('data-ofx-open')!==key){b.setAttribute('data-ofx-open',key);}
    if(!b){b=document.createElement('button');b.type='button';b.className='secondary ofxBtn';b.setAttribute('data-ofx-open',key);b.setAttribute('aria-haspopup','dialog');b.setAttribute('aria-expanded','false');
      b.title='Exporter l\'offre en PDF ou Excel (offre client / document interne avec marges)';b.innerHTML=IC_DL+'<span>Exporter</span>';ed.parentNode.insertBefore(b,ed);}
    b.hidden=!ok;
  });
  var save=$('offreEditPreviewBtn')||$('offreEditSaveBtn');
  if(save&&!$('offreEditExportBtn')){var e=document.createElement('button');e.type='button';e.id='offreEditExportBtn';e.className='secondary ofxBtn';e.setAttribute('data-ofx-open','editor');e.setAttribute('aria-haspopup','dialog');e.setAttribute('aria-expanded','false');
    e.title='Exporter l\'offre affichée en PDF ou Excel';e.innerHTML=IC_DL+'<span>Exporter</span>';save.parentNode.insertBefore(e,save);}
  var eb=$('offreEditExportBtn'); if(eb) eb.hidden=!ok;
}
var mo=new MutationObserver(function(){clearTimeout(mo._t);mo._t=setTimeout(function(){try{decorate();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(204,e)}},80);});
mo.observe(document.body,{childList:true,subtree:true});
document.addEventListener('mgt-crm-user-ready',function(){try{decorate();}catch(e){}});
try{decorate();}catch(e){}

window.MGT_OFFER_EXPORTS={version:VERSION,revision:'V4.6.9V1',modelFor:modelFor,modelFromEditor:modelFromEditor,modelFromNew:modelFromNew,exportModel:exportModel,buildModel:buildModel,pdfDoc:pdfDoc,xlsxBlob:xlsxBlob,run:run,runEditor:runEditor,fileBase:fileBase,decorate:decorate};
})();
