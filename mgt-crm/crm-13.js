(function(){
  'use strict';
  if(window.__mgtV453Lot5cCardsRan) return;
  window.__mgtV453Lot5cCardsRan=true;

  var TABDEF=[{k:'MORGAN',l:'OFFRE MORGAN'},{k:'MACPI',l:'OFFRE MACPI'},{k:'AUTRE',l:'AUTRES OFFRES'}];

  function groupCounts(rows){ var g={MORGAN:0,MACPI:0,AUTRE:0}; rows.forEach(function(x){ g[offerMarqueGroup(x.offer)]++; }); return g; }
  function pickDefaultTab(rows){ var c=groupCounts(rows); var o=['MORGAN','MACPI','AUTRE']; for(var i=0;i<o.length;i++){ if(c[o[i]]>0) return o[i]; } return 'MORGAN'; }
  function findProjetRow(id){
    // Index par identifiant, construit une fois par affichage (voir « Accélération des
    // écrans » en fin de fichier) ; en cas de doublon, le premier trouvé gagne, comme avant.
    var t=typeof window.__mgtTache==='function'?window.__mgtTache():null;
    if(t){
      if(!t.projetIndex){ var rs=projetEntries(); t.projetIndex=new Map(); for(var j=rs.length-1;j>=0;j--) t.projetIndex.set(String(rs[j].projet.id),rs[j]); }
      return t.projetIndex.get(String(id))||null;
    }
    var rows=projetEntries();
    for(var i=0;i<rows.length;i++){ if(String(rows[i].projet.id)===String(id)) return rows[i]; }
    return null;
  }
  function rowProgression(x){
    var info=offerProjetInfo(x.client,x.offer,x.index);
    if(!info) return {known:false,info:null,projet:null,val:null};
    var r=findProjetRow(info.id);
    if(!r||!r.projet) return {known:false,info:info,projet:null,val:null};
    return {known:true,info:info,projet:r.projet,val:clampNumber(projetAvP(r.projet),0,200)};
  }

  function ensureChrome(){
    var mod=document.getElementById('offresModule'); if(!mod) return;
    var tabs=document.getElementById('offresTabs');
    if(!tabs){
      tabs=document.createElement('div'); tabs.className='offresTabs'; tabs.id='offresTabs';
      var head=mod.querySelector('.offresModuleHead');
      if(head&&head.parentNode) head.parentNode.insertBefore(tabs,head.nextSibling); else mod.insertBefore(tabs,mod.firstChild);
    }
    tabs.innerHTML=TABDEF.map(function(t){return '<button type="button" class="offresTab" data-offres-tab="'+t.k+'">'+t.l+' <span class="offresTabCount" data-offres-tabcount="'+t.k+'">0</span></button>';}).join('');
    tabs.querySelectorAll('[data-offres-tab]').forEach(function(b){ b.onclick=function(){ offresUIState.tab=b.getAttribute('data-offres-tab'); renderOffresModule(); }; });
    var wrap=document.getElementById('offresCardsWrap');
    if(!wrap){
      wrap=document.createElement('div'); wrap.id='offresCardsWrap'; wrap.className='offresCardsWrap';
      var tw=mod.querySelector('.offresTableWrap');
      if(tw&&tw.parentNode) tw.parentNode.insertBefore(wrap,tw.nextSibling); else mod.appendChild(wrap);
    }
    var so=document.getElementById('offresSort');
    if(so&&!so.getAttribute('data-lot5c')){
      so.setAttribute('data-lot5c','1');
      so.innerHTML='<option value="avancement-desc">Progression (d\u00e9croissante)</option><option value="avancement-asc">Progression (croissante)</option><option value="date-desc">Date r\u00e9cente</option><option value="date-asc">Date ancienne</option><option value="amount-desc">Montant d\u00e9croissant</option><option value="amount-asc">Montant croissant</option>';
    }
    var mq=document.getElementById('offresMarqueFilter'); if(mq) mq.style.display='none';
    var sub=mod.querySelector('.offresSub');
    if(sub) sub.textContent='Toutes les offres par marque (Morgan, Macpi, autres), classées par avancement du projet.';
  }

  function progressionHtml(p){
    if(p.known) return projetBar(p.projet);
    return '<div class="projetProgressTrack"></div>'
      +'<div class="projetProgressLabel"><span>Progression indisponible</span><span>Aucun projet associ\u00e9</span></div>'
      +'<div class="projetProgressVal">Progression indisponible pour cette offre.</div>';
  }

  function offerCard(x){
    var c=x.client,o=x.offer;
    var p=rowProgression(x);
    var ref=offerReference(c,o,x.index);
    var v=offerValidation(o);
    var id=esc(c[fields.id]);
    var marque=(o.marque&&String(o.marque).trim())?String(o.marque).trim():'-';
    var title=esc(c[fields.name]||'Client')+' - '+esc(offerTypeLabel(o));
    var sub='Offre '+esc(ref)+(o.machine?' - '+esc(o.machine):'')+(o.commercial?' - '+esc(o.commercial):'');
    var badges=''
      +'<span class="projetPill marque">'+esc(marque)+'</span>'
      +'<span class="offresVal '+v.key+'">'+esc(v.label)+'</span>'
      +'<span class="projetPill">'+esc(money(quoteAmount(o)))+'</span>'
      +(p.known?'<span class="projetPill '+(projetAuto(p.projet)?'auto':'manuel')+'">'+(projetAuto(p.projet)?'Projet auto':'Projet manuel')+'</span>':'<span class="projetPill">Sans projet</span>');
    var actions=''
      +(p.known?'<button data-projet-open="'+id+'" data-projet-id="'+esc(p.projet.id)+'">Ouvrir / Modifier le projet</button>':'')
      +'<button class="secondary" data-offre-edit="'+id+'|'+x.index+'">Modifier l\u2019offre</button>'
      +((o.pdfData||o.pdfId)?'<a class="pdfLink" download="'+esc(o.pdfName||'devis.pdf')+'" href="'+esc(o.pdfData||('#mgtpdf:'+encodeURIComponent(o.pdfId)))+'">PDF</a>':'');
    return '<article class="offresCard'+(p.known?'':' offresProgressUnavailable')+'">'
      +'<div class="offresCardHead">'
      +  '<div><div class="offresCardTitle">'+title+'</div><div class="offresCardSub">'+sub+'</div></div>'
      +  '<div class="offresCardBadges">'+badges+'</div>'
      +'</div>'
      +progressionHtml(p)
      +'<div class="offresCardFoot">'
      +  '<div class="offresCardLinks">'
      +    '<button class="secondary" data-offres-client="'+id+'">Client</button>'
      +    '<button class="secondary" data-offres-machines="'+id+'">Machines</button>'
      +    '<button class="secondary chaud" data-offres-chaud="'+id+'">Chaudronnerie</button>'
      +  '</div>'
      +  '<div class="offresCardActions">'+actions+'</div>'
      +'</div>'
      +'</article>';
  }

  function bindCards(wrap){
    wrap.querySelectorAll('[data-projet-open]').forEach(function(b){ b.onclick=function(){ openProjetById(b.getAttribute('data-projet-id')); }; });
    wrap.querySelectorAll('[data-offres-client]').forEach(function(b){ b.onclick=function(){ openClientById(b.getAttribute('data-offres-client')); }; });
    wrap.querySelectorAll('[data-offres-machines]').forEach(function(b){ b.onclick=function(){ var c=CLIENTS.find(function(y){return String(y[fields.id])===b.getAttribute('data-offres-machines');}); if(c) openProjectMachines(c); }; });
    wrap.querySelectorAll('[data-offres-chaud]').forEach(function(b){ b.onclick=function(){ var c=CLIENTS.find(function(y){return String(y[fields.id])===b.getAttribute('data-offres-chaud');}); if(c) openProjectChaudronnerie(c); }; });
    wrap.querySelectorAll('[data-offre-edit]').forEach(function(b){ var parts=String(b.getAttribute('data-offre-edit')).split('|'); b.onclick=function(){ openOffreEdit(parts[0],Number(parts[1])); }; });
  }

  function renderCards(){
    var wrap=document.getElementById('offresCardsWrap');
    if(!wrap){ ensureChrome(); wrap=document.getElementById('offresCardsWrap'); }
    if(!wrap) return;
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
    var counts=groupCounts(rows);
    TABDEF.forEach(function(t){ var el=document.querySelector('[data-offres-tabcount="'+t.k+'"]'); if(el) el.textContent=counts[t.k]; });
    if(!st.tab||!Object.prototype.hasOwnProperty.call(counts,st.tab)) st.tab=pickDefaultTab(rows);
    var tab=st.tab;
    var tabRows=rows.filter(function(x){return offerMarqueGroup(x.offer)===tab;});
    var sort=st.sort||'avancement-desc';
    tabRows.sort(function(a,b){
      if(sort==='date-asc') return (parseDateValue(quoteSentDate(a.offer))||0)-(parseDateValue(quoteSentDate(b.offer))||0);
      if(sort==='date-desc') return (parseDateValue(quoteSentDate(b.offer))||0)-(parseDateValue(quoteSentDate(a.offer))||0);
      if(sort==='amount-asc') return quoteAmount(a.offer)-quoteAmount(b.offer);
      if(sort==='amount-desc') return quoteAmount(b.offer)-quoteAmount(a.offer);
      var pa=rowProgression(a), pb=rowProgression(b);
      if(pa.known&&pb.known){ return (sort==='avancement-asc')?(pa.val-pb.val):(pb.val-pa.val); }
      if(pa.known!==pb.known) return pa.known?-1:1; /* progression disponible d'abord ; indisponible en fin de liste */
      return (parseDateValue(quoteSentDate(b.offer))||0)-(parseDateValue(quoteSentDate(a.offer))||0);
    });
    document.querySelectorAll('#offresTabs [data-offres-tab]').forEach(function(b){ b.classList.toggle('active', b.getAttribute('data-offres-tab')===tab); });
    var so=document.getElementById('offresSort'); if(so) so.value=sort;
    var statsEl=document.getElementById('offresStats'); if(statsEl) statsEl.innerHTML=offresStatsHtml(tabRows);
    mgtRemplirProgressif(wrap,tabRows,offerCard,bindCards,'<div class="dashEmpty">Aucune offre dans cette vue.</div>');
  }

  renderOffresModule=renderCards;
  /* V4.7.1_A10 (regroupement du module Offres) : une seule fonction de dessin ; les modules ajoutent leurs traitements dans MGT_OFFRES.apres */
  (function(){const dessiner=renderOffresModule; window.renderOffresModule=function(){const r=dessiner.apply(this,arguments);const L=window.MGT_OFFRES.apres;for(let i=0;i<L.length;i++)L[i].call(this);return r;};})();
  try{ MODULES.offres.open=renderCards; }catch(e){globalThis.__mgtC&&globalThis.__mgtC(95,e)}
  if(!offresUIState.sort||offresUIState.sort==='date-desc') offresUIState.sort='avancement-desc';

  var prevSetup=window.setup;
  window.setup=function(){ var r; if(typeof prevSetup==='function'){ r=prevSetup.apply(this,arguments); } try{ renderOffresModule(); }catch(e){globalThis.__mgtC&&globalThis.__mgtC(96,e)} return r; };
})();
