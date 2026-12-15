/* =====================================================================
   SYNCHRONISATION : CRM Supabase (application de l'associé) -> CRM MGT de GTM (Firebase)
   ---------------------------------------------------------------------
   Sens unique : on LIT Supabase, on n'y écrit jamais.
   - Réservé au compte Administrateur / Développeur (sysadmin) : lui seul voit le réglage et lance la synchronisation.
   - Réglages (Paramètres › Synchronisation) : adresse du projet, clé publique, identifiant et mot de passe d'un compte
     de son CRM, enregistrés sur l'appareil de l'administrateur seulement (jamais dans Firebase, jamais dans le code).
   - Quand : à l'ouverture du CRM, puis toutes les 5 minutes tant qu'il est ouvert, et au retour sur l'écran.
   - Optimisé : seules les lignes modifiées depuis la dernière fois sont demandées (date de modification),
     et la base Firebase n'est réécrite qu'en UNE fois, seulement s'il y a du nouveau.
   - Fusion : pour chaque fiche, la version la plus récente gagne (Supabase ou GTM).
   - Tables : mgt_clients (fiches complètes : offres, planning, factures, sous-tâches…), crm_history, crm_settings,
     crm_tags, crm_history_tags, mgt_internal_tasks (tâches internes et modèles de tâches) ;
     fichiers de son stockage (PDF d'offres, pièces jointes des tâches) recopiés dans « fichiers » de GTM. Les comptes, rôles et équipes de son CRM ne sont pas repris (GTM a les siens).
   ===================================================================== */
(function(){
'use strict';
var CLE_CONFIG='gtm_sb_config';                 /* ancien emplacement (réglages partagés Firebase) : migré puis effacé */
var CLE_CONFIG_LOCAL='gtm_sb_config_v1';        /* compte Supabase : sur les appareils de l'administrateur seulement */
var CLE_CURSEUR='gtm_sb_curseurs_v1';           /* curseurs : sur cet appareil seulement */
var CLE_ETAT='gtm_sb_etat_v1';                  /* dernier résultat : sur cet appareil */
var PAGE=1000, INTERVALLE=5*60*1000;
/* réglages de son CRM à ne pas reprendre (synchronisation, appareil, migrations internes) */
var REGLAGES_EXCLUS=/sync|cursor|curseur|supabase|migration|device|last_|gtm_sb/i;
var enCours=false, jeton=null, jetonFin=0, derniere=0;

function lireLocal(k){try{return JSON.parse(localStorage.getItem(k)||'null');}catch(e){return null;}}
function ecrireLocal(k,v){try{localStorage.setItem(k,JSON.stringify(v));}catch(e){}}
/* Réservé au compte Administrateur / Développeur (profil sysadmin) : les autres comptes ne voient
   ni le réglage ni le compte Supabase, et ne lancent aucune synchronisation. */
function estAdministrateur(){ try{ var u=window.parent&&typeof window.parent.gtmCompteCourant==='function'&&window.parent.gtmCompteCourant(); return !!(u&&u.profil==='sysadmin'); }catch(e){ return false; } }
var migrationFaite=false;
function config(){
  if(!estAdministrateur()) return null;
  var c=lireLocal(CLE_CONFIG_LOCAL);
  if(!(c&&c.url&&c.key&&c.login&&c.pw)){
    /* ancien réglage enregistré dans les réglages partagés : copié sur cet appareil */
    try{ var v=(typeof dms!=='undefined')?dms._cache[CLE_CONFIG]:undefined; if(v===undefined){ var r=readArr('crm_settings').find(function(x){return x.key===CLE_CONFIG;}); v=r?r.value:undefined; } if(v){ c=JSON.parse(v); ecrireLocal(CLE_CONFIG_LOCAL,c); } }catch(e){}
  }
  effacerAncien();
  return (c&&c.url&&c.key&&c.login&&c.pw)?c:null;
}
/* retire le compte Supabase des réglages partagés (lisibles par les autres comptes MGT) */
function effacerAncien(){
  if(migrationFaite) return; 
  try{ if(!readArr('crm_settings').some(function(x){return x.key===CLE_CONFIG;})){ migrationFaite=true; return; } }catch(e){ return; }
  migrationFaite=true; try{ if(typeof dms!=='undefined') dms.delete(CLE_CONFIG).catch(function(){ migrationFaite=false; }); }catch(e){ migrationFaite=false; }
}
function peutEcrire(){try{return typeof window.CRM_CAN!=='function'||window.CRM_CAN('clients','edit');}catch(e){return true;}}
function peutRegler(){try{return typeof window.CRM_CAN!=='function'||window.CRM_CAN('settings','edit');}catch(e){return true;}}
function base(c){return String(c.url).replace(/\/+$/,'');}
function email(c){var l=String(c.login).trim().toLowerCase(); return l.indexOf('@')>=0?l:l+'@'+(c.domaine||'mgt.local');}
function tsMax(){var m='';for(var i=0;i<arguments.length;i++){var v=arguments[i]; if(v&&(!m||Date.parse(v)>Date.parse(m)||(Date.parse(v)===Date.parse(m)&&String(v).length>m.length))) m=String(v);} return m;}
/* les dates Supabase (2026-11-03T18:55:01.123456+00:00) et GTM (…Z) se comparent après conversion */
function t(v){if(!v) return 0; var n=Date.parse(v); return isNaN(n)?0:n;}

async function connexion(c){
  if(jeton&&Date.now()<jetonFin-60000) return jeton;
  var r=await fetch(base(c)+'/auth/v1/token?grant_type=password',{method:'POST',headers:{'apikey':c.key,'Content-Type':'application/json'},body:JSON.stringify({email:email(c),password:c.pw})});
  var j=null; try{j=await r.json();}catch(e){}
  if(!r.ok||!j||!j.access_token){ jeton=null; throw new Error(r.status===400||r.status===401?'Identifiant ou mot de passe refusé par le CRM Supabase.':'Connexion au CRM Supabase impossible ('+r.status+').'); }
  jeton=j.access_token; jetonFin=Date.now()+(j.expires_in||3600)*1000; return jeton;
}
/* lecture paginée d'une table ; filtre = texte PostgREST déjà encodé (ex. "updated_at=gt.2026…") */
async function lire(c, table, ordre, filtre){
  var tok=await connexion(c), out=[], depart=0;
  while(true){
    var url=base(c)+'/rest/v1/'+table+'?select=*'+(ordre?'&order='+ordre+'.asc':'')+(filtre?'&'+filtre:'')+'&limit='+PAGE+'&offset='+depart;
    var r=await fetch(url,{headers:{'apikey':c.key,'Authorization':'Bearer '+tok,'Accept':'application/json'}});
    if(r.status===404||r.status===400){ var m=''; try{m=(await r.json()).message||'';}catch(e){} if(/does not exist|schema cache|Could not find/i.test(m)) return null; throw new Error('Lecture '+table+' : '+(m||r.status)); }
    if(r.status===401){ jeton=null; throw new Error('Session du CRM Supabase expirée, nouvel essai à la prochaine synchronisation.'); }
    if(!r.ok) throw new Error('Lecture '+table+' impossible ('+r.status+').');
    var lot=await r.json(); out=out.concat(lot||[]);
    if(!lot||lot.length<PAGE) break; depart+=PAGE;
  }
  return out;
}
function filtreDepuis(col, cur){return cur?col+'=gt.'+encodeURIComponent(cur):'';}

/* ---- fichiers de l'associé (PDF d'offres, pièces jointes des tâches) ----
   Dans son CRM, ils sont dans le stockage de fichiers de Supabase ; la fiche ne garde qu'une référence.
   Ici : la référence est notée (pdfSource / path), puis le fichier est téléchargé UNE fois et rangé dans
   « fichiers » de GTM (pdfId / fid), comme les autres PDF de GTM. 20 fichiers au plus par synchronisation,
   3 essais par fichier ; un PDF déjà présent dans GTM pour la même offre est réutilisé, pas retéléchargé. */
var DU_PDF='data:application/pdf;base64,', PRE_OFFRE='storage://offres-pdf/', MAX_FICHIERS=20, MAX_DATA=9000000;
function refOffre(v){v=String(v||''); if(v.indexOf(DU_PDF)!==0||v.length>600) return null; var x=''; try{x=decodeURIComponent(escape(atob(v.slice(DU_PDF.length))));}catch(e){return null;} return x.indexOf(PRE_OFFRE)===0?x.slice(PRE_OFFRE.length):null;}
function cleOffre(o){return String((o&&(o.offerId||o.ref))||'');}
function hacher(s){var h1=0x811c9dc5,h2=0;for(var i=0;i<s.length;i++){var c=s.charCodeAt(i);h1=Math.imul(h1^c,16777619)>>>0;h2=(h2*31+c)>>>0;}return h1.toString(36)+h2.toString(36);}
function propre(v){return String(v==null?'':v).replace(/[.#$\[\]\/\s]/g,'_').slice(0,40);}
/* garde les fichiers déjà récupérés (même chemin ou même pièce) */
function reprendreFid(refs, anciens){
  if(!Array.isArray(refs)) return refs; var m={};
  (anciens||[]).forEach(function(r){ if(r&&r.fid){ if(r.path) m['p:'+r.path]=r.fid; if(r.id) m['i:'+r.id]=r.fid; } });
  return refs.map(function(r){ if(!r||r.fid) return r; var f=(r.path&&m['p:'+r.path])||(r.id&&m['i:'+r.id]); return f?Object.assign({},r,{fid:f}):r; });
}
function convertirFiche(doc, loc){
  if(Array.isArray(doc.Offres)){
    var parSource={}, parCle={};
    ((loc&&Array.isArray(loc.Offres))?loc.Offres:[]).forEach(function(o){ if(!o||!o.pdfId) return; if(o.pdfSource) parSource[o.pdfSource]=o; else if(cleOffre(o)) parCle[cleOffre(o)]=o; });
    doc.Offres=doc.Offres.map(function(o){
      var p=o&&refOffre(o.pdfData); if(!p) return o;
      var x=Object.assign({},o,{pdfData:'',pdfSource:p}), a=parSource[p]||(cleOffre(o)&&parCle[cleOffre(o)]);
      if(a){ x.pdfId=a.pdfId; x.pdfName=x.pdfName||a.pdfName||'offre.pdf'; } else { delete x.pdfId; }
      return x;
    });
  }
  if(doc.TaskFiles&&typeof doc.TaskFiles==='object'){
    var lt=(loc&&loc.TaskFiles)||{}, tous=[]; Object.keys(lt).forEach(function(k){ if(Array.isArray(lt[k])) tous=tous.concat(lt[k]); });
    var nt={}; Object.keys(doc.TaskFiles).forEach(function(k){ nt[k]=reprendreFid(doc.TaskFiles[k],tous); }); doc.TaskFiles=nt;
  }
  return doc;
}
function versDataUrl(blob, type){return new Promise(function(res,rej){var r=new FileReader();r.onerror=function(){rej(new Error('lecture'));};r.onload=function(){var d=String(r.result||''),i=d.indexOf(';base64,');res(i>0?'data:'+(type||d.slice(5,i)||'application/octet-stream')+d.slice(i):d);};r.readAsDataURL(blob);});}
async function telecharger(c, seau, chemin, type){
  var tok=await connexion(c), url=base(c)+'/storage/v1/object/authenticated/'+seau+'/'+String(chemin).split('/').map(encodeURIComponent).join('/');
  var r=await fetch(url,{headers:{'apikey':c.key,'Authorization':'Bearer '+tok}});
  if(r.status===401){ jeton=null; }
  if(!r.ok) throw new Error('fichier '+r.status);
  return versDataUrl(await r.blob(), type);
}
/* fichier absent chez l'associé ou trop gros pour GTM : inutile de réessayer */
function definitif(e){return /trop gros|fichier 40[04]/.test((e&&e.message)||'');}
async function ranger(fid, data){
  var h=window.parent; if(!h||typeof h.fichierSauver!=='function') throw new Error('rangement impossible');
  if(data.length>=MAX_DATA) throw new Error('trop gros');
  var ok=await Promise.race([Promise.resolve(h.fichierSauver(fid,data)).then(function(){return true;},function(){return false;}),new Promise(function(r){setTimeout(function(){r(false);},60000);})]);
  if(!ok) throw new Error('enregistrement non confirmé');
}
/* une pièce : met fid, ou compte un essai de plus ; renvoie true si la pièce a changé */
async function recupererPiece(c, r, etat){
  if(!r||r.fid||!r.path||(r.essais||0)>=3||etat.n>=MAX_FICHIERS) return false;
  etat.n++;
  try{ var d=await telecharger(c,'taches-pj',r.path,r.type); var fid='tpj_sb'+hacher(r.path); await ranger(fid,d); r.fid=fid; delete r.essais; etat.ok++; }
  catch(e){ r.essais=(r.essais||0)+1; if(definitif(e)) r.essais=3; }
  return true;
}
async function recupererFichiers(c){
  var etat={n:0, ok:0};
  /* fiches clients : PDF d'offres et pièces jointes des tâches client */
  var arr=readArr('crm_clients'), modif=false;
  for(var i=0;i<arr.length&&etat.n<MAX_FICHIERS;i++){
    var cl=arr[i]; if(!cl||cl._deleted_at) continue; var change=false, copie=null;
    var prendre=function(){ if(!copie){ copie=JSON.parse(JSON.stringify(cl)); } return copie; };
    if(Array.isArray(cl.Offres)) for(var j=0;j<cl.Offres.length&&etat.n<MAX_FICHIERS;j++){
      var o=cl.Offres[j]; if(!o||!o.pdfSource||o.pdfId||(o.pdfEssais||0)>=3) continue;
      var oc=prendre().Offres[j]; etat.n++; change=true;
      try{ var d=await telecharger(c,'offres-pdf',o.pdfSource,'application/pdf'); var fid='crm_'+propre(cl.ID)+'_sb'+hacher(o.pdfSource); await ranger(fid,d); oc.pdfId=fid; oc.pdfName=oc.pdfName||'offre.pdf'; delete oc.pdfEssais; etat.ok++; }
      catch(e){ oc.pdfEssais=(o.pdfEssais||0)+1; if(definitif(e)) oc.pdfEssais=3; }
    }
    if(cl.TaskFiles&&typeof cl.TaskFiles==='object') for(var k in cl.TaskFiles){ var lst=cl.TaskFiles[k]; if(!Array.isArray(lst)) continue;
      for(var q=0;q<lst.length&&etat.n<MAX_FICHIERS;q++){ var r0=lst[q]; if(!r0||r0.fid||!r0.path||(r0.essais||0)>=3) continue; if(await recupererPiece(c,prendre().TaskFiles[k][q],etat)) change=true; } }
    if(change&&copie){ arr[i]=copie; modif=true; }
  }
  if(modif) await writeArr('crm_clients',arr);
  /* tâches internes : pièces jointes */
  var h=window.parent;
  if(etat.n<MAX_FICHIERS&&h&&h.getJSON&&h.setJSON){
    var liste=[]; try{ liste=JSON.parse(JSON.stringify(h.getJSON('mgt_crm_taches_internes',[])||[])); }catch(e){ liste=[]; }
    var mt=false;
    for(var a=0;a<liste.length&&etat.n<MAX_FICHIERS;a++){ var tk=liste[a]; if(!tk||!Array.isArray(tk.files)) continue;
      for(var b=0;b<tk.files.length&&etat.n<MAX_FICHIERS;b++){ if(await recupererPiece(c,tk.files[b],etat)) mt=true; } }
    if(mt) h.setJSON('mgt_crm_taches_internes',liste);
  }
  return etat.ok;
}
/* ---- fusion des fiches clients ---- */
function fusionClients(lignes){
  var arr=readArr('crm_clients').slice(), idx={}, n=0, sup=0;
  arr.forEach(function(c,i){idx[String(c.ID)]=i;});
  lignes.forEach(function(row){
    var id=String(row.id), i=idx[id], loc=i!==undefined?arr[i]:null;
    var tLoc=loc?Math.max(t(loc._updated_at),t(loc._sb_updated_at)):0, tSb=t(row.updated_at);
    if(row.deleted_at){
      if(loc&&!loc._deleted_at&&t(row.deleted_at)>tLoc){ arr[i]=Object.assign({},loc,{_deleted_at:row.deleted_at,_deleted_by:'CRM Supabase',_sb_updated_at:row.updated_at||row.deleted_at}); sup++; }
      return;
    }
    if(!row.data||typeof row.data!=='object') return;
    if(loc&&tSb<=tLoc) return;                          /* la fiche de GTM est aussi récente ou plus récente */
    var doc=convertirFiche(Object.assign({},row.data),loc); doc.ID=doc.ID||id; doc._sb_updated_at=row.updated_at; if(!doc._updated_at) doc._updated_at=row.updated_at;
    if(i!==undefined) arr[i]=doc; else { idx[id]=arr.length; arr.push(doc); }
    n++;
  });
  return {arr:arr, n:n, sup:sup};
}
/* ---- fusion générique par clé (historique, étiquettes, réglages) ---- */
function fusionParCle(store, cle, lignes, champDate, garder){
  var arr=readArr(store).slice(), idx={}, n=0;
  arr.forEach(function(x,i){idx[String(x[cle])]=i;});
  lignes.forEach(function(row){
    if(garder&&!garder(row)) return;
    var k=String(row[cle]), i=idx[k], loc=i!==undefined?arr[i]:null;
    if(loc&&champDate&&t(row[champDate])<=t(loc[champDate])) return;
    if(loc&&!champDate&&JSON.stringify(loc)===JSON.stringify(Object.assign({},loc,row))) return;
    var v=loc?Object.assign({},loc,row):Object.assign({},row);
    if(i!==undefined) arr[i]=v; else { idx[k]=arr.length; arr.push(v); }
    n++;
  });
  return {arr:arr, n:n};
}
function fusionLiens(lignes){
  var arr=readArr('crm_history_tags').slice(), vus={}, n=0;
  arr.forEach(function(p){vus[p.history_id+'|'+p.tag_id]=1;});
  lignes.forEach(function(p){var k=p.history_id+'|'+p.tag_id; if(!vus[k]){vus[k]=1; arr.push({history_id:p.history_id,tag_id:p.tag_id}); n++;}});
  return {arr:arr, n:n};
}

async function synchroniser(opts){
  opts=opts||{};
  var c=config(); if(!c) return {ok:false, msg:'Synchronisation non configurée'};
  if(!estAdministrateur()) return {ok:false, msg:'Synchronisation réservée à l\'administrateur'};
  if(enCours) return {ok:false, msg:'Synchronisation déjà en cours'};
  if(navigator.onLine===false) return {ok:false, msg:'Hors ligne'};
  enCours=true; afficher('Synchronisation en cours…','wait');
  var cur=opts.complet?{}:(lireLocal(CLE_CURSEUR)||{}), res={clients:0, supprimes:0, historique:0, etiquettes:0, reglages:0, taches:0, fichiers:0};
  try{
    /* 1. fiches clients (seulement celles modifiées depuis la dernière fois) */
    var cl=await lire(c,'mgt_clients','updated_at',filtreDepuis('updated_at',cur.clients));
    if(cl&&cl.length){
      var f=fusionClients(cl);
      if(f.n||f.sup) await writeArr('crm_clients',f.arr);
      res.clients=f.n; res.supprimes=f.sup;
      cur.clients=cl.reduce(function(m,r){return tsMax(m,r.updated_at);},cur.clients||'');
    }
    /* 2. historique (visites, offres, tâches…) */
    var hi=await lire(c,'crm_history','_updated_at',filtreDepuis('_updated_at',cur.historique));
    if(hi&&hi.length){
      var fh=fusionParCle('crm_history','id',hi,'_updated_at');
      if(fh.n) await writeArr('crm_history',fh.arr);
      res.historique=fh.n; cur.historique=hi.reduce(function(m,r){return tsMax(m,r._updated_at);},cur.historique||'');
    }
    /* 3. étiquettes et liens historique-étiquettes (petites tables : lues en entier) */
    var tg=await lire(c,'crm_tags','id','');
    if(tg&&tg.length){ var ft=fusionParCle('crm_tags','id',tg,null); if(ft.n){ await writeArr('crm_tags',ft.arr); res.etiquettes+=ft.n; } }
    var lt=await lire(c,'crm_history_tags','','');
    if(lt&&lt.length){ var fl=fusionLiens(lt); if(fl.n){ await writeArr('crm_history_tags',fl.arr); res.etiquettes+=fl.n; } }
    /* 4. réglages du CRM (hors réglages de synchronisation / d'appareil) */
    var rg=await lire(c,'crm_settings','updated_at',filtreDepuis('updated_at',cur.reglages));
    if(rg&&rg.length){
      var fr=fusionParCle('crm_settings','key',rg,'updated_at',function(r){return r.key&&!REGLAGES_EXCLUS.test(r.key);});
      if(fr.n&&peutRegler()){ await writeArr('crm_settings',fr.arr); res.reglages=fr.n; }
      cur.reglages=rg.reduce(function(m,r){return tsMax(m,r.updated_at);},cur.reglages||'');
    }
    /* 5. tâches internes et modèles de tâches (table mgt_internal_tasks -> tâches internes du CRM de GTM) */
    var ti=await lire(c,'mgt_internal_tasks','updated_at',filtreDepuis('updated_at',cur.taches));
    if(ti&&ti.length){
      var h=window.parent, liste=[];
      if(h&&h.gtmDonneesPretes&&!h.gtmDonneesPretes('mgt_crm_taches_internes')) throw new Error('Tâches internes pas encore chargées, nouvel essai à la prochaine synchronisation.');
      try{ liste=((h&&h.getJSON)?h.getJSON('mgt_crm_taches_internes',[]):[])||[]; }catch(e){ liste=[]; }
      liste=Array.isArray(liste)?liste.slice():[];
      var nt=0, index=function(){var m={};liste.forEach(function(x,j){if(x&&x.id)m[x.id]=j;});return m;}, par=index();
      ti.forEach(function(row){
        var i=par[row.id], loc=i!==undefined?liste[i]:null, tLoc=loc?Math.max(t(loc.updated),t(loc._sb_updated_at)):0;
        if(row.deleted_at){ if(loc&&t(row.deleted_at)>tLoc){ liste.splice(i,1); par=index(); nt++; } return; }
        if(loc&&t(row.updated_at)<=tLoc) return;
        var x=Object.assign({},row.data||{},{id:row.id,_sb_updated_at:row.updated_at}); if(Array.isArray(x.files)) x.files=reprendreFid(x.files,loc&&loc.files); delete x._dirty; delete x._srv; if(!x.updated) x.updated=row.updated_at;
        if(i!==undefined) liste[i]=x; else { par[row.id]=liste.length; liste.push(x); }
        nt++;
      });
      if(nt){ var okT=h&&h.setJSON?h.setJSON('mgt_crm_taches_internes',liste):false; if(okT===false) throw new Error('Tâches internes : enregistrement refusé.'); res.taches=nt; }
      cur.taches=ti.reduce(function(m,r){return tsMax(m,r.updated_at);},cur.taches||'');
    }
    ecrireLocal(CLE_CURSEUR,cur);
    /* 6. fichiers de l'associé encore à récupérer (PDF d'offres, pièces jointes) */
    try{ res.fichiers=await recupererFichiers(c); }catch(e){ console.warn('[Synchro] fichiers :',e); }
    derniere=Date.now();
    var total=res.clients+res.supprimes+res.historique+res.etiquettes+res.reglages+res.taches+res.fichiers;
    if(total) await rafraichir();
    var msg=total?('À jour — '+[res.clients?res.clients+' fiche(s) client':'',res.supprimes?res.supprimes+' suppression(s)':'',res.historique?res.historique+' action(s) d\'historique':'',res.etiquettes?res.etiquettes+' étiquette(s)':'',res.reglages?res.reglages+' réglage(s)':'',res.taches?res.taches+' tâche(s) interne(s) ou modèle(s)':'',res.fichiers?res.fichiers+' fichier(s) (PDF, pièces jointes)':''].filter(Boolean).join(', ')):'À jour — rien de nouveau';
    var etat={ok:true, msg:msg, quand:new Date().toISOString(), res:res}; ecrireLocal(CLE_ETAT,etat); afficher(msg,'ok');
    if(total&&opts.manuel&&typeof toast==='function') toast('Synchronisation : '+msg.replace('À jour — ',''));
    return etat;
  }catch(e){
    var m=(e&&e.message)||String(e); if(/Failed to fetch|NetworkError|Load failed/i.test(m)) m='CRM Supabase injoignable (connexion internet ?)';
    var et={ok:false, msg:m, quand:new Date().toISOString()}; ecrireLocal(CLE_ETAT,et); afficher(m,'err');
    if(opts.manuel&&typeof toast==='function') toast('Synchronisation : '+m);
    return et;
  }finally{ enCours=false; }
}
async function rafraichir(){
  try{ if(typeof rebuildClientCache==='function') await rebuildClientCache(); }catch(e){}
  try{ if(typeof dmh!=='undefined') window._historyCache=await dmh.getAll(); }catch(e){}
  try{ if(typeof dms!=='undefined'){ dms._ready=false; await dms.init(); } }catch(e){}
  try{ if(typeof refreshFilters==='function') refreshFilters(); if(typeof updateStats==='function') updateStats(); if(typeof render==='function') render(); }catch(e){}
  try{ if(typeof window.renderTaskReminders==='function') window.renderTaskReminders(); }catch(e){}
}
window.gtmSbSynchroniser=synchroniser;

/* ---- écran de réglage (Paramètres) ---- */
function esc2(s){return String(s==null?'':s).replace(/[&<>"']/g,function(ch){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch];});}
function afficher(msg,cls){var el=document.getElementById('gtmSbEtat'); if(el){el.textContent=msg; el.className='gtmSbEtat '+(cls||'');}}
function carte(){
  var mod=document.getElementById('settingsModule'); if(!mod||document.getElementById('gtmSbCarte')||!estAdministrateur()) return;
  var c=config()||{}, etat=lireLocal(CLE_ETAT), regle=true;
  var s=document.createElement('div'); s.className='settingsSection'; s.id='gtmSbCarte';
  s.innerHTML='<div class="settingsSectionHead"><strong>Synchronisation avec le CRM Supabase</strong><span>Les fiches, l\'historique, les étiquettes et les réglages saisis dans le CRM de l\'associé arrivent ici automatiquement (sens unique : rien n\'est modifié chez lui). Réservé à l\'administrateur : le compte est enregistré sur cet appareil seulement.</span></div>'
    +(regle?'<div class="gtmSbGrille">'
      +'<label>Adresse du projet<input id="gtmSbUrl" type="url" placeholder="https://xxxx.supabase.co" value="'+esc2(c.url||'')+'"></label>'
      +'<label>Clé publique<input id="gtmSbKey" placeholder="sb_publishable_…" value="'+esc2(c.key||'')+'"></label>'
      +'<label>Identifiant<input id="gtmSbLogin" autocomplete="off" placeholder="ex. gtm" value="'+esc2(c.login||'')+'"></label>'
      +'<label>Mot de passe<input id="gtmSbPw" type="password" autocomplete="new-password" placeholder="'+(c.pw?'•••••••• (enregistré)':'')+'"></label>'
      +'</div>':'')
    +'<div class="gtmSbBoutons">'+(regle?'<button type="button" id="gtmSbEnr">Enregistrer et synchroniser</button>':'')
    +'<button type="button" class="secondary" id="gtmSbMaint">Synchroniser maintenant</button>'
    +(regle?'<button type="button" class="secondary" id="gtmSbTout">Tout resynchroniser</button>':'')+'</div>'
    +'<div id="gtmSbEtat" class="gtmSbEtat '+(etat?(etat.ok?'ok':'err'):'')+'">'+esc2(etat?etat.msg+' ('+new Date(etat.quand).toLocaleString('fr-FR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})+')':(config()?'Pas encore synchronisé sur cet appareil':'Non configurée'))+'</div>';
  mod.insertBefore(s, mod.querySelector('#mainRestoreBackupBtn'));
  var enr=document.getElementById('gtmSbEnr');
  if(enr) enr.onclick=async function(){
    var ancien=config()||{}, n={url:document.getElementById('gtmSbUrl').value.trim(), key:document.getElementById('gtmSbKey').value.trim(), login:document.getElementById('gtmSbLogin').value.trim(), pw:document.getElementById('gtmSbPw').value||ancien.pw||''};
    if(!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(n.url)){ afficher('Adresse invalide : elle doit être du type https://xxxx.supabase.co','err'); return; }
    if(!n.key||/^sb_secret_/i.test(n.key)||/service_role/i.test(n.key)){ afficher('Clé refusée : utilisez la clé « Publishable » (sb_publishable_…), jamais la clé secrète.','err'); return; }
    if(!n.login||!n.pw){ afficher('Identifiant et mot de passe obligatoires.','err'); return; }
    ecrireLocal(CLE_CONFIG_LOCAL, n); effacerAncien();
    jeton=null; document.getElementById('gtmSbPw').value=''; document.getElementById('gtmSbPw').placeholder='•••••••• (enregistré)';
    await synchroniser({manuel:true, complet:true});
  };
  document.getElementById('gtmSbMaint').onclick=function(){ synchroniser({manuel:true}); };
  var tout=document.getElementById('gtmSbTout'); if(tout) tout.onclick=function(){ if(confirm('Tout relire depuis le CRM Supabase ? (plus long, utile seulement en cas de doute)')) synchroniser({manuel:true, complet:true}); };
}
var css=document.createElement('style');
css.textContent='.gtmSbGrille{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;margin:10px 0}.gtmSbGrille label{display:flex;flex-direction:column;gap:4px;font-size:12px;font-weight:700;color:var(--muted,#8a94a3)}.gtmSbGrille input{padding:9px 10px;border-radius:8px}.gtmSbBoutons{display:flex;gap:8px;flex-wrap:wrap;margin:6px 0 8px}.gtmSbEtat{font-size:12.5px;font-weight:600;color:var(--muted,#8a94a3)}.gtmSbEtat.ok{color:#1f9d6b}.gtmSbEtat.err{color:#e5484d}.gtmSbEtat.wait{color:#d79a1f}';
document.head.appendChild(css);

/* ---- déclenchement : à l'ouverture, toutes les 5 minutes, au retour sur l'écran ---- */
function pret(){ try{ return typeof readArr==='function' && (typeof window.parent==='undefined' || !window.parent.gtmDonneesPretes || window.parent.gtmDonneesPretes('mgt_crm_clients')); }catch(e){ return true; } }
function demarrer(){
  var essais=0;
  (function attendre(){ if(pret()||essais++>60){ carte(); if(config()) synchroniser(); setInterval(function(){ if(document.visibilityState!=='hidden') synchroniser(); }, INTERVALLE); } else setTimeout(attendre, 1000); })();
  document.addEventListener('visibilitychange', function(){ if(document.visibilityState==='visible'&&Date.now()-derniere>2*60*1000) synchroniser(); });
  new MutationObserver(function(){ if(!document.getElementById('gtmSbCarte')) carte(); }).observe(document.getElementById('settingsModule')||document.body,{childList:true});
}
if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', function(){ setTimeout(demarrer, 2500); }); else setTimeout(demarrer, 2500);
})();
