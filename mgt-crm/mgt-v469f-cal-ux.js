/* =====================================================================
   MGT CRM V4.6.9F — HARMONISATION ET ERGONOMIE DU CALENDRIER
   - 4 categories (decision Q2) : 🚗 Terrain · 🔧 SAV · 🔔 Relances · 🖥️ Bureau ; calculees a
     l'affichage a partir du type (aucun type modifie) ; legende mise a jour.
   - Synthese du jour : actions du jour par categorie et actions en retard (memes donnees que
     le calendrier, aucune seconde source).
   - Barre d'outils (ordinateur et tablette) : Precedent / Aujourd'hui / Suivant, vues
     Jour-Semaine-Mois-Annee, recherche, + Action, Rappels et taches, Apercu, Imprimer, PDF.
   - Clic droit (ou touche Menu) sur une action : menu Modifier / Supprimer (existant, relie
     de nouveau). Confirmation de suppression detaillee.
   - Apercu : navigation corrigee (jour +-1, semaine +-7, mois +-1). Imprimer et PDF (Q6) :
     document A4 paysage de la periode affichee (moteur PDF integre depuis la V4.6.8L).
   - Fenetre « Taches du ... » : accent corrige. Theme clair : bouton « Visites a planifier »
     lisible.
   Aucune donnee modifiee par ce module (sauf suppression demandee et confirmee).
   ===================================================================== */
(function(){
'use strict';
var VERSION='V4.6.9F';
function $(id){return document.getElementById(id);}
function E(v){return esc(v==null?'':v);}

/* ---------- categories (Q2) ---------- */
var CATS={terrain:{l:'Terrain',i:'🚗'},sav:{l:'SAV',i:'🔧'},relance:{l:'Relances',i:'🔔'},bureau:{l:'Bureau',i:'🖥️'}};
var RX_BUREAU=/redaction|calcul|rapport client|recapitulatif|preparation|administr|e-?mail|mailing|presentation|transit|fournisseur/,
    RX_SAV=/(^|[^a-z])sav([^a-z]|$)|maintenance|intervention|depann/,
    RX_REL=/(^|[^a-z])offre([^a-z]|$)|relance|rappel|recouvrement|devis/,
    RX_TERR=/visite|install|exposition|expo([^a-z]|$)|livraison|deplacement|tournee|formation|demonstration|salon|mission/;
var catMemo=new Map();
function of(a){var t=norm((a&&a.type)||'');var r=catMemo.get(t);if(r)return r;
  r=RX_BUREAU.test(t)?'bureau':RX_SAV.test(t)?'sav':RX_REL.test(t)?'relance':RX_TERR.test(t)?'terrain':'bureau';catMemo.set(t,r);return r;}
window.MGT_CAL_CAT={of:of,icon:function(k){return (CATS[k]||CATS.bureau).i;},label:function(k){return (CATS[k]||CATS.bureau).l;},list:['terrain','sav','relance','bureau']};

/* ---------- legende ---------- */
function legend(){var lg=$('p7Legend');if(!lg)return false;if(lg.querySelector('.mcLg'))return true;
  lg.querySelectorAll('.p7L').forEach(function(s){s.remove();});
  lg.insertAdjacentHTML('afterbegin',['terrain','sav','relance','bureau'].map(function(k){return '<span class="p7L mcLg mcLg-'+k+'" title="Catégorie '+CATS[k].l+'">'+CATS[k].i+' '+CATS[k].l+'</span>';}).join(''));return true;}

/* ---------- synthese du jour ---------- */
var sumCache={key:null,html:''};
function summaryHtml(){var key=(window.MGT_CAL?MGT_CAL.state().ver:0)+'|'+dateIso(new Date())+'|'+JSON.stringify(MGT_CALF.values());if(sumCache.key===key)return sumCache.html;
  var f=MGT_CALF.values(),pil=!!(f.city||f.commercial),today=dateIso(new Date()),c={terrain:0,sav:0,relance:0,bureau:0},n=0,late=0;
  window.__p7cal=1;var L;try{L=allPlanningActions();}finally{window.__p7cal=0;}
  for(var i=0;i<L.length;i++){var a=L[i];if(norm(a.status).includes('archive'))continue;if(pil&&!MGT_CALF.match(a.client,a))continue;var d=parseDateValue(actionMainDate(a));if(!d)continue;
    if(dateIso(d)===today){n++;c[of(a)]++;}else if(actionIsPlanned(a)){var k=actionDays(a);if(k!==null&&k<0)late++;}}
  var h='<span class="mcSumT">Aujourd’hui</span><span class="mcSumN"><b>'+n+'</b> action'+(n>1?'s':'')+'</span>'
    +['terrain','sav','relance','bureau'].map(function(k){return '<span class="mcSumC mcLg-'+k+'" title="'+CATS[k].l+' aujourd’hui">'+CATS[k].i+' '+CATS[k].l+' <b>'+c[k]+'</b></span>';}).join('')
    +'<span role="button" tabindex="0" class="mcSumLate'+(late?' on':'')+'" data-mc-late="1" title="Ouvrir les actions en retard (Tâches & Rappels)">⚠ En retard <b>'+late+'</b></span>';
  sumCache={key:key,html:h};return h;}
function summary(){var lg=$('p7Legend');if(!lg)return;var s=$('mgtCalSummary');if(!s){s=document.createElement('div');s.id='mgtCalSummary';s.setAttribute('aria-label','Synthèse du jour');lg.parentNode.insertBefore(s,lg.nextSibling);}
  var h=summaryHtml();if(s.__h!==h){s.innerHTML=h;s.__h=h;}}
document.addEventListener('click',function(e){var t=e.target.closest&&e.target.closest('#mgtCalSummary [data-mc-late]');if(!t)return;openLate();});
document.addEventListener('keydown',function(e){if((e.key==='Enter'||e.key===' ')&&e.target.closest&&e.target.closest('#mgtCalSummary [data-mc-late]')){e.preventDefault();openLate();}});
function openLate(){try{openModule('tasks');}catch(e){globalThis.__mgtC&&globalThis.__mgtC(182,e)}setTimeout(function(){var b=[].slice.call(document.querySelectorAll('#tasksModule button, [data-tk-tab], .tkTabs button')).find(function(x){return /en retard/i.test(x.textContent);});if(b)b.click();},80);}

/* ---------- barre d'outils (ordinateur / tablette) ---------- */
var VIEWS=[['day','Jour'],['week','Semaine'],['month','Mois'],['year','Année']];
function toolbar(){var c=document.querySelector('#calendarModule .calendarControls');if(!c)return false;
  if(!$('mgtCalSeg')){var sel=$('calendarMode');var seg=document.createElement('div');seg.id='mgtCalSeg';seg.className='mcSeg';seg.setAttribute('role','group');seg.setAttribute('aria-label','Vue du calendrier');
    seg.innerHTML=VIEWS.map(function(v){return '<span role="button" tabindex="0" class="mcSegB" data-mc-view="'+v[0]+'" aria-pressed="false">'+v[1]+'</span>';}).join('');
    if(sel&&sel.parentNode===c)c.insertBefore(seg,sel.nextSibling);else c.appendChild(seg);}
  if(!$('mgtCalTasksBtn')){var b=document.createElement('button');b.type='button';b.id='mgtCalTasksBtn';b.className='secondary mcTasksBtn';b.innerHTML='🔔 Rappels';b.title='Tâches & rappels';b.setAttribute('aria-label','Ouvrir les tâches et rappels');
    var ref=$('calPreviewBtn');if(ref&&ref.parentNode===c)c.insertBefore(b,ref);else c.appendChild(b);}
  segState();return true;}
function segState(){var cur=pilotCalendarMode||'week',yr=!!($('annualCalendarModal')&&!$('annualCalendarModal').hidden);
  document.querySelectorAll('#mgtCalSeg [data-mc-view]').forEach(function(x){var on=yr?x.dataset.mcView==='year':x.dataset.mcView===cur;x.classList.toggle('on',on);x.setAttribute('aria-pressed',String(on));});}
function segGo(v){if(v==='year'){openAnnualCalendar();segState();return;}var s=$('calendarMode');if(s){s.value=v;s.dispatchEvent(new Event('change',{bubbles:true}));}else{pilotCalendarMode=v;renderCalendar();}}
document.addEventListener('click',function(e){var x=e.target.closest&&e.target.closest('#mgtCalSeg [data-mc-view]');if(x){segGo(x.dataset.mcView);return;}if(e.target.closest&&e.target.closest('#mgtCalTasksBtn')){try{openModule('tasks');}catch(er){globalThis.__mgtC&&globalThis.__mgtC(183,er)}}});
document.addEventListener('keydown',function(e){var x=e.target.closest&&e.target.closest('#mgtCalSeg [data-mc-view]');if(!x)return;if(e.key==='Enter'||e.key===' '){e.preventDefault();segGo(x.dataset.mcView);}
  else if(e.key==='ArrowRight'||e.key==='ArrowLeft'){var l=[].slice.call(document.querySelectorAll('#mgtCalSeg [data-mc-view]')),i=l.indexOf(x);var n=l[(i+(e.key==='ArrowRight'?1:l.length-1))%l.length];if(n){e.preventDefault();n.focus();}}});

/* ---------- menu du clic droit (existant) et confirmation detaillee ---------- */
document.addEventListener('contextmenu',function(e){var el=e.target.closest&&e.target.closest('#planningCalendar [data-event-id]');if(!el)return;var a=calendarActionMap[el.dataset.eventId];if(!a||typeof showCalendarContext!=='function')return;
  e.preventDefault();e.stopPropagation();showCalendarContext(a,e.clientX,e.clientY);var m=$('calendarContextMenu');if(m){var f=m.querySelector('button');if(f)try{f.focus();}catch(x){globalThis.__mgtC&&globalThis.__mgtC(184,x)}}},true);
document.addEventListener('keydown',function(e){if(e.key!=='ContextMenu'&&!(e.shiftKey&&e.key==='F10'))return;var el=e.target.closest&&e.target.closest('#planningCalendar [data-event-id]');if(!el)return;var a=calendarActionMap[el.dataset.eventId];if(!a)return;
  e.preventDefault();var r=el.getBoundingClientRect();showCalendarContext(a,r.left+10,r.bottom);var m=$('calendarContextMenu');if(m){var f=m.querySelector('button');if(f)try{f.focus();}catch(x){globalThis.__mgtC&&globalThis.__mgtC(185,x)}}},true);
document.addEventListener('keydown',function(e){if(e.key!=='Escape')return;var m=$('calendarContextMenu');if(m&&!m.hidden){try{hideCalendarContext();}catch(x){m.hidden=true;}}});
var baseDel=window.deleteCalendarAction;
function delMessage(a){var who=(a.client&&a.client[fields.name])||'',d=actionMainDate(a),src=a.source||'manuel';
  var what=a._from==='history'?'Elle sera retirée du calendrier ; l’historique du client est conservé.':(src==='manuel'||(a._from==='planning'&&String(a.eventId).indexOf('manual-')===0))?'Elle sera retirée du calendrier et de la fiche client.':'C’est une action proposée automatiquement : elle sera masquée et ne sera plus proposée.';
  return 'Supprimer l’action « '+pretty(a.type)+' »'+(d?' du '+dateFr(d):'')+(who?' pour '+who:'')+' ?\n\n'+what+'\nCette opération ne peut pas être annulée.';}
function pretty(t){t=String(t||'action').replace(/_/g,' ').toLowerCase();if(t==='sav')return 'SAV';return t.charAt(0).toUpperCase()+t.slice(1);}
if(typeof baseDel==='function'){window.deleteCalendarAction=async function(a,skip){if(!a||!a.client)return baseDel.apply(this,arguments);if(!skip&&!await MGT_DLG.confirmer(delMessage(a)))return;return baseDel.call(this,a,true);};}

/* ---------- apercu, impression, PDF ---------- */
if(typeof CalendrierPreview==='object'&&CalendrierPreview){
  CalendrierPreview.navigate=function(dir){var m=pilotCalendarMode||'week',d=pilotCalendarDate;
    pilotCalendarDate=m==='day'?addDays(d,dir):m==='week'?addDays(d,7*dir):new Date(d.getFullYear(),d.getMonth()+dir,1);renderPilotage();this.render();};
  CalendrierPreview.print=function(){try{this.close();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(186,e)}doc('print');};
  CalendrierPreview.exportPdf=function(){try{this.close();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(187,e)}doc('pdf');};}
function period(){var m=pilotCalendarMode||'week',d=new Date(pilotCalendarDate);d.setHours(0,0,0,0);var days=[],label;
  if(m==='day'){days=[d];label=d.toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long',year:'numeric'});}
  else if(m==='week'){var s=startOfWeek(d);for(var i=0;i<7;i++)days.push(addDays(s,i));label='semaine du '+days[0].toLocaleDateString('fr-FR',{day:'numeric',month:'long'})+' au '+days[6].toLocaleDateString('fr-FR',{day:'numeric',month:'long',year:'numeric'});}
  else{var f=new Date(d.getFullYear(),d.getMonth(),1),l=new Date(d.getFullYear(),d.getMonth()+1,0);for(var x=new Date(f);x<=l;x=addDays(x,1))days.push(new Date(x));label=monthTitle(d);}
  return {mode:m,days:days,label:label};}
function mins(v){var r=/^(\d{1,2}):(\d{2})/.exec(String(v||'').trim());return r?(+r[1])*60+(+r[2]):null;}
function model(){var P=period(),set=new Set(P.days.map(dateIso)),q=(($('calendarQuickSearch')||{}).value||'').trim(),ql=q.toLocaleLowerCase('fr'),f=MGT_CALF.values(),pil=!!(f.city||f.commercial);
  window.__p7cal=1;var L;try{L=(window.MGT_TI1?MGT_TI1.calAvec(allPlanningActions(),{rappels:false}):allPlanningActions());}finally{window.__p7cal=0;}
  var list=[];L.forEach(function(a,i){var d=parseDateValue(actionMainDate(a));if(!d)return;var iso=dateIso(d);if(!set.has(iso))return;if(norm(a.status).includes('archive'))return;if(pil&&!MGT_CALF.match(a.client,a))return;
    if(ql&&![a.client&&a.client[fields.name],a.type,a.objective,a.priority,a.status,actionCommercial(a)].join(' ').toLocaleLowerCase('fr').includes(ql))return;var s=mins(a.startTime||a.start_time||a.time||a.heure||a.heureDebut||a.debut);list.push({a:a,iso:iso,s:s,i:i});});
  list.sort(function(x,y){return x.iso<y.iso?-1:x.iso>y.iso?1:((x.s===null?-1:x.s)-(y.s===null?-1:y.s))||x.i-y.i;});
  var st=window.MGT_CAL_VIEWS?MGT_CAL_VIEWS.statusOf:function(a){return {l:a.status||''};},cnt={terrain:0,sav:0,relance:0,bureau:0},late=0,prev='';
  var rows=list.map(function(x){var a=x.a,k=of(a),s=st(a),e=mins(a.endTime||a.end_time||a.heureFin||a.fin);cnt[k]++;if(s.k==='late')late++;var first=x.iso!==prev;prev=x.iso;
    var hm=function(m){return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');};
    return [{t:first?parseDateValue(x.iso).toLocaleDateString('fr-FR',{weekday:'short',day:'2-digit',month:'2-digit'}):'',b:first},{t:x.s===null?'Journée':hm(x.s)+(e!==null&&e>x.s?'–'+hm(e):'')},{t:(a.client&&a.client[fields.name])||'-',b:true},{t:pretty(a.type)},{t:CATS[k].l},{t:actionCommercial(a)},{t:s.l,hl:s.k==='late'},{t:a.objective||''}];});
  var filters=['Période : '+P.label];if(f.commercial)filters.push('Commercial : '+f.commercial);if(f.city)filters.push('Ville : '+f.city);if(q)filters.push('Recherche : « '+q+' »');
  var stamp=new Date();stamp=stamp.getFullYear()+'-'+String(stamp.getMonth()+1).padStart(2,'0')+'-'+String(stamp.getDate()).padStart(2,'0');
  return {key:'planning',title:'Planning — '+P.label,file:'INTERNE_Planning_'+(P.mode==='day'?'jour':P.mode==='week'?'semaine':'mois')+'_'+dateIso(P.days[0])+'_'+stamp,
    cx:{generated:new Date().toLocaleDateString('fr-FR')+' à '+new Date().toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'}),user:(function(){try{return syncUser()||'';}catch(e){return '';}})(),filters:filters},
    cols:[{h:'Date',w:20,align:'left'},{h:'Horaire',w:20,align:'left'},{h:'Client',w:52,align:'left'},{h:'Type',w:30,align:'left'},{h:'Catégorie',w:20,align:'left'},{h:'Commercial',w:26,align:'left'},{h:'Statut',w:20,align:'left'},{h:'Objectif',w:80,align:'left'}],
    rows:rows,foot:[],summary:[rows.length+' action'+(rows.length>1?'s':'')].concat(['terrain','sav','relance','bureau'].map(function(k){return CATS[k].l+' : '+cnt[k];})).concat(['En retard : '+late]),
    notes:'Actions de la période affichée, mêmes filtres que le calendrier. Actions archivées et « Visites à planifier » masquées non incluses. Horaires facultatifs : « Journée » = sans horaire.'};}
function doc(kind){try{if(!window.MGT_EXPORTS)throw new Error('module d’impression indisponible');var m=model();if(!m.rows.length){alert('Aucune action à '+(kind==='pdf'?'exporter':'imprimer')+' pour cette période.');return null;}
    if(kind==='pdf'){/* GTM : moteur PDF chargé au premier export */return (typeof MGT_EXPORTS.chargerPdf==='function'?MGT_EXPORTS.chargerPdf():Promise.resolve()).then(function(){var d=MGT_EXPORTS.pdfDoc(m);try{toast('PDF exporté : '+m.file+'.pdf');}catch(e){}return d;}).catch(function(e){console.error('[CALENDRIER] pdf',e);alert('Export PDF impossible : '+e.message);return null;});}return MGT_EXPORTS.printDoc(m);}
  catch(e){console.error('[CALENDRIER] '+kind,e);alert((kind==='pdf'?'Export PDF':'Impression')+' impossible : '+e.message);return null;}}

/* ---------- divers ---------- */
var baseADD=window.renderAnnualDateDetail;
if(typeof baseADD==='function'){window.renderAnnualDateDetail=function(){var r=baseADD.apply(this,arguments);var t=$('annualDayTasksTitle');if(t&&/TÃches|TÃ¢ches/.test(t.textContent))t.textContent=t.textContent.replace(/TÃ¢ches|TÃches/,'Tâches');return r;};}
var baseOAC=window.openAnnualCalendar;if(typeof baseOAC==='function'){window.openAnnualCalendar=function(){var r=baseOAC.apply(this,arguments);segState();return r;};}
var baseClose=window.closePanel;if(typeof baseClose==='function'){window.closePanel=function(id){var r=baseClose.apply(this,arguments);if(id==='annualCalendarModal')segState();return r;};}

/* ---------- branchement sur le rendu ---------- */
var previous=window.renderCalendar;
var render=function(){var r=previous.apply(this,arguments);try{legend();summary();toolbar();segState();}catch(e){console.warn('[CALENDRIER] harmonisation',e);}return r;};
render.__p7=1;render.__mgtCalUx=VERSION;
window.renderCalendar=render;
function init(){legend();toolbar();try{summary();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(189,e)}}
if(!init||!legend()){var tries=0,iv=setInterval(function(){if((legend()&&toolbar())||++tries>40){clearInterval(iv);try{summary();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(190,e)}}},250);}else{init();}
window.MGT_CAL_UX={version:VERSION,category:of,model:model,print:function(){return doc('print');},pdf:function(){return doc('pdf');},summary:summary,_previous:previous};
})();
