/* =====================================================================
   MGT CRM V4.7.1_A2 — accessibilité et détails téléphone (affichage seulement)
   - noms lisibles par les lecteurs d’écran pour 8 listes déroulantes (Tâches, Facturation, Calendrier annuel) ;
   - barre du bas sur téléphone : 5 modules + « Plus » (Recherche, SAV, Parc machines, Listing dans un panneau) ;
   - anciens modules cachés (choix « b » du 01/12/2026) : Visites et Rendez-vous ouvrent le Calendrier,
     Communication ouvre l’Accueil puis la messagerie interne.
   Aucune donnée, aucun appel réseau.
   ===================================================================== */
(function(){
'use strict';
var VERSION='V4.7.1_A2';
var NOMS={taskPriorityFilter:'Filtrer par importance',taskUserFilter:'Filtrer par personne',taskDateFilter:'Filtrer par date',tkCat:'Filtrer par catégorie',billingYear:'Année',billingClient:'Client',annualMonthJump:'Aller au mois'};
function nommer(){for(var id in NOMS){var e=document.getElementById(id);if(e&&!e.getAttribute('aria-label')&&!(e.labels&&e.labels.length))e.setAttribute('aria-label',NOMS[id]);}}
var VISIBLES=['offres','calendar','tasks','billing','clients','__menu'];   /* GTM : « Plus » = « Tous les écrans » */
var PLUS='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" focusable="false"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg>';
function caches(bar){return [].slice.call(bar.querySelectorAll('.mgtBnItem[data-mgt-bn]')).filter(function(b){return VISIBLES.indexOf(b.getAttribute('data-mgt-bn'))<0;});}
var enCours=false;
function barre(){var bar=document.getElementById('mgtBottomNav');if(!bar||enCours)return;enCours=true;try{
  var C=caches(bar);C.forEach(function(b){if(!b.classList.contains('mgtBnCache'))b.classList.add('mgtBnCache');});
  var p=bar.querySelector('[data-mgt-bn-plus]');
  if(C.length&&!p){p=document.createElement('button');p.type='button';p.className='mgtBnItem';p.setAttribute('data-mgt-bn-plus','1');p.setAttribute('aria-label','Plus de modules');p.setAttribute('aria-haspopup','dialog');p.title='Plus';
    p.innerHTML='<span class="mgtBnIcon">'+PLUS+'</span><span class="mgtBnLabel">Plus</span>';p.addEventListener('click',ouvrir);bar.appendChild(p);}
  if(p){if(bar.lastElementChild!==p)bar.appendChild(p);var act=C.some(function(b){return b.classList.contains('active');});if(p.classList.contains('active')!==act)p.classList.toggle('active',act);}
}finally{enCours=false;}}
function fermer(){var s=document.getElementById('mgtBnSheet');if(s)s.hidden=true;var p=document.querySelector('[data-mgt-bn-plus]');if(p)try{p.focus();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(424,e)}}
function ouvrir(){var bar=document.getElementById('mgtBottomNav');if(!bar)return;var s=document.getElementById('mgtBnSheet');
  if(!s){s=document.createElement('div');s.id='mgtBnSheet';s.hidden=true;s.setAttribute('role','dialog');s.setAttribute('aria-modal','true');s.setAttribute('aria-label','Plus de modules');document.body.appendChild(s);
    s.addEventListener('click',function(e){var g=e.target.closest('[data-go]');if(g){var o=document.querySelector('#mgtBottomNav [data-mgt-bn="'+g.getAttribute('data-go')+'"]');s.hidden=true;if(o)o.click();return;}if(e.target===s||e.target.closest('[data-bn-x]'))fermer();});
    document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!s.hidden){e.preventDefault();fermer();}},true);}
  s.innerHTML='<div class="mgtBnPanel"><div class="mgtBnHead"><span>Plus de modules</span><button type="button" class="mgtBnClose" data-bn-x="1" data-mgt-btn="compact" aria-label="Fermer">✕</button></div><div class="mgtBnGrid">'+caches(bar).map(function(b){var id=b.getAttribute('data-mgt-bn'),lb=(b.querySelector('.mgtBnLabel')||b).textContent.trim(),ic=(b.querySelector('.mgtBnIcon')||{}).innerHTML||'';return '<button type="button" data-mgt-btn="secondaire" class="mgtBnGo'+(b.classList.contains('active')?' active':'')+'" data-go="'+id+'"><span class="mgtBnIcon">'+ic+'</span><span>'+lb+'</span></button>';}).join('')+'</div></div>';
  s.hidden=false;var f=s.querySelector('[data-go]');if(f)try{f.focus();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(425,e)}}
/* un seul passage par image affichée, quelle que soit la quantité de changements (économie de batterie) */
var prevu=false;function rediriger(){try{if(typeof MODULES==='undefined'||!MODULES.calendar||!MODULES.dashboard||MODULES.__a2)return;
  MODULES.visits=MODULES.calendar;MODULES.appointments=MODULES.calendar;
  var D=MODULES.dashboard;MODULES.communication={id:'dashboard',label:D.label,crumbs:D.crumbs,menu:D.menu,view:D.view,main:D.main,anchor:D.anchor,
    open:function(){try{if(D.open)D.open();else if(typeof renderDashboard==='function')renderDashboard();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(426,e)}setTimeout(function(){try{if(window.MGT_CHAT&&typeof MGT_CHAT.ouvrir==='function')MGT_CHAT.ouvrir();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(427,e)}},0);}};
  Object.defineProperty(MODULES,'__a2',{value:true});}catch(e){globalThis.__mgtC&&globalThis.__mgtC(428,e)}}
function tout(){if(prevu)return;prevu=true;requestAnimationFrame(function(){prevu=false;nommer();barre();suivreBarre();});}
var obsBarre=null,barreSuivie=null;
function suivreBarre(){var bar=document.getElementById('mgtBottomNav');if(!bar||bar===barreSuivie)return;barreSuivie=bar;if(obsBarre)obsBarre.disconnect();obsBarre=new MutationObserver(function(){barre();});obsBarre.observe(bar,{childList:true,subtree:true,attributes:true,attributeFilter:['class']});}
var obs=new MutationObserver(function(){tout();});
function demarrer(){rediriger();nommer();barre();suivreBarre();obs.observe(document.body,{childList:true,subtree:true});}
if(document.body)demarrer();else document.addEventListener('DOMContentLoaded',demarrer);
window.MGT_A2={version:VERSION,noms:NOMS,visibles:VISIBLES,ouvrirPlus:ouvrir};
})();
