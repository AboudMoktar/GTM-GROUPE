(function(){
  try{
    if(window.parent && window.parent !== window){
      var row=document.getElementById('gtm-back-row'); var b=document.getElementById('gtm-back-btn');
      if(row && b){
        // On place la ligne du bouton retour tout en haut du <header>, avant .top, pour qu'elle
        // ne dépende jamais de la mise en page interne de .top (c'était la cause du bloc vide
        // apparu après la première correction, et du "tout caché en haut" avant ça).
        var header = document.querySelector('header');
        if(header && row.parentElement !== header) header.insertBefore(row, header.firstChild);
        row.style.display='block';
      }
      // Affiche le compte réellement connecté (GTM Groupe).
      var nom = (window.parent.getCurrentUserName && window.parent.getCurrentUserName()) || '';
      if(nom){
        var nameEl = document.getElementById('v448TopAccountName');
        if(nameEl) nameEl.textContent = nom;
        var chip = document.querySelector('.v448TopAccount');
        if(chip) chip.title = nom + ' — connecté via GTM Groupe';
      }
      updateHeaderSyncStatus(); setSyncStatus(); updateSidebarDbStatus();
    }
  }catch(e){}
})();
// Cette page est chargée dans un cadre (iframe) à part : le reste de GTM Groupe ne la
// redessine jamais tout seul. Au tout premier chargement (ou juste après une connexion
// un peu lente), elle peut donc afficher une copie des données pas encore tout à fait à
// jour (le temps que Firebase confirme la toute dernière version). GTM Groupe prévient
// maintenant cette page dès que des données fraîches arrivent (voir onFirebaseDataMaintenant
// dans index.html), pour qu'elle se resynchronise au lieu de rester figée sur un ancien
// chiffre (ex. un nombre de clients qui semble "revenir en arrière" après actualisation).
window.addEventListener('message', function(ev){
  if(!(ev && ev.data && ev.data.type === 'gtm-mgt-data-updated')) return;
  Promise.resolve().then(async function(){
    // Rien de nouveau par rapport au dernier affichage complet (typiquement l'écho d'un
    // enregistrement que cette page vient de faire et d'afficher) : on se contente de remettre
    // à jour filtres et compteurs (instantané) au lieu de redessiner tous les écrans.
    try{
      if(typeof window.__mgtAvisInutile === 'function' && window.__mgtAvisInutile()){ refreshFilters(); updateStats(); return; }
    }catch(e){}
    try{
      await rebuildClientCache();
      const sid = state.selected && state.selected[fields.id];
      state.selected = sid ? CLIENTS.find(x => String(x[fields.id]) === String(sid)) || null : null;
      refreshFilters(); updateStats(); render();
    }catch(e){ console.warn('Resynchronisation apres donnees Firebase fraiches : echec', e); }
  });
});
// Le bouton d'import « cet appareil » est câblé ici, par délégation sur tout le document, au lieu
// de dépendre de la fonction "setup" de l'écran Clients : celle-ci ne s'exécute que si l'écran
// Clients a déjà été ouvert une fois, donc un clic depuis Paramètres > Diagnostic sans être passé
// par Clients ne déclenchait jusqu'ici rien du tout.
document.addEventListener('click', function(ev){
  var t = ev.target && ev.target.closest ? ev.target.closest('#diagImportLocalBtn') : null;
  if(!t) return;
  importFromLocalDeviceOnce();
});
// L'icône engrenage de l'en-tête (v448SettingsBtn) n'ouvrait rien : elle vient d'un menu de
// compte jamais terminé dans cette version du CRM. Sur mobile, la barre du bas (Offres,
// Calendrier, Facturation, Clients, Recherche) ne propose pas non plus "Paramètres" — seul le
// menu ☰ (souvent peu visible) y menait. On la rend fonctionnelle pour que "Paramètres" soit
// toujours accessible d'un tap, où qu'on soit dans l'application.
document.addEventListener('click', function(ev){
  var t = ev.target && ev.target.closest ? ev.target.closest('#v448SettingsBtn') : null;
  if(!t) return;
  try { openModule('settings'); } catch(e){}
});
document.addEventListener('click', function(ev){
  var t = ev.target && ev.target.closest ? ev.target.closest('#mainRestoreBackupBtn') : null;
  if(!t) return;
  try { openRestoreBackupPicker(); } catch(e){}
});
