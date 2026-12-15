/* GTM : pas de file de synchronisation séparée (tout passe par Firebase via dm.updateClient).
   Les blocs repris de l'associé appelaient SyncManager.queueEvent (nom déjà pris par le navigateur) : remplacé par mgtFileSync. */
window.mgtFileSync=function(){return Promise.resolve();};

/* =====================================================================
   MGT CRM V4.6.8C — LIGNES D'ARTICLES (composant commun Facturation / Offres)
   - Recherche dans le Listing centralise (dm.listingSearch) et ajout d'une ligne.
   - Chaque ligne FIGE les prix au moment de l'ajout (instantane dm.listingSnapshot) :
     un changement ulterieur du Listing ne recalcule jamais la ligne.
   - Prix HT, devise EUR.
   - Formules :
       prix net     = prix de vente x (1 - remise %)
       total ligne  = quantite x prix net
       cout d'achat = quantite x prix d'achat
       marge unit.  = prix net - prix d'achat
       marge totale = total ligne - cout d'achat
   - Prix d'achat et marges = INTERNES : jamais dans les documents client.
   ===================================================================== */
(function(){
'use strict';
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(m){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m];});}
function num(v){if(v===''||v==null)return null;var n=typeof v==='number'?v:Number(String(v).replace(/\s/g,'').replace(',','.'));return Number.isFinite(n)?n:null;}
function r2(n){return n==null?null:Math.round((n+Number.EPSILON)*100)/100;}
function money(n){if(n==null||!Number.isFinite(Number(n)))return '—';return Number(n).toLocaleString('fr-FR',{minimumFractionDigits:2,maximumFractionDigits:2})+' €';}
function frDate(d){var s=String(d||'');return /^\d{4}-\d{2}-\d{2}/.test(s)?s.slice(8,10)+'/'+s.slice(5,7)+'/'+s.slice(0,4):s;}
function who(){try{return (typeof syncUser==='function'&&syncUser())||'';}catch(e){return '';}}
function lid(){return 'L'+Date.now().toString(36)+__mgtAlea().toString(36).slice(2,6);}

/* ---------- calculs ---------- */
/* V4.6.9S : article de service = hors calcul de marge (compte dans le total HT, pas dans le cout ni la marge) */
function isService(l){return !!l&&(l.service===true||/^SERVICES?$/i.test(String(l.categorie||'').trim())||/^(SERV|SRVC)[_-]/i.test(String(l.reference||'').trim()));}
function calcLine(l){
  var q=num(l.quantite)||0, pv=num(l.prixVente)||0, rem=num(l.remise)||0, pa=num(l.prixAchat);
  var net=pv*(1-rem/100), total=q*net;
  var svc=isService(l), cout=(pa==null||svc)?null:q*pa;
  return {prixNet:r2(net),total:r2(total),cout:cout==null?null:r2(cout),margeUnit:(pa==null||svc)?null:r2(net-pa),margeTotale:cout==null?null:r2(total-cout),service:svc};
}
function calcTotals(lines){
  var t={totalHT:0,remiseTotale:0,cout:0,marge:0,sansPrixAchat:0,nb:(lines||[]).length,services:0,totalServices:0};
  (lines||[]).forEach(function(l){
    var c=calcLine(l), q=num(l.quantite)||0, pv=num(l.prixVente)||0;
    t.totalHT+=c.total; t.remiseTotale+=q*pv-c.total;
    if(c.service){t.services++; t.totalServices+=c.total;} /* V4.6.9S : service hors marge */
    else if(c.cout==null) t.sansPrixAchat++; else {t.cout+=c.cout; t.marge+=c.margeTotale;}
  });
  t.totalHT=r2(t.totalHT); t.remiseTotale=r2(t.remiseTotale); t.cout=r2(t.cout); t.marge=r2(t.marge); t.totalServices=r2(t.totalServices);
  t.caMarge=r2(t.totalHT-t.totalServices); /* CA HT soumis a la marge (hors services) */
  t.tauxMarge=t.caMarge>0&&t.sansPrixAchat<t.nb-t.services?r2(t.marge/(t.caMarge)*100):null; /* taux de marque = marge / CA HT hors services */
  return t;
}
function validateLines(lines){
  var e=[];
  (lines||[]).forEach(function(l,i){
    var n='Ligne '+(i+1)+(l.reference?' ('+l.reference+')':'');
    var q=num(l.quantite), pv=num(l.prixVente), rem=num(l.remise), pa=num(l.prixAchat);
    if(!String(l.designation||'').trim()) e.push(n+' : désignation obligatoire');
    if(q==null||q<=0) e.push(n+' : quantité invalide');
    if(pv==null||pv<0) e.push(n+' : prix de vente invalide');
    if(l.remise!==''&&l.remise!=null&&(rem==null||rem<0||rem>100)) e.push(n+' : remise invalide (0 à 100 %)');
    if(l.prixAchat!==''&&l.prixAchat!=null&&(pa==null||pa<0)) e.push(n+' : prix d\'achat invalide');
  });
  return e;
}
/* ligne propre et figee pour l'enregistrement */
function normalizeLine(l){
  var o={id:l.id||lid(),source:l.source||'MANUEL',articleId:l.articleId||null,reference:String(l.reference||'').trim(),designation:String(l.designation||'').trim(),
    marque:l.marque||'',quantite:num(l.quantite),prixVente:num(l.prixVente),remise:num(l.remise)||0,prixAchat:num(l.prixAchat),
    prixVenteCatalogue:l.prixVenteCatalogue==null?null:num(l.prixVenteCatalogue),prixAchatCatalogue:l.prixAchatCatalogue==null?null:num(l.prixAchatCatalogue),
    prixHistoriqueId:l.prixHistoriqueId||null,figeLe:l.figeLe||new Date().toISOString(),ajoutePar:l.ajoutePar||who(),devise:'EUR'};
  if(l.origine) o.origine=l.origine;
  if(l.categorie) o.categorie=String(l.categorie); if(isService(l)) o.service=true; if(l.forfait===true) o.forfait=true; if(l.machineId) o.machineId=String(l.machineId); /* V4.6.9S */
  var pn=Number(l.pos); if(Number.isInteger(pn)&&pn>=1) o.pos=pn; /* V4.6.9V1 : POS de l'offre machine */
  var c=calcLine(o); o.total=c.total; o.cout=c.cout; o.margeUnit=c.margeUnit; o.margeTotale=c.margeTotale;
  return o;
}

/* ---------- document client (SANS prix d'achat ni marge) ---------- */
function clientDocumentHtml(doc){
  /* doc = {titre, numero, date, client, lignes, notes, validite} ; seules les donnees commerciales sont lues */
  var lines=(doc.lignes||[]).map(function(l){var c=calcLine(l);return {reference:l.reference,designation:l.designation,quantite:num(l.quantite),prixVente:num(l.prixVente),remise:num(l.remise)||0,total:c.total};});
  var tot=lines.reduce(function(s,l){return s+l.total;},0), hasRem=lines.some(function(l){return l.remise>0;});
  var rows=lines.map(function(l){return '<tr><td>'+esc(l.reference)+'</td><td>'+esc(l.designation)+'</td><td class="n">'+esc(l.quantite)+'</td><td class="n">'+money(l.prixVente)+'</td>'+(hasRem?'<td class="n">'+(l.remise?esc(l.remise.toLocaleString('fr-FR'))+' %':'—')+'</td>':'')+'<td class="n">'+money(l.total)+'</td></tr>';}).join('');
  return '<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>'+esc(doc.titre+' '+(doc.numero||''))+'</title><style>body{font:14px/1.45 "Segoe UI",Arial,sans-serif;color:#111;margin:32px}h1{font-size:22px;margin:0 0 4px}.meta{color:#333;margin:0 0 18px}table{width:100%;border-collapse:collapse;margin-top:12px}th,td{border:1px solid #bbb;padding:7px 9px;text-align:left;vertical-align:top}th{background:#eee}.n{text-align:right;white-space:nowrap}.tot td{font-weight:700;background:#f5f5f5}.small{color:#555;font-size:12px;margin-top:18px}@media print{body{margin:12mm}}</style></head><body>'
    +'<h1>MGT SARL — '+esc(doc.titre)+' '+esc(doc.numero||'')+'</h1><p class="meta">Date : '+esc(frDate(doc.date))+'<br>Client : '+esc(doc.client||'')+(doc.validite?'<br>Validité : '+esc(doc.validite):'')+'</p>'
    +'<table><thead><tr><th>Référence</th><th>Désignation</th><th class="n">Quantité</th><th class="n">Prix unitaire HT</th>'+(hasRem?'<th class="n">Remise</th>':'')+'<th class="n">Total HT</th></tr></thead><tbody>'+rows+'</tbody>'
    +'<tfoot><tr class="tot"><td colspan="'+(hasRem?5:4)+'">Total HT</td><td class="n">'+money(r2(tot))+'</td></tr></tfoot></table>'
    +(doc.notes?'<p>'+esc(doc.notes)+'</p>':'')+'<p class="small">Montants exprimés en euros hors taxes.</p></body></html>';
}
function openClientDocument(doc){
  var html=clientDocumentHtml(doc), w=window.open('','_blank');
  if(!w){MGT_DLG.informer('Fenêtre bloquée par le navigateur : autorisez les fenêtres pour imprimer.');return null;}
  w.document.open(); w.document.write(html); w.document.close(); try{w.focus();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(145,e)}
  return w;
}

/* ---------- composant d'edition ---------- */
var IC_SEARCH='<svg class="lnI" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>';
var IC_PLUS='<svg class="lnI" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/><path d="M12 5v14"/></svg>';
var IC_TRASH='<svg class="lnI" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>';
var IC_LOCK='<svg class="lnI" viewBox="0 0 24 24" aria-hidden="true"><rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>';

function createEditor(host,opts){
  opts=opts||{};
  var P=opts.prefix||'ln', lines=[], readOnly=false, searchTimer=null, lastQ='';
  host.classList.add('lnEditor');
  host.innerHTML='<div class="lnHead"><div><strong>Articles</strong> <span class="lnSmall">Prix HT en EUR — recherche dans le Listing centralisé</span></div>'
    +'<div class="lnHeadBtns"><button type="button" class="lnBtn primary" data-ln="focus">'+IC_PLUS+'Ajouter un article</button><button type="button" class="lnBtn" data-ln="free">'+IC_PLUS+'Ligne libre</button></div></div>'
    +'<div class="lnSearch"><label class="lnSr" for="'+P+'Search">Rechercher un article</label>'+IC_SEARCH+'<input type="search" id="'+P+'Search" autocomplete="off" placeholder="Référence ou désignation (ex. B-75-631, ENCODER)…" aria-controls="'+P+'Results"/></div>'
    +'<div class="lnResults" id="'+P+'Results" role="listbox" hidden></div>'
    +'<div class="lnTableWrap"><table class="lnTable"><thead><tr><th>Référence</th><th>Désignation</th><th class="n">Qté</th><th class="n">Prix vente HT</th><th class="n">Remise %</th><th class="n">Total HT</th><th class="n lnInt">'+IC_LOCK+'Prix achat</th><th class="n lnInt">Marge unit.</th><th class="n lnInt">Marge totale</th><th></th></tr></thead><tbody></tbody></table></div>'
    +'<div class="lnEmpty">Aucune ligne d\'article. Le montant global reste saisi à la main.</div>'
    +'<div class="lnTotals" aria-live="polite"></div>'
    +'<p class="lnSmall lnIntNote">'+IC_LOCK+' Prix d\'achat et marges : informations internes. Elles ne figurent jamais sur le document destiné au client.</p>';
  var tbody=host.querySelector('tbody'), res=host.querySelector('.lnResults'), search=host.querySelector('#'+P+'Search');

  function fire(){ if(typeof opts.onChange==='function') opts.onChange(lines.slice(),calcTotals(lines)); }
  function cellsHtml(l){
    var c=calcLine(l);
    return '<td class="n" data-l="Total HT" data-c="total">'+money(c.total)+'</td>'
      +'<td class="n lnInt" data-l="Prix achat (interne)">'+(isService(l)?'<span class="lnSvc" data-c="pa">Service<br>hors marge</span>':l.source==='LISTING'&&l.prixAchatCatalogue!=null?'<span data-c="pa">'+money(num(l.prixAchat))+'</span>':'<input class="lnIn" data-f="prixAchat" inputmode="decimal" value="'+esc(l.prixAchat==null?'':l.prixAchat)+'" aria-label="Prix d\'achat" placeholder="à saisir"/>')+'</td>'
      +'<td class="n lnInt" data-l="Marge unit." data-c="mu">'+(c.service?'<span class="lnSmall">—</span>':c.margeUnit==null?'<span class="lnWarn">PA inconnu</span>':money(c.margeUnit))+'</td>'
      +'<td class="n lnInt" data-l="Marge totale" data-c="mt">'+(c.margeTotale==null?'—':'<b class="'+(c.margeTotale<0?'lnNeg':'')+'">'+money(c.margeTotale)+'</b>')+'</td>';
  }
  function rowHtml(l,i){
    var free=l.source!=='LISTING', dis=readOnly?' disabled':'';
    return '<tr data-i="'+i+'">'
      +'<td data-l="Référence">'+(free?'<input class="lnIn" data-f="reference" value="'+esc(l.reference)+'" aria-label="Référence"'+dis+'/>':'<span class="lnRef">'+esc(l.reference)+'</span><div class="lnSmall">'+esc(l.marque||'')+' · prix figés le '+esc(new Date(l.figeLe).toLocaleDateString('fr-FR'))+'</div>')+'</td>'
      +'<td data-l="Désignation">'+(free?'<input class="lnIn lnWide" data-f="designation" value="'+esc(l.designation)+'" aria-label="Désignation"'+dis+'/>':esc(l.designation))+'</td>'
      +'<td class="n" data-l="Quantité"><input class="lnIn lnNum" data-f="quantite" inputmode="decimal" value="'+esc(l.quantite)+'" aria-label="Quantité"'+dis+'/></td>'
      +'<td class="n" data-l="Prix vente HT"><input class="lnIn lnNum" data-f="prixVente" inputmode="decimal" value="'+esc(l.prixVente)+'" aria-label="Prix de vente HT"'+dis+'/>'+(l.prixVenteCatalogue!=null&&num(l.prixVente)!==num(l.prixVenteCatalogue)?'<div class="lnSmall">Prix standard : '+money(l.prixVenteCatalogue)+'</div>':'')+'</td>'
      +'<td class="n" data-l="Remise %"><input class="lnIn lnNum" data-f="remise" inputmode="decimal" value="'+esc(l.remise||0)+'" aria-label="Remise en %"'+dis+'/></td>'
      +cellsHtml(l)
      +'<td data-l="">'+(readOnly?'':'<button type="button" class="lnIcon" data-ln="del" data-i="'+i+'" aria-label="Retirer la ligne '+(i+1)+'" title="Retirer la ligne">'+IC_TRASH+'</button>')+'</td></tr>';
  }
  function renderTotals(){
    var t=calcTotals(lines), box=host.querySelector('.lnTotals');
    host.querySelector('.lnEmpty').hidden=lines.length>0; host.querySelector('.lnTableWrap').hidden=lines.length===0;
    box.hidden=lines.length===0;
    box.innerHTML='<div><span>Total HT</span><b data-t="total">'+money(t.totalHT)+'</b></div>'+(t.remiseTotale>0?'<div><span>Dont remises</span><b>'+money(t.remiseTotale)+'</b></div>':'')
      +(t.services?'<div class="lnInt"><span>Dont services (hors marge)</span><b data-t="services">'+money(t.totalServices)+'</b></div>':'')
      +'<div class="lnInt"><span>Coût d\'achat</span><b data-t="cout">'+money(t.cout)+'</b></div><div class="lnInt"><span>Marge totale</span><b data-t="marge" class="'+(t.marge<0?'lnNeg':'')+'">'+money(t.marge)+'</b></div>'
      +'<div class="lnInt"><span>Taux de marge</span><b data-t="taux">'+(t.tauxMarge==null?'—':t.tauxMarge.toLocaleString('fr-FR')+' %')+'</b></div>'
      +(t.sansPrixAchat?'<div class="lnWarnBox">'+t.sansPrixAchat+' ligne(s) sans prix d\'achat : marge incomplète.</div>':'');
  }
  function render(){ tbody.innerHTML=lines.map(rowHtml).join(''); renderTotals(); host.querySelector('.lnHeadBtns').hidden=readOnly; host.querySelector('.lnSearch').hidden=readOnly; }
  function refreshRow(i){
    var tr=tbody.querySelector('tr[data-i="'+i+'"]'); if(!tr) return; var c=calcLine(lines[i]);
    tr.querySelector('[data-c="total"]').innerHTML=money(c.total);
    tr.querySelector('[data-c="mu"]').innerHTML=c.service?'<span class="lnSmall">—</span>':c.margeUnit==null?'<span class="lnWarn">PA inconnu</span>':money(c.margeUnit);
    tr.querySelector('[data-c="mt"]').innerHTML=c.margeTotale==null?'—':'<b class="'+(c.margeTotale<0?'lnNeg':'')+'">'+money(c.margeTotale)+'</b>';
    renderTotals();
  }
  async function doSearch(q){
    lastQ=q; if(q.trim().length<2){res.hidden=true;res.innerHTML='';return;}
    var list=await dm.listingSearch(q); if(q!==lastQ) return;
    var top=list.slice(0,15);
    res.innerHTML=top.length?top.map(function(a){return '<button type="button" role="option" class="lnOpt" data-ln="pick" data-id="'+esc(a.id)+'"><span class="lnRef">'+esc(a.reference)+'</span> <span>'+esc(a.designation)+'</span><span class="lnSmall">'+esc(a.marque)+' · '+esc(a.sousFamille||'')+' · vente '+money(a.prixVente)+(isService(a)?' · service (hors marge)':a.prixAchat==null?' · <span class="lnWarn">PA inconnu</span>':'')+'</span></button>';}).join('')+(list.length>15?'<div class="lnSmall lnMore">'+(list.length-15)+' autres résultats : précisez la recherche.</div>':'')
      :'<div class="lnSmall lnMore">Aucun article trouvé dans le Listing.</div>';
    res.hidden=false;
  }
  async function pick(id){
    var s=await dm.listingSnapshot(id); if(!s) return;
    lines.push({id:lid(),source:'LISTING',articleId:s.articleId,reference:s.reference,designation:s.designation,marque:s.marque,quantite:1,
      prixVente:s.prixVente==null?0:s.prixVente,remise:0,prixAchat:s.prixAchat,prixVenteCatalogue:s.prixVente,prixAchatCatalogue:s.prixAchat,
      prixHistoriqueId:s.prixHistoriqueId,figeLe:s.figeLe,ajoutePar:who(),categorie:s.categorie||'',service:isService(s)||undefined});
    search.value=''; res.hidden=true; res.innerHTML=''; render(); fire();
    var q=tbody.querySelector('tr[data-i="'+(lines.length-1)+'"] [data-f="quantite"]'); if(q) q.focus();
  }
  host.addEventListener('click',async function(e){
    var b=e.target.closest('[data-ln]'); if(!b||!host.contains(b)) return;
    var k=b.getAttribute('data-ln');
    if(k==='focus'){search.focus();return;}
    if(k==='free'){lines.push({id:lid(),source:'MANUEL',reference:'',designation:'',quantite:1,prixVente:0,remise:0,prixAchat:null,figeLe:new Date().toISOString(),ajoutePar:who()});render();fire();var d=tbody.querySelector('tr[data-i="'+(lines.length-1)+'"] [data-f="reference"]');if(d)d.focus();return;}
    if(k==='pick'){pick(b.getAttribute('data-id'));return;}
    if(k==='del'){var i=Number(b.getAttribute('data-i')); var l=lines[i]; if(!await MGT_DLG.confirmer('Retirer la ligne '+(i+1)+(l&&l.reference?' ('+l.reference+')':'')+' ?')) return; lines.splice(i,1); render(); fire(); return;}
  });
  host.addEventListener('input',function(e){
    var t=e.target;
    if(t===search){clearTimeout(searchTimer);searchTimer=setTimeout(function(){doSearch(search.value);},200);return;}
    var f=t.getAttribute('data-f'); if(!f) return; var tr=t.closest('tr'); var i=Number(tr.getAttribute('data-i'));
    lines[i][f]=t.value; refreshRow(i); fire();
  });
  host.addEventListener('keydown',function(e){
    if(e.target===search&&e.key==='Enter'){e.preventDefault(); var first=res.querySelector('[data-ln="pick"]'); if(first&&!res.hidden) pick(first.getAttribute('data-id'));}
    if(e.target===search&&e.key==='Escape'){res.hidden=true;}
    if(e.target.classList&&e.target.classList.contains('lnIn')&&e.key==='Enter'){e.preventDefault();} /* evite l'envoi du formulaire */
  });
  render();
  return {
    setLines:function(l){lines=(l||[]).map(function(x){return Object.assign({},x);});render();fire();},
    getLines:function(){return lines.map(normalizeLine);},
    rawLines:function(){return lines.slice();},
    totals:function(){return calcTotals(lines);},
    validate:function(){return validateLines(lines);},
    setReadOnly:function(v){readOnly=!!v;render();},
    clearSearch:function(){search.value='';res.hidden=true;res.innerHTML='';}
  };
}

window.MGT_LINES={version:'V4.6.8C',revision:'V4.6.9S',isService:isService,calcLine:calcLine,calcTotals:calcTotals,validateLines:validateLines,normalizeLine:normalizeLine,createEditor:createEditor,clientDocumentHtml:clientDocumentHtml,openClientDocument:openClientDocument,money:money,r2:r2};
})();
