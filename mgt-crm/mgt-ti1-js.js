/* =====================================================================
   MGT CRM V4.6.9_TI1 — TÂCHES INTERNES DANS LE CALENDRIER (maquette validée le 26/11/2026)
   - Tâche interne NON terminée : rappel 🔁 chaque jour du lundi au samedi (jamais le dimanche), de sa date prévue (ou de sa création
     si elle n'a pas de date) jusqu'à aujourd'hui ; ⚠️ après la date prévue. Violet. Clic : fenêtre avec « ✓ Marquer terminée ».
   - « Terminée » (module Tâches ou calendrier) : la date et l'heure de réalisation sont DEMANDÉES (proposé : maintenant) ; la tâche
     apparaît une seule fois au calendrier à ce moment, barrée, et DISPARAÎT du module Tâches (le calendrier sert d'archive).
     Depuis Telegram (« ✓ Fait », AG1) : heure de l'appui, sans question. Rien n'est supprimé : statut « Termine », doneAt, heureFin.
   - « Rouvrir » depuis le calendrier : la tâche revient dans le module Tâches, les rappels reprennent.
   - Uniquement dans les vues du calendrier (semaine, jour, mois, année, impression) : les autres modules ne changent pas.
     Impression / PDF : tâches terminées oui, rappels non. Vue Année : tâches terminées seulement.
   - Enregistrement par le module des tâches internes lui-même (window.__tkInt) : synchronisation inchangée.
   ===================================================================== */
(function(){
'use strict';
var VERSION='V4.6.9_TI1',API=window.__tkInt,KEY='mgt_crm_taches_internes',LOCAL='mgtcrm_local_taches_internes'; /* GTM : tâches internes rangées dans GTM Groupe (Firebase) */
if(!API||typeof API.patch!=='function'){console.error('[TI1] module des tâches internes absent');return;}
var CATS={rapport:'Rapport',presentation:'Présentation',mailing:'Mailing',email:'Email',offre:'Offre',administrative:'Administratif',appel:'Appel',rappel:'Rappel',autre:'Autre'};
function h(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function load(){var v=[];try{var hh=window.parent;if(hh&&hh!==window&&typeof hh.getJSON==='function')v=hh.getJSON(KEY,[]);else v=JSON.parse(localStorage.getItem(LOCAL)||'[]');}catch(e){v=[];}return Array.isArray(v)?v:[];}
function signature(){return load().map(function(t){return [t&&t.id,t&&t.status,t&&t.date,t&&t.doneAt,t&&t.heureFin,t&&t.deleted,t&&t.updated].join('~');}).join('|');}
function iso(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function isoDe(v){if(!v)return '';try{var d=parseDateValue(v);return d?iso(d):'';}catch(e){var m=/^(\d{4})-(\d{2})-(\d{2})/.exec(String(v));return m?m[0]:'';}}
function fr(i){return i?i.slice(8,10)+'/'+i.slice(5,7)+'/'+i.slice(0,4):'';}
function hhmm(d){return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');}
function termine(t){return /termin/i.test(String(t.status||'').normalize('NFD').replace(/[̀-ͯ]/g,''));}
function annule(t){return /archiv/i.test(String(t.status||''));}
function visibles(){return load().filter(function(t){return t&&!t.deleted&&t.kind!=='template';});}
function lib(t){return CATS[t.type]||t.type||'Tâche';}
function peut(){try{return typeof window.CRM_CAN!=='function'||window.CRM_CAN('communication','edit');}catch(e){return true;}}
function court(v){v=String(v||'');return v.length>48?v.slice(0,47)+'…':v;}
function client(nom){var c={};c[fields.id]='__INTERNE__';c[fields.name]=nom||'Interne MGT';return c;}
/* ---------- éléments du calendrier ---------- */
var memo={k:null,L:null};
function elements(){var T=visibles(),k=signature()+'|'+iso(new Date());if(memo.k===k)return memo.L;var out=[],auj=iso(new Date());
  T.forEach(function(t){var base={client:client(),_from:'internal',_int:t,_ti:1,source:'interne',type:t.type,priority:t.priority,commercial:t.commercial||'',endTime:''};
    if(annule(t))return;
    if(termine(t)){var d=isoDe(t.doneAt)||isoDe(t.date);if(!d)return;out.push(Object.assign({},base,{client:client('✓ '+court(t.objective||lib(t))),eventId:'ti-f-'+t.id,_ti:'fait',date:d,startTime:t.heureFin||'',status:'Termine',objective:'✓ '+(t.objective||lib(t))}));return;}
    var debut=isoDe(t.date)||isoDe(t.created)||auj,fin=debut>auj?debut:auj,j=new Date(debut+'T12:00:00'),n=0;
    while(iso(j)<=fin&&n<400){var i=iso(j);if(j.getDay()!==0)out.push(Object.assign({},base,{client:client((i>debut?'⚠️ ':'')+'🔁 '+court(t.objective||lib(t))),eventId:'ti-r-'+t.id+'-'+i,_ti:'rappel',date:i,startTime:'',status:'En attente',objective:(i>debut?'⚠️ ':'')+'🔁 '+(t.objective||lib(t))}));j.setDate(j.getDate()+1);n++;}});
  memo={k:k,L:out};return out;}
function calAvec(L,opt){opt=opt||{};var E=elements();if(opt.rappels===false)E=E.filter(function(a){return a._ti==='fait';});return E.length?(L||[]).concat(E):(L||[]);}
/* ---------- module Tâches : une tâche interne TERMINÉE n'y apparaît plus (archivée au calendrier) ---------- */
var prevActions=window.__tkIntActions;
if(typeof prevActions==='function')window.__tkIntActions=function(){return prevActions.apply(this,arguments).filter(function(a){return !(a._int&&termine(a._int)&&!a._int.repeat);});}; /* GTM : une tâche répétée (chaque jour) reste visible pour être recréée */
/* ---------- « Terminée » : date et heure demandées ---------- */
var basePatch=API.patch.bind(API);
function rafraichir(){memo.k=null;try{if(window.MGT_CAL)MGT_CAL.invalidate();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(359,e)}try{var m=document.getElementById('calendarModule');if(m&&m.offsetParent&&typeof renderCalendar==='function')renderCalendar();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(360,e)}
  try{if(typeof renderTaskReminders==='function')renderTaskReminders();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(361,e)}}
async function finir(id,d,hr){await basePatch({_int:{id:id}},{status:'Termine'});await basePatch({_int:{id:id}},{date:d,doneAt:d,heureFin:hr||''});rafraichir();} /* GTM : enregistrements l'un après l'autre */
API.patch=async function(a,f){var id=a&&a._int&&a._int.id,t=id&&API.get(id);f=Object.assign({},f||{});var auto=f.__tiAuto;delete f.__tiAuto;
  if(t&&f.status==='Termine'&&!termine(t)){
    if(auto){var dt=new Date(auto);if(isNaN(dt))dt=new Date();finir(id,iso(dt),hhmm(dt));return;}
    demander(t);return;}
  var r=await basePatch(a,f);if(t&&f.status&&f.status!=='Termine'&&termine(t)){var x=API.get(id);if(x&&x.heureFin)await basePatch({_int:{id:id}},{heureFin:''});}rafraichir();return r;};
function fermer(){var m=document.getElementById('tiModal');if(m)m.remove();}
function boite(titre,corps,actions){fermer();var m=document.createElement('div');m.id='tiModal';m.setAttribute('role','dialog');m.setAttribute('aria-modal','true');m.setAttribute('aria-label',titre);
  m.innerHTML='<div class="tiBox"><div class="tiHead"><strong>'+h(titre)+'</strong><button type="button" data-ti="x" aria-label="Fermer">✕</button></div><div class="tiCorps">'+corps+'</div><div class="tiErr" id="tiErr" role="alert"></div><div class="tiAct">'+actions+'</div></div>';
  m.addEventListener('click',function(e){if(e.target===m||e.target.closest('[data-ti="x"]'))fermer();});document.body.appendChild(m);return m;}
function infos(t){return '<p class="tiNom">'+h(t.objective||lib(t))+'</p><p class="tiMeta">Tâche interne · '+h(lib(t))+(t.priority?' · priorité '+h(t.priority):'')+(t.date&&!termine(t)?' · prévue le '+fr(isoDe(t.date)):'')+'</p>';}
function demander(t){if(!peut()){try{toast('Droit insuffisant.');}catch(e){globalThis.__mgtC&&globalThis.__mgtC(362,e)}return;}var n=new Date();
  var m=boite('Tâche terminée',infos(t)+'<div class="tiRow"><label>Faite le<input type="date" id="tiDate" value="'+iso(n)+'" max="'+iso(n)+'"></label><label>à<input type="time" id="tiHeure" value="'+hhmm(n)+'"></label></div><p class="tiAide">Proposé : maintenant — modifiable. La tâche sera rangée au calendrier à ce moment et retirée du module Tâches.</p>',
    '<button type="button" data-ti="x">Annuler</button><button type="button" class="ok" data-ti="ok">✓ Confirmer</button>');
  m.querySelector('[data-ti="ok"]').onclick=function(){var d=m.querySelector('#tiDate').value,hr=m.querySelector('#tiHeure').value;
    if(!/^\d{4}-\d{2}-\d{2}$/.test(d)){m.querySelector('#tiErr').textContent='Indiquez la date.';return;}
    if(d>iso(new Date())){m.querySelector('#tiErr').textContent='La date ne peut pas être dans le futur.';return;}
    if(!/^\d{2}:\d{2}$/.test(hr)){m.querySelector('#tiErr').textContent='Indiquez l’heure.';return;}
    fermer();finir(t.id,d,hr);try{toast('Tâche terminée le '+fr(d)+' à '+hr+' : rangée au calendrier.');}catch(e){globalThis.__mgtC&&globalThis.__mgtC(363,e)}};
  setTimeout(function(){var x=m.querySelector('#tiDate');if(x)x.focus();},30);}
function ouvrir(a){var t=API.get(a._int&&a._int.id);if(!t)return;
  if(termine(t)){boite('Tâche interne terminée',infos(t)+'<p class="tiFait">✓ Faite le '+fr(isoDe(t.doneAt)||isoDe(t.date))+(t.heureFin?' à '+h(t.heureFin):'')+'</p>',
      (peut()?'<button type="button" data-ti="rouvrir">Rouvrir</button>':'')+'<button type="button" class="ok" data-ti="x">Fermer</button>');
    var b=document.querySelector('#tiModal [data-ti="rouvrir"]');if(b)b.onclick=async function(){if(!await MGT_DLG.confirmer('Rouvrir cette tâche ? Elle revient dans le module Tâches et ses rappels reprennent.'))return;fermer();API.patch({_int:{id:t.id}},{status:'En attente'});try{toast('Tâche rouverte.');}catch(e){globalThis.__mgtC&&globalThis.__mgtC(364,e)}};return;}
  boite('Rappel · tâche interne',infos(t)+(a.date>isoDe(t.date)&&isoDe(t.date)?'<p class="tiRetard">⚠️ En retard depuis le '+fr(isoDe(t.date))+'</p>':''),
    '<button type="button" data-ti="x">Fermer</button>'+(peut()?'<button type="button" class="ok" data-ti="fini">✓ Marquer terminée</button>':''));
  var f=document.querySelector('#tiModal [data-ti="fini"]');if(f)f.onclick=function(){demander(t);};}
/* clics sur un élément TI1 du calendrier : notre fenêtre (pas la fiche client / l'éditeur d'événement) */
function cible(e){var el=e.target&&e.target.closest&&e.target.closest('[data-event-id^="ti-"]');if(!el)return null;var id=el.getAttribute('data-event-id'),a=null;
  try{a=calendarActionMap[id];}catch(x){globalThis.__mgtC&&globalThis.__mgtC(365,x)}if(!a){var L=elements();for(var i=0;i<L.length;i++)if(L[i].eventId===id){a=L[i];break;}}return a;}
['click','dblclick','contextmenu'].forEach(function(ev){document.addEventListener(ev,function(e){var a=cible(e);if(!a)return;e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();if(ev!=='dblclick'||!document.getElementById('tiModal'))ouvrir(a);},true);});
document.addEventListener('keydown',function(e){if(e.key==='Escape'&&document.getElementById('tiModal'))fermer();if(e.key==='Enter'){var a=cible(e);if(a){e.preventDefault();e.stopPropagation();ouvrir(a);}}},true);
/* toutes les entrées du calendrier (clic, double-clic, appui tactile, clavier, aperçu) : un élément TI1 ouvre TOUJOURS la fenêtre TI1 */
function estTI(a){return !!(a&&(a._ti||/^ti-/.test(String(a.eventId||''))));}
function aTI(id){var L=elements();for(var i=0;i<L.length;i++)if(L[i].eventId===id)return L[i];return null;}
[['openTaskDetail',0],['openEventEditor',0],['showEventContext',1]].forEach(function(x){var nom=x[0],f=window[nom];if(typeof f!=='function')return;
  window[nom]=function(a){if(estTI(a)){if(!x[1]&&!document.getElementById('tiModal'))ouvrir(a);try{var tm=document.getElementById('taskDetailModal');if(tm)tm.hidden=true;}catch(e){globalThis.__mgtC&&globalThis.__mgtC(366,e)}return;}return f.apply(this,arguments);};});
if(typeof window.openTaskById==='function'){var oTB=window.openTaskById;window.openTaskById=function(id){if(/^ti-/.test(String(id||''))){var a=aTI(String(id));if(a)ouvrir(a);return;}return oTB.apply(this,arguments);};}
window.addEventListener('storage',function(e){if(e.key===LOCAL)rafraichir();});
window.MGT_TI1={version:VERSION,calAvec:calAvec,elements:elements,ouvrir:ouvrir,demander:demander,rafraichir:rafraichir};
})();
