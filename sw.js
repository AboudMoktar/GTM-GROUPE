// GTM Groupe — Service Worker
// Change ce numéro de version à chaque mise à jour du site pour forcer
// les téléphones déjà installés à récupérer la nouvelle version.
const CACHE_NAME = 'groupe-v439';

// Fichiers de l'application (même dossier que sw.js) : tous mis en cache dès
// l'installation, pour que l'application s'ouvre aussi SANS réseau.
const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './mgt-crm-app.html',
  './mgt-pdf-jspdf.js',
  './mgt-pdf-autotable.js',
  './liste-choix.js',
  './suivi-commandes.html',
  './vendor/xlsx.full.min.js',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './hero-bg.jpg',
  './rendement-hero.jpg',
  './fond-tek.jpg',
  './bandeau-tek.jpg',
  './bandeau-tek-m.jpg',
  './tek-hero.css',
  './tek-hero.js',
  './tek-charte.css',
  './tek-charte.js',
  './logo-mgt.png',
  './logo-tek.png',
  './logo-gadh.png',
  './firebase-config.js',
  './roles-config.js',
  './affichage-module.js',
  './suivi-exports.js',
  './suivi-pilotage.js',
  './stock-tek.js',
  './stock-tek.css',
  './stock-docs.js',
  './logo-tek.jpg',
  './ordre-modeles.js',
  './suivi-fusion.js',
  './suivi-documents.js',
  './suivi-import-commandes.js',
  './suivi-complements.js',
  './rh-module.js',
  './gadh-module.js',
  './prod-module.js',
  './commandes-module.js',
  './groupe-module.js',
  './suivi-module.js',
  './assistant-reponses.js',
  './assistant-ia-module.js',
  './pointeuse-module.js',
  './mgt-module.js',
  './mgt-sav-module.js',
  './stockage-module.js',
  './factures-module.js',
  './facturation-percko-module.js',
  './facturation-saisie-module.js',
  './factures-unicite-module.js',
  './historique-tek-module.js',
  './machines-module.js',
  './gadh-gc-calcul.js',
  './gadh-gc-module.js',
  './gadh-gc-ventes.js',
  './gadh-gc-achats.js',
  './gadh-gc-exports.js',
  './gadh-gc-gtm.js',
  './gadh-gc-listes-prix.js',
  './gadh-gc-suivi-clients.js',
  './gadh-gc-fournisseurs.js',
  './gadh-gc-verif-marges.js',
  './gadh-gc-edition-docs.js',
  './gadh-gc-v002.js',
  './gadh-gc-import-pdf.js',
  './gadh-gc-donnees.js',
  './gadh-gc-gtm-fin.js',
  './rapports-production-module.js',
  './notif-module.js',
  './audit-module.js',
  './mgt-crm-module.js',
  './mgt-crm-ecrans.js',
  './mgt-fichiers-module.js',
  './mgt-export-module.js',
  './mgt-accueil-module.js',
  './mgt-calendrier-module.js',
  './mgt-lettrage-module.js',
  './mgt-communication-module.js',
  './mgt-theme-module.js',
  './profils-module.js',
  './theme-nav-module.js',
  './direction-dashboard-module.js',
  './dashboards-pc-module.js',
  './dashboards-modules-module.js',
  './enregistrer-module.js',
  './rh-rapports-module.js',
  './rh-pointage-module.js',
  './rh-employes-module.js',
  './fiche-chaine-module.js',
  './suivi-chaine-module.js',
  './nav-historique-module.js',
  './tek-dashboard-module.js',
  './gadh-dashboard-module.js',
  './hors-ligne-module.js',
  './transfert-rendement-module.js',
  './roles-interface.js',
  './charte.css',
  './multiplateforme.css',
  './accueil.css',
  './modules-charte.css',
  './refonte.css',
  './suivi-refonte.css'
];
// Bibliothèques Firebase (autre site) : indispensables pour démarrer hors ligne.
const EXTERNES = [
  'https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js',
  'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth-compat.js',
  'https://www.gstatic.com/firebasejs/10.14.1/firebase-database-compat.js'
];

// --- Installation : chaque fichier est mis en cache séparément, pour qu'un ---
// --- seul fichier indisponible n'empêche pas tout le reste.              ---
self.addEventListener('install', function(event){
  event.waitUntil(
    caches.open(CACHE_NAME).then(function(cache){
      const locaux = APP_SHELL.map(function(u){ return cache.add(new Request(u, {cache:'reload'})).catch(function(err){ console.warn('Non mis en cache :', u, err); }); });
      const ext = EXTERNES.map(function(u){ return fetch(u, {mode:'cors'}).then(function(r){ if(r && r.ok) return cache.put(u, r); }).catch(function(err){ console.warn('Non mis en cache :', u, err); }); });
      // La page principale est obligatoire (14/12/2026) : si elle ne peut pas être mise en cache (publication en
      // cours sur GitHub, réseau coupé…), l'installation échoue et l'ancienne version reste en place avec son cache
      // complet. Avant, la nouvelle version s'activait quand même, effaçait l'ancien cache et le téléphone se
      // retrouvait sans page de secours : écran blanc au lancement si le réseau traînait.
      const page = cache.add(new Request('./index.html', {cache:'reload'}));
      return Promise.all(locaux.concat(ext, [page]));
    }).then(function(){ return self.skipWaiting(); })
  );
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

// Scripts et feuilles de style du site : réseau d'abord, pour que chaque mise à jour s'applique dès l'ouverture suivante.
function isSiteCode(request){
  const url = new URL(request.url);
  return url.origin === self.location.origin && /\.(js|css|json|html)$/.test(url.pathname);
}
function isAppShellDocument(request){
  // La page principale (index.html / "./") doit toujours être la plus fraîche
  // possible : on la traite différemment des icônes/scripts qui, eux, peuvent
  // rester en cache sans risque.
  if(request.mode === 'navigate') return true;
  const url = new URL(request.url);
  return url.origin === self.location.origin && (url.pathname.endsWith('/') || url.pathname.endsWith('index.html'));
}

// Réseau d'abord, mais jamais d'attente sans fin : si le réseau ne répond pas en
// DELAI_RESEAU ms et que le fichier est en cache, on affiche la version en cache
// (le téléchargement continue en arrière-plan et met le cache à jour pour la
// prochaine ouverture). Sans cela, une connexion lente ou bloquée (PC de bureau,
// Wi-Fi faible) laissait la fenêtre de l'application vide (couleur unie) au lancement.
const DELAI_RESEAU = 3000;
// Sans copie en cache, la page attend le réseau au plus DELAI_PAGE ms, puis affiche une page d'attente qui
// réessaie toute seule (jamais d'écran blanc sans fin).
const DELAI_PAGE = 10000;
function pageAttente(){
  const html = '<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<title>GTM Groupe</title><style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0B1F3A;color:#fff;font:16px/1.45 system-ui,sans-serif;text-align:center;padding:24px;box-sizing:border-box}'
    + 'b{font-size:22px;display:block;margin-bottom:8px}button{margin-top:18px;border:0;border-radius:10px;padding:12px 22px;background:#1677E8;color:#fff;font:700 16px system-ui,sans-serif}</style></head>'
    + '<body><div><b>GTM Groupe</b>Le réseau ne répond pas pour l\'instant.<br>Nouvel essai automatique dans quelques secondes…<br><button onclick="location.reload()">Réessayer maintenant</button></div>'
    + '<script>setTimeout(function(){location.reload()},8000);addEventListener("online",function(){location.reload()});<\/script></body></html>';
  return new Response(html, {status:503, headers:{'Content-Type':'text/html; charset=utf-8', 'Cache-Control':'no-store'}});
}
function reseauDabord(request, estPage){
  const reseau = fetch(request, {cache:'no-cache'}).then(function(response){
    if(response && response.ok){
      const copy = response.clone();
      caches.open(CACHE_NAME).then(function(cache){ cache.put(request, copy); });
    }
    return response;
  });
  const secours = function(){
    return caches.match(request, {ignoreSearch:!!estPage}).then(function(cached){ return cached || (estPage ? caches.match('./index.html') : undefined); });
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
  if(event.request.method !== 'GET') return;

  // --- Page principale : RÉSEAU D'ABORD ---
  // Garantit que toute mise à jour publiée s'affiche dès la prochaine ouverture,
  // sans avoir besoin de rouvrir l'app une seconde fois. Le cache ne sert que
  // de secours si l'appareil est hors connexion.
  if(isAppShellDocument(event.request) || isSiteCode(event.request)){
    event.respondWith(reseauDabord(event.request, isAppShellDocument(event.request)));
    return;
  }

  // --- Tout le reste (icônes, polices, scripts CDN) : CACHE D'ABORD ---
  // Affichage instantané, mise à jour en arrière-plan pour la prochaine fois.
  event.respondWith(
    caches.match(event.request).then(function(cached){
      const networkFetch = fetch(event.request).then(function(response){
        if(response && (response.ok || response.type === 'opaque')){
          const copy = response.clone();
          caches.open(CACHE_NAME).then(function(cache){ cache.put(event.request, copy); });
        }
        return response;
      }).catch(function(){
        return cached;
      });
      return cached || networkFetch;
    })
  );
});
