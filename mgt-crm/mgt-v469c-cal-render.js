/* =====================================================================
   MGT CRM V4.6.9C — RENDU DU CALENDRIER ET INTERACTIONS
   Remplace la chaine d'affichage (rendu « phase 6 » + enveloppe des rappels + decoration et
   placement declenches apres coup par un observateur + barre mobile) par UN rendu equivalent :
     - meme HTML final (verifie par comparaison avec la V4.6.9B), memes clics, double-clics,
       ajout, ouverture d'un jour, appui long, menu contextuel ;
     - les actions sont regroupees par jour en UN passage, seulement pour les jours affiches
       (avant : chaque case reparcourait toutes les actions) ;
     - decoration (🚗 / 🖥️, type) et placement horaire faits pendant le rendu : l'observateur
       existant ne trouve plus rien a refaire ;
     - recherche : une seule mise a jour apres 250 ms de pause, par le rendu complet (les
       « Visites a planifier » masquees le restent), Echap efface la recherche.
   Aucun changement de donnees ni de modele. Les vues Jour / Semaine / Mois / Annee seront
   modernisees en V4.6.9D et V4.6.9E.
   ===================================================================== */
(function(){
'use strict';
var VERSION='V4.6.9C';
if(typeof window.renderCalendar!=='function'||typeof phase6ActionTime!=='function'){console.error('[CALENDRIER '+VERSION+'] rendu introuvable');return;}
var previous=window.renderCalendar;

/* ---------- reprises a l'identique (couches V4.5.2 phase 6 et V4.6.7 T1 fix2) ---------- */
var TERR=/visite|sav|install|livraison|depann|formation|demonstration|intervention|deplacement|tournee|salon|mission/;
function grp(a){return TERR.test(norm(a.type||''))?'terrain':'bureau';}
function pretty(t){t=String(t||'Action').replace(/_/g,' ').toLowerCase();if(t==='sav')return 'SAV';return t.charAt(0).toUpperCase()+t.slice(1);}
function mins(v){var m=/^(\d{1,2}):(\d{2})/.exec(String(v||'').trim());return m?(+m[1])*60+(+m[2]):null;}
function E(v){return esc(v==null?'':v);}
function pill(a,compact){
  calendarActionMap[a.eventId]=a; var t=phase6ActionTime(a), g=grp(a);
  return '<button type="button" class="phase6Event '+(compact?'compact ':'')+actionTypeClass(a)+' p7-'+g+'" data-event-id="'+E(a.eventId)+'" title="'+E((a.type||'Action')+' — '+(a.client[fields.name]||'')+' — '+(a.objective||''))+'" data-p7="1">'
    +'<span class="phase6EventTime">'+(t?E(t)+' ':'')+'</span><span class="phase6EventText"><b class="p7Type"><span class="p7Ico">'+(g==='terrain'?'🚗':'🖥️')+'</span><span class="p7Tx"> '+esc(pretty(a.type))+'</span></b><span class="p7Sep"> · </span>'+E(a.client[fields.name]||a.type||'Action')+'</span></button>';
}
function bindEvents(root){
  root.querySelectorAll('[data-event-id]').forEach(function(el){var get=function(){return calendarActionMap[el.dataset.eventId];};
    el.onclick=function(e){e.stopPropagation();var a=get();if(a)openTaskDetail(a);};
    el.ondblclick=function(e){e.preventDefault();e.stopPropagation();var a=get();if(a){document.getElementById('taskDetailModal').hidden=true;showEventContext(a);openEventEditor(a);}};});
  root.querySelectorAll('[data-add-date]').forEach(function(b){b.onclick=function(e){e.stopPropagation();openEventEditor(null,b.dataset.addDate);};});
  root.querySelectorAll('[data-day-open]').forEach(function(b){b.onclick=function(){pilotCalendarDate=parseDateValue(b.dataset.dayOpen)||new Date();pilotCalendarMode='day';var m=document.getElementById('calendarMode');if(m)m.value='day';renderCalendar();};});
}
/* placement horaire (meme calcul que la couche V4.6.7 T1 fix2) : les evenements horaires sont
   generes directement dans le calque ; seule leur position est calculee apres insertion. */
function startMin(a){return mins(a.startTime||a.start_time||a.time||a.heure||a.heureDebut||a.debut);}
function endMin(a){return mins(a.endTime||a.end_time||a.heureFin||a.fin);}
function placeTimed(el,items,isDay){try{var root=el.querySelector(isDay?'.phase6DayTimeline':'.phase6WeekHours');if(!root||root.dataset.p7t==='1')return;
var rows=root.querySelectorAll(isDay?'.phase6Hour':'.phase6HourRow');if(!rows.length)return;var H=rows[0].offsetHeight||(isDay?60:46),nD=isDay?1:7,left=isDay?55:48;
root.dataset.p7t='1';if(!items.length)return;root.style.position='relative';
var layer=root.querySelector(':scope > .p7Layer');layer.style.cssText='position:absolute;top:0;bottom:0;right:0;pointer-events:none;left:'+left+'px';
var btns=layer.children,ev=items.map(function(x,i){var s=startMin(x.a),e=endMin(x.a);return {b:btns[i],s:s,e:(e!==null&&e>s)?e:s+30,d:x.d};});
var byDay={};ev.forEach(function(x){(byDay[x.d]=byDay[x.d]||[]).push(x);});
var chips=[];Object.keys(byDay).forEach(function(k){var list=byDay[k].slice().sort(function(p,q){return p.s-q.s||p.e-q.e;}),cl=[],cEnd=0,lanes=[];function fin(){if(!cl.length)return;if(!isDay&&lanes.length>2){var hid=0;cl.forEach(function(x){x.n=2;if(x.l>=2){x.hide=1;hid++;}});chips.push({d:cl[0].d,s:Math.min.apply(null,cl.map(function(x){return x.s;})),k:hid});}else cl.forEach(function(x){x.n=lanes.length||1;});}
list.forEach(function(x){if(x.s>=cEnd){fin();cl=[];lanes=[];}var l=0;while(l<lanes.length&&lanes[l]>x.s)l++;lanes[l]=x.e;x.l=l;cl.push(x);cEnd=Math.max(cEnd,x.e);});fin();});
ev.forEach(function(x){var b=x.b;if(x.hide){b.style.display='none';return;}var top=(Math.max(x.s,480)-480)/60*H,bot=(Math.min(x.e,1440)-480)/60*H;var h=Math.max(bot-top-1,18),cw=100/nD,w=cw/x.n;b.classList.add('p7Block');if(h<34)b.classList.add('p7Short');b.style.cssText='position:absolute;top:'+top+'px;height:'+h+'px;left:calc('+(x.d*cw+x.l*w)+'% + 1px);width:calc('+w+'% - 2px)';});
chips.forEach(function(c){var ch=document.createElement('button');ch.type='button';ch.className='p7More';ch.textContent='+'+c.k;ch.style.cssText='position:absolute;top:'+((Math.max(c.s,480)-480)/60*H)+'px;left:calc('+((c.d+1)*100/nD)+'% - 22px);pointer-events:auto';ch.onclick=function(e){e.stopPropagation();var hs=document.querySelectorAll('#planningCalendar .phase6WeekDay');if(hs[c.d])hs[c.d].click();};layer.appendChild(ch);});}catch(e){console.warn('[CALENDRIER] placement',e);}}
function layerHtml(items){return items.length?'<div class="p7Layer">'+items.map(function(x){return x.html;}).join('')+'</div>':'';}

/* ---------- regroupement par jour, en un passage, pour les jours affiches ---------- */
var isoMemo=new Map();
function isoOfStr(s){ var r=isoMemo.get(s); if(r===undefined){ var d=parseDateValue(s); r=d?dateIso(d):''; if(isoMemo.size>50000) isoMemo.clear(); isoMemo.set(s,r);} return r; }
function query(){ return ((document.getElementById('calendarQuickSearch')||{}).value||'').trim().toLocaleLowerCase('fr'); }
function bucket(daySet){
  var q=query(), f=MGT_CALF.values(), pil=!!(f.city||f.commercial), L=(window.MGT_TI1?MGT_TI1.calAvec(allPlanningActions()):allPlanningActions()), out=new Map(), n=0;
  for(var i=0;i<L.length;i++){ var a=L[i], iso=isoOfStr(actionMainDate(a)); if(!iso||!daySet.has(iso)) continue;
    if(pil&&!MGT_CALF.match(a.client,a)) continue;
    if(norm(a.status).includes('archive')) continue;
    if(q&&![a.client&&a.client[fields.name],a.type,a.objective,a.priority,a.status,actionCommercial(a)].join(' ').toLocaleLowerCase('fr').includes(q)) continue;
    var arr=out.get(iso); if(!arr){arr=[];out.set(iso,arr);} arr.push(a); n++; }
  out.total=n; return out;
}
function setOf(days){ var s=new Set(); days.forEach(function(d){s.add(dateIso(d));}); return s; }

/* ---------- rendu (meme HTML que la phase 6 decoree) ---------- */
var stats={renders:0,lastMs:0,lastActions:0};
function core(){
  var el=document.getElementById('planningCalendar'); if(!el) return; var t0=performance.now();
  calendarActionMap={}; var title=document.getElementById('calendarTitle'), mode=pilotCalendarMode||'week', html, by, today=new Date();
  if(mode==='month'){
    var year=pilotCalendarDate.getFullYear(),month=pilotCalendarDate.getMonth(),first=new Date(year,month,1),start=startOfWeek(first),last=new Date(year,month+1,0),end=addDays(startOfWeek(last),6),days=[];for(var d=new Date(start);d<=end;d=addDays(d,1))days.push(new Date(d));
    if(title)title.textContent=monthTitle(pilotCalendarDate);
    by=bucket(setOf(days)); var selIso=dateIso(pilotCalendarDate);
    html='<div class="phase6Month"><div class="phase6Dow">'+['Lun','Mar','Mer','Jeu','Ven','Sam','Dim'].map(function(x){return '<div>'+x+'</div>';}).join('')+'</div><div class="phase6MonthGrid">';
    days.forEach(function(day){var iso=dateIso(day),list=by.get(iso)||[],isT=sameDay(day,today),out=day.getMonth()!==month,selected=iso===selIso;
      html+='<div class="phase6MonthDay '+(out?'out ':'')+(isT?'isToday ':'')+(selected?'isSelected':'')+'" data-day-open="'+iso+'"><button class="phase6DateNum" type="button" data-day-open="'+iso+'"><span>'+day.getDate()+'</span></button><div class="phase6Pills">'+list.slice(0,3).map(function(a){return pill(a,true);}).join('')+(list.length>3?'<button type="button" class="phase6More" data-day-open="'+iso+'">+ '+(list.length-3)+' autres</button>':'')+'</div></div>';});
    html+='</div></div>'; el.innerHTML=html;
  } else if(mode==='day'){
    var day=new Date(pilotCalendarDate),iso=dateIso(day); by=bucket(setOf([day]));
    var list=(by.get(iso)||[]).slice().sort(function(a,b){return phase6ActionTime(a).localeCompare(phase6ActionTime(b));});
    var items=[],timed=list.filter(function(a){return phase6ActionTime(a);}),allDay=list.filter(function(a){return !phase6ActionTime(a);});
    if(title)title.textContent=day.toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
    html='<div class="phase6DayView"><div class="phase6DayBanner"><div class="phase6TodayNumber '+(sameDay(day,today)?'isToday':'')+'">'+day.getDate()+'</div><div><strong>'+day.toLocaleDateString('fr-FR',{weekday:'long',month:'long',year:'numeric'})+'</strong><div class="phase6Muted">'+list.length+' action(s) planifiée(s)</div></div><button class="phase6Add" data-add-date="'+iso+'">+ Nouvelle action</button></div><div class="phase6AllDay"><span>Toute la journée</span><div>'+allDay.map(function(a){return pill(a,false);}).join('')+'</div></div><div class="phase6DayTimeline">'
      +Array.from({length:16},function(_,i){return 8+i;}).map(function(h){var hh=String(h).padStart(2,'0');var slot=timed.filter(function(a){return phase6ActionTime(a).slice(0,2)===hh;});return '<div class="phase6Hour"><span>'+hh+':00</span><div>'+slot.map(function(a){var p=pill(a,false);if(startMin(a)!==null){items.push({a:a,d:0,html:p});return '';}return p;}).join('')+'</div></div>';}).join('')
      +layerHtml(items)+'</div><p class="phase6Note">Les actions peuvent avoir une heure de début et une heure de fin, facultatives. Celles avec un horaire apparaissent dans le créneau correspondant ; celles sans horaire restent dans « Toute la journée ».</p></div>';
    el.innerHTML=html;
  } else {
    var ws=startOfWeek(pilotCalendarDate),wd=Array.from({length:7},function(_,i){return addDays(ws,i);});
    if(title)title.textContent=phase6DateLabel(wd[0],{day:'numeric',month:'short'})+' – '+phase6DateLabel(wd[6],{day:'numeric',month:'short',year:'numeric'});
    by=bucket(setOf(wd)); var items=[], sel=dateIso(pilotCalendarDate), per=wd.map(function(d){return by.get(dateIso(d))||[];});
    html='<div class="phase6Week"><div class="phase6WeekHead"><div class="phase6TimeHead"></div>'+wd.map(function(d){return '<button type="button" class="phase6WeekDay '+(sameDay(d,today)?'isToday ':'')+(dateIso(d)===sel?'isSelected':'')+'" data-day-open="'+dateIso(d)+'"><span>'+d.toLocaleDateString('fr-FR',{weekday:'short'}).replace('.','')+'</span><strong>'+d.getDate()+'</strong></button>';}).join('')
      +'</div><div class="phase6AllDayRow"><div class="phase6TimeLabel">Toute la journée</div>'+wd.map(function(d,i){var list=per[i].filter(function(a){return !phase6ActionTime(a);});return '<div class="phase6AllDayCell">'+list.slice(0,4).map(function(a){return pill(a,true);}).join('')+(list.length>4?'<button class="phase6More" data-day-open="'+dateIso(d)+'">+ '+(list.length-4)+' autres</button>':'')+'<button type="button" class="phase6TinyAdd" data-add-date="'+dateIso(d)+'" aria-label="Ajouter une action">+</button></div>';}).join('')
      +'</div><div class="phase6WeekHours">'+Array.from({length:16},function(_,i){return 8+i;}).map(function(h){var hh=String(h).padStart(2,'0');return '<div class="phase6HourRow"><div class="phase6TimeLabel">'+hh+':00</div>'+wd.map(function(d,i){var slot=per[i].filter(function(a){return phase6ActionTime(a).slice(0,2)===hh;});return '<div class="phase6HourCell">'+slot.map(function(a){var p=pill(a,true);if(startMin(a)!==null){items.push({a:a,d:i,html:p});return '';}return p;}).join('')+'</div>';}).join('')+'</div>';}).join('')
      +layerHtml(items)+'</div><p class="phase6Note">Les actions avec un horaire apparaissent dans le créneau correspondant ; celles sans horaire restent dans « Toute la journée ». Les horaires sont facultatifs.</p></div>';
    el.innerHTML=html;
  }
  bindEvents(el); if(mode!=='month') placeTimed(el,items||[],mode==='day');
  stats.renders++; stats.lastMs=Math.round((performance.now()-t0)*10)/10; stats.lastActions=by?by.total:0;
}
function phase6DateLabel(d,opts){return d.toLocaleDateString('fr-FR',opts||{day:'numeric',month:'short'});}
function updateActive(){ var m=document.getElementById('calendarModule'); if(!m) return; var s=document.getElementById('calendarMode'), cur=(s&&s.value)||String(pilotCalendarMode||'');
  var btns=m.querySelectorAll('.lot1Views button'); for(var i=0;i<btns.length;i++) btns[i].classList.toggle('lot1Active',btns[i].getAttribute('data-mode')===cur); }

var render=function(){ window.__p7cal=1; try{ core(); } finally{ window.__p7cal=0; } try{ updateActive(); }catch(e){globalThis.__mgtC&&globalThis.__mgtC(172,e)} try{ if(window.__p7visCount) window.__p7visCount(); }catch(e){globalThis.__mgtC&&globalThis.__mgtC(173,e)} };
render.__p7=1; render.__mgtCalRender=VERSION;
window.renderCalendar=render;

/* ---------- recherche : une seule mise a jour apres 250 ms de pause ---------- */
var timer=null;
function isSearch(t){ return t&&t.id==='calendarQuickSearch'; }
document.addEventListener('input',function(e){ if(!isSearch(e.target)) return; e.stopPropagation(); clearTimeout(timer); timer=setTimeout(function(){ timer=null; renderCalendar(); },250); },true);
document.addEventListener('keydown',function(e){ if(!isSearch(e.target)||e.key!=='Escape') return; if(e.target.value){ e.preventDefault(); e.stopPropagation(); e.target.value=''; clearTimeout(timer); timer=null; renderCalendar(); } },true);

window.MGT_CAL_RENDER={version:VERSION,render:render,stats:function(){return Object.assign({},stats);},_previous:previous,_pending:function(){return !!timer;}};
})();
