/* =====================================================================
   GTM (11/12/2026) — MESSAGERIE INTERNE de l'associé (V4.6.9_CHAT2) branchée sur GTM Groupe (Firebase)
   au lieu de Supabase. Le code du chat (mgt-chat1-js) est repris tel quel ; ici :
   - client compatible GTM_CHAT_SB : tables mgt_chat_* rangées dans le dossier mgt de GTM Groupe,
     UNE FICHE PAR MESSAGE (hors-ligne-module.js) : deux personnes qui écrivent en même temps
     ne s'effacent jamais ; rien n'est supprimé (un message « retiré » est seulement masqué) ;
   - « en direct » : les messages arrivent par l'écoute Firebase déjà ouverte par GTM Groupe ;
     le chat regarde la mémoire locale toutes les 2 s (aucune lecture de plus sur Firebase) ;
   - salons : Général (tous), Commercial, SAV créés une seule fois (identifiants fixes) ; autres salons
     et membres gérés par l'administrateur (profils sysadmin / technico_mgt) ; privés entre deux comptes ;
   - pièces jointes : fichiers/<id> de GTM Groupe (comme les PDF des offres), 3 Mo par fichier,
     200 Mo au total pour la messagerie (forfait gratuit Firebase : 1 Go) ;
   - annuaire : chaque compte s'inscrit à sa première ouverture ; l'administrateur ajoute aussi
     tous les comptes qui ont accès à MGT.
   Ce que voit chacun est filtré ici (salons dont il est membre, ses privés) ; les règles Firebase
   donnent à tous les comptes MGT l'accès au dossier de la messagerie.
   Aucune donnée dans ce fichier.
   ===================================================================== */
(function(){
'use strict';
var SB=window.GTM_CF_SB;if(!SB)return;
var PLAFOND=200*1048576;
function moi(){var u=window.CRM_USER;return u&&u.user_id?String(u.user_id):'';}
function gere(){var u=window.CRM_USER;return !!(u&&(u.is_super||u.is_admin));}
function err(m,code){var e=new Error(m);if(code)e.code=code;return e;}
function lire(t){try{return SB._lire(t)||[];}catch(e){return [];}}
function membreDe(sid,uid){return lire('mgt_chat_membres').some(function(m){return m.salon_id===sid&&m.user_id===uid&&m.actif;});}
function salonVisible(s){if(!s)return false;var me=moi();
  if(s.type==='prive')return String(s.cle_prive||'').split('|').indexOf(me)>=0;
  if(s.archive&&!gere())return false;
  return !!s.tous||gere()||membreDe(s.id,me);}
var cacheVis={sig:'',ids:{}};
function salonsVisibles(){var S=lire('mgt_chat_salons'),M=lire('mgt_chat_membres'),sig=moi()+'|'+S.length+'|'+M.length+'|'+JSON.stringify(S.map(function(s){return [s.id,s.archive];}))+JSON.stringify(M.map(function(m){return [m.salon_id,m.user_id,m.actif];}));
  if(sig===cacheVis.sig)return cacheVis.ids;var ids={};S.forEach(function(s){if(salonVisible(s))ids[s.id]=1;});cacheVis={sig:sig,ids:ids};return ids;}
SB._crochets.lecture=function(t,r){
  if(t==='mgt_chat_salons')return salonVisible(r);
  if(t==='mgt_chat_messages'||t==='mgt_chat_pieces')return !!salonsVisibles()[r.salon_id];
  if(t==='mgt_chat_lus')return r.user_id===moi();
  return true;};
SB._crochets.insertion=function(t,r){var me=moi();if(!me)throw err('permission denied','42501');
  if(t==='mgt_chat_messages'){if(!salonsVisibles()[r.salon_id])throw err('permission denied (row-level security)','42501');
    r.auteur=me;r.auteur_nom=(window.CRM_USER&&window.CRM_USER.nom)||me;r.created_at=new Date().toISOString();r.modifie_le=null;r.retire=false;
    r.texte=String(r.texte||'').slice(0,4000);}
  else if(t==='mgt_chat_pieces'){if(!salonsVisibles()[r.salon_id])throw err('permission denied (row-level security)','42501');
    var u=lire('mgt_chat_pieces').reduce(function(a,p){return a+(+p.taille||0);},0);if(u+(+r.taille||0)>PLAFOND)throw err('plafond de la messagerie atteint');r.statut=r.statut||'attente';r.auteur=me;}
  else if(t==='mgt_chat_salons'){if(!gere())throw err('permission denied','42501');r.type='salon';r.tous=false;r.archive=false;}
  else if(t==='mgt_chat_membres'){if(!gere())throw err('permission denied','42501');}
  else if(t==='mgt_chat_lus'){r.user_id=me;}};
SB._crochets.modification=function(t,a,n){var me=moi();
  if(t==='mgt_chat_messages'){if(a.auteur!==me)throw err('permission denied','42501');
    ['id','salon_id','auteur','auteur_nom','created_at','client_id'].forEach(function(k){n[k]=a[k];});
    if(n.texte!==a.texte){if((Date.now()-new Date(a.created_at).getTime())/60000>15)throw err('Modification possible pendant 15 minutes seulement');n.modifie_le=new Date().toISOString();n.texte=String(n.texte||'').slice(0,4000);}
    if(a.retire)n.retire=true;}
  else if(t==='mgt_chat_salons'||t==='mgt_chat_membres'){if(!gere())throw err('permission denied','42501');if(t==='mgt_chat_salons'){n.type=a.type;n.tous=a.tous;}}
  else if(t==='mgt_chat_pieces'){['id','message_id','salon_id','nom','type_mime','taille','chemin','auteur'].forEach(function(k){n[k]=a[k];});if(a.auteur!==me)throw err('permission denied','42501');}
  else if(t==='mgt_chat_lus'){if(a.user_id!==me)throw err('permission denied','42501');}};
/* fonctions de la base de l'associé */
function annuaire(){var A={};lire('mgt_chat_annuaire').forEach(function(x){if(x&&x.user_id&&!x.inactif)A[x.user_id]=x.nom||x.user_id;});return A;}
var RPC={
  mgt_chat_annuaire:function(){var A=annuaire();return Object.keys(A).map(function(k){return {user_id:k,nom:A[k]};});},
  mgt_chat_non_lus:function(){var me=moi(),vis=salonsVisibles(),L={};lire('mgt_chat_lus').forEach(function(x){if(x.user_id===me)L[x.salon_id]=x.dernier_lu||'';});var N={};
    lire('mgt_chat_messages').forEach(function(m){if(!vis[m.salon_id]||m.auteur===me||m.retire)return;if(String(m.created_at||'')>(L[m.salon_id]||''))N[m.salon_id]=(N[m.salon_id]||0)+1;});
    return Object.keys(N).map(function(k){return {salon_id:k,n:N[k]};});},
  mgt_chat_espace:function(){return [{utilise:lire('mgt_chat_pieces').reduce(function(a,p){return a+(+p.taille||0);},0),plafond:PLAFOND}];},
  mgt_chat_prive:async function(a){var me=moi(),o=String(a&&a.p_autre||'');if(!me||!o||o===me)throw err('compte inconnu');
    var cle=[me,o].sort().join('|'),id='prive-'+cle.replace(/[^A-Za-z0-9_-]/g,'_'),ex=lire('mgt_chat_salons').find(function(s){return s.type==='prive'&&s.cle_prive===cle;});
    if(ex)return ex.id;var L=lire('mgt_chat_salons');L.push({id:id,nom:'',type:'prive',tous:false,cle_prive:cle,archive:false,ordre:90,created_at:new Date().toISOString()});ecrire('mgt_chat_salons',L);return id;}};
function ecrire(t,arr){var h=window.parent;if(h&&h!==window&&typeof h.setJSON==='function'){if(h.setJSON(t,arr)===false)throw err('Données pas encore chargées sur cet appareil : patientez quelques secondes.');}}
function rpc(nom,args){return Promise.resolve().then(function(){var f=RPC[nom];if(!f)return SB.rpc(nom,args);return Promise.resolve(f(args)).then(function(d){return {data:d,error:null};});})['catch'](function(e){return {data:null,error:e};});}
/* « direct » : comparaison de la mémoire locale (remplie par l'écoute Firebase) toutes les 2 secondes */
function canal(){var cb=null,vus=null,timer=null;
  function photo(){var m={};lire('mgt_chat_messages').forEach(function(x){if(x&&x.id)m[x.id]=JSON.stringify([x.texte,x.retire,x.modifie_le]);});return m;}
  var visAvant=null;
  function tour(){if(!cb)return;var n=photo(),vis=salonsVisibles(),sv=Object.keys(vis).sort().join('|');
    /* salon ajouté, retiré ou archivé (membre coché par l'administrateur, nouveau privé) : liste rechargée */
    if(visAvant!==null&&sv!==visAvant){try{if(window.MGT_CHAT)MGT_CHAT.demarrer();}catch(e){}}visAvant=sv;
    if(!vus){vus=n;return;}
    var L=lire('mgt_chat_messages');L.forEach(function(x){if(!x||!x.id||!vis[x.salon_id])return;if(vus[x.id]===n[x.id])return;var type=vus[x.id]===undefined?'INSERT':'UPDATE';try{cb({eventType:type,new:JSON.parse(JSON.stringify(x))});}catch(e){}});vus=n;}
  var c={on:function(a,b,f){cb=f;return c;},subscribe:function(etat){vus=photo();timer=setInterval(tour,2000);try{etat&&etat('SUBSCRIBED');}catch(e){}return c;},unsubscribe:function(){clearInterval(timer);}};return c;}
window.GTM_CHAT_SB={from:SB.from,rpc:rpc,storage:SB.storage,channel:canal};
/* inscription dans l'annuaire, salons de départ */
function pretes(){var h=window.parent;try{return !h||h===window||typeof h.gtmDonneesPretes!=='function'||['mgt_chat_annuaire','mgt_chat_salons','mgt_chat_messages'].every(function(k){return h.gtmDonneesPretes(k);});}catch(e){return false;}}
function installer(){var me=moi();if(!me)return false;var nom=(window.CRM_USER&&window.CRM_USER.nom)||me,A=lire('mgt_chat_annuaire'),chg=false;
  function ajoute(uid,n){var x=A.find(function(y){return y.user_id===uid;});if(!x){A.push({id:uid,user_id:uid,nom:n});chg=true;}else if(n&&x.nom!==n&&uid===me){x.nom=n;chg=true;}}
  ajoute(me,nom);
  if(gere()){try{var U=window.parent.getJSON('users_v2',{})||{};Object.keys(U).forEach(function(k){var u=U[k]||{};if(!u.username||u.desactive)return;if(u.groupe||(u.societes&&u.societes.mgt))ajoute(String(u.username),u.nom||u.username);});}catch(e){}}
  if(chg)ecrire('mgt_chat_annuaire',A);
  var S=lire('mgt_chat_salons'),D=[['general','Général',true,1],['commercial','Commercial',false,2],['sav','SAV',false,3]],ajout=false;
  D.forEach(function(d){if(!S.some(function(s){return s.id===d[0];})){S.push({id:d[0],nom:d[1],type:'salon',tous:d[2],cle_prive:null,archive:false,ordre:d[3],created_at:new Date().toISOString()});ajout=true;}});
  if(ajout)ecrire('mgt_chat_salons',S);return true;}
var essais=0;function demarrer(){if(!window.CRM_USER||!window.MGT_CHAT||!pretes()){if(++essais<120)setTimeout(demarrer,1500);return;}
  try{if(!installer())return;}catch(e){if(++essais<120)setTimeout(demarrer,3000);return;}
  MGT_CHAT.demarrer().then(function(ok){if(!ok&&++essais<120)setTimeout(demarrer,3000);});}
window.GTM_CHAT_DEMARRER=demarrer;
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',function(){setTimeout(demarrer,2500);});else setTimeout(demarrer,2500);
})();
