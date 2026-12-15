/* =====================================================================
   MGT CRM V4.6.9V8 — APERCU ET EXPORT (PDF / WORD / EXCEL)
   V4.6.9V12 : bandeau (document interne), bloc d'indicateurs, lignes de groupe / sous-total,
     Excel a plusieurs feuilles et cellules numeriques (statistiques des offres).
   V4.6.9V10 : ouverture generique (MGT_DOCS.openDoc) avec filtres propres a l'appelant (aperçu des offres).
   V4.6.9V9 : boutons « À faire » et « Notes » places dans la barre des filtres du calendrier
     (apres « Mes actions ») : la barre d'outils reste sur une ligne ; visibles aussi sur telephone.
   1) Calendrier : icone « Aperçu » sur toutes les actions (les taches issues d'un rapport de
      visite gardent l'icone du rapport, V4.6.9V5) + bouton « Aperçu » dans la fiche de la tache.
      Fiche de l'action : client, date, horaire, type, priorite, etat, responsable, origine,
      note / objectif, photo, rapport lie.
   2) Calendrier (barre des filtres) : boutons « À faire » (actions non terminees) et « Notes » (notes rapides),
      avec filtres (responsable, client, periode, type) ; liste exportable.
   3) Fiche client : « Aperçu des notes » (historique des visites, notes rapides, rapports).
   4) Rapport de visite : export Word et Excel (en plus du PDF existant).
   Exports generes dans le navigateur, sans Internet : PDF (jsPDF + autotable deja integres),
   Word (.docx) et Excel (.xlsx) produits par un petit generateur Office Open XML interne.
   Lecture seule : aucune ecriture dans les donnees.
   ===================================================================== */
(function(){
'use strict';
var VERSION='V4.6.9V12';
function $(id){return document.getElementById(id);}
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(m){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m];});}
function F(k){try{return fields[k];}catch(e){return k;}}
function who(){try{return (typeof syncUser==='function'&&syncUser())||'';}catch(e){return '';}}
function iso(d){d=d||new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function frDate(s){s=String(s||'');if(/^\d{4}-\d{2}-\d{2}/.test(s))return s.slice(8,10)+'/'+s.slice(5,7)+'/'+s.slice(0,4);return s;}
function toIso(s){s=String(s||'');if(/^\d{4}-\d{2}-\d{2}/.test(s))return s.slice(0,10);var m=/^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s);return m?m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0'):'';}
function nowFr(){var d=new Date();return d.toLocaleDateString('fr-FR')+' à '+d.toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'});}
function safeName(s){return String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^A-Za-z0-9._-]+/g,'_').replace(/^_+|_+$/g,'').slice(0,60)||'document';}
function norm(s){return String(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'');}
function clients(){try{return Array.isArray(CLIENTS)?CLIENTS:[];}catch(e){return [];}}
function clientById(id){return clients().find(function(c){return String(c[F('id')])===String(id);})||null;}
function cname(c){return String(c&&c[F('name')]||'');}
function call(fn,a,d){try{return typeof window[fn]==='function'?window[fn](a):d;}catch(e){return d;}}
var IC_EYE='<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>';

/* =================== 1) MODELE DE DOCUMENT -> HTML =================== */
/* doc = {title, subtitle, file, landscape, meta:[[k,v]], blocks:[{type:'h'|'text'|'kv'|'table'|'photos', ...}], generated, user} */
function htmlDoc(d){
  var css='*{box-sizing:border-box}body{margin:0;background:#fff;color:#111;font:13.5px/1.5 "Segoe UI",Arial,sans-serif}.p{max-width:'+(d.landscape?'1180':'860')+'px;margin:0 auto;padding:20px 20px 28px}'
   +'.top{display:flex;justify-content:space-between;gap:14px;align-items:flex-start;flex-wrap:wrap;border-bottom:2px solid #e8590c;padding-bottom:8px}.brand{font-weight:900;font-size:20px;color:#c4410a}.top h1{margin:0;font-size:20px}.sub{color:#333;margin:2px 0 0}'
   +'h2{font-size:15px;margin:18px 0 6px;padding-bottom:3px;border-bottom:1px solid #c9ced6}table{width:100%;border-collapse:collapse;margin:4px 0}th,td{border:1px solid #c4c9d1;padding:5px 7px;text-align:left;vertical-align:top}th{background:#eceff3;font-weight:700}'
   +'table.kv th{width:30%;background:#f4f6f8;font-weight:600;color:#333}.tw{overflow-x:auto}pre{white-space:pre-wrap;font:inherit;margin:0}.late{color:#b4233a;font-weight:700}img{max-width:100%;border:1px solid #ccc;margin:6px 0;page-break-inside:avoid}.f{margin-top:18px;color:#444;font-size:12px}.empty{color:#555;font-style:italic}'
   +'.ban{margin:12px 0 4px;padding:7px 10px;border:1px solid #b4233a;background:#fdecee;color:#b4233a;font-weight:800;text-align:center;border-radius:4px}tr.grp td{background:#e6ecf5;font-weight:700}tr.sub td{background:#f2f4f7;font-weight:700}.kp{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin:10px 0}.kp div{border:1px solid #c4c9d1;border-radius:6px;padding:6px 9px;font-size:12px}.kp b{display:block;font-size:17px}.kp span{color:#444}'
   +'@media print{.p{max-width:none;padding:0}@page{size:A4 '+(d.landscape?'landscape':'portrait')+';margin:12mm}}';
  var b=(d.blocks||[]).map(function(x){
    if(x.type==='h')return '<h2>'+esc(x.text)+'</h2>';
    if(x.type==='text')return x.text?'<pre>'+esc(x.text)+'</pre>':'<p class="empty">'+esc(x.empty||'—')+'</p>';
    if(x.type==='kv')return '<table class="kv"><tbody>'+x.rows.map(function(r){return '<tr><th>'+esc(r[0])+'</th><td'+(r[2]?' class="'+r[2]+'"':'')+'>'+esc(r[1])+'</td></tr>';}).join('')+'</tbody></table>';
    if(x.type==='table')return x.rows.length?'<div class="tw"><table><thead><tr>'+x.cols.map(function(c){return '<th>'+esc(c)+'</th>';}).join('')+'</tr></thead><tbody>'+x.rows.map(function(r,i){var cl=x.rowClass&&x.rowClass[i];return '<tr'+(cl?' class="'+cl+'"':'')+'>'+r.map(function(c){return '<td>'+esc(c)+'</td>';}).join('')+'</tr>';}).join('')+'</tbody></table></div>':'<p class="empty">'+esc(x.empty||'Aucun élément.')+'</p>';
    if(x.type==='kpis')return '<div class="kp">'+x.items.map(function(k){return '<div>'+esc(k[0])+'<b>'+esc(k[1])+'</b><span>'+esc(k[2]||'')+'</span></div>';}).join('')+'</div>';
    if(x.type==='photos')return x.items.map(function(p,i){return '<img src="'+esc(p.data)+'" alt="'+esc(p.name||('Photo '+(i+1)))+'">';}).join('');
    return '';}).join('');
  return '<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(d.title)+'</title><style>'+css+'</style></head><body><div class="p">'
   +'<div class="top"><div><div class="brand">MGT SARL</div><h1>'+esc(d.title)+'</h1>'+(d.subtitle?'<div class="sub">'+esc(d.subtitle)+'</div>':'')+'</div></div>'
   +(d.banner?'<div class="ban">'+esc(d.banner)+'</div>':'')+(d.meta&&d.meta.length?'<table class="kv" style="margin-top:12px"><tbody>'+d.meta.map(function(r){return '<tr><th>'+esc(r[0])+'</th><td>'+esc(r[1])+'</td></tr>';}).join('')+'</tbody></table>':'')
   +b+'<p class="f">Document généré le '+esc(d.generated||nowFr())+(d.user?' par '+esc(d.user):'')+' — CRM MGT.</p></div></body></html>';
}

/* =================== 2) EXPORT PDF =================== */
var WIN='€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ';
function pclean(s){return String(s==null?'':s).replace(/[   ]/g,' ').replace(/⚠️?/g,'(!)').replace(/[−]/g,'-').replace(/→/g,'->').replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/…/g,'...').replace(/[–—]/g,'-')
  .replace(/[^\n\r\t\x20-\xff]/g,function(ch){return WIN.indexOf(ch)>=0?ch:'?';});}
function imgSize(src){return new Promise(function(res){var i=new Image();i.onload=function(){res({w:i.naturalWidth||1,h:i.naturalHeight||1});};i.onerror=function(){res(null);};i.src=src;});}
async function pdfBlob(d){
  if(!(window.jspdf&&window.jspdf.jsPDF&&window.jspdf.jsPDF.API&&window.jspdf.jsPDF.API.autoTable)&&window.MGT_EXPORTS&&typeof MGT_EXPORTS.chargerPdf==='function')await MGT_EXPORTS.chargerPdf(); /* GTM : moteur PDF chargé au premier export */
  var J=window.jspdf&&window.jspdf.jsPDF;if(!J)throw new Error('Moteur PDF indisponible');
  var land=!!d.landscape,doc=new J({orientation:land?'landscape':'portrait',unit:'mm',format:'a4'});if(typeof doc.autoTable!=='function')throw new Error('Extension de tableau PDF indisponible');
  var W=land?297:210,H=land?210:297,L=12,R=W-12,y=14,mb=16;
  doc.setProperties({title:pclean(d.title),subject:pclean(d.subtitle||d.title),author:'MGT SARL',creator:'CRM MGT '+VERSION});
  var need=function(h){if(y+h>H-mb){doc.addPage();y=14;}};
  doc.setFont('helvetica','bold');doc.setFontSize(11);doc.setTextColor(196,65,10);doc.text('MGT SARL',L,y);doc.setTextColor(17);y+=7;
  doc.setFontSize(16);doc.splitTextToSize(pclean(d.title),R-L).forEach(function(s){doc.text(s,L,y);y+=6.5;});
  if(d.subtitle){doc.setFont('helvetica','normal');doc.setFontSize(10.5);doc.splitTextToSize(pclean(d.subtitle),R-L).forEach(function(s){doc.text(s,L,y);y+=5;});}
  doc.setDrawColor(232,89,12);doc.setLineWidth(0.6);doc.line(L,y,R,y);y+=4;
  var tbl=function(head,body,opt){doc.autoTable(Object.assign({startY:y,head:head?[head.map(pclean)]:undefined,body:body.map(function(r){return r.map(pclean);}),theme:'grid',margin:{left:L,right:W-R,bottom:mb},
    styles:{font:'helvetica',fontSize:9,cellPadding:1.6,textColor:17,lineColor:[196,201,209],lineWidth:0.2,overflow:'linebreak'},headStyles:{fillColor:[236,239,243],textColor:17,fontStyle:'bold'}},opt||{}));y=doc.lastAutoTable.finalY+4;};
  var kvOpt={columnStyles:{0:{cellWidth:land?60:50,fontStyle:'bold',fillColor:[244,246,248]}}};
  if(d.banner){var bl=doc.splitTextToSize(pclean(d.banner),R-L-6);doc.setFillColor(253,236,238);doc.setDrawColor(180,35,58);doc.setLineWidth(0.4);doc.rect(L,y,R-L,4.5*bl.length+3,'FD');doc.setTextColor(180,35,58);doc.setFont('helvetica','bold');doc.setFontSize(10);bl.forEach(function(s,i){doc.text(s,(L+R)/2,y+5+i*4.5,{align:'center'});});doc.setTextColor(17);y+=4.5*bl.length+6;}
  if(d.meta&&d.meta.length)tbl(null,d.meta,kvOpt);
  for(var bi=0;bi<(d.blocks||[]).length;bi++){var x=d.blocks[bi];
    if(x.type==='h'){need(12);doc.setFont('helvetica','bold');doc.setFontSize(12);doc.text(pclean(x.text),L,y+4);doc.setDrawColor(201,206,214);doc.setLineWidth(0.3);doc.line(L,y+5.5,R,y+5.5);y+=9;}
    else if(x.type==='text'){doc.setFont('helvetica',x.text?'normal':'italic');doc.setFontSize(10);var ls=doc.splitTextToSize(pclean(x.text||x.empty||'—'),R-L);ls.forEach(function(s){need(5);doc.text(s,L,y+3.5);y+=4.6;});y+=2;}
    else if(x.type==='kv')tbl(null,x.rows.map(function(r){return [r[0],r[1]];}),kvOpt);
    else if(x.type==='kpis'){need(18);tbl(x.items.map(function(k){return k[0];}),[x.items.map(function(k){return String(k[1]);}),x.items.map(function(k){return String(k[2]||'');})],{styles:{font:'helvetica',fontSize:8.5,cellPadding:1.6,textColor:17,lineColor:[196,201,209],lineWidth:0.2,halign:'center'},didParseCell:function(h){if(h.section==='body'&&h.row.index===0){h.cell.styles.fontStyle='bold';h.cell.styles.fontSize=11;}}});}
    else if(x.type==='table'){if(!x.rows.length){doc.setFont('helvetica','italic');doc.setFontSize(10);need(6);doc.text(pclean(x.empty||'Aucun élément.'),L,y+3.5);y+=7;}
      else{var cs={};(x.widths||[]).forEach(function(w,i){if(w)cs[i]={cellWidth:w};});tbl(x.cols,x.rows,{columnStyles:cs,didParseCell:function(h){if(h.section==='body'&&x.rowClass&&x.rowClass[h.row.index]==='late'&&x.lateCol===h.column.index){h.cell.styles.textColor=[180,35,58];h.cell.styles.fontStyle='bold';}var rc=h.section==='body'&&x.rowClass&&x.rowClass[h.row.index];if(rc==='grp'){h.cell.styles.fillColor=[230,236,245];h.cell.styles.fontStyle='bold';}if(rc==='sub'){h.cell.styles.fillColor=[242,244,247];h.cell.styles.fontStyle='bold';}if(x.right&&x.right.indexOf(h.column.index)>=0)h.cell.styles.halign='right';}});}}
    else if(x.type==='photos'){for(var pi=0;pi<x.items.length;pi++){var ph=x.items[pi];if(!/^data:image\/(png|jpe?g)/i.test(ph.data||''))continue;var sz=await imgSize(ph.data);if(!sz)continue;
      var mw=R-L,mh=H-mb-20,sc=Math.min(mw/sz.w,mh/sz.h),w=sz.w*sc,h=sz.h*sc;if(y+h>H-mb){doc.addPage();y=14;}
      try{doc.addImage(ph.data,/png/i.test(ph.data.slice(0,20))?'PNG':'JPEG',L,y,w,h);}catch(e){globalThis.__mgtC&&globalThis.__mgtC(284,e)}y+=h+4;}}
  }
  var n=doc.getNumberOfPages();for(var p=1;p<=n;p++){doc.setPage(p);doc.setFont('helvetica','normal');doc.setFontSize(8);doc.setTextColor(80);doc.text(pclean('MGT SARL — '+d.title+' — généré le '+(d.generated||nowFr())),L,H-7,{maxWidth:R-L-30});doc.text('Page '+p+' / '+n,R,H-7,{align:'right'});}
  return doc.output('blob');
}

/* =================== 3) GENERATEUR ZIP (Office Open XML) =================== */
var CRC=(function(){var t=[];for(var n=0;n<256;n++){var c=n;for(var k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0;}return t;})();
function crc32(u){var c=0xFFFFFFFF;for(var i=0;i<u.length;i++)c=CRC[(c^u[i])&0xFF]^(c>>>8);return (c^0xFFFFFFFF)>>>0;}
function zip(files,type){
  var parts=[],central=[],off=0,enc=new TextEncoder();
  files.forEach(function(f){var nm=enc.encode(f.name),dt=typeof f.data==='string'?enc.encode(f.data):f.data,crc=crc32(dt),h=new Uint8Array(30+nm.length),v=new DataView(h.buffer);
    v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,0x0800,true);v.setUint16(8,0,true);v.setUint16(10,0,true);v.setUint16(12,0x21,true);
    v.setUint32(14,crc,true);v.setUint32(18,dt.length,true);v.setUint32(22,dt.length,true);v.setUint16(26,nm.length,true);v.setUint16(28,0,true);h.set(nm,30);
    var c=new Uint8Array(46+nm.length),w=new DataView(c.buffer);w.setUint32(0,0x02014b50,true);w.setUint16(4,20,true);w.setUint16(6,20,true);w.setUint16(8,0x0800,true);w.setUint16(10,0,true);w.setUint16(12,0,true);w.setUint16(14,0x21,true);
    w.setUint32(16,crc,true);w.setUint32(20,dt.length,true);w.setUint32(24,dt.length,true);w.setUint16(28,nm.length,true);w.setUint32(42,off,true);c.set(nm,46);
    parts.push(h,dt);central.push(c);off+=h.length+dt.length;});
  var cs=central.reduce(function(s,c){return s+c.length;},0),e=new Uint8Array(22),z=new DataView(e.buffer);
  z.setUint32(0,0x06054b50,true);z.setUint16(8,files.length,true);z.setUint16(10,files.length,true);z.setUint32(12,cs,true);z.setUint32(16,off,true);
  return new Blob(parts.concat(central,[e]),{type:type});
}
function x(s){return String(s==null?'':s).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f￾￿]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
function b64bytes(dataUrl){var s=atob(String(dataUrl).split(',')[1]||''),u=new Uint8Array(s.length);for(var i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return u;}

/* =================== 4) EXPORT WORD (.docx) =================== */
var WNS='xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
function wRun(t,o){o=o||{};var rp=(o.b?'<w:b/>':'')+(o.i?'<w:i/>':'')+(o.color?'<w:color w:val="'+o.color+'"/>':'')+(o.sz?'<w:sz w:val="'+o.sz+'"/><w:szCs w:val="'+o.sz+'"/>':'');
  return String(t==null?'':t).split('\n').map(function(line,i){return (i?'<w:r><w:br/></w:r>':'')+'<w:r>'+(rp?'<w:rPr>'+rp+'</w:rPr>':'')+'<w:t xml:space="preserve">'+x(line)+'</w:t></w:r>';}).join('');}
function wP(t,o,after){return '<w:p><w:pPr><w:spacing w:before="0" w:after="'+(after==null?80:after)+'"/>'+(o&&o.keep?'<w:keepNext/>':'')+'</w:pPr>'+wRun(t,o)+'</w:p>';}
function wTable(cols,rows,opt){opt=opt||{};var n=(cols||rows[0]||[]).length,tw=opt.width||9600,cw=(opt.widths||[]).length?opt.widths:Array(n).fill(Math.floor(tw/n));
  var cell=function(t,head,w,first,rc,right){var fill=head?'ECEFF3':rc==='grp'?'E6ECF5':rc==='sub'?'F2F4F7':first?'F4F6F8':'';return '<w:tc><w:tcPr><w:tcW w:w="'+w+'" w:type="dxa"/>'+(fill?'<w:shd w:val="clear" w:color="auto" w:fill="'+fill+'"/>':'')+'</w:tcPr><w:p><w:pPr><w:spacing w:before="0" w:after="0"/>'+(right?'<w:jc w:val="right"/>':'')+'</w:pPr>'+wRun(t,{b:head||first||!!rc,sz:opt.sz||19})+'</w:p></w:tc>';};
  var bd='<w:tblBorders>'+['top','left','bottom','right','insideH','insideV'].map(function(s){return '<w:'+s+' w:val="single" w:sz="4" w:space="0" w:color="C4C9D1"/>';}).join('')+'</w:tblBorders>';
  return '<w:tbl><w:tblPr><w:tblW w:w="'+tw+'" w:type="dxa"/>'+bd+'<w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="80" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>'+cw.map(function(w){return '<w:gridCol w:w="'+w+'"/>';}).join('')+'</w:tblGrid>'
   +(cols?'<w:tr><w:trPr><w:tblHeader/></w:trPr>'+cols.map(function(c,i){return cell(c,true,cw[i]);}).join('')+'</w:tr>':'')
   +rows.map(function(r,ri){var rc=opt.rowClass&&opt.rowClass[ri];return '<w:tr><w:trPr><w:cantSplit/></w:trPr>'+r.map(function(c,i){return cell(c,false,cw[i],opt.kv&&i===0,rc,opt.right&&opt.right.indexOf(i)>=0);}).join('')+'</w:tr>';}).join('')+'</w:tbl>'+wP('',null,60);}
async function docxBlob(d){
  var land=!!d.landscape,pw=land?16838:11906,ph=land?11906:16838,mar=850,tw=pw-2*mar,body=[],media=[],rels=[],imgN=0;
  body.push(wP('MGT SARL',{b:true,color:'C4410A',sz:22},40),wP(d.title,{b:true,sz:32},40));
  if(d.subtitle)body.push(wP(d.subtitle,{sz:21,color:'333333'},160));
  if(d.banner)body.push('<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="80" w:after="120"/><w:pBdr>'+['top','left','bottom','right'].map(function(s){return '<w:'+s+' w:val="single" w:sz="8" w:space="2" w:color="B4233A"/>';}).join('')+'</w:pBdr><w:shd w:val="clear" w:color="auto" w:fill="FDECEE"/></w:pPr>'+wRun(d.banner,{b:true,color:'B4233A',sz:20})+'</w:p>');
  if(d.meta&&d.meta.length)body.push(wTable(null,d.meta,{width:tw,widths:[Math.round(tw*0.3),tw-Math.round(tw*0.3)],kv:true}));
  for(var bi=0;bi<(d.blocks||[]).length;bi++){var b=d.blocks[bi];
    if(b.type==='h')body.push('<w:p><w:pPr><w:keepNext/><w:spacing w:before="200" w:after="80"/><w:pBdr><w:bottom w:val="single" w:sz="4" w:space="1" w:color="C9CED6"/></w:pBdr></w:pPr>'+wRun(b.text,{b:true,sz:26})+'</w:p>');
    else if(b.type==='text')body.push(wP(b.text||b.empty||'—',{sz:21,i:!b.text},120));
    else if(b.type==='kv')body.push(wTable(null,b.rows.map(function(r){return [r[0],r[1]];}),{width:tw,widths:[Math.round(tw*0.3),tw-Math.round(tw*0.3)],kv:true}));
    else if(b.type==='kpis')body.push(wTable(b.items.map(function(k){return k[0];}),[b.items.map(function(k){return String(k[1]);}),b.items.map(function(k){return String(k[2]||'');})],{width:tw,sz:18}));
    else if(b.type==='table'){if(!b.rows.length)body.push(wP(b.empty||'Aucun élément.',{i:true,sz:21}));else{var tot=(b.widths||[]).reduce(function(s,w){return s+(w||0);},0),ws=tot?b.widths.map(function(w){return Math.round((w||10)/tot*tw);}):null;body.push(wTable(b.cols,b.rows,{width:tw,widths:ws,rowClass:b.rowClass,right:b.right,sz:b.cols.length>9?17:19}));}}
    else if(b.type==='photos'){for(var pi=0;pi<b.items.length;pi++){var p=b.items[pi],mt=/^data:image\/(png|jpe?g)/i.exec(p.data||'');if(!mt)continue;var sz=await imgSize(p.data);if(!sz)continue;
      imgN++;var ext=/png/i.test(mt[1])?'png':'jpeg',rid='rIdImg'+imgN,maxW=tw*635,maxH=(ph-2*mar-1400)*635,sc=Math.min(maxW/sz.w,maxH/sz.h),cx=Math.round(sz.w*sc),cy=Math.round(sz.h*sc);
      media.push({name:'word/media/image'+imgN+'.'+ext,data:b64bytes(p.data)});rels.push('<Relationship Id="'+rid+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image'+imgN+'.'+ext+'"/>');
      body.push('<w:p><w:pPr><w:spacing w:after="120"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="'+cx+'" cy="'+cy+'"/><wp:docPr id="'+imgN+'" name="'+x(p.name||('Photo '+imgN))+'"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="'+imgN+'" name="image'+imgN+'.'+ext+'"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="'+rid+'"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="'+cx+'" cy="'+cy+'"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>');}}
  }
  body.push(wP('Document généré le '+(d.generated||nowFr())+(d.user?' par '+d.user:'')+' — CRM MGT.',{sz:17,color:'444444'},0));
  var docXml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document '+WNS+'><w:body>'+body.join('')+'<w:sectPr><w:footerReference w:type="default" r:id="rIdFt"/><w:pgSz w:w="'+pw+'" w:h="'+ph+'"'+(land?' w:orient="landscape"':'')+'/><w:pgMar w:top="'+mar+'" w:right="'+mar+'" w:bottom="'+mar+'" w:left="'+mar+'" w:header="400" w:footer="400" w:gutter="0"/></w:sectPr></w:body></w:document>';
  var ft='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr '+WNS+'><w:p><w:pPr><w:jc w:val="right"/></w:pPr>'+wRun('MGT SARL — '+d.title+' — page ',{sz:16,color:'555555'})+'<w:r><w:rPr><w:sz w:val="16"/></w:rPr><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:rPr><w:sz w:val="16"/></w:rPr><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:rPr><w:sz w:val="16"/></w:rPr><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:rPr><w:sz w:val="16"/></w:rPr><w:t>1</w:t></w:r><w:r><w:rPr><w:sz w:val="16"/></w:rPr><w:fldChar w:fldCharType="end"/></w:r></w:p></w:ftr>';
  var styles='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Calibri"/><w:sz w:val="21"/><w:szCs w:val="21"/><w:lang w:val="fr-FR"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="80" w:line="259" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>';
  var ct='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpeg" ContentType="image/jpeg"/><Default Extension="png" ContentType="image/png"/>'
    +'<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>';
  var core='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>'+x(d.title)+'</dc:title><dc:creator>MGT SARL</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">'+new Date().toISOString().slice(0,19)+'Z</dcterms:created></cp:coreProperties>';
  var files=[{name:'[Content_Types].xml',data:ct},{name:'_rels/.rels',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>'},
    {name:'docProps/core.xml',data:core},{name:'word/document.xml',data:docXml},{name:'word/styles.xml',data:styles},{name:'word/footer1.xml',data:ft},
    {name:'word/_rels/document.xml.rels',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdSt" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rIdFt" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>'+rels.join('')+'</Relationships>'}].concat(media);
  return zip(files,'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
}

/* =================== 5) EXPORT EXCEL (.xlsx) =================== */
function colL(i){var s='';i++;while(i>0){var m=(i-1)%26;s=String.fromCharCode(65+m)+s;i=Math.floor((i-1)/26);}return s;}
function sheetOf(d,si){
  var rows=[],widths=[],filter=null,freeze=0;
  var add=function(cells,st,rc){rows.push({c:cells,s:st||0,rc:rc||''});cells.forEach(function(v,i){var l=Math.min(70,(typeof v==='number'?String(Math.round(v)).length+4:String(v==null?'':v).split('\n').reduce(function(m,s){return Math.max(m,s.length);},0))+2);widths[i]=Math.max(widths[i]||10,l);});};
  if(!d.noHeader){add([d.title],4);if(d.subtitle)add([d.subtitle],0);add(['Généré le '+(d.generated||nowFr())+(d.user?' par '+d.user:'')],0);if(d.banner)add([d.banner],8);add([],0);}
  (d.meta||[]).forEach(function(r){add([r[0],r[1]],5);});if((d.meta||[]).length)add([],0);
  (d.blocks||[]).forEach(function(b){
    if(b.type==='h')add([b.text],1);
    else if(b.type==='text')add([b.text||b.empty||'—'],3);
    else if(b.type==='kv'){b.rows.forEach(function(r){add([r[0],r[1]],5);});}
    else if(b.type==='kpis'){add(b.items.map(function(k){return k[0];}),2);add(b.items.map(function(k){return k.length>3&&typeof k[3]==='number'?k[3]:String(k[1]);}),3);add(b.items.map(function(k){return String(k[2]||'');}),3);}
    else if(b.type==='table'){if(!b.rows.length){add([b.empty||'Aucun élément.'],0);}else{var r0=rows.length+1;add(b.cols,2);if(b.main&&!filter){filter=colL(0)+r0+':'+colL(b.cols.length-1)+(r0+b.rows.length);freeze=r0;}b.rows.forEach(function(r,i){add(r,3,b.rowClass&&b.rowClass[i]);});}}
    else if(b.type==='photos')add([b.items.length+' photo(s) : voir l’export PDF ou Word'],0);
    if(!d.noHeader)add([],0);});
  widths=widths.map(function(w,i){return i===0&&w>60?60:w;});
  var cellXml=function(v,ci,ri,st,rc){var ref=colL(ci)+(ri+1);if(typeof v==='number'&&Number.isFinite(v)){var ns=rc==='sub'||rc==='grp'?10:9;return '<c r="'+ref+'" s="'+ns+'"><v>'+v+'</v></c>';}
    var s2=rc==='grp'?6:rc==='sub'?7:st;return '<c r="'+ref+'" t="inlineStr"'+(s2?' s="'+s2+'"':'')+'><is><t xml:space="preserve">'+x(v)+'</t></is></c>';};
  var xml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
   +(freeze?'<sheetViews><sheetView workbookViewId="0"'+(si?'':' tabSelected="1"')+'><pane ySplit="'+freeze+'" topLeftCell="A'+(freeze+1)+'" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>':'')
   +'<cols>'+widths.map(function(w,i){return '<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+Math.max(10,Math.min(70,w))+'" customWidth="1"/>';}).join('')+'</cols><sheetData>'
   +rows.map(function(r,ri){return '<row r="'+(ri+1)+'">'+r.c.map(function(v,ci){var st=r.s===5&&ci===1?3:r.s;return cellXml(v,ci,ri,st,r.rc);}).join('')+'</row>';}).join('')
   +'</sheetData>'+(filter?'<autoFilter ref="'+filter+'"/>':'')+'<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="'+(d.landscape?'landscape':'portrait')+'"/></worksheet>';
  return {xml:xml,filter:filter,name:String(d.sheet||'Document').replace(/[\[\]:*?\/\\]/g,' ').slice(0,31)};
}
function xlsxBlob(d){
  var S=(d.xlsxSheets&&d.xlsxSheets.length?d.xlsxSheets:[d]).map(function(s,i){return sheetOf(s,i);}),used={};
  S.forEach(function(s,i){var n=s.name||('Feuille '+(i+1)),k=n,j=2;while(used[k.toLowerCase()]){k=n.slice(0,28)+' '+j++;}used[k.toLowerCase()]=1;s.name=k;});
  var styles='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00"/></numFmts><fonts count="4"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="14"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFB4233A"/><name val="Calibri"/></font></fonts>'
   +'<fills count="7"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFECEFF3"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF4F6F8"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE6ECF5"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF2F4F7"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFDECEE"/><bgColor indexed="64"/></patternFill></fill></fills>'
   +'<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFC4C9D1"/></left><right style="thin"><color rgb="FFC4C9D1"/></right><top style="thin"><color rgb="FFC4C9D1"/></top><bottom style="thin"><color rgb="FFC4C9D1"/></bottom><diagonal/></border></borders>'
   +'<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="11"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>'
   +'<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"><alignment vertical="top" wrapText="1"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>'
   +'<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="1" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"><alignment vertical="top" wrapText="1"/></xf>'
   +'<xf numFmtId="0" fontId="1" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"><alignment vertical="top" wrapText="1"/></xf><xf numFmtId="0" fontId="1" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"><alignment vertical="top" wrapText="1"/></xf>'
   +'<xf numFmtId="0" fontId="3" fillId="6" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/><xf numFmtId="164" fontId="1" fillId="5" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
  var dn=S.map(function(s,i){return s.filter?'<definedName name="_xlnm._FilterDatabase" localSheetId="'+i+'" hidden="1">\''+x(s.name)+'\'!$'+s.filter.replace(/([A-Z]+)(\d+)/g,'$1$$$2').replace(':',':$')+'</definedName>':'';}).join('');
  var files=[{name:'[Content_Types].xml',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'+S.map(function(s,i){return '<Override PartName="/xl/worksheets/sheet'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>';}).join('')+'<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>'},
    {name:'_rels/.rels',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'},
    {name:'xl/workbook.xml',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>'+S.map(function(s,i){return '<sheet name="'+x(s.name)+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>';}).join('')+'</sheets>'+(dn?'<definedNames>'+dn+'</definedNames>':'')+'</workbook>'},
    {name:'xl/_rels/workbook.xml.rels',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+S.map(function(s,i){return '<Relationship Id="rId'+(i+1)+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet'+(i+1)+'.xml"/>';}).join('')+'<Relationship Id="rIdSt" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'},
    {name:'xl/styles.xml',data:styles}].concat(S.map(function(s,i){return {name:'xl/worksheets/sheet'+(i+1)+'.xml',data:s.xml};}));
  return zip(files,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
}

/* =================== 6) TELECHARGEMENT =================== */
var EXT={pdf:'.pdf',docx:'.docx',xlsx:'.xlsx'};
async function build(d,fmt){return fmt==='pdf'?await pdfBlob(d):fmt==='docx'?await docxBlob(d):xlsxBlob(d);}
function save(blob,name){var u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;a.rel='noopener';a.style.display='none';document.body.appendChild(a);a.click();setTimeout(function(){a.remove();URL.revokeObjectURL(u);},1500);}
async function exportDoc(d,fmt){var name=safeName(d.file||d.title)+EXT[fmt];save(await build(d,fmt),name);return name;}

/* =================== 7) CONTENUS =================== */
function srcLabel(a){if(a.origineNotes&&a.origineNotes.rapportId)return 'Rapport de visite du '+frDate(a.origineNotes.date||'');var s=norm(a.source);
  return s==='note-rapide'?'Note rapide':s==='auto-devis'?'Relance automatique d’offre':s==='auto-visite'?'Visite automatique (fréquence)':s.indexOf('auto')===0?'Action automatique':s==='manuel'||!s?'Saisie manuelle':String(a.source);}
function isDone(a){var s=norm(a.status);return s.indexOf('termin')>=0||s.indexOf('annul')>=0||s==='fait';}
function mainDate(a){var v=call('actionMainDate',a,null);return toIso(v||a.date||a.relanceDate||'');}
function commercial(a){var v=call('actionCommercial',a,null);return String(v||a.commercial||'Non attribué');}
function horaire(a){var v=call('phase6ActionTime',a,null);return String(v||(a.startTime?a.startTime+(a.endTime?' – '+a.endTime:''):''));}
function city(c){var v=call('cityLabel',c,null);return String(v||[c&&c[F('city')],c&&c[F('region')]].filter(Boolean).join(' — '));}
function lateDays(a){var d=mainDate(a);if(!d||isDone(a))return 0;var t=new Date(iso()+'T00:00:00'),e=new Date(d+'T00:00:00');return Math.round((t-e)/864e5);}
function etat(a){if(isDone(a))return String(a.status||'Terminé');var l=lateDays(a);return l>0?'En retard ('+l+' j)':l===0&&mainDate(a)?'Aujourd’hui — '+String(a.status||'En attente'):String(a.status||'En attente');}
/* les actions du calendrier ne reprennent pas tous les champs de l'evenement (photo, origine...) : complement depuis la fiche client */
function enrich(a){if(!a)return a;var c=a.client||clientById(a.clientId),id=a.eventId!=null?a.eventId:a.id,raw=c&&Array.isArray(c.Planning)?c.Planning.find(function(e){return String(e.id)===String(id);}):null;
  if(!raw)return a;var o=Object.assign({},a);Object.keys(raw).forEach(function(k){if(o[k]===undefined||o[k]===''||o[k]===null)o[k]=raw[k];});return o;}
function actionById(id){id=String(id);try{if(typeof calendarActionMap!=='undefined'&&calendarActionMap[id])return calendarActionMap[id];}catch(e){globalThis.__mgtC&&globalThis.__mgtC(285,e)}
  try{return allPlanningActions().find(function(a){return String(a.eventId!=null?a.eventId:a.id)===id;})||null;}catch(e){return null;}}
function reportOf(a){try{return window.MGT_NOTES&&MGT_NOTES.reportOfEvent?MGT_NOTES.reportOfEvent(a.eventId!=null?a.eventId:a.id):null;}catch(e){return null;}}
function taskDoc(a){
  var c=a.client||clientById(a.clientId)||{},d=mainDate(a),l=lateDays(a);
  var kv=[['Client',cname(c)],['Ville',city(c)]];if(c[F('contact')])kv.push(['Contact',String(c[F('contact')])]);if(c[F('phone')])kv.push(['Téléphone',String(c[F('phone')])]);
  var info=[['Date',frDate(d)||'—']];if(horaire(a))info.push(['Horaire',horaire(a)]);info.push(['Type',String(a.type||'—')],['Priorité',String(a.priority||'Moyenne')],['État',etat(a),l>0?'late':''],['Responsable',commercial(a)],['Origine',srcLabel(a)]);
  if(a.relanceDate&&toIso(a.relanceDate)!==d)info.push(['Relance',frDate(toIso(a.relanceDate))]);if(a.motif)info.push(['Motif',String(a.motif)]);
  var blocks=[{type:'h',text:'Client'},{type:'kv',rows:kv},{type:'h',text:'Action'},{type:'kv',rows:info},{type:'h',text:norm(a.source)==='note-rapide'?'Note':'Note / objectif'},{type:'text',text:String(a.objective||''),empty:'Aucune note.'}];
  var rp=reportOf(a);if(rp){var cc=clientById(rp.cid),r=cc&&(cc.RapportsVisite||[]).find(function(x){return x.id===rp.rid;});if(r)blocks.push({type:'h',text:'Rapport de visite lié'},{type:'kv',rows:[['Date',frDate(r.date)],['Objet',String(r.objet||'—')],['Participants',String(r.participants||'—')]]});}
  if(/^data:image\//.test(a.photoData||''))blocks.push({type:'h',text:'Photo'},{type:'photos',items:[{name:a.photoName||'Photo',data:a.photoData}]});
  return {title:norm(a.source)==='note-rapide'?'Note rapide':'Fiche de l’action',subtitle:cname(c)+' — '+(frDate(d)||'sans date')+(horaire(a)?' · '+horaire(a):''),file:(norm(a.source)==='note-rapide'?'Note_':'Action_')+cname(c)+'_'+(d||iso()),blocks:blocks,generated:nowFr(),user:who(),sheet:'Action'};
}
/* listes : a faire / notes rapides */
var LF={todo:{com:'',cli:'',per:'all',type:''},notes:{com:'',cli:'',per:'all',type:''}};
function listActions(kind){var all=[];try{all=allPlanningActions();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(286,e)}
  return all.filter(function(a){return kind==='notes'?norm(a.source)==='note-rapide':!isDone(a);}).map(enrich);}
function inPeriod(a,per){var d=mainDate(a),t=iso();if(per==='all')return true;if(!d)return false;
  if(per==='late')return d<t;if(per==='today')return d===t;
  if(per==='7'){var e=new Date();e.setDate(e.getDate()+7);return d>=t&&d<=iso(e);}
  if(per==='past7'){var s=new Date();s.setDate(s.getDate()-7);return d>=iso(s)&&d<=t;}
  if(per==='month')return d.slice(0,7)===t.slice(0,7);return true;}
var PER={todo:[['all','Toutes'],['late','En retard'],['today','Aujourd’hui'],['7','7 prochains jours'],['month','Ce mois']],notes:[['all','Toutes'],['past7','7 derniers jours'],['month','Ce mois']]};
function listDoc(kind){
  var f=LF[kind],src=listActions(kind),rows=[],cls=[];
  var list=src.filter(function(a){return (!f.com||commercial(a)===f.com)&&(!f.cli||String((a.client||{})[F('id')]||a.clientId)===f.cli)&&(!f.type||String(a.type||'')===f.type)&&inPeriod(a,f.per);})
    .sort(function(a,b){var da=mainDate(a)||'9999',db=mainDate(b)||'9999';if(kind==='notes'){da=mainDate(b)||'';db=mainDate(a)||'';}return da<db?-1:da>db?1:String(a.startTime||'').localeCompare(String(b.startTime||''));});
  var late=0;
  list.forEach(function(a){var c=a.client||{},l=lateDays(a);if(l>0)late++;
    if(kind==='notes')rows.push([frDate(mainDate(a)),cname(c),city(c),commercial(a),String(a.status||'En attente'),String(a.objective||''),/^data:image\//.test(a.photoData||'')?'oui':'']);
    else rows.push([frDate(mainDate(a)),horaire(a),cname(c),city(c),String(a.type||''),String(a.priority||'Moyenne'),etat(a),commercial(a),String(a.objective||''),srcLabel(a)]);
    cls.push(l>0&&kind!=='notes'?'late':'');});
  var lab=function(v,arr){var o=arr.find(function(x){return x[0]===v;});return o?o[1]:v;};
  var meta=[['Filtres','Responsable : '+(f.com||'tous')+' · Client : '+(f.cli?cname(clientById(f.cli)):'tous')+(f.type?' · Type : '+f.type:'')+' · Période : '+lab(f.per,PER[kind])],[kind==='notes'?'Notes':'Actions',String(list.length)+(kind==='notes'?'':' dont '+late+' en retard')]];
  var b=kind==='notes'?{type:'table',main:true,cols:['Date','Client','Ville','Responsable','État','Note','Photo'],rows:rows,widths:[22,40,26,28,22,120,14],empty:'Aucune note rapide pour ces filtres.'}
    :{type:'table',main:true,cols:['Échéance','Horaire','Client','Ville','Type','Priorité','État','Responsable','Objet / note','Origine'],rows:rows,rowClass:cls,lateCol:6,widths:[20,20,36,24,26,18,28,24,60,26],empty:'Aucune action à faire pour ces filtres.'};
  return {title:kind==='notes'?'Notes rapides':'Actions à faire',subtitle:'Situation au '+frDate(iso()),file:(kind==='notes'?'Notes_rapides_':'Actions_a_faire_')+iso(),landscape:true,meta:meta,blocks:[b],generated:nowFr(),user:who(),sheet:kind==='notes'?'Notes rapides':'Actions à faire',count:list.length,late:late};
}
function filtersHtml(kind){var f=LF[kind],src=listActions(kind),coms={},cls={},types={};
  src.forEach(function(a){coms[commercial(a)]=1;var c=a.client||{};cls[String(c[F('id')]||a.clientId)]=cname(c);if(a.type)types[String(a.type)]=1;});
  var opt=function(v,t,sel){return '<option value="'+esc(v)+'"'+(v===sel?' selected':'')+'>'+esc(t)+'</option>';};
  var sel=function(id,label,k,options){return '<label class="dpvFl" for="'+id+'"><span>'+label+'</span><select id="'+id+'" data-dpv-f="'+k+'">'+options+'</select></label>';};
  return sel('dpvFCom','Responsable','com',opt('','Tous',f.com)+Object.keys(coms).sort().map(function(v){return opt(v,v,f.com);}).join(''))
   +sel('dpvFCli','Client','cli',opt('','Tous',f.cli)+Object.keys(cls).sort(function(a,b){return cls[a].localeCompare(cls[b]);}).map(function(v){return opt(v,cls[v],f.cli);}).join(''))
   +sel('dpvFPer','Période','per',PER[kind].map(function(p){return opt(p[0],p[1],f.per);}).join(''))
   +(kind==='todo'?sel('dpvFType','Type','type',opt('','Tous',f.type)+Object.keys(types).sort().map(function(v){return opt(v,v,f.type);}).join('')):'');}
/* notes du client */
function clientNotesDoc(cid){var c=clientById(cid);if(!c)throw new Error('client introuvable');
  var vis=(Array.isArray(c.Visites)?c.Visites:[]).map(function(v){return {d:toIso(v.date),t:v.date,n:String(v.note||'')};}).sort(function(a,b){return a.d<b.d?1:a.d>b.d?-1:0;});
  var qn=(Array.isArray(c.Planning)?c.Planning:[]).filter(function(e){return norm(e.source)==='note-rapide';}).sort(function(a,b){return String(b.date||'').localeCompare(String(a.date||''));});
  var rv=(Array.isArray(c.RapportsVisite)?c.RapportsVisite:[]).slice().sort(function(a,b){return String(b.date||'').localeCompare(String(a.date||''));});
  var photos=qn.filter(function(e){return /^data:image\//.test(e.photoData||'');}).map(function(e){return {name:'Note du '+frDate(e.date),data:e.photoData};});
  var blocks=[{type:'h',text:'Historique des visites ('+vis.length+')'},{type:'table',main:true,cols:['Date','Note'],rows:vis.map(function(v){return [frDate(v.d)||v.t,v.n];}),widths:[25,150],empty:'Aucune visite enregistrée.'},
    {type:'h',text:'Notes rapides ('+qn.length+')'},{type:'table',cols:['Date','Responsable','État','Note'],rows:qn.map(function(e){return [frDate(e.date),String(e.commercial||''),String(e.status||'En attente'),String(e.objective||'')];}),widths:[25,30,25,120],empty:'Aucune note rapide.'},
    {type:'h',text:'Rapports de visite ('+rv.length+')'},{type:'table',cols:['Date','Objet','Participants','Actions'],rows:rv.map(function(r){return [frDate(r.date),String(r.objet||''),String(r.participants||''),String((r.actions||[]).length)];}),widths:[25,70,60,20],empty:'Aucun rapport de visite.'}];
  if(photos.length)blocks.push({type:'h',text:'Photos des notes rapides'},{type:'photos',items:photos});
  var last=c[F('lastVisit')];
  return {title:'Notes et visites',subtitle:cname(c)+(city(c)?' — '+city(c):''),file:'Notes_'+cname(c)+'_'+iso(),meta:[['Client',cname(c)],['Dernière visite',String(last||'—')]],blocks:blocks,generated:nowFr(),user:who(),sheet:'Notes'};}
/* rapport de visite (Word / Excel) */
function reportDoc(cid,rid){var c=clientById(cid),r=c&&(c.RapportsVisite||[]).find(function(x){return x.id===rid;});if(!r)throw new Error('rapport introuvable');
  var st=function(id){try{return MGT_NOTES.taskState(c,id);}catch(e){var ev=(c.Planning||[]).find(function(x){return String(x.id)===String(id);});return ev?String(ev.status||'En attente'):'supprimée';}};
  var acts=r.actions||[];
  return {title:'Rapport de visite',subtitle:cname(c)+' — '+frDate(r.date)+(r.objet?' · '+r.objet:''),file:'Rapport_visite_'+cname(c)+'_'+toIso(r.date),
    meta:[['Client',cname(c)],['Date',frDate(r.date)],['Objet',String(r.objet||'—')],['Participants',String(r.participants||'—')]],
    blocks:[{type:'h',text:'Compte rendu'},{type:'text',text:String(r.compteRendu||''),empty:'—'},{type:'h',text:'Actions à suivre'},{type:'table',main:true,cols:['Action','Échéance','Responsable','Tâche'],rows:acts.map(function(a){return [String(a.texte||''),frDate(a.echeance),String(a.responsable||''),a.eventId?st(a.eventId):'non créée'];}),widths:[110,25,30,25],empty:'Aucune action.'}]
      .concat((r.photos||[]).length?[{type:'h',text:'Notes manuscrites ('+r.photos.length+' page(s))'},{type:'photos',items:r.photos.map(function(p,i){return {name:'Page '+(i+1),data:p.data||(p.fid&&window.MGT_NOTES&&MGT_NOTES.photoData?MGT_NOTES.photoData(p.fid):'')};})}]:[]),
    generated:nowFr(),user:who(),sheet:'Rapport de visite'};}

/* =================== 8) FENETRE D'APERCU =================== */
var modal=document.createElement('div');modal.id='dpvModal';modal.className='dpvModal';modal.hidden=true;modal.setAttribute('role','dialog');modal.setAttribute('aria-modal','true');modal.setAttribute('aria-labelledby','dpvTitle');
modal.innerHTML='<div class="dpvBox"><div class="dpvHead"><div><div class="dpvEyebrow">Aperçu</div><h2 id="dpvTitle">Aperçu</h2><div class="dpvSub" id="dpvSub"></div></div><button type="button" class="dpvClose" data-dpv="close" aria-label="Fermer l’aperçu" title="Fermer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button></div>'
  +'<div class="dpvFilters" id="dpvFilters" hidden></div>'
  +'<div class="dpvBar"><span class="dpvNote" id="dpvNote" role="status" aria-live="polite"></span><button type="button" class="dpvBtn" data-dpv="pdf">PDF</button><button type="button" class="dpvBtn" data-dpv="docx">Word</button><button type="button" class="dpvBtn" data-dpv="xlsx">Excel</button><button type="button" class="dpvBtn" data-dpv="print">Imprimer</button></div>'
  +'<iframe id="dpvFrame" class="dpvFrame" title="Aperçu du document"></iframe></div>';
document.body.appendChild(modal);
var cur=null,last=null;
function render(){if(!cur)return;var d=cur.make();cur.doc=d;$('dpvTitle').textContent=d.title;$('dpvSub').textContent=d.subtitle||'';
  $('dpvNote').textContent=d.note!=null?d.note:cur.kind?(cur.kind==='notes'?d.count+' note(s)':d.count+' action(s), dont '+d.late+' en retard'):'';$('dpvFrame').srcdoc=htmlDoc(d);}
function open(o){last=document.activeElement;cur=o;var fl=$('dpvFilters');if(o.filtersHtml){fl.innerHTML=o.filtersHtml();fl.hidden=false;}else if(o.kind){fl.innerHTML=filtersHtml(o.kind);fl.hidden=false;}else{fl.innerHTML='';fl.hidden=true;}
  try{render();}catch(e){cur=null;MGT_DLG.informer('Aperçu impossible : '+e.message);return null;}
  var td=$('taskDetailModal');if(td&&!td.hidden&&o.hideTask)td.hidden=true;
  modal.hidden=false;document.body.classList.add('dpvOpen');setTimeout(function(){try{modal.querySelector('[data-dpv="pdf"]').focus({preventScroll:true});}catch(e){globalThis.__mgtC&&globalThis.__mgtC(287,e)}},30);return cur.doc;}
function close(){if(modal.hidden)return;modal.hidden=true;document.body.classList.remove('dpvOpen');$('dpvFrame').srcdoc='';cur=null;if(last&&last.focus&&document.contains(last))try{last.focus({preventScroll:true});}catch(e){globalThis.__mgtC&&globalThis.__mgtC(288,e)}}
$('dpvFrame').addEventListener('load',function(){try{var d=this.contentDocument;if(d&&!d.__dpvKey){d.__dpvKey=1;d.addEventListener('keydown',function(e){if(e.key==='Escape'){e.preventDefault();close();}});}}catch(e){globalThis.__mgtC&&globalThis.__mgtC(289,e)}});
modal.addEventListener('click',async function(e){if(e.target===modal){close();return;}var b=e.target.closest('[data-dpv]');if(!b||!cur)return;var v=b.getAttribute('data-dpv');
  if(v==='close'){close();return;}
  if(v==='print'){try{var f=$('dpvFrame');f.contentWindow.focus();f.contentWindow.print();}catch(err){MGT_DLG.informer('Impression impossible : '+err.message);}return;}
  if(EXT[v]){b.disabled=true;var n=$('dpvNote'),old=n.textContent;try{var name=await exportDoc(cur.doc,v);n.textContent='Fichier exporté : '+name;}catch(err){MGT_DLG.informer('Export impossible : '+err.message);n.textContent=old;}finally{b.disabled=false;}}});
modal.addEventListener('change',function(e){var s=e.target.closest('[data-dpv-f]');if(!s||!cur)return;if(cur.onFilter){cur.onFilter(s.getAttribute('data-dpv-f'),s.value);render();return;}if(!cur.kind)return;LF[cur.kind][s.getAttribute('data-dpv-f')]=s.value;render();});
modal.addEventListener('keydown',function(e){if(e.key==='Escape'){e.stopPropagation();e.preventDefault();close();return;}
  if(e.key==='Tab'){var f=[].slice.call(modal.querySelectorAll('button,select,iframe')).filter(function(x){return x.offsetParent!==null&&!x.disabled;});if(!f.length)return;var a=f[0],z=f[f.length-1];if(e.shiftKey&&document.activeElement===a){e.preventDefault();z.focus();}else if(!e.shiftKey&&document.activeElement===z){e.preventDefault();a.focus();}}},true);
document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!modal.hidden){e.stopPropagation();e.preventDefault();close();}},true);

function openTask(a){if(!a)return null;a=enrich(a);return open({make:function(){return taskDoc(a);},hideTask:true});}
function openTaskById(id){var a=actionById(id);if(!a){MGT_DLG.informer('Action introuvable.');return null;}return openTask(a);}
function openList(kind){return open({kind:kind,make:function(){return listDoc(kind);}});}
function openClientNotes(cid){return open({make:function(){return clientNotesDoc(cid);}});}
async function exportReport(cid,rid,fmt){try{if(window.MGT_NOTES&&MGT_NOTES.chargerPhotosRapport){try{await MGT_NOTES.chargerPhotosRapport(cid,rid);}catch(e){}} /* GTM : photos rangées à part */
  return await exportDoc(reportDoc(cid,rid),fmt);}catch(e){alert('Export impossible : '+e.message);return null;}}

/* =================== 9) POINTS D'ENTREE =================== */
/* 9a) calendrier : icone sur chaque action (sauf celles qui ont deja l'icone du rapport) */
function decorateCal(){var root=$('planningCalendar');if(!root)return;
  root.querySelectorAll('[data-event-id]').forEach(function(el){var id=el.getAttribute('data-event-id'),mine=el.querySelector(':scope > .dpvCalEye'),rep=el.querySelector(':scope > .niCalEye')||reportOf({eventId:id});
    if(rep){if(mine)mine.remove();return;}if(mine)return;
    var b=document.createElement('button');b.type='button';b.className='dpvCalEye';b.setAttribute('data-dpv-ev',id);b.setAttribute('aria-label','Aperçu de l’action');b.title='Aperçu de l’action (PDF, Word, Excel)';b.innerHTML=IC_EYE;
    if(getComputedStyle(el).position==='static')el.style.position='relative'; /* les actions de la grille (position absolue) gardent leur placement */
    el.appendChild(b);});
  /* boutons « À faire » et « Notes » a cote de « Rappels » */
  /* dans la barre des filtres du calendrier (apres « Mes actions »), visible sur ordinateur et telephone,
     sans allonger la barre d'outils (qui doit rester sur une ligne) */
  var fb=$('calFltBar');if(fb&&!fb.querySelector('[data-dpv-list]')){var st=$('calFltState');
    [['todo','À faire','Aperçu et export des actions à faire (PDF, Word, Excel)'],['notes','Notes','Aperçu et export des notes rapides (PDF, Word, Excel)']].forEach(function(t){var b=document.createElement('button');b.type='button';b.className='cfBtn dpvListBtn';b.setAttribute('data-dpv-list',t[0]);b.title=t[2];b.innerHTML='<span class="dpvI">'+IC_EYE+'</span>'+t[1];fb.insertBefore(b,st&&st.parentNode===fb?st:null);});}
}
(function(){var root=$('calendarModule')||$('planningCalendar');if(!root)return;var tm=null;new MutationObserver(function(){clearTimeout(tm);tm=setTimeout(function(){try{decorateCal();}catch(e){console.warn('[APERCU] calendrier',e);}},60);}).observe(root,{childList:true,subtree:true});})();
window.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-dpv-ev]');if(!b)return;e.preventDefault();e.stopImmediatePropagation();openTaskById(b.getAttribute('data-dpv-ev'));},true);
window.addEventListener('keydown',function(e){var b=e.target.closest&&e.target.closest('[data-dpv-ev]');if(b&&(e.key==='Enter'||e.key===' ')){e.preventDefault();e.stopImmediatePropagation();b.click();}},true);
['pointerdown','mousedown','dblclick'].forEach(function(t){window.addEventListener(t,function(e){if(e.target.closest&&e.target.closest('.dpvCalEye'))e.stopPropagation();},true);});
document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-dpv-list]');if(!b)return;e.preventDefault();e.stopPropagation();openList(b.getAttribute('data-dpv-list'));},true);
/* 9b) fiche detail de la tache : bouton « Aperçu » */
(function(){var base=window.openTaskDetail;if(typeof base!=='function')return;var w=function(a){var r=base.apply(this,arguments);try{var box=$('taskDetailActions');if(box){var old=$('dpvTaskBtn');if(old)old.remove();if(a){var b=document.createElement('button');b.type='button';b.id='dpvTaskBtn';b.className='secondary';b.innerHTML='<span class="dpvI">'+IC_EYE+'</span>Aperçu / exporter';b.title='Aperçu de l’action (PDF, Word, Excel)';b.onclick=function(ev){ev.preventDefault();openTask(a);};box.insertBefore(b,box.firstChild);}}}catch(e){console.warn('[APERCU] detail',e);}return r;};
  for(var k in base)try{w[k]=base[k];}catch(e){globalThis.__mgtC&&globalThis.__mgtC(290,e)}window.openTaskDetail=w;try{openTaskDetail=w;}catch(e){globalThis.__mgtC&&globalThis.__mgtC(291,e)}})();
/* 9c) fiche client : « Aperçu des notes » dans « Historique visites » */
function decorateClient(){var det=$('detail');if(!det)return;var s=null;try{s=state&&state.selected;}catch(e){globalThis.__mgtC&&globalThis.__mgtC(292,e)}if(!s)return;var cid=String(s[F('id')]);
  det.querySelectorAll('.field').forEach(function(f){var lb=f.querySelector(':scope > label');if(!lb||!/^Historique visites/.test(lb.textContent.trim()))return;var b=f.querySelector('[data-dpv-notes]');
    if(b){if(b.getAttribute('data-dpv-notes')!==cid)b.setAttribute('data-dpv-notes',cid);return;}
    b=document.createElement('button');b.type='button';b.className='secondary dpvNotesBtn';b.setAttribute('data-dpv-notes',cid);b.title='Aperçu et export : historique des visites, notes rapides et rapports de visite';b.innerHTML='<span class="dpvI">'+IC_EYE+'</span>Aperçu des notes';lb.insertAdjacentElement('afterend',b);});}
(function(){var tm=null;new MutationObserver(function(){clearTimeout(tm);tm=setTimeout(function(){try{decorateClient();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(293,e)}},80);}).observe(document.body,{childList:true,subtree:true});})();
document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-dpv-notes]');if(!b)return;e.preventDefault();e.stopPropagation();openClientNotes(b.getAttribute('data-dpv-notes'));},true);

window.MGT_DOCS={version:VERSION,openDoc:function(o){return open(o);},htmlDoc:htmlDoc,pdfBlob:pdfBlob,docxBlob:docxBlob,xlsxBlob:xlsxBlob,exportDoc:exportDoc,taskDoc:taskDoc,listDoc:listDoc,clientNotesDoc:clientNotesDoc,reportDoc:reportDoc,
  openTask:openTask,openTaskById:openTaskById,openList:openList,openClientNotes:openClientNotes,exportReport:exportReport,close:close,filters:LF,decorateCal:decorateCal,
  state:function(){return cur?{doc:cur.doc,kind:cur.kind||null}:null;}};
})();
