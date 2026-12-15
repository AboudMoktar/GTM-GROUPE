/* =====================================================================
   MGT CRM V4.6.9N — FICHE MACHINE ET IDENTIFIANT UNIQUE
   - Identifiant permanent « MCH-xxxxxxxx » : DETERMINISTE (client + n° de serie, ou
     client + designation/modele/annee + rang si pas de n° de serie). Deux appareils
     calculent le meme identifiant pour la meme machine : pas de conflit de synchro.
     Il est enregistre dans la machine (fiche client) a la premiere modification ;
     aucune ecriture de masse au demarrage.
   - Champs (tous facultatifs, les 4 champs d'origine sont conserves) :
     commercial (= Designation), model, serial (= N° de serie / matricule), year,
     marque, dateInstall, statut, garantieFin, emplacement, notes, id, historique[].
   - Fiche machine, ajout, modification, transfert vers un autre client, suppression ;
     controle des doublons de n° de serie ; journal date de chaque machine.
   - Ecriture : fiche client relue depuis IndexedDB, dm.updateClient, evenement
     de synchronisation UPDATE (meme chemin que les offres et les factures).
   ===================================================================== */
(function(){
'use strict';
var VERSION='V4.6.9N'; /* texte du journal revise en V4.6.9O */
function $(id){return document.getElementById(id);}
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(m){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m];});}
function nrm(v){return String(v==null?'':v).normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().trim();}
function F(k){try{return fields[k];}catch(e){return k;}}
function can(a){try{return typeof window.CRM_CAN!=='function'||window.CRM_CAN('machines',a);}catch(e){return true;}}
function who(){try{return (typeof syncUser==='function'&&syncUser())||(window.CRM_USER&&(CRM_USER.full_name||CRM_USER.username))||'';}catch(e){return '';}}
function say(t){try{if(typeof toast==='function')toast(t);}catch(e){globalThis.__mgtC&&globalThis.__mgtC(209,e)}}
function clients(){try{return (typeof CLIENTS!=='undefined'&&Array.isArray(CLIENTS))?CLIENTS:[];}catch(e){return [];}}
function clientById(id){return clients().find(function(c){return String(c[F('id')])===String(id);})||null;}
function frDate(s){s=String(s||'');return /^\d{4}-\d{2}-\d{2}/.test(s)?s.slice(8,10)+'/'+s.slice(5,7)+'/'+s.slice(0,4):s;}
function today(){var d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
var BASIC=['commercial','model','serial','year'];
var EXTRA=['marque','dateInstall','statut','garantieFin','emplacement','notes'];
var STATUTS=[['service','En service'],['arret','À l’arrêt'],['hors','Hors service'],['revendue','Reprise / revendue']];
var LABELS={commercial:'Désignation',marque:'Marque',model:'Modèle',serial:'N° de série / matricule',year:'Année d’installation',dateInstall:'Date d’installation',statut:'Statut',garantieFin:'Fin de garantie',emplacement:'Emplacement / atelier',notes:'Notes'};
function statutLabel(k){var s=STATUTS.find(function(x){return x[0]===k;});return s?s[1]:'En service';}
function meaningful(m){return !!(m&&((m.commercial||'').trim()||(m.model||'').trim()||(m.serial||'').trim()||(m.year||'').trim()));}

/* ---------- identifiant deterministe ---------- */
function fnv(s){var h=0x811c9dc5;for(var i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,0x01000193)>>>0;}return ('0000000'+h.toString(36).toUpperCase()).slice(-7);}
function serialKey(v){return window.MGT_PARC&&MGT_PARC.serialKey?MGT_PARC.serialKey(v):nrm(v).toUpperCase().replace(/[\s.\-_/\\]/g,'');}
/* liste des machines d'un client avec identifiant (enregistre, sinon calcule) ; lignes vides conservees telles quelles */
function withIds(c,list){
  var cid=String(c&&c[F('id')]); list=list||(Array.isArray(c&&c.Machines)?c.Machines:[]);
  var seen={}, used={};
  list.forEach(function(m){if(m&&m.id)used[m.id]=1;});
  return list.map(function(m){
    if(!m||typeof m!=='object') return m;
    var o=Object.assign({},m);
    if(!o.id&&meaningful(o)){
      var sk=serialKey(o.serial), base=sk?('S|'+sk):('D|'+nrm(o.commercial)+'|'+nrm(o.model)+'|'+String(o.year||'').trim());
      seen[base]=(seen[base]||0)+1; var id='MCH-'+fnv(cid+'|'+base)+(seen[base]>1?'-'+seen[base]:'');
      while(used[id]) id+='x'; used[id]=1; o.id=id; o.__virtualId=true;
    }
    return o;
  });
}
function allMachines(){var out=[];clients().forEach(function(c){withIds(c).forEach(function(m,i){if(meaningful(m))out.push({c:c,cid:String(c[F('id')]),m:m,i:i});});});return out;}
function find(cid,id){var c=clientById(cid);if(!c)return null;var L=withIds(c);for(var i=0;i<L.length;i++){if(L[i]&&L[i].id===id)return {c:c,m:L[i],i:i};}return null;}
function findAnywhere(id){var r=null;clients().some(function(c){var L=withIds(c);for(var i=0;i<L.length;i++){if(L[i]&&L[i].id===id){r={c:c,m:L[i],i:i};return true;}}return false;});return r;}
function clean(m){var o=Object.assign({},m);delete o.__virtualId;return o;}

/* ---------- ecriture (fiche client relue, puis mise a jour + synchro) ---------- */
async function writeMachines(cid,mutate){
  var fresh=await dbGet('crm_clients',String(cid)); if(!fresh) throw new Error('fiche client introuvable');
  var list=withIds(fresh).map(clean);
  var res=mutate(list); if(res===false) return false;
  var ok=await dm.updateClient(String(cid),{Machines:list}); if(!ok) throw new Error('enregistrement refusé');
  try{SyncManager.queueEvent('UPDATE',String(cid),null,{events:[]});}catch(e){console.warn('[FICHE MACHINE] file de synchro',e);}
  return true;
}
function journal(m,action,detail,extra){m.historique=(Array.isArray(m.historique)?m.historique:[]).concat([Object.assign({ts:new Date().toISOString(),user:who(),action:action,detail:detail||''},extra||{})]).slice(-200);}
async function refresh(){try{await rebuildClientCache();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(210,e)}try{if(window.MGT_PARC)MGT_PARC.render();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(211,e)}
  try{var s=state&&state.selected;if(s&&state.edit!==true&&typeof renderDetail==='function'){var c=clientById(s[F('id')]);if(c){state.selected=c;renderDetail(c);}}}catch(e){globalThis.__mgtC&&globalThis.__mgtC(212,e)}}

/* ---------- controles ---------- */
function yearOk(v){v=String(v||'').trim(); if(!v) return true; if(!/^\d{4}$/.test(v)) return false; var y=+v; return y>=1950&&y<=new Date().getFullYear()+1;}
function duplicates(serial,exceptId){var sk=serialKey(serial); if(!sk) return []; return allMachines().filter(function(x){return x.m.id!==exceptId&&serialKey(x.m.serial)===sk;}).map(function(x){return x.c[F('name')]||'Sans nom';});}

/* ---------------------------------------------------------------
   FENETRE (fiche + formulaire)
   --------------------------------------------------------------- */
var modal=document.createElement('div'); modal.id='mchModal'; modal.className='mchModal'; modal.hidden=true; modal.setAttribute('role','dialog'); modal.setAttribute('aria-modal','true'); modal.setAttribute('aria-labelledby','mchTitle');
modal.innerHTML='<div class="mchBox"><div class="mchHead"><div><div class="mchEyebrow">Parc machines</div><h2 id="mchTitle">Machine</h2><div class="mchSub" id="mchSub"></div></div><button type="button" class="mchClose" data-mch="close" aria-label="Fermer" title="Fermer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button></div><div class="mchBody" id="mchBody"></div><div class="mchFoot" id="mchFoot"></div></div>';
document.body.appendChild(modal);
var ctx=null, lastFocus=null;
function show(){if(modal.hidden){lastFocus=document.activeElement;} modal.hidden=false; document.body.classList.add('mchOpen'); setTimeout(function(){var f=modal.querySelector('[data-autofocus]')||modal.querySelector('.mchClose'); if(f) try{f.focus({preventScroll:true});}catch(e){globalThis.__mgtC&&globalThis.__mgtC(213,e)}},30);}
function hide(){modal.hidden=true; document.body.classList.remove('mchOpen'); ctx=null; if(lastFocus&&lastFocus.focus) try{lastFocus.focus({preventScroll:true});}catch(e){globalThis.__mgtC&&globalThis.__mgtC(214,e)}}
modal.addEventListener('click',function(e){if(e.target===modal){hide();return;} var b=e.target.closest('[data-mch]'); if(!b) return; act(b.getAttribute('data-mch'),b);});
document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!modal.hidden){e.stopPropagation();hide();}},true);
function row(label,val,cls){return '<div class="mchRow'+(cls?' '+cls:'')+'"><span>'+esc(label)+'</span><b>'+(val==null||val===''?'<i class="mchNone">—</i>':val)+'</b></div>';}
function badgeStatut(k){return '<span class="mchSt mchSt-'+esc(k||'service')+'">'+esc(statutLabel(k||'service'))+'</span>';}
function openFiche(cid,id){
  var r=find(cid,id); if(!r){say('Machine introuvable.');return;}
  var m=r.m, c=r.c; ctx={mode:'view',cid:String(cid),id:id};
  $('mchTitle').textContent=m.commercial||m.model||'Machine';
  $('mchSub').innerHTML=esc(c[F('name')]||'')+(c[F('city')]?' · '+esc(c[F('city')]):'')+' · <span class="mchId" title="Identifiant permanent de la machine">'+esc(m.id)+'</span>';
  var dups=duplicates(m.serial,m.id), y=String(m.year||'').trim();
  var garantie=m.garantieFin?frDate(m.garantieFin)+(m.garantieFin<today()?' <span class="mchWarn">(expirée)</span>':' <span class="mchOkTxt">(en cours)</span>'):'';
  var hist=(Array.isArray(m.historique)?m.historique:[]).slice().reverse();
  $('mchBody').innerHTML='<div class="mchGrid">'
    +row(LABELS.commercial,esc(m.commercial))+row(LABELS.marque,esc(m.marque))+row(LABELS.model,esc(m.model))
    +row(LABELS.serial,m.serial?'<span class="mchMono">'+esc(m.serial)+'</span>'+(dups.length?'<div class="mchWarn">Même n° de série chez : '+esc(dups.join(', '))+'</div>':''):'')
    +row(LABELS.year,esc(y)+(y&&!yearOk(y)?' <span class="mchWarn">(année non reconnue)</span>':''))+row(LABELS.dateInstall,esc(frDate(m.dateInstall)))
    +row(LABELS.statut,badgeStatut(m.statut))+row(LABELS.garantieFin,garantie)+row(LABELS.emplacement,esc(m.emplacement))
    +row(LABELS.notes,m.notes?esc(m.notes).replace(/\n/g,'<br>'):'','mchWide')+'</div>'
    +'<section class="mchHist"><h3>Journal de la machine</h3>'+(hist.length?'<ol>'+hist.map(function(h){return '<li><time>'+esc(new Date(h.ts).toLocaleString('fr-FR',{dateStyle:'short',timeStyle:'short'}))+'</time> <b>'+esc(({CREATION:'Création',MODIFICATION:'Modification',TRANSFERT:'Transfert',IDENTIFIANT:'Identifiant attribué'})[h.action]||h.action)+'</b>'+(h.user?' · '+esc(h.user):'')+(h.detail?'<div>'+esc(h.detail)+'</div>':'')+'</li>';}).join('')+'</ol>':'<p class="mchNone">Aucune modification enregistrée depuis le CRM.</p>')+'</section>';
  $('mchFoot').innerHTML='<button type="button" class="mchBtn" data-mch="client">Ouvrir la fiche client</button>'
    +(can('edit')?'<button type="button" class="mchBtn" data-mch="transfer">Transférer à un autre client</button>':'')
    +(can('delete')?'<button type="button" class="mchBtn mchDanger" data-mch="delete">Supprimer</button>':'')
    +(can('edit')?'<button type="button" class="mchBtn mchPrimary" data-mch="edit" data-autofocus>Modifier</button>':'');
  show();
}
function input(f,v,attrs){return '<label class="mchF'+(f==='notes'?' mchWide':'')+'"><span>'+esc(LABELS[f])+(f==='commercial'?' <em>*</em>':'')+'</span>'
  +(f==='notes'?'<textarea id="mchF_notes" rows="3">'+esc(v)+'</textarea>'
   :f==='statut'?'<select id="mchF_statut">'+STATUTS.map(function(s){return '<option value="'+s[0]+'"'+((v||'service')===s[0]?' selected':'')+'>'+esc(s[1])+'</option>';}).join('')+'</select>'
   :'<input id="mchF_'+f+'" value="'+esc(v)+'" '+(attrs||'')+'>')+'</label>';}
function clientOptions(sel,except){return clients().filter(function(c){return String(c[F('id')])!==String(except||'');}).map(function(c){return [String(c[F('id')]),String(c[F('name')]||'Sans nom')+(c[F('city')]?' — '+c[F('city')]:'')];}).sort(function(a,b){return nrm(a[1])<nrm(b[1])?-1:1;}).map(function(x){return '<option value="'+esc(x[0])+'"'+(x[0]===sel?' selected':'')+'>'+esc(x[1])+'</option>';}).join('');}
function openForm(cid,id){
  var isNew=!id, r=isNew?null:find(cid,id); if(!isNew&&!r){say('Machine introuvable.');return;}
  if(!can(isNew?'create':'edit')){MGT_DLG.informer('Droit insuffisant : vous ne pouvez pas '+(isNew?'ajouter':'modifier')+' de machine.');return;}
  var m=r?r.m:{statut:'service'}; ctx={mode:'form',cid:cid?String(cid):'',id:id||null,isNew:isNew};
  $('mchTitle').textContent=isNew?'Ajouter une machine':'Modifier la machine';
  $('mchSub').innerHTML=isNew?'Les champs sont facultatifs, sauf la désignation.':esc((r.c[F('name')]||''))+' · <span class="mchId">'+esc(m.id)+'</span>';
  $('mchBody').innerHTML='<form id="mchForm" class="mchForm" novalidate>'
    +(isNew?'<label class="mchF mchWide"><span>Client <em>*</em></span><select id="mchF_client" data-autofocus><option value="">Choisir le client…</option>'+clientOptions(ctx.cid)+'</select></label>':'')
    +input('commercial',m.commercial,isNew?'':'data-autofocus')+input('marque',m.marque,'list="mchMarques"')+input('model',m.model)
    +input('serial',m.serial,'autocomplete="off" spellcheck="false"')+input('year',m.year,'inputmode="numeric" maxlength="4" placeholder="AAAA"')+input('dateInstall',m.dateInstall,'type="date"')
    +input('statut',m.statut)+input('garantieFin',m.garantieFin,'type="date"')+input('emplacement',m.emplacement)+input('notes',m.notes)
    +'<datalist id="mchMarques">'+['MACPI','MORGAN','LOTUS'].concat(allMachines().map(function(x){return x.m.marque;}).filter(Boolean)).filter(function(v,i,a){return a.indexOf(v)===i;}).map(function(v){return '<option value="'+esc(v)+'">';}).join('')+'</datalist>'
    +'<div class="mchMsg" id="mchMsg" role="alert" hidden></div></form>';
  $('mchFoot').innerHTML='<button type="button" class="mchBtn" data-mch="'+(isNew?'close':'back')+'">Annuler</button><button type="button" class="mchBtn mchPrimary" data-mch="save">Enregistrer</button>';
  var di=$('mchF_dateInstall'), yi=$('mchF_year'); if(di&&yi) di.addEventListener('change',function(){if(di.value)yi.value=di.value.slice(0,4);});
  $('mchForm').addEventListener('submit',function(e){e.preventDefault();act('save');});
  show();
}
function msg(t){var b=$('mchMsg'); if(b){b.textContent=t; b.hidden=!t;}}
async function save(){
  var v={}; BASIC.concat(EXTRA).forEach(function(f){var el=$('mchF_'+f); if(el) v[f]=String(el.value||'').trim();});
  var cid=ctx.isNew?($('mchF_client')||{}).value:ctx.cid;
  if(!cid){msg('Choisissez le client.');return;}
  if(!v.commercial){msg('La désignation est obligatoire.');return;}
  if(!yearOk(v.year)){msg('Année d’installation : 4 chiffres entre 1950 et '+(new Date().getFullYear()+1)+'.');return;}
  if(v.dateInstall&&v.year&&v.dateInstall.slice(0,4)!==v.year){msg('L’année ne correspond pas à la date d’installation.');return;}
  if(v.garantieFin&&v.dateInstall&&v.garantieFin<v.dateInstall){msg('La fin de garantie est antérieure à l’installation.');return;}
  var dups=duplicates(v.serial,ctx.id);
  if(dups.length&&!await MGT_DLG.confirmer('Le n° de série « '+v.serial+' » existe déjà chez : '+dups.join(', ')+'.\n\nEnregistrer quand même ?')) return;
  var newId=null;
  try{
    await writeMachines(cid,function(list){
      if(ctx.isNew){
        var m=Object.assign({},v); var key={}; key[F('id')]=cid; /* identifiant calcule comme pour une machine existante */
        var L2=withIds(key,list.concat([m])); m.id=L2[L2.length-1].id; newId=m.id;
        m.createdAt=new Date().toISOString(); m.updatedAt=m.createdAt; journal(m,'CREATION','Machine ajoutée depuis le Parc machines'); list.push(m); return true;}
      var k=list.findIndex(function(x){return x&&x.id===ctx.id;}); if(k<0) throw new Error('machine introuvable dans la fiche');
      var old=list[k], ch=[];
      BASIC.concat(EXTRA).forEach(function(f){var a=String(old[f]||''), b=v[f]||''; if(a!==b) ch.push(LABELS[f]+' : '+(f==='statut'?statutLabel(a||'service'):a||'—')+' → '+(f==='statut'?statutLabel(b||'service'):b||'—'));});
      if(!ch.length) return false;
      var m=Object.assign({},old,v); m.updatedAt=new Date().toISOString(); journal(m,'MODIFICATION',ch.join(' · ')); list[k]=m; newId=m.id; return true;
    });
  }catch(e){console.error('[FICHE MACHINE]',e);msg('Enregistrement impossible : '+e.message);return;}
  await refresh(); say(ctx.isNew?'Machine ajoutée.':'Machine enregistrée.'); openFiche(cid,newId||ctx.id);
}
function openTransfer(){
  var r=find(ctx.cid,ctx.id); if(!r) return; var cid=ctx.cid, id=ctx.id;
  ctx={mode:'transfer',cid:cid,id:id};
  $('mchTitle').textContent='Transférer la machine';
  $('mchSub').innerHTML=esc(r.m.commercial||r.m.model||'Machine')+(r.m.serial?' · '+esc(r.m.serial):'')+' · actuellement chez <b>'+esc(r.c[F('name')]||'')+'</b>';
  $('mchBody').innerHTML='<form id="mchForm" class="mchForm" novalidate><label class="mchF mchWide"><span>Nouveau client <em>*</em></span><select id="mchF_target" data-autofocus><option value="">Choisir le client…</option>'+clientOptions('',cid)+'</select></label>'
    +'<label class="mchF mchWide"><span>Motif (revente, reprise, déplacement…)</span><input id="mchF_motif"></label>'
    +'<p class="mchHint">La machine garde son identifiant et son journal. Elle quitte la fiche de '+esc(r.c[F('name')]||'')+' et rejoint celle du nouveau client.</p><div class="mchMsg" id="mchMsg" role="alert" hidden></div></form>';
  $('mchFoot').innerHTML='<button type="button" class="mchBtn" data-mch="back">Annuler</button><button type="button" class="mchBtn mchPrimary" data-mch="doTransfer">Transférer</button>';
  show();
}
async function doTransfer(){
  var target=($('mchF_target')||{}).value, motif=(($('mchF_motif')||{}).value||'').trim(); if(!target){msg('Choisissez le nouveau client.');return;}
  var src=find(ctx.cid,ctx.id), tc=clientById(target); if(!src||!tc){msg('Client ou machine introuvable.');return;}
  if(!await MGT_DLG.confirmer('Transférer « '+(src.m.commercial||src.m.model||'la machine')+' » de '+(src.c[F('name')]||'')+' vers '+(tc[F('name')]||'')+' ?')) return;
  var m=clean(src.m), from=src.c[F('name')]||'', to=tc[F('name')]||'', id=m.id, cid=ctx.cid;
  journal(m,'TRANSFERT','De '+from+' vers '+to+(motif?' — '+motif:''),{de:cid,vers:target}); m.updatedAt=new Date().toISOString();
  try{
    await writeMachines(target,function(list){ if(list.some(function(x){return x&&x.id===id;})) return false; list.push(m); return true; });
    await writeMachines(cid,function(list){ var k=list.findIndex(function(x){return x&&x.id===id;}); if(k<0) return false; list.splice(k,1); return true; });
  }catch(e){console.error('[FICHE MACHINE] transfert',e);await refresh();msg('Transfert incomplet : '+e.message+'. Vérifiez les deux fiches clients.');return;}
  await refresh(); say('Machine transférée vers '+to+'.'); openFiche(target,id);
}
async function doDelete(){
  var r=find(ctx.cid,ctx.id); if(!r) return;
  if(!can('delete')){MGT_DLG.informer('Droit insuffisant : vous ne pouvez pas supprimer de machine.');return;}
  if(!await MGT_DLG.confirmer('Supprimer définitivement la machine « '+(r.m.commercial||r.m.model||'')+' »'+(r.m.serial?' (n° '+r.m.serial+')':'')+' de la fiche '+(r.c[F('name')]||'')+' ?\n\nSon journal sera perdu. Pour une machine revendue ou arrêtée, préférez le statut « Hors service » ou « Reprise / revendue ».')) return;
  var id=ctx.id, cid=ctx.cid;
  try{ await writeMachines(cid,function(list){var k=list.findIndex(function(x){return x&&x.id===id;}); if(k<0) return false; list.splice(k,1); return true;}); }
  catch(e){MGT_DLG.informer('Suppression impossible : '+e.message);return;}
  await refresh(); hide(); say('Machine supprimée.');
}
function act(a){
  if(a==='close'){hide();return;}
  if(a==='back'){openFiche(ctx.cid,ctx.id);return;}
  if(a==='edit'){openForm(ctx.cid,ctx.id);return;}
  if(a==='save'){save();return;}
  if(a==='client'){var cid=ctx.cid; hide(); try{openClientById(cid);}catch(e){globalThis.__mgtC&&globalThis.__mgtC(215,e)} return;}
  if(a==='transfer'){if(!can('edit')){MGT_DLG.informer('Droit insuffisant.');return;} openTransfer();return;}
  if(a==='doTransfer'){doTransfer();return;}
  if(a==='delete'){doDelete();return;}
}

/* ---------- fiche client : les champs enrichis et l'identifiant sont conserves a l'enregistrement ---------- */
function editorRows(c){return withIds(c).filter(function(m){return m&&typeof m==='object';});}

window.MGT_MACH={version:VERSION,withIds:withIds,editorRows:editorRows,all:allMachines,find:find,findAnywhere:findAnywhere,openFiche:openFiche,openForm:openForm,duplicates:duplicates,statutLabel:statutLabel,STATUTS:STATUTS,LABELS:LABELS,EXTRA:EXTRA,writeMachines:writeMachines,idSeed:fnv};
})();
