/* ===== Droits par profil (comptes GTM Groupe) =====
   Repris du mécanisme de la nouvelle version (sans Supabase) : chaque écran et chaque action
   (consulter, créer, modifier, supprimer, exporter) dépend du profil du compte GTM connecté.
   - Droits par défaut tirés du profil GTM (Technico-commercial et Administrateur système : tout ;
     Secrétaire : facturation, offres, suivi ; Direction : consultation) ;
   - l'administrateur des comptes peut ajuster ces droits dans Paramètres → Droits par profil
     (enregistré dans Firebase, clé mgt_crm_droits, appliqué sur tous les appareils). */
(function(){
'use strict';
var CLE='mgt_crm_droits';
var MODS=[['dashboard','Accueil'],['clients','Clients'],['machines','Parc machines'],['calendar','Calendrier'],['communication','Tâches, visites, notes'],['commercial','Commercial'],['offres','Offres'],['projetos','Projets'],['billing','Facturation & lettrage'],['sav','SAV'],['stock','Listing'],['commandes','Commandes fournisseurs'],['commandes-prix','Prix d’achat (commandes fournisseurs)'],['settings','Paramètres']];
var ACTS=[['view','Consulter'],['create','Créer'],['edit','Modifier'],['delete','Supprimer'],['export','Exporter']];
var COURT={view:'Voir',create:'Créer',edit:'Modif.',delete:'Suppr.',export:'Export'};
var NOM_MOD={};MODS.forEach(function(m){NOM_MOD[m[0]]=m[1];});
var VERBE={view:'consulter',create:'créer',edit:'modifier',delete:'supprimer',export:'exporter'};
/* écran du CRM → module des droits */
var ECRAN={dashboard:'dashboard','global-search':'dashboard',clients:'clients',machines:'machines',calendar:'calendar',planning:'calendar',annual:'calendar',visits:'communication',appointments:'communication',tasks:'communication',communication:'communication',commercial:'commercial',offres:'offres',projetos:'projetos',billing:'billing',sav:'sav',stock:'stock',settings:'settings'};
var PROFILS_REGLABLES=[['secretaire_mgt','Secrétaire MGT'],['technico_mgt','Technico-commercial MGT'],['direction','Direction'],['sysadmin','Administrateur système']];
function grille(fn){var o={};MODS.forEach(function(m){o[m[0]]={};ACTS.forEach(function(a){o[m[0]][a[0]]=!!fn(m[0],a[0]);});});return o;}
var TOUT=function(){return grille(function(){return true;});};
var LECTURE=function(){return grille(function(m,a){return a==='view'||a==='export';});};
/* Secrétaire MGT (validé le 01/11/2026) : factures, offres et planning en lecture et écriture ; clients en consultation (pour lier au client) ; rien d'autre.
   Parc machines et SAV / interventions : accès complet (validé le 12/11/2026). */
var SECRETAIRE=function(){var plein={offres:1,billing:1,calendar:1,machines:1,sav:1};
  /* Listing (catalogue, prix d'achat compris) : consultation, pour ajouter des articles aux offres et factures (08/11/2026) */
  return grille(function(m,a){if(plein[m])return true;if(m==='clients'||m==='dashboard'||m==='stock')return a==='view';return false;});};
/* Direction : consultation (comme les règles Firebase) ; Administrateur système : accès complet (il assure la maintenance, les règles Firebase l'autorisent). */
var DEFAUT={technico_mgt:TOUT,secretaire_mgt:SECRETAIRE,direction:LECTURE,sysadmin:TOUT};
function hote(){try{var h=window.parent;return(h&&h!==window&&typeof h.getJSON==='function')?h:null;}catch(e){return null;}}
function compte(){try{var h=window.parent;return(h&&h!==window&&typeof h.gtmCompteCourant==='function')?h.gtmCompteCourant():null;}catch(e){return null;}}
function reglages(){var h=hote(),v=null;try{v=h&&h.getJSON(CLE,null);}catch(e){}return(v&&typeof v==='object'&&v.profils&&typeof v.profils==='object')?v:{profils:{}};}
function fusion(base,sur){if(!sur||typeof sur!=='object')return base;MODS.forEach(function(m){var s=sur[m[0]];if(!s||typeof s!=='object')return;ACTS.forEach(function(a){if(typeof s[a[0]]==='boolean')base[m[0]][a[0]]=s[a[0]];});});return base;}
function droitsParDefaut(p){return DEFAUT[p]?DEFAUT[p]():null;}
/* Droits du compte connecté (null = pas de compte GTM : page ouverte seule, aucune restriction) */
function calculer(c){
  if(!c)return null;
  var p=c.profil||'',d;
  if(DEFAUT[p])d=DEFAUT[p](); /* droits fixés par le rôle du compte (plus de réglage séparé dans le CRM) */
  else if(p)d=LECTURE();
  else d=(c.role==='viewer')?LECTURE():TOUT();
  d.dashboard.view=true; /* l'accueil reste toujours accessible */
  if(c.gereComptes){d.settings.view=true;d.settings.edit=true;} /* l'administrateur des comptes garde toujours l'accès aux réglages */
  return d;}
/* compte connecté pour les modules de l'associé : is_admin (valider un document fournisseur…) = Technico-commercial MGT ou Administrateur système */
function utilisateur(c,p){return c?{nom:c.nom||c.username||'',profil:c.profil||'',role:c.role||'',permissions:p,user_id:c.uid||c.username||null,is_admin:c.profil==='technico_mgt'||c.profil==='sysadmin',is_super:c.profil==='sysadmin'}:null;}
function profilNom(c){if(!c)return'';var l={direction:'Direction',sysadmin:'Administrateur système',secretaire_mgt:'Secrétaire MGT',technico_mgt:'Technico-commercial MGT'};return l[c.profil]||(c.profil?c.profil:(c.role==='viewer'?'Consultation':'Accès complet'));}
var C=compte(),P=calculer(C);
window.CRM_USER=utilisateur(C,P);
function can(mod,act){if(!P)return true;var m=P[mod];if(!m)return true;return !!m[act||'view'];}
window.CRM_CAN=can;
var dernierAvis=0;
function refuser(mod,act){var t=Date.now();if(t-dernierAvis<1200)return;dernierAvis=t;
  var msg=act==='view'?'Accès non autorisé pour votre profil : « '+(NOM_MOD[mod]||mod)+' ».':'Droit insuffisant : vous ne pouvez pas '+(VERBE[act]||act)+' dans « '+(NOM_MOD[mod]||mod)+' ».';
  try{toast(msg);}catch(e){}}
var API=window.MGT_DROITS={can:can,refuser:refuser,modules:MODS,actions:ACTS};

/* 1) Navigation : un écran non autorisé ramène à l'accueil */
var ouvrirOrigine=window.openModule;
if(typeof ouvrirOrigine==='function'){window.openModule=function(id){var m=ECRAN[id];if(m&&!can(m,'view')){refuser(m,'view');if(id!=='dashboard')return ouvrirOrigine.call(this,'dashboard');return;}return ouvrirOrigine.apply(this,arguments);};}

/* 2) Fonctions d'action (appelées par les boutons, menus, raccourcis) */
var GARDES={saveEdit:['clients','edit'],deleteClient:['clients','delete'],deleteClientSoft:['clients','delete'],permanentDelete:['clients','delete'],restoreClient:['clients','edit'],
  exportExcel:['clients','export'],
  saveEventFromModal:['calendar','edit'],saveEventWithPhoto:['calendar','edit'],deleteEventFromModal:['calendar','delete'],deleteCalendarAction:['calendar','delete'],
  updateReminderTask:['communication','edit'],saveQuickNote:['communication','edit'],saveQuickNoteWithPhoto:['communication','edit'],deleteQuickNote:['communication','delete'],
  importOfferPdf:['offres','create'],saveOffreEdit:['offres','edit'],
  saveProjet:['projetos','edit'],deleteProjet:['projetos','delete'],exportProjetAudit:['projetos','export'],
  exportBackup:['settings','export'],exportFullBackup:['settings','export'],restoreFromBackupFile:['settings','edit'],openRestoreBackupPicker:['settings','edit']};
Object.keys(GARDES).forEach(function(nom){var f=window[nom];if(typeof f!=='function'||f.__mgtDroit)return;var g=GARDES[nom];
  var w=function(){if(!can(g[0],g[1])){refuser(g[0],g[1]);return Promise.resolve(null);}return f.apply(this,arguments);};w.__mgtDroit=1;window[nom]=w;});

/* 3) Boutons : masqués si l'action n'est pas permise, et bloqués au clic (filet de sécurité) */
var BOUTONS={
  '#addClientBtn':['clients','create'],'#clientListAddBtn':['clients','create'],'#mainImportBtn':['clients','create'],
  '#editBtn':['clients','edit'],'button#saveEdit':['clients','edit'],'#addContactRow':['clients','edit'],'#addMachineRow':['clients','edit'],'#addOfferRow':['clients','edit'],'#addPlanningRow':['clients','edit'],'#addVisitRow':['clients','edit'],
  '#deleteBtn':['clients','delete'],'#diagPermanentDeleteBtn':['clients','delete'],
  '#exportBtn':['clients','export'],'#exportAllBtn':['clients','export'],'#mainExportBtn':['clients','export'],
  '#eventSaveBtn':['calendar','edit'],'#calendarCtxEdit':['calendar','edit'],'#phase6AddAction':['calendar','create'],'#eventDeleteBtn':['calendar','delete'],'#calendarCtxDelete':['calendar','delete'],
  '#taskDetailEditBtn':['communication','edit'],'#taskDetailDoneBtn':['communication','edit'],'#quickNoteSaveBtn':['communication','edit'],'#globalNoteSave':['communication','create'],'[data-task-report]':['communication','edit'],'[data-task-done]':['communication','edit'],
  '#quickNoteNewBtn':['communication','create'],'#taskDetailDeleteBtn':['communication','delete'],'#quickNoteDeleteBtn':['communication','delete'],
  '#tkAdd':['communication','create'],'[data-tk-report]':['communication','edit'],'[data-tk-del]':['communication','delete'],
  '#offresAddBtn':['offres','create'],'#offreNewSaveBtn':['offres','create'],'[data-offer-pdf]':['offres','create'],'#offreEditSaveBtn':['offres','edit'],'[data-offre-edit]':['offres','edit'],'[data-mgt-offre-del]':['offres','delete'],'#mgtOffreCleanBtn':['offres','delete'],
  '#projetSaveBtn':['projetos','edit'],'#projetDeleteBtn':['projetos','delete'],'#projetAuditExportBtn':['projetos','export'],
  '#billingAddBtn':['billing','create'],'[data-mgt-inv-del]':['billing','delete'],'#mgtBillDelBtn':['billing','delete'],'#mgtBillCleanBtn':['billing','delete'],
  '#backupExportBtn':['settings','export'],'#backupFullBtn':['settings','export'],'#backupFullBtn2':['settings','export'],'#backupImportBtn':['settings','edit'],'#mainRestoreBackupBtn':['settings','edit']};
var SEL=Object.keys(BOUTONS);
function appliquer(){var css='';API.caches=[];
  if(P){var caches=[];
    Object.keys(ECRAN).forEach(function(id){if(!can(ECRAN[id],'view'))caches.push('.sidebar [data-module="'+id+'"]','[data-home-module="'+id+'"]','[data-mgt-bn="'+id+'"]','[data-nav-ecran="'+id+'"]','[data-comm-module="'+id+'"]');});
    SEL.forEach(function(s){var d=BOUTONS[s];if(!can(d[0],d[1]))caches.push(s);});
    /* spécificité renforcée (:not(#…)) pour l'emporter sur les styles d'affichage existants */
    if(caches.length)css=caches.map(function(x){return x+':not(#_dr1):not(#_dr2):not(#_dr3)';}).join(',')+'{display:none!important}';
    /* style « display … !important » écrit directement sur l'élément : mis de côté tant que l'action est interdite */
    if(caches.length)try{document.querySelectorAll(caches.join(',')).forEach(function(el){if(el.style.getPropertyPriority('display')==='important'){el.dataset.drDisp=el.style.getPropertyValue('display');el.style.removeProperty('display');}});}catch(e){}
    API.caches=caches;}
  try{document.querySelectorAll('[data-dr-disp]').forEach(function(el){var c=API.caches||[];if(!c.length||!el.matches(c.join(','))){el.style.setProperty('display',el.dataset.drDisp,'important');delete el.dataset.drDisp;}});}catch(e){}
  var st=document.getElementById('mgt-droits-style');if(st&&st.textContent!==css)st.textContent=css;
  marquerLectureSeule();}
document.addEventListener('click',function(e){if(!P||!e.target||!e.target.closest)return;
  for(var i=0;i<SEL.length;i++){var el=e.target.closest(SEL[i]);if(el){var d=BOUTONS[SEL[i]];if(!can(d[0],d[1])){e.preventDefault();e.stopImmediatePropagation();refuser(d[0],d[1]);}return;}}},true);
/* Factures : créer / modifier selon les droits (avant tout autre traitement du formulaire) */
window.addEventListener('submit',function(e){var f=e.target;if(!P||!f||f.id!=='billingForm')return;var act=f.dataset&&f.dataset.invoice?'edit':'create';
  if(!can('billing',act)){e.preventDefault();e.stopImmediatePropagation();refuser('billing',act);}},true);
/* Écran ouvert devenu interdit (droits modifiés par l'administrateur) : retour à l'accueil */
function verifierEcran(){try{var cur=(typeof CURRENT_MODULE!=='undefined')?CURRENT_MODULE:null,m=cur&&ECRAN[cur];if(m&&!can(m,'view')&&typeof window.openModule==='function')window.openModule('dashboard');}catch(e){}}
function marquerLectureSeule(){var ro=!!P&&!MODS.some(function(m){return can(m[0],'create')||can(m[0],'edit');});document.documentElement.classList.toggle('mgt-lecture-seule',ro);}
function recalculer(){var c=compte(),p=calculer(c),avant=JSON.stringify(P);C=c;P=p;window.CRM_USER=utilisateur(c,p);
  if(JSON.stringify(P)!==avant){appliquer();verifierEcran();dessinerSection();}}
window.addEventListener('message',function(ev){if(ev&&ev.data&&ev.data.type==='gtm-mgt-data-updated')setTimeout(recalculer,0);});
API.appliquer=appliquer;API.recalculer=recalculer;

/* 4) Paramètres → Droits par profil */
var vueProfil='secretaire_mgt',brouillon=null;
function peutRegler(){return !!(C&&C.gereComptes);}
function verrou(m,a){return(m==='dashboard'&&a==='view')||(C&&C.profil===vueProfil&&m==='settings'&&(a==='view'||a==='edit'));}
function lignesTableau(d,modifiable){return MODS.map(function(m){return'<tr><td>'+esc(m[1])+'</td>'+ACTS.map(function(a){var on=d[m[0]][a[0]]||(modifiable&&verrou(m[0],a[0])),bloque=!modifiable||verrou(m[0],a[0]);return'<td><input type="checkbox" data-dr-m="'+m[0]+'" data-dr-a="'+a[0]+'"'+(on?' checked':'')+(bloque?' disabled':'')+' aria-label="'+esc(m[1]+' : '+a[1])+'"></td>';}).join('')+'</tr>';}).join('');}
function tableau(d,modifiable){return'<div class="drTableau"><table><thead><tr><th>Écran</th>'+ACTS.map(function(a){return'<th title="'+a[1]+'"><span class="drLong">'+a[1]+'</span><span class="drCourt">'+COURT[a[0]]+'</span></th>';}).join('')+'</tr></thead><tbody>'+lignesTableau(d,modifiable)+'</tbody></table></div>';}
function dessinerSection(){var ancien=document.getElementById('mgtDroitsSection');if(ancien)ancien.remove();return;var hoteSec=document.getElementById('settingsModule');if(!hoteSec)return;var sec=document.getElementById('mgtDroitsSection');
  if(!sec){sec=document.createElement('div');sec.id='mgtDroitsSection';sec.className='settingsSection';hoteSec.appendChild(sec);brancher(sec);}
  var html='<div class="settingsSectionHead"><strong>Droits par profil</strong><span>Ce que chaque compte peut consulter et modifier dans le CRM</span></div><div class="drCorps">';
  if(!C){html+='<div class="drNote">Les droits s’appliquent aux comptes GTM Groupe (page ouverte en dehors de GTM Groupe : aucun contrôle).</div></div>';sec.innerHTML=html;return;}
  html+='<div class="drMoi">Compte connecté : <b>'+esc(C.nom||C.username||'')+'</b> · profil <b>'+esc(profilNom(C))+'</b></div>';
  if(peutRegler()){
    if(!brouillon)brouillon=fusion(droitsParDefaut(vueProfil),reglages().profils[vueProfil]);
    html+='<div class="drOnglets" role="tablist">'+PROFILS_REGLABLES.map(function(p){return'<button type="button" role="tab" data-dr-profil="'+p[0]+'" class="'+(p[0]===vueProfil?'on':'')+'" aria-selected="'+(p[0]===vueProfil)+'">'+esc(p[1])+'</button>';}).join('')+'</div>'
      +tableau(brouillon,true)
      +'<div class="drActions"><button type="button" class="ok" id="drSave">Enregistrer les droits</button><button type="button" id="drDefaut">Rétablir les droits par défaut</button></div>'
      +'<div class="drEtat" id="drEtat"></div>'
      +'<div class="drNote">Comptes sans profil : accès complet, sauf les comptes en consultation. Vos propres accès aux Paramètres restent toujours actifs.</div>';
  }else{
    html+=tableau(P,false)+'<div class="drNote">Seul l’administrateur des comptes peut modifier ces droits.</div>';}
  sec.innerHTML=html+'</div>';}
function brancher(sec){
  sec.addEventListener('click',async function(e){var t=e.target;
    var ong=t.closest('[data-dr-profil]');if(ong){vueProfil=ong.dataset.drProfil;brouillon=null;dessinerSection();return;}
    if(t.closest('#drDefaut')){brouillon=droitsParDefaut(vueProfil);dessinerSection();var et=document.getElementById('drEtat');if(et)et.textContent='Droits par défaut affichés : cliquez sur « Enregistrer les droits » pour les appliquer.';return;}
    if(t.closest('#drSave')){var b=t.closest('#drSave');b.disabled=true;var ok=await enregistrerDroits(vueProfil,brouillon);b.disabled=false;var e2=document.getElementById('drEtat');if(e2)e2.textContent=ok?'Droits enregistrés : ils s’appliquent sur tous les appareils.':'Enregistrement impossible : réessayez.';}});
  sec.addEventListener('change',function(e){var t=e.target;if(!t.matches('input[data-dr-m]')||!brouillon)return;brouillon[t.dataset.drM][t.dataset.drA]=t.checked;
    /* cohérence : sans « Consulter », aucune autre action ; une action cochée active « Consulter » */
    var m=brouillon[t.dataset.drM];if(t.dataset.drA==='view'&&!t.checked)ACTS.forEach(function(a){m[a[0]]=false;});else if(t.checked)m.view=true;
    var et=document.getElementById('drEtat');if(et)et.textContent='Modifications non enregistrées.';
    sec.querySelectorAll('input[data-dr-m="'+t.dataset.drM+'"]').forEach(function(x){x.checked=!!m[x.dataset.drA];});});}
async function enregistrerDroits(profil,d){if(!peutRegler())return false;var h=hote();if(!h||typeof h.setJSON!=='function')return false;
  try{if(typeof attendreSyncPrete==='function'&&!(await attendreSyncPrete(h,'crm_droits',20000)))return false;}catch(e){}
  var r=reglages(),n={version:1,profils:Object.assign({},r.profils),maj:new Date().toISOString(),par:(C&&(C.nom||C.username))||''};n.profils[profil]=JSON.parse(JSON.stringify(d));
  n.profils[profil].dashboard.view=true;if(C&&C.profil===profil){n.profils[profil].settings.view=true;n.profils[profil].settings.edit=true;}
  var ok;try{ok=h.setJSON(CLE,n);}catch(e){ok=false;}if(ok===false)return false;recalculer();return true;}
API.enregistrer=enregistrerDroits;

function init(){appliquer();dessinerSection();verifierEcran();}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
