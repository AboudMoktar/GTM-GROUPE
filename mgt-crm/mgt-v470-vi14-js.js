/* =====================================================================
   MGT CRM V4.7.0_VI14 — module Clients rapide (demande du 29/11/2026)
   - cartes clients chargées par lots de 20 (les suivantes au défilement ; recherche, filtres et totaux sur tous les clients) ;
   - champ « Client » de « Importer des notes » : liste légère (20 propositions, la suite au défilement) à la place de la liste du navigateur.
   (La vérification des boutons VI7 est corrigée dans son propre script : un seul calcul de mise en page par lot.)
   Affichage seulement : aucune donnée, aucun appel réseau.
   ===================================================================== */
(function(){
'use strict';
var VERSION='V4.7.0_VI14';
var LOT=20;
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(m){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m];});}
function norm(v){return String(v||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().trim();}
function onScreen(cb){return 'IntersectionObserver' in window?new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting)cb();});},{rootMargin:'600px 0px'}):null;}
/* ---------- 1) cartes clients par lots ---------- */
var C={box:null,rows:[],card:null,bind:null,shown:0,sig:'',io:null};
function sigOf(rows){return rows.length+'|'+rows.slice(0,LOT).map(function(c){try{return c[fields.id];}catch(e){return '';}}).join(',');}
function moreHtml(){var r=C.rows.length-C.shown;return r>0?'<div class="mgt14More" id="mgt14CardsMore"><button type="button" class="secondary" data-mgt14-more>Afficher plus de clients ('+r+')</button></div>':'';}
function addCards(n){var box=C.box;if(!box)return;var from=C.shown,to=Math.min(C.rows.length,from+n);if(to<=from)return;
  var tmp=document.createElement('div');tmp.innerHTML=C.rows.slice(from,to).map(C.card).join('');C.bind(tmp);
  var old=document.getElementById('mgt14CardsMore');var frag=document.createDocumentFragment();while(tmp.firstChild)frag.appendChild(tmp.firstChild);
  if(old)box.insertBefore(frag,old);else box.appendChild(frag);C.shown=to;
  if(old)old.remove();if(C.shown<C.rows.length){box.insertAdjacentHTML('beforeend',moreHtml());watch();}}
function watch(){var m=document.getElementById('mgt14CardsMore');if(!m)return;if(!C.io)C.io=onScreen(function(){if(C.box&&!C.box.hidden)addCards(LOT);});if(C.io){C.io.disconnect();C.io.observe(m);}}
function cards45(box,rows,card,bind){if(!rows||!rows.length){C.box=box;C.rows=[];C.shown=0;C.sig='';return false;}var sig=sigOf(rows),keep=(C.box===box&&C.sig===sig)?Math.max(LOT,C.shown):LOT;
  C.box=box;C.rows=rows;C.card=card;C.bind=bind;C.sig=sig;C.shown=0;box.innerHTML='';addCards(keep);return true;}
document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-mgt14-more]');if(!b)return;var nx=C.shown;addCards(LOT);
  var cards=C.box&&C.box.querySelectorAll('.mgt45Card');var f=cards&&cards[nx]&&cards[nx].querySelector('button');if(f)try{f.focus({preventScroll:true});}catch(x){globalThis.__mgtC&&globalThis.__mgtC(422,x)}});
/* ---------- 2) champ « Client » de « Importer des notes » ---------- */
var P={inp:null,list:[],shown:0,act:-1,box:null};
function names(){var L=[];try{(CLIENTS||[]).forEach(function(c){var n=c[fields.name];if(n)L.push(String(n));});}catch(e){globalThis.__mgtC&&globalThis.__mgtC(423,e)}
  L.sort(function(a,b){return a.localeCompare(b,'fr');});return L.filter(function(n,i){return i===0||n!==L[i-1];});}
function match(q){var all=names();q=norm(q);if(!q)return all;var a=[],b=[];all.forEach(function(n){var k=norm(n),i=k.indexOf(q);if(i===0)a.push(n);else if(i>0)b.push(n);});return a.concat(b);}
function pbox(){var b=document.getElementById('mgt14Pick');if(!b){b=document.createElement('div');b.id='mgt14Pick';b.className='mgt14Pick';b.setAttribute('role','listbox');b.hidden=true;
  b.addEventListener('mousedown',function(e){e.preventDefault();});
  b.addEventListener('click',function(e){e.preventDefault();var o=e.target.closest('[data-mgt14-name]');if(o)choose(o.getAttribute('data-mgt14-name'));});
  b.addEventListener('scroll',function(){if(b.scrollTop+b.clientHeight>b.scrollHeight-80)addOpts();});}
  return b;}
function optHtml(n,i){return '<div class="mgt14Opt" role="option" id="mgt14o'+i+'" data-mgt14-name="'+esc(n)+'" aria-selected="false">'+esc(n)+'</div>';}
function addOpts(){var b=P.box;if(!b)return;var to=Math.min(P.list.length,P.shown+LOT);if(to<=P.shown)return;var h='';for(var i=P.shown;i<to;i++)h+=optHtml(P.list[i],i);
  var e=b.querySelector('.mgt14Count');if(e)e.insertAdjacentHTML('beforebegin',h);else b.insertAdjacentHTML('beforeend',h);P.shown=to;}
function openPick(){var inp=P.inp;if(!inp||inp.disabled)return;var b=P.box=pbox();if(b.parentNode!==inp.parentNode)inp.insertAdjacentElement('afterend',b);
  P.list=match(inp.value);P.shown=0;P.act=-1;b.innerHTML=P.list.length?'':'<div class="mgt14Empty">Aucun client ne correspond</div>';
  if(P.list.length)b.insertAdjacentHTML('beforeend','<div class="mgt14Count" aria-hidden="true">'+P.list.length+' client'+(P.list.length>1?'s':'')+'</div>');
  addOpts();b.scrollTop=0;b.hidden=false;inp.setAttribute('aria-expanded','true');inp.removeAttribute('aria-activedescendant');}
function closePick(){if(P.box)P.box.hidden=true;if(P.inp){P.inp.setAttribute('aria-expanded','false');P.inp.removeAttribute('aria-activedescendant');}}
function choose(n){var inp=P.inp;if(!inp)return;inp.value=n;closePick();inp.dispatchEvent(new Event('input',{bubbles:true}));inp.dispatchEvent(new Event('change',{bubbles:true}));}
function setAct(i){var b=P.box;if(!b||b.hidden||!P.list.length)return;i=Math.max(0,Math.min(P.list.length-1,i));while(i>=P.shown)addOpts();
  var o=b.querySelector('[aria-selected=true]');if(o)o.setAttribute('aria-selected','false');P.act=i;var n=document.getElementById('mgt14o'+i);
  if(n){n.setAttribute('aria-selected','true');P.inp.setAttribute('aria-activedescendant',n.id);var t=n.offsetTop,h=n.offsetHeight;if(t<b.scrollTop)b.scrollTop=t;else if(t+h>b.scrollTop+b.clientHeight)b.scrollTop=t+h-b.clientHeight;}}
function hookInput(inp){if(inp.__mgt14)return;inp.__mgt14=1;
  var dl=document.getElementById('niClientList');if(dl)dl.remove();inp.removeAttribute('list');
  inp.setAttribute('role','combobox');inp.setAttribute('aria-autocomplete','list');inp.setAttribute('aria-controls','mgt14Pick');inp.setAttribute('aria-expanded','false');
  inp.addEventListener('focus',function(){P.inp=inp;});
  inp.addEventListener('click',function(){P.inp=inp;if(!P.box||P.box.hidden)openPick();});
  inp.addEventListener('input',function(e){if(!e.isTrusted)return;P.inp=inp;openPick();});
  inp.addEventListener('keydown',function(e){P.inp=inp;var open=P.box&&!P.box.hidden;
    if(e.key==='ArrowDown'){e.preventDefault();if(!open)openPick();setAct(P.act+1);}
    else if(e.key==='ArrowUp'){if(open){e.preventDefault();setAct(P.act-1);}}
    else if(e.key==='Enter'){if(open&&P.act>=0){e.preventDefault();e.stopPropagation();choose(P.list[P.act]);}}
    });
  inp.addEventListener('blur',function(){setTimeout(function(){if(document.activeElement!==inp)closePick();},120);});}
/* Échap : ferme d'abord la liste (avant la fenêtre « Importer des notes », qui écoute en capture) */
window.addEventListener('keydown',function(e){if(e.key==='Escape'&&P.box&&!P.box.hidden&&P.inp&&e.target===P.inp){e.preventDefault();e.stopImmediatePropagation();closePick();}},true);
function scan(){if(window.__gtmListeChoix)return; /* GTM : la liste de choix GTM (liste-choix.js) équipe déjà ce champ, au toucher, partout */ var i=document.getElementById('niClient');if(i)hookInput(i);}
new MutationObserver(function(){scan();}).observe(document.documentElement,{childList:true,subtree:true});
document.addEventListener('pointerdown',function(e){if(P.box&&!P.box.hidden&&!e.target.closest('#mgt14Pick')&&e.target!==P.inp)closePick();},true);
window.MGT_VI14={version:VERSION,lot:LOT,cards45:cards45,cardsState:function(){return {total:C.rows.length,shown:C.shown};},pick:{open:openPick,close:closePick,state:function(){return {total:P.list.length,shown:P.shown};}}};
})();
