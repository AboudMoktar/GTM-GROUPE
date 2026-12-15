/* =====================================================================
   MGT CRM V4.7.1_A12 — OFFRES : CARTES SIMPLIFIÉES (offres et projets)
   Maquette validée le 04/12/2026 (« Oui pour le PDF et l'impression, appliquez l'A12 »).
   - La carte garde : rang, client, n° d'offre, type, machine, valeur HT, état, probabilité,
     investissement prévu, commercial, avancement (barre fine).
   - Boutons visibles : « Ouvrir le projet », « Aperçu », « ⋯ Plus ». Le menu « Plus » reprend
     les autres boutons de la carte (Client, Machines, Convertir en facture, Exporter, Modifier, Supprimer…) :
     chaque entrée déclenche le bouton d'origine, qui reste dans la carte (masqué) avec ses droits et confirmations.
   - Rien n'est enregistré ni recalculé : seule la présentation change (les informations retirées restent
     dans le classement de l'onglet, le projet, l'aperçu interne et les statistiques).
   ===================================================================== */
(function(){
'use strict';
var VERSION='V4.7.1_A12';
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(m){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m];});}
function txt(e){return e?String(e.textContent||'').replace(/\s+/g,' ').trim():'';}
function F(k){try{return fields[k];}catch(e){return k;}}
function clientOf(cid){try{return (typeof CLIENTS!=='undefined'&&CLIENTS||[]).find(function(c){return String(c[F('id')])===String(cid);})||null;}catch(e){return null;}}
function cle(card){var b=card.querySelector('[data-ofp-open],[data-conv-open],[data-offre-edit],[data-ofx-open]');if(!b)return null;
  var v=b.getAttribute('data-ofp-open')||b.getAttribute('data-conv-open')||b.getAttribute('data-offre-edit')||b.getAttribute('data-ofx-open');
  var m=/^(.*)\|(\d+)$/.exec(String(v||''));return m?{cid:m[1],i:+m[2],v:v}:null;}
var VISIBLES='[data-projet-open],[data-ofp-open],.a12Plus';

function tete(card){
  var k=cle(card), c=k&&clientOf(k.cid), o=c&&(c.Offres||[])[k.i]||{};
  var titre=txt(card.querySelector('.offresCardTitle')), mt=/^(.*?)(?:\s-\s([^-]+))?$/.exec(titre)||[];
  var client=(c&&String(c[F('name')]||''))||mt[1]||titre, type=mt[2]||String(o.type||'');
  var num=String(o.offerId||'').trim()||txt(card.querySelector('.offresCardSub')).replace(/^Offre\s+/,'').split(' - ')[0];
  var objet=String(o.machine||'').trim(), com=String(o.commercial||'').trim();
  var val=txt(card.querySelector('.offValueTile b'))||(txt(card.querySelector('.cl1L2 span')).replace(/^Valeur\s*/,''));
  val=val.replace(/,00(\s*€)/,'$1');
  var rang=txt(card.querySelector('.cl1Rang')), av=(/(\d+)\s*%/.exec(txt(card.querySelector('.projetProgressVal')))||[])[1];
  var manque=txt(card.querySelector('.cl1Manque'));
  var sub=[num,type,objet].filter(Boolean).join(' · ');
  var h='<div class="a12T">'+(/^#\d+$/.test(rang)?'<span class="a12R">'+esc(rang)+'</span>':'')+'<span class="a12N">'+esc(client)+'</span></div>'
    +'<div class="a12S">'+esc(sub)+'</div>';
  var v='<div class="a12V"><b>'+esc(val||'—')+'</b><span>HT</span></div>';
  var l=[com?'Commercial : '+com:'',av!=null?'Avancement '+av+' %':''].filter(Boolean).join(' · ');
  return {head:'<div class="a12Id">'+h+'</div>'+v, line:esc(l)+(manque?'<span class="a12Manque">'+esc(manque)+'</span>':'')};
}
function decorer(card){
  if(!cle(card))return;
  var t=tete(card), head=card.querySelector(':scope > .a12Head');
  if(!head){head=document.createElement('div');head.className='a12Head';card.insertBefore(head,card.firstChild);}
  if(head.innerHTML!==t.head)head.innerHTML=t.head;
  var ln=card.querySelector(':scope > .a12Line'), trk=card.querySelector(':scope > .projetProgressTrack');
  if(!ln){ln=document.createElement('div');ln.className='a12Line';}
  if(ln.innerHTML!==t.line)ln.innerHTML=t.line;
  var apres=trk||card.querySelector(':scope > .offresCardFoot');
  if(apres&&ln.nextSibling!==apres)card.insertBefore(ln,apres);else if(!apres&&ln.parentNode!==card)card.appendChild(ln);
  var act=card.querySelector('.offresCardActions');
  if(act&&!act.querySelector(':scope > .a12Plus')){var p=document.createElement('button');p.type='button';p.className='secondary a12Plus';p.setAttribute('data-mgt-btn','secondaire');
    p.setAttribute('aria-haspopup','menu');p.setAttribute('aria-expanded','false');p.title='Autres actions de l’offre';p.innerHTML='<span aria-hidden="true">⋯</span> Plus';act.appendChild(p);}
  if(!card.classList.contains('a12c'))card.classList.add('a12c');
}
/* ---------- menu « Plus » ---------- */
var menu=null, opener=null, viaPlus=false;
function fermer(focus){if(!menu)return;menu.remove();menu=null;if(opener){opener.setAttribute('aria-expanded','false');if(focus)try{opener.focus();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(454,e)}}opener=null;}
function entrees(card){
  var out=[];[].slice.call(card.querySelectorAll('.offresCardFoot button, .offresCardFoot a.pdfLink')).forEach(function(b){
    if(b.matches(VISIBLES)||b.closest('.a12Menu'))return;
    if(b.hidden)return; /* un bouton masqué par le CRM (droit, VI9…) reste masqué ; ceux de la barre d'actions sont masqués par l'A12 seulement */
    if(!b.closest('.offresCardActions,.mgtConvZone')&&getComputedStyle(b).display==='none')return; /* boutons de la barre d'actions et de la zone « facture » : masqués par l'A12 seulement */
    var lab=txt(b)||b.getAttribute('aria-label')||b.title||'';if(!lab)return;
    out.push({b:b,lab:lab,del:b.hasAttribute('data-mgt-offre-del'),dis:!!b.disabled});});
  return out;
}
function ouvrir(plus){
  var card=plus.closest('.offresCard');if(!card)return;
  if(menu&&opener===plus){fermer(true);return;}fermer(false);
  var E=entrees(card);menu=document.createElement('div');menu.className='a12Menu';menu.setAttribute('role','menu');menu.setAttribute('aria-label','Autres actions');
  menu.innerHTML=E.map(function(e,i){return (e.del&&i?'<hr role="separator">':'')+'<div role="menuitem" tabindex="-1" data-a12-i="'+i+'"'+(e.del?' class="a12Del"':'')+(e.dis?' aria-disabled="true"':'')+'>'+esc(e.lab)+'</div>';}).join('')||'<p class="a12Vide">Aucune autre action.</p>';
  menu._e=E;document.body.appendChild(menu);opener=plus;plus.setAttribute('aria-expanded','true');placer();
  var f=menu.querySelector('[role=menuitem]:not([aria-disabled])');if(f)try{f.focus({preventScroll:true});}catch(e){globalThis.__mgtC&&globalThis.__mgtC(455,e)}
}
function placer(){if(!menu||!opener)return;var r=opener.getBoundingClientRect(),mw=menu.offsetWidth,mh=menu.offsetHeight,vw=window.innerWidth,vh=window.innerHeight;
  var x=Math.min(Math.max(8,r.right-mw),vw-mw-8),y=r.bottom+6;if(y+mh>vh-8&&r.top-mh-6>=8)y=r.top-mh-6;else if(y+mh>vh-8)y=Math.max(8,vh-mh-8);
  menu.style.left=Math.round(x)+'px';menu.style.top=Math.round(y)+'px';}
window.addEventListener('resize',function(){if(menu)placer();});
window.addEventListener('scroll',function(){if(menu)placer();},true);
document.addEventListener('click',function(e){
  var t=e.target;if(viaPlus)return;
  var p=t.closest&&t.closest('.a12Plus');if(p&&!p.hasAttribute('data-ofx-open')){e.preventDefault();e.stopPropagation();ouvrir(p);return;}
  var it=t.closest&&t.closest('.a12Menu [data-a12-i]');
  if(it&&menu){e.preventDefault();e.stopPropagation();if(it.hasAttribute('aria-disabled'))return;var en=menu._e[+it.getAttribute('data-a12-i')],pl=opener;fermer(false);if(!en)return;
    if(en.b.hasAttribute('data-ofx-open')&&pl){ /* le menu d'export se place sous le bouton cliqué : il s'ouvre sous « Plus » */
      viaPlus=true;pl.setAttribute('data-ofx-open',en.b.getAttribute('data-ofx-open'));try{pl.click();}finally{pl.removeAttribute('data-ofx-open');viaPlus=false;}return;}
    en.b.click();return;}
  if(menu&&!(t.closest&&t.closest('.a12Menu')))fermer(false);
},true);
document.addEventListener('keydown',function(e){if(!menu)return;
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();fermer(true);return;}
  if((e.key==='Enter'||e.key===' ')&&document.activeElement&&document.activeElement.closest&&document.activeElement.closest('.a12Menu [role=menuitem]')){e.preventDefault();e.stopPropagation();document.activeElement.click();return;}
  if(e.key==='Tab'){fermer(false);return;}
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){var L=[].slice.call(menu.querySelectorAll('[role=menuitem]:not([aria-disabled])'));if(!L.length)return;e.preventDefault();
    var i=L.indexOf(document.activeElement);i=e.key==='ArrowDown'?(i+1)%L.length:(i<=0?L.length-1:i-1);L[i].focus();}
},true);
/* ---------- surveillance du module Offres ---------- */
var prevu=false;
function tout(){prevu=false;var w=document.getElementById('offresModule');if(!w)return;
  [].slice.call(w.querySelectorAll('article.offresCard')).forEach(function(c){try{decorer(c);}catch(e){globalThis.__mgtC&&globalThis.__mgtC(456,e)}});
  if(menu&&!document.body.contains(opener))fermer(false);}
function planifier(){if(prevu)return;prevu=true;(window.requestAnimationFrame||setTimeout)(tout);}
function brancher(){var w=document.getElementById('offresModule');if(!w){setTimeout(brancher,500);return;}
  new MutationObserver(function(L){for(var i=0;i<L.length;i++){var n=L[i].target;if(n.closest&&n.closest('.a12Head,.a12Line,.a12Menu'))continue;planifier();return;}}).observe(w,{childList:true,subtree:true,characterData:true});
  planifier();}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',brancher);else brancher();
window.MGT_A12_CARTES={version:VERSION,rafraichir:tout};
})();
