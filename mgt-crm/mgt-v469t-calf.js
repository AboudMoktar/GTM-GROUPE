/* =====================================================================
   MGT CRM V4.6.9T — FILTRES DU CALENDRIER (barre)
   Barre sous la legende : « Commercial » (Tous / chaque commercial), « Ville »,
   bouton « Mes actions » (commercial de la personne connectee), « Effacer ».
   ===================================================================== */
(function(){
'use strict';
var F=window.MGT_CALF; if(!F){console.error('[CALENDRIER V4.6.9T] noyau des filtres absent');return;}
function $(id){return document.getElementById(id);}
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(m){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m];});}
function meNames(){var n=[]; try{if(typeof syncUser==='function') n.push(syncUser());}catch(e){globalThis.__mgtC&&globalThis.__mgtC(241,e)} try{if(window.CRM_USER){n.push(CRM_USER.full_name);n.push(CRM_USER.username);}}catch(e){globalThis.__mgtC&&globalThis.__mgtC(242,e)} return n.map(function(x){return String(x||'').trim();}).filter(Boolean);}
function actions(){try{return allPlanningActions();}catch(e){return [];}}
function lists(){
  var com={}, city={};
  actions().forEach(function(a){var k=F.comOf(a); if(!k) return; var kk=F.key(k); if(!com[kk]) com[kk]=k;});
  (typeof CLIENTS!=='undefined'&&Array.isArray(CLIENTS)?CLIENTS:[]).forEach(function(c){var v=F.cityOf(c); if(v){var kk=F.key(v); if(!city[kk]) city[kk]=v;}});
  var sort=function(o){return Object.keys(o).map(function(k){return o[k];}).sort(function(a,b){return a.localeCompare(b,'fr',{sensitivity:'base'});});};
  return {com:sort(com),city:sort(city)};
}
function me(L){var names=meNames(); for(var i=0;i<names.length;i++){var k=F.key(names[i]); var hit=L.com.find(function(x){return F.key(x)===k;}); if(hit) return hit;} return names[0]||'';}
function opts(list,cur,all,extra){var v=F.values()[cur], has=!v||list.some(function(x){return F.key(x)===F.key(v);})||(extra&&v===extra);
  return '<option value="">'+esc(all)+'</option>'+list.map(function(x){return '<option value="'+esc(x)+'"'+(F.key(x)===F.key(v)?' selected':'')+'>'+esc(x)+'</option>';}).join('')
    +(extra?'<option value="'+esc(extra)+'"'+(v===extra?' selected':'')+'>'+esc(extra)+'</option>':'')+(has?'':'<option value="'+esc(v)+'" selected>'+esc(v)+' (aucune action)</option>');}
var bar=null;
function build(){
  bar=document.createElement('div'); bar.id='calFltBar'; bar.className='calFlt'; bar.setAttribute('role','group'); bar.setAttribute('aria-label','Filtres du calendrier');
  bar.innerHTML='<label class="cfF"><span>Commercial</span><select id="calFltCom"></select></label>'
    +'<label class="cfF"><span>Ville</span><select id="calFltCity"></select></label>'
    +'<button type="button" class="cfBtn" id="calFltMe" aria-pressed="false">Mes actions</button>'
    +'<button type="button" class="cfBtn cfClear" id="calFltClear" hidden>Effacer les filtres</button>'
    +'<span class="cfState" id="calFltState" aria-live="polite"></span>';
  bar.addEventListener('change',function(e){var t=e.target; if(t.id==='calFltCom') F.set('commercial',t.value); else if(t.id==='calFltCity') F.set('city',t.value); else return; apply();});
  bar.addEventListener('click',function(e){var b=e.target.closest('button'); if(!b) return;
    if(b.id==='calFltMe'){var L=lists(), m=me(L), cur=F.values().commercial; F.set('commercial',cur&&F.key(cur)===F.key(m)?'':m); apply(); return;}
    if(b.id==='calFltClear'){F.clear(); apply(); try{$('calFltCom').focus({preventScroll:true});}catch(x){globalThis.__mgtC&&globalThis.__mgtC(243,x)} return;}});
  /* la liste est recalculee a l'ouverture (nouvelles actions) */
  bar.addEventListener('pointerdown',function(e){if(e.target.tagName==='SELECT') fill();},true);
  bar.addEventListener('focusin',function(e){if(e.target.tagName==='SELECT') fill();});
}
function fill(){if(!bar) return; var L=lists(), v=F.values();
  var c=$('calFltCom'), y=$('calFltCity');
  var hc=opts(L.com,'commercial','Tous les commerciaux',null), hy=opts(L.city,'city','Toutes les villes',null);
  if(c&&c.getAttribute('data-h')!==hc){c.innerHTML=hc; c.setAttribute('data-h',hc);} if(y&&y.getAttribute('data-h')!==hy){y.innerHTML=hy; y.setAttribute('data-h',hy);}
  var m=me(L), on=!!(v.commercial&&m&&F.key(v.commercial)===F.key(m)), act=!!(v.commercial||v.city);
  var mb=$('calFltMe'); mb.setAttribute('aria-pressed',String(on)); mb.classList.toggle('on',on); mb.title=m?'Afficher seulement les actions de '+m:'Utilisateur inconnu';
  $('calFltClear').hidden=!act; bar.classList.toggle('active',act);
  $('calFltState').textContent=act?'Filtre actif : '+[v.commercial?'commercial « '+v.commercial+' »':'',v.city?'ville « '+v.city+' »':''].filter(Boolean).join(', '):'';
}
function place(){var lg=$('p7Legend'), panel=lg&&lg.parentNode; if(!panel) return false; if(!bar) build(); if(bar.parentNode!==panel||bar.previousSibling!==lg) lg.after(bar); return true;}
function apply(){fill(); try{if(typeof window.renderCalendar==='function') window.renderCalendar();}catch(e){console.warn('[CALENDRIER] filtres',e);} ensure(); yearRefresh();}
function ensure(){if(place()) fill();}
/* apres chaque rendu du calendrier : barre en place et a jour */
(function(){var base=window.renderCalendar; if(typeof base!=='function') return; var w=function(){var r=base.apply(this,arguments); try{ensure();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(244,e)} return r;}; for(var k in base) try{w[k]=base[k];}catch(e){globalThis.__mgtC&&globalThis.__mgtC(245,e)} w.__mgtCalFlt=1; window.renderCalendar=w; try{renderCalendar=w;}catch(e){globalThis.__mgtC&&globalThis.__mgtC(246,e)}})();
/* vue Annee (fenetre) : memes filtres */
(function(){var ba=window.annualActions; if(typeof ba!=='function') return; var w=function(){var L=ba.apply(this,arguments)||[]; return L.filter(function(a){return F.match(a.client,a);});}; w.__mgtCalFlt=1; window.annualActions=w; try{annualActions=w;}catch(e){globalThis.__mgtC&&globalThis.__mgtC(247,e)}})();
function yearRefresh(){var md=$('annualCalendarModal'); if(md&&!md.hidden&&typeof window.renderAnnualCalendar==='function') try{window.renderAnnualCalendar();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(248,e)}}
document.addEventListener('mgt-crm-user-ready',function(){try{ensure();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(249,e)}});
setTimeout(function(){try{ensure();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(250,e)}},0);
window.MGT_CALF.ui={ensure:ensure,fill:fill,lists:lists,me:function(){return me(lists());}};
})();
