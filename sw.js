// GTM Groupe — Service Worker
// Version : change à chaque publication (outil : node outils/version-fichiers.js --version).
const CACHE_NAME = 'groupe-v457';

// Fichiers de l'application et leur empreinte (contenu), tenues à jour par outils/version-fichiers.js
// (un test vérifie qu'elles correspondent aux fichiers). Tous mis en cache à l'installation, pour que
// l'application s'ouvre aussi SANS réseau. À chaque nouvelle version, seuls les fichiers dont l'empreinte a
// changé sont téléchargés ; les autres sont recopiés depuis la version précédente (audit du 15/12/2026 : avant,
// chaque version faisait retélécharger les 107 fichiers, environ 4 Mo, sur chaque appareil).
const FICHIERS = {
  './': 'a0d5317c5d3d',
  './index.html': 'a0d5317c5d3d',
  './manifest.json': '242e3226ac83',
  './mgt-crm-app.html': 'fe08ef109e7c',
  './mgt-pdf-jspdf.js': 'abf9c35c118f',
  './mgt-pdf-autotable.js': '9b2afafc7bb0',
  './liste-choix.js': '8875f7a94ec6',
  './suivi-commandes.html': 'a823c5137f27',
  './vendor/xlsx.full.min.js': 'cc015130aa85',
  './icon-192.png': 'b65bab5d7045',
  './icon-512.png': '50236579953f',
  './icon-maskable-512.png': '4eaf4b242220',
  './hero-bg.jpg': '31c5163b7bcd',
  './rendement-hero.jpg': 'e20a92d357eb',
  './fond-tek.jpg': '16fd06125f6a',
  './bandeau-tek.jpg': 'e057d42954bd',
  './bandeau-tek-m.jpg': 'c8c102b04f51',
  './tek-hero.css': '8f904354f23e',
  './tek-hero.js': '1ce1e47c9210',
  './tek-charte.css': '0211f4857b57',
  './tek-charte.js': 'bbfd3088d9ea',
  './logo-mgt.png': 'c5a4ee7c6728',
  './logo-tek.png': '1054f2a4838d',
  './logo-gadh.png': '23974c06fadb',
  './firebase-config.js': '5e046b2302ea',
  './roles-config.js': 'ea75868709c5',
  './affichage-module.js': '5126d322ee44',
  './suivi-exports.js': '9f4616e6dc92',
  './suivi-pilotage.js': '106c3735d42a',
  './stock-tek.js': 'fa0686980a96',
  './stock-tek.css': '041114a07250',
  './stock-docs.js': '82441484ef62',
  './logo-tek.jpg': '2e940329f287',
  './ordre-modeles.js': '55ec6e55c7cf',
  './suivi-fusion.js': '9e397a254eb2',
  './suivi-documents.js': '21692e1aa629',
  './suivi-import-commandes.js': '487ebb55461d',
  './suivi-complements.js': 'a8e803849035',
  './rh-module.js': 'c56967f70af9',
  './gadh-module.js': '9aac985bf81b',
  './prod-module.js': '2144a06eec61',
  './commandes-module.js': '7466d1f56028',
  './groupe-module.js': '1c55cbc61db4',
  './suivi-module.js': 'fb8254602a8e',
  './assistant-reponses.js': '63ddd41c96da',
  './assistant-ia-module.js': 'c43c9d42bb4c',
  './pointeuse-module.js': '2798f5b1afb3',
  './mgt-module.js': '70db6b2fd202',
  './mgt-sav-module.js': '7570e530213e',
  './stockage-module.js': 'a0bbb90b2cf9',
  './factures-module.js': '348f2151437a',
  './facturation-percko-module.js': 'bc806a901f33',
  './facturation-saisie-module.js': '3082b3d536b0',
  './factures-unicite-module.js': 'a9eae0cad56f',
  './historique-tek-module.js': 'e7154c2a0b1f',
  './machines-module.js': 'd0ed4e53928a',
  './gadh-gc-calcul.js': 'a4b133c83fb8',
  './gadh-gc-module.js': '47d964d4d726',
  './gadh-gc-ventes.js': '3e9aae05df1f',
  './gadh-gc-achats.js': '5ee77befb2f3',
  './gadh-gc-exports.js': 'b4adfa55a0d8',
  './gadh-gc-gtm.js': '5322231679cf',
  './gadh-gc-listes-prix.js': '4b09729c1e92',
  './gadh-gc-suivi-clients.js': '78bf74140d83',
  './gadh-gc-fournisseurs.js': '0042455d5ad5',
  './gadh-gc-verif-marges.js': '88c01e9149b1',
  './gadh-gc-edition-docs.js': '9c650e7fee77',
  './gadh-gc-v002.js': 'a1542617033d',
  './gadh-gc-import-pdf.js': 'f7321d218d8d',
  './gadh-gc-donnees.js': '760c759ccdd4',
  './gadh-gc-gtm-fin.js': '31ce0a690457',
  './rapports-production-module.js': '766bc6b95b4c',
  './notif-module.js': '70054f5fbc6f',
  './audit-module.js': '8af411ce1b41',
  './mgt-crm-module.js': 'be12f6c41752',
  './mgt-crm-ecrans.js': 'e53d78ac7df7',
  './mgt-fichiers-module.js': 'b0f26a3986c9',
  './mgt-export-module.js': '8384d3eafbc2',
  './mgt-accueil-module.js': '4f92082eb9e0',
  './mgt-calendrier-module.js': 'a4ee46d7fb97',
  './mgt-lettrage-module.js': 'a0711ccd92dc',
  './mgt-communication-module.js': 'f7d7d0e09025',
  './mgt-theme-module.js': '3356291eb31a',
  './profils-module.js': 'e391d7b9a825',
  './theme-nav-module.js': '765b1d422cbb',
  './direction-dashboard-module.js': '3cdf971be5ae',
  './dashboards-pc-module.js': 'f634f8636dd8',
  './dashboards-modules-module.js': 'c6e5e1702af6',
  './enregistrer-module.js': '2f5935dac1a5',
  './rh-rapports-module.js': '8bb196373cc7',
  './rh-pointage-module.js': 'cd5939cf8c35',
  './rh-employes-module.js': '2c574949e730',
  './fiche-chaine-module.js': 'b6f84fdc750a',
  './suivi-chaine-module.js': 'c0dfaf4306c3',
  './nav-historique-module.js': '9f3bcba38692',
  './tek-dashboard-module.js': 'bb2a3439ce8e',
  './gadh-dashboard-module.js': '75aabc388e0a',
  './hors-ligne-module.js': '347a348905e2',
  './transfert-rendement-module.js': '310a7c74b4b0',
  './roles-interface.js': '30d9ad408c91',
  './charte.css': '75f7e57af671',
  './multiplateforme.css': '2d8661560cc0',
  './accueil.css': 'dacf08351efa',
  './modules-charte.css': 'e85d3a959271',
  './refonte.css': 'c9f22a0c2021',
  './suivi-refonte.css': 'ec89f85dec91',
  './app/principal-01.js': '9e13a61908f1',
  './suivi-cmd/suivi-01.js': 'a10b4b67667a',
  './suivi-cmd/suivi-02.js': '759beb7dfca5',
  './mgt-crm/mgt-v471-a7-tete.js': 'c4ebbbfa38e8',
  './mgt-crm/crm-02.js': 'dfc8e954c89a',
  './mgt-crm/crm-03.js': 'b76949feec5f',
  './mgt-crm/mgt-v44-home-exact-script.js': 'cd85f7382651',
  './mgt-crm/crm-05.js': '0666abc35687',
  './mgt-crm/crm-06.js': '4c9ea9e4b6bc',
  './mgt-crm/mgt-v467-t4-js.js': '7f79e61138d3',
  './mgt-crm/mgt-pieces-jointes.js': '73a403e337d0',
  './mgt-crm/mgt-v452-planning360-script.js': '602646869c46',
  './mgt-crm/mgt-v453-phase6-lot1-calendrier-mobile-script.js': 'bc85ce258079',
  './mgt-crm/mgt-v453-phase6-lot4-filtres-clients-script.js': 'b3e9a4242897',
  './mgt-crm/crm-12.js': '0cd956459750',
  './mgt-crm/crm-13.js': 'f5f77855311a',
  './mgt-crm/crm-14.js': '7966786a6bb0',
  './mgt-crm/crm-15.js': 'a70eaca25a83',
  './mgt-crm/crm-16.js': 'f850ad19b7ed',
  './mgt-crm/crm-17.js': '0ad20f531465',
  './mgt-crm/mgt-retour-telephone-v1.js': 'abb9451aa1fe',
  './mgt-crm/mgt-corrections-donnees.js': '2baefd814acf',
  './mgt-crm/mgt-taches-v2.js': '990e9db7f190',
  './mgt-crm/mgt-rappels.js': '9683d6bce1b8',
  './mgt-crm/mgt-listing-donnees.js': '4835aee8baaa',
  './mgt-crm/mgt-listing.js': 'c7c0634b0c41',
  './mgt-crm/mgt-lignes.js': 'b0191ae9512a',
  './mgt-crm/mgt-lignes-factures.js': '057d46f51cd1',
  './mgt-crm/mgt-lignes-offres.js': '6b2119ff6790',
  './mgt-crm/mgt-conversion.js': '2a2e104b27c7',
  './mgt-crm/mgt-finance.js': '6a8643efb69b',
  './mgt-crm/mgt-facturation-nav.js': 'a7c3ef04e58c',
  './mgt-crm/mgt-situation.js': 'ce1c7ce38e7d',
  './mgt-crm/mgt-registre.js': '7417eeba420d',
  './mgt-crm/mgt-exports-facturation.js': 'a4b2f2c2311c',
  './mgt-crm/mgt-droits.js': 'c68d2de9267f',
  './mgt-crm/mgt-sauvegarde.js': '36d2134d06df',
  './mgt-crm/mgt-v469b-cal-engine.js': 'c804f5ceaf10',
  './mgt-crm/mgt-v469c-cal-render.js': '1781e36431e1',
  './mgt-crm/mgt-v469d-cal-views.js': 'd5ac27852f5f',
  './mgt-crm/mgt-v469e-cal-month.js': '5f4d5cb8d8c0',
  './mgt-crm/mgt-v469f-cal-ux.js': 'eda96e95e23f',
  './mgt-crm/mgt-v469g-cal-final.js': 'ff8f158fdbf0',
  './mgt-crm/mgt-v469h-listing-std.js': '910f718053ce',
  './mgt-crm/mgt-v469i-offer-exports.js': 'b48f637ed791',
  './mgt-crm/mgt-v469m-parc-machines.js': '44538187ba32',
  './mgt-crm/mgt-v469n-fiche-machine.js': '039cd4576ba9',
  './mgt-crm/mgt-v469o-sav.js': '90a67402b10b',
  './mgt-crm/mgt-v469q-historique.js': 'ff7d5de4d450',
  './mgt-crm/mgt-v469t-calf.js': '83788c4d9b9e',
  './mgt-crm/mgt-v469v1-offres-pos.js': 'e011763f284b',
  './mgt-crm/mgt-v469v1-offres-apercu.js': '0becbb38ff56',
  './mgt-crm/mgt-v469v7-proforma.js': '66b68d295d7b',
  './mgt-crm/mgt-v471-a11-js.js': '2337d50a6dbc',
  './mgt-crm/mgt-v471-a12-js.js': '99a4e577d1cb',
  './mgt-crm/mgt-v471-a13-js.js': '485eed867821',
  './mgt-crm/mgt-v471-a14-js.js': 'bc5248401e26',
  './mgt-crm/mgt-v469v3-notes.js': 'c5e632d6022f',
  './mgt-crm/gtm-v469-adaptateur.js': '44ebb8570dc3',
  './mgt-crm/mgt-v469v8-apercu-docs.js': 'e75657376a72',
  './mgt-crm/mgt-v469v10-offres-eval.js': '54ca4899ffdf',
  './mgt-crm/mgt-v469v11-offres-stats.js': '6c1a6ca4bfc3',
  './mgt-crm/cf2-commandes.js': 'ebcc289838ee',
  './mgt-crm/mgt-chat1-js.js': 'd8625faacc4b',
  './mgt-crm/gtm-chat-adaptateur.js': '6024cf7cb5dc',
  './mgt-crm/mgt-ti1-js.js': '8c5c72b53495',
  './mgt-crm/mgt-cl1-js.js': '1d1c89f579c0',
  './mgt-crm/mgt-v469-marker.js': 'bbf3a71143ec',
  './mgt-crm/mgt-of1-lecteurs.js': 'a0a527dad055',
  './mgt-crm/mgt-of1-import.js': '093daa30c358',
  './mgt-crm/mgt-v470-vi2-js.js': 'f3c9a6a79a98',
  './mgt-crm/mgt-v470-vi3-js.js': '3180d9e71268',
  './mgt-crm/mgt-v470-vi7-js.js': '4f7013930c53',
  './mgt-crm/mgt-v470-vi10-js.js': 'a5fb44452089',
  './mgt-crm/mgt-v470-vi11-js.js': 'ce48a29a8009',
  './mgt-crm/mgt-v470-vi12-js.js': '13eee9593638',
  './mgt-crm/mgt-v470-vi13-js.js': '94b761aa437b',
  './mgt-crm/mgt-v470-vi14-js.js': '6c72684b1728',
  './mgt-crm/mgt-v471-a2-js.js': '2d5ef48abb66',
  './mgt-crm/mgt-v471-a4-js.js': '145fd9425dc4',
  './mgt-crm/mgt-v471-a3-js.js': 'd8df6383dcfa',
  './mgt-crm/mgt-v471-a6-js.js': '9f099ee9da7e',
  './stock-inventaire.js': '6ea55e8be882',
  './fusion-donnees.js': 'a7a30829b210',
  './stock-tableau.js': 'e7f8e2bc7e1f',
  './stock-commande.js': 'd498c9deb267',
  './stock-conso.js': 'e9e6de6b5132',
  './suivi-numero.js': '1c28273d416c'
};
const APP_SHELL = Object.keys(FICHIERS);
const MANIFESTE = './__fichiers-installes.json';

// Bibliothèques Firebase (autre site) : indispensables pour démarrer hors ligne.
const EXTERNES = [
  'https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js',
  'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth-compat.js',
  'https://www.gstatic.com/firebasejs/10.14.1/firebase-database-compat.js'
];

// --- Installation ---
// Fichier inchangé depuis une version déjà installée : recopié de son cache (aucun téléchargement).
// Fichier nouveau ou modifié : téléchargé (cache:'no-cache' : le serveur répond « inchangé » si le navigateur a
// déjà la bonne copie). La page principale est obligatoire : si elle manque, l'installation échoue et la
// version en place reste utilisée avec son cache complet (14/12/2026 : plus d'écran blanc après une
// publication ratée).
function manifesteDe(nom){
  return caches.open(nom).then(function(c){ return c.match(MANIFESTE); })
    .then(function(r){ return r ? r.json() : null; }).catch(function(){ return null; });
}
self.addEventListener('install', function(event){
  event.waitUntil((async function(){
    const cache = await caches.open(CACHE_NAME);
    const anciens = (await caches.keys()).filter(function(k){ return k !== CACHE_NAME && k.indexOf('groupe-') === 0; });
    const sources = [];
    for(const nom of anciens){ const m = await manifesteDe(nom); if(m) sources.push({nom: nom, m: m}); }
    async function recopier(u){
      const h = FICHIERS[u]; if(!h) return false;
      for(const s of sources){
        if(s.m[u] !== h) continue;
        const r = await (await caches.open(s.nom)).match(u);
        if(r){ await cache.put(u, r); return true; }
      }
      return false;
    }
    async function telecharger(u){
      const r = await fetch(new Request(u, {cache: 'no-cache'}));
      if(!r || !r.ok) throw new Error('HTTP ' + (r && r.status) + ' ' + u);
      await cache.put(u, r);
    }
    const locaux = APP_SHELL.map(async function(u){
      const essentiel = (u === './index.html' || u === './');
      try { if(!(await recopier(u))) await telecharger(u); }
      catch(err){ if(essentiel) throw err; console.warn('Non mis en cache :', u, err); }
    });
    const ext = EXTERNES.map(async function(u){
      if(await cache.match(u)) return;
      for(const s of anciens){ const r = await (await caches.open(s)).match(u); if(r){ await cache.put(u, r); return; } }
      try { const r = await fetch(u, {mode: 'cors'}); if(r && r.ok) await cache.put(u, r); } catch(err){ console.warn('Non mis en cache :', u, err); }
    });
    await Promise.all(locaux.concat(ext));
    // Le manifeste n'est écrit qu'une fois tous les fichiers en place : un cache incomplet ne sert jamais de
    // source de recopie à la version suivante.
    await cache.put(MANIFESTE, new Response(JSON.stringify(FICHIERS), {headers: {'Content-Type': 'application/json'}}));
    // Première installation (aucune version en place), ou version précédente d'avant ce fonctionnement (sans
    // manifeste : ses pages lisent déjà tout au réseau et proposent la mise à jour quand la nouvelle version prend
    // la main) : contrôle immédiat. Sinon la nouvelle version ATTEND : les pages ouvertes gardent leur version
    // jusqu'au bout ; un bandeau propose « Mettre à jour », sinon elle s'applique à la prochaine ouverture.
    if(!self.registration.active || !sources.length) self.skipWaiting();
  })());
});
self.addEventListener('message', function(event){
  if(event.data === 'gtm-activer') self.skipWaiting();
});

// --- Activation : on supprime les anciennes versions du cache ---
self.addEventListener('activate', function(event){
  event.waitUntil(
    caches.keys().then(function(keys){
      return Promise.all(
        keys.filter(function(k){ return k !== CACHE_NAME; })
            .map(function(k){ return caches.delete(k); })
      );
    }).then(function(){ return self.clients.claim(); })
  );
});

// Page d'attente : sans copie en cache et réseau bloqué, au bout de DELAI_PAGE ms (jamais d'écran blanc sans fin).
const DELAI_RESEAU = 3000;
const DELAI_PAGE = 10000;
function pageAttente(){
  const html = '<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<title>GTM Groupe</title><style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0B1F3A;color:#fff;font:16px/1.45 system-ui,sans-serif;text-align:center;padding:24px;box-sizing:border-box}'
    + 'b{font-size:22px;display:block;margin-bottom:8px}button{margin-top:18px;border:0;border-radius:10px;padding:12px 22px;background:#1677E8;color:#fff;font:700 16px system-ui,sans-serif}</style></head>'
    + '<body><div><b>GTM Groupe</b>Le réseau ne répond pas pour l\'instant.<br>Nouvel essai automatique dans quelques secondes…<br><button onclick="location.reload()">Réessayer maintenant</button></div>'
    + '<script>setTimeout(function(){location.reload()},8000);addEventListener("online",function(){location.reload()});<\/script></body></html>';
  return new Response(html, {status: 503, headers: {'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store'}});
}
// Chemin relatif ('./x.js') d'une adresse du site, pour la retrouver dans FICHIERS.
function relatif(url){
  const base = new URL('./', self.location.href).href;
  return url.indexOf(base) === 0 ? './' + url.slice(base.length).split('#')[0].split('?')[0] : null;
}
// Fichier de la version installée : CACHE D'ABORD (audit du 15/12/2026). La version installée est cohérente
// (tous ses fichiers ensemble) : inutile de redemander chaque fichier au réseau à chaque ouverture. Les
// nouveautés arrivent par la mise à jour du service worker, vérifiée en arrière-plan.
function depuisLaVersion(request, chemin, estPage){
  return caches.open(CACHE_NAME).then(function(cache){
    return cache.match(chemin).then(function(cached){
      if(cached) return cached;
      return reseauDabord(request, estPage);
    });
  });
}
// Autres fichiers du site (hors version installée) : réseau d'abord, jamais d'attente sans fin.
function reseauDabord(request, estPage){
  const reseau = fetch(request, {cache: 'no-cache'}).then(function(response){
    if(response && response.ok){
      const copy = response.clone();
      caches.open(CACHE_NAME).then(function(cache){ cache.put(request, copy); });
    }
    return response;
  });
  const secours = function(){
    return caches.match(request, {ignoreSearch: !!estPage}).then(function(cached){ return cached || (estPage ? caches.match('./index.html') : undefined); });
  };
  return secours().then(function(cached){
    if(!cached){
      if(!estPage) return reseau.catch(function(){ return secours(); });
      const attente = new Promise(function(resolve){ setTimeout(function(){ resolve(pageAttente()); }, DELAI_PAGE); });
      return Promise.race([reseau.catch(function(){ return secours().then(function(c){ return c || pageAttente(); }); }), attente]);
    }
    const delai = new Promise(function(resolve){ setTimeout(function(){ resolve(cached); }, DELAI_RESEAU); });
    // réponse en erreur (404/500 pendant une publication GitHub) : on garde la copie en cache qui fonctionne
    return Promise.race([reseau.then(function(r){ return r && r.ok ? r : cached; }, function(){ return cached; }), delai]);
  });
}

self.addEventListener('fetch', function(event){
  const req = event.request;
  if(req.method !== 'GET') return;
  const url = new URL(req.url);
  if(url.origin === self.location.origin){
    let chemin = relatif(req.url);
    if(req.mode === 'navigate' && (chemin === './' || chemin === null)) chemin = './index.html';
    if(chemin && FICHIERS[chemin] !== undefined){ event.respondWith(depuisLaVersion(req, chemin, req.mode === 'navigate')); return; }
    if(req.mode === 'navigate' || /\.(js|css|json|html)$/.test(url.pathname)){ event.respondWith(reseauDabord(req, req.mode === 'navigate')); return; }
  }
  // --- Tout le reste (icônes, polices, bibliothèques à la demande, scripts CDN) : CACHE D'ABORD ---
  event.respondWith(
    caches.match(req).then(function(cached){
      const networkFetch = fetch(req).then(function(response){
        if(response && (response.ok || response.type === 'opaque')){
          const copy = response.clone();
          caches.open(CACHE_NAME).then(function(cache){ cache.put(req, copy); });
        }
        return response;
      }).catch(function(){
        return cached;
      });
      return cached || networkFetch;
    })
  );
});
