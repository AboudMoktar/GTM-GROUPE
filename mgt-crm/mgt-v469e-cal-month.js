/* =====================================================================
   MGT CRM V4.6.9E — VUE MOIS ET VUE ANNEE
   Vue Mois (remplace l'affichage « phase 6 ») :
     - numero du jour, jour actuel (pastille orange), jour choisi (cadre), jours hors du mois
       attenues, numero de semaine (acces a la semaine) ;
     - 3 actions au plus par case (horaire + client, couleur deplacement / bureau, statut),
       puis « + n autres » ;
     - selection d'un jour par simple clic : detail du jour sous la grille (cartes Agenda),
       boutons « Voir la journee » et « + Ajouter » ; clic sur le numero : vue Jour ;
     - telephone (<= 480 px) : pastilles de couleur et nombre d'actions dans les cases, detail
       du jour selectionne sous la grille.
   Vue Annee (fenetre « Calendrier annuel », conservee - decision Q5) :
     - meme contenu, calcule une seule fois par annee au lieu d'une recherche par jour ;
     - ajout : nombre d'actions par mois, barre de charge, intensite par jour (periodes
       chargees), clic sur le nom du mois : vue Mois de ce mois.
   La date choisie est conservee entre toutes les vues. Lecture seule.
   ===================================================================== */
(function(){
'use strict';
var VERSION='V4.6.9E';
var previous=window.renderCalendar;
if(typeof previous!=='function'||!window.MGT_CAL_VIEWS){console.error('[CALENDRIER '+VERSION+'] rendu introuvable');return;}
var MOBILE_MAX=480, CAP=25, statusOf=MGT_CAL_VIEWS.statusOf;
function E(v){return esc(v==null?'':v);}
function mins(v){var m=/^(\d{1,2}):(\d{2})/.exec(String(v||'').trim());if(!m)return null;var h=+m[1],mi=+m[2];if(h>24||mi>59)return null;return Math.min(h*60+mi,1440);}
function startMin(a){return mins(a.startTime||a.start_time||a.time||a.heure||a.heureDebut||a.debut);}
function endMin(a){return mins(a.endTime||a.end_time||a.heureFin||a.fin);}
function hhmm(m){return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');}
var TERR=/visite|sav|install|livraison|depann|formation|demonstration|intervention|deplacement|tournee|salon|mission/;
function grp(a){return window.MGT_CAL_CAT?MGT_CAL_CAT.of(a):(TERR.test(norm(a.type||''))?'terrain':'bureau');}
function ICO(g){return window.MGT_CAL_CAT?MGT_CAL_CAT.icon(g):ICO(g);} /* revise V4.6.9F : 4 categories (Q2) */
function pretty(t){t=String(t||'Action').replace(/_/g,' ').toLowerCase();if(t==='sav')return 'SAV';return t.charAt(0).toUpperCase()+t.slice(1);}
function isMobile(){return window.innerWidth<=MOBILE_MAX;}
var isoMemo=new Map();
function isoOfStr(s){var r=isoMemo.get(s);if(r===undefined){var d=parseDateValue(s);r=d?dateIso(d):'';if(isoMemo.size>50000)isoMemo.clear();isoMemo.set(s,r);}return r;}
function query(){return((document.getElementById('calendarQuickSearch')||{}).value||'').trim().toLocaleLowerCase('fr');}
function bucket(days){var set=new Set(days.map(dateIso)),q=query(),f=MGT_CALF.values(),pil=!!(f.city||f.commercial),L=(window.MGT_TI1?MGT_TI1.calAvec(allPlanningActions()):allPlanningActions()),out=new Map();
  for(var i=0;i<L.length;i++){var a=L[i],iso=isoOfStr(actionMainDate(a));if(!iso||!set.has(iso))continue;
    if(pil&&!MGT_CALF.match(a.client,a))continue; if(norm(a.status).includes('archive'))continue;
    if(q&&![a.client&&a.client[fields.name],a.type,a.objective,a.priority,a.status,actionCommercial(a)].join(' ').toLocaleLowerCase('fr').includes(q))continue;
    var arr=out.get(iso);if(!arr){arr=[];out.set(iso,arr);}arr.push(a);}
  return out;}
/* ordre dans une journee : sans horaire d'abord, puis par heure de debut (ordre d'origine conserve a egalite) */
function ordered(list){return list.map(function(a,i){return {a:a,s:startMin(a),i:i};}).sort(function(x,y){var xs=x.s===null?-1:x.s,ys=y.s===null?-1:y.s;return xs-ys||x.i-y.i;});}

/* ---------- vue Mois ---------- */
var expanded=new Set();
function chip(x){var a=x.a;calendarActionMap[a.eventId]=a;var st=statusOf(a),g=grp(a);
  return '<div class="moEv mc-'+g+' mcSt-'+st.k+'" role="button" tabindex="0" data-event-id="'+E(a.eventId)+'" data-mc-ev="1" aria-label="'+E((x.s===null?'Journée':hhmm(x.s))+', '+pretty(a.type)+', '+(a.client[fields.name]||'')+', '+st.l)+'" title="'+E(pretty(a.type)+' — '+(a.client[fields.name]||'')+(a.objective?' — '+a.objective:''))+'">'+(x.s===null?'':'<b>'+hhmm(x.s)+'</b> ')+E(a.client[fields.name]||pretty(a.type))+'</div>';}
function card(x,sim){var a=x.a;calendarActionMap[a.eventId]=a;var st=statusOf(a),g=grp(a),e=endMin(a);if(x.s!==null&&(e===null||e<=x.s))e=Math.min(x.s+30,1440);
  return '<div class="mcCard mc-'+g+' mcSt-'+st.k+'" role="button" tabindex="0" data-event-id="'+E(a.eventId)+'" data-mc-ev="1" aria-label="'+E((x.s===null?'Toute la journée':hhmm(x.s)+'–'+hhmm(e))+', '+pretty(a.type)+', '+(a.client[fields.name]||'')+', '+st.l)+'"><div class="mcCardTime">'+(x.s===null?'<b>Journée</b>':'<b>'+hhmm(x.s)+'</b><span>'+hhmm(e)+'</span>')+'</div><div class="mcCardBody"><div class="mcCardName">'+E(a.client[fields.name]||'-')+'</div><div class="mcCardMeta"><span class="mcIco">'+ICO(g)+'</span> '+E(pretty(a.type))+' · '+E(actionCommercial(a))+'</div>'+(a.objective?'<div class="mcCardObj">'+E(a.objective)+'</div>':'')+'</div><div class="mcCardSide"><span class="mcBadge mcSt-'+st.k+'">'+E(st.l)+'</span>'+(sim?'<span class="mcSimTag">Simultané</span>':'')+'</div></div>';}
function simSet(items){var t=items.filter(function(x){return x.s!==null;}).map(function(x){var e=endMin(x.a);return {x:x,s:x.s,e:(e===null||e<=x.s)?x.s+30:e};}),out=new Set();
  for(var i=0;i<t.length;i++)for(var j=i+1;j<t.length;j++){if(t[i].s<t[j].e&&t[j].s<t[i].e){out.add(t[i].x);out.add(t[j].x);}}return out;}
function panel(day,list){var iso=dateIso(day),items=ordered(list),n=items.length,open=expanded.has(iso),show=open?items:items.slice(0,CAP),rest=items.slice(show.length),sim=simSet(items);
  return '<div class="moPanel" aria-live="polite"><div class="moPanelHead"><div class="moPanelTx"><strong>'+E(day.toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long'}))+'</strong><span class="mcCount">'+(n?n+' action'+(n>1?'s':''):'Aucune action')+'</span></div>'
    +'<span role="button" tabindex="0" class="moBtn" data-day-open="'+iso+'">Voir la journée</span><span role="button" tabindex="0" class="moBtn moBtnAdd" data-add-date="'+iso+'">+ Ajouter</span></div>'
    +'<div class="mcAgList">'+show.map(function(x){return card(x,sim.has(x));}).join('')
    +(rest.length?'<div class="mcAgMore" role="button" tabindex="0" data-mo-expand="'+iso+'" data-mc-hidden="'+E(rest.map(function(x){calendarActionMap[x.a.eventId]=x.a;return x.a.eventId;}).join(','))+'">Afficher les '+rest.length+' autres actions</div>':'')
    +(n?'':'<div class="mcEmpty moEmpty">Aucune action ce jour. Utilisez « + Ajouter » pour en programmer une.</div>')+'</div></div>';}
function monthView(){var year=pilotCalendarDate.getFullYear(),month=pilotCalendarDate.getMonth(),first=new Date(year,month,1),start=startOfWeek(first),last=new Date(year,month+1,0),end=addDays(startOfWeek(last),6),days=[];
  for(var d=new Date(start);d<=end;d=addDays(d,1))days.push(new Date(d));
  var by=bucket(days),mob=isMobile(),today=new Date(),sel=dateIso(pilotCalendarDate),total=0;
  days.forEach(function(d){if(d.getMonth()===month)total+=(by.get(dateIso(d))||[]).length;});
  var h='<div class="mcCal mcMonth'+(mob?' moMob':'')+'"><div class="mcBar"><span class="mcCount">'+total+' action'+(total>1?'s':'')+' ce mois-ci</span><span class="moHint">'+(mob?'Touchez un jour pour voir ses actions.':'Cliquez sur un jour pour voir ses actions ; sur son numéro pour ouvrir la journée.')+'</span></div>'
    +'<div class="moGrid" role="grid" aria-label="'+E(monthTitle(pilotCalendarDate))+'"><div class="moWkNumH" aria-hidden="true">Sem.</div>'+['Lun','Mar','Mer','Jeu','Ven','Sam','Dim'].map(function(x){return '<div class="moDow">'+x+'</div>';}).join('');
  for(var w=0;w<days.length;w+=7){var wk=days.slice(w,w+7);h+='<div class="moWkNum" role="button" tabindex="0" data-mo-week="'+dateIso(wk[0])+'" aria-label="Semaine '+weekNumber(wk[0])+'">S'+weekNumber(wk[0])+'</div>';
    wk.forEach(function(day){var iso=dateIso(day),list=by.get(iso)||[],items=ordered(list),n=items.length,out=day.getMonth()!==month,isT=sameDay(day,today),isS=iso===sel,we=day.getDay()===0||day.getDay()===6;
      var late=items.some(function(x){return statusOf(x.a).k==='late';});
      h+='<div class="moDay'+(out?' moOut':'')+(isT?' moToday':'')+(isS?' moSel':'')+(we?' moWe':'')+(n?' moHas':'')+'" role="gridcell" data-mo-select="'+iso+'" tabindex="0" aria-selected="'+isS+'" aria-label="'+E(day.toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long'}))+', '+(n?n+' action'+(n>1?'s':''):'aucune action')+(isT?', aujourd’hui':'')+'">'
        +'<div class="moHead">'+(mob?'<span class="moNum">'+day.getDate()+'</span>':'<span class="moNum" role="button" tabindex="0" data-day-open="'+iso+'" aria-label="Ouvrir la journée du '+E(day.toLocaleDateString('fr-FR',{day:'numeric',month:'long'}))+'">'+day.getDate()+'</span>')+(n&&mob?'<span class="moCnt">'+n+'</span>':'')+(late&&!mob?'<span class="moLate" title="Action en retard">●</span>':'')+'</div>';
      if(mob){h+='<div class="moMini">'+items.slice(0,3).map(function(x){var nm=(x.a.client&&x.a.client[fields.name])||pretty(x.a.type);return '<span class="moMiniEv mc-'+grp(x.a)+' mcSt-'+statusOf(x.a).k+'">'+E(nm)+'</span>';}).join('')+(n>3?'<span class="moMiniMore">+'+(n-3)+'</span>':'')+'</div>';} /* revise V4.6.9G1 : nom des actions au lieu des seules pastilles */
      else{h+='<div class="moList">'+items.slice(0,3).map(chip).join('')+(n>3?'<div class="moMore" role="button" tabindex="0" data-mo-select="'+iso+'" data-mc-hidden="'+E(items.slice(3).map(function(x){calendarActionMap[x.a.eventId]=x.a;return x.a.eventId;}).join(','))+'">+ '+(n-3)+' autre'+(n-3>1?'s':'')+'</div>':'')+'</div>';}
      h+='</div>';});}
  h+='</div>';
  var selDay=parseDateValue(sel)||first;
  h+=panel(selDay,by.get(sel)||(sel?bucket([selDay]).get(sel)||[]:[]));
  return h+'</div>';}

var stats={renders:0,lastMs:0};
function updateActive(){var m=document.getElementById('calendarModule');if(!m)return;var s=document.getElementById('calendarMode'),cur=(s&&s.value)||String(pilotCalendarMode||'');var b=m.querySelectorAll('.lot1Views button');for(var i=0;i<b.length;i++)b[i].classList.toggle('lot1Active',b[i].getAttribute('data-mode')===cur);}
function core(){var el=document.getElementById('planningCalendar');if(!el)return;var t0=performance.now();calendarActionMap={};var title=document.getElementById('calendarTitle');if(title)title.textContent=monthTitle(pilotCalendarDate);
  el.innerHTML=monthView();bind(el);stats.renders++;stats.lastMs=Math.round((performance.now()-t0)*10)/10;}
var render=function(){var mode=pilotCalendarMode||'week';if(mode!=='month')return previous.apply(this,arguments);
  window.__p7cal=1;try{core();}finally{window.__p7cal=0;}try{updateActive();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(176,e)}try{if(window.__p7visCount)window.__p7visCount();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(177,e)}};
render.__p7=1;render.__mgtCalMonth=VERSION;
window.renderCalendar=render;

/* ---------- interactions de la vue Mois (capture : traitees ici seulement) ---------- */
function setMode(m,d){if(d)pilotCalendarDate=d;pilotCalendarMode=m;var s=document.getElementById('calendarMode');if(s)s.value=m;renderCalendar();}
function select(iso){var d=parseDateValue(iso);if(!d)return;var keepMonth=d.getMonth()===pilotCalendarDate.getMonth()&&d.getFullYear()===pilotCalendarDate.getFullYear();pilotCalendarDate=d;renderCalendar();
  if(!keepMonth)return;var el=document.querySelector('#planningCalendar .moDay[data-mo-select="'+iso+'"]');if(el&&document.activeElement&&document.activeElement.closest&&document.activeElement.closest('#planningCalendar'))try{el.focus({preventScroll:true});}catch(e){globalThis.__mgtC&&globalThis.__mgtC(178,e)}
  if(isMobile()){var p=document.querySelector('#planningCalendar .moPanel');if(p&&p.getBoundingClientRect().top>window.innerHeight-80)try{p.scrollIntoView({behavior:'smooth',block:'start'});}catch(e){globalThis.__mgtC&&globalThis.__mgtC(179,e)}}}
function act(t,kind){var a;
  if((a=t.closest('[data-mc-ev]'))){var x=calendarActionMap[a.dataset.eventId];if(!x)return true;if(kind==='dbl'){var tm=document.getElementById('taskDetailModal');if(tm)tm.hidden=true;showEventContext(x);openEventEditor(x);}else openTaskDetail(x);return true;}
  if(kind==='dbl'){if((a=t.closest('[data-mo-select]'))){setMode('day',parseDateValue(a.dataset.moSelect));return true;}return false;}
  if((a=t.closest('[data-add-date]'))){openEventEditor(null,a.dataset.addDate);return true;}
  if((a=t.closest('[data-day-open]'))){setMode('day',parseDateValue(a.dataset.dayOpen)||new Date());return true;}
  if((a=t.closest('[data-mo-week]'))){setMode('week',parseDateValue(a.dataset.moWeek));return true;}
  if((a=t.closest('[data-mo-expand]'))){expanded.add(a.dataset.moExpand);renderCalendar();return true;}
  if((a=t.closest('[data-mo-select]'))){select(a.dataset.moSelect);return true;}
  return false;}
function inMonth(t){return t&&t.closest&&t.closest('.mcMonth');}
function bind(el){if(el.__moBound)return;el.__moBound=true;
  el.addEventListener('click',function(e){if(!inMonth(e.target))return;if(window.__p7tapAt&&Date.now()-window.__p7tapAt<700&&e.target.closest('[data-mc-ev]')){e.stopPropagation();return;}if(act(e.target,'click')){e.preventDefault();}e.stopPropagation();},true);
  el.addEventListener('dblclick',function(e){if(!inMonth(e.target))return;if(act(e.target,'dbl'))e.preventDefault();e.stopPropagation();},true);
  el.addEventListener('keydown',function(e){var t=e.target;if(!inMonth(t))return;
    if(t.classList&&t.classList.contains('moDay')&&/^Arrow(Left|Right|Up|Down)$/.test(e.key)){var d=parseDateValue(t.dataset.moSelect),k={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7}[e.key];e.preventDefault();e.stopPropagation();var nd=addDays(d,k);pilotCalendarDate=nd;renderCalendar();var c=document.querySelector('#planningCalendar .moDay[data-mo-select="'+dateIso(nd)+'"]');if(c)try{c.focus();}catch(x){globalThis.__mgtC&&globalThis.__mgtC(180,x)}return;}
    if(e.key!=='Enter'&&e.key!==' ')return;if(t.getAttribute('role')!=='button'&&t.getAttribute('role')!=='gridcell')return;e.stopPropagation();if(act(t,'click'))e.preventDefault();},true);}

/* ---------- vue Annee : meme contenu, calcule une fois par annee ---------- */
var yCache={key:null,map:null};
function yearMap(){var L=(window.MGT_TI1?MGT_TI1.calAvec(allPlanningActions(),{rappels:false}):allPlanningActions()),key=annualYear+'|'+(window.MGT_CAL?MGT_CAL.state().ver:0)+'|'+L.length;
  if(yCache.key===key&&yCache.list===L)return yCache.map;var m=new Map();
  for(var i=0;i<L.length;i++){var a=L[i],iso=isoOfStr(actionMainDate(a));if(!iso||+iso.slice(0,4)!==annualYear)continue;var arr=m.get(iso);if(!arr){arr=[];m.set(iso,arr);}arr.push(a);}
  m.forEach(function(arr){arr.sort(function(a,b){return String(a.type).localeCompare(String(b.type),'fr');});});
  yCache={key:key,list:L,map:m};return m;}
var baseDayActions=window.annualDayActions;
if(typeof baseDayActions==='function'){window.annualDayActions=function(iso){var m=yearMap();if(String(iso).slice(0,4)!==String(annualYear))return baseDayActions.apply(this,arguments);return (m.get(String(iso))||[]).slice();};}
var baseAnnual=window.renderAnnualCalendar;
function decorateYear(){var body=document.getElementById('annualCalendarBody');if(!body)return;var m=yearMap(),per=Array.from({length:12},function(){return 0;});
  m.forEach(function(arr,iso){per[+iso.slice(5,7)-1]+=arr.length;});var max=Math.max.apply(null,per)||1;
  body.querySelectorAll('.miniMonth').forEach(function(sec){var k=+String(sec.id).replace('annualMonth','');var head=sec.querySelector('.miniMonthHead');if(!head||head.querySelector('.mcYrCount'))return;
    head.setAttribute('role','button');head.setAttribute('tabindex','0');head.setAttribute('data-mc-year-month',String(k));head.setAttribute('title','Ouvrir ce mois dans le calendrier');
    head.insertAdjacentHTML('beforeend','<span class="mcYrCount">'+per[k]+' action'+(per[k]>1?'s':'')+'</span><span class="mcYrBar" aria-hidden="true"><i style="width:'+Math.round(per[k]/max*100)+'%"></i></span>');});
  body.querySelectorAll('[data-annual-date]').forEach(function(b){var n=(m.get(b.dataset.annualDate)||[]).length;if(n)b.setAttribute('data-mc-heat',n>=6?'3':n>=3?'2':'1');});
  var hdr=body.querySelector('.annualMiniHeader');if(hdr&&!hdr.querySelector('.mcYrLegend'))hdr.insertAdjacentHTML('beforeend','<div class="mcYrLegend" aria-hidden="true">Activité : <i data-l="1"></i>1–2 <i data-l="2"></i>3–5 <i data-l="3"></i>6 et plus par jour</div>');}
if(typeof baseAnnual==='function'){window.renderAnnualCalendar=function(){var r=baseAnnual.apply(this,arguments);try{decorateYear();}catch(e){console.warn('[CALENDRIER] année',e);}return r;};}
document.addEventListener('click',function(e){var h=e.target.closest&&e.target.closest('#annualCalendarBody [data-mc-year-month]');if(!h)return;e.stopPropagation();var k=+h.dataset.mcYearMonth;
  try{closePanel('annualCalendarModal');}catch(x){var md=document.getElementById('annualCalendarModal');if(md)md.hidden=true;}
  try{openModule('calendar');}catch(x){globalThis.__mgtC&&globalThis.__mgtC(181,x)}setMode('month',new Date(annualYear,k,1));},true);
document.addEventListener('keydown',function(e){if(e.key!=='Enter'&&e.key!==' ')return;var h=e.target.closest&&e.target.closest('#annualCalendarBody [data-mc-year-month]');if(!h)return;e.preventDefault();h.click();},true);

/* ---------- barre d'outils (ordinateur) : boutons Annee / Apercu / Imprimer / PDF ----------
   Defaut present depuis la V4.5.3 : la barre « phase 6 » recree ces boutons sans les relier
   (seule la barre mobile les reconnecte). Ils sont relies ici aux MEMES fonctions existantes ;
   si un autre raccordement existe deja (telephone), il reste seul a agir. */
var TB={annualCalendarBtn:function(){openAnnualCalendar();},
  calPreviewBtn:function(){CalendrierPreview.open();},
  calPrintBtn:function(){CalendrierPreview.open();setTimeout(function(){CalendrierPreview.print();},200);},
  calPdfBtn:function(){CalendrierPreview.open();setTimeout(function(){CalendrierPreview.exportPdf();},200);}};
document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('#annualCalendarBtn,#calPreviewBtn,#calPrintBtn,#calPdfBtn');if(!b||b.onclick)return;var f=TB[b.id];if(!f)return;
  try{f();}catch(x){console.warn('[CALENDRIER] '+b.id,x);}});

window.MGT_CAL_MONTH={version:VERSION,render:render,stats:function(){return Object.assign({},stats);},yearMap:yearMap,_previous:previous};
})();
