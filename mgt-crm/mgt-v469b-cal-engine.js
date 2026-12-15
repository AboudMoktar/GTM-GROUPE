/* =====================================================================
   MGT CRM V4.6.9B — MOTEUR DU CALENDRIER : INDEX, CACHE FIABLE, IDENTIFIANTS STABLES
   Remplace, par une version equivalente et plus rapide, le moteur actif :
     - allPlanningActions (definition l. « moteur 4 » + enveloppe V4.6.7 T1 fix2) ;
     - plannedActions, clientStatusData, clientNextVisit, segmentMatches (« urgent »)
       qui parcouraient toutes les actions pour chaque client (decision Q3).
   Resultat identique a la V4.6.8M (meme liste, meme ordre, memes champs), sauf :
     - identifiant stable pour les anciennes actions sans identifiant (decision Q4,
       calcule a l'affichage, rien n'est ecrit dans les donnees) ;
     - actions masquees : filtrage client par client (le moteur d'origine utilisait par
       erreur la liste du dernier client ; l'enveloppe fix2 compensait deja).
   Cache : recalcul apres chaque reconstruction des donnees (invalidateApaCache, appele
   par rebuildClientCache) ; filet de securite : controle d'une empreinte legere des
   donnees au plus toutes les 50 ms (au lieu d'un cache aveugle de 500 ms).
   Aucune ecriture : DataManager, SyncManager, IndexedDB et Supabase non modifies.
   ===================================================================== */
(function(){
'use strict';
var VERSION='V4.6.9B';
var prevAPA=window.allPlanningActions;
if(typeof prevAPA!=='function'||typeof generatedActions!=='function'){console.error('[CALENDRIER '+VERSION+'] moteur introuvable');return;}

/* ---------- outils ---------- */
var oid=new WeakMap(), oidN=0;
function idOf(o){ if(!o||typeof o!=='object') return 0; var v=oid.get(o); if(!v){ v=++oidN; oid.set(o,v);} return v; }
function sh(s){ s=String(s==null?'':s); var h=0; for(var i=0;i<s.length;i++){ h=((h<<5)-h+s.charCodeAt(i))|0; } return h; }
function lc(v){return String(v||'').toLowerCase().trim();}
function todayIso(){var d=new Date();return d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate();}
function stableManualId(nid,i,a){ var h=(sh(i+'|'+(a.date||'')+'|'+(a.type||'')+'|'+(a.objective||'')+'|'+(a.relanceDate||''))>>>0).toString(36); return 'manual-'+nid+'-'+h; }

/* ---------- empreinte legere des donnees (filet de securite) ---------- */
function signature(){
  var hc=window._historyCache||[], h=0, list=(typeof CLIENTS!=='undefined'&&CLIENTS)||[];
  h=(h*31+idOf(list))|0; h=(h*31+list.length)|0; h=(h*31+idOf(hc))|0; h=(h*31+hc.length)|0;
  for(var i=0;i<list.length;i++){ var c=list[i]; if(!c) continue;
    h=(h*31+idOf(c))|0; h=(h*31+idOf(c.Planning))|0; h=(h*31+(c.Planning&&c.Planning.length||0))|0;
    h=(h*31+idOf(c.SuppressedActions))|0; h=(h*31+(c.SuppressedActions&&c.SuppressedActions.length||0))|0;
    h=(h*31+idOf(c.NextAction))|0; h=(h*31+idOf(c.Offres))|0; h=(h*31+(c.Offres&&c.Offres.length||0))|0;
    h=(h*31+idOf(c.Visites))|0; h=(h*31+(c.Visites&&c.Visites.length||0))|0;
    h=(h*31+sh(c[fields.lastVisit]))|0; h=(h*31+sh(c[fields.importance]))|0; h=(h*31+sh(c.VisitFrequency))|0; h=(h*31+sh(c._updated_at))|0; h=(h*31+sh(c._version))|0; }
  var u=''; try{u=syncUser();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(171,e)}
  return h+'|'+todayIso()+'|'+u;
}

/* ---------- construction (equivalent moteur 4 + enveloppe fix2) ---------- */
function buildRaw(){
  var out=[], hc=window._historyCache||[], list=CLIENTS, byCliHist=new Map(), user=syncUser();
  for(var hi=0;hi<hc.length;hi++){ var h=hc[hi]; if(!h||h.entity_type!=='CLIENT') continue; var k=String(h.entity_id); var arr=byCliHist.get(k); if(!arr){arr=[];byCliHist.set(k,arr);} arr.push(h); }
  for(var ci=0;ci<list.length;ci++){
    var c=list[ci], nid=String(c[fields.id]), usedIds=new Set(), pl=planningList(c), start=out.length;
    for(var i=0;i<pl.length;i++){ var a=pl[i];
      if(!a||!((a.date||'').trim()||(a.relanceDate||'').trim()||(a.type||'').trim()||(a.objective||'').trim()||(a.status||'').trim()||(a.commercial||'').trim())) continue;
      var eid=a.id||stableManualId(nid,i,a); if(usedIds.has(eid)) continue; usedIds.add(eid);
      out.push({client:c,clientId:nid,source:a.source||'manuel',eventIndex:null,eventId:eid,type:a.type||'visite',date:a.date||'',relanceDate:a.relanceDate||'',priority:a.priority||'',status:a.status||'',objective:a.objective||'',commercial:a.commercial||user,startTime:a.startTime||a.start_time||'',endTime:a.endTime||a.end_time||'',_from:'planning'}); }
    var hl=byCliHist.get(nid)||[];
    for(var j=0;j<hl.length;j++){ var hh=hl[j], hid=hh.id; if(usedIds.has(hid)) continue; usedIds.add(hid);
      out.push({client:c,clientId:nid,source:hh.source||'manuel',eventIndex:null,eventId:hid,date:hh.event_date||'',relanceDate:hh.due_date||'',priority:hh.priority||'',status:hh.status||'',objective:hh.subject||'',commercial:hh.assigned_to_user_id||user,type:hh.event_type||'AUTRE',_from:'history'}); }
    var gen=generatedActions(c);
    for(var g=0;g<gen.length;g++){ var ga=gen[g]; if(!ga||(ga.eventId&&usedIds.has(ga.eventId))) continue; if(ga.eventId) usedIds.add(ga.eventId);
      out.push({client:c,clientId:nid,source:'auto',eventIndex:null,eventId:ga.eventId||('auto-'+nid+'-'+g),type:ga.type||'',date:ga.date||'',relanceDate:ga.relanceDate||'',priority:ga.priority||'',status:ga.status||'',objective:ga.objective||'',commercial:ga.commercial||user,_from:'generated'}); }
    /* actions masquees : liste de CE client */
    var sup=Array.isArray(c.SuppressedActions)?c.SuppressedActions:null;
    if(sup&&sup.length){ var bl=new Set(sup.map(String)), w=start; for(var r=start;r<out.length;r++){ if(!bl.has(String(out[r].eventId))) out[w++]=out[r]; } out.length=w; }
  }
  /* enveloppe fix2 : doublons automatiques et « suivi fournisseur » automatique */
  var autoKeys={}, hasAuto={}, a2, k2, x;
  for(x=0;x<out.length;x++){ a2=out[x]; if(a2.source==='auto'){ k2=a2.clientId; hasAuto[k2]=1; autoKeys[k2+'|'+lc(a2.type)+'|'+lc(a2.objective)]=1; } }
  for(x=0;x<out.length;x++){ a2=out[x]; if(a2.source!=='auto'&&hasAuto[a2.clientId]) autoKeys[a2.clientId+'|'+lc(a2.type)+'|'+lc(a2.objective)]=2; }
  var res=[];
  for(x=0;x<out.length;x++){ a2=out[x]; if(a2.source==='auto'){ if(lc(a2.type)==='suivi fournisseur') continue; if(autoKeys[a2.clientId+'|'+lc(a2.type)+'|'+lc(a2.objective)]===2) continue; } res.push(a2); }
  return res;
}

/* ---------- dates : lecture memorisee (fonctions pures, resultat identique) ----------
   parseDateValue et daysUntil etaient appelees des centaines de milliers de fois sur les
   memes chaines ; chaque appel renvoie toujours un NOUVEL objet Date (comme l'original). */
var basePDV=window.parseDateValue, baseDU=window.daysUntil, pdvMemo=new Map(), duMemo=new Map(), duDay='';
if(typeof basePDV==='function'){ window.parseDateValue=function(v){ var k=String(v||''); var t=pdvMemo.get(k);
  if(t===undefined){ var d=basePDV(v); t=d?d.getTime():null; if(pdvMemo.size>50000) pdvMemo.clear(); pdvMemo.set(k,t); }
  return t===null?null:new Date(t); }; }
if(typeof baseDU==='function'){ window.daysUntil=function(v){ var day=todayIso(); if(day!==duDay){ duMemo.clear(); duDay=day; } var k=String(v||''); var r=duMemo.get(k);
  if(r===undefined){ r=baseDU(v); if(duMemo.size>50000) duMemo.clear(); duMemo.set(k,r); } return r; }; }

/* ---------- cache et index ---------- */
var S={dirty:true,sig:null,checked:0,list:null,cal:null,ver:0,idx:{},builds:0,buildMs:0};
function isVisRem(a){ var f=window.__p7isVisRem; return typeof f==='function'?f(a):false; }
function ensure(){
  var now=performance.now();
  if(!S.dirty&&now-S.checked<50) return;
  S.checked=now; var s=signature();
  if(S.dirty||s!==S.sig){ var t=performance.now(); S.list=buildRaw(); S.cal=null; S.idx={}; S.sig=s; S.dirty=false; S.ver++; S.builds++; S.buildMs=Math.round((performance.now()-t)*10)/10; dates=new WeakMap(); }
}
function calMode(){ return !!(window.__p7cal&&!window.__p7showV); }
function current(){ ensure(); if(calMode()){ if(!S.cal) S.cal=S.list.filter(function(a){return !isVisRem(a);}); return S.cal; } return S.list; }
function variantKey(){ return calMode()?'cal':'all'; }
function byClientMap(){ var k='cli_'+variantKey(); ensure(); var m=S.idx[k]; if(m) return m; m=new Map(); var L=current(); for(var i=0;i<L.length;i++){ var id=L[i].clientId, arr=m.get(id); if(!arr){arr=[];m.set(id,arr);} arr.push(L[i]); } S.idx[k]=m; return m; }
var dates=new WeakMap();
function dateOf(a){ if(!a) return null; var v=dates.get(a); if(v===undefined){ v=parseDateValue(actionMainDate(a)); dates.set(a,v||null);} return v?new Date(v.getTime()):null; }
function isoOf(a){ var d=dateOf(a); return d?dateIso(d):''; }
function byDateMap(){ var k='date_'+variantKey(); ensure(); var m=S.idx[k]; if(m) return m; m=new Map(); var L=current(); for(var i=0;i<L.length;i++){ var iso=isoOf(L[i]); if(!iso) continue; var arr=m.get(iso); if(!arr){arr=[];m.set(iso,arr);} arr.push(L[i]); } S.idx[k]=m; return m; }
function forClient(c){ var id=String(c&&c[fields.id]); return byClientMap().get(id)||[]; }
function forDay(d){ var iso=typeof d==='string'?d:dateIso(d); return byDateMap().get(iso)||[]; }

/* ---------- remplacement du moteur ---------- */
var engine=function(){ return current(); };
engine.__mgtCalEngine=VERSION;
window.allPlanningActions=engine;
var prevInv=window.invalidateApaCache;
if(typeof prevInv==='function'){ window.invalidateApaCache=function(){ S.dirty=true; return prevInv.apply(this,arguments); }; }

/* ---------- liste Clients : memes resultats, sans reparcourir toutes les actions (Q3) ---------- */
window.plannedActions=function(c){ return forClient(c).filter(function(a){return actionIsPlanned(a)&&parseDateValue(actionMainDate(a));}); };
window.clientStatusData=function(c){
  var urgent=forClient(c).some(function(a){return actionIsPlanned(a)&&(norm(a.priority).includes('haute')||norm(a.type).includes('sav')||(actionDays(a)!==null&&actionDays(a)<0));});
  var days=daysSinceLatestVisit(c); var statusText=norm(c[fields.status]||'');
  if(urgent) return {key:'urgent',label:'Urgent'};
  if(statusText.includes('inact')||((days===null||days>120)&&!hasActiveOffer(c)&&!hasUpcomingAction(c))) return {key:'inactive',label:'Inactif'};
  return {key:'active',label:'Actif'};
};
window.clientNextVisit=function(c){ return forClient(c).filter(function(a){return isFieldVisit(a)&&actionIsPlanned(a)&&parseDateValue(actionMainDate(a))&&actionDays(a)!==null&&actionDays(a)>=0;}).sort(function(a,b){return parseDateValue(actionMainDate(a))-parseDateValue(actionMainDate(b));})[0]||null; };
var prevSeg=window.segmentMatches;
if(typeof prevSeg==='function'){ window.segmentMatches=function(c){ var s=(document.getElementById('clientSegment')||{}).value||''; if(s!=='urgent') return prevSeg.apply(this,arguments);
  var d=daysSinceLatestVisit(c); return d===null||d>120||forClient(c).some(function(a){return actionIsPlanned(a)&&(norm(a.priority).includes('haute')||norm(a.type).includes('sav')||(actionDays(a)!==null&&actionDays(a)<0));}); }; }

/* classement de la liste Clients : calcule une fois par client et par etat des donnees
   (il etait recalcule a chaque comparaison du tri) */
var prevRank=window.clientRankData;
if(typeof prevRank==='function'){ var rk=new WeakMap(); window.clientRankData=function(c){ if(!c||typeof c!=='object') return prevRank.apply(this,arguments); ensure(); var d=todayIso(), e=rk.get(c); if(e&&e.v===S.ver&&e.d===d) return e.r; var r=prevRank.apply(this,arguments); rk.set(c,{v:S.ver,d:d,r:r}); return r; }; }

/* ---------- diagnostic en lecture seule ---------- */
function mins(v){var m=/^(\d{1,2}):(\d{2})/.exec(String(v||'').trim());return m?(+m[1])*60+(+m[2]):null;}
function diagnostic(){
  ensure(); var L=S.list, r={version:VERSION,actions:L.length,clients:(CLIENTS||[]).length,planning:0,historique:0,automatiques:0,sansIdentifiant:0,avecHoraire:0,sansHoraire:0,avant8h:0,apres21h:0,sansDate:0,archivees:0,masqueesParClient:0,calculs:S.builds,dernierCalculMs:S.buildMs};
  (CLIENTS||[]).forEach(function(c){ planningList(c).forEach(function(a){ if(a&&!a.id&&((a.date||'').trim()||(a.type||'').trim()||(a.objective||'').trim())) r.sansIdentifiant++; }); r.masqueesParClient+=Array.isArray(c.SuppressedActions)?c.SuppressedActions.length:0; });
  L.forEach(function(a){ if(a._from==='planning') r.planning++; else if(a._from==='history') r.historique++; else r.automatiques++;
    var s=mins(a.startTime); if(s===null) r.sansHoraire++; else { r.avecHoraire++; if(s<480) r.avant8h++; if(s>=1260) r.apres21h++; }
    if(!dateOf(a)) r.sansDate++; if(norm(a.status).includes('archive')) r.archivees++; });
  return r;
}
function showDiag(){
  var d=diagnostic(), old=document.getElementById('mgtCalDiag'); if(old) old.remove();
  var rows=[['Actions dans le calendrier',d.actions],['Clients',d.clients],['Saisies dans les fiches (planning)',d.planning],['Issues de l’historique',d.historique],['Générées automatiquement (visites, relances)',d.automatiques],['Anciennes actions sans identifiant',d.sansIdentifiant],['Avec horaire',d.avecHoraire],['Sans horaire',d.sansHoraire],['Commençant avant 08:00',d.avant8h],['Commençant à 21:00 ou après',d.apres21h],['Sans date',d.sansDate],['Archivées',d.archivees],['Actions masquées (toutes fiches)',d.masqueesParClient],['Temps du dernier calcul',d.dernierCalculMs+' ms']];
  var m=document.createElement('div'); m.id='mgtCalDiag'; m.setAttribute('role','dialog'); m.setAttribute('aria-modal','true'); m.setAttribute('aria-label','Diagnostic du calendrier');
  m.innerHTML='<div class="mcdBox"><div class="mcdHead"><strong>Diagnostic du calendrier</strong><button type="button" class="mcdClose" data-x="1">Fermer</button></div><p class="mcdSub">Lecture seule — aucune donnée n’est modifiée. Moteur '+VERSION+'.</p><dl class="mcdList">'+rows.map(function(r){return '<div class="mcdRow"><dt>'+esc(r[0])+'</dt><dd>'+esc(typeof r[1]==='number'?r[1].toLocaleString('fr-FR'):r[1])+'</dd></div>';}).join('')+'</dl></div>';
  m.addEventListener('click',function(e){ if(e.target===m||e.target.closest('[data-x]')) m.remove(); });
  document.addEventListener('keydown',function k(e){ if(e.key==='Escape'){ m.remove(); document.removeEventListener('keydown',k);} });
  document.body.appendChild(m); var b=m.querySelector('.mcdClose'); if(b) b.focus();
}
function diagButton(){ var lg=document.getElementById('p7Legend'); if(!lg||document.getElementById('mgtCalDiagBtn')) return !!lg;
  var b=document.createElement('button'); b.type='button'; b.id='mgtCalDiagBtn'; b.className='mgtCalDiagBtn'; b.textContent='ⓘ Diagnostic'; b.title='Diagnostic du calendrier (lecture seule)'; b.setAttribute('aria-label','Diagnostic du calendrier'); b.onclick=showDiag; lg.appendChild(b); return true; }
if(!diagButton()){ var tries=0, iv=setInterval(function(){ if(diagButton()||++tries>40) clearInterval(iv); },250); }

window.MGT_CAL={version:VERSION,all:engine,forClient:forClient,forDay:forDay,dateOf:dateOf,isoOf:isoOf,invalidate:function(){S.dirty=true;},diagnostic:diagnostic,showDiagnostic:showDiag,state:function(){return {ver:S.ver,builds:S.builds,buildMs:S.buildMs};},_previous:prevAPA};
})();
