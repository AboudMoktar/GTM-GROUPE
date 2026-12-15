/* =====================================================================
   MGT CRM V4.7.1_A7 — chargé en premier (avant tout le reste du CRM)
   1) __mgtC : compteur des erreurs rattrapées en silence (les « catch » vides du CRM l'appellent ;
      DataManager, SyncManager, connexion, droits et bibliothèques externes ne sont pas concernés).
      Rien n'est envoyé ni enregistré : compteur en mémoire, lisible dans Paramètres > Diagnostic.
   2) MGT_DLG.confirmer(message) : fenêtre de confirmation du CRM, renvoie une promesse (true = confirmé).
      « Annuler » est prêt au clavier ; Échap ou un clic à côté = Annuler.
   3) MGT_DLG.informer(message) : message du CRM (erreur, attention ou information) avec « OK ».
   4) MGT_DLG.saisir(question, valeur) : petite saisie de texte ; renvoie le texte, ou null si Annuler.
   ===================================================================== */
(function(){
'use strict';
var S={n:0,par:{},depuis:new Date().toISOString()};
globalThis.__mgtC=function(i,e){
  try{S.n++;var b=S.par[i];if(!b)b=S.par[i]={c:0,m:'',t:''};b.c++;b.t=new Date().toISOString();
    if(!b.m){var m=e&&e.message!=null?e.message:e;b.m=String(m==null?'(sans message)':m).replace(/\s+/g,' ').slice(0,200);}
    if(S.surveille)S.surveille();}catch(x){}
};
globalThis.__mgtCS=S;

var file=Promise.resolve(), ouvert=false;
function lignes(msg){return String(msg==null?'':msg).replace(/\r/g,'').split('\n');}
function action(titre){
  var t=titre.trim().toLowerCase();
  if(/corbeille/.test(t)&&/^placer/.test(t))return {lib:'Mettre à la corbeille',danger:true};
  if(/^vider la corbeille/.test(t))return {lib:'Vider la corbeille',danger:true};
  var v=(t.match(/^[a-zàâçéèêëîïôûùüÿœ]+/)||[''])[0];
  if(/^fermer sans enregistrer/.test(t))return {lib:'Fermer sans enregistrer',danger:true,ico:'a'};
  if(/^ne plus rappeler/.test(t))return {lib:'Ne plus rappeler',danger:false};
  var M={supprimer:'Supprimer',retirer:'Retirer',effacer:'Effacer',vider:'Vider',rejeter:'Rejeter',rouvrir:'Rouvrir',
    archiver:'Archiver',désactiver:'Désactiver',transférer:'Transférer',valider:'Valider',passer:'Changer le statut',
    importer:'Importer',restaurer:'Restaurer',revenir:'Revenir',rétablir:'Rétablir',enregistrer:'Enregistrer',
    migrer:'Migrer',créer:'Créer',ajouter:'Ajouter'};
  var lib=M[v]||'Continuer';
  return {lib:lib,danger:/^(supprimer|retirer|effacer|vider|désactiver)$/.test(v)};
}
function esc(x){return String(x).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
var ICO='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg>';
var ICO_Q='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17h.01"/></svg>';
var ICO_E='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M15 9l-6 6M9 9l6 6"/></svg>';
var ICO_A='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18h.01"/></svg>';
var ICO_I='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5h.01"/></svg>';
var ICO_S='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4l10-10-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg>';
/* nature d'un message d'information, d'après ses mots (le texte n'est jamais modifié) */
function nature(t){
  t=String(t||'').toLowerCase();
  if(/erreur|impossible|échec|echec|échoué|invalide|introuvable|refus|n'a pas pu|n’a pas pu|non autorisé|interdit|corrompu|illisible/.test(t))return 'erreur';
  if(/attention|aucun|aucune|veuillez|merci de|sélectionne|choisi|obligatoire|manquant|manque|indiquez|saisissez|d'abord|d’abord|déjà|pas encore|ne peut|ne pouvez|limite|trop/.test(t))return 'attention';
  return 'info';
}
function montrer(mode,msg,opts){
  opts=opts||{};
  return new Promise(function(fin){
    var L=lignes(msg), titre=opts.titre||L.shift()||(mode==='informer'?'Information':'Confirmer ?');
    if(!opts.titre) while(L.length&&!L[0].trim())L.shift();
    var corps=[],note=[],cible=corps;
    L.forEach(function(x){if(!x.trim()){if(corps.length)cible=note;return;}cible.push(x);});
    var act, cls='', ico;
    if(mode==='informer'){var n=opts.nature||nature(msg);act={lib:'OK',danger:false};cls=' mgtDlgInfo mgtDlg_'+n;ico=n==='erreur'?ICO_E:n==='attention'?ICO_A:ICO_I;}
    else if(mode==='saisir'){act={lib:opts.bouton||'Valider',danger:false};cls=' mgtDlgSaisie';ico=ICO_S;}
    else {act=action(titre);if(opts.bouton)act.lib=opts.bouton;cls=act.danger?' mgtDlgDanger':'';ico=act.ico==='a'?ICO_A:act.danger?ICO:ICO_Q;}
    var avant=document.activeElement, v=document.createElement('div');
    v.id='mgtDlg'; v.className='mgtDlgVeil';
    var champ=mode==='saisir'?'<input type="text" class="mgtDlgIn" id="mgtDlgIn" aria-labelledby="mgtDlgT" autocomplete="off" value="'+esc(opts.valeur==null?'':opts.valeur)+'">':'';
    var btn=mode==='informer'
      ?'<button type="button" class="mgtDlgOui" data-dlg="oui" data-mgt-btn="dlg">OK</button>'
      :'<button type="button" class="mgtDlgNon" data-dlg="non" data-mgt-btn="dlg">Annuler</button><button type="button" class="mgtDlgOui" data-dlg="oui" data-mgt-btn="dlg">'+esc(act.lib)+'</button>';
    v.innerHTML='<div class="mgtDlgBox'+cls+'" role="'+(mode==='saisir'?'dialog':'alertdialog')+'" aria-modal="true" aria-labelledby="mgtDlgT" aria-describedby="mgtDlgM">'
      +'<div class="mgtDlgHd"><div class="mgtDlgIc">'+ico+'</div><div class="mgtDlgTx"><h3 id="mgtDlgT">'+esc(titre)+'</h3>'
      +'<p id="mgtDlgM" class="mgtDlgMsg">'+corps.map(esc).join('<br>')+(note.length?'<small>'+note.map(esc).join('<br>')+'</small>':'')+'</p>'+champ+'</div></div>'
      +'<div class="mgtDlgBt">'+btn+'</div></div>';
    document.body.appendChild(v); ouvert=true;
    var non=v.querySelector('[data-dlg="non"]'), oui=v.querySelector('[data-dlg="oui"]'), inp=v.querySelector('#mgtDlgIn');
    var ordre=[inp,non,oui].filter(Boolean);
    function rendu(ok){if(mode==='informer')return undefined;if(mode==='saisir')return ok?inp.value:null;return ok;}
    function fermer(ok){if(!v.parentNode)return;window.removeEventListener('keydown',clavier,true);v.remove();ouvert=false;
      try{if(avant&&avant.focus&&document.contains(avant))avant.focus({preventScroll:true});}catch(x){} fin(rendu(ok));}
    function clavier(e){
      if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();fermer(false);return;}
      if(e.key==='Tab'){e.preventDefault();e.stopImmediatePropagation();var k=ordre.indexOf(document.activeElement);k=(k+(e.shiftKey?-1:1)+ordre.length)%ordre.length;ordre[k].focus();return;}
      if(e.key==='Enter'||(e.key===' '&&document.activeElement!==inp)){
        /* Entrée : bouton qui a le focus (« Annuler » par défaut) ; dans la saisie, Entrée = valider */
        e.preventDefault();e.stopImmediatePropagation();
        if(mode==='informer'){fermer(true);return;}
        fermer(document.activeElement===oui||document.activeElement===inp);return;}
      if(document.activeElement===inp)return; /* la saisie reçoit ses touches */
      e.stopImmediatePropagation(); /* les raccourcis du CRM ne réagissent pas sous la fenêtre */
    }
    window.addEventListener('keydown',clavier,true);
    v.addEventListener('click',function(e){e.stopPropagation();var b=e.target.closest('[data-dlg]');if(b)fermer(b.getAttribute('data-dlg')==='oui');else if(e.target===v)fermer(mode==='informer');});
    var f=inp||non||oui;
    try{f.focus({preventScroll:true});}catch(x){f.focus();}
    if(inp)try{inp.select();}catch(x){}
  });
}
function file_(mode,msg,opts){var p=file.then(function(){return montrer(mode,msg,opts);}); file=p.catch(function(){}); return p;}
globalThis.MGT_DLG={
  version:'V4.7.1_A7',
  /* banc de test des anciennes versions : les fenêtres du navigateur sont gardées (les anciens tests les attendent) */
  confirmer:function(msg,opts){
    if(globalThis.__MGT_DLG_NATIF||!document.body) return Promise.resolve(window.confirm(msg));
    return file_('confirmer',msg,opts);
  },
  informer:function(msg,opts){
    if(globalThis.__MGT_DLG_NATIF||!document.body){window.alert(msg);return Promise.resolve();}
    return file_('informer',msg,opts);
  },
  saisir:function(question,valeur,opts){
    if(globalThis.__MGT_DLG_NATIF||!document.body) return Promise.resolve(window.prompt(question,valeur==null?'':valeur));
    var o={};for(var k in opts||{})o[k]=opts[k];o.valeur=valeur;return file_('saisir',question,o);
  },
  ouvert:function(){return ouvert;}
};
})();
