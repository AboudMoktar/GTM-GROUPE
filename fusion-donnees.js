// ============================================================
// FUSION À TROIS VERSIONS (23/12/2026) — fiabilisation de la gestion de stock
// ============================================================
// Le document de configuration du suivi (articles, nomenclatures, marges, commandes) est écrit en entier.
// Une session ouverte depuis longtemps pouvait donc remplacer les données récentes d'un autre appareil.
// gtmFusion3(base, moi, serveur) ne reprend de « moi » que ce qui a été changé depuis « base » :
//  - objets : élément par élément ;
//  - listes complétées des deux côtés (journaux, historiques) : les deux ajouts sont gardés ;
//  - listes d'éléments avec « id » : élément par élément ;
//  - même élément changé des deux côtés : la dernière saisie (moi) l'emporte ; un élément modifié ailleurs
//    n'est jamais supprimé.
// Vide, absent, [] et {} sont équivalents (Firebase ne garde pas les listes et objets vides).
// Chargé par l'application (index.html) et par le suivi (suivi-commandes.html).
(function(racine){
  'use strict';
  function carte(x){ return !!x && typeof x === 'object' && !Array.isArray(x); }
  function canon(x){
    if(x === null || x === undefined) return undefined;
    if(Array.isArray(x)) return x.length ? x.map(function(v){ var c = canon(v); return c === undefined ? null : c; }) : undefined;
    if(typeof x === 'object'){ var o = {}, n = 0; Object.keys(x).sort().forEach(function(k){ var c = canon(x[k]); if(c !== undefined){ o[k] = c; n++; } }); return n ? o : undefined; }
    return x;
  }
  function T(x){ var c = canon(x); return c === undefined ? '' : JSON.stringify(c); }
  function avecIds(l){ var vus = {}; return Array.isArray(l) && l.length > 0 && l.every(function(x){ if(!carte(x) || !x.id || vus[x.id]) return false; vus[x.id] = 1; return true; }); }
  function commencePar(l, b){ return l.length >= b.length && b.every(function(x, i){ return T(x) === T(l[i]); }); }
  function fusion(base, moi, srv, prof){
    var tb = T(base), tm = T(moi), ts = T(srv);
    if(tm === tb || tm === ts) return srv;
    if(ts === tb) return moi;
    if(tm === '') return srv;            // supprimé ici, modifié ailleurs : on garde
    if(ts === '' || prof <= 0) return moi;
    if(carte(moi) && carte(srv)){
      var b = carte(base) ? base : {}, o = {};
      Object.keys(srv).concat(Object.keys(moi)).forEach(function(k){ if(k in o) return; var v = fusion(b[k], moi[k], srv[k], prof - 1); if(v !== undefined) o[k] = v; });
      return o;
    }
    if(Array.isArray(moi) && Array.isArray(srv)){
      var lb = Array.isArray(base) ? base : [];
      if(commencePar(moi, lb) && commencePar(srv, lb)) return srv.concat(moi.slice(lb.length));
      if(avecIds(moi) && avecIds(srv) && (!lb.length || avecIds(lb))){
        var idx = function(l){ var m = {}; l.forEach(function(x){ m[x.id] = x; }); return m; }, B = idx(lb), M = idx(moi), S = idx(srv), out = [];
        srv.concat(moi.filter(function(x){ return !S[x.id]; })).forEach(function(x){ var v = fusion(B[x.id], M[x.id], S[x.id], prof - 1); if(v !== undefined && v !== null) out.push(v); });
        return out;
      }
    }
    return moi;
  }
  racine.gtmFusion3 = function(base, moi, srv){ return fusion(base, moi, srv, 6); };
  racine.gtmMemeDonnee = function(a, b){ return T(a) === T(b); };
})(window);
