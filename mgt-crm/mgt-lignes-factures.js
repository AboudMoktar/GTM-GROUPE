/* =====================================================================
   MGT CRM V4.6.8C — FACTURATION : LIGNES D'ARTICLES ET MARGES
   - Fonctionnement existant conserve (client, numero, date, type, montant, paye,
     statut, suivi des paiements, soldes, statistiques, historique 2026).
   - Lignes d'articles issues du Listing, prix figes a l'ajout (pas de recalcul retroactif).
   - Facture avec lignes : montant global = total HT des lignes (calcule automatiquement).
     Facture sans lignes : montant saisi a la main, comme avant.
   - Enregistrement : TOUS les champs existants de la facture sont conserves (avant, le
     formulaire reconstruisait la facture et perdait les champs supplementaires) ;
     chaque modification est tracee dans facture.historique.
   - Les donnees passent par dm.updateClient + SyncManager.queueEvent, comme le module d'origine.
   ===================================================================== */
(function(){
'use strict';
if(typeof dm==='undefined'||!window.MGT_LINES||typeof dm.listingSnapshot!=='function'){console.error('[FACTURATION V4.6.8C] dependances absentes');return;}
var LN=window.MGT_LINES, money=LN.money, r2=LN.r2;
function $(id){return document.getElementById(id);}
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(m){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m];});}
function who(){try{return (typeof syncUser==='function'&&syncUser())||'';}catch(e){return '';}}
function can(a){try{return typeof window.CRM_CAN!=='function'||window.CRM_CAN('billing',a);}catch(e){return true;}}
function say(t){try{if(typeof toast==='function')toast(t);}catch(e){globalThis.__mgtC&&globalThis.__mgtC(146,e)}}
function cname(c){return String((c&&c[fields.name])||'Sans nom');}
var form=$('billingForm'), modal=$('billingModal'); if(!form||!modal){console.error('[FACTURATION V4.6.8C] formulaire introuvable');return;}
var editor=null, current={cid:'',fid:'',original:null};

/* ---------- injection dans la fenetre de facture ---------- */
modal.classList.add('mgtBillLines');
var box=document.createElement('div'); box.id='billLinesBox'; box.style.gridColumn='1/-1';
var noteLabel=$('billNote')&&$('billNote').closest('label');
if(noteLabel) form.insertBefore(box,noteLabel); else form.appendChild(box);
var info=document.createElement('div'); info.id='billLinesInfo'; info.style.gridColumn='1/-1'; info.hidden=true;
form.insertBefore(info,box);
editor=LN.createEditor(box,{prefix:'billLn',onChange:syncAmount});

/* bouton apercu client */
var actions=form.querySelector('button[type="submit"]').parentNode;
var prevBtn=document.createElement('button'); prevBtn.type='button'; prevBtn.className='secondary'; prevBtn.id='billClientPreviewBtn'; prevBtn.textContent='Aperçu facture client';
actions.insertBefore(prevBtn,form.querySelector('button[type="submit"]'));
prevBtn.addEventListener('click',function(){
  var c=CLIENTS.find(function(x){return String(x[fields.id])===String($('billClient').value);});
  var lines=editor.getLines();
  if(!c){MGT_DLG.informer('Choisissez d\'abord le client de la facture.');return;}
  if(!lines.length){MGT_DLG.informer('Cette facture ne contient aucune ligne d\'article : l\'aperçu détaillé n\'est pas disponible.');return;}
  LN.openClientDocument({titre:'Facture',numero:$('billNumber').value.trim(),date:$('billDate').value,client:cname(c),lignes:lines});
});

function amountInput(){return $('billAmount');}
function syncAmount(){
  var lines=editor.rawLines(), a=amountInput(), t=editor.totals();
  if(lines.length){
    a.readOnly=true; a.value=String(t.totalHT); a.setAttribute('aria-readonly','true'); a.title='Calculé automatiquement : total HT des lignes';
    a.closest('label').classList.add('billAmountAuto');
  } else {
    a.readOnly=false; a.removeAttribute('aria-readonly'); a.title='';
    a.closest('label').classList.remove('billAmountAuto');
    if(current.original&&!(current.original.lignes||[]).length) a.value=current.original.amount==null?'':current.original.amount;
  }
  renderInfo();
}
function renderInfo(){
  var o=current.original, lines=editor.rawLines();
  var parts=[];
  if(o&&!(o.lignes||[]).length&&lines.length){
    var t=editor.totals();
    parts.push('Facture historique sans détail : montant saisi d\'origine <b>'+esc(Number(o.amount||0).toLocaleString('fr-FR',{minimumFractionDigits:2,maximumFractionDigits:3}))+'</b>. Avec des lignes, le montant global devient le total HT des lignes ('+money(t.totalHT)+'). Le montant d\'origine reste conservé dans l\'historique de la facture.'+(Math.abs(Number(o.amount||0)-t.totalHT)>0.005?' <span class="lnWarn">Écart : '+money(r2(t.totalHT-Number(o.amount||0)))+'</span>':''));
  }
  if(o&&o.montantSaisiOrigine!=null) parts.push('Montant saisi d\'origine conservé : '+esc(Number(o.montantSaisiOrigine).toLocaleString('fr-FR',{minimumFractionDigits:2,maximumFractionDigits:3})));
  if(o&&(o.historique||[]).length) parts.push('<details><summary>Historique de la facture ('+o.historique.length+')</summary><ul>'+o.historique.slice().reverse().map(function(h){return '<li>'+esc(new Date(h.ts).toLocaleString('fr-FR'))+' — '+esc(h.action)+(h.user?' par '+esc(h.user):'')+(h.detail?' : '+esc(h.detail):'')+'</li>';}).join('')+'</ul></details>');
  info.innerHTML=parts.map(function(p){return '<div class="billInfoLine">'+p+'</div>';}).join(''); info.hidden=!parts.length;
}

/* ---------- ouverture : nouvelle facture / modification ---------- */
async function load(cid,fid){
  current={cid:cid||'',fid:fid||'',original:null};
  if(cid&&fid){
    var fresh=await dbGet('crm_clients',String(cid));
    var f=fresh&&(fresh.Factures||[]).find(function(x){return String(x.id)===String(fid);});
    current.original=f?JSON.parse(JSON.stringify(f)):null;
  }
  editor.clearSearch();
  editor.setLines(current.original&&Array.isArray(current.original.lignes)?current.original.lignes:[]);
  editor.setReadOnly(!(current.fid?can('edit'):can('create')));
  syncAmount();
}
if(window.MGT_FACTURATION){MGT_FACTURATION.apresEdition.push(function(cid,fid){load(cid,fid);});} /* V4.7.1_A9 : traitement n° 1 de « apresEdition », inscrit au lieu d'une enveloppe */
var addBtn=$('billingAddBtn'); if(addBtn) addBtn.addEventListener('click',function(){load('','');});

/* ---------- enregistrement (remplace les gestionnaires d'origine, en conservant leurs regles) ---------- */
var SCALARS=['number','date','amount','paid','type','status','note'];
function fmtVal(v){return v==null||v===''?'—':String(v);}
document.addEventListener('submit',async function(e){
  if(e.target!==form) return;
  e.preventDefault(); e.stopImmediatePropagation();
  try{ await save(); }catch(err){ console.error('[FACTURATION V4.6.8C]',err); MGT_DLG.informer('La facture n\'a pas pu être enregistrée : '+err.message); }
},true);

async function save(){
  var oldCid=form.dataset.client||'', fid=form.dataset.invoice||'', newCid=String($('billClient').value||'');
  if(!can(fid?'edit':'create')){MGT_DLG.informer('Droit insuffisant : vous ne pouvez pas '+(fid?'modifier':'créer')+' de facture.');return;}
  var c=CLIENTS.find(function(x){return String(x[fields.id])===newCid;});
  if(!c){MGT_DLG.informer('Veuillez sélectionner un client existant.');return;}
  var lErr=editor.validate(); if(lErr.length){MGT_DLG.informer('Lignes d\'articles à corriger :\n- '+lErr.join('\n- '));return;}
  var lines=editor.getLines(), t=editor.totals();
  var amt=lines.length?t.totalHT:Number($('billAmount').value), pd=Number($('billPaid').value||0);
  if(!Number.isFinite(amt)||amt<0||!Number.isFinite(pd)||pd<0||pd>amt+0.0005){MGT_DLG.informer('Vérifiez les montants : le payé doit être compris entre 0 et le total.');return;}
  var number=$('billNumber').value.trim(); if(!number){MGT_DLG.informer('Le numéro de facture est obligatoire.');return;}
  var srcCid=oldCid||newCid, ts=new Date().toISOString();
  var srcRec=await dbGet('crm_clients',srcCid), dstRec=srcCid===newCid?srcRec:await dbGet('crm_clients',newCid);
  if(!dstRec||(fid&&!srcRec)){MGT_DLG.informer('Client introuvable.');return;}
  var old=fid?((srcRec.Factures||[]).find(function(x){return String(x.id)===fid;})||null):null;
  if(fid&&!old){MGT_DLG.informer('Cette facture n\'existe plus (supprimée entre-temps). Rechargez la liste.');return;}
  var hadLines=!!(old&&(old.lignes||[]).length);
  if(old&&!hadLines&&lines.length&&Math.abs(Number(old.amount||0)-amt)>0.005){
    if(!await MGT_DLG.confirmer('Facture '+number+' : montant saisi d\'origine '+Number(old.amount||0).toLocaleString('fr-FR')+'.\nTotal HT des lignes : '+amt.toLocaleString('fr-FR')+'.\n\nLe montant global deviendra le total des lignes. Le montant d\'origine reste conservé dans l\'historique de la facture.\n\nContinuer ?')) return;
  }
  /* on part de la facture existante : aucun champ n'est perdu */
  var obj=Object.assign({},old||{},{id:fid||('FAC-'+Date.now()+'-'+__mgtAlea().toString(36).slice(2,7)),number:number,date:$('billDate').value,amount:r2(amt),paid:pd,
    type:$('billType').value,status:$('billStatus').value,note:$('billNote').value.trim(),updatedAt:ts,devise:'EUR'});
  if(lines.length){ obj.lignes=lines; obj.montantSource='LIGNES'; obj.totaux={totalHT:t.totalHT,cout:t.cout,marge:t.marge,tauxMarge:t.tauxMarge,sansPrixAchat:t.sansPrixAchat,calculeLe:ts}; }
  else { if(old&&old.lignes) obj.lignes=[]; obj.montantSource='SAISI'; delete obj.totaux; }
  if(old&&!hadLines&&lines.length&&obj.montantSaisiOrigine==null) obj.montantSaisiOrigine=Number(old.amount||0);
  /* trace */
  var detail=[];
  if(old){
    SCALARS.forEach(function(k){ if(String(old[k]==null?'':old[k])!==String(obj[k]==null?'':obj[k])) detail.push(k+' : '+fmtVal(old[k])+' → '+fmtVal(obj[k])); });
    var ol=(old.lignes||[]).length; if(ol!==lines.length) detail.push('lignes : '+ol+' → '+lines.length);
    else if(JSON.stringify((old.lignes||[]).map(function(l){return [l.reference,l.quantite,l.prixVente,l.remise,l.prixAchat];}))!==JSON.stringify(lines.map(function(l){return [l.reference,l.quantite,l.prixVente,l.remise,l.prixAchat];}))) detail.push('lignes modifiées');
    if(srcCid!==newCid) detail.push('client : '+cname(srcRec)+' → '+cname(dstRec));
    if(!hadLines&&lines.length) detail.unshift('ajout du détail articles à une facture sans lignes');
  }
  if(old&&!detail.length&&JSON.stringify(old.lignes||[])===JSON.stringify(obj.lignes||[])){ /* rien a enregistrer */ modal.hidden=true; say('Aucune modification.'); return; }
  obj.historique=(Array.isArray(old&&old.historique)?old.historique:[]).concat([{ts:ts,user:who(),action:old?'MODIFICATION':'CREATION',detail:old?detail.join(' ; '):('Création'+(lines.length?' avec '+lines.length+' ligne(s)':''))}]);

  if(srcCid===newCid){
    var list=Array.isArray(dstRec.Factures)?dstRec.Factures.slice():[]; var k=list.findIndex(function(x){return String(x.id)===String(obj.id);});
    if(k>=0) list[k]=obj; else list.push(obj);
    var res=await dm.updateClient(newCid,{Factures:list}); if(!res){MGT_DLG.informer('La facture n’a pas pu être enregistrée.');return;}
    mgtFileSync('UPDATE',newCid,null,{events:[]});
  } else {
    /* deplacement vers un autre client (meme regle que la correction V4.6.6) */
    var newList=Array.isArray(dstRec.Factures)?dstRec.Factures.slice():[]; var j=newList.findIndex(function(x){return String(x.id)===fid;});
    if(j>=0) newList[j]=obj; else newList.push(obj);
    var oldList=(srcRec.Factures||[]).filter(function(x){return String(x.id)!==fid;});
    var r1=await dm.updateClient(newCid,{Factures:newList}); if(!r1){MGT_DLG.informer('La facture n’a pas pu être enregistrée.');return;}
    var r2b=await dm.updateClient(srcCid,{Factures:oldList});
    mgtFileSync('UPDATE',newCid,null,{events:[]}); mgtFileSync('UPDATE',srcCid,null,{events:[]});
    if(!r2b) MGT_DLG.informer('La facture a été ajoutée au nouveau client mais n’a pas pu être retirée de l’ancien. Supprimez la ligne en double depuis la liste.');
  }
  await rebuildClientCache();
  modal.hidden=true;
  refresh();
  say(srcCid===newCid?'Facture enregistrée dans la fiche client.':'Facture déplacée vers '+cname(dstRec)+'.');
}
function refresh(){['renderBillingModule','renderOffresModule','renderOffersModule'].forEach(function(n){try{if(typeof window[n]==='function')window[n]();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(147,e)}});}

/* ---------- marges dans le module Facturation (vue interne) ---------- */
function selectedInvoices(){
  var yr=($('billingYear')||{}).value||'2026', cl=($('billingClient')||{}).value||'', q=(($('billingSearch')||{}).value||'').toLowerCase();
  var out=[]; (CLIENTS||[]).forEach(function(c){(Array.isArray(c.Factures)?c.Factures:[]).forEach(function(f){
    if((yr==='all'||String(f.date||'').slice(0,4)===yr)&&(!cl||String(c[fields.id])===cl)&&(!q||[f.number,cname(c),f.type,f.status].join(' ').toLowerCase().indexOf(q)>=0)) out.push(f);});});
  return out;
}
function decorate(){
  var stats=$('billingStats');
  if(stats&&!$('billMarginStat')){
    var sel=selectedInvoices(), det=sel.filter(function(f){return (f.lignes||[]).length;});
    var tm=det.reduce(function(s,f){return s+LN.calcTotals(f.lignes).marge;},0), ca=det.reduce(function(s,f){return s+LN.calcTotals(f.lignes).totalHT;},0);
    var d=document.createElement('div'); d.id='billMarginStat'; d.className='billMarginStat';
    d.innerHTML='<small>Marge réelle (interne)</small><div class="billMarginVal">'+money(r2(tm))+'</div><small>'+det.length+' / '+sel.length+' facture(s) détaillée(s)'+(ca>0?' · taux '+(Math.round(tm/ca*1000)/10).toLocaleString('fr-FR')+' %':'')+'</small>';
    stats.appendChild(d);
  }
  var rows=$('billingRows'); if(!rows) return;
  rows.querySelectorAll('button[onclick^="editBillingInvoice("]').forEach(function(btn){
    var tr=btn.closest('tr'); if(!tr||tr.querySelector('.billLineBadge')) return;
    var m=/editBillingInvoice\('([^']*)','([^']*)'\)/.exec(btn.getAttribute('onclick')||''); if(!m) return;
    var c=(CLIENTS||[]).find(function(x){return String(x[fields.id])===m[1];}); var f=c&&(c.Factures||[]).find(function(x){return String(x.id)===m[2];});
    if(!f||!(f.lignes||[]).length) return;
    var t=LN.calcTotals(f.lignes), s=document.createElement('div'); s.className='billLineBadge';
    s.textContent=f.lignes.length+' article(s) · marge '+money(t.marge)+(t.sansPrixAchat?' (incomplète)':'');
    tr.firstElementChild.appendChild(s);
  });
}
if(window.MGT_FACTURATION){MGT_FACTURATION.apres.push(function(){try{decorate();}catch(e){console.warn('[FACTURATION V4.6.8C] decoration',e);}});} /* V4.7.1_A9 : traitement n° 1 de « apres », inscrit au lieu d'une enveloppe */
/* le module d'origine rafraichit aussi via ses propres ecouteurs : on decore apres chaque rendu du registre */
var rowsEl=$('billingRows'); if(rowsEl) new MutationObserver(function(){try{decorate();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(148,e)}}).observe(rowsEl,{childList:true});
var statsEl=$('billingStats'); if(statsEl) new MutationObserver(function(){if(!$('billMarginStat')) try{decorate();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(149,e)}}).observe(statsEl,{childList:true});

window.MGT_BILLING_LINES={version:'V4.6.8C',editor:editor,load:load,state:function(){return {cid:current.cid,fid:current.fid,original:current.original};}};
})();
