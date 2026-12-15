/* =====================================================================
   MGT CRM V4.6.9Q/S — HISTORIQUE DE LA MACHINE
   V4.6.9S : intervention sur plusieurs machines (pieces comptees sur la machine a laquelle
   elles sont affectees ; factures retrouvees par machineIds) ; services, forfait et
   main-d'oeuvre exclus des pieces.
   - Fiche machine : « Historique complet » = chronologie unique (installation,
     interventions SAV, pieces changees, factures liees, modifications, transferts),
     filtres, indicateurs (interventions, derniere intervention, temps passe, pieces,
     cout des pieces [interne], montant facture), pieces les plus remplacees,
     impression / PDF (version standard sans couts ; version interne avec couts).
   - Fiche client : section « Parc et SAV » (machines du client, interventions a faire,
     dernieres interventions), en lecture.
   - Lecture seule : aucune donnee n'est ecrite.
   ===================================================================== */
(function(){
'use strict';
var VERSION='V4.6.9S';
function $(id){return document.getElementById(id);}
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(m){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m];});}
function F(k){try{return fields[k];}catch(e){return k;}}
function MM(){return window.MGT_MACH||null;} function SV(){return window.MGT_SAV||null;} function LN(){return window.MGT_LINES||null;}
function can(mod,a){try{return typeof window.CRM_CAN!=='function'||window.CRM_CAN(mod,a);}catch(e){return true;}}
function frDate(s){s=String(s||'');return /^\d{4}-\d{2}-\d{2}/.test(s)?s.slice(8,10)+'/'+s.slice(5,7)+'/'+s.slice(0,4):s;}
function today(){var d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function money(n){return LN()?LN().money(n):String(n);}
function n2(n){return Number(n||0).toLocaleString('fr-FR',{minimumFractionDigits:2,maximumFractionDigits:2}).replace(/[  ]/g,' ');}
function clients(){try{return (typeof CLIENTS!=='undefined'&&Array.isArray(CLIENTS))?CLIENTS:[];}catch(e){return [];}}
function isMO(l){return l&&(String(l.reference||'').toUpperCase()==='MO'||/^main-d/i.test(String(l.designation||''))||l.forfait===true||String(l.reference||'').toUpperCase()==='FORFAIT-MO'||(LN()&&typeof LN().isService==='function'&&LN().isService(l)));}
function say(t){try{if(typeof toast==='function')toast(t);}catch(e){globalThis.__mgtC&&globalThis.__mgtC(234,e)}}

/* ---------------------------------------------------------------
   1) DONNEES (lecture)
   --------------------------------------------------------------- */
function compute(mid){
  var r=MM()&&MM().findAnywhere(mid); if(!r) return null;
  var m=r.m, c=r.c, ev=[], ivs=SV()?SV().forMachine(mid):[];
  /* installation */
  if(m.dateInstall||m.year) ev.push({k:'install',d:m.dateInstall||String(m.year)+'-01-01',yearOnly:!m.dateInstall,t:'Installation',x:[m.marque,m.model].filter(Boolean).join(' · ')+(m.dateInstall?'':' (année seule)')});
  /* journal de la machine */
  (Array.isArray(m.historique)?m.historique:[]).forEach(function(h){var k=h.action==='TRANSFERT'?'transfert':'modif';ev.push({k:k,d:String(h.ts||'').slice(0,10),ts:h.ts,t:({CREATION:'Machine ajoutée',MODIFICATION:'Fiche modifiée',TRANSFERT:'Transfert'})[h.action]||h.action,x:h.detail||'',u:h.user||''});});
  /* interventions + pieces */
  var parts={}, nT=0, hours=0, partsCost=0, partsSale=0, partLines=0, partQty=0, open=0, last=null;
  ivs.forEach(function(x){var iv=x.iv, d=iv.dateFin&&iv.statut==='terminee'?iv.dateFin:iv.date, tl=SV().typeLabel(iv);
    ev.push({k:'intervention',d:iv.date,t:tl,x:[iv.travaux||iv.demande||'',iv.technicien?'Technicien : '+iv.technicien:'',iv.duree?String(iv.duree).replace('.',',')+' h':'',(SV().midsOf&&SV().midsOf(iv).length>1)?'intervention sur '+SV().midsOf(iv).length+' machines':'',SV().isForfait&&SV().isForfait(iv)?'forfait devis '+(iv.devis.ref||''):''].filter(Boolean).join(' · '),st:iv.statut,ivId:iv.id,cid:x.cid,client:x.client,otherClient:x.cid!==String(c[F('id')])});
    if(iv.statut==='terminee'){nT++; hours+=Number(iv.duree)||0; if(!last||d>last.d) last={d:d,t:tl};}
    if(iv.statut==='planifiee'||iv.statut==='en_cours') open++;
    var ids=SV().midsOf?SV().midsOf(iv):[iv.machineId];
    if(iv.statut==='terminee') (iv.pieces||[]).forEach(function(l){ /* pieces changees : interventions terminees seulement */ if(isMO(l)) return;
      if(ids.length>1&&(ids.indexOf(l.machineId)>=0?l.machineId:ids[0])!==mid) return; /* V4.6.9S : piece affectee a une autre machine de l'intervention */ var calc=LN()?LN().calcLine(l):{total:0,cout:null};
      partLines++; partQty+=Number(l.quantite)||0; partsSale+=calc.total||0; if(calc.cout!=null) partsCost+=calc.cout;
      ev.push({k:'piece',d:d,t:(l.reference?l.reference+' — ':'')+(l.designation||'Pièce'),x:'Quantité '+String(l.quantite).replace('.',',')+' · intervention '+tl,ivId:iv.id,cid:x.cid});
      var key=String(l.reference||l.designation||'?').toUpperCase(); var p=parts[key]||(parts[key]={ref:l.reference||'',des:l.designation||'',qty:0,times:0,last:''}); p.qty+=Number(l.quantite)||0; p.times++; if(d>p.last)p.last=d;});
  });
  /* factures liees */
  var billed=0, inv=[];
  clients().forEach(function(cl){(Array.isArray(cl.Factures)?cl.Factures:[]).forEach(function(f){var o=f.interventionOrigine; if(o&&(o.machineId===mid||(Array.isArray(o.machineIds)&&o.machineIds.indexOf(mid)>=0))){inv.push(f); billed+=Number(f.amount)||0; ev.push({k:'facture',d:f.date,t:'Facture '+(f.number||''),x:money(Number(f.amount))+' HT · '+(f.status||'')+(o.typeIntervention?' · '+o.typeIntervention:'')+(Array.isArray(o.machineIds)&&o.machineIds.length>1?' · facture commune à '+o.machineIds.length+' machines':''),fid:f.id,cid:String(cl[F('id')])});}});});
  var RANK={facture:0,piece:1,intervention:2,transfert:3,modif:4,install:5}; /* meme jour : l'installation en dernier (point de depart) */
  ev.sort(function(a,b){var x=(b.d||'')+(b.ts||''), y=(a.d||'')+(a.ts||''); if((a.d||'')!==(b.d||'')) return x<y?-1:x>y?1:0; return (RANK[a.k]-RANK[b.k])||(x<y?-1:x>y?1:0);});
  var top=Object.keys(parts).map(function(k){return parts[k];}).sort(function(a,b){return b.times-a.times||b.qty-a.qty;}).slice(0,5);
  var days=last?Math.round((Date.parse(today())-Date.parse(last.d))/864e5):null;
  return {m:m,c:c,ev:ev,ivs:ivs,kpi:{interventions:ivs.filter(function(x){return x.iv.statut!=='annulee';}).length,terminees:nT,open:open,last:last,days:days,hours:Math.round(hours*100)/100,partLines:partLines,partQty:Math.round(partQty*1000)/1000,partsCost:Math.round(partsCost*100)/100,partsSale:Math.round(partsSale*100)/100,billed:Math.round(billed*100)/100,invoices:inv.length},top:top};
}

/* ---------------------------------------------------------------
   2) FICHE MACHINE : section « Historique complet »
   --------------------------------------------------------------- */
var KINDS=[['all','Tout'],['intervention','Interventions'],['piece','Pièces'],['facture','Factures'],['modif','Modifications']];
var filter='all';
function ico(k){return {install:'⚙',intervention:'🔧',piece:'🔩',facture:'€',modif:'✎',transfert:'⇄'}[k]||'•';}
function sectionHtml(mid){
  var h=compute(mid); if(!h) return '';
  var K=h.kpi, internal=can('billing','view')||!window.CRM_USER;
  var kpi=[['Interventions',K.interventions,K.open?K.open+' à faire':(K.terminees+' terminée(s)')],['Dernière intervention',K.last?frDate(K.last.d):'—',K.last?(K.days===0?'aujourd’hui':K.days>0?'il y a '+K.days+' j':'à venir')+' · '+K.last.t:'aucune terminée'],['Temps passé',String(K.hours).replace('.',',')+' h','interventions terminées'],['Pièces changées',K.partQty?String(K.partQty).replace('.',','):'0',K.partLines+' ligne(s)']]
    .concat(internal?[['Coût des pièces',money(K.partsCost),'interne (prix d’achat)'],['Montant facturé',money(K.billed),K.invoices+' facture(s)']]:[]);
  var list=h.ev.filter(function(e){return filter==='all'||e.k===filter||(filter==='modif'&&(e.k==='transfert'||e.k==='install'));});
  return '<section class="phHist" data-ph-mid="'+esc(mid)+'"><div class="phHead"><h3>Historique complet de la machine</h3><div class="phBtns">'+(can('machines','export')?'<button type="button" class="phBtn" data-ph-pdf="std" title="Historique sans les coûts internes">PDF</button><button type="button" class="phBtn" data-ph-pdf="int" title="Historique avec le coût des pièces">PDF interne</button>':'')+'</div></div>'
    +'<div class="phKpis">'+kpi.map(function(k){return '<div class="phKpi"><span>'+esc(k[0])+'</span><b>'+esc(String(k[1]))+'</b><small>'+esc(k[2])+'</small></div>';}).join('')+'</div>'
    +(h.top.length?'<div class="phTop"><h4>Pièces les plus remplacées</h4><ol>'+h.top.map(function(p){return '<li><b>'+esc(p.ref||'—')+'</b> '+esc(p.des)+' <span class="phMuted">· '+p.times+' fois, quantité '+String(p.qty).replace('.',',')+', dernière le '+esc(frDate(p.last))+'</span></li>';}).join('')+'</ol></div>':'')
    +'<div class="phFilters" role="group" aria-label="Filtrer l’historique">'+KINDS.map(function(k){var n=k[0]==='all'?h.ev.length:h.ev.filter(function(e){return e.k===k[0]||(k[0]==='modif'&&(e.k==='transfert'||e.k==='install'));}).length;return '<button type="button" class="phChip'+(filter===k[0]?' on':'')+'" data-ph-filter="'+k[0]+'" aria-pressed="'+(filter===k[0])+'">'+esc(k[1])+' <span>'+n+'</span></button>';}).join('')+'</div>'
    +(list.length?'<ol class="phTimeline">'+list.map(function(e){var open=e.ivId?' data-ph-iv="'+esc(e.ivId)+'" data-ph-cid="'+esc(e.cid)+'"':e.fid?' data-ph-fid="'+esc(e.fid)+'" data-ph-cid="'+esc(e.cid)+'"':'';
      return '<li class="phEv ph-'+e.k+'"><span class="phIco" aria-hidden="true">'+ico(e.k)+'</span><div class="phEvBody">'+(open?'<button type="button" class="phOpen"'+open+'>':'<div>')+'<time>'+esc(e.yearOnly?String(e.d).slice(0,4):frDate(e.d))+'</time> <b>'+esc(e.t)+'</b>'+(e.st&&SV()?' <span class="svSt svSt-'+esc(e.st)+'">'+esc(SV().STATUTS.find(function(s){return s[0]===e.st;})[1])+'</span>':'')+(e.otherClient?' <span class="phMuted">· chez '+esc(e.client)+'</span>':'')+(e.x?'<span class="phX">'+esc(e.x)+'</span>':'')+(e.u?'<span class="phX">par '+esc(e.u)+'</span>':'')+(open?'</button>':'</div>')+'</div></li>';}).join('')+'</ol>':'<p class="phMuted">Aucun élément pour ce filtre.</p>')
    +'</section>';
}
function decorate(){
  var body=$('mchBody'), sub=$('mchSub'); if(!body||!sub||!MM()) return;
  if(!body.querySelector('.mchHist')) return;
  var idEl=sub.querySelector('.mchId'); if(!idEl) return; var mid=idEl.textContent.trim();
  var old=body.querySelector('.phHist'); if(old&&old.getAttribute('data-ph-mid')===mid){ /* ordre : apres la section SAV */ var sv=body.querySelector('.svmMach'); if(sv&&sv.nextSibling!==old) sv.after(old); return; }
  if(old) old.remove();
  var d=document.createElement('div'); d.innerHTML=sectionHtml(mid); var el=d.firstChild; if(!el) return;
  var sv2=body.querySelector('.svmMach'); if(sv2) sv2.after(el); else body.insertBefore(el,body.querySelector('.mchHist'));
  body.querySelector('.mchHist').hidden=true; /* l'ancien journal est repris dans la chronologie (Modifications) */
}
function rerender(){var s=document.querySelector('#mchBody .phHist'); if(!s) return; var mid=s.getAttribute('data-ph-mid'); var d=document.createElement('div'); d.innerHTML=sectionHtml(mid); s.replaceWith(d.firstChild);}
(function(){var b=$('mchBody'); if(b) new MutationObserver(function(){try{decorate();}catch(e){console.warn('[HISTORIQUE]',e);}}).observe(b,{childList:true});})();
document.addEventListener('click',function(e){
  var t=e.target.closest&&e.target.closest('[data-ph-filter],[data-ph-iv],[data-ph-fid],[data-ph-pdf]'); if(!t) return;
  if(t.hasAttribute('data-ph-filter')){filter=t.getAttribute('data-ph-filter'); rerender(); var nb=document.querySelector('#mchBody .phHist [data-ph-filter="'+filter+'"]'); if(nb) try{nb.focus({preventScroll:true});}catch(x){globalThis.__mgtC&&globalThis.__mgtC(235,x)} return;}
  if(t.hasAttribute('data-ph-pdf')){var s=t.closest('.phHist'); pdf(s.getAttribute('data-ph-mid'),t.getAttribute('data-ph-pdf')==='int'?'interne':'std'); return;}
  var mid=(t.closest('.phHist')||{getAttribute:function(){return '';}}).getAttribute('data-ph-mid'), owner=MM().findAnywhere(mid);
  if(t.hasAttribute('data-ph-iv')&&SV()){var mc=$('mchModal'); if(mc){mc.hidden=true;document.body.classList.remove('mchOpen');} SV().openFiche(t.getAttribute('data-ph-cid'),t.getAttribute('data-ph-iv'),owner?{cid:String(owner.c[F('id')]),mid:mid}:null); return;}
  if(t.hasAttribute('data-ph-fid')){var cid=t.getAttribute('data-ph-cid'), fid=t.getAttribute('data-ph-fid'); var mc2=$('mchModal'); if(mc2){mc2.hidden=true;document.body.classList.remove('mchOpen');} try{openModule('billing');}catch(x){globalThis.__mgtC&&globalThis.__mgtC(236,x)} setTimeout(function(){try{if(typeof window.editBillingInvoice==='function') window.editBillingInvoice(cid,fid);}catch(x){globalThis.__mgtC&&globalThis.__mgtC(237,x)}},150); return;}
},true);
/* le filtre revient a « Tout » a chaque nouvelle machine */
(function(){var base=MM()&&MM().openFiche; if(!base) return; MM().openFiche=function(){filter='all'; return base.apply(this,arguments);};})();

/* ---------------------------------------------------------------
   3) PDF DE L'HISTORIQUE (standard : sans couts ; interne : avec cout des pieces)
   --------------------------------------------------------------- */
function clean(t){return String(t==null?'':t).replace(/[   ]/g,' ').replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/…/g,'...').replace(/[⚙🔧🔩✎⇄]/g,'');}
function safe(s){return String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^A-Za-z0-9._-]+/g,'_').replace(/^_+|_+$/g,'').slice(0,40)||'machine';}
function logo(){var i=document.querySelector('header .logoBox img, .logoBox img');return i&&/^data:image\/(png|jpe?g)/.test(i.getAttribute('src')||'')?{src:i.getAttribute('src'),w:i.naturalWidth||1,h:i.naturalHeight||1}:null;}
function pdf(mid,kind,opts){
  opts=opts||{}; if(!can('machines','export')){MGT_DLG.informer('Droit insuffisant : vous ne pouvez pas exporter dans « Parc machines ».');return null;}
  var h=compute(mid); if(!h){say('Machine introuvable.');return null;}
  var J=window.jspdf&&window.jspdf.jsPDF; if(!J){MGT_DLG.informer('Moteur PDF indisponible.');return null;}
  try{
  var internal=kind==='interne', m=h.m, c=h.c, K=h.kpi, doc=new J({orientation:'portrait',unit:'mm',format:'a4'}), W=210, H=297, L=12, R=W-12, y=12, lg=logo();
  doc.setProperties({title:clean((internal?'DOCUMENT INTERNE - ':'')+'Historique machine '+(m.commercial||'')+' '+(m.serial||'')),author:'MGT SARL',creator:'CRM MGT '+VERSION});
  if(lg){var hh=13,ww=Math.min(46,hh*lg.w/lg.h);try{doc.addImage(lg.src,lg.src.indexOf('image/png')>0?'PNG':'JPEG',L,y,ww,hh);}catch(e){globalThis.__mgtC&&globalThis.__mgtC(238,e)}} else {doc.setFont('helvetica','bold');doc.setFontSize(15);doc.text('MGT SARL',L,y+8);}
  doc.setFont('helvetica','bold');doc.setFontSize(15);doc.setTextColor(17,17,17);doc.text('HISTORIQUE DE LA MACHINE',R,y+6,{align:'right'});doc.setFont('helvetica','normal');doc.setFontSize(9.5);doc.text(clean('Édité le '+frDate(today())),R,y+12,{align:'right'}); y+=18;
  if(internal){doc.setFillColor(253,236,238);doc.setDrawColor(180,35,58);doc.rect(L,y,R-L,8,'FD');doc.setTextColor(180,35,58);doc.setFont('helvetica','bold');doc.setFontSize(9.5);doc.text("DOCUMENT INTERNE - contient le coût des pièces - NE PAS REMETTRE AU CLIENT",W/2,y+5.3,{align:'center'});doc.setTextColor(17,17,17);y+=11;}
  var colW=(R-L-6)/2, sty={font:'helvetica',fontSize:8.8,cellPadding:{top:0.9,bottom:0.9,left:2,right:2},textColor:[17,17,17],lineWidth:0};
  var blk=function(t,rows,x){doc.autoTable({startY:y,margin:{left:x,right:W-x-colW},tableWidth:colW,theme:'plain',head:[[{content:t,colSpan:2}]],body:rows.filter(function(r){return r[1];}).map(function(r){return [clean(r[0]),clean(r[1])];}),styles:sty,headStyles:{fillColor:[236,239,243],textColor:[17,17,17],fontStyle:'bold',fontSize:9},columnStyles:{0:{cellWidth:30,textColor:[85,93,105]},1:{fontStyle:'bold'}}});return doc.lastAutoTable.finalY;};
  var y1=blk('Machine',[['Désignation',m.commercial||''],['Marque / modèle',[m.marque,m.model].filter(Boolean).join(' · ')],['N° de série',m.serial||''],['Installation',m.dateInstall?frDate(m.dateInstall):(m.year||'')],['Statut',MM().statutLabel(m.statut||'service')],['Identifiant',m.id||'']],L);
  var y2=blk('Client',[['Société',c[F('name')]||''],['Ville',[c[F('city')],c[F('region')]].filter(Boolean).join(' — ')],['Emplacement',m.emplacement||''],['Fin de garantie',m.garantieFin?frDate(m.garantieFin):'']],L+colW+6);
  y=Math.max(y1,y2)+4;
  var kr=[['Interventions',String(K.interventions)+(K.open?' (dont '+K.open+' à faire)':'')],['Dernière intervention',K.last?frDate(K.last.d)+' — '+K.last.t:'—'],['Temps passé',String(K.hours).replace('.',',')+' h'],['Pièces changées',String(K.partQty).replace('.',',')+' ('+K.partLines+' ligne(s))'],['Montant facturé',n2(K.billed)+' € HT ('+K.invoices+' facture(s))']];
  if(internal) kr.push(['Coût des pièces (prix d’achat)'.replace('’',"'"),n2(K.partsCost)+' €']);
  doc.autoTable({startY:y,margin:{left:L,right:W-R},theme:'grid',head:[[{content:'Indicateurs',colSpan:2}]],body:kr.map(function(r){return [clean(r[0]),clean(r[1])];}),styles:{font:'helvetica',fontSize:9,cellPadding:1.6,lineColor:[200,205,212],lineWidth:0.1,textColor:[17,17,17]},headStyles:{fillColor:[236,239,243],textColor:[17,17,17],fontStyle:'bold'},columnStyles:{0:{cellWidth:60,textColor:[85,93,105]},1:{fontStyle:'bold'}}});
  y=doc.lastAutoTable.finalY+4;
  if(h.top.length){doc.autoTable({startY:y,margin:{left:L,right:W-R},theme:'grid',head:[[{content:'Pièces les plus remplacées',colSpan:5}],['Référence','Désignation','Fois','Quantité','Dernière']],body:h.top.map(function(p){return [clean(p.ref||'—'),clean(p.des),String(p.times),String(p.qty).replace('.',','),frDate(p.last)];}),styles:{font:'helvetica',fontSize:8.8,cellPadding:1.4,lineColor:[200,205,212],lineWidth:0.1,textColor:[17,17,17]},headStyles:{fillColor:[36,48,64],textColor:[255,255,255],fontStyle:'bold'},columnStyles:{0:{cellWidth:28},2:{cellWidth:14,halign:'right'},3:{cellWidth:20,halign:'right'},4:{cellWidth:24}}}); y=doc.lastAutoTable.finalY+4;}
  var lab={install:'Installation',intervention:'Intervention',piece:'Pièce changée',facture:'Facture',modif:'Modification',transfert:'Transfert'};
  doc.autoTable({startY:y,margin:{left:L,right:W-R,bottom:16},theme:'grid',showHead:'everyPage',head:[[{content:'Chronologie (du plus récent au plus ancien)',colSpan:4}],['Date','Type','Événement','Détail']],
    body:h.ev.map(function(e){var x=e.x||''; if(!internal&&e.k==='facture') x=x; return [e.yearOnly?String(e.d).slice(0,4):frDate(e.d),clean(lab[e.k]||''),clean(e.t+(e.otherClient?' (chez '+e.client+')':'')),clean(x)];}),
    styles:{font:'helvetica',fontSize:8.2,cellPadding:1.4,lineColor:[200,205,212],lineWidth:0.1,textColor:[17,17,17],overflow:'linebreak'},headStyles:{fillColor:[36,48,64],textColor:[255,255,255],fontStyle:'bold'},columnStyles:{0:{cellWidth:20},1:{cellWidth:26},2:{cellWidth:56}}});
  var n=doc.internal.getNumberOfPages(); for(var i=1;i<=n;i++){doc.setPage(i);doc.setFont('helvetica','normal');doc.setFontSize(7.5);doc.setTextColor(90,90,90);doc.text(clean('MGT SARL - Historique '+(m.commercial||'')+(m.serial?' n° '+m.serial:'')+(internal?' - DOCUMENT INTERNE':'')),L,H-7);doc.text('Page '+i+' / '+n,R,H-7,{align:'right'});doc.setTextColor(17,17,17);}
  if(opts.returnDoc) return doc;
  var name=(internal?'INTERNE_':'')+'Historique_machine_'+safe(m.commercial)+'_'+safe(m.serial||m.id)+'.pdf'; doc.save(name); say('Historique exporté en PDF.'); return name;
  }catch(e){console.error('[HISTORIQUE] PDF',e);MGT_DLG.informer('PDF impossible : '+e.message);return null;}
}

/* ---------------------------------------------------------------
   4) FICHE CLIENT : section « Parc et SAV »
   --------------------------------------------------------------- */
function clientSection(c){
  if(!MM()) return '';
  var cid=String(c[F('id')]), ms=MM().withIds(c).filter(function(m){return m&&(m.commercial||m.model||m.serial||m.year);});
  var ivs=SV()?SV().all().filter(function(x){return x.cid===cid;}):[];
  var open=ivs.filter(function(x){return x.iv.statut==='planifiee'||x.iv.statut==='en_cours';}), lateN=ivs.filter(function(x){return SV().isLate(x.iv);}).length;
  var rows=ms.map(function(m){var h=SV()?SV().forMachine(m.id):[]; var done=h.filter(function(x){return x.iv.statut==='terminee';}).sort(function(a,b){return (b.iv.dateFin||b.iv.date||'')<(a.iv.dateFin||a.iv.date||'')?-1:1;});
    return '<tr><td><button type="button" class="pcsLink" data-pcs-mach="'+esc(m.id)+'" data-pcs-cid="'+esc(cid)+'">'+esc(m.commercial||m.model||'Machine')+'</button></td><td class="pcsMono" data-l="N° de série">'+esc(m.serial||'—')+'</td><td data-l="Année">'+esc(m.year||'—')+'</td><td data-l="Statut">'+esc(MM().statutLabel(m.statut||'service'))+'</td><td class="n" data-l="Interventions">'+h.filter(function(x){return x.iv.statut!=='annulee';}).length+'</td><td data-l="Dernière">'+(done[0]?esc(frDate(done[0].iv.dateFin||done[0].iv.date))+' · '+esc(SV().typeLabel(done[0].iv)):'—')+'</td></tr>';}).join('');
  var lastIv=ivs.slice().sort(function(a,b){return (b.iv.date||'')<(a.iv.date||'')?-1:1;}).slice(0,5);
  return '<div class="field pcsSection" data-pcs-cid="'+esc(cid)+'"><label>Parc et SAV</label><div class="pcsBox">'
    +'<div class="pcsKpis"><span><b>'+ms.length+'</b> machine(s)</span><span><b>'+ivs.filter(function(x){return x.iv.statut!=='annulee';}).length+'</b> intervention(s)</span><span class="'+(open.length?'pcsWarn':'')+'"><b>'+open.length+'</b> à faire</span>'+(lateN?'<span class="pcsBad"><b>'+lateN+'</b> en retard</span>':'')+'</div>'
    +(ms.length?'<div class="pcsTW"><table class="pcsT"><thead><tr><th>Machine</th><th>N° de série</th><th>Année</th><th>Statut</th><th class="n">Interv.</th><th>Dernière intervention</th></tr></thead><tbody>'+rows+'</tbody></table></div>':'<p class="pcsMuted">Aucune machine enregistrée.</p>')
    +(lastIv.length?'<div class="pcsLast"><b>Dernières interventions</b><ul>'+lastIv.map(function(x){return '<li><button type="button" class="pcsLink" data-pcs-iv="'+esc(x.iv.id)+'" data-pcs-cid="'+esc(cid)+'">'+esc(frDate(x.iv.date))+' · '+esc(SV().typeLabel(x.iv))+' · '+esc(x.mlabel)+'</button> <span class="svSt svSt-'+esc(x.iv.statut)+'">'+esc(SV().STATUTS.find(function(s){return s[0]===x.iv.statut;})[1])+'</span></li>';}).join('')+'</ul></div>':'')
    +'</div></div>';
}
function decorateClient(){
  var det=$('detail'); if(!det) return; var s=null; try{s=state&&state.selected;}catch(e){globalThis.__mgtC&&globalThis.__mgtC(239,e)} if(!s) return;
  try{ if(state.edit) return; }catch(e){globalThis.__mgtC&&globalThis.__mgtC(240,e)}
  if(!can('machines','view')&&!can('sav','view')) return;
  var c=clients().find(function(x){return String(x[F('id')])===String(s[F('id')]);})||s;
  var old=det.querySelector('.pcsSection'); if(old&&old.getAttribute('data-pcs-cid')===String(c[F('id')])) return; if(old) old.remove();
  var d=document.createElement('div'); d.innerHTML=clientSection(c); var el=d.firstChild; if(!el) return;
  /* juste avant le bloc « Machines installees » (ou en fin de fiche) */
  var anchor=[].slice.call(det.querySelectorAll('.field > label')).find(function(l){return /Machines install/i.test(l.textContent);});
  if(anchor) anchor.parentNode.parentNode.insertBefore(el,anchor.parentNode); else det.appendChild(el);
}
(function(){var det=$('detail'); if(det) new MutationObserver(function(){try{decorateClient();}catch(e){console.warn('[PARC ET SAV]',e);}}).observe(det,{childList:true});})();
document.addEventListener('click',function(e){
  var b=e.target.closest&&e.target.closest('[data-pcs-mach],[data-pcs-iv]'); if(!b) return; e.preventDefault();
  var cid=b.getAttribute('data-pcs-cid');
  if(b.hasAttribute('data-pcs-mach')&&MM()){MM().openFiche(cid,b.getAttribute('data-pcs-mach'));return;}
  if(b.hasAttribute('data-pcs-iv')&&SV()){SV().openFiche(cid,b.getAttribute('data-pcs-iv'));return;}
},true);

window.MGT_HIST={version:VERSION,compute:compute,pdf:pdf,sectionHtml:sectionHtml,clientSection:clientSection,setFilter:function(f){filter=f;rerender();}};
})();
