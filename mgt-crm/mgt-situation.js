/* =====================================================================
   MGT CRM V4.6.8J — SITUATION DE PAIEMENT CLIENTS (responsive)
   - Memes regles que le tableau d'origine (renderBilling) : memes clients (filtres annee,
     client, recherche), meme tri, memes montants mensuels (montants FACTURES du mois),
     meme surlignage des mois contenant une facture impayee.
   - Q1 : la colonne d'origine « SOLDE TOTAL » affichait le total facture : elle est
     renommee « Total facture » (meme valeur) ; ajout de « Solde restant » (facture - paye).
   - Benefice par client et par mois : factures a marge COMPLETE uniquement (MGT_LINES) ;
     « partiel » si des factures de la periode ne sont pas calculables.
   - Bandeau d'indicateurs selon les filtres : facture, encaisse, solde restant, benefice.
   - Mobile : fiches clients avec detail mensuel a la demande (pas de tableau de 14 colonnes).
   - Le tableau d'origine reste dans la page (masque) : aucune fonction historique reecrite.
   - Lecture seule : aucune donnee n'est modifiee.
   ===================================================================== */
(function(){
'use strict';
if(!window.MGT_LINES){console.error('[SITUATION V4.6.8J] MGT_LINES absent');return;}
var LN=window.MGT_LINES;
function $(id){return document.getElementById(id);}
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(m){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m];});}
function nrm(s){return String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();}
function amt(n){return Number(n||0).toLocaleString('fr-FR',{minimumFractionDigits:2,maximumFractionDigits:2});}
function eur(n){return amt(n)+' €';}
function pct(n){return n==null?'—':(Math.round(n*10)/10).toLocaleString('fr-FR')+' %';}
var MONTHS=['JANV','FÉVR','MARS','AVRIL','MAI','JUIN','JUIL.','AOÛT','SEPT','OCT.','NOV.','DÉC.'];
var MONTHS_L=['Janvier','Février','Mars','Avril','Mai','Juin','Juillet','Août','Septembre','Octobre','Novembre','Décembre'];
var view=$('billingSituationView'); if(!view){console.error('[SITUATION V4.6.8J] vue introuvable');return;}
var LS='mgt_situation_benef_mois';
function lsGet(){try{return localStorage.getItem(LS)==='1';}catch(e){return false;}}
function lsSet(v){try{localStorage.setItem(LS,v?'1':'0');}catch(e){globalThis.__mgtC&&globalThis.__mgtC(163,e)}}
var MQ=window.matchMedia?window.matchMedia('(max-width:760px)'):null;
function isMobile(){return MQ?MQ.matches:window.innerWidth<=760;}

/* ---------- conteneur ---------- */
var origWrap=$('billingMonthlyRows')&&$('billingMonthlyRows').closest('div[style*="overflow"]');
if(origWrap) origWrap.classList.add('sitOrigHidden');
var help=view.querySelector('.muted'); if(help) help.textContent='Une ligne par client ayant au moins une facture sur la période. Les mois contenant une facture impayée sont mis en évidence ; le solde restant = total facturé − montants payés.';
var host=document.createElement('div'); host.id='sitHost'; host.className='sitHost';
if(origWrap) origWrap.parentNode.insertBefore(host,origWrap); else view.appendChild(host);

/* ---------- calcul (memes regles que l'origine) ---------- */
function profit(f){var l=Array.isArray(f.lignes)?f.lignes:[];if(!l.length)return {etat:'na'};var t=LN.calcTotals(l);return t.sansPrixAchat?{etat:'inc'}:{etat:'ok',ca:t.caMarge!=null?t.caMarge:t.totalHT,marge:t.marge};}
function compute(){
  var yr=($('billingYear')||{}).value||'2026', cl=($('billingClient')||{}).value||'', q=(($('billingSearch')||{}).value||'').toLowerCase();
  var cname=function(c){return String(c[fields.name]||'Sans nom');};
  var clients=((typeof CLIENTS!=='undefined'&&CLIENTS)||[]).slice().sort(function(a,b){return cname(a).localeCompare(cname(b),'fr');})
    .filter(function(c){return (!cl||String(c[fields.id])===cl)&&(!q||cname(c).toLowerCase().indexOf(q)>=0||(c.Factures||[]).some(function(f){return [f.number,f.type,f.status].join(' ').toLowerCase().indexOf(q)>=0;}));});
  var rows=[];
  clients.forEach(function(c){
    var fs=(c.Factures||[]).filter(function(f){return yr==='all'||String(f.date||'').slice(0,4)===yr;});
    var r={c:c,id:String(c[fields.id]),name:cname(c),n:fs.length,billed:0,paid:0,months:[],benef:{ok:0,ca:0,marge:0,inc:0,na:0}};
    for(var i=0;i<12;i++) r.months.push({total:0,paid:0,unpaid:false,n:0,ok:0,marge:0,ca:0,partial:false});
    fs.forEach(function(f){
      var a=Number(f.amount||0)||0, p=Number(f.paid||0)||0, m=Number(String(f.date||'').slice(5,7)), pr=profit(f);
      r.billed+=a; r.paid+=p;
      if(pr.etat==='ok'){r.benef.ok++;r.benef.ca+=pr.ca;r.benef.marge+=pr.marge;} else if(pr.etat==='inc') r.benef.inc++; else r.benef.na++;
      if(m>=1&&m<=12){var mo=r.months[m-1]; mo.total+=a; mo.paid+=p; mo.n++;
        if(Math.max(0,a-p)>0.0005||nrm(f.status||'').indexOf('impay')>=0) mo.unpaid=true;
        if(pr.etat==='ok'){mo.ok++;mo.marge+=pr.marge;mo.ca+=pr.ca;} else mo.partial=true;}
    });
    r.solde=r.billed-r.paid; rows.push(r);
  });
  rows=rows.filter(function(r){return r.billed>0.0005;});
  rows.sort(function(a,b){return b.billed-a.billed||a.name.localeCompare(b.name,'fr');});
  var T={billed:0,paid:0,solde:0,months:[],benef:{ok:0,ca:0,marge:0,inc:0,na:0},nCli:rows.length,nSolde:0};
  for(var i=0;i<12;i++) T.months.push({total:0,ok:0,marge:0,partial:false});
  rows.forEach(function(r){T.billed+=r.billed;T.paid+=r.paid;T.solde+=r.solde;if(r.solde>0.0005)T.nSolde++;
    ['ok','ca','marge','inc','na'].forEach(function(k){T.benef[k]+=r.benef[k];});
    r.months.forEach(function(m,i){var t=T.months[i];t.total+=m.total;t.ok+=m.ok;t.marge+=m.marge;if(m.partial&&m.n)t.partial=true;});});
  return {yr:yr,rows:rows,T:T};
}

/* ---------- rendu ---------- */
function benefCell(b,cls){
  if(!b.ok) return '<span class="sitBenef none"'+(cls?' data-l="Bénéfice"':'')+'>'+(b.inc||b.na?'Non calculable':'—')+'</span>';
  return '<span class="sitBenef'+(b.marge<0?' neg':'')+'">'+eur(b.marge)+'<small>'+(b.ca?pct(b.marge/b.ca*100):'')+((b.inc||b.na)?' · partiel':'')+'</small></span>';
}
function render(){
  var d=compute(), T=d.T, showB=lsGet(), yl=d.yr==='all'?'toutes années':d.yr;
  var kp=function(c,l,v,s){return '<div class="sitKpi '+c+'"><span>'+l+'</span><b>'+v+'</b>'+(s?'<small>'+s+'</small>':'')+'</div>';};
  var kpis='<div class="sitKpis" aria-label="Indicateurs de la situation ('+esc(yl)+')">'
    +kp('','Total facturé',eur(T.billed),T.nCli+' client'+(T.nCli>1?'s':''))
    +kp('','Total encaissé',eur(T.paid),T.billed?pct(T.paid/T.billed*100)+' du facturé':'')
    +kp(T.solde>0.0005?'due':'','Solde restant',eur(T.solde),T.nSolde+' client'+(T.nSolde>1?'s':'')+' avec un solde')
    +kp('benef'+(T.benef.ok?'':' empty'),'Bénéfice calculable',T.benef.ok?eur(T.benef.marge):'Non calculable',(T.benef.ok?pct(T.benef.ca?T.benef.marge/T.benef.ca*100:null)+' · ':'')+T.benef.ok+' complète'+(T.benef.ok>1?'s':'')+' · '+(T.benef.inc+T.benef.na)+' non calculable'+((T.benef.inc+T.benef.na)>1?'s':''))
    +'</div>';
  var tools='<div class="sitTools"><span class="sitNote">Montants en euros · '+esc(yl)+'</span><label class="sitToggle"><input type="checkbox" id="sitBenefToggle"'+(showB?' checked':'')+'/> Bénéfice par mois</label></div>';
  if(!d.rows.length){ host.innerHTML=kpis+tools+'<div class="sitEmpty">Aucun client facturé pour cette sélection.</div>'; bind(); return; }
  var mobile=isMobile(), table='', cards='';
  if(!mobile){
  /* tableau (PC / tablette) */
  var head='<tr><th class="sitCli" scope="col">Client</th>'+MONTHS.map(function(m){return '<th class="n" scope="col">'+m+'</th>';}).join('')+'<th class="n sitTot" scope="col">Total facturé</th><th class="n sitSolde" scope="col">Solde restant</th><th class="n sitBen" scope="col">Bénéfice</th></tr>';
  var body=d.rows.map(function(r){
    return '<tr><th class="sitCli" scope="row"><button type="button" class="sitCliBtn" data-sit-client="'+esc(r.id)+'">'+esc(r.name)+'</button><small>'+r.n+' facture'+(r.n>1?'s':'')+'</small></th>'
      +r.months.map(function(m,i){
        if(!m.total) return '<td class="n sitEmptyCell">—</td>';
        return '<td class="n'+(m.unpaid?' has-unpaid':'')+'" title="'+esc(MONTHS_L[i]+' : '+eur(m.total)+(m.unpaid?' — facture impayée':''))+'"><span class="sitAmt">'+amt(m.total)+'</span>'
          +(showB?'<span class="sitMB'+(m.ok?(m.marge<0?' neg':''):' none')+'">'+(m.ok?amt(m.marge)+(m.partial?'*':''):'n.c.')+'</span>':'')+'</td>';
      }).join('')
      +'<td class="n sitTot"><b>'+amt(r.billed)+'</b></td>'
      +'<td class="n sitSolde'+(r.solde>0.0005?' due':' zero')+'"><b>'+amt(r.solde)+'</b></td>'
      +'<td class="n sitBen">'+benefCell(r.benef)+'</td></tr>';
  }).join('');
  var foot='<tr class="sitFootTot"><th class="sitCli" scope="row">TOTAL MOIS</th>'+T.months.map(function(m){return '<td class="n">'+(m.total?amt(m.total):'—')+'</td>';}).join('')
    +'<td class="n sitTot"><b>'+amt(T.billed)+'</b></td><td class="n sitSolde'+(T.solde>0.0005?' due':' zero')+'"><b>'+amt(T.solde)+'</b></td><td class="n sitBen">'+benefCell(T.benef)+'</td></tr>'
    +'<tr class="sitFootBen"><th class="sitCli" scope="row">BÉNÉFICE MOIS<small>factures complètes</small></th>'+T.months.map(function(m){return '<td class="n">'+(m.ok?'<span class="'+(m.marge<0?'neg':'pos')+'">'+amt(m.marge)+(m.partial?'*':'')+'</span>':(m.total?'<span class="nc">n.c.</span>':'—'))+'</td>';}).join('')+'<td class="n" colspan="3"></td></tr>';
  table='<div class="sitTableWrap" role="region" aria-label="Situation de paiement par client et par mois" tabindex="0"><table class="sitTable"><thead>'+head+'</thead><tbody>'+body+'</tbody><tfoot>'+foot+'</tfoot></table></div>'
    +'<p class="sitLegend"><span class="sitLegUnpaid"></span> mois avec facture impayée · <b>Solde restant</b> = facturé − payé · * bénéfice partiel (des factures du mois ne sont pas calculables) · n.c. = non calculable</p>';
  } else {
  /* fiches (mobile) */
  cards='<div class="sitCards">'+d.rows.map(function(r){
    var mlist=r.months.map(function(m,i){if(!m.total) return ''; return '<li class="'+(m.unpaid?'has-unpaid':'')+'"><span>'+MONTHS_L[i]+(m.unpaid?' <em>impayée</em>':'')+'</span><b>'+eur(m.total)+'</b>'+(m.ok?'<small class="'+(m.marge<0?'neg':'pos')+'">bénéfice '+eur(m.marge)+(m.partial?' (partiel)':'')+'</small>':'<small class="nc">bénéfice non calculable</small>')+'</li>';}).join('');
    return '<article class="sitCard'+(r.solde>0.0005?' due':'')+'"><div class="sitCardHead"><button type="button" class="sitCliBtn" data-sit-client="'+esc(r.id)+'">'+esc(r.name)+'</button><small>'+r.n+' facture'+(r.n>1?'s':'')+'</small></div>'
      +'<div class="sitCardKv"><div><span>Total facturé</span><b>'+eur(r.billed)+'</b></div><div class="sitSolde'+(r.solde>0.0005?' due':' zero')+'"><span>Solde restant</span><b>'+eur(r.solde)+'</b></div><div class="sitCardBen"><span>Bénéfice</span>'+benefCell(r.benef)+'</div></div>'
      +'<details><summary>Détail mensuel</summary><ul class="sitMonths">'+mlist+'</ul></details></article>';
  }).join('')
    +'<article class="sitCard sitCardTotal"><div class="sitCardHead"><strong>Total ('+d.rows.length+' client'+(d.rows.length>1?'s':'')+')</strong></div><div class="sitCardKv"><div><span>Total facturé</span><b>'+eur(T.billed)+'</b></div><div class="sitSolde'+(T.solde>0.0005?' due':' zero')+'"><span>Solde restant</span><b>'+eur(T.solde)+'</b></div><div class="sitCardBen"><span>Bénéfice</span>'+benefCell(T.benef)+'</div></div>'
    +'<details><summary>Total par mois</summary><ul class="sitMonths">'+T.months.map(function(m,i){if(!m.total)return '';return '<li><span>'+MONTHS_L[i]+'</span><b>'+eur(m.total)+'</b>'+(m.ok?'<small class="'+(m.marge<0?'neg':'pos')+'">bénéfice '+eur(m.marge)+(m.partial?' (partiel)':'')+'</small>':'<small class="nc">bénéfice non calculable</small>')+'</li>';}).join('')+'</ul></details></article></div>';
  }
  host.innerHTML=kpis+tools+(isMobile()?cards:table);
  bind();
}
function bind(){
  var t=$('sitBenefToggle'); if(t) t.onchange=function(){lsSet(t.checked);render();};
  host.querySelectorAll('[data-sit-client]').forEach(function(b){b.onclick=function(){if(typeof window.openBillingClient==='function')window.openBillingClient(b.getAttribute('data-sit-client'));};});
}

/* un seul rendu par action, meme si plusieurs declencheurs arrivent ensemble */
var pending=null;
function schedule(){ if(pending) return; pending=setTimeout(function(){ pending=null; try{render();}catch(e){console.error('[SITUATION V4.6.8J]',e);} },0); }
if(window.MGT_FACTURATION){MGT_FACTURATION.apres.push(function(){schedule();});} /* V4.7.1_A9 : traitement n° 4 de « apres », inscrit au lieu d'une enveloppe */
var rows=$('billingMonthlyRows'); if(rows) new MutationObserver(schedule).observe(rows,{childList:true});
['billingSearch','billingYear','billingClient'].forEach(function(id){var e=$(id); if(e) e.addEventListener(id==='billingSearch'?'input':'change',schedule);});
if(MQ&&MQ.addEventListener) MQ.addEventListener('change',schedule); else if(MQ&&MQ.addListener) MQ.addListener(schedule);
schedule();

window.MGT_SITUATION={version:'V4.6.8J',compute:compute,render:render};
})();
