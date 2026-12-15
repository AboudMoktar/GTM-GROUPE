/* =====================================================================
   MGT CRM V4.6.9G — VALIDATION FINALE DU CALENDRIER : corrections issues des tests
   1) Droits : les boutons d'ajout des nouvelles vues (« + Nouvelle action », « + Ajouter »,
      « + ») et le bouton « Rappels » suivent les droits existants (calendar / edit,
      communication / view), comme le bouton « + Action » d'origine ; « + Action » est de
      nouveau masque sans le droit (la mise en page V4.6.9F de la barre l'emportait sur la regle).
   2) Suppression : sans le droit « supprimer », aucune confirmation n'est demandee ; le refus
      habituel (« Droit insuffisant ») s'affiche directement.
   3) Date de relance de l'editeur : de nouveau enregistree (oubliee par la revision de
      saveEventWithPhoto qui a ajoute les horaires ; defaut present en V4.6.8M). Meme
      enregistrement unique : aucune ecriture supplementaire.
   4) Double-clic sur une action : ouvre l'editeur (avant, le premier clic ouvrait la fiche detail
      par-dessus l'action et le double-clic n'aboutissait jamais ; defaut present en V4.6.8M).
      Un simple clic ouvre la fiche detail apres 1/4 de seconde.
   ===================================================================== */
(function(){
'use strict';
var VERSION='V4.6.9G';
/* GTM : droits des comptes GTM Groupe (bloc mgt-droits) */
function can(m,a){try{return typeof window.CRM_CAN!=='function'||window.CRM_CAN(m,a);}catch(e){return true;}}
function applyRights(){var css='';
  if(!can('calendar','edit')) css+='#calendarModule .calendarControls #phase6AddAction,#planningCalendar [data-add-date],#calendarModule .mcAdd,#calendarModule .moBtnAdd,#calendarModule .mcAgAdd,#calendarModule .mcTinyAdd{display:none!important}\n';
  if(!can('communication','view')) css+='#mgtCalTasksBtn,#mgtCalSummary [data-mc-late]{display:none!important}\n';
  var st=document.getElementById('mgt-v469g-rights-style');if(!st){st=document.createElement('style');st.id='mgt-v469g-rights-style';document.head.appendChild(st);}
  if(st.textContent!==css)st.textContent=css;}
document.addEventListener('mgt-crm-user-ready',applyRights);
applyRights();
var prevDel=window.deleteCalendarAction;
if(typeof prevDel==='function'){window.deleteCalendarAction=function(a,skip){
  if(!can('calendar','delete')){try{if(window.MGT_DROITS&&typeof MGT_DROITS.refuser==='function')MGT_DROITS.refuser('calendar','delete');else alert('Droit insuffisant : vous ne pouvez pas supprimer dans « Calendrier ».');}catch(e){}return Promise.resolve(null);}
  return prevDel.apply(this,arguments);};}
/* 3) date de relance */
var prevSave=window.saveEventWithPhoto;
if(typeof prevSave==='function'){window.saveEventWithPhoto=async function(){
  var inp=document.getElementById('eventRelanceDateInput'),rel=inp?String(inp.value||''):null,baseCommit=window.commitPlanning;
  if(rel===null||typeof baseCommit!=='function')return prevSave.apply(this,arguments);
  window.commitPlanning=function(c,patch,list){try{var olds=planningList(c),cur=new Set(olds);(list||[]).forEach(function(x){if(!x||typeof x!=='object'||cur.has(x)||!('photoData' in x||'motif' in x))return;var prev=olds.find(function(o){return o&&x.id&&String(o.id)===String(x.id);});
    /* champ ecrit seulement si une date est saisie, ou pour effacer une relance existante : sinon, donnees identiques a l'original */
    if(rel||(prev&&prev.relanceDate))x.relanceDate=rel;});}catch(e){globalThis.__mgtC&&globalThis.__mgtC(192,e)}return baseCommit.apply(this,arguments);};
  try{return await prevSave.apply(this,arguments);}finally{window.commitPlanning=baseCommit;}};}
/* 4) simple clic / double-clic sur une action du calendrier */
var clickT=null;
function evAt(t){return t&&t.closest&&t.closest('#planningCalendar [data-event-id]');}
document.addEventListener('click',function(e){var el=evAt(e.target);if(!el)return;e.stopPropagation();e.preventDefault();if(e.detail>1)return;
  clearTimeout(clickT);var id=el.dataset.eventId;clickT=setTimeout(function(){clickT=null;var a=calendarActionMap[id];if(a)openTaskDetail(a);},250);},true);
document.addEventListener('dblclick',function(e){var el=evAt(e.target);if(!el)return;e.stopPropagation();e.preventDefault();clearTimeout(clickT);clickT=null;var a=calendarActionMap[el.dataset.eventId];if(!a)return;
  var tm=document.getElementById('taskDetailModal');if(tm)tm.hidden=true;try{showEventContext(a);}catch(x){globalThis.__mgtC&&globalThis.__mgtC(193,x)}openEventEditor(a);},true);

var prevRC=window.renderCalendar;
if(typeof prevRC==='function'){var rc=function(){var r=prevRC.apply(this,arguments);try{applyRights();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(194,e)}return r;};rc.__p7=1;rc.__mgtCalFinal=VERSION;window.renderCalendar=rc;}
window.MGT_CAL_FINAL={version:VERSION,applyRights:applyRights};
})();
