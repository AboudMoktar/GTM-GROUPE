/* =====================================================================
   MGT CRM V4.7.1_A13 — ASSISTANT MGT (questions sur les données, sans IA)
   - Maquette validée le 05/12/2026 (solution A) : panneau « Assistant MGT », tuile « Assistant »
     dans Outils, lien depuis la recherche globale.
   - Répond en français simple : situation d'un client, avancement d'une offre ou d'un projet,
     chiffre d'affaires facturé (période, regroupement), factures impayées, offres en cours /
     à relancer / par commercial / par marque, SAV ouverts, tâches en retard, top clients,
     parc machines, investissements prévus.
   - Chaque chiffre est calculé à l'instant à partir des données du CRM, avec les mêmes règles
     que les modules (montant d'offre = lignes ou montant saisi ; facture = montant HT − payé ;
     bénéfice = MGT_FINANCE). Aucune IA, aucune donnée ne quitte l'appareil.
   - Lecture seule : aucune écriture (ni données, ni Supabase, ni stockage local).
   - Droits : chaque partie de réponse exige le droit « consulter » du module concerné ;
     marges et coûts seulement si les prix d'achat sont autorisés (MGT_A3_PA, A3).
   - demander(texte) rend un objet réponse (titre, chiffres, lignes, tableau, actions, texte brut)
     indépendant de l'affichage : réutilisable plus tard par l'agent Telegram.
   ===================================================================== */
(function(){
'use strict';
var VERSION='V4.7.1_A13';
function $(id){return document.getElementById(id);}
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(m){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m];});}
function nrm(s){return String(s==null?'':s).normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[’']/g,' ').replace(/[^a-z0-9]+/g,' ').trim();}
function num(v){if(v==null||v==='')return null;var n=typeof v==='number'?v:Number(String(v).replace(/\s/g,'').replace(',','.').replace(/[^0-9.\-]/g,''));return Number.isFinite(n)?n:null;}
function F(k){try{return fields[k];}catch(e){return k;}}
function clients(){try{return (typeof CLIENTS!=='undefined'&&Array.isArray(CLIENTS))?CLIENTS:[];}catch(e){return [];}}
function cname(c){return String(c&&c[F('name')]||'Sans nom');}
function cid(c){return String(c&&c[F('id')]||'');}
function CAN(mod,act){try{return typeof window.CRM_CAN==='function'?!!window.CRM_CAN(mod,act||'view'):true;}catch(e){return false;}}
function PA(){return window.MGT_A3_PA===true;}
function eur(n,dec){if(n==null||!Number.isFinite(Number(n)))return '—';var d=dec==null?2:dec;return Number(n).toLocaleString('fr-FR',{minimumFractionDigits:d,maximumFractionDigits:d})+' €';}
function eur0(n){return eur(n,0);}
function pct(n){return n==null?'—':(Math.round(n*10)/10).toLocaleString('fr-FR')+' %';}
function pad(n){return (n<10?'0':'')+n;}
function iso(d){return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());}
function today(){return iso(new Date());}
function frD(s){s=String(s||'');var m=/^(\d{4})-(\d{2})-(\d{2})/.exec(s);return m?m[3]+'/'+m[2]+'/'+m[1]:(s||'—');}
function jours(a,b){var x=Date.parse(String(a).slice(0,10)+'T00:00:00'),y=Date.parse(String(b).slice(0,10)+'T00:00:00');return (Number.isFinite(x)&&Number.isFinite(y))?Math.round((y-x)/86400000):null;}
var MOIS=['janvier','fevrier','mars','avril','mai','juin','juillet','aout','septembre','octobre','novembre','decembre'];
var MOIS_FR=['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'];
var MOIS_ABR={janv:1,jan:1,fev:2,fevr:2,avr:4,juil:7,sept:9,sep:9,oct:10,nov:11,dec:12};

/* ---------- données (mêmes règles que les modules) ---------- */
function money(o){var L=o&&Array.isArray(o.lignes)?o.lignes:[];
  if(L.length&&window.MGT_LINES){try{var t=window.MGT_LINES.calcTotals(L);return {ht:num(t.totalHT),marge:PA()?num(t.marge):null,dev:'EUR'};}catch(e){globalThis.__mgtC&&globalThis.__mgtC(1301,e)}}
  return {ht:num(o&&o.amount),marge:null,dev:String(o&&o.devise||'EUR')||'EUR'};}
function resultOf(o){try{return window.MGT_OFFRES_EVAL?MGT_OFFRES_EVAL.result(o):'run';}catch(e){return 'run';}}
function probOf(o){try{return window.MGT_OFFRES_EVAL?MGT_OFFRES_EVAL.prob(o):num(o&&o.probability);}catch(e){return null;}}
function invoiceOf(c,o){try{return window.MGT_CONVERSION?MGT_CONVERSION.linkedInvoice(c,o):null;}catch(e){return null;}}
function offres(){var out=[];clients().forEach(function(c){(Array.isArray(c.Offres)?c.Offres:[]).forEach(function(o,i){if(!o)return;var m=money(o),k=resultOf(o),f=invoiceOf(c,o);
  var etat=k==='win'?'gagnée':k==='lost'?'perdue':(f?'facturée':'en cours');
  out.push({c:c,o:o,i:i,id:String(o.offerId||''),m:m,k:k,etat:etat,p:k==='win'?100:k==='lost'?0:probOf(o),f:f,com:String(o.commercial||'').trim(),marque:String(o.marque||'').trim(),type:String(o.type||'').trim()});});});return out;}
function enCours(x){return x.etat==='en cours';}
function aRelancer(x,t){if(!enCours(x))return false;var e=String(x.o.echeance||'');if(e)return e.slice(0,10)<t;var s=String(x.o.sentDate||'');var d=s?jours(s,t):null;return d!=null&&d>30;}
function factures(){var out=[];clients().forEach(function(c){(Array.isArray(c.Factures)?c.Factures:[]).forEach(function(f){if(!f)return;var a=num(f.amount)||0,p=num(f.paid)||0;
  out.push({c:c,f:f,a:a,p:p,solde:Math.max(0,a-p),date:String(f.date||'').slice(0,10),type:String(f.type||'AUTRE').toUpperCase()});});});return out;}
function benef(f){try{if(!PA()||!window.MGT_FINANCE)return null;var r=MGT_FINANCE.profitOf(f);return r&&r.etat==='ok'?r.marge:null;}catch(e){return null;}}
function catLabel(k){try{var C=(window.MGT_FINANCE&&MGT_FINANCE.CATS)||[];for(var i=0;i<C.length;i++)if(C[i].k===k)return C[i].label;}catch(e){globalThis.__mgtC&&globalThis.__mgtC(1302,e)}return k==='INTERVENTION'?'Services':k.charAt(0)+k.slice(1).toLowerCase();}
function catOf(x){var k=x.type;var C=(window.MGT_FINANCE&&MGT_FINANCE.CATS)||[];return C.some(function(c){return c.k===k;})?k:'AUTRE';}
function savs(){try{return window.MGT_SAV?MGT_SAV.all():[];}catch(e){return [];}}
function savOuvert(r){var s=String(r.iv&&r.iv.statut||'');return s==='planifiee'||s==='en_cours';}
function savRetard(r){try{return MGT_SAV.isLate(r.iv);}catch(e){return false;}}
function savStatut(s){var L=(window.MGT_SAV&&MGT_SAV.STATUTS)||[];for(var i=0;i<L.length;i++)if(L[i][0]===s)return L[i][1];return s||'—';}
function savType(t){try{return MGT_SAV.typeLabel(t);}catch(e){return t||'Intervention';}}
function taches(){try{return typeof taskReminderEntries==='function'?taskReminderEntries():[];}catch(e){return [];}}
function tacheCom(a){try{return typeof actionCommercial==='function'?String(actionCommercial(a)||''):String(a.commercial||'');}catch(e){return String(a&&a.commercial||'');}}
function tacheTxt(a){return String(a.objective||a.note||a.type||'Tâche');}
function tacheCli(a){var c=a.client;return c?cname(c):'';}
function projets(){try{return typeof projetEntries==='function'?projetEntries():[];}catch(e){return [];}}
function projAv(p){try{return Math.max(0,Math.min(200,Number(projetAvP(p))||0));}catch(e){return 0;}}
function projNom(r){try{return projetNom(r.client,r.projet);}catch(e){return 'Projet';}}
function projMontant(r){var v=0;try{v=projetMontantHT(r.client,r.projet)||0;}catch(e){v=0;}if(!v){try{var o=projetOffre(r.client,r.projet);if(o){var m=money(o);if(m.dev==='EUR'&&m.ht)v=m.ht;}}catch(e){globalThis.__mgtC&&globalThis.__mgtC(1303,e)}}return v;}
function projPhase(a){return a>=200?'terminé':a>=100?'validé, en réalisation':'avant validation';}

/* ---------- reconnaissance ---------- */
var VIDES=('le la les l un une des de du d au aux a en et ou pour par sur avec mon ma mes ton ta tes son sa ses notre nos votre vos leur leurs ce cet cette ces quel quelle quels quelles qui que quoi est sont il elle on je tu nous vous ils elles me moi '+
  'donne donner montre montrer affiche afficher dis dire voir veux voudrais peux svp stp merci combien comment quelle quel situation etat fiche client clients sarl suarl sa ste societe confection tunisie ' +
  'question questions info infos information informations point bilan resume detail details liste lister').split(' ');
var VIDE={};VIDES.forEach(function(w){VIDE[w]=1;});
function mots(q){return nrm(q).split(' ').filter(Boolean);}
function lev(a,b){if(Math.abs(a.length-b.length)>1)return 2;var m=a.length,n=b.length,d=[],i,j;for(i=0;i<=m;i++){d[i]=[i];}for(j=0;j<=n;j++)d[0][j]=j;
  for(i=1;i<=m;i++)for(j=1;j<=n;j++)d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(a[i-1]===b[j-1]?0:1));return d[m][n];}
function motProche(w,t){if(w===t)return 3;if(w.length>=3&&t.indexOf(w)===0)return 2;if(w.length>=5&&t.length>=5&&lev(w,t)<=1)return 1.5;return 0;}
/* clients nommés dans la question : tous les mots utiles du nom doivent être retrouvés (ou le nom complet) */
function trouverClients(q){var W=mots(q).filter(function(w){return !VIDE[w];});if(!W.length)return [];var qn=' '+nrm(q)+' ',res=[];
  clients().forEach(function(c){var nn=nrm(cname(c));if(!nn)return;var T=nn.split(' ').filter(function(t){return !VIDE[t];});
    var sc=0;if(nn.length>=4&&qn.indexOf(' '+nn+' ')>=0)sc=100+nn.length;
    else if(T.length){var tot=0,ok=0;T.forEach(function(t){var b=0;W.forEach(function(w){b=Math.max(b,motProche(w,t));});if(b>0)ok++;tot+=b;});
      if(ok===T.length)sc=10*ok+tot;else if(ok>0&&T.length>=2&&ok/T.length>=0.5&&T.some(function(t){return t.length>=4&&W.indexOf(t)>=0;}))sc=5*ok+tot;}
    var id=nrm(cid(c));if(id&&W.indexOf(id)>=0)sc=Math.max(sc,90);
    if(sc>0)res.push({c:c,sc:sc});});
  res.sort(function(a,b){return b.sc-a.sc;});if(!res.length)return [];var top=res[0].sc;return res.filter(function(r){return r.sc>=top-0.0001;}).map(function(r){return r.c;});}
function trouverOffres(q){var W=mots(q),L=offres(),res=[];
  W.forEach(function(w){if(!/\d/.test(w)||w.length<2||/^(19|20)\d\d$/.test(w))return;L.forEach(function(x){var id=nrm(x.id).replace(/ /g,'');if(!id)return;var dg=id.replace(/\D/g,'');
    if(id===w||(w.length>=3&&/^\d+$/.test(w)&&(dg===w||(dg.length>w.length&&dg.slice(-w.length)===w&&Number(w)>0)))||(w.length>=3&&id.indexOf(w)>=0&&/[a-z]/.test(w)))if(res.indexOf(x)<0)res.push(x);});});
  var brut=nrm(q).replace(/ /g,'');L.forEach(function(x){var id=nrm(x.id).replace(/ /g,'');if(id.length>=4&&/\d/.test(id)&&brut.indexOf(id)>=0&&res.indexOf(x)<0)res.push(x);});
  var exact=res.filter(function(x){var id=nrm(x.id).replace(/ /g,'');return brut.indexOf(id)>=0;});return exact.length?exact:res;}
function commerciaux(){var s={};offres().forEach(function(x){if(x.com)s[nrm(x.com)]=x.com;});taches().forEach(function(t){var c=tacheCom(t.a);if(c)s[nrm(c)]=c;});return s;}
function trouverCommercial(q){var W=mots(q),C=commerciaux(),k;for(k in C){var T=k.split(' ');if(T.every(function(t){return VIDE[t]||W.some(function(w){return motProche(w,t)>=2;});})&&T.some(function(t){return !VIDE[t];}))return C[k];}
  if(/\bmes\b|\bmoi\b/.test(nrm(q))){var u=window.CRM_USER;if(u&&u.full_name)return String(u.full_name);}return null;}
function marques(){var s={};offres().forEach(function(x){if(x.marque)s[nrm(x.marque)]=x.marque;});return s;}
function trouverMarque(q){var W=mots(q),M=marques(),k;for(k in M){if(k&&W.indexOf(k)>=0)return M[k];}return null;}
/* période : renvoie {du,au,label} (bornes incluses, AAAA-MM-JJ) */
function periode(q,defaut){var n=' '+nrm(q)+' ',d=new Date(),Y=d.getFullYear(),M=d.getMonth()+1,m;
  function mois(y,mo){var a=y+'-'+pad(mo)+'-01',fin=new Date(y,mo,0);return {du:a,au:iso(fin),label:MOIS_FR[mo-1]+' '+y};}
  if(/ aujourd ?hui /.test(n))return {du:today(),au:today(),label:'aujourd’hui'};
  if(/ (mois dernier|mois precedent|mois passe) /.test(n)){var x=new Date(Y,M-2,1);return mois(x.getFullYear(),x.getMonth()+1);}
  if(/ (ce mois|mois en cours|mois courant|du mois|cemois) /.test(n))return mois(Y,M);
  if(/ (annee derniere|annee precedente|l an dernier|an dernier|annee passee) /.test(n))return {du:(Y-1)+'-01-01',au:(Y-1)+'-12-31',label:String(Y-1)};
  var ym=/ (20\d\d) /.exec(n),yy=ym?Number(ym[1]):null;
  var tm=/ (?:t|trimestre )([1-4]) /.exec(n)||/ ([1-4])(?:er|e|eme) trimestre /.exec(n);if(tm){var t=Number(tm[1]),y0=yy||Y;return {du:y0+'-'+pad(3*t-2)+'-01',au:iso(new Date(y0,3*t,0)),label:'T'+t+' '+y0};}
  for(var i=0;i<12;i++){if(new RegExp(' '+MOIS[i]+' ').test(n))return mois(yy||Y,i+1);}
  for(var k in MOIS_ABR){if(new RegExp(' '+k+' ').test(n))return mois(yy||Y,MOIS_ABR[k]);}
  if(yy)return {du:yy+'-01-01',au:yy+'-12-31',label:String(yy)};
  if(/ (cette annee|annee en cours|de l annee|cette an) /.test(n))return {du:Y+'-01-01',au:Y+'-12-31',label:String(Y)};
  if(/ (cette semaine|semaine) /.test(n)){var w=new Date(d);var dd=(w.getDay()+6)%7;w.setDate(w.getDate()-dd);var e=new Date(w);e.setDate(w.getDate()+6);return {du:iso(w),au:iso(e),label:'cette semaine'};}
  return defaut===undefined?{du:Y+'-01-01',au:Y+'-12-31',label:String(Y)}:defaut;}
function regroupement(q){var n=' '+nrm(q)+' ';if(/ par mois | mensuel /.test(n))return 'mois';if(/ par client /.test(n))return 'client';if(/ par (categorie|type|famille|activite) /.test(n))return 'cat';if(/ par (commercial|commerciaux|vendeur) /.test(n))return 'com';if(/ par marque /.test(n))return 'marque';return null;}
function has(q,re){return re.test(' '+nrm(q)+' ');}

/* ---------- réponses ---------- */
function R(titre){return {titre:titre,sous:'',kpis:[],lignes:[],table:null,actions:[],suggestions:[],note:'',refus:[],texte:[]};}
function refus(mod){var L={offres:'Offres',billing:'Facturation',sav:'SAV',clients:'Clients',machines:'Parc machines',communication:'Tâches & Rappels',projetos:'Projets'};
  var r=R('Information non autorisée');r.note='Cette information relève du module « '+(L[mod]||mod)+' », qui n’est pas autorisé pour votre profil.';r.refus.push(mod);return r;}
function marge(v){return PA()?v:null;}
function lienClient(c){return {label:'Ouvrir la fiche',fn:'client',args:[cid(c)]};}

function repClient(c){
  var id=cid(c),t=today(),r=R(cname(c)+(c[F('city')]?' · '+c[F('city')]:''));
  var k=(Array.isArray(c.Contacts)?c.Contacts:[]).filter(function(x){return x&&x.key;})[0];
  r.sous=[c[F('activity')]||'',k?'contact clé : '+(k.name||'')+(k.position?' ('+k.position+')':'')+(k.mobile?' · '+k.mobile:''):''].filter(Boolean).join(' · ');
  if(CAN('offres')){var O=offres().filter(function(x){return x.c===c;}),oc=O.filter(enCours),ht=oc.reduce(function(s,x){return s+(x.m.dev==='EUR'&&x.m.ht?x.m.ht:0);},0);
    r.kpis.push({v:String(oc.length),l:oc.length>1?'offres en cours':'offre en cours'});r.kpis.push({v:eur0(ht),l:'HT en offre'});
    oc.slice(0,5).forEach(function(x){r.lignes.push({g:'Offre '+(x.id||'sans n°')+' · '+[x.marque,x.o.machine||x.type].filter(Boolean).join(' · '),d:x.p!=null?x.p+' %':'—',act:{fn:'offre',args:[id,x.i]}});});
    if(oc.length>5)r.lignes.push({g:'… et '+(oc.length-5)+' autre(s) offre(s) en cours',d:''});}
  if(CAN('billing')){var FA=factures().filter(function(x){return x.c===c;}),du=FA.filter(function(x){return x.solde>0.005;}),reste=du.reduce(function(s,x){return s+x.solde;},0);
    r.kpis.push({v:eur0(reste),l:'reste à payer',cls:reste>0.005?'warn':'ok'});
    du.slice(0,5).forEach(function(x){r.lignes.push({g:'Facture '+(x.f.number||'')+' · '+eur(x.a)+' HT'+(x.p?' · payé '+eur(x.p):''),d:'solde '+eur(x.solde),cls:'warn',act:{fn:'facture',args:[id,x.f.id]}});});
    var an=String(new Date().getFullYear()),fa=FA.filter(function(x){return x.date.slice(0,4)===an;}).reduce(function(s,x){return s+x.a;},0);r.kpis.push({v:eur0(fa),l:'facturé '+an});}
  if(CAN('machines')){var nm=(Array.isArray(c.Machines)?c.Machines:[]).length;r.kpis.push({v:String(nm),l:nm>1?'machines':'machine'});}
  if(CAN('sav')){var S=savs().filter(function(x){return x.cid===id&&savOuvert(x);});r.kpis.push({v:String(S.length),l:'SAV ouvert'+(S.length>1?'s':''),cls:S.length?'warn':''});
    S.slice(0,3).forEach(function(x){r.lignes.push({g:savType(x.iv.type)+' · '+x.mlabel+(x.iv.date?' · '+frD(x.iv.date):''),d:savRetard(x)?'en retard':savStatut(x.iv.statut),cls:savRetard(x)?'bad':'warn',act:{fn:'sav',args:[id,x.iv.id]}});});}
  if(CAN('communication')){var TT=taches().filter(function(e){return e.a&&String(e.a.clientId||cid(e.a.client))===id;}),late=TT.filter(function(e){return e.d!=null&&e.d<0;});
    r.kpis.push({v:String(late.length),l:'tâche'+(late.length>1?'s':'')+' en retard',cls:late.length?'bad':''});
    TT.slice(0,3).forEach(function(e){r.lignes.push({g:'Tâche : '+tacheTxt(e.a),d:e.d==null?'sans date':e.d<0?'retard '+(-e.d)+' j':e.d===0?'aujourd’hui':'dans '+e.d+' j',cls:e.d!=null&&e.d<0?'bad':''});});}
  if(CAN('projetos')){projets().filter(function(p){return p.client===c;}).slice(0,3).forEach(function(p){var a=projAv(p.projet);r.lignes.push({g:'Projet : '+projNom(p),d:a+' % · '+projPhase(a),act:{fn:'projet',args:[String(p.projet.id)]}});});}
  var lv=c[F('lastVisit')];r.lignes.push({g:'Dernière visite / contact',d:lv?String(lv):'non renseignée',cls:lv?'':'mut'});
  if(CAN('clients'))r.actions.push(lienClient(c));
  r.suggestions=['factures impayées '+cname(c),'offres '+cname(c),'SAV '+cname(c)];
  r.note='Calculé à l’instant depuis les données du CRM · lecture seule';return r;}

function repOffre(x){var c=x.c,o=x.o,t=today(),r=R('Offre '+(x.id||'sans n°')+' · '+cname(c));
  r.lignes.push({g:'Marque · type',d:[x.marque,x.type].filter(Boolean).join(' · ')||'—'});
  if(o.machine)r.lignes.push({g:'Machine',d:String(o.machine)});
  r.lignes.push({g:'Commercial',d:x.com||'—'});
  r.lignes.push({g:'Envoyée le',d:frD(o.sentDate)});
  var e=String(o.echeance||'').slice(0,10);if(e){var dj=jours(e,t);r.lignes.push({g:'Échéance',d:frD(e)+(enCours(x)&&dj>0?' · dépassée de '+dj+' j':''),cls:enCours(x)&&dj>0?'bad':''});}
  r.lignes.push({g:'État',d:x.etat,cls:x.etat==='gagnée'||x.etat==='facturée'?'ok':x.etat==='perdue'?'bad':''});
  r.lignes.push({g:'Probabilité',d:x.p!=null?x.p+' %':'—'});
  var nl=Array.isArray(o.lignes)?o.lignes.length:0,np=Array.isArray(o.positions)?o.positions.length:0;
  r.lignes.push({g:'Montant',d:(x.m.ht!=null?(x.m.dev==='EUR'?eur(x.m.ht):x.m.ht.toLocaleString('fr-FR',{minimumFractionDigits:2})+' '+x.m.dev)+' HT':'—')+(np?' · '+np+' POS':'')+(nl?' · '+nl+' lignes':'')});
  if(x.m.marge!=null&&x.m.ht)r.lignes.push({g:'Marge prévue',d:pct(100*x.m.marge/x.m.ht)+' · '+eur(x.m.marge)});else if(!PA()&&nl)r.lignes.push({g:'Marge prévue',d:'🔒 réservée (droit « prix d’achat »)',cls:'lock'});
  if(x.f&&CAN('billing'))r.lignes.push({g:'Facture liée',d:String(x.f.number||'')+(x.f.date?' du '+frD(x.f.date):''),cls:'ok'});
  if(CAN('projetos')){var P=projets().filter(function(p){try{var po=projetOffre(p.client,p.projet);return p.client===c&&po===o;}catch(er){return false;}})[0];
    if(P){var a=projAv(P.projet);r.lignes.push({g:'Projet',d:a+' % · '+projPhase(a)});r.bar=a/2;r.actions.push({label:'Projet',fn:'projet',args:[String(P.projet.id)]});}}
  r.actions.unshift({label:'Aperçu',fn:'offre',args:[cid(c),x.i]});if(CAN('clients'))r.actions.push(lienClient(c));
  if(enCours(x)&&e&&jours(e,t)>0)r.note='Suggestion : l’échéance est dépassée ; une relance est conseillée.';else r.note='Calculé à l’instant depuis les données du CRM · lecture seule';
  return r;}

function repCA(q,cl){var P=periode(q),g=regroupement(q)||(P.du.slice(0,4)===P.au.slice(0,4)&&P.du.slice(5,7)==='01'&&P.au.slice(5,7)==='12'?'mois':'cat'),
  L=factures().filter(function(x){return x.date>=P.du&&x.date<=P.au&&(!cl||x.c===cl);});
  var tot=L.reduce(function(s,x){return s+x.a;},0),pay=L.reduce(function(s,x){return s+Math.min(x.p,x.a);},0);
  var r=R('Chiffre d’affaires facturé · '+P.label+(cl?' · '+cname(cl):'')+' (HT)');
  r.kpis=[{v:eur0(tot),l:'facturé HT'},{v:eur0(pay),l:'encaissé'},{v:eur0(Math.max(0,tot-pay)),l:'reste à payer',cls:tot-pay>0.005?'warn':'ok'},{v:String(L.length),l:L.length>1?'factures':'facture'}];
  if(PA()){var ok=0,b=0;L.forEach(function(x){var m=benef(x.f);if(m!=null){ok++;b+=m;}});if(ok)r.kpis.push({v:eur0(b),l:'bénéfice ('+ok+'/'+L.length+' calculables)'});}
  var grp={},ord=[];function add(k,lab,x){if(!grp[k]){grp[k]={lab:lab,n:0,v:0};ord.push(k);}grp[k].n++;grp[k].v+=x.a;}
  var OF=null;if(g==='com'||g==='marque'){OF={};offres().forEach(function(o){if(o.id)OF[cid(o.c)+'|'+o.id]=o;});}
  L.forEach(function(x){if(g==='mois'){var m=Number(x.date.slice(5,7));add(x.date.slice(0,7),MOIS_FR[m-1]+' '+x.date.slice(0,4),x);}
    else if(g==='client')add(cid(x.c),cname(x.c),x);
    else if(g==='com'||g==='marque'){var oo=x.f.offreOrigine&&OF[cid(x.c)+'|'+x.f.offreOrigine.offerId];var v=oo?(g==='com'?oo.com:oo.marque):'';add(v||'~',v||'Non renseigné',x);}
    else{var k=catOf(x);add(k,catLabel(k),x);}});
  if(g==='mois')ord.sort();else ord.sort(function(a,b){return grp[b].v-grp[a].v;});
  var mx=ord.reduce(function(s,k){return Math.max(s,grp[k].v);},0);
  var tete={mois:'Mois',client:'Client',cat:'Catégorie',com:'Commercial',marque:'Marque'}[g];
  r.table={cols:[tete,'Factures','CA HT'],rows:ord.map(function(k){return [grp[k].lab,String(grp[k].n),eur0(grp[k].v),mx?grp[k].v/mx:0];}),total:['Total',String(L.length),eur0(tot)],mod:'billing'};
  if(!L.length){r.table=null;r.note='Aucune facture sur cette période.';}
  ['mois','cat','client','com'].filter(function(x){return x!==g;}).forEach(function(x){r.suggestions.push('CA '+P.label+' par '+{mois:'mois',cat:'catégorie',client:'client',com:'commercial'}[x]);});
  if(g==='com'||g==='marque')r.note='Commercial / marque : ceux de l’offre d’origine de chaque facture (« Non renseigné » sinon).';
  else if(!r.note)r.note='Montants HT des factures du registre, par date de facture.';
  return r;}

function repImpayes(cl){var t=today(),L=factures().filter(function(x){return x.solde>0.005&&(!cl||x.c===cl);}).sort(function(a,b){return a.date<b.date?-1:1;});
  var tot=L.reduce(function(s,x){return s+x.solde;},0),r30=L.filter(function(x){var d=jours(x.date,t);return d!=null&&d>30;});
  var r=R((L.length?L.length+' facture'+(L.length>1?'s':'')+' non soldée'+(L.length>1?'s':''):'Aucune facture impayée')+(cl?' · '+cname(cl):''));
  r.kpis=[{v:eur0(tot),l:'reste à payer',cls:tot>0.005?'warn':'ok'},{v:String(r30.length),l:'de plus de 30 jours',cls:r30.length?'bad':''},{v:String(new Set(L.map(function(x){return x.c;})).size),l:'client(s)'}];
  L.slice(0,12).forEach(function(x){var d=jours(x.date,t);r.lignes.push({g:(x.f.number||'')+' · '+cname(x.c)+' · '+frD(x.date),d:eur(x.solde)+(d>30?' · '+d+' j':''),cls:d>30?'bad':'warn',act:{fn:'facture',args:[cid(x.c),x.f.id]}});});
  if(L.length>12)r.lignes.push({g:'… et '+(L.length-12)+' autre(s)',d:''});
  r.note='Solde = montant HT − montant payé, d’après le registre des factures.';r.exportRows={cols:['Facture','Client','Date','Montant HT','Payé','Solde'],rows:L.map(function(x){return [x.f.number||'',cname(x.c),frD(x.date),x.a,x.p,x.solde];}),mod:'billing'};
  return r;}

function repOffres(q,cl){var t=today(),n=' '+nrm(q)+' ',L=offres().filter(function(x){return !cl||x.c===cl;}),titre='Offres en cours',f=enCours;
  var com=trouverCommercial(q),mq=trouverMarque(q),g=regroupement(q);
  if(/ (relanc|a relancer|relance) /.test(n)||/ relanc/.test(n)){f=function(x){return aRelancer(x,t);};titre='Offres à relancer';}
  else if(/ (gagne|gagnee|gagnees|gagnes|signe|signee|signees|accepte|acceptee|acceptees) /.test(n)){f=function(x){return x.k==='win';};titre='Offres gagnées';}
  else if(/ (perdu|perdue|perdues|refuse|refusee|refusees) /.test(n)){f=function(x){return x.k==='lost';};titre='Offres perdues';}
  else if(/ (forte probabilite|haute probabilite|probables|probabilite) /.test(n)){var s=70,m=/ (\d{2}) ?%? /.exec(n);if(m&&Number(m[1])<=100)s=Number(m[1]);f=function(x){return enCours(x)&&x.p!=null&&x.p>=s;};titre='Offres en cours à probabilité ≥ '+s+' %';}
  else if(/ (attente|en attente|depuis) /.test(n)){var jd=30,mj=/ (\d+) ?(j|jours) /.exec(n);if(mj)jd=Number(mj[1]);f=function(x){var d=jours(x.o.sentDate||'',t);return enCours(x)&&d!=null&&d>jd;};titre='Offres en attente depuis plus de '+jd+' jours';}
  else if(/ (facturee|facturees|converties|convertie) /.test(n)){f=function(x){return x.etat==='facturée';};titre='Offres facturées';}
  else if(/ (toutes|tout) /.test(n)){f=function(){return true;};titre='Toutes les offres';}
  var P=/ (20\d\d|mois|annee|trimestre|janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre) /.test(n)?periode(q):null;
  L=L.filter(function(x){return f(x)&&(!com||nrm(x.com)===nrm(com))&&(!mq||nrm(x.marque)===nrm(mq))&&(!P||(String(x.o.sentDate||'').slice(0,10)>=P.du&&String(x.o.sentDate||'').slice(0,10)<=P.au));});
  titre+=(com?' · '+com:'')+(mq?' · '+mq:'')+(P?' · '+P.label:'')+(cl?' · '+cname(cl):'');
  var eurL=L.filter(function(x){return x.m.dev==='EUR'&&x.m.ht;}),ht=eurL.reduce(function(s,x){return s+x.m.ht;},0),pond=eurL.reduce(function(s,x){return s+(x.p!=null?x.m.ht*x.p/100:0);},0);
  var r=R(titre);r.kpis=[{v:String(L.length),l:L.length>1?'offres':'offre'},{v:eur0(ht),l:'montant HT'},{v:eur0(pond),l:'pondéré (× probabilité)'}];
  if(PA()){var mg=L.reduce(function(s,x){return s+(x.m.marge||0);},0),hm=L.filter(function(x){return x.m.marge!=null;}).reduce(function(s,x){return s+(x.m.ht||0);},0);if(hm)r.kpis.push({v:pct(100*mg/hm),l:'marge prévue'});}
  if(g==='com'||g==='marque'||g==='client'){var G={},o=[];L.forEach(function(x){var k=g==='com'?(x.com||'Non renseigné'):g==='marque'?(x.marque||'Non renseignée'):cname(x.c);if(!G[k]){G[k]={n:0,v:0};o.push(k);}G[k].n++;G[k].v+=(x.m.dev==='EUR'&&x.m.ht)?x.m.ht:0;});
    o.sort(function(a,b){return G[b].v-G[a].v;});var mx=o.reduce(function(s,k){return Math.max(s,G[k].v);},0);
    r.table={cols:[{com:'Commercial',marque:'Marque',client:'Client'}[g],'Offres','Montant HT'],rows:o.map(function(k){return [k,String(G[k].n),eur0(G[k].v),mx?G[k].v/mx:0];}),total:['Total',String(L.length),eur0(ht)],mod:'offres'};}
  else{L.sort(function(a,b){return (b.m.ht||0)-(a.m.ht||0);});L.slice(0,12).forEach(function(x){var e=String(x.o.echeance||'').slice(0,10),dj=e?jours(e,t):null;
    r.lignes.push({g:(x.id||'sans n°')+' · '+cname(x.c)+(x.com?' · '+x.com:''),d:(x.m.ht!=null?(x.m.dev==='EUR'?eur0(x.m.ht):x.m.ht+' '+x.m.dev):'—')+(x.p!=null&&x.k==='run'?' · '+x.p+' %':'')+(enCours(x)&&dj>0?' · échue '+dj+' j':''),cls:enCours(x)&&dj>0?'bad':'',act:{fn:'offre',args:[cid(x.c),x.i]}});});
    if(L.length>12)r.lignes.push({g:'… et '+(L.length-12)+' autre(s)',d:''});}
  if(titre.indexOf('à relancer')>=0)r.note='À relancer : offre en cours dont l’échéance est dépassée, ou envoyée il y a plus de 30 jours sans échéance.';
  r.exportRows={cols:['Offre','Client','Commercial','Marque','Envoyée','Échéance','État','Probabilité','Montant HT','Devise'],rows:L.map(function(x){return [x.id,cname(x.c),x.com,x.marque,frD(x.o.sentDate),frD(x.o.echeance),x.etat,x.p,x.m.ht,x.m.dev];}),mod:'offres'};
  if(!g)r.suggestions=['offres en cours par commercial','offres en cours par marque','offres à relancer'];
  return r;}

function repSAV(q,cl){var n=' '+nrm(q)+' ',L=savs().filter(function(x){return (!cl||x.c===cl);}),retard=/ retard /.test(n);
  var O=L.filter(savOuvert),S=retard?O.filter(savRetard):O;
  var r=R((retard?'SAV en retard':'SAV ouverts')+(cl?' · '+cname(cl):''));
  r.kpis=[{v:String(O.length),l:'ouvert'+(O.length>1?'s':''),cls:O.length?'warn':''},{v:String(O.filter(savRetard).length),l:'en retard',cls:O.filter(savRetard).length?'bad':''},{v:String(O.filter(function(x){return x.iv.statut==='en_cours';}).length),l:'en cours'}];
  S.sort(function(a,b){return String(a.iv.date||'9')<String(b.iv.date||'9')?-1:1;}).slice(0,12).forEach(function(x){r.lignes.push({g:savType(x.iv.type)+' · '+x.client+' · '+x.mlabel,d:(x.iv.date?frD(x.iv.date)+' · ':'')+(savRetard(x)?'en retard':savStatut(x.iv.statut)),cls:savRetard(x)?'bad':'',act:{fn:'sav',args:[x.cid,x.iv.id]}});});
  if(!S.length)r.note=retard?'Aucune intervention en retard.':'Aucune intervention ouverte.';else r.note='Ouvert = planifiée ou en cours ; en retard = planifiée à une date passée.';
  r.actions.push({label:'Ouvrir le SAV',fn:'module',args:['sav']});return r;}

function repTaches(q,cl){var n=' '+nrm(q)+' ',com=trouverCommercial(q),L=taches().filter(function(e){return e.a&&(!cl||e.a.client===cl||String(e.a.clientId)===cid(cl))&&(!com||nrm(tacheCom(e.a))===nrm(com));});
  var late=L.filter(function(e){return e.d!=null&&e.d<0;}),auj=L.filter(function(e){return e.d===0;}),sem=L.filter(function(e){return e.d!=null&&e.d>=0&&e.d<=7;});
  var mode=/ (retard) /.test(n)?'retard':/ (aujourd ?hui|du jour) /.test(n)?'auj':/ semaine /.test(n)?'sem':'tout';
  var S=mode==='retard'?late:mode==='auj'?auj:mode==='sem'?sem:L;
  var r=R({retard:late.length+' tâche'+(late.length>1?'s':'')+' en retard',auj:auj.length+' tâche'+(auj.length>1?'s':'')+' aujourd’hui',sem:sem.length+' tâche'+(sem.length>1?'s':'')+' sur 7 jours',tout:L.length+' tâche'+(L.length>1?'s':'')+' à traiter'}[mode]+(com?' · '+com:'')+(cl?' · '+cname(cl):''));
  r.kpis=[{v:String(L.length),l:'à traiter'},{v:String(late.length),l:'en retard',cls:late.length?'bad':''},{v:String(auj.length),l:'aujourd’hui'}];
  S.slice(0,12).forEach(function(e){r.lignes.push({g:tacheTxt(e.a)+(tacheCli(e.a)?' · '+tacheCli(e.a):'')+(tacheCom(e.a)?' · '+tacheCom(e.a):''),d:e.d==null?'sans date':e.d<0?'retard '+(-e.d)+' j':e.d===0?'aujourd’hui':'dans '+e.d+' j',cls:e.d!=null&&e.d<0?'bad':''});});
  if(S.length>12)r.lignes.push({g:'… et '+(S.length-12)+' autre(s)',d:''});
  r.actions.push({label:'Ouvrir les Tâches',fn:'module',args:['tasks']});return r;}

function repProjets(q,cl){var n=' '+nrm(q)+' ',L=projets().filter(function(p){return !cl||p.client===cl;}),fin=/ (termine|termines|finis|fini) /.test(n);
  var S=L.filter(function(p){var a=projAv(p.projet);return fin?a>=200:a<200;});
  var r=R((fin?'Projets terminés':'Projets en cours')+(cl?' · '+cname(cl):''));
  var av=L.filter(function(p){return projAv(p.projet)<100;}).length,ap=L.filter(function(p){var a=projAv(p.projet);return a>=100&&a<200;}).length,fi=L.length-av-ap;
  r.kpis=[{v:String(av),l:'avant validation'},{v:String(ap),l:'validés, en réalisation'},{v:String(fi),l:'terminés'},{v:eur0(S.reduce(function(s,p){return s+projMontant(p);},0)),l:'montant HT ('+(fin?'terminés':'en cours')+')'}];
  S.sort(function(a,b){return projAv(b.projet)-projAv(a.projet);}).slice(0,12).forEach(function(p){var a=projAv(p.projet);r.lignes.push({g:projNom(p),d:a+' % · '+projPhase(a),act:{fn:'projet',args:[String(p.projet.id)]}});});
  if(S.length>12)r.lignes.push({g:'… et '+(S.length-12)+' autre(s)',d:''});
  r.note='Avancement de 0 à 200 % : 100 % = validation, 200 % = terminé.';r.actions.push({label:'Ouvrir les Projets',fn:'module',args:['projetos']});return r;}

function repTop(q){var n=' '+nrm(q)+' ',N=10,m=/ (\d{1,2}) /.exec(n);if(m)N=Math.max(1,Math.min(50,Number(m[1])));
  var parOffre=/ (offre|offres|potentiel|pipeline) /.test(n)||!CAN('billing'),P=periode(q),G={};
  if(parOffre){offres().filter(enCours).forEach(function(x){if(x.m.dev!=='EUR'||!x.m.ht)return;var k=cid(x.c);if(!G[k])G[k]={c:x.c,v:0,n:0};G[k].v+=x.m.ht;G[k].n++;});}
  else factures().filter(function(x){return x.date>=P.du&&x.date<=P.au;}).forEach(function(x){var k=cid(x.c);if(!G[k])G[k]={c:x.c,v:0,n:0};G[k].v+=x.a;G[k].n++;});
  var L=Object.keys(G).map(function(k){return G[k];}).sort(function(a,b){return b.v-a.v;}).slice(0,N),mx=L.length?L[0].v:0;
  var r=R('Top '+N+' des clients · '+(parOffre?'offres en cours (HT)':'CA facturé '+P.label+' (HT)'));
  r.table={cols:['Client',parOffre?'Offres':'Factures','Montant HT'],rows:L.map(function(x){return [cname(x.c),String(x.n),eur0(x.v),mx?x.v/mx:0];}),mod:parOffre?'offres':'billing'};
  if(!L.length){r.table=null;r.note='Aucune donnée pour ce classement.';}
  r.suggestions=[parOffre?'top 10 clients CA '+P.label:'top 10 clients offres en cours'];return r;}

function repParc(q,cl){var n=nrm(q),L=[];try{L=window.MGT_PARC?MGT_PARC.collect():[];}catch(e){L=[];}
  var W=mots(q).filter(function(w){return !VIDE[w]&&!/^(machine|machines|parc|installee|installees|installe|nombre|combien|total|marque|marques)$/.test(w);});
  if(cl)L=L.filter(function(m){return m.cid===cid(cl);});
  var S=W.length&&!cl?L.filter(function(m){var h=nrm(m.hay||'');return W.every(function(w){return h.indexOf(w)>=0;});}):L;if(W.length&&!cl&&!S.length)S=L;
  var r=R('Parc machines'+(cl?' · '+cname(cl):'')+(S!==L&&!cl?' · « '+W.join(' ')+' »':''));
  var G={},o=[];S.forEach(function(m){var k=m.marque||m.commercial||'Non renseigné';if(!G[k]){G[k]=0;o.push(k);}G[k]++;});o.sort(function(a,b){return G[b]-G[a];});
  r.kpis=[{v:String(S.length),l:'machine'+(S.length>1?'s':'')},{v:String(new Set(S.map(function(m){return m.cid;})).size),l:'client(s)'}];
  var mx=o.length?G[o[0]]:0;if(!cl)r.table={cols:['Marque / machine','Nombre',''],rows:o.slice(0,15).map(function(k){return [k,String(G[k]),'',mx?G[k]/mx:0];}),mod:'machines'};
  if(cl)S.slice(0,12).forEach(function(m){r.lignes.push({g:[m.commercial,m.model].filter(Boolean).join(' ')||'Machine',d:m.serial?'n° '+m.serial:''});});
  r.actions.push({label:'Ouvrir le parc',fn:'module',args:['machines']});return r;}

function repInvest(q){var n=' '+nrm(q)+' ',ym=/ (20\d\d) /.exec(n),Y=ym?ym[1]:String(new Date().getFullYear()+(/ (prochain|prochaine|l an prochain) /.test(n)?1:0));
  var L=offres().filter(function(x){return String(x.o.investAnnee||'')===Y&&x.k!=='lost';});
  var r=R('Investissements prévus en '+Y);var ht=L.reduce(function(s,x){return s+(x.m.dev==='EUR'&&x.m.ht?x.m.ht:0);},0);
  r.kpis=[{v:String(L.length),l:'offre(s)'},{v:eur0(ht),l:'montant HT'}];
  L.sort(function(a,b){return (b.m.ht||0)-(a.m.ht||0);}).slice(0,12).forEach(function(x){r.lignes.push({g:(x.id||'')+' · '+cname(x.c)+(x.o.investSemestre?' · '+x.o.investSemestre:''),d:x.m.ht!=null?eur0(x.m.ht):'—',act:{fn:'offre',args:[cid(x.c),x.i]}});});
  r.note='D’après l’année d’investissement saisie dans chaque offre (offres perdues exclues).';return r;}

var AIDE=[['Situation d’un client','situation client …'],['Avancement d’une offre','avancement offre 26-0000539'],['Projets en cours','projets en cours'],['CA du mois','CA ce mois'],['CA de l’année par mois','CA 2026 par mois'],
  ['Factures impayées','factures impayées'],['Offres à relancer','offres à relancer'],['Offres par commercial','offres en cours par commercial'],['SAV ouverts','SAV ouverts'],['Tâches en retard','tâches en retard'],['Top 10 clients','top 10 clients'],['Parc machines','parc machines'],['Investissements prévus','investissements prévus 2027']];
function repAide(){var r=R('Questions que je sais traiter');r.sous='Écrivez librement : les accents et les majuscules ne comptent pas.';
  r.lignes=[{g:'Un client',d:'« situation Sotufil », « factures impayées Sotufil »'},{g:'Une offre / un projet',d:'« avancement offre 539 », « projets en cours »'},{g:'Chiffre d’affaires',d:'« CA ce mois », « CA 2026 par mois / par catégorie / par client »'},
    {g:'Offres',d:'« offres à relancer », « offres en cours par commercial », « offres gagnées 2026 »'},{g:'Suivi',d:'« SAV ouverts », « tâches en retard », « tâches de Jaafer »'},{g:'Classements',d:'« top 10 clients », « parc machines MACPI »'},{g:'Statistiques',d:'« part des pièces MACPI, Morgan, Lotus 2026 », « visites terminées / tâches de bureau », « taux de transformation par commercial » : tapez « aide statistiques »'}];
  r.lignes.forEach(function(l){l.cls='long';});
  r.note='Je réponds uniquement à partir des données du CRM, selon vos droits, sans rien modifier.';return r;}
function repInconnu(q){var r=R('Je n’ai pas cette question telle quelle');r.sous='Questions proches que je sais traiter :';var n=' '+nrm(q)+' ',S=[];
  if(/ (potentiel|futur|prochain|prevision|prevu|avenir) /.test(n))S.push('offres en cours à forte probabilité','investissements prévus '+(new Date().getFullYear()+1),'top 10 clients offres en cours');
  if(/ (argent|paye|payer|doit|dette|retard) /.test(n))S.push('factures impayées','tâches en retard');
  if(/ (vente|vendu|resultat|performance|chiffre) /.test(n))S.push('CA cette année par mois','offres gagnées');
  ['situation client …','CA ce mois','offres à relancer','projets en cours','SAV ouverts'].forEach(function(x){if(S.length<5&&S.indexOf(x)<0)S.push(x);});
  r.suggestions=S.slice(0,5);r.note='Je réponds uniquement à partir des données du CRM, sans rien inventer.';return r;}

function choixClients(L,q){var r=R('Plusieurs clients correspondent');r.sous='Précisez lequel :';L.slice(0,8).forEach(function(c){r.suggestions.push('situation '+cname(c));});return r;}
function choixOffres(L){var r=R('Plusieurs offres correspondent');r.sous='Précisez laquelle :';L.slice(0,8).forEach(function(x){r.suggestions.push('avancement offre '+x.id);});return r;}

/* ---------- aiguillage ---------- */
function demander(texte){
  var q=String(texte||'').trim(),n=' '+nrm(q)+' ';var t0=Date.now(),rep;
  try{
    if(window.MGT_A14_STATS&&(rep=MGT_A14_STATS.repondre(q))){/* V4.7.1_A14 : statistiques libres */}
    else if(!nrm(q)||/ (aide|help|que sais tu|quoi demander|exemples?) /.test(n))rep=repAide();
    else{
      var CL=null,cls=null;function client1(){if(cls===null){cls=trouverClients(q);}return cls;}
      var veutCA=/ (ca|chiffre d affaire|chiffre d affaires|chiffres d affaires|facture|factures|facturation|facture|vente|ventes|benefice|benefices|encaisse|encaissement) /.test(n)&&!/ (impaye|impayee|impayees|impayes|non paye|non payee|non payees|reste a payer|solde|soldes|creance|creances|relance) /.test(n);
      var veutImp=/ (impaye|impayee|impayees|impayes|non paye|non payee|non payees|reste a payer|soldes?|creances?|doit|doivent|retard de paiement) /.test(n);
      var veutOffreN=trouverOffres(q);
      var mod=null;
      if(veutOffreN.length&&!/ (top|classement) /.test(n)){mod='offreN';}
      else if(/ (top|meilleurs?|plus gros|classement|premiers clients) /.test(n))mod='top';
      else if(veutImp)mod='imp';
      else if(veutCA)mod='ca';
      else if(/ (sav|intervention|interventions|panne|pannes|depannage) /.test(n))mod='sav';
      else if(/ (tache|taches|rappel|rappels|a faire|todo) /.test(n)||(/ retard /.test(n)&&!/ offre/.test(n)))mod='taches';
      else if(/ (invest|investissement|investissements) /.test(n))mod='invest';
      else if(/ (projet|projets|chantier|chantiers) /.test(n))mod='projets';
      else if(/ (offre|offres|devis|pipeline|relancer|relance|propositions?) /.test(n))mod='offres';
      else if(/ (machine|machines|parc|installee|installees) /.test(n))mod='parc';
      var need={offreN:'offres',top:'clients',imp:'billing',ca:'billing',sav:'sav',taches:'communication',invest:'offres',projets:'projetos',offres:'offres',parc:'machines'};
      if(mod&&mod!=='offreN'&&mod!=='top'&&!CAN(need[mod]))rep=refus(need[mod]);
      else if(mod==='offreN'){if(!CAN('offres'))rep=refus('offres');else if(veutOffreN.length>1)rep=choixOffres(veutOffreN);else rep=repOffre(veutOffreN[0]);}
      else{
        var L=client1();if(L.length>1&&mod!=='top'){rep=choixClients(L,q);}
        else{CL=L.length===1?L[0]:null;
          if(mod==='top')rep=repTop(q);else if(mod==='imp')rep=repImpayes(CL);else if(mod==='ca')rep=repCA(q,CL);else if(mod==='sav')rep=repSAV(q,CL);
          else if(mod==='taches')rep=repTaches(q,CL);else if(mod==='invest')rep=repInvest(q);else if(mod==='projets')rep=repProjets(q,CL);else if(mod==='offres')rep=repOffres(q,CL);else if(mod==='parc')rep=repParc(q,CL);
          else if(CL){rep=CAN('clients')||CAN('offres')||CAN('billing')?repClient(CL):refus('clients');}
          else if(/ (situation|fiche) /.test(n)||(/ client /.test(n)&&mots(q).length<=2)){rep=R('De quel client s’agit-il ?');rep.sous='Je n’ai reconnu aucun nom de client dans la question.';rep.note='Écrivez une partie de son nom, par exemple « situation Sotufil ».';}
          else rep=repInconnu(q);}}}
  }catch(e){globalThis.__mgtC&&globalThis.__mgtC(1310,e);rep=R('Je n’ai pas pu calculer cette réponse');rep.note='Erreur : '+(e&&e.message||e)+'. Aucune donnée n’a été modifiée.';}
  rep.question=q;rep.ms=Date.now()-t0;rep.texte=texteBrut(rep);return rep;}
function texteBrut(r){var L=[r.titre];if(r.sous)L.push(r.sous);r.kpis.forEach(function(k){L.push('- '+k.l+' : '+k.v);});r.lignes.forEach(function(l){L.push('- '+l.g+(l.d?' : '+l.d:''));});
  if(r.table){r.table.rows.forEach(function(x){L.push('- '+x[0]+' : '+x.slice(1,3).filter(Boolean).join(' · '));});if(r.table.total)L.push('- '+r.table.total[0]+' : '+r.table.total.slice(1).join(' · '));}
  if(r.a14&&window.MGT_A14_STATS)L=L.concat(MGT_A14_STATS.texte(r));
  if(r.note)L.push(r.note);return L.join('\n');}

/* ---------- affichage ---------- */
var panel=null,fil=null,input=null,ouvrant=null,dernier=null;
var CHIPS=['Pièces par marque','Visites / bureau','Transformation','CA par catégorie','Clients non visités','Situation d’un client','Avancement d’une offre','Projets en cours','CA du mois','Factures impayées','Offres à relancer','SAV ouverts','Tâches en retard','Top 10 clients'];
var CHIP_Q={'Pièces par marque':'part des pièces par marque cette année','Visites / bureau':'visites terminées par rapport aux tâches de bureau ce mois','Transformation':'taux de transformation par commercial cette année','CA par catégorie':'CA par catégorie cette année comparé à l’an dernier','Clients non visités':'clients non visités depuis 6 mois avec offre en cours','Situation d’un client':null,'Avancement d’une offre':null,'Projets en cours':'projets en cours','CA du mois':'CA ce mois','Factures impayées':'factures impayées','Offres à relancer':'offres à relancer','SAV ouverts':'SAV ouverts','Tâches en retard':'tâches en retard','Top 10 clients':'top 10 clients'};
var CHIP_P={'Situation d’un client':'situation ','Avancement d’une offre':'avancement offre '};
function rendu(r){var h='<div class="a13R" role="article"><h4>'+esc(r.titre)+'</h4>';if(r.sous)h+='<div class="a13Sous">'+esc(r.sous)+'</div>';if(r.a14&&window.MGT_A14_STATS)h+=MGT_A14_STATS.rendre(r,'haut');
  if(r.kpis.length)h+='<div class="a13K">'+r.kpis.map(function(k){return '<div><b class="'+esc(k.cls||'')+'">'+esc(k.v)+'</b><span>'+esc(k.l)+'</span></div>';}).join('')+'</div>';
  if(r.lignes.length)h+='<ul class="a13L">'+r.lignes.map(function(l,i){var g=l.act?'<button type="button" data-mgt-btn="aucun" class="a13Lien" data-a13-act="'+esc(JSON.stringify(l.act))+'">'+esc(l.g)+'</button>':'<span>'+esc(l.g)+'</span>';
    return '<li>'+g+'<span class="a13D '+esc(l.cls||'')+'">'+esc(l.d)+'</span></li>';}).join('')+'</ul>';
  if(r.bar!=null)h+='<div class="a13Bar" aria-hidden="true"><i style="width:'+Math.max(0,Math.min(100,r.bar))+'%"></i></div>';
  if(r.table){var T=r.table;h+='<div class="a13G" role="table"><div class="r h" role="row">'+T.cols.map(function(c,i){return '<span role="columnheader" class="'+(i?'n':'')+'">'+esc(c)+'</span>';}).join('')+'<span></span></div>'+
    T.rows.map(function(x){return '<div class="r" role="row"><span role="cell">'+esc(x[0])+'</span><span role="cell" class="n">'+esc(x[1])+'</span><span role="cell" class="n">'+esc(x[2])+'</span><span aria-hidden="true">'+(x[3]!=null?'<div class="a13Bar"><i style="width:'+Math.round(100*x[3])+'%"></i></div>':'')+'</span></div>';}).join('')+
    (T.total?'<div class="r h" role="row"><span role="cell">'+esc(T.total[0])+'</span><span role="cell" class="n">'+esc(T.total[1])+'</span><span role="cell" class="n">'+esc(T.total[2])+'</span><span></span></div>':'')+'</div>';}
  if(r.a14&&window.MGT_A14_STATS)h+=MGT_A14_STATS.rendre(r,'bas');
  var A=r.actions.map(function(a){return '<button type="button" data-mgt-btn="aucun" data-a13-act="'+esc(JSON.stringify(a))+'">'+esc(a.label)+'</button>';});
  var ex=r.exportRows||(r.table&&{cols:r.table.cols,rows:r.table.rows.map(function(x){return x.slice(0,3);}),mod:r.table.mod});
  if(ex&&ex.rows&&ex.rows.length&&CAN(ex.mod,'export')){r._export=ex;A.push('<button type="button" data-mgt-btn="aucun" data-a13-export="1">Exporter (CSV)</button>');}
  r.suggestions.forEach(function(s){A.push('<button type="button" data-mgt-btn="aucun" class="a13Sug" data-a13-q="'+esc(s)+'">'+esc(s)+'</button>');});
  if(A.length)h+='<div class="a13Btns">'+A.join('')+'</div>';
  if(r.note)h+='<div class="a13Src">'+esc(r.note)+'</div>';return h+'</div>';}
function creer(){if(panel)return;
  panel=document.createElement('aside');panel.id='a13Panel';panel.className='a13Panel';panel.hidden=true;panel.setAttribute('role','dialog');panel.setAttribute('aria-labelledby','a13Titre');
  panel.innerHTML='<header><div class="a13Ic" aria-hidden="true">?</div><div><b id="a13Titre">Assistant MGT</b><small>Répond depuis les données du CRM · lecture seule · selon vos droits</small></div><button type="button" data-mgt-btn="aucun" class="a13X" aria-label="Fermer l’assistant" title="Fermer">✕</button></header>'+
    '<div class="a13Fil" id="a13Fil" aria-live="polite"></div>'+
    '<div class="a13Pied"><div class="a13Chips" role="group" aria-label="Questions rapides">'+CHIPS.map(function(c){return '<button type="button" data-mgt-btn="aucun" data-a13-chip="'+esc(c)+'">'+esc(c)+'</button>';}).join('')+'</div>'+
    '<form class="a13In" autocomplete="off"><input id="a13Q" type="text" enterkeyhint="send" aria-label="Votre question" placeholder="Posez votre question… ex. « situation client Sotufil »"><button type="submit" data-mgt-btn="aucun" aria-label="Envoyer la question" title="Envoyer">➤</button></form>'+
    '<div class="a13Note">Sans IA · aucune donnée ne quitte le CRM · ne modifie rien</div></div>';
  document.body.appendChild(panel);fil=panel.querySelector('#a13Fil');input=panel.querySelector('#a13Q');
  panel.querySelector('.a13X').addEventListener('click',fermer);
  panel.querySelector('form').addEventListener('submit',function(ev){ev.preventDefault();var v=input.value.trim();if(v){input.value='';poser(v);}});
  panel.addEventListener('keydown',function(ev){if(ev.key==='Escape'){ev.stopPropagation();fermer();}});
  panel.addEventListener('click',function(ev){var b=ev.target.closest('button');if(!b||!panel.contains(b))return;
    if(b.hasAttribute('data-a13-chip')){var c=b.getAttribute('data-a13-chip');if(CHIP_Q[c])poser(CHIP_Q[c]);else{input.value=CHIP_P[c]||'';input.focus();}return;}
    if(b.hasAttribute('data-a13-q')){var s=b.getAttribute('data-a13-q');if(/…$/.test(s)){input.value=s.replace(/…$/,'');input.focus();}else poser(s);return;}
    if(b.hasAttribute('data-a13-export')){var art=b.closest('.a13R');exporter(art&&art._rep);return;}
    if(b.hasAttribute('data-a13-act')){try{agir(JSON.parse(b.getAttribute('data-a13-act')));}catch(e){globalThis.__mgtC&&globalThis.__mgtC(1311,e)}}});}
function poser(q){creer();if(panel.hidden)ouvrir();var r=demander(q);dernier=r;
  var d=document.createElement('div');d.className='a13Q';d.textContent=q;fil.appendChild(d);
  var w=document.createElement('div');w.innerHTML=rendu(r);var art=w.firstChild;art._rep=r;fil.appendChild(art);
  while(fil.children.length>40)fil.removeChild(fil.firstChild);
  try{d.scrollIntoView({block:'start'});}catch(e){fil.scrollTop=fil.scrollHeight;}return r;}
function ouvrir(q){creer();try{if(window.MGT_A14_STATS)MGT_A14_STATS.prechauffer();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(1315,e)}if(panel.hidden){ouvrant=document.activeElement;panel.hidden=false;document.documentElement.classList.add('a13Ouvert');
    if(!fil.children.length){var w=document.createElement('div');w.innerHTML=rendu(repAide());var a=w.firstChild;a._rep=null;fil.appendChild(a);}}
  if(q)poser(q);setTimeout(function(){try{input.focus({preventScroll:true});}catch(e){globalThis.__mgtC&&globalThis.__mgtC(1312,e)}},30);}
function fermer(){if(!panel||panel.hidden)return;panel.hidden=true;document.documentElement.classList.remove('a13Ouvert');var o=ouvrant;ouvrant=null;try{if(o&&o.focus&&document.contains(o))o.focus();}catch(e){globalThis.__mgtC&&globalThis.__mgtC(1313,e)}}
function petit(){return window.matchMedia?window.matchMedia('(max-width:600px)').matches:window.innerWidth<=600;}
function agir(a){var g=a.args||[];if(petit())fermer();
  try{if(a.fn==='client'){if(typeof openModule==='function')openModule('clients');setTimeout(function(){try{openClientById(g[0]);}catch(e){globalThis.__mgtC&&globalThis.__mgtC(1314,e)}},60);}
    else if(a.fn==='offre'){if(window.MGT_OFFER_PREVIEW)MGT_OFFER_PREVIEW.openCard(g[0],g[1]);}
    else if(a.fn==='facture'){if(window.MGT_FACTURE_APERCU&&g[1]!=null)MGT_FACTURE_APERCU.open(g[0],g[1]);else if(typeof openModule==='function')openModule('billing');}
    else if(a.fn==='sav'){if(window.MGT_SAV)MGT_SAV.openFiche(g[0],g[1]);}
    else if(a.fn==='projet'){if(typeof openModule==='function')openModule('projetos');setTimeout(function(){try{openProjetById(g[0]);}catch(e){globalThis.__mgtC&&globalThis.__mgtC(1315,e)}},60);}
    else if(a.fn==='module'){if(typeof openModule==='function')openModule(g[0]);}}
  catch(e){globalThis.__mgtC&&globalThis.__mgtC(1316,e)}}
function exporter(r){var ex=r&&r._export;if(!ex||!CAN(ex.mod,'export'))return;
  var cell=function(v){if(typeof v==='number')return String(Math.round(v*100)/100).replace('.',',');var s=String(v==null?'':v);return /[;"\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;};
  var csv='﻿'+[ex.cols].concat(ex.rows).map(function(row){return row.map(cell).join(';');}).join('\r\n');
  var nom='assistant_'+nrm(r.titre).replace(/ /g,'_').slice(0,50)+'_'+today()+'.csv';
  try{var b=new Blob([csv],{type:'text/csv;charset=utf-8'}),u=URL.createObjectURL(b),a=document.createElement('a');a.href=u;a.download=nom;document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(u);},2000);}
  catch(e){globalThis.__mgtC&&globalThis.__mgtC(1317,e)}}

/* ---------- points d'entrée : tuile « Assistant » et recherche globale ---------- */
var ICO='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" focusable="false" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.9A8 8 0 1 1 21 12z"/><path d="M9.6 9.4a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2-2.4 3.4"/><path d="M12 16.6h.01"/></svg>';
function tuile(){var h=document.querySelector('.hubTools');if(!h||h.querySelector('[data-a13-open]'))return;
  var b=document.createElement('button');b.type='button';b.className='hubTool a13Tuile';b.setAttribute('data-a13-open','');b.setAttribute('data-mgt-btn','carte');
  b.innerHTML=ICO+'<span>Assistant</span><small>Questions sur les données</small>';b.addEventListener('click',function(){ouvrir();});h.appendChild(b);}
function recherche(){var i=$('headerGlobalSearchInput');if(i&&!i.hasAttribute('data-a13')){i.setAttribute('data-a13','');i.placeholder='Rechercher un client, une offre… ou poser une question';}}
function bandeau(){var m=$('globalSearchModule'),i=$('headerGlobalSearchInput');if(!m||!i)return;var v=i.value.trim(),b=m.querySelector('.a13Bandeau');
  if(!v){if(b)b.remove();return;}
  if(!b){b=document.createElement('button');b.type='button';b.className='a13Bandeau';b.setAttribute('data-mgt-btn','aucun');b.addEventListener('click',function(){ouvrir(b.getAttribute('data-q'));});m.insertBefore(b,m.firstChild);}
  b.setAttribute('data-q',v);b.innerHTML=ICO+'<span>Demander à l’assistant : « '+esc(v)+' »</span>';}
var plan=0;function planifier(){if(plan)return;plan=requestAnimationFrame(function(){plan=0;tuile();recherche();});}
function brancher(){tuile();recherche();
  new MutationObserver(function(){planifier();}).observe(document.body,{childList:true,subtree:true});
  document.addEventListener('keydown',function(ev){if(ev.key==='Enter'&&ev.target&&ev.target.id==='headerGlobalSearchInput')setTimeout(bandeau,60);},true);
  document.addEventListener('click',function(ev){if(ev.target&&ev.target.closest&&ev.target.closest('#headerGlobalSearchBtn'))setTimeout(bandeau,60);},true);}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',brancher);else brancher();
window.MGT_A13_ASSISTANT={version:VERSION,demander:demander,ouvrir:ouvrir,fermer:fermer,poser:poser,periode:periode,trouverClients:trouverClients,trouverOffres:trouverOffres,dernier:function(){return dernier;},
  outils:{offres:offres,factures:factures,clients:clients,cid:cid,cname:cname,F:F,CAN:CAN,PA:PA,R:R,refus:refus,savs:savs,savType:savType,savStatut:savStatut,periode:periode,trouverClients:trouverClients,trouverCommercial:trouverCommercial}};
})();
