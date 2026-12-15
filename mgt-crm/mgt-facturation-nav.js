/* =====================================================================
   MGT CRM V4.6.8I — NAVIGATION FACTURATION : DEUX ESPACES DISTINCTS
   - Les 2 onglets d'origine sont remplaces VISUELLEMENT par 2 grandes cartes :
       💳 Situation de paiement clients   /   🧾 Registre detaille des factures
   - Les onglets d'origine restent dans la page (masques) : les cartes les actionnent,
     le fonctionnement d'origine (setBillingTab) n'est pas reecrit.
   - Mini-resume sur chaque carte, selon les filtres actifs (annee, client, recherche).
   - Lien de passage d'un espace a l'autre en tete de chaque tableau.
   - Filtre d'annee : ajout automatique des annees presentes dans les factures (A13) ;
     les options existantes (2026, 2027, Toutes) et la valeur choisie sont conservees.
   - Lecture seule : aucune donnee n'est modifiee.
   ===================================================================== */
(function(){
'use strict';
function $(id){return document.getElementById(id);}
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(m){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m];});}
function lu(p){return '<svg class="bnI" viewBox="0 0 24 24" aria-hidden="true" focusable="false">'+p+'</svg>';}
var IC={
  card:lu('<rect width="20" height="14" x="2" y="5" rx="2"/><line x1="2" x2="22" y1="10" y2="10"/>'),
  receipt:lu('<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M14 8H8"/><path d="M16 12H8"/><path d="M13 16H8"/>'),
  right:lu('<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>'),
  left:lu('<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>')
};
var mod=$('billingModule'), tabs=mod&&mod.querySelector('.billingTabs');
if(!mod||!tabs){console.error('[NAVIGATION V4.6.8I] onglets introuvables');return;}
function tabBtn(k){return tabs.querySelector('[data-billing-tab="'+k+'"]');}
function current(){var v=$('billingRegisterView');return v&&!v.hidden?'registre':'situation';}
/* GTM : montants en euros, 2 décimales */
function amount3(n){return Number(n||0).toLocaleString('fr-FR',{minimumFractionDigits:2,maximumFractionDigits:2})+' €';}
function frDate(s){s=String(s||'');return /^\d{4}-\d{2}-\d{2}/.test(s)?s.slice(8,10)+'/'+s.slice(5,7)+'/'+s.slice(0,4):s;}

/* ---------- les deux cartes ---------- */
var nav=document.createElement('nav'); nav.className='bnSpaces'; nav.setAttribute('aria-label','Espaces de la facturation');
nav.innerHTML=
  '<button type="button" class="bnSpace" data-bn="situation" aria-controls="billingSituationView"><span class="bnIcon bnPay">'+IC.card+'</span><span class="bnBody"><span class="bnTitle">Situation de paiement clients</span><span class="bnDesc">Suivi des règlements, des soldes et des créances clients.</span><span class="bnStats" data-bn-stats="situation"></span></span><span class="bnGo"><span class="bnGoTxt">Ouvrir</span>'+IC.right+'</span></button>'
 +'<button type="button" class="bnSpace" data-bn="registre" aria-controls="billingRegisterView"><span class="bnIcon bnReg">'+IC.receipt+'</span><span class="bnBody"><span class="bnTitle">Registre détaillé des factures</span><span class="bnDesc">Consultation, gestion, modification et suppression des factures.</span><span class="bnStats" data-bn-stats="registre"></span></span><span class="bnGo"><span class="bnGoTxt">Ouvrir</span>'+IC.right+'</span></button>';
tabs.parentNode.insertBefore(nav,tabs);
tabs.classList.add('bnHiddenTabs'); tabs.setAttribute('aria-hidden','true');
tabs.querySelectorAll('button').forEach(function(b){b.tabIndex=-1;});

/* ---------- lien de passage en tete de chaque tableau ---------- */
function addSwitch(viewId,target,label,icon,before){
  var v=$(viewId); if(!v) return;
  var head=v.querySelector('h3'); var host=head?head.parentNode.parentNode:v;
  var a=document.createElement('button'); a.type='button'; a.className='bnSwitch'; a.setAttribute('data-bn',target);
  a.innerHTML=before?icon+'<span>'+esc(label)+'</span>':'<span>'+esc(label)+'</span>'+icon;
  host.appendChild(a);
}
addSwitch('billingSituationView','registre','Aller au registre des factures',IC.right,false);
addSwitch('billingRegisterView','situation','Aller à la situation de paiement',IC.left,true);

function show(k,scroll){
  var b=tabBtn(k); if(b) b.click();          /* fonctionnement d'origine */
  sync();
  if(scroll){ var v=$(k==='registre'?'billingRegisterView':'billingSituationView'); if(v) setTimeout(function(){ try{v.scrollIntoView({behavior:'smooth',block:'start'});}catch(e){v.scrollIntoView();} },30); }
}
function sync(){
  var cur=current();
  nav.querySelectorAll('.bnSpace').forEach(function(c){
    var on=c.getAttribute('data-bn')===cur; c.classList.toggle('active',on); c.setAttribute('aria-pressed',on?'true':'false');
    c.querySelector('.bnGoTxt').textContent=on?'Affiché':'Ouvrir';
  });
}
mod.addEventListener('click',function(e){
  var b=e.target.closest('[data-bn]'); if(!b||!mod.contains(b)) return;
  var k=b.getAttribute('data-bn'); show(k,b.classList.contains('bnSwitch')||window.innerWidth<=760);
});
tabs.querySelectorAll('[data-billing-tab]').forEach(function(b){b.addEventListener('click',function(){setTimeout(sync,0);});});

/* ---------- mini-resumes selon les filtres ---------- */
function filtered(){
  var yr=($('billingYear')||{}).value||'2026', cl=($('billingClient')||{}).value||'', q=(($('billingSearch')||{}).value||'').toLowerCase(), out=[];
  ((typeof CLIENTS!=='undefined'&&CLIENTS)||[]).forEach(function(c){(Array.isArray(c.Factures)?c.Factures:[]).forEach(function(f){
    if((yr==='all'||String(f.date||'').slice(0,4)===yr)&&(!cl||String(c[fields.id])===cl)&&(!q||[f.number,String(c[fields.name]||''),f.type,f.status].join(' ').toLowerCase().indexOf(q)>=0)) out.push({c:c,f:f});});});
  return out;
}
function stats(){
  var list=filtered(), clients={}, billed=0, paid=0, last=null;
  list.forEach(function(x){var id=String(x.c[fields.id]),a=Number(x.f.amount)||0,p=Number(x.f.paid)||0; clients[id]=(clients[id]||0)+a; billed+=a; paid+=p;
    if(!last||String(x.f.date||'')>String(last.f.date||'')||(String(x.f.date||'')===String(last.f.date||'')&&String(x.f.number||'')>String(last.f.number||''))) last=x;});
  var nCli=Object.keys(clients).filter(function(k){return clients[k]>0.0005;}).length;
  var s=nav.querySelector('[data-bn-stats="situation"]'), r=nav.querySelector('[data-bn-stats="registre"]');
  if(s) s.innerHTML='<span><b>'+nCli+'</b> client'+(nCli>1?'s':'')+' facturé'+(nCli>1?'s':'')+'</span><span>Reste à encaisser <b>'+esc(amount3(billed-paid))+'</b></span>';
  if(r) r.innerHTML='<span><b>'+list.length+'</b> facture'+(list.length>1?'s':'')+'</span>'+(last?'<span>Dernière : <b>'+esc(last.f.number||'—')+'</b> du '+esc(frDate(last.f.date))+'</span>':'<span>Aucune facture pour ces filtres</span>');
}

/* ---------- filtre d'annee : annees presentes dans les factures (A13) ---------- */
function years(){
  var sel=$('billingYear'); if(!sel) return;
  var have={}; [].slice.call(sel.options).forEach(function(o){have[o.value]=1;});
  var ys={}; ys[String(new Date().getFullYear())]=1;
  ((typeof CLIENTS!=='undefined'&&CLIENTS)||[]).forEach(function(c){(Array.isArray(c.Factures)?c.Factures:[]).forEach(function(f){var y=String(f.date||'').slice(0,4); if(/^\d{4}$/.test(y)) ys[y]=1;});});
  var add=Object.keys(ys).filter(function(y){return !have[y];});
  if(!add.length) return;
  var cur=sel.value, all=sel.querySelector('option[value="all"]');
  add.forEach(function(y){var o=document.createElement('option');o.value=y;o.textContent=y;o.setAttribute('data-bn-auto','1');sel.insertBefore(o,all||null);});
  /* tri decroissant des annees, « Toutes les annees » en dernier */
  var opts=[].slice.call(sel.options).filter(function(o){return o.value!=='all';}).sort(function(a,b){return b.value.localeCompare(a.value);});
  opts.forEach(function(o){sel.insertBefore(o,all||null);});
  sel.value=cur;
}

function refresh(){ try{years();stats();sync();}catch(e){console.warn('[NAVIGATION V4.6.8I]',e);} }
if(window.MGT_FACTURATION){MGT_FACTURATION.apres.push(function(){refresh();});} /* V4.7.1_A9 : traitement n° 3 de « apres », inscrit au lieu d'une enveloppe */
['billingSearch','billingYear','billingClient'].forEach(function(id){var e=$(id); if(e) e.addEventListener(id==='billingSearch'?'input':'change',function(){setTimeout(refresh,0);});});
var rows=$('billingRows'); if(rows) new MutationObserver(function(){clearTimeout(refresh._t);refresh._t=setTimeout(refresh,40);}).observe(rows,{childList:true});
refresh();

window.MGT_BILLING_NAV={version:'V4.6.8I',show:show,current:current,refresh:refresh};
})();
