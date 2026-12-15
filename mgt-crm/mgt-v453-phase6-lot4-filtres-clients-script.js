(function(){
  if(window.__mgtV453Lot4FiltresClients) return;
  window.__mgtV453Lot4FiltresClients=true;

  var FILTER_IDS=['clientListSearch','clientListActivityFilter','clientListVisitFilter','clientListRegionFilter','clientListCityFilter','clientListCommercialFilter','clientListGroupFilter','clientListLastVisitFilter'];

  function mk(tag,cls,html){var e=document.createElement(tag); if(cls)e.className=cls; if(html!=null)e.innerHTML=html; return e;}

  function buildModal(){
    if(document.getElementById('clientFiltersModal')) return;
    var m=mk('div','eventModal');
    m.id='clientFiltersModal'; m.hidden=true;
    m.innerHTML=''
      +'<div class="eventBox" style="width:min(760px,96%)">'
      +'<div class="eventHead"><div><div class="pilotageEyebrow">Module clients</div><h2>Filtres clients</h2></div>'
      +'<button class="secondary" id="clientFiltersCloseBtn" type="button" title="Fermer">Fermer</button></div>'
      +'<div class="clientFiltersBody" id="clientFiltersBody">'
      +'<p class="clientFiltersHint">Réglez un ou plusieurs critères : la liste se met à jour immédiatement.</p>'
      +'</div>'
      +'<div class="saveRow"><button class="secondary" id="clientFiltersResetBtn" type="button" title="Réinitialiser les critères">Reinitialiser</button>'
      +'<button id="clientFiltersApplyBtn" type="button" title="Fermer la fenetre">Fermer</button></div>'
      +'</div>';
    document.body.appendChild(m);
  }

  function ensureToggle(){
    var mod=document.getElementById('clientModule'); if(!mod) return;
    if(document.getElementById('clientFiltersToggleBtn')) return;
    var actions=mod.querySelector('.clientListActions')||mod.querySelector('.clientListHead');
    if(!actions) return;
    var b=mk('button','secondary');
    b.id='clientFiltersToggleBtn'; b.type='button';
    b.title='Filtres clients'; b.setAttribute('aria-label','Ouvrir les filtres clients');
    b.innerHTML='<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 5h18l-7 8v6l-4 2v-8z"></path></svg><span>Filtres</span><span class="clientFiltersCount" hidden></span>';
    actions.insertBefore(b,actions.firstChild);
    b.addEventListener('click',openModal);
  }

  function moveFilters(){
    var body=document.getElementById('clientFiltersBody'); if(!body) return;
    var mod=document.getElementById('clientModule'); if(!mod) return;
    var panel=mod.querySelector('.clientListFilters');
    if(panel&&!body.contains(panel)){
      var s1=mk('div','clientFiltersSection','<div class="clientFiltersSectionTitle">Critères</div>');
      s1.appendChild(panel);
      body.appendChild(s1);
    }
    var quick=mod.querySelector('.mgt45QuickFilters');
    if(quick&&!body.contains(quick)){
      var s2=mk('div','clientFiltersSection','<div class="clientFiltersSectionTitle">Filtres rapides</div>');
      s2.appendChild(quick);
      body.appendChild(s2);
      quick.querySelectorAll('[data-mgt45-quick]').forEach(function(btn){
        btn.addEventListener('click',function(){ setTimeout(function(){syncQuickActive();updateToggleState();},0); });
      });
    }
  }

  // Champ de recherche toujours visible en haut de la liste (avant : caché dans la fenêtre Filtres,
  // derrière une simple loupe). Le champ est DÉPLACÉ, pas copié : même identifiant, mêmes écouteurs.
  function placeSearch(){
    var inp=document.getElementById('clientListSearch'), mod=document.getElementById('clientModule'); if(!inp||!mod) return;
    if(inp.closest('.clientSearchBar')) return;
    var head=mod.querySelector('.clientListHead'); if(!head) return;
    var ancien=inp.closest('.clientFilterSearch');
    var bar=mk('div','clientSearchBar','<svg class="clientSearchIcon" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"></circle><line x1="16.5" y1="16.5" x2="21" y2="21"></line></svg>');
    inp.placeholder='Rechercher : nom, contact, téléphone, ville…';
    inp.setAttribute('aria-label','Rechercher un client'); inp.setAttribute('autocomplete','off');
    bar.appendChild(inp);
    var clr=mk('button','clientSearchClear','\u2715'); clr.type='button'; clr.setAttribute('aria-label','Effacer la recherche'); clr.hidden=!inp.value;
    clr.addEventListener('click',function(){ inp.value=''; inp.dispatchEvent(new Event('input',{bubbles:true})); clr.hidden=true; try{inp.focus();}catch(e){} });
    inp.addEventListener('input',function(){ clr.hidden=!inp.value; });
    bar.appendChild(clr);
    var actions=head.querySelector('.clientListActions');
    if(actions) head.insertBefore(bar,actions); else head.appendChild(bar);
    if(ancien&&!ancien.querySelector('input,select')) ancien.remove();
  }

  function syncQuickActive(){
    var q=window.__mgt45Quick||'';
    document.querySelectorAll('#clientFiltersModal [data-mgt45-quick]').forEach(function(x){
      x.classList.toggle('active',(x.getAttribute('data-mgt45-quick')||'')===q);
    });
  }

  function nbActifs(){
    var n=window.__mgt45Quick?1:0;
    for(var i=0;i<FILTER_IDS.length;i++){ if(FILTER_IDS[i]==='clientListSearch') continue; var e=document.getElementById(FILTER_IDS[i]); if(e&&String(e.value||'').trim()) n++; }
    return n;
  }
  function hasActive(){ return nbActifs()>0; }

  function updateToggleState(){
    var b=document.getElementById('clientFiltersToggleBtn'); if(!b) return;
    var n=nbActifs(); b.classList.toggle('hasActive',n>0);
    var c=b.querySelector('.clientFiltersCount'); if(c){ c.textContent=String(n); c.hidden=!n; }
  }

  function openModal(){
    buildModal(); moveFilters();
    var m=document.getElementById('clientFiltersModal'); if(!m) return;
    if(typeof refreshClientListFilterOptions==='function'){ try{refreshClientListFilterOptions();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(86,e)} }
    syncQuickActive(); updateToggleState();
    m.hidden=false;
    var c=document.getElementById('clientFiltersCloseBtn'); if(c&&c.focus) try{c.focus();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(87,e)}
  }
  function closeModal(){ var m=document.getElementById('clientFiltersModal'); if(m) m.hidden=true; }

  function resetAll(){
    if(typeof resetClientListFilters==='function'){ try{resetClientListFilters();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(88,e)} }
    else{ FILTER_IDS.forEach(function(id){var e=document.getElementById(id); if(e)e.value='';}); }
    window.__mgt45Quick='';
    var clr=document.querySelector('.clientSearchBar .clientSearchClear'), inp=document.getElementById('clientListSearch'); if(clr&&inp) clr.hidden=!inp.value;
    syncQuickActive();
    try{ if(typeof window.renderPagedClients==='function') window.renderPagedClients(); }catch(e){globalThis.__mgtC&&globalThis.__mgtC(89,e)}
    updateToggleState();
  }

  function bindStatic(){
    var m=document.getElementById('clientFiltersModal'); if(!m||m.dataset.l4bound) return;
    m.dataset.l4bound='1';
    var cb=document.getElementById('clientFiltersCloseBtn'); if(cb) cb.onclick=closeModal;
    var ab=document.getElementById('clientFiltersApplyBtn'); if(ab) ab.onclick=closeModal;
    var rb=document.getElementById('clientFiltersResetBtn'); if(rb) rb.onclick=resetAll;
    m.addEventListener('click',function(e){ if(e.target===m) closeModal(); });
    document.addEventListener('keydown',function(e){ if(e.key==='Escape'&&!m.hidden) closeModal(); });
    m.addEventListener('input',updateToggleState,true);
    m.addEventListener('change',updateToggleState,true);
    m.addEventListener('click',function(e){ var q=e.target&&e.target.closest&&e.target.closest('[data-mgt45-quick]'); if(q) setTimeout(updateToggleState,0); },true);
  }

  function buildUI(){
    try{
      ensureToggle();
      buildModal();
      moveFilters();
      placeSearch();
      bindStatic();
      syncQuickActive();
      updateToggleState();
    }catch(e){globalThis.__mgtC&&globalThis.__mgtC(90,e)}
  }

  if(document.readyState==='loading'){
    document.addEventListener('DOMContentLoaded',buildUI);
  }else{
    buildUI();
  }
  var prevSetup=window.setup;
  window.setup=function(){
    var r; if(typeof prevSetup==='function'){ r=prevSetup.apply(this,arguments); }
    buildUI();
    return r;
  };
})();
