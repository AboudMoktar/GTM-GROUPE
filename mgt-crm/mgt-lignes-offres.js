/* =====================================================================
   MGT CRM V4.6.8D — OFFRES DE PRIX : LIGNES D'ARTICLES ET MARGES PREVISIONNELLES
   - Pipeline commercial existant conserve (reference, marque, devise, machine,
     commercial, type, acceptation, dates, montant, probabilite, progression,
     statut, validation, ref. facture, rappels, resultat, notes, PDF).
   - Meme composant de lignes que la Facturation (MGT_LINES) : recherche Listing,
     prix figes, prix negocie, remise, quantite, marge previsionnelle.
   - Offre avec lignes : montant = total HT des lignes, devise EUR.
   - Enregistrement : le code d'origine s'execute normalement ; les lignes sont
     ensuite ajoutees a l'offre (tous les autres champs sont conserves).
   - Fiche client : l'enregistrement reconstruisait les offres et perdait le PDF
     joint (et perdrait les lignes), et dupliquait une offre ouverte auparavant dans
     « Modifier l'offre » : les offres sont desormais fusionnees, sans doublon.
   - Document client : aucun prix d'achat ni marge.
   ===================================================================== */
(function(){
'use strict';
if(typeof dm==='undefined'||!window.MGT_LINES){console.error('[OFFRES V4.6.8D] dependances absentes');return;}
var LN=window.MGT_LINES, money=LN.money, r2=LN.r2;
function $(id){return document.getElementById(id);}
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(m){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m];});}
function who(){try{return (typeof syncUser==='function'&&syncUser())||'';}catch(e){return '';}}
function can(a){try{return typeof window.CRM_CAN!=='function'||window.CRM_CAN('offres',a);}catch(e){return true;}}
function say(t){try{if(typeof toast==='function')toast(t);}catch(e){globalThis.__mgtC&&globalThis.__mgtC(150,e)}}
function cname(c){return String((c&&c[fields.name])||'Sans nom');}
function sig(lines){return JSON.stringify((lines||[]).map(function(l){return [l.articleId||'',l.reference,l.designation,Number(l.quantite),Number(l.prixVente),Number(l.remise||0),l.prixAchat==null?null:Number(l.prixAchat),Number(l.pos)>=1?Number(l.pos):1];}));}
/* V4.6.9V1 : POS (offres machine) ; une seule POS sans titre = pas de decomposition */
function normPos(p){if(!Array.isArray(p)||!p.length) return null; var q=p.map(function(x,i){return {n:i+1,titre:String(x&&x.titre||'').trim()};}); return (q.length===1&&!q[0].titre)?null:q;}
function samePos(a,b){return JSON.stringify(normPos(a))===JSON.stringify(normPos(b));}
function offersOf(c){return Array.isArray(c&&c.Offres)?c.Offres:[];}
function refresh(){['renderOffresModule','renderOffersModule','renderBillingModule'].forEach(function(n){try{if(typeof window[n]==='function')window[n]();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(151,e)}});try{if(typeof window.render==='function')window.render();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(152,e)}
  try{var s=state&&state.selected; if(s&&state.edit!==true){var c=CLIENTS.find(function(x){return String(x[fields.id])===String(s[fields.id]);}); if(c&&typeof renderDetail==='function'){state.selected=c;renderDetail(c);}}}catch(e){globalThis.__mgtC&&globalThis.__mgtC(153,e)}}

/* applique les lignes a une offre deja enregistree (2e ecriture, champs existants conserves) */
async function writeLines(cid,findFn,lines,action,extra,positions){
  var fresh=await dbGet('crm_clients',String(cid)); if(!fresh) throw new Error('client introuvable');
  var list=offersOf(fresh).slice(), k=-1;
  for(var i=list.length-1;i>=0;i--){ if(findFn(list[i],i)){k=i;break;} }
  if(k<0) throw new Error('offre introuvable après enregistrement');
  var o=Object.assign({},list[k]), ts=new Date().toISOString(), had=(o.lignes||[]).length;
  if(sig(o.lignes)===sig(lines)&&(positions===undefined||samePos(o.positions,positions))) return false;
  if(positions!==undefined){ var np=normPos(positions); if(np&&lines.length) o.positions=np; else delete o.positions; }
  var t=LN.calcTotals(lines);
  if(lines.length){ o.lignes=lines; o.montantSource='LIGNES'; o.devise='EUR'; o.amount=String(t.totalHT);
    o.totaux={totalHT:t.totalHT,cout:t.cout,marge:t.marge,tauxMarge:t.tauxMarge,sansPrixAchat:t.sansPrixAchat,calculeLe:ts};
    if(!had&&extra&&o.montantSaisiOrigine==null) Object.assign(o,extra);
  } else { o.lignes=[]; o.montantSource='SAISI'; delete o.totaux; }
  o.historique=(Array.isArray(o.historique)?o.historique:[]).concat([{ts:ts,user:who(),action:action,detail:'lignes : '+had+' → '+lines.length+(lines.length?' · total HT '+t.totalHT+' · marge prév. '+t.marge:'')+(o.positions?' · '+o.positions.length+' POS':'')}]);
  list[k]=o;
  var res=await dm.updateClient(String(cid),{Offres:list}); if(!res) throw new Error('enregistrement des lignes refusé');
  mgtFileSync('UPDATE',String(cid),null,{events:[]});
  return true;
}

/* ---------------------------------------------------------------
   1) FENETRE « MODIFIER L'OFFRE »
   --------------------------------------------------------------- */
var editModal=$('offreEditModal'), editBox=document.createElement('div'); editBox.id='offreLinesBox';
var editInfo=document.createElement('div'); editInfo.id='offreLinesInfo'; editInfo.className='offreLinesInfo';
var editEditor=LN.createEditor(editBox,{prefix:'offLn',onChange:function(){syncEditAmount();}});
var editCtx=null;
function editAmountEl(){return editModal&&editModal.querySelector('#offreEditBody [data-offer-field="amount"]');}
function editDeviseEl(){return editModal&&editModal.querySelector('#offreEditBody [data-offer-field="devise"]');}
function lock(el,on,label){ if(!el) return; el.readOnly=!!on; if(el.tagName==='SELECT'){el.disabled=!!on;} el.classList.toggle('offAuto',!!on); el.title=on?label:''; }
function syncEditAmount(){
  var lines=editEditor.rawLines(), a=editAmountEl(), d=editDeviseEl(), t=editEditor.totals();
  if(lines.length){ if(a) a.value=String(t.totalHT); if(d) d.value='EUR'; }
  else if(editCtx&&a&&editCtx.hadLines===false) a.value=editCtx.amount;
  lock(a,lines.length>0,'Calculé : total HT des lignes'); lock(d,lines.length>0,'Lignes d\'articles en EUR');
  var o=editCtx&&editCtx.offer, parts=[];
  if(o&&!(o.lignes||[]).length&&lines.length&&String(o.amount||'').trim()!==''&&Math.abs(Number(String(o.amount).replace(',','.'))-t.totalHT)>0.005)
    parts.push('Offre sans détail : montant saisi d\'origine <b>'+esc(o.amount)+' '+esc(o.devise||'')+'</b>. Avec des lignes, le montant devient le total HT des lignes ('+money(t.totalHT)+'), en EUR. Le montant d\'origine reste conservé dans l\'offre.');
  if(o&&o.devise&&o.devise!=='EUR'&&lines.length) parts.push('La devise de l\'offre passe de '+esc(o.devise)+' à EUR (prix du Listing en EUR).');
  if(o&&(o.historique||[]).length) parts.push('<details><summary>Historique des lignes ('+o.historique.length+')</summary><ul>'+o.historique.slice().reverse().map(function(h){return '<li>'+esc(new Date(h.ts).toLocaleString('fr-FR'))+' — '+esc(h.action)+(h.user?' par '+esc(h.user):'')+' : '+esc(h.detail||'')+'</li>';}).join('')+'</ul></details>');
  editInfo.innerHTML=parts.map(function(p){return '<div class="billInfoLine">'+p+'</div>';}).join(''); editInfo.hidden=!parts.length;
}
if(window.MGT_OFFRES&&editModal){MGT_OFFRES.apresEdition.push(function(clientId,index){ /* V4.7.1_A10 : traitement n° 1, inscrit au lieu d'une enveloppe */
    try{
      var c=CLIENTS.find(function(x){return String(x[fields.id])===String(clientId);}), o=offersOf(c)[index];
      var body=$('offreEditBody'); if(!body||!o) return;
      editCtx={cid:String(clientId),index:index,offerId:o.offerId||'',offer:JSON.parse(JSON.stringify(o)),hadLines:(o.lignes||[]).length>0,amount:o.amount==null?'':String(o.amount)};
      body.appendChild(editInfo); body.appendChild(editBox);
      ensurePreview(editModal,'offreEditPreviewBtn','offreEditSaveBtn',function(){return previewDoc(editEditor,c,{numero:fieldVal(body,'offerId')||o.offerId,date:fieldVal(body,'sentDate'),validite:fieldVal(body,'echeance')});});
      editEditor.clearSearch(); editEditor.setLines(o.lignes||[]); editEditor.setReadOnly(!can('edit'));
      syncEditAmount();
    }catch(e){console.warn('[OFFRES V4.6.8D] ouverture',e);}
});}
function fieldVal(root,f){var el=root.querySelector('[data-offer-field="'+f+'"]');return el?el.value.trim():'';}

/* ---------------------------------------------------------------
   2) FENETRE « AJOUTER UNE NOUVELLE OFFRE »
   --------------------------------------------------------------- */
var newModal=$('offreNewModal'), newBox=document.createElement('div'); newBox.id='offreNewLinesBox';
var newEditor=LN.createEditor(newBox,{prefix:'newOffLn',onChange:function(){syncNewAmount();}});
function syncNewAmount(){
  var lines=newEditor.rawLines(), a=$('newOfferAmount'), d=$('newOfferDevise'), t=newEditor.totals();
  if(lines.length){ if(a) a.value=String(t.totalHT); if(d) d.value='EUR'; }
  lock(a,lines.length>0,'Calculé : total HT des lignes'); lock(d,lines.length>0,'Lignes d\'articles en EUR');
}
if(newModal){
  var scroller=newModal.querySelector('.eventBox > div[style*="overflow"]')||newModal.querySelector('.eventBox');
  scroller.appendChild(newBox);
  ensurePreview(newModal,'offreNewPreviewBtn','offreNewSaveBtn',function(){var c=CLIENTS.find(function(x){return String(x[fields.id])===String(($('newOfferClient')||{}).value);});return previewDoc(newEditor,c,{numero:($('newOfferRef')||{}).value,date:($('newOfferDate')||{}).value});});
  new MutationObserver(function(){ if(!newModal.hidden){ newEditor.clearSearch(); newEditor.setLines([]); newEditor.setReadOnly(!can('create')); syncNewAmount(); } }).observe(newModal,{attributes:true,attributeFilter:['hidden']});
}

/* ---------- apercu client ---------- */
function ensurePreview(modal,id,saveId,fn){
  if($(id)) return; var save=$(saveId); if(!save) return;
  var b=document.createElement('button'); b.type='button'; b.id=id; b.className='secondary'; b.textContent='Aperçu'; b.title='Aperçu de l\'offre (client / document interne), sans téléchargement';
  save.parentNode.insertBefore(b,save); b.addEventListener('click',fn);
}
function previewDoc(editor,c,meta){
  if(window.MGT_OFFER_PREVIEW){ if(!c){MGT_DLG.informer('Choisissez d\'abord le client de l\'offre.');return;} return MGT_OFFER_PREVIEW.openEditor(editor===newEditor?'new':'edit'); } /* V4.6.9V1 */
  if(!c){MGT_DLG.informer('Choisissez d\'abord le client de l\'offre.');return;}
  var lines=editor.getLines(); if(!lines.length){MGT_DLG.informer('Cette offre ne contient aucune ligne d\'article : l\'aperçu détaillé n\'est pas disponible.');return;}
  var v=meta.validite?String(meta.validite):''; if(/^\d{4}-\d{2}-\d{2}/.test(v)) v=v.slice(8,10)+'/'+v.slice(5,7)+'/'+v.slice(0,4);
  LN.openClientDocument({titre:'Offre de prix',numero:meta.numero||'',date:meta.date||'',client:cname(c),lignes:lines,validite:v});
}

/* ---------------------------------------------------------------
   3) ENREGISTREMENT : interception du clic (avant les gestionnaires existants)
   --------------------------------------------------------------- */
var busy=false;
document.addEventListener('click',async function(e){
  var btn=e.target&&e.target.closest&&e.target.closest('#offreEditSaveBtn,#offreNewSaveBtn'); if(!btn) return;
  if(btn.__mgtPassThrough) return;
  e.preventDefault(); e.stopPropagation();
  if(busy) return; busy=true;
  try{ if(btn.id==='offreEditSaveBtn') await saveEdit(btn); else await saveNew(btn); }
  catch(err){ console.error('[OFFRES V4.6.8D]',err); MGT_DLG.informer('Les lignes d\'articles n\'ont pas pu être enregistrées : '+err.message); }
  finally{ busy=false; }
},true);
async function runBase(btn){
  /* execute le gestionnaire existant (quel que soit le correctif qui l'a defini) */
  if(typeof btn.onclick==='function'){ await btn.onclick.call(btn,new MouseEvent('click')); return; }
  btn.__mgtPassThrough=true; try{ btn.click(); }finally{ btn.__mgtPassThrough=false; }
  await new Promise(function(r){setTimeout(r,300);});
}
async function saveEdit(btn){
  var ctx=editCtx; var err=editEditor.validate(); if(err.length){MGT_DLG.informer('Lignes d\'articles à corriger :\n- '+err.join('\n- '));return;}
  var lines=editEditor.getLines(); syncEditAmount(); var pos=window.MGT_OFFERS_POS?MGT_OFFERS_POS.positions('edit'):undefined;
  var body=$('offreEditBody'), offerIdTyped=fieldVal(body,'offerId');
  await runBase(btn);
  if(!editModal.hidden||!ctx) return;                          /* echec ou annulation : rien d'autre */
  var changed=sig(ctx.offer.lignes)!==sig(lines)||(pos!==undefined&&!samePos(ctx.offer.positions,pos));
  if(!changed) return;
  var origAmount=ctx.hadLines?null:ctx.amount;
  var id=offerIdTyped||ctx.offerId;
  await writeLines(ctx.cid,function(o,i){return id?String(o.offerId)===String(id):i===ctx.index;},lines,ctx.hadLines?'MODIFICATION':'AJOUT_LIGNES',
    (!ctx.hadLines&&origAmount!=='')?{montantSaisiOrigine:origAmount,deviseOrigine:ctx.offer.devise||''}:null,pos);
  await rebuildClientCache(); refresh(); say('Offre et lignes d\'articles enregistrées.');
}
async function saveNew(btn){
  var err=newEditor.validate(); if(err.length){MGT_DLG.informer('Lignes d\'articles à corriger :\n- '+err.join('\n- '));return;}
  var lines=newEditor.getLines(); syncNewAmount(); var pos=window.MGT_OFFERS_POS?MGT_OFFERS_POS.positions('new'):undefined;
  var cid=($('newOfferClient')||{}).value, ref=(($('newOfferRef')||{}).value||'').trim();
  await runBase(btn);
  if(!newModal.hidden||!lines.length) return;
  await writeLines(cid,function(o){return String(o.offerId)===ref;},lines,'CREATION',null,pos);
  await rebuildClientCache(); refresh(); say('Offre créée avec '+lines.length+' ligne(s) d\'article.');
}

/* ---------------------------------------------------------------
   4) FICHE CLIENT : les offres sont fusionnees (PDF et lignes conserves)
   --------------------------------------------------------------- */
var baseCollect=window.collectOffers;
if(typeof baseCollect==='function'){
  window.collectOffers=function(){
    /* V4.6.7 lisait aussi la ligne restee cachee dans la fenetre « Modifier l'offre » : offre dupliquee.
       Seules les lignes de la fiche client (#detail) sont collectees. */
    var detail=document.getElementById('detail'), hidden=[];
    document.querySelectorAll('.offerEditRow').forEach(function(r){ if(!detail||!detail.contains(r)){ r.classList.remove('offerEditRow'); r.classList.add('offerEditRowIgnored'); hidden.push(r); } });
    var out;
    try{ out=baseCollect.apply(this,arguments); }
    finally{ hidden.forEach(function(r){ r.classList.remove('offerEditRowIgnored'); r.classList.add('offerEditRow'); }); }
    try{
      var sel=state&&state.selected, c=sel&&CLIENTS.find(function(x){return String(x[fields.id])===String(sel[fields.id]);});
      var prev=offersOf(c), byId={}; prev.forEach(function(o){ if(o&&o.offerId) byId[String(o.offerId)]=o; });
      return out.map(function(o){
        var old=byId[String(o.offerId)]; if(!old) return o;
        var m=Object.assign({},old,o);
        if((old.lignes||[]).length){ m.lignes=old.lignes; m.totaux=old.totaux; m.montantSource='LIGNES'; m.amount=String(LN.calcTotals(old.lignes).totalHT); m.devise='EUR'; }
        return m;
      });
    }catch(e){ console.warn('[OFFRES V4.6.8D] fusion fiche client',e); return out; }
  };
}
/* champ montant non modifiable pour une offre avec lignes (fiche client et fenetre Modifier) */
var baseRow=window.offerRowHtml;
if(typeof baseRow==='function'){
  window.offerRowHtml=function(x){
    var h=baseRow.apply(this,arguments);
    if(x&&(x.lignes||[]).length){
      h=h.replace('data-offer-field="amount"','data-offer-field="amount" readonly class="offAuto" title="Calculé : total HT de '+x.lignes.length+' ligne(s) d\'article"');
      h=h.replace('<div class="offerEditRow">','<div class="offerEditRow offerHasLines" data-lines="'+x.lignes.length+'">');
    }
    return h;
  };
}

/* ---------------------------------------------------------------
   5) MODULE OFFRES : sur chaque carte, VALEUR TOTALE et BENEFICE PREVU (vue interne)
   --------------------------------------------------------------- */
function amountNum(v){var n=Number(String(v==null?'':v).replace(/\s| /g,'').replace(',','.'));return Number.isFinite(n)?n:null;}
function fmtAmount(v,dev){var n=amountNum(v);if(n==null)return '—';dev=dev||'EUR';return n.toLocaleString('fr-FR',{minimumFractionDigits:2,maximumFractionDigits:2})+' '+(dev==='EUR'?'€':esc(dev));}
function decorate(){
  document.querySelectorAll('article.offresCard').forEach(function(card){
    var btn=card.querySelector('[data-offre-edit]'); if(!btn) return;
    var p=String(btn.getAttribute('data-offre-edit')).split('|'), c=CLIENTS.find(function(x){return String(x[fields.id])===p[0];}), o=offersOf(c)[Number(p[1])];
    if(!o) return;
    var lines=o.lignes||[], key=sig(lines)+'|'+o.amount+'|'+o.devise;
    var old=card.querySelector('.offValueBlock'); if(old&&card.getAttribute('data-mgt-val')===key) return;
    if(old) old.remove();
    var html;
    if(lines.length){
      var t=LN.calcTotals(lines), neg=t.marge<0;
      html='<div class="offValueTile"><span>Valeur totale de l\'offre</span><b>'+money(t.totalHT)+'</b><small>HT · '+lines.length+' article(s)</small></div>'
        +'<div class="offValueTile offBenef'+(neg?' neg':'')+'"><span>Bénéfice prévu</span><b>'+money(t.marge)+'</b><small>'+(t.tauxMarge!=null?'Taux de marge '+t.tauxMarge.toLocaleString('fr-FR')+' %':'')+(t.sansPrixAchat?' · incomplet ('+t.sansPrixAchat+' sans prix d\'achat)':'')+'</small></div>';
    } else {
      html='<div class="offValueTile"><span>Valeur totale de l\'offre</span><b>'+fmtAmount(o.amount,o.devise)+'</b><small>Montant saisi</small></div>'
        +'<div class="offValueTile offBenef none"><span>Bénéfice prévu</span><b>Non calculé</b><small>Ajoutez les articles dans « Modifier l\'offre »</small></div>';
    }
    var d=document.createElement('div'); d.className='offValueBlock'; d.setAttribute('aria-label','Valeur et bénéfice (interne)'); d.innerHTML=html;
    var head=card.querySelector('.offresCardHead'); if(head&&head.parentNode===card) head.after(d); else card.insertBefore(d,card.firstChild);
    card.setAttribute('data-mgt-val',key);
  });
}
var mo=new MutationObserver(function(){ clearTimeout(mo._t); mo._t=setTimeout(function(){try{decorate();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(154,e)}},60); });
/* GTM : seulement l'écran Offres (et pas toute la page), pour rester rapide sur téléphone */
mo.observe(document.getElementById('offresModule')||document.body,{childList:true,subtree:true});

/* fenetre de facture : barre d'actions (Annuler / Apercu / Enregistrer) toujours visible en bas */
(function(){var f=$('billingForm'),sb=f&&f.querySelector('button[type="submit"]'); if(sb&&sb.parentNode) sb.parentNode.classList.add('billSaveRow');})();
/* bouton Accueil flottant masque tant qu'une fenetre de saisie (offre / facture) est ouverte */
function syncSaisie(){var open=['offreEditModal','offreNewModal','billingModal'].some(function(id){var m=$(id);return m&&!m.hidden;});document.body.classList.toggle('mgtSaisieOuverte',open);}
['offreEditModal','offreNewModal','billingModal'].forEach(function(id){var m=$(id); if(m) new MutationObserver(syncSaisie).observe(m,{attributes:true,attributeFilter:['hidden']});});
syncSaisie();

window.MGT_OFFERS_LINES={version:'V4.6.8D1',revision:'V4.6.9V1',decorate:decorate,editEditor:editEditor,newEditor:newEditor,ctx:function(){return editCtx;},syncEdit:function(){syncEditAmount();},syncNew:function(){syncNewAmount();},boxes:{edit:editBox,'new':newBox},normPos:normPos};
})();
