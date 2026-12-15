/* =====================================================================
   GTM — ADAPTATEUR des modules V4.6.9_SYNC1 de l'associé (commandes fournisseurs CF2–CF10,
   import d'offres OF1/OF2, aperçus V8–V14), chargé AVANT eux.
   Ces modules ont été écrits pour Supabase (tables mgt_cf_…, fichiers « mgt-cf-pieces ») et
   pour des bibliothèques chargées depuis Internet. Ici :
   - GTM_CF_SB : petit client compatible (from / select / insert / update / delete / eq / is / in /
     order / limit, rpc, storage) qui range chaque table dans GTM Groupe (Firebase, dossier mgt,
     clé mgt_crm_cf_<table>), comme le reste du CRM ; droits = profil GTM (CRM_CAN « commandes »,
     « commandes-prix ») ; les fichiers joints vont dans fichiers/<id> (comme les PDF des offres) ;
   - GTM_PDFJS / GTM_OCR : lecture des PDF et OCR des scans avec les bibliothèques déjà servies par
     le site (dossier vendor/, utilisées par l'import PDF de la GADH), sans Internet.
   Aucune donnée dans ce fichier.
   ===================================================================== */
(function(){
'use strict';
function hote(){try{var h=window.parent;return(h&&h!==window&&typeof h.getJSON==='function'&&typeof h.setJSON==='function')?h:null;}catch(e){return null;}}
function err(m,code){var e=new Error(m);e.message=m;if(code)e.code=code;return e;}
function cle(t){t=String(t);return /^mgt_chat_/.test(t)?t:'mgt_crm_cf_'+t.replace(/^mgt_cf_/,'');}   /* GTM 11/12/2026 : messagerie (mgt_chat_*) sous son propre nom */
function chat(t){return /^mgt_chat_/.test(String(t));}
var CROCHETS={};   /* contrôles de la messagerie (gtm-chat-adaptateur) : lecture(t,r), insertion(t,r,arr), modification(t,ancien,nouveau) */
var MEM={};
function lire(t){var h=hote(),k=cle(t);
  if(h){try{var v=h.getJSON(k,[]);return Array.isArray(v)?v:(v&&typeof v==='object'?Object.keys(v).map(function(x){return v[x];}):[]);}catch(e){return [];}}
  if(!MEM[k]){try{MEM[k]=JSON.parse(localStorage.getItem('mgtcrm_local_'+k)||'[]');}catch(e){MEM[k]=[];}}
  return JSON.parse(JSON.stringify(MEM[k]));}
function ecrire(t,arr){var h=hote(),k=cle(t);
  if(h){if(typeof h.gtmDonneesPretes==='function'&&!h.gtmDonneesPretes(k))throw err('Données pas encore chargées sur cet appareil : patientez quelques secondes puis réessayez.','GTM01');
    var ok;try{ok=h.setJSON(k,arr);}catch(e){throw err('Enregistrement impossible (connexion).');}
    if(ok===false)throw err('Enregistrement refusé : données pas encore chargées sur cet appareil.','GTM01');return;}
  MEM[k]=JSON.parse(JSON.stringify(arr));try{localStorage.setItem('mgtcrm_local_'+k,JSON.stringify(arr));}catch(e){}}
function uuid(){try{if(window.crypto&&crypto.randomUUID)return crypto.randomUUID();}catch(e){}
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,function(c){var r=Math.random()*16|0;return (c==='x'?r:(r&3|8)).toString(16);});}
var dernier=0;
function maintenant(){var t=Date.now();if(t<=dernier)t=dernier+1;dernier=t;return new Date(t).toISOString();}
/* clés uniques (comme les contraintes de la base de l'associé) */
var UNIQUE={mgt_cf_commandes:[['numero']],mgt_cf_fournisseurs:[['nom']],mgt_cf_document_commandes:[['document_id','commande_id']],
  mgt_cf_prix_achat:[['ligne_id']],mgt_cf_document_prix:[['ligne_id']],mgt_cf_document_totaux:[['document_id']]};
var VERSIONNE={mgt_cf_commandes:1,mgt_cf_documents:1};
var SUPPR_LOGIQUE={mgt_cf_commandes:1,mgt_cf_documents:1};
/* suppressions en cascade (lignes → affectations, prix) */
var CASCADE={mgt_cf_lignes:[['mgt_cf_affectations','ligne_id'],['mgt_cf_prix_achat','ligne_id']],mgt_cf_document_lignes:[['mgt_cf_document_prix','ligne_id']],
  mgt_cf_commandes:[['mgt_cf_lignes','commande_id']]};
function nk(v){return String(v==null?'':v).trim().toLowerCase();}
function doublon(t,row,arr,sauf){var U=UNIQUE[t];if(!U)return null;
  for(var i=0;i<U.length;i++){var cols=U[i];if(cols.some(function(c){return row[c]==null||row[c]==='';}))continue;
    var d=arr.find(function(r){return r!==sauf&&cols.every(function(c){return nk(r[c])===nk(row[c]);});});
    if(d)return err('duplicate key value violates unique constraint "'+t+'_'+cols.join('_')+'_key" ('+t.replace(/^mgt_cf_/,'')+')','23505');}
  return null;}
/* droits : profil GTM du compte connecté (même grille que le reste du CRM) */
function droit(mod,act){try{return typeof window.CRM_CAN!=='function'||window.CRM_CAN(mod,act);}catch(e){return false;}}
function interdit(){return err('permission denied (row-level security)','42501');}
function valeur(r,c){return r?r[c]:undefined;}
function egal(a,b){if(a==null||b==null)return a==null&&b==null;return String(a)===String(b);}
function cmp(a,b){if(typeof a==='number'&&typeof b==='number')return a-b;a=String(a);b=String(b);return a<b?-1:a>b?1:0;}
function colonnes(sel){var out=[],prof=0,cur='';String(sel||'*').split('').forEach(function(ch){if(ch==='(')prof++;if(ch===')')prof--;if(ch===','&&!prof){out.push(cur.trim());cur='';}else cur+=ch;});if(cur.trim())out.push(cur.trim());return out;}
function projeter(t,rows,sel){var cols=colonnes(sel);if(!cols.length||cols.indexOf('*')>=0&&cols.length===1)return rows.map(function(r){return JSON.parse(JSON.stringify(r));});
  var cache={};
  return rows.map(function(r){var o={};cols.forEach(function(c){var m=/^(\w+)\((\w+)\)$/.exec(c);
      if(m){var fk=t.replace(/^mgt_cf_/,'').replace(/s$/,'')+'_id',L=cache[m[1]]||(cache[m[1]]=lire(m[1]));
        if(m[2]==='count')o[m[1]]=[{count:L.filter(function(x){return egal(x[fk],r.id);}).length}];
        else o[m[1]]=L.filter(function(x){return egal(x[fk],r.id);});return;}
      if(c==='*'){Object.assign(o,JSON.parse(JSON.stringify(r)));return;}
      o[c]=r[c]===undefined?null:JSON.parse(JSON.stringify(r[c]));});return o;});}
function Requete(t){this.t=t;this.op='select';this.filtres=[];this.tri=[];this.lim=null;this.sel='*';this.retour=false;this.charge=null;}
Requete.prototype.select=function(c){if(this.op==='select')this.sel=c||'*';else{this.retour=true;this.sel=c||'*';}return this;};
Requete.prototype.insert=function(o){this.op='insert';this.charge=o;return this;};
Requete.prototype.update=function(p){this.op='update';this.charge=p;return this;};
Requete.prototype.upsert=function(o){this.op='upsert';this.charge=o;return this;};
Requete.prototype['delete']=function(){this.op='delete';return this;};
Requete.prototype.eq=function(c,v){this.filtres.push(function(r){return egal(valeur(r,c),v);});return this;};
Requete.prototype.neq=function(c,v){this.filtres.push(function(r){return !egal(valeur(r,c),v);});return this;};
Requete.prototype.is=function(c,v){this.filtres.push(function(r){var x=valeur(r,c);return v===null?x==null:x===v;});return this;};
Requete.prototype['in']=function(c,l){var s={};(l||[]).forEach(function(v){s[String(v)]=1;});this.filtres.push(function(r){var x=valeur(r,c);return x!=null&&s[String(x)]===1;});return this;};
Requete.prototype.gte=function(c,v){this.filtres.push(function(r){var x=valeur(r,c);return x!=null&&cmp(x,v)>=0;});return this;};
Requete.prototype.lte=function(c,v){this.filtres.push(function(r){var x=valeur(r,c);return x!=null&&cmp(x,v)<=0;});return this;};
Requete.prototype.lt=function(c,v){this.filtres.push(function(r){var x=valeur(r,c);return x!=null&&cmp(x,v)<0;});return this;};
Requete.prototype.gt=function(c,v){this.filtres.push(function(r){var x=valeur(r,c);return x!=null&&cmp(x,v)>0;});return this;};
Requete.prototype.order=function(c,o){this.tri.push({c:c,asc:!(o&&o.ascending===false)});return this;};
Requete.prototype.limit=function(n){this.lim=n;return this;};
Requete.prototype.single=function(){this.unique=true;return this;};
Requete.prototype.maybeSingle=function(){this.unique=true;this.peutVide=true;return this;};
Requete.prototype.then=function(ok,ko){return this.executer().then(ok,ko);};
Requete.prototype['catch']=function(ko){return this.executer()['catch'](ko);};
Requete.prototype.garde=function(r){return this.filtres.every(function(f){return f(r);});};
Requete.prototype.executer=function(){var self=this;return Promise.resolve().then(function(){
    var data=self.faire();if(self.unique){if(!data||!data.length){if(self.peutVide)return {data:null,error:null};return {data:null,error:err('aucune ligne','PGRST116')};}data=data[0];}
    return {data:data,error:null};})['catch'](function(e){return {data:null,error:e};});};
Requete.prototype.faire=function(){var t=this.t,self=this,arr,act={insert:'create',upsert:'edit',update:'edit','delete':'delete'}[this.op];
  var modDroit=/prix/.test(t)?'commandes-prix':'commandes';
  if(this.op==='select'){if(!chat(t)&&!droit('commandes','view'))throw interdit();
    arr=lire(t).filter(function(r){return self.garde(r)&&(!chat(t)||!CROCHETS.lecture||CROCHETS.lecture(t,r));});
    if(this.tri.length)arr.sort(function(a,b){for(var i=0;i<self.tri.length;i++){var o=self.tri[i],x=a[o.c],y=b[o.c];if(x==null&&y==null)continue;if(x==null)return o.asc?1:-1;if(y==null)return o.asc?-1:1;var d=cmp(x,y);if(d)return o.asc?d:-d;}return 0;});
    if(this.lim!=null)arr=arr.slice(0,this.lim);
    return projeter(t,arr,this.sel);}
  if(!chat(t)&&!droit(modDroit,act==='create'&&modDroit==='commandes-prix'?'edit':act))throw interdit();
  if(chat(t)&&this.op==='delete')throw interdit();   /* messagerie : rien n'est jamais effacé */
  arr=lire(t);var touches=[],now=maintenant();
  if(this.op==='insert'||this.op==='upsert'){var L=Array.isArray(this.charge)?this.charge:[this.charge];
    L.forEach(function(o){var r=Object.assign({},o);if(r.id==null)r.id=uuid();if(chat(t)&&self.op==='insert'&&arr.some(function(x){return egal(x.id,r.id);}))throw err('duplicate key value violates unique constraint "'+t+'_pkey"','23505');
      if(chat(t)&&CROCHETS.insertion)CROCHETS.insertion(t,r,arr);if(r.created_at==null)r.created_at=now;r.updated_at=now;
      if(t==='mgt_cf_historique'&&r.ts==null)r.ts=now;if(VERSIONNE[t]&&r.version==null)r.version=1;if(SUPPR_LOGIQUE[t]&&r.deleted_at===undefined)r.deleted_at=null;
      if(self.op==='upsert'){var i=arr.findIndex(function(x){return egal(x.id,r.id);});if(i>=0){arr[i]=Object.assign(arr[i],r);touches.push(arr[i]);return;}}
      var d=doublon(t,r,arr,null);if(d)throw d;arr.push(r);touches.push(r);});
    ecrire(t,arr);}
  else if(this.op==='update'){var p=this.charge||{};
    arr.forEach(function(r){if(!self.garde(r))return;if(chat(t)&&CROCHETS.lecture&&!CROCHETS.lecture(t,r))return;var n=Object.assign({},r,p);n.updated_at=now;if(VERSIONNE[t])n.version=(+r.version||1)+1;
      if(chat(t)&&CROCHETS.modification)CROCHETS.modification(t,r,n);
      var d=doublon(t,n,arr,r);if(d)throw d;Object.assign(r,n);touches.push(r);});
    if(touches.length)ecrire(t,arr);}
  else if(this.op==='delete'){var garde=[];arr.forEach(function(r){(self.garde(r)?touches:garde).push(r);});
    if(touches.length){ecrire(t,garde);cascade(t,touches.map(function(r){return r.id;}));}}
  return this.retour?projeter(t,touches,this.sel):null;};
function cascade(t,ids){(CASCADE[t]||[]).forEach(function(c){var A=lire(c[0]),s={};ids.forEach(function(i){s[String(i)]=1;});
  var reste=A.filter(function(r){return s[String(r[c[1]])]!==1;});if(reste.length!==A.length){var partis=A.filter(function(r){return s[String(r[c[1]])]===1;}).map(function(r){return r.id;});ecrire(c[0],reste);cascade(c[0],partis);}});}
/* fonctions protégées de la base de l'associé : prix d'achat, prix lus sur un document, total d'un document */
var RPC={mgt_cf_set_prix_achat:{t:'mgt_cf_prix_achat',k:'ligne_id',map:{p_ligne_id:'ligne_id',p_pu_achat:'pu_achat',p_prix_catalogue:'prix_catalogue',p_source:'source'}},
  mgt_cf_set_document_prix:{t:'mgt_cf_document_prix',k:'ligne_id',map:{p_ligne_id:'ligne_id',p_prix:'prix',p_remise:'remise',p_montant:'montant',p_pu_net:'pu_net',p_origine:'origine'}},
  mgt_cf_set_document_total:{t:'mgt_cf_document_totaux',k:'document_id',map:{p_document_id:'document_id',p_total:'total',p_somme:'somme_lignes'}}};
function rpc(nom,args){return Promise.resolve().then(function(){var R=RPC[nom];if(!R)throw err('fonction inconnue : '+nom,'PGRST202');
    if(!droit('commandes-prix','edit'))throw interdit();
    var o={};Object.keys(R.map).forEach(function(k){if(args&&args[k]!==undefined)o[R.map[k]]=args[k];});
    var arr=lire(R.t),i=arr.findIndex(function(r){return egal(r[R.k],o[R.k]);}),now=maintenant(),u=(window.CRM_USER&&window.CRM_USER.nom)||'';
    if(i>=0)Object.assign(arr[i],o,{updated_at:now,maj_par_nom:u});else arr.push(Object.assign({id:uuid(),created_at:now,updated_at:now,maj_par_nom:u},o));
    ecrire(R.t,arr);return {data:null,error:null};})['catch'](function(e){return {data:null,error:e};});}
/* fichiers joints (bucket « mgt-cf-pieces ») → fichiers/<id> de GTM Groupe */
var MAXF=6*1024*1024;
function fidDe(b,chemin){var s=b+'/'+chemin,h1=0x811c9dc5,h2=0;for(var i=0;i<s.length;i++){var c=s.charCodeAt(i);h1=Math.imul(h1^c,16777619)>>>0;h2=(h2*31+c)>>>0;}return 'cf_'+h1.toString(36)+h2.toString(36)+s.length.toString(36);}
function lireFichier(f){return new Promise(function(ok,ko){var r=new FileReader();r.onload=function(){ok(String(r.result));};r.onerror=function(){ko(err('Lecture du fichier impossible.'));};r.readAsDataURL(f);});}
function versBlob(d){var m=/^data:([^;,]*)(;base64)?,(.*)$/.exec(String(d||''));if(!m)return null;var bin=m[2]?atob(m[3]):decodeURIComponent(m[3]),u=new Uint8Array(bin.length);for(var i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);return new Blob([u],{type:m[1]||'application/octet-stream'});}
function hoteF(){var h=hote();return h&&typeof h.fichierCharger==='function'&&(typeof h.fichierSauverBrut==='function'||typeof h.fichierSauver==='function')?h:null;}
function seau(b){return {
  upload:function(chemin,f){return Promise.resolve().then(async function(){if(b!=='mgt-chat-pieces'&&!droit('commandes','edit'))throw interdit();if(f&&f.size>MAXF)throw err('Fichier trop lourd (6 Mo au maximum).');
      var h=hoteF();if(!h)throw err('Fichiers joints indisponibles : ouvrez le CRM depuis GTM Groupe.');var d=await lireFichier(f);
      await (typeof h.fichierSauverBrut==='function'?h.fichierSauverBrut(fidDe(b,chemin),d):h.fichierSauver(fidDe(b,chemin),d));return {data:{path:chemin},error:null};})['catch'](function(e){return {data:null,error:e};});},
  download:function(chemin){return Promise.resolve().then(async function(){var h=hoteF();if(!h)throw err('Fichiers joints indisponibles.');var d=await h.fichierCharger(fidDe(b,chemin));if(!d)throw err('Fichier introuvable.');return {data:versBlob(d),error:null};})['catch'](function(e){return {data:null,error:e};});},
  remove:function(l){return Promise.resolve().then(async function(){var h=hote();(l||[]).forEach(function(c){try{if(h&&typeof h.fichierEffacer==='function')h.fichierEffacer(fidDe(b,c));}catch(e){}});return {data:null,error:null};});}};}
window.GTM_CF_SB={from:function(t){return new Requete(String(t));},rpc:rpc,storage:{from:seau},_cle:cle,_crochets:CROCHETS,_lire:lire};

/* ---------- lecture des PDF et OCR : bibliothèques du site (vendor/), chargées par GTM Groupe ---------- */
window.GTM_PDFJS=async function(){var h=window.parent;
  if(!(h&&h!==window&&typeof h.gcpdfCharger==='function'))throw err('Lecture des PDF indisponible : ouvrez le CRM depuis GTM Groupe.');
  await h.gcpdfCharger();var L=h.pdfjsLib;
  return {GlobalWorkerOptions:L.GlobalWorkerOptions,getDocument:function(o){o=Object.assign({},o);if(o.data)o.data=new h.Uint8Array(o.data);return L.getDocument(o);}};};
window.GTM_OCR=async function(etat){var h=window.parent;
  if(!(h&&h!==window&&typeof h.gcpdfOcrMoteur==='function'))throw err('OCR indisponible : ouvrez le CRM depuis GTM Groupe.');
  if(etat)etat('Chargement de l’OCR (première fois : quelques secondes)…');
  var w=await h.gcpdfOcrMoteur(function(t){try{if(etat&&t)etat('OCR : '+t+'…');}catch(e){}});
  return {recognize:function(img,o,sortie){var src=img&&typeof img.toDataURL==='function'?img.toDataURL('image/png'):img;return w.recognize(src,o||{},sortie||{});}};};
})();
