// ============================================================
// HORS-LIGNE FIABLE
// ============================================================
// 1) Boîte d'envoi persistante : toute écriture vers Firebase est notée sur le
//    téléphone tant que le serveur ne l'a pas confirmée. Si l'app est fermée
//    avant, l'écriture est renvoyée à la prochaine ouverture — après avoir
//    vérifié que personne d'autre n'a modifié la même donnée entre-temps.
//    Sinon c'est un « conflit » : la version du serveur est gardée, et la
//    version faite hors ligne est mise de côté (rien n'est perdu), à revoir.
// 2) Copie locale des dernières données reçues (IndexedDB, par compte) : l'app
//    peut démarrer sans réseau et affiche les vraies données, pas une base vide
//    (une saisie faite sur une base vide écraserait le serveur au retour).
// 3) Profil mémorisé : démarrage immédiat, même sans réseau.
// 4) État réel de la connexion (.info/connected) : badge et bandeau « Hors ligne ».
// 5) Une longue coupure ne provoque plus de déconnexion au retour du réseau.

const HL_BOITE = '__boite', HL_CONFLITS = '__conflits', HL_PROFIL = '__profil_', HL_ENLIGNE = '__enligne';
let hlConnecte = null;            // null = encore inconnu (démarrage), puis true / false
let hlHorsLigneDepuis = null, hlReconnecteA = 0, hlDureeHorsLigne = 0, hlVerifSessionApresAbsence = false, hlVerifTimer = null;
let hlDossiersCharges = new Set(); // dossiers dont les vraies données sont en mémoire
let hlServeur = {};               // dernière valeur connue du serveur, par clé
let hlBoiteDemarrage = null;      // écritures en attente trouvées à l'ouverture (à vérifier)
let hlDernierEtatBadge = 'off';
let hlDernierToastBlocage = 0;

function hlLS(k, def){ try { const v = window.localStorage.getItem(CACHE_PREFIX + k); return v ? JSON.parse(v) : def; } catch(e){ return def; } }
function hlLSset(k, v){ try { window.localStorage.setItem(CACHE_PREFIX + k, JSON.stringify(v)); } catch(e){} }
function hlBoite(){ return hlLS(HL_BOITE, {}) || {}; }
function hlConflits(){ return hlLS(HL_CONFLITS, []) || []; }
function hlNbAttente(){ return Object.keys(hlBoite()).length; }

// Forme canonique (ordre des clés, objets/tableaux vides et null ignorés —
// comme Firebase les stocke), pour comparer deux versions d'une donnée.
function hlCanon(v){
  if(v === null || v === undefined) return undefined;
  if(Array.isArray(v)){
    const a = v.map(hlCanon);
    while(a.length && a[a.length-1] === undefined) a.pop();
    return a.length ? a.map(x => x === undefined ? null : x) : undefined;
  }
  if(typeof v === 'object'){
    const o = {};
    Object.keys(v).sort().forEach(k => { const c = hlCanon(v[k]); if(c !== undefined) o[k] = c; });
    return Object.keys(o).length ? o : undefined;
  }
  return v;
}
function hlEmpreinte(v){
  const s = JSON.stringify(hlCanon(v)) || '';
  let h = 5381;
  for(let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return s.length + ':' + (h >>> 0).toString(36);
}
function hlValeurServeur(cle, sous){ const v = hlServeur[cle]; return sous ? (v ? v[sous] : undefined) : v; }
function hlValeurLocale(cle, sous){
  const v = getJSON(cle, null);
  return sous ? ((v && v[sous] !== undefined) ? v[sous] : null) : v;
}
function hlNoterServeur(cle, sous, valeur){
  if(!sous){ hlServeur[cle] = valeur; return; }
  const o = (hlServeur[cle] && typeof hlServeur[cle] === 'object') ? hlServeur[cle] : {};
  if(valeur === null || valeur === undefined) delete o[sous]; else o[sous] = valeur;
  hlServeur[cle] = o;
}
// Remplace localement (mémoire + téléphone, sans envoi) la valeur d'une clé ou d'une sous-clé.
function hlAppliquerLocal(cle, sous, valeur){
  let v = valeur;
  if(sous){
    v = getJSON(cle, {}) || {};
    if(valeur === null || valeur === undefined) delete v[sous]; else v[sous] = valeur;
  }
  memoryCache[CACHE_PREFIX + cle] = v === undefined ? null : JSON.parse(JSON.stringify(v === undefined ? null : v));
  if(!sous && typeof hlParFiche === 'function' && hlParFiche(cle)) hlFichesLocales[cle] = hlCarteFiches(cle, v) || undefined;
  try { window.localStorage.setItem(CACHE_PREFIX + cle, JSON.stringify(v === undefined ? null : v)); } catch(e) {}
}

// --- Format des données échangées avec Firebase ---
// 1) Firebase refuse tout nom de clé contenant . # $ / [ ] (ou vide, ou caractère de
//    contrôle). Or certaines données utilisent directement des libellés lisibles comme
//    noms de champ (ex. "Gouvernorat / Zone", "Ville / Delegation" dans CHAQUE fiche
//    client du CRM MGT) : l'enregistrement échouait alors AVANT même l'envoi réseau —
//    c'est pour cela que les clients du CRM n'ont jamais pu être enregistrés sur le
//    serveur. Ces caractères sont remplacés à l'envoi par des équivalents autorisés
//    (formes Unicode « pleine chasse ») et remis à l'identique à la réception : le
//    reste de l'application voit toujours les libellés d'origine. Sans effet sur les
//    clés déjà valides (presque toutes).
// 2) Les données du CRM MGT (mgt_crm_*) sont envoyées d'un seul bloc de texte (JSON).
//    Ce CRM a été écrit pour un stockage qui rend EXACTEMENT ce qu'on lui donne, alors
//    que Firebase, en arborescence, supprime les listes vides et peut transformer une
//    liste en objet (source de plantages subtils à la relecture). Un seul bloc de texte
//    s'enregistre aussi bien plus vite que des centaines de milliers de petits champs.
const HL_TEXTE_JSON = '__gtm_json_v1:';
const HL_TEXTE_MAX_OCTETS = 9500000; // limite Firebase : 10 Mo par texte
const HL_VERS_FB = {'.':'．', '#':'＃', '$':'＄', '/':'／', '[':'［', ']':'］'};
const HL_DEPUIS_FB = {'．':'.', '＃':'#', '＄':'$', '／':'/', '［':'[', '］':']'};
const HL_CLE_VIDE = '∅';
const HL_RE_CLE_INTERDITE = /[.#$\/\[\]\u0000-\u001F\u007F]/;
const HL_RE_CLE_CODEE = /[．＃＄／［］␀-␟␡]/;
function hlCleVersFirebase(k){
  if(k === '') return HL_CLE_VIDE;
  if(!HL_RE_CLE_INTERDITE.test(k)) return k;
  let r = '';
  for(const ch of k){
    const c = ch.charCodeAt(0);
    r += HL_VERS_FB[ch] || (c < 32 ? String.fromCharCode(0x2400 + c) : (c === 127 ? '␡' : ch));
  }
  return r;
}
function hlCleDepuisFirebase(k){
  if(k === HL_CLE_VIDE) return '';
  if(!HL_RE_CLE_CODEE.test(k)) return k;
  let r = '';
  for(const ch of k){
    const c = ch.charCodeAt(0);
    r += HL_DEPUIS_FB[ch] || ((c >= 0x2400 && c <= 0x241F) ? String.fromCharCode(c - 0x2400) : (c === 0x2421 ? '\u007F' : ch));
  }
  return r;
}
// Convertit les NOMS de clés (jamais les valeurs) de toute l'arborescence. Ne recrée que
// les objets réellement modifiés : sur une donnée sans clé à convertir (presque toutes),
// la même référence est renvoyée telle quelle, sans copie.
function hlConvertirCles(v, conv){
  if(Array.isArray(v)){
    let copie = null;
    for(let i = 0; i < v.length; i++){
      const x = hlConvertirCles(v[i], conv);
      if(x !== v[i]){ if(!copie) copie = v.slice(); copie[i] = x; }
    }
    return copie || v;
  }
  if(v && typeof v === 'object'){
    const cles = Object.keys(v);
    let copie = null;
    for(let i = 0; i < cles.length; i++){
      const k = cles[i], nk = conv(k), x = hlConvertirCles(v[k], conv);
      if(!copie && (nk !== k || x !== v[k])){
        copie = {};
        for(let j = 0; j < i; j++) copie[cles[j]] = v[cles[j]];
      }
      if(copie) copie[nk] = x;
    }
    return copie || v;
  }
  return v;
}
function hlCleEnTexte(ref){ return !!ref && !ref.sous && typeof ref.cle === 'string' && ref.cle.indexOf('mgt_crm_') === 0; }
function hlOctets(s){
  if(s.length * 3 <= HL_TEXTE_MAX_OCTETS) return s.length; // forcément sous la limite
  try { return new TextEncoder().encode(s).length; } catch(e){ return s.length * 3; }
}
// Donnée prête à être envoyée. La forme JSON retire aussi ce que Firebase refuserait
// (valeurs "undefined", NaN…) — exactement comme ce qui est déjà gardé sur le téléphone.
function hlPourFirebase(valeur, ref){
  if(valeur === undefined || valeur === null) return null;
  const texte = JSON.stringify(valeur);
  if(texte === undefined) return null;
  if(hlCleEnTexte(ref) && hlOctets(texte) <= HL_TEXTE_MAX_OCTETS) return HL_TEXTE_JSON + texte;
  return hlConvertirCles(JSON.parse(texte), hlCleVersFirebase);
}
// Inverse exact, pour une valeur reçue de Firebase.
function hlDepuisFirebase(valeur){
  if(typeof valeur === 'string' && valeur.indexOf(HL_TEXTE_JSON) === 0){
    try { return JSON.parse(valeur.slice(HL_TEXTE_JSON.length)); }
    catch(e){ console.error('Donnée illisible reçue de Firebase :', e); return null; }
  }
  return hlConvertirCles(valeur, hlCleDepuisFirebase);
}
// Dernier bloc de texte connu pour chaque donnée envoyée en un seul bloc, avec sa valeur déjà
// décodée. Firebase renvoie TOUT le dossier à chaque changement, même d'une seule donnée :
// sans cela, chaque bloc (ex. 727 fiches client) était redécodé à chaque fois, et prenait une
// nouvelle identité en mémoire — le CRM ne pouvait donc pas savoir que rien n'avait changé et
// redessinait tous ses écrans. Un texte identique garde désormais exactement la même valeur.
const hlTexteConnu = {};
function hlMemoriserTexte(cle, texte, valeur){
  if(typeof texte === 'string' && valeur !== undefined && valeur !== null) hlTexteConnu[cle] = {texte, valeur};
}
// --- Données du CRM MGT rangées FICHE PAR FICHE (clients, historique) ---
// Avant : chaque liste était UN seul bloc de texte (958 Ko pour 730 clients) : modifier une fiche
// renvoyait tout le bloc à tous les appareils. Désormais chaque fiche est un enfant de la clé
// (mgt/mgt_crm_clients/<ID> = "__gtm_json_v1:{…}") : seule la fiche modifiée circule.
// Le reste de l'application et le CRM voient toujours un tableau, comme avant.
// L'ancien format (un seul bloc) reste lu ; il est converti à la première écriture.
const HL_PAR_FICHE = {mgt_crm_clients:'ID', mgt_crm_history:'id', mgt_crm_listing:'id',   // + Listing (catalogue d'articles)
  // GADH · Gestion des commandes : une fiche par enregistrement (saisies simultanées sur plusieurs appareils, hors ligne).
  gadh_gc_articles:'id', gadh_gc_fournisseurs:'id', gadh_gc_tarifs:'id', gadh_gc_demandes:'id', gadh_gc_offres:'id', gadh_gc_cmd_clients:'id', gadh_gc_cmd_fournisseurs:'id',
  gadh_gc_receptions:'id', gadh_gc_livraisons:'id', gadh_gc_mouvements:'id', gadh_gc_journal:'id', gadh_gc_sauvegardes:'id',
  // CRM MGT · messagerie interne (11/12/2026) : un message, un salon, un membre… = une fiche (personne n'efface le message d'un autre).
  mgt_chat_salons:'id', mgt_chat_membres:'id', mgt_chat_messages:'id', mgt_chat_lus:'id', mgt_chat_pieces:'id', mgt_chat_annuaire:'id'};
const hlFichesServeur = {};    // cle -> {cleFirebase: texte} tel que reçu du serveur ; null = ancien format
const hlFichesLocales = {};    // cle -> {cleFirebase: texte} de la dernière valeur en mémoire sur cet appareil
const hlFichesCache = {};      // cle -> {map:{k:{texte,valeur}}, tableau, sig}
const hlTextesDe = new WeakMap();
function hlParFiche(cle){ return Object.prototype.hasOwnProperty.call(HL_PAR_FICHE, cle); }
function hlCleFiche(cle, item){
  const id = item && typeof item === 'object' ? item[HL_PAR_FICHE[cle]] : undefined;
  return (id === undefined || id === null || id === '') ? null : hlCleVersFirebase(String(id));
}
function hlTexteFiche(item){ return HL_TEXTE_JSON + JSON.stringify(item); }
// {cleFirebase: texte} d'un tableau ; null si une fiche n'a pas d'identifiant ou s'il y a un doublon.
function hlCarteFiches(cle, tableau){
  if(!Array.isArray(tableau)) return null;
  const m = {};
  for(const it of tableau){ const k = hlCleFiche(cle, it); if(k === null || m[k] !== undefined) return null; m[k] = hlTexteFiche(it); }
  return m;
}
function hlFichesDepuisFirebase(cle, v, depuisServeur){
  const cache = hlFichesCache[cle] || (hlFichesCache[cle] = {map:{}, tableau:null, sig:''});
  // Firebase rend un objet dont les clés sont des nombres (ID « 1 », « 2 »…) sous forme de tableau, avec des cases vides : on les ignore.
  const cles = Object.keys(v || {}).filter(k => v[k] !== null && v[k] !== undefined), textes = {}, map = {};
  let change = !cache.tableau || cache.sig !== cles.join('|');
  const tableau = cles.map(k => {
    const brut = v[k], texte = typeof brut === 'string' ? brut : JSON.stringify(brut);
    textes[k] = texte;
    const c = cache.map[k];
    if(c && c.texte === texte){ map[k] = c; return c.valeur; }
    change = true;
    const valeur = (typeof brut === 'string' && brut.indexOf(HL_TEXTE_JSON) === 0) ? hlDepuisFirebase(brut) : hlConvertirCles(brut, hlCleDepuisFirebase);
    map[k] = {texte, valeur};
    return valeur;
  });
  if(depuisServeur) hlFichesServeur[cle] = textes;
  if(!change) return cache.tableau;   // rien n'a changé : même tableau (le CRM ne redessine pas)
  cache.map = map; cache.tableau = tableau; cache.sig = cles.join('|');
  hlTextesDe.set(tableau, textes);
  return tableau;
}
// Envoi d'une liste « fiche par fiche » : seules les fiches modifiées par CET appareil sont envoyées
// (comparaison avec la dernière valeur en mémoire ici, pas avec le serveur : on n'écrase jamais une fiche
// modifiée ailleurs entre-temps). ref.contreServeur (renvoi d'une écriture hors ligne, déjà vérifiée) :
// comparaison avec le serveur. Format inconnu ou ancien bloc : tout est écrit une fois au nouveau format.
function hlRequeteParFiche(chemin, cle, valeur, ref){
  const nouv = hlCarteFiches(cle, valeur), serveur = hlFichesServeur[cle];
  const base = (ref && ref.contreServeur) ? serveur : (hlFichesLocales[cle] || serveur);
  if(!nouv){ hlFichesLocales[cle] = undefined; return fbRootRef.child(chemin).set(hlPourFirebase(valeur, ref)); }
  hlFichesLocales[cle] = nouv;
  if(!serveur || !base) return fbRootRef.child(chemin).set(Object.keys(nouv).length ? Object.assign({}, nouv) : null);
  const maj = {}; let n = 0;
  Object.keys(nouv).forEach(k => { if(base[k] !== nouv[k]){ maj[k] = nouv[k]; n++; } });
  Object.keys(base).forEach(k => { if(nouv[k] === undefined && serveur[k] !== undefined){ maj[k] = null; n++; } });
  // Après confirmation, relire la liste (13/12/2026) : pendant l'envoi, les fiches ajoutées au même moment par
  // un autre appareil (ex. deux messages du chat envoyés à la même seconde) arrivent mais ne sont pas appliquées
  // tant que l'envoi est en attente ; sans relecture elles restaient invisibles jusqu'à la modification suivante.
  return n ? fbRootRef.child(chemin).update(maj).then(r => { setTimeout(() => hlResynchroniserParFiche(chemin, cle), 0); return r; }) : Promise.resolve();
}
function hlResynchroniserParFiche(chemin, cle){
  if(!fbRootRef) return;
  fbRootRef.child(chemin).once('value').then(snap => {
    const v = snap.val(), tab = (v && typeof v === 'object') ? hlFichesDepuisFirebase(cle, v, true) : [];
    if(hlClesEnAttente().has(cle)) return;           // un autre envoi est en cours : il relira à son tour
    if(hlTexteCanon(tab) === hlTexteCanon(getJSON(cle, null))) return;
    hlAppliquerLocal(cle, null, tab);
    if(typeof onFirebaseData === 'function') onFirebaseData();
  }).catch(() => {});
}
// --- Collections rangées en objet {id: fiche} (factures, employés) : écriture PAR FICHE ---
// Le format stocké ne change pas (toujours {id: fiche} dans Firebase) ; seule la façon d'écrire change :
// au lieu de remplacer toute la collection (le dernier poste qui enregistre effaçait les fiches modifiées
// au même moment par un autre poste), on n'envoie que les fiches ajoutées, modifiées ou supprimées par
// rapport à la dernière version connue du serveur (update). Deux personnes qui modifient deux factures
// différentes au même moment gardent donc toutes les deux leur modification.
const HL_PAR_CLE = {factures:1, gadh_factures:1, mgt_factures:1, employees:1, gadh_employees:1};
function hlParCle(cle){ return Object.prototype.hasOwnProperty.call(HL_PAR_CLE, cle); }
function hlTexteCanon(v){ const c = hlCanon(v); return c === undefined ? '' : JSON.stringify(c); }
function hlEstCarte(v){ return !!v && typeof v === 'object' && !Array.isArray(v); }
// Différences {cleFirebase: fiche | null} entre deux formes « prêtes pour Firebase » ; null = écrire tout.
function hlDiffParCle(envoi, baseEnvoi){
  if(!hlEstCarte(envoi) || !hlEstCarte(baseEnvoi)) return null;
  const maj = {};
  Object.keys(envoi).forEach(k => { if(hlTexteCanon(envoi[k]) !== hlTexteCanon(baseEnvoi[k])) maj[k] = envoi[k]; });
  Object.keys(baseEnvoi).forEach(k => { if(!(k in envoi)) maj[k] = null; });
  return maj;
}
function hlRequeteParCle(chemin, cle, valeur, ref, envoi){
  const base = hlValeurServeur(cle);
  if(!hlEstCarte(valeur) || !hlEstCarte(base) || typeof envoi === 'string') return fbRootRef.child(chemin).set(envoi);
  const maj = hlDiffParCle(envoi, hlPourFirebase(base, ref));
  if(maj === null) return fbRootRef.child(chemin).set(envoi);
  if(!Object.keys(maj).length) return Promise.resolve();
  // Après confirmation, relire la collection : le serveur peut contenir des fiches modifiées par un autre
  // poste pendant l'envoi (reçues mais pas affichées tant que l'envoi était en attente).
  return fbRootRef.child(chemin).update(maj).then(r => { setTimeout(() => hlResynchroniserCle(chemin, cle), 0); return r; });
}
function hlResynchroniserCle(chemin, cle){
  if(!fbRootRef) return;
  fbRootRef.child(chemin).once('value').then(snap => {
    const v = hlDepuisFirebase(snap.val());
    hlServeur[cle] = v;
    if(hlClesEnAttente().has(cle)) return;           // un autre envoi est en cours : il relira à son tour
    if(hlTexteCanon(v) === hlTexteCanon(getJSON(cle, null))) return;
    hlAppliquerLocal(cle, null, v);
    if(typeof onFirebaseData === 'function') onFirebaseData();
  }).catch(() => {});
}
function hlRequete(chemin, valeur, ref, envoi){
  if(ref && !ref.sous && hlParFiche(ref.cle)) return hlRequeteParFiche(chemin, ref.cle, valeur, ref);
  if(ref && !ref.sous && hlParCle(ref.cle)) return hlRequeteParCle(chemin, ref.cle, valeur, ref, envoi);
  if(ref && !ref.sous && hlEnFusion(ref.cle) && valeur && typeof window.gtmFusion3 === 'function') return hlRequeteFusion(chemin, ref.cle, valeur, ref);
  return fbRootRef.child(chemin).set(envoi);
}
// --- Document de configuration du suivi (articles, nomenclatures, commandes) : écriture par FUSION (23/12/2026) ---
// Transaction Firebase : la valeur du serveur est relue au moment de l'écriture ; seuls les éléments changés ici
// (par rapport à la version dont on est parti) y sont repris. Une session ancienne, ou une saisie faite hors ligne,
// ne peut donc plus remplacer les données récentes d'un autre appareil. Voir fusion-donnees.js.
const HL_BASE_FUSION = '__base_fusion';
const hlBases = {};
function hlEnFusion(cle){ return cle === 'suivi_d_cfg'; }
function hlBaseDe(cle){ return hlBases[cle] !== undefined ? hlBases[cle] : hlValeurServeur(cle); }
// Base gardée sur l'appareil tant qu'une écriture attend (reprise après fermeture de l'application hors ligne).
function hlGarderBase(cle){ if(hlLS(HL_BASE_FUSION, null)) return; const b = hlBaseDe(cle); if(b) hlLSset(HL_BASE_FUSION, {cle, base:b}); }
function hlOublierBase(){ try { window.localStorage.removeItem(CACHE_PREFIX + HL_BASE_FUSION); } catch(e) {} }
function hlRequeteFusion(chemin, cle, valeur, ref){
  const base = (ref && ref.baseFusion) || hlBaseDe(cle);
  if(!base) return fbRootRef.child(chemin).set(hlPourFirebase(valeur, ref));
  let resultat = valeur;
  return fbRootRef.child(chemin).transaction(cur => {
    const srv = cur === null || cur === undefined ? null : hlDepuisFirebase(cur);
    resultat = srv ? window.gtmFusion3(base, valeur, srv) : valeur;
    return hlPourFirebase(resultat, ref);
  }, undefined, false).then(() => ({hlFusion:resultat}));
}
// Après confirmation : la version du serveur devient la nouvelle base ; si elle contient aussi des changements
// d'un autre appareil, elle remplace la version affichée ici.
function hlFinFusion(cle, envoyee, resultat){
  if(Object.values(hlBoite()).some(e => e.cle === cle)){ hlBases[cle] = envoyee; return; }
  hlBases[cle] = resultat; hlOublierBase();
  if(!window.gtmMemeDonnee(getJSON(cle, null), resultat)){ hlAppliquerLocal(cle, null, resultat); if(typeof onFirebaseData === 'function') onFirebaseData(); }
}
// Pour un dossier entier reçu de Firebase ({cle: valeur, …}). depuisServeur : vrai pour les données
// du serveur, faux pour la copie locale (IndexedDB) — seule la première renseigne l'état du serveur.
function hlDossierDepuisFirebase(data, depuisServeur){
  const out = {};
  Object.keys(data || {}).forEach(k => {
    const cle = hlCleDepuisFirebase(k), v = data[k];
    if(hlParFiche(cle)){
      if(v && typeof v === 'object'){ out[cle] = hlFichesDepuisFirebase(cle, v, depuisServeur); return; }
      if(depuisServeur) hlFichesServeur[cle] = (v === null || v === undefined) ? {} : null;
    }
    if(typeof v === 'string' && v.indexOf(HL_TEXTE_JSON) === 0){
      const connu = hlTexteConnu[cle];
      if(connu && connu.texte === v){ out[cle] = connu.valeur; return; }
      const val = hlDepuisFirebase(v);
      hlMemoriserTexte(cle, v, val);
      out[cle] = val;
      return;
    }
    out[cle] = hlDepuisFirebase(v);
  });
  if(depuisServeur) Object.keys(HL_PAR_FICHE).forEach(c => { if(!(hlCleVersFirebase(c) in (data || {})) && hlFichesServeur[c] === undefined) hlFichesServeur[c] = {}; });
  return out;
}
// Identifiant de la valeur actuellement en mémoire pour une clé : change dès que la donnée est
// remplacée, reste le même tant qu'elle ne l'est pas (sert au CRM MGT à éviter de tout
// redessiner quand Firebase lui renvoie des données identiques à celles déjà affichées).
const hlIdentites = new WeakMap();
let hlIdentiteSuivante = 1;
window.gtmVersionDonnee = function(key){
  const v = memoryCache[CACHE_PREFIX + key];
  if(v === undefined) return 'u';
  if(v === null || typeof v !== 'object') return 'p:' + typeof v + ':' + String(v).slice(0, 60);
  let n = hlIdentites.get(v);
  if(!n){ n = hlIdentiteSuivante++; hlIdentites.set(v, n); }
  return 'o' + n;
};

// --- Écriture vers Firebase (point unique) ---
// ref = {cle, sous} : où se trouve la valeur localement (sous = sous-clé, ex. une
// fiche client dans mgt_clients).
function hlEcrire(chemin, valeur, ref){
  if(!firebaseConfigured()) return;
  const boite = hlBoite();
  const e = boite[chemin] || {cle: ref.cle, sous: ref.sous || null, base: hlEmpreinte(hlValeurServeur(ref.cle, ref.sous)), ts: Date.now(), n: 0};
  e.n = (e.n || 0) + 1;
  e.ts = Date.now();
  boite[chemin] = e;
  hlLSset(HL_BOITE, boite);
  const n = e.n;
  hlMajBadge();
  if(!ref.sous && hlEnFusion(ref.cle)) hlGarderBase(ref.cle);
  if(!firebaseReady || !fbRootRef) return;
  let requete;
  try {
    const envoi = hlPourFirebase(valeur, ref);
    // ref.memoire : l'appelant garantit que la mémoire de l'app contient déjà exactement
    // cette valeur (setJSON) — on retient l'association texte -> valeur (voir hlTexteConnu).
    if(ref && ref.memoire && typeof envoi === 'string' && !hlParFiche(ref.cle)) hlMemoriserTexte(ref.cle, envoi, memoryCache[CACHE_PREFIX + ref.cle]);
    requete = hlRequete(chemin, valeur, ref, envoi);
  } catch(err){
    // Donnée refusée AVANT l'envoi (format) : la renvoyer plus tard échouerait exactement
    // de la même façon. Sans ce filet, l'erreur remontait jusqu'à l'écran appelant
    // (enregistrement interrompu) — et quand elle survenait pendant la réception des
    // données au démarrage, elle interrompait toute la mise à jour de l'écran.
    console.error('Erreur de synchronisation Firebase (donnée refusée avant envoi) :', chemin, err);
    const b = hlBoite(); delete b[chemin]; hlLSset(HL_BOITE, b);
    showToast('⚠️ Enregistrement impossible : format de donnée refusé par le serveur');
    hlMajBadge();
    return;
  }
  requete.then(function(res){
    const envoyee = valeur;
    if(res && res.hlFusion !== undefined) valeur = res.hlFusion;
    const b = hlBoite();
    if(b[chemin]){
      if(b[chemin].n === n) delete b[chemin];
      else b[chemin].base = hlEmpreinte(valeur); // une écriture plus récente reste à confirmer : le serveur a maintenant celle-ci
      hlLSset(HL_BOITE, b);
    }
    hlNoterServeur(ref.cle, ref.sous, valeur);
    if(res && res.hlFusion !== undefined) hlFinFusion(ref.cle, envoyee, valeur);
    // Stock (23/12/2026) : les mouvements d'un autre appareil reçus pendant l'attente n'étaient pas repris (la version locale restait
    // affichée jusqu'à la modification suivante). Une fois tout confirmé, la version complète du serveur est affichée.
    if(ref.sous && /^stk_/.test(ref.cle) && hlEstCarte(hlServeur[ref.cle]) && !Object.values(hlBoite()).some(e => e.cle === ref.cle) && hlTexteCanon(hlServeur[ref.cle]) !== hlTexteCanon(getJSON(ref.cle, null))){
      hlAppliquerLocal(ref.cle, null, hlServeur[ref.cle]); if(typeof onFirebaseData === 'function') onFirebaseData();
    }
    hlMajBadge();
  }).catch(function(err){
    console.error('Erreur de synchronisation Firebase :', err);
    if(err && /permission/i.test(String(err.code || err.message || ''))){
      const b = hlBoite(); delete b[chemin]; hlLSset(HL_BOITE, b); // refus définitif : inutile de réessayer
      // stock et configuration du suivi : l'écran revient à la version du serveur (une écriture refusée n'est pas affichée comme faite)
      if(/^stk_/.test(ref.cle) || hlEnFusion(ref.cle)){
        const srv = hlValeurServeur(ref.cle, ref.sous); if(hlEnFusion(ref.cle)) hlOublierBase();
        if(srv !== undefined || ref.sous){ hlAppliquerLocal(ref.cle, ref.sous, srv === undefined ? null : srv); if(typeof onFirebaseData === 'function') onFirebaseData(); }
      }
      showToast('⚠️ Enregistrement refusé par le serveur (droits insuffisants)');
    } else {
      showToast('⚠️ Non synchronisé (vérifiez la connexion)');
    }
    hlMajBadge();
  });
}

// --- Écriture confirmée (ex. un import) : UNE SEULE requête réseau, avec délai ---
// Utilisée quand l'appelant a besoin de savoir si le serveur a bien reçu la donnée.
// Important : elle ne fait PAS une deuxième requête séparée en plus de l'écriture
// normale — pour les plus grosses données (ex. des centaines de fiches client),
// envoyer deux fois la même chose en même temps double le temps de transfert et
// rend un délai dépassé bien plus probable alors que la connexion est bonne.
function hlEcrireConfirme(chemin, valeur, ref, timeoutMs){
  if(!firebaseConfigured()) return Promise.resolve({ok:true});
  const boite = hlBoite();
  const e = boite[chemin] || {cle: ref.cle, sous: ref.sous || null, base: hlEmpreinte(hlValeurServeur(ref.cle, ref.sous)), ts: Date.now(), n: 0};
  e.n = (e.n || 0) + 1;
  e.ts = Date.now();
  boite[chemin] = e;
  hlLSset(HL_BOITE, boite);
  const n = e.n;
  hlMajBadge();
  if(!firebaseReady || !fbRootRef) return Promise.resolve({ok:true});
  const t0 = Date.now();
  // set() peut lever une erreur IMMÉDIATEMENT (avant même d'envoyer quoi que ce soit au
  // réseau), par exemple si la donnée contient une valeur "undefined" quelque part —
  // sans ce filet, ce genre d'erreur remontait jusqu'à l'écran comme un vague "problème
  // de connexion", alors que la connexion n'y était pour rien et que la vraie cause
  // (visible ci-dessous) restait invisible.
  let requete;
  try {
    const envoi = hlPourFirebase(valeur, ref);
    if(ref && ref.memoire && typeof envoi === 'string' && !hlParFiche(ref.cle)) hlMemoriserTexte(ref.cle, envoi, memoryCache[CACHE_PREFIX + ref.cle]);
    requete = hlRequete(chemin, valeur, ref, envoi);
  } catch(err){
    const b = hlBoite(); delete b[chemin]; hlLSset(HL_BOITE, b); hlMajBadge();
    console.error('Erreur de synchronisation Firebase (immédiate) :', err);
    const msg = (err && err.message) || String(err);
    return Promise.resolve({ok:false, raison:"Refusé avant l'envoi : " + msg});
  }
  // Nettoyage normal de la boîte d'attente dès que le serveur répond VRAIMENT —
  // même si notre délai ci-dessous s'est déjà écoulé entre-temps (la requête
  // réseau n'est jamais annulée, on se contente de ne plus attendre sa réponse
  // pour ce qu'on renvoie à l'appelant).
  requete.then(function(){
    const b = hlBoite();
    if(b[chemin]){
      if(b[chemin].n === n) delete b[chemin];
      else b[chemin].base = hlEmpreinte(valeur);
      hlLSset(HL_BOITE, b);
    }
    hlNoterServeur(ref.cle, ref.sous, valeur);
    hlMajBadge();
  }).catch(function(err){
    if(err && /permission/i.test(String(err.code || err.message || ''))){
      const b = hlBoite(); delete b[chemin]; hlLSset(HL_BOITE, b);
    }
    hlMajBadge();
  });
  return hlAvecDelai(requete, timeoutMs || 35000).then(function(){
    return {ok:true};
  }).catch(function(err){
    if(err && err.hlDelai){
      const etat = hlConnecte === true ? "l'application se croyait en ligne" : (hlConnecte === false ? "l'application se savait hors ligne" : "état de connexion inconnu");
      return {ok:false, raison:"Pas de confirmation du serveur après " + Math.round((Date.now()-t0)/1000) + "s (" + etat + "). Vérifiez votre connexion internet (essayez de changer de Wi-Fi/4G) puis réessayez."};
    }
    console.error('Erreur de synchronisation Firebase :', err);
    const msg = (err && (err.message || err.code)) || String(err);
    if(/permission/i.test(msg)) return {ok:false, raison:"Refusé par le serveur : droits insuffisants sur ce compte pour enregistrer dans MGT."};
    return {ok:false, raison:"Refusé par le serveur : " + msg};
  });
}
window.hlEcrireConfirme = hlEcrireConfirme;

// Avant toute écriture : les vraies données du dossier doivent être en mémoire,
// sinon on écraserait le serveur avec une base vide ou incomplète.
// Garde-fou (17/12/2026) : EN LIGNE, tant que les données du serveur pour cette clé ne sont pas arrivées depuis
// l'ouverture, on n'écrit pas : l'écran montre encore la copie locale, peut-être ancienne, et l'enregistrer
// écraserait les saisies faites entre-temps sur un autre appareil (ex. une journée de rendement entière).
// Hors ligne, la copie locale reste utilisable comme avant. Au-delà de 90 s sans réponse, on n'insiste plus.
function hlAttenteServeur(key){
  if(hlConnecte === false || (typeof navigator !== 'undefined' && navigator.onLine === false)) return false;
  if(typeof fbSourcesEcoutees === 'undefined' || typeof fbSourcesRecues === 'undefined') return false;
  const d = (typeof firebaseDossierDe === 'function') ? firebaseDossierDe(key) : null; if(!d) return false;
  const sources = Array.from(fbSourcesEcoutees).filter(s => (s === d || String(s).indexOf(d + '|') === 0) && (s === d || typeof firebaseSourceCouvre !== 'function' || firebaseSourceCouvre(s, key)));
  if(!sources.length || sources.some(s => fbSourcesRecues.has(s))) return false;
  const depuis = Math.min(...sources.map(s => (typeof fbEcouteDepuis !== 'undefined' && fbEcouteDepuis[s]) || 0));
  return Date.now() - depuis < 90000;
}
function hlEcritureAutorisee(key){
  if(!firebaseConfigured() || !currentUser) return true;
  if(typeof isPortail === 'function' && isPortail()) return true;
  if(hlCleChargee(key) && hlAttenteServeur(key)){
    if(Date.now() - hlDernierToastBlocage > 4000){
      hlDernierToastBlocage = Date.now();
      showToast("Mise à jour des données en cours… Réessayez dans quelques secondes (rien n'a été enregistré).");
    }
    return false;
  }
  if(hlCleChargee(key)) return true;
  if(Date.now() - hlDernierToastBlocage > 8000){
    hlDernierToastBlocage = Date.now();
    showToast("Données pas encore chargées sur cet appareil : connexion internet nécessaire pour enregistrer.");
  }
  return false;
}
// Même vérification que hlEcritureAutorisee, mais SANS déclencher de message —
// pour qu'une page comme le module MGT (dans son propre cadre) puisse ATTENDRE
// que les données soient prêtes avant d'écrire, au lieu de découvrir après coup
// qu'un enregistrement (ex. un import de centaines de clients) a été ignoré.
window.gtmDonneesPretes = function(key){
  if(!firebaseConfigured() || !currentUser) return true;
  if(typeof isPortail === 'function' && isPortail()) return true;
  return hlCleChargee(key);
};

// --- Réception des données d'un dossier (serveur ou copie locale) ---
// Une écriture restée sans réponse du serveur depuis longtemps (ex. une
// coupure en plein envoi, un onglet resté ouvert des heures) ne doit plus
// bloquer indéfiniment l'affichage des vraies données du serveur : passé ce
// délai, on arrête de la considérer "en cours" pour l'affichage (elle reste
// quand même dans la boîte pour être réessayée au prochain démarrage).
const HL_ATTENTE_MAX_MS = 90000;
function hlClesEnAttente(){
  const s = new Set();
  const maintenant = Date.now();
  Object.values(hlBoite()).forEach(e => { if((maintenant - (e.ts || 0)) < HL_ATTENTE_MAX_MS) s.add(e.cle); });
  return s;
}
function hlRecevoirDossier(dossier, data, depuisServeur, copie){
  const enAttente = hlClesEnAttente();
  Object.keys(data || {}).forEach(k => {
    hlServeur[k] = data[k];
    if(enAttente.has(k)) return; // tant que l'envoi n'est pas confirmé, la version locale reste affichée
    memoryCache[CACHE_PREFIX + k] = data[k];
    if(hlEnFusion(k)) hlBases[k] = data[k];
    if(hlParFiche(k)) hlFichesLocales[k] = (data[k] && hlTextesDe.get(data[k])) || (Array.isArray(data[k]) ? hlCarteFiches(k, data[k]) || undefined : undefined);
  });
  hlDossiersCharges.add(dossier);
  // Source partielle (« tek|cle|employees ») : le dossier n'est pas marqué entièrement chargé.
  if(depuisServeur){
    hlTraiterDemarrage(dossier);
    // Copie locale : seules les clés reçues sont réécrites (le dossier entier seulement au premier chargement).
    hlSauverCopie(dossier, copie || data, copie ? Object.keys(data || {}) : null);
  }
}
// Clé supprimée dans Firebase par un autre appareil (child_removed).
function hlOublierCle(k){
  if(hlClesEnAttente().has(k)) return;
  delete hlServeur[k]; delete memoryCache[CACHE_PREFIX + k]; delete hlFichesLocales[k];
}
function hlCheminDansDossier(chemin, dossier){
  const [base, type, val] = String(dossier).split('|');
  if(!(chemin === base || chemin.indexOf(base + '/') === 0)) return false;
  if(!type) return true;
  const cle = hlCleDepuisFirebase(chemin.slice(base.length + 1).split('/')[0]);
  if(type === 'avant') return cle < val;
  if(type === 'apres') return cle > val;
  if(type === 'entre'){ const [a, b] = val.split('~'); return cle > a && cle < b; }
  return type === 'cle' ? cle === val : cle.indexOf(val) === 0;
}
// La clé est-elle déjà chargée (dossier entier ou source qui la couvre) ?
function hlCleChargee(key){
  const d = (typeof firebaseDossierDe === 'function') ? firebaseDossierDe(key) : null;
  if(!d || hlDossiersCharges.has(d)) return true;
  return Array.from(hlDossiersCharges).some(s => String(s).indexOf(d + '|') === 0 && (typeof firebaseSourceCouvre !== 'function' || firebaseSourceCouvre(s, key)));
}
// Écritures restées en attente à l'ouverture : renvoi, ou conflit si la donnée
// a été modifiée ailleurs entre-temps.
function hlTraiterDemarrage(dossier){
  if(!hlBoiteDemarrage) return;
  const chemins = Object.keys(hlBoiteDemarrage).filter(c => hlCheminDansDossier(c, dossier));
  if(!chemins.length) return;
  let nbConflits = 0, nbRenvois = 0;
  chemins.forEach(chemin => {
    const e = hlBoite()[chemin] || hlBoiteDemarrage[chemin];
    delete hlBoiteDemarrage[chemin];
    const srv = hlValeurServeur(e.cle, e.sous), loc = hlValeurLocale(e.cle, e.sous);
    const hS = hlEmpreinte(srv), hL = hlEmpreinte(loc);
    if(hS === hL){
      const b = hlBoite(); delete b[chemin]; hlLSset(HL_BOITE, b);
    } else if(!e.sous && hlEnFusion(e.cle) && loc && (hlLS(HL_BASE_FUSION, null) || {}).cle === e.cle){
      nbRenvois++;   // les changements faits hors ligne sont ajoutés à la version actuelle du serveur
      hlEcrire(chemin, loc, Object.assign({}, e, {baseFusion: hlLS(HL_BASE_FUSION, {}).base}));
    } else if(hS === e.base){
      nbRenvois++;
      hlEcrire(chemin, loc, Object.assign({}, e, {contreServeur: true}));
    } else {
      nbConflits++;
      const c = hlConflits();
      c.push({chemin, cle: e.cle, sous: e.sous || null, locale: loc === undefined ? null : loc, serveur: srv === undefined ? null : srv, dateLocale: e.ts, ts: Date.now()});
      hlLSset(HL_CONFLITS, c);
      const b = hlBoite(); delete b[chemin]; hlLSset(HL_BOITE, b);
      hlAppliquerLocal(e.cle, e.sous, srv === undefined ? null : srv);
    }
  });
  if(nbRenvois) showToast(`${nbRenvois} modification(s) faite(s) hors ligne envoyée(s)`);
  if(nbConflits) setTimeout(() => showToast(`⚠️ ${nbConflits} modification(s) hors ligne en conflit : touchez le badge de synchronisation`), 2700);
  hlMajBadge();
}

// --- Copie locale des données (IndexedDB), par compte ---
// Depuis le 15/12/2026 (audit de performance), une entrée PAR CLÉ (magasin « cles ») : une modification reçue
// ne réécrit que la clé concernée, plus tout le dossier (2,8 Mo pour MGT). L'ancien magasin « dossiers » (un
// enregistrement par dossier) est seulement relu, pour reprendre les copies faites avant cette version.
let hlDbPromesse = null;
function hlDb(){
  if(!hlDbPromesse) hlDbPromesse = new Promise((res, rej) => {
    try {
      const r = indexedDB.open('gtm-hors-ligne', 2);
      r.onupgradeneeded = () => {
        if(!r.result.objectStoreNames.contains('dossiers')) r.result.createObjectStore('dossiers');
        if(!r.result.objectStoreNames.contains('cles')) r.result.createObjectStore('cles');
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    } catch(e) { rej(e); }
  });
  return hlDbPromesse;
}
function hlIdb(mode, fn, magasin){
  return hlDb().then(db => new Promise((res, rej) => {
    const nom = magasin || 'dossiers', tx = db.transaction(nom, mode);
    const req = fn(tx.objectStore(nom));
    tx.oncomplete = () => res(req ? req.result : undefined);
    tx.onerror = () => rej(tx.error);
    tx.onabort = () => rej(tx.error);
  }));
}
function hlCleCopie(dossier){ return (currentUser ? currentUser.uid : '?') + '|' + FIREBASE_PATH + '|' + dossier; }
const hlPlage = base => IDBKeyRange.bound(base + '|', base + '|￿');
// Écritures en attente par dossier : {complet:{…}|null, cles:Set, base} — regroupées toutes les 1,5 s.
const hlCopiesEnCours = {};
function hlSauverCopie(dossier, data, clesChangees, supprimee){
  if(!currentUser || !currentUser.uid) return;
  const base = hlCleCopie(dossier);
  const e = hlCopiesEnCours[base] || (hlCopiesEnCours[base] = {complet:null, cles:new Set(), suppr:new Set(), data:null, timer:null});
  e.data = data;
  if(supprimee !== undefined){ e.suppr.add(supprimee); e.cles.delete(supprimee); }
  else if(clesChangees) clesChangees.forEach(k => { e.cles.add(k); e.suppr.delete(k); });
  else e.complet = true;
  clearTimeout(e.timer);
  e.timer = setTimeout(() => hlEcrireCopie(base, e), 1500);
}
// Correction 17/12/2026 : sur téléphone, les minuteries s'arrêtent dès que l'application passe en
// arrière-plan ; si elle est ensuite fermée, la copie locale ne contenait pas les dernières saisies.
// On écrit donc tout de suite les copies en attente quand l'application est cachée ou fermée.
function hlViderCopies(){
  Object.keys(hlCopiesEnCours).forEach(base => { const e = hlCopiesEnCours[base]; if(!e) return; clearTimeout(e.timer); hlEcrireCopie(base, e); });
}
if(typeof document !== 'undefined'){
  document.addEventListener('visibilitychange', () => { if(document.visibilityState === 'hidden') hlViderCopies(); });
  window.addEventListener('pagehide', hlViderCopies);
}
function hlEcrireCopie(base, e){
  delete hlCopiesEnCours[base];
  const data = e.data || {}, ts = Date.now();
  if(e.complet){
    // Dossier entier : toutes ses clés, et retrait de celles qui n'existent plus.
    hlIdb('readwrite', st => {
      const r = st.getAllKeys(hlPlage(base));
      r.onsuccess = () => {
        const garder = new Set(Object.keys(data).map(k => base + '|' + k));
        (r.result || []).forEach(k => { if(!garder.has(k)) st.delete(k); });
        Object.keys(data).forEach(k => st.put({v: data[k], ts}, base + '|' + k));
        st.put({v: true, ts}, base + '|');   // marque : copie complète présente
      };
      return r;
    }, 'cles').catch(err => console.warn('Copie locale impossible', err));
    return;
  }
  hlIdb('readwrite', st => {
    e.cles.forEach(k => { if(data[k] === undefined) st.delete(base + '|' + k); else st.put({v: data[k], ts}, base + '|' + k); });
    e.suppr.forEach(k => st.delete(base + '|' + k));
    return null;
  }, 'cles').catch(err => console.warn('Copie locale impossible', err));
}
// Copie d'un dossier : nouveau format (par clé), sinon l'ancien enregistrement du dossier entier.
function hlLireCopie(dossier){
  const base = hlCleCopie(dossier);
  return hlIdb('readonly', st => {
    const res = {cles: null, vals: null};
    const rk = st.getAllKeys(hlPlage(base)), rv = st.getAll(hlPlage(base));
    rk.onsuccess = () => { res.cles = rk.result; }; rv.onsuccess = () => { res.vals = rv.result; };
    return {get result(){ return res; }};
  }, 'cles').then(res => {
    const ks = (res && res.cles) || [];
    if(ks.length){
      const data = {}; let complet = false;
      ks.forEach((k, i) => { const cle = String(k).slice(base.length + 1); if(cle === '') complet = true; else data[cle] = res.vals[i].v; });
      if(complet || Object.keys(data).length) return {data};
    }
    return hlIdb('readonly', st => st.get(base));
  });
}
function hlAvecDelai(promesse, ms){
  return Promise.race([promesse, new Promise((_, rej) => setTimeout(() => { const e = new Error('délai dépassé'); e.hlDelai = true; rej(e); }, ms))]);
}
function hlDossiersAttendus(){
  const d = (typeof firebaseDossiersLisibles === 'function') ? firebaseDossiersLisibles().slice() : [];
  // Copies locales aussi pour les clés chargées à la demande (CRM MGT utilisable hors ligne).
  if(typeof firebaseSourcesALaDemande === 'function') firebaseSourcesALaDemande().forEach(x => d.push(x));
  if(typeof isGroupe === 'function' && isGroupe()) d.push('users_v2');
  return d;
}
// Au démarrage : recharge la dernière copie locale de chaque dossier lisible.
async function hlChargerCopies(){
  hlBoiteDemarrage = JSON.parse(JSON.stringify(hlBoite()));
  if(!firebaseConfigured() || !currentUser || !currentUser.uid) return;
  const dossiers = hlDossiersAttendus();
  const lire = d => hlAvecDelai(hlLireCopie(d), 3000).catch(() => null);
  await Promise.all(dossiers.map(d => lire(d).then(async rec => {
    let donnees = rec && rec.data;
    // Pas encore de copie pour une source découpée (ex. « mgt|avant|… » après la mise à jour du
    // chargement à la demande) : on reprend la part qui la concerne dans l'ancienne copie du dossier entier.
    const base = String(d).split('|')[0];
    if(!donnees && base !== d && typeof firebaseSourceCouvre === 'function'){
      // Anciennes formes : dossier entier, ou découpé autour de la liste du CRM (avant le 15/12/2026).
      const anciens = [base, base + '|avant|mgt_crm_listing', base + '|apres|mgt_crm_listing'].filter(x => x !== d);
      for(const nom of anciens){
        const ancien = await lire(nom);
        if(ancien && ancien.data){ donnees = donnees || {}; Object.keys(ancien.data).forEach(k => { if(firebaseSourceCouvre(d, hlCleDepuisFirebase(k))) donnees[k] = ancien.data[k]; }); }
      }
      if(donnees && !Object.keys(donnees).length) donnees = null;
    }
    if(donnees && !hlDossiersCharges.has(d)) hlRecevoirDossier(d, hlDossierDepuisFirebase(donnees, false), false);
  }).catch(() => {})));
}
function hlOublierCompte(uid){
  try { window.localStorage.removeItem(CACHE_PREFIX + HL_PROFIL + uid); } catch(e) {}
  hlIdb('readwrite', st => { const prefixe = uid + '|'; const r = st.getAllKeys(); r.onsuccess = () => (r.result || []).forEach(k => { if(String(k).indexOf(prefixe) === 0) st.delete(k); }); return r; }).catch(() => {});
  hlIdb('readwrite', st => { st.delete(IDBKeyRange.bound(uid + '|', uid + '|\uffff')); return null; }, 'cles').catch(() => {});
}

// --- Profil mémorisé (démarrage immédiat, même sans réseau) ---
function hlProfilMemorise(uid){ return hlLS(HL_PROFIL + uid, null); }
function hlMemoriserProfil(uid, profile){ hlLSset(HL_PROFIL + uid, profile); }
function hlRafraichirProfil(fbUser, ancien){
  if(!firebaseReady || !fbRootRef) return;
  fbRootRef.child('users_v2/' + fbUser.uid).once('value').then(function(snap){
    if(!currentUser || currentUser.uid !== fbUser.uid) return;
    const p = snap.val();
    if(!p || p.desactive === true){ hlOublierCompte(fbUser.uid); forceLocalLogout(); renderLogin(p ? "Ce compte est désactivé. Contactez l'administrateur." : "Ce compte n'a plus accès à l'application. Contactez le responsable."); return; }
    if(hlEmpreinte(p) === hlEmpreinte(ancien)) return;
    hlMemoriserProfil(fbUser.uid, p);
    currentUser = profilVersUtilisateur(fbUser, p);
    try { window.sessionStorage.setItem(CACHE_PREFIX+'user', JSON.stringify(currentUser)); } catch(e) {}
    showToast('Vos accès ont été mis à jour');
    detachFirebaseDataListeners();
    attachFirebaseDataListeners();
    enterApp();
  }).catch(function(){});
}

// --- État de la connexion ---
function hlSurveillerConnexion(){
  if(!firebaseReady || typeof firebase === 'undefined') return;
  try {
    firebase.database().ref('.info/connected').on('value', function(s){
      const c = s.val() === true;
      if(c){
        if(hlConnecte !== true){
          const depuis = hlHorsLigneDepuis || hlLS(HL_ENLIGNE, null);
          hlDureeHorsLigne = depuis ? Date.now() - depuis : 0;
          hlReconnecteA = Date.now();
          // Après une longue coupure, la première vérification de session peut
          // trouver la session nettoyée par un autre appareil : on la tolère une fois.
          hlVerifSessionApresAbsence = hlDureeHorsLigne > (SESSION_STALE_MS - 60000);
          clearTimeout(hlVerifTimer);
          hlVerifTimer = setTimeout(() => { hlVerifSessionApresAbsence = false; }, 20000);
        }
        hlHorsLigneDepuis = null;
        hlLSset(HL_ENLIGNE, Date.now());
      } else {
        if(hlConnecte === null) return; // au démarrage, Firebase dit « non connecté » le temps de se connecter
        if(hlConnecte === true) hlHorsLigneDepuis = Date.now();
      }
      hlConnecte = c;
      hlMajBadge();
    });
  } catch(e) { console.warn('Suivi de connexion indisponible', e); }
  setInterval(() => { if(hlConnecte) hlLSset(HL_ENLIGNE, Date.now()); }, 30000);
  // Reconnexion forcée (11/12/2026) : sur téléphone, après des heures en arrière-plan, la connexion
  // Firebase peut rester « hors ligne » alors qu'Internet marche (attente de plus en plus longue entre
  // deux essais). Au retour sur l'application, au retour du réseau, puis toutes les 20 s tant que
  // l'appareil a Internet mais que Firebase ne répond pas : nouvelle connexion immédiate.
  function hlRelancer(){
    if(hlConnecte !== false || (typeof navigator !== 'undefined' && navigator.onLine === false)) return;
    try { const db = firebase.database(); db.goOffline(); db.goOnline(); } catch(e) {}
  }
  window.addEventListener('online', () => setTimeout(hlRelancer, 500));
  document.addEventListener('visibilitychange', () => { if(document.visibilityState === 'visible') setTimeout(hlRelancer, 800); });
  setInterval(hlRelancer, 20000);
  setTimeout(() => {
    if(hlConnecte === null){ hlConnecte = false; hlHorsLigneDepuis = hlLS(HL_ENLIGNE, null) || Date.now(); hlMajBadge(); }
  }, 4000);
}
// Une session supprimée pendant une longue coupure (nettoyage automatique des
// sessions inactives depuis 30 min par les autres appareils) : on la recrée au
// lieu de déconnecter la personne.
function hlSessionPerdueParAbsence(){
  if(!hlVerifSessionApresAbsence) return false;
  hlVerifSessionApresAbsence = false; // une seule fois : une vraie déconnexion par l'administrateur reste effective
  return true;
}

// --- Affichage : badge + bandeau ---
function hlEtat(){
  if(!firebaseConfigured() || !currentUser) return null;
  const nAtt = hlNbAttente(), nConf = hlConflits().length;
  let r = null;
  if(hlConnecte === false) r = {cls:'sync-off', txt: 'Hors ligne' + (nAtt ? ` · ${nAtt} en attente` : ''), n: nAtt || ''};
  else if(nAtt && hlConnecte) r = {cls:'sync-connecting', txt: `Envoi… (${nAtt})`, n: nAtt};
  if(nConf){
    r = r || {cls:'sync-error', txt:'Synchronisé', n:''};
    r.cls = 'sync-error';
    r.txt += ` · ⚠ ${nConf} conflit(s)`;
    r.n = '⚠';
  }
  return r;
}
function hlMajBadge(){
  if(typeof setSyncBadge === 'function') setSyncBadge(hlDernierEtatBadge, true);
  hlMajBandeau();
  if(typeof stockAttenteNotifier === 'function') stockAttenteNotifier();
}
function hlMajBandeau(){
  let b = document.getElementById('hl-bandeau');
  const nAtt = hlNbAttente(), nConf = hlConflits().length;
  let txt = '';
  if(currentUser && firebaseConfigured()){
    if(nConf) txt = `⚠ ${nConf} modification(s) faite(s) hors ligne à vérifier — toucher ici`;
    else if(hlConnecte === false) txt = 'Hors ligne' + (nAtt ? ` — ${nAtt} enregistrement(s) en attente d'envoi` : ' — vos saisies seront envoyées au retour du réseau');
  }
  if(!txt){ if(b) b.remove(); return; }
  if(!b){
    b = document.createElement('div');
    b.id = 'hl-bandeau';
    b.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:calc(78px + env(safe-area-inset-bottom));z-index:900;max-width:92vw;padding:7px 14px;border-radius:20px;font-size:12px;font-weight:700;box-shadow:0 4px 14px rgba(0,0,0,.18);cursor:pointer;text-align:center;';
    b.onclick = () => { if(hlConflits().length) hlOuvrirConflits(); };
    document.body.appendChild(b);
  }
  b.style.background = nConf ? 'var(--bad-bg, #FCEAEA)' : '#1F2937';
  b.style.color = nConf ? 'var(--bad, #D64545)' : '#fff';
  b.textContent = txt;
}

// --- Conflits : choisir la version à garder ---
function hlLibelleCle(c){
  const noms = {cmd_commandes:'Liste des commandes', mgt_clients:'Fiches clients MGT', ops_history:'Postes opératrices'};
  let base = noms[c.cle] || c.cle;
  if(/^prod_\d{4}-\d{2}-\d{2}$/.test(c.cle)) base = 'Saisie rendement du ' + c.cle.slice(5).split('-').reverse().join('/');
  else if(/^cmd_saisies_/.test(c.cle)) base = 'Saisies de production d\'une commande';
  else if(/^cmd_embjournal_/.test(c.cle)) base = 'Emballage d\'une commande';
  return base + (c.sous ? ` (${c.sous})` : '');
}
function hlOuvrirConflits(){
  const liste = hlConflits();
  let z = document.getElementById('hl-conflits');
  if(z) z.remove();
  if(!liste.length){ showToast('Aucun conflit'); return; }
  z = document.createElement('div');
  z.id = 'hl-conflits';
  z.style.cssText = 'position:fixed;inset:0;z-index:1000;background:rgba(0,0,0,.45);display:flex;align-items:flex-end;justify-content:center;';
  z.innerHTML = `<div style="background:var(--surface,#fff);color:var(--ink,#111);width:100%;max-width:560px;max-height:85vh;overflow:auto;border-radius:16px 16px 0 0;padding:16px;">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;"><b style="font-size:15px;">Modifications hors ligne en conflit</b>
      <button class="btn btn-ghost" style="padding:5px 10px;font-size:12px;" onclick="document.getElementById('hl-conflits').remove()">Fermer</button></div>
    <p style="font-size:12px;color:var(--ink-soft,#555);margin:0 0 10px;">Ces données ont été modifiées sur cet appareil sans réseau, et quelqu'un d'autre les a aussi modifiées entre-temps. C'est la version du serveur qui est affichée ; la vôtre est gardée ici. Choisissez celle à conserver.</p>
    ${liste.map((c, i) => `<div style="border:1px solid var(--border,#ddd);border-radius:10px;padding:10px;margin-bottom:8px;">
      <b style="font-size:13px;">${esc(hlLibelleCle(c))}</b>
      <div style="font-size:11px;color:var(--ink-faint,#888);margin:2px 0 8px;">Votre modification : ${cmdDateHeureFRsafe(c.dateLocale)}</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;">
        <button class="btn btn-primary" style="flex:1;min-width:120px;padding:8px 6px;font-size:12px;" onclick="hlResoudreConflit(${i}, 'locale')">Garder ma version</button>
        <button class="btn btn-ghost" style="flex:1;min-width:120px;padding:8px 6px;font-size:12px;" onclick="hlResoudreConflit(${i}, 'serveur')">Garder celle du serveur</button>
        <button class="btn btn-ghost" style="padding:8px 10px;font-size:12px;" onclick="hlExporterConflit(${i})" title="Enregistrer les deux versions dans un fichier">⬇</button>
      </div></div>`).join('')}
  </div>`;
  document.body.appendChild(z);
}
function cmdDateHeureFRsafe(ts){
  if(typeof cmdDateHeureFR === 'function') return cmdDateHeureFR(ts);
  return new Date(ts).toLocaleString('fr-FR');
}
window.hlOuvrirConflits = hlOuvrirConflits;
window.hlResoudreConflit = (i, choix) => {
  const liste = hlConflits();
  const c = liste[i];
  if(!c) return;
  if(choix === 'locale'){
    if(!confirm('Remplacer la version du serveur par la vôtre ? Les modifications faites entre-temps par l\'autre personne sur cette donnée seront remplacées.')) return;
    hlAppliquerLocal(c.cle, c.sous, c.locale);
    hlEcrire(c.chemin, c.locale, {cle: c.cle, sous: c.sous});
  }
  liste.splice(i, 1);
  hlLSset(HL_CONFLITS, liste);
  hlMajBadge();
  const z = document.getElementById('hl-conflits'); if(z) z.remove();
  if(liste.length) hlOuvrirConflits();
  showToast(choix === 'locale' ? 'Votre version a été envoyée' : 'Version du serveur conservée');
  try { if(typeof nav === 'function' && document.getElementById('main')) nav(activeTab); } catch(e) {}
};
window.hlExporterConflit = (i) => {
  const c = hlConflits()[i];
  if(!c) return;
  const blob = new Blob([JSON.stringify({donnee: hlLibelleCle(c), cle: c.cle, sous: c.sous, maVersion: c.locale, versionServeur: c.serveur}, null, 2)], {type:'application/json'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = `conflit_${c.cle}${c.sous?'_'+c.sous:''}_${getTodayISO()}.json`.replace(/[^\w.\-]+/g,'_');
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
};
