(function(){
'use strict';
var root=document.body;
root.classList.add('mgt-v44-home');
var HOME=[
 ['projetos','Projets'],
 ['offres','Offres en cours'],
 ['calendar','Calendrier commercial'],
 ['tasks','Tâches & Rappels'],
 ['billing','Facturation & Lettrage'],
 ['clients','Clients'],
 ['global-search','Recherche'],
 ['sav','SAV'],
 ['machines','Parc machines'],
 ['stock','Listing']
];
function nav(id){return document.querySelector('.sidebar [data-module="'+id+'"]')}
var ICON_CLIENTS='<svg fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" viewbox="0 0 24 24"><circle cx="9" cy="8" r="4"></circle><path d="M2 21v-2a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v2"></path><circle cx="17" cy="8" r="3"></circle><path d="M18 15.5a4 4 0 0 1 4 4V21"></path></svg>';
var ICON_STAR='<svg fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" viewbox="0 0 24 24"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>';
var ICON_DOC='<svg fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" viewbox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" x2="8" y1="13" y2="13"></line><line x1="16" x2="8" y1="17" y2="17"></line></svg>';
var ICON_ALERT='<svg fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" viewbox="0 0 24 24"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" x2="12" y1="9" y2="13"></line><line x1="12" x2="12.01" y1="17" y2="17"></line></svg>';
function fmtInt(n){try{return Number(n||0).toLocaleString('fr-FR');}catch(e){return String(n||0);}}
function fmtDT(n){try{return mgtNombreFr(Number(n||0),2)+' €';}catch(e){return '0,00 €';}}
function clientsArr(){try{return Array.isArray(CLIENTS)?CLIENTS:[];}catch(e){return [];}}
function computeHomeStats(){
 var cs=clientsArr();
 var k={total:cs.length,prioA:0,offersActive:0,unpaidCount:0,impaye:0,monthMap:{},importanceCount:{}};
 cs.forEach(function(c){
  try{
   var imp=String(c[fields.importance]||'').trim();
   if(/^A/i.test(imp)) k.prioA++;
   var impKey=imp?imp.charAt(0).toUpperCase():'';
   if(/^[ABC]$/.test(impKey)) k.importanceCount[impKey]=(k.importanceCount[impKey]||0)+1;
   var offers=(typeof validOffers==='function')?validOffers(c):(Array.isArray(c.Offres)?c.Offres:[]);
   offers.forEach(function(o){ if(typeof isActiveOffer!=='function'||isActiveOffer(o)) k.offersActive++; });
   var fs=Array.isArray(c.Factures)?c.Factures:[];
   fs.forEach(function(f){
    var amt=Number(f.amount||0),paid=Number(f.paid||0),bal=amt-paid;
    if(bal>0.0005){ k.impaye+=bal; k.unpaidCount++; }
    var d=String(f.date||'').slice(0,7);
    if(d) k.monthMap[d]=(k.monthMap[d]||0)+amt;
   });
  }catch(e){}
 });
 return k;
}
function buildKpis(k){
 return ''+
  '<div class="mgtKpiCard" onclick="openModule(\'clients\')" style="--kpi-color:#1677E8;--kpi-soft:rgba(22,119,232,.12);--kpi-line:rgba(22,119,232,.3)"><span class="mgtKpiIcon">'+ICON_CLIENTS+'</span><div class="mgtKpiBody"><strong>'+fmtInt(k.total)+'</strong><span>Clients suivis</span></div></div>'+
  '<div class="mgtKpiCard" onclick="openModule(\'clients\')" style="--kpi-color:#d79a1f;--kpi-soft:rgba(215,154,31,.14);--kpi-line:rgba(215,154,31,.32)"><span class="mgtKpiIcon">'+ICON_STAR+'</span><div class="mgtKpiBody"><strong>'+fmtInt(k.prioA)+'</strong><span>Priorité A</span></div></div>'+
  '<div class="mgtKpiCard" onclick="openModule(\'commercial\')" style="--kpi-color:#1f9d6b;--kpi-soft:rgba(31,157,107,.14);--kpi-line:rgba(31,157,107,.32)"><span class="mgtKpiIcon">'+ICON_DOC+'</span><div class="mgtKpiBody"><strong>'+fmtInt(k.offersActive)+'</strong><span>Offres actives</span></div></div>'+
  '<div class="mgtKpiCard" onclick="openModule(\'billing\')" style="--kpi-color:#0F63C9;--kpi-soft:rgba(22,119,232,.13);--kpi-line:rgba(22,119,232,.3)"><span class="mgtKpiIcon">'+ICON_ALERT+'</span><div class="mgtKpiBody"><strong>'+fmtDT(k.impaye)+'</strong><span>Factures impayées</span></div></div>';
}
function buildChart(k){
 var now=new Date(),months=[],values=[];
 for(var i=5;i>=0;i--){
  var d=new Date(now.getFullYear(),now.getMonth()-i,1);
  var key=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');
  var label=d.toLocaleDateString('fr-FR',{month:'short'}).replace('.','');
  months.push(label); values.push(k.monthMap[key]||0);
 }
 var max=Math.max(1,values.reduce(function(a,b){return Math.max(a,b)},0));
 var bars=months.map(function(label,i){
  var v=values[i],h=v>0?Math.max(6,Math.round(v/max*100)):2;
  return '<div class="mgtBarCol"><div class="mgtBarTrack"><div class="mgtBarFill" style="height:'+h+'%" title="'+fmtDT(v)+'"></div></div><span>'+label+'</span></div>';
 }).join('');
 return '<div class="mgtChartCard"><div class="mgtChartHead"><strong>Chiffre d\'affaires facture</strong><span>6 derniers mois</span></div><div class="mgtBars">'+bars+'</div></div>';
}
function buildRepartition(k){
 var order=[['A','Priorité A','#1677E8'],['B','Priorité B','#d79a1f'],['C','Priorité C','#1f9d6b']];
 var rows=order.map(function(o){
  var n=k.importanceCount[o[0]]||0,pct=k.total?Math.round(n/k.total*100):0;
  return '<div class="mgtRepartRow"><span class="mgtRepartDot" style="--dot:'+o[2]+'"></span><span class="mgtRepartLabel">'+o[1]+'</span><span class="mgtRepartVal">'+n+' ('+pct+'%)</span><div class="mgtRepartTrack"><div class="mgtRepartFill" style="--dot:'+o[2]+';width:'+pct+'%"></div></div></div>';
 }).join('');
 var classed=order.reduce(function(s,o){return s+(k.importanceCount[o[0]]||0)},0);
 var autreN=Math.max(0,k.total-classed),autrePct=k.total?Math.round(autreN/k.total*100):0;
 rows+='<div class="mgtRepartRow"><span class="mgtRepartDot" style="--dot:#6b7785"></span><span class="mgtRepartLabel">Autre / non classé</span><span class="mgtRepartVal">'+autreN+' ('+autrePct+'%)</span><div class="mgtRepartTrack"><div class="mgtRepartFill" style="--dot:#6b7785;width:'+autrePct+'%"></div></div></div>';
 return '<div class="mgtChartCard"><div class="mgtChartHead"><strong>Répartition des clients</strong><span>par priorité</span></div><div class="mgtRepartList">'+rows+'</div></div>';
}
function build(){
 var home=document.getElementById('mgtHomeDashboard');
 if(!home){home=document.createElement('section');home.id='mgtHomeDashboard';var anchor=document.querySelector('.app-body');var header=anchor&&anchor.querySelector('header');if(header) header.insertAdjacentElement('afterend',home);else if(anchor) anchor.insertBefore(home,anchor.firstChild);else document.body.appendChild(home)}
 var k; try{ k=computeHomeStats(); }catch(e){ k={total:0,prioA:0,offersActive:0,unpaidCount:0,impaye:0,monthMap:{},importanceCount:{}}; }
 var cards=HOME.map(function(x){
  var n=nav(x[0]),ic=n&&n.querySelector('.navIcon');var svg=x[0]==='tasks'?'<svg fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" viewBox="0 0 24 24"><path d="M9 11l3 3L22 4"></path><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path></svg>':(ic?ic.innerHTML:'<span>◆</span>');
  var badge='';
  if(x[0]==='clients'&&k.total) badge='<span class="mgtHomeCount">'+fmtInt(k.total)+'</span>';
  else if(x[0]==='offres'&&k.offersActive) badge='<span class="mgtHomeCount">'+fmtInt(k.offersActive)+'</span>';
  else if(x[0]==='billing'&&k.unpaidCount) badge='<span class="mgtHomeCount mgtHomeCount-warn">'+fmtInt(k.unpaidCount)+'</span>';
  return '<button type="button" class="mgtHomeCard" data-home-module="'+x[0]+'" aria-label="Ouvrir '+x[1]+'">'+badge+'<span class="mgtHomeIcon">'+svg+'</span><span class="mgtHomeLabel">'+x[1]+'</span></button>';
 }).join('');
 var dateStr='';
 try{ dateStr=new Date().toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long',year:'numeric'}); dateStr=dateStr.charAt(0).toUpperCase()+dateStr.slice(1); }catch(e){}
 var kpisHtml='',chartHtml='';
 /* Les 4 indicateurs du haut de l'accueil sont retirés (demande : accueil plus simple). */
 /* Chiffre d'affaires et répartition des clients retirés de l'accueil (demande du 02/11/2026). */
 home.innerHTML='<div class="mgtHomeInner">'+
   '<div class="mgtHomeTop"><div><h1 class="mgtHomeTitle">Tableau de bord</h1><p class="mgtHomeSub">'+dateStr+(dateStr?' &mdash; ':'')+'<strong>'+fmtInt(k.total)+'</strong> clients suivis</p></div><div class="mgtHomeBadge">Accueil</div></div>'+
   (kpisHtml?'<div class="mgtHomeKpis">'+kpisHtml+'</div>':'')+
   (chartHtml?'<div class="mgtHomeChart">'+chartHtml+'</div>':'')+
   '<div class="mgtHomeGrid">'+cards+'</div>'+
 '</div>';
 home.querySelectorAll('[data-home-module]').forEach(function(b){b.addEventListener('click',function(){var id=b.getAttribute('data-home-module');if(typeof openModule==='function')openModule(id);});});
 return home;
}
function show(view){var h=build();h.style.display=view==='dashboard'?'block':'none';}
function updateBackHomeButton(view){var b=document.getElementById('mgtBackHomeBtn');var isModule=!!(view&&view!=='dashboard');document.body.classList.toggle('mgt-module-active',isModule);document.body.classList.toggle('mgt-home-active',!isModule);if(!b)return;b.style.display=isModule?'inline-flex':'none';}
if(typeof setContentView==='function'){
 var old=setContentView;
 window.setContentView=function(view){old(view);show(view);updateBackHomeButton(view);};
}
if(typeof renderDashboard==='function'){window.renderDashboard=function(){show('dashboard');};}
function start(){build();var b=document.getElementById('mgtBackHomeBtn');var appBar=document.querySelector('.appBar');if(b&&appBar&&b.parentElement===appBar){appBar.insertAdjacentElement('afterend',b);}if(b&&!b.dataset.homeWired){b.dataset.homeWired='1';b.addEventListener('click',function(){if(typeof openModule==='function')openModule('dashboard');else show('dashboard');});}if(typeof window.openModule==='function'&&!window.openModule.__mgtPhase2Wrapped){var originalOpenModule=window.openModule;var wrappedOpenModule=function(id){var result=originalOpenModule.apply(this,arguments);updateBackHomeButton(id==='dashboard'?'dashboard':id);return result;};wrappedOpenModule.__mgtPhase2Wrapped=true;window.openModule=wrappedOpenModule;}setTimeout(function(){if(typeof openModule==='function')openModule('dashboard');else show('dashboard');},0)}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
