/* =====================================================================
   MGT CRM V4.6.9V3/V4 — IMPORT DE NOTES MANUSCRITES ET RAPPORTS DE VISITE
   V4.6.9V4 : tuile « Importer des notes » (avec icone) dans la grille de l'accueil.
   V4.6.9V5 : icone d'apercu du rapport sur les taches du calendrier issues d'un rapport, bouton dans la
   fiche detail de la tache ; export PDF du rapport (fichier telecharge) en plus de l'impression.
   V4.6.9V6 : correction — l'icone ne modifie plus le positionnement des actions de la grille Jour / Semaine.
   - Bouton « Importer des notes » (accueil, a cote de « Note rapide », et fiche client).
   - 1) Photos des pages (appareil photo ou fichiers). 2) Lecture automatique par un service
     en ligne configure sur l'appareil (Google Cloud Vision ou Azure AI Vision, offres gratuites),
     ou texte colle depuis Google Lens / dicte / saisi. Le texte reste modifiable.
   - 3) Rangement, au choix pour chaque import :
       a) Rapport de visite (nouvelle fiche) : date, client, objet, participants, compte rendu,
          actions a suivre, photos des notes ; visible dans la fiche client (consulter, modifier,
          imprimer, supprimer) ;
       b) Note datee dans la fiche client (historique des visites) ;
       c) dans les deux cas : actions cochees creees comme TACHES du calendrier (date, responsable).
   - Ecriture : fiche client relue, une seule ecriture (rapport + visites + taches) par le mecanisme
     du calendrier (commitPlanning) : synchronisation habituelle, aucune nouvelle table.
   - Cle du service de lecture : enregistree sur CET appareil seulement (jamais synchronisee).
     Les images ne sont envoyees au service qu'a la demande (« Lire les photos »).
   ===================================================================== */
(function(){
'use strict';
var VERSION='V4.6.9V6';
function $(id){return document.getElementById(id);}
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(m){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m];});}
function nrm(v){return String(v==null?'':v).normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().trim();}
function F(k){try{return fields[k];}catch(e){return k;}}
function who(){try{return (typeof syncUser==='function'&&syncUser())||'';}catch(e){return '';}}
function say(t){try{if(typeof toast==='function')toast(t);}catch(e){globalThis.__mgtC&&globalThis.__mgtC(266,e)}}
function clients(){try{return (typeof CLIENTS!=='undefined'&&Array.isArray(CLIENTS))?CLIENTS:[];}catch(e){return [];}}
function clientById(id){return clients().find(function(c){return String(c[F('id')])===String(id);})||null;}
function clientByName(v){v=String(v||'').trim(); if(!v) return null; try{if(typeof clientByInput==='function') return clientByInput(v)||null;}catch(e){globalThis.__mgtC&&globalThis.__mgtC(267,e)} return clients().find(function(c){return String(c[F('name')])===v;})||null;}
function today(){var d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function frDate(s){s=String(s||'');return /^\d{4}-\d{2}-\d{2}/.test(s)?s.slice(8,10)+'/'+s.slice(5,7)+'/'+s.slice(0,4):s;}
function addDays(iso,n){var d=new Date(iso+'T12:00:00');d.setDate(d.getDate()+n);return d.toISOString().slice(0,10);}

/* ---------------------------------------------------------------
   1) SERVICE DE LECTURE (sur cet appareil)
   --------------------------------------------------------------- */
var KEY='mgt_notes_ocr_v1', CNT='mgt_notes_ocr_count_v1';
function cfg(){try{var o=JSON.parse(localStorage.getItem(KEY)||'null');return o&&typeof o==='object'?o:{service:''};}catch(e){return {service:''};}}
function setCfg(o){try{localStorage.setItem(KEY,JSON.stringify(o));return true;}catch(e){return false;}}
function month(){return today().slice(0,7);}
function used(){try{var o=JSON.parse(localStorage.getItem(CNT)||'{}');return o[month()]||0;}catch(e){return 0;}}
function addUsed(n){try{var o=JSON.parse(localStorage.getItem(CNT)||'{}');o[month()]=(o[month()]||0)+n;localStorage.setItem(CNT,JSON.stringify(o));}catch(e){globalThis.__mgtC&&globalThis.__mgtC(268,e)}}
function ready(){var c=cfg(); return (c.service==='google'&&c.googleKey)||(c.service==='azure'&&c.azureKey&&c.azureEndpoint)?c:null;}
function serviceLabel(s){return s==='google'?'Google Cloud Vision':s==='azure'?'Azure AI Vision':'aucun';}
function b64(dataUrl){return String(dataUrl).split(',')[1]||'';}
function toBlob(dataUrl){var b=atob(b64(dataUrl)), u=new Uint8Array(b.length); for(var i=0;i<b.length;i++) u[i]=b.charCodeAt(i); return new Blob([u],{type:'image/jpeg'});}
async function readOne(dataUrl,c){
  c=c||ready(); if(!c) throw new Error('aucun service de lecture configuré');
  if(c.service==='google'){
    var r=await fetch('https://vision.googleapis.com/v1/images:annotate?key='+encodeURIComponent(c.googleKey),{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({requests:[{image:{content:b64(dataUrl)},features:[{type:'DOCUMENT_TEXT_DETECTION'}],imageContext:{languageHints:['fr']}}]})});
    var j=await r.json().catch(function(){return {};});
    if(!r.ok||j.error) throw new Error('Google Vision : '+((j.error&&j.error.message)||('HTTP '+r.status)));
    var x=j.responses&&j.responses[0]; if(x&&x.error) throw new Error('Google Vision : '+x.error.message);
    addUsed(1); return (x&&x.fullTextAnnotation&&x.fullTextAnnotation.text)||'';
  }
  var ep=String(c.azureEndpoint).trim().replace(/\/+$/,'');
  var r2=await fetch(ep+'/computervision/imageanalysis:analyze?api-version=2024-02-01&features=read',{method:'POST',headers:{'Ocp-Apim-Subscription-Key':c.azureKey,'Content-Type':'application/octet-stream'},body:toBlob(dataUrl)});
  var j2=await r2.json().catch(function(){return {};});
  if(!r2.ok) throw new Error('Azure AI Vision : '+((j2.error&&j2.error.message)||('HTTP '+r2.status)));
  addUsed(1);
  var blocks=(j2.readResult&&j2.readResult.blocks)||[]; return blocks.map(function(b){return (b.lines||[]).map(function(l){return l.text;}).join('\n');}).join('\n');
}
/* image : version pour la lecture (<= 2400 px) et version jointe au rapport (<= 1400 px) */
function prep(file){return new Promise(function(res,rej){
  if(!/^image\//.test(file.type||'')){rej(new Error('« '+file.name+' » n’est pas une image'));return;}
  var u=URL.createObjectURL(file), img=new Image();
  img.onload=function(){try{var mk=function(max,q){var s=Math.min(1,max/Math.max(img.naturalWidth,img.naturalHeight)),w=Math.round(img.naturalWidth*s),h=Math.round(img.naturalHeight*s),cv=document.createElement('canvas');cv.width=w;cv.height=h;var x=cv.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,w,h);x.drawImage(img,0,0,w,h);return cv.toDataURL('image/jpeg',q);};
    var ocr=mk(2400,0.88); if(ocr.length>5.2e6) ocr=mk(1800,0.8); res({name:file.name,ocr:ocr,thumb:mk(1400,0.72)});}catch(e){rej(e);}finally{URL.revokeObjectURL(u);}};
  img.onerror=function(){URL.revokeObjectURL(u);rej(new Error('Image illisible : '+file.name));}; img.src=u;});}

/* ---------------------------------------------------------------
   2) ACTIONS A SUIVRE (proposees a partir du texte)
   --------------------------------------------------------------- */
var KW=/(a faire|faire |demande|besoin|test|verifier|envoyer|relancer|devis|offre|rapport|etude|compte rendu|renseign|question|\?)/;
function extract(text){
  var out=[];
  String(text||'').split(/\r?\n/).forEach(function(raw){
    var l=raw.replace(/\s+/g,' ').trim(); if(l.length<6) return; if(/^\d{1,2}\s*[\/.-]\s*\d{1,2}\s*[\/.-]\s*\d{2,4}\b/.test(l)||/^[—-]+\s*Page\s+\d+/i.test(l)) return; /* ligne de date ou separateur de page */
    var warn=/^(⚠|!|\(!\)|△|▲)/.test(l)||/⚠/.test(l), num=/^(\d{1,2}\s*[-./)]|[-*•+])\s*/.test(l), n=nrm(l);
    if(!(warn||num||KW.test(n))) return;
    var t=l.replace(/^(⚠️?|!|\(!\)|△|▲)\s*/,'').replace(/^(\d{1,2}\s*[-./)]|[-*•+])\s*/,'').replace(/^(⚠️?)\s*/,'').trim();
    if(t.length<4) return;
    out.push({texte:t,on:warn||/(a faire|demande|besoin|test|envoyer|verifier|relancer|rapport|etude|renseign)/.test(n),urgent:warn});
  });
  return out.slice(0,40);
}

/* ---------------------------------------------------------------
   3) FENETRE D'IMPORT
   --------------------------------------------------------------- */
var modal=document.createElement('div'); modal.id='niModal'; modal.className='niModal'; modal.hidden=true; modal.setAttribute('role','dialog'); modal.setAttribute('aria-modal','true'); modal.setAttribute('aria-labelledby','niTitle');
modal.innerHTML='<div class="niBox"><div class="niHead"><div><div class="niEyebrow">Notes et rapports de visite</div><h2 id="niTitle">Importer des notes</h2><div class="niSub" id="niSub">Photos des notes → texte → rapport de visite, note ou tâches</div></div><button type="button" class="niClose" data-ni="close" aria-label="Fermer" title="Fermer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button></div>'
  +'<div class="niBody" id="niBody"></div><div class="niFoot" id="niFoot"></div></div>';
document.body.appendChild(modal);
var S=null, last=null;
function show(){if(modal.hidden) last=document.activeElement; modal.hidden=false; document.body.classList.add('niOpen');}
function close(){modal.hidden=true; document.body.classList.remove('niOpen'); S=null; if(last&&last.focus) try{last.focus({preventScroll:true});}catch(e){globalThis.__mgtC&&globalThis.__mgtC(269,e)}}
function fld(label,html,cls){return '<label class="niF'+(cls?' '+cls:'')+'"><span>'+esc(label)+'</span>'+html+'</label>';}
function clientList(){return '<datalist id="niClientList">'+clients().map(function(c){return '<option value="'+esc(c[F('name')]||'')+'">';}).join('')+'</datalist>';}
function open(o){
  if(o&&o.report&&o.cid&&!o.__ph){var rb=rapportBrut(o.cid,o.report.id); return chargerPhotos(rb).catch(function(){}).then(function(){var c=clientById(o.cid), r=c&&reportsOf(c).find(function(x){return x.id===o.report.id;}); return open(Object.assign({},o,{report:r||o.report,__ph:true}));});}
  o=o||{}; var c=o.cid?clientById(o.cid):null, rep=o.report||null;
  S={cid:c?String(c[F('id')]):'',edit:rep?rep.id:null,photos:rep?(rep.photos||[]).map(function(p){return {name:p.name,thumb:p.data,fid:p.fid,ocr:null,old:true};}):[],actions:rep?(rep.actions||[]).map(function(a){return Object.assign({on:true,keep:true},a);}):[],mode:rep?'rapport':'rapport'};
  $('niTitle').textContent=rep?'Modifier le rapport de visite':'Importer des notes';
  $('niSub').textContent=rep?((c?c[F('name')]+' · ':'')+frDate(rep.date)+(rep.objet?' · '+rep.objet:'')):'Photos des notes → texte → rapport de visite, note ou tâches';
  var c0=cfg(), svc=ready();
  $('niBody').innerHTML='<div class="niGrid">'+fld('Client','<input id="niClient" list="niClientList" autocomplete="off" value="'+esc(c?c[F('name')]:'')+'" placeholder="Nom du client"'+(rep?' disabled':'')+'>'+clientList(),'niW2')+fld('Date de la visite / des notes','<input type="date" id="niDate" value="'+esc(rep?rep.date:today())+'">')+'</div>'
    +'<section class="niSec"><h3>1. Photos des notes</h3><div class="niPhotoBtns"><label class="niBtn"><input type="file" id="niCam" accept="image/*" capture="environment" hidden>📷 Prendre une photo</label><label class="niBtn"><input type="file" id="niFiles" accept="image/*" multiple hidden>🖼 Choisir des images</label></div><div class="niThumbs" id="niThumbs"></div></section>'
    +'<section class="niSec"><h3>2. Texte des notes</h3><div class="niReadRow"><button type="button" class="niBtn niPrimary" data-ni="read"'+(svc?'':' hidden')+'>Lire les photos automatiquement</button><span class="niHint" id="niSvc">'+(svc?'Service : '+esc(serviceLabel(svc.service))+' · '+used()+' page(s) lue(s) ce mois-ci (gratuit jusqu’à 1 000)':'Aucun service de lecture automatique sur cet appareil : copiez le texte avec Google Lens et collez-le ci-dessous, ou configurez la lecture automatique.')+'</span><button type="button" class="niLink" data-ni="settings">Lecture automatique : paramètres</button></div>'
    +'<div class="niMsg" id="niReadMsg" role="status" aria-live="polite" hidden></div><textarea id="niText" rows="9" placeholder="Texte des notes (lu automatiquement, collé depuis Google Lens, dicté ou saisi). Vous pouvez le corriger.">'+esc(rep?rep.compteRendu:'')+'</textarea>'
    +'<div class="niReadRow"><button type="button" class="niBtn" data-ni="extract">Proposer les actions à suivre</button><span class="niHint">Lignes marquées ⚠, numérotées, ou contenant « à faire », « demande », « besoin », « test »…</span></div></section>'
    +'<section class="niSec"><h3>3. Rangement</h3><div class="niModes" role="radiogroup" aria-label="Type de rangement">'
      +'<label class="niMode"><input type="radio" name="niMode" value="rapport" checked><span><b>Rapport de visite</b> (nouvelle fiche : objet, participants, compte rendu, actions, photos)</span></label>'
      +(rep?'':'<label class="niMode"><input type="radio" name="niMode" value="note"><span><b>Note datée</b> dans la fiche client (historique des visites)</span></label>')
      +'</div><div id="niRapport">'+fld('Objet de la visite','<input id="niObjet" value="'+esc(rep?rep.objet:'')+'" placeholder="ex. Démonstration SPIDERCUT, suivi PLY1">','niW2')+fld('Participants','<input id="niPart" value="'+esc(rep?rep.participants:'')+'" placeholder="ex. M. Mourad, M. Jawher, M. Ihed">','niW2')
      +'<label class="niChk"><input type="checkbox" id="niVisite"'+(rep?'':' checked')+'> Compter comme visite (date de dernière visite du client)</label><label class="niChk"><input type="checkbox" id="niJoin" checked> Joindre les photos des notes au rapport</label></div>'
      +'<div class="niActsHead"><h4>Actions à suivre → tâches du calendrier</h4><button type="button" class="niLink" data-ni="addAct">+ Ajouter une action</button></div><div id="niActs"></div></section>'
    +'<div class="niMsg niErr" id="niErr" role="alert" hidden></div>';
  $('niFoot').innerHTML='<button type="button" class="niBtn" data-ni="close">Annuler</button><button type="button" class="niBtn niPrimary" data-ni="save">'+(rep?'Enregistrer les modifications':'Enregistrer')+'</button>';
  paintThumbs(); paintActs(); syncMode();
  ['niCam','niFiles'].forEach(function(id){$(id).addEventListener('change',async function(e){var fs=[].slice.call(e.target.files||[]); e.target.value=''; for(var i=0;i<fs.length;i++){try{S.photos.push(await prep(fs[i]));}catch(err){MGT_DLG.informer(err.message);}} paintThumbs();});});
  modal.querySelectorAll('input[name="niMode"]').forEach(function(r){r.addEventListener('change',syncMode);});
  show(); setTimeout(function(){try{if(window.matchMedia&&matchMedia('(max-width:700px)').matches){var bx=document.querySelector('.niBox');if(bx){bx.setAttribute('tabindex','-1');bx.focus({preventScroll:true});}return;} /* VI14 : téléphone, clavier non ouvert d'office */($('niClient').disabled?$('niDate'):$('niClient')).focus({preventScroll:true});}catch(e){globalThis.__mgtC&&globalThis.__mgtC(270,e)}},30);
}
function syncMode(){var m=(modal.querySelector('input[name="niMode"]:checked')||{}).value||'rapport'; if(S) S.mode=m; var r=$('niRapport'); if(r) r.hidden=m!=='rapport';}
function paintThumbs(){var h=$('niThumbs'); if(!h) return; h.innerHTML=S.photos.length?S.photos.map(function(p,i){return '<figure class="niThumb"><img src="'+p.thumb+'" alt="Page '+(i+1)+'"><figcaption>Page '+(i+1)+(p.old?' (jointe)':'')+'</figcaption><button type="button" class="niX" data-ni-del="'+i+'" aria-label="Retirer la page '+(i+1)+'">×</button></figure>';}).join(''):'<p class="niHint">Aucune photo. Photographiez vos pages de notes, une par photo.</p>';}
function paintActs(){var h=$('niActs'); if(!h) return; var resp=who();
  h.innerHTML=S.actions.length?S.actions.map(function(a,i){return '<div class="niAct'+(a.eventId?' niActDone':'')+'"><label class="niChk"><input type="checkbox" data-ni-on="'+i+'"'+(a.on?' checked':'')+(a.eventId?' disabled':'')+'><span class="niSr">Créer la tâche</span></label>'
    +'<input class="niActT" data-ni-t="'+i+'" value="'+esc(a.texte)+'" aria-label="Action '+(i+1)+'"'+(a.eventId?' disabled':'')+'>'
    +'<input type="date" class="niActD" data-ni-d="'+i+'" value="'+esc(a.echeance||addDays(($('niDate')||{}).value||today(),7))+'" aria-label="Échéance de l’action '+(i+1)+'"'+(a.eventId?' disabled':'')+'>'
    +'<input class="niActR" data-ni-r="'+i+'" value="'+esc(a.responsable||resp)+'" aria-label="Responsable de l’action '+(i+1)+'"'+(a.eventId?' disabled':'')+'>'
    +(a.eventId?'<span class="niHint">tâche créée</span>':'<button type="button" class="niX" data-ni-rm="'+i+'" aria-label="Retirer l’action '+(i+1)+'">×</button>')+'</div>';}).join('')
    :'<p class="niHint">Aucune action. Cliquez sur « Proposer les actions à suivre » ou « + Ajouter une action ».</p>';}
function grab(){S.actions.forEach(function(a,i){var g=function(k){var el=modal.querySelector('[data-ni-'+k+'="'+i+'"]');return el;}; if(a.eventId) return; a.on=!!(g('on')&&g('on').checked); a.texte=(g('t')||{}).value||a.texte; a.echeance=(g('d')||{}).value||a.echeance; a.responsable=(g('r')||{}).value||'';});}
function msg(id,t,err){var b=$(id); if(!b) return; b.textContent=t||''; b.hidden=!t; b.classList.toggle('niErr',!!err);}
async function readAll(){
  var svc=ready(); if(!svc){openSettings();return;}
  var todo=S.photos.filter(function(p){return p.ocr;}); if(!todo.length){msg('niReadMsg','Ajoutez d’abord les photos des notes (les photos déjà jointes à un rapport ne sont pas relues).',true);return;}
  var parts=[], bt=modal.querySelector('[data-ni="read"]'); bt.disabled=true;
  try{ for(var i=0;i<todo.length;i++){ msg('niReadMsg','Lecture de la page '+(i+1)+' / '+todo.length+' ('+serviceLabel(svc.service)+')…'); var t=await readOne(todo[i].ocr,svc); parts.push((todo.length>1?'— Page '+(i+1)+' —\n':'')+t.trim()); }
    var ta=$('niText'), cur=ta.value.trim(); ta.value=(cur?cur+'\n\n':'')+parts.join('\n\n');
    msg('niReadMsg',todo.length+' page(s) lue(s). Vérifiez et corrigez le texte si besoin. '+used()+' page(s) lue(s) ce mois-ci.');
    $('niSvc').textContent='Service : '+serviceLabel(svc.service)+' · '+used()+' page(s) lue(s) ce mois-ci (gratuit jusqu’à 1 000)';
    if(!S.actions.length){S.actions=extract(ta.value); paintActs();}
  }catch(e){console.warn('[NOTES]',e); msg('niReadMsg','Lecture impossible : '+String(e.message||e).replace(/\.+$/,'')+(parts.length?' ('+parts.length+' page(s) lue(s) avant l’erreur)':'')+'. Vous pouvez coller le texte depuis Google Lens.',true); if(parts.length){var ta2=$('niText');ta2.value=(ta2.value.trim()?ta2.value.trim()+'\n\n':'')+parts.join('\n\n');}}
  finally{bt.disabled=false;}
}
function rid(){var d=today().replace(/-/g,'');return 'RV-'+d+'-'+__mgtAlea().toString(36).slice(2,6).toUpperCase();}
var saving=false;
async function save(){
  if(saving) return; grab(); msg('niErr','');
  var c=S.cid?clientById(S.cid):clientByName(($('niClient')||{}).value); if(!c){msg('niErr','Choisissez le client.',true);return;}
  var date=($('niDate')||{}).value, text=String(($('niText')||{}).value||'').trim(), mode=S.mode;
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)){msg('niErr','Indiquez la date.',true);return;}
  if(!text&&!S.photos.length){msg('niErr','Ajoutez le texte des notes ou au moins une photo.',true);return;}
  var acts=S.actions.filter(function(a){return a.on&&!a.eventId&&String(a.texte||'').trim();});
  for(var k=0;k<acts.length;k++){if(!/^\d{4}-\d{2}-\d{2}$/.test(acts[k].echeance||'')){msg('niErr','Échéance manquante pour l’action « '+acts[k].texte.slice(0,40)+' ».',true);return;}}
  saving=true;
  try{
    var cid=String(c[F('id')]), fresh=await dbGet('crm_clients',cid); if(!fresh) throw new Error('fiche client introuvable');
    var patch=Object.assign({},fresh), list=Array.isArray(fresh.Planning)?fresh.Planning.slice():[], meta=[], ts=new Date().toISOString(), u=who(), base=Date.now();
    var reports=Array.isArray(fresh.RapportsVisite)?fresh.RapportsVisite.slice():[], idx=S.edit?reports.findIndex(function(r){return r.id===S.edit;}):-1, rep=idx>=0?Object.assign({},reports[idx]):null;
    var objet=String(($('niObjet')||{}).value||'').trim(), part=String(($('niPart')||{}).value||'').trim();
    var label=mode==='rapport'?'rapport de visite du '+frDate(date):'note du '+frDate(date);
    acts.forEach(function(a,i){var id='E'+(base+i); a.eventId=id;
      list.push({id:id,date:a.echeance,offerId:'',type:'tache administrative',priority:a.urgent?'Haute':'Moyenne',status:'En attente',commercial:a.responsable||u,objective:a.texte+' ('+label+(objet?' — '+objet:'')+')',motif:'',relanceDate:'',photoName:'',photoData:'',source:'manuel',origineNotes:{type:mode,rapportId:rep?rep.id:null,date:date}});
      meta.push({eventId:id,mode:'add'});});
    if(mode==='rapport'){
      if(!rep) rep={id:rid(),createdAt:ts,createdBy:u,historique:[]};
      var keep=S.photos.filter(function(p){return true;}), join=!!(($('niJoin')||{}).checked);
      Object.assign(rep,{date:date,objet:objet,participants:part,compteRendu:text,photos:join?keep.map(function(p){return (!p.thumb&&p.fid)?{name:p.name||'page',fid:p.fid}:{name:p.name||'page',data:p.thumb};}):[],
        actions:S.actions.filter(function(a){return a.eventId||(a.on&&String(a.texte||'').trim());}).map(function(a){return {texte:a.texte,echeance:a.echeance||'',responsable:a.responsable||'',eventId:a.eventId||null};}),updatedAt:ts,updatedBy:u,source:S.photos.length?(S.read?'lecture automatique':'photos + texte'):'texte'});
      rep.historique=(rep.historique||[]).concat([{ts:ts,user:u,action:idx>=0?'MODIFICATION':'CREATION',detail:(acts.length?acts.length+' tâche(s) créée(s)':'')}]);
      list.forEach(function(e){if(e.origineNotes&&!e.origineNotes.rapportId&&acts.some(function(a){return a.eventId===e.id;})) e.origineNotes.rapportId=rep.id;});
      await rangerPhotos(rep,cid);
      if(idx>=0) reports[idx]=rep; else reports.push(rep); patch.RapportsVisite=reports;
    }
    var countVisit=mode==='note'||(!!(($('niVisite')||{}).checked)&&!S.edit);
    if(countVisit){var vs=Array.isArray(fresh.Visites)?fresh.Visites.slice():[], note=mode==='rapport'?'Rapport de visite'+(objet?' : '+objet:'')+(part?' (participants : '+part+')':''):text;
      vs.push({date:frDate(date),note:note,origine:mode==='rapport'?'rapport '+rep.id:'notes importées'}); patch.Visites=vs;
      var lastIso=(function(v){v=String(v||'');var m=v.match(/^(\d{2})\/(\d{2})\/(\d{4})/);return m?m[3]+'-'+m[2]+'-'+m[1]:v.slice(0,10);})(fresh[F('lastVisit')]);
      if(!lastIso||date>=lastIso){patch[F('lastVisit')]=frDate(date); patch[F('lastVisitNote')]=note.slice(0,500);}}
    if(typeof commitPlanning==='function') await commitPlanning(fresh,patch,list,meta);
    else {patch.Planning=list; var ok=await dm.updateClient(cid,patch); if(!ok) throw new Error('enregistrement refusé'); try{mgtFileSync('UPDATE',cid,null,{events:meta});}catch(e){}}
    try{await rebuildClientCache();}catch(e){}
    try{if(typeof renderCalendar==='function') renderCalendar();}catch(e){}
    var r=mode==='rapport'?rep:null, wasEdit=!!S.edit; close(); say((mode==='rapport'?(wasEdit?'Rapport de visite mis à jour':'Rapport de visite enregistré'):'Note enregistrée dans la fiche client')+(acts.length?' · '+acts.length+' tâche(s) créée(s)':'')+'.');
    window.MGT_NOTES.last={cid:cid,mode:mode,report:r?r.id:null,tasks:acts.map(function(a){return a.eventId;})};
    try{refreshClientSection(true);}catch(e){globalThis.__mgtC&&globalThis.__mgtC(274,e)}
  }catch(e){console.error('[NOTES]',e); msg('niErr','Enregistrement impossible : '+e.message,true);}
  finally{saving=false;}
}
/* parametres du service de lecture */
function openSettings(){
  var c=cfg();
  $('niBody').insertAdjacentHTML('afterbegin','');
  var box=document.createElement('div'); box.className='niSet'; box.id='niSet';
  box.innerHTML='<h3>Lecture automatique des photos (sur cet appareil)</h3><p class="niHint">Les photos sont envoyées au service choisi uniquement quand vous cliquez « Lire les photos automatiquement ». La clé reste sur cet appareil (elle n’est pas synchronisée). Offres gratuites : Google Cloud Vision 1 000 pages / mois ; Azure AI Vision (niveau F0) 5 000 pages / mois.</p>'
    +'<div class="niGrid">'+fld('Service','<select id="niSvcSel"><option value="">Aucun (texte collé depuis Google Lens)</option><option value="google"'+(c.service==='google'?' selected':'')+'>Google Cloud Vision</option><option value="azure"'+(c.service==='azure'?' selected':'')+'>Azure AI Vision</option></select>','niW2')
    +fld('Clé API Google Cloud Vision','<input id="niGKey" type="password" autocomplete="off" value="'+esc(c.googleKey||'')+'" placeholder="AIza…">','niW2 niG')
    +fld('Point de terminaison Azure','<input id="niAEp" autocomplete="off" value="'+esc(c.azureEndpoint||'')+'" placeholder="https://<nom>.cognitiveservices.azure.com">','niW2 niA')+fld('Clé Azure','<input id="niAKey" type="password" autocomplete="off" value="'+esc(c.azureKey||'')+'">','niW2 niA')+'</div>'
    +'<div class="niReadRow"><button type="button" class="niBtn" data-ni="testSvc">Tester la connexion</button><button type="button" class="niBtn niPrimary" data-ni="saveSvc">Enregistrer les paramètres</button><button type="button" class="niLink" data-ni="closeSvc">Fermer</button></div><div class="niMsg" id="niSetMsg" role="status" aria-live="polite" hidden></div>';
  var old=$('niSet'); if(old) old.remove(); $('niBody').insertBefore(box,$('niBody').firstChild);
  var sync=function(){var v=$('niSvcSel').value; box.querySelectorAll('.niG').forEach(function(x){x.hidden=v!=='google';}); box.querySelectorAll('.niA').forEach(function(x){x.hidden=v!=='azure';});}; $('niSvcSel').addEventListener('change',sync); sync();
  try{$('niSvcSel').focus({preventScroll:true});}catch(e){globalThis.__mgtC&&globalThis.__mgtC(275,e)}
  box.scrollIntoView({block:'nearest'});
}
function setVals(){return {service:$('niSvcSel').value,googleKey:$('niGKey').value.trim(),azureEndpoint:$('niAEp').value.trim(),azureKey:$('niAKey').value.trim()};}
function testImage(){var cv=document.createElement('canvas');cv.width=640;cv.height=200;var x=cv.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,640,200);x.fillStyle='#000';x.font='bold 64px Arial';x.fillText('MGT SARL 2026',40,120);return cv.toDataURL('image/jpeg',0.92);}
async function testSvc(){var v=setVals(); if(!v.service){msg('niSetMsg','Choisissez un service.',true);return;} if((v.service==='google'&&!v.googleKey)||(v.service==='azure'&&(!v.azureKey||!v.azureEndpoint))){msg('niSetMsg','Renseignez la clé'+(v.service==='azure'?' et le point de terminaison':'')+'.',true);return;}
  msg('niSetMsg','Test en cours…'); try{var t=await readOne(testImage(),v); msg('niSetMsg','Connexion réussie : texte lu « '+String(t).trim().slice(0,60)+' ».');}catch(e){msg('niSetMsg','Échec : '+String(e.message||e).replace(/\.+$/,'')+'. Vérifiez la clé, le service activé et la connexion Internet.',true);}}
function saveSvc(){var v=setVals(); setCfg(v); var svc=ready(); var rb=modal.querySelector('[data-ni="read"]'); if(rb) rb.hidden=!svc; var s=$('niSvc'); if(s) s.textContent=svc?'Service : '+serviceLabel(svc.service)+' · '+used()+' page(s) lue(s) ce mois-ci (gratuit jusqu’à 1 000)':'Aucun service de lecture automatique sur cet appareil : copiez le texte avec Google Lens et collez-le ci-dessous.'; msg('niSetMsg','Paramètres enregistrés sur cet appareil.');}
modal.addEventListener('click',function(e){
  if(e.target===modal){return;}
  var d=e.target.closest('[data-ni-del]'); if(d){S.photos.splice(Number(d.getAttribute('data-ni-del')),1); paintThumbs(); return;}
  var rm=e.target.closest('[data-ni-rm]'); if(rm){grab(); S.actions.splice(Number(rm.getAttribute('data-ni-rm')),1); paintActs(); return;}
  var b=e.target.closest('[data-ni]'); if(!b) return; var a=b.getAttribute('data-ni');
  if(a==='close'){if(S&&(String(($('niText')||{}).value||'').trim()||S.photos.length)&&!S.edit){MGT_DLG.confirmer('Fermer sans enregistrer ? Le texte et les photos seront perdus.').then(function(ok){if(ok)close();}); return;} close(); return;}
  if(a==='read'){S.read=true; readAll(); return;}
  if(a==='extract'){grab(); var keep=S.actions.filter(function(x){return x.eventId;}); S.actions=keep.concat(extract(($('niText')||{}).value)); paintActs(); if(!S.actions.length) say('Aucune action détectée : ajoutez-les avec « + Ajouter une action ».'); return;}
  if(a==='addAct'){grab(); S.actions.push({texte:'',on:true}); paintActs(); var t=modal.querySelector('[data-ni-t="'+(S.actions.length-1)+'"]'); if(t) t.focus(); return;}
  if(a==='settings'){openSettings();return;}
  if(a==='testSvc'){testSvc();return;} if(a==='saveSvc'){saveSvc();return;} if(a==='closeSvc'){var x=$('niSet'); if(x) x.remove(); return;}
  if(a==='save'){save();return;}
});
modal.addEventListener('keydown',function(e){if(e.key==='Escape'){e.stopPropagation(); var b=modal.querySelector('[data-ni="close"],[data-niv="close"]'); if(b) b.click(); else close();}},true);

/* ---------------------------------------------------------------
   4) FICHE CLIENT : section « Rapports de visite »
   --------------------------------------------------------------- */
/* GTM : les photos d'un rapport sont rangées à part (fichiers, comme les PDF des offres) et non dans la fiche client ;
   la fiche ne garde que {name, fid}. Elles sont relues (puis gardées en mémoire) à l'ouverture d'un rapport. */
var PH={};
function hoteF(){try{var h=window.parent;return(h&&h!==window&&typeof h.fichierSauver==='function'&&typeof h.fichierCharger==='function')?h:null;}catch(e){return null;}}
function hacherP(s){var h1=0x811c9dc5,h2=0,n=s.length;for(var i=0;i<n;i++){var c=s.charCodeAt(i);h1=Math.imul(h1^c,16777619)>>>0;h2=(h2*31+c)>>>0;}return h1.toString(36)+h2.toString(36)+n.toString(36);}
async function rangerPhotos(rep,cid){var h=hoteF(); if(!h||!Array.isArray(rep.photos)) return;
  for(var i=0;i<rep.photos.length;i++){var p=rep.photos[i]; if(!p||!p.data||String(p.data).indexOf('data:')!==0) continue;
    var fid='crm_'+String(cid).replace(/[.#$\[\]\/\s]/g,'_').slice(0,40)+'_rv'+hacherP(p.data);
    try{var ok=await Promise.race([Promise.resolve(h.fichierSauver(fid,p.data)).then(function(){return true;},function(){return false;}),new Promise(function(r){setTimeout(function(){r(false);},30000);})]);
      if(ok){PH[fid]=p.data; rep.photos[i]={name:p.name||'page',fid:fid};}}catch(e){} }}
async function chargerPhotos(r){var h=hoteF(); if(!h||!r) return; var L=(r.photos||[]).filter(function(p){return p&&p.fid&&!p.data&&PH[p.fid]==null;});
  if(L.length) say('Ouverture des photos…');
  for(var i=0;i<L.length;i++){try{var d=await h.fichierCharger(L[i].fid); PH[L[i].fid]=d&&String(d).indexOf('data:')===0?d:'';}catch(e){PH[L[i].fid]='';}}}
function avecPhotos(r){return Object.assign({},r,{photos:(r.photos||[]).filter(Boolean).map(function(p){return p.data?p:Object.assign({},p,{data:PH[p.fid]||''});})});}
function reportsOf(c){return Array.isArray(c&&c.RapportsVisite)?c.RapportsVisite.filter(function(r){return r&&r.id;}).map(avecPhotos).sort(function(a,b){return (b.date||'')<(a.date||'')?-1:1;}):[];}
function rapportBrut(cid,id){var c=clientById(cid); return c&&Array.isArray(c.RapportsVisite)?c.RapportsVisite.find(function(x){return x&&x.id===id;}):null;}
function taskState(c,id){var e=(Array.isArray(c.Planning)?c.Planning:[]).find(function(x){return String(x.id)===String(id);}); return e?String(e.status||'En attente'):'supprimée';}
function sectionHtml(c){var cid=String(c[F('id')]), L=reportsOf(c);
  return '<div class="field niClientSec" data-ni-cid="'+esc(cid)+'"><label>Rapports de visite</label><div class="niCsBox"><div class="niCsHead"><span><b>'+L.length+'</b> rapport(s)</span><button type="button" class="niBtn niPrimary" data-ni-new="'+esc(cid)+'">Importer des notes / nouveau rapport</button></div>'
    +(L.length?'<ul class="niCsList">'+L.map(function(r){var n=(r.actions||[]).length;return '<li><button type="button" class="niCsItem" data-ni-view="'+esc(r.id)+'" data-ni-cid="'+esc(cid)+'"><b>'+esc(frDate(r.date))+'</b> · '+esc(r.objet||'Visite')+(r.participants?' <span class="niMuted">· '+esc(r.participants)+'</span>':'')+(n?' <span class="niMuted">· '+n+' action(s)</span>':'')+((r.photos||[]).length?' <span class="niMuted">· '+r.photos.length+' photo(s)</span>':'')+'</button></li>';}).join('')+'</ul>':'<p class="niMuted">Aucun rapport de visite. Importez vos notes manuscrites pour en créer un.</p>')+'</div></div>';}
function refreshClientSection(force){var det=$('detail'); if(!det) return; var s=null; try{s=state&&state.selected;}catch(e){globalThis.__mgtC&&globalThis.__mgtC(276,e)} if(!s) return; try{if(state.edit) return;}catch(e){globalThis.__mgtC&&globalThis.__mgtC(277,e)}
  var c=clientById(s[F('id')])||s, cid=String(c[F('id')]), old=det.querySelector('.niClientSec'), key=cid+'|'+reportsOf(c).map(function(r){return r.id+r.updatedAt;}).join(',');
  if(old&&!force&&old.getAttribute('data-ni-key')===key) return; if(old) old.remove();
  var d=document.createElement('div'); d.innerHTML=sectionHtml(c); var el=d.firstChild; el.setAttribute('data-ni-key',key);
  var anchor=det.querySelector('.pcsSection')||[].slice.call(det.querySelectorAll('.field > label')).map(function(l){return l.parentNode;}).pop();
  if(anchor&&anchor.parentNode) anchor.parentNode.insertBefore(el,anchor); else det.appendChild(el);}
(function(){var det=$('detail'); if(det) new MutationObserver(function(){try{refreshClientSection(false);}catch(e){console.warn('[NOTES] fiche client',e);}}).observe(det,{childList:true});})();
/* consultation d'un rapport */
function reportHtml(c,r){r=Object.assign({},r,{photos:(r.photos||[]).filter(function(p){return p&&p.data;})});var acts=r.actions||[];
  return '<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Rapport de visite '+esc(frDate(r.date))+'</title><style>body{margin:0;background:#fff;color:#111;font:14px/1.5 "Segoe UI",Arial,sans-serif}.p{max-width:820px;margin:0 auto;padding:20px}h1{font-size:20px;margin:0 0 4px}.m{color:#444;margin:0 0 14px}h2{font-size:15px;margin:18px 0 6px;border-bottom:1px solid #ccc;padding-bottom:3px}pre{white-space:pre-wrap;font:inherit;margin:0}table{width:100%;border-collapse:collapse}td,th{border:1px solid #c4c9d1;padding:5px 7px;text-align:left;vertical-align:top}th{background:#eceff3}img{max-width:100%;border:1px solid #ccc;margin:6px 0;page-break-inside:avoid}@media print{.p{padding:0}}</style></head><body><div class="p">'
    +'<h1>MGT SARL — Rapport de visite</h1><p class="m"><b>'+esc(c[F('name')]||'')+'</b> · '+esc(frDate(r.date))+(r.objet?' · '+esc(r.objet):'')+'<br>Participants : '+esc(r.participants||'—')+'</p>'
    +'<h2>Compte rendu</h2><pre>'+esc(r.compteRendu||'—')+'</pre>'
    +'<h2>Actions à suivre</h2>'+(acts.length?'<table><thead><tr><th>Action</th><th>Échéance</th><th>Responsable</th><th>Tâche</th></tr></thead><tbody>'+acts.map(function(a){return '<tr><td>'+esc(a.texte)+'</td><td>'+esc(frDate(a.echeance))+'</td><td>'+esc(a.responsable||'')+'</td><td>'+esc(a.eventId?taskState(c,a.eventId):'non créée')+'</td></tr>';}).join('')+'</tbody></table>':'<p>Aucune.</p>')
    +((r.photos||[]).length?'<h2>Notes manuscrites ('+r.photos.length+' page(s))</h2>'+r.photos.map(function(p,i){return '<img src="'+p.data+'" alt="Page '+(i+1)+'">';}).join(''):'')
    +'<p class="m" style="margin-top:16px;font-size:12px">Créé le '+esc(new Date(r.createdAt).toLocaleString('fr-FR'))+(r.createdBy?' par '+esc(r.createdBy):'')+(r.updatedAt&&r.updatedAt!==r.createdAt?' · modifié le '+esc(new Date(r.updatedAt).toLocaleString('fr-FR')):'')+'</p></div></body></html>';}
/* GTM : photos du rapport relues (fichiers à part) avant l'affichage ou la modification */
async function view(cid,id){try{await chargerPhotos(rapportBrut(cid,id));}catch(e){} return view0(cid,id);}
function view0(cid,id){var c=clientById(cid); if(!c) return; var r=reportsOf(c).find(function(x){return x.id===id;}); if(!r){say('Rapport introuvable.');return;}
  S={view:true,cid:String(cid),id:id};
  $('niTitle').textContent='Rapport de visite — '+frDate(r.date); $('niSub').textContent=(c[F('name')]||'')+(r.objet?' · '+r.objet:'');
  $('niBody').innerHTML='<iframe class="niFrame" id="niFrame" title="Rapport de visite"></iframe>'; $('niFrame').srcdoc=reportHtml(c,r);
  $('niFoot').innerHTML='<button type="button" class="niBtn niDanger" data-niv="del">Supprimer</button><button type="button" class="niBtn" data-niv="pdf">Exporter en PDF</button>'+(window.MGT_DOCS?'<button type="button" class="niBtn" data-niv="word">Word</button><button type="button" class="niBtn" data-niv="excel">Excel</button>':'')+'<button type="button" class="niBtn" data-niv="print">Imprimer</button><button type="button" class="niBtn" data-niv="close">Fermer</button><button type="button" class="niBtn niPrimary" data-niv="edit">Modifier</button>';
  show();}
modal.addEventListener('click',async function(e){var b=e.target.closest('[data-niv]'); if(!b||!S||!S.view) return; var a=b.getAttribute('data-niv'), cid=S.cid, id=S.id, c=clientById(cid), r=c&&reportsOf(c).find(function(x){return x.id===id;});
  if(a==='close'){close();return;}
  if(a==='print'){try{var f=$('niFrame');f.contentWindow.focus();f.contentWindow.print();}catch(err){MGT_DLG.informer('Impression impossible : '+err.message);}return;}
  if((a==='word'||a==='excel')&&window.MGT_DOCS){window.MGT_DOCS.exportReport(cid,id,a==='word'?'docx':'xlsx');return;} /* V4.6.9V8 */
  if(a==='pdf'){reportPdfGtm(cid,id);return;}
  if(a==='edit'){open({cid:cid,report:r});return;}
  if(a==='del'){if(!r||!confirm('Supprimer le rapport de visite du '+frDate(r.date)+(r.objet?' (« '+r.objet+' »)':'')+' ?\nLes tâches déjà créées dans le calendrier sont conservées.')) return;
    try{var fresh=await dbGet('crm_clients',String(cid)); var L=(Array.isArray(fresh.RapportsVisite)?fresh.RapportsVisite:[]).filter(function(x){return x.id!==id;}); var ok=await dm.updateClient(String(cid),{RapportsVisite:L}); if(!ok) throw new Error('refusé'); try{mgtFileSync('UPDATE',String(cid),null,{events:[]});}catch(x){} await rebuildClientCache(); close(); say('Rapport de visite supprimé.'); refreshClientSection(true);}catch(err){alert('Suppression impossible : '+err.message);}}
});
document.addEventListener('click',function(e){
  var n=e.target.closest&&e.target.closest('[data-ni-new]'); if(n){e.preventDefault(); open({cid:n.getAttribute('data-ni-new')}); return;}
  var v=e.target.closest&&e.target.closest('[data-ni-view]'); if(v){e.preventDefault(); view(v.getAttribute('data-ni-cid'),v.getAttribute('data-ni-view')); return;}
  var g=e.target.closest&&e.target.closest('#niImportBtn'); if(g){e.preventDefault(); var cl=clientByName(($('globalNoteClient')||{}).value); open({cid:cl?cl[F('id')]:''}); return;}
},true);
/* accueil : bouton a cote de « Note rapide » */
(function(){var gn=$('globalNoteSave'); if(!gn||$('niImportBtn')) return; var b=document.createElement('button'); b.type='button'; b.id='niImportBtn'; b.className='secondary'; b.textContent='Importer des notes'; b.title='Photos de notes manuscrites → texte → rapport de visite, note ou tâches'; gn.parentNode.insertBefore(b,gn.nextSibling);})();
/* V4.6.9V4 : tuile « Importer des notes » sur l'accueil (grille des modules), avec icone */
var IC_NOTES='<svg fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" viewBox="0 0 24 24" aria-hidden="true"><path d="M13.4 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7.4"/><path d="M2 6h4"/><path d="M2 10h4"/><path d="M2 14h4"/><path d="M2 18h4"/><path d="M21.38 5.62a2.12 2.12 0 0 0-3-3L11 10l-1 4 4-1Z"/></svg>';
function homeTile(){document.querySelectorAll('.mgtHomeGrid').forEach(function(g){if(g.querySelector('[data-ni-home]')) return;
  var b=document.createElement('button'); b.type='button'; b.className='mgtHomeCard niHomeCard'; b.setAttribute('data-ni-home','1'); b.setAttribute('aria-label','Importer des notes manuscrites (photos → texte → rapport de visite, note ou tâches)'); b.title='Photos de notes manuscrites → texte → rapport de visite, note ou tâches';
  b.innerHTML='<span class="mgtHomeIcon">'+IC_NOTES+'</span><span class="mgtHomeLabel">Importer des notes</span>'; g.appendChild(b);});}
document.addEventListener('click',function(e){var t=e.target.closest&&e.target.closest('[data-ni-home]'); if(!t) return; e.preventDefault(); e.stopPropagation(); open({});},true);
(function(){var tm=null; new MutationObserver(function(){clearTimeout(tm); tm=setTimeout(function(){try{homeTile();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(279,e)}},50);}).observe(document.body,{childList:true,subtree:true}); try{homeTile();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(280,e)}})();
/* ---------------------------------------------------------------
   5) V4.6.9V5 : EXPORT PDF DU RAPPORT (jsPDF deja integre au CRM)
   --------------------------------------------------------------- */
function clean(t){return String(t==null?'':t).replace(/[\u00a0\u202f\u2009]/g,' ').replace(/[\u2018\u2019]/g,"'").replace(/[\u201c\u201d]/g,'"').replace(/\u2026/g,'...').replace(/[\u2013\u2014]/g,'-').replace(/\u2192/g,'->').replace(/[\u26a0\ufe0f]/g,'(!)');}
function safeName(s){return String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^A-Za-z0-9._-]+/g,'_').replace(/^_+|_+$/g,'').slice(0,40)||'client';}
function logo(){var i=document.querySelector('header .logoBox img, .logoBox img');return i&&/^data:image\/(png|jpe?g)/.test(i.getAttribute('src')||'')?{src:i.getAttribute('src'),w:i.naturalWidth||1,h:i.naturalHeight||1}:null;}
/* GTM : photos relues et moteur PDF chargé avant l'export */
async function reportPdfGtm(cid,id,opts){try{await chargerPhotos(rapportBrut(cid,id));}catch(e){}
  if(!(window.jspdf&&window.jspdf.jsPDF&&window.jspdf.jsPDF.API&&window.jspdf.jsPDF.API.autoTable)&&window.MGT_EXPORTS&&typeof MGT_EXPORTS.chargerPdf==='function'){try{await MGT_EXPORTS.chargerPdf();}catch(e){alert('Moteur PDF indisponible : '+e.message);return null;}}
  return reportPdf(cid,id,opts);}
function reportPdf(cid,id,opts){opts=opts||{};
  var c=clientById(cid), r=c&&reportsOf(c).find(function(x){return x.id===id;}); if(!r){say('Rapport introuvable.');return null;}
  r=Object.assign({},r,{photos:(r.photos||[]).filter(function(p){return p&&p.data;})});
  var J=window.jspdf&&window.jspdf.jsPDF; if(!J){MGT_DLG.informer('Moteur PDF indisponible.');return null;}
  try{
    var doc=new J({orientation:'portrait',unit:'mm',format:'a4'}), W=210, H=297, L=14, Rr=W-14, y=12, lg=logo();
    doc.setProperties({title:clean('Rapport de visite '+(c[F('name')]||'')+' '+frDate(r.date)),author:'MGT SARL',creator:'CRM MGT '+VERSION});
    if(lg){var hh=13,ww=Math.min(46,hh*lg.w/lg.h);try{doc.addImage(lg.src,lg.src.indexOf('image/png')>0?'PNG':'JPEG',L,y,ww,hh);}catch(e){globalThis.__mgtC&&globalThis.__mgtC(281,e)}} else {doc.setFont('helvetica','bold');doc.setFontSize(15);doc.text('MGT SARL',L,y+8);}
    doc.setFont('helvetica','bold');doc.setFontSize(16);doc.setTextColor(17,17,17);doc.text('RAPPORT DE VISITE',Rr,y+6,{align:'right'});
    doc.setFont('helvetica','normal');doc.setFontSize(9.5);doc.text(clean(frDate(r.date)+'   ·   '+r.id),Rr,y+12,{align:'right'}); y+=20;
    doc.autoTable({startY:y,margin:{left:L,right:W-Rr},theme:'plain',body:[['Client',clean(c[F('name')]||'')],['Date',frDate(r.date)],['Objet',clean(r.objet||'—')],['Participants',clean(r.participants||'—')]],
      styles:{font:'helvetica',fontSize:10,cellPadding:{top:1,bottom:1,left:2,right:2},textColor:[17,17,17]},columnStyles:{0:{cellWidth:32,textColor:[85,93,105]},1:{fontStyle:'bold'}}});
    y=doc.lastAutoTable.finalY+5;
    doc.autoTable({startY:y,margin:{left:L,right:W-Rr,bottom:16},theme:'grid',head:[['Compte rendu']],body:[[clean(r.compteRendu||'—')]],styles:{font:'helvetica',fontSize:9.6,cellPadding:2.4,lineColor:[200,205,212],lineWidth:0.1,textColor:[17,17,17],overflow:'linebreak'},headStyles:{fillColor:[236,239,243],textColor:[17,17,17],fontStyle:'bold'}});
    y=doc.lastAutoTable.finalY+5;
    var acts=r.actions||[];
    doc.autoTable({startY:y,margin:{left:L,right:W-Rr,bottom:16},theme:'grid',head:[[{content:'Actions à suivre'.replace('à','a'),colSpan:4}],['Action','Échéance','Responsable','Tâche']],
      body:acts.length?acts.map(function(a){return [clean(a.texte),frDate(a.echeance),clean(a.responsable||''),clean(a.eventId?taskState(c,a.eventId):'non créée')];}):[[{content:'Aucune action.',colSpan:4}]],
      styles:{font:'helvetica',fontSize:9,cellPadding:1.8,lineColor:[200,205,212],lineWidth:0.1,textColor:[17,17,17],overflow:'linebreak'},headStyles:{fillColor:[36,48,64],textColor:[255,255,255],fontStyle:'bold'},columnStyles:{1:{cellWidth:24},2:{cellWidth:34},3:{cellWidth:24}}});
    (r.photos||[]).forEach(function(ph,i){try{doc.addPage(); doc.setFont('helvetica','bold');doc.setFontSize(11);doc.text(clean('Notes manuscrites - page '+(i+1)+' / '+r.photos.length),L,14);
      var p=doc.getImageProperties(ph.data), mw=Rr-L, mh=H-34, k=Math.min(mw/p.width,mh/p.height), w=p.width*k, h=p.height*k; doc.addImage(ph.data,'JPEG',L+(mw-w)/2,20,w,h);}catch(e){console.warn('[NOTES] photo PDF',e);}});
    var n=doc.internal.getNumberOfPages(); for(var i=1;i<=n;i++){doc.setPage(i);doc.setFont('helvetica','normal');doc.setFontSize(7.5);doc.setTextColor(90,90,90);doc.text(clean('MGT SARL - Rapport de visite '+(c[F('name')]||'')+' - '+frDate(r.date)),L,H-7);doc.text('Page '+i+' / '+n,Rr,H-7,{align:'right'});doc.setTextColor(17,17,17);}
    if(opts.returnDoc) return doc;
    var name='Rapport_visite_'+safeName(c[F('name')])+'_'+r.date+'.pdf'; doc.save(name); say('Rapport de visite exporté en PDF.'); return name;
  }catch(e){console.error('[NOTES] PDF',e);MGT_DLG.informer('Export PDF impossible : '+e.message);return null;}
}

/* ---------------------------------------------------------------
   6) V4.6.9V5 : CALENDRIER — apercu du rapport depuis les taches issues d'un rapport
   --------------------------------------------------------------- */
var IC_EYE='<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>';
var evMap={}, evKey='';
function buildMap(){var parts=[], m={}; clients().forEach(function(c){var cid=String(c[F('id')]), ids={}; reportsOf(c).forEach(function(r){ids[r.id]=1;});
  (Array.isArray(c.Planning)?c.Planning:[]).forEach(function(e){var o=e&&e.origineNotes; if(o&&o.rapportId&&ids[o.rapportId]){m[String(e.id)]={cid:cid,rid:o.rapportId}; parts.push(e.id);}});});
  evMap=m; evKey=parts.join(',');}
function reportOfEvent(eid){if(!evKey&&!Object.keys(evMap).length) buildMap(); return evMap[String(eid)]||null;}
function decorateCal(){buildMap(); var root=$('planningCalendar'); if(!root) return;
  root.querySelectorAll('[data-event-id]').forEach(function(el){var info=evMap[el.getAttribute('data-event-id')], old=el.querySelector(':scope > .niCalEye');
    if(!info){if(old) old.remove(); return;} if(old) return;
    var b=document.createElement('button'); b.type='button'; b.className='niCalEye'; b.setAttribute('data-ni-cal',info.cid+'|'+info.rid); b.setAttribute('aria-label','Aperçu du rapport de visite'); b.title='Aperçu du rapport de visite'; b.innerHTML=IC_EYE; if(getComputedStyle(el).position==='static') el.style.position='relative'; /* sans toucher au placement des actions de la grille (absolu) */ el.appendChild(b);});}
(function(){var root=$('planningCalendar'); if(!root) return; var tm=null; new MutationObserver(function(){clearTimeout(tm); tm=setTimeout(function(){try{decorateCal();}catch(e){console.warn('[NOTES] calendrier',e);}},40);}).observe(root,{childList:true,subtree:true});})();
window.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-ni-cal]'); if(!b) return; e.preventDefault(); e.stopImmediatePropagation(); /* fenetre : avant les gestionnaires du calendrier (fiche de la tache) */ var p=b.getAttribute('data-ni-cal').split('|');
  var td=$('taskDetailModal'); if(td&&!td.hidden) td.hidden=true; view(p[0],p[1]);},true);
window.addEventListener('keydown',function(e){var b=e.target.closest&&e.target.closest('[data-ni-cal]'); if(b&&(e.key==='Enter'||e.key===' ')){e.preventDefault();e.stopImmediatePropagation();b.click();}},true);
['pointerdown','mousedown','dblclick'].forEach(function(t){window.addEventListener(t,function(e){if(e.target.closest&&e.target.closest('.niCalEye')) e.stopPropagation();},true);});
/* fiche detail de la tache : bouton « Apercu du rapport de visite » */
(function(){var base=window.openTaskDetail; if(typeof base!=='function') return; var w=function(a){var r=base.apply(this,arguments); try{buildMap(); var box=$('taskDetailActions'); if(box){var old=$('niTaskReportBtn'); if(old) old.remove(); var info=a&&evMap[String(a.eventId)];
    if(info){var b=document.createElement('button'); b.type='button'; b.id='niTaskReportBtn'; b.className='secondary'; b.setAttribute('data-ni-cal',info.cid+'|'+info.rid); b.innerHTML='<span class="niTaskEye">'+IC_EYE+'</span>Aperçu du rapport de visite'; box.insertBefore(b,box.firstChild);}}}catch(e){console.warn('[NOTES] detail',e);} return r;};
  for(var k in base) try{w[k]=base[k];}catch(e){globalThis.__mgtC&&globalThis.__mgtC(282,e)} window.openTaskDetail=w; try{openTaskDetail=w;}catch(e){globalThis.__mgtC&&globalThis.__mgtC(283,e)}})();
window.MGT_NOTES={version:VERSION,revision:'V4.6.9V8',taskState:taskState,viewing:function(){return S&&S.view?{cid:S.cid,id:S.id}:null;},chargerPhotosRapport:function(cid,id){return chargerPhotos(rapportBrut(cid,id));},photoData:function(fid){return fid&&PH[fid]||null;},reportPdf:reportPdfGtm,reportOfEvent:reportOfEvent,decorateCal:decorateCal,open:open,view:view,extract:extract,readOne:readOne,config:cfg,setConfig:setCfg,used:used,reportsOf:reportsOf,reportHtml:reportHtml,last:null};
})();
