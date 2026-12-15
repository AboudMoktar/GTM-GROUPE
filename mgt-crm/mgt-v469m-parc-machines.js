/* =====================================================================
   MGT CRM V4.6.9M/N — PARC MACHINES (vue d'ensemble ; V4.6.9N : fiche machine, statut, marque, ajout)
   - Regroupe toutes les machines saisies dans les fiches clients (c.Machines :
     nom commercial, modele, matricule, annee) : recherche, filtres, tri, compteurs,
     repartition par annee, cartes sur telephone, clic -> fiche client.
   - Diagnostic de qualite : matricule absent, matricule en double, annee absente ou
     invalide, ligne incomplete (ni nom commercial ni modele).
   - Export Impression / PDF / Excel (composant MGT_EXPORTS existant), droit
     « exporter » du module Machines.
   - AUCUNE donnee n'est ecrite (aucun appel d'ecriture du DataManager).
   ===================================================================== */
(function(){
'use strict';
var VERSION='V4.6.9N';
var host=document.getElementById('machineModule');
if(!host){console.error('[PARC MACHINES '+VERSION+'] section #machineModule absente');return;}
function $(id){return document.getElementById(id);}
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(m){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m];});}
function nrm(v){return String(v==null?'':v).normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().trim();}
function F(k){try{return fields[k];}catch(e){return k;}}
function can(a){try{return typeof window.CRM_CAN!=='function'||window.CRM_CAN('machines',a);}catch(e){return true;}}
function who(){try{return (typeof syncUser==='function'&&syncUser())||'';}catch(e){return '';}}
function say(t){try{if(typeof toast==='function')toast(t);}catch(e){globalThis.__mgtC&&globalThis.__mgtC(207,e)}}
function clients(){try{return (typeof CLIENTS!=='undefined'&&Array.isArray(CLIENTS))?CLIENTS:[];}catch(e){return [];}}
function machinesOf(c){try{if(typeof validMachines==='function')return validMachines(c);}catch(e){globalThis.__mgtC&&globalThis.__mgtC(208,e)}
  return (Array.isArray(c&&c.Machines)?c.Machines:[]).filter(function(x){return x&&((x.commercial||'').trim()||(x.model||'').trim()||(x.serial||'').trim()||(x.year||'').trim());});}
var CUR_Y=new Date().getFullYear();
/* matricule : valeurs « vides » courantes et cle de comparaison (casse, espaces, tirets, points ignores) */
var EMPTY_SERIAL=/^(n\/?a|na|nc|n\.?c\.?|-+|_+|\.+|0+|\?+|x+|inconnu|inconnue|sans|neant|aucun|\/+)$/i;
function serialKey(v){var s=String(v==null?'':v).trim(); if(!s||EMPTY_SERIAL.test(s)) return ''; return nrm(s).toUpperCase().replace(/[\s.\-_/\\]/g,'');}
function yearInfo(v){var s=String(v==null?'':v).trim(); if(!s) return {y:null,st:'vide'};
  var m=s.match(/(?:^|\D)((?:19|20)\d{2})(?!\d)/); if(!m) return {y:null,st:'invalide'};
  var y=+m[1]; if(y<1950||y>CUR_Y+1) return {y:y,st:'invalide'}; return {y:y,st:'ok'};}

/* ---------------------------------------------------------------
   1) DONNEES (lecture seule)
   --------------------------------------------------------------- */
var QUAL={noSerial:'Sans n° de série',dup:'N° de série en double',badYear:'Année invalide',noYear:'Sans année',incomplete:'Sans désignation ni modèle'};
function M(){return window.MGT_MACH||null;}
function stLabel(k){return M()?M().statutLabel(k):'En service';}
function collect(){
  var rows=[], bySk={};
  clients().forEach(function(c){
    var cid=String(c[F('id')]); var list=M()?M().withIds(c).filter(function(x){return x&&((x.commercial||'').trim()||(x.model||'').trim()||(x.serial||'').trim()||(x.year||'').trim());}):machinesOf(c);
    list.forEach(function(m,i){
      var r={cid:cid,client:String(c[F('name')]||'Sans nom'),ville:String(c[F('city')]||''),region:String(c[F('region')]||''),pos:i+1,
        commercial:String(m.commercial||'').trim(),model:String(m.model||'').trim(),serial:String(m.serial||'').trim(),year:String(m.year||'').trim(),
        id:m.id||'',marque:String(m.marque||'').trim(),statut:m.statut||'service'};
      r.sk=serialKey(r.serial); r.yi=yearInfo(r.year);
      r.hay=nrm([r.commercial,r.model,r.serial,r.year,r.client,r.ville,r.region,r.marque,stLabel(r.statut),r.id].join(' '));
      if(r.sk){(bySk[r.sk]=bySk[r.sk]||[]).push(r);}
      rows.push(r);
    });
  });
  rows.forEach(function(r){
    var d=r.sk?bySk[r.sk]:null;
    r.q={noSerial:!r.sk,dup:!!(d&&d.length>1),badYear:r.yi.st==='invalide',noYear:r.yi.st==='vide',incomplete:!r.commercial&&!r.model};
    r.dupWith=r.q.dup?d.filter(function(x){return x!==r;}).map(function(x){return x.client+(x.cid===r.cid?' (même client)':'');}):[];
    r.flags=Object.keys(QUAL).filter(function(k){return r.q[k];});
  });
  return rows;
}
var ST={q:'',client:'',year:'',qual:'',statut:'',sort:'client',limit:100};
function filtered(rows){
  var q=nrm(ST.q), out=rows.filter(function(r){
    if(q&&r.hay.indexOf(q)<0) return false;
    if(ST.client&&r.cid!==ST.client) return false;
    if(ST.statut&&r.statut!==ST.statut) return false;
    if(ST.year==='none'&&r.yi.st!=='vide') return false;
    if(ST.year==='invalid'&&r.yi.st!=='invalide') return false;
    if(/^\d{4}$/.test(ST.year)&&!(r.yi.st==='ok'&&String(r.yi.y)===ST.year)) return false;
    if(ST.qual==='any'&&!r.flags.some(function(f){return f!=='noYear';})) return false;
    if(ST.qual&&ST.qual!=='any'&&!r.q[ST.qual]) return false;
    return true;});
  var cmp=function(a,b){return a<b?-1:a>b?1:0;}, s=ST.qual==='dup'?'serial':ST.sort;
  var key={client:function(r){return nrm(r.client)+'\u0001'+nrm(r.commercial||r.model);},designation:function(r){return nrm(r.commercial||r.model||'￿')+'\u0001'+nrm(r.client);},
    serial:function(r){return (r.sk||'￿')+'\u0001'+nrm(r.client);},yearDesc:function(r){return r.yi.st==='ok'?-r.yi.y:1e9;},yearAsc:function(r){return r.yi.st==='ok'?r.yi.y:1e9;}}[s]||function(r){return nrm(r.client);};
  return out.map(function(r){return [key(r),r];}).sort(function(a,b){return cmp(a[0],b[0])||cmp(nrm(a[1].client),nrm(b[1].client))||(a[1].pos-b[1].pos);}).map(function(x){return x[1];});
}

/* ---------------------------------------------------------------
   2) AFFICHAGE
   --------------------------------------------------------------- */
function lu(p){return '<svg class="pmI" viewBox="0 0 24 24" aria-hidden="true" focusable="false">'+p+'</svg>';}
var IC={search:lu('<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>'),print:lu('<path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6"/><rect x="6" y="14" width="12" height="8" rx="1"/>'),
  pdf:lu('<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M16 13H8"/><path d="M16 17H8"/>'),
  xls:lu('<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M3 9h18"/><path d="M3 15h18"/><path d="M9 9v12"/><path d="M15 9v12"/>'),
  gear:lu('<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>'),
  alert:lu('<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>'),
  ext:lu('<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>')};
function badge(f){return '<span class="pmBadge pm-'+f+'">'+esc(QUAL[f])+'</span>';}
function stHtml(r){return '<span class="pmSt pmSt-'+esc(r.statut)+'">'+esc(stLabel(r.statut))+'</span>';}
function cell(v,ph){return v?esc(v):'<span class="pmMissing">'+esc(ph||'—')+'</span>';}
function serialHtml(r){return r.sk?'<span class="pmSerial">'+esc(r.serial)+'</span>':(r.serial?'<span class="pmMissing" title="Valeur non exploitable">'+esc(r.serial)+'</span>':'<span class="pmMissing">non renseigné</span>');}
function yearHtml(r){return r.yi.st==='ok'?esc(r.year):r.yi.st==='vide'?'<span class="pmMissing">—</span>':'<span class="pmBadYear" title="Année non reconnue">'+esc(r.year)+'</span>';}
function qualHtml(r){var f=r.flags.filter(function(x){return x!=='noYear';}); if(!f.length) return r.q.noYear?'<span class="pmOkSoft">Année à compléter</span>':'<span class="pmOk">OK</span>';
  return f.map(badge).join(' ')+(r.q.dup?'<div class="pmDupWith">Aussi chez : '+esc(r.dupWith.join(', '))+'</div>':'');}
var built=false, lastRows=[];
function build(){
  host.classList.add('pmModule');
  host.innerHTML='<div class="pmHead"><div><div class="pmEyebrow">Module PARC MACHINES</div><h2 id="pmTitle">Parc machines <span class="pmCount" id="pmCount">0</span></h2>'
    +'<p class="pmSub">Toutes les machines installées chez vos clients, regroupées depuis les fiches clients. Cliquez sur une machine pour ouvrir <b>sa fiche</b> (détails, modification, transfert, journal).</p></div>'
    +'<div class="pmExport" role="group" aria-label="Imprimer ou exporter le parc"><button type="button" class="pmBtn pmAdd" data-pm-add title="Ajouter une machine">'+lu('<path d="M5 12h14"/><path d="M12 5v14"/>')+'<span>Ajouter une machine</span></button><button type="button" class="pmBtn" data-pm-ex="print" title="Imprimer (A4 paysage)">'+IC.print+'<span>Imprimer</span></button><button type="button" class="pmBtn" data-pm-ex="pdf" title="Exporter en PDF">'+IC.pdf+'<span>PDF</span></button><button type="button" class="pmBtn" data-pm-ex="xlsx" title="Exporter en Excel (.xlsx)">'+IC.xls+'<span>Excel</span></button></div></div>'
    +'<div class="pmKpis" id="pmKpis"></div>'
    +'<div class="pmPanels"><section class="pmPanel" aria-labelledby="pmQualT"><h3 id="pmQualT">'+IC.alert+'Qualité des données</h3><div class="pmQual" id="pmQual"></div><p class="pmHint">Cliquez sur un point pour afficher les machines concernées. À corriger dans la fiche client avant l’attribution des identifiants (V4.6.9N).</p></section>'
    +'<section class="pmPanel" aria-labelledby="pmYearT"><h3 id="pmYearT">Répartition par année d’installation</h3><div class="pmYears" id="pmYears"></div></section></div>'
    +'<div class="pmTools"><label class="pmSearch">'+IC.search+'<span class="pmSr">Rechercher une machine</span><input type="search" id="pmQ" placeholder="N° de série, désignation, marque, modèle, client, ville…" autocomplete="off"></label>'
    +'<label class="pmField"><span>Client</span><select id="pmClient"><option value="">Tous les clients</option></select></label>'
    +'<label class="pmField"><span>Statut</span><select id="pmStatut"><option value="">Tous</option><option value="service">En service</option><option value="arret">À l’arrêt</option><option value="hors">Hors service</option><option value="revendue">Reprise / revendue</option></select></label>'
    +'<label class="pmField"><span>Année</span><select id="pmYear"><option value="">Toutes</option></select></label>'
    +'<label class="pmField"><span>Qualité</span><select id="pmQualSel"><option value="">Toutes les machines</option><option value="any">À vérifier (tous problèmes)</option>'+Object.keys(QUAL).map(function(k){return '<option value="'+k+'">'+esc(QUAL[k])+'</option>';}).join('')+'</select></label>'
    +'<label class="pmField"><span>Trier par</span><select id="pmSort"><option value="client">Client</option><option value="designation">Désignation</option><option value="serial">N° de série</option><option value="yearDesc">Année (récentes d’abord)</option><option value="yearAsc">Année (anciennes d’abord)</option></select></label>'
    +'<button type="button" class="pmBtn pmReset" id="pmReset">Réinitialiser</button></div>'
    +'<div class="pmResult" id="pmResult" aria-live="polite"></div>'
    +'<div class="pmTableWrap"><table class="pmTable"><thead><tr><th>Désignation</th><th>Marque · modèle</th><th>N° de série / matricule</th><th class="n">Année</th><th>Statut</th><th>Client</th><th>Ville</th><th>Qualité</th></tr></thead><tbody id="pmBody"></tbody></table></div>'
    +'<div class="pmCards" id="pmCards"></div>'
    +'<div class="pmMoreRow"><button type="button" class="pmBtn" id="pmMore" hidden>Afficher plus</button></div>'
    +'<div class="pmEmpty" id="pmEmpty" hidden>'+IC.gear+'<b>Aucune machine enregistrée</b><span>Les machines se saisissent dans la fiche client, bloc « Machines installées ». Elles apparaîtront ici automatiquement.</span></div>';
  built=true;
  var on=function(id,ev,fn){var el=$(id); if(el) el.addEventListener(ev,fn);};
  var t=null;
  on('pmQ','input',function(e){clearTimeout(t);t=setTimeout(function(){ST.q=e.target.value;ST.limit=100;paint();},150);});
  on('pmClient','change',function(e){ST.client=e.target.value;ST.limit=100;paint();});
  on('pmStatut','change',function(e){ST.statut=e.target.value;ST.limit=100;paint();});
  on('pmYear','change',function(e){ST.year=e.target.value;ST.limit=100;paint();});
  on('pmQualSel','change',function(e){ST.qual=e.target.value;ST.limit=100;paint();});
  on('pmSort','change',function(e){ST.sort=e.target.value;paint();});
  on('pmReset','click',function(){ST.q='';ST.client='';ST.year='';ST.qual='';ST.statut='';ST.sort='client';ST.limit=100;syncControls();paint();});
  on('pmMore','click',function(){ST.limit+=200;paint();});
  host.addEventListener('click',function(e){
    var q=e.target.closest('[data-pm-qual]'); if(q){ST.qual=q.getAttribute('data-pm-qual');ST.limit=100;syncControls();paint();var w=host.querySelector('.pmTools');if(w&&w.scrollIntoView)w.scrollIntoView({block:'start',behavior:'smooth'});return;}
    var y=e.target.closest('[data-pm-year]'); if(y){ST.year=ST.year===y.getAttribute('data-pm-year')?'':y.getAttribute('data-pm-year');ST.limit=100;syncControls();paint();return;}
    var ex=e.target.closest('[data-pm-ex]'); if(ex){runExport(ex.getAttribute('data-pm-ex'));return;}
    if(e.target.closest('[data-pm-add]')){if(M())M().openForm(ST.client||'',null);return;}
    var oc=e.target.closest('[data-pm-client]'); if(oc){e.stopPropagation();openClient(oc.getAttribute('data-pm-client'));return;}
    var o=e.target.closest('[data-pm-open]'); if(o){openMachine(o);return;}
  });
  host.addEventListener('keydown',function(e){if(e.target.closest&&e.target.closest('[data-pm-client]'))return; var o=e.target.closest&&e.target.closest('tr[data-pm-open],article[data-pm-open]'); if(o&&(e.key==='Enter'||e.key===' ')){e.preventDefault();openMachine(o);}});
}
function openMachine(o){var cid=o.getAttribute('data-pm-open'), id=o.getAttribute('data-pm-id'); if(M()&&id){M().openFiche(cid,id);return;} openClient(cid);}
function syncControls(){var m={pmQ:ST.q,pmClient:ST.client,pmStatut:ST.statut,pmYear:ST.year,pmQualSel:ST.qual,pmSort:ST.sort};Object.keys(m).forEach(function(id){var el=$(id);if(el&&el.value!==m[id])el.value=m[id];});}
function openClient(cid){try{if(typeof openClientById==='function'){openClientById(cid);return;}}catch(e){console.warn('[PARC MACHINES] ouverture fiche',e);}say('Fiche client introuvable.');}
function paint(){
  if(!built) build();
  var rows=collect(); lastRows=rows;
  var withM={}; rows.forEach(function(r){withM[r.cid]=1;});
  var nCli=Object.keys(withM).length, serialOk=rows.filter(function(r){return r.sk;}).length;
  var cnt={}; Object.keys(QUAL).forEach(function(k){cnt[k]=rows.filter(function(r){return r.q[k];}).length;});
  var toCheck=rows.filter(function(r){return r.flags.some(function(f){return f!=='noYear';});}).length;
  $('pmCount').textContent=rows.length;
  $('pmKpis').innerHTML='<div class="pmKpi"><span>Machines</span><b>'+rows.length+'</b></div><div class="pmKpi"><span>Clients équipés</span><b>'+nCli+'</b><small>sur '+clients().length+' clients</small></div>'
    +'<div class="pmKpi"><span>Matricule renseigné</span><b>'+(rows.length?Math.round(serialOk/rows.length*100):0)+' %</b><small>'+serialOk+' / '+rows.length+'</small></div>'
    +'<div class="pmKpi'+(toCheck?' pmKpiWarn':'')+'"><span>À vérifier</span><b>'+toCheck+'</b><small>'+(toCheck?'machine(s) avec un problème':'aucun problème')+'</small></div>';
  $('pmQual').innerHTML=Object.keys(QUAL).map(function(k){return '<button type="button" class="pmQualItem pmq-'+k+(cnt[k]?'':' zero')+(ST.qual===k?' on':'')+'" data-pm-qual="'+k+'"'+(cnt[k]?'':' disabled')+'><b>'+cnt[k]+'</b><span>'+esc(QUAL[k])+'</span></button>';}).join('');
  /* repartition par annee */
  var yc={}, nv=0, ni=0; rows.forEach(function(r){if(r.yi.st==='ok')yc[r.yi.y]=(yc[r.yi.y]||0)+1;else if(r.yi.st==='vide')nv++;else ni++;});
  var ys=Object.keys(yc).map(Number).sort(function(a,b){return a-b;}), max=Math.max.apply(null,[1].concat(ys.map(function(y){return yc[y];})));
  var bars=''; if(ys.length){for(var y=ys[0];y<=ys[ys.length-1];y++){var v=yc[y]||0;bars+='<button type="button" class="pmBar'+(ST.year===String(y)?' on':'')+'" data-pm-year="'+y+'" title="'+y+' : '+v+' machine(s)"'+(v?'':' disabled')+' aria-label="'+y+' : '+v+' machine(s)"><i style="height:'+Math.max(v?6:0,Math.round(v/max*100))+'%"></i><span>'+(y%5===0||y===ys[0]||y===ys[ys.length-1]?String(y).slice(2):'')+'</span></button>';}}
  $('pmYears').innerHTML=(ys.length?'<div class="pmBarRow">'+bars+'</div>':'<p class="pmHint">Aucune année d’installation reconnue.</p>')
    +'<div class="pmYearsFoot"><button type="button" class="pmLink" data-pm-year="none">Sans année : <b>'+nv+'</b></button><button type="button" class="pmLink" data-pm-year="invalid">Année invalide : <b>'+ni+'</b></button></div>';
  /* listes des filtres */
  var cs=$('pmClient'), cur=ST.client, cl=Object.keys(withM).map(function(id){var r=rows.find(function(x){return x.cid===id;});return [id,r.client];}).sort(function(a,b){return nrm(a[1])<nrm(b[1])?-1:1;});
  cs.innerHTML='<option value="">Tous les clients ('+cl.length+')</option>'+cl.map(function(x){return '<option value="'+esc(x[0])+'">'+esc(x[1])+'</option>';}).join('');
  if(cur&&!withM[cur]) ST.client='';
  var yy=$('pmYear'); yy.innerHTML='<option value="">Toutes</option>'+ys.slice().reverse().map(function(y){return '<option value="'+y+'">'+y+' ('+yc[y]+')</option>';}).join('')+'<option value="none">Sans année</option><option value="invalid">Année invalide</option>';
  if(/^\d{4}$/.test(ST.year)&&!yc[ST.year]) ST.year='';
  syncControls();
  /* liste */
  var list=filtered(rows), shown=list.slice(0,ST.limit);
  var act=[]; if(ST.q)act.push('recherche « '+ST.q+' »'); if(ST.client)act.push('client'); if(ST.year)act.push('année'); if(ST.qual)act.push('qualité'); if(ST.statut)act.push('statut');
  $('pmResult').innerHTML='<b>'+list.length+'</b> machine'+(list.length>1?'s':'')+(act.length?' (filtre : '+esc(act.join(', '))+')':'')+(list.length>shown.length?' · '+shown.length+' affichées':'');
  $('pmBody').innerHTML=shown.map(function(r){return '<tr tabindex="0" data-pm-open="'+esc(r.cid)+'" data-pm-id="'+esc(r.id)+'" title="Ouvrir la fiche de la machine" class="'+(r.flags.some(function(f){return f!=='noYear';})?'pmRowWarn':'')+'">'
    +'<td>'+cell(r.commercial)+'</td><td>'+(r.marque?'<b class="pmMarque">'+esc(r.marque)+'</b>'+(r.model?' · ':''):'')+(r.model?esc(r.model):(r.marque?'':cell(''))) +'</td><td>'+serialHtml(r)+'</td><td class="n">'+yearHtml(r)+'</td><td>'+stHtml(r)+'</td>'
    +'<td><button type="button" class="pmClientLink" data-pm-client="'+esc(r.cid)+'" title="Ouvrir la fiche client">'+esc(r.client)+IC.ext+'</button></td><td>'+cell(r.ville)+'</td><td>'+qualHtml(r)+'</td></tr>';}).join('');
  $('pmCards').innerHTML=shown.map(function(r){return '<article class="pmCard'+(r.flags.some(function(f){return f!=='noYear';})?' pmRowWarn':'')+'" tabindex="0" data-pm-open="'+esc(r.cid)+'" data-pm-id="'+esc(r.id)+'" aria-label="'+esc((r.commercial||r.model||'Machine')+' chez '+r.client)+'">'
    +'<div class="pmCardTop"><b>'+cell(r.commercial||r.model,'Machine sans désignation')+'</b><span class="pmCardYear">'+yearHtml(r)+'</span></div>'
    +((r.marque||r.model)&&r.commercial?'<div class="pmCardModel">'+esc([r.marque,r.model].filter(Boolean).join(' · '))+'</div>':'')
    +'<div class="pmCardSerial"><span>N° de série</span> '+serialHtml(r)+' '+stHtml(r)+'</div>'
    +'<div class="pmCardClient"><button type="button" class="pmClientLink" data-pm-client="'+esc(r.cid)+'">'+esc(r.client)+IC.ext+'</button>'+(r.ville?' · '+esc(r.ville):'')+'</div>'
    +'<div class="pmCardQual">'+qualHtml(r)+'</div></article>';}).join('');
  $('pmMore').hidden=list.length<=shown.length; if(!$('pmMore').hidden) $('pmMore').textContent='Afficher plus ('+(list.length-shown.length)+' restantes)';
  var empty=rows.length===0; $('pmEmpty').hidden=!empty; host.querySelector('.pmTableWrap').hidden=empty||!list.length; $('pmCards').hidden=empty||!list.length;
  host.querySelector('.pmPanels').hidden=empty; host.querySelector('.pmTools').hidden=empty; $('pmResult').hidden=empty;
  host.querySelectorAll('[data-pm-ex]').forEach(function(b){b.hidden=!can('export');});
  host.querySelectorAll('[data-pm-add]').forEach(function(b){b.hidden=!can('create')||!M();});
  var ss=$('pmStatut'); if(ss&&ss.value!==ST.statut) ss.value=ST.statut;
  host.setAttribute('data-pm-ver',VERSION);
}

/* ---------------------------------------------------------------
   3) EXPORTS (composant MGT_EXPORTS : impression A4, PDF, Excel)
   --------------------------------------------------------------- */
function nowFr(){var d=new Date();return d.toLocaleDateString('fr-FR')+' à '+d.toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'});}
function stamp(){var d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function model(){
  var rows=collect(), list=filtered(rows), f=[];
  if(ST.q) f.push('Recherche : « '+ST.q+' »');
  if(ST.client){var r=rows.find(function(x){return x.cid===ST.client;}); f.push('Client : '+(r?r.client:ST.client));}
  if(ST.year) f.push('Année : '+(ST.year==='none'?'sans année':ST.year==='invalid'?'année invalide':ST.year));
  if(ST.qual) f.push('Qualité : '+(ST.qual==='any'?'à vérifier':QUAL[ST.qual]));
  if(ST.statut) f.push('Statut : '+stLabel(ST.statut));
  if(!f.length) f.push('Toutes les machines');
  var nCli={}; list.forEach(function(r){nCli[r.cid]=1;});
  return {key:'parc',title:'Parc machines',file:'INTERNE_Parc_machines_'+stamp(),cx:{generated:nowFr(),user:who(),filters:f,year:'',yearLabel:''},
    cols:[{h:'Désignation',w:40,align:'left'},{h:'Marque',w:18,align:'left'},{h:'Modèle',w:28,align:'left'},{h:'N° de série / matricule',w:32,align:'left'},{h:'Année',w:12,align:'right'},{h:'Statut',w:20,align:'left'},{h:'Client',w:42,align:'left'},{h:'Ville',w:22,align:'left'},{h:'Qualité',w:40,align:'left'}],
    rows:list.map(function(r){var fl=r.flags.filter(function(x){return x!=='noYear';}).map(function(x){return QUAL[x];});
      return [{t:r.commercial||'—'},{t:r.marque||'—'},{t:r.model||'—'},{t:r.sk?r.serial:(r.serial?r.serial+' (non exploitable)':'non renseigné'),hl:!r.sk},{t:r.year||'—',d:r.year,hl:r.yi.st==='invalide'},{t:stLabel(r.statut)},{t:r.client},{t:r.ville||'—'},{t:fl.length?fl.join(' · ')+(r.q.dup?' (aussi chez '+r.dupWith.join(', ')+')':''):(r.q.noYear?'Année à compléter':'OK'),hl:fl.length>0}];}),
    foot:[],summary:[list.length+' machine(s)',Object.keys(nCli).length+' client(s)',list.filter(function(r){return r.flags.some(function(x){return x!=='noYear';});}).length+' à vérifier'],
    notes:'Machines enregistrées dans les fiches clients. Surligné : information manquante ou à vérifier. N° de série en double : même n° (casse, espaces et tirets ignorés) sur plusieurs machines.'};
}
function download(blob,name){var u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;document.body.appendChild(a);a.click();setTimeout(function(){URL.revokeObjectURL(u);a.remove();},1500);}
function runExport(kind){
  if(!can('export')){MGT_DLG.informer('Droit insuffisant : vous ne pouvez pas exporter dans « Parc machines ».');return null;}
  var E=window.MGT_EXPORTS; if(!E){MGT_DLG.informer('Module d’export indisponible.');return null;}
  try{
    var m=model(); if(!m.rows.length){MGT_DLG.informer('Aucune machine à exporter pour ces filtres.');return null;}
    if(kind==='print'){E.printDoc(m);return 'print';}
    if(kind==='pdf'){E.pdfDoc(m);say('PDF exporté : '+m.file+'.pdf');return m.file+'.pdf';}
    download(E.xlsxBlob(m),m.file+'.xlsx');say('Excel exporté : '+m.file+'.xlsx');return m.file+'.xlsx';
  }catch(e){console.error('[PARC MACHINES '+VERSION+']',e);MGT_DLG.informer('Export impossible : '+e.message);return null;}
}

/* ---------------------------------------------------------------
   4) DECLENCHEMENT : a l'ouverture du module et quand les clients changent
   --------------------------------------------------------------- */
var timer=null;
function refresh(){clearTimeout(timer);timer=setTimeout(function(){if(!host.hidden){try{paint();}catch(e){console.error('[PARC MACHINES]',e);}}},60);}
new MutationObserver(function(){if(!host.hidden)refresh();}).observe(host,{attributes:true,attributeFilter:['hidden']});
var baseRebuild=window.rebuildClientCache;
if(typeof baseRebuild==='function'){window.rebuildClientCache=async function(){var r=await baseRebuild.apply(this,arguments);refresh();return r;};}
document.addEventListener('mgt-crm-user-ready',refresh);
if(!host.hidden) refresh();

window.MGT_PARC={version:VERSION,stLabel:stLabel,collect:collect,filtered:function(){return filtered(collect());},state:ST,render:paint,model:model,exportAs:runExport,serialKey:serialKey,yearInfo:yearInfo};
})();
