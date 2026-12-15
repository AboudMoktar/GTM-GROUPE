/* =====================================================================
   MGT CRM V4.7.0_VI7 — BOUTONS ET ARRONDIS UNIFORMES (demande du 27/11/2026)
   Attribue à chaque bouton un des 6 styles du système (principal, secondaire, compact, pastille, pastille active, bouton flottant)
   ou la famille « carte » (tuiles cliquables). Le style est porté par data-mgt-btn ; les états actifs restent dynamiques (CSS).
   Affichage seulement : aucune donnée, aucun appel réseau, aucun module existant modifié.
   ===================================================================== */
(function(){
'use strict';
var VERSION='V4.7.0_VI7';
var stats={boutons:0,ms:0};
var ignores=new WeakSet(); /* boutons volontairement ignorés : aucun attribut ajouté (HTML du calendrier inchangé) */
var SKIP='.mcCal,#annualCalendarModal,.mgtBottomNav,#ofpFrame,#calPreviewBody,#cfModule,#cfOrd,#cfDlg'; /* Commandes fournisseurs : système de boutons propre, déjà validé (CF9/CF10) */
var CARTE=/(^|\s)(mgtHomeCard|offresHomeCard|lsCardBtn|svKpi|pmQualItem|mgtHomeTile|bnSpace)(\s|$)/;
var BASCULE=/(^|\s)(on|active|lot1Active|sel|selected|current|is-active)(\s|$)/;
function marque(c){var m=String(c).match(/[\d.]+/g);if(!m)return false;var r=+m[0],g=+m[1],b=+m[2],a=m.length>3?+m[3]:1;return a>0.5&&r>150&&g<115&&b<70;}
function decider(b){ /* VI14 : renvoie le style sans l'écrire (lectures groupées) */
  if(b.closest(SKIP)){ignores.add(b);return '';}
  var cl=typeof b.className==='string'?b.className:'';
  if(b.id==='mgtBackHomeBtn'||b.id==='mgtChatBulle'){return 'flottant';}
  if(CARTE.test(cl)){return 'carte';}
  /* sécurité : bouton haut à plusieurs textes (titre + description, chiffres) = carte cliquable, jamais un bouton coloré */
  if(b.offsetHeight>56&&b.querySelectorAll('span,b,strong,small,div,p,h3,h4').length>=2){return 'carte';}
  if(b.closest('.tkTabs')||/(^|\s)(oevChip|pmLink)(\s|$)/.test(cl)){return 'pastille';}
  var danger=/(^|\s)(danger|miniDanger|mgtDelBtn|tkDel|offPosDel)(\s|$)/.test(cl)||b.id==='deleteBtn';
  if(b.closest('.tkAct,.offresCardLinks')||/(^|\s)(miniDanger|tkState)(\s|$)/.test(cl)||b.id==='openDiagnosticBtn'){return danger?'compact-danger':'compact';}
  if(danger){return 'danger';}
  /* bouton à bascule (onglet, vue, segment) : secondaire, l'état actif est rendu par le CSS */
  if(BASCULE.test(cl)||b.hasAttribute('aria-pressed')||b.hasAttribute('aria-selected')||b.closest('.mgt45Views,.oevSeg,.ofpTabs,.lot1Views,.calFlt,[role=tablist]')){return 'secondaire';}
  var s=getComputedStyle(b),pri=marque(s.backgroundColor)||(/gradient/.test(s.backgroundImage)&&marque((s.backgroundImage.match(/rgba?\([^)]*\)/)||[''])[0]));
  if(/(^|\s)(primary|svPrimary|pmAdd|phase6Add)(\s|$)/.test(cl))pri=true;
  if(/(^|\s)(secondary)(\s|$)/.test(cl))pri=false;
  return pri?'principal':'secondaire';
}
function classer(b){if(b.dataset.mgtBtn||ignores.has(b))return;var v=decider(b);if(v)b.dataset.mgtBtn=v;}
function collecter(root,acc){if(!root||root.nodeType!==1)return;if(root.tagName==='BUTTON')acc.push(root);var L=root.getElementsByTagName('button');for(var i=0;i<L.length;i++)acc.push(L[i]);}
function traiter(acc){var B=[],V=[];for(var i=0;i<acc.length;i++){var b=acc[i];if(b.dataset.mgtBtn||ignores.has(b))continue;B.push(b);V.push(decider(b));}for(var j=0;j<B.length;j++)if(V[j]&&!B[j].dataset.mgtBtn)B[j].dataset.mgtBtn=V[j];}
function parcourir(root){var acc=[];collecter(root,acc);traiter(acc);}
function demarrer(){
  var t0=performance.now();parcourir(document.body);stats.ms+=performance.now()-t0;
  var pend=[],raf=0;function vider(){raf=0;var t1=performance.now(),acc=pend;pend=[];traiter(acc);stats.ms+=performance.now()-t1;} /* V4.7.1_A6 : un seul passage par image */
  new MutationObserver(function(ms){for(var i=0;i<ms.length;i++){var a=ms[i].addedNodes;for(var j=0;j<a.length;j++)if(a[j].nodeType===1)collecter(a[j],pend);}if(pend.length&&!raf)raf=requestAnimationFrame(vider);}).observe(document.body,{childList:true,subtree:true});
}
window.MGT_VI7={version:VERSION,classer:function(b){delete b.dataset.mgtBtn;ignores.delete(b);classer(b);return b.dataset.mgtBtn||'ignoré';},stats:function(){return {boutons:document.querySelectorAll('button[data-mgt-btn]').length,ms:Math.round(stats.ms)};}};
if(document.body)demarrer();else document.addEventListener('DOMContentLoaded',demarrer);
})();
