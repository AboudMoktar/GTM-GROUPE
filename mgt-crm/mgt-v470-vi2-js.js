/* =====================================================================
   MGT CRM V4.7.0_VI2 — JEU D'ICÔNES UNIQUE (audit V4.7.0 validé, étape VI2)
   Remplace À L'AFFICHAGE les emoji / glyphes servant d'icônes par des icônes au trait (SVG, couleur du texte).
   L'emoji d'origine reste dans le texte (masqué visuellement) : textContent / innerText inchangés pour les scripts.
   Jamais touchés : champs de saisie, listes déroulantes, messages du chat, aperçus imprimables, cadres (documents clients).
   Aucune donnée, aucun appel réseau, aucun module existant modifié.
   ===================================================================== */
(function(){
'use strict';
var VERSION='V4.7.0_VI2';
var P={
 rappel:'<path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10 20a2 2 0 0 0 4 0"/>',
 rappelOff:'<path d="M8.7 3.6A6 6 0 0 1 18 8c0 2.2.3 3.9.8 5.2M17 17H3s3-1 3-8c0-.6.1-1.2.3-1.8"/><path d="M10 20a2 2 0 0 0 4 0M2 2l20 20"/>',
 alerte:'<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
 croix:'<path d="M18 6 6 18M6 6l12 12"/>',
 sav:'<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z"/>',
 fait:'<path d="M20 6 9 17l-5-5"/>',
 caseCochee:'<rect x="3" y="3" width="18" height="18" rx="3"/><path d="m8 12 3 3 5-6"/>',
 caseVide:'<rect x="3" y="3" width="18" height="18" rx="3"/>',
 encours:'<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>',
 repete:'<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14M7 22l-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
 piece:'<path d="m21.4 11-9.2 9.2a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5"/>',
 terrain:'<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
 bureau:'<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
 liste:'<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
 note:'<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
 offre:'<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>',
 dossier:'<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
 cartes:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
 facture:'<path d="M6 2h12v20l-3-2-3 2-3-2-3 2z"/><path d="M9 7h6M9 11h6M9 15h4"/>',
 calendrier:'<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
 accueil:'<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
 rapport:'<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
 appel:'<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/>',
 email:'<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/>',
 mailing:'<path d="M3 11v2a1 1 0 0 0 1 1h3l5 4V6L7 10H4a1 1 0 0 0-1 1z"/><path d="M16 9a3 3 0 0 1 0 6M19 6a7 7 0 0 1 0 12"/>',
 image:'<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-5-5L5 21"/>',
 euro:'<path d="M18 7a7 7 0 1 0 0 10"/><path d="M4 10h10M4 14h10"/>',
 calcul:'<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M8 6h8M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15h.01M8 19h.01M12 19h4"/>',
 colis:'<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>',
 epingle:'<path d="M12 17v5M9 3h6l-1 6 4 4H6l4-4z"/>',
 modele:'<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2M8 12h8M8 16h5"/>',
 alarme:'<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M5 3 2 6M22 6l-3-3"/>',
 attente:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
 pause:'<circle cx="12" cy="12" r="9"/><path d="M10 9v6M14 9v6"/>',
 stop:'<rect x="5" y="5" width="14" height="14" rx="2"/>',
 archive:'<rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v11h14V9M10 13h4"/>',
 chat:'<path d="M21 12a8 8 0 0 1-11.6 7.1L3 21l1.9-6.4A8 8 0 1 1 21 12z"/>',
 personne:'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
 immeuble:'<rect x="4" y="2" width="16" height="20" rx="1"/><path d="M9 22v-4h6v4M8 6h.01M12 6h.01M16 6h.01M8 10h.01M12 10h.01M16 10h.01M8 14h.01M12 14h.01M16 14h.01"/>',
 usine:'<path d="M2 20V9l6 4V9l6 4V5l8 4v11z"/><path d="M6 17h2M11 17h2M16 17h2"/>',
 transport:'<path d="M3 6h11v10H3zM14 9h4l3 3v4h-7"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>',
 formation:'<path d="M22 9 12 4 2 9l10 5z"/><path d="M6 11v5c3 2 9 2 12 0v-5"/>',
 drapeau:'<path d="M4 22V4M4 4h13l-2 4 2 4H4"/>',
 nuage:'<path d="M17.5 19a4.5 4.5 0 1 0-1.4-8.8A6 6 0 0 0 4.5 13 3 3 0 0 0 6 19z"/>',
 horsLigne:'<path d="M2 2l20 20M8.5 16.4a5 5 0 0 1 7 0M5 12.9a10 10 0 0 1 5.2-2.8M16.9 10.6A10 10 0 0 1 19 12.9M2 8.8a15 15 0 0 1 4.2-2.6M10.7 5.1A15 15 0 0 1 22 8.8M12 20h.01"/>',
 cadenas:'<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
 envoyer:'<path d="M12 19V5M5 12l7-7 7 7"/>',
 telecharger:'<path d="M12 5v14M5 12l7 7 7-7"/>',
 soleil:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
 lune:'<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
 plus:'<path d="M12 5v14M5 12h14"/>',
 fichier:'<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/>',
 photo:'<path d="M3 8a2 2 0 0 1 2-2h2l2-3h6l2 3h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><circle cx="12" cy="13" r="4"/>',
 sauver:'<path d="M5 3h11l5 5v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M7 3v5h8M7 21v-7h10v7"/>',
 recherche:'<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
 etoile:'<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9z"/>',
 reglages:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 0 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 0 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 0 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 0 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
 machine:'<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M7 7V4h10v3"/><circle cx="15.5" cy="13.5" r="2.5"/><path d="M6.5 12h4M6.5 15h4"/>',
 point:'<circle cx="12" cy="12" r="6" fill="currentColor" stroke="none"/>',
 carre:'<rect x="5" y="5" width="14" height="14" rx="3" fill="currentColor" stroke="none"/>'
};
/* emoji / glyphe -> [icône, couleur facultative] */
var M={'🔔':['rappel'],'🔕':['rappelOff'],'⚠':['alerte'],'✖':['croix'],'🔧':['sav'],'🔩':['sav'],'⚒':['sav'],'✅':['fait'],'✔':['fait'],
 '☑':['caseCochee'],'⬜':['caseVide'],'☐':['caseVide'],'🔄':['encours'],'🔁':['repete'],'📎':['piece'],'🚗':['terrain'],'▷':['terrain'],'🖥':['bureau'],
 '☰':['liste'],'☷':['liste'],'✎':['note'],'✏':['note'],'✍':['note'],'📝':['note'],'🟣':['offre','var(--mgt-vio,#6D28D9)'],'🗂':['dossier'],'📁':['dossier'],
 '▦':['cartes'],'◧':['cartes'],'▤':['facture'],'🧾':['facture'],'▣':['calendrier'],'◫':['calendrier'],'📅':['calendrier'],'▥':['rapport'],'📊':['rapport'],
 '◔':['attente'],'⏳':['attente'],'📞':['appel'],'☎':['appel'],'✉':['email'],'📣':['mailing'],'🖼':['image'],'📽':['image'],'💰':['euro'],'💳':['euro'],
 '🧮':['calcul'],'📦':['colis'],'📌':['epingle'],'📋':['modele'],'⏰':['alarme'],'⏸':['pause'],'⏹':['stop'],'❎':['archive'],'💬':['chat'],
 '👤':['personne'],'🏢':['immeuble'],'🏭':['usine'],'🚢':['transport'],'🎓':['formation'],'🎪':['drapeau'],'☁':['nuage'],'📴':['horsLigne'],'🔒':['cadenas'],
 '⬆':['envoyer'],'⬇':['telecharger'],'☀':['soleil'],'🌙':['lune'],'➕':['plus'],'📄':['fichier'],'📕':['fichier'],'📷':['photo'],'💾':['sauver'],
 '🔍':['recherche'],'⌕':['recherche'],'⭐':['etoile'],'⚙':['reglages'],'⌂':['accueil'],'🗑':['corbeille'],'↻':['encours'],'◆':['cartes'],'◉':['cible'],
 '🔴':['point','var(--mgt-bad,#B91C1C)'],'🟠':['point','var(--mgt-warn,#B45309)'],'🔵':['point','var(--mgt-info,#1D4ED8)'],
 '🟥':['carre','var(--mgt-bad,#B91C1C)'],'🟧':['carre','var(--mgt-warn,#B45309)'],'🟨':['carre','#94A3B8']};
P.corbeille='<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v5M14 11v5"/>';
P.cible='<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/>';
var keys=Object.keys(M).sort(function(a,b){return b.length-a.length;});
var RE=new RegExp('(?:'+keys.map(function(k){return k.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');}).join('|')+')\\uFE0F?','g');
var RE1=new RegExp(RE.source);
/* zones jamais modifiées */
var EXCL='script,style,textarea,input,select,option,svg,iframe,[contenteditable=""],[contenteditable="true"],.mgtIco,.mcTxt,.mgtNoIco,#calPreviewBody,#ofpFrame';
var stats={noeuds:0,icones:0,ms:0};
function svg(k,c){return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" focusable="false"'+(c?' style="color:'+c+'"':'')+'>'+P[k]+'</svg>';}
function esc(s){return s.replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
/* V4.7.1_A1 : même résultat, mais toutes les lectures de mise en page d'un lot avant les écritures
   (avant : une lecture « display » du parent entre chaque remplacement = un recalcul de page par icône). */
function preparer(t){
  var p=t.parentElement; if(!p||p.closest(EXCL))return null;
  var s=t.nodeValue; if(!s||!RE1.test(s))return null;
  var h='',i=0,m,n=0; RE.lastIndex=0;
  while((m=RE.exec(s))){var e=M[m[0].replace(/️$/,'')];if(!e)continue;var fin=m.index+m[0].length,colle=/^[^\s\u00A0]/.test(s.slice(fin));h+=esc(s.slice(i,m.index))+'<span class="mgtIco'+(colle?' mgtIcoG':'')+'" data-ico="'+e[0]+'">'+svg(e[0],e[1])+'<span class="mgtIcoAlt">'+m[0]+'</span></span>';i=fin;n++;}
  if(!h)return null; h+=esc(s.slice(i));
  return {t:t,p:p,h:h,n:n};
}
function appliquer(L){
  var J=[],i,r; for(i=0;i<L.length;i++){r=preparer(L[i]);if(r)J.push(r);}
  /* lectures : toutes ensemble (un seul calcul de mise en page) */
  for(i=0;i<J.length;i++){r=J[i];try{r.fg=/flex|grid/.test(getComputedStyle(r.p).display);}catch(e){r.fg=false;}}
  /* écritures */
  for(i=0;i<J.length;i++){r=J[i];if(!r.t.parentNode)continue;
    /* parent flex / grid : un seul élément en ligne, pour ne pas découper le texte en plusieurs éléments (innerText inchangé) */
    var h=r.fg?'<span class="mgtIcoW">'+r.h+'</span>':r.h;
    var tpl=document.createElement('template'); tpl.innerHTML=h; r.t.parentNode.replaceChild(tpl.content,r.t); stats.noeuds++; stats.icones+=r.n;}
}
function convertir(t){appliquer([t]);}
function collecter(root,L){
  if(!root)return;
  if(root.nodeType===3){L.push(root);return;}
  if(root.nodeType!==1&&root.nodeType!==11)return;
  if(root.nodeType===1&&root.closest&&root.closest(EXCL))return;
  var w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT,null),n; while((n=w.nextNode()))if(RE1.test(n.nodeValue))L.push(n);
}
function parcourir(root){
  if(!root)return;
  var L=[]; collecter(root,L); appliquer(L);
  if(root.nodeType===1||root.nodeType===11)speciaux(root.nodeType===1?root:document.body);
}
/* icônes au trait existantes à distinguer : Parc machines ≠ Paramètres (engrenage) */
function speciaux(root){
  try{(root.querySelectorAll?root.querySelectorAll('.mgtHomeCard'):[]).forEach(function(c){var l=(c.querySelector('.mgtHomeLabel')||{}).textContent||'',ic=c.querySelector('.mgtHomeIcon');
    if(ic&&/Parc machines/.test(l)&&!ic.querySelector('[data-mgt-vi2]')){ic.innerHTML='<span class="mgtIco mgtIcoLg" data-mgt-vi2="machine">'+svg('machine')+'</span>';}});}catch(e){globalThis.__mgtC&&globalThis.__mgtC(376,e)}
}
var obs=null;
function demarrer(){
  var t0=performance.now(); parcourir(document.body); stats.ms+=performance.now()-t0;
  obs=new MutationObserver(function(ms){var t1=performance.now(),L=[],R=[];for(var i=0;i<ms.length;i++){var r=ms[i];
    if(r.type==='characterData'){if(r.target.parentNode)L.push(r.target);}
    else for(var j=0;j<r.addedNodes.length;j++){var a=r.addedNodes[j];if(a.isConnected){collecter(a,L);if(a.nodeType===1||a.nodeType===11)R.push(a);}}}
    /* V4.7.1_A1 : un seul lot pour toutes les mutations reçues */
    appliquer(L);for(var k=0;k<R.length;k++)if(R[k].isConnected||R[k].nodeType===11)speciaux(R[k].nodeType===1?R[k]:document.body);
    stats.ms+=performance.now()-t1;});
  obs.observe(document.body,{childList:true,subtree:true,characterData:true});
}
window.MGT_ICO={version:VERSION,icones:P,table:M,svg:svg,convertir:parcourir,stats:function(){return {noeuds:stats.noeuds,icones:stats.icones,ms:Math.round(stats.ms)};},arreter:function(){if(obs)obs.disconnect();}};
if(document.body)demarrer();else document.addEventListener('DOMContentLoaded',demarrer);
})();
