const generateUUID = ()=>'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{const r=__mgtAlea()*16|0; return(c==='x'?r:(r&3|8)).toString(16);});
const DEVICE_ID = localStorage.getItem('device_id') || (()=>{const id=generateUUID(); localStorage.setItem('device_id',id); return id;})();

// ── V2 Sync functions ──────────────────────────────────────────────────

const fields = {id:'ID',name:'Societe',activity:'Activite',region:'Gouvernorat / Zone',city:'Ville / Delegation',contact:'Responsable / Contact',email:'Email(s)',phone:'Telephone(s)',staff:'Effectif',status:'Statut commercial',clientType:'Type client',group:'Groupe client',zone:'Zone',delivery:'Livraison',same:'Stop meme zone',other:'Stop hors zone',lastVisit:'Derniere visite/contact',lastVisitNote:'Note derniere visite',sources:'Sources',score:'Score importance',importance:'Importance',priority:'Priorite action',date:'Derniere MAJ'};
const typeOptions = ['Non classe','Client Morgan','Client Macpi','Client Morgan et Macpi'];
const offerTypeOptions = ['Machine','Piece','Service'];
const offerAcceptanceOptions = ['Bas','Moyenne','Eleve'];
const offerStatusOptions = ['En attente','Relance','Negociation','Confirme','Actif','Non actif'];
const offerMarqueOptions = ['','MORGAN','MACPI','LOTUS','AUTRE'];
const offerDeviseOptions = ['EUR','USD','TND','AUTRE'];
const offerValidationOptions = ['EN ATTENTE','PREVALIDE','VALIDE','REFUSE'];
const editable = [fields.name,fields.activity,fields.region,fields.city,fields.clientType,fields.group,fields.staff,fields.zone,fields.delivery,fields.same,fields.other,fields.lastVisit,fields.lastVisitNote,fields.importance,fields.priority,fields.score,fields.date];
const exportFields = [fields.id,fields.name,fields.activity,fields.region,fields.city,fields.clientType,fields.group,fields.contact,fields.email,fields.phone,fields.staff,fields.zone,fields.delivery,fields.same,fields.other,fields.lastVisit,fields.lastVisitNote,fields.importance,fields.priority,fields.score,fields.date,fields.sources];
const state={q:'',importance:'',region:'',clientType:'',groupFilter:'',offerFilter:'',activite:'',effectif:'',selected:null,edit:false,add:false};
function withDefaults(c){const r=Object.assign({}, c); if(!r[fields.clientType]) r[fields.clientType]='Non classe'; if(!r[fields.group]) r[fields.group]=''; if(!r[fields.lastVisit]) r[fields.lastVisit]=''; if(!r[fields.lastVisitNote]) r[fields.lastVisitNote]=''; if(!Array.isArray(r.Machines)) r.Machines=[]; if(!Array.isArray(r.Visites)) r.Visites=[]; if(!Array.isArray(r.Offres)) r.Offres=[]; if(!r[fields.name]||!String(r[fields.name]).trim()) r[fields.name]='Sans nom'; if(!Array.isArray(r.Contacts)) r.Contacts=[]; if(!r._version||typeof r._version!=='number') r._version=1; return r;}
var _apaCache=null, _apaCacheTs=0;
function invalidateApaCache(){_apaCache=null; _apaCacheTs=0;}
async function rebuildClientCache(){try{dm._dmCache=await dm.getAllClients();CLIENTS=dm._dmCache;invalidateApaCache();}catch(e){dm._dmCache=null;CLIENTS=[];invalidateApaCache();}}
let CLIENTS = [];
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const splitVals=s=>String(s||'').split('|').map(x=>x.trim()).filter(Boolean);
const clsImp=s=>String(s||'').charAt(0)||'D';
const scoreClass=n=>Number(n)>=65?'high':Number(n)>=45?'mid':'low';
// ===== STOCKAGE : relié à GTM Groupe (Firebase), comme le reste de l'application =====
// Avant : base locale IndexedDB + synchronisation séparée (compte, serveur distincts).
// Maintenant : les données réelles du CRM (clients, historique, réglages, étiquettes) passent
// par window.parent.getJSON/setJSON — les mêmes fonctions que tout GTM Groupe, qui gèrent déjà
// le cache local et la synchronisation Firebase en temps réel (dossier "mgt"). L'API dbGet/dbSet/
// dbAll/dbCount/dbClear/dbPut/dbDel est conservée telle quelle : tout le reste du CRM (des milliers
// de lignes) continue d'appeler ces mêmes fonctions sans rien changer.
function gtmHost(){ try { return (window.parent && window.parent !== window && window.parent.getJSON && window.parent.setJSON) ? window.parent : null; } catch(e){ return null; } }
const STORE_KEYS = { crm_clients:'ID', crm_history:'id', crm_settings:'key', crm_tags:'id' };
const STORE_COMPOUND = { crm_history_tags:['history_id','tag_id'] };
const SYNCED_STORES = ['crm_clients','crm_history','crm_settings','crm_tags','crm_history_tags'];
const _localArrays = {};
function isSynced(store){ return SYNCED_STORES.indexOf(store) >= 0; }
function readArr(store){
  if(isSynced(store)){ const h=gtmHost(); if(h){ try{ return h.getJSON('mgt_'+store, [])||[]; }catch(e){ return []; } } }
  if(!_localArrays[store]){ try{ const raw=localStorage.getItem('mgtcrm_local_'+store); _localArrays[store]=raw?JSON.parse(raw):[]; }catch(e){ _localArrays[store]=[]; } }
  return _localArrays[store];
}
// Attend que GTM Groupe ait bien reçu les données existantes de ce dossier (Firebase)
// avant d'écrire. Sans cette attente, un enregistrement fait juste après l'ouverture du
// module (ex. un import) peut être silencieusement IGNORÉ par l'application (sécurité
// anti-écrasement côté GTM Groupe), tout en semblant avoir réussi dans cet écran — c'est
// exactement ce qui s'est produit une fois (727 clients affichés, mais jamais vraiment
// enregistrés ; 319 au rechargement).
function attendreSyncPrete(h, store, maxMs){
  return new Promise(function(resolve){
    if(!h || typeof h.gtmDonneesPretes !== 'function'){ resolve(true); return; } // ancienne version de GTM Groupe : rien à attendre
    const t0 = Date.now();
    (function essai(){
      let pret = true;
      try{ pret = h.gtmDonneesPretes('mgt_'+store); }catch(e){ pret = true; }
      if(pret){ resolve(true); return; }
      if(Date.now() - t0 >= maxMs){ resolve(false); return; }
      setTimeout(essai, 400);
    })();
  });
}
// Ecriture NORMALE (rapide) : utilisée par chaque enregistrement individuel (une fiche
// client modifiée, un tag ajouté...). Reste quasi instantanée comme avant — seule la
// vérification "données chargées" (déjà en place) s'applique ici.
async function writeArr(store, arr){
  if(isSynced(store)){
    const h=gtmHost();
    if(h){
      const pret = await attendreSyncPrete(h, store, 25000);
      if(!pret) throw new Error("Synchronisation pas encore prête : fermez puis réouvrez le module MGT, patientez quelques secondes, puis réessayez.");
      let ok;
      try{ ok = h.setJSON('mgt_'+store, arr); }catch(e){ throw new Error("Enregistrement impossible (connexion). Réessayez."); }
      if(ok === false) throw new Error("Enregistrement refusé par GTM Groupe (données pas encore chargées sur cet appareil). Réessayez dans quelques secondes.");
      return;
    }
  }
  _localArrays[store]=arr;
  try{ localStorage.setItem('mgtcrm_local_'+store, JSON.stringify(arr)); }catch(e){}
}
function matchKey(store,item,key){
  const cp=STORE_COMPOUND[store];
  if(cp){ const k=Array.isArray(key)?key:[key]; return cp.every((f,i)=>String(item&&item[f])===String(k[i])); }
  const kp=STORE_KEYS[store]; if(!kp) return false;
  return String(item&&item[kp])===String(key);
}
function appDataLocal(){ try{ const raw=localStorage.getItem('mgtcrm_app_data'); return raw?JSON.parse(raw):{}; }catch(e){ return {}; } }
function appDataSave(o){ try{ localStorage.setItem('mgtcrm_app_data', JSON.stringify(o)); }catch(e){} }
function db(){ return Promise.resolve({objectStoreNames:{contains:function(){return true;}}}); }
async function dbGet(store,key){
  if(store==='app_data') return appDataLocal()[key];
  return readArr(store).find(it=>matchKey(store,it,key));
}
async function dbSet(store,key,val){
  if(store==='app_data'){ const o=appDataLocal(); o[key]=val; appDataSave(o); return; }
  const arr=readArr(store); arr.push(val); await writeArr(store,arr);
}
async function dbDel(store,key){
  if(store==='app_data'){ const o=appDataLocal(); delete o[key]; appDataSave(o); return; }
  await writeArr(store, readArr(store).filter(it=>!matchKey(store,it,key)));
}
async function dbAll(store){ return readArr(store).slice(); }
async function dbCount(store){ return readArr(store).length; }
async function dbClear(store){ if(store==='app_data'){ appDataSave({}); return; } await writeArr(store, []); }
async function dbPut(store,val){
  const arr=readArr(store);
  const cp=STORE_COMPOUND[store];
  let idx=-1;
  if(cp) idx=arr.findIndex(it=>cp.every(f=>String(it[f])===String(val[f])));
  else { const kp=STORE_KEYS[store]; idx = kp ? arr.findIndex(it=>String(it[kp])===String(val[kp])) : -1; }
  if(idx>=0) arr[idx]=val; else arr.push(val);
  await writeArr(store, arr);
}
// Ecrit PLUSIEURS enregistrements en UNE seule fois (une seule synchronisation Firebase)
// au lieu d'un dbPut() par enregistrement. Pour un store synchronise (crm_clients,
// crm_history...), dbPut() ré-écrit le tableau COMPLET à chaque appel : utilisé en boucle
// (ex. import de 700+ clients), ça déclenche autant d'écritures Firebase du tableau entier,
// ce qui sature la connexion et peut faire paraître l'application bloquée pendant plusieurs
// minutes. dbPutMany() fait la même fusion mais ne ré-écrit qu'une seule fois à la fin.
async function dbPutMany(store, vals){
  const arr = readArr(store);
  const cp = STORE_COMPOUND[store];
  if(Array.isArray(vals) && vals.length){
    for(const val of vals){
      let idx=-1;
      if(cp) idx=arr.findIndex(it=>cp.every(f=>String(it[f])===String(val[f])));
      else { const kp=STORE_KEYS[store]; idx = kp ? arr.findIndex(it=>String(it[kp])===String(val[kp])) : -1; }
      if(idx>=0) arr[idx]=val; else arr.push(val);
    }
  }
  // Important : on confirme TOUJOURS avec le serveur, même quand il n'y a "rien de
  // nouveau" à ajouter localement (vals vide). Avant ce correctif, ce cas ne déclenchait
  // AUCUNE écriture ni vérification : un import pouvait afficher "727 déjà présents"
  // (vrai seulement localement) sans jamais confirmer que le serveur avait bien, lui
  // aussi, ces 727 clients — c'est précisément ce qui laissait l'écran revenir à une
  // ancienne valeur (ex. 319) au rechargement suivant, sans aucun message d'erreur.
  await writeArrConfirme(store, arr);
}
// Comme writeArr, mais attend en plus la VRAIE confirmation du serveur Firebase avant de
// considérer l'écriture comme réussie — réservé aux gros enregistrements groupés (un
// import) où une fausse impression de succès serait grave (voir l'incident "727 clients
// affichés, 319 au rechargement" : l'écriture avait été refusée par le serveur sans que
// personne ne le sache). Pour chaque enregistrement individuel du quotidien, writeArr()
// (rapide, sans attente) reste utilisé pour ne pas ralentir toute l'application.
async function writeArrConfirme(store, arr){
  if(isSynced(store)){
    const h=gtmHost();
    if(h){
      const pret = await attendreSyncPrete(h, store, 25000);
      if(!pret) throw new Error("Synchronisation pas encore prête : fermez puis réouvrez le module MGT, patientez quelques secondes, puis réessayez.");
      if(typeof h.gtmEcrireEtConfirmer === 'function'){
        let res;
        // On garde le vrai message d'erreur (ex(e).message) au lieu d'un "problème de
        // connexion" générique : un appel qui échoue immédiatement (ex. donnée invalide)
        // n'a souvent rien à voir avec la connexion, et le message générique empêchait de
        // trouver la vraie cause.
        try{ res = await h.gtmEcrireEtConfirmer('mgt_'+store, arr); }
        catch(e){ throw new Error("Enregistrement impossible : " + ((e && e.message) ? e.message : String(e))); }
        if(!res || res.ok !== true) throw new Error(res && res.raison ? res.raison : "Enregistrement non confirmé par le serveur.");
        return;
      }
      // Ancienne version de GTM Groupe (sans confirmation) : comportement précédent.
      let ok;
      try{ ok = h.setJSON('mgt_'+store, arr); }catch(e){ throw new Error("Enregistrement impossible (connexion). Réessayez."); }
      if(ok === false) throw new Error("Enregistrement refusé par GTM Groupe (données pas encore chargées sur cet appareil). Réessayez dans quelques secondes.");
      return;
    }
  }
  _localArrays[store]=arr;
  try{ localStorage.setItem('mgtcrm_local_'+store, JSON.stringify(arr)); }catch(e){}
}
// ===== Queues v2 (Etape A) : stores avec keyPath:'id' =====
// ===== B1 : fusion Planning[] (data-loss-safe) =====
// ===== DataManager : couche CRUD plate par client =====
const dm={_ready:false,_backup:null};
dm.init=async function(){if(this._ready)return;try{this._ready=true;}catch(e){console.warn('dm.init:',e);}};
dm.getAllClients=async function(){if(!this._ready) await this.init(); try{const r=await dbAll('crm_clients'); return r.filter(c=>!c._deleted_at);}catch(e){console.warn('dm.getAllClients:',e); return[];}};
dm.getClient=async function(id){if(!this._ready) await this.init(); try{const r=await dbGet('crm_clients',String(id)); return r&&!r._deleted_at?r:null;}catch(e){return null;}};
dm.createClient=async function(client){if(!client||typeof client!=='object'){console.warn('dm.createClient: client invalide');return null;} if(!client.ID) client.ID='N'+Date.now(); const existing=await dbGet('crm_clients',String(client.ID)); if(existing){return dm.updateClient(client.ID,client);} if(!client[fields.name]||!String(client[fields.name]).trim()){console.warn('dm.createClient: nom absent, valeur par defaut');client[fields.name]='Sans nom';} const sv=client[fields.score]; if(sv!==undefined&&sv!==null&&sv!==''&&!Number.isFinite(Number(sv))){console.warn('dm.createClient: score invalide reinitialise',sv);client[fields.score]='0';} if(client.Contacts!==undefined&&!Array.isArray(client.Contacts)){console.warn('dm.createClient: Contacts non-tableau reinitialise');client.Contacts=[];} if(client.Machines!==undefined&&!Array.isArray(client.Machines)){console.warn('dm.createClient: Machines non-tableau reinitialise');client.Machines=[];} if(client.Visites!==undefined&&!Array.isArray(client.Visites)){console.warn('dm.createClient: Visites non-tableau reinitialise');client.Visites=[];} if(client.Offres!==undefined&&!Array.isArray(client.Offres)){console.warn('dm.createClient: Offres non-tableau reinitialise');client.Offres=[];} client._created_at=client._created_at||new Date().toISOString(); client._created_by=client._created_by||syncUser(); client._created_by_user_id=client._created_by_user_id||syncUserId(); client._created_by_email=client._created_by_email||syncUserEmail(); client._updated_at=new Date().toISOString(); client._updated_by=syncUser(); client._updated_by_user_id=syncUserId(); client._updated_by_email=syncUserEmail(); client._version=1; await dbPut('crm_clients',client); return client;};
dm.updateClient=async function(id,patch){if(!patch||typeof patch!=='object'){console.warn('dm.updateClient: patch invalide');return null;} if(patch[fields.name]!==undefined&&!String(patch[fields.name]).trim()){console.warn('dm.updateClient: nom vide ignore');delete patch[fields.name];} const sv=patch[fields.score]; if(sv!==undefined&&sv!==null&&sv!==''&&!Number.isFinite(Number(sv))){console.warn('dm.updateClient: score invalide ignore',sv);delete patch[fields.score];} if(patch.Contacts!==undefined&&!Array.isArray(patch.Contacts)){console.warn('dm.updateClient: Contacts non-tableau reinitialise');patch.Contacts=[];} if(patch.Machines!==undefined&&!Array.isArray(patch.Machines)){console.warn('dm.updateClient: Machines non-tableau reinitialise');patch.Machines=[];} if(patch.Visites!==undefined&&!Array.isArray(patch.Visites)){console.warn('dm.updateClient: Visites non-tableau reinitialise');patch.Visites=[];} if(patch.Offres!==undefined&&!Array.isArray(patch.Offres)){console.warn('dm.updateClient: Offres non-tableau reinitialise');patch.Offres=[];} const existing=await dbGet('crm_clients',String(id)); if(!existing){console.warn('dm.updateClient: client introuvable',id);return null;} const curV=existing._version||1; const inV=patch._version!==undefined?patch._version:curV; if(inV<curV){console.log("SYNC LOCK:",id,"v",curV,"â†’",inV,"(REJECTED)"); ; return existing;} if(inV===curV){console.log("SYNC LOCK:",id,"v",curV,"â†’",inV,"(ACCEPTED)");const merged=Object.assign({},existing,patch); merged._updated_at=new Date().toISOString(); merged._updated_by=syncUser(); merged._updated_by_user_id=syncUserId(); merged._updated_by_email=syncUserEmail(); await dbPut('crm_clients',merged); return merged;} console.log("SYNC LOCK:",id,"v",curV,"â†’",inV,"(ACCEPTED OVERWRITE)"); ; const merged=Object.assign({},existing,patch); merged._updated_at=new Date().toISOString(); merged._updated_by=syncUser(); merged._updated_by_user_id=syncUserId(); merged._updated_by_email=syncUserEmail(); merged._version=inV; await dbPut('crm_clients',merged); return merged;};
dm.softDeleteClient=async function(id,by){const existing=await dbGet('crm_clients',String(id)); if(!existing){console.warn('dm.softDeleteClient: client introuvable',id);return;} existing._deleted_at=new Date().toISOString(); existing._deleted_by=by||syncUser(); existing._updated_at=existing._deleted_at; await dbPut('crm_clients',existing);};
dm.restoreClient=async function(id){const existing=await dbGet('crm_clients',String(id)); if(!existing) return; delete existing._deleted_at; delete existing._deleted_by; existing._updated_at=new Date().toISOString(); existing._updated_by=syncUser(); await dbPut('crm_clients',existing);};
dm.permanentDeleteClient=async function(id){await dbDel('crm_clients',String(id));};
dm.getDeletedClients=async function(){if(!this._ready) await this.init(); const all=await dbAll('crm_clients'); return all.filter(c=>c._deleted_at);};
dm.countClients=async function(){if(!this._ready) await this.init(); return dbCount('crm_clients');};
// ===== Migration : backup ancien systeme =====
// ===== PERSISTENCE (DataManager facade) =====
async function loadPersisted(){try{await dm.init();await rebuildClientCache();}catch(er){console.warn("DataManager:",er);}}
// ===== Import ponctuel depuis l'ancienne base LOCALE de cet appareil =====
// Avant le passage sur Firebase, ce CRM stockait aussi une copie de ses données directement
// dans la base locale du navigateur (IndexedDB, nom "mgt_crm_v4") sur CE téléphone/ordinateur
// précis. Si l'ancienne synchronisation (hors GTM Groupe) n'a jamais vraiment
// fonctionné (compte jamais configuré, mot de passe oublié...), ces données locales sont
// la source la plus sûre : elles ne demandent ni email ni mot de passe, juste cet appareil.
function openOldLocalDb(){
  return new Promise((resolve, reject) => {
    try {
      const req = indexedDB.open('mgt_crm_v4');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('Impossible d\'ouvrir l\'ancienne base locale.'));
      req.onblocked = () => reject(new Error('Ancienne base locale verrouillée (fermez les autres onglets de l\'application et réessayez).'));
    } catch(e) { reject(e); }
  });
}
function readOldLocalStore(idb, store){
  return new Promise((resolve) => {
    try {
      if(!idb.objectStoreNames.contains(store)){ resolve([]); return; }
      const tx = idb.transaction(store, 'readonly');
      const req = tx.objectStore(store).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => resolve([]);
    } catch(e) { resolve([]); }
  });
}
async function importFromLocalDeviceOnce(){
  if(!confirm('Récupérer les anciennes données enregistrées sur CET appareil (avant le passage sur Firebase) ?\n\nAucun mot de passe nécessaire : la recherche se fait directement dans la mémoire de ce téléphone/ordinateur.')) return;
  const report = { clients: 0, clientsSkip: 0, history: 0, historySkip: 0, settings: 0, settingsSkip: 0, tags: 0, tagsSkip: 0, historyTags: 0, historyTagsSkip: 0 };
  let idb = null;
  try {
    idb = await openOldLocalDb();
    const names = Array.from(idb.objectStoreNames || []);
    if(!names.length){ alert('Aucune ancienne base trouvée sur cet appareil (rien à récupérer ici).'); return; }

    const mergeInto = async (store, keyField) => {
      const rows = await readOldLocalStore(idb, store);
      if(!rows.length) return;
      const existing = await dbAll(store);
      const existingKeys = new Set(existing.map(it => String(it[keyField])));
      let added = 0, skipped = 0;
      for(const r of rows){
        const k = String(r[keyField]);
        if(existingKeys.has(k)){ skipped++; continue; }
        await dbPut(store, r);
        added++;
      }
      return { added, skipped };
    };

    const cRows = await readOldLocalStore(idb, 'crm_clients');
    if(cRows.length){
      const existing = await dbAll('crm_clients');
      const existingIds = new Set(existing.map(c => String(c.ID)));
      for(const c of cRows){
        if(!c || !c.ID || existingIds.has(String(c.ID))){ if(c && c.ID) report.clientsSkip++; continue; }
        await dbPut('crm_clients', c);
        report.clients++;
      }
    }
    const h = await mergeInto('crm_history', 'id'); if(h){ report.history = h.added; report.historySkip = h.skipped; }
    const s = await mergeInto('crm_settings', 'key'); if(s){ report.settings = s.added; report.settingsSkip = s.skipped; }
    const t = await mergeInto('crm_tags', 'id'); if(t){ report.tags = t.added; report.tagsSkip = t.skipped; }
    const htRows = await readOldLocalStore(idb, 'crm_history_tags');
    if(htRows.length){
      const existing = await dbAll('crm_history_tags');
      const existingKeys = new Set(existing.map(it => it.history_id + '::' + it.tag_id));
      for(const r of htRows){
        const k = r.history_id + '::' + r.tag_id;
        if(existingKeys.has(k)){ report.historyTagsSkip++; continue; }
        await dbPut('crm_history_tags', r);
        report.historyTags++;
      }
    }

    try { await rebuildClientCache(); refreshFilters(); updateStats(); render(); } catch(e){}

    const total = report.clients + report.history + report.settings + report.tags + report.historyTags;
    if(total === 0){
      alert('Base locale trouvée sur cet appareil, mais elle ne contenait aucune donnée à récupérer (déjà vide, ou déjà toutes importées).');
    } else {
      alert([
        'Récupération terminée depuis cet appareil.',
        'Clients : ' + report.clients + ' récupérés' + (report.clientsSkip ? ', ' + report.clientsSkip + ' déjà présents' : ''),
        'Historique : ' + report.history + ' récupérés' + (report.historySkip ? ', ' + report.historySkip + ' déjà présents' : ''),
        'Réglages : ' + report.settings + ' récupérés' + (report.settingsSkip ? ', ' + report.settingsSkip + ' déjà présents' : ''),
        'Étiquettes : ' + report.tags + ' récupérées' + (report.tagsSkip ? ', ' + report.tagsSkip + ' déjà présentes' : ''),
      ].join('\n'));
    }
  } catch(err) {
    alert('Erreur pendant la récupération locale : ' + (err && err.message ? err.message : err));
  } finally {
    if(idb){ try { idb.close(); } catch(e){} }
  }
}
window.importFromLocalDeviceOnce = importFromLocalDeviceOnce;

// ===== Restauration depuis un fichier de sauvegarde (.json) =====
// Utilisée par tous les boutons d'import de sauvegarde (y compris "Import" : son ancienne
// fonction vidait d'abord la liste des clients puis échouait, faute de l'ancienne base
// locale). Comprend le format "backup complet" (clé "clients" à la racine) et l'ancien format
// "sauvegarde" (savedEdits/addedClients/originalClients). N'efface jamais rien : ajoute les
// clients absents, fait ressortir ceux de la corbeille, et confirme avec le serveur.
function restoreFromBackupFile(file){
  if(!file) return;
  restoreBackupShowBusy('Lecture du fichier…');
  const reader = new FileReader();
  reader.onload = async () => {
    let report = { clients: 0, clientsSkip: 0 };
    try {
      restoreBackupShowBusy('Analyse du fichier (' + Math.round(file.size/1024/1024) + ' Mo)… cela peut prendre une minute ou deux sur un fichier volumineux.');
      // Laisse le navigateur peindre le message ci-dessus avant le JSON.parse (qui bloque le
      // thread principal pour de bon sur un gros fichier) : sans ce délai, le message ne
      // s'affiche jamais avant que l'écran ne se fige, donnant l'impression d'un plantage.
      await new Promise(r => setTimeout(r, 30));
      const data = JSON.parse(String(reader.result || ''));
      if(!data || typeof data !== 'object') throw new Error('Fichier illisible (pas un JSON valide).');

      // Les PDF/photos joints aux offres et au planning sont parfois enregistrés en base64
      // directement dans le JSON : sur un gros fichier, ça peut représenter 40+ Mo à elles
      // seules et faire ramer (voire planter) le navigateur d'un téléphone pendant l'import.
      // On les retire ici (elles restent consultables depuis l'ancien système si besoin) —
      // le reste de la fiche client (contacts, historique, offres, factures...) est conservé
      // intégralement.
      let piecesOmises = 0;
      const toutClients = Array.isArray(data.clients) ? data.clients : [];
      for(const c of toutClients){
        if(!c || typeof c !== 'object') continue;
        for(const key of ['Offres', 'Planning']){
          const arr = Array.isArray(c[key]) ? c[key] : null;
          if(!arr) continue;
          for(const item of arr){
            if(!item || typeof item !== 'object') continue;
            for(const [champ, drapeau] of [['pdfData','pdfOmis'],['photoData','photoOmise']]){
              const v = item[champ];
              if(typeof v === 'string' && v.length > 2000){ item[champ] = ''; item[drapeau] = true; piecesOmises++; }
            }
          }
        }
      }

      let toImport = [];
      if(Array.isArray(data.clients) && data.clients.length){
        // Format "backup complet" (exportFullBackup) : liste de clients à la racine.
        toImport = data.clients;
      } else if(data.savedEdits || data.addedClients || data.originalClients){
        // Ancien format "sauvegarde légère" (exportBackup).
        const map = new Map();
        const saved = (typeof data.savedEdits === 'object' && !Array.isArray(data.savedEdits)) ? data.savedEdits : {};
        const adds = Array.isArray(data.addedClients) ? data.addedClients : [];
        const del = Array.isArray(data.deletedClients) ? data.deletedClients : [];
        const delSet = new Set(del.map(String));
        const orig = Array.isArray(data.originalClients) ? data.originalClients : [];
        if(orig.length){
          for(const c of orig){
            const id = String(c.ID || '');
            if(id && !delSet.has(id)){ map.set(id, Object.assign({}, c, saved[id] || {})); }
          }
          for(const c of adds){
            const id = String(c.ID || '');
            if(id && !delSet.has(id)){ map.set(id, Object.assign({}, c, map.get(id) || {}, saved[id] || {})); }
          }
        } else {
          for(const [id, val] of Object.entries(saved)){
            if(val && typeof val === 'object'){ const p = Object.assign({ ID: id }, val); delete p._deleted_at; map.set(String(id), p); }
          }
          for(const c of adds){
            const id = String(c.ID || '');
            if(id && !delSet.has(id)) map.set(id, Object.assign(map.get(id) || {}, c));
          }
        }
        toImport = [...map.values()];
      } else {
        throw new Error('Format de fichier non reconnu (ni "clients", ni "savedEdits/addedClients").');
      }

      const existing = await dbAll('crm_clients');
      const existingById = new Map(existing.map(c => [String(c.ID), c]));
      let traite = 0;
      let sortisCorbeille = 0;
      const aAjouter = [];
      for(const c of toImport){
        traite++;
        if(!c || typeof c !== 'object' || !c.ID) continue;
        const id = String(c.ID);
        const dejaLa = existingById.get(id);
        if(dejaLa){
          // Client de la sauvegarde qui se trouve à la CORBEILLE sur cet appareil : avant, il
          // était compté "déjà présent" et restait caché (non compté au tableau de bord). Une
          // restauration le fait réapparaître ; sa fiche actuelle est conservée telle quelle.
          if(dejaLa._deleted_at && !c._deleted_at){
            const r = Object.assign({}, dejaLa);
            delete r._deleted_at; delete r._deleted_by;
            r._updated_at = new Date().toISOString();
            aAjouter.push(r);
            sortisCorbeille++;
          } else {
            report.clientsSkip++;
          }
          continue;
        }
        aAjouter.push(c);
        report.clients++;
        if(traite % 50 === 0 || traite === toImport.length){
          restoreBackupShowBusy('Preparation… ' + traite + ' / ' + toImport.length + ' clients traites.');
        }
      }
      // Un seul envoi groupe vers Firebase pour tous les nouveaux clients, au lieu d'un
      // envoi par client (voir dbPutMany) : c'est ce qui rendait l'import très long/bloqué.
      restoreBackupShowBusy('Enregistrement de ' + aAjouter.length + ' clients…');
      await dbPutMany('crm_clients', aAjouter);

      restoreBackupShowBusy('Mise à jour de la liste des clients…');
      try { await rebuildClientCache(); refreshFilters(); updateStats(); render(); } catch(e){}

      // Les offres, factures, machines, visites et le planning de chaque client sont inclus
      // directement dans sa fiche (ils voyagent avec elle, pas besoin d'étape séparée) : les
      // modules Facturation & Lettrage et Calendrier commercial les lisent déjà depuis là.
      // On alimente aussi la table d'historique séparée (utilisée par SAV et la fiche client)
      // à partir du planning de chaque client restauré, pour que cette vue soit à jour aussi.
      let histReport = { migrated: 0, skipped: 0 };
      let histErreur = null;
      try { histReport = await migratePlanningToHistory(); } catch(e){ histErreur = (e && e.message) ? e.message : String(e); }

      // Total réellement présent (hors corbeille) après restauration : c'est ce chiffre que le
      // tableau de bord doit afficher, y compris après actualisation.
      let totalVisibles = null;
      try { totalVisibles = (await dbAll('crm_clients')).filter(c => !c._deleted_at).length; } catch(e){}
      alert([
        'Restauration terminée.',
        'Clients : ' + report.clients + ' importés' + (report.clientsSkip ? ', ' + report.clientsSkip + ' déjà présents (ignorés)' : ''),
      ].concat(sortisCorbeille ? ['Clients ressortis de la corbeille : ' + sortisCorbeille] : [])
       .concat(totalVisibles !== null ? ['Total clients dans la base : ' + totalVisibles] : [])
       .concat([
        '(offres, factures, machines, visites et planning inclus dans chaque fiche client)',
        histErreur
          ? '⚠️ Historique (SAV / fiche client) NON enregistré : ' + histErreur
          : 'Historique (SAV / fiche client) : ' + histReport.migrated + ' évènements ajoutés' + (histReport.skipped ? ', ' + histReport.skipped + ' déjà présents' : ''),
      ]).concat(piecesOmises ? ['Pièces jointes (PDF/photos) retirées pour alléger l\'import : ' + piecesOmises] : []).join('\n'));
    } catch(err) {
      alert('Erreur pendant la restauration : ' + (err && err.message ? err.message : err));
    } finally {
      restoreBackupHideBusy();
    }
  };
  reader.onerror = () => { restoreBackupHideBusy(); alert('Erreur pendant la lecture du fichier.'); };
  reader.readAsText(file, 'utf-8');
}
// Indicateur plein écran pendant l'import : sur un gros fichier (plusieurs dizaines de Mo),
// le traitement peut prendre plusieurs minutes sur un téléphone, et sans ce message visible,
// l'écran qui ne bouge pas donne l'impression que l'application est plantée.
function restoreBackupShowBusy(texte){
  let el = document.getElementById('restoreBackupBusy');
  if(!el){
    el = document.createElement('div');
    el.id = 'restoreBackupBusy';
    el.style.cssText = 'position:fixed;inset:0;z-index:999999;background:rgba(10,15,22,.72);color:#fff;display:flex;align-items:center;justify-content:center;padding:24px;text-align:center;font:600 15px system-ui,sans-serif;';
    el.innerHTML = '<div style="max-width:320px;display:flex;flex-direction:column;gap:14px;align-items:center;"><div style="width:34px;height:34px;border:3px solid rgba(255,255,255,.3);border-top-color:#fff;border-radius:50%;animation:restoreBackupSpin 0.8s linear infinite;"></div><div id="restoreBackupBusyText"></div></div><style>@keyframes restoreBackupSpin{to{transform:rotate(360deg)}}</style>';
    document.body.appendChild(el);
  }
  const t = document.getElementById('restoreBackupBusyText');
  if(t) t.textContent = texte || 'Veuillez patienter…';
  el.style.display = 'flex';
}
function restoreBackupHideBusy(){
  const el = document.getElementById('restoreBackupBusy');
  if(el) el.style.display = 'none';
}
function openRestoreBackupPicker(){
  let input = document.getElementById('restoreBackupFileInput');
  if(!input){
    input = document.createElement('input');
    input.type = 'file'; input.accept = '.json,application/json'; input.id = 'restoreBackupFileInput'; input.style.display = 'none';
    document.body.appendChild(input);
    input.addEventListener('change', (e) => { const f = e.target.files && e.target.files[0]; input.value=''; if(f) restoreFromBackupFile(f); });
  }
  input.click();
}
window.openRestoreBackupPicker = openRestoreBackupPicker;

// ===== DataManager History (dmh) =====
const dmh = { _ready: false };
dmh.init = async function() { if (!this._ready) this._ready = true; };
dmh.getAll = async function() { try { const r = await dbAll('crm_history'); return r.filter(h => !h._deleted_at); } catch(e) { return []; } };
dmh.get = async function(id) { try { const r = await dbGet('crm_history', id); return r && !r._deleted_at ? r : null; } catch(e) { return null; } };
dmh.create = async function(entry) { if (!entry || typeof entry !== 'object') return null; entry.id = entry.id || 'H' + Date.now(); entry._version = 1; entry._created_at = entry._created_at || new Date().toISOString(); entry._created_by = entry._created_by || syncUser(); entry._updated_at = entry._updated_at || entry._created_at; await dbPut('crm_history', entry); return entry; };
dmh.update = async function(id, patch) { const existing = await dbGet('crm_history', id); if (!existing) { return dmh.create(Object.assign({ id }, patch)); } const curV = existing._version || 1; const inV = patch._version !== undefined ? patch._version : curV; if (inV < curV) { console.log('HISTORY_LOCK:', id, 'v', curV, '->', inV, 'REJECTED'); return existing; } const merged = Object.assign({}, existing, patch); merged._version = curV + 1; merged._updated_at = new Date().toISOString(); merged._updated_by = syncUser(); await dbPut('crm_history', merged); return merged; };
dmh.softDelete = async function(id) { const existing = await dbGet('crm_history', id); if (!existing) return; existing._deleted_at = new Date().toISOString(); existing._updated_at = existing._deleted_at; await dbPut('crm_history', existing); };
dmh.permanentDelete = async function(id) { await dbDel('crm_history', id); };
dmh.getByEntity = async function(entityType, entityId) { const all = await dmh.getAll(); return all.filter(h => h.entity_type === entityType && h.entity_id === entityId); };
dmh.getByEventType = async function(eventType) { const all = await dmh.getAll(); return all.filter(h => h.event_type === eventType); };
dmh.count = async function() { return dbCount('crm_history'); };


// ===== DataManager Settings (dms) =====
const dms = { _ready: false, _cache: {} };
dms.init = async function() { if (!this._ready) { this._ready = true; try { const all = await dbAll('crm_settings'); all.forEach(s => this._cache[s.key] = s.value); } catch(e) {} } };
dms.get = async function(key) { if (this._cache[key] !== undefined) return this._cache[key]; try { const r = await dbGet('crm_settings', key); this._cache[key] = r ? r.value : undefined; return this._cache[key]; } catch(e) { return undefined; } };
dms.set = async function(key, value, description, category) { const existing = await dbGet('crm_settings', key); const entry = { key, value: String(value), description: description || '', category: category || 'general', updated_at: new Date().toISOString() }; await dbPut('crm_settings', entry); this._cache[key] = String(value); };
dms.getAll = async function() { try { return await dbAll('crm_settings'); } catch(e) { return []; } };
dms.delete = async function(key) { await dbDel('crm_settings', key); delete this._cache[key]; };

// ===== MIGRATION QUEUES V2 (Etape A) : jamais de clear, jamais de suppression des anciennes queues =====

// ===== DataManager Tags (dmt) =====
const dmt = { _ready: false };
dmt.init = async function() { if (!this._ready) this._ready = true; };
dmt.getAll = async function() { try { return await dbAll('crm_tags'); } catch(e) { return []; } };
dmt.create = async function(tag) { if (!tag || !tag.id || !tag.name) return null; await dbPut('crm_tags', tag); return tag; };
dmt.delete = async function(id) { await dbDel('crm_tags', id); await dbDel('crm_history_tags', ['history_id', id]); };
dmt.addTagToHistory = async function(historyId, tagId) { const pair = { history_id: historyId, tag_id: tagId }; try { await dbPut('crm_history_tags', pair); } catch(e) {} };
dmt.removeTagFromHistory = async function(historyId, tagId) { try { await dbDel('crm_history_tags', [historyId, tagId]); } catch(e) {} };
dmt.getHistoryTags = async function(historyId) { try { const all = await dbAll('crm_history_tags'); return all.filter(p => p.history_id === historyId).map(p => p.tag_id); } catch(e) { return []; } };

// ===== Migration : Planning[] -> crm_history =====
async function migratePlanningToHistory() {
  const all = await dm.getAllClients();
  // Un seul dbAll() + un seul dbPutMany() a la fin (au lieu d'un dbGet + dbPut par
  // evenement) : avec 700+ clients, chacun ayant plusieurs entrees de planning, l'ancienne
  // version pouvait declencher des milliers d'ecritures Firebase du tableau complet d'un coup.
  const existingHistory = await dbAll('crm_history');
  const existingIds = new Set(existingHistory.map(h => String(h.id)));
  let migrated = 0, skipped = 0;
  const aAjouter = [];
  for (const c of all) {
    const list = Array.isArray(c.Planning) ? c.Planning : [];
    for (const a of list) {
      if (!a || (!a.date && !a.relanceDate && !a.type && !a.objective && !a.status)) { skipped++; continue; }
      if (a.id && existingIds.has(String(a.id))) { skipped++; continue; }
      const eventType = mapPlanningTypeToEventType(a.type);
      const entry = {
        id: a.id || ('H' + Date.now() + '_' + __mgtAlea().toString(36).slice(2, 8)),
        entity_type: 'CLIENT',
        entity_id: String(c.ID || c[fields.id]),
        event_type: eventType,
        subject: a.objective || a.type || '',
        description: '',
        event_date: a.date || a.relanceDate || null,
        due_date: a.relanceDate || null,
        priority: mapPriority(a.priority),
        status: mapStatus(a.status),
        progress: norm(a.status).includes('termine') ? 100 : norm(a.status).includes('en cours') ? 50 : 0,
        assigned_to_user_id: a.commercial || '',
        source: a.source || 'manuel',
        _version: 1,
        _created_at: new Date().toISOString(),
        _created_by: syncUser(),
        _updated_at: new Date().toISOString()
      };
      if (a.photoData) entry.description = '[photo:' + (a.photoName || 'photo') + ']';
      existingIds.add(String(entry.id));
      aAjouter.push(entry);
      migrated++;
    }
  }
  await dbPutMany('crm_history', aAjouter);
  await dms.set('migration_planning_to_history_done', '1', 'Migration Planning->history effectuee');
  toast('Migration: ' + migrated + ' evenements crees, ' + skipped + ' ignores.');
  return { migrated, skipped };
}
function mapPlanningTypeToEventType(t) {
  const s = norm(t || '');
  if (s.includes('sav') || s.includes('urgent')) return 'VISITE_SAV';
  if (s.includes('offre') || s.includes('devis')) return 'OFFRE';
  if (s.includes('appel')) return 'APPEL';
  if (s.includes('email') || s.includes('mail')) return 'EMAIL';
  if (s.includes('whatsapp') || s.includes('whats')) return 'WHATSAPP';
  if (s.includes('visite')) return 'VISITE_COMMERCIALE';
  if (s.includes('installation')) return 'INSTALLATION';
  if (s.includes('formation')) return 'FORMATION';
  if (s.includes('facture') || s.includes('paiement') || s.includes('recouvrement')) return 'FACTURE';
  if (s.includes('livraison')) return 'LIVRAISON';
  if (s.includes('transit')) return 'TRANSIT';
  if (s.includes('fournisseur')) return 'FOURNISSEUR';
  if (s.includes('magasin') || s.includes('stock')) return 'MAGASIN';
  if (s.includes('administr') || s.includes('calcul') || s.includes('rapport') || s.includes('document')) return 'TACHE';
  if (s.includes('relance') || s.includes('rappel')) return 'RELANCE';
  if (s.includes('reunion') || s.includes('rendez')) return 'RENDEZ_VOUS';
  if (s.includes('note')) return 'NOTE';
  return 'AUTRE';
}
function mapPriority(p) {
  const s = norm(p || '');
  if (s.includes('haute') || s.includes('urgent') || s === 'a') return 'Haute';
  if (s.includes('moyenne') || s === 'b') return 'Moyenne';
  return 'Basse';
}
function mapStatus(s) {
  const n = norm(s || '');
  if (n.includes('termine') || n.includes('realise') || n.includes('fait')) return 'Termine';
  if (n.includes('en cours') || n.includes('plan')) return 'En cours';
  if (n.includes('annule')) return 'Annule';
  if (n.includes('report')) return 'Reporte';
  return 'Planifie';
}

// ===== ÉTAT DE SYNCHRONISATION ET IDENTITÉ =====
// Les données passent par GTM Groupe (Firebase) : l'état affiché est celui-là.
function updateHeaderSyncStatus(){var el=document.getElementById('headerSyncStatus'); if(!el) return; var dot=el.querySelector('.headerSyncDot'), label=document.getElementById('headerSyncLabel'); if(dot) dot.className='headerSyncDot green'; if(label) label.textContent='GTM Groupe';}
function setSyncStatus(){var el=document.getElementById('syncStatus'); if(!el) return; el.textContent='Via GTM Groupe'; el.className='syncStatus online';}
// Identité : le compte connecté dans GTM Groupe (avant : celui de l'ancienne connexion séparée,
// qui n'existe plus — d'où "Equipe MGT" sur toutes les fiches depuis l'intégration).
function syncUser(){try{var n=window.parent&&window.parent!==window&&typeof window.parent.getCurrentUserName==='function'&&window.parent.getCurrentUserName();if(n)return String(n);}catch(e){}return 'Equipe MGT';}
function syncUserId(){return '';}
function syncUserEmail(){return '';}
function syncAuditPayload(){return{user_id:syncUserId(),email:syncUserEmail(),name:syncUser()};}
// ===== SETUP SYNC UI =====
// ===== DETECTION RESEAU =====
// ===== INITIALISATION =====
// Restes de l'ancienne synchronisation (hors GTM Groupe) gardés sur l'appareil (files d'attente jamais
// envoyées qui grossissaient à chaque modification, journaux, réglages, session) : supprimés
// une fois pour toutes. Seules ces clés précises sont concernées.
function nettoyerAncienneSynchro(){try{['mgtcrm_local_sync_queue','mgtcrm_local_sync_queue_v2','mgtcrm_local_sync_queue_backup','mgtcrm_local_history_queue','mgtcrm_local_history_queue_v2','mgtcrm_local_history_queue_backup','mgtcrm_local_sync_logs','mgt_sync_v2_enabled','mgt_last_event_ts','mgt_crm_profile_v1','base_clients_tunisie_supabase_v1','base_clients_tunisie_supabase_v2'].forEach(function(k){try{localStorage.removeItem(k);}catch(e){}}); for(var i=localStorage.length-1;i>=0;i--){var k=localStorage.key(i); if(k&&/^sb-[a-z0-9]+-auth-token$/.test(k)){try{localStorage.removeItem(k);}catch(e){}}} var ad=appDataLocal(); if(ad&&Object.prototype.hasOwnProperty.call(ad,'supabaseConfig')){delete ad.supabaseConfig; appDataSave(ad);}}catch(e){}}
async function initApp(){nettoyerAncienneSynchro();try{await dbSet('app_data','device_id',DEVICE_ID);}catch(e){} await dm.init();await dmh.init();await dms.init();await dmt.init();window._historyCache=await dmh.getAll();
await loadPersisted();}
// ===== SOFT DELETE (DataManager) =====
async function softDeletedClients(){try{return await dm.getDeletedClients();}catch(e){return [];}}
async function deleteClientSoft(c){if(!c||!c[fields.id]) return; const nom=c[fields.name]||'ce client'; if(!confirm('Supprimer '+nom+' ?\n\nLe client sera masque mais reste dans la corbeille (restauration possible).')) return; const id=String(c[fields.id]); await dm.softDeleteClient(id); ; await rebuildClientCache(); state.selected=null; state.edit=false; ; refreshFilters(); updateStats(); render(); toast('Client supprime (corbeille).');}
async function restoreClient(c){if(!c||!c[fields.id]) return; const id=String(c[fields.id]); await dm.restoreClient(id); await rebuildClientCache(); toast('Client restaure.'); closeDiagnostic(); openTrash();}
async function permanentDelete(id){const cid=String(id); if(!await MGT_DLG.confirmer('Supprimer definitivement ce client ?\n\nCette action est irreversible.')) return; await dm.permanentDeleteClient(cid); await rebuildClientCache();}
async function openTrash(){closeDiagnostic(); const modal=document.getElementById('trashModal'); const body=document.getElementById('trashBody'); if(!modal||!body) return; const items=await softDeletedClients(); body.innerHTML=items.length?items.map(c=>'<div class="trashItem"><div><div class="trashName">'+esc(c[fields.name]||'Sans nom')+'</div><div class="trashMeta">'+esc(c[fields.activity]||'')+' | Supprime le '+(c._deleted_at?dateFr(c._deleted_at):'?')+' par '+(c._deleted_by||'?')+'</div></div><div style="display:flex;gap:6px"><button class="restoreBtn" data-restore-id="'+esc(c[fields.id])+'">Restaurer</button><button class="trashBtn" data-permanent-delete-id="'+esc(c[fields.id])+'">Supprimer definitivement</button></div></div>').join(''):'<div class="empty">Aucun client dans la corbeille.</div>'; body.querySelectorAll('[data-restore-id]').forEach(btn=>btn.onclick=async()=>{const s=(await softDeletedClients()).find(x=>String(x[fields.id])===btn.dataset.restoreId); if(s) await restoreClient(s);}); body.querySelectorAll('[data-permanent-delete-id]').forEach(btn=>btn.onclick=async()=>{await permanentDelete(btn.dataset.permanentDeleteId); openTrash();}); modal.hidden=false;}
function deleteClient(c){deleteClientSoft(c);}
function copyContact(c){const txt=[c[fields.name],groupName(c)?'Groupe: '+groupName(c):''].concat(validContacts(c).map(x=>[x.key?'CLE':'',x.name,x.position,x.mobile,x.email].filter(Boolean).join(' - '))).filter(Boolean).join('\n'); if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(txt).then(()=>toast('Contact copie.'),()=>toast(txt));}else{toast(txt);}}
// ===== DIAGNOSTIC =====
function openDiagnostic(){const modal=document.getElementById('diagnosticModal'); const grid=document.getElementById('diagGrid'); const logBody=document.getElementById('diagLogBody'); if(!modal) return; modal.hidden=false; renderDiagnostic(grid,logBody);}
function closeDiagnostic(){const modal=document.getElementById('diagnosticModal'); if(modal) modal.hidden=true;}
async function renderDiagnostic(grid,logBody){if(!grid||!logBody) return; const online=navigator.onLine; const connecte=!!gtmHost(); const dmCount=await dm.countClients(); const historyCount=await dmh.count(); const deletedItems=await softDeletedClients(); const deletedCount=deletedItems.length; grid.innerHTML='<div class="diagCard"><span>Connexion Internet</span><div class="diagStat '+(online?'diagOk':'diagBad')+'">'+(online?'En ligne':'Hors ligne')+'</div></div>'+'<div class="diagCard"><span>Synchronisation (GTM Groupe / Firebase)</span><div class="diagStat '+(connecte?'diagOk':'diagWarn')+'">'+(connecte?'Connectee':'Non disponible (ouvrir le CRM depuis GTM Groupe)')+'</div></div>'+'<div class="diagCard"><span>Donnees clients</span><div class="diagStat">'+CLIENTS.length+' affiches</div><div style="color:var(--muted);font-size:12px">'+dmCount+' clients enregistres | '+deletedCount+' supprimes</div></div>'+'<div class="diagCard"><span>Historique (fiches client)</span><div class="diagStat '+(historyCount>0?'diagOk':'diagWarn')+'">'+historyCount+' evenements</div></div>'+'<div class="diagCard"><span>Appareil</span><div class="diagStat diagOk" style="font-size:11px">'+DEVICE_ID.slice(0,20)+'&hellip;</div></div>'; logBody.innerHTML='<div class="empty">Journal technique non disponible (ancien systeme de synchronisation retire ; les donnees passent desormais par GTM Groupe / Firebase).</div>';}
function updateStats(){const total=document.getElementById('totalCount');const priorityA=document.getElementById('aCount');if(total)total.textContent=CLIENTS.length;if(priorityA)priorityA.textContent=CLIENTS.filter(c=>String(c[fields.importance]||'').startsWith('A')).length;}
function uniq(arr){return [...new Set(arr.filter(Boolean))].sort((a,b)=>a.localeCompare(b,'fr'));}
function fillSelect(id, values){const el=document.getElementById(id); const current=el.value; el.querySelectorAll('option:not(:first-child)').forEach(o=>o.remove()); values.forEach(v=>{const o=document.createElement('option');o.value=v;o.textContent=v;el.appendChild(o);}); el.value=values.includes(current)?current:'';}
function setup(){updateStats(); refreshFilters(); ['q','importance','region','clientType','groupFilter','offerFilter','activite','effectif'].forEach(id=>document.getElementById(id).addEventListener('input', e=>{state[id==='q'?'q':id]=e.target.value; render();})); document.getElementById('resetBtn').onclick=resetFilters; document.getElementById('exportBtn').onclick=()=>exportExcel(filtered(),'clients_resultats.xls'); document.getElementById('exportAllBtn').onclick=()=>exportExcel(CLIENTS,'base_clients_tunisie_modifiee.xls'); document.getElementById('backupExportBtn').onclick=exportBackup; document.getElementById('backupFullBtn').onclick=exportFullBackup; document.getElementById('backupImportBtn').onclick=()=>document.getElementById('backupFile').click(); document.getElementById('backupFile').onchange=e=>{const f=e.target.files&&e.target.files[0]; e.target.value=''; restoreFromBackupFile(f);}; document.getElementById('addClientBtn').onclick=newClient; ; render();}
function refreshFilters(){fillSelect('importance', uniq(CLIENTS.map(c=>c[fields.importance]))); fillSelect('region', uniq(CLIENTS.flatMap(c=>splitVals(c[fields.region])))); fillSelect('clientType', uniq(typeOptions.concat(CLIENTS.map(clientType)))); fillSelect('groupFilter', uniq(CLIENTS.map(groupName))); fillSelect('activite', uniq(CLIENTS.flatMap(c=>splitVals(c[fields.activity]))));}
function resetFilters(){state.q=state.importance=state.region=state.clientType=state.groupFilter=state.offerFilter=state.activite=state.effectif=''; ['q','importance','region','clientType','groupFilter','offerFilter','activite','effectif'].forEach(id=>document.getElementById(id).value=''); render();}
function staffNumber(v){const n=Number(String(v||'').replace(/[^0-9]/g,'')); return Number.isFinite(n)?n:0;}
function matchEffectif(v,range){const n=staffNumber(v); if(range==='0') return n===0; if(range==='1-49') return n>=1&&n<=49; if(range==='50-99') return n>=50&&n<=99; if(range==='100-199') return n>=100&&n<=199; if(range==='200-499') return n>=200&&n<=499; if(range==='500+') return n>=500; return true;}
function cleanLocationPart(x){const v=String(x||'').replace(/\s+/g,' ').trim(); if(!v) return ''; if(/[0-9]{3,}/.test(v)) return ''; if(/\b(rue|route|avenue|av\.|immeuble|imm|bloc|lot|lotissement|km|bp|zi|z\.i|zone industrielle|residence|local|adresse)\b/i.test(v)) return ''; return v;}
function shortLocation(c){const parts=uniq(splitVals(c[fields.city]).concat(splitVals(c[fields.region])).map(cleanLocationPart).filter(Boolean)); return parts.slice(0,4).join(' | ')||'-';}
function clientType(c){return c[fields.clientType]||'Non classe';}
function typeBadge(c){return '<span class="pill typeBadge">'+esc(clientType(c))+'</span>';}
function groupName(c){return c[fields.group]||'';}
function groupBadge(c){const g=groupName(c); return g?'<span class="pill groupBadge">'+esc(g)+'</span>':'-';}
function contactList(c){if(Array.isArray(c.Contacts)) return c.Contacts; const names=splitVals(c[fields.contact]); const emails=splitVals(c[fields.email]); const phones=splitVals(c[fields.phone]); const max=Math.max(names.length,emails.length,phones.length,1); const list=[]; for(let i=0;i<max;i++){list.push({name:names[i]||'',position:'',email:emails[i]||'',mobile:phones[i]||'',key:i===0&&Boolean(names[i]||emails[i]||phones[i])});} return list;}
function validContacts(c){return contactList(c).filter(x=>x&&((x.name||'').trim()||(x.position||'').trim()||(x.email||'').trim()||(x.mobile||'').trim()));}
function mainContact(c){const list=validContacts(c); return list.find(x=>x.key)||list[0]||{};}
function contactText(c){return validContacts(c).map(x=>[x.key?'CLE':'',x.name,x.position,x.email,x.mobile].filter(Boolean).join(' - ')).join(' | ');}
function machineList(c){return Array.isArray(c.Machines)?c.Machines:[];}
function validMachines(c){return machineList(c).filter(x=>x&&((x.commercial||'').trim()||(x.model||'').trim()||(x.serial||'').trim()||(x.year||'').trim()));}
function visitList(c){return Array.isArray(c.Visites)?c.Visites:[];}
function validVisits(c){return visitList(c).filter(x=>x&&((x.date||'').trim()||(x.note||'').trim()));}
function latestVisit(c){const direct={date:c[fields.lastVisit]||'',note:c[fields.lastVisitNote]||''}; if(direct.date||direct.note) return direct; const visits=validVisits(c); return visits.length?visits[visits.length-1]:direct;}
function machineText(c){return validMachines(c).map(m=>[m.commercial,m.model,m.serial,m.year].filter(Boolean).join(' ')).join(' | ');}
function visitText(c){const last=latestVisit(c); return validVisits(c).map(v=>[v.date,v.note].filter(Boolean).join(' ')).concat([last.date,last.note]).filter(Boolean).join(' | ');}
function offerList(c){return Array.isArray(c.Offres)?c.Offres:[];}
function validOffers(c){return offerList(c).filter(x=>x&&((x.type||'').trim()||(x.acceptance||'').trim()||(x.progress||'').trim()||(x.status||'').trim()||(x.reminder||'').trim()||(x.sentDate||'').trim()||String(x.amount||'').trim()||String(x.probability||'').trim()||(x.result||'').trim()||(x.note||'').trim()));}
function isActiveOffer(o){const s=norm(o.status||'En attente'); return !s.includes('non actif')&&!s.includes('perdu')&&!s.includes('annule')&&!s.includes('archive');}
function parseDateValue(v){const s=String(v||'').trim(); let m=s.match(/^(\d{4})-(\d{2})-(\d{2})$/); if(m) return new Date(Number(m[1]),Number(m[2])-1,Number(m[3])); m=s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/); if(m) return new Date(Number(m[3]),Number(m[2])-1,Number(m[1])); return null;}
function daysUntil(v){const d=parseDateValue(v); if(!d) return null; const today=new Date(); today.setHours(0,0,0,0); d.setHours(0,0,0,0); return Math.round((d-today)/86400000);}
function offerRelanceLevel(o){if(!isActiveOffer(o)) return ''; const d=daysUntil(o.reminder); if(d===null) return ''; if(d<0) return 'depassee'; if(d===0) return 'aujourdhui'; if(d<=7) return 'proche'; return '';}
function offerRelanceText(o){const level=offerRelanceLevel(o); if(level==='depassee') return 'Relance depassee'; if(level==='aujourdhui') return 'Relance aujourd hui'; if(level==='proche') return 'Relance proche'; return o.reminder||'';}
function hasActiveOffer(c){return validOffers(c).some(isActiveOffer);}
function hasRelanceOffer(c){return validOffers(c).some(o=>Boolean(offerRelanceLevel(o)));}
function offerText(c){return validOffers(c).map(o=>[o.type,o.acceptance,o.progress,o.status,o.reminder,o.note].filter(Boolean).join(' ')).join(' | ');}
function offerBadge(c){const list=validOffers(c); if(!list.length) return '<span class="pill offerBadge off">Sans offre</span>'; const active=list.filter(isActiveOffer).length; if(hasRelanceOffer(c)) return '<span class="pill offerBadge">Relance offre</span>'; if(active) return '<span class="pill offerBadge">Offre active '+active+'</span>'; return '<span class="pill offerBadge off">Offre non active</span>';}
function relanceBadge(o){const level=offerRelanceLevel(o); if(!level) return ''; const txt=offerRelanceText(o); const cls=level==='proche'?' warn':''; return '<span class="alertBadge'+cls+'">'+esc(txt)+'</span>';}
function filtered(){const nq=norm(state.q); return CLIENTS.filter(c=>{const hay=norm([c[fields.name],c[fields.activity],shortLocation(c),groupName(c),c[fields.contact],c[fields.email],c[fields.phone],c[fields.staff],clientType(c),contactText(c),machineText(c),visitText(c),offerText(c)].join(' ')); if(nq&&!hay.includes(nq)) return false; if(state.importance&&c[fields.importance]!==state.importance) return false; if(state.region&&!splitVals(c[fields.region]).includes(state.region)) return false; if(state.clientType&&clientType(c)!==state.clientType) return false; if(state.groupFilter&&groupName(c)!==state.groupFilter) return false; if(state.offerFilter==='active'&&!hasActiveOffer(c)) return false; if(state.offerFilter==='relance'&&!hasRelanceOffer(c)) return false; if(state.offerFilter==='none'&&validOffers(c).length) return false; if(state.activite&&!splitVals(c[fields.activity]).includes(state.activite)) return false; if(state.effectif&&!matchEffectif(c[fields.staff],state.effectif)) return false; return true;}).sort((a,b)=>Number(b[fields.score]||0)-Number(a[fields.score]||0)||String(a[fields.name]).localeCompare(String(b[fields.name]),'fr'));}
function setShownCount(n){const a=document.getElementById('shownCount');const b=document.getElementById('headerShownCount');if(a)a.textContent=n;if(b)b.textContent=n;}
function render(){const rows=filtered(); setShownCount(rows.length); document.getElementById('resultNote').textContent=rows.length+' client(s) trouve(s)'; const tb=document.getElementById('tbody'); tb.innerHTML=''; rows.slice(0,500).forEach((c,i)=>{const tr=document.createElement('tr'); const key=mainContact(c); const group=groupName(c); if(state.selected&&state.selected[fields.id]===c[fields.id]) tr.className='active'; if(c._updated_at) tr.classList.add('changed'); tr.innerHTML='<td><div class="name">'+esc(c[fields.name])+'</div><div class="muted">'+esc(c[fields.activity])+'</div></td><td>'+esc(shortLocation(c))+'</td><td>'+(group?'<button class="groupBtn" data-group="'+esc(group)+'">'+esc(group)+'</button>':'-')+'</td><td><div class="name">'+esc(key.name||'-')+'</div>'+(key.key?'<span class="keyBadge">Personne cle</span>':'')+'<div class="muted">'+esc(key.position||'')+'</div></td><td><div>'+esc(key.mobile||c[fields.phone]||'-')+'</div><div class="muted">'+esc(key.email||c[fields.email]||'')+'</div></td><td>'+typeBadge(c)+'</td><td>'+offerBadge(c)+'</td><td><span class="pill '+clsImp(c[fields.importance])+'">'+esc(c[fields.importance])+'</span></td><td><span class="score '+scoreClass(c[fields.score])+'">'+esc(c[fields.score])+'</span></td>'; const groupBtn=tr.querySelector?tr.querySelector('[data-group]'):null; if(groupBtn) groupBtn.onclick=e=>{e.stopPropagation(); state.groupFilter=group; document.getElementById('groupFilter').value=group; render();};     tr.onclick=()=>{state.selected=c; state.edit=false; ; renderDetail(c); [...tb.children].forEach(x=>x.classList.remove('active')); tr.classList.add('active');}; tb.appendChild(tr); if(i===0 && !state.selected){state.selected=c; renderDetail(c); tr.classList.add('active');}}); if(!rows.length){document.getElementById('detail').innerHTML='<div class="empty">Aucun resultat</div>'; state.selected=null;} if(state.selected){const fresh=CLIENTS.find(c=>c[fields.id]===state.selected[fields.id]); if(fresh) state.selected=fresh; renderDetail(state.selected);}}
function contactsView(c){const list=validContacts(c); if(!list.length) return block('Contacts personnels','-'); return '<div class="field"><label>Contacts personnels</label><div class="contactList">'+list.map(x=>'<div class="contactCard"><strong>'+esc(x.name||'Contact sans nom')+'</strong>'+(x.key?'<span class="keyBadge">Personne cle</span>':'')+'<div class="contactMeta">'+esc(x.position||'Poste non renseigne')+'</div><div class="contactMeta">Email : '+esc(x.email||'-')+'</div><div class="contactMeta">Portable : '+esc(x.mobile||'-')+'</div></div>').join('')+'</div></div>';}
function machinesView(c){const list=validMachines(c); if(!list.length) return block('Machines installées','-'); return '<div class="field"><label>Machines installées</label><div class="sectionBox"><table class="infoTable"><thead><tr><th>Désignation</th><th>Modèle</th><th>N° de série / matricule</th><th>Année d’installation</th></tr></thead><tbody>'+list.map(m=>'<tr><td>'+esc(m.commercial||'-')+'</td><td>'+esc(m.model||'-')+'</td><td>'+esc(m.serial||'-')+'</td><td>'+esc(m.year||'-')+'</td></tr>').join('')+'</tbody></table></div></div>';}
function visitsView(c){const list=validVisits(c); if(!list.length) return block('Historique visites','-'); return '<div class="field"><label>Historique visites</label><div class="historyList">'+list.slice().reverse().map(v=>'<div class="visitCard"><div class="visitDate">'+esc(v.date||'Date non renseignee')+'</div><div>'+esc(v.note||'-')+'</div></div>').join('')+'</div></div>';}
function offersView(c){const list=validOffers(c); if(!list.length) return block('Offres','-'); return '<div class="field" id="offresSection"><label>Offres</label><div class="historyList">'+list.map(o=>'<div class="offerCard"><div><strong>'+esc(o.type||'Offre')+'</strong> '+relanceBadge(o)+'</div><div class="contactMeta">Niveau acceptation : '+esc(o.acceptance||'-')+'</div><div class="contactMeta">Avancement : '+esc(o.progress||'-')+'</div><div class="contactMeta">Etat : '+esc(o.status||'-')+'</div><div class="contactMeta">Alerte relance : '+esc(o.reminder||'-')+'</div><div>'+esc(o.note||'')+'</div></div>').join('')+'</div></div>';}
function renderDetail(c){const mod=c._updated_at?'<span class="pill B">Modifie</span>':''; const last=latestVisit(c); document.getElementById('detail').innerHTML='<div class="detailHead"><h2>'+esc(c[fields.name])+'</h2><span class="pill '+clsImp(c[fields.importance])+'">'+esc(c[fields.importance])+'</span> <span class="pill">Score '+esc(c[fields.score])+'</span> '+typeBadge(c)+' '+offerBadge(c)+' '+mod+'<div class="detailActions"><button id="editBtn">Modifier</button><button class="secondary" id="copyBtn">Copier contact</button><button class="danger" id="deleteBtn">Supprimer</button></div></div><div class="detailBody">'+block('Priorite action',c[fields.priority])+contactsView(c)+block('Activite',c[fields.activity])+'<div class="split">'+block('Ville / Gouvernorat',shortLocation(c))+block('Groupe client',groupBadge(c))+'</div><div class="split">'+block('Effectif',c[fields.staff])+block('Type client',typeBadge(c))+'</div><div class="split">'+block('Zone',c[fields.zone])+block('Livraison',c[fields.delivery])+'</div>'+machinesView(c)+'<div class="split">'+block('Derniere visite/contact',last.date||'-')+block('Note derniere visite',last.note||'-')+'</div>'+visitsView(c)+offersView(c)+block('Derniere MAJ',c[fields.date])+block('Modifie par',c._updated_by||c._created_by||'-')+'</div>'+(state.edit?editForm(c):''); document.getElementById('editBtn').onclick=()=>{state.edit=!state.edit; renderDetail(c);}; document.getElementById('copyBtn').onclick=()=>copyContact(c); document.getElementById('deleteBtn').onclick=()=>deleteClient(c); const save=document.getElementById('saveEdit'); if(save) save.onclick=()=>saveEdit(c); const cancel=document.getElementById('cancelEdit'); if(cancel) cancel.onclick=()=>{state.edit=false; ; renderDetail(c);}; bindContactEditorButtons();}
function block(label,val){const s=String(val||''); const trusted=/^<span class="pill (typeBadge|groupBadge|offerBadge)"/.test(s); return '<div class="field"><label>'+esc(label)+'</label><div>'+(trusted?s:esc(val||'-'))+'</div></div>';}
function contactRowHtml(x){x=x||{}; return '<div class="contactEditRow"><input data-contact-field="name" placeholder="Nom contact" value="'+esc(x.name||'')+'"><input data-contact-field="position" placeholder="Poste occupe" value="'+esc(x.position||'')+'"><input data-contact-field="email" placeholder="Email" value="'+esc(x.email||'')+'"><input data-contact-field="mobile" placeholder="Portable" value="'+esc(x.mobile||'')+'"><label class="contactKey"><input type="checkbox" data-contact-field="key" '+(x.key?'checked':'')+'> Cle</label><button class="miniDanger" data-remove-contact="1">X</button></div>';}
function contactsEditor(c){const rows=contactList(c); return '<div class="contactsEditor wide"><div class="contactsEditorTitle"><span>Contacts personnels independants</span><button class="secondary" id="addContactRow">Ajouter contact</button></div><div id="contactsRows">'+rows.map(contactRowHtml).join('')+'</div><div class="contactHelp">Pour chaque personne : nom, poste occupe, email, portable. Cochez Cle pour les decideurs ou contacts prioritaires.</div></div>';}
function machineRowHtml(x){x=x||{}; const ex={}; Object.keys(x).forEach(k=>{if(['commercial','model','serial','year','__virtualId'].indexOf(k)<0) ex[k]=x[k];}); /* revise V4.6.9N : identifiant et champs enrichis conserves */ return '<div class="machineEditRow" data-machine-extra="'+esc(JSON.stringify(ex))+'"><input data-machine-field="commercial" placeholder="Désignation" aria-label="Désignation" value="'+esc(x.commercial||'')+'"><input data-machine-field="model" placeholder="Modèle" aria-label="Modèle" value="'+esc(x.model||'')+'"><input data-machine-field="serial" placeholder="N° de série / matricule" aria-label="N° de série / matricule" value="'+esc(x.serial||'')+'"><input data-machine-field="year" placeholder="Année" aria-label="Année d’installation" inputmode="numeric" value="'+esc(x.year||'')+'"><button class="miniDanger" data-remove-machine="1" aria-label="Retirer cette machine">X</button></div>';}
function machinesEditor(c){const rows=machineList(c).length?(window.MGT_MACH?MGT_MACH.editorRows(c):machineList(c)):[{commercial:'',model:'',serial:'',year:''}]; /* revise V4.6.9N */ return '<div class="contactsEditor wide"><div class="contactsEditorTitle"><span>Machines installées</span><button class="secondary" id="addMachineRow">Ajouter machine</button></div><div id="machinesRows">'+rows.map(machineRowHtml).join('')+'</div><div class="contactHelp">Saisissez : désignation, modèle, n° de série / matricule et année d’installation. Marque, statut, garantie, emplacement : depuis la fiche machine (module Parc machines).</div></div>';}
function visitRowHtml(x){x=x||{}; return '<div class="visitEditRow"><input data-visit-field="date" placeholder="Date" value="'+esc(x.date||'')+'"><textarea data-visit-field="note" placeholder="Note de visite">'+esc(x.note||'')+'</textarea><button class="miniDanger" data-remove-visit="1">X</button></div>';}
function visitsEditor(c){const rows=visitList(c); return '<div class="contactsEditor wide"><div class="contactsEditorTitle"><span>Historique des visites</span><button class="secondary" id="addVisitRow">Ajouter visite</button></div><div id="visitsRows">'+rows.map(visitRowHtml).join('')+'</div><div class="contactHelp">Ajoutez chaque visite ou contact avec sa date et sa note.</div></div>';}
function optionHtml(v,current){return '<option value="'+esc(v)+'" '+(v===current?'selected':'')+'>'+esc(v)+'</option>';}
function optionsHtml(values,current){return values.map(v=>optionHtml(v,current||values[0])).join('');}
function offerRowHtml(x){x=x||{}; return '<div class="offerEditRow"><input data-offer-field="offerId" placeholder="Ref auto" title="Reference de l offre (generee automatiquement)" value="'+esc(x.offerId||'')+'" class="offerIdCell"><select data-offer-field="marque">'+optionsHtml(offerMarqueOptions,x.marque||'')+'</select><select data-offer-field="devise">'+optionsHtml(offerDeviseOptions,x.devise||'EUR')+'</select><input data-offer-field="machine" placeholder="Machine / designation" value="'+esc(x.machine||'')+'"><input data-offer-field="commercial" placeholder="Commercial" value="'+esc(x.commercial||'')+'"><select data-offer-field="type">'+optionsHtml(offerTypeOptions,x.type)+'</select><select data-offer-field="acceptance">'+optionsHtml(offerAcceptanceOptions,x.acceptance)+'</select><input type="date" data-offer-field="sentDate" value="'+esc(dateToInput(x.sentDate))+'" title="Date envoi devis"><input type="date" data-offer-field="echeance" value="'+esc(dateToInput(x.echeance||x.validite))+'" title="Echeance / validite de l offre"><input data-offer-field="amount" placeholder="Montant" value="'+esc(x.amount||'')+'"><input data-offer-field="probability" placeholder="Prob. %" value="'+esc(x.probability||'')+'"><input data-offer-field="progress" placeholder="Avancement" value="'+esc(x.progress||'')+'"><select data-offer-field="status">'+optionsHtml(offerStatusOptions,x.status||'En attente')+'</select><select data-offer-field="validation">'+optionsHtml(offerValidationOptions,x.validation||'EN ATTENTE')+'</select><input data-offer-field="invoiceRef" placeholder="Ref. facture" value="'+esc(x.invoiceRef||x.factureRef||'')+'" title="Reference de facture obligatoire pour une validation definitive"><input type="date" data-offer-field="validationDate" value="'+esc(dateToInput(x.validationDate))+'" title="Date de validation client"><input data-offer-field="reminder" placeholder="Relance jj/mm/aaaa" value="'+esc(x.reminder||'')+'"><input data-offer-field="result" placeholder="gagne/perdu/en attente" value="'+esc(x.result||'')+'"><textarea data-offer-field="note" placeholder="Note offre">'+esc(x.note||'')+'</textarea><textarea data-offer-field="validationNote" placeholder="Note validation client">'+esc(x.validationNote||'')+'</textarea><button class="miniDanger" data-remove-offer="1">X</button></div>';}
function offersEditor(c){const rows=offerList(c); return '<div class="contactsEditor wide"><div class="contactsEditorTitle"><span>Offres en cours / pipeline</span><button class="secondary" id="addOfferRow">Ajouter offre</button></div><div id="offersRows">'+rows.map(offerRowHtml).join('')+'</div><div class="contactHelp">Ajoutez date envoi devis, montant et probabilite : les relances J+3, J+10 et J+20 seront generees automatiquement.</div></div>';}
function editField(k,c,labels){const value=c[k]||''; const wide=[fields.activity,fields.priority,fields.lastVisitNote].includes(k)?' wide':''; const label=esc(labels[k]||k); if(k===fields.clientType) return '<div><label>'+label+'</label><select data-field="'+esc(k)+'">'+typeOptions.map(v=>optionHtml(v,value||'Non classe')).join('')+'</select></div>'; if(k===fields.lastVisitNote||k===fields.activity||k===fields.priority) return '<div class="'+wide+'"><label>'+label+'</label><textarea data-field="'+esc(k)+'">'+esc(value)+'</textarea></div>'; return '<div class="'+wide+'"><label>'+label+'</label><input data-field="'+esc(k)+'" value="'+esc(value)+'"></div>';}
function editForm(c){const labels={Societe:'Société',Activite:'Activité','Gouvernorat / Zone':'Gouvernorat / Zone','Ville / Delegation':'Ville / Délégation','Type client':'Type client','Groupe client':'Groupe client',Effectif:'Effectif',Zone:'Zone',Livraison:'Livraison','Stop meme zone':'Stop même zone','Stop hors zone':'Stop hors zone','Derniere visite/contact':'Date dernière visite/contact','Note derniere visite':'Note dernière visite',Importance:'Importance','Priorite action':'Priorité action','Score importance':'Score importance','Derniere MAJ':'Dernière MAJ'}; let html='<div class="editForm"><div class="editGrid">'; editable.forEach(k=>{html+=editField(k,c,labels);}); html+=contactsEditor(c)+machinesEditor(c)+visitsEditor(c)+offersEditor(c)+'</div><div class="saveRow"><button class="secondary" id="cancelEdit">Annuler</button><button id="saveEdit">Sauvegarder</button></div></div>'; return html;}
function bindContactEditorButtons(){document.querySelectorAll('[data-remove-contact]').forEach(btn=>btn.onclick=()=>btn.closest('.contactEditRow').remove()); const addContact=document.getElementById('addContactRow'); if(addContact) addContact.onclick=()=>{document.getElementById('contactsRows').insertAdjacentHTML('beforeend',contactRowHtml({})); bindContactEditorButtons();}; document.querySelectorAll('[data-remove-machine]').forEach(btn=>btn.onclick=()=>btn.closest('.machineEditRow').remove()); const addMachine=document.getElementById('addMachineRow'); if(addMachine) addMachine.onclick=()=>{document.getElementById('machinesRows').insertAdjacentHTML('beforeend',machineRowHtml({})); bindContactEditorButtons();}; document.querySelectorAll('[data-remove-visit]').forEach(btn=>btn.onclick=()=>btn.closest('.visitEditRow').remove()); const addVisit=document.getElementById('addVisitRow'); if(addVisit) addVisit.onclick=()=>{document.getElementById('visitsRows').insertAdjacentHTML('beforeend',visitRowHtml({date:'',note:''})); bindContactEditorButtons();}; document.querySelectorAll('[data-remove-offer]').forEach(btn=>btn.onclick=()=>btn.closest('.offerEditRow').remove()); const addOffer=document.getElementById('addOfferRow'); if(addOffer) addOffer.onclick=()=>{document.getElementById('offersRows').insertAdjacentHTML('beforeend',offerRowHtml({status:'Actif'})); bindContactEditorButtons();};}
function collectContacts(){return [...document.querySelectorAll('.contactEditRow')].map(row=>{const obj={name:'',position:'',email:'',mobile:'',key:false}; row.querySelectorAll('[data-contact-field]').forEach(el=>{const f=el.dataset.contactField; obj[f]=el.type==='checkbox'?el.checked:el.value.trim();}); return obj;}).filter(x=>x.name||x.position||x.email||x.mobile);}
function collectMachines(){return [...document.querySelectorAll('.machineEditRow')].map(row=>{let ex={}; try{ex=JSON.parse(row.dataset.machineExtra||'{}')||{};}catch(e){ex={};} const obj=Object.assign({},ex,{commercial:'',model:'',serial:'',year:''}); /* revise V4.6.9N */ row.querySelectorAll('[data-machine-field]').forEach(el=>{obj[el.dataset.machineField]=el.value.trim();}); return obj;}).filter(x=>x.commercial||x.model||x.serial||x.year);}
function collectVisits(){return [...document.querySelectorAll('.visitEditRow')].map(row=>{const obj={date:'',note:''}; row.querySelectorAll('[data-visit-field]').forEach(el=>{obj[el.dataset.visitField]=el.value.trim();}); return obj;}).filter(x=>x.date||x.note);}
function collectOffers(){return [...document.querySelectorAll('.offerEditRow')].map(row=>{const obj={type:'',acceptance:'',sentDate:'',amount:'',probability:'',progress:'',status:'En attente',reminder:'',result:'',note:'',offerId:'',marque:'',devise:'EUR',machine:'',commercial:'',echeance:'',validation:'EN ATTENTE',invoiceRef:'',validationDate:'',validationNote:''}; row.querySelectorAll('[data-offer-field]').forEach(el=>{obj[el.dataset.offerField]=el.value.trim();}); const meaningful=obj.type||obj.acceptance||obj.sentDate||obj.amount||obj.probability||obj.progress||obj.status||obj.reminder||obj.result||obj.note||obj.machine||obj.marque||obj.commercial||obj.echeance||obj.invoiceRef||obj.validationDate||obj.validationNote; if(meaningful&&!obj.offerId) obj.offerId='O'+Date.now().toString(36)+__mgtAlea().toString(36).slice(2,7); return obj;}).filter(x=>(x.type||x.acceptance||x.sentDate||x.amount||x.probability||x.progress||x.status||x.reminder||x.result||x.note||x.machine||x.marque||x.commercial||x.echeance||x.validationDate||x.validationNote)&&x.offerId);}
async function auditDisplayValue(v){if(Array.isArray(v))return v.length+' element(s)'; if(v&&typeof v==='object')return '[objet]'; const t=String(v??'').trim(); return t||'-';}
function clientAuditDiff(before,after,patch){const keys=Object.keys(patch||{}).filter(k=>k!==fields.date||k in (patch||{})); const out=[]; for(const k of keys){if(k==='_version'||k==='_updated_at'||k==='_updated_by'||k==='_updated_by_user_id'||k==='_updated_by_email'||k==='_deleted_at'||k==='_deleted_by')continue; const a=JSON.stringify(before&&before[k]!==undefined?before[k]:null); const b=JSON.stringify(after&&after[k]!==undefined?after[k]:null); if(a!==b) out.push({champ:k,avant:auditDisplayValue(before&&before[k]),apres:auditDisplayValue(after&&after[k])});} return out;}
async function saveEdit(c){const id=c[fields.id]; const patch={}; const detailRoot=document.getElementById('detail'); (detailRoot?detailRoot.querySelectorAll('[data-field]'):[]).forEach(el=>{patch[el.dataset.field]=el.value.trim();}); const contacts=collectContacts(); const machines=collectMachines(); const visites=collectVisits(); const offres=collectOffers(); const nextAction=proposeNextActionIfDone(collectNextAction()); const visitFrequency=collectVisitFrequency(); patch.Contacts=contacts; patch.Machines=machines; patch.Visites=visites; patch.Offres=offres; patch.NextAction=nextAction; if(visitFrequency) patch.VisitFrequency=visitFrequency; patch[fields.contact]=contacts.map(x=>x.name).filter(Boolean).join(' | '); patch[fields.email]=contacts.map(x=>x.email).filter(Boolean).join(' | '); patch[fields.phone]=contacts.map(x=>x.mobile).filter(Boolean).join(' | '); patch[fields.clientType]=patch[fields.clientType]||'Non classe'; if(!patch[fields.lastVisit]&&visites.length) patch[fields.lastVisit]=visites[visites.length-1].date||''; if(!patch[fields.lastVisitNote]&&visites.length) patch[fields.lastVisitNote]=visites[visites.length-1].note||''; if(!patch[fields.name]){toast('Le nom du client est obligatoire.'); return;} if(patch._deleted_at) delete patch._deleted_at; if(patch._deleted_by) delete patch._deleted_by; let result=await dm.updateClient(id,patch); if(!result){result=await dm.createClient(Object.assign({},c,patch)); if(!result){toast('Erreur : donnees invalides'); return;} ;}else{const auditChanges=clientAuditDiff(c,result,patch); if(auditChanges.length){try{const h=await dmh.create({entity_type:'CLIENT',entity_id:id,event_type:'NOTE',subject:'Modification fiche client',description:JSON.stringify({modified_by:syncAuditPayload(),changes:auditChanges}),source:'client-edit'}); ;}catch(ae){console.warn('CLIENT_AUDIT_HISTORY:',ae);}} ;} await rebuildClientCache(); state.edit=false; ; const fresh=CLIENTS.find(x=>x[fields.id]===id); if(fresh){renderDetail(fresh);state.selected=fresh;} refreshFilters(); updateStats(); render(); toast('Client sauvegarde.');}
function esc(v){return String(v??'').replace(/[&<>"]/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[m]));}
function excelCell(v){return '<td>'+esc(v??'')+'</td>';}
function exportValue(r,col){if(col===fields.clientType) return clientType(r); if(col===fields.group) return groupName(r); if(col===fields.lastVisit) return latestVisit(r).date||''; if(col===fields.lastVisitNote) return latestVisit(r).note||''; return r[col]||'';}
function downloadBlob(content,name,type){const blob=new Blob([content],{type:type}); const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=name; a.click(); URL.revokeObjectURL(a.href);}
function fileDate(){const d=new Date(); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
let pilotCalendarMode='week';
let pilotCalendarDate=new Date();
const actionTypeOptions=['visite','appel','offre','SAV','recouvrement','tache administrative','rappel','redaction offre','envoi email','rapport client','calcul prix','suivi fournisseur','suivi transit','recapitulatif client','preparation documents','autre'];
const actionPriorityOptions=['Haute','Moyenne','Faible','A - urgent','B - important','C - normal','D - faible'];
const actionStatusOptions=['En attente','En cours','Termine','Reporte','Archive','planifie','realise','reporte'];
function dateOnly(d){const x=new Date(d); x.setHours(0,0,0,0); return x;}
function addDays(d,n){const x=dateOnly(d); x.setDate(x.getDate()+n); return x;}
function startOfWeek(d){const x=dateOnly(d); const day=(x.getDay()+6)%7; x.setDate(x.getDate()-day); return x;}
function sameDay(a,b){return dateOnly(a).getTime()===dateOnly(b).getTime();}
function dateToInput(v){const d=v instanceof Date?dateOnly(v):parseDateValue(v); if(!d) return ''; return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function dateFr(v){const d=v instanceof Date?dateOnly(v):parseDateValue(v); if(!d) return v||'-'; return String(d.getDate()).padStart(2,'0')+'/'+String(d.getMonth()+1).padStart(2,'0')+'/'+d.getFullYear();}
function todayText(){return dateFr(new Date());}
function weekdayFr(d){return ['Dim','Lun','Mar','Mer','Jeu','Ven','Sam'][d.getDay()]+' '+String(d.getDate()).padStart(2,'0')+'/'+String(d.getMonth()+1).padStart(2,'0');}
function monthTitle(d){return d.toLocaleDateString('fr-FR',{month:'long',year:'numeric'});}
function planningList(c){return Array.isArray(c.Planning)?c.Planning:[];}
function validPlanning(c){return planningList(c).filter(x=>x&&((x.date||'').trim()||(x.relanceDate||'').trim()||(x.type||'').trim()||(x.objective||'').trim()||(x.status||'').trim()||(x.commercial||'').trim()));}
function actionMainDate(a){return a.date||a.nextVisit||a.visitDate||'';}
function actionRelanceDate(a){return a.relanceDate||a.nextRelance||'';}
function actionCommercial(a){return a.commercial||syncUser();}
function actionIsPlanned(a){const s=norm(a.status||'En attente'); return !s.includes('realise')&&!s.includes('termine')&&!s.includes('report')&&!s.includes('archive');}
function actionIsDone(a){const s=norm(a.status||''); return s.includes('realise')||s.includes('termine');}
function actionIsReported(a){return norm(a.status||'').includes('report');}
function actionDays(a){return daysUntil(actionMainDate(a));}
function daysSinceDate(v){const d=parseDateValue(v); if(!d) return null; const today=dateOnly(new Date()); d.setHours(0,0,0,0); return Math.round((today-d)/86400000);}
function daysSinceLatestVisit(c){const last=latestVisit(c); return last.date?daysSinceDate(last.date):null;}
function cityLabel(c){const v=shortLocation(c); return v&&v!=='-'?v.split(' | ')[0]:'Non renseigne';}
function plannedActions(c){return validPlanning(c).concat(generatedActions(c)).filter(a=>actionIsPlanned(a)&&parseDateValue(actionMainDate(a)));}
function nextAction(c){return plannedActions(c).sort((a,b)=>parseDateValue(actionMainDate(a))-parseDateValue(actionMainDate(b)))[0]||null;}
function hasUpcomingAction(c){return plannedActions(c).some(a=>actionDays(a)!==null&&actionDays(a)>=0);}
function hasHotProject(c){const projectWords=/projet|machine|coupe|opportunite|invest|achat|besoin/i; return validOffers(c).some(o=>isActiveOffer(o)&&(norm(o.acceptance).includes('eleve')||projectWords.test([o.progress,o.note,o.type].join(' '))))||validPlanning(c).some(a=>projectWords.test(a.objective||''));}
function nextActionField(c){return c.NextAction&&typeof c.NextAction==='object'?c.NextAction:{};}
function nextActionObject(c){const a=nextActionField(c); if(!(a.date||a.type||a.comment||a.responsible||a.status)) return null; return {client:c,date:a.date||'',relanceDate:'',type:a.type||'visite',priority:a.priority||'Moyenne',status:a.status||'En attente',objective:a.comment||'Prochaine action obligatoire',commercial:a.responsible||syncUser(),source:'obligatoire'};}
function visitFrequencyDays(c){const raw=String(c.VisitFrequency||c.FrequenceVisite||'auto'); if(raw==='0') return 0; const manual=Number(raw); if(manual>0) return manual; const imp=String(c[fields.importance]||'').charAt(0); if(imp==='A') return 30; if(imp==='B') return 60; if(imp==='C') return 90; return 0;}
function autoPriorityFromImportance(c){const imp=String(c[fields.importance]||'').charAt(0); if(imp==='A') return 'Haute'; if(imp==='B') return 'Moyenne'; return 'Faible';}
function autoVisitAction(c){const freq=visitFrequencyDays(c); if(!freq) return null; const last=latestVisit(c); const base=parseDateValue(last.date)||dateOnly(new Date()); const due=addDays(base,parseDateValue(last.date)?freq:0); return {client:c,date:dateToInput(due),relanceDate:'',type:'visite',priority:autoPriorityFromImportance(c),status:'En attente',objective:'Visite periodique automatique tous les '+freq+' jours',commercial:syncUser(),source:'auto-visite'};}
function offerResult(o){return norm(o.result||o.status||'');}
function quoteSentDate(o){return o.sentDate||o.date||o.sent||'';}
function quoteIsWon(o){const r=offerResult(o); return r.includes('gagne')||r.includes('signe')||r.includes('confirme')||r.includes('confirm');}
function quoteIsLost(o){return offerResult(o).includes('perdu')||offerResult(o).includes('annule');}
function quoteAmount(o){const n=Number(String(o.amount||'').replace(/\s/g,'').replace(',','.').replace(/[^0-9.]/g,'')); return Number.isFinite(n)?n:0;}
function quoteProbability(o){const n=Number(String(o.probability||'').replace(',','.').replace(/[^0-9.]/g,'')); return Number.isFinite(n)?Math.max(0,Math.min(100,n)):0;}
function weightedPipeline(c){return validOffers(c).filter(o=>isActiveOffer(o)&&!quoteIsWon(o)&&!quoteIsLost(o)).reduce((sum,o)=>sum+(quoteAmount(o)*quoteProbability(o)/100),0);}
function quoteRelanceStage(o){const sent=quoteSentDate(o); const age=daysSinceDate(sent); if(age===null||quoteIsWon(o)||quoteIsLost(o)||!isActiveOffer(o)) return null; if(age>=20) return {days:20,label:'Offre dormant',priority:'Haute'}; if(age>=10) return {days:10,label:'Relance commerciale J+10',priority:'Moyenne'}; if(age>=3) return {days:3,label:'Relance soft J+3',priority:'Moyenne'}; return {days:3,label:'Relance soft J+3',priority:'Faible',future:true};}
function quoteAutoActions(c){const out=[]; validOffers(c).forEach(o=>{const stage=quoteRelanceStage(o); const sent=parseDateValue(quoteSentDate(o)); if(stage&&sent){out.push({client:c,date:dateToInput(addDays(sent,stage.days)),relanceDate:'',type:'offre',priority:stage.priority,status:'En attente',objective:stage.label+' - '+(o.type||'devis'),commercial:syncUser(),source:'auto-devis',offer:o});}}); return out;}
function generatedActions(c){return [nextActionObject(c),autoVisitAction(c)].filter(Boolean).concat(quoteAutoActions(c));}
function allPlanningActions(){return CLIENTS.flatMap(c=>validPlanning(c).map(a=>Object.assign({client:c,source:a.source||'manuel'},a)).concat(generatedActions(c)));}
function pilotFilterValues(){return {city:(document.getElementById('pilotCityFilter')||{}).value||'',commercial:(document.getElementById('pilotCommercialFilter')||{}).value||''};}
function matchesPilot(c,a){const f=pilotFilterValues(); if(f.city&&cityLabel(c)!==f.city) return false; if(f.commercial&&actionCommercial(a||{})!==f.commercial) return false; return true;}
function fillPilotSelect(id,values,label){const el=document.getElementById(id); if(!el) return; const current=el.value; el.innerHTML='<option value="">'+label+'</option>'+uniq(values).map(v=>'<option value="'+esc(v)+'">'+esc(v)+'</option>').join(''); el.value=values.includes(current)?current:'';}
function refreshPilotFilters(){fillPilotSelect('pilotCityFilter',CLIENTS.map(cityLabel),'Toutes villes'); fillPilotSelect('pilotCommercialFilter',allPlanningActions().map(actionCommercial),'Tous commerciaux');}
function uniqueClients(list){const map=new Map(); list.forEach(x=>map.set(String(x[fields.id]),x)); return [...map.values()];}
function openClientById(id){const c=CLIENTS.find(x=>String(x[fields.id])===String(id)); if(!c) return; state.selected=c; state.edit=false; ; renderDetail(c); document.getElementById('detail')?.scrollIntoView({behavior:'smooth',block:'start'});}
function dashboardCard(title,clients,kind){const clickable=['week','quote','a'].includes(kind);return '<div class="dashCard"'+(clickable?' data-dashboard-card="'+esc(kind||'')+'" role="button" tabindex="0"':'')+'><span>'+esc(title)+'</span><strong>'+clients.length+'</strong><div class="dashList">'+clients.slice(0,5).map(c=>'<button class="dashClientBtn" data-client-id="'+esc(c[fields.id])+'">'+esc(c[fields.name]||'-')+'</button>').join('')+'</div></div>';}
function dashboardMetricCard(title,value,note,key){return '<div class="dashCard" data-dashboard-card="'+esc(key||'')+'" role="button" tabindex="0" title="Afficher le détail"><span>'+esc(title)+'</span><strong>'+esc(value)+'</strong><div class="muted">'+esc(note||'')+'</div></div>'; }
function renderDashboardCA(targetId='caClientsDashboard'){
  const el=document.getElementById(targetId); if(!el) return;
  const year='2026';
  const rows=CLIENTS.flatMap(c=>(Array.isArray(c.Factures)?c.Factures:[]).map(f=>({client:c,clientId:String(c[fields.id]),clientName:String(c[fields.name]||'Sans nom'),facture:f})));
  const yearRows=rows.filter(x=>String(x.facture.date||'').slice(0,4)===year);
  const amountOf=x=>Number(x.facture.amount||0)||0;
  const typeOf=x=>String(x.facture.type||'AUTRE').trim().toUpperCase();
  const sums={MACHINE:0,PIECE:0,INTERVENTION:0,AUTRE:0};
  yearRows.forEach(x=>{const t=typeOf(x); if(sums[t]!==undefined)sums[t]+=amountOf(x); else sums.AUTRE+=amountOf(x);});
  const total=Object.values(sums).reduce((a,b)=>a+b,0);
  const monthly=Array.from({length:12},(_,i)=>({month:i+1,total:0,machine:0,piece:0,intervention:0,other:0}));
  yearRows.forEach(x=>{
    const m=Number(String(x.facture.date||'').slice(5,7)); if(m<1||m>12)return;
    const n=amountOf(x), t=typeOf(x), row=monthly[m-1]; row.total+=n;
    if(t==='MACHINE')row.machine+=n; else if(t==='PIECE')row.piece+=n; else if(t==='INTERVENTION')row.intervention+=n; else row.other+=n;
  });
  const rankMap=new Map();
  yearRows.forEach(x=>{const id=x.clientId;if(!rankMap.has(id))rankMap.set(id,{client:x.client,id,name:x.clientName,total:0,count:0});const r=rankMap.get(id);r.total+=amountOf(x);r.count++;});
  const ranking=[...rankMap.values()].sort((a,b)=>b.total-a.total||a.name.localeCompare(b.name,'fr')).slice(0,5);
  const fmt=n=>mgtNombreFr(Number(n||0),0)+' €';
  const pct=n=>total?Math.round((n/total)*1000)/10:0;
  const activity=[['MACHINE','Machines',sums.MACHINE],['PIECE','Pièces',sums.PIECE],['INTERVENTION','Services',sums.INTERVENTION]];
  const activityHtml=activity.map(a=>'<div class="caActivityRow"><div class="caActivityLabel"><i class="caDot"></i>'+esc(a[1])+'</div><div class="caBar"><span style="width:'+Math.min(100,total?(a[2]/Math.max(...activity.map(x=>x[2]),1))*100:0)+'%"></span></div><div class="caActivityValue">'+esc(fmt(a[2]))+'<small>'+esc(pct(a[2]))+' % du CA</small></div></div>').join('');
  const rankingHtml=ranking.map((r,i)=>'<div class="caRankRow"><span class="caRankNum">'+(i+1)+'</span><button class="caRankBtn" data-ca-client-id="'+esc(r.id)+'"><div class="caRankName">'+esc(r.name)+'</div><div class="caRankSub">'+r.count+' facture'+(r.count>1?'s':'')+'</div></button><div class="caRankAmount">'+esc(fmt(r.total))+'</div></div>').join('');
  const other=sums.AUTRE;
  const monthNames=['Jan','Fév','Mar','Avr','Mai','Juin','Juil','Aoû','Sep','Oct','Nov','Déc'];
  const maxMonthly=Math.max(...monthly.map(x=>x.machine+x.piece+x.intervention),0);
  const chartW=760, chartH=290, padL=58, padR=18, padT=24, padB=48, plotW=chartW-padL-padR, plotH=chartH-padT-padB;
  const yMax=maxMonthly>0?Math.ceil(maxMonthly/10000)*10000:10000;
  const groupW=plotW/12, barW=Math.min(38,groupW*0.58);
  const xAt=i=>padL+(groupW*i)+(groupW/2);
  const yAt=v=>padT+plotH-(v/yMax)*plotH;
  const grid=[0,.25,.5,.75,1].map(r=>{const y=padT+plotH-(r*plotH),v=yMax*r;return '<line x1="'+padL+'" y1="'+y.toFixed(1)+'" x2="'+(padL+plotW)+'" y2="'+y.toFixed(1)+'" class="caChartGridLine"></line><text x="'+(padL-9)+'" y="'+(y+3).toFixed(1)+'" text-anchor="end" class="caChartAxis">'+esc(fmt(v).replace(' €',''))+'</text>';}).join('');
  const labels=monthly.map((m,i)=>'<text x="'+xAt(i)+'" y="'+(chartH-16)+'" text-anchor="middle" class="caChartAxis">'+monthNames[i]+'</text>').join('');
  const bars=monthly.map((m,i)=>{
    const x=xAt(i)-barW/2;
    const vals=[['machine',m.machine,'caColMachine','Machines'],['piece',m.piece,'caColPiece','Pièces'],['intervention',m.intervention,'caColIntervention','Services']];
    let cumulative=0, html='';
    vals.forEach(v=>{if(v[1]<=0)return; const h=(v[1]/yMax)*plotH; const y=padT+plotH-((cumulative+v[1])/yMax)*plotH; html+='<rect x="'+x.toFixed(1)+'" y="'+y.toFixed(1)+'" width="'+barW.toFixed(1)+'" height="'+Math.max(h,0.5).toFixed(1)+'" rx="2" class="'+v[2]+'"><title>'+monthNames[i]+' 2026 — '+v[3]+' : '+fmt(v[1])+'</title></rect>'; cumulative+=v[1];});
    const total3=m.machine+m.piece+m.intervention;
    if(total3>0) html+='<text x="'+xAt(i)+'" y="'+Math.max(padT+10,yAt(total3)-6).toFixed(1)+'" text-anchor="middle" class="caChartValue">'+esc(fmt(total3).replace(' €',''))+'</text>';
    return html;
  }).join('');
  const chartHtml='<div class="caPanel caMonthlyPanel"><div class="caPanelHead"><strong>Évolution du CA mensuel</strong><span>CA facturé — 2026</span></div><div class="caChartSummary"><strong>'+esc(fmt(monthly[new Date().getMonth()].total))+'</strong><span>CA du mois en cours</span><span class="caChartLegend"><i class="caLegendMachine"></i>Machines</span><span class="caChartLegend"><i class="caLegendPiece"></i>Pièces</span><span class="caChartLegend"><i class="caLegendIntervention"></i>Services</span></div><div class="caChartWrap"><svg class="caChart" viewBox="0 0 '+chartW+' '+chartH+'" role="img" aria-label="Évolution du chiffre d’affaires mensuel 2026 par activité">'+grid+bars+labels+'</svg></div><div class="caChartFoot">Chaque colonne représente le CA mensuel, ventilé en Machines, Pièces et Services. Les montants des autres catégories restent inclus dans le CA total affiché au-dessus.</div></div>';
  el.innerHTML='<div class="caPanel"><div class="caPanelHead"><strong>Chiffre d\'affaires 2026</strong><span>Factures enregistrées</span></div><div class="caTotalBox"><div class="caMetric"><label>CA total</label><strong>'+esc(fmt(total))+'</strong><small>'+yearRows.length+' facture'+(yearRows.length>1?'s':'')+'</small></div><div class="caMetric"><label>CA Machines + Pièces + Services</label><strong>'+esc(fmt(sums.MACHINE+sums.PIECE+sums.INTERVENTION))+'</strong><small>'+esc(fmt(other))+' en autres catégories</small></div></div><div class="caActivity"><div class="caPanelHead" style="margin:-10px -12px 8px"><strong>Répartition par activité</strong><span>CA facturé</span></div>'+activityHtml+'</div><div class="caFoot">Source : factures 2026 présentes dans les fiches clients. Les montants sont affichés tels qu\'enregistrés.</div></div><div class="caPanel"><div class="caPanelHead"><strong>Classement clients par CA</strong><span>Top 5</span></div><div class="caRankingWrap">'+(rankingHtml||'<div class="caEmpty">Aucune facture 2026 enregistrée.</div>')+'</div><div class="caFoot">Classement décroissant du CA facturé 2026.</div></div>'+chartHtml;
  el.querySelectorAll('[data-ca-client-id]').forEach(btn=>btn.onclick=()=>openClientById(btn.dataset.caClientId));
}function money(v){return Math.round(v).toLocaleString('fr-FR')+' EUR';}
function dashboardDetailRows(key){
 const weekStart=startOfWeek(pilotCalendarDate), weekEnd=addDays(weekStart,6);
 const clients=CLIENTS.filter(c=>matchesPilot(c));
 const actions=allPlanningActions().filter(a=>matchesPilot(a.client,a));
 const offers=clients.flatMap(c=>validOffers(c).map(o=>({client:c,offer:o})));
 const rows=[];
 if(key==='week'){
  actions.filter(a=>{const d=parseDateValue(actionMainDate(a));return d&&d>=weekStart&&d<=weekEnd&&actionIsPlanned(a)&&a.type==='visite';}).forEach(a=>rows.push({client:a.client,date:actionMainDate(a),type:'Visite',status:a.status||'Prévue',note:a.objective||a.note||''}));
  return {title:'Visites cette semaine',sub:'Toutes les visites planifiées de la semaine sélectionnée.',headers:['Client','Date','Type','Statut','Objet'],rows};
 }
 if(key==='a'){
  clients.filter(c=>String(c[fields.importance]||'').startsWith('A')&&!hasUpcomingAction(c)).forEach(c=>rows.push({client:c,date:latestVisit(c).date,type:'Client A',status:'Sans action',note:'Aucune action future planifiée'}));
  return {title:'Clients sans action',sub:'Clients de priorité A sans prochaine action planifiée.',headers:['Client','Dernière visite','Priorité','Statut','Note'],rows};
 }
 if(key==='quote'){
  clients.filter(c=>quoteAutoActions(c).some(a=>actionDays(a)<=0)).forEach(c=>rows.push({client:c,date:latestVisit(c).date,type:'Relance devis',status:'À relancer',note:offerText(c)}));
  return {title:'Relance devis en attente',sub:'Clients pour lesquels une relance de devis est actuellement due.',headers:['Client','Dernière visite','Type','Statut','Détail'],rows};
 }
 if(key==='sent'||key==='noanswer'||key==='offers'||key==='wonlost'){
  let list=offers;
  if(key==='sent') list=list.filter(x=>{const d=parseDateValue(quoteSentDate(x.offer));return d&&d>=weekStart&&d<=weekEnd;});
  if(key==='noanswer') list=list.filter(x=>isActiveOffer(x.offer)&&!quoteIsWon(x.offer)&&!quoteIsLost(x.offer)&&(daysSinceDate(quoteSentDate(x.offer))||0)>15);
  if(key==='wonlost') list=list.filter(x=>quoteIsWon(x.offer)||quoteIsLost(x.offer));
  list.forEach(x=>rows.push({client:x.client,date:quoteSentDate(x.offer),type:offerTypeLabel(x.offer),status:quoteIsWon(x.offer)?'Gagné':quoteIsLost(x.offer)?'Perdu':offerBusinessStatus(x.offer),note:money(quoteAmount(x.offer))}));
  const titles={sent:'Devis envoyés',noanswer:'Devis sans réponse',offers:'Offres totales',wonlost:'Devis gagnés / perdus'};
  const subs={sent:'Tous les devis envoyés pendant la semaine sélectionnée.',noanswer:'Devis actifs envoyés depuis plus de 15 jours sans réponse.',offers:'Ensemble des offres enregistrées dans les dossiers clients.',wonlost:'Tous les devis dont le résultat est gagné ou perdu.'};
  return {title:titles[key],sub:subs[key],headers:['Client','Date envoi','Type','Statut','Montant'],rows};
 }
 return {title:'Détail',sub:'Aucun détail disponible.',headers:['Information'],rows:[]};
}
function openDashboardDetail(key){
 const d=document.getElementById('dashboardDetailModule'); if(!d) return;
 const data=dashboardDetailRows(key), rowsEl=document.getElementById('dashboardDetailRows'), head=document.getElementById('dashboardDetailHeadRow'), title=document.getElementById('dashboardDetailTitle'), sub=document.getElementById('dashboardDetailSub'), stats=document.getElementById('dashboardDetailStats');
 if(title) title.textContent=data.title; if(sub) sub.textContent=data.sub; if(head) head.innerHTML=data.headers.map(h=>'<th>'+esc(h)+'</th>').join('');
 if(stats) stats.innerHTML='<div class="detailKpi"><strong>'+data.rows.length+'</strong><span class="muted">élément(s)</span></div>';
 if(rowsEl) rowsEl.innerHTML=data.rows.length?data.rows.map(r=>'<tr><td><button class="dashClientBtn" data-client-id="'+esc(r.client&&r.client[fields.id])+'">'+esc(r.client&&r.client[fields.name]||'-')+'</button></td><td>'+esc(r.date?dateFr(r.date):'-')+'</td><td>'+esc(r.type||'-')+'</td><td>'+esc(r.status||'-')+'</td><td>'+esc(r.note||'-')+'</td></tr>').join(''):'<tr><td colspan="'+data.headers.length+'" class="dashboardDetailEmpty">Aucun élément ne correspond à cet indicateur.</td></tr>';
 rowsEl&&rowsEl.querySelectorAll('[data-client-id]').forEach(btn=>btn.onclick=()=>openClientById(btn.dataset.clientId));
 setContentView('dashboard-detail'); setActiveMenu('dashboard'); setBreadcrumb(['Dashboard',data.title]); setModuleTitle(data.title);
}
function setupDashboardStatCards(){const el=document.getElementById('pilotDashboard');if(!el)return;el.querySelectorAll('[data-dashboard-card]').forEach(card=>{const go=()=>openDashboardDetail(card.dataset.dashboardCard);card.onclick=go;card.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();go();}};});}

function renderDashboard(){const el=document.getElementById('pilotDashboard'); if(!el) return; const weekStart=startOfWeek(pilotCalendarDate), weekEnd=addDays(weekStart,6); const prevWeekStart=addDays(weekStart,-7), prevWeekEnd=addDays(weekStart,-1); const clients=CLIENTS.filter(c=>matchesPilot(c)); const actions=allPlanningActions().filter(a=>matchesPilot(a.client,a)); const weekClients=uniqueClients(actions.filter(a=>{const d=parseDateValue(actionMainDate(a)); return d&&d>=weekStart&&d<=weekEnd&&actionIsPlanned(a)&&a.type==='visite';}).map(a=>a.client)); const cold90=clients.filter(c=>{const d=daysSinceLatestVisit(c); return d===null||d>90;}); const quoteRelance=clients.filter(c=>quoteAutoActions(c).some(a=>actionDays(a)<=0)); const aNoAction=clients.filter(c=>String(c[fields.importance]||'').startsWith('A')&&!hasUpcomingAction(c)); const hot=clients.filter(hasHotProject); const offers=clients.flatMap(c=>validOffers(c).map(o=>({client:c,offer:o}))); const sentWeek=offers.filter(x=>{const d=parseDateValue(quoteSentDate(x.offer)); return d&&d>=weekStart&&d<=weekEnd;}); const noAnswer15=offers.filter(x=>isActiveOffer(x.offer)&&!quoteIsWon(x.offer)&&!quoteIsLost(x.offer)&&(daysSinceDate(quoteSentDate(x.offer))||0)>15); const won=offers.filter(x=>quoteIsWon(x.offer)); const lost=offers.filter(x=>quoteIsLost(x.offer)); const pipeline=clients.reduce((sum,c)=>sum+weightedPipeline(c),0); const oAttente=offers.filter(x=>offerValidation(x.offer).key==='attente').length; const oValidees=offers.filter(x=>offerValidation(x.offer).key==='validee').length; const oRefusees=offers.filter(x=>offerValidation(x.offer).key==='refusee').length; const normActionType=a=>String(a&&a.type||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,''); const inRange=a=>{const d=parseDateValue(actionMainDate(a)); return d&&d>=weekStart&&d<=weekEnd;}; const inPrev=a=>{const d=parseDateValue(actionMainDate(a)); return d&&d>=prevWeekStart&&d<=prevWeekEnd;}; const activityDefs=[['visite','Visites','var(--accent)'],['appel','Appels','#f4b72a'],['relance','Relances','#9eb8d8'],['sav','SAV','#45bd83']]; const activityHtml=activityDefs.map(([key,label,color])=>{const match=a=>{const t=normActionType(a); if(key==='visite')return t.includes('visite'); if(key==='appel')return t.includes('appel')||t.includes('call'); if(key==='relance')return t.includes('relance'); return t.includes('sav')||t.includes('intervention');}; const cur=actions.filter(a=>inRange(a)&&match(a)).length; const prev=actions.filter(a=>inPrev(a)&&match(a)).length; const delta=cur-prev; const pct=cur?Math.min(100,Math.max(10,Math.round(cur/(Math.max(cur,prev,1))*100))):0; const sign=delta>0?'+':''; return '<div class="activityVisualItem"><div class="activityVisualLabel">'+esc(label)+'</div><div class="activityVisualRing" style="--activity-color:'+color+';--activity-pct:'+pct+'"><strong>'+cur+'</strong></div><div class="activityVisualDelta">'+sign+delta+'<small>vs semaine dernière</small></div></div>';}).join(''); const activityPanel='<div class="activityVisualPanel"><div class="activityVisualHead"><div class="activityVisualIcon">↗</div><strong>Activité commerciale</strong><span>Semaine sélectionnée</span></div><div class="activityVisualGrid">'+activityHtml+'</div></div>'; el.innerHTML=activityPanel+dashboardCard('A visiter cette semaine',weekClients,'week')+dashboardCard('Sans visite > 90 jours',cold90,'cold')+dashboardCard('Relances devis en attente',quoteRelance,'quote')+dashboardCard('Clients A sans action',aNoAction,'a')+dashboardCard('Opportunites chaudes',hot,'hot')+dashboardMetricCard('Devis envoyes cette semaine',sentWeek.length,'','sent')+dashboardMetricCard('Devis sans reponse > 15 j',noAnswer15.length,'','noanswer')+dashboardMetricCard('Devis gagnes / perdus',won.length+' / '+lost.length,'','wonlost')+dashboardMetricCard('Pipeline pondere',money(pipeline),'montant x probabilite')+dashboardMetricCard('Offres totales',offers.length,'','offers')+dashboardMetricCard('Offres en attente',oAttente,'')+dashboardMetricCard('Offres validees',oValidees,'')+dashboardMetricCard('Offres refusees',oRefusees,''); el.querySelectorAll('[data-client-id]').forEach(btn=>btn.onclick=()=>openClientById(btn.datasetClientId||btn.dataset.clientId)); setupDashboardStatCards(); renderDashboardCA();}
function actionChip(a){const d=actionDays(a); const cls=actionIsDone(a)?' done':actionIsReported(a)?' reported':(d!==null&&d<0?' overdue':''); return '<div class="actionChip'+cls+'" data-client-id="'+esc(a.client[fields.id])+'"><strong>'+esc(a.type||'action')+'</strong> - '+esc(a.client[fields.name]||'-')+'<br><span>'+esc(a.objective||a.priority||'')+'</span></div>';}
function renderCalendar(){const el=document.getElementById('planningCalendar'); if(!el) return; const title=document.getElementById('calendarTitle'); const actions=allPlanningActions().filter(a=>matchesPilot(a.client,a)&&parseDateValue(actionMainDate(a))); let days=[]; if(pilotCalendarMode==='week'){const s=startOfWeek(pilotCalendarDate); days=Array.from({length:7},(_,i)=>addDays(s,i)); if(title) title.textContent='Planning semaine - '+weekdayFr(days[0])+' au '+weekdayFr(days[6]);} else {const first=new Date(pilotCalendarDate.getFullYear(),pilotCalendarDate.getMonth(),1); const s=startOfWeek(first); days=Array.from({length:42},(_,i)=>addDays(s,i)); if(title) title.textContent='Planning mois - '+monthTitle(pilotCalendarDate);} el.innerHTML='<div class="calendarGrid">'+days.map(day=>{const list=actions.filter(a=>sameDay(parseDateValue(actionMainDate(a)),day)).sort((a,b)=>String(a.type).localeCompare(String(b.type),'fr')); const out=pilotCalendarMode==='month'&&day.getMonth()!==pilotCalendarDate.getMonth(); return '<div class="calendarDay'+(out?' out':'')+'"><div class="calendarDayHead">'+weekdayFr(day)+'</div>'+list.map(actionChip).join('')+'</div>';}).join('')+'</div>'; el.querySelectorAll('[data-client-id]').forEach(x=>x.onclick=()=>openClientById(x.dataset.clientId));}
function buildAlerts(){const alerts=[]; const byClient=new Map(); allPlanningActions().forEach(a=>{const id=String(a.client[fields.id]); if(!byClient.has(id)) byClient.set(id,[]); byClient.get(id).push(a);}); CLIENTS.filter(c=>matchesPilot(c)).forEach(c=>{const since=daysSinceLatestVisit(c); if(since===null||since>120) alerts.push({level:'red',client:c,title:'Client sans visite depuis '+(since===null?'longtemps':since+' jours'),body:'Planifier une visite terrain.'}); validOffers(c).forEach(o=>{const d=daysUntil(o.reminder); if(isActiveOffer(o)&&d!==null&&d<-30) alerts.push({level:'red',client:c,title:'Devis sans relance depuis '+Math.abs(d)+' jours',body:o.type||'Offre active'});}); (byClient.get(String(c[fields.id]))||[]).forEach(a=>{const d=actionDays(a); const t=norm(a.type); if(actionIsReported(a)) alerts.push({level:'warn',client:c,title:'Visite / action reportee',body:a.objective||a.type||''}); if(actionIsPlanned(a)&&d===1&&t.includes('visite')) alerts.push({level:'warn',client:c,title:'Prochaine visite demain',body:a.objective||a.type||''}); if(actionIsPlanned(a)&&d!==null&&d<0) alerts.push({level:'red',client:c,title:'Action en retard',body:(a.type||'action')+' - '+dateFr(actionMainDate(a))}); if(actionIsPlanned(a)&&(t.includes('fournisseur')||t.includes('transit'))&&d!==null&&d<=0) alerts.push({level:'warn',client:c,title:'Commande / suivi fournisseur en attente',body:a.objective||a.type||''}); if(actionIsPlanned(a)&&(t.includes('administr')||t.includes('document')||t.includes('rapport')||t.includes('calcul'))&&d!==null&&d<=0) alerts.push({level:'warn',client:c,title:'Tache administrative non terminee',body:a.objective||a.type||''}); if(actionIsPlanned(a)&&(t.includes('rappel')||norm(a.priority).includes('haute'))&&d!==null&&d<=1) alerts.push({level:'red',client:c,title:'Rappel urgent',body:a.objective||a.type||''});});}); return alerts;}

function renderToday(){const el=document.getElementById('todayDashboard'); if(!el) return; const label=document.getElementById('todayDateLabel'); if(label) label.textContent=new Date().toLocaleDateString('fr-FR',{weekday:'long',day:'2-digit',month:'long'}); const actions=allPlanningActions().filter(a=>matchesPilot(a.client,a)&&parseDateValue(actionMainDate(a))&&sameDay(parseDateValue(actionMainDate(a)),new Date())&&actionIsPlanned(a)); const count=t=>actions.filter(a=>norm(a.type).includes(norm(t))).length; const late=allPlanningActions().filter(a=>matchesPilot(a.client,a)&&actionIsPlanned(a)&&actionDays(a)!==null&&actionDays(a)<0).length; const card=(title,value,filter)=>'<div class="todayCard"><span>'+esc(title)+'</span><strong>'+value+'</strong><div class="dashList">'+actions.filter(filter).slice(0,3).map(a=>'<button class="dashClientBtn" data-client-id="'+esc(a.client[fields.id])+'">'+esc(a.client[fields.name]||'-')+'</button>').join('')+'</div></div>'; el.innerHTML=card('Appels a faire',count('appel'),a=>norm(a.type).includes('appel'))+card('Visites client',count('visite'),a=>norm(a.type).includes('visite'))+card('Relances devis',actions.filter(a=>norm(a.type).includes('offre')||norm(a.type).includes('devis')).length,a=>norm(a.type).includes('offre')||norm(a.type).includes('devis'))+card('SAV urgent',count('sav'),a=>norm(a.type).includes('sav'))+('<div class="todayCard"><span>Actions en retard</span><strong>'+late+'</strong><div class="muted">à traiter en priorité</div></div>'); el.querySelectorAll('[data-client-id]').forEach(btn=>btn.onclick=()=>openClientById(btn.dataset.clientId));}
function renderPilotage(){refreshPilotFilters(); renderToday(); renderDashboard(); renderCalendar();}
function setupPilotage(){['pilotCityFilter','pilotCommercialFilter'].forEach(id=>{const el=document.getElementById(id); if(el) el.onchange=renderPilotage;}); const mode=document.getElementById('calendarMode'); if(mode) mode.onchange=e=>{pilotCalendarMode=e.target.value; renderPilotage();}; const prev=document.getElementById('calPrev'), next=document.getElementById('calNext'), today=document.getElementById('calToday'), monthly=document.getElementById('calMonthly'), refresh=document.getElementById('pilotRefreshBtn'); if(prev) prev.onclick=()=>{if(pilotCalendarMode==='week'){pilotCalendarDate=addDays(pilotCalendarDate,-7);}else{pilotCalendarDate=new Date(pilotCalendarDate.getFullYear(),pilotCalendarDate.getMonth()-1,1);} renderPilotage();}; if(next) next.onclick=()=>{if(pilotCalendarMode==='week'){pilotCalendarDate=addDays(pilotCalendarDate,7);}else{pilotCalendarDate=new Date(pilotCalendarDate.getFullYear(),pilotCalendarDate.getMonth()+1,1);} renderPilotage();}; if(today) today.onclick=()=>{pilotCalendarDate=new Date(); renderPilotage();}; if(monthly) monthly.onclick=()=>{pilotCalendarMode='month'; pilotCalendarDate=new Date(new Date().getFullYear(),new Date().getMonth(),1); const mode=document.getElementById('calendarMode'); if(mode) mode.value='month'; const module=document.getElementById('calendarModule'); if(module) module.hidden=false; renderCalendar(); const title=document.getElementById('calendarTitle'); if(title) title.textContent='Planning mois - '+monthTitle(pilotCalendarDate);}; if(refresh) refresh.onclick=renderPilotage; renderPilotage();}
function nextActionEditor(c){const a=nextActionField(c); return '<div class="nextActionBox"><div class="contactsEditorTitle"><span>Prochaine action obligatoire</span></div><div class="nextActionGrid"><select data-next-action-field="type">'+optionsHtml(actionTypeOptions,a.type||'visite')+'</select><input type="date" data-next-action-field="date" value="'+esc(dateToInput(a.date))+'"><select data-next-action-field="priority">'+optionsHtml(['Haute','Moyenne','Faible'],a.priority||'Moyenne')+'</select><input data-next-action-field="responsible" placeholder="Responsable" value="'+esc(a.responsible||syncUser())+'"><select data-next-action-field="status">'+optionsHtml(['En attente','En cours','Termine'],a.status||'En attente')+'</select><textarea data-next-action-field="comment" placeholder="Commentaire">'+esc(a.comment||'')+'</textarea></div></div>';}
function visitFrequencyEditor(c){const v=String(c.VisitFrequency||'auto'); return '<div class="visitFrequencyBox"><div class="contactsEditorTitle"><span>Frequence automatique visites</span></div><select data-visit-frequency><option value="auto" '+(v==='auto'?'selected':'')+'>Auto selon importance A=30j, B=60j, C=90j</option><option value="30" '+(v==='30'?'selected':'')+'>Tous les 30 jours</option><option value="60" '+(v==='60'?'selected':'')+'>Tous les 60 jours</option><option value="90" '+(v==='90'?'selected':'')+'>Tous les 90 jours</option><option value="0" '+(v==='0'?'selected':'')+'>Pas de visite periodique</option></select></div>';}
function collectNextAction(){const obj={type:'',date:'',priority:'Moyenne',responsible:'',status:'En attente',comment:''}; document.querySelectorAll('[data-next-action-field]').forEach(el=>{obj[el.dataset.nextActionField]=el.value.trim();}); return obj;}
function collectVisitFrequency(){const el=document.querySelector('[data-visit-frequency]'); return el?el.value:'';}
function proposeNextActionIfDone(a){if(!a||!actionIsDone(a)) return a; const type=a.type||'visite'; const days=norm(type).includes('visite')?60:7; if(confirm('Action terminée. Créer la prochaine action dans '+days+' jours ?')) return {type:type,date:dateToInput(addDays(new Date(),days)),priority:a.priority||'Moyenne',responsible:a.responsible||syncUser(),status:'En attente',comment:'Suite automatique apres action terminee'}; return a;}
function genEventId(){return 'E'+Date.now()+'_'+Math.random().toString(36).slice(2,8);}
function planningRowHtml(x){x=x||{}; if(!x.id) x.id=genEventId(); return '<div class="planningEditRow" data-event-id="'+esc(x.id)+'"><input type="hidden" data-planning-field="id" value="'+esc(x.id)+'"><input type="date" data-planning-field="date" value="'+esc(dateToInput(actionMainDate(x)))+'"><input type="date" data-planning-field="relanceDate" value="'+esc(dateToInput(actionRelanceDate(x)))+'"><select data-planning-field="type">'+optionsHtml(actionTypeOptions,x.type||'visite')+'</select><select data-planning-field="priority">'+optionsHtml(actionPriorityOptions,x.priority||'C - normal')+'</select><select data-planning-field="status">'+optionsHtml(actionStatusOptions,x.status||'planifie')+'</select><textarea data-planning-field="objective" placeholder="Objectif de la visite">'+esc(x.objective||'')+'</textarea><input data-planning-field="commercial" placeholder="Commercial" value="'+esc(x.commercial||syncUser())+'"><button class="miniDanger" data-remove-planning="1">X</button></div>';}
function planningEditor(c){const rows=validPlanning(c).length?validPlanning(c):[{type:'visite',priority:'Moyenne',status:'En attente',commercial:syncUser()}]; return nextActionEditor(c)+visitFrequencyEditor(c)+'<div class="contactsEditor wide"><div class="contactsEditorTitle"><span>Planning commercial manuel</span><button class="secondary" id="addPlanningRow">Ajouter action</button></div><div id="planningRows">'+rows.map(planningRowHtml).join('')+'</div><div class="contactHelp">Vous pouvez ajouter des actions manuelles. Les relances devis et visites periodiques sont aussi generees automatiquement.</div></div>';}
function bindPlanningEditorButtons(){document.querySelectorAll('[data-remove-planning]').forEach(btn=>btn.onclick=()=>btn.closest('.planningEditRow').remove()); const add=document.getElementById('addPlanningRow'); if(add) add.onclick=()=>{document.getElementById('planningRows').insertAdjacentHTML('beforeend',planningRowHtml({type:'visite',priority:'C - normal',status:'planifie',commercial:syncUser()})); bindPlanningEditorButtons();};}
function clientSummaryHtml(c){const last=daysSinceLatestVisit(c); const next=nextAction(c); const contact=mainContact(c); const project=hasHotProject(c)?'Projet / opportunite en cours':'-'; return '<div class="clientSummary"><div class="summaryTile"><label>Derniere visite</label><div>'+(last===null?'Non renseignee':last+' jours')+'</div></div><div class="summaryTile"><label>Prochaine action</label><div>'+esc(next?dateFr(actionMainDate(next))+' - '+(next.type||'action'):'A planifier')+'</div></div><div class="summaryTile"><label>Projet</label><div>'+esc(project)+'</div></div><div class="summaryTile"><label>Contact principal</label><div>'+esc([contact.name,contact.position].filter(Boolean).join(' - ')||'-')+'</div></div></div>';}
function timelineItems(c){const items=[]; validVisits(c).forEach(v=>items.push({date:v.date,type:'Visite',body:v.note||''})); validOffers(c).forEach(o=>items.push({date:o.reminder||c[fields.date],type:'Devis / offre',body:[o.type,o.progress,o.status,o.note].filter(Boolean).join(' - ')})); validPlanning(c).forEach(a=>items.push({date:actionMainDate(a)||actionRelanceDate(a),type:'Action '+(a.status||''),body:[a.type,a.objective,a.priority,actionCommercial(a)].filter(Boolean).join(' - ')})); const last=latestVisit(c); if(last.date&&!items.some(x=>x.date===last.date&&x.body===last.note)) items.push({date:last.date,type:'Derniere visite',body:last.note||''}); return items.filter(x=>x.date||x.body).sort((a,b)=>(parseDateValue(b.date)||0)-(parseDateValue(a.date)||0));}
function timelineHtml(c){const items=timelineItems(c); return '<div class="field"><label>Timeline client</label><div class="timeline">'+(items.length?items.map(x=>'<div class="timelineItem"><div class="timelineDate">'+esc(dateFr(x.date))+'</div><div class="timelineBody"><strong>'+esc(x.type||'Evenement')+'</strong><div>'+esc(x.body||'-')+'</div></div></div>').join(''):'<div class="empty">Aucun evenement chronologique</div>')+'</div></div>';}
function quickNoteHtml(c){const contact=mainContact(c); const phone=contact.mobile||c[fields.phone]||''; const cleanPhone=phone.replace(/[^0-9+]/g,''); const email=contact.email||c[fields.email]||''; return '<div class="quickFinishBox"><div class="contactsEditorTitle"><span>Fin de visite rapide</span></div><div class="quickFinishGrid"><select id="quickVisitResult"><option value="positif">Resultat positif</option><option value="neutre">Resultat neutre</option><option value="urgent">Urgent / SAV</option></select><select id="quickNextType">'+optionsHtml(actionTypeOptions,'offre')+'</select><input type="date" id="quickNextDate" value="'+esc(dateToInput(addDays(new Date(),7)))+'"><textarea id="quickVisitNote" placeholder="Note rapide terrain"></textarea><button id="quickVisitBtn">Enregistrer</button></div></div><div class="quickNote">'+(phone?'<a class="mobileCallBtn groupBtn" href="tel:'+esc(cleanPhone)+'">Appeler</a>':'')+(phone?'<a class="whatsBtn groupBtn" target="_blank" href="https://wa.me/'+esc(cleanPhone.replace(/[^0-9]/g,''))+'">WhatsApp</a>':'')+(email?'<a class="whatsBtn groupBtn" href="mailto:'+esc(email)+'">Email</a>':'')+'<button class="secondary" id="voiceNoteBtn">Dicter note</button></div>';}
function startVoiceNote(){const SpeechRecognition=window.SpeechRecognition||window.webkitSpeechRecognition; if(!SpeechRecognition){toast('Dictee vocale non disponible dans ce navigateur.'); return;} const rec=new SpeechRecognition(); rec.lang='fr-FR'; rec.interimResults=false; rec.onresult=e=>{const txt=e.results&&e.results[0]&&e.results[0][0]?e.results[0][0].transcript:''; const box=document.getElementById('quickVisitNote'); if(box) box.value=(box.value?box.value+' ':'')+txt;}; rec.onerror=()=>toast('Dictee vocale interrompue.'); rec.start(); toast('Parlez maintenant...');}
function injectClientPilotage(c){const body=document.querySelector('#detail .detailBody'); if(!body) return; if(!body.querySelector('.clientSummary')) body.insertAdjacentHTML('afterbegin',clientSummaryHtml(c)+quickNoteHtml(c)); if(!body.querySelector('.timeline')) body.insertAdjacentHTML('beforeend',timelineHtml(c)); const voice=document.getElementById('voiceNoteBtn'); if(voice) voice.onclick=startVoiceNote; const btn=document.getElementById('quickVisitBtn'); if(btn) btn.onclick=async()=>{const note=(document.getElementById('quickVisitNote')||{}).value||''; const result=(document.getElementById('quickVisitResult')||{}).value||'neutre'; const nextType=(document.getElementById('quickNextType')||{}).value||'appel'; const nextDate=(document.getElementById('quickNextDate')||{}).value||dateToInput(addDays(new Date(),7)); if(!note.trim()){toast('Saisissez une note avant sauvegarde.'); return;} const id=c[fields.id]; const patch={}; const visits=validVisits(c).slice(); visits.push({date:todayText(),note:'['+result+'] '+note.trim()}); patch.Visites=visits; patch[fields.lastVisit]=todayText(); patch[fields.lastVisitNote]=note.trim(); patch.NextAction={type:result==='urgent'?'SAV':nextType,date:nextDate,priority:result==='urgent'?'Haute':'Moyenne',responsible:syncUser(),status:'En attente',comment:note.trim()};  await dm.updateClient(id,patch); ; await rebuildClientCache(); state.selected=CLIENTS.find(x=>x[fields.id]===id); render(); toast('Fin de visite enregistree et prochaine action creee.');};}
const baseEditFormPilotage=editForm; editForm=function(c){return baseEditFormPilotage(c).replace('</div><div class="saveRow">',planningEditor(c)+'</div><div class="saveRow">');};
const baseBindEditorPilotage=bindContactEditorButtons; bindContactEditorButtons=function(){baseBindEditorPilotage(); bindPlanningEditorButtons();};
const baseRenderDetailPilotage=renderDetail; renderDetail=function(c){baseRenderDetailPilotage(c); injectClientPilotage(c); decorateClientDashboard(c,clientDashboardContextHtml);};
const baseRenderPilotage=render; render=function(){baseRenderPilotage(); renderPilotage();};
const baseSetupPilotage=setup; setup=function(){baseSetupPilotage(); setupPilotage();};
let clientPage=1;
let currentEventEdit=null;
let calendarActionMap={};
let clientDashboardContextHtml='';
function actionTypeClass(a){const t=norm(a.type||''); if(t.includes('sav')||t.includes('urgent')) return 'type-sav'; if(t.includes('offre')||t.includes('devis')) return 'type-offre'; if(t.includes('appel')) return 'type-appel'; if(t.includes('email')||t.includes('rapport')||t.includes('calcul')||t.includes('document')||t.includes('fournisseur')||t.includes('transit')||t.includes('recap')||t.includes('administr')) return 'type-admin'; return 'type-visite';}
allPlanningActions=function(){return CLIENTS.flatMap(c=>{const manual=planningList(c).filter(x=>x&&((x.date||'').trim()||(x.relanceDate||'').trim()||(x.type||'').trim()||(x.objective||'').trim()||(x.status||'').trim()||(x.commercial||'').trim())).map((a,i)=>Object.assign({client:c,source:a.source||'manuel',eventIndex:i,eventId:a.id||('manual-'+c[fields.id]+'-'+i)},a)); const generated=generatedActions(c).map((a,i)=>Object.assign({eventIndex:null,eventId:(a.source||'auto')+'-'+c[fields.id]+'-'+i},a)); return manual.concat(generated);});};
actionChip=function(a){const d=actionDays(a); const cls=actionIsDone(a)?' done':actionIsReported(a)?' reported':(d!==null&&d<0?' overdue':''); calendarActionMap[a.eventId]=a; return '<div class="actionChip '+actionTypeClass(a)+cls+'" data-event-id="'+esc(a.eventId)+'" data-client-id="'+esc(a.client[fields.id])+'"><strong>'+esc(a.type||'action')+'</strong> - '+esc(a.client[fields.name]||'-')+'<br><span>'+esc(a.objective||a.priority||'')+'</span></div>';};
function dateIso(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
renderCalendar=function(){const el=document.getElementById('planningCalendar'); if(!el) return; calendarActionMap={}; const title=document.getElementById('calendarTitle'); const actions=allPlanningActions().filter(a=>matchesPilot(a.client,a)&&parseDateValue(actionMainDate(a))&&!norm(a.status).includes('archive')); let days=[]; if(pilotCalendarMode==='week'){const s=startOfWeek(pilotCalendarDate); days=Array.from({length:7},(_,i)=>addDays(s,i)); if(title) title.textContent='Planning semaine - '+weekdayFr(days[0])+' au '+weekdayFr(days[6]);} else {const first=new Date(pilotCalendarDate.getFullYear(),pilotCalendarDate.getMonth(),1); const s=startOfWeek(first); days=Array.from({length:42},(_,i)=>addDays(s,i)); if(title) title.textContent='Planning mois - '+monthTitle(pilotCalendarDate);} el.innerHTML='<div class="calendarGrid">'+days.map(day=>{const list=actions.filter(a=>sameDay(parseDateValue(actionMainDate(a)),day)).sort((a,b)=>String(a.type).localeCompare(String(b.type),'fr')); const out=pilotCalendarMode==='month'&&day.getMonth()!==pilotCalendarDate.getMonth(); return '<div class="calendarDay'+(out?' out':'')+'" data-day="'+dateIso(day)+'"><div class="calendarDayHead">'+weekdayFr(day)+'</div><button class="calendarAddBtn" data-add-date="'+dateIso(day)+'">+ Ajouter</button>'+list.map(actionChip).join('')+'</div>';}).join('')+'</div>'; el.querySelectorAll('[data-event-id]').forEach(x=>x.onclick=()=>{const a=calendarActionMap[x.dataset.eventId]; if(a){showEventContext(a); openEventEditor(a);}}); el.querySelectorAll('[data-add-date]').forEach(x=>x.onclick=()=>openEventEditor(null,x.dataset.addDate));};
function clientByInput(value){const v=String(value||'').trim(); return CLIENTS.find(c=>String(c[fields.name])===v||String(c[fields.id])===v)||CLIENTS.find(c=>norm(c[fields.name]).includes(norm(v)));}
function fillEventClientList(){const dl=document.getElementById('eventClientList'); if(dl) dl.innerHTML=CLIENTS.slice().sort((a,b)=>String(a[fields.name]).localeCompare(String(b[fields.name]),'fr')).map(c=>'<option value="'+esc(c[fields.name])+'"></option>').join('');}
function fillEventOfferList(clientName,selectedRef){
  const sel=document.getElementById('eventOfferInput'); if(!sel) return;
  const c=clientByInput(clientName||(document.getElementById('eventClientInput')||{}).value||'');
  const list=(c?offerList(c):[]);
  sel.innerHTML='<option value="">Aucune offre</option>'+list.map((o,i)=>{
    const key=(o.offerId&&String(o.offerId).trim())?String(o.offerId).trim():('IDX:'+i);
    return '<option value="'+esc(key)+'" '+(String(selectedRef||'')===key?'selected':'')+'>'+esc(offerTypeLabel(o)+' - '+money(quoteAmount(o)))+'</option>';
  }).join('');
}
function showEventContext(a){state.selected=a.client; state.edit=false; ; renderDetail(a.client); const body=document.querySelector('#detail .detailBody'); if(body) body.insertAdjacentHTML('afterbegin','<div class="smartContext"><strong>Evenement selectionne</strong><div>'+esc(a.type||'action')+' - '+esc(dateFr(actionMainDate(a)))+'</div><div>'+esc(a.objective||'-')+'</div><div class="muted">Derniere visite : '+esc(dateFr((latestVisit(a.client)||{}).date||''))+'</div><div class="muted">Devis en cours : '+validOffers(a.client).filter(isActiveOffer).length+'</div><div class="muted">Opportunite : '+(hasHotProject(a.client)?'oui':'-')+'</div></div>');}
function teamMembersList(){try{const raw=(dms&&dms._cache&&dms._cache.team_members)||'[]'; const arr=JSON.parse(raw); return Array.isArray(arr)?arr.filter(Boolean):[];}catch(e){return [];}}
function populateCommercialSelect(currentValue){const sel=document.getElementById('eventCommercialInput'); if(!sel) return; const names=teamMembersList(); const su=syncUser(); const all=names.slice(); if(su&&!all.includes(su)) all.push(su); if(currentValue&&!all.includes(currentValue)) all.push(currentValue); const opts=['<option value="">(non renseigne)</option>'].concat(all.map(n=>'<option value="'+esc(n)+'">'+esc(n)+'</option>')); sel.innerHTML=opts.join('');}
function updateMotifVisibility(){const st=document.getElementById('eventStatusInput'); const wrap=document.getElementById('eventMotifWrap'); if(!st||!wrap) return; wrap.style.display=(st.value==='Reporte'||st.value==='Archive')?'':'none';}
function openEventEditor(a,date){fillEventClientList(); currentEventEdit=a?{clientId:String(a.client[fields.id]),eventId:a.eventId,eventIndex:a.eventIndex,source:a.source}:null; document.getElementById('eventModalTitle').textContent=a?'Modifier evenement':'Ajouter evenement'; document.getElementById('eventClientInput').value=a?a.client[fields.name]:''; document.getElementById('eventDateInput').value=date||dateToInput(actionMainDate(a||{}))||dateIso(new Date()); fillEventOfferList(a?a.client[fields.name]:'',a&&a.offerId&&!String(a.offerId).startsWith('IDX:')?String(a.offerId):''); document.getElementById('eventTypeInput').value=a?(a.type||'visite'):'visite'; document.getElementById('eventPriorityInput').value=a?(a.priority||'Moyenne'):'Moyenne'; const commercialValue=a?actionCommercial(a):syncUser(); populateCommercialSelect(commercialValue); document.getElementById('eventCommercialInput').value=commercialValue; document.getElementById('eventStatusInput').value=a?(a.status||'En attente'):'En attente'; document.getElementById('eventMotifInput').value=a?(a.motif||''):''; updateMotifVisibility(); document.getElementById('eventNoteInput').value=a?(a.objective||''):''; document.getElementById('eventDeleteBtn').style.display=a&&a.source==='manuel'?'inline-flex':'none'; document.getElementById('eventModal').hidden=false;}
function closeEventEditor(){document.getElementById('eventModal').hidden=true; currentEventEdit=null;}
function planningPatchFor(c){const id=c[fields.id]; const patch=Object.assign({},c); const list=Array.isArray(patch.Planning)?patch.Planning.slice():planningList(c).slice(); return {id,patch,list};}
async function commitPlanning(c,patch,list,eventsMeta){patch.Planning=list; await dm.updateClient(c[fields.id],patch); ; await rebuildClientCache(); state.selected=CLIENTS.find(x=>String(x[fields.id])===String(c[fields.id]))||null; render(); toast('Planning synchronise.');}
async function saveEventWithPhoto(photoData,photoName){const client=clientByInput(document.getElementById('eventClientInput').value); if(!client){MGT_DLG.informer('Choisissez un client pour synchroniser cet evenement.'); return;} const evt={id:(currentEventEdit&&currentEventEdit.source==='manuel'&&currentEventEdit.eventId&&!String(currentEventEdit.eventId).startsWith('manual-'))?currentEventEdit.eventId:'E'+Date.now(),date:document.getElementById('eventDateInput').value,offerId:((document.getElementById('eventOfferInput')||{}).value)||'',type:document.getElementById('eventTypeInput').value,priority:document.getElementById('eventPriorityInput').value,status:document.getElementById('eventStatusInput').value,commercial:document.getElementById('eventCommercialInput').value,objective:document.getElementById('eventNoteInput').value,motif:document.getElementById('eventMotifInput').value||'',relanceDate:((document.getElementById('eventRelanceDateInput')||{}).value)||'',photoName:photoName||'',photoData:photoData||''}; if(currentEventEdit&&currentEventEdit.clientId&&String(client[fields.id])!==String(currentEventEdit.clientId)){const old=CLIENTS.find(c=>String(c[fields.id])===String(currentEventEdit.clientId)); if(old){const p=planningPatchFor(old); if(currentEventEdit.eventIndex!==null) p.list.splice(currentEventEdit.eventIndex,1); }} const p=planningPatchFor(client); if(currentEventEdit&&currentEventEdit.source==='manuel'&&currentEventEdit.eventIndex!==null&&String(client[fields.id])===String(currentEventEdit.clientId)) p.list[currentEventEdit.eventIndex]=Object.assign({},p.list[currentEventEdit.eventIndex]||{},evt); else p.list.push(evt); if(actionIsDone(evt)&&norm(evt.type).includes('visite')){const visits=validVisits(client).slice(); visits.push({date:dateFr(evt.date),note:evt.objective||'Visite realisee'}); p.patch.Visites=visits; p.patch[fields.lastVisit]=dateFr(evt.date); p.patch[fields.lastVisitNote]=evt.objective||'Visite realisee';} const eventsMeta=[{eventId:String(evt.id),mode:((currentEventEdit&&currentEventEdit.source==='manuel'&&currentEventEdit.eventId&&!String(currentEventEdit.eventId).startsWith('manual-')&&String(client[fields.id])===String(currentEventEdit.clientId))?'edit':'add')}]; await commitPlanning(client,p.patch,p.list,eventsMeta); closeEventEditor();}
function saveEventFromModal(){
  const st=document.getElementById('eventStatusInput').value;
  const motif=(document.getElementById('eventMotifInput').value||'').trim();
  if((st==='Reporte'||st==='Archive')&&!motif){MGT_DLG.informer('Merci d indiquer un motif pour un evenement Reporte ou Archive.'); return;}
  const file=(document.getElementById('eventPhotoInput').files||[])[0];
  if(!file){ saveEventWithPhoto('',''); return; }
  compressImage(file)
    .then(dataUrl => saveEventWithPhoto(dataUrl, file.name))
    .catch(err => { MGT_DLG.informer(err.message || 'Photo refusee.'); });
}
async function deleteEventFromModal(){if(!currentEventEdit||currentEventEdit.source!=='manuel') return closeEventEditor(); const c=CLIENTS.find(x=>String(x[fields.id])===String(currentEventEdit.clientId)); if(!c) return closeEventEditor(); const p=planningPatchFor(c); const delId=String((p.list[currentEventEdit.eventIndex]&&p.list[currentEventEdit.eventIndex].id)||currentEventEdit.eventId||''); if(currentEventEdit.eventIndex!==null) p.list.splice(currentEventEdit.eventIndex,1); await commitPlanning(c,p.patch,p.list,delId?[{eventId:delId,mode:'del'}]:[]); closeEventEditor();}
function segmentMatches(c){const s=(document.getElementById('clientSegment')||{}).value||''; if(!s) return true; if(s==='active') return hasUpcomingAction(c)||hasActiveOffer(c); if(s==='inactive'){const d=daysSinceLatestVisit(c); return d===null||d>120;} if(s==='urgent'){const d=daysSinceLatestVisit(c); return d===null||d>120||allPlanningActions().some(a=>String(a.client[fields.id])===String(c[fields.id])&&actionIsPlanned(a)&&(norm(a.priority).includes('haute')||norm(a.type).includes('sav')||(actionDays(a)!==null&&actionDays(a)<0)));} if(s==='prospect') return norm(clientType(c)).includes('non classe')||norm(c[fields.status]).includes('prospect'); return true;}
function renderPagedClients(){const rows=filtered().filter(segmentMatches); const per=10; const pages=Math.max(1,Math.ceil(rows.length/per)); clientPage=Math.max(1,Math.min(clientPage,pages)); setShownCount(rows.length); document.getElementById('resultNote').textContent=rows.length+' client(s) trouve(s)'; const pn=document.getElementById('pageNote'); if(pn) pn.textContent='Page '+clientPage+' / '+pages; const tb=document.getElementById('tbody'); tb.innerHTML=''; rows.slice((clientPage-1)*per,clientPage*per).forEach((c,i)=>{const tr=document.createElement('tr'); const key=mainContact(c); const group=groupName(c); if(state.selected&&state.selected[fields.id]===c[fields.id]) tr.className='active'; if(c._updated_at) tr.classList.add('changed'); tr.innerHTML='<td><div class="name">'+esc(c[fields.name])+'</div><div class="muted">'+esc(c[fields.activity])+'</div></td><td>'+esc(shortLocation(c))+'</td><td>'+(group?'<button class="groupBtn" data-group="'+esc(group)+'">'+esc(group)+'</button>':'-')+'</td><td><div class="name">'+esc(key.name||'-')+'</div>'+(key.key?'<span class="keyBadge">Personne cle</span>':'')+'<div class="muted">'+esc(key.position||'')+'</div></td><td><div>'+esc(key.mobile||c[fields.phone]||'-')+'</div><div class="muted">'+esc(key.email||c[fields.email]||'')+'</div></td><td>'+typeBadge(c)+'</td><td>'+offerBadge(c)+'</td><td><span class="pill '+clsImp(c[fields.importance])+'">'+esc(c[fields.importance])+'</span></td><td><span class="score '+scoreClass(c[fields.score])+'">'+esc(c[fields.score])+'</span></td>'; const groupBtn=tr.querySelector('[data-group]'); if(groupBtn) groupBtn.onclick=e=>{e.stopPropagation(); state.groupFilter=group; document.getElementById('groupFilter').value=group; clientPage=1; render();}; tr.onclick=()=>{state.selected=c; state.edit=false; ; renderDetail(c); [...tb.children].forEach(x=>x.classList.remove('active')); tr.classList.add('active');}; tb.appendChild(tr); if(i===0&&!state.selected){state.selected=c; renderDetail(c); tr.classList.add('active');}}); if(!rows.length){document.getElementById('detail').innerHTML='<div class="empty">Aucun resultat</div>'; state.selected=null;} if(state.selected){const fresh=CLIENTS.find(c=>c[fields.id]===state.selected[fields.id]); if(fresh){state.selected=fresh; renderDetail(state.selected);}}}
function setupInteractivePlanning(){['clientSegment','q','importance','region','clientType','groupFilter','offerFilter','activite','effectif'].forEach(id=>{const el=document.getElementById(id); if(el) el.addEventListener('input',()=>{clientPage=1; setTimeout(render,0);});}); const prev=document.getElementById('prevPageBtn'),next=document.getElementById('nextPageBtn'); if(prev) prev.onclick=()=>{clientPage--; render();}; if(next) next.onclick=()=>{clientPage++; render();}; document.getElementById('eventCloseBtn').onclick=closeEventEditor; document.getElementById('eventSaveBtn').onclick=saveEventFromModal; document.getElementById('eventDeleteBtn').onclick=deleteEventFromModal; document.getElementById('eventDoneBtn').onclick=()=>{document.getElementById('eventStatusInput').value='Termine'; saveEventFromModal();}; const gn=document.getElementById('globalNoteSave'); if(gn) gn.onclick=()=>{const client=clientByInput(document.getElementById('globalNoteClient').value); if(!client){MGT_DLG.informer('Choisissez un client pour synchroniser la note.'); return;} currentEventEdit=null; document.getElementById('eventClientInput').value=client[fields.name]; document.getElementById('eventDateInput').value=document.getElementById('globalNoteDate').value||dateIso(new Date()); document.getElementById('eventTypeInput').value=document.getElementById('globalNoteType').value; document.getElementById('eventPriorityInput').value=norm(document.getElementById('globalNoteType').value).includes('urgent')?'Haute':'Moyenne'; document.getElementById('eventCommercialInput').value=syncUser(); document.getElementById('eventStatusInput').value='En attente'; document.getElementById('eventNoteInput').value=document.getElementById('globalNoteText').value; saveEventWithPhoto('',''); document.getElementById('globalNoteText').value='';}; fillEventClientList();}
function offerTypeLabel(o){const t=norm(o.type||''); if(t.includes('machine')) return 'Machine'; if(t.includes('piece')||t.includes('pieces')||t.includes('piÃce')) return 'Piece'; return o.type||'Offre';}
function offerBusinessStatus(o){const v=norm([o.status,o.result,o.progress,o.note].join(' ')); if(v.includes('confirme')||v.includes('confirm')||v.includes('gagne')||v.includes('signe')) return 'Confirme'; if(v.includes('nego')||v.includes('negociation')||v.includes('nÃgociation')) return 'Negociation'; if(v.includes('relance')||quoteRelanceStage(o)) return 'Relance'; return 'En attente';}
function offerEntries(){const rows=[]; CLIENTS.forEach(c=>offerList(c).forEach((o,index)=>{if(o&&((o.type||'').trim()||String(o.amount||'').trim()||(o.sentDate||'').trim()||(o.status||'').trim()||(o.note||'').trim())) rows.push({client:c,offer:o,index:index});})); return rows;}
function offerFilterVal(id){const el=document.getElementById(id); return el?el.value:'';}
function refreshOfferFilters(){const cf=document.getElementById('offerClientFilter'); if(!cf) return; const current=cf.value; const names=uniq(offerEntries().map(x=>x.client[fields.name])); cf.innerHTML='<option value="">Tous clients</option>'+names.map(n=>'<option value="'+esc(n)+'">'+esc(n)+'</option>').join(''); cf.value=names.includes(current)?current:'';}
function renderOffersModule(){const panel=document.getElementById('offerDashboardModal'); if(!panel||panel.hidden) return; refreshOfferFilters(); const body=document.getElementById('offersDashboardBody'); if(!body) return; let rows=offerEntries(); const c=offerFilterVal('offerClientFilter'), t=offerFilterVal('offerTypeFilter'), s=offerFilterVal('offerStatusFilter'), sort=offerFilterVal('offerSort'); if(c) rows=rows.filter(x=>x.client[fields.name]===c); if(t) rows=rows.filter(x=>norm(offerTypeLabel(x.offer))===norm(t)); if(s) rows=rows.filter(x=>norm(offerBusinessStatus(x.offer))===norm(s)); rows.sort((a,b)=>{if(sort==='date-asc') return (parseDateValue(quoteSentDate(a.offer))||0)-(parseDateValue(quoteSentDate(b.offer))||0); if(sort==='amount-desc') return quoteAmount(b.offer)-quoteAmount(a.offer); return (parseDateValue(quoteSentDate(b.offer))||0)-(parseDateValue(quoteSentDate(a.offer))||0);}); body.innerHTML=rows.length?rows.map(x=>{const st=offerBusinessStatus(x.offer); const cls=st==='Confirme'?'ok':st==='Negociation'?'nego':st==='Relance'?'relance':''; const pdf=x.offer.pdfData?'<a class="pdfLink" download="'+esc(x.offer.pdfName||'devis.pdf')+'" href="'+esc(x.offer.pdfData)+'">Voir PDF</a>':'-'; return '<tr><td><button class="dashClientBtn" data-client-id="'+esc(x.client[fields.id])+'">'+esc(x.client[fields.name]||'-')+'</button></td><td>'+esc(offerTypeLabel(x.offer))+'</td><td>'+esc(money(quoteAmount(x.offer)))+'</td><td>'+esc(dateFr(quoteSentDate(x.offer)))+'</td><td><span class="offerStatus '+cls+'">'+esc(st)+'</span></td><td>'+pdf+'</td><td><button class="secondary offreEditDashBtn" data-offre-edit="'+esc(x.client[fields.id])+'|'+x.index+'" title="Modifier l\'offre" aria-label="Modifier l\'offre"><span aria-hidden="true" class="offreEditDashIcon">✎</span><span class="offreEditDashLabel">Modifier</span></button><button class="pdfBtn" data-offer-pdf="'+esc(x.client[fields.id])+'|'+x.index+'">Importer PDF</button></td></tr>';}).join(''):'<tr><td colspan="7" class="empty">Aucune offre trouvee</td></tr>'; body.querySelectorAll('[data-client-id]').forEach(btn=>btn.onclick=()=>openClientById(btn.dataset.clientId)); body.querySelectorAll('[data-offer-pdf]').forEach(btn=>btn.onclick=()=>importOfferPdf(btn.dataset.offerPdf)); body.querySelectorAll('[data-offre-edit]').forEach(btn=>{const parts=String(btn.dataset.offreEdit).split('|'); btn.onclick=()=>openOffreEdit(parts[0],Number(parts[1]));});}
async function importOfferPdf(key){const parts=String(key||'').split('|'); const client=CLIENTS.find(c=>String(c[fields.id])===parts[0]); const index=Number(parts[1]); if(!client||!Number.isFinite(index)) return; const input=document.createElement('input'); input.type='file'; input.accept='application/pdf'; input.onchange=async()=>{const file=input.files&&input.files[0]; if(!file) return; if(file.size>2500000){alert('PDF trop lourd (2,5 Mo maximum). Choisissez un fichier plus leger.'); return;} const reader=new FileReader(); reader.onload=async()=>{const p=planningPatchFor(client); const offers=(Array.isArray(p.patch.Offres)?p.patch.Offres.slice():offerList(client).slice()); offers[index]=Object.assign({},offers[index]||{}, {pdfName:file.name,pdfData:String(reader.result||'')}); p.patch.Offres=offers;  await dm.updateClient(client[fields.id],{Offres:offers}); ; await rebuildClientCache(); renderOffersModule(); render(); toast('PDF ajoute a la fiche client.');}; reader.readAsDataURL(file);}; input.click();}
(function(){
  if(document.getElementById('offreNewModal')) return;
  const m=document.createElement('div'); m.className='eventModal'; m.id='offreNewModal'; m.hidden=true;
  m.innerHTML='<div class="eventBox" style="width:min(760px,98%)"><div class="eventHead"><div><div class="pilotageEyebrow">MODULE OFFRE</div><h2>Ajouter une nouvelle offre</h2></div><button class="secondary" id="offreNewCloseBtn">Fermer</button></div><div style="padding:14px;max-height:75vh;overflow:auto"><div class="editGrid" style="grid-template-columns:repeat(2,minmax(0,1fr));gap:12px"><div><label>Client *</label><select id="newOfferClient"></select></div><div><label>Référence offre *</label><input id="newOfferRef" placeholder="Ex. OF-2026-001"></div><div><label>Valeur *</label><input id="newOfferAmount" type="number" step="0.01" min="0" placeholder="Montant"></div><div><label>Date *</label><input id="newOfferDate" type="date" required></div><div><label>Devise</label><select id="newOfferDevise">'+optionsHtml(offerDeviseOptions,'EUR')+'</select></div><div><label>Référence facture</label><input id="newOfferInvoiceRef" placeholder="Obligatoire pour validation definitive"></div><div><label>Validation</label><select id="newOfferValidation"><option value="EN ATTENTE">En attente</option><option value="PREVALIDE">Prevalidee</option><option value="VALIDE">Validee</option><option value="REFUSE">Refusee</option></select></div><div style="grid-column:1/-1"><label>Document PDF</label><input id="newOfferPdf" type="file" accept="application/pdf"></div><div style="grid-column:1/-1"><label>Note</label><textarea id="newOfferNote" placeholder="Note / description de l offre"></textarea></div></div></div><div class="saveRow"><button class="secondary" id="offreNewCancelBtn">Annuler</button><button id="offreNewSaveBtn">Ajouter l offre</button></div></div>';
  document.body.appendChild(m);
  const close=()=>{m.hidden=true;}; document.getElementById('offreNewCloseBtn').onclick=close; document.getElementById('offreNewCancelBtn').onclick=close;
  document.getElementById('offreNewSaveBtn').onclick=async()=>{
    const clientId=document.getElementById('newOfferClient').value, c=CLIENTS.find(x=>String(x[fields.id])===String(clientId)); const ref=document.getElementById('newOfferRef').value.trim(); const amount=document.getElementById('newOfferAmount').value.trim(); const sentDate=document.getElementById('newOfferDate').value; const invoiceRef=document.getElementById('newOfferInvoiceRef').value.trim(); const validation=document.getElementById('newOfferValidation').value;
    if(!c){toast('Sélectionnez un client.');return;} if(!ref){toast('La référence de l\'offre est obligatoire.');return;} if(!amount){toast('La valeur de l\'offre est obligatoire.');return;} if(!sentDate){toast('Veuillez renseigner la date de l offre.');return;} if(validation==='VALIDE'&&!invoiceRef){toast('Validation definitive impossible : ajoutez d abord la reference de facture.');return;}
    const file=document.getElementById('newOfferPdf').files[0]; let pdfData='',pdfName=''; if(file){if(file.type!=='application/pdf'){toast('Le document doit etre un PDF.');return;} if(file.size>8*1024*1024){toast('Le PDF est trop volumineux (maximum 8 Mo).');return;} pdfData=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(file);}); pdfName=file.name;}
    const o={offerId:ref,amount,devise:document.getElementById('newOfferDevise').value,validation,invoiceRef,pdfData,pdfName,note:document.getElementById('newOfferNote').value.trim(),status:validation==='REFUSE'?'Non actif':'Actif',type:'Offre',sentDate:sentDate,createdAt:new Date().toISOString(),createdBy:syncUser()}; const offers=offerList(c).slice(); offers.push(o); const result=await dm.updateClient(String(c[fields.id]),{Offres:offers}); if(!result){toast('Erreur : offre non sauvegardee.');return;} ; await rebuildClientCache(); m.hidden=true; renderOffresModule(); render(); toast('Nouvelle offre ajoutee.');
  };
})();
function setupOffersModule(){const open=document.getElementById('offersModuleBtn'), close=document.getElementById('closeOffersModuleBtn2'), panel=document.getElementById('offerDashboardModal'), add=document.getElementById('offresAddBtn'); if(add) add.onclick=()=>{const sel=document.getElementById('newOfferClient'); if(sel) sel.innerHTML='<option value="">Selectionner un client</option>'+CLIENTS.slice().sort((a,b)=>String(a[fields.name]||'').localeCompare(String(b[fields.name]||''),'fr')).map(c=>'<option value="'+esc(c[fields.id])+'">'+esc(c[fields.name]||'-')+'</option>').join(''); const dateField=document.getElementById('newOfferDate'); if(dateField) dateField.value=dateToInput(new Date()); document.getElementById('offreNewModal').hidden=false;}; if(open) open.onclick=()=>openModule('offres'); if(close) close.onclick=()=>{if(panel) panel.hidden=true;}; ['offerSearchFilter','offerClientFilter','offerTypeFilter','offerStatusFilter','offerSort'].forEach(id=>{const el=document.getElementById(id); if(el) el.onchange=renderOffersModule;});}
quoteAutoActions=function(c){const out=[]; validOffers(c).forEach(o=>{const sent=parseDateValue(quoteSentDate(o)); const status=offerBusinessStatus(o); const base=sent||new Date(); if(status==='Confirme'){out.push({client:c,date:dateToInput(addDays(base,2)),relanceDate:'',type:'suivi fournisseur',priority:'Moyenne',status:'En attente',objective:'Devis gagne - creer tache de suivi',commercial:syncUser(),source:'auto-devis',offer:o}); return;} if(status==='Negociation'){out.push({client:c,date:dateToInput(addDays(new Date(),2)),relanceDate:'',type:'offre',priority:'Moyenne',status:'En attente',objective:'Devis en negociation - planifier relance',commercial:syncUser(),source:'auto-devis',offer:o}); return;} const age=daysSinceDate(quoteSentDate(o)); if(age!==null&&age>15&&!quoteIsWon(o)&&!quoteIsLost(o)){out.push({client:c,date:dateToInput(new Date()),relanceDate:'',type:'visite',priority:'Haute',status:'En attente',objective:'Devis sans reponse > 15 jours - rappel visite',commercial:syncUser(),source:'auto-devis',offer:o}); return;} const stage=quoteRelanceStage(o); if(stage&&sent){out.push({client:c,date:dateToInput(addDays(sent,stage.days)),relanceDate:'',type:'offre',priority:stage.priority,status:'En attente',objective:stage.label+' - '+(o.type||'devis'),commercial:syncUser(),source:'auto-devis',offer:o});}}); return out;};
offersView=function(c){const list=validOffers(c); if(!list.length) return block('Offres','-'); return '<div class="field" id="offresSection"><label>Offres</label><div class="historyList">'+list.map(o=>{const pdf=(o.pdfData||o.pdfId)?'<div class="contactMeta"><a class="pdfLink" download="'+esc(o.pdfName||'devis.pdf')+'" href="'+esc(o.pdfData||('#mgtpdf:'+encodeURIComponent(o.pdfId)))+'">PDF : '+esc(o.pdfName||'devis.pdf')+'</a></div>':''; return '<div class="offerCard"><div><strong>'+esc(o.type||'Offre')+'</strong> '+relanceBadge(o)+'</div><div class="contactMeta">Montant : '+esc(o.amount||'-')+' | Date envoi : '+esc(dateFr(quoteSentDate(o)))+'</div><div class="contactMeta">Statut : '+esc(offerBusinessStatus(o))+' | Niveau : '+esc(o.acceptance||'-')+'</div><div class="contactMeta">Avancement : '+esc(o.progress||'-')+'</div><div>'+esc(o.note||'')+'</div>'+pdf+'</div>';}).join('')+'</div></div>';};
buildAlerts=function(){return [];};
renderAlerts=function(){};
render=function(){renderPagedClients(); renderPilotage(); renderOffersModule();};
const baseSetupInteractivePlanning=setup; setup=function(){baseSetupInteractivePlanning(); setupInteractivePlanning(); setupOffersModule();};
function excelClean(v){return String(v??'').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,' ').trim();}
function excelXml(v){return excelClean(v).replace(/[<>&"']/g,m=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[m]));}
function excelSheetName(v){return (excelClean(v).replace(/[\[\]:*?\/\\]/g,' ').slice(0,31)||'Feuille');}
function excelCellXml(v,style){return '<Cell ss:StyleID="'+(style||'Cell')+'"><Data ss:Type="String">'+excelXml(v)+'</Data></Cell>';}
function excelRowXml(vals,style){return '<Row>'+vals.map(v=>excelCellXml(v,style)).join('')+'</Row>';}
function excelWorksheetOptions(){return '<WorksheetOptions xmlns="urn:schemas-microsoft-com:office:excel"><PageSetup><Layout x:Orientation="Landscape"/><PageMargins x:Bottom="0.25" x:Left="0.2" x:Right="0.2" x:Top="0.25"/></PageSetup><FitToPage/><Print><ValidPrinterInfo/><PaperSizeIndex>9</PaperSizeIndex><FitWidth>1</FitWidth><FitHeight>0</FitHeight><HorizontalResolution>600</HorizontalResolution><VerticalResolution>600</VerticalResolution></Print><FreezePanes/><FrozenNoSplit/><SplitHorizontal>2</SplitHorizontal><TopRowBottomPane>2</TopRowBottomPane><ActivePane>2</ActivePane></WorksheetOptions>';}
function excelWorksheet(name,title,cols,rows){const colCount=cols.length; const colXml=cols.map(c=>'<Column ss:AutoFitWidth="0" ss:Width="'+(c.width||80)+'"/>').join(''); const titleRow='<Row ss:Height="24"><Cell ss:MergeAcross="'+Math.max(0,colCount-1)+'" ss:StyleID="Title"><Data ss:Type="String">'+excelXml(title)+'</Data></Cell></Row>'; const headerRow=excelRowXml(cols.map(c=>c.label),'Header'); const body=(rows.length?rows:[['Aucune donnee']]).map(r=>excelRowXml(r,'Cell')).join(''); return '<Worksheet ss:Name="'+excelXml(excelSheetName(name))+'"><Table ss:DefaultRowHeight="16">'+colXml+titleRow+headerRow+body+'</Table>'+excelWorksheetOptions()+'</Worksheet>';}
function excelWorkbook(sheets){const styles='<Styles><Style ss:ID="Default" ss:Name="Normal"><Alignment ss:Vertical="Top" ss:WrapText="1"/><Font ss:FontName="Arial" ss:Size="8"/></Style><Style ss:ID="Title"><Alignment ss:Vertical="Center" ss:WrapText="1"/><Font ss:FontName="Arial" ss:Size="14" ss:Bold="1" ss:Color="#18212F"/></Style><Style ss:ID="Header"><Alignment ss:Horizontal="Center" ss:Vertical="Center" ss:WrapText="1"/><Font ss:FontName="Arial" ss:Size="8" ss:Bold="1" ss:Color="#FFFFFF"/><Interior ss:Color="#1677E8" ss:Pattern="Solid"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#777777"/><Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#777777"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#777777"/><Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#777777"/></Borders></Style><Style ss:ID="Cell"><Alignment ss:Vertical="Top" ss:WrapText="1"/><Font ss:FontName="Arial" ss:Size="8"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#BFBFBF"/><Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#BFBFBF"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#BFBFBF"/><Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#BFBFBF"/></Borders></Style></Styles>'; return '<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><DocumentProperties xmlns="urn:schemas-microsoft-com:office:office"><Author>MGT SARL</Author><Created>'+new Date().toISOString()+'</Created></DocumentProperties>'+styles+sheets.join('')+'</Workbook>';}
function excelOfferStatus(r){if(hasRelanceOffer(r)) return 'Relance'; if(hasActiveOffer(r)) return 'Active'; if(validOffers(r).length) return 'Non active'; return 'Sans offre';}
function exportExcel(rows,name){const printCols=[{label:'Client',width:105,value:r=>r[fields.name]},{label:'Activite',width:95,value:r=>r[fields.activity]},{label:'Ville / Gouvernorat',width:75,value:r=>shortLocation(r)},{label:'Groupe',width:75,value:r=>groupName(r)},{label:'Contact cle',width:100,value:r=>{const k=mainContact(r); return [k.name,k.position].filter(Boolean).join(' - ');}},{label:'Coordonnees',width:110,value:r=>{const k=mainContact(r); return [k.mobile||r[fields.phone],k.email||r[fields.email]].filter(Boolean).join(' / ');}},{label:'Type client',width:70,value:r=>clientType(r)},{label:'Offre',width:65,value:r=>excelOfferStatus(r)},{label:'Importance',width:50,value:r=>r[fields.importance]},{label:'Score',width:35,value:r=>r[fields.score]}]; const printRows=rows.map(r=>printCols.map(c=>c.value(r))); const widths={}; widths[fields.id]=34; widths[fields.name]=120; widths[fields.activity]=120; widths[fields.region]=90; widths[fields.city]=80; widths[fields.clientType]=80; widths[fields.group]=90; widths[fields.contact]=105; widths[fields.email]=130; widths[fields.phone]=90; widths[fields.staff]=50; widths[fields.zone]=70; widths[fields.delivery]=70; widths[fields.same]=70; widths[fields.other]=70; widths[fields.lastVisit]=75; widths[fields.lastVisitNote]=130; widths[fields.importance]=60; widths[fields.priority]=130; widths[fields.score]=45; widths[fields.date]=70; widths[fields.sources]=120; const fullCols=exportFields.map(c=>({label:c,width:widths[c]||80,value:r=>exportValue(r,c)})); const fullRows=rows.map(r=>fullCols.map(c=>c.value(r))); const contactCols=['Client','Groupe','Personne cle','Nom contact','Poste occupe','Email','Portable'].map((c,i)=>({label:c,width:[120,85,60,95,95,130,90][i]})); const contactRows=[]; rows.forEach(r=>validContacts(r).forEach(ct=>contactRows.push([r[fields.name],groupName(r),ct.key?'Oui':'Non',ct.name||'',ct.position||'',ct.email||'',ct.mobile||'']))); const machineCols=['Client','Groupe','Désignation','Modèle','N° de série / matricule','Année installation'].map((c,i)=>({label:c,width:[120,85,100,90,90,70][i]})); const machineRows=[]; rows.forEach(r=>validMachines(r).forEach(m=>machineRows.push([r[fields.name],groupName(r),m.commercial||'',m.model||'',m.serial||'',m.year||'']))); const visitCols=['Client','Groupe','Date visite/contact','Note visite'].map((c,i)=>({label:c,width:[120,85,85,260][i]})); const visitRows=[]; rows.forEach(r=>{const visits=validVisits(r); if(visits.length){visits.forEach(v=>visitRows.push([r[fields.name],groupName(r),v.date||'',v.note||'']));} else {const last=latestVisit(r); if(last.date||last.note) visitRows.push([r[fields.name],groupName(r),last.date||'',last.note||'']);}}); const offerCols=['Client','Groupe','Offre en cours','Type offre','Niveau acceptation prevu','Avancement','Etat offre','Alerte relance','Note'].map((c,i)=>({label:c,width:[120,85,65,70,95,80,70,85,170][i]})); const offerRows=[]; rows.forEach(r=>validOffers(r).forEach(o=>offerRows.push([r[fields.name],groupName(r),isActiveOffer(o)?'Oui':'Non',o.type||'',o.acceptance||'',o.progress||'',o.status||'',offerRelanceText(o),o.note||'']))); const sheets=[excelWorksheet('Clients_A4','Clients - impression A4 paysage',printCols,printRows),excelWorksheet('Clients_complets','Donnees clients completes',fullCols,fullRows),excelWorksheet('Contacts','Contacts detailles',contactCols,contactRows),excelWorksheet('Machines','Machines',machineCols,machineRows),excelWorksheet('Visites','Historique visites',visitCols,visitRows),excelWorksheet('Offres','Offres',offerCols,offerRows)]; downloadBlob('\ufeff'+excelWorkbook(sheets),name,'application/vnd.ms-excel;charset=utf-8');}
async function exportBackup(){const allClients=await dm.getAllClients(); const data={app:'MGT SARL - Base Clients Tunisie',version:3,exportedAt:new Date().toISOString(),clients:allClients};  downloadBlob(JSON.stringify(data,null,2),'sauvegarde_base_clients_MGT_'+fileDate()+'.json','application/json;charset=utf-8'); toast('Sauvegarde exportee. Ce fichier JSON sert a transferer les modifications entre PC.');}

async function exportFullBackup(){try{const allClients=await dm.getAllClients(); const data={app:'MGT SARL - Base Clients Tunisie',version:4,exportedAt:new Date().toISOString(),clients:allClients}; downloadBlob(JSON.stringify(data,null,2),'backup_complet_MGT_'+fileDate()+'.json','application/json;charset=utf-8'); toast('Backup complet exporte.');}catch(e){toast('Erreur export complet: '+e.message);}}
function toast(msg){const n=document.getElementById('notice'); if(!n){alert(msg); return;} n.textContent=msg; n.classList.add('show'); clearTimeout(toast.timer); toast.timer=setTimeout(()=>n.classList.remove('show'),3200);}
const baseFilteredForClientRanking=filtered;
function clampNumber(n,min,max){return Math.max(min,Math.min(max,n));}
function clientRankData(c){const machines=validMachines(c).length; const offers=validOffers(c); const activeOffers=offers.filter(isActiveOffer).length; const visits=validVisits(c).length; const contacts=validContacts(c).length; const staff=staffNumber(c[fields.staff]); const base=clampNumber(Number(c[fields.score]||0)*0.38,0,38); const machinePts=clampNumber(machines*7,0,18); const offerPts=clampNumber(activeOffers*7+(weightedPipeline(c)/40000),0,18); const relationPts=clampNumber(visits*2+contacts,0,14); const staffPts=clampNumber(Math.log10(staff+1)*5,0,15); const next=nextAction(c); const actionPts=hasUpcomingAction(c)?5:0; const urgentPts=plannedActions(c).some(a=>actionIsPlanned(a)&&(norm(a.priority).includes('haute')||norm(a.type).includes('sav')||(actionDays(a)!==null&&actionDays(a)<0)))?7:0; const score=Math.round(clampNumber(base+machinePts+offerPts+relationPts+staffPts+actionPts+urgentPts,0,100)); return {score,machines,activeOffers,offers:offers.length,visits,contacts,staff,next};}
function clientRankClass(score){if(score>=78) return 'hot'; if(score>=55) return 'warn'; return 'cold';}
function clientRankHtml(c){const r=clientRankData(c); const title='Machines '+r.machines+' | Offres actives '+r.activeOffers+' | Visites '+r.visits+' | Contacts '+r.contacts+' | Effectif '+(r.staff||0); return '<span class="rankScore '+clientRankClass(r.score)+'" title="'+esc(title)+'">'+r.score+'/100</span><div class="rankFactors">'+esc(title)+'</div>';}
function clientRankSummaryHtml(c){const r=clientRankData(c); const next=r.next?dateFr(actionMainDate(r.next))+' - '+(r.next.type||'action'):'Aucune action'; return '<div class="clientRankStrip"><div class="clientRankTile"><label>Classement terrain</label><strong>'+r.score+'/100</strong></div><div class="clientRankTile"><label>Machines</label><strong>'+r.machines+'</strong></div><div class="clientRankTile"><label>Offres actives</label><strong>'+r.activeOffers+'</strong></div><div class="clientRankTile"><label>Visites / contacts</label><strong>'+r.visits+' / '+r.contacts+'</strong></div><div class="clientRankTile"><label>Prochaine action</label><strong style="font-size:14px">'+esc(next)+'</strong></div></div>';}
filtered=function(){return baseFilteredForClientRanking().slice().sort((a,b)=>clientRankData(b).score-clientRankData(a).score||Number(b[fields.score]||0)-Number(a[fields.score]||0)||String(a[fields.name]).localeCompare(String(b[fields.name]),'fr'));};
function clientDashboardOpen(){const panel=document.getElementById('clientDashboardModal'); return Boolean(panel&&!panel.hidden);}
function decorateClientDashboard(c,contextHtml){const body=document.querySelector('#detail .detailBody'); if(!body) return; if(body.querySelector('.clientRankStrip')) return; body.insertAdjacentHTML('afterbegin',(contextHtml||'')+clientRankSummaryHtml(c));}
function openClientDashboard(c,opts){if(!c) return; opts=opts||{}; const panel=document.getElementById('clientDashboardModal'); const title=document.getElementById('clientDashboardTitle'); if(panel) panel.hidden=false; if(title) title.textContent=c[fields.name]||'Fiche client'; state.selected=c; if(Object.prototype.hasOwnProperty.call(opts,'edit')) state.edit=opts.edit; else state.edit=false; if(!opts.edit) ; clientDashboardContextHtml=opts.contextHtml||''; renderDetail(c);}
function closeClientDashboard(){const panel=document.getElementById('clientDashboardModal'); if(panel) panel.hidden=true; state.selected=null; state.edit=false; ; renderPagedClients();}
function refreshClientDashboard(){const panel=document.getElementById('clientDashboardModal'); if(!panel||panel.hidden) return; if(!state.selected){panel.hidden=true; return;} const fresh=CLIENTS.find(c=>String(c[fields.id])===String(state.selected[fields.id]))||state.selected; state.selected=fresh; const title=document.getElementById('clientDashboardTitle'); if(title) title.textContent=fresh[fields.name]||'Fiche client'; clientDashboardContextHtml=''; renderDetail(fresh);}
openClientById=function(id){const c=CLIENTS.find(x=>String(x[fields.id])===String(id)); if(c) openClientDashboard(c);};
function blankClient(){const id='N'+Date.now(); const c={}; const d=new Date(); const today=String(d.getDate()).padStart(2,'0')+'/'+String(d.getMonth()+1).padStart(2,'0')+'/'+d.getFullYear(); Object.values(fields).forEach(k=>c[k]=''); c[fields.id]=id; c[fields.name]=''; c[fields.clientType]='Non classe'; c[fields.group]=''; c[fields.importance]='D - A completer'; c[fields.priority]='Completer les coordonnees'; c[fields.score]='0'; c[fields.date]=today; c[fields.sources]='Ajout manuel MGT SARL'; c.Contacts=[{name:'',position:'',email:'',mobile:'',key:true}]; c.Machines=[{commercial:'',model:'',serial:'',year:''}]; c.Visites=[]; c.Offres=[]; return c;}
newClient=function(){const c=blankClient(); state.add=true; openClientDashboard(c,{edit:true}); toast('Saisissez les informations puis cliquez sur Sauvegarder.');};
function eventContextHtml(a){return '<div class="smartContext"><strong>Evenement selectionne</strong><div>'+esc(a.type||'action')+' - '+esc(dateFr(actionMainDate(a)))+'</div><div>'+esc(a.objective||'-')+'</div><div class="muted">Derniere visite : '+esc(dateFr((latestVisit(a.client)||{}).date||''))+'</div><div class="muted">Devis en cours : '+validOffers(a.client).filter(isActiveOffer).length+'</div><div class="muted">Opportunite : '+(hasHotProject(a.client)?'oui':'-')+'</div></div>';}
showEventContext=function(a){if(a&&a.client) openClientDashboard(a.client,{contextHtml:eventContextHtml(a),scroll:false});};
function isFieldVisit(a){const t=norm(a.type||''); return t.includes('visite')&&!t.includes('report');}
function calendarSectionHtml(title,list,kind){if(!list.length) return ''; return '<div class="calendarSection '+kind+'"><div class="calendarSectionTitle">'+esc(title)+'<span>'+list.length+'</span></div>'+list.map(actionChip).join('')+'</div>';}
actionChip=function(a){const d=actionDays(a); const cls=actionIsDone(a)?' done':actionIsReported(a)?' reported':(d!==null&&d<0?' overdue':''); const group=isFieldVisit(a)?' terrain':' office'; calendarActionMap[a.eventId]=a; return '<div class="actionChip '+actionTypeClass(a)+group+cls+'" data-event-id="'+esc(a.eventId)+'" data-client-id="'+esc(a.client[fields.id])+'"><strong>'+esc(a.type||'action')+'</strong> - '+esc(a.client[fields.name]||'-')+'<br><span>'+esc(a.objective||a.priority||a.status||'')+'</span></div>';};
renderCalendar=function(){const el=document.getElementById('planningCalendar'); if(!el) return; calendarActionMap={}; const title=document.getElementById('calendarTitle'); const actions=allPlanningActions().filter(a=>matchesPilot(a.client,a)&&parseDateValue(actionMainDate(a))&&!norm(a.status).includes('archive')); let days=[]; if(pilotCalendarMode==='week'){const s=startOfWeek(pilotCalendarDate); days=Array.from({length:7},(_,i)=>addDays(s,i)); if(title) title.textContent='Planning semaine - '+weekdayFr(days[0])+' au '+weekdayFr(days[6]);} else {const first=new Date(pilotCalendarDate.getFullYear(),pilotCalendarDate.getMonth(),1); const s=startOfWeek(first); days=Array.from({length:42},(_,i)=>addDays(s,i)); if(title) title.textContent='Planning mois - '+monthTitle(pilotCalendarDate);} el.innerHTML='<div class="calendarGrid">'+days.map(day=>{const list=actions.filter(a=>sameDay(parseDateValue(actionMainDate(a)),day)).sort((a,b)=>String(a.type).localeCompare(String(b.type),'fr')); const terrain=list.filter(isFieldVisit); const office=list.filter(a=>!isFieldVisit(a)); const out=pilotCalendarMode==='month'&&day.getMonth()!==pilotCalendarDate.getMonth(); return '<div class="calendarDay'+(out?' out':'')+'" data-day="'+dateIso(day)+'"><div class="calendarDayHead">'+weekdayFr(day)+'</div><button class="calendarAddBtn" data-add-date="'+dateIso(day)+'">+ Ajouter</button>'+calendarSectionHtml('Visites terrain',terrain,'terrain')+calendarSectionHtml('Taches bureau / suivi',office,'office')+'</div>';}).join('')+'</div>'; el.querySelectorAll('[data-event-id]').forEach(x=>x.onclick=()=>{const a=calendarActionMap[x.dataset.eventId]; if(a){showEventContext(a); openEventEditor(a);}}); el.querySelectorAll('[data-add-date]').forEach(x=>x.onclick=()=>openEventEditor(null,x.dataset.addDate));};
renderPagedClients=function(){const rows=filtered().filter(segmentMatches); const per=10; const pages=Math.max(1,Math.ceil(rows.length/per)); clientPage=Math.max(1,Math.min(clientPage,pages)); setShownCount(rows.length); document.getElementById('resultNote').textContent=rows.length+' client(s) trouve(s)'; const pn=document.getElementById('pageNote'); if(pn) pn.textContent='Page '+clientPage+' / '+pages; const tb=document.getElementById('tbody'); tb.innerHTML=''; rows.slice((clientPage-1)*per,clientPage*per).forEach(c=>{const tr=document.createElement('tr'); const key=mainContact(c); const group=groupName(c); if(state.selected&&state.selected[fields.id]===c[fields.id]) tr.className='active'; if(c._updated_at) tr.classList.add('changed'); tr.innerHTML='<td><div class="name">'+esc(c[fields.name])+'</div><div class="muted">'+esc(c[fields.activity])+'</div></td><td>'+esc(shortLocation(c))+'</td><td>'+(group?'<button class="groupBtn" data-group="'+esc(group)+'">'+esc(group)+'</button>':'-')+'</td><td><div class="name">'+esc(key.name||'-')+'</div>'+(key.key?'<span class="keyBadge">Personne cle</span>':'')+'<div class="muted">'+esc(key.position||'')+'</div></td><td><div>'+esc(key.mobile||c[fields.phone]||'-')+'</div><div class="muted">'+esc(key.email||c[fields.email]||'')+'</div></td><td>'+typeBadge(c)+'</td><td>'+offerBadge(c)+'</td><td><span class="pill '+clsImp(c[fields.importance])+'">'+esc(c[fields.importance])+'</span></td><td>'+clientRankHtml(c)+'</td>'; const groupBtn=tr.querySelector('[data-group]'); if(groupBtn) groupBtn.onclick=e=>{e.stopPropagation(); state.groupFilter=group; document.getElementById('groupFilter').value=group; clientPage=1; render();}; tr.onclick=()=>{openClientDashboard(c); [...tb.children].forEach(x=>x.classList.remove('active')); tr.classList.add('active');}; tb.appendChild(tr);}); if(!rows.length){state.selected=null; if(!clientDashboardOpen()){const d=document.getElementById('detail'); if(d) d.innerHTML='<div class="empty">Aucun resultat</div>';}}};
render=function(){renderPagedClients(); renderPilotage(); renderOffersModule(); refreshClientDashboard();};
const baseSetupClientDashboard=setup;
setup=function(){baseSetupClientDashboard(); buildAlerts=function(){return [];}; renderAlerts=function(){};};
let annualYear=new Date().getFullYear();
let currentQuickNote=null;
let quickNotePhotoData='',quickNotePhotoName='',quickNoteRemovePhoto=false,eventRemovePhoto=false;
['installation','exposition','projet','maintenance','rapport intervention'].forEach(v=>{if(!actionTypeOptions.includes(v)) actionTypeOptions.push(v); const sel=document.getElementById('eventTypeInput'); if(sel&&![...sel.options].some(o=>o.value===v||o.textContent===v)){const opt=document.createElement('option'); opt.textContent=v; sel.appendChild(opt);}});
function openPanel(id){const el=document.getElementById(id); if(el) el.hidden=false;}
function closePanel(id){const el=document.getElementById(id); if(el) el.hidden=true;}
function previewImageHtml(name,data){return data?'<div><img class="photoThumb" src="'+esc(data)+'" alt="'+esc(name||'photo')+'"><div class="contactMeta">'+esc(name||'photo')+'</div></div>':'';}
// ===== Compression image avant stockage (SYN-3) =====
const IMG_MAX_PX = 1280;      // cote la plus longue
const IMG_QUALITY = 0.72;     // qualite JPEG
const IMG_MAX_SOURCE = 12000000; // 12 Mo en entree : on compresse, on ne refuse plus

function compressImage(file){
  return new Promise((resolve, reject) => {
    if (!file) { reject(new Error('Aucun fichier.')); return; }
    if (!/image\/(jpeg|jpg|png|webp)/i.test(file.type || '')) {
      reject(new Error('Format image accepte : JPG, PNG ou WEBP.')); return;
    }
    if (file.size > IMG_MAX_SOURCE) {
      reject(new Error('Image trop lourde (' + Math.round(file.size/1048576) + ' Mo).')); return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        let w = img.naturalWidth, h = img.naturalHeight;
        const scale = Math.min(1, IMG_MAX_PX / Math.max(w, h));
        w = Math.max(1, Math.round(w * scale));
        h = Math.max(1, Math.round(h * scale));
        const cv = document.createElement('canvas');
        cv.width = w; cv.height = h;
        const cx = cv.getContext('2d');
        cx.fillStyle = '#ffffff';
        cx.fillRect(0, 0, w, h);          // evite le fond noir sur PNG transparent
        cx.drawImage(img, 0, 0, w, h);
        const out = cv.toDataURL('image/jpeg', IMG_QUALITY);
        console.log('IMG_COMPRESS ' + file.name + ' ' +
          Math.round(file.size/1024) + ' Ko -> ' + Math.round(out.length/1024) + ' Ko');
        resolve(out);
      } catch (e) { reject(e); }
      finally { URL.revokeObjectURL(url); }
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Image illisible.')); };
    img.src = url;
  });
}
function readImageFile(file,cb){
  if(!file){ cb('',''); return; }
  compressImage(file)
    .then(dataUrl => cb(dataUrl, file.name))
    .catch(err => { MGT_DLG.informer(err.message || 'Image refusee.'); });
}
function imageRemoveButton(id){return '<button type="button" class="secondary" id="'+id+'">Supprimer photo</button>';}
visitsView=function(c){const list=validVisits(c); if(!list.length) return block('Historique visites','-'); return '<div class="field"><label>Historique visites</label><div class="historyList">'+list.slice().reverse().map(v=>'<div class="visitCard"><div class="visitDate">'+esc(v.date||'Date non renseignee')+'</div><div>'+esc(v.note||'-')+'</div>'+previewImageHtml(v.photoName,v.photoData)+'</div>').join('')+'</div></div>';};
function eventPhotoPreview(a){const data=eventRemovePhoto?'':(a&&a.photoData)||''; const name=(a&&a.photoName)||''; const wrap=document.getElementById('eventPhotoPreview'); if(wrap) wrap.innerHTML=previewImageHtml(name,data)+(data?imageRemoveButton('eventRemovePhotoBtn'):''); const btn=document.getElementById('eventRemovePhotoBtn'); if(btn) btn.onclick=()=>{eventRemovePhoto=true; eventPhotoPreview({});};}
openEventEditor=function(a,date){fillEventClientList(); eventRemovePhoto=false; currentEventEdit=a?{clientId:String(a.client[fields.id]),eventId:a.eventId,eventIndex:a.eventIndex,source:a.source,photoData:a.photoData||'',photoName:a.photoName||''}:null; document.getElementById('eventModalTitle').textContent=a?'Modifier evenement':'Ajouter evenement'; document.getElementById('eventClientInput').value=a?a.client[fields.name]:''; document.getElementById('eventDateInput').value=date||dateToInput(actionMainDate(a||{}))||dateIso(new Date()); document.getElementById('eventStartTimeInput').value=a?String(a.startTime||a.start_time||''):''; document.getElementById('eventEndTimeInput').value=a?String(a.endTime||a.end_time||''):''; fillEventOfferList(a?a.client[fields.name]:'',a&&a.offerId&&!String(a.offerId).startsWith('IDX:')?String(a.offerId):''); document.getElementById('eventTypeInput').value=a?(a.type||'visite'):'visite'; document.getElementById('eventPriorityInput').value=a?(a.priority||'Moyenne'):'Moyenne'; const commercialValue2=a?actionCommercial(a):syncUser(); populateCommercialSelect(commercialValue2); document.getElementById('eventCommercialInput').value=commercialValue2; document.getElementById('eventStatusInput').value=a?(a.status||'En attente'):'En attente'; document.getElementById('eventMotifInput').value=a?(a.motif||''):''; updateMotifVisibility(); document.getElementById('eventNoteInput').value=a?(a.objective||''):''; document.getElementById('eventPhotoInput').value=''; let preview=document.getElementById('eventPhotoPreview'); if(!preview){document.getElementById('eventPhotoInput').insertAdjacentHTML('afterend','<div id="eventPhotoPreview" class="photoPreview"></div>');} eventPhotoPreview(a||{}); document.getElementById('eventDeleteBtn').style.display=a&&a.source==='manuel'?'inline-flex':'none'; document.getElementById('eventModal').hidden=false;};
saveEventWithPhoto=async function(photoData,photoName){const client=clientByInput(document.getElementById('eventClientInput').value); if(!client){MGT_DLG.informer('Choisissez un client pour synchroniser cet evenement.'); return;} const _st=(document.getElementById('eventStartTimeInput')||{}).value||''; const _en=(document.getElementById('eventEndTimeInput')||{}).value||''; if(_st&&_en&&_en<=_st){MGT_DLG.informer('Horaires incohérents : l heure de fin doit être postérieure à l heure de début. Corrigez les horaires avant d enregistrer.'); return;} const oldPhoto=currentEventEdit&&!eventRemovePhoto?{photoName:currentEventEdit.photoName||'',photoData:currentEventEdit.photoData||''}:{photoName:'',photoData:''}; const evt={id:(currentEventEdit&&currentEventEdit.source==='manuel'&&currentEventEdit.eventId&&!String(currentEventEdit.eventId).startsWith('manual-'))?currentEventEdit.eventId:'E'+Date.now(),date:document.getElementById('eventDateInput').value,offerId:((document.getElementById('eventOfferInput')||{}).value)||'',type:document.getElementById('eventTypeInput').value,priority:document.getElementById('eventPriorityInput').value,status:document.getElementById('eventStatusInput').value,commercial:document.getElementById('eventCommercialInput').value,objective:document.getElementById('eventNoteInput').value,motif:document.getElementById('eventMotifInput').value||'',startTime:_st,endTime:_en,photoName:photoName||oldPhoto.photoName||'',photoData:photoData||oldPhoto.photoData||''}; if(currentEventEdit&&currentEventEdit.clientId&&String(client[fields.id])!==String(currentEventEdit.clientId)){const old=CLIENTS.find(c=>String(c[fields.id])===String(currentEventEdit.clientId)); if(old){const p=planningPatchFor(old); const idx=p.list.findIndex(x=>String(x.id||'')===String(currentEventEdit.eventId)); if(idx>=0) p.list.splice(idx,1); }} const p=planningPatchFor(client); let idx=-1; if(currentEventEdit&&currentEventEdit.source==='manuel') idx=p.list.findIndex(x=>String(x.id||'')===String(currentEventEdit.eventId)); if(idx<0&&currentEventEdit&&currentEventEdit.eventIndex!==null&&String(client[fields.id])===String(currentEventEdit.clientId)) idx=currentEventEdit.eventIndex; if(idx>=0) p.list[idx]=Object.assign({},p.list[idx]||{},evt); else p.list.push(evt); if(actionIsDone(evt)&&norm(evt.type).includes('visite')){const visits=validVisits(client).slice(); visits.push({date:dateFr(evt.date),note:evt.objective||'Visite realisee',photoName:evt.photoName,photoData:evt.photoData}); p.patch.Visites=visits; p.patch[fields.lastVisit]=dateFr(evt.date); p.patch[fields.lastVisitNote]=evt.objective||'Visite realisee';} const eventsMeta=[{eventId:String(evt.id),mode:((currentEventEdit&&currentEventEdit.source==='manuel'&&currentEventEdit.eventId&&!String(currentEventEdit.eventId).startsWith('manual-')&&String(client[fields.id])===String(currentEventEdit.clientId))?'edit':'add')}]; await commitPlanning(client,p.patch,p.list,eventsMeta); closeEventEditor();};
saveEventFromModal=function(){const st=document.getElementById('eventStatusInput').value; const motif=(document.getElementById('eventMotifInput').value||'').trim(); if((st==='Reporte'||st==='Archive')&&!motif){MGT_DLG.informer('Merci d indiquer un motif pour un evenement Reporte ou Archive.'); return;} const file=(document.getElementById('eventPhotoInput').files||[])[0]; if(file) readImageFile(file,(data,name)=>saveEventWithPhoto(data,name)); else saveEventWithPhoto('','');};
function weekNumber(d){const x=dateOnly(d); x.setDate(x.getDate()+3-((x.getDay()+6)%7)); const w1=new Date(x.getFullYear(),0,4); return 1+Math.round(((x-w1)/86400000-3+((w1.getDay()+6)%7))/7);}
function weeksInYear(y){return weekNumber(new Date(y,11,28));}
function annualClass(a){const t=norm([a.type,a.objective].join(' ')); if(t.includes('install')) return 'installation'; if(t.includes('expo')||t.includes('salon')||t.includes('texprocess')) return 'exposition'; if(t.includes('projet')) return 'projet'; if(t.includes('maintenance')||t.includes('sav')) return 'maintenance'; return 'visite';}
function annualActions(){return allPlanningActions().filter(a=>parseDateValue(actionMainDate(a))&&parseDateValue(actionMainDate(a)).getFullYear()===annualYear);}
function renderAnnualCalendar(){const modal=document.getElementById('annualCalendarModal'); if(!modal||modal.hidden) return; const weeks=Array.from({length:weeksInYear(annualYear)},(_,i)=>i+1); document.getElementById('annualYearLabel').textContent=String(annualYear); const jump=document.getElementById('annualMonthJump'); if(jump&&jump.options.length<=1){['Janvier','Fevrier','Mars','Avril','Mai','Juin','Juillet','Aout','Septembre','Octobre','Novembre','Decembre'].forEach((m,i)=>{const o=document.createElement('option'); o.value=String(i); o.textContent=m; jump.appendChild(o);});} const actions=annualActions(); let html='<div class="annualPlanner"><div class="annualWeek"></div>'+weeks.map(w=>'<div class="annualWeek">S'+w+'</div>').join(''); for(let m=0;m<12;m++){html+='<div class="annualMonth" id="annualMonth'+m+'">'+new Date(annualYear,m,1).toLocaleDateString('fr-FR',{month:'long'})+'</div>'; weeks.forEach(w=>{const list=actions.filter(a=>{const d=parseDateValue(actionMainDate(a)); return d&&d.getMonth()===m&&weekNumber(d)===w;}); html+='<div class="annualCell '+(list.length?'':'out')+'" data-annual-month="'+m+'" data-annual-week="'+w+'">'+list.slice(0,4).map(a=>{calendarActionMap[a.eventId]=a; const d=parseDateValue(actionMainDate(a)); return '<span class="annualChip '+annualClass(a)+'" data-event-id="'+esc(a.eventId)+'">'+String(d.getDate()).padStart(2,'0')+' '+esc(a.client[fields.name]||'-')+'</span>';}).join('')+(list.length>4?'<div class="muted">+'+(list.length-4)+'</div>':'')+'</div>';});} html+='</div>'; document.getElementById('annualCalendarBody').innerHTML=html; document.querySelectorAll('#annualCalendarBody [data-event-id]').forEach(x=>x.onclick=()=>{const a=calendarActionMap[x.dataset.eventId]; if(a){showEventContext(a); renderAnnualDayDetail(a); openEventEditor(a);}}); document.querySelectorAll('#annualCalendarBody .annualCell').forEach(x=>x.onclick=e=>{if(e.target.dataset.eventId) return; renderAnnualWeekDetail(Number(x.dataset.annualMonth),Number(x.dataset.annualWeek));});}
function renderAnnualWeekDetail(month,week){const list=annualActions().filter(a=>{const d=parseDateValue(actionMainDate(a)); return d&&d.getMonth()===month&&weekNumber(d)===week;}); document.getElementById('annualDayDetail').innerHTML=list.length?list.map(a=>'<div class="annualDetailCard"><strong>'+esc(dateFr(actionMainDate(a)))+' - '+esc(a.type||'action')+'</strong><div>'+esc(a.client[fields.name]||'-')+'</div><div class="muted">'+esc(a.objective||a.priority||'')+'</div></div>').join(''):'<div class="empty">Aucune action pour cette semaine.</div>';}
function renderAnnualDayDetail(a){document.getElementById('annualDayDetail').innerHTML='<div class="annualDetailCard"><strong>'+esc(dateFr(actionMainDate(a)))+' - '+esc(a.type||'action')+'</strong><div>'+esc(a.client[fields.name]||'-')+'</div><div class="muted">'+esc(a.objective||a.priority||'')+'</div></div>';}
function openAnnualCalendar(){calendarActionMap={}; annualYear=pilotCalendarDate.getFullYear(); openPanel('annualCalendarModal'); renderAnnualCalendar();}
function noteEntries(){const rows=[]; CLIENTS.forEach(c=>planningList(c).forEach((a,index)=>{const t=norm(a.type); if(a.source==='note-rapide'||t.includes('note')||t.includes('rappel')) rows.push({client:c,action:a,index:index});})); return rows.sort((a,b)=>(parseDateValue(actionMainDate(b.action))||0)-(parseDateValue(actionMainDate(a.action))||0));}
function resetQuickNoteForm(){currentQuickNote=null; quickNotePhotoData=''; quickNotePhotoName=''; quickNoteRemovePhoto=false; ['quickNoteClientInput','quickNoteTextInput','quickNotePhotoInput'].forEach(id=>{const el=document.getElementById(id); if(el) el.value='';}); document.getElementById('quickNoteTypeInput').value='note'; document.getElementById('quickNotePriorityInput').value='Moyenne'; document.getElementById('quickNoteDateInput').value=dateIso(new Date()); document.getElementById('quickNotePhotoPreview').innerHTML='';}
function renderQuickNotes(){const list=document.getElementById('quickNotesList'); if(!list) return; list.innerHTML=noteEntries().map(x=>'<div class="noteCard"><strong>'+esc(x.client[fields.name]||'-')+' - '+esc(dateFr(actionMainDate(x.action)))+'</strong><div>'+esc(x.action.objective||'-')+'</div>'+previewImageHtml(x.action.photoName,x.action.photoData)+'<div class="taskActions"><button class="secondary" data-edit-note="'+esc(x.client[fields.id])+'|'+x.index+'">Modifier</button></div></div>').join('')||'<div class="empty">Aucune note rapide.</div>'; list.querySelectorAll('[data-edit-note]').forEach(btn=>btn.onclick=()=>editQuickNote(btn.dataset.editNote));}
function openQuickNote(){fillEventClientList(); openPanel('quickNoteModal'); resetQuickNoteForm(); renderQuickNotes();}
function editQuickNote(key){const [id,idx]=String(key).split('|'); const c=CLIENTS.find(x=>String(x[fields.id])===id); const a=c&&planningList(c)[Number(idx)]; if(!c||!a) return; currentQuickNote={clientId:id,index:Number(idx)}; document.getElementById('quickNoteClientInput').value=c[fields.name]; document.getElementById('quickNoteTypeInput').value=a.type||'note'; document.getElementById('quickNoteDateInput').value=dateToInput(actionMainDate(a))||dateIso(new Date()); document.getElementById('quickNotePriorityInput').value=a.priority||'Moyenne'; document.getElementById('quickNoteTextInput').value=a.objective||''; quickNotePhotoData=a.photoData||''; quickNotePhotoName=a.photoName||''; quickNoteRemovePhoto=false; document.getElementById('quickNotePhotoPreview').innerHTML=previewImageHtml(quickNotePhotoName,quickNotePhotoData)+(quickNotePhotoData?imageRemoveButton('quickNoteRemovePhotoBtn'):''); const rm=document.getElementById('quickNoteRemovePhotoBtn'); if(rm) rm.onclick=()=>{quickNotePhotoData=''; quickNotePhotoName=''; quickNoteRemovePhoto=true; document.getElementById('quickNotePhotoPreview').innerHTML='';};}
 async function saveQuickNoteWithPhoto(data,name){const client=clientByInput(document.getElementById('quickNoteClientInput').value); if(!client){MGT_DLG.informer('Choisissez un client.'); return;} const p=planningPatchFor(client); const evt={id:currentQuickNote&&p.list[currentQuickNote.index]?p.list[currentQuickNote.index].id:'N'+Date.now(),date:document.getElementById('quickNoteDateInput').value||dateIso(new Date()),type:document.getElementById('quickNoteTypeInput').value||'note',priority:document.getElementById('quickNotePriorityInput').value||'Moyenne',status:'En attente',commercial:syncUser(),objective:document.getElementById('quickNoteTextInput').value.trim(),source:'note-rapide',photoData:data||quickNotePhotoData||'',photoName:name||quickNotePhotoName||''}; if(!evt.objective){MGT_DLG.informer('Saisissez la note.'); return;} if(currentQuickNote&&String(currentQuickNote.clientId)!==String(client[fields.id])){const old=CLIENTS.find(c=>String(c[fields.id])===String(currentQuickNote.clientId)); if(old){const op=planningPatchFor(old); op.list.splice(currentQuickNote.index,1); } p.list.push(evt);} else if(currentQuickNote){p.list[currentQuickNote.index]=Object.assign({},p.list[currentQuickNote.index]||{},evt);} else p.list.push(evt); const eventsMeta=[{eventId:String(evt.id),mode:((currentQuickNote&&String(currentQuickNote.clientId)===String(client[fields.id]))?'edit':'add')}]; await commitPlanning(client,p.patch,p.list,eventsMeta); resetQuickNoteForm(); renderQuickNotes();}
function saveQuickNote(){const file=(document.getElementById('quickNotePhotoInput').files||[])[0]; if(file) readImageFile(file,saveQuickNoteWithPhoto); else saveQuickNoteWithPhoto('','');}
 async function deleteQuickNote(){if(!currentQuickNote){toast('Choisissez d\'abord une note dans la liste.'); return;} if(!confirm('Supprimer cette note ?')) return; const c=CLIENTS.find(x=>String(x[fields.id])===String(currentQuickNote.clientId)); if(!c) return; const p=planningPatchFor(c); const delId=String((p.list[currentQuickNote.index]&&p.list[currentQuickNote.index].id)||''); p.list.splice(currentQuickNote.index,1); await commitPlanning(c,p.patch,p.list,delId?[{eventId:delId,mode:'del'}]:[]); resetQuickNoteForm(); renderQuickNotes();}
function globalSearchText(value){try{return norm(typeof value==='string'?value:JSON.stringify(value,(k,v)=>{if(['photoData','imageData','base64','_sync','_meta'].includes(k)) return undefined; return v;}));}catch(e){return '';}}
function globalSearchCategory(c,q){const labels=[];const inspect=(v,path)=>{if(v==null)return;if(typeof v==='object'){Object.keys(v).forEach(k=>{if(['photoData','imageData','base64','_sync','_meta'].includes(k))return;inspect(v[k],path.concat(k));});return;}if(norm(String(v)).includes(q)){const k=norm(path.join(' '));let label='Information client';if(/factur|invoice|reglement|paiement|lettrage/.test(k))label='Facture / paiement';else if(/offre|devis|quote/.test(k))label='Devis / offre';else if(/machine|matricule|serial|model/.test(k))label='Machine';else if(/projet|project/.test(k))label='Projet';else if(/sav|intervention|service/.test(k))label='SAV / intervention';else if(/visit|visite|planning|rendez|appointment|action/.test(k))label='Visite / action';else if(/contact|phone|telephone|email|adresse|ville|region/.test(k))label='Coordonnées client';if(!labels.includes(label))labels.push(label);}};inspect(c,[]);return labels.slice(0,3).join(' · ')||'Information CRM';}
// ===== Recherche globale : résultats classés par pertinence =====
// Avant : tout le dossier de chaque client (y compris les NOMS de champs, ex. "Ville", "Zone")
// était cherché comme un seul texte, et les résultats gardaient l'ordre de la liste : "Kade"
// affichait d'abord des clients dont un contact s'appelle "abdelkader" avant la société Kadetex.
// Maintenant : nom de la société d'abord (identique > commence par > un de ses mots commence par
// > contient), puis contacts, puis coordonnées (téléphones comparés chiffres seuls), puis tout
// le reste du dossier (offres, factures, machines, visites…). Plusieurs mots : tous doivent être
// trouvés. Les noms de champs et les pièces jointes ne sont plus cherchés.
const SEARCH_IGNORER=['photoData','imageData','pdfData','base64','_sync','_meta'];
function searchValeurs(c){const out=[];(function parcours(v){if(v==null)return;const t=typeof v;if(t==='string'||t==='number'||t==='boolean'){out.push(String(v));return;}if(Array.isArray(v)){v.forEach(parcours);return;}if(t==='object'){Object.keys(v).forEach(k=>{if(!SEARCH_IGNORER.includes(k))parcours(v[k]);});}})(c);return norm(out.join(' \u0001 '));}
function searchMots(texte){return texte.split(/[^a-z0-9@]+/).filter(Boolean);}
function searchScore(c,mots,opts){const nom=norm(c[fields.name]||'').trim(); const motsNom=searchMots(nom); const key=mainContact(c)||{}; const contacts=norm([key.name,key.position,c[fields.contact]].filter(Boolean).join(' ')); const motsContacts=searchMots(contacts); const coords=norm([key.mobile,key.email,c[fields.phone],c[fields.email],c[fields.city],c[fields.region]].filter(Boolean).join(' ')); const chiffres=coords.replace(/\D/g,''); let total=0,surNom=false,surCoord=false,tout=null;
  for(const m of mots){let s=0; const mc=m.replace(/\D/g,'');
    if(nom===m) s=1000; else if(nom.startsWith(m)) s=900; else if(motsNom.some(w=>w.startsWith(m))) s=800; else if(nom.includes(m)) s=700;
    else if(motsContacts.some(w=>w.startsWith(m))) s=500; else if(contacts.includes(m)) s=450;
    else if(coords.includes(m)||(mc===m&&mc.length>=3&&chiffres.includes(mc))) s=400;
    else if(!(opts&&opts.sansReste)){if(tout===null) tout=searchValeurs(c); if(tout.includes(m)) s=100;}
    if(!s) return {score:0,surNom:false,surCoord:false};
    if(s>=700) surNom=true; if(s===400) surCoord=true; total+=s;}
  return {score:total,surNom,surCoord};}
function searchMatches(qNorm){const q=String(qNorm||'').trim(); if(!q) return []; const mots=q.split(/\s+/).filter(Boolean); const res=[]; for(const c of CLIENTS){const r=searchScore(c,mots); if(r.score>0) res.push({c,score:r.score,surNom:r.surNom,surCoord:r.surCoord});} return res.sort((a,b)=>b.score-a.score||String(a.c[fields.name]||'').localeCompare(String(b.c[fields.name]||''),'fr'));}
function advancedSearchRows(){const q=norm((document.getElementById('globalSearchQuery')||{}).value||'').trim(); if(!q) return []; const mots=q.split(/\s+/).filter(Boolean); const motCat=mots.slice().sort((a,b)=>b.length-a.length)[0]; return searchMatches(q).slice(0,80).map(x=>{const cat=globalSearchCategory(x.c,motCat); const autres=String(cat||'').split(' · ').filter(l=>l&&l!=='Information client'&&l!=='Information CRM'); return {client:x.c,category:x.surNom?['Nom de la société'].concat(autres).slice(0,3).join(' · '):((x.surCoord&&cat==='Information CRM')?'Coordonnées client':cat)};});}
function renderSearchResults(){const box=document.getElementById('searchResults'); const q=norm((document.getElementById('globalSearchQuery')||{}).value||''); if(!q){box.innerHTML='<div class="empty">Saisissez un terme pour rechercher dans l’ensemble du CRM.</div>';return;}const rows=advancedSearchRows(); box.innerHTML=rows.map(x=>{const c=x.client;return '<div class="searchResultCard"><strong>'+esc(c[fields.name]||'Client sans nom')+'</strong><div class="muted">'+esc(x.category)+' · '+esc(shortLocation(c))+' · '+esc(c[fields.phone]||'')+'</div><button class="secondary" data-search-client="'+esc(c[fields.id])+'">Ouvrir le dossier</button></div>';}).join('')||'<div class="empty">Aucun resultat dans les informations disponibles du CRM.</div>'; box.querySelectorAll('[data-search-client]').forEach(btn=>btn.onclick=()=>openClientById(btn.dataset.searchClient));}
function openSearch(){renderSearchResults();}
function isReminderTask(a){return !isFieldVisit(a)&&actionIsPlanned(a)&&!norm(a.status).includes('archive');}
function taskReminderEntries(){return allPlanningActions().filter(isReminderTask).map(a=>({a:a,d:actionDays(a)})).sort((x,y)=>(x.d===null?9999:x.d)-(y.d===null?9999:y.d));}
function renderTaskReminders(){const list=document.getElementById('taskReminderList'); if(!list) return; const pr=document.getElementById('taskPriorityFilter').value, user=document.getElementById('taskUserFilter').value, df=document.getElementById('taskDateFilter').value; let rows=taskReminderEntries(); if(pr) rows=rows.filter(x=>norm(x.a.priority).includes(norm(pr))); if(user) rows=rows.filter(x=>actionCommercial(x.a)===user); if(df==='late') rows=rows.filter(x=>x.d!==null&&x.d<0); if(df==='soon') rows=rows.filter(x=>x.d!==null&&x.d>=0&&x.d<=7); if(df==='none') rows=rows.filter(x=>x.d===null); rows.forEach(x=>{calendarActionMap[x.a.eventId]=x.a;}); mgtRemplirProgressif(list,rows,x=>{const a=x.a, late=x.d!==null&&x.d<0, soon=x.d!==null&&x.d>=0&&x.d<=7; return '<div class="taskCard '+(late?'late':soon?'soon':'')+'"><strong>'+esc(a.type||'tache')+' - '+esc(a.client[fields.name]||'-')+'</strong><div>'+esc([dateFr(actionMainDate(a)),a.priority,actionCommercial(a)].filter(x=>x&&String(x).trim()).join(' · '))+'</div><div class="muted">'+esc(a.objective||'')+'</div>'+previewImageHtml(a.photoName,a.photoData)+'<div class="taskActions"><button class="secondary" data-task-report="'+esc(a.eventId)+'">Reporter</button><button data-task-done="'+esc(a.eventId)+'">Terminer</button></div></div>';},root=>{root.querySelectorAll('[data-task-report]').forEach(btn=>btn.onclick=()=>updateReminderTask(btn.dataset.taskReport,'report')); root.querySelectorAll('[data-task-done]').forEach(btn=>btn.onclick=()=>updateReminderTask(btn.dataset.taskDone,'done'));},'<div class="empty">Aucune tache a relancer.</div>');}
function openTaskReminders(){calendarActionMap={}; const users=uniq(taskReminderEntries().map(x=>actionCommercial(x.a))); const sel=document.getElementById('taskUserFilter'); const cur=sel.value; sel.innerHTML='<option value="">Tous les responsables</option>'+users.map(u=>'<option value="'+esc(u)+'">'+esc(u)+'</option>').join(''); sel.value=users.includes(cur)?cur:''; renderTaskReminders();}
 async function updateReminderTask(eventId,mode){const a=calendarActionMap[eventId]; if(!a) return; const c=a.client; const p=planningPatchFor(c); let idx=p.list.findIndex(x=>String(x.id||'')===String(a.eventId)); const evt={id:idx>=0?(p.list[idx].id||a.eventId):'T'+Date.now(),date:mode==='report'?dateToInput(addDays(new Date(),7)):actionMainDate(a),type:a.type||'tache administrative',priority:a.priority||'Moyenne',status:mode==='done'?'Termine':'En attente',commercial:actionCommercial(a),objective:a.objective||'',photoName:a.photoName||'',photoData:a.photoData||'',source:'manuel'}; if(idx>=0) p.list[idx]=Object.assign({},p.list[idx],evt); else p.list.push(evt); const eventsMeta=[{eventId:String(evt.id),mode:(idx>=0?'edit':'add')}]; await commitPlanning(c,p.patch,p.list,eventsMeta); renderTaskReminders();}
renderOffersModule=function(){const panel=document.getElementById('offerDashboardModal'); if(!panel||panel.hidden) return; refreshOfferFilters(); const body=document.getElementById('offersDashboardBody'); if(!body) return; let rows=offerEntries(); const q=norm(offerFilterVal('offerSearchFilter')), c=offerFilterVal('offerClientFilter'), t=offerFilterVal('offerTypeFilter'), s=offerFilterVal('offerStatusFilter'), sort=offerFilterVal('offerSort'); if(q) rows=rows.filter(x=>norm([x.client[fields.name],offerTypeLabel(x.offer),offerBusinessStatus(x.offer),x.offer.note,x.offer.progress].join(' ')).includes(q)); if(c) rows=rows.filter(x=>x.client[fields.name]===c); if(t) rows=rows.filter(x=>norm(offerTypeLabel(x.offer))===norm(t)); if(s) rows=rows.filter(x=>norm(offerBusinessStatus(x.offer))===norm(s)); rows.sort((a,b)=>{if(sort==='date-asc') return (parseDateValue(quoteSentDate(a.offer))||0)-(parseDateValue(quoteSentDate(b.offer))||0); if(sort==='amount-desc') return quoteAmount(b.offer)-quoteAmount(a.offer); return (parseDateValue(quoteSentDate(b.offer))||0)-(parseDateValue(quoteSentDate(a.offer))||0);}); body.innerHTML=rows.length?rows.map(x=>{const st=offerBusinessStatus(x.offer); const cls=st==='Confirme'?'ok':st==='Negociation'?'nego':st==='Relance'?'relance':''; const pdf=x.offer.pdfData?'<a class="pdfLink" download="'+esc(x.offer.pdfName||'devis.pdf')+'" href="'+esc(x.offer.pdfData)+'">Voir PDF</a>':'-'; return '<tr><td><button class="dashClientBtn" data-client-id="'+esc(x.client[fields.id])+'">'+esc(x.client[fields.name]||'-')+'</button></td><td>'+esc(offerTypeLabel(x.offer))+'</td><td>'+esc(money(quoteAmount(x.offer)))+'</td><td>'+esc(dateFr(quoteSentDate(x.offer)))+'</td><td><span class="offerStatus '+cls+'">'+esc(st)+'</span></td><td>'+pdf+'</td><td><button class="secondary offreEditDashBtn" data-offre-edit="'+esc(x.client[fields.id])+'|'+x.index+'" title="Modifier l\'offre" aria-label="Modifier l\'offre"><span aria-hidden="true" class="offreEditDashIcon">✎</span><span class="offreEditDashLabel">Modifier</span></button><button class="pdfBtn" data-offer-pdf="'+esc(x.client[fields.id])+'|'+x.index+'">Importer PDF</button></td></tr>';}).join(''):'<tr><td colspan="7" class="empty">Aucune offre trouvee</td></tr>'; body.querySelectorAll('[data-client-id]').forEach(btn=>btn.onclick=()=>openClientById(btn.dataset.clientId)); body.querySelectorAll('[data-offer-pdf]').forEach(btn=>btn.onclick=()=>importOfferPdf(btn.dataset.offerPdf)); body.querySelectorAll('[data-offre-edit]').forEach(btn=>{const parts=String(btn.dataset.offreEdit).split('|'); btn.onclick=()=>openOffreEdit(parts[0],Number(parts[1]));});};
const baseRenderAllModules=render;
render=function(){baseRenderAllModules(); renderAnnualCalendar(); renderTaskReminders(); if(!document.getElementById('quickNoteModal').hidden) renderQuickNotes();};
const baseSetupModules=setup;
setup=function(){baseSetupModules(); const map={mainImportBtn:()=>document.getElementById('backupFile').click(),mainExportBtn:exportBackup,backupFullBtn2:exportFullBackup,openSearchBtn:()=>openModule('global-search'),openClientListBtn:()=>openModule('clients'),openQuickNoteBtn:openQuickNote,openTaskReminderBtn:()=>openModule('tasks'),mainImportLocalBtn:()=>importFromLocalDeviceOnce(),annualCalendarBtn:openAnnualCalendar,annualCloseBtn:()=>closePanel('annualCalendarModal'),quickNoteCloseBtn:()=>closePanel('quickNoteModal'),closeClientDashboardBtn:closeClientDashboard,closeClientDashboardBtn2:closeClientDashboard,clientListAddBtn:newClient,annualDayTasksCloseBtn:()=>closePanel('annualDayTasksModal'),annualPrevBtn:()=>{annualYear--; renderAnnualCalendar();},annualNextBtn:()=>{annualYear++; renderAnnualCalendar();},quickNoteSaveBtn:saveQuickNote,quickNoteNewBtn:resetQuickNoteForm,quickNoteDeleteBtn:deleteQuickNote,searchApplyBtn:renderSearchResults,searchResetBtn:()=>{const q=document.getElementById('globalSearchQuery');if(q)q.value='';renderSearchResults();},dashboardDetailBackBtn:()=>openModule('dashboard')}; Object.keys(map).forEach(id=>{const el=document.getElementById(id); if(el) el.onclick=map[id];}); const gq=document.getElementById('globalSearchQuery');if(gq)gq.addEventListener('keydown',e=>{if(e.key==='Enter')renderSearchResults();}); const hq=document.getElementById('headerGlobalSearchInput');const launchHeaderSearch=()=>{const value=(hq&&hq.value||'').trim();if(!value){if(hq)hq.focus();return;}const target=document.getElementById('globalSearchQuery');if(target)target.value=value;openModule('global-search');renderSearchResults();const targetInput=document.getElementById('globalSearchQuery');if(targetInput)targetInput.focus({preventScroll:true});};const hbtn=document.getElementById('headerGlobalSearchBtn');if(hbtn)hbtn.addEventListener('click',launchHeaderSearch);if(hq)hq.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();launchHeaderSearch();}}); const qp=document.getElementById('quickNotePhotoInput'); if(qp) qp.onchange=()=>{const f=qp.files&&qp.files[0]; if(f) readImageFile(f,(data,name)=>{quickNotePhotoData=data; quickNotePhotoName=name; document.getElementById('quickNotePhotoPreview').innerHTML=previewImageHtml(name,data)+imageRemoveButton('quickNoteRemovePhotoBtn'); document.getElementById('quickNoteRemovePhotoBtn').onclick=()=>{quickNotePhotoData=''; quickNotePhotoName=''; qp.value=''; document.getElementById('quickNotePhotoPreview').innerHTML='';};});}; ['taskPriorityFilter','taskUserFilter','taskDateFilter'].forEach(id=>{const el=document.getElementById(id); if(el) el.onchange=renderTaskReminders;}); ['offerSearchFilter','offerClientFilter','offerTypeFilter','offerStatusFilter','offerSort'].forEach(id=>{const el=document.getElementById(id); if(el) el.oninput=renderOffersModule;}); const jump=document.getElementById('annualMonthJump'); if(jump) jump.onchange=()=>{const target=document.getElementById('annualMonth'+jump.value); if(target) target.scrollIntoView({behavior:'smooth',block:'center',inline:'start'});};};
function actionStableKey(text){let h=0; const s=String(text||''); for(let i=0;i<s.length;i++){h=((h<<5)-h+s.charCodeAt(i))|0;} return Math.abs(h).toString(36);}
function suppressedActionIds(c){return Array.isArray(c.SuppressedActions)?c.SuppressedActions.map(String):[];}
async function addSuppressedAction(c,eventId){if(!c||!eventId) return; const p=planningPatchFor(c); const ids=Array.from(new Set((Array.isArray(p.patch.SuppressedActions)?p.patch.SuppressedActions:suppressedActionIds(c)).map(String).concat(String(eventId)))); p.patch.SuppressedActions=ids;  await dm.updateClient(c[fields.id],{SuppressedActions:ids}); ; await rebuildClientCache();}
autoVisitAction=function(c){const last=latestVisit(c); if(!last.date) return null; const freq=visitFrequencyDays(c); if(!freq) return null; const base=parseDateValue(last.date); if(!base) return null; const due=addDays(base,freq); return {client:c,date:dateToInput(due),relanceDate:'',type:'visite',priority:autoPriorityFromImportance(c),status:'En attente',objective:'Visite periodique automatique tous les '+freq+' jours',commercial:syncUser(),source:'auto-visite'};};
generatedActions=function(c){return [nextActionObject(c),autoVisitAction(c)].filter(Boolean).concat(quoteAutoActions(c));};
allPlanningActions=function(){var now=Date.now();var snap=CLIENTS.length+':'+(window._historyCache||[]).length; if(_apaCache&&_apaCache._snap===snap&&(now-_apaCacheTs)<500){return _apaCache._data;}var out=[];var hc=window._historyCache||[];for(var ci=0;ci<CLIENTS.length;ci++){var c=CLIENTS[ci];var nid=String(c[fields.id]);var blocked=new Set(Array.isArray(c.SuppressedActions)?c.SuppressedActions.map(String):[]);var usedIds=new Set();var list=planningList(c);for(var i=0;i<list.length;i++){var a=list[i];if(!a||!((a.date||"").trim()||(a.relanceDate||"").trim()||(a.type||"").trim()||(a.objective||"").trim()||(a.status||"").trim()||(a.commercial||"").trim()))continue;var eid=a.id||("manual-"+nid+"-"+__mgtAlea().toString(36).slice(2,8));if(usedIds.has(eid))continue;usedIds.add(eid);out.push({client:c,clientId:nid,source:a.source||"manuel",eventIndex:null,eventId:eid,type:a.type||"visite",date:a.date||"",relanceDate:a.relanceDate||"",priority:a.priority||"",status:a.status||"",objective:a.objective||"",commercial:a.commercial||syncUser(),startTime:a.startTime||a.start_time||"",endTime:a.endTime||a.end_time||"",_from:"planning"});}for(var hi=0;hi<hc.length;hi++){var h=hc[hi];if(h.entity_type!=="CLIENT"||String(h.entity_id)!==nid)continue;var eid=h.id;if(usedIds.has(eid))continue;usedIds.add(eid);out.push({client:c,clientId:nid,source:h.source||"manuel",eventIndex:null,eventId:eid,date:h.event_date||"",relanceDate:h.due_date||"",priority:h.priority||"",status:h.status||"",objective:h.subject||"",commercial:h.assigned_to_user_id||syncUser(),type:h.event_type||"AUTRE",_from:"history"});}var gen=generatedActions(c);for(var i=0;i<gen.length;i++){var a=gen[i];if(!a||(a.eventId&&usedIds.has(a.eventId)))continue;if(a.eventId)usedIds.add(a.eventId);out.push({client:c,clientId:nid,source:"auto",eventIndex:null,eventId:a.eventId||("auto-"+nid+"-"+i),type:a.type||"",date:a.date||"",relanceDate:a.relanceDate||"",priority:a.priority||"",status:a.status||"",objective:a.objective||"",commercial:a.commercial||syncUser(),_from:"generated"});}}var result=out.filter(function(x){return!blocked.has(String(x.eventId));}); _apaCache={_snap:snap,_data:result}; _apaCacheTs=now; return result;};plannedActions=function(c){return allPlanningActions().filter(a=>String(a.client[fields.id])===String(c[fields.id])&&actionIsPlanned(a)&&parseDateValue(actionMainDate(a)));};
function clientListVal(id){const el=document.getElementById(id); return el?el.value:'';}
function fillClientSelect(id,values,label){const el=document.getElementById(id); if(!el) return; const current=el.value; const opts=uniq(values.map(v=>String(v||'').trim()).filter(Boolean)); el.innerHTML='<option value="">'+label+'</option>'+opts.map(v=>'<option value="'+esc(v)+'">'+esc(v)+'</option>').join(''); el.value=opts.includes(current)?current:'';}
function clientListCommercials(c){const vals=[]; validPlanning(c).forEach(a=>vals.push(actionCommercial(a))); const next=nextActionField(c); if(next.responsible) vals.push(next.responsible); return uniq(vals.map(v=>String(v||'').trim()).filter(Boolean));}
function clientStatusData(c){const urgent=allPlanningActions().some(a=>String(a.client[fields.id])===String(c[fields.id])&&actionIsPlanned(a)&&(norm(a.priority).includes('haute')||norm(a.type).includes('sav')||(actionDays(a)!==null&&actionDays(a)<0))); const days=daysSinceLatestVisit(c); const statusText=norm(c[fields.status]||''); if(urgent) return {key:'urgent',label:'Urgent'}; if(statusText.includes('inact')||((days===null||days>120)&&!hasActiveOffer(c)&&!hasUpcomingAction(c))) return {key:'inactive',label:'Inactif'}; return {key:'active',label:'Actif'};}
function clientLastVisitLabel(c){const last=latestVisit(c); return last.date?dateFr(last.date):'-';}
function clientNextVisit(c){return allPlanningActions().filter(a=>String(a.client[fields.id])===String(c[fields.id])&&isFieldVisit(a)&&actionIsPlanned(a)&&parseDateValue(actionMainDate(a))&&actionDays(a)!==null&&actionDays(a)>=0).sort((a,b)=>parseDateValue(actionMainDate(a))-parseDateValue(actionMainDate(b)))[0]||null;}
function clientVisitFilterMatch(c,mode){const has=Boolean(latestVisit(c).date); if(mode==='visited') return has; if(mode==='notVisited') return !has; return true;}
function clientLastVisitRangeMatch(c,mode){const days=daysSinceLatestVisit(c); if(!mode) return true; if(mode==='never') return days===null; if(mode==='30') return days!==null&&days<=30; if(mode==='90') return days!==null&&days>30&&days<=90; if(mode==='old') return days!==null&&days>90; return true;}
function refreshClientListFilterOptions(){fillClientSelect('clientListRegionFilter',CLIENTS.flatMap(c=>splitVals(c[fields.region])),'Toutes regions'); fillClientSelect('clientListCityFilter',CLIENTS.flatMap(c=>splitVals(c[fields.city])),'Toutes villes'); fillClientSelect('clientListCommercialFilter',CLIENTS.flatMap(clientListCommercials),'Tous commerciaux'); fillClientSelect('clientListGroupFilter',CLIENTS.map(groupName),'Tous groupes');}
// Recherche de la liste clients : nom, contact, téléphone (chiffres seuls), e-mail, ville, région ;
// plusieurs mots possibles ; résultats classés par pertinence (nom d'abord), puis par priorité.
function clientListRows(){const q=norm(clientListVal('clientListSearch')).trim(); const mots=q?q.split(/\s+/).filter(Boolean):[]; const pertinence=new Map(); const activity=clientListVal('clientListActivityFilter'), visit=clientListVal('clientListVisitFilter'), region=clientListVal('clientListRegionFilter'), city=clientListVal('clientListCityFilter'), commercial=clientListVal('clientListCommercialFilter'), group=clientListVal('clientListGroupFilter'), last=clientListVal('clientListLastVisitFilter'); return CLIENTS.slice().filter(c=>{if(mots.length){const r=searchScore(c,mots,{sansReste:true}); if(!r.score) return false; pertinence.set(c,r.score);} const status=clientStatusData(c); if(activity==='active'&&status.key==='inactive') return false; if(activity==='inactive'&&status.key!=='inactive') return false; if(!clientVisitFilterMatch(c,visit)) return false; if(region&&!splitVals(c[fields.region]).includes(region)) return false; if(city&&!splitVals(c[fields.city]).includes(city)) return false; if(commercial&&!clientListCommercials(c).includes(commercial)) return false; if(group&&groupName(c)!==group) return false; if(!clientLastVisitRangeMatch(c,last)) return false; return true;}).sort((a,b)=>(pertinence.get(b)||0)-(pertinence.get(a)||0)||clientRankData(b).score-clientRankData(a).score||String(a[fields.name]).localeCompare(String(b[fields.name]),'fr'));}
function resetClientListFilters(){['clientListSearch','clientListActivityFilter','clientListVisitFilter','clientListRegionFilter','clientListCityFilter','clientListCommercialFilter','clientListGroupFilter','clientListLastVisitFilter'].forEach(id=>{const el=document.getElementById(id); if(el) el.value='';}); clientPage=1; render();}
renderPagedClients=function(){refreshClientListFilterOptions(); const rows=clientListRows(); const per=10; const pages=Math.max(1,Math.ceil(rows.length/per)); clientPage=Math.max(1,Math.min(clientPage,pages)); setShownCount(rows.length); const result=document.getElementById('resultNote'); if(result) result.textContent=rows.length+' client(s) trouve(s)'; const pn=document.getElementById('pageNote'); if(pn) pn.textContent='Page '+clientPage+' / '+pages; const tb=document.getElementById('tbody'); if(!tb) return; tb.innerHTML=''; rows.slice((clientPage-1)*per,clientPage*per).forEach(c=>{const tr=document.createElement('tr'); const key=mainContact(c); const next=clientNextVisit(c); const status=clientStatusData(c); const phone=key.mobile||c[fields.phone]||'-'; tr.innerHTML='<td><div class="name">'+esc(c[fields.name]||'-')+'</div><div class="muted">'+esc(c[fields.activity]||'')+'</div></td><td>'+esc(shortLocation(c))+'</td><td><div class="name">'+esc(key.name||'-')+'</div><div class="muted">'+esc(key.position||key.email||'')+'</div></td><td>'+esc(phone)+'</td><td>'+esc(clientLastVisitLabel(c))+'</td><td>'+(next?'<div class="name">'+esc(dateFr(actionMainDate(next)))+'</div><div class="muted">'+esc(next.objective||next.type||'visite')+'</div>':'-')+'</td><td><span class="clientStatusPill '+esc(status.key)+'">'+esc(status.label)+'</span><div>'+clientRankHtml(c)+'</div></td><td><div class="rowActions"><button class="secondary" data-open-client="'+esc(c[fields.id])+'">Ouvrir</button><button data-edit-client="'+esc(c[fields.id])+'">Modifier</button></div></td>'; if(state.selected&&String(state.selected[fields.id])===String(c[fields.id])) tr.className='active'; if(c._updated_at) tr.classList.add('changed'); tr.onclick=()=>openClientDashboard(c); tb.appendChild(tr);}); if(!rows.length) tb.innerHTML='<tr><td colspan="8" class="empty">Aucun client trouve.</td></tr>'; tb.querySelectorAll('[data-open-client]').forEach(btn=>btn.onclick=e=>{e.stopPropagation(); openClientById(btn.dataset.openClient);}); tb.querySelectorAll('[data-edit-client]').forEach(btn=>btn.onclick=e=>{e.stopPropagation(); const c=CLIENTS.find(x=>String(x[fields.id])===String(btn.dataset.editClient)); if(c) openClientDashboard(c,{edit:true});});};
let calendarContextEvent=null;
function hideCalendarContext(){const menu=document.getElementById('calendarContextMenu'); if(menu) menu.hidden=true; calendarContextEvent=null;}
function showCalendarContext(a,x,y){calendarContextEvent=a; const menu=document.getElementById('calendarContextMenu'); if(!menu) return; menu.style.left=Math.min(x,window.innerWidth-180)+'px'; menu.style.top=Math.min(y,window.innerHeight-90)+'px'; menu.hidden=false;}
async function deleteCalendarAction(a,skipConfirm){if(!a||!a.client) return; if(!skipConfirm&&!confirm('Supprimer cet evenement du calendrier ?')) return; const c=CLIENTS.find(x=>String(x[fields.id])===String(a.client[fields.id])); if(!c) return; if(a.source==='manuel'){const p=planningPatchFor(c); let idx=p.list.findIndex(x=>String(x.id||'')===String(a.eventId)); if(idx<0&&a.eventIndex!==null&&a.eventIndex!==undefined) idx=Number(a.eventIndex); const delId=idx>=0?String((p.list[idx]&&p.list[idx].id)||a.eventId||''):String(a.eventId||''); if(idx>=0) p.list.splice(idx,1); await commitPlanning(c,p.patch,p.list,delId?[{eventId:delId,mode:'del'}]:[]);} else {await addSuppressedAction(c,a.eventId); render(); toast('Evenement automatique retire du calendrier.');} hideCalendarContext();}
function openTaskDetail(a){if(!a) return; const c=a.client; const statusCls=a.status&&norm(a.status).includes('termine')?'done':(actionDays(a)!==null&&actionDays(a)<0?'late':''); document.getElementById('taskDetailBody').innerHTML='<div style="display:grid;gap:8px"><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><strong style="font-size:18px">'+esc(c[fields.name])+'</strong><span class="pill '+actionTypeClass(a)+'">'+esc(a.type||'-')+'</span><span class="pill '+statusCls+'">'+esc(a.status||'En attente')+'</span></div><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;background:var(--soft);border-radius:8px;padding:10px"><div><label style="font-size:11px;font-weight:800;text-transform:uppercase;color:var(--muted)">Date</label><div>'+esc(dateFr(actionMainDate(a)))+'</div></div><div><label style="font-size:11px;font-weight:800;text-transform:uppercase;color:var(--muted)">Priorite</label><div>'+esc(a.priority||'Moyenne')+'</div></div><div><label style="font-size:11px;font-weight:800;text-transform:uppercase;color:var(--muted)">Responsable</label><div>'+esc(actionCommercial(a))+'</div></div><div><label style="font-size:11px;font-weight:800;text-transform:uppercase;color:var(--muted)">Ville</label><div>'+esc(cityLabel(c))+'</div></div>'+(phase6ActionTime(a)?'<div><label style="font-size:11px;font-weight:800;text-transform:uppercase;color:var(--muted)">Horaire</label><div>'+esc(phase6ActionTime(a))+'</div></div>':'')+'</div>'+(a.objective?'<div class="taskObjectifBox"><label class="taskObjectifLabel">Note / Objectif</label><div>'+esc(a.objective)+'</div></div>':'')+'</div>'; document.getElementById('taskDetailEditBtn').onclick=()=>{document.getElementById('taskDetailModal').hidden=true; showEventContext(a); openEventEditor(a);}; document.getElementById('taskDetailDeleteBtn').onclick=async()=>{if(confirm('Supprimer cette action ?')){document.getElementById('taskDetailModal').hidden=true; await deleteCalendarAction(a,true);}}; document.getElementById('taskDetailDoneBtn').onclick=()=>{document.getElementById('taskDetailModal').hidden=true; const evt=Object.assign({},a,{status:'Termine'}); updateReminderTask(a.eventId,'done');}; document.getElementById('taskDetailCloseBtn').onclick=()=>document.getElementById('taskDetailModal').hidden=true; document.getElementById('taskDetailModal').hidden=false;}
function bindCalendarChip(el){el.onclick=()=>{const a=calendarActionMap[el.dataset.eventId]; if(a) openTaskDetail(a);}; el.oncontextmenu=e=>{e.preventDefault(); e.stopPropagation(); const a=calendarActionMap[el.dataset.eventId]; if(a) showCalendarContext(a,e.clientX,e.clientY);}; el.ondblclick=async()=>{const a=calendarActionMap[el.dataset.eventId]; if(a&&confirm('Supprimer cette action du calendrier ?')) await deleteCalendarAction(a,true);};}
renderCalendar=function(){
  const el=document.getElementById('planningCalendar');
  if(!el) return;
  calendarActionMap={};
  const title=document.getElementById('calendarTitle');
  const actions=allPlanningActions().filter(a=>matchesPilot(a.client,a)&&parseDateValue(actionMainDate(a))&&!norm(a.status).includes('archive'));

  if(pilotCalendarMode==='month'){
    const year=pilotCalendarDate.getFullYear();
    const month=pilotCalendarDate.getMonth();
    if(title) title.textContent='Planning mois - '+monthTitle(pilotCalendarDate);
    let html='<div class="monthlyCalendarWrap"><section class="miniMonth monthlyFullCalendar">';
    html+='<div class="miniMonthHead"><strong>'+esc(new Date(year,month,1).toLocaleDateString('fr-FR',{month:'long'}))+'</strong><span>'+year+'</span></div>';
    html+='<div class="miniCalendarGrid"><div class="miniDow">S</div>'+['L','M','M','J','V','S','D'].map(d=>'<div class="miniDow">'+d+'</div>').join('');
    annualMonthWeeks(year,month).forEach(week=>{
      html+='<button type="button" class="miniWeekNum" data-calendar-week="'+weekNumber(week[0])+'">S'+weekNumber(week[0])+'</button>';
      week.forEach(day=>{
        const iso=dateIso(day);
        const list=actions.filter(a=>sameDay(parseDateValue(actionMainDate(a)),day)).sort((a,b)=>String(a.type).localeCompare(String(b.type),'fr'));
        list.forEach(a=>{calendarActionMap[a.eventId]=a;});
        const hol=holidayForDate(iso);
        const today=sameDay(day,new Date());
        html+='<button type="button" class="miniDay '+(day.getMonth()!==month?'out ':'')+(hol.length?'holiday ':'')+(today?'today ':'')+'" data-calendar-date="'+iso+'">';
        html+='<span class="miniDayNum">'+day.getDate()+'</span>';
        html+='<span class="miniDots">'+hol.slice(0,1).map(()=>'<i class="miniDot holiday"></i>').join('')+list.slice(0,4).map(a=>'<i class="miniDot '+annualClass(a)+'"></i>').join('')+'</span>';
        html+=(list.length>4?'<span class="miniMore">+'+(list.length-4)+'</span>':'');
        html+='</button>';
      });
    });
    html+='</div></section></div>';
    el.innerHTML=html;
    el.querySelectorAll('[data-calendar-date]').forEach(btn=>btn.onclick=()=>renderAnnualDateDetail(btn.dataset.calendarDate));
    el.querySelectorAll('[data-calendar-week]').forEach(btn=>btn.onclick=e=>{e.stopPropagation();renderAnnualWeekDetail(month,Number(btn.dataset.calendarWeek));});
    return;
  }

  const s=startOfWeek(pilotCalendarDate);
  const days=Array.from({length:7},(_,i)=>addDays(s,i));
  if(title) title.textContent='Planning semaine - '+weekdayFr(days[0])+' au '+weekdayFr(days[6]);
  el.innerHTML='<div class="calendarGrid">'+days.map(day=>{
    const list=actions.filter(a=>sameDay(parseDateValue(actionMainDate(a)),day)).sort((a,b)=>String(a.type).localeCompare(String(b.type),'fr'));
    return '<div class="calendarDay" data-day="'+dateIso(day)+'"><div class="calendarDayHead">'+weekdayFr(day)+'</div><button class="calendarAddBtn" data-add-date="'+dateIso(day)+'">+ Ajouter</button>'+list.map(actionChip).join('')+'</div>';
  }).join('')+'</div>';
  el.querySelectorAll('[data-event-id]').forEach(bindCalendarChip);
  el.querySelectorAll('[data-add-date]').forEach(x=>x.onclick=()=>openEventEditor(null,x.dataset.addDate));
};
function annualHolidays(year){return [{date:year+'-01-01',label:'Nouvel an'},{date:year+'-03-20',label:'Independance'},{date:year+'-04-09',label:'Martyrs'},{date:year+'-05-01',label:'Fete du travail'},{date:year+'-07-25',label:'Republique'},{date:year+'-08-13',label:'Fete de la femme'},{date:year+'-10-15',label:'Evacuation'},{date:year+'-12-17',label:'Revolution'}];}
function holidayForDate(iso){return annualHolidays(annualYear).filter(h=>h.date===iso);}
annualClass=function(a){const t=norm([a.type,a.objective].join(' ')); if(t.includes('conge')||t.includes('vacance')) return 'conge'; if(t.includes('sav')||t.includes('maintenance')||t.includes('intervention')) return 'sav'; if(t.includes('expo')||t.includes('salon')||t.includes('installation')||t.includes('projet')||t.includes('echeance')) return 'special'; return 'visite';};
annualActions=function(){return allPlanningActions().filter(a=>parseDateValue(actionMainDate(a))&&parseDateValue(actionMainDate(a)).getFullYear()===annualYear);};
function annualMonthWeeks(year,month){const first=new Date(year,month,1), last=new Date(year,month+1,0); let cur=startOfWeek(first), end=addDays(startOfWeek(last),6); const rows=[]; while(cur<=end){const week=[]; for(let i=0;i<7;i++) week.push(addDays(cur,i)); rows.push(week); cur=addDays(cur,7);} return rows;}
function annualDayActions(iso){return annualActions().filter(a=>dateToInput(actionMainDate(a))===iso).sort((a,b)=>String(a.type).localeCompare(String(b.type),'fr'));}
function annualMonthHtml(month){const name=new Date(annualYear,month,1).toLocaleDateString('fr-FR',{month:'long'}); let html='<section class="miniMonth" id="annualMonth'+month+'"><div class="miniMonthHead"><strong>'+esc(name)+'</strong><span>'+annualYear+'</span></div><div class="miniCalendarGrid"><div class="miniDow">S</div>'+['L','M','M','J','V','S','D'].map(d=>'<div class="miniDow">'+d+'</div>').join(''); annualMonthWeeks(annualYear,month).forEach(week=>{html+='<button type="button" class="miniWeekNum" data-annual-month="'+month+'" data-annual-week="'+weekNumber(week[0])+'">S'+weekNumber(week[0])+'</button>'; week.forEach(day=>{const iso=dateIso(day), acts=annualDayActions(iso), hol=holidayForDate(iso), today=sameDay(day,new Date()); html+='<button type="button" class="miniDay '+(day.getMonth()!==month?'out ':'')+(hol.length?'holiday ':'')+(today?'today ':'')+'" data-annual-date="'+iso+'"><span class="miniDayNum">'+day.getDate()+'</span><span class="miniDots">'+hol.slice(0,1).map(()=>'<i class="miniDot holiday"></i>').join('')+acts.slice(0,4).map(a=>'<i class="miniDot '+annualClass(a)+'"></i>').join('')+'</span>'+(acts.length>4?'<span class="miniMore">+'+(acts.length-4)+'</span>':'')+'</button>';});}); return html+'</div></section>';}
function annualEventCard(a){calendarActionMap[a.eventId]=a; return '<div class="annualDetailCard"><strong>'+esc(dateFr(actionMainDate(a)))+' - '+esc(a.type||'action')+'</strong><div>'+esc(a.client[fields.name]||'-')+'</div><div class="muted">'+esc(a.objective||a.priority||'')+'</div><div class="taskActions"><button class="secondary" data-annual-edit="'+esc(a.eventId)+'">Modifier</button><button class="danger" data-annual-delete="'+esc(a.eventId)+'">Supprimer</button></div></div>';}
function bindAnnualDetailActions(){document.querySelectorAll('[data-annual-edit]').forEach(btn=>btn.onclick=()=>{const a=calendarActionMap[btn.dataset.annualEdit]; if(a) openEventEditor(a);}); document.querySelectorAll('[data-annual-delete]').forEach(btn=>btn.onclick=async()=>{const a=calendarActionMap[btn.dataset.annualDelete]; if(a) await deleteCalendarAction(a,false);});}
function renderAnnualDateDetail(iso){const modal=document.getElementById('annualDayTasksModal'); const body=document.getElementById('annualDayTasksBody'); const title=document.getElementById('annualDayTasksTitle'); if(!modal||!body) return; const acts=annualDayActions(iso); const hol=holidayForDate(iso); if(title) title.textContent='TÃches du '+(dateFr(iso)||iso); const holidayHtml=hol.map(h=>'<div class="annualDetailCard"><strong>Jour ferie</strong><div>'+esc(h.label)+'</div></div>').join(''); body.innerHTML='<div class="annualDetailCard" style="margin-bottom:10px;background:var(--soft);border:1px solid var(--line);border-radius:8px;padding:10px"><strong style="font-size:16px">'+esc(dateFr(iso))+'</strong><div class="muted">'+acts.length+' action(s)</div></div>'+holidayHtml+(acts.length?acts.map(annualEventCard).join(''):'<div class="empty">Aucune action pour cette date.</div>'); modal.hidden=false; bindAnnualDetailActions();}
renderAnnualWeekDetail=function(month,week){const list=annualActions().filter(a=>{const d=parseDateValue(actionMainDate(a)); return d&&d.getMonth()===month&&weekNumber(d)===week;}); const box=document.getElementById('annualDayDetail'); if(!box) return; box.innerHTML=list.length?list.map(annualEventCard).join(''):'<div class="empty">Aucune action pour cette semaine.</div>'; bindAnnualDetailActions();};
renderAnnualDayDetail=function(a){const d=dateToInput(actionMainDate(a)); if(d) renderAnnualDateDetail(d);};
renderAnnualCalendar=function(){const modal=document.getElementById('annualCalendarModal'); if(!modal||modal.hidden) return; const label=document.getElementById('annualYearLabel'); if(label) label.textContent='Année '+annualYear; const jump=document.getElementById('annualMonthJump'); if(jump&&jump.options.length<=1){['Janvier','Fevrier','Mars','Avril','Mai','Juin','Juillet','Aout','Septembre','Octobre','Novembre','Decembre'].forEach((m,i)=>{const o=document.createElement('option'); o.value=String(i); o.textContent=m; jump.appendChild(o);});} calendarActionMap={}; const body=document.getElementById('annualCalendarBody'); if(!body) return; body.innerHTML='<div class="annualMiniHeader"><div class="annualLegend"><span><i class="annualDot visite"></i>Visites</span><span><i class="annualDot sav"></i>SAV</span><span><i class="annualDot conge"></i>Conges</span><span><i class="annualDot special"></i>Evenements</span><span><i class="annualDot holiday"></i>Jours feries</span></div><div class="muted">'+annualActions().length+' action(s) cette année</div></div><div class="annualMiniGrid">'+Array.from({length:12},(_,m)=>annualMonthHtml(m)).join('')+'</div>'; body.querySelectorAll('[data-annual-date]').forEach(btn=>btn.onclick=()=>renderAnnualDateDetail(btn.dataset.annualDate)); body.querySelectorAll('[data-annual-week]').forEach(btn=>btn.onclick=e=>{e.stopPropagation(); renderAnnualWeekDetail(Number(btn.dataset.annualMonth),Number(btn.dataset.annualWeek));});};
openAnnualCalendar=function(){calendarActionMap={}; annualYear=pilotCalendarDate.getFullYear(); openPanel('annualCalendarModal'); renderAnnualCalendar();};
const baseSetupClientGridFinal=setup;
setup=function(){baseSetupClientGridFinal(); ['clientListSearch','clientListActivityFilter','clientListVisitFilter','clientListRegionFilter','clientListCityFilter','clientListCommercialFilter','clientListGroupFilter','clientListLastVisitFilter'].forEach(id=>{const el=document.getElementById(id); if(el){const fn=()=>{clientPage=1; renderPagedClients();}; el.addEventListener('input',fn); el.addEventListener('change',fn);}}); const reset=document.getElementById('resetBtn'); if(reset) reset.onclick=resetClientListFilters; const edit=document.getElementById('calendarCtxEdit'); if(edit) edit.onclick=()=>{const a=calendarContextEvent; hideCalendarContext(); if(a){showEventContext(a); openEventEditor(a);}}; const del=document.getElementById('calendarCtxDelete'); if(del) del.onclick=()=>deleteCalendarAction(calendarContextEvent,false); document.addEventListener('click',e=>{const menu=document.getElementById('calendarContextMenu'); if(menu&&!menu.hidden&&!menu.contains(e.target)) hideCalendarContext();}); const current=document.getElementById('annualCurrentBtn'); if(current) current.onclick=()=>{annualYear=new Date().getFullYear(); renderAnnualCalendar();}; const jump=document.getElementById('annualMonthJump'); if(jump) jump.onchange=()=>{const target=document.getElementById('annualMonth'+jump.value); if(target) target.scrollIntoView({behavior:'smooth',block:'center'});};      document.getElementById('diagCloseBtn').onclick=closeDiagnostic; document.getElementById('diagRefreshBtn').onclick=()=>{const grid=document.getElementById('diagGrid'); const logBody=document.getElementById('diagLogBody'); if(grid&&logBody) renderDiagnostic(grid,logBody);}; document.getElementById('diagViewTrashBtn').onclick=openTrash; document.getElementById('diagPermanentDeleteBtn').onclick=()=>{if(!confirm('Vider la corbeille ?\n\nTous les clients dans la corbeille seront supprimes definitivement.')) return; const items=softDeletedClients(); items.forEach(c=>permanentDelete(c[fields.id])); rebuildClientCache().then(()=>{refreshFilters(); updateStats(); render();}); toast('Corbeille videe.'); closeDiagnostic();}; document.getElementById('trashCloseBtn').onclick=()=>{const m=document.getElementById('trashModal'); if(m) m.hidden=true;}; CalendrierPreview.init();};
const CalendrierPreview={isFullscreen:false,init(){const $=id=>document.getElementById(id);$('calPreviewBtn').onclick=()=>this.open();$('calPrintBtn').onclick=()=>{this.open();setTimeout(()=>this.print(),200);};$('calPdfBtn').onclick=()=>{this.open();setTimeout(()=>this.exportPdf(),200);};$('calClosePr').onclick=()=>this.close();$('calFullscreenPr').onclick=()=>this.toggleFullscreen();$('calPrevPr').onclick=()=>this.navigate(-1);$('calNextPr').onclick=()=>this.navigate(1);$('calModePr').onchange=function(){pilotCalendarMode=this.value;renderPilotage();CalendrierPreview.open();};$('calPrintPr').onclick=()=>this.print();$('calPdfPr').onclick=()=>this.exportPdf();const om=document.getElementById('calPreviewModal');if(om)om.onclick=function(e){if(e.target===this)CalendrierPreview.close();};},open(){const m=document.getElementById('calPreviewModal');if(!m)return;m.removeAttribute('hidden');this.render();},close(){const m=document.getElementById('calPreviewModal');if(m)m.setAttribute('hidden','');if(this.isFullscreen){this.isFullscreen=false;this.updateFullscreenUI();}},toggleFullscreen(){this.isFullscreen=!this.isFullscreen;this.updateFullscreenUI();},updateFullscreenUI(){const box=document.getElementById('calPreviewBox');const btn=document.getElementById('calFullscreenPr');if(this.isFullscreen){box.style.width='100vw';box.style.maxHeight='100vh';box.style.borderRadius='0';btn.textContent='Reduire';}else{box.style.width='';box.style.maxHeight='';box.style.borderRadius='';btn.textContent='Plein ecran';}},navigate(dir){pilotCalendarDate=addDays(pilotCalendarDate,pilotCalendarMode==='week'?dir*7:dir*32);renderPilotage();this.render();},render(){const src=document.getElementById('planningCalendar'),tgt=document.getElementById('calPreviewBody');if(!src||!tgt)return;tgt.innerHTML=src.innerHTML;const dg=document.getElementById('calDiagPr');if(dg){const all=allPlanningActions().filter(a=>matchesPilot(a.client,a)&&parseDateValue(actionMainDate(a)));dg.textContent='Actions affichees : '+all.length+' | Mode : '+pilotCalendarMode;}},print(){const body=document.getElementById('calPreviewBody');if(!body||!body.innerHTML.trim()){MGT_DLG.informer('Aucune action a imprimer');return;}const pa=document.getElementById('calPrintArea');pa.innerHTML=body.innerHTML;window.print();},exportPdf(){const body=document.getElementById('calPreviewBody');if(!body||!body.innerHTML.trim()){MGT_DLG.informer('Aucune action a exporter');return;}const pa=document.getElementById('calPrintArea');pa.innerHTML=body.innerHTML;window.print();}};
/* ===== V4.2.2 - Etape 2 : moteur de navigation modulaire ===== */
var CURRENT_MODULE='dashboard';
function openCommunicationHub(){
  const host=document.getElementById('detail');
  if(!host) return;
  host.innerHTML='<section class="mgtCommunicationHub"><div class="mgtCommIntro"><div><h2>Communication</h2><p>Accédez directement aux visites, rendez-vous et tâches & rappels.</p></div></div><div class="mgtCommGrid">'
    +'<button type="button" class="mgtCommCard" data-comm-module="visits"><span class="mgtCommIcon">'+(document.querySelector('.sidebar [data-module="visits"] .navIcon')?.innerHTML||'')+'</span><strong>Visites</strong><small>Suivi des visites clients</small></button>'
    +'<button type="button" class="mgtCommCard" data-comm-module="appointments"><span class="mgtCommIcon">'+(document.querySelector('.sidebar [data-module="appointments"] .navIcon')?.innerHTML||'')+'</span><strong>Rendez-vous</strong><small>Planning des rendez-vous</small></button>'
    +'<button type="button" class="mgtCommCard" data-comm-module="tasks"><span class="mgtCommIcon">'+(document.querySelector('.sidebar [data-module="tasks"] .navIcon')?.innerHTML||'')+'</span><strong>Tâches & Rappels</strong><small>Actions et rappels à suivre</small></button>'
    +'</div></section>';
  host.style.display='block';
  host.querySelectorAll('[data-comm-module]').forEach(function(btn){btn.addEventListener('click',function(){openModule(btn.getAttribute('data-comm-module'));});});
}
const MODULES={
  dashboard:{id:'dashboard',label:'Dashboard',crumbs:['Dashboard'],main:true,view:'dashboard',menu:'dashboard'},
  'global-search':{id:'global-search',label:'Recherche globale',crumbs:['Recherche globale'],open:openSearch,view:'global-search'},
  clients:{id:'clients',label:'Clients',crumbs:['Clients'],view:'clients',open:function(){renderPagedClients();}},
  machines:{id:'machines',label:'Parc machines',crumbs:['Parc machines'],view:'machines'},
  calendar:{id:'calendar',label:'Calendrier',crumbs:['Calendrier'],view:'calendar'},
  planning:{id:'planning',label:'Planning / Agenda',crumbs:['Calendrier','Planning / Agenda'],view:'calendar'},
  annual:{id:'annual',label:'Calendrier annuel',crumbs:['Calendrier','Calendrier annuel'],open:openAnnualCalendar},
  visits:{id:'visits',label:'Visites',crumbs:['Commercial','Visites'],placeholder:'Visites'},
  appointments:{id:'appointments',label:'Rendez-vous',crumbs:['Commercial','Rendez-vous'],placeholder:'Rendez-vous'},
  sav:{id:'sav',label:'SAV / Interventions',crumbs:['SAV / Interventions'],placeholder:'SAV / Interventions'},
  tasks:{id:'tasks',label:'Tâches & Rappels',crumbs:['Tâches & Rappels'],open:openTaskReminders,view:'tasks'},
  communication:{id:'communication',label:'Communication',crumbs:['Communication'],view:'communication',open:openCommunicationHub},
  commercial:{id:'commercial',label:'Commercial',crumbs:['Commercial'],open:function(){const p=document.getElementById('offerDashboardModal'); if(p){p.hidden=false; renderOffersModule();}}},
  stock:{id:'stock',label:'Listing',crumbs:['Listing'],placeholder:'Listing'},
  settings:{id:'settings',label:'Paramètres',crumbs:['Paramètres'],view:'settings',open:function(){
    const bar=document.querySelector('.commandBar');
    const barHost=document.getElementById('settingsCommandHost');
    if(bar&&barHost&&!barHost.contains(bar)) barHost.appendChild(bar);
    if(bar) bar.style.display='flex';
  }}
};
const MODULE_PARENT={'planning':'calendar','annual':'calendar','visits':'communication','appointments':'communication','tasks':'communication'};
function closeAllViews(){document.querySelectorAll('.eventModal').forEach(function(m){if(!m.hidden) m.hidden=true;});}
function setActiveMenu(menuId){const top=MODULE_PARENT[menuId]||menuId; document.querySelectorAll('.navItem').forEach(function(el){el.classList.toggle('active',el.getAttribute('data-module')===top);}); document.querySelectorAll('.navSubItem').forEach(function(el){el.classList.toggle('active',el.getAttribute('data-module')===menuId);});}
function setBreadcrumb(crumbs){const t=document.querySelector('.appBarTitle'),c=document.querySelector('.appBarCrumb'); if(t) t.textContent=crumbs[crumbs.length-1]; if(c) c.textContent='Accueil / '+crumbs.join(' / ');}
function setModuleTitle(label){const n=document.getElementById('moduleTitleName'); if(n) n.textContent=label||'';}
function placeholderGlyph(key){const map={dashboard:'◧',sav:'◔',stock:'▣',documents:'▤',reports:'▥',settings:'◧',visits:'▷',appointments:'◫',calendar:'▦'}; return map[key]||'◧';}
function openPlaceholder(m){const modal=document.getElementById('placeholderModal'); if(!modal) return; const t=document.getElementById('placeholderTitle'),g=document.getElementById('placeholderGlyph'); if(t) t.textContent=m.label; if(g) g.textContent=placeholderGlyph(m.menu||m.id); modal.hidden=false;}
function setContentView(view){const dash=document.querySelector('.pilotagePanel'); const cal=document.getElementById('calendarModule'); const cm=document.getElementById('clientModule'); const mm=document.getElementById('machineModule'); const gs=document.getElementById('globalSearchModule'); const ts=document.getElementById('taskModule'); const bill=document.getElementById('billingModule'); const settings=document.getElementById('settingsModule'); const offres=document.getElementById('offresModule'); const cb=document.querySelector('.commandBar'); const sp=document.querySelector('.syncPanel'); if(dash) dash.style.display=(view==='dashboard')?'':'none'; if(cal) cal.hidden=(view!=='calendar'); if(cm) cm.hidden=(view!=='clients'); if(mm) mm.hidden=(view!=='machines'); if(gs) gs.hidden=(view!=='global-search'); if(ts) ts.hidden=(view!=='tasks'); if(bill) bill.hidden=(view!=='billing'); const detail=document.getElementById('dashboardDetailModule'); if(detail) detail.hidden=(view!=='dashboard-detail'); if(settings) settings.hidden=(view!=='settings'); if(offres) offres.hidden=(view!=='offres'); if(cb) cb.style.display=(view==='settings')?'flex':'none'; if(sp) sp.style.display='none'; const pm=document.getElementById('placeholderModal'); if(pm) pm.hidden=true; window.scrollTo({top:0,behavior:'smooth'});}
function openModule(id){const m=MODULES[id]||MODULES.dashboard; closeAllViews(); CURRENT_MODULE=m.id; if(m.open){try{m.open();}catch(e){console.warn('[NAV] openModule('+id+')',e);}} else if(m.id==='dashboard'&&typeof renderDashboard==='function'){try{renderDashboard();}catch(e){console.warn('[NAV] renderDashboard',e);}} else if(m.placeholder){openPlaceholder(m);} if(m.view){setContentView(m.view);} else if(m.main){const a=m.anchor?document.getElementById(m.anchor):null; if(a){setTimeout(function(){a.scrollIntoView({behavior:'smooth',block:'center'});},40);} else {window.scrollTo({top:0,behavior:'smooth'});}} setActiveMenu(m.menu||m.id); setBreadcrumb(m.crumbs); setModuleTitle(m.label); if(window.innerWidth<=900){const cb=document.getElementById("sidebarCollapse"); if(cb) cb.checked=false;} return m;}
// Bloc « DATABASE » du menu : état réel (données via GTM Groupe) et compte connecté. Avant, il
// affichait toutes les 30 s « Déconnecté » (ancienne connexion séparée) et remplaçait le nom du
// compte dans l'en-tête par « Compte connecté ».
function updateSidebarDbStatus(){const box=document.querySelector('.dbStatus'); if(!box) return; const dot=box.querySelector('.dbDot'),text=box.querySelector('.dbText'),acc=box.querySelector('.dbAccount'); const nom=syncUser(); box.setAttribute('data-db-state','connected'); if(dot) dot.className='dbDot green'; if(text) text.textContent='GTM Groupe'; if(acc){acc.style.display='block'; acc.textContent=nom;} const topAcc=document.getElementById('v448TopAccountName'); if(topAcc) topAcc.textContent=nom;}
function setupNavigation(){document.querySelectorAll('[data-module]').forEach(function(btn){btn.addEventListener('click',function(){openModule(btn.getAttribute('data-module'));});}); var sb=document.getElementById('v448SettingsBtn'); if(sb) sb.addEventListener('click',function(){openModule('settings');}); setActiveMenu(CURRENT_MODULE); setBreadcrumb(MODULES[CURRENT_MODULE].crumbs); updateSidebarDbStatus(); setInterval(updateSidebarDbStatus,30000);}
const baseSetupNav=setup;
setup=function(){baseSetupNav(); setupNavigation();};
if(window.innerWidth<=900){const cb=document.getElementById("sidebarCollapse"); if(cb) cb.checked=false;}
/* =========================================================================
   MODULE PROJET (V4.3.5) — offres > 20 000 EUR HTVA, cycle de vie 0-200%.
   - Donnees stockees sur le client : c.Projets = [{ id, origine:'auto'|'manuel',
     offreId (index dans c.Offres), nom, montantHT, avancement (0-200), statut,
     phase, data {btn consommateurs}, audit: [ {ts,user,avant,apres,champ} ] }]
   - "auto" : cree automatiquement des offres > 20k EUR HTVA (regle d'eligibilite).
   - Liaisons visuelles : icones Machines / Client / Chaudronnerie.
   - Audit obligatoire : AVANT modification -> modification -> APRES modification.
   ========================================================================= */

/* ---- utils projet ---- */
const PROJET_THRESHOLD = 20000;
function projetList(c){ return Array.isArray(c.Projets)?c.Projets:[]; }
function projetOffreIndex(p){ return (p&&p.offreId!==undefined&&p.offreId!==null&&p.offreId!=='')?Number(p.offreId):-1; }
function projetOffre(c,p){
  if(!p) return null;
  const offres=offerList(c);
  const ref=(p.offerRef&&String(p.offerRef).trim())?String(p.offerRef).trim():'';
  if(ref){ const o=offres.find(x=>x&&String(x.offerId||'').trim()===ref); if(o) return o; }
  const v=p.offreId;
  if(v!==undefined&&v!==null&&v!==''){
    const s=String(v).trim();
    if(/^\d+$/.test(s)){ const idx=Number(s); if(idx>=0&&offres[idx]) return offres[idx]; }
    else { const o=offres.find(x=>x&&String(x.offerId||'').trim()===s); if(o) return o; }
  }
  return null;
}
function projetNom(c,p){ if(p&&p.nom&&String(p.nom).trim()) return p.nom; const o=projetOffre(c,p); if(o) return (c[fields.name]||'Client')+' - '+(offerTypeLabel(o)||'Offre'); return (c[fields.name]||'Client'); }
function projetMontantHT(c,p){ if(p&&p.montantHT!==undefined&&p.montantHT!==null&&p.montantHT!=='') return Number(p.montantHT)||0; const o=projetOffre(c,p); return o?quoteAmount(o):0; }
function projetAvP(p){ const v=Number(p.avancement); return Number.isFinite(v)?v:0; }
function projetPhase(p){ const a=projetAvP(p); return a>=200?'fini':(a>=100?'apres':'avant'); }
function projetAuto(p){ return !p||p.origine==='auto'; }
function isEligibleOffer(o){ return quoteAmount(o)>PROJET_THRESHOLD; }
function projetMarque(c,p){ const o=projetOffre(c,p); return (o&&o.marque&&String(o.marque).trim())?String(o.marque).trim():'-'; }

/* ---- regle d'eligibilite : offres > 20k EUR HTVA ---- */
function projetEntries(){
  const rows=[];
  CLIENTS.forEach(c=>{
    const offres=offerList(c);
    // notices d'offres deja couvertes par un projet manuel
    const covered=new Set(projetList(c).map(x=>projetOffreIndex(x)));
    const coveredIds=new Set(projetList(c).map(x=>x.offerRef||'').filter(Boolean).map(String));
    // 1) offres eligibles -> projets auto (hors offre deja couverte)
    offres.forEach((o,idx)=>{
      if(isEligibleOffer(o)&&!covered.has(idx)&&!(o.offerId&&coveredIds.has(String(o.offerId)))){
        rows.push({client:c, projet:{
          id:'P-A'+c[fields.id]+'-'+idx,
          origine:'auto',
          offreId:idx,
          offerRef:(o&&o.offerId)?String(o.offerId):'',
          nom:(c[fields.name]||'Client')+' - '+(offerTypeLabel(o)||'Offre'),
          montantHT:quoteAmount(o),
          avancement:autoAvancement(o),
          statut:autoStatut(o),
          phase:autoPhase(o),
          data:{}
        }});
      }
    });
    // 2) projets manuels
    projetList(c).forEach(p=>rows.push({client:c,projet:p}));
  });
  return rows;
}
function autoAvancement(o){
  const bs=offerBusinessStatus(o);
  if(quoteIsWon(o)||bs==='Confirme') return 200;
  if(bs==='Negociation') return 60;
  if(isActiveOffer(o)) return 30;
  return 10;
}
function autoStatut(o){
  if(quoteIsWon(o)) return 'Confirme';
  if(quoteIsLost(o)) return 'Perdu';
  if(!isActiveOffer(o)) return 'Archive';
  return 'En cours';
}
function autoPhase(o){ return (autoStatut(o)==='Confirme')?'apres':(autoStatut(o)==='Perdu'||autoStatut(o)==='Archive')?'fini':'avant'; }

/* ---- etapes du cycle de vie 0-200% ---- */
const PROJET_ETAPES_AVANT=[
  {seuil:0,  label:'Premier contact'},
  {seuil:10, label:'Presentation'},
  {seuil:30, label:'Visite'},
  {seuil:50, label:'Tests'},
  {seuil:70, label:'Negociation'},
  {seuil:90, label:'Preparation de l offre'}
];
const PROJET_ETAPES_APRES=[
  {seuil:100,label:'Validation de l offre + facturation + validation des machines'},
  {seuil:130,label:'Planning de livraison'},
  {seuil:150,label:'Reception'},
  {seuil:170,label:'Installation'},
  {seuil:200,label:'Formation - projet termine'}
];

/* ---- filtres de la vue projet ---- */
const projetUIState={q:'',origine:'',phase:''};
function projetMatchesRow(r){
  const c=r.client,p=r.projet;
  const nq=norm(projetUIState.q);
  const hay=norm([c[fields.name],projetNom(c,p),(p.data?p.data.note:''),p.nom].join(' '));
  if(nq&&!hay.includes(nq)) return false;
  if(projetUIState.origine==='auto'&&!projetAuto(p)) return false;
  if(projetUIState.origine==='manuel'&&projetAuto(p)) return false;
  if(projetUIState.phase&&projetUIState.phase!==projetPhase(p)) return false;
  return true;
}

/* ---- stats du module ---- */
function projetStats(rrows){
  const total=rrows.length;
  const avant=rrows.filter(r=>projetPhase(r.projet)==='avant').length;
  const apres=rrows.filter(r=>projetPhase(r.projet)==='apres').length;
  const fini=rrows.filter(r=>projetPhase(r.projet)==='fini').length;
  const montant=rrows.reduce((s,r)=>s+projetMontantHT(r.client,r.projet),0);
  return {total,avant,apres,fini,montant};
}

/* ---- rendu : stats ---- */
function projetStatsHtml(rrows){
  const s=projetStats(rrows.length?rrows:projetEntries().filter(projetMatchesRow));
  return '<div class="projetStatTile"><label>Projets</label><strong>'+s.total+'</strong></div>'
    +'<div class="projetStatTile"><label>Avant validation</label><strong>'+s.avant+'</strong></div>'
    +'<div class="projetStatTile"><label>Apres validation</label><strong>'+s.apres+'</strong></div>'
    +'<div class="projetStatTile"><label>Termines</label><strong>'+s.fini+'</strong></div>'
    +'<div class="projetStatTile"><label>Valeur HTVA</label><strong>'+esc(money(s.montant))+'</strong></div>';
}

/* ---- rendu : barre d'avancement 0-200% ---- */
function projetBar(p){
  const a=clampNumber(projetAvP(p),0,200);
  return '<div class="projetProgressTrack"><div class="projetProgressFill" style="width:'+(a/2)+'%"></div><div class="projetProgressMark" style="left:50%"></div></div>'
    +'<div class="projetProgressLabel"><span>0%</span><span>100% validation</span><span>200% termine</span></div>'
    +'<div class="projetProgressVal">Avancement : '+a+'%'+(a>=200?' <span class="projetPill fini">Terminé</span>':a>=100?' <span class="projetPill apres">Apres validation</span>':' <span class="projetPill avant">Avant validation</span>')+'</div>';
}

/* ---- rendu : icones d'acces Machines / Client / Chaudronnerie ---- */
function projetLinkBar(c,p){
  const id=esc(c[fields.id]), rid=esc(projetNom(c,p).replace(/[^A-Za-z0-9]/g,'')).slice(0,20);
  return '<div class="projetCardLinks">'
    +'<button class="projetLinkBtn" data-projet-client="'+id+'" title="Ouvrir la fiche client">Client</button>'
    +'<button class="projetLinkBtn" data-projet-machines="'+id+'" title="Voir les machines du client">Machines</button>'
    +'<button class="projetLinkBtn chaud" data-projet-chaudronnerie="'+id+'" title="Ouvrir l offre de chaudronnerie liee">Chaudronnerie</button>'
    +'</div>';
}

/* ---- rendu : carte projet ---- */
function projetCard(r){
  const c=r.client,p=r.projet;
  const id=esc(c[fields.id]);
  const phase=projetPhase(p);
  return '<div class="projetCard">'
    +'<div class="projetCardHead">'
    +  '<div><div class="projetCardTitle">'+esc(projetNom(c,p))+'</div><div class="projetCardClient">'+(projetAuto(p)?'Eligible (offre > 20 000 EUR HTVA)':'Projet manuel')+'</div></div>'
    +  '<div class="projetCardBadges">'
    +    '<span class="projetPill '+phase+'">'+({avant:'Avant validation',apres:'Apres validation',fini:'Termine'})[phase]+' '+projetAvP(p)+'%</span>'
    +    '<span class="projetPill '+(projetAuto(p)?'auto':'manuel')+'">'+(projetAuto(p)?'Auto':'Manuel')+'</span>'
    +    '<span class="projetPill">'+esc(money(projetMontantHT(c,p)))+'</span>'
    +    '<span class="projetPill marque">Marque : '+esc(projetMarque(c,p))+'</span>'
    +  '</div>'
    +'</div>'
    +projetBar(p)
    +'<div class="projetCardFoot">'
    +  projetLinkBar(c,p)
    +  '<button data-projet-open="'+id+'" data-projet-id="'+esc(p.id)+'">Ouvrir / Modifier</button>'
    +'</div>'
    +'</div>';
}

/* ---- rendu : tableau de bord (intègre au Dashboard) ---- */
function projetDashboardCardHtml(rrows){
  rrows=rrows.slice().sort((a,b)=>projetMontantHT(b.client,b.projet)-projetMontantHT(a.client,a.projet));
  const s=projetStats(rrows);
  if(!s.total) return '<div class="dashEmpty">Aucun projet prioritaire ne correspond aux filtres actifs.</div>';
  return '<div class="projectDashSummary"><strong>'+s.total+'</strong><span>projets actifs</span><i></i><span>Valeur totale : <b>'+esc(money(s.montant))+'</b></span></div>'
    +'<div class="projectDashGrid">'
    +rrows.slice(0,6).map(r=>{
        const c=r.client,p=r.projet,a=clampNumber(projetAvP(p),0,200),phase=projetPhase(p);
        const next=allPlanningActions().filter(x=>String(x.client[fields.id])===String(c[fields.id])&&actionIsPlanned(x)&&parseDateValue(actionMainDate(x))&&parseDateValue(actionMainDate(x))>=new Date(new Date().setHours(0,0,0,0))).sort((x,y)=>parseDateValue(actionMainDate(x))-parseDateValue(actionMainDate(y)))[0];
        const nextText=next?(String(next.type||'Action')+' · '+dateFr(actionMainDate(next))):'Aucune action planifiée';
        const phaseText=phase==='fini'?'Terminé':phase==='apres'?'Après validation':'Avant validation';
        return '<article class="projectDashCard">'
          +'<div class="projectDashTop"><span class="projectDashClient">'+esc(c[fields.name]||'Client')+'</span><span class="projectDashPhase '+(phase==='fini'?'is-done':phase==='apres'?'is-validated':'')+'">'+esc(phaseText)+'</span></div>'
          +'<button class="projectDashName" data-projet-open="'+esc(c[fields.id])+'" data-projet-id="'+esc(p.id)+'">'+esc(projetNom(c,p))+'</button>'
          +'<div class="projectDashBrand">'+esc(projetMarque(c,p)||'Projet')+'</div>'
          +'<div class="projectDashPercent"><strong>'+a+'%</strong><span>'+esc(money(projetMontantHT(c,p)))+' HTVA</span></div>'
          +'<div class="projectDashTrack"><span style="width:'+(a/2)+'%"></span><i></i></div>'
          +'<div class="projectDashScale"><span>0%</span><span>100% validation</span><span>200%</span></div>'
          +'<div class="projectDashNext"><span class="projectDashCalendar">▣</span><span><small>Prochaine action</small><b>'+esc(nextText)+'</b></span></div>'
        +'</article>';
      }).join('')+'</div>'
    +(rrows.length>6?'<div class="projectDashMore">'+(rrows.length-6)+' autre(s) projet(s) — consulter le module Projets pour la liste complète.</div>':'');
}
/* ---- vue principale du module ---- */
function renderProjetsModule(){
  // hook dans setContentView : voir en bas (MODULES['projetos'])
  const el=document.getElementById('projetList'); if(!el) return;
  const totalEl=document.getElementById('projetCount'); if(totalEl) totalEl.textContent=projetEntries().length;
  const rows=projetEntries().filter(projetMatchesRow).sort((a,b)=>projetMontantHT(b.client,b.projet)-projetMontantHT(a.client,a.projet));
  const statsEl=document.getElementById('projetStats'); if(statsEl) statsEl.innerHTML=projetStatsHtml(rows);
  el.innerHTML=rows.map(projetCard).join('');
  bindProjetList();
}
function bindProjetList(){
  document.querySelectorAll('#projetList [data-projet-open]').forEach(btn=>{
    btn.onclick=()=>openProjetById(btn.getAttribute('data-projet-id'));
  });
  document.querySelectorAll('#projetList [data-projet-client]').forEach(btn=>{
    btn.onclick=()=>{const c=CLIENTS.find(x=>String(x[fields.id])===btn.getAttribute('data-projet-client')); if(c) openClientDashboard(c);};
  });
  document.querySelectorAll('#projetList [data-projet-machines]').forEach(btn=>{
    btn.onclick=()=>{const c=CLIENTS.find(x=>String(x[fields.id])===btn.getAttribute('data-projet-machines')); if(c) openProjectMachines(c);};
  });
  document.querySelectorAll('#projetList [data-projet-chaudronnerie]').forEach(btn=>{
    btn.onclick=()=>{const c=CLIENTS.find(x=>String(x[fields.id])===btn.getAttribute('data-projet-chaudronnerie')); if(c) openProjectChaudronnerie(c);};
  });
}
async function refreshProjetsModule(){
  await rebuildClientCache(); render(); const el=document.getElementById('projetList'); if(el) renderProjetsModule(); toast('Module Projets actualise.');
}

/* =====================================================================
   MODULE OFFRES EN COURS (V4.3.6) — toutes les offres, sans seuil ni
   marque imposee. Reference d offre : offerId stable (genere au save
   si absent), sinon OF-{client}-{index}. Reutilise offerEntries().
   ===================================================================== */
let offresUIState={q:'',client:'',marque:'',validation:'',sort:'date-desc'};
function offerReference(c,o,index){ if(o&&o.offerId&&String(o.offerId).trim()) return String(o.offerId).trim(); return 'OF-'+String(c[fields.id]).slice(-4)+'-'+(Number(index)+1); }
function offerValidation(o){ const v=norm(o.validation||''); const inv=String(o.invoiceRef||o.factureRef||o.referenceFacture||'').trim(); if(v.includes('prevalid')) return {key:'prevalidee',label:'Prevalidee'}; if(v.includes('valid')||v.includes('accept')||v.includes('oui')) return inv?{key:'validee',label:'Validee'}:{key:'prevalidee',label:'Prevalidee'}; if(v.includes('refus')||v.includes('perdu')||v.includes('annul')||v.includes('non')) return {key:'refusee',label:'Refusee'}; return {key:'attente',label:'En attente'}; }
function offresStatsHtml(rows){
  const tile=(label,strong)=>'<div class="offresStatTile"><label>'+esc(label)+'</label><strong>'+esc(strong)+'</strong></div>';
  const val=rows.filter(x=>offerValidation(x.offer).key==='validee').length;
  const att=rows.filter(x=>offerValidation(x.offer).key==='attente').length;
  const ref=rows.filter(x=>offerValidation(x.offer).key==='refusee').length;
  const sum=rows.reduce((s,x)=>s+quoteAmount(x.offer),0);
  return tile('Nombre d offres',rows.length)+tile('Montant en cours',money(sum))+tile('Validees',val)+tile('En attente',att)+tile('Refusees',ref);
}
function renderOffresModule(){
  const body=document.getElementById('offresModuleBody'); if(!body) return;
  const st=offresUIState;
  const all=offerEntries();
  const countEl=document.getElementById('offresCount'); if(countEl) countEl.textContent=all.length;
  const cf=document.getElementById('offresClientFilter');
  if(cf){ const cur=cf.value; const names=uniq(all.map(x=>x.client[fields.name])); cf.innerHTML='<option value="">Tous clients</option>'+names.map(n=>'<option value="'+esc(n)+'">'+esc(n)+'</option>').join(''); cf.value=names.includes(cur)?cur:''; }
  let rows=all;
  const q=norm(st.q);
  if(q) rows=rows.filter(x=>norm([x.client[fields.name],offerTypeLabel(x.offer),x.offer.note,x.offer.machine,x.offer.commercial,offerReference(x.client,x.offer,x.index),x.offer.offerId,x.offer.marque].join(' ')).includes(q));
  if(st.client) rows=rows.filter(x=>x.client[fields.name]===st.client);
  if(st.marque) rows=rows.filter(x=>norm(x.offer.marque||'')===norm(st.marque));
  if(st.validation) rows=rows.filter(x=>offerValidation(x.offer).key===st.validation);
  rows.sort((a,b)=>{ const da=parseDateValue(quoteSentDate(a.offer))||0, db=parseDateValue(quoteSentDate(b.offer))||0; if(st.sort==='date-asc') return da-db; if(st.sort==='amount-desc') return quoteAmount(b.offer)-quoteAmount(a.offer); if(st.sort==='amount-asc') return quoteAmount(a.offer)-quoteAmount(b.offer); return db-da; });
  const statsEl=document.getElementById('offresStats'); if(statsEl) statsEl.innerHTML=offresStatsHtml(rows);
  body.innerHTML=rows.length?rows.map(x=>{
    const o=x.offer,c=x.client;
    const v=offerValidation(o);
    const bs=offerBusinessStatus(o);
    const cls=bs==='Confirme'?'ok':bs==='Negociation'?'nego':bs==='Relance'?'relance':'';
    const pdf=(o.pdfData||o.pdfId)?'<a class="pdfLink" aria-label="Ouvrir le PDF" title="Ouvrir le PDF" download="'+esc(o.pdfName||'devis.pdf')+'" href="'+esc(o.pdfData||('#mgtpdf:'+encodeURIComponent(o.pdfId)))+'"><span class="pdfDesktopIcon" aria-hidden="true">PDF</span><span class="pdfMobileText">Voir PDF</span></a>':'-';
    return '<tr>'
      +'<td data-label="Reference"><span class="offresMobileLabel">Référence</span>'+esc(offerReference(c,o,x.index))+'</td>'
      +'<td data-label="Client"><span class="offresMobileLabel">Client</span><button class="dashClientBtn" data-client-id="'+esc(c[fields.id])+'">'+esc(c[fields.name]||'-')+'</button></td>'
      +'<td data-label="Marque"><span class="offresMobileLabel">Marque</span>'+esc(o.marque||'-')+'</td>'
      +'<td data-label="Type"><span class="offresMobileLabel">Type</span>'+esc(offerTypeLabel(o))+'</td>'
      +'<td data-label="Machine"><span class="offresMobileLabel">Machine</span>'+esc(o.machine||o.progress||'-')+'</td>'
      +'<td data-label="Montant"><span class="offresMobileLabel">Montant</span>'+esc(money(quoteAmount(o)))+'</td>'
      +'<td data-label="Devise"><span class="offresMobileLabel">Devise</span>'+esc(o.devise||'EUR')+'</td>'
      +'<td data-label="Date envoi"><span class="offresMobileLabel">Date envoi</span>'+esc(dateFr(quoteSentDate(o)))+'</td>'
      +'<td data-label="Echeance"><span class="offresMobileLabel">Échéance</span>'+esc(dateFr(o.echeance||o.validite||o.reminder))+'</td>'
      +'<td data-label="Commercial"><span class="offresMobileLabel">Commercial</span>'+esc(o.commercial||'-')+'</td>'
      +'<td data-label="Validation client"><span class="offresMobileLabel">Validation client</span><span class="offresVal '+v.key+'">'+esc(v.label)+'</span></td>'
      +'<td data-label="Ref. facture"><span class="offresMobileLabel">Ref. facture</span>'+esc(o.invoiceRef||o.factureRef||'-')+'</td>'
      +'<td data-label="Statut"><span class="offresMobileLabel">Statut</span><span class="offresPill '+cls+'">'+esc(bs)+'</span></td>'
      +'<td data-label="PDF"><span class="offresMobileLabel">PDF</span>'+pdf+'</td>'
      +'<td data-label="Actions"><span class="offresMobileLabel">Actions</span><button class="secondary offresEditBtn" data-offre-edit="'+esc(c[fields.id])+'|'+x.index+'"><span class="editDesktopIcon" aria-hidden="true">✎</span><span class="editMobileText">✏️ Modifier</span></button></td>'
    +'</tr>';
  }).join(''):'<tr><td colspan="15" class="empty">Aucune offre trouvee</td></tr>';
  body.querySelectorAll('[data-client-id]').forEach(btn=>btn.onclick=()=>openClientById(btn.dataset.clientId));
  body.querySelectorAll('[data-offre-edit]').forEach(btn=>{const parts=String(btn.dataset.offreEdit).split('|'); btn.onclick=()=>openOffreEdit(parts[0],Number(parts[1]));});
}
function bindOffresModuleEvents(){
  const si=document.getElementById('offresSearchInput'); if(si) si.oninput=()=>{offresUIState.q=si.value; renderOffresModule();};
  const cl=document.getElementById('offresClientFilter'); if(cl) cl.onchange=()=>{offresUIState.client=cl.value; renderOffresModule();};
  const mq=document.getElementById('offresMarqueFilter'); if(mq) mq.onchange=()=>{offresUIState.marque=mq.value; renderOffresModule();};
  const vf=document.getElementById('offresValidationFilter'); if(vf) vf.onchange=()=>{offresUIState.validation=vf.value; renderOffresModule();};
  const so=document.getElementById('offresSort'); if(so) so.onchange=()=>{offresUIState.sort=so.value; renderOffresModule();};
  const rf=document.getElementById('offresRefreshBtn'); if(rf) rf.onclick=async()=>{await rebuildClientCache(); render(); renderOffresModule(); toast('Module Offres en cours actualise.');};
}
let offreEditState=null;
(function(){
  if(document.getElementById('offreEditModal')) return;
  const m=document.createElement('div');
  m.className='eventModal'; m.id='offreEditModal'; m.hidden=true;
  m.innerHTML='<div class="eventBox" style="width:min(880px,98%)"><div class="eventHead"><div><div class="pilotageEyebrow">Module OFFRES</div><h2 id="offreEditTitle">Modifier l offre</h2></div><button class="secondary" id="offreEditCloseBtn">Fermer</button></div><div id="offreEditBody" style="padding:14px;max-height:75vh;overflow-y:auto"></div><div class="saveRow"><button id="offreEditSaveBtn">Enregistrer</button></div></div>';
  (document.body||document.documentElement).appendChild(m);
  const cbtn=document.getElementById('offreEditCloseBtn'); if(cbtn) cbtn.onclick=()=>{m.hidden=true;};
  const sbtn=document.getElementById('offreEditSaveBtn'); if(sbtn) sbtn.onclick=()=>saveOffreEdit();
})();
function openOffreEdit(clientId,index){
  const c=CLIENTS.find(x=>String(x[fields.id])===String(clientId)); if(!c) return;
  const offres=offerList(c); const o=offres[index]; if(!o) return;
  offreEditState={clientId:String(c[fields.id]),index};
  const modal=document.getElementById('offreEditModal'), body=document.getElementById('offreEditBody');
  if(!modal||!body) return;
  const t=document.getElementById('offreEditTitle'); if(t) t.textContent='Offre '+offerReference(c,o,index)+' - '+(c[fields.name]||'Client');
  body.innerHTML='<div>'+offerRowHtml(o)+'</div><div style="margin-top:12px;padding:10px;border:1px solid var(--line);border-radius:8px"><label for="offreEditPdf">Document PDF</label><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">'+((o.pdfData||o.pdfId)?'<a class="pdfLink" href="'+esc(o.pdfData||('#mgtpdf:'+encodeURIComponent(o.pdfId)))+'" download="'+esc(o.pdfName||'devis.pdf')+'">PDF actuel : '+esc(o.pdfName||'devis.pdf')+'</a>':'<span class="muted">Aucun PDF enregistré</span>')+'<input id="offreEditPdf" type="file" accept="application/pdf" style="max-width:100%"></div><div class="muted" style="margin-top:6px">Choisissez un PDF uniquement si vous souhaitez remplacer le document actuel. Laissez vide pour le conserver.</div></div><div class="muted" style="margin-top:8px">La modification met a jour la meme offre dans Offres en cours, la fiche Client, Projets et le Calendrier commercial.</div>';
  modal.hidden=false;
}
async function saveOffreEdit(){
  if(!offreEditState) return;
  const c=CLIENTS.find(x=>String(x[fields.id])===String(offreEditState.clientId)); if(!c) return;
  const body=document.getElementById('offreEditBody');
  const existing=(offerList(c)[offreEditState.index]||{}); const obj=Object.assign({},existing,{type:'',acceptance:'',sentDate:'',amount:'',probability:'',progress:'En attente',status:'En attente',reminder:'',result:'',note:'',offerId:'',marque:'',devise:'EUR',machine:'',commercial:'',echeance:'',validation:'EN ATTENTE',validationDate:'',validationNote:'',invoiceRef:''});
  (body?body.querySelectorAll('[data-offer-field]'):[]).forEach(el=>{obj[el.dataset.offerField]=el.value.trim();});
  const pdfInput=document.getElementById('offreEditPdf'); const pdfFile=pdfInput&&pdfInput.files?pdfInput.files[0]:null; if(pdfFile){if(pdfFile.type!=='application/pdf'){toast('Le document doit etre un PDF.');return;} if(pdfFile.size>8*1024*1024){toast('Le PDF est trop volumineux (maximum 8 Mo).');return;} try{obj.pdfData=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result||''));reader.onerror=reject;reader.readAsDataURL(pdfFile);});obj.pdfName=pdfFile.name;}catch(e){toast('Impossible de lire le PDF selectionne.');return;}}
  const meaningful=obj.type||obj.acceptance||obj.sentDate||obj.amount||obj.probability||obj.progress||obj.status||obj.reminder||obj.result||obj.note||obj.machine||obj.marque||obj.commercial||obj.echeance||obj.validationDate||obj.validationNote||obj.invoiceRef||obj.pdfData;
  const validationNorm=norm(obj.validation||''); if(validationNorm==='valide' && !String(obj.invoiceRef||'').trim()){toast('Validation definitive impossible : ajoutez d abord la reference de facture.'); return;}
  if(!obj.offerId) obj.offerId='O'+Date.now().toString(36)+__mgtAlea().toString(36).slice(2,7);
  const offers=offerList(c).slice();
  if(offreEditState.index>=0&&offreEditState.index<offers.length){ if(meaningful){offers[offreEditState.index]=Object.assign({},offers[offreEditState.index]||{},obj);} else {offers.splice(offreEditState.index,1);} }
  else if(meaningful){ offers.push(obj); }
  const clientId=String(c[fields.id]);
  const patch={Offres:offers};
  let result=await dm.updateClient(clientId,patch);
  if(!result){toast('Erreur : offre non sauvegardee.'); return;}
  ;
  await rebuildClientCache();
  const fresh=CLIENTS.find(x=>String(x[fields.id])===clientId);
  if(fresh){ if(state.selected&&String(state.selected[fields.id])===clientId){state.selected=fresh; renderDetail(fresh);} }
  const modal=document.getElementById('offreEditModal'); if(modal) modal.hidden=true;
  renderOffresModule(); render();
  toast('Offre mise a jour (Offres en cours -> Client -> Projets -> Calendrier).');
}

/* ---- ouverture fiche projet ---- */
function projetRowById(pid){
  const rows=projetEntries();
  return rows.find(r=>String(r.projet.id)===String(pid))||rows[0]||null;
}
function openProjetById(pid){
  const r=projetRowById(pid); if(!r){toast('Projet introuvable.'); return;}
  const modal=document.getElementById('projetDetailModal'); if(!modal) return;
  const title=document.getElementById('projetDetailTitle'); if(title) title.textContent=projetNom(r.client,r.projet);
  const links=document.getElementById('projetHeadLinks');
  if(links) links.innerHTML='<button class="projetLinkBtn" data-projet-client="'+esc(r.client[fields.id])+'">Client</button>'
    +'<button class="projetLinkBtn" data-projet-machines="'+esc(r.client[fields.id])+'">Machines</button>'
    +'<button class="projetLinkBtn chaud" data-projet-chaudronnerie="'+esc(r.client[fields.id])+'">Chaudronnerie</button>';
  uid_projetcurrent=r;
  modal.hidden=false;
  renderProjetDetail(r);
}

/* ---- rendu de la fiche projet ---- */
function renderProjetDetail(r){
  const body=document.getElementById('projetDetailBody'); if(!body) return;
  const c=r.client,p=r.projet;
  const offres=offerList(c);
  const note=(p.data&&p.data.note)?p.data.note:'';
  const audit=Array.isArray(p.audit)?p.audit:[];
  const phase=projetPhase(p);
  const bs=projetAuto(p)?autoStatut(projetOffre(c,p)):p.statut;
  let html='<div class="projetSections">';

  /* --- colonne 1 : avancement + etapes + liees --- */
  html+='<div class="projetPanel">'
    +'<div class="projetPanelTitle">Avancement 0 - 200%</div>'
    +projetBar(p)
    +'<div class="projetField" style="margin-top:10px"><label>Modifier l avancement (%)</label>'
    +'<input type="range" class="projetRange" id="projetRange" min="0" max="200" step="1" value="'+clampNumber(projetAvP(p),0,200)+'" oninput="document.getElementById(\'projetRangeVal\').value=this.value">'
    +'<input type="number" id="projetRangeVal" min="0" max="200" value="'+clampNumber(projetAvP(p),0,200)+'" oninput="document.getElementById(\'projetRange\').value=this.value" style="margin-top:6px"></div>'
    +'<div class="projetField"><label>Statut offer</label><input class="statut" value="'+esc(bs||'')+'" readonly></div>'
    +'</div>';

  html+='<div class="projetPanel"><div class="projetPanelTitle">Cycle de vie (etapes)</div><div class="projetEtapes">';
  PROJET_ETAPES_AVANT.concat(PROJET_ETAPES_APRES).forEach(e=>{
    const av=clampNumber(projetAvP(p),0,200);
    const done=av>=e.seuil;
    html+='<div class="projetEtape'+(done?' done':'')+'"><span class="ic">'+(done?'&#10003;':'&#8722;')+'</span><span>'+esc(e.label)+'</span></div>';
  });
  html+='</div></div>';
  html+='</div>';

  /* --- colonne 2 : infos + note interne + audit --- */
  html+='<div>';
  html+='<div class="projetPanel"><div class="projetPanelTitle">Informations du projet</div>'
    +'<div class="projetField"><label>Nom du projet</label><input id="projetNom" value="'+esc(projetNom(c,p))+'"></div>'
    +'<div class="projetField"><label>Offre liee (index)</label><select id="projetOffreSel">'
    +'<option value="-1">Aucune</option>'
    +offres.map((o,i)=>'<option value="'+i+'" '+(projetOffreIndex(p)===i?'selected':'')+'>'+esc(offerTypeLabel(o)+' - '+money(quoteAmount(o)))+'</option>').join('')
    +'</select></div>'
    +'<div class="projetField"><label>Marque</label><input value="'+esc(projetMarque(c,p))+'" readonly></div>'
    +'<div class="projetField"><label>Note interne</label><textarea id="projetNote">'+esc(note)+'</textarea></div>'
    +'</div>';

  /* --- liens vers Machines / Client / Chaudronnerie dans la fiche --- */
  html+='<div class="projetPanel"><div class="projetPanelTitle">Elements lies au projet</div>'
    +projetLinkBar(c,p)
    +'<div style="font-size:11px;color:var(--muted);margin-top:6px">Machines installées chez le client, fiche client et offre de chaudronnerie liée.</div>'
    +'</div>';

  /* --- audit obligatoire : AVANT / APRES --- */
  html+='<div class="projetAudit"><div class="projetAuditTitle">Historique des modifications (audit)</div>';
  if(!audit.length) html+='<div class="projetAuditEmpty">Aucune modification auditee pour le moment.</div>';
  else html+=audit.slice().reverse().map(a=>{
    const av=a.avant!==undefined?String(a.avant):'-';
    const ap=a.apres!==undefined?String(a.apres):'-';
    return '<div class="projetAuditItem"><div class="projetAuditMeta"><span>'+esc(dateFr(a.ts)||a.ts||'?')+'</span><span>'+(a.origine?'('+esc(a.origine)+')':'')+'</span><span>'+esc(a.user||'')+'</span></div>'
      +'<div class="projetAuditDiff">Avant : <span class="av">'+esc(av)+'</span><br>Apres : <span class="ap">'+esc(ap)+'</span></div>'
      +'<div style="font-size:11px;color:var(--muted);margin-top:4px">Champ : '+esc(a.champ||'tous')+'</div></div>';
  }).join('');
  html+='</div>';

  /* --- actions --- */
  html+='<div class="projetSaveRow">'
    +'<button class="danger" id="projetDeleteBtn">Supprimer</button>'
    +'<button id="projetSaveBtn">Enregistrer (audit AVANT/APRES)</button>'
    +'</div>';
  html+='</div>';
  html+='</div>';
  body.innerHTML=html;

  document.getElementById('projetSaveBtn').onclick=()=>saveProjet();
  const del=document.getElementById('projetDeleteBtn'); if(del) del.onclick=()=>deleteProjet();
  bindProjetLinks('projetDetailModal');
}
function bindProjetLinks(scopeId){
  const scope=document.getElementById(scopeId);
  if(!scope) return;
  scope.querySelectorAll('[data-projet-client]').forEach(btn=>btn.onclick=()=>{const c=CLIENTS.find(x=>String(x[fields.id])===btn.getAttribute('data-projet-client')); if(c) openClientDashboard(c);});
  scope.querySelectorAll('[data-projet-machines]').forEach(btn=>btn.onclick=()=>{const c=CLIENTS.find(x=>String(x[fields.id])===btn.getAttribute('data-projet-machines')); if(c) openProjectMachines(c);});
  scope.querySelectorAll('[data-projet-chaudronnerie]').forEach(btn=>btn.onclick=()=>{const c=CLIENTS.find(x=>String(x[fields.id])===btn.getAttribute('data-projet-chaudronnerie')); if(c) openProjectChaudronnerie(c);});
}

/* ---- modale machines du projet ---- */
function openProjectMachines(c){
  const modal=document.getElementById('projetMachinesModal'); if(!modal) return;
  const t=document.getElementById('projetMachinesTitle'); if(t) t.textContent='Machines - '+esc(c[fields.name]);
  const body=document.getElementById('projetMachinesBody'); if(!body) return;
  const list=validMachines(c);
  if(!list.length){body.innerHTML='<div class="empty">Aucune machine installee chez ce client.</div>'; modal.hidden=false; return;}
  body.innerHTML='<div class="sectionBox"><table class="infoTable"><thead><tr><th>Désignation</th><th>Modèle</th><th>N° de série / matricule</th><th>Année d’installation</th></tr></thead><tbody>'
    +list.map(m=>'<tr><td>'+esc(m.commercial||'-')+'</td><td>'+esc(m.model||'-')+'</td><td>'+esc(m.serial||'-')+'</td><td>'+esc(m.year||'-')+'</td></tr>').join('')
    +'</tbody></table></div>';
  modal.hidden=false;
}

/* ---- modale chaudronnerie : offre liee (devis) ---- */
function openProjectChaudronnerie(c){
  const modal=document.getElementById('projetChaudronnerieModal'); if(!modal) return;
  const t=document.getElementById('projetChaudronnerieTitle'); if(t) t.textContent='Chaudronnerie - '+esc(c[fields.name]);
  const body=document.getElementById('projetChaudronnerieBody'); if(!body) return;
  const offres=validOffers(c).filter(isEligibleOffer);
  if(!offres.length){body.innerHTML='<div class="empty">Aucune offre de plus de 20 000 EUR HTVA pour ce client.</div>'; modal.hidden=false; return;}
  body.innerHTML='<div class="sectionBox"><table class="infoTable"><thead><tr><th>Type</th><th>Montant HTVA</th><th>Date envoi</th><th>Statut</th><th>Note</th><th>PDF</th></tr></thead><tbody>'
    +offres.map(o=>'<tr><td>'+esc(offerTypeLabel(o))+'</td><td>'+esc(money(quoteAmount(o)))+'</td><td>'+esc(dateFr(quoteSentDate(o)))+'</td><td><span class="offerStatus">'+esc(offerBusinessStatus(o))+'</span></td><td>'+esc(o.note||'')+'</td><td>'+((o.pdfData||o.pdfId)?'<a class="pdfLink" download="'+esc(o.pdfName||'devis.pdf')+'" href="'+esc(o.pdfData||('#mgtpdf:'+encodeURIComponent(o.pdfId)))+'">Voir PDF</a>':'-')+'</td></tr>').join('')
    +'</tbody></table></div>';
  modal.hidden=false;
}

/* ---- sauvegarde projet avec AUDIT AVANT / APRES ---- */
async function saveProjet(){
  if(!uid_projetcurrent){toast('Aucun projet selectionne.'); return;}
  const c=uid_projetcurrent.client, p=uid_projetcurrent.projet;
  const id=c[fields.id];
  const nom=(document.getElementById('projetNom')||{}).value||projetNom(c,p);
  const note=(document.getElementById('projetNote')||{}).value||'';
  const offreSel=Number((document.getElementById('projetOffreSel')||{}).value||-1);
  const av=clampNumber(Number((document.getElementById('projetRange')||{}).value||projetAvP(p)),0,200);
  const champ='avancement';
  /* 1. AUDIT AVANT : etat des donnees avant modification */
  const avant=projetAvP(p);
  /* 2. MODIFICATION */
  const projets=projetList(c).slice();
  const offresSave=offerList(c);
  let idx=projets.findIndex(x=>String(x.id)===String(p.id));
  const rec={id:p.id,origine:p.origine,offreId:offreSel,offerRef:(offreSel>=0&&offresSave[offreSel]&&offresSave[offreSel].offerId)?String(offresSave[offreSel].offerId):(p.offerRef||''),nom:nom,montantHT:projetMontantHT(c,p),avancement:av,statut:projetAuto(p)?(autoStatut(projetOffre(c,p))||'En cours'):(p.statut||'En cours'),phase:projetPhase({avancement:av}),data:Object.assign({},p.data,{note:note}),audit:Array.isArray(p.audit)?p.audit.slice():[]};
  /* 3. AUDIT APRES : etat des donnees apres modification */
  rec.audit.push({ts:new Date().toISOString(),user:syncUser()||'',origine:p.origine,champ:champ,avant:avant,apres:av});
  if(rec.audit.length>500) rec.audit=rec.audit.slice(-500);
  if(idx>=0){projets[idx]=rec;} else {rec.id='P-M'+Date.now(); rec.origine='manuel'; projets.push(rec);}
  const patch={Projets:projets};
  await dm.updateClient(id,patch);
  ;
  await rebuildClientCache(); render();
  uid_projetcurrent=projetRowById(rec.id);
  toast('Projet enregistre avec audit AVANT/APRES.');
  renderProjetsModule();
  const modal=document.getElementById('projetDetailModal');
  if(modal&&!modal.hidden) renderProjetDetail(uid_projetcurrent);
}

/* ---- suppression projet ---- */
async function deleteProjet(){
  if(!uid_projetcurrent){return;}
  const c=uid_projetcurrent.client;
  if(!await MGT_DLG.confirmer('Supprimer ce projet du suivi ?')) return;
  const id=c[fields.id];
  const pid=uid_projetcurrent.projet.id;
  const projets=projetList(c).filter(x=>String(x.id)!==String(pid));
  const patch={Projets:projets};
  await dm.updateClient(id,patch);
  ;
  await rebuildClientCache(); render();
  document.getElementById('projetDetailModal').hidden=true;
  renderProjetsModule(); toast('Projet supprime.');
}

/* ---- export audit detaille ---- */
function exportProjetAudit(){
  const rows=projetEntries();
  if(!rows.length){toast('Aucun projet a exporter.'); return;}
  const cols=['Client','Projet','Montant HTVA','Avancement %','Phase','Origine','Statut','Note','Audit'];
  const data=rows.map(r=>{
    const c=r.client,p=r.projet;
    const audit=Array.isArray(p.audit)?p.audit.map(a=>(a.ts||'')+' - '+(a.user||'')+' - '+(a.champ||'')+' = '+(a.avant!==undefined?a.avant:'-')+' -> '+(a.apres!==undefined?a.apres:'-')).join('\n'):'';
    const note=(p.data&&p.data.note)?p.data.note:'';
    return [c[fields.name],projetNom(c,p),money(projetMontantHT(c,p)),projetAvP(p)+'%',({avant:'Avant validation',apres:'Apres validation',fini:'Termine'})[projetPhase(p)]||'','',p.statut||'','',audit].map(v=>excelClean(String(v??''))).join(',');
  }).join('\n');
  const content='\ufeff'+cols.join(',')+'\n'+data+'\n';
  downloadBlob(content,'projets_audit_'+fileDate()+'.csv','text/csv;charset=utf-8');
}

/* ---- eventHandlers setup ---- */
let uid_projetcurrent=null;
const baseSetContentViewV43=setContentView;
setContentView=function(view){
  baseSetContentViewV43(view);
  const pm=document.getElementById('projetModule');
  if(pm) pm.hidden=(view!=='projetos');
  const om=document.getElementById('offresModule');
  if(om) om.hidden=(view!=='offres');
  const cb=document.querySelector('.commandBar'),sp=document.querySelector('.syncPanel');
  if(view==='projetos'||view==='offres'){ if(cb) cb.style.display='none'; if(sp) sp.style.display='none'; }
};
MODULES.projetos={id:'projetos',label:'Projets',crumbs:['Projets'],view:'projetos',open:renderProjetsModule};
MODULES.offres={id:'offres',label:'Offres en cours',crumbs:['Offres en cours'],view:'offres',open:renderOffresModule};

const baseRenderDashboardProjet=renderDashboard;
renderDashboard=function(){
  baseRenderDashboardProjet();
  const el=document.getElementById('projetDashboard'); if(!el) return;
  const rows=projetEntries().filter(projetMatchesRow);
  el.innerHTML=projetDashboardCardHtml(rows);
  el.querySelectorAll('[data-projet-open]').forEach(btn=>{
    btn.onclick=()=>openProjetById(btn.getAttribute('data-projet-id'));
  });
};

const baseSetupModulesProjet=setup;
setup=function(){
  try{baseSetupModulesProjet();}catch(e){console.warn('[PROJET] setup',e);}
  const search=document.getElementById('projetSearchInput');
  if(search) search.oninput=()=>{projetUIState.q=search.value; renderProjetsModule();};
  const orig=document.getElementById('projetFiltreCapteur');
  if(orig) orig.onchange=()=>{projetUIState.origine=orig.value==='auto'?'auto':orig.value==='manuel'?'manuel':''; renderProjetsModule();};
  const phase=document.getElementById('projetFiltrePhase');
  if(phase) phase.onchange=()=>{projetUIState.phase=phase.value; renderProjetsModule();};
  const refresh=document.getElementById('projetReseauBtn');
  if(refresh) refresh.onclick=()=>refreshProjetsModule();
  const exportBtn=document.getElementById('projetAuditExportBtn');
  if(exportBtn) exportBtn.onclick=exportProjetAudit;
  const close=document.getElementById('projetDetailCloseBtn');
  if(close) close.onclick=()=>{const m=document.getElementById('projetDetailModal'); if(m) m.hidden=true;};
  bindOffresModuleEvents();
};

/* ---- modales machines / chaudronnerie : ajoutees au DOM ---- */
(function(){
  const bodyHtml='';
  const mmModal=document.getElementById('projetMachinesModal');
  if(!mmModal){
    const m=document.createElement('div');
    m.className='eventModal'; m.id='projetMachinesModal'; m.hidden=true;
    m.innerHTML='<div class="eventBox"><div class="eventHead"><div><div class="pilotageEyebrow">Module PROJET</div><h2 id="projetMachinesTitle">Machines</h2></div><button class="secondary" id="projetMachinesClose">Fermer</button></div><div id="projetMachinesBody" style="padding:14px;max-height:70vh;overflow-y:auto"></div></div>';
    document.body.appendChild(m);
    document.getElementById('projetMachinesClose').onclick=()=>{m.hidden=true;};
  }
  const ccModal=document.getElementById('projetChaudronnerieModal');
  if(!ccModal){
    const m=document.createElement('div');
    m.className='eventModal'; m.id='projetChaudronnerieModal'; m.hidden=true;
    m.innerHTML='<div class="eventBox"><div class="eventHead"><div><div class="pilotageEyebrow">Module PROJET</div><h2 id="projetChaudronnerieTitle">Chaudronnerie</h2></div><button class="secondary" id="projetChaudronnerieClose">Fermer</button></div><div id="projetChaudronnerieBody" style="padding:14px;max-height:70vh;overflow-y:auto"></div></div>';
    document.body.appendChild(m);
    document.getElementById('projetChaudronnerieClose').onclick=()=>{m.hidden=true;};
  }
})();

/* ---- raccord : fermer la fiche via la modale ---- */
document.addEventListener('click',function(e){
  if(e.target&&e.target.id==='projetDetailCloseBtn'){const m=document.getElementById('projetDetailModal'); if(m) m.hidden=true;}
});

// ===== Accélération des écrans (fiches clients) =====
// Avec une vraie base (des centaines de clients), les écrans du CRM mettaient de quelques
// secondes à plusieurs minutes à s'afficher sur un téléphone : pour un seul affichage, le score
// de chaque client était recalculé des milliers de fois (à chaque comparaison des tris, puis à
// nouveau dans chaque vue), pour chaque client on reparcourait les actions de TOUS les clients
// pour retrouver les siennes, et l'écran Offres reconstruisait la liste de tous les projets pour
// chaque carte. Ces résultats ne peuvent pas changer au cours d'un même calcul : on les garde le
// temps de ce calcul seulement (vidés dès qu'il se termine, après chaque enregistrement et à
// chaque rechargement des données). Les résultats affichés sont exactement les mêmes.
// Installation en deux temps : ici, juste avant le tout premier affichage (lancé pendant le
// chargement de la page), puis en fin de fichier pour les fonctions redéfinies plus bas.
window.__mgtInstallerAcceleration = function(){
  var A = window.__mgtAccel;
  if(!A){
    A = window.__mgtAccel = {tache: null, versionClientsChargee: null, signatureRendue: null};
    A.T = function(){
      if(!A.tache){
        A.tache = {rank: new WeakMap(), status: new WeakMap(), nextVisit: new WeakMap(), s45: new WeakMap(), apa: null, index: null, rows: new Map(), projets: null, projetIndex: null};
        var vide = function(){ A.tache = null; };
        if(typeof queueMicrotask === 'function') queueMicrotask(vide); else Promise.resolve().then(vide);
      }
      return A.tache;
    };
    A.vider = function(){ A.tache = null; };
    window.__mgtTache = A.T;
    window.__mgtTacheVider = A.vider;
    // Identifiant (fourni par GTM Groupe) de la donnée actuellement en mémoire pour un store.
    A.versionDe = function(store){
      var h = gtmHost();
      if(!h || typeof h.gtmVersionDonnee !== 'function') return null;
      try { return String(h.gtmVersionDonnee('mgt_' + store)); } catch(e){ return null; }
    };
    A.signature = function(versionClients){
      if(versionClients === null) return null;
      var parts = SYNCED_STORES.map(function(s){ return s === 'crm_clients' ? versionClients : A.versionDe(s); });
      return parts.indexOf(null) >= 0 ? null : parts.join('|');
    };
    // Vrai seulement si le dernier affichage complet a été fait avec exactement les données
    // actuelles (même liste de clients chargée, mêmes historique / réglages / étiquettes) : l'avis
    // "données mises à jour" qui suit un enregistrement fait ici n'apporte alors rien de nouveau.
    window.__mgtAvisInutile = function(){
      var sig = A.signature(A.versionDe('crm_clients'));
      return sig !== null && sig === A.signatureRendue;
    };
  } else {
    // Seconde installation (fin de fichier) : repartir de calculs frais, faits avec les
    // définitions finales de toutes les fonctions.
    A.vider();
  }
  var T = A.T, vider = A.vider;
  function deja(nom){ var f = window[nom]; return typeof f !== 'function' || !!f.__mgtAccel; }
  function poser(nom, f){ f.__mgtAccel = true; window[nom] = f; }

  // Toutes les actions de planning : calculées une fois par calcul d'affichage.
  if(!deja('allPlanningActions')){
    var apaOrig = window.allPlanningActions;
    A.apa = function(){ var t = T(); if(!t.apa) t.apa = apaOrig(); return t.apa; };
    poser('allPlanningActions', A.apa);
  }
  // Index « actions de chaque client », dans le même ordre que la liste complète.
  A.actionsDuClient = function(c){
    var t = T();
    if(!t.index){
      t.index = new Map();
      (A.apa || window.allPlanningActions)().forEach(function(a){
        var k = String(a && a.client ? a.client[fields.id] : undefined);
        var l = t.index.get(k); if(!l){ l = []; t.index.set(k, l); } l.push(a);
      });
    }
    return t.index.get(String(c[fields.id])) || [];
  };
  // Même filtre que plannedActions d'origine, appliqué aux seules actions du client.
  if(!deja('plannedActions') && A.apa){
    poser('plannedActions', function(c){ return A.actionsDuClient(c).filter(function(a){ return String(a.client[fields.id]) === String(c[fields.id]) && actionIsPlanned(a) && parseDateValue(actionMainDate(a)); }); });
  }
  // Exécute une fonction d'origine (qui filtre déjà par client) en ne lui donnant que les
  // actions de ce client : même résultat, sans reparcourir celles de tous les autres.
  function avecActionsDe(c, fn){
    var avant = window.allPlanningActions;
    window.allPlanningActions = function(){ return A.actionsDuClient(c); };
    try { return fn(c); } finally { window.allPlanningActions = avant; }
  }
  function memo(nom, cache, isoler){
    if(deja(nom)) return;
    var orig = window[nom];
    poser(nom, function(c){
      if(!c || typeof c !== 'object') return orig(c);
      var m = T()[cache];
      if(m.has(c)) return m.get(c);
      var v = (isoler && A.apa) ? avecActionsDe(c, orig) : orig(c);
      m.set(c, v);
      return v;
    });
  }
  memo('clientRankData', 'rank', false);
  memo('clientStatusData', 'status', true);
  memo('clientNextVisit', 'nextVisit', true);

  // Liste filtrée/triée de l'écran Clients : demandée plusieurs fois par affichage.
  if(!deja('clientListRows')){
    var clrOrig = window.clientListRows;
    poser('clientListRows', function(){
      var cle = ['clientListSearch','clientListActivityFilter','clientListVisitFilter','clientListRegionFilter','clientListCityFilter','clientListCommercialFilter','clientListGroupFilter','clientListLastVisitFilter'].map(clientListVal).join('\u0001');
      var t = T();
      if(!t.rows.has(cle)) t.rows.set(cle, clrOrig());
      return t.rows.get(cle).slice();
    });
  }
  // Projets (auto + manuels) de tous les clients : l'écran Offres le reconstruisait pour CHAQUE
  // carte d'offre (plus de 2 minutes sur ordinateur avec 727 clients).
  if(!deja('projetEntries')){
    var peOrig = window.projetEntries;
    poser('projetEntries', function(){ var t = T(); if(!t.projets) t.projets = peOrig(); return t.projets.slice(); });
  }

  // Affichage complet : on retient avec quelles données il a été fait (voir __mgtAvisInutile).
  if(!deja('render')){
    var renderOrig = window.render;
    poser('render', function(){
      var sig = A.signature(A.versionClientsChargee);
      var r = renderOrig.apply(this, arguments);
      A.signatureRendue = sig;
      return r;
    });
  }
  // Tout changement de données vide immédiatement les résultats mémorisés.
  if(!deja('rebuildClientCache')){
    var rbOrig = window.rebuildClientCache;
    poser('rebuildClientCache', async function(){
      var vc = A.versionDe('crm_clients');
      vider();
      try {
        var r = await rbOrig.apply(this, arguments);
        A.versionClientsChargee = (dm && dm._dmCache !== null) ? vc : null;
        return r;
      } finally { vider(); }
    });
  }
  if(!deja('invalidateApaCache')){
    var iaOrig = window.invalidateApaCache;
    poser('invalidateApaCache', function(){ vider(); return iaOrig.apply(this, arguments); });
  }
  ['writeArr', 'writeArrConfirme'].forEach(function(nom){
    if(deja(nom)) return;
    var orig = window[nom];
    poser(nom, async function(){ vider(); try { return await orig.apply(this, arguments); } finally { vider(); } });
  });
};
window.__mgtInstallerAcceleration();
// Démarrage : setup() branche les boutons de TOUTE la page. Il doit attendre que la page soit
// entièrement lue : quand les données arrivaient vite, setup() partait avant la fin de la page,
// s'arrêtait sur un bouton pas encore créé (Diagnostic) et laissait sans action les boutons
// suivants (Fermer / Actualiser / Corbeille du Diagnostic, Fermer de la corbeille…), ainsi que
// les compléments ajoutés plus bas dans la page.
function mgtPagePrete(){return document.readyState==='loading'?new Promise(r=>document.addEventListener('DOMContentLoaded',r,{once:true})):Promise.resolve();}
let mgtSetupLance=false;
function mgtLancerSetup(){if(mgtSetupLance) return; mgtSetupLance=true; setup();}
initApp().then(async()=>{await mgtPagePrete(); mgtLancerSetup(); try{await importBillingHistory2026(); await rebuildClientCache(); if(typeof renderBillingModule==='function')renderBillingModule();}catch(e){console.warn('[FACTURATION] import historique 2026',e);} }).catch(e=>{console.warn('initApp failed, forcing setup:',e); mgtPagePrete().then(()=>setTimeout(mgtLancerSetup,100));});
/* V4.7.1_A10 (regroupement du module Offres) : une seule fonction d'ouverture d'une offre (le dessin : voir plus bas) ;
   les modules ajoutent leurs traitements dans ces listes, dans l'ordre de chargement (au lieu d'envelopper la fonction) */
window.MGT_OFFRES={version:'V4.7.1_A10',apres:[],apresEdition:[]};
(function(){const ouvrir=openOffreEdit;
  window.openOffreEdit=function(clientId,index){const r=ouvrir.apply(this,arguments);const L=window.MGT_OFFRES.apresEdition;for(let i=0;i<L.length;i++)L[i].call(this,clientId,index);return r;};})();
