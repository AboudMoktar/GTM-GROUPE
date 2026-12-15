/* =====================================================================
   MGT CRM V4.7.0_VI11B — (1) Accueil : « Le parcours client » (cercle sur ordinateur et sur téléphone ; un appui = ouverture)
                          (2) Calendrier annuel façon Excel (12 colonnes × 31 jours, n° de semaine le lundi).
   Affichage seulement : aucune donnée écrite, aucun appel réseau. Les clics passent par les tuiles et les fonctions
   existantes (mêmes droits, même navigation) ; les compteurs reprennent les règles des modules (aucun montant).
   ===================================================================== */
(function(){
'use strict';
var VERSION='V4.7.0_VI11B';
function $(id){return document.getElementById(id);}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function nz(s){return String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();}
function ico(k){try{return window.MGT_ICO?MGT_ICO.svg(k):'';}catch(e){return '';}}
var EXTRA={clients:'<circle cx="9" cy="8" r="3.5"/><circle cx="17" cy="9" r="2.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M15 14.2a5 5 0 0 1 6.5 4.8"/>',
  camion:'<path d="M3 6h11v10H3zM14 9h4l3 3v4h-7"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>',
  boucle:'<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>'};
function svg(k){if(EXTRA[k])return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" focusable="false" aria-hidden="true">'+EXTRA[k]+'</svg>';return ico(k);}
var GC={};function g(name){if(typeof window[name]!=='undefined')return window[name];if(name in GC)return GC[name];try{var v=window.__gtmGlob(name);if(typeof v==='function'||name==='fields')GC[name]=v;return v;}catch(e){return undefined;}} /* lecture des globales du CRM (const / let de premier niveau) */
function todayIso(){var d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function plural(n,s,p){return n+' '+(n>1?(p||s+'s'):s);}

/* =========================== 1) ACCUEIL =========================== */
var MODS=[
 {id:'cal',home:'[data-home-module="calendar"]',l:'Calendrier',k:'calendrier',c:'cal',step:'→ offre'},
 {id:'off',home:'[data-home-module="offres"]',l:'Offres',k:'offre',c:'off',step:'→ facture'},
 {id:'fac',home:'[data-home-module="billing"]',l:'Facturation',k:'facture',c:'fac',step:'→ SAV'},
 {id:'sav',home:'[data-home-module="sav"]',l:'SAV',k:'sav',c:'sav',step:'→ parc'},
 {id:'mac',home:'[data-home-module="machines"]',l:'Parc machines',k:'machine',c:'mac',step:'→ visite'}];
var TOOLS=[{home:'[data-home-module="stock"]',l:'Listing',k:'liste',d:'Articles et prix'},{home:'[data-cf-home]',l:'Commandes fournisseurs',k:'camion',d:'Suivi fournisseurs'},{home:'[data-ni-home]',l:'Importer des notes',k:'note',d:'Photos et PDF'}];
function tile(sel){var h=$('mgtHomeDashboard');var t=h&&h.querySelector('.mgtHomeGrid '+sel);if(!t||t.hidden)return null;var d=getComputedStyle(t).display;return d==='none'?null:t;}
/* --- compteurs (règles des modules existants) --- */
function stats(){var S={cli:0,cal:0,rdv:[],off:0,rel:0,relRefs:[],fac:0,facLate:0,sav:0,savLate:0,mac:0,tk:0,tkLate:0},T=todayIso();
  var C=g('CLIENTS')||[];S.cli=C.length;
  try{var vm=g('validMachines');C.forEach(function(c){S.mac+=(vm?vm(c):(c.Machines||[])).length;});}catch(e){globalThis.__mgtC&&globalThis.__mgtC(382,e)}
  /* calendrier : actions du jour non terminées (même liste que le calendrier) */
  try{var A=g('allPlanningActions')(),AD=g('actionDays'),AMD=g('actionMainDate');A.forEach(function(a){if(a._gone)return;var s=nz(a.status);if(s.indexOf('termine')>=0||s.indexOf('realise')>=0||s.indexOf('archive')>=0)return;if(AD(a)===0){S.cal++;S.rdv.push(a);}});
    S.rdv.sort(function(a,b){return String(a.startTime||'99').localeCompare(String(b.startTime||'99'));});}catch(e){globalThis.__mgtC&&globalThis.__mgtC(383,e)}
  /* offres : actives (même règle que les relances) ; à relancer = relance dépassée ou du jour */
  try{var OE=g('offerEntries')(),act=g('isActiveOffer'),lv=g('offerRelanceLevel');OE.forEach(function(x){var o=x.offer;if(act&&!act(o))return;var v=nz(o.validation);if(v.indexOf('refus')>=0||o.factureId)return;S.off++;var L=lv?lv(o):'';if(L==='depassee'||L==='aujourdhui'){S.rel++;if(S.relRefs.length<2)S.relRefs.push(o.offerId||String(x.client[g('fields').name]||''));}});}catch(e){globalThis.__mgtC&&globalThis.__mgtC(384,e)}
  /* facturation : reste dû ou statut « impayé » (règle de la Situation de paiement) ; en retard = plus de 30 jours */
  try{C.forEach(function(c){(c.Factures||[]).forEach(function(f){var a=Number(f.amount||0)||0,p=Number(f.paid||0)||0;if(Math.max(0,a-p)>0.0005||nz(f.status).indexOf('impay')>=0){S.fac++;var d=String(f.date||'').slice(0,10);if(d&&(new Date(T)-new Date(d))/864e5>30)S.facLate++;}});});}catch(e){globalThis.__mgtC&&globalThis.__mgtC(385,e)}
  /* SAV : planifiées ou en cours ; en retard = règle du module SAV */
  try{if(window.MGT_SAV&&MGT_SAV.all){MGT_SAV.all().forEach(function(r){var iv=r.iv||r;var st=iv.statut;if(st==='planifiee'||st==='en_cours'){S.sav++;try{if(MGT_SAV.isLate(iv))S.savLate++;}catch(e){globalThis.__mgtC&&globalThis.__mgtC(386,e)}}});}}catch(e){globalThis.__mgtC&&globalThis.__mgtC(387,e)}
  /* tâches & rappels : mêmes règles que les onglets « À traiter » et « En retard » du module */
  try{var A2=g('allPlanningActions')().filter(function(a){return !g('isFieldVisit')(a)&&!a._gone;});try{A2=A2.concat(window.__tkIntActions?window.__tkIntActions():[]);}catch(e){globalThis.__mgtC&&globalThis.__mgtC(388,e)}
    A2.forEach(function(a){var s=nz(a.status||'En attente');if(s.indexOf('archive')>=0||s.indexOf('termine')>=0||s.indexOf('realise')>=0)return;S.tk++;var d=g('actionDays')(a);if(d!==null&&d<0)S.tkLate++;});}catch(e){globalThis.__mgtC&&globalThis.__mgtC(389,e)}
  return S;}
function info(m,S){switch(m.id){
  case 'cal':return {b:S.cal,s:S.cal?plural(S.cal,'action')+' aujourd’hui':'Rien de prévu aujourd’hui',d:'Visites, relances, interventions planifiées'};
  case 'off':return {b:S.off,bad:false,s:plural(S.off,'offre')+' en cours'+(S.rel?' · '+S.rel+' à relancer':''),d:'Devis envoyés, suivi, classement'};
  case 'fac':return {b:S.fac,bad:S.facLate>0,s:S.fac?plural(S.fac,'facture')+' à encaisser'+(S.facLate?' · '+S.facLate+' de plus de 30 j':''):'Aucune facture à encaisser',d:'Factures, lettrage, situation de paiement'};
  case 'sav':return {b:S.sav,bad:S.savLate>0,s:S.sav?plural(S.sav,'intervention')+' ouverte'+(S.sav>1?'s':'')+(S.savLate?' · '+S.savLate+' en retard':''):'Aucune intervention ouverte',d:'Pannes, interventions, pièces'};
  case 'mac':return {b:S.mac,s:plural(S.mac,'machine')+' enregistrée'+(S.mac>1?'s':''),d:'Parc installé chez les clients'};}}
var sel='off',built=false,lastS=null;
function hubHtml(S,mob){var avail=MODS.filter(function(m){return tile(m.home);}),N=avail.length,R=38;
  var h='<div class="hubTitle"><strong>Le parcours client</strong><small>'+(mob?'touchez un module pour l’ouvrir':'tout part de la fiche client · cliquez un module pour l’ouvrir')+'</small></div><div class="hubStage">';
  var pts=avail.map(function(m,n){var a=(-90+n*360/Math.max(N,1))*Math.PI/180;return {x:50+R*Math.cos(a),y:50+R*Math.sin(a),a:a};});
  h+='<svg class="hubLinks" viewBox="0 0 100 100" aria-hidden="true"><defs><marker id="mgtHubAr" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="4" markerHeight="4" orient="auto"><path d="M0 0L10 5 0 10z"/></marker></defs>';
  avail.forEach(function(m,n){h+='<line class="hubSpoke" data-hub-l="'+m.id+'" style="--c:var(--hub-'+m.c+')" x1="50" y1="50" x2="'+pts[n].x.toFixed(2)+'" y2="'+pts[n].y.toFixed(2)+'"/>';});
  if(N>1)avail.forEach(function(m,n){var a1=pts[n].a+0.36,a2=pts[n].a+2*Math.PI/N-0.36;h+='<path class="hubArc" marker-end="url(#mgtHubAr)" d="M'+(50+R*Math.cos(a1)).toFixed(2)+' '+(50+R*Math.sin(a1)).toFixed(2)+' A'+R+' '+R+' 0 0 1 '+(50+R*Math.cos(a2)).toFixed(2)+' '+(50+R*Math.sin(a2)).toFixed(2)+'"/>';});
  h+='</svg>';
  var cl=tile('[data-home-module="clients"]');
  h+='<button type="button" class="hubCenter" data-hub-go="[data-home-module=&quot;clients&quot;]"'+(cl?'':' disabled')+' aria-label="Ouvrir Clients ('+S.cli+' fiches)">'+svg('clients')+'<b>Clients</b><small>'+plural(S.cli,'fiche')+'</small></button>';
  avail.forEach(function(m,n){var I=info(m,S);h+='<button type="button" class="hubNode'+(m.id===sel?' on':'')+'" data-hub-id="'+m.id+'" data-hub-go="'+esc(m.home)+'" style="left:'+pts[n].x.toFixed(2)+'%;top:'+pts[n].y.toFixed(2)+'%;--c:var(--hub-'+m.c+')" aria-label="Ouvrir '+esc(m.l)+' — '+esc(I.s)+'">'+svg(m.k)+'<span>'+esc(m.l)+'</span><em class="'+(I.bad?'bad':'')+'">'+I.b+'</em></button>';
    if(N>1){var am=pts[n].a+Math.PI/N,r2=R+9;h+='<span class="hubStep" style="left:'+(50+r2*Math.cos(am)).toFixed(2)+'%;top:'+(50+r2*Math.sin(am)).toFixed(2)+'%">'+m.step+'</span>';}});
  h+='</div>';var cur=avail.filter(function(m){return m.id===sel;})[0]||avail[0];
  if(cur&&!mob){var I=info(cur,S);h+='<div class="hubTip" style="--c:var(--hub-'+cur.c+')" aria-live="polite"><b>'+esc(cur.l)+'</b><p>'+esc(I.s)+'<br>'+esc(I.d)+'</p><button type="button" class="hubOpen" data-hub-go="'+esc(cur.home)+'">Ouvrir le module →</button></div>';}
  return h;}
function rowHtml(go,c,k,t,sub,n,bad){return '<button type="button" class="hubRow" data-hub-go="'+esc(go)+'" style="--c:var(--hub-'+c+')"><span class="hubRowIc">'+svg(k)+'</span><span class="hubRowTx"><b>'+esc(t)+'</b><small>'+esc(sub)+'</small></span><span class="hubRowN'+(bad?' bad':'')+'">'+n+'</span></button>';}
function sideHtml(S){var h='<div class="hubBox"><h3>'+svg('caseCochee')+' Aujourd’hui</h3>';var any=false;
  if(tile('[data-home-module="tasks"]')){any=true;h+=rowHtml('[data-home-module="tasks"]','tsk','caseCochee','Tâches & Rappels',S.tk?plural(S.tk,'à traiter','à traiter')+(S.tkLate?' · '+S.tkLate+' en retard':''):'Rien à traiter',S.tk,S.tkLate>0);}
  if(tile('[data-home-module="calendar"]')){any=true;var names=S.rdv.slice(0,2).map(function(a){return (a.startTime?a.startTime+' ':'')+String((a.client&&a.client[g('fields').name])||a.objective||a.type||'');}).join(' · ');h+=rowHtml('[data-home-module="calendar"]','cal','calendrier','Rendez-vous du jour',names||'Aucun rendez-vous aujourd’hui',S.cal,false);}
  if(tile('[data-home-module="offres"]')){any=true;h+=rowHtml('[data-home-module="offres"]','off','offre','Offres à relancer',S.relRefs.join(' · ')||'Aucune relance due',S.rel,false);}
  if(!any)h+='<p class="hubEmpty">Aucun module disponible.</p>';
  h+='</div>';var tl=TOOLS.filter(function(t){return tile(t.home);});
  if(tl.length)h+='<div class="hubBox"><h3>'+svg('liste')+' Outils</h3><div class="hubTools">'+tl.map(function(t){return '<button type="button" class="hubTool" data-hub-go="'+esc(t.home)+'">'+svg(t.k)+'<span>'+esc(t.l)+'</span><small>'+esc(t.d)+'</small></button>';}).join('')+'</div></div>';
  return h;}
function mobCircleHtml(S){var h='<div class="hubMain">'+hubHtml(S,true)+'</div>';
  if(tile('[data-home-module="tasks"]'))h+='<div class="hubSec">Aujourd’hui</div><div class="hubPath">'+stepHtml('[data-home-module="tasks"]','tsk','caseCochee','Tâches & Rappels',S.tk?plural(S.tk,'à traiter','à traiter')+(S.tkLate?' · '+S.tkLate+' en retard':''):'Rien à traiter',S.tk,S.tkLate>0)+'</div>';
  var tl=TOOLS.filter(function(t){return tile(t.home);});
  if(tl.length)h+='<div class="hubSec">Outils</div><div class="hubTools">'+tl.map(function(t){return '<button type="button" class="hubTool" data-hub-go="'+esc(t.home)+'">'+svg(t.k)+'<span>'+esc(t.l)+'</span><small>'+esc(t.d)+'</small></button>';}).join('')+'</div>';
  return h;}
function mobHtml(S){var cl=tile('[data-home-module="clients"]');var h='';
  h+='<button type="button" class="hubMHub" data-hub-go="[data-home-module=&quot;clients&quot;]"'+(cl?'':' disabled')+'><span class="hubMHubIc">'+svg('clients')+'</span><span><b>Clients</b><small>'+plural(S.cli,'fiche')+' · au cœur du parcours</small></span><span class="hubChev" aria-hidden="true">›</span></button>';
  if(tile('[data-home-module="tasks"]'))h+='<div class="hubSec">Aujourd’hui</div><div class="hubPath">'+stepHtml('[data-home-module="tasks"]','tsk','caseCochee','Tâches & Rappels',S.tk?plural(S.tk,'à traiter','à traiter')+(S.tkLate?' · '+S.tkLate+' en retard':''):'Rien à traiter',S.tk,S.tkLate>0)+'</div>';
  var avail=MODS.filter(function(m){return tile(m.home);});
  if(avail.length){h+='<div class="hubSec">Le parcours client</div><div class="hubPath">'+avail.map(function(m){var I=info(m,S);return stepHtml(m.home,m.c,m.k,m.l,I.s,I.b,I.bad);}).join('')+'<div class="hubLoop">'+svg('boucle')+' le parc installé ramène de nouvelles visites</div></div>';}
  var tl=TOOLS.filter(function(t){return tile(t.home);});
  if(tl.length)h+='<div class="hubSec">Outils</div><div class="hubTools">'+tl.map(function(t){return '<button type="button" class="hubTool" data-hub-go="'+esc(t.home)+'">'+svg(t.k)+'<span>'+esc(t.l)+'</span><small>'+esc(t.d)+'</small></button>';}).join('')+'</div>';
  return h;}
function stepHtml(go,c,k,t,sub,n,bad){return '<button type="button" class="hubStep2" data-hub-go="'+esc(go)+'" style="--c:var(--hub-'+c+')"><span class="hubDot">'+svg(k)+'</span><span class="hubStepTx"><b>'+esc(t)+'</b><small>'+esc(sub)+'</small></span><span class="hubBd'+(bad?' bad':'')+'">'+n+'</span><span class="hubChev" aria-hidden="true">›</span></button>';}
var MQ=window.matchMedia?matchMedia('(max-width:760px)'):null;
function isMob(){return !!(MQ&&MQ.matches);}
function render(){var home=$('mgtHomeDashboard');if(!home)return;var grid=home.querySelector('.mgtHomeGrid');if(!grid)return;
  var hub=$('mgtHub');if(!hub){hub=document.createElement('section');hub.id='mgtHub';hub.setAttribute('aria-label','Le parcours client');grid.parentNode.insertBefore(hub,grid);}
  var S=stats();lastS=S;var mob=isMob();hub.setAttribute('data-hub-mode',mob?'mob':'pc');
  hub.innerHTML=mob?'<div class="hubMob hubMobC">'+mobCircleHtml(S)+'</div>':'<div class="hubPc"><div class="hubMain">'+hubHtml(S)+'</div><div class="hubSide">'+sideHtml(S)+'</div></div>';
  if(!home.classList.contains('mgtHubOn'))home.classList.add('mgtHubOn');built=true;refocus();}
var lastGo=null,lastAt=0;
function go(sel){var t=tile(sel);if(t){lastGo=sel;lastAt=Date.now();t.click();}}
window.addEventListener('click',function(e){var t=e.target&&e.target.closest&&e.target.closest('#mgtHomeDashboard .mgtHomeGrid > *');if(!t)return;var all=MODS.map(function(m){return m.home;}).concat(TOOLS.map(function(x){return x.home;}),['[data-home-module="clients"]','[data-home-module="tasks"]']);for(var i=0;i<all.length;i++){try{if(t.matches(all[i])){lastGo=all[i];lastAt=Date.now();return;}}catch(x){globalThis.__mgtC&&globalThis.__mgtC(390,x)}}},true);
/* retour à l'accueil : le focus clavier revient sur l'élément qui a ouvert le module (la tuile d'origine est cachée) */
function refocus(){if(!lastGo||Date.now()-lastAt>3600000||isMob())return;var ae=document.activeElement;if(ae&&ae!==document.body&&ae.offsetParent!==null)return;var hub=$('mgtHub');if(!hub)return;var b=[].slice.call(hub.querySelectorAll('[data-hub-go]')).filter(function(x){return x.getAttribute('data-hub-go')===lastGo&&x.offsetParent!==null;})[0];if(b)try{b.focus({preventScroll:true});}catch(e){globalThis.__mgtC&&globalThis.__mgtC(391,e)}}
document.addEventListener('click',function(e){var hub=$('mgtHub');if(!hub||!hub.contains(e.target))return;var b=e.target.closest('[data-hub-go]');if(!b||b.disabled)return;
  /* ordinateur : un clic sur un module ouvre le module (le résumé s’affiche au survol / au focus) */
  e.preventDefault();go(b.getAttribute('data-hub-go'));});
function setSel(id){if(!id||id===sel||isMob())return;sel=id;var hub=$('mgtHub');if(!hub||!lastS)return;
  hub.querySelectorAll('.hubNode').forEach(function(n){n.classList.toggle('on',n.getAttribute('data-hub-id')===id);});
  var m=MODS.filter(function(x){return x.id===id;})[0],tip=hub.querySelector('.hubTip');if(m&&tip){var I=info(m,lastS);tip.style.setProperty('--c','var(--hub-'+m.c+')');tip.innerHTML='<b>'+esc(m.l)+'</b><p>'+esc(I.s)+'<br>'+esc(I.d)+'</p><button type="button" class="hubOpen" data-hub-go="'+esc(m.home)+'">Ouvrir le module →</button>';}
  hub.querySelectorAll('.hubSpoke').forEach(function(l){l.classList.toggle('on',l.getAttribute('data-hub-l')===id);});}
window.addEventListener('keydown',function(e){if(e.key==='Escape')setTimeout(function(){var h=$('mgtHomeDashboard');if(h&&getComputedStyle(h).display!=='none')refocus();},150);},true);
document.addEventListener('mouseover',function(e){var n=e.target.closest&&e.target.closest('#mgtHub .hubNode');if(n)setSel(n.getAttribute('data-hub-id'));});
document.addEventListener('focusin',function(e){var n=e.target.closest&&e.target.closest('#mgtHub .hubNode');if(n)setSel(n.getAttribute('data-hub-id'));});
var tmr=0;function later(ms){clearTimeout(tmr);tmr=setTimeout(function(){try{var h=$('mgtHomeDashboard');if(h&&getComputedStyle(h).display!=='none')render();}catch(e){console.warn('[ACCUEIL]',e);}},ms||120);}
function watchHome(){var h=$('mgtHomeDashboard');if(!h||h.__vi11)return !!h;h.__vi11=1;
  new MutationObserver(function(){if(getComputedStyle(h).display!=='none')later(80);}).observe(h,{attributes:true,attributeFilter:['style','class','hidden']});
  /* la grille d’origine peut être reconstruite (droits, autres couches) : on se recale */
  new MutationObserver(function(m){if(m.some(function(x){return x.target!==$('mgtHub')&&!($('mgtHub')&&$('mgtHub').contains(x.target));}))later(150);}).observe(h,{childList:true,subtree:true,attributes:true,attributeFilter:['style','hidden','data-lot5-hidden']});
  later(60);return true;}
if(MQ){var mqf=function(){later(30);};if(MQ.addEventListener)MQ.addEventListener('change',mqf);else if(MQ.addListener)MQ.addListener(mqf);}
document.addEventListener('mgt-crm-user-ready',function(){later(300);});
window.addEventListener('focus',function(){later(200);});
setInterval(function(){var h=$('mgtHomeDashboard');if(h&&getComputedStyle(h).display!=='none'&&!document.hidden)later(10);},60000);

/* =================== 2) CALENDRIER ANNUEL FAÇON EXCEL =================== */
var MOIS=['Janv.','Févr.','Mars','Avr.','Mai','Juin','Juil.','Août','Sept.','Oct.','Nov.','Déc.'],JL='DLMMJVS';
var MQX=window.matchMedia?matchMedia('(max-width:760px)'):null;
function xlMob(){return !!(MQX&&MQX.matches);}
var XS={mode:'q',q:0};try{var sv=localStorage.getItem('mgtXlMode');if(sv==='q'||sv==='an')XS.mode=sv;}catch(e){globalThis.__mgtC&&globalThis.__mgtC(392,e)}
function yr(){try{return g('annualYear')||new Date().getFullYear();}catch(e){return new Date().getFullYear();}}
function isoOf(y,m,d){return y+'-'+String(m+1).padStart(2,'0')+'-'+String(d).padStart(2,'0');}
function wkOf(dt){try{var W=g('weekNumber');if(W)return W(dt);}catch(e){globalThis.__mgtC&&globalThis.__mgtC(393,e)}var d=new Date(Date.UTC(dt.getFullYear(),dt.getMonth(),dt.getDate()));var n=d.getUTCDay()||7;d.setUTCDate(d.getUTCDate()+4-n);var y=new Date(Date.UTC(d.getUTCFullYear(),0,1));return Math.ceil(((d-y)/864e5+1)/7);}
function dayActs(iso){try{var f=window.annualDayActions||g('annualDayActions');return f?f(iso)||[]:[];}catch(e){return [];}}
function cls(a){try{return g('annualClass')(a);}catch(e){return 'visite';}}
function hol(iso){try{return g('holidayForDate')(iso)||[];}catch(e){return [];}}
function aLabel(a){var n='';try{n=a.client&&a.client[g('fields').name]||'';}catch(e){globalThis.__mgtC&&globalThis.__mgtC(394,e)}return [a.type,a.objective&&a.objective!==a.type?a.objective:'',n].filter(Boolean).join(' — ');}
var LEG='<span class="xlLg"><i class="xlSw fe"></i>Jour férié</span><span class="xlLg"><i class="xlSw co"></i>Congé</span><span class="xlLg"><i class="xlSw we"></i>Week-end</span><span class="xlLg"><i class="xlPt visite"></i>Visite / autre action</span><span class="xlLg"><i class="xlPt sav"></i>SAV</span><span class="xlLg"><i class="xlSw ev"></i>Salon / événement</span><span class="xlLg"><b class="xlWkS">S12</b>n° de semaine (le lundi)</span>';
function monthHtml(y,m,map,per,max){var td=todayIso(),h='<section class="miniMonth xlMonth" id="annualMonth'+m+'" data-xl-m="'+m+'"><div class="miniMonthHead xlHead" role="button" tabindex="0" data-mc-year-month="'+m+'" title="Ouvrir ce mois dans le calendrier"><strong>'+MOIS[m]+'</strong><span class="xlY">'+y+'</span><span class="mcYrCount">'+plural(per[m],'action')+'</span><span class="mcYrBar" aria-hidden="true"><i style="width:'+Math.round(per[m]/max*100)+'%"></i></span></div><div class="xlDays">';
  var notes=[];
  for(var d=1;d<=31;d++){var dt=new Date(y,m,d);if(dt.getMonth()!==m){h+='<div class="xlDay vide" aria-hidden="true"></div>';continue;}
    var iso=isoOf(y,m,d),w=dt.getDay(),acts=dayActs(iso),H=hol(iso),c=['xlDay'],n=acts.length,ev=false,co=false,dots='',kinds={};
    acts.forEach(function(a){var k=cls(a);if(k==='conge')co=true;else if(k==='special'){ev=true;notes.push({d:d,t:aLabel(a)});}else kinds[k]=(kinds[k]||0)+1;});
    if(w===1)c.push('lu');if(w===6)c.push('sa');if(w===0)c.push('su');if(H.length)c.push('fe');if(co)c.push('co');if(iso===td)c.push('td');
    ['visite','sav'].forEach(function(k){for(var i=0;i<Math.min(kinds[k]||0,3);i++)dots+='<i class="xlPt '+k+'"></i>';});
    var more=(kinds.visite||0)+(kinds.sav||0)>3?'<span class="xlMore">+</span>':'';
    var tip=[dt.toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long'})+(w===1?' · S'+wkOf(dt):'')].concat(H.map(function(x){return 'Jour férié : '+x.label;})).concat(acts.slice(0,6).map(aLabel)).concat(n>6?['… '+(n-6)+' autre(s)']:[]).join('\n');
    var heat=n?(n>=6?'3':n>=3?'2':'1'):'';
    h+=(w===1?'<div class="xlDayW">':'')+'<div class="'+c.join(' ')+'" role="button" tabindex="0" data-annual-date="'+iso+'"'+(heat?' data-mc-heat="'+heat+'"':'')+' title="'+esc(tip)+'" aria-label="'+esc(tip.replace(/\n/g,' — '))+'"><span class="xlN">'+d+'</span><span class="xlJ">'+JL[w]+'</span><span class="xlDots">'+dots+more+'</span>'+(ev?'<span class="xlEv" aria-hidden="true"></span>':'')+'</div>'+(w===1?'<button type="button" class="xlWk" data-annual-month="'+m+'" data-annual-week="'+wkOf(dt)+'" aria-label="Semaine '+wkOf(dt)+'">S'+wkOf(dt)+'</button></div>':'');} /* V4.7.1_A2 : bouton de semaine à côté de la case */
  h+='</div><div class="xlNotes">'+(notes.length?'<b>Événements</b>'+notes.slice(0,3).map(function(x){return '<span title="'+esc(x.d+' — '+x.t)+'">'+x.d+' '+esc(x.t)+'</span>';}).join('')+(notes.length>3?'<span class="xlNMore">+ '+(notes.length-3)+' autre(s)</span>':''):'')+'</div></section>';
  return h;}
function xlRender(){var body=$('annualCalendarBody');if(!body)return;var y=yr(),per=[0,0,0,0,0,0,0,0,0,0,0,0],map=null;
  try{map=window.MGT_CAL_MONTH&&MGT_CAL_MONTH.yearMap?MGT_CAL_MONTH.yearMap():null;}catch(e){globalThis.__mgtC&&globalThis.__mgtC(395,e)}
  if(map)map.forEach(function(arr,iso){if(+iso.slice(0,4)===y)per[+iso.slice(5,7)-1]+=arr.length;});else for(var m=0;m<12;m++)for(var d=1;d<=31;d++)per[m]+=dayActs(isoOf(y,m,d)).length;
  var max=Math.max.apply(null,per)||1;
  var hdr=body.querySelector('.annualMiniHeader');if(hdr){var lg=hdr.querySelector('.annualLegend');if(lg){lg.classList.add('xlLegend');lg.innerHTML=LEG;}var ol=hdr.querySelector('.mcYrLegend');if(ol)ol.remove();}
  var old=body.querySelector('.annualMiniGrid');var mob=xlMob();
  if(XS.q===null||XS.q===undefined||XS.y!==y){XS.y=y;var now=new Date();XS.q=now.getFullYear()===y?Math.floor(now.getMonth()/3):0;}
  var html='<div class="annualMiniGrid xlYear" data-xl-mode="'+(mob?XS.mode:'pc')+'" data-xl-q="'+XS.q+'">';for(var k=0;k<12;k++)html+=monthHtml(y,k,map,per,max);html+='</div>';
  var bar='';if(mob)bar='<div class="xlBar" role="toolbar" aria-label="Affichage"><div class="xlSeg"><button type="button" data-xl-mode="q" class="'+(XS.mode==='q'?'on':'')+'">Trimestre</button><button type="button" data-xl-mode="an" class="'+(XS.mode==='an'?'on':'')+'">Année</button></div>'+(XS.mode==='q'?'<div class="xlQs">'+[0,1,2,3].map(function(i){return '<button type="button" data-xl-q="'+i+'" class="'+(XS.q===i?'on':'')+'">T'+(i+1)+'</button>';}).join('')+'</div>':'<div class="xlHint">Touchez un mois pour l’ouvrir en trimestre</div>')+'</div>';
  var ob=body.querySelector('.xlBar');if(ob)ob.remove();
  if(old)old.outerHTML=bar+html;else body.insertAdjacentHTML('beforeend',bar+html);
  var g2=body.querySelector('.xlYear');if(mob&&XS.mode==='an'&&g2)g2.querySelectorAll('[data-mc-year-month]').forEach(function(hd){var m=hd.getAttribute('data-mc-year-month');hd.removeAttribute('data-mc-year-month');hd.setAttribute('data-xl-open-q',String(Math.floor(+m/3)));hd.setAttribute('title','Ouvrir ce trimestre');});
  var box=$('annualCalendarModal');if(box)box.classList.add('xlOn');}
var baseRA=window.renderAnnualCalendar;
if(typeof baseRA==='function'){var wrapped=function(){var r=baseRA.apply(this,arguments);try{var md=$('annualCalendarModal');if(md&&!md.hidden)xlRender();}catch(e){console.warn('[CALENDRIER ANNUEL]',e);}return r;};
  for(var kk in baseRA)try{wrapped[kk]=baseRA[kk];}catch(e){globalThis.__mgtC&&globalThis.__mgtC(396,e)}wrapped.__vi11=1;window.renderAnnualCalendar=wrapped;try{renderAnnualCalendar=wrapped;}catch(e){globalThis.__mgtC&&globalThis.__mgtC(397,e)}}
function bodyClick(e){var body=$('annualCalendarBody');if(!body||!body.contains(e.target))return;var t=e.target;
  var md=t.closest('[data-xl-mode]');if(md&&md.tagName==='BUTTON'){XS.mode=md.getAttribute('data-xl-mode');try{localStorage.setItem('mgtXlMode',XS.mode);}catch(x){globalThis.__mgtC&&globalThis.__mgtC(398,x)}xlRender();return;}
  var q=t.closest('button[data-xl-q]');if(q){XS.q=+q.getAttribute('data-xl-q');xlRender();return;}
  var oq=t.closest('[data-xl-open-q]');if(oq){XS.mode='q';XS.q=+oq.getAttribute('data-xl-open-q');try{localStorage.setItem('mgtXlMode','q');}catch(x){globalThis.__mgtC&&globalThis.__mgtC(399,x)}xlRender();return;}
  var wk=t.closest('.xlWk[data-annual-week]');if(wk){e.stopPropagation();try{g('renderAnnualWeekDetail')(+wk.getAttribute('data-annual-month'),+wk.getAttribute('data-annual-week'));var dd=$('annualDayDetail');if(dd&&dd.firstChild)dd.scrollIntoView({block:'nearest',behavior:'smooth'});}catch(x){globalThis.__mgtC&&globalThis.__mgtC(400,x)}return;}
  var dy=t.closest('.xlDay[data-annual-date]');if(dy){try{(window.renderAnnualDateDetail||g('renderAnnualDateDetail'))(dy.getAttribute('data-annual-date'));}catch(x){globalThis.__mgtC&&globalThis.__mgtC(401,x)}}}
document.addEventListener('click',bodyClick);
document.addEventListener('keydown',function(e){if(e.key!=='Enter'&&e.key!==' ')return;var t=e.target;if(!t.closest)return;
  var d=t.closest('#annualCalendarBody .xlDay[data-annual-date]');if(d&&t===d){e.preventDefault();d.click();return;}
  var oq=t.closest('#annualCalendarBody [data-xl-open-q]');if(oq&&t===oq){e.preventDefault();oq.click();}});
/* « Aller au mois » : sur téléphone en trimestre, affiche le trimestre du mois */
document.addEventListener('change',function(e){if(!e.target||e.target.id!=='annualMonthJump'||!xlMob()||e.target.value==='')return;XS.mode='q';XS.q=Math.floor(+e.target.value/3);xlRender();},true);
if(MQX){var mf=function(){var md=$('annualCalendarModal');if(md&&!md.hidden)xlRender();};if(MQX.addEventListener)MQX.addEventListener('change',mf);else if(MQX.addListener)MQX.addListener(mf);}

function start(){if(!watchHome()){var n=0,t=setInterval(function(){if(watchHome()||++n>40)clearInterval(t);},250);}}
window.MGT_VI11={version:VERSION,stats:stats,renderHome:render,renderYear:xlRender,state:function(){return {mode:XS.mode,q:XS.q,hub:built,lastGo:lastGo,mob:isMob()};}};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();
