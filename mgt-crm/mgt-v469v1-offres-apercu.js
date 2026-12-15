/* =====================================================================
   MGT CRM V4.6.9V1 — OFFRES : BOUTON « APERCU » (client / document interne)
   - Sur chaque carte d'offre (a cote de « Exporter ») et dans « Modifier l'offre » /
     « Ajouter une offre » (etat affiche, meme non enregistre).
   - Fenetre avec deux onglets : « Offre client » (sans prix d'achat ni marge) et
     « Document interne » (prix d'achat, marges, taux) ; meme contenu que les exports PDF,
     dont la decomposition en POS des offres machine. Rien n'est telecharge ; bouton Imprimer.
   - Droits : consulter les offres pour l'apercu client ; l'onglet interne n'apparait qu'aux
     utilisateurs autorises a exporter les offres (meme regle que le document interne).
   V4.6.9V7 : 3e onglet « Facture proforma » (module MGT_PROFORMA : modalites modifiables,
     numero FAPRO, export PDF) ; panneau de saisie a gauche de l'apercu.
   ===================================================================== */
(function(){
'use strict';
var X=window.MGT_OFFER_EXPORTS, LN=window.MGT_LINES;
if(!X||!LN){console.error('[APERCU OFFRES V4.6.9V1] dependances absentes');return;}
function $(id){return document.getElementById(id);}
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(m){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m];});}
function can(a){try{return typeof window.CRM_CAN!=='function'||window.CRM_CAN('offres',a);}catch(e){return true;}}
function n2(n){return n==null||n===''?'—':Number(n).toLocaleString('fr-FR',{minimumFractionDigits:2,maximumFractionDigits:2});}
function eur(n,dev){return n==null?'—':n2(n)+' '+(dev&&dev!=='EUR'?esc(dev):'€');}
function pc(n){return n==null||n===''?'—':String(Math.round(Number(n)*100)/100).replace('.',',')+' %';}
function qty(n){return n==null?'—':String(n).replace('.',',');}
function frDate(s){s=String(s||'');return /^\d{4}-\d{2}-\d{2}/.test(s)?s.slice(8,10)+'/'+s.slice(5,7)+'/'+s.slice(0,4):s;}
function logo(){var i=document.querySelector('header .logoBox img, .logoBox img');return i&&/^data:image\//.test(i.getAttribute('src')||'')?i.getAttribute('src'):'';}

/* ---------- document HTML (meme contenu que le PDF) ---------- */
function html(m,kind){
  var internal=kind==='interne', dev=m.devise, T=m.totals, lg=logo();
  var kv=function(rows){return rows.map(function(r){return '<tr><th>'+esc(r[0])+'</th><td>'+esc(r[1])+'</td></tr>';}).join('');};
  var cl=m.client, ci=[['Société',cl.nom]]; var loc=[cl.ville,cl.region].filter(Boolean).join(' — '); if(loc) ci.push(['Adresse',loc]); if(cl.contact) ci.push(['Personne clé',cl.contact]); if(cl.tel) ci.push(['Téléphone',cl.tel]); if(cl.email) ci.push(['Email',cl.email]);
  var oi=[['N° d’offre',m.numero||'—'],['Date',frDate(m.date)||'—']]; if(m.validite) oi.push(['Valable jusqu’au',frDate(m.validite)]); if(m.objet) oi.push(['Objet',m.objet]); if(m.marque) oi.push(['Marque',m.marque]); if(m.commercial) oi.push(['Commercial',m.commercial]);
  var lineRow=function(l){return internal
    ?'<tr><td>'+esc(l.reference)+'</td><td>'+esc(l.designation)+'</td><td class="n">'+qty(l.quantite)+'</td><td class="n">'+n2(l.prixVente)+'</td><td class="n">'+(l.remise?pc(l.remise):'—')+'</td><td class="n">'+n2(l.prixNet)+'</td><td class="n b">'+n2(l.total)+'</td><td class="n i'+(l.prixAchat==null&&!l.service?' w':'')+'">'+(l.service?'service':l.prixAchat==null?'inconnu':n2(l.prixAchat))+'</td><td class="n i">'+(l.cout==null?'—':n2(l.cout))+'</td><td class="n i">'+(l.margeUnit==null?'—':n2(l.margeUnit))+'</td><td class="n i b'+(l.margeTotale<0?' neg':'')+'">'+(l.margeTotale==null?'—':n2(l.margeTotale))+'</td><td class="n i">'+pc(l.taux)+'</td></tr>'
    :'<tr><td>'+esc(l.reference)+'</td><td>'+esc(l.designation)+'</td><td class="n">'+qty(l.quantite)+'</td><td class="n">'+n2(l.prixVente)+'</td>'+(hasRem?'<td class="n">'+(l.remise?pc(l.remise):'—')+'</td>':'')+'<td class="n b">'+n2(l.total)+'</td></tr>';};
  var hasRem=m.lines.some(function(l){return l.remise>0;}), head, body;
  if(!m.detail){ head=internal?'<th>Désignation</th><th class="n">Total HT</th>':'<th>Désignation</th><th class="n">Total HT</th>'; body='<tr><td>'+esc((m.objet||m.type||'Offre de prix')+' — montant global de l’offre')+'</td><td class="n b">'+eur(T.totalHT,dev)+'</td></tr>'; }
  else if(internal){
    head='<th>Référence</th><th>Désignation</th><th class="n">Qté</th><th class="n">Prix vente HT</th><th class="n">Remise</th><th class="n">Prix net HT</th><th class="n">Total HT</th><th class="n">Prix d’achat</th><th class="n">Coût d’achat</th><th class="n">Marge unit.</th><th class="n">Marge totale</th><th class="n">Taux</th>';
    body=m.pos?m.pos.map(function(g){var t=g.totals; return '<tr class="pos"><td colspan="12">POS.'+g.n+(g.libelle?' — '+esc(g.libelle):'')+'</td></tr>'+g.lines.map(lineRow).join('')
      +'<tr class="sub"><td colspan="6" class="n">Total POS.'+g.n+'</td><td class="n b">'+n2(t.totalHT)+'</td><td></td><td class="n i b">'+n2(t.cout)+(t.sansPA?' *':'')+'</td><td></td><td class="n i b'+(t.marge<0?' neg':'')+'">'+n2(t.marge)+(t.sansPA?' *':'')+'</td><td class="n i b">'+pc(t.taux)+'</td></tr>';}).join(''):m.lines.map(lineRow).join('');
  } else if(m.pos){
    head='<th>POS</th><th>Désignation</th><th class="n">Total HT</th>';
    body=m.pos.map(function(g){return '<tr><td class="b">POS.'+g.n+'</td><td>'+esc(g.libelle||'—')+'</td><td class="n b">'+n2(g.totals.totalHT)+'</td></tr>';}).join('');
  } else {
    head='<th>Référence</th><th>Désignation</th><th class="n">Quantité</th><th class="n">Prix unitaire HT</th>'+(hasRem?'<th class="n">Remise</th>':'')+'<th class="n">Total HT</th>';
    body=m.lines.map(lineRow).join('');
  }
  var tot=[['Total HT',eur(T.totalHT,dev),'t']]; if(T.remises>0.004) tot.unshift(['Dont remises',eur(T.remises,dev),'']);
  if(internal){ if(m.detail){ if(T.services) tot.push(['Dont services (hors marge)',eur(T.totalServices,dev),'']); tot.push(['Coût d’achat',eur(T.cout,dev)+(T.sansPA?' *':''),'i'],['Marge totale',eur(T.marge,dev)+(T.sansPA?' *':''),'i'+(T.marge<0?' neg':'')],['Taux de marge',pc(T.taux)+(T.sansPA?' *':''),'i']); } else tot.push(['Marge','non calculable','i']); }
  var notes=internal?['Calculs : prix net = prix de vente × (1 − remise) ; total HT = quantité × prix net ; coût d’achat = quantité × prix d’achat ; marge totale = total HT − coût d’achat ; taux de marge = marge / total HT.']
    .concat(T.sansPA?['* '+T.sansPA+' ligne(s) sans prix d’achat : coût, marge et taux partiels.']:[]).concat(m.pos?['Offre décomposée en '+m.pos.length+' POS : chaque POS a son sous-total ; le total de l’offre additionne toutes les POS.']:[]).concat(m.detail?[]:['Offre sans lignes d’articles : seul le montant global est connu, la marge ne peut pas être calculée.'])
    :['Montants exprimés en '+(dev==='EUR'?'euros':dev)+' hors taxes.'+(m.validite?' Offre valable jusqu’au '+frDate(m.validite)+'.':'')];
  var css='*{box-sizing:border-box}body{margin:0;background:#fff;color:#111;font:13px/1.45 "Segoe UI",Arial,sans-serif}.page{max-width:'+(internal?'1120':'820')+'px;margin:0 auto;padding:22px 20px 28px}'
    +'.top{display:flex;justify-content:space-between;gap:16px;align-items:flex-start;flex-wrap:wrap}.top img{max-height:52px;max-width:180px}.brand{font-size:20px;font-weight:800}.title{text-align:right}.title h1{margin:0;font-size:'+(internal?'19':'22')+'px}.title div{color:#333}'
    +'.int{margin:12px 0 0;padding:7px 10px;border:1px solid #b4233a;background:#fdecee;color:#b4233a;font-weight:700;text-align:center;border-radius:4px}'
    +'.blocks{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px;margin:16px 0}.blk{border:1px solid #d5dae1;border-radius:6px;overflow:hidden}.blk h2{margin:0;padding:6px 10px;background:#eceff3;font-size:13px}.blk table{width:100%;border-collapse:collapse}.blk th{width:38%;text-align:left;color:#555d69;font-weight:500;padding:3px 10px;vertical-align:top}.blk td{font-weight:700;padding:3px 10px}'
    +'.tw{overflow-x:auto;-webkit-overflow-scrolling:touch}table.l{width:100%;border-collapse:collapse;min-width:'+(internal&&m.detail&&true?'900':'0')+'px}table.l th{background:#243040;color:#fff;font-weight:700;padding:6px 7px;text-align:left;font-size:12px}table.l td{border:1px solid #c4c9d1;padding:5px 7px;vertical-align:top}'
    +'.n{text-align:right;white-space:nowrap}.b{font-weight:700}.i{background:#f1f4fa}.w{color:#a3320a;font-weight:700}.neg{color:#b4233a}tr.pos td{background:#dfe5ee;font-weight:800}tr.sub td{background:#f6f7f9;font-weight:700}'
    +'.tot{margin:14px 0 0 auto;border-collapse:collapse;min-width:300px}.tot td{border:1px solid #c4c9d1;padding:6px 10px}.tot td:last-child{text-align:right;font-weight:700;white-space:nowrap}.tot tr.t td{background:#eceff3;font-weight:800;font-size:14px}.tot tr.i td{background:#f1f4fa}.notes{margin-top:14px;color:#3c3c3c;font-size:12px}.notes p{margin:4px 0}'
    +'@media print{.page{max-width:none;padding:0}@page{margin:12mm}}@media (max-width:560px){.page{padding:14px 10px}.title{text-align:left}}';
  return '<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc((internal?'DOCUMENT INTERNE - ':'')+'Offre de prix '+(m.numero||''))+'</title><style>'+css+'</style></head><body><div class="page">'
    +'<div class="top">'+(lg?'<img src="'+lg+'" alt="MGT SARL">':'<div class="brand">MGT SARL</div>')+'<div class="title"><h1>'+(internal?'OFFRE DE PRIX — CALCUL DES MARGES':'OFFRE DE PRIX')+'</h1><div>N° '+esc(m.numero||'—')+' · '+esc(frDate(m.date)||'')+'</div></div></div>'
    +(internal?'<div class="int">DOCUMENT INTERNE — contient les prix d’achat et les marges — NE PAS TRANSMETTRE AU CLIENT</div>':'')
    +'<div class="blocks"><div class="blk"><h2>Client</h2><table>'+kv(ci)+'</table></div><div class="blk"><h2>Offre</h2><table>'+kv(oi)+'</table></div></div>'
    +'<div class="tw"><table class="l"><thead><tr>'+head+'</tr></thead><tbody>'+body+'</tbody></table></div>'
    +'<table class="tot">'+tot.map(function(r){return '<tr class="'+r[2]+'"><td>'+esc(r[0])+'</td><td>'+r[1]+'</td></tr>';}).join('')+'</table>'
    +'<div class="notes">'+notes.map(function(n){return '<p>'+esc(n)+'</p>';}).join('')+(internal?'<p>Aperçu généré le '+esc(m.generated||'')+(m.user?' par '+esc(m.user):'')+'.</p>':'')+'</div></div></body></html>';
}

/* ---------- fenetre ---------- */
var modal=document.createElement('div'); modal.id='ofpModal'; modal.className='ofpModal'; modal.hidden=true; modal.setAttribute('role','dialog'); modal.setAttribute('aria-modal','true'); modal.setAttribute('aria-labelledby','ofpTitle');
modal.innerHTML='<div class="ofpBox"><div class="ofpHead"><div class="ofpHeadT"><div class="ofpEyebrow">Offres de prix</div><h2 id="ofpTitle">Aperçu de l’offre</h2><div class="ofpSub" id="ofpSub"></div></div>'
  +'<button type="button" class="ofpClose" data-ofp="close" aria-label="Fermer l’aperçu" title="Fermer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button></div>'
  +'<div class="ofpBar"><div class="ofpTabs" role="tablist" aria-label="Version du document"><button type="button" role="tab" id="ofpTabClient" class="ofpTab" data-ofp-kind="client" aria-selected="true">Offre client</button><button type="button" role="tab" id="ofpTabPro" class="ofpTab" data-ofp-kind="proforma" aria-selected="false">Facture proforma</button><button type="button" role="tab" id="ofpTabInt" class="ofpTab" data-ofp-kind="interne" aria-selected="false">Document interne</button></div>'
  +'<span class="ofpNote" id="ofpNote"></span><button type="button" class="ofpBtn" data-ofp="pdf" id="ofpPdfBtn" hidden>Exporter en PDF</button><button type="button" class="ofpBtn" data-ofp="print">Imprimer</button></div>'
  +'<div class="ofpMain" id="ofpMain"><aside class="ofpSide" id="ofpSide" hidden aria-label="Modalités de la facture proforma"></aside><iframe id="ofpFrame" class="ofpFrame" title="Aperçu de l’offre"></iframe></div></div>';
document.body.appendChild(modal);
/* le document affiche (HTML genere ici, sans script, donnees echappees) : Echap ferme aussi depuis l'interieur */
$('ofpFrame').addEventListener('load',function(){try{var d=this.contentDocument; if(d&&!d.__ofpKey){d.__ofpKey=1; d.addEventListener('keydown',function(e){if(e.key==='Escape'){e.preventDefault();close();}});}}catch(e){globalThis.__mgtC&&globalThis.__mgtC(254,e)}});
var cur=null, kind='client', last=null;
function render(){
  if(!cur) return; var internalOk=can('export')&&window.MGT_A3_PA===true; if(kind==='interne'&&!internalOk) kind='client';
  $('ofpTabInt').hidden=!internalOk;
  modal.querySelectorAll('[data-ofp-kind]').forEach(function(b){var on=b.getAttribute('data-ofp-kind')===kind; b.setAttribute('aria-selected',String(on)); b.classList.toggle('on',on); b.tabIndex=on?0:-1;});
  var P=window.MGT_PROFORMA; $('ofpTabPro').hidden=!P; if(kind==='proforma'&&!P) kind='client';
  modal.querySelectorAll('[data-ofp-kind]').forEach(function(b){var on=b.getAttribute('data-ofp-kind')===kind; b.setAttribute('aria-selected',String(on)); b.classList.toggle('on',on); b.tabIndex=on?0:-1;});
  $('ofpNote').textContent=kind==='interne'?'Usage interne : prix d’achat et marges':kind==='proforma'?'Facture proforma à remettre au client : sans prix d’achat ni marge':'Document à remettre au client : sans prix d’achat ni marge';
  $('ofpNote').classList.toggle('ofpWarn',kind==='interne');
  $('ofpPdfBtn').hidden=kind!=='proforma'; modal.classList.toggle('ofpPro',kind==='proforma');
  if(kind==='proforma'){ P.show(cur,$('ofpSide'),$('ofpFrame')); return; }
  if(P) P.hide(); $('ofpSide').hidden=true;
  $('ofpFrame').srcdoc=html(cur.model,kind);
}
function open(model,label,src){
  if(!can('view')){MGT_DLG.informer('Droit insuffisant : vous ne pouvez pas consulter les offres.');return null;}
  cur={model:model,src:src||null}; kind='client'; last=document.activeElement;
  $('ofpSub').textContent=label||(model.numero?'Offre '+model.numero+' — '+model.client.nom:model.client.nom);
  modal.hidden=false; document.body.classList.add('ofpOpen'); render();
  setTimeout(function(){try{$('ofpTabClient').focus({preventScroll:true});}catch(e){globalThis.__mgtC&&globalThis.__mgtC(255,e)}},30);
  return model;
}
function close(){if(modal.hidden) return; if(window.MGT_PROFORMA&&!window.MGT_PROFORMA.canClose(close)) return; if(window.MGT_PROFORMA) window.MGT_PROFORMA.hide(); $('ofpSide').hidden=true; modal.classList.remove('ofpPro'); modal.hidden=true; document.body.classList.remove('ofpOpen'); $('ofpFrame').srcdoc=''; cur=null; if(last&&last.focus) try{last.focus({preventScroll:true});}catch(e){globalThis.__mgtC&&globalThis.__mgtC(256,e)}}
modal.addEventListener('click',function(e){
  if(e.target===modal){close();return;}
  var k=e.target.closest('[data-ofp-kind]'); if(k){kind=k.getAttribute('data-ofp-kind'); render(); return;}
  var a=e.target.closest('[data-ofp]'); if(!a) return; var v=a.getAttribute('data-ofp');
  if(v==='close') close();
  if(v==='pdf'&&window.MGT_PROFORMA){window.MGT_PROFORMA.pdf();return;}
  if(v==='print'){var f=$('ofpFrame'); try{f.contentWindow.focus(); f.contentWindow.print();}catch(err){MGT_DLG.informer('Impression impossible : '+err.message);}}
});
modal.addEventListener('keydown',function(e){
  if(e.key==='Escape'){e.stopPropagation();e.preventDefault();close();return;}
  if((e.key==='ArrowRight'||e.key==='ArrowLeft')&&e.target.closest('[role=tab]')){var tabs=[].slice.call(modal.querySelectorAll('[role=tab]')).filter(function(t){return !t.hidden;}); var i=tabs.indexOf(e.target), n=tabs[(i+(e.key==='ArrowRight'?1:tabs.length-1))%tabs.length]; if(n){kind=n.getAttribute('data-ofp-kind'); render(); n.focus();}}
  if(e.key==='Tab'){var f=[].slice.call(modal.querySelectorAll('button,iframe,input,textarea,select,summary')).filter(function(x){return !x.hidden&&x.offsetParent!==null;}); if(!f.length) return; var a=f[0], z=f[f.length-1]; if(e.shiftKey&&document.activeElement===a){e.preventDefault();z.focus();} else if(!e.shiftKey&&document.activeElement===z){e.preventDefault();a.focus();}}
},true);
document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!modal.hidden){e.stopPropagation();e.preventDefault();close();}},true);

function openCard(cid,index){try{var m=X.modelFor(cid,index); return open(m,null,{cid:cid,index:index});}catch(e){MGT_DLG.informer('Aperçu impossible : '+e.message);return null;}}
function openEditor(which){try{var m=which==='new'?X.modelFromNew():X.modelFromEditor(); return open(m,(which==='new'?'Nouvelle offre':'Offre')+(m.numero?' '+m.numero:'')+' — '+m.client.nom+' (état affiché, non enregistré)',{editor:which});}catch(e){MGT_DLG.informer('Aperçu impossible : '+e.message);return null;}}

/* ---------- bouton « Apercu » sur chaque carte d'offre ---------- */
var IC='<svg class="ofxI" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>';
function decorate(){
  var ok=can('view');
  document.querySelectorAll('article.offresCard').forEach(function(card){
    var ed=card.querySelector('[data-offre-edit]'); if(!ed) return; var key=ed.getAttribute('data-offre-edit');
    var b=card.querySelector('[data-ofp-open]');
    if(b&&b.getAttribute('data-ofp-open')!==key) b.setAttribute('data-ofp-open',key);
    if(!b){b=document.createElement('button');b.type='button';b.className='secondary ofxBtn ofpOpenBtn';b.setAttribute('data-ofp-open',key);b.setAttribute('aria-haspopup','dialog');b.title='Aperçu de l’offre (client / facture proforma / document interne), sans téléchargement';b.innerHTML=IC+'<span>Aperçu</span>';
      var ex=card.querySelector('[data-ofx-open]'); (ex||ed).parentNode.insertBefore(b,ex||ed);}
    b.hidden=!ok;
  });
}
document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-ofp-open]'); if(!b) return; e.preventDefault(); e.stopPropagation(); var p=b.getAttribute('data-ofp-open').split('|'); openCard(p[0],Number(p[1]));},true);
var mo=new MutationObserver(function(){clearTimeout(mo._t);mo._t=setTimeout(function(){try{decorate();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(257,e)}},60);});
mo.observe(document.body,{childList:true,subtree:true});
document.addEventListener('mgt-crm-user-ready',function(){try{decorate();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(258,e)}});
try{decorate();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(259,e)}
window.MGT_OFFER_PREVIEW={version:'V4.6.9V1',revision:'V4.6.9V7',setKind:function(k){if(!cur)return;kind=k;render();},render:render,html:html,open:open,openCard:openCard,openEditor:openEditor,close:close,state:function(){return cur?{kind:kind,model:cur.model,src:cur.src}:null;}};
})();
