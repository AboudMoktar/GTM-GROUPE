/* =====================================================================
   MGT CRM V4.7.0_VI3 — TEXTES (audit V4.7.0 validé, étape VI3)
   Corrige À L'AFFICHAGE les libellés sans accents et retire les mentions techniques ; en-tête « CRM MGT » + pastille de version ;
   fil d'Ariane « Accueil » ; message « doublon servm02 » affiché une seule fois puis consultable dans Paramètres.
   Seuls des LIBELLÉS sont touchés (texte entier ou expressions précises). Jamais : saisies, valeurs des listes, messages du chat,
   documents clients, données enregistrées, titre de la fenêtre.
   ===================================================================== */
(function(){
'use strict';
var VERSION='V4.7.0_VI3';
/* texte entier (espaces autour conservés) */
var EXACT={'Precedent':'Précédent','Reinitialiser':'Réinitialiser','Taches & Rappels':'Tâches & Rappels','Module taches & rappels':'Module tâches & rappels',
 'Relance des taches non terminees':'Relance des tâches non terminées','Toutes priorites':'Toutes priorités','Synchronisation equipe':'Synchronisation équipe','A jour':'À jour',
 'D - A completer':'D - À compléter','Non classe':'Non classé','Modifie':'Modifié','Resultat positif':'Résultat positif','Resultat neutre':'Résultat neutre','Resultat negatif':'Résultat négatif',
 'Derniere visite':'Dernière visite','Priorite action':'Priorité action','Completer les coordonnees':'Compléter les coordonnées','Activite':'Activité','Modifie par':'Modifié par',
 'Derniere MAJ':'Dernière mise à jour','Prevalidee':'Prévalidée','Validee':'Validée','Refusee':'Refusée','Module OFFRE':'Module offres','Dashboard client':'Fiche client',
 'RESULTATS':'RÉSULTATS','Taches':'Tâches','Telephone':'Téléphone','Coordonnees':'Coordonnées','Contact cle':'Contact clé','Aucun projet ne correspond aux criteres.':'Aucun projet ne correspond aux critères.'};
/* expressions dans un texte */
var PHR=[['client(s) trouve(s)','client(s) trouvé(s)'],['Derniere sync:','Dernière synchro :'],['File d attente:','File d’attente :'],['Echecs:','Échecs :'],['Envoyes:','Envoyés :'],
 ['apercu des actions','aperçu des actions'],['200% termine','200 % terminé'],['100% validation','100 % validation'],[' (V4.6.9N)',''],[' (IndexedDB)',''],['Etat : ','État : '],
 ['Modifier evenement','Modifier l’événement'],['Ajouter evenement','Ajouter un événement'],['Taches non terminees','Tâches non terminées'],['Reinitialiser la liste','Réinitialiser la liste'],
 ['Creer un nouveau client','Créer un nouveau client'],['Accueil / Taches & Rappels','Accueil / Tâches & Rappels'],['Derniere visite/contact','Dernière visite/contact'],['Action Termine','Action terminée']];
var SOUS_OFFRES='Toutes les offres en cours, classées par probabilité, évaluation, valeur et importance du client.';
var EXCL='script,style,textarea,input,select,svg,iframe,[contenteditable=""],[contenteditable="true"],.mcTxt,.mgtNoTxt,.mgtIcoAlt,#calPreviewBody,#ofpFrame';
var stats={textes:0,attributs:0,ms:0};
function corriger(s){
  var t=s.trim();
  if(t&&Object.prototype.hasOwnProperty.call(EXACT,t)){var i=s.indexOf(t);return s.slice(0,i)+EXACT[t]+s.slice(i+t.length);}
  var r=s;for(var k=0;k<PHR.length;k++)if(r.indexOf(PHR[k][0])>=0)r=r.split(PHR[k][0]).join(PHR[k][1]);return r;
}
function texte(n){
  var p=n.parentElement;if(!p)return;
  if(p.tagName==='OPTION'){if(!p.hasAttribute('value'))return;}  /* option sans value : son texte EST la valeur -> intouchable */
  else if(p.closest(EXCL))return;
  if(p.tagName==='OPTION'&&p.closest('.mgtNoTxt'))return;
  var s=n.nodeValue;if(!s||!/[A-Za-z]/.test(s))return;
  /* fil d'Ariane / titre de barre */
  if(p.classList.contains('appBarTitle')&&s.trim()==='Dashboard'){n.nodeValue='Accueil';stats.textes++;return;}
  if(p.classList.contains('appBarCrumb')&&s.trim()==='Accueil / Dashboard'){n.nodeValue='';stats.textes++;return;}
  /* en-tête : « CRM MGT » + pastille de version */
  if(p.matches('.brandText h1')){var m=s.match(/^\s*CRM V(\d[\w.]*)\s*$/);if(m){p.innerHTML='CRM MGT <small class="mgtVer" title="Version '+m[1]+'">v'+m[1].replace(/_.*/,'')+'</small>';stats.textes++;}return;}
  /* sous-titre technique des offres */
  if(p.classList.contains('offresSub')&&/^Module unique Projets/.test(s.trim())){n.nodeValue=SOUS_OFFRES;stats.textes++;return;}
  var c=corriger(s);if(c!==s){n.nodeValue=c;stats.textes++;}
}
function attributs(el){
  ['title','placeholder','aria-label'].forEach(function(a){var v=el.getAttribute(a);if(!v)return;var c=corriger(v);if(c!==v){el.setAttribute(a,c);stats.attributs++;}});
}
function parcourir(root){
  if(!root)return;
  if(root.nodeType===3){texte(root);return;}
  if(root.nodeType!==1&&root.nodeType!==11)return;
  var w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT,null),L=[],n;while((n=w.nextNode()))L.push(n);
  for(var i=0;i<L.length;i++)texte(L[i]);
  if(root.nodeType===1&&!root.closest('.mcTxt,#ofpFrame,#calPreviewBody')){attributs(root);root.querySelectorAll('[title],[placeholder],[aria-label]').forEach(attributs);}
  recherche(); journalCarte();
}
/* champ de recherche de l'en-tête : texte indicatif */
function recherche(){var i=document.getElementById('headerGlobalSearchInput');if(i&&!i.getAttribute('placeholder'))i.setAttribute('placeholder','Rechercher un client, une offre, une facture…');}
/* ---------- messages techniques : une seule fois, puis journal dans Paramètres ---------- */
var CLE='mgt_vi3_journal',J=[];
try{J=JSON.parse(localStorage.getItem(CLE)||'[]')||[];}catch(e){J=[];}
function sauver(){try{localStorage.setItem(CLE,JSON.stringify(J.slice(-50)));}catch(e){globalThis.__mgtC&&globalThis.__mgtC(377,e)}}
function technique(msg){return /^Listing : doublon/.test(String(msg||''));}
function noter(msg){var deja=J.some(function(x){return x.t===msg;});J.push({d:new Date().toISOString(),t:String(msg)});sauver();journalCarte(true);return deja;}
function brancher(){
  if(typeof window.toast!=='function'||window.toast.__vi3)return false;
  var orig=window.toast;var f=function(msg){if(technique(msg)){if(noter(msg))return;} return orig.apply(this,arguments);};
  f.__vi3=true;f.orig=orig;try{window.toast=f;}catch(e){return false;}return true;
}
function journalCarte(force){
  var m=document.getElementById('settingsModule');if(!m)return;var c=document.getElementById('mgtVi3Journal');
  if(c&&!force)return;
  if(!c){c=document.createElement('section');c.id='mgtVi3Journal';c.className='mgtVi3Journal';m.appendChild(c);}
  var lignes=J.slice(-20).reverse().map(function(x){var d=new Date(x.d);return '<li><time>'+(isNaN(d)?'':d.toLocaleString('fr-FR'))+'</time> '+x.t.replace(/[&<>]/g,function(ch){return {'&':'&amp;','<':'&lt;','>':'&gt;'}[ch];})+'</li>';}).join('');
  c.innerHTML='<div class="mgtVi3JHead"><b>Messages du système</b><span>affichés une seule fois, conservés ici</span></div>'+(lignes?'<ul>'+lignes+'</ul>':'<p class="mgtVi3JVide">Aucun message.</p>');
}
var obs=null;
function demarrer(){
  brancher();var t0=performance.now();parcourir(document.body);stats.ms+=performance.now()-t0;
  obs=new MutationObserver(function(ms){var t1=performance.now();for(var i=0;i<ms.length;i++){var r=ms[i];
    if(r.type==='characterData'){texte(r.target);}
    else if(r.type==='attributes'){if(r.target.nodeType===1&&!r.target.closest('.mcTxt'))attributs(r.target);}
    else for(var j=0;j<r.addedNodes.length;j++){var a=r.addedNodes[j];if(a.isConnected&&!(a.nodeType===1&&a.id==='mgtVi3Journal'))parcourir(a);}}
    stats.ms+=performance.now()-t1;});
  obs.observe(document.body,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['title','placeholder','aria-label']});
  if(!window.toast||!window.toast.__vi3){var n=0;(function re(){if(brancher()||++n>40)return;setTimeout(re,250);})();}
}
window.MGT_TXT={version:VERSION,exact:EXACT,expressions:PHR,journal:function(){return J.slice();},stats:function(){return {textes:stats.textes,attributs:stats.attributs,ms:Math.round(stats.ms)};}};
if(document.body)demarrer();else document.addEventListener('DOMContentLoaded',demarrer);
})();
