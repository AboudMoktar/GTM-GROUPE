/* =====================================================================
   MGT CRM V4.6.9V11 — OFFRES : FENETRE « STATISTIQUES » (etape 2, maquette validee)
   - Bouton « Statistiques » dans la barre de chaque onglet (Offres Morgan / Macpi / Autres).
   - Separation par TYPE d'offre (Machines / Pieces / Services et autres) et par MARQUE :
     filtres + tableau « Repartition par type » et « Repartition par marque ».
   - Indicateurs : nombre (gagnees / perdues / en cours), taux de reussite, total HT, marge et taux
     de marge, montant pondere (en cours x probabilite), gagne.
   - Graphiques : montants par periode d'investissement (semestre ou trimestre), repartition par etat.
   - Tableau recapitulatif groupe par client (sous-totaux), classe par importance du client puis
     par % de reussite.
   - Marges : visibles seulement pour les utilisateurs autorises a exporter les offres (meme regle
     que le document interne) ; les autres voient les statistiques sans marge.
   - Lecture seule : aucune ecriture.
   V4.6.9V12 (etape 3) : icone « Aperçu » (œil) a cote des exports PDF / Word / Excel / Imprimer ;
     contenu au choix « avec marges (document interne) » (droit d'export requis) ou « sans marges » ;
     Excel : feuille « Synthèse » (indicateurs, repartitions, periodes) + feuille « Offres » (une ligne par
     offre, valeurs numeriques, filtre automatique). Memes filtres que la fenetre.
   ===================================================================== */
(function(){
'use strict';
var VERSION='V4.6.9V12';
var E=window.MGT_OFFRES_EVAL;if(!E){console.error('[STATS OFFRES] module evaluation absent');return;}
function $(id){return document.getElementById(id);}
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(m){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m];});}
function F(k){try{return fields[k];}catch(e){return k;}}
function nrm(s){return String(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').trim();}
function num(v){if(v===''||v==null)return null;var n=typeof v==='number'?v:Number(String(v).replace(/[\s  €%]/g,'').replace(',','.'));return Number.isFinite(n)?n:null;}
function r2(n){return Math.round(n*100)/100;}
function eur(n){return n==null?'—':Math.round(n).toLocaleString('fr-FR').replace(/[  ]/g,' ')+' €';}
function pc(n){return n==null?'—':String(Math.round(n*10)/10).replace('.',',')+' %';}
function kfmt(n){return n>=1e6?String(Math.round(n/1e5)/10).replace('.',',')+' M€':n>=1000?Math.round(n/1000)+' k€':Math.round(n)+' €';}
function frDate(s){s=String(s||'');return /^\d{4}-\d{2}-\d{2}/.test(s)?s.slice(8,10)+'/'+s.slice(5,7)+'/'+s.slice(0,4):s;}
function iso(){var d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function canMarge(){try{return window.MGT_A3_PA===true&&(typeof window.CRM_CAN!=='function'||window.CRM_CAN('offres','export'));}catch(e){return false;}}
function clients(){try{return Array.isArray(CLIENTS)?CLIENTS:[];}catch(e){return [];}}
function clientById(id){return clients().find(function(c){return String(c[F('id')])===String(id);})||null;}
var FAM={MORGAN:'Offres Morgan',MACPI:'Offres Macpi',AUTRE:'Autres offres'};
var TYP={MACHINE:'Machines',PIECE:'Pièces',AUTRE:'Services et autres'};
function typeOf(o){var t=nrm(o&&o.type);if(t.indexOf('machine')>=0)return 'MACHINE';if(t.indexOf('piece')>=0)return 'PIECE';return 'AUTRE';}
function brandOf(o){var m=String(o&&o.marque||'').trim();return m?m.toUpperCase():'Sans marque';}
function entries(){var r=[];try{r=offerEntries();}catch(e){clients().forEach(function(c){(Array.isArray(c.Offres)?c.Offres:[]).forEach(function(o,i){if(o)r.push({client:c,offer:o,index:i});});});}return r;}
/* montants : total HT (lignes ou montant saisi, EUR) ; marge seulement si l'offre a des lignes d'articles */
function money(o){var L=o&&Array.isArray(o.lignes)?o.lignes:[];if(L.length){try{var t=window.MGT_LINES.calcTotals(L);return {ht:num(t.totalHT),marge:num(t.marge),sansPA:t.sansPrixAchat||0,dev:'EUR',lines:true};}catch(e){globalThis.__mgtC&&globalThis.__mgtC(307,e)}}
  var a=num(o&&o.amount),dev=String(o&&o.devise||'EUR')||'EUR';return {ht:a,marge:null,sansPA:0,dev:dev,lines:false};}
function ref(x){var r='';try{r=typeof offerReference==='function'?offerReference(x.client,x.offer,x.index):'';}catch(e){globalThis.__mgtC&&globalThis.__mgtC(308,e)}return String(x.offer.offerId||r||'');}

/* ---------- etat de la fenetre ---------- */
var S={fam:'',type:'',brand:'',etat:'',annee:'',per:'',com:'',cli:'',period:'S'};
function rowsOf(fam){return entries().filter(function(x){return E.family(x.offer)===fam;}).map(function(x){var o=x.offer,m=money(o),k=E.result(o),p=E.prob(o);
  return {x:x,o:o,c:x.client,cid:String(x.client[F('id')]),k:k,p:k==='win'?100:k==='lost'?0:p,pRaw:p,m:m,type:typeOf(o),brand:brandOf(o),year:String(o.investAnnee||''),sem:E.semOf(o),tri:/^T[1-4]$/.test(String(o.investTrimestre||''))?String(o.investTrimestre):'',ref:ref(x)};});}
function match(r){if(S.type&&r.type!==S.type)return false;if(S.brand&&r.brand!==S.brand)return false;if(S.etat&&r.k!==S.etat)return false;
  if(S.annee){if(S.annee==='-'){if(r.year)return false;}else if(r.year!==S.annee)return false;}
  if(S.per){if(/^S/.test(S.per)){if(r.sem!==S.per)return false;}else if(r.tri!==S.per)return false;}
  if(S.com&&String(r.o.commercial||'')!==S.com)return false;if(S.cli&&r.cid!==S.cli)return false;return true;}
function agg(L){var a={n:L.length,win:0,lost:0,run:0,ht:0,htWin:0,htRun:0,htLost:0,marge:0,htM:0,margeWin:0,pond:0,runNoProb:0,other:{},sansPA:0,noMarge:0};
  L.forEach(function(r){a[r.k]++;var m=r.m;if(m.dev!=='EUR'){a.other[m.dev]=(a.other[m.dev]||0)+(m.ht||0);return;}var h=m.ht||0;a.ht+=h;
    if(r.k==='win')a.htWin+=h;if(r.k==='lost')a.htLost+=h;if(r.k==='run'){a.htRun+=h;if(r.pRaw==null)a.runNoProb++;else a.pond+=h*r.pRaw/100;}
    if(m.marge!=null){a.marge+=m.marge;a.htM+=h;if(r.k==='win')a.margeWin+=m.marge;if(m.sansPA)a.sansPA++;}else a.noMarge++;});
  a.taux=a.win+a.lost?a.win/(a.win+a.lost)*100:null;a.tauxM=a.htM?a.marge/a.htM*100:null;a.pond=r2(a.pond);return a;}
function sortRows(L){var LV={A:3,B:2,C:1};return L.slice().sort(function(a,b){var ia=E.importance(a.c),ib=E.importance(b.c);if(LV[ia.level]!==LV[ib.level])return LV[ib.level]-LV[ia.level];if(ia.pts!==ib.pts)return ib.pts-ia.pts;
  var na=String(a.c[F('name')]||''),nb=String(b.c[F('name')]||'');if(na!==nb)return na.localeCompare(nb,'fr');var pa=a.k==='win'?101:a.pRaw==null?(a.k==='lost'?-2:-1):a.k==='lost'?-2:a.pRaw,pb=b.k==='win'?101:b.pRaw==null?(b.k==='lost'?-2:-1):b.k==='lost'?-2:b.pRaw;return pb-pa;});}
function badge(k){return '<span class="ostB '+k+'">'+(k==='win'?'✔ Gagnée':k==='lost'?'✖ Perdue':'● En cours')+'</span>';}

/* ---------- rendu ---------- */
function filtersHtml(all){var o=function(v,t,s){return '<option value="'+esc(v)+'"'+(v===s?' selected':'')+'>'+esc(t)+'</option>';},sel=function(id,l,k,opts){return '<label class="ostFl" for="'+id+'"><span>'+l+'</span><select id="'+id+'" data-ost-f="'+k+'">'+opts+'</select></label>';};
  var ys={},br={},cm={},cs={};all.forEach(function(r){if(r.year)ys[r.year]=1;br[r.brand]=1;if(r.o.commercial)cm[String(r.o.commercial)]=1;cs[r.cid]=String(r.c[F('name')]||'');});
  return sel('ostFType','Type d’offre','type',o('','Tous',S.type)+Object.keys(TYP).map(function(k){return o(k,TYP[k],S.type);}).join(''))
   +sel('ostFBrand','Marque','brand',o('','Toutes',S.brand)+Object.keys(br).sort().map(function(b){return o(b,b,S.brand);}).join(''))
   +sel('ostFEtat','État','etat',o('','Toutes',S.etat)+o('win','Gagnées',S.etat)+o('lost','Perdues',S.etat)+o('run','En cours',S.etat))
   +sel('ostFAn','Année d’investissement','annee',o('','Toutes',S.annee)+Object.keys(ys).sort().map(function(y){return o(y,y,S.annee);}).join('')+o('-','Non renseignée',S.annee))
   +sel('ostFPer','Semestre / trimestre','per',o('','Tous',S.per)+['S1','S2','T1','T2','T3','T4'].map(function(v){return o(v,v,S.per);}).join(''))
   +sel('ostFCom','Commercial','com',o('','Tous',S.com)+Object.keys(cm).sort().map(function(v){return o(v,v,S.com);}).join(''))
   +sel('ostFCli','Client','cli',o('','Tous',S.cli)+Object.keys(cs).sort(function(a,b){return cs[a].localeCompare(cs[b],'fr');}).map(function(v){return o(v,cs[v],S.cli);}).join(''));}
function kpis(a,mg){var other=Object.keys(a.other).map(function(d){return Math.round(a.other[d]).toLocaleString('fr-FR')+' '+d;}).join(' + ');
  var t=[['Offres',String(a.n),a.win+' gagnée(s) · '+a.lost+' perdue(s) · '+a.run+' en cours'],['Taux de réussite',a.taux==null?'—':pc(a.taux),'gagnées / (gagnées + perdues)'],['Total HT',eur(a.ht),other?'+ '+other+' (autres devises)':'toutes offres']];
  if(mg)t.push(['Marge totale',a.htM?eur(a.marge):'—',a.htM?'taux '+pc(a.tauxM)+(a.noMarge?' · '+a.noMarge+' offre(s) sans lignes':''):'aucune offre avec lignes']);
  t.push(['Montant pondéré',eur(a.pond),'en cours × probabilité'+(a.runNoProb?' · '+a.runNoProb+' sans probabilité':'')],['Gagné',eur(a.htWin),mg&&a.htM?'marge '+eur(a.margeWin):'offres validées']);
  return '<div class="ostKpis" style="--n:'+t.length+'">'+t.map(function(x){return '<div class="ostK"><div class="ostKl">'+esc(x[0])+'</div><div class="ostKv">'+esc(x[1])+'</div><div class="ostKs">'+esc(x[2])+'</div></div>';}).join('')+'</div>';}
function periodKey(r){if(!r.year)return 'Non renseigné';if(S.period==='T')return r.tri?r.year+' · '+r.tri:r.sem?r.year+' · '+r.sem+' (trim. ?)':r.year+' (sem. ?)';return r.sem?r.year+' · '+r.sem:r.year+' (sem. ?)';}
function chart(L){var B={};L.forEach(function(r){if(r.m.dev!=='EUR'||r.k==='lost')return;var k=periodKey(r),h=r.m.ht||0;B[k]=B[k]||{win:0,run:0};if(r.k==='win')B[k].win+=h;else if(r.pRaw!=null)B[k].run+=h*r.pRaw/100;});
  var keys=Object.keys(B).sort(function(a,b){if(a==='Non renseigné')return 1;if(b==='Non renseigné')return -1;return a.localeCompare(b);}),max=Math.max.apply(null,keys.map(function(k){return B[k].win+B[k].run;}).concat([1]));
  var tg='<div class="ostTog" role="group" aria-label="Regroupement"><button type="button" data-ost-period="S" class="'+(S.period==='S'?'on':'')+'" aria-pressed="'+(S.period==='S')+'">Semestre</button><button type="button" data-ost-period="T" class="'+(S.period==='T'?'on':'')+'" aria-pressed="'+(S.period==='T')+'">Trimestre</button></div>';
  var body=keys.length?'<div class="ostChart" role="img" aria-label="Montants par période d’investissement">'+keys.map(function(k){var v=B[k],h=function(x){return Math.round(x/max*130);};return '<div class="ostCol"><div class="ostVal">'+kfmt(v.win+v.run)+'</div><div class="ostStk"><i class="g" style="height:'+h(v.win)+'px" title="Gagné : '+eur(v.win)+'"></i><i class="o" style="height:'+h(v.run)+'px" title="En cours pondéré : '+eur(v.run)+'"></i></div><div class="ostCl">'+esc(k)+'</div></div>';}).join('')+'</div>'
    :'<p class="ostEmpty">Aucun montant gagné ou en cours pour ces filtres.</p>';
  return '<div class="ostCard"><div class="ostCardH"><h3>Montants par période d’investissement</h3>'+tg+'</div>'+body+'<div class="ostLeg"><span class="g">Gagné</span><span class="o">En cours (pondéré)</span></div></div>';}
function donut(a){var t=a.win+a.lost+a.run||1,w=a.win/t*100,l=a.lost/t*100;
  return '<div class="ostCard"><div class="ostCardH"><h3>Gagnées / perdues / en cours</h3></div><div class="ostDon"><div class="ostPie" style="background:conic-gradient(#2fbf71 0 '+w+'%,#e5484d '+w+'% '+(w+l)+'%,#ff8a3d '+(w+l)+'% 100%)" role="img" aria-label="'+a.win+' gagnées, '+a.lost+' perdues, '+a.run+' en cours"></div><div class="ostDonL">'
   +badge('win')+' <b>'+a.win+'</b> · '+eur(a.htWin)+'<br>'+badge('lost')+' <b>'+a.lost+'</b> · '+eur(a.htLost)+'<br>'+badge('run')+' <b>'+a.run+'</b> · '+eur(a.htRun)+'</div></div></div>';}
function split(L,keyFn,labels,title,mg){var G={};L.forEach(function(r){var k=keyFn(r);(G[k]=G[k]||[]).push(r);});var keys=Object.keys(G).sort(function(a,b){return agg(G[b]).ht-agg(G[a]).ht;});
  return '<div class="ostCard"><div class="ostCardH"><h3>'+title+'</h3></div><div class="ostTw"><table class="ostT ostSplit"><thead><tr><th>'+(title.indexOf('type')>0?'Type':'Marque')+'</th><th class="n">Offres</th><th class="n">Gagnées</th><th class="n">Perdues</th><th class="n">En cours</th><th class="n">Réussite</th><th class="n">Total HT</th>'+(mg?'<th class="n">Marge</th><th class="n">Taux</th>':'')+'<th class="n">Pondéré</th></tr></thead><tbody>'
   +(keys.length?keys.map(function(k){var a=agg(G[k]);return '<tr data-ost-split="'+esc(k)+'"><td class="b">'+esc(labels?labels[k]:k)+'</td><td class="n">'+a.n+'</td><td class="n">'+a.win+'</td><td class="n">'+a.lost+'</td><td class="n">'+a.run+'</td><td class="n">'+pc(a.taux)+'</td><td class="n">'+eur(a.ht)+'</td>'+(mg?'<td class="n">'+(a.htM?eur(a.marge):'—')+'</td><td class="n">'+pc(a.tauxM)+'</td>':'')+'<td class="n">'+eur(a.pond)+'</td></tr>';}).join(''):'<tr><td colspan="10" class="ostEmpty">Aucune offre.</td></tr>')+'</tbody></table></div></div>';}
function table(L,mg){var G=[],idx={};sortRows(L).forEach(function(r){if(!idx[r.cid]){idx[r.cid]={c:r.c,rows:[]};G.push(idx[r.cid]);}idx[r.cid].rows.push(r);});
  var cols=mg?10:8,h='<div class="ostCard"><div class="ostCardH"><h3>Liste récapitulative — classée par importance du client, puis par % de réussite</h3></div><div class="ostTw"><table class="ostT ostMain"><thead><tr><th>Client / offre</th><th>Date</th><th>Type</th><th>État</th><th class="n">Total HT</th>'+(mg?'<th class="n">Marge</th><th class="n">Taux</th>':'')+'<th>Évaluation</th><th>Investissement</th><th>Commercial</th></tr></thead><tbody>';
  if(!G.length)return h+'<tr><td colspan="'+cols+'" class="ostEmpty">Aucune offre pour ces filtres.</td></tr></tbody></table></div></div>';
  G.forEach(function(g){var im=E.importance(g.c),a=agg(g.rows);
    h+='<tr class="grp" data-ost-client="'+esc(g.c[F('id')])+'"><td colspan="'+cols+'"><b>'+esc(g.c[F('name')]||'')+'</b> <span class="ostB imp">Importance '+im.level+'</span> <span class="ostWhy">'+esc(im.why)+'</span></td></tr>';
    g.rows.forEach(function(r){var m=r.m,t=m.ht==null?'—':(m.dev==='EUR'?eur(m.ht):Math.round(m.ht).toLocaleString('fr-FR')+' '+m.dev);
      h+='<tr data-ost-ref="'+esc(r.ref)+'"><td class="ind">'+esc(r.ref)+(r.brand&&S.fam==='AUTRE'?' <span class="ostWhy">'+esc(r.brand)+'</span>':'')+'</td><td>'+esc(frDate(r.o.sentDate||r.o.date||''))+'</td><td>'+esc(TYP[r.type])+'</td><td>'+badge(r.k)+'</td><td class="n">'+t+'</td>'
       +(mg?'<td class="n">'+(m.marge==null?'<span class="ostWhy">non calculable</span>':eur(m.marge)+(m.sansPA?' *':''))+'</td><td class="n">'+(m.marge==null||!m.ht?'—':pc(m.marge/m.ht*100))+'</td>':'')
       +'<td>'+(r.p==null?'<span class="ostWhy">non renseignée</span>':'<span class="ostBar"><i style="width:'+r.p+'%"></i></span>'+r.p+' %')+'</td><td>'+esc(E.investLabel(r.o)||'—')+'</td><td>'+esc(r.o.commercial||'')+'</td></tr>';});
    h+='<tr class="sub"><td colspan="4">Sous-total '+esc(g.c[F('name')]||'')+' · '+a.n+' offre(s)</td><td class="n">'+eur(a.ht)+'</td>'+(mg?'<td class="n">'+(a.htM?eur(a.marge):'—')+'</td><td class="n">'+pc(a.tauxM)+'</td>':'')+'<td colspan="3">pondéré en cours : '+eur(a.pond)+'</td></tr>';});
  return h+'</tbody></table></div></div>';}
function render(){if(!S.fam)return;var all=rowsOf(S.fam),L=all.filter(match),a=agg(L),mg=canMarge();var ms=$('ostMode');if(ms){ms.querySelector('[value="int"]').disabled=!mg;if(!mg)ms.value='ext';}
  $('ostTitle').textContent=FAM[S.fam]+' — statistiques';$('ostSub').textContent='Situation au '+frDate(iso())+(mg?' · document interne (marges)':' · sans marges (droit d’export requis pour les voir)');
  $('ostFilters').innerHTML=filtersHtml(all);
  $('ostBody').innerHTML=kpis(a,mg)+'<div class="ostRow">'+chart(L)+donut(a)+'</div><div class="ostRow ostRow1">'+split(L,function(r){return r.type;},TYP,'Répartition par type d’offre',mg)+split(L,function(r){return r.brand;},null,'Répartition par marque',mg)+'</div>'+table(L,mg)
   +(mg?'<p class="ostNote">Taux de réussite = gagnées / (gagnées + perdues). Montant pondéré = total HT des offres en cours × probabilité. Marge calculée sur les offres ayant des lignes d’articles (* : prix d’achat manquant sur une ligne).</p>':'<p class="ostNote">Taux de réussite = gagnées / (gagnées + perdues). Montant pondéré = total HT des offres en cours × probabilité.</p>');
  try{if(window.MGT_CL1)$('ostBody').insertAdjacentHTML('afterbegin',MGT_CL1.statsHtml(L,S.fam));}catch(e){console.warn('[CL1]',e);}
  $('ostCount').textContent=L.length+' offre(s) sur '+all.length;}

/* ---------- documents (etape 3) ---------- */
var LBL={type:'Type',brand:'Marque',etat:'État',annee:'Année',per:'Période',com:'Commercial',cli:'Client'};
function filtersLabel(){var v={type:S.type?TYP[S.type]:'',brand:S.brand,etat:{win:'gagnées',lost:'perdues',run:'en cours'}[S.etat]||'',annee:S.annee==='-'?'non renseignée':S.annee,per:S.per,com:S.com,cli:S.cli?String((clientById(S.cli)||{})[F('name')]||''):''};
  var L=Object.keys(LBL).filter(function(k){return v[k];}).map(function(k){return LBL[k]+' : '+v[k];});return L.length?L.join(' · '):'aucun filtre (toutes les offres de l’onglet)';}
function splitRows(L,keyFn,labels,mg,numeric){var G={};L.forEach(function(r){var k=keyFn(r);(G[k]=G[k]||[]).push(r);});return Object.keys(G).sort(function(a,b){return agg(G[b]).ht-agg(G[a]).ht;}).map(function(k){var a=agg(G[k]);
  return numeric?[labels?labels[k]:k,a.n,a.win,a.lost,a.run,a.taux==null?'':r2(a.taux),r2(a.ht)].concat(mg?[a.htM?r2(a.marge):'',a.tauxM==null?'':r2(a.tauxM)]:[]).concat([r2(a.pond)])
   :[labels?labels[k]:k,String(a.n),String(a.win),String(a.lost),String(a.run),pc(a.taux),eur(a.ht)].concat(mg?[a.htM?eur(a.marge):'—',pc(a.tauxM)]:[]).concat([eur(a.pond)]);});}
function splitCols(first,mg,numeric){return [first,'Offres','Gagnées','Perdues','En cours',numeric?'Réussite (%)':'Réussite',numeric?'Total HT (€)':'Total HT'].concat(mg?[numeric?'Marge (€)':'Marge',numeric?'Taux de marge (%)':'Taux']:[]).concat([numeric?'Pondéré (€)':'Pondéré']);}
function periodRows(L,numeric){var B={};L.forEach(function(r){if(r.m.dev!=='EUR'||r.k==='lost')return;var k=periodKey(r),h=r.m.ht||0;B[k]=B[k]||{win:0,run:0};if(r.k==='win')B[k].win+=h;else if(r.pRaw!=null)B[k].run+=h*r.pRaw/100;});
  return Object.keys(B).sort(function(a,b){if(a==='Non renseigné')return 1;if(b==='Non renseigné')return -1;return a.localeCompare(b);}).map(function(k){var v=B[k];return numeric?[k,r2(v.win),r2(v.run),r2(v.win+v.run)]:[k,eur(v.win),eur(v.run),eur(v.win+v.run)];});}
function kpiItems(a,mg){var it=[['Offres',String(a.n),a.win+' gagnée(s) · '+a.lost+' perdue(s) · '+a.run+' en cours',a.n],['Taux de réussite',a.taux==null?'—':pc(a.taux),'gagnées / (gagnées + perdues)',a.taux==null?'':r2(a.taux)],['Total HT',eur(a.ht),'toutes offres (EUR)',r2(a.ht)]];
  if(mg)it.push(['Marge totale',a.htM?eur(a.marge):'—',a.htM?'taux '+pc(a.tauxM)+(a.noMarge?' · '+a.noMarge+' offre(s) sans lignes':''):'aucune offre avec lignes',a.htM?r2(a.marge):'']);
  it.push(['Montant pondéré',eur(a.pond),'en cours × probabilité'+(a.runNoProb?' · '+a.runNoProb+' sans probabilité':''),r2(a.pond)],['Gagné',eur(a.htWin),mg&&a.htM?'marge '+eur(a.margeWin):'offres validées',r2(a.htWin)]);return it;}
function statsDoc(withM){if(!S.fam)throw new Error('aucun onglet');withM=!!withM&&canMarge();var all=rowsOf(S.fam),L=all.filter(match),a=agg(L),mg=withM,fam=FAM[S.fam];
  var cols=['Client / offre','Date','Type','Marque','État','Total HT'].concat(mg?['Marge','Taux']:[]).concat(['Évaluation','Investissement','Commercial']),rows=[],rc=[],G=[],idx={};
  sortRows(L).forEach(function(r){if(!idx[r.cid]){idx[r.cid]={c:r.c,rows:[]};G.push(idx[r.cid]);}idx[r.cid].rows.push(r);});
  var blank=function(n){return Array(n).fill('');};
  G.forEach(function(g){var im=E.importance(g.c),ga=agg(g.rows);rows.push([String(g.c[F('name')]||'')+' — Importance '+im.level+' ('+im.why+')'].concat(blank(cols.length-1)));rc.push('grp');
    g.rows.forEach(function(r){var m=r.m,t=m.ht==null?'—':(m.dev==='EUR'?eur(m.ht):Math.round(m.ht).toLocaleString('fr-FR')+' '+m.dev);
      rows.push(['   '+r.ref,frDate(r.o.sentDate||r.o.date||''),TYP[r.type],r.brand,{win:'Gagnée',lost:'Perdue',run:'En cours'}[r.k],t].concat(mg?[m.marge==null?'non calculable':eur(m.marge)+(m.sansPA?' *':''),m.marge==null||!m.ht?'—':pc(m.marge/m.ht*100)]:[]).concat([r.p==null?'non renseignée':r.p+' %',E.investLabel(r.o)||'—',String(r.o.commercial||'')]));rc.push('');});
    rows.push(['Sous-total · '+ga.n+' offre(s)','','','','',eur(ga.ht)].concat(mg?[ga.htM?eur(ga.marge):'—',pc(ga.tauxM)]:[]).concat(['pondéré : '+eur(ga.pond),'','']));rc.push('sub');});
  var right=mg?[5,6,7]:[5],per=S.period==='T'?'trimestre':'semestre',banner=mg?'DOCUMENT INTERNE — contient les marges — NE PAS TRANSMETTRE AU CLIENT':'';
  var note='Taux de réussite = gagnées / (gagnées + perdues). Montant pondéré = total HT des offres en cours × probabilité.'+(mg?' Marge calculée sur les offres ayant des lignes d’articles (* : prix d’achat manquant sur une ligne).':' Montants de vente uniquement.');
  var stamp=new Date().toLocaleDateString('fr-FR')+' à '+new Date().toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'}),who='';try{who=(typeof syncUser==='function'&&syncUser())||'';}catch(e){globalThis.__mgtC&&globalThis.__mgtC(309,e)}
  var meta=[['Filtres',filtersLabel()],['Classement','Importance du client (A, B, C), puis % de réussite']];
  var d={title:'Synthèse des offres — '+fam,subtitle:'Situation au '+frDate(iso())+' · '+L.length+' offre(s) sur '+all.length,banner:banner,file:(mg?'INTERNE_':'')+'Synthese_'+fam.replace(/\s+/g,'_')+'_'+iso(),landscape:true,meta:meta,generated:stamp,user:who,sheet:'Synthèse',
    blocks:[{type:'kpis',items:kpiItems(a,mg)},{type:'h',text:'Répartition par type d’offre'},{type:'table',cols:splitCols('Type',mg),rows:splitRows(L,function(r){return r.type;},TYP,mg),right:[1,2,3,4,5,6,7,8,9]},
      {type:'h',text:'Répartition par marque'},{type:'table',cols:splitCols('Marque',mg),rows:splitRows(L,function(r){return r.brand;},null,mg),right:[1,2,3,4,5,6,7,8,9]},
      {type:'h',text:'Montants par '+per+' d’investissement (gagné + en cours pondéré, offres perdues exclues)'},{type:'table',cols:['Période','Gagné','En cours pondéré','Total'],rows:periodRows(L),right:[1,2,3],empty:'Aucun montant gagné ou en cours.'},
      {type:'h',text:'Liste récapitulative — par importance du client, puis % de réussite'},{type:'table',cols:cols,rows:rows,rowClass:rc,right:right,widths:mg?[46,18,18,20,16,24,24,14,20,24,20]:[50,20,20,22,18,26,22,28,22],empty:'Aucune offre pour ces filtres.'},
      {type:'text',text:note}],
    mg:mg,count:L.length};
  /* Excel : 2 feuilles, valeurs numeriques */
  var ocols=['Client','Importance','Mode importance','N° offre','Date','Type','Marque','État','Total HT','Devise'].concat(mg?['Marge (€)','Taux de marge (%)']:[]).concat(['Probabilité (%)','Année','Semestre','Trimestre','Commercial']);
  var orows=sortRows(L).map(function(r){var m=r.m,im=E.importance(r.c);return [String(r.c[F('name')]||''),im.level,im.manual?'manuel':'automatique',r.ref,frDate(r.o.sentDate||r.o.date||''),TYP[r.type],r.brand,{win:'Gagnée',lost:'Perdue',run:'En cours'}[r.k],m.ht==null?'':r2(m.ht),m.dev]
    .concat(mg?[m.marge==null?'':r2(m.marge),m.marge==null||!m.ht?'':r2(m.marge/m.ht*100)]:[]).concat([r.p==null?'':r.p,r.year,r.sem,r.tri,String(r.o.commercial||'')]);});
  d.xlsxSheets=[{title:d.title,subtitle:d.subtitle,banner:banner,generated:stamp,user:who,sheet:'Synthèse',meta:meta,
      blocks:[{type:'kpis',items:kpiItems(a,mg)},{type:'h',text:'Répartition par type d’offre'},{type:'table',cols:splitCols('Type',mg,true),rows:splitRows(L,function(r){return r.type;},TYP,mg,true)},
        {type:'h',text:'Répartition par marque'},{type:'table',cols:splitCols('Marque',mg,true),rows:splitRows(L,function(r){return r.brand;},null,mg,true)},
        {type:'h',text:'Montants par '+per+' d’investissement'},{type:'table',cols:['Période','Gagné (€)','En cours pondéré (€)','Total (€)'],rows:periodRows(L,true)},{type:'text',text:note}]},
    {title:d.title+' — liste des offres',subtitle:filtersLabel(),banner:banner,generated:stamp,user:who,sheet:'Offres',blocks:[{type:'table',main:true,cols:ocols,rows:orows,empty:'Aucune offre.'}]}];
  try{if(window.MGT_CL1)MGT_CL1.doc(d,L,mg);}catch(e){console.warn('[CL1] document',e);}
  return d;}
function mode(){var m=$('ostMode');return m&&m.value==='int'&&canMarge();}
async function exportX(fmt){try{if(!window.MGT_DOCS)throw new Error('module d’export indisponible');var d=statsDoc(mode());
  if(fmt==='view'||fmt==='print'){MGT_DOCS.openDoc({make:function(){return statsDoc(mode());}});if(fmt==='print')setTimeout(function(){try{var f=$('dpvFrame');f.contentWindow.focus();f.contentWindow.print();}catch(e){MGT_DLG.informer('Impression impossible : '+e.message);}},450);return d.file;}
  var name=await MGT_DOCS.exportDoc(d,fmt);var c=$('ostCount');if(c)c.textContent='Fichier exporté : '+name;return name;}catch(e){MGT_DLG.informer('Export impossible : '+e.message);return null;}}

/* ---------- fenetre ---------- */
var modal=document.createElement('div');modal.id='ostModal';modal.className='ostModal';modal.hidden=true;modal.setAttribute('role','dialog');modal.setAttribute('aria-modal','true');modal.setAttribute('aria-labelledby','ostTitle');
modal.innerHTML='<div class="ostBox"><div class="ostHead"><div><div class="ostEyebrow">Statistiques des offres</div><h2 id="ostTitle">Statistiques</h2><div class="ostSub" id="ostSub"></div></div><div class="ostHeadR"><span class="ostCount" id="ostCount" role="status" aria-live="polite"></span><button type="button" class="ostBtn" data-ost="reset">Effacer les filtres</button></div><div class="ostExp" role="group" aria-label="Aperçu et export de la synthèse"><label class="ostMode" for="ostMode"><span>Contenu</span><select id="ostMode"><option value="int">Avec marges (document interne)</option><option value="ext">Sans marges</option></select></label>'
  +'<button type="button" class="ostIc ostEye" data-ost-x="view" title="Aperçu du document (sans téléchargement)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg><span>Aperçu</span></button><button type="button" class="ostIc" data-ost-x="pdf" title="Exporter en PDF"><b>PDF</b><span>PDF</span></button><button type="button" class="ostIc" data-ost-x="docx" title="Exporter en Word"><b>W</b><span>Word</span></button><button type="button" class="ostIc" data-ost-x="xlsx" title="Exporter en Excel"><b>X</b><span>Excel</span></button><button type="button" class="ostIc" data-ost-x="print" title="Imprimer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9V3h12v6"/><rect x="4" y="9" width="16" height="8" rx="1.5"/><path d="M7 14h10v7H7z"/></svg><span>Imprimer</span></button></div><div class="ostHeadClose"><button type="button" class="ostClose" data-ost="close" aria-label="Fermer les statistiques" title="Fermer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button></div></div>'
  +'<div class="ostFilters" id="ostFilters"></div><div class="ostBody" id="ostBody"></div></div>';
document.body.appendChild(modal);
var last=null;
function open(fam){fam=fam||(function(){try{return offresUIState.view;}catch(e){return '';}})();if(!FAM[fam]){MGT_DLG.informer('Ouvrez d’abord un onglet (Offres Morgan, Macpi ou Autres).');return false;}
  if(S.fam!==fam){S={fam:fam,type:'',brand:'',etat:'',annee:'',per:'',com:'',cli:'',period:S.period||'S'};}last=document.activeElement;render();modal.hidden=false;document.body.classList.add('ostOpen');setTimeout(function(){try{$('ostFType').focus({preventScroll:true});}catch(e){globalThis.__mgtC&&globalThis.__mgtC(310,e)}},30);return true;}
function close(){if(modal.hidden)return;modal.hidden=true;document.body.classList.remove('ostOpen');if(last&&last.focus&&document.contains(last))try{last.focus({preventScroll:true});}catch(e){globalThis.__mgtC&&globalThis.__mgtC(311,e)}}
modal.addEventListener('change',function(e){if(e.target.id==='ostMode'){var c=$('ostCount');if(c)c.textContent=e.target.value==='int'?'Contenu : avec marges (document interne)':'Contenu : sans marges';return;}var s=e.target.closest('[data-ost-f]');if(!s)return;S[s.getAttribute('data-ost-f')]=s.value;var id=s.id;render();var n=$(id);if(n)try{n.focus({preventScroll:true});}catch(x){globalThis.__mgtC&&globalThis.__mgtC(312,x)}});
modal.addEventListener('click',function(e){if(e.target===modal){close();return;}var xb=e.target.closest('[data-ost-x]');if(xb){exportX(xb.getAttribute('data-ost-x'));return;}var p=e.target.closest('[data-ost-period]');if(p){S.period=p.getAttribute('data-ost-period');render();var b=modal.querySelector('[data-ost-period="'+S.period+'"]');if(b)b.focus();return;}
  var b2=e.target.closest('[data-ost]');if(!b2)return;var v=b2.getAttribute('data-ost');if(v==='close')close();if(v==='reset'){S={fam:S.fam,type:'',brand:'',etat:'',annee:'',per:'',com:'',cli:'',period:S.period};render();}});
modal.addEventListener('keydown',function(e){if(e.key==='Escape'){e.stopPropagation();e.preventDefault();close();return;}
  if(e.key==='Tab'){var f=[].slice.call(modal.querySelectorAll('button,select')).filter(function(x){return x.offsetParent!==null&&!x.disabled;});if(!f.length)return;var a=f[0],z=f[f.length-1];if(e.shiftKey&&document.activeElement===a){e.preventDefault();z.focus();}else if(!e.shiftKey&&document.activeElement===z){e.preventDefault();a.focus();}}},true);
document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!modal.hidden&&!e.defaultPrevented){e.stopPropagation();e.preventDefault();close();}},true);

/* ---------- bouton dans la barre de l'onglet ---------- */
var IC='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20V10"/><path d="M10 20V4"/><path d="M16 20v-7"/><path d="M22 20H2"/></svg>';
function decorate(){var g=$('oevBarTools');if(!g||g.querySelector('[data-ost-open]'))return;var b=document.createElement('button');b.type='button';b.className='oevTool ostOpenBtn';b.setAttribute('data-ost-open','1');b.title='Statistiques des offres de l’onglet (par type, par marque, par client)';b.innerHTML=IC+'<span>Statistiques</span>';g.insertBefore(b,g.firstChild);}
document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-ost-open]');if(!b)return;e.preventDefault();e.stopPropagation();open();},true);
var tm=null;new MutationObserver(function(){clearTimeout(tm);tm=setTimeout(function(){try{decorate();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(313,e)}},80);}).observe(document.body,{childList:true,subtree:true});
window.MGT_OFFRES_STATS={version:VERSION,statsDoc:statsDoc,exportX:exportX,open:open,close:close,state:function(){return JSON.parse(JSON.stringify(S));},rows:rowsOf,agg:agg,typeOf:typeOf,brandOf:brandOf,setFilter:function(k,v){S[k]=v;render();}};
})();
