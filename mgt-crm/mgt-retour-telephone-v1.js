/* Bouton « Retour » du téléphone dans le CRM : ferme la fenêtre ouverte, puis revient à l'écran
   précédent du CRM, au lieu de ressortir vers l'accueil de GTM Groupe.
   Depuis l'Accueil du CRM, Retour revient à GTM Groupe comme avant.
   + En-tête : nom de l'écran affiché et compte connecté. */
(function(){
  'use strict';
  if(window.__mgtRetourV1) return; window.__mgtRetourV1=true;
  var pile=[], enRetour=false, aIgnorer=0, versAccueil=false;
  var SEL='[id$="Modal"],#mgtNavSheet,#tkMenu,#p7VisSheet';
  function ecran(){ return (typeof CURRENT_MODULE!=='undefined'&&CURRENT_MODULE)||'dashboard'; }
  function pousser(e){ pile.push(e); try{ history.pushState({mgtRetour:pile.length},''); }catch(x){} }
  function nomEcran(id){
    if(id==='dashboard') return 'Accueil';
    var nav=document.querySelector('.sidebar [data-module="'+id+'"]'), t='';
    if(nav){ nav.childNodes.forEach(function(n){ if(!(n.classList&&n.classList.contains('navIcon'))) t+=' '+(n.textContent||''); }); t=t.replace(/\s+/g,' ').trim(); }
    if(!t){ try{ t=(MODULES[id]&&MODULES[id].label)||''; }catch(e){} }
    return t||'CRM';
  }
  function majEntete(){
    var h=document.getElementById('mgtEnteteEcran'); if(h) h.textContent=nomEcran(ecran());
    var c=document.getElementById('mgtEnteteCompte');
    if(c){
      var nom=''; try{ nom=(window.parent&&window.parent.getCurrentUserName&&window.parent.getCurrentUserName())||''; }catch(e){}
      if(!nom){ var n=document.getElementById('v448TopAccountName'); nom=(n&&n.textContent!=='Compte connecté')?n.textContent:''; }
      c.textContent=nom?('Connecté : '+nom):'';
    }
    document.title='MGT SARL - '+nomEcran(ecran());
  }
  window.mgtMajEntete=majEntete;
  function fermerFenetre(m){
    if(!m||m.hidden) return;
    if(m.id==='clientDashboardModal'&&typeof closeClientDashboard==='function'){ try{ closeClientDashboard(); }catch(e){} }
    else { var b=m.querySelector('[data-nav-fermer],[id$="CloseBtn"],[id$="closeBtn"],.closeBtn'); if(b){ try{ b.click(); }catch(e){} } }
    if(!m.hidden) m.hidden=true;
  }
  function fenetresOuvertes(){ return [].slice.call(document.querySelectorAll(SEL)).filter(function(m){ return !m.hidden; }); }

  function brancher(){
    var orig=window.openModule; if(typeof orig!=='function'||orig.__mgtRetour) return;
    var w=function(id){
      var avant=ecran(); var r=orig.apply(this,arguments); var apres=ecran();
      if(!enRetour&&apres!==avant){
        if(apres==='dashboard'&&pile.length){
          // Retour à l'Accueil : on efface le parcours, le prochain Retour ressortira vers GTM Groupe.
          var n=pile.length; pile.length=0; versAccueil=true;
          try{ history.go(-n); }catch(e){ versAccueil=false; }
        } else pousser({t:'ecran',id:apres});
      }
      majEntete(); return r;
    };
    for(var k in orig){ try{ w[k]=orig[k]; }catch(e){} }
    w.__mgtRetour=true; window.openModule=w;
  }
  // Sortie vers GTM Groupe par le bouton « ← GTM Groupe » : on efface d'abord le parcours du CRM
  // dans l'historique, sinon ces entrées resteraient après la fermeture du CRM et le bouton Retour
  // du téléphone semblerait ne plus répondre.
  var sortie=null, reemission=false;
  document.addEventListener('click',function(e){
    var b=e.target&&e.target.closest&&e.target.closest('#gtm-back-btn');
    if(!b||reemission||!pile.length) return;
    e.preventDefault(); e.stopImmediatePropagation();
    var n=pile.length; pile.length=0; sortie=b;
    try{ history.go(-n); }catch(x){ sortie=null; reemission=true; b.click(); reemission=false; }
  },true);
  window.addEventListener('popstate',function(){
    if(sortie){ var b=sortie; sortie=null; reemission=true; try{ b.click(); }finally{ reemission=false; } return; }
    if(aIgnorer>0){ aIgnorer--; return; }
    if(versAccueil){ versAccueil=false; return; }
    var haut=pile.pop(); if(!haut) return;
    enRetour=true;
    try{
      if(haut.t==='fenetre'){ fermerFenetre(document.getElementById(haut.id)); }
      else{
        fenetresOuvertes().forEach(fermerFenetre);
        for(var j=pile.length-1;j>=0&&pile[j].t==='fenetre';j--) pile.pop();
        var cible='dashboard'; for(var i=pile.length-1;i>=0;i--){ if(pile[i].t==='ecran'){ cible=pile[i].id; break; } }
        window.openModule(cible);
      }
    }catch(e){ console.warn('[Retour]',e); }
    setTimeout(function(){ enRetour=false; },0);
  });
  // Fenêtres (fiche client, filtres, offre, tâche, menu…) : une entrée d'historique à l'ouverture ;
  // fermée avec son propre bouton, l'entrée est retirée (pas d'appui sur Retour en trop).
  // Une fenêtre qui en remplace une autre (ex. menu « Nouvelle tâche » → formulaire) : l'entrée
  // d'historique est réutilisée (replaceState) au lieu d'un retour arrière suivi d'un ajout, que le
  // navigateur traite dans le désordre (le parcours se décalait d'un cran).
  function dansPile(id){ for(var i=0;i<pile.length;i++){ if(pile[i].t==='fenetre'&&pile[i].id===id) return true; } return false; }
  var obs=new MutationObserver(function(liste){
    if(enRetour) return;
    var ouverts=[], fermes=[];
    liste.forEach(function(mu){
      var m=mu.target; if(!m.matches||!m.matches(SEL)) return;
      var l=m.hidden?fermes:ouverts; if(l.indexOf(m)<0) l.push(m);
    });
    ouverts=ouverts.filter(function(m){ return !dansPile(m.id); });
    fermes.forEach(function(m){
      var h=pile[pile.length-1];
      if(h&&h.t==='fenetre'&&h.id===m.id){
        if(ouverts.length){ var o=ouverts.shift(); pile[pile.length-1]={t:'fenetre',id:o.id}; try{ history.replaceState({mgtRetour:pile.length},''); }catch(e){} }
        else { pile.pop(); aIgnorer++; try{ history.back(); }catch(e){ aIgnorer--; } }
      } else { for(var k=pile.length-1;k>=0;k--){ if(pile[k].t==='fenetre'&&pile[k].id===m.id){ pile.splice(k,1); break; } } }
    });
    ouverts.forEach(function(m){ pousser({t:'fenetre',id:m.id}); });
  });
  function demarrer(){
    brancher(); majEntete();
    obs.observe(document.body,{subtree:true,attributes:true,attributeFilter:['hidden']});
    setTimeout(majEntete,1500);
  }
  if(document.readyState==='complete') demarrer(); else window.addEventListener('load',demarrer);
})();
