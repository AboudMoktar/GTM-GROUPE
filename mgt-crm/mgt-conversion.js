/* =====================================================================
   MGT CRM V4.6.8E — CONVERSION OFFRE ACCEPTEE -> FACTURE
   - Une action : « Convertir en facture » sur la carte d'offre ou dans « Modifier l'offre ».
   - Transfert : client, lignes (reference, designation, quantite, prix NEGOCIE, remise,
     prix d'achat fige de l'offre), devise EUR, conditions commerciales (marque, commercial,
     type, validite, note de l'offre).
   - Les prix du Listing ne sont JAMAIS relus : la facture reprend les prix de l'offre.
   - Ecriture ATOMIQUE : facture creee et offre mise a jour dans la meme fiche client,
     en un seul dm.updateClient (+ un evenement de synchronisation).
   - Lien offre <-> facture : offre.factureId / offre.invoiceRef / offre.convertie ;
     facture.offreOrigine.
   - Anti-doublon : offre deja convertie (facture existante) = conversion refusee ;
     numero de facture deja utilise = refuse ; double clic = ignore.
   ===================================================================== */
(function(){
'use strict';
if(typeof dm==='undefined'||!window.MGT_LINES){console.error('[CONVERSION V4.6.8E] dependances absentes');return;}
var LN=window.MGT_LINES, money=LN.money, r2=LN.r2;
function $(id){return document.getElementById(id);}
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(m){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m];});}
function who(){try{return (typeof syncUser==='function'&&syncUser())||'';}catch(e){return '';}}
function can(m,a){try{return typeof window.CRM_CAN!=='function'||window.CRM_CAN(m,a);}catch(e){return true;}}
function say(t){try{if(typeof toast==='function')toast(t);}catch(e){globalThis.__mgtC&&globalThis.__mgtC(155,e)}}
function cname(c){return String((c&&c[fields.name])||'Sans nom');}
function today(){var d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function frDate(s){s=String(s||'');return /^\d{4}-\d{2}-\d{2}/.test(s)?s.slice(8,10)+'/'+s.slice(5,7)+'/'+s.slice(0,4):s;}
function nrm(s){return String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().trim();}
function amountNum(v){var n=Number(String(v==null?'':v).replace(/\s| /g,'').replace(',','.'));return Number.isFinite(n)?n:null;}
function offersOf(c){return Array.isArray(c&&c.Offres)?c.Offres:[];}
function invoicesOf(c){return Array.isArray(c&&c.Factures)?c.Factures:[];}
function allInvoices(){var out=[];(CLIENTS||[]).forEach(function(c){invoicesOf(c).forEach(function(f){out.push({c:c,f:f});});});return out;}
function refresh(){['renderOffresModule','renderOffersModule','renderBillingModule'].forEach(function(n){try{if(typeof window[n]==='function')window[n]();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(156,e)}});try{if(typeof window.render==='function')window.render();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(157,e)}}

/* ---------- etat de conversion d'une offre ---------- */
function linkedInvoice(c,o){
  if(!o) return null;
  var f=null;
  if(o.factureId) f=invoicesOf(c).find(function(x){return String(x.id)===String(o.factureId);})||null;
  if(!f&&o.offerId) f=invoicesOf(c).find(function(x){return x.offreOrigine&&String(x.offreOrigine.offerId)===String(o.offerId);})||null;
  return f;
}
function eligibility(c,o){
  if(!o) return {ok:false,reason:'Offre introuvable.'};
  var f=linkedInvoice(c,o);
  if(f) return {ok:false,converted:true,invoice:f,reason:'Offre déjà convertie en facture '+(f.number||'')+'.'};
  if(nrm(o.validation)==='refuse') return {ok:false,reason:'Offre refusée : conversion impossible.'};
  var lines=o.lignes||[];
  if(!lines.length){
    var a=amountNum(o.amount);
    if(a==null||a<=0) return {ok:false,reason:'Offre sans articles et sans montant : ajoutez les articles dans « Modifier l\'offre ».'};
    if((o.devise||'EUR')!=='EUR') return {ok:false,reason:'Offre en '+o.devise+' sans articles : les factures sont en EUR. Ajoutez les articles de l\'offre (prix en EUR) avant de convertir.'};
  }
  if(!can('billing','create')) return {ok:false,reason:'Droit insuffisant : création de facture non autorisée.'};
  if(!can('offres','edit')) return {ok:false,reason:'Droit insuffisant : modification d\'offre non autorisée.'};
  return {ok:true,deletedInvoice:!!o.factureId};
}
function suggestNumber(dateIso){
  var yy=String(dateIso||today()).slice(2,4), prefix='FA0'+yy+'-', max=0;
  allInvoices().forEach(function(x){var n=String(x.f.number||'').trim(); if(n.indexOf(prefix)===0){var k=parseInt(n.slice(prefix.length),10); if(k>max) max=k;}});
  return prefix+String(max+1).padStart(3,'0');
}
function mapType(o){
  var t=nrm(o&&o.type);
  if(t.indexOf('machine')>=0) return 'MACHINE';
  if(t.indexOf('piece')>=0) return 'PIECE';
  if(t.indexOf('service')>=0||t.indexOf('interv')>=0) return 'INTERVENTION';
  if(t.indexOf('format')>=0) return 'FORMATION';
  var lines=o&&o.lignes||[]; if(lines.length&&lines.every(function(l){return /^\d|^[A-Z]-/.test(String(l.reference||''));})) return 'PIECE';
  return 'AUTRE';
}

/* ---------- fenetre de conversion ---------- */
var modal=document.createElement('div'); modal.className='eventModal'; modal.id='mgtConvertModal'; modal.hidden=true; modal.setAttribute('role','dialog'); modal.setAttribute('aria-modal','true'); modal.setAttribute('aria-labelledby','mgtConvTitle');
modal.innerHTML='<div class="eventBox mgtConvBox"><div class="eventHead"><div><div class="pilotageEyebrow">Conversion</div><h2 id="mgtConvTitle">Convertir l\'offre en facture</h2></div><button type="button" class="secondary" data-conv="close">Fermer</button></div>'
  +'<div class="mgtConvBody" id="mgtConvBody"></div>'
  +'<div class="saveRow mgtConvSave"><button type="button" class="secondary" data-conv="close">Annuler</button><button type="button" class="primary" id="mgtConvDoBtn" data-conv="do">Créer la facture</button></div></div>';
document.body.appendChild(modal);
var ctx=null, busy=false;

function open(cid,index){
  var c=CLIENTS.find(function(x){return String(x[fields.id])===String(cid);}), o=offersOf(c)[index];
  var el=eligibility(c,o);
  if(!el.ok){
    if(el.converted){var inv_=el.invoice;MGT_DLG.confirmer(el.reason+'\n\nOuvrir cette facture ?').then(function(ok){if(ok)openInvoice(cid,inv_.id);});}
    else if(!el.converted) MGT_DLG.informer(el.reason);
    return false;
  }
  ctx={cid:String(cid),index:index,offerId:o.offerId||'',sig:JSON.stringify(o.lignes||[])+'|'+o.amount};
  var lines=o.lignes||[], t=LN.calcTotals(lines), d=today();
  var rows=lines.map(function(l){var cl=LN.calcLine(l);return '<tr><td data-l="Référence">'+esc(l.reference)+'</td><td data-l="Désignation">'+esc(l.designation)+'</td><td class="n" data-l="Quantité">'+esc(l.quantite)+'</td><td class="n" data-l="Prix négocié HT">'+money(l.prixVente)+'</td><td class="n" data-l="Remise">'+(Number(l.remise)?esc(l.remise)+' %':'—')+'</td><td class="n" data-l="Total HT">'+money(cl.total)+'</td></tr>';}).join('');
  var total=lines.length?t.totalHT:amountNum(o.amount);
  $('mgtConvBody').innerHTML=
    (el.deletedInvoice?'<div class="mgtConvWarn">La facture créée précédemment depuis cette offre a été supprimée : une nouvelle conversion est possible.</div>':'')
    +'<div class="mgtConvKv"><div><span>Client</span><b>'+esc(cname(c))+'</b></div><div><span>Offre</span><b>'+esc(o.offerId||'(sans référence)')+'</b></div><div><span>Marque</span><b>'+esc(o.marque||'—')+'</b></div><div><span>Date de l\'offre</span><b>'+esc(frDate(o.sentDate)||'—')+'</b></div></div>'
    +(lines.length?'<div class="mgtConvTableWrap"><table class="mgtConvTable"><thead><tr><th>Référence</th><th>Désignation</th><th class="n">Qté</th><th class="n">Prix négocié HT</th><th class="n">Remise</th><th class="n">Total HT</th></tr></thead><tbody>'+rows+'</tbody></table></div>'
      :'<div class="mgtConvWarn">Offre sans lignes d\'articles : la facture reprendra le montant de l\'offre ('+esc(o.amount)+' EUR), sans détail ni marge.</div>')
    +'<div class="mgtConvTotals"><div><span>Total HT facturé</span><b id="mgtConvTotal">'+money(total)+'</b></div>'+(lines.length?'<div class="mgtConvInt"><span>Marge réelle (interne)</span><b>'+money(t.marge)+(t.tauxMarge!=null?' · '+t.tauxMarge.toLocaleString('fr-FR')+' %':'')+'</b></div>':'')+'</div>'
    +'<p class="mgtConvNote">Les prix négociés et remises de l\'offre sont repris tels quels. Les prix actuels du Listing ne sont pas utilisés.</p>'
    +'<div class="mgtConvForm"><label>Numéro de facture *<input id="mgtConvNumber" value="'+esc(suggestNumber(d))+'" autocomplete="off"/></label><label>Date de facture *<input id="mgtConvDate" type="date" value="'+d+'"/></label>'
    +'<label>Type<select id="mgtConvType">'+['COMMISSION','PIECE','INTERVENTION','MACHINE','FORMATION','AUTRE'].map(function(x){return '<option'+(x===mapType(o)?' selected':'')+'>'+x+'</option>';}).join('')+'</select></label>'
    +'<label>Situation<select id="mgtConvStatus"><option>Impayée</option><option>Payée</option><option>CHQ prêt</option><option>50% payée</option><option>CHQ chez bq</option><option>CHQ chez nous</option></select></label>'
    +'<label>Montant payé<input id="mgtConvPaid" type="number" min="0" step="0.01" value="0"/></label>'
    +'<label class="wide">Note de facture<textarea id="mgtConvNote" rows="2">'+esc('Facture issue de l\'offre '+(o.offerId||'')+(o.sentDate?' du '+frDate(o.sentDate):'')+(o.commercial?' — commercial : '+o.commercial:''))+'</textarea></label></div>'
    +'<div id="mgtConvErr" role="alert"></div>';
  $('mgtConvDoBtn').disabled=false;
  modal.hidden=false; setTimeout(function(){try{$('mgtConvNumber').focus();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(158,e)}},30);
  return true;
}
function close(){modal.hidden=true;ctx=null;}
function err(t){$('mgtConvErr').innerHTML='<div class="mgtConvWarn bad">'+esc(t)+'</div>';}

async function doConvert(){
  if(busy||!ctx) return; busy=true; var btn=$('mgtConvDoBtn'); btn.disabled=true;
  try{
    var number=$('mgtConvNumber').value.trim(), date=$('mgtConvDate').value, paid=Number($('mgtConvPaid').value||0);
    if(!number){err('Le numéro de facture est obligatoire.');return;}
    if(!date){err('La date de facture est obligatoire.');return;}
    var dupNum=allInvoices().find(function(x){return nrm(x.f.number)===nrm(number);});
    if(dupNum){err('Le numéro '+number+' est déjà utilisé (client '+cname(dupNum.c)+'). Choisissez un autre numéro.');return;}
    /* relecture de la fiche a jour : l'offre n'a pas change et n'est pas deja convertie */
    var fresh=await dbGet('crm_clients',ctx.cid); if(!fresh){err('Client introuvable.');return;}
    var offers=offersOf(fresh).slice(), k=-1;
    offers.forEach(function(o,i){ if(k<0&&(ctx.offerId?String(o.offerId)===String(ctx.offerId):i===ctx.index)) k=i; });
    if(k<0){err('Offre introuvable (supprimée entre-temps).');return;}
    var o=offers[k], el=eligibility(fresh,o);
    if(!el.ok){err(el.reason);return;}
    if(JSON.stringify(o.lignes||[])+'|'+o.amount!==ctx.sig){err('L\'offre a été modifiée entre-temps : fermez puis relancez la conversion.');return;}
    var lines=(o.lignes||[]).map(function(l){var n=LN.normalizeLine(Object.assign({},l,{id:null}));n.origine={offerId:o.offerId||'',ligneId:l.id||null};return n;});
    var t=LN.calcTotals(lines), amount=lines.length?t.totalHT:r2(amountNum(o.amount));
    if(!Number.isFinite(paid)||paid<0||paid>amount+0.0005){err('Le montant payé doit être compris entre 0 et '+amount+'.');return;}
    var ts=new Date().toISOString(), u=who(), fid='FAC-'+Date.now()+'-'+__mgtAlea().toString(36).slice(2,7);
    var inv={id:fid,number:number,date:date,amount:amount,paid:paid,type:$('mgtConvType').value,status:$('mgtConvStatus').value,note:$('mgtConvNote').value.trim(),updatedAt:ts,devise:'EUR',
      montantSource:lines.length?'LIGNES':'SAISI',
      offreOrigine:{offerId:o.offerId||'',clientId:ctx.cid,dateOffre:o.sentDate||'',montantOffre:o.amount,convertiLe:ts,convertiPar:u},
      conditions:{marque:o.marque||'',commercial:o.commercial||'',typeOffre:o.type||'',validite:o.echeance||o.validite||'',noteOffre:o.note||'',deviseOffre:o.devise||'EUR'},
      historique:[{ts:ts,user:u,action:'CREATION',detail:'Conversion de l\'offre '+(o.offerId||'')+(lines.length?' ('+lines.length+' ligne(s))':' (sans lignes)')}]};
    if(lines.length){inv.lignes=lines; inv.totaux={totalHT:t.totalHT,cout:t.cout,marge:t.marge,tauxMarge:t.tauxMarge,sansPrixAchat:t.sansPrixAchat,calculeLe:ts};}
    var no=Object.assign({},o,{factureId:fid,invoiceRef:number,validation:'VALIDE',validationDate:o.validationDate||date,status:'Confirme',convertie:{factureId:fid,number:number,le:ts,par:u}});
    if(!String(o.result||'').trim()) no.result='gagne';
    no.historique=(Array.isArray(o.historique)?o.historique:[]).concat([{ts:ts,user:u,action:'CONVERSION',detail:'Facture '+number+' créée ('+amount+' EUR)'}]);
    offers[k]=no;
    var factures=invoicesOf(fresh).slice(); factures.push(inv);
    var res=await dm.updateClient(ctx.cid,{Factures:factures,Offres:offers});   /* une seule ecriture : facture + offre */
    if(!res){err('L\'enregistrement a échoué : rien n\'a été modifié. Réessayez.');return;}
    mgtFileSync('UPDATE',ctx.cid,null,{events:[]});
    await rebuildClientCache();
    var cid=ctx.cid; close(); refresh();
    say('Facture '+number+' créée depuis l\'offre '+(o.offerId||'')+'.');
    window.MGT_CONVERSION.last={cid:cid,factureId:fid,number:number};
  }catch(e){console.error('[CONVERSION V4.6.8E]',e); err('Erreur : '+e.message);}
  finally{busy=false; if($('mgtConvDoBtn')) $('mgtConvDoBtn').disabled=false;}
}
function openInvoice(cid,fid){
  try{ openModule('billing'); }catch(e){globalThis.__mgtC&&globalThis.__mgtC(159,e)}
  setTimeout(function(){ if(typeof window.editBillingInvoice==='function') window.editBillingInvoice(cid,fid); },150);
}
modal.addEventListener('click',function(e){
  var b=e.target.closest('[data-conv]'); if(!b) { if(e.target===modal) close(); return; }
  var k=b.getAttribute('data-conv'); if(k==='close') close(); else if(k==='do') doConvert();
});
modal.addEventListener('keydown',function(e){ if(e.key==='Escape') close(); });
new MutationObserver(function(){ document.body.classList.toggle('mgtSaisieOuverte',!modal.hidden||['offreEditModal','offreNewModal','billingModal'].some(function(id){var m=$(id);return m&&!m.hidden;})); }).observe(modal,{attributes:true,attributeFilter:['hidden']});

/* ---------- boutons sur les cartes d'offres ---------- */
function decorate(){
  document.querySelectorAll('article.offresCard').forEach(function(card){
    var eb=card.querySelector('[data-offre-edit]'); if(!eb) return;
    var p=String(eb.getAttribute('data-offre-edit')).split('|'), c=CLIENTS.find(function(x){return String(x[fields.id])===p[0];}), idx=Number(p[1]), o=offersOf(c)[idx];
    if(!o) return;
    var f=linkedInvoice(c,o), key=(f?'F'+f.id+f.number:'N')+'|'+(o.factureId||'')+'|'+o.validation;
    var actions=eb.parentNode, ex=card.querySelector('.mgtConvZone');
    if(ex&&card.getAttribute('data-mgt-conv')===key) return;
    if(ex) ex.remove();
    var z=document.createElement('div'); z.className='mgtConvZone';
    if(f){
      z.innerHTML='<span class="mgtConvLinked">Facturée : <b>'+esc(f.number)+'</b> du '+esc(frDate(f.date))+'</span><button type="button" class="secondary" data-conv-view="'+esc(p[0])+'|'+esc(f.id)+'">Voir la facture</button>';
    } else if(nrm(o.validation)!=='refuse'){
      z.innerHTML=(o.factureId?'<span class="mgtConvLinked warn">Facture liée supprimée</span>':'')+'<button type="button" class="mgtConvBtn" data-conv-open="'+esc(p[0])+'|'+idx+'">Convertir en facture</button>';
    } else return;
    actions.parentNode.insertBefore(z,actions);
    card.setAttribute('data-mgt-conv',key);
  });
}
document.addEventListener('click',function(e){
  var b=e.target.closest&&e.target.closest('[data-conv-open],[data-conv-view],#offreEditConvertBtn'); if(!b) return;
  if(b.id==='offreEditConvertBtn'){
    var st=window.MGT_OFFERS_LINES&&MGT_OFFERS_LINES.ctx&&MGT_OFFERS_LINES.ctx(); if(!st) return;
    var m=$('offreEditModal'); if(m) m.hidden=true; open(st.cid,st.index); return;
  }
  if(b.hasAttribute('data-conv-open')){var p=b.getAttribute('data-conv-open').split('|'); open(p[0],Number(p[1])); return;}
  var q=b.getAttribute('data-conv-view').split('|'); openInvoice(q[0],q[1]);
});
var mo=new MutationObserver(function(){clearTimeout(mo._t);mo._t=setTimeout(function(){try{decorate();}catch(e){}},80);});
/* GTM : seulement l'écran Offres (rapidité sur téléphone) */
mo.observe(document.getElementById('offresModule')||document.body,{childList:true,subtree:true});

/* ---------- fenetre « Modifier l'offre » : bouton de conversion + offre convertie verrouillee ---------- */
if(window.MGT_OFFRES){MGT_OFFRES.apresEdition.push(function(cid,index){try{
      var c=CLIENTS.find(function(x){return String(x[fields.id])===String(cid);}), o=offersOf(c)[index], f=linkedInvoice(c,o);
      var save=$('offreEditSaveBtn'), cb=$('offreEditConvertBtn');
      if(!cb&&save){cb=document.createElement('button');cb.type='button';cb.id='offreEditConvertBtn';cb.className='secondary';cb.textContent='Convertir en facture';save.parentNode.insertBefore(cb,save);}
      if(cb) cb.hidden=!!f||nrm(o&&o.validation)==='refuse';
      var body=$('offreEditBody'), info=$('offreConvInfo');
      if(info) info.remove();
      if(f&&body){
        info=document.createElement('div'); info.id='offreConvInfo'; info.className='mgtConvWarn';
        info.innerHTML='Offre convertie en facture <b>'+esc(f.number)+'</b> le '+esc(frDate(String(o.convertie&&o.convertie.le||f.date).slice(0,10)))+'. Ses lignes d\'articles sont verrouillées : une modification de l\'offre ne modifie pas la facture.';
        body.insertBefore(info,body.firstChild);
        if(window.MGT_OFFERS_LINES&&MGT_OFFERS_LINES.editEditor) MGT_OFFERS_LINES.editEditor.setReadOnly(true);
      }
    }catch(e){console.warn('[CONVERSION V4.6.8E] fenetre offre',e);}});} /* V4.7.1_A10 : traitement n° 2, inscrit au lieu d'une enveloppe */

/* ---------- fenetre facture : lien vers l'offre d'origine ---------- */
if(window.MGT_FACTURATION){MGT_FACTURATION.apresEdition.push(function(cid,fid){try{
      var c=CLIENTS.find(function(x){return String(x[fields.id])===String(cid);}), f=invoicesOf(c).find(function(x){return String(x.id)===String(fid);});
      var host=$('billOfferLink'); if(!host){host=document.createElement('div');host.id='billOfferLink';host.style.gridColumn='1/-1';var box=$('billLinesInfo')||$('billLinesBox');if(box)box.parentNode.insertBefore(host,box);}
      host.innerHTML=f&&f.offreOrigine?'<div class="mgtConvLinked">Facture issue de l\'offre <b>'+esc(f.offreOrigine.offerId)+'</b>'+(f.offreOrigine.dateOffre?' du '+esc(frDate(f.offreOrigine.dateOffre)):'')+' — prix négociés de l\'offre conservés.</div>':'';
      host.hidden=!(f&&f.offreOrigine);
    }catch(e){globalThis.__mgtC&&globalThis.__mgtC(161,e)}});} /* V4.7.1_A9 : traitement n° 2 de « apresEdition », inscrit au lieu d'une enveloppe */
var addBtn=$('billingAddBtn'); if(addBtn) addBtn.addEventListener('click',function(){var h=$('billOfferLink'); if(h){h.innerHTML='';h.hidden=true;}});

window.MGT_CONVERSION={version:'V4.6.8E',open:open,eligibility:eligibility,linkedInvoice:linkedInvoice,suggestNumber:suggestNumber,decorate:decorate,last:null};
})();
