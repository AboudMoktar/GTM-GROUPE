/* =====================================================================
   MGT CRM V4.7.0_VI13 — module SAV : liste claire et rapide à lire
   - ouverture sur « Toutes » (plus de filtre « À faire » appliqué d'office) ;
   - raccourcis de filtre (Toutes, À faire, En retard, Urgentes, Terminées, Annulées) à la place des 4 grandes tuiles ;
   - liste groupée : En retard → À venir et en cours (plus proche d'abord) → Terminées (plus récente d'abord) → Annulées ;
   - téléphone : recherche + bouton « Filtres » (les filtres ne remplissent plus l'écran).
   Affichage seulement : filtres, fiche, exports et données du module SAV inchangés.
   ===================================================================== */
(function(){
'use strict';
var VERSION='V4.7.0_VI13';
function $(id){return document.getElementById(id);}
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(m){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m];});}
function SAV(){return window.MGT_SAV||null;}
function ST(){var s=SAV();return s&&s.state;}
function open(iv){return iv.statut==='planifiee'||iv.statut==='en_cours';}
function isLate(iv){try{return SAV().isLate(iv);}catch(e){return false;}}
function fr(d){d=String(d||'');return /^\d{4}-\d{2}-\d{2}/.test(d)?d.slice(8,10)+'/'+d.slice(5,7):d;}
function yr(d){return String(d||'').slice(0,4);}
function typeLab(iv){try{return SAV().typeLabel(iv);}catch(e){return iv.type||'';}}
var LBL={late:'En retard',planifiee:'Planifiée',en_cours:'En cours',terminee:'Terminée',annulee:'Annulée'};
function stKey(iv){return isLate(iv)?'late':(iv.statut||'planifiee');}
/* 1) ouverture sur « Toutes » */
var started=false;
function initState(){var st=ST();if(!st||started)return;started=true;if(st.statut==='open'&&!st.q&&!st.urg)st.statut='';}
/* « Réinitialiser » revient à « Toutes » */
document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('#savModule #svReset');if(!b)return;var st=ST();if(!st)return;e.preventDefault();e.stopImmediatePropagation();
  Object.assign(st,{q:'',statut:'',type:'',tech:'',client:'',from:'',to:'',sort:'dateDesc',limit:100,urg:false});LIMIT_DONE=20;try{SAV().render();}catch(x){globalThis.__mgtC&&globalThis.__mgtC(419,x)}},true);
/* 2) raccourcis */
var CHIPS=[['all','Toutes'],['open','À faire'],['late','En retard'],['urg','Urgentes'],['terminee','Terminées'],['annulee','Annulées']];
function activeChip(st){if(st.urg)return 'urg';if(!st.statut)return 'all';return st.statut;}
function chipsHtml(rows,st){var n={all:rows.length,open:0,late:0,urg:0,terminee:0,annulee:0};rows.forEach(function(x){var iv=x.iv;if(open(iv))n.open++;if(isLate(iv))n.late++;if(open(iv)&&iv.priorite==='urgente')n.urg++;if(iv.statut==='terminee')n.terminee++;if(iv.statut==='annulee')n.annulee++;});
  var a=activeChip(st);return CHIPS.map(function(c){return '<button type="button" class="sv13Chip'+(c[0]===a?' on':'')+(c[0]==='late'&&n.late?' bad':'')+'" data-sv13-chip="'+c[0]+'" aria-pressed="'+(c[0]===a)+'">'+c[1]+' <b>'+n[c[0]]+'</b></button>';}).join('');}
document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-sv13-chip]');if(!b)return;var st=ST();if(!st)return;var k=b.getAttribute('data-sv13-chip');
  st.urg=k==='urg';st.statut=k==='all'?'':k==='urg'?'open':k;st.limit=100;if(k!=='terminee')LIMIT_DONE=20;try{SAV().render();}catch(x){globalThis.__mgtC&&globalThis.__mgtC(420,x)}});
/* 3) liste groupée */
var LIMIT_DONE=20;
function matricules(x){var ms=(x.ms&&x.ms.length?x.ms:[x.m]).filter(Boolean);var s=ms.map(function(m){return m.serial||'';}).filter(Boolean);return s.length?s[0]+(s.length>1?' +'+(s.length-1):''):'';}
function rowHtml(x){var iv=x.iv,k=stKey(iv),d=k==='terminee'?(iv.dateFin||iv.date):iv.date,mat=matricules(x);
  return '<div class="sv13Row k-'+k+'" role="button" tabindex="0" data-sv-open="'+esc(iv.id)+'" data-sv-cid="'+esc(x.cid)+'" aria-label="'+esc(x.client+' — '+LBL[k]+' — '+fr(d)+(mat?' — '+mat:''))+'">'
   +'<span class="sv13Bar" aria-hidden="true"></span>'
   +'<span class="sv13D"><b>'+esc(fr(d))+'</b><small>'+esc(yr(d))+'</small></span>'
   +'<span class="sv13Cl"><b>'+esc(x.client)+'</b><small>'+esc(x.ville||'')+'</small></span>'
   +'<span class="sv13Mx">'+(mat?'<code>'+esc(mat)+'</code>':'<code class="none">—</code>')+'<small>'+esc([(x.ms&&x.ms.length>1?(x.ms.length+' machines'):(x.m&&(x.m.commercial||x.m.model))||''),typeLab(iv)].filter(Boolean).join(' · '))+(iv.priorite==='urgente'&&open(iv)?' · <i>Urgente</i>':'')+'</small></span>'
   +'<span class="sv13St k-'+k+'">'+LBL[k]+'<em> · '+esc(fr(d))+'</em></span>'
   +'<span class="sv13Te">'+esc([iv.technicien||'',iv.id].filter(Boolean).join(' · '))+'</span>'
   +'<span class="sv13Ch" aria-hidden="true">›</span></div>';}
function groupsHtml(list){var late=[],todo=[],done=[],ann=[];list.forEach(function(x){var iv=x.iv;if(isLate(iv))late.push(x);else if(open(iv))todo.push(x);else if(iv.statut==='terminee')done.push(x);else ann.push(x);});
  var asc=function(a,b){return String(a.iv.date||'').localeCompare(String(b.iv.date||''));},desc=function(a,b){return String(b.iv.dateFin||b.iv.date||'').localeCompare(String(a.iv.dateFin||a.iv.date||''));};
  late.sort(asc);todo.sort(asc);done.sort(desc);ann.sort(desc);
  var g=function(cls,title,rows,extra){if(!rows.length)return '';return '<section class="sv13G '+cls+'"><h3>'+title+' <i>'+rows.length+'</i></h3><div class="sv13L">'+rows.map(rowHtml).join('')+(extra||'')+'</div></section>';};
  var doneShown=done.slice(0,LIMIT_DONE),more=done.length>doneShown.length?'<button type="button" class="sv13More" data-sv13-more>Afficher les terminées plus anciennes ('+(done.length-doneShown.length)+')</button>':'';
  return g('g-late','En retard',late)+g('g-todo','À venir et en cours',todo)+g('g-done','Terminées',doneShown,more).replace('<i>'+doneShown.length+'</i>','<i>'+done.length+'</i>')+g('g-ann','Annulées',ann);}
document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-sv13-more]');if(!b)return;LIMIT_DONE+=50;render();});
/* 4) téléphone : bouton « Filtres » */
function activeFilters(st){return ['type','tech','client','from','to'].filter(function(k){return st[k];}).length;}
document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('#sv13Filt');if(!b)return;var t=document.querySelector('#savModule .svTools');if(!t)return;var on=!t.classList.contains('sv13FOpen');t.classList.toggle('sv13FOpen',on);b.setAttribute('aria-expanded',String(on));});
/* rendu : à chaque mise à jour de la liste du module */
var busy=false;
function render(){var s=SAV(),st=ST(),host=$('savModule');if(!s||!st||!host||busy)return;var kp=$('svKpis'),res=$('svResult');if(!kp||!res)return;busy=true;
  try{var rows=[];try{rows=s.all();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(421,e)}var list=[];try{list=s.filtered();}catch(e){list=rows;}if(st.urg)list=list.filter(function(x){return x.iv.priorite==='urgente';});
    var ch=$('sv13Chips');if(!ch){ch=document.createElement('div');ch.id='sv13Chips';ch.className='sv13Chips';ch.setAttribute('role','group');ch.setAttribute('aria-label','Filtrer par statut');kp.insertAdjacentElement('afterend',ch);}ch.innerHTML=chipsHtml(rows,st);
    var tools=host.querySelector('.svTools');if(tools&&!$('sv13Filt')){var bt=document.createElement('button');bt.type='button';bt.id='sv13Filt';bt.className='svBtn sv13Filt';bt.setAttribute('aria-expanded','false');bt.textContent='Filtres';var se=tools.querySelector('.svSearch');if(se)se.insertAdjacentElement('afterend',bt);else tools.insertBefore(bt,tools.firstChild);}
    var nf=activeFilters(st),fb=$('sv13Filt');if(fb)fb.textContent='Filtres'+(nf?' ('+nf+')':'');
    var gr=$('sv13Groups');if(!gr){gr=document.createElement('div');gr.id='sv13Groups';gr.className='sv13Groups';res.insertAdjacentElement('afterend',gr);}
    gr.innerHTML=list.length?groupsHtml(list):'';
    res.innerHTML='<b>'+list.length+'</b> intervention'+(list.length>1?'s':'')+(list.length!==rows.length?' sur '+rows.length:'');
    res.__sv13txt=res.innerHTML;
    host.classList.add('sv13On');}
  catch(e){console.warn('[SAV VI13]',e);}finally{busy=false;}}
function hook(){var res=$('svResult');if(!res||res.__sv13)return !!res;res.__sv13=1;initState();
  new MutationObserver(function(){if(busy||res.innerHTML===res.__sv13txt)return;render();}).observe(res,{childList:true,characterData:true,subtree:true});
  try{SAV().render();}catch(e){render();}return true;}
/* le module SAV construit sa page à la première ouverture */
(function wait(){var host=$('savModule');if(!host){setTimeout(wait,300);return;}
  initState();new MutationObserver(function(){if($('svResult')&&!$('svResult').__sv13)hook();}).observe(host,{childList:true});if($('svResult'))hook();})();
window.MGT_VI13={version:VERSION,render:render};
})();
