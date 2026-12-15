/* =====================================================================
   MGT CRM V4.7.0_VI12 — Calendrier ⇄ SAV automatisé
   A) Action « SAV » du calendrier : choix des machines (matricules) + type → intervention créée dans le module SAV.
   B) Action SAV terminée sans intervention : proposition de la créer ; bouton « Créer / lier l'intervention »
      pour les actions existantes (création, ou liaison à une intervention déjà saisie).
   Synchronisation dans les deux sens (statut, date, machines) ; une intervention créée dans le module SAV
   est ajoutée au calendrier. Droits : sans droit de création SAV, le type « SAV » n'est pas proposé.
   Écritures : DataManager + file de synchronisation (comme le module SAV). Aucune suppression :
   une action supprimée annule l'intervention ; une intervention annulée archive l'action.
   ===================================================================== */
(function(){
'use strict';
var VERSION='V4.7.0_VI12';
var EPOCH='2026-11-28'; /* les interventions créées dans le module SAV à partir de cette date sont ajoutées au calendrier */
function $(id){return document.getElementById(id);}
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(m){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m];});}
function nz(s){return String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().trim();}
var GC={};function g(n){if(typeof window[n]!=='undefined')return window[n];if(n in GC)return GC[n];try{var v=window.__gtmGlob(n);if(typeof v==='function'||n==='fields')GC[n]=v;return v;}catch(e){return undefined;}}
function F(k){try{return g('fields')[k]||k;}catch(e){return k;}}
function clients(){try{var C=window.__gtmGlob('CLIENTS');return Array.isArray(C)?C:[];}catch(e){return [];}}
function cById(id){return clients().find(function(c){return String(c[F('id')])===String(id);})||null;}
function can(m,a){try{return typeof window.CRM_CAN!=='function'||window.CRM_CAN(m,a);}catch(e){return true;}}
function who(){try{var s=g('syncUser');return (s&&s())||(window.CRM_USER&&(CRM_USER.full_name||CRM_USER.username))||'';}catch(e){return '';}}
function say(t){try{var f=g('toast');if(f)f(t);}catch(e){globalThis.__mgtC&&globalThis.__mgtC(402,e)}}
function today(){var d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function frDate(s){s=String(s||'');return /^\d{4}-\d{2}-\d{2}/.test(s)?s.slice(8,10)+'/'+s.slice(5,7)+'/'+s.slice(0,4):s;}
function isSav(a){if(!a)return false;try{if(window.MGT_CAL_CAT)return MGT_CAL_CAT.of(a)==='sav';}catch(e){globalThis.__mgtC&&globalThis.__mgtC(403,e)}return /sav|interv|depann|maint/i.test(a.type||'');}
function TYPES(){return (window.MGT_SAV&&MGT_SAV.TYPES)||[['depannage','Dépannage'],['maintenance','Maintenance préventive'],['installation','Installation']];}
function typeLab(k){var t=TYPES().find(function(x){return x[0]===k;});return t?t[1]:(k||'');}
function stLab(k){var t=((window.MGT_SAV&&MGT_SAV.STATUTS)||[]).find(function(x){return x[0]===k;});return t?t[1]:(k||'');}
function machinesOf(c){var L=[];try{L=window.MGT_MACH?MGT_MACH.withIds(c):(c.Machines||[]);}catch(e){L=[];}return L.filter(function(m){return m&&String((m.commercial||'')+(m.model||'')+(m.serial||'')+(m.year||'')).trim();});} /* machines renseignées seulement (une fiche vierge contient une ligne vide) */
function mLabel(m){return m?[m.commercial||m.model||'Machine',m.serial?'n° '+m.serial:''].filter(Boolean).join(' · '):'';}
function midsOf(iv){var a=Array.isArray(iv&&iv.machineIds)?iv.machineIds.filter(Boolean):[];if(iv&&iv.machineId&&a.indexOf(iv.machineId)<0)a.unshift(iv.machineId);return a;}
/* correspondance des statuts */
function calToIv(st){var s=nz(st);if(s.indexOf('termine')>=0||s.indexOf('realise')>=0||s.indexOf('fait')>=0)return 'terminee';if(s.indexOf('cours')>=0)return 'en_cours';if(s.indexOf('archive')>=0||s.indexOf('annul')>=0)return 'annulee';return 'planifiee';}
function ivToCal(st,cur){if(st==='terminee')return 'Termine';if(st==='en_cours')return 'En cours';if(st==='annulee')return 'Archive';return calToIv(cur)==='planifiee'&&cur?cur:'En attente';}
function sigA(a){return [calToIv(a.status),String(a.date||'').slice(0,10),(a.savMachineIds||[]).join('+')].join('|');}
function sigI(iv){return [iv.statut||'planifiee',String(iv.date||'').slice(0,10),midsOf(iv).join('+')].join('|');}
function newIvId(){var d=new Date();return 'INT-'+d.getFullYear()+String(d.getMonth()+1).padStart(2,'0')+String(d.getDate()).padStart(2,'0')+'-'+__mgtAlea().toString(36).slice(2,6).toUpperCase();}
function journal(iv,action,detail){iv.historique=(Array.isArray(iv.historique)?iv.historique:[]).concat([{ts:new Date().toISOString(),user:who(),action:action,detail:detail||''}]).slice(-200);}
function labels(machines,ids){var labs={};ids.forEach(function(k){var m=machines.find(function(x){return x&&x.id===k;});labs[k]=m?mLabel(m):k;});return labs;}

/* ---------------- écriture (même chemin que le module SAV) ---------------- */
var busy=false,LOCAL={}; /* LOCAL : éléments créés / liés sur cet appareil pendant la session */
async function write(cid,mutate,meta){
  var fresh=await g('dbGet')('crm_clients',String(cid));if(!fresh)throw new Error('fiche client introuvable');
  var plan=(Array.isArray(fresh.Planning)?fresh.Planning:[]).map(function(x){return x&&typeof x==='object'?Object.assign({},x):x;});
  var ivs=(Array.isArray(fresh.Interventions)?fresh.Interventions:[]).map(function(x){return x&&typeof x==='object'?Object.assign({},x):x;});
  var machines=window.MGT_MACH?MGT_MACH.withIds(fresh).map(function(m){if(!m||typeof m!=='object')return m;var o=Object.assign({},m);delete o.__virtualId;return o;}):(fresh.Machines||[]);
  var r=mutate(plan,ivs,machines,fresh);if(r===false)return false;
  var patch={Planning:plan,Interventions:ivs};if(window.MGT_MACH&&JSON.stringify(machines)!==JSON.stringify(fresh.Machines||[]))patch.Machines=machines;
  var ok=await dm.updateClient(String(cid),patch);if(!ok)throw new Error('enregistrement refusé');
  try{mgtFileSync('UPDATE',String(cid),null,{events:meta||[],force:true});}catch(e){console.warn('[CAL-SAV] file de synchro',e);}
  return true;}
function makeIv(a,ids,type,machines){var now=new Date().toISOString();var labs=labels(machines,ids);
  var iv={id:newIvId(),createdAt:now,createdBy:who(),updatedAt:now,type:type||'depannage',typeAutre:'',statut:calToIv(a.status),priorite:/haute|urgent/i.test(a.priority||'')?'urgente':'normale',
    date:String(a.date||today()).slice(0,10),dateFin:'',technicien:a.commercial||who(),demande:a.objective||'',diagnostic:'',travaux:'',duree:null,
    machineId:ids[0],machineIds:ids.slice(),machineLabels:labs,machineLabel:ids.map(function(k){return labs[k];}).join(' + '),sourceActionId:String(a.id)};
  if(iv.statut==='terminee')iv.dateFin=iv.date;
  journal(iv,'CREATION',typeLab(iv.type)+' · '+stLab(iv.statut)+(ids.length>1?' · '+ids.length+' machines':'')+' · créée automatiquement depuis le calendrier');
  return iv;}

/* ---------------- réconciliation (après chaque enregistrement) ---------------- */
function plan(c){return Array.isArray(c.Planning)?c.Planning:[];}
function needs(c){var P=plan(c),I=Array.isArray(c.Interventions)?c.Interventions:[];var out=[];
  P.forEach(function(a){if(!a||!a.id||!isSav(a))return;
    var iv=a.savIvId?I.find(function(x){return x&&x.id===a.savIvId;}):I.find(function(x){return x&&x.sourceActionId&&String(x.sourceActionId)===String(a.id);});
    if(!iv){if(a.savIvId&&!a.savLost)out.push({k:'ivLost',a:a});else if(a.savCreate&&(a.savMachineIds||[]).length){var age=Date.now()-(+String(a.id).replace(/^E/,'')||0);if(LOCAL[a.id]||age>600000)out.push({k:'create',a:a});}return;}
    if(!a.savIvId||!a.savSync||!iv.calSync){out.push({k:'baseline',a:a,iv:iv});return;}
    var sa=sigA(a),si=sigI(iv);if(sa===a.savSync&&si===iv.calSync)return;out.push({k:'sync',a:a,iv:iv,sa:sa,si:si});});
  I.forEach(function(iv){if(!iv||!iv.id)return;var linked=iv.sourceActionId&&P.some(function(a){return a&&String(a.id)===String(iv.sourceActionId);});
    if(iv.sourceActionId&&!linked&&iv.calSync&&!iv.calLost){out.push({k:'actLost',iv:iv});return;}
    if(!iv.sourceActionId&&!iv.calSync&&String(iv.createdAt||'')>=EPOCH){var age=Date.now()-Date.parse(iv.createdAt||0);if(LOCAL[iv.id]||age>600000||String(iv.createdBy||'')===who())out.push({k:'addAct',iv:iv});}});
  return out;}
function applyTo(P,I,machines,job){var a=P.find(function(x){return x&&job.a&&String(x.id)===String(job.a.id);}),iv=job.iv?I.find(function(x){return x&&x.id===job.iv.id;}):null,now=new Date().toISOString(),msgs=[];
  if(job.k==='create'){if(!can('sav','create'))return null;if(I.some(function(x){return x&&String(x.sourceActionId)===String(a.id);}))return null;
    var ids=(a.savMachineIds||[]).filter(function(k){return machines.some(function(m){return m&&m.id===k;});});if(!ids.length)return null;
    var n=makeIv(a,ids,a.savType,machines);I.push(n);a.savIvId=n.id;delete a.savCreate;a.savMachineIds=ids;a.savSync=sigA(a);n.calSync=sigI(n);LOCAL[n.id]=1;msgs.push('Intervention '+n.id+' créée dans le module SAV');return msgs;}
  if(job.k==='baseline'){a.savIvId=iv.id;if(!(a.savMachineIds||[]).length)a.savMachineIds=midsOf(iv);if(!a.savType)a.savType=iv.type;
    /* liaison choisie par l'utilisateur : l'action suit l'intervention (plus complète) ; liaison automatique des anciennes copies : rien n'est modifié */
    if(a.savAlign){if(!can('calendar','edit'))return null;var st=ivToCal(iv.statut,a.status);if(calToIv(a.status)!==iv.statut){a.status=st;if(st==='Archive'&&!a.motif)a.motif='Intervention annulée dans le module SAV';}
      if(iv.date&&String(a.date||'').slice(0,10)!==String(iv.date).slice(0,10))a.date=String(iv.date).slice(0,10);a.savMachineIds=midsOf(iv);delete a.savAlign;}
    a.savSync=sigA(a);a.savSyncAt=now;iv.calSync=sigI(iv);return msgs;}
  if(job.k==='sync'){var calCh=job.sa!==a.savSync,ivCh=job.si!==iv.calSync;var fromIv=ivCh&&(!calCh||String(iv.updatedAt||'')>String(a.savSyncAt||''));
    if(fromIv){if(!can('calendar','edit'))return null;var st2=ivToCal(iv.statut,a.status);if(calToIv(a.status)!==iv.statut){a.status=st2;if(st2==='Archive'&&!a.motif)a.motif='Intervention annulée dans le module SAV';msgs.push('Calendrier : statut « '+st2+' »');}
      if(iv.date&&String(a.date||'').slice(0,10)!==String(iv.date).slice(0,10)){a.date=String(iv.date).slice(0,10);msgs.push('Calendrier : date '+frDate(a.date));}
      a.savMachineIds=midsOf(iv);}
    else{if(!can('sav','edit'))return null;var ch=[],ns=calToIv(a.status);
      if(ns!==iv.statut){ch.push('Statut : '+stLab(iv.statut)+' → '+stLab(ns));iv.statut=ns;if(ns==='terminee'&&!iv.dateFin)iv.dateFin=String(a.date||iv.date||'').slice(0,10);}
      var nd=String(a.date||'').slice(0,10);if(nd&&nd!==String(iv.date||'').slice(0,10)){ch.push('Date : '+frDate(iv.date)+' → '+frDate(nd));iv.date=nd;if(iv.dateFin&&iv.dateFin<nd)iv.dateFin=iv.statut==='terminee'?nd:'';}
      var am=(a.savMachineIds||[]).filter(function(k){return machines.some(function(m){return m&&m.id===k;});});if(am.length&&am.join('+')!==midsOf(iv).join('+')){var labs=labels(machines,am);ch.push('Machines : '+(iv.machineLabel||'—')+' → '+am.map(function(k){return labs[k];}).join(' + '));iv.machineId=am[0];iv.machineIds=am;iv.machineLabels=labs;iv.machineLabel=am.map(function(k){return labs[k];}).join(' + ');}
      if(ch.length){iv.updatedAt=now;journal(iv,'MODIFICATION',ch.join(' ; ')+' · depuis le calendrier');msgs.push('Intervention '+iv.id+' mise à jour');}}
    a.savSync=sigA(a);a.savSyncAt=now;iv.calSync=sigI(iv);return msgs;}
  if(job.k==='ivLost'){a.savLost=true;msgs.push('Intervention liée introuvable (action conservée)');return msgs;}
  if(job.k==='actLost'){if(!can('sav','edit'))return null;iv.calLost=true;if(iv.statut!=='terminee'&&iv.statut!=='annulee'){journal(iv,'MODIFICATION','Statut : '+stLab(iv.statut)+' → Annulée · action du calendrier supprimée');iv.statut='annulee';iv.updatedAt=now;msgs.push('Intervention '+iv.id+' annulée (action du calendrier supprimée)');}return msgs;}
  if(job.k==='addAct'){if(!can('calendar','create'))return null;if(iv.sourceActionId)return null;
    var na={id:'E'+Date.now()+Math.floor(__mgtAlea()*90+10),date:String(iv.date||today()).slice(0,10),offerId:'',type:'SAV',priority:iv.priorite==='urgente'?'Haute':'Moyenne',status:ivToCal(iv.statut,''),commercial:iv.technicien||who(),
      objective:typeLab(iv.type)+(iv.demande?' — '+iv.demande:''),motif:iv.statut==='annulee'?'Intervention annulée dans le module SAV':'',relanceDate:'',photoName:'',photoData:'',savIvId:iv.id,savType:iv.type,savMachineIds:midsOf(iv)};
    na.savSync=sigA(na);na.savSyncAt=now;P.push(na);iv.sourceActionId=na.id;iv.calSync=sigI(iv);msgs.push('Intervention '+iv.id+' ajoutée au calendrier');return msgs;}
  return null;}
var tR=0,again=false;
function schedule(ms){clearTimeout(tR);tR=setTimeout(reconcile,ms||400);}
async function reconcile(){if(busy){again=true;return;}busy=true;var wrote=false,notes=[];
  try{var C=clients();for(var i=0;i<C.length;i++){var c=C[i];if(!c||(!plan(c).length&&!(c.Interventions||[]).length))continue;var jobs=needs(c);if(!jobs.length)continue;
      var cid=String(c[F('id')]),meta=[];
      var ok=await write(cid,function(P,I,M){var any=false;jobs.forEach(function(j){var r=applyTo(P,I,M,j);if(r){any=true;notes=notes.concat(r);var ev=j.a?j.a.id:(j.iv&&P.length?P[P.length-1].id:null);if(ev)meta.push({eventId:String(ev),mode:j.k==='addAct'?'add':'edit'});}});return any?true:false;},meta);
      if(ok)wrote=true;}
    if(wrote){var rb=window.__vi12BaseRebuild||g('rebuildClientCache');await rb();refreshViews();if(notes.length)say(notes.slice(0,2).join(' · ')+(notes.length>2?' (+'+(notes.length-2)+')':''));}}
  catch(e){console.warn('[CAL-SAV] synchronisation',e);}
  finally{busy=false;if(again){again=false;schedule(300);}}}
function refreshViews(){try{var oi=$('mgtSavCalInfo');if(oi){oi.removeAttribute('data-iv');var md=$('svModal');if(md&&!md.hidden)md.dispatchEvent(new CustomEvent('mgt-vi12-info'));if(window.__vi12Info)window.__vi12Info();}}catch(e){globalThis.__mgtC&&globalThis.__mgtC(404,e)}['renderCalendar'].forEach(function(n){try{var f=g(n);if(typeof f==='function')f();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(405,e)}});try{if(window.MGT_SAV&&MGT_SAV.render)MGT_SAV.render();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(406,e)}try{if(window.MGT_VI11&&MGT_VI11.renderHome){var h=$('mgtHomeDashboard');if(h&&getComputedStyle(h).display!=='none')MGT_VI11.renderHome();}}catch(e){globalThis.__mgtC&&globalThis.__mgtC(407,e)}}
/* déclenchement : après chaque reconstruction du cache clients (tous les enregistrements y passent) */
(function(){var base=window.rebuildClientCache;if(typeof base!=='function')return;window.__vi12BaseRebuild=base;var w=async function(){var r=await base.apply(this,arguments);if(busy)again=true;else schedule(350);return r;};for(var k in base)try{w[k]=base[k];}catch(e){globalThis.__mgtC&&globalThis.__mgtC(408,e)}window.rebuildClientCache=w;try{rebuildClientCache=w;}catch(e){globalThis.__mgtC&&globalThis.__mgtC(409,e)}})();
document.addEventListener('mgt-crm-user-ready',function(){schedule(1500);});
setTimeout(function(){schedule(2500);},2500);

/* ---------------- A) fenêtre de l'action : machines + type + création ---------------- */
function curEdit(){try{return window.__gtmGlob('currentEventEdit');}catch(e){return null;}}
function curAction(){var ce=curEdit();if(!ce||!ce.eventId)return null;var c=cById(ce.clientId);if(!c)return null;return plan(c).find(function(a){return a&&String(a.id)===String(ce.eventId);})||null;}
function edClient(){try{var f=g('clientByInput');var v=($('eventClientInput')||{}).value||'';return f&&v?f(v):null;}catch(e){return null;}}
function linkedIv(c,a){if(!c||!a)return null;var I=c.Interventions||[];return a.savIvId?I.find(function(x){return x&&x.id===a.savIvId;}):I.find(function(x){return x&&String(x.sourceActionId)===String(a.id);});}
function savSelected(){var t=$('eventTypeInput');return !!t&&/sav/i.test(t.value||'');}
var boxState={key:null};
function renderBox(){var t=$('eventTypeInput');if(!t)return;var lab=t.closest('label')||t;var box=$('mgtSavBox');
  /* droit : sans droit de création SAV, le type « SAV » n'est pas proposé (sauf action SAV existante, conservée telle quelle) */
  var a=curAction(),okCreate=can('sav','create');[].slice.call(t.options).forEach(function(o){if(/sav/i.test(o.value)){var keep=a&&isSav(a);o.disabled=!okCreate&&!keep;o.title=o.disabled?'Droit SAV requis pour planifier une intervention':'';}});
  if(!okCreate&&savSelected()&&!(a&&isSav(a))){t.value='visite';}
  if(!savSelected()){if(box)box.hidden=true;return;}
  var c=edClient(),iv=linkedIv(c,a),ms=c?machinesOf(c):[],sel=iv?midsOf(iv):(a&&a.savMachineIds)||[];
  var key=[c?c[F('id')]:'',a?a.id:'',iv?iv.id:'',ms.length].join('|');
  if(!box){box=document.createElement('div');box.id='mgtSavBox';box.className='mgtSavBox';lab.insertAdjacentElement('afterend',box);}
  box.hidden=false;if(boxState.key===key&&box.innerHTML)return;boxState.key=key;
  var h='<div class="msHead"><b>Intervention SAV</b>'+(iv?'<span class="msLinked">Liée : <code>'+esc(iv.id)+'</code> · '+esc(stLab(iv.statut))+'</span><button type="button" class="secondary msOpen" data-sav-open="'+esc(iv.id)+'">Ouvrir la fiche SAV</button>':'<span class="msHint">apparaîtra aussi dans le module SAV</span>')+'</div>';
  if(!c)h+='<p class="msWarn">Choisissez d’abord le client : ses machines s’afficheront ici.</p>';
  else if(!ms.length)h+='<p class="msWarn">Aucune machine enregistrée pour ce client : ajoutez-la dans « Parc machines » (matricule), puis revenez ici.</p>';
  else{h+='<div class="msLbl" id="msLbl">Machine(s) concernée(s) — matricule</div><div class="msList" role="group" aria-labelledby="msLbl">'+ms.map(function(m){var on=sel.indexOf(m.id)>=0;return '<label class="msM'+(on?' on':'')+'"><input type="checkbox" data-sav-m value="'+esc(m.id)+'"'+(on?' checked':'')+'><span><b>'+esc(m.serial||'Matricule non renseigné')+'</b><small>'+esc(m.commercial||m.model||'Machine')+'</small></span></label>';}).join('')+'</div>';
    var ty=iv?iv.type:(a&&a.savType)||'depannage';
    h+='<label class="msTy">Type d’intervention<select id="msType"'+(iv?' disabled title="Modifiable dans la fiche SAV"':'')+'>'+TYPES().map(function(x){return '<option value="'+x[0]+'"'+(x[0]===ty?' selected':'')+'>'+esc(x[1])+'</option>';}).join('')+'</select></label>';
    if(!iv)h+='<label class="msAuto"><input type="checkbox" id="msCreate"'+(okCreate?' checked':' disabled')+'><span><b>Créer l’intervention dans le module SAV</b><small>N° attribué à l’enregistrement · statut, date et machines synchronisés avec cette action</small></span></label>';
    else h+='<p class="msNote">Statut, date et machines restent synchronisés avec l’intervention (dans les deux sens).</p>';}
  if(!okCreate&&!iv)h+='<p class="msWarn">Droit SAV requis : aucune intervention ne sera créée.</p>';
  box.innerHTML=h;}
function readBox(){var box=$('mgtSavBox');if(!box||box.hidden)return null;return {mids:[].slice.call(box.querySelectorAll('input[data-sav-m]:checked')).map(function(x){return x.value;}),type:($('msType')||{}).value||'depannage',create:!!($('msCreate')&&$('msCreate').checked&&!$('msCreate').disabled)};}
document.addEventListener('change',function(e){var t=e.target;if(!t)return;if(t.id==='eventTypeInput'||t.id==='eventClientInput'){boxState.key=null;renderBox();}
  if(t.matches&&t.matches('#mgtSavBox input[data-sav-m]')){var l=t.closest('.msM');if(l)l.classList.toggle('on',t.checked);}});
document.addEventListener('input',function(e){if(e.target&&e.target.id==='eventClientInput'){boxState.key=null;setTimeout(renderBox,50);}});
document.addEventListener('click',function(e){var o=e.target.closest&&e.target.closest('[data-sav-open]');if(!o)return;var c=edClient()||null;var id=o.getAttribute('data-sav-open');var cc=c||clients().find(function(x){return (x.Interventions||[]).some(function(v){return v&&v.id===id;});});
  if(cc&&window.MGT_SAV){try{var md=$('eventModal');if(md)md.hidden=true;}catch(x){globalThis.__mgtC&&globalThis.__mgtC(410,x)}try{var td=$('taskDetailModal');if(td)td.hidden=true;}catch(x){globalThis.__mgtC&&globalThis.__mgtC(411,x)}MGT_SAV.openFiche(String(cc[F('id')]),id);}});
(function(){var md=$('eventModal');if(!md)return;new MutationObserver(function(){if(!md.hidden){boxState.key=null;setTimeout(renderBox,30);}}).observe(md,{attributes:true,attributeFilter:['hidden']});})();
/* validation avant l'enregistrement (+ proposition B : action SAV terminée sans intervention) */
window.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('#eventSaveBtn,#eventDoneBtn');if(!b||!savSelected())return;
  var a=curAction(),c=edClient(),iv=linkedIv(c,a),r=readBox()||{mids:[],create:false};
  var done=b.id==='eventDoneBtn'||calToIv(($('eventStatusInput')||{}).value)==='terminee';
  if(!can('sav','create')&&!(a&&isSav(a))){e.preventDefault();e.stopImmediatePropagation();MGT_DLG.informer('Droit SAV requis : vous ne pouvez pas planifier d’intervention SAV.');return;}
  if(!iv&&!r.create&&done&&can('sav','create')&&c&&machinesOf(c).length&&b.dataset.mgtA7!=='1'){e.preventDefault();e.stopImmediatePropagation();MGT_DLG.confirmer('Cette action SAV est terminée sans intervention dans le module SAV.\nCréer l’intervention maintenant ?').then(function(ok){if(ok){var cb=$('msCreate');if(cb){cb.checked=true;}}setTimeout(function(){b.dataset.mgtA7='1';try{b.click();}finally{delete b.dataset.mgtA7;}},0);});return;}
  if((r.create||iv)&&!r.mids.length){e.preventDefault();e.stopImmediatePropagation();MGT_DLG.informer('Choisissez la machine concernée (matricule) pour l’intervention SAV.');var l=$('msLbl');if(l)l.scrollIntoView({block:'center'});return;}
  PENDING={mids:r.mids,type:r.type,create:r.create&&!iv,ed:curEdit()?String(curEdit().eventId||''):'',at:Date.now()};},true);
var PENDING=null;
/* au moment de l'écriture du planning, les choix SAV sont posés sur l'action enregistrée */
(function(){var prev=window.saveEventWithPhoto;if(typeof prev!=='function')return;
  var w=async function(){var P=PENDING;PENDING=null;if(!P||Date.now()-P.at>15000||!savSelected())return prev.apply(this,arguments);
    var base=window.commitPlanning;if(typeof base!=='function')return prev.apply(this,arguments);
    window.commitPlanning=function(c,patch,list){try{var olds=new Set(plan(c).map(function(x){return x&&String(x.id);}));var t=(list||[]).filter(function(x){return x&&isSav(x)&&(P.ed?String(x.id)===P.ed:!olds.has(String(x.id)));}).pop();
        if(t){t.savMachineIds=P.mids.slice();t.savType=P.type;if(P.create){t.savCreate=true;LOCAL[t.id]=1;}}}catch(e){console.warn('[CAL-SAV]',e);}return base.apply(this,arguments);};
    try{return await prev.apply(this,arguments);}finally{window.commitPlanning=base;}};
  for(var k in prev)try{w[k]=prev[k];}catch(e){globalThis.__mgtC&&globalThis.__mgtC(412,e)}window.saveEventWithPhoto=w;try{saveEventWithPhoto=w;}catch(e){globalThis.__mgtC&&globalThis.__mgtC(413,e)}})();

/* ---------------- B) actions existantes : « Créer / lier l'intervention » ---------------- */
function openLink(cid,aid){var c=cById(cid);if(!c)return;var a=plan(c).find(function(x){return x&&String(x.id)===String(aid);});if(!a)return;
  if(!can('sav','create')){MGT_DLG.informer('Droit SAV requis.');return;}
  var ms=machinesOf(c),I=(c.Interventions||[]).filter(function(iv){return iv&&iv.id&&iv.statut!=='annulee'&&!iv.calLost&&!(iv.sourceActionId&&plan(c).some(function(x){return x&&String(x.id)===String(iv.sourceActionId);}));});
  var m=document.createElement('div');m.id='mgtSavLink';m.setAttribute('role','dialog');m.setAttribute('aria-modal','true');m.setAttribute('aria-labelledby','mslT');
  m.innerHTML='<div class="mslBox"><div class="mslHead"><strong id="mslT">Intervention SAV pour cette action</strong><span>'+esc(c[F('name')]||'')+' · '+esc(frDate(a.date))+' · '+esc(a.status||'En attente')+'</span></div>'
   +'<label class="mslOpt"><input type="radio" name="mslMode" value="new" checked> <b>Créer une nouvelle intervention</b></label><div class="mslPart" data-part="new">'
   +(ms.length?'<div class="msList">'+ms.map(function(x,i){return '<label class="msM'+(i===0&&ms.length===1?' on':'')+'"><input type="checkbox" data-sav-m value="'+esc(x.id)+'"'+(ms.length===1?' checked':'')+'><span><b>'+esc(x.serial||'Matricule non renseigné')+'</b><small>'+esc(x.commercial||x.model||'Machine')+'</small></span></label>';}).join('')+'</div><label class="msTy">Type d’intervention<select id="mslType">'+TYPES().map(function(x){return '<option value="'+x[0]+'"'+(x[0]==='depannage'?' selected':'')+'>'+esc(x[1])+'</option>';}).join('')+'</select></label>':'<p class="msWarn">Aucune machine enregistrée pour ce client (Parc machines).</p>')+'</div>'
   +'<label class="mslOpt"><input type="radio" name="mslMode" value="link"'+(I.length?'':' disabled')+'> <b>Lier à une intervention déjà saisie</b>'+(I.length?'':' <small>(aucune intervention libre pour ce client)</small>')+'</label><div class="mslPart" data-part="link" hidden>'
   +I.map(function(iv,i){return '<label class="mslIv"><input type="radio" name="mslIv" value="'+esc(iv.id)+'"'+(i===0?' checked':'')+'><span><b>'+esc(iv.id)+'</b> · '+esc(frDate(iv.date))+' · '+esc(typeLab(iv.type))+' · '+esc(stLab(iv.statut))+'<small>'+esc(iv.machineLabel||'')+'</small></span></label>';}).join('')+'<p class="msNote">Après liaison, le statut et la date de l’action suivent ceux de l’intervention, puis restent synchronisés.</p></div>'
   +'<div class="mslAct"><button type="button" class="secondary" data-msl="x">Annuler</button><button type="button" class="primary" data-msl="ok">Valider</button></div></div>';
  document.body.appendChild(m);var first=m.querySelector('input');if(first)first.focus();
  m.addEventListener('change',function(e){if(e.target.name==='mslMode'){m.querySelectorAll('.mslPart').forEach(function(p){p.hidden=p.getAttribute('data-part')!==e.target.value;});}if(e.target.matches('input[data-sav-m]')){var l=e.target.closest('.msM');if(l)l.classList.toggle('on',e.target.checked);}});
  m.addEventListener('keydown',function(e){if(e.key==='Escape'){e.stopPropagation();m.remove();}});
  m.addEventListener('click',async function(e){if(e.target===m){m.remove();return;}var b=e.target.closest('[data-msl]');if(!b)return;if(b.getAttribute('data-msl')==='x'){m.remove();return;}
    var mode=(m.querySelector('input[name=mslMode]:checked')||{}).value;
    try{if(mode==='new'){var ids=[].slice.call(m.querySelectorAll('input[data-sav-m]:checked')).map(function(x){return x.value;});if(!ids.length){MGT_DLG.informer('Choisissez la machine concernée (matricule).');return;}var ty=($('mslType')||{}).value;
        await write(cid,function(P,I2,M){var x=P.find(function(y){return y&&String(y.id)===String(aid);});if(!x||I2.some(function(v){return v&&String(v.sourceActionId)===String(aid);}))return false;x.savMachineIds=ids;x.savType=ty;var n=makeIv(x,ids,ty,M);I2.push(n);x.savIvId=n.id;delete x.savCreate;x.savSync=sigA(x);x.savSyncAt=new Date().toISOString();n.calSync=sigI(n);LOCAL[n.id]=1;say('Intervention '+n.id+' créée dans le module SAV');},[{eventId:String(aid),mode:'edit'}]);}
      else{var ivid=(m.querySelector('input[name=mslIv]:checked')||{}).value;if(!ivid)return;
        await write(cid,function(P,I2){var x=P.find(function(y){return y&&String(y.id)===String(aid);}),v=I2.find(function(y){return y&&y.id===ivid;});if(!x||!v)return false;v.sourceActionId=String(aid);journal(v,'MODIFICATION','Liée à l’action du calendrier du '+frDate(x.date));v.updatedAt=new Date().toISOString();x.savIvId=v.id;delete x.savSync;delete v.calSync;x.savAlign=true;say('Action liée à l’intervention '+v.id);},[{eventId:String(aid),mode:'edit'}]);}
      m.remove();var rb=window.__vi12BaseRebuild||g('rebuildClientCache');await rb();schedule(50);refreshViews();try{var td=$('taskDetailModal');if(td&&!td.hidden)td.hidden=true;}catch(x){globalThis.__mgtC&&globalThis.__mgtC(414,x)}}
    catch(err){MGT_DLG.informer('Enregistrement impossible : '+err.message);}});}
/* fiche « Détail de la tâche » : intervention liée, ou bouton pour une action SAV non liée */
(function(){var prev=window.openTaskDetail;if(typeof prev!=='function')return;var w=function(a){var r=prev.apply(this,arguments);try{decorDetail(a);}catch(e){globalThis.__mgtC&&globalThis.__mgtC(415,e)}return r;};for(var k in prev)try{w[k]=prev[k];}catch(e){globalThis.__mgtC&&globalThis.__mgtC(416,e)}window.openTaskDetail=w;try{openTaskDetail=w;}catch(e){globalThis.__mgtC&&globalThis.__mgtC(417,e)}})();
function decorDetail(a){var body=$('taskDetailBody');if(!body||!a||!isSav(a)||!a.client)return;var old=$('mgtSavDetail');if(old)old.remove();var c=a.client,raw=plan(c).find(function(x){return x&&String(x.id)===String(a.id);});if(!raw)return;var iv=linkedIv(c,raw);
  var ms=machinesOf(c),ser=(iv?midsOf(iv):raw.savMachineIds||[]).map(function(k){var m=ms.find(function(x){return x.id===k;});return m?(m.serial||m.commercial):'';}).filter(Boolean);
  var d=document.createElement('div');d.id='mgtSavDetail';d.className='mgtSavDetail';
  d.innerHTML=iv?'<b>Intervention SAV</b> <code>'+esc(iv.id)+'</code> · '+esc(stLab(iv.statut))+(ser.length?' · '+ser.map(esc).join(', '):'')+' <button type="button" class="secondary" data-sav-open="'+esc(iv.id)+'">Ouvrir la fiche SAV</button>'
    :'<b>Aucune intervention SAV liée</b>'+(can('sav','create')?' <button type="button" class="primary" data-sav-link="'+esc(c[F('id')])+'|'+esc(raw.id)+'">Créer / lier l’intervention</button>':' <small>(droit SAV requis)</small>');
  body.appendChild(d);}
document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-sav-link]');if(!b)return;var p=b.getAttribute('data-sav-link').split('|');openLink(p[0],p[1]);});

/* ---------------- affichage : matricule + n° d'intervention sur les cartes du calendrier ---------------- */
function tagFor(a){if(!a||!a.client||!isSav(a))return '';var raw=plan(a.client).find(function(x){return x&&String(x.id)===String(a.eventId!=null?a.eventId:a.id);});if(!raw)return '';var iv=linkedIv(a.client,raw);var ms=machinesOf(a.client);
  var ser=(iv?midsOf(iv):raw.savMachineIds||[]).map(function(k){var m=ms.find(function(x){return x.id===k;});return m&&m.serial?m.serial:'';}).filter(Boolean);
  if(!ser.length&&!iv)return '';return (ser.length?ser.join(', '):'')+(iv?(ser.length?' · ':'')+iv.id:'');}
var dT=0;function decorCal(){var root=$('planningCalendar');if(!root)return;var map;try{map=window.__gtmGlob('calendarActionMap')||{};}catch(e){map={};}
  root.querySelectorAll('[data-event-id]').forEach(function(el){if(el.querySelector(':scope .mgtSavTag'))return;var a=map[el.getAttribute('data-event-id')];var t=tagFor(a);if(!t)return;var s=document.createElement('span');s.className='mgtSavTag';s.textContent=t;s.title='Intervention SAV : '+t;el.appendChild(s);});}
(function(){var root=$('planningCalendar');if(!root)return;new MutationObserver(function(){if(dT)return;dT=requestAnimationFrame(function(){dT=0;try{decorCal();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(418,e)}});}).observe(root,{childList:true,subtree:true});})();
/* fiche intervention (module SAV) : lien vers l'action du calendrier */
(function(){var md=$('svModal');if(!md)return;var info=function(){if(md.hidden)return;setTimeout(function(){var idEl=md.querySelector('#svmSub .svId');var old=md.querySelector('#mgtSavCalInfo');if(!idEl){if(old)old.remove();return;}if(old&&old.getAttribute('data-iv')===idEl.textContent.trim())return;if(old)old.remove();var id=idEl.textContent.trim(),c=clients().find(function(x){return (x.Interventions||[]).some(function(v){return v&&v.id===id;});});if(!c)return;var iv=c.Interventions.find(function(v){return v.id===id;}),a=iv&&iv.sourceActionId?plan(c).find(function(x){return x&&String(x.id)===String(iv.sourceActionId);}):null;
  var p=document.createElement('div');p.id='mgtSavCalInfo';p.className='mgtSavCalInfo';p.setAttribute('data-iv',id);p.innerHTML=a?'📅 Liée à l’action du calendrier du <b>'+esc(frDate(a.date))+'</b> ('+esc(a.status||'En attente')+') — statut, date et machines synchronisés':'📅 Pas encore dans le calendrier';var sub=$('svmSub');if(sub)sub.insertAdjacentElement('afterend',p);},60);};window.__vi12Info=info;new MutationObserver(info).observe(md,{attributes:true,attributeFilter:['hidden'],childList:true,subtree:true,characterData:true});})();

window.MGT_VI12={version:VERSION,reconcile:reconcile,needs:needs,openLink:openLink,_sigA:sigA,_sigI:sigI,calToIv:calToIv,ivToCal:ivToCal,EPOCH:EPOCH};
})();
