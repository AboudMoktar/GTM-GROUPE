/* =====================================================================
   TEK-TREND — carte d'indicateurs principale (style « Gestion du rendement ») — 30/11/2026
   Composant d'affichage partagé par les tableaux de bord TEK-TREND (Tableau de bord, Suivi de chaîne, RH,
   Gestion de stock, Facturation). Il ne calcule rien : chaque module lui passe des valeurs déjà calculées
   par ses propres fonctions. Chargé par index.html et par suivi-commandes.html (vue Gestion de stock).
   tkHero({anneau:{pct, lib}, chiffre:{val, lib, icone}, puces:[{val, lib, etat, clic}], barre:{pct, lib, badge, badgeLib}, devise, clic})
   ===================================================================== */
(function(){
  var ICO = {
    cube:'<path d="M12 2.5l8.5 4.6v9.8L12 21.5l-8.5-4.6V7.1z"/><path d="M3.5 7.1L12 11.7l8.5-4.6M12 11.7v9.8"/>',
    equipe:'<circle cx="9" cy="8" r="3.2"/><path d="M3 19c.6-3.3 3-5 6-5s5.4 1.7 6 5"/><circle cx="17" cy="9" r="2.4"/><path d="M16 14.2c2.6.2 4.4 1.8 5 4.8"/>',
    euro:'<path d="M17.5 6.5A7 7 0 1 0 17.5 17.5"/><path d="M4 10.5h9M4 13.5h9"/>',
    chaine:'<rect x="3" y="9" width="5" height="6" rx="1.5"/><rect x="10" y="9" width="5" height="6" rx="1.5"/><rect x="17" y="9" width="4" height="6" rx="1.5"/><path d="M8 12h2M15 12h2"/>',
    cible:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>'
  };
  function svg(k, cls){ return '<svg class="' + (cls || '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + (ICO[k] || ICO.cube) + '</svg>'; }
  function t(v){ var d = document.createElement('div'); d.textContent = v == null ? '' : String(v); return d.innerHTML; }
  function etatPct(p){ return p == null || isNaN(p) ? 'nul' : p >= 90 ? 'ok' : p >= 70 ? 'warn' : 'bad'; }
  function fmtPct(p){ return p == null || isNaN(p) ? '—' : (Math.round(p * 10) / 10).toLocaleString('fr-FR') + ' %'; }
  function anneau(a){
    var p = a.pct == null || isNaN(a.pct) ? null : Math.max(0, a.pct), r = 46, c = 2 * Math.PI * r, f = p == null ? 0 : Math.min(100, p) / 100 * c, e = a.etat || etatPct(p);
    return '<div class="tkh-anneau ' + e + '"><svg viewBox="0 0 110 110" aria-hidden="true"><circle cx="55" cy="55" r="' + r + '" class="tkh-a-fond"/><circle cx="55" cy="55" r="' + r + '" class="tkh-a-val" stroke-dasharray="' + f.toFixed(1) + ' ' + c.toFixed(1) + '" transform="rotate(-90 55 55)"/></svg>'
      + '<div class="tkh-a-tx"><b>' + t(a.txt != null ? a.txt : fmtPct(p)) + '</b><span>' + t(a.lib || '') + '</span></div></div>';
  }
  window.tkHero = function(o){
    o = o || {};
    var h = '<section class="tkh' + (o.clic ? ' tkh-clic' : '') + '"' + (o.clic ? ' onclick="' + o.clic + '"' : '') + '><div class="tkh-photo" aria-hidden="true"></div><div class="tkh-haut">';
    if (o.anneau) h += anneau(o.anneau) + '<div class="tkh-sep"></div>';
    h += '<div class="tkh-info">';
    if (o.chiffre) h += '<div class="tkh-chiffre"><span class="tkh-ic">' + svg(o.chiffre.icone) + '</span><div><b>' + t(o.chiffre.val) + '</b><span>' + t(o.chiffre.lib) + '</span></div></div>';
    if (o.puces && o.puces.length) h += '<div class="tkh-puces">' + o.puces.map(function(p){
      return '<button type="button" class="tkh-puce ' + (p.etat || '') + '"' + (p.clic ? ' onclick="event.stopPropagation();' + p.clic + '"' : '') + '><b>' + t(p.val) + '</b><span>' + t(p.lib) + '</span></button>'; }).join('') + '</div>';
    h += '</div></div>';
    if (o.barre){
      var bp = o.barre.pct == null || isNaN(o.barre.pct) ? 0 : Math.max(0, Math.min(100, o.barre.pct));
      h += '<div class="tkh-bas"><div class="tkh-bas-g"><div class="tkh-piste"><div class="tkh-rempli" style="width:' + bp.toFixed(1) + '%"></div></div>'
        + '<div class="tkh-obj">' + svg('cible') + '<span>' + t(o.barre.lib) + '</span>' + (o.barre.note ? '<em>' + t(o.barre.note) + '</em>' : '') + '</div></div>'
        + (o.barre.badge != null ? '<div class="tkh-bulle"><b>' + t(o.barre.badge) + '</b><span>' + t(o.barre.badgeLib || '') + '</span></div>' : '') + '</div>';
    }
    if (o.devise) h += '<div class="tkh-devise">' + t(o.devise) + ' <span>✦</span></div>';
    return h + '</section>';
  };
  window.tkHeroPct = fmtPct;
})();
