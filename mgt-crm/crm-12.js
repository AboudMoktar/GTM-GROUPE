(function(){
  'use strict';
  if(window.__mgtV453Lot5FusionRan) return;
  window.__mgtV453Lot5FusionRan=true;

  var TABS=[
    {key:'MORGAN',label:'OFFRE MORGAN'},
    {key:'MACPI',label:'OFFRE MACPI'},
    {key:'AUTRE',label:'AUTRE OFFRE'}
  ];

  function offerMarqueGroup(o){
    var m=norm((o&&o.marque)||'');
    if(m==='morgan') return 'MORGAN';
    if(m==='macpi') return 'MACPI';
    return 'AUTRE';
  }
  function offerLinkedProjet(c,o,index){
    var list=projetList(c); var ref=(o&&o.offerId)?String(o.offerId).trim():'';
    for(var i=0;i<list.length;i++){
      var p=list[i];
      if(projetOffreIndex(p)===index) return p;
      if(ref && p && p.offerRef && String(p.offerRef).trim()===ref) return p;
    }
    return null;
  }
  function offerProjetInfo(c,o,index){
    var man=offerLinkedProjet(c,o,index);
    if(man) return {id:String(man.id),manual:true};
    if(isEligibleOffer(o)) return {id:'P-A'+c[fields.id]+'-'+index,manual:false};
    return null;
  }
  function offerAvancement(c,o,index){
    var p=offerLinkedProjet(c,o,index);
    var a=p?projetAvP(p):autoAvancement(o);
    return clampNumber(a,0,200);
  }
  function avPill(a){
    if(a>=200) return '<span class="projetPill fini">Terminé</span>';
    if(a>=100) return '<span class="projetPill apres">Apres validation</span>';
    return '<span class="projetPill avant">Avant validation</span>';
  }
  window.offerMarqueGroup=offerMarqueGroup;
  window.offerLinkedProjet=offerLinkedProjet;
  window.offerProjetInfo=offerProjetInfo;
  window.offerAvancement=offerAvancement;

  function ensureChrome(){
    var mod=document.getElementById('offresModule'); if(!mod) return;
    if(!document.getElementById('offresTabs')){
      var head=mod.querySelector('.offresModuleHead');
      var tabs=document.createElement('div'); tabs.className='offresTabs'; tabs.id='offresTabs';
      tabs.innerHTML=TABS.map(function(t){return '<button type="button" class="offresTab" data-offres-tab="'+t.key+'">'+t.label+' <span class="offresTabCount" data-offres-tabcount="'+t.key+'">0</span></button>';}).join('');
      if(head&&head.parentNode){ head.parentNode.insertBefore(tabs,head.nextSibling); } else { mod.insertBefore(tabs,mod.firstChild); }
      tabs.querySelectorAll('[data-offres-tab]').forEach(function(b){ b.onclick=function(){ offresUIState.tab=b.getAttribute('data-offres-tab'); renderOffresModule(); }; });
    }
    var tr=mod.querySelector('.offresTable thead tr');
    if(tr&&!tr.getAttribute('data-lot5')){
      tr.setAttribute('data-lot5','1');
      tr.innerHTML='<th>Référence</th><th>Client</th><th>Marque</th><th>Type</th><th>Machine</th><th>Montant</th><th>Avancement</th><th>Devise</th><th>Date envoi</th><th>Échéance</th><th>Commercial</th><th>Validation client</th><th>Ref. facture</th><th>Statut</th><th>PDF</th><th>Actions</th>';
    }
    var so=document.getElementById('offresSort');
    if(so&&!so.getAttribute('data-lot5')){
      so.setAttribute('data-lot5','1');
      so.innerHTML='<option value="avancement-desc">Avancement (decroissant)</option><option value="avancement-asc">Avancement (croissant)</option><option value="date-desc">Date recente</option><option value="date-asc">Date ancienne</option><option value="amount-desc">Montant decroissant</option><option value="amount-asc">Montant croissant</option>';
    }
    var mq=document.getElementById('offresMarqueFilter'); if(mq) mq.style.display='none';
    var sub=mod.querySelector('.offresSub');
    if(sub) sub.textContent='Toutes les offres par marque (Morgan, Macpi, autres), classées par avancement du projet.';
  }

  function groupCounts(rows){
    var counts={MORGAN:0,MACPI:0,AUTRE:0};
    rows.forEach(function(x){ counts[offerMarqueGroup(x.offer)]++; });
    return counts;
  }
  function setTabCounts(rows){
    var counts=groupCounts(rows);
    TABS.forEach(function(t){ var el=document.querySelector('[data-offres-tabcount="'+t.key+'"]'); if(el) el.textContent=counts[t.key]; });
    return counts;
  }
  function pickDefaultTab(rows){
    var counts=groupCounts(rows);
    var order=['MORGAN','MACPI','AUTRE'];
    for(var i=0;i<order.length;i++){ if(counts[order[i]]>0) return order[i]; }
    return 'MORGAN';
  }

  function render5(){
    var body=document.getElementById('offresModuleBody'); if(!body) return;
    ensureChrome();
    var st=offresUIState;
    var all=offerEntries();
    var countEl=document.getElementById('offresCount'); if(countEl) countEl.textContent=all.length;
    var cf=document.getElementById('offresClientFilter');
    if(cf){ var cur=cf.value; var names=uniq(all.map(function(x){return x.client[fields.name];})); cf.innerHTML='<option value="">Tous clients</option>'+names.map(function(n){return '<option value="'+esc(n)+'">'+esc(n)+'</option>';}).join(''); cf.value=names.indexOf(cur)>=0?cur:''; }
    var rows=all.slice();
    var q=norm(st.q);
    if(q) rows=rows.filter(function(x){return norm([x.client[fields.name],offerTypeLabel(x.offer),x.offer.note,x.offer.machine,x.offer.commercial,offerReference(x.client,x.offer,x.index),x.offer.offerId,x.offer.marque].join(' ')).indexOf(q)>=0;});
    if(st.client) rows=rows.filter(function(x){return x.client[fields.name]===st.client;});
    if(st.validation) rows=rows.filter(function(x){return offerValidation(x.offer).key===st.validation;});
    var counts=setTabCounts(rows);
    if(!st.tab || !Object.prototype.hasOwnProperty.call(counts,st.tab)) st.tab=pickDefaultTab(rows);
    var tab=st.tab;
    var tabRows=rows.filter(function(x){return offerMarqueGroup(x.offer)===tab;});
    var sort=st.sort||'avancement-desc';
    tabRows.sort(function(a,b){
      if(sort==='date-asc') return (parseDateValue(quoteSentDate(a.offer))||0)-(parseDateValue(quoteSentDate(b.offer))||0);
      if(sort==='date-desc') return (parseDateValue(quoteSentDate(b.offer))||0)-(parseDateValue(quoteSentDate(a.offer))||0);
      if(sort==='amount-asc') return quoteAmount(a.offer)-quoteAmount(b.offer);
      if(sort==='amount-desc') return quoteAmount(b.offer)-quoteAmount(a.offer);
      if(sort==='avancement-asc'){
        var u=offerAvancement(a.client,a.offer,a.index)-offerAvancement(b.client,b.offer,b.index);
        if(u!==0) return u;
      } else {
        var d=offerAvancement(b.client,b.offer,b.index)-offerAvancement(a.client,a.offer,a.index);
        if(d!==0) return d;
      }
      return (parseDateValue(quoteSentDate(b.offer))||0)-(parseDateValue(quoteSentDate(a.offer))||0);
    });
    document.querySelectorAll('#offresTabs [data-offres-tab]').forEach(function(b){ b.classList.toggle('active', b.getAttribute('data-offres-tab')===tab); });
    var so=document.getElementById('offresSort'); if(so) so.value=sort;
    var statsEl=document.getElementById('offresStats'); if(statsEl) statsEl.innerHTML=offresStatsHtml(tabRows);
    body.innerHTML=tabRows.length?tabRows.map(function(x){
      var o=x.offer,c=x.client;
      var v=offerValidation(o);
      var bs=offerBusinessStatus(o);
      var cls=bs==='Confirme'?'ok':bs==='Negociation'?'nego':bs==='Relance'?'relance':'';
      var pdf=(o.pdfData||o.pdfId)?'<a class="pdfLink" aria-label="Ouvrir le PDF" title="Ouvrir le PDF" download="'+esc(o.pdfName||'devis.pdf')+'" href="'+esc(o.pdfData||('#mgtpdf:'+encodeURIComponent(o.pdfId)))+'"><span class="pdfDesktopIcon" aria-hidden="true">PDF</span><span class="pdfMobileText">Voir PDF</span></a>':'-';
      var av=offerAvancement(c,o,x.index);
      var pj=offerProjetInfo(c,o,x.index);
      var pbtn=pj?'<button class="secondary offresProjetBtn" data-offre-projet="'+esc(pj.id)+'" title="Ouvrir le projet associe (fiche + audit)">Projet'+(pj.manual?'':' (auto)')+'</button>':'';
      return '<tr>'
        +'<td data-label="Reference"><span class="offresMobileLabel">Référence</span>'+esc(offerReference(c,o,x.index))+'</td>'
        +'<td data-label="Client"><span class="offresMobileLabel">Client</span><button class="dashClientBtn" data-client-id="'+esc(c[fields.id])+'">'+esc(c[fields.name]||'-')+'</button></td>'
        +'<td data-label="Marque"><span class="offresMobileLabel">Marque</span>'+esc(o.marque||'-')+'</td>'
        +'<td data-label="Type"><span class="offresMobileLabel">Type</span>'+esc(offerTypeLabel(o))+'</td>'
        +'<td data-label="Machine"><span class="offresMobileLabel">Machine</span>'+esc(o.machine||o.progress||'-')+'</td>'
        +'<td data-label="Montant"><span class="offresMobileLabel">Montant</span>'+esc(money(quoteAmount(o)))+'</td>'
        +'<td data-label="Avancement"><span class="offresMobileLabel">Avancement</span><span class="offresAvancement">'+av+'%</span> '+avPill(av)+'</td>'
        +'<td data-label="Devise"><span class="offresMobileLabel">Devise</span>'+esc(o.devise||'EUR')+'</td>'
        +'<td data-label="Date envoi"><span class="offresMobileLabel">Date envoi</span>'+esc(dateFr(quoteSentDate(o)))+'</td>'
        +'<td data-label="Echeance"><span class="offresMobileLabel">Échéance</span>'+esc(dateFr(o.echeance||o.validite||o.reminder))+'</td>'
        +'<td data-label="Commercial"><span class="offresMobileLabel">Commercial</span>'+esc(o.commercial||'-')+'</td>'
        +'<td data-label="Validation client"><span class="offresMobileLabel">Validation client</span><span class="offresVal '+v.key+'">'+esc(v.label)+'</span></td>'
        +'<td data-label="Ref. facture"><span class="offresMobileLabel">Ref. facture</span>'+esc(o.invoiceRef||o.factureRef||'-')+'</td>'
        +'<td data-label="Statut"><span class="offresMobileLabel">Statut</span><span class="offresPill '+cls+'">'+esc(bs)+'</span></td>'
        +'<td data-label="PDF"><span class="offresMobileLabel">PDF</span>'+pdf+'</td>'
        +'<td data-label="Actions"><span class="offresMobileLabel">Actions</span>'+pbtn+'<button class="secondary offresEditBtn" data-offre-edit="'+esc(c[fields.id])+'|'+x.index+'"><span class="editDesktopIcon" aria-hidden="true">&#9998;</span><span class="editMobileText">&#9998; Modifier</span></button></td>'
      +'</tr>';
    }).join(''):'<tr><td colspan="16" class="empty">Aucune offre dans cette vue.</td></tr>';
    body.querySelectorAll('[data-client-id]').forEach(function(btn){ btn.onclick=function(){ openClientById(btn.dataset.clientId); }; });
    body.querySelectorAll('[data-offre-edit]').forEach(function(btn){ var parts=String(btn.dataset.offreEdit).split('|'); btn.onclick=function(){ openOffreEdit(parts[0],Number(parts[1])); }; });
    body.querySelectorAll('[data-offre-projet]').forEach(function(btn){ btn.onclick=function(){ openProjetById(btn.getAttribute('data-offre-projet')); }; });
  }

  /* --- tri par defaut : taux d'avancement reel decroissant --- */
  if(!offresUIState.sort||offresUIState.sort==='date-desc') offresUIState.sort='avancement-desc';

  /* --- surcharge du rendu + des points d'entree (valeurs capturees par MODULES) --- */
  renderOffresModule=render5;
  try{ MODULES.offres.open=render5; }catch(e){globalThis.__mgtC&&globalThis.__mgtC(91,e)}

  /* --- une seule entree : tout redirige vers le module fusionne --- */
  var baseOpen=openModule;
  openModule=function(id){ if(id==='projetos'){ id='offres'; } return baseOpen(id); };
  try{ MODULES.commercial.open=function(){ openModule('offres'); }; }catch(e){globalThis.__mgtC&&globalThis.__mgtC(92,e)}
  try{ MODULES.projetos.open=function(){ openModule('offres'); }; MODULES.projetos.view='offres'; }catch(e){globalThis.__mgtC&&globalThis.__mgtC(93,e)}

  /* --- masquer les entrees doublons (nav Projets + tuile Accueil Projets) sans les supprimer --- */
  function hideDuplicates(){
    document.querySelectorAll('.sidebar [data-module="projetos"]').forEach(function(el){ el.style.display='none'; el.setAttribute('data-lot5-hidden','1'); });
    document.querySelectorAll('[data-home-module="projetos"]').forEach(function(el){ el.style.display='none'; el.setAttribute('data-lot5-hidden','1'); });
  }
  hideDuplicates();

  var prevSetup=window.setup;
  window.setup=function(){
    var r; if(typeof prevSetup==='function'){ r=prevSetup.apply(this,arguments); }
    hideDuplicates();
    try{ renderOffresModule(); }catch(e){globalThis.__mgtC&&globalThis.__mgtC(94,e)}
    return r;
  };
})();
