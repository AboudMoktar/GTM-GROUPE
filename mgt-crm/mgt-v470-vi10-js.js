/* =====================================================================
   MGT CRM V4.7.0_VI10 — calendrier : le bouton « + » demande quel type de tâche ajouter.
   - « Tâche interne » : la même fenêtre que « Tâches & Rappels » → « Tâche interne (sans client) », date du jour choisi.
   - « Action client » : la fenêtre habituelle (visite, SAV, offre, rappel…), date du jour choisie.
   Concerne tous les « + » du calendrier : « + Action » de la barre, « + » de chaque jour (semaine, agenda), « + Ajouter » (mois).
   Aucune donnée écrite par ce module ; les fenêtres et l'enregistrement restent ceux des modules existants.
   ===================================================================== */
(function(){
'use strict';
var VERSION='V4.7.0_VI10';
var SEL='#calendarModule #phase6AddAction,#calendarModule [data-add-date],#planningCalendar [data-add-date]';
function ico(k){try{return window.MGT_ICO?MGT_ICO.svg(k):'';}catch(e){return '';}}
function iso(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function dateDe(b){if(b.dataset&&b.dataset.addDate)return b.dataset.addDate;try{return iso(pilotCalendarDate instanceof Date?pilotCalendarDate:new Date());}catch(e){return iso(new Date());}}
function libDate(s){var p=String(s).split('-').map(Number);if(p.length<3||!p[0])return '';var d=new Date(p[0],p[1]-1,p[2]);return d.toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long'});}
function interneDispo(){return !!(window.__tkInt&&typeof __tkInt.chooser==='function');}
function fermer(){var m=document.getElementById('mgtCalAddMenu');if(m){m.remove();if(fermer.retour&&document.contains(fermer.retour))try{fermer.retour.focus();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(380,e)}}}
function interne(date){
  /* exactement le chemin de « Tâches & Rappels » : menu « Nouvelle tâche » → « Tâche interne (sans client) » */
  __tkInt.chooser();var b=document.querySelector('#tkMenu [data-k="int"]');if(!b){var mm=document.getElementById('tkMenu');if(mm)mm.remove();return false;}
  b.click();var d=document.getElementById('tkiDate');if(d&&date)d.value=date;var o=document.getElementById('tkiObj');if(o)try{o.focus();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(381,e)}return true;}
function client(date){openEventEditor(null,date);}
function ouvrir(b){
  var date=dateDe(b);
  if(!interneDispo()){client(date);return;}
  fermer();fermer.retour=b;
  var m=document.createElement('div');m.id='mgtCalAddMenu';m.setAttribute('role','dialog');m.setAttribute('aria-modal','true');m.setAttribute('aria-labelledby','mgtCalAddT');
  m.innerHTML='<div class="mcaBox"><div class="mcaHead"><strong id="mgtCalAddT">Ajouter une tâche</strong><span class="mcaDate">'+libDate(date)+'</span></div>'
    +'<button type="button" class="mcaOpt" data-mca="int"><span class="mcaIco">'+ico('caseCochee')+'</span><span class="mcaTx"><b>Tâche interne</b><small>Administratif, sans lien avec un client — comme dans « Tâches &amp; Rappels »</small></span></button>'
    +'<button type="button" class="mcaOpt" data-mca="cli"><span class="mcaIco">'+ico('personne')+'</span><span class="mcaTx"><b>Action client</b><small>Visite, SAV, offre, rappel, rendez-vous…</small></span></button>'
    +'<button type="button" class="mcaCancel" data-mca="x">Annuler</button></div>';
  m.addEventListener('click',function(e){var o=e.target.closest('[data-mca]');if(!o){if(e.target===m)fermer();return;}var k=o.getAttribute('data-mca');fermer.retour=null;fermer();
    if(k==='int'){if(!interne(date))client(date);}else if(k==='cli')client(date);});
  m.addEventListener('keydown',function(e){if(e.key==='Escape'){e.preventDefault();e.stopPropagation();fermer();return;}
    if(e.key==='Tab'){var f=[].slice.call(m.querySelectorAll('button'));var i=f.indexOf(document.activeElement);if(e.shiftKey&&i<=0){e.preventDefault();f[f.length-1].focus();}else if(!e.shiftKey&&i===f.length-1){e.preventDefault();f[0].focus();}}});
  document.body.appendChild(m);var first=m.querySelector('[data-mca="int"]');if(first)first.focus();
}
function cible(e){var t=e.target;if(!t||!t.closest)return null;var b=t.closest(SEL);if(!b||b.closest('#mgtCalAddMenu'))return null;if(b.hidden||b.offsetParent===null)return null;return b;}
/* phase de capture : passe avant les gestionnaires existants des boutons « + » (qui ouvraient directement la fenêtre client) */
document.addEventListener('click',function(e){var b=cible(e);if(!b)return;e.preventDefault();e.stopImmediatePropagation();ouvrir(b);},true);
document.addEventListener('keydown',function(e){if(e.key!=='Enter'&&e.key!==' ')return;var b=cible(e);if(!b||b.tagName==='BUTTON'&&e.key===' ')return;e.preventDefault();e.stopImmediatePropagation();ouvrir(b);},true);
window.MGT_VI10={version:VERSION,ouvrir:ouvrir,fermer:fermer};
})();
