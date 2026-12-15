(function(){
  'use strict';
  if(window.__mgtV453Lot2BottomNavRan) return;
  window.__mgtV453Lot2BottomNavRan=true;

  /* Barre du bas : les 4 écrans les plus utilisés + « Menu » qui ouvre TOUS les écrans.
     Avant : 8 boutons dans une barre qui défilait de côté (SAV, Machines, Listing invisibles
     sans glisser) et pas d'Accueil (bouton rond flottant qui cachait le contenu). */
  /* 11/12/2026 : même barre que le CRM de l'associé (Offres, Calendrier, Tâches, Facturation, Clients, Plus) ;
     l'Accueil reste le bouton rond et la tuile de « Tous les écrans ». */
  var ITEMS=[
    ['offres','Offres'],
    ['calendar','Calendrier'],
    ['tasks','Tâches'],
    ['billing','Facturation'],
    ['clients','Clients'],
    ['__menu','Plus']
  ];
  var PRINCIPAUX=['offres','calendar','tasks','billing','clients'];
  /* Écrans retirés du menu « Tous les écrans » (demande du 02/11/2026) : Communication, Rendez-vous, Commercial. */
  var ECRANS_RETIRES=['communication','appointments','commercial','projetos','visits'];   /* + Projets et Visites (11/12/2026) */
  var ICONE_MENU='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" focusable="false"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg>';

  function iconHtml(id){
    if(id==='__menu') return ICONE_MENU;
    var nav=document.querySelector('.sidebar [data-module="'+id+'"]');
    var ic=nav&&nav.querySelector('.navIcon');
    return ic?ic.innerHTML:'<span>◆</span>';
  }
  function esc(t){return String(t==null?'':t).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function libelle(el){
    var t=''; el.childNodes.forEach(function(n){ if(!(n.classList&&n.classList.contains('navIcon'))) t+=' '+(n.textContent||''); });
    t=t.replace(/\s+/g,' ').trim(); return t||el.getAttribute('title')||el.getAttribute('data-module');
  }

  /* Feuille « Menu » : tous les écrans du CRM, construits depuis le menu latéral (toujours à jour). */
  function feuille(){
    var f=document.getElementById('mgtNavSheet'); if(f) return f;
    f=document.createElement('div'); f.id='mgtNavSheet'; f.className='mgtNavSheet'; f.hidden=true;
    f.innerHTML='<div class="mgtNavSheetFond" data-nav-fermer></div><div class="mgtNavSheetPanneau" role="dialog" aria-modal="true" aria-label="Tous les écrans"><div class="mgtNavSheetTete"><strong>Tous les écrans</strong><button type="button" class="mgtNavSheetFermer" data-nav-fermer aria-label="Fermer">✕</button></div><div class="mgtNavSheetGrille"></div><button type="button" class="mgtNavSheetGtm">← Retour à GTM Groupe</button></div>';
    document.body.appendChild(f);
    f.querySelectorAll('[data-nav-fermer]').forEach(function(b){ b.addEventListener('click',fermer); });
    f.querySelector('.mgtNavSheetGtm').addEventListener('click',function(){ fermer(); var g=document.getElementById('gtm-back-btn'); if(g) g.click(); else { try{ parent.postMessage({type:'gtm-mgt-back'},'*'); }catch(e){} } });
    document.addEventListener('keydown',function(e){ if(e.key==='Escape'&&!f.hidden) fermer(); });
    return f;
  }
  function remplir(){
    var f=feuille(), grille=f.querySelector('.mgtNavSheetGrille'), vus={}, html='';
    var actuel=(typeof CURRENT_MODULE!=='undefined'&&CURRENT_MODULE)?CURRENT_MODULE:'dashboard';
    document.querySelectorAll('.sidebar [data-module]').forEach(function(el){
      var id=el.getAttribute('data-module'); if(!id||vus[id]) return; vus[id]=1;
      if(ECRANS_RETIRES.indexOf(id)>=0) return;
      var ic=el.querySelector('.navIcon');
      html+='<button type="button" class="mgtNavTile'+(id===actuel?' active':'')+'" data-nav-ecran="'+esc(id)+'"><span class="mgtNavTileIcone">'+(ic?ic.innerHTML:'◆')+'</span><span class="mgtNavTileNom">'+esc(libelle(el))+'</span></button>';
    });
    grille.innerHTML=html;
    grille.querySelectorAll('[data-nav-ecran]').forEach(function(b){ b.addEventListener('click',function(){ fermer(); if(typeof openModule==='function') openModule(b.getAttribute('data-nav-ecran')); }); });
  }
  function ouvrir(){ remplir(); var f=feuille(); f.hidden=false; document.body.classList.add('mgt-nav-sheet-ouverte'); marquerMenu(true); }
  function fermer(){ var f=document.getElementById('mgtNavSheet'); if(f) f.hidden=true; document.body.classList.remove('mgt-nav-sheet-ouverte'); marquerMenu(false); }
  function marquerMenu(ouvert){
    var bar=document.getElementById('mgtBottomNav'); if(!bar) return; var m=bar.querySelector('[data-mgt-bn="__menu"]'); if(!m) return;
    var actuel=(typeof CURRENT_MODULE!=='undefined'&&CURRENT_MODULE)?CURRENT_MODULE:'dashboard';
    m.classList.toggle('active', ouvert || PRINCIPAUX.indexOf(String(actuel))<0);
    m.setAttribute('aria-expanded', ouvert?'true':'false');
  }

  function build(){
    var bar=document.getElementById('mgtBottomNav');
    if(!bar){
      bar=document.createElement('nav');
      bar.id='mgtBottomNav'; bar.className='mgtBottomNav';
      bar.setAttribute('role','navigation');
      bar.setAttribute('aria-label','Navigation mobile');
      document.body.appendChild(bar);
    }
    bar.innerHTML=ITEMS.map(function(it){
      var id=it[0], label=it[1];
      return '<button type="button" class="mgtBnItem" data-mgt-bn="'+id+'" aria-label="'+label+'" title="'+label+'">'
        +'<span class="mgtBnIcon">'+iconHtml(id)+'</span>'
        +'<span class="mgtBnLabel">'+label+'</span>'
        +'</button>';
    }).join('');
    bar.querySelectorAll('[data-mgt-bn]').forEach(function(b){
      b.addEventListener('click',function(){
        var id=b.getAttribute('data-mgt-bn');
        if(id==='__menu'){ var f=document.getElementById('mgtNavSheet'); if(f&&!f.hidden) fermer(); else ouvrir(); return; }
        fermer(); if(typeof openModule==='function') openModule(id);
      });
    });
    document.body.classList.add('has-mgt-bottomnav');
  }

  function setActive(id){
    var fs=document.getElementById('mgtNavSheet'); if(fs&&!fs.hidden) fermer();
    var bar=document.getElementById('mgtBottomNav'); if(!bar) return;
    bar.querySelectorAll('[data-mgt-bn]').forEach(function(b){
      var bid=b.getAttribute('data-mgt-bn');
      if(bid==='__menu') b.classList.toggle('active', PRINCIPAUX.indexOf(String(id))<0);
      else b.classList.toggle('active', bid===String(id));
    });
  }

  /* Reutilise le mecanisme d'etat actif existant sans toucher a openModule. */
  if(typeof window.setActiveMenu==='function' && !window.setActiveMenu.__mgtLot2Wrapped){
    var _sam=window.setActiveMenu;
    var wrapped=function(id){ _sam.apply(this,arguments); try{ setActive(id); }catch(e){globalThis.__mgtC&&globalThis.__mgtC(97,e)} };
    wrapped.__mgtLot2Wrapped=true;
    window.setActiveMenu=wrapped;
  }

  function init(){
    build();
    setActive((typeof CURRENT_MODULE!=='undefined'&&CURRENT_MODULE)?CURRENT_MODULE:'dashboard');
  }
  init();
  if(document.readyState!=='complete'){ window.addEventListener('load',function(){ build(); setActive((typeof CURRENT_MODULE!=='undefined'&&CURRENT_MODULE)?CURRENT_MODULE:'dashboard'); }); }
})();
