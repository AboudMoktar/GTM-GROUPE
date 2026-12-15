/* =====================================================================
   MGT CRM V4.6.9D — VUES JOUR ET SEMAINE, AGENDA MOBILE
   - Plage horaire 07:00–21:00, etendue automatiquement a l'action la plus matinale ou la
     plus tardive affichee (decision Q1) : plus aucune action horaire invisible.
   - Placement proportionnel calcule sans mesure de la page (unite = hauteur d'une heure,
     variable CSS --mcH), chevauchements en colonnes, actions courtes compactes.
   - Jour : en-tete (date, jour, nombre d'actions, « + Nouvelle action »), « Toute la journee »,
     chronologie ; chaque bloc montre horaire, client, type, commercial et statut.
   - Semaine : 7 colonnes, jour actuel et jour choisi signales, section « Toute la journee »,
     acces direct a un jour, « +n » au-dela de 2 actions simultanees.
   - Deux presentations : Grille ou Agenda (liste par jour). Telephone (<= 480 px) : la
     Semaine s'ouvre en Agenda (decision Q7) ; le choix est memorise sur l'appareil.
   - Vue Mois : inchangee (rendu V4.6.9C) ; modernisee en V4.6.9E.
   Lecture seule : aucune donnee modifiee. Statuts harmonises a l'affichage uniquement.
   ===================================================================== */
(function(){
'use strict';
var VERSION='V4.6.9D';
var previous=window.renderCalendar;
if(typeof previous!=='function'){console.error('[CALENDRIER '+VERSION+'] rendu introuvable');return;}
var MOBILE_MAX=480, DEF_START=7, DEF_END=21, WEEK_LANES=2;

/* ---------- outils ---------- */
function E(v){return esc(v==null?'':v);}
function mins(v){var m=/^(\d{1,2}):(\d{2})/.exec(String(v||'').trim());if(!m)return null;var h=+m[1],mi=+m[2];if(h>24||mi>59)return null;return Math.min(h*60+mi,1440);}
function startMin(a){return mins(a.startTime||a.start_time||a.time||a.heure||a.heureDebut||a.debut);}
function endMin(a){return mins(a.endTime||a.end_time||a.heureFin||a.fin);}
function hhmm(m){m=Math.max(0,Math.min(1440,m));return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');}
var TERR=/visite|sav|install|livraison|depann|formation|demonstration|intervention|deplacement|tournee|salon|mission/;
function grp(a){return window.MGT_CAL_CAT?MGT_CAL_CAT.of(a):(TERR.test(norm(a.type||''))?'terrain':'bureau');}
function ICO(g){return window.MGT_CAL_CAT?MGT_CAL_CAT.icon(g):ICO(g);} /* revise V4.6.9F : 4 categories (Q2) */
function pretty(t){t=String(t||'Action').replace(/_/g,' ').toLowerCase();if(t==='sav')return 'SAV';return t.charAt(0).toUpperCase()+t.slice(1);}
function isMobile(){return window.innerWidth<=MOBILE_MAX;}
function store(k,v){try{if(v===undefined)return localStorage.getItem(k);localStorage.setItem(k,v);}catch(e){return null;}}
/* statut affiche (aucune donnee reecrite) */
function statusOf(a){var s=norm(a.status||'');
  if(s.includes('realise')||s.includes('termine')) return {k:'done',l:'Terminé'};
  if(s.includes('report')) return {k:'later',l:'Reporté'};
  var d=actionDays(a); if(d!==null&&d<0) return {k:'late',l:'En retard'};
  if(s.includes('cours')) return {k:'doing',l:'En cours'};
  return {k:'todo',l:'À faire'};}

/* ---------- donnees : regroupement par jour (memes filtres que le calendrier) ---------- */
var isoMemo=new Map();
function isoOfStr(s){var r=isoMemo.get(s);if(r===undefined){var d=parseDateValue(s);r=d?dateIso(d):'';if(isoMemo.size>50000)isoMemo.clear();isoMemo.set(s,r);}return r;}
function query(){return((document.getElementById('calendarQuickSearch')||{}).value||'').trim().toLocaleLowerCase('fr');}
function bucket(days){var set=new Set(days.map(dateIso)),q=query(),f=MGT_CALF.values(),pil=!!(f.city||f.commercial),L=(window.MGT_TI1?MGT_TI1.calAvec(allPlanningActions()):allPlanningActions()),out=new Map();
  for(var i=0;i<L.length;i++){var a=L[i],iso=isoOfStr(actionMainDate(a));if(!iso||!set.has(iso))continue;
    if(pil&&!MGT_CALF.match(a.client,a))continue; if(norm(a.status).includes('archive'))continue;
    if(q&&![a.client&&a.client[fields.name],a.type,a.objective,a.priority,a.status,actionCommercial(a)].join(' ').toLocaleLowerCase('fr').includes(q))continue;
    var arr=out.get(iso);if(!arr){arr=[];out.set(iso,arr);}arr.push(a);}
  return out;}
/* separation horaires / journee, intervalles normalises */
function split(list){var timed=[],allDay=[];list.forEach(function(a){var s=startMin(a);if(s===null||s>=1440){allDay.push(a);return;}var e=endMin(a);if(e===null||e<=s)e=Math.min(s+30,1440);timed.push({a:a,s:s,e:e});});
  timed.sort(function(x,y){return x.s-y.s||x.e-y.e;});return {timed:timed,allDay:allDay};}
function range(groups){var lo=DEF_START*60,hi=DEF_END*60;groups.forEach(function(g){g.timed.forEach(function(x){if(x.s<lo)lo=x.s;if(x.e>hi)hi=x.e;});});
  return {start:Math.max(0,Math.floor(lo/60)),end:Math.min(24,Math.ceil(hi/60))};}
/* colonnes pour les actions simultanees */
function lanes(timed){var clusters=[],cl=null,cEnd=-1;timed.forEach(function(x){if(!cl||x.s>=cEnd){cl={items:[],lanes:[]};clusters.push(cl);cEnd=-1;}var l=0;while(l<cl.lanes.length&&cl.lanes[l]>x.s)l++;cl.lanes[l]=x.e;x.l=l;cl.items.push(x);cEnd=Math.max(cEnd,x.e);});
  clusters.forEach(function(c){c.n=c.lanes.length;c.items.forEach(function(x){x.n=c.n;x.sim=c.items.length>1;});});return clusters;}

/* ---------- elements ---------- */
function ariaOf(a,x){var st=statusOf(a);return (x?hhmm(x.s)+(x.e?'–'+hhmm(x.e):'')+', ':'Toute la journée, ')+pretty(a.type)+', '+(a.client[fields.name]||'')+', '+st.l;}
function evBlock(x,R,opt){var a=x.a;calendarActionMap[a.eventId]=a;var st=statusOf(a),g=grp(a),dur=x.e-x.s,n=Math.min(x.n,opt.maxLanes),w=100/n;
  var top=(x.s-R.start*60)/60,h=Math.max(dur,1)/60,px=(opt.compact?48:56)*dur/60,lv=px<40?1:(px<70?2:3);
  var time=hhmm(x.s)+(dur>=30&&lv>1?'–'+hhmm(x.e):''),name=E(a.client[fields.name]||pretty(a.type)),ico='<span class="mcIco">'+ICO(g)+'</span> ';
  var inner;
  if(lv===1) inner='<span class="mcEvTime">'+hhmm(x.s)+'</span> <span class="mcEvName">'+name+'</span>';
  else if(opt.compact) inner='<span class="mcEvTime">'+time+'</span><span class="mcEvName">'+name+'</span>'+(lv===3?'<span class="mcEvMeta">'+ico+E(pretty(a.type))+'</span>':'');
  else if(lv===2) inner='<span class="mcEvRow"><span class="mcEvTime">'+time+'</span> <span class="mcEvName">'+name+'</span></span><span class="mcEvRow"><span class="mcEvMeta">'+ico+E(pretty(a.type))+' · '+E(actionCommercial(a))+'</span><span class="mcBadge mcSt-'+st.k+'">'+E(st.l)+'</span></span>';
  else inner='<span class="mcEvTime">'+time+'</span><span class="mcEvName">'+name+'</span><span class="mcEvMeta">'+ico+E(pretty(a.type))+' · '+E(actionCommercial(a))+'</span><span class="mcBadge mcSt-'+st.k+'">'+E(st.l)+'</span>';
  return '<div class="mcEv mc-'+g+' mcSt-'+st.k+' mcL'+lv+(x.sim?' mcSim':'')+'" role="button" tabindex="0" data-event-id="'+E(a.eventId)+'" data-mc-ev="1" aria-label="'+E(ariaOf(a,x))+'" title="'+E(ariaOf(a,x)+(a.objective?' — '+a.objective:''))+'" style="top:calc(var(--mcH) * '+top.toFixed(4)+');height:calc(var(--mcH) * '+h.toFixed(4)+');left:'+(x.l*w).toFixed(4)+'%;width:'+w.toFixed(4)+'%"><div class="mcEvIn">'+inner+'</div></div>';}
function chip(a,withMeta){calendarActionMap[a.eventId]=a;var st=statusOf(a),g=grp(a);
  return '<div class="mcChip mc-'+g+' mcSt-'+st.k+'" role="button" tabindex="0" data-event-id="'+E(a.eventId)+'" data-mc-ev="1" aria-label="'+E(ariaOf(a,null))+'" title="'+E(ariaOf(a,null)+(a.objective?' — '+a.objective:''))+'"><span class="mcIco">'+ICO(g)+'</span><span class="mcChipTx"><b>'+E(pretty(a.type))+'</b> · '+E(a.client[fields.name]||'')+(withMeta?' <span class="mcChipMeta">· '+E(actionCommercial(a))+'</span> <span class="mcBadge mcSt-'+st.k+'">'+E(st.l)+'</span>':'')+'</span></div>';}
function gutter(R){var h='';for(var i=R.start;i<R.end;i++)h+='<div class="mcHourLbl" style="top:calc(var(--mcH) * '+(i-R.start)+')">'+String(i).padStart(2,'0')+':00</div>';return '<div class="mcGutter" style="height:calc(var(--mcH) * '+(R.end-R.start)+')">'+h+'</div>';}
function nowLine(day,R){var n=new Date();if(!sameDay(day,n))return '';var m=n.getHours()*60+n.getMinutes();if(m<R.start*60||m>R.end*60)return '';return '<div class="mcNow" style="top:calc(var(--mcH) * '+((m-R.start*60)/60).toFixed(4)+')" aria-hidden="true"></div>';}
function column(g,R,day,opt){var cls=lanes(g.timed),h='',hiddenAll=[];
  cls.forEach(function(c){var hid=c.items.filter(function(x){return x.l>=opt.maxLanes;});
    c.items.forEach(function(x){if(x.l<opt.maxLanes){var y=Object.assign({},x,{n:Math.min(c.n,opt.maxLanes)});h+=evBlock(y,R,opt);}});
    if(hid.length){hid.forEach(function(x){calendarActionMap[x.a.eventId]=x.a;});hiddenAll=hiddenAll.concat(hid);
      h+='<div class="mcMore" role="button" tabindex="0" data-mc-more="'+dateIso(day)+'" data-mc-hidden="'+E(hid.map(function(x){return x.a.eventId;}).join(','))+'" aria-label="'+hid.length+' autre(s) action(s) à ce moment" style="top:calc(var(--mcH) * '+((c.items[0].s-R.start*60)/60).toFixed(4)+')">+'+hid.length+'</div>';}});
  return '<div class="mcCol'+(sameDay(day,new Date())?' mcToday':'')+'" data-day="'+dateIso(day)+'" style="height:calc(var(--mcH) * '+(R.end-R.start)+')">'+h+nowLine(day,R)+'</div>';}
function toggle(mode,layout){return '<div class="mcToggle" role="group" aria-label="Présentation"><span role="button" tabindex="0" class="mcTg'+(layout==='grid'?' on':'')+'" aria-pressed="'+(layout==='grid')+'" data-mc-layout="grid">Grille</span><span role="button" tabindex="0" class="mcTg'+(layout==='list'?' on':'')+'" aria-pressed="'+(layout==='list')+'" data-mc-layout="list">Agenda</span></div>';}
function layoutFor(mode){var k='mgtCalLayout_'+mode+(isMobile()?'_m':''),v=store(k);if(v==='grid'||v==='list')return v;return mode==='week'&&isMobile()?'list':'grid';}

/* ---------- vues ---------- */
function dayView(day,by){var iso=dateIso(day),g=split(by.get(iso)||[]),R=range([g]),total=g.timed.length+g.allDay.length,layout=layoutFor('day');
  var head='<div class="mcDayHead"><div class="mcDayNum'+(sameDay(day,new Date())?' mcIsToday':'')+'">'+day.getDate()+'</div><div class="mcDayTx"><strong>'+E(day.toLocaleDateString('fr-FR',{weekday:'long'}))+'</strong><span>'+E(day.toLocaleDateString('fr-FR',{day:'numeric',month:'long',year:'numeric'}))+'</span><span class="mcCount">'+total+' action'+(total>1?'s':'')+' programmée'+(total>1?'s':'')+'</span></div>'+toggle('day',layout)+'<span role="button" tabindex="0" class="mcAdd" data-add-date="'+iso+'">+ Nouvelle action</span></div>';
  if(layout==='list') return '<div class="mcCal mcDay mcList">'+head+agendaDay(day,g,false)+'</div>';
  var opt={maxLanes:isMobile()?2:4,compact:false};
  return '<div class="mcCal mcDay" style="--mcSpan:'+(R.end-R.start)+'">'+head
    +'<div class="mcAllDay"><div class="mcAllDayLbl">Toute la journée</div><div class="mcAllDayList">'+(g.allDay.length?g.allDay.map(function(a){return chip(a,true);}).join(''):'<span class="mcEmpty">Aucune action sans horaire</span>')+'</div></div>'
    +'<div class="mcGrid mcGrid1">'+gutter(R)+column(g,R,day,opt)+'</div>'
    +'<p class="mcNote">Plage affichée '+String(R.start).padStart(2,'0')+':00 – '+String(R.end).padStart(2,'0')+':00, élargie automatiquement si une action commence plus tôt ou finit plus tard.</p></div>';}
function weekView(days,by){var gs=days.map(function(d){return split(by.get(dateIso(d))||[]);}),R=range(gs),sel=dateIso(pilotCalendarDate),layout=layoutFor('week'),today=new Date();
  var heads=days.map(function(d,i){var n=gs[i].timed.length+gs[i].allDay.length;return '<div class="mcWkDay'+(sameDay(d,today)?' mcIsToday':'')+(dateIso(d)===sel?' mcIsSel':'')+'" role="button" tabindex="0" data-day-open="'+dateIso(d)+'" aria-label="'+E(d.toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long'}))+', '+n+' action(s)"><span>'+E(d.toLocaleDateString('fr-FR',{weekday:'short'}).replace('.',''))+'</span><strong>'+d.getDate()+'</strong>'+(n?'<em>'+n+'</em>':'')+'</div>';}).join('');
  var bar='<div class="mcBar"><span class="mcCount">'+gs.reduce(function(t,g){return t+g.timed.length+g.allDay.length;},0)+' action(s) cette semaine</span>'+toggle('week',layout)+'</div>';
  if(layout==='list') return '<div class="mcCal mcWeek mcList">'+bar+days.map(function(d,i){return agendaDay(d,gs[i],true);}).join('')+'</div>';
  var opt={maxLanes:isMobile()?1:WEEK_LANES,compact:true};
  return '<div class="mcCal mcWeek">'+bar
    +'<div class="mcWkHead"><div class="mcCorner"></div>'+heads+'</div>'
    +'<div class="mcWkAll"><div class="mcAllDayLbl">Toute la journée</div>'+days.map(function(d,i){var l=gs[i].allDay;return '<div class="mcWkAllCell">'+l.slice(0,4).map(function(a){return chip(a,false);}).join('')+(l.length>4?'<div class="mcMoreTx" role="button" tabindex="0" data-day-open="'+dateIso(d)+'" data-mc-hidden="'+E(l.slice(4).map(function(a){calendarActionMap[a.eventId]=a;return a.eventId;}).join(','))+'">+ '+(l.length-4)+' autres</div>':'')+'<span role="button" tabindex="0" class="mcTinyAdd" data-add-date="'+dateIso(d)+'" aria-label="Ajouter une action le '+E(d.toLocaleDateString('fr-FR',{day:'numeric',month:'long'}))+'">+</span></div>';}).join('')+'</div>'
    +'<div class="mcGrid mcGrid7">'+gutter(R)+days.map(function(d,i){return column(gs[i],R,d,opt);}).join('')+'</div></div>';}
function agendaDay(day,g,withHead){var iso=dateIso(day),items=g.allDay.map(function(a){return {a:a,s:null};}).concat(g.timed);lanes(g.timed);
  var n=items.length,h='';
  if(withHead) h+='<div class="mcAgHead'+(sameDay(day,new Date())?' mcIsToday':'')+(iso===dateIso(pilotCalendarDate)?' mcIsSel':'')+'"><div class="mcAgDate" role="button" tabindex="0" data-day-open="'+iso+'"><strong>'+E(day.toLocaleDateString('fr-FR',{weekday:'long'}))+'</strong> '+E(day.toLocaleDateString('fr-FR',{day:'numeric',month:'long'}))+'<span class="mcCount">'+(n?n+' action'+(n>1?'s':''):'Aucune action')+'</span></div><span role="button" tabindex="0" class="mcAgAdd" data-add-date="'+iso+'" aria-label="Ajouter une action le '+E(day.toLocaleDateString('fr-FR',{day:'numeric',month:'long'}))+'">+</span></div>';
  var CAP=25,open=expanded.has(iso),shownItems=open?items:items.slice(0,CAP),rest=items.slice(shownItems.length);
  h+='<div class="mcAgList">'+shownItems.map(function(x){var a=x.a;calendarActionMap[a.eventId]=a;var st=statusOf(a),g2=grp(a);
    return '<div class="mcCard mc-'+g2+' mcSt-'+st.k+'" role="button" tabindex="0" data-event-id="'+E(a.eventId)+'" data-mc-ev="1" aria-label="'+E(ariaOf(a,x.s===null?null:x))+'"><div class="mcCardTime">'+(x.s===null?'<b>Journée</b>':'<b>'+hhmm(x.s)+'</b><span>'+hhmm(x.e)+'</span>')+'</div><div class="mcCardBody"><div class="mcCardName">'+E(a.client[fields.name]||'-')+'</div><div class="mcCardMeta"><span class="mcIco">'+ICO(g2)+'</span> '+E(pretty(a.type))+' · '+E(actionCommercial(a))+'</div>'+(a.objective?'<div class="mcCardObj">'+E(a.objective)+'</div>':'')+'</div><div class="mcCardSide"><span class="mcBadge mcSt-'+st.k+'">'+E(st.l)+'</span>'+(x.sim?'<span class="mcSimTag" title="Une autre action a lieu en même temps">Simultané</span>':'')+'</div></div>';}).join('')
    +(rest.length?'<div class="mcAgMore" role="button" tabindex="0" data-mc-expand="'+iso+'" data-mc-hidden="'+E(rest.map(function(x){calendarActionMap[x.a.eventId]=x.a;return x.a.eventId;}).join(','))+'">Afficher les '+rest.length+' autres actions</div>':'')+(n?'':(withHead?'':'<div class="mcEmpty">Aucune action ce jour.</div>'))+'</div>';
  return '<div class="mcAgDay" data-day="'+iso+'">'+h+'</div>';}

/* ---------- rendu ---------- */
var stats={renders:0,lastMs:0},expanded=new Set();
function core(mode){var el=document.getElementById('planningCalendar');if(!el)return;var t0=performance.now();calendarActionMap={};var title=document.getElementById('calendarTitle');
  if(mode==='day'){var day=new Date(pilotCalendarDate);day.setHours(0,0,0,0);if(title)title.textContent=day.toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long',year:'numeric'});el.innerHTML=dayView(day,bucket([day]));}
  else{var ws=startOfWeek(pilotCalendarDate),days=Array.from({length:7},function(_,i){return addDays(ws,i);});if(title)title.textContent=days[0].toLocaleDateString('fr-FR',{day:'numeric',month:'short'})+' – '+days[6].toLocaleDateString('fr-FR',{day:'numeric',month:'short',year:'numeric'});el.innerHTML=weekView(days,bucket(days));}
  bind(el);stats.renders++;stats.lastMs=Math.round((performance.now()-t0)*10)/10;}
function updateActive(){var m=document.getElementById('calendarModule');if(!m)return;var s=document.getElementById('calendarMode'),cur=(s&&s.value)||String(pilotCalendarMode||'');var b=m.querySelectorAll('.lot1Views button');for(var i=0;i<b.length;i++)b[i].classList.toggle('lot1Active',b[i].getAttribute('data-mode')===cur);}
var render=function(){var mode=pilotCalendarMode||'week';if(mode!=='day'&&mode!=='week')return previous.apply(this,arguments);
  window.__p7cal=1;try{core(mode);}finally{window.__p7cal=0;}try{updateActive();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(174,e)}try{if(window.__p7visCount)window.__p7visCount();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(175,e)}};
render.__p7=1;render.__mgtCalViews=VERSION;
window.renderCalendar=render;

/* ---------- interactions (delegation, une seule fois) ---------- */
function goDay(iso){pilotCalendarDate=parseDateValue(iso)||new Date();pilotCalendarMode='day';var m=document.getElementById('calendarMode');if(m)m.value='day';renderCalendar();}
function act(t,kind){var a;
  if((a=t.closest('[data-mc-ev]'))){var x=calendarActionMap[a.dataset.eventId];if(!x)return true;if(kind==='dbl'){var tm=document.getElementById('taskDetailModal');if(tm)tm.hidden=true;showEventContext(x);openEventEditor(x);}else openTaskDetail(x);return true;}
  if(kind==='dbl')return false;
  if((a=t.closest('[data-add-date]'))){openEventEditor(null,a.dataset.addDate);return true;}
  if((a=t.closest('[data-mc-more]'))){var mode=pilotCalendarMode;if(mode==='week')goDay(a.dataset.mcMore);else{store('mgtCalLayout_day'+(isMobile()?'_m':''),'list');renderCalendar();}return true;}
  if((a=t.closest('[data-mc-expand]'))){expanded.add(a.dataset.mcExpand);renderCalendar();return true;}
  if((a=t.closest('[data-mc-layout]'))){store('mgtCalLayout_'+(pilotCalendarMode||'week')+(isMobile()?'_m':''),a.dataset.mcLayout);renderCalendar();return true;}
  if((a=t.closest('[data-day-open]'))){goDay(a.dataset.dayOpen);return true;}
  return false;}
function bind(el){if(el.__mcBound)return;el.__mcBound=true;
  el.addEventListener('click',function(e){var t=e.target;if(!t.closest||!t.closest('.mcCal'))return;if(window.__p7tapAt&&Date.now()-window.__p7tapAt<700&&t.closest('[data-mc-ev]'))return;if(act(t,'click')){e.preventDefault();e.stopPropagation();}});
  el.addEventListener('dblclick',function(e){var t=e.target;if(!t.closest||!t.closest('.mcCal'))return;if(act(t,'dbl')){e.preventDefault();e.stopPropagation();}});
  el.addEventListener('keydown',function(e){var t=e.target;if(!t.closest||!t.closest('.mcCal'))return;if(e.key!=='Enter'&&e.key!==' ')return;if(t.getAttribute('role')!=='button')return;if(act(t,'click'))e.preventDefault();});}

window.MGT_CAL_VIEWS={version:VERSION,render:render,stats:function(){return Object.assign({},stats);},statusOf:statusOf,range:range,split:split,_previous:previous};
})();
