(function(){
  'use strict';
  if(window.__mgtV453Lot5RectifRan) return;
  window.__mgtV453Lot5RectifRan=true;

  /* --- reconnaissance fiable du type "pieces de rechange" (jamais devine) --- */
  function isPieceOffer(o){
    var t=norm((o&&o.type)||'');
    return t.indexOf('piece')>=0 || t.indexOf('rechange')>=0 || t.indexOf('spare')>=0;
  }
  window.__mgtLot5rIsPieceOffer=isPieceOffer;

  /* --- POINT 3 : suppression du seuil de 20 000 EUR.
     Les offres Morgan et Macpi relevent du traitement des projets quel que soit leur montant.
     Exception confirmee : les pieces de rechange en sont exclues (classes en "Autres offres"). --- */
  isEligibleOffer=function(o){
    if(isPieceOffer(o)) return false;
    var m=norm((o&&o.marque)||'');
    return m==='morgan'||m==='macpi';
  };
  try{ window.isEligibleOffer=isEligibleOffer; }catch(e){globalThis.__mgtC&&globalThis.__mgtC(98,e)}

  /* --- POINT 5 : les pieces de rechange sont classees dans "Autres offres",
     par le TYPE (et non par la marque ni par le montant). --- */
  offerMarqueGroup=function(o){
    if(isPieceOffer(o)) return 'AUTRE';
    var m=norm((o&&o.marque)||'');
    if(m==='morgan') return 'MORGAN';
    if(m==='macpi') return 'MACPI';
    return 'AUTRE';
  };
  try{ window.offerMarqueGroup=offerMarqueGroup; }catch(e){globalThis.__mgtC&&globalThis.__mgtC(99,e)}
  try{ window.__mgtLot5rPieceIsAutre=true; }catch(e){globalThis.__mgtC&&globalThis.__mgtC(100,e)}

  /* --- POINT 1 : 3 icones independantes pour les 3 fenetres --- */
  var ICONS={
    MORGAN:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7l9-4 9 4-9 4-9-4z"/><path d="M3 7v10l9 4 9-4V7"/><path d="M12 11v10"/></svg>',
    MACPI:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="12" cy="7" rx="8" ry="3"/><path d="M4 7v10c0 1.7 3.6 3 8 3s8-1.3 8-3V7"/><path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/></svg>',
    AUTRE:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>'
  };
  var LABELS={MORGAN:'Offres Morgan',MACPI:'Offres Macpi',AUTRE:'Autres offres'};

  function decorateTabs(){
    var tabs=document.getElementById('offresTabs'); if(!tabs) return;
    tabs.querySelectorAll('[data-offres-tab]').forEach(function(b){
      var k=b.getAttribute('data-offres-tab'); if(!ICONS[k]) return;
      if(b.getAttribute('data-lot5r')===k) return;
      var cntEl=b.querySelector('[data-offres-tabcount="'+k+'"]');
      var cnt=cntEl?cntEl.textContent:'0';
      b.setAttribute('data-lot5r',k);
      b.innerHTML='<span class="offresTabIc" aria-hidden="true">'+ICONS[k]+'</span>'
        +'<span class="offresTabLabel">'+LABELS[k]+'</span>'
        +'<span class="offresTabCount" data-offres-tabcount="'+k+'">'+cnt+'</span>';
    });
  }
  window.__mgtLot5rDecorateTabs=decorateTabs;

  var tabsEl=null, mo=null;
  function watchTabs(){
    var tabs=document.getElementById('offresTabs');
    if(tabs&&tabs!==tabsEl){
      tabsEl=tabs;
      if(mo){ try{mo.disconnect();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(101,e)} }
      if(window.MutationObserver){ mo=new MutationObserver(function(){ decorateTabs(); }); mo.observe(tabs,{childList:true,subtree:true}); }
      decorateTabs();
    }
  }

  /* Redecore apres chaque rendu (le rendu reconstruit le contenu des onglets). */
  if(window.MGT_OFFRES){MGT_OFFRES.apres.push(function(){ /* V4.7.1_A10 : traitement inscrit au lieu d'une enveloppe */
    try{ watchTabs(); decorateTabs(); }catch(e){globalThis.__mgtC&&globalThis.__mgtC(102,e)}
  });}

  /* --- POINT 4 : champs Marque + Type dans le formulaire existant "Ajouter une nouvelle offre" --- */
  function injectFormFields(){
    var m=document.getElementById('offreNewModal'); if(!m||m.getAttribute('data-lot5r')) return;
    var grid=m.querySelector('.editGrid'); if(!grid) return;
    var clientSel=grid.querySelector('#newOfferClient'); if(!clientSel) return;
    var clientField=clientSel.closest('div');
    var marqueHtml='<div><label>Marque *</label><select id="newOfferMarque">'
      +'<option value="">Choisir une marque</option><option value="MORGAN">Morgan</option><option value="MACPI">Macpi</option></select></div>';
    var typeHtml='<div><label>Type d\u2019offre *</label><select id="newOfferType">'
      +'<option value="">Choisir un type</option><option value="Machine">Machine</option><option value="Piece">Pi\u00e8ces de rechange</option><option value="Service">Service</option></select></div>';
    if(clientField&&clientField.parentNode){
      clientField.insertAdjacentHTML('afterend',typeHtml);
      clientField.insertAdjacentHTML('afterend',marqueHtml);
    } else {
      grid.insertAdjacentHTML('afterbegin',marqueHtml+typeHtml);
    }
    m.setAttribute('data-lot5r','1');
  }

  function overrideSave(){
    var btn=document.getElementById('offreNewSaveBtn'); if(!btn||btn.getAttribute('data-lot5r-save')) return;
    btn.setAttribute('data-lot5r-save','1');
    btn.onclick=async function(){
      var clientId=document.getElementById('newOfferClient').value;
      var c=CLIENTS.find(function(x){return String(x[fields.id])===String(clientId);});
      var ref=document.getElementById('newOfferRef').value.trim();
      var amount=document.getElementById('newOfferAmount').value.trim();
      var sentDate=document.getElementById('newOfferDate').value;
      var invoiceRef=document.getElementById('newOfferInvoiceRef').value.trim();
      var validation=document.getElementById('newOfferValidation').value;
      var marqueEl=document.getElementById('newOfferMarque');
      var typeEl=document.getElementById('newOfferType');
      var marque=marqueEl?marqueEl.value:'';
      var type=typeEl?typeEl.value:'';
      if(!c){toast('Sélectionnez un client.');return;}
      if(!ref){toast('La référence de l\'offre est obligatoire.');return;}
      if(!amount){toast('La valeur de l\'offre est obligatoire.');return;}
      if(!sentDate){toast('Veuillez renseigner la date de l offre.');return;}
      if(!marque){toast('La marque est obligatoire : choisissez Morgan ou Macpi.');return;}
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
      renderOffresModule(); render();
      toast('Nouvelle offre ajoutee.');
    };
  }

  function resetNewForm(){
    var mq=document.getElementById('newOfferMarque'); if(mq) mq.value='';
    var tq=document.getElementById('newOfferType'); if(tq) tq.value='';
  }

  function init(){
    injectFormFields();
    overrideSave();
    var add=document.getElementById('offresAddBtn');
    if(add&&!add.getAttribute('data-lot5r-add')){ add.setAttribute('data-lot5r-add','1'); add.addEventListener('click',resetNewForm); }
    watchTabs(); decorateTabs();
  }

  if(document.readyState==='complete'||document.readyState==='interactive'){ init(); }
  else { document.addEventListener('DOMContentLoaded',init); }
  window.addEventListener('load',function(){ injectFormFields(); overrideSave(); watchTabs(); decorateTabs(); });
})();
