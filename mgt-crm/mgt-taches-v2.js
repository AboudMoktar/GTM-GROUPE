/* ===== Tâches & Rappels, tâches internes, calendrier =====
   Repris de la nouvelle version du CRM (hors Supabase) et adapté à GTM Groupe :
   - les tâches internes (sans client) sont enregistrées dans Firebase avec le reste de MGT
     (clé mgt_crm_taches_internes), donc partagées entre téléphones et ordinateurs ;
   - la liste n'est calculée que lorsque l'écran Tâches est affiché (rapidité). */
(function(){
'use strict';
/* ---------- Tâches internes (Firebase via GTM Groupe) ---------- */
var CLE='mgt_crm_taches_internes', LOCAL='mgtcrm_local_taches_internes';
var CATS=[['rapport','📊 Rapport'],['presentation','🖼️ Présentation'],['mailing','📣 Mailing'],['email','✉️ Email'],['offre','🟣 Offre'],['administrative','🗂️ Administratif'],['appel','📞 Appel'],['rappel','🔔 Rappel'],['autre','📌 Autre']];
var STAT=[['En attente','⬜ À faire'],['En cours','🔄 En cours'],['Termine','✅ Terminé'],['Reporte','⏸️ Reporté'],['Archive','❎ Annulé / archivé']];
var PRIO=[['Haute','🟥 Haute'],['Moyenne','🟧 Moyenne'],['Faible','🟨 Faible']];
/* rappels et répétition (repris du CRM de l'associé, V4.6.7.T5) */
var RAPPELS=[['','Aucun rappel'],['0','À l’heure prévue'],['10','10 min avant'],['30','30 min avant'],['60','1 h avant'],['1440','La veille (24 h avant)']];
var REPETE=[['','Ne pas répéter'],['daily','Chaque jour']];
window.__tkRappels={rappels:RAPPELS,repete:REPETE};
function hote(){try{var h=window.parent;return(h&&h!==window&&typeof h.getJSON==='function'&&typeof h.setJSON==='function')?h:null;}catch(e){return null;}}
function copie(v){try{return JSON.parse(JSON.stringify(v));}catch(e){return [];}}
function charger(){var h=hote(),v;
  if(h){try{v=h.getJSON(CLE,[]);}catch(e){v=[];}}
  else{try{v=JSON.parse(localStorage.getItem(LOCAL)||'[]');}catch(e){v=[];}}
  return Array.isArray(v)?copie(v).filter(function(x){return x&&x.id;}):[];}
async function enregistrer(l){var h=hote();
  if(h){
    try{if(typeof attendreSyncPrete==='function'){var pret=await attendreSyncPrete(h,'crm_taches_internes',20000);if(!pret){toast('Synchronisation pas encore prête : réessayez dans quelques secondes.');return false;}}}catch(e){}
    var ok;try{ok=h.setJSON(CLE,l);}catch(e){ok=false;}
    if(ok===false){toast('Enregistrement refusé (données pas encore chargées ou droits insuffisants).');return false;}
    return true;}
  try{localStorage.setItem(LOCAL,JSON.stringify(l));return true;}catch(e){toast('Enregistrement impossible sur cet appareil.');return false;}}
function auj(){return dateToInput(new Date());}
/* pièces jointes d'une tâche supprimée : fichiers retirés de « fichiers » */
function effacerPj(t){try{var h=window.parent;if(t&&Array.isArray(t.files)&&h&&typeof h.fichierEffacer==='function')t.files.forEach(function(r){if(r&&r.fid)h.fichierEffacer(r.fid);});}catch(e){}}
function qui(){try{return syncUser()||'';}catch(e){return '';}}
function versAction(t){var c={};c[fields.id]='__INTERNE__';c[fields.name]='Interne MGT';
  return{client:c,eventId:'int-'+t.id,_from:'internal',_int:t,source:'interne',type:t.type,priority:t.priority,status:t.status,date:t.date||'',objective:t.objective||'',commercial:t.commercial||'',startTime:t.startTime||'',endTime:t.endTime||'',dueDate:t.dueDate||'',doneAt:t.doneAt||'',remind:t.remind||'',repeat:t.repeat||'',repeatDone:t.repeatDone||''};}
function visible(t){return !!(t&&t.id&&!t.deleted&&t.kind!=='template');}
window.__tkIntActions=function(){return charger().filter(visible).map(versAction);};
function libelle(a){if(a._from!=='internal')return a.type||'Tâche';var c=CATS.filter(function(x){return x[0]===a.type;})[0];return c?c[1].replace(/^\S+\s/,''):(a.type||'Tâche');}
function appliquer(t,f){var fini=f.status==='Termine',etait=t.status==='Termine';f=Object.assign({},f);
  if(fini&&!etait){f.dueDate=t.dueDate||t.date||'';f.date=auj();f.doneAt=auj();}
  else if(f.status&&!fini&&etait){f.date=t.dueDate||t.date||'';f.doneAt='';f.dueDate='';}
  Object.assign(t,f);t.updated=new Date().toISOString();t.updatedBy=qui();}
function droit(act){try{if(typeof window.CRM_CAN==='function'&&!window.CRM_CAN('communication',act)){toast('Droit insuffisant pour cette action.');return false;}}catch(e){}return true;}
/* Feuilles du bas : ouvertes / fermées par l'attribut hidden, pour que le bouton Retour du téléphone les ferme. */
function ouvrirFeuille(m){m.hidden=true;document.body.appendChild(m);m.hidden=false;}
function fermerFeuille(m){if(!m)return;m.hidden=true;setTimeout(function(){if(m.hidden&&m.parentNode)m.remove();},0);}
window.__tkFeuille={ouvrir:ouvrirFeuille,fermer:fermerFeuille};
function fermerTout(){['tkMenu','tkIntModal'].forEach(function(id){var m=document.getElementById(id);if(m&&!m.hidden)fermerFeuille(m);else if(m)m.remove();});}
function options(arr,v){return arr.map(function(o){return'<option value="'+o[0]+'"'+(o[0]===v?' selected':'')+'>'+o[1]+'</option>';}).join('');}
var INT=window.__tkInt={label:libelle,
  patch:async function(a,f){var l=charger(),t=l.filter(function(x){return x.id===a._int.id;})[0];if(!t)return;appliquer(t,f);if(await enregistrer(l))rafraichir(true);},
  del:async function(a){if(!droit('delete'))return false;if(!confirm('Supprimer cette tâche interne ?\n'+libelle(a)+' – '+(a.objective||'').slice(0,60)))return false;
    if(await enregistrer(charger().filter(function(x){return x.id!==a._int.id;}))){effacerPj(a._int);rafraichir(true);return true;}return false;},
  edit:function(t){formulaire(t);},
  chooser:function(){fermerTout();var m=document.createElement('div');m.id='tkMenu';
    m.innerHTML='<div class="tkMenuBox" role="dialog" aria-modal="true" aria-label="Nouvelle tâche"><div class="tkMenuTitle">Nouvelle tâche</div><button type="button" data-k="client">👤 Tâche client (visite, offre, rappel…)</button><button type="button" data-k="int">🏢 Tâche interne (sans client)</button><button type="button" data-k="tpl">📋 Tâche interne à partir d’un modèle</button><button type="button" data-k="exp">⬇️ Exporter les tâches internes</button><button type="button" data-k="imp">⬆️ Importer des tâches internes (fichier)</button><button type="button" data-x="1" class="tkMenuX">Annuler</button></div>';
    ouvrirFeuille(m);
    m.onclick=function(e){var b=e.target.closest('[data-k]');if(b){var k=b.dataset.k;fermerTout();if(k==='client')openEventEditor(null);else if(k==='int')formulaire(null);else if(k==='tpl'){if(window.__tkSubs)window.__tkSubs.pickTemplate(function(tp){INT.newFromTemplate(tp);});}else if(k==='exp')exporter();else importer();}else if(e.target===m||e.target.closest('[data-x]'))fermerTout();};}};
/* Sous-tâches et modèles (repris du CRM de l'associé, V4.6.7.T4) : sous-tâches d'une tâche interne dans t.subs ;
   modèles = éléments {kind:'template', name, type, items:[…]} de la même liste (partagés par toute l'équipe). */
Object.assign(INT,{
  get:function(id){return charger().filter(function(x){return x.id===id;})[0]||null;},
  /* ajout d'une tâche toute prête (tâche répétée recréée pour le lendemain) */
  add:async function(o){var l=charger();if(l.some(function(x){return x.id===o.id;}))return false;var n=new Date().toISOString();o.created=n;o.updated=n;o.createdBy=o.createdBy||qui();l.push(o);if(await enregistrer(l)){rafraichir(true);return true;}return false;},
  getSubs:function(id){var t=INT.get(id);return t&&Array.isArray(t.subs)?copie(t.subs):[];},
  setFiles:async function(id,refs){var l=charger(),t=l.filter(function(x){return x.id===id;})[0];if(!t)return false;if(refs.length)t.files=refs;else delete t.files;t.updated=new Date().toISOString();t.updatedBy=qui();if(await enregistrer(l)){rafraichir(true);return true;}return false;},
  setSubs:async function(id,subs){var l=charger(),t=l.filter(function(x){return x.id===id;})[0];if(!t)return false;if(subs.length)t.subs=subs;else delete t.subs;t.updated=new Date().toISOString();t.updatedBy=qui();if(await enregistrer(l)){rafraichir(true);return true;}return false;},
  templates:function(){return charger().filter(function(t){return t.kind==='template'&&!t.deleted;}).map(function(t){return Object.assign({},t,{custom:true,items:Array.isArray(t.items)?t.items:[]});});},
  saveTemplate:async function(tp){if(!droit('create'))return false;var l=charger(),k=String(tp.name||'').trim().toLowerCase(),now=new Date().toISOString();
    var ex=l.filter(function(t){return t.kind==='template'&&!t.deleted&&String(t.name||'').trim().toLowerCase()===k;})[0];
    if(ex){ex.type=tp.type;ex.items=tp.items;ex.updated=now;ex.updatedBy=qui();}
    else l.push({id:'T'+Date.now().toString(36)+Math.random().toString(36).slice(2,5),kind:'template',name:String(tp.name).trim(),type:tp.type||'autre',items:tp.items||[],created:now,updated:now,addedBy:qui()});
    return await enregistrer(l);},
  deleteTemplate:async function(id){if(!droit('delete'))return false;var l=charger();if(!l.some(function(x){return x.id===id&&x.kind==='template';}))return false;return await enregistrer(l.filter(function(x){return x.id!==id;}));},
  newFromTemplate:function(tp){formulaire(null,{type:tp.type||'autre',objective:tp.name||'',subs:(tp.items||[]).map(function(x,i){return{id:'S'+Date.now().toString(36)+i+Math.random().toString(36).slice(2,4),t:x,done:false};})});}
});
function formulaire(t,pre){fermerTout();var nouveau=!t;
  t=t||Object.assign({id:'I'+Date.now().toString(36)+Math.random().toString(36).slice(2,5),type:'rapport',priority:'Moyenne',status:'En attente',date:auj(),objective:'',commercial:qui(),startTime:'',endTime:''},pre||{});
  var m=document.createElement('div');m.id='tkIntModal';
  m.innerHTML='<div class="tkIntBox" role="dialog" aria-modal="true"><div class="tkIntHead"><strong>'+(nouveau?'Nouvelle tâche interne':'Tâche interne')+'</strong><button type="button" data-x="1">Fermer</button></div><div class="tkIntBody">'
  +'<label>Catégorie<select id="tkiType">'+options(CATS,t.type)+'</select></label>'
  +'<label>Intitulé / note<textarea id="tkiObj" rows="4" placeholder="Ex. : Préparer le rapport mensuel des ventes">'+esc(t.objective||'')+'</textarea></label>'
  +'<div class="tkiRow"><label>Importance<select id="tkiPrio">'+options(PRIO,t.priority)+'</select></label><label>État<select id="tkiStat">'+options(STAT,t.status)+'</select></label></div>'
  +'<div class="tkiRow"><label>Date<input type="date" id="tkiDate" value="'+esc(t.date||'')+'"></label><label>Responsable<input type="text" id="tkiWho" value="'+esc(t.commercial||'')+'"></label></div>'
  +'<div class="tkiBy">Ajouté par : <b>'+esc(t.createdBy||t.addedBy||qui()||'-')+'</b></div>'
  +'<div class="tkiRow"><label>Début (facultatif)<input type="time" id="tkiS" value="'+esc(t.startTime||'')+'"></label><label>Fin (facultatif)<input type="time" id="tkiE" value="'+esc(t.endTime||'')+'"></label></div>'
  +'<div class="tkiRow"><label>Rappel<select id="tkiRem">'+options(RAPPELS,String(t.remind||''))+'</select></label><label>Répétition<select id="tkiRep">'+options(REPETE,t.repeat||'')+'</select></label></div>'
  +'<div class="tkiAct"><button type="button" id="tkiSave" class="ok">Enregistrer</button>'+(nouveau?'':'<button type="button" id="tkiDel" class="bad">Supprimer</button>')+'</div></div></div>';
  ouvrirFeuille(m);
  m.onclick=function(e){if(e.target===m||e.target.closest('[data-x]'))fermerTout();};
  var bSave=document.getElementById('tkiSave');
  bSave.onclick=async function(){if(!droit(nouveau?'create':'edit'))return;var obj=document.getElementById('tkiObj').value.trim();if(!obj){alert('Écrivez l’intitulé de la tâche.');return;}
    var f={type:document.getElementById('tkiType').value,objective:obj,priority:document.getElementById('tkiPrio').value,status:document.getElementById('tkiStat').value,date:document.getElementById('tkiDate').value,commercial:document.getElementById('tkiWho').value.trim(),startTime:document.getElementById('tkiS').value,endTime:document.getElementById('tkiE').value,remind:document.getElementById('tkiRem').value,repeat:document.getElementById('tkiRep').value};
    bSave.disabled=true;
    var l=charger(),cur=l.filter(function(x){return x.id===t.id;})[0];
    if(cur){appliquer(cur,f);}else{var nt=Object.assign({},t,{id:t.id,created:new Date().toISOString(),createdBy:qui(),status:'En attente'});delete nt.updated;l.push(nt);appliquer(nt,f);}
    if(await enregistrer(l)){fermerTout();rafraichir(true);toast('Tâche interne enregistrée.');}else bSave.disabled=false;};
  var d=document.getElementById('tkiDel');if(d)d.onclick=async function(){if(await INT.del(versAction(t)))fermerTout();};
  setTimeout(function(){try{document.getElementById('tkiObj').focus();}catch(e){}},50);}
function exporter(){try{var l=charger(),data=JSON.stringify({app:'MGT_INTERNAL_TASKS',version:1,exported:new Date().toISOString(),tasks:l},null,1),b=new Blob([data],{type:'application/json'}),a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='mgt_taches_internes_'+auj()+'.json';document.body.appendChild(a);a.click();setTimeout(function(){URL.revokeObjectURL(a.href);a.remove();},1500);toast('Export des tâches internes : '+l.length+' tâche(s).');}catch(e){alert('Export impossible.');}}
function importer(){if(!droit('create'))return;var i=document.createElement('input');i.type='file';i.accept='.json,application/json';
  i.onchange=function(){var f=i.files&&i.files[0];if(!f)return;var r=new FileReader();
    r.onload=async function(){try{var o=JSON.parse(r.result);if(!o||o.app!=='MGT_INTERNAL_TASKS'||!Array.isArray(o.tasks))throw 0;
      var l=charger(),par={},ajout=0,maj=0;l.forEach(function(x){par[x.id]=x;});
      o.tasks.forEach(function(x){if(!x||!x.id)return;var c=par[x.id];if(!c){l.push(x);par[x.id]=x;ajout++;}else if(String(x.updated||'')>String(c.updated||'')){Object.assign(c,x);maj++;}});
      if(await enregistrer(l)){rafraichir(true);toast('Import : '+ajout+' tâche(s) ajoutée(s)'+(maj?', '+maj+' mise(s) à jour':'')+'.');}
    }catch(e){alert('Fichier non reconnu (attendu : export des tâches internes MGT).');}};
    r.readAsText(f);};
  i.click();}

/* ---------- Liste Tâches & Rappels ---------- */
var ONGLETS=[['open','À traiter'],['today','Aujourd’hui'],['late','En retard'],['week','7 jours'],['nodate','Sans date'],['done','Terminées']];
var onglet='open', LIM=60, LIMF=15, recherche=null, vueCur=null;
var ETAT_COL={todo:'En attente',doing:'En cours',done:'Termine'};
function vue(){if(!vueCur){try{vueCur=localStorage.getItem('mgt_tk_view')||'list';}catch(e){vueCur='list';}}return vueCur;}
function vueChoisir(v){vueCur=v;try{localStorage.setItem('mgt_tk_view',v);}catch(e){}LIM=60;LIMF=15;dessiner();}
function colonneDe(a){var k=etat(a).k;return k==='report'?'todo':k;}
function correspond(a){if(!recherche)return true;var h=norm([a.type,libelle(a),a.objective,a.commercial,a.status,a.motif,a.client&&a.client[fields.name],a._int&&(a._int.createdBy||a._int.addedBy)].join(' '));return recherche.every(function(w){return h.indexOf(w)>=0;});}
var ICONE={offre:'🟣',devis:'🟣',rapport:'📊',email:'✉️',mailing:'📣',presentation:'🖼️',appel:'📞',rappel:'🔔',sav:'🔧',recouvrement:'💰',preparation:'🗂️',calcul:'🧮',suivi:'📦',recapitulatif:'📝',administrative:'🗂️',redaction:'✍️'};
function ico(a){var s=norm(a.type||''),k=Object.keys(ICONE).find(function(x){return s.indexOf(x)>=0;});return k?ICONE[k]:'📌';}
function imp(a){var p=norm(a.priority||'');if(p.indexOf('faible')>=0||p.indexOf('basse')>=0)return{i:'🟨',r:2};if(p.indexOf('haute')>=0||p.indexOf('urgent')>=0||p.indexOf('a -')===0)return{i:'🟥',r:0};return{i:'🟧',r:1};}
function etat(a){var s=norm(a.status||'En attente');if(s.indexOf('archive')>=0)return{k:'archive',i:'❎',l:'Archivé'};if(s.indexOf('termine')>=0||s.indexOf('realise')>=0)return{k:'done',i:'✅',l:'Terminé'};if(s.indexOf('report')>=0)return{k:'report',i:'⏸️',l:'Reporté'};if(s.indexOf('cours')>=0)return{k:'doing',i:'🔄',l:'En cours'};return{k:'todo',i:'⬜',l:'À faire'};}
function urg(s,d){if(s.k==='done'||s.k==='archive')return'ok';if(d===null)return'';if(d<0)return'late';if(d===0)return'today';if(d<=2)return'soon';return'';}
function echeance(a,d,s){if(s.k==='done')return'Terminé le '+dateFr(actionMainDate(a));if(s.k==='archive')return s.l;if(d===null)return'Sans date';if(d<0)return'En retard de '+(-d)+' j';if(d===0)return'Aujourd’hui';if(d===1)return'Demain';return'Dans '+d+' j · '+dateFr(actionMainDate(a));}
function lignes(){var r=[];try{r=allPlanningActions().filter(function(a){return !isFieldVisit(a)&&!a._gone;});}catch(e){}
  try{r=r.concat(window.__tkIntActions());}catch(e){}
  return r.map(function(a){var s=etat(a),d=actionDays(a);return{a:a,s:s,d:d,u:urg(s,d),im:imp(a)};});}
function dansOnglet(x,t){var ouvert=x.s.k!=='done'&&x.s.k!=='archive';if(t==='done')return !ouvert;if(!ouvert)return false;if(t==='today')return x.d===0;if(t==='late')return x.d!==null&&x.d<0;if(t==='week')return x.d!==null&&x.d>=0&&x.d<=7;if(t==='nodate')return x.d===null;return true;}
function enrichir(a){if(a._enr||a.source!=='manuel')return;a._enr=1;try{var it=planningList(a.client).find(function(x){return x&&String(x.id)===String(a.eventId);});if(it)['photoName','photoData','motif','dueDate','doneAt','offerId'].forEach(function(k){if(it[k]!==undefined&&a[k]===undefined)a[k]=it[k];});}catch(e){}}
function preparer(){var list=document.getElementById('taskReminderList');if(!list||document.getElementById('tkBar'))return;
  var bar=document.createElement('div');bar.id='tkBar';
  bar.innerHTML='<div class="tkTabs" id="tkTabs" role="tablist" aria-label="Vues des tâches"></div><div class="tkTools"><input type="search" id="tkQ" placeholder="🔍 Rechercher (client, tâche, note…)" autocomplete="off" aria-label="Rechercher une tâche"><select id="tkCat" aria-label="Catégorie"><option value="">Toutes catégories</option></select><button type="button" id="tkAdd">➕ Nouvelle tâche</button><button type="button" id="tkView">▦ Colonnes</button></div><div class="tkLegend">Importance : 🟥 haute · 🟧 moyenne · 🟨 faible &nbsp;|&nbsp; État : ⬜ à faire · 🔄 en cours · ⏸️ reporté · ✅ fait · ❎ archivé — touchez l’état pour le changer</div>';
  list.parentNode.insertBefore(bar,list);
  bar.addEventListener('click',function(e){var b=e.target.closest('[data-tk-tab]');if(b){onglet=b.dataset.tkTab;LIM=60;dessiner();return;}
    if(e.target.closest('#tkView')){vueChoisir(vue()==='kanban'?'list':'kanban');return;}
    if(e.target.closest('#tkAdd')&&droit('create'))INT.chooser();});
  document.getElementById('tkCat').addEventListener('change',function(){LIM=60;dessiner();});
  /* recherche : tous les mots tapés (client, catégorie, intitulé, état, responsable, auteur) */
  (function(){var q=document.getElementById('tkQ'),tm=null;q.addEventListener('input',function(){clearTimeout(tm);tm=setTimeout(function(){var v=norm(q.value||'').split(/\s+/).filter(Boolean);recherche=v.length?v:null;LIM=60;LIMF=15;dessiner();},200);});})();
  /* vue en colonnes : glisser une carte d'une colonne à l'autre change son état */
  list.addEventListener('dragstart',function(e){var c=e.target.closest&&e.target.closest('[data-tk-card]');if(!c)return;e.dataTransfer.setData('text/plain',c.dataset.tkCard);e.dataTransfer.effectAllowed='move';c.classList.add('tkDrag');});
  list.addEventListener('dragend',function(e){var c=e.target.closest&&e.target.closest('[data-tk-card]');if(c)c.classList.remove('tkDrag');[].forEach.call(list.querySelectorAll('.tkCol.over'),function(z){z.classList.remove('over');});});
  list.addEventListener('dragover',function(e){var z=e.target.closest&&e.target.closest('.tkCol');if(!z)return;e.preventDefault();z.classList.add('over');});
  list.addEventListener('dragleave',function(e){var z=e.target.closest&&e.target.closest('.tkCol');if(z&&!z.contains(e.relatedTarget))z.classList.remove('over');});
  list.addEventListener('drop',function(e){var z=e.target.closest&&e.target.closest('.tkCol');if(!z)return;e.preventDefault();z.classList.remove('over');var id=e.dataTransfer.getData('text/plain'),a=calendarActionMap[id];if(!a)return;var k=colonneDe(a);if(k===z.dataset.col)return;modifier(id,{status:ETAT_COL[z.dataset.col]});});
  list.addEventListener('click',function(e){
    if(e.target.closest('#tkMore')){LIM+=60;dessiner();return;}
    var mv=e.target.closest('[data-tk-mv]');if(mv){var pr=mv.dataset.tkMv.split('|'),ma=calendarActionMap[pr[0]];if(ma){var ord=['todo','doing','done'],ni=ord.indexOf(colonneDe(ma))+(+pr[1]);if(ni>=0&&ni<3)modifier(pr[0],{status:ETAT_COL[ord[ni]]});}return;}
    var m2=e.target.closest('[data-tk-more2]');if(m2){LIMF+=15;dessiner();return;}
    var fx=e.target.closest('[data-tk-files]');if(fx){var fa=calendarActionMap[fx.dataset.tkFiles];if(fa&&window.__tkFiles)window.__tkFiles.open(fa);return;}
    var sx=e.target.closest('[data-tk-subs]');if(sx){var sa=calendarActionMap[sx.dataset.tkSubs];if(sa&&window.__tkSubs)window.__tkSubs.open(sa);return;}
    var c=e.target.closest('[data-tk-cycle]'),r=e.target.closest('[data-tk-report]'),o=e.target.closest('[data-tk-open]'),dx=e.target.closest('[data-tk-del]');
    if(dx)supprimer(dx.dataset.tkDel);
    else if(c)menuEtat(c.dataset.tkCycle);
    else if(r)modifier(r.dataset.tkReport,{date:dateToInput(addDays(new Date(),7)),status:'En attente'});
    else if(o){var a=calendarActionMap[o.dataset.tkOpen];if(a){if(a._from==='internal')INT.edit(a._int);else openTaskDetail(a);}}});}
var file=Promise.resolve();
function enchainer(fn){file=file.then(fn).catch(function(e){try{console.error(e);}catch(x){}});return file;}
function modifier(id,f){var a=calendarActionMap[id];if(!a||!droit('edit'))return;if(a._from==='internal')return INT.patch(a,f);
  var avant={status:a.status,date:a.date},fini=f.status==='Termine',td=dateToInput(new Date());
  a.status=f.status||a.status;if(fini)a.date=td;else if(f.date)a.date=f.date;dessiner();
  return enchainer(async function(){try{
    var c=CLIENTS.find(function(x){return String(x[fields.id])===String(a.client[fields.id]);})||a.client;
    var p=planningPatchFor(c),i=p.list.findIndex(function(x){return x&&String(x.id||'')===String(a.eventId);}),ancien=false,eid,meta;
    if(i<0&&a._from==='planning'&&String(a.eventId).indexOf('manual-')===0){i=p.list.findIndex(function(x){return x&&!x.id&&String(x.date||'')===String(avant.date||'')&&String(x.type||'visite')===String(a.type||'')&&String(x.objective||'')===String(a.objective||'');});ancien=i>=0;}
    var auto=i<0;
    if(!auto){var cur=p.list[i],k=etat(cur).k;
      if(fini&&k!=='done'){f.dueDate=cur.dueDate||cur.date||'';f.date=td;f.doneAt=td;f.relanceDate='';}
      else if(!fini&&k==='done'){f.date=f.date||cur.dueDate||cur.date||'';f.doneAt='';f.dueDate='';}
      var maj=Object.assign({},cur,f);if(ancien)maj.id='E'+Date.now();p.list[i]=maj;eid=String(maj.id);meta=ancien?[]:[{eventId:eid,mode:'edit'}];}
    else{var ne={id:'E'+Date.now(),date:avant.date||'',offerId:'',type:a.type||'',priority:a.priority||'',status:'En attente',commercial:a.commercial||'',objective:a.objective||'',motif:'',startTime:'',endTime:'',photoName:'',photoData:''};
      if(fini){f.dueDate=ne.date;f.date=td;f.doneAt=td;f.relanceDate='';}p.list.push(Object.assign(ne,f));eid=ne.id;meta=[{eventId:eid,mode:'add'}];}
    await commitPlanning(c,p.patch,p.list,meta);
    if(auto){var c2=CLIENTS.find(function(x){return String(x[fields.id])===String(a.client[fields.id]);});if(c2)await addSuppressedAction(c2,a.eventId);}
  }catch(e){a.status=avant.status;a.date=avant.date;try{toast('Modification impossible, réessayez.');}catch(x){}}
  dessiner();});}
function supprimer(id){var a=calendarActionMap[id];if(!a)return;if(a._from==='internal')return INT.del(a);if(!droit('delete'))return;
  if(!confirm('Supprimer cette tâche ?\n'+(a.type||'')+' – '+((a.client&&a.client[fields.name])||'')))return;a._gone=true;dessiner();
  return enchainer(async function(){try{await deleteCalendarAction(a,true);}catch(e){a._gone=false;try{toast('Suppression impossible, réessayez.');}catch(x){}}dessiner();});}
var OPT=[['En attente','⬜','À faire'],['En cours','🔄','En cours'],['Termine','✅','Terminé'],['Reporte','⏸️','Reporté'],['Archive','❎','Annulé / archivé']];
function menuEtat(id){var a=calendarActionMap[id];if(!a)return;fermerTout();var cur=etat(a).l,m=document.createElement('div');m.id='tkMenu';
  m.innerHTML='<div class="tkMenuBox" role="dialog" aria-modal="true"><div class="tkMenuTitle">'+esc(libelle(a))+' · choisir l’état</div>'+OPT.map(function(o){return'<button type="button" data-st="'+o[0]+'">'+o[1]+' '+o[2]+(norm(o[2]).indexOf(norm(cur))===0?' ✔':'')+'</button>';}).join('')+'<button type="button" data-x="1" class="tkMenuX">Annuler</button></div>';
  ouvrirFeuille(m);
  m.onclick=function(e){var b=e.target.closest('[data-st]');if(b){fermerTout();modifier(id,{status:b.dataset.st});}else if(e.target===m||e.target.closest('[data-x]'))fermerTout();};}
function ecranVisible(){var m=document.getElementById('taskModule');return !!(m&&!m.hidden&&m.getClientRects().length);}
var attente=false;
function dessiner(){var list=document.getElementById('taskReminderList');if(!list)return;
  /* Écran caché : rien à calculer maintenant (la liste se fait à l'ouverture). */
  if(!ecranVisible()){if(!attente){attente=true;requestAnimationFrame(function(){attente=false;if(ecranVisible())dessiner();});}return;}
  preparer();
  var pr=(document.getElementById('taskPriorityFilter')||{}).value||'',us=(document.getElementById('taskUserFilter')||{}).value||'',sel=document.getElementById('tkCat');
  var tout=lignes();
  var types=uniq(tout.map(function(x){return x.a._from==='internal'?libelle(x.a):(x.a.type||'');}));
  if(sel){var cur=sel.value;sel.innerHTML='<option value="">Toutes catégories</option>'+types.map(function(t){return'<option>'+esc(t)+'</option>';}).join('');sel.value=types.indexOf(cur)>=0?cur:'';}
  var su=document.getElementById('taskUserFilter');if(su){var gens=uniq(tout.map(function(x){return actionCommercial(x.a);}));var cle=gens.join('|');if(su.dataset.tk!==cle||su.options.length!==gens.length+1){su.dataset.tk=cle;su.innerHTML='<option value="">Tous les responsables</option>'+gens.map(function(u){return'<option value="'+esc(u)+'">'+esc(u)+'</option>';}).join('');su.value=gens.indexOf(us)>=0?us:'';us=su.value;}}
  var cat=sel?sel.value:'';
  var base=tout.filter(function(x){return(!pr||norm(x.a.priority).indexOf(norm(pr))>=0)&&(!us||actionCommercial(x.a)===us)&&(!cat||(x.a._from==='internal'?libelle(x.a):x.a.type)===cat)&&correspond(x.a);});
  var n={};ONGLETS.forEach(function(t){n[t[0]]=0;});base.forEach(function(x){ONGLETS.forEach(function(t){if(dansOnglet(x,t[0]))n[t[0]]++;});});
  document.getElementById('tkTabs').innerHTML=ONGLETS.map(function(t){return'<button type="button" role="tab" aria-selected="'+(onglet===t[0])+'" data-tk-tab="'+t[0]+'" class="'+(onglet===t[0]?'on':'')+'">'+t[1]+'<b>'+n[t[0]]+'</b></button>';}).join('');
  var rang={late:0,today:1,soon:2,'':3,ok:4};
  if(colonnes(base,list,rang))return;
  var v=base.filter(function(x){return dansOnglet(x,onglet);}).sort(onglet==='done'?function(p,q){return String(actionMainDate(q.a)).localeCompare(String(actionMainDate(p.a)));}:function(p,q){return rang[p.u]-rang[q.u]||(p.d===null?9999:p.d)-(q.d===null?9999:q.d)||p.im.r-q.im.r;});
  list.innerHTML=v.slice(0,LIM).map(function(x){return carte(x);}).join('')||'<div class="empty">Rien dans cette vue.</div>';
  if(v.length>LIM)list.insertAdjacentHTML('beforeend','<button type="button" id="tkMore">Afficher plus ('+(v.length-LIM)+' restantes)</button>');}
/* une carte de tâche ; col : colonne de la vue en colonnes (carte déplaçable, flèches ◀ ▶) */
function carte(x,col){var a=x.a;enrichir(a);calendarActionMap[a.eventId]=a;var auto=String(a.source||'').indexOf('auto')===0,id=esc(a.eventId);
  var rep=(a.remind!==undefined&&a.remind!==''?'<span class="t5b" title="Rappel programmé">⏰</span>':'')+(a.repeat==='daily'?'<span class="t5b" title="Tâche répétée chaque jour">🔁</span>':'');
  var fl=col?(col!=='todo'?'<button type="button" class="tkMv" data-tk-mv="'+id+'|-1" title="Reculer d’une colonne" aria-label="Reculer d’une colonne">◀</button>':'')+(col!=='done'?'<button type="button" class="tkMv" data-tk-mv="'+id+'|1" title="Avancer d’une colonne" aria-label="Avancer d’une colonne">▶</button>':''):'';
  return'<div class="tkCard '+(x.u?'tk-'+x.u:'')+'"'+(col?' draggable="true" data-tk-card="'+id+'"':'')+'><button type="button" class="tkState" data-tk-cycle="'+id+'" title="État : '+esc(x.s.l)+' (toucher pour changer)" aria-label="État : '+esc(x.s.l)+'">'+x.s.i+'</button>'
    +'<div class="tkBody" data-tk-open="'+id+'"><div class="tkTop"><span title="Importance">'+x.im.i+'</span><span>'+ico(a)+'</span><strong>'+esc(libelle(a))+'</strong><span class="tkClient">· '+esc((a.client&&a.client[fields.name])||'-')+'</span>'+rep+'</div>'
    +(a.objective?'<div class="tkObj">'+esc(a.objective)+'</div>':'')+previewImageHtml(a.photoName,a.photoData)
    +'<div class="tkMeta">'+esc(echeance(a,x.d,x.s))+' · '+esc(x.s.l)+(actionCommercial(a)?' · '+esc(actionCommercial(a)):'')+(auto?' · automatique':'')+(a._from==='internal'&&a._int&&(a._int.createdBy||a._int.addedBy)?' · ajouté par '+esc(a._int.createdBy||a._int.addedBy):'')+'</div></div>'
    +'<div class="tkAct">'+fl+(x.s.k==='done'||x.s.k==='archive'?'':'<button type="button" data-tk-report="'+id+'" title="Reporter de 7 jours">↻ +7 j</button>')+'<button type="button" class="tkSubs" data-tk-subs="'+id+'" title="Sous-tâches" aria-label="Sous-tâches">'+esc(window.__tkSubs?window.__tkSubs.label(a):'☑')+'</button><button type="button" class="tkSubs tkPj" data-tk-files="'+id+'" title="Pièces jointes" aria-label="Pièces jointes">📎'+((window.__tkFiles&&window.__tkFiles.count(a))?' '+window.__tkFiles.count(a):'')+'</button><button type="button" class="tkDel" data-tk-del="'+id+'" title="Supprimer" aria-label="Supprimer la tâche">🗑</button></div></div>';}
/* vue en colonnes (À faire / En cours / Terminé), repris du CRM de l'associé (V4.6.7.T4b) */
function colonnes(base,list,rang){var on=vue()==='kanban',bar=document.getElementById('tkBar'),btn=document.getElementById('tkView');
  list.classList.toggle('tkKan',on);if(bar)bar.classList.toggle('tkKanOn',on);if(btn)btn.textContent=on?'☰ Liste':'▦ Colonnes';if(!on)return false;
  var by={todo:[],doing:[],done:[]};base.forEach(function(x){var k=x.s.k==='report'?'todo':x.s.k;if(by[k])by[k].push(x);});
  ['todo','doing'].forEach(function(k){by[k].sort(function(p,q){return rang[p.u]-rang[q.u]||(p.d===null?9999:p.d)-(q.d===null?9999:q.d)||p.im.r-q.im.r;});});
  by.done.sort(function(p,q){return String(q.a.doneAt||actionMainDate(q.a)||'').localeCompare(String(p.a.doneAt||actionMainDate(p.a)||''));});
  var cols=[['todo','⬜ À faire'],['doing','🔄 En cours'],['done','✅ Terminé']];
  list.innerHTML=cols.map(function(c){var arr=by[c[0]],cap=c[0]==='done'?LIMF:60,vus=arr.slice(0,cap);return'<section class="tkCol" data-col="'+c[0]+'"><header><span>'+c[1]+'</span><b>'+arr.length+'</b></header><div class="tkColBody">'+(vus.map(function(x){return carte(x,c[0]);}).join('')||'<div class="empty">Rien ici.</div>')+(arr.length>cap?'<button type="button" class="tkMore2" data-tk-more2="'+c[0]+'">Afficher plus ('+(arr.length-cap)+')</button>':'')+'</div></section>';}).join('');
  return true;}
var signature='';
function rafraichir(force){signature=JSON.stringify(charger());if(force||ecranVisible())dessiner();}
window.renderTaskReminders=dessiner;
window.__tk={st:etat,imp:imp,dl:echeance,patch:modifier};
/* Données Firebase reçues : redessiner si les tâches internes ont changé (autre appareil). */
window.addEventListener('message',function(ev){if(!(ev&&ev.data&&ev.data.type==='gtm-mgt-data-updated'))return;
  setTimeout(function(){var s=JSON.stringify(charger());if(s!==signature){signature=s;if(ecranVisible())dessiner();}},0);});

/* ---------- Détail d'une tâche : icônes, bouton Terminer ---------- */
var detailOrigine=window.openTaskDetail;
if(typeof detailOrigine==='function')window.openTaskDetail=function(a){var r=detailOrigine.apply(this,arguments);
  try{if(!a)return r;var body=document.getElementById('taskDetailBody'),first=body&&body.firstElementChild;
    if(first&&!first.querySelector('.tkDetIcons')){var s=etat(a),im=imp(a),d=actionDays(a),bar=document.createElement('div');bar.className='tkDetIcons';
      bar.innerHTML='<span>'+im.i+' Importance '+['haute','moyenne','faible'][im.r]+'</span><span>'+s.i+' '+esc(s.l)+'</span><span>'+esc(echeance(a,d,s))+'</span>';
      first.insertBefore(bar,first.children[1]||null);}
    var eb=document.getElementById('taskDetailEditBtn');if(eb&&eb.parentNode)eb.parentNode.classList.add('tkDetActs');
    var db=document.getElementById('taskDetailDoneBtn');
    if(db){var kk=etat(a).k;db.style.display=(kk==='done'||kk==='archive')?'none':'';
      db.onclick=function(){document.getElementById('taskDetailModal').hidden=true;calendarActionMap[a.eventId]=a;modifier(a.eventId,{status:'Termine'});};}
  }catch(e){}
  return r;};

/* ---------- Calendrier ---------- */
var apaOrigine=window.allPlanningActions,src=null,res=null,resCal=null;
function lc(v){return String(v||'').toLowerCase().trim();}
function cid(a){return String(a.client&&a.client[fields.id]);}
function rappelVisite(a){return a._from==='generated'&&lc(a.type)==='visite'&&/visite periodique automatique|rappel visite/.test(lc(a.objective));}
/* Actions automatiques : doublons d'une action déjà saisie à la main masqués, « suivi fournisseur » automatique retiré,
   actions automatiques supprimées par l'utilisateur masquées ; dans le calendrier, les rappels de visite vont dans « Visites à planifier ». */
if(typeof apaOrigine==='function')window.allPlanningActions=function(){var r=apaOrigine.apply(this,arguments);
  if(r!==src||!res){var autoCles={},aAuto={},sup={},i,a;
    for(i=0;i<r.length;i++){a=r[i];if(a.source==='auto'){var c=cid(a);aAuto[c]=1;autoCles[c+'|'+lc(a.type)+'|'+lc(a.objective)]=1;}}
    for(i=0;i<r.length;i++){a=r[i];if(a.source!=='auto'&&aAuto[cid(a)])autoCles[cid(a)+'|'+lc(a.type)+'|'+lc(a.objective)]=2;}
    var out=[];for(i=0;i<r.length;i++){a=r[i];var k=cid(a),s=a.client&&a.client.SuppressedActions;
      if(s&&s.length){var s2=sup[k];if(!s2){s2=sup[k]={};s.forEach(function(x){s2[String(x)]=1;});}if(s2[String(a.eventId)])continue;}
      if(a.source==='auto'){if(lc(a.type)==='suivi fournisseur')continue;if(autoCles[k+'|'+lc(a.type)+'|'+lc(a.objective)]===2)continue;}
      out.push(a);}
    src=r;res=out;resCal=null;}
  if(window.__p7cal&&!window.__p7showV){if(!resCal)resCal=res.filter(function(a){return !rappelVisite(a);});return resCal;}
  return res;};
/* Modifier une action automatique la remplace : l'automatique d'origine n'est plus proposée. */
var svOrigine=window.saveEventWithPhoto;
if(typeof svOrigine==='function')window.saveEventWithPhoto=async function(){var cur=currentEventEdit?{src:currentEventEdit.source,eid:currentEventEdit.eventId,cid:currentEventEdit.clientId}:null;var r=await svOrigine.apply(this,arguments);
  try{if(cur&&cur.src&&cur.src!=='manuel'&&cur.eid&&currentEventEdit===null){var c=CLIENTS.find(function(x){return String(x[fields.id])===String(cur.cid);});if(c)await addSuppressedAction(c,cur.eid);}}catch(e){}return r;};
/* Suppression d'événements issus de l'historique ou d'anciennes saisies sans identifiant. */
var dcaOrigine=window.deleteCalendarAction;
if(typeof dcaOrigine==='function')window.deleteCalendarAction=async function(a,sans){try{if(a&&a.client){var c=CLIENTS.find(function(x){return String(x[fields.id])===String(a.client[fields.id]);});if(c){
  if(a._from==='history'){if(!sans&&!confirm('Supprimer cet événement du calendrier ?'))return;await addSuppressedAction(c,a.eventId);render();toast('Événement retiré du calendrier.');try{hideCalendarContext();}catch(e){}return;}
  if(a._from==='planning'&&String(a.eventId).indexOf('manual-')===0){var p=planningPatchFor(c),i=p.list.findIndex(function(x){return x&&!x.id&&String(x.date||'')===String(a.date||'')&&String(x.type||'visite')===String(a.type||'')&&String(x.objective||'')===String(a.objective||'');});
    if(i>=0){if(!sans&&!confirm('Supprimer cet événement du calendrier ?'))return;p.list.splice(i,1);await commitPlanning(c,p.patch,p.list,[]);try{hideCalendarContext();}catch(e){}return;}}}}}catch(e){console.error(e);}
  return dcaOrigine.apply(this,arguments);};
var TERRAIN=/visite|sav|install|livraison|depann|formation|demonstration|intervention|deplacement|tournee|salon|mission/;
function groupe(a){return TERRAIN.test(norm(a.type||''))?'terrain':'bureau';}
function joli(t){t=String(t||'Action').replace(/_/g,' ').toLowerCase();if(t==='sav')return 'SAV';return t.charAt(0).toUpperCase()+t.slice(1);}
function minutes(v){var m=/^(\d{1,2}):(\d{2})/.exec(String(v||'').trim());return m?(+m[1])*60+(+m[2]):null;}
/* Vues jour / semaine : chaque action placée à son heure, sur la durée prévue ; actions simultanées côte à côte. */
function placerHeures(){try{var el=document.getElementById('planningCalendar');if(!el)return;var jour=el.querySelector('.phase6DayTimeline'),sem=el.querySelector('.phase6WeekHours'),root=jour||sem;if(!root||root.dataset.p7t==='1')return;
  var rangs=root.querySelectorAll(jour?'.phase6Hour':'.phase6HourRow');if(!rangs.length)return;var H=rangs[0].offsetHeight||(jour?60:46),nJ=jour?1:7,gauche=jour?55:48,ev=[];
  rangs.forEach(function(row){row.querySelectorAll('.phase6Event[data-event-id]').forEach(function(b){var a=calendarActionMap[b.dataset.eventId];if(!a)return;var s=minutes(a.startTime||a.start_time||a.time||a.heure||a.heureDebut||a.debut),e=minutes(a.endTime||a.end_time||a.heureFin||a.fin);if(s===null)return;var di=0;if(sem){var cell=b.closest('.phase6HourCell');di=Math.max(0,[].filter.call(row.children,function(x){return x.classList.contains('phase6HourCell');}).indexOf(cell));}ev.push({b:b,s:s,e:(e!==null&&e>s)?e:s+30,d:di});});});
  if(!root.getBoundingClientRect().width||!rangs[0].offsetHeight){if(!placerAttente&&placerEssais<30){placerAttente=true;placerEssais++;requestAnimationFrame(function(){placerAttente=false;placerHeures();});}return;}placerEssais=0; /* pas encore affiché : on mesure à l'image suivante */
  root.dataset.p7t='1';if(!ev.length)return;root.style.position='relative';
  var rr=root.getBoundingClientRect(),cols=[];
  if(sem){[].forEach.call(rangs[0].children,function(x){if(x.classList.contains('phase6HourCell')){var q=x.getBoundingClientRect();cols.push({g:q.left-rr.left,l:q.width});}});}
  else{var c0=rangs[0].lastElementChild,q0=c0&&c0!==rangs[0].firstElementChild?c0.getBoundingClientRect():null;cols.push(q0?{g:q0.left-rr.left,l:q0.width}:{g:gauche,l:rr.width-gauche});}
  if(sem&&cols.length<7){var lc=(rr.width-gauche)/7;cols=[];for(var ci=0;ci<7;ci++)cols.push({g:gauche+ci*lc,l:lc});}
  var couche=document.createElement('div');couche.className='p7Layer';couche.style.cssText='position:absolute;top:0;bottom:0;left:0;right:0;pointer-events:none';root.appendChild(couche);
  var parJour={};ev.forEach(function(x){(parJour[x.d]=parJour[x.d]||[]).push(x);});
  var plus=[];Object.keys(parJour).forEach(function(k){var l=parJour[k].sort(function(p,q){return p.s-q.s||p.e-q.e;}),gr=[],fin=0,voies=[];
    function clore(){if(!gr.length)return;if(sem&&voies.length>2){var cach=0;gr.forEach(function(x){x.n=2;if(x.l>=2){x.cache=1;cach++;}});plus.push({d:gr[0].d,s:Math.min.apply(null,gr.map(function(x){return x.s;})),k:cach});}else gr.forEach(function(x){x.n=voies.length||1;});}
    l.forEach(function(x){if(x.s>=fin){clore();gr=[];voies=[];}var v=0;while(v<voies.length&&voies[v]>x.s)v++;voies[v]=x.e;x.l=v;gr.push(x);fin=Math.max(fin,x.e);});clore();});
  ev.forEach(function(x){if(x.cache){x.b.style.display='none';couche.appendChild(x.b);return;}var haut=(Math.max(x.s,480)-480)/60*H,bas=(Math.min(x.e,1440)-480)/60*H;if(bas<=haut)return;var h=Math.max(bas-haut-1,18),col=cols[Math.min(x.d,cols.length-1)],w=col.l/x.n,b=x.b;b.classList.add('p7Block');if(h<34)b.classList.add('p7Short');b.style.cssText='position:absolute;top:'+haut+'px;height:'+h+'px;left:'+(col.g+x.l*w+1)+'px;width:'+Math.max(w-2,8)+'px';couche.appendChild(b);});
  plus.forEach(function(c){var ch=document.createElement('button');ch.type='button';ch.className='p7More';ch.textContent='+'+c.k;ch.title='Voir toutes les actions de ce jour';var cc=cols[Math.min(c.d,cols.length-1)];ch.style.cssText='position:absolute;top:'+((Math.max(c.s,480)-480)/60*H)+'px;left:'+(cc.g+cc.l-22)+'px;pointer-events:auto';ch.onclick=function(e){e.stopPropagation();var hs=document.querySelectorAll('#planningCalendar .phase6WeekDay');if(hs[c.d])hs[c.d].click();};couche.appendChild(ch);});
}catch(e){}}
var placerAttente=false,placerEssais=0;
/* À l'ouverture du calendrier : placement des actions une fois l'écran affiché */
(function(){var o=window.openModule;if(typeof o!=='function')return;window.openModule=function(id){var r=o.apply(this,arguments);if(id==='calendar'){placerEssais=0;requestAnimationFrame(function(){placerHeures();});}return r;};for(var k in o){try{window.openModule[k]=o[k];}catch(e){}}})();
/* Écran tourné / fenêtre redimensionnée : on replace les actions sur les colonnes réelles */
var tRedim=0;window.addEventListener('resize',function(){clearTimeout(tRedim);tRedim=setTimeout(function(){var el=document.getElementById('planningCalendar');if(el&&el.querySelector('[data-p7t="1"] .p7Layer')&&el.getClientRects().length){try{renderCalendar();}catch(e){}}},250);});
var rafCal=false;
function decorer(){rafCal=false;try{document.querySelectorAll('#planningCalendar .phase6Event:not([data-p7])').forEach(function(el){var a=calendarActionMap[el.dataset.eventId];if(!a)return;el.dataset.p7='1';var g=groupe(a);el.classList.add('p7-'+g);var tx=el.querySelector('.phase6EventText');if(tx)tx.insertAdjacentHTML('afterbegin','<b class="p7Type"><span class="p7Ico">'+(g==='terrain'?'🚗':'🖥️')+'</span><span class="p7Tx"> '+esc(joli(a.type))+'</span></b><span class="p7Sep"> · </span>');});}catch(e){}
  placerHeures();envelopperCalendrier();legende();compterVisites();}
function legende(){var el=document.getElementById('planningCalendar');if(!el)return;var lg=document.getElementById('p7Legend');
  if(!lg){lg=document.createElement('div');lg.id='p7Legend';lg.innerHTML='<span class="p7L terr">🚗 Déplacements</span><span class="p7L bur">🖥️ Bureau</span><button type="button" id="p7VisBtn">🔔 Visites à planifier</button>';el.parentNode.insertBefore(lg,el);document.getElementById('p7VisBtn').onclick=ouvrirVisites;}}
function listeVisites(){var t=(typeof allPlanningActions==='function'?allPlanningActions():[]).filter(rappelVisite);return t.sort(function(p,q){return String(actionMainDate(p)).localeCompare(String(actionMainDate(q)));});}
var dernierCompte=0;
function compterVisites(force){var b=document.getElementById('p7VisBtn');if(!b)return;if(!force&&Date.now()-dernierCompte<2000)return;dernierCompte=Date.now();try{b.textContent='🔔 Visites à planifier ('+listeVisites().length+')';}catch(e){}}
function fermerVisites(){var m=document.getElementById('p7VisSheet');if(m&&!m.hidden)fermerFeuille(m);else if(m)m.remove();}
function ouvrirVisites(){fermerVisites();var L=listeVisites(),m=document.createElement('div');m.id='p7VisSheet';
  m.innerHTML='<div class="p7Box" role="dialog" aria-modal="true" aria-label="Visites à planifier"><div class="p7Head"><strong>Visites à planifier ('+L.length+')</strong><button type="button" data-x="1">Fermer</button></div><div class="p7Sub">Clients à revoir, du plus en retard au moins en retard. Ces rappels automatiques ne chargent plus le calendrier.</div><label class="p7Chk"><input type="checkbox" id="p7ShowV"'+(window.__p7showV?' checked':'')+'> Afficher aussi ces rappels dans le calendrier</label><div class="p7List">'
  +L.slice(0,80).map(function(a,i){var d=actionDays(a);return'<div class="p7Row"><div><b>'+esc((a.client&&a.client[fields.name])||'-')+'</b><div class="p7Meta">'+(d===null?'Sans date':d<0?'En retard de '+(-d)+' j':d===0?'Aujourd’hui':'Dans '+d+' j')+' · échéance '+esc(dateFr(actionMainDate(a)))+(/rappel visite/.test(lc(a.objective))?' · offre sans réponse':' · visite périodique')+'</div></div><div class="p7Btns"><button type="button" data-plan="'+i+'">📅 Planifier</button><button type="button" data-hide="'+i+'" title="Ne plus rappeler" aria-label="Ne plus rappeler">✖</button></div></div>';}).join('')
  +(L.length>80?'<div class="p7Meta">+ '+(L.length-80)+' autres (planifiez ou masquez les premiers pour voir la suite)</div>':'')+(L.length?'':'<div class="p7Meta">Aucune visite à planifier.</div>')+'</div></div>';
  ouvrirFeuille(m);
  m.onclick=async function(e){var t=e.target;if(t===m||t.closest('[data-x]')){fermerVisites();return;}
    if(t.id==='p7ShowV'){window.__p7showV=t.checked;try{renderCalendar();}catch(x){}compterVisites(true);return;}
    var pl=t.closest('[data-plan]'),hd=t.closest('[data-hide]');
    if(pl){var a=L[+pl.dataset.plan];fermerVisites();if(a)openEventEditor(a);}
    else if(hd){var a2=L[+hd.dataset.hide];if(!a2)return;if(!droit('edit'))return;if(!confirm('Ne plus rappeler cette visite automatique pour ce client ?'))return;var c=CLIENTS.find(function(x){return String(x[fields.id])===String(a2.client[fields.id]);});if(c){hd.disabled=true;await addSuppressedAction(c,a2.eventId);}ouvrirVisites();compterVisites(true);}};}
function envelopperCalendrier(){var f=window.renderCalendar;if(typeof f==='function'&&!f.__p7){var w=function(){window.__p7cal=1;try{return f.apply(this,arguments);}finally{window.__p7cal=0;}};w.__p7=1;window.renderCalendar=w;}}
envelopperCalendrier();
/* Sur téléphone : un appui court sur une action du calendrier ouvre directement son détail. */
try{var tp=null;document.addEventListener('touchstart',function(e){var el=e.target&&e.target.closest?e.target.closest('#planningCalendar .phase6Event[data-event-id]'):null;if(!el||!e.touches||e.touches.length!==1){tp=null;return;}var t0=e.touches[0];tp={id:el.dataset.eventId,x:t0.clientX,y:t0.clientY,t:Date.now()};var moi=tp;
  el.addEventListener('touchend',function(ev){try{var c=ev.changedTouches&&ev.changedTouches[0];if(!c||tp!==moi)return;if(Math.abs(c.clientX-moi.x)<12&&Math.abs(c.clientY-moi.y)<12&&Date.now()-moi.t<700){var a=calendarActionMap[moi.id];if(a){if(ev.cancelable)ev.preventDefault();openTaskDetail(a);}}}catch(x){}},{once:true});},{capture:true,passive:true});}catch(e){}

/* ---------- Démarrage ---------- */
function init(){
  preparer();
  var cal=document.getElementById('planningCalendar');
  if(cal){new MutationObserver(function(){if(!rafCal){rafCal=true;requestAnimationFrame(decorer);}}).observe(cal,{childList:true,subtree:true});decorer();}
  /* Photo : appareil photo OU galerie (le téléphone propose les deux). */
  ['eventPhotoInput','quickNotePhotoInput'].forEach(function(id){var inp=document.getElementById(id);if(inp){inp.removeAttribute('capture');inp.setAttribute('accept','image/*');}});
  var lab=document.getElementById('eventPhotoInput');lab=lab&&lab.parentNode;if(lab&&lab.firstChild&&lab.firstChild.nodeType===3)lab.firstChild.nodeValue='Photo (appareil ou galerie) ';
  /* Nouveaux types d'action : mailing, présentation. */
  var s=document.getElementById('eventTypeInput');if(s)['mailing','presentation'].forEach(function(x){if(![].some.call(s.options,function(o){return o.value===x;}))s.add(new Option(x==='presentation'?'présentation':x,x));});
  try{['mailing','presentation'].forEach(function(x){if(actionTypeOptions.indexOf(x)<0)actionTypeOptions.push(x);});}catch(e){}
  signature=JSON.stringify(charger());
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
window.addEventListener('load',envelopperCalendrier);
})();
