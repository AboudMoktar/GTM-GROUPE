/* =====================================================================
   MGT CRM V4.6.9_CHAT2 — CHAT INTERNE DE L'ÉQUIPE (CHAT1 + PIÈCES JOINTES)
   - CHAT2 : 📎 photos (réduites à 1 600 px), PDF, Word, Excel ; GTM : 3 Mo par fichier et 5 fichiers par message ; plafond de 200 Mo vérifié PAR LA BASE ;
     espace de stockage privé « mgt-chat-pieces » ; un fichier n'est lisible que par ceux qui voient le salon ; rien n'est effacé ;
     hors ligne : envoi de fichiers refusé (le texte, lui, attend) ; jauge visible du Superviseur / de l'Admin, avis à 90 %.
   - Salons (Général pour tous ; Commercial, SAV… selon les membres choisis par le Superviseur / l'Admin) et messages privés.
   - Messages en direct (Supabase Realtime sur mgt_chat_messages) ; si le direct tombe : vérification toutes les 30 s.
   - 30 derniers messages par salon, « Messages plus anciens » à la demande ; non-lus par salon et sur la bulle.
   - Lien vers une fiche client : seul l'IDENTIFIANT est enregistré ; le nom n'est affiché qu'à ceux qui voient ce client dans leur CRM.
   - Son message : modifiable 15 minutes, « retiré » à tout moment (masqué, jamais effacé : aucun droit DELETE dans la base).
   - Hors ligne : bandeau ; un message envoyé hors ligne attend (⏳) et part au retour du réseau, sans doublon (identifiant fixé d'avance).
   - Tables mgt_chat_* uniquement (exception validée le 23/11/2026) ; DataManager, SyncManager, authentification et permissions inchangés.
   ===================================================================== */
(function(){
'use strict';
var VERSION='V4.6.9_CHAT2',MAXF=5,MAXO=3145728,BUCKET='mgt-chat-pieces',LIM=30,POLL=30000,EDIT_MIN=15,KA='mgt_chat_attente_v1',KB='mgt_chat_brouillons_v1';
var S={fichiers:[],pieces:{},piecesVues:{},urls:{},espace:null,envoiFichiers:null,avis90:false,pret:false,cl:null,me:'',annu:{},salons:[],cur:null,msgs:{},plus:{},nonlus:{},rt:false,chan:null,ouvert:false,vue:'liste',gestion:false,membres:[],clientSel:null,edit:null,busy:false,timer:null,dernierPoll:{}};
function h(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function client(){return window.GTM_CHAT_SB||null;}   /* GTM : messagerie rangée dans GTM Groupe (Firebase), voir gtm-chat-adaptateur */
function clients(){try{return Array.isArray(CLIENTS)?CLIENTS:[];}catch(e){return [];}}
function say(t){try{if(typeof toast==='function')toast(t);}catch(e){globalThis.__mgtC&&globalThis.__mgtC(353,e)}}
function uuid(){try{return crypto.randomUUID();}catch(e){return 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g,function(){return (__mgtAlea()*16|0).toString(16);});}}
function lsGet(k,d){try{var v=JSON.parse(localStorage.getItem(k)||'null');return v==null?d:v;}catch(e){return d;}}
function lsSet(k,v){try{localStorage.setItem(k,JSON.stringify(v));}catch(e){globalThis.__mgtC&&globalThis.__mgtC(354,e)}}
function enLigne(){return navigator.onLine!==false;}
async function q(p){var r=await p;if(r&&r.error)throw r.error;return r?r.data:null;}
function $(id){return document.getElementById(id);}
function hm(ts){var d=new Date(ts);return ('0'+d.getHours()).slice(-2)+':'+('0'+d.getMinutes()).slice(-2);}
function jour(ts){var d=new Date(ts),a=new Date(),hier=new Date(Date.now()-864e5),k=function(x){return x.toDateString();};
  return k(d)===k(a)?'Aujourd’hui':k(d)===k(hier)?'Hier':d.toLocaleDateString('fr-FR',{weekday:'long',day:'2-digit',month:'2-digit'});}
function nomSalon(s){if(!s)return '';if(s.type!=='prive')return s.nom;var o=String(s.cle_prive||'').split('|').filter(function(x){return x&&x!==S.me;})[0];return S.annu[o]||'Membre';}
function gere(){var u=window.CRM_USER;return !!(u&&(u.is_super||u.is_admin));}
function salon(id){return S.salons.find(function(s){return s.id===id;})||null;}
function totalNonLus(){return S.salons.reduce(function(a,s){return a+(S.nonlus[s.id]||0);},0);}
function nomClient(id){var c=clients().find(function(x){return String(x[fields.id])===String(id);});return c?String(c[fields.name]||''):null;}

/* ---------- chargement ---------- */
async function charger(){
  var cl=S.cl;var A=await q(cl.rpc('mgt_chat_annuaire'));S.annu={};(A||[]).forEach(function(x){S.annu[x.user_id]=x.nom;});
  if(!S.annu[S.me]){S.pret=false;peindre();return false;}
  var L=await q(cl.from('mgt_chat_salons').select('id,nom,type,tous,cle_prive,archive,ordre').order('ordre',{ascending:true}));
  /* la base ne renvoie que les salons accessibles (RLS) ; Superviseur / Admin reçoivent aussi les salons archivés (gestion) */
  S.salonsTous=L||[];S.salons=S.salonsTous.filter(function(s){return !s.archive;});if(gere())await chargerMembres();
  await nonLus();return true;}
async function chargerMembres(){S.membres=(await q(S.cl.from('mgt_chat_membres').select('salon_id,user_id,actif')))||[];}
async function nonLus(){var N=await q(S.cl.rpc('mgt_chat_non_lus'));S.nonlus={};(N||[]).forEach(function(x){S.nonlus[x.salon_id]=+x.n;});
  if(S.ouvert&&S.cur&&document.visibilityState!=='hidden')S.nonlus[S.cur]=0;}
var SEL='id,salon_id,auteur,auteur_nom,texte,client_id,created_at,modifie_le,retire';
async function chargerMessages(sid,avant){
  var r=S.cl.from('mgt_chat_messages').select(SEL).eq('salon_id',sid);if(avant)r=r.lt('created_at',avant);
  var L=(await q(r.order('created_at',{ascending:false}).limit(LIM)))||[];S.plus[sid]=L.length===LIM;
  fusion(sid,L);await chargerPieces(L.map(function(m){return m.id;}));return L.length;}
/* ---------- pièces jointes ---------- */
var TYPES={jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',pdf:'application/pdf',doc:'application/msword',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls:'application/vnd.ms-excel',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'};
function mimeDe(f){var e=String(f.name||'').split('.').pop().toLowerCase(),t=String(f.type||'').toLowerCase();if(t==='image/jpg')t='image/jpeg';
  var ok=Object.keys(TYPES).map(function(k){return TYPES[k];});return ok.indexOf(t)>=0?t:(TYPES[e]||null);}
function taille(n){return n>=1048576?(n/1048576).toFixed(1).replace('.',',')+' Mo':Math.max(1,Math.round(n/1024))+' Ko';}
function nomSur(n){return String(n||'fichier').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^A-Za-z0-9._-]+/g,'_').replace(/^_+|_+$/g,'').slice(-80)||'fichier';}
function estImage(t){return t==='image/jpeg'||t==='image/png';}
/* photo : réduite à 1 600 px de large au plus, JPEG qualité 0,82 ; gardée telle quelle si la réduction n'apporte rien */
function reduire(f,mime){return new Promise(function(ok){if(!estImage(mime)){ok({blob:f,mime:mime,nom:f.name});return;}var u=URL.createObjectURL(f),im=new Image();
  im.onload=function(){try{var k=Math.min(1,1600/Math.max(im.naturalWidth,im.naturalHeight)),w=Math.round(im.naturalWidth*k),hh=Math.round(im.naturalHeight*k),cv=document.createElement('canvas');cv.width=w;cv.height=hh;
      var x=cv.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,w,hh);x.drawImage(im,0,0,w,hh);URL.revokeObjectURL(u);
      cv.toBlob(function(b){if(b&&b.size<f.size)ok({blob:b,mime:'image/jpeg',nom:String(f.name||'photo').replace(/\.[^.]+$/,'')+'.jpg'});else ok({blob:f,mime:mime,nom:f.name});},'image/jpeg',0.82);}
    catch(e){URL.revokeObjectURL(u);ok({blob:f,mime:mime,nom:f.name});}};
  im.onerror=function(){URL.revokeObjectURL(u);ok({blob:f,mime:mime,nom:f.name});};im.src=u;});}
async function ajouterFichiers(liste){var err=[];for(var i=0;i<liste.length;i++){var f=liste[i];
    if(S.fichiers.length>=MAXF){err.push(MAXF+' fichiers par message au plus.');break;}
    var mime=mimeDe(f);if(!mime){err.push('« '+f.name+' » : type non autorisé (photos JPG / PNG, PDF, Word, Excel).');continue;}
    var r=await reduire(f,mime);if(r.blob.size>MAXO){err.push('« '+f.name+' » : fichier trop lourd ('+taille(r.blob.size)+', maximum 3 Mo).');continue;}
    S.fichiers.push({id:uuid(),blob:r.blob,mime:r.mime,nom:r.nom,taille:r.blob.size,apercu:estImage(r.mime)?URL.createObjectURL(r.blob):null});}
  if(err.length)erreur(err.join(' '));peindre();}
async function chargerPieces(ids){ids=(ids||[]).filter(function(id){return !S.piecesVues[id];});if(!ids.length||!S.cl)return;
  try{for(var i=0;i<ids.length;i+=40){var part=ids.slice(i,i+40),L=(await q(S.cl.from('mgt_chat_pieces').select('id,message_id,nom,type_mime,taille,chemin,statut').in('message_id',part).eq('statut','ok')))||[];
      part.forEach(function(id){S.piecesVues[id]=1;S.pieces[id]=[];});L.forEach(function(p){S.pieces[p.message_id].push(p);});}}catch(e){globalThis.__mgtC&&globalThis.__mgtC(355,e)}}
function piecesDuSalon(sid){return (S.msgs[sid]||[]).filter(function(m){return !m.retire&&!m._attente;}).map(function(m){return m.id;});}
async function urlDe(p){if(S.urls[p.id])return S.urls[p.id];var r=await S.cl.storage.from(BUCKET).download(p.chemin);if(r.error)throw r.error;S.urls[p.id]=URL.createObjectURL(r.data);return S.urls[p.id];}
function apercus(){document.querySelectorAll('#mgtChat img[data-mc-src]').forEach(function(im){var id=im.dataset.mcSrc,p=trouverPiece(id);if(!p)return;im.removeAttribute('data-mc-src');
  urlDe(p).then(function(u){im.src=u;im.classList.add('pret');}).catch(function(){im.alt='aperçu indisponible';});});}
function trouverPiece(id){for(var k in S.pieces){var p=(S.pieces[k]||[]).find(function(x){return x.id===id;});if(p)return p;}return null;}
async function ouvrirPiece(id){var p=trouverPiece(id);if(!p)return;try{var u=await urlDe(p);
    if(estImage(p.type_mime)){var lb=document.createElement('div');lb.id='mcLb';lb.setAttribute('role','dialog');lb.setAttribute('aria-label',p.nom);
      lb.innerHTML='<img alt="'+h(p.nom)+'" src="'+u+'"><div class="mcLbBar"><span>'+h(p.nom)+' · '+taille(p.taille)+'</span><a href="'+u+'" download="'+h(p.nom)+'">Télécharger</a><button type="button">Fermer</button></div>';
      lb.onclick=function(e){if(e.target.tagName!=='A')lb.remove();};document.body.appendChild(lb);return;}
    var a=document.createElement('a');a.href=u;a.download=p.nom;if(p.type_mime==='application/pdf'){a.target='_blank';a.rel='noopener';a.removeAttribute('download');}
    document.body.appendChild(a);a.click();a.remove();}catch(e){erreur('Fichier indisponible : '+(e&&e.message||e));}}
async function chargerEspace(){try{var r=await q(S.cl.rpc('mgt_chat_espace'));S.espace=r&&r[0]?{u:+r[0].utilise,p:+r[0].plafond}:null;}catch(e){S.espace=null;}return S.espace;}
function fusion(sid,L){var m=S.msgs[sid]||[],by={};m.forEach(function(x){by[x.id]=x;});L.forEach(function(x){by[x.id]=x;});
  S.msgs[sid]=Object.keys(by).map(function(k){return by[k];}).sort(function(a,b){return a.created_at<b.created_at?-1:a.created_at>b.created_at?1:0;});}
async function marquerLu(sid){var m=(S.msgs[sid]||[]).filter(function(x){return !x._attente;}),d=m.length?m[m.length-1].created_at:null;S.nonlus[sid]=0;if(!d)return;
  try{var u=await q(S.cl.from('mgt_chat_lus').update({dernier_lu:d}).eq('salon_id',sid).eq('user_id',S.me).lt('dernier_lu',d).select('salon_id'));
    if(!u||!u.length){var ex=await q(S.cl.from('mgt_chat_lus').select('salon_id').eq('salon_id',sid).eq('user_id',S.me));if(!ex||!ex.length)await q(S.cl.from('mgt_chat_lus').insert({salon_id:sid,user_id:S.me,dernier_lu:d}).select('salon_id'));}}catch(e){globalThis.__mgtC&&globalThis.__mgtC(356,e)}}

/* ---------- direct (Realtime) et secours (vérification périodique) ---------- */
function abonner(){try{if(S.chan)return;S.chan=S.cl.channel('mgt_chat_v1').on('postgres_changes',{event:'*',schema:'public',table:'mgt_chat_messages'},function(p){recu(p);})
  .subscribe(function(st){S.rt=st==='SUBSCRIBED';peindreEtat();});}catch(e){S.rt=false;}}
function recu(p){var m=p&&p.new;if(!m||!m.id||!m.salon_id)return;var s=salon(m.salon_id);
  if(!s){charger().then(function(){peindre();}).catch(function(){});return;}
  var deja=(S.msgs[m.salon_id]||[]).some(function(x){return x.id===m.id&&!x._attente;});fusion(m.salon_id,[m]);
  var vu=S.ouvert&&S.cur===m.salon_id&&S.vue==='salon'&&document.visibilityState!=='hidden';
  if(!deja&&p.eventType!=='UPDATE'&&m.auteur!==S.me&&!m.retire){if(vu)marquerLu(m.salon_id);else{S.nonlus[m.salon_id]=(S.nonlus[m.salon_id]||0)+1;if(!S.ouvert)say('💬 '+(m.auteur_nom||'Message')+' · '+nomSalon(s));}}
  if(!m.retire&&!S.piecesVues[m.id]){chargerPieces([m.id]).then(function(){peindre();});return;}
  peindre();}
async function verifier(){if(!S.pret||S.busy||!enLigne())return;S.busy=true;
  try{await envoyerAttente();await nonLus();if(S.ouvert&&S.cur){var m=(S.msgs[S.cur]||[]).filter(function(x){return !x._attente;}),d=m.length?m[m.length-1].created_at:null;
      var r=S.cl.from('mgt_chat_messages').select(SEL).eq('salon_id',S.cur);if(d)r=r.gte('created_at',new Date(new Date(d).getTime()-2*60000).toISOString());
      fusion(S.cur,(await q(r.order('created_at',{ascending:false}).limit(LIM)))||[]);await chargerPieces(piecesDuSalon(S.cur));if(S.vue==='salon'&&document.visibilityState!=='hidden')await marquerLu(S.cur);}
    S.erreur=null;}catch(e){S.erreur=String(e&&e.message||e);}finally{S.busy=false;peindre();}}
function planifier(){clearInterval(S.timer);S.timer=setInterval(function(){if(!S.rt||S.ouvert)verifier();},POLL);}

/* ---------- envoi, attente hors ligne, modification, retrait ---------- */
async function envoyer(){var t=$('mcTexte'),txt=(t.value||'').trim();if(S.fichiers.length&&S.cur)return envoyerFichiers(txt);if(!txt||!S.cur)return;if(txt.length>4000){erreur('Message trop long (4 000 caractères au plus).');return;}
  var m={id:uuid(),salon_id:S.cur,texte:txt,client_id:S.clientSel||null};t.value='';S.clientSel=null;brouillon(S.cur,'');
  var A=lsGet(KA,[]);A.push(m);lsSet(KA,A);fusion(S.cur,[Object.assign({auteur:S.me,auteur_nom:S.annu[S.me],created_at:new Date().toISOString(),_attente:true},m)]);peindre();
  await envoyerAttente();}
/* fichiers : 1) pièces déclarées (plafond vérifié par la base) 2) fichiers déposés 3) pièces « ok » 4) message publié (attend si le réseau coupe) */
async function envoyerFichiers(txt){if(S.envoiFichiers)return;if(!enLigne()){erreur('Hors ligne : les fichiers ne peuvent pas être envoyés. Le texte seul peut partir plus tard.');return;}
  if(txt.length>4000){erreur('Message trop long (4 000 caractères au plus).');return;}
  var F=S.fichiers.slice(),tot=F.reduce(function(a,f){return a+f.taille;},0),sid=S.cur,mid=uuid(),cli=S.clientSel||null;
  var E=await chargerEspace();if(E&&E.u+tot>E.p){erreur('Plafond de 200 Mo atteint : envoi de fichiers bloqué (le texte reste possible). Prévenez le Superviseur.');return;}
  S.envoiFichiers={n:0,t:F.length};peindre();var faits=[];
  try{for(var i=0;i<F.length;i++){var f=F[i],chemin=sid+'/'+mid+'/'+f.id+'-'+nomSur(f.nom);S.envoiFichiers.n=i;peindreProgression();
      await q(S.cl.from('mgt_chat_pieces').insert({id:f.id,message_id:mid,salon_id:sid,nom:f.nom,type_mime:f.mime,taille:f.taille,chemin:chemin}).select('id'));
      var up=await S.cl.storage.from(BUCKET).upload(chemin,f.blob,{contentType:f.mime,upsert:false});if(up.error)throw up.error;
      var ok=await q(S.cl.from('mgt_chat_pieces').update({statut:'ok'}).eq('id',f.id).select('id,message_id,nom,type_mime,taille,chemin,statut'));faits=faits.concat(ok||[]);}}
  catch(e){S.envoiFichiers=null;var m=String(e&&e.message||e);erreur(/plafond/i.test(m)?'Plafond de 200 Mo atteint : envoi de fichiers bloqué (le texte reste possible). Prévenez le Superviseur.':'Envoi des fichiers impossible : '+m+' — rien n’a été publié.');peindre();return;}
  S.pieces[mid]=faits;S.piecesVues[mid]=1;faits.forEach(function(p){var f=F.find(function(x){return x.id===p.id;});if(f&&f.apercu)S.urls[p.id]=f.apercu;});
  S.fichiers=[];S.envoiFichiers=null;var t=$('mcTexte');if(t)t.value='';S.clientSel=null;brouillon(sid,'');
  var m={id:mid,salon_id:sid,texte:txt||('📎 '+F.map(function(f){return f.nom;}).join(', ')).slice(0,4000),client_id:cli};
  var A=lsGet(KA,[]);A.push(m);lsSet(KA,A);fusion(sid,[Object.assign({auteur:S.me,auteur_nom:S.annu[S.me],created_at:new Date().toISOString(),_attente:true},m)]);peindre();
  await envoyerAttente();E=await chargerEspace();if(E&&E.u>=0.9*E.p)say('Pièces jointes : '+taille(E.u)+' utilisés sur 200 Mo (plus de 90 %).');}
function peindreProgression(){var b=$('mcProg');if(b&&S.envoiFichiers)b.textContent='Envoi des fichiers… '+(S.envoiFichiers.n+1)+' / '+S.envoiFichiers.t;}
async function envoyerAttente(){if(!enLigne()||!S.cl)return;var A=lsGet(KA,[]);if(!A.length)return;var reste=[];
  for(var i=0;i<A.length;i++){var m=A[i];try{var r=await q(S.cl.from('mgt_chat_messages').insert(m).select(SEL));(S.msgs[m.salon_id]||[]).forEach(function(x){if(x.id===m.id)delete x._attente;});fusion(m.salon_id,r||[]);}
    catch(e){if(e&&(e.code==='23505'||/duplicate/i.test(e.message||''))){(S.msgs[m.salon_id]||[]).forEach(function(x){if(x.id===m.id)delete x._attente;});continue;}
      if(e&&(e.code==='42501'||/row-level|violates/i.test(e.message||''))){S.msgs[m.salon_id]=(S.msgs[m.salon_id]||[]).filter(function(x){return x.id!==m.id;});erreur('Message refusé : vous n’avez pas accès à ce salon.');continue;}
      reste.push(m);}}
  lsSet(KA,reste);if(S.cur&&!reste.length)marquerLu(S.cur);peindre();}
async function modifier(id,txt){txt=(txt||'').trim();if(!txt)return;try{var r=await q(S.cl.from('mgt_chat_messages').update({texte:txt}).eq('id',id).select(SEL));fusion(S.cur,r||[]);S.edit=null;peindre();}
  catch(e){erreur(/15 minutes/.test(e&&e.message||'')?'Modification possible pendant 15 minutes seulement.':'Modification impossible : '+(e&&e.message||e));}}
async function retirer(id){if(!await MGT_DLG.confirmer('Retirer ce message ? Il sera masqué pour tous (il reste conservé dans la base).'))return;
  try{var r=await q(S.cl.from('mgt_chat_messages').update({retire:true}).eq('id',id).select(SEL));fusion(S.cur,r||[]);peindre();}catch(e){erreur('Retrait impossible : '+(e&&e.message||e));}}
function brouillon(sid,v){var B=lsGet(KB,{});if(v)B[sid]=v;else delete B[sid];lsSet(KB,B);}
function erreur(t){S.msgErr=t;peindre();setTimeout(function(){if(S.msgErr===t){S.msgErr=null;peindre();}},6000);}

/* ---------- ouverture d'un salon, privé, fiche client ---------- */
async function ouvrirSalon(sid){if(S.cur!==sid){S.fichiers.forEach(function(f){if(f.apercu&&!Object.keys(S.urls).some(function(k){return S.urls[k]===f.apercu;}))URL.revokeObjectURL(f.apercu);});S.fichiers=[];}S.cur=sid;S.vue='salon';S.edit=null;S.clientSel=null;peindre();
  try{if(!S.msgs[sid])await chargerMessages(sid);await marquerLu(sid);}catch(e){erreur('Lecture impossible : '+(e&&e.message||e));}peindre();
  var t=$('mcTexte');if(t){t.value=lsGet(KB,{})[sid]||'';if(matchMedia('(pointer:fine)').matches)t.focus();}}
async function nouveauPrive(uid){try{var sid=await q(S.cl.rpc('mgt_chat_prive',{p_autre:uid}));await charger();await ouvrirSalon(sid);}catch(e){erreur('Conversation impossible : '+(e&&e.message||e));}}
function ouvrirFiche(cid){if(!nomClient(cid)){say('Fiche client non accessible avec votre compte.');return;}fermer();try{if(typeof openModule==='function')openModule('clients');}catch(e){globalThis.__mgtC&&globalThis.__mgtC(357,e)}
  setTimeout(function(){try{openClientById(cid);}catch(e){say('Fiche client introuvable.');}},60);}

/* ---------- gestion des salons (Superviseur / Admin) ---------- */
async function creerSalon(nom){nom=(nom||'').trim();if(!nom)return;try{await q(S.cl.from('mgt_chat_salons').insert({nom:nom,type:'salon',ordre:50}).select('id'));await charger();peindre();}catch(e){erreur('Création impossible : '+(e&&e.message||e));}}
async function basculerMembre(sid,uid,on){var ex=S.membres.find(function(m){return m.salon_id===sid&&m.user_id===uid;});
  try{if(ex)await q(S.cl.from('mgt_chat_membres').update({actif:on,modifie_le:new Date().toISOString()}).eq('salon_id',sid).eq('user_id',uid).select('salon_id'));
    else await q(S.cl.from('mgt_chat_membres').insert({salon_id:sid,user_id:uid,actif:on}).select('salon_id'));await chargerMembres();}catch(e){erreur('Modification impossible : '+(e&&e.message||e));}peindre();}
async function archiver(sid,on){if(on&&!await MGT_DLG.confirmer('Archiver ce salon ? Il disparaît pour tous ; ses messages sont conservés.'))return;
  try{await q(S.cl.from('mgt_chat_salons').update({archive:on}).eq('id',sid).select('id'));await charger();if(S.cur===sid&&on)S.cur=null;}catch(e){erreur('Modification impossible : '+(e&&e.message||e));}peindre();}

/* ---------- affichage ---------- */
function bulle(){var b=$('mgtChatBulle');if(!b){b=document.createElement('button');b.type='button';b.id='mgtChatBulle';b.setAttribute('aria-label','Chat de l’équipe');b.onclick=function(){S.ouvert?fermer():ouvrir();};document.body.appendChild(b);}
  b.hidden=!S.pret;var n=totalNonLus();b.innerHTML='<span aria-hidden="true">💬</span>'+(n?'<span class="mcNb">'+(n>99?'99+':n)+'</span>':'');b.title=n?n+' message(s) non lu(s)':'Chat de l’équipe';}
function ouvrir(){S.ouvert=true;if(!S.cur||!salon(S.cur)){S.vue='liste';}peindre();if(S.cur&&S.vue==='salon')ouvrirSalon(S.cur);verifier();}
function fermer(){var t=$('mcTexte');if(t&&S.cur)brouillon(S.cur,t.value);S.ouvert=false;S.gestion=false;var p=$('mgtChat');if(p)p.remove();bulle();}
function peindreEtat(){var e=$('mcEtat');if(!e)return;var on=enLigne();e.className='mcEtat '+(on?(S.rt?'ok':'secours'):'off');var court=!matchMedia('(min-width:760px)').matches;e.textContent=on?(S.rt?'● en direct':(court?'● en ligne':'● en ligne (vérification toutes les 30 s)')):'● hors ligne';e.title=on&&!S.rt?'Direct indisponible : vérification des messages toutes les 30 secondes':'';}
function listeHtml(){var sal=S.salons.filter(function(s){return s.type!=='prive';}),pri=S.salons.filter(function(s){return s.type==='prive';}).sort(function(a,b){return nomSalon(a).localeCompare(nomSalon(b),'fr');});
  var li=function(s){var n=S.nonlus[s.id]||0;return '<button type="button" class="mcSal'+(s.id===S.cur?' on':'')+'" data-mc-salon="'+s.id+'"><span>'+(s.type==='prive'?'@ ':'# ')+h(nomSalon(s))+'</span>'+(n?'<b class="mcNb">'+n+'</b>':'')+'</button>';};
  return '<div class="mcTitre">Salons</div>'+sal.map(li).join('')+'<div class="mcTitre">Privés</div>'+pri.map(li).join('')+'<button type="button" class="mcSal mcNouveau" data-mc="prive">+ Nouveau message privé</button>'
    +(gere()?'<button type="button" class="mcSal mcNouveau" data-mc="gestion">⚙ Gérer les salons</button>':'');}
function messagesHtml(){var s=salon(S.cur);if(!s)return '<p class="mcVide">Choisissez un salon.</p>';var L=S.msgs[S.cur]||[],out='',j='';
  if(S.plus[S.cur])out+='<button type="button" class="mcPlus" data-mc="plus">↑ Messages plus anciens</button>';
  if(!L.length)out+='<p class="mcVide">Aucun message pour l’instant.</p>';
  L.forEach(function(m){var dj=jour(m.created_at);if(dj!==j){j=dj;out+='<div class="mcJour">'+h(dj)+'</div>';}var moi=m.auteur===S.me,age=(Date.now()-new Date(m.created_at).getTime())/60000;
    out+='<div class="mcMsg'+(moi?' moi':'')+(m.retire?' retire':'')+'" data-mc-id="'+m.id+'"><div class="mcAut">'+h(moi?'Vous':(m.auteur_nom||S.annu[m.auteur]||'Membre'))+' · '+hm(m.created_at)+(m.modifie_le&&!m.retire?' · modifié':'')+(m._attente?' · ⏳ en attente d’envoi':'')+'</div>';
    if(m.retire)out+='<div class="mcTxt"><i>message retiré</i></div>';
    else if(S.edit===m.id)out+='<textarea class="mcEditT" id="mcEditT" maxlength="4000">'+h(m.texte)+'</textarea><div class="mcAct"><button type="button" data-mc="editok">Enregistrer</button><button type="button" data-mc="editno">Annuler</button></div>';
    else{out+='<div class="mcTxt">'+h(m.texte).replace(/\n/g,'<br>')+'</div>';
      var P=S.pieces[m.id]||[];if(P.length){out+='<div class="mcPieces">'+P.map(function(p){return estImage(p.type_mime)
          ?'<button type="button" class="mcImg" data-mc-piece="'+p.id+'" aria-label="Agrandir '+h(p.nom)+'"><img alt="'+h(p.nom)+'"'+(S.urls[p.id]?' class="pret" src="'+S.urls[p.id]+'"':' data-mc-src="'+p.id+'"')+'></button>'
          :'<button type="button" class="mcFic" data-mc-piece="'+p.id+'">'+(p.type_mime==='application/pdf'?'📄':/sheet|excel/.test(p.type_mime)?'📊':'📝')+' '+h(p.nom)+' · '+taille(p.taille)+'</button>';}).join('')+'</div>';}
      if(m.client_id){var nc=nomClient(m.client_id);out+=nc?'<button type="button" class="mcFiche" data-mc-fiche="'+h(m.client_id)+'">↪ Fiche : '+h(nc)+'</button>':'<span class="mcFiche mcRestreint">↪ fiche client (accès restreint)</span>';}
      if(moi&&!m._attente)out+='<div class="mcAct">'+(age<EDIT_MIN?'<button type="button" data-mc-edit="'+m.id+'">Modifier</button>':'')+'<button type="button" data-mc-ret="'+m.id+'">Retirer</button></div>';}
    out+='</div>';});
  return out;}
function gestionHtml(){var T=(S.salonsTous||[]).filter(function(s){return s.type==='salon';}),U=Object.keys(S.annu).sort(function(a,b){return S.annu[a].localeCompare(S.annu[b],'fr');});
  var E=S.espace,pc=E?Math.min(100,Math.round(E.u/E.p*100)):null,jauge=E?'<div class="mcJauge'+(pc>=90?' alerte':'')+'"><div class="mcJaugeT">Pièces jointes : '+taille(E.u).replace(' Ko',' Ko')+' / 200 Mo ('+pc+' %)'+(pc>=100?' — envoi de fichiers bloqué':pc>=90?' — bientôt plein':'')+'</div><div class="mcJaugeB"><span style="width:'+pc+'%"></span></div></div>':'';
  return '<div class="mcGest">'+jauge+'<p class="mcAide">Général est ouvert à tous. Pour les autres salons, cochez les membres. Superviseur et Admin voient tous les salons (jamais les messages privés).</p>'
    +T.map(function(s){return '<fieldset class="mcG'+(s.archive?' arch':'')+'"><legend># '+h(s.nom)+(s.archive?' (archivé)':'')+'</legend>'
      +(s.tous?'<p class="mcAide">Tous les comptes actifs.</p>':U.map(function(u){var m=S.membres.find(function(x){return x.salon_id===s.id&&x.user_id===u;});return '<label class="mcChk"><input type="checkbox" data-mc-mb="'+s.id+'|'+u+'"'+(m&&m.actif?' checked':'')+'> '+h(S.annu[u])+'</label>';}).join(''))
      +(s.tous?'':'<button type="button" data-mc-arch="'+s.id+'|'+(s.archive?'0':'1')+'">'+(s.archive?'Rétablir':'Archiver')+'</button>')+'</fieldset>';}).join('')
    +'<div class="mcNew"><input id="mcNomSalon" maxlength="60" placeholder="Nom du nouveau salon"><button type="button" data-mc="creer">Créer</button></div></div>';}
function priveHtml(){return '<div class="mcGest"><p class="mcAide">Écrire en privé à :</p>'+Object.keys(S.annu).filter(function(u){return u!==S.me;}).sort(function(a,b){return S.annu[a].localeCompare(S.annu[b],'fr');})
  .map(function(u){return '<button type="button" class="mcSal" data-mc-prive="'+u+'">@ '+h(S.annu[u])+'</button>';}).join('')+'</div>';}
function clientPickHtml(){return '<div class="mcPick" id="mcPick"><input id="mcPickQ" placeholder="Rechercher un client…" autocomplete="off"><div id="mcPickL"></div><button type="button" data-mc="pickno">Fermer</button></div>';}
function pickListe(){var v=String(($('mcPickQ')||{}).value||'').toLowerCase().trim(),L=clients().filter(function(c){return !v||String(c[fields.name]||'').toLowerCase().indexOf(v)>=0;}).slice(0,30);
  var e=$('mcPickL');if(e)e.innerHTML=L.map(function(c){return '<button type="button" class="mcSal" data-mc-pick="'+h(c[fields.id])+'">'+h(c[fields.name])+'</button>';}).join('')||'<p class="mcVide">Aucun client.</p>';}
function peindre(){bulle();if(!S.ouvert)return;var p=$('mgtChat');
  if(!p){p=document.createElement('aside');p.id='mgtChat';p.setAttribute('role','dialog');p.setAttribute('aria-label','Chat de l’équipe');document.body.appendChild(p);brancher(p);}
  var t=$('mcTexte'),garde=t?t.value:null,s=salon(S.cur),corps,titre;
  if(S.gestion){titre='Gérer les salons';corps=gestionHtml();}else if(S.vue==='prive'){titre='Nouveau message privé';corps=priveHtml();}
  else if(S.vue==='salon'&&s){titre=(s.type==='prive'?'@ ':'# ')+nomSalon(s);corps='<div class="mcFil" id="mcFil">'+messagesHtml()+'</div>'
    +'<div class="mcSaisie">'+(S.clientSel?'<span class="mcChip">↪ '+h(nomClient(S.clientSel)||'client')+' <button type="button" data-mc="clino" aria-label="Retirer le lien client">×</button></span>':'')
    +(S.fichiers.length?'<div class="mcFics">'+S.fichiers.map(function(f){return '<span class="mcChip">'+(f.apercu?'🖼':'📎')+' '+h(f.nom)+' ('+taille(f.taille)+')'+(S.envoiFichiers?'':' <button type="button" data-mc-fx="'+f.id+'" aria-label="Retirer ce fichier">×</button>')+'</span>';}).join('')+'</div>':'')
    +(S.envoiFichiers?'<div class="mcProg" id="mcProg" role="status">Envoi des fichiers… '+(S.envoiFichiers.n+1)+' / '+S.envoiFichiers.t+'</div>':'')
    +'<textarea id="mcTexte" rows="2" maxlength="4000" placeholder="Écrire un message…"></textarea><input type="file" id="mcFichier" multiple hidden accept="image/jpeg,image/png,image/*,.jpg,.jpeg,.png,.pdf,.doc,.docx,.xls,.xlsx"><div class="mcBtns"><button type="button" data-mc="fichier" title="Joindre un fichier (photo, PDF, Word, Excel ; 3 Mo au plus)">📎 Fichier</button><button type="button" data-mc="client" title="Lier une fiche client">👤 Client</button><button type="button" class="ok" data-mc="envoyer">Envoyer</button></div></div>';}
  else{titre='Chat MGT';corps='<p class="mcVide">Choisissez un salon.</p>';}
  var large=matchMedia('(min-width:760px)').matches;
  p.innerHTML='<div class="mcHead">'+((!large&&(S.vue!=='liste'||S.gestion))?'<button type="button" data-mc="retour" aria-label="Retour">‹</button>':'')+'<strong>'+h(titre)+'</strong><span id="mcEtat"></span><button type="button" data-mc="fermer" aria-label="Fermer">✕</button></div>'
    +(enLigne()?'':'<div class="mcBandeau">Hors ligne : chat indisponible. Vos messages partiront au retour du réseau.</div>')+(S.msgErr?'<div class="mcErr" role="alert">'+h(S.msgErr)+'</div>':'')
    +'<div class="mcCorps'+(large?' large':'')+(S.vue==='liste'&&!S.gestion?' liste':'')+'"><nav class="mcListe">'+listeHtml()+'</nav><section class="mcConv">'+corps+'</section></div>';
  peindreEtat();var nt=$('mcTexte');if(nt){nt.value=garde!=null?garde:(lsGet(KB,{})[S.cur]||'');}var f=$('mcFil');if(f&&!S.garderDefil)f.scrollTop=f.scrollHeight;S.garderDefil=false;apercus();}
function brancher(p){
  p.addEventListener('click',async function(e){var b=e.target.closest('button');if(!b)return;var d=b.dataset;
    if(d.mcSalon){S.gestion=false;ouvrirSalon(d.mcSalon);return;}if(d.mcPrive){S.gestion=false;nouveauPrive(d.mcPrive);return;}if(d.mcFiche){ouvrirFiche(d.mcFiche);return;}
    if(d.mcEdit){S.edit=d.mcEdit;peindre();var x=$('mcEditT');if(x)x.focus();return;}if(d.mcRet){retirer(d.mcRet);return;}
if(d.mcArch){var z=d.mcArch.split('|');archiver(z[0],z[1]==='1');return;}
    if(d.mcPiece){ouvrirPiece(d.mcPiece);return;}if(d.mcFx){var fx=S.fichiers.find(function(x){return x.id===d.mcFx;});S.fichiers=S.fichiers.filter(function(x){return x.id!==d.mcFx;});if(fx&&fx.apercu)URL.revokeObjectURL(fx.apercu);peindre();return;}
    if(d.mcPick){S.clientSel=d.mcPick;var pk=$('mcPick');if(pk)pk.remove();peindre();return;}
    switch(d.mc){case 'fermer':fermer();break;case 'retour':S.gestion=false;S.vue='liste';peindre();break;case 'envoyer':envoyer();break;
      case 'plus':S.garderDefil=true;try{await chargerMessages(S.cur,(S.msgs[S.cur]||[])[0].created_at);}catch(x){globalThis.__mgtC&&globalThis.__mgtC(358,x)}peindre();break;
      case 'prive':S.gestion=false;S.vue='prive';peindre();break;case 'gestion':S.gestion=true;S.vue='gestion';await chargerMembres().catch(function(){});await chargerEspace();peindre();break;
      case 'fichier':if(!S.envoiFichiers){var fi=$('mcFichier');if(fi){fi.value='';fi.click();}}break;
      case 'creer':creerSalon(($('mcNomSalon')||{}).value);break;case 'editok':modifier(S.edit,($('mcEditT')||{}).value);break;case 'editno':S.edit=null;peindre();break;
      case 'client':if(!$('mcPick')){var c=p.querySelector('.mcSaisie');c.insertAdjacentHTML('beforebegin',clientPickHtml());pickListe();$('mcPickQ').focus();}break;
      case 'pickno':var pk2=$('mcPick');if(pk2)pk2.remove();break;case 'clino':S.clientSel=null;peindre();break;}});
  p.addEventListener('change',function(e){var c=e.target;if(c.id==='mcFichier'&&c.files&&c.files.length){var t=$('mcTexte');if(t&&S.cur)brouillon(S.cur,t.value);ajouterFichiers([].slice.call(c.files));return;}if(c.dataset&&c.dataset.mcMb){var a=c.dataset.mcMb.split('|');basculerMembre(a[0],a[1],c.checked);}});
  p.addEventListener('input',function(e){if(e.target.id==='mcPickQ')pickListe();if(e.target.id==='mcTexte'&&S.cur)brouillon(S.cur,e.target.value);});
  p.addEventListener('keydown',function(e){if(e.target.id==='mcTexte'&&e.key==='Enter'&&!e.shiftKey&&matchMedia('(pointer:fine)').matches){e.preventDefault();envoyer();}if(e.key==='Escape'){var lb=$('mcLb');if(lb){lb.remove();return;}var pk=$('mcPick');if(pk)pk.remove();else fermer();}});}

/* ---------- démarrage ---------- */
async function demarrer(){var u=window.CRM_USER,cl=client();if(!u||!u.user_id||!cl)return false;S.cl=cl;S.me=String(u.user_id);
  try{if(!(await charger()))return false;S.pret=true;if(gere()){chargerEspace().then(function(E){if(E&&E.u>=0.9*E.p&&!S.avis90){S.avis90=true;say('Chat : pièces jointes '+taille(E.u)+' sur 200 Mo (plus de 90 %).');}});}abonner();planifier();bulle();await envoyerAttente();return true;}catch(e){S.pret=false;S.erreur=String(e&&e.message||e);bulle();return false;}}
document.addEventListener('mgt-crm-user-ready',function(){setTimeout(demarrer,3000);});
window.addEventListener('online',function(){peindre();setTimeout(verifier,1500);});window.addEventListener('offline',function(){peindre();});
document.addEventListener('visibilitychange',function(){if(document.visibilityState==='visible'&&S.pret)verifier();});
window.MGT_CHAT={version:VERSION,demarrer:demarrer,verifier:verifier,ouvrir:ouvrir,fermer:fermer,etat:function(){return S;},_recu:recu,_ajouterFichiers:ajouterFichiers,espace:chargerEspace};
})();
