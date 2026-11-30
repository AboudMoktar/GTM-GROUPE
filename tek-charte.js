/* =====================================================================
   TEK-TREND — bandeau d'en-tête commun et barre d'état (30/11/2026)
   Présentation seulement : après chaque changement de fenêtre (nav), pose au-dessus de la page
   le bandeau « titre du sous-module · fenêtre » avec la photo d'atelier et les deux lignes diagonales,
   et la barre d'état « GTM Groupe • TEK-TREND · date · heure ». Rien n'est modifié dans les pages
   (le bandeau est à côté de <main>, jamais dedans) ; aucune donnée lue ou écrite.
   ===================================================================== */
(function(){
  var TK_MODULES = {'tek-dashboard':'TEK-TREND', rendement:'Gestion du rendement', chaine:'Suivi de chaîne', rh:'Ressources humaines',
    commandes:'Gestion des commandes', stock:'Gestion de stock', factures:'Facturation', machines:'Machines et arrêts', qualite:'Qualité', production:'Production'};
  var TK_DEVISE = 'Performance • Qualité • Excellence';
  function tkActif(){ return typeof activeSociete !== 'undefined' && activeSociete === 'tek' && typeof activeModule !== 'undefined' && !!activeModule && !!document.getElementById('main'); }
  function tkTexte(t){ var d = document.createElement('div'); d.textContent = t == null ? '' : String(t); return d.innerHTML; }
  function tkPage(){
    var it = (typeof navItems === 'function' ? navItems() : []).filter(function(i){ return i.tab === activeTab; })[0];
    return it ? String(it.label || '') : '';
  }
  var SVG_CAL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>';
  var SVG_H = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
  function tkMajPied(){
    var p = document.getElementById('tk-pied'); if (!p) return;
    var n = new Date(), j = n.toLocaleDateString('fr-FR', {weekday:'short', day:'numeric', month:'long', year:'numeric'});
    j = j.charAt(0).toUpperCase() + j.slice(1);
    var h = String(n.getHours()).padStart(2, '0') + ':' + String(n.getMinutes()).padStart(2, '0');
    var d = p.querySelector('.tk-p-d'); if (d) d.innerHTML = '<span>' + SVG_CAL + tkTexte(j) + '</span><span>' + SVG_H + h + '</span>';
  }
  function tkPoser(){
    var html = document.documentElement, main = document.getElementById('main');
    var b = document.getElementById('tk-bandeau'), p = document.getElementById('tk-pied');
    if (!tkActif()){
      html.classList.remove('tk-charte', 'tk-avec-bandeau', 'tk-cadre');
      if (b) b.remove(); if (p) p.remove();
      return;
    }
    html.classList.add('tk-charte', 'tk-avec-bandeau');
    html.classList.toggle('tk-cadre', !!main.querySelector('.suivi-frame'));
    if (!b || b.nextElementSibling !== main){
      if (b) b.remove();
      b = document.createElement('div'); b.id = 'tk-bandeau'; b.className = 'tk-bandeau no-print'; b.setAttribute('role', 'banner');
      b.innerHTML = '<div class="tk-bd-tx"><h1></h1><p></p><i></i></div><div class="tk-bd-l tk-bd-l1"></div><div class="tk-bd-l tk-bd-l2"></div><div class="tk-bd-photo" aria-hidden="true"></div>';
      main.parentNode.insertBefore(b, main);
    }
    var titre = TK_MODULES[activeModule] || (typeof SOCIETES !== 'undefined' && SOCIETES.tek ? SOCIETES.tek.nom : 'TEK-TREND');
    var page = tkPage(), sous = activeModule === 'tek-dashboard' ? TK_DEVISE : (page && page !== titre ? page : TK_DEVISE);
    b.querySelector('h1').textContent = titre;
    b.querySelector('p').textContent = sous;
    b.setAttribute('aria-label', titre + ' · ' + sous);
    if (!p){
      p = document.createElement('div'); p.id = 'tk-pied'; p.className = 'tk-pied no-print';
      p.innerHTML = '<b>GTM Groupe</b><span class="tk-p-sep"></span><span>TEK-TREND</span><span class="tk-p-d"></span>';
      document.body.appendChild(p);
    }
    tkMajPied();
  }
  window.tkCharteAppliquer = tkPoser;
  var navAvant = window.nav;
  window.nav = function(){ var r = navAvant.apply(this, arguments); try { tkPoser(); } catch (e) { console.error('Charte TEK', e); } return r; };
  var shellAvant = window.renderShell;
  window.renderShell = function(){ var r = shellAvant.apply(this, arguments); try { tkPoser(); } catch (e) { console.error('Charte TEK', e); } return r; };
  ['renderModuleSelect', 'switchModule', 'logout', 'renderLogin'].forEach(function(f){
    var av = window[f]; if (typeof av !== 'function') return;
    window[f] = function(){ var r = av.apply(this, arguments); try { tkPoser(); } catch (e) {} return r; };
  });
  setInterval(function(){ try { if (!document.getElementById('main') && document.documentElement.classList.contains('tk-charte')) tkPoser(); tkMajPied(); } catch (e) {} }, 30000);
})();
