/* =====================================================================
   MGT CRM V4.6.9O/P/S — MODULE SAV / INTERVENTIONS
   V4.6.9S : une intervention peut porter sur PLUSIEURS machines du client (machine
   principale + autres machines ; chaque piece est affectee a une machine, la main-d'oeuvre
   reste commune) ; type « Diagnostic » ; facturation « forfait main-d'oeuvre » suite a un
   devis (offre du module Offres : montant repris et modifiable ; facture = ligne forfait +
   pieces ; a la conversion l'offre est marquee facturee : pas de double facturation).
   V4.6.9P : pieces remplacees (Listing, prix figes, composant MGT_LINES), bon d'intervention
   PDF (client : sans prix d'achat ni marge, signatures ; interne : couts et marges),
   conversion en facture (ecriture atomique facture + intervention, lien dans les deux sens).
   - Chaque intervention est liee a UN client et a UNE machine du Parc (identifiant
     MCH-…). Rangement : fiche client, tableau « Interventions » (synchronise avec la
     fiche, aucune nouvelle table Supabase). L'identifiant de la machine est enregistre
     dans la meme ecriture.
   - Types : installation, mise en service, maintenance preventive, depannage,
     reparation, formation, garantie, autre (precision libre).
   - Statuts : planifiee, en cours, terminee, annulee. Priorite : normale / urgente.
   - Liste : recherche, filtres (statut, type, technicien, client, periode), compteurs,
     tableau / cartes, export ; fiche intervention ; journal date.
   - Fiche machine : liste des interventions de la machine + « Nouvelle intervention ».
   - Calendrier : les interventions N'Y APPARAISSENT PAS (choix de l'utilisateur).
     Les actions « SAV » deja presentes dans le calendrier peuvent servir de base a une
     intervention (copie ; l'action du calendrier n'est pas modifiee).
   ===================================================================== */
(function(){
'use strict';
var VERSION='V4.6.9S';
function $(id){return document.getElementById(id);}
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(m){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m];});}
function nrm(v){return String(v==null?'':v).normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().trim();}
function F(k){try{return fields[k];}catch(e){return k;}}
function can(a){try{return typeof window.CRM_CAN!=='function'||window.CRM_CAN('sav',a);}catch(e){return true;}}
function who(){try{return (typeof syncUser==='function'&&syncUser())||(window.CRM_USER&&(CRM_USER.full_name||CRM_USER.username))||'';}catch(e){return '';}}
function say(t){try{if(typeof toast==='function')toast(t);}catch(e){globalThis.__mgtC&&globalThis.__mgtC(216,e)}}
function clients(){try{return (typeof CLIENTS!=='undefined'&&Array.isArray(CLIENTS))?CLIENTS:[];}catch(e){return [];}}
function clientById(id){return clients().find(function(c){return String(c[F('id')])===String(id);})||null;}
function today(){var d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function frDate(s){s=String(s||'');return /^\d{4}-\d{2}-\d{2}/.test(s)?s.slice(8,10)+'/'+s.slice(5,7)+'/'+s.slice(0,4):s;}
function MM(){return window.MGT_MACH||null;}
var TYPES=[['installation','Installation'],['mise_en_service','Mise en service'],['maintenance','Maintenance préventive'],['diagnostic','Diagnostic'],['depannage','Dépannage'],['reparation','Réparation'],['formation','Formation'],['garantie','Garantie'],['autre','Autre']];
var STATUTS=[['planifiee','Planifiée'],['en_cours','En cours'],['terminee','Terminée'],['annulee','Annulée']];
function lab(list,k){var x=list.find(function(t){return t[0]===k;});return x?x[1]:(k||'');}
function typeLabel(iv){return iv.type==='autre'&&iv.typeAutre?'Autre : '+iv.typeAutre:lab(TYPES,iv.type);}
var LN=window.MGT_LINES||null;
var lnBox=document.createElement('div'); lnBox.id='svLinesBox';
var lnEd=LN?LN.createEditor(lnBox,{prefix:'svLn',onChange:function(){try{paintAssign();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(217,e)}}}):null;
function money(n){return LN?LN.money(n):String(n);}
function totalsOf(lines){return LN?LN.calcTotals(lines||[]):{totalHT:0,cout:0,marge:0,tauxMarge:null,sansPrixAchat:0,nb:0,remiseTotale:0};}
var FIELDS={type:'Type',typeAutre:'Précision',statut:'Statut',priorite:'Priorité',date:'Date',dateFin:'Date de fin',technicien:'Technicien',demande:'Demande / motif',diagnostic:'Diagnostic',travaux:'Travaux réalisés',duree:'Durée (h)',machineId:'Machine'};

/* ---------------------------------------------------------------
   1) DONNEES
   --------------------------------------------------------------- */
function listOf(c){return Array.isArray(c&&c.Interventions)?c.Interventions.filter(function(x){return x&&x.id;}):[];}
function machineOf(c,id){if(!c||!id||!MM())return null;return MM().withIds(c).find(function(m){return m&&m.id===id;})||null;}
function machineLabel(m){return m?[m.commercial||m.model||'Machine',m.serial?'n° '+m.serial:''].filter(Boolean).join(' · '):'';}
/* V4.6.9S : machines de l'intervention (principale en premier) ; anciennes interventions = une seule machine */
function midsOf(iv){var a=Array.isArray(iv&&iv.machineIds)?iv.machineIds.filter(Boolean):[]; if(iv&&iv.machineId&&a.indexOf(iv.machineId)<0) a.unshift(iv.machineId); return a;}
function isMOLine(l){return l&&(String(l.reference||'').toUpperCase()==='MO'||/^main-d/i.test(String(l.designation||'')));}
function isForfait(iv){return !!(iv&&iv.facturation==='forfait'&&iv.devis);}
function forfaitLine(iv){var d=iv.devis||{};return {id:'FMO-'+iv.id,source:'MANUEL',reference:'FORFAIT-MO',designation:'Forfait main-d’œuvre — devis '+(d.ref||d.offerId||''),quantite:1,prixVente:Number(d.montant)||0,remise:0,prixAchat:0,forfait:true,figeLe:d.le||iv.updatedAt||new Date().toISOString()};}
/* lignes facturables : au detail = pieces + main-d'oeuvre ; forfait = ligne forfait + pieces (main-d'oeuvre comprise dans le forfait) */
function billLines(iv){var P=iv.pieces||[]; return isForfait(iv)?[forfaitLine(iv)].concat(P.filter(function(l){return !isMOLine(l);})):P.slice();}
function late(iv){return iv.statut==='planifiee'&&iv.date&&iv.date<today();}
function all(){var out=[];clients().forEach(function(c){var cid=String(c[F('id')]);listOf(c).forEach(function(iv){var m=machineOf(c,iv.machineId);
  var ids=midsOf(iv), ms=ids.map(function(id){return machineOf(c,id);}), labs=ids.map(function(id,i){return ms[i]?machineLabel(ms[i]):((iv.machineLabels||{})[id]||(i===0?iv.machineLabel:'')||'Machine retirée de la fiche');});
  out.push({c:c,cid:cid,iv:iv,m:m,ms:ms,mids:ids,client:String(c[F('name')]||'Sans nom'),ville:String(c[F('city')]||''),mlabel:labs.length?labs.join(' + '):(iv.machineLabel||'Machine retirée de la fiche'),mGone:!m||ms.some(function(x){return !x;})});});});return out;}
function forMachine(mid){return all().filter(function(x){return midsOf(x.iv).indexOf(mid)>=0;});}
function newId(){var d=new Date();return 'INT-'+d.getFullYear()+String(d.getMonth()+1).padStart(2,'0')+String(d.getDate()).padStart(2,'0')+'-'+__mgtAlea().toString(36).slice(2,6).toUpperCase();}
function journal(iv,action,detail){iv.historique=(Array.isArray(iv.historique)?iv.historique:[]).concat([{ts:new Date().toISOString(),user:who(),action:action,detail:detail||''}]).slice(-200);}
/* ecriture : fiche client relue ; Interventions (+ Machines pour enregistrer l'identifiant de la machine) */
async function writeClient(cid,mutate){
  var fresh=await dbGet('crm_clients',String(cid)); if(!fresh) throw new Error('fiche client introuvable');
  var list=listOf(fresh).map(function(x){return Object.assign({},x);});
  var machines=MM()?MM().withIds(fresh).map(function(m){if(!m||typeof m!=='object')return m;var o=Object.assign({},m);delete o.__virtualId;return o;}):(fresh.Machines||[]);
  var r=mutate(list,machines); if(r===false) return false;
  var patch={Interventions:list}; if(MM()&&JSON.stringify(machines)!==JSON.stringify(fresh.Machines||[])) patch.Machines=machines;
  var ok=await dm.updateClient(String(cid),patch); if(!ok) throw new Error('enregistrement refusé');
  try{SyncManager.queueEvent('UPDATE',String(cid),null,{events:[]});}catch(e){console.warn('[SAV] file de synchro',e);}
  return true;
}
async function refresh(){try{await rebuildClientCache();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(218,e)} try{paint();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(219,e)}}

/* ---------------------------------------------------------------
   2) MODULE (section)
   --------------------------------------------------------------- */
var host=document.createElement('section'); host.id='savModule'; host.className='svModule'; host.hidden=true; host.setAttribute('aria-label','SAV / Interventions');
(function place(){var mm=$('machineModule'); if(mm&&mm.parentNode) mm.parentNode.insertBefore(host,mm.nextSibling); else document.body.appendChild(host);})();
try{ if(typeof MODULES!=='undefined'&&MODULES.sav){ delete MODULES.sav.placeholder; MODULES.sav.view='sav'; MODULES.sav.open=function(){paint();}; MODULES.sav.crumbs=['SAV / Interventions']; } }catch(e){console.warn('[SAV] MODULES',e);}
(function(){var base=window.setContentView; if(typeof base!=='function') return; var w=function(view){var r=base.apply(this,arguments); host.hidden=(view!=='sav'); return r;}; w.__mgtSav=true; window.setContentView=w;})();
var ST={q:'',statut:'open',type:'',tech:'',client:'',from:'',to:'',sort:'dateDesc',limit:100,urg:false};
function lu(p){return '<svg class="svI" viewBox="0 0 24 24" aria-hidden="true" focusable="false">'+p+'</svg>';}
var IC={plus:lu('<path d="M5 12h14"/><path d="M12 5v14"/>'),search:lu('<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>'),wrench:lu('<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94z"/>'),
  print:lu('<path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6"/><rect x="6" y="14" width="12" height="8" rx="1"/>'),pdf:lu('<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/>'),xls:lu('<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M3 9h18"/><path d="M3 15h18"/><path d="M9 9v12"/><path d="M15 9v12"/>'),
  cal:lu('<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/>')};
var built=false;
function build(){
  host.innerHTML='<div class="svHead"><div><div class="svEyebrow">Module SAV</div><h2>SAV / Interventions <span class="svCount" id="svCount">0</span></h2><p class="svSub">Chaque intervention est liée à un client et à une machine du Parc. Elle apparaît aussi dans la fiche de la machine.</p></div>'
    +'<div class="svActions"><button type="button" class="svBtn svPrimary" data-sv="new">'+IC.plus+'<span>Nouvelle intervention</span></button><button type="button" class="svBtn" data-sv-ex="print" title="Imprimer la liste">'+IC.print+'<span>Imprimer</span></button><button type="button" class="svBtn" data-sv-ex="pdf" title="Exporter la liste en PDF">'+IC.pdf+'<span>PDF</span></button><button type="button" class="svBtn" data-sv-ex="xlsx" title="Exporter la liste en Excel">'+IC.xls+'<span>Excel</span></button></div></div>'
    +'<div class="svKpis" id="svKpis"></div>'
    +'<div class="svTools"><label class="svSearch">'+IC.search+'<span class="svSr">Rechercher une intervention</span><input type="search" id="svQ" placeholder="Client, machine, n° de série, technicien, description…" autocomplete="off"></label>'
    +'<label class="svField"><span>Statut</span><select id="svStatut"><option value="open">À faire (planifiées + en cours)</option><option value="">Tous</option>'+STATUTS.map(function(s){return '<option value="'+s[0]+'">'+s[1]+'</option>';}).join('')+'<option value="late">En retard</option></select></label>'
    +'<label class="svField"><span>Type</span><select id="svType"><option value="">Tous</option>'+TYPES.map(function(s){return '<option value="'+s[0]+'">'+s[1]+'</option>';}).join('')+'</select></label>'
    +'<label class="svField"><span>Technicien</span><select id="svTech"><option value="">Tous</option></select></label>'
    +'<label class="svField"><span>Client</span><select id="svClient"><option value="">Tous</option></select></label>'
    +'<label class="svField"><span>Du</span><input type="date" id="svFrom"></label><label class="svField"><span>Au</span><input type="date" id="svTo"></label>'
    +'<label class="svField"><span>Trier par</span><select id="svSort"><option value="dateDesc">Date (récentes d’abord)</option><option value="dateAsc">Date (anciennes d’abord)</option><option value="client">Client</option><option value="statut">Statut</option></select></label>'
    +'<button type="button" class="svBtn" id="svReset">Réinitialiser</button></div>'
    +'<div class="svResult" id="svResult" aria-live="polite"></div>'
    +'<div class="svTableWrap"><table class="svTable"><thead><tr><th>Date</th><th>Type</th><th>Client</th><th>Machine</th><th>Technicien</th><th>Statut</th><th>Demande / travaux</th></tr></thead><tbody id="svBody"></tbody></table></div>'
    +'<div class="svCards" id="svCards"></div><div class="svMoreRow"><button type="button" class="svBtn" id="svMore" hidden>Afficher plus</button></div>'
    +'<div class="svEmpty" id="svEmpty" hidden>'+IC.wrench+'<b>Aucune intervention</b><span>Créez la première avec « Nouvelle intervention », ou depuis la fiche d’une machine (module Parc machines).</span></div>'
    +'<details class="svCal" id="svCal"><summary>'+IC.cal+'<span>Actions « SAV » du calendrier <b id="svCalN">0</b></span></summary><p class="svHint">Ces actions restent dans le calendrier. Vous pouvez créer une intervention à partir de l’une d’elles pour la rattacher à une machine ; l’action n’est pas modifiée.</p><div id="svCalList"></div></details>';
  built=true;
  var on=function(id,ev,fn){var el=$(id); if(el) el.addEventListener(ev,fn);}, t=null;
  on('svQ','input',function(e){clearTimeout(t);t=setTimeout(function(){ST.q=e.target.value;ST.urg=false;ST.limit=100;paint();},150);});
  [['svStatut','statut'],['svType','type'],['svTech','tech'],['svClient','client'],['svFrom','from'],['svTo','to'],['svSort','sort']].forEach(function(x){on(x[0],'change',function(e){ST[x[1]]=e.target.value;ST.urg=false;ST.limit=100;paint();});});
  on('svReset','click',function(){Object.assign(ST,{q:'',statut:'open',type:'',tech:'',client:'',from:'',to:'',sort:'dateDesc',limit:100,urg:false});paint();});
  on('svMore','click',function(){ST.limit+=200;paint();});
  host.addEventListener('click',function(e){
    if(e.target.closest('[data-sv="new"]')){openForm({});return;}
    var ex=e.target.closest('[data-sv-ex]'); if(ex){runExport(ex.getAttribute('data-sv-ex'));return;}
    var fa=e.target.closest('[data-sv-from-action]'); if(fa){fromAction(fa.getAttribute('data-sv-from-action'));return;}
    var o=e.target.closest('[data-sv-open]'); if(o){openFiche(o.getAttribute('data-sv-cid'),o.getAttribute('data-sv-open'));return;}
  });
  host.addEventListener('keydown',function(e){var o=e.target.closest&&e.target.closest('[data-sv-open]'); if(o&&(e.key==='Enter'||e.key===' ')){e.preventDefault();openFiche(o.getAttribute('data-sv-cid'),o.getAttribute('data-sv-open'));}});
}
function filtered(rows){
  var q=nrm(ST.q);
  var out=rows.filter(function(x){var iv=x.iv;
    if(ST.statut==='open'&&!(iv.statut==='planifiee'||iv.statut==='en_cours')) return false;
    if(ST.statut==='late'&&!late(iv)) return false;
    if(ST.statut&&ST.statut!=='open'&&ST.statut!=='late'&&iv.statut!==ST.statut) return false;
    if(ST.type&&iv.type!==ST.type) return false;
    if(ST.tech&&nrm(iv.technicien)!==nrm(ST.tech)) return false;
    if(ST.client&&x.cid!==ST.client) return false;
    if(ST.from&&(iv.date||'')<ST.from) return false;
    if(ST.to&&(iv.date||'')>ST.to) return false;
    if(q&&nrm([x.client,x.ville,x.mlabel,(x.ms||[x.m]).map(function(mm){return mm?[mm.serial,mm.model,mm.marque].join(' '):'';}).join(' '),iv.devis&&(iv.devis.ref||iv.devis.offerId),iv.technicien,iv.demande,iv.diagnostic,iv.travaux,typeLabel(iv),iv.id].join(' ')).indexOf(q)<0) return false;
    return true;});
  var so={planifiee:0,en_cours:1,terminee:2,annulee:3};
  out.sort(function(a,b){if(ST.sort==='dateAsc')return (a.iv.date||'')<(b.iv.date||'')?-1:1; if(ST.sort==='client')return nrm(a.client)<nrm(b.client)?-1:nrm(a.client)>nrm(b.client)?1:((a.iv.date||'')<(b.iv.date||'')?1:-1);
    if(ST.sort==='statut')return (so[a.iv.statut]-so[b.iv.statut])||((a.iv.date||'')<(b.iv.date||'')?1:-1); return (a.iv.date||'')<(b.iv.date||'')?1:(a.iv.date||'')>(b.iv.date||'')?-1:0;});
  return out;
}
function stBadge(iv){return '<span class="svSt svSt-'+esc(iv.statut)+(late(iv)?' svLate':'')+'">'+esc(late(iv)?'En retard':lab(STATUTS,iv.statut))+'</span>'+(iv.priorite==='urgente'?' <span class="svUrg">Urgent</span>':'')+(iv.factureId?' <span class="svFact" title="Facture '+esc(iv.invoiceRef||'')+'">Facturée</span>':'');}
function short(t,n){t=String(t||'').replace(/\s+/g,' ').trim();return t.length>n?t.slice(0,n-1)+'…':t;}
function paint(){
  if(!built) build();
  var rows=all(), t=today(), m0=t.slice(0,7);
  $('svCount').textContent=rows.length;
  var open=rows.filter(function(x){return x.iv.statut==='planifiee'||x.iv.statut==='en_cours';}).length, lt=rows.filter(function(x){return late(x.iv);}).length, done=rows.filter(function(x){return x.iv.statut==='terminee'&&(x.iv.dateFin||x.iv.date||'').slice(0,7)===m0;}).length, urg=rows.filter(function(x){return x.iv.priorite==='urgente'&&(x.iv.statut==='planifiee'||x.iv.statut==='en_cours');}).length;
  $('svKpis').innerHTML='<button type="button" class="svKpi" data-kpi="open"><span>À faire</span><b>'+open+'</b><small>planifiées et en cours</small></button><button type="button" class="svKpi'+(lt?' svKpiBad':'')+'" data-kpi="late"><span>En retard</span><b>'+lt+'</b><small>date dépassée, non commencées</small></button><button type="button" class="svKpi'+(urg?' svKpiWarn':'')+'" data-kpi="urg"><span>Urgentes</span><b>'+urg+'</b><small>à faire</small></button><button type="button" class="svKpi" data-kpi="done"><span>Terminées ce mois</span><b>'+done+'</b><small>'+esc(new Date().toLocaleDateString('fr-FR',{month:'long',year:'numeric'}))+'</small></button>';
  $('svKpis').querySelectorAll('[data-kpi]').forEach(function(b){b.onclick=function(){var k=b.getAttribute('data-kpi'); Object.assign(ST,{statut:k==='done'?'terminee':k==='late'?'late':'open',q:'',type:'',tech:'',client:'',from:k==='done'?m0+'-01':'',to:'',limit:100}); if(k==='urg')ST.q=''; ST.urg=(k==='urg'); paint();};});
  var techs={}; rows.forEach(function(x){if(x.iv.technicien)techs[nrm(x.iv.technicien)]=x.iv.technicien;}); var ts=$('svTech'), cs=$('svClient');
  ts.innerHTML='<option value="">Tous</option>'+Object.keys(techs).sort().map(function(k){return '<option value="'+esc(techs[k])+'">'+esc(techs[k])+'</option>';}).join('');
  var cl={}; rows.forEach(function(x){cl[x.cid]=x.client;}); cs.innerHTML='<option value="">Tous</option>'+Object.keys(cl).sort(function(a,b){return nrm(cl[a])<nrm(cl[b])?-1:1;}).map(function(k){return '<option value="'+esc(k)+'">'+esc(cl[k])+'</option>';}).join('');
  [['svQ','q'],['svStatut','statut'],['svType','type'],['svTech','tech'],['svClient','client'],['svFrom','from'],['svTo','to'],['svSort','sort']].forEach(function(x){var el=$(x[0]); if(el&&el.value!==ST[x[1]]) el.value=ST[x[1]];});
  var list=filtered(rows); if(ST.urg) list=list.filter(function(x){return x.iv.priorite==='urgente';});
  var shown=list.slice(0,ST.limit);
  $('svResult').innerHTML='<b>'+list.length+'</b> intervention'+(list.length>1?'s':'')+(list.length>shown.length?' · '+shown.length+' affichées':'');
  var rowAttr=function(x){return ' tabindex="0" data-sv-open="'+esc(x.iv.id)+'" data-sv-cid="'+esc(x.cid)+'"';};
  $('svBody').innerHTML=shown.map(function(x){var iv=x.iv;return '<tr'+rowAttr(x)+' class="'+(late(iv)?'svRowLate':iv.priorite==='urgente'&&iv.statut!=='terminee'&&iv.statut!=='annulee'?'svRowUrg':'')+'"><td class="svNowrap">'+esc(frDate(iv.date))+'</td><td>'+esc(typeLabel(iv))+'</td><td><b>'+esc(x.client)+'</b>'+(x.ville?'<div class="svMuted">'+esc(x.ville)+'</div>':'')+'</td><td>'+esc(x.mlabel)+(x.mGone?' <span class="svWarnTxt">(retirée)</span>':'')+'</td><td>'+(iv.technicien?esc(iv.technicien):'<span class="svMuted">—</span>')+'</td><td>'+stBadge(iv)+'</td><td>'+esc(short(iv.travaux||iv.demande||iv.diagnostic,90))+'</td></tr>';}).join('');
  $('svCards').innerHTML=shown.map(function(x){var iv=x.iv;return '<article class="svCard'+(late(iv)?' svRowLate':'')+'"'+rowAttr(x)+'><div class="svCardTop"><b>'+esc(typeLabel(iv))+'</b><span>'+esc(frDate(iv.date))+'</span></div><div class="svCardCli">'+esc(x.client)+(x.ville?' · '+esc(x.ville):'')+'</div><div class="svCardM">'+esc(x.mlabel)+'</div><div class="svCardFoot">'+stBadge(iv)+(iv.technicien?'<span class="svMuted">'+esc(iv.technicien)+'</span>':'')+'</div>'+(iv.demande||iv.travaux?'<div class="svCardTxt">'+esc(short(iv.travaux||iv.demande,120))+'</div>':'')+'</article>';}).join('');
  $('svMore').hidden=list.length<=shown.length; if(!$('svMore').hidden)$('svMore').textContent='Afficher plus ('+(list.length-shown.length)+' restantes)';
  var none=!rows.length; $('svEmpty').hidden=!none; host.querySelector('.svTableWrap').hidden=none||!list.length; $('svCards').hidden=none||!list.length;
  host.querySelectorAll('[data-sv="new"]').forEach(function(b){b.hidden=!can('create');}); host.querySelectorAll('[data-sv-ex]').forEach(function(b){b.hidden=!can('export')||none;});
  paintCal(rows);
}
/* actions SAV du calendrier (lecture seule) */
function calActions(){var r=[];try{(allPlanningActions()||[]).forEach(function(a){var cat=window.MGT_CAL_CAT?MGT_CAL_CAT.of(a):(/sav|interv|depann|maint/i.test(a.type||'')?'sav':''); if(cat==='sav'&&a.client) r.push(a);});}catch(e){globalThis.__mgtC&&globalThis.__mgtC(220,e)} return r;}
function paintCal(rows){var used={}; rows.forEach(function(x){if(x.iv.sourceActionId)used[x.iv.sourceActionId]=1;});
  var acts=calActions().filter(function(a){return !used[a.eventId];}).sort(function(a,b){return String(b.date||'')<String(a.date||'')?-1:1;});
  $('svCalN').textContent=acts.length; $('svCal').hidden=!acts.length;
  $('svCalList').innerHTML=acts.slice(0,50).map(function(a){return '<div class="svCalRow"><div><b>'+esc(frDate(String(a.date||'').slice(0,10)))+'</b> · '+esc(a.client[F('name')]||'')+'<div class="svMuted">'+esc(a.type||'SAV')+(a.objective?' — '+esc(short(a.objective,90)):'')+'</div></div>'+(can('create')?'<button type="button" class="svBtn" data-sv-from-action="'+esc(a.eventId)+'">Créer l’intervention</button>':'')+'</div>';}).join('')+(acts.length>50?'<p class="svHint">'+(acts.length-50)+' autre(s) action(s) non affichée(s).</p>':'');}
function fromAction(eid){var a=calActions().find(function(x){return String(x.eventId)===String(eid);}); if(!a) return;
  var d=String(a.date||'').slice(0,10); openForm({cid:String(a.client[F('id')]),preset:{type:/install/i.test(a.type||'')?'installation':/maint/i.test(a.type||'')?'maintenance':'depannage',date:/^\d{4}-\d{2}-\d{2}$/.test(d)?d:today(),demande:a.objective||'',technicien:a.commercial||'',statut:/fait|termin|realis/i.test(a.status||'')?'terminee':'planifiee',sourceActionId:String(a.eventId)}});}

/* ---------------------------------------------------------------
   3) FENETRE : fiche intervention et formulaire
   --------------------------------------------------------------- */
var modal=document.createElement('div'); modal.id='svModal'; modal.className='svModal'; modal.hidden=true; modal.setAttribute('role','dialog'); modal.setAttribute('aria-modal','true'); modal.setAttribute('aria-labelledby','svmTitle');
modal.innerHTML='<div class="svBox"><div class="svmHead"><div><div class="svEyebrow">SAV / Interventions</div><h2 id="svmTitle">Intervention</h2><div class="svmSub" id="svmSub"></div></div><button type="button" class="svClose" data-svm="close" aria-label="Fermer" title="Fermer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button></div><div class="svmBody" id="svmBody"></div><div class="svmFoot" id="svmFoot"></div></div>';
document.body.appendChild(modal);
var ctx=null, lastFocus=null;
function show(){if(modal.hidden)lastFocus=document.activeElement; modal.hidden=false; document.body.classList.add('svOpen'); setTimeout(function(){var f=modal.querySelector('[data-autofocus]')||modal.querySelector('.svClose'); if(f) try{f.focus({preventScroll:true});}catch(e){globalThis.__mgtC&&globalThis.__mgtC(221,e)}},30);}
function hide(){modal.hidden=true; document.body.classList.remove('svOpen'); var back=ctx&&ctx.back; ctx=null; if(back&&MM()){MM().openFiche(back.cid,back.mid);return;} if(lastFocus&&lastFocus.focus) try{lastFocus.focus({preventScroll:true});}catch(e){globalThis.__mgtC&&globalThis.__mgtC(222,e)}}
modal.addEventListener('click',function(e){if(e.target===modal){hide();return;} var mb=e.target.closest('[data-svm-mach]'); if(mb&&ctx&&MM()){var cid0=ctx.cid; ctx.back=null; hide(); MM().openFiche(cid0,mb.getAttribute('data-svm-mach')); return;} var b=e.target.closest('[data-svm]'); if(b) act(b.getAttribute('data-svm'));});
document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!modal.hidden){e.stopPropagation();hide();}},true);
function row(l,v,cls){return '<div class="svmRow'+(cls?' '+cls:'')+'"><span>'+esc(l)+'</span><b>'+(v==null||v===''?'<i class="svMuted">—</i>':v)+'</b></div>';}
function find(cid,id){var c=clientById(cid); if(!c) return null; var iv=listOf(c).find(function(x){return x.id===id;}); if(!iv) return null; var ids=midsOf(iv); return {c:c,iv:iv,m:machineOf(c,iv.machineId),mids:ids,ms:ids.map(function(k){return machineOf(c,k);})};}
function mLab(r,id){var i=r.mids.indexOf(id), m=i>=0?r.ms[i]:null; return m?machineLabel(m):((r.iv.machineLabels||{})[id]||(id===r.iv.machineId?r.iv.machineLabel:'')||id||'');}
function machinesTxt(r){return r.mids.map(function(id){return mLab(r,id);}).join(' + ');}
function factTxt(iv){return isForfait(iv)?'Forfait main-d’œuvre — devis '+(iv.devis.ref||iv.devis.offerId||'')+' : '+money(Number(iv.devis.montant)||0)+' HT':'Au détail (pièces et main-d’œuvre)';}
function openFiche(cid,id,back){
  var r=find(cid,id); if(!r){say('Intervention introuvable.');return;}
  var iv=r.iv, c=r.c; ctx={mode:'view',cid:String(cid),id:id,back:back||null};
  if(!MM()||document.getElementById('mchModal')&&!document.getElementById('mchModal').hidden){try{document.getElementById('mchModal').hidden=true;document.body.classList.remove('mchOpen');}catch(e){globalThis.__mgtC&&globalThis.__mgtC(223,e)}}
  $('svmTitle').textContent=typeLabel(iv)+' — '+frDate(iv.date);
  $('svmSub').innerHTML=esc(c[F('name')]||'')+' · '+esc(r.mids.length>1?r.mids.length+' machines':(r.m?machineLabel(r.m):(iv.machineLabel||'')))+' · <span class="svId">'+esc(iv.id)+'</span>';
  var hist=(iv.historique||[]).slice().reverse();
  $('svmBody').innerHTML='<div class="svmGrid">'+row('Statut',stBadge(iv))+row('Type',esc(typeLabel(iv)))+row('Technicien',esc(iv.technicien))
    +row('Date',esc(frDate(iv.date)))+row('Date de fin',esc(frDate(iv.dateFin)))+row('Durée',iv.duree?esc(String(iv.duree).replace('.',','))+' h':'')
    +row('Client',esc(c[F('name')]||'')+(c[F('city')]?' · '+esc(c[F('city')]):''))+(r.mids.length>1?row('Machines ('+r.mids.length+')','<ul class="svMList">'+r.mids.map(function(id,i){var m=r.ms[i];return '<li>'+(m&&MM()?'<button type="button" class="svLinkBtn" data-svm-mach="'+esc(id)+'">'+esc(machineLabel(m))+'</button>':esc(mLab(r,id))+' <span class="svWarnTxt">(retirée de la fiche)</span>')+(i===0?' <span class="svMuted">· principale</span>':'')+'</li>';}).join('')+'</ul>','svWide')
      :row('Machine',r.m?esc(machineLabel(r.m))+(r.m.statut&&MM()?' · '+esc(MM().statutLabel(r.m.statut)):''):esc(iv.machineLabel||'')+' <span class="svWarnTxt">(retirée de la fiche)</span>','svWide2'))
    +row('Facturation',esc(factTxt(iv)),'svWide2')
    +row('Demande / motif',esc(iv.demande).replace(/\n/g,'<br>'),'svWide')+row('Diagnostic',esc(iv.diagnostic).replace(/\n/g,'<br>'),'svWide')+row('Travaux réalisés',esc(iv.travaux).replace(/\n/g,'<br>'),'svWide')+'</div>'
    +piecesHtml(iv,r)+docsHtml(c,iv)
    +'<section class="svmHist"><h3>Journal</h3><ol>'+hist.map(function(h){return '<li><time>'+esc(new Date(h.ts).toLocaleString('fr-FR',{dateStyle:'short',timeStyle:'short'}))+'</time> <b>'+esc(({CREATION:'Création',MODIFICATION:'Modification',STATUT:'Statut',FACTURATION:'Facturation'})[h.action]||h.action)+'</b>'+(h.user?' · '+esc(h.user):'')+(h.detail?'<div>'+esc(h.detail)+'</div>':'')+'</li>';}).join('')+'</ol></section>';
  var quick='';
  if(can('edit')){ if(iv.statut==='planifiee') quick+='<button type="button" class="svBtn" data-svm="start">Démarrer</button>'; if(iv.statut==='planifiee'||iv.statut==='en_cours') quick+='<button type="button" class="svBtn svOkBtn" data-svm="finish">Terminer</button>'; }
  $('svmFoot').innerHTML=(r.m&&MM()?'<button type="button" class="svBtn" data-svm="machine">Fiche machine</button>':'')+'<button type="button" class="svBtn" data-svm="client">Fiche client</button>'+quick
    +(can('delete')?'<button type="button" class="svBtn svDanger" data-svm="delete">Supprimer</button>':'')+(can('edit')?'<button type="button" class="svBtn svPrimary" data-svm="edit" data-autofocus>Modifier</button>':'');
  show();
}
function piecesHtml(iv,r){var P=iv.pieces||[], fo=isForfait(iv); if(!P.length&&!fo) return ''; var B=billLines(iv), t=totalsOf(B), rem=B.some(function(l){return Number(l.remise)>0;}), multi=r&&r.mids.length>1;
  var rowOf=function(l,off){var cl=LN?LN.calcLine(l):{total:0};return '<tr'+(off?' class="svOff"':'')+(l.forfait?' class="svForfaitRow"':'')+'><td>'+esc(l.reference||'—')+'</td><td>'+esc(l.designation)+(off?'<div class="svMuted">Comprise dans le forfait : non facturée</div>':'')+(LN&&LN.isService&&LN.isService(l)?'<div class="svMuted">Service : hors calcul de marge</div>':'')+'</td>'+(multi?'<td>'+(l.forfait||isMOLine(l)?'<span class="svMuted">Toutes</span>':esc(mLab(r,l.machineId&&r.mids.indexOf(l.machineId)>=0?l.machineId:r.mids[0])))+'</td>':'')+'<td class="n">'+esc(String(l.quantite).replace('.',','))+'</td><td class="n">'+money(l.prixVente)+'</td>'+(rem?'<td class="n">'+(l.remise?esc(String(l.remise).replace('.',','))+' %':'—')+'</td>':'')+'<td class="n"><b>'+(off?'—':money(cl.total))+'</b></td></tr>';};
  var body=(fo?[rowOf(forfaitLine(iv),false)]:[]).concat(P.map(function(l){return rowOf(l,fo&&isMOLine(l));})).join('');
  return '<section class="svmPieces"><h3>'+(fo?'Forfait et pièces':'Pièces remplacées et main-d’œuvre')+' <span class="svCount">'+(P.length+(fo?1:0))+'</span></h3><div class="svmPTWrap"><table class="svmPT"><thead><tr><th>Référence</th><th>Désignation</th>'+(multi?'<th>Machine</th>':'')+'<th class="n">Qté</th><th class="n">PU HT</th>'+(rem?'<th class="n">Remise</th>':'')+'<th class="n">Total HT</th></tr></thead><tbody>'
    +body+'</tbody></table></div><div class="svmTot"><span>Total HT <b>'+money(t.totalHT)+'</b></span>'+(t.nb?'<span class="svmInt" title="Information interne">Coût d’achat '+money(t.cout)+' · Marge '+money(t.marge)+(t.tauxMarge!=null?' ('+String(t.tauxMarge).replace('.',',')+' %)':'')+(t.sansPrixAchat?' · '+t.sansPrixAchat+' ligne(s) sans prix d’achat':'')+(t.services?' · '+t.services+' service(s) hors marge':'')+'</span>':'')+'</div></section>';}
function invOf(c,iv){if(!iv||!iv.factureId) return null; return (Array.isArray(c.Factures)?c.Factures:[]).find(function(f){return String(f.id)===String(iv.factureId);})||null;}
function docsHtml(c,iv){var f=invOf(c,iv), b='';
  if(can('export')) b+='<button type="button" class="svBtn" data-svm="bonClient">Bon d’intervention (client)</button><button type="button" class="svBtn" data-svm="bonInterne">Bon interne (coûts)</button>';
  if(f) b+='<span class="svInv">Facturée : <b>'+esc(f.number)+'</b> du '+esc(frDate(f.date))+' · '+money(Number(f.amount))+'</span><button type="button" class="svBtn" data-svm="invoice">Voir la facture</button>';
  else if(iv.factureId) b+='<span class="svInv">Facture '+esc(iv.invoiceRef||'')+' (introuvable dans la fiche)</span>';
  else if(((iv.pieces||[]).length||isForfait(iv))&&canBill()) b+='<button type="button" class="svBtn svPrimary" data-svm="convert">Convertir en facture</button>';
  return b?'<section class="svmDocs"><h3>Documents</h3><div class="svmDocsRow">'+b+'</div></section>':'';}
function canBill(){try{return can('edit')&&(typeof window.CRM_CAN!=='function'||window.CRM_CAN('billing','create'));}catch(e){return true;}}
function sel(id,opts,v){return '<select id="'+id+'">'+opts.map(function(o){return '<option value="'+esc(o[0])+'"'+(String(v)===String(o[0])?' selected':'')+'>'+esc(o[1])+'</option>';}).join('')+'</select>';}
function fld(label,html,cls,req){return '<label class="svF'+(cls?' '+cls:'')+'"><span>'+esc(label)+(req?' <em>*</em>':'')+'</span>'+html+'</label>';}
function machineOptions(cid,v){var c=clientById(cid); var L=c&&MM()?MM().withIds(c).filter(function(m){return m&&(m.commercial||m.model||m.serial||m.year);}):[];
  return '<option value="">'+(cid?(L.length?'Choisir la machine…':'Aucune machine chez ce client'):'Choisissez d’abord le client')+'</option>'+L.map(function(m){return '<option value="'+esc(m.id)+'"'+(m.id===v?' selected':'')+'>'+esc(machineLabel(m)+(m.year?' · '+m.year:''))+'</option>';}).join('');}
function clientOpts(v){return '<option value="">Choisir le client…</option>'+clients().map(function(c){return [String(c[F('id')]),String(c[F('name')]||'Sans nom')+(c[F('city')]?' — '+c[F('city')]:'')];}).sort(function(a,b){return nrm(a[1])<nrm(b[1])?-1:1;}).map(function(x){return '<option value="'+esc(x[0])+'"'+(x[0]===v?' selected':'')+'>'+esc(x[1])+'</option>';}).join('');}
/* V4.6.9S : devis (offres du module Offres) utilisables pour un forfait main-d'oeuvre */
function offersOf(c){return Array.isArray(c&&c.Offres)?c.Offres:[];}
function offerRefOf(c,o,i){try{if(typeof offerReference==='function') return offerReference(c,o,i);}catch(e){globalThis.__mgtC&&globalThis.__mgtC(224,e)} return String(o&&o.offerId||('OF-'+(i+1)));}
function offerAmount(o){var L=Array.isArray(o&&o.lignes)?o.lignes:[]; if(L.length&&LN) return LN.calcTotals(L).totalHT; var n=Number(String(o&&o.amount==null?'':o.amount).replace(/\s/g,'').replace(',','.')); return isFinite(n)?n:null;}
function offerInvoice(c,o){try{if(window.MGT_CONVERSION&&typeof MGT_CONVERSION.linkedInvoice==='function') return MGT_CONVERSION.linkedInvoice(c,o);}catch(e){globalThis.__mgtC&&globalThis.__mgtC(225,e)} return o&&o.factureId?{number:o.invoiceRef||''}:null;}
function offerFind(c,dv){var L=offersOf(c), k=-1; if(!dv) return null; if(dv.offerId) k=L.findIndex(function(o){return String(o.offerId||'')===String(dv.offerId);}); if(k<0&&dv.index!=null&&L[dv.index]&&offerRefOf(c,L[dv.index],dv.index)===dv.ref) k=dv.index; return k<0?null:{o:L[k],index:k,ref:offerRefOf(c,L[k],k)};}
function devisOptions(cid,cur,ivId){var c=clientById(cid); if(!c) return '<option value="">Choisissez d’abord le client</option>';
  var used={}; listOf(c).forEach(function(x){if(x.id!==ivId&&isForfait(x)&&!x.factureId) used[x.devis.offerId||('#'+x.devis.index)]=x.id;});
  var opts=offersOf(c).map(function(o,i){var ref=offerRefOf(c,o,i), key=o.offerId||('#'+i), isCur=cur&&(cur.offerId?String(cur.offerId)===String(o.offerId||''):cur.index===i);
    if(!isCur&&(String(o.validation||'').toUpperCase()==='REFUSE'||offerInvoice(c,o)||used[key])) return '';
    var a=offerAmount(o); return '<option value="'+i+'"'+(isCur?' selected':'')+' data-amount="'+(a==null?'':a)+'">'+esc(ref+(o.sentDate?' du '+frDate(o.sentDate):'')+(a!=null?' — '+money(a)+' HT':'')+(o.machine?' — '+short(o.machine,40):''))+'</option>';}).join('');
  return '<option value="">'+(opts?'Choisir le devis (offre)…':'Aucune offre disponible pour ce client')+'</option>'+opts;}
function moreMachines(cid,main,checked){var c=clientById(cid); var L=c&&MM()?MM().withIds(c).filter(function(m){return m&&m.id!==main&&(m.commercial||m.model||m.serial||m.year);}):[];
  if(!cid||!main) return '<p class="svHint">Choisissez d’abord la machine principale.</p>';
  if(!L.length) return '<p class="svHint">Aucune autre machine chez ce client.</p>';
  return L.map(function(m){return '<label class="svChk"><input type="checkbox" value="'+esc(m.id)+'"'+(checked.indexOf(m.id)>=0?' checked':'')+'><span>'+esc(machineLabel(m)+(m.year?' · '+m.year:''))+'</span></label>';}).join('');}
function chosenMachines(){var ms=$('svF_machine'); var main=ms?ms.value:''; if(!main) return []; var more=[].slice.call(document.querySelectorAll('#svF_more input[type=checkbox]:checked')).map(function(x){return x.value;}).filter(function(v){return v&&v!==main;}); return [main].concat(more.filter(function(v,i){return more.indexOf(v)===i;}));}
/* affectation des pieces a une machine (si plusieurs machines) */
function paintAssign(){var box=$('svAssign'); if(!box||!lnEd) return; var ids=chosenMachines(), cid=ctx&&ctx.cid||(($('svF_client')||{}).value)||''; var c=clientById(cid);
  var parts=lnEd.rawLines().filter(function(l){return !isMOLine(l);});
  if(ids.length<2||!parts.length){box.hidden=true; box.innerHTML=''; return;}
  var lab=function(id){var m=machineOf(c,id); return m?machineLabel(m):id;};
  box.hidden=false;
  box.innerHTML='<h4>Affectation des pièces aux machines</h4><p class="svHint">La main-d’œuvre reste commune à l’intervention. Chaque pièce est rattachée à une machine (historique de la machine).</p>'
    +parts.map(function(l,i){var v=ids.indexOf(l.machineId)>=0?l.machineId:ids[0]; return '<label class="svAsg"><span>'+esc((l.reference?l.reference+' — ':'')+(l.designation||'Ligne '+(i+1)))+'</span><select data-sv-asg="'+i+'"'+(ctx&&ctx.locked?' disabled':'')+'>'+ids.map(function(id){return '<option value="'+esc(id)+'"'+(id===v?' selected':'')+'>'+esc(lab(id))+'</option>';}).join('')+'</select></label>';}).join('');
  box.querySelectorAll('[data-sv-asg]').forEach(function(sl){sl.addEventListener('change',function(){var p=lnEd.rawLines().filter(function(l){return !isMOLine(l);})[Number(sl.getAttribute('data-sv-asg'))]; if(p) p.machineId=sl.value;});});}
function openForm(o){
  o=o||{}; var isNew=!o.id, r=isNew?null:find(o.cid,o.id);
  if(!can(isNew?'create':'edit')){MGT_DLG.informer('Droit insuffisant : vous ne pouvez pas '+(isNew?'créer':'modifier')+' d’intervention.');return;}
  if(!isNew&&!r){say('Intervention introuvable.');return;}
  if(document.getElementById('mchModal')&&!document.getElementById('mchModal').hidden){document.getElementById('mchModal').hidden=true;document.body.classList.remove('mchOpen');}
  var iv=r?r.iv:Object.assign({type:'depannage',statut:'planifiee',priorite:'normale',date:today()},o.preset||{}); var cid=r?String(o.cid):String(o.cid||'');
  ctx={mode:'form',isNew:isNew,cid:cid,id:o.id||null,back:o.back||(ctx&&ctx.back)||null,sourceActionId:iv.sourceActionId||null};
  var techs={}; all().forEach(function(x){if(x.iv.technicien)techs[x.iv.technicien]=1;});
  $('svmTitle').textContent=isNew?'Nouvelle intervention':'Modifier l’intervention';
  $('svmSub').innerHTML=isNew?'Client, machine, type et date sont obligatoires.':esc(r.c[F('name')]||'')+' · <span class="svId">'+esc(iv.id)+'</span>';
  $('svmBody').innerHTML='<form id="svForm" class="svForm" novalidate>'
    +fld('Client',isNew&&!o.lockClient?'<select id="svF_client" data-autofocus>'+clientOpts(cid)+'</select>':'<input id="svF_clientName" value="'+esc((clientById(cid)||{})[F('name')]||'')+'" disabled>','svW2',true)
    +fld('Machine','<select id="svF_machine"'+(isNew&&o.lockClient?' data-autofocus':'')+'>'+machineOptions(cid,o.mid||iv.machineId)+'</select>','svW2',true)
    +'<fieldset class="svWide svMore"><legend>Autres machines concernées <span class="svMuted">(facultatif : intervention sur plusieurs machines)</span></legend><div id="svF_more" class="svChkList"></div></fieldset>'
    +fld('Type',sel('svF_type',TYPES,iv.type),'',true)+fld('Précisez (type « Autre »)','<input id="svF_typeAutre" value="'+esc(iv.typeAutre||'')+'">','svAutre')
    +fld('Statut',sel('svF_statut',STATUTS,iv.statut))+fld('Priorité',sel('svF_priorite',[['normale','Normale'],['urgente','Urgente']],iv.priorite||'normale'))
    +fld('Date','<input type="date" id="svF_date" value="'+esc(iv.date||'')+'">','',true)+fld('Date de fin','<input type="date" id="svF_dateFin" value="'+esc(iv.dateFin||'')+'">')
    +fld('Technicien','<input id="svF_technicien" list="svTechList" value="'+esc(iv.technicien||'')+'"><datalist id="svTechList">'+Object.keys(techs).map(function(t){return '<option value="'+esc(t)+'">';}).join('')+'</datalist>')
    +fld('Durée (heures)','<input id="svF_duree" inputmode="decimal" value="'+esc(iv.duree==null?'':String(iv.duree).replace('.',','))+'" placeholder="ex. 2,5">')
    +fld('Facturation',sel('svF_fact',[['detail','Au détail (pièces et main-d’œuvre)'],['forfait','Forfait main-d’œuvre (suite à un devis)']],isForfait(iv)?'forfait':'detail'),'svW2')
    +'<div class="svWide svForfait" id="svForfaitBox" hidden>'+fld('Devis accepté (offre)','<select id="svF_devis">'+devisOptions(cid,iv.devis,iv.id)+'</select>','svW2',true)+fld('Montant du forfait HT (€)','<input id="svF_forfait" inputmode="decimal" value="'+esc(isForfait(iv)?String(iv.devis.montant).replace('.',','):'')+'">','',true)
      +'<p class="svHint svWide">Le forfait remplace la main-d’œuvre : la facture comprendra la ligne « Forfait main-d’œuvre » et les pièces remplacées. Les lignes de main-d’œuvre saisies ci-dessous ne sont pas facturées. Montant repris du devis, modifiable.</p></div>'
    +fld('Demande / motif','<textarea id="svF_demande" rows="2">'+esc(iv.demande||'')+'</textarea>','svWide')
    +fld('Diagnostic','<textarea id="svF_diagnostic" rows="2">'+esc(iv.diagnostic||'')+'</textarea>','svWide')
    +fld('Travaux réalisés','<textarea id="svF_travaux" rows="3">'+esc(iv.travaux||'')+'</textarea>','svWide')
    +'<section class="svWide svPieces" id="svPiecesHost"><div class="svPiecesHead"><h3>Pièces remplacées et main-d’œuvre</h3><button type="button" class="svBtn" data-svm="addMO">Ajouter la main-d’œuvre</button></div><p class="svHint" id="svPiecesLock" hidden></p></section>'
    +(isNew?'<p class="svHint svWide" id="svNoMachine" hidden>Ce client n’a pas encore de machine. <button type="button" class="svLinkBtn" data-svm="addMachine">Ajouter une machine</button></p>':'')
    +'<div class="svMsg" id="svMsg" role="alert" hidden></div></form>';
  $('svmFoot').innerHTML='<button type="button" class="svBtn" data-svm="'+(isNew?'close':'back')+'">Annuler</button><button type="button" class="svBtn svPrimary" data-svm="save">Enregistrer</button>';
  var ph=$('svPiecesHost'); if(lnEd&&ph){ph.appendChild(lnBox); var asg=document.createElement('div'); asg.id='svAssign'; asg.className='svAssign'; asg.hidden=true; ph.appendChild(asg); lnEd.clearSearch(); lnEd.setLines(iv.pieces||[]); var locked=!!iv.factureId; lnEd.setReadOnly(locked); var lk=$('svPiecesLock'); lk.hidden=!locked; lk.textContent=locked?'Intervention facturée ('+(iv.invoiceRef||'')+') : les pièces sont figées.':''; var mo=ph.querySelector('[data-svm="addMO"]'); if(mo) mo.hidden=locked;} else if(ph){ph.hidden=true;}
  ctx.locked=!!iv.factureId;
  var cs=$('svF_client'), ms=$('svF_machine'), ty=$('svF_type'), fa=$('svF_fact'), dv=$('svF_devis'), fm=$('svF_forfait'), moreSel=midsOf(iv).slice(1);
  var syncMore=function(){var cv=cs?cs.value:cid; var keep=[].slice.call(document.querySelectorAll('#svF_more input[type=checkbox]:checked')).map(function(x){return x.value;}); $('svF_more').innerHTML=moreMachines(cv,ms.value,moreSel.concat(keep)); moreSel=[]; paintAssign();};
  var syncM=function(){var cv=cs?cs.value:cid; ms.innerHTML=machineOptions(cv,ms.value); var nm=$('svNoMachine'); if(nm){var c=clientById(cv); nm.hidden=!(cv&&c&&MM()&&!MM().withIds(c).some(function(m){return m&&(m.commercial||m.model||m.serial||m.year);}));} syncMore();};
  var syncD=function(){var cv=cs?cs.value:cid; var cur=dv.value; dv.innerHTML=devisOptions(cv,isForfait(iv)&&cv===cid?iv.devis:null,iv.id); if(cur&&dv.querySelector('option[value="'+cur+'"]')) dv.value=cur;};
  var syncF=function(){$('svForfaitBox').hidden=fa.value!=='forfait';};
  if(cs) cs.addEventListener('change',function(){syncM(); syncD();}); ms.addEventListener('change',syncMore); $('svF_more').addEventListener('change',paintAssign); syncM();
  fa.addEventListener('change',syncF); syncF();
  dv.addEventListener('change',function(){var op=dv.options[dv.selectedIndex]; var a=op&&op.getAttribute('data-amount'); if(a) fm.value=String(Math.round(Number(a)*100)/100).replace('.',',');});
  if(ctx.locked){fa.disabled=true; dv.disabled=true; fm.disabled=true;}
  var syncT=function(){var a=host.ownerDocument.querySelector('.svAutre'); if(a) a.hidden=ty.value!=='autre';}; ty.addEventListener('change',syncT); syncT();
  $('svForm').addEventListener('submit',function(e){e.preventDefault();act('save');});
  show();
}
function msg(t){var b=$('svMsg'); if(b){b.textContent=t; b.hidden=!t;}}
async function save(){
  var g=function(id){var el=$(id); return el?String(el.value||'').trim():'';};
  var cid=ctx.isNew?(g('svF_client')||ctx.cid):ctx.cid;
  var v={machineId:g('svF_machine'),type:g('svF_type'),typeAutre:g('svF_typeAutre'),statut:g('svF_statut'),priorite:g('svF_priorite'),date:g('svF_date'),dateFin:g('svF_dateFin'),technicien:g('svF_technicien'),demande:g('svF_demande'),diagnostic:g('svF_diagnostic'),travaux:g('svF_travaux'),duree:g('svF_duree')};
  if(!cid){msg('Choisissez le client.');return;}
  if(!v.machineId){msg('Choisissez la machine concernée.');return;}
  if(!v.type){msg('Choisissez le type d’intervention.');return;}
  if(v.type==='autre'&&!v.typeAutre){msg('Précisez le type « Autre ».');return;}
  if(v.type!=='autre') v.typeAutre='';
  if(!/^\d{4}-\d{2}-\d{2}$/.test(v.date)){msg('La date est obligatoire.');return;}
  if(v.dateFin&&v.dateFin<v.date){msg('La date de fin est antérieure à la date de l’intervention.');return;}
  if(v.duree!==''){var d=Number(v.duree.replace(',','.')); if(!isFinite(d)||d<0||d>1000){msg('Durée invalide (en heures, ex. 2,5).');return;} v.duree=Math.round(d*100)/100;} else v.duree=null;
  if(v.statut==='terminee'&&!v.dateFin) v.dateFin=v.date;
  var c=clientById(cid), m=machineOf(c,v.machineId); if(!m){msg('Machine introuvable chez ce client.');return;}
  /* V4.6.9S : plusieurs machines */
  var ids=chosenMachines(); if(!ids.length||ids[0]!==v.machineId) ids=[v.machineId];
  var labs={}; for(var q=0;q<ids.length;q++){var mm=machineOf(c,ids[q]); if(!mm){msg('Machine introuvable chez ce client.');return;} labs[ids[q]]=machineLabel(mm);}
  v.machineIds=ids; v.machineLabels=labs; v.machineLabel=ids.map(function(k){return labs[k];}).join(' + ');
  /* V4.6.9S : facturation au forfait (devis) */
  if(!ctx.locked){var fmode=g('svF_fact')||'detail';
    if(fmode==='forfait'){var di=g('svF_devis'); if(di===''){msg('Choisissez le devis (offre) du forfait.');return;} var ol=offersOf(c), o=ol[Number(di)]; if(!o){msg('Devis introuvable.');return;}
      var mt=Number(g('svF_forfait').replace(/\s/g,'').replace(',','.')); if(!isFinite(mt)||mt<=0){msg('Montant du forfait invalide.');return;}
      var oi=offerInvoice(c,o), prev=ctx.id?find(cid,ctx.id):null, same=!!(prev&&isForfait(prev.iv)&&o.offerId&&String(prev.iv.devis.offerId||'')===String(o.offerId)); if(oi&&!same){msg('Ce devis est déjà facturé ('+(oi.number||'')+').');return;}
      v.facturation='forfait'; v.devis={offerId:o.offerId||'',ref:offerRefOf(c,o,Number(di)),index:Number(di),dateOffre:o.sentDate||'',montantDevis:offerAmount(o),montant:Math.round(mt*100)/100,le:new Date().toISOString()};}
    else {v.facturation='detail'; v.devis=null;}}
  if(lnEd&&!ctx.locked){var le=lnEd.validate(); if(le.length){msg('Pièces : '+le[0]);return;} v.pieces=lnEd.getLines();
    v.pieces.forEach(function(l){if(isMOLine(l)||ids.length<2){delete l.machineId;return;} if(ids.indexOf(l.machineId)<0) l.machineId=ids[0];});}
  var id=ctx.id;
  try{
    await writeClient(cid,function(list){
      if(ctx.isNew){var iv=Object.assign({id:newId(),createdAt:new Date().toISOString(),createdBy:who()},v); if(ctx.sourceActionId) iv.sourceActionId=ctx.sourceActionId; iv.updatedAt=iv.createdAt;
        journal(iv,'CREATION',typeLabel(iv)+' · '+lab(STATUTS,iv.statut)+(ids.length>1?' · '+ids.length+' machines':'')+(isForfait(iv)?' · forfait devis '+iv.devis.ref+' '+money(iv.devis.montant)+' HT':'')+((iv.pieces||[]).length?' · '+iv.pieces.length+' ligne(s), total HT '+money(totalsOf(billLines(iv)).totalHT)+(isForfait(iv)?' (forfait inclus)':''):'')+(ctx.sourceActionId?' · créée depuis une action du calendrier':'')); list.push(iv); id=iv.id; return true;}
      var k=list.findIndex(function(x){return x.id===ctx.id;}); if(k<0) throw new Error('intervention introuvable');
      var old=list[k], ch=[];
      Object.keys(FIELDS).forEach(function(f){if(f==='machineId') return; var a=old[f]==null?'':String(old[f]), b=v[f]==null?'':String(v[f]); if(a!==b){
        var fa=f==='statut'?lab(STATUTS,a):f==='type'?lab(TYPES,a):f==='machineId'?(old.machineLabel||a):f==='priorite'?(a==='urgente'?'Urgente':'Normale'):a, fb=f==='statut'?lab(STATUTS,b):f==='type'?lab(TYPES,b):f==='machineId'?v.machineLabel:f==='priorite'?(b==='urgente'?'Urgente':'Normale'):b;
        ch.push(FIELDS[f]+' : '+(short(fa,40)||'—')+' → '+(short(fb,40)||'—'));}});
      if(old.factureId){v.pieces=old.pieces; if(old.facturation!==undefined) v.facturation=old.facturation; else delete v.facturation; if(old.devis!==undefined) v.devis=old.devis; else delete v.devis;}
      var om=midsOf(old); if(om.join('|')!==ids.join('|')) ch.push('Machines : '+(om.map(function(k){return (old.machineLabels||{})[k]||(k===old.machineId?old.machineLabel:k);}).join(' + ')||'—')+' → '+v.machineLabel);
      if(v.facturation!==undefined&&factTxt(old)!==factTxt(v)) ch.push('Facturation : '+factTxt(old)+' → '+factTxt(v));
      if(v.pieces!==undefined&&JSON.stringify(old.pieces||[])!==JSON.stringify(v.pieces||[])) ch.push('Pièces : '+(old.pieces||[]).length+' → '+(v.pieces||[]).length+' ligne(s), total HT '+money(totalsOf(old.pieces).totalHT)+' → '+money(totalsOf(v.pieces).totalHT));
      if(!ch.length) return false;
      var n=Object.assign({},old,v); n.updatedAt=new Date().toISOString(); journal(n,'MODIFICATION',ch.join(' · ')); list[k]=n; return true;
    });
  }catch(e){console.error('[SAV]',e);msg('Enregistrement impossible : '+e.message);return;}
  var back=ctx.back; await refresh(); say(ctx.isNew?'Intervention enregistrée.':'Intervention mise à jour.'); openFiche(cid,id,back);
}
async function quickStatus(to){
  var r=find(ctx.cid,ctx.id); if(!r) return; if(!can('edit')){MGT_DLG.informer('Droit insuffisant.');return;}
  var id=ctx.id, cid=ctx.cid, back=ctx.back;
  try{ await writeClient(cid,function(list){var k=list.findIndex(function(x){return x.id===id;}); if(k<0) return false; var n=Object.assign({},list[k]); var from=n.statut, extra=''; n.statut=to; if(to==='terminee'&&!n.dateFin) n.dateFin=today(); if(to!=='annulee'&&n.date&&n.date>today()&&(to==='en_cours'||to==='terminee')){extra=' · date avancée du '+frDate(n.date)+' au '+frDate(today()); n.date=today();} if(n.dateFin&&n.date&&n.dateFin<n.date) n.dateFin=n.date; n.updatedAt=new Date().toISOString(); journal(n,'STATUT',lab(STATUTS,from)+' → '+lab(STATUTS,to)+extra); list[k]=n; return true;}); }
  catch(e){MGT_DLG.informer('Impossible : '+e.message);return;}
  await refresh(); say('Intervention : '+lab(STATUTS,to)+'.'); openFiche(cid,id,back);
}
async function doDelete(){
  var r=find(ctx.cid,ctx.id); if(!r) return; if(!can('delete')){MGT_DLG.informer('Droit insuffisant : vous ne pouvez pas supprimer d’intervention.');return;}
  if(!await MGT_DLG.confirmer('Supprimer définitivement l’intervention « '+typeLabel(r.iv)+' » du '+frDate(r.iv.date)+' chez '+(r.c[F('name')]||'')+' ?\n\nPour une intervention qui n’aura pas lieu, préférez le statut « Annulée ».')) return;
  var id=ctx.id, cid=ctx.cid, back=ctx.back;
  try{ await writeClient(cid,function(list){var k=list.findIndex(function(x){return x.id===id;}); if(k<0) return false; list.splice(k,1); return true;}); }catch(e){MGT_DLG.informer('Suppression impossible : '+e.message);return;}
  await refresh(); ctx={back:back}; hide(); say('Intervention supprimée.');
}
function act(a){
  if(a==='close'){hide();return;}
  if(a==='back'){openFiche(ctx.cid,ctx.id,ctx.back);return;}
  if(a==='edit'){openForm({cid:ctx.cid,id:ctx.id,back:ctx.back});return;}
  if(a==='save'){save();return;}
  if(a==='start'){quickStatus('en_cours');return;}
  if(a==='finish'){quickStatus('terminee');return;}
  if(a==='delete'){doDelete();return;}
  if(a==='client'){var cid=ctx.cid; ctx.back=null; hide(); try{openClientById(cid);}catch(e){globalThis.__mgtC&&globalThis.__mgtC(226,e)} return;}
  if(a==='machine'){var r=find(ctx.cid,ctx.id); ctx.back=null; hide(); if(r&&r.m&&MM()) MM().openFiche(ctx&&ctx.cid||r.c[F('id')],r.m.id); return;}
  if(a==='addMO'){if(!lnEd)return; var d=String(($('svF_duree')||{}).value||'').replace(',','.'); var q=Number(d)>0?Number(d):1; lnEd.setLines(lnEd.rawLines().concat([{source:'MANUEL',reference:'MO',designation:'Main-d’œuvre'+(Number(d)>0?' ('+String(q).replace('.',',')+' h)':''),quantite:q,prixVente:0,remise:0,prixAchat:0,figeLe:new Date().toISOString()}])); /* main-d'oeuvre : cout d'achat 0 par defaut (modifiable) */ return;}
  if(a==='bonClient'||a==='bonInterne'){bonPdf(ctx.cid,ctx.id,a==='bonInterne'?'interne':'client');return;}
  if(a==='convert'){openConvert();return;}
  if(a==='doConvert'){doConvert();return;}
  if(a==='invoice'){var r2=find(ctx.cid,ctx.id); if(!r2) return; var cid2=ctx.cid; ctx.back=null; hide(); try{openModule('billing');}catch(e){globalThis.__mgtC&&globalThis.__mgtC(227,e)} setTimeout(function(){try{if(typeof window.editBillingInvoice==='function') window.editBillingInvoice(cid2,r2.iv.factureId);}catch(e){globalThis.__mgtC&&globalThis.__mgtC(228,e)}},150); return;}
  if(a==='addMachine'){var cv=($('svF_client')||{}).value||ctx.cid; ctx.back=null; hide(); if(MM()) MM().openForm(cv,null); return;}
}

/* ---------------------------------------------------------------
   4) FICHE MACHINE : interventions de la machine
   --------------------------------------------------------------- */
function machineSection(cid,mid){
  var L=forMachine(mid).sort(function(a,b){return (a.iv.date||'')<(b.iv.date||'')?1:-1;});
  return '<section class="svmMach"><div class="svmMachHead"><h3>Interventions SAV <span class="svCount">'+L.length+'</span></h3>'+(can('create')?'<button type="button" class="svBtn svPrimary" data-sv-mach-new="'+esc(mid)+'" data-sv-mach-cid="'+esc(cid)+'">'+IC.plus+'<span>Nouvelle intervention</span></button>':'')+'</div>'
    +(L.length?'<ul>'+L.map(function(x){var iv=x.iv;return '<li><button type="button" class="svMachItem" data-sv-mach-open="'+esc(iv.id)+'" data-sv-mach-cid="'+esc(x.cid)+'" data-sv-mach-mid="'+esc(mid)+'" data-sv-mach-mcid="'+esc(cid)+'"><span class="svNowrap">'+esc(frDate(iv.date))+'</span> <b>'+esc(typeLabel(iv))+'</b> '+stBadge(iv)+(iv.technicien?' <span class="svMuted">· '+esc(iv.technicien)+'</span>':'')+(x.mids.length>1?' <span class="svMuted">· intervention sur '+x.mids.length+' machines</span>':'')+(function(){var n=x.mids.length>1?(iv.pieces||[]).filter(function(l){return !isMOLine(l)&&(l.machineId||x.mids[0])===mid;}).length:(iv.pieces||[]).length; return n?' <span class="svMuted">· '+n+' pièce(s)</span>':'';})()+(x.cid!==String(cid)?' <span class="svMuted">· chez '+esc(x.client)+'</span>':'')+(iv.travaux||iv.demande?'<span class="svMachTxt">'+esc(short(iv.travaux||iv.demande,110))+'</span>':'')+'</button></li>';}).join('')+'</ul>':'<p class="svMuted">Aucune intervention enregistrée pour cette machine.</p>')+'</section>';
}
document.addEventListener('click',function(e){
  var n=e.target.closest&&e.target.closest('[data-sv-mach-new]'); if(n){e.preventDefault(); openForm({cid:n.getAttribute('data-sv-mach-cid'),mid:n.getAttribute('data-sv-mach-new'),lockClient:true,back:{cid:n.getAttribute('data-sv-mach-cid'),mid:n.getAttribute('data-sv-mach-new')}}); return;}
  var o=e.target.closest&&e.target.closest('[data-sv-mach-open]'); if(o){e.preventDefault(); var mc=document.getElementById('mchModal'); if(mc){mc.hidden=true;document.body.classList.remove('mchOpen');} openFiche(o.getAttribute('data-sv-mach-cid'),o.getAttribute('data-sv-mach-open'),{cid:o.getAttribute('data-sv-mach-mcid'),mid:o.getAttribute('data-sv-mach-mid')}); return;}
},true);
/* insertion dans la fiche machine (V4.6.9N) : a chaque affichage de la fiche (ouverture, apres enregistrement, transfert) */
function decorateMachineFiche(){var body=$('mchBody'), sub=$('mchSub'); if(!body||!sub||!MM()) return; if(!body.querySelector('.mchHist')||body.querySelector('.svmMach')) return;
  var idEl=sub.querySelector('.mchId'); if(!idEl) return; var mid=idEl.textContent.trim(), r=MM().findAnywhere(mid); if(!r) return;
  if(!can('view')) return; var d=document.createElement('div'); d.innerHTML=machineSection(String(r.c[F('id')]),mid); body.insertBefore(d.firstChild,body.querySelector('.mchHist'));}
(function(){var b=$('mchBody'); if(b) new MutationObserver(function(){try{decorateMachineFiche();}catch(e){console.warn('[SAV] fiche machine',e);}}).observe(b,{childList:true});})();

/* ---------------------------------------------------------------
   5) EXPORT DE LA LISTE (MGT_EXPORTS)
   --------------------------------------------------------------- */
function stamp(){return today();}
function model(){var list=filtered(all()); if(ST.urg) list=list.filter(function(x){return x.iv.priorite==='urgente';});
  var f=[]; if(ST.statut)f.push('Statut : '+(ST.statut==='open'?'à faire':ST.statut==='late'?'en retard':lab(STATUTS,ST.statut))); if(ST.type)f.push('Type : '+lab(TYPES,ST.type)); if(ST.tech)f.push('Technicien : '+ST.tech); if(ST.client){var c=clientById(ST.client);f.push('Client : '+(c?c[F('name')]:''));} if(ST.from||ST.to)f.push('Période : '+(ST.from?frDate(ST.from):'…')+' → '+(ST.to?frDate(ST.to):'…')); if(ST.q)f.push('Recherche : « '+ST.q+' »'); if(!f.length)f.push('Toutes les interventions');
  var h=0; list.forEach(function(x){h+=Number(x.iv.duree)||0;});
  return {key:'sav',title:'Interventions SAV',file:'INTERNE_Interventions_SAV_'+stamp(),cx:{generated:new Date().toLocaleDateString('fr-FR')+' à '+new Date().toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'}),user:who(),filters:f,year:'',yearLabel:''},
    cols:[{h:'Date',w:16,align:'left'},{h:'Type',w:26,align:'left'},{h:'Client',w:36,align:'left'},{h:'Machine',w:44,align:'left'},{h:'Technicien',w:24,align:'left'},{h:'Statut',w:18,align:'left'},{h:'Durée (h)',w:12,align:'right',num:true},{h:'Pièces HT',w:18,align:'right',num:true},{h:'Facture',w:18,align:'left'},{h:'Demande / travaux',w:56,align:'left'}],
    rows:list.map(function(x){var iv=x.iv;return [{t:frDate(iv.date),d:iv.date},{t:typeLabel(iv)},{t:x.client},{t:x.mlabel},{t:iv.technicien||'—'},{t:late(iv)?'En retard':lab(STATUTS,iv.statut),hl:late(iv)},iv.duree!=null&&iv.duree!==''?{v:Number(iv.duree),t:String(iv.duree).replace('.',',')}:{v:null,t:'—'},billLines(iv).length?{v:totalsOf(billLines(iv)).totalHT,t:money(totalsOf(billLines(iv)).totalHT).replace(/\s?€$/,'')}:{v:null,t:'—'},{t:iv.invoiceRef||'—'},{t:short(iv.travaux||iv.demande||iv.diagnostic,140)}];}),
    foot:[],summary:[list.length+' intervention(s)',(Math.round(h*100)/100).toString().replace('.',',')+' h'],notes:'Interventions SAV enregistrées dans les fiches clients. En retard : intervention planifiée dont la date est dépassée.'};}
function download(blob,name){var u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;document.body.appendChild(a);a.click();setTimeout(function(){URL.revokeObjectURL(u);a.remove();},1500);}
function runExport(kind){if(!can('export')){MGT_DLG.informer('Droit insuffisant : vous ne pouvez pas exporter dans « SAV ».');return null;} var E=window.MGT_EXPORTS; if(!E){MGT_DLG.informer('Module d’export indisponible.');return null;}
  try{var m=model(); if(!m.rows.length){MGT_DLG.informer('Aucune intervention à exporter pour ces filtres.');return null;} if(kind==='print'){E.printDoc(m);return 'print';} if(kind==='pdf'){E.pdfDoc(m);say('PDF exporté.');return m.file+'.pdf';} download(E.xlsxBlob(m),m.file+'.xlsx');say('Excel exporté.');return m.file+'.xlsx';}
  catch(e){console.error('[SAV]',e);MGT_DLG.informer('Export impossible : '+e.message);return null;}}

/* ---------------------------------------------------------------
   6) BON D'INTERVENTION (PDF) — V4.6.9P
   --------------------------------------------------------------- */
function clean(t){return String(t==null?'':t).replace(/[   ]/g,' ').replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/…/g,'...');}
function n2(n){return n==null||n===''?'':Number(n).toLocaleString('fr-FR',{minimumFractionDigits:2,maximumFractionDigits:2}).replace(/[  ]/g,' ');}
function safe(s){return String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^A-Za-z0-9._-]+/g,'_').replace(/^_+|_+$/g,'').slice(0,50)||'client';}
function logo(){var i=document.querySelector('header .logoBox img, .logoBox img');return i&&/^data:image\/(png|jpe?g)/.test(i.getAttribute('src')||'')?{src:i.getAttribute('src'),w:i.naturalWidth||1,h:i.naturalHeight||1}:null;}
function bonFile(r,kind){return (kind==='interne'?'INTERNE_Bon_intervention_':'Bon_intervention_')+safe(r.iv.id)+'_'+safe(r.c[F('name')])+(kind==='interne'?'_couts':'');}
function bonPdf(cid,id,kind,opts){
  opts=opts||{}; if(!can('export')){MGT_DLG.informer('Droit insuffisant : vous ne pouvez pas exporter dans « SAV ».');return null;}
  var r=find(cid,id); if(!r){say('Intervention introuvable.');return null;}
  var J=window.jspdf&&window.jspdf.jsPDF; if(!J){MGT_DLG.informer('Moteur PDF indisponible.');return null;}
  try{
  var internal=kind==='interne', iv=r.iv, c=r.c, m=r.m||{}, doc=new J({orientation:'portrait',unit:'mm',format:'a4'}), W=210, H=297, L=12, R=W-12, y=12, lg=logo();
  doc.setProperties({title:clean((internal?'DOCUMENT INTERNE - ':'')+'Bon d intervention '+iv.id),subject:internal?'Bon d intervention - couts (interne)':'Bon d intervention',author:'MGT SARL',creator:'CRM MGT '+VERSION});
  if(lg){var h=13,w=Math.min(46,h*lg.w/lg.h);try{doc.addImage(lg.src,lg.src.indexOf('image/png')>0?'PNG':'JPEG',L,y,w,h);}catch(e){globalThis.__mgtC&&globalThis.__mgtC(229,e)}} else {doc.setFont('helvetica','bold');doc.setFontSize(15);doc.text('MGT SARL',L,y+8);}
  doc.setFont('helvetica','bold');doc.setFontSize(16);doc.setTextColor(17,17,17);doc.text("BON D'INTERVENTION",R,y+6,{align:'right'});
  doc.setFont('helvetica','normal');doc.setFontSize(9.5);doc.text(clean('N° '+iv.id+'   ·   '+frDate(iv.date)),R,y+12,{align:'right'}); y+=18;
  if(internal){doc.setFillColor(253,236,238);doc.setDrawColor(180,35,58);doc.rect(L,y,R-L,8,'FD');doc.setTextColor(180,35,58);doc.setFont('helvetica','bold');doc.setFontSize(9.5);doc.text("DOCUMENT INTERNE - contient les prix d'achat et les marges - NE PAS REMETTRE AU CLIENT",W/2,y+5.3,{align:'center'});doc.setTextColor(17,17,17);y+=11;}
  var colW=(R-L-6)/2, sty={font:'helvetica',fontSize:8.8,cellPadding:{top:0.9,bottom:0.9,left:2,right:2},textColor:[17,17,17],lineWidth:0};
  var blk=function(t,rows,x){doc.autoTable({startY:y,margin:{left:x,right:W-x-colW},tableWidth:colW,theme:'plain',head:[[{content:t,colSpan:2}]],body:rows.filter(function(r){return r[1];}).map(function(r){return [clean(r[0]),clean(r[1])];}),styles:sty,headStyles:{fillColor:[236,239,243],textColor:[17,17,17],fontStyle:'bold',fontSize:9},columnStyles:{0:{cellWidth:30,textColor:[85,93,105]},1:{fontStyle:'bold'}}});return doc.lastAutoTable.finalY;};
  var y1=blk('Client',[['Société',c[F('name')]||''],['Contact',c[F('contact')]||''],['Adresse',[c[F('city')],c[F('region')]].filter(Boolean).join(' — ')],['Téléphone',c[F('phone')]||'']],L);
  var rr=find(cid,id), multi=rr.mids.length>1;
  var y2=multi?blk('Machines ('+rr.mids.length+')',rr.mids.map(function(k,i){var mm=rr.ms[i]||{};return [i===0?'Principale':'Machine '+(i+1),[mm.commercial||mLab(rr,k),mm.serial?'n° '+mm.serial:''].filter(Boolean).join(' - ')];}),L+colW+6):blk('Machine',[['Désignation',m.commercial||iv.machineLabel||''],['Marque / modèle',[m.marque,m.model].filter(Boolean).join(' · ')],['N° de série',m.serial||''],['Installation',m.dateInstall?frDate(m.dateInstall):(m.year||'')],['Identifiant',m.id||iv.machineId||'']],L+colW+6);
  y=Math.max(y1,y2)+4;
  doc.autoTable({startY:y,margin:{left:L,right:W-R},theme:'grid',head:[[{content:'Intervention',colSpan:4}]],body:[[clean('Type'),clean(typeLabel(iv)),clean('Technicien'),clean(iv.technicien||'—')],[clean('Date'),clean(frDate(iv.date)+(iv.dateFin&&iv.dateFin!==iv.date?' au '+frDate(iv.dateFin):'')),clean('Durée'),iv.duree?clean(String(iv.duree).replace('.',',')+' h'):'—'],[clean('Statut'),clean(lab(STATUTS,iv.statut)),clean('Priorité'),iv.priorite==='urgente'?'Urgente':'Normale']],
    styles:{font:'helvetica',fontSize:9,cellPadding:1.6,lineColor:[200,205,212],lineWidth:0.1,textColor:[17,17,17]},headStyles:{fillColor:[236,239,243],textColor:[17,17,17],fontStyle:'bold'},columnStyles:{0:{cellWidth:24,textColor:[85,93,105]},2:{cellWidth:24,textColor:[85,93,105]},1:{fontStyle:'bold'},3:{fontStyle:'bold'}}});
  y=doc.lastAutoTable.finalY+3;
  [['Demande / motif',iv.demande],['Diagnostic',iv.diagnostic],['Travaux réalisés',iv.travaux]].forEach(function(t){if(!t[1])return; doc.autoTable({startY:y,margin:{left:L,right:W-R},theme:'grid',head:[[clean(t[0])]],body:[[clean(t[1])]],styles:{font:'helvetica',fontSize:9,cellPadding:1.8,lineColor:[200,205,212],lineWidth:0.1,textColor:[17,17,17],overflow:'linebreak'},headStyles:{fillColor:[236,239,243],textColor:[17,17,17],fontStyle:'bold'}}); y=doc.lastAutoTable.finalY+3;});
  var P=billLines(iv), mdes=function(l){return clean(l.designation)+(multi&&!l.forfait&&!isMOLine(l)?clean(' (machine : '+mLab(rr,l.machineId&&rr.mids.indexOf(l.machineId)>=0?l.machineId:rr.mids[0])+')'):'');};
  if(P.length){var t=totalsOf(P), rem=P.some(function(l){return Number(l.remise)>0;});
    var head=internal?[['Référence','Désignation','Qté','PU HT','Remise','Total HT',"Prix d'achat","Coût",'Marge']]:[['Référence','Désignation','Qté','PU HT'].concat(rem?['Remise']:[]).concat(['Total HT'])];
    var body=P.map(function(l){var k=LN?LN.calcLine(l):{};var base=[clean(l.reference||'—'),mdes(l),clean(String(l.quantite).replace('.',',')),n2(l.prixVente)];
      return internal?base.concat([l.remise?String(l.remise).replace('.',',')+' %':'—',n2(k.total),l.forfait?'forfait':(LN&&LN.isService&&LN.isService(l))?'service':l.prixAchat==null?'inconnu':n2(l.prixAchat),k.cout==null?'—':n2(k.cout),k.margeTotale==null?'—':n2(k.margeTotale)]):base.concat(rem?[l.remise?String(l.remise).replace('.',',')+' %':'—']:[]).concat([n2(k.total)]);});
    doc.autoTable({startY:y,margin:{left:L,right:W-R,bottom:16},theme:'grid',head:[[{content:(isForfait(iv)?'Forfait main-d’œuvre (devis '+(iv.devis.ref||'')+') et pièces remplacées':'Pièces remplacées et main-d’œuvre').replace(/’/g,"'"),colSpan:head[0].length}]].concat(head),body:body,showHead:'everyPage',
      styles:{font:'helvetica',fontSize:internal?7.8:8.8,cellPadding:1.5,lineColor:[170,177,187],lineWidth:0.1,textColor:[17,17,17]},headStyles:{fillColor:[36,48,64],textColor:[255,255,255],fontStyle:'bold',halign:'center'},
      columnStyles:internal?{0:{cellWidth:20},2:{cellWidth:10,halign:'right'},3:{cellWidth:18,halign:'right'},4:{cellWidth:14,halign:'right'},5:{cellWidth:20,halign:'right',fontStyle:'bold'},6:{cellWidth:18,halign:'right'},7:{cellWidth:18,halign:'right'},8:{cellWidth:18,halign:'right',fontStyle:'bold'}}:{0:{cellWidth:26},2:{cellWidth:14,halign:'right'},3:{cellWidth:24,halign:'right'},4:{cellWidth:rem?18:26,halign:'right'},5:{cellWidth:26,halign:'right',fontStyle:'bold'}}});
    y=doc.lastAutoTable.finalY+2;
    var tot=[['Total HT',n2(t.totalHT)+' €']]; if(t.remiseTotale>0.004) tot.unshift(['Dont remises',n2(t.remiseTotale)+' €']);
    if(internal&&t.services) tot.push(['Dont services (hors marge)',n2(t.totalServices)+' €']);
    if(internal) tot.push(["Coût d'achat",n2(t.cout)+' €'+(t.sansPrixAchat?' *':'')],['Marge',n2(t.marge)+' €'+(t.sansPrixAchat?' *':'')],['Taux de marge',t.tauxMarge==null?'—':String(t.tauxMarge).replace('.',',')+' %']);
    doc.autoTable({startY:y,margin:{left:R-84,right:W-R},tableWidth:84,theme:'grid',body:tot,styles:{font:'helvetica',fontSize:9.2,cellPadding:1.6,lineColor:[170,177,187],lineWidth:0.1,textColor:[17,17,17]},columnStyles:{0:{cellWidth:44},1:{halign:'right',fontStyle:'bold'}},didParseCell:function(h){if(tot[h.row.index][0]==='Total HT'){h.cell.styles.fillColor=[236,239,243];h.cell.styles.fontStyle='bold';}}});
    y=doc.lastAutoTable.finalY+3;
    if(internal&&t.sansPrixAchat){doc.setFontSize(8);doc.setTextColor(90,90,90);doc.text(clean("* "+t.sansPrixAchat+" ligne(s) sans prix d'achat : coût et marge partiels."),L,y+2);doc.setTextColor(17,17,17);y+=5;}
  }
  /* signatures (bon client) */
  if(!internal){ if(y+40>H-16){doc.addPage();y=16;} y+=4; var sw=(R-L-8)/2;
    doc.setDrawColor(150,150,150);doc.setLineWidth(0.2);doc.rect(L,y,sw,30);doc.rect(L+sw+8,y,sw,30);
    doc.setFont('helvetica','bold');doc.setFontSize(9);doc.text('Le technicien',L+2,y+5);doc.text('Le client (nom, date, signature)',L+sw+10,y+5);
    doc.setFont('helvetica','normal');doc.setFontSize(8.5);doc.text(clean(iv.technicien||''),L+2,y+10);doc.setTextColor(90,90,90);doc.text(clean('« Travaux réalisés, bon pour accord »'),L+sw+10,y+10);doc.setTextColor(17,17,17); y+=36;
    doc.setFontSize(8);doc.setTextColor(90,90,90);doc.text(clean('Montants exprimés en euros hors taxes.'),L,y);doc.setTextColor(17,17,17);}
  var n=doc.internal.getNumberOfPages(); for(var i=1;i<=n;i++){doc.setPage(i);doc.setFont('helvetica','normal');doc.setFontSize(7.5);doc.setTextColor(90,90,90);doc.text(clean(internal?"MGT SARL - Bon d'intervention "+iv.id+' - DOCUMENT INTERNE':"MGT SARL - Bon d'intervention "+iv.id),L,H-7);doc.text('Page '+i+' / '+n,R,H-7,{align:'right'});if(internal&&i>1){doc.setTextColor(180,35,58);doc.setFont('helvetica','bold');doc.text('DOCUMENT INTERNE',R,8,{align:'right'});}doc.setTextColor(17,17,17);}
  if(opts.returnDoc) return doc;
  doc.save(bonFile(r,kind)+'.pdf'); say((internal?'Bon interne':'Bon d’intervention')+' exporté en PDF.'); return bonFile(r,kind)+'.pdf';
  }catch(e){console.error('[SAV] bon',e);MGT_DLG.informer('Bon d’intervention impossible : '+e.message);return null;}
}

/* ---------------------------------------------------------------
   7) CONVERSION EN FACTURE — V4.6.9P (meme principe que la conversion d'une offre)
   --------------------------------------------------------------- */
var BTYPES=['INTERVENTION','PIECE','MACHINE','FORMATION','COMMISSION','AUTRE'], BSTAT=['Impayée','Payée','CHQ prêt','50% payée','CHQ chez bq','CHQ chez nous'];
function allInvoices(){var out=[];clients().forEach(function(c){(Array.isArray(c.Factures)?c.Factures:[]).forEach(function(f){out.push({c:c,f:f});});});return out;}
function suggestNumber(d){try{if(window.MGT_CONVERSION&&typeof MGT_CONVERSION.suggestNumber==='function') return MGT_CONVERSION.suggestNumber(d);}catch(e){globalThis.__mgtC&&globalThis.__mgtC(230,e)} var yy=String(d||today()).slice(2,4), pre='FA0'+yy+'-', mx=0; allInvoices().forEach(function(x){var n=String(x.f.number||''); if(n.indexOf(pre)===0){var k=parseInt(n.slice(pre.length),10); if(k>mx) mx=k;}}); return pre+String(mx+1).padStart(3,'0');}
function openConvert(){
  var r=find(ctx.cid,ctx.id); if(!r) return; if(!canBill()){MGT_DLG.informer('Droit insuffisant : il faut pouvoir créer une facture.');return;}
  if(r.iv.factureId){MGT_DLG.informer('Cette intervention est déjà facturée ('+(r.iv.invoiceRef||'')+').');return;}
  var P=billLines(r.iv), fo=isForfait(r.iv); if(!P.length){MGT_DLG.informer('Ajoutez d’abord les pièces ou la main-d’œuvre à facturer.');return;}
  if(fo){var of=offerFind(r.c,r.iv.devis); if(!of){MGT_DLG.informer('Le devis '+(r.iv.devis.ref||'')+' est introuvable dans les offres du client. Modifiez l’intervention pour choisir le devis.');return;}
    var oi=offerInvoice(r.c,of.o); if(oi){MGT_DLG.informer('Le devis '+of.ref+' est déjà facturé ('+(oi.number||'')+') : facturation impossible, pour éviter une double facturation.');return;}
    if(String(of.o.validation||'').toUpperCase()==='REFUSE'){MGT_DLG.informer('Le devis '+of.ref+' est refusé : facturation impossible.');return;}
    if(typeof window.CRM_CAN==='function'&&!window.CRM_CAN('offres','edit')){MGT_DLG.informer('Droit insuffisant : il faut pouvoir modifier les offres (le devis est marqué facturé).');return;}}
  var t=totalsOf(P), d=today(), onlyParts=!fo&&P.every(function(l){return l.source==='LISTING';}), nMO=fo?(r.iv.pieces||[]).filter(isMOLine).length:0;
  ctx.mode='convert';
  $('svmTitle').textContent='Convertir en facture'; $('svmSub').innerHTML=esc(r.c[F('name')]||'')+' · '+esc(typeLabel(r.iv))+' du '+esc(frDate(r.iv.date))+' · <span class="svId">'+esc(r.iv.id)+'</span>';
  $('svmBody').innerHTML='<form id="svConvForm" class="svForm" novalidate>'+fld('Numéro de facture','<input id="svC_number" value="'+esc(suggestNumber(d))+'" autocomplete="off" data-autofocus>','svW2',true)+fld('Date de facture','<input type="date" id="svC_date" value="'+d+'">','',true)
    +fld('Type',sel('svC_type',BTYPES.map(function(x){return [x,({INTERVENTION:'Services (intervention)',PIECE:'Pièces',MACHINE:'Machines',FORMATION:'Formation',COMMISSION:'Commission',AUTRE:'Autre'})[x]];}),onlyParts?'PIECE':'INTERVENTION'))
    +fld('Situation',sel('svC_status',BSTAT.map(function(x){return [x,x];}),'Impayée'))+fld('Montant payé (€)','<input id="svC_paid" inputmode="decimal" value="0">')
    +fld('Note','<input id="svC_note" value="'+esc('Intervention '+typeLabel(r.iv)+' du '+frDate(r.iv.date)+' — '+(r.iv.machineLabel||'')+(fo?' — forfait main-d’œuvre, devis '+(r.iv.devis.ref||''):''))+'">','svW2')
    +'<div class="svWide svConvSum">'+(fo?'Forfait main-d’œuvre (devis '+esc(r.iv.devis.ref||'')+') '+money(r.iv.devis.montant)+' HT + '+(P.length-1)+' pièce(s) avec leurs prix figés'+(nMO?' · '+nMO+' ligne(s) de main-d’œuvre non facturée(s) (comprises dans le forfait)':'')+'. Le devis sera marqué « facturé ».':P.length+' ligne(s) reprises avec leurs prix figés')+' · <b>Total HT '+money(t.totalHT)+'</b></div><div class="svMsg" id="svMsg" role="alert" hidden></div></form>';
  $('svmFoot').innerHTML='<button type="button" class="svBtn" data-svm="back">Annuler</button><button type="button" class="svBtn svPrimary" data-svm="doConvert">Créer la facture</button>';
  $('svConvForm').addEventListener('submit',function(e){e.preventDefault();act('doConvert');});
  show();
}
var converting=false;
async function doConvert(){
  if(converting) return; converting=true;
  try{
    var g=function(id){var el=$(id);return el?String(el.value||'').trim():'';};
    var number=g('svC_number'), date=g('svC_date'), paid=Number(g('svC_paid').replace(',','.')||0), cid=ctx.cid, id=ctx.id, back=ctx.back;
    if(!number){msg('Le numéro de facture est obligatoire.');return;}
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date)){msg('La date de facture est obligatoire.');return;}
    var dup=allInvoices().find(function(x){return nrm(x.f.number)===nrm(number);}); if(dup){msg('Le numéro '+number+' est déjà utilisé (client '+(dup.c[F('name')]||'')+').');return;}
    var fresh=await dbGet('crm_clients',String(cid)); if(!fresh){msg('Client introuvable.');return;}
    var list=listOf(fresh).map(function(x){return Object.assign({},x);}), k=list.findIndex(function(x){return x.id===id;}); if(k<0){msg('Intervention introuvable.');return;}
    var iv=list[k]; if(iv.factureId){msg('Intervention déjà facturée ('+(iv.invoiceRef||'')+').');return;}
    /* V4.6.9S : forfait = devis relu dans la fiche a jour ; refuse si deja facture */
    var offers=null, ok2=-1, of=null; if(isForfait(iv)){of=offerFind(fresh,iv.devis); if(!of){msg('Devis introuvable dans les offres du client.');return;} var oi=offerInvoice(fresh,of.o); if(oi){msg('Le devis '+of.ref+' est déjà facturé ('+(oi.number||'')+') : facturation refusée (double facturation).');return;} offers=offersOf(fresh).slice(); ok2=of.index;}
    var lines=billLines(iv).map(function(l){var n=LN.normalizeLine(Object.assign({},l,{id:null}));n.origine={interventionId:iv.id,ligneId:l.id||null};return n;}); if(!lines.length){msg('Aucune ligne à facturer.');return;}
    var t=LN.calcTotals(lines); if(!isFinite(paid)||paid<0||paid>t.totalHT+0.0005){msg('Le montant payé doit être compris entre 0 et '+t.totalHT+'.');return;}
    var ts=new Date().toISOString(), u=who(), fid='FAC-'+Date.now()+'-'+__mgtAlea().toString(36).slice(2,7);
    var inv={id:fid,number:number,date:date,amount:t.totalHT,paid:paid,type:g('svC_type'),status:g('svC_status'),note:g('svC_note'),updatedAt:ts,devise:'EUR',montantSource:'LIGNES',lignes:lines,
      totaux:{totalHT:t.totalHT,cout:t.cout,marge:t.marge,tauxMarge:t.tauxMarge,sansPrixAchat:t.sansPrixAchat,calculeLe:ts},
      interventionOrigine:{interventionId:iv.id,clientId:String(cid),machineId:iv.machineId||'',machineLabel:iv.machineLabel||'',machineIds:midsOf(iv),dateIntervention:iv.date||'',typeIntervention:typeLabel(iv),facturation:isForfait(iv)?'forfait':'detail',convertiLe:ts,convertiPar:u},
      historique:[{ts:ts,user:u,action:'CREATION',detail:'Facturation de l\'intervention '+iv.id+' ('+lines.length+' ligne(s))'}]};
    var niv=Object.assign({},iv,{factureId:fid,invoiceRef:number,updatedAt:ts}); journal(niv,'FACTURATION','Facture '+number+' créée ('+money(t.totalHT)+' HT)'); list[k]=niv;
    var patch={Interventions:list};
    if(of){var o=of.o; inv.interventionOrigine.devis={offerId:o.offerId||'',ref:of.ref,montantForfait:iv.devis.montant}; inv.offreOrigine={offerId:o.offerId||of.ref,clientId:String(cid),dateOffre:o.sentDate||'',montantOffre:o.amount,convertiLe:ts,convertiPar:u,via:'SAV',interventionId:iv.id};
      var no=Object.assign({},o,{factureId:fid,invoiceRef:number,validation:'VALIDE',validationDate:o.validationDate||date,status:'Confirme',convertie:{factureId:fid,number:number,le:ts,par:u},interventionSAV:{interventionId:iv.id,clientId:String(cid),date:iv.date||''}});
      if(!String(o.result||'').trim()) no.result='gagne';
      no.historique=(Array.isArray(o.historique)?o.historique:[]).concat([{ts:ts,user:u,action:'CONVERSION',detail:'Facture '+number+' créée par l\'intervention SAV '+iv.id+' (forfait main-d\'œuvre '+money(iv.devis.montant)+' HT + pièces)'}]);
      offers[ok2]=no; patch.Offres=offers; niv.devis=Object.assign({},iv.devis,{factureId:fid}); }
    var factures=(Array.isArray(fresh.Factures)?fresh.Factures:[]).slice(); factures.push(inv); patch.Factures=factures;
    var res=await dm.updateClient(String(cid),patch); /* une seule ecriture : facture + intervention (+ devis) */
    if(!res){msg('L’enregistrement a échoué : rien n’a été modifié.');return;}
    try{SyncManager.queueEvent('UPDATE',String(cid),null,{events:[]});}catch(e){globalThis.__mgtC&&globalThis.__mgtC(231,e)}
    await refresh(); try{if(typeof window.renderBillingModule==='function') window.renderBillingModule();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(232,e)}
    say('Facture '+number+' créée.'); window.MGT_SAV.lastInvoice={cid:String(cid),factureId:fid,number:number}; openFiche(cid,id,back);
  }catch(e){console.error('[SAV] conversion',e);msg('Erreur : '+e.message);}
  finally{converting=false;}
}

/* rafraichissement */
var tm=null; function later(){clearTimeout(tm);tm=setTimeout(function(){if(!host.hidden)try{paint();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(233,e)}},60);}
var baseRebuild=window.rebuildClientCache; if(typeof baseRebuild==='function'){window.rebuildClientCache=async function(){var r=await baseRebuild.apply(this,arguments);later();return r;};}
document.addEventListener('mgt-crm-user-ready',later);

window.MGT_SAV={version:VERSION,bonPdf:bonPdf,suggestNumber:suggestNumber,lineEditor:function(){return lnEd;},totalsOf:totalsOf,all:all,forMachine:forMachine,filtered:function(){return filtered(all());},state:ST,render:paint,openForm:openForm,openFiche:openFiche,find:find,TYPES:TYPES,STATUTS:STATUTS,typeLabel:typeLabel,exportAs:runExport,model:model,isLate:late,midsOf:midsOf,billLines:billLines,isForfait:isForfait,isMOLine:isMOLine};
})();
