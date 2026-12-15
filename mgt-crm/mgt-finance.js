/* =====================================================================
   MGT CRM V4.6.8H — DASHBOARD FINANCIER (module Facturation & Lettrage)
   - Statistiques existantes conservees : CA total, CA Machines+Pieces+Services,
     repartition par activite, evolution mensuelle (graphique empile), CA du mois.
   - Q2 : les statistiques suivent le filtre d'annee (« Toutes les annees » = cumul).
   - Q3 : repartition complete (Machines, Pieces, Services, Commissions, Formations, Autres) = 100 %.
   - Rentabilite : benefice, cout d'achat et taux de marge calcules UNIQUEMENT sur les
     factures completes (toutes les lignes ont un prix d'achat). Les factures incompletes
     et non calculables (sans lignes) sont comptees a part et ne faussent pas le taux (A5).
   - Calculs de marge : exclusivement MGT_LINES (meme composant que factures et offres).
   - Lecture seule : aucune donnee n'est modifiee.
   - Le rendu du tableau de bord d'accueil (#caClientsDashboard) reste celui d'origine.
   ===================================================================== */
(function(){
'use strict';
if(!window.MGT_LINES||typeof window.renderDashboardCA!=='function'){console.error('[DASHBOARD V4.6.8H] dependances absentes');return;}
var LN=window.MGT_LINES;
function $(id){return document.getElementById(id);}
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(m){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m];});}
function eur(n,dec){var d=dec==null?2:dec;return Number(n||0).toLocaleString('fr-FR',{minimumFractionDigits:d,maximumFractionDigits:d})+' €';}
function pct(n){return n==null?'—':(Math.round(n*10)/10).toLocaleString('fr-FR')+' %';}
function lu(p){return '<svg class="fdI" viewBox="0 0 24 24" aria-hidden="true" focusable="false">'+p+'</svg>';}
var IC={
  ca:lu('<polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/>'),
  receipt:lu('<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8"/><path d="M12 17.5v-11"/>'),
  benef:lu('<path d="M19 5c-1.5 0-2.8 1.4-3 2-3.5-1.5-11-.3-11 5 0 1.8 0 3 2 4.5V20h4v-2h3v2h4v-4c1-.5 1.7-1 2-2h2v-4h-2c0-1-.5-1.5-1-2V5z"/><path d="M2 9v1c0 1.1.9 2 2 2h1"/><path d="M16 11h.01"/>'),
  cout:lu('<circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/>'),
  taux:lu('<line x1="19" x2="5" y1="5" y2="19"/><circle cx="6.5" cy="6.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/>'),
  ok:lu('<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>'),
  warn:lu('<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>'),
  na:lu('<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>'),
  bars:lu('<path d="M3 3v16a2 2 0 0 0 2 2h16"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/>'),
  pie:lu('<path d="M21 12c.552 0 1.005-.449.95-.998a10 10 0 0 0-8.953-8.951c-.55-.055-.998.398-.998.95v8a1 1 0 0 0 1 1z"/><path d="M21.21 15.89A10 10 0 1 1 8 2.83"/>'),
  layers:lu('<path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"/><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65"/><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"/>')
};
/* categories : ordre et libelles (Q3) */
var CATS=[
  {k:'MACHINE',label:'Machines',cls:'m'},{k:'PIECE',label:'Pièces',cls:'p'},{k:'INTERVENTION',label:'Services',cls:'s'},
  {k:'COMMISSION',label:'Commissions',cls:'c'},{k:'FORMATION',label:'Formations',cls:'f'},{k:'AUTRE',label:'Autres',cls:'a'}];
function catOf(f){var t=String(f.type||'AUTRE').trim().toUpperCase();return CATS.some(function(c){return c.k===t;})?t:'AUTRE';}
var MONTHS=['Jan','Fév','Mar','Avr','Mai','Juin','Juil','Aoû','Sep','Oct','Nov','Déc'];

/* ---------- classement d'une facture pour la rentabilite ---------- */
function profitOf(f){
  var lines=Array.isArray(f.lignes)?f.lignes:[];
  if(!lines.length) return {etat:'na',ca:Number(f.amount)||0};
  var t=LN.calcTotals(lines);
  return {etat:t.sansPrixAchat?'inc':'ok',ca:t.totalHT,cm:t.caMarge!=null?t.caMarge:t.totalHT,cout:t.cout,marge:t.marge,sans:t.sansPrixAchat}; /* cm : CA soumis a la marge (hors services, V4.6.9S) */
}
/* ---------- agregats pour une annee (ou toutes) ---------- */
function compute(year){
  var inv=[];
  ((typeof CLIENTS!=='undefined'&&CLIENTS)||[]).forEach(function(c){(Array.isArray(c.Factures)?c.Factures:[]).forEach(function(f){
    if(year==='all'||String(f.date||'').slice(0,4)===String(year)) inv.push({c:c,f:f});
  });});
  var r={year:year,n:inv.length,total:0,cats:{},months:[],ok:{n:0,ca:0,cm:0,cout:0,marge:0},inc:{n:0,ca:0,margePartielle:0},na:{n:0,ca:0}};
  CATS.forEach(function(c){r.cats[c.k]={ca:0,n:0,benef:0,caOk:0};});
  for(var i=0;i<12;i++) r.months.push({ca:0,cats:{},benef:0,caOk:0,nOk:0});
  inv.forEach(function(x){
    var f=x.f, a=Number(f.amount)||0, k=catOf(f), m=Number(String(f.date||'').slice(5,7)), pr=profitOf(f);
    r.total+=a; r.cats[k].ca+=a; r.cats[k].n++;
    var mo=(m>=1&&m<=12)?r.months[m-1]:null;
    if(mo){mo.ca+=a; mo.cats[k]=(mo.cats[k]||0)+a;}
    if(pr.etat==='ok'){r.ok.n++; r.ok.ca+=pr.ca; r.ok.cm+=pr.cm; r.ok.cout+=pr.cout; r.ok.marge+=pr.marge; r.cats[k].benef+=pr.marge; r.cats[k].caOk+=pr.cm; if(mo){mo.benef+=pr.marge; mo.caOk+=pr.cm; mo.nOk++;}}
    else if(pr.etat==='inc'){r.inc.n++; r.inc.ca+=a; r.inc.margePartielle+=pr.marge;}
    else {r.na.n++; r.na.ca+=a;}
  });
  r.taux=r.ok.cm>0?r.ok.marge/r.ok.cm*100:null;
  return r;
}

/* ---------- rendu ---------- */
function kpi(cls,icon,label,value,sub,title){return '<div class="fdKpi '+cls+'"'+(title?' title="'+esc(title)+'"':'')+'><span class="fdKpiIcon">'+icon+'</span><div class="fdKpiBody"><span class="fdKpiLabel">'+esc(label)+'</span><strong class="fdKpiValue">'+value+'</strong>'+(sub?'<small>'+sub+'</small>':'')+'</div></div>';}
function render(targetId){
  var el=$(targetId); if(!el) return;
  var year=($('billingYear')||{}).value||'2026', r=compute(year), yl=year==='all'?'toutes années':year;
  var badge=document.querySelector('#billingModule .billingAnalyticsBadge'); if(badge) badge.textContent=year==='all'?'Toutes':year;
  var head=document.querySelector('#billingModule .billingAnalyticsHead p'); if(head) head.textContent='CA facturé, rentabilité, répartition par activité et évolution mensuelle — '+yl+'.';
  var mps=r.cats.MACHINE.ca+r.cats.PIECE.ca+r.cats.INTERVENTION.ca, autres=r.total-mps;
  var noProfit=r.ok.n===0;
  /* 1) indicateurs */
  var kpis='<div class="fdKpis">'
    +kpi('ca',IC.ca,'Chiffre d\'affaires '+yl,eur(r.total),r.n+' facture'+(r.n>1?'s':''))
    +kpi('mps',IC.layers,'CA Machines + Pièces + Services',eur(mps),eur(autres)+' en commissions, formations et autres')
    +kpi('benef'+(noProfit?' empty':(r.ok.marge<0?' neg':'')),IC.benef,'Bénéfice calculable',noProfit?'Non calculable':eur(r.ok.marge),noProfit?'Aucune facture avec marge complète':'Sur '+r.ok.n+' facture'+(r.ok.n>1?'s':'')+' complète'+(r.ok.n>1?'s':''),'Somme des marges des factures dont toutes les lignes ont un prix d\'achat')
    +kpi('cout'+(noProfit?' empty':''),IC.cout,'Coût d\'achat total',noProfit?'—':eur(r.ok.cout),noProfit?'':'Factures complètes')
    +kpi('taux'+(noProfit?' empty':''),IC.taux,'Taux de marge global',noProfit?'—':pct(r.taux),noProfit?'':'Bénéfice ÷ CA HT des factures complètes (hors services)','Les factures incomplètes et sans lignes ne sont pas incluses')
    +'</div>';
  /* 2) fiabilite des marges */
  var tot=r.n||1, w=function(n){return (n/tot*100).toFixed(2)+'%';};
  var rel='<div class="caPanel fdPanel fdReliab"><div class="caPanelHead"><strong>'+IC.ok+' Fiabilité des marges</strong><span>'+r.n+' facture'+(r.n>1?'s':'')+' — '+esc(yl)+'</span></div>'
    +'<div class="fdReliabBar" role="img" aria-label="'+r.ok.n+' complètes, '+r.inc.n+' incomplètes, '+r.na.n+' sans lignes"><span class="ok" style="width:'+w(r.ok.n)+'"></span><span class="inc" style="width:'+w(r.inc.n)+'"></span><span class="na" style="width:'+w(r.na.n)+'"></span></div>'
    +'<div class="fdReliabGrid">'
    +'<div class="fdRel ok">'+IC.ok+'<div><b>'+r.ok.n+'</b> avec marge complète<small>CA '+eur(r.ok.ca)+' · bénéfice '+(noProfit?'—':eur(r.ok.marge))+'</small></div></div>'
    +'<div class="fdRel inc">'+IC.warn+'<div><b>'+r.inc.n+'</b> avec marge incomplète<small>CA '+eur(r.inc.ca)+(r.inc.n?' · marge partielle connue '+eur(r.inc.margePartielle):'')+' — non incluse dans le taux</small></div></div>'
    +'<div class="fdRel na">'+IC.na+'<div><b>'+r.na.n+'</b> sans lignes d\'articles<small>CA '+eur(r.na.ca)+' — bénéfice non calculable</small></div></div>'
    +'</div></div>';
  /* 3) repartition par activite */
  var maxCa=Math.max.apply(null,CATS.map(function(c){return r.cats[c.k].ca;}).concat([1]));
  var rep='<div class="caPanel fdPanel fdRep"><div class="caPanelHead"><strong>'+IC.pie+' Répartition par activité</strong><span>CA facturé et bénéfice — '+esc(yl)+'</span></div>'
    +CATS.map(function(c){var x=r.cats[c.k], share=r.total?x.ca/r.total*100:0;
      return '<div class="fdRepRow"><div class="fdRepLabel"><i class="fdSw '+c.cls+'"></i>'+esc(c.label)+'<small>'+x.n+' fact.</small></div>'
        +'<div class="fdRepBar"><span class="'+c.cls+'" style="width:'+(x.ca/maxCa*100).toFixed(1)+'%"></span></div>'
        +'<div class="fdRepVal"><b>'+eur(x.ca,0)+'</b><small>'+pct(share)+' du CA</small></div>'
        +'<div class="fdRepBenef'+(x.caOk?'':' none')+(x.benef<0?' neg':'')+'">'+(x.caOk?eur(x.benef,0)+'<small>bénéfice · '+pct(x.benef/x.caOk*100)+'</small>':'—<small>bénéfice non calculable</small>')+'</div></div>';}).join('')
    +'<div class="caFoot">Total des parts : '+pct(r.total?100:0)+'. Le bénéfice par activité ne porte que sur les factures complètes.</div></div>';
  /* 4) evolution mensuelle : CA empile par activite + benefice (ligne verte) */
  var W=760,H=300,pL=62,pR=16,pT=26,pB=46,pw=W-pL-pR,ph=H-pT-pB;
  var maxV=Math.max.apply(null,r.months.map(function(m){return Math.max(m.ca,m.benef);}).concat([0]));
  var minV=Math.min.apply(null,r.months.map(function(m){return m.benef;}).concat([0]));
  var step=maxV>50000?10000:maxV>10000?5000:maxV>2000?1000:maxV>500?250:100;
  var yMax=Math.max(step,Math.ceil(maxV/step)*step), yMin=minV<0?-Math.ceil(-minV/step)*step:0, span=yMax-yMin;
  var gW=pw/12, bW=Math.min(36,gW*0.56), X=function(i){return pL+gW*i+gW/2;}, Y=function(v){return pT+ph-((v-yMin)/span)*ph;};
  var grid='',ticks=4;for(var t=0;t<=ticks;t++){var v=yMin+span*t/ticks,y=Y(v);grid+='<line x1="'+pL+'" y1="'+y.toFixed(1)+'" x2="'+(pL+pw)+'" y2="'+y.toFixed(1)+'" class="caChartGridLine'+(v===0?' fdZero':'')+'"/><text x="'+(pL-8)+'" y="'+(y+3).toFixed(1)+'" text-anchor="end" class="caChartAxis">'+esc(Math.round(v).toLocaleString('fr-FR'))+'</text>';}
  var bars=r.months.map(function(m,i){var cum=0,h='',x=X(i)-bW/2;
    CATS.forEach(function(c){var v=m.cats[c.k]||0; if(v<=0) return; var y1=Y(cum+v), y0=Y(cum); h+='<rect x="'+x.toFixed(1)+'" y="'+y1.toFixed(1)+'" width="'+bW.toFixed(1)+'" height="'+Math.max(0.6,y0-y1).toFixed(1)+'" rx="2" class="fdBar '+c.cls+'"><title>'+MONTHS[i]+' — '+c.label+' : '+eur(v)+'</title></rect>'; cum+=v;});
    if(m.ca>0) h+='<text x="'+X(i).toFixed(1)+'" y="'+Math.max(pT+9,Y(m.ca)-6).toFixed(1)+'" text-anchor="middle" class="caChartValue fdValCa">'+esc(Math.round(m.ca).toLocaleString('fr-FR'))+'</text>';
    return h;}).join('');
  var pts=r.months.map(function(m,i){return m.nOk?{i:i,v:m.benef}:null;}).filter(Boolean);
  var line=pts.length>1?'<polyline class="fdBenefLine" points="'+pts.map(function(p){return X(p.i).toFixed(1)+','+Y(p.v).toFixed(1);}).join(' ')+'"/>':'';
  var dots=pts.map(function(p){return '<circle class="fdBenefDot'+(p.v<0?' neg':'')+'" cx="'+X(p.i).toFixed(1)+'" cy="'+Y(p.v).toFixed(1)+'" r="4.5"><title>'+MONTHS[p.i]+' — bénéfice (factures complètes) : '+eur(p.v)+'</title></circle><text class="fdValBenef'+(p.v<0?' neg':'')+'" x="'+X(p.i).toFixed(1)+'" y="'+(Y(p.v)+(p.v<0?16:-9)).toFixed(1)+'" text-anchor="middle">'+esc(Math.round(p.v).toLocaleString('fr-FR'))+'</text>';}).join('');
  var labels=MONTHS.map(function(n,i){return '<text x="'+X(i).toFixed(1)+'" y="'+(H-16)+'" text-anchor="middle" class="caChartAxis">'+n+'</text>';}).join('');
  var now=new Date(), curYear=String(now.getFullYear()), cm=now.getMonth(), summary;
  if(year===curYear) summary='<strong>'+eur(r.months[cm].ca,0)+'</strong><span>CA du mois en cours</span>'+(r.months[cm].nOk?'<span class="fdSumBenef">bénéfice '+eur(r.months[cm].benef,0)+'</span>':'');
  else { var best=-1,bi=-1; r.months.forEach(function(m,i){if(m.ca>best){best=m.ca;bi=i;}}); summary=best>0?'<strong>'+eur(best,0)+'</strong><span>meilleur mois : '+MONTHS[bi]+(year==='all'?' (toutes années cumulées)':'')+'</span>':'<strong>0 €</strong><span>aucune facture</span>'; }
  var legend=CATS.map(function(c){return '<span class="fdLeg"><i class="fdSw '+c.cls+'"></i>'+esc(c.label)+'</span>';}).join('')+'<span class="fdLeg"><i class="fdSwLine"></i>Bénéfice (factures complètes)</span>';
  var table='<details class="fdMonthTable"><summary>Détail mensuel (CA et bénéfice)</summary><div class="fdTableWrap"><table><thead><tr><th>Mois</th><th class="n">CA</th><th class="n">Bénéfice</th><th class="n">Taux</th></tr></thead><tbody>'
    +r.months.map(function(m,i){return '<tr><td>'+MONTHS[i]+'</td><td class="n">'+eur(m.ca)+'</td><td class="n">'+(m.nOk?eur(m.benef):'—')+'</td><td class="n">'+(m.caOk?pct(m.benef/m.caOk*100):'—')+'</td></tr>';}).join('')
    +'</tbody><tfoot><tr><td>Total</td><td class="n">'+eur(r.total)+'</td><td class="n">'+(noProfit?'—':eur(r.ok.marge))+'</td><td class="n">'+pct(r.taux)+'</td></tr></tfoot></table></div></details>';
  var chart='<div class="caPanel caMonthlyPanel fdPanel"><div class="caPanelHead"><strong>'+IC.bars+' Évolution du CA mensuel</strong><span>CA facturé et bénéfice — '+esc(yl)+'</span></div>'
    +'<div class="caChartSummary fdSummary">'+summary+'</div><div class="fdLegend">'+legend+'</div>'
    +'<div class="caChartWrap fdChartScroll" tabindex="0" aria-label="Graphique mensuel (faites glisser horizontalement sur mobile)"><svg class="caChart fdChart" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Évolution mensuelle du chiffre d\'affaires par activité et du bénéfice, '+esc(yl)+'">'+grid+bars+line+dots+labels+'</svg></div>'
    +'<div class="fdSwipeHint" aria-hidden="true">← Faites glisser le graphique →</div>'+table+'<div class="caChartFoot">Colonnes : CA mensuel par activité (toutes catégories). Ligne verte : bénéfice des factures à marge complète du mois. Survolez ou touchez un élément pour le détail.</div></div>';
  el.innerHTML='<div class="fdWrap">'+kpis+'<div class="fdGrid">'+rel+rep+'</div>'+chart+'<div class="caFoot fdSource">Source : factures présentes dans les fiches clients ('+esc(yl)+'). Marges calculées avec le composant commun MGT_LINES à partir des prix figés dans chaque ligne. Données internes : elles ne figurent sur aucun document client.</div></div>';
  el.classList.add('fdReady');
}

/* le module d'origine appelle renderDashboardCA('billingCaDashboard') : seule cette cible change */
var baseCA=window.renderDashboardCA;
window.renderDashboardCA=function(targetId){
  if(targetId==='billingCaDashboard'){ try{ return render(targetId); }catch(e){ console.error('[DASHBOARD V4.6.8H]',e); } }
  return baseCA.apply(this,arguments);
};

/* ---------- carte des statistiques (filtres annee + client + recherche) : remplace la carte V4.6.8C (A5) ---------- */
function selectedInvoices(){
  var yr=($('billingYear')||{}).value||'2026', cl=($('billingClient')||{}).value||'', q=(($('billingSearch')||{}).value||'').toLowerCase(), out=[];
  ((typeof CLIENTS!=='undefined'&&CLIENTS)||[]).forEach(function(c){(Array.isArray(c.Factures)?c.Factures:[]).forEach(function(f){
    if((yr==='all'||String(f.date||'').slice(0,4)===yr)&&(!cl||String(c[fields.id])===cl)&&(!q||[f.number,String(c[fields.name]||''),f.type,f.status].join(' ').toLowerCase().indexOf(q)>=0)) out.push(f);});});
  return out;
}
function profitCard(){
  var stats=$('billingStats'); if(!stats) return;
  var sel=selectedInvoices(), ok={n:0,ca:0,m:0}, inc=0, na=0;
  sel.forEach(function(f){var p=profitOf(f); if(p.etat==='ok'){ok.n++;ok.ca+=p.cm;ok.m+=p.marge;} else if(p.etat==='inc') inc++; else na++;});
  var html='<small>Bénéfice (factures complètes)</small><div class="billProfitVal">'+(ok.n?eur(ok.m):'Non calculable')+'</div><small>'+(ok.n?'Taux '+pct(ok.ca?ok.m/ok.ca*100:null)+' · ':'')+ok.n+' complète'+(ok.n>1?'s':'')+' · '+inc+' incomplète'+(inc>1?'s':'')+' · '+na+' sans lignes</small>';
  var d=$('billProfitStat');
  if(!d){ d=document.createElement('div'); d.id='billProfitStat'; d.className='billProfitStat'; stats.appendChild(d); }
  if(d.innerHTML!==html) d.innerHTML=html;
  d.classList.toggle('empty',!ok.n); d.classList.toggle('neg',ok.n>0&&ok.m<0);
}
var statsEl=$('billingStats');
if(statsEl) new MutationObserver(function(){ if(!$('billProfitStat')) profitCard(); }).observe(statsEl,{childList:true});
if(window.MGT_FACTURATION){MGT_FACTURATION.apres.push(function(){try{profitCard();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(162,e)}});} /* V4.7.1_A9 : traitement n° 2 de « apres », inscrit au lieu d'une enveloppe */
['billingSearch','billingYear','billingClient'].forEach(function(id){var e=$(id); if(e) e.addEventListener(id==='billingSearch'?'input':'change',function(){setTimeout(profitCard,0);});});

window.MGT_FINANCE={version:'V4.6.8H',compute:compute,profitOf:profitOf,render:render,profitCard:profitCard,CATS:CATS};
})();
