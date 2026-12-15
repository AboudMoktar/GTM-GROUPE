(function(){
'use strict';
if(window.__mgtV452Planning360)return; window.__mgtV452Planning360=true;

const TYPE_ICONS={
 visite:'🟠', 'visite commerciale':'🟠', rendez:'🔵', 'rendez-vous':'🔵', rendezvous:'🔵', offre:'🟣', devis:'🟣', relance:'📞', rappel:'🔔', appel:'📞',
 administration:'🗂️', administratif:'🗂️', tache:'📋', tâche:'📋', intervention:'🔧', sav:'🔧', livraison:'📦', commande:'📦', fournisseur:'🏭', transit:'🚢', facture:'💰', paiement:'💰', recouvrement:'💰', note:'📝', projet:'📁', formation:'🎓', installation:'⚙️', exposition:'🎪', autre:'📌'
};
function mgtNorm(v){return typeof norm==='function'?norm(v):String(v||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');}
function iconFor(a){const s=mgtNorm(a&&a.type); const k=Object.keys(TYPE_ICONS).find(x=>s.includes(mgtNorm(x))); return k?TYPE_ICONS[k]:'📌';}
function statusClass(a){const s=mgtNorm(a&&a.status); if(s.includes('archive'))return 'archive'; if(s.includes('report'))return 'report'; if(s.includes('termine')||s.includes('realise'))return 'done'; return 'todo';}
function statusSymbol(a){const c=statusClass(a); return c==='done'?'✓':c==='report'?'↻':c==='archive'?'—':'!';}
function isFinished(a){return statusClass(a)==='done';}
function relanceDate(a){return (a&&a.relanceDate)||'';}
function relanceDays(a){const d=relanceDate(a); return d&&typeof daysUntil==='function'?daysUntil(d):null;}
function isRelanceDue(a){const d=relanceDays(a); return d!==null && d<=0 && !isFinished(a) && statusClass(a)!=='archive';}
function important(a){return mgtNorm(a&&a.priority).includes('haute')||mgtNorm(a&&a.priority).includes('urgent');}
function actionLabel(a){return (a&&a.objective)|| (a&&a.type)||'Action';}

// Add a dedicated relance field to the existing event editor without changing its data model.
function ensureRelanceField(){
 const grid=document.querySelector('#eventModal .eventGrid'); if(!grid||document.getElementById('eventRelanceDateInput'))return;
 const wrap=document.createElement('label'); wrap.className='wide'; wrap.id='eventRelanceDateWrap';
 wrap.innerHTML='<span>Date de relance / rappel</span><input id="eventRelanceDateInput" type="date"><small style="display:block;margin-top:4px;color:var(--muted)">Laissez vide si aucune relance n’est nécessaire.</small>';
 const motif=document.getElementById('eventMotifWrap'); if(motif) grid.insertBefore(wrap,motif); else grid.appendChild(wrap);
}
const originalOpenEventEditor=window.openEventEditor;
if(typeof originalOpenEventEditor==='function'){
 window.openEventEditor=function(a,date){ensureRelanceField(); originalOpenEventEditor.apply(this,arguments); const el=document.getElementById('eventRelanceDateInput'); if(el)el.value=(a&&a.relanceDate)||'';};
}

// Strong visual action chip: type icon + red/green status square + relance.
window.actionChip=function(a){
 const d=typeof actionDays==='function'?actionDays(a):null; const cls=isFinished(a)?' done':(statusClass(a)==='report'?' reported':(d!==null&&d<0?' overdue':''));
 const pulse=(!isFinished(a)&&(important(a)||isRelanceDue(a)|| (d!==null&&d<0)))?' mgtCriticalPulse':'';
 const sd=statusClass(a); const rel=relanceDate(a); const rd=relanceDays(a); const relTxt=rel?(rd!==null&&rd<0?'Relance en retard de '+Math.abs(rd)+' j':rd===0?'Relance aujourd’hui':'Relance le '+dateFr(rel)):'';
 return '<div class="actionChip'+cls+pulse+'" data-client-id="'+esc(a.client[fields.id])+'"><span class="mgtActionStatus '+sd+'" title="'+esc(isFinished(a)?'Terminé':sd==='report'?'Reporté':sd==='archive'?'Archivé':'À faire')+'">'+statusSymbol(a)+'</span><strong><span class="mgtActionIcon">'+iconFor(a)+'</span>'+esc(a.type||'Action')+'</strong> - '+esc(a.client[fields.name]||'-')+'<br><span>'+esc(actionLabel(a))+'</span>'+(relTxt?'<span class="mgtActionRelance">🔔 '+esc(relTxt)+'</span>':'')+'</div>';
};

function watchEntries(){
 let all=[]; try{all=allPlanningActions().filter(a=>MGT_CALF.match(a.client,a));}catch(e){return []}
 return all.filter(a=>!isFinished(a)&&statusClass(a)!=='archive').map(a=>{const d=typeof actionDays==='function'?actionDays(a):null; const rd=relanceDays(a); const due=rd!==null&&rd<=0; const overdue=(d!==null&&d<0); const soon=(d!==null&&d>=0&&d<=2)|| (rd!==null&&rd>=0&&rd<=2); return {a,d,rd,due,overdue,soon,important:important(a)};}).filter(x=>x.overdue||x.due||x.soon||x.important).sort((x,y)=>{const rank=z=>z.overdue||z.due?0:z.important?1:2; return rank(x)-rank(y)||(x.d===null?9999:x.d)-(y.d===null?9999:y.d);});
}
function findManualIndex(a){const c=a&&a.client;if(!c)return -1; const p=planningPatchFor(c); return {c,p,idx:p.list.findIndex(x=>String(x.id||'')===String(a.eventId))};}
async function quickTaskUpdate(a,mode){
 const z=findManualIndex(a); if(!z||z.idx<0){openEventEditor(a);return;}
 const base=Object.assign({},z.p.list[z.idx]);
 if(mode==='done'){base.status='Termine';base.relanceDate='';}
 else if(mode==='snooze'){base.status='En attente';base.date=dateToInput(addDays(new Date(),7));base.relanceDate=dateToInput(addDays(new Date(),7));}
 z.p.list[z.idx]=base; await commitPlanning(z.c,z.p,z.p.list,[{eventId:String(base.id),mode:'edit'}]); renderMgtWatch();
}
function renderMgtWatch(){
 const host=document.getElementById('mgtTaskWatch'); if(!host)return; const rows=watchEntries(); const overdue=rows.filter(x=>x.overdue||x.due).length; const soon=rows.filter(x=>!x.overdue&&!x.due&&x.soon).length; const importantCount=rows.filter(x=>x.important).length;
 host.innerHTML='<div class="mgtTaskWatchHead"><div class="mgtTaskWatchTitle"><span class="mgtWatchBell">🔔</span>À surveiller — tâches & actions importantes</div><div class="mgtWatchCounters"><button type="button" class="secondary" id="mgtEnableNotifications" style="padding:5px 9px;font-size:10px">🔔 Activer les notifications</button><span class="mgtWatchCounter red">🔴 '+overdue+' en retard / relance due</span><span class="mgtWatchCounter orange">🟠 '+soon+' à venir</span><span class="mgtWatchCounter green">⭐ '+importantCount+' prioritaires</span></div></div><div class="mgtPlanningLegend"><span>Statut :</span><span class="mgtLegendItem"><i class="mgtLegendSquare red">!</i> À faire</span><span class="mgtLegendItem"><i class="mgtLegendSquare green">✓</i> Terminé</span><span class="mgtLegendItem"><i class="mgtLegendSquare orange">↻</i> Reporté</span><span class="mgtLegendItem"><i class="mgtLegendSquare gray">—</i> Archivé</span></div><div class="mgtTaskWatchList">'+(rows.slice(0,12).map(x=>{const a=x.a, cls=x.overdue||x.due?'todo':x.soon?'soon':'report'; const date=x.d!==null?(x.d<0?'En retard de '+Math.abs(x.d)+' j':x.d===0?"Aujourd’hui":'Dans '+x.d+' j'):''; const rd=x.rd!==null?(x.rd<0?' · relance en retard':x.rd===0?' · relance aujourd’hui':' · relance dans '+x.rd+' j'):''; return '<div class="mgtWatchItem"><span class="mgtWatchStatus '+cls+'">'+(cls==='todo'?'!':cls==='soon'?'!':'!')+'</span><div class="mgtWatchBody"><div class="mgtWatchMain"><span class="mgtWatchIcon">'+iconFor(a)+'</span><span class="mgtWatchName">'+esc(a.client[fields.name]||'-')+'</span></div><div class="mgtWatchMeta">'+esc(a.type||'Action')+' · '+esc(date+rd)+' · '+esc(a.priority||'')+'</div><div class="mgtWatchMeta">'+esc(actionLabel(a))+'</div></div><div class="mgtWatchAction"><button class="secondary" data-watch-open="'+esc(a.eventId)+'">Ouvrir</button><button data-watch-done="'+esc(a.eventId)+'">✓</button></div></div>';}).join('')||'<div class="empty" style="grid-column:1/-1">Aucune tâche urgente ou relance à surveiller. ✔</div>')+'</div>';
 host.querySelectorAll('[data-watch-open]').forEach(b=>b.onclick=()=>{const a=watchEntries().map(x=>x.a).find(x=>String(x.eventId)===String(b.dataset.watchOpen));if(a)openEventEditor(a);});
 host.querySelectorAll('[data-watch-done]').forEach(b=>b.onclick=()=>{const a=watchEntries().map(x=>x.a).find(x=>String(x.eventId)===String(b.dataset.watchDone));if(a)quickTaskUpdate(a,'done');});
 const nb=document.getElementById('mgtEnableNotifications'); if(nb){ if(!('Notification' in window)){nb.textContent='Notifications non disponibles';nb.disabled=true;} else if(Notification.permission==='granted'){nb.textContent='🔔 Notifications actives';nb.disabled=true;} else nb.onclick=async()=>{try{const p=await Notification.requestPermission(); if(p==='granted'){nb.textContent='🔔 Notifications actives';nb.disabled=true;notifyDueTasks();}else nb.textContent='🔕 Notifications refusées';}catch(e){globalThis.__mgtC&&globalThis.__mgtC(70,e)}};}
}

// Add the watch zone directly above the existing calendar, preserving the calendar itself.
function ensureWatchZone(){
 const cal=document.getElementById('calendarModule'); if(!cal||document.getElementById('mgtTaskWatch'))return;
 const zone=document.createElement('section');zone.id='mgtTaskWatch';zone.className='mgtTaskWatch';
 const pg=cal.querySelector('.planningGrid'); if(pg)cal.insertBefore(zone,pg); else cal.appendChild(zone);
}
const originalRenderCalendar=window.renderCalendar;
window.renderCalendar=function(){
 ensureRelanceField(); ensureWatchZone(); renderMgtWatch();
 if(typeof originalRenderCalendar==='function')originalRenderCalendar.apply(this,arguments);
};
const originalRenderPilotage=window.renderPilotage;
window.renderPilotage=function(){if(typeof originalRenderPilotage==='function')originalRenderPilotage.apply(this,arguments);ensureRelanceField();ensureWatchZone();renderMgtWatch();};

/* PHASE 6 — Calendrier responsive inspiré des principes d'Apple Calendar. Visuel + navigation uniquement. */
function phase6DateLabel(d,opts){return d.toLocaleDateString('fr-FR',opts||{day:'numeric',month:'short'});}
function phase6ActionTime(a){const s=a?String(a.startTime||a.start_time||a.time||a.heure||a.heureDebut||a.debut||'').slice(0,5):'';const e=a?String(a.endTime||a.end_time||a.heureFin||a.fin||'').slice(0,5):'';return s&&e?s+'–'+e:(s||e);}
window.phase6ActionTime = phase6ActionTime;
function phase6Esc(v){return esc(v==null?'':v);}
function phase6FilteredActions(){const q=((document.getElementById('calendarQuickSearch')||{}).value||'').trim().toLocaleLowerCase('fr');return allPlanningActions().filter(a=>MGT_CALF.match(a.client,a)&&parseDateValue(actionMainDate(a))&&!norm(a.status).includes('archive')&&(!q||[a.client&&a.client[fields.name],a.type,a.objective,a.priority,a.status,actionCommercial(a)].join(' ').toLocaleLowerCase('fr').includes(q)));}
function phase6EventPill(a,compact){calendarActionMap[a.eventId]=a;const t=phase6ActionTime(a);return '<button type="button" class="phase6Event '+(compact?'compact ':'')+actionTypeClass(a)+'" data-event-id="'+phase6Esc(a.eventId)+'" title="'+phase6Esc((a.type||'Action')+' — '+(a.client[fields.name]||'')+' — '+(a.objective||''))+'"><span class="phase6EventTime">'+(t?phase6Esc(t)+' ':'')+'</span><span class="phase6EventText">'+phase6Esc(a.client[fields.name]||a.type||'Action')+'</span></button>';}
function phase6BindEvents(root){root.querySelectorAll('[data-event-id]').forEach(el=>{const get=()=>calendarActionMap[el.dataset.eventId];el.onclick=e=>{e.stopPropagation();const a=get();if(a)openTaskDetail(a);};el.ondblclick=e=>{e.preventDefault();e.stopPropagation();const a=get();if(a){document.getElementById('taskDetailModal').hidden=true;showEventContext(a);openEventEditor(a);}};});root.querySelectorAll('[data-add-date]').forEach(b=>b.onclick=e=>{e.stopPropagation();openEventEditor(null,b.dataset.addDate);});root.querySelectorAll('[data-day-open]').forEach(b=>b.onclick=()=>{pilotCalendarDate=parseDateValue(b.dataset.dayOpen)||new Date();pilotCalendarMode='day';const m=document.getElementById('calendarMode');if(m)m.value='day';renderCalendar();});}
function phase6RenderCalendar(){const el=document.getElementById('planningCalendar');if(!el)return;calendarActionMap={};const title=document.getElementById('calendarTitle');const actions=phase6FilteredActions();/* Actions regroupées par jour UNE fois (même test que sameDay : minuit local), dans leur ordre d'origine : chaque case du calendrier prend celles de son jour au lieu de relire toutes les actions (des centaines de milliers de lectures de dates par affichage). */const parJour=new Map();actions.forEach(a=>{const k=dateOnly(parseDateValue(actionMainDate(a))).getTime();let l=parJour.get(k);if(!l){l=[];parJour.set(k,l);}l.push(a);});const actionsDuJour=d=>parJour.get(dateOnly(d).getTime())||[];const mode=pilotCalendarMode||'week';const fmtDay=d=>d.toLocaleDateString('fr-FR',{weekday:'short',day:'numeric'}).replace('.','');
 if(mode==='month'){
  const year=pilotCalendarDate.getFullYear(),month=pilotCalendarDate.getMonth(),first=new Date(year,month,1),start=startOfWeek(first),last=new Date(year,month+1,0),end=addDays(startOfWeek(last),6),days=[];for(let d=new Date(start);d<=end;d=addDays(d,1))days.push(new Date(d));
  if(title)title.textContent=monthTitle(pilotCalendarDate);
  let html='<div class="phase6Month"><div class="phase6Dow">'+['Lun','Mar','Mer','Jeu','Ven','Sam','Dim'].map(x=>'<div>'+x+'</div>').join('')+'</div><div class="phase6MonthGrid">';
  days.forEach(day=>{const iso=dateIso(day),list=actionsDuJour(day).slice(),today=sameDay(day,new Date()),out=day.getMonth()!==month,selected=iso===dateIso(pilotCalendarDate);html+='<div class="phase6MonthDay '+(out?'out ':'')+(today?'isToday ':'')+(selected?'isSelected':'')+'" data-day-open="'+iso+'"><button class="phase6DateNum" type="button" data-day-open="'+iso+'"><span>'+day.getDate()+'</span></button><div class="phase6Pills">'+list.slice(0,3).map(a=>phase6EventPill(a,true)).join('')+(list.length>3?'<button type="button" class="phase6More" data-day-open="'+iso+'">+ '+(list.length-3)+' autres</button>':'')+'</div></div>';});html+='</div></div>';el.innerHTML=html;
 } else if(mode==='day'){
  const day=new Date(pilotCalendarDate),iso=dateIso(day),list=actionsDuJour(day).slice().sort((a,b)=>phase6ActionTime(a).localeCompare(phase6ActionTime(b)));const timed=list.filter(a=>phase6ActionTime(a)),allDay=list.filter(a=>!phase6ActionTime(a));
  if(title)title.textContent=day.toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
  let html='<div class="phase6DayView"><div class="phase6DayBanner"><div class="phase6TodayNumber '+(sameDay(day,new Date())?'isToday':'')+'">'+day.getDate()+'</div><div><strong>'+day.toLocaleDateString('fr-FR',{weekday:'long',month:'long',year:'numeric'})+'</strong><div class="phase6Muted">'+list.length+' action(s) planifiée(s)</div></div><button class="phase6Add" data-add-date="'+iso+'">+ Nouvelle action</button></div><div class="phase6AllDay"><span>Toute la journée</span><div>'+allDay.map(a=>phase6EventPill(a,false)).join('')+'</div></div><div class="phase6DayTimeline">'+Array.from({length:16},(_,i)=>8+i).map(h=>{const hh=String(h).padStart(2,'0');const slot=timed.filter(a=>phase6ActionTime(a).slice(0,2)===hh);return '<div class="phase6Hour"><span>'+hh+':00</span><div>'+slot.map(a=>phase6EventPill(a,false)).join('')+'</div></div>';}).join('')+'</div><p class="phase6Note">Les actions peuvent avoir une heure de début et une heure de fin, facultatives. Celles avec un horaire apparaissent dans le créneau correspondant ; celles sans horaire restent dans « Toute la journée ».</p></div>';el.innerHTML=html;
 } else {
  const start=startOfWeek(pilotCalendarDate),days=Array.from({length:7},(_,i)=>addDays(start,i));if(title)title.textContent=phase6DateLabel(days[0],{day:'numeric',month:'short'})+' – '+phase6DateLabel(days[6],{day:'numeric',month:'short',year:'numeric'});
  let html='<div class="phase6Week"><div class="phase6WeekHead"><div class="phase6TimeHead"></div>'+days.map(d=>'<button type="button" class="phase6WeekDay '+(sameDay(d,new Date())?'isToday ':'')+(dateIso(d)===dateIso(pilotCalendarDate)?'isSelected':'')+'" data-day-open="'+dateIso(d)+'"><span>'+d.toLocaleDateString('fr-FR',{weekday:'short'}).replace('.','')+'</span><strong>'+d.getDate()+'</strong></button>').join('')+'</div><div class="phase6AllDayRow"><div class="phase6TimeLabel">Toute la journée</div>'+days.map(d=>{const list=actionsDuJour(d).filter(a=>!phase6ActionTime(a));return '<div class="phase6AllDayCell">'+list.slice(0,4).map(a=>phase6EventPill(a,true)).join('')+(list.length>4?'<button class="phase6More" data-day-open="'+dateIso(d)+'">+ '+(list.length-4)+' autres</button>':'')+'<button type="button" class="phase6TinyAdd" data-add-date="'+dateIso(d)+'" aria-label="Ajouter une action">+</button></div>';}).join('')+'</div><div class="phase6WeekHours">'+Array.from({length:16},(_,i)=>8+i).map(h=>{const hh=String(h).padStart(2,'0');return '<div class="phase6HourRow"><div class="phase6TimeLabel">'+hh+':00</div>'+days.map(d=>{const slot=actionsDuJour(d).filter(a=>phase6ActionTime(a).slice(0,2)===hh);return '<div class="phase6HourCell">'+slot.map(a=>phase6EventPill(a,true)).join('')+'</div>';}).join('')+'</div>';}).join('')+'</div><p class="phase6Note">Les actions avec un horaire apparaissent dans le créneau correspondant ; celles sans horaire restent dans « Toute la journée ». Les horaires sont facultatifs.</p></div>';
  el.innerHTML=html;
 }
 phase6BindEvents(el);
}
renderCalendar=phase6RenderCalendar;
/* Commandes Apple-inspired, sans modifier le modèle des données. */
function phase6SetupToolbar(){const controls=document.querySelector('#calendarModule .calendarControls');if(!controls)return;
 controls.innerHTML='<button type="button" class="phase6Nav" id="calPrev" aria-label="Période précédente">‹</button><button type="button" class="phase6Today" id="calToday">Aujourd’hui</button><button type="button" class="phase6Nav" id="calNext" aria-label="Période suivante">›</button><select id="calendarMode" aria-label="Vue calendrier"><option value="day">Jour</option><option value="week">Semaine</option><option value="month">Mois</option></select><label class="phase6Search"><span aria-hidden="true">⌕</span><input id="calendarQuickSearch" type="search" placeholder="Rechercher une action…" autocomplete="off" /></label><button type="button" class="phase6Add" id="phase6AddAction">+ Action</button><button type="button" class="secondary" id="annualCalendarBtn" title="Calendrier annuel">Année</button><button type="button" class="secondary" id="calPreviewBtn" title="Aperçu calendrier">Aperçu</button><button type="button" class="secondary phase6Print" id="calPrintBtn" title="Imprimer">Imprimer</button><button type="button" class="secondary phase6Print" id="calPdfBtn" title="Export PDF">PDF</button>';
 const mode=document.getElementById('calendarMode');if(mode){mode.value=pilotCalendarMode||'week';mode.onchange=()=>{pilotCalendarMode=mode.value;renderCalendar();};}
 document.getElementById('calPrev').onclick=()=>{if(pilotCalendarMode==='day')pilotCalendarDate=addDays(pilotCalendarDate,-1);else if(pilotCalendarMode==='week')pilotCalendarDate=addDays(pilotCalendarDate,-7);else pilotCalendarDate=new Date(pilotCalendarDate.getFullYear(),pilotCalendarDate.getMonth()-1,1);renderCalendar();};
 document.getElementById('calNext').onclick=()=>{if(pilotCalendarMode==='day')pilotCalendarDate=addDays(pilotCalendarDate,1);else if(pilotCalendarMode==='week')pilotCalendarDate=addDays(pilotCalendarDate,7);else pilotCalendarDate=new Date(pilotCalendarDate.getFullYear(),pilotCalendarDate.getMonth()+1,1);renderCalendar();};
 document.getElementById('calToday').onclick=()=>{pilotCalendarDate=new Date();renderCalendar();};document.getElementById('phase6AddAction').onclick=()=>openEventEditor(null,dateIso(pilotCalendarDate));const search=document.getElementById('calendarQuickSearch');if(search)search.addEventListener('input',renderCalendar);
 document.addEventListener('click',e=>{const watch=e.target.closest('#calendarModule .mgtTaskWatch');if(!watch||e.target.closest('button'))return;watch.classList.toggle('phase6Expanded');});
}
const phase6BaseSetup=setup; setup=function(){phase6BaseSetup();phase6SetupToolbar();renderCalendar();};
phase6SetupToolbar();

// Optional browser notification: only if the user has already granted permission.
function notifyDueTasks(){
 try{if(!('Notification' in window)||Notification.permission!=='granted')return; const rows=watchEntries().filter(x=>x.overdue||x.due||x.soon).slice(0,3); if(!rows.length)return; const key='mgtV452LastNotify';const sig=rows.map(x=>x.a.eventId+':'+x.d+':'+x.rd).join('|');if(localStorage.getItem(key)===sig)return;localStorage.setItem(key,sig);new Notification('CRM MGT — À surveiller',{body:rows.map(x=>(x.a.client[fields.name]||'-')+' : '+(x.a.objective||x.a.type||'Action')).join('\n')});}catch(e){globalThis.__mgtC&&globalThis.__mgtC(71,e)}}
function init(){ensureRelanceField();ensureWatchZone();renderMgtWatch();setTimeout(notifyDueTasks,800);}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
