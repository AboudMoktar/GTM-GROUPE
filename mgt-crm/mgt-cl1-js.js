/* =====================================================================
   MGT CRM V4.6.9_CL1 — CLASSEMENT DES OFFRES / PROJETS (maquette validée le 26/11/2026)
   Offres EN COURS classées : 1) probabilité de réussite (%)  2) évaluation = progression du projet (0–200 %, module Projets)
   3) valeur de l'offre (€ HT)  4) importance du client (A, B, C ; « Importance pour les offres »). Critère manquant : après,
   « à compléter ». Gagnées / perdues : après les offres en cours, sans rang.
   - Cartes (onglets Morgan / Macpi / Autres) : tri « Classement » par défaut, rang #, barre de probabilité, évaluation,
     valeur, valeur pondérée (valeur × probabilité), client A/B/C ; résumé en tête (valeur totale, pondérée, tranches).
   - Statistiques : bloc « Classement des projets » (cet onglet, ou Morgan + Macpi), clic = aperçu de l'offre ;
     même classement dans l'aperçu / PDF / Word / Excel (feuille « Classement »). Aucun prix d'achat ni marge dans ce bloc.
   - Lecture seule : aucune donnée n'est modifiée.
   ===================================================================== */
(function(){
'use strict';
var VERSION='V4.6.9_CL1',E=window.MGT_OFFRES_EVAL;
if(!E){console.error('[CL1] module évaluation des offres absent');return;}
var LV={A:3,B:2,C:1};
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(m){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m];});}
function F(k){try{return fields[k];}catch(e){return k;}}
function clients(){try{return Array.isArray(CLIENTS)?CLIENTS:[];}catch(e){return [];}}
function eur(n){return n==null?'—':Math.round(n).toLocaleString('fr-FR').replace(/[  ]/g,' ')+' €';}
function valeur(o){try{if(Array.isArray(o.lignes)&&o.lignes.length&&window.MGT_LINES){var t=MGT_LINES.calcTotals(o.lignes);if(t&&Number.isFinite(+t.totalHT))return +t.totalHT;}}catch(e){globalThis.__mgtC&&globalThis.__mgtC(367,e)}try{return quoteAmount(o)||0;}catch(e){return 0;}}
/* évaluation = progression du projet associé (0–200 %) ; null si aucun projet */
var projIdx=null;
function indexProjets(){projIdx=new Map();try{projetEntries().forEach(function(r){var k=String(r&&r.projet&&r.projet.id);if(r&&r.projet&&!projIdx.has(k))projIdx.set(k,r.projet);});}catch(e){globalThis.__mgtC&&globalThis.__mgtC(368,e)}}
function evaluation(c,o,i){try{var info=offerProjetInfo(c,o,i);if(!info)return null;if(!projIdx)indexProjets();var p=projIdx.get(String(info.id));if(!p)return null;var v=Number(projetAvP(p));return Number.isFinite(v)?Math.max(0,Math.min(200,v)):null;}catch(e){return null;}}
function info(c,o,i){var k=E.result(o),p=E.prob(o),im=E.importance(c)||{},v=valeur(o),ev=evaluation(c,o,i),d=0;try{d=+(parseDateValue(o.sentDate||o.date||'')||0);}catch(e){globalThis.__mgtC&&globalThis.__mgtC(369,e)}
  return {c:c,o:o,i:i,cid:String(c[F('id')]),k:k,run:k==='run',p:p,ev:ev,v:v,niv:im.level||'',lv:LV[im.level]||0,d:d,pond:p==null?null:v*p/100,
    manque:[p==null?'probabilité':null,ev==null?'évaluation (projet)':null].filter(Boolean)};}
function cmp(a,b){if(a.run!==b.run)return a.run?-1:1;
  if(a.run){if((a.p==null)!==(b.p==null))return a.p==null?1:-1;if(a.p!==b.p)return b.p-a.p;
    if((a.ev==null)!==(b.ev==null))return a.ev==null?1:-1;if(a.ev!==b.ev)return b.ev-a.ev;}
  if(a.v!==b.v)return b.v-a.v;if(a.lv!==b.lv)return b.lv-a.lv;return b.d-a.d;}
function classer(L){indexProjets();var R=L.map(function(x){return info(x.c||x.client,x.o||x.offer,x.i!=null?x.i:x.index);}).sort(cmp),n=0;R.forEach(function(r){r.rang=r.run?++n:null;});projIdx=null;return R;}
function couleur(p){return p==null?'cl1Nd':p>=75?'cl1Hi':p>=50?'cl1Mid':'cl1Lo';}
function synthese(R){var run=R.filter(function(r){return r.run;}),s={n:run.length,v:0,pond:0,t:[{l:'≥ 75 %',n:0,v:0},{l:'50–74 %',n:0,v:0},{l:'< 50 %',n:0,v:0},{l:'non renseignée',n:0,v:0}]};
  run.forEach(function(r){s.v+=r.v;if(r.pond!=null)s.pond+=r.pond;var k=r.p==null?3:r.p>=75?0:r.p>=50?1:2;s.t[k].n++;s.t[k].v+=r.v;});return s;}
function syntheseHtml(s,titre){return '<div class="cl1Sum" role="group" aria-label="'+esc(titre)+'"><div class="cl1SumT">'+esc(titre)+'</div><div class="cl1SumK"><span><b>'+s.n+'</b> projet(s) en cours</span><span>Valeur totale <b>'+eur(s.v)+'</b></span><span>Valeur pondérée <b>'+eur(s.pond)+'</b></span></div>'
  +'<div class="cl1Tr">'+s.t.filter(function(t){return t.n;}).map(function(t,i){return '<span class="cl1TrI '+['cl1Hi','cl1Mid','cl1Lo','cl1Nd'][s.t.indexOf(t)]+'">'+esc(t.l)+' : '+t.n+' · '+eur(t.v)+'</span>';}).join('')+'</div></div>';}
/* ---------------- cartes ---------------- */
function bandeau(r){var p=r.p==null?0:r.p;
  return '<div class="cl1Bar '+couleur(r.p)+'" data-cl1="1"><div class="cl1L1"><span class="cl1Rang">'+(r.rang?'#'+r.rang:esc({win:'Gagnée',lost:'Perdue'}[r.k]||''))+'</span>'
    +'<span class="cl1Prob"><span class="cl1Track" aria-hidden="true"><span style="width:'+p+'%"></span></span><b>'+(r.p==null?'— %':r.p+' %')+'</b> réussite</span>'
    +'<span>Évaluation <b>'+(r.ev==null?'—':Math.round(r.ev)+' %')+'</b></span><span class="cl1Niv">Client <b>'+esc(r.niv||'—')+'</b></span></div>'
    +'<div class="cl1L2"><span>Valeur <b>'+eur(r.v)+'</b></span><span>Pondérée <b>'+(r.pond==null?'—':eur(r.pond))+'</b></span>'+(r.run&&r.manque.length?'<span class="cl1Manque">à compléter : '+esc(r.manque.join(', '))+'</span>':'')+'</div></div>';}
function cleCarte(a){var b=a.querySelector('[data-ofp-open],[data-conv-open],[data-offre-edit],[data-ofx-open]');if(!b)return null;var v=b.getAttribute('data-ofp-open')||b.getAttribute('data-conv-open')||b.getAttribute('data-offre-edit')||b.getAttribute('data-ofx-open');
  var m=/^(.*)\|(\d+)$/.exec(String(v||''));return m?{cid:m[1],i:+m[2]}:null;}
var occupe=false;
function decorer(){var wrap=document.getElementById('offresCardsWrap');if(!wrap||occupe)return;var st;try{st=offresUIState;}catch(e){return;}
  var sel=document.getElementById('offresSort');if(sel&&!sel.querySelector('option[value="classement"]')){var op=document.createElement('option');op.value='classement';op.textContent='Classement (probabilité, évaluation, valeur, client)';sel.insertBefore(op,sel.firstChild);}
  if(sel&&st.sort==='classement'&&sel.value!=='classement')sel.value='classement';
  var cards=[].slice.call(wrap.querySelectorAll(':scope > article.offresCard'));if(!cards.length||cards.every(function(a){return a.querySelector(':scope > .cl1Bar');})&&wrap.querySelector(':scope > .cl1Sum'))return;
  occupe=true;try{var C={};clients().forEach(function(c){C[String(c[F('id')])]=c;});
    var L=[];cards.forEach(function(a){var k=cleCarte(a),c=k&&C[k.cid],o=c&&(c.Offres||[])[k.i];if(o)L.push({el:a,c:c,o:o,i:k.i});});
    var R=classer(L),by=new Map();R.forEach(function(r){by.set(r.cid+'|'+r.i,r);});
    L.forEach(function(x){var r=by.get(String(x.c[F('id')])+'|'+x.i),old=x.el.querySelector(':scope > .cl1Bar');if(old)old.remove();if(r)x.el.insertAdjacentHTML('afterbegin',bandeau(r));x.el.classList.add('cl1Card');});
    var sum=wrap.querySelector(':scope > .cl1Sum');if(sum)sum.remove();
    if(st.sort==='classement'){var ord=R.map(function(r){var x=L.find(function(y){return String(y.c[F('id')])===r.cid&&y.i===r.i;});return x&&x.el;}).filter(Boolean);ord.forEach(function(el){wrap.appendChild(el);});}
    wrap.insertAdjacentHTML('afterbegin',syntheseHtml(synthese(R),'Classement de cet onglet'));}
  finally{occupe=false;}}
try{if(!offresUIState.sort||offresUIState.sort==='avancement-desc')offresUIState.sort='classement';}catch(e){globalThis.__mgtC&&globalThis.__mgtC(370,e)}
(function(){var tm=null,obs=new MutationObserver(function(){if(occupe)return;clearTimeout(tm);tm=setTimeout(decorer,30);});
  function brancher(){var w=document.getElementById('offresCardsWrap');if(w&&!w.__cl1){w.__cl1=1;obs.observe(w,{childList:true});decorer();}}
  new MutationObserver(brancher).observe(document.body,{childList:true,subtree:true});brancher();})();
document.addEventListener('change',function(e){if(e.target&&e.target.id==='offresSort'){try{offresUIState.sort=e.target.value;}catch(x){globalThis.__mgtC&&globalThis.__mgtC(371,x)}setTimeout(decorer,60);}},true);
/* ---------------- statistiques ---------------- */
var portee='onglet',dernierL=null;
function lignesStats(Lfiltre,fam){if(portee==='mm'){var T=[];try{offerEntries().forEach(function(x){var f=E.family(x.offer);if(f==='MORGAN'||f==='MACPI')T.push({c:x.client,o:x.offer,i:x.index});});}catch(e){globalThis.__mgtC&&globalThis.__mgtC(372,e)}return classer(T);}
  return classer((Lfiltre||[]).map(function(r){return {c:r.c,o:r.o,i:r.x?r.x.index:r.i};}));}
function ref(r){var s='';try{s=offerReference(r.c,r.o,r.i);}catch(e){globalThis.__mgtC&&globalThis.__mgtC(373,e)}return String(r.o.offerId||s||'');}
function statsHtml(L,fam){dernierL=L;var R=lignesStats(L,fam),run=R.filter(function(r){return r.run;}),s=synthese(R);
  var rows=run.map(function(r){return '<tr data-cl1-ouvrir="'+esc(r.cid)+'|'+r.i+'" tabindex="0" title="Ouvrir l’aperçu de l’offre"><td class="cl1C">'+r.rang+'</td><td><b>'+esc(r.c[F('name')]||'')+'</b><br><small>'+esc(ref(r))+(r.o.marque?' · '+esc(r.o.marque):'')+'</small></td>'
    +'<td class="cl1N"><span class="cl1Pill '+couleur(r.p)+'">'+(r.p==null?'—':r.p+' %')+'</span></td><td class="cl1N">'+(r.ev==null?'—':Math.round(r.ev)+' %')+'</td><td class="cl1N">'+eur(r.v)+'</td><td class="cl1N">'+(r.pond==null?'—':eur(r.pond))+'</td><td class="cl1C">'+esc(r.niv||'—')+'</td></tr>';}).join('');
  return '<section class="cl1Stats" id="cl1Stats"><div class="cl1StH"><h3>Classement des projets — du plus important au moins important</h3><label>Portée <select id="cl1Portee"><option value="onglet"'+(portee==='onglet'?' selected':'')+'>Cet onglet (filtres appliqués)</option><option value="mm"'+(portee==='mm'?' selected':'')+'>Morgan + Macpi (toutes les offres)</option></select></label></div>'
    +syntheseHtml(s,portee==='mm'?'Morgan + Macpi':'Cet onglet')
    +'<div class="cl1TW"><table class="cl1T"><thead><tr><th>#</th><th>Client · offre</th><th>Probabilité</th><th>Évaluation</th><th>Valeur HT</th><th>Pondérée</th><th>Client</th></tr></thead><tbody>'+(rows||'<tr><td colspan="7" class="cl1Vide">Aucune offre en cours.</td></tr>')+'</tbody></table></div>'
    +'<p class="cl1Note">Ordre : probabilité de réussite, puis évaluation (progression du projet), puis valeur, puis importance du client. Valeur pondérée = valeur × probabilité. Offres en cours uniquement.</p></section>';}
document.addEventListener('change',function(e){if(e.target&&e.target.id==='cl1Portee'){portee=e.target.value;try{var st=MGT_OFFRES_STATS.state(),b=document.getElementById('cl1Stats');var L=dernierL||(MGT_OFFRES_STATS.rows(st.fam)||[]);if(b)b.outerHTML=statsHtml(L,st.fam);}catch(x){console.warn('[CL1]',x);}}});
function ouvrirLigne(t){var tr=t&&t.closest&&t.closest('[data-cl1-ouvrir]');if(!tr)return false;var m=/^(.*)\|(\d+)$/.exec(tr.getAttribute('data-cl1-ouvrir'));if(!m)return false;
  try{if(window.MGT_OFFER_PREVIEW&&MGT_OFFER_PREVIEW.openCard){MGT_OFFER_PREVIEW.openCard(m[1],+m[2]);return true;}}catch(e){globalThis.__mgtC&&globalThis.__mgtC(374,e)}try{openOffreEdit(m[1],+m[2]);}catch(e){globalThis.__mgtC&&globalThis.__mgtC(375,e)}return true;}
document.addEventListener('click',function(e){if(ouvrirLigne(e.target))e.preventDefault();});
document.addEventListener('keydown',function(e){if(e.key==='Enter'&&ouvrirLigne(e.target))e.preventDefault();});
/* documents : même classement, SANS prix d'achat ni marge */
function doc(d,L,mg){var R=lignesStats(L,null).filter(function(r){return r.run;}),s=synthese(R);
  var rows=R.map(function(r){return [String(r.rang),String(r.c[F('name')]||'')+' · '+ref(r),r.p==null?'—':r.p+' %',r.ev==null?'—':Math.round(r.ev)+' %',eur(r.v),r.pond==null?'—':eur(r.pond),r.niv||'—'];});
  var bl=[{type:'h',text:'Classement des projets — '+(portee==='mm'?'Morgan + Macpi':'cet onglet')+' : '+s.n+' en cours · valeur '+eur(s.v)+' · pondérée '+eur(s.pond)},
    {type:'table',cols:['#','Client · offre','Probabilité','Évaluation','Valeur HT','Pondérée','Client'],rows:rows,right:[0,2,3,4,5],empty:'Aucune offre en cours.'}];
  if(Array.isArray(d.blocks))d.blocks.splice(1,0,bl[0],bl[1]);
  if(Array.isArray(d.xlsxSheets))d.xlsxSheets.splice(1,0,{title:'Classement des projets',subtitle:(portee==='mm'?'Morgan + Macpi':'Cet onglet')+' · probabilité, évaluation, valeur, client',banner:d.banner||'',generated:d.generated,user:d.user,sheet:'Classement',
    blocks:[{type:'table',main:true,cols:['Rang','Client','N° offre','Marque','Probabilité (%)','Évaluation (%)','Valeur HT (€)','Pondérée (€)','Importance client'],
      rows:R.map(function(r){return [r.rang,String(r.c[F('name')]||''),ref(r),String(r.o.marque||''),r.p==null?'':r.p,r.ev==null?'':Math.round(r.ev),Math.round(r.v*100)/100,r.pond==null?'':Math.round(r.pond*100)/100,r.niv||''];}),empty:'Aucune offre en cours.'}]});
  if(Array.isArray(d.meta))d.meta.push(['Classement des projets','probabilité, puis évaluation (progression du projet), puis valeur, puis importance du client']);return d;}
window.MGT_CL1={version:VERSION,classer:classer,statsHtml:statsHtml,doc:doc,decorer:decorer,portee:function(v){if(v)portee=v;return portee;}};
})();
