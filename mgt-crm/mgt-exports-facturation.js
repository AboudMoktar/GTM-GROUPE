/* =====================================================================
   MGT CRM V4.6.8L — IMPRESSION, PDF ET EXCEL (Situation de paiement / Registre)
   - Donnees : exactement celles affichees (MGT_SITUATION.compute / MGT_REGISTER.compute),
     donc filtres actifs respectes ; le registre exporte TOUTES les factures filtrees
     (pas seulement les 200 premieres affichees).
   - Documents INTERNES (benefices et marges) : mention « Document interne » et noms de
     fichiers distincts ; jamais melanges avec les documents client.
   - PDF : jsPDF 2.5.1 + jspdf-autotable 3.8.2 (MIT) integres au fichier (hors ligne),
     A4 paysage, en-tetes repetes, totaux en fin de tableau, « Page X / Y ».
   - Excel : vrai fichier .xlsx genere sans bibliotheque (zip « stocke » + SpreadsheetML),
     montants numeriques, en-tete fige, mise en page A4 paysage, titres repetes a l'impression.
   - Impression : document A4 paysage ouvert puis impression lancee.
   - Droit requis : billing / exporter.
   ===================================================================== */
(function(){
'use strict';
function $(id){return document.getElementById(id);}
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(m){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m];});}
function can(a){try{return typeof window.CRM_CAN!=='function'||window.CRM_CAN('billing',a);}catch(e){return true;}}
function who(){try{return (typeof syncUser==='function'&&syncUser())||'';}catch(e){return '';}}
function num2(n){return Number(n||0).toLocaleString('fr-FR',{minimumFractionDigits:2,maximumFractionDigits:2}).replace(/[  ]/g,' ');}
function pct(n){return n==null?'—':(Math.round(n*10)/10).toLocaleString('fr-FR')+' %';}
function frDate(s){s=String(s||'');return /^\d{4}-\d{2}-\d{2}/.test(s)?s.slice(8,10)+'/'+s.slice(5,7)+'/'+s.slice(0,4):(s||'');}
function stamp(){var d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function nowFr(){var d=new Date();return d.toLocaleDateString('fr-FR')+' à '+d.toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'});}
var MONTHS=['Janv','Févr','Mars','Avril','Mai','Juin','Juil','Août','Sept','Oct','Nov','Déc'];
var TYPES={MACHINE:'Machines',PIECE:'Pièces',INTERVENTION:'Services',COMMISSION:'Commission',FORMATION:'Formation',AUTRE:'Autre'};

/* ---------- contexte commun : filtres, logo ---------- */
function context(){
  var y=($('billingYear')||{}).value||'2026', cs=$('billingClient'), q=(($('billingSearch')||{}).value||'').trim();
  var cl=cs&&cs.value?(cs.options[cs.selectedIndex]||{}).text:'';
  var f=['Période : '+(y==='all'?'toutes les années':y), 'Client : '+(cl||'tous')]; if(q) f.push('Recherche : « '+q+' »');
  return {year:y,yearLabel:y==='all'?'toutes-annees':y,filters:f,generated:nowFr(),user:who()};
}
function logo(){var i=document.querySelector('header .logoBox img, .logoBox img');return i&&/^data:image\/(png|jpe?g)/.test(i.getAttribute('src')||'')?{src:i.getAttribute('src'),w:i.naturalWidth||1,h:i.naturalHeight||1}:null;}

/* ---------- modeles de document ---------- */
function situationModel(){
  if(!window.MGT_SITUATION) throw new Error('Situation indisponible');
  var d=MGT_SITUATION.compute(), T=d.T, cx=context();
  var cols=[{h:'Client',w:34,align:'left'}].concat(MONTHS.map(function(m){return {h:m,w:15,align:'right',num:true};})).concat([{h:'Total facturé',w:19,align:'right',num:true},{h:'Solde restant',w:19,align:'right',num:true},{h:'Bénéfice',w:18,align:'right',num:true},{h:'Taux',w:11,align:'right',pct:true}]);
  var benef=function(b){return b.ok?{v:b.marge,t:num2(b.marge)+((b.inc||b.na)?' *':''),neg:b.marge<0}:{v:null,t:(b.inc||b.na)?'n.c.':'—'};};
  var taux=function(b){return b.ok&&b.ca?{v:b.marge/b.ca,t:pct(b.marge/b.ca*100)}:{v:null,t:'—'};};
  var rows=d.rows.map(function(r){
    return [{t:r.name}].concat(r.months.map(function(m){return m.total?{v:m.total,t:num2(m.total),hl:m.unpaid}:{v:null,t:'—'};}))
      .concat([{v:r.billed,t:num2(r.billed),b:true},{v:r.solde,t:num2(r.solde),due:r.solde>0.0005,b:true},benef(r.benef),taux(r.benef)]);
  });
  var foot=[
    [{t:'TOTAL MOIS',b:true}].concat(T.months.map(function(m){return m.total?{v:m.total,t:num2(m.total),b:true}:{v:null,t:'—'};})).concat([{v:T.billed,t:num2(T.billed),b:true},{v:T.solde,t:num2(T.solde),b:true,due:T.solde>0.0005},Object.assign(benef(T.benef),{b:true}),taux(T.benef)]),
    [{t:'BÉNÉFICE MOIS',b:true}].concat(T.months.map(function(m){return m.ok?{v:m.marge,t:num2(m.marge)+(m.partial?' *':''),b:true,neg:m.marge<0}:{v:null,t:m.total?'n.c.':'—'};})).concat([{t:''},{t:''},{t:''},{t:''}])
  ];
  return {key:'situation',title:'Situation de paiement clients',file:'INTERNE_Situation_paiement_'+cx.yearLabel+'_'+stamp(),cx:cx,cols:cols,rows:rows,foot:foot,
    summary:['Total facturé : '+num2(T.billed)+' €','Encaissé : '+num2(T.paid)+' €','Solde restant : '+num2(T.solde)+' €','Bénéfice calculable : '+(T.benef.ok?num2(T.benef.marge)+' € ('+pct(T.benef.ca?T.benef.marge/T.benef.ca*100:null)+')':'non calculable'),d.rows.length+' client(s)'],
    notes:'Montants HT en euros. Mois surlignés : au moins une facture impayée. Solde restant = total facturé − montants payés. Bénéfice : factures à marge complète uniquement ; * = partiel ; n.c. = non calculable.'};
}
function registerModel(){
  if(!window.MGT_REGISTER) throw new Error('Registre indisponible');
  var d=MGT_REGISTER.compute(), T=d.T, cx=context();
  var cols=[{h:'N° facture',w:26,align:'left'},{h:'Date',w:20,align:'left'},{h:'Client',w:52,align:'left'},{h:'Type',w:22,align:'left'},{h:'Montant HT',w:24,align:'right',num:true},{h:'Payé',w:22,align:'right',num:true},{h:'Solde restant',w:24,align:'right',num:true},{h:'Bénéfice',w:24,align:'right',num:true},{h:'Taux',w:14,align:'right',pct:true},{h:'Situation',w:49,align:'left'}];
  var rows=d.list.map(function(x){var f=x.f,a=Number(f.amount||0),p=Number(f.paid||0),pr=x.pr;
    var ben=pr.etat==='ok'?{v:pr.marge,t:num2(pr.marge),neg:pr.marge<0}:pr.etat==='inc'?{v:null,t:'Incomplète ('+num2(pr.marge)+')'}:{v:null,t:'n.c.'};
    var al=MGT_REGISTER.statusAlert(f)?' — à vérifier (solde '+num2(a-p)+')':'';
    return [{t:f.number||''},{t:frDate(f.date),d:f.date},{t:x.name},{t:TYPES[String(f.type||'').toUpperCase()]||f.type||''},{v:a,t:num2(a)},{v:p,t:num2(p)},{v:a-p,t:num2(a-p),due:a-p>0.0005},ben,pr.etat==='ok'&&pr.ca?{v:pr.marge/pr.ca,t:pct(pr.taux)}:{v:null,t:'—'},{t:(f.status||'Impayée')+al,hl:!!al}];});
  var foot=[[{t:'TOTAL ('+T.n+' facture'+(T.n>1?'s':'')+')',b:true,span:4},{t:'',skip:true},{t:'',skip:true},{t:'',skip:true},{v:T.ht,t:num2(T.ht),b:true},{v:T.paid,t:num2(T.paid),b:true},{v:T.solde,t:num2(T.solde),b:true,due:T.solde>0.0005},T.ok?{v:T.marge,t:num2(T.marge),b:true,neg:T.marge<0}:{v:null,t:'n.c.'},T.ok&&T.ca?{v:T.marge/T.ca,t:pct(T.marge/T.ca*100),b:true}:{v:null,t:'—'},{t:T.ok+' complète(s) · '+T.inc+' incomplète(s) · '+T.na+' sans lignes'}]];
  return {key:'registre',title:'Registre détaillé des factures',file:'INTERNE_Registre_factures_'+cx.yearLabel+'_'+stamp(),cx:cx,cols:cols,rows:rows,foot:foot,
    summary:[T.n+' facture(s)','Montant HT : '+num2(T.ht)+' €','Payé : '+num2(T.paid)+' €','Solde : '+num2(T.solde)+' €','Bénéfice : '+(T.ok?num2(T.marge)+' € ('+pct(T.ca?T.marge/T.ca*100:null)+')':'non calculable')],
    notes:'Factures triées de la plus récente à la plus ancienne. Montants HT en euros. Bénéfice et taux : factures à marge complète (composant MGT_LINES) ; « Incomplète » = au moins une ligne sans prix d\'achat ; n.c. = facture sans lignes.'};
}

/* ---------- 1) impression (A4 paysage) ---------- */
function printDoc(m){
  var lg=logo();
  var th=m.cols.map(function(c){return '<th class="'+(c.align==='right'?'n':'')+'">'+esc(c.h)+'</th>';}).join('');
  var cell=function(c,i,tag){var col=m.cols[i]||{};return '<'+tag+' class="'+[col.align==='right'?'n':'',c.hl?'hl':'',c.due?'due':'',c.neg?'neg':'',c.b?'b':''].join(' ').trim()+'">'+esc(c.t)+'</'+tag+'>';};
  var body=m.rows.map(function(r){return '<tr>'+r.map(function(c,i){return cell(c,i,'td');}).join('')+'</tr>';}).join('');
  var foot=m.foot.map(function(r){return '<tr class="tot">'+r.map(function(c,i){if(c.skip)return '';var h=cell(c,i,'td');return c.span?h.replace('<td','<td colspan="'+c.span+'"'):h;}).join('')+'</tr>';}).join('');
  var html='<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>'+esc(m.file)+'</title><style>'
    +'@page{size:A4 landscape;margin:12mm 9mm 14mm}@page{@bottom-right{content:"Page " counter(page) " / " counter(pages);font:8pt Arial,sans-serif;color:#444}@bottom-left{content:"MGT SARL — '+esc(m.title)+' — document interne";font:8pt Arial,sans-serif;color:#444}}'
    +'body{font:8.5pt/1.3 Arial,"Segoe UI",sans-serif;color:#111;margin:0}.hd{display:flex;gap:14px;align-items:center;margin-bottom:6px}.hd img{height:34px}.hd h1{font-size:15pt;margin:0}.int{display:inline-block;margin-left:8px;padding:1px 6px;border:1px solid #b4233a;color:#b4233a;font-size:8pt;font-weight:700;border-radius:3px;vertical-align:middle}'
    +'.meta{font-size:8pt;color:#333;margin:2px 0 6px}.sum{font-size:8.5pt;margin:0 0 6px;font-weight:700}'
    +'table{width:100%;border-collapse:collapse;table-layout:auto}thead{display:table-header-group}tr{page-break-inside:avoid;break-inside:avoid}'
    +'th,td{border:1px solid #9aa3ad;padding:3px 4px;vertical-align:top}th{background:#e6e9ee;font-weight:700;font-size:8pt}.n{text-align:right;white-space:nowrap}'
    +'.hl{background:#fff3d6}.due{color:#0D4FA0;font-weight:700}.neg{color:#b4233a}.b{font-weight:700}tr.tot td{background:#eef1f4;font-weight:700}'
    +'.notes{font-size:7.5pt;color:#333;margin-top:6px}@media screen{body{margin:14px}.bar{margin-bottom:10px}.bar button{font:14px Arial;padding:8px 14px}}@media print{.bar{display:none}}'
    +'</style></head><body><div class="bar"><button onclick="window.print()">Imprimer</button> <span>Format A4 paysage · choisissez « Enregistrer au format PDF » pour obtenir un fichier.</span></div>'
    +'<div class="hd">'+(lg?'<img src="'+lg.src+'" alt="MGT SARL">':'<b>MGT SARL</b>')+'<div><h1>'+esc(m.title)+'<span class="int">DOCUMENT INTERNE</span></h1></div></div>'
    +'<div class="meta">Généré le '+esc(m.cx.generated)+(m.cx.user?' par '+esc(m.cx.user):'')+' · '+esc(m.cx.filters.join(' · '))+'</div>'
    +'<div class="sum">'+esc(m.summary.join('   ·   '))+'</div>'
    +'<table><thead><tr>'+th+'</tr></thead><tbody>'+body+foot+'</tbody></table><div class="notes">'+esc(m.notes)+'</div></body></html>';
  var w=window.open('','_blank'); if(!w){MGT_DLG.informer('Fenêtre bloquée par le navigateur : autorisez les fenêtres pour imprimer.');return null;}
  w.document.open(); w.document.write(html); w.document.close();
  setTimeout(function(){try{w.focus();w.print();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(167,e)}},400);
  return w;
}

/* ---------- 2) PDF (jsPDF + autotable) ---------- */
function pdfDoc(m,opts){
  opts=opts||{};
  var J=window.jspdf&&window.jspdf.jsPDF; if(!J) throw new Error('Moteur PDF indisponible');
  var doc=new J({orientation:'landscape',unit:'mm',format:'a4'}); if(typeof doc.autoTable!=='function') throw new Error('Extension de tableau PDF indisponible');
  var W=297, lg=logo(), clean=function(s){return String(s==null?'':s).replace(/[  ]/g,' ').replace(/[«»]/g,'"').replace(/[—–]/g,'-').replace(/…/g,'...');};
  var top=10;
  if(lg){var h=10,w=Math.min(40,h*lg.w/lg.h);try{doc.addImage(lg.src,lg.src.indexOf('image/png')>0?'PNG':'JPEG',9,top,w,h);}catch(e){globalThis.__mgtC&&globalThis.__mgtC(168,e)}}
  doc.setFont('helvetica','bold');doc.setFontSize(14);doc.text(clean(m.title),lg?55:9,top+5);
  doc.setFontSize(8);doc.setTextColor(180,35,58);doc.text('DOCUMENT INTERNE',lg?55:9,top+10);doc.setTextColor(0,0,0);
  doc.setFont('helvetica','normal');doc.setFontSize(8);doc.text(clean('Généré le '+m.cx.generated+(m.cx.user?' par '+m.cx.user:'')+' · '+m.cx.filters.join(' · ')),9,top+16);
  doc.setFont('helvetica','bold');doc.text(clean(m.summary.join('   ·   ')),9,top+21);
  var head=[m.cols.map(function(c){return clean(c.h);})];
  var body=m.rows.map(function(r){return r.map(function(c){return clean(c.t);});});
  var foot=m.foot.map(function(r){return r.filter(function(c){return !c.skip;}).map(function(c){return c.span?{content:clean(c.t),colSpan:c.span}:clean(c.t);});});
  var colStyles={}; var tw=m.cols.reduce(function(s,c){return s+c.w;},0), k=(W-18)/tw;
  m.cols.forEach(function(c,i){colStyles[i]={halign:c.align==='right'?'right':'left',cellWidth:c.w*k};});
  var marks={}; m.rows.forEach(function(r,ri){r.forEach(function(c,ci){if(c.hl||c.due||c.neg||c.b)marks[ri+'|'+ci]=c;});});
  doc.autoTable({head:head,body:body.concat(foot),startY:top+24,margin:{left:9,right:9,top:12,bottom:12},theme:'grid',showHead:'everyPage',
    styles:{font:'helvetica',fontSize:m.cols.length>12?6.6:7.6,cellPadding:1.2,lineColor:[154,163,173],lineWidth:0.1,textColor:[17,17,17],overflow:'linebreak'},
    headStyles:{fillColor:[230,233,238],textColor:[17,17,17],fontStyle:'bold',halign:'center'},columnStyles:colStyles,
    didParseCell:function(h){if(h.section!=='body')return;var ri=h.row.index,ci=h.column.index;
      if(ri>=m.rows.length){h.cell.styles.fontStyle='bold';h.cell.styles.fillColor=[238,241,244];var fc=m.foot[ri-m.rows.length][ci];if(fc&&fc.skip)return;if(fc&&fc.due)h.cell.styles.textColor=[163,50,10];if(fc&&fc.neg)h.cell.styles.textColor=[180,35,58];return;}
      var c=marks[ri+'|'+ci]; if(!c) return; if(c.hl)h.cell.styles.fillColor=[255,243,214]; if(c.due){h.cell.styles.textColor=[163,50,10];h.cell.styles.fontStyle='bold';} if(c.neg)h.cell.styles.textColor=[180,35,58]; if(c.b)h.cell.styles.fontStyle='bold';},
    didDrawPage:function(){var p=doc.internal.getNumberOfPages();doc.setFont('helvetica','normal');doc.setFontSize(7.5);doc.setTextColor(70,70,70);
      doc.text(clean('MGT SARL - '+m.title+' - document interne'),9,205);doc.text('Page '+p+' / {total}',W-9,205,{align:'right'});doc.setTextColor(0,0,0);}});
  var y=doc.lastAutoTable.finalY+5; if(y>195){doc.addPage();y=16;}
  doc.setFontSize(7.5);doc.setFont('helvetica','normal');doc.text(doc.splitTextToSize(clean(m.notes),W-18),9,y);
  if(typeof doc.putTotalPages==='function') doc.putTotalPages('{total}');
  if(opts.returnDoc) return doc;
  doc.save(m.file+'.pdf'); return doc;
}

/* ---------- 3) Excel .xlsx (sans bibliotheque) ---------- */
var CRC=(function(){var t=[];for(var n=0;n<256;n++){var c=n;for(var k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0;}return t;})();
function crc32(u){var c=0xFFFFFFFF;for(var i=0;i<u.length;i++)c=CRC[(c^u[i])&0xFF]^(c>>>8);return (c^0xFFFFFFFF)>>>0;}
function zip(files){ /* files: [{name, data:Uint8Array}] — methode « stocke » */
  var enc=new TextEncoder(), parts=[], central=[], off=0;
  var d=new Date(), dt=((d.getFullYear()-1980)<<9)|((d.getMonth()+1)<<5)|d.getDate(), tm=(d.getHours()<<11)|(d.getMinutes()<<5)|(d.getSeconds()>>1);
  files.forEach(function(f){var nm=enc.encode(f.name),crc=crc32(f.data),sz=f.data.length;
    var lh=new DataView(new ArrayBuffer(30));lh.setUint32(0,0x04034b50,true);lh.setUint16(4,20,true);lh.setUint16(6,0x0800,true);lh.setUint16(8,0,true);lh.setUint16(10,tm,true);lh.setUint16(12,dt,true);lh.setUint32(14,crc,true);lh.setUint32(18,sz,true);lh.setUint32(22,sz,true);lh.setUint16(26,nm.length,true);lh.setUint16(28,0,true);
    parts.push(new Uint8Array(lh.buffer),nm,f.data);
    var ch=new DataView(new ArrayBuffer(46));ch.setUint32(0,0x02014b50,true);ch.setUint16(4,20,true);ch.setUint16(6,20,true);ch.setUint16(8,0x0800,true);ch.setUint16(10,0,true);ch.setUint16(12,tm,true);ch.setUint16(14,dt,true);ch.setUint32(16,crc,true);ch.setUint32(20,sz,true);ch.setUint32(24,sz,true);ch.setUint16(28,nm.length,true);ch.setUint32(42,off,true);
    central.push(new Uint8Array(ch.buffer),nm); off+=30+nm.length+sz;});
  var cs=central.reduce(function(s,a){return s+a.length;},0), end=new DataView(new ArrayBuffer(22));
  end.setUint32(0,0x06054b50,true);end.setUint16(8,files.length,true);end.setUint16(10,files.length,true);end.setUint32(12,cs,true);end.setUint32(16,off,true);
  return new Blob(parts.concat(central,[new Uint8Array(end.buffer)]),{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
function xe(s){return String(s==null?'':s).replace(/[&<>"]/g,function(m){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[m];}).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'');}
function colL(i){var s='';i++;while(i>0){var m=(i-1)%26;s=String.fromCharCode(65+m)+s;i=Math.floor((i-1)/26);}return s;}
/* styles : 0 normal | 1 en-tete | 2 montant | 3 montant gras | 4 montant surligne (impaye) | 5 pourcentage | 6 texte gras | 7 titre | 8 montant rouge (solde) | 9 note */
var STYLES='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
 +'<numFmts count="2"><numFmt numFmtId="164" formatCode="#,##0.00"/><numFmt numFmtId="165" formatCode="0.0%"/></numFmts>'
 +'<fonts count="5"><font><sz val="10"/><name val="Arial"/></font><font><b/><sz val="10"/><name val="Arial"/></font><font><b/><sz val="14"/><name val="Arial"/></font><font><b/><sz val="10"/><color rgb="FFA3320A"/><name val="Arial"/></font><font><i/><sz val="9"/><color rgb="FF444444"/><name val="Arial"/></font></fonts>'
 +'<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE6E9EE"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFF3D6"/></patternFill></fill></fills>'
 +'<borders count="2"><border/><border><left style="thin"><color rgb="FF9AA3AD"/></left><right style="thin"><color rgb="FF9AA3AD"/></right><top style="thin"><color rgb="FF9AA3AD"/></top><bottom style="thin"><color rgb="FF9AA3AD"/></bottom></border></borders>'
 +'<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="10">'
 +'<xf xfId="0" fillId="0" numFmtId="0" fontId="0" borderId="1" applyBorder="1"/>'
 +'<xf xfId="0" numFmtId="0" fontId="1" fillId="2" borderId="1" applyFont="1" applyFill="1" applyBorder="1"><alignment wrapText="1" vertical="center"/></xf>'
 +'<xf xfId="0" fillId="0" numFmtId="164" fontId="0" borderId="1" applyNumberFormat="1" applyBorder="1"/>'
 +'<xf xfId="0" numFmtId="164" fontId="1" fillId="2" borderId="1" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>'
 +'<xf xfId="0" numFmtId="164" fontId="0" fillId="3" borderId="1" applyNumberFormat="1" applyFill="1" applyBorder="1"/>'
 +'<xf xfId="0" fillId="0" numFmtId="165" fontId="0" borderId="1" applyNumberFormat="1" applyBorder="1"/>'
 +'<xf xfId="0" numFmtId="0" fontId="1" fillId="2" borderId="1" applyFont="1" applyFill="1" applyBorder="1"/>'
 +'<xf xfId="0" borderId="0" fillId="0" numFmtId="0" fontId="2" applyFont="1"/>'
 +'<xf xfId="0" fillId="0" numFmtId="164" fontId="3" borderId="1" applyNumberFormat="1" applyFont="1" applyBorder="1"/>'
 +'<xf xfId="0" borderId="0" fillId="0" numFmtId="0" fontId="4" applyFont="1"/>'
 +'</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles><dxfs count="0"/><tableStyles count="0"/></styleSheet>';
function xlsxBlob(m){
  var rowsXml=[], r=0, pre=[];
  function row(cells,ht){r++;rowsXml.push('<row r="'+r+'"'+(ht?' ht="'+ht+'" customHeight="1"':'')+'>'+cells.map(function(c,i){
    var ref=colL(i)+r; if(c==null) return '';
    if(typeof c.v==='number'&&isFinite(c.v)) return '<c r="'+ref+'" s="'+(c.s!=null?c.s:2)+'"><v>'+c.v+'</v></c>';
    return '<c r="'+ref+'" s="'+(c.s||0)+'" t="inlineStr"><is><t xml:space="preserve">'+xe(c.t)+'</t></is></c>';}).join('')+'</row>');}
  row([{t:'MGT SARL — '+m.title+' — DOCUMENT INTERNE',s:7}],22);
  row([{t:'Généré le '+m.cx.generated+(m.cx.user?' par '+m.cx.user:''),s:9}]);
  row([{t:m.cx.filters.join(' · '),s:9}]);
  row([{t:m.summary.join('   ·   '),s:6}]);
  r++; /* ligne vide */
  var headRow=r+1;
  row(m.cols.map(function(c){return {t:c.h,s:1};}),28);
  m.rows.forEach(function(rw){row(rw.map(function(c,i){var col=m.cols[i];
    if(col.pct) return typeof c.v==='number'?{v:Math.round(c.v*10000)/10000,s:5}:{t:c.t,s:0};
    if(col.num&&typeof c.v==='number') return {v:Math.round(c.v*100)/100,s:c.hl?4:(c.due?8:(c.b?3:2))};
    if(c.d) return {t:c.t,s:0};
    return {t:c.t,s:c.b?6:0};}));});
  m.foot.forEach(function(rw){row(rw.map(function(c,i){var col=m.cols[i];
    if(col.pct) return typeof c.v==='number'?{v:Math.round(c.v*10000)/10000,s:5}:{t:c.t,s:6};
    if(col.num&&typeof c.v==='number') return {v:Math.round(c.v*100)/100,s:3};
    return {t:c.t,s:6};}));});
  r++; row([{t:m.notes,s:9}]);
  var last=colL(m.cols.length-1);
  var sheet='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
    +'<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="A1:'+last+r+'"/>'
    +'<sheetViews><sheetView workbookViewId="0"><pane xSplit="1" ySplit="'+headRow+'" topLeftCell="B'+(headRow+1)+'" activePane="bottomRight" state="frozen"/></sheetView></sheetViews>'
    +'<sheetFormatPr defaultRowHeight="15"/><cols>'+m.cols.map(function(c,i){return '<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+Math.max(8,Math.round(c.w*(m.key==='situation'?0.75:0.55)*10)/10+ (i===0?6:2))+'" customWidth="1"/>';}).join('')+'</cols>'
    +'<sheetData>'+rowsXml.join('')+'</sheetData>'
    +'<autoFilter ref="A'+headRow+':'+last+(headRow+m.rows.length)+'"/>'
    +'<pageMargins left="0.3" right="0.3" top="0.5" bottom="0.5" header="0.2" footer="0.2"/>'
    +'<pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/>'
    +'<headerFooter><oddFooter>&amp;L'+xe('MGT SARL — '+m.title+' — document interne')+'&amp;RPage &amp;P / &amp;N</oddFooter></headerFooter></worksheet>';
  var sheetName=m.key==='situation'?'Situation paiement':m.key==='parc'?'Parc machines':m.key==='sav'?'Interventions SAV':'Registre factures'; /* revise V4.6.9M, V4.6.9O */
  var wb='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="'+sheetName+'" sheetId="1" r:id="rId1"/></sheets>'
    +'<definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">\''+sheetName+'\'!$A$'+headRow+':$'+last+'$'+(headRow+m.rows.length)+'</definedName><definedName name="_xlnm.Print_Titles" localSheetId="0">\''+sheetName+'\'!$'+headRow+':$'+headRow+'</definedName></definedNames></workbook>';
  var enc=new TextEncoder(), F=function(n,s){return {name:n,data:enc.encode(s)};};
  return zip([
    F('[Content_Types].xml','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>'),
    F('_rels/.rels','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>'),
    F('docProps/core.xml','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>'+xe(m.title)+'</dc:title><dc:creator>'+xe(m.cx.user||'CRM MGT SARL')+'</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">'+new Date().toISOString().slice(0,19)+'Z</dcterms:created></cp:coreProperties>'),
    F('xl/workbook.xml',wb),
    F('xl/_rels/workbook.xml.rels','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'),
    F('xl/styles.xml',STYLES),
    F('xl/worksheets/sheet1.xml',sheet)
  ]);
}
function download(blob,name){var u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;document.body.appendChild(a);a.click();setTimeout(function(){URL.revokeObjectURL(u);a.remove();},1500);}

/* ---------- boutons ---------- */
function lu(p){return '<svg class="exI" viewBox="0 0 24 24" aria-hidden="true" focusable="false">'+p+'</svg>';}
var IC={print:lu('<path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6"/><rect x="6" y="14" width="12" height="8" rx="1"/>'),
  pdf:lu('<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>'),
  xls:lu('<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M3 9h18"/><path d="M3 15h18"/><path d="M9 9v12"/><path d="M15 9v12"/>')};
function bar(key){
  var d=document.createElement('div'); d.className='exBar'; d.setAttribute('data-ex-view',key); d.setAttribute('role','group'); d.setAttribute('aria-label','Imprimer ou exporter');
  d.innerHTML='<button type="button" class="exBtn" data-ex="print" title="Imprimer (A4 paysage)">'+IC.print+'<span>Imprimer</span></button>'
    +'<button type="button" class="exBtn" data-ex="pdf" title="Exporter en PDF (A4 paysage)">'+IC.pdf+'<span>PDF</span></button>'
    +'<button type="button" class="exBtn" data-ex="xlsx" title="Exporter en Excel (.xlsx)">'+IC.xls+'<span>Excel</span></button>';
  return d;
}
function install(viewId,key){
  var v=$(viewId); if(!v) return; var h=v.querySelector('h3'); var hostRow=h?h.parentNode.parentNode:v;
  var b=bar(key); var sw=hostRow.querySelector('.bnSwitch'); if(sw) hostRow.insertBefore(b,sw); else hostRow.appendChild(b);
}
install('billingSituationView','situation'); install('billingRegisterView','registre');
function applyRights(){document.querySelectorAll('.exBar').forEach(function(b){b.hidden=!can('export');});}
applyRights(); document.addEventListener('mgt-crm-user-ready',applyRights);
if(window.MGT_FACTURATION){MGT_FACTURATION.apres.push(function(){applyRights();});} /* V4.7.1_A9 : traitement n° 6 de « apres », inscrit au lieu d'une enveloppe */
function say(t){try{if(typeof toast==='function')toast(t);}catch(e){globalThis.__mgtC&&globalThis.__mgtC(169,e)}}
/* GTM : moteur PDF (jsPDF + jspdf-autotable, licence MIT) chargé au premier export PDF seulement,
   depuis les fichiers de l'application (gardés hors ligne), pour que l'écran reste léger. */
var pdfPret=null;
function script(src){return new Promise(function(ok,ko){var s=document.createElement('script');s.src=src;s.onload=function(){ok();};s.onerror=function(){ko(new Error('moteur PDF non chargé (connexion ?)'));};document.head.appendChild(s);});}
function chargerPdf(){
  if(window.jspdf&&window.jspdf.jsPDF&&window.jspdf.jsPDF.API&&window.jspdf.jsPDF.API.autoTable) return Promise.resolve();
  if(!pdfPret) pdfPret=script('./mgt-pdf-jspdf.js').then(function(){return script('./mgt-pdf-autotable.js');}).catch(function(e){pdfPret=null;throw e;});
  return pdfPret;
}
async function run(kind,key){
  if(!can('export')){MGT_DLG.informer('Droit insuffisant : vous ne pouvez pas exporter dans « Facturation ».');return;}
  try{
    var m=key==='situation'?situationModel():registerModel();
    if(!m.rows.length){MGT_DLG.informer('Aucune donnée à exporter pour ces filtres.');return;}
    if(kind==='print'){printDoc(m);return;}
    if(kind==='pdf'){await chargerPdf();pdfDoc(m);say('PDF exporté : '+m.file+'.pdf');return;}
    if(kind==='xlsx'){download(xlsxBlob(m),m.file+'.xlsx');say('Excel exporté : '+m.file+'.xlsx');return;}
  }catch(e){console.error('[EXPORT V4.6.8L]',e);MGT_DLG.informer('Export impossible : '+e.message);}
}
document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('.exBar [data-ex]');if(!b)return;run(b.getAttribute('data-ex'),b.closest('.exBar').getAttribute('data-ex-view'));});

window.MGT_EXPORTS={version:'V4.6.8L',situationModel:situationModel,registerModel:registerModel,pdfDoc:pdfDoc,xlsxBlob:xlsxBlob,printDoc:printDoc,run:run,chargerPdf:chargerPdf};
})();
