/* =====================================================================
   MGT CRM V4.6.8K — REGISTRE DES FACTURES ET RENTABILITE
   - Memes factures que le registre d'origine (filtres annee, client, recherche sur
     numero / client / type / statut) ; tri par DATE DECROISSANTE (puis numero).
   - Colonnes : N°, Date, Client, Type, Montant HT, Paye, Solde restant, Benefice, Taux,
     Situation, Actions. Benefice / taux : composant commun MGT_LINES uniquement ;
     marge negative distinguee, marge incomplete et « non calculable » signalees.
   - Actions ✏️ / 🗑️ : appellent les fonctions existantes (editBillingInvoice,
     mgtDeleteInvoice) : memes droits, meme confirmation, meme enregistrement.
   - Q4 : numero de facture deja utilise -> avertissement + confirmation (pas de blocage).
   - Q5 : chaque suppression est tracee dans l'historique du CRM (dmh, synchronise).
   - Q6 : alerte visuelle « Payee » alors que le paye est inferieur au total.
   - Mobile : fiches factures. Le tableau d'origine reste dans la page (masque).
   ===================================================================== */
(function(){
'use strict';
if(!window.MGT_LINES){console.error('[REGISTRE V4.6.8K] MGT_LINES absent');return;}
var LN=window.MGT_LINES;
function $(id){return document.getElementById(id);}
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(m){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m];});}
function nrm(s){return String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();}
function amt(n){return Number(n||0).toLocaleString('fr-FR',{minimumFractionDigits:2,maximumFractionDigits:2});}
function eur(n){return amt(n)+' €';}
function pct(n){return n==null?'—':(Math.round(n*10)/10).toLocaleString('fr-FR')+' %';}
function frDate(s){s=String(s||'');return /^\d{4}-\d{2}-\d{2}/.test(s)?s.slice(8,10)+'/'+s.slice(5,7)+'/'+s.slice(0,4):(s||'—');}
function who(){try{return (typeof syncUser==='function'&&syncUser())||'';}catch(e){return '';}}
function can(a){try{return typeof window.CRM_CAN!=='function'||window.CRM_CAN('billing',a);}catch(e){return true;}}
function cl(){return (typeof CLIENTS!=='undefined'&&CLIENTS)||[];}
function lu(p){return '<svg class="rgI" viewBox="0 0 24 24" aria-hidden="true" focusable="false">'+p+'</svg>';}
var IC={
  eye:lu('<path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/>'), /* V4.7.1_A11 */
  edit:lu('<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/>'),
  del:lu('<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><line x1="10" x2="10" y1="11" y2="17"/><line x1="14" x2="14" y1="11" y2="17"/>'),
  warn:lu('<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>')
};
var TYPES={MACHINE:'Machines',PIECE:'Pièces',INTERVENTION:'Services',COMMISSION:'Commission',FORMATION:'Formation',AUTRE:'Autre'};
var view=$('billingRegisterView'); if(!view){console.error('[REGISTRE V4.6.8K] vue introuvable');return;}
var origWrap=$('billingRows')&&$('billingRows').closest('div[style*="overflow"]');
if(origWrap) origWrap.classList.add('rgOrigHidden');
var help=view.querySelector('.muted'); if(help) help.textContent='Toutes les factures de la période, de la plus récente à la plus ancienne. Bénéfice et taux de marge : données internes, calculées sur les lignes d\'articles.';
var host=document.createElement('div'); host.id='rgHost'; host.className='rgHost';
if(origWrap) origWrap.parentNode.insertBefore(host,origWrap); else view.appendChild(host);
var STEP=200, limit=STEP, lastKey='';
var MQ=window.matchMedia?window.matchMedia('(max-width:760px)'):null;
function isMobile(){return MQ?MQ.matches:window.innerWidth<=760;}

/* ---------- donnees (memes filtres que l'origine) ---------- */
function profit(f){var l=Array.isArray(f.lignes)?f.lignes:[];if(!l.length)return {etat:'na'};var t=LN.calcTotals(l);return {etat:t.sansPrixAchat?'inc':'ok',marge:t.marge,taux:t.tauxMarge,ca:t.caMarge!=null?t.caMarge:t.totalHT,sans:t.sansPrixAchat,n:l.length};}
function statusAlert(f){var a=Number(f.amount||0),p=Number(f.paid||0),s=nrm(f.status);return (s==='payee'||s==='paye')&&a-p>0.0005;}
function compute(){
  var yr=($('billingYear')||{}).value||'2026', c0=($('billingClient')||{}).value||'', q=(($('billingSearch')||{}).value||'').toLowerCase(), list=[];
  cl().forEach(function(c){var name=String(c[fields.name]||'Sans nom'),id=String(c[fields.id]);(Array.isArray(c.Factures)?c.Factures:[]).forEach(function(f){
    if((yr==='all'||String(f.date||'').slice(0,4)===yr)&&(!c0||id===c0)&&(!q||[f.number,name,f.type,f.status].join(' ').toLowerCase().indexOf(q)>=0)) list.push({c:c,cid:id,name:name,f:f,pr:profit(f)});});});
  list.sort(function(a,b){var d=String(b.f.date||'').localeCompare(String(a.f.date||''));if(d)return d;return String(b.f.number||'').localeCompare(String(a.f.number||''),'fr',{numeric:true});});
  var T={n:list.length,ht:0,paid:0,solde:0,ok:0,ca:0,marge:0,inc:0,na:0,alerts:0};
  list.forEach(function(x){var a=Number(x.f.amount||0),p=Number(x.f.paid||0);T.ht+=a;T.paid+=p;T.solde+=a-p;if(x.pr.etat==='ok'){T.ok++;T.ca+=x.pr.ca;T.marge+=x.pr.marge;}else if(x.pr.etat==='inc')T.inc++;else T.na++;if(statusAlert(x.f))T.alerts++;});
  return {yr:yr,list:list,T:T};
}

/* ---------- rendu ---------- */
function benefHtml(pr){
  if(pr.etat==='na') return '<span class="rgBen na" title="Facture sans lignes d\'articles : bénéfice non calculable">Non calculable</span>';
  if(pr.etat==='inc') return '<span class="rgBen inc" title="'+pr.sans+' ligne(s) sans prix d\'achat : marge incomplète">'+IC.warn+'Incomplète<small>marge connue '+eur(pr.marge)+'</small></span>';
  return '<span class="rgBen'+(pr.marge<0?' neg':' pos')+'">'+eur(pr.marge)+'</span>';
}
function tauxHtml(pr){return pr.etat==='ok'?'<span class="rgTaux'+(pr.marge<0?' neg':'')+'">'+pct(pr.taux)+'</span>':'<span class="rgTaux na">—</span>';}
function statusHtml(f){
  var s=nrm(f.status),cls=s.indexOf('impay')>=0?'bad':(s==='payee'||s==='paye')?'ok':'mid';
  var al=statusAlert(f)?'<span class="rgAlert" title="Statut « Payée » mais montant payé inférieur au total">'+IC.warn+'Solde '+eur(Number(f.amount||0)-Number(f.paid||0))+'</span>':'';
  return '<span class="rgStatus '+cls+'">'+esc(f.status||'Impayée')+'</span>'+al;
}
function actionsHtml(x){
  var e=can('edit'), d=can('delete');
  return '<div class="rgActions">'
    +'<button type="button" class="rgIcon" data-rg="apercu" data-cid="'+esc(x.cid)+'" data-fid="'+esc(x.f.id)+'" title="Aperçu de la facture '+esc(x.f.number)+'" aria-label="Aperçu de la facture '+esc(x.f.number)+'">'+IC.eye+'</button>' /* V4.7.1_A11 : aperçu (lecture seule, pour tous) */
    +(e?'<button type="button" class="rgIcon" data-rg="edit" data-cid="'+esc(x.cid)+'" data-fid="'+esc(x.f.id)+'" title="Modifier la facture '+esc(x.f.number)+'" aria-label="Modifier la facture '+esc(x.f.number)+'">'+IC.edit+'</button>':'')
    +(d?'<button type="button" class="rgIcon danger" data-rg="del" data-cid="'+esc(x.cid)+'" data-fid="'+esc(x.f.id)+'" title="Supprimer la facture '+esc(x.f.number)+'" aria-label="Supprimer la facture '+esc(x.f.number)+'">'+IC.del+'</button>':'')
    +(!e&&!d?'<span class="rgNoAct">Lecture seule</span>':'')+'</div>';
}
function subHtml(x){
  var s=[]; if(x.pr.etat!=='na') s.push(x.pr.n+' article'+(x.pr.n>1?'s':''));
  if(x.f.offreOrigine&&x.f.offreOrigine.offerId) s.push('offre '+esc(x.f.offreOrigine.offerId));
  return s.length?'<small class="rgSub">'+s.join(' · ')+'</small>':'';
}
function render(){
  var d=compute(), T=d.T, yl=d.yr==='all'?'toutes années':d.yr;
  var key=d.yr+'|'+(($('billingClient')||{}).value||'')+'|'+(($('billingSearch')||{}).value||''); if(key!==lastKey){limit=STEP;lastKey=key;}
  var shown=d.list.slice(0,limit), rest=d.list.length-shown.length;
  var more=rest>0?'<div class="rgMore"><span>'+shown.length+' factures affichées sur '+d.list.length+'</span><button type="button" class="rgMoreBtn" data-rg="more">Afficher les '+Math.min(STEP,rest)+' suivantes</button><button type="button" class="rgMoreBtn" data-rg="all">Tout afficher</button></div>':'';
  var sum='<div class="rgSummary"><span><b>'+T.n+'</b> facture'+(T.n>1?'s':'')+' · '+esc(yl)+'</span><span>Montant HT <b>'+eur(T.ht)+'</b></span><span>Payé <b>'+eur(T.paid)+'</b></span><span>Solde <b class="'+(T.solde>0.0005?'due':'')+'">'+eur(T.solde)+'</b></span><span>Bénéfice <b class="'+(T.ok?(T.marge<0?'neg':'pos'):'na')+'">'+(T.ok?eur(T.marge)+' · '+pct(T.ca?T.marge/T.ca*100:null):'non calculable')+'</b></span>'+(T.alerts?'<span class="rgAlert">'+IC.warn+T.alerts+' statut'+(T.alerts>1?'s':'')+' « Payée » à vérifier</span>':'')+'</div>';
  if(!d.list.length){host.innerHTML=sum+'<div class="rgEmpty">Aucune facture pour cette sélection.</div>';return;}
  var html;
  if(!isMobile()){
    var head='<tr><th scope="col">N° facture</th><th scope="col">Date</th><th scope="col">Client</th><th scope="col">Type</th><th class="n" scope="col">Montant HT</th><th class="n" scope="col">Payé</th><th class="n" scope="col">Solde restant</th><th class="n" scope="col">Bénéfice</th><th class="n" scope="col">Taux</th><th scope="col">Situation</th><th class="c" scope="col">Actions</th></tr>';
    var body=shown.map(function(x){var f=x.f,a=Number(f.amount||0),p=Number(f.paid||0),s=a-p;
      return '<tr class="'+(s>0.0005?'rgUnpaid':'')+(statusAlert(f)?' rgHasAlert':'')+'" data-fid="'+esc(f.id)+'"><td class="rgNum"><b>'+esc(f.number||'—')+'</b>'+subHtml(x)+'</td><td class="rgDate">'+esc(frDate(f.date))+'</td>'
        +'<td><button type="button" class="rgCli" data-rg="client" data-cid="'+esc(x.cid)+'">'+esc(x.name)+'</button></td><td>'+esc(TYPES[String(f.type||'').toUpperCase()]||f.type||'—')+'</td>'
        +'<td class="n"><b>'+amt(a)+'</b></td><td class="n">'+amt(p)+'</td><td class="n rgSolde'+(s>0.0005?' due':' zero')+'">'+amt(s)+'</td>'
        +'<td class="n">'+benefHtml(x.pr)+'</td><td class="n">'+tauxHtml(x.pr)+'</td><td>'+statusHtml(f)+'</td><td class="c">'+actionsHtml(x)+'</td></tr>';}).join('');
    var foot='<tr><th colspan="4" scope="row">TOTAL ('+T.n+' facture'+(T.n>1?'s':'')+(rest>0?', toutes incluses':'')+')</th><td class="n"><b>'+amt(T.ht)+'</b></td><td class="n"><b>'+amt(T.paid)+'</b></td><td class="n rgSolde'+(T.solde>0.0005?' due':' zero')+'"><b>'+amt(T.solde)+'</b></td><td class="n">'+(T.ok?'<span class="rgBen'+(T.marge<0?' neg':' pos')+'">'+eur(T.marge)+'</span>':'<span class="rgBen na">Non calculable</span>')+'</td><td class="n">'+(T.ok?pct(T.ca?T.marge/T.ca*100:null):'—')+'</td><td colspan="2"><small>'+T.ok+' complète'+(T.ok>1?'s':'')+' · '+T.inc+' incomplète'+(T.inc>1?'s':'')+' · '+T.na+' sans lignes</small></td></tr>';
    html='<div class="rgTableWrap" role="region" aria-label="Registre des factures" tabindex="0"><table class="rgTable"><thead>'+head+'</thead><tbody>'+body+'</tbody><tfoot>'+foot+'</tfoot></table></div>'
      +'<p class="rgLegend">Bénéfice et taux calculés sur les factures à marge complète · « Incomplète » : au moins une ligne sans prix d\'achat · Données internes, jamais sur les documents client.</p>';
  } else {
    html='<div class="rgCards">'+shown.map(function(x){var f=x.f,a=Number(f.amount||0),p=Number(f.paid||0),s=a-p;
      return '<article class="rgCard'+(s>0.0005?' due':'')+'" data-fid="'+esc(f.id)+'"><div class="rgCardHead"><div><b class="rgCardNum">'+esc(f.number||'—')+'</b><span class="rgCardDate">'+esc(frDate(f.date))+'</span></div>'+statusHtml(f)+'</div>'
        +'<button type="button" class="rgCli" data-rg="client" data-cid="'+esc(x.cid)+'">'+esc(x.name)+'</button><div class="rgCardType">'+esc(TYPES[String(f.type||'').toUpperCase()]||f.type||'—')+subHtml(x).replace('<small class="rgSub">',' · <small class="rgSub">')+'</div>'
        +'<div class="rgCardKv"><div><span>Montant HT</span><b>'+eur(a)+'</b></div><div><span>Payé</span><b>'+eur(p)+'</b></div><div class="rgSolde'+(s>0.0005?' due':' zero')+'"><span>Solde restant</span><b>'+eur(s)+'</b></div>'
        +'<div><span>Bénéfice</span>'+benefHtml(x.pr)+'</div><div><span>Taux</span>'+tauxHtml(x.pr)+'</div></div>'
        +actionsHtml(x)+'</article>';}).join('')+'</div>';
  }
  host.innerHTML=sum+html+more;
}
host.addEventListener('click',function(e){
  var b=e.target.closest('[data-rg]'); if(!b) return;
  var k=b.getAttribute('data-rg'), cid=b.getAttribute('data-cid'), fid=b.getAttribute('data-fid');
  if(k==='edit'&&typeof window.editBillingInvoice==='function') window.editBillingInvoice(cid,fid);
  else if(k==='del'&&typeof window.mgtDeleteInvoice==='function') window.mgtDeleteInvoice(cid,fid);
  else if(k==='apercu'&&window.MGT_FACTURE_APERCU) window.MGT_FACTURE_APERCU.open(cid,fid); /* V4.7.1_A11 */
  else if(k==='client'&&typeof window.openBillingClient==='function') window.openBillingClient(cid);
  else if(k==='more'){limit+=STEP;render();}
  else if(k==='all'){limit=Infinity;render();}
});

/* ---------- Q5 : trace des suppressions dans l'historique du CRM ---------- */
async function trace(cid,inv,mode){
  try{
    var c=cl().find(function(x){return String(x[fields.id])===String(cid);});
    var info={facture:inv.number||'',id:inv.id||'',client:c?String(c[fields.name]||''):'',clientId:String(cid),montant:Number(inv.amount||0),paye:Number(inv.paid||0),date:inv.date||'',type:inv.type||'',statut:inv.status||'',lignes:(inv.lignes||[]).length,offre:inv.offreOrigine&&inv.offreOrigine.offerId||'',supprimePar:who(),supprimeLe:new Date().toISOString(),mode:mode};
    if(typeof dmh!=='undefined'&&dmh.create){
      var h=await dmh.create({id:'HFDEL'+Date.now()+__mgtAlea().toString(36).slice(2,6),entity_type:'CLIENT',entity_id:String(cid),event_type:'NOTE',subject:'Suppression de la facture '+(inv.number||''),description:JSON.stringify(info),source:'billing-delete'});
      if(h&&dmh.queueEvent) await dmh.queueEvent('CREATE',h.id,{source:'billing-delete',client_id:String(cid)});
    }
    if(typeof dbSet==='function') await dbSet('sync_logs',null,{timestamp:info.supprimeLe,level:'warn',message:'Facture supprimée : '+info.facture,details:JSON.stringify(info),category:'billing',device_id:(typeof DEVICE_ID!=='undefined'?DEVICE_ID:'')});
  }catch(e){console.warn('[REGISTRE V4.6.8K] trace suppression',e);}
}
var baseDel=window.mgtDeleteInvoice;
if(typeof baseDel==='function'){
  window.mgtDeleteInvoice=async function(cid,fid,silent){
    var fresh=null; try{fresh=await dbGet('crm_clients',String(cid));}catch(e){globalThis.__mgtC&&globalThis.__mgtC(164,e)}
    var inv=fresh&&(fresh.Factures||[]).find(function(x){return String(x.id)===String(fid);});
    var ok=await baseDel.apply(this,arguments);
    if(ok&&inv) await trace(cid,inv,'unitaire');
    return ok;
  };
}
var baseClean=window.mgtCleanAutoInvoices;
if(typeof baseClean==='function'){
  window.mgtCleanAutoInvoices=async function(){
    var snap={}; cl().forEach(function(c){snap[String(c[fields.id])]=(c.Factures||[]).slice();});
    var r=await baseClean.apply(this,arguments);
    try{ for(var cid in snap){ var fresh=await dbGet('crm_clients',cid); var ids=new Set(((fresh&&fresh.Factures)||[]).map(function(f){return String(f.id);})); for(var i=0;i<snap[cid].length;i++){ var f=snap[cid][i]; if(!ids.has(String(f.id))) await trace(cid,f,'nettoyage import 2026'); } } }catch(e){globalThis.__mgtC&&globalThis.__mgtC(165,e)}
    return r;
  };
}

/* ---------- Q4 : numero deja utilise -> avertissement + confirmation ---------- */
var form=$('billingForm');
if(form){
  window.addEventListener('submit',function(e){
    if(e.target!==form) return;
    var num=nrm(($('billNumber')||{}).value), fid=form.dataset.invoice||'';
    if(!num) return;
    var dup=null; cl().some(function(c){return (c.Factures||[]).some(function(f){if(nrm(f.number)===num&&String(f.id)!==String(fid)){dup={c:c,f:f};return true;}return false;});});
    if(!dup) return;
    if(form.dataset.mgtA7Num===num){delete form.dataset.mgtA7Num;return;} /* V4.7.1_A7 : déjà confirmé dans la fenêtre du CRM */
    e.preventDefault(); e.stopImmediatePropagation();
    MGT_DLG.confirmer('Le numéro de facture « '+$('billNumber').value.trim()+' » est déjà utilisé :\n'+String(dup.c[fields.name]||'')+' — '+frDate(dup.f.date)+' — '+amt(dup.f.amount)+' €.\n\nEnregistrer quand même avec ce numéro ?').then(function(ok){
      if(!ok){ try{$('billNumber').focus();}catch(_){globalThis.__mgtC&&globalThis.__mgtC(166,_)} return; }
      form.dataset.mgtA7Num=num; setTimeout(function(){ if(form.requestSubmit) form.requestSubmit(); else form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})); },0); /* relancé après la fin de l'envoi en cours (sinon ignoré par le navigateur) */
    });
  },true);
}

/* ---------- rendus : un seul par action ---------- */
var pending=null;
var dirty=true;
function visible(){return !view.hidden&&!!view.offsetParent;}
/* le registre n'est calcule que lorsqu'il est affiche ; sinon il est marque « a recalculer » */
function schedule(){dirty=true;if(pending)return;pending=setTimeout(function(){pending=null;if(!visible())return;dirty=false;try{render();}catch(e){console.error('[REGISTRE V4.6.8K]',e);}},0);}
new MutationObserver(function(){if(visible()&&dirty)schedule();}).observe(view,{attributes:true,attributeFilter:['hidden']});
var bm=document.getElementById('billingModule'); if(bm) new MutationObserver(function(){if(visible()&&dirty)schedule();}).observe(bm,{attributes:true,attributeFilter:['hidden']});
if(window.MGT_FACTURATION){MGT_FACTURATION.apres.push(function(){schedule();});} /* V4.7.1_A9 : traitement n° 5 de « apres », inscrit au lieu d'une enveloppe */
var rows=$('billingRows'); if(rows) new MutationObserver(schedule).observe(rows,{childList:true});
['billingSearch','billingYear','billingClient'].forEach(function(id){var e=$(id);if(e)e.addEventListener(id==='billingSearch'?'input':'change',schedule);});
if(MQ&&MQ.addEventListener) MQ.addEventListener('change',schedule); else if(MQ&&MQ.addListener) MQ.addListener(schedule);
document.addEventListener('mgt-crm-user-ready',schedule);
schedule();

window.MGT_REGISTER={version:'V4.6.8K',compute:compute,render:render,statusAlert:statusAlert};
})();
