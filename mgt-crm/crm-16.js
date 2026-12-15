(function(){
  'use strict';
  if(window.__mgtV454Phases234Ran) return;
  window.__mgtV454Phases234Ran=true;

  var FAM={MORGAN:'Offres Morgan',MACPI:'Offres Macpi',AUTRE:'Autres offres'};
  function famLabel(k){ return FAM[k]||'Offres'; }
  function famKeys(){ return ['MORGAN','MACPI','AUTRE']; }
  function groupCountsAll(){
    var g={MORGAN:0,MACPI:0,AUTRE:0};
    try{ offerEntries().forEach(function(x){ var k=offerMarqueGroup(x.offer); if(g[k]!==undefined) g[k]++; }); }catch(e){globalThis.__mgtC&&globalThis.__mgtC(103,e)}
    return g;
  }

  var ICONS={
    MORGAN:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7l9-4 9 4-9 4-9-4z"/><path d="M3 7v10l9 4 9-4V7"/><path d="M12 11v10"/></svg>',
    MACPI:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="12" cy="7" rx="8" ry="3"/><path d="M4 7v10c0 1.7 3.6 3 8 3s8-1.3 8-3V7"/><path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/></svg>',
    AUTRE:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>'
  };
  var LOUPE='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg>';
  var BACK='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>';

  /* reference vers le rendu "liste famille" existant (lot5c, enveloppe par lot5r) */
  var baseRender=window.renderOffresModule;

  function moduleEl(){ return document.getElementById('offresModule'); }

  function buildHome(){
    var mod=moduleEl(); if(!mod) return;
    if(document.getElementById('offresHome')) return;
    var home=document.createElement('div'); home.className='offresHome'; home.id='offresHome';
    home.innerHTML=famKeys().map(function(k){
      return '<button type="button" class="offresHomeCard" data-offres-family="'+k+'">'
        +'<span class="offresHomeIc" aria-hidden="true">'+ICONS[k]+'</span>'
        +'<span class="offresHomeLabel">'+famLabel(k)+'</span>'
        +'<span class="offresHomeCount" data-offres-homecount="'+k+'">0 offre</span>'
        +'</button>';
    }).join('');
    var head=mod.querySelector('.offresModuleHead');
    if(head&&head.parentNode) head.parentNode.insertBefore(home,head.nextSibling); else mod.insertBefore(home,mod.firstChild);
    home.querySelectorAll('[data-offres-family]').forEach(function(b){
      b.onclick=function(){ offresUIState.view=b.getAttribute('data-offres-family'); offresUIState.q=''; var si=document.getElementById('offresFamilySearch'); if(si){si.value='';} renderHub(); };
    });
  }

  function buildBar(){
    var mod=moduleEl(); if(!mod) return;
    if(document.getElementById('offresFamilyBar')) return;
    var bar=document.createElement('div'); bar.className='offresFamilyBar'; bar.id='offresFamilyBar'; bar.hidden=true;
    bar.innerHTML='<button type="button" class="offresBackBtn" id="offresBackBtn">'+BACK+'<span>Retour</span></button>'
      +'<h3 class="offresFamilyTitle" id="offresFamilyTitle"></h3>'
      +'<div class="offresSearchBox">'
      +'<button type="button" class="offresSearchToggle" id="offresSearchToggle" aria-label="Rechercher une offre" title="Rechercher" hidden>'+LOUPE+'</button>'
      +'<input type="search" id="offresFamilySearch" class="offresFamilySearch" placeholder="Rechercher : référence, client, désignation…">'
      +'<button type="button" class="offresSearchClear" id="offresSearchClear" aria-label="Effacer la recherche" hidden>\u2715</button>'
      +'</div>';
    var home=document.getElementById('offresHome');
    if(home&&home.parentNode) home.parentNode.insertBefore(bar,home.nextSibling); else mod.insertBefore(bar,mod.firstChild);
    document.getElementById('offresBackBtn').onclick=function(){ offresUIState.view=''; offresUIState.q=''; var si=document.getElementById('offresFamilySearch'); if(si){si.value='';} var sc=document.getElementById('offresSearchClear'); if(sc) sc.hidden=true; renderHub(); };
    var tog=document.getElementById('offresSearchToggle'), inp=document.getElementById('offresFamilySearch'), clr=document.getElementById('offresSearchClear');
    tog.onclick=function(){ if(inp.hidden){ inp.hidden=false; clr.hidden=false; inp.focus(); } else { inp.value=''; offresUIState.q=''; inp.hidden=true; clr.hidden=true; renderFamily(); } };
    // Champ de recherche toujours visible dans une marque ; la croix n'apparaît que s'il y a du texte.
    inp.oninput=function(){ offresUIState.q=inp.value; clr.hidden=!inp.value; renderFamily(); };
    clr.onclick=function(){ inp.value=''; offresUIState.q=''; clr.hidden=true; renderFamily(); inp.focus(); };
  }

  function renderFamily(){
    if(!offresUIState.view) return;
    offresUIState.tab=offresUIState.view;
    try{ if(typeof baseRender==='function') baseRender(); }catch(e){ console.warn('[V454] renderFamily',e); }
    var tabs=document.getElementById('offresTabs'); if(tabs) tabs.style.display='none';
  }

  function renderHub(){
    var mod=moduleEl(); if(!mod) return;
    buildHome(); buildBar();
    var home=document.getElementById('offresHome');
    var bar=document.getElementById('offresFamilyBar');
    var tabs=document.getElementById('offresTabs');
    var wrap=document.getElementById('offresCardsWrap');
    var filters=mod.querySelector('.offresFilters');
    var stats=document.getElementById('offresStats');
    var tableWrap=mod.querySelector('.offresTableWrap');
    var view=offresUIState.view||'';
    var isHome=!view;
    if(home){
      var g=groupCountsAll();
      home.querySelectorAll('[data-offres-homecount]').forEach(function(el){ var k=el.getAttribute('data-offres-homecount'); var n=g[k]||0; el.textContent=n+' offre'+(n>1?'s':''); });
      home.hidden=!isHome;
    }
    if(bar) bar.hidden=isHome;
    if(filters) filters.style.display='none';
    if(tableWrap) tableWrap.style.display='none';
    if(tabs) tabs.style.display='none';
    if(stats) stats.style.display=isHome?'none':'';
    if(isHome){
      // compteur du titre : toutes les offres (les cartes ne sont dessinées qu'à l'ouverture d'une marque)
      try{ var cnt=document.getElementById('offresCount'); if(cnt) cnt.textContent=offerEntries().length; }catch(e){}
      if(wrap) wrap.innerHTML='<div class="dashEmpty">Choisissez une famille d\'offres ci-dessus.</div>';
      if(stats) stats.innerHTML='';
    } else {
      var t=document.getElementById('offresFamilyTitle'); if(t) t.textContent=famLabel(view);
      renderFamily();
    }
  }

  /* Le module s'ouvre toujours sur la page d'accueil. */
  try{
    // MODULES est une constante (pas window.MODULES) : l'ancien test était toujours faux, et Offres
    // dessinait toutes les cartes de la première marque sous les tuiles de choix.
    if(typeof MODULES!=='undefined'&&MODULES.offres){
      MODULES.offres.open=function(){ offresUIState.view=''; offresUIState.q=''; renderHub(); };
    }
  }catch(e){globalThis.__mgtC&&globalThis.__mgtC(104,e)}

  /* Intercepte tous les rendus internes du module. */
  window.renderOffresModule=renderHub;
  try{ renderOffresModule=renderHub; }catch(e){globalThis.__mgtC&&globalThis.__mgtC(105,e)}

  /* ---- PHASE 3 : suppression visuelle du bouton Actualiser ---- */
  function removeRefresh(){ var rf=document.getElementById('offresRefreshBtn'); if(rf&&rf.parentNode) rf.parentNode.removeChild(rf); }

  /* ---- PHASE 4 : 4 marques dans le formulaire "Ajouter une nouvelle offre" ---- */
  function patchMarque(){
    var sel=document.getElementById('newOfferMarque'); if(!sel) return;
    var cur=sel.value;
    sel.innerHTML='<option value="">Choisir une marque</option>'
      +'<option value="MORGAN">Morgan</option><option value="MACPI">Macpi</option>'
      +'<option value="LOTUS">Lotus</option><option value="AUTRE">Autre</option>';
    ['MORGAN','MACPI','LOTUS','AUTRE'].indexOf(cur)>=0 ? sel.value=cur : sel.value='';
  }
  function rebindNewSave(){
    var btn=document.getElementById('offreNewSaveBtn'); if(!btn) return;
    btn.onclick=async function(){
      var clientId=document.getElementById('newOfferClient').value;
      var c=CLIENTS.find(function(x){return String(x[fields.id])===String(clientId);});
      var ref=document.getElementById('newOfferRef').value.trim();
      var amount=document.getElementById('newOfferAmount').value.trim();
      var sentDate=document.getElementById('newOfferDate').value;
      var invoiceRef=document.getElementById('newOfferInvoiceRef').value.trim();
      var validation=document.getElementById('newOfferValidation').value;
      var marqueEl=document.getElementById('newOfferMarque'), typeEl=document.getElementById('newOfferType');
      var marque=marqueEl?marqueEl.value:'', type=typeEl?typeEl.value:'';
      if(!c){toast('Sélectionnez un client.');return;}
      if(!ref){toast('La référence de l\'offre est obligatoire.');return;}
      if(!amount){toast('La valeur de l\'offre est obligatoire.');return;}
      if(!sentDate){toast('Veuillez renseigner la date de l offre.');return;}
      if(!marque){toast('La marque est obligatoire : choisissez Morgan, Macpi, Lotus ou Autre.');return;}
      if(!type){toast('Le type d\u2019offre est obligatoire.');return;}
      if(validation==='VALIDE'&&!invoiceRef){toast('Validation definitive impossible : ajoutez d abord la reference de facture.');return;}
      var file=document.getElementById('newOfferPdf').files[0]; var pdfData='',pdfName='';
      if(file){
        if(file.type!=='application/pdf'){toast('Le document doit etre un PDF.');return;}
        if(file.size>8*1024*1024){toast('Le PDF est trop volumineux (maximum 8 Mo).');return;}
        pdfData=await new Promise(function(resolve,reject){var r=new FileReader();r.onload=function(){resolve(r.result);};r.onerror=reject;r.readAsDataURL(file);});
        pdfName=file.name;
      }
      var o={offerId:ref,amount:amount,devise:document.getElementById('newOfferDevise').value,validation:validation,invoiceRef:invoiceRef,pdfData:pdfData,pdfName:pdfName,note:document.getElementById('newOfferNote').value.trim(),status:validation==='REFUSE'?'Non actif':'Actif',type:type,marque:marque,sentDate:sentDate,createdAt:new Date().toISOString(),createdBy:syncUser()};
      var offers=offerList(c).slice(); offers.push(o);
      var result=await dm.updateClient(String(c[fields.id]),{Offres:offers});
      if(!result){toast('Erreur : offre non sauvegardee.');return;}
      ;
      await rebuildClientCache();
      var mm=document.getElementById('offreNewModal'); if(mm) mm.hidden=true;
      renderHub(); if(typeof window.render==='function'){ try{window.render();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(106,e)} }
      toast('Nouvelle offre ajoutee.');
    };
  }

  function init(){
    if(!('view' in offresUIState)) offresUIState.view='';
    removeRefresh();
    buildHome(); buildBar();
    patchMarque(); rebindNewSave();
    renderHub();
  }

  if(document.readyState==='complete'||document.readyState==='interactive'){ init(); }
  else { document.addEventListener('DOMContentLoaded',init); }
  window.addEventListener('load',function(){ removeRefresh(); patchMarque(); rebindNewSave(); buildHome(); buildBar(); renderHub(); });
  setTimeout(function(){ try{ removeRefresh(); patchMarque(); rebindNewSave(); renderHub(); }catch(e){globalThis.__mgtC&&globalThis.__mgtC(107,e)} },1500);
})();
